/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-bim.js — BimCraft's adapter for the shared renderer (0.5 RC.11; render/ is a byte-identical copy of ModelCraft's,
 * tools/render/sync.mjs). BimCraft's own file: it turns what the 3D view shows into the renderer's plain scene.
 *
 *   bimSite(api, mid) → {lat, lon, north: [x, y]} | null   IfcSite's RefLatitude / RefLongitude and the context's TrueNorth
 *   bimSun(site, settings, place) → [x, y, z] | null       toward the sun in viewer space (Y up), June 21 15:00 unless the
 *                                                          render has its own date and time; no site → 40° N, 105° W
 *   bimColors(viewer) → [{key, faces, look?}]             the colours on screen (most triangles first); see-through IFC
 *                                                          colours (surface style transparency) start as glass
 *   bimScene(viewer, settings, sunDir, paints) → scene (see render/render-core.js) + dispose()
 *                                                          paints: Map<model index, {paint (paint-bim.js readPaint), api,
 *                                                          mid, keyBase, C}> — painted elements (and their sides) take
 *                                                          library materials, with UVs along each face's plane
 *   bimDoorScene(viewer, settings, sunDir, paints, found, eyeAt, length, auto) → bimScene + doorsAt(t) → matrices | undefined
 *                                                          a walkthrough video's scene: the doors the walk opens (found =
 *                                                          walk-doors.js readDoors) are items of their own, moved per frame
 *
 *   bimLamps(viewer, models) → [{key, name, kind, p, dir, color, lumens, angle, size, on}]   the light fixtures (RC.11 (d)):
 *                                     IFC4 IfcLightFixture, IFC2X3 elements typed IfcLightFixtureType; a lamp just under each
 *                                     shown fixture's box, pointing down; values from its `CadCraft_Light` set, else its
 *                                     Pset_LightFixtureTypeCommon TotalWattage × 80 lm/W, else 800 lm warm white
 *   lampOp(id, patch) → op for IfcEditor.modelChange: the fixture's CadCraft_Light set (Kind, Lumens, Color, Angle, On)
 *
 * Viewer space is web-ifc's: Y up, metres, IFC (x, y, z) → (x, z, −y). Each batch mesh (one colour, merged per storey) is
 * rendered with the part of its index buffer drawn solid (ifc-vis.js puts shown elements first); hidden and see-through
 * (isolate) elements, hidden storeys and models, and rooms unless shown are left out; the section cut clips the render.
 * Colour by property is not used: the picture shows the elements' own colours.
 */
import * as THREE from 'three';
import { sunPosition } from './render/sun.js';
import { colorKey } from './render/looks.js';
import { planarUVs } from './render/materials.js';
import { paintOf, viewerToFileDir } from './paint-bim.js';
import { compound } from './ifc-geo.js';
import { ids, val, lengthUnitMm } from './ifc-util.js';
import { kelvinRgb, isGlowRgb } from './coves-shape.js';
import { ModelWriter } from './model-write.js';
import { SOLID } from './ifc-vis.js';
import { doorTimeline, doorMotion, leafMatrix, leafIndex } from './walk-doors.js';   // MW.70
import { plantScales } from './plant-stage.js';   // "Show planting at"

export const DEFAULT_FACE = '#e6e3dc';

export function bimSite(api, mid) {
  try {
    const siteId = ids(api, mid, 'IFCSITE')[0];
    if (siteId === undefined) return null;
    const s = api.GetLine(mid, siteId, false);
    const lat = compound(s.RefLatitude), lon = compound(s.RefLongitude);
    if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    let north = [0, 1];
    for (const id of ids(api, mid, 'IFCGEOMETRICREPRESENTATIONCONTEXT')) {
      const c = api.GetLine(mid, id, true);
      const r = c.TrueNorth?.DirectionRatios?.map((x) => Number(val(x)));
      if (r && r.length >= 2 && Math.hypot(r[0], r[1]) > 1e-9) { const l = Math.hypot(r[0], r[1]); north = [r[0] / l, r[1] / l]; break; }
    }
    return { lat, lon, north };
  } catch { return null; }
}

/** The base date and place: the site's latitude and longitude (time zone from the longitude), else 40° N. */
export function bimSunBase(site) {
  return site
    ? { month: 6, day: 21, hour: 15, lat: site.lat, lon: site.lon, tz: Math.round(site.lon / 15) }
    : { month: 6, day: 21, hour: 15, lat: 40, lon: -105, tz: -7 };
}

export function bimSun(site, settings, place = null) {
  const base = bimSunBase(site);
  const s = sunPosition(settings && settings.sun ? { ...base, ...settings.sun } : base);
  if (!s.up) return null;
  // east / north / up → the model's IFC axes (TrueNorth turns north in the plan) → viewer (Y up)
  const n = site?.north || [0, 1], e = [n[1], -n[0]], d = s.dir;
  const m = [e[0] * d[0] + n[0] * d[1], e[1] * d[0] + n[1] * d[1], d[2]];
  let v = [m[0], m[2], -m[1]];
  if (place) v = [place[0] * v[0] + place[4] * v[1] + place[8] * v[2], place[1] * v[0] + place[5] * v[1] + place[9] * v[2], place[2] * v[0] + place[6] * v[1] + place[10] * v[2]];
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const solidCount = (geo) => (geo.groups.length ? geo.groups[0].count : (geo.index ? geo.index.count : geo.getAttribute('position').count));
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const keyOf = (mesh) => colorKey('#' + (mesh.userData.color || new THREE.Color(DEFAULT_FACE)).getHexString()) || 'default';

function meshesOf(viewer) {
  const out = [];
  for (const L of viewer.layers.values()) for (const mesh of L.meshes) if (!mesh.userData.marker && shown(mesh) && solidCount(mesh.geometry) > 0) out.push(mesh);   // weld markers are not part of the building
  return out;
}

export function bimColors(viewer) {
  const n = new Map();
  for (const mesh of meshesOf(viewer)) {
    const k = keyOf(mesh), c = n.get(k) || { key: k, faces: 0, look: undefined };
    c.faces += solidCount(mesh.geometry) / 3;
    const a = mesh.userData.batch?.color?.[3] ?? 1;
    if (a < 0.98 && !mesh.userData.space) c.look = 'glass';
    n.set(k, c);
  }
  return [...n.values()].sort((a, b) => b.faces - a.faces).map((c) => ({ key: c.key, faces: Math.round(c.faces), ...(c.look ? { look: c.look } : {}), ...(coveColor(c.key) ? { noGlow: true } : {}) }));
}
/** MW.1127: a colour a lit cove strip is drawn in already lights the render through the strip's own lamps: it is not offered Glowing (it would light twice). */
function coveColor(key) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(key);
  return !!m && isGlowRgb(parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16));
}

/**
 * A batch mesh's solid triangles grouped by the look each shows: painted elements (and sides) their library material,
 * the rest the batch colour. → [{look, index: Uint32Array}] or null when nothing in it is painted.
 */
function paintedGroups(mesh, count, baseKey, pt, axesCache) {
  if (!pt || !pt.paint.size) return null;
  const tri = mesh.userData.triIds, idx = mesh.geometry.index?.array, nor = mesh.geometry.getAttribute('normal');
  if (!tri || !idx || !nor) return null;
  let any = false;
  for (let t = 0; t < count / 3 && !any; t++) if (pt.paint.has(tri[t] - pt.keyBase)) any = true;
  if (!any) return null;
  const by = new Map();
  for (let t = 0; t < count / 3; t++) {
    const id = tri[t] - pt.keyBase, p = pt.paint.get(id);
    let look = baseKey;
    if (p) {
      const v = idx[t * 3], n = viewerToFileDir([nor.getX(v), nor.getY(v), nor.getZ(v)], pt.C);
      const m = paintOf(pt.paint, id, n, pt.api, pt.mid, axesCache);
      if (m) look = 'mat:' + m;
    }
    let a = by.get(look);
    if (!a) by.set(look, (a = []));
    a.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  }
  return [...by].map(([look, a]) => ({ look, index: Uint32Array.from(a) }));
}

/** Every door as the file has it: one Walk is drawing open at this moment is put back into the picture. */
export function bimScene(viewer, settings, sunDir, paints = null) {
  return viewer.withDoors([], () => sceneNow(viewer, settings, sunDir, paints));
}

/**
 * The scene of a walkthrough video (MW.70). When doors open and when the walk passes is walk-doors.js doorTimeline (the viewer's rule);
 * each door that opens leaves the merged meshes and comes back as items of its own (per leaf and look, the batch's own vertices),
 * whose matrices doorsAt(t) gives for every frame. No door opens (switch off, locked, none on the way) → exactly bimScene.
 */
export function bimDoorScene(viewer, settings, sunDir, paints, found, eyeAt, length, auto = true) {
  const M = auto ? viewer.measureDoors(found) : null;
  const line = M ? doorTimeline(M.doors, eyeAt, length, { auto }) : null;
  // a hidden or see-through door stays out of the picture, open or shut
  const moving = line ? viewer.withDoors([], () => line.moving.filter((i) => viewer.vis.state(M.doors[i].key) === SOLID)) : [];
  if (!moving.length) return bimScene(viewer, settings, sunDir, paints);
  const sc = viewer.withDoors(moving.map((i) => M.doors[i].key), () => sceneNow(viewer, settings, sunDir, paints));
  const parts = [];   // {item index, door index, leaf, rest matrix}
  const v = new THREE.Vector3(), extra = [];
  for (const i of moving) {
    const door = M.doors[i], two = doorMotion(door).kind === 'double';
    const leafOf = (src, world, at, count) => {   // the leaf of a triangle or segment: where its middle is
      if (!two) return 0;
      let x = 0, z = 0;
      for (let k = 0; k < count; k++) { v.fromBufferAttribute(src, at(k)).applyMatrix4(world); x += v.x / count; z += v.z / count; }
      return leafIndex(door, x, z);
    };
    const add = (geometry, mesh, leaf, rest) => {
      extra.push(geometry);
      parts.push({ item: sc.items.length, door: i, leaf, rest: mesh.matrixWorld.clone() });
      sc.items.push({ geometry, matrix: mesh.matrixWorld.elements.slice(), ...rest });
    };
    for (const { m: mesh, r } of M.runs.get(door.key)) {
      if (!shown(mesh)) continue;
      const mi = [...viewer.layers].find(([, L]) => L.meshes.includes(mesh))[0];
      const b = mesh.userData.batch, E = b.elems, src = mesh.geometry, pos = src.getAttribute('position'), nor = src.getAttribute('normal');
      const pt = paints ? paints.get(mi) : null, axesCache = new Map(), base = keyOf(mesh);
      if ((b.color?.[3] ?? 1) < 0.98) sc.looks[base] = 'glass';
      const by = new Map();
      for (let t = E.t0[r], end = E.t0[r] + E.tn[r]; t < end; t++) {
        const tri = [b.indices[t * 3], b.indices[t * 3 + 1], b.indices[t * 3 + 2]];
        let look = base;
        const id = pt ? door.key - pt.keyBase : 0;
        if (pt && pt.paint.has(id)) {
          const n = viewerToFileDir([nor.getX(tri[0]), nor.getY(tri[0]), nor.getZ(tri[0])], pt.C);
          const mat = paintOf(pt.paint, id, n, pt.api, pt.mid, axesCache);
          if (mat) look = 'mat:' + mat;
        }
        const leaf = leafOf(pos, mesh.matrixWorld, (k) => tri[k], 3), key = leaf + '|' + look;
        let g = by.get(key);
        if (!g) by.set(key, (g = { leaf, look, index: [] }));
        g.index.push(...tri);
      }
      for (const g0 of by.values()) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', pos);
        g.setAttribute('normal', nor);
        g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g0.index), 1));
        if (g0.look.startsWith('mat:')) g.setAttribute('uv', new THREE.Float32BufferAttribute(planarUVs(pos.array, nor.array, [0, 1, 0]), 2));
        add(g, mesh, g0.leaf, { look: g0.look, mi, storey: mesh.parent?.userData?.storey ?? null });
      }
    }
    // the door's edge lines move with it
    for (const L of viewer.layers.values()) {
      for (const lines of L.edges) {
        if (!shown(lines)) continue;
        const ed = lines.userData.edges, pos = new THREE.BufferAttribute(ed.positions, 3), by = [[], []];
        for (let r = 0; r < ed.ids.length; r++) {
          if (ed.ids[r] !== door.key) continue;
          for (let s = ed.s0[r], end = ed.s0[r] + ed.sn[r]; s < end; s++) by[leafOf(pos, lines.matrixWorld, (k) => s * 2 + k, 2)].push(s * 2, s * 2 + 1);
        }
        by.forEach((index, leaf) => {
          if (!index.length) return;
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', pos);
          g.setIndex(index);
          add(g, lines, leaf, { lines: true });
        });
      }
    }
  }
  const dispose = sc.dispose, turn = new THREE.Matrix4();
  sc.dispose = () => { dispose(); for (const g of extra) g.dispose(); };
  sc.doorsAt = (t) => {
    const out = new Array(sc.items.length).fill(null);
    // every door part gets a matrix every frame: the renderer keeps an item's last one when given none
    for (const p of parts) {
      const door = M.doors[p.door], at = line.at(p.door, t);
      turn.fromArray(leafMatrix(door, doorMotion(door, at.side), p.leaf, at.open));
      out[p.item] = turn.multiply(p.rest).elements.slice();
    }
    return out;
  };
  return sc;
}

/**
 * "Show planting at": the listed plants at a stage, about the middle of their own foot. → Map mesh or edge lines → their
 * resized {position, normal} buffers; the view's own geometry is not touched.
 */
function stagedPlants(viewer, stage, paints) {
  const out = new Map();
  if (!stage || stage === 'mature' || !paints) return out;
  for (const [mi, L] of viewer.layers) {
    const pt = paints.get(mi);
    if (!pt) continue;
    const scales = plantScales(pt.api, pt.mid, stage), runs = [], boxes = new Map();
    if (!scales.size) continue;
    for (const mesh of L.meshes) {
      const E = mesh.userData.batch?.elems, pos = mesh.geometry.getAttribute('position');
      if (!E?.ids || mesh.userData.marker) continue;
      for (let r = 0; r < E.ids.length; r++) {
        const id = E.ids[r] - pt.keyBase;
        if (!scales.has(id)) continue;
        let b = boxes.get(id);
        if (!b) boxes.set(id, (b = new THREE.Box3()));
        for (let v = E.v0[r], end = E.v0[r] + E.vn[r]; v < end; v++) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, v));
        runs.push({ mesh, id, from: E.v0[r], to: E.v0[r] + E.vn[r] });
      }
    }
    const move = (a, from, to, id) => {
      const b = boxes.get(id), k = scales.get(id), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, y0 = b.min.y;
      for (let v = from; v < to; v++) { a[v * 3] = cx + (a[v * 3] - cx) * k.s; a[v * 3 + 1] = y0 + (a[v * 3 + 1] - y0) * k.h; a[v * 3 + 2] = cz + (a[v * 3 + 2] - cz) * k.s; }
    };
    const own = (o) => {
      let m = out.get(o);
      if (!m) out.set(o, (m = { position: o.geometry.getAttribute('position').clone(), normal: o.geometry.getAttribute('normal')?.clone() || null }));
      return m;
    };
    for (const { mesh, id, from, to } of runs) {
      const m = own(mesh), k = scales.get(id), n = m.normal;
      move(m.position.array, from, to, id);
      if (n) for (let v = from; v < to; v++) { const x = n.getX(v) / k.s, y = n.getY(v) / k.h, z = n.getZ(v) / k.s, l = Math.hypot(x, y, z) || 1; n.setXYZ(v, x / l, y / l, z / l); }
    }
    for (const lines of L.edges) {
      const ed = lines.userData.edges;
      if (!ed?.ids) continue;
      for (let r = 0; r < ed.ids.length; r++) {
        const id = ed.ids[r] - pt.keyBase;
        if (boxes.has(id)) move(own(lines).position.array, ed.s0[r] * 2, (ed.s0[r] + ed.sn[r]) * 2, id);
      }
    }
  }
  return out;
}

/** MW.1700: which element each vertex is of, for the .glb's shared parts. Not listed (non-enumerable): the renderers never copy it. */
const withElems = (item, mesh) => (mesh.userData.space || !mesh.userData.batch?.elems ? item : Object.defineProperty(item, 'elems', { value: mesh.userData.batch.elems }));
function sceneNow(viewer, settings, sunDir, paints) {
  const items = [], geos = [], looks = {};
  viewer.root.updateMatrixWorld(true);
  const staged = stagedPlants(viewer, settings?.planting, paints);
  for (const [mi, L] of viewer.layers) {
    const pt = paints ? paints.get(mi) : null, axesCache = new Map();
    for (const mesh of L.meshes) {
      if (mesh.userData.marker || !shown(mesh)) continue;
      const src = mesh.geometry, count = solidCount(src);
      if (!count) continue;
      const own = staged.get(mesh), position = own?.position || src.getAttribute('position'), normal = own?.normal || src.getAttribute('normal');
      const groups = paintedGroups(mesh, count, keyOf(mesh), pt, axesCache);
      if (groups) {
        let uv = null;   // UVs along each face's plane (metres), made once per batch when a material needs them
        for (const g0 of groups) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', position);
          g.setAttribute('normal', normal);
          g.setIndex(new THREE.BufferAttribute(g0.index, 1));
          if (g0.look.startsWith('mat:')) {
            uv ||= new THREE.Float32BufferAttribute(planarUVs(position.array, normal.array, [0, 1, 0]), 2);
            g.setAttribute('uv', uv);
          }
          geos.push(g);
          items.push(withElems({ geometry: g, matrix: mesh.matrixWorld.elements.slice(), look: g0.look, mi, storey: mesh.parent?.userData?.storey ?? null }, mesh));
        }
        continue;
      }
      // the same buffers, only the solid part of the index (no copy of the model's geometry)
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', position);
      g.setAttribute('normal', normal);
      if (src.index) g.setIndex(src.index);
      g.setDrawRange(0, count);
      geos.push(g);
      const key = keyOf(mesh), a = mesh.userData.batch?.color?.[3] ?? 1;
      if (a < 0.98 && !mesh.userData.space) looks[key] = 'glass';
      items.push(withElems({ geometry: g, matrix: mesh.matrixWorld.elements.slice(), look: key, mi, storey: mesh.parent?.userData?.storey ?? null }, mesh));   // mi, storey: names in glb-bim.js (0.6 DC.22)
    }
    for (const lines of L.edges) {
      if (!shown(lines)) continue;
      const src = lines.geometry, count = solidCount(src);
      if (!count) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', staged.get(lines)?.position || src.getAttribute('position'));
      if (src.index) g.setIndex(src.index);
      g.setDrawRange(0, count);
      geos.push(g);
      items.push({ geometry: g, matrix: lines.matrixWorld.elements.slice(), lines: true });
    }
  }
  const box = viewer.box;
  const bounds = box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() };
  const cam = viewer.camera;
  cam.updateMatrixWorld(true);
  const clip = (viewer.clip || []).map((p) => ({ n: [-p.normal.x, -p.normal.y, -p.normal.z], d: p.constant }));
  return {
    items,
    looks,   // the colours' own looks (see-through IFC styles → glass) where the render settings choose none
    defaultColor: DEFAULT_FACE,
    up: [0, 1, 0],
    bounds,
    groundAt: bounds ? bounds.min[1] : 0,
    camera(aspect) {
      const c = cam.clone();
      if (c.isPerspectiveCamera) c.aspect = aspect;
      else if (c.isOrthographicCamera) { const h = (c.top - c.bottom) / 2, mid = (c.left + c.right) / 2; c.left = mid - h * aspect; c.right = mid + h * aspect; }
      c.updateProjectionMatrix();
      c.updateMatrixWorld(true);
      return { world: c.matrixWorld.elements.slice(), proj: c.projectionMatrix.elements.slice() };
    },
    sun: sunDir,
    clip,
    dispose() { for (const g of geos) g.dispose(); },
  };
}

// ---- lamps (0.5 RC.11 (d)) ----
export const LAMP_PSET = 'CadCraft_Light';
const KINDS = ['point', 'spot', 'area'];
function psetValues(api, mid, rels, id, name) {
  for (const d of rels.get(id) || []) {
    const ps = api.GetLine(mid, d, false);
    if (!ps || val(ps.Name) !== name) continue;
    const out = {};
    for (const h of ps.HasProperties || []) { const p = api.GetLine(mid, h.value, false); if (p?.Name) out[val(p.Name)] = val(p.NominalValue); }
    return out;
  }
  return null;
}
/** Every light fixture of one model: expressID → {name, own (CadCraft_Light | null), watts}. */
export function fixturesOf(api, mid) {
  const out = new Map(), rels = new Map(), types = new Map();
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    if (d) for (const h of r.RelatedObjects || []) { if (!rels.has(h.value)) rels.set(h.value, []); rels.get(h.value).push(d); }
  }
  const fixtureTypes = new Set();
  try { for (const id of ids(api, mid, 'IFCLIGHTFIXTURETYPE')) fixtureTypes.add(id); } catch { /* not in this schema */ }
  const typed = [];
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYTYPE')) {
    const r = api.GetLine(mid, rid, false), ty = r?.RelatingType?.value;
    for (const h of r?.RelatedObjects || []) { types.set(h.value, ty); if (fixtureTypes.has(ty)) typed.push(h.value); }
  }
  let own = [];
  try { own = ids(api, mid, 'IFCLIGHTFIXTURE'); } catch { own = []; }
  for (const id of new Set([...own, ...typed])) {
    const e = api.GetLine(mid, id, false);
    if (!e) continue;
    // a type's HasPropertySets carries Pset_LightFixtureTypeCommon
    let watts = null;
    const ty = types.get(id), tl = ty ? api.GetLine(mid, ty, false) : null;
    for (const h of tl?.HasPropertySets || []) {
      const ps = api.GetLine(mid, h.value, false);
      if (val(ps?.Name) !== 'Pset_LightFixtureTypeCommon') continue;
      for (const q of ps.HasProperties || []) { const p = api.GetLine(mid, q.value, false); if (val(p?.Name) === 'TotalWattage') watts = Number(val(p.NominalValue)); }
    }
    const w2 = psetValues(api, mid, rels, id, 'Pset_LightFixtureTypeCommon');
    if (w2 && Number.isFinite(Number(w2.TotalWattage))) watts = Number(w2.TotalWattage);
    out.set(id, { name: String(val(e.Name) || val(e.ObjectType) || '#' + id), own: psetValues(api, mid, rels, id, LAMP_PSET), watts: Number.isFinite(watts) && watts > 0 ? watts : null });
  }
  return out;
}
const hexOk = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
const num = (x, lo, hi, d) => { const v = Number(x); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
/** models: [{mi, api, mid, keyBase}] */
export function bimLamps(viewer, models) {
  const out = [];
  for (const m of models) {
    const L = viewer.layers.get(m.mi);
    if (!L || !L.group.visible) continue;
    for (const [id, f] of fixturesOf(m.api, m.mid)) {
      const key = (m.keyBase || 0) + id;
      if (viewer.vis && viewer.vis.state(key) !== SOLID) continue;
      const bb = viewer.keyBounds([key]);
      if (!bb) continue;
      const o = f.own || {}, kind = KINDS.includes(String(o.Kind).toLowerCase()) ? String(o.Kind).toLowerCase() : 'point';
      const lumens = Math.round(num(o.Lumens, 1, 200000, f.watts ? f.watts * 80 : 800));
      const w = Math.max(0.05, bb.max[0] - bb.min[0]), d = Math.max(0.05, bb.max[2] - bb.min[2]);
      // MW.1346: a lamp whose source sits off the middle of the fixture says where: "east north up" in mm from the middle
      const off = String(o.Offset || '').split(' ').map(Number), at = off.length === 3 && off.every(Number.isFinite) ? off : null;
      out.push({
        key, name: o.Ies ? String(o.Ies).slice(0, 80) : f.name, kind, lumens, on: !(o.On === false || String(o.On).toLowerCase() === 'false'),   // 0.11 SU.1816: a fixture with an Ies name is lit by that web (bimIes)
        p: at ? [(bb.min[0] + bb.max[0]) / 2 + at[0] / 1000, (bb.min[1] + bb.max[1]) / 2 + at[2] / 1000, (bb.min[2] + bb.max[2]) / 2 - at[1] / 1000]
          : [(bb.min[0] + bb.max[0]) / 2, bb.min[1] - (kind === 'area' ? 0.005 : 0.03), (bb.min[2] + bb.max[2]) / 2], dir: [0, -1, 0],
        color: hexOk(o.Color) || '#ffe7c4', angle: Math.round(num(o.Angle, 5, 170, 60)),
        size: kind === 'area' ? [Math.min(w, 20), Math.min(d, 20)] : [0.06, 0.06],
      });
      if (out.length >= 200) return out;
    }
    stripLampsOf(viewer, m, out);   // MW.878: the light strips of ceiling coves
    if (out.length >= 200) return out.slice(0, 200);
  }
  return out;
}
/**
 * MW.878: a cove's light strip is a swept covering (sweeps-model.js, CadCraft_Strip): its Lamps (x, y, z, lumens in the file's unit, the storey's axes) become point lights
 * pointing up, placed in viewer space by matching the covering's box with the one the file kept. Off, or brightness 0: none. The Light switch of the lamps list
 * (lampOp) switches every point of a strip together.
 */
function stripLampsOf(viewer, m, out) {
  const rels = new Map();
  let strips = [];
  try { strips = ids(m.api, m.mid, 'IFCCOVERING'); } catch { return; }
  if (!strips.length) return;
  for (const rid of ids(m.api, m.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = m.api.GetLine(m.mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    if (d) for (const h of r.RelatedObjects || []) { if (strips.includes(h.value)) { if (!rels.has(h.value)) rels.set(h.value, []); rels.get(h.value).push(d); } }
  }
  const um = lengthUnitMm(m.api, m.mid) / 1000;
  for (const id of strips) {
    const st = psetValues(m.api, m.mid, rels, id, 'CadCraft_Strip');
    if (!st || !st.Lamps) continue;
    const key = (m.keyBase || 0) + id;
    if (viewer.vis && viewer.vis.state(key) !== SOLID) continue;
    const bb = viewer.keyBounds([key]);
    if (!bb) continue;
    const box = String(st.Box || '').split(',').map(Number), own = psetValues(m.api, m.mid, rels, id, LAMP_PSET) || {};
    if (box.length !== 6 || box.some((v) => !Number.isFinite(v))) continue;
    const off = (v) => v === false || /^(\.?f\.?|false)$/i.test(String(v ?? '')), on = !off(st.On) && !off(own.On);
    const k = Math.min(6500, Math.max(2200, Number(st.Kelvin) || 3000));
    const rgb = kelvinRgb(k), color = '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
    for (const [i, l] of String(st.Lamps).split(';').filter(Boolean).entries()) {
      const v = l.split(',').map(Number);
      if (v.length !== 4 || v.some((x) => !Number.isFinite(x))) continue;
      // file (x, y, z) → viewer (x, z, -y), metres; the box's own corner is put on the covering's corner in the viewer
      const lx = (v[0] - box[0]) * um + bb.min[0], ly = (v[2] - box[2]) * um + bb.min[1] + 0.012, lz = -(v[1] - box[1]) * um + bb.max[2];
      out.push({ key, name: (val(m.api.GetLine(m.mid, id, false)?.Name) || '') + ' ' + (i + 1), kind: 'point', lumens: Math.round(v[3]), on, p: [lx, ly, lz], dir: [0, 1, 0], color, angle: 120, size: [0.06, 0.06] });
    }
  }
}
/**
 * 0.11 SU.1816: the measured light webs the model carries — the IfcProject's CadCraft_LightIes set, Webs = JSON { name: { file, text } } (LM-63 text), written by the
 * Interior lighting design add-on when it draws its luminaires (each fixture's CadCraft_Light Ies = the web's name). → the same map for the render's `settings.ies`,
 * at most `cap` webs (looks.js IES_MAX_LAMPS) of at most `maxText` characters each; a web that does not read as JSON is skipped.
 */
export function bimIes(models, { cap = 32, maxText = 262144 } = {}) {
  const out = {};
  for (const m of models) {
    let pid;
    try { pid = ids(m.api, m.mid, 'IFCPROJECT')[0]; } catch { pid = undefined; }
    if (pid === undefined || pid === null) continue;
    const rels = new Map();
    for (const rid of ids(m.api, m.mid, 'IFCRELDEFINESBYPROPERTIES')) {
      const r = m.api.GetLine(m.mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
      if (d && (r.RelatedObjects || []).some((h) => h.value === pid)) { if (!rels.has(pid)) rels.set(pid, []); rels.get(pid).push(d); }
    }
    const v = psetValues(m.api, m.mid, rels, pid, 'CadCraft_LightIes');
    let webs = null;
    try { webs = v && v.Webs ? JSON.parse(String(v.Webs)) : null; } catch { webs = null; }
    for (const [name, w] of Object.entries(webs && typeof webs === 'object' ? webs : {})) {
      if (Object.keys(out).length >= cap) return out;
      if (w && typeof w.text === 'string' && w.text.length <= maxText && /^IESNA/.test(w.text)) out[String(name).slice(0, 80)] = { file: String(w.file || '').slice(0, 120), text: w.text };
    }
  }
  return out;
}
export function lampOp(id, patch) {
  const rows = [];
  if (patch.kind !== undefined && KINDS.includes(patch.kind)) rows.push(['Kind', 'IFCLABEL', patch.kind]);
  if (patch.lumens !== undefined) rows.push(['Lumens', 'IFCREAL', Math.round(num(patch.lumens, 1, 200000, 800))]);
  if (patch.color !== undefined && hexOk(patch.color)) rows.push(['Color', 'IFCLABEL', hexOk(patch.color)]);
  if (patch.angle !== undefined) rows.push(['Angle', 'IFCREAL', Math.round(num(patch.angle, 5, 170, 60))]);
  if (patch.on !== undefined) rows.push(['On', 'IFCBOOLEAN', !!patch.on]);
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => { w.upsertPset(id, LAMP_PSET, rows); return { id }; });
  };
}


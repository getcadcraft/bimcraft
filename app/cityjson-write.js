/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: CityJSON names and model data, never words of ours. */
/**
 * cityjson-write.js — the open models as a CityJSON 2.0 city model (MW.1340), from the public CityJSON specification (OGC). DOM-free.
 *
 *   cityjsonDoc(entries, { picked (Set of viewer keys) | null, furniture = false, union }) → Promise<{ doc, report }>
 *       union(polygons [[[x, y]...]] counterclockwise) → contours of their union (outer ones counterclockwise, holes
 *       clockwise); the default uses the vendored manifold-3d's 2D operations.
 *       report = { buildings, parts, rooms, installations, furniture, site, crs (EPSG number | null), height, storeys, footprint (m2) }
 *
 * What is written per model: one Building (LoD 2 MultiSurface shell: GroundSurface from the plan outline, the outer faces of
 * outer walls, the upper faces of roofs, windows and doors in outer walls); one BuildingPart per storey (floors, ceilings,
 * inner wall faces); a BuildingRoom per space; BuildingInstallation for stairs, chimneys, balconies and railings;
 * BuildingFurniture on request; terrain as TINRelief, trees as SolitaryVegetationObject, roads as Road.
 * Coordinates: metres, Z up, the file's own, or the map's when the model has a map conversion (and then referenceSystem).
 * Vertices are millimeter integers, shared. Rings are not closed by a repeated point; outer ring first, holes after,
 * counterclockwise seen from outside.
 */
import { collectModel, meshesOf, scopeIds } from './bim-export-data.js';
import { readGeoref, fileToMap } from './ifc-geo.js';
import { simplifyRing } from './site-place.js';

export async function manifoldUnion() {
  const { default: Module } = await import('manifold-3d');
  const wasm = await Module(); wasm.setup();
  return (polys) => {
    const cs = new wasm.CrossSection(polys, 'Positive');
    try { return cs.toPolygons().map((c) => c.map((p) => [p[0], p[1]])); } finally { cs.delete(); }
  };
}

const area2 = (ring) => { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inside = (x, y, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

/** Points without the ones that lie on the straight line between their neighbours. */
function straighten(P, ring) {
  if (ring.length < 4) return ring;
  const out = ring.filter((v, i) => {
    const a = P[ring[(i + ring.length - 1) % ring.length]], b = P[v], c = P[ring[(i + 1) % ring.length]];
    const x = cross(sub(b, a), sub(c, b));
    return Math.hypot(...x) > 1e-7 * Math.max(1e-6, Math.hypot(...sub(c, a))) || dot(sub(b, a), sub(c, b)) < 0;
  });
  return out.length >= 3 ? out : ring;
}

/**
 * A triangle mesh as flat polygons with holes: triangles of one plane that share edges become one surface.
 * → [{ rings [[point index]] (outer first), n (unit normal), area, center }] ; points are P[index] = [x, y, z].
 */
export function polygonsOf(P, I) {
  const tris = [];
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]], n = cross(sub(P[v[1]], P[v[0]]), sub(P[v[2]], P[v[0]])), a = Math.hypot(...n) / 2;
    if (a < 1e-9) continue;
    const u = unit(n);
    tris.push({ v, n: u, d: dot(u, P[v[0]]), a, done: false });
  }
  const byEdge = new Map();
  tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const e = t.v[k] + '>' + t.v[(k + 1) % 3]; (byEdge.get(e) || byEdge.set(e, []).get(e)).push(i); } });
  const same = (a, b) => dot(a.n, b.n) > 0.99999 && b.v.every((v) => Math.abs(dot(a.n, P[v]) - a.d) < 5e-4);
  const out = [];
  for (const seed of tris) {
    if (seed.done) continue;
    seed.done = true;
    const group = [seed];
    for (let q = 0; q < group.length; q++) {
      const t = group[q];
      for (let k = 0; k < 3; k++) for (const j of byEdge.get(t.v[(k + 1) % 3] + '>' + t.v[k]) || []) if (!tris[j].done && same(seed, tris[j])) { tris[j].done = true; group.push(tris[j]); }
    }
    // the border: directed edges with no partner inside the group
    const edges = new Set();
    for (const t of group) for (let k = 0; k < 3; k++) {
      const a = t.v[k], b = t.v[(k + 1) % 3];
      if (edges.has(b + '>' + a)) edges.delete(b + '>' + a); else edges.add(a + '>' + b);
    }
    const next = new Map();
    for (const e of edges) { const [a, b] = e.split('>').map(Number); (next.get(a) || next.set(a, []).get(a)).push(b); }
    const rings = [];
    for (const [start, list] of next) {
      while (list.length) {
        const ring = [start];
        let cur = list.pop();
        while (cur !== start && ring.length <= edges.size) {
          ring.push(cur);
          const l = next.get(cur);
          if (!l || !l.length) break;
          cur = l.pop();
        }
        if (cur === start && ring.length >= 3) rings.push(ring);
      }
    }
    if (!rings.length) continue;
    // signed area about the normal: the biggest counterclockwise ring is the outline, clockwise ones are holes
    const signed = (ring) => { let s = [0, 0, 0]; const o = P[ring[0]]; for (let i = 1; i + 1 < ring.length; i++) { const x = cross(sub(P[ring[i]], o), sub(P[ring[i + 1]], o)); s = [s[0] + x[0], s[1] + x[1], s[2] + x[2]]; } return dot(s, seed.n) / 2; };
    const sized = rings.map((r) => ({ r: straighten(P, r), s: signed(r) }));
    const outers = sized.filter((x) => x.s > 1e-9).sort((a, b) => b.s - a.s), holes = sized.filter((x) => x.s < -1e-9);
    // two outlines touching only at a corner are two surfaces; a hole goes with the outline it lies in
    const drop = [0, 1, 2].reduce((a, k) => (Math.abs(seed.n[k]) > Math.abs(seed.n[a]) ? k : a), 0), flat = (i) => P[i].filter((_, k) => k !== drop);
    const faces = outers.map((o) => ({ outer: o, holes: [] }));
    for (const h of holes) {
      const p = flat(h.r[0]), q = flat(h.r[1]), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const home = [...faces].reverse().find((f) => inside(mid[0], mid[1], f.outer.r.map(flat))) || faces[0];
      home?.holes.push(h);
    }
    for (const f of faces) {
      const center = [0, 0, 0];
      // a point of the surface itself (not of a hole): the middle of its largest triangle
      const big = group.reduce((a, b) => (b.a > a.a ? b : a));
      for (const v of big.v) for (let k = 0; k < 3; k++) center[k] += P[v][k] / 3;
      out.push({ rings: [f.outer.r, ...f.holes.map((h) => h.r)], n: seed.n, area: f.outer.s + f.holes.reduce((a, h) => a + h.s, 0), center });
    }
  }
  return out;
}

const INSTALL = /^Ifc(Stair|StairFlight|Chimney|Railing|Ramp|RampFlight)$/;
const FURNITURE = /^Ifc(Furniture|FurnishingElement|SystemFurnitureElement)$/;
const WALL = /^IfcWall/;
const kindOfElement = (c) => {
  if (c.cls === 'IfcGeographicElement') return c.predefined === 'TERRAIN' ? 'terrain' : /tree|shrub|plant|vegetation/i.test(c.objectType + ' ' + c.name) ? 'tree' : 'other';
  if (c.cls === 'IfcCivilElement') return /kerb|curb/i.test(c.objectType) ? 'other' : 'road';
  if (WALL.test(c.cls) || c.cls === 'IfcCurtainWall' || c.cls === 'IfcMember') return 'wall';
  if (c.cls === 'IfcPlate' && c.objectType === 'SOLID_PANEL') return 'wall';   // MW.1634: a curtain system's solid panel
  if (c.cls === 'IfcWindow' || c.cls === 'IfcPlate') return 'window';
  if (c.cls === 'IfcDoor') return 'door';
  if (c.cls === 'IfcRoof' || (c.cls === 'IfcSlab' && c.predefined === 'ROOF')) return 'roof';
  if (/balcon/i.test(c.name + ' ' + c.objectType)) return 'install';
  if (c.cls === 'IfcSlab') return 'slab';
  if (c.cls === 'IfcCovering') return /CEILING/.test(c.predefined) ? 'ceiling' : /FLOORING/.test(c.predefined) ? 'flooring' : /ROOFING/.test(c.predefined) ? 'roof' : 'other';
  if (INSTALL.test(c.cls)) return 'install';
  if (FURNITURE.test(c.cls)) return 'furniture';
  return 'other';
};

export async function cityjsonDoc(entries, { picked = null, furniture = false, union = null, progress = () => {} } = {}) {
  const join = union || await manifoldUnion();
  const report = { buildings: 0, parts: 0, rooms: 0, installations: 0, furniture: 0, site: 0, crs: null, height: 0, storeys: 0, footprint: 0 };
  const objects = {}, points = [];   // metres; turned into integers at the end
  const at = new Map();
  const vertex = (p) => {
    const key = Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000) + ',' + Math.round(p[2] * 1000);
    let i = at.get(key);
    if (i === undefined) { i = points.push([Math.round(p[0] * 1000), Math.round(p[1] * 1000), Math.round(p[2] * 1000)]) - 1; at.set(key, i); }
    return i;
  };
  const used = new Set();
  const uid = (base) => { let id = base.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60) || 'object', k = 1; const first = id; while (used.has(id)) id = first + '_' + (++k); used.add(id); return id; };
  /** A MultiSurface (or CompositeSurface) with semantics from [{ rings (of points), type }]. */
  const geometry = (surfaces, type = 'MultiSurface', lod = '2') => {
    const boundaries = [], values = [], kinds = [];
    for (const s of surfaces) {
      const rings = s.rings.map((r) => { const out = []; for (const p of r) { const i = vertex(p); if (out[out.length - 1] !== i) out.push(i); } if (out.length > 1 && out[0] === out[out.length - 1]) out.pop(); return out; }).filter((r) => r.length >= 3);
      if (!rings.length || s.rings[0].length < 3) continue;
      boundaries.push(rings);
      if (s.type) { let k = kinds.indexOf(s.type); if (k < 0) k = kinds.push(s.type) - 1; values.push(k); } else values.push(null);
    }
    return boundaries.length ? { type, lod, boundaries, ...(kinds.length ? { semantics: { surfaces: kinds.map((t) => ({ type: t })), values } } : {}) } : null;
  };
  let crs = null;
  const epsgs = new Set();
  for (const e of entries) {
    if (e.visible === false) continue;
    const data = collectModel(e);
    const scope = scopeIds(data, picked);
    const meshes = await meshesOf(e, { keys: picked, progress });
    let geo = null;
    try { geo = readGeoref(e.ifc.api, e.model.modelID); } catch { geo = null; }
    const map = geo && geo.kind === 'map' ? geo : null;
    if (map?.crs.code) epsgs.add(map.crs.code);
    const place = map ? (p) => fileToMap(map, p.map((x) => x / geo.fileUnitM)) : (p) => p;
    // every element's points and flat surfaces
    const parts = [];
    for (const c of [...data.elements.values(), ...data.spaces]) {
      const m = meshes.get(c.id);
      if (!m || !scope.has(c.id)) continue;
      const P = [];
      for (let i = 0; i < m.positions.length; i += 3) P.push(place([m.positions[i], m.positions[i + 1], m.positions[i + 2]]));
      const I = [];
      for (const s of m.parts) I.push(...s.indices);
      parts.push({ c, P, I, kind: c.cls === 'IfcSpace' ? 'space' : kindOfElement(c), faces: null });
    }
    const facesOf = (x) => x.faces || (x.faces = polygonsOf(x.P, x.I));
    const pts = (x, f) => f.rings.map((r) => r.map((i) => x.P[i]));
    const structure = parts.filter((x) => !['terrain', 'tree', 'road', 'furniture', 'space'].includes(x.kind));
    const zRange = (list) => { let lo = Infinity, hi = -Infinity; for (const x of list) for (const p of x.P) { if (p[2] < lo) lo = p[2]; if (p[2] > hi) hi = p[2]; } return [lo, hi]; };
    const siteIds = new Set(['terrain', 'tree', 'road']);

    // ---- storeys above ground, the ground level and the plan outline
    const lift = map ? fileToMap(map, [0, 0, 0])[2] : 0;
    const byStorey = new Map(data.storeys.map((s) => [s.id, { s, list: structure.filter((x) => x.c.storey === s.id), rooms: parts.filter((x) => x.kind === 'space' && x.c.storey === s.id) }]));
    const occupied = [...byStorey.values()].filter((g) => g.rooms.length || g.list.some((x) => x.kind === 'wall'));
    const above = occupied.filter((g) => g.s.elevation >= -0.5);
    const ground = above[0] || occupied[0] || null;
    const storeyCount = above.length || occupied.length;
    let building = null;
    if (structure.length) {
      const groundList = ground ? ground.list : structure;
      const walls = groundList.filter((x) => x.kind === 'wall');
      const groundZ = ground && walls.length ? zRange(walls)[0] : zRange(structure)[0];
      // the plan outline: the walls' union; when they do not close a ring, the ground floor slabs too
      const down = (list) => {
        const tris = [];
        for (const x of list) for (let i = 0; i < x.I.length; i += 3) {
          const t = [0, 1, 2].map((k) => { const p = x.P[x.I[i + k]]; return [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]; });
          const a = area2(t);
          if (Math.abs(a) > 1e-8) tris.push(a > 0 ? t : [t[0], t[2], t[1]]);
        }
        return tris;
      };
      const unionOf = (list) => { const t = down(list); return t.length ? join(t) : []; };
      let contours = unionOf(walls);
      const outerOf = (cs) => cs.filter((c) => area2(c) > 0).sort((a, b) => area2(b) - area2(a))[0] || null;
      const first = outerOf(contours);
      const closed = first && contours.some((c) => area2(c) < -0.4 * area2(first));
      if (!closed) contours = unionOf(groundList.filter((x) => ['wall', 'slab'].includes(x.kind)));
      let outline = outerOf(contours) || outerOf(unionOf(structure));
      if (outline) {
        // to the millimeter the file holds, without steps under 0.1 m (frames, reveals): readers take the outline as it is
        outline = simplifyRing(outline.map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]), 0.1);
      }
      const out = (p, n, step = 0.02) => !outline || !inside(p[0] + n[0] * step, p[1] + n[1] * step, outline);
      const shell = [];
      if (outline) shell.push({ rings: [[...outline].reverse().map((p) => [p[0], p[1], groundZ])], type: 'GroundSurface' });
      const inner = new Map();   // storey id → surfaces
      const keep = (x, s) => { const k = x.c.storey ?? 'none'; (inner.get(k) || inner.set(k, []).get(k)).push(s); };
      const outward = new Map();   // wall id → [outward normals]
      for (const x of structure.filter((y) => y.kind === 'wall')) {
        for (const f of facesOf(x)) {
          if (Math.abs(f.n[2]) > 0.3) continue;
          if (out(f.center, f.n)) {
            shell.push({ rings: pts(x, f), type: 'WallSurface' });
            (outward.get(x.c.id) || outward.set(x.c.id, []).get(x.c.id)).push(f);
          } else keep(x, { rings: pts(x, f), type: 'InteriorWallSurface' });
        }
      }
      // the wall a window or a door sits in: through its opening
      const hostOf = new Map();
      for (const o of data.elements.values()) if (o.host !== null) for (const id of o.filled) hostOf.set(id, o.host);
      for (const x of structure.filter((y) => y.kind === 'window' || y.kind === 'door')) {
        const type = x.kind === 'window' ? 'Window' : 'Door';
        const faces = facesOf(x).filter((f) => Math.abs(f.n[2]) < 0.3);
        const wall = outward.get(hostOf.get(x.c.id));
        let dir = null;
        if (wall) dir = unit(wall.reduce((a, b) => (b.area > a.area ? b : a)).n);
        else if (hostOf.get(x.c.id) === undefined) { const f = faces.filter((g) => out(g.center, g.n, 0.6)).sort((a, b) => b.area - a.area)[0]; if (f) dir = f.n; }
        const mine = dir ? faces.filter((f) => dot(f.n, dir) > 0.95) : faces.sort((a, b) => b.area - a.area).slice(0, 1);
        for (const f of mine) (dir ? shell : { push: (s) => keep(x, s) }).push({ rings: pts(x, f), type });
      }
      for (const x of structure.filter((y) => y.kind === 'roof')) for (const f of facesOf(x)) if (f.n[2] > 0.1) shell.push({ rings: pts(x, f), type: 'RoofSurface' });
      for (const x of structure.filter((y) => ['slab', 'ceiling', 'flooring'].includes(y.kind))) {
        for (const f of facesOf(x)) {
          if (f.n[2] > 0.99 && x.kind !== 'ceiling') keep(x, { rings: pts(x, f), type: 'FloorSurface' });
          else if (f.n[2] < -0.99 && x.kind !== 'flooring' && f.center[2] > groundZ + 0.5) keep(x, { rings: pts(x, f), type: 'CeilingSurface' });
        }
      }
      const b = data.buildings[0];
      const [, hi] = zRange(structure.filter((x) => x.kind !== 'install'));
      const height = Math.round((hi - groundZ) * 1000) / 1000;
      const id = uid(b?.guid || 'building_' + e.mi);
      const name = b?.name || String(e.name).replace(/\.ifc$/i, '');
      const g = geometry(shell);
      building = { id, obj: { type: 'Building', attributes: { name, storeysAboveGround: storeyCount, measuredHeight: height }, children: [], geometry: g ? [g] : [] } };
      objects[id] = building.obj;
      report.buildings++; report.height = height; report.storeys = storeyCount;
      report.footprint = outline ? Math.abs(area2(outline)) : 0;
      // ---- storeys, rooms
      const child = (parent, cid, o) => { objects[cid] = { ...o, parents: [parent] }; (objects[parent].children ||= []).push(cid); };
      const partOf = new Map();
      for (const grp of byStorey.values()) {
        const list = inner.get(grp.s.id) || [];
        if (!list.length && !grp.rooms.length && !grp.list.some((x) => x.kind === 'install')) continue;
        const cid = uid(grp.s.guid || 'storey_' + grp.s.id), geom = geometry(list);
        child(id, cid, { type: 'BuildingPart', attributes: { name: grp.s.name, elevation: Math.round((grp.s.elevation + lift) * 1000) / 1000 }, ...(geom ? { geometry: [geom] } : {}) });
        partOf.set(grp.s.id, cid); report.parts++;
      }
      for (const x of parts.filter((y) => y.kind === 'space')) {
        const geom = geometry(facesOf(x).map((f) => ({ rings: pts(x, f), type: f.n[2] < -0.99 ? 'FloorSurface' : f.n[2] > 0.99 ? 'CeilingSurface' : 'InteriorWallSurface' })));
        if (!geom) continue;
        child(partOf.get(x.c.storey) || id, uid(x.c.guid || 'room_' + x.c.id), { type: 'BuildingRoom', attributes: { name: x.c.longName || x.c.name, ...(x.c.name ? { number: x.c.name } : {}) }, geometry: [geom] });
        report.rooms++;
      }
      const loose = (kind, type) => {
        for (const x of parts.filter((y) => y.kind === kind)) {
          const geom = geometry(facesOf(x).map((f) => ({ rings: pts(x, f) })));
          if (!geom) continue;
          child(partOf.get(x.c.storey) || id, uid(x.c.guid || type + '_' + x.c.id), { type, attributes: { name: x.c.name, class: x.c.cls }, geometry: [geom] });
          report[type === 'BuildingFurniture' ? 'furniture' : 'installations']++;
        }
      };
      loose('install', 'BuildingInstallation');
      if (furniture) loose('furniture', 'BuildingFurniture');
    }
    // ---- the site around it
    for (const x of parts.filter((y) => siteIds.has(y.kind))) {
      let geom, type;
      if (x.kind === 'terrain') {
        type = 'TINRelief';
        const tris = [];
        for (let i = 0; i < x.I.length; i += 3) {
          const t = [x.P[x.I[i]], x.P[x.I[i + 1]], x.P[x.I[i + 2]]];
          if (cross(sub(t[1], t[0]), sub(t[2], t[0]))[2] > 1e-9) tris.push({ rings: [t] });   // the ground itself, not the sides or underside
        }
        geom = geometry(tris, 'CompositeSurface', '1');
      } else {
        type = x.kind === 'tree' ? 'SolitaryVegetationObject' : 'Road';
        geom = geometry(facesOf(x).map((f) => ({ rings: pts(x, f) })), 'MultiSurface', '1');
      }
      if (!geom) continue;
      objects[uid(x.c.guid || type + '_' + x.c.id)] = { type, attributes: { name: x.c.name }, geometry: [geom] };
      report.site++;
    }
  }
  if (epsgs.size === 1) crs = [...epsgs][0];
  report.crs = crs;
  const lo = [0, 1, 2].map((k) => { let m = Infinity; for (const p of points) if (p[k] < m) m = p[k]; return Number.isFinite(m) ? m : 0; });
  const translate = lo.map((x) => Math.floor(x / 1000));
  const vertices = points.map((p) => p.map((x, k) => x - translate[k] * 1000));
  const doc = { type: 'CityJSON', version: '2.0', transform: { scale: [0.001, 0.001, 0.001], translate },
    ...(crs ? { metadata: { referenceSystem: 'https://www.opengis.net/def/crs/EPSG/0/' + crs } } : {}), CityObjects: objects, vertices };
  return { doc, report };
}

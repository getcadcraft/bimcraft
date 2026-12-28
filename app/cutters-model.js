/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-model.js — the Cutting solid (MW.375, lane 1): a box, a cylinder or an extruded outline that carves a recess, a notch or a
 * tilted cut out of walls and floors, and stays as its own editable thing. No DOM: bin/test-bimcraft.mjs --cutters runs it in Node.
 *
 * The cutter is ONE record, an IfcGroup (ObjectType CadCraft.CuttingSolid) with the property set CadCraft_Cutter:
 *   Shape (box | cylinder | outline), Width, Depth, Height, Diameter (file units), Points "x,y;…" (the outline, in the cutter's own
 *   X/Y), Storey (GlobalId of the level whose axes Origin and the angles are in), Origin "x,y,z" (the middle of the solid's base, in
 *   that level's axes, file units), Angles "rx,ry,rz" (degrees; turned about X, then Y, then Z of the level), Targets ("all" or the
 *   GlobalIds of the elements it may cut, comma separated), Hidden (ghost switch is the view's job; kept here for the file).
 * What cuts is the schema's own form, the way shafts do it (slab-openings.js): one IfcOpeningElement for every element it touches,
 * IfcRelVoidsElement to that element, each assigned to the group and carrying CadCraft_CutterOpening (Cutter = the group's guid).
 * The opening's body is the same solid in the element's own axes, so a recess (not reaching the far face) is a recess, and a tilted
 * solid is a tilted cut; the reader's own boolean (the one that already cuts doors, niches and shafts) does the carving.
 * The targets are never edited. syncCutters(w) makes the openings again from the groups after every change (spaces-sync.js).
 *
 * What it cuts: straight walls, floors / drawn floors / ceilings, roofs (each face slab) and building masses. Mode (cut | keep |
 * add): keep = the element becomes what lies inside the solid, add = the solid is joined to it. On a mass both are the schema's
 * IfcBooleanResult round the mass's own solid (unwrapped and made again on every sync, so the mass is never changed for good).
 * On a straight wall or a floor (MW.1522) keep is an ordinary opening whose body is a box round the element less the solid (only
 * elements ticked by name: never "everything it touches"), and add is an IfcProjectionElement with the solid's body,
 * IfcRelProjectsElement to the element and the material of the chosen layer (Layer on the cutter; by default the thickest
 * structural one). Roofs, ceilings and curved walls take Cut only. Order: added solids, then keep, then openings.
 *
 * Volumes: what each cutter takes out of each element is measured on the engine's own mesh (before and after), kept on the opening
 * (CadCraft_CutterOpening.Volume, m³) and taken off the element's NetVolume (CadCraft_CutterDeduct remembers the number it had).
 * Areas: a cut that goes right through a wall, floor, ceiling or roof also takes volume ÷ thickness off its NetSideArea / NetArea
 * (CadCraft_CutterOpening.Area, m²); a recess or notch takes no area.
 *
 * Shape solid (MW.1424): the cutter is another element's solid (a mass, an imported solid). Source = its GlobalId; the mesh is that
 * element's mesh where it stands now, so there is nothing to keep in step but the openings. Open meshes are refused; a source that
 * is gone leaves the cutter cutting nothing (LastBox "x0,y0,z0,x1,y1,z1" keeps where it was, to show and pick it). Move and turn
 * act on the source. The opening's body is a face set (or, for IFC 2x3, a faceted BREP).
 *
 *   readCutters(w) → [{ id, guid, name, shape, width, depth, height, diameter, points, storey, origin, angles, targets, openings, failed }]
 *   addCutter(w, spec) · changeCutter(w, guid, ch) · removeCutters(w, guids)         (inside an op; syncCutters runs after)
 *   cutterFrame(w, c) → 4×4 (mm) the solid's frame in the world · touchedBy(w, c) → the elements it touches now
 *   syncCutters(w) → { made, dropped, failed }
 *   cutVolumes(w, ids) → Map(id → { cut, add, net, area }) m³ and m², of the elements the cutters have changed
 *   layersOfHost(w, id) → { layers: [{ index, materialId, name, t }], dflt }   what an added solid can be made of
 */
import { ids, val, inv4, mul4, apply4, isDeleted, deleteLine } from './ifc-util.js';
import { round, ModelWriter } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { hostsOf } from './slab-openings.js';
import { polyProblem, polyArea } from './spaces-geom.js';
import { prismsOf, slicesOf, outlineOf } from './cutters-shape.js';
import { boolean, hasManifold } from './ifc/geo-bool.js';   // MW.1522
import { Mesh } from './ifc/geo-mesh.js';
import { closedProblem } from './cutters-solid.js';
import { pinGuard } from './pin-core.js';
import { t as tr } from './i18n.js';
import { followSleeves } from './sleeves-model.js';   // MW.1279

export const CUTTER_PSET = 'CadCraft_Cutter', CUTTER_OPEN_PSET = 'CadCraft_CutterOpening', CUTTER_TYPE = 'CadCraft.CuttingSolid';
export const CUTTER_MASS_PSET = 'CadCraft_CutterMass', DEDUCT_PSET = 'CadCraft_CutterDeduct';
export const MODES = ['cut', 'keep', 'add'];
/** The sleeve preset: the gap left round a pipe or duct (mm). */
export const SLEEVE_CLEARANCE = 25;
const MASS_PSET = 'CadCraft_SiteMass';   // model-site-mass.js (not imported: it imports the ops that import this file)
const QTOS = ['Qto_WallBaseQuantities', 'Qto_SlabBaseQuantities', 'Qto_RoofBaseQuantities', 'Qto_CoveringBaseQuantities'], MASS_QTO = 'Qto_BuildingElementProxyQuantities';
const TINY = 1e-7;   // m³: less than this is nothing taken out
export const SHAPES = ['box', 'cylinder', 'outline', 'solid'];
/** What a cutter "from a solid" can be made of: masses and imported or library solids, never walls, floors or roofs. */
export const SOURCE_CLASSES = ['IFCBUILDINGELEMENTPROXY', 'IFCFURNITURE', 'IFCFURNISHINGELEMENT'];
const D2R = Math.PI / 180, SLACK = 1;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const safe = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const num = (s) => String(s || '').split(',').map(Number);
const ptsText = (p) => p.map((q) => round(q[0], 3) + ',' + round(q[1], 3)).join(';');
const ptsOf = (s) => String(s || '').split(';').map((x) => x.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite));

// ---------------------------------------------------------------------------------------------------------------- the frame
/** Rotation about X, then Y, then Z (degrees), as a column-major 4×4 with the origin (mm). */
export function frameOf(origin, angles) {
  const [ax, ay, az] = angles.map((a) => a * D2R), cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
  // R = Rz · Ry · Rx
  const r = [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]];
  return [r[0][0], r[1][0], r[2][0], 0, r[0][1], r[1][1], r[2][1], 0, r[0][2], r[1][2], r[2][2], 0, origin[0], origin[1], origin[2], 1];
}
/** The Sleeve preset: the opening for a pipe or duct of this size, the clearance left all round it (mm). */
export function sleeveSize(c, clearance = SLEEVE_CLEARANCE) {
  return c.shape === 'cylinder' ? { diameter: c.diameter + 2 * clearance } : { width: c.width + 2 * clearance, depth: c.depth + 2 * clearance };
}
/** An element's mesh in the world as triangles (mm), turned outward also when its placement mirrors it. */
export function worldTris(w, id) {
  const out = [];
  for (const { mesh, m } of meshesOf(w, id)) {
    const P = mesh.pos, at = (i) => [0, 1, 2].map((k) => (m[k] * P[3 * i] + m[4 + k] * P[3 * i + 1] + m[8 + k] * P[3 * i + 2] + m[12 + k]) * w.unitMm);
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
      const tri = [at(mesh.idx[t]), at(mesh.idx[t + 1]), at(mesh.idx[t + 2])];
      out.push(det < 0 ? [tri[0], tri[2], tri[1]] : tri);
    }
  }
  return out;
}
/** The elements a cutter can be made from: [{ id, guid, name }]. */
export function sourcesOf(w) {
  const out = [];
  for (const cls of SOURCE_CLASSES) for (const id of safe(w, cls)) {
    const l = w.api.GetLine(w.mid, id, false);
    if (l?.Representation && l.ObjectPlacement) out.push({ id, guid: val(l.GlobalId), name: val(l.Name) || '' });
  }
  return out;
}
/** The source element of a cutter "from a solid" as it is now, or null when it is gone. */
export function sourceOf(w, guid) {
  return (guid && sourcesOf(w).find((s) => s.guid === guid)) || null;
}
const boxTris = ([x0, y0, z0, x1, y1, z1]) => {
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map((f) => f.map((i) => P[i]));
};
const boxOfTris = (tris) => {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { if (p[k] < b[k]) b[k] = p[k]; if (p[k] > b[k + 3]) b[k + 3] = p[k]; }
  return b;
};
/** MW.1658: the free Solid (solids-model.js) by GlobalId, of whatever class its category gave it. */
function freeSolidOf(w, guid) {
  const id = w.productByGuid(guid);
  return id === null || id === undefined || !w.readPset(id, 'CadCraft_Solid') ? null : { id, name: val(w.api.GetLine(w.mid, id, false)?.Name) || '' };
}
/** MW.1647: an element of any class by its GlobalId (the one a derived cut belongs to), else null. */
function anyElement(w, guid) {
  for (const rid of safe(w, 'IFCRELDEFINESBYTYPE')) for (const h of w.api.GetLine(w.mid, rid, false)?.RelatedObjects || []) if (val(w.api.GetLine(w.mid, h.value, false)?.GlobalId) === guid) return h.value;
  return null;
}
/** MW.1647: what makes derived cutters registers here (family-cuts.js), so a plain delete brings them up to date too. */
export function addDerivedSync(fn) { (addDerivedSync.list || (addDerivedSync.list = [])).push(fn); }
/** c.solid / c.mesh, read when first asked: solid = { id, name, problem: '' | 'missing' | 'open' | 'empty' }; mesh = triangles in the
 *  cutter's own axes (its level's); a missing source shows the box it last filled. */
function lazySolid(w, c) {
  let got = null;
  const read = () => {
    if (got) return got;
    if (c.derived) {   // MW.1647: a family's void: the element it came from and the mesh kept with it
      let v = [], mesh = [];
      try { v = JSON.parse(String(w.readPset(c.id, CUTTER_PSET)?.Mesh || '[]')); } catch (e) { v = []; }
      for (let i = 0; i + 9 <= v.length; i += 9) mesh.push([v.slice(i, i + 3), v.slice(i + 3, i + 6), v.slice(i + 6, i + 9)]);
      got = { solid: { id: w.byGuidAny?.(c.derived) ?? anyElement(w, c.derived), name: c.name, problem: mesh.length ? '' : 'empty' }, mesh };
      return got;
    }
    const src = c.ofSolid ? freeSolidOf(w, c.source) : sourceOf(w, c.source);   // MW.1658: a free Solid marked as a cut
    let mesh = [], problem = 'missing';
    if (src) {
      let I = null;
      try { I = inv4(w.storeyWorld(c.storey)); } catch (e) { I = null; }
      if (I) mesh = worldTris(w, src.id).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2])));
      problem = closedProblem(mesh);
    }
    if (!src && c.lastBox) mesh = boxTris(c.lastBox);
    got = { solid: { id: src?.id ?? null, name: src?.name || '', problem }, mesh };
    return got;
  };
  Object.defineProperty(c, 'solid', { enumerable: true, get: () => read().solid });
  Object.defineProperty(c, 'mesh', { enumerable: true, get: () => read().mesh });
}

/** The solid's outline in its own X/Y (mm): a box is centred on the origin, a cylinder is a circle of the diameter. */
export function profilePoints(c) {
  if (c.shape === 'outline') return c.points;
  const hw = c.width / 2, hd = c.depth / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
}
/** The eight corners (or, for a cylinder, the bounding box corners) of the solid in the world (mm). */
export function cornersOf(c, M) {
  if (c.shape === 'solid') {
    if (!c.mesh.length) return [];
    const [x0, y0, z0, x1, y1, z1] = boxOfTris(c.mesh), out = [];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(apply4(M, x, y, z));
    return out;
  }
  let xs, ys;
  if (c.shape === 'cylinder') { const r = c.diameter / 2; xs = [-r, r]; ys = [-r, r]; }
  else { const p = profilePoints(c); xs = [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))]; ys = [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))]; }
  const out = [];
  for (const x of xs) for (const y of ys) for (const z of [0, c.height]) out.push(apply4(M, x, y, z));
  return out;
}
export function cutterFrame(w, c) {
  const st = w.storeyWorld(c.storey);
  return mul4(st, frameOf(c.origin, c.angles));
}

// ---------------------------------------------------------------------------------------------------------------- reading
export function readCutters(w) {
  const groups = safe(w, 'IFCGROUP'), out = [], by = new Map();
  for (const id of groups) {
    const ps = w.readPset(id, CUTTER_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false), mm = w.unitMm;
    const o = num(ps.Origin), a = num(ps.Angles);
    const c = { id, guid: val(l.GlobalId), name: val(l.Name) || '', shape: SHAPES.includes(ps.Shape) ? ps.Shape : 'box', width: Number(ps.Width || 0) * mm, depth: Number(ps.Depth || 0) * mm, height: Number(ps.Height || 0) * mm,
      diameter: Number(ps.Diameter || 0) * mm, points: ptsOf(ps.Points).map((q) => [q[0] * mm, q[1] * mm]), storey: ps.Storey || '', origin: [(o[0] || 0) * mm, (o[1] || 0) * mm, (o[2] || 0) * mm],
      angles: [a[0] || 0, a[1] || 0, a[2] || 0], targets: !ps.Targets || ps.Targets === 'all' ? 'all' : String(ps.Targets).split(',').filter(Boolean), openings: [], rel: null, failed: [],
      source: String(ps.Source || ''), ofSolid: String(ps.OfSolid || ''), derived: String(ps.Derived || ''), layer: ps.Layer === undefined || ps.Layer === '' ? null : Number(ps.Layer), lastBox: ps.LastBox ? num(ps.LastBox).map((v) => v * mm) : null,
      mode: MODES.includes(ps.Mode) ? ps.Mode : 'cut', massChanges: String(ps.Mass || '').split(';').map((x) => x.split(':')).filter((x) => x.length === 2).map(([guid, d]) => ({ guid, delta: Number(d) || 0 })) };
    if (c.shape === 'solid') lazySolid(w, c);
    out.push(c); by.set(id, c);
  }
  if (!out.length) return out;
  const H = w.hostIndex();
  for (const rid of safe(w, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false), g = by.get(r.RelatingGroup?.value);
    if (!g) continue;
    g.rel = rid;
    for (const h of r.RelatedObjects || []) {
      const ps = w.readPset(h.value, CUTTER_OPEN_PSET);
      if (ps) g.openings.push({ id: h.value, host: H.voidHost.get(h.value) ?? H.projHost.get(h.value) ?? null, element: String(ps.Element || ''), volume: Number(ps.Volume || 0), area: Number(ps.Area || 0), added: H.projHost.has(h.value) });
    }
  }
  for (const c of out) { const f = w.readPset(c.id, CUTTER_PSET)?.Failed; c.failed = f ? String(f).split(',').filter(Boolean) : []; }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- what it touches
const lpOf = (w, id) => w.api.GetLine(w.mid, id, false)?.ObjectPlacement?.value ?? null;
const guidOf = (w, id) => val(w.api.GetLine(w.mid, id, false)?.GlobalId);

/** The building masses: [{ id, guid }]. */
export function massesOf(w) {
  return safe(w, 'IFCBUILDINGELEMENTPROXY').filter((id) => w.readPset(id, MASS_PSET)).map((id) => ({ id, guid: guidOf(w, id) }));
}
/** Everything a cutting solid can cut: [{ id (the element voided), guid (the element a picked set names), own, kind, lp, curved }].
 *  A roof is voided face slab by face slab; its guid is the roof's. */
export function candidatesOf(w) {
  const out = [];
  for (const wall of readWalls(w)) out.push({ id: wall.id, guid: wall.guid, own: wall.guid, kind: 'wall', lp: wall.lp, curved: !!wall.bulge });
  for (const h of hostsOf(w)) {
    if (h.kind === 'roof') { for (const tg of h.targets) out.push({ id: tg.id, guid: h.guid, own: guidOf(w, tg.id), kind: 'roof', lp: lpOf(w, tg.id), curved: false }); }
    else if (h.lp) out.push({ id: h.id, guid: h.guid, own: h.guid, kind: h.kind, lp: h.lp, curved: false });
  }
  // any other slab, roof, ceiling or wall that has a shape (a roof plane, a floor or wall another program wrote); stairs and ramps are left out
  const have = new Set(out.map((x) => x.id)), parent = new Map();
  for (const rid of safe(w, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); for (const h of r.RelatedObjects || []) parent.set(h.value, r.RelatingObject?.value); }
  const stairs = new Set([...safe(w, 'IFCSTAIR'), ...safe(w, 'IFCSTAIRFLIGHT'), ...safe(w, 'IFCRAMP'), ...safe(w, 'IFCRAMPFLIGHT')]), roofs = new Set(safe(w, 'IFCROOF'));
  for (const [cls, kind] of [['IFCSLAB', 'floor'], ['IFCROOF', 'roof'], ['IFCCOVERING', 'ceiling'], ['IFCWALL', 'wall'], ['IFCWALLSTANDARDCASE', 'wall']]) {
    for (const id of safe(w, cls)) {
      if (have.has(id) || stairs.has(parent.get(id))) continue;
      const l = w.api.GetLine(w.mid, id, false);
      if (!l?.Representation || !l.ObjectPlacement) continue;
      const own = val(l.GlobalId), up = parent.get(id), part = roofs.has(up);
      have.add(id); out.push({ id, guid: part ? guidOf(w, up) : own, own, kind: part ? 'roof' : kind, lp: l.ObjectPlacement.value, curved: false });
    }
  }
  for (const m of massesOf(w)) out.push({ id: m.id, guid: m.guid, own: m.guid, kind: 'mass', lp: lpOf(w, m.id), curved: false });
  // MW.1658: beams, columns and free Solids (a solid marked as a cut is a tool, never cut itself)
  const listed = new Set(out.map((x) => x.id));
  for (const [cls, kind] of [['IFCBEAM', 'beam'], ['IFCCOLUMN', 'column'], ['IFCBUILDINGELEMENTPROXY', 'solid'], ['IFCFURNITURE', 'solid'], ['IFCFURNISHINGELEMENT', 'solid'], ['IFCMEMBER', 'solid'], ['IFCPLATE', 'solid'], ['IFCFOOTING', 'solid']]) {
    for (const id of safe(w, cls)) {
      if (listed.has(id)) continue;
      const ps = w.readPset(id, 'CadCraft_Solid');
      if (kind === 'solid' ? !ps : false) continue;
      if (ps && ps.Cut === 'yes') continue;
      const l = w.api.GetLine(w.mid, id, false);
      if (!l?.Representation || !l.ObjectPlacement) continue;
      listed.add(id); out.push({ id, guid: val(l.GlobalId), own: val(l.GlobalId), kind: ps ? 'solid' : kind, lp: l.ObjectPlacement.value, curved: false });
    }
  }
  return out.filter((x) => x.lp);
}
/** The engine's meshes of one element as it is now, each with its matrix in file units; [] when the engine has no such reading. */
export function meshesOf(w, id) {
  if (!w.api.geometry) return [];
  const geo = w.api.geometry(w.mid);
  return geo.pieces(id).map((p) => ({ mesh: geo.store.get(p.geomId) || p.mesh, m: p.matrix })).filter((x) => x.mesh);
}
/** The element's volume (m³) on the engine's own mesh, or null. */
export function volumeOf(w, id) {
  const list = meshesOf(w, id), k = (w.unitMm / 1000) ** 3;
  if (!list.length) return w.api.geometry ? 0 : null;
  let v = 0;
  for (const { mesh, m } of list) {
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    v += Math.abs(mesh.volume() * det) * k;
  }
  return Number.isFinite(v) ? v : null;
}
/** The corners of the element's mesh in the world (mm). */
export function worldPoints(w, id) {
  const out = [];
  for (const { mesh, m } of meshesOf(w, id)) {
    const P = mesh.pos;
    for (let i = 0; i < P.length; i += 3) out.push([0, 1, 2].map((k) => (m[k] * P[i] + m[4 + k] * P[i + 1] + m[8 + k] * P[i + 2] + m[12 + k]) * w.unitMm));
  }
  return out;
}
/** The box of the element's mesh in the world (mm): [lo, hi], or null. */
function boxOfElement(w, id) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of worldPoints(w, id)) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  return lo[0] <= hi[0] ? [lo, hi] : null;
}
/** The kinds of element Keep inside and Add work on (MW.1522); a curved wall takes none. */
export const JOINABLE = ['wall', 'floor', 'drawnfloor', 'mass'];
/** The elements the solid touches now (a box test; what takes nothing out is let go again by syncCutters, which also checks a
 *  real overlap before it adds or trims). A wall or floor ticked by name for Keep inside is listed wherever the solid is. */
export function touchedBy(w, c, cands = candidatesOf(w), boxes = new Map()) {
  if (c.shape === 'solid' && c.solid.problem) return [];
  const P = cornersOf(c, cutterFrame(w, c));
  const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k])));
  return cands.filter((e) => {
    if (c.shape === 'solid' && (e.guid === c.source || e.own === c.source)) return false;   // a solid never cuts itself
    if (c.targets !== 'all' && !c.targets.includes(e.guid)) return false;
    if (c.mode === 'keep' && e.kind !== 'mass' && c.targets !== 'all') return true;   // ticked: told when nothing would be left
    if (!boxes.has(e.id)) boxes.set(e.id, boxOfElement(w, e.id));
    const b = boxes.get(e.id);
    return !!b && [0, 1, 2].every((k) => lo[k] <= b[1][k] + SLACK && hi[k] >= b[0][k] - SLACK);
  });
}

// ---------------------------------------------------------------------------------------------------------------- writing
function check(spec) {
  const shape = SHAPES.includes(spec.shape) ? spec.shape : 'box', n = (v) => Number(v);
  if (shape === 'solid') { if (!spec.source) refuse('model.err.cutter.source'); return { shape, pts: [] }; }
  if (!(n(spec.height) > 0)) refuse('model.err.small');
  if (shape === 'box' && !(n(spec.width) > 0 && n(spec.depth) > 0)) refuse('model.err.small');
  if (shape === 'cylinder' && !(n(spec.diameter) > 0)) refuse('model.err.small');
  let pts = [];
  if (shape === 'outline') { pts = (spec.points || []).map((q) => [n(q[0]), n(q[1])]); if (polyProblem(pts)) refuse('spaces.err.outline'); if (polyArea(pts) < 0) pts.reverse(); }
  return { shape, pts };
}
const rows = (w, c) => {
  const LM = (k, mm) => [k, 'IFCLENGTHMEASURE', round(w.u(mm))], u3 = (v) => v.map((x) => round(w.u(x))).join(',');
  return [['Shape', 'IFCLABEL', c.shape], LM('Width', c.width || 0), LM('Depth', c.depth || 0), LM('Height', c.height), LM('Diameter', c.diameter || 0),
    ['Points', 'IFCTEXT', ptsText((c.points || []).map((q) => [w.u(q[0]), w.u(q[1])]))], ['Storey', 'IFCIDENTIFIER', c.storey], ['Origin', 'IFCTEXT', u3(c.origin)],
    ['Angles', 'IFCTEXT', c.angles.map((a) => round(a, 6)).join(',')], ['Targets', 'IFCTEXT', c.targets === 'all' ? 'all' : c.targets.join(',')], ['Mode', 'IFCLABEL', c.mode || 'cut'],
    ...(c.shape === 'solid' ? [['Source', 'IFCIDENTIFIER', c.source]] : []),
    ...(c.ofSolid ? [['OfSolid', 'IFCIDENTIFIER', c.ofSolid]] : []),
    ...(c.mode === 'add' || Number.isInteger(c.layer) ? [['Layer', 'IFCLABEL', Number.isInteger(c.layer) ? String(c.layer) : '']] : [])];
};
/** spec: { shape, width, depth, height, diameter, points, storey (GlobalId), origin [x,y,z] mm, angles [rx,ry,rz] degrees, targets, name, guid } */
export function addCutter(w, spec) {
  const { shape, pts } = check(spec);
  if (!readLevels(w).some((l) => l.guid === spec.storey)) refuse('model.err.nolevel');
  if (shape === 'solid') {
    const src = spec.ofSolid ? freeSolidOf(w, spec.source) : sourceOf(w, spec.source);
    if (!src) refuse('model.err.cutter.source');
    if (closedProblem(worldTris(w, src.id))) refuse('model.err.cutter.open');
  }
  const g = spec.guid || val(w.guid());
  const name = String(spec.name || '').trim() || tr('model.cutter');
  const id = w.make('IFCGROUP', g, w.ownerHistory(), w.L(name), null, w.L(CUTTER_TYPE));
  const c = { shape, width: Number(spec.width) || 0, depth: Number(spec.depth) || 0, height: Number(spec.height), diameter: Number(spec.diameter) || 0, points: pts, storey: spec.storey,
    source: shape === 'solid' ? spec.source : '', ofSolid: shape === 'solid' && spec.ofSolid ? spec.ofSolid : '', layer: Number.isInteger(spec.layer) ? spec.layer : null, origin: (spec.origin || [0, 0, 0]).map(Number), angles: (spec.angles || [0, 0, 0]).map(Number), targets: Array.isArray(spec.targets) && spec.targets.length ? spec.targets : 'all', mode: MODES.includes(spec.mode) ? spec.mode : 'cut' };
  w.upsertPset(id, CUTTER_PSET, rows(w, c));
  return { id, guid: g };
}
export function changeCutter(w, guid, ch = {}) {
  const cur = readCutters(w).find((x) => x.guid === guid);
  if (!cur) refuse('model.err.gone');
  const n = { ...cur };
  for (const k of ['width', 'depth', 'height', 'diameter']) if (Number.isFinite(ch[k])) n[k] = ch[k];
  if (MODES.includes(ch.mode)) n.mode = ch.mode;
  if (ch.layer !== undefined) n.layer = Number.isInteger(ch.layer) ? ch.layer : null;
  if (ch.points) n.points = ch.points;
  if (cur.shape === 'solid') moveSource(w, cur, ch);
  else if (SHAPES.includes(ch.shape) && ch.shape !== 'solid') n.shape = ch.shape;
  if (ch.storey) n.storey = ch.storey;
  if (ch.origin) n.origin = ch.origin.map(Number);
  if (ch.angles) n.angles = ch.angles.map(Number);
  if (ch.targets) n.targets = ch.targets === 'all' || !ch.targets.length ? 'all' : ch.targets;
  const chk = check(n); n.points = chk.pts;
  w.upsertPset(cur.id, CUTTER_PSET, rows(w, n));
  if (ch.name !== undefined && String(ch.name).trim()) { const l = w.touch(cur.id); l.Name = w.L(String(ch.name).trim()); w.write(l); }
  return cur;
}
/** Move and turn of a cutter made from a solid act on that solid: ch.moveBy [x, y, z] mm and ch.turnBy degrees (about the upright
 *  through the middle of the solid), both in the axes of the cutter's level. */
function moveSource(w, c, ch) {
  const by = (ch.moveBy || [0, 0, 0]).map(Number), turn = Number(ch.turnBy) || 0;
  if (!by.some((v) => Math.abs(v) > 1e-6) && Math.abs(turn) < 1e-9) return;
  if (c.solid.id === null) refuse('model.err.cutter.source');
  pinGuard(w, c.solid.id);
  const lp = w.touch(lpOf(w, c.solid.id)), old = lp.RelativePlacement?.value;
  const worldOf = (p) => { const h = w.api.GetWorldTransformMatrix(w.mid, p).slice(); h[12] *= w.unitMm; h[13] *= w.unitMm; h[14] *= w.unitMm; return h; };
  const S = w.storeyWorld(c.storey), [x0, y0, , x1, y1] = boxOfTris(c.mesh), mid = apply4(S, (x0 + x1) / 2, (y0 + y1) / 2, 0);
  const move = [0, 1, 2].map((k) => S[k] * by[0] + S[4 + k] * by[1] + S[8 + k] * by[2]);
  const T = mul4(frameOf([mid[0] + move[0], mid[1] + move[1], move[2]], [0, 0, turn]), frameOf([-mid[0], -mid[1], 0], [0, 0, 0]));
  const next = mul4(T, worldOf(lp.expressID));
  const local = lp.PlacementRelTo?.value ? mul4(inv4(worldOf(lp.PlacementRelTo.value)), next) : next;
  lp.RelativePlacement = w.H(w.axisFrame([local[12], local[13], local[14]], [local[8], local[9], local[10]], [local[0], local[1], local[2]]));
  w.write(lp);
  if (old) w.dropTree(old);
}
export function removeCutters(w, guids) {
  const list = readCutters(w).filter((c) => guids.includes(c.guid));
  const hosts = new Set(list.flatMap((c) => c.openings.map((o) => o.host)).filter(Boolean));
  for (const c of list) w.dropProduct([...c.openings.map((o) => o.id), c.id]);
  for (const id of hosts) deduct(w, id, 0);   // what stays cut is taken off again by syncCutters
  return list.length;
}

/** The solid's profile in its own X/Y. */
const profileOf = (w, c) => (c.shape === 'cylinder' ? w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, null, round(w.u(c.diameter / 2))) : w.profile(profilePoints(c)));
/** The source's mesh as items of a body in the axes R leads into: a face set, or a faceted BREP in IFC 2x3. */
function solidBody(w, c, R) {
  const at = new Map(), positions = [], indices = [];
  for (const t of c.mesh) {
    const ix = t.map((p) => {
      const q = apply4(R, p[0], p[1], p[2]), k = q.map((v) => Math.round(v * 100)).join(',');
      let i = at.get(k);
      if (i === undefined) { i = positions.length / 3; at.set(k, i); positions.push(...q); }
      return i;
    });
    if (ix[0] !== ix[1] && ix[1] !== ix[2] && ix[0] !== ix[2]) indices.push(...ix);
  }
  return w.bodyItems({ positions, indices });
}
/** The solid's frame in an element's own axes (mm). */
function relativeFrame(w, lp, M) {
  const hw = w.api.GetWorldTransformMatrix(w.mid, lp).slice();
  hw[12] *= w.unitMm; hw[13] *= w.unitMm; hw[14] *= w.unitMm;
  return mul4(inv4(hw), M);
}

function makeOpening(w, c, host, M) {
  const R = relativeFrame(w, host.lp, M);   // the solid in the element's own axes (mm)
  if (c.shape === 'solid') return writeFeature(w, c, host, { mesh: solidBody(w, c, R) });
  return writeFeature(w, c, host, { frame: w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]) });
}
/** An opening (IfcRelVoidsElement) or, for an added solid, a projection (IfcRelProjectsElement) on the element, marked as this
 *  cutter's. body: { mesh: { type, items } } in the element's axes, or { frame } for the cutter's own profile drawn up. */
function writeFeature(w, c, host, body, add = false) {
  const lp = w.make('IFCLOCALPLACEMENT', w.H(host.lp), w.H(body.frame ?? w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
  const cls = add ? 'IFCPROJECTIONELEMENT' : 'IFCOPENINGELEMENT';
  const oid = w.make(cls, w.guid(), w.ownerHistory(), w.L(c.name || tr('model.cutter')), null, w.L(CUTTER_TYPE), w.H(lp), null, null, ...(w.v4 ? [add ? 'NOTDEFINED' : 'RECESS'] : []));
  if (body.mesh) w.setShape(oid, [w.rep('body', 'Body', body.mesh.type, body.mesh.items)]);
  else w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(profileOf(w, c), 0, c.height)])]);
  w.make(add ? 'IFCRELPROJECTSELEMENT' : 'IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(oid));
  w.upsertPset(oid, CUTTER_OPEN_PSET, [['Cutter', 'IFCIDENTIFIER', c.guid], ['Element', 'IFCIDENTIFIER', host.guid], ['Volume', 'IFCVOLUMEMEASURE', 0]]);
  // MW.1647: a family's cut is filled by the family element (one opening per element: IFC allows it one)
  if (c.derived && !add && !c.filled && c.solid.id !== null) { w.make('IFCRELFILLSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(oid), w.H(c.solid.id)); c.filled = true; }
  return oid;
}

// ---------------------------------------------------------------------------------------------------------------- walls and floors: keep inside, add (MW.1522)
const meshOfTris = (tris) => {
  const m = new Mesh();
  for (const t of tris) { const b = m.vertexCount; for (const p of t) m.vertex(p, [0, 0, 1]); m.idx.push(b, b + 1, b + 2); }
  return m;
};
/** The solid in the axes R leads into, as closed meshes (a box or cylinder or outline: its convex prisms; a source: its mesh).
 *  A cylinder has 96 sides here. */
function solidMeshes(c, R) {
  if (c.shape === 'solid') return [meshOfTris(c.mesh.map((t) => t.map((p) => apply4(R, p[0], p[1], p[2]))))];
  let q = c;
  if (c.shape === 'cylinder') q = { ...c, shape: 'outline', points: Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * 2 * Math.PI; return [Math.cos(a) * c.diameter / 2, Math.sin(a) * c.diameter / 2]; }) };
  return prismsOf(q, R).map((pr) => {
    const n = pr.bottom.length, tris = [];
    for (let i = 1; i + 1 < n; i++) tris.push([pr.bottom[0], pr.bottom[i + 1], pr.bottom[i]], [pr.top[0], pr.top[i], pr.top[i + 1]]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push([pr.bottom[i], pr.bottom[j], pr.top[j]], [pr.bottom[i], pr.top[j], pr.top[i]]); }
    return meshOfTris(tris);
  });
}
/** The element's body as it stands (openings and what was added included) in its own axes (mm). */
function ownMesh(w, host) {
  const I = relativeFrame(w, host.lp, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return meshOfTris(worldTris(w, host.id).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2]))));
}
/** Does the solid's mesh meet the element's body? touch: a face against a face counts (grown by 1 mm), as an added plinth under a
 *  floor does. When the engine cannot say (an open body) the box test stands. */
export function meets(w, c, host, M, { touch = false } = {}) {
  if (!hasManifold()) return true;
  const body = ownMesh(w, host);
  if (body.isEmpty) return false;
  for (let piece of solidMeshes(c, relativeFrame(w, host.lp, M))) {
    if (touch) {
      const b = piece.bounds(), P = piece.pos;
      for (let i = 0; i < P.length; i++) { const k = i % 3, mid = (b.min[k] + b.max[k]) / 2, size = b.max[k] - b.min[k]; P[i] = mid + (P[i] - mid) * (size > 0 ? (size + 2) / size : 1); }
    }
    const r = boolean('INTERSECTION', body, piece);
    if (!r) return true;
    if (!r.isEmpty && Math.abs(r.volume()) > 1) return true;   // mm³
  }
  return false;
}
/** Keep inside: a box round the element less the solid, written as a closed faceted body → the opening, or null when the box
 *  has nothing outside the solid. */
function makeKeep(w, c, host, M) {
  const R = relativeFrame(w, host.lp, M), body = ownMesh(w, host), b = body.bounds();
  if (!b || !hasManifold()) throw new Error('no body or no boolean engine');   // i18n-ignore: a console note
  const P = 100, lo = b.min.map((v) => v - P), hi = b.max.map((v) => v + P);
  let out = meshOfTris(boxTris([...lo, ...hi]));
  for (const piece of solidMeshes(c, R)) {
    const next = boolean('DIFFERENCE', out, piece);
    if (!next) throw new Error('the solid could not be taken from the box');   // i18n-ignore: a console note
    out = next;
  }
  if (out.isEmpty) return null;
  const at = new Map(), positions = [], indices = [], Q = out.pos;
  const ix = out.idx.map((i) => {
    const q = [Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]].map((v) => w.u(v)), k = q.map((v) => Math.round(v * 1e6)).join(',');
    let n = at.get(k);
    if (n === undefined) { n = positions.length / 3; at.set(k, n); positions.push(Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]); }
    return n;
  });
  for (let t = 0; t < ix.length; t += 3) if (ix[t] !== ix[t + 1] && ix[t + 1] !== ix[t + 2] && ix[t] !== ix[t + 2]) indices.push(ix[t], ix[t + 1], ix[t + 2]);
  return writeFeature(w, c, host, { mesh: w.bodyItems({ positions, indices }) });
}
/** The element's material layers (from the element, else its type) and the one an added solid takes unless told otherwise:
 *  the thickest structural (or core) layer, else the thickest. */
export function layersOfHost(w, id) {
  const get = (x) => (x ? w.api.GetLine(w.mid, x, false) : null);
  let def = w.materialRel(id)?.def ?? null;
  if (!def) for (const rid of safe(w, 'IFCRELDEFINESBYTYPE')) { const r = get(rid); if ((r.RelatedObjects || []).some((h) => h.value === id)) { def = w.materialRel(r.RelatingType?.value)?.def ?? null; break; } }
  let line = get(def);
  if (line?.ForLayerSet) line = get(line.ForLayerSet.value);
  const wall = readWalls(w).find((x) => x.id === id), known = wall?.assembly?.layers;
  const layers = (line?.MaterialLayers || []).map((h, index) => {
    const l = get(h.value), mat = l?.Material?.value ?? null;
    return { index, materialId: mat, name: String(val(get(mat)?.Name) || ''), t: Number(val(l?.LayerThickness) || 0) * w.unitMm };
  });
  const structural = (l) => !!known && known.length === layers.length && (known[l.index].core || known[l.index].function === 'structure');
  const solid = layers.filter((l) => l.materialId !== null && l.t > 0), pool = solid.some(structural) ? solid.filter(structural) : solid;
  const dflt = pool.reduce((a, l) => (!a || l.t > a.t ? l : a), null);
  return { layers, dflt: dflt ? dflt.index : null };
}
/** A closed mesh (mm) as items of a body: a face set, or a faceted BREP in IFC 2x3. */
function meshBody(w, mesh) {
  const at = new Map(), positions = [], indices = [], Q = mesh.pos;
  const ix = mesh.idx.map((i) => {
    const q = [Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]], k = q.map((v) => Math.round(v * 100)).join(',');
    let n = at.get(k);
    if (n === undefined) { n = positions.length / 3; at.set(k, n); positions.push(...q); }
    return n;
  });
  for (let t = 0; t < ix.length; t += 3) if (ix[t] !== ix[t + 1] && ix[t + 1] !== ix[t + 2] && ix[t] !== ix[t + 2]) indices.push(ix[t], ix[t + 1], ix[t + 2]);
  return w.bodyItems({ positions, indices });
}
/** The added solid with the element's own openings (doors, windows, floor holes) carried on through it, so that they still go
 *  through what is added in front of them: → meshes in the element's axes, or null when no opening is in its way. Openings are
 *  taken straight on through, across a wall (its Y) or down a floor (Z); a niche or recess, which does not go through, is not. */
function clearOpenings(w, c, host, R) {
  if (!hasManifold()) return null;
  const axis = host.kind === 'wall' ? 1 : 2, H = w.hostIndex(), list = (H.voids.get(host.id) || []);
  if (!list.length) return null;
  const I = relativeFrame(w, host.lp, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const local = (id) => meshOfTris(worldTris(w, id).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2]))));
  const own = local(host.id).bounds();
  if (!own) return null;
  let pieces = solidMeshes(c, R), changed = false;
  for (const oid of list) {
    const o = local(oid), b = o.bounds();
    if (!b || b.min[axis] > own.min[axis] + 1 || b.max[axis] < own.max[axis] - 1) continue;
    for (let k = 0; k < pieces.length; k++) {
      const s = pieces[k].bounds();
      if (!s) continue;
      const lo = Math.min(b.min[axis], s.min[axis] - 1), hi = Math.max(b.max[axis], s.max[axis] + 1);
      const tunnel = local(oid), P = tunnel.pos;
      for (let i = axis; i < P.length; i += 3) P[i] = lo + (P[i] - b.min[axis]) * (hi - lo) / (b.max[axis] - b.min[axis]);
      const meet = boolean('INTERSECTION', pieces[k], tunnel);
      if (!meet || meet.isEmpty) continue;
      const rest = boolean('DIFFERENCE', pieces[k], tunnel);
      if (rest) { pieces[k] = rest; changed = true; }
    }
  }
  return changed ? pieces.filter((m) => !m.isEmpty) : null;
}
/** Add: the projection, in the material of the chosen layer (named in its property set). */
function makeProjection(w, c, host, M) {
  const R = relativeFrame(w, host.lp, M), clear = clearOpenings(w, c, host, R);
  if (clear && !clear.length) return null;   // all of it stands in an opening
  let body;
  if (clear) { const all = new Mesh(); for (const m of clear) all.append(m); body = { mesh: meshBody(w, all) }; }
  else body = c.shape === 'solid' ? { mesh: solidBody(w, c, R) } : { frame: w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]) };
  const oid = writeFeature(w, c, host, body, true);
  const { layers, dflt } = layersOfHost(w, host.id), layer = layers[Number.isInteger(c.layer) && layers[c.layer]?.materialId != null ? c.layer : dflt];
  const own = layer ? layer.materialId : (() => { const d = w.materialRel(host.id)?.def; return d && /^IFCMATERIAL$/i.test(w.api.GetLine(w.mid, d, false)?.constructor?.name || '') ? d : null; })();
  if (own != null) w.associateMaterial(oid, own);
  w.upsertPset(oid, CUTTER_OPEN_PSET, [['Layer', 'IFCLABEL', layer ? String(layer.index) : ''], ['Material', 'IFCLABEL', own != null ? String(val(w.api.GetLine(w.mid, own, false)?.Name) || '') : '']]);
  return oid;
}

// ---------------------------------------------------------------------------------------------------------------- a mass: keep inside, add
const bodyReps = (w, id) => {
  const p = w.api.GetLine(w.mid, id, false), sh = p?.Representation?.value ? w.api.GetLine(w.mid, p.Representation.value, false) : null;
  const reps = (sh?.Representations || []).map((h) => h.value);
  const body = reps.filter((r) => String(val(w.api.GetLine(w.mid, r, false)?.RepresentationIdentifier) || '').toLowerCase() === 'body');
  return body.length ? body : reps;
};
/** The mass's own solids back, every boolean round them gone. */
function unwrapMass(w, id) {
  const ps = w.readPset(id, CUTTER_MASS_PSET);
  if (!ps || !ps.RepType) return;
  const bools = new Set(safe(w, 'IFCBOOLEANRESULT'));
  for (const rid of bodyReps(w, id)) {
    const rep = w.touch(rid), dead = [];
    let changed = false;
    rep.Items = (rep.Items || []).map((h) => {
      let it = h.value;
      while (bools.has(it)) {
        const b = w.api.GetLine(w.mid, it, false);
        dead.push({ id: it, second: b.SecondOperand.value });
        it = b.FirstOperand.value; changed = true;
      }
      return w.H(it);
    });
    if (!changed) continue;
    rep.RepresentationType = w.L(ps.RepType);
    w.write(rep);
    for (const d of dead) { w.dropTree(d.second); w.touch(d.id); deleteLine(w.api, w.mid, d.id); }
  }
  w.upsertPset(id, CUTTER_MASS_PSET, [['RepType', 'IFCLABEL', '']]);
}
/** The mass's solids joined with (add) or kept inside (keep) the cutter's solid. → a function that takes this one back. */
function wrapMass(w, c, host, M) {
  const R = relativeFrame(w, host.lp, M), op = c.mode === 'keep' ? 'INTERSECTION' : 'UNION';
  if (!w.readPset(host.id, CUTTER_MASS_PSET)?.RepType) {
    const first = w.api.GetLine(w.mid, bodyReps(w, host.id)[0], false);
    w.upsertPset(host.id, CUTTER_MASS_PSET, [['RepType', 'IFCLABEL', String(val(first.RepresentationType) || 'SweptSolid')]]);
  }
  const undo = [];
  for (const rid of bodyReps(w, host.id)) {
    const rep = w.touch(rid), was = (rep.Items || []).map((h) => h.value), made = [];
    rep.Items = was.map((item, i) => {
      if (c.mode === 'add' && i > 0) return w.H(item);   // joined once
      let solids;
      if (c.shape === 'solid') solids = solidBody(w, c, R).items;
      else {
        const frame = w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]);
        solids = [w.extrudeAt(profileOf(w, c), frame, c.height)];
      }
      const b = w.make('IFCBOOLEANRESULT', w.E(op), w.H(item), w.H(solids[0]));
      made.push({ b, solid: solids[0] });
      return w.H(b);
    });
    rep.RepresentationType = w.L('CSG');
    w.write(rep);
    undo.push({ rid, was, made });
  }
  return () => {
    for (const u of undo) {
      const rep = w.touch(u.rid); rep.Items = u.was.map((x) => w.H(x)); w.write(rep);
      for (const m of u.made) { w.dropTree(m.solid); w.touch(m.b); deleteLine(w.api, w.mid, m.b); }
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------- quantities
const quantity = (w, id, set, name = 'NetVolume') => {
  const d = w.defNamed(id, set);
  for (const h of d?.line.Quantities || []) { const q = w.api.GetLine(w.mid, h.value, false); if (val(q?.Name) === name) return Number(val(name === 'NetVolume' ? q.VolumeValue : q.AreaValue)); }
  return null;
};
/** The element's two big faces, from its mesh before this cut: the unit normal (world) and where they lie along it (mm), or null. */
function facesOf(w, id) {
  const sum = new Map();   // area per direction, a direction and its opposite counted together
  const all = [];
  for (const { mesh, m } of meshesOf(w, id)) {
    const P = mesh.pos, at = (i) => [0, 1, 2].map((k) => (m[k] * P[3 * i] + m[4 + k] * P[3 * i + 1] + m[8 + k] * P[3 * i + 2] + m[12 + k]) * w.unitMm);
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => at(mesh.idx[t + j])), u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(...n);
      all.push(a, b, c);
      if (!(len > 1e-6)) continue;
      const lead = n.find((x) => Math.abs(x) > len * 1e-3) < 0 ? -1 : 1;
      n = n.map((x) => (x / len) * lead);
      const key = n.map((x) => x.toFixed(3)).join(), e = sum.get(key) || { n, area: 0 };
      e.area += len / 2; sum.set(key, e);
    }
  }
  let best = null;
  for (const e of sum.values()) if (!best || e.area > best.area) best = e;
  if (!best) return null;
  let lo = Infinity, hi = -Infinity;
  for (const p of all) { const d = p[0] * best.n[0] + p[1] * best.n[1] + p[2] * best.n[2]; if (d < lo) lo = d; if (d > hi) hi = d; }
  return { n: best.n, lo, hi };
}
/** Does the solid come out of both faces? */
function goesThrough(c, M, f) {
  if (!f || !(f.hi - f.lo > 2)) return false;
  const n = f.n, ex = Math.abs(n[2]) < 0.9 ? [-n[1], n[0], 0] : [1, 0, 0], ey = [n[1] * ex[2] - n[2] * ex[1], n[2] * ex[0] - n[0] * ex[2], n[0] * ex[1] - n[1] * ex[0]];
  return prismsOf(c, M).some((pr) => [f.lo + 0.5, f.hi - 0.5].every((d) => slicesOf(pr, n.map((x) => x * d), n, ex, ey).length > 0));
}
const AREA_OF = { Qto_WallBaseQuantities: 'NetSideArea', Qto_SlabBaseQuantities: 'NetArea', Qto_RoofBaseQuantities: 'NetArea', Qto_CoveringBaseQuantities: 'NetArea' };
/** Take `cut` m³ off (and put `add` m³ on) the element's NetVolume, and what goes right through (`through` m³) off its net area as volume ÷ thickness,
 *  each from the number it had before any cutter (0 = give it back). → the area taken off, m². */
function deduct(w, id, cut, through = 0, add = 0) {
  const set = QTOS.find((s) => quantity(w, id, s) !== null);
  const rec = w.readPset(id, DEDUCT_PSET), had = !!rec && (Number(rec.Cut) > 0 || Number(rec.Added) > 0);
  if (!set || (!(cut > 0) && !(add > 0) && !had)) return 0;
  const before = (now, written, base) => (had && written !== undefined && Math.abs(now - Number(written)) < 1e-5 ? Number(base) : now);   // rewritten since: that is the new base
  const base = before(quantity(w, id, set), rec?.Written, rec?.Base);
  const net = round(Math.max(0, base - cut + add), 6);
  w.upsertQto(id, set, [['NetVolume', 'volume', net * 1e9]]);
  const props = [['Base', 'IFCVOLUMEMEASURE', round(base, 6)], ['Written', 'IFCVOLUMEMEASURE', net], ['Cut', 'IFCVOLUMEMEASURE', round(cut, 6)], ['Added', 'IFCVOLUMEMEASURE', round(add, 6)]];
  const name = AREA_OF[set], nowA = quantity(w, id, set, name);
  let area = 0;
  if (nowA !== null) {
    const baseA = before(nowA, rec?.AreaWritten, rec?.AreaBase);
    area = base > 0 ? Math.min(baseA, through * (baseA / base)) : 0;   // base volume ÷ base area = the thickness
    const netA = round(baseA - area, 6);
    w.upsertQto(id, set, [[name, 'area', netA * 1e6]]);
    props.push(['AreaBase', 'IFCAREAMEASURE', round(baseA, 6)], ['AreaWritten', 'IFCAREAMEASURE', netA], ['Area', 'IFCAREAMEASURE', round(area, 6)]);
  }
  w.upsertPset(id, DEDUCT_PSET, props);
  return area;
}
/** Of the elements the cutters changed: id → { cut (taken out or trimmed away), add, net (m³), area (m² taken off) }. */
export function cutVolumes(w, list) {
  const out = new Map();
  for (const id of list) {
    const rec = w.readPset(id, DEDUCT_PSET);
    if (rec && (Number(rec.Cut) > 0 || Number(rec.Added) > 0)) out.set(id, { cut: Number(rec.Cut), add: Number(rec.Added || 0), net: Number(rec.Written), area: Number(rec.Area || 0) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- the sync
/** MW.1424: after a delete that is not a building-tool step (ifc-edit.js removeElements): the cutters made from a solid are brought
 *  up to date in the same undo step. → a journal to join to the delete's, or null when the file has no such cutter. */
export function followSolidSources(W, api, mid) {
  if (!safe({ api, mid }, 'IFCGROUP').length) return null;
  const w = new ModelWriter(W, api, mid);
  if (!readCutters(w).some((c) => c.shape === 'solid')) return null;
  return w.run((x) => { for (const f of addDerivedSync.list || []) f(x); syncCutters(x); return {}; }).journal;
}
/** An opening or projection of ours that no cutter claims (a copied wall brings its own along): gone. */
function orphans(w, list) {
  const mine = new Set(list.flatMap((c) => c.openings.map((o) => o.id)));
  return [...safe(w, 'IFCOPENINGELEMENT'), ...safe(w, 'IFCPROJECTIONELEMENT')].filter((id) => !mine.has(id) && val(w.api.GetLine(w.mid, id, false)?.ObjectType) === CUTTER_TYPE);
}
const noteCount = (w) => { let n = 0; for (const v of w.api.notes?.(w.mid)?.values() || []) n += Number(v) || 1; return n; };

/** Every opening, projection and boolean these cutters should have, and no other; the elements one cannot cut are named on the cutter. */
export function syncCutters(w) {
  const R = { made: 0, dropped: 0, failed: 0 };
  let list = readCutters(w);
  const lost = orphans(w, list);
  if (lost.length) { w.dropProduct(lost); R.dropped += lost.length; }
  const masses = massesOf(w);
  for (const m of masses) unwrapMass(w, m.id);
  const before = new Set(list.flatMap((c) => c.openings.map((o) => o.host)).filter(Boolean));
  const old = list.flatMap((c) => c.openings.map((o) => o.id));
  if (old.length) { w.dropProduct(old); R.dropped += old.length; }
  if (list.length) { followSleeves(w); list = readCutters(w); for (const c of list) c.openings = []; }   // MW.1279: the hosts are whole now
  const cands = list.length ? candidatesOf(w) : [], boxes = new Map(), removed = new Map(), added = new Map(), massTouched = new Set(), through = new Map(), faces = new Map();
  const levels = list.length ? new Set(readLevels(w).map((l) => l.guid)) : new Set();
  const out = new Map(list.map((c) => [c, { failed: [], made: [], change: [] }]));
  const bump = (map, id, v) => map.set(id, (map.get(id) || 0) + v);
  // MW.1522: on walls and floors what is added comes first, then what is kept inside, then what is taken out; masses go in the
  // order they always did (all their booleans first)
  const phaseOf = (c, h) => (c.mode === 'cut' ? 3 : h.kind === 'mass' ? 0 : c.mode === 'add' ? 1 : 2);
  const todo = [];
  for (const c of list) {
    const hosts = levels.has(c.storey) ? touchedBy(w, c, cands, boxes) : [];
    const M = hosts.length ? cutterFrame(w, c) : null;
    for (const h of hosts) todo.push({ c, h, M });
  }
  // the big faces and thickness of each element as it was, before anything is put on it
  for (const { h } of todo) if (h.kind !== 'mass' && !h.curved && !faces.has(h.id)) faces.set(h.id, facesOf(w, h.id));
  for (const phase of [0, 1, 2, 3]) for (const { c, h, M } of todo) {
    if (phaseOf(c, h) !== phase) continue;
    const { failed, made, change } = out.get(c);
    if (h.curved) { failed.push(h.guid); continue; }   // a curved wall takes none (as with niches)
    if (c.mode !== 'cut' && !JOINABLE.includes(h.kind)) { failed.push(h.guid); continue; }   // roofs and ceilings take Cut only
    if (c.mode === 'keep' && h.kind !== 'mass' && c.targets === 'all') continue;   // Keep inside trims only what is ticked
    const v0 = volumeOf(w, h.id), n0 = noteCount(w);
    try {
      if (c.mode !== 'cut' && h.kind === 'mass') {
        const back = wrapMass(w, c, h, M), v1 = volumeOf(w, h.id);
        if (v0 !== null && (v1 === null || !(v1 > TINY) || noteCount(w) > n0)) { back(); failed.push(h.guid); }   // nothing would be left, or it could not be made
        else { massTouched.add(h.id); change.push(h.guid + ':' + round((v1 ?? 0) - (v0 ?? 0), 6)); boxes.delete(h.id); }
        continue;
      }
      if (c.mode !== 'cut' && !meets(w, c, h, M, { touch: c.mode === 'add' })) { if (c.mode === 'keep') failed.push(h.guid); continue; }   // outside: nothing would be left
      const oid = c.mode === 'add' ? makeProjection(w, c, h, M) : c.mode === 'keep' ? makeKeep(w, c, h, M) : makeOpening(w, c, h, M);
      if (oid === null) continue;   // Keep inside with the element wholly inside the solid
      const v1 = volumeOf(w, h.id), took = v0 === null || v1 === null ? null : c.mode === 'add' ? v1 - v0 : v0 - v1;
      const nothing = c.mode === 'keep' && v1 !== null && !(v1 > TINY);
      if (nothing || (took !== null && !(took > TINY))) {   // it changes nothing: not touched after all, unless the engine said it could not
        w.dropProduct([oid]);
        if (nothing || took < -TINY || noteCount(w) > n0) failed.push(h.guid);
        continue;
      }
      if (took !== null) {
        w.upsertPset(oid, CUTTER_OPEN_PSET, [['Volume', 'IFCVOLUMEMEASURE', round(took, 6)]]);
        if (c.mode === 'add') bump(added, h.id, took);
        else {
          bump(removed, h.id, took); if (h.kind === 'mass') massTouched.add(h.id);
          if (h.kind !== 'mass' && goesThrough(c, M, faces.get(h.id))) bump(through, h.id, took);
        }
      }
      boxes.delete(h.id);
      made.push(oid); R.made++;
    } catch (e) { console.warn('cutting solid:', e); failed.push(h.guid); }   // i18n-ignore: a console note
  }
  for (const c of list) {
    const { failed, made, change } = out.get(c);
    R.failed += failed.length;
    const rel = c.rel && !isDeleted(w.api, w.mid, c.rel) ? c.rel : null;
    if (rel && made.length) { const r = w.touch(rel); r.RelatedObjects = made.map((x) => w.H(x)); w.write(r); }
    else if (rel) w.dropProduct([rel]);
    else if (made.length) w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, made.map((x) => w.H(x)), null, w.H(c.id));
    w.upsertPset(c.id, CUTTER_PSET, [['Failed', 'IFCTEXT', [...new Set(failed)].join(',')], ['Mass', 'IFCTEXT', change.join(';')]]);
    if (c.shape === 'solid' && c.solid.id !== null && c.mesh.length) w.upsertPset(c.id, CUTTER_PSET, [['LastBox', 'IFCTEXT', boxOfTris(c.mesh).map((v) => round(w.u(v), 3)).join(',')]]);
  }
  for (const id of new Set([...before, ...removed.keys(), ...added.keys()])) if (!isDeleted(w.api, w.mid, id)) deduct(w, id, removed.get(id) || 0, through.get(id) || 0, added.get(id) || 0);
  // a mass states its volume as it now stands (it has no other quantities of its own)
  for (const m of masses) if (massTouched.has(m.id) || quantity(w, m.id, MASS_QTO) !== null) { const v = volumeOf(w, m.id); if (v !== null) w.upsertQto(m.id, MASS_QTO, [['NetVolume', 'volume', v * 1e9]]); }
  return R;
}

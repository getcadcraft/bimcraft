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
 * What it cuts: straight walls, floors / drawn floors / ceilings, roofs (each face slab) and building masses. On a mass only, Mode
 * (cut | keep | add): keep = the mass becomes what lies inside the solid, add = joined to it, both written as the schema's
 * IfcBooleanResult round the mass's own solid (unwrapped and made again on every sync, so the mass is never changed for good).
 *
 * Volumes: what each cutter takes out of each element is measured on the engine's own mesh (before and after), kept on the opening
 * (CadCraft_CutterOpening.Volume, m³) and taken off the element's NetVolume (CadCraft_CutterDeduct remembers the number it had).
 * Areas: a cut that goes right through a wall, floor, ceiling or roof also takes volume ÷ thickness off its NetSideArea / NetArea
 * (CadCraft_CutterOpening.Area, m²); a recess or notch takes no area.
 *
 *   readCutters(w) → [{ id, guid, name, shape, width, depth, height, diameter, points, storey, origin, angles, targets, openings, failed }]
 *   addCutter(w, spec) · changeCutter(w, guid, ch) · removeCutters(w, guids)         (inside an op; syncCutters runs after)
 *   cutterFrame(w, c) → 4×4 (mm) the solid's frame in the world · touchedBy(w, c) → the elements it touches now
 *   syncCutters(w) → { made, dropped, failed }
 *   cutVolumes(w, ids) → Map(id → { cut, net, area }) m³ and m², of the elements the cutters have taken something out of
 */
import { ids, val, inv4, mul4, apply4, isDeleted, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { hostsOf } from './slab-openings.js';
import { polyProblem, polyArea } from './spaces-geom.js';
import { prismsOf, slice } from './cutters-shape.js';
import { t as tr } from './i18n.js';

export const CUTTER_PSET = 'CadCraft_Cutter', CUTTER_OPEN_PSET = 'CadCraft_CutterOpening', CUTTER_TYPE = 'CadCraft.CuttingSolid';
export const CUTTER_MASS_PSET = 'CadCraft_CutterMass', DEDUCT_PSET = 'CadCraft_CutterDeduct';
export const MODES = ['cut', 'keep', 'add'];
/** The sleeve preset: the gap left round a pipe or duct (mm). */
export const SLEEVE_CLEARANCE = 25;
const MASS_PSET = 'CadCraft_SiteMass';   // model-site-mass.js (not imported: it imports the ops that import this file)
const QTOS = ['Qto_WallBaseQuantities', 'Qto_SlabBaseQuantities', 'Qto_RoofBaseQuantities', 'Qto_CoveringBaseQuantities'], MASS_QTO = 'Qto_BuildingElementProxyQuantities';
const TINY = 1e-7;   // m³: less than this is nothing taken out
export const SHAPES = ['box', 'cylinder', 'outline'];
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
/** The solid's outline in its own X/Y (mm): a box is centred on the origin, a cylinder is a circle of the diameter. */
export function profilePoints(c) {
  if (c.shape === 'outline') return c.points;
  const hw = c.width / 2, hd = c.depth / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
}
/** The eight corners (or, for a cylinder, the bounding box corners) of the solid in the world (mm). */
export function cornersOf(c, M) {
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
      mode: MODES.includes(ps.Mode) ? ps.Mode : 'cut', massChanges: String(ps.Mass || '').split(';').map((x) => x.split(':')).filter((x) => x.length === 2).map(([guid, d]) => ({ guid, delta: Number(d) || 0 })) };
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
      if (ps) g.openings.push({ id: h.value, host: H.voidHost.get(h.value) ?? null, element: String(ps.Element || ''), volume: Number(ps.Volume || 0), area: Number(ps.Area || 0) });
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
  return out.filter((x) => x.lp);
}
/** The engine's meshes of one element as it is now, each with its matrix in file units; [] when the engine has no such reading. */
function meshesOf(w, id) {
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
/** The elements the solid touches now (a box test; what takes nothing out is let go again by syncCutters). */
export function touchedBy(w, c, cands = candidatesOf(w), boxes = new Map()) {
  const P = cornersOf(c, cutterFrame(w, c));
  const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k])));
  return cands.filter((e) => {
    if (c.targets !== 'all' && !c.targets.includes(e.guid)) return false;
    if (c.mode !== 'cut' && e.kind !== 'mass') return false;   // Keep inside and Add are for masses only
    if (!boxes.has(e.id)) boxes.set(e.id, boxOfElement(w, e.id));
    const b = boxes.get(e.id);
    return !!b && [0, 1, 2].every((k) => lo[k] <= b[1][k] + SLACK && hi[k] >= b[0][k] - SLACK);
  });
}

// ---------------------------------------------------------------------------------------------------------------- writing
function check(spec) {
  const shape = SHAPES.includes(spec.shape) ? spec.shape : 'box', n = (v) => Number(v);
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
    ['Angles', 'IFCTEXT', c.angles.map((a) => round(a, 6)).join(',')], ['Targets', 'IFCTEXT', c.targets === 'all' ? 'all' : c.targets.join(',')], ['Mode', 'IFCLABEL', c.mode || 'cut']];
};
/** spec: { shape, width, depth, height, diameter, points, storey (GlobalId), origin [x,y,z] mm, angles [rx,ry,rz] degrees, targets, name, guid } */
export function addCutter(w, spec) {
  const { shape, pts } = check(spec);
  if (!readLevels(w).some((l) => l.guid === spec.storey)) refuse('model.err.nolevel');
  const g = spec.guid || val(w.guid());
  const name = String(spec.name || '').trim() || tr('model.cutter');
  const id = w.make('IFCGROUP', g, w.ownerHistory(), w.L(name), null, w.L(CUTTER_TYPE));
  const c = { shape, width: Number(spec.width) || 0, depth: Number(spec.depth) || 0, height: Number(spec.height), diameter: Number(spec.diameter) || 0, points: pts, storey: spec.storey,
    origin: (spec.origin || [0, 0, 0]).map(Number), angles: (spec.angles || [0, 0, 0]).map(Number), targets: Array.isArray(spec.targets) && spec.targets.length ? spec.targets : 'all', mode: MODES.includes(spec.mode) ? spec.mode : 'cut' };
  w.upsertPset(id, CUTTER_PSET, rows(w, c));
  return { id, guid: g };
}
export function changeCutter(w, guid, ch = {}) {
  const cur = readCutters(w).find((x) => x.guid === guid);
  if (!cur) refuse('model.err.gone');
  const n = { ...cur };
  for (const k of ['width', 'depth', 'height', 'diameter']) if (Number.isFinite(ch[k])) n[k] = ch[k];
  if (MODES.includes(ch.mode)) n.mode = ch.mode;
  if (ch.points) n.points = ch.points;
  if (ch.origin) n.origin = ch.origin.map(Number);
  if (ch.angles) n.angles = ch.angles.map(Number);
  if (ch.targets) n.targets = ch.targets === 'all' || !ch.targets.length ? 'all' : ch.targets;
  const chk = check(n); n.points = chk.pts;
  w.upsertPset(cur.id, CUTTER_PSET, rows(w, n));
  if (ch.name !== undefined && String(ch.name).trim()) { const l = w.touch(cur.id); l.Name = w.L(String(ch.name).trim()); w.write(l); }
  return cur;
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
/** The solid's frame in an element's own axes (mm). */
function relativeFrame(w, lp, M) {
  const hw = w.api.GetWorldTransformMatrix(w.mid, lp).slice();
  hw[12] *= w.unitMm; hw[13] *= w.unitMm; hw[14] *= w.unitMm;
  return mul4(inv4(hw), M);
}

function makeOpening(w, c, host, M) {
  const R = relativeFrame(w, host.lp, M);   // the solid in the element's own axes (mm)
  const frame = w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]);
  const lp = w.make('IFCLOCALPLACEMENT', w.H(host.lp), w.H(frame));
  const oid = w.make('IFCOPENINGELEMENT', w.guid(), w.ownerHistory(), w.L(c.name || tr('model.cutter')), null, w.L(CUTTER_TYPE), w.H(lp), null, null, ...(w.v4 ? ['RECESS'] : []));
  const prof = profileOf(w, c);
  w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(prof, 0, c.height)])]);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(oid));
  w.upsertPset(oid, CUTTER_OPEN_PSET, [['Cutter', 'IFCIDENTIFIER', c.guid], ['Element', 'IFCIDENTIFIER', host.guid], ['Volume', 'IFCVOLUMEMEASURE', 0]]);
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
      const frame = w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]);
      const solid = w.extrudeAt(profileOf(w, c), frame, c.height);
      const b = w.make('IFCBOOLEANRESULT', w.E(op), w.H(item), w.H(solid));
      made.push({ b, solid });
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
  return prismsOf(c, M).some((pr) => [f.lo + 0.5, f.hi - 0.5].every((d) => slice(pr, n.map((x) => x * d), n, ex, ey).length >= 3));
}
const AREA_OF = { Qto_WallBaseQuantities: 'NetSideArea', Qto_SlabBaseQuantities: 'NetArea', Qto_RoofBaseQuantities: 'NetArea', Qto_CoveringBaseQuantities: 'NetArea' };
/** Take `cut` m³ off the element's NetVolume, and what goes right through (`through` m³) off its net area as volume ÷ thickness,
 *  each from the number it had before any cutter (0 = give it back). → the area taken off, m². */
function deduct(w, id, cut, through = 0) {
  const set = QTOS.find((s) => quantity(w, id, s) !== null);
  const rec = w.readPset(id, DEDUCT_PSET), had = !!rec && Number(rec.Cut) > 0;
  if (!set || (!(cut > 0) && !had)) return 0;
  const before = (now, written, base) => (had && written !== undefined && Math.abs(now - Number(written)) < 1e-5 ? Number(base) : now);   // rewritten since: that is the new base
  const base = before(quantity(w, id, set), rec?.Written, rec?.Base);
  const net = round(Math.max(0, base - cut), 6);
  w.upsertQto(id, set, [['NetVolume', 'volume', net * 1e9]]);
  const props = [['Base', 'IFCVOLUMEMEASURE', round(base, 6)], ['Written', 'IFCVOLUMEMEASURE', net], ['Cut', 'IFCVOLUMEMEASURE', round(cut, 6)]];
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
/** Of the elements the cutters took something out of: id → { cut, net } (m³). */
export function cutVolumes(w, list) {
  const out = new Map();
  for (const id of list) {
    const rec = w.readPset(id, DEDUCT_PSET);
    if (rec && Number(rec.Cut) > 0) out.set(id, { cut: Number(rec.Cut), net: Number(rec.Written), area: Number(rec.Area || 0) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- the sync
/** An opening of ours that no cutter claims (a copied wall brings its own along): gone. */
function orphans(w, list) {
  const mine = new Set(list.flatMap((c) => c.openings.map((o) => o.id)));
  return safe(w, 'IFCOPENINGELEMENT').filter((id) => !mine.has(id) && val(w.api.GetLine(w.mid, id, false)?.ObjectType) === CUTTER_TYPE);
}
const noteCount = (w) => { let n = 0; for (const v of w.api.notes?.(w.mid)?.values() || []) n += Number(v) || 1; return n; };

/** Every opening and boolean these cutters should have, and no other; the elements one cannot cut are named on the cutter. */
export function syncCutters(w) {
  const R = { made: 0, dropped: 0, failed: 0 }, list = readCutters(w);
  const lost = orphans(w, list);
  if (lost.length) { w.dropProduct(lost); R.dropped += lost.length; }
  const masses = massesOf(w);
  for (const m of masses) unwrapMass(w, m.id);
  const before = new Set(list.flatMap((c) => c.openings.map((o) => o.host)).filter(Boolean));
  const old = list.flatMap((c) => c.openings.map((o) => o.id));
  if (old.length) { w.dropProduct(old); R.dropped += old.length; }
  const cands = list.length ? candidatesOf(w) : [], boxes = new Map(), removed = new Map(), massTouched = new Set(), through = new Map(), faces = new Map();
  const levels = list.length ? new Set(readLevels(w).map((l) => l.guid)) : new Set();
  for (const c of list) {
    const failed = [], made = [], change = [];
    const hosts = levels.has(c.storey) ? touchedBy(w, c, cands, boxes) : [];
    const M = hosts.length ? cutterFrame(w, c) : null;
    for (const h of hosts) {
      if (h.curved) { failed.push(h.guid); continue; }   // a curved wall takes none (as with niches)
      const v0 = volumeOf(w, h.id), n0 = noteCount(w);
      try {
        if (c.mode !== 'cut') {
          const back = wrapMass(w, c, h, M), v1 = volumeOf(w, h.id);
          if (v0 !== null && (v1 === null || !(v1 > TINY) || noteCount(w) > n0)) { back(); failed.push(h.guid); }   // nothing would be left, or it could not be made
          else { massTouched.add(h.id); change.push(h.guid + ':' + round((v1 ?? 0) - (v0 ?? 0), 6)); boxes.delete(h.id); }
          continue;
        }
        if (h.kind !== 'mass' && !faces.has(h.id)) faces.set(h.id, facesOf(w, h.id));
        const oid = makeOpening(w, c, h, M), v1 = volumeOf(w, h.id), took = v0 === null ? null : v0 - v1;
        if (took !== null && !(took > TINY)) {   // it takes nothing out: not touched after all, unless the engine said it could not
          w.dropProduct([oid]);
          if (took < -TINY || noteCount(w) > n0) failed.push(h.guid);
          continue;
        }
        if (took !== null) {
          w.upsertPset(oid, CUTTER_OPEN_PSET, [['Volume', 'IFCVOLUMEMEASURE', round(took, 6)]]); removed.set(h.id, (removed.get(h.id) || 0) + took); if (h.kind === 'mass') massTouched.add(h.id);
          if (h.kind !== 'mass' && goesThrough(c, M, faces.get(h.id))) through.set(h.id, (through.get(h.id) || 0) + took);
        }
        made.push(oid); R.made++;
      } catch (e) { console.warn('cutting solid:', e); failed.push(h.guid); }   // i18n-ignore: a console note
    }
    R.failed += failed.length;
    const rel = c.rel && !isDeleted(w.api, w.mid, c.rel) ? c.rel : null;
    if (rel && made.length) { const r = w.touch(rel); r.RelatedObjects = made.map((x) => w.H(x)); w.write(r); }
    else if (rel) w.dropProduct([rel]);
    else if (made.length) w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, made.map((x) => w.H(x)), null, w.H(c.id));
    w.upsertPset(c.id, CUTTER_PSET, [['Failed', 'IFCTEXT', [...new Set(failed)].join(',')], ['Mass', 'IFCTEXT', change.join(';')]]);
  }
  for (const id of new Set([...before, ...removed.keys()])) if (!isDeleted(w.api, w.mid, id)) deduct(w, id, removed.get(id) || 0, through.get(id) || 0);
  // a mass states its volume as it now stands (it has no other quantities of its own)
  for (const m of masses) if (massTouched.has(m.id) || quantity(w, m.id, MASS_QTO) !== null) { const v = volumeOf(w, m.id); if (v !== null) w.upsertQto(m.id, MASS_QTO, [['NetVolume', 'volume', v * 1e9]]); }
  return R;
}

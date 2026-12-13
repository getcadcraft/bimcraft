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
 * Built in lane 1: walls (straight) and floors / drawn floors / ceilings. Not yet: roofs, masses and their three modes, plan and
 * section cut drawings, schedule deductions, the ghost and its view switch.
 *
 *   readCutters(w) → [{ id, guid, name, shape, width, depth, height, diameter, points, storey, origin, angles, targets, openings, failed }]
 *   addCutter(w, spec) · changeCutter(w, guid, ch) · removeCutters(w, guids)         (inside an op; syncCutters runs after)
 *   cutterFrame(w, c) → 4×4 (mm) the solid's frame in the world · touchedBy(w, c) → the elements it touches now
 *   syncCutters(w) → { made, dropped, failed }
 */
import { ids, val, inv4, mul4, apply4, isDeleted } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { hostsOf } from './slab-openings.js';
import { polyProblem, polyArea } from './spaces-geom.js';
import { t as tr } from './i18n.js';

export const CUTTER_PSET = 'CadCraft_Cutter', CUTTER_OPEN_PSET = 'CadCraft_CutterOpening', CUTTER_TYPE = 'CadCraft.CuttingSolid';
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
      angles: [a[0] || 0, a[1] || 0, a[2] || 0], targets: !ps.Targets || ps.Targets === 'all' ? 'all' : String(ps.Targets).split(',').filter(Boolean), openings: [], rel: null, failed: [] };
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
      if (ps) g.openings.push({ id: h.value, host: H.voidHost.get(h.value) ?? null });
    }
  }
  for (const c of out) { const f = w.readPset(c.id, CUTTER_PSET)?.Failed; c.failed = f ? String(f).split(',').filter(Boolean) : []; }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- what it touches
/** The elements the solid touches now: [{ id, guid, kind, lp, curved }]. A conservative box test in each element's own axes. */
export function touchedBy(w, c) {
  const M = cutterFrame(w, c), P = cornersOf(c, M), out = [];
  const world = (lp) => { const m = w.api.GetWorldTransformMatrix(w.mid, lp).slice(); m[12] *= w.unitMm; m[13] *= w.unitMm; m[14] *= w.unitMm; return m; };
  const inLocal = (lp) => { const I = inv4(world(lp)); return P.map((p) => apply4(I, p[0], p[1], p[2])); };
  const hit = (pts, lo, hi) => [0, 1, 2].every((k) => Math.min(...pts.map((p) => p[k])) <= hi[k] + SLACK && Math.max(...pts.map((p) => p[k])) >= lo[k] - SLACK);
  for (const wall of readWalls(w)) {
    const loc = inLocal(wall.lp), t = wall.t || 0;
    // a tapered wall is read at its thickest here; the reader's own boolean does the exact carving
    if (hit(loc, [0, -t / 2 - 1, 0], [wall.len, t / 2 + 1, wall.height])) out.push({ id: wall.id, guid: wall.guid, kind: 'wall', lp: wall.lp, curved: !!wall.bulge });
  }
  for (const h of hostsOf(w)) {
    if (h.kind === 'roof' || !h.lp) continue;   // roofs and masses: lane 2
    const loc = inLocal(h.lp), xs = h.outline.poly.map((p) => p[0]), ys = h.outline.poly.map((p) => p[1]);
    if (hit(loc, [Math.min(...xs), Math.min(...ys), h.zRel[0]], [Math.max(...xs), Math.max(...ys), h.zRel[1]])) out.push({ id: h.id, guid: h.guid, kind: h.kind, lp: h.lp, curved: false });
  }
  return c.targets === 'all' ? out : out.filter((x) => c.targets.includes(x.guid));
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
    ['Angles', 'IFCTEXT', c.angles.map((a) => round(a, 6)).join(',')], ['Targets', 'IFCTEXT', c.targets === 'all' ? 'all' : c.targets.join(',')]];
};
/** spec: { shape, width, depth, height, diameter, points, storey (GlobalId), origin [x,y,z] mm, angles [rx,ry,rz] degrees, targets, name, guid } */
export function addCutter(w, spec) {
  const { shape, pts } = check(spec);
  if (!readLevels(w).some((l) => l.guid === spec.storey)) refuse('model.err.nolevel');
  const g = spec.guid || val(w.guid());
  const name = String(spec.name || '').trim() || tr('model.cutter');
  const id = w.make('IFCGROUP', g, w.ownerHistory(), w.L(name), null, w.L(CUTTER_TYPE));
  const c = { shape, width: Number(spec.width) || 0, depth: Number(spec.depth) || 0, height: Number(spec.height), diameter: Number(spec.diameter) || 0, points: pts, storey: spec.storey,
    origin: (spec.origin || [0, 0, 0]).map(Number), angles: (spec.angles || [0, 0, 0]).map(Number), targets: Array.isArray(spec.targets) && spec.targets.length ? spec.targets : 'all' };
  w.upsertPset(id, CUTTER_PSET, rows(w, c));
  return { id, guid: g };
}
export function changeCutter(w, guid, ch = {}) {
  const cur = readCutters(w).find((x) => x.guid === guid);
  if (!cur) refuse('model.err.gone');
  const n = { ...cur };
  for (const k of ['width', 'depth', 'height', 'diameter']) if (Number.isFinite(ch[k])) n[k] = ch[k];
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
  for (const c of list) w.dropProduct([...c.openings.map((o) => o.id), c.id]);
  return list.length;
}

function makeOpening(w, c, host, M) {
  const hw = w.api.GetWorldTransformMatrix(w.mid, host.lp).slice();
  hw[12] *= w.unitMm; hw[13] *= w.unitMm; hw[14] *= w.unitMm;
  const R = mul4(inv4(hw), M);   // the solid in the element's own axes (mm)
  const frame = w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]);
  const lp = w.make('IFCLOCALPLACEMENT', w.H(host.lp), w.H(frame));
  const oid = w.make('IFCOPENINGELEMENT', w.guid(), w.ownerHistory(), w.L(c.name || tr('model.cutter')), null, w.L(CUTTER_TYPE), w.H(lp), null, null, ...(w.v4 ? ['RECESS'] : []));
  const prof = c.shape === 'cylinder' ? w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, null, round(w.u(c.diameter / 2))) : w.profile(profilePoints(c));
  w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(prof, 0, c.height)])]);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(oid));
  w.upsertPset(oid, CUTTER_OPEN_PSET, [['Cutter', 'IFCIDENTIFIER', c.guid], ['Element', 'IFCIDENTIFIER', host.guid]]);
  return oid;
}

/** Every opening these cutters should have, and no other; the elements one cannot cut are named on the cutter. */
export function syncCutters(w) {
  const R = { made: 0, dropped: 0, failed: 0 }, list = readCutters(w);
  if (!list.length) return R;
  for (const c of list) {
    const hosts = touchedBy(w, c), M = cutterFrame(w, c), failed = [], made = [];
    if (c.openings.length) { w.dropProduct(c.openings.map((o) => o.id)); R.dropped += c.openings.length; }
    for (const h of hosts) {
      if (h.curved) { failed.push(h.guid); continue; }   // a curved wall takes none (as with niches)
      try { made.push(makeOpening(w, c, h, M)); R.made++; } catch (e) { failed.push(h.guid); }
    }
    R.failed += failed.length;
    const rel = c.rel && !isDeleted(w.api, w.mid, c.rel) ? c.rel : null;
    if (rel && made.length) { const r = w.touch(rel); r.RelatedObjects = made.map((x) => w.H(x)); w.write(r); }
    else if (rel) w.dropProduct([rel]);
    else if (made.length) w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, made.map((x) => w.H(x)), null, w.H(c.id));
    w.upsertPset(c.id, CUTTER_PSET, [['Failed', 'IFCTEXT', failed.join(',')]]);
  }
  return R;
}

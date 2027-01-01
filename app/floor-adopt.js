/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-adopt.js — a flat floor slab another program wrote is turned into a floor the drawing tools edit (outline grips, thickness,
 * level, holes). No DOM: tools/bimcraft-test/floor-adopt-test.mjs runs it in Node; wall-adopt-ui.js offers it.
 *
 *   floorAdoptable(w, guid)       → { ok: true, info } | { ok: false, reason }    the slab on its own
 *   floorAdoptPlan(w, guids)      → { convert: [info], refused: [{ guid, name, reason }], already: [guid] }   read only
 *   fixedFloorsOn(w, storeyGuid)  → the slabs of a level that are floors in kind and not editable yet (GlobalIds)
 *   fixedFloorsAll(w)             → the same over every level
 *   adoptFloors(guids)            → op: one change, one undo step; the result carries `converted` and `refused`
 *   adoptBoth(wallGuids, floorGuids, memberGuids) → op: walls, floors, beams and columns in ONE undo step (the offer when a file opens, the command)
 *   REASONS                       every `reason` (words: adopt.why.<reason>; the walls' words are reused where they mean the same)
 *
 * The rule is "the same shape or not at all". The slab keeps its line in the file (GlobalId, name, property sets, type, material, level);
 * it gets a placement at its level's origin, a body of its outline swept down from its top (the shape a drawn floor has), and the
 * CadCraft_DrawnFloor set model-floors.js readDrawnFloors reads (Points, Thickness, Offset = the top above the level). Its openings that
 * go right through become the floor's holes (CadCraft_FloorOpening); the inner outlines of its profile become holes the same way.
 * A slab that is not flat, has a curved edge, a cut body or an opening that does not go through is left as it is, with the reason.
 * Nothing the file may share is deleted: imported points, directions and property lines are often used by many elements.
 */
import { ids, val, inv4, mul4 } from './ifc-util.js';
import { op } from './model-ops.js';
import { isPinned } from './pin-core.js';
import { readDrawnFloors, writeFloorShape, writeOpening, polyProblem, inside, DRAWN_PSET, OPENING_PSET } from './model-floors.js';
import { FLOOR_PSET } from './model-slabs.js';
import { round } from './model-write.js';
import { adoptMembersIn } from './member-adopt.js';
import { hang, release, dress, sharing, unshare, reps, frame, adoptWallsIn } from './wall-adopt.js';

export const TOL = 1;   // mm
export const REASONS = ['missing', 'kind', 'pinned', 'level', 'parts', 'noBody', 'faceted', 'clipSolid', 'curved', 'sloped', 'opening', 'mismatch'];
const PROPS_UNSHARE = ['Pset_SlabCommon', 'Qto_SlabBaseQuantities'];
// property sets the app puts on ANY element it opens (numbers, pins, keynotes, notes): they do not make a slab ours
const MINE = /^CadCraft_(?!(ElementNumbers?|ObjectUnits|Pin|Keynote|SourceAttributes|Render|Class\w*|Phase\w*|Option\w*|Comment\w*|Tag\w*|Mark\w*|Link\w*)$)/;
const FLOORISH = /^(FLOOR|BASESLAB|NOTDEFINED|USERDEFINED)?$/i;

const cls = (o) => String(o?.constructor?.name || '').toUpperCase();
const get = (w, h) => { const id = typeof h === 'number' ? h : h?.value; return typeof id === 'number' && id > 0 ? w.api.GetLine(w.mid, id, false) : null; };
const nums = (a) => (a || []).map((v) => Number(val(v)));
const unit = (v) => { const l = Math.hypot(...v); return l ? v.map((x) => x / l) : v; };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const apply = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
const turn = (M, d) => [M[0] * d[0] + M[4] * d[1] + M[8] * d[2], M[1] * d[0] + M[5] * d[1] + M[9] * d[2], M[2] * d[0] + M[6] * d[1] + M[10] * d[2]];
const world = (w, lp) => { const M = Array.from(w.api.GetWorldTransformMatrix(w.mid, lp)); M[12] *= w.unitMm; M[13] *= w.unitMm; M[14] *= w.unitMm; return M; };
const ptsText = (p) => p.map((q) => round(q[0], 3) + ',' + round(q[1], 3)).join(';');
class Refuse extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const refuse = (reason) => { throw new Refuse(reason); };
const no = (reason) => ({ ok: false, reason });

// ----------------------------------------------------------------------------------------------------- reading a shape
/** The corners (mm, profile axes) of a closed curve made of straight edges; an arc or any other curve refuses with `curved`. */
function curvePoints(w, h) {
  const curve = get(w, h), k = cls(curve), mm = (q) => [q[0] * w.unitMm, q[1] * w.unitMm];
  let pts;
  if (k === 'IFCPOLYLINE') pts = curve.Points.map((q) => mm(nums(get(w, q).Coordinates)));
  else if (k === 'IFCINDEXEDPOLYCURVE') {
    if ((curve.Segments || []).some((s) => /ARCINDEX/i.test(cls(s) + ' ' + String(s?.name || s?.typeName || '')))) refuse('curved');
    pts = (get(w, curve.Points)?.CoordList || []).map((q) => mm(nums(q)));
  } else refuse('curved');
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.01) pts.pop();
  pts = pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01);   // a repeated point is no corner
  if (pts.length < 3) refuse('noBody');
  return pts;
}
/** A profile → { outer, holes: [ring…] } in the profile's axes (mm). */
function profileRings(w, h) {
  const p = get(w, h), c = cls(p);
  if (c === 'IFCRECTANGLEPROFILEDEF') {
    const M = frame(w, p.Position), x = Number(val(p.XDim)) * w.unitMm / 2, y = Number(val(p.YDim)) * w.unitMm / 2;
    return { outer: [[-x, -y], [x, -y], [x, y], [-x, y]].map((q) => apply(M, [q[0], q[1], 0]).slice(0, 2)), holes: [] };
  }
  if (c === 'IFCARBITRARYCLOSEDPROFILEDEF') return { outer: curvePoints(w, p.OuterCurve), holes: [] };
  if (c === 'IFCARBITRARYPROFILEDEFWITHVOIDS') return { outer: curvePoints(w, p.OuterCurve), holes: (p.InnerCurves || []).map((q) => curvePoints(w, q)) };
  if (/^IFC(CIRCLE|ELLIPSE)/.test(c)) refuse('curved');
  return refuse('faceted');
}
/**
 * A product's body as ONE straight extrusion, in the level's axes (mm): { itemId, outer, holes, z (the profile plane), up (the push is +1 up, -1 down),
 * depth } or a refusal. `rel` carries the product's placement to the level's axes.
 */
function slabBody(w, line, rel) {
  const body = reps(w, line).filter((r) => /^(Body)?$/i.test(r.ident));
  if (!body.length) refuse('noBody');
  if (body.some((r) => /^(Clipping|CSG)$/i.test(r.type) || (r.line.Items || []).some((h) => /BOOLEAN/.test(cls(get(w, h)))))) refuse('clipSolid');
  if (body.length > 1 || (body[0].line.Items || []).length !== 1) refuse('faceted');
  const itemId = body[0].line.Items[0].value, s = get(w, itemId);
  if (cls(s) !== 'IFCEXTRUDEDAREASOLID') refuse('faceted');
  const M = mul4(rel, frame(w, s.Position)), depth = Number(val(s.Depth)) * w.unitMm;
  const dir = turn(M, unit(nums(get(w, s.ExtrudedDirection).DirectionRatios))), normal = turn(M, [0, 0, 1]);
  if (!(depth > 0)) refuse('noBody');
  const ring = profileRings(w, s.SweptArea);
  // flat: the profile plane lies level, and the push is square to it (up or down)
  if (Math.abs(Math.abs(normal[2]) - 1) > 1e-6 || Math.abs(Math.abs(dot(unit(dir), normal)) - 1) > 1e-6 || Math.abs(Math.abs(dir[2]) / Math.hypot(...dir) - 1) > 1e-6) refuse('sloped');
  const at = (q) => apply(M, [q[0], q[1], 0]);
  const outer = ring.outer.map(at), holes = ring.holes.map((r) => r.map(at));
  return { itemId, outer: outer.map((p) => [p[0], p[1]]), holes: holes.map((r) => r.map((p) => [p[0], p[1]])), z: outer[0][2], up: dir[2] > 0 ? 1 : -1, depth };
}

function context(w) {
  const parts = new Set(), ours = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value && (r.RelatedObjects || []).length) parts.add(r.RelatingObject.value); }
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false), d = get(w, r.RelatingPropertyDefinition);
    if (MINE.test(String(val(d?.Name) || ''))) for (const h of r.RelatedObjects || []) ours.add(h.value);
  }
  return { storeyOf: w.storeyOf(), host: w.hostIndex(), parts, ours };
}
const slabIds = (w) => new Set(ids(w.api, w.mid, 'IFCSLAB'));
const kindOk = (w, id) => FLOORISH.test(String(val(w.api.GetLine(w.mid, id, false)?.PredefinedType) || ''));

/** Everything about one slab that the change needs, or a refusal. */
function inspect(w, id, ctx) {
  const line = w.api.GetLine(w.mid, id, false), guid = val(line.GlobalId);
  if (isPinned(w, id)) refuse('pinned');
  if (ctx.ours.has(id)) refuse('kind');
  if (!kindOk(w, id)) refuse('kind');
  const storey = ctx.storeyOf.get(id), stLine = storey ? w.api.GetLine(w.mid, storey, false) : null;
  if (cls(stLine) !== 'IFCBUILDINGSTOREY' || !stLine.ObjectPlacement) refuse('level');
  const lp = line.ObjectPlacement?.value;
  if (!lp || cls(get(w, lp)) !== 'IFCLOCALPLACEMENT') refuse('level');
  if (ctx.parts.has(id)) refuse('parts');
  if (!line.Representation) refuse('noBody');
  const stM = world(w, stLine.ObjectPlacement.value);
  if (Math.abs(stM[10] - 1) > 1e-6) refuse('level');
  const rel = mul4(inv4(stM), world(w, lp));
  const body = slabBody(w, line, rel);
  const bottom = body.up > 0 ? body.z : body.z - body.depth, top = bottom + body.depth;
  if (!(body.depth >= 10)) refuse('noBody');
  const outline = body.outer;
  // the floor stores its corners in the file's units with three decimals: a corner that cannot be kept within TOL/2 is refused, never rounded
  const keeps = (r) => r.every((q) => q.every((v) => Math.abs(Math.round(v / w.unitMm * 1000) / 1000 * w.unitMm - v) <= TOL / 2));
  if (!keeps(outline) || body.holes.some((r) => !keeps(r))) refuse('mismatch');
  if (polyProblem(outline)) refuse('mismatch');
  const holes = body.holes.map((r) => ({ points: r, lp: null, id: null }));
  for (const oid of ctx.host.voids.get(id) || []) {
    const ol = w.api.GetLine(w.mid, oid, false), olp = ol.ObjectPlacement?.value;
    if (!olp || cls(get(w, olp)) !== 'IFCLOCALPLACEMENT' || (ctx.host.fills.get(oid) || []).length) refuse('opening');
    let e;
    try { e = slabBody(w, ol, mul4(inv4(stM), world(w, olp))); } catch (x) { if (x instanceof Refuse) refuse('opening'); throw x; }
    const ob = e.up > 0 ? e.z : e.z - e.depth;
    if (e.holes.length || ob > bottom + 0.5 || ob + e.depth < top - 0.5 || !keeps(e.outer) || polyProblem(e.outer)) refuse('opening');   // right through only
    holes.push({ points: e.outer, lp: olp, id: oid, itemId: e.itemId });
  }
  for (const h of holes) if (!inside(outline, h.points) || polyProblem(h.points)) refuse('opening');
  for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) if (overlap(holes[i].points, holes[j].points)) refuse('opening');
  return { id, guid, name: String(val(line.Name) || ''), storey, lp, itemId: body.itemId, points: outline, holes, thickness: body.depth, offset: top };
}
/** Two hole outlines touch or cover each other (a corner of one inside the other, or crossing edges). */
function overlap(a, b) {
  const poly = (p, q) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; } return c; };
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (a.some((q) => poly(b, q)) || b.some((q) => poly(a, q))) return true;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i], q = a[(i + 1) % a.length], r = b[j], s = b[(j + 1) % b.length];
    if (o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0) return true;
  }
  return false;
}

export function floorAdoptable(w, guid) {
  const id = w.byGuid(guid);
  if (!id || !slabIds(w).has(id)) return no('missing');
  try { return { ok: true, info: inspect(w, id, context(w)) }; }
  catch (e) { if (e instanceof Refuse) return no(e.reason); console.warn('floor-adopt', e); return no('faceted'); }   // i18n-ignore: a console note
}

export function floorAdoptPlan(w, guids) {
  const ctx = context(w), slabs = slabIds(w), done = new Set(readDrawnFloors(w).map((x) => x.guid));
  const convert = [], refused = [], already = [];
  const nameOf = (id) => String(val(w.api.GetLine(w.mid, id, false)?.Name) || '');
  for (const guid of new Set(guids)) {
    if (done.has(guid)) { already.push(guid); continue; }
    const id = w.byGuid(guid);
    if (!id || !slabs.has(id)) { refused.push({ guid, name: '', reason: 'missing' }); continue; }
    try { convert.push(inspect(w, id, ctx)); }
    catch (e) {
      if (!(e instanceof Refuse)) console.warn('floor-adopt', e);   // i18n-ignore: a console note
      refused.push({ guid, name: nameOf(id), reason: e instanceof Refuse ? e.reason : 'faceted' });
    }
  }
  return { convert, refused, already };
}

/** The floor slabs a drawing tool cannot edit yet, by level id (a Map: storey id → [GlobalId]). */
function fixedByLevel(w) {
  const ctx = context(w), out = new Map();
  for (const id of slabIds(w)) {
    if (ctx.ours.has(id) || !kindOk(w, id)) continue;
    const st = ctx.storeyOf.get(id);
    if (!st) continue;
    if (!out.has(st)) out.set(st, []);
    out.get(st).push(w.guidOf(id));
  }
  return out;
}
/** A cheap test for a picked element: a floor slab of ours or not (the plan says the rest). */
export function isFixedFloor(w, id) {
  return slabIds(w).has(id) && kindOk(w, id) && !w.readPset(id, DRAWN_PSET) && !w.readPset(id, FLOOR_PSET);
}
export function fixedFloorsOn(w, storeyGuid) { return fixedByLevel(w).get(w.byGuid(storeyGuid)) || []; }
export function fixedFloorsAll(w) { return [...fixedByLevel(w).values()].flat(); }

// -------------------------------------------------------------------------------------------------------- writing
function writeOne(w, c, placements, shared) {
  const stLp = w.api.GetLine(w.mid, c.storey, false).ObjectPlacement.value;
  const holeLps = new Set(c.holes.map((h) => h.lp).filter(Boolean));
  const others = (shared.placements.has(c.lp) ? [] : placements.get(c.lp) || []).filter((lp) => !holeLps.has(lp)).map((lp) => [lp, world(w, lp)]);
  const lp = w.placeAt(stLp, 0, 0, 0, 0);
  const line = w.touch(c.id); line.ObjectPlacement = w.H(lp); w.write(line);
  for (const [child, M] of others) hang(w, child, lp, M);
  const was = release(w, c.id, c.itemId, shared);
  const f = { id: c.id, offset: c.offset, thickness: c.thickness };
  const openings = [];
  for (const h of c.holes) {
    if (h.id) {
      const olp = w.placeAt(lp, 0, 0, 0, 0);
      release(w, h.id, h.itemId, shared);
      const l = w.touch(h.id); l.ObjectPlacement = w.H(olp); w.write(l);
      w.upsertPset(h.id, OPENING_PSET, [['Points', 'IFCTEXT', ptsText(h.points.map((q) => [w.u(q[0]), w.u(q[1])]))]]);
      openings.push({ id: h.id, points: h.points });
    } else openings.push({ id: writeOpening(w, f, h.points), points: h.points });   // a hole drawn into the profile gets an opening of its own
  }
  for (const name of PROPS_UNSHARE) unshare(w, c.id, name, shared);
  writeFloorShape(w, { id: c.id, points: c.points, kind: 'concrete', use: 'floor', thickness: c.thickness, offset: c.offset, openings, typeKey: '', frame: null });
  dress(w, c.id, was);
}

export function adoptFloorsIn(w, guids, { allowNone = false } = {}) {
  const { convert, refused } = floorAdoptPlan(w, guids);
  if (!convert.length && allowNone) return { ids: [], converted: [], refused };
  if (!convert.length) throw Object.assign(new Error('model.err.adopt.nofloors'), { key: 'model.err.adopt.nofloors' });
  const placements = new Map();
  for (const lp of ids(w.api, w.mid, 'IFCLOCALPLACEMENT')) {
    const rel = w.api.GetLine(w.mid, lp, false).PlacementRelTo?.value;
    if (rel) { if (!placements.has(rel)) placements.set(rel, []); placements.get(rel).push(lp); }
  }
  const shared = sharing(w);
  for (const c of convert) writeOne(w, c, placements, shared);
  // read back: each one is a floor now, with the outline it had
  const back = readDrawnFloors(w);
  for (const c of convert) {
    const f = back.find((x) => x.guid === c.guid);
    if (!f || f.points.length !== c.points.length || f.openings.length !== c.holes.length || Math.abs(f.thickness - c.thickness) > TOL / 2 || Math.abs(f.offset - c.offset) > TOL / 2) throw Object.assign(new Error('adopt.why.mismatch'), { key: 'adopt.why.mismatch' });
  }
  return { id: convert[0].id, ids: convert.map((c) => c.id), converted: convert.map((c) => c.guid), refused };
}
export function adoptFloors(guids) { return op((w) => adoptFloorsIn(w, guids)); }

/** Walls, floors, beams and columns in one change (one undo step). The result: `converted` (every GlobalId), `convertedFloors`,
 *  `convertedMembers`, `refused` (each with `kind`: 'wall' | 'floor' | 'member'), `notes` (members whose material name said nothing). */
export function adoptBoth(wallGuids, floorGuids, memberGuids = []) {
  return op((w) => {
    const a = adoptWallsIn(w, wallGuids, { allowNone: true }), b = adoptFloorsIn(w, floorGuids, { allowNone: true }), c = adoptMembersIn(w, memberGuids, { allowNone: true });
    const refused = [...a.refused.map((r) => ({ ...r, kind: 'wall' })), ...b.refused.map((r) => ({ ...r, kind: 'floor' })), ...c.refused.map((r) => ({ ...r, kind: 'member' }))];
    if (!a.converted.length && !b.converted.length && !c.converted.length) { const key = memberGuids.length ? 'model.err.adopt.nothing' : 'model.err.adopt.none'; throw Object.assign(new Error(key), { key, refused }); }
    return { id: (a.ids[0] ?? b.ids[0] ?? c.ids[0]), ids: [...a.ids, ...b.ids, ...c.ids], converted: [...a.converted, ...b.converted, ...c.converted], convertedFloors: b.converted,
      convertedMembers: c.converted, notes: c.notes, refused };
  });
}
export { FLOOR_PSET, DRAWN_PSET };

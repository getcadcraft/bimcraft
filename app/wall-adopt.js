/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-adopt.js — a straight wall another program wrote is turned into a wall the drawing tools edit. No DOM:
 * tools/bimcraft-test/wall-adopt-test.mjs runs it in Node; wall-adopt-ui.js offers it.
 *
 *   adoptable(w, guid)        → { ok: true, info } | { ok: false, reason }   the wall on its own (its joins are not looked at)
 *   adoptPlan(w, guids)       → { convert: [info], refused: [{ guid, name, reason }], already: [guid] }   read only
 *   adoptWalls(guids)         → op (model-ops.js): one change, one undo step; its result carries `converted` and `refused`
 *   adoptedThickness(guid, mm) → op: a converted wall made `mm` thick (its thickest layer takes the difference)
 *   REASONS                   every `reason` (words: adopt.why.<reason>)
 *
 * The rule is "the same shape or not at all". The wall keeps its line in the file (GlobalId, name, property sets, type and
 * material, level, voids); it gets a placement at the start of its centre line, the Axis and Body a drawn wall has, and the
 * CadCraft_Wall set model-walls.js readWalls reads. Its openings are hung on it again as boxes of the same size and place,
 * their doors and windows keep their own shapes and go with them. A converted wall's corners must come out of the join
 * solver exactly as its body already is (within TOL), with the join allowed or, at an end, disallowed.
 *
 * A sloped, stepped or gable top is read two ways (wall-adopt-shape.js): an upright extrusion cut by planes, or an elevation
 * outline extruded through the wall. Either becomes the wall's own profile (Edit profile), and wall-shape.js writes its body.
 *
 * Nothing the file may share is deleted: imported points, directions and property lines are often used by many elements.
 */
import { ids, val, inv4, mul4, deleteLine } from './ifc-util.js';
import { round, ModelWriter } from './model-write.js';
import { readWalls, writeWallShape, wallOutlines, syncJoins, wallShapeHooks, WALL_PSET, WALLTYPE_PSET } from './model-walls.js';
import './wall-shape.js';   // the body writer of a wall with a profile (wallShapeHooks)
import { clippedLines, outlineLines } from './wall-adopt-shape.js';
import { op, saveWallAssembly } from './model-ops.js';
import { readAssemblies, validateAssembly, readAssemblyRecords } from './wall-assemblies.js';
import { isPinned } from './pin-core.js';
import { setIds } from './ifc-place.js';
import { t as tr } from './i18n.js';

/** How far (mm) a body may be from what the tools would make of the wall. */
export const TOL = 1;
export const REASONS = ['missing', 'pinned', 'level', 'parts', 'noBody', 'noAxis', 'curved', 'noLayers', 'faceted', 'clipped', 'clipSolid', 'clipPlan', 'clipAcross', 'clipBase', 'clipShape', 'outline', 'notVertical', 'mismatch', 'join', 'opening', 'type'];
export const ADOPTED_KIND = 'adopted';   // CadCraft_Opening Kind of an opening hung again by this file
export const ADOPTED_PREFIX = 'wall-im-';   // the key of a wall type made from a file's own layers
const PROPS_UNSHARE = ['Pset_WallCommon', 'Qto_WallBaseQuantities'];

const cls = (o) => String(o?.constructor?.name || '').toUpperCase();
const get = (w, h) => { const id = typeof h === 'number' ? h : h?.value; return typeof id === 'number' && id > 0 ? w.api.GetLine(w.mid, id, false) : null; };
const nums = (a) => (a || []).map((v) => Number(val(v)));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v); return l ? v.map((x) => x / l) : v; };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const apply = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
const turn = (M, d) => [M[0] * d[0] + M[4] * d[1] + M[8] * d[2], M[1] * d[0] + M[5] * d[1] + M[9] * d[2], M[2] * d[0] + M[6] * d[1] + M[10] * d[2]];
const world = (w, lp) => { const M = Array.from(w.api.GetWorldTransformMatrix(w.mid, lp)); M[12] *= w.unitMm; M[13] *= w.unitMm; M[14] *= w.unitMm; return M; };
const no = (reason) => ({ ok: false, reason });
class Refuse extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const refuse = (reason) => { throw new Refuse(reason); };

// ----------------------------------------------------------------------------------------------------- reading a shape
/** An IfcAxis2Placement3D (or 2D) as a column-major matrix in mm; none = the identity. */
export function frame(w, h) {
  const a = get(w, h);
  if (!a) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const o = nums(get(w, a.Location)?.Coordinates).map((v) => v * w.unitMm);
  const two = /2D$/.test(cls(a));
  const z = two ? [0, 0, 1] : unit(a.Axis ? nums(get(w, a.Axis).DirectionRatios) : [0, 0, 1]);
  const rd = a.RefDirection ? nums(get(w, a.RefDirection).DirectionRatios) : [1, 0, 0];
  const r = [rd[0], rd[1] || 0, rd[2] || 0], x = unit(r.map((v, i) => v - z[i] * dot(r, z))), y = cross(z, x);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, o[0] || 0, o[1] || 0, o[2] || 0, 1];
}
/** The corners of a closed profile (mm, profile axes); a curve or a hole refuses. */
function profilePoints(w, h) {
  const p = get(w, h), c = cls(p), mm = (q) => [q[0] * w.unitMm, q[1] * w.unitMm];
  let pts;
  if (c === 'IFCRECTANGLEPROFILEDEF') {
    const M = frame(w, p.Position), x = Number(val(p.XDim)) * w.unitMm / 2, y = Number(val(p.YDim)) * w.unitMm / 2;
    pts = [[-x, -y], [x, -y], [x, y], [-x, y]].map((q) => apply(M, [q[0], q[1], 0]).slice(0, 2));
  } else if (c === 'IFCARBITRARYCLOSEDPROFILEDEF') {
    const curve = get(w, p.OuterCurve), k = cls(curve);
    if (k === 'IFCPOLYLINE') pts = curve.Points.map((q) => mm(nums(get(w, q).Coordinates)));
    else if (k === 'IFCINDEXEDPOLYCURVE') {
      if ((curve.Segments || []).some((s) => /ARCINDEX/i.test(cls(s) + ' ' + String(s?.name || s?.typeName || '')))) refuse('faceted');
      pts = (get(w, curve.Points)?.CoordList || []).map((q) => mm(nums(q)));
    } else refuse('faceted');
  } else refuse('faceted');
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.01) pts.pop();
  if (pts.length < 3) refuse('noBody');
  return pts;
}
/** The shape representations of a product: [{ id, line, ident, type }]. */
export function reps(w, line) {
  const shape = get(w, line?.Representation);
  return (shape?.Representations || []).map((h) => { const l = get(w, h); return { id: h.value, line: l, ident: String(val(l?.RepresentationIdentifier) || ''), type: String(val(l?.RepresentationType) || '') }; });
}
/** A product's body as ONE straight extrusion: { bottom: [[x,y,z]…], top: [[x,y,z]…] } in its own placement's axes (mm), and its item id. */
function extrusion(w, line) {
  const body = reps(w, line).filter((r) => /^(Body)?$/i.test(r.ident));
  if (!body.length) refuse('noBody');
  if (body.some((r) => /^Clipping$/i.test(r.type) || (r.line.Items || []).some((h) => /BOOLEAN/.test(cls(get(w, h)))))) refuse('clipped');
  if (body.length > 1 || (body[0].line.Items || []).length !== 1) refuse('faceted');
  const itemId = body[0].line.Items[0].value, s = get(w, itemId);
  if (cls(s) !== 'IFCEXTRUDEDAREASOLID') refuse('faceted');
  const M = frame(w, s.Position), depth = Number(val(s.Depth)) * w.unitMm;
  const dir = unit(nums(get(w, s.ExtrudedDirection).DirectionRatios)), d = turn(M, dir);
  const bottom = profilePoints(w, s.SweptArea).map((p) => apply(M, [p[0], p[1], 0]));
  return { itemId, bottom, top: bottom.map((p) => p.map((v, i) => v + d[i] * depth)), dir: d, normal: turn(M, [0, 0, 1]) };
}
/**
 * A wall's body: the one extrusion, and the half spaces cut from it. → { itemId, items (every solid of the chain), bottom, top,
 * dir, normal, clips: [{ o, n (into the cut part), poly | null }] } in the wall's placement axes (mm).
 */
function wallBody(w, line) {
  const body = reps(w, line).filter((r) => /^(Body)?$/i.test(r.ident));
  if (!body.length) refuse('noBody');
  if (body.length > 1 || (body[0].line.Items || []).length !== 1) refuse('faceted');
  const itemId = body[0].line.Items[0].value, items = [itemId], clips = [];
  let id = itemId, s = get(w, id);
  while (/BOOLEAN/.test(cls(s))) {
    if (!/DIFFERENCE/i.test(String(val(s.Operator)))) refuse('clipped');
    const cut = get(w, s.SecondOperand), k = cls(cut);
    if (!/HALFSPACE/.test(k)) refuse('clipSolid');
    clips.push(halfSpace(w, cut, k));
    if (clips.length > 24) refuse('clipShape');
    id = s.FirstOperand.value; s = get(w, id); items.push(id);
  }
  if (cls(s) !== 'IFCEXTRUDEDAREASOLID') refuse(clips.length ? 'clipped' : 'faceted');
  const M = frame(w, s.Position), depth = Number(val(s.Depth)) * w.unitMm;
  const dir = unit(nums(get(w, s.ExtrudedDirection).DirectionRatios)), d = turn(M, dir);
  const bottom = profilePoints(w, s.SweptArea).map((p) => apply(M, [p[0], p[1], 0]));
  return { itemId, items, clips, bottom, top: bottom.map((p) => p.map((v, i) => v + d[i] * depth)), dir: d, normal: turn(M, [0, 0, 1]) };
}
/** A half space (bounded to a plan outline or not): the plane and which side it takes away. */
function halfSpace(w, cut, k) {
  const plane = get(w, cut.BaseSurface);
  if (cls(plane) !== 'IFCPLANE') refuse('clipShape');
  const P = frame(w, plane.Position), away = /^(\.?T\.?|true)$/i.test(String(val(cut.AgreementFlag)));   // true: the normal points out of the cut part
  const o = [P[12], P[13], P[14]], n = [P[8], P[9], P[10]].map((v) => (away ? -v : v));
  if (k !== 'IFCPOLYGONALBOUNDEDHALFSPACE') return { o, n, poly: null };
  const M = frame(w, cut.Position), curve = get(w, cut.PolygonalBoundary), c = cls(curve);
  let pts = null;
  if (c === 'IFCPOLYLINE') pts = curve.Points.map((q) => nums(get(w, q).Coordinates));
  else if (c === 'IFCINDEXEDPOLYCURVE' && !(curve.Segments || []).some((x) => /ARCINDEX/i.test(cls(x) + ' ' + String(x?.name || x?.typeName || '')))) pts = (get(w, curve.Points)?.CoordList || []).map(nums);
  if (!pts || pts.length < 3) refuse('clipShape');
  return { o, n, poly: pts.map((q) => apply(M, [q[0] * w.unitMm, q[1] * w.unitMm, 0])), up: [M[8], M[9], M[10]] };
}
/** The two ends of a straight centre line, in the wall's placement axes (mm). */
function axisEnds(w, line) {
  const rep = reps(w, line).find((r) => /^Axis$/i.test(r.ident) && (r.line.Items || []).length);
  if (!rep) refuse('noAxis');
  if (rep.line.Items.length !== 1) refuse('curved');
  const c = get(w, rep.line.Items[0]), k = cls(c), at = (q) => nums(q).map((v) => v * w.unitMm);
  let pts = null;
  if (k === 'IFCPOLYLINE') pts = c.Points.map((q) => at(get(w, q).Coordinates));
  else if (k === 'IFCINDEXEDPOLYCURVE') {
    if ((c.Segments || []).some((s) => /ARCINDEX/i.test(cls(s) + ' ' + String(s?.name || s?.typeName || '')))) refuse('curved');
    pts = (get(w, c.Points)?.CoordList || []).map(at);
  } else if (k === 'IFCTRIMMEDCURVE' && cls(get(w, c.BasisCurve)) === 'IFCLINE') {
    const point = (trim) => { const h = (trim || []).find((x) => x?.type === 5 && get(w, x)?.Coordinates); return h ? at(get(w, h).Coordinates) : null; };
    const p = point(c.Trim1), q = point(c.Trim2);
    if (p && q) pts = [p, q];
  }
  if (!pts || pts.length < 2) refuse('curved');
  const a = [pts[0][0], pts[0][1], pts[0][2] || 0], z = pts.at(-1), b = [z[0], z[1], z[2] || 0];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L >= 1)) refuse('noAxis');
  if (pts.some((p) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L > TOL)) refuse('curved');
  return [a, b];
}

// ------------------------------------------------------------------------------------------------ material and type
const typeRel = (w, id) => {
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if ((r.RelatedObjects || []).some((h) => h.value === id)) return r.RelatingType?.value ?? null;
  }
  return null;
};
/** The wall's layers, from its own material or its type's: { set, sense (+1 | -1 | 0), layers: [{ mat, t }] }. */
function layersOf(w, id, typeId) {
  const own = w.materialRel(id), m = own || (typeId ? w.materialRel(typeId) : null);
  let line = m ? get(w, m.def) : null, set = m?.def, sense = 0;
  if (cls(line) === 'IFCMATERIALLAYERSETUSAGE') {
    if (!/AXIS2/i.test(String(val(line.LayerSetDirection)))) refuse('noLayers');
    sense = /NEGATIVE/i.test(String(val(line.DirectionSense))) ? -1 : 1;
    set = line.ForLayerSet?.value; line = get(w, set);
  }
  if (cls(line) !== 'IFCMATERIALLAYERSET') refuse('noLayers');
  const layers = (line.MaterialLayers || []).map((h) => {
    const l = get(w, h);
    return { mat: String(val(get(w, l?.Material)?.Name) || '').trim().slice(0, 100) || tr('adopt.material'), t: Number(val(l?.LayerThickness)) * w.unitMm };
  });
  if (!layers.length || layers.some((l) => !(l.t >= 0)) || !(layers.reduce((s, l) => s + l.t, 0) > 0)) refuse('noLayers');
  return { set, sense, layers };
}
const sameLayers = (a, b) => a.length === b.length && a.every((l, i) => Math.abs(l.t - b[i].t) < 0.01 && l.mat === b[i].mat);
const keyOfGuid = (g) => ADOPTED_PREFIX + String(g).replace(/[^A-Za-z0-9]/g, '_').slice(0, 60);
/** The wall type key and recipe for these layers on this type. `planned`: recipes chosen earlier in the same run. */
function typePlan(w, info, planned) {
  const { typeId, layers, exterior } = info;
  let key, base = '';
  if (typeId) {
    const line = get(w, typeId);
    if (cls(line) !== 'IFCWALLTYPE') refuse('type');
    base = String(val(line.Name) || '').trim();
    const have = readAssemblyRecords(w).find((r) => r.id === typeId);
    if (have) { if (have.issue || !sameLayers(have.layers, layers)) refuse('type'); return { key: have.key, have: true }; }
    if ((line.HasPropertySets || []).some((h) => val(get(w, h)?.Name) === WALLTYPE_PSET)) refuse('type');   // a type our own starters made, with other layers
    key = keyOfGuid(val(line.GlobalId));
    const chosen = planned.get(key);
    if (chosen) { if (!sameLayers(chosen.layers, layers)) refuse('type'); return { key, recipe: chosen }; }
  } else {
    key = keyOfGuid('t' + Math.round(layers.reduce((s, l) => s + l.t, 0) * 10) + '-' + hash(JSON.stringify([layers, exterior])));
    const have = readAssemblies(w).find((r) => r.key === key);
    if (have) return { key, have: true, typeId: have.id };
    const chosen = planned.get(key);
    if (chosen) return { key, recipe: chosen };
  }
  const core = layers.reduce((best, l, i) => (l.t > layers[best].t ? i : best), 0);
  const total = Math.round(layers.reduce((s, l) => s + l.t, 0) * 10) / 10;
  const recipe = validateAssembly({ version: 1, key, name: (base || tr('adopt.typename', { t: total })).slice(0, 100), exterior,
    layers: layers.map((l, i) => ({ mat: l.mat, t: l.t, function: i === core ? 'structure' : 'finish', core: i === core })) });
  planned.set(key, recipe);
  return { key, recipe };
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }

// ------------------------------------------------------------------------------------------------------- one wall
/** Drop repeated and collinear corners. */
function tidy(poly) {
  const p = poly.filter((q, i) => Math.hypot(q[0] - poly[(i + poly.length - 1) % poly.length][0], q[1] - poly[(i + poly.length - 1) % poly.length][1]) > 0.01);
  for (let i = 0; p.length > 3 && i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L > 0 && Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L < 0.01) { p.splice(i, 1); i = -1; }
  }
  return p;
}
/** Two footprints are the same: every corner of each has one of the other within TOL. */
const samePlan = (a, b) => {
  const A = tidy(a), B = tidy(b), near = (p, list) => list.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= TOL);
  return A.every((p) => near(p, B)) && B.every((p) => near(p, A));
};

/** Everything about one wall that the change needs, or a refusal. */
function inspect(w, id, ctx) {
  const line = w.api.GetLine(w.mid, id, false), guid = val(line.GlobalId);
  if (isPinned(w, id)) refuse('pinned');
  const storey = ctx.storeyOf.get(id), stLine = storey ? w.api.GetLine(w.mid, storey, false) : null;
  if (cls(stLine) !== 'IFCBUILDINGSTOREY' || !stLine.ObjectPlacement) refuse('level');
  const lp = line.ObjectPlacement?.value;
  if (!lp || cls(get(w, lp)) !== 'IFCLOCALPLACEMENT') refuse('level');
  if (ctx.parts.has(id)) refuse('parts');
  if (!line.Representation) refuse('noBody');
  const [p0, p1] = axisEnds(w, line);
  const body = wallBody(w, line);
  const stM = world(w, stLine.ObjectPlacement.value), wM = world(w, lp), rel = mul4(inv4(stM), wM);
  if (Math.abs(stM[10] - 1) > 1e-6) refuse('level');
  // in the level's axes
  const bottom = body.bottom.map((p) => apply(rel, p)), top = body.top.map((p) => apply(rel, p)), dir = turn(rel, body.dir), normal = turn(rel, body.normal);
  if (Math.abs(turn(rel, [0, 0, 1])[2] - 1) > 1e-6) refuse('notVertical');
  const q0 = apply(rel, p0), q1 = apply(rel, p1), L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
  const u = [(q1[0] - q0[0]) / L, (q1[1] - q0[1]) / L], n = [-u[1], u[0]];
  // the footprint in the axis' own frame: s along the wall, d to its left
  const sOf = (p) => (p[0] - q0[0]) * u[0] + (p[1] - q0[1]) * u[1], dOf = (p) => (p[0] - q0[0]) * n[0] + (p[1] - q0[1]) * n[1];
  let base, height, foot, outline = null;
  if (Math.abs(Math.abs(dir[2]) - 1) <= 1e-6 && Math.abs(Math.abs(normal[2]) - 1) <= 1e-6) {
    const zs = [...bottom, ...top].map((p) => p[2]);
    base = Math.min(...zs); height = Math.max(...zs) - base;
    foot = tidy(bottom.map((p) => [sOf(p), dOf(p)]));
  } else {
    // an elevation outline pushed straight through the wall, square to its faces
    const sideways = Math.abs(dir[0] * n[0] + dir[1] * n[1]), square = Math.abs(normal[0] * dir[0] + normal[1] * dir[1] + normal[2] * dir[2]);
    if (body.clips.length || Math.abs(dir[2]) > 1e-6 || Math.abs(sideways - 1) > 1e-6 || Math.abs(square - 1) > 1e-6) refuse('notVertical');
    outline = bottom.map((p) => [sOf(p), p[2]]);
    const S = outline.map((p) => p[0]), Z = outline.map((p) => p[1]), D = [...bottom, ...top].map(dOf);
    base = Math.min(...Z); height = Math.max(...Z) - base;
    const [sLo, sHi, dLo, dHi] = [Math.min(...S), Math.max(...S), Math.min(...D), Math.max(...D)];
    foot = [[sLo, dLo], [sHi, dLo], [sHi, dHi], [sLo, dHi]];
  }
  if (!(height > 1)) refuse('noBody');
  const y0 = Math.min(...foot.map((p) => p[1])), y1 = Math.max(...foot.map((p) => p[1])), t = y1 - y0, yc = (y0 + y1) / 2;
  const typeId = typeRel(w, id);
  const mat = layersOf(w, id, typeId);
  if (Math.abs(mat.layers.reduce((s, l) => s + l.t, 0) - t) > TOL) refuse('mismatch');
  if (y0 > TOL || y1 < -TOL || foot.length > 6) refuse('mismatch');
  // where the centre line ends: the node in the middle of an end when there is one, else half way along the cut
  const sMid = foot.reduce((s, p) => s + p[0], 0) / foot.length;
  const endOf = (side, axisS) => {
    const here = foot.filter((p) => (p[0] - sMid) * side > 0);
    if (!here.length || Math.min(...here.map((p) => p[0])) - TOL > axisS || Math.max(...here.map((p) => p[0])) + TOL < axisS) refuse('mismatch');
    const centre = here.find((p) => Math.abs(p[1] - yc) <= TOL);
    if (centre) return centre[0];
    const lo = here.filter((p) => Math.abs(p[1] - y0) <= TOL), hi = here.filter((p) => Math.abs(p[1] - y1) <= TOL);
    if (lo.length !== 1 || hi.length !== 1 || lo.length + hi.length !== here.length) refuse('mismatch');
    return (lo[0][0] + hi[0][0]) / 2;
  };
  const sA = endOf(-1, 0), sB = endOf(1, L);
  if (!(sB - sA >= 1)) refuse('mismatch');
  const plan = (s, d) => [q0[0] + u[0] * s + n[0] * d, q0[1] + u[1] * s + n[1] * d];
  const a = plan(sA, yc), b = plan(sB, yc), len = sB - sA;
  const shaped = shapeOf({ foot, y0, y1, base, height, body, outline, sA, len, level: (p) => apply(rel, p), turned: (v) => turn(rel, v), sOf, dOf });
  // which side the first layer is on: the file's usage runs along the placement's own Y
  let extSide = 'left';
  if (mat.sense) { const yw = turn(rel, [0, mat.sense, 0]); extSide = yw[0] * n[0] + yw[1] * n[1] > 0 ? 'right' : 'left'; }
  const justification = Math.abs(yc) <= TOL ? 'center' : Math.abs(yc + t / 2) <= TOL ? 'left' : Math.abs(yc - t / 2) <= TOL ? 'right' : 'center';
  const common = w.readPset(id, 'Pset_WallCommon') || (typeId ? typeCommon(w, typeId) : null) || {};
  const exterior = common.IsExternal === true || /^(\.?T\.?|true)$/i.test(String(common.IsExternal ?? ''));
  return {
    id, guid, name: String(val(line.Name) || ''), storey, a, b, len, t, height: shaped.height, base: shaped.base, profile: shaped.profile, items: body.items, extSide, justification, typeId, layers: mat.layers, set: mat.set, exterior,
    foot: foot.map((p) => plan(p[0], p[1])), lp, itemId: body.itemId, rel,
    openings: openingsOf(w, ctx, id, stM, { a, u, n, base: shaped.base, t }),
  };
}
/**
 * The wall's base, height and profile from its cuts or its elevation outline: heights above the lowest point, distances from the
 * centre line's start. A flat box has no profile.
 */
function shapeOf({ foot, y0, y1, base, height, body, outline, sA, len, level, turned, sOf, dOf }) {
  let lines = null;
  if (outline) lines = outlineLines(outline);
  else if (body.clips.length) {
    const clips = body.clips.map((c) => {
      const o = level(c.o), m = turned(c.n);
      if (c.up && Math.abs(Math.abs(turned(c.up)[2]) - 1) > 1e-6) refuse('clipShape');
      return { o: [sOf(o), dOf(o), o[2]], n: [sOf(m) - sOf([0, 0]), dOf(m) - dOf([0, 0]), m[2]], poly: c.poly ? c.poly.map((p) => { const q = level(p); return [sOf(q), dOf(q)]; }) : null };
    });
    lines = clippedLines({ foot, y0, y1, base, top: base + height, clips });
  }
  if (!lines) return { base, height, profile: null };
  if (lines.error) refuse(lines.error);
  const low = Math.min(...lines.bottom.map((p) => p[1])), high = Math.max(...lines.top.map((p) => p[1])), H = high - low;
  const own = (line, z) => {
    const out = line.map(([s, v]) => [Math.round((s - sA) * 1000) / 1000, Math.round((v - low) * 1000) / 1000]);
    return out.every((p) => Math.abs(p[1] - z) <= 0.02) && out[0][0] <= 0.5 && out.at(-1)[0] >= len - 0.5 ? null : out;
  };
  const top = own(lines.top, Math.round(H * 1000) / 1000), bottom = own(lines.bottom, 0);
  return { base: low, height: H, profile: top || bottom ? { ...(top ? { top } : {}), ...(bottom ? { bottom } : {}) } : null };
}
function typeCommon(w, typeId) {
  for (const h of get(w, typeId)?.HasPropertySets || []) {
    const ps = get(w, h);
    if (val(ps?.Name) !== 'Pset_WallCommon') continue;
    return Object.fromEntries((ps.HasProperties || []).map((x) => { const p = get(w, x); return [val(p?.Name), val(p?.NominalValue)]; }));
  }
  return null;
}
/** The openings of a wall as boxes along its new centre line: { id, offset, width, sill, height, y0, y1 }. */
function openingsOf(w, ctx, id, stM, { a, u, n, base, t }) {
  const out = [];
  for (const oid of ctx.host.voids.get(id) || []) {
    const line = w.api.GetLine(w.mid, oid, false), lp = line.ObjectPlacement?.value;
    if (!lp || cls(get(w, lp)) !== 'IFCLOCALPLACEMENT') refuse('opening');
    let e;
    try { e = extrusion(w, line); } catch (x) { if (x instanceof Refuse) refuse('opening'); throw x; }
    const M = mul4(inv4(stM), world(w, lp));
    const pts = [...e.bottom, ...e.top].map((p) => { const q = apply(M, p); return [(q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1], (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1], q[2] - base]; });
    const lim = [0, 1, 2].map((i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))]);
    // a plain box: every corner on a face pair, and it goes right through the wall
    if (pts.length !== 8 || pts.some((p) => p.some((v, i) => Math.abs(v - lim[i][0]) > 0.5 && Math.abs(v - lim[i][1]) > 0.5))) refuse('opening');
    const [[s0, s1], [d0, d1], [z0, z1]] = lim;
    if (d0 > -t / 2 + 0.5 || d1 < t / 2 - 0.5 || !(s1 - s0 > 1) || !(z1 - z0 > 1)) refuse('opening');
    out.push({ id: oid, lp, offset: s0, width: s1 - s0, sill: z0, height: z1 - z0, y0: d0, y1: d1, itemId: e.itemId });
  }
  return out;
}

function context(w) {
  const parts = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value && (r.RelatedObjects || []).length) parts.add(r.RelatingObject.value); }
  return { storeyOf: w.storeyOf(), host: w.hostIndex(), parts };
}
const wallIds = (w) => new Set([...ids(w.api, w.mid, 'IFCWALL'), ...ids(w.api, w.mid, 'IFCWALLSTANDARDCASE'), ...ids(w.api, w.mid, 'IFCWALLELEMENTEDCASE')]);

export function adoptable(w, guid) {
  const id = w.byGuid(guid);
  if (!id || !wallIds(w).has(id)) return no('missing');
  try { return { ok: true, info: inspect(w, id, context(w)) }; }
  catch (e) { if (e instanceof Refuse) return no(e.reason); console.warn('wall-adopt', e); return no('faceted'); }   // i18n-ignore: a console note
}

// ------------------------------------------------------------------------------------------------------ the joins
const spec = (x, off) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge || 0, off, ts: x.ts, te: x.te, fix: x.fix });
/** Which of the candidates of one level come out of the join solver as they are: sets `off` on each kept one; → the refused. */
function joinCheck(have, cands) {
  const bad = [], old = have.map((x) => spec(x, x.joinOff)), before = wallOutlines(old);
  const free = [{ a: false, b: false }, { a: true, b: false }, { a: false, b: true }, { a: true, b: true }];
  let live = [...cands];
  for (const c of live) c.off = free[0];
  const run = () => wallOutlines([...old, ...live.map((c) => spec(c, c.off))]);
  const fits = (out, c) => samePlan(out.get(c.guid) || [], c.foot);
  for (let round_ = 0; round_ < cands.length * 2 + 2; round_++) {
    let out = run(), changed = false;
    for (const c of live) {
      if (fits(out, c)) continue;
      const was = c.off;
      let found = false;
      for (const off of free) { c.off = off; if (fits(run(), c)) { found = true; break; } }
      if (!found) c.off = was; else { out = run(); changed = true; }
    }
    // the walls that already are editable must keep their corners too
    for (const h of have) {
      if (samePlan(out.get(h.guid) || [], before.get(h.guid) || [])) continue;
      for (const c of live) {
        const off = { a: c.off.a || [h.a, h.b].some((p) => Math.hypot(p[0] - c.a[0], p[1] - c.a[1]) <= TOL), b: c.off.b || [h.a, h.b].some((p) => Math.hypot(p[0] - c.b[0], p[1] - c.b[1]) <= TOL) };
        if (off.a !== c.off.a || off.b !== c.off.b) { c.off = off; changed = true; }
      }
      out = run();
      if (!samePlan(out.get(h.guid) || [], before.get(h.guid) || [])) {
        const c = live.find((x) => [x.a, x.b].some((p) => [h.a, h.b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= Math.max(x.t, h.t))));
        if (c) { live = live.filter((x) => x !== c); bad.push(c); changed = true; out = run(); }
      }
    }
    if (changed) continue;
    const wrong = live.find((c) => !fits(out, c));
    if (!wrong) break;
    live = live.filter((x) => x !== wrong); bad.push(wrong);   // one at a time: dropping it may free another's end
  }
  return bad;
}

export function adoptPlan(w, guids) {
  const ctx = context(w), walls = wallIds(w), have = readWalls(w), done = new Set(have.map((x) => x.guid));
  const convert = [], refused = [], already = [], planned = new Map();
  const nameOf = (id) => String(val(w.api.GetLine(w.mid, id, false)?.Name) || '');
  for (const guid of new Set(guids)) {
    if (done.has(guid)) { already.push(guid); continue; }
    const id = w.byGuid(guid);
    if (!id || !walls.has(id)) { refused.push({ guid, name: '', reason: 'missing' }); continue; }
    try {
      const info = inspect(w, id, ctx);
      info.type = typePlan(w, info, planned);
      convert.push(info);
    } catch (e) {
      if (!(e instanceof Refuse)) console.warn('wall-adopt', e);   // i18n-ignore: a console note
      refused.push({ guid, name: nameOf(id), reason: e instanceof Refuse ? e.reason : 'faceted' });
    }
  }
  for (const st of new Set(convert.map((c) => c.storey))) {
    for (const c of joinCheck(have.filter((x) => x.storey === st), convert.filter((x) => x.storey === st))) {
      convert.splice(convert.indexOf(c), 1);
      refused.push({ guid: c.guid, name: c.name, reason: 'join' });
    }
  }
  return { convert, refused, already };
}

/** The walls of a level that are not editable yet (GlobalIds). */
export function fixedWallsOn(w, storeyGuid) {
  const st = w.byGuid(storeyGuid), so = w.storeyOf(), done = new Set(readWalls(w).map((x) => x.id));
  return [...wallIds(w)].filter((id) => so.get(id) === st && !done.has(id)).map((id) => w.guidOf(id));
}

// -------------------------------------------------------------------------------------------------------- writing
/** A placement moved under `parent`, staying at `M` (its world matrix, mm). */
export function hang(w, lp, parent, M) {
  const R = mul4(inv4(world(w, parent)), M);
  const axis = w.axisFrame([R[12], R[13], R[14]], [R[8], R[9], R[10]], [R[0], R[1], R[2]]);
  const l = w.touch(lp);
  l.PlacementRelTo = w.H(parent); l.RelativePlacement = w.H(axis);
  w.write(l);
}
/**
 * Take a product's shape off it without deleting what others may use: its own representations go when no other shape holds
 * them (a presentation layer lets go of them first); the geometry lines stay. → the styles its body item had, and the layers.
 */
export function release(w, id, itemId, shared, chain = [itemId]) {
  const styles = chain.flatMap((i) => w.styledOf(i)).map((s) => w.api.GetLine(w.mid, s, false)?.Styles).filter(Boolean);
  const line = w.api.GetLine(w.mid, id, false), shapeId = line.Representation?.value, layers = new Map();
  if (shapeId) {
    const mine = reps(w, line);
    for (const lid of ids(w.api, w.mid, 'IFCPRESENTATIONLAYERASSIGNMENT', true)) {
      const l = w.api.GetLine(w.mid, lid, false), items = l.AssignedItems || [];
      for (const r of mine) if (items.some((h) => h.value === r.id || h.value === itemId)) layers.set(lid, r.ident || 'Body');
    }
    const l = w.touch(id); l.Representation = null; w.write(l);
    if ((shared.shapes.get(shapeId) || 0) <= 1) {
      w.touch(shapeId); deleteLine(w.api, w.mid, shapeId);
      for (const r of mine) {
        if ((shared.reps.get(r.id) || 0) > 1) continue;
        for (const lid of layers.keys()) {
          const a = w.touch(lid); a.AssignedItems = w.api.GetLine(w.mid, lid, false).AssignedItems.filter((h) => h.value !== r.id); w.write(a);
        }
        w.touch(r.id); deleteLine(w.api, w.mid, r.id);
      }
    }
  }
  return { styles, layers };
}
/** The new representations take the old body's colour and layer. */
export function dress(w, id, was) {
  const now = reps(w, w.api.GetLine(w.mid, id, false));
  const body = now.find((r) => r.ident === 'Body');
  if (body && was.styles.length) w.make('IFCSTYLEDITEM', w.H(body.line.Items[0].value), was.styles[0], null);
  for (const [lid, ident] of was.layers) {
    const r = now.find((x) => x.ident === ident) || body;
    if (!r) continue;
    const a = w.touch(lid); a.AssignedItems = [...(a.AssignedItems || []), w.H(r.id)]; w.write(a);
  }
}
export function sharing(w) {
  const shapes = new Map(), rep = new Map(), add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const id of ids(w.api, w.mid, 'IFCPRODUCT', true)) { const s = w.api.GetLine(w.mid, id, false)?.Representation?.value; if (s) add(shapes, s); }
  for (const s of shapes.keys()) for (const h of w.api.GetLine(w.mid, s, false)?.Representations || []) add(rep, h.value);
  for (const id of ids(w.api, w.mid, 'IFCREPRESENTATIONMAP')) { const r = w.api.GetLine(w.mid, id, false)?.MappedRepresentation?.value; if (r) { add(rep, r); add(rep, r); } }
  return { shapes, reps: rep, placements: sharedPlacements(w), ...sharedSets(w) };
}
/** given: property or quantity set → how many relations and types give it. lines: property or quantity → how many sets hold it. */
function sharedSets(w) {
  const given = new Map(), lines = new Map(), add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const id of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) setIds(w.api.GetLine(w.mid, id, false).RelatingPropertyDefinition).forEach((s) => add(given, s));
  for (const id of ids(w.api, w.mid, 'IFCTYPEOBJECT', true)) (w.api.GetLine(w.mid, id, false).HasPropertySets || []).forEach((h) => add(given, h.value));
  for (const c of ['IFCPROPERTYSET', 'IFCELEMENTQUANTITY']) for (const id of ids(w.api, w.mid, c)) { const s = w.api.GetLine(w.mid, id, false); (s.HasProperties || s.Quantities || []).forEach((h) => add(lines, h.value)); }
  return { given, lines };
}
/** Placements that are not one element's own: used by more than one object, or a level stands on it. Never re-hung in place. */
function sharedPlacements(w) {
  const used = new Map(), out = new Set();
  for (const id of ids(w.api, w.mid, 'IFCPRODUCT', true)) { const h = w.api.GetLine(w.mid, id, false)?.ObjectPlacement?.value; if (h) used.set(h, (used.get(h) || 0) + 1); }
  for (const [lp, n] of used) if (n > 1) out.add(lp);
  for (const id of ids(w.api, w.mid, 'IFCBUILDINGSTOREY')) {
    const seen = new Set();   // a file may hold a loop
    for (let lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value; lp && !seen.has(lp); lp = w.api.GetLine(w.mid, lp, false)?.PlacementRelTo?.value) { seen.add(lp); out.add(lp); }
  }
  return out;
}
/** A set this element shares with others, or with a type, becomes its own copy (with its own lines), so editing it leaves theirs
 *  alone: also a set that shares only some of its lines, as an edit in Properties leaves it. */
export function unshare(w, id, name, shared) {
  const d = w.defNamed(id, name);
  if (!d) return;
  const rel = w.api.GetLine(w.mid, d.rel, false), alone = (rel.RelatedObjects || []).length < 2;
  if (alone && !(shared.given.get(d.def) > 1) && !(d.line.HasProperties || d.line.Quantities || []).some((h) => shared.lines.get(h.value) > 1)) return;
  const fresh = (h) => { const e = w.api.GetLine(w.mid, h.value, false); e.expressID = -1; w.api.WriteLine(w.mid, e); w.journal.created.push(e.expressID); return w.H(e.expressID); };
  const copy = w.api.GetLine(w.mid, d.def, false), lines = copy.HasProperties ? 'HasProperties' : 'Quantities';
  copy[lines] = (copy[lines] || []).map(fresh);
  copy.expressID = -1; copy.GlobalId = w.guid();
  w.api.WriteLine(w.mid, copy); w.journal.created.push(copy.expressID);
  let given = false;
  for (const r of new Set(w.defs(id).filter((x) => x.def === d.def).map((x) => x.rel))) {
    const l = w.touch(r), rest = l.RelatedObjects.filter((h) => h.value !== id);
    if (rest.length) l.RelatedObjects = rest; else { l.RelatingPropertyDefinition = w.H(copy.expressID); given = true; }   // a relation always keeps an element
    w.write(l);
  }
  if (!given) w.relate(id, copy.expressID);
  w._defs = null;
}
/** The wall's type gets our recipe (made when the wall had none); the wall keeps its own material, with the side its layers run from. */
function writeType(w, c) {
  const { key, recipe } = c.type;
  let typeId = c.typeId;
  if (!typeId) {
    typeId = readAssemblies(w).find((r) => r.key === key)?.id;
    if (!typeId) {
      typeId = w.make('IFCWALLTYPE', w.guid(), w.ownerHistory(), w.L(recipe.name), null, null, null, null, null, w.L(recipe.name), 'STANDARD');
      w.noteGuid(w.guidOf(typeId), typeId);
    }
    w.relateType(c.id, typeId);
  }
  if (!w.materialRel(typeId)) w.associateMaterial(typeId, c.set);
  if (!readAssemblies(w).some((r) => r.key === key)) {
    const ps = w.pset(WALLTYPE_PSET, [['Key', 'IFCIDENTIFIER', key], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(c.t))], ['Recipe', 'IFCTEXT', JSON.stringify(recipe)]]);
    const l = w.touch(typeId); l.HasPropertySets = [...(l.HasPropertySets || []), w.H(ps)]; w.write(l);
  }
  const right = c.extSide === 'right';
  const usage = w.make('IFCMATERIALLAYERSETUSAGE', w.H(c.set), 'AXIS2', right ? 'POSITIVE' : 'NEGATIVE', round(w.u(right ? -c.t / 2 : c.t / 2)), ...(w.v4 ? [null] : []));
  const m = w.materialRel(c.id);
  if (m) {
    const r = w.touch(m.rel);
    const rest = r.RelatedObjects.filter((h) => h.value !== c.id);
    if (rest.length) { r.RelatedObjects = rest; w.write(r); w.associateMaterial(c.id, usage); } else { r.RelatingMaterial = w.H(usage); w.write(r); }
  } else w.associateMaterial(c.id, usage);
  return key;
}

/** Write one planned wall. */
function writeWall(w, c, placements, shared) {
  const stLp = w.api.GetLine(w.mid, c.storey, false).ObjectPlacement.value;
  const ang = Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]) * 180 / Math.PI;
  // where everything that hangs on the wall is now, before anything moves
  const holes = new Set(c.openings.map((o) => o.lp));
  const others = (shared.placements.has(c.lp) ? [] : placements.get(c.lp) || []).filter((lp) => !holes.has(lp)).map((lp) => [lp, world(w, lp)]);
  const fillers = c.openings.map((o) => (w.hostIndex().fills.get(o.id) || []).map((f) => [w.api.GetLine(w.mid, f, false).ObjectPlacement?.value, f]).filter(([lp]) => lp).map(([lp, f]) => [lp, world(w, lp), f]));
  const lp = w.placeAt(stLp, c.a[0], c.a[1], c.base, ang);
  const line = w.touch(c.id); line.ObjectPlacement = w.H(lp); w.write(line);
  for (const [child, M] of others) hang(w, child, lp, M);
  c.openings.forEach((o, i) => {
    const olp = w.placeAt(lp, o.offset, 0, o.sill, 0);
    const was = release(w, o.id, o.itemId, shared);
    const l = w.touch(o.id); l.ObjectPlacement = w.H(olp); w.write(l);
    w.setShape(o.id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile([[0, o.y0], [o.width, o.y0], [o.width, o.y1], [0, o.y1]]), 0, o.height)])]);
    dress(w, o.id, was);
    w.upsertPset(o.id, 'CadCraft_Opening', [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(o.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(o.height))], ['Kind', 'IFCIDENTIFIER', ADOPTED_KIND], ['Through', 'IFCPOSITIVELENGTHMEASURE', round(w.u(c.t))]]);
    for (const [child, M, f] of fillers[i]) {
      if (!shared.placements.has(child)) { hang(w, child, olp, M); continue; }
      // the door or window shares its placement with other objects: it gets its own, theirs stays as it is
      const own = w.placeAt(olp, 0, 0, 0, 0), filler = w.touch(f);
      filler.ObjectPlacement = w.H(own); w.write(filler);
      hang(w, own, olp, M);
    }
  });
  for (const name of PROPS_UNSHARE) unshare(w, c.id, name, shared);
  const key = writeType(w, c);
  const off = (c.off.a ? 'a' : '') + (c.off.b ? 'b' : '');
  w.upsertPset(c.id, WALL_PSET, [['TypeKey', 'IFCIDENTIFIER', key], ['Length', 'IFCPOSITIVELENGTHMEASURE', round(w.u(c.len))], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(c.t))],
    ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(c.height))], ['BaseOffset', 'IFCLENGTHMEASURE', round(w.u(c.base))], ['TopLevel', 'IFCIDENTIFIER', ''], ['TopOffset', 'IFCLENGTHMEASURE', 0],
    ['ExteriorSide', 'IFCLABEL', c.extSide], ...(c.justification !== 'center' ? [['Justification', 'IFCLABEL', c.justification]] : []), ...(off ? [['JoinOff', 'IFCIDENTIFIER', off]] : [])]);
  const was = release(w, c.id, c.itemId, shared, c.items);
  const wall = { id: c.id, guid: c.guid, a: c.a, b: c.b, len: c.len, t: c.t, height: c.height, bulge: 0, topLevel: '', baseOffset: c.base, storey: c.storey, lp };
  if (c.profile) {
    const profile = JSON.stringify(c.profile);
    w.upsertPset(c.id, WALL_PSET, [['Profile', 'IFCTEXT', profile]]);
    wallShapeHooks().write(w, { ...wall, shape: { profile, attachTop: '', attachBase: '', slant: '' } }, c.foot, w.hostIndex(), {}, true);
  } else writeWallShape(w, wall, c.foot);
  dress(w, c.id, was);
}

export function adoptWalls(guids) { return op((w) => adoptWallsIn(w, guids)); }
/** The body of adoptWalls inside a running op (floor-adopt.js adoptBoth runs it with the floors in one step). */
export function adoptWallsIn(w, guids, { allowNone = false } = {}) {
  {
    const { convert, refused } = adoptPlan(w, guids);
    if (!convert.length && allowNone) return { ids: [], converted: [], refused };
    if (!convert.length) throw Object.assign(new Error('model.err.adopt.none'), { key: 'model.err.adopt.none' });
    const placements = new Map();
    for (const lp of ids(w.api, w.mid, 'IFCLOCALPLACEMENT')) {
      const rel = w.api.GetLine(w.mid, lp, false).PlacementRelTo?.value;
      if (rel) { if (!placements.has(rel)) placements.set(rel, []); placements.get(rel).push(lp); }
    }
    const shared = sharing(w);
    for (const c of convert) writeWall(w, c, placements, shared);
    const all = readWalls(w);
    for (const st of new Set(convert.map((c) => c.storey))) syncJoins(w, all.filter((x) => x.storey === st));
    return { id: convert[0].id, ids: convert.map((c) => c.id), converted: convert.map((c) => c.guid), refused };
  }
}

/** A converted wall made `mm` thick: a type of its own recipe with the thickest layer changed (the others keep theirs). */
export function adoptedThickness(guid, mm) {
  let inner = null;   // kept: a redo runs the same change again
  return (ed) => {
    inner ||= saveWallAssembly(thicker(new ModelWriter(ed.W, ed.api, ed.mid), guid, mm), [guid]);
    return inner(ed);
  };
}
function thicker(w, guid, mm) {
  const wall = readWalls(w).find((x) => x.guid === guid);
  const fail = () => { throw Object.assign(new Error('model.err.thin'), { key: 'model.err.thin' }); };
  if (!wall?.assembly) fail();
  const bare = ({ id, guid: g, psetId, raw, ...r }) => r;   // eslint-disable-line no-unused-vars
  const recipe = bare(wall.assembly), layers = recipe.layers.map((l) => ({ ...l }));
  const thick = layers.reduce((best, l, i) => (l.t > layers[best].t ? i : best), 0);
  const rest = layers.reduce((s, l, i) => s + (i === thick ? 0 : l.t), 0), size = Math.round(mm * 10) / 10;
  if (!(size > rest + 1 && size <= 2000)) fail();
  layers[thick].t = Math.round((size - rest) * 1e6) / 1e6;
  const key = (recipe.key.split('__')[0] + '__' + String(size).replace('.', '_')).slice(0, 85);
  const known = readAssemblies(w).find((x) => x.key === key);
  if (known) return bare(known);
  return { ...recipe, key, layers, name: recipe.name.replace(/ \([\d.]+ mm\)$/, '').slice(0, 80) + ' (' + size + ' mm)' };
}

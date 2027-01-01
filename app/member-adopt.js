/* SPDX-License-Identifier: Apache-2.0 */
/**
 * member-adopt.js — a straight beam or an upright column another program wrote is turned into the app's own beam or column (grips,
 * type, section). No DOM: tools/bimcraft-test/member-adopt-test.mjs runs it in Node; wall-adopt-ui.js offers it.
 *
 *   inspect(w, id, ctx)          → everything the change needs, or throws a refusal
 *   memberAdoptPlan(w, guids)    → { convert: [info], refused: [{ guid, name, reason, vars }], already: [guid] }   read only
 *   isFixedMember(w, id) · fixedMembersOn(w, storeyGuid) · fixedMembersAll(w) · fixedMembersByLevel(w)
 *   adoptMembersIn(w, guids, { allowNone }) → { ids, converted, refused, notes }   inside a running change (floor-adopt.js adoptBoth)
 *   adoptMembers(guids)          → op: one change, one undo step
 *   REASONS                      every `reason` (words: adopt.why.<reason>, or adopt.why.member.<reason>)
 *
 * The rule is "the same shape or not at all". Accepted body: ONE IfcExtrudedAreaSolid, directly or through ONE IfcMappedItem that
 * places it without scale, shear or mirroring, with a rectangle, circle (columns) or parametric steel profile. The member is written
 * by the same writer as a drawn one (model-columns.js, model-beams.js), then its box and volume are measured again: a difference
 * over 1 mm or 0.1 percent (box, volume, centre of volume) takes that one element back and refuses it (`differs`). It keeps its line in the file (GlobalId, name,
 * property sets, level, material). Nothing the file may share is deleted.
 */
import { ids, val, inv4, mul4, productTriangles } from './ifc-util.js';
import { op } from './model-ops.js';
import { isPinned } from './pin-core.js';
import { undoJournal } from './ifc-place.js';
import { mergeJournal } from './element-numbers.js';
import { remakeColumn, readColumns, COLUMN_PSET } from './model-columns.js';
import { remakeBeam, readBeams, readBeamCuts, BEAM_PSET, BEAM_SLOPE_MAX, KEPT_OPENING_PSET } from './model-beams.js';
import { round } from './model-write.js';
import { FAMILIES, familyRows } from './shapes/sections.js';
import { hang, release, dress, sharing, unshare, reps, frame } from './wall-adopt.js';

export const REASONS = ['missing', 'kind', 'standard', 'pinned', 'level', 'parts', 'noBody', 'faceted', 'several', 'mapped', 'clipped', 'clipSolid', 'tapered',
  'leaning', 'steep', 'skew', 'rolled', 'profile', 'roundBeam', 'noSection', 'size', 'below', 'short', 'opening', 'differs'];
const DIM = 0.5;          // mm: a section matches the catalogue within this
const BOX_TOL = 1;        // mm
const VOL_TOL = 0.001;    // 0.1 percent
const MINE = /^CadCraft_(?!(ElementNumbers?|Pin|Keynote|SourceAttributes|Render|Class\w*|Phase\w*|Option\w*|Comment\w*|Tag\w*|Mark\w*|Link\w*)$)/;

const cls = (o) => String(o?.constructor?.name || '').toUpperCase();
const get = (w, h) => { const id = typeof h === 'number' ? h : h?.value; return typeof id === 'number' && id > 0 ? w.api.GetLine(w.mid, id, false) : null; };
const nums = (a) => (a || []).map((v) => Number(val(v)));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v); return l ? v.map((x) => x / l) : v; };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const apply = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
const turn = (M, d) => [M[0] * d[0] + M[4] * d[1] + M[8] * d[2], M[1] * d[0] + M[5] * d[1] + M[9] * d[2], M[2] * d[0] + M[6] * d[1] + M[10] * d[2]];
const world = (w, lp) => { const M = Array.from(w.api.GetWorldTransformMatrix(w.mid, lp)); M[12] *= w.unitMm; M[13] *= w.unitMm; M[14] *= w.unitMm; return M; };
const isTrue = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v ?? ''));
const r1 = (v) => Math.round(v * 10) / 10;
class Refuse extends Error { constructor(reason, vars) { super(reason); this.reason = reason; this.vars = vars; } }
const refuse = (reason, vars) => { throw new Refuse(reason, vars); };

// ----------------------------------------------------------------------------------------------------------- reading
/** The matrix of an IfcCartesianTransformationOperator3D; a scale, a shear or a mirror refuses. */
function operator(w, h) {
  const o = get(w, h);
  if (cls(o) !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3D' && cls(o) !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM') refuse('mapped');
  for (const k of ['Scale', 'Scale2', 'Scale3']) if (o[k] !== null && o[k] !== undefined && Math.abs(Number(val(o[k])) - 1) > 1e-9) refuse('mapped');
  const d = (x, fallback) => (x ? unit(nums(get(w, x).DirectionRatios).concat([0]).slice(0, 3)) : fallback);
  const z = d(o.Axis3, [0, 0, 1]), x0 = d(o.Axis1, [1, 0, 0]);
  if (Math.abs(dot(x0, z)) > 1e-6) refuse('mapped');
  const x = unit(add(x0, z, -dot(x0, z))), y = cross(z, x);
  if (o.Axis2 && dot(d(o.Axis2, y), y) < 1 - 1e-6) refuse('mapped');
  const at = nums(get(w, o.LocalOrigin)?.Coordinates).map((v) => v * w.unitMm);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, at[0] || 0, at[1] || 0, at[2] || 0, 1];
}
const solidKind = (c) => {
  if (c === 'IFCEXTRUDEDAREASOLIDTAPERED') refuse('tapered');
  if (/BOOLEAN/.test(c)) refuse('clipSolid');
  if (c !== 'IFCEXTRUDEDAREASOLID') refuse('faceted');
};
/** The one extrusion of a member's body: { itemId (on the element), solidId, s, M (solid → the element's placement axes) }. */
function memberBody(w, line) {
  const body = reps(w, line).filter((r) => /^(Body)?$/i.test(r.ident));
  if (!body.length) refuse('noBody');
  if (body.length > 1 || (body[0].line.Items || []).length !== 1) refuse('several');
  const itemId = body[0].line.Items[0].value;
  let solidId = itemId, s = get(w, solidId), M = null;
  if (cls(s) === 'IFCMAPPEDITEM') {
    const map = get(w, s.MappingSource), rep = get(w, map?.MappedRepresentation), target = operator(w, s.MappingTarget);
    if ((rep?.Items || []).length !== 1) refuse('several');
    M = mul4(target, frame(w, map.MappingOrigin));
    solidId = rep.Items[0].value; s = get(w, solidId);
    if (cls(s) === 'IFCMAPPEDITEM') refuse('mapped');
  }
  if (/BOOLEAN/.test(cls(s))) refuse(/HALFSPACE/.test(cls(get(w, s.SecondOperand))) ? 'clipped' : 'clipSolid');
  solidKind(cls(s));
  const P = frame(w, s.Position);
  return { itemId, solidId, s, M: M ? mul4(M, P) : P };
}
/** A parametric profile → { kind, …mm } and its placement; anything else refuses. */
function profileOf(w, h) {
  const p = get(w, h), c = cls(p), mm = (k) => Number(val(p[k]) || 0) * w.unitMm, M = frame(w, p?.Position);
  if (c === 'IFCRECTANGLEPROFILEDEF') return { M, kind: 'rect', x: mm('XDim'), y: mm('YDim') };
  if (c === 'IFCCIRCLEPROFILEDEF') return { M, kind: 'round', D: 2 * mm('Radius') };
  if (c === 'IFCISHAPEPROFILEDEF') {
    if (p.FlangeSlope !== null && p.FlangeSlope !== undefined && Math.abs(Number(val(p.FlangeSlope))) > 1e-9) refuse('profile');
    return { M, kind: 'I', bf: mm('OverallWidth'), d: mm('OverallDepth'), tw: mm('WebThickness'), tf: mm('FlangeThickness'), r: mm('FilletRadius') };
  }
  if (c === 'IFCUSHAPEPROFILEDEF') return { M, kind: 'C', d: mm('Depth'), bf: mm('FlangeWidth'), tw: mm('WebThickness'), tf: mm('FlangeThickness'), r: mm('FilletRadius') };
  if (c === 'IFCLSHAPEPROFILEDEF') { const d = mm('Depth'); return { M, kind: 'L', d, b: mm('Width') || d, t: mm('Thickness'), r: mm('FilletRadius') }; }
  if (c === 'IFCRECTANGLEHOLLOWPROFILEDEF') return { M, kind: 'RHS', b: mm('XDim'), h: mm('YDim'), t: mm('WallThickness'), r: mm('OuterFilletRadius') };
  if (c === 'IFCCIRCLEHOLLOWPROFILEDEF') return { M, kind: 'CHS', D: 2 * mm('Radius'), t: mm('WallThickness') };
  return refuse('profile');
}
/** The catalogue section of these sizes (within DIM), the one whose corner radius is nearest; none refuses `noSection`. */
export function matchSection(p) {
  const near = (a, b) => Math.abs(a - b) <= DIM;
  let best = null, score = Infinity;
  for (const f of FAMILIES) {
    if (f.kind !== p.kind) continue;
    for (const s of familyRows(f.id)) {
      let ok = false, off = 0;
      if (p.kind === 'I' || p.kind === 'C') { ok = near(s.d, p.d) && near(s.bf, p.bf) && near(s.tw, p.tw) && near(s.tf, p.tf); off = Math.abs((s.r || 0) - p.r) * 10 + Math.abs(s.d - p.d) + Math.abs(s.bf - p.bf) + Math.abs(s.tw - p.tw) + Math.abs(s.tf - p.tf); }
      else if (p.kind === 'L') { const d = s.h ?? s.b; ok = near(d, p.d) && near(s.b, p.b) && near(s.t, p.t); off = Math.abs(d - p.d) + Math.abs(s.b - p.b) + Math.abs(s.t - p.t); }
      else if (p.kind === 'RHS') { ok = near(s.h, p.h) && near(s.b, p.b) && near(s.t, p.t); off = Math.abs((s.ro || 0) - p.r) * 10 + Math.abs(s.h - p.h) + Math.abs(s.b - p.b) + Math.abs(s.t - p.t); }
      else if (p.kind === 'CHS') { ok = near(s.D, p.D) && near(s.t, p.t); off = Math.abs(s.D - p.D) + Math.abs(s.t - p.t); }
      if (ok && off < score) { best = s; score = off; }
    }
  }
  if (best) return best;
  const n = (v) => String(r1(v));
  const size = p.kind === 'CHS' ? n(p.D) + ' x ' + n(p.t) : p.kind === 'RHS' ? n(p.h) + ' x ' + n(p.b) + ' x ' + n(p.t)
    : p.kind === 'L' ? n(p.d) + ' x ' + n(p.b) + ' x ' + n(p.t) : n(p.d) + ' x ' + n(p.bf) + ' x ' + n(p.tw) + ' x ' + n(p.tf);
  return refuse('noSection', { size });
}

/** The element's material (its own, else its type's): { name, id (the IfcMaterial line) | null }. */
function materialOf(w, id, typeId) {
  const m = w.materialRel(id) || (typeId ? w.materialRel(typeId) : null);
  let line = m ? get(w, m.def) : null, lineId = m?.def ?? null;
  for (let i = 0; line && i < 6; i++) {
    const c = cls(line);
    if (c === 'IFCMATERIAL') return { name: String(val(line.Name) || '').trim(), id: lineId };
    const next = c === 'IFCMATERIALPROFILESETUSAGE' ? line.ForProfileSet : c === 'IFCMATERIALPROFILESET' ? line.MaterialProfiles?.[0]
      : c === 'IFCMATERIALLAYERSETUSAGE' ? line.ForLayerSet : c === 'IFCMATERIALLAYERSET' ? line.MaterialLayers?.[0]
        : c === 'IFCMATERIALCONSTITUENTSET' ? line.MaterialConstituents?.[0] : c === 'IFCMATERIALLIST' ? line.Materials?.[0] : line.Material;
    lineId = next?.value ?? null; line = next ? get(w, next) : null;
  }
  return { name: '', id: null };
}
/** Concrete, steel or timber from a material's name; null = the name says none of them. */
export function materialKind(name) {
  if (/steel|stahl|acier|staal|\bS ?(235|275|355|420|460)|\bA ?(36|500|572|992)\b/i.test(name)) return 'steel';
  if (/timber|wood|glulam|lumber|holz|bois|\bLVL\b|\bCLT\b|\bGL ?\d\d|\bC(14|16|18|24|27|30)\b(?!\/)/i.test(name)) return 'timber';
  if (/concrete|beton|b\u00e9ton|\bC ?\d\d ?\/ ?\d\d/i.test(name)) return 'concrete';
  return null;
}

const typeRel = (w, id) => {
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if ((r.RelatedObjects || []).some((h) => h.value === id)) return r.RelatingType?.value ?? null;
  }
  return null;
};
function context(w) {
  const parts = new Set(), ours = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value && (r.RelatedObjects || []).length) parts.add(r.RelatingObject.value); }
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false), d = get(w, r.RelatingPropertyDefinition);
    if (MINE.test(String(val(d?.Name) || ''))) for (const h of r.RelatedObjects || []) ours.add(h.value);
  }
  return { storeyOf: w.storeyOf(), host: w.hostIndex(), parts, ours };
}
const listOf = (w, name) => { try { return ids(w.api, w.mid, name); } catch (e) { return []; } };
/** Every column and beam of the file: id → { beam, standard }. */
function memberIds(w) {
  const out = new Map();
  for (const [name, beam, standard] of [['IFCCOLUMN', false, false], ['IFCBEAM', true, false], ['IFCCOLUMNSTANDARDCASE', false, true], ['IFCBEAMSTANDARDCASE', true, true]]) for (const id of listOf(w, name)) out.set(id, { beam, standard });
  return out;
}

/** Everything about one column or beam that the change needs, or a refusal. */
export function inspect(w, id, ctx, kind) {
  const line = w.api.GetLine(w.mid, id, false), guid = val(line.GlobalId), beam = kind.beam;
  if (isPinned(w, id)) refuse('pinned');
  if (ctx.ours.has(id)) refuse('kind');
  if (kind.standard) refuse('standard');
  const storey = ctx.storeyOf.get(id), stLine = storey ? w.api.GetLine(w.mid, storey, false) : null;
  if (cls(stLine) !== 'IFCBUILDINGSTOREY' || !stLine.ObjectPlacement) refuse('level');
  const lp = line.ObjectPlacement?.value;
  if (!lp || cls(get(w, lp)) !== 'IFCLOCALPLACEMENT') refuse('level');
  if (ctx.parts.has(id)) refuse('parts');
  const voids = ctx.host.voids.get(id) || [];
  if (voids.length && !beam) refuse('opening');
  if (!line.Representation) refuse('noBody');
  const stM = world(w, stLine.ObjectPlacement.value);
  if (Math.abs(stM[10] - 1) > 1e-6) refuse('level');
  const body = memberBody(w, line);
  const S = mul4(mul4(inv4(stM), world(w, lp)), body.M);   // the solid in the level's axes
  const depth = Number(val(body.s.Depth)) * w.unitMm;
  if (!(depth > 0)) refuse('noBody');
  const d = unit(turn(S, unit(nums(get(w, body.s.ExtrudedDirection).DirectionRatios).concat([0]).slice(0, 3))));
  const prof = profileOf(w, body.s.SweptArea);
  const P = mul4(S, prof.M), X = unit(turn(P, [1, 0, 0])), Y = unit(turn(P, [0, 1, 0])), C = apply(P, [0, 0, 0]);
  const square = Math.abs(dot(d, X)) < 1e-6 && Math.abs(dot(d, Y)) < 1e-6;
  const typeId = typeRel(w, id), mat = materialOf(w, id, typeId);
  const info = { id, guid, name: String(val(line.Name) || ''), storey, lp, itemId: body.itemId, solidId: body.solidId, typeId, beam, matId: mat.id, matName: mat.name };
  // the section
  let shape, width, height, section = '';
  if (prof.kind === 'rect') { shape = 'rect'; width = prof.x; height = prof.y; }
  else if (prof.kind === 'round') { if (beam) refuse('roundBeam'); shape = 'round'; width = height = prof.D; }
  else {
    const rec = matchSection(prof);
    shape = 'steel'; section = rec.name;
    width = prof.kind === 'RHS' ? prof.b : prof.kind === 'CHS' ? prof.D : prof.kind === 'L' ? prof.b : prof.bf;
    height = prof.kind === 'RHS' ? prof.h : prof.kind === 'CHS' ? prof.D : prof.d;
  }
  if (!(width >= 10 && height >= 10)) refuse('size');
  const said = materialKind(mat.name);
  const material = shape === 'steel' ? 'steel' : said === 'timber' ? 'timber' : 'concrete';
  info.note = shape !== 'steel' && said !== material;   // the name says nothing the tools know (or a solid steel bar): concrete, and the result says so
  Object.assign(info, { shape, section, material });
  if (!beam) {
    if (Math.hypot(d[0], d[1]) * depth > 1) refuse('leaning');
    if (!square || Math.abs(X[2]) > 1e-6 || Math.abs(Y[2]) > 1e-6) refuse('skew');
    if (prof.kind === 'L' && dot(cross([0, 0, 1], X), Y) < 0) refuse('rolled');   // a mirrored angle: no turn makes it
    const base = d[2] > 0 ? C[2] : C[2] - depth, len = depth;
    if (!(len >= 10)) refuse('short');
    if (!(base + len >= 10)) refuse('below');
    return Object.assign(info, { at: [C[0], C[1]], angle: Math.atan2(X[1], X[0]) * 180 / Math.PI, width, depth: height, base, len });
  }
  if (!square) refuse('skew');
  if (Math.abs(d[2]) > Math.sin(BEAM_SLOPE_MAX * Math.PI / 180) + 1e-9) refuse('steep');
  const up = unit(add([0, 0, 1], d, -d[2]));
  let w_ = width, h_ = height;
  if (Math.abs(dot(Y, up)) > 1 - 1e-6) {
    if (prof.kind === 'L' && dot(Y, up) < 0) refuse('rolled');
  } else if (Math.abs(dot(X, up)) > 1 - 1e-6) {   // a quarter turn: the same solid only for a rectangle, a square tube or a pipe
    if (shape === 'rect') { w_ = height; h_ = width; }
    else if (!(prof.kind === 'CHS' || (prof.kind === 'RHS' && Math.abs(prof.b - prof.h) < 0.01))) refuse('rolled');
  } else refuse('rolled');
  let start = C, dir = d;
  if (prof.kind === 'C' || prof.kind === 'L') {   // the profile's X is left of A → B, as a drawn beam's
    if (dot(d, unit(cross(X, [0, 0, 1]))) < 0) { start = add(C, d, depth); dir = d.map((v) => -v); }
  }
  const T0 = add(start, up, h_ / 2), T1 = add(T0, dir, depth);
  const len = Math.hypot(T1[0] - T0[0], T1[1] - T0[1]);
  if (!(len >= 100)) refuse('short');
  const rise = Math.abs(T1[2] - T0[2]) < 0.5 ? 0 : T1[2] - T0[2];
  // a steel beam keeps its holes (bolt holes and the like): each stays the opening it was, hung on the beam
  if (voids.length && (shape !== 'steel' || rise || !voids.every((o) => keepable(w, ctx, o)))) refuse('opening');
  info.openings = voids;
  return Object.assign(info, { a: [T0[0], T0[1]], b: [T1[0], T1[1]], top: T0[2], rise, width: w_, depth: h_ });
}

/** An opening that can stay as it is: a placement and a body of its own, nothing filling it. */
function keepable(w, ctx, oid) {
  const line = w.api.GetLine(w.mid, oid, false), lp = line.ObjectPlacement?.value;
  return !!lp && cls(get(w, lp)) === 'IFCLOCALPLACEMENT' && !!line.Representation && !(ctx.host.fills.get(oid) || []).length;
}

export function memberAdoptPlan(w, guids) {
  const ctx = context(w), members = memberIds(w);
  const done = new Set([...readColumns(w), ...readBeams(w)].map((x) => x.guid));
  const convert = [], refused = [], already = [];
  for (const guid of new Set(guids)) {
    if (done.has(guid)) { already.push(guid); continue; }
    const id = w.productByGuid(guid);
    if (!id || !members.has(id)) { refused.push({ guid, name: '', reason: 'missing' }); continue; }
    try { convert.push(inspect(w, id, ctx, members.get(id))); }
    catch (e) {
      if (!(e instanceof Refuse)) console.warn('member-adopt', e);   // i18n-ignore: a console note
      refused.push({ guid, name: String(val(w.api.GetLine(w.mid, id, false)?.Name) || ''), reason: e instanceof Refuse ? e.reason : 'faceted', ...(e.vars ? { vars: e.vars } : {}) });
    }
  }
  return { convert, refused, already };
}

/** Columns and beams a drawing tool cannot edit yet, by level id (a Map: storey id → [GlobalId]). */
export function fixedMembersByLevel(w) {
  const ctx = context(w), out = new Map();
  for (const id of memberIds(w).keys()) {
    if (ctx.ours.has(id)) continue;
    const st = ctx.storeyOf.get(id);
    if (!st) continue;
    if (!out.has(st)) out.set(st, []);
    out.get(st).push(w.guidOf(id));
  }
  return out;
}
export function isFixedMember(w, id) {
  return memberIds(w).has(id) && !w.readPset(id, COLUMN_PSET) && !w.readPset(id, BEAM_PSET);
}
export function fixedMembersOn(w, storeyGuid) { return fixedMembersByLevel(w).get(w.byGuid(storeyGuid)) || []; }
export function fixedMembersAll(w) { return [...fixedMembersByLevel(w).values()].flat(); }

// ----------------------------------------------------------------------------------------------------------- writing
/** Box (mm), volume (mm³) and centre of volume (mm) of an element as the viewer draws it; null when it draws nothing. */
export function measure(w, id) {
  const t = productTriangles(w.api, w.mid, id, w.unitMm), P = t.positions, I = t.indices, k = w.unitMm;
  if (!P.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a], P[i] * k); hi[a] = Math.max(hi[a], P[i] * k); }
  // about the box's middle: a model far from its origin keeps its digits
  const m = lo.map((v, i) => (v + hi[i]) / 2), at = (i) => [P[i * 3] * k - m[0], P[i * 3 + 1] * k - m[1], P[i * 3 + 2] * k - m[2]];
  let v = 0;
  const c = [0, 0, 0];   // the centre of volume: a channel turned the wrong way round has the same box and volume
  const n = I ? I.length : P.length / 3;
  for (let j = 0; j < n; j += 3) { const [p, q, r] = I ? [at(I[j]), at(I[j + 1]), at(I[j + 2])] : [at(j), at(j + 1), at(j + 2)], t6 = dot(p, cross(q, r)); v += t6; for (let i = 0; i < 3; i++) c[i] += t6 * (p[i] + q[i] + r[i]); }
  return { vol: Math.abs(v / 6), box: [...lo, ...hi], mid: m.map((x, i) => x + (v ? c[i] / v / 4 : 0)) };
}
export const sameShape = (a, b) => !!a && !!b && Math.abs(a.vol - b.vol) <= a.vol * VOL_TOL && a.box.every((x, i) => Math.abs(x - b.box[i]) <= BOX_TOL) && a.mid.every((x, i) => Math.abs(x - b.mid[i]) <= BOX_TOL);

const setsOf = (w, id) => {
  const names = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if ((r.RelatedObjects || []).some((h) => h.value === id)) names.add(String(val(get(w, r.RelatingPropertyDefinition)?.Name) || ''));
  }
  return names;
};

function writeOne(w, c, placements, shared) {
  const before = measure(w, c.id);
  if (!before) refuse('noBody');
  const stLp = w.api.GetLine(w.mid, c.storey, false).ObjectPlacement.value;
  const common = c.beam ? 'Pset_BeamCommon' : 'Pset_ColumnCommon';
  for (const name of [common, c.beam ? 'Qto_BeamBaseQuantities' : 'Qto_ColumnBaseQuantities']) unshare(w, c.id, name, shared);
  const was_ = w.readPset(c.id, common) || {};
  // what its old type says about it stays on the element (it moves to a type of the tools' own)
  const fromType = [];
  if (c.typeId) {
    const have = setsOf(w, c.id);
    for (const h of get(w, c.typeId)?.HasPropertySets || []) { const d = get(w, h); if (d && !have.has(String(val(d.Name) || '')) && cls(d) === 'IFCPROPERTYSET' && val(d.Name) !== common) fromType.push(h.value); }
  }
  const holes = (c.openings || []).map((id) => { const h = w.api.GetLine(w.mid, id, false).ObjectPlacement.value; return { id, lp: h, M: world(w, h) }; });
  const holeLps = new Set(holes.map((h) => h.lp));
  const children = (shared.placements.has(c.lp) ? [] : placements.get(c.lp) || []).filter((h) => !holeLps.has(h)).map((h) => [h, world(w, h)]);
  const lp = w.placeAt(stLp, 0, 0, 0, 0);
  const line = w.touch(c.id); line.ObjectPlacement = w.H(lp); w.write(line);
  for (const [child, M] of children) hang(w, child, lp, M);
  const was = release(w, c.id, c.itemId, shared, [c.itemId, c.solidId]);
  const spec = { id: c.id, guid: c.guid, storey: c.storey, shape: c.shape, width: c.width, depth: c.depth, section: c.section, material: c.material, topLevel: '', topOffset: 0 };
  if (c.beam) {
    const off = readBeamCuts(w).cut ? { cutA: 'off', cutB: 'off' } : {};   // the project cuts beams at columns: this one keeps the shape it came with
    remakeBeam(w, { ...spec, ...off, a: c.a, b: c.b, height: c.top, endRise: c.rise, bulge: 0, blockouts: [] });
  } else remakeColumn(w, { ...spec, at: c.at, angle: c.angle, height: c.base + c.len, baseOffset: c.base, onGround: false });
  dress(w, c.id, was);
  for (const h of holes) {
    // a placement of its own (holes often share one), and the beam top it was made at, so it follows a change of height
    const own = w.placeAt(lp, 0, 0, 0, 0), o = w.touch(h.id);
    o.ObjectPlacement = w.H(own); w.write(o);
    hang(w, own, lp, h.M);
    w.upsertPset(h.id, KEPT_OPENING_PSET, [['Top', 'IFCLENGTHMEASURE', round(w.u(c.top))]]);
  }
  const flags = ['IsExternal', 'LoadBearing'].filter((k) => was_[k] !== undefined && was_[k] !== null).map((k) => [k, 'IFCBOOLEAN', isTrue(was_[k])]);
  if (flags.length) w.upsertPset(c.id, common, flags);
  // its own material name stays (the native writer names Concrete, Steel or Timber)
  if (c.matId && !/^(concrete|steel|timber)$/i.test(c.matName)) {
    const m = w.materialRel(c.id);
    if (m && m.def !== c.matId) {
      const rel = w.touch(m.rel), rest = rel.RelatedObjects.filter((h) => h.value !== c.id);
      if (rest.length) { rel.RelatedObjects = rest; w.write(rel); w.associateMaterial(c.id, c.matId); } else { rel.RelatingMaterial = w.H(c.matId); w.write(rel); }
    }
  }
  for (const def of fromType) w.relate(c.id, def);
  w._defs = null;
  if (!sameShape(before, measure(w, c.id))) refuse('differs');
}

export function adoptMembersIn(w, guids, { allowNone = false } = {}) {
  const { convert, refused } = memberAdoptPlan(w, guids);
  const none = () => Object.assign(new Error('model.err.adopt.nomembers'), { key: 'model.err.adopt.nomembers', refused });
  if (!convert.length && allowNone) return { ids: [], converted: [], refused, notes: [] };
  if (!convert.length) throw none();
  const placements = new Map();
  for (const lp of ids(w.api, w.mid, 'IFCLOCALPLACEMENT')) {
    const rel = w.api.GetLine(w.mid, lp, false).PlacementRelTo?.value;
    if (rel) { if (!placements.has(rel)) placements.set(rel, []); placements.get(rel).push(lp); }
  }
  const shared = sharing(w);
  const done = [], notes = [];
  for (const c of convert) {
    // each element is written on a journal of its own, so one that does not come out the same is taken back alone
    const main = w.journal;
    w.begin();
    try {
      writeOne(w, c, placements, shared);
      mergeJournal(main, w.journal);
      w.journal = main;
      done.push(c);
      if (c.note) notes.push({ guid: c.guid, name: c.name, material: c.matName });
    } catch (e) {
      undoJournal(w.api, w.mid, w.journal);
      w.journal = main;
      w._guids = w._anyGuids = w._defs = w._mats = w._structTypes = null; w._last = undefined;
      if (!(e instanceof Refuse)) console.warn('member-adopt', e);   // i18n-ignore: a console note
      refused.push({ guid: c.guid, name: c.name, reason: e instanceof Refuse ? e.reason : 'differs' });
    }
  }
  if (!done.length && !allowNone) throw none();
  return { id: done[0]?.id ?? null, ids: done.map((c) => c.id), converted: done.map((c) => c.guid), refused, notes };
}
export function adoptMembers(guids) { return op((w) => adoptMembersIn(w, guids)); }

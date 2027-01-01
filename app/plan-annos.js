/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-annos.js: dimensions between any two points, chained dimensions, angular dimensions, spot levels, plan text and leaders
 * (0.12.2 FX.717, lane `dims`). DOM-free: the model layer and the drawing geometry; plan-annos-ui.js is the tools.
 *
 * One IfcAnnotation per annotation, in its level, with the set CadCraft_PlanAnno { Spec (JSON), Geometry, Status, Text }:
 *   Spec = { version: 1, kind: 'dim' | 'chain' | 'angle' | 'spot' | 'text', view: 'plan:<level guid>' | 'rcp:<level guid>' | 'callout:<id>', ... }
 *     dim    refs [A, B], axis 'x' | 'y' | 'aligned', offset (mm, signed: the line's distance from the measured points)
 *     chain  refs [A, B, C, …], axis, offset, overall (true: a second line with the whole length)
 *            an aligned dim or chain may carry along [A, B] (MW.1698): the two points whose direction the line keeps (and the offset
 *            is measured from along[0]) after an end point was taken out or moved; none = from the first to the last ref
 *     angle  mode 'walls': walls [guid, guid], signs [±1, ±1] (which way along each wall the angle opens), r (arc radius, mm)
 *            mode 'pts':   refs [vertex, A, B], r
 *     spot   ref P, z (mm above the level's floor), rel (true: read from the level, false: from the project's zero), prefix, suffix, side ±1
 *     text   p [x, y] (the text's left end, on its first baseline), text, rot (degrees), ref P | null (a leader to that point)
 *   dim, chain and spot may carry units (0.13 MU.1): one of display-units.js UNITS; none = the drawing's units. Other units than the
 *   drawing's always print their mark (dim-units.js).
 *   They may also carry alt (0.13 MU.2): the second unit in brackets, or 'none'; no alt = the drawing's second unit (dim-alt.js).
 * A point ("end") remembers what it was picked on and follows it:
 *   { k: 'p', p }                                  a free point
 *   { k: 'w', wall, reference, station }           a wall's reference line (face, centre line, core), station 0..1 along it (0 and 1: its ends)
 *   { k: 'o', open, edge: 's' | 'c' | 'e', reference }   a door or window: its start edge, centre or end edge, on a wall reference line
 *   { k: 'c', col, at: 'c' | '0'..'3' }            a column: its centre or a corner
 *   { k: 'g', grid: tag, s }                       a grid line, s 0..1 along it
 *   { k: 'x', grids: [tag, tag] }                  where two grid lines cross
 * Each also carries `c`, the point it was last at: when the element it was picked on is deleted the annotation keeps that point
 * (it turns free: syncPlanAnnos writes it as a free point on the next change), exactly as nothing else about the drawing moves.
 *
 * Nothing here moves an element: an annotation only reads. A pinned element is never touched by one.
 *
 *   readPlanAnnos(w) · planContext(w, storey) · refPoint(R, ctx, storey) → { p, live } | null
 *   annoGeometry(rec, ctx, o) → { dims: [...], prims: [...], pick: [[x1,y1,x2,y2]…], text, value } | null     (plan mm, paper sizes in prims)
 *   annoItems(prims, P, k, o) → sheet items [{ t: 'line' | 'fill' | 'text', … }]                              (the renderers' one drawing code)
 *   savePlanAnno(spec) · savePlanAnnos([spec]) · removePlanAnnos([guid]) → ops · syncPlanAnnos(w)
 */
import { partyId } from './party-private.js';   // MW.1639
import { runCommitHooks } from './model-ops.js';   // MW.286
import { turnPt, unturnPt, textRot } from './plan-turn.js';   // MW.246
import { ids, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { readWalls, locationOffset } from './model-walls.js';
import { objectUnits, tagUnits, refUnits, spotUnitsOf } from './object-units.js';   // 0.13 MU.3: an element's own units
import { readOpenings } from './model-openings.js';
import { readLevels } from './model-levels.js';
import { wallGeom, BULGE_MAX } from './model-arcs.js';
import { referencePoint } from './wall-dimensions.js';
import { isWallReference } from './wall-faces.js';   // FX.1266
import { annoMm } from './anno-scale-bim.js';
import { annoItems } from './plan-annos-items.js';
import { readMaterials } from './project-materials.js';
import { markGeometry, MARK_SHAPES, MARK_OF, markSrcOf } from './plan-marks.js';
// MW.601: a mark of a stair step ({ of: 'step', ref { k: 's' } }) is a mark too; the stairs come through the readers   // MW.85: door, window and wall marks
import { fmtLen, isMetric, lenMark, UNITS } from './model-units.js';
import { cleanAlt, altOf, withAlt, readDrawingAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { t as tr } from './i18n.js';
import { fillFields, framePoints, TAG_SHAPES } from './tag-style.js';   // MW.638: a note's frame and its fields
import { symbolLookup, turnGeometry, geometryBounds, FAMILY_KEY_RE, SYMBOL_TEXT_MAX } from './anno-symbols.js';   // MW.748

export const ANNO_PSET = 'CadCraft_PlanAnno';
export const ANNO_TYPE = 'CadCraft_PlanAnno';
export const ANNO_KINDS = ['dim', 'chain', 'angle', 'spot', 'text', 'mark', 'symbol'];   // MW.748: a placed annotation symbol
const VIEW_RE = /^(plan:|rcp:|callout:|drafting:).+/;   // MW.236: drafting views
const DEG = Math.PI / 180;
export const MAX_REFS = 64;

// Columns and grids are read by modules that import model-ops (which calls syncPlanAnnos): they are handed in, not imported, so the
// import graph stays a tree. plan-annos-ui.js (and the tests) call setReaders once.
const readers = { columns: () => [], grids: () => [], services: () => ({ runs: [], devices: [] }), stairs: () => [] };
const stairsOf = (w) => { try { return readers.stairs(w) || []; } catch (e) { console.error(e); return []; } };
export function setReaders(r) { Object.assign(readers, r); }

// ---------------------------------------------------------------------------------------------------------------- the points
export const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l] : null; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const finite = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

/** The corner / centre points of a column on its level: [centre, c0, c1, c2, c3]. */
export function columnPoints(c) {
  const a = (c.angle || 0) * DEG, ca = Math.cos(a), sa = Math.sin(a), hw = (c.width || 0) / 2, hd = (c.depth || c.width || 0) / 2;
  const at = (x, y) => [c.at[0] + x * ca - y * sa, c.at[1] + x * sa + y * ca];
  if (c.shape === 'round') return [c.at, at(hw, 0), at(0, hw), at(-hw, 0), at(0, -hw)];
  return [c.at, at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)];
}
/** Where two infinite lines through (a1, b1) and (a2, b2) cross, or null when they are parallel. */
export function lineCross(a1, b1, a2, b2) {
  const r = sub(b1, a1), s = sub(b2, a2), den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9 * Math.max(1, len(r) * len(s))) return null;
  const tt = ((a2[0] - a1[0]) * s[1] - (a2[1] - a1[1]) * s[0]) / den;
  return [a1[0] + r[0] * tt, a1[1] + r[1] * tt];
}
function gridAxis(ctx, tag) { return (ctx.grids || []).find((g) => g.tag === tag) || null; }

/** MW.638: the element a note's leader points at, as the fields of a note read it: { name, type, mark, level, width, height, thickness, material, props } or null (a point, a grid, or an element that is gone). */
export function refElement(R, ctx, storey) {
  if (!R || typeof R !== 'object') return null;
  let e = null, src = null;
  if (R.k === 'o') { src = (ctx.openings || []).find((x) => x.guid === R.open); if (src) e = { name: src.name, type: src.typeName, mark: src.mark, width: src.width, height: src.height }; }
  else if (R.k === 'w') { src = (ctx.walls || []).find((x) => x.guid === R.wall); if (src) e = { name: src.name, type: src.typeName, mark: src.mark, thickness: src.t, height: src.fixedHeight || undefined }; }
  else if (R.k === 'c') { src = (ctx.columns || []).find((x) => x.guid === R.col); if (src) e = { name: src.name, type: src.typeName || src.type, mark: src.mark, width: src.width, height: src.height }; }
  if (!e) return null;
  const lv = (ctx.levels || []).find((l) => l.id === (src.storey ?? storey));
  e.level = lv ? lv.name : '';
  e.ownUnits = ctx.ownUnits?.byGuid.get(src.guid) || '';   // 0.13 MU.3
  e.props = new Proxy({}, { get: (_, k) => { const dot = String(k).indexOf('.'); return dot > 0 && ctx.propOf ? ctx.propOf(src, k.slice(0, dot), k.slice(dot + 1)) : undefined; } });
  return e;
}
/** The text of a note as it is drawn and exported: its field codes filled from the element the leader points at. */
export const noteText = (rec, ctx, storey, units) => fillFields(rec.text, rec.ref ? refElement(rec.ref, ctx, storey) : null, units);

/** The point of one end now: { p, live } (live false: the element is gone and the last known point stands) or null. */
export function refPoint(R, ctx, storey) {
  if (!R || typeof R !== 'object') return null;
  let p = null;
  switch (R.k) {
    case 'p': p = finite(R.p) ? R.p : null; return p ? { p, live: true } : null;
    case 'w': p = referencePoint({ wall: R.wall, reference: R.reference, station: R.station }, ctx.walls, storey); break;
    case 'o': {
      const o = (ctx.openings || []).find((x) => x.guid === R.open), wall = o && ctx.walls.find((x) => x.guid === o.wallGuid);
      if (!wall || wall.storey !== storey || !isWallReference(R.reference) || wall.referenceIssue) break;
      const g = wallGeom(wall), s = o.offset + (R.edge === 's' ? 0 : R.edge === 'e' ? o.width : o.width / 2);
      const off = locationOffset(R.reference, wall.t, wall.extSide, wall.assembly);
      const q = Number.isFinite(off) ? g.at(s, off) : null;
      p = q && q.every(Number.isFinite) ? q : null;
      break;
    }
    case 'c': {
      const c = (ctx.columns || []).find((x) => x.guid === R.col);
      if (!c || c.storey !== storey) break;
      const pts = columnPoints(c), i = R.at === 'c' ? 0 : Number(R.at) + 1;
      p = pts[i] || null;
      break;
    }
    case 'g': {
      const g = gridAxis(ctx, R.grid);
      if (g && Number.isFinite(R.s)) p = [g.a[0] + (g.b[0] - g.a[0]) * R.s, g.a[1] + (g.b[1] - g.a[1]) * R.s];
      break;
    }
    case 'x': {
      const g1 = gridAxis(ctx, R.grids?.[0]), g2 = gridAxis(ctx, R.grids?.[1]);
      if (g1 && g2) p = lineCross(g1.a, g1.b, g2.a, g2.b);
      break;
    }
    default: return null;
  }
  if (finite(p)) return { p, live: true };
  return finite(R.c) ? { p: R.c, live: false } : null;
}
const asPoint = (R, ctx, storey) => refPoint(R, ctx, storey)?.p || null;

// ---------------------------------------------------------------------------------------------------------------- reading
export function validSpec(d) {
  if (!d || d.version !== 1 || !ANNO_KINDS.includes(d.kind) || !VIEW_RE.test(d.view || '')) return false;
  const refOk = (r) => r && ['p', 'w', 'o', 'c', 'g', 'x'].includes(r.k);
  const refsOk = (n, max = MAX_REFS) => Array.isArray(d.refs) && d.refs.length >= n && d.refs.length <= max && d.refs.every(refOk);
  if (d.along !== undefined && !(['dim', 'chain'].includes(d.kind) && Array.isArray(d.along) && d.along.length === 2 && d.along.every(refOk))) return false;
  switch (d.kind) {
    case 'dim': return refsOk(2, 2) && ['x', 'y', 'aligned'].includes(d.axis) && Number.isFinite(d.offset);
    case 'chain': return refsOk(2) && ['x', 'y', 'aligned'].includes(d.axis) && Number.isFinite(d.offset);
    case 'angle': return Number.isFinite(d.r) && d.r > 0 && (d.mode === 'walls' ? Array.isArray(d.walls) && d.walls.length === 2 && Array.isArray(d.signs) && d.signs.length === 2 : d.mode === 'pts' && refsOk(3, 3));
    case 'spot': return !!d.ref && ['p', 'w', 'o', 'c', 'g', 'x'].includes(d.ref.k) && Number.isFinite(d.z ?? 0);
    case 'text': return finite(d.p) && typeof d.text === 'string' && d.text.length > 0 && (!d.ref || ['p', 'w', 'o', 'c', 'g', 'x'].includes(d.ref.k));
    case 'symbol': return finite(d.p) && Number.isFinite(d.rot) && FAMILY_KEY_RE.test(d.family || '');
    case 'mark': return !!d.ref && (d.of === 'step' ? d.ref.k === 's' && typeof d.ref.el === 'string' && Number.isInteger(d.ref.step) && d.ref.step >= 1 && finite(d.at) : (d.ref.k === 'o' || d.ref.k === 'w' || (d.ref.k === 'm' && typeof d.ref.el === 'string')) && MARK_OF.includes(d.of)) && Array.isArray(d.offset) && d.offset.length === 2 && d.offset.every(Number.isFinite);
    default: return false;
  }
}
export function readPlanAnnos(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCANNOTATION'); } catch (e) { return out; }
  let so = null;
  for (const id of list) {
    const ps = w.readPset(id, ANNO_PSET);
    if (!ps) continue;
    so ??= w.storeyOf();
    let spec = null;
    try { spec = JSON.parse(ps.Spec); } catch (e) { spec = null; }
    const base = { id, guid: w.guidOf(id), storey: so.get(id) ?? null, geometry: ps.Geometry || '', ...(partyId(ps.PrivateTo) ? { privateTo: ps.PrivateTo } : {}) };   // MW.1639
    out.push(spec && validSpec(spec) ? { ...spec, ...base } : { ...base, kind: 'broken', view: null, issue: 'invalid' });
  }
  return out;
}
/** MW.607: ducts, pipes, terminals, fixtures and equipment of a level, for their marks (a model without them, or a reader that fails, gives none). */
function servicesOf(w, storey) {
  try { return readers.services(w, storey) || { runs: [], devices: [] }; } catch (e) { return { runs: [], devices: [] }; }
}
/** The project's material names by id, for wall material marks (and the air gap's name). A library that cannot be read gives none: the layer's own name is used. */
export function materialNamesOf(w) {
  const names = { cavity: tr('model.mat.air') };
  try { for (const m of readMaterials(w)) names[m.id] = m.name; } catch (e) { /* the layer's own name is used */ }
  return names;
}
/** Columns and grid lines for a level (the readers plan-annos-ctx.js hands in), and the material names. */
export function extraContext(w, storey) {
  let columns = [], grids = [];
  try { columns = readers.columns(w) || []; } catch (e) { columns = []; }
  try { grids = readers.grids(w, storey) || []; } catch (e) { grids = []; }
  return { columns, grids, materialNames: materialNamesOf(w), services: servicesOf(w, storey), stairs: stairsOf(w), symbolGeom: symbolLookup(w), dimAlt: readDrawingAlt(w) };
}
/** What the annotations resolve against: the walls (all levels), doors and windows, columns and the level's grid lines. */
export function planContext(w, storey) {
  const ctx = planContextOf(w, storey);
  ctx.ownUnits = objectUnits(w);   // 0.13 MU.3: elements with units of their own, for their dimensions, marks and notes
  tagUnits(ctx.ownUnits, ctx.walls, ctx.openings);
  return ctx;
}
function planContextOf(w, storey) {
  const walls = readWalls(w), levels = readLevels(w);
  let columns = [], grids = [];
  try { columns = readers.columns(w) || []; } catch (e) { columns = []; }
  try { grids = readers.grids(w, storey) || []; } catch (e) { grids = []; }
  const propOf = (el, pset, name) => { try { const ps = el && el.id !== undefined ? w.readPset(el.id, pset) : null; const v = ps ? ps[name] : undefined; return v === undefined || v === null || v === '' ? undefined : typeof v === 'object' && 'value' in v ? val(v) : v; } catch (e) { return undefined; } };
  return { storey, walls, openings: readOpenings(w, null, walls), columns, grids, levels, materialNames: materialNamesOf(w), services: servicesOf(w, storey), stairs: stairsOf(w), propOf, symbolGeom: symbolLookup(w), dimAlt: readDrawingAlt(w) };
}

// ---------------------------------------------------------------------------------------------------------------- the numbers
/** 1 decimal at most, no trailing zero: 90°, 33.7°. */
export function fmtDeg(deg) { const r = Math.round(deg * 10) / 10; return (Number.isInteger(r) ? String(r) : r.toFixed(1)) + '°'; }
/** A level the way a section reads it: metric in metres to the millimetre with its sign (+2.700, ±0.000, -0.150); feet and inches otherwise. */
export function fmtSpot(mm, units) {
  const v = Math.abs(mm) < 0.5 ? 0 : mm;
  if (isMetric(units)) return (v === 0 ? '±' : v > 0 ? '+' : '-') + (Math.abs(v) / 1000).toFixed(3);
  return (v === 0 ? '±' : v > 0 ? '+' : '-') + fmtLen(Math.abs(v), units);
}
/** A level with its unit: what a spot level writes in another unit than the drawing's (0.13 MU.1). */
const markedSpot = (v, u) => fmtSpot(v, u) + (isMetric(u) ? ' m' : u === 'ftin' ? '' : ' ' + (u === 'ftdec' ? 'ft' : u));
/** A spot level's figure: in its own units (`own`, else the drawing's `units`), then the second unit in brackets. Metric levels all read in metres, so one metric unit is not repeated in another. */
export function spotWords(v, units, own = null, alt = '') {
  const main = own ? markedSpot(v, own) : fmtSpot(v, units);
  return alt && !(isMetric(alt) && isMetric(own || units)) ? main + ' [' + markedSpot(v, alt) + ']' : main;
}
/** The height a spot level reads: the level's floor (+ its offset), from the project's zero, or relative to the level. */
export function spotValue(spec, ctx, storey) {
  const lv = (ctx.levels || []).find((l) => l.id === storey);
  const z = Number(spec.z) || 0;
  return (spec.rel ? 0 : lv?.elevation || 0) + z;
}

// ---------------------------------------------------------------------------------------------------------------- geometry
export function dimLine(P0, P1, axis) {
  const a = P0, end = P1, b = axis === 'x' ? [end[0], a[1]] : axis === 'y' ? [a[0], end[1]] : end;
  return { a, b, witnesses: [a, end], value: len(sub(b, a)) };
}
export function chainDims(points, axis, offset, overall, gap, base = null) {
  const origin = base ? base[0] : points[0];
  let u = axis === 'x' ? [1, 0] : axis === 'y' ? [0, 1] : unit(sub(base ? base[1] : points[points.length - 1], origin)) || [1, 0];
  const rows = points.map((p) => ({ p, s: dot(sub(p, origin), u) })).sort((x, y) => x.s - y.s);
  const at = (s) => [origin[0] + u[0] * s, origin[1] + u[1] * s];
  const out = [];
  for (let i = 0; i + 1 < rows.length; i++) {
    const d = rows[i + 1].s - rows[i].s;
    if (d < 0.5) continue;
    out.push({ a: at(rows[i].s), b: at(rows[i + 1].s), witnesses: [rows[i].p, rows[i + 1].p], value: d, off: offset });
  }
  if (overall && out.length > 1) {
    const first = rows[0], last = rows[rows.length - 1], d = last.s - first.s;
    out.push({ a: at(first.s), b: at(last.s), witnesses: [first.p, last.p], value: d, off: offset + (offset < 0 ? -gap : gap), overall: true });
  }
  return out;
}
// ---------------------------------------------------------------------------------------------------- MW.1698: points in and out
/** The two points an aligned line takes its direction from (MW.1698 `along`), or null (then the first and last refs). */
function alongPoints(spec, at) {
  if (spec.axis !== 'aligned' || !spec.along) return null;
  const two = spec.along.map(at);
  return two.every(Boolean) && unit(sub(two[1], two[0])) ? two : null;
}
/** Which way the figures of a record with these points run: a plain x or y dim runs from its first point to its second. */
function natural(kind, axis, pts) {
  if (axis === 'x') return [kind === 'dim' && pts[1][0] < pts[0][0] ? -1 : 1, 0];
  if (axis === 'y') return [0, kind === 'dim' && pts[1][1] < pts[0][1] ? -1 : 1];
  return unit(sub(pts[pts.length - 1], pts[0])) || [1, 0];
}
/**
 * The line of a dim or chain now: { pts (refs order), origin, u, n, s (along u, refs order), order (refs index by drawn index) }, or null
 * when a point cannot be found. `at(ref)` gives a ref's point. The line is origin + n * offset + u * s.
 */
export function dimFrame(spec, at) {
  const pts = spec.refs.map(at);
  if (pts.some((p) => !p)) return null;
  const base = alongPoints(spec, at), origin = base ? base[0] : pts[0];
  const u = base ? unit(sub(base[1], base[0])) : natural(spec.kind, spec.axis, pts);
  const s = pts.map((p) => dot(sub(p, origin), u));
  return { pts, origin, u, n: [-u[1], u[0]], s, order: s.map((_, i) => i).sort((a, b) => s[a] - s[b]) };
}
/** `spec` with these refs, its dimension line where it was: { spec } (dim for two refs, else chain). */
function rebuild(spec, refs, F, at) {
  const { id, guid, storey, geometry, issue, privateTo, along, ...rest } = spec;
  const kind = refs.length === 2 ? 'dim' : 'chain', out = { ...rest, kind, refs };
  if (kind === 'dim') delete out.overall; else out.overall = spec.kind === 'chain' && !!spec.overall;
  const L = [F.origin[0] + F.n[0] * spec.offset, F.origin[1] + F.n[1] * spec.offset];   // a point of the line as it lies
  const pts = refs.map(at), u = natural(kind, spec.axis, pts);
  const reach = Math.max(1000, ...pts.map((p) => len(sub(p, F.origin))));
  let from = pts[0], n = [-u[1], u[0]];
  if (spec.axis === 'aligned' && Math.abs(u[0] * F.u[1] - u[1] * F.u[0]) * reach > 0.05) {   // the ends no longer give the old direction: keep it
    out.along = along && alongPoints(spec, at) ? along : [spec.refs[0], spec.refs[spec.refs.length - 1]];
    from = F.origin; n = F.n;
  }
  out.offset = Math.round(dot(sub(L, from), n) * 1e6) / 1e6;
  return { spec: out };
}
const SAME_PLACE = 1;   // mm along the dimension
/** Add a point: { spec } or { error: a words key }. The new ref goes between the ends, so the line's direction and origin stand. */
export function addRef(spec, ref, at) {
  if (spec.refs.length >= MAX_REFS) return { error: 'annos.dimpt.max' };
  const F = dimFrame(spec, at), p = at(ref);
  if (!F || !p) return { error: 'annos.dimpt.gone' };
  const s = dot(sub(p, F.origin), F.u);
  if (F.s.some((v) => Math.abs(v - s) < SAME_PLACE)) return { error: 'annos.dimpt.same' };
  return rebuild(spec, [...spec.refs.slice(0, -1), ref, spec.refs[spec.refs.length - 1]], F, at);
}
/** Take out the point at `index` in the DRAWN order (as chainDims gives them): { spec } or { error }. */
export function removeRef(spec, index, at) {
  if (spec.refs.length <= 2) return { error: 'annos.dimpt.two' };
  const F = dimFrame(spec, at), i = F?.order[index];
  if (i === undefined) return { error: 'annos.dimpt.gone' };
  return rebuild(spec, spec.refs.filter((_, j) => j !== i), F, at);
}
/** Put the point at drawn `index` on another ref: { spec } or { error }. */
export function moveRef(spec, index, ref, at) {
  const F = dimFrame(spec, at), i = F?.order[index], p = at(ref);
  if (i === undefined || !p) return { error: 'annos.dimpt.gone' };
  const s = dot(sub(p, F.origin), F.u);
  if (F.s.some((v, j) => j !== i && Math.abs(v - s) < SAME_PLACE)) return { error: 'annos.dimpt.same' };
  return rebuild(spec, spec.refs.map((r, j) => (j === i ? ref : r)), F, at);
}
/** The wall as a line for an angle: its centre line (a → b), or null for a curved wall. */
const wallLine = (ctx, guid, storey) => { const w = ctx.walls.find((x) => x.guid === guid); return w && w.storey === storey && !w.bulge && len(sub(w.b, w.a)) > 0.001 ? w : null; };
/** The three things an angle needs: vertex and the two ray directions (unit), or null. */
export function angleBasis(spec, ctx, storey) {
  if (spec.mode === 'walls') {
    const w1 = wallLine(ctx, spec.walls[0], storey), w2 = wallLine(ctx, spec.walls[1], storey);
    if (!w1 || !w2) return null;
    const V = lineCross(w1.a, w1.b, w2.a, w2.b);
    if (!V) return null;
    const u1 = unit(sub(w1.b, w1.a)), u2 = unit(sub(w2.b, w2.a));
    return { V, u1: [u1[0] * spec.signs[0], u1[1] * spec.signs[0]], u2: [u2[0] * spec.signs[1], u2[1] * spec.signs[1]], free: false };
  }
  const V = asPoint(spec.refs[0], ctx, storey), A = asPoint(spec.refs[1], ctx, storey), B = asPoint(spec.refs[2], ctx, storey);
  if (!V || !A || !B) return null;
  const u1 = unit(sub(A, V)), u2 = unit(sub(B, V));
  return u1 && u2 ? { V, u1, u2, free: true } : null;
}
/** The angle as a sweep: { V, a0, a1 (radians, a1 = a0 + sweep), deg }, or null when the rays lie on one line. */
export function angleSweep(spec, ctx, storey) {
  const b = angleBasis(spec, ctx, storey);
  if (!b) return null;
  const a0 = Math.atan2(b.u1[1], b.u1[0]);
  let d = Math.atan2(b.u2[1], b.u2[0]) - a0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  const deg = Math.abs(d) / DEG;
  if (deg < 0.05 || deg > 179.95) return null;
  return { V: b.V, a0, a1: a0 + d, deg, u1: b.u1, u2: b.u2 };
}
const approxWidth = (s, mm) => String(s).length * mm * 0.58;
const textLines = (s) => String(s).split(/\r?\n/);

/**
 * The drawing of one annotation, in plan mm, with paper sizes kept apart so a screen, a sheet and a DXF size it alike.
 * o = { view, ratio (plan mm per paper mm), fmt (mm → text), units, key, guid, gap? } → null when it cannot be resolved.
 *   dims   entries for the plan's dimension drawing: { a, b, witnesses, off, text, key }
 *   prims  [{ t: 'poly', pts, w?, dash? } | { t: 'arc', c, r, a0, a1, w? } | { t: 'sym', at, off: [[dx, dy]…], rot?, fill?, closed?, w? }
 *          | { t: 'text', at, dx?, dy?, s, kind, rot?, align?, mid?, bold? }]  (sym / text offsets in paper mm)
 *   pick   segments [[x1, y1, x2, y2]] a click can land on
 */
export function annoGeometry(rec, ctx, o) {
  const g = annoShape(rec, ctx, o);
  return g && ownUnitDims(g, rec, ctx, o);
}
/** 0.13 MU.3: a dimension with no units of its own is written in those of the elements at its two ends (object-units.js endsUnits), a spot level in those of the element it is on. */
function ownUnitDims(g, rec, ctx, o) {
  const byGuid = ctx.ownUnits?.byGuid;
  if (rec.kind === 'spot') { const u = spotUnitsOf(rec, ctx, o.units); return u && u !== rec.units ? annoShape({ ...rec, units: u }, ctx, o) : g; }
  if (!byGuid?.size || rec.units || (rec.kind !== 'dim' && rec.kind !== 'chain')) return g;
  const ends = rec.kind === 'dim' ? [[rec.refs[0], rec.refs[1]]] : chainEnds(rec, ctx);
  const shaped = new Map();   // unit → the same record written in it
  const dims = g.dims.map((d, i) => {
    const u = ends[i] ? refUnits(ends[i][0], ends[i][1], ctx, byGuid) : '';
    if (!u || u === o.units) return d;
    if (!shaped.has(u)) shaped.set(u, annoShape({ ...rec, units: u }, ctx, o));
    return { ...shaped.get(u).dims[i], units: u };
  });
  return { ...g, dims };
}
/** The refs at the two ends of each dimension of a chain, in the order chainDims gives them. */
function chainEnds(rec, ctx) {
  const pts = rec.refs.map((r) => asPoint(r, ctx, rec.storey));
  return chainDims(pts, rec.axis, rec.offset, !!rec.overall, 0).map((d) => d.witnesses.map((p) => rec.refs[pts.indexOf(p)]));
}
function annoShape(rec, ctx, o) {
  // 0.13 MU.1: a dimension with units of its own writes them, with their mark; else the drawing's words as before
  const own = UNITS.includes(rec.units) && rec.units !== o.units ? rec.units : null;
  const alt = altOf(rec, ctx.dimAlt, o.units);   // 0.13 MU.2: the second unit, or ''
  const storey = rec.storey, ratio = o.ratio > 0 ? o.ratio : 50, fmt = withAlt(own ? (mm) => lenMark(mm, own) : o.fmt || ((mm) => fmtLen(mm, o.units)), alt);
  const altKey = alt ? { alt } : {};   // the dimension entry says it has one: DWG and DXF give it a dimension style that says so
  const key = o.key;
  // MW.246: o.turn = the view's turn (degrees). Marks and words that are level are kept level on the page, so they are laid out in page axes
  const T = o.turn || 0, level = T ? { rot: -T * DEG } : {};
  const pg = (p, dx, dy) => { const d = unturnPt([dx, dy], T); return [p[0] + d[0], p[1] + d[1]]; };
  const cap = (kind) => annoMm(kind) * ratio;   // a text's cap height in plan mm
  if (rec.kind === 'dim') {
    const A = asPoint(rec.refs[0], ctx, storey), B = asPoint(rec.refs[1], ctx, storey);
    if (!A || !B) return null;
    const base = alongPoints(rec, (r) => asPoint(r, ctx, storey));   // MW.1698
    const g = base ? chainDims([A, B], rec.axis, rec.offset, false, 0, base)[0] : dimLine(A, B, rec.axis);
    if (!g || g.value < 0.5) return null;
    return { dims: [{ ...g, off: rec.offset, text: fmt(g.value), key, ...altKey }], prims: [], pick: [], value: g.value };
  }
  if (rec.kind === 'chain') {
    const pts = rec.refs.map((r) => asPoint(r, ctx, storey));
    if (pts.some((p) => !p)) return null;
    const gap = (o.gap ?? 7) * ratio;
    const dims = chainDims(pts, rec.axis, rec.offset, !!rec.overall, gap, alongPoints(rec, (r) => asPoint(r, ctx, storey))).map((d) => ({ ...d, text: fmt(d.value), key, ...altKey }));
    return dims.length ? { dims, prims: [], pick: [], value: dims.reduce((s, d) => s + (d.overall ? 0 : d.value), 0) } : null;
  }
  if (rec.kind === 'angle') {
    const sw = angleSweep(rec, ctx, storey);
    if (!sw) return null;
    const r = rec.r, mid = (sw.a0 + sw.a1) / 2, ext = 2.5 * ratio, text = fmtDeg(sw.deg), dirm = [Math.cos(mid), Math.sin(mid)];
    const prims = [{ t: 'arc', c: sw.V, r, a0: Math.min(sw.a0, sw.a1), a1: Math.max(sw.a0, sw.a1), w: 0.13 }];
    const turnsLeft = sw.a1 >= sw.a0 ? 1 : -1;   // MW.1687: which way the arc runs from the first ray, for an arrow along it
    for (const [ri, u] of [sw.u1, sw.u2].entries()) {   // each ray: a short extension past the arc, and a tick across the arc's end
      prims.push({ t: 'poly', pts: [[sw.V[0] + u[0] * (r - 1.2 * ratio), sw.V[1] + u[1] * (r - 1.2 * ratio)], [sw.V[0] + u[0] * (r + ext), sw.V[1] + u[1] * (r + ext)]], w: 0.13 });
      // MW.1687: `tan` is the arc's direction at this end toward the other; the sheet's ends are read when it is drawn
      const at = [sw.V[0] + u[0] * r, sw.V[1] + u[1] * r], way = (ri ? -1 : 1) * turnsLeft, ang = Math.atan2(u[1], u[0]);
      prims.push({ t: 'sym', at, off: [[-1, -1], [1, 1]], rot: ang, w: 0.13, tan: [-Math.sin(ang) * way, Math.cos(ang) * way] });
    }
    const gapT = 1.6 * ratio, tp = [sw.V[0] + dirm[0] * (r + gapT), sw.V[1] + dirm[1] * (r + gapT)];
    const across = turnPt(dirm, T)[0], al = across > 0.35 ? 'left' : across < -0.35 ? 'right' : 'center';
    prims.push({ t: 'text', at: tp, s: text, kind: 'dimension', align: al, mid: true, ...level });
    const pick = [], N = 24;
    for (let i = 0; i < N; i++) { const q0 = sw.a0 + (sw.a1 - sw.a0) * i / N, q1 = sw.a0 + (sw.a1 - sw.a0) * (i + 1) / N; pick.push([sw.V[0] + Math.cos(q0) * r, sw.V[1] + Math.sin(q0) * r, sw.V[0] + Math.cos(q1) * r, sw.V[1] + Math.sin(q1) * r]); }
    const tw = approxWidth(text, cap('dimension') * 1.4), th = cap('dimension') * 1.2;
    const x0 = al === 'left' ? 0 : al === 'right' ? -tw : -tw / 2;
    for (const y of [0, -th / 2, th / 2]) pick.push([...pg(tp, x0, y), ...pg(tp, x0 + tw, y)]);
    return { dims: [], prims, pick, value: sw.deg, text, handle: [sw.V[0] + Math.cos(mid) * r, sw.V[1] + Math.sin(mid) * r], V: sw.V, mid };
  }
  if (rec.kind === 'spot') {
    const P = asPoint(rec.ref, ctx, storey);
    if (!P) return null;
    const v = spotValue(rec, ctx, storey), side = rec.side === -1 ? -1 : 1;
    const text = (rec.prefix ? rec.prefix + ' ' : '') + spotWords(v, o.units, own, alt) + (rec.suffix ? ' ' + rec.suffix : '');
    const prims = [
      { t: 'sym', at: P, off: [[-2, 0], [2, 0]], w: 0.13, ...level }, { t: 'sym', at: P, off: [[0, -2], [0, 2]], w: 0.13, ...level },
      { t: 'sym', at: P, off: [[0, 0], [-1.5, 2.6], [1.5, 2.6]], closed: true, fill: true, w: 0.13, ...level },
    ];
    const tw = approxWidth(text, annoMm('dimension') * 1.45);   // paper mm: the leg under the text
    prims.push({ t: 'sym', at: P, off: [[0, 2.6], [side * 2.2, 2.6], [side * (2.2 + tw), 2.6]], w: 0.13, ...level });
    prims.push({ t: 'text', at: P, dx: side * 2.4, dy: 3.1, s: text, kind: 'dimension', align: side > 0 ? 'left' : 'right', ...level });
    const pw = (tw + 2.4) * ratio, ph = 6 * ratio;
    const x0 = side > 0 ? -2 * ratio : -pw, x1 = side > 0 ? pw : 2 * ratio;
    const row = (ax, ay, bx, by) => [...pg(P, ax, ay), ...pg(P, bx, by)];
    return { dims: [], prims, pick: [row(-2 * ratio, 0, 2 * ratio, 0), row(0, -2 * ratio, 0, 2 * ratio), row(x0, 2.6 * ratio, x1, 2.6 * ratio), row(x0, 4 * ratio, x1, 4 * ratio)], value: v, text, P, ph };
  }
  if (rec.kind === 'symbol') {   // MW.748: a family drawn in paper mm, upright on the page, then turned by its own angle
    const base = ctx.symbolGeom?.(rec.family, rec.text);
    if (!base) return null;
    const geom = turnGeometry(base, (rec.rot || 0) - T), [bx0, by0, bx1, by1] = geometryBounds(geom);
    const at = (x, y) => [rec.p[0] + x * ratio, rec.p[1] + y * ratio];
    const box = [at(bx0, by0), at(bx1, by0), at(bx1, by1), at(bx0, by1)];
    const pick = box.map((q, i) => [...q, ...box[(i + 1) % 4]]);
    pick.push([...at(bx0, (by0 + by1) / 2), ...at(bx1, (by0 + by1) / 2)], [...at((bx0 + bx1) / 2, by0), ...at((bx0 + bx1) / 2, by1)]);
    for (const it of geom) for (let i = 0; it.kind !== 'text' && i + 1 < it.pts.length; i++) pick.push([...at(...it.pts[i]), ...at(...it.pts[i + 1])]);
    const signature = geom.reduce((s, it) => s + (it.kind === 'text' ? it.at[0] + it.at[1] + it.h + it.text.length : it.pts.reduce((v, p, i) => v + (i + 1) * (p[0] + 2 * p[1]), 0)), rec.p[0] + 3 * rec.p[1]);
    return { dims: [], prims: [{ t: 'paper', at: rec.p, geom }], pick, value: Math.round(signature * 100) / 100, box };
  }
  if (rec.kind === 'mark') return markGeometry({ ...rec, storey }, ctx, { ratio, turn: T, units: o.units });   // MW.85
  if (rec.kind === 'text') {
    const size = rec.size > 0 ? rec.size : 1, lines = textLines(noteText(rec, ctx, storey, o.units)), capMm = cap('text') * size, lineH = capMm * 1.45, rot = textRot(rec.rot || 0, T) * DEG;
    const ca = Math.cos(rot), sa = Math.sin(rot);
    const to = (x, y) => [rec.p[0] + x * ca - y * sa, rec.p[1] + x * sa + y * ca];
    const tw = Math.max(...lines.map((l) => approxWidth(l, capMm * 1.4))), th = capMm + (lines.length - 1) * lineH;
    const prims = lines.map((s, i) => ({ t: 'text', at: to(0, -i * lineH), s, kind: 'text', rot, align: 'left', ...(size !== 1 ? { k: size } : {}) }));
    const box = [to(-0.4 * capMm, -(lines.length - 1) * lineH - 0.4 * capMm), to(tw + 0.4 * capMm, -(lines.length - 1) * lineH - 0.4 * capMm), to(tw + 0.4 * capMm, capMm + 0.4 * capMm), to(-0.4 * capMm, capMm + 0.4 * capMm)];
    const pick = [[...to(0, 0), ...to(tw, 0)], [...to(0, th / 2 - (lines.length - 1) * lineH), ...to(tw, th / 2 - (lines.length - 1) * lineH)], [...to(0, th), ...to(tw, th)], [...to(0, -(lines.length - 1) * lineH), ...to(tw, -(lines.length - 1) * lineH)]];
    let tip = null, from = null;
    if (rec.ref) {
      tip = asPoint(rec.ref, ctx, storey);
      if (tip) {   // the leader leaves the text box where it is nearest the point it points at: middle of a side
        const sides = [to(-0.4 * capMm, th / 2 - (lines.length - 1) * lineH / 2 - th / 2 + (lines.length - 1) * lineH / 2), to(tw + 0.4 * capMm, th / 2 - (lines.length - 1) * lineH / 2 - th / 2 + (lines.length - 1) * lineH / 2), to(tw / 2, capMm + 0.4 * capMm), to(tw / 2, -(lines.length - 1) * lineH - 0.4 * capMm)];
        // the vertical middle of the whole block, not of its first line
        const midY = (capMm - (lines.length - 1) * lineH) / 2;
        sides[0] = to(-0.4 * capMm, midY); sides[1] = to(tw + 0.4 * capMm, midY);
        from = sides.reduce((best, q) => (len(sub(q, tip)) < len(sub(best, tip)) ? q : best), sides[0]);
        const d = unit(sub(tip, from));
        if (d) {
          prims.push({ t: 'poly', pts: [from, tip], w: 0.18 });
          prims.push({ t: 'sym', at: tip, off: [[0, 0], [-2.6, 0.9], [-2.6, -0.9]], rot: Math.atan2(d[1], d[0]), closed: true, fill: true, w: 0.13 });
          pick.push([from[0], from[1], tip[0], tip[1]]);
        }
      }
    }
    if (TAG_SHAPES.includes(rec.frame)) {   // MW.638: a frame round the text, drawn as lines so the sheet, the PDF and the DXF all carry it
      const cx = (box[0][0] + box[2][0]) / 2, cy = (box[0][1] + box[2][1]) / 2, w2 = Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1]) / 2 + capMm * 0.3, h2 = Math.hypot(box[3][0] - box[0][0], box[3][1] - box[0][1]) / 2 + capMm * 0.3;
      const fp = framePoints(rec.frame, 0, 0, w2, h2);
      if (fp) prims.push({ t: 'poly', pts: fp.map((q) => [cx + q[0] * ca - q[1] * sa, cy + q[0] * sa + q[1] * ca]), w: 0.18 });
    }
    return { dims: [], prims, pick, value: 0, text: noteText(rec, ctx, storey, o.units), box, tip, from, capMm };
  }
  return null;
}

/** The same primitives as lines in PLAN mm for the IFC (an annotation's curves): the paper-sized marks at `ratio`. */
export function annoCurves(g, ratio = 50) {
  const out = [];
  for (const d of g.dims || []) {
    const L = len(sub(d.b, d.a)); if (L < 0.5) continue;
    const u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], n = [-u[1], u[0]], off = d.off || 0;
    const A = [d.a[0] + n[0] * off, d.a[1] + n[1] * off], B = [d.b[0] + n[0] * off, d.b[1] + n[1] * off];
    out.push([A, B]);
    if (d.witnesses) { out.push([d.witnesses[0], A]); out.push([d.witnesses[1], B]); }
  }
  const P = (p) => p;
  for (const it of annoItems((g.prims || []).filter((p) => p.t !== 'paper'), P, 1)) if (it.t === 'line' && it.pts.length > 1) out.push(it.pts);
  // MW.748: a symbol's (or tag head's) paper drawing in the file, sized for the curves' scale
  for (const it of annoItems((g.prims || []).filter((p) => p.t === 'paper'), P, 1, { paper: ratio })) if (it.t === 'line' && it.pts.length > 1) out.push(it.pts);
  return out.filter((l) => l.every(finite));
}

// ---------------------------------------------------------------------------------------------------------------- writing
function cleanRef(r) {
  const o = { k: r.k };
  if (r.k === 'p') o.p = r.p.map((v) => Math.round(v * 1000) / 1000);
  if (r.k === 'w') Object.assign(o, { wall: r.wall, reference: r.reference, station: Math.round(r.station * 1e6) / 1e6 });
  if (r.k === 'o') Object.assign(o, { open: r.open, edge: r.edge, reference: r.reference });
  if (r.k === 'c') Object.assign(o, { col: r.col, at: r.at });
  if (r.k === 'm') o.el = String(r.el);   // MW.607: a duct, pipe, terminal, fixture or equipment piece
  if (r.k === 's') Object.assign(o, { el: String(r.el), step: r.step });   // MW.601: a stair step
  if (r.k === 'g') Object.assign(o, { grid: r.grid, s: Math.round(r.s * 1e6) / 1e6 });
  if (r.k === 'x') o.grids = [...r.grids];
  if (finite(r.c)) o.c = r.c.map((v) => Math.round(v * 100) / 100);
  return o;
}
export function cleanSpec(input) {
  const s = { version: 1, kind: input.kind, view: input.view };
  const refs = (list) => list.map(cleanRef);
  if (input.kind === 'dim') Object.assign(s, { refs: refs(input.refs), axis: input.axis || 'aligned', offset: Number(input.offset) || 0 });
  if (input.kind === 'chain') Object.assign(s, { refs: refs(input.refs), axis: input.axis || 'aligned', offset: Number(input.offset) || 0, overall: !!input.overall });
  if ((s.kind === 'dim' || s.kind === 'chain') && s.axis === 'aligned' && Array.isArray(input.along)) s.along = refs(input.along);   // MW.1698
  if (input.kind === 'angle') { Object.assign(s, { mode: input.mode, r: Number(input.r) }); if (input.mode === 'walls') Object.assign(s, { walls: [...input.walls], signs: input.signs.map((v) => (v < 0 ? -1 : 1)) }); else s.refs = refs(input.refs); }
  if (input.kind === 'spot') Object.assign(s, { ref: cleanRef(input.ref), z: Number(input.z) || 0, rel: !!input.rel, prefix: String(input.prefix || ''), suffix: String(input.suffix || ''), side: input.side === -1 ? -1 : 1 });
  if (input.kind === 'text') { Object.assign(s, { p: input.p.map((v) => Math.round(v * 100) / 100), text: String(input.text), rot: Number(input.rot) || 0 }); if (input.ref) s.ref = cleanRef(input.ref); if (TAG_SHAPES.includes(input.frame)) s.frame = input.frame; }
  if (input.kind === 'symbol') Object.assign(s, { p: input.p.map((v) => Math.round(v * 100) / 100), rot: (((Number(input.rot) || 0) % 360) + 360) % 360, family: String(input.family) });
  if (input.kind === 'symbol') { const words = String(input.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, SYMBOL_TEXT_MAX); if (words) s.text = words; }
  if (input.kind === 'mark') {   // MW.85: a mark keeps its place in the element's own axes
    Object.assign(s, { of: input.of, ref: cleanRef(input.ref), src: markSrcOf(input.src), shape: MARK_SHAPES.includes(input.shape) ? input.shape : 'circle', offset: (input.offset || [0, 0]).map((v) => Math.round(Number(v) * 100) / 100), leader: !!input.leader });
    if (input.text) s.text = String(input.text).slice(0, 80);
    if (input.of === 'step') Object.assign(s, { going: !!input.going, rise: !!input.rise, at: (input.at || []).map((v) => Math.round(Number(v) * 100) / 100) });
  }
  if (input.kind === 'text' && Number(input.size) > 0 && Math.abs(Number(input.size) - 1) > 1e-6) s.size = Math.min(20, Math.max(0.1, Math.round(Number(input.size) * 1e4) / 1e4));   // MW.612: this note's text height, times the style's
  if (['dim', 'chain', 'spot'].includes(input.kind) && UNITS.includes(input.units)) s.units = input.units;   // 0.13 MU.1: this dimension's own units
  if (['dim', 'chain', 'spot'].includes(input.kind) && cleanAlt(input.alt)) s.alt = input.alt;   // 0.13 MU.2: its own second unit, or none
  if (!validSpec(s)) throw new Error(tr('annos.err.invalid'));
  return s;
}
const nameOf = (s) => (s.kind === 'symbol' ? 'Annotation symbol' : s.kind === 'mark' ? 'Mark' : s.kind === 'text' ? s.text.split(/\r?\n/)[0].slice(0, 60) : s.kind === 'spot' ? 'Spot level' : s.kind === 'angle' ? 'Angular dimension' : s.kind === 'chain' ? 'Chained dimension' : 'Dimension');   // i18n-ignore: the annotation's name written into the IFC

/** After every change: each annotation's remembered points follow, a gone element's point turns free, the IFC curves follow. */
export function syncPlanAnnos(w) {
  const list = readPlanAnnos(w).filter((a) => !a.issue);
  if (!list.length) return;
  const ctxFor = new Map();
  const ctxOf = (st) => { if (!ctxFor.has(st)) ctxFor.set(st, planContext(w, st)); return ctxFor.get(st); };
  for (const a of list) {
    if (a.storey === null) continue;
    const ctx = ctxOf(a.storey);
    const spec = JSON.parse(JSON.stringify({ ...a, id: undefined, guid: undefined, storey: undefined, geometry: undefined, privateTo: undefined }));
    let changed = false;
    const fix = (R) => {
      if (!R) return R;
      const r = refPoint(R, ctx, a.storey);
      if (!r) return R;
      if (!r.live) { changed = true; return { k: 'p', p: r.p.map((v) => Math.round(v * 100) / 100) }; }   // the element is gone: the point stays, free
      if (R.k !== 'p' && (!finite(R.c) || len(sub(R.c, r.p)) > 0.4)) { changed = true; return { ...R, c: r.p.map((v) => Math.round(v * 100) / 100) }; }
      return R;
    };
    if (spec.refs) spec.refs = spec.refs.map(fix);
    if (spec.along) spec.along = spec.along.map(fix);
    if (spec.ref && spec.kind !== 'mark') spec.ref = fix(spec.ref);   // a mark of a gone element draws nothing; it never turns into a free point
    const g = annoGeometry({ ...spec, storey: a.storey }, ctx, { ratio: 50, units: 'mm', fmt: (mm) => String(Math.round(mm * 10) / 10) });
    if (g && spec.of === 'step' && !g.frame.gone && len(sub(spec.at, g.C)) > 0.5) { spec.at = g.C.map((v) => Math.round(v * 100) / 100); changed = true; }   // MW.601: where "?" stands if the step goes
    const signature = JSON.stringify(g ? [g.dims.map((d) => [d.a, d.b, d.witnesses, d.off]), g.prims.length, g.value, g.text || ''] : ['missing']);
    if (changed) w.upsertPset(a.id, ANNO_PSET, [['Spec', 'IFCTEXT', JSON.stringify(cleanSpecKeep(spec))]]);
    if (signature === a.geometry && !changed) continue;
    if (g) {
      const curves = annoCurves(g).slice(0, 400);
      if (curves.length) w.setShape(a.id, [w.rep('foot', 'FootPrint', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', curves.map((p) => w.H(w.polyline2(p))))])]);
    } else { const line = w.touch(a.id), old = line.Representation?.value; line.Representation = null; w.write(line); if (old) w.dropTree(old); }
    w.upsertPset(a.id, ANNO_PSET, [['Geometry', 'IFCTEXT', signature], ['Status', 'IFCLABEL', g ? 'ok' : 'missing']]);
  }
}
const cleanSpecKeep = (s) => { const o = { ...s }; delete o.id; delete o.guid; delete o.storey; delete o.geometry; delete o.privateTo; return o; };

// A redone annotation keeps its GlobalId: the ids a run hands out are handed out again, in order (as wall-dimensions.js does)
const operation = (fn) => { const seq = []; return (ed) => { const w0 = new ModelWriter(ed.W, ed.api, ed.mid); let n = 0; const made = []; const fresh = w0.guid.bind(w0); w0.guid = () => { if (n < seq.length) { made.push(seq[n]); return seq[n++]; } const g = fresh(); seq.push(g); made.push(g); n++; return g; }; return w0.run((w) => { const r = fn(w); runCommitHooks(w, made); syncPlanAnnos(w); return r; }); }; };
function saveInto(w, input) {
  const spec = cleanSpec(input);
  const st = w.byGuid(input.level);
  if (!st) throw new Error(tr('annos.err.level'));
  const existing = readPlanAnnos(w).filter((d) => d.guid === input.guid);
  if (input.guid && (existing.length !== 1 || existing[0].storey !== st)) throw new Error(tr('annos.err.gone'));
  let id = existing[0]?.id || null, guid = input.guid || null;
  if (!id) {
    guid ||= val(w.guid());
    const sl = w.api.GetLine(w.mid, st, false);
    // i18n-ignore: the annotation's name as written into the IFC
    id = w.make('IFCANNOTATION', guid, w.ownerHistory(), w.L(nameOf(spec)), null, w.L(ANNO_TYPE), w.H(w.placeAt(sl.ObjectPlacement.value, 0, 0, 0, 0)), null, ...(/^IFC4X3/i.test(w.schema || '') ? ['USERDEFINED'] : []));
    w.noteGuid(guid, id); w.contain(id, st);
  } else if (spec.kind === 'text') { const line = w.touch(id); line.Name = w.L(nameOf(spec)); w.write(line); }
  w.upsertPset(id, ANNO_PSET, [['Spec', 'IFCTEXT', JSON.stringify(spec)], ['Text', 'IFCTEXT', spec.kind === 'text' ? spec.text : null]]);
  // MW.1639: the private mark travels with copies; an edit that does not name it keeps the one the note has
  if (spec.kind === 'text' && input.privateTo !== undefined && (partyId(input.privateTo) || existing[0]?.privateTo)) w.upsertPset(id, ANNO_PSET, [['PrivateTo', 'IFCLABEL', partyId(input.privateTo)]]);
  return { id, ids: [id], guid, made: new Map([[guid, id]]) };
}
export const savePlanAnno = (input) => operation((w) => saveInto(w, input));
/** The same inside another op (view-copies.js copies a view's annotations onto its copy). */
export const savePlanAnnoIn = (w, input) => saveInto(w, input);
/** Many in ONE undo step. */
export const savePlanAnnos = (inputs) => operation((w) => {
  const made = new Map(), idl = [];
  for (const input of inputs) { const r = saveInto(w, input); idl.push(r.id); for (const [g, i] of r.made) made.set(g, i); }
  return { id: idl[idl.length - 1] ?? null, ids: idl, made };
});
export const removePlanAnnos = (guids) => operation((w) => {
  const list = readPlanAnnos(w).filter((d) => guids.includes(d.guid));
  if (list.length) w.dropProduct(list.map((d) => d.id));
  return { id: null, ids: [] };
});
export { BULGE_MAX, annoItems };

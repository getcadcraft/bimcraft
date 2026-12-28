/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting.js — drafting lines and hatch regions drawn in one view (0.6 DC.117 (d), session `bim-views_PART_2`): a floor
 * plan, a ceiling plan or a callout. No DOM: bin/test-bimcraft.mjs --views2 --only d runs it in Node. Plan millimetres of the
 * view's level (the level's own X / Y).
 *
 * Kept in the IFC as what it is — an IfcAnnotation (ObjectType "Drafting") contained in the view's level:
 *   lines   Representation 'FootPrint' context, 'Annotation' / 'GeometricCurveSet': an IfcGeometricCurveSet of one 2D IfcPolyline
 *           (a closed one ends on its first point)
 *   hatch   'Annotation' / 'Annotation2D': an IfcAnnotationFillArea (outer IfcPolyline, inner ones for holes) with an IfcStyledItem
 *           naming an IfcFillAreaStyle — IfcFillAreaStyleHatching per line family of the pattern (one per angle; dots, zigzags
 *           and short strokes are BimCraft's drawing of it), or an IfcColourRgb for Solid. Styles are shared by name
 *           ("CadCraft drafting: <pattern> x<scale>").
 *   spline  (MW.660) an IfcGeometricCurveSet of one IfcBSplineCurveWithKnots (IFC2X3 has no such curve: an IfcPolyline of the chords);
 *           the placed points, mode and open / closed are in CadCraft_Drafting Spline (JSON), so it opens editable in either schema.
 *           A piece cut from a spline (MW.717) cannot be made again from placed points: mode 'exact' keeps {v:2, degree, ctrl, knots}
 *   CadCraft_Drafting   View ('plan:<level GlobalId>' | 'rcp:<level GlobalId>' | 'callout:<id>'), Kind ('lines' | 'hatch'),
 *           Pattern (a key of PATTERNS, hatch only), PatternScale (1 = the pattern's own spacing)
 * Other programs see the curves and the fill area (and its hatching); BimCraft shows each only in its own view (never in 3D,
 * never in another view), on screen, on sheets and in the PDF.
 *
 *   PATTERNS  [{ key, solid?, families: [{ angle (degrees), gap (mm at scale 1), group?: [offsets] }] }]   six, no import
 *   readDrafting(w) → [{ id, guid, storey, view, kind, pattern, scale, pts: [[x, y]…], closed, holes: [[[x, y]…]] }]
 *   addDrafting({ level, view, kind: 'lines' | 'hatch', pts, closed, holes, pattern, scale }) → op (one undo step; { guid })
 *   changeDrafting(guids, { pattern, scale }) → op   moveDrafting(guids, dx, dy) → op   removeDrafting(guids) → op
 *   removeDraftingInViews(w, views: Set) — for views-model.js deleteCallout (inside its op)
 *   hatchSegments(outer, holes, pattern, scale) → [x1, y1, x2, y2, …]   the pattern's strokes clipped to the region (even-odd),
 *       anchored at the plan's origin so neighbouring regions line up
 *   clipSegment(rings, a, b) → [[a', b']…]   the pieces of a–b inside the rings (even-odd)
 *   draftingItem(d, key) → the plan scene's item (model-planview.js scene.drafting): { key, guid, kind, lines: [[[x, y]…]],
 *       closed, rings (hatch: outer + holes), solid, segs }
 *   MW.236: kind 'mask' = a masking region: an outline filled with the paper colour (IfcAnnotationFillArea with a white fill style),
 *       with or without its edge (CadCraft_Drafting Edge). Items draw in order; Order (written only once something has been sent to
 *       the back or brought to the front) comes first, else the order they were made. orderDrafting(guids, 'front' | 'back') → op.
 *       A view key may be 'drafting:drafting-<n>' (drafting-views.js), where 1 mm is long enough.
 *   outsideMasks(items, i) → item i with what later masking regions cover cut out of its lines and strokes (DWG / DXF)
 *   MW.657: kind 'insul' = soft insulation along a path, kind 'repeat' = a detail piece repeated along a path (drafting-path.js).
 *       Both keep the PATH (Path: JSON { pts, closed } in CadCraft_Drafting) and what to draw along it (Width, Ratio | Piece,
 *       Spacing, Fit, Angle, Mirror); the drawn curves are made again from them on every change. changeDrafting also takes
 *       { width, ratio, spacing, fit, length, end: [x, y], style }. LineStyle (any kind, written only when set) is the name of the
 *       line style an item belongs to: the layer's name for items exploded from a drawing (drafting-explode.js).
 *   addDrafting({ kind: 'spline', ctl: [[x, y]…], mode: 'control' | 'through', closed }); changeDrafting also takes { ctl, closed };
 *   splineToPolyline(guids, spacing) → op (one undo step: each spline becomes a polyline of pieces no longer than spacing)
 *   cutDrafting(guid, pieces) → op (MW.717, Trim and Break): the item takes pieces[0], each other piece is a new item like it (view,
 *       level, style, order, property sets). A piece is { curve } (a spline, kept 'exact') or { pts } (a polyline). One undo step.
 *   Errors: model.err.dr.pieces (spacing under 1 mm, or over MAX_PIECES pieces)
 *   Errors: model.err.dr.short (under 2 points / 10 mm), model.err.dr.area (a hatch under 3 corners or no area),
 *       model.err.dr.pattern, model.err.dr.view, model.err.gone
 */
import { op } from './model-ops.js';
import { pinGuard } from './pin-core.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { ringArea as area2 } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { insulationLoops, pathLength, setLength, MIN_WIDTH, MIN_RATIO, MAX_RATIO } from './drafting-path.js';   // MW.657
import { readPatterns, isPatKey, nameOfKey, patSegments } from './hatch-patterns.js';   // MW.658: the project's own .pat patterns
import { placeOf, cleanOrigin, cleanAngle, inFrame, placedFamilies } from './drafting-pattern.js';   // MW.706: start point and angle
import { splineCurve, sampleCurve, curvePieces, SPLINE_MODES, MAX_SPLINE_POINTS, MAX_EXACT_CTRL } from './drafting-spline.js';   // MW.660

export const DRAFT_PSET = 'CadCraft_Drafting';
const OBJECT_TYPE = 'Drafting';
/** The six patterns: line families (angle in degrees, gap between lines in mm at scale 1; `group` = more lines at these
 *  offsets after each one), plus what BimCraft adds when it draws them (dots for concrete, zigzags for insulation). */
export const PATTERNS = [
  { key: 'solid', solid: true, families: [] },
  { key: 'diagonal', families: [{ angle: 45, gap: 150 }] },
  { key: 'cross', families: [{ angle: 45, gap: 150 }, { angle: 135, gap: 150 }] },
  { key: 'concrete', families: [{ angle: 45, gap: 600 }], dots: 120 },
  { key: 'insulation', families: [], zigzag: 200 },
  { key: 'earth', families: [{ angle: 45, gap: 450, group: [40, 80] }] },
];
export const PATTERN_KEYS = PATTERNS.map((p) => p.key);
const MAX_STROKES = 30000;   // a pattern far too fine for its region gets coarser rather than freezing the page
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const VIEW_RE = /^(plan|rcp):[0-9A-Za-z_$]{22}$|^callout:callout-\d+$|^drafting:drafting-\d+$|^elevation:(north|east|south|west)$|^section:[0-9A-Za-z_$]{22}$/;
/** MW.689: an elevation's or a section's own view: its points are the view's plane (x along the view, y above its base), not the plan. */
export const isUpright = (v) => /^(elevation|section):/.test(String(v || ''));
/** MW.689: where an upright view's item stands: in the view's plane (`frame` { o, right }, plan mm), so another program sees it upright. */
function uprightPlace(w, relTo, frame) {
  const [rx, ry] = frame.right, k = -(frame.o[0] * rx + frame.o[1] * ry), at = [frame.o[0] + rx * k, frame.o[1] + ry * k];
  const loc = w.point3(round(w.u(at[0])), round(w.u(at[1])), 0);
  const axis = w.make('IFCAXIS2PLACEMENT3D', w.H(loc), w.H(w.dir(round(ry, 12), round(-rx, 12), 0)), w.H(w.dir(round(rx, 12), round(ry, 12), 0)));   // Z toward the viewer, X along the view, Y up
  return w.make('IFCLOCALPLACEMENT', w.H(relTo), w.H(axis));
}
export const isViewKey = (v) => VIEW_RE.test(String(v || ''));
const kindOf = (k) => (k === 'hatch' || k === 'mask' || k === 'arc' || k === 'circle' || k === 'piece' || k === 'insul' || k === 'repeat' || k === 'spline' ? k : 'lines');
const onPath = (k) => k === 'insul' || k === 'repeat';
export const cleanStyle = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80);
const widthOf = (x) => { const v = Number(x); return Number.isFinite(v) && v >= MIN_WIDTH ? Math.min(2000, v) : 100; };
const ratioOf = (x) => { const v = Number(x); return Number.isFinite(v) && v > 0 ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, v)) : 0.4; };
const spacingOf = (x) => { const v = Number(x); return Number.isFinite(v) && v >= 1 ? Math.min(1e6, v) : 225; };
const pathProp = (d) => ['Path', 'IFCTEXT', JSON.stringify({ pts: d.path.map((q) => [round(q[0], 3), round(q[1], 3)]), closed: d.pathClosed })];
/** MW.660: the chords of a spline from its placed points (d.pts); false when they make no curve. */
function drawSpline(d) {
  const c = splineCurve({ mode: d.mode, pts: d.ctl, closed: d.closed, deg: d.deg, knots: d.knots });
  if (!c) return false;
  d.curve = c;
  d.pts = sampleCurve(c, 0.1).pts;
  if (d.closed) d.pts.pop();
  return true;
}
const splineRow = (d) => ['Spline', 'IFCTEXT', JSON.stringify(d.mode === 'exact'
  ? { v: 2, mode: 'exact', closed: false, degree: d.deg, ctrl: d.ctl.map((q) => [round(q[0], 6), round(q[1], 6)]), knots: d.knots.map((k) => round(k, 12)) }
  : { v: 1, mode: d.mode, closed: d.closed, pts: d.ctl.map((q) => [round(q[0], 3), round(q[1], 3)]) })];
const tooMany = (d) => d.ctl.length > (d.mode === 'exact' ? MAX_EXACT_CTRL : MAX_SPLINE_POINTS);
/** MW.660 / MW.717: what a spline is kept as. An exact curve keeps every control point (two on one place are part of its shape). */
const splineSpec = (mode, ctl, closed, deg, knots) => { if (mode === 'exact') return { mode, ctl: (ctl || []).map((q) => [+q[0], +q[1]]), closed: false, deg, knots: (knots || []).slice() }; const P = clean(ctl); if (closed && P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.5) P.pop(); return { mode: SPLINE_MODES.includes(mode) ? mode : 'control', ctl: P, closed: !!closed && P.length >= 3 }; };
const drawPath = (d) => { d.pts = d.kind === 'insul' ? insulationLoops(d.path, d.pathClosed, d) : d.pathClosed ? [...d.path, d.path[0]] : d.path; };
/** MW.562 lane 2: drafting-pieces.js puts its shape maker here (the curves a placed piece is written as, for other programs). */
export const pieceHook = { shape: null };

// ------------------------------------------------------------------------------------------------------ MW.562 arcs, circles
/** An arc is kept as an IfcTrimmedCurve on an IfcCircle (counter-clockwise from its start to its end point), a circle as the
 *  IfcCircle, in the same IfcGeometricCurveSet the lines use. `pts` of such an item are the curve cut into short chords (about
 *  0.1 mm off the true curve at most) so the screen, the sheet and the PDF draw it as they draw a line; DXF gets a true ARC / CIRCLE.
 *  Angles are degrees, counter-clockwise from the plan's +X; an arc runs from a0 to a1 (a1 > a0, at most 360). */
const D2R = Math.PI / 180;
export function arcPoints(c, r, a0, a1) {
  const sweep = Math.max(0, a1 - a0) * D2R;
  const step = Math.min(Math.PI / 12, 2 * Math.acos(Math.max(0, 1 - 0.1 / Math.max(r, 0.2))) || Math.PI / 12);
  const n = Math.max(2, Math.ceil(sweep / Math.max(step, 0.005)));
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 * D2R + sweep * i / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return out;
}
/** The arc through three points (start, a point on it, end) → { c, r, a0, a1 } (counter-clockwise start→end, the middle point on it) or null for points in a line. */
export function arcThrough(p, q, s) {
  const d = 2 * (p[0] * (q[1] - s[1]) + q[0] * (s[1] - p[1]) + s[0] * (p[1] - q[1]));
  if (Math.abs(d) < 1e-9) return null;
  const f = (pt) => pt[0] * pt[0] + pt[1] * pt[1];
  const c = [(f(p) * (q[1] - s[1]) + f(q) * (s[1] - p[1]) + f(s) * (p[1] - q[1])) / d, (f(p) * (s[0] - q[0]) + f(q) * (p[0] - s[0]) + f(s) * (q[0] - p[0])) / d];
  const r = Math.hypot(p[0] - c[0], p[1] - c[1]);
  const ang = (pt) => Math.atan2(pt[1] - c[1], pt[0] - c[0]) / D2R;
  const ap = ang(p), am = ang(q), as = ang(s);
  const ccw = (a, from) => { let v = (a - from) % 360; if (v < 0) v += 360; return v; };   // degrees counter-clockwise from `from`
  // counter-clockwise from p the middle point comes before the end: the arc is p→s; else it runs clockwise, i.e. s→p counter-clockwise
  if (ccw(am, ap) < ccw(as, ap)) return { c, r, a0: ap, a1: ap + (ccw(as, ap) || 360) };
  return { c, r, a0: as, a1: as + (ccw(ap, as) || 360) };
}
/** An arc by its start, its end and a radius; `side` (a point) says which of the two centres, so the arc bulges to that side's far side:
 *  the arc is the one that passes on the same side of the chord as `side`. → { c, r, a0, a1 } | null (the radius is under half the chord). */
export function arcFromRadius(p, s, r, side) {
  const dx = s[0] - p[0], dy = s[1] - p[1], L = Math.hypot(dx, dy), h2 = r * r - L * L / 4;
  if (!(L > 0) || !(r > 0) || h2 < -1e-9) return null;
  const h = Math.sqrt(Math.max(0, h2)), m = [(p[0] + s[0]) / 2, (p[1] + s[1]) / 2], nx = -dy / L, ny = dx / L;
  const pos = (side[0] - m[0]) * nx + (side[1] - m[1]) * ny >= 0;   // which side of the chord the pointer is on
  // the minor arc bulges to the pointer's side: its centre lies on the other side
  const c = pos ? [m[0] - nx * h, m[1] - ny * h] : [m[0] + nx * h, m[1] + ny * h];
  const mid = [m[0] + (pos ? nx : -nx) * (r - h), m[1] + (pos ? ny : -ny) * (r - h)];
  return arcThrough(p, mid, s);
}
// ------------------------------------------------------------------------------------------------------ MW.562 (0.15): an arc as an edge of a hatch or masking region
/** A region's corners with a bulge on each edge (the DXF way: edge i runs from corner i to corner i + 1, the last one closes the ring; 0 is a straight edge,
 *  tan(a quarter of the sweep), positive counter-clockwise). `pts` of the item are the ring with every arc cut into chords (0.1 mm off the true arc at most), so
 *  fill, hatching, masking and the PDF work on a plain polygon as they always did; the corners and bulges are kept beside it so the edge stays a true arc
 *  for editing and in DWG / DXF. An older reader (or a change that does not know them) sees the polygon, which is the same shape. */
export const MAX_BULGE = 10;   // a sweep of about 340 degrees
/** The bulge of the arc that starts at p, passes through q and ends at s → a number, or null when the three points are in a line. */
export function bulgeThrough(p, q, s) {
  const a = arcThrough(p, q, s);
  if (!a) return null;
  const turn = (q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]);   // > 0: p, q, s turn left, so the arc runs counter-clockwise
  const ap = Math.atan2(p[1] - a.c[1], p[0] - a.c[0]), as = Math.atan2(s[1] - a.c[1], s[0] - a.c[0]);
  const sweep = ((((turn > 0 ? as - ap : ap - as) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  if (!(sweep > 1e-6)) return null;
  const b = Math.tan(sweep / 4);
  return turn > 0 ? b : -b;
}
/** What read data may hold: a list as long as the corners, finite numbers within ±MAX_BULGE; null when no edge is an arc (or it is not that list). */
export function cleanBulges(corners, bulges) {
  if (!Array.isArray(bulges) || !Array.isArray(corners) || bulges.length !== corners.length || corners.length < 3) return null;
  const out = bulges.map((v) => { const n = Number(v); return Number.isFinite(n) && Math.abs(n) <= MAX_BULGE && Math.abs(n) > 1e-9 ? n : 0; });
  return out.some((v) => v !== 0) ? out : null;
}
/** The ring of the corners with every edge that has a bulge cut into chords. */
export function bulgePoints(corners, bulges) {
  const out = [], n = corners.length;
  for (let i = 0; i < n; i++) {
    const p = corners[i], e = corners[(i + 1) % n], b = bulges?.[i] || 0;
    out.push([p[0], p[1]]);
    if (!b) continue;
    const L = Math.hypot(e[0] - p[0], e[1] - p[1]);
    if (!(L > 0)) continue;
    const th = 4 * Math.atan(Math.abs(b)), r = L / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2), sg = b > 0 ? 1 : -1;
    const nx = -(e[1] - p[1]) / L, ny = (e[0] - p[0]) / L, c = [(p[0] + e[0]) / 2 + sg * nx * h, (p[1] + e[1]) / 2 + sg * ny * h];
    const a0 = Math.atan2(p[1] - c[1], p[0] - c[0]), step = Math.min(Math.PI / 12, 2 * Math.acos(Math.max(0, 1 - 0.1 / Math.max(r, 0.2))) || Math.PI / 12);
    const k = Math.max(2, Math.ceil(th / Math.max(step, 0.005)));
    for (let j = 1; j < k; j++) { const a = a0 + sg * th * j / k; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  }
  return out;
}
const bulgeRow = (d) => (d.bulges && d.corners ? [['Bulges', 'IFCTEXT', JSON.stringify({ c: d.corners.map((q) => [round(q[0], 4), round(q[1], 4)]), b: d.bulges.map((v) => round(v, 9)) })]] : []);
/** The ring `pts` is the corners and bulges flattened: used to see that kept corners still describe the shape. */
const sameRing = (a, b) => a.length === b.length && a.every((q, i) => Math.hypot(q[0] - b[i][0], q[1] - b[i][1]) < 0.2);

const scaleOf = (x) => { const v = Number(x); return Number.isFinite(v) && v > 0 ? Math.min(1000, Math.max(0.1, v)) : 1; };
const clean = (pts) => {
  const out = [];
  for (const q of pts || []) { if (!Array.isArray(q) || !Number.isFinite(+q[0]) || !Number.isFinite(+q[1])) continue; const p = [+q[0], +q[1]]; const l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.5) out.push(p); }
  return out;
};

// ------------------------------------------------------------------------------------------------------------ reading
export function readDrafting(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCANNOTATION'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, DRAFT_PSET);
    if (!ps) continue;
    const a = w.api.GetLine(w.mid, id, false);
    const d = { id, guid: val(a.GlobalId), storey: so.get(id) ?? null, view: String(ps.View || ''), kind: kindOf(ps.Kind), edge: ps.Edge !== false && ps.Edge !== 'F', order: Number(ps.Order) || 0, pattern: PATTERN_KEYS.includes(ps.Pattern) || isPatKey(ps.Pattern) ? ps.Pattern : 'diagonal', scale: scaleOf(ps.PatternScale), pts: [], closed: false, holes: [] };
    if (ps.LineStyle) d.style = cleanStyle(ps.LineStyle);
    if (d.kind === 'hatch') { const at = placeOf({ patternOrigin: [ps.PatternX, ps.PatternY], patternAngle: ps.PatternAngle }); if (at) { d.patternOrigin = at.origin; d.patternAngle = at.angle; } }   // MW.706
    if (onPath(d.kind)) {   // MW.657: the path and what goes along it
      let path = null;
      try { path = JSON.parse(String(ps.Path || 'null')); } catch (e) { path = null; }
      d.path = clean(path?.pts);
      if (d.path.length < 2) continue;
      d.pathClosed = !!path.closed && d.path.length > 2;
      if (d.kind === 'insul') { d.width = widthOf(ps.Width); d.ratio = ratioOf(ps.Ratio); } else { d.piece = String(ps.Piece || ''); d.spacing = spacingOf(ps.Spacing); d.fit = ps.Fit === true || ps.Fit === 'T'; d.angle = Number(ps.Angle) || 0; d.mirror = ps.Mirror === true || ps.Mirror === 'T'; }
      drawPath(d);
      if (d.pts.length >= 2) out.push(d);
      continue;
    }
    if (d.kind === 'piece') {   // MW.562: a placed detail piece: where it stands is in its property set, what it draws is in drafting-pieces.js
      d.piece = String(ps.Piece || ''); d.x = Number(ps.X) || 0; d.y = Number(ps.Y) || 0; d.angle = Number(ps.Angle) || 0; d.mirror = ps.Mirror === true || ps.Mirror === 'T'; d.pts = [[d.x, d.y], [d.x, d.y]]; if (Number(ps.Length) > 0) d.plen = Number(ps.Length);
      out.push(d);
      continue;
    }
    if (d.kind === 'spline') {   // MW.660: the curve is made again from the placed points
      let s = null;
      try { s = JSON.parse(String(ps.Spline || 'null')); } catch (e) { s = null; }
      Object.assign(d, s?.mode === 'exact' ? splineSpec('exact', (s.ctrl || []).slice(0, MAX_EXACT_CTRL + 1), false, s.degree, s.knots) : splineSpec(s?.mode, (s?.pts || []).slice(0, MAX_SPLINE_POINTS), s?.closed));
      if (d.ctl.length >= 2 && drawSpline(d)) out.push(d);
      continue;
    }
    const curve = (h) => {
      const pl = h ? w.api.GetLine(w.mid, h, false) : null, pts = [];
      for (const ph of pl?.Points || []) { const p = w.api.GetLine(w.mid, ph.value, false); const c = (p?.Coordinates || []).map((v) => Number(val(v)) * w.unitMm); pts.push([c[0], c[1]]); }
      return pts;
    };
    const sh = a.Representation?.value ? w.api.GetLine(w.mid, a.Representation.value, false) : null;
    for (const h of sh?.Representations || []) {
      const r = w.api.GetLine(w.mid, h.value, false);
      for (const it of r?.Items || []) {
        const item = w.api.GetLine(w.mid, it.value, false);
        if (item?.OuterBoundary) { d.pts = curve(item.OuterBoundary.value); d.holes = (item.InnerBoundaries || []).map((x) => curve(x.value)); }
        else for (const ch of item?.Elements || []) {
          const cv = w.api.GetLine(w.mid, ch.value, false);
          if (cv?.BasisCurve || cv?.Radius !== undefined) {   // MW.562: an arc (IfcTrimmedCurve on an IfcCircle) or a circle
            const circ = cv.BasisCurve ? w.api.GetLine(w.mid, cv.BasisCurve.value, false) : cv;
            const pos = circ?.Position?.value ? w.api.GetLine(w.mid, circ.Position.value, false) : null;
            const lc = pos?.Location?.value ? w.api.GetLine(w.mid, pos.Location.value, false) : null;
            const cc = (lc?.Coordinates || []).map((v) => Number(val(v)) * w.unitMm), r = Number(val(circ?.Radius)) * w.unitMm;
            if (cc.length >= 2 && r > 0) {
              d.center = [cc[0], cc[1]]; d.radius = r;
              const trimPt = (t) => { const x = Array.isArray(t) ? t[0] : t; const pt = x?.value ? w.api.GetLine(w.mid, x.value, false) : null; const q = (pt?.Coordinates || []).map((v) => Number(val(v)) * w.unitMm); return q.length >= 2 ? Math.atan2(q[1] - cc[1], q[0] - cc[0]) / D2R : null; };
              const t1 = cv.BasisCurve ? trimPt(cv.Trim1) : null, t2 = cv.BasisCurve ? trimPt(cv.Trim2) : null;
              if (cv.BasisCurve && t1 !== null && t2 !== null) {
                const agree = val(cv.SenseAgreement) !== false && val(cv.SenseAgreement) !== 'F';
                let a0 = agree ? t1 : t2, a1 = agree ? t2 : t1;
                a1 = a0 + ((((a1 - a0) % 360) + 360) % 360 || 360);
                d.kind = 'arc'; d.a0 = a0; d.a1 = a1; d.pts = arcPoints(d.center, r, a0, a1);
              } else if (!cv.BasisCurve) { d.kind = 'circle'; d.a0 = 0; d.a1 = 360; d.pts = arcPoints(d.center, r, 0, 360); d.pts.pop(); }
            }
          } else d.pts = curve(ch.value);
        }
      }
    }
    const P = d.pts;
    if (d.kind === 'circle') d.closed = true;
    else if (d.kind !== 'arc' && P.length > 2 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.01) { P.pop(); d.closed = true; }
    if (d.kind === 'hatch' || d.kind === 'mask') { d.closed = true; d.holes = d.holes.map((h) => (h.length > 2 && Math.hypot(h[0][0] - h[h.length - 1][0], h[0][1] - h[h.length - 1][1]) < 0.01 ? h.slice(0, -1) : h)); }
    if ((d.kind === 'hatch' || d.kind === 'mask') && ps.Bulges) {   // MW.562 (0.15): the corners and bulges, kept only while they still describe the ring that was read
      try {
        const j = JSON.parse(String(ps.Bulges)), c = (Array.isArray(j?.c) ? j.c : []).map((q) => [Number(q?.[0]), Number(q?.[1])]), b = c.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])) ? cleanBulges(c, j.b) : null;
        if (b && sameRing(bulgePoints(c, b), P)) { d.corners = c; d.bulges = b; }
      } catch (e) { /* damaged: the polygon is the shape */ }
    }
    if (P.length >= 2) out.push(d);
  }
  // MW.658: a hatch region in one of the project's patterns carries the pattern's lines
  if (out.some((d) => isPatKey(d.pattern))) {
    let lib = [];
    try { lib = readPatterns(w); } catch (e) { /* a damaged or newer record: drawn as the diagonal */ }
    for (const d of out) if (isPatKey(d.pattern)) d.patLines = lib.find((p) => p.name === nameOfKey(d.pattern))?.lines || null;
  }
  return out.sort((a, b) => a.order - b.order);   // a stable sort: with no Order (the usual file) the items stay as they were made
}

// ------------------------------------------------------------------------------------------------------------ writing
const angleK = (w) => {
  if (w._angleK !== undefined) return w._angleK;
  let k = 1;
  try { for (const id of ids(w.api, w.mid, 'IFCCONVERSIONBASEDUNIT')) { const u = w.api.GetLine(w.mid, id, false); if (String(val(u.UnitType)) === 'PLANEANGLEUNIT' && /deg/i.test(String(val(u.Name)))) k = 180 / Math.PI; } } catch (e) { /* radians */ }
  return (w._angleK = k);
};
/** The fill area style of a pattern at a scale, shared by name (found in the file, else made). */
function fillStyle(w, pattern, scale, turn = 0) {
  // MW.658: a project pattern: one hatching per line family (other programs get angle and spacing; dashes are BimCraft's drawing)
  const own = isPatKey(pattern) ? readPatterns(w).find((p) => p.name === nameOfKey(pattern)) : null;
  let stamp = 0;
  if (own) for (const c of JSON.stringify(own.lines)) stamp = (Math.imul(stamp, 31) + c.charCodeAt(0)) >>> 0;   // an edited pattern gets a style of its own
  const name = 'CadCraft drafting: ' + (own ? 'pattern ' + own.name.replace(/[^\x20-\x7e]/g, '?') + ' ' + stamp.toString(36) : pattern) + ' x' + round(scale, 3) + (turn ? ' a' + round(turn, 4) : '');   // i18n-ignore: a style name kept in the IFC (plain ASCII)
  for (const id of ids(w.api, w.mid, 'IFCFILLAREASTYLE')) { const l = w.api.GetLine(w.mid, id, false); if (l && val(l.Name) === name) return id; }
  const P = own ? { families: own.lines.map((l) => ({ angle: l.angle, gap: Math.abs(l.dy) })) } : PATTERNS.find((p) => p.key === pattern) || PATTERNS[1];
  const black = () => w.make('IFCCOLOURRGB', null, 0, 0, 0);
  const styles = [];
  if (P.solid) styles.push(w.H(w.make('IFCCOLOURRGB', null, 0.35, 0.35, 0.35)));
  for (const f of P.families) {
    const cs = w.v4 ? w.make('IFCCURVESTYLE', null, null, null, w.H(black()), null) : w.make('IFCCURVESTYLE', null, null, null, w.H(black()));
    styles.push(w.H(w.make('IFCFILLAREASTYLEHATCHING', w.H(cs), w.T('IFCPOSITIVELENGTHMEASURE', round(w.u(f.gap * scale))), null, null, round((f.angle + turn) * Math.PI / 180 * angleK(w), 9))));
  }
  if (!styles.length) styles.push(w.H(black()));   // insulation: drawn by BimCraft; other programs get a plain black fill style
  return w.v4 ? w.make('IFCFILLAREASTYLE', w.L(name), styles, null) : w.make('IFCFILLAREASTYLE', w.L(name), styles);
}
/** The annotation's shape for a drafting item (replacing any it had). */
function maskStyle(w) {
  const name = 'CadCraft drafting: mask';   // i18n-ignore: a style name kept in the IFC (plain ASCII)
  for (const id of ids(w.api, w.mid, 'IFCFILLAREASTYLE')) { const l = w.api.GetLine(w.mid, id, false); if (l && val(l.Name) === name) return id; }
  const styles = [w.H(w.make('IFCCOLOURRGB', null, 1, 1, 1))];
  return w.v4 ? w.make('IFCFILLAREASTYLE', w.L(name), styles, null) : w.make('IFCFILLAREASTYLE', w.L(name), styles);
}
function writeShape(w, id, d) {
  if (d.kind === 'piece' || d.kind === 'repeat') {   // MW.562 / MW.657: the piece's curves, so other programs see something (BimCraft draws the piece itself)
    const lines = (pieceHook.shape?.(w, d) || []).filter((l) => l.length >= 2).slice(0, 4000);
    if (lines.length) w.setShape(id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', lines.map((l) => w.H(w.polyline2(l, false))))])]);
    return;
  }
  if (d.kind === 'spline') {   // MW.660
    let cv = null;
    if (w.v4) {
      const c = d.curve, knots = [], mults = [];
      for (const k of c.knots) { if (knots.length && k === knots[knots.length - 1]) mults[mults.length - 1]++; else { knots.push(k); mults.push(1); } }
      cv = w.make('IFCBSPLINECURVEWITHKNOTS', c.degree, c.ctrl.map((q) => w.H(w.point2mm(q[0], q[1]))), 'UNSPECIFIED', d.closed, false, mults, knots, 'UNSPECIFIED');
    } else cv = w.polyline2(d.pts, d.closed);
    w.setShape(id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', [w.H(cv)])])]);
  } else if (d.kind === 'arc' || d.kind === 'circle') {
    const pt = (a) => w.H(w.point2mm(d.center[0] + d.radius * Math.cos(a * D2R), d.center[1] + d.radius * Math.sin(a * D2R)));
    const circ = w.make('IFCCIRCLE', w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2mm(d.center[0], d.center[1])), null)), round(w.u(d.radius)));
    const cv = d.kind === 'circle' ? circ : w.make('IFCTRIMMEDCURVE', w.H(circ), [pt(d.a0)], [pt(d.a1)], true, 'CARTESIAN');
    w.setShape(id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', [w.H(cv)])])]);
  } else if (d.kind !== 'lines' && d.kind !== 'insul') {
    const fa = w.make('IFCANNOTATIONFILLAREA', w.H(w.polyline2(d.pts, true)), d.holes.length ? d.holes.map((h) => w.H(w.polyline2(h, true))) : null);
    w.styleItem(fa, d.kind === 'mask' ? maskStyle(w) : fillStyle(w, d.pattern, d.scale, cleanAngle(d.patternAngle)));
    w.setShape(id, [w.rep('foot', 'Annotation', 'Annotation2D', [fa])]);
  } else {
    w.setShape(id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', [w.H(w.polyline2(d.pts, d.kind !== 'insul' && d.closed))])])]);
  }
}
function check(d, w) {
  const fine = d.view.startsWith('drafting:');   // MW.236: a detail is drawn small
  if (d.kind === 'piece') return;
  if (d.kind === 'spline') { if (d.ctl.length < 2 || tooMany(d) || !d.curve || pathLength(d.pts, d.closed) < (fine ? 1 : 10)) refuse('model.err.dr.short'); return; }
  if (onPath(d.kind)) { if (d.path.length < 2 || pathLength(d.path, d.pathClosed) < (fine ? 1 : 10) || d.pts.length < 2) refuse('model.err.dr.short'); return; }
  if (d.kind === 'arc' || d.kind === 'circle') {   // MW.562: a radius under 1 mm (0.1 in a drafting view) or an arc of under a degree is no drawing
    if (!(d.radius >= (fine ? 0.1 : 1)) || (d.kind === 'arc' && !(d.a1 - d.a0 >= 1 && d.a1 - d.a0 <= 360 + 1e-9))) refuse('model.err.dr.short');
    return;
  }
  if (d.kind !== 'lines') {
    if (d.pts.length < 3 || Math.abs(area2(d.pts)) < (fine ? 1 : 100)) refuse('model.err.dr.area');
    if (d.kind === 'hatch' && !knownPattern(w, d.pattern)) refuse('model.err.dr.pattern');
  } else {
    let L = 0; for (let i = 1; i < d.pts.length; i++) L += Math.hypot(d.pts[i][0] - d.pts[i - 1][0], d.pts[i][1] - d.pts[i - 1][1]);
    if (d.pts.length < 2 || L < (fine ? 1 : 10)) refuse('model.err.dr.short');
  }
}

/** The body of addDrafting inside a writer `w` (so several can share one undo step: putDrafting).*/
export function addDraftingIn(w, spec) {
  const kind = kindOf(spec.kind);
  const round_ = kind === 'arc' || kind === 'circle';
  const d = { kind, pts: round_ ? [] : clean(spec.pts), closed: (kind !== 'lines' && kind !== 'arc' && !onPath(kind)) || (kind === 'lines' && !!spec.closed), holes: (spec.holes || []).map(clean).filter((h) => h.length >= 3), pattern: spec.pattern || 'diagonal', scale: scaleOf(spec.scale), view: String(spec.view || '') };
  if ((kind === 'hatch' || kind === 'mask') && Array.isArray(spec.bulges) && Array.isArray(spec.pts) && d.pts.length === spec.pts.length) {   // MW.562 (0.15): an arc as an edge
    const b = cleanBulges(d.pts, spec.bulges);
    if (b) { d.corners = d.pts.map((q) => q.slice()); d.bulges = b; d.pts = bulgePoints(d.corners, b); }
  }
  let guid = spec.guid || null;
  if (!isViewKey(d.view)) refuse('model.err.dr.view');
  const st = w.byGuid(spec.level);
  if (!st) refuse('model.err.nolevel');
  if (kind === 'piece') {   // MW.562: a detail piece placed in this view: one item, its place and turn in the property set
    const x = Number(spec.x), y = Number(spec.y);
    if (!/^piece-\d+$/.test(String(spec.piece || '')) || !Number.isFinite(x) || !Number.isFinite(y)) refuse('model.err.dr.piece');
    Object.assign(d, { piece: spec.piece, x, y, angle: Number.isFinite(+spec.angle) ? +spec.angle : 0, mirror: !!spec.mirror, pts: [[x, y], [x, y]], ...(Number(spec.plen) > 0 ? { plen: Number(spec.plen) } : {}) });
  }
  if (round_) {   // MW.562
    const c = spec.center, r = Number(spec.radius), a0 = Number(spec.a0), a1 = kind === 'circle' ? 360 : Number(spec.a1);
    if (!Array.isArray(c) || !Number.isFinite(+c[0]) || !Number.isFinite(+c[1]) || !(r > 0)) refuse('model.err.dr.short');
    d.center = [+c[0], +c[1]]; d.radius = r;
    d.a0 = kind === 'circle' ? 0 : (Number.isFinite(a0) ? a0 : 0); d.a1 = kind === 'circle' ? 360 : a1;
    d.pts = arcPoints(d.center, r, d.a0, d.a1); d.closed = kind === 'circle'; if (d.closed) d.pts.pop();
  }
  if (kind === 'spline') {   // MW.660
    Object.assign(d, splineSpec(spec.mode, spec.ctl, spec.closed, spec.deg, spec.knots));
    d.curve = null; d.pts = [];
    if (d.ctl.length >= 2 && !tooMany(d)) drawSpline(d);
  }
  if (onPath(kind)) {   // MW.657
    d.path = clean(spec.path); d.pathClosed = !!spec.pathClosed && d.path.length > 2;
    if (d.pathClosed && d.path.length > 3 && Math.hypot(d.path[0][0] - d.path[d.path.length - 1][0], d.path[0][1] - d.path[d.path.length - 1][1]) < 0.5) d.path.pop();
    if (kind === 'insul') { d.width = widthOf(spec.width); d.ratio = ratioOf(spec.ratio); }
    else {
      if (!/^piece-\d+$/.test(String(spec.piece || ''))) refuse('model.err.dr.piece');
      Object.assign(d, { piece: spec.piece, spacing: spacingOf(spec.spacing), fit: !!spec.fit, angle: Number.isFinite(+spec.angle) ? +spec.angle : 0, mirror: !!spec.mirror });
    }
    if (d.path.length >= 2) drawPath(d);
  }
  if (!round_ && !onPath(kind) && kind !== 'spline' && !d.bulges && d.closed && d.pts.length > 2) { const a = d.pts[0], b = d.pts[d.pts.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5) d.pts.pop(); }
  if (kind !== 'piece') check(d, w);
  // above whatever was brought to the front before: only a view that has an order of its own writes one
  let order = Number.isFinite(spec.order) ? Math.round(spec.order) : null;
  if (order === null) { const top = readDrafting(w).reduce((m, x) => (x.view === d.view && x.order > m ? x.order : m), 0); order = top > 0 ? top + 1 : 0; }
  if (kind === 'hatch') { const at = placeOf(spec); if (at) { d.patternOrigin = at.origin; d.patternAngle = at.angle; } }   // MW.706
  if (!guid) guid = val(w.guid());
  const sl = w.api.GetLine(w.mid, st, false);
  const place = (isUpright(d.view) || /^callout:/.test(d.view)) && spec.frame ? uprightPlace(w, sl.ObjectPlacement.value, spec.frame) : w.placeAt(sl.ObjectPlacement.value, 0, 0, 0, 0);
  const id = w.make('IFCANNOTATION', guid, w.ownerHistory(), w.L(kind === 'hatch' ? 'Hatch region' : kind === 'mask' ? 'Masking region' : kind === 'arc' ? 'Drafting arc' : kind === 'circle' ? 'Drafting circle' : kind === 'piece' ? 'Detail piece' : kind === 'insul' ? 'Insulation line' : kind === 'repeat' ? 'Repeating detail' : kind === 'spline' ? 'Drafting spline' : 'Drafting line'), null, w.L(OBJECT_TYPE), w.H(place), null, ...(/^IFC4X3/i.test(w.schema || '') ? ['USERDEFINED'] : []));   // i18n-ignore: IFC Name / ObjectType (IFC4X3 adds PredefinedType)
  w.noteGuid(guid, id);
  writeShape(w, id, d);
  w.contain(id, st);
  w.upsertPset(id, DRAFT_PSET, [['View', 'IFCLABEL', d.view], ['Kind', 'IFCLABEL', kind], ['Pattern', 'IFCLABEL', kind === 'hatch' ? d.pattern : ''], ['PatternScale', 'IFCREAL', kind === 'hatch' ? round(d.scale, 3) : 1], ...(kind === 'mask' ? [['Edge', 'IFCBOOLEAN', spec.edge !== false]] : []), ...(kind === 'piece' ? [['Piece', 'IFCLABEL', d.piece], ['X', 'IFCREAL', round(d.x, 3)], ['Y', 'IFCREAL', round(d.y, 3)], ['Angle', 'IFCREAL', round(d.angle, 4)], ['Mirror', 'IFCBOOLEAN', d.mirror], ...(d.plen ? [['Length', 'IFCREAL', round(d.plen, 3)]] : [])] : []), ...(onPath(kind) ? pathRows(d) : []), ...(kind === 'spline' ? [splineRow(d)] : []), ...(cleanStyle(spec.style) ? [['LineStyle', 'IFCLABEL', cleanStyle(spec.style)]] : []), ...(order ? [['Order', 'IFCINTEGER', order]] : []), ...(d.patternOrigin ? placeRows(d) : []), ...bulgeRow(d)]);
  return { id, ids: [id], made: new Map([[guid, id]]), guid };
}
const pathRows = (d) => [pathProp(d), ...(d.kind === 'insul' ? [['Width', 'IFCREAL', round(d.width, 3)], ['Ratio', 'IFCREAL', round(d.ratio, 3)]]
  : [['Piece', 'IFCLABEL', d.piece], ['Spacing', 'IFCREAL', round(d.spacing, 3)], ['Fit', 'IFCBOOLEAN', d.fit], ['Angle', 'IFCREAL', round(d.angle, 4)], ['Mirror', 'IFCBOOLEAN', d.mirror]])];
/** MW.706: written only once a region's pattern has been placed; Reset writes zeros, which read as not placed. */
const placeRows = (d) => [['PatternX', 'IFCREAL', round(cleanOrigin(d.patternOrigin)[0], 6)], ['PatternY', 'IFCREAL', round(cleanOrigin(d.patternOrigin)[1], 6)], ['PatternAngle', 'IFCREAL', round(cleanAngle(d.patternAngle), 9)]];
export function addDrafting(spec) {
  return op((w) => addDraftingIn(w, spec));
}

const findAll = (w, guids) => { const set = new Set(guids); const list = readDrafting(w).filter((d) => set.has(d.guid)); if (!list.length) refuse('model.err.gone'); return list; };
export function changeDrafting(guids, ch) {
  const C = { ...ch };
  return op((w) => {
    const list = findAll(w, guids);
    if (C.pattern !== undefined && !knownPattern(w, C.pattern)) refuse('model.err.dr.pattern');
    for (const d of list) {
      if (C.style !== undefined) w.upsertPset(d.id, DRAFT_PSET, [['LineStyle', 'IFCLABEL', cleanStyle(C.style)]]);
      if (onPath(d.kind)) {   // MW.657
        const nd = { ...d };
        for (const [k, f] of [['width', widthOf], ['ratio', ratioOf], ['spacing', spacingOf], ['fit', Boolean], ['angle', (v) => Number(v) || 0], ['mirror', Boolean]]) if (C[k] !== undefined && d[k] !== undefined) nd[k] = f(C[k]);
        if (C.end !== undefined && Array.isArray(C.end) && !d.pathClosed) nd.path = clean([...d.path.slice(0, -1), C.end]);
        if (C.length !== undefined && !d.pathClosed) { if (!(Number(C.length) >= 1)) refuse('model.err.dr.short'); nd.path = setLength(d.path, Number(C.length)); }
        drawPath(nd);
        check(nd, w);
        writeShape(w, d.id, nd);
        w.upsertPset(d.id, DRAFT_PSET, pathRows(nd));
        continue;
      }
      if (d.kind === 'spline') {   // MW.660: its placed points moved, added, removed; opened or closed
        if (C.ctl === undefined && (C.closed === undefined || d.mode === 'exact')) continue;   // MW.717: an exact curve is open; its control points only move
        const nd = { ...d, ...splineSpec(d.mode, C.ctl ?? d.ctl, C.closed ?? d.closed, d.deg, d.knots), curve: null, pts: [] };
        if (nd.ctl.length >= 2 && !tooMany(nd)) drawSpline(nd);
        check(nd, w);
        writeShape(w, d.id, nd);
        w.upsertPset(d.id, DRAFT_PSET, [splineRow(nd)]);
        continue;
      }
      if (d.kind === 'piece' && (C.angle !== undefined || C.mirror !== undefined)) {   // MW.562: turn or mirror a placed piece
        const nd = { ...d, angle: C.angle !== undefined && Number.isFinite(+C.angle) ? +C.angle : d.angle, mirror: C.mirror !== undefined ? !!C.mirror : d.mirror };
        writeShape(w, d.id, nd);
        w.upsertPset(d.id, DRAFT_PSET, [['Angle', 'IFCREAL', round(nd.angle, 4)], ['Mirror', 'IFCBOOLEAN', nd.mirror]]);
      }
      if (d.kind === 'mask' && C.edge !== undefined) w.upsertPset(d.id, DRAFT_PSET, [['Edge', 'IFCBOOLEAN', !!C.edge]]);
      if (d.kind !== 'hatch') continue;
      const nd = { ...d, pattern: C.pattern ?? d.pattern, scale: C.scale !== undefined ? scaleOf(C.scale) : d.scale };
      // MW.706: the start point (either number alone too) and the angle of the pattern
      const moved = C.patternOrigin !== undefined || C.patternAngle !== undefined;
      if (moved) {
        const was = cleanOrigin(d.patternOrigin), to = C.patternOrigin;
        if (to !== undefined) nd.patternOrigin = [0, 1].map((k) => (to[k] === null || to[k] === undefined ? was[k] : Number(to[k])));
        if (C.patternAngle !== undefined) nd.patternAngle = Number(C.patternAngle);
        if (![...(nd.patternOrigin || was), nd.patternAngle ?? 0].every(Number.isFinite)) refuse('model.err.length');
        nd.patternOrigin = cleanOrigin(nd.patternOrigin || was); nd.patternAngle = cleanAngle(nd.patternAngle);
      }
      writeShape(w, d.id, nd);
      w.upsertPset(d.id, DRAFT_PSET, [['Pattern', 'IFCLABEL', nd.pattern], ['PatternScale', 'IFCREAL', round(nd.scale, 3)], ...(moved ? placeRows(nd) : [])]);
    }
    return { id: list[0].id, ids: list.map((d) => d.id) };
  });
}
/** MW.236: send drafting items to the back or bring them to the front of their own view, keeping their order among themselves. */
export function orderDrafting(guids, to) {
  return op((w) => {
    const list = findAll(w, guids);   // already in drawing order
    const views = new Set(list.map((d) => d.view)), all = readDrafting(w);
    for (const view of views) {
      const mine = list.filter((d) => d.view === view), others = all.filter((d) => d.view === view && !mine.some((m) => m.id === d.id));
      const edge = others.reduce((m, d) => (to === 'back' ? Math.min(m, d.order) : Math.max(m, d.order)), 0);
      const first = to === 'back' ? edge - mine.length : edge + 1;
      mine.forEach((d, i) => w.upsertPset(d.id, DRAFT_PSET, [['Order', 'IFCINTEGER', first + i]]));
    }
    return { id: list[0].id, ids: list.map((d) => d.id) };
  });
}
export function moveDrafting(guids, dx, dy) {
  return op((w) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) refuse('model.err.length');
    const list = findAll(w, guids);
    const mv = (pts) => pts.map(([x, y]) => [x + dx, y + dy]);
    for (const d of list) if (onPath(d.kind)) {   // MW.657
      const nd = { ...d, path: mv(d.path) };
      drawPath(nd);
      writeShape(w, d.id, nd);
      w.upsertPset(d.id, DRAFT_PSET, [pathProp(nd)]);
    } else if (d.kind === 'spline') {   // MW.660
      const nd = { ...d, ctl: mv(d.ctl) };
      drawSpline(nd);
      writeShape(w, d.id, nd);
      w.upsertPset(d.id, DRAFT_PSET, [splineRow(nd)]);
    } else if (d.kind === 'piece') {   // MW.562
      const nd = { ...d, x: d.x + dx, y: d.y + dy, pts: mv(d.pts) };
      writeShape(w, d.id, nd);
      w.upsertPset(d.id, DRAFT_PSET, [['X', 'IFCREAL', round(nd.x, 3)], ['Y', 'IFCREAL', round(nd.y, 3)]]);
    } else {
      const nd = { ...d, pts: mv(d.pts), holes: d.holes.map(mv), ...(d.center ? { center: [d.center[0] + dx, d.center[1] + dy] } : {}), ...(d.corners ? { corners: mv(d.corners) } : {}) };
      writeShape(w, d.id, nd);
      if (d.bulges) w.upsertPset(d.id, DRAFT_PSET, bulgeRow(nd));   // MW.562 (0.15)
      if (d.patternOrigin) { nd.patternOrigin = [d.patternOrigin[0] + dx, d.patternOrigin[1] + dy]; w.upsertPset(d.id, DRAFT_PSET, placeRows(nd)); }   // MW.706: a placed pattern moves with its region
    }
    return { id: list[0].id, ids: list.map((d) => d.id) };
  });
}
/** MW.612: inside the Scale op: item `d` (from readDrafting) where f (scaling about a point) puts it: outlines, holes, centres,
 *  radii and paths scale; a detail piece moves and keeps its size; pattern, insulation width and repeat spacing stay.
 *  copy = { guid, level (GlobalId) } makes a new item instead. → the id. */
export function xformDraftingIn(w, d, f, copy = null) {
  const map = (pts) => (pts || []).map((q) => f.pt(q));
  const nd = { ...d, pts: map(d.pts), holes: (d.holes || []).map(map) };
  if (d.center) { nd.center = f.pt(d.center); nd.radius = d.radius * f.k; }
  if (d.ctl) nd.ctl = map(d.ctl);
  if (d.corners) { nd.corners = map(d.corners); if (d.bulges && !copy) nd.pts = bulgePoints(nd.corners, d.bulges); }   // MW.562 (0.15): the arc edges scale with the region
  if (d.path) nd.path = map(d.path);
  if (d.patternOrigin) nd.patternOrigin = f.pt(d.patternOrigin);   // MW.706
  if (d.kind === 'piece') { const q = f.pt([d.x, d.y]); nd.x = q[0]; nd.y = q[1]; nd.pts = [q, q]; }
  if (copy) return addDraftingIn(w, { ...nd, ...(d.bulges && nd.corners ? { pts: nd.corners, bulges: d.bulges } : {}), spacing: d.spacing, plen: d.plen, view: d.view, level: copy.level, guid: copy.guid, edge: d.edge, style: d.style }).id;
  if (d.center) nd.pts = d.kind === 'circle' ? arcPoints(nd.center, nd.radius, 0, 360).slice(0, -1) : arcPoints(nd.center, nd.radius, d.a0, d.a1);
  if (onPath(d.kind)) drawPath(nd);
  if (d.kind === 'spline') { nd.curve = null; drawSpline(nd); }
  check(nd, w);
  writeShape(w, d.id, nd);
  if (onPath(d.kind)) w.upsertPset(d.id, DRAFT_PSET, [pathProp(nd)]);
  else if (d.kind === 'spline') w.upsertPset(d.id, DRAFT_PSET, [splineRow(nd)]);
  else if (d.kind === 'piece') w.upsertPset(d.id, DRAFT_PSET, [['X', 'IFCREAL', round(nd.x, 3)], ['Y', 'IFCREAL', round(nd.y, 3)]]);
  else if (d.bulges) w.upsertPset(d.id, DRAFT_PSET, bulgeRow(nd));
  return d.id;
}
/** MW.660: inside another op: a drafting polyline `d` (from readDrafting) takes new points (Trim / extend). → its ids. */
export function setLinePointsIn(w, d, pts) {
  const nd = { ...d, pts: clean(pts) };
  check(nd, w);
  writeShape(w, d.id, nd);
  return [d.id];
}
/** MW.717: the property sets of `from` (all but the drafting one, which each piece writes itself) given to `to` as well. */
function copySets(w, from, to) {
  for (const { def } of w.defs(from).slice()) {
    const ps = w.api.GetLine(w.mid, def, false), name = ps && val(ps.Name);
    if (!name || name === DRAFT_PSET || !ps.HasProperties) continue;
    const rows = ps.HasProperties.map((h) => w.api.GetLine(w.mid, h.value, false)).filter((x) => x?.Name && x.NominalValue).map((x) => [val(x.Name), String(x.NominalValue.name || 'IFCLABEL').toUpperCase(), val(x.NominalValue)]);
    if (rows.length) w.upsertPset(to, name, rows);
  }
}
/** MW.717: the drafting spline or polyline `guid` is cut into `pieces`, one undo step (Trim and Break; drafting-cut.js makes the pieces). */
export function cutDrafting(guid, pieces) {
  return op((w) => {
    const d = findAll(w, [guid])[0];
    if (!(d.kind === 'spline' || d.kind === 'lines') || isUpright(d.view) || !pieces?.length) refuse('model.err.gone');
    pinGuard(w, d.id);
    const st = w.storeyOf().get(d.id), level = val(w.api.GetLine(w.mid, st, false).GlobalId);
    const nds = pieces.map((pc) => {
      if (d.kind === 'lines') return { ...d, pts: clean(pc.pts), closed: false };
      const nd = { ...d, mode: 'exact', closed: false, deg: pc.curve.degree, ctl: pc.curve.ctrl.map((q) => q.slice()), knots: pc.curve.knots.slice(), curve: null, pts: [] };
      if (!drawSpline(nd)) refuse('model.err.dr.short');
      return nd;
    });
    if (nds.some((nd) => nd.pts.length < 2)) refuse('model.err.dr.short');
    const ids = [d.id], made = new Map();
    writeShape(w, d.id, nds[0]);
    if (d.kind === 'spline') w.upsertPset(d.id, DRAFT_PSET, [splineRow(nds[0])]);
    for (const nd of nds.slice(1)) {
      // the order is the original's, so a piece stays where the curve was drawn among the masking regions
      const spec = { kind: d.kind, view: d.view, level, style: d.style, order: d.order || 0, ...(d.kind === 'lines' ? { pts: nd.pts } : { mode: 'exact', ctl: nd.ctl, deg: nd.deg, knots: nd.knots }) };
      const r = addDraftingIn(w, spec);
      copySets(w, d.id, r.id);
      ids.push(r.id); for (const [g, id] of r.made) made.set(g, id);
    }
    return { id: d.id, ids, made };
  });
}
/** MW.660: each spline among `guids` becomes a polyline of straight pieces no longer than `spacing`, in its place. One undo step. */
export function splineToPolyline(guids, spacing) {
  return op((w) => {
    const list = findAll(w, guids).filter((d) => d.kind === 'spline');
    if (!list.length) refuse('model.err.gone');
    const outIds = [], made = new Map(), so = w.storeyOf();
    for (const d of list) {
      const pts = Number(spacing) >= 1 ? curvePieces(d.curve, Number(spacing)) : null;
      if (!pts) refuse('model.err.dr.pieces');
      const st = so.get(d.id);
      const r = addDraftingIn(w, { kind: 'lines', pts, closed: d.closed, view: d.view, level: val(w.api.GetLine(w.mid, st, false).GlobalId), style: d.style, order: d.order });
      outIds.push(...r.ids); for (const [g, id] of r.made) made.set(g, id);
    }
    w.dropProduct(list.map((d) => d.id));
    return { id: outIds[0] ?? null, ids: outIds, made };
  });
}
export function removeDrafting(guids) {
  return op((w) => {
    const set = new Set(guids), list = readDrafting(w).filter((d) => set.has(d.guid)).map((d) => d.id);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}
/** Inside another op: every drafting item drawn in one of these views goes (a callout deleted). → how many. */
export function removeDraftingInViews(w, views) {
  const list = readDrafting(w).filter((d) => views.has(d.view)).map((d) => d.id);
  if (list.length) w.dropProduct(list);
  return list.length;
}

// ------------------------------------------------------------------------------------------------------- the patterns
const knownPattern = (w, key) => PATTERN_KEYS.includes(key) || (isPatKey(key) && readPatterns(w).some((p) => p.name === nameOfKey(key)));
function inRings(x, y, rings) {
  let inside = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function clipSegment(rings, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], ts = [0, 1];
  for (const p of rings) for (let i = 0; i < p.length; i++) {
    const c = p[i], d = p[(i + 1) % p.length], ex = d[0] - c[0], ey = d[1] - c[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, u = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((m, n) => m - n);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const t0 = ts[i], t1 = ts[i + 1];
    if (t1 - t0 < 1e-9) continue;
    const tm = (t0 + t1) / 2;
    if (!inRings(a[0] + dx * tm, a[1] + dy * tm, rings)) continue;
    const last = out[out.length - 1];
    const p0 = [a[0] + dx * t0, a[1] + dy * t0], p1 = [a[0] + dx * t1, a[1] + dy * t1];
    if (last && Math.hypot(last[1][0] - p0[0], last[1][1] - p0[1]) < 1e-6) last[1] = p1; else out.push([p0, p1]);
  }
  return out;
}
/** A pattern's strokes inside a region. scale multiplies its spacing; a scale too fine for the region is made coarser. */
export function hatchSegments(outer, holes = [], pattern = 'diagonal', scale = 1) {
  const P = PATTERNS.find((p) => p.key === pattern);
  const out = [];
  if (!P || P.solid || !outer || outer.length < 3) return out;
  const rings = [outer, ...(holes || [])];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const diag = Math.hypot(x1 - x0, y1 - y0) || 1;
  let k = scaleOf(scale);
  // how many strokes it would take; too many → coarser (the drawing stays readable and the page responsive)
  const est = (kk) => (P.families.reduce((n, f) => n + diag / (f.gap * kk) * (1 + (f.group?.length || 0)), 0) + (P.dots ? (x1 - x0) * (y1 - y0) / (P.dots * kk * 2.5) ** 2 : 0) + (P.zigzag ? (x1 - x0) * (y1 - y0) / (P.zigzag * kk) ** 2 * 2 : 0));
  while (est(k) > MAX_STROKES) k *= 2;
  const push = (a, b) => { for (const [p, q] of clipSegment(rings, a, b)) out.push(p[0], p[1], q[0], q[1]); };
  for (const f of P.families) {
    const r = f.angle * Math.PI / 180, d = [Math.cos(r), Math.sin(r)], n = [-d[1], d[0]], gap = f.gap * k;
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const ns = corners.map((c) => c[0] * n[0] + c[1] * n[1]), ds = corners.map((c) => c[0] * d[0] + c[1] * d[1]);
    const lo = (a) => a.reduce((m, v) => Math.min(m, v), Infinity), hi = (a) => a.reduce((m, v) => Math.max(m, v), -Infinity);   // #1995: Math.min(...a) without the spread
    const nmin = lo(ns), nmax = hi(ns), dmin = lo(ds) - 1, dmax = hi(ds) + 1;
    const offs = [0, ...(f.group || []).map((o) => o * k)];
    for (let c = Math.floor((nmin - offs[offs.length - 1]) / gap) * gap; c <= nmax; c += gap) for (const o of offs) {
      const m = c + o;
      if (m < nmin || m > nmax) continue;
      push([n[0] * m + d[0] * dmin, n[1] * m + d[1] * dmin], [n[0] * m + d[0] * dmax, n[1] * m + d[1] * dmax]);
    }
  }
  if (P.dots) {
    // concrete: dots (very short strokes) on a staggered grid, nudged by a fixed hash so they do not read as a grid
    const s = P.dots * k * 2.5, dot = P.dots * k * 0.08;
    for (let gy = Math.floor(y0 / s); gy * s <= y1; gy++) for (let gx = Math.floor(x0 / s) - 1; gx * s <= x1; gx++) {
      const h = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1, h2 = Math.abs(Math.sin(gx * 39.346 + gy * 11.135) * 24634.6345) % 1;
      const x = gx * s + (gy % 2 ? s / 2 : 0) + (h - 0.5) * s * 0.6, y = gy * s + (h2 - 0.5) * s * 0.6;
      if (inRings(x, y, rings)) out.push(x - dot / 2, y, x + dot / 2, y);
    }
  }
  if (P.zigzag) {
    // insulation: rows of zigzag, each row as high as one zag
    const h = P.zigzag * k, p = h * 0.6;
    for (let ry = Math.floor(y0 / h) * h; ry < y1; ry += h) for (let x = Math.floor(x0 / p) * p; x < x1; x += p) {
      push([x, ry], [x + p / 2, ry + h]);
      push([x + p / 2, ry + h], [x + p, ry]);
    }
  }
  return out;
}

/** MW.706: a region's pattern as line families at its scale, not yet placed; null where it is not one (dots, zigzags, a damaged record). */
export function patternFamilies(d) {
  const k = scaleOf(d.scale);
  if (isPatKey(d.pattern)) return d.patLines ? d.patLines.map((f) => ({ angle: f.angle, x: f.x * k, y: f.y * k, dx: f.dx * k, dy: f.dy * k, dashes: f.dashes.map((v) => v * k) })) : null;
  const P = PATTERNS.find((p) => p.key === d.pattern);
  if (!P || P.solid || P.dots || P.zigzag) return null;
  return P.families.flatMap((f) => [0, ...(f.group || [])].map((o) => { const r = f.angle * D2R; return { angle: f.angle, x: -Math.sin(r) * o * k, y: Math.cos(r) * o * k, dx: 0, dy: f.gap * k, dashes: [] }; }));
}

/** The plan scene's item for one drafting item. */
export function draftingItem(d, key) {
  const it = { key, guid: d.guid, kind: d.kind === 'arc' || d.kind === 'circle' || d.kind === 'spline' || onPath(d.kind) ? 'lines' : d.kind, lines: [d.pts], closed: d.closed, rings: null, solid: false, segs: [] };
  if (d.kind === 'insul') it.insul = { width: d.width, ratio: d.ratio };   // MW.1609: the legend draws a sample of the insulation line
  if (d.center) it.arc = { c: d.center, r: d.radius, a0: d.a0 * D2R, a1: d.a1 * D2R };   // MW.562: radians, as the plan's own arcs; DXF writes it as a true ARC / CIRCLE
  if (d.kind === 'spline') {   // MW.660: DXF / DWG write it as a true SPLINE; the screen and the PDF draw the chords
    const c = d.curve || splineCurve({ mode: d.mode, pts: d.ctl, closed: d.closed });
    if (c) it.spline = { degree: c.degree, knots: c.knots, ctrl: c.ctrl, closed: d.closed, fit: d.mode === 'through' ? (d.closed ? [...d.ctl, d.ctl[0]] : d.ctl) : [] };
  }
  if (d.kind === 'mask') {
    it.mask = true; it.rings = [d.pts, ...d.holes]; it.lines = it.rings; it.noEdge = d.edge === false;
    if (d.bulges) it.arcEdge = { corners: d.corners, bulges: d.bulges };   // MW.562 (0.15): DWG / DXF write the edge with its true arcs
  }
  if (d.kind === 'hatch') {
    it.rings = [d.pts, ...d.holes];
    if (d.bulges) it.arcEdge = { corners: d.corners, bulges: d.bulges };
    it.lines = it.rings;
    it.solid = d.pattern === 'solid';
    const at = it.solid ? null : placeOf(d);   // MW.706
    it.pat = { name: isPatKey(d.pattern) ? nameOfKey(d.pattern) : d.pattern, pattern: isPatKey(d.pattern) ? 'diagonal' : d.pattern, lines: d.patLines || null, scale: d.scale };   // MW.1609: for the sheet's legend
    it.segs = it.solid ? [] : inFrame(d.pts, d.holes, at, (outer, holes) => (d.patLines ? patSegments(outer, holes, d.patLines, d.scale) : hatchSegments(outer, holes, isPatKey(d.pattern) ? 'diagonal' : d.pattern, d.scale)));
    if (at) it.placed = at;
    const lines = it.solid ? null : patternFamilies(d);
    // DWG / DXF write a placed pattern as a real hatch with this base point and angle (plan-cad.js), where it is a set of line families.
    // MW.707: one not placed (`plain`, from the origin, as it is drawn) is written so too when an export setup names its pattern.
    if (lines) it[at ? 'place' : 'plain'] = { ...(at || { origin: [0, 0], angle: 0 }), scale: scaleOf(d.scale), name: isPatKey(d.pattern) ? nameOfKey(d.pattern) : d.pattern, families: at ? placedFamilies(lines, at) : lines };
  }
  return it;
}

/** The pieces of a–b that are outside the rings (the other half of clipSegment). */
export function outsideSegment(rings, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return [];
  const tOf = (p) => ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2, at = (t) => [a[0] + dx * t, a[1] + dy * t];
  const out = [];
  let from = 0;
  for (const [p, q] of clipSegment(rings, a, b)) { const t0 = tOf(p); if (t0 - from > 1e-9) out.push([at(from), at(t0)]); from = Math.max(from, tOf(q)); }
  if (1 - from > 1e-9) out.push([at(from), b]);
  return out;
}
/** Item i of a view's items with what the masking regions after it cover cut away: the item itself when none do. */
export function outsideMasks(items, i) {
  const d = items[i];
  let masks = null;
  for (let k = i + 1; k < items.length; k++) if (items[k].mask) (masks ||= []).push(items[k].rings);
  if (!masks) return d;
  let segs = [];
  for (const l of d.lines || []) for (let j = 0; j + 1 < l.length + (d.closed ? 1 : 0); j++) segs.push([l[j], l[(j + 1) % l.length]]);
  let strokes = [];
  for (let j = 0; j + 3 < (d.segs?.length || 0); j += 4) strokes.push([[d.segs[j], d.segs[j + 1]], [d.segs[j + 2], d.segs[j + 3]]]);
  // MW.562: an arc or circle that no masking region touches stays whole (the DXF then gets its true ARC / CIRCLE)
  if ((d.arc || d.spline) && !masks.some((rings) => segs.some(([a, b]) => clipSegment(rings, a, b).length))) return d;
  for (const rings of masks) {
    segs = segs.flatMap(([a, b]) => outsideSegment(rings, a, b));
    strokes = strokes.flatMap(([a, b]) => outsideSegment(rings, a, b));
  }
  return { ...d, lines: segs, closed: false, segs: strokes.flatMap(([a, b]) => [a[0], a[1], b[0], b[1]]) };
}

/** Drafting items put for an owner `tag` (an add-on's drawing): the items it put before go and these are drawn, ONE undo step (add-on API 1.4 `drafting.put`).
 *  items = [{ level (GlobalId), view? ('plan:<level>' by default), kind: 'lines' | 'hatch', pts, closed, holes, pattern, scale }]. → op ({ ids, made, removed }). */
export const TAG_PSET = 'CadCraft_DraftTag';
export function putDrafting(tag, items) {
  const T = String(tag || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);
  if (!T) throw new Error('putDrafting: a tag'); // i18n-ignore: developer assertion
  const list = (items || []).slice(0, 4000);
  return op((w) => {
    const old = readDrafting(w).filter((d) => { try { return (w.readPset(d.id, TAG_PSET) || {}).Tag === T; } catch { return false; } }).map((d) => d.id);
    if (old.length) w.dropProduct(old);
    const ids = [], made = new Map();
    for (const spec of list) {
      const view = spec.view || 'plan:' + spec.level;
      const r = addDraftingIn(w, { ...spec, view });
      w.upsertPset(r.id, TAG_PSET, [['Tag', 'IFCLABEL', T]]);
      for (const x of r.ids) ids.push(x); for (const [g, id] of r.made) made.set(g, id);
    }
    return { id: ids[0] ?? null, ids, made, removed: old.length };
  });
}

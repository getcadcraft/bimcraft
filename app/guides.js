/* SPDX-License-Identifier: Apache-2.0 */
/**
 * guides.js: guide lines, endless construction lines in the plan (MW.331). No DOM, no IFC objects: Node runs it (tools/bimcraft-test/guides-test.mjs).
 * A guide is { id, scope: 'level' | 'model', level (GlobalId of its level; '' for a model guide), p: [x, y] (a point on it), d: [dx, dy] (its direction, a unit
 * vector) } in the plan's own mm (the level's axes). It is a set-out line, never an element: nothing in the model, the sheets or an export is drawn from it.
 * Kept in the file as ONE property set on the project (guides-model.js), optional and ignored by older builds.
 *
 *   cleanGuides(raw)                      → [guide]   untrusted data (a saved list): bad rows dropped, at most MAX
 *   twoPoints(a, b) · level(p) · upright(p) · atAngle(p, deg) · parallel(line, distance, side) · through(p, d)   → { p, d } | null
 *        line { a, b, t? } a wall (centre line, t its thickness: the distance is from its face) or a guide { p, d }; side +1 left of its direction, −1 right
 *   clip(g, rect)                         → [a, b] | null   the part of the endless line inside the view's rectangle [x0, y0, x1, y1]
 *   shown(g, levelGuid)                   → bool   a model guide shows on every level, a level guide on its own
 *   snapLines(guides, levelGuid, span)    → [{ a, b, guide }]   very long segments for the plan's snap list (crossings with walls, grid lines and each other)
 *   nearest(p, guides, levelGuid, tol)    → { guide, d } | null
 *   cross(g1, g2) → [x, y] | null · foot(g, p) → the point of g nearest p · side(g, p) → +1 | −1 | 0
 *   moved(g, dx, dy) · turned(g, about, deg) · offsetCopy(g, distance, side)
 *
 * Finish run (MW.331): two more scopes, a style and the maths for grips.
 *   scope 'view'   { view: 'elevation:N' | 'section:<GlobalId>', p: [x, z], d } in the view's own axes: x along the view (to the right), z the height in the
 *                  file's own mm (not from the view's base, so a moved level does not move it)
 *   scope 'plane'  { plane: { o, x, y, n } (the work plane, model mm), p: [u, v], d } on that plane
 *   A 'model' guide of the plan shows in a section or an elevation as an upright line where it crosses the view's line (modelInView).
 *   cleanStyle(raw) → { color, dash }  dash 'dash' | 'dot' | 'dashdot' | 'solid'; DASH[name] the canvas dash pattern
 *   viewGuides(list, key, F) → [{ id, p, d, own, g }]   what a view shows, in view axes (z, not from the base)
 *   planeGuides(list, F) → [{ id, p, d, g }]   plane guides on the plane F (their own or any plane that is the same plane), in F's axes
 *   snap2d(p, lines, tol) → { p, kind: 'int' | 'on', ids } | null   guide x guide first, then nearest-on-guide (a view, a plane or the plan)
 *   snapView(p, lines, rings, tol) → like snap2d, with circle guides: crossings and centers, then lines, then the rim (MW.606)
 *   targetsOf(lines) → { xs, ys }   upright guides' x and level guides' y (elevation and section snapping)
 *   gripsOf(g, reach) → { at: [x, y], turn: [x, y] }   the two grips: the defining point (move) and one on the line `reach` away (turn)
 *   turnedTo(g, toward, snapDeg?) → g   the guide turned about its point to point at `toward`
 *
 * MW.606: a bisector, circle guides and Hide in one view.
 *   bisector(l1, l2, near) → { p, d } | null   the guide through the crossing of two lines (wall centre lines, grid lines, guides: { a, b } or { p, d }) that
 *        halves the angle on the side of `near` (a point); two parallel lines give the middle line; the same line twice, or a bad line, gives null
 *   A circle guide { id, scope: 'level' | 'model', level, c: [x, y], r } (no p, no d, so an older build's cleaner drops just these rows); scope 'view' (+ view key) is a circle of one section or elevation, c = [x, z].
 *   isCircle(g) · circleOf(c, r) · crossCircle(circle, other) → [point] (other a line { p, d } or a circle) · onCircle(circle, p) → the rim point nearest p
 *   radiusTo(circle, toward) → circle (the radius from the centre to `toward`) · circlePolyline(circle) → [[x, y]] the rim as a closed polyline for snapping
 *
 * MW.1092: arc guides, an arc through three points. { id, scope: 'level' | 'model' | 'view', level | view, arc: { c, r, a0, a1 } }: NO top-level c (an older build that knows
 *   circles only reads `c`; with no p and no d an older cleaner drops the row, never draws a whole circle). Angles in radians, counter-clockwise from a0 in [0, 2π) to
 *   a1 = a0 + sweep (0 < sweep <= 2π, so a1 may pass 2π). In a view c = [x, z], z up in the file's mm.
 *   isArc(g) · arcThrough(a, m, b) → { c, r, a0, a1 } | null · arcPoints(g) → { start, mid, end } · inArc(g, p) · crossArc(g, other) (a line, a circle or an arc)
 *   onArc(g, p) · arcPolyline(g) (open) · arcBy(g, 'start' | 'mid' | 'end', to) → the arc through its three points with one moved
 *   cleanHidden(raw) → [key]   the views whose guides are hidden: 'level:<GlobalId>', 'elevation:N', 'section:<GlobalId>'; kept beside the list in the same file
 */
export const MAX = 500;
export const SPAN = 1e5;   // mm each way for the snap list: an endless line as far as any plan reaches
const fin = (v) => Number.isFinite(v);
const norm = (d) => { const l = Math.hypot(d[0], d[1]); return l > 1e-12 ? [d[0] / l, d[1] / l] : null; };
const pt = (p) => Array.isArray(p) && p.length >= 2 && fin(Number(p[0])) && fin(Number(p[1]));
let seq = 0;
export const newId = () => 'g' + Date.now().toString(36) + (seq++).toString(36);

export function cleanGuides(raw) {
  let list = raw;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { return []; } }
  if (list && !Array.isArray(list) && Array.isArray(list.guides)) list = list.guides;
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const x of list.slice(0, MAX)) {
    if (x && typeof x === 'object' && x.arc !== undefined && x.c === undefined) { const ar = cleanArc(x, seen); if (ar) out.push(ar); continue; }
    if (x && typeof x === 'object' && x.c !== undefined) { const ci = cleanCircle(x, seen); if (ci) out.push(ci); continue; }
    if (!x || typeof x !== 'object' || !pt(x.p) || !pt(x.d)) continue;
    const d = norm([Number(x.d[0]), Number(x.d[1])]);
    if (!d || Math.abs(Number(x.p[0])) > 1e9 || Math.abs(Number(x.p[1])) > 1e9) continue;
    let id = String(x.id == null ? '' : x.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    if (!id || seen.has(id)) id = newId();
    seen.add(id);
    const scope = ['model', 'view', 'plane'].includes(x.scope) ? x.scope : 'level';
    const level = scope === 'level' ? String(x.level == null ? '' : x.level).slice(0, 80) : '';
    if (scope === 'level' && !level) continue;
    const one = { id, scope, level, p: [Number(x.p[0]), Number(x.p[1])], d };
    if (scope === 'view') {
      const v = String(x.view == null ? '' : x.view);
      if (!VIEW_RE.test(v)) continue;
      one.view = v;
    } else if (scope === 'plane') {
      const f = cleanFrame(x.plane);
      if (!f) continue;
      one.plane = f;
    }
    out.push(one);
  }
  return out;
}

function cleanCircle(x, seen) {
  if (!pt(x.c)) return null;
  const c = [Number(x.c[0]), Number(x.c[1])], r = Number(x.r);
  if (!(r > 0) || r > 1e9 || Math.abs(c[0]) > 1e9 || Math.abs(c[1]) > 1e9) return null;
  if (x.scope === 'view') {   // MW.606: a circle in a section or an elevation, c = [x, z] in the view's axes (z in the file's mm)
    const v = String(x.view == null ? '' : x.view);
    if (!VIEW_RE.test(v)) return null;
    let vid = String(x.id == null ? '' : x.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    if (!vid || seen.has(vid)) vid = newId();
    seen.add(vid);
    return { id: vid, scope: 'view', level: '', view: v, c, r };
  }
  const scope = x.scope === 'model' ? 'model' : 'level', level = scope === 'level' ? String(x.level == null ? '' : x.level).slice(0, 80) : '';
  if (scope === 'level' && !level) return null;
  let id = String(x.id == null ? '' : x.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  if (!id || seen.has(id)) id = newId();
  seen.add(id);
  return { id, scope, level, c, r };
}
const TAU = 2 * Math.PI;
const a0of = (a) => ((a % TAU) + TAU) % TAU;
function cleanArc(x, seen) {
  const a = x.arc;
  if (!a || typeof a !== 'object' || !pt(a.c)) return null;
  const c = [Number(a.c[0]), Number(a.c[1])], r = Number(a.r), s0 = Number(a.a0), s1 = Number(a.a1), sweep = s1 - s0;
  if (!(r > 0) || r > 1e9 || Math.abs(c[0]) > 1e9 || Math.abs(c[1]) > 1e9 || !fin(s0) || !fin(s1) || !(sweep > 1e-9) || sweep > TAU + 1e-9 || Math.abs(s0) > 1e6) return null;
  const k = a0of(s0), one = { c, r, a0: k, a1: k + Math.min(sweep, TAU) };
  let id = String(x.id == null ? '' : x.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  if (!id || seen.has(id)) id = newId();
  seen.add(id);
  if (x.scope === 'view') {
    const v = String(x.view == null ? '' : x.view);
    if (!VIEW_RE.test(v)) return null;
    return { id, scope: 'view', level: '', view: v, arc: one };
  }
  const scope = x.scope === 'model' ? 'model' : 'level', level = scope === 'level' ? String(x.level == null ? '' : x.level).slice(0, 80) : '';
  if (scope === 'level' && !level) return null;
  return { id, scope, level, arc: one };
}
const HIDE_RE = /^(level|elevation|section):[A-Za-z0-9_$.-]{1,80}$/;
export function cleanHidden(raw) {
  let l = raw;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { return []; } }
  return Array.isArray(l) ? [...new Set(l.filter((k) => typeof k === 'string' && HIDE_RE.test(k)))].slice(0, 2000) : [];
}
export const isCircle = (g) => !!g && Array.isArray(g.c);
export const isArc = (g) => !!g && !!g.arc && typeof g.arc === 'object' && Array.isArray(g.arc.c);
/** The arc data of a saved row ({ arc }), a view row ({ arc: true, c, r, a0, a1 }) or the data itself; null for anything else. */
const arcOf = (g) => (!g ? null : isArc(g) ? g.arc : Array.isArray(g.c) && fin(g.a0) && fin(g.a1) ? g : null);
export const isLine = (g) => !!g && !isCircle(g) && !arcOf(g);
const ptAt = (A, a) => [A.c[0] + A.r * Math.cos(a), A.c[1] + A.r * Math.sin(a)];
/** The arc from a through m to b (a point on it between), counter-clockwise from a0 to a1; null when two points coincide or the three are on one line. */
export function arcThrough(a, m, b) {
  if (!pt(a) || !pt(m) || !pt(b)) return null;
  const A = [Number(a[0]), Number(a[1])], M = [Number(m[0]), Number(m[1])], B = [Number(b[0]), Number(b[1])];
  const ab = Math.hypot(B[0] - A[0], B[1] - A[1]), am = Math.hypot(M[0] - A[0], M[1] - A[1]), mb = Math.hypot(B[0] - M[0], B[1] - M[1]), big = Math.max(ab, am, mb);
  if (!(big > 0) || Math.min(ab, am, mb) < 1e-9 * big || Math.min(ab, am, mb) < 1e-6) return null;
  const cr = (M[0] - A[0]) * (B[1] - A[1]) - (M[1] - A[1]) * (B[0] - A[0]);   // twice the area
  if (Math.abs(cr) / 2 < 1e-6 * big * big) return null;
  const d = 2 * (A[0] * (M[1] - B[1]) + M[0] * (B[1] - A[1]) + B[0] * (A[1] - M[1]));
  const a2 = A[0] * A[0] + A[1] * A[1], m2 = M[0] * M[0] + M[1] * M[1], b2 = B[0] * B[0] + B[1] * B[1];
  const c = [(a2 * (M[1] - B[1]) + m2 * (B[1] - A[1]) + b2 * (A[1] - M[1])) / d, (a2 * (B[0] - M[0]) + m2 * (A[0] - B[0]) + b2 * (M[0] - A[0])) / d];
  const r = Math.hypot(A[0] - c[0], A[1] - c[1]);
  if (!(r > 0) || !fin(r) || !fin(c[0]) || !fin(c[1])) return null;
  const ccw = (M[0] - A[0]) * (B[1] - M[1]) - (M[1] - A[1]) * (B[0] - M[0]) > 0;   // the clicks went counter-clockwise: a is the start
  const s = ccw ? A : B, e = ccw ? B : A, k = a0of(Math.atan2(s[1] - c[1], s[0] - c[0]));
  let sw = a0of(Math.atan2(e[1] - c[1], e[0] - c[0]) - k);
  if (sw < 1e-9) sw = TAU;
  return { c, r, a0: k, a1: k + sw };
}
export function arcPoints(g) {
  const A = arcOf(g);
  return A ? { start: ptAt(A, A.a0), mid: ptAt(A, (A.a0 + A.a1) / 2), end: ptAt(A, A.a1) } : null;
}
/** Is the direction from the center to p inside the sweep (across the zero direction too)? */
export function inArc(g, p) {
  const A = arcOf(g);
  if (!A) return false;
  const sw = A.a1 - A.a0;
  if (sw >= TAU - 1e-9) return true;
  const dx = p[0] - A.c[0], dy = p[1] - A.c[1];
  if (Math.hypot(dx, dy) < 1e-12) return false;
  const t = a0of(Math.atan2(dy, dx) - A.a0);
  return t <= sw + 1e-9 || t >= TAU - 1e-9;
}
/** Where a line, a circle or another arc meets the arc: the circle's crossings kept inside the sweep(s). */
export function crossArc(g, o) {
  const A = arcOf(g);
  if (!A) return [];
  const oa = arcOf(o);
  const other = oa ? { c: oa.c, r: oa.r } : o;
  return crossCircle({ c: A.c, r: A.r }, other).filter((q) => inArc(A, q) && (!oa || inArc(oa, q)));
}
/** The rim point nearest p when inside the sweep, else the nearer end. */
export function onArc(g, p) {
  const A = arcOf(g);
  if (!A) return null;
  if (inArc(A, p)) return onCircle({ c: A.c, r: A.r }, p);
  const e = arcPoints(A);
  return Math.hypot(p[0] - e.start[0], p[1] - e.start[1]) <= Math.hypot(p[0] - e.end[0], p[1] - e.end[1]) ? e.start : e.end;
}
/** The arc as an OPEN polyline, a segment at least every 2 degrees. */
export function arcPolyline(g, perDeg = 2) {
  const A = arcOf(g);
  if (!A) return [];
  const n = Math.max(2, Math.ceil((A.a1 - A.a0) * 180 / Math.PI / Math.min(2, perDeg)) + 0), out = [];
  for (let i = 0; i <= n; i++) out.push(ptAt(A, A.a0 + (A.a1 - A.a0) * i / n));
  return out;
}
/** The arc through its three points with one of them ('start' | 'mid' | 'end') moved to `to`; null when that is no arc. */
export function arcBy(g, which, to) {
  const e = arcPoints(g);
  if (!e || !['start', 'mid', 'end'].includes(which) || !pt(to)) return null;
  const q = { ...e, [which]: [Number(to[0]), Number(to[1])] };
  return arcThrough(q.start, q.mid, q.end);
}
export const circleOf = (c, r) => (pt(c) && Number(r) > 0 && fin(Number(r)) ? { c: [Number(c[0]), Number(c[1])], r: Number(r) } : null);
/** The points where a circle meets a line { p, d } or another circle (none, one when they touch, two). */
export function crossCircle(ci, o) {
  const out = [];
  if (isCircle(o)) {
    const dx = o.c[0] - ci.c[0], dy = o.c[1] - ci.c[1], D = Math.hypot(dx, dy);
    if (D < 1e-9 || D > ci.r + o.r + 1e-9 || D < Math.abs(ci.r - o.r) - 1e-9) return out;
    const a = (ci.r * ci.r - o.r * o.r + D * D) / (2 * D), h = Math.sqrt(Math.max(0, ci.r * ci.r - a * a));
    const mx = ci.c[0] + dx * a / D, my = ci.c[1] + dy * a / D;
    out.push([mx - dy * h / D, my + dx * h / D]);
    if (h > 1e-9) out.push([mx + dy * h / D, my - dx * h / D]);
    return out;
  }
  const f = foot(o, ci.c), k = Math.hypot(f[0] - ci.c[0], f[1] - ci.c[1]);
  if (k > ci.r + 1e-9) return out;
  const h = Math.sqrt(Math.max(0, ci.r * ci.r - k * k));
  out.push([f[0] - o.d[0] * h, f[1] - o.d[1] * h]);
  if (h > 1e-9) out.push([f[0] + o.d[0] * h, f[1] + o.d[1] * h]);
  return out;
}
export function onCircle(ci, p) {
  const dx = p[0] - ci.c[0], dy = p[1] - ci.c[1], l = Math.hypot(dx, dy);
  return l < 1e-9 ? [ci.c[0] + ci.r, ci.c[1]] : [ci.c[0] + dx / l * ci.r, ci.c[1] + dy / l * ci.r];
}
export function radiusTo(ci, toward) { const r = Math.hypot(toward[0] - ci.c[0], toward[1] - ci.c[1]); return r > 1e-9 ? { ...ci, r } : ci; }
export function circlePolyline(ci, n = 360) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; out.push(i === n ? [ci.c[0] + ci.r, ci.c[1]] : [ci.c[0] + ci.r * Math.cos(a), ci.c[1] + ci.r * Math.sin(a)]); }
  return out;
}
/** The guide that halves the angle between two lines, on the side of `near`; the middle line of two parallel lines. */
export function bisector(l1, l2, near) {
  const A = lineOf(l1), B = lineOf(l2);
  if (!A || !B || !A.d || !B.d) return null;
  const den = A.d[0] * B.d[1] - A.d[1] * B.d[0];
  if (Math.abs(den) < 1e-9) {   // parallel: half way between
    const f = foot({ p: B.p, d: B.d }, A.p), gap = Math.hypot(f[0] - A.p[0], f[1] - A.p[1]);
    if (gap < 1e-6) return null;
    return through([(A.p[0] + f[0]) / 2, (A.p[1] + f[1]) / 2], A.d);
  }
  const X = cross({ p: A.p, d: A.d }, { p: B.p, d: B.d });
  if (!X) return null;
  const s = through(X, [A.d[0] + B.d[0], A.d[1] + B.d[1]]), m = through(X, [A.d[0] - B.d[0], A.d[1] - B.d[1]]);
  if (!pt(near)) return s;
  const v = norm([near[0] - X[0], near[1] - X[1]]);
  if (!v) return s;
  const al = v[0] * B.d[1] - v[1] * B.d[0], be = A.d[0] * v[1] - A.d[1] * v[0];   // v = al·d1 + be·d2 (over den): the same sign is the wedge d1..d2 or its opposite
  return al * be * den * den >= 0 ? s : m;
}

const VIEW_RE = /^(elevation|section):[A-Za-z0-9_$.-]{1,60}$/;
const v3 = (v) => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((n) => fin(Number(n)) && Math.abs(Number(n)) < 1e9);
function cleanFrame(f) {
  if (!f || !v3(f.o) || !v3(f.x) || !v3(f.y) || !v3(f.n)) return null;
  const u = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
  const x = u(f.x.map(Number)), y = u(f.y.map(Number)), n = u(f.n.map(Number));
  return x && y && n ? { o: f.o.slice(0, 3).map(Number), x, y, n } : null;
}
export const through = (p, d) => { const u = norm(d); return u && pt(p) ? { p: [Number(p[0]), Number(p[1])], d: u } : null; };
export const twoPoints = (a, b) => (pt(a) && pt(b) ? through(a, [b[0] - a[0], b[1] - a[1]]) : null);
export const level = (p) => through(p, [1, 0]);
export const upright = (p) => through(p, [0, 1]);
export const atAngle = (p, deg) => (fin(Number(deg)) ? through(p, [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)]) : null);
const lineOf = (l) => {
  if (l && l.p && l.d) return { p: l.p, d: norm(l.d), t: 0 };
  if (l && l.a && l.b) return { p: l.a, d: norm([l.b[0] - l.a[0], l.b[1] - l.a[1]]), t: Number(l.t) > 0 ? Number(l.t) : 0 };
  return null;
};
/** A line `distance` away from `line` on one side (+1 left of its direction, −1 right); from a wall's face when it has a thickness. */
export function parallel(line, distance, side = 1) {
  const L = lineOf(line), dist = Number(distance);
  if (!L || !L.d || !fin(dist) || dist < 0) return null;
  const n = [-L.d[1] * (side < 0 ? -1 : 1), L.d[0] * (side < 0 ? -1 : 1)], off = L.t / 2 + dist;
  return through([L.p[0] + n[0] * off, L.p[1] + n[1] * off], L.d);
}
export const side = (g, p) => { const c = g.d[0] * (p[1] - g.p[1]) - g.d[1] * (p[0] - g.p[0]); return Math.abs(c) < 1e-9 ? 0 : c > 0 ? 1 : -1; };
export const foot = (g, p) => { const s = (p[0] - g.p[0]) * g.d[0] + (p[1] - g.p[1]) * g.d[1]; return [g.p[0] + g.d[0] * s, g.p[1] + g.d[1] * s]; };

export function clip(g, rect) {
  if (isArc(g)) return Math.max(rect[0], rect[2]) < g.arc.c[0] - g.arc.r || Math.min(rect[0], rect[2]) > g.arc.c[0] + g.arc.r || Math.max(rect[1], rect[3]) < g.arc.c[1] - g.arc.r || Math.min(rect[1], rect[3]) > g.arc.c[1] + g.arc.r ? null : g;
  if (isCircle(g)) return Math.max(rect[0], rect[2]) < g.c[0] - g.r || Math.min(rect[0], rect[2]) > g.c[0] + g.r || Math.max(rect[1], rect[3]) < g.c[1] - g.r || Math.min(rect[1], rect[3]) > g.c[1] + g.r ? null : g;
  const [x0, y0, x1, y1] = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, q] of [[-g.d[0], g.p[0] - x0], [g.d[0], x1 - g.p[0]], [-g.d[1], g.p[1] - y0], [g.d[1], y1 - g.p[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r;
  }
  if (!(t0 <= t1) || !fin(t0) || !fin(t1)) return null;
  return [[g.p[0] + g.d[0] * t0, g.p[1] + g.d[1] * t0], [g.p[0] + g.d[0] * t1, g.p[1] + g.d[1] * t1]];
}

export const shown = (g, levelGuid) => g.scope === 'model' || (g.scope === 'level' && g.level === levelGuid);
export function snapLines(guides, levelGuid, span = SPAN) {
  const rings = guides.filter((g) => isCircle(g) && shown(g, levelGuid)).flatMap((g) => { const pl = circlePolyline(g); return pl.slice(1).map((b, i) => ({ a: pl[i], b, guide: g.id })); });
  const arcs = guides.filter((g) => isArc(g) && shown(g, levelGuid)).flatMap((g) => { const pl = arcPolyline(g); return pl.slice(1).map((b, i) => ({ a: pl[i], b, guide: g.id })); });
  return rings.concat(arcs, guides.filter((g) => isLine(g) && shown(g, levelGuid)).map((g) => ({ a: [g.p[0] - g.d[0] * span, g.p[1] - g.d[1] * span], b: [g.p[0] + g.d[0] * span, g.p[1] + g.d[1] * span], guide: g.id })));
}
export function nearest(p, guides, levelGuid, tol) {
  let best = null;
  for (const g of guides) {
    if (!shown(g, levelGuid)) continue;
    const d = isArc(g) ? Math.hypot(p[0] - onArc(g, p)[0], p[1] - onArc(g, p)[1]) : isCircle(g) ? Math.abs(Math.hypot(p[0] - g.c[0], p[1] - g.c[1]) - g.r) : Math.abs(g.d[0] * (p[1] - g.p[1]) - g.d[1] * (p[0] - g.p[0]));
    if (d <= tol && (!best || d < best.d)) best = { guide: g, d };
  }
  return best;
}
export function cross(a, b) {
  const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
  return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t];
}
export const moved = (g, dx, dy) => (isArc(g) ? { ...g, arc: { ...g.arc, c: [g.arc.c[0] + dx, g.arc.c[1] + dy] } } : isCircle(g) ? { ...g, c: [g.c[0] + dx, g.c[1] + dy] } : { ...g, p: [g.p[0] + dx, g.p[1] + dy] });
export function turned(g, about, deg) {
  if (isArc(g)) { const k = deg * Math.PI / 180, c = Math.cos(k), s = Math.sin(k), v = [g.arc.c[0] - about[0], g.arc.c[1] - about[1]]; return { ...g, arc: { ...g.arc, c: [about[0] + v[0] * c - v[1] * s, about[1] + v[0] * s + v[1] * c], a0: g.arc.a0 + k, a1: g.arc.a1 + k } }; }
  if (isCircle(g)) return g;
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), r = (v) => [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
  const q = r([g.p[0] - about[0], g.p[1] - about[1]]);
  return { ...g, p: [about[0] + q[0], about[1] + q[1]], d: norm(r(g.d)) };
}
export function offsetCopy(g, distance, sd = 1) {
  if (isArc(g) || isCircle(g)) return null;   // an arc or a circle has no parallel line: refused
  const o = parallel(g, distance, sd);
  return o ? { ...g, id: newId(), p: o.p, d: o.d } : null;
}

// ---- the style
export const DASH = { dash: [5, 4], dot: [1.5, 3.5], dashdot: [9, 3, 1.5, 3], solid: [] };
export const COLORS = ['#1f8fc4', '#2a9d6f', '#c2410c', '#a21caf', '#6b7280'];
export const DEFAULT_STYLE = { color: COLORS[0], dash: 'dash' };
export function cleanStyle(raw) {
  let s = raw;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
  const color = s && typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color.toLowerCase() : DEFAULT_STYLE.color;
  const dash = s && Object.prototype.hasOwnProperty.call(DASH, s.dash) ? s.dash : DEFAULT_STYLE.dash;
  return { color, dash };
}

// ---- sections and elevations
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A model guide of the plan in a view whose line is { o, right } (frameOf): an upright line at the x where it crosses that line. */
export function modelInView(g, F) {
  if (g.scope !== 'model' || !isLine(g) || !F?.o || !F.right) return null;
  const q = cross(g, { p: F.o, d: F.right });
  if (!q) return null;
  return { p: [q[0] * F.right[0] + q[1] * F.right[1], 0], d: [0, 1] };
}
/** What the view `key` (frame F) shows, in the view's axes: its own guides (editable) and the plan's model guides (upright, read only). */
export function viewGuides(list, key, F) {
  const out = [];
  for (const g of list) {
    if (g.scope === 'view' && g.view === key) out.push(isArc(g) ? { id: g.id, arc: true, c: g.arc.c, r: g.arc.r, a0: g.arc.a0, a1: g.arc.a1, own: true, g } : isCircle(g) ? { id: g.id, c: g.c, r: g.r, own: true, circle: true, g } : { id: g.id, p: g.p, d: g.d, own: true, g });
    else if (g.scope === 'model' && F && isLine(g)) { const m = modelInView(g, F); if (m) out.push({ id: g.id, p: m.p, d: m.d, own: false, g }); }
  }
  return out;
}
// ---- the work plane
/** A plane point as a model point. */
export const planeWorld = (f, p) => [f.o[0] + f.x[0] * p[0] + f.y[0] * p[1], f.o[1] + f.x[1] * p[0] + f.y[1] * p[1], f.o[2] + f.x[2] * p[0] + f.y[2] * p[1]];
export const samePlane = (a, b) => !!a && !!b && Math.abs(Math.abs(dot3(a.n, b.n)) - 1) < 1e-6 && Math.abs(dot3([b.o[0] - a.o[0], b.o[1] - a.o[1], b.o[2] - a.o[2]], a.n)) < 0.5;
/** The plane guides that lie on the plane F, in F's own axes (a guide drawn on the same plane from the other side still counts). */
export function planeGuides(list, F) {
  const out = [];
  for (const g of list) {
    if (g.scope !== 'plane' || !samePlane(g.plane, F)) continue;
    const a = planeWorld(g.plane, g.p), b = planeWorld(g.plane, [g.p[0] + g.d[0], g.p[1] + g.d[1]]);
    const loc = (w) => { const r = [w[0] - F.o[0], w[1] - F.o[1], w[2] - F.o[2]]; return [dot3(r, F.x), dot3(r, F.y)]; };
    const A = loc(a), B = loc(b), d = norm([B[0] - A[0], B[1] - A[1]]);
    if (d) out.push({ id: g.id, p: A, d, g });
  }
  return out;
}
/** A guide as the file keeps it, made on the plane F from { p, d } in F's axes. */
export const onPlane = (F, g) => ({ scope: 'plane', level: '', plane: { o: F.o.slice(0, 3), x: F.x.slice(0, 3), y: F.y.slice(0, 3), n: F.n.slice(0, 3) }, p: g.p, d: g.d });

// ---- snapping in a view, on a plane (the plan's own snap is snapLines)
export function snap2d(p, lines, tol) {
  let best = null;
  const near = lines.filter((l) => Math.abs(l.d[0] * (p[1] - l.p[1]) - l.d[1] * (p[0] - l.p[0])) <= tol * 4);
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const q = cross(near[i], near[j]);
    if (!q) continue;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= tol && (!best || d < best.d)) best = { p: q, kind: 'int', ids: [near[i].id, near[j].id], d };
  }
  if (best) return { p: best.p, kind: 'int', ids: best.ids };
  for (const l of near) {
    const d = Math.abs(l.d[0] * (p[1] - l.p[1]) - l.d[1] * (p[0] - l.p[0]));
    if (d <= tol && (!best || d < best.d)) best = { p: foot(l, p), kind: 'on', ids: [l.id], d };
  }
  return best ? { p: best.p, kind: 'on', ids: best.ids } : null;
}
/** A view's snap with circle guides (MW.606): crossings (line x line, line x circle, circle x circle) and centers first, then a line, then the rim. rings = [{ c, r }]. */
export function snapView(p, lines, rings, tol, arcs = []) {
  if ((!rings || !rings.length) && !arcs.length) return snap2d(p, lines, tol);
  rings = rings || [];
  let best = null;
  const take = (q, kind) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= tol && (!best || d < best.d)) best = { p: q, kind, d }; };
  for (let i = 0; i < rings.length; i++) {
    take(rings[i].c, 'center');
    for (const l of lines) for (const q of crossCircle(rings[i], l)) take(q, 'int');
    for (let j = i + 1; j < rings.length; j++) for (const q of crossCircle(rings[i], rings[j])) take(q, 'int');
  }
  for (let i = 0; i < arcs.length; i++) {
    const e = arcPoints(arcs[i]);
    take(arcs[i].c, 'center'); take(e.start, 'end'); take(e.end, 'end'); take(e.mid, 'mid');
    for (const l of lines) for (const q of crossArc(arcs[i], l)) take(q, 'int');
    for (const c of rings) for (const q of crossArc(arcs[i], c)) take(q, 'int');
    for (let j = i + 1; j < arcs.length; j++) for (const q of crossArc(arcs[i], arcs[j])) take(q, 'int');
  }
  const ln = snap2d(p, lines, tol);
  if (ln && ln.kind === 'int') return { p: ln.p, kind: 'int', ids: ln.ids };
  if (best) return { p: best.p, kind: best.kind, ids: [] };
  if (ln) return ln;
  let rim = null;
  for (const c of rings) { const d = Math.abs(Math.hypot(p[0] - c.c[0], p[1] - c.c[1]) - c.r); if (d <= tol && (!rim || d < rim.d)) rim = { p: onCircle(c, p), d }; }
  for (const a of arcs) { const q = onArc(a, p), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= tol && (!rim || d < rim.d)) rim = { p: q, d }; }
  return rim ? { p: rim.p, kind: 'on', ids: [] } : null;
}
export function targetsOf(lines) {
  const xs = [], ys = [];
  for (const l of lines) { if (Math.abs(l.d[0]) < 1e-9) xs.push(l.p[0]); else if (Math.abs(l.d[1]) < 1e-9) ys.push(l.p[1]); }
  return { xs, ys };
}

// ---- grips
export const gripsOf = (g, reach) => (isArc(g) ? { at: [g.arc.c[0], g.arc.c[1]], turn: arcPoints(g).mid } : isCircle(g) ? { at: [g.c[0], g.c[1]], turn: [g.c[0] + g.r, g.c[1]] } : { at: [g.p[0], g.p[1]], turn: [g.p[0] + g.d[0] * reach, g.p[1] + g.d[1] * reach] });
/** The guide turned about its point to point at `toward`; with snapDeg the angle goes to a multiple of it when within 2 degrees. */
export function turnedTo(g, toward, snapDeg = 0) {
  const dx = toward[0] - g.p[0], dy = toward[1] - g.p[1];
  if (Math.hypot(dx, dy) < 1e-9) return g;
  let a = Math.atan2(dy, dx) * 180 / Math.PI;
  if (snapDeg > 0) { const r = Math.round(a / snapDeg) * snapDeg; if (Math.abs(r - a) <= 2) a = r; }
  return { ...g, d: [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)] };
}

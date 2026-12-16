/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-spline.js — the smooth curve of a drafting spline (MW.660). No DOM, no imports:
 * node bin/test-bimcraft-drafting.mjs runs it. Plan millimeters.
 *
 * A spline is made from the points a person placed, in one of two modes:
 *   'control'  the points are the control points of a uniform cubic B-spline (an open one starts and ends on its end points)
 *   'through'  the curve passes through every point: a cubic spline with centripetal parameters, curvature zero at the free ends
 * and may be closed (a cut piece is 'exact': see MW.717 below). Either way the result is ONE clamped B-spline { degree, ctrl, knots }, so drawing, IFC, DXF and Convert all
 * read the same exact curve.
 *
 *   splineCurve({ mode, pts, closed }) → { degree, ctrl, knots } | null     evalCurve(curve, u) → [x, y]
 *   sampleCurve(curve, tol) → { pts, us }     chords that stay within tol of the curve
 *   curvePieces(curve, spacing) → [[x, y]…]   equal pieces no longer than spacing, measured along the curve, ends on it
 *   spanMids({ mode, pts, closed }) → [{ p, after }]   where a new point can be pulled out, one between each pair
 *
 * MW.717, cutting a curve where it lies (exact: knot insertion, so no point of the curve moves). A third mode 'exact' keeps
 * { degree, ctrl, knots } as the definition of a cut piece:
 *   subCurve(curve, u0, u1) → curve          the part between two parameters (u0 < u1), clamped
 *   splitAt(curve, u) → [curve, curve] | null            two pieces; null at (or within 1e-6 of) an end
 *   openAt(curve, u) → curve                 a closed curve (ends meet) started again at u
 *   between(curve, u0, u1) → curve           on a closed curve, from u0 forward to u1 (over the start when u1 <= u0)
 *   curveLength(curve, u0, u1) · paramNear(curve, p) → u · intersectSpline(curve, edge) → [{ u, p, v }] sorted by u
 *       edge = { a, b } (v along a→b, may lie outside 0…1), { c, r, a0, a1 } (radians) or another curve
 */
export const SPLINE_MODES = ['control', 'through'];
export const MAX_SPLINE_POINTS = 200, MAX_PIECES = 5000, MAX_EXACT_CTRL = 1000;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The knot span k with knots[k] <= u < knots[k + 1] (the last span for the end). */
function spanOf(knots, degree, n, u) {
  let lo = degree, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (knots[m] <= u) lo = m; else hi = m - 1; }
  return lo;
}
/** de Boor with one parameter per level (all the same = the point on the curve; mixed = a blossom value, for re-expressing a span). */
function deBoor({ degree: p, ctrl, knots }, k, args) {
  const d = [];
  for (let j = 0; j <= p; j++) d.push([ctrl[k - p + j][0], ctrl[k - p + j][1]]);
  for (let r = 1; r <= p; r++) {
    const u = args[r - 1];
    for (let j = p; j >= r; j--) {
      const i = k - p + j, den = knots[i + p - r + 1] - knots[i], a = den > 0 ? (u - knots[i]) / den : 0;
      d[j][0] = (1 - a) * d[j - 1][0] + a * d[j][0];
      d[j][1] = (1 - a) * d[j - 1][1] + a * d[j][1];
    }
  }
  return d[p];
}
export function evalCurve(c, u) {
  const k = spanOf(c.knots, c.degree, c.ctrl.length, u);
  return deBoor(c, k, new Array(c.degree).fill(u));
}
/** The values of the degree+1 basis functions that are not zero at u (in span k), for d = 0, 1 or 2 derivatives. */
function basis(knots, p, k, u, deriv = 0) {
  const at = (deg, i) => {   // B(i, deg)(u)
    if (deg === 0) return i === k ? 1 : 0;
    const d1 = knots[i + deg] - knots[i], d2 = knots[i + deg + 1] - knots[i + 1];
    return (d1 > 0 ? (u - knots[i]) / d1 * at(deg - 1, i) : 0) + (d2 > 0 ? (knots[i + deg + 1] - u) / d2 * at(deg - 1, i + 1) : 0);
  };
  const der = (order, deg, i) => {
    if (!order) return at(deg, i);
    const d1 = knots[i + deg] - knots[i], d2 = knots[i + deg + 1] - knots[i + 1];
    return deg * ((d1 > 0 ? der(order - 1, deg - 1, i) / d1 : 0) - (d2 > 0 ? der(order - 1, deg - 1, i + 1) / d2 : 0));
  };
  const out = [];
  for (let j = 0; j <= p; j++) out.push(der(deriv, p, k - p + j));
  return out;
}
/** Dense Gauss elimination with row pivoting: A x = b for x and y at once. null when singular. */
function solve(A, b) {
  const n = A.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[best][c])) best = r;
    if (!(Math.abs(A[best][c]) > 1e-12)) return null;
    [A[c], A[best]] = [A[best], A[c]];
    [b[c], b[best]] = [b[best], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] = [b[r][0] - f * b[c][0], b[r][1] - f * b[c][1]];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let sx = b[r][0], sy = b[r][1];
    for (let k = r + 1; k < n; k++) { sx -= A[r][k] * x[k][0]; sy -= A[r][k] * x[k][1]; }
    x[r] = [sx / A[r][r], sy / A[r][r]];
  }
  return x;
}
/** Centripetal parameters: each step the square root of the chord. */
function params(pts) {
  const t = [0];
  for (let i = 1; i < pts.length; i++) t.push(t[i - 1] + Math.sqrt(dist(pts[i - 1], pts[i])));
  return t;
}
const clampedUniform = (n, p) => {
  const knots = [];
  for (let i = 0; i < n + p + 1; i++) knots.push(Math.max(0, Math.min(n - p, i - p)));
  return knots;
};

/** A periodic cubic B-spline (control points q, breaks t0 … tn with tn = one period) re-expressed as a clamped one. */
function clampPeriodic(q, t) {
  const n = q.length, T = t[n] - t[0], at = (i) => t[((i % n) + n) % n] + Math.floor(i / n) * T;
  const knots = [];
  for (let i = -3; i <= n + 3; i++) knots.push(at(i));
  const wide = { degree: 3, ctrl: [...q, q[0], q[1], q[2]], knots };
  const ctrl = [], out = [t[0], t[0], t[0], t[0]];
  for (let s = 0; s < n; s++) {
    const a = t[s], b = t[s + 1], k = s + 3;
    if (!s) ctrl.push(deBoor(wide, k, [a, a, a]));
    ctrl.push(deBoor(wide, k, [a, a, b]), deBoor(wide, k, [a, b, b]), deBoor(wide, k, [b, b, b]));
    out.push(b, b, b);
  }
  out.push(t[n]);
  return { degree: 3, ctrl, knots: out };
}

function controlCurve(P, closed) {
  const n = P.length;
  if (closed) return clampPeriodic(P, Array.from({ length: n + 1 }, (_, i) => i));
  const p = Math.min(3, n - 1);
  return { degree: p, ctrl: P.map((q) => [q[0], q[1]]), knots: clampedUniform(n, p) };
}

function throughCurve(P, closed) {
  const n = P.length;
  if (!closed) {
    if (n === 2) return { degree: 1, ctrl: [P[0].slice(), P[1].slice()], knots: [0, 0, 1, 1] };
    const t = params(P), m = n + 2, end = t[n - 1];
    const knots = [0, 0, 0, ...t, end, end, end];
    const A = [], b = [];
    const row = (u, deriv, value) => {
      const k = spanOf(knots, 3, m, u), N = basis(knots, 3, k, u, deriv), r = new Array(m).fill(0);
      for (let j = 0; j <= 3; j++) r[k - 3 + j] = N[j];
      A.push(r); b.push(value);
    };
    row(0, 0, P[0]);
    row(0, 2, [0, 0]);
    for (let i = 1; i < n - 1; i++) row(t[i], 0, P[i]);
    row(end, 2, [0, 0]);
    row(end, 0, P[n - 1]);
    const ctrl = solve(A, b);
    return ctrl ? { degree: 3, ctrl, knots } : null;
  }
  const t = params([...P, P[0]]), T = t[n], at = (i) => t[((i % n) + n) % n] + Math.floor(i / n) * T;
  const knots = [];
  for (let i = -3; i <= n + 3; i++) knots.push(at(i));
  // the curve at break s (span index s + 3) uses control points s, s + 1, s + 2 (indices round the loop)
  const A = [], b = [];
  for (let s = 0; s < n; s++) {
    const N = basis(knots, 3, s + 3, t[s]), r = new Array(n).fill(0);
    for (let j = 0; j <= 3; j++) r[(s + j) % n] += N[j];
    A.push(r); b.push(P[s]);
  }
  const q = solve(A, b);
  return q ? clampPeriodic(q, t) : null;
}

/** MW.717: the curve an 'exact' spline keeps, checked (degree 1 to 3, one clamped knot vector); null when it is damaged. */
export function exactCurve(degree, ctrl, knots) {
  const p = degree, n = (ctrl || []).length;
  if (!(Number.isInteger(p) && p >= 1 && p <= 3 && n > p && n <= MAX_EXACT_CTRL) || !Array.isArray(knots) || knots.length !== n + p + 1) return null;
  if (!ctrl.every((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1])) || !knots.every((k, i) => Number.isFinite(k) && (!i || k >= knots[i - 1]))) return null;
  if (!(knots[n] > knots[p]) || knots[0] !== knots[p] || knots[n] !== knots[n + p]) return null;
  for (let i = 1; i < n; i++) if (knots[i + p] <= knots[i]) return null;   // no control point without a span of its own
  return { degree: p, ctrl: ctrl.map((q) => [q[0], q[1]]), knots: knots.slice() };
}

export function splineCurve({ mode = 'control', pts, closed = false, deg, knots } = {}) {
  if (mode === 'exact') return exactCurve(deg, pts, knots);
  const P = (pts || []).filter((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1]));
  if (P.length < 2 || P.length > MAX_SPLINE_POINTS) return null;
  const shut = !!closed && P.length >= 3;
  return mode === 'through' ? throughCurve(P, shut) : controlCurve(P, shut);
}

const offChord = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const k = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy);
};
export function sampleCurve(c, tol = 0.1) {
  const breaks = [...new Set(c.knots.slice(c.degree, c.ctrl.length + 1))];
  const pts = [evalCurve(c, breaks[0])], us = [breaks[0]];
  const cut = (u0, p0, u1, p1, depth) => {
    const um = (u0 + u1) / 2, pm = evalCurve(c, um);
    const flat = [evalCurve(c, (u0 + um) / 2), pm, evalCurve(c, (um + u1) / 2)].every((p) => offChord(p, p0, p1) <= tol);
    if ((flat && depth >= 2) || depth >= 9) { pts.push(p1); us.push(u1); return; }
    cut(u0, p0, um, pm, depth + 1);
    cut(um, pm, u1, p1, depth + 1);
  };
  for (let i = 0; i + 1 < breaks.length; i++) cut(breaks[i], pts[pts.length - 1], breaks[i + 1], evalCurve(c, breaks[i + 1]), 0);
  return { pts, us };
}

export function curvePieces(c, spacing) {
  if (!(spacing > 0)) return null;
  const { pts, us } = sampleCurve(c, Math.min(0.01, spacing / 100));
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + dist(pts[i - 1], pts[i]));
  const L = s[s.length - 1], n = Math.ceil(L / spacing - 1e-9);
  if (!(n >= 1) || n > MAX_PIECES) return null;
  const out = [pts[0]];
  for (let i = 1, j = 1; i < n; i++) {
    const want = L * i / n;
    while (j < s.length - 1 && s[j] < want) j++;
    const k = (want - s[j - 1]) / (s[j] - s[j - 1] || 1);
    out.push(evalCurve(c, us[j - 1] + (us[j] - us[j - 1]) * k));   // on the curve itself, not on the chord
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function spanMids({ mode, pts, closed }) {
  const n = pts.length, spans = closed && n >= 3 ? n : n - 1, out = [];
  const c = mode === 'through' ? splineCurve({ mode, pts, closed }) : null;
  const t = c ? params(closed && n >= 3 ? [...pts, pts[0]] : pts) : null;
  for (let i = 0; i < spans; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    // through points: the middle of the curve's own span; control points: the middle of the control polygon's side
    const p = c && c.degree === 3 ? evalCurve(c, (t[i] + t[i + 1]) / 2) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    out.push({ p, after: i });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ MW.717 cutting a curve
const range = (c) => [c.knots[c.degree], c.knots[c.ctrl.length]];
const snapGap = (c) => { const [a, b] = range(c); return 1e-9 * Math.max(1, b - a); };
/** A parameter taken onto a knot when it is within rounding of one. */
const onKnot = (c, u) => { const g = snapGap(c), k = c.knots.find((x) => Math.abs(x - u) <= g); return k === undefined ? u : k; };
const multOf = (knots, u) => knots.reduce((n, k) => n + (k === u ? 1 : 0), 0);

/** Boehm: the knot u once more; the curve does not change. */
function insertKnot({ degree: p, ctrl, knots }, u) {
  let k = 0;
  while (k + 1 < knots.length && knots[k + 1] <= u) k++;
  const Q = [];
  for (let i = 0; i <= ctrl.length; i++) {
    if (i <= k - p) Q.push(ctrl[i].slice());
    else if (i > k) Q.push(ctrl[i - 1].slice());
    else {
      const a = (u - knots[i]) / (knots[i + p] - knots[i]);
      Q.push([(1 - a) * ctrl[i - 1][0] + a * ctrl[i][0], (1 - a) * ctrl[i - 1][1] + a * ctrl[i][1]]);
    }
  }
  return { degree: p, ctrl: Q, knots: [...knots.slice(0, k + 1), u, ...knots.slice(k + 1)] };
}

/** One occurrence of the interior knot u taken out, only where the curve stays the same (within tol mm); else null. */
function removeKnot({ degree: p, ctrl, knots }, u, tol) {
  const s = multOf(knots, u);
  let r = knots.lastIndexOf(u);
  if (!s || s > p || r <= p || r >= ctrl.length) return null;
  const first = r - p, last = r - s, off = first - 1, temp = new Array(last - off + 2);
  temp[0] = ctrl[off]; temp[last + 1 - off] = ctrl[last + 1];
  let i = first, j = last, ii = 1, jj = last - off;
  while (j - i > 0) {
    const ai = (u - knots[i]) / (knots[i + p + 1] - knots[i]), aj = (u - knots[j]) / (knots[j + p + 1] - knots[j]);
    if (!(ai > 0) || !(aj < 1)) return null;
    temp[ii] = [(ctrl[i][0] - (1 - ai) * temp[ii - 1][0]) / ai, (ctrl[i][1] - (1 - ai) * temp[ii - 1][1]) / ai];
    temp[jj] = [(ctrl[j][0] - aj * temp[jj + 1][0]) / (1 - aj), (ctrl[j][1] - aj * temp[jj + 1][1]) / (1 - aj)];
    i++; ii++; j--; jj--;
  }
  if (j - i < 0) { if (dist(temp[ii - 1], temp[jj + 1]) > tol) return null; }
  else {
    const ai = (u - knots[i]) / (knots[i + p + 1] - knots[i]), a = temp[ii + 1], b = temp[ii - 1];
    if (dist(ctrl[i], [ai * a[0] + (1 - ai) * b[0], ai * a[1] + (1 - ai) * b[1]]) > tol) return null;
  }
  const P = ctrl.slice();
  for (i = first, j = last; j - i > 0; i++, j--) { P[i] = temp[i - off]; P[j] = temp[j - off]; }
  P.splice(Math.floor((2 * r - s - p) / 2), 1);
  return { degree: p, ctrl: P, knots: [...knots.slice(0, r), ...knots.slice(r + 1)] };
}
/** Knots the curve does not need (left over from clamping a closed curve) taken out, so a piece has few control points. */
function tidy(c) {
  for (const u of [...new Set(c.knots.slice(c.degree + 1, c.ctrl.length))]) {
    for (let next; multOf(c.knots, u) && (next = removeKnot(c, u, 1e-7));) c = next;
  }
  return c;
}
/** Knots from 0, so numbers stay small however often a curve is cut. */
const fromZero = (c) => ({ degree: c.degree, ctrl: c.ctrl, knots: c.knots.map((k) => k - c.knots[0]) });

function rawSub(c, u0, u1) {
  const p = c.degree;
  let w = c;
  u0 = onKnot(c, u0); u1 = onKnot(c, u1);
  for (const u of [u0, u1]) for (let m = multOf(w.knots, u); m < p; m++) w = insertKnot(w, u);
  let k0 = 0;
  while (k0 + 1 < w.knots.length && w.knots[k0 + 1] <= u0) k0++;   // the last copy of u0
  const k1 = w.knots.indexOf(u1);                                   // the first copy of u1
  return { degree: p, ctrl: w.ctrl.slice(k0 - p, k1).map((q) => q.slice()), knots: [u0, ...w.knots.slice(k0 - p + 1, k1 + p), u1].map((k, i, a) => (i <= p ? u0 : i >= a.length - p - 1 ? u1 : k)) };
}
export function subCurve(c, u0, u1) {
  const [lo, hi] = range(c), a = Math.max(lo, u0), b = Math.min(hi, u1);
  return b - a > snapGap(c) ? fromZero(tidy(rawSub(c, a, b))) : null;
}
export function splitAt(c, u) {
  const [lo, hi] = range(c);
  if (!(u - lo > 1e-6 && hi - u > 1e-6)) return null;
  const a = subCurve(c, lo, u), b = subCurve(c, u, hi);
  return a && b ? [a, b] : null;
}
/** Two clamped curves of one degree, the second starting where the first ends, as one. */
function join(a, b) {
  const p = a.degree, end = a.knots[a.knots.length - 1], shift = end - b.knots[0];
  return { degree: p, ctrl: [...a.ctrl, ...b.ctrl.slice(1)], knots: [...a.knots.slice(0, -1), ...b.knots.slice(p + 1).map((k) => k + shift)] };
}
export function between(c, u0, u1) {
  const [lo, hi] = range(c), g = snapGap(c);
  if (u1 - u0 > g) return subCurve(c, u0, u1);
  if (hi - u0 <= g) return subCurve(c, lo, u1);
  if (u1 - lo <= g) return subCurve(c, u0, u1 - u0 > g ? u1 : hi);
  return fromZero(tidy(join(rawSub(c, u0, hi), rawSub(c, lo, u1))));
}
export function openAt(c, u) {
  const [lo, hi] = range(c), g = snapGap(c);
  if (u - lo <= g || hi - u <= g) return fromZero(c);
  return fromZero(tidy(join(rawSub(c, u, hi), rawSub(c, lo, u))));
}

/** The length of the curve between two parameters, from chords fine enough for a cut's own checks. */
export function curveLength(c, u0, u1) {
  const [lo, hi] = range(c), { us } = sampleCurve(c, 0.01);
  if (u1 < u0) return curveLength(c, u0, hi) + curveLength(c, lo, u1);
  let prev = evalCurve(c, u0), L = 0;
  for (const u of [...us.filter((x) => x > u0 && x < u1), u1]) { const q = evalCurve(c, u); L += dist(prev, q); prev = q; }
  return L;
}
/** The parameter of the point of the curve nearest p. */
export function paramNear(c, p) {
  const { us } = sampleCurve(c, 0.1), d = (u) => dist(evalCurve(c, u), p);
  let best = 0, bd = Infinity;
  us.forEach((u, i) => { const v = d(u); if (v < bd) { bd = v; best = i; } });
  // the nearest chord may not hold the nearest sample: search both chords beside it
  let lo = us[Math.max(0, best - 1)], hi = us[Math.min(us.length - 1, best + 1)];
  const g = (Math.sqrt(5) - 1) / 2;
  let a = hi - g * (hi - lo), b = lo + g * (hi - lo), da = d(a), db = d(b);
  for (let k = 0; k < 90 && hi - lo > 1e-12; k++) {
    if (da < db) { hi = b; b = a; db = da; a = hi - g * (hi - lo); da = d(a); }
    else { lo = a; a = b; da = db; b = lo + g * (hi - lo); db = d(b); }
  }
  const u = (lo + hi) / 2;
  return d(u) <= bd ? u : us[best];
}

/** Where the curve crosses an edge. Candidates come from the chords; each is closed in on the true curve to 1e-9 or better. */
export function intersectSpline(c, edge) {
  const [lo, hi] = range(c), { pts, us } = sampleCurve(c, 0.05), out = [];
  // the signed distance of a point from the edge's carrier (0 on it), and where along the edge it is
  let side, along;
  if (edge.a) {
    const dx = edge.b[0] - edge.a[0], dy = edge.b[1] - edge.a[1], L = Math.hypot(dx, dy);
    if (!(L > 0)) return out;
    side = (q) => ((q[0] - edge.a[0]) * -dy + (q[1] - edge.a[1]) * dx) / L;
    along = (q) => ((q[0] - edge.a[0]) * dx + (q[1] - edge.a[1]) * dy) / (L * L);
  } else if (edge.r !== undefined) {
    side = (q) => Math.hypot(q[0] - edge.c[0], q[1] - edge.c[1]) - edge.r;
    const T = 2 * Math.PI, sweep = edge.a1 - edge.a0;
    along = (q) => { let v = (Math.atan2(q[1] - edge.c[1], q[0] - edge.c[0]) - edge.a0) % T; if (v < -1e-12) v += T; return v / (sweep || T); };
  } else {
    const o = sampleCurve(edge, 0.05).pts;
    for (let i = 0; i + 1 < o.length; i++) {
      for (const h of intersectSpline(c, { a: o[i], b: o[i + 1] })) {
        if (h.v < -1e-9 || h.v > 1 + 1e-9) continue;
        // the chord of the other curve only finds the place: move onto that curve itself
        let u = h.u, w = paramNear(edge, h.p);
        for (let k = 0; k < 40; k++) { const q = evalCurve(edge, w), nu = paramNear(c, q), p = evalCurve(c, nu); w = paramNear(edge, p); if (Math.abs(nu - u) < 1e-12) break; u = nu; }
        const p = evalCurve(c, u);
        if (dist(p, evalCurve(edge, w)) < 1e-4 && !out.some((x) => dist(x.p, p) < 0.01)) out.push({ u, p, v: w });
      }
    }
    return out.sort((a, b) => a.u - b.u);
  }
  const add = (u) => {
    const p = evalCurve(c, u);
    if (!out.some((x) => dist(x.p, p) < 1e-6 && Math.abs(x.u - u) < (hi - lo) / 2)) out.push({ u, p, v: along(p) });
  };
  const f = (u) => side(evalCurve(c, u));
  let f0 = side(pts[0]);
  if (Math.abs(f0) <= 1e-9) add(us[0]);
  for (let i = 1; i < pts.length; i++) {
    const f1 = side(pts[i]);
    if (Math.abs(f1) <= 1e-9) add(us[i]);
    else if (Math.abs(f0) > 1e-9 && (f0 < 0) !== (f1 < 0)) {
      let a = us[i - 1], b = us[i], fa = f0;
      for (let k = 0; k < 80 && b - a > 1e-14 * Math.max(1, hi - lo); k++) {
        const m = (a + b) / 2, fm = f(m);
        if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m;
      }
      add((a + b) / 2);
    }
    f0 = f1;
  }
  return out.sort((a, b) => a.u - b.u);
}

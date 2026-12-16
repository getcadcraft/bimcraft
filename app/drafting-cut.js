/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-cut.js — what Trim and Break leave of a drafting spline or polyline (MW.717). No DOM: node bin/test-bimcraft-drafting.mjs
 * runs it. Plan millimeters. The ops that write the pieces are drafting.js cutDrafting.
 *
 *   shapeOf(item) → a cut shape for a drafting item from readDrafting (kind 'spline' or 'lines'):
 *       { closed, lo, hi, near(p) → u, at(u) → [x, y], length(u0, u1), cross(a, b) → [{ u, v }], piece(u0, u1), open(u) }
 *       u is the curve's parameter (a spline) or the length along the path (a polyline); piece(u0, u1) runs forward from u0 to u1
 *       (over the start of a closed one when u1 <= u0); each piece is { curve } or { pts }. along(mm) → u that far along from the start.
 *   trimPlan(shape, edge, click) → { pieces, removed: [u0, u1] } | { error }   edge = a line element { pts, t }. The part clicked,
 *       between the crossings on each side of the click, is cut away; the rest is kept. A closed shape opens at the first cut.
 *   breakPlan(shape, u1, u2 = null, keep = null) → { pieces } | { error }   one point splits an open shape and opens a closed one;
 *       two points take out what lies between them. On a closed shape `keep` (a parameter) names the side kept, else the longer.
 * Errors (lang keys): model.err.spline.extend (Trim meets nothing: a spline is not lengthened), line.err.split.end, model.err.trim.short.
 */
import { evalCurve, between, openAt, paramNear, intersectSpline, curveLength } from './drafting-spline.js';

/** A piece under this is no piece (mm). */
const SHORT = 0.5;
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

function curveShape(curve, closed) {
  const lo = curve.knots[curve.degree], hi = curve.knots[curve.ctrl.length];
  return {
    closed, lo, hi,
    near: (p) => paramNear(curve, p),
    at: (u) => evalCurve(curve, u),
    length: (u0, u1) => curveLength(curve, u0, u1),
    along(mm) {
      let a = lo, b = hi;
      for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (curveLength(curve, lo, m) < mm) a = m; else b = m; }
      return (a + b) / 2;
    },
    cross: (a, b) => intersectSpline(curve, { a, b }),
    piece: (u0, u1) => ({ curve: between(curve, u0, u1) }),
    open: (u) => ({ curve: openAt(curve, u) }),
  };
}

function pathShape(pts, closed) {
  const P = closed ? [...pts, pts[0]] : pts, s = [0];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + dist(P[i - 1], P[i]));
  const L = s[s.length - 1];
  const at = (u) => {
    let i = 1;
    while (i < P.length - 1 && s[i] < u) i++;
    const k = Math.max(0, Math.min(1, (u - s[i - 1]) / (s[i] - s[i - 1] || 1)));
    return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k];
  };
  const run = (u0, u1) => [at(u0), ...P.filter((_, i) => s[i] > u0 + SHORT && s[i] < u1 - SHORT), at(u1)];
  const whole = (u0, u1) => (u1 > u0 ? run(u0, u1) : [...run(u0, L), ...run(0, u1).slice(1)]);
  return {
    closed, lo: 0, hi: L, at,
    along: (mm) => Math.max(0, Math.min(L, mm)),
    near(p) {
      let best = 0, bd = Infinity;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], dx = P[i][0] - a[0], dy = P[i][1] - a[1], L2 = dx * dx + dy * dy;
        const k = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
        const d = dist(p, [a[0] + dx * k, a[1] + dy * k]);
        if (d < bd) { bd = d; best = s[i - 1] + (s[i] - s[i - 1]) * k; }
      }
      return best;
    },
    length: (u0, u1) => (u1 >= u0 ? u1 - u0 : L - u0 + u1),
    cross: () => [],   // Trim cuts a polyline along its own path (model-trim.js trimPath)
    piece: (u0, u1) => ({ pts: whole(u0, u1) }),
    open: (u) => ({ pts: u > SHORT && u < L - SHORT ? whole(u, u) : P.slice() }),
  };
}

export function shapeOf(d) {
  if (d.kind === 'spline') return d.curve ? curveShape(d.curve, d.closed) : null;
  return d.kind === 'lines' && d.pts.length >= 2 ? pathShape(d.pts, d.closed) : null;
}

/** Every place the shape meets the edge, by parameter; a closed shape's start and end are one place. */
function crossings(shape, edge) {
  const out = [], E = edge.pts;
  for (let i = 0; i + 1 < E.length; i++) {
    const L = dist(E[i], E[i + 1]);
    if (L < 1) continue;
    const slack = (edge.t || 0) / 2 / L;
    for (const h of shape.cross(E[i], E[i + 1])) {
      if (h.v < -slack - 1e-9 || h.v > 1 + slack + 1e-9) continue;
      const u = shape.closed && shape.hi - h.u <= 1e-6 * (shape.hi - shape.lo) ? shape.lo : h.u;
      if (!out.some((x) => dist(shape.at(x), shape.at(u)) < 1e-3 && Math.abs(x - u) < 1e-6 * (shape.hi - shape.lo))) out.push(u);
    }
  }
  return out.sort((a, b) => a - b);
}

export function trimPlan(shape, edge, click) {
  if (edge.bulge) return { error: 'comforts.err.curvedtrim' };
  const at = shape.near(click);
  let X = crossings(shape, edge);
  if (!shape.closed) {
    X = X.filter((u) => shape.length(shape.lo, u) >= SHORT && shape.length(u, shape.hi) >= SHORT);   // a touch at an end cuts nothing
    if (!X.length) return { error: 'model.err.spline.extend' };
    const left = X.filter((u) => u <= at).pop() ?? null, right = X.find((u) => u > at) ?? null;
    const pieces = [];
    if (left !== null) pieces.push(shape.piece(shape.lo, left));
    if (right !== null) pieces.push(shape.piece(right, shape.hi));
    return { pieces, removed: [left ?? shape.lo, right ?? shape.hi] };
  }
  if (!X.length) return { error: 'model.err.spline.extend' };
  if (X.length === 1) return { pieces: [shape.open(X[0])], removed: [X[0], X[0]] };
  const left = X.filter((u) => u <= at).pop() ?? X[X.length - 1], right = X.find((u) => u > at) ?? X[0];
  if (shape.length(right, left) < SHORT) return { error: 'model.err.trim.short' };
  return { pieces: [shape.piece(right, left)], removed: [left, right] };
}

export function breakPlan(shape, u1, u2 = null, keep = null) {
  let a = u1, b = u2;
  if (b !== null && shape.length(Math.min(a, b), Math.max(a, b)) < SHORT) b = null;   // the same place twice is one point
  if (b !== null && shape.closed && shape.length(Math.max(a, b), Math.min(a, b)) < SHORT) b = null;
  if (shape.closed) {
    if (b === null) return { pieces: [shape.open(a)] };
    const one = [a, b], two = [b, a];
    let side;
    if (keep !== null) side = (a < b ? keep > a && keep < b : keep > a || keep < b) ? one : two;
    else side = shape.length(a, b) >= shape.length(b, a) ? one : two;
    return { pieces: [shape.piece(side[0], side[1])] };
  }
  if (b === null) {
    if (shape.length(shape.lo, a) < SHORT || shape.length(a, shape.hi) < SHORT) return { error: 'line.err.split.end' };
    return { pieces: [shape.piece(shape.lo, a), shape.piece(a, shape.hi)] };
  }
  if (a > b) [a, b] = [b, a];
  const pieces = [];
  if (shape.length(shape.lo, a) >= SHORT) pieces.push(shape.piece(shape.lo, a));
  if (shape.length(b, shape.hi) >= SHORT) pieces.push(shape.piece(b, shape.hi));
  return pieces.length ? { pieces } : { error: 'model.err.trim.short' };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-floor-edit.js — reshaping a floor by outline (0.12.1 DOME.13, lane floorgrips). The corner and edge grips of
 * floor-grips-ui.js end in one op here; the outline maths are plain functions (no DOM, no model) tested by
 * `node bin/test-bimcraft.mjs --draw06 --only df18`. Plan millimetres, the points of CadCraft_DrawnFloor (straight edges only: a drawn
 * floor stores corners, not arcs, so there are no curved edges to edit).
 *
 *   moveCorner(pts, i, to) → pts          corner i goes to `to`; the two edges meeting there follow
 *   moveEdge(pts, i, by) → pts            edge i (corner i to i+1) moves parallel to itself by the part of `by` along its normal;
 *                                         the edges beside it stretch (their own lines are cut by the moved line); two parallel
 *                                         neighbours (a collinear run) just travel with it
 *   addCorner(pts, i, at) → pts           a new corner after corner i, at `at` (the middle of the edge when not given)
 *   removeCorner(pts, i) → pts | null     null when only three corners are left
 *   simplify(pts, tol) → pts              Douglas–Peucker on the closed outline: every dropped corner lies within tol of the new edge
 *   outlineProblem(next, prev, holes) → lang key | null   what makes a reshaped outline unusable (the refusals of grips)
 *   reshapeDrawnFloor(guid, points) → op   changeDrawnFloorIn with those refusals; thickness, kind, use, level, top, openings and the
 *                                         floor's other property sets (the Dome generator's marks) stay as they are
 */
import { op } from './model-ops.js';
import { pinGuard } from './pin-core.js';
import { changeDrawnFloorIn, readDrawnFloors, polyProblem, inside } from './model-floors.js';
import { ringArea as area } from './geom2d.js';

/** A grip edit may not leave a floor smaller than this (0.1 m², about 1 ft²), unless it was smaller already. */
export const MIN_EDIT_AREA = 100000;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const cp = (p) => p.map((q) => [q[0], q[1]]);
const wrap = (n, i) => ((i % n) + n) % n;

export function moveCorner(pts, i, to) {
  const o = cp(pts); o[wrap(o.length, i)] = [to[0], to[1]]; return o;
}

export function edgeNormal(pts, i) {
  const n = pts.length, a = pts[wrap(n, i)], b = pts[wrap(n, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
}

/** The point where the line (a, d) meets the line through p with direction e, or null when they are (nearly) parallel. */
function meet(a, d, p, e) {
  const cr = e[0] * d[1] - e[1] * d[0], le = Math.hypot(e[0], e[1]) || 1;
  if (Math.abs(cr) / le < Math.sin(Math.PI / 180)) return null;   // within a degree of parallel: no usable crossing
  const u = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / cr;
  return [p[0] + e[0] * u, p[1] + e[1] * u];
}

export function moveEdge(pts, i, by) {
  const n = pts.length, o = cp(pts), ia = wrap(n, i), ib = wrap(n, i + 1);
  const A = pts[ia], B = pts[ib], P = pts[wrap(n, i - 1)], Q = pts[wrap(n, i + 2)];
  const nm = edgeNormal(pts, i), s = by[0] * nm[0] + by[1] * nm[1];
  const d = [B[0] - A[0], B[1] - A[1]], A1 = [A[0] + nm[0] * s, A[1] + nm[1] * s], B1 = [B[0] + nm[0] * s, B[1] + nm[1] * s];
  o[ia] = meet(A1, d, P, [A[0] - P[0], A[1] - P[1]]) || A1;
  o[ib] = meet(B1, d, Q, [Q[0] - B[0], Q[1] - B[1]]) || B1;
  return o;
}

export function addCorner(pts, i, at) {
  const n = pts.length, a = pts[wrap(n, i)], b = pts[wrap(n, i + 1)], q = at || [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const o = cp(pts); o.splice(wrap(n, i) + 1, 0, [q[0], q[1]]); return o;
}

export function removeCorner(pts, i) {
  if (pts.length <= 3) return null;
  const o = cp(pts); o.splice(wrap(pts.length, i), 1); return o;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function simplify(pts, tol) {
  const n = pts.length;
  if (n <= 3 || !(tol > 0)) return cp(pts);
  // anchors: corner 0 and the corner farthest from it (a closed outline needs two fixed corners)
  let far = 1, fd = -1;
  for (let k = 1; k < n; k++) { const d = Math.hypot(pts[k][0] - pts[0][0], pts[k][1] - pts[0][1]); if (d > fd) { fd = d; far = k; } }
  const keep = new Set([0, far]);
  const run = (lo, hi, idx) => {   // idx: the corners strictly between lo and hi, in order
    if (idx.length === 0) return;
    let m = -1, md = -1;
    for (let k = 0; k < idx.length; k++) { const d = segDist(pts[idx[k]], pts[lo], pts[hi]); if (d > md) { md = d; m = k; } }
    if (md <= tol) return;
    keep.add(idx[m]);
    run(lo, idx[m], idx.slice(0, m)); run(idx[m], hi, idx.slice(m + 1));
  };
  run(0, far, Array.from({ length: far - 1 }, (_, k) => k + 1));
  run(far, 0, Array.from({ length: n - far - 1 }, (_, k) => far + 1 + k));
  const out = pts.filter((_, k) => keep.has(k));
  return out.length >= 3 ? cp(out) : cp(pts);
}

/** → the key of why `next` is not a usable outline for the floor (holes = its openings), or null. */
export function outlineProblem(next, prev = null, holes = []) {
  if (!next || next.length < 3) return 'model.err.fl.corners';
  for (let k = 0; k < next.length; k++) { const a = next[k], b = next[(k + 1) % next.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return 'model.err.fl.shape'; }
  const pr = polyProblem(next);
  if (pr) return pr;
  const A = Math.abs(area(next));
  if (A < MIN_EDIT_AREA && (!prev || A < Math.abs(area(prev)))) return 'model.err.fl.small';
  if (!holes.every((h) => inside(next, h.points || h))) return 'model.err.fl.hole';
  return null;
}

export function reshapeDrawnFloor(guid, points) {
  const pts = cp(points);
  return op((w) => {
    const f = readDrawnFloors(w).find((x) => x.guid === guid);
    if (!f) refuse('model.err.fl.none');
    pinGuard(w, f.id);   // 0.12.2 FX.716: a pinned floor is not reshaped
    const pr = outlineProblem(pts, f.points, f.openings);
    if (pr) refuse(pr);
    return changeDrawnFloorIn(w, guid, { points: pts });
  });
}

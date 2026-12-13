/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/pipes-3d.js — the geometry of drawing and editing pipe and duct runs in the 3D view (FX.1078, request s-2730). DOM-free:
 * bin/test-bimcraft.mjs --pipes3d runs it. A run is the SAME object the plan tool makes: points [x, y, z] in its level's plan mm
 * (z above the level); nothing here writes the model.
 *
 *   rayZ(ray, z) → [x, y] | null                 where a pointer ray (o, d: [x, y, z] mm, z up) meets the plane at height z
 *   rayLineParam(ray, p, dir) → t | null         the parameter along the line p + t * dir nearest the ray (a height: dir [0, 0, 1])
 *   rayHeight(ray, x, y) → z | null              the height on the vertical line at (x, y) nearest the ray
 *   landPoints(pts, at) → [point…]               the points that put a run's end on `at` (a port, another run): a corner at the last
 *                                                height, then the vertical leg the plan tool adds ("goes down or up onto it")
 *   riserPoints(pts, z) → [point] | []           a vertical leg at the last point up or down to z
 *   preview(pts, mode, target) → [[a, b]…]       the legs a click would add, for the overlay
 *   moveVertex(pts, i, to) → pts                 a corner or end moved (copy)
 *   slideDir(pts, i) → unit vector | null        the way leg i slides keeping its neighbors square (the neighbors' own direction)
 *   slideLeg(pts, i, dir, t) → pts               leg i (its two corners) moved t along dir (copy)
 *   legKind(pts, i) → 'vertical' | 'horizontal' | 'sloped'
 *   releaseEnds(ends, pts, old, k) → ends        an end fixed to a port is let go when its point moved off the port
 *   pickNearest(cands, project, px, tol) → { cand, d } | null   the candidate nearest the pointer in screen pixels
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = len(a); return l > 1e-9 ? mul(a, 1 / l) : null; };
const finite = (...v) => v.every((a) => a.every(Number.isFinite));
const R3 = (q) => q.map((x) => Math.round(x * 1000) / 1000);

export function rayZ(ray, z) {
  const { o, d } = ray;
  if (!finite(o, d) || Math.abs(d[2]) / (len(d) || 1) < 0.05) return null;   // looking along the plane
  const s = (z - o[2]) / d[2];
  if (!(s > 0)) return null;
  return [o[0] + d[0] * s, o[1] + d[1] * s];
}
/** The parameter t along the line p + t·dir (dir a unit vector) that is nearest the ray; null when they run parallel. */
export function rayLineParam(ray, p, dir) {
  const { o, d } = ray;
  if (!finite(o, d, p, dir)) return null;
  const w = sub(o, p), a = dot(d, d), b = dot(d, dir), e = dot(dir, w), f = dot(d, w), den = a - b * b;
  if (!(den > 1e-9 * a) || !(a > 0)) return null;
  return (a * e - b * f) / den;
}
export function rayHeight(ray, x, y) {
  const t = rayLineParam(ray, [x, y, 0], [0, 0, 1]);
  return t === null ? null : t;
}

export function landPoints(pts, at) {
  const last = pts[pts.length - 1], q = at.slice(0, 3);
  if (!last) return [q];
  const out = [], H = Math.hypot(q[0] - last[0], q[1] - last[1]);
  if (H > 1) { if (Math.abs(last[2] - q[2]) > 1) out.push([q[0], q[1], last[2]]); out.push(q); }
  else if (Math.abs(last[2] - q[2]) > 1) out.push(q);
  return out;
}
export function riserPoints(pts, z) {
  const last = pts[pts.length - 1];
  if (!last || !Number.isFinite(z) || Math.abs(last[2] - z) <= 1) return [];
  return [[last[0], last[1], z]];
}
/** mode 'corner' (target [x, y]: a horizontal leg at the last height), 'riser' (target z), 'land' (target [x, y, z]). */
export function preview(pts, mode, target) {
  const last = pts[pts.length - 1];
  if (!last || !target) return [];
  let add3 = [];
  if (mode === 'corner') add3 = [[target[0], target[1], last[2]]];
  else if (mode === 'riser') add3 = riserPoints(pts, target);
  else if (mode === 'land') add3 = landPoints(pts, target);
  const legs = []; let p = last;
  for (const q of add3) { legs.push([p, q]); p = q; }
  return legs;
}

export function moveVertex(pts, i, to) {
  const out = pts.map((q) => q.slice());
  if (out[i]) out[i] = [to[0], to[1], to[2]];
  return out;
}
export function legKind(pts, i) {
  const a = pts[i], b = pts[i + 1];
  if (!a || !b) return 'horizontal';
  const h = Math.hypot(b[0] - a[0], b[1] - a[1]), v = Math.abs(b[2] - a[2]);
  return h < 0.5 ? 'vertical' : v < 0.5 ? 'horizontal' : 'sloped';
}
const dirOf = (a, b) => unit(sub(b, a));
const parallel = (u, v) => { const c = cross(u, v); return len(c) < 0.05; };
/** The direction leg i slides in: the neighbors' own direction when they agree (so they only get longer or shorter and stay
 *  square to it), else across the leg in the horizontal plane; a vertical leg with no neighbor to follow goes null (free drag). */
export function slideDir(pts, i) {
  const u = dirOf(pts[i], pts[i + 1]);
  if (!u) return null;
  const nb = [];
  if (i > 0) { const a = dirOf(pts[i - 1], pts[i]); if (a && !parallel(a, u)) nb.push(a); }
  if (i + 2 < pts.length) { const b = dirOf(pts[i + 1], pts[i + 2]); if (b && !parallel(b, u)) nb.push(b); }
  const hasNb = (i > 0 ? 1 : 0) + (i + 2 < pts.length ? 1 : 0);
  if (nb.length && nb.length === hasNb && (nb.length === 1 || parallel(nb[0], nb[1]))) return nb[0];
  if (Math.hypot(u[0], u[1]) > 0.05) { const n = unit([-u[1], u[0], 0]); return n; }
  return null;
}
export function slideLeg(pts, i, dir, t) {
  const out = pts.map((q) => q.slice()), v = mul(dir, t);
  for (const k of [i, i + 1]) if (out[k]) out[k] = add(out[k], v);
  return out.map(R3);
}
/** ends [start, end] (each a fixed port or null): the end whose corner left its port is let go. Returns { ends, released: [k…] }. */
export function releaseEnds(ends, pts, old, tol = 1) {
  const out = (ends || [null, null]).slice(), released = [];
  for (const k of [0, 1]) {
    if (!out[k]) continue;
    const i = k ? pts.length - 1 : 0;
    if (len(sub(pts[i], old[i])) > tol) { out[k] = null; released.push(k); }
  }
  return { ends: out, released };
}
/** The candidate whose screen point is nearest (page px) within tol. cands: [{ p: [x, y, z], … }]; project(p) → { x, y } | null. */
export function pickNearest(cands, project, px, tol) {
  let best = null;
  for (const c of cands) {
    const s = project(c.p);
    if (!s) continue;
    const d = Math.hypot(s.x - px[0], s.y - px[1]);
    if (d <= tol && (!best || d < best.d)) best = { cand: c, d };
  }
  return best;
}
/** The nearest point of a 3D polyline to the pointer on screen: { p, a, i, d } (i = the leg, a = 0..1 along it). */
export function nearestOnPolyline(pl, project, px, tol, steps = 24) {
  let best = null;
  for (let i = 0; i + 1 < pl.length; i++) {
    const a = project(pl[i]), b = project(pl[i + 1]);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const k = L2 ? Math.max(0, Math.min(1, ((px[0] - a.x) * dx + (px[1] - a.y) * dy) / L2)) : 0;
    const d = Math.hypot(a.x + dx * k - px[0], a.y + dy * k - px[1]);
    if (d <= tol && (!best || d < best.d)) best = { d, i, a: k, p: add(pl[i], mul(sub(pl[i + 1], pl[i]), k)) };
  }
  return best;
}

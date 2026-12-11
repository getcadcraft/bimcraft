/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/slope.js — a fall on any run (pipe, duct, cable tray) and "Slope again from the outlet". DOM-free, no model: plain points.
 * A run falls by `slope` (rise per run) along its horizontal length from its FIRST point (mep-model.js runVertices); the heights
 * here are the heights of the corners as they are drawn, i.e. with that fall applied.
 *
 *   horizLen(points) → mm            vertexHeights(points, slope) → [z] per corner
 *   endHeights(points, slope) → { first, last }
 *   slopeOfEnds(points, first, last) → slope | null (null: the run would rise, or has no horizontal length)
 *   withSlope(points, slope, from = 'first' | 'last' | 'middle') → points whose corner at `from` keeps its height
 *   withEndHeights(points, first, last) → { points, slope } | null
 *   heightAlong(points, slope, [x, y]) → the run's height at the point of it nearest in plan
 *   reslope({ runs, fixtures, outlet, useMin, ceilings }) → { ask, outlets } | { ok, runs, problems, changed, count }
 *     runs [{ guid, points, slope, min (the code minimum for its size), od }]; fixtures [{ p: [x, y, z], size }]; outlet: a guid;
 *     ceilings Map(guid → { z, what }): the run's highest corner may not pass z. Nothing is written: the caller applies `runs`.
 */
import { drainNetwork } from './drainage.js';

const EPS = 0.5;   // mm: heights closer than this are the same height
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function horizLen(points) { let L = 0; for (let i = 1; i < points.length; i++) L += hyp(points[i], points[i - 1]); return L; }
export function vertexHeights(points, slope) {
  let fall = 0;
  return points.map((q, i) => { if (i) fall += (slope || 0) * hyp(q, points[i - 1]); return (q[2] || 0) - fall; });
}
export function endHeights(points, slope) { const h = vertexHeights(points, slope); return { first: h[0], last: h[h.length - 1] }; }
export function slopeOfEnds(points, first, last) {
  const H = horizLen(points);
  if (!(H > 1e-6)) return null;
  const s = (first - last) / H;
  return s < -1e-9 ? null : Math.max(0, s);
}
/** Height of the corner or place at horizontal distance `at` along the run, with `slope` (for the anchor of a change). */
function heightAtDistance(points, slope, at) {
  const h = vertexHeights(points, slope);
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const L = hyp(points[i], points[i - 1]);
    if (at <= s + L + 1e-9) return L ? h[i - 1] + (h[i] - h[i - 1]) * Math.max(0, (at - s)) / L : h[i];
    s += L;
  }
  return h[h.length - 1];
}
export function withSlope(points, slope, from = 'first', old = 0) {
  const H = horizLen(points), at = from === 'last' ? H : from === 'middle' ? H / 2 : 0;
  const keep = heightAtDistance(points, old, at), now = heightAtDistance(points, slope, at);
  const d = keep - now;
  const P = points.map((q) => [q[0], q[1], (q[2] || 0)]);
  // the same shift at every corner keeps the anchor corner where it was
  return P.map((q) => [q[0], q[1], q[2] + d]);
}
export function withEndHeights(points, first, last) {
  const H = horizLen(points);
  if (!(H > 1e-6)) return null;
  const P = points.map((q) => [q[0], q[1], q[2] || 0]);
  const d = first - P[0][2];   // the first corner carries no fall: its point height is its height
  // the run's own risers stay: only the fall along its horizontal length is what the two heights leave over
  const s = (P[P.length - 1][2] + d - last) / H;
  if (s < -1e-9) return null;
  return { points: P.map((q) => [q[0], q[1], q[2] + d]), slope: Math.max(0, s) };
}
export function heightAlong(points, slope, p) {
  const h = vertexHeights(points, slope);
  let best = null, s0 = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = hyp(a, b), dx = b[0] - a[0], dy = b[1] - a[1];
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (L * L))) : 0;
    const off = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
    if (!best || off < best.off) best = { off, z: h[i - 1] + (h[i] - h[i - 1]) * t, s: s0 + L * t };
    s0 += L;
  }
  return best ? best.z : h[0];
}

const planOf = (points) => points.map((q) => [q[0], q[1], 0]);

export function reslope({ runs, fixtures = [], outlet = null, useMin = false, ceilings = new Map() }) {
  const by = new Map(runs.map((r) => [r.guid, r]));
  // the tree is read from the plan alone: an end moved by hand is off its main in height, that must not break the walk
  const net = drainNetwork(runs.map((r) => ({ guid: r.guid, od: r.od || 0, verts: planOf(r.points) })), []);
  const outlets = runs.filter((r) => !net.get(r.guid).down).map((r) => r.guid);
  let root = outlet && by.has(outlet) ? outlet : null;
  if (!root) { if (outlets.length !== 1) return { ask: true, outlets }; root = outlets[0]; }
  const out = new Map(), seen = new Set();
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    const g = order[i], r = by.get(g), n = net.get(g);
    seen.add(g);
    let Hd;
    if (g === root) Hd = endHeights(r.points, r.slope).last;
    else { const parent = out.get(n.down); Hd = heightAlong(parent.points, parent.slope, r.points[r.points.length - 1]); }
    const min = r.min || 0, s = useMin ? min : Math.max(r.slope || 0, min), H = horizLen(r.points);
    const slope = H > 1e-6 ? s : r.slope || 0;
    const zl = r.points[r.points.length - 1][2] || 0;
    const d = Hd + slope * H - zl;
    out.set(g, { guid: g, slope, points: r.points.map((q) => [q[0], q[1], (q[2] || 0) + d]) });
    for (const u of n.up) if (!seen.has(u) && !order.includes(u)) order.push(u);
  }
  // the run's down end of a loop or a run the walk did not reach stays as it is
  const problems = [];
  const plan = new Map(runs.map((r) => [r.guid, out.get(r.guid) || { guid: r.guid, slope: r.slope, points: r.points }]));
  for (const f of fixtures) {
    let best = null;
    for (const r of runs) { if (!out.has(r.guid)) continue; const d = Math.min(...r.points.slice(1).map((b, i) => { const a = r.points[i], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = L2 ? Math.max(0, Math.min(1, ((f.p[0] - a[0]) * (b[0] - a[0]) + (f.p[1] - a[1]) * (b[1] - a[1])) / L2)) : 0; return Math.hypot(f.p[0] - a[0] - (b[0] - a[0]) * t, f.p[1] - a[1] - (b[1] - a[1]) * t); })); if (d <= Math.max(5, (r.od || 0) / 2, (f.size || 0) / 2) && (!best || d < best.d)) best = { r, d }; }
    if (!best) continue;
    const q = plan.get(best.r.guid), z = heightAlong(q.points, q.slope, f.p);
    if (z > f.p[2] + EPS) problems.push({ guid: best.r.guid, what: 'fixture', need: Math.round(z * 10) / 10, have: Math.round(f.p[2] * 10) / 10 });
  }
  for (const [g, c] of ceilings) {
    const q = out.get(g);
    if (!q) continue;
    const top = Math.max(...vertexHeights(q.points, q.slope));
    if (top > c.z + EPS) problems.push({ guid: g, what: c.what || 'floor', need: Math.round(top * 10) / 10, have: Math.round(c.z * 10) / 10 });
  }
  const result = [...out.values()];
  const changed = result.filter((q) => { const r = by.get(q.guid); return Math.abs(q.slope - (r.slope || 0)) > 1e-9 || q.points.some((p, i) => Math.abs(p[2] - (r.points[i][2] || 0)) > EPS); });
  const moved = changed.filter((q) => { const r = by.get(q.guid), a = endHeights(r.points, r.slope), b = endHeights(q.points, q.slope); return Math.abs(a.first - b.first) > EPS || Math.abs(a.last - b.last) > EPS; });
  return { ok: problems.length === 0, runs: result, changed: changed.map((q) => q.guid), moved: moved.length, count: result.length, problems };
}

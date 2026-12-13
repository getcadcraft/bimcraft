/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-jog-view.js — the view of a jogged section line, piece by piece (0.14 MW.491 lane 3). DOM-free.
 *
 *   jogView(line, project) → a view { lines, cuts, bounds, n, ground, jogs } like res-views.js projectView gives
 *
 * `project(o)` runs the ordinary section view for a cut standing at plan point `o` (the start of a piece) and returns its view.
 * Each piece's view is cut to its own stretch along the line (the slab from its start to its end) and moved sideways so the pieces
 * stand end to end in true length (section-jog.js piecesOf: across0). Where two pieces meet a thin line (key 'jog') is drawn the
 * height of the drawing. The first piece keeps the x of a plain section from the line's start, so a line with no jogs gives the
 * view `project` gives. Faces kept for looks (`faces`) are not made for a jogged view.
 */
import { piecesOf, stepsOf, frameOf } from './section-jog.js';

const clipSegX = (l, x0, x1) => {
  let t0 = 0, t1 = 1;
  const dx = l[2] - l[0];
  if (Math.abs(dx) < 1e-12) return l[0] >= x0 - 1e-9 && l[0] <= x1 + 1e-9 ? l : null;
  const ta = (x0 - l[0]) / dx, tb = (x1 - l[0]) / dx;
  t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(1, Math.max(ta, tb));
  if (t1 - t0 < 1e-9) return null;
  if (t0 === 0 && t1 === 1) return l;
  return [l[0] + dx * t0, l[1] + (l[3] - l[1]) * t0, l[0] + dx * t1, l[1] + (l[3] - l[1]) * t1, ...l.slice(4)];
};

/** A polygon cut to x0 ≤ x ≤ x1 (Sutherland–Hodgman). */
export function clipPolyX(poly, x0, x1) {
  let out = poly;
  for (const [inside, edge] of [[(p) => p[0] >= x0, x0], [(p) => p[0] <= x1, x1]]) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length], pi = inside(p), qi = inside(q);
      if (pi) out.push(p);
      if (pi !== qi) out.push([edge, p[1] + (q[1] - p[1]) * (edge - p[0]) / (q[0] - p[0])]);
    }
    if (!out.length) break;
  }
  return out;
}

export function jogView(line, project, dir) {
  const pieces = piecesOf(line), f = frameOf(line);
  if (!pieces.length || !f) return null;
  const right = [dir[1], -dir[0]], rx = (q) => q[0] * right[0] + q[1] * right[1];
  const o = pieces[0].a, s = f.u[0] * right[0] + f.u[1] * right[1];   // s = ±1: the view's x runs with the line or against it
  const out = { lines: [], cuts: [], bounds: null, n: 0, ground: false };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const pc of pieces) {
    const v = project(pc.a);
    if (!v) continue;
    const lo = Math.min(rx(pc.a), rx(pc.b)), hi = Math.max(rx(pc.a), rx(pc.b));
    const shift = rx(o) + s * pc.across0 - rx(pc.a);
    const mv = (x) => x + shift;
    for (const l of v.lines || []) { const c = clipSegX(l, lo, hi); if (c) out.lines.push([mv(c[0]), c[1], mv(c[2]), c[3], ...c.slice(4)]); }
    for (const cu of v.cuts || []) {
      const loops = (cu.loops || []).map((lp) => clipPolyX(lp, lo, hi).map((q) => [mv(q[0]), ...q.slice(1)])).filter((lp) => lp.length >= 3);
      if (loops.length) out.cuts.push({ ...cu, loops });
    }
    out.n += v.n || 0; out.ground = out.ground || !!v.ground;
    if (v.bounds) { y0 = Math.min(y0, v.bounds.y0); y1 = Math.max(y1, v.bounds.y1); }
    const a = mv(lo), b = mv(hi);
    x0 = Math.min(x0, a, b); x1 = Math.max(x1, a, b);
  }
  if (!Number.isFinite(y0) || !out.n) return { ...out, bounds: null };
  out.bounds = { x0, y0, x1, y1 };
  out.jogs = [];
  for (const st of stepsOf(line)) {   // the thin line where two pieces meet, the height of the drawing
    const x = rx(o) + s * st.across;
    out.lines.push([x, y0, x, y1, 'jog']);
    out.jogs.push(x);
  }
  return out;
}

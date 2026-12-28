/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-cut.js — the ground's triangles with its regions taken out (MW.1655): inside a region the ground's top is lowered to the
 * region's underside, so the ground and the regions do not overlap. The step is a slope 1 mm wide inside the outline, which keeps the
 * top one surface (the layers and walls of res-terrain-shape.js layerSolids work on it as they are). No DOM, millimetres.
 *
 *   cutGround({ pts, faces, g0, base }, [{ points: [[x, y]], cut }]) → { pts, faces, g0, base }
 */
import { ccw, triangles, intersectConvex, subtract, weld } from './poly-clip.js';
import { pointInRing as inPoly } from './geom2d.js';

const STEP = 1;
/** The ring moved `d` inwards (mitred; a sharp corner is held to four times d). */
function inset(ring, d) {
  const n = ring.length;
  const normal = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  return ring.map((p, i) => {
    const a = normal(ring[(i + n - 1) % n], p), b = normal(p, ring[(i + 1) % n]), k = Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * d / k, p[1] + (a[1] + b[1]) * d / k];
  });
}
function toRing(p, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    best = Math.min(best, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
  }
  return best;
}
const box = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
const apart = (a, b) => a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1];
/** (x, y) → { face, weights } of the triangle under a point (the nearest one when it sits on a rim). */
function locator(pts, faces) {
  const all = box(pts.map((p) => [p.x, p.y])), size = Math.max(100, Math.sqrt((all[2] - all[0]) * (all[3] - all[1]) / Math.max(1, faces.length)) * 2);
  const grid = new Map(), at = (v, o) => Math.floor((v - o) / size);
  faces.forEach((f, k) => {
    const b = box(f.map((i) => [pts[i].x, pts[i].y]));
    for (let i = at(b[0] - 1, all[0]); i <= at(b[2] + 1, all[0]); i++) for (let j = at(b[1] - 1, all[1]); j <= at(b[3] + 1, all[1]); j++) { const key = i + ',' + j; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k); }
  });
  return (x, y) => {
    let best = null, m = -Infinity;
    for (const k of grid.get(at(x, all[0]) + ',' + at(y, all[1])) || []) {
      const [a, b, c] = faces[k].map((i) => pts[i]), A = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(A) < 1e-9) continue;
      const wb = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / A, wc = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / A, w = [1 - wb - wc, wb, wc], low = Math.min(...w);
      if (low > m) { m = low; best = { f: faces[k], w }; }
      if (low >= -1e-9) break;
    }
    return best;
  };
}

export function cutGround({ pts, faces, g0, base }, regions) {
  const R = regions.filter((r) => r.cut > 0 && r.points.length >= 3).map((r) => {
    const ring = ccw(r.points), inner = inset(ring, STEP);
    return { ring, inner, cut: r.cut, box: box(ring), outer: triangles(ring), inside: triangles(inner), band: ring.map((p, i) => [p, ring[(i + 1) % ring.length], inner[(i + 1) % ring.length], inner[i]]) };
  });
  if (!R.length) return { pts, faces, g0, base };
  let polys = faces.map((f) => f.map((i) => [pts[i].x, pts[i].y]));
  for (const r of R) {
    const next = [];
    for (const poly of polys) {
      if (apart(box(poly), r.box)) { next.push(poly); continue; }
      let out = [poly];
      for (const t of r.outer) out = out.flatMap((p) => (apart(box(p), box(t)) ? [p] : subtract(p, t)));
      next.push(...out);
      for (const t of [...r.inside, ...r.band]) { const q = intersectConvex(poly, t); if (q.length) next.push(q); }
    }
    polys = next;
  }
  const W = weld(polys), find = locator(pts, faces);
  const P = [], G = [], B = [];
  for (const [x, y] of W.points) {
    const h = find(x, y);
    const mix = (v) => (h ? h.f.reduce((s, i, k) => s + h.w[k] * v(i), 0) : v(0));
    const z = mix((i) => pts[i].z), under = mix((i) => base[i]);
    let cut = 0;
    for (const r of R) {
      // full depth inside the inner ring (and on it), none on the outline, between the two by the share of the way across
      const dIn = toRing([x, y], r.inner), dOut = toRing([x, y], r.ring);
      const k = dIn < 0.02 || inPoly(x, y, r.inner) ? 1 : dOut < 0.02 || !inPoly(x, y, r.ring) ? 0 : dOut / (dOut + dIn);
      cut = Math.max(cut, r.cut * k);
    }
    P.push({ x, y, z: Math.max(under, z - cut) }); G.push(mix((i) => g0[i])); B.push(under);
  }
  return { pts: P, faces: W.tris, g0: G, base: B };
}

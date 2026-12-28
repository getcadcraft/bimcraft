/* SPDX-License-Identifier: Apache-2.0 */
/**
 * poly-clip.js — small plan clipping for triangle meshes (MW.1655): the overlay of a triangle with another (floor-shape.js) and of the
 * ground's triangles with a region (res-terrain-cut.js). Points are [x, y] in mm. No DOM: bin/test-slab-shape.mjs.
 */
export const areaOf = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const ccw = (p) => (areaOf(p) < 0 ? p.slice().reverse() : p.slice());
/** The part of the convex polygon `poly` on the left (keep = 1) or right (keep = -1) of the line a → b. */
function half(poly, a, b, keep) {
  const side = (p) => keep * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  const out = [];
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], sp = side(p), sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const k = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  }
  return out;
}
/** poly ∩ cut (both convex, either winding) → a polygon, or [] when they share no area. */
export function intersectConvex(poly, cut) {
  let r = ccw(poly);
  const c = ccw(cut);
  for (let i = 0; i < c.length && r.length >= 3; i++) r = half(r, c[i], c[(i + 1) % c.length], 1);
  return r.length >= 3 && Math.abs(areaOf(r)) > 0.5 ? r : [];
}
/** poly − cut (both convex) → polygons. */
export function subtract(poly, cut) {
  const c = ccw(cut), out = [];
  let rest = ccw(poly);
  for (let i = 0; i < c.length && rest.length >= 3; i++) {
    const a = c[i], b = c[(i + 1) % c.length], outer = half(rest, a, b, -1);
    if (outer.length >= 3 && Math.abs(areaOf(outer)) > 0.5) out.push(outer);
    rest = half(rest, a, b, 1);
  }
  return out;
}
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** A simple polygon as triangles (ear clipping). */
export function triangles(ring) {
  const R = ccw(ring), out = [];
  let guard = 4000;
  while (R.length > 3 && guard-- > 0) {
    let found = false;
    for (let i = 0; i < R.length; i++) {
      const a = R[(i + R.length - 1) % R.length], b = R[i], c = R[(i + 1) % R.length];
      if (orient(a, b, c) <= 1e-9) continue;
      if (R.some((p) => p !== a && p !== b && p !== c && orient(a, b, p) >= 0 && orient(b, c, p) >= 0 && orient(c, a, p) >= 0)) continue;
      out.push([a, b, c]); R.splice(i, 1); found = true; break;
    }
    if (!found) R.splice(0, 1);
  }
  if (R.length === 3 && Math.abs(areaOf(R)) > 1e-9) out.push(R);
  return out;
}
/**
 * Convex polygons (overlapping nowhere) → one triangle mesh with shared points: points closer than 0.01 mm are one, and a point of one
 * polygon that lies on another's edge is put into that edge, so no seam is left open. → { points: [[x, y]], tris: [[i, j, k]] }
 */
export function weld(polys) {
  const points = [], at = new Map(), cell = new Map(), CELL = 500;
  const id = (p) => {
    const x = Math.round(p[0] * 100), y = Math.round(p[1] * 100), k = x + ',' + y;
    let i = at.get(k);
    if (i === undefined) {
      i = points.push([x / 100, y / 100]) - 1; at.set(k, i);
      const c = Math.floor(x / 100 / CELL) + ',' + Math.floor(y / 100 / CELL);
      if (!cell.has(c)) cell.set(c, []);
      cell.get(c).push(i);
    }
    return i;
  };
  const rings = polys.map((p) => p.map(id).filter((v, i, a) => v !== a[(i + 1) % a.length])).filter((r) => r.length >= 3);
  const onEdge = (a, b) => {
    const A = points[a], B = points[b], dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy, found = [];
    for (let i = Math.floor((Math.min(A[0], B[0]) - 1) / CELL); i <= Math.floor((Math.max(A[0], B[0]) + 1) / CELL); i++) {
      for (let j = Math.floor((Math.min(A[1], B[1]) - 1) / CELL); j <= Math.floor((Math.max(A[1], B[1]) + 1) / CELL); j++) {
        for (const k of cell.get(i + ',' + j) || []) {
          if (k === a || k === b) continue;
          const P = points[k], t = ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / L2;
          if (t <= 0 || t >= 1) continue;
          if (Math.abs((P[0] - A[0]) * dy - (P[1] - A[1]) * dx) / Math.sqrt(L2) < 0.02) found.push([t, k]);
        }
      }
    }
    return found.sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  };
  const tris = [];
  for (const r of rings) {
    const full = [];
    let extra = false;
    r.forEach((a, i) => { const m = onEdge(a, r[(i + 1) % r.length]); if (m.length) extra = true; full.push(a, ...m); });
    if (full.length === 3) { tris.push(full); continue; }
    if (!extra) { for (let k = 1; k + 1 < full.length; k++) tris.push([full[0], full[k], full[k + 1]]); continue; }
    const mid = [r.reduce((s, i) => s + points[i][0], 0) / r.length, r.reduce((s, i) => s + points[i][1], 0) / r.length];
    const m = points.push(mid) - 1;   // fanned from the middle: no triangle with three points in a line
    for (let k = 0; k < full.length; k++) tris.push([m, full[k], full[(k + 1) % full.length]]);
  }
  return { points, tris: tris.filter((t) => Math.abs(orient(points[t[0]], points[t[1]], points[t[2]])) > 1e-6) };
}

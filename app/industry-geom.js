/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry helpers, no words. */
/**
 * industry-geom.js — small mesh helpers the building / civil readers share (0.14 CVT.3 lane D). DOM-free.
 *   earclip(poly2)            → triangles as index triples into poly2 (simple polygon, either winding; a hole-free outline)
 *   prism(poly2, z0, z1)      → { positions, indices } a closed solid (cap triangulated by ear clipping), z up
 *   polygon3(points3)         → { positions, indices } one planar-ish 3D polygon (projected on its Newell plane, then clipped), both sides visible
 *   mesh()                    → builder: m.add(positions, indices); m.solid(name) → { name, positions, indices }
 *   boundsOf(positions)       → { min:[x,y,z], max:[x,y,z] }
 */
const area2 = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };

export function earclip(poly) {
  const n = poly.length;
  if (n < 3) return [];
  const idx = poly.map((_, i) => i);
  if (area2(poly) < 0) idx.reverse();
  const out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = n * n + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      const a = poly[i0], b = poly[i1], c = poly[i2];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; const p = poly[j]; if (inTri(p, a, b, c) && !(p[0] === a[0] && p[1] === a[1]) && !(p[0] === b[0] && p[1] === b[1]) && !(p[0] === c[0] && p[1] === c[1])) { ok = false; break; } }
      if (!ok) continue;
      out.push([i0, i1, i2]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) { // degenerate (collinear / self-touching): fan the rest
      for (let k = 1; k + 1 < idx.length; k++) out.push([idx[0], idx[k], idx[k + 1]]);
      return out;
    }
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

export function prism(poly, z0, z1) {
  const pts = poly.slice();
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  const ccw = area2(pts) >= 0;
  const P = ccw ? pts : pts.slice().reverse();
  const n = P.length;
  const positions = [], indices = [];
  for (const [x, y] of P) positions.push(x, y, z0);
  for (const [x, y] of P) positions.push(x, y, z1);
  for (const [a, b, c] of earclip(P)) { indices.push(a, c, b); indices.push(n + a, n + b, n + c); }   // bottom faces down, top faces up
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; indices.push(i, j, n + j, i, n + j, n + i); }
  return { positions, indices };
}

export function polygon3(pts3) {
  const pts = pts3.slice();
  if (pts.length > 1 && pts[0].every((v, i) => v === pts[pts.length - 1][i])) pts.pop();
  if (pts.length < 3) return null;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ax + ay + az < 1e-12) return null;
  const flat = pts.map((p) => (az >= ax && az >= ay ? [p[0], p[1]] : ay >= ax ? [p[2], p[0]] : [p[1], p[2]]));
  const positions = pts.flat();
  const indices = [];
  for (const [a, b, c] of earclip(flat)) indices.push(a, b, c);
  return indices.length ? { positions, indices } : null;
}

export function mesh() {
  const P = [], I = [];
  return {
    add(positions, indices) { const base = P.length / 3; for (let i = 0; i < positions.length; i++) P.push(positions[i]); for (let i = 0; i < indices.length; i++) I.push(indices[i] + base); },
    get empty() { return !I.length; },
    solid(name) { return { name, positions: P.slice(), indices: I.slice() }; },
  };
}

export function boundsOf(P) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < min[k]) min[k] = P[i + k]; if (P[i + k] > max[k]) max[k] = P[i + k]; }
  return { min, max };
}

/** A 2D profile (u, v pairs) swept from p0 to p1: caps clipped, sides as quads. u, v are unit vectors across the axis. → { positions, indices } */
export function sweep(poly, p0, p1, u, v) {
  const n = poly.length;
  const positions = [];
  for (const end of [p0, p1]) for (const [a, b] of poly) positions.push(end[0] + u[0] * a + v[0] * b, end[1] + u[1] * a + v[1] * b, end[2] + u[2] * a + v[2] * b);
  const indices = [];
  const flip = area2(poly) < 0;
  for (const [a, b, c] of earclip(poly)) { if (flip) { indices.push(a, b, c, n + a, n + c, n + b); } else { indices.push(a, c, b, n + a, n + b, n + c); } }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (flip) indices.push(i, n + j, j, i, n + i, n + j); else indices.push(i, j, n + j, i, n + j, n + i); }
  return { positions, indices };
}

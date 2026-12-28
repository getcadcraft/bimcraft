/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-shape.js: the ground's plain geometry (MW.1535). Pure: no DOM, no model, no tin.js. Own design.
 * Points are [{ x, y, z }] (model mm), faces [[a, b, c]] index them, counter-clockwise in plan.
 *
 *   ringProblem(ring)                     → null | 'few' | 'cross' | 'small'      a boundary a person drew ([[x, y]…])
 *   addPoint(pts, faces, p)               → { faces, i } | null (outside)         p = { x, y, z }; pushed onto pts, its triangle split
 *   removePoint(pts, faces, i)            → { faces } | null                      the triangles round i are closed up again without it
 *   movePoint(pts, faces, i, p)           → { faces, i } | null                   a new point takes i's place (pushed onto pts); refused when the ground would fold
 *   layerSolids(o)                        → [{ coords: [[x, y, z]], tris, volume (mm³) }] one closed solid per layer, top first
 *       o = { pts (the finished ground), faces, g0 (height of the ground before pads at each point), base (underside at each point),
 *             thick: [t1 … tn−1] (mm; the last layer takes the rest) }
 */
const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const TOL = 1;   // mm

export function ringProblem(ring) {
  const P = ring.filter((q, i) => { const n = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > TOL; });
  if (P.length < 3) return 'few';
  const n = P.length;
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = P[i], b = P[(i + 1) % n], c = P[j], d = P[(j + 1) % n];
    if (o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0 && (o(a, b, c) || o(a, b, d))) return 'cross';
  }
  let A = 0; for (let i = 0; i < n; i++) A += P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1];
  return Math.abs(A) / 2 < 1e5 ? 'small' : null;
}

export function addPoint(pts, faces, p) {
  let hit = -1;
  for (let k = 0; k < faces.length; k++) {
    const [a, b, c] = faces[k].map((i) => pts[i]);
    const s = Math.sign(orient(a, b, c)) || 1;
    const inside = [[a, b], [b, c], [c, a]].every(([u, v]) => s * orient(u, v, p) >= -TOL * Math.hypot(v.x - u.x, v.y - u.y));
    if (inside) { hit = k; break; }
  }
  if (hit < 0) return null;
  const i = pts.length;
  pts.push({ x: p.x, y: p.y, z: p.z });
  const f = faces[hit];
  // on an edge: split that edge in both triangles; else the triangle in three
  const on = [0, 1, 2].find((k) => { const u = pts[f[k]], v = pts[f[(k + 1) % 3]]; return Math.abs(orient(u, v, p)) <= TOL * Math.hypot(v.x - u.x, v.y - u.y); });
  const out = faces.filter((_, k) => k !== hit);
  if (on === undefined) out.push([f[0], f[1], i], [f[1], f[2], i], [f[2], f[0], i]);
  else {
    const u = f[on], v = f[(on + 1) % 3], w = f[(on + 2) % 3];
    out.push([u, i, w], [i, v, w]);
    const k2 = out.findIndex((g) => g.includes(u) && g.includes(v) && !g.includes(i));
    if (k2 >= 0) { const x = out[k2].find((q) => q !== u && q !== v); out.splice(k2, 1, [v, i, x], [i, u, x]); }
  }
  return { faces: out, i };
}

const inTri = (p, a, b, c) => orient(a, b, p) >= -1e-6 && orient(b, c, p) >= -1e-6 && orient(c, a, p) >= -1e-6;
const minAngle = (a, b, c) => {
  const ang = (p, q, r) => { const x1 = q.x - p.x, y1 = q.y - p.y, x2 = r.x - p.x, y2 = r.y - p.y; return Math.atan2(Math.abs(x1 * y2 - y1 * x2), x1 * x2 + y1 * y2); };
  return Math.min(ang(a, b, c), ang(b, c, a), ang(c, a, b));
};
/** Triangles filling the simple counter-clockwise ring of point numbers (the best-shaped ear first); `open`: stop when no ear is left. */
function earClip(pts, ring, open) {
  const R = ring.slice(), out = [];
  while (R.length >= 3) {
    let best = -1, score = -1;
    for (let k = 0; k < R.length; k++) {
      if (open && (k === 0 || k === R.length - 1)) continue;   // an open chain: its two ends stay
      const i = R[(k + R.length - 1) % R.length], j = R[k], l = R[(k + 1) % R.length], a = pts[i], b = pts[j], c = pts[l];
      if (orient(a, b, c) <= 1e-6) continue;
      if (R.some((q) => q !== i && q !== j && q !== l && inTri(pts[q], a, b, c))) continue;
      const s = minAngle(a, b, c);
      if (s > score) { score = s; best = k; }
    }
    if (best < 0) break;
    out.push([R[(best + R.length - 1) % R.length], R[best], R[(best + 1) % R.length]]);
    R.splice(best, 1);
  }
  return { tris: out, left: R };
}

export function removePoint(pts, faces, i) {
  const star = faces.filter((f) => f.includes(i));
  if (!star.length) return null;
  const next = new Map(), has = new Set();
  for (const f of star) { const k = f.indexOf(i), a = f[(k + 1) % 3], b = f[(k + 2) % 3]; next.set(a, b); has.add(b); }
  const start = [...next.keys()].find((a) => !has.has(a));
  const chain = [start ?? next.keys().next().value];
  while (next.has(chain[chain.length - 1]) && chain.length <= next.size) { const n = next.get(chain[chain.length - 1]); if (n === chain[0]) break; chain.push(n); }
  if (chain.length < next.size) return null;   // the point pinches two parts of the ground together
  const open = start !== undefined;
  const { tris, left } = earClip(pts, chain, open);
  if (!open && left.length >= 3) return null;
  const out = faces.filter((f) => !f.includes(i)).concat(tris);
  return out.length ? { faces: out } : null;
}

export function movePoint(pts, faces, i, p) {
  const star = faces.filter((f) => f.includes(i));
  if (!star.length) return null;
  const at = (k) => (k === i ? p : pts[k]);
  if (star.every((f) => orient(at(f[0]), at(f[1]), at(f[2])) > 1)) {   // the triangles round it stay the right way up: only the point changes
    const n = pts.length;
    pts.push({ x: p.x, y: p.y, z: p.z });
    return { faces: faces.map((f) => (f.includes(i) ? f.map((k) => (k === i ? n : k)) : f)), i: n };
  }
  const gone = removePoint(pts, faces, i);
  return gone && addPoint(pts, gone.faces, p);
}

/** Split every triangle where d (a value at each point) changes sign, so that min / max of the two surfaces are flat on each piece. */
function splitAtZero(P, faces, d, cols) {
  const cut = new Map();
  const at = (a, b) => {
    const key = a < b ? a + '_' + b : b + '_' + a;
    let n = cut.get(key);
    if (n !== undefined) return n;
    const t = d[a] / (d[a] - d[b]);
    n = P.length;
    P.push({ x: P[a].x + (P[b].x - P[a].x) * t, y: P[a].y + (P[b].y - P[a].y) * t, z: P[a].z + (P[b].z - P[a].z) * t });
    for (const c of cols) c.push(c[a] + (c[b] - c[a]) * t);
    d.push(0);
    cut.set(key, n);
    return n;
  };
  const sign = (i) => (d[i] > 0.01 ? 1 : d[i] < -0.01 ? -1 : 0);
  const out = [];
  for (const f of faces) {
    const s = f.map(sign);
    if (!(s.includes(1) && s.includes(-1))) { out.push(f); continue; }
    const poly = [];
    for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; poly.push(a); if (s[k] * s[(k + 1) % 3] < 0) poly.push(at(a, b)); }
    // a triangle cut by one line: a corner side (3 points) and the rest
    const z = poly.map((i) => sign(i));
    const first = z.indexOf(0), second = z.indexOf(0, first + 1);
    const half = (from, to) => { const q = []; for (let k = from; ; k = (k + 1) % poly.length) { q.push(poly[k]); if (k === to) return q; } };
    for (const q of second < 0 ? [poly] : [half(first, second), half(second, first)]) for (let k = 1; k + 1 < q.length; k++) out.push([q[0], q[k], q[k + 1]]);
  }
  return out;
}

/** A closed solid between `top` and `bot` over the faces with any thickness: top, underside and the walls round their outline. */
function solid(P, faces, top, bot) {
  const coords = [], tris = [], up = new Map(), down = new Map();
  const vu = (i) => { let n = up.get(i); if (n === undefined) { n = coords.push([P[i].x, P[i].y, top[i]]) - 1; up.set(i, n); } return n; };
  const vd = (i) => { if (top[i] - bot[i] <= 0.5) return vu(i); let n = down.get(i); if (n === undefined) { n = coords.push([P[i].x, P[i].y, bot[i]]) - 1; down.set(i, n); } return n; };
  let volume = 0;
  const used = faces.filter((f) => f.some((i) => top[i] - bot[i] > 0.5)), edges = new Set();
  const tri = (a, b, c) => { if (a !== b && b !== c && a !== c) tris.push([a, b, c]); };
  for (const [a, b, c] of used) {
    tri(vu(a), vu(b), vu(c)); tri(vd(a), vd(c), vd(b));
    volume += Math.abs(orient(P[a], P[b], P[c])) / 2 * (top[a] - bot[a] + top[b] - bot[b] + top[c] - bot[c]) / 3;
    edges.add(a + '_' + b); edges.add(b + '_' + c); edges.add(c + '_' + a);
  }
  for (const key of edges) { const [a, b] = key.split('_').map(Number); if (!edges.has(b + '_' + a)) { tri(vu(b), vu(a), vd(a)); tri(vu(b), vd(a), vd(b)); } }
  return { coords, tris, volume };
}

export function layerSolids({ pts, faces, g0, base, thick }) {
  const P = pts.map((p) => ({ x: p.x, y: p.y, z: p.z })), G = g0.slice(), B = base.slice();
  let F = faces;
  const depths = [];
  let c = 0;
  for (const t of thick) { c += t; depths.push(c); }
  for (const dp of depths) F = splitAtZero(P, F, P.map((p, i) => p.z - (G[i] - dp)), [G, B]);
  const under = (k) => P.map((p, i) => Math.max(B[i], Math.min(p.z, G[i] - depths[k])));
  const lines = [P.map((p) => p.z), ...depths.map((_, k) => under(k)), B];
  return lines.slice(0, -1).map((top, k) => solid(P, F, top, lines[k + 1]));
}

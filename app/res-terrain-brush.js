/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-brush.js (MW.290): shape the ground with a brush. Pure: no DOM, no model, no tin.js. Own design.
 * Points are [{ x, y, z }] in the ground's own length unit (the model's mm), faces [[a, b, c]] index them.
 *
 *   brushWeight(d, r, falloff)       → 0..1   1 up to r·(1 − falloff), then a cosine bell down to 0 at r (falloff 0 = hard edge, 1 = full bell)
 *   brushStroke(points, tri, o)      → [{ i, z }]  the points whose height the stroke changes (new height). o = { mode, at: [{x, y}], r, amount,
 *                                      falloff, target, boundary, fixed }
 *       raise / lower   z ± amount·weight, once for each dab of the stroke (dabs add up)
 *       flatten         z toward `target` by the weight (the weight is 1 at the middle: the middle ends exactly at target)
 *       smooth          z toward the mean of its neighbours (the points sharing a triangle edge) by the weight
 *       slope           `at` = two picked points, `target` = [z0, z1] there: across a strip of half-width r along the line the ground goes
 *                       toward the straight run from z0 to z1 by the weight of its distance from the line
 *     `fixed` (a Set of point indexes, or a function (i, point) → bool) never move; points outside `boundary` ([[x, y]…] or [{x, y}…]) never move.
 *   dabsAlong(path, step)          → [{ x, y }]  (MW.626) the dabs of a dragged stroke: the path's points laid out `step` apart, ends included
 *   densify(points, tri, at, r, spacing, limit, { inPlace }) → { points, faces, added, capped }  splits triangles under the brush whose edges are longer than
 *       `spacing` (edge midpoints, neighbours follow, so the mesh stays whole), new points on the existing surface, until `limit` points.
 *   strokeCutFill(before, after, tri, { changed })   before = points, after = heights by index (the same length) → { cut, fill }  volume (unit³) between two height lists over the triangles that touch a
 *       changed point: each triangle's height difference is a flat-topped slice (linear), exact for the sign split.
 */
export const BRUSH_MODES = ['raise', 'lower', 'flatten', 'smooth', 'slope'];

export function brushWeight(d, r, falloff = 1) {
  if (!(r > 0) || d >= r) return 0;
  const f = Math.max(0, Math.min(1, falloff)), inner = r * (1 - f);
  if (d <= inner) return 1;
  const u = (d - inner) / (r - inner);   // 0..1 across the bell
  return 0.5 * (1 + Math.cos(Math.PI * u));
}

const ptsOf = (p) => (Array.isArray(p) ? p : []);
const inPoly = (x, y, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j], ax = a.x ?? a[0], ay = a.y ?? a[1], bx = b.x ?? b[0], by = b.y ?? b[1];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c;
  }
  return c;
};

const gridCache = new WeakMap(), nbCache = new WeakMap();
function gridOf(points, cell) {
  const g = gridCache.get(points);
  if (g && g.cell === cell) return g;
  const map = new Map();
  for (let i = 0; i < points.length; i++) {
    const p = points[i], k = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell);
    const a = map.get(k);
    if (a) a.push(i); else map.set(k, [i]);
  }
  const r = { cell, map };
  gridCache.set(points, r);
  return r;
}
/** MW.626: points added to the END of `points` (a live stroke densifies in place) join the cached grid, so a later dab finds them. */
export function gridAdd(points, from) {
  const g = gridCache.get(points);
  if (!g) return;
  for (let i = from; i < points.length; i++) {
    const p = points[i], k = Math.floor(p.x / g.cell) + ',' + Math.floor(p.y / g.cell), a = g.map.get(k);
    if (a) a.push(i); else g.map.set(k, [i]);
  }
}
/** Point indexes within `rad` of (x, y). */
function near(points, x, y, rad, cell) {
  const g = gridOf(points, cell), out = [];
  const i0 = Math.floor((x - rad) / cell), i1 = Math.floor((x + rad) / cell), j0 = Math.floor((y - rad) / cell), j1 = Math.floor((y + rad) / cell);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const k of g.map.get(i + ',' + j) || []) { const p = points[k]; if (Math.hypot(p.x - x, p.y - y) <= rad) out.push(k); }
  return out;
}
function neighbours(points, tri) {
  const c = nbCache.get(tri);
  if (c && c.n === points.length) return c.nb;
  const nb = Array.from({ length: points.length }, () => new Set());
  for (const f of tri) for (let k = 0; k < 3; k++) { nb[f[k]].add(f[(k + 1) % 3]); nb[f[k]].add(f[(k + 2) % 3]); }
  nbCache.set(tri, { n: points.length, nb });
  return nb;
}

export function brushStroke(points, tri, o = {}) {
  const { mode = 'raise', r = 0, amount = 0, falloff = 1, boundary = null, fixed = null } = o;
  const at = (o.at || []).filter((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y));
  if (!BRUSH_MODES.includes(mode) || !(r > 0) || !at.length || !points.length) return [];
  const cur = new Map();   // changed points' heights so far (dabs compound)
  const zOf = (i) => (cur.has(i) ? cur.get(i) : points[i].z);
  const locked = (i) => (fixed instanceof Set ? fixed.has(i) : typeof fixed === 'function' ? !!fixed(i, points[i]) : false) || (boundary && boundary.length >= 3 && !inPoly(points[i].x, points[i].y, boundary));
  const set = (i, z) => { if (Number.isFinite(z)) cur.set(i, z); };
  const cell = Math.max(r, 1);
  if (mode === 'slope') {
    if (at.length < 2 || !Array.isArray(o.target) || !o.target.every(Number.isFinite)) return [];
    const a = at[0], b = at[at.length - 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, [z0, z1] = o.target;
    if (!L2) return [];
    const L = Math.sqrt(L2), tol = 0.5 / L, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    for (const i of near(points, mx, my, L / 2 + r, cell)) {
      const p = points[i], t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
      if (t < -tol || t > 1 + tol || locked(i)) continue;
      const w = brushWeight(Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / L, r, falloff);
      if (w > 0) set(i, p.z + (z0 + (z1 - z0) * t - p.z) * w);
    }
  } else {
    const nb = mode === 'smooth' ? neighbours(points, tri) : null;
    for (const q of at) {
      const hit = near(points, q.x, q.y, r, cell), next = [];
      for (const i of hit) {
        if (locked(i)) continue;
        const w = brushWeight(Math.hypot(points[i].x - q.x, points[i].y - q.y), r, falloff);
        if (w <= 0) continue;
        const z = zOf(i);
        if (mode === 'raise') next.push([i, z + amount * w]);
        else if (mode === 'lower') next.push([i, z - amount * w]);
        else if (mode === 'flatten') { if (Number.isFinite(o.target)) next.push([i, z + (o.target - z) * w]); }
        else { const n = [...nb[i]]; if (n.length) next.push([i, z + (n.reduce((s, k) => s + zOf(k), 0) / n.length - z) * w]); }
      }
      for (const [i, z] of next) set(i, z);   // a dab reads the heights from before it (smooth), then lands together
    }
  }
  const out = [];
  for (const [i, z] of cur) if (z !== points[i].z) out.push({ i, z });
  return out;
}

/** MW.626: points along a polyline [{ x, y }…] laid out `step` apart (the first and the last included): the dabs of a dragged stroke. */
export function dabsAlong(path, step) {
  const P = (path || []).filter((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y));
  if (!P.length) return [];
  if (!(step > 0) || P.length === 1) return [{ x: P[0].x, y: P[0].y }];
  const out = [{ x: P[0].x, y: P[0].y }];
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    if (!L) continue;
    let s = step - carry;
    while (s <= L) { out.push({ x: a.x + (b.x - a.x) * s / L, y: a.y + (b.y - a.y) * s / L }); s += step; }
    carry = L - (s - step);
  }
  const l = P[P.length - 1], e = out[out.length - 1];
  if (Math.hypot(l.x - e.x, l.y - e.y) > step / 20) out.push({ x: l.x, y: l.y });
  return out;
}

export function densify(points, tri, at, r, spacing, limit = Infinity, o = {}) {
  const P = o.inPlace ? points : points.map((p) => ({ x: p.x, y: p.y, z: p.z })), F = o.inPlace ? tri : tri.map((f) => f.slice()), from = P.length;   // MW.626 inPlace: a live stroke grows its own working surface, no copy
  let added = 0, capped = false;
  const centres = (at || []).filter((q) => Number.isFinite(q?.x));
  if (!(spacing > 0) || !centres.length || !(r > 0)) return { points: P, faces: F, added, capped };
  const near2 = (a, b, c) => {   // does the triangle's box come within r of a dab
    const x0 = Math.min(a.x, b.x, c.x) - r, x1 = Math.max(a.x, b.x, c.x) + r, y0 = Math.min(a.y, b.y, c.y) - r, y1 = Math.max(a.y, b.y, c.y) + r;
    return centres.some((q) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1);
  };
  let faces = F;
  for (let round = 0; round < 8 && !capped; round++) {
    const split = new Map();   // edge key → new point index
    const key = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
    const want = [];
    for (const f of faces) {
      const A = P[f[0]], B = P[f[1]], C = P[f[2]];
      if (!near2(A, B, C)) continue;
      for (let k = 0; k < 3; k++) { const u = f[k], v = f[(k + 1) % 3]; if (Math.hypot(P[u].x - P[v].x, P[u].y - P[v].y) > spacing) want.push([u, v]); }
    }
    if (!want.length) break;
    // only whole rounds are taken: a half-split mesh would leave open edges
    const fresh = new Set(want.map(([u, v]) => key(u, v)));
    if (P.length + fresh.size > limit) { capped = true; break; }
    for (const [u, v] of want) {
      const k = key(u, v);
      if (split.has(k)) continue;
      split.set(k, P.length);
      P.push({ x: (P[u].x + P[v].x) / 2, y: (P[u].y + P[v].y) / 2, z: (P[u].z + P[v].z) / 2 });
      added++;
    }
    const out = [];
    for (const f of faces) {
      const m = [0, 1, 2].map((k) => split.get(key(f[k], f[(k + 1) % 3])));   // m[k]: midpoint of edge k (f[k], f[k+1])
      const n = m.filter((x) => x !== undefined).length;
      if (!n) { out.push(f); continue; }
      if (n === 3) { out.push([f[0], m[0], m[2]], [m[0], f[1], m[1]], [m[2], m[1], f[2]], [m[0], m[1], m[2]]); continue; }
      if (n === 1) { const k = m.findIndex((x) => x !== undefined), a = f[k], b = f[(k + 1) % 3], c = f[(k + 2) % 3]; out.push([a, m[k], c], [m[k], b, c]); continue; }
      // two edges split: the vertex between them is cut off, the rest is two triangles (the shorter diagonal)
      const k0 = m.findIndex((x, i) => x === undefined);   // the edge k0 is whole
      const a = f[k0], b = f[(k0 + 1) % 3], c = f[(k0 + 2) % 3], mb = m[(k0 + 1) % 3], mc = m[(k0 + 2) % 3];   // mb on (b, c), mc on (c, a)
      out.push([mb, c, mc]);
      const d1 = Math.hypot(P[a].x - P[mb].x, P[a].y - P[mb].y), d2 = Math.hypot(P[b].x - P[mc].x, P[b].y - P[mc].y);
      if (d1 <= d2) out.push([a, b, mb], [a, mb, mc]); else out.push([a, b, mc], [b, mb, mc]);
    }
    faces = out;
  }
  if (o.inPlace && added) gridAdd(P, from);
  return { points: P, faces, added, capped };
}

/** ∫ max(f, 0) over a triangle whose linear function f has vertex values d (area A) → { pos, neg } (both ≥ 0). */
function sliceParts(A, d) {
  const total = A * (d[0] + d[1] + d[2]) / 3;
  if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0) return { pos: total, neg: 0 };
  if (d[0] <= 0 && d[1] <= 0 && d[2] <= 0) return { pos: 0, neg: -total };
  // clip to f ≥ 0 (barycentric coordinates are enough: the triangle is the unit simplex scaled by A)
  const bc = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], poly = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (d[i] >= 0) poly.push({ b: bc[i], f: d[i] });
    if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) { const t = d[i] / (d[i] - d[j]); poly.push({ b: bc[i].map((x, k) => x + (bc[j][k] - x) * t), f: 0 }); }
  }
  let pos = 0;
  // area of a fan triangle in barycentric terms: A · |det|
  for (let k = 1; k + 1 < poly.length; k++) {
    const p = poly[0].b, q = poly[k].b, s = poly[k + 1].b;
    const det = Math.abs((q[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (q[1] - p[1]));
    pos += A * det * (poly[0].f + poly[k].f + poly[k + 1].f) / 3;
  }
  return { pos, neg: pos - total };
}
export function strokeCutFill(before, after, tri, o = {}) {
  const ch = o.changed instanceof Set ? o.changed : null;
  let cut = 0, fill = 0;
  for (const f of tri) {
    if (ch && !(ch.has(f[0]) || ch.has(f[1]) || ch.has(f[2]))) continue;
    const a = before[f[0]], b = before[f[1]], c = before[f[2]];
    const A = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
    if (!A) continue;
    const d = f.map((i) => after[i] - before[i].z);
    const { pos, neg } = sliceParts(A, d);
    fill += pos; cut += neg;
  }
  return { cut, fill };
}

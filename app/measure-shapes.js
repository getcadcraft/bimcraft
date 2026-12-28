/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-shapes.js (MW.1733): the geometry of Measure's slope, two faces, volume and radius. Our own code, no window
 * (tools/bimcraft-test/measure-kinds-test.mjs). Lengths in metres. A "soup" is a flat list of triangles, nine numbers each.
 *
 *   slopeOf(delta)                  delta = [dX, dY, dZ] in IFC axes (Z up) → { kind: 'vertical' | 'level' | 'slope', deg, pct, run }
 *   twoFaces(t1, p1, t2, p2)        two flat faces (soups) and the point clicked on each → { kind: 'gap', value, a, b }
 *                                   | { kind: 'angle', value (deg), center, s1, s2, p1, p2, dist } | null
 *   solidVolume(soup)               → { closed, volume (m³, 0 when open) }
 *   roundFit(soup, seedTriangle)    → { shape: 'cylinder' | 'sphere', radius, center, axis } | null
 *   arcFit(soup, point)             the sharp edge through `point` → { shape: 'arc', radius, center, axis } | null
 *   arcPath(center, a, b, n)        points from a to b round `center` (less than a half turn)
 *   circlePath(center, axisTip, through, n)  a closed circle through `through`, square to center → axisTip
 */
import { add3, sub3, scale3 as mul3, dot3, cross3, len3 } from './geom-vec.js';

const WELD = 1e-4;
const DEG = 180 / Math.PI;
const unit = (a) => { const l = len3(a); return l > 0 ? mul3(a, 1 / l) : [0, 0, 0]; };
const corner = (T, t, k) => [T[t * 9 + k * 3], T[t * 9 + k * 3 + 1], T[t * 9 + k * 3 + 2]];

export function slopeOf(delta) {
  const run = Math.hypot(delta[0], delta[1]), rise = Math.abs(delta[2]);
  if (rise < 0.0005) return { kind: 'level', deg: 0, pct: 0, run: Infinity };
  if (run < 0.0005) return { kind: 'vertical', deg: 90, pct: Infinity, run: 0 };
  return { kind: 'slope', deg: Math.atan2(rise, run) * DEG, pct: rise / run * 100, run: run / rise };
}

/** A soup with its corners joined (within WELD) and a unit normal and area per triangle. */
function mesh(T) {
  const n = Math.floor(T.length / 9), ids = new Int32Array(n * 3), P = [], cells = new Map();
  const cell = (x, y, z) => x + ',' + y + ',' + z;
  const find = (p) => {
    const g = p.map((v) => Math.floor(v / (WELD * 2)));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const i of cells.get(cell(g[0] + dx, g[1] + dy, g[2] + dz)) || []) if (Math.abs(P[i][0] - p[0]) <= WELD && Math.abs(P[i][1] - p[1]) <= WELD && Math.abs(P[i][2] - p[2]) <= WELD) return i;
    }
    const i = P.push(p) - 1, k = cell(...g);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
    return i;
  };
  const N = new Array(n), A = new Float64Array(n), ok = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) ids[t * 3 + k] = find(corner(T, t, k));
    const a = corner(T, t, 0), c = cross3(sub3(corner(T, t, 1), a), sub3(corner(T, t, 2), a)), l = len3(c);
    A[t] = l / 2; N[t] = l > 0 ? mul3(c, 1 / l) : [0, 0, 0];
    ok[t] = l > 1e-10 && ids[t * 3] !== ids[t * 3 + 1] && ids[t * 3 + 1] !== ids[t * 3 + 2] && ids[t * 3] !== ids[t * 3 + 2] ? 1 : 0;
  }
  return { n, ids, P, N, A, ok };
}
/** edge "lo,hi" → the triangles on it */
function edgeMap(M) {
  const E = new Map();
  for (let t = 0; t < M.n; t++) {
    if (!M.ok[t]) continue;
    for (let j = 0; j < 3; j++) {
      const a = M.ids[t * 3 + j], b = M.ids[t * 3 + (j + 1) % 3], k = a < b ? a + ',' + b : b + ',' + a;
      if (!E.has(k)) E.set(k, []);
      E.get(k).push(t);
    }
  }
  return E;
}

// ---- two flat faces ------------------------------------------------------------------------------------------------------
function plane(T) {
  let best = 0, n = null, c = null, total = 0, mid = [0, 0, 0];
  for (let t = 0; t * 9 + 8 < T.length; t++) {
    const a = corner(T, t, 0), b = corner(T, t, 1), d = corner(T, t, 2), x = cross3(sub3(b, a), sub3(d, a)), l = len3(x);
    if (l > best) { best = l; n = mul3(x, 1 / l); c = a; }
    total += l;
    mid = add3(mid, mul3(add3(add3(a, b), d), l / 3));
  }
  return n && total > 0 ? { n, c, mid: mul3(mid, 1 / total) } : null;
}
const onPlane = (p, f) => sub3(p, mul3(f.n, dot3(sub3(p, f.c), f.n)));

export function twoFaces(t1, p1, t2, p2, parallelDeg = 0.5) {
  const f = plane(t1), g = plane(t2);
  if (!f || !g) return null;
  const a = onPlane(p1, f), b = onPlane(p2, g), k = dot3(f.n, g.n);
  if (Math.abs(k) >= Math.cos(parallelDeg / DEG)) {
    const foot = onPlane(a, g);
    return { kind: 'gap', value: len3(sub3(a, foot)), a, b: foot };
  }
  // the point of the line where the planes meet that is nearest the two clicks, then each click's direction from it
  const m = mul3(add3(a, b), 0.5), r1 = dot3(f.n, sub3(f.c, m)), r2 = dot3(g.n, sub3(g.c, m)), det = 1 - k * k;
  const x = add3(m, add3(mul3(f.n, (r1 - k * r2) / det), mul3(g.n, (r2 - k * r1) / det)));
  const d = unit(cross3(f.n, g.n));
  const from = (p, mid) => {
    let u = sub3(p, x); u = sub3(u, mul3(d, dot3(u, d)));
    if (len3(u) > 1e-3) return u;
    const v = sub3(mid, x);   // the click lies on the line itself: the face's middle says which side
    return sub3(v, mul3(d, dot3(v, d)));
  };
  const u1 = from(a, f.mid), u2 = from(b, g.mid), e1 = unit(u1), e2 = unit(u2);
  if (!len3(e1) || !len3(e2)) return null;
  const r = Math.min(2, Math.max(0.05, Math.min(len3(u1), len3(u2)) * 0.8));
  return { kind: 'angle', value: Math.acos(Math.max(-1, Math.min(1, dot3(e1, e2)))) * DEG, center: x, s1: add3(x, mul3(e1, r)), s2: add3(x, mul3(e2, r)), p1: a, p2: b, dist: len3(sub3(b, a)) };
}

// ---- volume ----------------------------------------------------------------------------------------------------------------
export function solidVolume(T) {
  const M = mesh(T), net = new Map();
  const count = (a, b, k) => { if (a === b) return; const key = a < b ? a + ',' + b : b + ',' + a; net.set(key, (net.get(key) || 0) + (a < b ? k : -k)); };
  let v = 0, tris = 0;
  const ref = M.P[0] || [0, 0, 0];
  for (let t = 0; t < M.n; t++) {
    const i = [M.ids[t * 3], M.ids[t * 3 + 1], M.ids[t * 3 + 2]];
    if (i[0] === i[1] || i[1] === i[2] || i[0] === i[2]) continue;
    tris++;
    for (let j = 0; j < 3; j++) count(i[j], i[(j + 1) % 3], 1);
    const a = sub3(corner(T, t, 0), ref), b = sub3(corner(T, t, 1), ref), c = sub3(corner(T, t, 2), ref);
    v += dot3(a, cross3(b, c)) / 6;
  }
  let open = [...net].filter(([, k]) => k !== 0);
  // a cut can leave one long edge against several short ones (a T joint): cut the long one at the corners lying on it
  if (open.length && open.length <= 3000) {
    const ends = [...new Set(open.flatMap(([key]) => key.split(',').map(Number)))];
    const again = new Map(open);
    for (const [key, k] of open) {
      const [a, b] = key.split(',').map(Number), A = M.P[a], d = sub3(M.P[b], A), l2 = dot3(d, d);
      const on = [];
      for (const i of ends) {
        if (i === a || i === b) continue;
        const s = dot3(sub3(M.P[i], A), d) / l2;
        if (s > 0 && s < 1 && len3(sub3(M.P[i], add3(A, mul3(d, s)))) <= WELD * 2) on.push([s, i]);
      }
      if (!on.length) continue;
      on.sort((p, q) => p[0] - q[0]);
      again.set(key, again.get(key) - k);
      const chain = [a, ...on.map((p) => p[1]), b];
      for (let i = 0; i + 1 < chain.length; i++) {
        const p = chain[i], q = chain[i + 1], sk = p < q ? p + ',' + q : q + ',' + p;
        again.set(sk, (again.get(sk) || 0) + (p < q ? k : -k));
      }
    }
    open = [...again].filter(([, k]) => k !== 0);
  }
  const closed = tris >= 4 && !open.length && Math.abs(v) > 1e-9;
  return { closed, volume: closed ? Math.abs(v) : 0 };
}

// ---- round faces ----------------------------------------------------------------------------------------------------------
/** Eigenvalues and vectors of a symmetric 3×3 matrix (Jacobi), smallest first. */
function eigen(S) {
  const a = S.map((r) => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.hypot(th, 1)), c = 1 / Math.hypot(t, 1), s = t * c;
      for (let i = 0; i < 3; i++) { const x = a[i][p], y = a[i][q]; a[i][p] = c * x - s * y; a[i][q] = s * x + c * y; }
      for (let i = 0; i < 3; i++) { const x = a[p][i], y = a[q][i]; a[p][i] = c * x - s * y; a[q][i] = s * x + c * y; }
      for (let i = 0; i < 3; i++) { const x = V[i][p], y = V[i][q]; V[i][p] = c * x - s * y; V[i][q] = s * x + c * y; }
    }
  }
  return [0, 1, 2].map((i) => ({ value: a[i][i], vector: [V[0][i], V[1][i], V[2][i]] })).sort((x, y) => x.value - y.value);
}
/** Linear least squares through the normal equations → the solution | null. rows: [[coefficients…], right side] */
function lsq(rows, n) {
  const A = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (const [c, y] of rows) for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += c[i] * c[j]; A[i][n] += c[i] * y; }
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    if (!(Math.abs(A[i][i]) > 1e-14)) return null;
    for (let r = 0; r < n; r++) { if (r === i) continue; const f = A[r][i] / A[i][i]; for (let j = i; j <= n; j++) A[r][j] -= f * A[i][j]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}
const tol = (r) => Math.max(0.01 * r, 0.001);
const meanOf = (pts) => mul3(pts.reduce((s, p) => add3(s, p), [0, 0, 0]), 1 / pts.length);
const basis = (a) => { const u = unit(cross3(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [u, cross3(a, u)]; };
/** The circle through points, in the plane square to `axis` → { radius, center (in the points' mean plane), flat } | null */
function circleFit(pts, axis) {
  const o = meanOf(pts), [u, v] = basis(axis);
  const q = pts.map((p) => { const d = sub3(p, o); return [dot3(d, u), dot3(d, v), dot3(d, axis)]; });
  const s = lsq(q.map(([x, y]) => [[2 * x, 2 * y, 1], x * x + y * y]), 3);
  if (!s) return null;
  const [cx, cy, k] = s, r = Math.sqrt(Math.max(0, k + cx * cx + cy * cy));
  if (!(r > 0 && r < 1000) || q.some(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r) > tol(r))) return null;
  return { radius: r, center: add3(o, add3(mul3(u, cx), mul3(v, cy))), flat: q.every((p) => Math.abs(p[2]) <= tol(r)), angles: q.map(([x, y]) => Math.atan2(y - cy, x - cx)) };
}
function gather(M, E, seed, deg) {
  const cos = Math.cos(deg / DEG), seen = new Set([seed]), todo = [seed];
  while (todo.length) {
    const t = todo.pop();
    for (let j = 0; j < 3; j++) {
      const a = M.ids[t * 3 + j], b = M.ids[t * 3 + (j + 1) % 3];
      for (const u of E.get(a < b ? a + ',' + b : b + ',' + a) || []) {
        if (!seen.has(u) && dot3(M.N[t], M.N[u]) >= cos) { seen.add(u); todo.push(u); }
      }
    }
  }
  return [...seen];
}
/** How many clearly different directions the normals point in (counted up to 4). */
function directions(M, tris) {
  const found = [];
  for (const t of tris) { if (!found.some((n) => dot3(n, M.N[t]) > 0.99985)) found.push(M.N[t]); if (found.length > 3) break; }
  return found.length;
}
/** Are the corners spread evenly round the circle (a tessellated round face), not in pairs (a chamfered square)? */
function evenSteps(angles) {
  const a = [...angles].sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 0.02);
  const steps = a.slice(1).map((x, i) => x - a[i]);
  const wrap = a[0] + 2 * Math.PI - a[a.length - 1];
  if (wrap > 0.02 && wrap < 1.2) steps.push(wrap);
  return steps.length > 1 && Math.max(...steps) <= 1.2 * Math.min(...steps);
}
function fitTris(M, tris, coarse) {
  if (tris.length < 2) return null;
  const dirs = directions(M, tris);
  if (dirs < 3) return null;
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const t of tris) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += M.A[t] * M.N[t][i] * M.N[t][j];
  const [small, mid, big] = eigen(S);
  if (!(mid.value > 0.002 * big.value)) return null;
  const pts = [...new Set(tris.flatMap((t) => [M.ids[t * 3], M.ids[t * 3 + 1], M.ids[t * 3 + 2]]))].map((i) => M.P[i]);
  const axis = unit(small.vector);
  if (tris.every((t) => Math.abs(dot3(M.N[t], axis)) < 0.05)) {
    const c = circleFit(pts, axis);
    if (c && (!coarse || evenSteps(c.angles))) return { shape: 'cylinder', radius: c.radius, center: c.center, axis };
  }
  if (coarse || dirs < 4 || !(small.value > 0.002 * big.value)) return null;
  const o = meanOf(pts);
  const s = lsq(pts.map((p) => { const d = sub3(p, o); return [[2 * d[0], 2 * d[1], 2 * d[2], 1], dot3(d, d)]; }), 4);
  if (!s) return null;
  const c = [s[0], s[1], s[2]], r = Math.sqrt(Math.max(0, s[3] + dot3(c, c)));
  if (!(r > 0 && r < 1000) || pts.some((p) => Math.abs(len3(sub3(sub3(p, o), c)) - r) > tol(r))) return null;
  return { shape: 'sphere', radius: r, center: add3(o, c), axis: [0, 1, 0] };
}
/** The facets that carry on smoothly from the clicked one (25°; 46° for a coarse, even cylinder such as an 8-sided one). */
export function roundFit(T, seed) {
  const M = mesh(T);
  if (!(seed >= 0 && seed < M.n) || !M.ok[seed]) return null;
  const E = edgeMap(M);
  return fitTris(M, gather(M, E, seed, 25), false) || fitTris(M, gather(M, E, seed, 46), true);
}

export function arcFit(T, point, sharpDeg = 30) {
  const M = mesh(T), E = edgeMap(M), cos = Math.cos(sharpDeg / DEG), next = new Map(), segs = [];
  for (const [k, tris] of E) {
    if (tris.length === 2 && dot3(M.N[tris[0]], M.N[tris[1]]) >= cos) continue;
    const [a, b] = k.split(',').map(Number);
    segs.push([a, b]);
    for (const [x, y] of [[a, b], [b, a]]) { if (!next.has(x)) next.set(x, []); next.get(x).push(y); }
  }
  let start = null, best = 0.005;
  for (const [a, b] of segs) {
    const A = M.P[a], d = sub3(M.P[b], A), s = Math.max(0, Math.min(1, dot3(sub3(point, A), d) / (dot3(d, d) || 1))), dist = len3(sub3(point, add3(A, mul3(d, s))));
    if (dist < best) { best = dist; start = [a, b]; }
  }
  if (!start) return null;
  // walk both ways while the edge turns gently and keeps about the same step
  const chain = start.slice(), used = new Set(chain), first = len3(sub3(M.P[start[1]], M.P[start[0]]));
  const grow = (atEnd) => {
    for (;;) {
      const i = atEnd ? chain[chain.length - 1] : chain[0], p = atEnd ? chain[chain.length - 2] : chain[1];
      const d = unit(sub3(M.P[i], M.P[p]));
      let go = null, turn = Math.cos(46 / DEG);
      for (const q of next.get(i) || []) {
        if (used.has(q)) continue;
        const e = sub3(M.P[q], M.P[i]), l = len3(e), c = dot3(d, unit(e));
        if (c > turn && l < first * 1.5 && l > first / 1.5) { turn = c; go = q; }
      }
      if (go === null) return;
      used.add(go);
      if (atEnd) chain.push(go); else chain.unshift(go);
    }
  };
  grow(true); grow(false);
  if (chain.length < 3) return null;
  const pts = chain.map((i) => M.P[i]), o = meanOf(pts), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) { const d = sub3(p, o); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += d[i] * d[j]; }
  const [small, mid, big] = eigen(S);
  if (!(mid.value > 1e-4 * big.value)) return null;   // a straight line
  const axis = unit(small.vector), c = circleFit(pts, axis);
  return c && c.flat ? { shape: 'arc', radius: c.radius, center: c.center, axis } : null;
}

/** The triangle of a soup whose middle is nearest `p` (−1 when the soup is empty). */
export function nearestTriangle(T, p) {
  let best = -1, d = Infinity;
  for (let t = 0; t * 9 + 8 < T.length; t++) {
    const m = mul3(add3(add3(corner(T, t, 0), corner(T, t, 1)), corner(T, t, 2)), 1 / 3), x = len3(sub3(m, p));
    if (x < d) { d = x; best = t; }
  }
  return best;
}

export function arcPath(center, a, b, n = 24) {
  const u = sub3(a, center), w = sub3(b, center), r = len3(u), e = unit(u);
  const th = Math.acos(Math.max(-1, Math.min(1, dot3(e, unit(w))))), f = unit(sub3(w, mul3(e, dot3(w, e))));
  return Array.from({ length: n + 1 }, (_, i) => add3(center, add3(mul3(e, r * Math.cos(th * i / n)), mul3(f, r * Math.sin(th * i / n)))));
}
export function circlePath(center, axisTip, through, n = 64) {
  const axis = unit(sub3(axisTip, center));
  let d = sub3(through, center); d = sub3(d, mul3(axis, dot3(d, axis)));
  const r = len3(sub3(through, center)), e = len3(d) > 1e-9 ? unit(d) : basis(axis)[0], f = cross3(axis, e);
  return Array.from({ length: n + 1 }, (_, i) => add3(center, add3(mul3(e, r * Math.cos(2 * Math.PI * i / n)), mul3(f, r * Math.sin(2 * Math.PI * i / n)))));
}

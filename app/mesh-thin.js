/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: numbers only; no words of its own. */
/**
 * mesh-thin.js — fewer triangles for a mesh that is over a size limit (MW.1626), DOM-free, no imports. Quadric edge collapse:
 * each vertex holds the squared distance to the planes of its triangles; the cheapest edge is collapsed first, to whichever
 * of its middle and its two ends is closest to those planes. A collapse that would pinch or open a closed surface (the link
 * condition) or turn a triangle over is skipped, so a closed mesh stays closed. Vertices on an edge between two colors, or on
 * an edge with other than two triangles, do not move.
 *
 *   thinMesh(pos, tri, target, { color, lockColors, onProgress }) → { pos: Float64Array, tri: Uint32Array, keep: Int32Array }
 *     pos x y z per vertex, tri three vertex numbers per triangle; keep[i] = the input triangle output triangle i came from
 *     (so a color per triangle is carried through); color = an integer per input triangle. The result can hold more than
 *     `target` when no further collapse is allowed.
 */
export function thinMesh(pos, tri, target, { color = null, lockColors = true, onProgress = null } = {}) {
  const nv = pos.length / 3, nt = tri.length / 3;
  const P = Float64Array.from(pos), T = Uint32Array.from(tri);
  const Q = new Float64Array(nv * 10), alive = new Uint8Array(nt).fill(1), lock = new Uint8Array(nv);
  const vt = Array.from({ length: nv }, () => []);

  const normalOf = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    vt[a].push(t); vt[b].push(t); vt[c].push(t);
    const n = normalOf(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c * 3], P[c * 3 + 1], P[c * 3 + 2]);
    const l = Math.hypot(n[0], n[1], n[2]);
    if (!(l > 0)) continue;
    const x = n[0] / l, y = n[1] / l, z = n[2] / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]);
    for (const v of [a, b, c]) {
      const o = v * 10;
      Q[o] += x * x; Q[o + 1] += x * y; Q[o + 2] += x * z; Q[o + 3] += x * d; Q[o + 4] += y * y; Q[o + 5] += y * z; Q[o + 6] += y * d; Q[o + 7] += z * z; Q[o + 8] += z * d; Q[o + 9] += d * d;
    }
  }
  // edges: how many triangles, and whether the two have different colors
  const edges = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a;
    const e = edges.get(key);
    if (!e) edges.set(key, { n: 1, c: color ? color[t] : 0, mixed: false });
    else { e.n++; if (color && color[t] !== e.c) e.mixed = true; }
  }
  for (const [key, e] of edges) if (e.n !== 2 || (lockColors && e.mixed)) { lock[Math.floor(key / nv)] = 1; lock[key % nv] = 1; }

  // cost of collapsing a—b → [error, x, y, z]; a locked end keeps its place
  const errorAt = (o, x, y, z) => o[0] * x * x + 2 * o[1] * x * y + 2 * o[2] * x * z + 2 * o[3] * x + o[4] * y * y + 2 * o[5] * y * z + 2 * o[6] * y + o[7] * z * z + 2 * o[8] * z + o[9];
  const q = new Float64Array(10);
  const cost = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const spots = [];
    if (lock[a]) spots.push(a); else if (lock[b]) spots.push(b);
    let best = null;
    const tryAt = (x, y, z) => { const e = errorAt(q, x, y, z); if (!best || e < best[0]) best = [e, x, y, z]; };
    if (spots.length) tryAt(P[spots[0] * 3], P[spots[0] * 3 + 1], P[spots[0] * 3 + 2]);
    else {
      tryAt((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2);
      tryAt(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]); tryAt(P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
    }
    // among edges that cost nothing (flat faces) the short ones go first, so no vertex gathers long slivers
    best[0] = Math.max(0, best[0]) + 1e-9 * ((P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2);
    return best;
  };

  // a binary heap of candidate edges; stale entries are recognised when they come out
  const hE = [], hA = [], hB = [];
  const swap = (i, j) => { let v = hE[i]; hE[i] = hE[j]; hE[j] = v; v = hA[i]; hA[i] = hA[j]; hA[j] = v; v = hB[i]; hB[i] = hB[j]; hB[j] = v; };
  const push = (e, a, b) => { let i = hE.length; hE.push(e); hA.push(a); hB.push(b); while (i > 0) { const j = (i - 1) >> 1; if (hE[j] <= hE[i]) break; swap(i, j); i = j; } };
  const pop = () => {
    swap(0, hE.length - 1);
    const out = [hE.pop(), hA.pop(), hB.pop()];
    for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hE.length && hE[l] < hE[m]) m = l; if (r < hE.length && hE[r] < hE[m]) m = r; if (m === i) break; swap(i, m); i = m; }
    return out;
  };
  for (const key of edges.keys()) { const a = Math.floor(key / nv), b = key % nv; if (!(lock[a] && lock[b])) push(cost(a, b)[0], a, b); }
  edges.clear();

  const gone = new Uint8Array(nv);
  const neighbours = (v) => { const s = new Set(); for (const t of vt[v]) if (alive[t]) for (let k = 0; k < 3; k++) { const x = T[t * 3 + k]; if (x !== v) s.add(x); } return s; };
  const turnsOver = (v, other, x, y, z) => {
    for (const t of vt[v]) {
      if (!alive[t]) continue;
      const i = T[t * 3], j = T[t * 3 + 1], k = T[t * 3 + 2];
      if (i === other || j === other || k === other) continue;
      const before = normalOf(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[j * 3], P[j * 3 + 1], P[j * 3 + 2], P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
      const at = (w) => (w === v ? [x, y, z] : [P[w * 3], P[w * 3 + 1], P[w * 3 + 2]]);
      const A = at(i), B = at(j), C = at(k), after = normalOf(...A, ...B, ...C);
      if (before[0] * after[0] + before[1] * after[1] + before[2] * after[2] <= 0) return true;
    }
    return false;
  };

  let live = nt, steps = 0;
  const toRemove = Math.max(1, nt - target);
  while (live > target && hE.length) {
    let [e0, a, b] = pop();
    if (gone[a] || gone[b] || (lock[a] && lock[b])) continue;
    if (lock[b]) { const s = a; a = b; b = s; }   // the locked one stays
    let shared = 0;
    for (const t of vt[a]) if (alive[t] && (T[t * 3] === b || T[t * 3 + 1] === b || T[t * 3 + 2] === b)) shared++;
    if (!shared) continue;
    const c = cost(a, b);
    if (c[0] > e0 * (1 + 1e-9) + 1e-18) { push(c[0], a, b); continue; }   // made before its ends' planes grew: back at today's cost
    const na = neighbours(a), nb = neighbours(b);
    let common = 0;
    for (const x of na) if (x !== b && nb.has(x)) common++;
    if (common > shared || (na.size <= 3 && nb.size <= 3)) continue;   // would pinch the surface, or flatten a smallest solid
    const [, x, y, z] = c;
    if (turnsOver(a, b, x, y, z) || turnsOver(b, a, x, y, z)) continue;
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z;
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    gone[b] = 1;
    for (const t of vt[b]) {
      if (!alive[t]) continue;
      if (T[t * 3] === a || T[t * 3 + 1] === a || T[t * 3 + 2] === a) { alive[t] = 0; live--; continue; }
      for (let k = 0; k < 3; k++) if (T[t * 3 + k] === b) T[t * 3 + k] = a;
      vt[a].push(t);
    }
    vt[b] = [];
    vt[a] = vt[a].filter((t) => alive[t]);
    for (const x2 of neighbours(a)) push(cost(a, x2)[0], a, x2);
    if (onProgress && ++steps % 2048 === 0) onProgress(Math.min(1, (nt - live) / toRemove));
  }

  const map = new Int32Array(nv).fill(-1), outP = [], outT = new Uint32Array(live * 3), keep = new Int32Array(live);
  let n = 0;
  for (let t = 0; t < nt; t++) {
    if (!alive[t]) continue;
    keep[n] = t;
    for (let k = 0; k < 3; k++) {
      const v = T[t * 3 + k];
      if (map[v] < 0) { map[v] = outP.length / 3; outP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      outT[n * 3 + k] = map[v];
    }
    n++;
  }
  return { pos: Float64Array.from(outP), tri: outT, keep };
}

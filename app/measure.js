/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure.js — the geometry behind Measure in the IFC view (0.4 B6). No DOM, no three.js: bin/test-bimcraft.mjs --measure
 * runs it in Node; viewer3d.js does the picking and drawing.
 *
 *   runOf(batch, key)                        → r (the element's run in the batch) or −1
 *   faceRegion(batch, r, seedTri, tolDeg)    → { area, tris: [triangle indices], normal } the flat face a picked
 *                                               triangle belongs to: its element's triangles that share an edge with it,
 *                                               chain on, and lie in its plane (normal within tolDeg, same offset)
 *   snapTo(points, edges, cursor, project)   → { kind: 'vertex' | 'edge', point } | null   the nearest corner within
 *                                               `vertexPx`, else the nearest point on an edge within `edgePx`, on screen
 *   distance(a, b) / ifcDelta(a, b)          metres; the difference in IFC axes [ΔX, ΔY, ΔZ] (viewer is Y up: IFC Y = −z)
 *   fmtLength(m) / fmtArea(m2)               "3.25 m", "1.20 m²"
 */
import { runEdges, weld } from './ifc-vis.js';
import { fmtLen, fmtArea as fmtModelArea, getDisplayUnits } from './model-units.js';
import { cross3 as cross, dot3 as dot, len3 as len, sub3 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export { runEdges };

export function runOf(batch, key) {
  const ids = batch.elems.ids;
  for (let r = 0; r < ids.length; r++) if (ids[r] === key) return r;
  return -1;
}


// PERF.81: faceRegion used to rebuild a string-keyed edge Map of the WHOLE element on every call, and Measure calls it on every
// pointer move (2.2 s a move at the 95th percentile on a 23 MB IFC). The edge table now depends only on the batch and the
// element, so it is built once per element (numeric keys over quantised vertex ids) and the answer is kept per seed triangle.
// Same triangles, same order, same area as before (faceRegionSlow below is the old code, kept for the test).
const ADJ = new WeakMap();   // batch -> { P, I, runs: Map(run -> { t0, eid, start, list, out: Map(seed|tol -> result) }) }
function runsOf(batch) {
  let b = ADJ.get(batch);
  if (!b || b.P !== batch.positions || b.I !== batch.indices) { b = { P: batch.positions, I: batch.indices, runs: new Map() }; ADJ.set(batch, b); }
  return b.runs;
}
function adjacency(batch, r) {
  const runs = runsOf(batch), t0 = batch.elems.t0[r];
  let a = runs.get(r);
  if (!a) runs.set(r, a = { t0, ...edgeIndex(batch.positions, batch.indices, t0, batch.elems.tn[r]), out: new Map() });
  return a;
}
/** Take an edge table that was built elsewhere (hoverTables, in a worker) for element r of the batch. */
export function adoptFaces(batch, r, index) {
  const runs = runsOf(batch);
  if (!runs.has(r)) runs.set(r, { t0: batch.elems.t0[r], ...index, out: new Map() });
}

/**
 * Which triangles share each edge, edges welded by position, as typed arrays (they move between threads): triangle t (from 0)
 * has edges eid[t*3 … t*3+2] (−1: its ends are one place), and edge e has triangles list[start[e] … start[e+1]−1], in order.
 */
export function edgeIndex(P, I, t0, tn) {
  const { ids: tv, count } = weld(P, tn * 3, I, t0 * 3), K = count + 1;
  const eid = new Int32Array(tn * 3).fill(-1), size = new Int32Array(tn * 3), seen = new Map();
  let edges = 0;
  for (let i = 0; i < tn * 3; i++) {
    const x = tv[i], y = tv[i % 3 === 2 ? i - 2 : i + 1];
    if (x === y) continue;
    const key = x < y ? x * K + y : y * K + x;
    let e = seen.get(key);
    if (e === undefined) seen.set(key, e = edges++);
    eid[i] = e;
    size[e]++;
  }
  const start = new Int32Array(edges + 1);
  for (let e = 0; e < edges; e++) start[e + 1] = start[e] + size[e];
  const list = new Int32Array(start[edges]), at = start.slice(0, edges);
  for (let i = 0; i < tn * 3; i++) if (eid[i] >= 0) list[at[eid[i]]++] = (i / 3) | 0;
  return { eid, start, list };
}

/** The element's triangles by first corner, each chain in the element's order, as typed arrays. */
export function cornerIndex(I, t0, tn) {
  let lo = Infinity, hi = 0;
  for (let t = t0; t < t0 + tn; t++) { const a = I[t * 3]; if (a < lo) lo = a; if (a > hi) hi = a; }
  if (!tn) lo = 0;
  const head = new Int32Array(hi - lo + 1).fill(-1), next = new Int32Array(tn);
  for (let k = tn - 1; k >= 0; k--) { const a = I[(t0 + k) * 3] - lo; next[k] = head[a]; head[a] = k; }
  return { lo, head, next };
}

/** The triangle of t0 … t0 + tn with these corner indices, the first one as a scan finds it, else −1. → (a, b, c) => t */
export function cornerTable(I, t0, tn, { lo, head, next } = cornerIndex(I, t0, tn)) {
  return (a, b, c) => {
    for (let k = head[a - lo] ?? -1; k >= 0; k = next[k]) if (I[(t0 + k) * 3 + 1] === b && I[(t0 + k) * 3 + 2] === c) return t0 + k;
    return -1;
  };
}

/** The distinct corners of edges (x y z …), to 0.1 mm: in the order first seen, each as last seen. → [[x, y, z]] */
export function corners(edges) {
  const n = edges.length / 3, { ids, count } = weld(edges, n), last = new Int32Array(count);
  for (let i = 0; i < n; i++) last[ids[i]] = i;
  return Array.from(last, (i) => [edges[i * 3], edges[i * 3 + 1], edges[i * 3 + 2]]);
}

/**
 * Everything Measure needs about an element before it can snap to it, as typed arrays. The page calls it for a small element
 * or a click; for a hover on a large one it runs as a job in the shared pool (compute/pool.js), on the copy elementCopy makes.
 *   matrix: the element's placement, 16 numbers, column by column
 *   → { edges: feature edges placed in the world, points: their corners, corners: cornerIndex, faces: edgeIndex }
 */
export function hoverTables({ positions: P, indices: I, matrix: m, t0 = 0, tn = I.length / 3 }) {
  const local = runEdges(P, I, t0, tn, 30), edges = new Float64Array(local.length);
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i], y = local[i + 1], z = local[i + 2], w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
    edges[i] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w;
    edges[i + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w;
    edges[i + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
  }
  return { edges, points: Float64Array.from(corners(edges).flat()), corners: cornerIndex(I, t0, tn), faces: edgeIndex(P, I, t0, tn) };
}

/** One element of a batch on its own, to hand to a worker: its stretch of the positions, its indices from 0, and where the stretch began. */
export function elementCopy(P, I, t0, tn) {
  let lo = Infinity, hi = 0;
  for (let i = t0 * 3; i < (t0 + tn) * 3; i++) { const v = I[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const indices = new Uint32Array(tn * 3);
  for (let i = 0; i < indices.length; i++) indices[i] = I[t0 * 3 + i] - lo;
  return { positions: P.slice(lo * 3, (hi + 1) * 3), indices, lo };
}

export function faceRegion(batch, r, seedTri, tolDeg = 1) {
  const E = batch.elems;
  const t0 = E.t0[r], tEnd = t0 + E.tn[r];
  if (seedTri < t0 || seedTri >= tEnd) return faceRegionSlow(batch, r, seedTri, tolDeg);   // out of its element: the old early-out
  const A = adjacency(batch, r), ck = seedTri + '|' + tolDeg;
  const hit = A.out.get(ck);
  if (hit) return { area: hit.area, tris: hit.tris.slice(), normal: hit.normal.slice() };
  const P = batch.positions, I = batch.indices;
  const v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const tri = (t) => [v(I[t * 3]), v(I[t * 3 + 1]), v(I[t * 3 + 2])];
  const nrm = (t) => { const [a, b, c] = tri(t); const n = cross(sub(b, a), sub(c, a)); const l = len(n); return { n: l ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0], area: l / 2 }; };
  const seed = nrm(seedTri);
  if (!seed.area) return { area: 0, tris: [], normal: seed.n };
  const cos = Math.cos(tolDeg * Math.PI / 180), d0 = dot(seed.n, tri(seedTri)[0]);
  const span = len(sub(v(I[t0 * 3]), v(I[(tEnd - 1) * 3]))) + 1;
  // the flood looks at every triangle of a big face: the same sums as nrm and dot, without an array for each
  const [sx, sy, sz] = seed.n, tol = 1e-4 * span + 1e-6;
  const near = (o) => Math.abs(sx * P[o] + sy * P[o + 1] + sz * P[o + 2] - d0) <= tol;
  let lastArea = 0;   // of the triangle flat() looked at
  const flat = (t) => {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    lastArea = l / 2;
    return l / 2 > 0 && (nx / l) * sx + (ny / l) * sy + (nz / l) * sz >= cos && near(a) && near(b) && near(c);
  };
  const { eid, start, list } = A, got = new Uint8Array(tEnd - t0), out = [seedTri], todo = [seedTri], areas = [seed.area];
  got[seedTri - t0] = 1;
  let area = 0;
  while (todo.length) {
    const t = todo.pop();
    area += areas.pop();
    for (let j = 0; j < 3; j++) {
      const e = eid[(t - t0) * 3 + j];
      if (e < 0) continue;
      for (let k = start[e]; k < start[e + 1]; k++) {
        const u = t0 + list[k];
        if (!got[u - t0] && flat(u)) { got[u - t0] = 1; out.push(u); todo.push(u); areas.push(lastArea); }
      }
    }
  }
  const res = { area, tris: out, normal: seed.n };
  if (A.out.size > 256) A.out.clear();
  A.out.set(ck, res);
  return { area, tris: res.tris.slice(), normal: seed.n.slice() };
}

/** The code before PERF.81, kept as the reference the test compares against. */
export function faceRegionSlow(batch, r, seedTri, tolDeg = 1) {
  const P = batch.positions, I = batch.indices, E = batch.elems;
  const t0 = E.t0[r], tEnd = t0 + E.tn[r];
  const v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const tri = (t) => [v(I[t * 3]), v(I[t * 3 + 1]), v(I[t * 3 + 2])];
  const nrm = (t) => { const [a, b, c] = tri(t); const n = cross(sub(b, a), sub(c, a)); const l = len(n); return { n: l ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0], area: l / 2 }; };
  const seed = nrm(seedTri);
  if (seedTri < t0 || seedTri >= tEnd || !seed.area) return { area: 0, tris: [], normal: seed.n };
  const cos = Math.cos(tolDeg * Math.PI / 180), d0 = dot(seed.n, tri(seedTri)[0]);
  const span = len(sub(v(I[t0 * 3]), v(I[(tEnd - 1) * 3]))) + 1;
  const flat = (t) => { const x = nrm(t); return x.area > 0 && dot(x.n, seed.n) >= cos && tri(t).every((p) => Math.abs(dot(seed.n, p) - d0) <= 1e-4 * span + 1e-6); };
  // edges by quantised position: the element's triangles that touch each edge
  const q = (i) => Math.round(P[i * 3] * 1e4) + ',' + Math.round(P[i * 3 + 1] * 1e4) + ',' + Math.round(P[i * 3 + 2] * 1e4);
  const byEdge = new Map();
  for (let t = t0; t < tEnd; t++) {
    const k = [q(I[t * 3]), q(I[t * 3 + 1]), q(I[t * 3 + 2])];
    for (let j = 0; j < 3; j++) {
      const a = k[j], b = k[(j + 1) % 3];
      if (a === b) continue;
      const key = a < b ? a + '|' + b : b + '|' + a;
      if (!byEdge.has(key)) byEdge.set(key, []);
      byEdge.get(key).push(t);
    }
  }
  const out = new Set([seedTri]), todo = [seedTri];
  let area = 0;
  while (todo.length) {
    const t = todo.pop();
    area += nrm(t).area;
    const k = [q(I[t * 3]), q(I[t * 3 + 1]), q(I[t * 3 + 2])];
    for (let j = 0; j < 3; j++) {
      const a = k[j], b = k[(j + 1) % 3];
      for (const u of byEdge.get(a < b ? a + '|' + b : b + '|' + a) || []) if (!out.has(u) && flat(u)) { out.add(u); todo.push(u); }
    }
  }
  return { area, tris: [...out], normal: seed.n };
}

/**
 * Snap on screen. points: [[x, y, z]…] corners; edges: flat [x y z x y z …] segments; cursor: [px, py];
 * project(p) → [px, py] or null (behind the camera). → { kind, point } | null.
 */
export function snapTo(points, edges, cursor, project, { vertexPx = 10, edgePx = 8 } = {}) {
  let best = null, bd = vertexPx;
  for (const p of points) {
    const s = project(p);
    if (!s) continue;
    const d = Math.hypot(s[0] - cursor[0], s[1] - cursor[1]);
    if (d <= bd) { bd = d; best = { kind: 'vertex', point: p }; }
  }
  if (best) return best;
  bd = edgePx;
  for (let i = 0; i + 5 < edges.length; i += 6) {
    const a = [edges[i], edges[i + 1], edges[i + 2]], b = [edges[i + 3], edges[i + 4], edges[i + 5]];
    const sa = project(a), sb = project(b);
    if (!sa || !sb) continue;
    const dx = sb[0] - sa[0], dy = sb[1] - sa[1], l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((cursor[0] - sa[0]) * dx + (cursor[1] - sa[1]) * dy) / l2)) : 0;
    const d = Math.hypot(sa[0] + t * dx - cursor[0], sa[1] + t * dy - cursor[1]);
    if (d <= bd) { bd = d; best = { kind: 'edge', point: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])] }; }   // linear in 3D: fine for the short spans a pixel tolerance allows
  }
  return best;
}

export const distance = (a, b) => len(sub(b, a));
/** Prefer an orthogonal measurement when its endpoint is within a small screen tolerance. */
export function axisSnap(a, b, cursor, project, tolerancePx = 12) {
  let best = b, bestPx = tolerancePx;
  for (let i = 0; i < 3; i++) {
    const p = [...a]; p[i] = b[i];
    const s = project(p);
    if (!s) continue;
    const d = Math.hypot(s[0] - cursor[0], s[1] - cursor[1]);
    if (d < bestPx && Math.abs(p[i] - a[i]) > 1e-6) { best = p; bestPx = d; }
  }
  return best;
}
/**
 * GH.3-C: the end point of a measured segment held orthogonal: only the longest component of the move from a to b is kept
 * (viewer axes, Y up). planOnly (looking straight down: a plan) allows the two horizontal axes only. → { point, axis: 0|1|2 }
 */
export function orthoPoint(a, b, planOnly = false) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const axes = planOnly ? [0, 2] : [0, 1, 2];
  let axis = axes[0];
  for (const k of axes) if (Math.abs(d[k]) > Math.abs(d[axis])) axis = k;
  const point = [...a]; point[axis] = b[axis];
  return { point, axis };
}
export const ifcDelta = (a, b) => [b[0] - a[0], -(b[2] - a[2]), b[1] - a[1]];
const trim = (v, d) => v.toFixed(d).replace(/\.?0+$/, '') || '0';
export const fmtLength = (m) => fmtLen(m * 1000, getDisplayUnits(), { unit: true });
export const fmtArea = (m2) => fmtModelArea(m2 * 1e6, getDisplayUnits());
export { trim };

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-measure.js — measuring a point cloud in a level's plan (0.17, /suggest s-3347): a box of points, a section, a pipe fitted to the points, a flat
 * face fitted to them, and how far the points lie from a modeled pipe run. No DOM, no three.js (node tools/bimcraft-test/cloud-measure-test.mjs).
 * The assistant tools (cloud-agents.js) answer with these; every number is a MEASUREMENT of the scan, for a person to confirm.
 *
 * A cloud here is { pos: Float32Array (3 per point), n, M (column-major 4 × 4: positions → the level's plan, mm; z above the level), rgb?, cls? }.
 *
 *   selectBox(cloud, { min, max }, crop?) → { xyz: Float64Array (3 per point), idx: Int32Array, total }     the points inside the box (plan mm)
 *   thin(sel, max) → the same, evenly thinned to at most `max` points
 *   boundsOf(xyz) → { min, max } | null
 *   section(sel, { axis: 'x'|'y'|'z', cell, max }) → { points: [[u, v]…], cell }   one point per grid cell of the selection seen along `axis`
 *   fitPipe(sel, { axis, tolMm, minDiameter, maxDiameter }) → { from, to, direction, diameter, rmsMm, inlierShare, arcDeg, points, confidence } | null
 *   fitPlane(sel, { tolMm }) → { point, normal, rmsMm, inlierShare, size: [a, b], points } | null
 *   runDeviation(cloud, points, od, { searchMm, tolMm }) → { segments: [...], points, medianMm, p95Mm, withinShare }
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
const r1 = (v) => Math.round(v * 10) / 10;

/** A small seeded generator, so the same points give the same answer. */
const seeded = (s = 1) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

export function selectBox(cloud, { min, max }, crop = null) {
  const { pos, n, M } = cloud, idx = [], out = [];
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const px = M[0] * x + M[4] * y + M[8] * z + M[12];
    if (px < min[0] || px > max[0]) continue;
    const py = M[1] * x + M[5] * y + M[9] * z + M[13];
    if (py < min[1] || py > max[1]) continue;
    const pz = M[2] * x + M[6] * y + M[10] * z + M[14];
    if (pz < min[2] || pz > max[2]) continue;
    if (crop) {   // the person's crop box (cloud-slice.js slicePoints): what they hid is not there for the assistant either
      const q = crop.m;
      const inside = Math.abs(q[0] * x + q[4] * y + q[8] * z + q[12]) <= crop.half[0] && Math.abs(q[1] * x + q[5] * y + q[9] * z + q[13]) <= crop.half[1] && Math.abs(q[2] * x + q[6] * y + q[10] * z + q[14]) <= crop.half[2];
      if (crop.hide ? inside : !inside) continue;
    }
    idx.push(i); out.push(px, py, pz);
  }
  return { xyz: Float64Array.from(out), idx: Int32Array.from(idx), total: idx.length };
}

export function thin(sel, max) {
  const n = sel.idx.length;
  if (n <= max) return sel;
  const xyz = new Float64Array(max * 3), idx = new Int32Array(max);
  for (let k = 0; k < max; k++) {
    const i = Math.floor((k * n) / max);
    xyz.set(sel.xyz.subarray(i * 3, i * 3 + 3), k * 3); idx[k] = sel.idx[i];
  }
  return { xyz, idx, total: sel.total };
}

export function boundsOf(xyz) {
  if (!xyz.length) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xyz.length; i += 3) for (let k = 0; k < 3; k++) { const v = xyz[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}

const PLANE = { x: [1, 2], y: [0, 2], z: [0, 1] };
export function section(sel, { axis = 'z', cell = 10, max = 3000 } = {}) {
  const [u, v] = PLANE[axis];
  let size = cell;
  for (;;) {
    const seen = new Map();
    for (let i = 0; i < sel.xyz.length; i += 3) {
      const k = Math.floor(sel.xyz[i + u] / size) + ':' + Math.floor(sel.xyz[i + v] / size);
      if (!seen.has(k)) seen.set(k, [r1(sel.xyz[i + u]), r1(sel.xyz[i + v])]);
      if (seen.size > max) break;
    }
    if (seen.size <= max) return { points: [...seen.values()], cell: size };
    size *= 1.6;
  }
}

/** Eigenvectors of a symmetric 3 × 3 (Jacobi), largest value first. */
function eigen3(a) {
  const m = a.map((r) => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(m[p][q]) < 1e-12) continue;
      const th = 0.5 * Math.atan2(2 * m[p][q], m[q][q] - m[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) { const x = m[k][p], y = m[k][q]; m[k][p] = c * x - s * y; m[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = m[p][k], y = m[q][k]; m[p][k] = c * x - s * y; m[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return [0, 1, 2].map((i) => ({ value: m[i][i], vector: [v[0][i], v[1][i], v[2][i]] })).sort((a2, b) => b.value - a2.value);
}

function covariance(xyz) {
  const n = xyz.length / 3, c = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += xyz[i * 3 + k] / n;
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    const d = [xyz[i * 3] - c[0], xyz[i * 3 + 1] - c[1], xyz[i * 3 + 2] - c[2]];
    for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) m[r][s] += (d[r] * d[s]) / n;
  }
  return { c, m };
}

const frameOf = (d) => { const u = unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); return [u, cross(d, u)]; };

/** The points seen along `d`, as [u, v] around `c`. */
function project(xyz, c, d) {
  const [u, v] = frameOf(d), n = xyz.length / 3, P = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = xyz[i * 3] - c[0], y = xyz[i * 3 + 1] - c[1], z = xyz[i * 3 + 2] - c[2];
    P[i * 2] = x * u[0] + y * u[1] + z * u[2]; P[i * 2 + 1] = x * v[0] + y * v[1] + z * v[2];
  }
  return { P, u, v };
}

function circle3(ax, ay, bx, by, cx, cy) {
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const x = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d, y = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  return { x, y, r: Math.hypot(ax - x, ay - y) };
}

/** Least squares circle through the points listed (Kåsa), then two geometric refinements. */
function circleLsq(P, list) {
  const n = list.length;
  if (n < 3) return null;
  let mx = 0, my = 0;
  for (const i of list) { mx += P[i * 2] / n; my += P[i * 2 + 1] / n; }
  let suu = 0, svv = 0, suv = 0, suz = 0, svz = 0, sz = 0;
  for (const i of list) {
    const u = P[i * 2] - mx, v = P[i * 2 + 1] - my, z = u * u + v * v;
    suu += u * u; svv += v * v; suv += u * v; suz += u * z; svz += v * z; sz += z;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return null;
  const a = (suz * svv - svz * suv) / det / 2, b = (svz * suu - suz * suv) / det / 2;
  let c = { x: mx + a, y: my + b, r: Math.sqrt(a * a + b * b + sz / n) };
  for (let it = 0; it < 8; it++) {   // the algebraic fit reads a short arc too small: walk to the geometric one
    let dx = 0, dy = 0, r = 0;
    for (const i of list) { const ex = c.x - P[i * 2], ey = c.y - P[i * 2 + 1]; r += Math.hypot(ex, ey) / n; }
    for (const i of list) { const ex = c.x - P[i * 2], ey = c.y - P[i * 2 + 1], L = Math.hypot(ex, ey) || 1e-9; dx += ((L - r) * ex) / L / n; dy += ((L - r) * ey) / L / n; }
    c = { x: c.x - dx * 2, y: c.y - dy * 2, r };
  }
  return c;
}

const inliersOf = (P, c, tol) => { const out = []; for (let i = 0; i < P.length / 2; i++) if (Math.abs(Math.hypot(P[i * 2] - c.x, P[i * 2 + 1] - c.y) - c.r) <= tol) out.push(i); return out; };

function ransacCircle(P, tol, rMin, rMax, tries, rand) {
  const n = P.length / 2;
  let best = null;
  for (let t = 0; t < tries; t++) {
    const i = (rand() * n) | 0, j = (rand() * n) | 0, k = (rand() * n) | 0;
    const c = circle3(P[i * 2], P[i * 2 + 1], P[j * 2], P[j * 2 + 1], P[k * 2], P[k * 2 + 1]);
    if (!c || c.r < rMin || c.r > rMax) continue;
    let count = 0;
    for (let q = 0; q < n; q++) if (Math.abs(Math.hypot(P[q * 2] - c.x, P[q * 2 + 1] - c.y) - c.r) <= tol) count++;
    if (!best || count > best.count) best = { ...c, count };
  }
  return best;
}

/** The circle of a direction: its inliers, refined, and how good it is. */
function score(xyz, c0, d, tol, rMin, rMax, tries) {
  const { P, u, v } = project(xyz, c0, d);
  const seed = ransacCircle(P, tol, rMin, rMax, tries, seeded(7));
  if (!seed) return null;
  let list = inliersOf(P, seed, tol), c = circleLsq(P, list);
  if (!c || c.r < rMin || c.r > rMax) return null;
  list = inliersOf(P, c, tol);
  c = circleLsq(P, list) || c;
  list = inliersOf(P, c, tol);
  if (list.length < 3) return null;
  let ss = 0;
  for (const i of list) ss += (Math.hypot(P[i * 2] - c.x, P[i * 2 + 1] - c.y) - c.r) ** 2;
  const rms = Math.sqrt(ss / list.length), share = list.length / (P.length / 2);
  return { d, P, u, v, c, list, rms, share, q: share / (1 + rms / tol) };
}

export function fitPipe(sel, { axis = 'auto', tolMm = 4, minDiameter = 8, maxDiameter = 1600 } = {}) {
  const small = thin(sel, 2500), xyz = small.xyz, n = xyz.length / 3;
  if (n < 30) return null;
  const { c: mid, m } = covariance(xyz), eig = eigen3(m);
  const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const dirs = AXES[axis] ? [AXES[axis]] : [...eig.map((e) => unit(e.vector)), AXES.x, AXES.y, AXES.z];
  const rMin = minDiameter / 2, rMax = maxDiameter / 2;
  let best = null;
  for (const d of dirs) { const s = d && score(xyz, mid, d, tolMm, rMin, rMax, 250); if (s && (!best || s.q > best.q)) best = s; }
  if (!best) return null;
  // tilt the axis until the circle is as tight as it gets (a run is rarely exactly along an axis of the box)
  for (let step = 4; step >= 0.25; step /= 2) {
    for (let moved = true, guard = 0; moved && guard < 8; guard++) {
      moved = false;
      const [u, v] = frameOf(best.d), a = Math.tan((step * Math.PI) / 180);
      for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const d = unit([0, 1, 2].map((k) => best.d[k] + a * (p * u[k] + q * v[k])));
        const s = score(xyz, mid, d, tolMm, rMin, rMax, 60);
        if (s && s.q > best.q * 1.002) { best = s; moved = true; break; }
      }
    }
  }
  const { d, c, u, v, list, rms, share, P } = best;
  let lo = Infinity, hi = -Infinity;
  const bins = new Uint8Array(36);
  for (const i of list) {
    const t = (xyz[i * 3] - mid[0]) * d[0] + (xyz[i * 3 + 1] - mid[1]) * d[1] + (xyz[i * 3 + 2] - mid[2]) * d[2];
    if (t < lo) lo = t; if (t > hi) hi = t;
    bins[Math.min(35, Math.floor(((Math.atan2(P[i * 2 + 1] - c.y, P[i * 2] - c.x) + Math.PI) / (2 * Math.PI)) * 36))] = 1;
  }
  const arc = bins.reduce((s, b) => s + b, 0) * 10, length = hi - lo;
  const at = (t) => [0, 1, 2].map((k) => r1(mid[k] + c.x * u[k] + c.y * v[k] + t * d[k]));
  // a rule, not a probability: enough of the circle seen, most points on it, a tight fit and a run longer than it is wide
  const confidence = arc >= 120 && share >= 0.7 && rms <= tolMm / 2 && length >= 2 * c.r ? 'high' : arc >= 90 && share >= 0.45 && length >= c.r ? 'medium' : 'low';
  return { from: at(lo), to: at(hi), direction: d.map((x) => Math.round(x * 10000) / 10000), diameter: r1(2 * c.r), lengthMm: r1(length), rmsMm: r1(rms), inlierShare: Math.round(share * 100) / 100, arcDeg: arc, points: list.length, confidence };
}

export function fitPlane(sel, { tolMm = 10 } = {}) {
  const small = thin(sel, 4000), xyz = small.xyz, n = xyz.length / 3;
  if (n < 30) return null;
  const rand = seeded(11), at = (i) => [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]];
  const near = (p, nr) => { const out = []; for (let i = 0; i < n; i++) if (Math.abs((xyz[i * 3] - p[0]) * nr[0] + (xyz[i * 3 + 1] - p[1]) * nr[1] + (xyz[i * 3 + 2] - p[2]) * nr[2]) <= tolMm) out.push(i); return out; };
  let best = null;
  for (let t = 0; t < 200; t++) {
    const a = at((rand() * n) | 0), nr = unit(cross(sub(at((rand() * n) | 0), a), sub(at((rand() * n) | 0), a)));
    if (!nr) continue;
    const list = near(a, nr);
    if (!best || list.length > best.length) best = list;
  }
  if (!best || best.length < 10) return null;
  const pts = new Float64Array(best.length * 3);
  best.forEach((i, k) => pts.set(at(i), k * 3));
  const { c, m } = covariance(pts), e = eigen3(m);
  let normal = unit(e[2].vector);
  const big = normal.reduce((b, x, k) => (Math.abs(x) > Math.abs(normal[b]) ? k : b), 0);
  if (normal[big] < 0) normal = normal.map((x) => -x);
  let ss = 0;
  const ext = [[Infinity, -Infinity], [Infinity, -Infinity]];
  for (let k = 0; k < best.length; k++) {
    const d = sub([pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]], c);
    ss += dot(d, normal) ** 2;
    for (let a = 0; a < 2; a++) { const t = dot(d, e[a].vector); if (t < ext[a][0]) ext[a][0] = t; if (t > ext[a][1]) ext[a][1] = t; }
  }
  return { point: c.map(r1), normal: normal.map((x) => Math.round(x * 10000) / 10000), rmsMm: r1(Math.sqrt(ss / best.length)), inlierShare: Math.round((best.length / n) * 100) / 100, size: [r1(ext[0][1] - ext[0][0]), r1(ext[1][1] - ext[1][0])], points: best.length };
}

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
/** How far the scanned surface lies from a modeled run's surface (positive = outside it), per straight leg. Points farther than `searchMm` from the surface are not the pipe's. */
export function runDeviation(cloud, points, od, { searchMm = 100, tolMm = 20, crop = null } = {}) {
  const R = od / 2, all = [], segments = [];
  for (let s = 1; s < points.length; s++) {
    const a = points[s - 1], b = points[s], ab = sub(b, a), L2 = dot(ab, ab);
    if (L2 < 1) continue;
    const pad = R + searchMm;
    const sel = thin(selectBox(cloud, { min: [0, 1, 2].map((k) => Math.min(a[k], b[k]) - pad), max: [0, 1, 2].map((k) => Math.max(a[k], b[k]) + pad) }, crop), 20000);
    const dev = [];
    for (let i = 0; i < sel.xyz.length; i += 3) {
      const ap = [sel.xyz[i] - a[0], sel.xyz[i + 1] - a[1], sel.xyz[i + 2] - a[2]], t = dot(ap, ab) / L2;
      if (t < 0 || t > 1) continue;
      const d = Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]) - R;
      if (Math.abs(d) <= searchMm) dev.push(d);
    }
    const abs = dev.map(Math.abs).sort((x, y) => x - y), signed = dev.slice().sort((x, y) => x - y);
    segments.push({ leg: s - 1, points: dev.length, medianMm: dev.length ? r1(pct(signed, 0.5)) : null, p95Mm: dev.length ? r1(pct(abs, 0.95)) : null, withinShare: dev.length ? Math.round((abs.filter((x) => x <= tolMm).length / abs.length) * 100) / 100 : null });
    for (const d of dev) all.push(d);
  }
  const abs = all.map(Math.abs).sort((x, y) => x - y), signed = all.slice().sort((x, y) => x - y);
  return { segments, points: all.length, medianMm: all.length ? r1(pct(signed, 0.5)) : null, p95Mm: all.length ? r1(pct(abs, 0.95)) : null, withinShare: all.length ? Math.round((abs.filter((x) => x <= tolMm).length / abs.length) * 100) / 100 : null };
}

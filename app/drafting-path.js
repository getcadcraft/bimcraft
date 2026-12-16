/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-path.js — what is drawn along a path in a view (MW.657): soft insulation loops, and the places a repeating detail stands.
 * No DOM, no imports: tools/bimcraft-test/drafting-view-test.mjs runs it in Node. Plan millimeters, angles in degrees.
 * A path is a list of points [[x, y]…] (an arc is handed in as short chords); `closed` joins the last to the first.
 *
 *   pathLength(pts, closed)                                    pointAt(pts, s, closed) → { p, dir: [dx, dy] }
 *   roundCorners(pts, closed, r)                               every corner becomes an arc of radius r (less on short legs)
 *   insulationLoops(pts, closed, { width, ratio }) → [[x, y]…]  one continuous line: round loops that touch the two faces of a band
 *       `width` across, one every `ratio` × width along the path, centered on it. Corners are rounded first, so the loops turn
 *       with the path. A path too long for its pitch gets fewer, longer loops (MAX_LOOPS).
 *   repeatPlaces(pts, closed, { spacing, fit, angle }) → [{ x, y, angle }]   from the start, every `spacing`; fit = stretch the
 *       spacing so the last one stands on the end of the path. Each turned with the path plus `angle`.
 *   setLength(pts, len) → pts with its far end moved along its last leg (or cut back) until the path is `len` long
 */
export const MAX_LOOPS = 2000, MAX_COPIES = 500;
export const MIN_WIDTH = 1, MIN_RATIO = 0.2, MAX_RATIO = 1.5;
const D = 180 / Math.PI;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const ring = (pts, closed) => (closed && pts.length > 2 ? [...pts, pts[0]] : pts);

export function pathLength(pts, closed = false) {
  const P = ring(pts, closed);
  let L = 0;
  for (let i = 1; i < P.length; i++) L += dist(P[i - 1], P[i]);
  return L;
}
/** The path measured once, so that many places along it are cheap: at(s) → { p, dir }. */
function walker(pts, closed) {
  const P = ring(pts, closed), at = [0];
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + dist(P[i - 1], P[i]));
  const L = at[at.length - 1];
  return { L, at(s) {
    const v = Math.max(0, Math.min(L, s));
    let lo = 1, hi = P.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] >= v) hi = m; else lo = m + 1; }
    while (lo < P.length - 1 && at[lo] - at[lo - 1] <= 0) lo++;
    const a = P[lo - 1], b = P[lo], len = at[lo] - at[lo - 1] || 1, k = (v - at[lo - 1]) / len;
    const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], dir };
  } };
}
export const pointAt = (pts, s, closed = false) => walker(pts, closed).at(s);

export function roundCorners(pts, closed, r) {
  const n = pts.length;
  if (n < 3 || !(r > 0)) return pts.slice();
  const out = [];
  for (let i = 0; i < n; i++) {
    const b = pts[i];
    if (!closed && (i === 0 || i === n - 1)) { out.push(b); continue; }
    const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], l1 = dist(a, b), l2 = dist(b, c);
    if (!(l1 > 0 && l2 > 0)) { out.push(b); continue; }
    const u = [(a[0] - b[0]) / l1, (a[1] - b[1]) / l1], v = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const theta = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));   // inside angle
    if (theta > Math.PI - 0.1 || theta < 0.05) { out.push(b); continue; }          // near enough straight, or doubling back
    const half = theta / 2, t = Math.min(r / Math.tan(half), l1 / 2, l2 / 2), rad = t * Math.tan(half);
    const bis = [u[0] + v[0], u[1] + v[1]], bl = Math.hypot(bis[0], bis[1]) || 1;
    const o = [b[0] + bis[0] / bl * rad / Math.sin(half), b[1] + bis[1] / bl * rad / Math.sin(half)];
    const p1 = [b[0] + u[0] * t, b[1] + u[1] * t], p2 = [b[0] + v[0] * t, b[1] + v[1] * t];
    const a0 = Math.atan2(p1[1] - o[1], p1[0] - o[0]);
    let sweep = Math.atan2(p2[1] - o[1], p2[0] - o[0]) - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 24)));
    for (let k = 0; k <= steps; k++) { const g = a0 + sweep * k / steps; out.push([o[0] + rad * Math.cos(g), o[1] + rad * Math.sin(g)]); }
  }
  return out;
}

export function insulationLoops(pts, closed, { width = 100, ratio = 0.4 } = {}) {
  const W = Math.max(MIN_WIDTH, +width || 100), k = Math.max(MIN_RATIO, Math.min(MAX_RATIO, +ratio || 0.4));
  if (!pts || pts.length < 2) return [];
  const w = walker(roundCorners(pts, closed, W / 2), closed), L = w.L;
  if (!(L > 0)) return [];
  let n = Math.max(2, Math.min(MAX_LOOPS, Math.round(L / (k * W))));
  if (closed && n % 2) n++;
  const p = L / n, r = Math.min(W / 2, 0.7 * p), mid = W / 2 - r;
  const out = [];
  const put = (s, t) => {
    const q = w.at(closed ? ((s % L) + L) % L : s), pt = [q.p[0] - q.dir[1] * t, q.p[1] + q.dir[0] * t], last = out[out.length - 1];
    if (!last || dist(last, pt) > 0.6) out.push(pt);
  };
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * p, up = i % 2 ? -1 : 1, STEPS = 8;
    for (let j = 0; j <= STEPS; j++) { const a = Math.PI * (1 - j / STEPS); put(s + r * Math.cos(a), up * (mid + r * Math.sin(a))); }
    if (i === n - 1 && !closed) break;
    const s0 = s + r, t0 = up * mid, s1 = s + p - r, t1 = -up * mid;   // across to the next loop, on the other face
    for (let j = 1; j < 4; j++) put(s0 + (s1 - s0) * j / 4, t0 + (t1 - t0) * j / 4);
  }
  if (closed && out.length) out.push([...out[0]]);
  return out;
}

export function repeatPlaces(pts, closed, { spacing = 225, fit = false, angle = 0 } = {}) {
  if (!pts || pts.length < 2 || !(+spacing > 0)) return [];
  const w = walker(pts, closed), L = w.L;
  let step = +spacing, n;
  if (fit) { const gaps = Math.max(1, Math.round(L / step)); step = L / gaps; n = closed ? gaps : gaps + 1; }
  else { n = Math.floor(L / step + 1e-9) + 1; if (closed && L - (n - 1) * step < 1e-6 && n > 1) n--; }
  n = Math.min(MAX_COPIES, n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = i * step, q = w.at(s);
    out.push({ x: q.p[0], y: q.p[1], angle: Math.atan2(q.dir[1], q.dir[0]) * D + (+angle || 0) });
  }
  return out;
}

export function setLength(pts, len) {
  const L = pathLength(pts);
  if (!(len > 0) || pts.length < 2 || !(L > 0)) return pts.slice();
  if (len >= L) {
    const a = pts[pts.length - 2], b = pts[pts.length - 1], l = dist(a, b) || 1, more = len - L;
    return [...pts.slice(0, -1), [b[0] + (b[0] - a[0]) / l * more, b[1] + (b[1] - a[1]) / l * more]];
  }
  const out = [pts[0]];
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (sum + l >= len) { const k = (len - sum) / (l || 1); out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]); break; }
    out.push(pts[i]); sum += l;
  }
  return out;
}

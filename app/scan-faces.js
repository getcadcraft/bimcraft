/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scan-faces.js — the faces of walls in a scan's plan slice, as lines the Wall tool can catch on (snap kind 'scanface'; cloud-slice-ui.js). No DOM.
 * Each FACE is fitted on its own, so a wall scanned from both sides gives two lines at any thickness over about 30 mm (scan-walls.js returns one
 * middle line per wall and drops two faces 150 to 200 mm apart, so it is not used here). Only faces parallel to one of two perpendicular
 * directions are found: a diagonal or curved wall gives no line.
 *
 *   scanFaces(xy, n, { angle }) → [{ a: [x, y], b: [x, y], points }]      xy = Float64Array, 2 per point, mm; angle = the walls' direction (squareAngle)
 *   nearestFace(faces, x, y, tol) → { p: [x, y], d, face } | null         the nearest point on a face line
 *   offFace(face, q) → mm                                                  how far a point lies from a face's line (the segment)
 */
const BIN = 10, BAND = 25, SIDE_LO = 30, SIDE_HI = 120, GAP = 450, MIN_LEN = 800, MIN_POINTS = 25;

const lower = (a, v) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; };

export function scanFaces(xy, n, { angle = 0 } = {}) {
  if (!(n >= 100)) return [];
  const r = (angle * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const u = new Float64Array(n), v = new Float64Array(n);
  for (let i = 0; i < n; i++) { const x = xy[2 * i], y = xy[2 * i + 1]; u[i] = x * c + y * s; v[i] = y * c - x * s; }
  const back = (a, b) => [a * c - b * s, a * s + b * c];
  const out = [];
  const along = (P, Q, dir) => {   // P = across, Q = along
    const order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    order.sort((i, j) => P[i] - P[j]);
    const sp = new Float64Array(n), sq = new Float64Array(n);
    for (let k = 0; k < n; k++) { sp[k] = P[order[k]]; sq[k] = Q[order[k]]; }
    const bins = new Map();
    for (let i = 0; i < n; i++) { const b = Math.floor(P[i] / BIN); bins.set(b, (bins.get(b) || 0) + 1); }
    const h = (b) => bins.get(b) || 0;
    const peaks = [];
    for (const b of bins.keys()) { const w = h(b - 1) + h(b) + h(b + 1); if (w >= MIN_POINTS && h(b) >= h(b - 1) && h(b) >= h(b + 1)) peaks.push({ b, w }); }
    peaks.sort((a, b) => b.w - a.w || a.b - b.b);
    const used = [];
    for (const pk of peaks) {
      if (used.some((q) => Math.abs(q - pk.b) <= 3)) continue;
      used.push(pk.b);
      let mid = (pk.b + 0.5) * BIN, from = 0, to = 0;
      for (let pass = 0; pass < 2; pass++) {   // the band, then centred on the mean of what it holds
        from = lower(sp, mid - BAND); to = lower(sp, mid + BAND);
        let sum = 0; for (let k = from; k < to; k++) sum += sp[k];
        if (to > from) mid = sum / (to - from);
      }
      if (to - from < MIN_POINTS) continue;
      const own = sq.slice(from, to).sort();
      const flush = (a, b, count) => {
        if (b - a < MIN_LEN || count < MIN_POINTS) return;
        // thin: a filled blob (a table, a sofa) goes on beside its edge; a face does not. Count what lies 30 to 120 mm to each side, less the densest
        // 30 mm of it, so one other face close by (a thin wall) is not taken for filling.
        const side = (sign) => {
          const strips = [];
          for (let o = SIDE_LO; o < SIDE_HI; o += BIN) {
            const lo = sign > 0 ? mid + o : mid - o - BIN; let k = 0;
            for (let j = lower(sp, lo), e = lower(sp, lo + BIN); j < e; j++) if (sq[j] >= a && sq[j] <= b) k++;
            strips.push(k);
          }
          let most = 0;
          for (let i = 0; i + 2 < strips.length; i++) most = Math.max(most, strips[i] + strips[i + 1] + strips[i + 2]);
          return strips.reduce((x, y) => x + y, 0) - most;
        };
        if (Math.max(side(1), side(-1)) > count / 2) return;
        out.push(dir === 'y' ? { a: back(mid, a), b: back(mid, b), points: count } : { a: back(a, mid), b: back(b, mid), points: count });
      };
      let start = own[0], prev = own[0], count = 0;
      for (let i = 0; i < own.length; i++) {
        if (own[i] - prev > GAP) { flush(start, prev, count); start = own[i]; count = 0; }
        prev = own[i]; count++;
      }
      flush(start, prev, count);
    }
  };
  along(u, v, 'y');
  along(v, u, 'x');
  return out;
}

const foot = (f, x, y) => {
  const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - f.a[0]) * dx + (y - f.a[1]) * dy) / l2));
  return [f.a[0] + dx * t, f.a[1] + dy * t];
};
export const offFace = (face, q) => { const p = foot(face, q[0], q[1]); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
export function nearestFace(faces, x, y, tol) {
  let best = null;
  for (const face of faces) { const p = foot(face, x, y), d = Math.hypot(x - p[0], y - p[1]); if (d <= tol && (!best || d < best.d)) best = { p, d, face }; }
  return best;
}

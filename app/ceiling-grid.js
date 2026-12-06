/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ceiling-grid.js — a suspended ceiling's panels (0.12 FX.612, lane B: ceiling plan for ceiling work). Pure geometry, no DOM.
 *   gridSpecOf(ceiling) → { u, v, ox, oy, angle } | null    the panel size (a preset's or the ceiling's own GridU x GridV), the origin
 *       (a picked point, else the outline box's centre less half a panel, as ceilingGrid always did) and the angle in degrees
 *   ceilingPanels(poly, holes, spec) → { lines, cuts, full, cut }
 *       lines  grid lines cut to the outline minus its holes, [x1, y1, x2, y2, …] (model mm, the outline's axes)
 *       cuts   a diagonal drawn through each CUT panel (one that the outline or a hole crosses), same shape, so the ceiling plan
 *              shows which panels are cut at the edges
 *       full   whole panels,  cut  cut panels (a panel count for Properties)
 * Tolerances are in mm; nothing here compares floats with ===.
 */
import { CEILING_PATTERNS } from './model-slabs.js';

const EPS = 0.5;                 // mm
const MAX_CELLS = 40000;         // a runaway grid (a 1 mm panel on a big roof) draws nothing instead of freezing the page

export function gridSpecOf(c) {
  if (!c || !c.pattern) return null;
  const p = CEILING_PATTERNS.find((x) => x.key === c.pattern);
  if (!p) return null;
  const u = p.key === 'custom' ? c.gridU : p.u, v = p.key === 'custom' ? c.gridV : p.v;
  if (!(u > 0) || !(v > 0)) return null;
  return { u, v, ox: Number.isFinite(c.gridX) ? c.gridX : null, oy: Number.isFinite(c.gridY) ? c.gridY : null, angle: Number(c.gridAngle) || 0 };
}

export function inRings(x, y, rings) {   // even-odd over the outline and its holes
  let n = 0;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) n++;
  }
  return n % 2 === 1;
}

/** The pieces of segment a-b that lie inside the rings. */
export function clipSeg(a, b, rings) {
  const ts = [0, 1];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    const ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, s = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
    if (t > 0 && t < 1 && s >= 0 && s < 1) ts.push(t);
  }
  ts.sort((m, n) => m - n);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1] - ts[i] < 1e-9) continue;
    const tm = (ts[i] + ts[i + 1]) / 2;
    if (!inRings(a[0] + dx * tm, a[1] + dy * tm, rings)) continue;
    const last = out[out.length - 1], p0 = [a[0] + dx * ts[i], a[1] + dy * ts[i]], p1 = [a[0] + dx * ts[i + 1], a[1] + dy * ts[i + 1]];
    if (last && Math.hypot(last[2] - p0[0], last[3] - p0[1]) < 1e-6) last[2] = p1[0], last[3] = p1[1];
    else out.push([p0[0], p0[1], p1[0], p1[1]]);
  }
  return out;
}

/** Does segment p-q pass through the open box [x0, x1] x [y0, y1] (shrunk by EPS)? Liang-Barsky. */
function segHitsBox(p, q, x0, y0, x1, y1) {
  x0 += EPS; y0 += EPS; x1 -= EPS; y1 -= EPS;
  if (!(x1 > x0 && y1 > y0)) return false;
  let t0 = 0, t1 = 1;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  for (const [pp, qq] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]]) {
    if (Math.abs(pp) < 1e-12) { if (qq < 0) return false; continue; }
    const r = qq / pp;
    if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}

export function ceilingPanels(poly, holes = [], spec = null) {
  const res = { lines: [], cuts: [], full: 0, cut: 0 };
  if (!spec || !(spec.u > 0) || !(spec.v > 0) || !poly?.length) return res;
  const { u, v } = spec;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const ox = Number.isFinite(spec.ox) ? spec.ox : (x0 + x1) / 2 - u / 2, oy = Number.isFinite(spec.oy) ? spec.oy : (y0 + y1) / 2 - v / 2;
  const ang = (spec.angle || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
  const to = (p) => [(p[0] - ox) * ca + (p[1] - oy) * sa, -(p[0] - ox) * sa + (p[1] - oy) * ca];   // world → grid frame
  const back = (p) => [ox + p[0] * ca - p[1] * sa, oy + p[0] * sa + p[1] * ca];                       // grid frame → world
  const rings = [poly, ...(holes || [])].map((r) => r.map(to));
  let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
  for (const [x, y] of rings[0]) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y); }
  const i0 = Math.floor(gx0 / u), i1 = Math.ceil(gx1 / u), j0 = Math.floor(gy0 / v), j1 = Math.ceil(gy1 / v);
  if ((i1 - i0) * (j1 - j0) > MAX_CELLS) return res;
  const push = (list, seg) => { const a = back([seg[0], seg[1]]), b = back([seg[2], seg[3]]); list.push(a[0], a[1], b[0], b[1]); };
  for (let i = i0 + 1; i < i1; i++) { const x = i * u; if (x > gx0 + 1e-6 && x < gx1 - 1e-6) for (const s of clipSeg([x, gy0 - 1], [x, gy1 + 1], rings)) if (Math.hypot(s[2] - s[0], s[3] - s[1]) > EPS) push(res.lines, s); }
  for (let j = j0 + 1; j < j1; j++) { const y = j * v; if (y > gy0 + 1e-6 && y < gy1 - 1e-6) for (const s of clipSeg([gx0 - 1, y], [gx1 + 1, y], rings)) if (Math.hypot(s[2] - s[0], s[3] - s[1]) > EPS) push(res.lines, s); }
  // panels: a whole panel has no outline or hole edge through it and its centre is inside
  const edges = [];
  for (const r of rings) for (let k = 0; k < r.length; k++) edges.push([r[k], r[(k + 1) % r.length]]);
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    const cx0 = i * u, cy0 = j * v, cx1 = cx0 + u, cy1 = cy0 + v;
    const crossed = edges.some(([p, q]) => segHitsBox(p, q, cx0, cy0, cx1, cy1));
    if (crossed) {
      const pieces = clipSeg([cx0, cy0], [cx1, cy1], rings).filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > EPS);
      const pieces2 = clipSeg([cx0, cy1], [cx1, cy0], rings).filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > EPS);
      if (!pieces.length && !pieces2.length && !inRings((cx0 + cx1) / 2, (cy0 + cy1) / 2, rings)) continue;   // only grazed
      res.cut++;
      for (const s of (pieces.length ? pieces : pieces2)) push(res.cuts, s);
    } else if (inRings((cx0 + cx1) / 2, (cy0 + cy1) / 2, rings)) res.full++;
  }
  return res;
}

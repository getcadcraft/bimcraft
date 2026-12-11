/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-cuts.js — beams cut back at columns (MW.271). Pure: no IFC, no DOM (tools/bimcraft-test/line-elements-test.mjs). Plan mm.
 *
 * The cut is derived: a beam keeps its two stored ends (the center-to-center line frame analysis reads); only its solid, its
 * length and volume leave out what lies inside a column, and `gap` more at each face. Only a column whose height range overlaps the
 * beam's depth and whose outline the beam's center line enters counts.
 *
 *   columnSpan(a, b, column) → [s0, s1] | null      where line a→b (mm from a, may be outside 0..L) lies inside the column's outline
 *   beamPieces(a, b, columns, { cut, gap, cutA, cutB }) → [[from, length]]   the solid's stretches along the beam. cut = the project's
 *       switch; cutA / cutB = '' (follow it) | 'on' | 'off' for the column at that end. Nothing left → the whole beam (never no beam).
 *   nearMiss(a, b, columns, reach = 300) → [{ end: 'a' | 'b', column, short }]   ends within `reach` of a column face, not touching
 */
export const NEAR = 300;
const EPS = 0.5;

export function columnSpan(a, b, c) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L > 0)) return null;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], rel = [a[0] - c.at[0], a[1] - c.at[1]];
  if (c.shape === 'round') {
    const r = c.width / 2, along = rel[0] * u[0] + rel[1] * u[1], h = along * along - (rel[0] * rel[0] + rel[1] * rel[1] - r * r);
    if (!(h > 0)) return null;
    const s = Math.sqrt(h);
    return 2 * s < EPS ? null : [-along - s, -along + s];
  }
  const ang = (c.angle || 0) * Math.PI / 180, cos = Math.cos(ang), sin = Math.sin(ang);
  const o = [rel[0] * cos + rel[1] * sin, -rel[0] * sin + rel[1] * cos], d = [u[0] * cos + u[1] * sin, -u[0] * sin + u[1] * cos];
  let lo = -Infinity, hi = Infinity;
  for (const [i, half] of [[0, c.width / 2], [1, c.depth / 2]]) {
    if (Math.abs(d[i]) < 1e-12) { if (Math.abs(o[i]) > half) return null; continue; }
    const t0 = (-half - o[i]) / d[i], t1 = (half - o[i]) / d[i];
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return hi - lo < EPS ? null : [lo, hi];
}

export function beamPieces(a, b, columns, { cut = false, gap = 0, cutA = '', cutB = '' } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [];
  for (const c of columns) {
    const sp = columnSpan(a, b, c);
    if (!sp) continue;
    const [s0, s1] = sp;
    if (s1 < -EPS || s0 > L + EPS) continue;
    const atA = s0 <= EPS, atB = s1 >= L - EPS;
    const wanted = atA || atB ? (atA && (cutA === 'on' || (cutA !== 'off' && cut))) || (atB && (cutB === 'on' || (cutB !== 'off' && cut))) : cut;
    if (wanted) out.push([s0 - gap, s1 + gap]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const pieces = [];
  let from = 0;
  for (const [s0, s1] of out) {
    if (s0 - from >= 1) pieces.push([from, Math.min(s0, L) - from]);
    from = Math.max(from, s1);
  }
  if (L - from >= 1) pieces.push([from, L - from]);
  const kept = pieces.filter((p) => p[1] >= 1);
  return kept.length ? kept : [[0, L]];
}

export function nearMiss(a, b, columns, reach = NEAR) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [];
  for (const end of ['a', 'b']) {
    let best = null, touching = false;
    for (const c of columns) {
      const sp = columnSpan(a, b, c);
      if (!sp) continue;
      const [s0, s1] = sp, at = end === 'a' ? 0 : L;
      if (at >= s0 - 1 && at <= s1 + 1) { touching = true; break; }
      const short = end === 'a' ? -s1 : s0 - L;   // the column's face lies this far beyond the end
      if (short > 1 && short <= reach && (!best || short < best.short)) best = { end, column: c, short };
    }
    if (!touching && best) out.push(best);
  }
  return out;
}

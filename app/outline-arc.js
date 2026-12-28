/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-arc.js — an arc edge of a drawn outline, kept as short straight pieces. No UI, no model.
 *   arcPieces(a, through, b) → { points, radius, sweep } | { error: key }
 *      the arc from a to b that passes through `through` (plan mm). `points` are the corners after a, ending exactly on b:
 *      one every 7.5 degrees or closer, and close enough that no piece is farther than 5 mm from the true arc (whichever gives
 *      more pieces), at most 96. A "straight arc" (the three points in a line, or two of them the same) is refused.
 */
export const ARC_MAX_STEP = 7.5 * Math.PI / 180, ARC_TOL = 5, ARC_MAX_PIECES = 96;
const TAU = 2 * Math.PI;
const mod = (x) => ((x % TAU) + TAU) % TAU;

export function arcPieces(a, through, b) {
  const refuse = { error: 'model.err.ol.arc' };
  const dx = b[0] - a[0], dy = b[1] - a[1], chord = Math.hypot(dx, dy);
  if (!(chord >= 1) || Math.hypot(through[0] - a[0], through[1] - a[1]) < 1 || Math.hypot(through[0] - b[0], through[1] - b[1]) < 1) return refuse;
  // worked from a, so that large plan coordinates keep their precision
  const px = through[0] - a[0], py = through[1] - a[1];
  const cr = dx * py - dy * px;
  if (Math.abs(cr) / chord < 1) return refuse;   // the passing point is within 1 mm of the straight line
  const d2 = 2 * cr, P2 = px * px + py * py, B2 = dx * dx + dy * dy;
  const ux = (B2 * py - P2 * dy) / d2, uy = (P2 * dx - B2 * px) / d2;
  const c = [a[0] + ux, a[1] + uy], r = Math.hypot(ux, uy);
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const toB = mod(Math.atan2(b[1] - c[1], b[0] - c[0]) - a0), toP = mod(Math.atan2(through[1] - c[1], through[0] - c[0]) - a0);
  const sweep = toP < toB ? toB : toB - TAU;   // the way round that meets the passing point
  const byChord = r > ARC_TOL ? 2 * Math.acos(1 - ARC_TOL / r) : ARC_MAX_STEP;
  const step = Math.min(ARC_MAX_STEP, byChord);
  const n = Math.max(1, Math.min(ARC_MAX_PIECES, Math.ceil(Math.abs(sweep) / step - 1e-9)));
  const points = [];
  for (let i = 1; i < n; i++) { const t = a0 + sweep * i / n; points.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  points.push([b[0], b[1]]);
  return { points, radius: r, sweep };
}

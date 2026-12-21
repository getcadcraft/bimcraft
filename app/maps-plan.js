/* SPDX-License-Identifier: Apache-2.0 */
/**
 * maps-plan.js — the map or aerial picture under a level's plan (0.16 MW.1125). No DOM, no three.js: plain numbers, so Node tests it.
 * maps-bim.js joins it to the shared map layers (the drape), the plan overlay hook and the sheets.
 *
 * A 2D map (affine) is [a, b, c, d, e, f] like a canvas transform: x' = a·x + c·y + e, y' = b·x + d·y + f.
 *
 *   affineOf(m4)                      the plan-flat part of a column-major 4×4 (the points sit at z = 0)
 *   mulA(A, B) · invA(A) · applyA(A, p)
 *   growBounds(b, mm)                 [x0, y0, x1, y1] grown each way
 *   footprintGrow(b, minMm)           the margin the plan's picture is grown by: a quarter of the larger side, at least minMm
 *   mapBoxOf(planToMap, bounds)       the bounding box in map units of a plan box (the model may be turned against map north)
 *   canvasSizeFor(bounds, maxPx)      → { w, h, k } the plan canvas and its pixels per plan mm (at most maxPx a side)
 *   drapeToCanvas({ box, w, h, planToMap, bounds, k })   the transform that carries the drape's pixels onto the plan canvas
 *   pxForPrint(bounds, ratio, dpi, min, max)             pixels a side for a print at 1:ratio
 *   creditLine(attribution, complete, words)             the one line of small print
 */
export const affineOf = (m) => [m[0], m[1], m[4], m[5], m[12], m[13]];
export const applyA = (A, p) => [A[0] * p[0] + A[2] * p[1] + A[4], A[1] * p[0] + A[3] * p[1] + A[5]];
/** A then B's own: (A∘B)(p) = A(B(p)). */
export const mulA = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
export function invA(A) {
  const det = A[0] * A[3] - A[1] * A[2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-300) return null;
  const a = A[3] / det, b = -A[1] / det, c = -A[2] / det, d = A[0] / det;
  return [a, b, c, d, -(a * A[4] + c * A[5]), -(b * A[4] + d * A[5])];
}
export const growBounds = (b, mm) => [b[0] - mm, b[1] - mm, b[2] + mm, b[3] + mm];
export const footprintGrow = (b, minMm = 30000) => Math.max(minMm, 0.25 * Math.max(b[2] - b[0], b[3] - b[1]));
export function mapBoxOf(planToMap, b) {
  const pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map((p) => applyA(planToMap, p));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
export function canvasSizeFor(b, maxPx = 2048) {
  const w = b[2] - b[0], h = b[3] - b[1], k = maxPx / Math.max(w, h);
  return { w: Math.max(16, Math.round(w * k)), h: Math.max(16, Math.round(h * k)), k };
}
/** Drape pixel (u, v) (v down; its box's minX at u = 0, maxY at v = 0) → map → plan mm → plan canvas pixel (x − x0)·k, (y1 − y)·k. */
export function drapeToCanvas({ box, w, h, planToMap, bounds, k }) {
  const mapToPlan = invA(planToMap);
  if (!mapToPlan) return null;
  const sx = (box.maxX - box.minX) / w, sy = (box.maxY - box.minY) / h;
  const drapeToMap = [sx, 0, 0, -sy, box.minX, box.maxY];
  const planToCanvas = [k, 0, 0, -k, -bounds[0] * k, bounds[3] * k];
  return mulA(planToCanvas, mulA(mapToPlan, drapeToMap));
}
export function pxForPrint(b, ratio, dpi = 150, min = 1024, max = 4096) {
  const mm = Math.max(b[2] - b[0], b[3] - b[1]) / Math.max(1, ratio);
  return Math.max(min, Math.min(max, Math.ceil(mm / 25.4 * dpi)));
}
/** The credit line: the layers' attribution; with the map still arriving, a note says so. '' when no layer has a credit and the map is whole. */
export function creditLine(attribution, complete, words) {
  const a = String(attribution || '').trim();
  if (!a && complete) return '';
  return (a ? words.credit(a) : '') + (complete ? '' : (a ? ' · ' : '') + words.partial());
}

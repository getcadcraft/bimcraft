/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — geometry only; the words on screen are in drafting-ui.js. */
/**
 * drafting-pattern.js — where a hatch region's pattern sits (MW.706): a start point (plan mm; in an elevation or drafting view, the
 * view's own mm) and an angle (degrees, counter-clockwise). No value, or 0, 0 and 0, is the drawing as it was. No DOM, no imports:
 * bin/test-plan-cad.mjs runs it in Node.
 *
 *   placeOf(d) → { origin: [x, y], angle } | null (not placed)        cleanOrigin(v) · cleanAngle(v) (-180 < a ≤ 180; bad → 0)
 *   inFrame(outer, holes, place, draw) → strokes [x1, y1, x2, y2, …]: the region is taken into the pattern's own axes, draw(outer,
 *       holes) fills it there as always, and the strokes are brought back
 *   edgeAngle(a, b) → the direction of a picked edge, -90 < a ≤ 90 (courses run along it, never upside down)
 *   placedFamilies(families, place) → line families { angle, x, y, dx, dy, dashes } moved and turned (x, y the line's base point;
 *       dx, dy along and across the line, so they do not change)
 */
const RAD = Math.PI / 180;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export function cleanAngle(v) {
  let a = num(v) % 360;
  if (a > 180) a -= 360; else if (a <= -180) a += 360;
  return a || 0;
}
export const cleanOrigin = (v) => [num(v?.[0]), num(v?.[1])];
export function placeOf(d) {
  const origin = cleanOrigin(d?.patternOrigin), angle = cleanAngle(d?.patternAngle);
  return origin[0] || origin[1] || angle ? { origin, angle } : null;
}
export function inFrame(outer, holes, place, draw) {
  if (!place) return draw(outer, holes);
  const c = Math.cos(place.angle * RAD), s = Math.sin(place.angle * RAD), [ox, oy] = place.origin;
  const to = (ring) => ring.map(([x, y]) => [(x - ox) * c + (y - oy) * s, -(x - ox) * s + (y - oy) * c]);
  const segs = draw(to(outer), (holes || []).map(to));
  const out = new Array(segs.length);
  for (let i = 0; i + 1 < segs.length; i += 2) { const u = segs[i], v = segs[i + 1]; out[i] = ox + u * c - v * s; out[i + 1] = oy + u * s + v * c; }
  return out;
}
export function edgeAngle(a, b) {
  let d = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
  if (d > 90) d -= 180; else if (d <= -90) d += 180;
  return Math.round(d * 1e9) / 1e9 || 0;
}
export function placedFamilies(families, place) {
  if (!place) return families;
  const c = Math.cos(place.angle * RAD), s = Math.sin(place.angle * RAD), [ox, oy] = place.origin;
  return families.map((f) => ({ ...f, angle: f.angle + place.angle, x: ox + f.x * c - f.y * s, y: oy + f.x * s + f.y * c }));
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plane-pick.js (0.14 MW.481): where a pointer ray in the 3D view meets a level's floor plane. No DOM, no three.js.
 *   levelHit(o, d, y, { minSlope })  o = ray origin, d = ray direction ([x, y, z], y up, same units), y = the plane's height
 *     → { p: [x, y, z] }                       the point on the plane
 *     → { err: 'level' }                       the ray runs (nearly) level with the plane: no useful point (looking along the floor)
 *     → { err: 'behind' }                      the plane is behind the viewer or the ray points away from it
 *   minSlope: the least sine of the angle between the ray and the plane that counts (default 0.1, about 5.7 degrees).
 *   The error is a code; the app words it (model.pick3d.err.level).
 */
export const MIN_SLOPE = 0.1;

export function levelHit(o, d, y, { minSlope = MIN_SLOPE } = {}) {
  const len = Math.hypot(d[0], d[1], d[2]);
  if (!(len > 0) || ![...o, ...d, y].every(Number.isFinite)) return { err: 'level' };
  if (Math.abs(d[1]) / len < minSlope) return { err: 'level' };
  const s = (y - o[1]) / d[1];
  if (!(s > 0)) return { err: 'behind' };
  return { p: [o[0] + d[0] * s, y, o[2] + d[2] * s] };
}

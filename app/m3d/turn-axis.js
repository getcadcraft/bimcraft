// SPDX-License-Identifier: Apache-2.0
// 0.14 MW.328: the axis a Rotate turn runs about (DOM-free). The turn about a point and an axis is
// translate to the point, rotate, translate back (vec.js rotation); the axis comes from an edge or from two points.
import { sub, norm, len, rotation, apply, EPS } from './vec.js';

/** Unit direction of the straight edge a→b; null if it is shorter than EPS. */
export function axisFromEdge(a, b) {
  const d = sub(b, a);
  return len(d) <= EPS ? null : norm(d);
}
/** Unit direction through two points (same maths as an edge). */
export const axisFromPoints = axisFromEdge;

/** The turn of a point `p` by `angle` (radians, right hand) about the line through `c` along `dir`. */
export function turnAbout(p, c, dir, angle) {
  return apply(rotation(dir, angle, c), p);
}
/** The 4×4 matrix of that turn. */
export const turnMatrix = (c, dir, angle) => rotation(dir, angle, c);

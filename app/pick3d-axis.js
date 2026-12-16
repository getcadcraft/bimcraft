/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pick3d-axis.js — the maths of the 3D pick of Move and Copy when an arrow key holds an axis, and the dashes of the guides (MW.819).
 * No DOM: tools/bimcraft-test/pick3d-axis-test.mjs runs it in Node. Model mm: x, y the plan, z up.
 *   AXIS_OF_KEY                       ArrowRight → x (red), ArrowLeft → y (green), ArrowUp → z (blue), as in the drawing tools
 *   AXIS_KIND                         the drawing tools' name of each axis (their tips and colours)
 *   alongAxis(ray, base, axis, opt)   → signed mm from base to the point of the axis nearest the pointer's ray, or null when the ray
 *                                       looks almost along the axis (that point would run far away) or the point is behind the eye
 *   onAxis(base, axis, s)             → [x, y, z] at s mm from base
 *   typedAlong(len, s, axis)          → the signed distance a typed length means: along the pointer's side for x and y; up (+) for z
 *   dashes(a, b, dash, gap, max)      → [[x1, y1, x2, y2]…] a dashed line as separate pieces (the 3D view draws plain lines)
 */
export const AXIS_OF_KEY = Object.freeze({ ArrowRight: 'x', ArrowLeft: 'y', ArrowUp: 'z' });
export const AXIS_KIND = Object.freeze({ x: 'axis-x', y: 'axis-y', z: 'axis-z' });
const DIR = Object.freeze({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
/** The least angle (degrees) between the pointer's ray and the held axis. */
export const END_ON = 8;

export const onAxis = (base, axis, s) => base.map((v, i) => v + DIR[axis][i] * s);

export function alongAxis(ray, base, axis, { endOn = END_ON } = {}) {
  const u = DIR[axis];
  if (!u || !ray || !base) return null;
  const n = Math.hypot(...ray.d);
  if (!(n > 0)) return null;
  const d = ray.d.map((v) => v / n);
  const b = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], den = 1 - b * b;   // den = sin² of the angle between ray and axis
  const lim = Math.sin(endOn * Math.PI / 180);
  if (den < lim * lim) return null;
  const w = base.map((v, i) => v - ray.o[i]);
  const uw = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], dw = d[0] * w[0] + d[1] * w[1] + d[2] * w[2];
  const s = (b * dw - uw) / den, t = (dw - b * uw) / den;   // s along the axis from base, t along the ray from the eye
  return t > 0 && Number.isFinite(s) ? s : null;
}

export function typedAlong(len, s, axis) {
  return axis !== 'z' && s < -0.5 ? -len : len;
}

export function dashes(a, b, dash = 150, gap = 100, max = 200) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L > 0)) return [];
  const step = Math.max(dash + gap, L / max), on = step * dash / (dash + gap), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], out = [];
  for (let s = 0; s < L - 1e-9; s += step) {
    const e = Math.min(L, s + on);
    out.push([a[0] + u[0] * s, a[1] + u[1] * s, a[0] + u[0] * e, a[1] + u[1] * e]);
  }
  return out;
}

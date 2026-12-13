/* SPDX-License-Identifier: Apache-2.0 */
/**
 * xform.js — the plan transforms Rotate, Mirror and Array apply to elements (0.12.2 FX.716). Pure functions, no DOM.
 * A transform is { kind, flip, pt([x, y]) → [x, y], ang(deg) → deg } in the storey's plan axes (mm, degrees, anticlockwise positive):
 *   rotation(centre, deg)       turn about a point
 *   reflection(p, q)            mirror about the line through p and q (flip = true: left and right swap)
 *   translation(dx, dy)         what Move and Array's rows use
 *   scaling(c, k)               MW.612: larger (k > 1) or smaller (k < 1) about a point; k > 0, not 1. Directions stay as they are.
 * `ang` carries a direction (a stair's way up, a column's turn): a rotation adds, a reflection gives 2·φ − θ for an axis at φ.
 */
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const wrap = (d) => { let x = d % 360; if (x > 180) x -= 360; if (x <= -180) x += 360; return Math.round(x * 1e9) / 1e9; };

export function rotation(c, deg) {
  const a = deg * D2R, cs = Math.cos(a), sn = Math.sin(a);
  return { kind: 'rotate', flip: false, deg, centre: [c[0], c[1]],
    pt: (p) => [c[0] + (p[0] - c[0]) * cs - (p[1] - c[1]) * sn, c[1] + (p[0] - c[0]) * sn + (p[1] - c[1]) * cs],
    ang: (d) => wrap(d + deg) };
}
export function reflection(p, q) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
  if (!(L > 1e-6)) throw Object.assign(new Error('model.mirror.err.axis'), { key: 'model.mirror.err.axis' });
  const u = [dx / L, dy / L], phi = Math.atan2(dy, dx) * R2D;
  return { kind: 'mirror', flip: true, axis: [[p[0], p[1]], [q[0], q[1]]],
    pt: (r) => { const t = (r[0] - p[0]) * u[0] + (r[1] - p[1]) * u[1], fx = p[0] + u[0] * t, fy = p[1] + u[1] * t; return [2 * fx - r[0], 2 * fy - r[1]]; },
    ang: (d) => wrap(2 * phi - d) };
}
export function translation(dx, dy) {
  return { kind: 'move', flip: false, pt: (p) => [p[0] + dx, p[1] + dy], ang: (d) => d };
}
/** Scale about a point (MW.612): every point goes to c + k (p - c); an angle stays. A factor that is not a number above 0, or 1, is refused. */
export function scaling(c, k) {
  if (!(Number.isFinite(k) && k > 0 && k < 1e6)) throw Object.assign(new Error('model.scale.err.factor'), { key: 'model.scale.err.factor' });
  if (Math.abs(k - 1) < 1e-9) throw Object.assign(new Error('model.scale.err.same'), { key: 'model.scale.err.same' });
  return { kind: 'scale', flip: false, k, centre: [c[0], c[1]], pt: (p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k], ang: (d) => d };
}
/** A direction in radians through ang(). */
export const angRad = (f, a) => f.ang(a * R2D) * D2R;
/** Rotation 15 degree steps (the drag's default); Shift gives the free angle. */
export const snapStep = (deg, step = 15) => Math.round(deg / step) * step;
/** Signed angle (degrees, anticlockwise) from direction (c → a) to direction (c → b). */
export function angleBetween(c, a, b) {
  const t = Math.atan2(b[1] - c[1], b[0] - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0]);
  return wrap(t * R2D);
}
export const flipSide = (s) => (s === 'left' ? 'right' : s === 'right' ? 'left' : s);

/** Array, linear: `count` items in all (the original and count - 1 copies), `step` apart ([dx, dy]); → one translation per copy. */
export function linearCopies(step, count) {
  const n = Math.max(1, Math.floor(count)) - 1, out = [];
  for (let k = 1; k <= n; k++) out.push(translation(step[0] * k, step[1] * k));
  return out;
}
/** Array, linear, over a picked total distance: the last item stands `total` ([dx, dy]) from the first, the rest evenly between. */
export function linearFit(total, count) {
  const n = Math.max(2, Math.floor(count)) - 1;
  return linearCopies([total[0] / n, total[1] / n], count);
}
/** Array, radial: `count` items in all about `centre`, filling `fill` degrees (360 = all the way round: the last copy does not land on the
 *  first). Anticlockwise for a positive angle, clockwise for a negative one. */
export function radialCopies(centre, count, fill = 360) {
  const n = Math.max(1, Math.floor(count)), full = Math.abs(fill) >= 360 - 1e-9, step = full ? fill / n : (n > 1 ? fill / (n - 1) : 0), out = [];
  for (let k = 1; k < n; k++) out.push(rotation(centre, step * k));
  return out;
}

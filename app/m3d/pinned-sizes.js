/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pinned-sizes.js (0.14 MW.466): a size of a group, component or mesh placement kept drawn in the view.
 * A pin is a note about the object, never geometry: it is stored on the placement as `pins: ['x','y','z']` (only the pinned
 * ones, absent when none), nothing snaps or infers to it, and it never resizes anything (unlike model.dims).
 * Pure functions, no DOM: the overlay (view3d.js) and Entity info (info-sections-ui.js) call them.
 */
import { mmul, apply } from './vec.js';

export const PIN_AXES = ['x', 'y', 'z'];

/** The pins of a placement as a clean list in x, y, z order. */
export function pinsOf(inst) {
  const p = inst && Array.isArray(inst.pins) ? inst.pins : [];
  return PIN_AXES.filter((a) => p.includes(a));
}

/** Pin or unpin one axis ('x' | 'y' | 'z') on a placement; the key is dropped when none is left. Returns true when pinned now. */
export function togglePin(inst, axis) {
  if (!PIN_AXES.includes(axis)) return false;
  const now = new Set(pinsOf(inst));
  const on = !now.has(axis);
  if (on) now.add(axis); else now.delete(axis);
  const list = PIN_AXES.filter((a) => now.has(a));
  if (list.length) inst.pins = list; else delete inst.pins;
  return on;
}

/** Clean `pins` read from a file (untrusted): the list, or null when there is nothing valid. */
export function cleanPins(v) {
  if (!Array.isArray(v)) return null;
  const list = PIN_AXES.filter((a) => v.includes(a));
  return list.length ? list : null;
}

/**
 * The drawn lines of a placement's pinned sizes, in the coordinates of the context that holds it (apply ctx.m for world).
 * bb: the definition's own box {min, max}; inst.m: its placement. Each line runs along that side of the object's own box
 * (its own axes, so a turned or scaled object reads its true size): {axis, a, b, value (metres), out}, `out` being the
 * direction (in context coordinates, unit) the end ticks and the number lean away from the box.
 */
export function pinLines(inst, bb, ctxM = null) {
  const pins = pinsOf(inst);
  if (!pins.length || !bb) return [];
  const m = ctxM ? mmul(ctxM, inst.m) : inst.m;
  const out = [];
  for (const axis of pins) {
    const q = PIN_AXES.indexOf(axis);
    const o1 = (q + 1) % 3, o2 = (q + 2) % 3;
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let k = 0; k < 3; k++) { a[k] = bb.min[k]; b[k] = bb.min[k]; }
    b[q] = bb.max[q];
    // the edge at the low end of the first other axis and the high end of the second: the side nearest the usual view
    a[o1] = b[o1] = bb.min[o1]; a[o2] = b[o2] = bb.max[o2];
    const sc = Math.hypot(inst.m[q * 4], inst.m[q * 4 + 1], inst.m[q * 4 + 2]);
    const value = (bb.max[q] - bb.min[q]) * sc;
    // outward: away from the box centre across the two other axes, in placed coordinates
    const cen = [0, 0, 0].map((_, k) => (bb.min[k] + bb.max[k]) / 2);
    const mid = a.map((v, k) => (v + b[k]) / 2);
    const dir = [0, 0, 0]; dir[o1] = Math.sign(mid[o1] - cen[o1]) || -1; dir[o2] = Math.sign(mid[o2] - cen[o2]) || 1;
    const A = apply(m, a), B = apply(m, b);
    const P = apply(m, [mid[0] + dir[0], mid[1] + dir[1], mid[2] + dir[2]]), M = apply(m, mid);
    const d = [P[0] - M[0], P[1] - M[1], P[2] - M[2]], L = Math.hypot(d[0], d[1], d[2]) || 1;
    out.push({ axis, a: A, b: B, value, out: [d[0] / L, d[1] / L, d[2] / L] });
  }
  return out;
}

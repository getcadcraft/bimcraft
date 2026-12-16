/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-wheel.js: the mouse wheel and the trackpad in Walk (GH.3). DOM-free and three.js-free but for the two localStorage
 * calls, so Node tests it (tools/bimcraft-test/walkwheel-test.mjs); viewer3d.js walkWheel moves the eye or the lens with it.
 *
 *   wheelPixels(e)              a wheel event's delta in pixels, up to ±MAX_EVENT: lines and pages are scaled, a pinch
 *                               (ctrl+wheel) is weighed ×10 as OrbitControls does; negative = the wheel turned away from you
 *   rollFor(px, speed)          metres to walk for that delta (+ forward): a mouse notch (100 px) is half a metre
 *   addRoll(pending, d)         the distance still to walk after `d` more: turning back drops what was left, never over MAX_ROLL
 *   rollTake(pending, dt)       how much of it this frame walks
 *   zoomedFov(fov, px, speed)   the field of view after that delta, at the normal view's zoom rate
 *   wheelMode() / setWheelMode(m)   'move' (start) | 'zoom', remembered in localStorage "bimcraft.walkWheel"
 */
export const KEY = 'bimcraft.walkWheel';
export const M_PER_PX = 0.005, MAX_EVENT = 150, MAX_ROLL = 3, FOV_MIN = 10, FOV_MAX = 90;
const LINE = 33, PAGE = 100;   // px for one line / one page (a notch is three lines in the browsers that count lines)

export function wheelPixels(e) {
  // Shift+wheel arrives as a sideways delta in some browsers
  let d = e.deltaY || (e.shiftKey ? e.deltaX : 0) || 0;
  d *= e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? PAGE : 1;
  if (e.ctrlKey) d *= 10;
  return Math.max(-MAX_EVENT, Math.min(MAX_EVENT, d));
}

export const rollFor = (px, speed = 1) => -px * M_PER_PX * speed;

export function addRoll(pending, d) {
  const sum = (pending && Math.sign(pending) !== Math.sign(d) ? 0 : pending || 0) + d;
  return Math.max(-MAX_ROLL, Math.min(MAX_ROLL, sum));
}

/** 1.4 to 6 m/s, faster the more is waiting; with dt ≤ 0.05 s a frame walks 0.3 m at most, so stairs are still climbed. */
export function rollTake(pending, dt) {
  const left = Math.abs(pending), step = Math.min(left, Math.max(1.4, Math.min(6, left * 8)) * dt);
  return Math.sign(pending) * (left - step < 1e-4 ? left : step);
}

export function zoomedFov(fov, px, speed = 1) {
  const half = Math.tan(fov * Math.PI / 360) * Math.pow(0.95, -px * 0.01 * speed);
  const out = Math.atan(half) * 360 / Math.PI;
  return Math.max(Math.min(FOV_MIN, fov), Math.min(Math.max(FOV_MAX, fov), out));
}

let mode = null;   // kept here too, for a browser that refuses storage
export function wheelMode() {
  if (!mode) { try { mode = localStorage.getItem(KEY) === 'zoom' ? 'zoom' : 'move'; } catch (e) { mode = 'move'; } }
  return mode;
}
export function setWheelMode(m) {
  mode = m === 'zoom' ? 'zoom' : 'move';
  try { localStorage.setItem(KEY, mode); } catch (e) { /* this page only */ }
  return mode;
}

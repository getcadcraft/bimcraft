/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nudge.js — the direction maths and the undo step of the arrow keys (MW.651). No DOM:
 * tools/bimcraft-test/nudge-test.mjs runs it in Node; the keys themselves are in nudge-ui.js.
 *
 *   planStep(key, turn, step)          the move [dx, dy] in plan mm for an arrow on a plan view turned by `turn` degrees:
 *                                      the arrows go the way they point on the screen.
 *   groundStep(key, right, below, step, storeyM)
 *                                      the same in the 3D view: `right` is the camera's right direction on the ground [x, y] in
 *                                      model axes, `below` true when the camera looks up from under; the move goes along the
 *                                      level's own axis nearest to the screen direction (storeyM = level → model 4 × 4, or null).
 *   nudgeRun(burst, step, makeOp)      a model change for one press. The presses of one burst share burst.key and become ONE
 *                                      undo step; redoing that step moves by everything the burst moved.
 */
import { unturnPt } from './plan-turn.js';

export const ARROWS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] });
/** A pause longer than this (ms) starts a new undo step. */
export const BURST_MS = 800;
export const DEFAULT_STEP = 10, MIN_STEP = 0.1, MAX_STEP = 10000, SHIFT_TIMES = 10;

const clean = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
export const okStep = (mm) => Number.isFinite(mm) && mm >= MIN_STEP && mm <= MAX_STEP;

export function planStep(key, turn, step) {
  const a = ARROWS[key];
  if (!a) return null;
  return unturnPt([a[0] * step, a[1] * step], turn).map(clean);
}

export function groundStep(key, right, below, step, storeyM = null) {
  const a = ARROWS[key];
  if (!a) return null;
  // the camera's right in the level's own axes, then the nearer of its two axes
  const r = storeyM ? [right[0] * storeyM[0] + right[1] * storeyM[1], right[0] * storeyM[4] + right[1] * storeyM[5]] : [right[0], right[1]];
  const R = Math.abs(r[0]) >= Math.abs(r[1]) ? [Math.sign(r[0]) || 1, 0] : [0, Math.sign(r[1]) || 1];
  // screen up on the ground: a quarter turn from right, counter-clockwise seen from above (the other way from underneath)
  const U = below ? [R[1], -R[0]] : [-R[1], R[0]];
  return [clean((a[0] * R[0] + a[1] * U[0]) * step), clean((a[0] * R[1] + a[1] * U[1]) * step)];
}

/**
 * burst = { key, done: [dx, dy] } (done = what the burst's undo step holds so far). makeOp([dx, dy]) → op(editor).
 * The first run moves by `step`. When the editor folds it into the burst's earlier step, redo must move by the sum, so the
 * sum is what a later run of this same function applies.
 */
export function nudgeRun(burst, step, makeOp) {
  let total = null;
  return (ed) => {
    if (total !== null) return makeOp(total)(ed);
    const last = ed.changes[ed.changes.length - 1];
    const joins = !!last && last.kind === 'model' && last.coalesce === burst.key && !ed.undone.length
      && last.serial !== ed.savedTop;   // MW.531: the step a save holds is not added to
    const sum = joins ? [burst.done[0] + step[0], burst.done[1] + step[1]] : [step[0], step[1]];
    const r = makeOp(step)(ed);
    total = sum; burst.done = sum;
    return r;
  };
}

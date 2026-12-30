/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-reshape.js — what the outline grips do to a ceiling by outline, a roof plane, a shaft and a vertical opening: for each,
 * the check a dragged outline must pass (a lang key, or null) and the op that writes it (one undo step). No DOM. A floor's own
 * are in model-floor-edit.js. A pinned element is refused by every op.
 */
import { outlineProblem } from './model-floor-edit.js';
import { changeDerived } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { pinGuardGuid } from './pin-core.js';
import { changeRoofPlane, glazingOf } from './res-roofplane.js';
import { changeShaftOp } from './spaces-ops.js';
import { polyProblem } from './spaces-geom.js';

const OL = { 'model.err.fl.corners': 'model.err.ol.corners', 'model.err.fl.shape': 'model.err.ol.shape', 'model.err.fl.small': 'model.err.ol.small' };
const copy = (p) => p.map((q) => [q[0], q[1]]);

/** The floor grips' own refusals (crossing, a side of no length, under 0.1 m² unless it was smaller), in words that fit any outline. */
export function ringProblem(next, prev = null) {
  const pr = outlineProblem(next, prev, []);
  return pr ? OL[pr] || pr : null;
}
export const ceilingProblem = ringProblem;
export function shaftProblem(next, prev = null) { return ringProblem(next, prev) || (polyProblem(next) ? 'spaces.err.outline' : null); }
/** A glazed roof plane must stay a rectangle (its panes are laid between its sides). */
export function roofProblem(next, rp) {
  const pr = ringProblem(next, rp.points);
  if (pr) return pr;
  if (rp.glazed) {
    const g = glazingOf({ points: next, pitch: rp.pitch || 0, glazed: rp.glazed });
    if (g.error) return g.error;
    if (g.count > 400) return 'res.err.glazedmany';
  }
  return null;
}
/** A roof plane's first side is its eave: taking corner 0 away joins the eave with the side before it, and that side stays first. */
export function removeRoofCorner(pts, i) {
  if (pts.length <= 3) return null;
  if (i === 0) return copy([pts[pts.length - 1], ...pts.slice(1, -1)]);
  return copy(pts.filter((_, k) => k !== i));
}

const pinned = (guid, run) => (ed) => { pinGuardGuid(new ModelWriter(ed.W, ed.api, ed.mid), guid); return run(ed); };
export function reshapeCeiling(guid, points) { return pinned(guid, changeDerived([guid], { points: copy(points) })); }
export function reshapeRoofPlane(guid, points) { return changeRoofPlane(guid, { points: copy(points) }); }   // it guards the pin itself
export function reshapeShaft(guid, points) { return pinned(guid, changeShaftOp(guid, { points: copy(points) })); }

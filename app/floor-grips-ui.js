/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-grips-ui.js — corner and edge grips on a selected floor by outline, in the plan (0.12.1 DOME.13, lane floorgrips).
 * Mounted by model-floors-ui.js (`mountFloorGrips(modelUi, R)`). The grips themselves are outline-grips.js (one mount for every
 * kind drawn by an outline); this is the floor's adapter. The maths and the op are in model-floor-edit.js.
 * A drag that would cross the outline, leave an opening outside, or shrink the floor below 0.1 m² is refused.
 */
import { removeCorner, outlineProblem, reshapeDrawnFloor } from './model-floor-edit.js';
import { FLOOR_USES } from './model-floors.js';
import { say } from './outside-words.js';   // 0.16 MW.1586
import { outlineGrips } from './outline-grips.js';

export function mountFloorGrips(modelUi, R) {
  outlineGrips(modelUi).add({
    find(A, key) {
      if (A.S.kind === 'rcp') return null;
      const k = A.kb();
      return R.floors.find((f) => f.storey === A.S.level && k + f.id === key) || null;
    },
    problem: (next, f) => outlineProblem(next, f.points, f.openings),
    remove: removeCorner,
    few: 'model.err.fl.corners',
    op: (f, pts) => reshapeDrawnFloor(f.guid, pts),
    label: (t, f) => say((FLOOR_USES[f.use] || FLOOR_USES.floor)[0]),
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-upgrade.js — FX.1068 (message s-2668): a file saved by a build with older wall-corner rules opens with its corners right.
 * The plan draws the outlines worked out when the file opens, but the 3D body and the IFC hold the body that was SAVED, so a project
 * saved by 0.14 showed the old, jagged corner in 3D and in the 3D cut until a wall on that level was changed. On opening, the storeys
 * whose walls hold such a body (staleWallStoreys) are brought up to date once (regenWalls, the pass every edit ends with).
 * It is NOT an undo step and does not mark the file as changed: nothing is recorded, like the other things done as a file opens
 * (a file with "Report as": its classes restored). The model in memory is right; a Save writes it. Foreign walls (no CadCraft_Wall
 * property set) and shaped walls are never touched. Returns how many walls were rewritten (0 = nothing to do).
 */
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { regenWalls, staleWallStoreys } from './model-walls.js';

export function upgradeStaleWalls(ed) {
  if (!ed || ed.changes.length) return 0;   // only a file just opened, nothing done to it yet
  const stale = staleWallStoreys(new ModelWriter(ed.W, ed.api, ed.mid));
  if (!stale.length) return 0;
  let n = 0;
  ed.modelChange(op((w) => { for (const s of stale) n += regenWalls(w, s).walls; return { id: null, ids: [] }; }), { label: 'Wall corners brought up to date' });   // i18n-ignore: journal label of a silent step that is not kept as an undo step, never shown
  ed.changes.length = 0; ed.undone = [];   // not an undo step, not a change to save
  return n;
}

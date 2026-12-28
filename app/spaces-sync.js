/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spaces-sync.js — what follows every model change for the room, area, opening and group tools (0.10, session bk-tools-a-10).
 * model-ops.js op() calls syncSpaces(writer) at the end of each op, inside the op's own journal, so what follows is part of the
 * SAME undo step as the change that caused it. In a file with none of these things each part returns at once.
 *
 *   1. model groups   an edited instance is copied to the others of its group; the walls made are settled like any drawn wall
 *   2. boundaries     area boundaries follow the walls they were picked from; areas are measured again; tags follow or go
 *   3. openings       shafts and vertical openings cut what is in their way now; the net quantities of what they cut
 */
import { syncGroups, settleGroups } from './model-groups.js';
import { syncBounds } from './room-bounds.js';
import { syncOpenings } from './slab-openings.js';
import { syncHatches } from './hatch.js';   // 0.12 DOME.29: an access hatch follows its host
import { syncFloorAreas } from './floor-areas.js';   // 0.12.1 DOME.20: raised and sunk areas keep their cut
import { syncHeadroomCuts } from './stair-ramp-cuts.js';   // 0.12.1 DOME.20: stairs and ramps keep the cut in the floors above
import { syncFloorFalls } from './floor-falls-model.js';   // 0.14 MW.152: a finish with falls follows its floor
import { syncHalfWalls } from './half-walls.js';   // 0.12.1 DOME.21: half wall caps follow their walls
import { syncSweeps } from './sweeps-model.js';   // 0.14 MW.374: a swept trim follows its walls, floor or roof
import { syncCutters } from './cutters-model.js';   // 0.14 MW.375: a cutting solid follows what it touches
import { syncSolids } from './solids-model.js';   // MW.1658: free solids: up to a face, then their cuts
import { settleFor } from './model-ops.js';

export function syncSpaces(w) {
  const g = syncGroups(w);
  if (g.storeys.size) { settleFor(w, g.storeys); settleGroups(w, g.fresh || []); }
  const b = syncBounds(w);
  syncHalfWalls(w);
  syncFloorAreas(w);   // before the openings: an area's cut is a vertical opening
  syncHatches(w);      // 0.12 DOME.29: so is a hatch's; its panel follows its host, and both go when the host does
  const o = syncOpenings(w);
  syncHeadroomCuts(w);   // last: the floors above are as they will stay
  syncFloorFalls(w);
  syncSolids(w);   // MW.1658: before the cutters: a solid, then its face, then its cut
  syncCutters(w);   // MW.375: after the floors and walls are as they will stay
  syncSweeps(w);   // MW.374: after everything a trim follows has settled
  return { groups: g, bounds: b, openings: o };
}

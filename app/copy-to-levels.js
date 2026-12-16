/* SPDX-License-Identifier: Apache-2.0 */
/**
 * copy-to-levels.js — Copy to levels: the picked elements drawn again on several other levels in one undo step. No DOM:
 * node bin/test-bimcraft.mjs --matchcopy runs it; copy-to-levels-ui.js is the dialog.
 *
 *   copyToLevels({ walls, openings, columns, beams, floors, ceilings (GlobalIds), levels (level GlobalIds) }) → op
 *     result: { perLevel: [{ guid, name, walls, openings, columns, beams, floors, ceilings, niches }],
 *               skipped: [{ level, kind, typeKey, width, height, why }], kept (tops that kept their height) }
 *     Nothing to make anywhere: it throws copylv.err.nothing with that result as `report`, and the model is not touched.
 *
 * Each copy keeps its plan position and its offsets from its own level. A top that follows a level above follows the level
 * the same number up from the new one; with no level that far up it keeps the height it had. A wall takes its doors, windows
 * and niches. A door or window picked without its wall goes into the wall standing at the same place on the other level.
 * Rooms, tags and dimensions are not copied. An element is never copied onto the level it is on.
 */
import { op } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readWalls, wallShapeHooks } from './model-walls.js';
import { readOpenings, readNiches } from './model-openings.js';
import { readDerived } from './model-slabs.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { makeElements, levelsUp } from './element-specs.js';   // MW.813: the elements are made from their specs there

export { wallAtSamePlace } from './element-specs.js';

export function copyToLevels(spec) {
  const s = { walls: [], openings: [], columns: [], beams: [], floors: [], ceilings: [], levels: [], ...spec };
  return op((w) => {
    const levels = readLevels(w);
    const targets = levels.filter((l) => s.levels.includes(l.guid));
    if (!targets.length) throw Object.assign(new Error('copylv.err.nolevels'), { key: 'copylv.err.nolevels' });
    const allWalls = readWalls(w), allOpenings = readOpenings(w, null, allWalls), D = readDerived(w);
    const walls = allWalls.filter((x) => s.walls.includes(x.guid));
    const wallSet = new Set(walls.map((x) => x.guid));
    const hosted = allOpenings.filter((o) => wallSet.has(o.wallGuid));
    const loose = allOpenings.filter((o) => s.openings.includes(o.guid) && !wallSet.has(o.wallGuid));
    const niches = readNiches(w, null, allWalls).filter((n) => !n.foreign && wallSet.has(n.wallGuid));
    const columns = readColumns(w).filter((x) => s.columns.includes(x.guid));
    const beams = readBeams(w).filter((x) => s.beams.includes(x.guid));
    const floors = D.floors.filter((x) => s.floors.includes(x.guid));
    const ceilings = D.ceilings.filter((x) => s.ceilings.includes(x.guid));
    const out = { perLevel: [], skipped: [], kept: 0, id: null, ids: [], made: new Map() };
    out.note = (guid, id) => { out.made.set(guid, id); out.ids.push(id); out.id ??= id; };
    const up = (list) => list.map((x) => ({ ...x, up: levelsUp(levels, x) }));
    const hooks = wallShapeHooks();
    const specs = { walls: up(walls), hosted, niches, columns: up(columns), beams: up(beams), floors, ceilings, loose,
      wallOpenings: hooks?.openings && walls.length ? hooks.openings(w, walls) : [] };

    for (const lv of targets) {
      const n = makeElements(w, specs, lv, { levels, allWalls, out, skip: (x) => x.storey === lv.id });
      out.perLevel.push({ guid: lv.guid, name: lv.name, ...n });
    }
    if (!out.ids.length) throw Object.assign(new Error('copylv.err.nothing'), { key: 'copylv.err.nothing', report: out });
    return out;
  });
}

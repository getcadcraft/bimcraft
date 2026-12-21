/* SPDX-License-Identifier: Apache-2.0 */
/**
 * finishes-plan.js — the floor tiles of a room on its plan, when the room's floor is laid as brick bond or diagonally (0.14 MW.220;
 * the pattern is chosen in the Room finishes dialog). Thin lines under the walls and symbols; nothing is added to the file. The set-out
 * is the one the tiles are counted with (finishes/lib/tiles.js). A straight grid from the corner is not drawn: such a plan is as it was; a start chosen with Best start is.
 *   mountFinishPlan(modelUi)
 */
import { ModelWriter } from './model-write.js';
import { finishById } from './quantities/finishes.js';
import { readFinishes, roomInputs } from './finishes-model.js';
import { setOut } from './finishes/lib/tiles.js';

const MOST = 40000;   // lines a room: past that they would be a grey patch

export function mountFinishPlan(modelUi) {
  const cache = new Map();
  let A = null;
  const linesOf = (floor, tile, pattern, floorStart = null) => {
    const key = JSON.stringify([floor, tile.length, tile.width, tile.joint, pattern, floorStart]);
    if (!cache.has(key)) {
      if (cache.size > 200) cache.clear();
      const r = setOut({ shape: floor, tile, setout: { pattern: pattern || 'grid', ...(floorStart ? { floorStart } : {}) }, list: true });
      cache.set(key, r.lines && r.lines.length <= MOST ? r.lines.flat() : []);
    }
    return cache.get(key);
  };
  A = modelUi.extend({
    scene(sc) {
      try {
        const ed = A.ed(), snap = A.S.data;
        if (!ed || ed.mid == null || !snap || A.S.kind === 'rcp') return;   // no open model: nothing to read
        const doc = readFinishes(new ModelWriter(ed.W, ed.api, ed.mid));
        if (!Object.values(doc.rooms).some((r) => (r.pattern || r.floorStart) && r.floor)) return;
        const level = A.S.level, loops = new Map();
        const loopsFor = (id) => { if (id !== level) return null; if (!loops.has(id)) loops.set(id, A.loopsOf(id)); return loops.get(id); };
        for (const room of roomInputs(snap, loopsFor)) {
          const set = doc.rooms[room.key], f = set?.pattern || set?.floorStart ? finishById(doc, set.floor) : null;
          if (!f?.tile) continue;
          const segs = linesOf(room.floor, f.tile, set.pattern || null, set.floorStart || null);
          if (segs.length) sc.below.push({ key: -2, segs });
        }
      } catch (e) { console.error(e); }
    },
  });
  return A;
}

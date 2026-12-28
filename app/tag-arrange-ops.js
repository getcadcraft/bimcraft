/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-arrange-ops.js (MW.1706): moving several tags of the three kinds in ONE model change (one undo step).
 *   tagsOp([{ store: 'tag', guid, by | at, leader? } | { store: 'anno', guid, by | at }]) → op
 * `by` is a plan move; `at` the plan point the tag goes to (worked out against the model as it is when the op runs, so an element
 * moved in the same step does not carry its mark twice). A room or area tag keeps the place in its offset from the room's label
 * point (and counts as moved by hand), a plan mark in its element's own axes, a text note in its point.
 * `leader` (room tags): where its leader ends, from the label point; left out, the leader it has stays.
 */
import { op } from './model-ops.js';
import { readTags, changeTag, targetsOf } from './room-bounds.js';
import { readPlanAnnos, planContext, savePlanAnnoIn } from './plan-annos.js';
import { markFrame, offsetOf, placeAt } from './plan-marks.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];

export function tagsOp(changes) {
  const list = changes.map((c) => ({ ...c, ...(c.by ? { by: [c.by[0], c.by[1]] } : {}), ...(c.at ? { at: [c.at[0], c.at[1]] } : {}) }));
  return op((w) => {
    const ids = [], tags = list.filter((c) => c.store === 'tag'), annos = list.filter((c) => c.store === 'anno');
    if (tags.length) {
      const all = readTags(w), T = targetsOf(w);
      for (const c of tags) {
        const x = all.find((y) => y.guid === c.guid);
        if (!x) refuse('model.err.gone');
        const seed = T.get(x.target)?.at || x.anchor;
        if (!seed) refuse('model.err.gone');
        const pos = add(seed, x.offset), to = c.at || add(pos, c.by || [0, 0]);
        changeTag(w, x.guid, { offset: [to[0] - seed[0], to[1] - seed[1]], leader: c.leader !== undefined ? c.leader : x.leader });
        ids.push(x.id);
      }
    }
    if (annos.length) {
      const all = readPlanAnnos(w), ctx = new Map();
      for (const c of annos) {
        const d = all.find((y) => y.guid === c.guid);
        if (!d) refuse('model.err.gone');
        const { id, guid, storey, geometry, issue, ...spec } = d;
        let patch;
        if (d.kind === 'text') patch = { p: c.at || add(d.p, c.by || [0, 0]) };
        else if (d.kind === 'mark') {
          if (!ctx.has(storey)) ctx.set(storey, planContext(w, storey));
          const f = markFrame({ ...spec, storey }, ctx.get(storey));
          if (!f) refuse('model.err.gone');
          patch = { offset: offsetOf(f, c.at || add(placeAt(f, d.offset), c.by || [0, 0])) };
        } else refuse('model.err.gone');
        savePlanAnnoIn(w, { ...spec, ...patch, guid, level: w.guidOf(storey) });
        ids.push(id);
      }
    }
    return { id: ids[0] ?? null, ids };
  });
}

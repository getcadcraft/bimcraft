/* SPDX-License-Identifier: Apache-2.0 */
/**
 * batch-replay.js — MW.1793: the frames of "Replay the build" on the receipt card, from the lists of what Apply did (batch-run.js verifyApplied). Pure.
 *
 *   planReplay(lists, { drawable(guid) → bool, total }) → [{ step, show: [guid], changed: [guid], relit: [guid], kinds: [[ifcKind, n]], removed: [name] }]
 * show: made elements that appear at this step; changed: elements that were there and change at it; relit: made or changed earlier, changed again at it.
 * A step with nothing to draw (rooms, data, removals) joins the next step that has something; after the last one it joins that one.
 */
export function planReplay(lists, { drawable, total = 1 }) {
  const at = new Map();
  const slot = (n) => { let s = at.get(n); if (!s) at.set(n, s = { show: [], changed: [], relit: [], kinds: [], removed: [] }); return s; };
  const stepOf = (row) => row.step ?? total;
  for (const x of lists.made || []) {
    const s = slot(stepOf(x));
    if (drawable(x.guid)) s.show.push(x.guid);
    s.kinds.push(x.kind);
    for (const n of x.alsoSteps || []) if (n > stepOf(x) && drawable(x.guid)) { slot(n).relit.push(x.guid); slot(n).kinds.push(x.kind); }
  }
  for (const x of lists.changed || []) {
    const s = slot(stepOf(x));
    if (drawable(x.guid)) s.changed.push(x.guid);
    s.kinds.push(x.kind);
    for (const n of x.alsoSteps || []) if (n > stepOf(x) && drawable(x.guid)) { slot(n).relit.push(x.guid); slot(n).kinds.push(x.kind); }
  }
  for (const x of lists.removed || []) slot(stepOf(x)).removed.push(x.name || x.kind);
  const frames = [];
  let carry = { kinds: [], removed: [] };
  for (const n of [...at.keys()].sort((a, b) => a - b)) {
    const s = at.get(n);
    if (!(s.show.length || s.changed.length || s.relit.length)) { carry.kinds.push(...s.kinds); carry.removed.push(...s.removed); continue; }
    frames.push({ step: n, ...s, kinds: [...carry.kinds, ...s.kinds], removed: [...carry.removed, ...s.removed] });
    carry = { kinds: [], removed: [] };
  }
  const last = frames[frames.length - 1];
  if (last) { last.kinds.push(...carry.kinds); last.removed.push(...carry.removed); }
  for (const f of frames) {
    const n = new Map();
    for (const k of f.kinds) n.set(k, (n.get(k) || 0) + 1);
    f.kinds = [...n];
  }
  return frames;
}

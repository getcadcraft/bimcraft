/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-arrange-ui.js (MW.1706): several tags on a plan at once: room and area tags (spaces-ui.js), plan marks and text notes
 * (plan-annos-ui.js). Pick with Ctrl or Shift click (the plan's own pick), then Align and Distribute (modify-ui.js hands them on),
 * Straighten leaders, the arrow keys (nudge-ui.js), or drag them together; a dragged leader catches level, upright and 45 degrees
 * (Alt: free). The geometry is tag-arrange.js, the one undo step tag-arrange-ops.js. Test hook: window.bimcraftTags.
 *
 *   registerTagStore(name, fn)   fn() → the tags the plan shows now: [{ key, store: 'tag' | 'anno', guid, kind, box: [4 plan corners],
 *                                at(by) → { from, tip } | null (the drawn leader if the tag were moved by `by`), rings? (room tags), leader?, pos? }]
 *   previewOf(key)               how far the drag in hand has moved this tag (the stores draw it there), or null
 */
import { alignTags, distributeTags, straighten, catchLeader, pageBox, leaderAngle } from './tag-arrange.js';
import { tagsOp } from './tag-arrange-ops.js';
import { moveElements } from './model-modify.js';
import { inRings } from './room-tag-place.js';
import { activeTurn } from './plan-turn.js';
import { planSymbolScale } from './anno-scale-bim.js';
import { planStep, nudgeRun, BURST_MS } from './nudge.js';

const stores = new Map(), preview = new Map();
export const registerTagStore = (name, fn) => stores.set(name, fn);
export const previewOf = (key) => preview.get(key) || null;
let api = null;
/** The one object the other modules talk to (null before the plan's tools are mounted). */
export const tagArrange = () => api;

const CATCH_PX = 6;

export function mountTagArrange(modelUi) {
  let A = null, drag = null, repick = null, burst = null, n = 0;
  const t = (k, v) => A.t(k, v);
  const all = () => (A.S.on ? [...stores.values()].flatMap((fn) => { try { return fn() || []; } catch (e) { console.error(e); return []; } }) : []);
  /** The picked tags, in pick order. */
  function picked() {
    const keys = A.selectedKeys();
    if (!keys.length) return [];
    const by = new Map(all().map((it) => [it.key, it]));
    return keys.map((k, at) => (by.has(k) ? { ...by.get(k), at0: at } : null)).filter(Boolean);
  }
  const ratio = () => A.viewRange?.()?.scale || planSymbolScale(A.units());
  const label = (k) => t('annos.arr.count', { n: k });
  const change = (it, extra) => ({ store: it.store, guid: it.guid, ...extra });
  /** A room tag pushed out of its room with no leader gets one, to the room's label point (as Arrange room tags does). */
  function leaderFor(it, d) {
    if (it.store !== 'tag' || it.leader || !it.rings?.length) return {};
    const to = [it.pos[0] + d[0], it.pos[1] + d[1]];
    return inRings(to[0], to[1], it.rings) ? {} : { leader: [0, 0] };
  }
  function commit(op, count, verb, extra = {}) {
    repick = A.selectedKeys().slice();
    A.commit(op, { label: label(count), verb: t(verb), ...extra });
  }

  /** Align or Distribute the picked tags, with the picked elements (modify-ui.js: [{ guid, box, el?, at }]) in the same step. */
  function arrange(kind, opts, elements) {
    const tags = picked();
    const items = [
      ...elements.map((e) => ({ key: 'e:' + e.guid, el: e, at0: e.at, box: [[e.box.minX, e.box.minY], [e.box.maxX, e.box.minY], [e.box.maxX, e.box.maxY], [e.box.minX, e.box.maxY]] })),
      ...tags,
    ].sort((a, b) => a.at0 - b.at0);
    const need = kind === 'distribute' ? 3 : opts.to === 'point' ? 1 : 2;
    if (items.length < need) { A.host.status(t(kind === 'distribute' ? 'model.move.pick3' : 'model.move.pick2'), true); return false; }
    const moves = (kind === 'distribute' ? distributeTags : alignTags)(items, opts, activeTurn());
    if (!moves.size) { A.host.status(t(kind === 'distribute' ? 'model.move.even' : 'model.move.aligned')); return true; }
    const byKey = new Map(items.map((it) => [it.key, it])), els = [], changes = [];
    for (const [key, d] of moves) {
      const it = byKey.get(key);
      if (it.el) els.push({ guid: it.el.guid, dx: d[0], dy: d[1], el: it.el.el });
      else changes.push(change(it, { by: d, ...leaderFor(it, d) }));
    }
    const tagged = changes.length ? tagsOp(changes) : null, moved = els.length ? moveElements(els) : null;
    // one step: the elements first, then each tag to the screen place worked out above (a mark of a moved element is not moved twice)
    const fixed = moved && tagged ? tagsOp(changes.map((c) => { const it = tags.find((x) => x.guid === c.guid), { by, ...rest } = c; return { ...rest, at: [it.pos[0] + by[0], it.pos[1] + by[1]] }; })) : tagged;
    const run = moved && fixed ? (ed) => { const r1 = moved(ed), r2 = fixed(ed); return { ...r2, journal: A.mergeJournals(r1.journal, r2.journal) }; } : moved || fixed;
    commit(run, moves.size, kind === 'distribute' ? 'model.verb.distributed' : 'model.verb.aligned');
    return true;
  }
  const align = (opts, elements = []) => arrange('align', opts, elements);
  const distribute = (opts, elements = []) => arrange('distribute', opts, elements);

  /** The move that straightens one tag's drawn leader; null when it has none. */
  function straightMove(it) {
    let total = [0, 0];
    for (let i = 0; i < 4; i++) {   // a note's leader may leave by another side once it has moved
      const L = it.at(total);
      if (!L) return i ? total : null;
      const s = straighten(L.from, L.tip, activeTurn());
      if (!s || Math.hypot(s.d[0], s.d[1]) < 1e-6) break;
      total = [total[0] + s.d[0], total[1] + s.d[1]];
    }
    return total;
  }
  function straightenPicked() {
    const tags = picked();
    if (!tags.length) { A.host.status(t('annos.arr.pick'), true); return false; }
    const changes = [];
    let done = 0, none = 0;
    for (const it of tags) {
      const d = straightMove(it);
      if (!d) { none++; continue; }
      done++;
      if (Math.hypot(d[0], d[1]) > 0.01) changes.push(change(it, { by: d }));
    }
    const words = [t('annos.arr.straightened', { n: done }), none ? t('annos.arr.noleader', { n: none }) : ''].filter(Boolean).join(', ');
    if (changes.length) commit(tagsOp(changes), changes.length, 'model.verb.moved');
    A.host.status(words);
    return done > 0;
  }

  /** The arrow keys: one paper millimeter at the view's scale (Shift: ten); presses less than 0.8 s apart are one undo step. */
  function nudge(key, times) {
    let tags = picked();
    if (!tags.length && burst && (A.S.busy || A.S.reloading || repick || A.S.queue?.length)) tags = burst.items;   // the reload of the press before has not given the pick back yet
    if (!tags.length) return false;
    const d = planStep(key, activeTurn(), ratio() * times);
    if (!d) return false;
    const now = performance.now(), sig = tags.map((x) => x.guid).sort().join(' ');
    if (!burst || burst.sig !== sig || now - burst.at > BURST_MS) burst = { key: 'tagnudge:' + (++n) + ':' + Date.now(), sig, done: [0, 0] };
    Object.assign(burst, { at: now, items: tags });
    const b = burst;
    commit(nudgeRun(b, d, (by) => tagsOp(tags.map((it) => change(it, { by })))), tags.length, 'model.verb.moved', {
      coalesce: b.key, coalesceMs: Number.MAX_SAFE_INTEGER, onError: (e, why) => { if (burst === b) burst = null; A.host.status(why, true); },
    });
    return true;
  }

  const inside = (it, p) => { const turn = activeTurn(), b = pageBox(it.box, turn), q = pageBox([p], turn); return q.minX >= b.minX && q.minX <= b.maxX && q.minY >= b.minY && q.minY <= b.maxY; };
  /** A window drawn on the plan: the tags wholly inside (left to right) or touched (right to left). */
  function inBox(x0, y0, x1, y1, crossing) {
    return all().filter((it) => {
      const P = it.box, xs = P.map((q) => q[0]), ys = P.map((q) => q[1]), bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      return crossing ? bx[0] <= x1 && bx[2] >= x0 && bx[1] <= y1 && bx[3] >= y0 : bx[0] >= x0 && bx[2] <= x1 && bx[1] >= y0 && bx[3] <= y1;
    }).map((it) => it.key);
  }

  function dragMove(p, e) {
    let by = [p[0] - drag.from[0], p[1] - drag.from[1]];
    drag.guide = null;
    const L = !e?.altKey && drag.hit.at([0, 0]);
    if (L) {
      // a few px on screen, and never more than about 6 degrees: a short leader zoomed far out is not pulled about
      const tol = Math.min(A.pv().pxToMm(CATCH_PX), 0.1 * Math.hypot(L.tip[0] - L.from[0] - by[0], L.tip[1] - L.from[1] - by[1]));
      const c = catchLeader(L.from, L.tip, by, activeTurn(), tol);
      if (c) { by = c.by; drag.guide = [L.tip, [L.from[0] + by[0], L.from[1] + by[1]]]; }
    }
    drag.by = by;
  }

  A = modelUi.extend({
    tools: [],
    down(p, e) {
      if (A.S.tool !== 'select' || e?.ctrlKey || e?.metaKey || e?.shiftKey || (e && e.button > 0)) return false;
      const items = picked(), hit = items.find((it) => inside(it, p));
      if (!hit) return false;
      drag = { from: p, items, hit, by: [0, 0], guide: null };
      return true;
    },
    drag(p, e) {
      if (!drag) return;
      dragMove(p, e);
      for (const it of drag.items) preview.set(it.key, drag.by);
      A.buildScene();
    },
    up(p, e, { moved, cancel } = {}) {
      const d = drag;
      if (!d) return;
      if (moved > 4 && !cancel) dragMove(p, e);
      drag = null; preview.clear();
      if (!(moved > 4) || cancel || Math.hypot(d.by[0], d.by[1]) < 0.01) { A.buildScene(); return; }
      commit(tagsOp(d.items.map((it) => change(it, { by: d.by }))), d.items.length, 'model.verb.moved');
      if (d.items.length === 1) repick = null;   // one tag dragged: the pick is as the plan leaves it after any drag
    },
    settled() { const keys = repick; repick = null; if (keys?.length) A.host.select(keys); },
    overlay(o) {
      if (!drag?.guide) return;
      const [a, b] = drag.guide, k = 1.6;   // a little past both ends, so the line reads as a guide
      o.dashed.push([b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    },
  });

  api = {
    picked, all, align, distribute, straighten: straightenPicked, nudge, inBox,
    isTag: (key) => all().some((it) => it.key === key),
  };
  for (const b of A.root.querySelectorAll('[data-tag-straighten]')) b.addEventListener('click', () => { const d = b.closest('details'); if (d) d.open = false; if (!A.root.querySelector('.bc-ev-stage')?.offsetParent) straightenPicked(); });
  if (typeof window !== 'undefined') window.bimcraftTags = { ...api, angles: () => picked().map((it) => { const L = it.at([0, 0]); return { key: it.key, kind: it.kind, box: pageBox(it.box, activeTurn()), deg: L ? leaderAngle(L.from, L.tip, activeTurn()) : null, from: L?.from || null, tip: L?.tip || null }; }), boxes: () => all().map((it) => ({ key: it.key, guid: it.guid, kind: it.kind, box: pageBox(it.box, activeTurn()), plan: it.box })), ratio };
  return api;
}

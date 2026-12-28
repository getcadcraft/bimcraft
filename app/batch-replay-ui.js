/* SPDX-License-Identifier: Apache-2.0 */
/**
 * batch-replay-ui.js — MW.1793: on the receipt card after Apply: what was made or changed stays lit ("Clear highlight"), and "Replay the
 * build" shows the made elements step by step with the camera following (batch-replay.js has the frames).
 *
 *   const show = mountReceiptShow(card, { host, lists, total })   host = the batch preview's host (three(), keyOf, need3d)
 *   show.tick()   from the card's watch: the highlight is drawn once the model's view holds the elements, and cleared on a new selection
 *   show.end()    the card closes, a new plan, the model changed (end(true): another file): stops a replay (everything put back) and clears the highlight
 *
 * Only the view changes and it is put back: nothing of the model, the selection, saved views or colors is touched.
 */
import { t } from './i18n.js';
import { planReplay } from './batch-replay.js';

const LIT = ['replay-made', 'replay-changed'];
const NOT_DRAWN = /^Ifc(Space|OpeningElement)$/i;
const TOKEN = { made: '--layer-green', changed: '--layer-ochre' };
const HOLD = 900, MOVE = 600, DRAW_WAIT = 12000;
const WORD = { wall: 'wall', door: 'door', window: 'window', slab: 'floor', column: 'column', stair: 'stair', stairflight: 'stair', ramp: 'ramp', rampflight: 'ramp', railing: 'railing', roof: 'roof', covering: 'ceiling', beam: 'beam', footing: 'footing', pile: 'pile', member: 'member', space: 'room', curtainwall: 'curtain' };
const wordOf = (ifc) => t('model.pin.kind.' + (WORD[String(ifc).replace(/^Ifc/, '').replace(/(StandardCase|ElementedCase)$/, '').toLowerCase()] || 'element'));

export function mountReceiptShow(card, { host, lists, total, after = null }) {
  const viewer = () => host.three()?.viewer || null;
  const rows = [...lists.made, ...lists.changed];
  const keyOf = (guid) => host.keyOf(guid);
  const keysOf = (guids) => guids.map(keyOf).filter(Boolean);
  const color = (kind) => getComputedStyle(host.root).getPropertyValue(TOKEN[kind]).trim() || { made: '#17703A', changed: '#8A6200' }[kind];
  let lit = null, run = null, ended = false;   // lit: { selection } while the after-Apply highlight is wanted
  const born = Date.now();

  const box = document.createElement('div');
  box.className = 'bc-batchplan-replay';
  box.dataset.receiptReplayBox = '';
  const caption = document.createElement('p');
  caption.setAttribute('role', 'status'); caption.dataset.replayCaption = '';
  const row = document.createElement('div');
  row.className = 'bc-batchplan-buttons';
  const button = (name, key, run2) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-line btn-sm-cc'; b.textContent = t(key); b.dataset[name] = '';
    b.addEventListener('click', run2);
    row.append(b);
    return b;
  };
  const play = button('replayPlay', 'batchplan.receipt.replay', () => start());
  const pause = button('replayPause', 'batchplan.receipt.pause', () => (run?.paused ? resume() : hold()));
  const next = button('replayStep', 'batchplan.receipt.step', () => { hold(); advance(); });
  const stopB = button('replayStop', 'batchplan.receipt.stop', () => stop());
  const clear = button('replayClear', 'batchplan.receipt.clearlit', () => unlight());
  box.append(caption, row);
  if (after) after.after(box); else card.append(box);

  const buttons = () => {
    play.hidden = !!run;
    pause.hidden = next.hidden = stopB.hidden = !run;
    if (run) pause.textContent = t(run.paused ? 'batchplan.receipt.resume' : 'batchplan.receipt.pause');
    clear.hidden = !!run || !lit;
  };

  function paint(name, keys, kind) {
    const V = viewer();
    const tri = keys.length ? V.litTriangles(keys) : new Float32Array(0);
    V.setOverlay(name, tri.length ? { faces: [tri], color: color(kind), opacity: 0.5, onTop: true } : null);
  }
  const unpaint = () => { const V = viewer(); if (V) for (const n of LIT) if (V.overlays?.has(n)) V.setOverlay(n, null); };
  const paintLit = () => { paint(LIT[0], keysOf(lists.made.map((x) => x.guid)), 'made'); paint(LIT[1], keysOf(lists.changed.map((x) => x.guid)), 'changed'); };
  const selectionNow = () => [...(viewer()?.selection || [])].sort((a, b) => a - b).join();
  const drawable = (V) => (guid) => { const x = rows.find((r) => r.guid === guid), k = keyOf(guid); return !!(x && k && !NOT_DRAWN.test(x.kind) && V.keyBounds([k])); };

  /** The highlight is put on as soon as the view holds the elements, and again if more of them arrive (the view is rebuilt a moment after Apply). */
  let drawn = false, held = 0;
  function tryLight() {
    const V = viewer();
    if (!V || drawn || run) return;
    const have = rows.filter((x) => drawable(V)(x.guid)).length;
    if (have > held) {
      held = have;
      if (!lit) lit = { selection: selectionNow() };
      paintLit();
      buttons();
    }
    if (have === rows.length || Date.now() - born > DRAW_WAIT) drawn = true;
  }
  function unlight() { drawn = true; lit = null; unpaint(); buttons(); }

  function start() {
    const V = viewer();
    if (!V || run) return;
    host.need3d?.();
    if (V.walk) { caption.textContent = t('batchplan.receipt.replay.walk'); return; }
    const frames = planReplay(lists, { drawable: drawable(V), total });
    if (!frames.length) { caption.textContent = t('batchplan.receipt.replay.none'); return; }
    const made = keysOf(lists.made.map((x) => x.guid));
    const was = { vis: V.vis.toJSON(), pose: V.pose(), onUserMove: V.onUserMove, selection: [...V.selection], made };
    unpaint();
    run = { V, frames, i: -1, paused: false, timer: 0, still: () => {}, was };
    // the person moves the view (drag, wheel, a preset, a zoom to an element): the replay ends and their view stays
    V.onUserMove = () => { was.onUserMove?.(); stop(false); };
    V.vis.hide(made);
    V.applyVisibility();
    buttons();
    advance();
  }
  function advance() {
    const r = run;
    if (!r) return;
    clearTimeout(r.timer);
    r.still();
    if (r.i + 1 >= r.frames.length) { stop(true, true); return; }
    const f = r.frames[++r.i], V = r.V;
    const show = keysOf(f.show), light = [...keysOf(f.changed), ...keysOf(f.relit)];
    if (show.length) {
      V.vis.unhide(show);
      if (V.vis.isolated) for (const k of show) V.vis.isolated.add(k);
      V.vis.version++;
      V.applyVisibility();
    }
    paint(LIT[0], show, 'made');
    paint(LIT[1], light, 'changed');
    const bb = V.keyBounds([...show, ...light]);
    if (bb) r.still = V.glideTo(bb, MOVE);
    const what = [...f.kinds.map(([k, n]) => wordOf(k) + (n > 1 ? ' ×' + n : ''))].join(', ');
    let text = t('batchplan.receipt.caption', { n: f.step, total, what });
    if (f.removed.length) text += ' ' + t('batchplan.receipt.removed', { names: f.removed.join(', ') });
    caption.textContent = text;
    card.dataset.replayAt = String(f.step);
    if (!r.paused) r.timer = setTimeout(advance, MOVE + HOLD);
  }
  function hold() { if (!run) return; run.paused = true; clearTimeout(run.timer); buttons(); }
  function resume() { if (!run) return; run.paused = false; buttons(); advance(); }
  /** End a replay: what was hidden and the colors of the highlight as before; the camera too unless the person has moved it. */
  function stop(camera = true, done = false, gone = false) {
    const r = run;
    if (!r) return;
    run = null;
    clearTimeout(r.timer);
    r.still();
    r.V.onUserMove = r.was.onUserMove;
    // another file: only what the replay hid is shown again (the rest of the view belongs to the new one)
    if (gone) { const had = new Set(r.was.vis.hidden); r.V.vis.unhide(r.was.made.filter((k) => !had.has(k))); } else r.V.vis.load(r.was.vis);
    r.V.applyVisibility();
    // an element that was picked and hidden for the replay is picked again
    const now = [...r.V.selection];
    if (!gone && now.length < r.was.selection.length && now.every((k) => r.was.selection.includes(k))) r.V.select(r.was.selection);
    unpaint();
    if (camera && !gone) r.V.setPose(r.was.pose);
    if (lit && !ended) { paintLit(); lit.selection = selectionNow(); }
    delete card.dataset.replayAt;
    caption.textContent = t(done ? 'batchplan.receipt.replay.done' : 'batchplan.receipt.replay.stopped');
    buttons();
  }

  card.receiptShow = { viewer, lists, get running() { return !!run; } };   // test hook: what the card shows
  buttons();
  tryLight();
  return {
    get running() { return !!run; },
    tick() {
      if (ended) return;
      tryLight();
      if (lit && !run && selectionNow() !== lit.selection) unlight();
    },
    end(gone = false) { if (ended) return; ended = true; stop(true, false, gone); lit = null; unpaint(); buttons(); play.disabled = true; },
  };
}

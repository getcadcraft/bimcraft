/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-progress-ui.js (0.14 MW.510): Tools › Site progress. A person marks the picked elements Not started, Started or Done with a date;
 * the mark is a property set of ours on the element (site-progress-model.js), one undo step for the whole pick. The 4D list (fourd-ui.js)
 * reads the marks through this handle to show "As recorded" and the difference against the plan. It is the person's word, kept apart from
 * the verification mark and from what a scan says; advisory, not a payment basis.
 *
 *   mountSiteProgress({ modelUi, root, t, status, today, who, changed }) → { open(), close(), mark(state, on?, ids?), marks(), baseline(), keepBaseline(b), changed }
 *   marks() → Map(viewer key → { state, on: day number }) · baseline() → { date, tasks } | null
 *   sync() reads the model again (another person's mark in a live session).
 * While it is open, marked elements take their state's color in the plan and the 3D view (MW.766).
 * On a narrow screen (MW.766) the panel is a card at the bottom: a tap adds or drops an element, one large button per state marks
 * the picked ones today. The desktop panel is unchanged.
 * Test hook: window.bimcraftSite = { open, mark, marks, baseline }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { isDay } from './modelaudit/verify.js';
import { SITE_STATES, parseDay, dayText } from './ifc-4d.js';
import { readSiteProgress, setSiteProgressOp, readBaseline, setBaselineOp } from './site-progress-model.js';

const STATE_COLOR = { notstarted: '#e8756b', started: '#f0b43c', done: '#5cb874' };

export function mountSiteProgress({ modelUi, root, t, status, today = () => new Date().toISOString().slice(0, 10), who = () => '', changed = () => {}, paint3d = () => false }) {
  let A = null, panel = null;
  const T = (k, v) => t('siteprog.' + k, v);
  const R = { list: [], marks: new Map(), baseline: null, state: 'done', on: '' };
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const pickedIds = () => { const k = A.kb(); return A.selectedKeys().map((x) => x - k).filter((id) => id > 0); };
  const narrow = () => typeof matchMedia === 'function' && (matchMedia('(max-width: 760px)').matches || document.documentElement.classList.contains('cc-phone'));   // i18n-ignore: a media query
  const isOpen = () => !!panel && !panel.hidden;
  // the card's own pick (narrow screen): a tap on the plan or the 3D view toggles one element in it
  let keep = [], tapAt = 0, down = null, syncing = false, said = '';
  const select = (keys) => { syncing = true; try { A.host.select(keys); } finally { syncing = false; } };
  function cardPick() {
    if (syncing || !isOpen() || !narrow()) return;
    const sel = A.selectedKeys();
    if (performance.now() - tapAt > 900) { if (sel.length) keep = [...sel]; return; }   // a pick made another way (long press, the tree, a reload)
    tapAt = 0;
    if (sel.length > 1) { keep = [...sel]; return; }
    const set = new Set(keep);
    if (sel.length) { if (set.has(sel[0])) set.delete(sel[0]); else set.add(sel[0]); }   // a tap on nothing keeps the pick
    keep = [...set];
    if (keep.length !== sel.length || keep[0] !== sel[0]) select(keep);
  }

  // the marked elements in their state's color while the panel is open; a Color by look or a playing 4D schedule keeps the view
  let painted = false, hooked = null;
  const colorMap = () => new Map([...R.marks].map(([k, m]) => [k, STATE_COLOR[m.state]]));
  function planHook() {
    const pv = typeof window !== 'undefined' ? window.bimcraftPlan?.view : null;
    if (!pv || hooked === pv) return;
    const base = pv.lookOf;
    pv.lookOf = () => { const lg = base?.(); return !lg && isOpen() && R.marks.size ? { look: 'site', colorOf: colorMap(), keepPicked: true } : lg; };
    hooked = pv;
  }
  function paint() {
    planHook();
    const on = isOpen() && R.marks.size > 0;
    if (on) painted = paint3d(colorMap());
    else if (painted) { paint3d(null); painted = false; }
    hooked?.render();
  }

  function mark(state, on = R.on || today(), idsIn = null) {
    const w = W(), ids = idsIn || pickedIds();
    if (!w || !ids.length) { status(T('err.pick'), true); return false; }
    if (state !== '' && !isDay(on)) { status(T('err.on'), true); return false; }
    const guids = ids.map((id) => w.guidOf(id)).filter(Boolean);
    let why = null;
    A.commit(setSiteProgressOp(guids, state, { on, by: who() }), { label: T('undo'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError: (e, text) => { why = e.key ? t(e.key) : text || e.message; } });
    if (why) { said = why; status(why, true); return false; }
    said = state ? T('done.' + state, { n: guids.length, on }) : T('done.clear', { n: guids.length });
    status(said);
    return true;
  }
  function keepBaseline(b) {
    let why = null;
    A.commit(setBaselineOp(b), { label: T('baseline.undo'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError: (e, text) => { why = e.key ? t(e.key) : text || e.message; } });
    if (why) { status(why, true); return false; }
    return true;
  }

  function build() {
    if (!panel || panel.hidden) return;
    const ids = pickedIds(), w = W();
    const recs = w ? ids.map((id) => R.byId.get(id)) : [];
    const marked = recs.filter(Boolean).length;
    panel.classList.toggle('bc-site-card', narrow());
    if (narrow()) { buildCard(ids, marked); return; }
    const state = el('select', { className: 'select-cc', 'data-site-state': '', 'aria-label': T('state') }, ...SITE_STATES.map((s) => el('option', { value: s, selected: s === R.state }, T('state.' + s))));
    state.addEventListener('change', () => { R.state = state.value; });
    const on = el('input', { type: 'date', className: 'bc-input', 'data-site-on': '', value: R.on || today(), 'aria-label': T('on') });
    on.addEventListener('input', () => { R.on = isDay(on.value) ? on.value : ''; });
    panel.replaceChildren(
      el('div', { className: 'bc-fee-head' }, el('strong', {}, T('title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-site-close': '', onClick: close }, T('close'))),
      el('p', { className: 'bc-muted' }, T('intro')),
      el('p', { 'data-site-picked': '', 'data-count': String(ids.length) }, ids.length ? T('picked', { n: ids.length, marked }) : T('picked.none')),
      el('div', { className: 'bc-find-row' }, el('label', {}, T('state'), ' ', state), el('label', {}, T('on'), ' ', on)),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-site-apply': '', disabled: !ids.length, onClick: () => mark(state.value, isDay(on.value) ? on.value : '') }, T('apply')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-site-clear': '', disabled: !marked, onClick: () => mark('') }, T('clear'))),
      el('p', { className: 'bc-muted' }, T('about')));
  }
  function buildCard(ids, marked) {
    const big = (s) => el('button', { type: 'button', className: s === 'done' ? 'btn-plot' : 'btn-line', 'data-site-set': s, disabled: !ids.length, onClick: () => { mark(s, today()); build(); } }, el('span', { className: 'bc-site-sw', style: 'background:' + STATE_COLOR[s], 'aria-hidden': 'true' }), T('state.' + s));
    panel.replaceChildren(
      el('div', { className: 'bc-fee-head' }, el('strong', {}, T('title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-site-close': '', onClick: close }, T('close'))),
      el('p', { 'data-site-picked': '', 'data-count': String(ids.length) }, ids.length ? T('picked', { n: ids.length, marked }) : T('tap')),
      el('p', { className: 'bc-muted', 'data-site-today': today() }, T('today', { on: today() })),
      el('div', { className: 'bc-site-states' }, ...SITE_STATES.map(big)),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line', 'data-site-unpick': '', disabled: !ids.length, onClick: () => { keep = []; said = ''; select([]); build(); } }, T('unpick')),
        marked ? el('button', { type: 'button', className: 'bc-linkbtn', 'data-site-clear': '', onClick: () => { mark(''); build(); } }, T('clear')) : ''),
      el('p', { className: 'bc-muted', role: 'status', 'data-site-said': '' }, said));
  }
  function open() { if (!panel) { panel = el('aside', { className: 'bc-fee-panel', 'data-site': '', role: 'dialog', 'aria-label': T('title') }); panel.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); }); root.appendChild(panel); } panel.hidden = false; keep = [...A.selectedKeys()]; said = ''; load(); build(); planOn(); paint(); }
  // a phone that joins a session starts in the 3D view: the card opens the plan to tap in
  function planOn() { if (!narrow()) return; const tg = root.querySelector('[data-model-toggle]'); if (tg && !tg.disabled && tg.getAttribute('aria-pressed') !== 'true') tg.click(); }
  function close() { if (panel) panel.hidden = true; paint(); }

  function load() {
      const w = W();
      try { R.list = w ? readSiteProgress(w) : []; } catch (e) { R.list = []; }
      try { R.baseline = w ? readBaseline(w) : null; } catch (e) { R.baseline = null; }
      R.byId = new Map(R.list.map((x) => [x.id, x.record]));
      const k = A.kb();
      R.marks = new Map(R.list.map((x) => [k + x.id, { state: x.record.state, on: parseDay(x.record.on) }]));
  }
  // a tap (not a drag) on the plan or the 3D view, seen before the view's own handler picks
  root.addEventListener('pointerdown', (ev) => { down = ev.target.tagName === 'CANVAS' && ev.isPrimary ? { x: ev.clientX, y: ev.clientY } : null; }, true);
  root.addEventListener('pointerup', (ev) => { if (down && ev.target.tagName === 'CANVAS' && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) <= 10) tapAt = performance.now(); down = null; }, true);
  // focus inside the desktop panel keeps its fields as typed; the card has no fields
  const redraw = () => { if (narrow() || !panel?.contains(document.activeElement)) build(); };
  A = modelUi.extend({
    refresh() { load(); redraw(); changed(); if (isOpen() || painted) paint(); },
    picked() { cardPick(); redraw(); },
  });
  const sync = () => { try { load(); } catch (e) { return; } redraw(); changed(); if (isOpen() || painted) paint(); };
  R.byId = new Map();
  root.appendChild(el('button', { type: 'button', className: 'bc-site-opener', tabIndex: -1, 'data-site-open': '', 'aria-hidden': 'true', onClick: () => (panel && !panel.hidden ? close() : open()) }));
  root.querySelector('[data-tb-site]')?.addEventListener('click', () => (isOpen() ? close() : open()));
  const api = { open, close, mark, sync, marks: () => { try { load(); } catch (e) { /* the last read stays */ } return R.marks; }, baseline: () => { try { load(); } catch (e) { /* the last read stays */ } return R.baseline; }, keepBaseline, dayText };
  if (typeof window !== 'undefined') window.bimcraftSite = api;
  return api;
}

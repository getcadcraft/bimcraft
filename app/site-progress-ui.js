/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-progress-ui.js (0.14 MW.510): Tools › Site progress. A person marks the picked elements Not started, Started or Done with a date;
 * the mark is a property set of ours on the element (site-progress-model.js), one undo step for the whole pick. The 4D list (fourd-ui.js)
 * reads the marks through this handle to show "As recorded" and the difference against the plan. It is the person's word, kept apart from
 * the verification mark and from what a scan says; advisory, not a payment basis.
 *
 *   mountSiteProgress({ modelUi, root, t, status, today, who, changed }) → { open(), close(), mark(state, on?, ids?), marks(), baseline(), keepBaseline(b), changed }
 *   marks() → Map(viewer key → { state, on: day number }) · baseline() → { date, tasks } | null
 * Test hook: window.bimcraftSite = { open, mark, marks, baseline }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { isDay } from './modelaudit/verify.js';
import { SITE_STATES, parseDay, dayText } from './ifc-4d.js';
import { readSiteProgress, setSiteProgressOp, readBaseline, setBaselineOp } from './site-progress-model.js';

export function mountSiteProgress({ modelUi, root, t, status, today = () => new Date().toISOString().slice(0, 10), who = () => '', changed = () => {} }) {
  let A = null, panel = null;
  const T = (k, v) => t('siteprog.' + k, v);
  const R = { list: [], marks: new Map(), baseline: null, state: 'done', on: '' };
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const pickedIds = () => { const k = A.kb(); return A.selectedKeys().map((x) => x - k).filter((id) => id > 0); };

  function mark(state, on = R.on || today(), idsIn = null) {
    const w = W(), ids = idsIn || pickedIds();
    if (!w || !ids.length) { status(T('err.pick'), true); return false; }
    if (state !== '' && !isDay(on)) { status(T('err.on'), true); return false; }
    const guids = ids.map((id) => w.guidOf(id)).filter(Boolean);
    let why = null;
    A.commit(setSiteProgressOp(guids, state, { on, by: who() }), { label: T('undo'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError: (e, text) => { why = e.key ? t(e.key) : text || e.message; } });
    if (why) { status(why, true); return false; }
    status(state ? T('done.' + state, { n: guids.length, on }) : T('done.clear', { n: guids.length }));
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
  function open() { if (!panel) { panel = el('aside', { className: 'bc-fee-panel', 'data-site': '', role: 'dialog', 'aria-label': T('title') }); panel.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); }); root.appendChild(panel); } panel.hidden = false; build(); }
  function close() { if (panel) panel.hidden = true; }

  function load() {
      const w = W();
      try { R.list = w ? readSiteProgress(w) : []; } catch (e) { R.list = []; }
      try { R.baseline = w ? readBaseline(w) : null; } catch (e) { R.baseline = null; }
      R.byId = new Map(R.list.map((x) => [x.id, x.record]));
      const k = A.kb();
      R.marks = new Map(R.list.map((x) => [k + x.id, { state: x.record.state, on: parseDay(x.record.on) }]));
  }
  A = modelUi.extend({
    refresh() { load(); if (!panel?.contains(document.activeElement)) build(); changed(); },
    picked() { if (!panel?.contains(document.activeElement)) build(); },
  });
  R.byId = new Map();
  root.appendChild(el('button', { type: 'button', className: 'bc-site-opener', tabIndex: -1, 'data-site-open': '', 'aria-hidden': 'true', onClick: () => (panel && !panel.hidden ? close() : open()) }));
  const api = { open, close, mark, marks: () => { try { load(); } catch (e) { /* the last read stays */ } return R.marks; }, baseline: () => { try { load(); } catch (e) { /* the last read stays */ } return R.baseline; }, keepBaseline, dayText };
  if (typeof window !== 'undefined') window.bimcraftSite = api;
  return api;
}

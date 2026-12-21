/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-plot-ui.js (MW.1047): the "Plot limits…" dialog of the site panel [data-sp-dialog]: the greatest height, the level it is
 * measured from, the greatest coverage and floor area ratio and a reference, and a table of what the model has against each limit
 * (updated as you type, before saving). Save is one undo step (A.commit). The records and measures are in model-site-plot.js.
 *   openPlot(A, ctx)   A = the model UI's extend() handle, ctx = { W, t }
 */
import { readPlot, plotMeasures, setPlot, rowsOf } from './model-site-plot.js';
import { readLevels } from './model-levels.js';
import { fmtLen, parseLen, fmtArea } from './model-units.js';
import { el } from './ui-util.js';

const num = (s) => { const v = String(s ?? '').trim().replace(',', '.'); return v === '' ? null : Number(v); };

export function openPlot(A, { W, t }) {
  const w0 = W();
  if (!w0) return;
  const u = A.units(), L = (mm) => fmtLen(mm, u);
  const inp = (attr, size = 10) => el('input', { type: 'text', className: 'bc-input bc-num', [attr]: '', size });
  const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
  const cur = readPlot(w0), levels = readLevels(w0);
  const f = { height: inp('data-sp-height'), cov: inp('data-sp-cov', 6), ratio: inp('data-sp-ratio', 6), ref: inp('data-sp-ref', 24) };
  f.ref.maxLength = 120;
  const from = el('select', { className: 'bc-mb-select field-cc', 'data-sp-from': '' }, el('option', { value: '' }, t('site.sp.f.lowest')), ...levels.map((l) => el('option', { value: l.guid }, l.name)));
  f.height.value = cur.maxHeight === null ? '' : L(cur.maxHeight);
  f.cov.value = cur.maxCoverage === null ? '' : String(cur.maxCoverage);
  f.ratio.value = cur.maxRatio === null ? '' : String(cur.maxRatio);
  f.ref.value = cur.reference; from.value = levels.some((l) => l.guid === cur.heightFrom) ? cur.heightFrom : '';
  const err = el('p', { className: 'bc-input-err', role: 'alert' });
  const body = el('tbody', { 'data-sp-rows': '' }), notes = el('div', { className: 'bc-muted', 'data-sp-notes': '' });

  /** The limits as typed now (null = empty or not yet a number: not checked). */
  const typed = () => {
    const h = f.height.value.trim() === '' ? null : parseLen(f.height.value, u), c = num(f.cov.value), r = num(f.ratio.value);
    return { maxHeight: Number.isFinite(h) && h > 0 ? h : null, heightFrom: from.value, maxCoverage: Number.isFinite(c) && c >= 0 && c <= 100 ? c : null, maxRatio: Number.isFinite(r) && r > 0 && r <= 50 ? r : null };
  };
  function render() {
    let m;
    try { m = plotMeasures(W(), { from: from.value }); } catch (e) { m = { height: null, coverage: null, ratio: null, notes: [], floorLevels: [], siteArea_m2: null }; }
    const lim = typed(), rows = rowsOf(m, lim);
    const money = (key, v) => (v === null ? null : key === 'height' ? L(v) : key === 'coverage' ? t('site.sp.pct', { n: v }) : String(v));
    const how = (r) => {
      if (r.limit === null) return t('site.sp.none');
      if (r.diff === null) return t('site.sp.nofig');
      const amt = r.key === 'height' ? L(Math.abs(r.diff)) : r.key === 'coverage' ? t('site.sp.pct', { n: Math.round(Math.abs(r.diff) * 10) / 10 }) : String(Math.round(Math.abs(r.diff) * 100) / 100);
      return r.over ? t('site.sp.over', { amount: amt }) : t('site.sp.left', { amount: amt });
    };
    body.replaceChildren(...rows.map((r) => el('tr', { 'data-sp-row': r.key, className: r.over ? 'bc-over' : '' },
      el('th', { scope: 'row' }, t('site.sp.' + r.key)), el('td', { 'data-sp-have': '' }, money(r.key, r.have) ?? t('site.sp.nofig')),
      el('td', { 'data-sp-limit': '' }, money(r.key, r.limit) ?? t('site.sp.none')), el('td', { 'data-sp-diff': '' }, how(r)))));
    const lines = [];
    if (m.siteArea_m2 !== null) lines.push(t('site.sp.site', { area: fmtArea(m.siteArea_m2 * 1e6, u) }));
    if (m.floorLevels?.length) lines.push(t('site.sp.floors', { levels: m.floorLevels.join(', ') }));
    for (const k of m.notes || []) lines.push(t('site.sp.note.' + k));
    if (m.height === null && m.coverage === null && m.siteArea_m2 !== null) lines.push(t('site.sp.note.none'));
    notes.replaceChildren(...lines.map((x) => el('p', { className: 'bc-muted' }, x)));
  }
  for (const i of [f.height, f.cov, f.ratio]) i.addEventListener('input', render);
  from.addEventListener('change', render);

  const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-sp-save': '' }, t('site.sp.save'));
  ok.addEventListener('click', () => {
    err.textContent = '';
    const h = f.height.value.trim() === '' ? null : parseLen(f.height.value, u), c = num(f.cov.value), r = num(f.ratio.value);
    if (h !== null && !(Number.isFinite(h) && h > 0)) { err.textContent = t('model.err.sp.height'); return; }
    if (c !== null && !(Number.isFinite(c) && c >= 0 && c <= 100)) { err.textContent = t('model.err.sp.coverage'); return; }
    if (r !== null && !(Number.isFinite(r) && r > 0 && r <= 50)) { err.textContent = t('model.err.sp.ratio'); return; }
    A.commit(setPlot({ maxHeight: h, heightFrom: from.value, maxCoverage: c, maxRatio: r, reference: f.ref.value }), { label: t('site.sp.what'), verb: t('model.verb.changed') });
    const wait = (n) => setTimeout(() => { if ((A.S.busy || A.S.reloading || A.S.queue?.length) && n < 600) wait(n + 1); else render(); }, 50);
    wait(0);
  });
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-sp-h', 'data-sp-dialog': '' },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-sp-h' }, t('site.sp.title')),
      el('p', { className: 'bc-muted' }, t('site.sp.lead')),
      field(t('site.sp.f.height', { unit: u }), f.height), field(t('site.sp.f.from'), from), field(t('site.sp.f.cov'), f.cov), field(t('site.sp.f.ratio'), f.ratio), field(t('site.sp.f.ref'), f.ref),
      el('table', { className: 'bc-table' },
        el('thead', {}, el('tr', {}, el('th', {}, t('site.sp.h.what')), el('th', {}, t('site.sp.h.model')), el('th', {}, t('site.sp.h.limit')), el('th', {}, t('site.sp.h.diff')))), body),
      notes, el('p', {}, ok), err,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'close', 'data-sp-close': '' }, t('site.sp.close')))));
  dlg.addEventListener('close', () => dlg.remove());
  A.root.append(dlg);
  render();
  dlg.showModal();
}

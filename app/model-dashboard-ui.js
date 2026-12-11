/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-dashboard-ui.js: the Model dashboard panel (market watch row MW.576). A thin page over model-dashboard.js.
 *
 *   mountDashboard({ root, modelUi, editor(), name(), t, status }) → { render(), open(), snapshot(name), setTarget(id, op, value), clearTarget(id), html(), csv(), state, changed() }
 *
 * Where a person finds it: left panel › Model checks › Model dashboard [data-dash-details] (link [data-dash-open] under Audit; Tools ›
 * Model dashboard, typed DASHBOARD): the groups of figures [data-dash-group=<group>], each figure a row [data-dash-fig=<id>] with its
 * value [data-dash-value], the change since the last snapshot [data-dash-delta] and a trend line (SVG); the line saying when the audit was
 * last run [data-dash-audit] with Run the audit [data-dash-runaudit]; Take snapshot [data-dash-snap] with its name [data-dash-name]; the
 * snapshots [data-dash-snaps]; Targets: figure [data-dash-tfig], at most / at least [data-dash-top], the number [data-dash-tval], Set
 * [data-dash-tset], each target [data-dash-target=<id>] met or not [data-dash-met] with Remove; Download the page [data-dash-html] and
 * Download as CSV [data-dash-csv]. Snapshots and targets are kept in the model file. Nothing leaves the computer.
 * Test hook: window.bimcraftDashboard.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { isMetric } from './model-units.js';
import { readInput, figures, delta, series, takeSnapshot, judge, readStore, storeOp, dashboardHtml, dashboardCsv, fmtValue, fmtDelta, trendSvg, LIMITS } from './model-dashboard.js';

export function mountDashboard(host) {
  const { root, t } = host;
  const T = (k, v) => t('dash.' + k, v);
  const A = host.modelUi.extend({});
  const S = { figs: [], store: { snapshots: [], targets: {} }, audit: null, input: null };
  let details = null, box = null;
  const shut = new Set(), opened = new Set();   // the groups a person closed or opened stay so when the panel is drawn again
  const units = () => { try { return localStorage.getItem('bimcraft.model.units') || 'mm'; } catch (e) { return 'mm'; } };
  const imperial = () => !isMetric(units());
  const label = (f) => t(f.label, { ...f.vars, set: f.vars?.set ? t('audit.set.' + f.vars.set) : '', discipline: f.vars?.discipline ? t('audit.disc.' + f.vars.discipline) : '' });
  const day = () => new Date().toISOString();

  /** Read everything now: the model, the kept snapshots and targets, the last audit. */
  function gather() {
    const ed = host.editor();
    if (!ed) { S.figs = []; S.input = null; return false; }
    const au = window.bimcraftAudit?.last?.() || null;
    let problems = [];
    try { problems = window.ccProblems?.store?.list?.({}).filter((p) => String(p.id).startsWith('bimcraft.audit:')) || []; } catch (e) { problems = []; }
    let size = null;
    try { size = ed.save().length; } catch (e) { size = null; }
    S.input = readInput(ed, { audit: au ? { ...au, at: window.bimcraftAudit?.state?.at || '' } : null, problems, fileSize: size });
    S.figs = figures(S.input);
    try { S.store = readStore(new ModelWriter(ed.W, ed.api, ed.mid)); } catch (e) { S.store = { snapshots: [], targets: {} }; host.status(String(e.message || e), true); }
    S.audit = S.input.audit ? { at: window.bimcraftAudit?.state?.at || '' } : null;
    return true;
  }
  const data = () => ({ name: (host.name?.() || 'model').replace(/\.ifc$/i, ''), date: day().slice(0, 10), figs: S.figs, snapshots: S.store.snapshots, targets: S.store.targets, auditAt: S.audit?.at || '', imperial: imperial(), lang: document.documentElement.lang || 'en' });
  const save = (store, done) => {
    let why = null;
    A.commit(storeOp(store), { label: T('undo'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError: (e, text) => { why = e.key ? t(e.key) : text || e.message; } });
    if (why) { host.status(why, true); return false; }
    if (done) host.status(done);
    render();
    return true;
  };

  function snapshot(name) {
    if (!gather()) { host.status(T('nomodel'), true); return false; }
    const list = takeSnapshot(S.store.snapshots, { at: day(), name, figs: S.figs });
    return save({ snapshots: list, targets: S.store.targets }, T('snap.done', { name: list[list.length - 1].name }));
  }
  function setTarget(id, op, value) {
    const v = Number(String(value).trim().replace(',', '.'));
    if (!Number.isFinite(v) || !S.figs.some((f) => f.id === id)) { host.status(T('target.bad'), true); return false; }
    return save({ snapshots: S.store.snapshots, targets: { ...S.store.targets, [id]: { op: op === 'min' ? 'min' : 'max', value: v } } }, T('target.done'));
  }
  function clearTarget(id) {
    const tg = { ...S.store.targets }; delete tg[id];
    return save({ snapshots: S.store.snapshots, targets: tg });
  }
  const html = () => dashboardHtml(data(), t);
  const csv = () => '﻿' + dashboardCsv(data(), t);
  const give = (name, text, type) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const fileName = (ext) => ((host.name?.() || 'model').replace(/\.ifc$/i, '') + ' ' + T('file') + '.' + ext);   // i18n-ignore: a file name

  function render() {
    if (!box) return;
    if (!gather()) { box.replaceChildren(el('p', { className: 'bc-muted', 'data-dash-none': '' }, T('nomodel'))); return; }
    const snaps = S.store.snapshots, last = snaps[snaps.length - 1] || null, dl = last ? delta(S.figs, last) : new Map(), o = { imperial: imperial() };
    const judged = new Map(judge(S.figs, S.store.targets).map((j) => [j.id, j]));
    const kids = [el('p', { className: 'bc-muted' }, T('intro'))];
    kids.push(el('p', { className: 'bc-muted', 'data-dash-audit': S.audit ? S.audit.at : '' }, S.audit ? T('audit.at', { date: S.audit.at }) : T('audit.none')));
    if (!S.audit) kids.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dash-runaudit': '', onClick: () => { window.bimcraftAudit?.run?.(); render(); } }, T('runaudit'))));
    const name = el('input', { type: 'text', className: 'bc-input', maxlength: LIMITS.name, 'data-dash-name': '', 'aria-label': T('snap.name'), placeholder: T('snap.name') });
    kids.push(el('div', { className: 'bc-find-row' }, name, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-dash-snap': '', onClick: () => snapshot(name.value) }, T('snap')), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dash-refresh': '', onClick: () => render() }, T('refresh'))));
    kids.push(el('p', { className: 'bc-muted', 'data-dash-snaps': String(snaps.length) }, snaps.length ? T('snap.list', { n: snaps.length, names: snaps.slice(-5).map((s) => s.name).join(', '), last: last.name }) : T('snap.none')));
    for (const g of [...new Set(S.figs.map((f) => f.group))]) {
      const rows = S.figs.filter((f) => f.group === g).map((f) => {
        const j = judged.get(f.id), d = dl.get(f.id);
        return el('tr', { 'data-dash-fig': f.id },
          el('td', {}, label(f)),
          el('td', { className: 'bc-num', 'data-dash-value': f.value === null ? '' : String(f.value) }, fmtValue(f.value, f.unit, o)),
          el('td', { className: 'bc-num', 'data-dash-delta': d === null || d === undefined ? '' : String(d) }, last ? fmtDelta(d, f.unit, o) : ''),
          el('td', { 'data-dash-trend': '' }), el('td', {}, j ? el('span', { 'data-dash-met': j.met === null ? 'unknown' : String(j.met) }, T('target.' + j.op, { n: fmtValue(j.value, f.unit, o) }) + ' – ' + (j.met === true ? T('met') : j.met === false ? T('notmet') : T('unknown'))) : ''));
      });
      const tbl = el('table', { className: 'bc-table' }, ...rows);
      rows.forEach((tr, i) => { const f = S.figs.filter((x) => x.group === g)[i]; tr.querySelector('[data-dash-trend]').innerHTML = trendSvg(series(snaps, S.figs, f.id), { w: 90, h: 22 }); });   // our own SVG, numbers only
      const grp = el('details', { className: 'bc-set', open: opened.has(g) || (!shut.has(g) && (g === 'elements' || g === 'rooms' || g === 'area')), 'data-dash-group': g }, el('summary', {}, T('group.' + g)), tbl);
      grp.addEventListener('toggle', () => { if (grp.open) { opened.add(g); shut.delete(g); } else { shut.add(g); opened.delete(g); } });
      kids.push(grp);
    }
    // targets
    const fig = el('select', { className: 'bc-mb-select field-cc', 'data-dash-tfig': '', 'aria-label': T('target.fig') }, ...S.figs.map((f) => el('option', { value: f.id }, label(f))));
    const op = el('select', { className: 'bc-mb-select field-cc', 'data-dash-top': '', 'aria-label': T('target.op') }, el('option', { value: 'max' }, T('target.opmax')), el('option', { value: 'min' }, T('target.opmin')));
    const val = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', 'data-dash-tval': '', 'aria-label': T('target.val'), value: '0' });
    const tg = [...judged.values()].map((j) => { const f = S.figs.find((x) => x.id === j.id); return el('li', { 'data-dash-target': j.id }, (f ? label(f) : j.id) + ': ' + T('target.' + j.op, { n: fmtValue(j.value, f?.unit || '', o) }), ' ', el('button', { type: 'button', className: 'bc-linkbtn', 'data-dash-tdel': j.id, onClick: () => clearTarget(j.id) }, T('target.remove'))); });
    const tgBox = el('details', { className: 'bc-set', 'data-dash-targets': '', open: opened.has('targets') || tg.length > 0 }, el('summary', {}, T('targets')), el('p', { className: 'bc-muted' }, T('target.note')),
      el('div', { className: 'bc-find-row' }, fig, op, val, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dash-tset': '', onClick: () => setTarget(fig.value, op.value, val.value) }, T('target.set'))), el('ul', {}, ...tg));
    tgBox.addEventListener('toggle', () => { if (tgBox.open) opened.add('targets'); else opened.delete('targets'); });
    kids.push(tgBox);
    kids.push(el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dash-html': '', onClick: () => give(fileName('html'), html(), 'text/html') }, T('download.html')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dash-csv': '', onClick: () => give(fileName('csv'), csv(), 'text/csv') }, T('download.csv'))));
    kids.push(el('p', { className: 'bc-muted' }, T('keep')));
    box.replaceChildren(...kids);
  }

  function ensurePanel() {
    if (box) return;
    const audit = root.querySelector('[data-audit-open]') || root.querySelector('[data-audit-details]') || root.querySelector('[data-checks-details]');
    details = el('details', { className: 'bc-find-details', 'data-dash-details': '' }, el('summary', { className: 'bc-h' }, T('title')), el('div', { 'data-dash-panel': '' }));
    box = details.querySelector('div');
    const btn = el('button', { type: 'button', className: 'bc-linkbtn', 'data-dash-open': '', onClick: () => open() }, T('open'));
    if (audit) audit.after(details, btn); else root.append(details, btn);
    details.addEventListener('toggle', () => { if (details.open) render(); });
  }
  function open() { ensurePanel(); details.open = true; details.scrollIntoView?.({ block: 'nearest' }); render(); }
  ensurePanel();
  const api = { render, open, snapshot, setTarget, clearTarget, html, csv, state: S, gather, changed() { S.figs = []; S.store = { snapshots: [], targets: {} }; if (details?.open) render(); } };
  if (typeof window !== 'undefined') window.bimcraftDashboard = api;
  return api;
}

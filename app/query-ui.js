/* SPDX-License-Identifier: Apache-2.0 */
/**
 * query-ui.js — the Query panel (MW.365): one typed line about the model, answered as a table. query.js reads the line and
 * runs it over the property index Find uses; this file is the panel: the line with completion, the table (sortable; a click
 * on a row selects its elements), run time and row count, Save as report (kept in the model file: property set
 * CadCraft_Queries on IfcProject, `Reports` = JSON), CSV, Refresh and a stale mark after the model changes.
 *
 *   mountQuery(ctx) → { run(text), render(), results() }
 *     ctx: { body, details, t, el, status, mode(), model(), index(), spacesIndex(), ifc(), editor(), viewer(), afterPick, showMany,
 *            showProps, clearProps, download, apply(label, op), fileName() }
 *   readLinks(api, mid, model) → { host, contains, room } read from the file's relations (host: IfcRelVoidsElement + IfcRelFillsElement;
 *     room: IfcRelSpaceBoundary); readExtra(api, mid, ids) → { 'x:width', 'x:height' } the doors' and windows' own OverallWidth / OverallHeight
 *   readReports(w) · saveReportsOp(reports)       the kept reports, in and out of the file (one undo step)
 *
 * The table is drawn with el(): a cell is text, never HTML. At most 2,000 rows are drawn (the line says so); the CSV has them all.
 */
import { run as runQuery, parse, describe, EXPECT_KIND, completions, resultCsv, cleanReports, reportsJson, REPORTS_PSET, REPORTS_FORMAT, MAX_REPORTS } from './query.js';
import { ModelWriter } from './model-write.js';
import { ids as idsOf, lengthUnitMm } from './ifc-util.js';

export const DRAW_ROWS = 2000;
const projectOf = (w) => { try { return idsOf(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };

/** The kept reports of the open file. */
export function readReports(w) {
  const p = w ? projectOf(w) : null;
  if (!p) return [];
  let ps = null;
  try { ps = w.readPset(p, REPORTS_PSET); } catch (e) { ps = null; }
  return ps && typeof ps.Reports === 'string' ? cleanReports(ps.Reports) : [];
}
/** Keep these reports in the file (one undo step). */
export function saveReportsOp(reports) {
  const json = reportsJson(reports);
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = projectOf(w);
      if (!p) throw Object.assign(new Error('no project'), { key: 'query.err.noproject' });   // i18n-ignore: the person reads the key's sentence
      w.upsertPset(p, REPORTS_PSET, [['Reports', 'IFCTEXT', json], ['Format', 'IFCLABEL', REPORTS_FORMAT]]);
      return { id: p, ids: [p], made: new Map(), reports: cleanReports(json) };
    });
  };
}

const PRE = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9 };
/** m, m² and m³ per file unit: the file's own area and volume units when it states them, else the length unit squared and cubed. */
export function unitScales(api, mid, mm) {
  const out = { length: mm / 1000, area: (mm / 1000) ** 2, volume: (mm / 1000) ** 3 };
  try {
    const proj = idsOf(api, mid, 'IFCPROJECT')[0];
    const p = proj ? api.GetLine(mid, proj, false) : null;
    const assign = p?.UnitsInContext ? api.GetLine(mid, p.UnitsInContext.value, true) : null;
    for (const u of assign?.Units || []) {
      const kind = { AREAUNIT: 'area', VOLUMEUNIT: 'volume' }[val(u?.UnitType)];
      if (!kind) continue;
      const pre = val(u.Prefix);
      if (u.ConversionFactor) {
        const f = u.ConversionFactor, arr = Array.isArray(f.value) ? f.value : null, v = Number(arr ? val(arr[0]) : val(f.ValueComponent));
        if (Number.isFinite(v) && v > 0) out[kind] = v;   // a square foot = 0.0929… m²
      } else out[kind] = pre ? (PRE[pre] ?? 1) : 1;
    }
  } catch (e) { /* the derived scales stand */ }
  return out;
}

const val = (x) => (x && typeof x === 'object' && 'value' in x ? x.value : x);
const list = (api, mid, name) => { try { const v = api.GetLineIDsWithType(mid, api.GetTypeCodeFromName(name), true); const out = []; for (let i = 0; i < v.size(); i++) out.push(v.get(i)); return out; } catch (e) { return []; } };

/** Relations of the file as maps of express ids: host (a door → its wall), contains (a wall → its doors and windows), room (an element → its spaces). */
export function readLinks(api, mid, spaceIds = null) {
  const opening = new Map(), host = new Map(), contains = new Map(), room = new Map();
  for (const rid of list(api, mid, 'IFCRELVOIDSELEMENT')) { const r = api.GetLine(mid, rid, false); if (r?.RelatingBuildingElement && r.RelatedOpeningElement) opening.set(r.RelatedOpeningElement.value, r.RelatingBuildingElement.value); }
  for (const rid of list(api, mid, 'IFCRELFILLSELEMENT')) {
    const r = api.GetLine(mid, rid, false), h = r && opening.get(r.RelatingOpeningElement?.value);
    if (h === undefined || !r.RelatedBuildingElement) continue;
    const c = r.RelatedBuildingElement.value;
    host.set(c, h);
    if (!contains.has(h)) contains.set(h, []);
    contains.get(h).push(c);
  }
  for (const rid of list(api, mid, 'IFCRELSPACEBOUNDARY')) {
    const r = api.GetLine(mid, rid, false), s = r?.RelatingSpace?.value, e = r?.RelatedBuildingElement?.value;
    if (s === undefined || e === undefined) continue;
    if (!room.has(e)) room.set(e, []);
    if (!room.get(e).includes(s)) room.get(e).push(s);
  }
  return { host, contains, room };
}
/** The doors' and windows' own width and height (attributes, not property sets), in file units. */
export function readExtra(api, mid, ids) {
  const out = { 'x:width': new Map(), 'x:height': new Map() };
  for (const cls of ['IFCDOOR', 'IFCWINDOW']) {
    for (const id of list(api, mid, cls)) {
      if (!ids.has(id)) continue;
      const l = api.GetLine(mid, id, false), w = val(l?.OverallWidth), h = val(l?.OverallHeight);
      if (typeof w === 'number' && w > 0) out['x:width'].set(id, w);
      if (typeof h === 'number' && h > 0) out['x:height'].set(id, h);
    }
  }
  return out;
}

export function mountQuery(ctx) {
  const { body, details, el, status } = ctx;
  const t = (k, v) => ctx.t(k, v);
  if (!body) return null;
  const S = { line: '', res: null, ran: null, err: null, sort: null, reports: [], saving: false, cache: null, current: null, stale: new Map() };

  const revision = () => { const e = ctx.editor(); return (ctx.model() ? ctx.model().keyBase + ':' : '') + (e ? (e.changes?.length ?? 0) + ':' + (e.undone?.length ?? 0) : ''); };
  const wr = () => { const e = ctx.editor(); return e && e.mid != null ? new ModelWriter(e.W, e.api, e.mid) : null; };

  // what the runner needs from the file: built once per model, again after an edit
  function context() {
    const model = ctx.model(), rev = revision();
    if (S.cache && S.cache.model === model && S.cache.rev === rev) return S.cache.c;
    const ix = ctx.index();
    const api = ctx.ifc().api, mid = model.modelID;
    let unitMm = 1;
    try { unitMm = lengthUnitMm(api, mid) || 1; } catch (e) { unitMm = 1; }
    const links = readLinks(api, mid);
    const c = { ix, unitMm, scales: unitScales(api, mid, unitMm), links, extra: readExtra(api, mid, new Set(ix.ids)), spaces: (() => { try { return ctx.spacesIndex(); } catch (e) { return null; } })() };
    S.cache = { model, rev, c };
    return c;
  }

  function errorText(e) {
    const exp = (e.expected || []).map((x) => (x === EXPECT_KIND ? t('query.err.expect.kind') : x)).join(', ');
    const cand = (e.candidates || []).join(', ');
    const at = t('query.err.at', { line: e.line, column: e.column });
    switch (e.code) {
      case 'empty': return t('query.err.empty');
      case 'word': return at + t('query.err.word', { word: e.word, expected: exp });
      case 'end': return at + t('query.err.end', { expected: exp });
      case 'quote': return at + t('query.err.quote');
      case 'char': return at + t('query.err.char', { word: e.word });
      case 'unit': return at + t('query.err.unit', { word: e.word });
      case 'kind': return at + t('query.err.kind', { word: e.word, expected: exp });
      case 'column': return at + t(cand ? 'query.err.column.near' : 'query.err.column', { word: e.word, candidates: cand });
      case 'ambiguous': return at + t('query.err.ambiguous', { word: e.word, candidates: cand });
      case 'plain': return at + t('query.err.plain', { word: e.word });
      case 'agg': return at + t('query.err.agg', { word: e.word });
      case 'orderby': return at + t('query.err.orderby', { word: e.word, candidates: cand });
      case 'links': return at + t('query.err.links', { word: e.word });
      case 'qualifier': return at + t('query.err.qualifier', { word: e.word });
      case 'limit': return at + t('query.err.limit');
      default: return describe(e);
    }
  }

  function run(text, { silent = false } = {}) {
    S.line = String(text ?? S.line);
    if (ctx.mode() !== 'ifc' || !ctx.model()) { S.err = t('query.needs'); S.res = null; render(); return null; }
    let res;
    try { res = runQuery(S.line, context()); } catch (e) { res = { ok: false, error: { code: 'internal', line: 1, column: 1, word: '' } }; console.error(e); }
    if (!res.ok) { S.err = errorText(res.error); S.res = null; S.ran = null; render(); if (!silent) status(S.err, true); return null; }
    S.err = null; S.res = res; S.sort = null; S.ran = { rev: revision(), text: S.line };
    render();
    if (!silent) status(t('query.done', { n: res.total, ms: res.ms }));
    return res;
  }

  const sortedRows = () => {
    const r = S.res;
    if (!r || !S.sort) return r ? r.rows.map((row, i) => [row, i]) : [];
    const { col, dir } = S.sort, collate = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return r.rows.map((row, i) => [row, i]).sort((a, b) => {
      const x = a[0][col], y = b[0][col], ex = x === '' || x === undefined, ey = y === '' || y === undefined;
      if (ex || ey) return ex === ey ? a[1] - b[1] : ex ? 1 : -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : collate.compare(String(x), String(y))) * dir || a[1] - b[1];
    });
  };
  const fmt = (v, c) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000)) : String(v ?? ''));
  const unitMark = (d) => (d === 'length' ? ' (m)' : d === 'area' ? ' (m²)' : d === 'volume' ? ' (m³)' : '');   // i18n-ignore: unit marks

  function pick(i) {
    const keys = S.res?.keys[i];
    if (!keys || !keys.length || !ctx.viewer()) return;
    ctx.viewer().select(keys);
    ctx.afterPick();
    if (keys.length > 1) ctx.showMany(); else ctx.showProps(keys[0]);
    status(t('query.picked', { n: keys.length }));
  }

  function csv() {
    if (!S.res) { status(t('query.nothing'), true); return; }
    const base = String(ctx.fileName?.() || 'model').replace(/\.ifc$/i, '');
    const name = base + ' query.csv';   // i18n-ignore: a file name
    ctx.download(name, '﻿' + resultCsv(S.res), 'text/csv;charset=utf-8');
    status(t('query.csv.done', { name }));
  }

  // ---- kept reports
  const stale = (name) => S.stale.get(name) === true;
  function loadReports() { S.reports = readReports(wr()); }
  async function persist(reports, label) {
    try { await ctx.apply(label, saveReportsOp(reports)); } catch (e) { status(e.key ? t(e.key) : (e.message || String(e)), true); return false; }
    S.reports = cleanReports(reportsJson(reports));
    return true;
  }
  async function saveReport() {
    const input = body.querySelector('[data-query-report-name]');
    if (!S.saving) { S.saving = true; render(); body.querySelector('[data-query-report-name]')?.focus(); return; }
    const name = input.value.trim();
    if (!name || !S.line.trim()) return;
    const p = parse(S.line);
    if (!p.ok) { status(errorText(p.error), true); return; }
    const rest = S.reports.filter((r) => r.name.toLowerCase() !== name.toLowerCase());
    if (rest.length >= MAX_REPORTS) { status(t('query.report.many', { n: MAX_REPORTS }), true); return; }
    if (await persist([...rest, { name, text: S.line }], t('query.undo.save', { name }))) {
      S.saving = false; S.current = name; run(S.line, { silent: true }); markFresh(name);
      status(t('query.report.saved', { name }));
    }
  }
  async function removeReport(name) {
    if (await persist(S.reports.filter((r) => r.name !== name), t('query.undo.remove', { name }))) { S.stale.delete(name); if (S.current === name) S.current = null; render(); status(t('query.report.removed', { name })); }
  }
  function markFresh(name) { S.stale.set(name, false); S.ranRev = revision(); render(); }
  function openReport(r) {
    S.current = r.name;
    const line = r.text;
    S.line = line;
    const res = run(line);
    if (res) { S.stale.set(r.name, false); render(); }
  }
  /** Stale: the model changed since the table was made. */
  function isStale() { return !!S.ran && S.ran.rev !== revision(); }

  // ---- completion: what the line can continue with, from the open model
  function completeOptions(text) {
    let comp;
    try { comp = completions(ctx.index()); } catch (e) { return []; }
    const m = /([A-Za-z_][A-Za-z0-9_.]*)$/.exec(text);
    const part = m ? m[1].toLowerCase() : '', head = m ? text.slice(0, text.length - m[1].length) : text;
    const prev = (/([A-Za-z]+)\s+$/.exec(head) || [])[1]?.toLowerCase() || '';
    const pool = prev === 'from' || prev === 'join' ? comp.kinds : ['select', 'from', 'where', 'group by', 'order by', 'join', 'limit'].includes(prev) || /,\s*$/.test(head) || /\b(and|or|not|has|sum|avg|min|max|count)\s+$/i.test(head) || /\b(by)\s+$/i.test(head) ? [...comp.fields, ...comp.words] : [...comp.words, ...comp.fields];   // i18n-ignore: words of the query language
    const out = [];
    for (const w of pool) if (w.toLowerCase().startsWith(part) && w.toLowerCase() !== part) out.push(head + w);
    return out.slice(0, 40);
  }

  function render() {
    if (!body) return;
    if (ctx.mode() !== 'ifc' || !ctx.model()) { body.replaceChildren(el('p', { className: 'bc-muted' }, t('query.needs'))); return; }
    if (!S.loaded) { S.loaded = true; try { loadReports(); } catch (e) { S.reports = []; } }
    const old = body.querySelector('[data-query-line]');
    const keep = old && document.activeElement === old ? { start: old.selectionStart } : null;
    const input = el('input', { type: 'text', className: 'bc-input bc-query-line', value: S.line, 'aria-label': t('query.line'), placeholder: t('query.placeholder'), list: 'bc-query-opts', spellcheck: false, autocomplete: 'off', 'data-query-line': '' });
    const dl = el('datalist', { id: 'bc-query-opts' }, completeOptions(S.line).map((v) => el('option', { value: v })));
    input.addEventListener('input', () => { S.line = input.value; dl.replaceChildren(...completeOptions(S.line).map((v) => el('option', { value: v }))); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(input.value); } });
    const r = S.res, stl = isStale();
    const rows = sortedRows();
    const drawn = rows.slice(0, DRAW_ROWS);
    const head = r ? el('tr', {}, r.columns.map((c, i) => el('th', { scope: 'col', 'aria-sort': S.sort && S.sort.col === i ? (S.sort.dir > 0 ? 'ascending' : 'descending') : 'none', className: c.kind === 'number' ? 'bc-num' : '' },
      el('button', { type: 'button', className: 'bc-linkbtn', 'data-query-sort': String(i), title: t('query.sort'), onClick: () => { S.sort = S.sort && S.sort.col === i ? { col: i, dir: -S.sort.dir } : { col: i, dir: 1 }; render(); } }, c.label + unitMark(c.dim))))) : null;
    const table = r ? el('div', { className: 'bc-query-scroll' }, el('table', { className: 'bc-qto-table bc-query-table', 'data-query-table': '' },
      el('thead', {}, head),
      el('tbody', {}, drawn.map(([row, i]) => el('tr', { tabindex: '0', 'data-query-row': String(i), title: t('query.row.title'), onClick: () => pick(i), onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } } },
        row.map((v, ci) => el('td', { className: r.columns[ci].kind === 'number' ? 'bc-num' : '' }, fmt(v, r.columns[ci])))))))) : null;
    const nameBox = el('input', { type: 'text', className: 'bc-input', 'aria-label': t('query.report.name'), placeholder: t('query.report.name'), maxLength: 80, value: S.current || '', 'data-query-report-name': '', hidden: !S.saving });
    nameBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveReport(); } });
    body.replaceChildren(el('div', { className: 'bc-find bc-query' },
      el('div', { className: 'bc-find-row' }, input, dl),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-query-go': '', onClick: () => run(input.value) }, el('i', { className: 'bi bi-play', 'aria-hidden': 'true' }), ' ', t('query.go')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-query-refresh': '', disabled: !S.ran, onClick: () => run(S.ran ? S.ran.text : S.line) }, t('query.refresh')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-query-csv': '', disabled: !r, onClick: () => csv() }, t('query.csv'))),
      S.err ? el('p', { className: 'bc-error', role: 'alert', 'data-query-error': '' }, S.err) : null,
      r ? el('p', { className: 'bc-muted', 'data-query-count': '' }, t('query.count', { n: r.total, ms: r.ms }), r.truncated ? ' ' + t('query.cut', { n: r.rows.length }) : '', drawn.length < rows.length ? ' ' + t('query.drawn', { n: drawn.length }) : '') : null,
      stl ? el('p', { className: 'bc-muted', role: 'status', 'data-query-stale': '' }, el('i', { className: 'bi bi-exclamation-circle', 'aria-hidden': 'true' }), ' ', t('query.stale')) : null,
      table,
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-query-report-save': '', disabled: !S.line.trim() || !ctx.editor(), onClick: () => saveReport() }, t('query.report.save')), nameBox),
      el('p', { className: 'bc-h' }, t('query.reports')),
      S.reports.length ? el('ul', { className: 'bc-find-sets', 'data-query-reports': '' }, S.reports.map((x) => el('li', {},
        el('button', { type: 'button', className: 'bc-linkbtn', title: t('query.report.open', { name: x.name }), 'data-query-report': x.name, onClick: () => openReport(x) }, x.name),
        S.current === x.name && stl ? el('span', { className: 'bc-muted', 'data-query-report-stale': x.name }, ' ' + t('query.stale.mark')) : null,
        el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('query.report.remove', { name: x.name }), 'aria-label': t('query.report.remove', { name: x.name }), onClick: () => removeReport(x.name) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' })))))
        : el('p', { className: 'bc-muted' }, t('query.reports.none')),
      el('p', { className: 'bc-muted' }, t('query.note'))));
    if (keep) { const n = body.querySelector('[data-query-line]'); n?.focus(); try { n.setSelectionRange(keep.start, keep.start); } catch (e) { /* not a text box */ } }
  }

  // a new model or an edit: the table is marked stale on the next draw; a model change reloads the kept reports
  let seen = '';
  const tick = () => {
    if (!details || !details.open) return;
    const r = revision(), m = ctx.model();
    if (r !== seen) { const first = seen === ''; seen = r; if (!first) { S.loaded = false; S.cache = null; } render(); }
    if (S.ran && m && !S.res) render();
  };
  details?.addEventListener('toggle', () => { if (details.open) { seen = revision(); S.loaded = false; render(); } });
  const timer = setInterval(tick, 700);
  window.bimcraftQuery = { context: () => { try { return ctx.mode() === 'ifc' && ctx.model() ? context() : null; } catch (e) { return null; } }, run: (text) => run(text), results: () => S.res, state: () => ({ line: S.line, stale: isStale(), reports: S.reports.map((r) => r.name), error: S.err }), render, csv: () => (S.res ? resultCsv(S.res) : ''), stop: () => clearInterval(timer) };   // for tests
  return { run, render, results: () => S.res };
}

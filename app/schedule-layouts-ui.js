/* SPDX-License-Identifier: Apache-2.0 */
/**
 * schedule-layouts-ui.js — the Schedules panel's layout, set-ups, exports and figure links (0.10 BK.39, BK.149, BK.142, BK.29;
 * session bk-r3-schedules-10). A thin adapter through the plan's extend(): the work is in schedule-layouts.js, schedule-data.js,
 * finishes-model.js (no DOM) and tables/table.js (the one layout engine).
 *
 * What it adds to the panel:
 *   - four finish schedules (Finishes by room, by wall, by zone, Finish quantities) and the Room finishes dialog (finishes-ui.js)
 *   - Group by and Totals for the schedule shown, a column read from a property, Save as a set-up (kept in the file; it joins the
 *     Schedules list), Remove
 *   - the office standard (Default Policies) on every schedule that does not state its own grouping, totals, title or heading case
 *   - Excel (.xlsx through the one writer), Copy for Google Sheets (tab-separated text on the clipboard: paste it into a sheet;
 *     nothing is sent to Google), and Download CSV following the layout
 *   - every line and figure selects the elements it came from (a cell's own elements when it has them, else its row's)
 *   - columns worked out by a formula (MW.203, tables/formula.js), and cells you type in or paste into (schedule-cells-ui.js)
 *
 *   mountScheduleLayouts(modelUi, { status }) → { state(), laid(), openFinishes() }
 */
import { el } from './ui-util.js';
import { csvCell } from './util.js';   // the one CSV cell writer: a cell starting with = + - @ gets its guard
import { ModelWriter } from './model-write.js';
import { tableCsv } from './ifc-qto.js';
import { onDefaults } from './defaults-hook.js';
import { measureCtx } from './quantity-schedules.js';
import { readMethodSetting } from './quantity-method.js';
import { toCsv, toTsv, figureIds, LIMITS } from './tables/table.js';
import { writeXlsx } from './tables/xlsx.js';
import { readSetups, saveSetupsOp, setupId, withProps, layOut, officeStandard, sheetOf, elementsOf, formulaColumns, formulaWords, literalUnit, MAX_FORMULAS, classGrouped } from './schedule-layouts.js';
import { CLS_PREFIX } from './classify-schedule.js';   // MW.1147
import { checkFormula, cleanFormulas, namesOf } from './tables/formula.js';   // MW.203: formula columns
import { mountScheduleCells } from './schedule-cells-ui.js';   // MW.203: type and paste in the table
import { finishSet, FINISH_KEYS, WALLFACE_KEYS, withTables, withSetups, underStandard, projectName } from './schedule-data.js';
import { openFinishesDialog } from './finishes-ui.js';
import { openCurtainsDialog } from './curtains-ui.js';   // 0.13 MW.54
import { openSpecDialog } from './spec-ui.js';
import { specSections, specMarkdown } from './spec-model.js';
import { grossSideReader } from './quantity-schedules.js';
import { readMaterials } from './project-materials.js';
import { fmtArea, fmtFine } from './model-units.js';
import { readProjectInfo, infoMap } from './project-info.js';
import { registerDocField, noteFigures, mdTable, mdEscape } from './doc-fields.js';

export function mountScheduleLayouts(modelUi, { status = () => {} } = {}) {
  let A = null;
  const P = { panel: new Map(), props: new Map(), formulas: new Map(), all: null, last: null, pending: null, controls: null, memo: null };
  const t = (k, v) => A.t(k, v);
  const cells = mountScheduleCells({ api: () => A, status });
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const ctx = () => { const w = W(); let info = {}; try { info = infoMap(readProjectInfo(w), { yes: A.t('pi.yes'), no: A.t('pi.no') }); } catch (e) { /* no project */ } return { w, units: A.units(), t: A.t, project: projectName(w), standard: officeStandard(), info }; };   // 0.13 MW.83: info = project information words for a heading {@client.name}
  onDefaults(() => { P.memo = null; try { if (A?.S.on) A.refresh(); } catch (e) { /* the plan is not up yet */ } });

  // the four finish schedules: one reading per model change
  function finishes() {
    const ed = A.ed(), snap = A.S.data;
    if (!ed || !snap) return {};
    const U = A.units();
    if (P.memo && P.memo.snap === snap && P.memo.U === U && P.memo.ed === ed) return P.memo.out;
    const w = W(), loops = new Map();
    const loopsFor = (id) => { if (!loops.has(id)) { let L = null; try { L = A.loopsOf(id); } catch (e) { L = null; } loops.set(id, L); } return loops.get(id); };
    let out = {};
    try { out = finishSet(w, snap, loopsFor, { units: U, t: A.t, measure: measureCtx(snap, readMethodSetting(w).method, A.t) }); } catch (e) { console.error(e); out = {}; }
    P.memo = { snap, U, ed, out };
    return out;
  }
  const keysOf = (ids) => { const k = A.kb(); return (ids || []).map((id) => k + id); };
  // MW.860: picking a row also opens it in the model tree, which may scroll the panel; the schedule stays where it was, so the
  // second click of a double-click lands on the same cell
  const select = (ids) => {
    if (!ids || !ids.length) return;
    const box = document.querySelector('[data-msched]'), top = box?.getBoundingClientRect().top, kept = [];
    for (let n = box?.parentElement; n; n = n.parentElement) kept.push([n, n.scrollTop]);
    A.host.select(keysOf(ids));
    for (const [n, y] of kept) if (n.scrollTop !== y) n.scrollTop = y;
    const off = box ? box.getBoundingClientRect().top - top : 0;   // the tree above may have grown: follow it
    if (off) for (const [n] of kept) if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY)) { n.scrollTop += off; break; }
  };

  // ---- the schedule as laid out now (the set-up's layout, then what the panel's two lists say, then the office standard)
  function laidOf(kind, sc) {
    if (!sc || !sc.table) return null;
    const c = ctx(), own = P.panel.get(kind) || {}, props = P.props.get(kind) || [];
    // MW.1147: grouped by a classification system, the rows are split by code first, so the property and formula columns are read for each part
    const lay0 = { ...(sc.setup?.layout || {}), ...own };
    const tb0 = typeof lay0.groupBy === 'string' && lay0.groupBy.startsWith(CLS_PREFIX) ? classGrouped(sc.table, lay0, t).table : sc.table;
    const p = props.length ? withProps(tb0, props, c.w, { yes: t('sched.yes'), no: t('sched.no'), varies: t('sched.varies'), units: c.units, words: { units: t('sched.fx.cell.units'), zero: t('sched.fx.cell.zero'), value: t('sched.fx.cell.value'), error: t('sched.fx.cell.error') } }) : { table: tb0, empty: [] };
    const formulas = P.formulas.get(kind) || [];
    const f = formulaColumns(p.table, formulas, c);
    const base = { ...(sc.setup?.layout || {}) };
    // a set-up that names its columns still shows its formula columns, and what the panel has just added
    if (base.columns) base.columns = [...base.columns, ...f.table.cols.filter((x, j) => (x.formula || j >= tb0.cols.length) && !base.columns.includes(x.id)).map((x) => x.id)];
    const r = layOut(f.table, { ...base, ...own }, c);
    const formulaErrors = [...(sc.filled?.formulaErrors || []), ...f.errors];
    return { ...r, table: f.table, empty: p.empty, formulaErrors, kind, setup: sc.setup || null, source: sc.setup ? sc.setup.source : kind, active: !!(sc.setup || props.length || formulas.length || Object.keys(own).length || Object.keys(r.from).length) };
  }

  function draw(box, L, sc) {
    const laid = L.laid, n = laid.head.length;
    const cell = (tag, text, li, j, extra = {}) => {
      const td = el(tag, { ...extra, 'data-fig': li + ':' + j }, text);
      td.addEventListener('click', (e) => { e.stopPropagation(); select(figureIds(laid, li, j)); });
      return td;
    };
    const body = [], foot = [];
    laid.lines.forEach((l, li) => {
      if (l.kind === 'group') { const tr = el('tr', { className: 'bc-sch-group', 'data-sched-group-row': '' }, el('th', { colSpan: n, scope: 'colgroup' }, l.label)); tr.addEventListener('click', () => select(l.ids)); body.push(tr); return; }
      const cells = l.cells.concat(Array(Math.max(0, n - l.cells.length)).fill(''));
      const tr = el('tr', l.kind === 'row' ? { 'data-msched-row': String(l.row) } : { className: 'bc-sch-sub', ['data-sched-' + l.kind]: '' }, cells.map((c, j) => cell('td', c, li, j)));
      tr.addEventListener('click', () => select(l.ids));
      (l.kind === 'total' ? foot : body).push(tr);
    });
    const from = Object.keys(L.from);
    const std = from.length ? el('p', { className: 'bc-muted', 'data-sched-standard': from.join(' ') }, t('sched.standard.line', { what: from.map((k) => t('sched.standard.' + k.toLowerCase())).join(', ') })) : null;
    const empty = L.empty.length ? el('p', { className: 'bc-muted', 'data-sched-empty': '' }, t('sched.prop.empty', { list: L.empty.join(', ') })) : null;
    const wrong = (L.formulaErrors || []).map((e) => el('p', { className: 'bc-muted bc-fx-err', 'data-sched-formula-error': '' }, t('sched.fx.errline', { name: e.label, why: formulaWords(e.error, A.t) })));
    const title = L.active && laid.title ? el('p', { className: 'bc-sch-title', 'data-sched-title': '' }, el('strong', {}, laid.title)) : null;
    box.replaceChildren(...[laid.note ? el('p', { className: 'bc-muted', 'data-schedule-note': '' }, laid.note) : null, std, empty, ...wrong, title,
      laid.count ? el('table', { 'data-sched-laid': '' }, el('thead', {}, el('tr', {}, laid.head.map((h) => el('th', {}, h)))), el('tbody', {}, body), foot.length ? el('tfoot', {}, foot) : null) : el('p', { className: 'bc-muted', 'data-sched-none': '' }, t(L.table.rows.length ? 'sched.filter.none' : 'model.sch.none'))].filter(Boolean));
    cells.decorate(box, { laid, table: L.table, source: L.source, w: W() });
  }

  // ---- the controls under the Schedules list
  function controls(box) {
    if (P.controls && P.controls.isConnected) return P.controls;
    const sel = (name, label) => el('label', { className: 'bc-sched-ctl' }, el('span', {}, label), el('select', { className: 'bc-mb-select field-cc', ['data-sched-' + name]: '', 'aria-label': label }));
    const btn = (name, icon, label, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ['data-sched-' + name]: '', onClick: fn }, el('i', { className: 'bi bi-' + icon, 'aria-hidden': 'true' }), ' ', label);   // i18n-ignore: a class name
    const name = el('input', { type: 'text', className: 'bc-input', 'data-sched-name': '', maxLength: 120, placeholder: t('sched.save.placeholder'), 'aria-label': t('sched.save.name'), autocomplete: 'off' });
    const prop = el('input', { type: 'text', className: 'bc-input', 'data-sched-prop': '', maxLength: 100, placeholder: t('sched.prop.placeholder'), 'aria-label': t('sched.prop.label'), autocomplete: 'off' });
    for (const i of [name, prop]) i.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    prop.addEventListener('keydown', (e) => { if (e.key === 'Enter') addProp(); });
    // Group by and Totals sit above the table; the rest goes under Download CSV, so the schedule itself stays at the top of the panel
    const top = el('div', { className: 'bc-sched-layout', 'data-sched-top': '' }, el('div', { className: 'bc-sched-row' }, sel('group', t('sched.group')), sel('totals', t('sched.totals'))),
      // 0.13 MW.83: a heading line, with fields of the project information put in by a pick ({@client.name} in the text)
      el('div', { className: 'bc-sched-row' }, el('label', { className: 'bc-sched-ctl' }, el('span', {}, t('pi.sched.heading')), el('input', { type: 'text', className: 'bc-input', 'data-sched-heading': '', maxLength: 120, placeholder: t('pi.sched.heading.ph'), 'aria-label': t('pi.sched.heading'), autocomplete: 'off' })), sel('headfield', t('pi.sched.addfield'))));
    // MW.203: columns worked out by a formula, under the property columns
    const fxName = el('input', { type: 'text', className: 'bc-input', 'data-sched-fx-name': '', maxLength: 80, placeholder: t('sched.fx.name.ph'), 'aria-label': t('sched.fx.name'), autocomplete: 'off' });
    const fxExpr = el('input', { type: 'text', className: 'bc-input', 'data-sched-fx-expr': '', maxLength: 500, placeholder: t('sched.fx.expr.ph'), 'aria-label': t('sched.fx.expr'), autocomplete: 'off', spellcheck: false });
    for (const i of [fxName, fxExpr]) { i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') addFormula(); }); i.addEventListener('input', () => checkTyped()); }
    const fx = el('div', { className: 'bc-sched-layout', 'data-sched-fx': '' }, el('strong', {}, t('sched.fx.title')),
      el('div', { 'data-sched-fx-list': '' }),
      el('div', { className: 'bc-sched-row' }, fxName, fxExpr, btn('fx-add', 'calculator', t('sched.fx.add'), () => addFormula())),
      el('p', { className: 'bc-muted bc-fx-err', 'data-sched-fx-error': '', role: 'status', hidden: true }),
      el('p', { className: 'bc-muted', 'data-sched-fx-names': '' }));
    const root = el('div', { className: 'bc-sched-layout', 'data-sched-layout': '' },
      el('div', { className: 'bc-sched-row' }, prop, btn('prop-add', 'plus-lg', t('sched.prop.add'), () => addProp())),
      fx,
      el('div', { className: 'bc-sched-row' }, name, btn('save', 'bookmark-plus', t('sched.save'), () => save()), btn('remove', 'x-lg', t('sched.remove'), () => remove())),
      el('div', { className: 'bc-sched-row' }, btn('xlsx', 'file-earmark-spreadsheet', t('sched.xlsx'), () => exportXlsx()), btn('sheets', 'clipboard', t('sched.sheets'), () => copySheets()),
        el('a', { className: 'btn-line btn-sm-cc', href: 'https://sheets.new', target: '_blank', rel: 'noopener noreferrer', 'data-sched-sheets-new': '' }, t('sched.sheets.new'))),   // i18n-ignore: link attributes
      el('p', { className: 'bc-muted', 'data-sched-sheets-note': '' }, t('sched.sheets.note')),
      el('div', { className: 'bc-sched-row' }, btn('finishes', 'bricks', t('fin.open'), () => openFinishes()), btn('curtains', 'layout-sidebar', t('cur.open'), () => openCurtains()), btn('cutplan', 'scissors', t('fin.wp.csv'), () => exportCutPlan()), btn('spec', 'card-text', t('spec.open'), () => openSpec())));
    // MW.1259: rows kept or dropped by a list of values
    top.append(el('details', { className: 'bc-sched-filter', 'data-sched-filter': '' }, el('summary', { 'data-sched-filter-head': '' }, t('sched.filter')), el('div', { className: 'bc-sched-layout', 'data-sched-filter-list': '' }),
      el('div', { className: 'bc-sched-row' }, btn('filter-add', 'funnel', t('sched.filter.add'), () => addFilter()))));
    top.querySelector('[data-sched-group]').addEventListener('change', (e) => setPanel('groupBy', e.target.value));
    top.querySelector('[data-sched-totals]').addEventListener('change', (e) => setPanel('totals', e.target.value));
    const head = top.querySelector('[data-sched-heading]'), pickf = top.querySelector('[data-sched-headfield]');
    head.addEventListener('change', () => setPanel('title', head.value.trim()));
    pickf.addEventListener('change', () => { if (!pickf.value) return; head.value = (head.value + ' {@' + pickf.value + '}').trim(); pickf.value = ''; setPanel('title', head.value); });
    box.before(top);
    (A.root.querySelector('[data-msched-csv]') || box).after(root);
    P.controls = root; P.top = top;
    return root;
  }
  const kindNow = () => A.S.sched;
  function setPanel(field, value) {
    const k = kindNow(), own = { ...(P.panel.get(k) || {}) };
    if (value === '') delete own[field]; else own[field] = field === 'groupBy' && value === 'none' ? null : value;
    if (Object.keys(own).length) P.panel.set(k, own); else P.panel.delete(k);
    rerender();
  }
  const rerender = () => { const sel = A.root.querySelector('[data-msched-kind]'); if (sel) sel.dispatchEvent(new Event('change')); };
  function addProp() {
    const input = P.controls?.querySelector('[data-sched-prop]'), v = input?.value.trim();
    if (!v) return;
    const k = kindNow(), list = (P.props.get(k) || []).slice();
    if (!list.some((p) => p.name.toLowerCase() === v.toLowerCase())) list.push({ name: v });
    P.props.set(k, list); input.value = '';
    rerender();
  }
  // ---- filters (MW.1259): each rule keeps or drops the rows whose cell is one of its values; a rule with no value yet does nothing
  const filtersOf = (L) => { const own = P.panel.get(L.kind)?.filters; return (own || L.setup?.layout?.filters || []).map((f) => ({ column: f.column, op: f.op, values: f.values.slice() })); };
  const columnsOf = (L) => L.table.cols.filter((c) => !c.id.startsWith(CLS_PREFIX));
  const shownText = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.value);   // as table.js compares
  function addFilter() {
    const L = P.last;
    if (!L) return;
    const list = filtersOf(L), cols = columnsOf(L);
    if (!cols.length || list.length >= LIMITS.filters) return;
    list.push({ column: (cols.find((c) => c.role === 'type') || cols[0]).id, op: 'oneOf', values: [] });
    setPanel('filters', list);
  }
  function fillFilters(L) {
    const box = P.top.querySelector('[data-sched-filter]'), out = box.querySelector('[data-sched-filter-list]'), list = filtersOf(L), cols = columnsOf(L);
    const at = document.activeElement?.closest?.('[data-sched-filter-list]') ? document.activeElement.dataset.k : null;
    const scrolls = [...out.querySelectorAll('[data-sched-filter-values]')].map((n) => n.scrollTop);
    const on = list.filter((f) => f.values.length && cols.some((c) => c.id === f.column)).length;
    box.querySelector('[data-sched-filter-head]').textContent = on ? t('sched.filter.on', { n: on }) : t('sched.filter');
    if (box.dataset.for !== L.kind) { box.open = on > 0; box.dataset.for = L.kind; }
    const change = (i, patch) => { const next = filtersOf(L); Object.assign(next[i], patch); setPanel('filters', next); };
    out.replaceChildren(...list.map((f, i) => {
      const j = L.table.cols.findIndex((c) => c.id === f.column);
      const col = el('select', { className: 'bc-mb-select field-cc', 'data-sched-filter-col': String(i), 'data-k': 'col' + i, 'aria-label': t('sched.filter.column') }, cols.map((c) => el('option', { value: c.id }, L.table.head[L.table.cols.indexOf(c)])));
      if (j < 0) col.append(el('option', { value: f.column }, t('sched.filter.gone')));
      col.value = f.column; col.addEventListener('change', () => change(i, { column: col.value, values: [] }));
      const op = el('select', { className: 'bc-mb-select field-cc', 'data-sched-filter-op': String(i), 'data-k': 'op' + i, 'aria-label': t('sched.filter.rule') }, el('option', { value: 'oneOf' }, t('sched.filter.oneof')), el('option', { value: 'notOneOf' }, t('sched.filter.notoneof')));
      op.value = f.op; op.addEventListener('change', () => change(i, { op: op.value }));
      const gone = el('button', { type: 'button', className: 'bc-fx-x btn-icon-cc', title: t('sched.filter.remove'), 'aria-label': t('sched.filter.remove'), 'data-sched-filter-remove': String(i) }, '×');
      gone.addEventListener('click', () => { const next = filtersOf(L); next.splice(i, 1); setPanel('filters', next); });
      // the values present in the column, and any listed that no row has now
      const present = j < 0 ? [] : [...new Set(L.table.rows.map((r) => shownText(r[j])))];
      const all = [...new Set([...present, ...f.values])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const values = el('div', { className: 'bc-sched-values', role: 'group', 'aria-label': t('sched.filter.values'), 'data-sched-filter-values': String(i) }, all.map((v, n) => {
        const tick = el('input', { type: 'checkbox', checked: f.values.includes(v), 'data-sched-filter-value': v, 'data-k': 'v' + i + '-' + n });
        tick.addEventListener('change', () => { const now = filtersOf(L)[i].values; change(i, { values: tick.checked ? [...now, v] : now.filter((x) => x !== v) }); });
        return el('label', {}, tick, el('span', {}, v || t('sched.novalue')));
      }));
      const typed = el('input', { type: 'text', className: 'bc-input', 'data-sched-filter-type': String(i), 'data-k': 'type' + i, maxLength: LIMITS.value, placeholder: t('sched.filter.type'), 'aria-label': t('sched.filter.type'), autocomplete: 'off' });
      const add = () => { const v = shownText(typed.value), now = filtersOf(L)[i].values; if (!v) return; typed.value = ''; if (!now.includes(v)) change(i, { values: [...now, v] }); };
      typed.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') add(); });
      const addBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sched-filter-addvalue': String(i) }, t('sched.filter.addvalue'));
      addBtn.addEventListener('click', add);
      return el('div', { className: 'bc-sched-rule', 'data-sched-filter-rule': String(i) }, el('div', { className: 'bc-sched-row' }, col, op, gone), values, el('div', { className: 'bc-sched-row' }, typed, addBtn));
    }));
    out.querySelectorAll('[data-sched-filter-values]').forEach((n, i) => { n.scrollTop = scrolls[i] || 0; });
    if (at) out.querySelector('[data-k="' + at + '"]')?.focus({ preventScroll: true });
  }
  // ---- formula columns (MW.203)
  const formulasOf = (L) => [...(L.setup?.formulas || []), ...(P.formulas.get(L.kind) || [])];
  const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const typedFormula = () => ({ label: P.controls.querySelector('[data-sched-fx-name]').value.trim(), expr: P.controls.querySelector('[data-sched-fx-expr]').value.trim() });
  /** The columns a formula of this name may use: those before its own column when it is already there. */
  function tableFor(label) {
    const T = P.last.table, at = T.cols.findIndex((c) => c.formula && sameName(c.formula, label));
    return at < 0 ? T : { ...T, head: T.head.slice(0, at), cols: T.cols.slice(0, at) };
  }
  function problemWith(f) {
    const had = formulasOf(P.last).find((x) => sameName(x.label, f.label));
    if (!had && formulasOf(P.last).length >= MAX_FORMULAS) return formulaWords({ code: 'many' }, A.t);
    const unit = had?.unit || literalUnit(A.units());
    const bad = checkFormula(tableFor(f.label), { ...f, label: f.label || '?', unit }).error;
    return bad ? formulaWords(bad, A.t) : null;
  }
  function checkTyped() {
    const out = P.controls?.querySelector('[data-sched-fx-error]');
    if (!out || !P.last) return;
    const f = typedFormula(), why = f.expr ? problemWith(f) : null;
    out.hidden = !why;
    out.textContent = why || '';
  }
  function saveFormulas(setup, formulas, label) {
    const w = W();
    if (!w) return;
    P.pending = 'setup:' + setup.id;
    A.commit(saveSetupsOp(readSetups(w).map((s) => (s.id === setup.id ? { ...s, formulas } : s))), { label });
  }
  function addFormula() {
    const L = P.last, f = typedFormula();
    if (!L) return;
    if (!f.label) { status(t('sched.fx.noname'), true); P.controls.querySelector('[data-sched-fx-name]').focus(); return; }
    const why = problemWith(f);
    if (why) { checkTyped(); status(t('sched.fx.errline', { name: f.label, why }), true); return; }
    const saved = (L.setup?.formulas || []).find((x) => sameName(x.label, f.label)), panel = (P.formulas.get(L.kind) || []).slice(), had = saved || panel.find((x) => sameName(x.label, f.label));
    const next = { ...(had || {}), label: f.label, expr: f.expr, unit: had?.unit || literalUnit(A.units()) };
    if (!next.id) next.id = setupId(f.label, new Set(formulasOf(L).map((x) => x.id)));
    for (const n of ['[data-sched-fx-name]', '[data-sched-fx-expr]']) P.controls.querySelector(n).value = '';
    checkTyped();
    if (saved) { saveFormulas(L.setup, L.setup.formulas.map((x) => (x === saved ? next : x)), t('sched.undo.save', { name: L.setup.name })); return; }
    const at = panel.findIndex((x) => sameName(x.label, f.label));
    if (at < 0) panel.push(next); else panel[at] = next;
    P.formulas.set(L.kind, panel);
    rerender();
  }
  function removeFormula(label) {
    const L = P.last;
    if ((L.setup?.formulas || []).some((x) => x.label === label)) { saveFormulas(L.setup, L.setup.formulas.filter((x) => x.label !== label), t('sched.undo.save', { name: L.setup.name })); return; }
    P.formulas.set(L.kind, (P.formulas.get(L.kind) || []).filter((x) => x.label !== label));
    rerender();
  }
  function fillFormulas(L) {
    const C = P.controls, list = C.querySelector('[data-sched-fx-list]');
    list.replaceChildren(...formulasOf(L).map((f) => {
      const use = el('button', { type: 'button', className: 'bc-fx-use btn-link-cc', title: t('sched.fx.change'), 'data-sched-fx-use': f.label }, f.label + ' = ' + f.expr);
      use.addEventListener('click', () => { C.querySelector('[data-sched-fx-name]').value = f.label; C.querySelector('[data-sched-fx-expr]').value = f.expr; checkTyped(); });
      const gone = el('button', { type: 'button', className: 'bc-fx-x btn-icon-cc', title: t('sched.fx.remove', { name: f.label }), 'aria-label': t('sched.fx.remove', { name: f.label }), 'data-sched-fx-remove': f.label }, '×');
      gone.addEventListener('click', () => removeFormula(f.label));
      return el('div', { className: 'bc-fx-item' }, use, gone);
    }));
    const unit = literalUnit(A.units());
    C.querySelector('[data-sched-fx-names]').textContent = t('sched.fx.names', { names: namesOf(L.table).map((n) => (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) ? n : '[' + n + ']')).join(', '), unit });
    checkTyped();
  }
  function fillControls(L, sc) {
    const C = P.controls;
    if (!C) return;
    for (const n of [P.top, ...C.querySelectorAll('[data-sched-prop], [data-sched-prop-add], [data-sched-fx], [data-sched-name], [data-sched-save], [data-sched-xlsx], [data-sched-sheets]')]) n.hidden = !L;   // a list that is not rows of elements (the legend): nothing to lay out or export here; Room finishes and Specification stay
    if (!L) { C.querySelector('[data-sched-remove]').hidden = true; return; }
    const g = P.top.querySelector('[data-sched-group]'), tt = P.top.querySelector('[data-sched-totals]'), own = P.panel.get(L.kind) || {};
    const opt = (v, text) => el('option', { value: v }, text);
    g.replaceChildren(opt('', t('sched.asset')), opt('none', t('sched.group.none')), ...L.table.cols.filter((c) => !c.id.startsWith(CLS_PREFIX)).map((c) => opt(c.id, L.table.head[L.table.cols.indexOf(c)])), ...(sc?.table?.cls?.systems || []).map((s) => opt(CLS_PREFIX + s.id, t('sched.group.cls', { system: s.name }))));   // MW.1147: one line a classification system, after the columns
    g.value = !('groupBy' in own) ? '' : own.groupBy === null ? 'none' : own.groupBy;
    tt.replaceChildren(opt('', t('sched.asset')), opt('none', t('sched.totals.none')), opt('grand', t('sched.totals.grand')), opt('groups', t('sched.totals.groups')));
    tt.value = own.totals || '';
    {   // 0.13 MW.83: the heading line and the project's fields to put in it
      const hd = P.top.querySelector('[data-sched-heading]'), pf = P.top.querySelector('[data-sched-headfield]');
      hd.value = own.title || '';
      let groups = [];
      try { groups = readProjectInfo(W()).groups; } catch (e) { groups = []; }
      pf.replaceChildren(opt('', t('pi.sched.pick')), ...groups.flatMap((gr) => gr.fields.map((f) => opt(f.key, gr.name + ' › ' + f.name))), opt('codes', t('pi.codes')));
    }
    const name = C.querySelector('[data-sched-name]');
    if (document.activeElement !== name && name.dataset.for !== L.kind) { name.value = sc.setup ? sc.setup.name : ''; name.dataset.for = L.kind; }
    C.querySelector('[data-sched-remove]').hidden = !sc.setup;
    fillFilters(L);
    fillFormulas(L);
  }
  function save() {
    const L = P.last, input = P.controls?.querySelector('[data-sched-name]'), w = W();
    if (!L || !w) return;
    const name = (input.value || '').trim();
    if (!name) { status(t('sched.save.noname'), true); input.focus(); return; }
    const setups = readSetups(w), same = setups.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const cur = A.S.data && P.all ? P.all[L.kind] : null;
    const src = cur?.setup ? cur.setup.source : L.kind;
    const props = [...(cur?.setup?.props || []), ...(P.props.get(L.kind) || [])];
    const layout = { ...(cur?.setup?.layout || {}), ...(P.panel.get(L.kind) || {}) };
    const added = (P.props.get(L.kind) || []).map((p) => p.name);
    if (layout.columns && added.length) layout.columns = [...layout.columns, ...L.table.cols.filter((c) => c.prop && added.includes(c.prop) && !layout.columns.includes(c.id)).map((c) => c.id)];
    const formulas = cleanFormulas(formulasOf(L)).formulas;
    const id = same ? same.id : setupId(name, new Set(setups.map((s) => s.id)));
    const setup = { id, name, source: src, layout, props, ...(formulas.length ? { formulas } : {}) };
    P.pending = 'setup:' + id;
    for (const m of [P.panel, P.props, P.formulas]) { m.delete(L.kind); m.delete(P.pending); }
    A.commit(saveSetupsOp(same ? setups.map((s) => (s.id === id ? setup : s)) : [...setups, setup]), { label: t('sched.undo.save', { name }) });
    status(t(same ? 'sched.saved.again' : 'sched.saved', { name }));
  }
  function remove() {
    const cur = P.all?.[kindNow()], w = W();
    if (!cur?.setup || !w) return;
    P.pending = cur.setup.source;
    A.commit(saveSetupsOp(readSetups(w).filter((s) => s.id !== cur.setup.id)), { label: t('sched.undo.remove', { name: cur.setup.name }) });
    status(t('sched.removed', { name: cur.setup.name }));
  }
  const fileBase = () => String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '') + ' ' + String(P.last.laid.title || '').toLowerCase().replace(/[\\/:*?"<>|]+/g, ' ').trim();
  async function exportXlsx() {
    if (!P.last) return;
    const bytes = await writeXlsx([sheetOf(P.last.laid, A.units()), elementsOf(P.last.laid, W(), A.t)], { title: P.last.laid.title, creator: 'BimCraft' });   // i18n-ignore: the program's name in the file
    A.host.download(fileBase() + '.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    status(t('sched.xlsx.done', { file: fileBase() + '.xlsx' }));
  }
  async function copySheets() {
    if (!P.last) return;
    const text = toTsv(P.last.laid);
    P.lastTsv = text;
    try { await navigator.clipboard.writeText(text); status(t('sched.sheets.copied', { n: P.last.laid.lines.length })); }
    catch (e) { A.host.download(fileBase() + '.tsv', text, 'text/tab-separated-values'); status(t('sched.sheets.file', { file: fileBase() + '.tsv' })); }
  }
  /** 0.13 MW.53: the wallpaper cutting plan, one line a piece: finish, roll, piece, room, wall, length, start mark on the roll. */
  function exportCutPlan() {
    const plan = P.all?.wallpaper?.cutplan;
    if (!plan || !plan.rows.length) { status(t('fin.wp.csv.none')); return; }
    const text = '\ufeff' + [plan.head, ...plan.rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
    P.lastCutPlan = text;
    const name = String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '') + ' ' + t('fin.wp.csv.file') + '.csv';
    A.host.download(name, text, 'text/csv;charset=utf-8');
    status(t('fin.wp.csv.done', { file: name }));
  }
  function openCurtains() { openCurtainsDialog({ A, t: A.t, status, writer: W }); }
  function openFinishes() {
    openFinishesDialog({ A, t: A.t, status, writer: W, selectedGuids: () => { const w = W(), k = A.kb(); return A.selectedKeys().map((key) => { try { return w.guidOf(key - k); } catch (e) { return null; } }).filter(Boolean); } });
  }
  // ---- the specification (spec-model.js): a section per type in use, facts from the model, the person's own text
  function sections() {
    const w = W(), snap = A.S.data;
    if (!w || !snap) return null;
    const U = A.units(), fin = finishes();
    let mats = []; try { mats = readMaterials(w); } catch (e) { mats = []; }
    const byId = new Map(mats.map((m) => [m.id, m.name]));
    return specSections(w, snap, { t: A.t, units: U, fmtLen: (mm) => fmtFine(mm, U), fmtArea: (a) => fmtArea(a, U), finishes: fin.doc || null, finishRows: fin.data?.result || null,
      sideOf: grossSideReader(w), measure: measureCtx(snap, readMethodSetting(w).method, A.t), matName: (l) => byId.get(l?.materialId) || null });
  }
  const openSpec = () => openSpecDialog({ A, t: A.t, status, sections });
  // ---- Documents from the model: {{schedule <key or set-up name>}} and {{specification}} (doc-fields.js)
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  registerDocField('schedule', (arg) => {
    if (!A.ed() || !A.S.data) return null;
    const all = A.schedules(), want = norm(arg);
    const key = Object.keys(all).find((k) => norm(k) === want || norm(k.replace(/^setup:/, '')) === want || norm(all[k]?.setup?.name || '') === want || norm(all[k]?.title || '') === want);
    const sc = key ? all[key] : null;
    if (!sc || !sc.table) return null;
    const L = layOut(sc.table, sc.setup?.layout || {}, ctx()), laid = L.laid, n = laid.head.length, k = A.kb();
    const lines = laid.lines.map((l) => ({ cells: l.kind === 'group' ? [l.label].concat(Array(n - 1).fill('')) : l.cells.concat(Array(Math.max(0, n - l.cells.length)).fill('')), ids: (l.ids || []).map((id) => k + id), cellIds: l.cellIds ? l.cellIds.map((c) => (c ? c.map((id) => k + id) : null)) : null }));
    noteFigures(laid.head, lines);
    return '\n\n**' + mdEscape(laid.title) + '**' + mdTable(laid.head, lines.map((l) => l.cells)) + (laid.note ? mdEscape(laid.note) + '\n\n' : '');
  });
  registerDocField('specification', () => { const list = sections(); return list ? '\n\n' + specMarkdown(list, { t: A.t }).replace(/^# .*\n/, '') + '\n\n' : null; });

  /** The Schedules list follows the file: the finish schedules, one entry per saved set-up, none for a set-up that is gone. */
  function syncOptions() {
    const sel = A.root.querySelector('[data-msched-kind]');
    if (!sel || !P.all) return;
    const cut = A.root.querySelector('[data-sched-cutplan]'); if (cut) cut.hidden = !P.all.wallpaper;
    for (const k of FINISH_KEYS) if (!P.all[k]) sel.querySelector('option[data-finishes][value="' + k + '"]')?.remove();   // 0.13 MW.54: a schedule with no lines leaves the list
    for (const k of [...FINISH_KEYS, ...WALLFACE_KEYS]) if (P.all[k] && !sel.querySelector('option[value="' + k + '"]')) sel.append(el('option', { value: k, 'data-finishes': '' }, P.all[k].title));
    const want = Object.keys(P.all).filter((k) => k.startsWith('setup:'));
    for (const o of [...sel.querySelectorAll('option[data-sched-setup]')]) if (!want.includes(o.value)) o.remove();
    for (const k of want) { let o = sel.querySelector('option[value="' + CSS.escape(k) + '"]'); if (!o) { o = el('option', { value: k, 'data-sched-setup': '' }); sel.append(o); } o.textContent = P.all[k].setup.name; }
    let go = null;
    if (P.pending && sel.querySelector('option[value="' + CSS.escape(P.pending) + '"]')) { go = P.pending; P.pending = null; }
    else if (!sel.querySelector('option[value="' + CSS.escape(A.S.sched) + '"]')) go = 'doors';
    if (go && A.S.sched !== go) { sel.value = go; sel.dispatchEvent(new Event('change')); } else if (sel.value !== A.S.sched) sel.value = A.S.sched;
  }

  A = modelUi.extend({
    schedules() { try { return finishes(); } catch (e) { return {}; } },
    scheduleKeys(kind, i) { const sc = finishes()[kind]; return sc ? keysOf(sc.ids[i]) : []; },
    /** Runs last over every schedule: each gets its table, the saved set-ups join the list, the office standard lays out the plain ones. */
    scheduleColumns(all) {
      const snap = A.S.data, w = W();
      if (!snap || !w) return;
      try {
        for (const k of ['doors', 'windows', 'walls', 'rooms']) if (all[k] && !all[k].title) all[k].title = A.t('model.sch.' + k);   // the plan names these by their key
        withTables(all, snap);
        const c = ctx();
        withSetups(all, readSetups(w), c);
        underStandard(all, c);
      } catch (e) { console.error(e); }
      P.all = all;
    },
    scheduleRendered(kind, sc, box) {
      controls(box);
      syncOptions();
      const L = laidOf(kind, sc);
      P.last = L;
      fillControls(L, sc);
      if (L) draw(box, L, sc);
    },
    scheduleCsv(kind) { return P.last && P.last.kind === kind && P.last.active ? toCsv(P.last.laid, tableCsv) : null; },
    refresh() { const box = A.root.querySelector('[data-msched]'); if (box) controls(box); syncOptions(); },
  });
  return { sections, openSpec, state: () => ({ panel: Object.fromEntries(P.panel), props: Object.fromEntries(P.props), formulas: Object.fromEntries(P.formulas), setups: W() ? readSetups(W()) : [], standard: officeStandard(), tsv: P.lastTsv || null, cutplan: P.lastCutPlan || null }), laid: () => P.last?.laid || null, openFinishes };
}

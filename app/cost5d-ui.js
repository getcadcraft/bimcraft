/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cost5d-ui.js — the 5D pane (0.8 EG.17, session `energy_PART_2`): the price table (paste a CSV or JSON, or TakeoffCraft's rates; edit the keywords that map
 * a price to the model's materials and classes), Check costs the 4D schedule's tasks (cost5d.js), and the result is cost by stage, work package and task,
 * the cash-flow curve drawn as inline SVG (no chart library) and planned vs built on a date. Nothing is priced until the person loads prices.
 * MW.258: lines priced by time (added, edited and deleted here; saved in the model at once, one undo step each), a month table under the curve, and an
 * IFC copy of the model that can carry the cost plan and the schedule (cost5d-ifc.js).
 *
 *   mountCost5d(pane, app) → { check() }
 *     app = { w() → ModelWriter (read), apply(label, op) → Promise (one undo step), index() → property index, tasks() → the 4D tasks (ifc-4d.js parseTasks),
 *             day?() → the 4D slider's day, save?(name, text or bytes), ed?() → the IFC editor (for Export IFC) }
 * bimcraft.js mounts it as a tab beside the 4D schedule (the mount line is in docs/0.8-sessions/energy_PART_2.md). Test: bin/test-bimcraft.mjs --carbon.
 */
import { t } from './i18n.js';
import { priceFromCostBook, IMPORT_LABEL } from './data-packs.js';
import { matchTasks, dayText, parseDay, groupsOf } from './ifc-4d.js';
import { readElements } from './carbon-calc.js';
import { ids } from './ifc-util.js';
import { cleanCurrency, DEFAULT_CURRENCY, calcCost5d, setCostSettings, valueAt, costCsv, priceCsv, priceJson, readPriceCsv, readPriceJson, fromTakeoff, PROFILES, TIME_UNITS, cleanTimeLine, cleanPriceRow, estimate, estimateRows, estimateCsv, estimateByCode, priceCodes, codeParents, VERSION_LIMIT, makeVersion, monthsVsVersion, referenceCurve, compareVersions, compareCsv } from './cost5d.js';
import { parseDelimited, guessColumns, headingKey, buildRows, rememberMapping, recallMapping, ROLES } from './price-list.js';
import { readXlsx, writeXlsx } from './assets-bim-xlsx.js';
import { costPlan, exportPlanBytes } from './cost5d-ifc.js';
import { readProjectClassification, effectiveCodes } from './classify-model.js';   // MW.1028: the estimate summed by classification code
import { systemById } from './classify/classify.js';
import { tidyForExport } from './ifc-export-tidy.js';
import { fileSchemaName, choicesFor, convertForSave, LABEL_KEY } from './ifc-schema-pick.js';

// i18n-ignore-start: English defaults; the same keys live in lang/en.json (words-11)
export const STRINGS = {
  'cost5d.title': '5D costs', 'cost5d.intro': 'Prices each element from your price table and puts the cost on the 4D tasks. The prices are yours: nothing is priced until you load them.',
  'cost5d.prices': 'Price table', 'cost5d.none': 'No prices yet. Paste a CSV (id, match, classes, unit, density, mat, lab, waste, source, note) or JSON, or TakeoffCraft rates.',
  'cost5d.import': 'Paste prices, then Import', 'cost5d.import.go': 'Import', 'cost5d.import.book': 'Import a cost book (CSV export)', 'cost5d.import.label': IMPORT_LABEL, 'cost5d.import.takeoff': 'Import as TakeoffCraft rates', 'cost5d.imported': 'Imported {n} price rows.', 'cost5d.err.import': 'Not imported: {why}.',
  'cost5d.save': 'Save prices in the file', 'cost5d.saved': 'Saved in the file.', 'cost5d.csv.out': 'Export prices (CSV)', 'cost5d.json.out': 'Export prices (JSON)',
  'cost5d.profile': 'Spread a task\'s cost over its days', 'cost5d.p.even': 'Evenly', 'cost5d.p.front': 'Front-loaded', 'cost5d.p.back': 'Back-loaded', 'cost5d.p.bell': 'Bell',
  'cost5d.per': 'Curve by', 'cost5d.per.day': 'Day', 'cost5d.per.week': 'Week', 'cost5d.per.month': 'Month', 'cost5d.date': 'Planned vs built on (YYYY-MM-DD)',
  'cost5d.check': 'Cost the schedule', 'cost5d.total': 'Total', 'cost5d.byrecipe': 'priced by recipe', 'cost5d.scheduled': 'In tasks', 'cost5d.unscheduled': 'Priced but in no task', 'cost5d.unpriced': '{n} parts have no price.',
  'cost5d.groups': 'By stage and package', 'cost5d.tasks': 'By task', 'cost5d.curve': 'Cash flow (cumulative)', 'cost5d.planned': 'Planned to date', 'cost5d.built': 'Built (finished tasks)', 'cost5d.running': 'In progress', 'cost5d.remaining': 'Not started',
  'cost5d.currency': 'Currency of these prices (three letters, optional)', 'cost5d.cur.set': 'Every price and cost here is in {cur}.', 'cost5d.cur.default': 'This price table has no currency: costs are shown as {cur}, the shell default. Type one above to say what they are.', 'cost5d.err.currency': 'A currency is three letters, for example USD or EUR.',
  'cost5d.csv.result': 'Export costs (CSV)', 'cost5d.err.noprices': 'Load prices first.', 'cost5d.err.notasks': 'Load tasks in the 4D schedule first.',
  'cost5d.time': 'Costs that run with time', 'cost5d.time.intro': 'A rate per day, working day, week or month, times how long its tasks run in the schedule loaded now. Time lines are saved in the model as you add, change or delete them (one undo step each).', 'cost5d.time.workdays': 'Working days are Monday to Friday; holidays are not read. A month rate counts calendar months.',
  'cost5d.time.name': 'Name', 'cost5d.time.rate': 'Rate', 'cost5d.time.per': 'Per', 'cost5d.time.per.day': 'Day', 'cost5d.time.per.workday': 'Working day', 'cost5d.time.per.week': 'Week', 'cost5d.time.per.month': 'Month',
  'cost5d.time.over': 'Runs over', 'cost5d.time.over.all': 'The whole schedule (first start to last finish)', 'cost5d.time.over.tasks': 'Chosen tasks', 'cost5d.time.over.stage': 'A stage', 'cost5d.time.over.package': 'A work package', 'cost5d.time.pick': 'Tasks (from the earliest start to the latest finish)', 'cost5d.time.which': 'Which one',
  'cost5d.time.add': 'Add time line', 'cost5d.time.update': 'Save time line', 'cost5d.time.cancel': 'Cancel', 'cost5d.time.edit': 'Edit', 'cost5d.time.delete': 'Delete', 'cost5d.time.all': 'Whole schedule', 'cost5d.time.stage': 'Stage {name}', 'cost5d.time.package': 'Package {name}',
  'cost5d.time.length': 'Duration', 'cost5d.time.cost': 'Cost', 'cost5d.time.total': 'Time lines', 'cost5d.time.notasks': 'None of its tasks is in the schedule: not priced.', 'cost5d.time.missing': 'Not in the schedule: {names}.', 'cost5d.time.noduration': 'No working day in its span.',
  'cost5d.months': 'By month', 'cost5d.month': 'Month', 'cost5d.month.cost': 'Cost', 'cost5d.month.cum': 'Running total', 'cost5d.month.model': 'Model lines', 'cost5d.month.time': 'Time lines', 'cost5d.month.undated': 'In no task (no date)',
  'cost5d.fixed': 'This model has no price table. {n} cost lines from its cost schedule are used as fixed amounts: their unit prices cannot be recovered. Importing prices replaces them.',
  'cost5d.ifc': 'IFC', 'cost5d.ifc.plan': 'Cost plan and schedule', 'cost5d.ifc.note': 'Writes a copy of the model; the open model is not changed. With the box ticked, the file also carries your price table, time lines and rates, so anyone you send it to can read them.', 'cost5d.ifc.export': 'Export IFC', 'cost5d.ifc.done': 'Exported {name}: {items} cost lines, {tasks} tasks.', 'cost5d.ifc.plain': 'Exported {name}.', 'cost5d.ifc.nothing': 'Nothing to write: load prices or add a time line, or load a schedule.',
  'cost5d.err.ifc2x3': 'The cost plan and schedule are written to IFC4 and IFC 4.3 only; this model is IFC2x3.', 'cost5d.err.duplicate': 'Two lines have the same id.', 'cost5d.err.time.name': 'Give the time line a name.', 'cost5d.err.time.rate': 'The rate must be a number above 0.', 'cost5d.err.time.per': 'Choose what the rate is per.', 'cost5d.err.time.bad-id': 'The line needs a name with letters or digits.', 'cost5d.err.time.pick': 'Choose at least one task, or another span.',
  // MW.561: saved versions of the cost plan, a baseline behind the curve, Compare
  'cost5d.ver.title': 'Versions', 'cost5d.ver.intro': 'Keep the cost plan as it is now under a name and the date. A version is a frozen result: it is not worked out again when the model changes. Versions are kept in the model file and are not written to the cost-plan IFC copy.',
  'cost5d.ver.name': 'Name of the version', 'cost5d.ver.save': 'Save version', 'cost5d.ver.saved': 'Version "{name}" saved in the file.', 'cost5d.ver.none': 'No versions yet.', 'cost5d.ver.base': 'Set as baseline', 'cost5d.ver.base.clear': 'Clear baseline', 'cost5d.ver.delete': 'Delete',
  'cost5d.ver.isbase': 'baseline', 'cost5d.ver.limit': 'Up to {n} versions are kept.', 'cost5d.ver.refused': 'The baseline "{name}" is in {from} and this plan is in {to}: nothing is compared or drawn.', 'cost5d.ver.refline': 'Baseline "{name}" (the light line)',
  'cost5d.err.version.name': 'Give the version a name.', 'cost5d.err.versions.limit': 'No more than {n} versions can be kept: delete one first.', 'cost5d.err.version.toobig': 'This result is too big to keep as a version.', 'cost5d.err.version': 'This version cannot be kept.',
  'cost5d.month.base': 'Baseline', 'cost5d.month.diff': 'Difference', 'cost5d.month.total': 'Total',
  'cost5d.cmp.title': 'Compare', 'cost5d.cmp.a': 'From', 'cost5d.cmp.b': 'To', 'cost5d.cmp.present': 'Present plan', 'cost5d.cmp.go': 'Compare', 'cost5d.cmp.csv': 'Export comparison (CSV)', 'cost5d.cmp.pick': 'Pick two different versions, or one and the present plan.',
  'cost5d.cmp.added': 'Lines added', 'cost5d.cmp.removed': 'Lines removed', 'cost5d.cmp.repriced': 'Repriced (unit price changed)', 'cost5d.cmp.qty': 'Quantity changed (the model changed)', 'cost5d.cmp.moved': 'Tasks whose dates moved', 'cost5d.cmp.tasks-added': 'Tasks added', 'cost5d.cmp.tasks-removed': 'Tasks removed',
  'cost5d.cmp.months': 'Totals per month', 'cost5d.cmp.same': 'Nothing changed.', 'cost5d.cmp.before': 'Before', 'cost5d.cmp.after': 'After', 'cost5d.cmp.diff': 'Difference',
  // MW.440: price lists from a spreadsheet, waste on a price, the estimate by chapter
  'cost5d.pl.open': 'Open price list (XLSX or CSV)', 'cost5d.pl.title': 'Price list: which column is what', 'cost5d.pl.sheet': 'Sheet', 'cost5d.pl.first': 'First data row', 'cost5d.pl.ok': 'OK', 'cost5d.pl.cancel': 'Cancel',
  'cost5d.pl.role.none': '(not used)', 'cost5d.pl.role.article': 'Article number', 'cost5d.pl.role.text': 'Text', 'cost5d.pl.role.unit': 'Unit', 'cost5d.pl.role.price': 'Unit price', 'cost5d.pl.role.chapter': 'Chapter', 'cost5d.pl.role.waste': 'Waste %', 'cost5d.pl.role.keywords': 'Keywords',
  'cost5d.pl.note': 'The first ten rows are shown. A row with no price is skipped. The waste column is a percent. The price is read as the material price per unit.', 'cost5d.pl.need': 'Choose a column for the unit price.', 'cost5d.pl.read': 'Read {n} prices from {name}: {skipped} rows without a price skipped, {invalid} rows with a unit or value that is not usable.', 'cost5d.pl.remembered': 'The columns are the ones you chose for this set of headings last time.',
  'cost5d.pl.err.zip': 'This file is not a workbook that can be read.', 'cost5d.pl.err.empty': 'The file has no rows.',
  'cost5d.waste': 'Waste %', 'cost5d.chapter': 'Chapter', 'cost5d.article': 'Article', 'cost5d.text': 'Text', 'cost5d.unit': 'Unit', 'cost5d.qty': 'Model quantity', 'cost5d.bought': 'Bought quantity', 'cost5d.cost': 'Cost', 'cost5d.share': 'Share',
  'cost5d.waste.note': 'Waste adds to the material price only: the bought quantity is the model quantity times (1 + waste). Labor is priced on the model quantity. Time lines have no waste.',
  'cost5d.lines': 'By price', 'cost5d.chapters': 'By chapter', 'cost5d.nochapter': 'No chapter', 'cost5d.subtotal': 'Subtotal', 'cost5d.est.csv': 'Export estimate (CSV)', 'cost5d.est.xlsx': 'Export estimate (XLSX)', 'cost5d.est.sheet': 'Estimate', 'cost5d.chapter.note': 'A chapter is a code and a title, for example 03.20 Masonry; a dot or a dash splits the levels (three at most).',
  // MW.1028: the estimate summed by classification code
  'cost5d.codes': 'By classification code', 'cost5d.nocode': 'No code', 'cost5d.codes.none': 'Codes come from Project classification: switch a classification system on there to see the estimate by code.', 'cost5d.codes.system': 'Classification system', 'cost5d.codes.sheet': 'By {system}',
  'cost5d.codes.note': 'An element takes its own code, else its type\'s code, else the project default. Elements with no code, and costs that run with time, are under No code.',
};
// i18n-ignore-end
const tr = (k, v) => { const s = t(k, v); return s === k ? String(STRINGS[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v?.[n] ?? '') : s; };
export const money = (x) => (Number.isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');

/** The cumulative curve as an SVG string: a step-free polyline of the points, a bar per period, a light baseline. Pure, so the test reads it. */
export function curveSvg(points, { w = 320, h = 140, pad = 24 } = {}, ref = null) {   // ref (MW.561): the baseline's running totals, one per point: a second, lighter line; the axes grow to hold both
  if (!points.length) return '';
  const refMax = ref?.length ? Math.max(...ref) : 0, max = Math.max(points[points.length - 1].cum, refMax) || 1, maxBar = Math.max(...points.map((p) => p.cost)) || 1, n = points.length;
  const x = (i) => pad + (n === 1 ? (w - 2 * pad) / 2 : i * (w - 2 * pad) / (n - 1)), y = (v) => h - pad - v / max * (h - 2 * pad);
  const bw = Math.max(1, (w - 2 * pad) / Math.max(n, 1) * 0.6);
  const bars = points.map((p, i) => `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(h - pad - p.cost / maxBar * (h - 2 * pad) * 0.45).toFixed(1)}" width="${bw.toFixed(1)}" height="${(p.cost / maxBar * (h - 2 * pad) * 0.45).toFixed(1)}" fill="currentColor" opacity="0.25"/>`).join('');
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.cum).toFixed(1)}`).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${tr('cost5d.curve')}" style="width:100%;height:auto;color:inherit"><line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="currentColor" opacity="0.4"/>${bars}${ref?.length ? `<polyline data-cost5d-baseline-line="1" points="${ref.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3" opacity="0.4"/>` : ''}<polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2"/><text x="${pad}" y="12" font-size="10" fill="currentColor">${money(max)}</text><text x="${pad}" y="${h - 8}" font-size="9" fill="currentColor">${points[0].label}</text><text x="${w - pad}" y="${h - 8}" font-size="9" text-anchor="end" fill="currentColor">${points[n - 1].label}</text></svg>`;
}

/** MW.1004: the price table as the pane shows it while it holds changes that are not saved yet; null when the saved table of the model is
 *  the one to use (the pane was not opened, nothing was changed, or the model's own table has changed since the pane read it). */
let livePane = null;
export function unsavedPrices(w) {
  try {
    const s = livePane?.S, file = costPlan(w);
    if (!s?.rows || s.project !== projectOf(w) || JSON.stringify(file.rows) !== s.loaded || JSON.stringify(s.rows) === s.loaded) return null;
    return { rows: s.rows.map((r) => cleanPriceRow(r).row).filter(Boolean), currency: cleanCurrency(s.currency) };
  } catch (e) { return null; }
}
const projectOf = (w) => { try { return w.guidOf(ids(w.api, w.mid, 'IFCPROJECT')[0]); } catch (e) { return ''; } };

export function mountCost5d(pane, app) {
  const d = pane.ownerDocument;
  const el = (tag, attrs = {}, ...kids) => {
    const n = d.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn); else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : String(v)); }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  const blank = () => ({ id: '', name: '', rate: '', per: 'week', over: 'all', tasks: [], which: '' });
  const S = { rows: null, profile: 'even', per: 'week', date: '', paste: '', last: null, said: '', form: blank(), withPlan: false, version: '', timeSaid: '', pl: null, vname: '', verSaid: '', cmpA: '', cmpB: 'present', cmp: null };
  const load = () => { const w = app.w(), s = costPlan(w); S.rows = s.rows; S.profile = s.profile; S.currency = s.currency; S.loaded = JSON.stringify(s.rows); S.project = projectOf(w); };
  livePane = { S };
  const plan = () => { try { return costPlan(app.w()); } catch { return { time: [], fixed: [] }; } };
  const button = (label, fn, attr) => el('button', { type: 'button', class: 'btn-line btn-sm-cc', ...attr, on: { click: async () => { try { await fn(); } catch (e) { S.said = String(e.key ? tr(e.key) : e.message); } draw(); } } }, label);
  const select = (key, options, label, prefix) => {
    const s = el('select', { class: 'form-select form-select-sm', 'data-cost5d-field': key }, ...options.map((o) => el('option', { value: o, ...(S[key] === o ? { selected: true } : {}) }, tr(prefix + o))));
    s.addEventListener('change', () => { S[key] = s.value; });
    return el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), s);
  };

  /** Prices the schedule as it is now: the price table, the time lines kept in the model and, with no price table, the file's own cost lines. */
  function price() {
    const p = plan(), tasks = app.tasks?.() || [], ix = app.index(), matched = matchTasks(ix, tasks), items = readElements(app.w());
    const fixed = S.rows.length ? [] : p.fixed;
    const r = calcCost5d(items, S.rows, matched, { keyBase: ix.keyBase || 0, profile: S.profile, per: S.per, time: p.time, fixed });
    return { r, p, matched, items, fixed, keyBase: ix.keyBase || 0 };
  }
  /** The classification systems in use and each one's code per element id, read from the model the lines were just priced from (MW.1028). */
  function readCodes() {
    S.codeSys = []; S.codes = {};
    try {
      const w = app.w(), systems = readProjectClassification(w).systems;
      for (const id of systems) { S.codes[id] = effectiveCodes(w, id); S.codeSys.push(id); }
    } catch { S.codeSys = []; S.codes = {}; }
  }
  function check() {
    const p = plan(), tasks = app.tasks?.() || [];
    if (!S.rows.length && !p.time.length && !p.fixed.length) { S.last = null; S.said = tr('cost5d.err.noprices'); return null; }
    if (!tasks.length) { S.last = null; S.said = tr('cost5d.err.notasks'); return null; }
    const { r, fixed } = price();
    const day = parseDay(S.date);
    readCodes();
    S.last = { ...r, at: day === null ? null : { date: S.date, ...valueAt([...r.tasks, ...r.timeLines.filter((l) => l.days.length)], day, { profile: S.profile }) } };
    const said = [];
    if (fixed.length) said.push(tr('cost5d.fixed', { n: fixed.length }));
    if (r.unpriced.length && S.rows.length) said.push(tr('cost5d.unpriced', { n: r.unpriced.length }));
    S.said = said.join('\n');
    return S.last;
  }

  // ---- lines priced by time (MW.258) ----
  const field = (label, control) => el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), control);
  const choose = (attr, value, options, onChange, extra = {}) => {
    const s = el('select', { class: 'form-select form-select-sm', ...attr, ...extra }, ...options.map(([v, text]) => el('option', { value: v, ...(extra.multiple ? (value.includes(v) ? { selected: true } : {}) : value === v ? { selected: true } : {}) }, text)));
    s.addEventListener('change', () => onChange(extra.multiple ? [...s.options].filter((o) => o.selected).map((o) => o.value) : s.value));
    return s;
  };
  const overText = (l) => (l.tasks?.length ? l.tasks.join(', ') : l.package ? tr('cost5d.time.package', { name: l.package }) : l.stage ? tr('cost5d.time.stage', { name: l.stage }) : tr('cost5d.time.all'));
  async function saveTime(list) {
    await app.apply(tr('cost5d.time.total'), setCostSettings({ time: list }));
    if (S.last) check();
  }
  async function submitTime() {
    const f = S.form, list = plan().time;
    if (f.over === 'tasks' && !f.tasks.length) { S.timeSaid = tr('cost5d.err.time.pick'); return; }
    const groups = groupsOf(app.tasks?.() || []), g = groups.find((x) => x.key === f.which);
    const scope = f.over === 'tasks' ? { tasks: f.tasks } : f.over === 'stage' ? { stage: g?.name || '' } : f.over === 'package' ? { package: g?.name || '', stage: g?.stage || '' } : {};
    if ((f.over === 'stage' || f.over === 'package') && !g) { S.timeSaid = tr('cost5d.err.time.pick'); return; }
    const c = cleanTimeLine({ id: f.id, name: f.name, rate: f.rate, per: f.per, ...scope });
    if (!c.row) { S.timeSaid = tr('cost5d.err.time.' + c.errors[0]); return; }
    let id = c.row.id, n = 2;
    while (!f.id && list.some((x) => x.id === id)) id = c.row.id + '-' + n++;
    const row = { ...c.row, id };
    await saveTime(f.id ? list.map((x) => (x.id === f.id ? row : x)) : [...list, row]);
    S.form = blank(); S.timeSaid = '';
  }
  function editTime(l) {
    const groups = groupsOf(app.tasks?.() || []);
    const over = l.tasks?.length ? 'tasks' : l.package ? 'package' : l.stage ? 'stage' : 'all';
    const g = groups.find((x) => x.kind === over && x.name === (over === 'stage' ? l.stage : l.package) && (over !== 'package' || !l.stage || x.stage === l.stage));
    S.form = { id: l.id, name: l.name, rate: String(l.rate), per: l.per, over, tasks: [...(l.tasks || [])], which: g?.key || '' };
    S.timeSaid = '';
  }
  function timeSection() {
    const lines = plan().time, tasks = app.tasks?.() || [], f = S.form;
    const input = (key, attr, extra) => el('input', { class: 'form-control form-control-sm', value: f[key], ...attr, ...extra, on: { input: (e) => { f[key] = e.target.value; } } });
    const groups = groupsOf(tasks).filter((g) => g.kind === f.over);
    if ((f.over === 'stage' || f.over === 'package') && !groups.some((g) => g.key === f.which)) f.which = groups[0]?.key || '';
    return el('div', { 'data-cost5d-time': true },
      el('h4', {}, tr('cost5d.time')), el('p', { class: 'text-muted' }, tr('cost5d.time.intro')), el('p', { class: 'text-muted' }, tr('cost5d.time.workdays')),
      lines.length ? el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-time-list': true }, el('tbody', {}, ...lines.map((l) => el('tr', { 'data-cost5d-time-row': l.id },
        el('td', {}, l.name), el('td', {}, money(l.rate) + ' / ' + tr('cost5d.time.per.' + l.per)), el('td', {}, overText(l)),
        el('td', { style: 'white-space:nowrap' }, button(tr('cost5d.time.edit'), () => editTime(l), { 'data-cost5d-time-edit': l.id }), ' ', button(tr('cost5d.time.delete'), async () => { await saveTime(lines.filter((x) => x.id !== l.id)); if (S.form.id === l.id) S.form = blank(); }, { 'data-cost5d-time-delete': l.id })))))) : null,
      field(tr('cost5d.time.name'), input('name', { type: 'text', maxlength: '200', 'data-cost5d-time-name': true })),
      field(tr('cost5d.time.rate'), input('rate', { type: 'number', min: '0', step: 'any', 'data-cost5d-time-rate': true })),
      field(tr('cost5d.time.per'), choose({ 'data-cost5d-time-per': true }, f.per, TIME_UNITS.map((u) => [u, tr('cost5d.time.per.' + u)]), (v) => { f.per = v; })),
      field(tr('cost5d.time.over'), choose({ 'data-cost5d-time-over': true }, f.over, ['all', 'tasks', 'stage', 'package'].map((o) => [o, tr('cost5d.time.over.' + o)]), (v) => { f.over = v; draw(); })),
      f.over === 'tasks' ? field(tr('cost5d.time.pick'), choose({ 'data-cost5d-time-tasks': true }, f.tasks, tasks.map((x) => [x.name, x.name]), (v) => { f.tasks = v; }, { multiple: true, size: '6' })) : null,
      f.over === 'stage' || f.over === 'package' ? field(tr('cost5d.time.which'), choose({ 'data-cost5d-time-which': true }, f.which, groups.map((g) => [g.key, g.stage && g.kind === 'package' ? g.stage + ' · ' + g.name : g.name]), (v) => { f.which = v; })) : null,
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' }, button(tr(f.id ? 'cost5d.time.update' : 'cost5d.time.add'), submitTime, { 'data-cost5d-time-add': true }),
        f.id ? button(tr('cost5d.time.cancel'), () => { S.form = blank(); S.timeSaid = ''; }, { 'data-cost5d-time-cancel': true }) : null),
      S.timeSaid ? el('p', { 'data-cost5d-time-say': true }, S.timeSaid) : null);
  }

  // ---- price lists from a spreadsheet (MW.440) ----
  const store = (() => { try { return d.defaultView?.localStorage || null; } catch { return null; } })();
  /** Re-guess (or recall) the columns of the sheet being read; `keep` keeps the first row the person typed. */
  function plGuess(keep) {
    const pl = S.pl, rows = pl.sheets[pl.sheet]?.rows || [];
    const g = guessColumns(rows), key = headingKey(rows, g.first), mem = recallMapping(store, key, g.width);
    pl.rows = rows; pl.width = g.width; pl.key = key; pl.remembered = !!mem;
    pl.roles = mem ? mem.roles : g.roles; if (!keep) pl.first = mem ? mem.first : g.first;
  }
  async function openList(file) {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    let sheets;
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      try { sheets = (await readXlsx(bytes)).sheets.filter((x) => x.rows.length); } catch { S.said = tr('cost5d.pl.err.zip'); return; }
    } else sheets = [{ name: '', rows: parseDelimited(new TextDecoder('utf-8').decode(bytes)) }].filter((x) => x.rows.length);
    if (!sheets.length) { S.said = tr('cost5d.pl.err.empty'); return; }
    S.pl = { name: file.name, sheets, sheet: 0, said: '' };
    plGuess(false);
  }
  function plApply() {
    const pl = S.pl;
    if (!pl.roles.includes('price')) { pl.said = tr('cost5d.pl.need'); return; }
    rememberMapping(store, pl.key, { roles: pl.roles, first: pl.first });
    const r = buildRows(pl.rows, { roles: pl.roles, first: pl.first });
    const by = new Map((S.rows || []).map((x) => [x.id, x]));
    for (const x of r.rows) by.set(x.id, x);
    S.rows = [...by.values()];
    S.said = tr('cost5d.pl.read', { n: r.rows.length, name: pl.name, skipped: r.skipped, invalid: r.invalid.length });
    S.plResult = { n: r.rows.length, skipped: r.skipped, invalid: r.invalid.length };
    S.pl = null;
  }
  function plSection() {
    const pl = S.pl;
    if (!pl) return null;
    const cols = Array.from({ length: Math.min(pl.width, 20) }, (_, i) => i);
    const roleSel = (c) => choose({ 'data-cost5d-pl-role': c }, pl.roles[c] || '', [['', tr('cost5d.pl.role.none')], ...ROLES.map((r) => [r, tr('cost5d.pl.role.' + r)])], (v) => {
      if (v) pl.roles = pl.roles.map((x, i) => (x === v && i !== c ? '' : x));
      pl.roles[c] = v; draw();
    });
    const firstIn = el('input', { type: 'number', min: '0', max: '1000', value: String(pl.first), class: 'form-control form-control-sm', 'data-cost5d-pl-first': true });
    firstIn.addEventListener('change', () => { pl.first = Math.max(0, Math.min(1000, Number(firstIn.value) || 0)); draw(); });
    return el('div', { class: 'border rounded p-2 my-2', 'data-cost5d-pl': true },
      el('h4', {}, tr('cost5d.pl.title') + ' · ' + pl.name),
      pl.sheets.length > 1 ? field(tr('cost5d.pl.sheet'), choose({ 'data-cost5d-pl-sheet': true }, String(pl.sheet), pl.sheets.map((x, i) => [String(i), x.name || String(i + 1)]), (v) => { pl.sheet = Number(v); plGuess(false); draw(); })) : null,
      field(tr('cost5d.pl.first'), firstIn),
      el('div', { style: 'overflow-x:auto' }, el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-pl-sample': true },
        el('thead', {}, el('tr', {}, ...cols.map((c) => el('th', {}, roleSel(c))))),
        el('tbody', {}, ...pl.rows.slice(0, 10).map((row, i) => el('tr', i < pl.first ? { class: 'text-muted' } : {}, ...cols.map((c) => el('td', {}, String(row[c] ?? '').slice(0, 40)))))))),
      el('p', { class: 'text-muted' }, tr('cost5d.pl.note') + (pl.remembered ? ' ' + tr('cost5d.pl.remembered') : '')),
      pl.said ? el('p', { 'data-cost5d-pl-say': true }, pl.said) : null,
      el('div', { style: 'display:flex;gap:0.25rem' }, button(tr('cost5d.pl.ok'), plApply, { 'data-cost5d-pl-ok': true }), button(tr('cost5d.pl.cancel'), () => { S.pl = null; }, { 'data-cost5d-pl-cancel': true })));
  }
  /** Waste and chapter typed on a price: kept on the row (cleaned the same way a loaded row is), and the estimate redone when one is showing. */
  function editRow(id, patch) {
    const old = S.rows.find((x) => x.id === id);
    if (!old) return;
    const c = cleanPriceRow({ ...old, ...patch });
    if (!c.row) { S.said = tr('cost5d.err.row.' + c.errors[0]); return; }
    S.rows = S.rows.map((x) => (x.id === id ? c.row : x));
    if (S.last) check();
  }
  const words = () => ({ head: ['chapter', 'article', 'text', 'unit', 'qty', 'waste', 'bought', 'unit-price', 'cost', 'share'].map((k) => (k === 'unit-price' ? tr('cost5d.time.rate') : k === 'waste' ? tr('cost5d.waste') : tr('cost5d.' + k))), none: tr('cost5d.nochapter'), sub: tr('cost5d.subtotal'), total: tr('cost5d.total'), byRecipe: tr('cost5d.byrecipe') });
  const qty = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : '');
  const pct = (x) => (Math.round(x * 1000) / 10) + ' %';
  function itemRow(it) {
    return el('tr', { 'data-cost5d-line': it.id }, el('td', {}, it.id), el('td', {}, it.name, it.recipe ? el('span', { class: 'text-muted', 'data-cost5d-byrecipe': true }, ' · ' + tr('cost5d.byrecipe')) : null), el('td', {}, it.unit),
      el('td', { class: 'text-end', 'data-q': 'model' }, it.time ? '' : String(qty(it.qty))), el('td', { class: 'text-end', 'data-q': 'waste' }, it.time ? '' : pct(it.waste)), el('td', { class: 'text-end', 'data-q': 'bought' }, it.time ? '' : String(qty(it.bought))), el('td', { class: 'text-end', 'data-q': 'cost' }, money(it.cost)));
  }
  const itemHead = () => el('thead', {}, el('tr', {}, ...['article', 'text', 'unit', 'qty', 'waste', 'bought', 'cost'].map((k, i) => el('th', i > 2 ? { class: 'text-end' } : {}, tr('cost5d.' + k)))));
  function chapterNode(n, total, noneWord = tr('cost5d.nochapter')) {
    const label = [n.code, n.title].filter(Boolean).join(' ') || noneWord;
    const sum = el('summary', { 'data-cost5d-chapter-sum': n.key || 'none' }, el('strong', {}, label), ' · ' + tr('cost5d.subtotal') + ' ', el('span', { 'data-cost5d-chapter-cost': true }, money(n.cost)), ' · ' + (Math.round(n.share * 1000) / 10) + ' %');
    return el('details', { open: true, style: 'margin-left:' + (n.level > 1 ? '0.75rem' : '0'), 'data-cost5d-chapter': n.key || 'none' }, sum,
      n.items.length ? el('table', { class: 'table table-sm', style: 'font-size:0.75rem' }, itemHead(), el('tbody', {}, ...n.items.map(itemRow))) : null,
      ...n.children.map((c) => chapterNode(c, total, noneWord)));
  }
  const sysName = (id) => systemById(id)?.name || id;
  const variesWord = () => { const v = t('classify.varies'); return v === 'classify.varies' ? 'varies' : v; };   // i18n-ignore: the fallback of the schedules' word
  /** The code columns of the estimate sheet and CSV: one per system in use, at the right end; none with no system in use (the exports are as before). */
  function codeExtras(r) {
    const sys = S.codeSys || [];
    if (!sys.length) return {};
    const by = priceCodes(r, sys, (id) => S.codes[id], variesWord());
    return { extraHead: sys.map(sysName), extra: (it) => by.get(it.id) || sys.map(() => '') };
  }
  const sheetName = (name, used) => {   // a workbook sheet name: at most 31 characters, none of []:*?/\, each once
    const base = String(name).replace(/[\[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet';   // i18n-ignore: fallback
    let n = base, i = 2;
    while (used.has(n.toLowerCase())) n = base.slice(0, 31 - String(i).length - 1) + ' ' + i++;
    used.add(n.toLowerCase());
    return n;
  };
  function codesSection(r) {
    const sys = S.codeSys || [];
    if (!sys.length) return el('p', { class: 'text-muted', 'data-cost5d-codes-none': true }, tr('cost5d.codes.none'));
    const cur = sys.includes(S.codeSystem) ? S.codeSystem : sys[0];
    const tree = estimateByCode(r, S.codes[cur], { parentsOf: (c) => codeParents(cur, c), rows: S.rows });
    S.codeTree = { system: cur, tree };
    const none = tree.none.items.length ? chapterNode({ ...tree.none, key: '' }, tree.cents, tr('cost5d.nocode')) : null;
    return el('div', { 'data-cost5d-codes': cur },
      el('h4', {}, tr('cost5d.codes') + ': ' + money(tree.total)),
      sys.length > 1 ? field(tr('cost5d.codes.system'), choose({ 'data-cost5d-codes-system': true }, cur, sys.map((id) => [id, sysName(id)]), (v) => { S.codeSystem = v; draw(); })) : null,
      el('p', { class: 'text-muted' }, tr('cost5d.codes.note')),
      el('div', { 'data-cost5d-codes-tree': cur }, ...tree.tree.map((n) => chapterNode(n, tree.cents, tr('cost5d.nocode'))), none));
  }
  function estimateSection(r) {
    const est = estimate(r, S.rows);
    S.est = est;
    if (!est.flat.length) return null;
    const noneNode = est.none.items.length ? chapterNode({ ...est.none, key: '' }, est.cents) : null;
    return el('div', { 'data-cost5d-estimate': true },
      el('h4', {}, tr('cost5d.lines')), el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-lines': true }, itemHead(), el('tbody', {}, ...est.flat.map(itemRow))),
      el('h4', {}, tr('cost5d.chapters') + ': ' + money(est.total)), el('p', { class: 'text-muted' }, tr('cost5d.chapter.note')),
      el('div', { 'data-cost5d-tree': true }, ...est.tree.map((n) => chapterNode(n, est.cents)), noneNode),
      codesSection(r),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' },
        button(tr('cost5d.est.csv'), () => app.save?.('estimate-5d.csv', estimateCsv(est, { ...words(), ...codeExtras(r) })), { 'data-cost5d-est-csv': true }),
        button(tr('cost5d.est.xlsx'), async () => {
          const ex = codeExtras(r), sys = S.codeSys || [], cols = [16, 14, 36, 8, 14, 10, 14, 12, 14, 10, ...sys.map(() => 14)];
          const cells = (list) => list.map((x) => x.cells.map((c) => (x.kind === 'head' ? { v: c, s: 'head' } : c === '' ? null : c)));
          const used = new Set(), sheets = [{ name: sheetName(tr('cost5d.est.sheet'), used), rows: cells(estimateRows(est, { ...words(), ...ex })), cols, freeze: 1 }];
          for (const id of sys) {   // one more sheet per system in use: the same columns, the sums by code
            const tree = estimateByCode(r, S.codes[id], { parentsOf: (c) => codeParents(id, c), rows: S.rows });
            sheets.push({ name: sheetName(tr('cost5d.codes.sheet', { system: sysName(id) }), used), rows: cells(estimateRows(tree, { ...words(), none: tr('cost5d.nocode'), ...ex })), cols, freeze: 1 });
          }
          app.save?.('estimate-5d.xlsx', await writeXlsx(sheets, { title: tr('cost5d.est.sheet') }));
        }, { 'data-cost5d-est-xlsx': true })));
  }

  // ---- saved versions, the baseline and Compare (MW.561) ----
  const shownIn = () => cleanCurrency(S.currency) || plan().shownIn || DEFAULT_CURRENCY;
  const versions = () => plan().versions || [];
  const baselineVersion = () => { const p = plan(); return (p.versions || []).find((v) => v.id === p.baseline) || null; };
  async function keepVersions(list, baseline) { await app.apply(tr('cost5d.ver.title'), setCostSettings({ versions: list, baseline })); }
  const frozen = (name, id) => {   // the plan as it is now, frozen (not kept)
    const r = check();
    if (!r) return null;
    return makeVersion(r, { id, name, currency: shownIn(), profile: S.profile, per: S.per, rows: S.rows, time: plan().time }).version || null;
  };
  async function saveVersion() {
    const name = S.vname.trim(), list = versions();
    if (!name) { S.verSaid = tr('cost5d.err.version.name'); return; }
    if (list.length >= VERSION_LIMIT.count) { S.verSaid = tr('cost5d.err.versions.limit', { n: VERSION_LIMIT.count }); return; }
    if (!check()) { S.verSaid = S.said; return; }
    const day = new Date().toISOString().slice(0, 10);
    let n = list.length + 1;
    while (list.some((v) => v.id === 'v' + n)) n++;
    const made = makeVersion(S.last, { id: 'v' + n, name, date: day, currency: shownIn(), profile: S.profile, per: S.per, rows: S.rows, time: plan().time });
    if (!made.version) { S.verSaid = tr('cost5d.err.version.' + made.errors[0]); return; }
    await keepVersions([...list, made.version], plan().baseline || '');
    S.vname = ''; S.verSaid = tr('cost5d.ver.saved', { name: made.version.name });
  }
  const refusal = (v, vs) => tr('cost5d.ver.refused', { name: v.name, from: vs.from, to: vs.to });
  /** The baseline's month table against the present result, or null (no baseline, no result, or the currencies differ: then the reason is said and nothing is drawn). */
  function baseState(r) {
    const v = baselineVersion();
    if (!v || !r) return null;
    const vs = monthsVsVersion(r, v, shownIn());
    return { v, vs };
  }
  function runCompare() {
    const get = (k) => (k === 'present' ? frozen(tr('cost5d.cmp.present'), 'present') : versions().find((v) => v.id === k) || null);
    if (!S.cmpA || S.cmpA === S.cmpB) { S.cmp = { said: tr('cost5d.cmp.pick') }; return; }
    const a = get(S.cmpA), b = get(S.cmpB);
    if (!a || !b) { S.cmp = { said: tr('cost5d.cmp.pick') }; return; }
    const c = compareVersions(a, b);
    S.cmp = c.refused ? { said: tr('cost5d.ver.refused', { name: a.name, from: c.from, to: c.to }) } : { c, a: a.name, b: b.name };
  }
  function compareSection(list) {
    const opts = (extra) => [...(extra ? [['present', tr('cost5d.cmp.present')]] : []), ...list.map((v) => [v.id, v.name + (v.date ? ' (' + v.date + ')' : '')])];
    if (!list.some((v) => v.id === S.cmpA)) S.cmpA = list[0]?.id || '';
    if (S.cmpB !== 'present' && !list.some((v) => v.id === S.cmpB)) S.cmpB = 'present';
    const c = S.cmp?.c, d = (x) => (x > 0 ? '+' : '') + money(x / 100);
    const table = (key, head, rows) => (rows.length ? el('div', { 'data-cost5d-cmp-sec': key }, el('h5', {}, tr('cost5d.cmp.' + key) + ' (' + rows.length + ')'), grid(head, rows)) : null);
    return el('div', { 'data-cost5d-compare': true }, el('h4', {}, tr('cost5d.cmp.title')),
      field(tr('cost5d.cmp.a'), choose({ 'data-cost5d-cmp-a': true }, S.cmpA, opts(false), (v) => { S.cmpA = v; })),
      field(tr('cost5d.cmp.b'), choose({ 'data-cost5d-cmp-b': true }, S.cmpB, opts(true), (v) => { S.cmpB = v; })),
      button(tr('cost5d.cmp.go'), runCompare, { 'data-cost5d-cmp-go': true }),
      S.cmp?.said ? el('p', { 'data-cost5d-cmp-say': true }, S.cmp.said) : null,
      c ? el('div', { 'data-cost5d-cmp-result': true },
        c.same ? el('p', { 'data-cost5d-cmp-same': true }, tr('cost5d.cmp.same')) : null,
        table('added', ['', tr('cost5d.cmp.after')], c.added.map((l) => [l.name, money(l.cents / 100)])),
        table('removed', ['', tr('cost5d.cmp.before')], c.removed.map((l) => [l.name, money(l.cents / 100)])),
        table('repriced', ['', tr('cost5d.cmp.before'), tr('cost5d.cmp.after'), tr('cost5d.cmp.diff')], c.repriced.map((l) => [l.name, money(l.from / 100), money(l.to / 100), d(l.to - l.from)])),
        table('qty', ['', tr('cost5d.cmp.before'), tr('cost5d.cmp.after'), tr('cost5d.cmp.diff')], c.qty.map((l) => [l.name, l.from + ' ' + l.unit, l.to + ' ' + l.unit, d(l.centsTo - l.centsFrom)])),
        table('moved', ['', tr('cost5d.cmp.before'), tr('cost5d.cmp.after')], c.moved.map((m) => [m.name, dayText(m.startFrom) + ' – ' + dayText(m.finishFrom), dayText(m.startTo) + ' – ' + dayText(m.finishTo)])),
        table('tasks-added', ['', tr('cost5d.cmp.after')], c.tasksAdded.map((m) => [m.name, dayText(m.start) + ' – ' + dayText(m.finish)])),
        table('tasks-removed', ['', tr('cost5d.cmp.before')], c.tasksRemoved.map((m) => [m.name, dayText(m.start) + ' – ' + dayText(m.finish)])),
        el('h5', {}, tr('cost5d.cmp.months')),
        el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-cmp-months': true }, el('thead', {}, el('tr', {}, ...[tr('cost5d.month'), tr('cost5d.cmp.before'), tr('cost5d.cmp.after'), tr('cost5d.cmp.diff')].map((h, i) => el('th', i ? { class: 'text-end' } : {}, h)))),
          el('tbody', {}, ...[...c.months.map((m) => [m.month, m.from, m.to, m.diff]), ...(c.undated.from || c.undated.to ? [[tr('cost5d.month.undated'), c.undated.from, c.undated.to, c.undated.diff]] : []), [tr('cost5d.month.total'), c.total.from, c.total.to, c.total.diff]]
            .map((r) => el('tr', { 'data-cost5d-cmp-month': r[0] }, el('td', {}, r[0]), el('td', { class: 'text-end' }, money(r[1] / 100)), el('td', { class: 'text-end' }, money(r[2] / 100)), el('td', { class: 'text-end' }, d(r[3])))))),
        button(tr('cost5d.cmp.csv'), () => app.save?.('cost-compare.csv', compareCsv(c, { from: S.cmp.a, to: S.cmp.b })), { 'data-cost5d-cmp-csv': true })) : null);
  }
  function versionSection() {
    const p = plan(), list = p.versions || [], vn = el('input', { type: 'text', maxlength: String(VERSION_LIMIT.name), value: S.vname, class: 'form-control form-control-sm', 'data-cost5d-ver-name': true });
    vn.addEventListener('input', () => { S.vname = vn.value; });
    return el('div', { 'data-cost5d-versions': true }, el('h4', {}, tr('cost5d.ver.title')), el('p', { class: 'text-muted' }, tr('cost5d.ver.intro') + ' ' + tr('cost5d.ver.limit', { n: VERSION_LIMIT.count })),
      list.length ? el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-ver-list': true }, el('tbody', {}, ...list.map((v) => el('tr', { 'data-cost5d-ver': v.id },
        el('td', {}, v.name + (v.id === p.baseline ? ' · ' + tr('cost5d.ver.isbase') : '')), el('td', {}, v.date), el('td', { class: 'text-end' }, v.currency + ' ' + money(v.totals.grand / 100)),
        el('td', { style: 'white-space:nowrap' },
          v.id === p.baseline ? button(tr('cost5d.ver.base.clear'), () => keepVersions(list, ''), { 'data-cost5d-ver-unbase': v.id }) : button(tr('cost5d.ver.base'), () => keepVersions(list, v.id), { 'data-cost5d-ver-base': v.id }), ' ',
          button(tr('cost5d.ver.delete'), () => keepVersions(list.filter((x) => x.id !== v.id), p.baseline === v.id ? '' : p.baseline), { 'data-cost5d-ver-del': v.id }))))))
        : el('p', { 'data-cost5d-ver-none': true }, tr('cost5d.ver.none')),
      field(tr('cost5d.ver.name'), vn),
      button(tr('cost5d.ver.save'), saveVersion, { 'data-cost5d-ver-save': true }),
      S.verSaid ? el('p', { 'data-cost5d-ver-say': true }, S.verSaid) : null,
      compareSection(list));
  }

  // ---- IFC out (MW.258) ----
  async function exportIfc() {
    const ed = app.ed(), name = 'cost-plan.ifc';
    let bytes, counts = null;
    if (S.withPlan) {
      const { r, p, matched, items, fixed, keyBase } = price();
      if (!matched.length && !r.lines.length && !fixed.length && !r.timeTotal) { S.said = tr('cost5d.ifc.nothing'); return; }
      const out = exportPlanBytes(ed, { res: r, rows: S.rows, time: p.time, matched, fixed, items, keyBase, currency: S.currency || p.currency, profile: S.profile });
      bytes = out.bytes; counts = out;
    } else bytes = ed.save();
    bytes = tidyForExport(bytes).bytes;
    if (S.version) {
      const c = await convertForSave(bytes, S.version);
      if (!c.ok) { S.said = c.problems.map((x) => x.text || x.code).slice(0, 3).join('\n'); return; }
      bytes = c.bytes;
    }
    app.save?.(name, bytes);
    S.said = counts ? tr('cost5d.ifc.done', { name, items: counts.costItems, tasks: counts.tasks }) : tr('cost5d.ifc.plain', { name });
  }
  function ifcSection() {
    if (!app.ed) return null;
    let family = null;
    try { family = fileSchemaName(String(app.w().fileSchema())); } catch { family = null; }
    const choices = choicesFor(family).filter((c) => family === 'IFC2X3' ? c.family === 'IFC2X3' : true);
    if (!choices.some((c) => c.key === S.version)) S.version = choices[0].key;
    const box = el('input', { type: 'checkbox', class: 'form-check-input', 'data-cost5d-ifc-plan': true, ...(S.withPlan ? { checked: true } : {}), on: { change: (e) => { S.withPlan = e.target.checked; } } });
    return el('div', {}, el('h4', {}, tr('cost5d.ifc')),
      el('label', { style: 'display:flex;gap:0.35rem;align-items:center' }, box, el('span', {}, tr('cost5d.ifc.plan'))),
      el('p', { class: 'text-muted' }, tr('cost5d.ifc.note')),
      field(t('ifc.schema.label'), choose({ 'data-cost5d-ifc-version': true }, S.version, choices.map((c) => [c.key, t(LABEL_KEY[c.key])]), (v) => { S.version = v; })),
      button(tr('cost5d.ifc.export'), exportIfc, { 'data-cost5d-ifc-export': true }));
  }

  function monthSection(r, vs) {
    if (!r.months.length) return null;
    const ok = vs && !vs.refused, byM = new Map(ok ? vs.rows.map((x) => [x.month, x]) : []);
    const row = (cells, attr) => el('tr', attr, ...cells.map((c, i) => el('td', i ? { class: 'text-end' } : { style: 'white-space:nowrap' }, c)));
    const sgn = (c) => (c > 0 ? '+' : '') + money(c / 100), ex = (x) => (ok ? [money(x.ref / 100), sgn(x.diff)] : []);
    return el('div', {}, el('h4', {}, tr('cost5d.months')), el('div', { style: 'overflow-x:auto' }, el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-months': true },
      el('thead', {}, el('tr', {}, ...['month', 'month.cost', 'month.cum', 'month.model', 'month.time', ...(ok ? ['month.base', 'month.diff'] : [])].map((k, i) => el('th', i ? { class: 'text-end' } : {}, tr('cost5d.' + k))))),
      el('tbody', {}, ...r.months.map((m) => row([m.month, money(m.cost), money(m.cum), money(m.model), money(m.time), ...ex(byM.get(m.month) || { ref: 0, diff: 0 })], { 'data-cost5d-month': m.month })),
        ...(ok ? vs.rows.filter((x) => !r.months.some((m) => m.month === x.month)).map((x) => row([x.month, money(0), '', money(0), money(0), ...ex(x)], { 'data-cost5d-month': x.month })) : []),
        r.unscheduled || (ok && vs.undated.ref) ? row([tr('cost5d.month.undated'), money(r.unscheduled), money(r.grand), money(r.unscheduled), money(0), ...(ok ? ex(vs.undated) : [])], { 'data-cost5d-month': 'undated' }) : null,
        ok ? row([tr('cost5d.month.total'), money(r.grand), money(r.grand), '', '', ...ex(vs.total)], { 'data-cost5d-month': 'total' }) : null))));
  }
  const timeResult = (r) => (r.timeLines.length ? el('div', {}, el('h4', {}, tr('cost5d.time.total') + ': ' + money(r.timeTotal)),
    el('table', { class: 'table table-sm', style: 'font-size:0.75rem', 'data-cost5d-time-result': true }, el('thead', {}, el('tr', {}, el('th', {}, tr('cost5d.time.name')), el('th', {}, tr('cost5d.time.length')), el('th', { class: 'text-end' }, tr('cost5d.time.cost')))),
      el('tbody', {}, ...r.timeLines.map((l) => el('tr', { 'data-cost5d-time-priced': l.id },
        el('td', {}, l.name, l.problem ? el('div', { class: 'text-muted' }, tr('cost5d.time.' + l.problem, { names: l.missing.join(', ') })) : null),
        el('td', {}, l.start === null ? '' : (Math.round(l.duration * 100) / 100) + ' × ' + tr('cost5d.time.per.' + l.per) + ', ' + dayText(l.start) + ' – ' + dayText(l.finish)),
        el('td', { class: 'text-end' }, money(l.cost))))))) : null);

  const grid = (head, rows) => el('table', { class: 'table table-sm', style: 'font-size:0.75rem' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', {}, c))))));
  function result() {
    const r = S.last;
    if (!r) return el('div', {});
    const host = el('div', { 'data-cost5d-curve': true });
    const bs = baseState(r), refOk = bs && !bs.vs.refused;
    host.innerHTML = curveSvg(r.flow.points, undefined, refOk ? referenceCurve(r.flow.points, bs.v) : null);   // our own SVG built from numbers and ISO dates only
    return el('div', { 'data-cost5d-result': true },
      el('p', { 'data-cost5d-total': true }, el('strong', {}, tr('cost5d.total') + ': ' + money(r.grand)), ' · ' + tr('cost5d.scheduled') + ': ' + money(r.scheduled) + ' · ' + tr('cost5d.unscheduled') + ': ' + money(r.unscheduled) + (r.timeLines.length ? ' · ' + tr('cost5d.time.total') + ': ' + money(r.timeTotal) : '')),
      el('h4', {}, tr('cost5d.curve')), host, bs ? el('p', { class: 'text-muted', 'data-cost5d-refnote': true }, bs.vs.refused ? refusal(bs.v, bs.vs) : tr('cost5d.ver.refline', { name: bs.v.name })) : null, monthSection(r, bs?.vs), timeResult(r), estimateSection(r),
      r.at ? el('p', { 'data-cost5d-at': true }, `${r.at.date}: ${tr('cost5d.planned')} ${money(r.at.planned)} · ${tr('cost5d.built')} ${money(r.at.built)} · ${tr('cost5d.running')} ${money(r.at.running)} · ${tr('cost5d.remaining')} ${money(r.at.remaining)}`) : null,
      el('h4', {}, tr('cost5d.groups')), grid(['', '', tr('cost5d.total')], r.groups.map((g) => [g.kind === 'stage' ? g.name : '', g.kind === 'package' ? g.name : '', money(g.cost)])),
      el('h4', {}, tr('cost5d.tasks')), grid(['', '', ''], r.tasks.map((x) => [x.name, dayText(x.start) + ' – ' + dayText(x.finish), money(x.cost)])),
      button(tr('cost5d.csv.result'), () => app.save?.('costs-5d.csv', costCsv(r, '', bs?.vs)), { 'data-cost5d-csv-result': true }));
  }

  function draw() {
    pane.replaceChildren();
    if (!S.rows) { try { load(); } catch { S.rows = []; } }
    const ta = el('textarea', { rows: 4, class: 'form-control form-control-sm', 'data-cost5d-paste': true }, S.paste);
    ta.addEventListener('change', () => { S.paste = ta.value; });
    const date = el('input', { type: 'text', value: S.date, placeholder: 'YYYY-MM-DD', class: 'form-control form-control-sm', 'data-cost5d-date': true });
    date.addEventListener('change', () => { S.date = date.value.trim(); });
    const fileIn = el('input', { type: 'file', accept: '.xlsx,.csv,.tsv,.txt,text/csv', style: 'display:none', 'data-cost5d-pl-file': true });
    fileIn.addEventListener('change', async () => { try { await openList(fileIn.files[0]); } catch (e) { S.said = String(e.message); } draw(); });
    const imp = (takeoff) => () => {
      const text = S.paste.trim();
      const r = takeoff ? (() => { const x = fromTakeoff(text); return { rows: x.rows, errors: x.skipped.map((s) => ({ code: s.code })) }; })() : text.startsWith('{') || text.startsWith('[') ? readPriceJson(text) : readPriceCsv(text);
      if (!r.rows.length) { S.said = tr('cost5d.err.import', { why: r.errors[0]?.code || 'empty' }); return; }
      if (r.currency) S.currency = r.currency;
      const by = new Map(S.rows.map((x) => [x.id, x]));
      for (const x of r.rows) by.set(x.id, x);
      S.rows = [...by.values()]; S.said = tr('cost5d.imported', { n: r.rows.length });
    };
    const numIn = (r, key, attr, val, apply) => { const i = el('input', { type: 'text', inputmode: 'decimal', value: val, size: key === 'waste' ? '4' : '14', class: 'form-control form-control-sm', ...attr }); i.addEventListener('change', () => { apply(i.value.trim()); draw(); }); return i; };
    const prices = S.rows.length ? grid(['id', 'match', 'unit', 'mat', 'lab', tr('cost5d.waste'), tr('cost5d.chapter')], S.rows.map((r) => [r.id, r.match.join(' | '), r.unit, String(r.mat), String(r.lab),
      numIn(r, 'waste', { 'data-cost5d-waste': r.id }, String(Math.round(r.waste * 10000) / 100), (v) => { const n = Number(v.replace(',', '.').replace('%', '')); editRow(r.id, { waste: Number.isFinite(n) ? n / 100 : NaN }); }),
      numIn(r, 'chapter', { 'data-cost5d-chapter-in': r.id }, r.chapter || '', (v) => editRow(r.id, { chapter: v }))])) : el('p', { 'data-cost5d-none': true }, tr('cost5d.none'));
    pane.append(el('div', { class: 'cost5d', style: 'padding:0.5rem;font-size:0.8rem' }, el('p', {}, tr('cost5d.intro')),
      el('h4', {}, tr('cost5d.prices')), prices,
      el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, tr('cost5d.currency')), el('input', { type: 'text', value: S.currency || '', maxlength: '3', placeholder: DEFAULT_CURRENCY, class: 'form-control form-control-sm', 'data-cost5d-currency': true, on: { change: (e) => { const raw = e.target.value.trim(), c = cleanCurrency(raw); S.currency = c; e.target.value = c; if (raw && !c) S.said = tr('cost5d.err.currency'); S.said = ''; } } })),
      el('p', { class: 'text-muted', 'data-cost5d-curnote': true }, S.currency ? tr('cost5d.cur.set', { cur: S.currency }) : tr('cost5d.cur.default', { cur: DEFAULT_CURRENCY })),
      el('p', { class: 'text-muted' }, tr('cost5d.waste.note')),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' }, button(tr('cost5d.pl.open'), () => fileIn.click(), { 'data-cost5d-pl-open': true }), fileIn), plSection(),
      el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, tr('cost5d.import')), ta),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' }, button(tr('cost5d.import.go'), imp(false), { 'data-cost5d-import': true }), button(tr('cost5d.import.takeoff'), imp(true), { 'data-cost5d-takeoff': true }),
        button(tr('cost5d.import.book'), () => {
          const r = priceFromCostBook(S.paste, { source: 'your cost book' }); // i18n-ignore: source label stored in the imported price rows
          if (!r.rows.length) { S.said = tr('cost5d.err.import', { why: r.errors[0]?.code || 'empty' }); return; }
          const by = new Map((S.rows || []).map((x) => [x.id, x]));
          for (const x of r.rows) by.set(x.id, x);
          S.rows = [...by.values()]; S.said = tr('cost5d.imported', { n: r.rows.length }) + ' ' + tr('cost5d.import.label');
        }, { 'data-cost5d-book': true }),
        button(tr('cost5d.save'), async () => { await app.apply('prices', setCostSettings({ rows: S.rows, profile: S.profile, currency: S.currency || undefined })); S.loaded = JSON.stringify(costPlan(app.w()).rows); S.rows = costPlan(app.w()).rows; S.said = tr('cost5d.saved'); }, { 'data-cost5d-save': true }),
        button(tr('cost5d.csv.out'), () => app.save?.('prices.csv', priceCsv(S.rows)), { 'data-cost5d-csv': true }), button(tr('cost5d.json.out'), () => app.save?.('prices.json', priceJson(S.rows, S.currency)), { 'data-cost5d-json': true })),
      timeSection(), versionSection(),
      select('profile', PROFILES, tr('cost5d.profile'), 'cost5d.p.'), select('per', ['day', 'week', 'month'], tr('cost5d.per'), 'cost5d.per.'),
      el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, tr('cost5d.date')), date),
      button(tr('cost5d.check'), () => { check(); }, { 'data-cost5d-check': true }), el('p', { 'data-cost5d-say': true, style: 'white-space:pre-wrap' }, S.said), result(), ifcSection()));
  }
  draw();
  return { check: () => { const r = check(); draw(); return r; }, state: S };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * work-status.js: work status, cost and dates per element from a file of an outside system, and what a view shows of them on a day.
 * No DOM: tools/bimcraft-test/work-status-test.mjs runs it in Node. work-status-ui.js is the panel, work-status-agents.js the tools.
 *
 *   readStatusFile(bytes | string, name) → Promise<{ kind: 'csv'|'xlsx'|'json', columns, rows: [{ line, cells: { column: text } }] }>   throws { code }
 *   guessMapping(file) → { columns: { key, status, cost, start, finish }, words: { word (lower case): state | '' }, dateOrder: 'dmy'|'mdy', decimal: '.'|',' }
 *   planStatus(ed, file, mapping) → the report: { rows, matched, records: Map guid → record, changes: [guid], same, unmatched, duplicates, bad, unknownWords }   writes nothing
 *   applyStatus(ed, plan, { file, mapping, readOn, label, verb }) → { elements }   ONE undo step
 *   readWorkStatus(w) → [{ id, guid, record }] · readSource(w) → { file, mapping, readOn } | null
 *   stateAt(record, day) · costAt(record, day) · viewOf({ mode, records, day, keys, min, max }) → { colors, legend, total, ... }
 *
 * In the IFC: property set CadCraft_WorkStatus on the element (Status, Cost, Start, Finish, Source, ReadOn) and, on the project,
 * CadCraft_WorkStatusSource (File, Mapping as JSON text, ReadOn). Site progress marks are never written from a file.
 */
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { anyByGuid } from './classify-model.js';
import { readCsv, readXlsx, LIMITS } from './interop/tabular.js';
import { parseDay, dayText } from './ifc-4d.js';
import { scaleBy, NONE } from './scale-color.js';

export const PSET = 'CadCraft_WorkStatus';
export const SOURCE_PSET = 'CadCraft_WorkStatusSource';
export const FIELDS = ['key', 'status', 'cost', 'start', 'finish'];
export const STATES = ['notstarted', 'started', 'done'];
export const STATE_COLORS = { notstarted: '#c9ced6', started: '#e69f00', done: '#0072b2' };
export const LATE_COLOR = '#d0312d';
export const COST_STEPS = 6;
export const MAX_ROWS = 100000;

const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const CTRL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029]', 'g');
const clean = (v, n = 255) => String(v ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---- reading the file ----
function jsonRows(text) {
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { fail('json'); }
  let list = null, keyed = false;
  if (Array.isArray(data)) list = data.map((v) => [null, v]);
  else if (data && typeof data === 'object') { list = Object.entries(data); keyed = true; }
  if (!list) fail('json');
  if (list.length > MAX_ROWS) fail('too_long');
  const cols = new Set(), rows = [];
  list.forEach(([id, v], i) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    const cells = Object.create(null);
    if (keyed) { cells.id = clean(id); cols.add('id'); }
    for (const [k, x] of Object.entries(v)) {
      if (x !== null && typeof x === 'object') continue;
      const name = keyed && k === 'id' ? 'id (value)' : clean(k, 120);
      if (!name) continue;
      cells[name] = clean(x); cols.add(name);
    }
    rows.push({ line: i + 1, cells });
  });
  return { kind: 'json', columns: [...cols].slice(0, 200), rows };
}

export async function readStatusFile(input, name = '') {
  const bytes = typeof input === 'string' ? null : input;
  if ((bytes ? bytes.length : input.length) > LIMITS.bytes) fail('too_big');
  const isZip = !!bytes && bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const text = () => (bytes ? new TextDecoder('utf-8').decode(bytes) : input);
  if (!isZip && (/\.json$/i.test(name) || /^\uFEFF?\s*[[{]/.test(text().slice(0, 100)))) return jsonRows(text());
  let sheet;
  if (isZip) sheet = (await readXlsx(bytes)).sheets.find((s) => s.rows.length > 0)?.rows;
  else sheet = readCsv(input).rows;
  if (!sheet?.length) fail('empty');
  const at = sheet.findIndex((r) => r && r.filter((c) => clean(c) !== '').length > 1);
  if (at < 0) fail('header');
  const head = Array.from(sheet[at], (c) => clean(c, 120));
  const rows = [];
  for (let i = at + 1; i < sheet.length && rows.length < MAX_ROWS; i++) {
    const r = sheet[i] || [];
    const cells = Object.create(null);
    let any = false;
    head.forEach((h, c) => {
      if (!h || h in cells) return;
      let v = clean(r[c]);
      if (!isZip && /^'[=+\-@\t\r]/.test(v)) v = v.slice(1);   // the mark our own CSV writers put before a formula
      cells[h] = v; if (v) any = true;
    });
    if (any) rows.push({ line: i + 1, cells });
  }
  return { kind: isZip ? 'xlsx' : 'csv', columns: [...new Set(head.filter(Boolean))], rows };
}

// ---- the mapping ----
// i18n-ignore-start: header words and status words of files made by other programs, matched, never shown
const HEADERS = {
  key: [/^global ?id$/, /^ifc ?guid$/, /^guid$/, /^element ?id$/, /^tag$/, /^mark$/, /^id$/, /^key$/, /guid|global/, /tag|mark|element/],
  status: [/^status$/, /^state$/, /status|state|progress/],
  cost: [/^cost$/, /^amount$/, /cost|amount|price|value/],
  start: [/^start( ?date)?$/, /start|begin|from/],
  finish: [/^(finish|end)( ?date)?$/, /finish|end|complet|due|until/],
};
const WORDS = {
  done: ['done', 'complete', 'completed', 'finished', 'built', 'installed', 'closed', '100%', 'fertig', 'terminé', 'terminado', 'hecho'],
  started: ['started', 'in progress', 'in-progress', 'inprogress', 'ongoing', 'on going', 'wip', 'active', 'partial', 'underway', 'under way', 'begun', 'in work'],
  notstarted: ['not started', 'not-started', 'notstarted', 'open', 'planned', 'pending', 'waiting', 'new', 'to do', 'todo', 'scheduled', '0%'],
};
// i18n-ignore-end
export const wordKey = (w) => clean(w, 80).toLowerCase().replace(/_/g, ' ');
export function guessState(word) {
  const w = wordKey(word);
  for (const [state, list] of Object.entries(WORDS)) if (list.includes(w)) return state;
  return '';
}
const hit = (columns, patterns, taken) => {
  for (const p of patterns) { const c = columns.find((x) => !taken.has(x) && p.test(x.toLowerCase().replace(/[_.-]+/g, ' ').trim())); if (c) return c; }
  return '';
};
export function guessColumns(columns) {
  const taken = new Set(), out = {};
  for (const f of FIELDS) { out[f] = hit(columns, HEADERS[f], taken); if (out[f]) taken.add(out[f]); }
  return out;
}

const DMY = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})$/;
export function guessDateOrder(values) {
  let slash = false;
  for (const v of values) {
    const m = DMY.exec(clean(v));
    if (!m) continue;
    if (+m[1] > 12) return 'dmy';
    if (+m[3] > 12) return 'mdy';
    if (m[2] === '/') slash = true;
  }
  return slash ? 'mdy' : 'dmy';
}
/** A date as 'YYYY-MM-DD', '' for an empty cell, null when it is not one. ISO always; else day.month.year or month/day/year as chosen. */
export function parseDate(text, order = 'dmy', serial = false) {
  const s = clean(text);
  if (!s) return '';
  let y, m, d;
  let x = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][\d:.]+(?:Z|[+-]\d\d:?\d\d)?)?$/.exec(s);
  if (x) [, y, m, d] = x;
  else if ((x = DMY.exec(s))) { y = x[4].length === 2 ? '20' + x[4] : x[4]; [d, m] = order === 'mdy' ? [x[3], x[1]] : [x[1], x[3]]; }
  else if (serial && /^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return dayText(Math.floor(+s) - 25569);   // a spreadsheet's day number
  else return null;
  const iso = y + '-' + String(+m).padStart(2, '0') + '-' + String(+d).padStart(2, '0');
  return parseDay(iso) === null ? null : iso;
}

const MONEY = '(?:[A-Z]{3}|\\p{Sc}{1,2}|[A-Z]{1,2}\\$|kr\\.?|zł|Fr\\.)';
const MONEY_FRONT = new RegExp('^(-?)\\s*' + MONEY + '\\s*', 'u'), MONEY_BACK = new RegExp('\\s*' + MONEY + '$', 'u');
const stripNumber = (s) => clean(s).replace(MONEY_FRONT, '$1').replace(MONEY_BACK, '').replace(/[\s'\u00A0\u202F]/g, '');
/** The decimal mark the column shows: the last mark of a number that has both, or one followed by other than three digits. */
export function guessDecimal(values) {
  let dot = 0, comma = 0;
  for (const v of values) {
    const s = stripNumber(v);
    const d = s.lastIndexOf('.'), c = s.lastIndexOf(',');
    if (d >= 0 && c >= 0) { if (d > c) dot++; else comma++; }
    else if (d >= 0) { if (s.indexOf('.') !== d) comma++; else if (s.length - d - 1 !== 3) dot++; }
    else if (c >= 0) { if (s.indexOf(',') !== c) dot++; else if (s.length - c - 1 !== 3) comma++; }
  }
  if (dot !== comma) return comma > dot ? ',' : '.';
  return '.';
}
/** A cost as a number ≥ 0, '' for an empty cell, null when it is not one. */
export function parseNumber(text, decimal = '.') {
  if (!clean(text)) return '';
  let s = stripNumber(text);
  const group = decimal === ',' ? '.' : ',';
  const [whole, ...rest] = s.split(decimal);
  if (rest.length > 1 || (rest[0] || '').includes(group)) return null;
  if (whole.includes(group) && !new RegExp('^-?\\d{1,3}(\\' + group + '\\d{3})+$').test(whole)) return null;
  s = whole.split(group).join('') + (rest.length ? '.' + rest[0] : '');
  if (!/^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n <= 1e15 ? n : null;
}

export function guessMapping(file) {
  const columns = guessColumns(file.columns);
  const values = (c) => (c ? file.rows.map((r) => r.cells[c] || '') : []);
  const words = {};
  for (const v of values(columns.status)) if (v) words[wordKey(v)] = guessState(v);
  return { columns, words, dateOrder: guessDateOrder([...values(columns.start), ...values(columns.finish)]), decimal: guessDecimal(values(columns.cost)) };
}

// ---- the element's record ----
export function cleanRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const status = STATES.includes(raw.Status) ? raw.Status : '';
  const cost = typeof raw.Cost === 'number' && Number.isFinite(raw.Cost) ? raw.Cost : null;
  const day = (v) => (typeof v === 'string' && parseDay(v) !== null ? v : '');
  const rec = { status, cost, start: day(raw.Start), finish: day(raw.Finish), source: clean(raw.Source), readOn: day(raw.ReadOn) };
  return status || cost !== null || rec.start || rec.finish ? rec : null;
}
const sameRecord = (a, b) => !!a && a.status === b.status && a.cost === b.cost && a.start === b.start && a.finish === b.finish;

const safeIds = (w, name, sub = false) => { try { return ids(w.api, w.mid, name, sub); } catch (e) { return []; } };
export function readWorkStatus(w) {
  w.defs(0);
  const named = new Map(), out = [];
  const ours = (def) => { if (!named.has(def)) { const l = w.api.GetLine(w.mid, def, false); named.set(def, l?.Name?.value === PSET); } return named.get(def); };
  for (const [id, list] of w._defs || []) {
    if (!list.some((d) => ours(d.def))) continue;
    const record = cleanRecord(w.readPset(id, PSET));
    const guid = record && w.guidOf(id);
    if (guid) out.push({ id, guid, record });
  }
  return out.sort((a, b) => a.id - b.id);
}
export function readSource(w) {
  const pid = safeIds(w, 'IFCPROJECT')[0];
  const ps = pid === undefined ? null : w.readPset(pid, SOURCE_PSET);
  if (!ps || !ps.File) return null;
  let raw = null;
  try { raw = JSON.parse(ps.Mapping || ''); } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object' || !raw.columns) return null;
  const columns = Object.fromEntries(FIELDS.map((f) => [f, clean(raw.columns[f], 120)]));
  const words = Object.fromEntries(Object.entries(raw.words || {}).slice(0, 200).map(([k, v]) => [wordKey(k), STATES.includes(v) ? v : '']));
  return { file: clean(ps.File), readOn: clean(ps.ReadOn, 10), mapping: { columns, words, dateOrder: raw.dateOrder === 'mdy' ? 'mdy' : 'dmy', decimal: raw.decimal === ',' ? ',' : '.' } };
}

// ---- the plan of an import ----
/** The model's elements by GlobalId and by Tag (lower case). */
export function elementKeys(ed) {
  const api = ed.api, mid = ed.mid, byGuid = new Map(), byTag = new Map();
  let list = [];
  for (const root of ['IFCELEMENT', 'IFCSPATIALSTRUCTUREELEMENT']) { try { list = list.concat([...ids(api, mid, root, true)]); } catch (e) { /* none in this schema */ } }
  for (const id of list) {
    const l = api.GetLine(mid, id, false), g = l?.GlobalId?.value;
    if (!g) continue;
    byGuid.set(String(g), { id, guid: String(g) });
    const tag = clean(l.Tag?.value).toLowerCase();
    if (tag) { if (!byTag.has(tag)) byTag.set(tag, []); byTag.get(tag).push({ id, guid: String(g) }); }
  }
  return { byGuid, byTag };
}

export function planStatus(ed, file, mapping) {
  const col = mapping.columns;
  if (!col.key) fail('nokey');
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const model = elementKeys(ed);
  const out = { rows: file.rows.length, matched: 0, records: new Map(), changes: [], same: 0, unmatched: [], duplicates: [], bad: [], unknownWords: [] };
  const unknown = new Set(), lines = new Map(), met = new Map();
  const read = (r, field) => (col[field] ? r.cells[col[field]] ?? '' : '');
  for (const r of file.rows) {
    const key = clean(read(r, 'key'));
    if (!key) { out.unmatched.push({ line: r.line, key: '' }); continue; }
    const found = model.byGuid.has(key) ? [model.byGuid.get(key)] : model.byTag.get(key.toLowerCase()) || [];
    const id = model.byGuid.has(key) ? key : key.toLowerCase();
    if (!lines.has(id)) lines.set(id, { key, lines: [] });
    lines.get(id).lines.push(r.line);
    if (!found.length) { out.unmatched.push({ line: r.line, key }); continue; }
    const bad = (field, what) => out.bad.push({ line: r.line, column: col[field], value: read(r, field), what });
    const word = clean(read(r, 'status'), 80);
    let status = '';
    if (word) {
      status = mapping.words[wordKey(word)] ?? guessState(word);
      if (!status && !unknown.has(wordKey(word))) { unknown.add(wordKey(word)); out.unknownWords.push(word); }
    }
    let cost = parseNumber(read(r, 'cost'), mapping.decimal);
    if (cost === null) bad('cost', 'number');
    if (cost === '' || cost === null) cost = null;
    const date = (field) => { const v = parseDate(read(r, field), mapping.dateOrder, file.kind === 'xlsx'); if (v === null) bad(field, 'date'); return v || ''; };
    const start = date('start');
    let finish = date('finish');
    if (start && finish && finish < start) { bad('finish', 'order'); finish = ''; }
    for (const el of found) met.set(el.guid, { el, record: { status, cost, start, finish } });   // a key met twice: the last row wins
  }
  out.duplicates = [...lines.values()].filter((x) => x.lines.length > 1);
  for (const [guid, { el, record }] of met) {
    out.records.set(guid, record);
    const old = cleanRecord(w.readPset(el.id, PSET));
    const empty = !record.status && record.cost === null && !record.start && !record.finish;
    if (old ? sameRecord(old, record) : empty) out.same++; else out.changes.push(guid);
  }
  out.matched = met.size;
  return out;
}

/** One journalled change: the changed elements' records, and the file and mapping on the project. */
export function writeStatusOp(plan, { file, mapping, readOn }) {
  return op((w) => {
    const find = anyByGuid(w), done = [];
    for (const guid of plan.changes) {
      const id = find(guid);
      if (!id) fail('gone');
      const r = plan.records.get(guid);
      w.upsertPset(id, PSET, [['Status', 'IFCLABEL', r.status], r.cost === null ? ['Cost', 'IFCLABEL', ''] : ['Cost', 'IFCREAL', r.cost],
        ['Start', 'IFCLABEL', r.start], ['Finish', 'IFCLABEL', r.finish], ['Source', 'IFCLABEL', clean(file)], ['ReadOn', 'IFCLABEL', readOn]]);
      done.push(id);
    }
    const pid = safeIds(w, 'IFCPROJECT')[0];
    if (pid !== undefined) w.upsertPset(pid, SOURCE_PSET, [['File', 'IFCLABEL', clean(file)], ['Mapping', 'IFCTEXT', JSON.stringify(mapping)], ['ReadOn', 'IFCLABEL', readOn]]);
    return { id: done[0] ?? null, ids: done, count: done.length };
  });
}
export function applyStatus(ed, plan, { file, mapping, readOn, label = 'Status file', verb = '' } = {}) {   // i18n-ignore: the caller passes the shown words
  const r = ed.modelChange(writeStatusOp(plan, { file, mapping, readOn }), { label, verb });
  return { elements: r.count ?? plan.changes.length, ids: r.ids || [] };
}

// ---- what a day shows ----
const dayOf = (iso) => (iso ? parseDay(iso) : null);
/**
 * A record on a day: 'notstarted' | 'started' | 'done' | null (nothing known). Dates decide where there are dates (in progress from the
 * start through the finish day, done the day after, as the 4D schedule); without them the status word holds on every day.
 * rec.mark { state, on (ISO) } is a Site progress mark: it holds from its date on.
 */
export function stateAt(rec, day) {
  if (rec.mark && day >= dayOf(rec.mark.on)) return rec.mark.state;
  const s = dayOf(rec.start), f = dayOf(rec.finish);
  if (s !== null && day < s) return 'notstarted';
  if (f !== null && day > f) return 'done';
  if (s !== null) return f === null && rec.status === 'done' ? 'done' : 'started';
  if (f !== null) return rec.status === 'notstarted' ? 'notstarted' : 'started';
  if (rec.mark) return 'notstarted';
  return rec.status || null;
}
/** The cost done by a day: all of a done element, a started one in proportion to its days; unknown = started with no start and finish. */
export function costAt(rec, day) {
  if (rec.cost === null || rec.cost === undefined) return null;
  const state = stateAt(rec, day);
  if (state === null || state === 'done') return { state, value: rec.cost };
  if (state === 'notstarted') return { state, value: 0 };
  const s = dayOf(rec.start), f = dayOf(rec.finish);
  if (s === null || f === null) return { state, value: 0, unknown: true };
  return { state, value: rec.cost * Math.max(0, Math.min(1, (day - s + 1) / (f - s + 1))) };
}

/** The first and last day the records name (the slider runs from the one to the day after the other), or null. */
export function daySpan(records) {
  let first = Infinity, last = -Infinity;
  for (const r of records.values()) for (const iso of [r.start, r.finish, r.mark?.on, r.planFinish]) {
    const d = dayOf(iso);
    if (d !== null && d !== undefined) { first = Math.min(first, d); last = Math.max(last, d); }
  }
  return Number.isFinite(first) ? { first, last } : null;
}

/**
 * What to paint. mode 'status' | 'cost' | 'dates'; records Map key → record; day; keys = every element the view draws.
 * → { colors: Map key → hex, legend: [{ id, color, count, keys, from?, to? }], total, costAll, undated, min, max }
 */
export function viewOf({ mode, records, day, keys = [], min, max }) {
  const colors = new Map(), legend = [];
  const row = (id, color, extra = {}) => { const r = { id, color, keys: [], count: 0, ...extra }; legend.push(r); return r; };
  const put = (r, k) => { r.keys.push(k); r.count++; colors.set(k, r.color); };
  const out = { colors, legend, total: 0, costAll: 0, undated: 0, min: 0, max: 0 };
  if (mode === 'status') {
    const rows = Object.fromEntries(STATES.map((s) => [s, row(s, STATE_COLORS[s])]));
    for (const [k, rec] of records) { const s = stateAt(rec, day); if (s) put(rows[s], k); }
  } else if (mode === 'cost') {
    const values = new Map();
    let lo = Infinity, hi = -Infinity, cents = 0, all = 0;
    for (const [k, rec] of records) {
      const c = costAt(rec, day);
      if (!c) continue;
      lo = Math.min(lo, rec.cost); hi = Math.max(hi, rec.cost); all += rec.cost;
      cents += c.value;
      if (c.unknown) out.undated++;
      if (c.state === 'notstarted' || c.unknown) continue;
      values.set(k, c.value);
    }
    out.total = cents; out.costAll = all;
    // the ends come from the full costs, so the colors keep their meaning while the date moves
    const from = Number.isFinite(min) ? min : (Number.isFinite(lo) ? Math.min(lo, 0) : 0), to = Number.isFinite(max) ? max : (Number.isFinite(hi) ? hi : 0);
    out.min = from; out.max = to;
    const sc = scaleBy(values, { steps: COST_STEPS, min: from, max: to });
    for (const l of [...sc.legend].reverse()) if (!l.none) { const r = row('cost' + l.value, l.color, { from: l.from, to: l.to }); for (const k of l.keys) put(r, k); }
    const grey = row('grey', NONE);
    for (const k of keys) if (!colors.has(k)) put(grey, k);
  } else {
    const values = new Map(), late = [];
    for (const [k, rec] of records) {
      const f = dayOf(rec.finish) ?? dayOf(rec.start) ?? dayOf(rec.mark?.on);
      const plan = dayOf(rec.planFinish);
      if (plan !== null && plan !== undefined && (((dayOf(rec.finish) ?? -Infinity) > plan) || (day > plan && stateAt(rec, day) !== 'done'))) { late.push(k); continue; }
      if (f !== null && f !== undefined) values.set(k, f);
    }
    const sc = scaleBy(values, { steps: COST_STEPS });
    out.min = sc.min; out.max = sc.max;
    for (const l of [...sc.legend].reverse()) if (!l.none && values.size) { const r = row('date' + l.value, l.color, { from: l.from, to: l.to }); for (const k of l.keys) put(r, k); }
    if (late.length) { const r = row('late', LATE_COLOR); for (const k of late) put(r, k); }
  }
  return out;
}

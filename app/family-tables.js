/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-tables.js — a family's size tables and the lookup that drives a parameter from a row. No DOM:
 * bin/test-bimcraft.mjs --families runs tools/bimcraft-test/family-tables-test.mjs in Node.
 *
 *   table   { name, columns: [{ key, kind: number | length | words }], rows: [[cell…]…], keys?: [column] }   length cells in mm, empty = null / ''
 *   tableKeys(fam, table) → the columns that pick a row (the parameter lookups' keys, else the ones remembered on the table) | null
 *   formulaLookup(fam, table call of a formula, isWordName) → how a lookup() of expr.js reads its table, or why it cannot (MW.1487)
 *   lookup  { table, read: column, keys: [{ col, param }], match: exact | lower | higher | between }  (on a parameter)
 *
 *   cleanTables(raw) → tables (untrusted input; limits TABLE_LIMITS)
 *   findTable(tables, name) / findColumn(table, key) (case does not matter)
 *   lookup(table, { read, keys: [{ col, value }], match }) → { ok, value } | { ok: false, why, vars }
 *       Every key but the last matches exactly. The last one matches as `match` says: lower = the row with the largest key
 *       not above the value, higher = the smallest not below it, between = a straight line between the two rows around
 *       it (never beyond the first or the last row). Words always match exactly. Of two equal rows the first wins.
 *   tableFromText(text, { units, params }) → { ok, table } | { ok: false, errors }    pasted cells or a CSV file; first row = column names
 *   tableToCsv(table) → text      convertColumn(table, col, kind, units) → { ok, table } | { ok: false, error }
 *   typesFromTable(fam, table) → [{ name, values }]      mergeTypes(sizes, made, blank) → { sizes, added, updated }
 *
 * Cells are someone else's text: they are read as a number, a length or a word, never run as a formula.
 */
import { parseCsv, pastedValue, CSV_LIMITS } from './family-csv.js';
import { parseLen } from './model-units.js';

export const TABLE_LIMITS = { tables: 20, rows: 2000, cols: 30, cell: 200, name: 80, col: 40, keys: 4, value: 1e7 };
export const COLUMN_KINDS = ['number', 'length', 'words'];
export const MATCHES = ['exact', 'lower', 'higher', 'between'];

const CTRL = /[\u0000-\u001f\u007f]/g;
const text = (s, max) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
export const findTable = (tables, name) => (tables || []).find((t) => same(t.name, name)) || null;
export const findColumn = (table, key) => (table ? table.columns.findIndex((c) => same(c.key, key)) : -1);
const numberCell = (v) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) || Math.abs(Number(v)) > TABLE_LIMITS.value ? null : Number(v));

export function cleanTables(raw) {
  const out = [], names = new Set();
  for (const t of (Array.isArray(raw) ? raw : []).slice(0, TABLE_LIMITS.tables)) {
    if (!t || typeof t !== 'object') continue;
    const name = text(t.name, TABLE_LIMITS.name);
    if (!name || names.has(name.toLowerCase())) continue;
    const columns = [], seen = new Set(), from = [];
    (Array.isArray(t.columns) ? t.columns.slice(0, TABLE_LIMITS.cols) : []).forEach((c, i) => {
      const key = text(c?.key, TABLE_LIMITS.col);
      if (!key || seen.has(key.toLowerCase())) return;
      seen.add(key.toLowerCase());
      columns.push({ key, kind: COLUMN_KINDS.includes(c.kind) ? c.kind : 'words' });
      from.push(i);
    });
    if (!columns.length) continue;
    names.add(name.toLowerCase());
    const rows = (Array.isArray(t.rows) ? t.rows.slice(0, TABLE_LIMITS.rows) : []).filter(Array.isArray)
      .map((r) => columns.map((c, j) => (c.kind === 'words' ? text(r[from[j]], TABLE_LIMITS.cell) : numberCell(r[from[j]]))));
    const keys = (Array.isArray(t.keys) ? t.keys.slice(0, TABLE_LIMITS.keys) : []).map((k) => columns[findColumn({ columns }, k)]?.key).filter(Boolean);
    out.push({ name, columns, rows, ...(keys.length ? { keys: [...new Set(keys)] } : {}) });
  }
  return out;
}

// ======================================================================================================== looking a row up
/** A number as an index key: rounded well below anything a person types, so 38.1 from 1.5 in finds 38.1. */
const numKey = (v) => String(Math.round(v * 1e6) / 1e6);
const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
/** One index per table and choice of key columns, made once: exact keys → rows, the last numeric key sorted for a binary search. */
const INDEX = new WeakMap();
function indexOf(table, cols) {
  let per = INDEX.get(table);
  if (!per) INDEX.set(table, (per = new Map()));
  const sig = cols.join(',') + ':' + table.rows.length;
  let ix = per.get(sig);
  if (ix) return ix;
  const last = cols[cols.length - 1], sorted = table.columns[last].kind !== 'words';
  ix = new Map();
  table.rows.forEach((row, n) => {
    if (cols.some((c) => row[c] === null || row[c] === '')) return;
    const head = cols.slice(0, -1).map((c) => (table.columns[c].kind === 'words' ? row[c] : numKey(row[c])));
    const k = JSON.stringify(sorted ? head : [...head, row[last]]);
    if (!ix.has(k)) ix.set(k, []);
    ix.get(k).push({ v: row[last], n });
  });
  if (sorted) for (const list of ix.values()) list.sort((a, b) => a.v - b.v || a.n - b.n);
  per.set(sig, ix);
  return ix;
}

export function lookup(table, { read, keys, match = 'exact' } = {}) {
  const no = (why, vars = {}) => ({ ok: false, why, vars });
  if (!table) return no('notable');
  const rc = findColumn(table, read);
  if (rc < 0) return no('nocolumn', { column: read });
  const cols = (keys || []).map((k) => findColumn(table, k.col));
  if (!cols.length || cols.some((c) => c < 0)) return no('nocolumn', { column: (keys || [])[cols.findIndex((c) => c < 0)]?.col || '' });
  if (!table.rows.length) return no('empty');
  const isWord = (c) => table.columns[c].kind === 'words';
  const values = keys.map((k, i) => (isWord(cols[i]) ? text(k.value, TABLE_LIMITS.cell) : numberCell(k.value)));
  if (values.some((v) => v === null)) return no('norow');
  const last = cols.length - 1, lc = cols[last], x = values[last];
  const ix = indexOf(table, cols);
  const head = values.slice(0, -1).map((v, i) => (isWord(cols[i]) ? v : numKey(v)));
  const list = ix.get(JSON.stringify(isWord(lc) ? [...head, x] : head));
  if (!list) return no('norow');
  const at = (n) => {
    const v = table.rows[n][rc];
    return v === null || v === '' ? no('blank', { column: table.columns[rc].key }) : { ok: true, value: v, row: n };
  };
  if (isWord(lc)) return at(list[0].n);
  // the first entry not below x (a hair of tolerance)
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].v < x && !close(list[m].v, x)) lo = m + 1; else hi = m; }
  const hit = lo < list.length && close(list[lo].v, x) ? list[lo] : null;
  if (hit) return at(hit.n);
  if (match === 'exact') return no('norow');
  if (match === 'higher') return lo < list.length ? at(list[lo].n) : no('above');
  if (match === 'lower') {
    if (!lo) return no('below');
    let k = lo - 1;
    while (k > 0 && list[k - 1].v === list[k].v) k--;   // of equal rows the first
    return at(list[k].n);
  }
  if (!lo) return no('below');
  if (lo >= list.length) return no('above');
  if (isWord(rc)) return no('words', { column: table.columns[rc].key });
  let k = lo - 1;
  while (k > 0 && list[k - 1].v === list[k].v) k--;
  const a = at(list[k].n), b = at(list[lo].n);
  if (!a.ok) return a;
  if (!b.ok) return b;
  const f = (x - list[k].v) / (list[lo].v - list[k].v);
  return { ok: true, value: a.value + (b.value - a.value) * f, row: list[k].n };
}

// ======================================================================================================== from a formula
/** The columns that pick a row of a table: the most keys any parameter lookup of it uses, else those remembered on it; else null. */
export function tableKeys(fam, table) {
  let best = null;
  for (const p of fam.params || []) if (p.lookup && same(p.lookup.table, table.name) && p.lookup.keys.length > (best?.length || 0)) best = p.lookup.keys.map((k) => k.col);
  best = best || table.keys || null;
  return best && best.every((k) => findColumn(table, k) >= 0) ? best : null;
}

/**
 * A formula's lookup (expr.js node) against the family's tables. `isWord(name)` says a parameter holds words. With no known key
 * columns the table's first columns are the keys, as many as the formula gives.
 * → { ok: true, table, read, cols: [key column], keys: [nodes], match } | { ok: false, error: { key, fill } }
 */
export function formulaLookup(fam, node, isWord = () => false) {
  const no = (why, fill) => ({ ok: false, error: { key: 'expr.lookup.' + why, fill } });
  const table = findTable(fam.tables, node.table.v);
  if (!table) return no('table', { table: node.table.v });
  const rc = findColumn(table, node.column.v);
  if (rc < 0) return no('column', { table: table.name, column: node.column.v });
  if (table.columns[rc].kind === 'words') return no('readwords', { column: table.columns[rc].key });
  const known = tableKeys(fam, table);
  let keys = node.keys, match = 'exact';
  const tail = keys.length > 1 ? keys[keys.length - 1] : null;
  const isMatch = tail?.k === 'str' && MATCHES.includes(tail.v.toLowerCase());
  if (known ? keys.length === known.length + 1 && tail?.k === 'str' : isMatch) {
    if (!isMatch) return no('match', { word: tail.v, matches: MATCHES.join(', ') });
    match = tail.v.toLowerCase();
    keys = keys.slice(0, -1);
  }
  const fillKeys = { table: table.name, keys: (known || []).join(', ') };
  if (known && keys.length < known.length) return no('fewkeys', fillKeys);
  if (known && keys.length > known.length) return no('manykeys', fillKeys);
  if (keys.length > Math.min(TABLE_LIMITS.keys, table.columns.length)) return no('manykeys', { table: table.name, keys: table.columns.slice(0, TABLE_LIMITS.keys).map((c) => c.key).join(', ') });
  const cols = keys.map((k, i) => table.columns[findColumn(table, known ? known[i] : table.columns[i].key)]);
  for (const [i, k] of keys.entries()) {
    const words = k.k === 'str' || (k.k === 'var' && isWord(k.name));
    if (words !== (cols[i].kind === 'words')) return no(words ? 'keynumber' : 'keywords', { column: cols[i].key });
  }
  return { ok: true, table, read: table.columns[rc].key, cols, keys, match };
}

// ======================================================================================================== from and to text
const NUMBER = /^[-+]?(\d+([.,]\d*)?|[.,]\d+)(e[-+]?\d+)?$/i;
const norm = (s) => String(s ?? '').trim().toLowerCase();
/** A decimal comma ("48,3", "48,3 mm") read as the point the Types paste also takes. */
const point = (c) => c.replace(/^([-+]?\d+),(\d+)(?=\s*[a-z"']*$)/i, '$1.$2');

/** A column's kind from its name and cells: a parameter of the same name decides; a word makes words; a unit makes a length; of
 *  plain numbers the first column is a number (it usually names the size), the others lengths. */
function guessKind(key, cells, i, params, units) {
  const filled = cells.filter((c) => c !== '');
  const p = (params || []).find((q) => norm(q.key) === norm(key) || (q.label && norm(q.label) === norm(key)));
  const lengths = filled.every((c) => Number.isFinite(pastedValue({ kind: 'length' }, point(c), units) ?? NaN));
  if (p && p.kind === 'length' && lengths) return 'length';
  const numbers = filled.every((c) => NUMBER.test(c));
  if (p && ['number', 'integer', 'angle', 'yesno', 'pen'].includes(p.kind) && numbers) return 'number';
  if (numbers) return i && filled.length ? 'length' : 'number';
  return lengths ? 'length' : 'words';
}
const readCell = (kind, cell, units) => {
  if (kind === 'words') return { value: text(cell, TABLE_LIMITS.cell) };
  if (cell === '') return { value: null };
  const v = pastedValue({ kind: kind === 'length' ? 'length' : 'number' }, point(cell), units);
  return v === null ? { bad: true } : { value: v };
};

export function tableFromText(source, { units = 'mm', params = [], name = '' } = {}) {
  const refuse = (key, fill = {}) => ({ ok: false, errors: [{ key, fill }] });
  const src = String(source ?? '');
  if (src.length > CSV_LIMITS.bytes) return refuse('fam.err.pastebig', { n: Math.round(CSV_LIMITS.bytes / 1024) });
  const rows = parseCsv(src, src.includes('\t') ? '\t' : null).rows.map((r) => r.map((c) => String(c).trim()));
  if (rows.length < 1 || !rows[0].some((c) => c !== '')) return refuse('fam.err.pasteempty');
  const header = rows[0];
  while (header.length && header[header.length - 1] === '') header.pop();
  if (header.length > TABLE_LIMITS.cols) return refuse('fam.err.table.cols', { n: TABLE_LIMITS.cols });
  const body = rows.slice(1);
  if (body.length > TABLE_LIMITS.rows) return refuse('fam.err.table.rows', { n: TABLE_LIMITS.rows });
  const seen = new Set(), columns = [];
  for (const h of header) {
    const key = text(h, TABLE_LIMITS.col);
    if (!key || seen.has(key.toLowerCase())) return refuse('fam.err.table.header', { column: key });
    seen.add(key.toLowerCase());
    columns.push({ key });
  }
  columns.forEach((c, i) => { c.kind = guessKind(c.key, body.map((r) => r[i] || ''), i, params, units); });
  const out = [], errors = [];
  body.forEach((r, k) => {
    out.push(columns.map((c, i) => {
      const v = readCell(c.kind, r[i] || '', units);
      if (v.bad) { errors.push({ key: 'fam.err.pastevalue', fill: { line: k + 2, column: c.key, value: String(r[i]).slice(0, 40) } }); return null; }
      return v.value;
    }));
  });
  return errors.length ? { ok: false, errors } : { ok: true, table: { name: text(name, TABLE_LIMITS.name), columns, rows: out } };
}

/** A column read again as another kind: lengths are in the display unit, so 48.3 stays 48.3 of it. */
export function convertColumn(table, col, kind, units = 'mm') {
  const i = findColumn(table, col);
  if (i < 0 || !COLUMN_KINDS.includes(kind)) return { ok: false, error: { key: 'fam.err.table.nocolumn', fill: { column: col } } };
  const from = table.columns[i].kind;
  if (from === kind) return { ok: true, table };
  const unit = parseLen('1', units) || 1;
  const rows = [];
  for (const [k, r] of table.rows.entries()) {
    const v = r[i];
    let s = v === null ? '' : from === 'length' ? String(Math.round((v / unit) * 1e9) / 1e9) : String(v);
    const c = readCell(kind, s, units);
    if (c.bad) return { ok: false, error: { key: 'fam.err.pastevalue', fill: { line: k + 2, column: table.columns[i].key, value: s.slice(0, 40) } } };
    const next = r.slice(); next[i] = c.value; rows.push(next);
  }
  return { ok: true, table: { name: table.name, columns: table.columns.map((c, j) => (j === i ? { key: c.key, kind } : c)), rows } };
}

export function tableToCsv(table, { delimiter = ',' } = {}) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.]\d+)?([eE][+-]?\d+)?( ?[a-z]+)?$/.test(s)) s = "'" + s;   // a spreadsheet must not run it
    return /[",;\t\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [table.columns.map((c) => cell(c.key)).join(delimiter)];
  // lengths carry their unit, so the file reads the same whatever unit is shown when it is opened
  for (const r of table.rows) lines.push(table.columns.map((c, i) => cell(r[i] === null ? '' : c.kind === 'length' ? r[i] + ' mm' : r[i])).join(delimiter));
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

// ======================================================================================================== types from a table
/**
 * One type per row, named by the first column. A size parameter is filled from the column of the same name (or label), else from
 * the column that a lookup of this table keys it with. `params` are the family's size parameters.
 */
export function typesFromTable(fam, table, params) {
  const keyed = new Map();
  for (const p of fam.params) if (p.lookup && same(p.lookup.table, table.name)) for (const k of p.lookup.keys) if (!keyed.has(k.param)) keyed.set(k.param, k.col);
  const from = params.map((p) => {
    let i = table.columns.findIndex((c) => same(c.key, p.key) || (p.label && same(c.key, p.label)));
    if (i < 0 && keyed.has(p.key)) i = findColumn(table, keyed.get(p.key));
    return [p, i];
  }).filter(([, i]) => i >= 0);
  // rows are named by the first column; where that repeats (DN in two classes), by the cells that pick the row
  const first = table.rows.map((r) => text(r[0] === null ? '' : r[0], TABLE_LIMITS.name).toLowerCase()).filter(Boolean);
  const picks = new Set(first).size < first.length ? (tableKeys(fam, table) || []).map((k) => findColumn(table, k)) : [];
  const out = [], seen = new Set();
  for (const r of table.rows) {
    const name = text((picks.length > 1 ? picks : [0]).map((i) => r[i] ?? '').join(' '), TABLE_LIMITS.name);
    if (!name || seen.has(name.toLowerCase())) continue;
    const values = {};
    for (const [p, i] of from) {
      const v = r[i];
      if (v === null || v === '') continue;
      if (['text', 'material', 'fill'].includes(p.kind)) values[p.key] = String(v);
      else if (Number.isFinite(Number(v))) values[p.key] = Number(v);
    }
    seen.add(name.toLowerCase());
    out.push({ name, values });
  }
  return out;
}

/**
 * The made types put into the editor's table of sizes: a type of the same name is updated, none is removed. `auto(z)` says a type
 * still has the name it was given by itself, `key(values)` what makes two types the same: such a type with a row's values is that
 * row's type and takes its name. A row that would still copy another type is left out and listed in `twice`.
 */
export function mergeTypes(sizes, made, blank, { key = null, auto = () => false } = {}) {
  const out = sizes.map((z) => ({ ...z, values: { ...z.values } }));
  const taken = new Set(), twice = [];
  let added = 0, updated = 0;
  for (const m of made) {
    let z = out.find((x) => x.name && same(x.name, m.name));
    const values = { ...(z ? z.values : blank), ...m.values };
    if (!z && key) z = out.find((x) => !taken.has(x) && auto(x) && !made.some((y) => same(y.name, x.name)) && key(x.values) === key(values));
    if (key && out.some((x) => x !== z && key(x.values) === key(values))) { twice.push(m.name); continue; }
    if (z) { z.name = m.name; z.values = { ...z.values, ...m.values }; updated++; taken.add(z); }
    else { z = { guid: null, name: m.name, values, count: 0, was: null }; out.push(z); added++; taken.add(z); }
  }
  return { sizes: out, added, updated, twice };
}

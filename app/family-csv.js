/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-csv.js — a family's sizes from a table, and back (0.7 BIM-FAM-MORE step 7, session bim-07). No DOM, no writer: bin/test-bimcraft.mjs
 * --fammore runs it in Node; family-ops.js importSizes makes the sizes, family-ui.js asks for the file.
 *
 * A table (CSV; comma, semicolon or tab; quotes round fields with the delimiter, a doubled quote inside; BOM and CRLF fine): the first row names
 * the columns. A column is a parameter's key or its label (case does not matter), or "Name" / "Size" for the size's name. Lengths are millimetres
 * unless a unit is written (1067 mm, 42 in, 3.5 ft, 1.2 m; 3'-6" does not parse); angles degrees (a unit works too); Yes / No: yes, no, true, false,
 * 1, 0, ja, sí; text, material and fill are taken as written. A parameter with no column keeps its default; a column that is no parameter is
 * listed in `notes` and ignored. At most 200 rows and 1 MB. Untrusted input: nothing here throws on bad data, it reports.
 *
 *   parseCsv(text, delimiter?) → { rows: [[cell…]…], delimiter }
 *   sizesFromCsv(fam, text, { check }) → { sizes: [{ name, values, line }], errors: [{ line, key, fill }], notes: [{ key, fill }] }
 *        check(values) → null | { key, fill }   the family's own test of one size (evaluating it); a row it refuses is an error
 *   sizesToCsv(fam, sizes, { delimiter }) → text    Name + every input parameter; formula-looking cells quoted with a leading apostrophe; BOM + CRLF
 *   pasteSizes(fam, table, text, { row, col, units, materials }) → { ok, table, pasted, notes } | { ok: false, errors: [{ key, fill }] }
 *        cells pasted into the editor's Types tab at (row, col; col 0 is the name): all or nothing, each refusal naming line and column
 */
import { literal } from './expr.js';
import { inputParams, sizeParams, sizeValues, sizeKey, isWordKind, cleanValue, FILL_KEYS, LIMITS } from './family-model.js';
import { parseLen } from './model-units.js';

// rows is read when asked: family-model.js → family-tables.js → here is a cycle, and LIMITS is not there yet while it loads
export const CSV_LIMITS = { get rows() { return LIMITS.sizes; }, bytes: 1048576, cell: 200 };
const YES = new Set(['yes', 'y', 'true', 't', '1', 'ja', 'si', 'sí', 'oui', 'on']);
const NO = new Set(['no', 'n', 'false', 'f', '0', 'nein', 'non', 'off', '']);

/** Split text into rows of cells; `delimiter` guessed from the first line when not given. */
export function parseCsv(text, delimiter = null) {
  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  if (!delimiter) {
    const first = s.split(/\r?\n/, 1)[0] || '';
    const count = (d) => { let n = 0, q = false; for (const ch of first) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; };
    delimiter = [',', ';', '\t'].map((d) => [d, count(d)]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows = [];
  let row = [], cell = '', q = false, i = 0, any = false;
  const endCell = () => { row.push(cell.length > CSV_LIMITS.cell ? cell.slice(0, CSV_LIMITS.cell) : cell); cell = ''; };
  const endRow = () => { endCell(); if (row.some((c) => c.trim() !== '') || any) rows.push(row); row = []; any = false; };
  for (; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"' && cell === '') { q = true; any = true; }
    else if (ch === delimiter) { endCell(); any = true; }
    else if (ch === '\r') { if (s[i + 1] === '\n') i++; endRow(); }
    else if (ch === '\n') endRow();
    else cell += ch;
  }
  if (cell !== '' || row.length) endRow();
  return { rows: rows.filter((r) => r.some((c) => c.trim() !== '')), delimiter };
}

const norm = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** One cell as a parameter's value, or { bad: key }. */
function cellValue(p, raw) {
  const t = String(raw ?? '').trim();
  if (isWordKind(p.kind)) return { value: cleanValue(p.kind, t === '' ? p.value : t) };
  if (p.kind === 'yesno') { const k = norm(t); if (YES.has(k)) return { value: 1 }; if (NO.has(k)) return { value: 0 }; return { bad: 'fam.err.csvvalue' }; }
  if (t === '') return { value: p.value };
  const plain = Number(t.replace(',', '.'));
  const n = /^[-+]?\d*[.,]?\d+(e[-+]?\d+)?$/i.test(t) ? plain : literal(t.replace(',', '.').replace(/^([-+]?[\d.]+)\s+([A-Za-z°"']+)$/, '$1$2'));   // a space between the number and its unit is fine
  if (n === null || !Number.isFinite(n) || Math.abs(n) > LIMITS.value) return { bad: 'fam.err.csvvalue' };
  return { value: cleanValue(p.kind, n) };
}

export function sizesFromCsv(fam, text, { check = null } = {}) {
  const src = String(text ?? '');
  if (src.length > CSV_LIMITS.bytes) return { sizes: [], errors: [{ line: 0, key: 'fam.err.csvbig', fill: { n: Math.round(CSV_LIMITS.bytes / 1024) } }], notes: [] };
  return sizesFromRows(fam, parseCsv(src).rows, { check });
}

/**
 * The same from rows of cells already split (MW.1339: a spreadsheet's sheet). firstNames: a first column that names no parameter
 * holds the sizes' names, whatever its heading. Numbers and true / false are read as their text.
 */
export function sizesFromRows(fam, table, { check = null, firstNames = false } = {}) {
  const out = { sizes: [], errors: [], notes: [] };
  const rows = table.map((r) => r.map((c) => String(c ?? '').slice(0, CSV_LIMITS.cell))).filter((r) => r.some((c) => c.trim() !== ''));
  if (rows.length < 2) { out.errors.push({ line: 0, key: 'fam.err.csvempty', fill: {} }); return out; }
  const params = inputParams(fam), header = rows[0].map(norm);
  const col = new Map();   // column index → parameter
  let nameCol = -1;
  if (firstNames && header.length && !params.some((x) => norm(x.key) === header[0] || (x.label && norm(x.label) === header[0]))) nameCol = 0;
  header.forEach((h, i) => {
    if (h === '' || (firstNames && i === 0 && nameCol === 0)) return;
    const p = params.find((x) => norm(x.key) === h || (x.label && norm(x.label) === h));
    if (p && ![...col.values()].includes(p)) col.set(i, p);
    else if ((h === 'name' || h === 'size') && nameCol < 0) nameCol = i;
    else out.notes.push({ key: 'fam.csv.ignored', fill: { column: rows[0][i].slice(0, 40) } });
  });
  if (!col.size) { out.errors.push({ line: 1, key: 'fam.err.csvcols', fill: {} }); return out; }
  const seen = new Set();
  const body = rows.slice(1);
  if (body.length > CSV_LIMITS.rows) { out.errors.push({ line: 0, key: 'fam.err.csvrows', fill: { n: CSV_LIMITS.rows } }); }
  body.slice(0, CSV_LIMITS.rows).forEach((r, k) => {
    const line = k + 2, values = {};
    let failed = false;
    for (const [i, p] of col) {
      const c = cellValue(p, r[i]);
      if (c.bad) { out.errors.push({ line, key: c.bad, fill: { line, column: p.label || p.key, value: String(r[i] ?? '').slice(0, 40) } }); failed = true; } else values[p.key] = c.value;
    }
    if (failed) return;
    const sv = sizeValues(fam, values), key = sizeKey(fam, sv);
    if (seen.has(key)) { out.notes.push({ key: 'fam.csv.duplicate', fill: { line } }); return; }
    const bad = check ? check(sv) : null;
    if (bad) { out.errors.push({ line, key: 'fam.err.csvrow', fill: { line, why: bad.key, ...bad.fill } }); return; }
    seen.add(key);
    const name = nameCol >= 0 ? String(r[nameCol] ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : '';
    out.sizes.push({ name, values: sv, line });
  });
  return out;
}

/** One pasted cell as the parameter's value, or null when it does not read. Lengths without a unit are in the model's unit. */
export function pastedValue(p, t, units, materials = []) {
  if (p.kind === 'text') return cleanValue('text', t);
  if (p.kind === 'material') { const hit = materials.find(([id, name]) => id === t || norm(name) === norm(t)); return hit ? cleanValue('material', hit[0]) || null : null; }
  if (p.kind === 'fill') return FILL_KEYS.includes(norm(t)) ? norm(t) : null;
  if (p.kind === 'yesno') { const k = norm(t); return YES.has(k) ? 1 : NO.has(k) ? 0 : null; }
  const n = p.kind === 'length' ? parseLen(t, units, { math: false }) : /^[-+]?\d*[.,]?\d+(e[-+]?\d+)?$/i.test(t) ? Number(t.replace(',', '.')) : literal(t.replace(',', '.').replace(/^([-+]?[\d.]+)\s+([A-Za-z°"']+)$/, '$1$2'));
  return n === null || !Number.isFinite(n) || Math.abs(n) > LIMITS.value ? null : cleanValue(p.kind, n);
}

/**
 * Cells copied from a spreadsheet (or typed as CSV) put into a table of sizes [{ name, values, … }] from the cell (row, col),
 * col 0 the name and col i the i-th size parameter. A first row that names parameters says which columns the cells are. An
 * empty cell leaves what is there. Rows past the end are added. Untrusted text: the same limits as a CSV file; the input
 * table is not changed.
 */
export function pasteSizes(fam, table, text, { row = table.length, col = 0, units = 'mm', materials = [] } = {}) {
  const refuse = (key, fill = {}) => ({ ok: false, errors: [{ key, fill }] });
  const src = String(text ?? '');
  if (src.length > CSV_LIMITS.bytes) return refuse('fam.err.pastebig', { n: Math.round(CSV_LIMITS.bytes / 1024) });
  const rows = parseCsv(src, src.includes('\t') ? '\t' : null).rows;
  if (!rows.length) return refuse('fam.err.pasteempty');
  // the line of the pasted text each row came from (blank lines are left out of `rows`)
  const lines = src.split(/\r\n|\r|\n/).map((l, i) => (/[^\s,;"]/.test(l) ? i + 1 : 0)).filter(Boolean);
  const lineOf = (k) => (lines.length === rows.length ? lines[k] : k + 1);
  const params = sizeParams(fam), columns = [null, ...params];   // null: the name
  const paramOf = (h) => params.find((p) => norm(p.key) === h || (p.label && norm(p.label) === h));
  const first = rows[0].map(norm);
  const header = first.some((h) => paramOf(h)) && !first.some((h) => h !== '' && Number.isFinite(parseLen(h, units, { math: false })));
  const notes = [];
  let map;   // cell index → column index (null: ignored)
  if (header) {
    const taken = new Set();
    map = first.map((h, i) => {
      const p = paramOf(h), c = p ? columns.indexOf(p) : h === 'name' || h === 'size' ? 0 : -1;
      if (c >= 0 && !taken.has(c)) { taken.add(c); return c; }
      if (h !== '') notes.push({ key: 'fam.ed.types.ignored', fill: { column: rows[0][i].slice(0, 40) } });
      return null;
    });
  }
  const body = header ? rows.slice(1) : rows;
  if (!body.length) return refuse('fam.err.pasteempty');
  const at = Math.min(Math.max(0, row), table.length);
  if (Math.max(table.length, at + body.length) > CSV_LIMITS.rows) return refuse('fam.err.pasterows', { n: CSV_LIMITS.rows });
  const out = table.map((z) => ({ ...z, values: { ...z.values } })), errors = [];
  body.forEach((cells, k) => {
    const line = lineOf(header ? k + 1 : k);
    let z = out[at + k];
    if (!z) { z = { guid: null, name: '', values: sizeValues(fam, {}), count: 0, was: null }; out.push(z); }
    cells.forEach((raw, i) => {
      const cell = String(raw ?? '').trim();
      if (cell === '') return;
      const c = header ? map[i] ?? null : col + i;
      if (c === null) return;
      if (c >= columns.length) { errors.push({ key: 'fam.err.pastewide', fill: { line } }); return; }
      const p = columns[c];
      if (!p) { z.name = cell.replace(/\s+/g, ' ').slice(0, LIMITS.name); return; }
      const v = pastedValue(p, cell, units, materials);
      if (v === null) errors.push({ key: 'fam.err.pastevalue', fill: { line, column: p.label || p.key, value: cell.slice(0, 40) } });
      else z.values[p.key] = v;
    });
  });
  if (header && !map.some((c) => c > 0)) return refuse('fam.err.csvcols');
  return errors.length ? { ok: false, errors } : { ok: true, table: out, pasted: body.length, notes };
}

/** The sizes as a table: Name and every input parameter (lengths and the rest in millimetres, degrees, 1 / 0). */
export function sizesToCsv(fam, sizes, { delimiter = ',' } = {}) {
  const params = inputParams(fam);
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s;   // a cell a spreadsheet would run as a formula is kept as text
    return /[",;\t\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [['Name', ...params.map((p) => p.label || p.key)].map(cell).join(delimiter)];
  for (const z of sizes) {
    const v = sizeValues(fam, z.values);
    lines.push([z.name || '', ...params.map((p) => (p.kind === 'yesno' ? (v[p.key] ? 'Yes' : 'No') : v[p.key]))].map(cell).join(delimiter));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

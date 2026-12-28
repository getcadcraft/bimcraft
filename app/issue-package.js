/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-package.js: the issue package (MW.888): one zip a recipient can file for a recorded issue. No DOM:
 * tools/bimcraft-test/issue-package-test.mjs runs it in Node.
 *
 *   00-cover.txt        project, revision, purpose, date, to whom, sheets and counts
 *   01-model.ifc        the model as issued (the kept copies of earlier issues are left out of it)
 *   02-sheets.pdf       the sheets of the issue, in order (left out when the issue has none)
 *   03-elements.csv     one row an element: GlobalId, IFC class, name, type, level and the quantity sets' values
 *   03-elements.parquet the same rows and columns as a Parquet file (parquet-write.js), and 04-quantities.parquet likewise
 *   04-quantities.csv   the quantity totals, grouped and added up as the Quantity totals panel does
 *   05-changes.csv/.txt what changed since the model of the issue before (or why that cannot be said)
 *
 * The zip itself is bcf.js zip(); the list goes through the one packager (permit-package.js packageEntries).
 *
 * The model of an issue is kept inside the IFC (property set CadCraft_Issues, Model_<id>, Sheets_<id>, Pack_<id>) so the
 * package can be built again and the next issue can be compared with it: packKept() / unpackKept(), and stripKept() takes
 * every kept copy out of an IFC before it is kept or sent, so copies never nest.
 */
import { packageEntries } from './permit-package.js';
import { compareModels, compareCsv, compareWords } from './ifc-compare.js';
import { totals, totalsTable, quantityFields, tableCsv } from './ifc-qto.js';
import { parquetTable } from './parquet-write.js';

export const NAMES = { cover: '00-cover.txt', ifc: '01-model.ifc', sheets: '02-sheets.pdf', elements: '03-elements.csv', elementsPq: '03-elements.parquet', quantities: '04-quantities.csv', quantitiesPq: '04-quantities.parquet', changes: '05-changes.csv', words: '05-changes.txt' };
export const KEEP_MARK = 'ccissuemodel:';
export const KEEP_LIMIT = 48 * 1024 * 1024;   // the most one kept copy may take inside the model file (compressed, as text)
const BOM = '﻿';
const enc = (s) => new TextEncoder().encode(s);

// ---- the kept copies
const pipe = async (bytes, Stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer());
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (text) => { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
/** bytes → the text kept in the IFC (compressed). */
export const packKept = async (bytes) => KEEP_MARK + toBase64(await pipe(bytes, CompressionStream));
/** The kept text → bytes, or null when there is none or it cannot be read. */
export async function unpackKept(text) {
  const s = String(text || '');
  if (!s.startsWith(KEEP_MARK)) return null;
  try { return await pipe(fromBase64(s.slice(KEEP_MARK.length)), DecompressionStream); } catch (e) { return null; }
}
const find = (bytes, needle, from) => {
  for (let i = bytes.indexOf(needle[0], from); i >= 0; i = bytes.indexOf(needle[0], i + 1)) {
    let k = 1;
    while (k < needle.length && bytes[i + k] === needle[k]) k++;
    if (k === needle.length) return i;
  }
  return -1;
};
/** An IFC's bytes with every kept copy emptied (the string stays, as ''). */
export function stripKept(bytes) {
  const mark = enc("'" + KEEP_MARK), parts = [];
  let at = 0, total = 0;
  for (let i = find(bytes, mark, 0); i >= 0; i = find(bytes, mark, at)) {
    const end = bytes.indexOf(39, i + 1);   // the closing quote: base64 has none inside
    if (end < 0) break;
    parts.push(bytes.subarray(at, i + 1)); total += i + 1 - at;
    at = end;
  }
  if (!parts.length) return bytes;
  parts.push(bytes.subarray(at)); total += bytes.length - at;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ---- the element list
const QSET = /^Qto_|BaseQuantities/i;
const KIND_TYPES = { IFCQUANTITYLENGTH: 'length', IFCQUANTITYAREA: 'area', IFCQUANTITYVOLUME: 'volume', IFCQUANTITYWEIGHT: 'mass' };
/** quantity name → 'length' | 'area' | 'volume' | 'mass', from the file's own quantity lines. */
export function quantityKinds(api, mid) {
  const out = new Map();
  for (const [name, kind] of Object.entries(KIND_TYPES)) {
    const v = api.GetLineIDsWithType(mid, api.GetTypeCodeFromName(name), true);
    for (let i = 0; i < v.size(); i++) {
      const l = api.GetLine(mid, v.get(i), false), n = l?.Name?.value ?? l?.Name;
      if (n) out.set(String(n), kind);
    }
  }
  return out;
}
/** A column header for a field: 'Set.Name (unit)'. */
export function fieldHeader(ix, id, { label = (f) => f.id, kinds = new Map(), units = {} } = {}) {
  const f = ix.fields.find((x) => x.id === id);
  if (!f) return id;
  const unit = f.kind === 'number' ? units[kinds.get(f.label)] : '';
  return (f.group ? f.group + '.' + f.label : label(f)) + (unit ? ' (' + unit + ')' : '');
}
/** The quantity totals the panel shows when it has not been set up: by class, the first three quantity-set fields. */
export const defaultGrouping = (ix) => ({ groupBy: ['cls'], sum: quantityFields(ix).filter((f) => QSET.test(f.group)).slice(0, 3).map((f) => f.id) });

export function elementsTable(ix, { words, header }) {
  const cols = quantityFields(ix).filter((f) => QSET.test(f.group)).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map((f) => f.id);
  const base = ['guid', 'cls', 'name', 'type', 'storey'];
  const rows = ix.ids.map((id) => [...base, ...cols].map((f) => ix.value(f, id) ?? ''));
  rows.sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'en') || String(a[2]).localeCompare(String(b[2]), 'en', { numeric: true }) || String(a[0]).localeCompare(String(b[0]), 'en'));
  return { head: ['GlobalId', words.cls, words.name, words.type, words.level, ...cols.map(header)], rows };   // i18n-ignore: an IFC attribute name
}
export function elementsCsv(ix, words) {
  const t = elementsTable(ix, words);
  return tableCsv(t.head, t.rows);
}

export function quantitiesTable(ix, grouping, { words, header }) {
  const has = (id) => ix.fields.some((f) => f.id === id);
  const g = grouping || defaultGrouping(ix);
  const res = totals(ix, { groupBy: (g.groupBy || ['cls']).filter(has), sum: (g.sum || []).filter(has) });
  return { ...totalsTable(res, { label: header, countLabel: words.count, totalLabel: words.total, leftOut: words.leftOut }), groups: res.groupBy.length };
}
export function quantitiesCsv(ix, grouping, words) {
  const t = quantitiesTable(ix, grouping, words);
  return tableCsv(t.head, t.rows);
}

// ---- what changed
/**
 * side = { ix, model, matrix } (ifc-compare.js). prev = the side of the issue before, or null; prevCode = that issue's revision
 * ('' when this is the first issue). → { csv, text, counts: { added, removed, changed } | null }
 */
export function changesFiles(side, { prev = null, prevCode = '', code = '', words, label, fmtLen = (m) => String(m) }) {
  if (!prev) {
    const said = prevCode ? words.notKept(prevCode) : words.first;
    return { csv: tableCsv([words.csv.change], [[said]]), text: said + '\n', counts: null };
  }
  const res = compareModels(prev, side);
  const at = (s, k) => { const x = s === 'a' ? prev : side; return { x, id: k - x.ix.keyBase }; };
  const name = (s, k) => { const { x, id } = at(s, k); return x.ix.value('name', id) || String(x.ix.value('cls', id) || '').replace(/^Ifc/, '') + ' #' + id; };
  const guid = (s, k) => { const { x, id } = at(s, k); return x.ix.value('guid', id) || ''; };
  const fieldLabel = (id) => { const f = side.ix.fields.find((x) => x.id === id) || prev.ix.fields.find((x) => x.id === id); return f ? (f.group ? f.group + '.' + f.label : label(f)) : id; };
  const csv = compareCsv(res, { name, guid, label: fieldLabel, words: words.csv });
  const say = { ...words.say, moved: (v) => words.say.moved({ ...v, d: fmtLen(v.d) }) };
  const w = compareWords(res, { name, label: fieldLabel, say, max: Infinity });
  const counts = { added: res.added.length, removed: res.removed.length, changed: res.changed.length };
  return { csv, text: words.head(prevCode, code, counts) + '\n' + w.lines.map((l) => '- ' + l).join('\n') + (w.lines.length ? '\n' : ''), counts };
}

// ---- the package
/** cover = [[label, value]…], sheets = ['A-501 Ground floor'…], notes = [line…] */
export function coverText({ title, rows, sheetsTitle, sheets, notes }) {
  return [title, '', ...rows.filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => k + ': ' + String(v).replace(/\r?\n/g, ' ')), '',
    ...(sheets.length ? [sheetsTitle, ...sheets.map((s) => '- ' + s), ''] : []), ...notes.filter(Boolean), ''].join('\r\n');
}

/**
 * The file list, built a step at a time (`step(i, n)` is awaited between files, so a large model keeps the page alive).
 *   side / prev = { ix, model, matrix }; pdf = Uint8Array | null; grouping = { groupBy, sum } | null
 *   cover = { title, rows, sheetsTitle, sheets, notes } (the element, change and file counts are added here)
 *   words = { cls, name, type, level, count, total, leftOut, first, notKept(code), head(a, b, counts), say, csv, elements, changes, noChanges, parquet }
 *   → { files: [{ name, data }], elements, counts }
 */
export async function buildIssuePackage({ ifc, pdf = null, side, prev = null, prevCode = '', code = '', grouping = null, cover, words, label = (f) => f.id, kinds = new Map(), units = {}, fmtLen, step = () => {} }) {
  const header = (id) => fieldHeader(side.ix, id, { label, kinds, units });
  const n = 4;
  await step(0, n);
  const el = elementsTable(side.ix, { words, header });
  const elements = tableCsv(el.head, el.rows), elementsPq = parquetTable(el.head, el.rows, { textColumns: [0, 1, 2, 3, 4] });
  await step(1, n);
  const qt = quantitiesTable(side.ix, grouping, { words, header });
  const quantities = tableCsv(qt.head, qt.rows), quantitiesPq = parquetTable(qt.head, qt.rows, { textColumns: [...Array(qt.groups).keys()] });
  await step(2, n);
  const ch = changesFiles(side, { prev, prevCode, code, words, label, fmtLen });
  await step(3, n);
  const rows = [...cover.rows, [words.elements, side.ix.ids.length], [words.changes, ch.counts ? words.counts(ch.counts) : prevCode ? words.notKept(prevCode) : words.first]];
  const text = coverText({ ...cover, rows, notes: [...cover.notes, words.parquet] });
  const files = packageEntries([
    { name: NAMES.cover, data: text },
    { name: NAMES.ifc, data: ifc },
    pdf ? { name: NAMES.sheets, data: pdf } : null,
    { name: NAMES.elements, data: BOM + elements },
    { name: NAMES.elementsPq, data: elementsPq },
    { name: NAMES.quantities, data: BOM + quantities },
    { name: NAMES.quantitiesPq, data: quantitiesPq },
    { name: NAMES.changes, data: BOM + ch.csv },
    { name: NAMES.words, data: ch.text },
  ]);
  await step(n, n);
  return { files, elements: side.ix.ids.length, counts: ch.counts };
}

// SPDX-License-Identifier: Apache-2.0
/* i18n-ignore-file: file-format code. Every string here is an element or attribute name of the file, or a code; what a person reads
   comes from family-ui.js through t('fam.ods.*'). */
// An OpenDocument spreadsheet (.ods) read into sheets of rows (MW.1339): our own reader of the published format. DOM-free.
// The file is a zip; content.xml holds office:spreadsheet > table:table > table:table-row > table:table-cell. A cell's stored
// value is taken (a formula's last result), numbers as numbers. Repeated cells and rows are expanded only up to the last one
// with something in it (an empty run can be a million long). The file is untrusted: bounded sizes, refusals are codes.
import { ZipIndex } from './bundle/read.js';
import { parseXml } from './interop/xml.js';

export const ODS_LIMITS = { bytes: 16 * 1024 * 1024, content: 24 * 1024 * 1024, rows: 2000, cols: 256, cells: 100000, sheets: 100, text: 2000 };
const MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const fail = (code) => ({ ok: false, error: code });
const tooBig = () => Object.assign(new Error('toobig'), { code: 'toobig' });

// spans and links are unwrapped and the space elements written out, so a cell's text keeps its order
const flatten = (xml) => xml
  .replace(/<\/?text:(?:span|a)(?=[\s/>])[^>]*>/g, '')
  .replace(/<text:s(?=[\s/>])([^>]*?)\/?>(?:<\/text:s>)?/g, (m, a) => ' '.repeat(Math.min(200, Number(/text:c\s*=\s*["'](\d+)/.exec(a)?.[1]) || 1)))
  .replace(/<text:(?:tab|line-break)(?=[\s/>])[^>]*>(?:<\/text:(?:tab|line-break)>)?/g, ' ');

const repeat = (node, name) => { const n = Number(node.attrs[name]); return Number.isInteger(n) && n > 1 ? Math.min(n, 1e7) : 1; };

/** A cell's value: a number, true / false, or text ('' when empty). */
function cellValue(c) {
  if (c.tag !== 'table:table-cell') return '';   // the hidden part of a merged cell
  const a = c.attrs, type = a['office:value-type'];
  if (type === 'float' || type === 'percentage' || type === 'currency') { const n = Number(a['office:value']); if (a['office:value'] !== undefined && Number.isFinite(n)) return n; }
  if (type === 'boolean') return a['office:boolean-value'] === 'true';
  if (type === 'date' && a['office:date-value']) return a['office:date-value'];
  if (type === 'time' && a['office:time-value']) return a['office:time-value'];
  const text = a['office:string-value'] ?? c.children.filter((x) => x.tag === 'text:p').map((x) => x.text).join(' ');
  return text.slice(0, ODS_LIMITS.text);
}

/** Every table:table-row of a table, through the header and group wrappers. */
function rowsOf(node, out = []) {
  for (const c of node.children) {
    if (c.tag === 'table:table-row') out.push(c);
    else if (c.tag === 'table:table-header-rows' || c.tag === 'table:table-row-group' || c.tag === 'table:table-rows') rowsOf(c, out);
  }
  return out;
}

function sheetRows(table, budget) {
  const rows = [];
  let emptyRows = 0;
  for (const tr of rowsOf(table)) {
    const row = [];
    let empty = 0;
    for (const c of tr.children) {
      if (c.tag !== 'table:table-cell' && c.tag !== 'table:covered-table-cell') continue;
      const v = cellValue(c), n = repeat(c, 'table:number-columns-repeated');
      if (v === '') { empty += n; continue; }
      if (row.length + empty + n > ODS_LIMITS.cols) throw tooBig();
      for (; empty > 0; empty--) row.push('');
      for (let i = 0; i < n; i++) row.push(v);
    }
    const times = repeat(tr, 'table:number-rows-repeated');
    if (!row.length) { emptyRows += times; continue; }
    if (rows.length + emptyRows + times > ODS_LIMITS.rows || (budget.cells -= row.length * times) < 0) throw tooBig();
    for (; emptyRows > 0; emptyRows--) rows.push([]);
    for (let i = 0; i < times; i++) rows.push([...row]);
  }
  return rows;
}

/** The file (a File, Blob or Uint8Array) → { ok, sheets: [{ name, rows: [[cell]] }] } or { ok: false, error: notzip | notods | encrypted | damaged | toobig }. */
export async function readOds(input) {
  if (((input?.size ?? input?.length) || 0) > ODS_LIMITS.bytes) return fail('toobig');
  try {
    const zip = await ZipIndex.open(input);
    const manifest = zip.has('META-INF/manifest.xml') ? await zip.text('META-INF/manifest.xml', { max: ODS_LIMITS.content }) : '';
    if (/<(?:[\w-]+:)?encryption-data[\s/>]/.test(manifest)) return fail('encrypted');
    if (zip.has('mimetype') && !(await zip.text('mimetype', { max: 200 })).trim().startsWith(MIME)) return fail('notods');
    if (!zip.has('content.xml')) return fail('notods');
    const root = parseXml(flatten(await zip.text('content.xml', { max: ODS_LIMITS.content })), { maxBytes: 2 * ODS_LIMITS.content });
    const sheet = root.children.find((c) => c.tag === 'office:body')?.children.find((c) => c.tag === 'office:spreadsheet');
    if (!sheet) return fail('notods');
    const budget = { cells: ODS_LIMITS.cells };
    const tables = sheet.children.filter((c) => c.tag === 'table:table');
    if (tables.length > ODS_LIMITS.sheets) return fail('toobig');
    return { ok: true, sheets: tables.map((t, i) => ({ name: (t.attrs['table:name'] || String(i + 1)).slice(0, 100), rows: sheetRows(t, budget) })) };
  } catch (e) {
    if (e.code === 'notzip') return fail('notzip');
    if (e.code === 'encrypted') return fail('encrypted');
    if (e.code === 'toobig' || e.code === 'toolarge' || e.code === 'too_big' || e.code === 'too_many') return fail('toobig');
    return fail('damaged');
  }
}

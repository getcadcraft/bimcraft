/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ids-report.js (MW.1608): the IDS check as a report: HTML (one file, nothing from outside), XLSX (Summary, Specifications,
 * Failures) and PDF (lib/report's docPdf, with a font embedded when the text needs one). Built from the check result, not from
 * Problems (which is capped). Pure: the words come in as w(key, fill); checked in tools/bimcraft-test/checks-test.mjs.
 */
import { writeXlsx } from './tables/xlsx.js';

/** PDF only: failing rows per specification; the rest are named in a line and are in the XLSX. */
export const PDF_ROWS = 20000;
const PDF_BLOCK = 1000;   // a table's column widths are measured over all its rows: large tables are split

const INFO = ['version', 'author', 'date', 'description', 'purpose', 'milestone', 'copyright'];

/** result + the filtered groups (ids-view filterRows; null = everything) → the report's content, the same for all three formats. */
export function reportData({ result, groups, filter = null, info = {}, model = '', file = '', today = new Date().toISOString().slice(0, 10), w }) {
  const meta = [[w('idsview.r.model'), model || '—'], [w('idsview.r.ids'), info.title || file || '—'], [w('idsview.r.file'), file || '—'],
    ...INFO.filter((k) => info[k]).map((k) => [w('idsview.r.' + k), String(info[k])]), [w('idsview.r.schema'), result.schema || ''], [w('idsview.r.made'), today]];
  let filtered = '';
  if (filter) {
    const parts = [];
    if (filter.spec !== '') { const s = result.specs[Number(filter.spec)]; parts.push(w('idsview.filter.spec') + ': ' + (s?.name || '#' + (Number(filter.spec) + 1))); }
    if (filter.result !== 'all') parts.push(w('idsview.filter.result') + ': ' + w('idsview.result.' + filter.result));
    if (filter.req) parts.push(w('idsview.filter.req') + ': ' + w('idsview.kind.' + filter.req));
    if (String(filter.text || '').trim()) parts.push('"' + String(filter.text).trim() + '"');
    filtered = parts.join(', ');
  }
  const specs = (groups || []).map((g) => {
    const s = g.spec;
    const fails = [];
    for (const r of g.rows) if (r.result === 'failed') for (const f of r.facets) fails.push({ cls: r.cls, name: r.name, guid: r.guid, req: f.text || '', found: (f.found || []).join(', ') });
    return {
      no: g.index + 1, name: s.name || '#' + (g.index + 1), applies: s.applicabilityText || '', use: w('idsview.r.' + (s.cardinality || 'required')),
      applicable: s.applicable, passed: s.passed, failed: s.failed, pass: s.status === 'pass', result: w(s.status === 'pass' ? 'idsview.r.pass' : 'idsview.r.fail'),
      description: s.description || '', instructions: s.instructions || '', none: !!s.specFailure, fails, more: s.more || 0, kept: s.failures.length,
    };
  });
  const c = result.counts;
  return {
    title: w('idsview.r.title'), meta, filtered,
    summary: [[w('idsview.r.specs.pass'), c.pass], [w('idsview.r.specs.fail'), c.fail], [w('idsview.r.applicable'), c.applicable], [w('idsview.r.failedobj'), c.failedElements]],
    specs,
  };
}

const SPEC_HEAD = (w) => [w('idsview.r.num'), w('idsview.r.name'), w('idsview.r.applies'), w('idsview.r.use'), w('idsview.r.n.applicable'), w('idsview.r.n.passed'), w('idsview.r.n.failed'), w('idsview.r.result')];
const specCells = (s) => [s.no, s.name, s.applies, s.use, s.applicable, s.passed, s.failed, s.result];
const FAIL_HEAD = (w) => [w('idsview.r.class'), w('idsview.r.obj'), w('idsview.r.guid'), w('idsview.r.req'), w('idsview.r.found')];
const failCells = (f) => [f.cls, f.name, f.guid, f.req, f.found];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const CSS = 'body{font-family:system-ui,Segoe UI,Roboto,sans-serif;margin:2rem auto;max-width:72rem;padding:0 1rem;color:#1b1f24;background:#fff;line-height:1.4}'
  + 'h1{font-size:1.5rem}h2{font-size:1.2rem;margin-top:2rem}h3{font-size:1.05rem;margin-top:1.5rem}table{border-collapse:collapse;width:100%;font-size:.85rem}'
  + 'th,td{border:1px solid #c9ced4;padding:.25rem .5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eef1f4}.fail{color:#a12a1e;font-weight:600}.pass{color:#1f7a34;font-weight:600}'
  + '.note{background:#fff6d6;border:1px solid #e3c65c;padding:.5rem .75rem}@media print{body{margin:0;max-width:none;font-size:10pt}thead{display:table-header-group}tr{break-inside:avoid}h2,h3{break-after:avoid}}';

export function reportHtml(d, w, lang = 'en') {
  const table = (head, body, cls) => '<table><thead><tr>' + head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>'
    + body.map((r, i) => '<tr>' + r.map((c, j) => '<td' + (cls?.(i, j) ? ' class="' + cls(i, j) + '"' : '') + '>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  const out = ['<!doctype html><html lang="' + esc(lang) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + esc(d.title) + '</title><style>' + CSS + '</style></head><body><h1>' + esc(d.title) + '</h1>'];
  if (d.filtered) out.push('<p class="note">' + esc(w('idsview.r.filtered', { what: d.filtered })) + '<br>' + esc(w('idsview.r.filtered.note')) + '</p>');
  out.push('<table><tbody>' + d.meta.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>').join('') + '</tbody></table>');
  out.push('<h2>' + esc(w('idsview.r.summary')) + '</h2>', '<table><tbody>' + d.summary.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>').join('') + '</tbody></table>');
  out.push('<h2>' + esc(w('idsview.r.specs')) + '</h2>', table(SPEC_HEAD(w), d.specs.map(specCells), (i, j) => (j === 7 ? (d.specs[i].pass ? 'pass' : 'fail') : '')));
  out.push('<h2>' + esc(w('idsview.r.failures')) + '</h2><p>' + esc(w('idsview.r.passed.note')) + '</p>');
  for (const s of d.specs) {
    out.push('<h3>' + esc(s.no + '. ' + s.name) + ' — <span class="' + (s.pass ? 'pass' : 'fail') + '">' + esc(s.result) + '</span></h3>');
    if (s.description) out.push('<p>' + esc(s.description) + '</p>');
    if (s.instructions) out.push('<p><strong>' + esc(w('idsview.r.instructions')) + ':</strong> ' + esc(s.instructions) + '</p>');
    if (s.none) out.push('<p class="fail">' + esc(w('idsview.r.none')) + '</p>');
    out.push(s.fails.length ? table(FAIL_HEAD(w), s.fails.map(failCells)) : '<p>' + esc(w('idsview.r.nofail')) + '</p>');
    if (s.more) out.push('<p class="note">' + esc(w('idsview.r.cut', { n: s.more, kept: s.kept })) + '</p>');
  }
  out.push('</body></html>\n');
  return out.join('');
}

export function reportSheets(d, w) {
  const head = (row) => row.map((v) => ({ v, s: 'head' }));
  const summary = [head([d.title, '']), ...d.meta];
  if (d.filtered) summary.push([w('idsview.r.filtered', { what: d.filtered }), ''], [w('idsview.r.filtered.note'), '']);
  summary.push([], head([w('idsview.r.summary'), '']), ...d.summary);
  const cuts = d.specs.filter((s) => s.more);
  if (cuts.length) summary.push([], ...cuts.map((s) => [s.name, w('idsview.r.cut', { n: s.more, kept: s.kept })]));
  const specs = [head([...SPEC_HEAD(w), w('idsview.r.description'), w('idsview.r.instructions')]), ...d.specs.map((s) => [...specCells(s), s.description, s.instructions])];
  const failures = [head([w('idsview.r.name'), ...FAIL_HEAD(w)])];
  for (const s of d.specs) for (const f of s.fails) failures.push([s.name, ...failCells(f)]);
  return [
    { name: w('idsview.r.summary'), rows: summary, cols: [34, 60] },
    { name: w('idsview.r.specs'), rows: specs, cols: [6, 36, 40, 14, 11, 10, 10, 9, 40, 40], freeze: 1, filter: true },
    { name: w('idsview.r.failures'), rows: failures, cols: [30, 20, 30, 26, 56, 30], freeze: 1, filter: true },
  ];
}
export const reportXlsx = (d, w) => writeXlsx(reportSheets(d, w), { title: d.title, creator: 'BimCraft' });   // i18n-ignore: the program's name

export function reportBlocks(d, w, { rowsPerSpec = PDF_ROWS } = {}) {
  const R = (v) => [{ s: String(v ?? '') }];
  const h = (level, text) => ({ t: 'h', level, runs: R(text) });
  const p = (text) => ({ t: 'p', runs: R(text) });
  const table = (head, rows, align) => ({ t: 'table', head: head.map(R), align: align || head.map(() => 'l'), rows: rows.map((r) => r.map(R)) });
  const blocks = [h(1, d.title)];
  if (d.filtered) blocks.push(p(w('idsview.r.filtered', { what: d.filtered })), p(w('idsview.r.filtered.note')));
  blocks.push(table([w('idsview.r.model'), d.meta[0][1]], d.meta.slice(1)));
  blocks.push(h(2, w('idsview.r.summary')), table([w('idsview.r.summary'), ''], d.summary, ['l', 'r']));
  blocks.push(h(2, w('idsview.r.specs')), table(SPEC_HEAD(w), d.specs.map(specCells), ['r', 'l', 'l', 'l', 'r', 'r', 'r', 'l']));
  blocks.push(h(2, w('idsview.r.failures')), p(w('idsview.r.passed.note')));
  for (const s of d.specs) {
    blocks.push(h(3, s.no + '. ' + s.name + ' — ' + s.result));
    if (s.description) blocks.push(p(s.description));
    if (s.instructions) blocks.push(p(w('idsview.r.instructions') + ': ' + s.instructions));
    if (s.none) blocks.push(p(w('idsview.r.none')));
    if (!s.fails.length) blocks.push(p(w('idsview.r.nofail')));
    const shown = s.fails.slice(0, rowsPerSpec);
    for (let i = 0; i < shown.length; i += PDF_BLOCK) blocks.push(table(FAIL_HEAD(w), shown.slice(i, i + PDF_BLOCK).map(failCells)));
    if (s.fails.length > shown.length) blocks.push(p(w('idsview.r.pdfcap', { n: s.fails.length - shown.length })));
    if (s.more) blocks.push(p(w('idsview.r.cut', { n: s.more, kept: s.kept })));
  }
  return blocks;
}

/** fontBytes() → Uint8Array of a TrueType font for letters outside the PDF's built-in set; asked for only when the text has any. */
export async function reportPdf(d, w, { docPdfFonts, readTtf, fontBytes, paper = 'a4', rowsPerSpec } = {}) {
  const blocks = reportBlocks(d, w, { rowsPerSpec });
  let fonts = [];
  if (fontBytes && /[^\x00-\x7f]/.test(JSON.stringify(blocks))) {   // eslint-disable-line no-control-regex
    try { fonts = [readTtf(await fontBytes())]; } catch (e) { fonts = []; }   // offline without the font: the built-in faces print what they can
  }
  return docPdfFonts(blocks, { fonts, paper, title: d.title, producer: 'BimCraft' });   // i18n-ignore: PDF metadata
}

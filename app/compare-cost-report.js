/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-cost-report.js — the workbook and the PDF of compareCost() (MW.1619). No DOM.
 *
 *   meta = { older: { name, when }, newer: { name, when }, priceRows, selected (bool) }
 *   priceWords(data, meta) → which price table was used, or why there are no costs
 *   noteWords(data, meta)  → the note lines both reports carry
 *   unitName(data, dim)    → 'm²', 'ft²' … of the newer side
 *   workbookSheets(data, meta) → sheets for tables/xlsx.js writeXlsx
 *   pdfBlocks(data, meta)      → blocks for doc-pdf.js docPdf
 */
import { CT } from './compare-cost-strings.js';
import { DIMS } from './compare-cost.js';

const UNIT_NAMES = { volume: [[1, 'm³'], [0.028316846592, 'ft³'], [1e-9, 'mm³']], area: [[1, 'm²'], [0.09290304, 'ft²'], [1e-6, 'mm²']], length: [[1, 'm'], [0.3048, 'ft'], [0.001, 'mm'], [0.0254, 'in'], [0.01, 'cm']] };
export function unitName(data, dim, side = 'b') {
  const f = data.units[side][dim];
  return (UNIT_NAMES[dim] || []).find(([v]) => Math.abs(v - f) <= v * 1e-6)?.[1] ?? CT('cmpc.fileunits');
}
export const dimLabel = (data, d) => (d === 'count' ? CT('cmpc.q.count') : d === 'cost' ? CT('cmpc.q.cost', { c: data.currency }) : CT('cmpc.q.' + d, { u: data.unitsDiffer.includes(d) ? unitName(data, d, 'a') + ' / ' + unitName(data, d, 'b') : unitName(data, d) }));

export function priceWords(data, meta) {
  if (data.noCost === 'table') return CT('cmpc.no.table', { version: meta.newer.name });
  if (data.noCost === 'units') return CT('cmpc.no.units', { dims: data.unitsDiffer.map((d) => CT('cmpc.dim.' + d)).join(', ') });
  return CT('cmpc.table', { version: meta.newer.name, n: meta.priceRows, currency: data.currency });
}
export function noteWords(data, meta) {
  return [CT('cmpc.note.identity'), CT('cmpc.note.dupes', { n: data.dupes }), data.unitsDiffer.length ? CT('cmpc.no.units', { dims: data.unitsDiffer.map((d) => CT('cmpc.dim.' + d)).join(', ') }) : CT('cmpc.note.units'), meta.selected ? CT('cmpc.note.selected') : ''].filter(Boolean);
}

// ------------------------------------------------------------------------------------------------ the workbook
const colName = (i) => { let s = ''; for (let n = i + 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const quoted = (name) => "'" + name.replace(/'/g, "''") + "'";
const head = (cells) => cells.map((c) => ({ v: c, s: 'head' }));
const qty = (v) => (v === null || v === undefined ? null : { v, s: 'qty' });
const money = (v) => (v === null || v === undefined ? null : { v, s: 'money' });
const triple = (f, cell) => [cell(f?.before), cell(f?.now), cell(f?.diff)];
const tripleHead = (label) => [label + ' · ' + CT('cmpc.col.before'), label + ' · ' + CT('cmpc.col.now'), label + ' · ' + CT('cmpc.col.diff')];

/** A totals row above a filtered header: SUM formulas over the data rows (from row 3), `sums` = column indexes. */
function totalled(header, body, sums, moneyCols) {
  const top = header.map(() => null);
  top[0] = { v: CT('cmpc.note.total.row'), s: 'bold' };
  for (const c of sums) {
    const vals = body.map((r) => r[c]?.v).filter((v) => typeof v === 'number');
    if (!vals.length) continue;
    const v = vals.reduce((s, x) => s + x, 0);
    top[c] = { f: 'SUM(' + colName(c) + '3:' + colName(c) + (body.length + 2) + ')', v: Math.round(v * 1e6) / 1e6, s: moneyCols.includes(c) ? 'boldMoney' : 'bold' };
  }
  return [top, head(header), ...body];
}
const range = (from, n) => Array.from({ length: n }, (_, i) => from + i);

export function workbookSheets(data, meta) {
  const names = { summary: CT('cmpc.sheet.summary'), bytype: CT('cmpc.sheet.bytype'), elements: CT('cmpc.sheet.elements'), costs: CT('cmpc.sheet.costs'), unpriced: CT('cmpc.sheet.unpriced') };
  const dims = DIMS.map((d) => dimLabel(data, d));
  const costHead = tripleHead(CT('cmpc.q.cost', { c: data.currency || '—' }));
  // By type: class, type, elements, added, removed, changed, then volume, area, length, count, cost as before / now / difference
  const tHead = [CT('cmpc.col.class'), CT('cmpc.col.type'), CT('cmpc.col.elements'), CT('cmpc.state.added'), CT('cmpc.state.removed'), CT('cmpc.state.changed'), ...dims.flatMap(tripleHead), ...costHead];
  const tBody = data.groups.map((g) => [g.cls, g.type, g.n, g.added, g.removed, g.changed, ...DIMS.flatMap((d) => triple(g.q[d], qty)), ...triple(g.cost, money)]);
  const tMoney = range(tHead.length - 3, 3);
  const tSums = range(2, 4).concat(range(6, tHead.length - 6));
  // counts are plain numbers: totalled() reads .v, so wrap them
  for (const r of tBody) for (let c = 2; c < 6; c++) r[c] = { v: r[c], s: 'int' };
  const byType = totalled(tHead, tBody, tSums, tMoney);
  const eHead = [CT('cmpc.col.class'), CT('cmpc.col.type'), CT('cmpc.col.name'), CT('cmpc.col.storey'), CT('cmpc.col.state'), CT('cmpc.col.guid'), ...dims.flatMap(tripleHead), ...costHead];
  const eBody = data.elements.map((e) => [e.cls, e.type, e.name, e.storey, CT('cmpc.state.' + e.state), e.guid, ...DIMS.flatMap((d) => triple(e.q[d], qty)), ...triple(e.cost, money)]);
  const elements = totalled(eHead, eBody, range(6, eHead.length - 6), range(eHead.length - 3, 3));
  const lHead = [CT('cmpc.col.price'), CT('cmpc.col.name'), CT('cmpc.col.unit'), ...tripleHead(CT('cmpc.col.quantity')), ...costHead];
  const lBody = data.lines.map((l) => [l.price, l.name, l.unit, ...triple(l.qty, qty), ...triple(l.cost, money)]);
  const costs = data.priced ? totalled(lHead, lBody, range(6, 3), range(6, 3)) : [[priceWords(data, meta)], head(lHead)];
  const uHead = [CT('cmpc.col.class'), CT('cmpc.col.name'), CT('cmpc.col.material'), CT('cmpc.col.why'), CT('cmpc.col.side'), CT('cmpc.col.guid')];
  const unpriced = [head(uHead), ...data.unpriced.map((u) => [u.cls, u.name, u.material, CT('cmpc.why.' + (u.why === 'noqty' ? 'noqty' : 'noprice')), CT('cmpc.side.' + u.side), u.guid])];
  if (!data.priced) unpriced.push([priceWords(data, meta)]);
  else if (!data.unpriced.length) unpriced.push([CT('cmpc.none.unpriced')]);
  const summary = [
    [{ v: CT('cmpc.report.title'), s: 'bold' }],
    [CT('cmpc.older'), meta.older.name, meta.older.when],
    [CT('cmpc.newer'), meta.newer.name, meta.newer.when],
    [CT('cmpc.prices'), priceWords(data, meta)],
  ];
  if (data.priced) {
    // the totals are the By type sheet's own total row, so the spreadsheet adds them up
    const at = (i) => quoted(names.bytype) + '!' + colName(tHead.length - 3 + i) + '1';
    const c = data.totals.cost;
    summary.push([CT('cmpc.cost.before'), { f: at(0), v: c.before ?? 0, s: 'boldMoney' }], [CT('cmpc.cost.now'), { f: at(1), v: c.now ?? 0, s: 'boldMoney' }], [CT('cmpc.cost.diff'), { f: 'B6-B5', v: c.diff ?? 0, s: 'boldMoney' }]);
  }
  for (const s of ['added', 'removed', 'changed', 'same']) summary.push([CT('cmpc.n.' + s), { v: data.totals[s], s: 'int' }]);
  summary.push([], ...noteWords(data, meta).map((n) => [n]));
  const widths = (rows, first) => rows.map((_, i) => first[i] ?? 14);
  return [
    { name: names.summary, rows: summary, cols: [26, 40, 24] },
    { name: names.bytype, rows: byType, cols: widths(tHead, [18, 24]), freeze: 2, filter: true },
    { name: names.elements, rows: elements, cols: widths(eHead, [18, 24, 28, 14, 10, 26]), freeze: 2, filter: true },
    { name: names.costs, rows: costs, cols: widths(lHead, [18, 28, 8]), freeze: 2, filter: true },
    { name: names.unpriced, rows: unpriced, cols: [18, 28, 20, 34, 12, 26], freeze: 1, filter: true },
  ];
}

// ------------------------------------------------------------------------------------------------ the PDF
export const num = (v, places = 2) => (v === null || v === undefined ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: places }));
export const amount = (v) => (v === null || v === undefined ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const signed = (v, fmt = num) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + fmt(v));
/** The quantities a figure set has something to say about: [{ dim, label, before, now, diff }] as text. */
export function metricRows(data, x) {
  const out = [];
  for (const d of DIMS) { const f = x.q[d]; if (f.before !== null || f.now !== null) out.push({ dim: d, label: dimLabel(data, d), before: num(f.before), now: num(f.now), diff: signed(f.diff) }); }
  if (x.cost && (x.cost.before !== null || x.cost.now !== null)) out.push({ dim: 'cost', label: dimLabel(data, 'cost'), before: amount(x.cost.before), now: amount(x.cost.now), diff: signed(x.cost.diff, amount) });
  return out;
}
export const groupName = (g) => (g.type ? g.type : g.cls.replace(/^IFC/, '').toLowerCase()) + (g.type ? ' (' + g.cls.replace(/^IFC/, '').toLowerCase() + ')' : '');

export function pdfBlocks(data, meta) {
  const run = (s, b = false) => [{ s: String(s), b }];
  const h = (text, level = 2) => ({ t: 'h', level, runs: run(text) });
  const p = (text) => ({ t: 'p', runs: run(text) });
  const table = (header, rows, align) => ({ t: 'table', head: header.map((c) => run(c)), rows, align });
  const c = data.totals.cost;
  const summary = [[run(CT('cmpc.older')), run(meta.older.name + ', ' + meta.older.when)], [run(CT('cmpc.newer')), run(meta.newer.name + ', ' + meta.newer.when)], [run(CT('cmpc.prices')), run(priceWords(data, meta))]];
  if (data.priced) summary.push([run(CT('cmpc.cost.before')), run(data.currency + ' ' + amount(c.before))], [run(CT('cmpc.cost.now')), run(data.currency + ' ' + amount(c.now))], [run(CT('cmpc.cost.diff'), true), run(data.currency + ' ' + signed(c.diff, amount), true)]);
  for (const s of ['added', 'removed', 'changed', 'same']) summary.push([run(CT('cmpc.n.' + s)), run(data.totals[s])]);
  const blocks = [h(CT('cmpc.report.title'), 1), table(['', ''], summary, ['l', 'l']), ...noteWords(data, meta).map(p)];
  const long = (first, list, label) => {
    const rows = [];
    for (const x of list) metricRows(data, x).forEach((m, i) => rows.push([run(i ? '' : label(x), true), run(m.label), run(m.before), run(m.now), run(m.diff)]));
    return table([first, CT('cmpc.col.quantity'), CT('cmpc.col.before'), CT('cmpc.col.now'), CT('cmpc.col.diff')], rows, ['l', 'l', 'r', 'r', 'r']);
  };
  blocks.push(h(CT('cmpc.sheet.bytype')), long(CT('cmpc.col.typeclass'), data.groups, groupName));
  if (data.priced && data.lines.length) blocks.push(h(CT('cmpc.sheet.costs')), table([CT('cmpc.col.price'), CT('cmpc.col.unit'), CT('cmpc.col.quantity') + ' · ' + CT('cmpc.col.before'), CT('cmpc.col.quantity') + ' · ' + CT('cmpc.col.now'), CT('cmpc.col.diff'), CT('cmpc.q.cost', { c: data.currency }) + ' · ' + CT('cmpc.col.before'), CT('cmpc.col.now'), CT('cmpc.col.diff')],
    data.lines.map((l) => [run(l.name), run(l.unit), run(num(l.qty.before)), run(num(l.qty.now)), run(signed(l.qty.diff)), run(amount(l.cost.before)), run(amount(l.cost.now)), run(signed(l.cost.diff, amount))]), ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r']));
  const changed = data.elements.filter((e) => e.state !== 'same');
  blocks.push(h(CT('cmpc.sheet.elements')));
  if (changed.length) blocks.push(long(CT('cmpc.col.element'), changed, (e) => (e.name || e.guid) + ' · ' + CT('cmpc.state.' + e.state)));
  blocks.push(p(CT('cmpc.note.rest', { n: data.elements.length - changed.length })));
  if (data.priced && data.unpriced.length) blocks.push(h(CT('cmpc.sheet.unpriced')), table([CT('cmpc.col.element'), CT('cmpc.col.class'), CT('cmpc.col.material'), CT('cmpc.col.why')],
    data.unpriced.map((u) => [run(u.name || u.guid), run(u.cls), run(u.material), run(CT('cmpc.why.' + (u.why === 'noqty' ? 'noqty' : 'noprice')))]), ['l', 'l', 'l', 'l']));
  return blocks;
}

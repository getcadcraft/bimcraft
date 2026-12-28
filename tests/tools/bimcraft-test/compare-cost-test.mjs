/* SPDX-License-Identifier: Apache-2.0 */
/**
 * MW.1619, run by `node bin/test-bimcraft.mjs --compare` (after its own checks): changed quantities and costs between two versions
 * (compare-cost.js) and the two reports (compare-cost-report.js), on hand-made elements worked by hand, then on the fixture and its revision 'b'.
 */
import path from 'node:path';

export async function compareCostMode({ APP, WebIFC, IfcModel, quiet, fixtureBytes }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };
  const imp = (f) => import(path.join(APP, f));
  const K = await imp('compare-cost.js'), R = await imp('compare-cost-report.js'), X = await imp('tables/xlsx.js'), Pd = await imp('doc-pdf.js'), C = await imp('cost5d.js');
  const si = { length: 1, area: 1, volume: 1 };
  const item = (id, guid, cls, name, material, area, volume) => ({ id, guid, cls, name, storey: 'L1', qsource: 'qto', parts: [{ material, area, volume, length: undefined, count: 1 }] });
  const price = (id, match, classes, unit, mat) => C.cleanPriceRow({ id, match: [match], classes: [classes], unit, mat, lab: 0, waste: 0 }).row;
  const rows = [price('wall', 'brick', 'IFCWALL', 'm2', 50), price('floor', 'concrete', 'IFCSLAB', 'm3', 200), price('door', 'wood', 'IFCDOOR', 'item', 300)];
  // wall 4 m → 6 m long, 3 m high: 12 → 18 m²; a door goes; a window (no price line) comes; the floor stays; a shapeless element stays
  const A = { items: [item(1, 'w', 'IFCWALL', 'W1', 'brick', 12, 2.4), item(2, 's', 'IFCSLAB', 'S1', 'concrete', 20, 4), item(3, 'd', 'IFCDOOR', 'D1', 'wood', 2, 0.1), item(5, 'x', 'IFCBUILDINGELEMENTPROXY', 'Ghost', '', undefined, undefined), item(6, 'dup', 'IFCWALL', 'a', 'brick', 1, 1), item(7, 'dup', 'IFCWALL', 'b', 'brick', 1, 1)], types: new Map([[1, 'Brick 200']]), units: si };
  const B = { items: [item(11, 'w', 'IFCWALL', 'W1', 'brick', 18, 3.6), item(12, 's', 'IFCSLAB', 'S1', 'concrete', 20.0004, 4), item(14, 'n', 'IFCWINDOW', 'N1', 'glass', 1.5, 0.05), item(15, 'x', 'IFCBUILDINGELEMENTPROXY', 'Ghost', '', undefined, undefined)], types: new Map([[11, 'Brick 200']]), units: si };
  const d = K.compareCost(A, B, { rows, currency: 'EUR' });
  const by = (g) => d.elements.find((e) => e.guid === g);
  ok(by('w').q.area.before === 12 && by('w').q.area.now === 18 && by('w').q.area.diff === 6 && by('w').state === 'changed', 'the wall: 12 → 18 m², +6 (2 m × 3 m)');
  ok(by('w').cost.before === 600 && by('w').cost.now === 900 && by('w').cost.diff === 300, 'the wall costs 600 → 900');
  ok(by('d').state === 'removed' && by('d').q.count.diff === -1 && by('d').cost.diff === -300 && by('d').cost.now === null, 'the door: -1 and minus its price');
  ok(by('n').state === 'added' && by('n').q.count.diff === 1 && by('n').cost.now === null && d.unpriced.some((u) => u.guid === 'n' && u.side === 'b'), 'the window: +1 and not priced');
  ok(by('s').state === 'same' && by('s').q.area.diff === 0, 'a difference under the tolerance is zero');
  ok(by('x').state === 'same' && by('x').q.volume.diff === null, 'an element with no shape and no quantities is matched by GlobalId');
  ok(!by('dup') && d.dupes === 1, 'a GlobalId used twice is left out and counted');
  ok(d.totals.cost.before === 1700 && d.totals.cost.now === 1700 && d.totals.cost.diff === 0, 'totals: 600 + 800 + 300 before, 900 + 800 now', JSON.stringify(d.totals.cost));
  const sum = (list) => Math.round(list.reduce((s, x) => s + (x.cost?.diff || 0), 0) * 100) / 100;
  ok(sum(d.elements) === d.totals.cost.diff && sum(d.groups) === d.totals.cost.diff && sum(d.lines) === d.totals.cost.diff, 'the total difference is the sum of the rows, of the types and of the price lines');
  ok(d.groups.find((g) => g.cls === 'IFCWALL').type === 'Brick 200' && d.lines.length === 3, 'grouped by type and by price line');
  const none = K.compareCost(A, B, { rows: [] });
  ok(!none.priced && none.noCost === 'table' && none.totals.cost === null && none.totals.q.area.diff !== null, 'no price table: quantities only');
  const ft = K.compareCost(A, { ...B, units: { ...si, area: 0.09290304 } }, { rows });
  ok(ft.noCost === 'units' && ft.unitsDiffer.join() === 'area' && ft.elements.find((e) => e.guid === 'w').q.area.diff === null && ft.totals.q.volume.diff !== null, 'different area units: no area difference, no costs');
  ok(K.compareCost(A, B, { rows, only: new Set(['w']) }).elements.length === 1, 'Selected only');
  ok(K.compareCost(A, B, { rows, changed: new Set(['s']) }).elements.find((e) => e.guid === 's').state === 'changed', 'what the comparison calls changed is changed');

  console.log('== MW.1619 the reports');
  const meta = { older: { name: 'Revision A', when: '1 Nov 2026' }, newer: { name: 'House', when: 'as open' }, priceRows: 3, selected: false };
  const sheets = R.workbookSheets(d, meta);
  ok(sheets.length === 5 && sheets.map((s) => s.name).join() === 'Summary,By type,Elements,Costs,Not priced', 'five sheets', sheets.map((s) => s.name).join());
  const bt = sheets[1], costNow = bt.rows[1].findIndex((c) => c.v === 'Cost (EUR) · Now');
  ok(costNow > 0 && bt.rows[0][costNow].f.startsWith('SUM(') && bt.rows[0][costNow].v === 1700 && bt.freeze === 2 && bt.filter, 'By type: a totals formula above a frozen, filtered header');
  ok(sheets[0].rows.some((r) => r[0] === 'Total cost now' && r[1].v === 1700 && r[1].f.startsWith("'By type'!")), 'Summary takes its totals from the By type sheet');
  const bytes = await X.writeXlsx(sheets, { currency: 'EUR ' });
  ok(bytes.length > 2000 && bytes[0] === 0x50 && bytes[1] === 0x4b, 'the workbook is written');
  const pdf = Pd.docPdf(R.pdfBlocks(d, meta), { title: 'x' });
  const text = new TextDecoder('latin1').decode(pdf.bytes);
  ok(text.startsWith('%PDF') && pdf.missing === 0 && /Changed quantities and costs/.test(text) && /Revision A/.test(text), 'the PDF has the summary', String(pdf.missing));
  ok(R.workbookSheets(none, meta).length === 5 && R.priceWords(none, meta).startsWith('No costs'), 'without a price table: the same sheets, with the words');

  console.log('== MW.1619 the fixture → revision b');
  const M = await imp('model-write.js');
  const Am = await quiet(() => IfcModel.create(WebIFC, null))();
  const Bm = IfcModel.sharing(Am);
  const ld = (im, b) => quiet((x) => im.load(x, () => {}, {}))(b);
  const ma = await ld(Am, await fixtureBytes()), mb = await ld(Bm, await fixtureBytes({ rev: 'b' }));
  const sa = await K.readSide(new M.ModelWriter(WebIFC, Am.api, ma.modelID)), sb = await K.readSide(new M.ModelWriter(WebIFC, Bm.api, mb.modelID));
  const r = K.compareCost(sa, sb, { rows: [C.cleanPriceRow({ id: 'walls', match: ['w'], classes: ['IFCWALL', 'IFCWALLSTANDARDCASE'], unit: 'item', mat: 10, lab: 0, waste: 0 }).row] });
  ok(r.elements.some((e) => e.state === 'removed' && e.name === 'W-104'), 'W-104 is removed', r.elements.filter((e) => e.state !== 'same').map((e) => e.name + ':' + e.state).join());
  ok(r.units.a.area === 1 && !r.unitsDiffer.length && r.totals.q.count.diff === r.totals.added - r.totals.removed, 'units read; counts add up');

  console.log(`compare-cost: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}

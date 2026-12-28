#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-cost-test.mjs — MW.1004, DOM-free: what a family's placed elements add up to (dev/family-cost.js): the join of elements and priced
 * lines, several lines per element, units kept apart, unpriced, no price list, an empty model, the schedule rows with and without totals,
 * and a real model (a furniture family in two sizes, 8 and 4 placed, and a door family) priced with cost5d.js.
 *   node tools/bimcraft-test/family-cost-test.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + d + ')' : '')); };
const imp = (f) => import(path.join(APP, f));
const F = await imp('family-cost.js'), C = await imp('cost5d.js'), CAT = await imp('family-categories.js');

console.log('== the join');
const items = [{ id: 1, guid: 'a', parts: [{ material: 'x', area: 2, volume: 0.1 }, { material: 'y', area: 2, volume: 0.3 }] }, { id: 2, guid: 'b', parts: [{ material: 'x', area: 3, volume: 0.5 }] }, { id: 3, guid: 'c', parts: [{ material: '', area: 1 }] }];
const els = [{ id: 1, family: 'F', sizeKey: 's1' }, { id: 2, family: 'F', sizeKey: 's2' }, { id: 3, family: 'F', sizeKey: 's2' }];
const lines = [{ id: 1, guid: 'a', unit: 'm2', qty: 2, cost: 0.1 }, { id: 1, guid: 'a', unit: 'm3', qty: 0.1, cost: 0.2 }, { id: 1, guid: 'a', unit: 'm3', qty: 0.3, cost: 0.1 }, { id: 1, guid: 'a', unit: 'm2', qty: 2, cost: 0.2 }, { id: 2, guid: 'b', unit: 'm2', qty: 3, cost: 10 }];
const r = F.familyTotals(els, lines, { items, currency: 'EUR' }), f = r.byFamily.F;
ok(f.count === 3 && f.priced === 2 && f.unpriced === 1 && f.unpricedIds.join() === '3', 'an element with four lines counts once; one without a line is without a price', JSON.stringify(f));
ok(f.cost === 10.6 && f.sizes.s1.cost === 0.6 && f.sizes.s2.cost === 10 && r.currency === 'EUR', 'cost in cents: 0.1 + 0.2 + 0.1 + 0.2 = 0.6, family 10.6', f.cost);
ok(f.qty.m2 === 5 && Math.abs(f.qty.m3 - 0.4) < 1e-12, 'units kept apart; an area shared by two parts is counted once, volumes add', JSON.stringify(f.qty));
ok(F.familyTotals(els, lines.slice(0, 1), { items }).byFamily.F.partial === 1, 'a two-part element with one priced part is marked priced in part');
const n = F.familyTotals(els, [], { items, priced: false }).byFamily.F;
ok(n.cost === null && n.unpriced === 0 && n.count === 3 && n.qty.m2 === 6 && Math.abs(n.qty.m3 - 0.9) < 1e-12, 'no price list: cost null, the raw quantities', JSON.stringify(n));
ok(Object.keys(F.familyTotals([], [], {}).byFamily).length === 0, 'no placed elements: nothing');
const sh = F.quantitiesShown({ m2: 1, sf: 100, m3: 2, item: 4 }, 'mm'), ft = F.quantitiesShown({ m2: 9.290304 }, 'ftin');
ok(sh.map((q) => q.kind).join() === 'area,volume,count' && sh[0].value === 10.29 && sh[0].text === '10.29 m²' && ft[0].text === '100.0 ft²', 'shown in the project units; m² and sf are one area', JSON.stringify([sh, ft]));

console.log('== the schedule');
const placed = [{ id: 1, family: 'F', size: 'S' }, { id: 3, family: 'F', size: 'S' }];
const plain = CAT.familyScheduleRows(placed, () => null);
ok(JSON.stringify(plain) === JSON.stringify([{ category: plain[0].category, key: 'F', family: 'F', size: 'S', count: 2 }]), 'without totals the rows are as before');
const withT = CAT.familyScheduleRows(placed, () => null, (e) => r.byElement.get(e.id))[0];
ok(withT.count === 2 && withT.cents === 60 && withT.unpriced === 1 && withT.qty.m2 === 2, 'with totals: cents, unpriced and quantities per row', JSON.stringify(withT));

console.log('== a model');
const fs = await import('node:fs');
const own = path.join(APP, 'ifc/api.js');
const WebIFC = await import(fs.existsSync(own) ? own : path.join(ROOT, 'lib/ifc/api.js'));
const { IfcModel } = await imp('ifc-model.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
const FO = await imp('family-ops.js'), N = await imp('new-model.js'), OPS = await imp('model-ops.js'), CC = await imp('carbon-calc.js');
const log = console.log; console.log = () => {};
const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'Cost', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'c.ifc', now: new Date('2026-12-17T12:00:00Z') })));
console.log = log;
const ed = new IfcEditor(WebIFC, eng);
const w = () => { const x = new ModelWriter(WebIFC, ed.api, ed.mid); FO.familyWriter(x); return x; };
const level = OPS.snapshotModel(ed).levels[0].guid;
const empty = await F.familyTotalsOf(w());
ok(empty && Object.keys(empty.byFamily).length === 0, 'an empty model: no families, no error');
const place = (values, x, y) => ed.modelChange(FO.placeFamily({ storey: level, family: 'fam-table', values, x, y }), { label: 'place' });
for (let i = 0; i < 8; i++) place({ Width: 1200 }, i * 2000, 0);
for (let i = 0; i < 4; i++) place({ Width: 1600 }, i * 2000, 3000);
const run = (rows) => F.familyTotalsOf(w(), { rows });
let res = await run(null), tf = res.byFamily['fam-table'];
ok(tf.count === 12 && tf.cost === null && !res.priced, 'no price list saved: 12 placed, no cost', JSON.stringify(tf));
const item = CC.readElements(w())[0];
log('    a placed table: class ' + item.cls + ', parts ' + JSON.stringify(item.parts) + ', quantities from ' + item.qsource);
const row = (o) => C.cleanPriceRow({ id: 'table', match: [item.parts[0].material || item.name], unit: 'item', mat: 100, lab: 0, waste: 0, ...o }).row;
ed.modelChange(C.setCostSettings({ rows: [row({})], currency: 'EUR' }), { label: 'prices' });
res = await run(null); tf = res.byFamily['fam-table'];
const sizes = Object.values(tf.sizes).map((z) => z.cost).sort((a, b) => b - a);
ok(tf.cost === 1200 && sizes.join() === '800,400' && tf.unpriced === 0 && res.currency === 'EUR', 'one row at 100 per item: 800 and 400, family 1200', JSON.stringify(tf));
const byVol = row({ unit: 'm3', mat: 500, lab: 20, waste: 0.1 });
res = await run([byVol]); tf = res.byFamily['fam-table'];
const pane = C.priceItems(CC.readElements(w()), [byVol]);
ok(tf.priced === 12 && Math.round(tf.cost * 100) === Math.round(pane.total * 100) && Math.abs(tf.qty.m3 - pane.lines.reduce((s, l) => s + l.qty, 0)) < 1e-9, 'by volume with waste and labor: the same as the lines of the cost pane', tf.cost + ' ' + pane.total);
place({ Width: 1600 }, 9000, 3000);
tf = (await run(null)).byFamily['fam-table'];
ok(tf.count === 13 && tf.cost === 1300, 'one more placed: count and cost follow', JSON.stringify(tf));
tf = (await run([row({ match: ['nothing-matches-this'] })])).byFamily['fam-table'];
ok(tf.unpriced === 13 && tf.unpricedIds.length === 13 && tf.cost === 0, 'no row matches: all without a price', JSON.stringify(tf));
// doors are hosted in walls: they come from readFamilies, priced per m² of their opening
const MW = await imp('model-walls.js'), MO = await imp('model-openings.js');
const wall = ed.modelChange(OPS.drawWalls({ storey: level, segs: [{ a: [0, 8000], b: [12000, 8000] }] }), { label: 'wall' });
const wguid = w().guidOf(wall.id);
for (const offset of [1000, 3000, 5000]) ed.modelChange(OPS.placeOpening({ wall: wguid, typeKey: MO.DOOR_TYPES?.[0]?.key || (await imp('opening-types.js')).DOOR_TYPES[0].key, offset, width: 900, height: 2100 }), { label: 'door' });
const doorRow = C.cleanPriceRow({ id: 'door', match: ['door'], classes: ['IFCDOOR'], unit: 'm2', mat: 200, lab: 30, waste: 0.05 }).row;
res = await run([row({}), doorRow]);
const door = Object.entries(res.byFamily).find(([k]) => k !== 'fam-table')?.[1];
const dl = C.priceItems(CC.readElements(w()), [doorRow]).lines.filter((l) => l.cls === 'IFCDOOR');
ok(door && door.count === 3 && door.priced === 3 && Math.abs(door.qty.m2 - 3 * 0.9 * 2.1) < 1e-6 && Math.round(door.cost * 100) === dl.reduce((s, l) => s + Math.round(l.cost * 100), 0),
  'three doors priced per m²: 5.67 m², the cost the pane’s lines add up to', JSON.stringify([door, dl.map((l) => [l.qty, l.cost])]));
ok(res.byFamily['fam-table'].cost === 1300, 'the tables beside them are unchanged');
ok(await F.familyTotalsOf(w(), { alive: () => false, sliceMs: 0 }) === null, 'a change of model stops the read');
console.log('== cost recipes (MW.1178)');
const RC = await imp('family-recipe.js'), PL = await imp('price-list.js');
ok(PL.fold === RC.fold && RC.fold('  Hinge, 100 mm – Édition ') === 'hinge 100 mm edition', 'one folding for price lists and recipes');
const mk = (id, unit, mat, lab, waste, name) => C.cleanPriceRow({ id, match: [name], name, unit, mat, lab, waste }).row;
const leaf = mk('d-10', 'item', 100, 0, 0, 'Door leaf'), hinge = mk('h-3', 'item', 4, 0, 0.1, 'Hinge'), paint = mk('p-1', 'm2', 6, 10, 0.05, 'Paint');
const list = [leaf, hinge, paint];
const recipe = { lines: [{ row: { article: 'D-10', text: 'Door leaf' }, amount: 1, per: 'each' }, { row: { article: '', text: 'HINGE' }, amount: 3, per: 'each' }, { row: { article: 'p-1', text: 'Paint' }, amount: 2, per: 'quantity' }] };
const clean = RC.cleanRecipe(recipe);
ok(clean.recipe && clean.recipe.format === 'cadcraft-family-recipe' && clean.recipe.lines.length === 3 && !clean.errors.length, 'a recipe cleans');
const bad = (l) => RC.cleanRecipe({ lines: l }).errors.join();
ok(bad([{ row: {}, amount: 1, per: 'each' }]) === 'row' && bad([{ row: { text: 'x' }, amount: -1, per: 'each' }]) === 'amount' && bad([{ row: { text: 'x' }, amount: '', per: 'each' }]) === 'amount' && bad([{ row: { text: 'x' }, amount: Infinity, per: 'each' }]) === 'amount' && bad([{ row: { text: 'x' }, amount: 1, per: 'no' }]) === 'per' && bad(Array(41).fill(recipe.lines[0])) === 'many', 'refusals are codes');
const st = (rec, rows) => RC.recipeStatus(rec, rows);
ok(st(null, list).status === 'none' && st({ lines: [] }, list).status === 'none' && st(clean.recipe, list).status === 'complete' && st(clean.recipe, []).status === 'nolist', 'none, complete, no price list');
ok(st(clean.recipe, [leaf, paint]).status === 'incomplete' && st(clean.recipe, [leaf, paint]).missing.join() === 'HINGE', 'incomplete names the line');
const doors = () => CC.readElements(w()).filter((e) => e.cls === 'IFCDOOR');
const before = JSON.stringify([CC.readElements(w()), C.priceItems(CC.readElements(w()), [row({}), doorRow]).lines]);
const bytes0 = Buffer.from(ed.save()).toString('latin1');
const doorFam = () => FO.readFamilies(w()).find((f) => f.kind === 'door' && f.count);
const size = doorFam().sizes.find((z) => z.count);
ok(!!size.guid && !/CadCraft_CostRecipe/.test(bytes0), 'the placed doors have a size of their own; a model without recipes writes no recipe', JSON.stringify(size));
ed.modelChange(FO.setSizeRecipe(size.guid, recipe), { label: 'recipe' });
const stored = RC.readRecipe(w(), doorFam().sizes.find((z) => z.guid === size.guid).typeId);
ok(JSON.stringify(stored) === JSON.stringify(clean.recipe), 'the recipe is kept on the size', JSON.stringify(stored));
const all = CC.readElements(w()), pl = C.priceItems(all, list);
const mine = pl.lines.filter((l) => l.recipe);
// by hand, one door of 1.89 m2: leaf 100; hinges 3 x 4 x 1.1 = 13.20; paint 3.78 m2: material 3.78 x 6 x 1.05 = 23.81, labor 37.80 → 174.81; three doors 524.43
ok(mine.length === 9 && Math.round(mine.reduce((s, l) => s + Math.round(l.cost * 100), 0)) === 52443 && doors().every((d) => Math.round(pl.byId.get(d.id) * 100) === 17481), 'three doors by recipe: 174.81 each, 524.43 as worked out by hand', JSON.stringify(mine.slice(0, 3)));
let res2 = await F.familyTotalsOf(w(), { rows: list }), dk = Object.entries(res2.byFamily).find(([k]) => k !== 'fam-table')[1];
ok(dk.cost === 524.43 && dk.priced === 3 && dk.partial === 0 && dk.unpriced === 0 && Math.abs(dk.qty.m2 - 5.67) < 1e-6 && !dk.qty.item, 'family total = the pane’s lines; the quantity shown stays the doors’ own area', JSON.stringify(dk));
res2 = await F.familyTotalsOf(w(), { rows: [leaf, paint] }); dk = Object.entries(res2.byFamily).find(([k]) => k !== 'fam-table')[1];
ok(dk.partial === 3 && dk.priced === 3 && Math.round(dk.cost * 100) === 3 * (10000 + 2381 + 3780) && C.priceItems(all, [leaf, paint]).unpriced.filter((u) => u.recipe).length === 3, 'a missing row: the rest is priced, marked in part', JSON.stringify(dk));
res2 = await F.familyTotalsOf(w(), { rows: [] }); dk = Object.entries(res2.byFamily).find(([k]) => k !== 'fam-table')[1];
ok(dk.cost === null && dk.unpriced === 0, 'no price list: no cost');
const est = C.estimate(C.calcCost5d(all, list, [], {}), list);
ok(est.flat.filter((x) => x.recipe).length === 3 && /\(by recipe\)/.test(C.estimateCsv(est, { byRecipe: 'by recipe' })), 'the estimate lines say they are by recipe');
const { IfcModel: M2 } = await imp('ifc-model.js');
console.log = () => {};
const eng2 = await M2.create(WebIFC, null); await eng2.load(new Uint8Array(ed.save()));
console.log = log;
const w2 = new ModelWriter(WebIFC, eng2.api, eng2.modelID ?? new IfcEditor(WebIFC, eng2).mid);
FO.familyWriter(w2);
ok(Math.round(C.priceItems(CC.readElements(w2), list).lines.filter((l) => l.recipe).reduce((s, l) => s + l.cost, 0) * 100) === 52443, 'save and reopen: the recipe is there, the figures the same');
ed.undo();
ok(JSON.stringify([CC.readElements(w()), C.priceItems(CC.readElements(w()), [row({}), doorRow]).lines]) === before, 'one undo takes the recipe back: elements and lines as before');
ed.modelChange(FO.setSizeRecipe(size.guid, recipe), { label: 'recipe' });
ed.modelChange(FO.setSizeRecipe(size.guid, { lines: [] }), { label: 'recipe off' });
ok(!CC.readElements(w()).some((e) => 'recipe' in e) && !/CadCraft_CostRecipe/.test(Buffer.from(ed.save()).toString('latin1')), 'a recipe with no lines takes it off the file');
// without any recipe the figures are those of the version before this row (kept here by value)
const old = C.priceItems([{ id: 1, guid: 'g', name: 'Wall', cls: 'IFCWALL', storey: 'L1', parts: [{ material: 'Concrete', volume: 2, area: 10 }] }], [C.cleanPriceRow({ id: 'c', match: ['concrete'], unit: 'm3', mat: 100.5, lab: 20, waste: 0.1 }).row]);
ok(JSON.stringify(old.lines) === '[{"id":1,"guid":"g","name":"Wall","cls":"IFCWALL","storey":"L1","price":"c","qty":2,"waste":0.1,"bought":2.2,"chapter":"","unit":"m3","mat":221.1,"lab":40,"cost":261.1}]' && old.total === 261.1, 'no recipe: the same lines as before', JSON.stringify(old.lines));
// the IFC cost export carries the recipe figures; renaming the size or saving its family keeps the recipe
ed.modelChange(FO.setSizeRecipe(size.guid, recipe), { label: 'recipe' });
const X = await imp('cost5d-ifc.js'), itemsNow = CC.readElements(w()), priced = C.calcCost5d(itemsNow, list, [], {});
const out = X.exportPlanBytes(ed, { res: priced, rows: list, time: [], matched: [], fixed: [], items: itemsNow, keyBase: 0, currency: 'EUR' });
const amounts = (text) => [...text.matchAll(/IFCCOSTITEM\(/g)].length;
ok(out.costItems >= 3 && amounts(Buffer.from(out.bytes).toString('latin1')) === out.costItems && Math.round(priced.grand * 100) >= 52443, 'the IFC cost export is written with the recipe figures', JSON.stringify([out.costItems, priced.grand]));
const stillThere = () => CC.readElements(w()).filter((e) => e.recipe).length;
ed.modelChange(FO.renameSize(size.guid, 'Kept'), { label: 'rename' });
ok(stillThere() === 3, 'a renamed size keeps its recipe', stillThere());
const fam = doorFam().fam;
ed.modelChange(FO.saveFamily({ ...fam, name: fam.name + ' 2' }), { label: 'family' });
ok(stillThere() === 3, 'saving the family keeps the recipe', stillThere());
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

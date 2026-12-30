#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-cost.mjs — MW.1004 and MW.1178 (the cost recipe of a size) on /lab/bimcraft (the dev build): a family shows what its placed elements add up to. Elements are placed
 * through the model's own commit; the price table is pasted, imported and saved in the cost pane; the dialog is opened from the project browser.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1004 --lab --timeout 600 -- tools/bimcraft-test/browser-family-cost.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const SHOTS = path.resolve('tmp/mw1004');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + String(x).slice(0, 500) : '')); } };
const num = (s) => Number(String(s).replace(/,/g, ''));
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); } catch (e) { /* private window */ } delete window.showSaveFilePicker; performance.setResourceTimingBufferSize(20000); });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });

const fresh = async (name, units = 'mm') => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.evaluate((u) => { try { localStorage.setItem('bimcraft.model.units', u); } catch (e) { /* none */ } }, units);
  await page.reload({ waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name);
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.waitForFunction(() => window.bimcraftMep && window.bimcraftLive?.editor && window.bimcraftFamilies, null, { timeout: 90000 });
  await page.waitForTimeout(2000);
};
/** Run a model op through the app's own commit (one undo step). kind: tables | doors. */
const commit = async (kind, spec) => {
  await page.evaluate(async ({ kind, spec }) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const F = await import(url), O = await import(url.replace('family-ops.js', 'model-ops.js')), W = await import(url.replace('family-ops.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const storey = w.api.GetLine(w.mid, w.api.GetLineIDsWithType(w.mid, ed.W.IFCBUILDINGSTOREY).get(0), false).GlobalId.value;
    const go = async (op) => { window.bimcraftMep.commit(op, { label: 'test', verb: 'Placed' }); await new Promise((r) => setTimeout(r, 1200)); };
    if (kind === 'tables') await go(F.placeFamilies(spec.map((s) => ({ storey, family: 'fam-table', values: { Width: s.width }, x: s.x, y: s.y }))));
    else {
      await go(O.drawWalls({ storey, segs: [{ a: [0, 9000], b: [12000, 9000] }] }));
      const w2 = new W.ModelWriter(ed.W, ed.api, ed.mid);
      const wall = w2.api.GetLine(w2.mid, w2.api.GetLineIDsWithType(w2.mid, ed.W.IFCWALL).get(0) || w2.api.GetLineIDsWithType(w2.mid, ed.W.IFCWALLSTANDARDCASE).get(0), false).GlobalId.value;
      const T = await import(url.replace('family-ops.js', 'opening-types.js'));
      for (const offset of spec) await go(O.placeOpening({ wall, typeKey: T.DOOR_TYPES[0].key, offset, width: 900, height: 2100 }));
    }
  }, { kind, spec });
  await page.waitForTimeout(1500);
};
const row = (n, x0, y, width) => Array.from({ length: n }, (_, i) => ({ width, x: x0 + i * 2000, y }));
const close = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
const openFamily = async (key) => {
  await close();
  await page.evaluate((k) => window.bimcraftFamilies.api.openFamily(k), key);
  await page.waitForSelector('[data-fam-dialog]');
  await settled();
};
const settled = () => page.waitForFunction(() => { const d = document.querySelector('[data-fam-dialog]'); return d && !d.querySelector('[data-fam-busy]'); }, null, { timeout: 60000 });
const figures = () => page.evaluate(() => {
  const d = document.querySelector('[data-fam-dialog]'), txt = (s) => d.querySelector(s)?.textContent || '';
  return {
    sizes: [...d.querySelectorAll('[data-fam-size]')].map((tr) => ({ count: tr.children[2].textContent, qty: tr.querySelector('[data-fam-qty]')?.textContent ?? null, cost: tr.querySelector('[data-fam-cost]')?.textContent ?? null })),
    head: txt('[data-fam-costhead]'), total: txt('[data-fam-total]'), unpriced: txt('[data-fam-unpriced]'), noprices: txt('[data-fam-noprices]'), unsaved: txt('[data-fam-unsaved]'),
    ms: d.querySelector('[data-fam-totals]')?.getAttribute('data-fam-ms'),
  };
});
const costs = (f) => f.sizes.map((z) => z.cost).sort();
const paneCost = '[data-energy-cost]';
const openCost = async () => {
  await close();
  await page.click('[data-rtab="energy"]');
  await page.waitForSelector(paneCost + ' [data-cost5d-check]', { state: 'attached' });
  const d = page.locator('details:has(> [data-energy-cost])');
  if (!(await d.evaluate((n) => n.open))) await d.locator('> summary').click();
};
const prices = async (csv, { save = true, cur = '' } = {}) => {
  await openCost();
  const p = page.locator(paneCost);
  if (cur) { await p.locator('[data-cost5d-currency]').fill(cur); await p.locator('[data-cost5d-currency]').dispatchEvent('change'); }
  await p.locator('[data-cost5d-paste]').fill(csv.startsWith('id,') ? csv : 'id,match,classes,unit,mat,lab,waste\n' + csv);
  await p.locator('[data-cost5d-paste]').dispatchEvent('change');
  await p.locator('[data-cost5d-import]').click();
  if (save) { await p.locator('[data-cost5d-save]').click(); await p.getByText('Saved in the file.', { exact: true }).waitFor(); await page.waitForTimeout(1500); }
};
const names = () => page.evaluate(async () => {
  const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
  const C = await import(url.replace('family-ops.js', 'carbon-calc.js')), W = await import(url.replace('family-ops.js', 'model-write.js'));
  const ed = window.bimcraftLive.editor;
  return C.readElements(new W.ModelWriter(ed.W, ed.api, ed.mid)).map((e) => e.name);
});

try {
  console.log('== no price list (acceptance 5)');
  await fresh('Family cost');
  await commit('tables', [...row(8, 0, 0, 1200), ...row(4, 0, 3000, 1600)]);
  await page.click('[data-rtab="project"]').catch(() => {});
  const inBrowser = page.locator('[data-pb-family="fam-table"]').first();
  if (await inBrowser.isVisible().catch(() => false)) { await inBrowser.click(); await page.waitForSelector('[data-fam-dialog]'); await settled(); console.log('  (opened from the project browser)'); }
  else await openFamily('fam-table');
  let f = await figures();
  ok(f.sizes.map((z) => z.count).sort().join() === '4,8', 'two sizes, 8 and 4 placed', JSON.stringify(f));
  ok(costs(f).join() === '—,—' && /price list/.test(f.noprices) && f.sizes.every((z) => / m³$/.test(z.qty)), 'quantities show, cost is a dash, the line says where prices come from', JSON.stringify(f));
  await shot('1-no-prices');
  await page.click('[data-fam-costpane]');
  await page.waitForSelector(paneCost + ' [data-cost5d-check]', { state: 'visible' });
  ok(await page.locator('[data-fam-dialog]').count() === 0, 'its link closes the dialog and opens the cost pane');

  console.log('== one price row at 100 per item (acceptance 1)');
  await prices('tab,table,,item,100,0,0\n', { cur: 'EUR' });
  await openFamily('fam-table');
  f = await figures();
  ok(costs(f).join() === '400.00,800.00' && f.head === 'Cost (EUR)' && /1,200\.00 EUR/.test(f.total) && !f.unpriced && !f.noprices, '800 and 400, family total 1,200.00 EUR, nothing without a price', JSON.stringify(f));
  await shot('2-priced');

  console.log('== two elements of a material no row matches (acceptance 2)');
  // every table is named "Table", so the price row matches both sizes: give two of the narrow ones a material of their own
  const picked = await page.evaluate(async () => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const O = await import(url.replace('family-ops.js', 'model-ops.js'));
    window.bimcraftFamilies.api.read();
    const ids = window.bimcraftFamilies.state.fams.find((x) => x.key === 'fam-table').sizes.find((z) => z.count === 8).elements.slice(0, 2);
    window.bimcraftMep.commit(O.op((w) => { const m = w.material('Unpriced stone'); for (const id of ids) w.associateMaterial(id, m); return { id: ids[0], ids }; }), { label: 'test', verb: 'Changed' });
    await new Promise((r) => setTimeout(r, 1500));
    return ids;
  });
  await openFamily('fam-table');
  let f2 = await figures();
  ok(costs(f2).join() === '400.00,600.00' && /2 without a price/.test(f2.unpriced) && /1,000\.00 EUR/.test(f2.total), 'those two count as without a price; the total covers the priced 10', JSON.stringify(f2));
  await shot('3-unpriced');
  await page.click('[data-fam-selectunpriced]');
  await page.waitForTimeout(800);
  const sel = await page.evaluate((ids) => { const kb = window.bimcraftMep.api.kb(); return { got: [...window.bimcraftLive.viewer.selection].sort(), want: ids.map((i) => kb + i).sort() }; }, picked);
  ok(sel.got.join() === sel.want.join(), 'the button selects exactly those two', JSON.stringify(sel));
  await close();
  await page.locator('[data-act="undo"]').first().click();
  await page.waitForTimeout(1500);

  console.log('== the figures follow (acceptance 4)');
  await prices('tab,table,,item,100,0,0\n');
  await openFamily('fam-table');
  await commit('tables', [{ width: 1600, x: 12000, y: 3000 }]);
  await settled();
  f = await figures();
  ok(costs(f).join() === '500.00,800.00' && /1,300\.00/.test(f.total), 'one more placed with the dialog open: 500 and 800, 1,300.00', JSON.stringify(f));
  await prices('tab,table,,item,150,0,0\n');
  await openFamily('fam-table');
  f = await figures();
  ok(costs(f).join() === '1,200.00,750.00' && /1,950\.00/.test(f.total), 'the price changed in the cost pane: the cost follows', JSON.stringify(f));
  await prices('tab,table,,item,200,0,0\n', { save: false });
  await openFamily('fam-table');
  f = await figures();
  ok(/2,600\.00/.test(f.total) && /not saved/.test(f.unsaved), 'an import not yet saved: its prices are used and the dialog says so', JSON.stringify(f));
  await prices('tab,table,,item,100,0,0\n');

  console.log('== the family schedule (acceptance 6)');
  const schedule = async () => {
    await close();
    await page.evaluate(() => window.bimcraftFamilies.api.openList());
    await page.waitForSelector('[data-famlist-sched]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-famlist-sched]')]);
    return fs.readFileSync(await dl.path(), 'utf8').trim().split('\r\n');
  };
  let csv = await schedule();
  console.log('    ' + csv.join('\n    '));
  ok(/"Items priced","Cost \(EUR\)","Without a price","Recipe"$/.test(csv[0]) && csv.some((l) => /,"8",.*"800\.00","0","No recipe"$/.test(l)) && csv.some((l) => /,"5",.*"500\.00","0","No recipe"$/.test(l)), 'the file has the new columns with the dialog’s numbers', csv.join(' / '));
  await close();
  await openFamily('fam-shelf').catch(() => {});
  ok(await page.locator('[data-fam-dialog] [data-fam-qty], [data-fam-dialog] [data-fam-total]').count() === 0, 'a family with nothing placed opens as before');

  console.log('== feet and inches, another currency, doors priced per area (acceptance 3 and 7)');
  await fresh('Family cost inch', 'ftin');
  await commit('doors', [1000, 3000, 5000]);
  const doorKey = await page.evaluate(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.fams.find((x) => x.kind === 'door' && x.count)?.key; });
  await openFamily(doorKey);
  f = await figures();
  ok(f.sizes.length >= 1 && costs(f).every((c) => c === '—') && /ft[²³]/.test(f.sizes.find((z) => z.count === '3')?.qty || ''), 'no price list: doors show their quantity in feet', JSON.stringify(f));
  await prices('door,door,IFCDOOR,m2,200,30,0.05\n', { cur: 'GBP' });
  const want = await page.evaluate(async () => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const C = await import(url.replace('family-ops.js', 'carbon-calc.js')), P = await import(url.replace('family-ops.js', 'cost5d.js')), W = await import(url.replace('family-ops.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const lines = P.priceItems(C.readElements(w), P.readCostSettings(w).rows).lines.filter((l) => l.cls === 'IFCDOOR');
    return { cents: lines.reduce((s, l) => s + Math.round(l.cost * 100), 0), m2: lines.reduce((s, l) => s + l.qty, 0), n: lines.length };
  });
  await openFamily(doorKey);
  f = await figures();
  const z = f.sizes.find((x) => x.count === '3');
  ok(want.n === 3 && z && num(z.cost) === want.cents / 100 && z.qty === (want.m2 / 0.09290304).toFixed(1) + ' ft²' && f.head === 'Cost (GBP)', 'per m²: ' + want.m2.toFixed(2) + ' m² shown as ft², cost ' + want.cents / 100 + ' GBP = the cost pane’s lines', JSON.stringify([f, want]));
  await shot('4-doors-inch');

  console.log('== MW.1178: cost recipes, two door sizes placed several times');
  await close();
  await fresh('Family recipe');
  await page.setInputFiles('[data-4d-input]', { name: 'schedule.csv', mimeType: 'text/csv', buffer: Buffer.from('Task,Start,Finish,Field,Value\nGround floor,2026-11-02,2026-11-29,Storey,Level 1\n') });
  await commit('doors', []);
  await page.evaluate(async () => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const O = await import(url.replace('family-ops.js', 'model-ops.js')), W = await import(url.replace('family-ops.js', 'model-write.js')), T = await import(url.replace('family-ops.js', 'opening-types.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const wall = w.api.GetLine(w.mid, w.api.GetLineIDsWithType(w.mid, ed.W.IFCWALL).get(0) || w.api.GetLineIDsWithType(w.mid, ed.W.IFCWALLSTANDARDCASE).get(0), false).GlobalId.value;
    for (const [offset, width] of [[600, 900], [2200, 900], [3800, 900], [5600, 1000], [7400, 1000]]) { window.bimcraftMep.commit(O.placeOpening({ wall, typeKey: T.DOOR_TYPES[0].key, offset, width, height: 2100 }), { label: 'test', verb: 'Placed' }); await new Promise((r) => setTimeout(r, 1200)); }
  });
  const dk = await page.evaluate(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.fams.find((x) => x.kind === 'door' && x.count)?.key; });
  const sizeRow = (count) => page.locator('[data-fam-dialog] [data-fam-size]', { has: page.locator('td.bc-fam-n:text-is("' + count + '")') }).first();
  const cell = async (count) => ({ cost: await sizeRow(count).locator('[data-fam-cost]').textContent(), recipe: await sizeRow(count).locator('[data-fam-recipe]').textContent(), status: await sizeRow(count).locator('[data-fam-recipe-status]').getAttribute('data-fam-recipe-status') });
  const edit = async (count) => { await sizeRow(count).locator('[data-fam-recipe-edit]').click(); await page.waitForSelector('[data-fam-recipedlg]'); };
  const fillLines = async (list) => {
    const d = page.locator('[data-fam-recipedlg]');
    while (await d.locator('[data-recipe-line]').count() < list.length) await d.locator('[data-recipe-add]').click();
    for (const [i, [row, amount, per]] of list.entries()) {
      const l = d.locator('[data-recipe-line]').nth(i);
      await l.locator('[data-recipe-row]').fill(row);
      await l.locator('[data-recipe-amount]').fill(amount);
      await l.locator('[data-recipe-per]').selectOption(per);
    }
  };
  const saveRecipe = async () => { await page.click('[data-recipe-save]'); await page.waitForSelector('[data-fam-recipedlg]', { state: 'detached' }); await page.waitForTimeout(1500); await settled(); };
  const undo = async () => { await close(); await page.locator('[data-act="undo"]').first().click(); await page.waitForTimeout(2000); await openFamily(dk); };
  await openFamily(dk);
  let a = await cell(3), b = await cell(2);
  ok(a.status === 'none' && b.status === 'none' && /No recipe/.test(a.recipe) && a.cost === '—', 'two sizes, 3 and 2 doors: the Recipe cell says No recipe', JSON.stringify([a, b]));

  console.log('  -- no price list: type the recipe');
  await edit(3);
  ok(await page.locator('[data-fam-recipedlg] [data-recipe-nolist]').count() === 1, 'the editor says no price list is loaded');
  await fillLines([['Door leaf', '1', 'each'], ['Hinge', '3', 'each'], ['p-1', '2', 'quantity']]);
  await saveRecipe();
  a = await cell(3);
  ok(a.status === 'nolist' && /No price list/.test(a.recipe) && a.cost === '—', 'status No price list, cost a dash', JSON.stringify(a));
  await edit(3);
  const typed = await page.locator('[data-fam-recipedlg] [data-recipe-row]').evaluateAll((x) => x.map((i) => i.value));
  ok(typed.join() === 'Door leaf,Hinge,p-1', 'the recipe can still be read without a list', typed.join());
  await page.click('[data-recipe-cancel]');

  console.log('  -- a price list that lacks one of the rows');
  const HEAD = 'id,match,classes,unit,density,mat,lab,waste,source,note,name,chapter\n';
  await prices(HEAD + 'door,door,IFCDOOR,m2,,200,30,0.05,,,Door per area,\nd-10,zzleaf,,item,,100,0,0,,,Door leaf,\np-1,zzpaint,,m2,,6,10,0.05,,,Paint,\n', { cur: 'EUR' });
  await openFamily(dk);
  a = await cell(3); b = await cell(2);
  let f4 = await figures();
  // per 900 door: leaf 100 + paint 3.78 m2 (material 23.81, labor 37.80) = 161.61; 1000 door without a recipe: 2.1 m2 = 504.00
  ok(a.status === 'incomplete' && /Incomplete: Hinge/.test(a.recipe) && a.cost === '484.83' && b.cost === '1,008.00' && /3 priced only in part/.test(f4.total), 'Incomplete names Hinge; 484.83 and priced only in part', JSON.stringify([a, b, f4.total]));
  await shot('6-incomplete');

  console.log('  -- the whole list: Complete');
  await prices(HEAD + 'h-3,zzhinge,,item,,4,0,0.1,,,Hinge,\n');
  await openFamily(dk);
  a = await cell(3);
  f4 = await figures();
  ok(a.status === 'complete' && a.cost === '524.43' && /1,532\.43 EUR/.test(f4.total) && !/in part/.test(f4.total), 'Complete: 524.43 (worked out by hand), family 1,532.43', JSON.stringify([a, f4.total]));
  // off first, so the old cost is there; then picked from the list
  await edit(3);
  while (await page.locator('[data-fam-recipedlg] [data-recipe-remove]').count()) await page.locator('[data-fam-recipedlg] [data-recipe-remove]').first().click();
  await saveRecipe();
  a = await cell(3); f4 = await figures();
  ok(a.status === 'none' && a.cost === '1,360.80' && /2,368\.80 EUR/.test(f4.total), 'every line removed: No recipe, the material cost 1,360.80, family 2,368.80', JSON.stringify([a, f4.total]));
  await edit(3);
  const options = await page.locator('[data-fam-recipedlg] datalist option').evaluateAll((o) => o.map((x) => x.value));
  const opt = (id) => options.find((x) => x.startsWith(id + ' · '));
  ok(options.length === 4 && !!opt('h-3'), 'the price row field offers the rows of the loaded list', options.join(' / '));
  await fillLines([[opt('d-10'), '1', 'each'], [opt('h-3'), '3', 'each'], [opt('p-1'), '2', 'quantity']]);
  await shot('7-editor');
  await saveRecipe();
  a = await cell(3); b = await cell(2); f4 = await figures();
  ok(a.status === 'complete' && a.cost === '524.43' && b.cost === '1,008.00' && /1,532\.43 EUR/.test(f4.total), 'saved: the size and the family total change at once', JSON.stringify([a, b, f4.total]));
  await shot('8-complete');
  await undo();
  a = await cell(3); f4 = await figures();
  ok(a.status === 'none' && a.cost === '1,360.80' && /2,368\.80 EUR/.test(f4.total), 'one Undo takes the recipe back and the old cost returns', JSON.stringify([a, f4.total]));
  await edit(3);
  await fillLines([[opt('d-10'), '1', 'each'], [opt('h-3'), '3', 'each'], [opt('p-1'), '2', 'quantity']]);
  await saveRecipe();
  await edit(3);
  await page.locator('[data-fam-recipedlg] [data-recipe-amount]').first().fill('-1');
  await page.click('[data-recipe-save]');
  ok(/zero or more/.test(await page.locator('[data-fam-recipedlg] [data-fam-err]').textContent()), 'a negative amount is refused in words');
  await page.click('[data-recipe-cancel]');

  console.log('  -- the cost pane and the assistant');
  await openCost();
  await page.locator(paneCost + ' [data-cost5d-check]').click();
  await page.locator(paneCost + ' [data-cost5d-result]').waitFor();
  const paneTotal = await page.locator(paneCost + ' [data-cost5d-total]').innerText();
  const byRecipe = await page.locator(paneCost + ' [data-cost5d-lines] [data-cost5d-line]', { has: page.locator('[data-cost5d-byrecipe]') }).allTextContents();
  ok(/1,532\.43/.test(paneTotal) && byRecipe.length === 3 && byRecipe.every((l) => /priced by recipe/.test(l)), 'the cost pane: the same total, three lines priced by recipe', paneTotal + ' | ' + byRecipe.join(' / '));
  await page.locator(paneCost + ' [data-cost5d-lines]').scrollIntoViewIfNeeded();
  await shot('9-cost-pane');
  const said = await page.evaluate(async () => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const A = await import(url.replace('family-ops.js', 'cost5d-agents.js'));
    const ed = window.bimcraftLive.editor;
    const tool = A.cost5dTools({ ed: () => ed, index: () => ({ keyBase: 0, fields: [], values: () => new Map() }), tasks: () => [{ name: 'Ground floor', stage: '', package: '', start: 20759, finish: 20786, rows: [] }] }).find((x) => x.name === 'cost5d_check');
    const r = await tool.run({});
    return { total: r.total, families: r.families };
  });
  ok(said.total === 1532.43 && said.families.some((x) => x.cost === 1532.43 && x.count === 5), 'the assistant’s cost answer gives the same figures by family', JSON.stringify(said));

  console.log('  -- the family schedule');
  await commit('tables', row(2, 0, 0, 1200));
  await openFamily('fam-table');
  await sizeRow(2).locator('[data-fam-recipe-edit]').click();
  await fillLines([['Door leaf', '1', 'each']]);
  await saveRecipe();
  const csv2 = await schedule();
  console.log('    ' + csv2.join('\n    '));
  ok(/,"Recipe"$/.test(csv2[0]) && csv2.some((l) => /,"2",.*"200\.00","0","Complete"$/.test(l)), 'the schedule file has a Recipe column with the status word', csv2.join(' / '));

  console.log('== a few thousand elements (acceptance 7)');
  await close();
  await fresh('Family cost large');
  const t0 = Date.now();
  await commit('tables', Array.from({ length: 2000 }, (_, i) => ({ width: i % 2 ? 1200 : 1600, x: (i % 50) * 2000, y: Math.floor(i / 50) * 1500 })));
  await page.waitForTimeout(3000);
  console.log('    placed 2000 in ' + (Date.now() - t0) + ' ms');
  const timing = await page.evaluate(async () => {
    let longest = 0, last = performance.now(), on = true;
    const tick = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; if (on) setTimeout(tick, 0); };
    tick();
    const t = performance.now();
    window.bimcraftFamilies.api.openFamily('fam-table');
    const shown = performance.now() - t;
    for (let i = 0; i < 1200 && (document.querySelector('[data-fam-busy]') || !document.querySelector('[data-fam-total]')); i++) await new Promise((r) => setTimeout(r, 50));
    on = false;
    return { shown: Math.round(shown), done: Math.round(performance.now() - t), longest: Math.round(longest) };
  });
  f = await figures();
  console.log('    2000 elements: dialog up in ' + timing.shown + ' ms, figures after ' + timing.done + ' ms, longest block while working them out ' + timing.longest + ' ms');
  ok(f.sizes.map((x) => x.count).sort().join() === '1000,1000' && !!f.total && timing.shown < 2000, 'the dialog opens and fills without freezing', JSON.stringify([timing, f]));
  await shot('5-large');
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e));
  await shot('zz-failed').catch(() => {});
}
ok(problems.length === 0, 'no console errors', problems.slice(0, 4).join(' | '));
await browser.close();
console.log(`\nbrowser-family-cost: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

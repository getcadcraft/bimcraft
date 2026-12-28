#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-tables.mjs — size tables in the family editor on /lab/bimcraft (the dev build): the Tables tab (New table,
 * paste, Open CSV, Save CSV), a parameter read from a table (exact, next lower, next higher, between, two keys), Make types,
 * save and reopen, a placed element through an IFC file saved and opened again.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1298 --lab --timeout 600 -- tools/bimcraft-test/browser-family-tables.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const SHOTS = path.resolve('tmp/mw1298');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + String(x).slice(0, 600) : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => {
  try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* private window */ }
  delete window.showSaveFilePicker;
  performance.setResourceTimingBufferSize(20000);
  if (navigator.clipboard) navigator.clipboard.readText = () => Promise.reject(new Error('no clipboard in this test'));   // the paste box is what is used
});
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });

const ready = () => page.waitForFunction(() => window.bimcraftMep && window.bimcraftLive?.editor && window.bimcraftFamilies, null, { timeout: 90000 });
const E = (fn, arg) => page.evaluate(fn, arg);
const state = () => E(() => { const s = window.bimcraftFamilyEditor.state; return { fam: s.fam, sizes: s.sizes.map((z) => ({ name: z.name, values: z.values })), err: s.err }; });
const driven = async (key) => (await page.locator(`[data-fe-pdriven="${key}"]`).textContent().catch(() => '')).trim();
const noteOf = async (key) => (await page.locator(`[data-fe-looknote="${key}"]`).textContent({ timeout: 1500 }).catch(() => '')).trim();
const tab = (k) => page.click(`[data-fe-tab="${k}"]`);
const set = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); };
const pasteTable = async (text) => { await page.click('[data-fe-tablepaste]'); await page.fill('[data-fe-tablepastebox]', text); await page.click('[data-fe-tablepasteput]'); };
const cells = () => E(() => [...document.querySelectorAll('[data-fe-trow]')].map((tr) => [...tr.querySelectorAll('[data-fe-tcell]')].map((i) => i.value)));
const kinds = () => E(() => [...document.querySelectorAll('[data-fe-colkind]')].map((s) => s.value));
const paramIndex = (key) => E((k) => window.bimcraftFamilyEditor.state.fam.params.findIndex((p) => p.key === k), key);
async function addParam(kind, key, value) {
  const n = await E(() => window.bimcraftFamilyEditor.state.fam.params.length);
  await page.selectOption('[data-fe-paddkind]', kind);
  await page.click('[data-fe-padd]');
  await page.waitForFunction((n) => window.bimcraftFamilyEditor.state.fam.params.length === n + 1, n);
  await set(`[data-fe-pkey="${n}"]`, key);
  await set(`[data-fe-pval="${key}"]`, value);
}

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Tables');
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await ready();
  await page.waitForTimeout(1500);

  console.log('== a new family with Nominal and Outside');
  await E(() => window.bimcraftFamilies.api.openNew());
  await page.fill('[data-fam-newnm]', 'Pipe piece');
  await page.click('[data-fam-newok]');
  await page.waitForSelector('[data-fam-editor][open]');
  await addParam('number', 'Nominal', 50);
  await addParam('length', 'Outside', 20);
  const tabs = await E(() => [...document.querySelectorAll('[data-fe-tab]')].filter((b) => !b.hidden).map((b) => b.dataset.feTab));
  ok(tabs.at(-1) === 'tables' && tabs[0] === 'params', 'the Tables tab is after the last tab', tabs.join());

  console.log('== the Tables tab: New table, paste, CSV');
  await tab('tables');
  await page.click('[data-fe-tablenew]');
  await set('[data-fe-tablename]', 'Pipe');
  await pasteTable('DN\tOD\tWall\n40\t48.3\t3.2\n50\t60.3\t3.6\n80\t88.9\t4.0');
  ok((await kinds()).join() === 'number,length,length', 'DN is a number column, OD and Wall are lengths', (await kinds()).join() + ' ' + (await state()).err);
  ok(JSON.stringify(await cells()) === JSON.stringify([['40', '48.3', '3.2'], ['50', '60.3', '3.6'], ['80', '88.9', '4']]), 'the grid shows the three rows', JSON.stringify(await cells()));
  await shot('01-grid');
  const csvFile = path.join(os.tmpdir(), 'mw1298-pipe.csv');
  fs.writeFileSync(csvFile, 'DN,OD,Wall\r\n40,48.3,3.2\r\n50,60.3,3.6\r\n80,88.9,4.0\r\n');
  await page.click('[data-fe-tablenew]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-fe-tableopen]')]);
  await chooser.setFiles(csvFile);
  await page.waitForFunction(() => document.querySelectorAll('[data-fe-trow]').length === 3);
  ok((await kinds()).join() === 'number,length,length', 'Open CSV reads the same table from a file');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-fe-tablesave]')]);
  const saved = fs.readFileSync(await dl.path(), 'utf8');
  ok(/\.csv$/.test(dl.suggestedFilename()) && /DN,OD,Wall\r\n40,48.3 mm,3.2 mm/.test(saved), 'Save CSV: ' + dl.suggestedFilename(), saved);
  await page.click('[data-fe-tablerm]');
  ok((await state()).fam.tables.length === 1, 'Delete table removes the unused second one');

  console.log('== Outside from a table');
  await tab('params');
  await page.click('[data-fe-plook="Outside"]');
  const l0 = (await state()).fam.params.find((p) => p.key === 'Outside').lookup;
  ok(l0?.table === 'Pipe' && l0.read === 'OD' && l0.keys[0].col === 'DN' && l0.keys[0].param === 'Nominal' && l0.match === 'exact', 'table Pipe, read OD, key DN = Nominal, Exact', JSON.stringify(l0));
  ok(/60\.3$/.test(await driven('Outside')) && await page.isDisabled('[data-fe-pformula="Outside"]') && await page.isDisabled('[data-fe-pval="Outside"]'), 'the value shows 60.3 and the boxes are driven', await driven('Outside'));
  await set('[data-fe-pval="Nominal"]', 65);
  ok(/No row of Pipe has DN 65/.test(await noteOf('Outside')) && /20$/.test(await driven('Outside')), 'Exact at 65: "No row of Pipe has DN 65", the default stays', (await noteOf('Outside')) + ' | ' + (await driven('Outside')));
  await shot('02-norow');
  const modes = [['lower', '60.3'], ['higher', '88.9'], ['between', '74.6']];
  for (const [m, want] of modes) {
    await page.selectOption('[data-fe-lookmatch="Outside"]', m);
    ok((await driven('Outside')).endsWith(' ' + want) && !(await noteOf('Outside')), m + ' at 65 gives ' + want, await driven('Outside'));
  }
  await shot('03-between');

  console.log('== a second key, a word');
  await tab('tables');
  await page.click('[data-fe-coladd]');
  await set('[data-fe-colname="3"]', 'Class');
  ok((await state()).fam.tables[0].columns[3]?.key === 'Class', 'Add column, renamed Class');
  await pasteTable('DN\tOD\tWall\tClass\n40\t48.3\t3.2\tA\n50\t60.3\t3.6\tA\n80\t88.9\t4.0\tA\n40\t48.3\t5\tB\n50\t63\t5\tB\n80\t95\t6\tB');
  ok((await cells()).length === 6 && (await kinds())[3] === 'words', 'the rows for both classes; Class holds words');
  await tab('params');
  await addParam('text', 'Grade', 'B');
  if (!(await page.$('[data-fe-lookrow="Outside"]'))) await page.click('[data-fe-plook="Outside"]');
  await page.click('[data-fe-lookaddkey="Outside"]');
  const l2 = (await state()).fam.params.find((p) => p.key === 'Outside').lookup;
  ok(l2.keys.length === 2 && l2.keys[0].col === 'Class' && l2.keys[0].param === 'Grade' && l2.keys[1].col === 'DN' && l2.match === 'between', 'key 2: Class = Grade, DN stays the one taken between', JSON.stringify(l2));
  ok((await driven('Outside')).endsWith(' 79'), 'Grade B, Nominal 65: between 63 and 95 = 79', await driven('Outside'));
  await set('[data-fe-pval="Grade"]', 'A');
  ok((await driven('Outside')).endsWith(' 74.6'), 'Grade A: 74.6', await driven('Outside'));
  await set('[data-fe-pval="Grade"]', 'C');
  ok(/No row of Pipe has Class C/.test(await noteOf('Outside')), 'Grade C: no row, said in words', await noteOf('Outside'));
  await set('[data-fe-pval="Grade"]', 'A');
  await set('[data-fe-pval="Nominal"]', 50);
  await shot('04-two-keys');

  console.log('== Make types');
  await tab('tables');
  await pasteTable('DN\tOD\tWall\tClass\n40\t48.3\t3.2\tA\n50\t60.3\t3.6\tA\n80\t88.9\t4.0\tA');
  await page.click('[data-fe-tabletypes]');
  const st = await state();
  ok(st.sizes.map((z) => z.name).sort().join() === '40,50,80' && st.sizes.find((z) => z.name === '80').values.Nominal === 80, 'one type per row named by the first column, Nominal filled from the key column', JSON.stringify([st.sizes, st.err, await page.locator('[data-fe-tablenote]').textContent().catch(() => '')]));
  await page.click('[data-fe-tabletypes]');
  ok((await state()).sizes.length === 3 && /0 types added, 3 updated/.test(await page.locator('[data-fe-tablenote]').textContent()), 'made again: updated, none doubled or removed');
  await tab('types');
  ok((await page.locator('[data-fe-type]').count()) === 3, 'the Types tab lists the 3 types');

  console.log('== save, reopen');
  await page.click('[data-fe-save]');
  await page.waitForFunction(() => !document.querySelector('[data-fam-editor]'));
  const key = await E(() => window.bimcraftFamilies.state.fams.find((f) => f.name === 'Pipe piece').key);
  const open = async () => {
    await E(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    await E((k) => window.bimcraftFamilies.api.openFamily(k), key);
    await page.click('[data-fam-edit]');
    await page.waitForSelector('[data-fam-editor][open]');
  };
  await open();
  const again = await state();
  ok(again.fam.tables?.[0]?.rows.length === 3 && again.fam.params.find((p) => p.key === 'Outside').lookup?.keys.length === 2 && again.sizes.length === 3, 'opened again: the table, the lookup and the 3 types are there', JSON.stringify(again.fam.params));
  await page.click('[data-fe-cancel]');
  await E(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));

  console.log('== placed, saved as IFC, opened again');
  // placed through the app's own commit (one undo step), at the type "80"
  const bytes = await E(async (key) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const F = await import(url), W = await import(url.replace('family-ops.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const storey = w.api.GetLine(w.mid, w.api.GetLineIDsWithType(w.mid, ed.W.IFCBUILDINGSTOREY).get(0), false).GlobalId.value;
    window.bimcraftMep.commit(F.placeFamily({ storey, family: key, values: { Nominal: 80, Grade: 'A' }, x: 0, y: 0 }), { label: 'test', verb: 'Placed' });
    await new Promise((r) => setTimeout(r, 1500));
    return Array.from(ed.save());
  }, key);
  const placed = await E(() => [window.bimcraftFamilies.state.elements.length, document.querySelector('[data-status]')?.textContent]);
  console.log('  --   placed: ' + JSON.stringify(placed) + ', ' + bytes.length + ' bytes');
  const ifc = path.join(os.tmpdir(), 'mw1298-tables.ifc');
  fs.writeFileSync(ifc, Buffer.from(bytes));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(async (e) => { throw new Error('not opened; status: ' + (await page.locator('[data-status]').textContent())); });
  // the model editor is made when a model tool is first used
  await page.waitForFunction(() => window.bimcraftFamilies, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  if (!(await E(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.elements.length; }))) { await page.click('[data-mtool="wall"]').catch(() => {}); await page.keyboard.press('Escape'); }
  await page.waitForFunction(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.elements.length === 1; }, null, { timeout: 60000, polling: 1000 }).catch(async () => { throw new Error('elements ' + JSON.stringify(await E(() => [!!window.bimcraftLive?.editor, window.bimcraftFamilies.state.fams.map((f) => [f.name, f.count]), document.querySelector('[data-status]')?.textContent, !!document.querySelector('[data-mtool="wall"]')]))); });
  const worked = await E(async (key) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-model\.js/.test(n));
    const M = await import(url), W = await import(url.replace('family-model.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const fam = M.familyFor(w, key), el = window.bimcraftFamilies.state.elements[0];
    const ev = M.evaluateFamily(fam, { ...el.values, ...el.instance });
    return { tables: fam.tables?.length, outside: ev.ok && ev.values.Outside, values: el.values };
  }, key);
  ok(worked.tables === 1 && Math.abs(worked.outside - 88.9) < 1e-6, 'the IFC file opened again: the placed size works out 88.9 from the table', JSON.stringify(worked));
  await shot('05-reopened');

  console.log('== a narrow window');
  await page.setViewportSize({ width: 390, height: 844 });
  await open();
  await tab('tables');
  const wide = await E(() => { const d = document.querySelector('[data-fam-editor]'); return [d.scrollWidth, d.clientWidth]; });
  ok(wide[0] <= wide[1] + 1, 'the dialog does not scroll sideways on a phone', wide.join(' / '));
  await shot('06-phone-tables');
  console.log('== MW.1487: parameters made from the table columns, lookup() in a formula');
  await page.setViewportSize({ width: 1440, height: 900 });
  await E(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await E(() => window.bimcraftFamilies.api.openNew());
  await page.fill('[data-fam-newnm]', 'Pipe sizes');
  await page.click('[data-fam-newok]');
  await page.waitForSelector('[data-fam-editor][open]');
  await tab('tables');
  await page.click('[data-fe-tablenew]');
  await set('[data-fe-tablename]', 'Pipe');
  await pasteTable('DN\tOD\tWall\tClass\n40\t48.3\t3.2\tA\n50\t60.3\t3.6\tA\n80\t88.9\t4.0\tA\n40\t48.3\t5\tB\n50\t63\t5\tB\n80\t95\t6\tB');
  await page.click('[data-fe-tableparams]');
  await page.check('[data-fe-keycol="3"]');
  ok(/Class, DN\./.test(await page.locator('[data-fe-keyorder]').textContent()), 'Make parameters asks the keys: Class, then DN', await page.locator('[data-fe-keyorder]').textContent());
  await shot('07-keys');
  await page.click('[data-fe-keygo]');
  const card = await page.locator('[data-fe-tablenote]').textContent();
  ok(/Parameters made: 4/.test(card) && /Left out: 0/.test(card), 'the card lists 4 made, 0 left out', card);
  await shot('08-card');
  const par = async (k) => (await state()).fam.params.find((p) => p.key === k);
  ok(!(await par('DN')).lookup && !(await par('Class')).lookup && (await par('OD')).lookup && (await par('Wall')).lookup, 'DN and Class typed, OD and Wall From a table');
  await page.click('[data-fe-undo]').catch(() => {});
  const undone = !(await par('OD'));
  await page.click('[data-fe-redo]').catch(() => {});
  ok(undone && !!(await par('OD')), 'one undo step takes all four away, redo brings them back');
  await tab('tables');
  await page.click('[data-fe-tableparams]'); await page.check('[data-fe-keycol="3"]').catch(() => {}); await page.click('[data-fe-keygo]');
  ok(/No parameter made/.test(await page.locator('[data-fe-tablenote]').textContent()), 'run twice it adds nothing', await page.locator('[data-fe-tablenote]').textContent());
  await page.click('[data-fe-tabletypes]');
  const names = (await state()).sizes.map((z) => z.name);
  ok(names.length === 6 && names.includes('A 40') && names.includes('B 80'), 'Make types: 6 types', names.join(' | '));
  await tab('solids');
  if (await page.$('[data-fe-f="x0"]')) await set('[data-fe-f="x0"]', '0');
  if (await page.$('[data-fe-f="x1"]')) await set('[data-fe-f="x1"]', 'OD');
  const x1 = (await state()).fam.solids.find((s) => s.op === 'box')?.x1;
  ok(x1 === 'OD', 'the box is as wide as OD', JSON.stringify((await state()).fam.solids) + (await state()).err);
  await tab('types');
  const pick = async (name) => { const i = (await state()).sizes.findIndex((z) => z.name === name); await page.focus(`[data-fe-cell="${i}:0"]`); await page.waitForTimeout(1500); };
  const pvOD = () => E(() => window.bimcraftFamilyEditor.state.values.DN + ' ' + window.bimcraftFamilyEditor.state.values.Class);
  await pick('A 40'); const va = await pvOD(); await shot('09-type-a40');
  await pick('B 80'); const vb = await pvOD(); await shot('10-type-b80');
  ok(va === '40 A' && vb === '80 B', 'picking a type shows it in the preview', va + ' / ' + vb);
  await tab('params');
  await addParam('length', 'Inner', 7);
  await set('[data-fe-pformula="Inner"]', 'lookup("Pipe", "OD", Class, DN) - 2 * lookup("Pipe", "Wall", Class, DN)');
  const innerAt = async (name) => { await tab('types'); await pick(name); await tab('params'); return driven('Inner'); };
  const i1 = await innerAt('A 50'), i2 = await innerAt('B 80');
  ok(i1.endsWith(' 53.1') && i2.endsWith(' 83'), 'Inner reads the worked value for two types: 53.1 and 83', i1 + ' / ' + i2 + ' ' + (await state()).err);
  await shot('11-inner');
  await set('[data-fe-pval="DN"]', 100);
  const miss = await noteOf('Inner');
  ok(/No row of Pipe has Class B, DN 100/.test(miss) && (await driven('Inner')).endsWith(' 7'), 'DN with no row: the note names it and the default stays', miss + ' | ' + (await driven('Inner')));
  await shot('12-norow');
  await set('[data-fe-pval="DN"]', 80);
  await set('[data-fe-pformula="Inner"]', 'lookup("Pipe", "0D", Class, DN)');
  const bad = (await state()).err;
  ok(/no column 0D/.test(bad) && /Wall/.test((await par('Inner')).formula), 'a misspelt column is refused as typed', bad);
  await shot('13-misspelt');
  await set('[data-fe-pformula="Inner"]', 'lookup("Pipe", "OD", "A", 65, "between")');
  ok((await driven('Inner')).endsWith(' 74.6'), 'between gives the value between rows: 74.6', (await driven('Inner')) + (await state()).err);
  await set('[data-fe-pformula="Inner"]', 'lookup("Pipe", "OD", Class, DN) - 2 * lookup("Pipe", "Wall", Class, DN)');
  await tab('tables');
  await set('[data-fe-colname="1"]', 'Outside');
  ok((await par('Inner')).formula.startsWith('lookup("Pipe", "Outside", Class, DN)') && (await par('OD')).lookup.read === 'Outside', 'rename column OD to Outside: the formula follows', (await par('Inner')).formula);
  await page.click('[data-fe-tablerm]');
  const rm = (await state()).err;
  ok((await state()).fam.tables.length === 1 && /still used/.test(rm) && /Inner/.test(rm), 'remove the table: refused naming the formula', rm);
  await shot('14-refused');
  await page.click('[data-fe-save]');
  await page.waitForFunction(() => !document.querySelector('[data-fam-editor]'));
  const key2 = await E(() => window.bimcraftFamilies.state.fams.find((f) => f.name === 'Pipe sizes').key);
  const bytes2 = await E(async (key) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-ops\.js/.test(n));
    const F = await import(url), W = await import(url.replace('family-ops.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const storey = w.api.GetLine(w.mid, w.api.GetLineIDsWithType(w.mid, ed.W.IFCBUILDINGSTOREY).get(0), false).GlobalId.value;
    window.bimcraftMep.commit(F.placeFamily({ storey, family: key, values: { DN: 80, Class: 'B' }, x: 2000, y: 0 }), { label: 'test', verb: 'Placed' });
    await new Promise((r) => setTimeout(r, 1500));
    return Array.from(ed.save());
  }, key2);
  const ifc2 = path.join(os.tmpdir(), 'mw1487-pipe.ifc');
  fs.writeFileSync(ifc2, Buffer.from(bytes2));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.setInputFiles('[data-file]', ifc2);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForFunction(() => window.bimcraftFamilies, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  if (!(await E(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.elements.length; }))) { await page.click('[data-mtool="wall"]').catch(() => {}); await page.keyboard.press('Escape'); }
  await page.waitForFunction(() => { window.bimcraftFamilies.api.read(); return window.bimcraftFamilies.state.elements.some((e) => window.bimcraftFamilies.state.fams.find((f) => f.name === 'Pipe sizes' && f.key === e.family)); }, null, { timeout: 60000, polling: 1000 });
  const kept = await E(async (key) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/family-model\.js/.test(n));
    const M = await import(url), W = await import(url.replace('family-model.js', 'model-write.js'));
    const ed = window.bimcraftLive.editor, w = new W.ModelWriter(ed.W, ed.api, ed.mid);
    const fam = M.familyFor(w, key), el = window.bimcraftFamilies.state.elements.find((e) => e.family === key);
    const ev = M.evaluateFamily(fam, { ...el.values, ...el.instance });
    return { version: fam.version, inner: ev.ok && ev.values.Inner, values: el.values, formula: fam.params.find((p) => p.key === 'Inner').formula };
  }, key2);
  ok(Math.abs(kept.inner - 83) < 1e-6 && kept.values.DN === 80 && kept.values.Class === 'B', 'saved as IFC and opened again: the size is kept (B 80, Inner 83)', JSON.stringify(kept));
  await shot('15-reopened');
  await E(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await E((k) => window.bimcraftFamilies.api.openFamily(k), key2);
  await page.click('[data-fam-edit]');
  await page.waitForSelector('[data-fam-editor][open]');
  await page.setViewportSize({ width: 390, height: 844 });
  await tab('tables');
  await page.click('[data-fe-tableparams]');
  const w2 = await E(() => { const d = document.querySelector('[data-fam-editor]'); return [d.scrollWidth, d.clientWidth]; });
  ok(w2[0] <= w2[1] + 1, 'the key step does not scroll sideways on a phone', w2.join(' / '));
  await shot('16-phone-keys');
} catch (e) {
  fail++; console.log('  FAIL (threw) ' + e.message);
  await shot('zz-failed').catch(() => {});
}
ok(!problems.length, 'no console errors', problems.join(' | '));
console.log('\n' + pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

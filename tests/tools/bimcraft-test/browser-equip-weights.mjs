#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-equip-weights.mjs — MW.1241 on the real /lab/bimcraft page: weights typed in an air handler's Properties, the Calculations pane's
 * Equipment weights tab, Save as CSV, undo, Save as IFC and open again, and the same file in an inch model (pounds).
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-equip-weights.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/equip-weights');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const browser = await launch({ webgl: true });
const errs = [];
async function open(units) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript((u) => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', u); } catch (e) { /* private mode */ } }, units);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2000);
  return { ctx, page };
}
const h = (page) => {
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const planClick = async (x, y) => { const [px, py] = await page.evaluate(([a, b]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([a, b]); return [r.left + s.x, r.top + s.y]; }, [x, y]); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  const changes = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const eqs = () => page.evaluate(() => { window.bimcraftMepEq.read(); return window.bimcraftMepEq.state.eqs.map((e) => ({ guid: e.guid, id: e.id, kind: e.kind, tag: e.tag, weights: e.weights, storey: e.storey })); });
  const pane = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
  const props = async () => { await page.evaluate(() => document.querySelector('#bc-tab-props')?.click()); };
  const type = async (k, v) => { const n = await changes(); await page.fill('[data-mp-eqwt="' + k + '"]', v); await page.press('[data-mp-eqwt="' + k + '"]', 'Enter'); await page.waitForFunction((x) => window.bimcraftLive.editor.changes.length === x + 1, n, { timeout: 30000 }).catch(() => {}); await settled(); await page.waitForTimeout(500); };
  const list = async () => { await page.evaluate(() => document.querySelector('#bc-tab-calc')?.click()); await page.waitForSelector('[data-mepcalc] [data-mepc-tab="weights"]'); await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-tab="weights"]').click()); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-wt-row], [data-mepcalc] [data-wt-missing]')].map((tr) => [...tr.children].map((c) => c.textContent.trim()).filter(Boolean).join(' / ')));
  const download = async (click) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) }; };
  return { settled, planClick, changes, eqs, pane, props, type, list, rows, download };
};

try {
  console.log('\n== metric');
  const { ctx, page } = await open('mm');
  const T = h(page);
  for (let i = 0; i < 6; i++) {   // the start screen may be drawn before its buttons answer
    await page.click('[data-empty] [data-new]', { timeout: 10000 }).catch(() => {});
    if (await page.waitForSelector('dialog.bc-new', { timeout: 10000 }).catch(() => null)) break;
  }
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Weights');
  await page.fill('[data-new-levels]', '2');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await T.settled();

  const place = async (kind, tag, x, y) => {
    await page.evaluate(() => { const b = document.querySelector('[data-mtool="equip"]'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); });   // a second click would put the tool away
    await page.selectOption('[data-eq-kind]', kind);
    await page.fill('[data-eq-tag]', tag); await page.press('[data-eq-tag]', 'Enter');
    const n = await T.changes();
    await T.planClick(x, y);
    await page.waitForFunction((v) => window.bimcraftLive.editor.changes.length === v + 1, n, { timeout: 30000 }).catch(() => {});
    await T.settled(); await page.waitForTimeout(500);
  };
  await place('boiler', 'B-1', -2000, -1000);
  const l2 = await page.evaluate(() => window.bimcraftMepEq.api.S.data.levels.find((l) => l.name === 'Level 2')?.guid);
  await page.click('[data-level="' + l2 + '"] .bc-level-pick input');
  await T.settled(); await page.waitForTimeout(1500);
  await place('ahu', 'AHU-1', 2000, 1000);
  await place('diffuser', 'D-1', 0, 1000);
  let E = await T.eqs();
  if (E.length !== 3) { console.log('        status: ' + await T.pane('[data-status]')); await page.screenshot({ path: path.join(SHOTS, '00-place.png') }); }
  ok(E.length === 3 && new Set(E.map((e) => e.storey)).size === 2, 'boiler on level 1, air handler and diffuser on the top level', E);
  await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
  await page.keyboard.press('Escape');

  const pick = async (tag) => {
    const id = (await T.eqs()).find((e) => e.tag === tag).id;
    await page.evaluate((i) => { const A = window.bimcraftMepEq.api; A.host.select([A.kb() + i]); }, id);
    await T.props();
    await page.waitForSelector('[data-mp-eqwt="dry"]', { timeout: 20000 });
  };
  await pick('AHU-1');
  const labels = await page.evaluate(() => [...document.querySelectorAll('[data-mp-eqwt]')].map((i) => i.getAttribute('aria-label')));
  ok(labels.join(' | ') === 'Dry weight (kg) | Fill weight (kg) | Curb or base weight (kg)', 'Properties: the three fields in kg', labels);
  ok((await T.pane('[data-mp-eqwtop]')) === 'Operating weight: not complete (dry weight, fill and curb not typed)', 'under them: not complete', await T.pane('[data-mp-eqwtop]'));
  const n0 = await T.changes();
  await T.type('dry', '850');
  ok((await T.pane('[data-mp-eqwtop]')) === 'Operating weight: not complete (fill and curb not typed)', 'dry typed: fill and curb not typed', await T.pane('[data-mp-eqwtop]'));
  await T.type('fill', '40');
  await T.type('curb', '120');
  ok((await T.pane('[data-mp-eqwtop]')) === 'Operating weight: 1,010 kg', 'Operating weight: 1,010 kg', await T.pane('[data-mp-eqwtop]'));
  ok((await T.changes()) === n0 + 3, 'three entries, three undo steps');
  await page.locator('[data-mp-eqwtop]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, '01-properties.png') });
  // not a weight: said, nothing changed
  await page.fill('[data-mp-eqwt="curb"]', '-5'); await page.press('[data-mp-eqwt="curb"]', 'Enter');
  await page.waitForTimeout(800);
  ok((await T.changes()) === n0 + 3 && (await page.inputValue('[data-mp-eqwt="curb"]')) === '120' && /Type a weight in kg/.test(await page.evaluate(() => document.querySelector('[data-status]')?.textContent || '')), 'a minus number is refused and said');

  await T.list();
  let R = await T.rows();
  console.log('        ' + JSON.stringify(R));
  ok(R.length === 3 && /^B-1 \/ Boiler \/ Level 1$/.test(R[0]) && R[1] === '⚠ dry weight not typed' && R[2] === 'AHU-1 / Air handler / Level 2 / 850 / 40 / 120 / 1,010', 'one row per piece; the boiler marked "dry weight not typed"', R);
  const totals = await T.pane('[data-mepcalc] [data-wt-totals]');
  ok(/Level 1: no total yet, 0 of 1 complete/.test(totals) && /Level 2: 1,010 kg, 1 of 1 complete/.test(totals), 'a total line per level', totals);
  ok((await T.pane('[data-mepcalc] [data-wt-top]')) === 'Top level: 1,010 kg, 1 of 1 complete', 'the top level line', await T.pane('[data-mepcalc] [data-wt-top]'));
  ok(/^Not weighed: 1 piece /.test((await T.pane('[data-mepcalc] [data-wt-notweighed]')) || ''), 'the diffuser with nothing typed is only counted', await T.pane('[data-mepcalc] [data-wt-notweighed]'));
  const fit = await page.evaluate(async () => { const tab = document.querySelector('[data-mepcalc] [data-mepc-tab="weights"]'); tab.scrollIntoView({ block: 'nearest', inline: 'end' }); await new Promise((r) => setTimeout(r, 500)); const a = tab.getBoundingClientRect(), p = document.querySelector('[data-mepcalc]').getBoundingClientRect(); return { text: tab.textContent, r: a.right, l: a.left, pr: p.right, pl: p.left }; });
  ok(fit.text === 'Equipment weights' && fit.r <= fit.pr + 1 && fit.l >= fit.pl - 1, 'the tab can be seen', fit);
  await page.screenshot({ path: path.join(SHOTS, '02-list.png') });

  // a click on a row selects the piece
  await page.evaluate(() => window.bimcraftMepEq.api.host.select([]));
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-wt-row="B-1"] [data-wt-pick]').click());
  await page.waitForTimeout(1500);
  await T.props();
  const picked = await page.evaluate(() => ({ tag: document.querySelector('[data-mp-eqtag]')?.value, said: document.querySelector('[data-mepcalc] [data-wt-say]')?.textContent || '' }));
  ok(picked.tag === 'B-1', 'a click on a row selects the boiler', picked);
  if (picked.tag !== 'B-1') await pick('B-1');
  await page.waitForSelector('[data-mp-eqwt="fill"]');
  await T.type('fill', '0');
  ok((await T.pane('[data-mp-eqwtop]')) === 'Operating weight: not complete (dry weight and curb not typed)', '0 for a fill counts as typed', await T.pane('[data-mp-eqwtop]'));

  await T.list();
  const csv = await T.download(() => page.click('[data-mepcalc] [data-wt-csv]'));
  const lines = csv.bytes.toString('utf8').trim().split('\n');
  console.log('        ' + JSON.stringify(lines));
  ok(csv.name === 'equipment-weights.csv' && lines[0] === 'Tag,Kind,Level,Dry (kg),Fill (kg),Curb (kg),Operating (kg),Note' && lines[1] === 'B-1,Boiler,Level 1,,0,,,dry weight not typed' && lines[2] === 'AHU-1,Air handler,Level 2,850,40,120,1010,' && lines.some((l) => l === '"Top level: 1,010 kg, 1 of 1 complete"'), 'Save as CSV writes the rows', lines);

  const hist = () => page.evaluate(() => window.bimcraftLive.editor.changes.map((c) => c.label + (c.by ? ' [' + c.by.kind + ']' : '')));
  console.log('        history before Save: ' + JSON.stringify(await hist()));
  const ifc = await T.download(() => page.click('[data-save]'));
  const txt = ifc.bytes.toString('utf8');
  ok(/'DryWeightKg',\$,IFCREAL\(850\.\)/.test(txt) && /IFCQUANTITYWEIGHT\('GrossWeight',\$,#\d+,1010\.,\$\)/.test(txt), 'the saved IFC has the weights and the gross weight', (txt.match(/.*(WeightKg|QUANTITYWEIGHT).*/g) || []).slice(0, 6));
  const file = path.join(SHOTS, 'weights.ifc');
  fs.writeFileSync(file, ifc.bytes);

  console.log('        history after Save: ' + JSON.stringify(await hist()));
  // undo steps back through each entry (the list on screen follows)
  const undo = async () => { const n = await T.changes(); await page.evaluate(() => document.querySelector('[data-undo]').click()); await page.waitForFunction((v) => window.bimcraftLive.editor.changes.length === v - 1, n, { timeout: 30000 }).catch(() => {}); await T.settled(); await page.waitForTimeout(800); };
  await undo();
  E = await T.eqs();
  ok(E.find((e) => e.tag === 'B-1').weights.fill === null && E.find((e) => e.tag === 'AHU-1').weights.curb === 120, 'undo 1: the boiler fill goes', E.map((e) => e.weights));
  await undo();
  R = await T.rows();
  ok(R.includes('⚠ curb not typed') && (await T.pane('[data-mepcalc] [data-wt-top]')) === 'Top level: no total yet, 0 of 1 complete', 'undo 2: the curb goes and the open list follows', R);
  await undo(); await undo();
  E = await T.eqs();
  ok(Object.values(E.find((e) => e.tag === 'AHU-1').weights).every((v) => v === null), 'undo 3 and 4: fill and dry go', E.map((e) => e.weights));
  await ctx.close();

  console.log('\n== the saved file, opened again in an inch model');
  const b = await open('ftin');
  const U = h(b.page);
  await b.page.setInputFiles('[data-file]', file);
  await b.page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 120000 });
  await b.page.waitForTimeout(3000);
  // a file just opened shows the model alone: its own Properties of equipment come with the drawing tools
  await b.page.evaluate(() => { if (!window.bimcraftMepEq?.api.S.on) document.querySelector('[data-model-toggle]').click(); });
  await b.page.waitForTimeout(4000);
  await U.list();
  R = await U.rows();
  console.log('        ' + JSON.stringify(R));
  ok(R.includes('AHU-1 / Air handler / Level 2 / 1,873.9 / 88.2 / 264.6 / 2,226.7') && R.includes('⚠ dry weight not typed'), 'the weights are there, shown in lb', R);
  await b.page.evaluate(() => document.querySelector('[data-mepcalc] [data-wt-row="AHU-1"] [data-wt-pick]').click());
  await b.page.waitForTimeout(2500);
  await U.props();
  await b.page.waitForSelector('[data-mp-eqwt="dry"]', { timeout: 20000 }).catch(() => {});
  const inch = await b.page.evaluate(() => ({ v: [...document.querySelectorAll('[data-mp-eqwt]')].map((i) => i.getAttribute('aria-label') + '=' + i.value), op: document.querySelector('[data-mp-eqwtop]')?.textContent }));
  ok(inch.v.join(' | ') === 'Dry weight (lb)=1873.9 | Fill weight (lb)=88.2 | Curb or base weight (lb)=264.6' && inch.op === 'Operating weight: 2,226.7 lb', 'Properties in lb', inch);
  if (inch.v.length) {
    await U.type('curb', '300');
    E = await U.eqs();
    ok(Math.abs(E.find((e) => e.tag === 'AHU-1').weights.curb - 136.0777) < 0.001, '300 lb typed is written as kg', E.map((e) => e.weights));
  }
  await b.page.screenshot({ path: path.join(SHOTS, '03-inch.png') });
  await b.ctx.close();
  ok(!errs.length, 'no console errors', errs);
} finally {
  await browser.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

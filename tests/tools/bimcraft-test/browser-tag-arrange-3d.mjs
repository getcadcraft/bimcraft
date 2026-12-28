#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1706: several marks of a saved 3D view lined up and straightened, in the real /lab/bimcraft page.
 *   flock /var/lock/cmp-browser.lock nice -n 10 timeout 200 node tools/bimcraft-test/browser-tag-arrange-3d.mjs */
import { start } from './mw-bim-harness.mjs';
const T = await start('mw1706t', 'mw1706t', {});
const { page, ok, shot } = T;
page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(90000);
const wait = (ms = 600) => page.waitForTimeout(ms);
const M = () => page.evaluate(() => window.bimcraftMarks3d.marks());
const press = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel).then(() => wait(900));
const undo = async () => { await page.keyboard.press('Control+z'); await wait(1500); };
const offs = async () => JSON.stringify((await M()).map((m) => [m.el, ...m.offset.map(Math.round)]).sort());
const picked = () => page.evaluate(() => document.querySelectorAll('[data-m3d][aria-selected="true"]').length);
const mid = async (i) => { const b = await page.locator('[data-m3d]').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pickAll = async () => { for (let i = 0; i < 3; i++) { if (i) await page.keyboard.down('Control'); await page.mouse.click(...await mid(i)); if (i) await page.keyboard.up('Control'); await wait(400); } };
let step = 'model';
try {
  await T.newPlan();
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.5; pv.render(); });
  await T.tool('wall');
  for (const [x, y] of [[0, 0], [7000, 0], [7000, 4500], [0, 4500], [0, 0]]) { await T.planClick(x, y); await T.settled(); }
  await page.keyboard.press('Escape'); await wait(150);
  await T.tool('door');
  for (const [x, y] of [[1200, 0], [3400, 0], [5600, 0]]) { await T.planClick(x, y); await T.settled(); }
  await page.keyboard.press('Escape'); await wait(150);
  await T.tool('select');
  await press('[data-model-toggle]');
  await page.evaluate(() => document.querySelector('[data-canvas]').viewer.view('iso')); await wait(1500);
  step = 'mark';
  await page.evaluate(() => window.ccInput.run('annot.tagmark')); await wait(1200);
  await press('[data-m3d-ask-save]'); await wait(1000);
  for (const d of (await page.evaluate(() => window.bimcraftMarks3d.seen())).filter((e) => e.of === 'door')) { const p = await T.spotOf(d.key); if (p) { await page.mouse.click(p.x, p.y); await wait(1500); } }
  await press('[data-m3d-mark]');
  ok((await M()).length === 3, 'three door marks in a saved 3D view', (await M()).length);
  step = 'ragged';
  for (let i = 0; i < 3; i++) { const [x, y] = await mid(i); await page.keyboard.down('Alt'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 25 * i + 40, y - 60 - 35 * i, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Alt'); await wait(1500); }
  const ragged = await offs();
  step = 'pick';
  await page.mouse.click(...await mid(0)); await wait(300); await pickAll();
  ok((await picked()) === 3, 'Ctrl+click picks the three marks', await picked());
  step = 'align';
  await page.selectOption('[data-m3d-align-side]', 'top'); await press('[data-m3d-align]'); await wait(900);
  const tops = (await M()).map((m) => m.y + (m.box ? (m.box[3] - m.box[1]) / 2 : 0));
  ok(Math.max(...tops) - Math.min(...tops) < 1.5, 'Align top in the 3D view', tops);
  await shot('3d-aligned');
  await undo(); ok((await offs()) === ragged, 'one Undo takes it back', [await offs(), ragged]);
  step = 'straighten';
  await pickAll(); await press('[data-m3d-straighten]'); await wait(900);
  const said = await page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  ok(/straightened/.test(said) && (await offs()) !== ragged, 'Straighten leaders moves them and says how many', said);
  await undo(); ok((await offs()) === ragged, 'one Undo takes the straightening back');
  step = 'nudge';
  await pickAll();
  const n0 = await M();
  await page.keyboard.press('ArrowRight'); await wait(1800);
  const dx = (await M()).map((m) => m.offset[0] - n0.find((q) => q.el === m.el).offset[0]);
  ok(dx.length === 3 && dx.every((v) => Math.abs(v - 96 / 25.4) < 1), 'an arrow moves every picked mark one paper millimeter', dx);
  await undo(); ok((await offs()) === ragged, 'one Undo takes the nudge back');
  step = 'drag';
  await pickAll();
  const g0 = await M(), [x, y] = await mid(0);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 50, y + 33, { steps: 6 }); await page.mouse.up(); await wait(1500);
  const d = (await M()).map((m) => { const q = g0.find((w) => w.el === m.el); return [m.offset[0] - q.offset[0], m.offset[1] - q.offset[1]]; });
  ok(d.every((q) => Math.abs(q[0] - d[0][0]) < 2 && Math.abs(q[1] - d[0][1]) < 2 && q[0] > 20), 'picked marks drag together', d);
} catch (e) { ok(false, 'script error at ' + step + ': ' + String(e.stack || e).slice(0, 400)); }
await T.finish();

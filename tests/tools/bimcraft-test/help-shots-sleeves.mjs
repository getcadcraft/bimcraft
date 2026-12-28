#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — capture tool. The step pictures of the help topic bimcraft/mep-against-structure § Make sleeves (MW.1279), from
 * /lab/bimcraft in the PRO-cad1 layout: two rooms and a floor, a cold water pipe and a duct through their walls.
 *   tools/gpu-remote/run.sh --session mw1279doc --lab --timeout 600 -- tools/bimcraft-test/help-shots-sleeves.mjs
 * PNGs in tmp/shots/mw-bim-1209/mw1279doc-*.png. */
import { start, BASE } from './mw-bim-harness.mjs';
const T = await start('mwbim1279doc', 'mw1279doc');
const { page, ok, shot, settled } = T;
page.setDefaultTimeout(90000);
const D = '/assets/apps/bimcraft/dev/';
const run = (fn) => page.evaluate(`(async () => { const D = '${D}', imp = (f) => import(D + f); const ed = window.bimcraftLive?.editor || window.bimcraftRes.api.ed();
  return (${fn})({ imp, ed }); })()`);
const wait = (ms = 1200) => page.waitForTimeout(ms);
const settle = async () => { await settled(); await wait(); };
const tidy = () => page.evaluate(() => { document.querySelectorAll('.nh-offer').forEach((n) => n.remove()); document.querySelector('[data-rcpt-close]')?.click(); });
const toTop = () => page.evaluate(() => { window.__toTop = (q) => { const e = document.querySelector(q), box = document.querySelector('[data-ws-model-scroll]'); if (e && box) box.scrollTop += e.getBoundingClientRect().top - box.getBoundingClientRect().top - 8; }; });
const openClash = async () => { await toTop(); await page.evaluate(() => { const d = document.querySelector('[data-clash-details]'); d.open = true; d.dispatchEvent(new Event('toggle')); window.__toTop('[data-mep-openings]'); }); };
const ring = (sel, n) => page.evaluate(({ sel, n }) => {
  const r = document.querySelector(sel).getBoundingClientRect(), add = (css, text) => { const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.textContent = text || ''; d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;' + css; document.body.appendChild(d); };
  add(`border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`);
  add(`width:40px;height:40px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 22px/34px Arial,sans-serif;text-align:center;left:${Math.max(4, r.right - 14)}px;top:${Math.max(4, r.top - 26)}px`, String(n));
}, { sel, n });
const clear = () => page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((n) => n.remove()));
const pic = async (n) => { await tidy(); await page.mouse.move(900, 885); await wait(900); await shot(n); await clear(); };

try {
  await T.ctx.addInitScript(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(BASE + '/lab/bimcraft?shot=1&shotv=0.16&workspace=pro-cad1', { waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 }).catch(() => {});
  if (await page.isVisible('[data-empty] [data-new]')) { await page.click('[data-empty] [data-new]'); await page.waitForSelector('dialog.bc-new'); await page.click('[data-new-ok]'); }
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 90000 });
  await settle(); await tidy();
  await run(async ({ imp, ed }) => {
    const O = await imp('model-ops.js'), M = await imp('mep-model.js');
    let L = O.snapshotModel(ed).levels.slice().sort((a, b) => a.elevation - b.elevation);
    if (L.length < 2) { ed.modelChange(O.newLevel({ name: 'Level 2', elevation: L[0].elevation + 3000, height: 3000 })); L = O.snapshotModel(ed).levels.slice().sort((a, b) => a.elevation - b.elevation); }
    const L1 = L[0].guid, P = [[0, 0], [8000, 0], [8000, 5000], [0, 5000]];
    ed.modelChange(O.drawWalls({ storey: L1, segs: P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: L[1].guid }));
    ed.modelChange(O.drawWalls({ storey: L1, segs: [{ a: [4500, 0], b: [4500, 5000] }], typeKey: 'int-2x4', topLevel: L[1].guid }));
    ed.modelChange(O.placeFloor({ storey: L1, seed: [2000, 2000], mode: 'room', kind: 'concrete' }));
    ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: [[-1200, 1500, 1200], [6500, 1500, 1200]] }));
    ed.modelChange(M.placeRun({ storey: L1, kind: 'duct', system: 'supply', shape: 'rect', w: 400, h: 250, points: [[2000, 3600, 2400], [9200, 3600, 2400]] }));
  });
  // direct writes: the page's own Undo then Redo rebuilds the 3D meshes the crossings are read from
  await settle(); await page.evaluate(() => document.querySelector('[data-undo]').click()); await settle(); await page.evaluate(() => document.querySelector('[data-act="redo"]').click()); await settle(); await wait(1500);
  await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click()); await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-model-fit]')?.click()); await wait(1500);
  await page.locator('.ws-ribbon-tabs').getByRole('tab', { name: 'Analyze' }).click(); await wait(500);
  await page.getByRole('button', { name: 'Interference Check' }).filter({ visible: true }).first().click(); await wait(1200);
  await openClash(); await page.click('[data-mep-openings]', { timeout: 5000 }); await page.waitForSelector('[data-mep-open-list]', { state: 'attached' }); await wait();
  await page.click('[data-mep-rules] > summary'); await wait(500);
  await openClash(); await wait(500);
  const rows = await page.$$eval('[data-mep-open-list] li', (l) => l.map((x) => x.textContent));
  console.log('rows ' + JSON.stringify(rows));
  ok(rows.length >= 4, 'crossings listed');
  await ring('[data-mep-rules]', 1); await pic('1-list');
  const n = await page.locator('[data-mep-open-tick]').count();
  for (let i = 0; i < n; i++) await page.check('[data-mep-open-tick="' + i + '"]');
  await openClash(); await page.evaluate(() => window.__toTop('[data-mep-open-list]')); await wait(500);
  await ring('[data-mep-sleeve-make]', 2); await pic('2-tick');
  await page.click('[data-mep-sleeve-make]'); await settle(); await wait(1500);
  const after = await page.$$eval('[data-mep-open-list] li', (l) => l.map((x) => x.getAttribute('data-mep-sleeve-state')));
  ok(after.filter((s) => s === 'made').length === n && n > 0, 'all ticked rows read made', after);
  await openClash(); await page.evaluate(() => window.__toTop('[data-mep-open-list]'));
  await page.evaluate(() => document.querySelector('[data-model-fit]')?.click()); await wait(1500);
  const c = await T.at(150, 1500); await page.mouse.move(...c);
  for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, -100); await wait(200); }
  await wait(1200);
  await ring('[data-mep-open-list] li:first-child', 3); await pic('3-made');
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 600)); }
await T.finish();

#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/** s-3357: service clearances on /lab/bimcraft (place a boiler, set clearances, draw a wall into them, turn, save, reopen). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/service-clearance');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const browser = await launch({ webgl: true });
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* private mode */ } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const waitStatus = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout: 90000 });
  const settled = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); };
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y);
    if (!(await page.evaluate(([a, b]) => document.elementFromPoint(a, b) === window.bimcraftPlan.view.canvas, [px, py]))) console.log('  note: (' + x + ', ' + y + ') is not on the plan canvas: ' + [px, py]);
    await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  const tool = async (name) => { await page.click('[data-res-tools] summary'); await page.click('[data-mtool="' + name + '"]'); };
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Plant room');
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Plant room/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.click('[data-model-layout="plan"]');
  await settled();
  const place = async (kind, x, y) => { await tool('equip'); await page.selectOption('[data-eq-kind]', kind); await planClick(x, y); await settled(); await page.keyboard.press('Escape'); };
  await place('boiler', 0, 0);
  ok(await page.evaluate(() => window.bimcraftMepEq.state.eqs.length) === 1, 'a boiler placed with the Equipment tool');
  const openSvc = async () => {
    if (!(await page.$eval('[data-clash-details]', (d) => d.open))) await page.click('[data-clash-details] > summary');
    await page.waitForSelector('[data-clr]');
    ok(!(await page.$eval('[data-clr]', (d) => d.open)), 'Service clearances starts folded');
    await page.click('[data-clr] > summary');
    await page.waitForSelector('[data-clr-show]');
  };
  await openSvc();
  ok(!(await page.isChecked('[data-clr-show]')) && !(await page.isChecked('[data-clr-warn]')), 'Show and Warn are off by default');
  const pickAt = async (x, y) => { await page.keyboard.press('Escape'); await planClick(x, y); await page.waitForTimeout(1500); };
  await pickAt(0, 0);
  if (!(await page.$('[data-clr-v]'))) await page.evaluate(() => { const e = window.bimcraftMepEq.state.eqs[0]; window.bimcraftMep.api.host.select([window.bimcraftMep.api.kb() + e.id]); });
  await page.waitForSelector('[data-clr-v="front"]', { timeout: 10000 });
  await page.fill('[data-clr-v="front"]', '800');
  await page.fill('[data-clr-v="left"]', '100');
  await page.fill('[data-clr-v="top"]', '300');
  const n0 = await page.evaluate(() => window.bimcraftLive.editor.changes.length);
  await page.click('[data-clr-apply]');
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => window.bimcraftLive.editor.changes.length) === n0 + 1, 'Set clearances is one undo step');
  ok(await page.inputValue('[data-clr-v="front"]').then((v) => /800/.test(v)), 'the value reads back', await page.inputValue('[data-clr-v="front"]'));
  ok(/Nothing is inside/.test(await page.textContent('[data-clr-state]')), 'alone: nothing inside', await page.textContent('[data-clr-state]'));
  await page.click('[data-clr-warn]');
  await page.click('[data-clr-show]');
  await page.waitForTimeout(1000);
  // a wall in front of the boiler (front = plan south)
  await page.click('[data-mtool="wall"]'); await planClick(-2000, -1050); await planClick(2000, -1050); await page.keyboard.press('Enter'); await settled(); await page.keyboard.press('Escape');
  await page.waitForTimeout(2500);
  const st = await page.textContent('[data-status]');
  ok(/Service clearance blocked: .*Front, missing/.test(st), 'drawing a wall into the front clearance warns', st);
  await page.evaluate(() => { const e = window.bimcraftMepEq.state.eqs[0]; window.bimcraftMep.api.host.select([window.bimcraftMep.api.kb() + e.id]); });
  await page.waitForSelector('[data-clr-short="front"]', { timeout: 10000 });
  const row = await page.textContent('[data-clr-short="front"]');
  ok(/required 800.*available \d+.*missing \d+.*In the way: /.test(row), 'the row gives required, available, missing and what is in the way', row);
  console.log('  row: ' + row);
  await page.screenshot({ path: path.join(SHOTS, '01-blocked.png') });
  await page.click('[data-model-layout="3d"]').catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SHOTS, '02-3d.png') });
  await page.click('[data-clr-short="front"]');
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => window.bimcraftMep.api.host.viewer().selection.size) === 2, 'a row selects the component and what blocks it');
  await page.click('[data-clr-checkall]');
  ok(/Components with clearances: 1\. Blocked sides: 1\./.test(await page.textContent('[data-clr-report]')), 'Check all clearances', await page.textContent('[data-clr-report]'));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-clr-csv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/"front","800"/.test(csv), 'CSV lists the blocked side', csv);
  // turned 180 degrees, the front faces away from the wall
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.evaluate(() => { const e = window.bimcraftMepEq.state.eqs[0]; window.bimcraftMep.api.host.select([window.bimcraftMep.api.kb() + e.id]); });
  for (let i = 0; i < 2; i++) { await page.waitForSelector('[data-mp-eqturn]', { timeout: 20000 }); await page.click('[data-mp-eqturn]'); await settled(); await page.waitForTimeout(1500); }
  await page.evaluate(() => { const e = window.bimcraftMepEq.state.eqs[0]; window.bimcraftMep.api.host.select([window.bimcraftMep.api.kb() + e.id]); });
  await page.waitForTimeout(2000);
  ok(await page.inputValue('[data-clr-v="front"]').then((v) => /800/.test(v)) && !(await page.$('[data-clr-short="front"]')), 'turned 180 degrees: values kept, the front faces away and is clear', await page.textContent('[data-clr]'));
  await page.screenshot({ path: path.join(SHOTS, '03-turned.png') });
  for (let i = 0; i < 2; i++) { await page.locator('[data-undo]').first().click(); await settled(); }
  await page.waitForTimeout(2500);
  // save as IFC and open again
  const [ifc] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save-ifc], [data-save]').click())]);
  const bytes = fs.readFileSync(await ifc.path());
  ok(bytes.includes('CadCraft_ServiceClearance'), 'the saved IFC holds the property set');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.setInputFiles('[data-file]', { name: 'plant.ifc', mimeType: 'application/octet-stream', buffer: bytes });
  await waitStatus(/^Opened /);
  await page.waitForTimeout(1500);
  if (!(await page.$eval('[data-clash-details]', (d) => d.open))) await page.click('[data-clash-details] > summary');
  await page.waitForSelector('[data-clr]');
  if (!(await page.$eval('[data-clr]', (d) => d.open))) await page.click('[data-clr] > summary');
  await page.click('[data-clr-checkall]');
  ok(/Components with clearances: 1\. Blocked sides: 1\./.test(await page.textContent('[data-clr-report]')), 'opened again: the clearance and the finding are there', await page.textContent('[data-clr-report]'));
  ok(!errs.length, 'no page errors', errs);
} catch (e) { fail++; console.log('  FAIL threw: ' + e.message); } finally { await browser.close(); }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

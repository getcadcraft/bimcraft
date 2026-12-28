#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cable-path.mjs — MW.1293 on the real /lab/bimcraft page: two trays at a right angle with a riser conduit at the end, one cable;
 * cc.cable_path_get in the Python console and Show path in Calculations › Cables (drawn over the model, gone when the panel closes).
 *   tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-cable-path.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/cable-path');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-addons:bimcraft', JSON.stringify({ on: { python: true } })); } catch (e) { /* private mode */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto(BASE + '/lab/bimcraft?space=paper&lang=en', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForSelector('.pyp-ta', { state: 'attached' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Cables');
  await page.fill('[data-new-levels]', '2');
  await page.fill('[data-new-height]', '5000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.waitForTimeout(1500);

  const run = async (code) => {
    await page.evaluate((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = 'import cadcraft as cc\n' + s; ta.dispatchEvent(new Event('input')); document.querySelector('.pyp-con').textContent = ''; [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === 'Run').click(); }, code);
    await page.waitForFunction(() => /Done in|Error on line|Traceback/.test(document.querySelector('.pyp-con').textContent), null, { timeout: 120000 });
    return page.evaluate(() => document.querySelector('.pyp-con').textContent);
  };
  const drawn = await run(`lv = cc.model_describe()['levels'][0]
g = lv.get('GlobalId') or lv.get('guid')
cc.carrier_add(level=g, kind='tray', points=[[0,0,2800],[6000,0,2800]])
cc.carrier_add(level=g, kind='tray', points=[[6000,0,2800],[6000,4000,2800]])
cc.carrier_add(level=g, kind='conduit', points=[[6000,4000,2800],[6000,4000,4300]])
print('DRAWN')`);
  ok(/DRAWN/.test(drawn), 'two trays at a right angle and a riser conduit drawn', drawn);

  // the panel: the list, Check, Show path
  await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
  const inPane = (sel) => page.evaluate((s) => document.querySelector('[data-mepcalc] ' + s).click(), sel);
  const said = () => page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-path-said]')?.textContent || '');
  const line = () => page.evaluate(() => window.bimcraftCablePathDrawn || null);
  await page.waitForSelector('[data-mepcalc] [data-mepc-tab="cables"]');
  await inPane('[data-mepc-tab="cables"]');
  const setList = () => page.evaluate(() => { const ta = document.querySelector('[data-mepcalc] [data-mepc-field="cables.csv"]'); ta.value = 'tag,od,n,from,to\nC1,10,1,"500,100,2800","6000,4100,4250"\nC2,10,1,"500,100,2800","0,3000,2800"\n'; ta.dispatchEvent(new Event('change')); });
  await setList();

  const got = await run(`import json
r = cc.cable_path_get(tag='C1')
print('R1=' + json.dumps(r))
print('R2=' + json.dumps(cc.cable_path_get(tag='C2')))`);
  const read = (k) => { const m = got.match(new RegExp(k + '=(\\{.*\\})')); try { return JSON.parse(m[1]); } catch (e) { return null; } };
  const r = read('R1'), n = read('R2');
  console.log('        ' + JSON.stringify(r));
  console.log('        ' + JSON.stringify(n));
  ok(r && r.found === true && r.carriers.length === 3 && r.runs.map((x) => x.kind).join() === 'tray,tray,conduit', 'Python: found, three carriers in order', got);
  if (r) {
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const legs = r.points.slice(1).reduce((s, q, i) => s + (q.hop || r.points[i].hop ? 0 : d(q, r.points[i])), 0);
    ok(r.points[0].x === 500 && r.points[0].y === 100 && r.points.at(-1).y === 4100 && r.points.every((q, i) => !i || d(q, r.points[i - 1]) > 0.5), 'points from the first end to the second, none doubled', r.points);
    ok(r.bends.length === 2 && r.bends.every((b) => Math.abs(b.angle_deg - 90) < 0.2) && r.bends[0].x === 6000 && r.bends[0].y === 0 && r.bends[1].y === 4000, 'two bends: the tray corner and the turn up into the conduit', r.bends);
    ok(Math.abs(legs - r.length_mm) <= 1 && Math.abs(r.runs.reduce((s, x) => s + x.length_mm, 0) - r.length_mm) <= 1 && r.length_mm > 10000 && Math.abs(r.schedule_length_m - (r.length_mm * 1.1 + 2000) / 1000) <= 0.06, 'the legs and the runs add to length_mm; the schedule length follows', { legs, len: r.length_mm, s: r.schedule_length_m });
  }
  ok(n && n.found === false && n.why === 'ends' && n.reason === 'end not on a carrier', 'the cable with an end too far: found false and the reason', n);

  await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
  await setList();
  const check = async () => { await inPane('[data-mepc-check="cables"]'); await page.waitForSelector('[data-mepcalc] [data-mepc-path]'); };
  await check();
  ok((await line()) === null, 'no path drawn before Show path');
  // show the 3D view so that the line can be seen
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /^3D( view)?$/.test(x.textContent.trim())); b?.click(); });
  await page.waitForTimeout(1500);
  const pick = (tag) => page.evaluate((t) => { const s = document.querySelector('[data-mepcalc] [data-mepc-pick]'); s.value = t; s.dispatchEvent(new Event('change')); }, tag);
  await pick('C1');
  await inPane('[data-mepc-path]');
  await page.waitForTimeout(800);
  const one = await line();
  ok(one && one.points === r?.points.length && one.meshes >= one.points + 1, 'Show path draws the line over the model', one);
  ok(/C1: .*2 bends/.test(await said()), 'the line under the button', await said());
  await page.screenshot({ path: path.join(SHOTS, '01-path.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  ok((await line()) === null && (await said()) === '', 'Escape takes it away');
  await inPane('[data-mepc-path]');
  await page.evaluate(() => document.querySelector('#bc-tab-props, [data-rtab="props"]')?.click());
  await page.waitForTimeout(500);
  ok((await line()) === null, 'closing the panel (another tab) takes it away');
  await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
  await check();
  await inPane('[data-mepc-path]');
  await check();
  ok((await line()) === null, 'a new result takes it away');
  await inPane('[data-mepc-path]');
  ok((await line()) !== null, 'drawn again');
  await run(`cc.carrier_add(level=cc.model_describe()['levels'][0].get('GlobalId') or cc.model_describe()['levels'][0].get('guid'), kind='tray', points=[[0,6000,2800],[2000,6000,2800]])
print('MORE')`);
  ok((await line()) === null, 'an edit of the model takes it away');
  await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
  await inPane('[data-mepc-tab="cables"]');
  await setList();
  await check();
  await inPane('[data-mepc-path]');
  await inPane('[data-mepc-tab="pipes"]');
  ok((await line()) === null, 'another calculation takes it away');
  await inPane('[data-mepc-tab="cables"]');
  await check();
  await pick('C2');
  await inPane('[data-mepc-path]');
  ok((await line()) === null && /C2 has no path: an end/.test(await said()), 'a cable with no route: the reason, nothing drawn', await said());
  await page.screenshot({ path: path.join(SHOTS, '02-none.png') });
  ok(!errs.length, 'no console errors', errs);
} finally {
  await browser.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

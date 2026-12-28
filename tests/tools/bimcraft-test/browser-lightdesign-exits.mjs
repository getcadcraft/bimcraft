#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-lightdesign-exits.mjs — MW.1297 in the real page: emergency lighting read at the exits (/lab/bimcraft: a 6 × 4 m room with a door to outside and one to
 * another room; /lab/cadcraft: exit points typed).
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1297 --lab --timeout 600 -- tools/bimcraft-test/browser-lightdesign-exits.mjs
 */
import fs from 'node:fs';
import { openLab, BASE } from './bk-page.mjs';
import * as G from '../gpu-remote/browser.mjs';

const remote = !!process.env.CC_LAB_COOKIE;
const L = await openLab({ tag: 'mw1297', units: 'mm', launcher: remote ? { launch: G.launch, labCookie: G.labCookie } : null });
const { page, ok, inPage } = L;
const ld = (k) => `[data-ld="${k}"]`;
let failed = 0;
const texts = (sel) => page.$$eval(sel, (a) => a.map((x) => x.textContent.trim()));
const exitRows = () => texts('[data-ld-emcheck^="exit:"]');
const enable = async () => {
  await page.evaluate(() => window.ccAddons.loader.setEnabled('lightdesign', true));
  await page.waitForFunction(() => window.ccAddons.list().find((x) => x.id === 'lightdesign')?.state === 'active', null, { timeout: 30000 });
};
const calc = async () => { await page.click(ld('calc')); await page.waitForSelector('[data-ld-emres]', { timeout: 30000 }); };
const grid4 = () => page.evaluate(() => { const a = window.ccLightDesign; Object.assign(a.state, { mode: 'grid', nx: 2, ny: 2, emEvery: 1, emShare: 100 }); a.render(); });
const report = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(ld('report'))]); return fs.readFileSync(await dl.path(), 'utf8'); };
try {
  await L.newBuilding({ name: 'Exits', levels: 1, height: '3000 mm' });
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  const settled = async () => { await L.settled(); await page.waitForTimeout(400); await L.settled(); };
  const rooms = async (name) => { if (!(await page.isVisible(`[data-mtool="${name}"]`))) await page.click('[data-space-tools] > summary'); await page.click(`[data-mtool="${name}"]`); await settled(); };
  const drag = async (a, b) => { const p = await L.at(...a), q = await L.at(...b); await page.mouse.move(...p, { steps: 2 }); await page.mouse.down(); await page.mouse.move(...q, { steps: 8 }); await page.mouse.up(); await settled(); };
  await rooms('drawroom');
  await page.selectOption('[data-rd-type]', 'generic-100');
  await drag([0, 0], [6000, 4000]);
  await rooms('drawroom');
  await drag([6100, 0], [9100, 4000]);
  await page.click('[data-mtool="door"]'); await settled();
  await L.mouseClick(-50, 2000); await settled();   // the outside wall
  await L.mouseClick(6050, 2000); await settled();   // the wall shared with the second room
  const n = await inPage(() => window.bimcraftPlan.state.data.openings.filter((o) => o.kind === 'door').length);
  ok(n === 2, 'two rooms of 6 × 4 and 3 × 4 m, two doors', n);

  await enable();
  await page.click('[data-rtab="addon-lightdesign-lightdesign"]');
  await page.waitForSelector('[data-ld-root]', { state: 'attached', timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-ld="roompick"] option').length >= 3, null, { timeout: 20000 });
  const idx = await inPage(() => window.ccLightDesign.result.rooms.findIndex((r) => Math.abs(r.area - 24) < 0.5));
  await page.selectOption(ld('roompick'), String(idx));
  await grid4();
  await page.check(ld('emOn'));
  const doors = await page.$$eval('[data-ld-exit]', (a) => a.map((x) => ({ name: x.dataset.ldExit, on: x.checked, text: x.closest('label').textContent })));
  ok(doors.length === 2 && doors.filter((d) => d.on).length === 1 && doors.find((d) => d.on).text.includes('leads outside') && !doors.find((d) => !d.on).text.includes('leads outside'),
    'Exits lists the room\'s two doors by name; only the door to outside is ticked: ' + JSON.stringify(doors));
  ok(await page.inputValue(ld('emExitMin')) === await page.inputValue(ld('emRouteMin')) && await page.inputValue(ld('emExitWithin')) === '2000', 'Minimum at an exit starts from the route minimum; Within 2000');
  await page.fill(ld('emRouteMin'), '2'); await page.dispatchEvent(ld('emRouteMin'), 'change');
  ok(await page.inputValue(ld('emExitMin')) === '2', 'it follows a typed route minimum');
  await page.fill(ld('emExitMin'), '1'); await page.dispatchEvent(ld('emExitMin'), 'change');
  await page.fill(ld('emRouteMin'), '1'); await page.dispatchEvent(ld('emRouteMin'), 'change');
  await calc();
  let rows = await exitRows();
  const outsideName = doors.find((d) => d.on).name;
  ok(rows.length === 1 && rows[0].includes(outsideName) && /[✓✗]/.test(rows[0]) && /\(\d+\.\d\d\)/.test(rows[0]), 'one row, for the ticked door: ' + rows.join(' | '));
  const facts = await inPage(() => { const e = window.ccLightDesign.result.result.emergency; return e.exits.map((x) => ({ x: Math.round(x.x), y: Math.round(x.y), min: x.min, lo: Math.min(...x.values), n: x.points.length })); });
  ok(facts.length === 1 && facts[0].min === facts[0].lo && facts[0].n > 100 && facts[0].min > 0, 'the value is the lowest floor point near the door: ' + JSON.stringify(facts));
  await L.shot('1-one-exit');

  await page.check(`[data-ld-exit="${doors.find((d) => !d.on).name}"]`);
  await calc();
  rows = await exitRows();
  ok(rows.length === 2, 'ticking the second door gives a second row: ' + rows.join(' | '));
  const html = await report();
  ok(doors.every((d) => html.includes(d.name + ': lowest lux near the exit')) && /Not checked against the standard/.test(html) && (html.match(/data-exit=/g) || []).length === 2, 'the report has both rows, the sentence and two marks on its plan');
  ok(await inPage(() => { const c = document.querySelector('[data-ld-map]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 10 && d[i + 1] === 125 && d[i + 2] === 60) k++; return k; }) > 20, 'the plan in the panel carries the exit marks');
  await page.locator('[data-ld-map]').scrollIntoViewIfNeeded(); await L.shot('2-two-exits');

  for (const d of doors) await page.uncheck(`[data-ld-exit="${d.name}"]`);
  await calc();
  rows = await exitRows();
  const html2 = await report();
  ok(rows.length === 0 && !html2.includes('near the exit') && !/data-exit=/.test(html2), 'both unticked: no exit rows in the result or the report');

  // ---- CadCraft: no doors known, exit points typed
  await page.goto(BASE + '/lab/cadcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.cadcraft?.host && !!window.ccAddons, null, { timeout: 60000 });
  await enable();
  await page.waitForFunction(() => !!window.ccLightDesign, null, { timeout: 20000 });
  for (let k = 0; k < 8 && !(await page.isVisible('[data-ld-root]')); k++) {
    await inPage(() => { const b = document.querySelector('[data-rtab*="lightdesign"]'); if (b) b.click(); const r = document.querySelector('[data-ld-root]'); r?.closest('details')?.setAttribute('open', ''); });
    if (!(await page.isVisible('[data-ld-root]'))) await inPage(() => document.querySelector('[data-ld-root]')?.closest('section')?.querySelector('h2,h3,summary,button')?.click());
    await page.waitForTimeout(700);
  }
  await page.fill(ld('outline'), '0, 0\n6000, 0\n6000, 4000\n0, 4000'); await page.dispatchEvent(ld('outline'), 'change');
  await grid4();
  await page.check(ld('emOn'));
  ok(!(await page.$('[data-ld-exit]')) && await page.isVisible(ld('emExits')), 'CadCraft: a box for the exit points');
  await page.fill(ld('emExits'), '0, 2000\n6000, 2000'); await page.dispatchEvent(ld('emExits'), 'change');
  await calc();
  rows = await exitRows();
  ok(rows.length === 2 && rows[0].includes('Exit 1') && rows[1].includes('Exit 2'), 'the same rows, named Exit 1 and Exit 2: ' + rows.join(' | '));
  await L.shot('3-cadcraft');
  await page.fill(ld('emExits'), '9000, 2000'); await page.dispatchEvent(ld('emExits'), 'change');
  await page.click(ld('calc'));
  await page.waitForSelector('[data-ld-em-error]', { timeout: 20000 });
  ok(/Exit 1 is outside the room/.test(await page.textContent('[data-ld-em-error]')), 'a point outside the room is refused in words');
} catch (e) {
  failed = 1; console.log('  FAIL ' + String(e.message || e).split('\n').slice(0, 4).join(' / '));
  await L.shot('failed').catch(() => {});
}
const code = L.done();
await L.close();
process.exit(code || failed);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** FX.1388: /lab/bimcraft measures a round room with no stated figures from its circle (space schedule), and the carbon check runs on the round parts. */
// lane: browser
// gpu-with: tools/curves/round.ifc tools/cadcraft-test/msg1206-harness.mjs
import path from 'node:path';
import { start, finish, ok, REPO } from '../cadcraft-test/msg1206-harness.mjs';

const IFC = path.join(REPO, 'tools/curves/round.ifc'), PI = Math.PI;
const H = await start('fx1388', 'fx1388b');
const first = await H.open({});
const page = await first.ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('https://getcadcraft.com/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
await page.setInputFiles('#bc-file', IFC);
await page.waitForFunction(() => { const s = document.querySelector('[data-qto-sec]'); return s && !s.hidden; }, null, { timeout: 90000 });
await page.evaluate(() => { window.bimcraftQto.set({ view: 'spaces', scope: 'all' }); document.querySelector('[data-qto-details]').open = true; });
await page.waitForSelector('[data-qto-table] tbody tr', { state: 'attached', timeout: 30000 });
const row = await page.evaluate(() => [...document.querySelectorAll('[data-qto-table] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)).find((r) => r[1] === 'roundroom' || r[0] === 'roundroom'));
console.log(JSON.stringify(row));
const num = (s) => parseFloat(String(s).replace(/,/g, ''));
ok(row && Math.abs(num(row[3]) - PI * 4) < 1e-3, 'room r 2 m: floor area π·4 = 12.5664 m² (drawn 36 sides: 12.50)', row && row[3]);
ok(row && Math.abs(num(row[4]) - PI * 12) < 1e-3, 'and volume π·4·3 = 37.6991 m³', row && row[4]);
await page.evaluate(() => { document.querySelector('[data-rtab="energy"]').click(); const d = document.querySelector('[data-energy-carbon]').closest('details'); d.open = true; });
await page.waitForSelector('[data-carbon-check]', { state: 'attached', timeout: 30000 });
await page.evaluate(() => document.querySelector('[data-carbon-check]').click());
await page.waitForSelector('[data-carbon-result]', { state: 'attached', timeout: 60000 });
const parts = await page.evaluate(async () => {
  const M = await import(document.querySelector('script[type="module"][src*="bimcraft.js"]')?.src.replace(/bimcraft\.js.*$/, 'carbon-calc.js') || '/assets/apps/bimcraft/dev/carbon-calc.js');
  return { said: document.querySelector('[data-carbon-say]').textContent, result: document.querySelector('[data-carbon-result]').innerText.replace(/\s+/g, ' ').slice(0, 400), has: typeof M.calcCarbonModel };
});
console.log(JSON.stringify(parts));
// the one column with a material: its mass is π·0.15²·3 m³ × the concrete factor's density (a whole number of kg/m³); the drawn mesh is 0.5% less
const mass = parseFloat((parts.result.match(/Mass counted: ([\d,.]+) kg/) || [])[1]?.replace(/,/g, '')), density = mass / (PI * 0.0225 * 3);
ok(mass > 0 && Math.abs(density - Math.round(density / 50) * 50) < 0.5, 'the carbon pane counts the round column by its true volume', mass + ' kg = ' + density.toFixed(2) + ' kg/m³');
await page.screenshot({ path: path.join(H.SHOTS, 'bimcraft.png') });
ok(errors.length === 0, 'no errors on the page', errors.join(' | '));
await H.done(); finish();

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** FX.1388: in the lab, TakeoffCraft's model takeoff and BimCraft's carbon figures give true volumes for round columns, openings and a sphere. */
// lane: browser
// gpu-with: tools/curves/round.ifc tools/cadcraft-test/msg1206-harness.mjs
import path from 'node:path';
import { start, finish, ok, REPO } from '../cadcraft-test/msg1206-harness.mjs';

const IFC = path.join(REPO, 'tools/curves/round.ifc'), PI = Math.PI;
const H = await start('fx1388', 'fx1388');
const first = await H.open({});   // the signed-in session
const page = await first.ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('https://getcadcraft.com/lab/takeoffcraft?space=paper');
await page.waitForFunction(() => window.takeoffcraft?.ready === true && !!window.takeoffcraft.recovery, null, { timeout: 30000 });
if (await page.evaluate(() => window.takeoffcraft.recovery) === 'asking') { await page.click('[data-autosave-discard-all]'); await page.waitForTimeout(500); }
await page.setInputFiles('[data-file-pdf]', IFC);
await page.waitForSelector('[data-model-dialog][open] [data-mt-row]', { timeout: 60000 });
await page.selectOption('[data-mt-units]', 'metric');
const rows = (await page.locator('[data-mt-row]').allInnerTexts()).map((r) => r.replace(/\s+/g, ' ').trim());
console.log(rows.join('\n'));
const has = (start, vol) => rows.some((r) => r.startsWith('No type named ' + start) && r.includes(vol + ' m³'));
const columns = PI * 0.0225 * 3 + PI * (0.04 - 0.0361) * 3 + PI * 0.04 * 2 + (PI * 0.0225 * 3 - 0.004) + 0.5;
ok(has('Quantities', columns.toFixed(2)), 'columns (round, hollow, mapped, one with an opening, one stated): ' + columns.toFixed(2) + ' m³');
ok(has('3', (3 * (0.8 - PI * 0.01) * 0.2).toFixed(2)), 'slabs with round holes and a round opening');
ok(has('2', (0.06 + 4 / 3 * PI * 0.125).toFixed(2)), 'a box beam and a sphere read ' + (0.06 + 4 / 3 * PI * 0.125).toFixed(2) + ' m³ (the drawn sphere is 0.57)');
ok(rows.some((r) => r.includes((4 * 3 - PI).toFixed(2) + ' m²') && r.includes(((4 * 3 - PI) * 0.2).toFixed(2) + ' m³')), 'a wall with a round window: ' + (4 * 3 - PI).toFixed(2) + ' m² of face (the drawn one is 8.87)');
ok(errors.length === 0, 'no errors on the page', errors.join(' | '));
await page.screenshot({ path: path.join(H.SHOTS, 'takeoff.png') });
await H.done(); finish();

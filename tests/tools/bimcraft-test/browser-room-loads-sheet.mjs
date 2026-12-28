#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1288 in the real /lab/bimcraft page on the showcase house: cc.room_loads_get() in the Python console before and after the loads are worked out;
 * the Room loads in detail schedule in the panel and saved as CSV; both Room loads schedules placed on a sheet; a wall made longer, the loads worked out again, the sheet shows the new figures.
 * gpu-with: fixtures/showcase/bimcraft-house.ifc
 *   tools/gpu-remote/run.sh --session mw1288 --lab --timeout 600 -- tools/bimcraft-test/browser-room-loads-sheet.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT } from './mw-bim-harness.mjs';
const T = await start('mwbim1288', 'mw1288');
const { page, ok, shot } = T;
page.setDefaultTimeout(90000);
const wait = (ms) => page.waitForTimeout(ms);
const py = async (code) => {
  await page.evaluate((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = s; ta.dispatchEvent(new Event('input')); document.querySelector('.pyp-con').textContent = '';
    [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === 'Run').click(); }, code);
  await page.waitForFunction(() => /Done in|Error|Traceback/.test(document.querySelector('.pyp-con').textContent), null, { timeout: 150000 });
  await wait(200);
  return page.evaluate(() => document.querySelector('.pyp-con').textContent);
};
const json = (out) => { const m = out.match(/JSON(\{.*?\})END/s); if (!m) throw new Error('no JSON in: ' + out.slice(-600)); return JSON.parse(m[1]); };
const LOADS = 'import json\nimport cadcraft as cc\nr = cc.room_loads_get()\nprint("JSON" + json.dumps(r) + "END")';
const table = () => page.evaluate(() => { const c = (s) => [...document.querySelectorAll(s)].map((x) => x.textContent); return { head: c('[data-msched] thead th'), rows: [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.cells].map((x) => x.textContent)), foot: c('[data-msched] tfoot td') }; });
const workOut = async () => {
  await page.click('[data-rtab="daylight"]');
  await page.click('[data-day-run]');
  await page.waitForSelector('[data-energy]');
  if (await page.locator('[data-day-sun-table]').count() === 0) {   // the house names no site: a place is typed and the sun worked out, so the peak has its hour
    await page.waitForSelector('[data-day-sun]', { state: 'attached', timeout: 120000 });
    await page.evaluate(() => { document.querySelector('[data-day-sun]').open = true; });
    for (const [k, v] of [['lat', '51.5'], ['lon', '0']]) if (await page.locator('[data-day-sky="' + k + '"]').count()) { await page.fill('[data-day-sky="' + k + '"]', v); await page.press('[data-day-sky="' + k + '"]', 'Tab'); await wait(500); }
    await page.click('[data-day-sun-run]');
    await page.waitForSelector('[data-day-sun-table]', { timeout: 120000 });
  }
  await page.evaluate(() => { document.querySelector('[data-energy]').open = true; });
  await page.click('[data-energy-run]');
  await page.waitForSelector('[data-energy-row]');
  await wait(600);
};
const sheetText = async () => {
  await page.evaluate(() => document.querySelector('[data-pb-newsheet]').click());
  await page.waitForSelector('[data-sh-dialog][open]');
  await wait(800);
  return true;
};
try {
  await page.addInitScript(() => { try { localStorage.setItem('cc-addons:bimcraft', JSON.stringify({ on: { python: true } })); } catch { /* none */ } });
  await T.load(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc')), 'house.ifc');
  await page.waitForSelector('.pyp-ta', { state: 'attached', timeout: 60000 });
  console.log('== 1. the script call before the loads are worked out');
  const before = json(await py(LOADS));
  ok(before.worked_out === false && /not been worked out/.test(before.message) && !before.rooms && !before.totals, 'cc.room_loads_get() says in words that the loads are not worked out, no zeros', before);
  console.log('== 2. work out the loads; Room loads in detail');
  await workOut();
  const n = await page.locator('[data-energy-row]').count();
  await page.click('[data-energy-roomloads]');
  await page.waitForSelector('[data-rl-table]', { timeout: 30000 });
  ok(await page.locator('[data-msched-kind] option[value="roomloadsdetail"]').count() === 1, 'the Schedules list has Room loads in detail');
  const first = await table();
  await page.selectOption('[data-msched-kind]', 'roomloadsdetail');
  await page.waitForSelector('[data-rl-detail]', { timeout: 30000 });
  const d = await table();
  console.log('   ' + JSON.stringify(d.head) + '\n   ' + JSON.stringify(d.rows[0]) + '\n   ' + JSON.stringify(d.foot));
  ok(n >= 2 && d.head.length === 14 && d.rows.length === n && d.rows.every((r) => r.length === 14), 'one line per room, 14 columns', [n, d.head.length, d.rows.length]);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  ok(d.rows.every((r, i) => r[5] === first.rows[i][9] && r[12] === first.rows[i][10]), 'heat loss and cooling peak are those of the Room loads schedule', d.rows.map((r) => [r[5], r[12]]));
  ok(d.foot.length >= 13 && [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every((j) => near(Number(d.foot[j]), d.rows.reduce((s, r) => s + Number(r[j]), 0), n / 2 + 0.01)), 'a total line that adds up', d.foot);
  await shot('01-detail');
  const got = json(await py(LOADS));
  ok(d.rows.some((r) => /^\d\d:\d\d$/.test(r[13]) && Number(r[11]) > 0) && got.rooms.some((r) => /^\d\d:\d\d$/.test(r.cool.peak_at || '')), 'the sun and the hour of the peak', d.rows.map((r) => [r[11], r[13]]));
  ok(got.worked_out === true && got.unit === 'W' && got.rooms.length === n && Math.round(got.totals.heat.total) === Number(d.foot[5]) && Math.round(got.totals.cool.total) === Number(d.foot[12]) && got.inputs.ti > 0, 'cc.room_loads_get(): the rooms, figures, inputs and totals, the same as the table', got.totals);
  console.log('== 3. CSV');
  const dl = page.waitForEvent('download', { timeout: 30000 });
  await page.evaluate(() => document.querySelector('[data-msched-csv]').click());
  const f = await dl, csvPath = path.join(ROOT, 'tmp/shots/mw-bim-1209', 'mw1288-detail.csv');
  await f.saveAs(csvPath);
  const csv = fs.readFileSync(csvPath, 'utf8');
  console.log('   ' + f.suggestedFilename() + ' | ' + csv.split(/\r?\n/).slice(0, 2).join(' | '));
  ok(/room loads in detail\.csv$/i.test(f.suggestedFilename()) && /Heating: fabric \(W\)/.test(csv) && /Hour of the peak/.test(csv) && csv.includes(d.foot[12]) && csv.trim().split(/\r?\n/).length >= n + 2, 'saved as CSV with the headings, every room and the total', f.suggestedFilename());
  console.log('== 4. on a sheet');
  await sheetText();
  const offered = await page.evaluate(() => ['roomloads', 'roomloadsdetail'].map((k) => document.querySelector('[data-sh-add="schedule:' + k + '"]')?.textContent || null));
  console.log('   offered ' + JSON.stringify(offered));
  ok(!!offered[0] && !!offered[1], 'placing a schedule on a sheet offers Room loads and Room loads in detail', offered);
  const stageWords = () => page.evaluate(() => [...document.querySelectorAll('[data-sh-stage] svg text')].map((x) => x.textContent));
  await page.evaluate(() => document.querySelector('[data-sh-add="schedule:roomloads"]').click());
  await wait(1500);
  const w1 = await stageWords();
  ok(w1.includes('Room loads') && first.rows.every((r) => w1.includes(r[9]) && w1.includes(r[10])) && w1.includes(first.foot[9]), 'the sheet shows the same heat loss and cooling peak lines and total as the panel', [first.foot, w1.slice(0, 60)]);
  await shot('02-sheet');
  await page.evaluate(() => document.querySelector('[data-sh-add="schedule:roomloadsdetail"]').click());
  await wait(1500);
  const w2 = await stageWords();
  ok(w2.includes('Room loads in detail') && d.rows.every((r) => w2.includes(r[5]) && w2.includes(r[12])), 'Room loads in detail is on the sheet too', w2.slice(-80));
  await shot('03-sheet-both');
  await page.click('[data-sh-save]');
  await wait(1500);
  const sheetId = await page.evaluate(() => [...document.querySelectorAll('[data-pb-sheet]')].map((b) => b.dataset.pbSheet).at(-1));
  console.log('   sheet saved ' + sheetId);
  await page.evaluate(() => document.querySelector('[data-sh-dialog][open]')?.close());
  await wait(500);
  console.log('== 5. a wall made longer, the loads worked out again, the sheet again');
  const changed = await py('import json\nimport cadcraft as cc\nbest = None\nfor w in cc.walls_list()["walls"]:\n    if best is None or w["length"] > best["length"]:\n        best = w\nax = best["b"][0] - best["a"][0]; ay = best["b"][1] - best["a"][1]\nk = 1500 / best["length"]\nr = cc.wall_change(guid=best["guid"], b=[best["b"][0] + ax * k, best["b"][1] + ay * k])\nprint("JSON" + json.dumps({"was": best["length"], "now": r.get("length")}) + "END")');
  const c = json(changed);
  ok(c.now > c.was + 1000, 'a wall was made longer', c);
  await page.evaluate(() => document.querySelector('.pyp-close, [data-pyp-close]')?.click());
  await wait(2500);
  await workOut();
  const after = json(await py(LOADS));
  console.log('   totals before ' + JSON.stringify([got.totals.heat.total, got.totals.cool.total]) + ' after ' + JSON.stringify([after.totals.heat.total, after.totals.cool.total]));
  ok(after.worked_out && after.totals.heat.total !== got.totals.heat.total, 'the loads changed with the longer wall', after.totals);
  await page.evaluate((id) => document.querySelector('[data-pb-sheet="' + id + '"]').click(), sheetId);
  await page.waitForSelector('[data-sh-dialog][open]');
  await wait(2000);
  const newHeat = String(Math.round(after.totals.heat.total));
  const w3 = await stageWords();
  ok(w3.includes('Room loads') && w3.some((x) => /^\d+$/.test(x) && Math.abs(Number(x) - after.totals.heat.total) <= 0.55) && !w3.includes(d.foot[5]), 'the placed schedule shows the new total (' + d.foot[5] + ' to ' + newHeat + ' W)', w3.slice(-80));
  await shot('04-sheet-after');
  ok(T.problems ? T.problems.length === 0 : true, 'no errors in the page', T.problems);
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 900)); await shot('99-error').catch(() => {}); }
await T.finish();

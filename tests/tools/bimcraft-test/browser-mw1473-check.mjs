#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1473: mark a frame analysis run and the room loads as checked, in the real /lab/bimcraft page (and DetailCraft shows no mark).
 *   tools/gpu-remote/run.sh --session mw1473 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1473-check.mjs
 * gpu-with: fixtures/showcase/bimcraft-house.ifc */
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT, BASE } from './mw-bim-harness.mjs';
const T = await start('mwbim1473', 'mw1473');
const { page, ok, shot } = T;
page.setDefaultTimeout(90000);
page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e.message).slice(0, 600)));
const wait = (ms) => page.waitForTimeout(ms);
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
const line = () => text('[data-fa-check-line]');
const status = () => text('[data-status]');
const download = async (click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), click()]); return fs.readFileSync(await d.path()); };
const run = async () => {
  await page.click('[data-fa-run]');
  await page.waitForSelector('[data-fa-table]');
  await wait(600);
};
const csv = async () => (await download(() => page.click('[data-fa-csv]'))).toString('utf8').replace(/^﻿/, '');
const pdf = async () => (await download(() => page.click('[data-fa-pdf]'))).toString('latin1');
const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
const saved = () => page.evaluate(() => Array.from(window.bimcraftLive.editor.save()));
const undo = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await wait(2500); };
const mark = async (sel, name, note = '') => {
  await page.click(sel);
  await page.waitForSelector('[data-cc-dialog][open]');
  if (name !== null) await page.fill('[data-cc-name]', name);
  if (note) await page.fill('[data-cc-note]', note);
  await page.click('[data-cc-ok]');
  await wait(900);
};
try {
  console.log('== 1. a portal frame; Run; Mark as checked');
  await T.newPlan();
  if (!(await page.isVisible('[data-portal-frame]'))) await page.click('[data-res-tools] > summary');
  await page.click('[data-portal-frame]');
  await page.waitForSelector('[data-pf-dlg][open]');
  await page.click('[data-pf-new]');
  await page.waitForSelector('[data-pf-field="span"]');
  await page.click('[data-pf-apply]');
  await page.waitForSelector('[data-pf-dlg]', { state: 'detached' });
  await T.settled();
  await page.click('[data-rtab="analysis"]');
  await page.waitForSelector('[data-fa-run]');
  await run();
  const d = await today();
  ok(await line() === 'Not checked', 'after Run: Not checked', await line());
  await page.click('[data-fa-check-mark]');
  await page.waitForSelector('[data-cc-dialog][open]');
  ok(await page.inputValue('[data-cc-name]') === '' && await page.isDisabled('[data-cc-ok]'), 'the name box starts empty and OK waits for a name');
  await page.fill('[data-cc-name]', 'Ada Example');
  await page.click('[data-cc-ok]'); await wait(900);
  ok(await line() === 'Checked by Ada Example on ' + d, 'marked: Checked by Ada Example on today', await line());
  ok(await page.locator('[data-fa-table]').count() === 1, 'the results stay on screen after marking');
  ok(/record, not a proof of identity/.test(await text('[data-fa-check]')), 'the sentence beside the button');
  await shot('01-marked');
  console.log('== 2. the report and the CSV start with the line');
  const c1 = await csv();
  ok(c1.startsWith('Checked by Ada Example on ' + d + '\r\n'), 'CSV first line', c1.slice(0, 80));
  const p1 = await pdf();
  const first = (p1.match(/\(([^()]*)\) Tj/g) || []).slice(0, 4);
  ok(first.some((s) => s.startsWith('(Checked by Ada Example on ' + d)), 'PDF: the line before the first table', first);
  console.log('== 3. run again, nothing changed (ten runs)');
  let kept = 0;
  for (let i = 0; i < 10; i++) { await run(); if (await line() === 'Checked by Ada Example on ' + d) kept++; }
  ok(kept === 10, 'ten runs: still checked', kept);
  console.log('== 4. a load on a member, Run: fallen; Undo, Run: checked');
  await page.click('[data-fa-table] tbody tr:first-child button');
  await page.waitForFunction(() => !document.querySelector('[data-fa-load-add]')?.disabled, null, { timeout: 20000 });
  await page.fill('[data-fa-load="value"]', '10');
  await page.click('[data-fa-load-add]'); await wait(2000);
  ok(/^Not run in this session|^Not run/.test(await line()), 'results are out of date after the edit: the line says it cannot compare yet', await line());
  await run();
  ok(await line() === 'Checked before the result changed (Ada Example, ' + d + ')', 'fallen', await line());
  const c2 = await csv();
  ok(c2.startsWith('"Checked before the result changed (Ada Example, ' + d + ')"\r\n'), 'the report says the same', c2.slice(0, 100));
  await shot('02-fallen');
  await undo(); await run();
  ok(await line() === 'Checked by Ada Example on ' + d, 'Undo the load, Run: checked again', await line());
  console.log('== 5. Save as IFC, reload, open, Run');
  const bytes = await saved();
  ok(/CadCraft_Analysis/.test(Buffer.from(bytes).toString('latin1')) && /Ada Example/.test(Buffer.from(bytes).toString('latin1')), 'the mark is in the saved IFC');
  await T.load(Buffer.from(bytes), 'frame.ifc');
  await page.click('[data-rtab="analysis"]');
  await page.waitForSelector('[data-fa-run]');
  ok(await line() === 'Not run in this session yet, so the mark cannot be compared. Marked as checked by Ada Example on ' + d + '.', 'before Run: the saved name and date', await line());
  await run();
  ok(await line() === 'Checked by Ada Example on ' + d, 'reopened, Run: checked', await line());
  await shot('03-reopened');
  console.log('== 8. Undo after marking removes the mark in one step; Remove the mark');
  await page.click('[data-fa-check-clear]'); await wait(900);
  ok(await line() === 'Not checked', 'Remove the mark', await line());
  const steps = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const s0 = await steps();
  await mark('[data-fa-check-mark]', 'Bo Example', 'first floor');
  ok(await line() === 'Checked by Bo Example on ' + d + ' Note: first floor' && await steps() === s0 + 1, 'marked again with a note, one undo step', [await line(), s0, await steps()]);
  await undo(); await run();
  ok(await line() === 'Not checked', 'one Undo takes the mark off', await line());
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 700)); await shot('err').catch(() => {}); }

try {
  console.log('== 6. room loads: mark, change a room, put it back');
  await page.evaluate(() => localStorage.removeItem('bimcraft.energy'));
  await T.load(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc')), 'house.ifc');
  await page.click('[data-rtab="daylight"]');
  await page.click('[data-day-run]');
  await page.waitForSelector('[data-energy]');
  await page.evaluate(() => { document.querySelector('[data-energy]').open = true; });
  await page.click('[data-energy-run]');
  await page.waitForSelector('[data-energy-row]');
  await wait(1500);
  const d = await today();
  ok(await text('[data-energy] [data-cc-line]') === 'Not checked', 'the Heating and cooling section: Not checked', await text('[data-energy] [data-cc-line]'));
  await page.click('[data-energy-roomloads]');
  await page.waitForSelector('[data-rl-table]');
  await wait(600);
  const rl = () => text('[data-msched] ~ [data-cc-block] [data-cc-line]');
  ok(await rl() === 'Not checked', 'under the Room loads schedule: Not checked', await rl());
  await mark('[data-msched] ~ [data-cc-block] [data-cc-mark]', 'Cy Example');
  ok(await rl() === 'Checked by Cy Example on ' + d, 'marked', await rl());
  ok(await text('[data-energy] [data-cc-line]') === 'Checked by Cy Example on ' + d, 'the section says the same', await text('[data-energy] [data-cc-line]'));
  await shot('04-rooms-marked');
  const box = () => page.locator('[data-rl-in="ti"]').first();
  const heats = () => page.evaluate(() => [...document.querySelectorAll('[data-rl-table] tbody tr[data-msched-row]')].map((tr) => tr.cells[tr.cells.length - 2].textContent + '/' + tr.cells[tr.cells.length - 1].textContent + ':' + (tr.querySelector('[data-rl-in="ti"]')?.value || '')).join(' '));
  console.log('   before ' + await heats());
  const warmer = String(Number(await box().getAttribute('placeholder')) + 5);   // the project's unit (this house is in feet, so Fahrenheit)
  await box().fill(warmer); await box().press('Tab'); await wait(1500);
  console.log('   after ' + await heats() + ' | ' + await status() + ' | ' + await page.locator('[data-msched] ~ [data-cc-block]').count());
  ok(await rl() === 'Checked before the result changed (Cy Example, ' + d + ')', 'another indoor temperature: the mark falls', await rl());
  await box().fill(''); await box().press('Tab'); await wait(1500);
  ok(await rl() === 'Checked by Cy Example on ' + d, 'the value put back: checked', await rl());
  await page.selectOption('[data-msched-kind]', 'doors'); await wait(700);
  ok(await page.locator('[data-msched] ~ [data-cc-block]').count() === 0, 'another schedule: the room loads line goes');
  await page.selectOption('[data-msched-kind]', 'roomloads'); await wait(900);
  ok(await page.locator('[data-msched] ~ [data-cc-block]').count() === 1 && await rl() === 'Checked by Cy Example on ' + d, 'back to Room loads: one line again', await rl());
  console.log('== 7. the CSV and the sheet carry the line');
  const rc = (await download(() => page.click('[data-msched-csv]'))).toString('utf8').replace(/^﻿/, '');
  ok(rc.startsWith('Checked by Cy Example on ' + d + '\r\n'), 'Room loads CSV first line', rc.slice(0, 90));
  await page.evaluate(() => document.querySelector('[data-pb-newsheet]')?.click());
  await page.waitForSelector('[data-sh-dialog][open]');
  await wait(1000);
  await page.evaluate(() => document.querySelector('[data-sh-add="schedule:roomloads"]').click());
  await wait(1800);
  const words = await page.evaluate(() => [...document.querySelectorAll('[data-sh-stage] svg text')].map((x) => x.textContent));
  ok(words.some((w) => w.startsWith('Checked by Cy Example on ' + d)) && words.includes('Room loads'), 'the room loads on a sheet carry the line', words.slice(0, 30));
  await shot('05-sheet');
  await page.evaluate(() => document.querySelector('[data-sh-dialog][open]')?.close());
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 700)); await shot('err2').catch(() => {}); }

try {
  console.log('== 9. DetailCraft: no mark line, report unchanged');
  await page.goto(BASE + '/lab/detailcraft?space=paper', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.detailcraft && window.detailcraft.view, null, { timeout: 60000 });
  await page.evaluate(() => window.detailcraft.act('sample'));
  await page.waitForFunction(() => window.detailcraft.built.parts.length === 25);
  await page.click('[data-tab="analysis"]');
  await page.waitForSelector('[data-fa-run]');
  await page.click('[data-fa-run]');
  await page.waitForSelector('[data-fa-table]');
  ok(await page.locator('[data-fa-check]').count() === 0, 'DetailCraft: no mark line');
  const dc = await csv();
  ok(!/checked/i.test(dc.split('\r\n')[0]), 'DetailCraft: the CSV starts as before', dc.slice(0, 80));
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 400)); }
await T.finish();

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw-lists-fixtures-codes.mjs: MW.1259 on the real /lab/bimcraft page, the sample building.
 *   1  Doors schedule: Filter by Type "is one of" / "is not one of", count line, a value with a comma ticked, save as a set-up, CSV, sheet copy
 *   2  Design checks, Fixtures against a table: paste, compare, short findings, Show opens the level
 *   3  Project information, Codes adopted: add, reorder, title block and schedule heading; save as IFC and open again
 *   node tools/bimcraft-test/browser-mw-lists-fixtures-codes.mjs      (on the workstation: tools/gpu-remote/run.sh --lab)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from '../shell-test/lab-page.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) + ')' : '')); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1259-'));
const lab = await openLab('mw1259');
const { page, errors } = await lab.page('bimcraft', { layout: 'standard', viewport: { width: 1600, height: 1000 }, storage: { 'cc-autofocus': 'off' }, prepare: false });
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !(s.queue || []).length; }, null, { timeout: 90000 }).then(() => page.waitForTimeout(500)).catch(() => {});
const wait = (ms = 450) => page.waitForTimeout(ms);
const D = '[data-pi-dialog]';
const table = () => page.evaluate(() => ({ head: [...document.querySelectorAll('[data-msched] thead th')].map((x) => x.textContent), rows: [...document.querySelectorAll('[data-msched] tbody tr[data-msched-row]')].map((tr) => [...tr.children].map((c) => c.textContent)),
  foot: [...document.querySelectorAll('[data-msched] tfoot td')].map((x) => x.textContent), note: document.querySelector('[data-schedule-note]')?.textContent || '', title: document.querySelector('[data-sched-title]')?.textContent || '' }));
// turn the plan (Draw) on when it is not showing
const planOn = async () => { if (!(await page.isVisible('[data-plan-wrap]'))) await page.click('[data-model-toggle]'); await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 60000 }); await settled(); };
const openSchedules = async () => {
  await page.evaluate(() => { const sec = document.querySelector('[data-msched-sec]'); if (sec) sec.hidden = false; });
  if ((await page.getAttribute('[data-msched-sec] > h2', 'aria-expanded').catch(() => null)) === 'false') await page.click('[data-msched-sec] > h2', { position: { x: 20, y: 10 } });
  await page.evaluate(() => { const h = document.querySelector('[data-msched-sec] [data-af="closed"]'); if (h) h.click(); });
  await wait();
};
const kind = async (k) => { await page.selectOption('[data-msched-kind]', k); await wait(); };
const typeCol = () => page.$eval('[data-sched-filter-col="0"]', (s) => s.value);
const tick = async (v) => { await page.click('[data-sched-filter-values="0"] input[data-sched-filter-value="' + v.replace(/["\\]/g, '\\$&') + '"]'); await wait(); };
const values = () => page.$$eval('[data-sched-filter-values="0"] input', (l) => l.map((x) => ({ v: x.dataset.schedFilterValue, on: x.checked })));
try {
  console.log('== the sample building');
  await page.click('[data-sample-open]');
  await page.waitForFunction(() => window.bimcraftPicture?.ext, null, { timeout: 90000 }).catch(() => {});
  await wait(3000);
  await planOn(); await wait(1500);
  const info = await page.evaluate(() => { const S = window.bimcraftPicture.ext.S; return { levels: S.data.levels.map((l) => l.name), doors: S.data.openings.filter((o) => o.kind === 'door').length }; });
  console.log('     levels ' + info.levels.join(' / ') + ', doors ' + info.doors);
  // at least four door types: the sample's doors, more of other types added where a wall takes one
  const added = await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), A = window.bimcraftPicture.ext;
    const have = () => new Set(A.S.data.openings.filter((o) => o.kind === 'door').map((o) => o.typeKey));
    const tried = [];
    for (const typeKey of ['door-single', 'door-double', 'door-sliding', 'door-pocket', 'door-bifold', 'door-garage']) {
      if (have().size >= 4) break;
      if (have().has(typeKey)) continue;
      for (const w of [...A.S.data.walls].filter((x) => x.len > 3000)) {
        const before = A.S.data.openings.length;
        try { await A.commit(OPS.placeOpening({ wall: w.guid, typeKey, offset: w.len - 1400, width: 900, height: 2100, sill: 0, hand: 'a', face: 'left' }), { label: 'Door', verb: 'Placed' }); } catch (e) { tried.push(String(e.message || e)); }
        await new Promise((r) => setTimeout(r, 600));
        if (A.S.data.openings.length > before) break;
      }
    }
    return { types: [...have()], tried: tried.slice(0, 5) };
  });
  console.log('     door types ' + added.types.join(', '));
  await settled();

  console.log('== 1 the door schedule filtered by a list');
  await openSchedules();
  await kind('doors');
  const all = await table();
  const ti = all.head.indexOf('Type'), mi = all.head.indexOf('Mark');
  const types = [...new Set(all.rows.map((r) => r[ti]))];
  ok(ti >= 0 && types.length >= 3, 'the sample has ' + all.rows.length + ' doors of ' + types.length + ' types', types);
  const chosen = types.slice(0, Math.min(3, types.length - 1));
  await page.click('[data-sched-filter] > summary'); await page.click('[data-sched-filter-add]'); await wait();
  await page.selectOption('[data-sched-filter-col="0"]', 'type'); await wait();
  ok(await typeCol() === 'type' && (await values()).length === types.length, 'the column Type offers the values present to tick', await values());
  ok((await table()).rows.length === all.rows.length, 'a filter with nothing ticked does nothing');
  for (const v of chosen) await tick(v);
  let now = await table();
  const want = all.rows.filter((r) => chosen.includes(r[ti])).length;
  ok(now.rows.length === want && now.rows.every((r) => chosen.includes(r[ti])), 'is one of: only those ' + want + ' doors are listed', now.rows.map((r) => r[ti]));
  ok(now.foot[0].includes(String(want)) && now.foot[0] !== all.foot[0], 'the count line follows', [all.foot[0], now.foot[0]]);
  ok(/Filtered: Type is one of/.test(now.note), 'a line says what was filtered', now.note);
  await page.selectOption('[data-sched-filter-op="0"]', 'notOneOf'); await wait();
  now = await table();
  ok(now.rows.length === all.rows.length - want && now.rows.every((r) => !chosen.includes(r[ti])), 'is not one of: the rest', now.rows.map((r) => r[ti]));
  // a typed value
  await page.fill('[data-sched-filter-type="0"]', 'No such, type'); await page.click('[data-sched-filter-addvalue="0"]'); await wait();
  ok((await values()).some((x) => x.v === 'No such, type' && x.on) && (await table()).rows.length === all.rows.length - want, 'a typed value with a comma joins the list as one value');
  await tick('No such, type');
  // a value with a comma, ticked from the column: a mark typed into the table
  await page.selectOption('[data-sched-filter-op="0"]', 'oneOf'); await wait();
  await page.click('[data-sched-filter-remove="0"]'); await wait();
  await page.dblclick('[data-msched] tbody tr[data-msched-row="0"] td[data-fig="0:' + mi + '"]'); await wait(300);
  await page.keyboard.press('Control+a'); await page.keyboard.type('D, 1'); await page.keyboard.press('Enter'); await wait(1200); await settled();
  await page.click('[data-sched-filter-add]'); await wait();
  await page.selectOption('[data-sched-filter-col="0"]', 'mark'); await wait();
  const marks = await values();
  ok(marks.some((x) => x.v === 'D, 1'), 'the list of values holds the mark with a comma', marks.map((x) => x.v));
  if (marks.some((x) => x.v === 'D, 1')) { await tick('D, 1'); now = await table(); ok(now.rows.length === 1 && now.rows[0][mi] === 'D, 1', 'ticked: that one door is listed', now.rows); }
  await page.click('[data-sched-filter-remove="0"]'); await wait();
  // the filter of types again, kept as a set-up
  await page.click('[data-sched-filter-add]'); await wait();
  await page.selectOption('[data-sched-filter-col="0"]', 'type'); await wait();
  for (const v of chosen) await tick(v);
  await page.fill('[data-sched-name]', 'Chosen doors'); await page.click('[data-sched-save]'); await settled(); await wait(800);
  const saved = await page.evaluate(() => ({ kind: document.querySelector('[data-msched-kind]').value, box: document.querySelector('[data-sched-filter-head]').textContent }));
  now = await table();
  ok(saved.kind === 'setup:chosen-doors' && now.rows.length === want && /\(1\)/.test(saved.box), 'saved as a set-up with its filter', saved);
  await kind('windows'); await kind('setup:chosen-doors');
  ok((await table()).rows.length === want, 'chosen again it is still filtered');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-msched-csv]')]);
  const csvPath = path.join(tmp, 'doors.csv'); await dl.saveAs(csvPath);
  const csv = fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
  ok(csv.filter((l) => /^"?D/.test(l)).length === want && csv.some((l) => l.startsWith(want + ' in all')) && types.filter((x) => !chosen.includes(x)).every((x) => !csv.slice(1).some((l) => l.includes(x))), 'CSV export writes the listed doors only', csv);
  await page.evaluate(() => document.querySelector('[data-pb-newsheet]')?.click());
  await page.waitForSelector('[data-sh-dialog]');
  console.log('     sheet sources: ' + (await page.$$eval('[data-sh-add^="schedule:"]', (l) => l.map((x) => x.dataset.shAdd))).join(' '));
  await page.click('[data-sh-add="schedule:setup:chosen-doors"]'); await wait(1200);
  const stage = () => page.$eval('[data-sh-stage]', (n) => [...n.querySelectorAll('text')].map((x) => x.textContent).join(' | ') || n.textContent);
  const sheet = await stage();
  const left = types.filter((x) => !chosen.includes(x));
  ok(chosen.every((x) => sheet.includes(x.slice(0, 8))) && left.every((x) => !sheet.split(' | ').includes(x)), 'the sheet copy lists the chosen types only', sheet.slice(0, 500));
  ok(/Filtered: Type is one of/.test(sheet.replace(/ \| /g, ' ')), 'and says under the table what was filtered', sheet.slice(-300));
  await page.screenshot({ path: path.join(tmp, 'sheet.png') });
  await page.keyboard.press('Escape'); await wait();

  console.log('== 2 fixtures against a table');
  await page.evaluate(async () => {
    const FO = await import('/assets/apps/bimcraft/dev/family-ops.js'), A = window.bimcraftPicture.ext, lv = A.S.data.levels;
    let x = 1000;
    for (const [i, f] of [[0, 'fam-wc'], [0, 'fam-lavatory'], [lv.length - 1, 'fam-wc']]) { await A.commit(FO.placeFamily({ storey: lv[i].guid, family: f, values: {}, x: (x += 900), y: 1200 }), { label: 'Place', verb: 'Placed' }); }
  });
  await settled();
  await page.click('[data-rtab="design"]'); await page.waitForSelector('[data-design-group="fixtures"]', { timeout: 60000 });
  const levels = await page.evaluate(() => window.bimcraftPicture.ext.S.data.levels.map((l) => ({ id: l.id, name: l.name })));
  const top = levels[levels.length - 1], low = levels[0];
  const text = 'kind, level, wanted\ntoilet, ' + top.name + ', 9\nbasin, All, 1\ndrinking fountain, ' + low.name + ', 1\nbidet, All, 1';
  await page.fill('[data-fixture-text]', text); await page.click('[data-fixture-apply]'); await wait(1200);
  const res = await page.$$eval('[data-fixture-result] tbody tr', (l) => l.map((tr) => [...tr.children].map((c) => c.textContent)));
  console.log('     ' + JSON.stringify(res));
  ok(res.length >= 3 && res[0][0] === 'toilet' && res[0][1] === top.name && res[0][2] === '9' && Number(res[0][3]) >= 1 && Number(res[0][4]) === Number(res[0][3]) - 9, 'wanted, found and difference per line', res);
  ok(res.some((r) => r[2] === 'not in the table' && r[0] === 'toilet'), 'a line for fixtures the table does not name', res);
  const fit = await page.$eval('[data-fixture-result]', (t) => ({ table: t.scrollWidth, room: t.parentElement.clientWidth }));
  ok(fit.table <= fit.room + 1, 'all five columns of the result fit the panel', fit);
  await page.locator('[data-fixture-result]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(tmp, 'table.png') });
  ok(await page.$eval('[data-fixture-error]', (n) => n.textContent).catch(() => '') .then((s) => /bidet/.test(s)), 'an unknown kind is named');
  const finds = await page.$$eval('[data-design-group="fixtures"] [data-design-finding]', (l) => l.map((x) => x.querySelector('strong').textContent));
  ok(finds.length === 2 && finds[0] === 'Too few: toilet, ' + top.name && /drinking fountain/.test(finds[1]), 'the short lines are findings', finds);
  await page.evaluate((id) => window.bimcraftPicture.ext.goLevel(id), low.id); await wait(1500);
  await page.click('[data-rtab="design"]'); await wait(800);
  await page.click('[data-design-group="fixtures"] [data-design-show]'); await wait(2000);
  const at = await page.evaluate(() => ({ level: window.bimcraftPicture.ext.S.level, sel: window.bimcraftRes.api.selectedKeys().length }));
  ok(at.level === top.id && at.sel >= 1, 'Show opens the level’s plan and selects the fixtures of that kind', { at, top });
  await page.screenshot({ path: path.join(tmp, 'fixtures.png') });

  console.log('== 3 codes adopted');
  const openForm = async () => { await page.click('[data-pi-open]'); await page.waitForSelector(D, { state: 'visible' }); };
  const closeForm = async () => { await page.click('[data-pi-close]'); await page.waitForSelector(D, { state: 'detached' }); };
  await openForm();
  const add = async (row) => { for (const [k, v] of Object.entries(row)) await page.fill(D + ' [data-pi-code-new] [data-pi-code-' + k + ']', v); await page.click(D + ' [data-pi-code-add]'); await wait(); };
  await add({ name: 'Plumbing Code', edition: '2021', adopted: '2023-01-01', note: 'local changes' });
  await add({ name: 'Building Code', edition: '2024', adopted: '2025-06-15', note: 'see annex, p. 4' });
  const rows = () => page.$$eval(D + ' [data-pi-code]', (l) => l.map((r) => [...r.querySelectorAll('input')].map((i) => i.value)));
  ok((await rows()).length === 2, 'two rows added', await rows());
  await page.click(D + ' [data-pi-code="1"] [data-pi-code-up]'); await wait();
  ok((await rows())[0][0] === 'Building Code', 'reordered by the buttons', await rows());
  await add({ name: 'Old code' }); await page.click(D + ' [data-pi-code="2"] [data-pi-code-del]'); await wait();
  ok((await rows()).length === 2, 'a row removed', await rows());
  const before = await rows();
  await closeForm();
  // the title block field
  await page.evaluate(() => document.querySelector('[data-pb-newsheet]')?.click());
  await page.waitForSelector('[data-sh-dialog]');
  await page.click('[data-sh-formats]'); await page.waitForSelector('[data-sf-dialog]');
  await page.click('[data-sf-drawtb]'); await page.waitForSelector('[data-td-dialog]');
  ok(await page.$$eval('[data-td-field] option', (n) => n.some((o) => o.value === '@codes')), 'the title block designer offers the field Codes adopted');
  await page.fill('[data-td-name]', 'With codes'); await page.click('[data-td-border]');
  await page.selectOption('[data-td-field]', '@codes'); await page.click('[data-td-tool="text"]');
  const b = await page.locator('[data-td-stage] svg').boundingBox();
  await page.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.9);
  await page.click('[data-td-save]'); await wait(600);
  await page.click('[data-sf-close]'); await wait();
  const opt = (await page.$$eval('[data-sh-tb] option', (n) => n.map((o) => ({ v: o.value, t: o.textContent })))).find((o) => o.t === 'With codes');
  await page.selectOption('[data-sh-tb]', opt.v); await wait(900);
  const printed = await page.$eval('[data-sh-stage]', (n) => n.textContent + ' ' + n.innerHTML.replace(/<[^>]+>/g, ' '));
  ok(printed.includes('Building Code 2024; Plumbing Code 2021'), 'a sheet prints the codes as one text');
  await page.keyboard.press('Escape'); await wait();
  // save as IFC and open again
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-save]')]);
  const ifcPath = path.join(tmp, 'saved.ifc'); await dl2.saveAs(ifcPath);
  const ifc = fs.readFileSync(ifcPath, 'utf8');
  ok(/CadCraft_CodesAdopted/.test(ifc) && /CadCraft_FixtureTable/.test(ifc), 'the file holds the codes and the table');
  await page.setInputFiles('[data-file]', ifcPath);
  const asked = await page.waitForSelector('dialog.bc-dialog[open] button[value="discard"]', { timeout: 3000 }).catch(() => null);
  if (asked) await asked.click();
  await wait(5000); await settled();
  await openForm();
  ok(JSON.stringify(await rows()) === JSON.stringify(before), 'opened again: the code rows are there', await rows());
  await page.locator(D + ' [data-pi-codes]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(tmp, 'codes.png') });
  await closeForm();
  await planOn();
  await page.click('[data-rtab="design"]'); await page.waitForSelector('[data-design-group="fixtures"]', { timeout: 60000 }); await wait(800);
  ok(await page.inputValue('[data-fixture-text]') === text, 'and so is the fixture table');
  await openSchedules(); await kind('setup:chosen-doors');
  now = await table();
  ok(now.rows.length === want && now.rows.every((r) => chosen.includes(r[ti])), 'and the filtered schedule', now.rows.map((r) => r[ti]));
  await page.selectOption('[data-sched-headfield]', 'codes'); await wait(900);
  ok((await table()).title.includes('Building Code 2024; Plumbing Code 2021'), 'a schedule heading takes the codes too', (await table()).title);
  await page.screenshot({ path: path.join(tmp, 'schedule.png') });
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); await page.screenshot({ path: path.join(tmp, 'error.png') }).catch(() => {}); }
console.log('page errors: ' + (errors.length ? errors.join(' | ') : 'none'));
if (errors.length) fail++;
fs.mkdirSync('tmp/mw1259', { recursive: true });
for (const f of fs.readdirSync(tmp)) if (f.endsWith('.png')) fs.copyFileSync(path.join(tmp, f), path.join('tmp/mw1259', f));
await lab.close();
console.log(fail ? `FAIL: ${fail} (passed ${pass})` : `mw1259 browser: all ${pass} ok`);
process.exit(fail ? 1 : 0);

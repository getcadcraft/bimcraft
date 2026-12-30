#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-date-schedules.mjs: MW.1417 date schedules on the REAL /lab/bimcraft page, headless.
 *   three parties, five deliverables with due dates; "Client dates" (client, two milestones, two deliverables), a second for the contractor; Show for;
 *   a due date changed in the List view; calendar file, CSV and print for the client; a party and a deliverable deleted, undone; save, reload; List and Matrix.
 *   node tools/bimcraft-test/browser-date-schedules.mjs      (run through tools/gpu-remote/run.sh --lab on ws11a)
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); } };
const tmp = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..'), 'tmp/ds-shots'); fs.mkdirSync(tmp, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { if (sessionStorage.getItem('ds-set')) return; sessionStorage.setItem('ds-set', '1'); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/429|Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
const D = '[data-dl-dialog]';
const wait = (n = 350) => page.waitForTimeout(n);
const openDl = async () => { await page.click('[data-dl-open]'); await page.waitForSelector(D, { state: 'visible' }); };
const closeDl = async () => { if (await page.isVisible(D)) { await page.click('[data-dl-close]'); await page.waitForSelector(D, { state: 'detached' }); } };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !(s.queue || []).length; }, null, { timeout: 90000 }).then(() => page.waitForTimeout(500)).catch(() => {});
const rd = () => page.evaluate(() => window.bimcraftDeliverables.read());
const view = async (v) => { await page.selectOption(D + ' [data-dl-view]', v); await wait(); };
const names = () => page.$$eval(D + ' [data-ds-pick]', (n) => n.map((x) => x.textContent));
const dates = () => page.$$eval(D + ' [data-ds-date]', (n) => n.map((x) => ({ date: x.getAttribute('data-ds-date'), what: x.children[1].textContent, days: x.children[3].textContent, late: x.hasAttribute('data-late') })));
const getFile = async (sel, name) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(D + ' ' + sel)]); const p = path.join(tmp, name); await dl.saveAs(p); return { name: dl.suggestedFilename(), text: fs.readFileSync(p, 'utf8') }; };
try {
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 120000 }); await page.waitForSelector('[data-new]', { state: 'attached', timeout: 90000 });
  await page.click('[data-empty] [data-new]').catch(async () => { await page.click('[data-new]'); });
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Sample house'); await page.fill('[data-new-levels]', '2'); await page.click('[data-new-ok]');
  await settled();
  await page.waitForFunction(() => window.bimcraftDeliverables, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  console.log('== set up: three parties, five deliverables');
  await openDl();
  await page.evaluate(() => { document.querySelector('[data-dl-sets]').open = true; });
  for (const n of ['Client', 'Contractor', 'Architect']) { await page.fill(D + ' [data-dl-newparty-in]', n); await page.press(D + ' [data-dl-newparty-in]', 'Enter'); await wait(); }
  const list = [['Design brief', '2020-03-01'], ['Permit set', '2099-05-01'], ['Cost report', '2099-02-01'], ['Fire report', '2099-03-01'], ['Handover manual', '2099-09-01']];
  for (const [n, due] of list) {
    await page.fill(D + ' [data-dl-newtitle]', n); await page.click(D + ' [data-dl-add]'); await wait(250);
    const id = (await rd()).deliverables.find((x) => x.title === n).id;
    await page.fill(D + ' [data-dl-row="' + id + '"] [data-dl-due]', due); await wait(250);
  }
  let d = await rd();
  ok(d.parties.length === 3 && d.deliverables.length === 5 && d.deliverables.every((x) => x.due), 'three parties and five deliverables with due dates', d);
  const pid = (n) => d.parties.find((p) => p.name === n).id, did = (n) => d.deliverables.find((x) => x.title === n).id;

  console.log('== Client dates');
  await view('dates');
  ok(/view, not a lock/.test(await page.textContent(D + ' [data-ds-note]')), 'the view says it is a view, not a lock');
  ok(!(await page.isVisible(D + ' [data-dl-csv]')) && !(await page.isVisible(D + ' [data-dl-place]')), 'the list CSV and sheet controls are not shown here');
  await page.fill(D + ' [data-ds-newname]', 'Client dates'); await page.click(D + ' [data-ds-new]'); await wait();
  await page.check(D + ' [data-ds-party="' + pid('Client') + '"]'); await wait();
  for (const [title, date] of [['Kick-off meeting, client', '2020-01-15'], ['Sign-off 署名', '2099-04-01']]) {
    await page.fill(D + ' [data-ds-newms-title]', title); await page.fill(D + ' [data-ds-newms-date]', date); await page.click(D + ' [data-ds-addms]'); await wait();
  }
  await page.click(D + ' [data-ds-pickbox] summary'); await wait(150);
  await page.check(D + ' [data-ds-pickitem="' + did('Design brief') + '"]'); await page.check(D + ' [data-ds-pickitem="' + did('Permit set') + '"]');
  await page.click(D + ' [data-ds-additems]'); await wait();
  let r = await dates();
  ok(r.map((x) => x.what).join('|') === 'Kick-off meeting, client|Design brief|Sign-off 署名|Permit set', 'the dates list in order', r);
  ok(r[0].late && r[1].late && !r[2].late && !r[3].late, 'past ones are marked late', r.map((x) => x.late));
  ok(/\d+ days ago/.test(r[0].days) && /\d+ days left/.test(r[2].days), 'days left are shown', r.map((x) => x.days));
  await page.screenshot({ path: path.join(tmp, 'client.png') });

  console.log('== a second schedule, Show for');
  await page.fill(D + ' [data-ds-newname]', 'Contractor dates'); await page.press(D + ' [data-ds-newname]', 'Enter'); await wait();
  await page.check(D + ' [data-ds-party="' + pid('Contractor') + '"]'); await wait();
  await page.fill(D + ' [data-ds-newms-title]', 'Site start'); await page.fill(D + ' [data-ds-newms-date]', '2099-07-01'); await page.click(D + ' [data-ds-addms]'); await wait();
  await page.selectOption(D + ' [data-ds-show]', pid('Client')); await wait();
  ok((await names()).join() === 'Client dates', 'Show for Client: the first only', await names());
  await page.selectOption(D + ' [data-ds-show]', pid('Contractor')); await wait();
  ok((await names()).join() === 'Contractor dates', 'Show for Contractor: the second only', await names());
  await page.selectOption(D + ' [data-ds-show]', ''); await wait();
  ok((await names()).join() === 'Client dates,Contractor dates', 'Everyone: both', await names());

  console.log('== a due date changed in the List view');
  await view('list');
  await page.fill(D + ' [data-dl-row="' + did('Permit set') + '"] [data-dl-due]', '2099-01-02'); await wait();
  await view('dates');
  await page.click(D + ' [data-ds-pick]:has-text("Client dates")'); await wait();
  r = await dates();
  ok(r.map((x) => x.what).join('|') === 'Kick-off meeting, client|Design brief|Permit set|Sign-off 署名' && r[2].date === '2099-01-02', 'the schedule shows the new date', r);

  console.log('== calendar file, CSV, print for the client');
  await page.selectOption(D + ' [data-ds-show]', pid('Client')); await wait();
  for (const [suffix, label] of [['', 'the schedule'], ['-all', 'everything for the client']]) {
    const ics = await getFile('[data-ds-ics' + suffix + ']', 'client' + suffix + '.ics'), un = ics.text.replace(/\r\n /g, '');
    const days = (un.match(/DTSTART;VALUE=DATE:\d{8}/g) || []).map((x) => x.slice(-8)).join();
    ok(/\.ics$/.test(ics.name) && un.startsWith('BEGIN:VCALENDAR') && (un.match(/BEGIN:VEVENT/g) || []).length === 4 && days === '20200115,20200301,20990102,20990401', label + ': calendar file with one event per date, right days (' + ics.name + ')', days);
    ok(un.includes('SUMMARY:Kick-off meeting\\, client') && un.includes('SUMMARY:Sign-off 署名') && ics.text.split('\r\n').every((l) => Buffer.byteLength(l, 'utf8') <= 75), 'text escaped, non-Latin kept, lines folded');
    const csv = await getFile('[data-ds-csv' + suffix + ']', 'client' + suffix + '.csv');
    const rows = csv.text.trim().split('\r\n');
    ok(rows.length === 5 && rows.slice(1).map((l) => /,(\d{4})-(\d\d)-(\d\d),/.exec(l)?.slice(1).join('')).join() === days, label + ': the CSV has the same rows', rows);
    await page.evaluate(() => { window.__printed = ''; window.bimcraftDeliverables.setDatesPrintHook((h) => { window.__printed = h; }); });
    await page.click(D + ' [data-ds-print' + suffix + ']'); await wait(100);
    const html = await page.evaluate(() => window.__printed);
    ok(/<h1>(Client dates|All dates for Client)<\/h1>/.test(html) && html.includes('For: Client') && html.includes('Permit set') && html.includes('Kick-off'), label + ': the print page has the name and the party');
  }
  await page.evaluate(() => window.bimcraftDeliverables.setDatesPrintHook(null));
  await page.click(D + ' [data-ds-print]'); await wait(800);
  ok((await page.$$('iframe.bc-ds-printframe')).length <= 1, 'Print runs without an error on the page');
  await page.selectOption(D + ' [data-ds-show]', ''); await wait();

  console.log('== delete a party');
  await closeDl();
  await page.click('[data-rs-open]'); await page.waitForSelector('[data-rs-delparty]', { state: 'attached' });
  await page.locator('[data-rs-delparty]').first().click(); await wait(600);
  const yes = await page.$('[data-rs-del-yes], [data-rs-confirm-yes]'); if (yes) { await yes.click(); await wait(600); }
  const parties = await page.evaluate(() => window.bimcraftResponsibilities.read().parties.map((p) => p.name));
  ok(parties.join() === 'Contractor,Architect', 'the Client was deleted in Responsibilities', parties);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((x) => x.close())); await wait();
  await openDl(); await view('dates');
  await page.click(D + ' [data-ds-pick]:has-text("Client dates")'); await wait();
  const gone = await page.$$eval(D + ' [data-ds-gone]', (n) => n.map((x) => x.textContent));
  ok(gone.length === 1 && /Client was deleted.*Client dates/.test(gone[0]) && (await page.$$(D + ' [data-ds-party]:checked')).length === 0 && (await page.$$(D + ' [data-ds-party]')).length === 2, 'it is gone from the schedules and a line says so', gone);
  await page.screenshot({ path: path.join(tmp, 'gone.png') });
  await page.click(D + ' [data-dl-undo]'); await wait(800);
  ok((await page.$$(D + ' [data-ds-gone]')).length === 0 && (await page.isChecked(D + ' [data-ds-party="' + pid('Client') + '"]')) && (await page.$$(D + ' [data-ds-party]')).length === 3, 'one undo brings it back');

  console.log('== delete a deliverable');
  await view('list');
  await page.click(D + ' [data-dl-row="' + did('Design brief') + '"] [data-dl-del]'); await wait();
  await view('dates');
  const gone2 = await page.$$eval(D + ' [data-ds-gone]', (n) => n.map((x) => x.textContent));
  ok(gone2.length === 1 && /Design brief was deleted.*Client dates/.test(gone2[0]) && (await dates()).length === 3, 'a deleted deliverable leaves the schedule and a line says so', gone2);
  await page.click(D + ' [data-dl-undo]'); await wait(800);
  ok((await dates()).length === 4 && (await page.$$(D + ' [data-ds-gone]')).length === 0, 'one undo brings it back');

  console.log('== rename, milestone edit, delete schedule, undo');
  await page.fill(D + ' [data-ds-name]', 'Client key dates'); await page.press(D + ' [data-ds-name]', 'Enter'); await wait();
  ok((await names()).includes('Client key dates'), 'renamed', await names());
  await page.click(D + ' [data-ds-del]'); await wait();
  ok((await names()).join() === 'Contractor dates', 'deleted', await names());
  await page.keyboard.press('Control+z'); await wait(800);
  ok((await names()).join() === 'Client key dates,Contractor dates', 'Ctrl+Z brings the schedule back', await names());

  console.log('== the List and Matrix views');
  await view('list');
  ok((await page.$$(D + ' [data-dl-row]')).length === 5 && await page.isVisible(D + ' [data-dl-csv]') && await page.isVisible(D + ' [data-dl-place]'), 'the List view is as before');
  await view('stage');
  ok((await page.$$(D + ' [data-dl-matrix="stage"]')).length === 1, 'matrix by stage');
  await view('party');
  ok((await page.$$(D + ' [data-dl-matrix="party"]')).length === 1, 'matrix by party');
  await closeDl();

  console.log('== save, reload, open');
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-save]')]);
  const ifcPath = path.join(tmp, 'saved.ifc'); await dl2.saveAs(ifcPath);
  const ifc = fs.readFileSync(ifcPath, 'utf8');
  ok(/IFCPROPERTYSET\([^;]*'CadCraft_DateSchedules'/.test(ifc) && /'CadCraft_Deliverables'/.test(ifc), 'the file has CadCraft_DateSchedules beside CadCraft_Deliverables');
  await page.reload({ waitUntil: 'load', timeout: 120000 }); await page.waitForSelector('[data-file]', { state: 'attached', timeout: 90000 });
  await page.setInputFiles('[data-file]', ifcPath);
  const asked = await page.waitForSelector('dialog.bc-dialog[open] button[value="discard"]', { timeout: 3000 }).catch(() => null);
  if (asked) await asked.click();
  await page.waitForTimeout(4000); await settled();
  await openDl(); await view('dates');
  ok((await names()).join() === 'Client key dates,Contractor dates' && (await dates()).length === 4 && await page.isChecked(D + ' [data-ds-party="' + pid('Client') + '"]'), 'the schedules are there after a reload', [await names(), await dates()]);
  await page.screenshot({ path: path.join(tmp, 'reloaded.png') });
  await closeDl();
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); try { await page.screenshot({ path: path.join(tmp, 'fail.png') }); } catch (x) { /* none */ } }
console.log('page errors: ' + (errors.length ? errors.join(' | ') : 'none'));
if (errors.length) fail++;
console.log('files: ' + tmp);
await browser.close();
console.log(fail ? `FAIL: ${fail} (passed ${pass})` : `date schedules browser: all ${pass} ok`);
process.exit(fail ? 1 : 0);

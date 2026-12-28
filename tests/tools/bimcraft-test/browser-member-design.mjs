#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-member-design.mjs (MW.1289): a picked member's own design values in BimCraft's frame analysis, at https://getcadcraft.com/lab/bimcraft.
 *   flock /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1289 --lab -- tools/bimcraft-test/browser-member-design.mjs
 * A steel portal frame made in the page; Design checks on (EN); one column: weak-axis factor 2 raises its utilization only and the
 * results line is marked; two rafters take L / 240 together; Clear; Undo steps back through each change; Save and open again keeps
 * the values; a deleted member's values are left out and said; DetailCraft, which shares the panel, shows no block.
 * Fails on any console error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/bim-member-design');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { if (!localStorage.getItem('cc-newhere')) localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
let page;
const open = async (url) => {
  page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
};
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(400); await quiet(); };
const status = () => page.textContent('[data-status]');
const pick = (list) => (held = list, page.evaluate((n) => { const keys = n.map((x) => window.bimcraftKeys(x)); if (keys.some((k) => k == null)) return false; window.bimcraftVis.pick(keys); return true; }, list));
const field = (k) => '[data-fa-own-field="' + k + '"]';
const val = (k) => page.inputValue(field(k));
const ph = (k) => page.getAttribute(field(k), 'placeholder');
const type = async (k, v) => { await page.fill(field(k), v); await page.press(field(k), 'Tab'); await page.waitForTimeout(600); };
/** The design results table: member name → { util, marked, title }. */
const table = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-fa-des-table] tbody tr, [data-fa-des-table] tr[data-fa-des-row]')].map((r) => [r.cells[0].querySelector('button')?.textContent, { util: r.cells[2].textContent, marked: !!r.querySelector('[data-fa-des-own]'), title: r.querySelector('[data-fa-des-own]')?.getAttribute('title') || r.querySelector('[data-fa-des-own]')?.getAttribute('data-bs-original-title') || '', mark: r.querySelector('[data-fa-des-own]')?.textContent || '' }])));
const check = async () => { await page.click('[data-fa-des-run]'); await page.waitForSelector('[data-fa-des-table]', { timeout: 90000 }); await page.waitForTimeout(700); return table(); };
let held = [];   // the members picked last: an undo reads the model again and clears the selection, so they are picked again
const undo = async () => { await page.click('[data-undo]'); await page.waitForTimeout(900); await settled(); await pick(held); await page.waitForTimeout(600); };

try {
  await open('/lab/bimcraft?space=paper&workspace=standard');
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Shed'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '4000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  if (!(await page.isVisible('[data-portal-frame]'))) await page.click('[data-res-tools] > summary');
  await page.click('[data-portal-frame]');
  await page.waitForSelector('[data-pf-dlg][open]');
  await page.click('[data-pf-new]');
  await page.waitForSelector('[data-pf-field="span"]');
  await page.fill('[data-pf-field="bays"]', '2'); await page.fill('[data-pf-field="bay"]', '6000 mm'); await page.press('[data-pf-field="bay"]', 'Tab');
  await page.click('[data-pf-apply]');
  await page.waitForSelector('[data-pf-dlg]', { state: 'detached' });
  await settled();
  const names = await page.evaluate(async () => {
    const ed = window.bimcraftStructure.api.ed();
    const AB = await import('/assets/apps/bimcraft/dev/analysis-bim.js');
    return AB.readFrameElements(ed.W, ed.api, ed.mid).elements.map((e) => e.name);
  });
  const col = names.find((n) => /^Column /.test(n)), rafters = names.filter((n) => /^Rafter /.test(n)).slice(0, 2), purlin = names.find((n) => /^Purlin /.test(n));
  ok(col && rafters.length === 2 && purlin, 'a portal frame: column ' + col + ', rafters ' + rafters.join(', '), names.slice(0, 8));

  await page.click('[data-rtab="analysis"]');
  await page.waitForSelector('[data-fa-run]');
  await pick([col]); await page.waitForTimeout(600);
  ok(await page.locator('[data-fa-own]').count() === 0, 'no block while Design checks are off (no code chosen)');
  await page.selectOption('[data-fa-des="code"]', 'en'); await page.waitForTimeout(600);
  await page.click('[data-fa-des-make]'); await page.waitForTimeout(900);
  await page.waitForSelector('[data-fa-own]');
  const head = await page.textContent('[data-fa-own]');
  ok(/This member/.test(head) && /Steel grade/.test(head) && /strong axis/.test(head) && /weak axis/.test(head) && /Unbraced length/.test(head) && /Deflection limit/.test(head), 'the block "This member" shows the five fields');
  const empties = [await val('ky'), await val('kz'), await val('lb'), await val('deflLimit'), await val('grade')];
  const hints = [await ph('ky'), await ph('kz'), await ph('lb'), await ph('deflLimit'), await page.$eval(field('grade'), (s) => s.options[s.selectedIndex].textContent)];
  ok(empties.every((v) => v === '') && hints[0] === '1' && hints[1] === '1' && Number(hints[2]) > 1000 && hints[3] === '360' && /S355/.test(hints[4]), 'all empty, the model values as placeholders: ' + hints.join(' | '), empties);
  ok(await page.isDisabled('[data-fa-own-clear]'), 'Clear is off while there is nothing to clear');
  const before = await check();
  ok(before[col] && !before[col].marked && Object.keys(before).length > 10, 'design check before: ' + col + ' ' + before[col]?.util);
  await shot('01-before');

  await type('kz', '2');
  ok(await val('kz') === '2', 'weak-axis factor 2 typed');
  const after = await check();
  const others = Object.keys(before).filter((n) => n !== col && before[n].util !== after[n]?.util);
  ok(parseFloat(after[col].util) > parseFloat(before[col].util), col + ' utilization rises: ' + before[col].util + ' → ' + after[col].util);
  ok(others.length === 0, 'the other members keep their utilization', others.slice(0, 5));
  ok(after[col].marked && /own design values/.test(after[col].mark) && /weak axis 2/.test(after[col].title) && Object.values(after).filter((r) => r.marked).length === 1, 'only its results line carries "own design values": ' + after[col].title, after[col]);
  await page.locator('[data-fa-des-table]').scrollIntoViewIfNeeded(); await shot('02-factor');
  await type('kz', '99');
  ok(await val('kz') === '2' && /from 0.1 to 10/.test(await status()), 'a factor out of range is refused and said: ' + await status());

  await pick(rafters); await page.waitForTimeout(700);
  ok(/These 2 members/.test(await page.textContent('[data-fa-own]')), 'two rafters picked');
  await type('deflLimit', '240');
  await pick([rafters[1]]); await page.waitForTimeout(600);
  const one = await val('deflLimit');
  await pick([rafters[0]]); await page.waitForTimeout(600);
  ok(one === '240' && await val('deflLimit') === '240', 'both rafters took L / 240');
  await pick([rafters[0], col]); await page.waitForTimeout(600);
  ok(await val('deflLimit') === '' && await ph('deflLimit') === 'varies' && await ph('kz') === 'varies', 'different values across a pick show "varies"');
  await page.locator('[data-fa-own]').scrollIntoViewIfNeeded(); await shot('03-varies');

  await pick([col]); await page.waitForTimeout(600);
  await page.selectOption(field('grade'), 'S235'); await page.waitForTimeout(700);
  await type('ky', '1.5'); await type('lb', '2000');
  ok(await val('grade') === 'S235' && await val('ky') === '1.5' && await val('lb') === '2000', 'grade, strong-axis factor and unbraced length kept');
  await page.click('[data-fa-own-clear]'); await page.waitForTimeout(700);
  ok(await val('kz') === '' && await val('ky') === '' && await val('lb') === '' && await val('grade') === '', 'Clear on the column: back to the model values');
  const cleared = await check();
  ok(cleared[col].util === before[col].util && !cleared[col].marked && cleared[rafters[0]].marked, 'and its utilization is what it was (' + cleared[col].util + '); the rafter keeps its mark');

  // Undo, one change at a time: Clear, unbraced length, strong factor, grade, L/240, weak factor
  await undo();
  ok(await val('lb') === '2000' && await val('kz') === '2' && await val('grade') === 'S235', 'Undo 1 brings the cleared values back');
  await undo();
  ok(await val('lb') === '' && await val('ky') === '1.5', 'Undo 2: unbraced length gone');
  await undo();
  ok(await val('ky') === '' && await val('grade') === 'S235', 'Undo 3: strong factor gone');
  await undo();
  ok(await val('grade') === '' && await val('kz') === '2', 'Undo 4: grade gone');
  await undo();
  await pick([rafters[0]]); await page.waitForTimeout(600);
  ok(await val('deflLimit') === '', 'Undo 5: L / 240 gone from the rafters');
  await pick([col]); await page.waitForTimeout(600);
  ok(await val('kz') === '2', 'the column still has its factor');
  await undo();
  ok(await val('kz') === '', 'Undo 6: the factor gone');
  await type('kz', '2'); await pick(rafters); await page.waitForTimeout(600); await type('deflLimit', '240');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]);
  const saved = path.join(SHOTS, 'shed.ifc'); await dl.saveAs(saved);
  await page.close();
  await open('/lab/bimcraft?space=paper&workspace=standard');
  await page.setInputFiles('[data-file]', saved);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForTimeout(2000); await settled();
  await page.click('[data-rtab="analysis"]');
  await page.waitForSelector('[data-fa-run]');
  await pick([col]); await page.waitForTimeout(700);
  ok(await val('kz') === '2' && await val('ky') === '', 'saved and opened again: the column has its factor');
  await pick([rafters[1]]); await page.waitForTimeout(600);
  ok(await val('deflLimit') === '240', 'and the rafter its L / 240');
  const re = await check();
  ok(re[col].marked && re[col].util === after[col].util, 'the check gives the same figure as before the save: ' + re[col].util);

  // a member that is gone: its values are left out, and said
  await pick([col]); await page.waitForTimeout(600);
  await page.locator('[data-canvas]').focus().catch(() => {});
  await page.keyboard.press('Delete'); await page.waitForTimeout(1500); await settled();
  const gone = await page.evaluate((n) => window.bimcraftKeys(n), col);
  if (gone == null) {
    await pick([rafters[0]]); await page.waitForTimeout(700);
    ok(await page.locator('[data-fa-own-dropped]').count() === 1 && /1 member that is no longer/.test(await page.textContent('[data-fa-own-dropped]')), 'the column deleted: its values are left out and the panel says so');
    await shot('04-dropped');
    await undo(); await pick([col]); await page.waitForTimeout(700);
    ok(await val('kz') === '2', 'Undo of the delete brings the values back');
  } else console.log('  note: Delete did not remove the column here; the left-out message was not exercised');
  console.log('  machine: ' + await machine(page));
  await page.close();

  // the shared panel in a host that keeps no own values
  await open('/lab/detailcraft?space=paper');
  await page.waitForFunction(() => window.detailcraft && window.detailcraft.view, null, { timeout: 30000 });
  await page.evaluate(() => window.detailcraft.act('sample'));
  await page.waitForFunction(() => window.detailcraft.built.parts.length === 25);
  await page.click('[data-tab="analysis"]');
  const beam = await page.evaluate(() => window.detailcraft.model.state.members.find((m) => m.type === 'beam').id);
  await page.selectOption('[data-fa-des="code"]', 'en'); await page.waitForTimeout(500);
  await page.evaluate((id) => window.detailcraft.select({ kind: 'member', id }), beam);
  await page.waitForSelector('[data-fa-end="start"]', { timeout: 15000 });
  ok(await page.locator('[data-fa-own]').count() === 0, 'DetailCraft: the panel works, the block is not shown');
  await page.click('[data-fa-des-make]'); await page.waitForTimeout(800);
  const dc = await check();
  ok(Object.keys(dc).length > 5 && Object.values(dc).every((r) => !r.marked), 'DetailCraft: the design check runs, no marks (' + Object.keys(dc).length + ' rows)');
} catch (e) {
  fail++; console.log('  FAIL exception: ' + (e.stack || e));
  await shot('failure').catch(() => {});
} finally {
  await browser.close();
}
for (const p of problems) { fail++; console.log('  FAIL ' + p); }
console.log(`browser-member-design: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

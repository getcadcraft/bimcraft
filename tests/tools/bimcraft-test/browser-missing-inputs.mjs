#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-missing-inputs.mjs — MW.1231 on the real /lab/bimcraft page: the Calculations pane's Missing inputs tab on a small model (ducts with
 * two air terminals that have no airflow, a water pipe with a fixture that has no units, no source equipment, no gas, no rooms), metric and inch.
 * The model: node bin/test-bimcraft-missing-inputs.mjs --fixture tools/bimcraft-test/fixtures/missing-inputs.ifc
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-missing-inputs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IFC = path.join(ROOT, 'tools/bimcraft-test/fixtures/missing-inputs.ifc');
const SHOTS = path.join(ROOT, 'tmp/shots/missing-inputs');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  for (const units of ['mm', 'ftin']) {
    console.log('\n== ' + units);
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.addCookies(labCookie());
    await ctx.addInitScript((u) => { try { if (sessionStorage.getItem('mi-set')) return; sessionStorage.setItem('mi-set', '1'); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', u); } catch (e) { /* private mode */ } }, units);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
    await page.setInputFiles('[data-file]', IFC);
    await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
    await page.waitForSelector('[data-mepcalc] [data-mepc-tab="missing"]', { timeout: 20000 });
    const inPane = (sel) => page.evaluate((s) => document.querySelector('[data-mepcalc] ' + s).click(), sel);
    const text = (sel) => page.evaluate((s) => document.querySelector('[data-mepcalc] ' + s)?.textContent.trim() || '', sel);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-miss-row]')].map((tr) => [...tr.children].map((c) => c.textContent.trim())));
    const find = async () => { await inPane('[data-miss-find]'); await page.waitForFunction(() => !document.querySelector('[data-mepcalc] [data-miss-working]') && !document.querySelector('[data-mepcalc] [data-miss-find]')?.disabled && document.querySelector('[data-mepcalc] [data-miss-table], [data-mepcalc] [data-miss-none]'), null, { timeout: 60000 }); };
    const selected = () => page.evaluate(() => window.bimcraftMep.api.host.viewer().selection.size);
    const problems = () => page.evaluate(() => (window.ccProblems ? window.ccProblems.csv() : ''));

    // the Ducts tab posts its Problems first: a Find must neither clear nor double them
    await inPane('[data-mepc-tab="ducts"]');
    await inPane('[data-mepc-check="ducts"]');
    await page.waitForTimeout(1500);
    const before = await problems();
    await inPane('[data-mepc-tab="missing"]');
    ok(await page.evaluate(() => { const t = [...document.querySelectorAll('[data-mepcalc] [data-mepc-tab]')]; return t[t.length - 2].dataset.mepcTab === 'missing' && t[t.length - 2].textContent === 'Missing inputs'; }), 'Missing inputs is the tab before Equipment weights');
    // the strip scrolls (it did before this tab too): scrolled to its end, the last tab is inside the pane
    const clip = await page.evaluate(async () => { const tab = () => document.querySelector('[data-mepcalc] [data-mepc-tab="missing"]'); for (let i = 0; i < 5; i++) { tab().scrollIntoView({ block: 'nearest', inline: 'end' }); await new Promise((r) => setTimeout(r, 400)); if (tab().getBoundingClientRect().right <= document.querySelector('[data-mepcalc]').getBoundingClientRect().right + 1) break; } const b = tab(), r = b.getBoundingClientRect(), p = document.querySelector('[data-mepcalc]').getBoundingClientRect(); return { tabLeft: r.left, tabRight: r.right, paneLeft: p.left, paneRight: p.right }; });
    ok(clip.tabRight <= clip.paneRight + 1 && clip.tabLeft >= clip.paneLeft - 1, 'the last tab can be scrolled into view', clip);
    await page.screenshot({ path: path.join(SHOTS, units + '-00-tabs.png') });
    ok((await text('[data-miss] p')).length > 40 && (await text('[data-miss-find]')) === 'Find missing inputs', 'one sentence and the Find button');
    await find();
    const R = await rows();
    console.log('        ' + JSON.stringify(R));
    console.log('        ' + (await text('[data-miss-sum]')));
    ok(R.map((r) => r[1] + ' ' + r[3]).join(' | ') === 'Source equipment 6 | Airflow 5 | Source equipment 3 | Fixture units 3 | Airflow 3', 'worst first, with the counts read off the drawing', R);
    ok(R[1][0].startsWith('T-deep') && R[4][0].startsWith('T-near') && R[3][0].startsWith('Basin A') && R[1][2] === 'Ducts, Supply air', 'named by tag or name, with check and system', R);
    ok((await text('[data-miss-sum]')) === '5 missing inputs hold back 20 results. The first holds back 6.', 'the summary line', await text('[data-miss-sum]'));
    ok((await page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-miss-empty]')].map((e) => e.dataset.missEmpty).join())) === 'gas,vent', 'gas and ventilation say they had nothing to read');
    ok((await page.evaluate(() => { const d = document.querySelector('[data-mepcalc] [data-miss-notes]'); return d && !d.open && /strainer/i.test(d.textContent); })), 'the fold of notes is closed and holds the strainer with no loss value');
    const caret = await page.evaluate(() => { const s = document.querySelector('[data-mepcalc] [data-miss-notes] > summary'), c = getComputedStyle(s, '::after'); return { content: c.content, font: c.fontFamily, position: c.position, right: c.right, transform: c.transform }; });
    ok(caret.content !== 'none' && caret.content !== 'normal', 'the fold has a caret', caret);
    ok((await problems()) === before && before.length > 0, 'the Problems are neither cleared nor doubled by a Find', { before: before.length, after: (await problems()).length });
    await inPane('[data-miss-notes] > summary'); await page.screenshot({ path: path.join(SHOTS, units + '-01-list.png') });

    // the CSV
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), inPane('[data-miss-csv]')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n');
    ok(dl.suggestedFilename() === 'missing-inputs.csv' && csv.length === 6 && /^Element,What is missing,"?Check and system"?,Results held back/.test(csv[0]) && /T-deep.*,Airflow,"Ducts, Supply air",5/.test(csv[2]), 'Save the list (CSV)', csv);

    // click: selected in the model, the value box under the line
    await page.evaluate(() => window.bimcraftMep.api.host.viewer().select(null));
    await inPane('[data-miss-row="airflow"][data-miss-held="5"] [data-miss-pick]');
    await page.waitForTimeout(800);
    ok((await selected()) >= 1, 'a click selects the terminal in the model', await text('[data-miss-say]'));
    const label = await page.evaluate(() => document.querySelector('[data-mepcalc] [data-miss-value]')?.closest('label')?.textContent || '');
    ok(label === (units === 'mm' ? 'Airflow (L/s), then Enter' : 'Airflow (cfm), then Enter'), 'the box asks in the units of the project', label);
    await page.screenshot({ path: path.join(SHOTS, units + '-02-picked.png') });
    const n0 = await page.evaluate(() => window.bimcraftLive.editor.changes.length);
    await page.fill('[data-mepcalc] [data-miss-value]', units === 'mm' ? '80' : '200');
    await page.press('[data-mepcalc] [data-miss-value]', 'Enter');
    await page.waitForFunction(() => document.querySelectorAll('[data-mepcalc] [data-miss-row]').length === 4, null, { timeout: 60000 }).catch(() => {});
    let after = await rows();
    ok(after.length === 4 && !after.some((r) => r[0].startsWith('T-deep')), 'Enter sets the value and the list is worked out again without that line', after);
    ok((await page.evaluate(() => window.bimcraftLive.editor.changes.length)) === n0 + 1, 'as ONE undo step');
    await inPane('[data-mepc-tab="ducts"]');
    await inPane('[data-mepc-check="ducts"]');
    await page.waitForTimeout(1500);
    const flows = await page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-mepc-table="ducts"] tbody tr')].map((tr) => tr.children[1].textContent));
    ok(flows.includes(units === 'mm' ? '80' : '200'), 'the Ducts check reads the typed airflow', flows);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Control+z');
    await page.waitForFunction((n) => window.bimcraftLive.editor.changes.length === n, n0, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await inPane('[data-mepc-tab="missing"]');
    await find();
    after = await rows();
    ok(after.length === 5 && after[1][0].startsWith('T-deep'), 'Undo brings the line back after the next Find', after);

    // the fixture: the box takes fixture units
    await inPane('[data-miss-row="units"] [data-miss-pick]');
    await page.waitForTimeout(800);
    console.log('        fixture pick: ' + JSON.stringify({ selected: await selected(), said: await text('[data-miss-say]') }));
    ok(await page.evaluate(() => !!document.querySelector('[data-mepcalc] [data-miss-value="units"]')), 'the fixture line has a box for fixture units');
    await page.fill('[data-mepcalc] [data-miss-value="units"]', '2');
    await page.press('[data-mepcalc] [data-miss-value="units"]', 'Enter');
    await page.waitForFunction(() => document.querySelector('[data-mepcalc] [data-miss-table]') && !document.querySelector('[data-mepcalc] [data-miss-row="units"]'), null, { timeout: 60000 }).catch(() => {});
    ok((await rows()).length === 4, 'and the line goes');

    // the source line selects the run its first end is on
    await page.evaluate(() => window.bimcraftMep.api.host.viewer().select(null));
    await inPane('[data-miss-row="source"] [data-miss-pick]');
    await page.waitForTimeout(800);
    console.log('        source pick: ' + (await selected()) + ' parts');
    ok((await selected()) >= 1 && !(await page.evaluate(() => !!document.querySelector('[data-mepcalc] [data-miss-value]'))), 'the source line selects its run and has no box', await text('[data-miss-say]'));
    await page.screenshot({ path: path.join(SHOTS, units + '-03-source.png') });
    ok(!errs.length, 'no console errors', errs);
    await ctx.close();
  }

  // a model with nothing for any check to read, and nothing missing: a new building
  console.log('\n== nothing to read');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* private mode */ } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'MI empty');
  await page.click('[data-new-ok]');
  await page.waitForTimeout(4000);
  await page.evaluate(() => { document.querySelector('#bc-tab-calc')?.click(); });
  await page.waitForSelector('[data-mepcalc] [data-mepc-tab="missing"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-tab="missing"]').click());
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-miss-find]').click());
  await page.waitForSelector('[data-mepcalc] [data-miss-none]', { timeout: 30000 });
  const said = await page.evaluate(() => document.querySelector('[data-mepcalc] [data-miss]').textContent);
  ok(/No check had anything to read/.test(said) && /no supply pipes/.test(said) && /no ducts/.test(said) && /no gas pipes/.test(said) && /no rooms/.test(said), 'an empty building: the tab says which checks had nothing to read', said);
  await ctx.close();
} finally {
  await browser.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

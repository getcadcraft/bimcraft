#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-scripting.mjs (MW.1666) — in /lab/bimcraft, the window's IDS check, its HTML and XLSX reports and its Query panel on the
 * sample house give what `cadcraft ids` / `cadcraft eval` give for the same files; the help topic opens.
 *   node tools/bimcraft-test/browser-scripting.mjs [--shots <dir>]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
const TMPD = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1666-b-'));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + String(d).slice(0, 600) + ')' : '')); } };

fs.copyFileSync(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'), path.join(TMPD, 'sample-house.ifc'));
fs.copyFileSync(path.join(REPO, 'tools/bimcraft-test/fixtures/scripting-sample.ids'), path.join(TMPD, 'scripting-sample.ids'));
const cli = (...a) => spawnSync(process.execPath, [path.join(REPO, 'tools/cli/cadcraft.mjs'), ...a], { cwd: TMPD, encoding: 'utf8', timeout: 100000 });
const ran = cli('ids', 'sample-house.ifc', 'scripting-sample.ids', '--html', 'cli.html', '--xlsx', 'cli.xlsx', '--json');
const J = JSON.parse(ran.stdout).checks[0];
ok(ran.status === 1, 'command line: exit 1', ran.status + ran.stderr);
const LINES = ['select level, count, sum area from walls group by level', 'select count(*) from walls group by level', 'select name, level from doors order by name'];
const tables = LINES.map((l) => JSON.parse(cli('eval', 'sample-house.ifc', l, '--json').stdout));

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimscripting'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const step = (m) => console.log('== ' + m + ' (' + Math.round(process.uptime()) + 's)');
const R = '[data-ids-results] ';
try {
  step('open');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 150000 });
  await page.waitForFunction(() => window.ccProblems && window.bimcraftIds && window.bimcraftPicture);
  await page.setInputFiles('[data-file]', path.join(TMPD, 'sample-house.ifc'));
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  await page.evaluate(() => { let p = document.querySelector('[data-ids-details]'); while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } });
  step('IDS check');
  await page.setInputFiles('[data-ids-input]', path.join(TMPD, 'scripting-sample.ids'));
  await page.waitForSelector(R + '[data-ids-obj]');
  const w = await page.evaluate(() => { const p = document.querySelector('[data-ids-shown]'); return { failed: Number(p.dataset.failed), passed: Number(p.dataset.passed), perSpec: [...document.querySelectorAll('[data-ids-specs] > li')].map((l) => [l.querySelectorAll('[data-ids-obj="failed"]').length, l.querySelectorAll('[data-ids-obj]').length]) }; });
  const want = J.specifications.map((s) => [s.failed, s.applicable]);
  ok(w.failed === J.counts.failingObjects && w.passed === J.counts.objectsApplicable - J.counts.failingObjects && JSON.stringify(w.perSpec) === JSON.stringify(want), 'window: the same counts as the command line', JSON.stringify(w) + ' ' + JSON.stringify(want));
  const save = async (fmt) => { const [dl] = await Promise.all([page.waitForEvent('download'), page.click(R + '[data-ids-save="' + fmt + '"]')]); const f = path.join(TMPD, 'window-' + dl.suggestedFilename()); await dl.saveAs(f); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(f) }; };
  const html = await save('html');
  const mine = fs.readFileSync(path.join(TMPD, 'cli.html'), 'utf8'), theirs = html.bytes.toString('utf8');
  const tables_ = (s) => s.slice(s.indexOf('<h1>'));
  ok(tables_(mine) === tables_(theirs), 'the HTML report is the window\'s report (from the title to the end)', html.name + ' ' + mine.length + ' / ' + theirs.length);
  if (tables_(mine) !== tables_(theirs)) { let i = 0; const a = tables_(mine), b = tables_(theirs); while (a[i] === b[i]) i++; console.log(a.slice(i - 100, i + 150), '\n---\n', b.slice(i - 100, i + 150)); }
  const xlsx = await save('xlsx');
  ok(Math.abs(xlsx.bytes.length - fs.statSync(path.join(TMPD, 'cli.xlsx')).size) < 64, 'the XLSX report has the same size', xlsx.bytes.length + ' / ' + fs.statSync(path.join(TMPD, 'cli.xlsx')).size);
  const rp = await ctx.newPage();
  await rp.goto('file://' + path.join(TMPD, 'cli.html'));
  ok((await rp.locator('h3').count()) === 3 && /Walls have a fire rating/.test(await rp.textContent('body')), 'the command line\'s report opens in a browser');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await rp.screenshot({ path: path.join(SHOTS, 'report.png') }); await page.screenshot({ path: path.join(SHOTS, 'ids.png') }); }
  await rp.close();
  step('query panel');
  await page.evaluate(() => { let p = document.querySelector('[data-query-details]'); while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } document.querySelector('[data-query-details]').dispatchEvent(new Event('toggle')); });
  await page.waitForSelector('[data-query-line]');
  for (const [i, line] of LINES.entries()) {
    await page.fill('[data-query-line]', line);
    await page.press('[data-query-line]', 'Enter');
    await page.waitForTimeout(700);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-query-table] tbody tr')].map((r) => [...r.children].map((c) => c.textContent)));
    const same = rows.length === tables[i].rows.length && rows.every((r, k) => r.every((c, j) => { const v = tables[i].rows[k][j]; return typeof v === 'number' ? Math.abs(Number(c.replace(/[^0-9.\-]/g, '')) - v) < 0.01 : c.trim() === String(v).trim(); }));
    ok(same, 'window query = cadcraft eval: ' + line, JSON.stringify(rows.slice(0, 3)) + ' / ' + JSON.stringify(tables[i].rows.slice(0, 3)));
  }
  step('help');
  await page.evaluate(() => window.cadcraftHelp.open('script-a-building-model'));
  await page.waitForFunction(() => /Script a building model/.test(document.body.textContent) && /cadcraft eval house\.ifc/.test(document.body.textContent), null, { timeout: 30000 });
  ok(true, 'the help topic opens with its examples');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'help.png') });
  ok(!errors.length, 'no page errors', errors.join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + e.message.slice(0, 500)); }
finally { await browser.close(); fs.rmSync(TMPD, { recursive: true, force: true }); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

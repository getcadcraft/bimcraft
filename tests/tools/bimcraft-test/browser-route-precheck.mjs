#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-route-precheck.mjs — "Before you route" (MW.1561) in the real /lab/bimcraft page (the dev build). Opens the two-storey
 * model of `node bin/test-bimcraft.mjs --precheck --write` (fixtures/mep-route/precheck-two-storeys.ifc): take the numbers from the
 * model, delete a supply terminal, Route asks first, Route anyway routes, the numbers survive Save and reopen, a row without a
 * number raises nothing; then the model with a basin that has no drain connector. Shots in tmp/shots/mep-route.
 *   node tools/bimcraft-test/browser-route-precheck.mjs     (run as root; uses tools/addons-test/admin.php for the test admin)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/mep-route');
const FILE = path.join(ROOT, 'fixtures/mep-route/precheck-two-storeys.ifc');
const NODRAIN = path.join(ROOT, 'fixtures/mep-route/precheck-no-drain.ifc');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + String(extra).slice(0, 400) : '')); } };
const php = (script, cmd) => JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', script, cmd], { cwd: ROOT }).toString().trim().split('\n').pop());
const { cookie } = php('tools/addons-test/admin.php', 'session');
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((x) => path.join(cacheDir, build, x)).find((x) => fs.existsSync(x));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  const [cn, cv] = cookie.split('=');
  await ctx.addCookies([{ name: cn, value: cv, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  const open = async (file) => {
    await page.goto('https://getcadcraft.com/lab/bimcraft?space=paper', { waitUntil: 'load' });
    await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
    await page.reload({ waitUntil: 'load' });
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
    await page.waitForTimeout(3000);   // the page settles (the Project Browser fills after the model opens)
    const tab = page.locator('[data-ws-lower="model"]');   // the workspace's Model tab holds the Clash check
    if (await tab.count()) await tab.first().click();
    await page.evaluate(() => { const d = document.querySelector('[data-clash-details]'); d.open = true; d.dispatchEvent(new Event('toggle')); });
    await page.waitForSelector('[data-mep-route] [data-pc]', { timeout: 60000 });
  };
  const AR = '[data-mep-route]', RS = '[data-mep-route-systems]';
  const status = (s) => page.textContent(s + ' [data-pc-status]');
  const findings = (s) => page.$$eval(s + ' [data-pc-finding]', (b) => b.map((x) => x.textContent));
  const expected = (s) => page.$$eval(s + ' [data-pc-exp]', (b) => b.map((x) => x.closest('tr').textContent + '=' + x.value));
  const changes = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const selection = () => page.evaluate(() => window.bimcraftLive.viewer.selection.size);

  console.log('== (a) take the numbers from the model');
  await open(FILE);
  ok(await status(AR) === 'Ready to route', 'ducts: ready, nothing stated: ' + await status(AR));
  ok(await status(RS) === 'Ready to route', 'drain: ready');
    await page.click(AR + ' [data-pc-take]');
  await page.click(RS + ' [data-pc-take]');
  const ex = await expected(AR), exd = await expected(RS);
  ok(await status(AR) === 'Ready to route' && await status(RS) === 'Ready to route', 'still ready for ducts and drain after taking the numbers');
  ok(ex.length >= 7 && ex.every((x) => !x.endsWith('=')) && ex.some((x) => /Supply terminalsAll levels6=6/.test(x)), 'ducts: every row filled: ' + ex.join(' · '));
  ok(exd.some((x) => /BasinsAll levels4=4/.test(x)) && exd.some((x) => /ToiletsAll levels2=2/.test(x)), 'drain: ' + exd.join(' · '));
  await page.locator(AR + ' [data-pc]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, 'precheck-ready.png') });

  console.log('== (b) delete a supply terminal on level 2');
  const key = await page.evaluate(() => {
    const ed = window.bimcraftLive.editor, v = window.bimcraftLive.viewer, ids = ed.api.GetLineIDsWithType(ed.mid, ed.W.IFCAIRTERMINAL);
    for (let i = 0; i < ids.size(); i++) if (ed.api.GetLine(ed.mid, ids.get(i)).Name?.value === 'S-23') { const k = [...v.allKeys()].find((x) => x % 1e9 === ids.get(i)) ?? ids.get(i); v.select([k]); return k; }
    return null;
  });
  const c0 = await changes();
  await page.locator('[data-status]').click({ force: true }).catch(() => {});
  await page.keyboard.press('Delete');
  await page.waitForTimeout(800);
  if (await page.locator('[data-delete-guard-yes]').count()) await page.click('[data-delete-guard-yes]');
  await page.waitForFunction((n) => window.bimcraftLive.editor.changes.length > n, c0, { timeout: 30000 });
  await page.click(AR + ' [data-pc-again]');
  let f = await findings(AR);
  ok(f.length === 1 && f[0] === 'Level 2: Supply terminals: 2 found, 3 expected', 'the duct check: ' + f.join(' | '));
  ok(await status(AR) === 'Findings: 1', await status(AR));
  await page.click(AR + ' [data-pc-finding]');
  await page.waitForTimeout(500);
  ok(await selection() === 2, 'clicking the finding selects the 2 that are there: ' + await selection());
  // pick the route: the air handler to the three terminals of level 1
  const terms = await page.$$eval('[data-ar-term]', (b) => b.map((x) => [x.getAttribute('data-ar-term'), x.parentElement.textContent]));
  for (const [k, label] of terms.filter(([, l]) => /S-1\d/.test(l))) { await page.check(`[data-ar-term="${k}"]`); await page.fill(`[data-ar-flow="${k}"]`, '100'); }
  await page.fill('[data-ar-h]', '2600');
  const c1 = await changes();
  await page.click('[data-ar-route]');
  await page.waitForSelector(AR + ' [data-pc-ask]');
  ok((await page.textContent(AR + ' [data-pc-ask] p')) === 'Findings: 1. Route anyway?' && await changes() === c1, 'Route asks first and names the count; nothing drawn yet');
  await page.locator(AR + ' [data-pc-ask]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, 'precheck-ask.png') });
  await page.click('[data-pc-cancel]');
  ok(await page.locator('[data-pc-ask]').count() === 0 && await changes() === c1, 'Cancel: no question left, nothing drawn');

  console.log('== (f) Route anyway');
  await page.click('[data-ar-route]');
  await page.click('[data-pc-anyway]');
  await page.waitForFunction(() => /^Drew |^No network/.test(document.querySelector('[data-ar-msg]')?.textContent || ''), null, { timeout: 120000 });
  const msg = await page.textContent('[data-ar-msg]');
  ok(/^Drew \d+ duct runs reaching \d of 3 terminals/.test(msg) && await changes() === c1 + 1, 'routed, the after-route line shows: ' + msg);

  console.log('== (e) a row with no number raises nothing');
  const rowSel = await page.$$eval(AR + ' [data-pc-exp]', (b) => b.map((x) => x.getAttribute('data-pc-exp')).filter((k) => k.startsWith('air:supply|')));
  const lvl2 = rowSel.filter((k) => !k.endsWith('|*'))[1];
  for (const k of [lvl2, 'air:supply|*']) { await page.fill(`${AR} [data-pc-exp="${k}"]`, ''); await page.press(`${AR} [data-pc-exp="${k}"]`, 'Tab'); await page.waitForTimeout(600); }
  ok(await status(AR) === 'Ready to route', 'cleared level 2 and all levels for supply terminals: ' + await status(AR) + ' ' + (await findings(AR)).join(' | '));
  await page.fill(`${AR} [data-pc-exp="${lvl2}"]`, '3'); await page.press(`${AR} [data-pc-exp="${lvl2}"]`, 'Tab'); await page.waitForTimeout(600);
  f = await findings(AR);
  ok(f.length === 1 && /2 found, 3 expected/.test(f[0]), 'a typed number brings the finding back: ' + f.join(' | '));

  console.log('== (d) Save and reopen');
  const before = await expected(AR);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);   /* the panel's Save as IFC is not on screen in every workspace layout */
  const saved = path.join(ROOT, 'fixtures/mep-route/precheck-saved.ifc');
  await dl.saveAs(saved);
  await open(saved);
  const after = await expected(AR);
  ok(fs.readFileSync(saved, 'utf8').includes('CadCraft_MepExpected') && JSON.stringify(before) === JSON.stringify(after), 'the expected numbers are the same after Save and reopen', JSON.stringify([before, after]));
  ok((await findings(AR)).length === 1, 'and so is the finding');
  fs.rmSync(saved);

  console.log('== (c) a basin from a family with no drain connector');
  await open(NODRAIN);
  const dr = await findings(RS), du = await findings(AR);
  const basin = dr.filter((x) => /no drain connector/.test(x));
  ok(basin.length === 1 && /, Level 1: no drain connector$/.test(basin[0]), 'drain names it: ' + dr.join(' | '));
  ok(du.every((x) => !/connector/.test(x)), 'ducts does not: ' + du.join(' | '));
  await page.click(RS + ' [data-pc-finding="connector"]');
  await page.waitForTimeout(500);
  ok(await selection() === 1, 'clicking selects the basin: ' + await selection());
  await page.locator(RS + ' [data-pc]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, 'precheck-nodrain.png') });
  await page.selectOption('[data-rs-system]', 'water');
  ok((await findings(RS)).every((x) => !/connector/.test(x)), 'water: no connector finding (it has its water): ' + (await findings(RS)).join(' | '));
  ok(!problems.length, 'no console errors', problems.join(' | '));
} finally { await browser.close(); }
console.log((fail ? 'FAILED ' : 'passed ') + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);

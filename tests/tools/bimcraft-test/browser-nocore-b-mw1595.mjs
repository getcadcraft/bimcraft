#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-nocore-b-mw1595.mjs: the second half of the MW.1595 browser check (door, floor type, quantities, save and reopen), /lab, headless:
 *   nice -n 10 timeout 280 node tools/bimcraft-test/browser-nocore-b-mw1595.mjs [--shots <dir>]      run as root (a test admin session)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimnocore'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const throttled = new Set();   // the anonymous hardware report answers 429 after many runs from this machine: not this test's
page.on('response', (r) => { if (r.status() === 429) throttled.add(r.url()); });
await page.addInitScript(() => { delete window.showSaveFilePicker; });
await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
await page.evaluate(() => { try { localStorage.removeItem('bimcraft.walls'); localStorage.setItem('bimcraft.model.units', 'mm');  } catch (e) { /* none */ } });
await page.reload({ waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { state: 'visible', timeout: 90000 });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y, o) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, o); };
const hover = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); };
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[i][1] * p[(i + 1) % p.length][0]; return Math.abs(s / 2); };
const walls = () => page.evaluate(() => { const S = window.bimcraftPlan.state; return S.data.walls.map((w) => ({ guid: w.guid, key: window.bimcraftRes.api.kb() + w.id, a: w.a, b: w.b, t: w.t, joins: (w.joins || []).map((j) => ({ kind: j.kind, pos: j.pos, other: j.other, style: j.style || 'mitre', through: j.through === true })), joinOff: { a: !!w.joinOff?.a, b: !!w.joinOff?.b }, outline: [...(S.outlines?.get(w.guid) || [])].map((q) => [q[0], q[1]]) })); });
const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
const rebuilt = () => page.waitForFunction(() => !/Working/.test(document.body.innerText.slice(0, 200000)), null, { timeout: 90000 }).catch(() => {});
const undo = async () => { await page.click('[data-act="undo"]'); await page.waitForTimeout(400); await rebuilt(); await settled(); };
const tool = async (name) => { await page.evaluate((n) => document.querySelector(`[data-mtool="${n}"]`).click(), name); await page.waitForTimeout(300); await settled(); };
const status = () => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()).filter(Boolean).join(' | '));
const editorUncore = async (name) => {
  await page.waitForSelector('[data-assembly-editor]', { timeout: 30000 });
  if (await page.$('[data-assembly-duplicate]')) await page.click('[data-assembly-duplicate]');
  await page.fill('[data-assembly-name]', name);
  while (await page.evaluate(() => { const c = [...document.querySelectorAll('[data-assembly-layers] input[aria-label^="Core "]')].find((x) => x.checked); if (c) c.click(); return !!c; }));
};
const save = async () => { await page.click('[data-assembly-save]'); await page.waitForSelector('[data-assembly-editor]', { state: 'detached', timeout: 30000 }); await settled(); };
const snap = () => page.evaluate(() => { const S = window.bimcraftPlan.state; return { walls: S.data.walls.map((w) => ({ guid: w.guid, t: w.t, core: w.assembly.layers.some((l) => l.core), name: w.assembly.name, layers: w.assembly.layers.length })), openings: (S.data.openings || []).map((o) => o.wallGuid) }; });
const file = path.join('/tmp', 'mw1595-saved.ifc');
try {
  if (process.env.PART !== 'reopen') {   // PART=reopen opens the file the last run saved: each half fits one time box on a busy server
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'No core b'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== a coreless wall type, a room, a door');
  await page.click('[data-wall-assemblies-menu]');
  await editorUncore('Bare wall'); await save();
  await tool('wall');
  await planClick(0, 0); await planClick(5000, 0); await planClick(5000, 4000); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settled();
  let S = await snap();
  ok(S.walls.length === 2 && S.walls.every((w) => w.name === 'Bare wall' && !w.core), 'two walls drawn with "Bare wall", no core', S.walls);
  await tool('door');
  await hover(2500, 0); await page.waitForTimeout(300); await planClick(2500, 0); await settled();
  S = await snap();
  ok(S.openings.length === 1, 'a door is placed in the coreless wall', { S, said: (await status()).slice(0, 300) });
  await page.keyboard.press('Escape'); await settled();
  await shot('b1-door');

  console.log('== a floor type with no core');
  await tool('drawfloor');
  await page.evaluate(() => { const s = document.querySelector('[data-eltype-new="floor"]'); s.value = [...s.options].find((o) => /Timber|timber|joist/.test(o.textContent))?.value || s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  for (const [x, y] of [[500, 500], [4500, 500], [4500, 3500], [500, 3500]]) await planClick(x, y);
  await page.keyboard.press('Enter'); await settled(); await page.keyboard.press('Escape'); await settled();
  await tool('select');
  await planClick(1500, 2500); await page.waitForTimeout(600);
  if (!(await page.$("[data-mp-eltype-edit]"))) await page.evaluate(() => { const S = window.bimcraftPlan.state, f = [...(S.data.derived?.floors || [])][0]; if (f) window.bimcraftVis.pick([window.bimcraftRes.api.kb() + f.id]); });
  await page.waitForTimeout(600);
  await page.waitForSelector('[data-mp-eltype-edit]', { timeout: 15000 });
  await page.evaluate(() => document.querySelector('[data-mp-eltype-edit]').click());
  await editorUncore('Bare floor');
  ok(await page.$eval('[data-assembly-nocore]', (p) => !p.hidden), 'the floor type editor says it has no core');
  await save();
  const fl = await page.evaluate(() => window.bimcraftElementTypes.types('floor').find((x) => x.name === 'Bare floor'));
  ok(fl && !fl.layers.some((l) => l.core), 'the floor type "Bare floor" saved with no core and the floor drew', fl && { layers: fl.layers.length });
  await shot('b2-floor');

  console.log('== save the IFC file and open it again');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => (document.querySelector('[data-tbfile="save"]') || document.querySelector('[data-act="save"]')).click())]);
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  ok(/\\"version\\":2|"version":2/.test(text), 'the saved file holds the recipes as version 2');
  }
  if (process.env.PART !== 'draw') {
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => (window.bimcraftPlan?.state?.data?.walls || []).length === 2 || !!window.bimcraftTypeSwap?.list('').some((r) => r.name === 'Bare wall'), null, { timeout: 90000 });
  const back = await page.evaluate(() => ({ wall: window.bimcraftTypeSwap.list('').filter((r) => r.name === 'Bare wall').length, floor: window.bimcraftElementTypes.types('floor').filter((x) => x.name === 'Bare floor').map((x) => x.layers.some((l) => l.core)) }));
  ok(back.wall === 1 && back.floor.length === 1 && back.floor[0] === false, 'reopened: the wall type and the floor type are back, without a core', back);
  console.log('== quantities and the assembly schedule');
  await page.waitForFunction(() => (window.bimcraftPlan?.state?.data?.walls || []).length === 2, null, { timeout: 90000 }).catch(() => {});
  await page.click('[data-model-layout="plan"]').catch(() => {}); await page.waitForTimeout(300);
  await page.evaluate(() => { const x = document.querySelector('[data-model-walltype]'); x.value = 'ext-2x6'; x.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(300);
  await page.click('[data-wall-assemblies-menu]'); await editorUncore('Bare siding'); await save();
  await tool('wall'); await planClick(0, 6000); await planClick(3000, 6000); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settled();   // an edit, so the schedules list is filled
  const kinds = await page.$$eval('[data-msched-kind] option', (o) => o.map((x) => x.value));
  let rows = [];
  if (kinds.includes('finishes')) { await page.evaluate(() => { const s2 = document.querySelector('[data-msched-kind]'); s2.value = 'finishes'; s2.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(1500); rows = await page.evaluate(() => [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent))); }
  ok(rows.some((r) => /ext|outside/i.test(r[1])) && rows.some((r) => /int|inside/i.test(r[1])), 'the finishes schedule of a coreless wall (the others are one structure layer, with no finish) counts the outer layer outside and the inner layer inside', { kinds, rows });
  console.log('  finish rows: ' + JSON.stringify(rows).slice(0, 500));
  }
  ok(problems.filter((p) => !/429|hardware/.test(p)).length === 0, 'no page errors', problems);
} catch (e) { fail++; console.log('  FAIL script stopped: ' + e.message.split('\n').slice(0, 5).join(' / ')); await shot('zz-b-error').catch(() => {}); }
console.log('\n' + pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

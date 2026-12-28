#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-nocore-c-mw1595.mjs: floor, ceiling and roof types with no core drawn in the page, from a file made by MW1595_FIXTURE=/tmp/mw1595-fr.ifc node bin/test-bimcraft.mjs --typeswap. Based on the second half of the MW.1595 browser check (door, floor type, quantities, save and reopen), /lab, headless:
 *   nice -n 10 timeout 280 node tools/bimcraft-test/browser-nocore-c-mw1595.mjs [--shots <dir>]      run as root (a test admin session)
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
try {
  await page.setInputFiles('[data-file]', '/tmp/mw1595-fr.ifc');
  await page.waitForFunction(() => !!window.bimcraftTypeSwap?.list('').some((r) => r.name === 'Two boards') && (window.bimcraftPlan?.state?.data?.walls || []).length === 4, null, { timeout: 120000 }).catch(async () => { await page.click('[data-model-layout="plan"]').catch(() => {}); });
  await page.click('[data-model-layout="plan"]').catch(() => {}); await page.waitForTimeout(1500); await settled();
  const got = await page.evaluate(() => { const S = window.bimcraftPlan.state, d = S.data?.derived || {}; const list = (k) => (d[k] || []).map((x) => x.typeKey); return { walls: (S.data?.walls || []).length, floors: list('floors'), ceilings: list('ceilings'), roofs: list('roofs'), types: ['floor', 'ceiling', 'roof'].map((k) => window.bimcraftElementTypes.types(k).filter((x) => x.name === 'Bare ' + k).map((x) => x.layers.some((l) => l.core))) }; });
  ok(got.walls === 4 && got.floors.join() === 'floor-bare' && got.ceilings.join() === 'ceiling-bare' && got.roofs.join() === 'roof-bare', 'opened: four walls, a floor, a ceiling and a roof of types with no core are there', got);
  ok(got.types.every((x) => x.length === 1 && x[0] === false), 'the three types are back without a core', got.types);
  await shot('c1-floor-roof-ceiling');
  ok(problems.filter((p) => !/429|hardware/.test(p)).length === 0, 'no page errors', problems);
} catch (e) { fail++; console.log('  FAIL script stopped: ' + e.message.split('\n').slice(0, 5).join(' / ')); await shot('zz-c-error').catch(() => {}); }
console.log('\n' + pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

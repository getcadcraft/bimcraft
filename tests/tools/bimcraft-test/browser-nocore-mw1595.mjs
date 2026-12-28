#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-nocore-mw1595.mjs: wall, floor, roof and ceiling types with no core (roadmap MW.1595), in the real page, /lab, headless:
 *   nice -n 10 timeout 280 node tools/bimcraft-test/browser-nocore-mw1595.mjs [--shots <dir>]      run as root (a test admin session)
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
const PART = process.env.PART || 'all';   // on a busy server run PART=types and PART=walls apart: each fits one time box
const tool = async (menu, name) => { if (menu) await page.click(`[${menu}] > summary`); await page.click(`[data-mtool="${name}"]`); await settled(); };
const status = () => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()).filter(Boolean).join(' | '));
const pickKeys = (keys) => page.evaluate((k) => window.bimcraftVis.pick(k), keys);
const setLayers = async (name, ts) => {
  await page.click('[data-wall-assemblies-menu]');
  await page.waitForSelector('[data-assembly-editor]', { timeout: 15000 });
  if (await page.$('[data-assembly-duplicate]')) await page.click('[data-assembly-duplicate]');   // a project type is open: make a new one, do not rename it
  await page.fill('[data-assembly-name]', name);
  const rows = () => page.$$('[data-assembly-layers] tbody tr input[aria-label^="Thickness"]');
  while ((await rows()).length > ts.length) await page.locator('[data-assembly-layers] tbody tr button[aria-label="Remove layer"], [data-assembly-layers] tbody tr button:has-text("×")').first().click();
  while ((await rows()).length < ts.length) await page.click('[data-assembly-editor] button:has-text("Add layer")');
  for (let i = 0; i < ts.length; i++) {
    await page.selectOption(`[data-assembly-layers] select[aria-label="Function ${i + 1}"]`, 'finish');
    await page.fill(`[data-assembly-layers] input[aria-label="Thickness ${i + 1}"]`, ts[i] + ' mm');
    await page.uncheck(`[data-assembly-layers] input[aria-label="Core ${i + 1}"]`);
  }
};
const saveType = async () => { await page.click('[data-assembly-save]'); await page.waitForSelector('[data-assembly-editor]', { state: 'detached', timeout: 20000 }); await settled(); };
const types = () => page.evaluate(() => window.bimcraftTypeSwap.list('').map((r) => ({ key: r.key, name: r.name, t: r.t })));
const data = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ guid: w.guid, key: window.bimcraftRes.api.kb() + w.id, typeKey: w.typeKey, t: w.t, a: w.a.slice(), b: w.b.slice(), just: w.justification || 'center', layers: w.assembly.layers.length, core: w.assembly.layers.some((l) => l.core) })));
try {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'No core'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== the assembly editor: two boards and one layer, no core');
  await setLayers('Boards 25', [12.5, 12.5]);
  const txt = await page.$eval('[data-assembly-editor]', (d) => d.textContent);
  ok(/Total thickness 2[56][^·]*· no core/.test(txt), 'the total line says "no core"', txt.match(/Total thickness[^.]{0,30}/)?.[0]);
  ok(await page.$eval('[data-assembly-nocore]', (p) => !p.hidden && p.textContent === 'No layer is marked as core: this assembly has none.'), 'the line under the list: "No layer is marked as core: this assembly has none."');
  ok(!!(await page.$('[data-assembly-nocore-preview]')), 'the preview writes "no core" where the core dimension would be');
  await shot('1-editor-nocore');
  if (PART !== 'walls') {
  // a broken core is still refused
  await page.check('[data-assembly-layers] input[aria-label="Core 1"]');
  await page.fill('[data-assembly-layers] input[aria-label="Thickness 1"]', '0 mm');
  await page.click('[data-assembly-save]'); await page.waitForTimeout(500);
  const err = await page.$eval('[data-assembly-editor] .bc-error', (p) => p.textContent).catch(() => '');
  ok(!!(await page.$('[data-assembly-editor]')) && /core needs physical thickness/i.test(err), 'a marked core with no thickness is still refused', err);
  await page.selectOption('[data-assembly-layers] select[aria-label="Function 1"]', 'finish');
  await page.fill('[data-assembly-layers] input[aria-label="Thickness 1"]', '12.5 mm');
  await page.uncheck('[data-assembly-layers] input[aria-label="Core 1"]');
  }
  await saveType();
  if (PART !== 'walls') { await setLayers('Single 100', [100]); await saveType(); }
  let TY = await types();
  const boards = TY.find((x) => x.name === 'Boards 25'), single = TY.find((x) => x.name === 'Single 100');
  ok(boards && near(boards.t, 25, 0.1) && (PART === 'walls' || (single && near(single.t, 100, 0.1))), 'saved: Boards 25 (25 mm) and Single 100 (100 mm)', TY);

  console.log('== docked layout: the location line list');
  await page.click('[data-settings-open]'); await page.waitForSelector('dialog[data-app-settings][open]');
  await page.click('[data-settings-tab="general"]').catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const r = document.querySelector('input[name="workspace"][value="docked"]'); r.click(); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  await page.click('.ws-ribbon [data-ws-command="wall"]').catch(async () => { await page.click('[data-ws-tab]'); await page.click('.ws-ribbon [data-ws-command="wall"]'); });
  await page.waitForTimeout(400); await settled();
  const lines = () => page.$$eval('[data-model-wallref] option', (o) => o.map((x) => (x.disabled ? '(off) ' : '') + x.textContent));
  const starter = TY.find((x) => x.key !== boards.key && x.key !== single?.key && x.t > 150);
  await page.selectOption('[data-model-walltype]', starter.key); await page.waitForTimeout(300);
  let L = await lines();
  ok(L.length === 6 && L.some((x) => /Core centerline/.test(x)), 'a cored type offers six location lines, the core ones among them', L);
  await page.selectOption('[data-model-wallref]', 'coreCenter');
  await page.selectOption('[data-model-walltype]', boards.key); await page.waitForTimeout(500);
  L = await lines();
  const chosen = await page.$eval('[data-model-wallref]', (s) => s.value);
  ok(L.filter((x) => !/^\(off\)/.test(x)).length === 3 && !L.filter((x) => !/^\(off\)/.test(x)).some((x) => /[Cc]ore/.test(x)) && L.some((x) => x === '(off) No core lines: this type has no core') && chosen === 'center', 'Boards 25: no core line offered, a greyed line says why, and the chosen core line gave way to the centre line', { L, chosen });
  await shot('2-location-lines');

  if (PART !== 'types') {
  console.log('== an existing wall on core centre keeps its place');
  await page.selectOption('[data-model-walltype]', starter.key); await page.waitForTimeout(300);
  await page.selectOption('[data-model-wallref]', 'coreCenter');
  await planClick(0, 0); await planClick(5000, 0); await planClick(5000, 4000); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settled();
  let W = await data();
  ok(W.length === 2 && W.every((w) => w.just === 'coreCenter' && w.core), 'two joined walls of the cored type drawn on the core centre line', W);
  const w0 = W[0];
  await pickKeys([w0.key]); await page.waitForTimeout(700);
  await shot('3-props-before');
  await page.selectOption('[data-mp-type]', boards.key); await settled();
  const said = await status();
  W = await data();
  const w1 = W.find((w) => w.guid === w0.guid);
  ok(w1.typeKey === boards.key && w1.just === 'center' && near(w1.a[1], w0.a[1], 0.1) && near(w1.b[1], w0.a[1], 0.1), 'changed to Boards 25: the centre line is where it was, y ' + w0.a[1].toFixed(2) + ' -> ' + w1.a[1].toFixed(2), { w0, w1 });
  ok(/no core\. The wall now follows the location line: Centerline/i.test(said) || /follows the location line: Cent/i.test(said), 'the status line names the line it now follows', said.slice(0, 400));
  await pickKeys([w0.key]); await page.waitForTimeout(700);
  const P = await page.$$eval('[data-mp-just] option', (o) => o.map((x) => (x.disabled ? '(off) ' : '') + x.textContent));
  ok(!P.filter((x) => !/^\(off\)/.test(x)).some((x) => /Core/.test(x)) && P.some((x) => /^\(off\) No core lines/.test(x)), 'Properties offers no core line for it, with the word why', P);
  await shot('4-props-after');

  console.log('== join, door, a second coreless wall');
  const joins = await page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => (w.joins || []).map((j) => j.kind).join()));
  ok(joins.every((j) => j.includes('L')), 'the coreless wall and the cored wall are still joined at the corner', joins);
  await page.evaluate(() => window.bimcraftVis.pick([]));
  await page.click('[data-ws-tab="architecture"]').catch(() => {});
  await page.click('.ws-ribbon [data-ws-command="door"]'); await page.waitForTimeout(500); await settled();
  await planClick((w1.a[0] + w1.b[0]) / 2, w1.a[1]); await settled(); await page.keyboard.press('Escape'); await settled();
  const doors = await page.evaluate(() => (window.bimcraftPlan.state.data.openings || []).map((o) => ({ wall: o.wallGuid, kind: o.kind })));
  ok(doors.length === 1 && doors[0].wall === w0.guid, 'a door goes into the coreless wall', doors);
  await shot('5-plan-join-door');

  console.log('== automatic dimensions with core faces');
  await page.evaluate(() => document.querySelector('[data-autodim]')?.click());
  await page.waitForSelector('[data-autodim-say]', { timeout: 10000 });
  await page.check('[data-autodim-opt="core"]');
  const say = await page.$eval('[data-autodim-say]', (p) => p.textContent);
  ok(/Walls with no core are dimensioned to the outside face \(1\)/.test(say), 'the dialog says once that the coreless wall is measured to the outside face', say);
  await page.click('[data-autodim-go]'); await settled();
  await shot('6-dims');

  }
  ok(problems.filter((p) => !/429|hardware/.test(p)).length === 0, 'no page errors', problems);
} catch (e) { fail++; console.log('  FAIL script stopped: ' + e.message.split('\n').slice(0, 4).join(' / ')); await shot('zz-error'); }
console.log('\n' + pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

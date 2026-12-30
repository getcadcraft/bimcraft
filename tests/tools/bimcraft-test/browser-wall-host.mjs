#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-room-draw.mjs — MW.265 in the real page, /lab, headless: Draw a room by dragging (4 x 3 m), one Undo; a second room against it;
 * Inside faces against Wall centers; Join rooms (with the question about a door); Finish walls round a room with a door, Flip, one Undo.
 *   flock /var/lock/cadcraft-browser.lock nice -n 10 timeout 600 node tools/bimcraft-test/browser-room-draw.mjs [--shots <dir>]   as root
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
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimwallhost'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
await page.reload({ waitUntil: 'networkidle' });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
const planDrag = async (a, b, name) => { const p = await at(...a), q = await at(...b); await page.mouse.move(...p, { steps: 2 }); await page.mouse.down(); await page.mouse.move(...q, { steps: 8 }); if (name) await shot(name); await page.mouse.up(); await settled(); };
const model = () => page.evaluate(() => { const s = window.bimcraftPlan.state, d = s.data; return {
  walls: d.walls.map((w) => ({ guid: w.guid, id: w.id, a: w.a, b: w.b, t: w.t })), floors: d.derived.floors.length, openings: d.openings.length,
  rooms: d.derived.spaces.map((x) => ({ name: x.name, seed: x.seed })).sort((a, b) => a.name.localeCompare(b.name)),
  areas: (s.loops?.rooms || []).map((r) => r.area).sort((a, b) => b - a) }; });
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const rebuilt = () => page.waitForFunction(() => !/Working/.test(document.body.innerText.slice(0, 200000)), null, { timeout: 90000 }).catch(() => {});
const undo = async () => { await page.click('[data-act="undo"]'); await page.waitForTimeout(400); await rebuilt(); await settled(); };
const rooms = async (name) => { if (!(await page.isVisible(`[data-mtool="${name}"]`))) await page.click('[data-space-tools] > summary'); await page.click(`[data-mtool="${name}"]`); await settled(); };

const host = () => page.evaluate(() => ({ w: window.bimcraftWallHost.walls(), o: window.bimcraftWallHost.openings() }));
const r1 = (v) => Math.round(v);
const seg = (w) => [w.a[0], w.a[1], w.b[0], w.b[1]].map(r1).join();
const select = async (keys) => { await page.click('[data-mtool="select"]'); await settled(); await planClick(...keys); await page.waitForTimeout(400); await settled(); };
const tool = async (name) => { if (!(await page.isVisible(`[data-mtool="${name}"]`))) await page.click('[data-space-tools] > summary'); await page.click(`[data-mtool="${name}"]`); await settled(); };
const setVal = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await page.waitForTimeout(400); await settled(); };
const drawWall = async (a, b) => { await tool('wall'); await planClick(...a); await planClick(...b); await page.keyboard.press('Enter'); await settled(); await page.click('[data-mtool="select"]'); await settled(); };
try {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Hosted'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== 1. a wall with a door and a window, a thin wall beside it, Host on a wall');
  await tool('wall');
  await page.selectOption('[data-mopts="wall"] select', 'generic-100').catch(() => {});
  await drawWall([0, 0], [6000, 0]);
  await tool('door'); await planClick(1500, 0); await settled();
  await tool('window'); await planClick(4300, 0); await settled();
  await drawWall([0, 1200], [6000, 1200]);
  let m = await host();
  ok(m.w.length === 2 && m.o.length === 0, 'two walls drawn', m.w.map(seg));
  const H = m.w[0].guid, T = m.w[1].guid;
  const hosted = async () => (await host()).w.find((w) => w.guid === T);
  const main = async () => (await host()).w.find((w) => w.guid === H);
  const holes = async () => (await host()).o.filter((o) => o.wallGuid === T).sort((a, b) => a.offset - b.offset);
  await select([3000, 1200]);
  ok(await page.isVisible('[data-mp-host]'), 'Properties has Host on a wall');
  await shot('1-props');
  await page.click('[data-mp-host]'); await settled();
  ok(/Click the wall to host on/.test(await page.textContent('[data-model-hint]')), 'the hint says what to click', await page.textContent('[data-model-hint]'));
  await planClick(3000, 30); await settled(); await page.waitForTimeout(500); await settled();
  let t = await hosted(), h = await holes();
  ok(Math.abs(t.a[1] - (t.t / 2 + m.w[0].t / 2)) < 1 && Math.abs(t.len - 6000) < 2, 'it lies against the clicked face', seg(t));
  ok(h.length === 2 && h.every((o) => o.from), 'door and window openings go through it', h.map((o) => [r1(o.offset), r1(o.width), r1(o.sill)]));
  ok(await page.isVisible('[data-mp-hostname]') && await page.$eval('[data-mp-hostface]', (s) => s.value) !== '', 'Properties names the host');
  await shot('2-hosted-plan');

  console.log('== 2. move the host 500 mm (drag it), one Undo');
  await select([5700, 0]);
  const y0 = (await main()).a[1];
  await planDrag([3000, 0], [3000, -500]);
  let a = await main(); t = await hosted();
  const moved = a.a[1] - y0;
  ok(Math.abs(moved + 500) < 30 && Math.abs(t.a[1] - a.a[1] - (t.t / 2 + a.t / 2)) < 1, 'both moved', [moved, seg(a), seg(t)]);
  await shot('3-moved');
  await undo();
  a = await main(); t = await hosted();
  ok(Math.abs(a.a[1] - y0) < 1 && Math.abs(t.a[1] - y0 - (t.t / 2 + a.t / 2)) < 1, 'one Undo brings both back', [seg(a), seg(t)]);

  console.log('== 3. drag the host end 1 m longer; move the window; add and delete a door');
  await select([3000, 0]);
  const len0 = (await hosted()).len;
  await planDrag([6000, 0], [7000, 0]);
  a = await main(); t = await hosted();
  ok(Math.abs(a.len - 7000) < 30 && Math.abs(t.len - a.len) < 2 && t.len > len0 + 900, 'the hosted wall is longer by the same', [a.len, t.len]);
  await undo();
  const win = async () => page.evaluate(() => window.bimcraftPlan.state.data.openings.find((o) => o.kind === 'window'));
  let w = await win();
  await select([w.offset + w.width / 2, 0]);
  await setVal('[data-mp-ostart]', '4400');
  w = await win(); h = await holes();
  ok(Math.abs(w.offset - 4400) < 2 && h.length === 2 && Math.abs(h[1].offset - w.offset) < 2, 'the window moved: the hole moved with it', [w.offset, h.map((o) => r1(o.offset))]);
  await tool('door'); await planClick(3300, (await main()).a[1]); await settled();
  h = await holes();
  ok(h.length === 3, 'a door added: a hole appears', h.length);
  await select([3300, (await main()).a[1]]);
  await page.keyboard.press('Delete'); await page.waitForTimeout(500); await settled();
  ok((await holes()).length === 2, 'the door deleted: the hole goes', (await holes()).length);

  console.log('== 4. 3D and a section');
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(1500); await settled();
  await shot('4-split-3d');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(500);
  await tool('section'); await planClick(w.offset + 300, -1500); await planClick(w.offset + 300, 1500); await page.waitForTimeout(800); await settled();
  await page.click('[data-mtool="select"]'); await settled();
  await planClick(w.offset + 300, -1500); await page.waitForTimeout(1500);   // the section's mark opens it
  const [sd] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.keyboard.press('Control+s')]);
  const sf = path.join(fs.mkdtempSync('/tmp/wallhost-'), 's.ifc'); await sd.saveAs(sf);
  const sg = fs.readFileSync(sf, 'utf8').match(/IFCANNOTATION\('([^']{22})'[^\n]*Section A/i)?.[1];
  if (sg) { await page.evaluate((g) => window.bimcraftElevEdit.open('section:' + g), sg); await page.waitForTimeout(1500); }
  const open = !!(await page.$('[data-ev-svg]'));
  ok(open, 'the section opens');
  await shot('5-section');
  if (open) { await page.$eval('[data-ev-close]', (b) => b.click()); await page.waitForTimeout(800); }   // the floating toolbar lies over it at this size
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('[data-canvas]').viewer.view('back')); await page.waitForTimeout(1200);
  await shot('5-3d-back');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(500);

  console.log('== 5. typed values, dragged off, Set free');
  const tc = async () => { const x = await hosted(); return [x.a[0] + 500, x.a[1]]; };
  await select(await tc());
  await setVal('[data-mp-hostgap]', '40');
  t = await hosted(); a = await main();
  ok(Math.abs(t.a[1] - a.a[1] - (t.t / 2 + a.t / 2 + 40)) < 1 && (await holes()).length === 2, 'a typed gap', seg(t));
  await setVal('[data-mp-hostgap]', '0');
  const was = seg(await hosted());
  await select(await tc());
  const mid = async () => { const x = await hosted(); return [(x.a[0] + x.b[0]) / 2, x.a[1]]; };
  await planDrag(await mid(), [(await mid())[0], (await mid())[1] + 800]);
  ok(seg(await hosted()) === was, 'dragged off its host: refused', seg(await hosted()));
  const said = await page.evaluate(() => document.body.innerText.match(/This wall is hosted[^\n]*/)?.[0] || '');
  ok(/Set free/.test(said), 'the words name Set free', said);
  await select(await tc());
  await page.click('[data-mp-hostfree]'); await page.waitForTimeout(400); await settled();
  ok(!(await hosted()).hostTie && (await holes()).length === 2 && (await holes()).every((o) => !o.from), 'Set free: the openings stay as ordinary ones');
  await select([5700, (await main()).a[1]]);
  await planDrag([3000, (await main()).a[1]], [3000, (await main()).a[1] - 600]);
  ok((await main()).a[1] < -300, 'the host moved', (await main()).a[1]);
  ok(seg(await hosted()) === was, 'the freed wall stays when the host moves', [seg(await hosted()), was]);
  await undo(); await undo();
  ok(!!(await hosted()).hostTie, 'Undo ties it again');

  console.log('== 6. delete the host: the question, both answers');
  const hostPick = async () => { const x = await main(); await select([5700, x.a[1]]); };
  await hostPick(); await page.keyboard.press('Delete');
  await page.waitForSelector('dialog[data-host-guard][open]');
  await shot('6-ask');
  await page.click('[data-host-guard-cancel]'); await page.waitForTimeout(400); await settled();
  ok((await host()).w.length === 2, 'Cancel keeps everything');
  await hostPick(); await page.keyboard.press('Delete');
  await page.waitForSelector('dialog[data-host-guard][open]');
  await page.click('[data-host-guard-free]'); await page.waitForTimeout(600); await settled();
  m = await host();
  ok(m.w.length === 1 && m.w[0].guid === T && !m.w[0].hostTie && m.o.length === 2, 'Set them free: the thin wall stays with its openings', [m.w.length, m.o.length]);
  await undo();
  await hostPick(); await page.keyboard.press('Delete');
  await page.waitForSelector('dialog[data-host-guard][open]');
  await page.click('[data-host-guard-too]'); await page.waitForTimeout(600); await settled();
  ok((await host()).w.length === 0, 'Delete them too: both gone');
  await undo();
  m = await host();
  ok(m.w.length === 2 && !!m.w.find((x) => x.guid === T).hostTie && m.o.length === 2, 'Undo brings both, still tied');

  console.log('== 7. finish walls of a room follow a room wall');
  await tool('drawroom').catch(() => {});
  await page.click('[data-space-tools] > summary').catch(() => {});
  await tool('drawroom'); await page.selectOption('[data-rd-type]', 'generic-100');
  await planDrag([0, 3000], [4000, 6000]);
  await tool('finishwalls'); await planClick(2000, 4500); await settled(); await page.waitForTimeout(500); await settled();
  m = await host();
  const fins = m.w.filter((x) => x.hostTie && x.hostTie.host !== H);
  ok(fins.length === 4, 'four finish walls, hosted', fins.length);
  const north = m.w.find((x) => !x.hostTie && Math.abs(x.a[1] - 6050) < 2 && Math.abs(x.b[1] - 6050) < 2);
  const lin = fins.find((x) => x.hostTie.host === north.guid);
  await select([1000, 6050]);
  await planDrag([2000, 6050], [2000, 6550]);
  m = await host();
  const n2 = m.w.find((x) => x.guid === north.guid), l2 = m.w.find((x) => x.guid === lin.guid);
  ok(n2.a[1] > 6400 && Math.abs(l2.a[1] - lin.a[1] - (n2.a[1] - north.a[1])) < 1, 'the room wall moved and its finish wall followed', [n2.a[1], l2.a[1]]);
  await shot('7-finish-follow');

  console.log('== 8. save and reopen');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.keyboard.press('Control+s')]);
  const file = path.join(fs.mkdtempSync('/tmp/wallhost-'), 'saved.ifc');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  ok(/HostStart/.test(text) && /CadCraft_HostedOpening/.test(text), 'the saved file holds the ties', text.length);
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => /Opened /.test(document.body.innerText), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { if (!(window.bimcraftPlan?.view && window.bimcraftPlan.state.on)) document.querySelector('[data-model-draw], [data-model-toggle]')?.click(); });
  await page.waitForFunction(() => window.bimcraftPlan?.state?.on, null, { timeout: 60000 }); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(500); await settled();
  m = await host();
  ok(m.w.filter((x) => x.hostTie).length === 5 && !!m.w.find((x) => x.guid === T)?.hostTie, 'reopened: the ties are kept', m.w.filter((x) => x.hostTie).length);
} catch (e) { fail++; console.log('  FAIL threw ' + e.message); await shot('err'); }
const real = problems.filter((p) => !/status of 429|This wall is hosted/.test(p));
ok(!real.length, 'no console or page errors', real.slice(0, 6));
await browser.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

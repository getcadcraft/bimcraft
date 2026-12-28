#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-devices-seat.mjs — MW.1294 in the real page, /lab/bimcraft: a model with no walls of its own, six outlets and a panel placed freely, two linked
 * models A and B; pick the seven, Seat on a linked model's walls, choose A, reach 1000, Seat; one undo; link A moved 2 m and reloaded.
 *   tools/gpu-remote/run.sh --session mw1294 --lab --timeout 600 -- tools/bimcraft-test/browser-devices-seat.mjs
 */
// gpu-with: tools/bimcraft-test/devices-seat
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, '../../tmp/mw1294'); fs.mkdirSync(SHOTS, { recursive: true });
const file = (n) => fs.readFileSync(path.join(HERE, 'devices-seat', n), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) console.log('  note http ' + r.status() + ' ' + r.url().slice(0, 140)); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'seat'), [method, params, ++id]);
const call = async (name, args) => { const r = (await rpc('tools/call', { name, arguments: args })).result; if (r.isError) console.log('  note ' + name + ': ' + r.content?.[0]?.text?.slice(0, 300)); return r; };
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(500); await quiet(); };
const devs = () => page.evaluate(() => window.bimcraftRes.state.devs.map((d) => ({ guid: d.guid, kind: d.kind, tag: d.tag, wall: d.wall, link: d.link, at: d.at, angle: d.angle, height: d.height, id: d.id })).sort((a, b) => (a.tag < b.tag ? -1 : 1)));
const select = (guids) => page.evaluate((g) => { const A = window.bimcraftRes.api; A.host.select(window.bimcraftRes.state.devs.filter((d) => g.includes(d.guid)).map((d) => A.kb() + d.id)); }, guids);
const selected = () => page.evaluate(() => { const A = window.bimcraftRes.api, keys = new Set(A.host.viewer()?.selection || []); return window.bimcraftRes.state.devs.filter((d) => keys.has(A.kb() + d.id)).map((d) => d.guid); });
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const btn = () => page.evaluate(() => { const b = document.querySelector('[data-res-elseat]'); return b ? { disabled: b.disabled, title: b.title, visible: !!b.getClientRects().length } : null; });
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  console.log('  machine: ' + await machine(page));
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Services'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  const level = (await call('model_describe', {})).structuredContent.levels[0];

  console.log('== six outlets and a panel placed freely (on stand-in walls that are then deleted)');
  // where each ends up, facing: north (0,1), south, east, west
  const spots = [['socket', 1000, 177.15, 0, 1], ['socket', 3000, 897.15, 0, 1], ['socket', 357.15, 2000, 1, 0], ['socket', 4642.85, 2000, -1, 0], ['socket', 1500, -257.15, 0, 1], ['board', 2500, 3442.85, 0, -1], ['socket', 2500, 2000, 0, 1]];
  const temp = [];
  for (const [, x, y, nx, ny] of spots) { const cx = x - nx * 57.15, cy = y - ny * 57.15, t = [-ny, nx]; const r = await call('walls_add', { level: level.guid, type: 'int-2x4', points: [[cx - t[0] * 250, cy - t[1] * 250], [cx + t[0] * 250, cy + t[1] * 250]] }); temp.push(...r.structuredContent.walls); await settled(); }
  const add = await call('devices_add', { level: level.guid, walls_from: 'model', devices: spots.map(([kind, x, y, nx, ny], i) => ({ kind, at: [x + nx * 20, y + ny * 20], wall: temp[i] })) });
  await settled();
  await call('elements_delete', { guids: temp }); await settled();
  let d0 = await devs();
  const guids = spots.map(([, x, y]) => d0.find((d) => near(d.at[0], x, 2) && near(d.at[1], y, 2))?.guid);
  ok(d0.length === 7 && guids.every(Boolean), 'seven devices stand free where they were put', d0.map((d) => [d.tag, d.at.map(Math.round)]));
  await select(guids); await page.waitForTimeout(300);
  let b = await btn();
  ok(b && b.disabled && /Load a linked model/.test(b.title), 'no link loaded: the button is off and says why', b);

  console.log('== link A and B');
  await page.evaluate((files) => {
    window.__files = Object.fromEntries(Object.entries(files).map(([n, text]) => [n, new File([text], n, { lastModified: 1000 })]));
    window.__pick = 'A.ifc';
    window.showOpenFilePicker = async () => { const name = window.__pick; return [{ kind: 'file', name, getFile: async () => window.__files[name], queryPermission: async () => 'granted', requestPermission: async () => 'granted' }]; };
  }, { 'A.ifc': file('A.ifc'), 'B.ifc': file('B.ifc') });
  for (const [n, size] of [['A.ifc', 1], ['B.ifc', 2]]) { await page.evaluate((x) => { window.__pick = x; }, n); await page.click('[data-link-add]'); await page.waitForFunction((k) => window.bimcraftLinks?.state.loaded.size === k, size, { timeout: 90000 }); await settled(); }
  // a wall of the open model, nearer to two of the devices than any wall of A
  await call('walls_add', { level: level.guid, type: 'int-2x4', points: [[0, 500], [5000, 500]] }); await settled();
  d0 = await devs();
  await select([]); await page.waitForTimeout(300);
  b = await btn();
  ok(b && b.disabled && /Pick one or more/.test(b.title), 'nothing picked: the button is off and says why', b);
  await select(guids); await page.waitForTimeout(400);
  b = await btn();
  ok(b && !b.disabled && b.visible, 'seven picked with links loaded: the button is on and shown beside the Electrical tool', b);
  ok(!!(await page.$('[data-mp-elseat]')), 'the properties of the picked devices offer it too');
  await page.screenshot({ path: path.join(SHOTS, '1-before.png') });
  if (b.visible) await page.click('[data-res-elseat]'); else await page.click('[data-mp-elseat]');
  await page.waitForSelector('[data-res-elseat-dialog][open]');
  const opts = await page.$$eval('[data-elseat-link] option', (o) => o.map((x) => x.textContent));
  const reach0 = await page.inputValue('[data-elseat-reach]');
  ok(opts.join() === 'A.ifc,B.ifc' && /^600/.test(reach0), 'the dialog offers both links and a reach of 600 mm', [opts, reach0]);
  await page.fill('[data-elseat-reach]', '6000 mm'); await page.click('[data-elseat-go]');
  ok(!!(await page.$('[data-res-elseat-dialog][open]')) && /from 50/.test(await page.textContent('[data-res-elseat-dialog]')), 'a reach of 6000 mm is refused in the dialog');
  await page.fill('[data-elseat-reach]', '1000 mm'); await page.selectOption('[data-elseat-link]', 'link-1');
  await page.screenshot({ path: path.join(SHOTS, '2-dialog.png') });
  await page.click('[data-elseat-go]'); await page.waitForTimeout(500); await settled(); await page.waitForTimeout(800);
  const s = await status();
  ok(/Seated: 6 \(moved 120 to 840 mm\)\./.test(s) && /No wall within reach: 1\./.test(s), 'the status reads: ' + s);
  let now = await devs();
  const g = (i, l = now) => l.find((d) => d.guid === guids[i]);
  ok(guids.slice(0, 6).every((_, i) => g(i).link === 'link-1'), 'six are on walls of A', now.map((d) => [d.tag, d.link]));
  ok(near(g(0).at[1], 57.15) && near(g(1).at[1], 57.15) && near(g(4).at[1], -57.15) && near(g(2).at[0], 57.15) && near(g(3).at[0], 4942.85) && near(g(5).at[1], 3942.85), 'each on the face of A\'s wall on the side it was on; the own wall did not win', now.map((d) => [d.tag, d.at.map(Math.round)]));
  ok(g(5).kind === 'board' && near(g(5).height, g(5, d0).height) && near(g(6).at[0], 2500) && near(g(6).at[1], 2000), 'the panel keeps its height; the middle outlet stayed');
  const sel = await selected();
  ok(sel.length === 1 && sel[0] === guids[6], 'the one left is picked', sel.length);
  await page.screenshot({ path: path.join(SHOTS, '3-seated.png') });

  console.log('== one undo');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(600); await settled(); await page.waitForTimeout(600);
  now = await devs();
  ok(guids.every((_, i) => near(g(i).at[0], g(i, d0).at[0]) && near(g(i).at[1], g(i, d0).at[1]) && g(i).link === g(i, d0).link), 'one undo puts all seven back', now.map((d) => [d.tag, d.at.map(Math.round), d.link]));

  console.log('== the assistant tool, then link A moved 2 m');
  const r = await call('devices_seat', { devices: guids, link: 'link-1', reach: 1000 }); await settled();
  ok(!r.isError && r.structuredContent.seated.length === 6 && r.structuredContent.left.length === 1, 'devices_seat gives the same answer as a list', r.structuredContent || r.content);
  await page.evaluate((text) => { window.__files['A.ifc'] = new File([text], 'A.ifc', { lastModified: 2000 }); window.__pick = 'A.ifc'; }, file('A-moved.ifc'));
  await page.click('[data-link-load="link-1"]'); await page.waitForTimeout(2500); await settled(); await page.waitForTimeout(800);
  now = await devs();
  ok(near(g(0).at[0], 3000) && near(g(3).at[0], 6942.85) && near(g(6).at[0], 2500), 'A moved 2 m east and reloaded: the seated devices follow, the other stays', now.map((d) => [d.tag, d.at.map(Math.round)]));
  await page.screenshot({ path: path.join(SHOTS, '4-moved.png') });
  console.log('== the command (menus, Find a command)');
  await select(guids.slice(0, 2)); await page.waitForTimeout(400);
  const cmd = await page.evaluate(() => { const c = window.ccInput.commands.find((x) => x.id === 'build.seatdevices'); return { has: !!c, why: window.ccInput.why ? window.ccInput.why('build.seatdevices') : null }; });
  await page.evaluate(() => { window.ccInput.run('build.seatdevices'); });
  const opened = await page.waitForSelector('[data-res-elseat-dialog][open]', { timeout: 8000 }).then(() => true).catch(() => false);
  ok(cmd.has && opened, 'the command Seat on a linked model\'s walls runs and opens the dialog', cmd);
  if (opened) await page.click('[data-elseat-cancel]');
  const real = problems.filter((p) => !/status of 429/.test(p));
  ok(!real.length, 'no console or page errors (rate-limit answers aside)', real.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e.message)); await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {}); console.log(problems.slice(0, 5)); }
finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

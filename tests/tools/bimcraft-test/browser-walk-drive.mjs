#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-walk-drive.mjs (MW.1600): driving a vehicle in Walk, in /lab/bimcraft. A small site (walk-drive-fixture.mjs): three
 * library cars, a wall, a 10 % ramp and a placed person. The hint, F in, the keys, the wheels, the wall, the ramp, the person,
 * F out, and what Walk's end asks (Put it back / Keep it here, one Undo).
 *    timeout 300 node tools/bimcraft-test/browser-walk-drive.mjs [--part 1|2] [--shots <dir>]   (1: driving and Keep; 2: ramp, person)
 * Run as root (a test admin session for /lab). SwiftShader draws on the CPU.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/walk-drive');
fs.mkdirSync(SHOTS, { recursive: true });
const FILE = path.join(REPO, 'tmp/walk-drive/site.ifc');
fs.mkdirSync(path.dirname(FILE), { recursive: true });
execFileSync('node', [path.join(REPO, 'tools/bimcraft-test/walk-drive-fixture.mjs'), FILE], { stdio: 'ignore' });

let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${m}${d !== undefined ? ' — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 400) : ''}`); };

const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimmodel'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const problems = [];
const V = '(document.querySelector("[data-canvas]").viewer)';

try {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(3000);
  await page.setInputFiles('[data-file]', { name: 'drive.ifc', mimeType: 'application/x-step', buffer: fs.readFileSync(FILE) });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  const ev = (s) => page.evaluate(s);
  const status = () => ev(`document.querySelector('[data-status]').textContent`);

  const startWalk = async () => {
    if (await ev(`!!${V}.walk`)) return;
    await page.click('[data-toolbar] [data-toggle="walk"]');
    await ev(`(() => { const v = ${V}; const b = v.box; v.walkPick([b.min.x + 2, 0.05, (b.min.z + b.max.z) / 2]); })()`);
    await page.waitForFunction(`!!${V}.walk && !!${V}.drive?.cfg.models`, null, { timeout: 15000 });
  };
  await startWalk();
  const cars = await ev(`${V}.drive.all().map((c) => ({ guid: c.guid, key: c.key, name: c.name, library: c.library, L: c.dims.L, W: c.dims.W, wb: c.dims.wb, wr: c.dims.wr, front: c.dims.front, home: c.home, wheels: c.wheels.map((w) => w.reduce((n, p) => n + p.a.length / 9, 0)) }))`);
  ok(cars.length === 3 && cars.every((c) => c.library && Math.abs(c.L - 4.705) < 0.01 && Math.abs(c.wr - 0.33) < 1e-6 && c.wheels.every((n) => n === 56)), 'three library cars found, four wheels of 56 triangles taken out of each', cars.map((c) => [c.library, c.L, c.wheels]));
  // fixture order: A nearest the middle, B lowest in IFC y (largest viewer z), C highest
  const byZ = [...cars].sort((a, b) => a.home.z - b.home.z);
  const [C, A, B] = byZ;
  ok(Math.abs(A.home.h + Math.PI / 2) < 0.01, 'the car faces the way it was placed (+x)', A.home.h);
  const ground = A.home.y;

  /** Stand beside a car's driver side (its left), looking at it. */
  const standBy = (c) => ev(`(() => { const v = ${V}, w = v.walk, h = ${c.home.h}, f = [-Math.sin(h), -Math.cos(h)], r = [Math.cos(h), -Math.sin(h)];
    const x = ${c.home.x} + f[0] * ${c.wb / 2} - r[0] * ${c.W / 2 + 1.2}, z = ${c.home.z} + f[1] * ${c.wb / 2} - r[1] * ${c.W / 2 + 1.2};
    w.pos.set(x, ${ground} + w.o.height, z); w.yaw = Math.atan2(-r[0], -r[1]); w.pitch = -0.3; w.vy = 0; v.applyWalk(); })()`);
  const state = (c) => ev(`(() => { const V = ${V}.drive.cars.get('${c.guid}'); return V && { ...V.state, standIn: !!V.standIn, pivots: V.standIn?.wheels.map((w) => [w.front, w.pivot.rotation.y, w.spin.rotation.x]) || null, eye: ${V}.walk?.pos.toArray(), driving: ${V}.drive.current === V }; })()`);
  const hintText = () => ev(`document.querySelector('[data-walk-drive]')?.textContent || null`);
  const hidden = (c) => ev(`${V}.vis.proxied.has(${c.key})`);
  const press = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
  const still = async (c) => { await page.waitForFunction(`Math.abs(${V}.drive.cars.get('${c.guid}').state.v) < 1e-6`, null, { timeout: 120000, polling: 250 }); return state(c); };
  /**
   * Hold `key` and run the walk's own driving frames in the page (20 per second of driving) until `done`, so that a long
   * drive does not depend on how fast this machine draws. → the vehicle's state.
   */
  const pump = async (c, key, done, max = 600) => {
    await page.keyboard.down(key);
    await ev(`(() => { const v = ${V}, C = v.drive.cars.get('${c.guid}'); let last = null; for (let i = 0; i < ${max}; i++) { v.drive.frame(0.05); const s = C.state; if (${done}) break; last = s.x; } v.applyWalk(); })()`);
    await page.keyboard.up(key);
    return state(c);
  };
  const driveToStop = (c) => pump(c, 'w', 'i > 40 && Math.abs(s.v) < 1e-6 && last !== null && Math.abs(s.x - last) < 1e-6');

  let s = null;
  if (PART !== '2') {
  console.log('== (g) the hint, F, the keys, the wheels');
  await standBy(A);
  ok(await hintText() === 'F: drive', 'the hint shows beside the car', await hintText());
  await page.screenshot({ path: path.join(SHOTS, '1-hint.png') });
  await page.keyboard.press('f');
  s = await state(A);
  ok(s.driving && s.standIn && await hidden(A), 'F gets in: the car is drawn by its stand-in');
  ok(Math.abs(s.eye[1] - (ground + 1.2)) < 1e-3 && Math.abs(s.eye[0] - (s.x + A.front - A.L / 4)) < 0.01, 'the eye is at the driver\'s place, 1.2 m up', s.eye);
  await page.screenshot({ path: path.join(SHOTS, '2-seat.png') });
  const before = s;
  await page.keyboard.down('w');
  await page.waitForFunction(`${V}.drive.cars.get('${A.guid}').state.x > ${before.x + 0.5}`, null, { timeout: 90000, polling: 200 });
  await page.keyboard.up('w');
  s = await still(A);
  ok(s.x > before.x + 0.3 && s.turn > 0.5 && Math.abs(s.eye[0] - before.eye[0] - (s.x - before.x)) < 0.01, 'forward moves the car and the eye with it; the wheels roll', { dx: s.x - before.x, turn: s.turn });
  ok(Math.abs(s.turn - (s.x - before.x) / A.wr) < 0.02 && s.pivots.every((p) => Math.abs(p[2] + s.turn) < 1e-6), 'the wheel turn is distance over radius, on all four', s.turn);
  await page.keyboard.down('a'); await page.keyboard.down('w');
  await page.waitForFunction(`${V}.drive.cars.get('${A.guid}').state.steer < -0.15`, null, { timeout: 90000, polling: 100 });
  const steering = await state(A);
  await page.keyboard.up('w'); await page.keyboard.up('a');
  ok(steering.steer < -0.1 && steering.pivots.filter((p) => p[0]).every((p) => p[1] > 0.1) && steering.pivots.filter((p) => !p[0]).every((p) => p[1] === 0), 'left steers the front pair only', { steer: steering.steer, pivots: steering.pivots });
  ok(await hintText() !== 'F: drive', 'no drive hint while moving', await hintText());
  await still(A);

  console.log('== (h) the wall');
  await ev(`(() => { const C = ${V}.drive.cars.get('${A.guid}'); Object.assign(C.state, C.home); })()`);
  s = await driveToStop(A);
  const wall = A.home.x + A.wb / 2 + 12, gap = wall - (s.x + A.front);
  ok(gap >= -0.001 && gap <= 0.1, 'stops with the bumper 0 to 0.1 m before the wall', gap);
  await page.screenshot({ path: path.join(SHOTS, '3-wall.png') });

  console.log('== (i) F gets out; Walk\'s end asks');
  ok(await hintText() === 'F: get out', 'the hint offers to get out', await hintText());
  await page.keyboard.press('f');
  let w = await ev(`(() => { const w = ${V}.walk; return { pos: w.pos.toArray(), driving: ${V}.drive.driving }; })()`);
  s = await state(A);
  ok(!w.driving && Math.abs(w.pos[1] - (ground + 1.6)) < 1e-3 && Math.abs(Math.abs(w.pos[2] - s.z) - (A.W / 2 + 0.45)) < 0.05 && w.pos[2] < s.z, 'out beside the driver\'s side', { w: w.pos, car: s.z });
  ok(await hidden(A), 'the car stays where it was left');
  const changes = () => ev(`window.bimcraftLive.editor.changes.length`);
  const n0 = await changes();
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-walk-drive-ask]', { timeout: 5000 });
  await page.screenshot({ path: path.join(SHOTS, '4-ask.png') });
  ok(/Put it back/.test(await page.textContent('[data-walk-drive-ask]')) && /Keep it here/.test(await page.textContent('[data-walk-drive-ask]')), 'ending Walk asks Put it back or Keep it here');
  await page.click('[data-drive-putback]');
  ok(!(await hidden(A)) && await changes() === n0 && !(await page.$('[data-walk-drive-ask]')), 'Put it back: the car is drawn from the file again, no change made');

  await startWalk();
  await standBy(A);
  await page.keyboard.press('f');
  await page.keyboard.down('w'); await page.keyboard.down('d');
  await page.waitForFunction(`${V}.drive.cars.get('${A.guid}').state.h < ${A.home.h - 0.12}`, null, { timeout: 90000, polling: 100 });
  await page.keyboard.up('d'); await page.keyboard.up('w');
  const parked = await still(A);
  await page.keyboard.press('Escape');
  await page.click('[data-drive-keep]');
  await page.waitForTimeout(2500);
  const kept = await ev(`(() => { const v = ${V}; const D = v.drive; D.list = null; D.cars.clear(); const c = D.car('${A.guid}'); return { home: c.home, changes: window.bimcraftLive.editor.changes.length, hidden: v.vis.proxied.size, status: document.querySelector('[data-status]').textContent }; })()`);
  ok(kept.changes === n0 + 1 && kept.hidden === 0, 'Keep it here is one change', kept);
  ok(Math.hypot(kept.home.x - parked.x, kept.home.z - parked.z) < 0.02 && Math.abs(Math.atan2(Math.sin(kept.home.h - parked.h), Math.cos(kept.home.h - parked.h))) < 0.01, 'the element now stands and faces where the car was left', { kept: kept.home, parked: { x: parked.x, z: parked.z, h: parked.h } });
  await page.screenshot({ path: path.join(SHOTS, '5-kept.png') });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(2500);
  const undone = await ev(`(() => { const D = ${V}.drive; D.list = null; D.cars.clear(); return { home: D.car('${A.guid}').home, changes: window.bimcraftLive.editor.changes.length }; })()`);
  ok(undone.changes === n0 && Math.hypot(undone.home.x - A.home.x, undone.home.z - A.home.z) < 0.01 && Math.abs(undone.home.h - A.home.h) < 0.005, 'one Undo returns it', undone);

  }
  if (PART !== '1') {
  if (PART !== 'e') {
  console.log('== (d) the ramp');
  await startWalk();
  await standBy(B);
  await page.keyboard.press('f');
  await pump(B, 'w', `s.y > ${ground + 0.12}`);
  const onRamp = await pump(B, 's', 's.v <= 0');
  const tilt = Math.atan((onRamp.yf - onRamp.y) / B.wb) * 180 / Math.PI;
  const floorAt = (x) => ground + Math.max(0, Math.min(1, (x - (B.home.x + B.wb / 2 + 8) ) * 0.1));
  ok(Math.abs(onRamp.y - floorAt(onRamp.x)) < 0.02 && Math.abs(onRamp.yf - floorAt(onRamp.x + B.wb)) < 0.02 && onRamp.yf > ground + 0.1, 'both axles stand on the floor under them', { x: onRamp.x, y: onRamp.y, yf: onRamp.yf, tilt });
  if (onRamp.y > ground + 0.02 && onRamp.yf < ground + 0.99) ok(Math.abs(tilt - 5.71) < 0.15, 'on a 10 % ramp the car tilts 5.7°', tilt);
  else ok(false, 'the car was not stopped with both axles on the ramp', onRamp);
  await page.screenshot({ path: path.join(SHOTS, '6-ramp.png') });
  await page.keyboard.press('Escape');
  await page.click('[data-drive-putback]');

  }
  console.log('== (e) a person in the way');
  await startWalk();
  await standBy(C);
  await page.keyboard.press('f');
  s = await driveToStop(C);
  const personX = C.home.x + C.wb / 2 + 11;
  const room = personX - (s.x + C.front);
  ok(room >= 0.5 && room < 1.4, 'stops 0.5 m or more short of the placed person', room);
  ok(/Someone is in the way/.test(await status()), 'and says so', await status());
  await page.screenshot({ path: path.join(SHOTS, '7-person.png') });
  await page.keyboard.press('Escape');
  await page.click('[data-drive-putback]');
  ok(await ev(`${V}.vis.proxied.size`) === 0, 'nothing is left hidden');

  }
  ok(!problems.length, 'no page or console errors', problems);
} catch (e) {
  ok(false, e.message.split('\n')[0], problems);
} finally {
  await browser.close();
}
console.log(`\nbrowser-walk-drive: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

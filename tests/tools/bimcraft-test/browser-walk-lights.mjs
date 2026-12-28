#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-walk-lights.mjs (MW.1767): a two-room house with a ceiling fitting and its switch, in the real BimCraft on /lab:
 * Night lights the fitting's room and leaves the far room dark, a click on the switch and the F key work it (no undo step, file
 * not changed), L gives a flashlight that follows the view, thick fog hides the far end, the assistant tool view_look and
 * api.walk.look set all four, 60 fittings, and Safe graphics shows the controls off.
 *    flock /var/lock/cadcraft-browser.lock timeout 300 node tools/bimcraft-test/browser-walk-lights.mjs [--shots <dir>]
 *    or on the workstation: tools/gpu-remote/run.sh --session <name> --lab -- tools/bimcraft-test/browser-walk-lights.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch, labCookie } from '../gpu-remote/browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/walk-lights');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
if (!process.env.CC_LAB_COOKIE && process.env.CC_GPU_REMOTE !== '1') { const m = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimelec'], { encoding: 'utf8' })); process.env.CC_LAB_COOKIE = m.name + '=' + m.value; }
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'lights'), [method, params, ++id]);
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const V = 'document.querySelector("[data-canvas]").viewer';
const ev = (code) => page.evaluate(`(() => { const v = ${V}; ${code} })()`);
/** Mean brightness (0-255) of the drawn view, drawn now. */
const lum = () => ev(`v.draw(); const c = v.renderer.domElement, o = document.createElement('canvas'); o.width = 160; o.height = 100; const g = o.getContext('2d'); g.drawImage(c, 0, 0, 160, 100); const d = g.getImageData(0, 0, 160, 100).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return Math.round(s / (d.length / 4) * 10) / 10;`);
/** Spread of the brightness: fog takes it down. */
const spread = () => ev(`v.draw(); const o = document.createElement('canvas'); o.width = 160; o.height = 100; const g = o.getContext('2d'); g.drawImage(v.renderer.domElement, 0, 0, 160, 100); const d = g.getImageData(0, 0, 160, 100).data; const L = []; for (let i = 0; i < d.length; i += 4) L.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); const m = L.reduce((a, b) => a + b) / L.length; return Math.round(Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / L.length) * 10) / 10;`);
const shot = async (n) => fs.writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from((await ev(`v.draw(); return v.renderer.domElement.toDataURL('image/png');`)).split(',')[1], 'base64'));
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Walk lights'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  const level = (await call('model_describe', {})).structuredContent.levels[0].guid;
  // two rooms in a row, 4 x 7 m each, with a wall between that has a gap to walk and look through
  let r = await call('walls_add', { level, points: [[0, 0], [4000, 0], [4000, 14000], [0, 14000]], closed: true, type: 'int-2x4', height: 2700 });
  ok(!r.isError, 'walls', r.content?.[0]?.text); await settled();
  r = await call('walls_add', { level, points: [[0, 7000], [3000, 7000]], type: 'int-2x4', height: 2700 }); ok(!r.isError, 'the wall between', r.content?.[0]?.text); await settled();
  r = await call('floor_add', { level, points: [[0, 0], [4000, 0], [4000, 14000], [0, 14000]], use: 'floor' }); ok(!r.isError, 'the floor', r.content?.[0]?.text); await settled();
  const walls = (await call('walls_list', { level })).structuredContent.walls;
  const south = walls.find((w) => Math.abs(w.a[1]) < 10 && Math.abs(w.b[1]) < 10);
  r = await call('devices_add', { level, devices: [{ kind: 'luminaire', at: [2000, 2500] }, { kind: 'switch', at: [1200, 250], wall: south.guid }, { kind: 'switch', at: [2800, 250], wall: south.guid }] });
  ok(!r.isError, 'a ceiling fitting and two switches', r.content?.[0]?.text); await settled();
  const [lamp, sw, lone] = r.structuredContent.devices;
  r = await call('lights_set', { switch: sw.guid, lights: [lamp.guid] }); ok(!r.isError, 'the switch controls the fitting', r.content?.[0]?.text); await settled();

  await page.click('[data-model-layout="3d"]'); await page.waitForTimeout(800);
  await page.waitForFunction(`!!${V}.lampSource && ${V}.lampList().length === 1`, null, { timeout: 30000 });
  const P = await ev(`return v.lampList()[0].p;`);
  const floorY = await ev(`return v.box.min.y + 0.25;`);
  await page.click('[data-toolbar] [data-toggle="walk"]');
  await ev(`v.walkPick([${P[0]}, ${floorY}, ${P[2]} + 1.4]);`);
  await page.waitForFunction(`!!${V}.walk`, null, { timeout: 20000 });
  /** Stand at plan (dx, dz) from under the fitting, looking `yaw` (0 = plan north), tilted `pitch`. */
  const stand = (dx, dz, yaw = 0, pitch = 0) => ev(`const w = v.walk; w.pos.set(${P[0] + dx}, w.pos.y, ${P[2] + dz}); w.yaw = ${yaw}; w.pitch = ${pitch}; w.vy = 0; v.settle(); v.applyWalk(); return w.pos.toArray();`);

  console.log('== night: the fitting lights its room, the far room stays dark');
  await stand(0, 1.4, 0.3);
  const day = await lum(); await shot('1-day');
  await page.selectOption('[data-mood-set]', 'night'); await page.waitForTimeout(400);
  const lit = await lum(); await shot('2-night-lit');
  await page.selectOption('[data-lamps-set]', 'off'); await page.waitForTimeout(300);
  const dark = await lum(); await shot('3-night-off');
  await page.selectOption('[data-lamps-set]', 'night');
  await stand(0, -9, 0);
  const far = await lum(); await shot('4-night-far-room');
  await page.selectOption('[data-lamps-set]', 'off'); const farOff = await lum(); await page.selectOption('[data-lamps-set]', 'night');
  ok(lit > dark * 1.6 && lit > 45, 'the fitting lights its room at night', { lit, dark, day });
  ok(far < farOff * 1.15 && lit > dark * 1.6, 'the far room stays dark (the fitting adds almost nothing there)', { far, farOff });
  await page.selectOption('[data-mood-set]', 'day'); await page.selectOption('[data-lamps-set]', 'always'); await stand(0, 1.4, 0.3);
  const dayOn = await lum(); await shot('5-day-always');
  ok(dayOn < 245 && dayOn >= day - 1, 'by day the fittings do not burn the picture out', { day, dayOn });
  await page.selectOption('[data-lamps-set]', 'night'); await page.selectOption('[data-mood-set]', 'night');

  console.log('== the switch: a click and F');
  const hist = () => page.evaluate(() => JSON.stringify([window.bimcraftPlan?.state?.undo?.length ?? null, document.querySelector('[data-model-undo], [data-undo]')?.disabled ?? null, document.title]));
  const before = await hist();
  const edits0 = await page.evaluate(() => window.bimcraftControl.log.length);
  await stand(-0.8, 0, Math.PI, 0);
  // look straight at the switch and click it
  const at = await ev(`const data = v.lampsRead(); const keys = [...data.switches].find(([k, s]) => s.guid === ${JSON.stringify(sw.guid)})[0]; const b = v.keyBounds([keys]); const c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
    const w = v.walk; w.pos.set(c[0], w.pos.y, c[2] - 1.0); w.yaw = Math.PI; w.pitch = Math.atan2(c[1] - w.pos.y, 1.0); v.applyWalk(); v.draw(); return v.project(c);`);
  await page.waitForTimeout(300);
  await shot('6-switch');
  const on0 = await lum();
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(500);
  let st = await ev(`return [...v.visit];`);
  const off1 = await lum(); await shot('7-switch-off');
  ok(st.length === 1 && st[0][0] === lamp.guid && st[0][1] === false, 'a click on the switch turns its fitting off', st);
  ok(off1 < on0 * 0.8, 'and the room goes dark', { on0, off1 });
  let said = await page.textContent('[data-status]');
  ok(/Switched off: 1/.test(said), 'the status says so', said);
  await page.keyboard.press('f'); await page.waitForTimeout(400);
  st = await ev(`return [...v.visit];`);
  ok(st.length === 1 && st[0][1] === true, 'F on the switch turns it on again', st);
  ok(await hist() === before && await page.evaluate(() => window.bimcraftControl.log.length) === edits0, 'no undo step, the file is not marked changed', [before, await hist()]);
  await ev(`const data = v.lampsRead(); const k = [...data.switches].find(([k, s]) => s.guid === ${JSON.stringify(lone.guid)})[0]; v.useLamp(k);`);
  said = await page.textContent('[data-status]');
  ok(/no fittings linked/.test(said), 'a switch with no links says so', said);
  await page.keyboard.press('f');   // off again
  await page.click('[data-walk-lights-reset]'); await page.waitForTimeout(300);
  ok((await ev(`return v.visit.size;`)) === 0, 'Reset lights goes back to the model');

  console.log('== flashlight');
  await page.selectOption('[data-lamps-set]', 'off');
  await stand(0, -7, 0);
  const f0 = await lum();
  await page.keyboard.press('l'); await page.waitForTimeout(400);
  const f1 = await lum(); await shot('8-flashlight');
  ok(f1 > f0 * 1.3 && await page.getAttribute('[data-walk-flash]', 'aria-pressed') === 'true', 'L gives a beam', { f0, f1 });
  await stand(0, -7, Math.PI / 2); const f2 = await lum(); await shot('9-flashlight-turned');
  ok(f2 > f0, 'the beam follows the view', { f2 });
  const pic = await ev(`v.draw(true); const a = v.lampPool.flash.intensity; v.draw(); return [a, v.lampPool.flash.intensity];`);
  ok(pic[0] === 0 && pic[1] > 0, 'a saved picture has no flashlight', pic);
  await page.click('[data-walk-flash]');
  ok((await ev(`return v.flashOn;`)) === false, 'the button turns it off');

  console.log('== fog');
  await page.selectOption('[data-mood-set]', 'day');
  await stand(1.4, 2, 0);
  const s0 = await spread(); await shot('10-clear');
  await page.selectOption('[data-fog-set]', 'thick'); await page.waitForTimeout(300);
  const s1 = await spread(); await shot('11-fog-thick');
  ok(s1 < s0 * 0.85, 'thick fog flattens the far end', { s0, s1 });
  await page.selectOption('[data-fog-set]', 'off');

  console.log('== the look command (assistant) and api.walk.look');
  r = await call('view_look', { time: 'night', fog: 'light', fittings: [{ guid: lamp.guid, on: true }], flashlight: 'on' });
  const sc = r.structuredContent;
  ok(!r.isError && sc.time === 'night' && sc.fog === 'light' && sc.flashlight === 'on' && sc.fittings.on === 1, 'view_look sets all four and reports them', sc || r.content?.[0]?.text);
  ok(await page.$eval('[data-fog-set]', (e) => e.value) === 'light', 'the controls follow it');
  const api = await page.evaluate(async ([g]) => {
    const { walkApi } = await import('/assets/apps/bimcraft/dev/addons/bimcraft-api-walk.js');
    const { lookCommand } = await import('/assets/apps/bimcraft/dev/view-lamps.js');
    const v = document.querySelector('[data-canvas]').viewer;
    const w = walkApi({ walkEnv: { look: (s) => lookCommand(v, s) } }, { id: 't' }, { log() {} }, () => {});
    return w.look({ fog: 'thick', fittings: 'all off', flashlight: 'off' });
  }, [lamp.guid]);
  ok(api.fog === 'thick' && api.fittings.on === 0 && api.flashlight === 'off', 'api.walk.look does the same', api);
  await call('view_look', { flashlight: 'on', fog: 'off', fittings: 'model' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok((await ev(`return [!!v.walk, v.flashOn];`)).join() === 'false,false', 'the walk ends and the flashlight goes off');
  await shot('12-orbit');

  console.log('== 60 fittings');
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  const many = [];
  for (let i = 0; i < 59; i++) many.push({ kind: 'downlight', at: [600 + (i % 4) * 900, 600 + Math.floor(i / 4) * 900] });
  r = await call('devices_add', { level, devices: many }); ok(!r.isError, '59 more fittings', r.content?.[0]?.text?.slice(0, 200)); await settled();
  await page.click('[data-model-layout="3d"]'); await page.waitForTimeout(800);
  await page.selectOption('[data-lamps-set]', 'night'); await call('view_look', { time: 'night' });
  await page.click('[data-toolbar] [data-toggle="walk"]');
  await ev(`v.walkPick([${P[0]}, ${floorY}, ${P[2]} + 1.4]);`);
  await page.waitForFunction(`!!${V}.walk`, null, { timeout: 20000 });
  await stand(0, 1.4, 0.3);
  const ft = await ev(`const gl = v.renderer.getContext(), px = new Uint8Array(4), n = 12; const run = () => { const t = performance.now(); for (let i = 0; i < n; i++) { v.walk.yaw += 0.02; v.camera.rotation.y += 0.02; v.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return Math.round((performance.now() - t) / n); };
    run(); const on = run(); v.lampMode = 'off'; v.draw(); const noLights = run(); v.lampMode = 'night'; v.draw(); const lights = [...v.lampPool.points, ...v.lampPool.spots].filter((l) => l.intensity > 0).length; const count = v.lampList().length; return { on, noLights, lights, count, gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || gl.RENDERER) };`);
  console.log('  frame time (ms):', JSON.stringify(ft));
  ok(ft.count === 60 && ft.lights === 8, '60 fittings, 8 lit at a time', ft);
  await shot('13-sixty');
  await page.keyboard.press('Escape');

  console.log('== safe graphics');
  await page.goto(BASE + '/lab/bimcraft?space=paper&safe-graphics', { waitUntil: 'networkidle' });
  const safe = await page.evaluate(async () => { const G = await import('/assets/apps/bimcraft/dev/gfx-safe.js'); return G.safe(); });
  await page.click('[data-empty] [data-new]'); await page.waitForSelector('dialog.bc-new'); await page.click('[data-new-ok]'); await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="3d"]'); await page.waitForTimeout(800);
  const dis = await page.evaluate(() => ({ lamps: document.querySelector('[data-lamps-set]').disabled, fog: document.querySelector('[data-fog-set]').disabled, value: document.querySelector('[data-lamps-set]').value, line: document.querySelector('[data-safe-line]').hidden ? '' : document.querySelector('[data-safe-line]').textContent.trim() }));
  ok(dis.lamps && dis.fog && dis.value === 'off' && /flashlight/.test(dis.line), 'safe graphics: the controls are off, with the reason', { dis, safe });
  ok(!problems.filter((x) => !/429/.test(x)).length, 'no page errors', problems.slice(0, 6));
} catch (e) {
  await page.screenshot({ path: path.join(SHOTS, 'stopped.png') }).catch(() => {});
  console.log((await page.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => '')));
  fail++; console.log('  FAIL stopped: ' + e.message.split('\n').slice(0, 4).join(' | ')); console.log(problems.slice(0, 8));
} finally { await browser.close(); }
console.log(`browser-walk-lights: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

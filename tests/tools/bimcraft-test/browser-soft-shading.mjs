#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 280
// gpu-with: tools/bimcraft-test/fixtures/painted-walls.ifc tools/bimcraft-test/_mw346-files
/**
 * browser-soft-shading.mjs (MW.1805): the Soft shading switch in the real BimCraft on /lab. A drawn room for the pixel checks
 * (corner and floor line darker than mid-wall and open floor, off = the same picture as before, line looks and Clay, a parallel camera
 * without banding, a section cut, Walk, a saved view, a sheet picture, the assistant's screenshot), painted walls keeping their
 * pictures, and Safe graphics greying the switch.
 *    flock /var/lock/cadcraft-browser.lock timeout 300 node tools/bimcraft-test/browser-soft-shading.mjs [--shots <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch, labCookie } from '../gpu-remote/browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/soft-shading');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
if (!process.env.CC_LAB_COOKIE && process.env.CC_GPU_REMOTE !== '1') { const m = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimelec'], { encoding: 'utf8' })); process.env.CC_LAB_COOKIE = m.name + '=' + m.value; }
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
page.on('console', (m) => { if (m.type() === 'error' && !/status of (429|404)|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'soft'), [method, params, ++id]);
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const V = 'document.querySelector("[data-canvas]").viewer';
const ev = (code) => page.evaluate(`(async () => { const v = ${V}; ${code} })()`);
const setSoft = async (on) => { await page.setChecked('[data-soft-set]', on); await page.waitForTimeout(150); };
/** Brightness of a small square at each named point of the model (viewer coordinates), drawn now. */
const at = (pts) => ev(`v.draw(true); const c = v.renderer.domElement, o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0);
  const out = {}; for (const [k, p] of Object.entries(${JSON.stringify(pts)})) { v.camera.updateMatrixWorld(); const q = v.camera.position.clone().set(p[0], p[1], p[2]).project(v.camera);
    const x = Math.round((q.x + 1) / 2 * c.width), y = Math.round((1 - q.y) / 2 * c.height); const d = g.getImageData(x - 2, y - 2, 5, 5).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; out[k] = Math.round(s / 25 * 10) / 10; } return out;`);
const hash = () => ev(`const u = v.snapshot(); let h = 5381; for (let i = 0; i < u.length; i += 3) h = ((h * 33) ^ u.charCodeAt(i)) >>> 0; return h + ':' + u.length;`);
const shot = async (n) => fs.writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from((await ev(`return v.snapshot();`)).split(',')[1], 'base64'));
const ratio = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, Math.round(b[k] / Math.max(a[k], 1) * 1000) / 1000]));
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.lightGraphics'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Soft room'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  const level = (await call('model_describe', {})).structuredContent.levels[0].guid;
  let r = await call('walls_add', { level, points: [[0, 0], [5000, 0], [5000, 5000], [0, 5000]], closed: true, type: 'int-2x4', height: 2700 }); ok(!r.isError, 'walls drawn', r.isError ? r.content?.[0]?.text : ''); await settled();
  r = await call('floor_add', { level, points: [[0, 0], [5000, 0], [5000, 5000], [0, 5000]], use: 'floor' }); ok(!r.isError, 'floor drawn'); await settled();
  await page.click('[data-model-layout="3d"]');
  await page.waitForSelector('[data-soft-set]', { state: 'visible' });
  await page.click('[data-display-set="shaded"]'); await page.waitForTimeout(300);
  const box = await ev(`return { min: v.box.min.toArray(), max: v.box.max.toArray() };`);
  const t = box.max[0] - box.min[0] - 5, ix = box.min[0] + t, iz = box.min[2] + t, fy = box.max[1] - 2.7, cz = (box.min[2] + box.max[2]) / 2, cx = (box.min[0] + box.max[0]) / 2;
  const look = (eye, to) => ev(`v.camera.position.set(${eye}); v.controls.target.set(${to}); v.camera.fov = 70; v.camera.near = 0.05; v.camera.updateProjectionMatrix(); v.controls.update(); v.draw(true);`);
  await look([cx + 1.0, fy + 1.6, cz + 1.0], [ix, fy + 0.8, iz]);
  const P = { corner: [ix + 0.04, fy + 1.0, iz + 0.001], wallMid: [ix, fy + 1.3, cz - 0.3], floorLine: [ix + 0.04, fy, cz - 0.5], floorOpen: [cx - 0.4, fy, cz - 0.4] };
  console.log('== Off and on');
  const h0 = await hash(), a = await at(P); await shot('1-off');
  await setSoft(true);
  const b = await at(P), h1 = await hash(); await shot('2-on');
  const rt = ratio(a, b);
  ok(await ev(`return v.soft === true && v.softDrawn === true && v.look === 'shaded';`), 'the switch turns it on, the look stays Shaded');
  ok(h1 !== h0, 'the picture changes');
  ok(rt.corner < 0.93 && rt.floorLine < 0.93, 'corner and wall-floor line are darker', { off: a, on: b, ratio: rt });
  ok(rt.wallMid > 0.97 && rt.floorOpen > 0.97, 'mid wall and open floor are (nearly) as before', rt);
  await setSoft(false);
  ok(await hash() === h0, 'off: the picture equals the one before');
  console.log('== Looks');
  for (const l of ['hidden', 'clay', 'sketch']) {
    await page.selectOption('[data-look-set]', l); await page.waitForTimeout(150);
    const off = await at(P); await setSoft(true); const on = await at(P); await shot('3-' + l); const k = ratio(off, on);
    ok(await ev(`return v.look === '${l}' && v.softDrawn === true;`) && (k.corner < 0.97 || k.floorLine < 0.97), l + ' with Soft shading: drawn, darker at corners', k);
    if (l === 'clay') ok(k.wallMid > 0.97, 'Clay does not darken twice', { off, on });
    await setSoft(false);
  }
  await page.selectOption('[data-look-set]', 'shaded');
  console.log('== Parallel camera');
  const par = await ev(`const O = v.pass.cam.constructor, live = v.camera, c = new O(-4, 4, 2.5, -2.5, 0.05, 60);
    const k = v.renderer.domElement.width / v.renderer.domElement.height; c.left = -2.5 * k; c.right = 2.5 * k; c.position.set(${[cx + 6, fy + 6, cz + 6]}); c.lookAt(${ix + 1}, ${fy}, ${iz + 1}); c.updateProjectionMatrix(); c.updateMatrixWorld(); v.camera = c;
    const grab = () => { v.draw(true); const o = document.createElement('canvas'); o.width = v.renderer.domElement.width; o.height = v.renderer.domElement.height; const g = o.getContext('2d'); g.drawImage(v.renderer.domElement, 0, 0); return { g, url: o.toDataURL() }; };
    v.soft = false; const off = grab(); v.soft = true; const on = grab();
    const px = (g, p) => { const q = c.position.clone().set(...p).project(c), w = v.renderer.domElement.width, h = v.renderer.domElement.height; return g.getImageData(Math.round((q.x + 1) / 2 * w) - 8, Math.round((1 - q.y) / 2 * h) - 8, 16, 16).data; };
    const stat = (p) => { const x = px(off.g, p), y = px(on.g, p); let lo = 9, hi = 0, s = 0; for (let i = 0; i < x.length; i += 4) { const r = (y[i] + y[i + 1] + y[i + 2]) / Math.max(1, x[i] + x[i + 1] + x[i + 2]); lo = Math.min(lo, r); hi = Math.max(hi, r); s += r; } return { mean: +(s / (x.length / 4)).toFixed(3), lo: +lo.toFixed(3), hi: +hi.toFixed(3) }; };
    const out = { floor: stat([${cx + 0.3}, ${fy}, ${cz + 0.3}]), corner: stat([${ix + 0.08}, ${fy}, ${iz + 0.08}]), url: on.url };
    v.camera = live; v.soft = false; v.draw(true); return out;`);
  fs.writeFileSync(path.join(SHOTS, '4-parallel.png'), Buffer.from(par.url.split(',')[1], 'base64'));
  ok(par.floor.lo > 0.97 && par.floor.hi < 1.03, 'parallel: the open floor has no bands or rings', par.floor);
  ok(par.corner.mean < 0.93, 'parallel: the corner is darker', par.corner);
  console.log('== Section cut');
  await look([cx + 3.5, fy + 5.5, cz + 4.5], [cx, fy, cz]);
  const cut = await ev(`v.setSection({ axis: 'y', offset: ${fy + 1.4 - box.min[1]} }); v.draw(true); return { caps: v.caps.length };`);
  const C = { capFace: [ix - t / 2, fy + 1.4, cz] };
  const c0 = await at(C); await shot('5-section-off'); await setSoft(true); const c1 = await at(C); await shot('5-section-on');
  const under = await at({ inside: [cx, fy, cz] });
  ok(cut.caps > 0 && Math.abs(c1.capFace - c0.capFace) < 8, 'the cut face is filled as before', { caps: cut.caps, off: c0.capFace, on: c1.capFace, floorInside: under.inside });
  await ev(`v.setSection(null); v.draw(true);`);
  console.log('== Walk, large model');
  await ev(`v.startWalk([${cx}, ${fy}, ${cz}]); v.draw();`); await page.waitForTimeout(700);
  ok(await ev(`v.draw(); return v.soft && v.softDrawn;`), 'Walk shows it at rest');
  const walk = await ev(`const real = v.triangles; v.triangles = () => 1e6; const before = v.walk.pos.toArray(); v.walkKey('w', true);
    for (let i = 0; i < 100 && !v.walkMoving; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 600)); v.draw(); const moving = { drawn: v.softDrawn, flag: v.walkMoving };
    v.walkKey('w', false); for (let i = 0; i < 100 && v.walkMoving; i++) await new Promise((r) => setTimeout(r, 100)); v.draw(); const rest = { drawn: v.softDrawn, flag: v.walkMoving };
    v.walkLook(40, 0); v.draw(); const turned = { drawn: v.softDrawn }; await new Promise((r) => setTimeout(r, 600)); v.draw(); const after = { drawn: v.softDrawn };
    v.triangles = real; return { moving, rest, turned, after, went: Math.hypot(...v.walk.pos.toArray().map((x, i) => x - before[i])) };`);
  ok(walk.moving.flag && !walk.moving.drawn && walk.went > 0.05, 'large model: dropped while walking', walk);
  ok(!walk.rest.flag && walk.rest.drawn && !walk.turned.drawn && walk.after.drawn, 'back at rest; turning the head drops it too', walk);
  await ev(`v.stopWalk(); v.moving = true; v.__t = v.triangles; v.triangles = () => 1e6; v.draw();`);
  ok(await ev(`const d = v.softDrawn; v.moving = false; v.triangles = v.__t; v.draw(); return !d && v.softDrawn;`), 'orbiting a large model drops it, resting brings it back');
  console.log('== Saved view, sheet, screenshot');
  await look([cx + 1.0, fy + 1.6, cz + 1.0], [ix, fy + 0.8, iz]);
  await page.click('[data-saved-views]'); await page.waitForSelector('[data-view-name]');
  await page.fill('[data-view-name]', 'Soft corner'); await page.click('[data-view-save]'); await page.waitForTimeout(900);
  await setSoft(false);
  await page.fill('[data-view-name]', 'Plain corner'); await page.click('[data-view-save]'); await page.waitForTimeout(900);
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-view-row]')].map((x) => x.textContent.trim().slice(0, 30)));
  const go = async (i) => { await page.click(`[data-view-row="${i}"] button >> nth=0`); await page.waitForTimeout(900); return { box: await page.isChecked('[data-soft-set]'), soft: await ev(`return v.soft;`) }; };
  const g0 = await go(0), g1 = await go(1);
  ok(g0.box && g0.soft && !g1.box && !g1.soft, 'the saved view brings it back; the other view stays off', { rows, g0, g1 });
  let dl = null;
  for (let tries = 0; tries < 3 && !dl; tries++) [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.evaluate(() => document.querySelector('[data-save], [data-model-save], [data-file-save]')?.click())]);
  if (!dl) { await page.screenshot({ path: path.join(SHOTS, 'no-download.png') }); console.log('  status: ' + await page.textContent('[data-status]')); }
  const ifc = path.join(SHOTS, 'soft.ifc'); await dl.saveAs(ifc);
  ok(/'Soft shading: Soft corner'/.test(fs.readFileSync(ifc, 'utf8')), 'the file has the row');
  const sheet = await ev(`const SH = await import('/assets/apps/bimcraft/dev/sheet-3d.js'), B = await import('/assets/apps/bimcraft/dev/views-bim.js'); const C = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const p = v.camera.position, d = v.camera.getWorldDirection(p.clone()), view = { name: 'T', pos: [p.x, -p.z, p.y], dir: [d.x, -d.z, d.y], fov: 70, look: 'shaded', time: 12 };
    const make = (soft) => SH.views3dSheet({ viewer: v, views: [{ ...view, soft }], C })[0].picture(160, 110)?.href || null;
    const was = v.soft, off = make(false), on = make(true); return { off, on, same: was === v.soft };`);
  if (sheet.on) fs.writeFileSync(path.join(SHOTS, '6-sheet-on.jpg'), Buffer.from(sheet.on.split(',')[1], 'base64'));
  ok(sheet.on && sheet.off && sheet.on !== sheet.off && sheet.same, 'the sheet picture of the view carries it, and the open view is put back');
  const shoot = async () => (await call('view_screenshot', { maxSize: 600 }));
  const s0 = await shoot(); await setSoft(true); const s1 = await shoot();
  const img = (x) => x?.content?.find((c) => c.type === 'image')?.data;
  if (img(s1)) fs.writeFileSync(path.join(SHOTS, '7-screenshot-on.png'), Buffer.from(img(s1), 'base64'));
  ok(img(s0) && img(s1) && img(s0) !== img(s1), 'the screenshot carries it', s1?.isError ? s1.content?.[0]?.text : '');
  console.log('== Reopen the file');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-soft-set]', { state: 'visible' }); await page.waitForTimeout(800);
  await page.click('[data-saved-views]'); await page.waitForSelector('[data-view-row="0"]');
  const r0 = await go(0), r1 = await go(1);
  ok(r0.box && r0.soft && !r1.box, 'reopened: on again for that view, off for the other', { r0, r1 });
  console.log('== Painted walls keep their pictures');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/bimcraft-test/fixtures/painted-walls.ifc'));
  await page.waitForFunction(() => window.bimcraftLiveTex && window.bimcraftLiveTex.info().meshes > 0, null, { timeout: 60000 });
  const m0 = await page.evaluate(() => window.bimcraftLiveTex.info().meshes);
  await setSoft(true);
  const m1 = await page.evaluate(() => window.bimcraftLiveTex.info().meshes);
  ok(m1 === m0 && m0 > 0 && await ev(`v.draw(); return v.softDrawn;`), 'pictures stay on with Soft shading', { m0, m1 });
  await shot('8-painted');
  console.log('== Sample house: glass, fog, exposure, section');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/bimcraft-test/_mw346-files/Ifc4_SampleHouse.ifc'));
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-soft-set]', { state: 'visible' }); await page.waitForTimeout(1200);
  await setSoft(false); await page.click('[data-display-set="shaded"]'); await page.waitForTimeout(300);
  const mean = () => ev(`v.draw(true); const o = document.createElement('canvas'); o.width = 200; o.height = 140; const g = o.getContext('2d'); g.drawImage(v.renderer.domElement, 0, 0, 200, 140); const d = g.getImageData(0, 0, 200, 140).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return +(s / (d.length / 4) / 3).toFixed(2);`);
  const off = await mean(); await shot('9-house-off'); await setSoft(true); const on = await mean(); await shot('9-house-on');
  ok(on < off && off - on < 25, 'sample house: a little darker on the whole', { off, on });
  await ev(`v.setViewLook({ stops: 1, wb: [1, 1, 1] }); v.draw(true);`); const up = await mean(); await ev(`v.setViewLook(null); v.draw(true);`);
  ok(up > on, 'with a view exposure of one stop up it is brighter, still drawn through', { on, up });
  await ev(`v.setFog('thick'); v.draw(true);`); await shot('10-house-fog'); const fog = await ev(`return { drawn: v.softDrawn, fog: !!v.scene.fog };`); await ev(`v.setFog('off');`);
  ok(fog.drawn && fog.fog, 'with fog', fog);
  await ev(`v.setSection({ axis: 'y', offset: (v.box.max.y - v.box.min.y) * 0.4 }); v.draw(true);`); await shot('11-house-section-on');
  await setSoft(false); await shot('11-house-section-off'); await ev(`v.setSection(null); v.draw(true);`);
  console.log('== Light graphics');
  await page.evaluate(() => localStorage.setItem('bimcraft.lightGraphics', '1'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-soft-set]', { state: 'visible' });
  const light = await ev(`v.setSoft(true); v.draw(); const b = document.querySelector('[data-soft-set]'); return { disabled: b.disabled, title: b.closest('label').title, drawn: !!v.softDrawn };`);
  ok(light.disabled && /Light graphics/.test(light.title) && !light.drawn, 'Light graphics greys it with a reason and draws without', light);
  await page.evaluate(() => localStorage.removeItem('bimcraft.lightGraphics'));
  console.log('== Safe graphics');
  await page.goto(BASE + '/lab/bimcraft?space=paper&safe-graphics', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-soft-set]', { state: 'visible' });
  const safe = await ev(`v.setSoft(true); v.draw(); const b = document.querySelector('[data-soft-set]'); return { disabled: b.disabled, title: b.closest('label').title, soft: v.soft, drawn: !!v.softDrawn, line: document.querySelector('[data-safe-line]').textContent.replace(/\\s+/g, ' ') };`);
  ok(safe.disabled && /safe graphics/i.test(safe.title) && !safe.soft && !safe.drawn && /Soft shading is off/.test(safe.line), 'greyed with a reason, nothing drawn', safe);
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | '));
} finally {
  ok(!problems.length, 'no console errors', problems.slice(0, 4));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed (shots in ${SHOTS})`);
  process.exit(fail ? 1 : 0);
}

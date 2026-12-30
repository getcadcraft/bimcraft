#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-view-render.mjs: MW.1621, a saved 3D view keeps its own render settings, on the real /lab page. Sample house: view
 * Day (exposure +1, white balance 4500, contrast, haze), view Dusk (19:00 in June, exposure -1, depth of field, soft shadows 90),
 * view Plain (nothing); open each with the Render window open; render Day and Dusk; save the IFC, clear this browser's settings,
 * reopen; rename, delete; the assistant's render_still of view Day; Ready camera; no console errors.
 *   node tools/bimcraft-test/browser-view-render.mjs --part 1     # set, follow, render, save the file (SwiftShader: minutes)
 *   node tools/bimcraft-test/browser-view-render.mjs --part 2     # reopen that file: assistant, rename, clear, missing file, delete, ready camera
 *   node tools/bimcraft-test/browser-view-render.mjs --part 3     # stills of Day and Dusk, fast mode, small window
 *   node tools/bimcraft-test/browser-view-render.mjs --part 4     # a named file that is not loaded, delete, ready camera
 *   tools/gpu-remote/run.sh --session mw1789 --lab -- tools/bimcraft-test/browser-view-render.mjs --part 5   # MW.1789: 3D view, Walk, live view, sheets, videos
 */
// gpu-with: public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc tools/mcp/test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie } from '../gpu-remote/browser.mjs';
import { studioStandIn } from '../mcp/test/studio-stand-in.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const IFC = path.join(REPO, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc');
const SHOTS = path.join(REPO, 'tmp/shots/bimcraft-view-render');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { const x = d === '' ? '' : ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 500) + ')'; if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + x + ' [' + Math.round((Date.now() - t0) / 1000) + ' s]'); };

const PART = Number(process.argv[process.argv.indexOf('--part') + 1]) || 1, t0 = Date.now();
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: PART === 3 || PART === 5 ? { width: 900, height: 640 } : { width: 1100, height: 720 }, acceptDownloads: true, serviceWorkers: 'block', locale: 'en-US' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) errors.push('console ' + m.text()); });
const S = await studioStandIn(page, { app: 'bimcraft', desktop: false });
await page.addInitScript(() => { try { for (const [k, v] of Object.entries({ 'cc-autofocus': 'off', 'cc-newhere': 'skipped', 'cc-tours': 'off', 'bimcraft.settings': JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit', 'export'] } }) })) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch (e) { /* private mode */ } });
const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const D = '[data-render-dialog]';

const open = async (file) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-file]', { state: 'attached' }); await page.waitForTimeout(2500);
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-toolbar] [data-render-open]', { state: 'attached' });
  await page.waitForTimeout(1500);
};
const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
const viewsOpen = async () => { if (!await page.$('[data-view-name]')) await click('[data-saved-views]'); await page.waitForSelector('[data-view-name]', { state: 'attached' }); };
const save = async (name, keep) => {
  await viewsOpen();
  if (keep !== undefined) await page.setChecked('[data-view-keep-render]', keep);
  await page.fill('[data-view-name]', name); await page.click('[data-view-save]'); await page.waitForTimeout(700);
};
/** Go to a saved view: the panel's own button (clicked from the page, so it also works with the Render window open). */
const go = async (name) => {
  await page.evaluate((n) => [...document.querySelectorAll('[data-view-go]')].find((b) => b.textContent === n).click(), name);
  await page.waitForTimeout(1400);
};
const rOpen = async () => {   // on a loaded server the app can still be writing the last download: press again
  for (let k = 0; k < 4 && !await page.$(D + '[open]'); k++) { await click('[data-toolbar] [data-render-open]'); await page.waitForSelector(D + '[open]', { timeout: 25000 }).catch(() => {}); if (!await page.$(D + '[open]')) console.log('  note: Render did not open yet; status: ' + await page.textContent('[data-status]')); }
  await page.waitForSelector(D + '[open]', { timeout: 5000 }); await page.waitForTimeout(700);
};
const rClose = async () => { await click('[data-render-close]'); await page.waitForSelector(D, { state: 'detached' }); };
/** Set controls of the Render window as a person's input does. */
const set = (values) => page.evaluate((values) => {
  for (const [sel, v] of Object.entries(values)) {
    const e = document.querySelector('[data-render-dialog] ' + sel);
    if (!e) throw new Error('no control ' + sel);
    if (e.type === 'checkbox') e.checked = v; else e.value = String(v);
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
  }
}, values);
const form = () => page.evaluate(() => {
  const q = (s) => document.querySelector('[data-render-dialog] ' + s);
  return { exposure: Number(q('[data-render-exposure]').value), wb: Number(q('[data-render-white-balance]').value), contrast: Number(q('[data-render-post="contrast"]')?.value ?? NaN), turbidity: Number(q('[data-render-turbidity]').value), sky: q('[data-render-sky]').value,
    sunOwn: q('[data-render-sun-own]').checked, sunTime: q('[data-render-sun-time]').value, dof: q('[data-render-dof]').checked, softness: Number(q('[data-render-softness]').value),
    line: q('[data-render-view-line]').textContent, shown: !q('[data-render-view]').hidden, marks: document.querySelectorAll('[data-render-view-mark]').length };
});
const status = () => page.textContent('[data-status]');
const render = async () => {
  await click('[data-render-go]');
  await page.waitForFunction(() => /^(Done|Stopped|Could not|Nothing)/.test(document.querySelector('[data-render-status]')?.textContent || ''), null, { timeout: 270000 });
  return page.evaluate(async () => {
    const img = document.querySelector('[data-render-image]');
    const bmp = await createImageBitmap(await (await fetch(img.src)).blob());
    const g = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return { mean: Math.round(sum / (d.length / 4) * 10) / 10, status: document.querySelector('[data-render-status]').textContent };
  });
};
const DAY = { exposure: 1, wb: 4500, contrast: 0.2, turbidity: 9, softness: 50, dof: false, sunOwn: false };
const DUSK = { exposure: -1, dof: true, softness: 90, sunOwn: true, sunTime: '19:00' };
const same = (f, want) => Object.entries(want).every(([k, v]) => f[k] === v);
const download = async (name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const p = path.join(SHOTS, name); await dl.saveAs(p); return p;
};
const rows = (p) => [...fs.readFileSync(p, 'latin1').matchAll(/IFCPROPERTYSINGLEVALUE\('Render: ([^']*)'/g)].map((m) => m[1]).sort();

// ---- MW.1789 (part 5) ----
const BEFORE = path.join(REPO, 'tmp/mw1789-before');
const V = 'document.querySelector("[data-canvas]").viewer';
/** Mean brightness (0–255) of the 3D view's canvas, and its pixels as a hash. */
const bright = (p) => p.evaluate(() => {
  const v = document.querySelector('[data-canvas]').viewer; v.draw(true);
  const src = v.renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let sum = 0, h = 2166136261;
  for (let i = 0; i < d.length; i += 4) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; h = Math.imul(h ^ (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16)), 16777619) >>> 0; }
  return { mean: Math.round((sum / (d.length / 4)) * 10) / 10, hash: h };
});
const pngMean = (b64, noPaper = false) => page.evaluate(async ([s, noPaper]) => {
  const i = await createImageBitmap(await (await fetch(s)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, i.width, i.height).data; let sum = 0, n = 0;
  for (let k = 0; k < d.length; k += 4) { if (noPaper && d[k] > 250 && d[k + 1] > 250 && d[k + 2] > 250) continue; sum += (d[k] + d[k + 1] + d[k + 2]) / 3; n++; }
  return Math.round((sum / Math.max(1, n)) * 10) / 10;
}, [b64, noPaper]);
function unzip(z) {
  const out = [];
  for (let i = 0; i + 30 < z.length && z.readUInt32LE(i) === 0x04034b50;) {
    const size = z.readUInt32LE(i + 18), from = i + 30 + z.readUInt16LE(i + 26) + z.readUInt16LE(i + 28);
    out.push(z.subarray(from, from + size)); i = from + size;
  }
  return out;
}
/** The open video dialog: render PNG frames → [mean brightness]. */
async function frames(pick) {
  await page.selectOption('[data-video-size]', 'p480'); await page.selectOption('[data-video-fps]', '24');
  await page.selectOption('[data-video-quality]', 'quick'); await page.selectOption('[data-video-format]', 'png');
  await page.click('[data-video-go]');
  await page.waitForFunction(() => !document.querySelector('[data-video-save]').disabled, null, { timeout: 180000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-video-save]')]);
  const all = unzip(fs.readFileSync(await d.path())), out = [];
  for (const i of pick(all.length)) out.push(await pngMean('data:image/png;base64,' + all[i].toString('base64')));
  return { n: all.length, means: out };
}
const lens = () => page.evaluate(() => document.querySelector('[data-canvas]').viewer.camera.fov);
const place = (inside) => page.evaluate((inside) => {
  const v = document.querySelector('[data-canvas]').viewer, c = v.box.getCenter(v.camera.position.clone()), s = v.box.getSize(c.clone()), r = s.length();
  if (inside) { v.camera.position.set(c.x, v.box.min.y + 1.6, c.z); v.controls.target.set(c.x + 2, v.box.min.y + 1.5, c.z + 1); v.camera.fov = 53.13; }   // 24 mm on a 24 mm high sensor
  else { v.camera.position.set(c.x + r, c.y + r * 0.4, c.z + r); v.controls.target.copy(c); v.camera.fov = 45; }
  v.camera.updateProjectionMatrix(); v.controls.update(); v.render();
}, inside);

async function part5() {
  await open(IFC);
  await viewsOpen();
  await page.evaluate(() => localStorage.removeItem('bimcraft.render'));
  await place(true); await save('Plain', false);
  await place(false); await save('Far', false);
  await place(true); await rOpen(); await set({ '[data-render-exposure]': 2 }); await rClose(); await save('A', true);
  await rOpen();
  ok(/also used in the 3D view and Walk/.test(await page.textContent('[data-render-view-where]')) && await page.isVisible('[data-render-view-where]'), 'the Render window says where the view’s settings are used');
  await rClose();
  await place(false); await rOpen(); await set({ '[data-render-exposure]': -1 }); await rClose(); await save('B', true);

  console.log('== the 3D view');
  await go('Plain'); const plain = await bright(page);
  await go('A'); const a = await bright(page), fovA = await lens();
  await go('Far'); const far = await bright(page);
  await go('B'); const b = await bright(page);
  ok(a.mean > plain.mean + 15, 'view A (+2) is brighter than the same camera with no setting', { a: a.mean, plain: plain.mean });
  ok(b.mean < far.mean - 8, 'view B (-1) is darker than the same camera with no setting', { b: b.mean, far: far.mean });
  ok(Math.abs(fovA - 53.13) < 0.05, 'view A brings its 24 mm lens', fovA);
  await shot('5-view-b');
  await go('A'); await shot('5-view-a'); await go('Plain');
  const plain2 = await bright(page);
  ok(plain2.hash === plain.hash, 'back on a view without settings: the same pixels', { plain: plain.mean, plain2: plain2.mean });

  console.log('== Walk');
  await go('A');
  await click('[data-toolbar] [data-toggle="walk"]');
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer, p = v.camera.position; v.walkPick([p.x, v.box.min.y + 0.05, p.z]); });
  await page.waitForFunction(() => !!document.querySelector('[data-canvas]').viewer.walk, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  const w = await bright(page);
  const w0 = await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer, l = v.viewLook; v.viewLook = null; window.__look = l; return true; }) && await bright(page);
  await page.evaluate(() => { document.querySelector('[data-canvas]').viewer.viewLook = window.__look; });
  ok(w.mean > w0.mean + 15, 'walking from A keeps its brightness', { with: w.mean, without: w0.mean });
  ok(Math.abs(await lens() - 53.13) < 0.05, 'walking from A keeps its lens', await lens());
  await shot('5-walk');
  await go('B');
  ok(await page.evaluate(() => !document.querySelector('[data-canvas]').viewer.walk && document.querySelector('[data-canvas]').viewer.viewLook.stops === -1), 'opening another view while walking applies that view’s settings');

  console.log('== the live view');
  await go('Plain');
  await page.evaluate(() => window.bimcraftRt.open());
  await page.waitForFunction(() => window.bimcraftRt.view?.rt && window.bimcraftRt.view.builds >= 1, null, { timeout: 120000 });
  await page.waitForTimeout(4000);
  const live = () => page.evaluate(async () => { const v = window.bimcraftRt.view, p = await v.rt.readPixels(); let s = 0; for (let i = 0; i < p.data.length; i += 4) s += (p.data[i] + p.data[i + 1] + p.data[i + 2]) / 3;
    window.__rt ||= v.rt; return { mean: Math.round((s / (p.data.length / 4)) * 10) / 10, builds: v.builds, same: window.__rt === v.rt, proj5: v.rt.camera.projectionMatrix.elements[5] }; });
  const at = async (name) => { await go(name); await page.waitForTimeout(1500); return live(); };
  const l0 = await live(), la = await at('A'), lf = await at('Far'), lb = await at('B'), la2 = await at('A');
  ok(la.mean > l0.mean + 15 && la2.mean > l0.mean + 15 && lb.mean < lf.mean - 8, 'the live view brightens with A and darkens with B (each against the same camera without settings)', { plain: l0.mean, a: la.mean, far: lf.mean, b: lb.mean, a2: la2.mean });
  ok(la2.builds === l0.builds && la2.same, 'and does not restart or rebuild', { from: l0.builds, to: la2.builds });
  await page.click('.rt-live-bar button[aria-pressed]');
  await page.waitForTimeout(800);
  const walkFov = await page.evaluate(() => window.bimcraftRt.view.walker?.opts.fov);
  ok(Math.abs(walkFov - 53.13) < 0.05, 'the live view’s walker takes the view’s lens', walkFov);
  await go('B'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.bimcraftRt.view.walker?.opts.fov) === 45, 'opening B moves the walker and takes its lens');
  await shot('5-live');
  await page.evaluate(() => window.bimcraftRt.view.close());

  console.log('== sheets');
  await go('Plain');
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !(s.queue || []).length && window.bimcraftViews; }, null, { timeout: 120000 });
  const SH = '[data-sh-dialog]';
  await page.evaluate(() => window.bimcraftViews.api.openSheet(null)); await page.waitForSelector(SH + '[open]');
  await page.fill(SH + ' [data-sh-number]', 'A-930');
  const sheetPictures = [];
  for (const name of ['Plain', 'A', 'B', 'Far']) {
    await page.click(`${SH} [data-sh-add="view3d:${name}"]`); await page.waitForTimeout(1500);
    sheetPictures.push(await page.evaluate((d) => [...document.querySelectorAll(d + ' [data-sh-stage] > svg:first-child image')].map((i) => i.getAttribute('href')), SH));
  }
  const imgs = sheetPictures[sheetPictures.length - 1], sm = [];
  for (const h of imgs) sm.push(await pngMean(h, true));   // the drawn pixels only: the paper stays white
  ok(sm.length === 4 && sm[1] > sm[0] + 10 && sm[2] < sm[3] - 5, 'on one sheet A is brighter and B darker than the same cameras without settings', sm);
  await shot('5-sheet');
  await click(SH + ' button[value="cancel"]'); await page.waitForTimeout(500);
  await click('[data-model-toggle]'); await page.waitForTimeout(800);

  console.log('== presentation');
  await viewsOpen();
  for (const [name, i] of [['Plain', 0], ['A', 1]]) {
    await page.selectOption('[data-pres-source]', 'v:' + name); await page.click('[data-pres-add]'); await page.waitForTimeout(400);
    await page.fill(`[data-shot-secs="${i}"]`, '0.5'); await page.dispatchEvent(`[data-shot-secs="${i}"]`, 'change'); await page.waitForTimeout(400);
  }
  await click('[data-pres-make]'); await page.waitForSelector('[data-video-dialog][open]', { timeout: 30000 });
  const pf = await frames((n) => [0, n - 1]);
  ok(pf.means[1] > pf.means[0] + 15, 'presentation: the shot of A is brighter than the shot of the same camera without settings', pf);
  await click('[data-video-close]');

  console.log('== walkthrough');
  await click('[data-toolbar] [data-toggle="walk"]');
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer, c = v.box.getCenter(v.camera.position.clone()); v.walkPick([c.x, v.box.min.y + 0.05, c.z]); });
  await page.waitForFunction(() => !!document.querySelector('[data-canvas]').viewer.walk, null, { timeout: 15000 });
  await viewsOpen();
  await click('[data-walk-record]'); await page.waitForTimeout(900); await click('[data-walk-record]'); await page.waitForTimeout(900);
  await click('[data-toolbar] [data-toggle="walk"]');
  await go('Plain'); await viewsOpen();
  const video = async (view) => {
    await click('[data-walk-video="0"]'); await page.waitForSelector('[data-video-dialog][open]', { timeout: 30000 });
    if (view !== undefined) await page.selectOption('[data-walk-view]', view);
    const chosen = await page.inputValue('[data-walk-view]');
    const f = await frames(() => [0]);
    await click('[data-video-close]'); await page.waitForTimeout(500);
    return { ...f, chosen };
  };
  const none = await video(''), withA = await video('A'), again = await video();
  ok(withA.means[0] > none.means[0] + 15, 'walkthrough set to use view A is brighter than with none', { none: none.means, a: withA.means });
  ok(again.chosen === 'A', 'the choice is kept with the walkthrough', again.chosen);
  const file = await download('walkview.ifc');
  ok(/IFCPROPERTYSINGLEVALUE\('WalkView: [^']*',\$,IFCTEXT\('A'\)/.test(fs.readFileSync(file, 'latin1')), 'and is in the saved file');

  console.log('== a view without settings draws as before this change (picture comparison)');
  const pictures = async (before) => {
    const c2 = await browser.newContext({ viewport: { width: 1100, height: 720 }, serviceWorkers: 'block', locale: 'en-US' });
    await c2.addCookies(labCookie());
    let served = 0;
    if (before) await c2.route(/\/bimcraft\/dev\/(viewer3d|looks3d-pass)\.js/, (r) => { served++; const f = /viewer3d/.test(r.request().url()) ? 'viewer3d.js' : 'looks3d-pass.js'; return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(BEFORE, f)) }); });
    const p = await c2.newPage();
    await p.addInitScript(() => { try { for (const k of ['cc-autofocus', 'cc-newhere', 'cc-tours']) localStorage.setItem(k, k === 'cc-newhere' ? 'skipped' : 'off'); } catch (e) { /* private */ } });
    await p.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
    await p.waitForSelector('[data-file]', { state: 'attached' }); await p.waitForTimeout(2500);
    await p.setInputFiles('[data-file]', file);   // the file with the settings in it: none is open, so it looks as before
    await p.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
    await p.waitForTimeout(2500);
    const out = [await bright(p)];
    await p.selectOption('[data-look-set]', 'toon'); await p.waitForTimeout(800); out.push(await bright(p));
    await p.selectOption('[data-look-set]', 'shaded'); await p.click('[data-saved-views]'); await p.waitForSelector('[data-view-go]');
    await p.evaluate(() => [...document.querySelectorAll('[data-view-go]')].find((x) => x.textContent === 'Plain').click()); await p.waitForTimeout(1800); out.push(await bright(p));
    await c2.close();
    return { out, served };
  };
  // the "before" copies are made by hand (this row's drawing step taken out of the two files) and are not kept in the repo
  if (!fs.existsSync(path.join(BEFORE, 'viewer3d.js'))) { console.log('  note: no before copies in tmp/mw1789-before: comparison skipped'); return; }
  const old = await pictures(true), now = await pictures(false);
  ok(old.served === 2 && JSON.stringify(old.out) === JSON.stringify(now.out), 'opened file, toon look and view Plain: the same pixels as before', { old: old.out, now: now.out, served: old.served });
}

try {
  if (PART === 1) {
  await open(IFC);
  await viewsOpen();
  ok(await page.isChecked('[data-view-keep-render]') === false, 'Keep render settings is off before the Render window was used');
  await save('Day');
  console.log('== Day: set in the Render window, Save to this view');
  await rOpen();
  let f = await form();
  ok(f.shown && /Day keeps no render settings/.test(f.line) && f.marks === 0, 'the window names the open view, which keeps nothing yet', f.line);
  const browser0 = f;
  await set({ '[data-render-mode]': 'fast', '[data-render-sky]': 'physical' });
  await set({ '[data-render-exposure]': 1, '[data-render-white-balance]': 4500, '[data-render-post="contrast"]': 0.2, '[data-render-turbidity]': 9, '[data-render-quality]': 'draft', '[data-render-size]': 'view' });
  f = await form();
  ok(/changed the settings of the view Day/.test(f.line) && f.marks > 3, 'changed: said so, groups marked', f.line);
  await click('[data-render-view-save]'); await page.waitForTimeout(800);
  f = await form();
  ok(/view Day keeps/.test(f.line), 'Save to this view', f.line);
  await shot('1-day');
  await rClose();
  console.log('== Dusk');
  await viewsOpen();
  ok(await page.isChecked('[data-view-keep-render]') === true, 'Keep render settings is on once the Render window was used');
  await save('Dusk');
  await rOpen();
  await set({ '[data-render-sun-own]': true });
  await set({ 'select[aria-label="Month"]': 6, '[data-render-sun-time]': '19:00', '[data-render-exposure]': -1, '[data-render-dof]': true, '[data-render-softness]': 90, '[data-render-white-balance]': 6500 });
  await click('[data-render-view-save]'); await page.waitForTimeout(800);
  await rClose();
  console.log('== Plain (keeps nothing)');
  await save('Plain', false);
  await rOpen();
  f = await form();
  ok(/Plain keeps no render settings/.test(f.line) && f.exposure === browser0.exposure && f.wb === 6500 && !f.dof && !f.sunOwn && f.marks === 0, 'Plain shows this browser’s settings', f);
  console.log('== open each with the Render window open');
  await go('Day'); f = await form(); ok(same(f, DAY) && f.sky === 'physical', 'Day’s values follow', f);
  await go('Dusk'); f = await form(); ok(same(f, DUSK) && f.wb === 6500, 'Dusk’s values follow', f);
  await go('Plain'); f = await form(); ok(f.exposure === browser0.exposure && f.wb === 6500 && !f.dof && !f.sunOwn && f.softness === browser0.softness, 'Plain: the browser’s again', f);
  await set({ '[data-render-exposure]': 0.5 }); await go('Day'); await go('Plain'); f = await form();
  ok(f.exposure === browser0.exposure, 'a change left unsaved did not reach the browser settings', f.exposure);
  console.log('== save the file, clear the browser settings, reopen');
  const file = await download('views.ifc');
  ok(JSON.stringify(rows(file)) === JSON.stringify(['Day', 'Dusk']), 'the file has a Render row for Day and Dusk only', rows(file));
  } else if (PART === 5) {
    // MW.1789: the exposure, white balance and lens of a saved view in the 3D view, Walk, the live view, on sheets and in videos
    await part5();
  } else if (PART === 3) {
  await open(path.join(SHOTS, 'views.ifc'));
  await viewsOpen();
  await go('Day'); await rOpen(); await set({ '[data-render-mode]': 'fast', '[data-render-quality]': 'draft', '[data-render-size]': 'view' });
  console.log('== render Day and Dusk (fast)');
  const day = await render(); await shot('2-render-day');
  await go('Dusk'); const dusk = await render(); await shot('3-render-dusk');
  ok(day.mean > dusk.mean + 20, 'the pictures differ as set: Day is brighter than Dusk', { day: day.mean, dusk: dusk.mean, status: dusk.status });
  } else if (PART === 2) {
  let f;
  const file = path.join(SHOTS, 'views.ifc');
  await open(IFC);
  await page.evaluate(() => localStorage.removeItem('bimcraft.render'));
  await open(file);
  await viewsOpen();
  await go('Day'); await rOpen(); f = await form(); ok(same(f, DAY), 'reopened: Day still has its values', f); await rClose();
  await go('Dusk'); await rOpen(); f = await form(); ok(same(f, DUSK), 'reopened: Dusk still has its values', f); await rClose();
  console.log('== the assistant: render_still of view Day');
  await go('Plain');
  const list = (await S.call('walks_list', {})).structuredContent;
  ok(JSON.stringify(list?.viewsWithRenderSettings) === JSON.stringify(['Day', 'Dusk']), 'walks_list says which views keep render settings', list);
  const r = await S.call('render_still', { scene: 'Day', mode: 'fast', quality: 'draft', width: 160, height: 120 });
  ok(!r.isError && r.structuredContent?.exposure === 1 && r.structuredContent?.scene === 'Day', 'render_still of view Day has Day’s exposure', r.structuredContent || r.content?.[0]?.text);
  console.log('== rename, delete');
  await viewsOpen();
  const at = async (name) => page.evaluate((n) => [...document.querySelectorAll('[data-view-go]')].findIndex((b) => b.textContent === n), name);
  let i = await at('Dusk');
  await page.locator(`[data-view-row="${i}"] .bi-pencil`).click();
  await page.fill(`[data-view-row="${i}"] input`, 'Evening'); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
  ok(JSON.stringify(rows(await download('renamed.ifc'))) === JSON.stringify(['Day', 'Evening']), 'renamed: kept under the new name');
  await viewsOpen(); await go('Evening'); await rOpen(); f = await form(); ok(same(f, DUSK) && /Evening/.test(f.line), 'the renamed view has Dusk’s values', f.line);
  console.log('== Clear from this view; a named file that is not loaded');
  await click('[data-render-view-clear]'); await page.waitForTimeout(800); f = await form();
  ok(/Evening keeps no render settings/.test(f.line) && !f.dof && f.marks === 0, 'Clear from this view: back to the browser’s', f);
  await rClose();
  ok(JSON.stringify(rows(await download('cleared.ifc'))) === JSON.stringify(['Day']), 'its row is gone from the file');
  } else {   // part 4: one file load
  let f, i;
  const at = async (name) => page.evaluate((n) => [...document.querySelectorAll('[data-view-go]')].findIndex((b) => b.textContent === n), name);
  const file = path.join(SHOTS, 'views.ifc');
  const named = fs.readFileSync(file, 'latin1').replace(/(Render: Day'[^\n]*?)"horizonName":""/, '$1"horizonName":"skyline.png"');
  const namedFile = path.join(SHOTS, 'named.ifc'); fs.writeFileSync(namedFile, named, 'latin1');
  await open(namedFile); await viewsOpen(); await go('Day'); await rOpen();
  const miss = await page.textContent('[data-render-view-missing]');
  ok(/skyline\.png/.test(miss) && await page.isVisible('[data-render-view-pick="horizon"]'), 'a named horizon file that is not loaded is named, with a button to choose it', miss);
  await shot('4-missing');
  await rClose();
  await viewsOpen();
  i = await at('Day');
  await page.click(`[data-view-delete="${i}"]`); await page.waitForTimeout(700);
  const left = rows(await download('deleted.ifc'));
  ok(JSON.stringify(left) === JSON.stringify(['Dusk']), 'deleted: Day’s row is gone, Dusk’s stays', left);
  console.log('== a ready camera saves two-point as set');
  await rOpen();
  await click('[data-render-ready]'); await page.waitForTimeout(1500);
  const ready = await download('ready.ifc');
  const made = rows(ready).filter((n) => n !== 'Dusk' && n !== 'Evening');
  ok(made.length === 1, 'the ready camera’s view keeps the render settings', rows(ready));
  await rClose();
  }
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e.message)); try { await shot('zz-failure'); console.log('  status: ' + await status()); } catch { /* gone */ } }
ok(errors.length === 0, 'no console errors', errors.slice(0, 4).join(' | '));
console.log(`\n${pass} ok, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);

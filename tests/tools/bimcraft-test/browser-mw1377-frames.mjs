#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1377-frames.mjs <folder> [--shots <dir>]: MW.1377 in the real page, /lab. <folder> holds what the command line wrote
 * (cam.ifc with a saved view "Cam", cam/frame-0001.png 640x360 of that view, turn/ frames and f.gif, f.png, f.avi of 8 frames 160x90).
 *  - BimCraft's own shaded view of cam.ifc from the saved view: the silhouettes agree within 2 percent.
 *  - the browser decodes a JPEG frame of the AVI (compared with its PNG), and plays the GIF and the animated PNG.
 *   tools/gpu-remote/run.sh --session mw1377 --lab --with <folder> -- tools/bimcraft-test/browser-mw1377-frames.mjs <folder> --shots tmp
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const DIR = process.argv[2];
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d !== '' ? ' ' + JSON.stringify(d) : '')); };
const b64 = (f) => fs.readFileSync(path.join(DIR, f)).toString('base64');
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
try {
  await page.goto(BASE + '/lab/bimcraft?workspace=standard', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', path.join(DIR, 'cam.ifc'));
  await page.waitForFunction(() => document.querySelector('[data-canvas]')?.viewer && !document.querySelector('[data-canvas]').viewer.box.isEmpty(), null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  if (!(await page.isVisible('[data-view-row]'))) await page.click('[data-saved-views]');
  await page.click('[data-view-row="0"] .bc-views-go');
  await page.waitForTimeout(2500);
  const app = await page.evaluate(async (pngB64) => {
    const v = document.querySelector('[data-canvas]').viewer, R = v.renderer;
    const W = 640, H = 360;
    R.setPixelRatio(1); R.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
    const grab = () => { R.render(v.scene, v.camera); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(R.domElement, 0, 0, W, H); return { d: g.getImageData(0, 0, W, H).data, url: c.toDataURL() }; };
    const shown = grab();
    const meshes = [];
    v.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry?.attributes?.position?.count > 4 && !/sky|ground|grid|gizmo/i.test(o.name)) meshes.push(o); });
    meshes.forEach((o) => { o.visible = false; });
    const lines = [];
    v.scene.traverse((o) => { if ((o.isLine || o.isLineSegments) && o.visible) lines.push(o); });
    const hidden = grab();
    meshes.forEach((o) => { o.visible = true; });
    const img = await createImageBitmap(new Blob([Uint8Array.from(atob(pngB64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const mine = g.getImageData(0, 0, W, H).data;
    let a = 0, b = 0, both = 0;
    for (let i = 0; i < W * H * 4; i += 4) {
      const inApp = Math.abs(shown.d[i] - hidden.d[i]) + Math.abs(shown.d[i + 1] - hidden.d[i + 1]) + Math.abs(shown.d[i + 2] - hidden.d[i + 2]) > 6;
      const inMine = mine[i] + mine[i + 1] + mine[i + 2] < 759;
      if (inApp) a++; if (inMine) b++; if (inApp && inMine) both++;
    }
    return { app: a, cli: b, both, differ: (a + b - 2 * both) / Math.max(1, a + b - both), fov: v.camera.fov, meshes: meshes.length, shot: shown.url };
  }, b64('cam/frame-0001.png'));
  if (SHOTS) { fs.writeFileSync(path.join(SHOTS, 'app.png'), Buffer.from(app.shot.split(',')[1], 'base64')); fs.copyFileSync(path.join(DIR, 'cam/frame-0001.png'), path.join(SHOTS, 'cli.png')); }
  delete app.shot;
  ok(app.app > 3000 && app.differ < 0.02, 'silhouette of the command line frame and BimCraft\'s view of the same camera agree within 2 percent', app);

  const film = await page.evaluate(async ({ avi, png, gif, apng }) => {
    const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const pixels = (bmp) => { const c = document.createElement('canvas'); c.width = bmp.displayWidth || bmp.width; c.height = bmp.displayHeight || bmp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const mean = (x, y) => { let s = 0, n = 0; for (let i = 0; i < x.length; i += 4) for (let k = 0; k < 3; k++) { s += Math.abs(x[i + k] - y[i + k]); n++; } return s / n; };
    const a = bytes(avi), dv = new DataView(a.buffer);
    let at = 0; while (at < a.length && String.fromCharCode(a[at], a[at + 1], a[at + 2], a[at + 3]) !== 'movi') at++;
    at += 4;
    const jpgs = [];
    while (String.fromCharCode(a[at], a[at + 1], a[at + 2], a[at + 3]) === '00dc') { const n = dv.getUint32(at + 4, true); jpgs.push(a.slice(at + 8, at + 8 + n)); at += 8 + n + (n & 1); }
    const diffs = [];
    for (let i = 0; i < jpgs.length; i++) diffs.push(mean(pixels(await createImageBitmap(new Blob([jpgs[i]], { type: 'image/jpeg' }))), pixels(await createImageBitmap(new Blob([bytes(png[i])], { type: 'image/png' })))));
    const moving = async (data, type) => {
      const d = new ImageDecoder({ data: bytes(data), type });
      await d.tracks.ready; await d.completed;
      const track = d.tracks.selectedTrack, f0 = pixels((await d.decode({ frameIndex: 0 })).image), f4 = pixels((await d.decode({ frameIndex: 4 })).image);
      const img = document.createElement('img');
      img.id = 'mw1377-' + type.split('/')[1];
      img.src = 'data:' + type + ';base64,' + data;
      img.style.cssText = 'position:fixed;left:20px;top:' + (type === 'image/gif' ? 20 : 130) + 'px;z-index:99999;background:#fff';
      document.body.append(img);
      await img.decode();
      return { frames: track.frameCount, animated: track.animated, diff: mean(f0, f4), against0: mean(f0, pixels(await createImageBitmap(new Blob([bytes(png[0])], { type: 'image/png' })))) };
    };
    return { jpgs: jpgs.length, diffs, gif: await moving(gif, 'image/gif'), apng: await moving(apng, 'image/png') };
  }, { avi: b64('f.avi'), gif: b64('f.gif'), apng: b64('f.png'), png: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => b64('turn/frame-000' + i + '.png')) });
  ok(film.jpgs === 8 && Math.max(...film.diffs) < 6, 'AVI: 8 JPEG frames the browser decodes, each close to its PNG (mean under 6 of 255)', film.diffs.map((d) => Math.round(d * 100) / 100));
  ok(film.gif.frames === 8 && film.gif.animated && film.gif.diff > 1 && film.gif.against0 < 6, 'GIF: 8 frames, animated, shown', film.gif);
  ok(film.apng.frames === 8 && film.apng.animated && film.apng.diff > 1 && film.apng.against0 === 0, 'animated PNG: 8 frames, animated, the same pixels as the frames', film.apng);
  for (const id of ['gif', 'png']) {
    const el = page.locator('#mw1377-' + id), seen = new Set();
    for (let i = 0; i < 6; i++) { seen.add((await el.screenshot({ animations: 'allow' })).toString('base64')); await page.waitForTimeout(230); }
    ok(seen.size > 1, 'the ' + id.toUpperCase() + ' film plays in the page', seen.size);
  }
  ok(!problems.length, 'no page errors', problems);
} catch (e) { ok(false, 'run', String(e.stack || e)); } finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

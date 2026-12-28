#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer tool. */
// gpu-with: fixtures/showcase/bimcraft-house.ifc
/**
 * The step pictures of "A worked example" in help/views-and-walkthroughs.md (MW.1333), from /lab/bimcraft in the PRO-cad1 layout.
 *   tools/gpu-remote/run.sh --session mw1333-doc --lab --timeout 900 -- tools/bimcraft-test/shots-mw1333.mjs
 * Writes PNG pictures under tmp/mw1333-shots/ (turned into WebP for assets/help/img/bimcraft/).
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const OUT = path.resolve('tmp/mw1333-shots');
fs.mkdirSync(OUT, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'en-US' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const wait = (ms) => page.waitForTimeout(ms);

async function ring(sel, n) {
  await page.evaluate(({ sel, n }) => {
    const r = document.querySelector(sel).getBoundingClientRect(), host = document.querySelector('dialog[open]') || document.body;
    const d = document.createElement('div'), b = document.createElement('div');
    d.dataset.hwRing = b.dataset.hwRing = '1';
    d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${r.x - 4}px;top:${r.y - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;box-sizing:border-box`;
    b.textContent = String(n);
    b.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;width:34px;height:34px;border-radius:50%;background:#e8590c;color:#fff;font:700 18px/34px system-ui;text-align:center;left:${r.x - 38}px;top:${r.y - 8}px`;
    host.append(d, b);
  }, { sel, n });
}
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); await page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((e) => e.remove())); };
const press = async (sel) => { await page.$eval(sel, (e) => e.scrollIntoView({ block: 'nearest' })); await page.click(sel); await wait(500); };
const setField = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await page.dispatchEvent(sel, 'change').catch(() => {}); await wait(300); };

try {
  await page.goto(BASE + '/lab/bimcraft?shot=1&workspace=pro-cad1', { waitUntil: 'networkidle' });
  console.log(await machine(page));
  await page.setInputFiles('[data-file]', { name: 'Maple Street house.ifc', mimeType: 'application/x-step', buffer: fs.readFileSync('fixtures/showcase/bimcraft-house.ifc') });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 120000 });
  await wait(2500);
  const views = async () => { if (!(await page.$('[data-views-panel]'))) await page.$eval('[data-toolbar] [data-saved-views]', (b) => b.click()); await page.waitForSelector('[data-presentation]'); };
  await views();
  const look = (x, y, z) => page.evaluate((d) => {
    const v = document.querySelector('[data-canvas]').viewer, c = v.box.getCenter(v.camera.position.clone()), r = v.box.getSize(c.clone()).length() * 0.75, n = Math.hypot(...d);
    v.camera.position.set(c.x + d[0] / n * r, c.y + d[1] / n * r, c.z + d[2] / n * r); v.controls.target.copy(c); v.controls.update(); v.render();
  }, [x, y, z]);
  for (const [name, d] of [['Garden side', [-0.8, 0.35, -1]], ['Street front', [0.7, 0.32, 1]]]) {
    await look(...d); await wait(500);
    await page.fill('[data-view-name]', name); await page.click('[data-view-save]'); await wait(900);
  }
  await ring('[data-view-save]', 1);
  await shot('1');

  await press('[data-pres-add-title]');
  await setField('[data-shot-head="0"]', 'Maple Street house');
  await setField('[data-shot-text="0"]', 'Design stage');
  await page.selectOption('[data-pres-source]', 'v:Street front'); await press('[data-pres-add]');
  await setField('[data-shot-caption="1"]', 'Entrance');
  await page.selectOption('[data-pres-source]', 'v:Garden side'); await press('[data-pres-add-move]');
  await press('[data-pres-add-title]');
  await setField('[data-shot-head="3"]', 'Thank you');
  await page.selectOption('[data-shot-bg="3"]', 'next'); await wait(600);
  console.log(await page.textContent('[data-pres-length]'), await page.$$eval('[data-shot]', (l) => l.map((e) => e.dataset.kind).join()));
  await page.$eval('[data-presentation]', (e) => e.scrollIntoView({ block: 'start' })); await wait(500);
  await ring('[data-shot="1"]', 2);
  await shot('2');

  await page.$eval('[data-pres-make]', (e) => e.scrollIntoView({ block: 'nearest' }));
  await press('[data-pres-make]');
  await page.waitForSelector('[data-video-dialog][open]');
  await page.selectOption('[data-video-size]', 'p720');
  await page.selectOption('[data-video-quality]', 'quick');
  await page.selectOption('[data-video-format]', 'webm');
  await wait(800);
  await shot('dialog-check');
  await page.click('[data-video-go]');
  await page.waitForFunction(() => !document.querySelector('[data-video-save]').disabled, null, { timeout: 600000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-video-save]')]);
  const file = path.join(OUT, 'example.webm'); await dl.saveAs(file);
  // frames of the written video, as the browser's own player shows them
  const frames = await page.evaluate(async (b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = URL.createObjectURL(new Blob([u], { type: 'video/webm' }));
    await new Promise((r) => { v.onloadeddata = r; });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const out = { duration: v.duration, w: c.width, h: c.height };
    for (const [n, t] of [['card', 1.5], ['held', 4.5], ['move', 8], ['closing', 11.5]]) {
      await new Promise((r) => { v.onseeked = r; v.currentTime = t; });
      await new Promise((r) => setTimeout(r, 150));
      c.getContext('2d').drawImage(v, 0, 0); out[n] = c.toDataURL('image/png').split(',')[1];
    }
    return out;
  }, fs.readFileSync(file).toString('base64'));
  console.log('video', frames.duration, frames.w, frames.h);
  for (const n of ['card', 'held', 'move', 'closing']) fs.writeFileSync(path.join(OUT, 'frame-' + n + '.png'), Buffer.from(frames[n], 'base64'));
  fs.rmSync(file);
} catch (e) {
  console.log('FAIL ' + (e.stack || e));
  await page.screenshot({ path: path.join(OUT, 'error.png') }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}

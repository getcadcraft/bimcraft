#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. */
// gpu-with: tools/bimcraft-test/ifc-fixture.mjs
/**
 * MW.1333: the presentation video in the real page /lab/bimcraft. Three saved views and a recorded walk; a title card, a held view
 * with a caption, a move, the walk with narration as subtitles and a closing card; arrows, drag, remove and Undo; the video as
 * WebM and MP4 with a sound file; Save as IFC and open again; a single walk video and the schedule video still come out.
 *   tools/gpu-remote/run.sh --session mw1333 --lab --timeout 900 -- tools/bimcraft-test/browser-mw1333-presentation.mjs
 * The videos and a few frames are left under tmp/mw1333/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import { fixtureIfc } from './ifc-fixture.mjs';

const OUT = path.resolve('tmp/mw1333');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d !== '' ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' — ' + d : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, locale: 'en-US' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of (404|429)/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });   // Save gives a download, as in the browsers without the picker
await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.bc-rcpt { display: none !important; }'; document.head.append(s); }));
const waitStatus = (re, timeout = 90000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const openPanel = async () => { if (!(await page.$('[data-views-panel]'))) await page.click('[data-toolbar] [data-saved-views]'); await page.waitForSelector('[data-presentation]'); };
const shots = () => page.$$eval('[data-shot]', (l) => l.map((e) => e.dataset.kind + ':' + e.querySelector('.bc-pres-name').textContent));
const setField = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await page.dispatchEvent(sel, 'change').catch(() => {}); await page.waitForTimeout(150); };

// a sound longer than the video: 40 s of a 440 Hz tone, stereo, 44.1 kHz
function wav(secs, rate = 44100) {
  const n = secs * rate, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const v = Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 16000); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
const SOUND = { name: 'tone.wav', mimeType: 'audio/wav', buffer: wav(40) };

/** Render what the open dialog is set for and take the file. → {bytes, status, secs} */
async function render(name) {
  const t0 = Date.now();
  await page.click('[data-video-go]');
  await page.waitForFunction(() => !document.querySelector('[data-video-save]').disabled || /could not|cannot|failed/i.test(document.querySelector('[data-video-status]').textContent), null, { timeout: 600000 });
  const status = await page.textContent('[data-video-status]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-video-save]')]);
  const file = path.join(OUT, name);
  await dl.saveAs(file);
  return { bytes: fs.readFileSync(file), status, secs: Math.round((Date.now() - t0) / 1000), suggested: dl.suggestedFilename() };
}

/** The browser's own player and decoder on a file: length, size, pictures at given times, the sound's loudness along it. */
const probe = (bytes, mime, times) => page.evaluate(async ({ b64, mime, times }) => {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u], { type: mime }));
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.src = url;
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('the player cannot read it: ' + v.error?.message)); });
  const out = { duration: v.duration, w: v.videoWidth, h: v.videoHeight, frames: {}, sound: null };
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (const [name, t] of times) {
    await new Promise((res) => { v.onseeked = res; v.currentTime = t; });
    await new Promise((res) => setTimeout(res, 80));
    g.drawImage(v, 0, 0);
    // mean brightness of the whole picture, and the share of dark-band and white pixels in the bottom eighth (a caption)
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0, white = 0, n = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x += 2) {
      const k = (y * c.width + x) * 4, l = (px[k] + px[k + 1] + px[k + 2]) / 3;
      sum += l; n++;
      if (y > c.height * 0.86 && x > c.width * 0.35 && x < c.width * 0.65 && l > 225) white++;
    }
    out.frames[name] = { mean: sum / n, white, png: c.toDataURL('image/png').split(',')[1] };
  }
  await new Promise((res) => { v.onseeked = res; v.currentTime = 0; });
  await v.play(); await new Promise((res) => setTimeout(res, 1200)); v.pause();
  out.played = v.currentTime; out.audioBytes = v.webkitAudioDecodedByteCount || 0;
  try {
    const a = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(u.buffer.slice(0));
    const d = a.getChannelData(0), rms = (from, to) => { const i = Math.max(0, Math.round(from * 48000)), j = Math.min(d.length, Math.round(to * 48000)); let s = 0; for (let k = i; k < j; k++) s += d[k] * d[k]; return Math.sqrt(s / Math.max(1, j - i)); };
    out.sound = { duration: a.duration, start: rms(0.2, 1), middle: rms(a.duration / 2, a.duration / 2 + 0.5), fading: rms(a.duration - 1.2, a.duration - 0.8), end: rms(a.duration - 0.1, a.duration) };
  } catch (e) { out.sound = null; }
  URL.revokeObjectURL(url);
  return out;
}, { b64: bytes.toString('base64'), mime, times });

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  console.log('  ' + await machine(page));
  await page.evaluate(() => { try { localStorage.removeItem('bimcraft.render'); } catch { /* none */ } });
  await page.setInputFiles('[data-file]', { name: 'show.ifc', mimeType: 'application/x-step', buffer: Buffer.from(fixtureIfc({ georef: 'site' })) });
  await waitStatus(/^Opened /);
  await openPanel();

  console.log('== 1. three views, a walk, the shot list');
  for (const [name, a] of [['Front', 0.3], ['Side', 1.6], ['Back', 3.4]]) {
    await page.evaluate((a) => { const v = document.querySelector('[data-canvas]').viewer, c = v.box.getCenter(v.camera.position.clone()), r = Math.max(8, v.box.getSize(c.clone()).length() * 1.1);
      v.camera.position.set(c.x + Math.sin(a) * r, c.y + r * 0.35, c.z + Math.cos(a) * r); v.controls.target.copy(c); v.controls.update(); v.render(); }, a);
    await page.fill('[data-view-name]', name);
    await page.click('[data-view-save]');
    await page.waitForTimeout(500);
  }
  ok(await page.$$eval('[data-view-row]', (l) => l.length) === 3, 'three views saved');
  await page.click('[data-toolbar] [data-toggle="walk"]');
  await page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer, c = v.box.getCenter(v.camera.position.clone()); v.walkPick([c.x, v.box.min.y + 0.05, c.z]); });
  await page.waitForFunction(() => !!document.querySelector('[data-canvas]').viewer.walk, null, { timeout: 15000 });
  await page.click('[data-walk-record]');
  await waitStatus(/^Recording the walk/);
  await page.focus('[data-canvas]').catch(() => {});
  await page.keyboard.down('w'); await page.waitForTimeout(1800); await page.keyboard.up('w');
  await page.click('[data-walk-record]');
  await waitStatus(/^Saved Walk 1/);
  await page.click('[data-toolbar] [data-toggle="walk"]');
  await page.click('[data-walk-narr="0"]');
  await page.fill('[data-narr-script]', '0 Into the hall');
  await page.click('[data-narr-save]');
  await page.waitForTimeout(600);

  await page.click('[data-pres-add-title]'); await page.waitForSelector('[data-shot="0"]');
  await setField('[data-shot-head="0"]', 'Garden house');
  await setField('[data-shot-text="0"]', 'Design stage');
  await page.selectOption('[data-pres-source]', 'v:Front'); await page.click('[data-pres-add]'); await page.waitForSelector('[data-shot="1"]');
  await setField('[data-shot-caption="1"]', 'Entrance');
  await page.selectOption('[data-pres-source]', 'v:Side'); await page.click('[data-pres-add-move]'); await page.waitForSelector('[data-shot="2"]');
  await page.selectOption('[data-pres-source]', 'w:Walk 1'); await page.click('[data-pres-add]'); await page.waitForSelector('[data-shot="3"]');
  await page.click('[data-pres-add-title]'); await page.waitForSelector('[data-shot="4"]');
  await setField('[data-shot-head="4"]', 'Thank you');
  await page.selectOption('[data-shot-bg="4"]', 'next'); await page.waitForTimeout(400);
  await page.click('[data-pres-subtitles]'); await page.waitForTimeout(400);
  const listed = await shots();
  ok(listed.map((s) => s.split(':')[0]).join() === 'title,view,move,walk,title', 'five shots in order', listed.join(' | '));
  ok(await page.$eval('[data-shot-secs="1"]', (i) => i.value) === '3' && await page.$eval('[data-shot-secs="2"]', (i) => i.value) === '4', 'held 3 s, move 4 s');

  await page.click('[data-shot-down="0"]'); await page.waitForTimeout(400);
  ok((await shots())[1].startsWith('title'), 'the arrows move a shot');
  await page.click('[data-shot-up="1"]'); await page.waitForTimeout(400);
  // two neighbors that are both on screen (the panel scrolls)
  await page.$eval('[data-shot="0"]', (e) => e.scrollIntoView({ block: 'start' }));
  await page.dragAndDrop('[data-shot="1"] .bc-pres-grip', '[data-shot="0"] .bc-pres-name'); await page.waitForTimeout(700);
  ok((await shots())[0].startsWith('view'), 'a shot dragged by its grip moves', (await shots()).join(' | '));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(1500);
  ok((await shots())[0].startsWith('title'), 'Undo puts it back, and the panel shows it', (await shots()).join(' | '));
  await page.click('[data-shot-delete="1"]'); await page.waitForTimeout(500);
  ok((await shots()).length === 4, 'a shot removed');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(1500);
  ok((await shots()).length === 5 && (await page.$eval('[data-shot-caption="1"]', (i) => i.value)) === 'Entrance', 'Undo brings it back with its caption');
  await page.screenshot({ path: path.join(OUT, 'panel.png') });
  const lengthText = await page.textContent('[data-pres-length]');
  const total = Number(/length: ([\d.]+) s/.exec(lengthText)[1]);
  const walkSecs = total - 3 - 3 - 4 - 3;
  ok(walkSecs > 1 && walkSecs < 8, 'the length is the cards, the view, the move and the walk', lengthText);

  console.log('== 2 and 3. WebM at Quick with a sound file');
  await page.click('[data-pres-make]');
  await page.waitForSelector('[data-video-dialog][open]');
  await page.selectOption('[data-video-size]', 'p480');
  await page.selectOption('[data-video-fps]', '24');
  await page.selectOption('[data-video-quality]', 'quick');
  await page.selectOption('[data-video-format]', 'png');
  ok(/no sound/i.test(await page.textContent('[data-sound-note]')), 'the ZIP of pictures says it has no sound');
  await page.selectOption('[data-video-format]', 'webm');
  await page.setInputFiles('[data-sound-file]', SOUND);
  await page.waitForFunction(() => /tone\.wav \(40 s\)/.test(document.querySelector('[data-sound-note]').textContent), null, { timeout: 30000 }).catch(() => {});
  ok(/tone\.wav/.test(await page.textContent('[data-sound-note]')), 'the sound file is read', await page.textContent('[data-sound-note]'));
  await page.screenshot({ path: path.join(OUT, 'dialog.png') });
  const est = await page.textContent('[data-video-estimate]');
  const webm = await render('show.webm');
  const frames = Number(/(\d[\d,]*) frames/.exec(est)?.[1].replace(/,/g, '') || 0);
  console.log('  info ' + est + ' | ' + webm.status + ' | ' + webm.secs + ' s');
  ok(webm.suggested === 'show presentation animation.webm', 'the file is named after the model', webm.suggested);
  const T = { card: 1.5, held: 4.5, move: 8, walk: 10 + walkSecs / 2, closing: 10 + walkSecs + 1.5 };
  const p = await probe(webm.bytes, 'video/webm', Object.entries(T));
  for (const [n, f] of Object.entries(p.frames)) fs.writeFileSync(path.join(OUT, 'webm-' + n + '.png'), Buffer.from(f.png, 'base64'));
  const want = (Math.round(total * 24) + 1) / 24;
  ok(Math.abs(p.duration - want) <= 1.5 / 24, 'as long as the shots, within a frame', p.duration.toFixed(3) + ' against ' + want.toFixed(3) + ', ' + frames + ' frames estimated');
  ok(p.w === 854 && p.h === 480, '854 × 480', p.w + '×' + p.h);
  ok(p.frames.card.mean < 45, 'the title card is dark', p.frames.card.mean.toFixed(0));
  ok(p.frames.held.white > 20 && p.frames.walk.white > 20, 'words at the bottom of the held view (caption) and of the walk (narration)', p.frames.held.white + ' / ' + p.frames.walk.white);
  ok(p.played > 0.5 && p.audioBytes > 0, 'the browser\'s player plays it, with sound', p.audioBytes + ' bytes of sound decoded');
  const s = p.sound;
  ok(s && Math.abs(s.duration - p.duration) <= 0.05, 'the sound is as long as the pictures', s && s.duration.toFixed(3));
  ok(s && s.start > 0.15 && s.middle > 0.15 && s.fading < s.middle * 0.75 && s.end < 0.05, 'full, then fading out at the end', s && [s.start, s.middle, s.fading, s.end].map((x) => x.toFixed(3)).join(' '));

  console.log('== 4. MP4');
  await page.selectOption('[data-video-format]', 'mp4'); await page.waitForTimeout(500);
  const note = await page.textContent('[data-sound-note]'), fnote = await page.textContent('[data-video-format-note]'), held = await page.isDisabled('[data-video-go]');
  if (held) ok(/cannot|no H\.264|MP4/i.test(note + fnote), 'MP4 is not possible here and the dialog says why', note + ' | ' + fnote);
  else {
    const mp4 = await render('show.mp4');
    console.log('  info ' + mp4.status + ' | ' + mp4.secs + ' s | ' + note);
    const q = await probe(mp4.bytes, 'video/mp4', [['held', T.held], ['closing', T.closing]]);
    ok(Math.abs(q.duration - want) <= 1.5 / 24, 'MP4: as long as the shots', q.duration.toFixed(3));
    ok(q.played > 0.5 && q.audioBytes > 0, 'MP4: plays with sound', q.audioBytes + ' bytes of sound decoded');
    ok(q.sound && Math.abs(q.sound.duration - q.duration) <= 0.08 && q.sound.middle > 0.15 && q.sound.end < 0.06, 'MP4: the sound is as long as the pictures and fades', q.sound && JSON.stringify(q.sound));
  }
  await page.click('[data-video-close]');
  await page.waitForTimeout(500);

  console.log('== 5. Save as IFC, open again');
  await openPanel();
  const before = await shots();
  // the Save button lives in the File palette's Changes section, which may be folded: pressed through the page
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.$eval('[data-save]', (btn) => btn.click())]);
  const ifc = path.join(OUT, 'show-saved.ifc'); await dl.saveAs(ifc);
  const text = fs.readFileSync(ifc, 'latin1');
  ok(/IFCPROPERTYSINGLEVALUE\('Presentation'/.test(text) && !text.includes('RIFF'), 'the shot list is in the file; the sound file is not');
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', { name: 'show.ifc', mimeType: 'application/x-step', buffer: fs.readFileSync(ifc) });
  await waitStatus(/^Opened /);
  await openPanel();
  ok((await shots()).join() === before.join() && (await page.$eval('[data-shot-caption="1"]', (i) => i.value)) === 'Entrance' && await page.isChecked('[data-pres-subtitles]'), 'opened again: the same shots, captions and switch', (await shots()).join(' | '));
  // a browser that cannot write sound into MP4 (stubbed here: this Chrome can) is told so and offered WebM
  await page.evaluate(() => { const real = AudioEncoder.isConfigSupported.bind(AudioEncoder); window.mwReal = real; AudioEncoder.isConfigSupported = (c) => (c.codec === 'mp4a.40.2' ? Promise.resolve({ supported: false }) : real(c)); });
  await page.click('[data-pres-make]');
  await page.waitForSelector('[data-video-dialog][open]');
  ok(/tone\.wav/.test(await page.textContent('[data-sound-note]')), 'the dialog remembers the sound\'s name and asks for it again', await page.textContent('[data-sound-note]'));
  await page.click('[data-video-close]');
  await page.waitForTimeout(500);
  await page.evaluate(() => { let n = 0; AudioEncoder.isConfigSupported = (c) => (c.codec === 'mp4a.40.2' || (c.codec === 'opus' && ++n > 1) ? Promise.resolve({ supported: false }) : window.mwReal(c)); });   // WebM asks first
  await openPanel();
  await page.click('[data-pres-make]');
  await page.waitForSelector('[data-video-dialog][open]');
  await page.selectOption('[data-video-format]', 'mp4');
  await page.setInputFiles('[data-sound-file]', SOUND);
  await page.waitForFunction(() => /WebM/.test(document.querySelector('[data-sound-note]').textContent), null, { timeout: 30000 }).catch(() => {});
  ok(/cannot write sound into an MP4/.test(await page.textContent('[data-sound-note]')) && await page.isDisabled('[data-video-go]'), 'no MP4 sound: the dialog says so and holds Render', await page.textContent('[data-sound-note]'));
  await page.click('[data-sound-webm]'); await page.waitForTimeout(400);
  ok(await page.$eval('[data-video-format]', (x) => x.value) === 'webm' && !(await page.isDisabled('[data-video-go]')), 'Use WebM switches the file kind');
  await page.screenshot({ path: path.join(OUT, 'dialog-webm.png') });
  await page.evaluate(() => { AudioEncoder.isConfigSupported = window.mwReal; });
  await page.click('[data-video-close]');
  await page.waitForTimeout(500);

  console.log('== 6. a single walk video and the schedule video as before');
  await openPanel();
  await page.click('[data-walk-video="0"]');
  await page.waitForSelector('[data-video-dialog][open]');
  ok(!(await page.$('[data-soundtrack]')) && !!(await page.$('[data-video-queue-fs]')), 'the walk\'s dialog has no soundtrack and still has the render queue');
  await page.selectOption('[data-video-size]', 'p480');
  await page.selectOption('[data-video-fps]', '24');
  await page.selectOption('[data-video-quality]', 'quick');
  await page.selectOption('[data-video-format]', 'webm');
  const w = await render('walk.webm');
  const wp = await probe(w.bytes, 'video/webm', [['walk', 0.5]]);
  ok(/Walk 1/.test(w.suggested) && Math.abs(wp.duration - (Math.round(walkSecs * 24) + 1) / 24) < 0.6 && wp.audioBytes === 0, 'the walk video: its length, no sound', wp.duration.toFixed(2) + ' s');
  await page.click('[data-video-close]');
  await page.click('[data-views-close]').catch(() => {});
  await page.evaluate(() => { const d = document.querySelector('[data-4d-details]'); d.open = true; d.dispatchEvent(new Event('toggle')); });
  await page.waitForSelector('[data-4d-video]', { state: 'attached' });
  await page.$eval('[data-4d-video]', (b) => b.click());
  await page.waitForSelector('[data-video-dialog][open]');
  await page.fill('[data-video-seconds]', '5');
  const [d4] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('[data-video-start]')]);
  await d4.saveAs(path.join(OUT, '4d.bin'));
  ok(fs.statSync(path.join(OUT, '4d.bin')).size > 4000, 'the schedule (build-up) video comes out', d4.suggestedFilename());
  ok(!problems.length, 'no console errors', problems.join(' | '));
} catch (e) {
  fail++;
  console.log('  FAIL ' + (e.stack || e));
  await page.screenshot({ path: path.join(OUT, 'error.png') }).catch(() => {});
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

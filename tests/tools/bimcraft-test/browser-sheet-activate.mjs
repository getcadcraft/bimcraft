#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/shell-test/admin.php
/**
 * browser-sheet-activate.mjs: MW.1529 on the REAL /lab/bimcraft page: work on the model through a view on a sheet, crop a placed
 * view, viewport types. node tools/bimcraft-test/browser-sheet-activate.mjs [--only=a,c]
 *   a Activate the Level 1 plan, draw a wall through it, Deactivate, undo   b the unsaved sheet edit is still there
 *   c Crop to the left half: sheet and PDF; the plan window whole; a second placement not cropped; Activate honours it
 *   d viewport types: No title, Framed, an own type made, used, renamed, refused while in use
 *   e a placed section: Activate, move a window, Deactivate   f a view turned 90: points land where clicked
 *   g save as IFC, reopen: crop and type kept
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '--only=a,c,d,e,f,g').slice(7).split(','), want = (k) => ONLY.includes(k);
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) + ')' : '')); } };
const shots = path.join('tmp', 'mw1529-shots');
fs.mkdirSync(shots, { recursive: true });

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => {
  try { for (const [k, v] of Object.entries({ 'cc-autofocus': 'off', 'bimcraft.model.units': 'mm', 'bimcraft.sheets.paper': 'a3', 'cc-fit': 'never', 'cc-newhere': 'skipped', 'cc-tours': 'off' })) localStorage.setItem(k, v); } catch (e) { /* private mode */ }
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console ' + m.text()); });
const D = '[data-sh-dialog]', APP = BASE + '/assets/apps/bimcraft/dev/';
const wait = (ms) => page.waitForTimeout(ms);
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !(s.queue || []).length; }, null, { timeout: 90000 }).then(() => wait(600));
const shot = (name) => page.screenshot({ path: path.join(shots, name + '.png') });
const commit = async (mod, fn, spec) => { await page.evaluate(async ([u, f, s]) => { const m = await import(u); window.bimcraftRes.api.commit(m[f](s), { label: 'Test', verb: 'Placed' }); }, [APP + mod, fn, spec]); await settled(); };
const openSheet = async (number) => { await page.evaluate((n) => window.bimcraftViews.api.openSheet(window.bimcraftViews.state.sheets.find((x) => x.number === n).id), number); await page.waitForSelector(D + '[open]'); await wait(500); };
const newSheet = async (number) => { await page.evaluate(() => window.bimcraftViews.api.openSheet(null)); await page.waitForSelector(D + '[open]'); await page.fill(D + ' [data-sh-number]', number); };
const save = async () => { await page.click(D + ' [data-sh-save]'); await page.waitForSelector(D, { state: 'detached' }); await settled(); };
const close = async () => { await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' }); };
const add = async (sel) => { await page.click(D + ' ' + sel); await wait(600); };
const scale = async (s) => { await page.fill(D + ' [data-sh-scale-typed]', s); await page.press(D + ' [data-sh-scale-typed]', 'Enter'); await wait(600); };
const pos = async (k, v) => { await page.fill(D + ` [data-sh-pos="${k}"]`, String(v)); await page.press(D + ` [data-sh-pos="${k}"]`, 'Tab'); await wait(500); };
/** Pick the placed view n on the sheet (a focus is not a pick: a press is). */
const pick = async (n) => { const b = await page.locator(D + ` [data-sh-view="${n}"]`).boundingBox(); await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.3); await wait(500); };
const box = (n) => page.evaluate((i) => { const r = document.querySelector(`[data-sh-dialog] [data-sh-view="${i}"]`); return { x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') }; }, n);
const sheetTexts = () => page.$$eval(D + ' [data-sh-stage] > svg:first-child text', (n) => n.map((x) => x.textContent));
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ a: w.a.map(Math.round), b: w.b.map(Math.round), guid: w.guid })));
const sheetNow = (number) => page.evaluate((n) => window.bimcraftViews.state.sheets.find((x) => x.number === n), number);
const activate = async () => { await page.click(D + ' [data-sh-activate]'); await page.waitForFunction(() => window.bimcraftViewport?.active?.frame && document.querySelector('[data-vp-off]'), null, { timeout: 30000 }); await wait(900); };
const deactivate = async () => { await page.click('[data-vp-off]'); await page.waitForSelector(D + '[open]'); await wait(700); };
const tool = (name) => page.evaluate((n) => document.querySelector(`[data-mtool="${n}"]`).click(), name);
/** Where a plan point lies on screen, worked from the PALE SHEET behind the frame (not from the plan's own camera): the live canvas
 *  must agree with the drawing on the sheet. m: the placed view as composed { bb, ratio, box, turn }. */
const onSheet = (p, m) => page.evaluate(([p, m]) => {
  const svg = document.querySelector('[data-vp-back] > svg'), r = svg.getBoundingClientRect(), [, , pw, ph] = svg.getAttribute('viewBox').split(' ').map(Number);
  const c = [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2], d = [(p[0] - (m.bb.x0 + m.bb.x1) / 2) / m.ratio, (p[1] - (m.bb.y0 + m.bb.y1) / 2) / m.ratio];
  const a = (m.turn || 0) * Math.PI / 180, q = [c[0] + d[0] * Math.cos(a) - d[1] * Math.sin(a), c[1] + d[0] * Math.sin(a) + d[1] * Math.cos(a)];
  return { x: r.left + q[0] * r.width / pw, y: r.top + (ph - q[1]) * r.height / ph };
}, [p, m]);
/** The same from the sheet editor's overlay and the sheet's stored placement: box from the overlay rectangle. */
const measure = async (n, ratio, turn, bb) => { const b = await box(n), ph = await page.evaluate(() => +document.querySelector('[data-sh-dialog] .bc-sh-ov').getAttribute('viewBox').split(' ')[3]); return { box: [b.x, ph - b.y - b.h, b.x + b.w, ph - b.y], ratio, turn, bb }; };
const drawThrough = async (m, from, to) => {
  await tool('wall'); await wait(300);
  for (const p of [from, to]) { const q = await onSheet(p, m); await page.mouse.move(q.x, q.y); await wait(150); await page.mouse.click(q.x, q.y); await wait(500); }
  await page.keyboard.press('Escape'); await wait(300);
  await tool('select'); await settled();
};
const pdfClips = async (name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(D + ' [data-sh-pdf]')]);
  const file = path.join(shots, name + '.pdf'); await dl.saveAs(file);
  return [...fs.readFileSync(file).toString('latin1').matchAll(/q ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re W n/g)].map((x) => ({ w: +x[3] * 25.4 / 72, h: +x[4] * 25.4 / 72 }));
};
// the walls' outer box of the test building, with the sheet's own 3% + 300 mm round it
let BB = null;
const planBB = async () => page.evaluate(() => { const xs = [], ys = []; for (const w of window.bimcraftPlan.view.scene.walls) for (const q of w.poly) { xs.push(q[0]); ys.push(q[1]); } const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), p = Math.max(x1 - x0, y1 - y0) * 0.03 + 300; return { x0: x0 - p, x1: x1 + p, y0: y0 - p, y1: y1 + p }; });

try {
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-new]', { state: 'attached', timeout: 90000 }); await wait(3000);
  await page.click('[data-empty] [data-new]').catch(async () => { await page.click('[data-new]'); });
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Activate house'); await page.fill('[data-new-levels]', '1'); await page.click('[data-new-ok]');
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data, null, { timeout: 90000 }); await settled();
  const level = await page.evaluate(() => { const S = window.bimcraftPlan.state; return S.data.levels.find((l) => l.id === S.level).guid; });
  await commit('model-ops.js', 'drawWalls', { storey: level, typeKey: 'concrete-200', extSide: 'right', segs: [[[0, 0], [8000, 0]], [[8000, 0], [8000, 5000]], [[8000, 5000], [0, 5000]], [[0, 5000], [0, 0]]].map(([a, b]) => ({ a, b })), height: 3000 });
  for (const w of await walls()) if (w.a[1] === w.b[1]) await commit('model-ops.js', 'placeOpening', { wall: w.guid, typeKey: 'win-fixed', offset: 3400, width: 1200, height: 1200, sill: 900 });
  await commit('res-sheets.js', 'placeSectionLine', { level, a: [-1000, 2500], b: [9000, 2500] });
  BB = await planBB();

  await newSheet('A-901');
  await add('[data-sh-add^="plan:"]'); await scale('1:100'); await pos('x', 110); await pos('y', 190);
  await add('[data-sh-add^="section:"]'); await scale('1:100'); await pos('x', 300); await pos('y', 190);
  await save();
  if (want('a')) {
  console.log('== a, b: activate the plan, draw a wall through it');
  await openSheet('A-901');
  await pick(1); await pos('y', 120);   // an edit on the sheet that is not saved yet
  await pick(0);
  ok(await page.isVisible(D + ' [data-sh-activate]'), 'a selected placed view has Activate');
  const before = await page.evaluate(() => window.bimcraftPlan.state.data.walls.length);
  const m0 = await measure(0, 100, 0, BB);
  await activate();
  await shot('a-active');
  const act = await page.evaluate(() => window.bimcraftViewport.active);
  const fr = await page.evaluate(() => { const c = document.querySelector('[data-plan-canvas]').getBoundingClientRect(); return { w: c.width, h: c.height, scale: window.bimcraftPlan.view.scale }; });
  ok(act.path === 'plan' && Math.abs(fr.w / fr.h - (m0.box[2] - m0.box[0]) / (m0.box[3] - m0.box[1])) < 0.02, 'the live plan is framed with the placed view\'s shape', { fr, m0 });
  const q = await onSheet([4000, 2500], m0), own = await page.evaluate(() => { const v = window.bimcraftPlan.view, c = v.canvas.getBoundingClientRect(), s = v.toScreen([4000, 2500]); return { x: c.left + s.x, y: c.top + s.y }; });
  ok(Math.hypot(q.x - own.x, q.y - own.y) < 1.5, 'a plan point lies at the same place on the live plan and on the sheet behind', { q, own });
  const s0 = await page.evaluate(() => window.bimcraftPlan.view.scale);
  const c = await page.locator('[data-plan-canvas]').boundingBox();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await page.mouse.wheel(0, -400); await wait(300);
  ok(Math.abs(await page.evaluate(() => window.bimcraftPlan.view.scale) - s0) < 1e-9, 'the wheel does not move the framed plan');
  await drawThrough(m0, [4000, 0], [4000, 5000]);
  const made = await walls();
  ok(made.length === before + 1 && made.some((w) => Math.abs(w.a[0] - 4000) < 60 && Math.abs(w.b[0] - 4000) < 60), 'a wall drawn across the room through the viewport', made.map((w) => [w.a, w.b]));
  await shot('a-wall-drawn');
  await page.keyboard.press('Escape'); await page.waitForSelector(D + '[open]').catch(() => {}); await wait(600);
  ok(!(await page.evaluate(() => window.bimcraftViewport.active)) && await page.isVisible(D + '[open]'), 'Esc with no tool running returns to the sheet');
  if (!(await page.isVisible(D + '[open]'))) await deactivate();
  await pick(1);
  ok(Math.abs(Number(await page.inputValue(D + ' [data-sh-pos="y"]')) - 120) < 0.1, 'the unsaved move of the second view is still there', await page.inputValue(D + ' [data-sh-pos="y"]'));
  await shot('a-back-on-sheet');
  await save();
  ok((await walls()).length === before + 1 && (await sheetNow('A-901')).views[1].y === 120, 'the plan has the wall and the saved sheet the move');
  await openSheet('A-901'); await pick(0); await activate();
  await page.keyboard.press('Control+z'); await settled();
  await page.keyboard.press('Control+z'); await settled();
  const u = await walls();
  ok(u.length === before, 'Undo while active takes the wall away (the plan is the same model)', u.length);
  await deactivate(); await close();

  }
  if (want('c')) {
  console.log('== c: crop on the sheet');
  await openSheet('A-901'); await pick(0);
  const full = await box(0);
  await page.click(D + ' [data-sh-crop]'); await wait(500);
  ok(await page.locator(D + ' [data-sh-crophandle]').count() === 8, 'eight crop handles');
  await shot('c-handles');
  const h = await page.locator(D + ' [data-sh-crophandle="e"]').boundingBox(), ov = await page.locator(D + ' [data-sh-view="0"]').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
  await page.mouse.move(ov.x + ov.width / 2, h.y + h.height / 2, { steps: 8 }); await page.mouse.up(); await wait(800);
  const half = await box(0);
  ok(Math.abs(half.w - full.w / 2) < 2 && Math.abs(half.x - full.x) < 0.3 && Math.abs(half.h - full.h) < 0.1 && Math.abs(half.y - full.y) < 0.3, 'cropped to the left half; the part kept did not move', { full, half });
  await page.click(D + ' [data-sh-crop]'); await wait(400);
  await shot('c-cropped');
  const clips = await pdfClips('c-cropped');
  ok(clips.some((k) => Math.abs(k.w - half.w) < 0.3 && Math.abs(k.h - half.h) < 0.3), 'the PDF clips the view to the same rectangle', { clips, half });
  await add('[data-sh-add^="plan:"]'); await pos('x', 300); await pos('y', 60); await scale('1:100');
  const second = await box(2);
  ok(Math.abs(second.w - full.w) < 0.2, 'a second placement of the same view is not cropped', { second, full });
  await save();
  const planWalls = await page.evaluate(() => window.bimcraftPlan.view.scene.crop || null);
  ok(!planWalls, 'the plan\'s own window is whole (no view crop)', planWalls);
  await openSheet('A-901'); await pick(0);
  const crop = (await sheetNow('A-901')).views[0].crop;
  ok(Array.isArray(crop) && crop.length === 4, 'the crop is kept with the sheet', crop);
  const mc = await measure(0, 100, 0, { x0: crop[0], y0: crop[1], x1: crop[2], y1: crop[3] });
  await activate();
  const cv = await page.locator('[data-plan-canvas]').boundingBox();
  ok(Math.abs(cv.width / cv.height - half.w / half.h) < 0.03, 'Activate honours the crop', { cv, half });
  const qc = await onSheet([2000, 2500], mc), ownc = await page.evaluate(() => { const v = window.bimcraftPlan.view, r = v.canvas.getBoundingClientRect(), s = v.toScreen([2000, 2500]); return { x: r.left + s.x, y: r.top + s.y }; });
  ok(Math.hypot(qc.x - ownc.x, qc.y - ownc.y) < 1.5, 'the cropped frame lines up with the sheet', { qc, ownc });
  await shot('c-active-cropped');
  await page.mouse.dblclick(cv.x + cv.width + 40, cv.y + cv.height + 20); await wait(900);
  ok(!(await page.evaluate(() => window.bimcraftViewport.active)) && await page.isVisible(D + '[open]'), 'a double-click beside the view returns');
  await pick(0); await page.click(D + ' [data-sh-cropreset]'); await wait(700);
  const reset = await box(0);
  ok(Math.abs(reset.w - full.w) < 0.3 && Math.abs(reset.x - full.x) < 0.3, 'Reset crop brings the whole view back where it was', { reset, full });
  await close();

  }
  if (want('d')) {
  console.log('== d: viewport types');
  await openSheet('A-901'); await pick(0);
  const count = async () => (await sheetTexts()).filter((x) => /^1:100$|1 : 100/.test(x)).length;
  const lines = () => page.$$eval(D + ' [data-sh-stage] > svg:first-child polyline', (n) => n.length);
  const n0 = await count(), l0 = await lines(), t0 = (await sheetTexts()).filter((x) => x === 'Level 1 plan').length;
  await page.selectOption(D + ' [data-sh-vptype]', 'no-title'); await wait(600);
  ok(await count() === n0 - 1 && (await sheetTexts()).filter((x) => x === 'Level 1 plan').length === t0 - 1 && await lines() === l0 - 1, 'No title: title, line and scale label gone', { n0, l0, t0, n: await count(), l: await lines() });
  await page.selectOption(D + ' [data-sh-vptype]', 'framed'); await wait(600);
  ok(await count() === n0 && await lines() === l0 + 1, 'Framed: a frame round the view', { l0, l: await lines() });
  await shot('d-framed');
  await page.click(D + ' [data-sh-vptypes]'); await page.waitForSelector('[data-vp-dialog][open]');
  const NEW = '[data-vp-dialog] [data-vp-row=""]';
  await page.fill(NEW + ' [data-vp-name]', 'Framed'); await page.click(NEW + ' [data-vp-save]'); await wait(300);
  ok(/name/i.test(await page.textContent('[data-vp-dialog] [data-vp-said]')), 'a built-in\'s name is refused in words');
  await page.fill(NEW + ' [data-vp-name]', 'Title, no scale'); await page.uncheck(NEW + ' [data-vp-scale]'); await page.click(NEW + ' [data-vp-save]'); await wait(700);
  await shot('d-types-dialog');
  await page.click('[data-vp-dialog] button[value="cancel"]'); await wait(400);
  await page.selectOption(D + ' [data-sh-vptype]', 'Title, no scale'); await wait(600);
  ok(await count() === n0 - 1 && (await sheetTexts()).filter((x) => x === 'Level 1 plan').length === t0, 'an own type: title without the scale');
  await page.click(D + ' [data-sh-vptypes]'); await page.waitForSelector('[data-vp-dialog][open]');
  const MINE = '[data-vp-dialog] [data-vp-row="Title, no scale"]';
  await page.click(MINE + ' [data-vp-delete]'); await wait(300);
  ok(/used/i.test(await page.textContent('[data-vp-dialog] [data-vp-said]')), 'a type in use is not deleted, said in words');
  await page.fill(MINE + ' [data-vp-name]', 'Plain title'); await page.click(MINE + ' [data-vp-save]'); await wait(700);
  await page.click('[data-vp-dialog] button[value="cancel"]'); await wait(400);
  ok(await page.inputValue(D + ' [data-sh-vptype]') === 'Plain title', 'renamed: the view follows the new name');
  await save();
  ok((await sheetNow('A-901')).views[0].type === 'Plain title', 'the type is kept with the placed view');

  }
  if (want('e')) {
  console.log('== e: a placed section');
  await openSheet('A-901'); await pick(1);
  const sect = await sheetTexts();
  const openings = () => page.evaluate(() => window.bimcraftPlan.state.data.openings.map((o) => ({ guid: o.guid, offset: Math.round(o.offset) })));
  const o0 = await openings(), svg0 = await page.innerHTML(D + ' [data-sh-stage] > svg:first-child');
  await activate();
  await page.waitForSelector('[data-ev-dialog].is-framed [data-ev-opening]', { timeout: 15000 });
  await shot('e-active-section');
  const win = await page.locator('[data-ev-dialog] [data-ev-opening]').first().boundingBox();
  await page.mouse.move(win.x + win.width / 2, win.y + win.height / 2); await page.mouse.down();
  await page.mouse.move(win.x + win.width / 2 + win.width, win.y + win.height / 2, { steps: 6 }); await page.mouse.up(); await settled();
  const o1 = await openings();
  const movedBy = o1.map((o) => Math.abs(o.offset - (o0.find((x) => x.guid === o.guid)?.offset ?? o.offset))).filter((d) => d > 0);
  ok(movedBy.length === 1 && Math.abs(movedBy[0] - 1200) < 80, 'the window moved by its own width through the section viewport', { movedBy, o0, o1, sect: sect.length });
  await shot('e-window-moved');
  await page.keyboard.press('Escape'); await wait(300);
  if (await page.evaluate(() => window.bimcraftViewport.active)) { await page.keyboard.press('Escape'); await wait(600); }
  ok(!(await page.evaluate(() => window.bimcraftViewport.active)) && await page.isVisible(D + '[open]'), 'Esc leaves the section and returns to the sheet');
  if (!(await page.isVisible(D + '[open]'))) await deactivate();
  ok((await page.innerHTML(D + ' [data-sh-stage] > svg:first-child')).replace(/cc-crop-\d+/g, '') !== svg0.replace(/cc-crop-\d+/g, ''), 'the sheet draws the section again with the change');
  ok(!(await page.isVisible('[data-ev-dialog]')), 'the section view is closed again');
  await close();

  }
  if (want('f')) {
  console.log('== f: a view turned 90');
  await settled();
  await newSheet('A-902'); await add('[data-sh-add^="plan:"]'); await scale('1:100'); await pos('x', 180); await pos('y', 160);
  await page.click(D + ' [data-sh-turn-step="90"]'); await wait(700);
  await save();
  await openSheet('A-902'); await pick(0);
  const mf = await measure(0, 100, 90, await planBB());
  const w0 = (await walls()).map((w) => w.guid);
  await activate();
  await shot('f-turned-active');
  await drawThrough(mf, [2000, 0], [2000, 5000]);
  const nw = (await walls()).filter((w) => !w0.includes(w.guid));
  ok(nw.length === 1 && Math.abs(nw[0].a[0] - 2000) < 60 && Math.abs(nw[0].b[0] - 2000) < 60 && Math.abs(Math.abs(nw[0].b[1] - nw[0].a[1]) - 5000) < 250, 'on the turned frame the wall lands where clicked', nw.map((w) => [w.a, w.b]));
  await shot('f-turned-wall');
  await deactivate(); await close();

  }
  if (want('g')) {
  console.log('== g: save and reopen');
  await settled();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-save]')]);
  const file = path.join(shots, 'activate.ifc'); await dl.saveAs(file);
  const kept = await page.evaluate(() => window.bimcraftViews.state.sheets.map((s) => ({ n: s.number, v: s.views.map((v) => [v.kind, v.type || '', v.crop || null, v.turn || 0]) })));
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-new]', { state: 'attached', timeout: 90000 }); await wait(3000);
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => /2 walls|wall|Level/i.test(document.body.textContent) && window.bimcraftViews, null, { timeout: 90000 }); await wait(6000);
  if (!(await page.evaluate(() => window.bimcraftPlan?.state?.on))) await page.evaluate(() => document.querySelector('[data-model-toggle]').click());   // the sheets are read once Draw is on
  await page.waitForFunction(() => window.bimcraftViews?.state?.sheets?.length, null, { timeout: 90000 }); await wait(1000);
  const got = await page.evaluate(() => window.bimcraftViews.state.sheets.map((s) => ({ n: s.number, v: s.views.map((v) => [v.kind, v.type || '', v.crop || null, v.turn || 0]) })));
  ok(JSON.stringify(got) === JSON.stringify(kept) && (!want('d') || got.find((s) => s.n === 'A-901').v[0][1] === 'Plain title'), 'reopened: types and turns kept', { got, kept });

  }
  ok(!errors.filter((e) => !/favicon|404|429/.test(e)).length, 'no page errors', errors.slice(0, 4));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | '));
  try { await shot('fail'); } catch (e2) { /* the page is gone */ }
  console.log('  errors: ' + errors.slice(0, 6).join(' || '));
} finally {
  console.log(`\nsheet activate in the browser: ${pass} passed, ${fail} failed`);
  await browser.close();
}
process.exit(fail ? 1 : 0);

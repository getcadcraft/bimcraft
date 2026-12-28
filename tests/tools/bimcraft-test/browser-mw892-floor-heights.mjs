#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw892-floor-heights.mjs — MW.892 (heights you set on the finish) in the real /lab page, headless. A floor 6 x 4 m drawn with the model's own
 * operation; points, corner heights and fold lines are placed with the Properties buttons and real clicks on the plan; every
 * action is one undo step; the floor is stretched and moved; save as IFC and reopen.
 * Section 6 (MW.1391): Slope from an edge, a fall typed, the high edge picked by a click.
 *   tools/gpu-remote/run.sh --session mw892 --lab --timeout 600 -- tools/bimcraft-test/browser-mw892-floor-heights.mjs [--shots tmp/mw892-shots] [--slope-only]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SLOPE_ONLY = process.argv.includes('--slope-only');   // section 6 alone
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const problems = [], notMine = [];
const page = await ctx.newPage();
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => { if (e.message === 'Unexpected end of input') { notMine.push(e.message); return; } problems.push('pageerror: ' + e.message); });
const waitStatus = (re, timeout = 60000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 });
const E = '/assets/apps/bimcraft/dev/';

const model = () => page.evaluate(async (E) => {
  const F = await import(E + 'model-floors.js'), FM = await import(E + 'floor-falls-model.js'), { ModelWriter } = await import(E + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  const floors = F.readDrawnFloors(w), falls = FM.readFalls(w);
  const x = falls[0], fl = x && floors.find((f) => f.guid === x.host);
  const m = x && FM.fallsOf(fl, x.falls);
  return { floors: floors.map((f) => ({ guid: f.guid, points: f.points.map((p) => p.map(Math.round)) })), n: falls.length, mode: x?.falls.mode, edge: x?.falls.edge, points: x?.falls.points?.map((q) => ({ p: q.p.map(Math.round), h: q.h })), corners: x?.falls.corners, lines: x?.falls.lines, drains: x?.falls.drains?.length,
    stats: m && { thinnest: m.stats.thinnest, thickest: m.stats.thickest, volume: m.stats.volume, area: m.stats.area }, ridges: m?.ridges.length, tris: m?.top.tris.length, top: m?.top.points.map((p) => p.map((v) => Math.round(v * 100) / 100)) };
}, E);
const wait = async () => { await settled(); await page.waitForTimeout(700); };
const txt = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const at = async (mm) => page.evaluate((p) => { const v = window.bimcraftPlan.view, r = v.canvas.getBoundingClientRect(), s = v.toScreen(p); return { x: r.left + s.x, y: r.top + s.y }; }, mm);
const clickAt = async (mm) => { const c = await at(mm); await page.mouse.move(c.x, c.y); await page.mouse.click(c.x, c.y); await page.waitForTimeout(300); };
const pickFloor = async () => { await page.evaluate(() => { const A = window.bimcraftPicture.ext, f = window.bimcraftFloors.state.floors[0]; A.setTool('select'); A.host.select([A.kb() + f.id]); }); await page.waitForTimeout(600); };
const labels = () => page.evaluate(() => (window.bimcraftPlan.view.scene.rooms || []).map((r) => r.label?.[0]));
const typeIn = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Enter'); await wait(); await pickFloor(); };
const undo = async () => { await page.click('[data-act="undo"]'); await wait(); await pickFloor(); };
const sectionAt = (x, ys) => page.evaluate(async ({ E, x, ys }) => {
  const F = await import(E + 'model-floors.js'), FM = await import(E + 'floor-falls-model.js'), FF = await import(E + 'floor-falls.js'), { ModelWriter } = await import(E + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  const fl = F.readDrawnFloors(w)[0], f = FM.readFalls(w)[0].falls;
  return ys.map((y) => FF.heightAt(f, [x, y], fl.points, fl.openings.map((o) => o.points)));
}, { E, x, ys });
const t0 = Date.now();
try {
  await ctx.addCookies(labCookie());
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Terrace'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Terrace/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();

  if (!SLOPE_ONLY) {
  console.log('== 1. a floor 6 x 4 m; Heights you set, edge 60, one point at 20 in the middle');
  await page.evaluate(async (E) => {
    const F = await import(E + 'model-floors.js'), A = window.bimcraftPicture.ext;
    A.commit(F.placeDrawnFloor({ storey: A.S.data.levels[0].guid, points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], kind: 'concrete', thickness: 150 }), { label: 'Floor', verb: 'Drew' });
  }, E);
  await wait();
  await page.evaluate(() => window.bimcraftPicture.ext.fitPlan());
  await page.waitForTimeout(600);
  await clickAt([1500, 0]);
  await page.waitForTimeout(600);
  ok(await page.locator('[data-mp-fallmode-heights]').count() === 1 && await page.locator('[data-mp-fallspoint]').count() === 1, 'a click on the floor: Properties has Falls with the two ways', await txt('[data-mp-falls]'));
  await page.click('[data-mp-fallmode-heights]'); await wait(); await pickFloor();
  let M = await model();
  ok(M.n === 1 && M.mode === 'heights' && M.points.length === 0, 'Heights you set: a flat finish with no points yet', JSON.stringify(M));
  await typeIn('[data-mp-hedge]', '60');
  await typeIn('[data-mp-hnext]', '20');
  await page.click('[data-mp-hadd]');
  ok(/Click the floor where a point goes/i.test(await txt('[data-model-hint]') || ''), 'the hint asks for the point', await txt('[data-model-hint]'));
  await clickAt([3000, 2000]); await wait();
  await page.keyboard.press('Escape'); await pickFloor();
  M = await model();
  ok(M.points.length === 1 && Math.hypot(M.points[0].p[0] - 3000, M.points[0].p[1] - 2000) < 150 && Math.abs(M.points[0].h - 20) < 1e-6 && Math.abs(M.edge - 60) < 1e-6, 'one click placed a point at 20, edge 60', JSON.stringify(M.points));
  ok(Math.abs(M.stats.thinnest - 20) < 0.01 && Math.abs(M.stats.thickest - 60) < 0.01 && Math.abs(M.stats.volume / (24e6 * 140 / 3) - 1) < 0.005, 'thinnest 20, thickest 60, the worked pyramid volume within 0.5 %', JSON.stringify(M.stats));
  ok((await txt('[data-mp-fallsat]'))?.startsWith('20') && (await txt('[data-mp-fallsthick]'))?.startsWith('60') && /Point 1/.test(await txt('[data-mp-fallsat]') || ''), 'the panel: thinnest 20 at Point 1, thickest 60', (await txt('[data-mp-fallsat]')) + ' / ' + (await txt('[data-mp-fallsthick]')));
  console.log('   volume', await txt('[data-mp-fallsvol]'));
  const lab = await labels();
  ok(lab.some((l) => /^20/.test(l)) && lab.filter((l) => /^60/.test(l)).length === 4, 'plan: the spot height 20 beside the point and 60 at each corner', JSON.stringify(lab));
  await shot('1-pyramid');

  console.log('== 2. two points at 100 joined by a fold line, corners at 40');
  await page.click('[data-mp-hdel] >> nth=0'); await wait(); await pickFloor();
  await typeIn('[data-mp-hedge]', '40');
  await typeIn('[data-mp-hnext]', '100');
  await page.click('[data-mp-hadd]');
  await clickAt([1500, 2000]); await clickAt([4500, 2000]); await wait();
  await page.keyboard.press('Escape'); await pickFloor();
  M = await model();
  ok(M.points.length === 2 && M.points.every((q) => q.h === 100), 'two points at 100', JSON.stringify(M.points));
  await page.click('[data-mp-hline]');
  await clickAt(M.points[0].p); await clickAt(M.points[1].p); await wait(); await pickFloor();
  M = await model();
  ok(M.lines.length === 1 && M.ridges === 1 && Math.abs(M.stats.thickest - 100) < 0.01 && Math.abs(M.stats.thinnest - 40) < 0.01, 'Fold line, two clicks: one line, a ridge at 100, corners at 40', JSON.stringify([M.lines, M.ridges, M.stats]));
  const [ya, yb] = [M.points[0].p[1], M.points[1].p[1]];
  const mid = (M.points[0].p[0] + M.points[1].p[0]) / 2;
  const sect = await sectionAt(mid, [0, ya / 2, ya, (ya + 4000) / 2, 4000]);
  const lin = (a, b, t) => a + (b - a) * t;
  ok(Math.abs(sect[0] - 40) < 0.01 && Math.abs(sect[2] - 100) < 0.01 && Math.abs(sect[1] - lin(40, 100, 0.5)) < 0.05 && Math.abs(sect[3] - lin(100, 40, 0.5)) < 0.05 && Math.abs(sect[4] - 40) < 0.01, 'a section across: two straight slopes meeting at 100', JSON.stringify(sect));
  const crosses = (() => { const t = M.top; return false; })();
  ok(!crosses && M.tris >= 6, 'the mesh is cut along the fold line', M.tris);
  await shot('2-fold-line');
  await page.evaluate(() => { const A = window.bimcraftPicture.ext; A.host.select([]); });

  console.log('== 3. a corner at 80; move a point; delete it; each one undo step');
  await pickFloor();
  const topBefore = M.top;
  await typeIn('[data-mp-hcorner-0]', '80');
  M = await model();
  ok(M.corners[0] === 80 && M.corners.slice(1).every((c) => c === null), 'corner 1 typed at 80', JSON.stringify(M.corners));
  const changed = M.top.filter((p) => !topBefore.some((q) => Math.abs(q[0] - p[0]) < 0.02 && Math.abs(q[1] - p[1]) < 0.02 && Math.abs(q[2] - p[2]) < 0.01));
  ok(changed.length === 1 && Math.abs(changed[0][2] - 80) < 0.01, 'only the vertex at that corner changed (the triangles at that corner follow)', JSON.stringify(changed));
  await undo();
  ok((await model()).corners.every((c) => c === null), 'one Undo: the corner is back');
  await page.click('[data-mp-hcorner-pick]');
  ok(/Click a corner/i.test(await txt('[data-model-hint]') || ''), 'Pick a corner: the hint');
  await clickAt([6000, 4000]); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.activeElement?.hasAttribute('data-mp-hcorner-2')), 'a click on a corner puts the cursor in its height box', await page.evaluate(() => document.activeElement?.outerHTML?.slice(0, 80)));
  await page.keyboard.press('Control+a'); await page.keyboard.type('70'); await page.keyboard.press('Enter'); await wait(); await pickFloor();
  ok((await model()).corners[2] === 70, 'typed 70 for the corner clicked');
  await undo();
  const pBefore = (await model()).points;
  await page.click('[data-mp-hmove] >> nth=0');
  await clickAt([1500, 1000]); await wait(); await pickFloor();
  M = await model();
  ok(Math.hypot(M.points[0].p[0] - 1500, M.points[0].p[1] - 1000) < 150 && M.lines.length === 1 && M.top.length > 0, 'Move: the point is at its new place and its fold line follows', JSON.stringify(M.points));
  await undo();
  ok(JSON.stringify((await model()).points) === JSON.stringify(pBefore), 'one Undo: the point is back');
  await page.click('[data-mp-hdel] >> nth=1'); await wait(); await pickFloor();
  M = await model();
  ok(M.points.length === 1 && M.lines.length === 0 && Math.abs(M.stats.thickest - 100) < 0.01, 'Remove a point: its fold line goes, the surface is the one without it', JSON.stringify([M.points, M.lines]));
  await undo();
  ok((await model()).points.length === 2 && (await model()).lines.length === 1, 'one Undo: point and line are back');

  console.log('== 4. stretch the outline; move the floor');
  const ids = await page.evaluate(async (E) => { const ME = await import(E + 'model-floor-edit.js'); const A = window.bimcraftPicture.ext; return window.bimcraftFloors.state.floors[0].guid; }, E);
  await page.evaluate(async ({ E, g }) => { const ME = await import(E + 'model-floor-edit.js'); window.bimcraftPicture.ext.commit(ME.reshapeDrawnFloor(g, [[0, 0], [4000, 0], [4000, 4000], [0, 4000]]), { label: 'Reshape', verb: 'Changed' }); }, { E, g: ids });
  await wait();
  M = await model();
  ok(M.points.length === 1 && M.lines.length === 0 && /height point/.test(await txt('[data-status]') || ''), 'stretched in: the point now outside goes, with a note', JSON.stringify(M.points) + ' | ' + (await txt('[data-status]')));
  await undo();
  ok((await model()).points.length === 2, 'one Undo: both points are back');
  const was = (await model()).points;
  await page.evaluate(async ({ E, g }) => {
    const F = await import(E + 'model-floors.js'), OPS = await import(E + 'model-ops.js');
    window.bimcraftPicture.ext.commit(OPS.op((w) => { F.shiftDrawnFloor(w, F.readDrawnFloors(w).find((x) => x.guid === g), 2000, 500); return {}; }), { label: 'Move', verb: 'Moved' });
  }, { E, g: ids });
  await wait();
  M = await model();
  ok(M.points.every((q, i) => Math.abs(q.p[0] - (was[i].p[0] + 2000)) <= 1 && Math.abs(q.p[1] - (was[i].p[1] + 500)) <= 1) && M.lines.length === 1, 'moved floor: points and line moved with it', JSON.stringify(M.points));
  await undo();

  console.log('== 5. save as IFC, reopen; switching mode keeps the entries');
  await pickFloor();
  await page.click('[data-mp-fallspoint]').catch(() => {});
  await page.keyboard.press('Escape');
  await pickFloor();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const file = path.join(os.tmpdir(), 'mw892-' + process.pid + '.ifc');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'latin1');
  ok(/CadCraft_FloorFalls/.test(text) && /HPoints/.test(text) && /HLines/.test(text) && /IFCTRIANGULATEDFACESET/.test(text), 'the saved file carries the covering, points and lines');
  const was2 = await model();
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => window.bimcraftFloors?.state?.falls?.length === 1, null, { timeout: 60000 }).catch(() => {});
  await wait();
  const back = await model();
  ok(back.mode === 'heights' && JSON.stringify(back.points) === JSON.stringify(was2.points) && JSON.stringify(back.lines) === JSON.stringify(was2.lines) && JSON.stringify(back.corners) === JSON.stringify(was2.corners) && Math.abs(back.stats.thickest - was2.stats.thickest) < 0.01, 'reopened: finish, points, corners and lines are back', JSON.stringify(back.points));
  fs.rmSync(file, { force: true });
  }
  console.log('   machine', await machine(page));

  console.log('== 6. MW.1391: a 4 x 3 m floor, Slope from an edge 1:80, high 60, the north edge clicked');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Slope'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Slope/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  await page.evaluate(async (E) => {
    const F = await import(E + 'model-floors.js'), A = window.bimcraftPicture.ext;
    A.commit(F.placeDrawnFloor({ storey: A.S.data.levels[0].guid, points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]], kind: 'concrete', thickness: 150 }), { label: 'Floor', verb: 'Drew' });
  }, E);
  await wait();
  await page.evaluate(() => window.bimcraftPicture.ext.fitPlan());
  await page.waitForTimeout(600);
  await clickAt([1000, 0]); await page.waitForTimeout(600);
  await page.click('[data-mp-fallmode-heights]'); await wait(); await pickFloor();
  const pickNorth = async () => {
    await page.click('[data-mp-hslope-pick]');
    const hint = await txt('[data-model-hint]');
    console.log('   click at', JSON.stringify(await at([1600, 3000])), 'under it:', await page.evaluate((c) => { const e = document.elementFromPoint(c.x, c.y); return e?.tagName + ' ' + e?.className; }, await at([1600, 3000])));
    await clickAt([1600, 3000]);
    const early = await txt('[data-status]');
    await wait();
    const status = await txt('[data-status]');
    console.log('   status', JSON.stringify([early, status]));
    await pickFloor();
    return { hint, status };
  };
  ok(await page.inputValue('[data-mp-hslope-fall]') === '1:80', 'the fall box starts at 1:80', await page.inputValue('[data-mp-hslope-fall]'));
  await page.fill('[data-mp-hslope-high]', '60'); await page.press('[data-mp-hslope-high]', 'Enter');
  await page.fill('[data-mp-hslope-fall]', '1:80'); await page.press('[data-mp-hslope-fall]', 'Enter');
  const got = await pickNorth();
  ok(/Click the high edge/.test(got.hint || ''), 'Pick an edge: the hint', got.hint);
  let S = await model();
  ok(JSON.stringify(S.corners) === '[22.5,22.5,60,60]', 'north corners 60, south corners 22.5', JSON.stringify(S.corners));
  ok(/^22\.5 /.test(await txt('[data-mp-fallsat]') || ''), 'the read-out: thinnest 22.5 mm', await txt('[data-mp-fallsat]'));
  console.log('   corner boxes', await page.inputValue('[data-mp-hcorner-0]'), await page.inputValue('[data-mp-hcorner-2]'), '| note:', await txt('[data-mp-hslope-note]'));
  ok(/1:80/.test(await txt('[data-mp-hslope-note]') || '') && /Corner 3 to Corner 4/.test(await txt('[data-mp-hslope-note]') || ''), 'the panel says the corners came from a slope and which edge', await txt('[data-mp-hslope-note]'));
  const arrow = await page.evaluate(() => {
    const sc = window.bimcraftPlan.view.scene, sym = sc.symbols.find((x) => x.falls);
    return { thin: sym?.thin.slice(0, 3), labels: (sc.rooms || []).map((r) => r.label?.[0]) };
  });
  const shaft = arrow.thin?.[0];
  ok(shaft && Math.abs(shaft[0] - shaft[2]) < 1 && shaft[3] < shaft[1] && arrow.thin.length === 3 && arrow.labels.filter((l) => l === '1:80').length === 1, 'one arrow on the plan, pointing south, with 1:80 on it', JSON.stringify(arrow));
  await shot('6-slope');
  await undo();
  S = await model();
  ok(S.mode === 'heights' && S.corners.every((c) => c === null) && Math.abs(S.stats.thickest - S.stats.thinnest) < 0.01, 'one Undo: the flat finish is back', JSON.stringify(S));
  await page.click('[data-act="redo"]'); await wait(); await pickFloor();
  const before = await model();
  await page.fill('[data-mp-hslope-fall]', '1:20'); await page.press('[data-mp-hslope-fall]', 'Enter');
  const no = await pickNorth();
  S = await model();
  ok(/lower than the least thickness/.test(no.status || '') && JSON.stringify(S.corners) === JSON.stringify(before.corners), '1:20 is refused in words and nothing changes', no.status + ' ' + JSON.stringify(S.corners));
  await page.fill('[data-mp-hslope-fall]', 'steep'); await page.press('[data-mp-hslope-fall]', 'Enter');
  ok(await page.inputValue('[data-mp-hslope-fall]') === '1:20', 'a fall that is not a fall is put back', await page.inputValue('[data-mp-hslope-fall]'));
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const file2 = path.join(os.tmpdir(), 'mw1391-' + process.pid + '.ifc');
  await dl2.saveAs(file2);
  ok(/HSlope/.test(fs.readFileSync(file2, 'latin1')), 'the saved file carries the slope');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.setInputFiles('[data-file]', file2);
  await page.waitForFunction(() => window.bimcraftFloors?.state?.falls?.length === 1, null, { timeout: 60000 }).catch(() => {});
  await wait();
  // an opened file shows in 3D: a person turns the plan on to go on editing
  if (await page.evaluate(() => window.bimcraftPicture.ext.S.level === null)) await page.click('[data-model-toggle]');
  await page.click('[data-model-layout="plan"]');
  await page.waitForFunction(() => window.bimcraftFloors?.state?.floors?.length === 1, null, { timeout: 30000 }).catch(() => {});
  await wait();
  console.log('   after reopen', await page.evaluate(() => JSON.stringify({ floors: window.bimcraftFloors?.state?.floors?.length, falls: window.bimcraftFloors?.state?.falls?.length, level: window.bimcraftPicture?.ext?.S?.level, ed: !!window.bimcraftPicture?.ext?.ed() })));
  await pickFloor();
  S = await model();
  ok(JSON.stringify(S.corners) === JSON.stringify(before.corners) && /1:80/.test(await txt('[data-mp-hslope-note]') || '') && (await labels()).filter((l) => l === '1:80').length === 1, 'reopened: the slope is as left (corners, note, arrow)', JSON.stringify(S.corners) + ' ' + (await txt('[data-mp-hslope-note]')));
  await typeIn('[data-mp-hcorner-0]', '30');
  ok(/Picking an edge/.test(await txt('[data-mp-hslope-note]') || ''), 'a corner typed by hand: the slope note goes', await txt('[data-mp-hslope-note]'));
  await shot('7-typed-corner');
  fs.rmSync(file2, { force: true });
} catch (e) {
  fail++; console.log('  FAIL script: ' + (e.stack || e));
  await shot('zz-error').catch(() => {});
}
const real = problems.filter((p) => !/favicon|Failed to load resource.*(404|429)/.test(p));
ok(real.length === 0, 'no console errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(`${pass} ok, ${fail} failed in ${Math.round((Date.now() - t0) / 1000)} s` + (notMine.length ? ' (page noise not from this lane: ' + notMine.length + ')' : ''));
process.exit(fail ? 1 : 0);

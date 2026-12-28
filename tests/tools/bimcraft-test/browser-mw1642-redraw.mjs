#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1642-redraw.mjs — MW.1642 in the lab, real clicks: a placed floor, roof plane, shaft and vertical opening drawn again
 * (Properties > Draw the outline again) over the faint old outline, with arcs, Rectangle and Pick walls; refusals keep the sketch;
 * one Undo; save and reopen.
 *   PART=floor|shaft|roof node tools/bimcraft-test/browser-mw1642-redraw.mjs   (three runs: one is over five minutes on a busy server)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1642');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 500) + ')' : '')); } };
const browser = await launch({ webgl: false });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/api\/(library\/connect|v1\/hardware)/.test(m.location().url || '') && !/status of (429|404)/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location().url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2);
const near = (a, b, e) => Math.abs(a - b) <= e;

const settled = async () => { await page.waitForTimeout(250); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); await page.waitForTimeout(350); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const click = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await page.waitForTimeout(120); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const hud = () => page.evaluate(() => window.bimcraftPlan.view.overlay?.hud?.text || '');
const tool = async (n) => { await page.evaluate((n) => document.querySelector(`[data-mtool="${n}"]`).click(), n); await page.waitForTimeout(250); };
const rowSel = (t, sel) => `[data-mopts="${t}"] ${sel}`;
const way = async (t, v) => { await page.selectOption(rowSel(t, t === 'drawfloor' ? '[data-fl-way]' : '[data-ol-way]'), v); await page.waitForTimeout(150); };
const undo = async () => { await page.click('[data-act="undo"]'); await settled(); await page.waitForTimeout(600); };
const level = async (i) => { const v = await page.$eval('[data-model-level]', (s, i) => [...s.options].find((o) => o.textContent.includes('Level ' + (i + 1))).value, i); await page.selectOption('[data-model-level]', v); await settled(); };
const viewKind = async (v) => { await page.selectOption('[data-model-viewkind]', v); await settled(); };
const ceilings = () => page.evaluate(() => window.bimcraftPlan.state.data.derived.ceilings.map((c) => ({ guid: c.guid, mode: c.mode, points: c.points, height: c.height })));
const planes = () => page.evaluate(() => window.bimcraftRes.state.planes.map((r) => ({ guid: r.guid, points: r.points, pitch: r.pitch, base: r.base, glazed: !!r.glazed })));
const shafts = () => page.evaluate(() => window.bimcraftSpaces.read().shafts.map((s) => ({ guid: s.guid, kind: s.kind, points: s.points, cuts: s.openings.length, taken: s.openings.reduce((a, o) => a + o.area, 0) })));
const floors = () => page.evaluate(() => window.bimcraftFloors.state.floors.map((f) => ({ guid: f.guid, points: f.points, area: f.area })));
const grips = () => page.evaluate(() => window.bimcraftFloorGrips.gripsOf().map((g) => ({ p: g.p, kind: g.kind, i: g.i })));
/** Select tool, click the plan at a point of the element; → its grips. */
const pick = async (x, y) => { await tool('select'); await page.keyboard.press('Escape'); await click(x, y); await page.waitForTimeout(500);
  const g = await grips();
  if (!g.length) console.log('    (no grips at ' + x + ',' + y + ': ' + JSON.stringify(await page.evaluate(() => ({ keys: window.bimcraftRes.api.selectedKeys(), kind: window.bimcraftRes.api.S.kind, tool: window.bimcraftRes.api.S.tool, level: window.bimcraftRes.api.S.level, ce: window.bimcraftPlan.state.data.derived.ceilings.map((c) => [c.id, c.storey, c.mode]) }))) + ' | ' + (await status()) + ')');
  return g;
};
async function drag(from, to, { mods = [], hold = false } = {}) {
  const [ax, ay] = await at(...from), [bx, by] = await at(...to);
  await page.mouse.move(ax, ay);
  for (const m of mods) await page.keyboard.down(m);
  await page.mouse.down();
  for (const m of mods) await page.keyboard.up(m);
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 5 });
  await page.mouse.move(bx, by, { steps: 6 });
  if (!hold) { await page.mouse.up(); await settled(); }
}
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });


const fl = () => page.evaluate(() => window.bimcraftFloors.state.floors.map((f) => ({ guid: f.guid, points: f.points, area: f.area, openings: f.openings.map((o) => o.points), offset: f.offset, thickness: f.thickness, use: f.use })));
const falls = () => page.evaluate(() => window.bimcraftFloors.state.falls.map((x) => ({ host: x.host, drains: x.falls.drains })));
const shaftsFull = () => page.evaluate(() => window.bimcraftSpaces.read().shafts.map((s) => ({ guid: s.guid, kind: s.kind, points: s.points, base: s.base, top: s.top, bo: s.baseOffset, to: s.topOffset, cuts: s.openings.length, taken: s.openings.reduce((a, o) => a + o.area, 0) })));
const S = () => page.evaluate(() => ({ tool: window.bimcraftRes.api.S.tool, level: window.bimcraftRes.api.S.level }));
const hint = () => page.evaluate(() => document.querySelector('[data-model-hint]')?.textContent || '');
const faint = () => page.evaluate(() => (window.bimcraftPlan.view.overlay?.guideSegs || []).length);
const sketch = () => page.evaluate(() => ({ floor: window.bimcraftFloors.state.items.length, roof: window.bimcraftRes.state.plane.items.length, space: window.bimcraftSpaces.state.items.length }));
const pickAt = async (x, y) => { await tool('select'); await page.keyboard.press('Escape'); await click(x, y); await page.waitForTimeout(600); };
const redrawBtn = async () => { await page.click('[data-mp-olredraw]'); await page.waitForTimeout(900); };
const hover = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 3 }); await page.waitForTimeout(150); };

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 }); await page.waitForTimeout(1500);
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Redraw'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await level(0);
  await tool('wall');
  await page.click('[data-model-fit]');
  for (const [a, b] of [[[0, 0], [8000, 0]], [[8000, 0], [8000, 6000]], [[8000, 6000], [0, 6000]], [[0, 6000], [0, 0]]]) { await click(...a); await click(...b); await page.keyboard.press('Escape'); await settled(); }
  ok(await page.evaluate(() => window.bimcraftPlan.state.data.walls.length) === 4, 'four walls drawn');
  const L1 = (await S()).level;
  await page.evaluate(() => (window.bimcraftPlan.view.fit({ x0: -1500, y0: -2000, x1: 19000, y1: 8000 }), window.bimcraftPlan.view.userMoved = true));
  await page.waitForTimeout(400);

  const PART = process.env.PART || 'floor';
  const needFloor = async () => {
    await tool('drawfloor'); await way('drawfloor', 'rectangle'); await click(10500, 500); await click(14500, 3500); await settled();
    await pickAt(14500, 2200); await page.click('[data-mp-flhole]'); await page.waitForTimeout(300);
    await way('drawfloor', 'rectangle'); await click(11000, 1000); await click(11800, 1800); await settled();
    return (await fl())[0];
  };
  if (PART === 'floor') {
  console.log('== floor: an opening and a fall, then draw the outline again');
  await tool('drawfloor'); await way('drawfloor', 'rectangle');
  await click(10500, 500); await click(14500, 3500); await settled();
  await pickAt(14500, 2200);
  ok(await page.isVisible('[data-mp-olredraw]') && (await page.textContent('[data-mp-olredraw]')).trim() === 'Draw the outline again', 'the drawn floor has the button');
  await page.click('[data-mp-flhole]'); await page.waitForTimeout(300);
  await way('drawfloor', 'rectangle'); await click(11000, 1000); await click(11800, 1800); await settled();
  await pickAt(14500, 2200);
  await page.click('[data-mp-fallspoint]'); await page.waitForTimeout(300); await click(13000, 2500); await settled();
  let F = await fl(), D = await falls();
  ok(F.length === 1 && F[0].openings.length === 1 && D.length === 1 && D[0].drains.length === 1, 'a floor with an opening and a drain', [F, D]);
  const f0 = F[0];
  await pickAt(14500, 2200);
  await way('drawfloor', 'corners').catch(() => {});
  await redrawBtn();
  ok((await S()).tool === 'drawfloor' && await faint() === 4 && /old outline is faint/.test(await hint()), 'redraw mode: the floor tool, the old outline faint', [await S(), await faint(), await hint()]);
  await way('drawfloor', 'corners');
  await hover(10540, 540);
  await click(10540, 540);
  let it = await page.evaluate(() => window.bimcraftFloors.state.pts[0]);
  ok(near(it[0], 10500, 1) && near(it[1], 500, 1), 'the old corner is a snap target', it);
  await click(16000, 500); await click(16000, 3000);
  await page.click(rowSel('drawfloor', '[data-ol-arc]'));
  await click(17600, 4200); await click(16500, 3300);
  await way('drawfloor', 'pick'); await page.selectOption(rowSel('drawfloor', '[data-fl-face]'), 'outer');
  await click(8000, 3000);
  await way('drawfloor', 'corners');
  await shot('1-floor-redrawing');
  ok((await fl())[0].points.length === 4 && await faint() === 4, 'nothing changes before Finish');
  await page.keyboard.press('Enter'); await settled();
  F = await fl(); D = await falls();
  ok(F.length === 1 && F[0].guid === f0.guid && F[0].points.length >= 9 && F[0].area > f0.area * 1.5 && F[0].points.some((p) => p[1] > 5500), 'Finish: the same floor has the L outline with the arc and the wall edge', F.map((f) => [f.points.map((p) => p.map(Math.round)), f.area]));
  ok(F[0]?.openings.length === 1 && D.length === 1 && D[0].drains.length === 1 && F[0].offset === f0.offset && F[0].thickness === f0.thickness && F[0].use === f0.use, 'the opening, the fall, the level, offset and thickness stay', [F[0]?.openings, D]);
  ok((await S()).tool === 'select' && await faint() === 0, 'back to Select, the faint line gone', [await S(), await faint()]);
  await shot('2-floor-done');
  await undo();
  F = await fl();
  ok(F[0].points.length === 4 && near(F[0].area, f0.area, 1), 'one Undo brings the old outline back', F);

  console.log('== floor: refused, then Escape');
  await pickAt(14500, 2200); await redrawBtn();
  await way('drawfloor', 'rectangle');
  await click(12500, 1000); await click(14500, 3000); await page.waitForTimeout(500);
  ok(/opening must lie inside/.test(await status()) && (await sketch()).floor === 4 && near((await fl())[0].area, f0.area, 1), 'an outline leaving the opening outside is refused, the sketch kept', [await status(), await sketch()]);
  await shot('3-floor-refused');
  await way('drawfloor', 'corners');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok((await S()).tool === 'select' && await faint() === 0 && (await fl())[0].points.length === 4, 'Escape keeps the old outline', await S());
  await pickAt(14500, 2200); await redrawBtn(); await click(10600, 600);
  await tool('wall');
  ok(await faint() === 0 && (await fl())[0].points.length === 4, 'another tool keeps the old outline');

  }
  if (PART === 'shaft') {
  const f0 = await needFloor();
  await page.evaluate(() => (window.bimcraftPlan.view.fit({ x0: 10000, y0: 0, x1: 15000, y1: 4000 }), window.bimcraftPlan.view.userMoved = true));
  await page.waitForTimeout(400);
  console.log('    mm per px ' + await page.evaluate(() => Math.round(window.bimcraftPlan.view.pxToMm(1))));
  console.log('== shaft: base and top stay');
  await tool('shaft'); await way('shaft', 'rectangle');
  await page.fill('[data-sp-baseoff]', '-500 mm'); await page.press('[data-sp-baseoff]', 'Enter'); await page.waitForTimeout(200);
  await click(13000, 1500); await click(13600, 2100); await settled();
  let SH = await shaftsFull();
  ok(SH.length === 1 && SH[0].cuts >= 1, 'a shaft cuts the floor', SH);
  const s0 = SH[0];
  await page.selectOption(rowSel('shaft', '[data-sp-base]'), { index: 1 }).catch(() => {});
  await pickAt(13300, 1500);
  ok(await page.isVisible('[data-mp-olredraw]'), 'the shaft has the button', await status());
  await redrawBtn();
  await way('shaft', 'corners');
  ok(await faint() === 4 && /base and top stay/.test(await hint()), 'redraw mode for the shaft', [await faint(), await hint()]);
  for (const q of [[12400, 900], [14000, 900], [14000, 2900], [12400, 2900]]) await click(...q);
  await page.keyboard.press('Enter'); await settled();
  SH = await shaftsFull();
  ok(SH.length === 1 && near(area(SH[0].points), 3.2e6, 2e5) && SH[0].base === s0.base && SH[0].top === s0.top && SH[0].bo === s0.bo && SH[0].to === s0.to && near(SH[0].taken, SH[0].cuts * area(SH[0].points), 20000) && /Shaft reshaped/.test(await status()), 'the shaft has the new outline, the same base and top, the floor recut', [SH, s0, await status()]);
  await undo();
  SH = await shaftsFull();
  ok(near(area(SH[0].points), area(s0.points), 1000), 'one Undo', SH);

  console.log('== vertical opening');
  await tool('vopening'); await way('vopening', 'rectangle');
  await click(12500, 700); await click(13000, 1200); await settled();
  SH = await shaftsFull();
  const v0 = SH.find((s) => s.kind === 'vertical');
  ok(v0 && near(v0.taken, 250000, 5000), 'an opening in the floor', SH);
  await pickAt(12750, 700);
  ok(await page.isVisible('[data-mp-olredraw]'), 'the opening has the button');
  await redrawBtn();
  await way('vopening', 'rectangle');
  ok(await faint() === 4, 'the old outline is faint');
  await click(12500, 700); await click(14000, 1900); await settled();
  let V = (await shaftsFull()).find((s) => s.kind === 'vertical');
  ok(V.guid === v0.guid && near(area(V.points), 1.8e6, 2e5) && near(V.taken, area(V.points), 3000), 'reshaped and recut', V);
  await undo();
  V = (await shaftsFull()).find((s) => s.kind === 'vertical');
  ok(near(area(V.points), 250000, 5000), 'one Undo', V);

  }
  if (PART === 'roof') {
  await needFloor();
  console.log('== roof plane');
  await tool('roofplane'); await way('roofplane', 'rectangle');
  await click(1000, 1000); await click(4000, 3000); await settled();
  let P = await planes();
  ok(P.length === 1 && near(P[0].points[1][1], 1000, 60), 'a plane, eave below', P);
  const p0 = P[0];
  await level(1);
  const L2 = (await S()).level;
  await pickAt(2500, 2000);
  ok(await page.isVisible('[data-mp-olredraw]'), 'the roof plane has the button', await status());
  await redrawBtn();
  await way('roofplane', 'corners');
  ok((await S()).level === L1 && await faint() === 4 && /first edge you draw is the eave/.test(await hint()), 'redraw on the level of its walls, eave said in the hint', [await S(), L1, await hint()]);
  for (const q of [[5000, 3500], [1000, 3500], [1000, 1000], [5000, 1000]]) await click(...q);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  ok(/eave/.test(await status()) && (await sketch()).roof === 4 && (await S()).tool === 'roofplane' && near(area((await planes())[0].points), area(p0.points), 1000), 'started on the far side: refused in words, the sketch kept', [await status(), await sketch()]);
  await shot('4-roof-refused');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
  for (const q of [[1000, 1000], [5000, 1000], [5000, 3500], [1000, 3500]]) await click(...q);
  await page.keyboard.press('Enter'); await settled();
  P = await planes();
  ok(P.length === 1 && P[0].guid === p0.guid && near(area(P[0].points), 1e7, 1e5) && near(P[0].pitch, p0.pitch, 1e-6) && near(P[0].base, p0.base, 1e-3) && near(P[0].points[0][1], 1000, 60) && near(P[0].points[1][1], 1000, 60), 'the new outline, eave, slope and eave height kept', P);
  ok((await S()).level === L2 && (await S()).tool === 'select', 'back on the roof\'s level', await S());
  await shot('5-roof-done');
  await undo();
  ok(near(area((await planes())[0].points), area(p0.points), 1000), 'one Undo');
  await pickAt(2500, 2000); await redrawBtn();
  await way('roofplane', 'rectangle');
  await click(5000, 3500); await click(1000, 1500); await settled();
  P = await planes();
  ok(near(area(P[0].points), 8e6, 3e5) && near(P[0].points[0][1], 1500, 60) && near(P[0].points[1][1], 1500, 60), 'Rectangle clicked from the far corner still starts at the eave', [P, await status()]);
  await undo();
  await pickAt(2500, 2000); await redrawBtn();
  await way('roofplane', 'pick'); await page.selectOption(rowSel('roofplane', '[data-ol-face]'), 'centre');
  for (const [x, y] of [[4000, 0], [8000, 3000], [4000, 6000], [0, 3000]]) await click(x, y);
  ok((await sketch()).roof === 4, 'Pick walls sees the walls below the roof', [await sketch(), await status()]);
  await page.keyboard.press('Enter'); await settled();
  P = await planes();
  ok(near(area(P[0].points), 48e6, 1e5) && near(P[0].points[0][1], 0, 1) && near(P[0].points[1][1], 0, 1) && near(P[0].pitch, p0.pitch, 1e-6), 'the plane follows the four picked walls, the first picked one the eave', [P, await status()]);
  const roofNew = P[0].points;

  console.log('== a room floor says it follows the walls');
  await level(0);
  await tool('floor'); await click(7000, 5000); await settled();
  await tool('select');
  await page.evaluate(() => { const A = window.bimcraftRes.api, f = A.S.data.derived.floors.find((x) => x.storey === A.S.level); A.host.select([A.kb() + f.id]); });
  await page.waitForTimeout(700);
  const note = await page.evaluate(() => document.querySelector('[data-mp-olfollows]')?.textContent || '');
  ok(/follows the walls/.test(note) && !(await page.isVisible('[data-mp-olredraw]')), 'no button; one line naming Floor by outline', [note, await status()]);
  await undo();

  console.log('== save and reopen keeps the outlines');
  await page.evaluate(() => (window.bimcraftPlan.view.fit({ x0: -1500, y0: -2000, x1: 19000, y1: 8000 }), window.bimcraftPlan.view.userMoved = true));
  await page.waitForTimeout(500);
  await pickAt(14500, 2200); await redrawBtn(); await way('drawfloor', 'rectangle');
  await click(10500, 500); await click(15500, 4500); await settled();
  const fNew = (await fl())[0].points;
  await tool('shaft'); await way('shaft', 'rectangle'); await click(13000, 2800); await click(13600, 3300); await settled();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const file = path.join(OUT, 'redraw.ifc');
  await dl.saveAs(file);
  await tool('select');
  await page.setInputFiles('[data-file]', file);
  await page.waitForTimeout(5000);
  if (!(await page.isVisible('[data-model-level]'))) { await page.evaluate(() => document.querySelector('[data-model-layout="plan"]').click()); await page.waitForTimeout(2500); }
  await settled();
  await level(0);
  const back = { f: (await fl())[0], p: (await planes())[0], s: await shaftsFull() };
  ok(JSON.stringify(back.f?.points?.map((p) => p.map(Math.round))) === JSON.stringify(fNew.map((p) => p.map(Math.round))) && back.f.openings.length === 1 && JSON.stringify(back.p?.points?.map((p) => p.map(Math.round))) === JSON.stringify(roofNew.map((p) => p.map(Math.round))) && back.s.length === 1, 'reopened: the floor with its opening, the roof plane and the shaft keep their outlines', back);
  await shot('6-reopened');
  }
  ok(!problems.length, 'no console errors', problems.slice(0, 4));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); await shot('threw').catch(() => {}); }
finally { await browser.close(); }
console.log(`\nmw1642 redraw: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

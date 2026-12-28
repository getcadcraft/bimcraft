#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1654-roof-outline.mjs — MW.1654 in the lab, real clicks: a hip roof over an L-shaped house gets its own outline by grips and by
 * "Draw the outline again", keeps per-edge slope, overhang and gable, and follows the walls again; save and reopen.
 *   node tools/bimcraft-test/browser-mw1654-roof-outline.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1654');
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


const roofs = () => page.evaluate(() => window.bimcraftPlan.state.data.derived.roofs.map((r) => ({ id: r.id, guid: r.guid, points: r.points, edges: r.edges, parts: r.parts.length, storey: r.storey, gutters: r.gutters, totals: r.gutterTotals })));
const walls = () => page.evaluate(() => JSON.stringify(window.bimcraftPlan.state.data.walls.map((w) => [w.a, w.b])));
const rows = () => page.evaluate(() => document.querySelectorAll('[data-mp-rfedgerow]').length);
const txtArea = () => page.evaluate(() => document.querySelector('[data-model-props]')?.textContent || '');
const selectRoof = async () => { await tool('select'); await page.keyboard.press('Escape'); await page.evaluate(() => { const A = window.bimcraftRes.api, r = A.S.data.derived.roofs[0]; A.host.select([A.kb() + r.id]); }); await page.waitForTimeout(900); };
const setEdge = async (i, v) => { await page.selectOption(`[data-mp-rfedgerow="${i}"] [data-mp-rfedge]`, v); await settled(); await selectRoof(); };
const typeEdge = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await settled(); await selectRoof(); };
const M = (p) => p.map((q) => q.map(Math.round));

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 }); await page.waitForTimeout(1500);
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Roof'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await level(0);
  await tool('wall');
  await page.click('[data-model-fit]');
  await page.evaluate(() => (window.bimcraftPlan.view.fit({ x0: -4000, y0: -4000, x1: 14000, y1: 12000 }), window.bimcraftPlan.view.userMoved = true));
  await page.waitForTimeout(400);
  const LB = [[0, 0], [10000, 0], [10000, 4000], [4000, 4000], [4000, 9000], [0, 9000]];
  for (let i = 0; i < 6; i++) { await click(...LB[i]); await click(...LB[(i + 1) % 6]); await page.keyboard.press('Escape'); await settled(); await tool('wall'); }
  ok(await page.evaluate(() => window.bimcraftPlan.state.data.walls.length) === 6, 'six walls, an L');
  const w0 = await walls();
  await tool('roof'); await click(2000, 2000); await settled();
  let R = await roofs();
  ok(R.length === 1 && !R[0].points && R[0].parts > 4, 'a hip roof on the walls', R);
  await level(1);
  const view = () => page.evaluate(() => (window.bimcraftPlan.view.fit({ x0: -4000, y0: -4000, x1: 14000, y1: 12000 }), window.bimcraftPlan.view.userMoved = true));
  await view(); await page.waitForTimeout(500);
  await selectRoof();
  let g = await grips();
  ok(g.filter((x) => x.kind === 'corner').length === 6 && g.filter((x) => x.kind !== 'corner').length === 6 && await rows() === 6 && /follows the walls/.test(await txtArea()), 'picked: six corner and six edge grips, the per-edge rows, the line', [g.length, await rows(), await status()]);
  const base = g.filter((x) => x.kind === 'corner').map((x) => x.p);
  await shot('1-grips');

  console.log('== drag one corner out 1 m, Undo');
  const iC = base.findIndex((p) => p[0] > 9500 && p[1] < 500);
  const c = base[iC];
  await drag(c, [c[0] + 1000, c[1]]);
  R = await roofs();
  ok(R[0].points?.length === 6 && near(R[0].points[iC][0], c[0] + 1000, 60) && await walls() === w0, 'the roof has its own outline, the walls have not moved', [M(R[0].points || []), await status()]);
  await selectRoof();
  ok(/its own outline/.test(await txtArea()) && await page.isVisible('[data-mp-rfofollow]'), 'Properties say it has its own outline, with Follow the walls again');
  await shot('2-corner');
  await undo();
  ok(!(await roofs())[0].points, 'one Undo restores it', await roofs());

  console.log('== a corner added on the long edge and pulled out');
  await selectRoof(); g = await grips();
  const south = g.filter((x) => x.kind !== 'corner').sort((a, b) => a.p[1] - b.p[1])[0];
  await drag(south.p, [south.p[0], south.p[1] - 2000], { mods: ['Control'] });
  R = await roofs();
  ok(R[0].points?.length === 7 && R[0].points.some((p) => near(p[1], south.p[1] - 2000, 100)), 'seven corners, one pulled out', [M(R[0].points || []), await status()]);
  await selectRoof();
  ok(await rows() === 7, 'seven rows', await rows());
  await shot('3-new-hip');

  console.log('== gable, then 45 degrees and 800 mm on one edge');
  let P = (await roofs())[0].points;
  const edgeAt = (f) => P.findIndex((p, i) => f(p, P[(i + 1) % P.length]));
  const iE = edgeAt((a, b) => a[0] > 9500 && b[0] > 9500);
  await setEdge(iE, 'gable');
  R = await roofs();
  ok(R[0].edges.includes(`@${iE}=g`), 'the east edge is a gable', R[0].edges);
  await shot('4-gable');
  const iN = edgeAt((a, b) => a[1] > 8500 && b[1] > 8500);
  await typeEdge(`[data-mp-rfedgepitch="${iN}"]`, '45');
  await typeEdge(`[data-mp-rfedgeover="${iN}"]`, '800 mm');
  R = await roofs();
  ok(R[0].edges.split(';').length === 2 && R[0].edges.includes(`@${iN}=p:45:800`), 'only that edge: 45 degrees, 800 mm', R[0].edges);

  console.log('== gutters follow, a dormer');
  await page.check('[data-mp-rfgutters]'); await settled(); await selectRoof();
  const gut0 = (await roofs())[0].totals?.gutter;
  ok(gut0 > 10000, 'gutters on the own outline', (await roofs())[0]);
  const nDormers = () => page.evaluate(() => window.bimcraftPlan.state.data.derived.roofs.length && document.querySelectorAll('[data-model-props]').length);
  await tool('dormer'); await page.waitForTimeout(500);
  await page.fill('[data-mopts="dormer"] [data-cf-dw]', '900 mm'); await page.press('[data-mopts="dormer"] [data-cf-dw]', 'Enter');
  await page.fill('[data-mopts="dormer"] [data-cf-dh]', '450 mm'); await page.press('[data-mopts="dormer"] [data-cf-dh]', 'Enter');
  await page.waitForTimeout(400);
  await page.fill('[data-mopts="dormer"] [data-cf-dp]', '20'); await page.press('[data-mopts="dormer"] [data-cf-dp]', 'Enter'); await page.waitForTimeout(300);
  let placed = false;
  for (const q of [[100, 6500], [300, 6000], [0, 7000], [400, 5500], [200, 5000], [3900, 6500], [3700, 6000]]) {
    await click(...q); await settled(); await page.waitForTimeout(500);
    if (await page.evaluate(() => (window.bimcraftComforts?.state?.roofs?.dormers || []).length)) { placed = true; break; }
  }
  const dormers = await page.evaluate(() => (window.bimcraftComforts?.state?.roofs?.dormers || []).map((d) => d.at));
  console.log('    dormers', JSON.stringify(dormers), await status());
  ok(placed, 'a dormer placed', await status());
  await shot('5-dormer');

  console.log('== drag an edge: gutters follow');
  const sticks = () => page.evaluate(() => (window.bimcraftRes.state.frames || []).reduce((n, f) => n + f.parts.length, 0));
  await tool('framing'); await page.waitForTimeout(500); await click(2000, 2000); await settled();
  const st0 = await sticks();
  ok(st0 > 10, 'framing on the roof', [st0, await status()]);
  await selectRoof(); g = await grips();
  const P1 = (await roofs())[0].points;
  const east = g.filter((x) => x.kind !== 'corner').sort((a, b) => b.p[0] - a.p[0])[0];
  await drag(east.p, [east.p[0] + 1000, east.p[1]]);
  R = await roofs();
  ok(near(Math.max(...R[0].points.map((p) => p[0])), Math.max(...P1.map((p) => p[0])) + 1000, 60) && R[0].totals.gutter > gut0 + 1000, 'the east edge 1 m further out, the gutters longer', [R[0].totals, gut0, await status()]);
  await page.waitForTimeout(800);
  ok(await sticks() !== st0 && await sticks() > st0, 'the framing follows', [st0, await sticks()]);

  console.log('== draw the outline again as a rectangle');
  await selectRoof(); await redrawBtn();
  ok((await S()).tool === 'roofplane' && await faint() === 7 && /new outline of this roof/.test(await hint()), 'redraw mode, the old outline faint', [await S(), await faint(), await hint()]);
  await way('roofplane', 'rectangle');
  await click(-500, -500); await click(4500, 4000); await settled();
  R = await roofs();
  ok(R[0].points.length === 4 && near(area(R[0].points), 20.7e6, 1.2e6) && !/=[gnp]/.test(R[0].edges), 'a plain rectangle (the far corner snapped to the old corner), no edge settings', [M(R[0].points), R[0].edges]);
  const off = await status();
  ok(/No longer on a face of this roof \(not deleted\): dormer 1/.test(off), 'the dormer left off is named', off);
  ok(await page.evaluate(() => window.bimcraftPlan.state.data.derived.roofs.length === 1), 'and not deleted');
  await selectRoof();
  ok(await rows() === 4, 'four rows');
  await shot('6-rectangle');

  console.log('== Follow the walls again');
  await page.click('[data-mp-rfofollow]'); await settled(); await page.waitForTimeout(500);
  R = await roofs();
  ok(!R[0].points && /follows the walls again/.test(await status()), 'the roof returns to the walls', [R[0].edges, await status()]);
  await selectRoof();
  ok(await rows() === 6, 'six rows');
  await shot('7-follow');
  await undo();
  R = await roofs();
  ok(R[0].points?.length === 4, 'one Undo gives the own outline back', R);

  console.log('== Rectangle way by Pick walls, Escape keeps');
  await selectRoof(); await redrawBtn(); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok((await S()).tool === 'select' && (await roofs())[0].points.length === 4, 'Escape keeps the outline', await S());
  await selectRoof(); await redrawBtn(); await way('roofplane', 'pick'); await page.selectOption(rowSel('roofplane', '[data-ol-face]'), 'outer');
  for (const q of [[5000, 0], [10000, 2000], [7000, 4000], [4000, 6500], [2000, 9000], [0, 4500]]) await click(...q);
  await shot('8-pick');
  await page.keyboard.press('Enter'); await settled();
  R = await roofs();
  ok(R[0].points.length === 6, 'picked walls give the L again', [M(R[0].points), await status()]);

  console.log('== save and reopen');
  const want = M(R[0].points), wantE = R[0].edges;
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const file = path.join(OUT, 'roof.ifc');
  await dl.saveAs(file);
  await tool('select');
  await page.setInputFiles('[data-file]', file);
  await page.waitForTimeout(5000);
  if (!(await page.isVisible('[data-model-level]'))) { await page.evaluate(() => document.querySelector('[data-model-layout="plan"]').click()); await page.waitForTimeout(2500); }
  await settled();
  const back = (await roofs())[0];
  ok(back?.points && JSON.stringify(M(back.points)) === JSON.stringify(want) && back.edges === wantE, 'reopened: the same', back);
  await shot('9-reopened');
  ok(!problems.length, 'no console errors', problems.slice(0, 4));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); await shot('threw').catch(() => {}); }
finally { await browser.close(); }
console.log(`\nmw1654 roof outline: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

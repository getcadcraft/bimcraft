#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1181-outlines.mjs — MW.1181 in the lab, real clicks and drags: the outline of a ceiling by outline, a roof plane, a shaft and a
 * vertical opening reshaped with corner and edge grips; Corners / Rectangle / Pick walls in their tools; an arc edge.
 *   tools/gpu-remote/run.sh --session mw1181 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1181-outlines.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1181');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 500) + ')' : '')); } };
const browser = await launch({ webgl: false });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/api\/(library\/connect|v1\/hardware)/.test(m.location().url || '') && !/status of (429|404)/.test(m.text())) problems.push('console: ' + m.text()); });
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

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Outlines'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await level(0);
  await tool('wall');
  await page.click('[data-model-fit]');
  for (const [a, b] of [[[0, 0], [8000, 0]], [[8000, 0], [8000, 6000]], [[8000, 6000], [0, 6000]], [[0, 6000], [0, 0]]]) { await click(...a); await click(...b); await page.keyboard.press('Escape'); await settled(); }
  const walls = await page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ a: w.a, b: w.b, t: w.t })));
  ok(walls.length === 4, 'four walls drawn', walls.length);
  const t = walls[0].t, inner = (8000 - t) * (6000 - t);

  // ------------------------------------------------------------------------------- ceiling by outline
  console.log('== ceiling by outline: the three ways');
  await tool('drawceiling');
  ok(await page.isVisible(rowSel('drawceiling', '[data-ol-way]')) && await page.isVisible(rowSel('drawceiling', '[data-ol-arc]')), 'the tool has a row with the way and Arc');
  await way('drawceiling', 'pick');
  for (const [x, y] of [[4000, 0], [8000, 3000], [4000, 6000], [0, 3000]]) await click(x, y);
  await page.keyboard.press('Enter'); await settled();
  let C = await ceilings();
  ok(C.length === 1 && near(area(C[0].points), inner, 100), 'Pick walls, inner face: the ceiling covers the room', C.map((c) => area(c.points)));
  await undo();
  await tool('drawceiling'); await way('drawceiling', 'corners');
  for (const q of [[500, 500], [3500, 2500], [3500, 500], [500, 2500]]) await click(...q);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  ok((await ceilings()).length === 0 && /crosses itself/.test(await status()) && await page.evaluate(() => window.bimcraftCeilings.state.pts.length) === 4, 'a crossing outline is marked, the points kept', await status());
  await page.keyboard.press('Escape');
  await way('drawceiling', 'rectangle');
  await click(500, 500); await click(3500, 2500); await settled();
  C = await ceilings();
  ok(C.length === 1 && C[0].points.length === 4 && near(area(C[0].points), 6e6, 60000), 'Rectangle: a 3 x 2 m ceiling', C);

  console.log('== ceiling grips on the ceiling plan');
  await viewKind('rcp');
  let G = await pick(1500, 1200);
  ok(G.length === 8, 'corner and edge grips on the picked ceiling', G);
  await shot('1-ceiling-grips');
  await drag([3500, 2500], [4000, 3000]);
  C = await ceilings();
  ok(C[0].points.length === 4 && C[0].points.some((p) => near(p[0], 4000, 60) && near(p[1], 3000, 60)) && area(C[0].points) > 7e6 && near(C[0].height, 2400, 1000), 'a corner dragged: the ceiling follows', C[0]);
  await undo();
  ok(near(area((await ceilings())[0].points), 6e6, 60000), 'one Undo takes it back');
  G = await pick(1500, 1200);
  await drag([3500, 1500], [4500, 1500]);
  C = await ceilings();
  ok(near(area(C[0].points), 8e6, 50000), 'an edge dragged moves parallel', area(C[0].points));
  await undo();
  G = await pick(1500, 1200);
  await drag([3500, 1500], [4200, 1500], { mods: ['Control'] });
  C = await ceilings();
  ok(C[0].points.length === 5, 'Ctrl-drag on an edge grip adds a corner', C[0].points);
  const added = C[0].points.find((p) => near(p[0], 4200, 60));
  G = await grips();
  if (added) { await click(...added); await page.keyboard.press('Delete'); await settled(); }
  ok((await ceilings())[0]?.points.length === 4, 'the picked corner and Delete removes it', await status());
  G = await pick(1500, 1200);
  await drag([500, 500], [4500, 1500], { hold: true });
  const why = await hud();
  await shot('2-refused');
  await page.mouse.up(); await settled();
  ok(/does not make an outline/.test(why) && /does not make an outline/.test(await status()) && near(area((await ceilings())[0].points), 6e6, 60000), 'a crossing drag says why and changes nothing', [why, await status()]);
  await viewKind('plan');

  console.log('== a ceiling made from a room has no grips');
  await level(0);
  await tool('ceiling'); await click(6000, 4500); await settled();
  await viewKind('rcp');
  const n = (await ceilings()).filter((c) => c.mode !== 'outline').length;
  G = await pick(6000, 4500);
  ok(n === 1 && G.length === 0, 'no grips on a room ceiling', [n, G.length]);
  await viewKind('plan');

  // ------------------------------------------------------------------------------- floors, then a shaft and an opening
  console.log('== the floor tool: an arc edge');
  await tool('drawfloor'); await way('drawfloor', 'corners');
  await click(1000, 3000); await click(3000, 3000);
  await page.click(rowSel('drawfloor', '[data-ol-arc]'));
  await click(3000, 5000); await click(3000, 4000);
  ok(/straight line/.test(await status()), 'a straight "arc" is refused', await status());
  await click(4000, 4000);
  let st = await page.evaluate(() => ({ items: window.bimcraftFloors.state.items.length }));
  ok(st.items === 26 && /short straight pieces/.test(await status()), 'the arc is added as 24 pieces and the status line says so', [st, await status()]);
  await page.keyboard.press('Backspace');
  ok(await page.evaluate(() => window.bimcraftFloors.state.items.length) === 2, 'Backspace takes the whole arc away as one');
  await page.click(rowSel('drawfloor', '[data-ol-arc]'));
  await click(3000, 5000);
  const [hx, hy] = await at(4000, 4000); await page.mouse.move(hx, hy, { steps: 4 }); await page.waitForTimeout(200);
  await shot('3-arc-preview');
  await page.mouse.click(hx, hy); await page.waitForTimeout(150);
  await click(1000, 5000);
  await page.keyboard.press('Enter'); await settled();
  let F = await floors();
  ok(F.length === 1 && F[0].points.length === 27 && near(F[0].area, 4e6 + Math.PI * 1e6 / 2, 20000), 'a floor with a half-round end', F.map((f) => [f.points.length, f.area]));
  await shot('4-arc-floor');
  await undo();

  await tool('drawfloor'); await way('drawfloor', 'rectangle');
  await click(4500, 500); await click(7500, 2800); await settled();
  ok((await floors()).length === 1, 'a floor on level 1');

  console.log('== shaft: Rectangle, then grips');
  await tool('shaft');
  ok(await page.isVisible(rowSel('shaft', '[data-ol-way]')), 'the Shaft row has the three ways');
  await way('shaft', 'rectangle');
  await click(5000, 1000); await click(6000, 2000); await settled();
  let S = await shafts();
  ok(S.length === 1 && S[0].cuts >= 1 && near(area(S[0].points), 1e6, 30000), 'a 1 x 1 m shaft cuts the floor', S);
  const cuts = S[0].cuts;
  G = await pick(5500, 1000);
  if (!G.length) G = await pick(5000, 1500);
  ok(G.length >= 4, 'grips on the picked shaft', G.length);
  await drag([6000, 2000], [6500, 2400]);
  S = await shafts();
  const said = await status();
  ok(area(S[0].points) > 1.3e6 && near(S[0].taken, cuts * area(S[0].points), cuts * 2000) && /Shaft reshaped/.test(said), 'the shaft reshaped; the floor is cut to the new outline and the status says how many', [S[0].taken, area(S[0].points), said]);
  await shot('5-shaft');
  await undo();
  S = await shafts();
  ok(near(area(S[0].points), 1e6, 30000) && near(S[0].taken, cuts * 1e6, cuts * 30000), 'one Undo takes outline and cut back', S);
  await level(1);
  G = await pick(5500, 1000);
  if (!G.length) G = await pick(5000, 1500);
  ok(G.length >= 4, 'the same grips on the level above', G.length);
  await level(0);

  console.log('== vertical opening');
  await tool('vopening'); await way('vopening', 'rectangle');
  await click(6500, 1100); await click(6900, 1600); await settled();
  S = await shafts();
  let V = S.find((s) => s.kind === 'vertical');
  ok(V && near(V.taken, 200000, 8000), 'an opening in the floor by Rectangle', S);
  G = await pick(6700, 1100);
  ok(G.length >= 4, 'grips on the picked opening', G.length);
  await drag([6900, 1600], [7000, 2300]);
  V = (await shafts()).find((s) => s.kind === 'vertical');
  ok(V && area(V.points) > 350000 && near(V.taken, area(V.points), 3000) && /Opening reshaped/.test(await status()), 'reshaped and recut', [V, await status()]);
  await undo();

  // ------------------------------------------------------------------------------- roof planes
  console.log('== roof plane: Pick walls (the first picked wall is the eave), Rectangle, grips');
  await tool('roofplane');
  ok(await page.isVisible(rowSel('roofplane', '[data-ol-way]')), 'the Roof plane row has the three ways');
  await way('roofplane', 'pick'); await page.selectOption(rowSel('roofplane', '[data-ol-face]'), 'centre');
  for (const [x, y] of [[4000, 6000], [0, 3000], [4000, 0], [8000, 3000]]) await click(x, y);
  await page.keyboard.press('Enter'); await settled();
  let P = await planes();
  ok(P.length === 1 && near(P[0].points[0][1], 6000, 1) && near(P[0].points[1][1], 6000, 1), 'the first side is the first picked wall', P);
  await undo();
  await tool('roofplane'); await way('roofplane', 'rectangle');
  await click(1000, 3500); await click(4000, 5000); await settled();
  P = await planes();
  ok(P.length === 1 && near(P[0].points[0][1], 3500, 60) && near(P[0].points[1][1], 3500, 60), 'Rectangle: the first side is the eave', P);
  const p0 = P[0];
  await level(1);
  G = await pick(2500, 4200);
  ok(G.length >= 4, 'grips on the roof plane, on the level above', G.length);
  await drag([2500, 5000], [2500, 5600]);
  P = await planes();
  ok(area(P[0].points) > area(p0.points) * 1.3 && near(P[0].pitch, p0.pitch, 1e-3) && near(P[0].base, p0.base, 1e-3) && near(P[0].points[0][1], p0.points[0][1], 1) && near(P[0].points[1][1], p0.points[1][1], 1), 'the far side dragged: pitch, eave height and eave kept', P[0]);
  await shot('6-roof');
  await undo();
  G = await pick(2500, 4200);
  await page.check('[data-mp-rpglazed]'); await settled();
  ok((await planes())[0].glazed, 'the plane is glazed');
  G = await grips();
  if (!G.length) G = await pick(2500, 4200);
  await drag([4000, 5000], [4600, 5600]);
  ok(/right angles/.test(await status()) && near(area((await planes())[0].points), area(p0.points), 1000), 'a glazed plane that would stop being a rectangle is refused in words', await status());
  await level(0);

  console.log('== shaft from picked walls');
  await tool('shaft'); await way('shaft', 'pick');
  const before = (await shafts()).length;
  for (const [x, y] of [[4000, 0], [8000, 3000], [4000, 6000], [0, 3000]]) await click(x, y);
  await page.keyboard.press('Enter'); await settled();
  S = await shafts();
  ok(S.length === before + 1 && near(area(S[S.length - 1].points), inner, 100) || S.some((s) => near(area(s.points), inner, 100)), 'a shaft from four picked walls', S.map((s) => area(s.points)));
  await shot('7-end');
  ok(!problems.length, 'no console errors', problems.slice(0, 4));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); await shot('threw').catch(() => {}); }
finally { await browser.close(); }
console.log(`\nmw1181 outlines: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

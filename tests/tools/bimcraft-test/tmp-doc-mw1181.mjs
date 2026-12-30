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
  const arcAt = async (t, end, mid) => { await page.click(rowSel(t, '[data-ol-arc]')); await click(...end); await click(...mid); };
  console.log('== ceiling: arc, then Draw the outline again');
  await tool('drawceiling'); await way('drawceiling', 'corners');
  await click(1000, 1000); await click(3000, 1000); await arcAt('drawceiling', [3000, 3000], [4000, 2000]);
  ok(/short straight pieces/.test(await status()), 'ceiling arc added', await status());
  await click(1000, 3000); await page.keyboard.press('Enter'); await settled();
  let C = await ceilings();
  ok(C.length === 1 && C[0].points.length > 20, 'ceiling with an arc made', C.map((c) => c.points.length));
  for (const [n, x, y] of [['inside', 1500, 2000], ['on an edge', 2000, 1000], ['on its left edge', 1000, 2000]]) console.log('    floor plan, ' + n + ': grips ' + (await pick(x, y)).length);
  await viewKind('rcp');
  await pick(1500, 2000);
  await page.click('[data-mp-ceredraw]'); await page.waitForTimeout(300);
  await way('drawceiling', 'rectangle'); await click(500, 500); await click(2500, 2500); await settled();
  C = await ceilings();
  ok(C.length === 1 && C[0].points.length === 4, 'Draw the outline again takes Rectangle', C.map((c) => c.points));
  await viewKind('plan');
  console.log('== shaft: arc, add and remove a corner, pin');
  await tool('drawfloor'); await way('drawfloor', 'rectangle'); await click(500, 500); await click(7500, 5500); await settled();
  await tool('shaft'); await way('shaft', 'corners');
  await click(4000, 1000); await click(5000, 1000); await arcAt('shaft', [5000, 3000], [6000, 2000]);
  await click(4000, 3000); await page.keyboard.press('Enter'); await settled();
  let S = await shafts();
  ok(S.length === 1 && S[0].points.length > 20, 'shaft with an arc made', S.map((s) => s.points.length));
  await undo();
  await tool('shaft'); await way('shaft', 'rectangle'); await click(5000, 1000); await click(6000, 2000); await settled();
  await pick(5500, 1000);
  await drag([5500, 1000], [5500, 600], { mods: ['Control'] });
  S = await shafts();
  ok(S[0].points.length === 5, 'Ctrl-drag adds a corner to a shaft', S[0].points);
  await click(5500, 600); await page.keyboard.press('Delete'); await settled();
  S = await shafts();
  ok(S[0].points.length === 4, 'Delete removes it', [S[0].points, await status()]);
  await pick(5500, 1000);
  await page.check('[data-mp-pin], [data-mp-pinned]', { timeout: 4000 }).catch(async () => { await page.getByLabel('Pinned').check({ timeout: 4000 }).catch((e) => console.log('    no pin box: ' + e.message.split('\n')[0])); });
  await settled();
  await pick(5500, 1000);
  await drag([6000, 2000], [6500, 2400]);
  S = await shafts();
  ok(near(area(S[0].points), 1e6, 30000) && /pinned/i.test(await status()), 'a pinned shaft is not changed', [area(S[0].points), await status()]);
  await shot('pinned');
  ok(!problems.length, 'no console errors', problems.slice(0, 4));
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); await shot('threw').catch(() => {}); }
finally { await browser.close(); }
console.log(`\ndoc mw1181: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

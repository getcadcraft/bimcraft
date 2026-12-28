#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ceiling-terminals.mjs — the Design checks group "Ceiling air terminals" (ceiling-terminals.js) in the real page, /lab/bimcraft.
 * A room, a gridded ceiling and diffusers are made with the app's own operations; findings, Show, accept in Problems and the limits are worked in the page.
 *   tools/gpu-remote/run.sh --session mw1471 --lab --timeout 600 -- tools/bimcraft-test/browser-ceiling-terminals.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1471');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const issues = [];
const browser = await launch({ webgl: true });
let page;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 60000 });
const settled = async () => { await quiet(); await page.waitForTimeout(300); await quiet(); };
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const watch = () => {
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) issues.push('console: ' + m.text()); });
  page.on('pageerror', (e) => issues.push('pageerror: ' + e.message));
};
/** Run one of the app's own operations: body is the source of a function (M, level, A) → op. M = the modules by short name. */
async function commit(body) {
  const r = await page.evaluate(async (src) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /bimcraft\/dev\/res-ui\.js/.test(n));
    const dir = url.slice(0, url.lastIndexOf('/') + 1);
    const load = (f) => import(dir + f);
    const M = { OPS: await load('model-ops.js'), MM: await load('mep-model.js'), CL: await load('model-columns.js'), EQ: await load('mep/equipment.js'), GF: await load('room-grid-fill.js') };
    const A = window.bimcraftRes.api;
    try { await A.commit((0, eval)('(' + src + ')')(M, A.level().guid, A), { label: 'test', verb: 'test' }); return null; } catch (e) { return String(e.message || e); }
  }, body);
  await settled();
  if (r) throw new Error('commit: ' + r);
}
async function fresh(ctx) {
  page = await ctx.newPage(); watch();
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.designlimits'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Ceiling'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
}

const CG = '1Ceil1000000000000000a';
const room = () => commit(`(M, L) => M.OPS.drawWalls({ storey: L, segs: [[[0, 0], [6000, 0]], [[6000, 0], [6000, 4000]], [[6000, 4000], [0, 4000]], [[0, 4000], [0, 0]]].map(([a, b]) => ({ a, b })), typeKey: 'int-2x4', height: 3000 })`);
const ceiling = () => commit(`(M, L) => M.OPS.placeCeiling({ guid: '${CG}', storey: L, mode: 'outline', points: [[60, 60], [5940, 60], [5940, 3940], [60, 3940]], height: 2700, thickness: 12 })`);
const grid = (pattern) => commit(`(M) => M.OPS.changeDerived('${CG}', { pattern: '${pattern}', gridX: 0, gridY: 0 })`);
/** Place a diffuser; its GlobalId is kept in window.__g[key]. */
const diffuser = (key, x, y, face = 600, neck = 250) => commit(`(M, L) => (ed) => { const r = M.EQ.placeEquipment({ storey: L, kind: 'diffuser', values: { face: ${face}, neck: ${neck} }, x: ${x}, y: ${y}, z: 2700 })(ed); (window.__g ||= {})['${key}'] = [...r.made.keys()][0]; return r; }`);
const move = (key, ch) => commit(`(M) => M.EQ.changeEquipment(window.__g['${key}'], ${JSON.stringify(ch)})`);
const G = '[data-design-group="ceilingterminals"]';
const listed = async () => {
  await page.click('[data-rtab="design"]');
  await page.waitForTimeout(1200);
  await page.waitForSelector(G);
  return page.$$eval(G + ' [data-design-finding]', (l) => l.map((x) => ({ id: x.dataset.designFinding, level: x.dataset.level, title: x.querySelector('strong').textContent, figs: x.querySelector('.bc-design-figs')?.textContent || '' })));
};
const looked = () => page.textContent(G);
const limit = async (k, v) => { await page.evaluate(() => { document.querySelector('[data-design-limits]').open = true; }); await page.fill(`[data-design-limit="${k}"]`, v); await page.press(`[data-design-limit="${k}"]`, 'Enter'); await page.waitForTimeout(900); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addCookies(labCookie());
  await fresh(ctx);
  await room(); await ceiling(); await grid('600x600'); await diffuser('a', 2100, 2100);

  console.log('== 1: a 600 diffuser in the middle of a panel');
  let l = await listed();
  ok(l.length === 0, 'no finding', l);
  ok(/1 terminal\(s\) under 1 ceiling\(s\) with a grid; 0 with no ceiling/.test(await looked()), 'the counted line says 1 terminal', (await looked()).slice(0, 200));

  console.log('== 2: moved 150 sideways');
  await move('a', { x: 2250 });
  l = await listed();
  ok(l.length === 1 && /Diffuser.* lies 150 mm across a grid line/.test(l[0].title) && l[0].level === 'act' && /Reaches over: 150 mm/.test(l[0].figs), 'across a grid line, 150 mm', l);
  await page.click(G + ' [data-design-show]'); await page.waitForTimeout(900);
  const picked = await page.evaluate(() => { const v = window.bimcraftPlan.view, d = v.livingDraw; return { kind: d?.kind, n: d?.points?.length, panel: d?.panel?.length, sel: v.selection?.size ?? v.selection?.length ?? null }; });
  ok(picked.kind === 'area' && picked.n === 4 && picked.panel === 4 && picked.sel >= 1, 'Show picks the diffuser and draws it with its panel', picked);
  await shot('2-across');
  const opts = await page.$$eval('select option', (o) => o.filter((x) => x.textContent === 'Ceiling plan').length);
  if (opts) { await page.selectOption('select:has(option:text-is("Ceiling plan"))', { label: 'Ceiling plan' }); await page.waitForTimeout(900); await shot('2-ceiling-plan'); await page.selectOption('select:has(option:text-is("Ceiling plan"))', { label: 'Floor plan' }); await settled(); }

  console.log('== 8: accept it with a reason');
  await page.click('[data-problems-open]'); await page.waitForTimeout(900);
  const row = page.locator('[data-problem*="ct.across"]').first();
  ok(await row.count() === 1, 'the finding is in Problems', await page.$$eval('[data-problem]', (r) => r.map((x) => x.dataset.problem)));
  await row.locator('[data-problem-accept]').click();
  if (await page.locator('[data-problem-name]').count()) await page.fill('[data-problem-name]', 'Tester');
  await page.fill('[data-problem-reason]', 'linear slot, meant so');
  await page.click('[data-problem-accept-ok]'); await page.waitForTimeout(900);
  await page.click('[data-problems-close]');
  await move('a', { x: 2251 }); await move('a', { x: 2250 });
  await listed();
  await page.click('[data-problems-open]'); await page.waitForTimeout(900);
  await page.locator('[data-problems-accepted]').check(); await page.waitForTimeout(700);
  const acc = await page.$$eval('[data-problem*="ct.across"]', (r) => r.map((x) => x.textContent));
  ok(acc.length === 1 && /linear slot, meant so/.test(acc[0]), 'after a re-run it shows as accepted with the reason', acc);
  await shot('8-accepted');
  await page.locator('[data-problems-accepted]').uncheck(); await page.click('[data-problems-close]');

  console.log('== 3: a 300 diffuser in a panel the edge cuts');
  await move('a', { x: 5550, values: { face: 300, neck: 150 } });
  l = await listed();
  ok(l.length === 1 && /is in a cut panel/.test(l[0].title), 'the cut panel finding', l);

  console.log('== 4: two in one panel');
  await move('a', { x: 2100, values: { face: 600, neck: 250 } });
  await diffuser('b', 2000, 2200, 200, 125);
  l = await listed();
  ok(l.length === 1 && /2 terminals in one panel: .*Diffuser.*, .*Diffuser/.test(l[0].title), 'one finding naming both', l);

  console.log('== 5: a terminal 200 below the ceiling');
  await move('b', { x: 3300, y: 2100, z: 2500 });
  l = await listed();
  ok(l.length === 1 && /is 200 mm below the ceiling/.test(l[0].title), 'the height finding', l);
  await limit('ceilHeight', '300');
  l = await listed();
  ok(l.length === 0, 'with 300 typed in the height tolerance it goes', l);
  await limit('ceilHeight', '');
  await limit('ceilTouch', '900');
  ok(await page.locator('[data-design-limit="ceilTouch"].is-invalid').count() === 1, 'a figure out of range is refused');
  await limit('ceilTouch', '');

  console.log('== 6: the grid removed');
  await grid('');
  l = await listed();
  ok(l.length === 0 && /2 terminal\(s\) under a ceiling with no grid/.test(await looked()), 'no findings, counted as under a ceiling with no grid', (await looked()).slice(0, 300));
  await shot('6-nogrid');

  console.log('== 7: an even grid of diffusers in tile middles (the room fill)');
  await grid('600x600');
  await commit(`(M) => M.EQ.removeEquipment(Object.values(window.__g))`);
  await commit(`(M, L) => (ed) => { const pts = M.GF.fillGrid([[[60, 60], [5940, 60], [5940, 3940], [60, 3940]]], { spacing: 1800, wallGap: 600, itemGap: 100, tileSpec: { u: 600, v: 600, ox: 0, oy: 0, angle: 0 }, cap: 50 }, []).points; window.__n = pts.length; return M.EQ.placeEquipmentMany(pts.map(([x, y]) => ({ storey: L, kind: 'diffuser', x, y, z: 2700 })))(ed); }`);
  const n = await page.evaluate(() => window.__n);
  l = await listed();
  ok(n >= 3 && l.length === 0 && new RegExp(n + ' terminal\\(s\\) under 1 ceiling').test(await looked()), 'no finding for ' + n + ' filled diffusers', { n, l, t: (await looked()).slice(0, 200) });
  await shot('7-fill');
  await page.close();

  ok(issues.length === 0, 'no console or page errors', issues.slice(0, 8));
} catch (e) {
  fail++;
  console.log('  FAIL the run stopped: ' + e.stack.split('\n').slice(0, 4).join(' | '));
  console.log('  issues:', JSON.stringify(issues.slice(0, 8)));
  try { await shot('stopped'); } catch (x) { /* no page */ }
} finally {
  await browser.close();
}
console.log('\n' + pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

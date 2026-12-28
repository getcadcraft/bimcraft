#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-off-drawing.mjs — the Design checks group "Against the drawing" (off-drawing.js) in the real page, /lab/bimcraft.
 * A DXF is turned into walls with the drawing kept under the plan; then walls and columns are moved with the app's own operations.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1226 --lab --timeout 600 -- tools/bimcraft-test/browser-off-drawing.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tmp/mw1226');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const issues = [];
const browser = await launch({ webgl: true });
let page;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(300); await quiet(); };
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const watch = () => {
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) issues.push('console: ' + m.text()); });
  page.on('pageerror', (e) => issues.push('pageerror: ' + e.message));
};
/** A room 6000 x 4000 between center lines, drawn as two faces 200 apart, with a 300 square, a circle and a block for columns. */
function planDxf() {
  const out = [], g = (c, v) => out.push(String(c), String(v));
  const poly = (layer, pts) => { g(0, 'LWPOLYLINE'); g(8, layer); g(90, pts.length); g(70, 1); for (const [x, y] of pts) { g(10, x); g(20, y); } };
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1015'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'BLOCKS'); g(0, 'BLOCK'); g(8, '0'); g(2, 'PEG'); g(70, 0); g(10, 0); g(20, 0); g(30, 0); g(3, 'PEG');
  g(0, 'LINE'); g(8, '0'); g(10, -40); g(20, 0); g(30, 0); g(11, 40); g(21, 0); g(31, 0); g(0, 'ENDBLK'); g(8, '0'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  poly('WALLS', [[-100, -100], [6100, -100], [6100, 4100], [-100, 4100]]);
  poly('WALLS', [[100, 100], [5900, 100], [5900, 3900], [100, 3900]]);
  poly('COLS', [[1500, 1500], [1800, 1500], [1800, 1800], [1500, 1800]]);
  g(0, 'CIRCLE'); g(8, 'COLS'); g(10, 3000); g(20, 1650); g(30, 0); g(40, 200);
  g(0, 'INSERT'); g(8, 'COLS'); g(2, 'PEG'); g(10, 4500); g(20, 1650); g(30, 0);
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\n') + '\n';
}
/** Run one of the app's own operations: body is the source of a function (M, levels) → op. */
async function commit(body) {
  await page.evaluate(async (src) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /bimcraft\/dev\/res-ui\.js/.test(n));
    const dir = url.slice(0, url.lastIndexOf('/') + 1);
    const load = (f) => import(dir + f);
    const M = { OPS: await load('model-ops.js'), MC: await load('model-columns.js') };
    const A = window.bimcraftRes.api;
    await A.commit((0, eval)('(' + src + ')')(M, window.bimcraftPlan.state.data.levels), { label: 'test', verb: 'test' });
  }, body);
  await settled();
}
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ guid: w.guid, a: w.a, b: w.b, t: w.t })));
/** The group as it stands, read fresh. */
async function listed() {
  await page.click('[data-rtab="design"]');
  await page.waitForTimeout(1300);   // the tab reads the model again after an edit
  await page.waitForSelector('[data-design-group="offdrawing"]');
  return page.$eval('[data-design-group="offdrawing"]', (g) => ({ head: g.querySelector('h3').textContent, count: g.querySelector('[data-offdrawing-count]')?.textContent || '', skipped: g.querySelector('[data-offdrawing-skipped]')?.textContent || '', see: g.querySelector('[data-design-notseen]')?.textContent || '',
    list: [...g.querySelectorAll('[data-design-finding]')].map((x) => ({ id: x.dataset.designFinding, level: x.dataset.level, title: x.querySelector('strong').textContent, figs: x.querySelector('.bc-design-figs')?.textContent || '' })) }));
}
const openLimits = () => page.evaluate(() => { document.querySelector('[data-design-limits]').open = true; });
const typeFig = async (k, v) => { await openLimits(); await page.fill('[data-offdrawing-limit="' + k + '"]', v); await page.press('[data-offdrawing-limit="' + k + '"]', 'Enter'); await settled(); };
const problemsNow = async () => { await page.waitForTimeout(2600); return page.evaluate(() => (window.ccProblems?.store?.list({ accepted: 'show' }) || []).filter((p) => String(p.code).startsWith('design.offdrawing')).map((p) => p.text)); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); const v = JSON.parse(localStorage.getItem('bimcraft.settings') || '{}') || {}; if (!v.dwgStart) { v.dwgStart = '2d'; localStorage.setItem('bimcraft.settings', JSON.stringify(v)); } } catch (e) { /* */ } });
  page = await ctx.newPage(); watch();
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.designlimits'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Against'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();

  console.log('== 1: walls made from the drawing, untouched');
  await page.evaluate(() => window.bimcraftTrace.open());
  await page.setInputFiles('[data-trace-file]', { name: 'plan.dxf', mimeType: 'application/dxf', buffer: Buffer.from(planDxf()) });
  await page.waitForSelector('[data-trace-dialog][open] [data-trace-make]:not([disabled])');
  ok(await page.isChecked('[data-trace-layer="WALLS"]') && !(await page.isChecked('[data-trace-layer="COLS"]')), 'the wall layer is ticked, the column layer is not');
  await page.selectOption('[data-trace-where]', 'own');
  await page.click('[data-trace-make]'); await settled();
  let w = await walls();
  ok(w.length === 4 && w.every((x) => Math.abs(x.t - 200) < 1), 'four walls 200 thick from the two faces', w);
  let l = await listed();
  ok(l.list.length === 0 && /4 wall\(s\) and 0 column\(s\) on 1 level/.test(l.count) && !l.skipped, 'nothing listed; the count line says 4 walls on 1 level', l);
  await shot('1-untouched');

  console.log('== 4: columns on the square, the circle and the block');
  await commit(`(M, L) => M.MC.placeColumns({ storey: L[0].guid, points: [[1650, 1650], [3000, 1650], [4500, 1650]], width: 300, depth: 300 })`);
  l = await listed();
  ok(l.list.length === 0 && /3 column\(s\)/.test(l.count), 'on their marks: nothing listed, 3 columns compared', l);
  await commit(`(M, L) => M.MC.placeColumns({ storey: L[0].guid, points: [[1650, 2560], [3060, 1650], [4500, 1710]], width: 300, depth: 300 })`);
  l = await listed();
  const cols = l.list.filter((x) => /columnoff|columnnomark/.test(x.id));
  ok(cols.filter((x) => /is 60 mm off the drawing, toward the right side/.test(x.title)).length === 1 && cols.filter((x) => /is 60 mm off the drawing, toward the top side/.test(x.title)).length === 1, '60 mm off the circle and off the block: listed with the distance and side', l);
  ok(cols.some((x) => /no mark of the drawing near this column/.test(x.title)), 'a column with no mark within 600 mm says so', l);
  await shot('4-columns');
  await page.keyboard.press('Control+z'); await settled();
  await commit(`(M, L) => M.MC.placeColumns({ storey: L[0].guid, points: [[1710, 1650]], width: 300, depth: 300 })`);
  l = await listed();
  ok(l.list.length === 1 && /is 60 mm off the drawing, toward the right side/.test(l.list[0].title), '60 mm off the middle of the square: listed', l);
  await page.keyboard.press('Control+z'); await settled();
  ok((await listed()).list.length === 0, 'undone: nothing listed');

  console.log('== 2: one wall 80 mm sideways');
  w = await walls();
  const bottom = w.find((x) => Math.abs(x.a[1]) < 1 && Math.abs(x.b[1]) < 1);
  ok(!!bottom, 'the bottom wall found', w);
  await commit(`(M) => M.OPS.changeWall(${JSON.stringify(bottom.guid)}, { a: [${bottom.a[0]}, 80], b: [${bottom.b[0]}, 80] })`);
  l = await listed();
  ok(l.list.length === 1 && l.list[0].level === 'look' && /^Wall .* is 80 mm off the drawing, toward the top side$/.test(l.list[0].title) && /80/.test(l.list[0].figs), 'one finding: 80 mm off, toward the top side', l);
  const cam = () => page.evaluate(() => { const c = window.bimcraftRes.api.host.viewer()?.camera; return c ? [c.position.x, c.position.y, c.position.z] : null; });
  const before = await cam();
  await page.click('[data-design-group="offdrawing"] [data-design-show]'); await page.waitForTimeout(2000);
  const said = await page.textContent('[data-status]');
  const sel = await page.evaluate(() => window.bimcraftDesignUi.selected());
  const after = await cam();
  ok(sel.length === 1 && sel[0] === bottom.guid, 'Show selects the wall (' + said + ')', [sel, said]);
  ok(before && after && before.some((v, i) => Math.abs(v - after[i]) > 1e-3), 'and the view moves to it', [before, after]);
  await shot('2-wall-shown');
  let p = await problemsNow();
  ok(p.length === 1 && /is 80 mm off the drawing/.test(p[0]), 'the same finding is in Problems', p);

  console.log('== 5: tolerance, saved with the project');
  await typeFig('tol', '100 mm');
  ok((await listed()).list.length === 0, 'tolerance 100: the finding clears');
  await typeFig('share', '200');
  ok(/between/i.test(await page.textContent('[data-offdrawing-limit-from="share"]')), 'a share out of range is refused and said');
  const b64 = await page.evaluate(() => { const b = window.bimcraftRes.api.ed().save(); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); });
  const saved = path.join(OUT, 'against.ifc');
  fs.writeFileSync(saved, Buffer.from(b64, 'base64'));
  await openLimits(); await page.click('[data-design-limits-reset]'); await settled();
  ok((await listed()).list.length === 1, 'Use the starting figures: listed again');

  console.log('== 3: a wall where the drawing has no line');
  await commit(`(M, L) => M.OPS.drawWalls({ storey: L[0].guid, segs: [{ a: [500, 2800], b: [2500, 2800] }], typeKey: 'int-2x4', height: 2700 })`);
  l = await listed();
  ok(l.list.length === 2 && l.list.some((x) => /wallnoline/.test(x.id) && /no line of the drawing near this wall/.test(x.title)), 'the free wall: no line of the drawing near it', l);
  await shot('3-noline');

  console.log('== 7: a wall with one face on a drawn line');
  await commit(`(M, L) => M.OPS.drawWalls({ storey: L[0].guid, segs: [{ a: [2000, 3842.85], b: [5000, 3842.85] }], typeKey: 'int-2x4', height: 2700 })`);
  l = await listed();
  ok((await walls()).length === 6 && l.list.length === 2 && /6 wall\(s\)/.test(l.count), 'its face lies on the line: compared and not listed', l);
  await page.keyboard.press('Control+z'); await settled();

  console.log('== 6: a level with no drawing, and a hidden drawing');
  await commit(`(M, L) => M.OPS.drawWalls({ storey: L[1].guid, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: 'int-2x4', height: 2700 })`);
  l = await listed();
  ok(l.list.length === 2 && /1 level\(s\) with no drawing shown under them were skipped \(1 wall/.test(l.skipped), 'Level 2 is skipped and the count line says so', l);
  await shot('6-skipped');
  const toggle = () => page.evaluate(() => { const b = document.querySelector('[data-pb-drawingshow]'); if (!b) return false; b.click(); return true; });
  const had = await toggle();
  await page.waitForTimeout(1500);
  l = await listed();
  ok(had && l.list.length === 0 && /2 level\(s\)/.test(l.skipped), 'the drawing hidden in the Project Browser: it does not count', [had, l]);
  await toggle(); await page.waitForTimeout(1500);
  ok((await listed()).list.length === 2, 'shown again: listed again');

  console.log('== 5b: reopen the saved file; help');
  await page.close();
  page = await ctx.newPage(); watch();
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.setInputFiles('[data-file]', saved);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 60000 });
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(800);
  l = await listed(); await openLimits();
  const back = await page.inputValue('[data-offdrawing-limit="tol"]');
  ok(/100/.test(back) && l.list.length === 0 && /4 wall\(s\) and 3 column/.test(l.count), 'the tolerance is back after reopening (' + back + ') and applies', [back, l]);
  await shot('5-reopened');
  await page.click('[data-design-help]'); await page.waitForTimeout(2000);
  ok(await page.evaluate(() => /Against the drawing/.test(document.body.textContent) && /When a wall passes/.test(document.body.textContent)), 'the help topic opens with the section');
  await shot('7-help');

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

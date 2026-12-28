#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-grid-head-jog.mjs — MW.1248 in the real page, /lab: grid lines 1, 2, 3 at 6000 mm and a line 2.1 at 300 mm from line 2. At 1:100
 * the head of 2.1 is moved aside on a 45 degree piece, at 1:20 none is; the dimension 2 to 2.1 reads 300; the grid's check box puts
 * the heads back; the sheet, the plan PDF and DXF show what the plan shows; saved as IFC and opened again the setting is kept.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1248 --lab --timeout 600 -- tools/bimcraft-test/browser-grid-head-jog.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, labCookie, BASE, remote, machine } from '../gpu-remote/browser.mjs';

const SHOTS = process.env.CC_SHOTS || path.resolve('tmp/mw1248');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n, clip) => page.screenshot({ path: path.join(SHOTS, n + '.png'), ...(clip ? { clip } : {}) });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(400); await quiet(); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
const tool = async (menu, name) => { if (menu && !(await page.isVisible(`[data-mtool="${name}"]`))) await page.click(`[${menu}] > summary`); await page.click(`[data-mtool="${name}"]`); await settled(); };
const axes = () => page.evaluate(() => (window.bimcraftGrids.state.grids.find((g) => g.own)?.axes || []).filter((x) => /\d/.test(x.tag)).map((x) => ({ tag: x.tag, a: x.a, b: x.b })).sort((p, q) => p.a[0] - q.a[0]));
const places = () => page.evaluate(() => { const G = window.bimcraftPlan.view.gridPlaces; return G ? G.list.map((q, i) => ({ tag: G.grids[i].tag, start: q.start, end: q.end, a: q.a, b: q.b })) : []; });
const moved = async () => (await places()).filter((q) => q.start || q.end).map((q) => q.tag).join();
const download = async (click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click()]); const p = path.join(os.tmpdir(), 'mw1248-' + Date.now() + '-' + d.suggestedFilename()); await d.saveAs(p); return { name: d.suggestedFilename(), file: p, text: fs.readFileSync(p, 'latin1') }; };
const setScale = async (label) => {
  if (!(await page.isVisible('[data-pb-range]'))) await page.evaluate(() => document.querySelector('[data-pb-range]').closest('details')?.setAttribute('open', ''));
  await page.evaluate(() => document.querySelector('[data-pb-range]').click());
  await page.waitForSelector('[data-pv-dialog] [data-pv-scale]');
  const tag = await page.$eval('[data-pv-dialog] [data-pv-scale]', (e) => e.tagName);
  if (tag === 'SELECT') await page.selectOption('[data-pv-dialog] [data-pv-scale]', await page.$eval('[data-pv-dialog] [data-pv-scale]', (e, l) => [...e.options].find((o) => o.textContent.trim() === l || o.value === l.split(':')[1])?.value, label));
  else await page.fill('[data-pv-dialog] [data-pv-scale]', label);
  await page.click('[data-pv-dialog] [data-pv-ok]'); await settled();
};
/** 45 degree pieces among a PDF's two-point paths. */
const pdfSlants = (t) => [...t.matchAll(/^([\d.-]+) ([\d.-]+) m\n([\d.-]+) ([\d.-]+) l$/gm)].filter((m) => { const dx = Math.abs(m[3] - m[1]), dy = Math.abs(m[4] - m[2]); return dx > 9 && Math.abs(dx - dy) < 0.05; }).length;   // over 9 pt: not a dimension's tick
/** 45 degree LINE entities on the grid layer of an ASCII DXF. */
const dxfSlants = (t) => {
  const L = t.split(/\r?\n/).map((s) => s.trim()); let n = 0, e = null;
  const done = () => { if (e?.type === 'LINE' && e.layer === 'A-GRID') { const dx = Math.abs(e[11] - e[10]), dy = Math.abs(e[21] - e[20]); if (dx > 1 && Math.abs(dx - dy) < 0.01) n++; } };
  for (let i = 0; i + 1 < L.length; i += 2) { const c = Number(L[i]), v = L[i + 1]; if (c === 0) { done(); e = { type: v }; } else if (e && c === 8) e.layer = v; else if (e && [10, 20, 11, 21].includes(c)) e[c] = Number(v); }
  done(); return n;
};
const planPdf = async () => (await download(() => page.click('[data-model-print]'))).text;
const planDxf = async () => {
  await page.click('[data-model-cad]');
  await page.waitForSelector('dialog[open] select', { timeout: 20000 });
  return (await download(() => page.evaluate(() => { const dlg = [...document.querySelectorAll('dialog[open]')].pop(); const s = dlg.querySelector('select'); const o = [...s.options].find((o) => /dxf/i.test(o.value)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } (dlg.querySelector('[data-cad-ok]') || dlg.querySelector('.btn-plot')).click(); }))).text;
};
const sheetSlants = async () => {
  await page.click('[data-res-sheetsopen]').catch(async () => { await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click()); });
  await page.waitForSelector('[data-res-sheets-dlg][open] [data-res-shview] svg', { timeout: 120000 });
  await page.waitForTimeout(800);
  const n = await page.evaluate(() => [...document.querySelectorAll('[data-res-shview] svg polyline, [data-res-shview] svg line')].filter((p) => {
    const q = p.tagName === 'line' ? [[p.x1.baseVal.value, p.y1.baseVal.value], [p.x2.baseVal.value, p.y2.baseVal.value]] : p.getAttribute('points').trim().split(/\s+/).map((s) => s.split(',').map(Number));
    if (q.length !== 2) return false;
    const dx = Math.abs(q[1][0] - q[0][0]), dy = Math.abs(q[1][1] - q[0][1]); return dx > 3 && Math.abs(dx - dy) < 0.02;   // over 3 mm: not a dimension's tick
  }).length);
  await shot('sheet-' + n);
  await page.click('[data-res-shclose]'); await settled();
  return n;
};
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  console.log('   ' + await machine(page));
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Grid heads'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);

  console.log('== lines 1, 2, 2.1, 3');
  await tool('data-res-tools', 'grid');
  await page.click('[data-grid-place]'); await page.waitForSelector('[data-grid-dialog]');
  await page.fill('[data-gp-nu]', '4'); await page.fill('[data-gp-su]', '6000 mm; 300 mm; 5700 mm'); await page.fill('[data-gp-nv]', '0'); await page.fill('[data-gp-extend]', '5000 mm');
  await page.click('[data-gp-ok]');
  await planClick(0, 0);
  await shot('0-placed');
  await page.click('[data-mtool="select"]'); await settled();
  let A = await axes();
  ok(A.length === 4, 'four lines placed', A);
  const x0 = A[0].a[0], Y = (A[0].a[1] + A[0].b[1]) / 2;
  const pickLine = async (tag) => { await page.evaluate((tag) => { const api = window.bimcraftGrids.api, x = window.bimcraftGrids.state.grids.find((g) => g.own).axes.find((q) => q.tag === tag); api.host.select([api.kb() + x.axisId]); }, tag); await settled(); };   // 300 mm apart is too close to click apart at this zoom
  const rename = async (i, tag) => { await pickLine((await axes())[i].tag); await page.waitForSelector('[data-mp-gridtag]'); await page.fill('[data-mp-gridtag]', tag); await page.press('[data-mp-gridtag]', 'Enter'); await settled(); await page.keyboard.press('Escape'); await settled(); };
  await rename(2, '2.1'); await rename(3, '3');
  A = await axes();
  ok(A.map((x) => x.tag).join() === '1,2,2.1,3' && Math.abs(A[2].a[0] - A[1].a[0] - 300) < 0.5, 'named 1, 2, 2.1, 3; 2.1 is 300 mm from 2', A);
  const before = JSON.stringify(A);

  console.log('== 1:100');
  await setScale('1:100');
  await page.evaluate(() => window.bimcraftPlan.view.fit()); await page.waitForTimeout(400);
  let P = await places();
  const p21 = P.find((q) => q.tag === '2.1');
  ok(await moved() === '2.1' && p21.start && p21.end, 'only 2.1 is moved, at both ends', P);
  ok(p21 && Math.abs(Math.abs(p21.end[0] - p21.b[0]) - 500) < 1 && Math.abs(Math.abs(p21.end[1] - p21.b[1]) - 500) < 1 && Math.abs(p21.b[1] - A[2].b[1]) < 0.5, 'its line ends where it did; a 45 degree piece carries the head 500 mm aside', p21);
  await shot('1-plan-1to100');
  for (const [name, p] of [['head-end', p21.end], ['head-start', p21.start]]) { const [px, py] = await at(p[0] - 500, p[1]); await shot('1b-' + name, { x: Math.max(0, px - 90), y: Math.max(0, py - 60), width: 180, height: 120 }); }
  const sh100 = await sheetSlants();
  ok(sh100 === 2, 'sheet: two angled pieces', sh100);
  const pdfOn = await planPdf(), dxfOn = await planDxf();
  ok(pdfSlants(pdfOn) === 2, 'plan PDF: two angled pieces', pdfSlants(pdfOn));
  ok(dxfSlants(dxfOn) === 2, 'plan DXF: two angled pieces', dxfSlants(dxfOn));

  console.log('== 1:20');
  await setScale('1:20');
  await page.evaluate(() => window.bimcraftPlan.view.fit()); await page.waitForTimeout(400);
  ok(await moved() === '', 'none is moved', await places());
  await shot('2-plan-1to20');
  await setScale('1:100');
  await page.evaluate(() => window.bimcraftPlan.view.fit()); await page.waitForTimeout(400);

  console.log('== a dimension from 2 to 2.1');
  await tool('data-annot-tools', 'wallDimension');
  await planClick(A[1].a[0], Y - 1500); await planClick(A[2].a[0], Y - 1500); await planClick(A[2].a[0] + 1500, Y - 2500);
  const dim = () => page.evaluate(() => (window.bimcraftPlan.view.scene.dims || []).map((d) => ({ text: d.text, a: d.a, b: d.b })));
  const d1 = await dim();
  ok(d1.length === 1 && Number(String(d1[0].text).replace(/[^\d.]/g, '')) === 300 && Math.abs(Math.abs(d1[0].b[0] - d1[0].a[0]) - 300) < 0.5, 'it reads 300, from line to line', d1);
  await shot('3-dimension');

  console.log('== the check box');
  await page.click('[data-mtool="select"]'); await settled();
  const pick = (await places()).find((q) => q.tag === '2.1');
  await planClick(pick.end[0], pick.end[1] + 350);
  await page.waitForSelector('[data-mp-gridjog]', { timeout: 8000 }).catch(() => {});
  ok(await page.inputValue('[data-mp-gridtag]').catch(() => '') === '2.1', 'a click on the moved head picks line 2.1');
  ok(await page.isChecked('[data-mp-gridjog]').catch(() => false), 'Move crowded heads apart is ticked');
  await shot('4-properties');
  await page.click('[data-mp-gridjog]'); await settled();
  ok(await moved() === '', 'unticked: the heads are on each other as before', await places());
  ok(JSON.stringify(await axes()) === before && JSON.stringify(await dim()) === JSON.stringify(d1), 'lines and dimension unchanged');
  await shot('5-plan-off');
  const shOff = await sheetSlants(), pdfOff = await planPdf(), dxfOff = await planDxf();
  ok(shOff === 0 && pdfSlants(pdfOff) === 0 && dxfSlants(dxfOff) === 0, 'sheet, PDF and DXF: no angled pieces', [shOff, pdfSlants(pdfOff), dxfSlants(dxfOff)]);

  console.log('== saved as IFC and opened again, with the box unticked');
  const saved = await download(() => page.evaluate(() => document.querySelector('[data-save]').click()));
  ok(/JogHeads/.test(saved.text), 'the IFC keeps JogHeads', saved.name);
  await page.click('[data-mtool="select"]'); await settled();
  await page.keyboard.press('Control+z'); await settled();
  ok(await moved() === '2.1', 'one undo step: the head is moved again', await places());
  const savedOn = await download(() => page.evaluate(() => document.querySelector('[data-save]').click()));
  ok(!/JogHeads/.test(savedOn.text), 'with it on, nothing extra is written');
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', saved.file);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(async () => console.log('   status: ' + await page.textContent('[data-status]')));
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.waitForTimeout(1000); await settled();
  await page.waitForFunction(() => window.bimcraftGrids?.state.grids.some((g) => g.own && g.jog === false), null, { timeout: 90000 }).catch(() => {});
  A = await axes();
  ok(await page.evaluate(() => window.bimcraftGrids.state.grids.find((g) => g.own)?.jog) === false, 'opened again: still off');
  ok(A.map((x) => x.tag).join() === '1,2,2.1,3' && A.every((x, i) => Math.abs(x.a[0] - JSON.parse(before)[i].a[0]) < 0.01 && Math.abs(x.b[1] - JSON.parse(before)[i].b[1]) < 0.01), 'and the grid lines are where they were', A);
  const real = problems.filter((m) => !/status of 429/.test(m));
  ok(real.length === 0, 'no console errors', real.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL ' + e.message.slice(0, 700)); console.log(problems.slice(0, 5)); await shot('zz-error').catch(() => {}); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

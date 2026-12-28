#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lane: browser
// time-limit: 300
/**
 * browser-inline-slide.mjs — s-3355 in the real /lab/bimcraft page: a valve dropped on a pipe from the catalog, then slid along
 * it by its 3D grip and by the Distance from first end field; refused on the elbow; Undo; the assistant tools in the window.
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const SHOTS = 'tmp/shots/s3355-slide';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && x ? ' - ' + x : '')); };
const browser = await launch({ webgl: true });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, valves: r.valves.map((v) => v.kind + '@' + v.s), parts: r.parts.length })));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.click('[data-empty] [data-new]');
  await page.fill('[data-new-name]', 'Slide');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 90000 });
  await settled();
  // the pipe, with the plan's own Pipe tool
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.fitted = true; pv.scale = 0.06; pv.cx = -500; pv.cy = 2000; pv.render(); });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const d = page.locator('[data-res-tools]');
  if (!(await d.evaluate((e) => e.open))) await page.click('[data-res-tools] summary');
  await page.click('[data-mtool="pipe"]');
  for (const [x, y] of [[0, 1000], [5000, 1000], [5000, 4000]]) { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); }
  await page.keyboard.press('Enter'); await settled();
  await page.keyboard.press('Escape');
  let R = await runs();
  ok(R.length === 1, 'a pipe with a turn is drawn', JSON.stringify(R));
  await page.evaluate(() => { const A = window.bimcraftMep.api; A.setTool('select'); });
  await page.evaluate((guid) => window.bimcraftMep.api.host.viewer() && guid, R[0].guid);
  // drag a gate valve from the visual catalog onto it
  await page.evaluate(() => window.bimcraftCatalog.toggle(true, 'valves'));
  const card = await page.locator('[data-mcat-item="in:gate"], [data-mcat-item$="gate"]').first().boundingBox();
  const mid = await page.evaluate(() => { const r = window.bimcraftMep.state.runs[0]; console.log('pts ' + JSON.stringify(r.points)); return [r.points[0][0] + (r.points[1][0] - r.points[0][0]) * 0.3, r.points[0][1] + (r.points[1][1] - r.points[0][1]) * 0.3, JSON.stringify(r.points)]; });
  console.log('       points ' + mid[2]);
  const [tx, ty] = await at(mid[0], mid[1]);
  console.log('       card ' + JSON.stringify(card) + ' target ' + Math.round(tx) + ',' + Math.round(ty) + ' over ' + await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.outerHTML.slice(0, 120) + ' | panel ' + JSON.stringify(document.querySelector('[data-mcat]')?.getBoundingClientRect()); }, [tx, ty]));
  await page.mouse.move(card.x + card.width / 2, card.y + card.height - 8); await page.mouse.down(); await page.mouse.move(tx, ty, { steps: 8 }); await page.mouse.up(); await settled();
  R = await runs();
  console.log('       status: ' + await page.evaluate(() => document.querySelector('[data-status]')?.textContent));
  ok(R[0].valves.length === 1 && R[0].valves[0].startsWith('gate@'), 'a gate valve dragged from the catalog cuts into the pipe', JSON.stringify(R));
  await page.evaluate(() => window.bimcraftCatalog.toggle(false));
  // a person picks the run: a click on the pipe in the plan
  const pick = async () => { const p = await page.evaluate(() => window.bimcraftMep.state.runs[0].points); const [cx, cy] = await at(p[0][0] + (p[1][0] - p[0][0]) * 0.75, p[0][1]); await page.mouse.click(cx, cy); await page.waitForTimeout(500); };
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.bimcraftMep.api.setTool('select'));
  await pick();
  const field = page.locator('[data-mp-mepvalveat]').first();
  await field.waitFor({ state: 'attached', timeout: 30000 }).catch(() => {});
  const where = await page.evaluate(() => { const f = document.querySelector('[data-mp-mepvalveat]'); const chain = []; for (let e = f; e && e !== document.body; e = e.parentElement) if (!e.offsetParent || e.tagName === 'DETAILS') chain.push(e.tagName + '.' + e.className + (e.hidden ? ' hidden' : '') + (e.open === false ? ' closed' : '')); return { found: !!f, chain: chain.slice(0, 6), props: !!document.querySelector('[data-mp-mepdelvalve]'), sel: window.bimcraftMep.api.selectedKeys().length, tool: window.bimcraftMep.api.S.tool }; });
  console.log('       field ' + JSON.stringify(where));
  await page.screenshot({ path: SHOTS + '/00-picked.png' });
  ok(await field.isVisible(), 'the picked run shows Distance from first end');
  await field.fill('3000 mm'); await field.press('Enter'); await settled();
  R = await runs();
  ok(R[0].valves[0] === 'gate@3000', 'typing 3000 mm slides the valve there', JSON.stringify(R));
  await page.screenshot({ path: SHOTS + '/01-typed.png' });
  await pick(); await field.waitFor();
  await field.fill('5000 mm'); await field.press('Enter'); await settled(); await page.waitForTimeout(600);
  const status = await page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  R = await runs();
  ok(R[0].valves[0] === 'gate@3000', 'on the elbow it is refused and stays', JSON.stringify(R) + ' ' + status);
  console.log('       status: ' + status.slice(0, 200));
  // the 3D grip, with the mouse
  await pick(); await page.waitForTimeout(400);
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.bimcraftMep.api.host.viewer().view('iso')); await page.waitForTimeout(1500);
  const grip = await page.evaluate(() => window.bimcraftPipes3d.gripList()?.find((g) => g.k === 'i'));
  ok(!!grip, 'the picked run has a grip for the valve');
  const px = (p) => page.evaluate((p) => window.bimcraftMep.api.host.view3d().project(p), p);
  if (grip) {
    const z = await page.evaluate(() => { const A = window.bimcraftMep.api; return A.S.data.levels.find((l) => l.id === A.S.level).elevation + window.bimcraftMep.state.runs[0].points[0][2]; });
    const a = await px(grip.p), b = await px([1000, 1000, z]);
    console.log('       pts ' + JSON.stringify(await page.evaluate(() => window.bimcraftMep.state.runs[0].verts)) + ' grip ' + JSON.stringify(grip.p) + ' a ' + JSON.stringify(a) + ' b ' + JSON.stringify(b));
    await page.screenshot({ path: SHOTS + '/02-grips.png' });
    await page.mouse.move(a.x, a.y, { steps: 3 }); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 10 });
    await page.screenshot({ path: SHOTS + '/03-drag.png' });
    console.log('       tag ' + await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.children.length && /valve at/i.test(e.textContent) && e.offsetParent).map((e) => e.textContent).join(' | ')));
    await page.mouse.up(); await settled(); await page.waitForTimeout(800);
    R = await runs();
    const s = Number(R[0].valves[0].split('@')[1]);
    ok(Math.abs(s - 1000) <= 150, 'dragging the grip slides the valve to the place under the pointer', JSON.stringify(R));
    await page.screenshot({ path: SHOTS + '/04-dropped.png' });
    await page.keyboard.press('Control+z'); await settled(); await page.waitForTimeout(800);
    R = await runs();
    ok(R[0].valves[0] === 'gate@3000', 'one Undo puts it back', JSON.stringify(R));
  }
  // the assistant tools, in the window
  const call = (name, args) => page.evaluate(async ([n, a]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: n, arguments: a } }, 'my-script'), [name, args]);
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read', 'edit'] }));
  const l = await call('mep_inline_list', {});
  const run = l.result?.structuredContent?.runs?.[0];
  ok(run?.inline?.length === 1, 'mep_inline_list in the window', JSON.stringify(l).slice(0, 300));
  const m = await call('mep_inline_change', { run: run?.run, index: 0, action: 'move', at_mm: 2000 });
  await settled();
  R = await runs();
  ok(R[0].valves[0] === 'gate@2000', 'mep_inline_change slides it', JSON.stringify(m).slice(0, 300));
  ok(!problems.length, 'no errors on the page', problems.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'ran to the end', e.stack); } finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

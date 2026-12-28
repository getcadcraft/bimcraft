#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-bim-tray-mw1797.mjs — MW.1797 in the real /lab/bimcraft page: the Cable tray button. A run with a rise drawn in the 3D view,
 * a corner dragged by its grip, a run drawn in the plan, Duct back to the air system, save as IFC and reopen.
 *   tools/gpu-remote/run.sh --session mw1797 --lab --timeout 280 -- tools/bimcraft-test/browser-bim-tray-mw1797.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/mw1797-tray');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const t0 = Date.now();
// ip=<this lab's server> spki=<its test certificate's key hash>: for when the public name points elsewhere
const arg = (n) => process.argv.find((x) => x.startsWith(n + '='))?.slice(n.length + 1), ip = arg('ip'), spki = arg('spki');
const browser = await launch({ webgl: true, ...(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, ...(spki ? ['--ignore-certificate-errors-spki-list=' + spki] : [])] } : {}) });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cadcraft.tour', 'skipped'); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch {} });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const press = async (sel) => { const d = page.locator('[data-res-tools]'); if (!(await d.evaluate((e) => e.open).catch(() => true))) await page.click('[data-res-tools] summary'); await page.click(sel); await page.waitForTimeout(250); };
  const state = () => page.evaluate(() => { const S = window.bimcraftMep.state, A = window.bimcraftMep.api, d = S.duct; return { tool: A.S.tool, system: d.system, shape: d.shape, w: d.w, h: d.h, pts: S.pts.length, hint: document.querySelector('[data-model-hint]')?.textContent || '', tray: document.querySelector('[data-mep-tray]')?.getAttribute('aria-pressed'), duct: document.querySelector('[data-mtool="duct"]')?.getAttribute('aria-pressed') }; });
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, system: r.system, shape: r.shape, w: r.w, h: r.h, points: r.points.map((q) => q.map(Math.round)) })));
  const px3 = (x, y, z) => page.evaluate(([x, y, z]) => { const A = window.bimcraftMep.api, V = A.host.view3d(); const e0 = A.S.data.levels.find((l) => l.id === A.S.level).elevation; return V.project([x, y, e0 + z]); }, [x, y, z]);
  const move3 = async (x, y, z) => { const p = await px3(x, y, z); await page.mouse.move(p.x, p.y, { steps: 3 }); return p; };
  const click3 = async (x, y, z) => { const p = await move3(x, y, z); await page.mouse.click(p.x, p.y); await page.waitForTimeout(200); };
  const planClick = async (x, y) => { const [px, py] = await page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await page.waitForTimeout(200); };

  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Tray');
  await page.fill('[data-new-levels]', '2');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  console.log('       ' + (await machine(page)));

  console.log('== the Cable tray button');
  await press('[data-mep-tray]');
  let s = await state();
  ok(s.tool === 'duct' && s.system === 'tray' && s.shape === 'rect' && s.w === 300 && s.h === 60, 'Duct tool, system tray, 300 x 60', JSON.stringify(s));
  ok(s.tray === 'true' && s.duct === 'false', 'the Cable tray button is the active one', JSON.stringify([s.tray, s.duct]));
  ok(/cable tray starts/.test(s.hint), 'the hint says tray: ' + s.hint);

  console.log('== draw in the plan');
  await page.click('[data-model-layout="plan"]').catch(() => {}); await page.waitForTimeout(900);
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.resize(); pv.fitted = true; const r = pv.canvas.getBoundingClientRect(); pv.scale = 0.08; pv.cx = 3000 - (900 - r.left - pv.w / 2) / pv.scale; pv.cy = 5000; pv.render(); });
  await planClick(1000, 4000);
  s = await state();
  ok(s.pts === 1 && /ends the tray/.test(s.hint), 'after the first point: ' + s.hint, JSON.stringify(s));
  await planClick(5000, 4000);
  await planClick(5000, 6000);
  await page.keyboard.press('Enter'); await settled();
  let R = await runs();
  ok(R.length === 1 && R[0].system === 'tray' && R[0].w === 300 && R[0].h === 60 && R[0].points.length === 3, 'a tray drawn in the plan', JSON.stringify(R));
  await shot('01-tray-plan');
  // one part of the run picked (as a click does): the Properties panel shows the run's own block
  await press('[data-mtool="select"]').catch(() => {});
  await page.evaluate(() => { const r = window.bimcraftMep.state.runs[0]; window.bimcraftVis.pick([window.bimcraftMep.api.kb() + r.parts[0]]); }); await page.waitForTimeout(1500);
  const head = await page.evaluate(() => [...document.querySelectorAll('[data-model-props]')].map((e) => e.textContent.trim().slice(0, 80)));
  ok(head.some((t) => t.startsWith('Tray run 300×60 Cable tray')), 'the Properties heading reads "Tray run 300×60 Cable tray"', JSON.stringify(head));
  await shot('01b-tray-picked');
  await press('[data-mep-tray]');

  console.log('== draw in 3D with a rise');
  await press('[data-mtool="select"]').catch(() => {});
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.bimcraftMep.api.host.viewer().view('iso')); await page.waitForTimeout(1500);
  await press('[data-mep-tray]');
  const z = await page.evaluate(() => window.bimcraftMep.state.duct.z);
  // screen spots on the 3D canvas that nothing lies over
  const cv = await page.evaluate(() => { const c = window.bimcraftMep.api.host.viewer().canvas, r = c.getBoundingClientRect(); const free = (fx, fy) => document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy) === c; return { r: [r.left, r.top, r.width, r.height], free: [[0.35, 0.55], [0.65, 0.55], [0.65, 0.3]].map(([x, y]) => free(x, y)) }; });
  console.log('       3D canvas ' + JSON.stringify(cv));
  const spot = async (fx, fy) => { const x = cv.r[0] + cv.r[2] * fx, y = cv.r[1] + cv.r[3] * fy; await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await page.waitForTimeout(250); };
  await spot(0.35, 0.55);
  s = await state();
  ok(s.pts === 1 && /ends the tray/.test(s.hint), 'first 3D point taken', JSON.stringify(s));
  await spot(0.65, 0.55);
  await page.selectOption('[data-mep-dsys]', 'supply'); await page.waitForTimeout(150);
  s = await state();
  ok(/ends the duct/.test(s.hint) && s.tray === 'false' && s.duct === 'true' && s.pts === 2, 'the system list to supply air while drawing: the hint says duct', JSON.stringify(s));
  ok(!(s.w === 300 && s.h === 60), 'and the size is the air duct\'s again: ' + s.w + ' x ' + s.h);
  await page.selectOption('[data-mep-dsys]', 'tray'); await page.waitForTimeout(150);
  s = await state();
  ok(/ends the tray/.test(s.hint) && s.tray === 'true' && s.pts === 2 && s.w === 300 && s.h === 60, 'back to Cable tray: the hint says tray', JSON.stringify(s));
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('v');
  await spot(0.65, 0.3);
  await page.keyboard.press('Enter'); await settled();
  R = await runs();
  ok(R.length === 2 && R[1].system === 'tray' && R[1].w === 300 && R[1].h === 60, 'a second run from the 3D view: system tray, 300 x 60', JSON.stringify(R));
  ok(R[1] && R[1].points.length === 3 && R[1].points[2][2] - R[1].points[0][2] > 500, 'three points with a rise', JSON.stringify(R[1]?.points));
  await shot('01-tray-3d');

  console.log('== grips in 3D');
  await press('[data-mtool="select"]').catch(async () => { await page.keyboard.press('Escape'); }); await settled();
  await page.evaluate((guid) => { const A = window.bimcraftMep.api, r = window.bimcraftMep.state.runs.find((x) => x.guid === guid); A.host.select(r.parts.map((p) => A.kb() + p)); }, R[1].guid);
  await page.waitForTimeout(900);
  const grips = await page.evaluate(() => window.bimcraftPipes3d.gripList()?.map((g) => ({ k: g.k, i: g.i, p: g.p })));
  const g1 = grips?.find((g) => g.k === 'v' && g.i === 0);
  ok(!!g1, 'the picked tray shows grips', JSON.stringify(grips?.map((g) => g.k + g.i)));
  if (g1) {
    const a = await page.evaluate((p) => window.bimcraftMep.api.host.view3d().project(p), g1.p);
    const p0 = R[1].points[0];
    const to = await px3(p0[0] - 800, p0[1], p0[2]);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + to.x) / 2, (a.y + to.y) / 2, { steps: 3 }); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up(); await settled();
    const R2 = await runs();
    ok(R2[1].points[0][0] < p0[0] - 500 && R2[1].system === 'tray', 'a grip moved the end in 3D: ' + p0[0] + ' → ' + R2[1].points[0][0]);
  }
  await shot('02-tray-grips');

  console.log('== Duct goes back to the air system');
  await press('[data-mtool="duct"]');
  s = await state();
  ok(s.tool === 'duct' && s.system === 'supply' && !(s.w === 300 && s.h === 60), 'supply air again, at the duct size ' + s.w + ' x ' + s.h, JSON.stringify(s));
  ok(s.duct === 'true' && s.tray === 'false' && /duct starts/.test(s.hint), 'the Duct button is active and the hint says duct: ' + s.hint);
  await page.evaluate(() => window.ccInput.run('draw.tray')); await page.waitForTimeout(400);
  s = await state();
  ok(s.tool === 'duct' && s.system === 'tray' && s.w === 300 && s.h === 60, 'the command draw.tray does what the button does', JSON.stringify(s));
  await page.keyboard.press('Escape');

  console.log('== IFC: save and read back');
  const ifc = await page.evaluate(async () => { const b = window.bimcraftLive.editor.save(), text = new TextDecoder().decode(b); await window.bimcraftLive.open(b, 'tray.ifc'); return { schema: /FILE_SCHEMA\s*\(\(\s*'([^']+)'/.exec(text)?.[1], seg: (text.match(/IFCCABLECARRIERSEGMENT\([^;]*\.CABLETRAYSEGMENT\./g) || []).length, fit: (text.match(/IFCCABLECARRIERFITTING\(/g) || []).length, name: /IFCELEMENTASSEMBLY\([^;]*'Tray run 300/.test(text) }; });
  await settled(); await page.waitForTimeout(1500);
  ok(ifc.schema === 'IFC4' && ifc.seg >= 4 && ifc.name, 'IFC4: ' + ifc.seg + ' cable tray segments, ' + ifc.fit + ' cable carrier fittings, run named "Tray run"', JSON.stringify(ifc));
  const back = await runs();
  ok(back.length === 2 && back.every((r) => r.system === 'tray' && r.w === 300 && r.h === 60), 'reopened: both runs are trays, 300 x 60', JSON.stringify(back));
  console.log('== PRO layout, no model yet');
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await p2.goto(BASE + '/lab/bimcraft?space=paper&workspace=pro-cad1', { waitUntil: 'load' });
  await p2.waitForFunction(() => !!window.ccInput?.run && !!window.bimcraftMep); await p2.waitForTimeout(2500);
  await p2.evaluate(() => { window.ccInput.run('draw.tray'); }); await p2.waitForTimeout(2000);
  const dlg = await p2.isVisible('dialog.bc-new').catch(() => false);
  ok(dlg, 'the command with no model opens New building, as other drawing tools do');
  if (dlg) {
    await p2.fill('[data-new-name]', 'TrayPro'); await p2.click('[data-new-ok]');
    await p2.waitForTimeout(6000);
    // the new building starts on Select, for Duct too; the command again starts the tray
    await p2.evaluate(() => window.ccInput.run('draw.tray')); await p2.waitForTimeout(1500);
    const got = await p2.evaluate(() => ({ tool: window.bimcraftMep.api.S.tool, system: window.bimcraftMep.state.duct.system, w: window.bimcraftMep.state.duct.w, hint: document.querySelector('[data-model-hint]')?.textContent }));
    ok(got.tool === 'duct' && got.system === 'tray' && got.w === 300 && /cable tray starts/.test(got.hint), 'PRO layout: the command starts the tray tool', JSON.stringify(got));
  }
  await p2.screenshot({ path: path.join(SHOTS, '04-pro.png') });
  const bad = problems.filter((p) => !/favicon|manifest|Failed to load resource|ERR_/.test(p));
  ok(bad.length === 0, 'no console errors', bad.slice(0, 3).join(' | '));
} catch (e) { fail++; try { await (await browser.contexts())[0].pages()[0].screenshot({ path: path.join(SHOTS, 'stopped.png') }); console.log('       problems: ' + problems.slice(0, 5).join(' | ')); } catch {} console.log('  FAIL run stopped: ' + (e.stack || e).toString().split('\n').slice(0, 4).join(' | ')); }
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed, ' + Math.round((Date.now() - t0) / 1000) + ' s');
process.exit(fail ? 1 : 0);

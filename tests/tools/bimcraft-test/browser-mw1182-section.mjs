#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** browser-mw1182-section.mjs — MW.1182 in /lab/bimcraft: a section through a porch stair with Bottom: On the ground, taken from the sheet set, and a close 3D look.
 *   tools/gpu-remote/run.sh --session mw1182s --lab --timeout 500 -- tools/bimcraft-test/browser-mw1182-section.mjs */
// gpu-with: public_html/assets/apps/bimcraft/dev/res-terrain.js public_html/assets/apps/bimcraft/dev/fence-bim.js public_html/assets/apps/bimcraft/dev/model-columns.js public_html/assets/apps/bimcraft/dev/wall-shape.js public_html/assets/apps/bimcraft/dev/model-walls.js public_html/assets/apps/bimcraft/dev/model-write.js public_html/assets/apps/bimcraft/dev/model-ops.js public_html/assets/apps/bimcraft/dev/res-stair.js public_html/assets/apps/bimcraft/dev/model-floors.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const SHOTS = path.join(REPO, 'tmp/shots/mw1182-section'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const t0 = Date.now();
const G = await import('../gpu-remote/browser.mjs');
const browser = await G.launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(G.labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
await page.reload({ waitUntil: 'networkidle' });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
const hover = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); };
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ guid: w.guid, a: w.a, b: w.b })));
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const vt = (W, x) => W.find((w) => near(w.a[0], x) && near(w.b[0], x));
const hz = (W, y) => W.find((w) => near(w.a[1], y) && near(w.b[1], y));
const hint = () => page.$eval('[data-model-hint]', (e) => e.textContent.trim());
const toolName = () => page.evaluate(() => window.bimcraftPlan.state.tool);
const rebuilt = () => page.waitForFunction(() => !/Working/.test(document.body.innerText.slice(0, 200000)), null, { timeout: 90000 }).catch(() => {});
const undo = async () => { await page.click('[data-act="undo"]'); await page.waitForTimeout(400); await rebuilt(); await settled(); };
const typed = async (v) => { await page.fill('[data-model-typed]', v); await page.press('[data-model-typed]', 'Enter'); await settled(); };
const startOffset = async () => { await page.click('[data-wall-tools] > summary'); await page.click('[data-mtool="woffset"]'); await settled(); };

// the page loads each module as <file>?v=<mtime>; a module is the same instance only at the same address
const APPDIR = path.join(REPO, 'public_html/assets/apps/bimcraft/dev');
const mod = (n) => page.evaluate(async ([n, v]) => { const seen = performance.getEntriesByType('resource').map((r) => new URL(r.name)).find((x) => x.pathname === '/assets/apps/bimcraft/dev/' + n); const u = seen ? seen.pathname + seen.search : '/assets/apps/bimcraft/dev/' + n + '?v=' + v; window.__m ||= {}; window.__m[n] = await import(u); return u; }, [n, fs.existsSync(path.join(APPDIR, n)) ? Math.floor(fs.statSync(path.join(APPDIR, n)).mtimeMs / 1000) : 0]);
const run = (fn, arg) => page.evaluate(fn, arg);
try {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Porch section'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await page.click('[data-wall-shapes] > summary'); await page.click('[data-mtool="wrect"]'); await settled();
  await planClick(0, 0); await planClick(8000, 6000); await page.keyboard.press('Escape'); await settled();
  for (const n of ['res-terrain.js', 'res-stair.js', 'model-write.js']) await mod(n);
  await run(async () => { await window.__m['res-terrain.js'].loadTin(); });
  const lvs = await run(() => window.bimcraftPlan.state.data.levels.map((l) => l.guid));
  await run(() => { const M = window.__m, A = window.bimcraftRes.api, pts = [];
    for (let x = -20000; x <= 20000; x += 2500) for (let y = -20000; y <= 20000; y += 2500) pts.push({ x, y, z: x / 10 - 600 });
    A.commit(M['res-terrain.js'].placeTerrain({ source: 'sketch', points: pts, interval: 500 }), { label: 'Terrain', verb: 'Placed' }); });
  await settled(); await page.waitForTimeout(1200); await settled();
  await run((lv) => { const M = window.__m, A = window.bimcraftRes.api;
    A.commit(M['res-stair.js'].placeStair({ level: lv, start: [-2500, 3000], angle: 0, kind: 'straight', top: 'rise', rise: 900, riserMax: 190, tread: 280, width: 1000, groundFoot: true }), { label: 'Stair', verb: 'Placed' }); }, lvs[0]);
  await settled(); await page.waitForTimeout(800); await settled();
  await page.click('[data-res-tools] > summary').catch(() => {});
  await page.click('[data-mtool="section"]'); await settled();
  await planClick(-7000, 3000); await planClick(3000, 3000); await planClick(-2000, 6000); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await settled();
  await run(() => document.querySelector('[data-res-sheetsopen]').click());
  await page.waitForFunction(() => { const d = document.querySelector('[data-res-sheets-dlg]'); return d && d.open && !d.querySelector('[data-res-shprogress]') && d.querySelectorAll('button[data-sheet]').length; }, null, { timeout: 90000 });
  const names = await run(() => [...document.querySelectorAll('[data-res-sheets-dlg] button[data-sheet]')].map((b) => b.textContent.trim()));
  const i = names.findIndex((n) => /section/i.test(n));
  ok(i >= 0, 'the sheet set holds the section', names);
  await run((i) => document.querySelector('[data-res-sheets-dlg] button[data-sheet="' + i + '"]').click(), i);
  await page.waitForTimeout(800);
  const svg = await run(() => { const d = document.querySelector('[data-res-sheets-dlg] svg'); return d ? d.outerHTML : ''; });
  ok(svg.length > 1000, 'the section is drawn');
  fs.writeFileSync(path.join(SHOTS, 'section.svg'), svg);
  const big = await ctx.newPage(); await big.setViewportSize({ width: 1600, height: 1000 });
  await big.setContent('<body style="margin:0">' + svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="3200" height="2000"') + '</body>');
  await big.screenshot({ path: path.join(SHOTS, 'section-full.png'), fullPage: true });
  await big.close();
  await shot('section-dialog');
} catch (e) { fail++; console.log('  FAIL threw: ' + (e.stack || e)); try { await shot('x-error'); } catch (e2) { /* gone */ } }
if (problems.length) { console.log('page problems:'); for (const p of problems) console.log('  ' + p); }
fail += problems.length ? 1 : 0;
await browser.close();
console.log(`\n${pass} passed, ${fail} failed (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(fail ? 1 : 0);

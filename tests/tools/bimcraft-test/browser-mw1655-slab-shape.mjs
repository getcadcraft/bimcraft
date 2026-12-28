#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1655-slab-shape.mjs — MW.1655 in the real /lab page, headless, real clicks: a floor's slab shaped by a point, underside
 * follow / flat, section, undo, grips, copy and paste onto a floor, a flat roof and the ground; a ground region with height, material and
 * color, cut out of the ground; schedule; save and reopen.
 *   timeout 300 node tools/bimcraft-test/browser-mw1655-slab-shape.mjs [--shots tmp/mw1655-shots]
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' - ' + (typeof d === 'string' ? d : JSON.stringify(d)) : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const E = '/assets/apps/bimcraft/dev/';
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1900, height: 1700 }, acceptDownloads: true });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => { if (e.message !== 'Unexpected end of input') problems.push('pageerror: ' + e.message); });
page.on('dialog', (d) => d.accept());
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 });
const wait = async () => { await settled(); await page.waitForTimeout(700); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const txt = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const at = (mm) => page.evaluate((p) => { const v = window.bimcraftPlan.view, r = v.canvas.getBoundingClientRect(), s = v.toScreen(p); return { x: r.left + s.x, y: r.top + s.y }; }, mm);
const mode = async (name) => { await page.getByText(name, { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900); };
const zoom = async (x0, y0, x1, y1) => { await page.evaluate((b) => { const v = window.bimcraftPlan.view; v.resize(); v.padLeft = 0; v.padTop = 150; v.barBox = null; v.fit(b); }, { x0, y0, x1, y1 }); await page.waitForTimeout(500); };
const clickAt = async (mm) => { const c = await at(mm); await page.mouse.move(c.x, c.y); await page.mouse.click(c.x, c.y); await page.waitForTimeout(350); };
const pick = async (i) => { await page.evaluate((i) => { const A = window.bimcraftPicture.ext, f = window.bimcraftFloors.state.floors[i]; A.setTool('select'); A.host.select([A.kb() + f.id]); }, i); await page.waitForTimeout(600); };
const pickGround = async () => { await page.evaluate(() => { const R = window.bimcraftRes; R.api.setTool('select'); R.api.host.select([R.api.kb() + R.state.terrain.id]); }); await page.waitForTimeout(700); };
const undo = async () => { await page.click('[data-act="undo"]'); await wait(); };
const typeIn = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Enter'); await wait(); };
const model = () => page.evaluate(async (E) => {
  const F = await import(E + 'model-floors.js'), S = await import(E + 'floor-shape.js'), T = await import(E + 'res-terrain.js'), RG = await import(E + 'res-terrain-regions.js'), { ModelWriter } = await import(E + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  const floors = F.readDrawnFloors(w).map((f) => { const s = f.shape && S.solidOf(f); return { id: f.id, use: f.use, points: f.points, shape: f.shape && { under: f.shape.under, points: f.shape.points, lines: f.shape.lines.length }, sol: s && { volume: s.volume / 1e9, thinnest: s.thinnest, zMin: s.zMin } }; });
  const trn = T.readTerrain(w);
  const surf = trn && T.finishedSurface(w, trn);
  return { floors, ground: trn && { vol: trn.layerVolumes.reduce((a, v) => a + v, 0), n: T.groundPoints(trn).length, lines: T.groundLines(w, trn).length, hollow: surf.elevationAt(3000, 17000), flat: surf.elevationAt(-1000, 17000) },
    regions: RG.readRegions(w).map((r) => ({ ...r, points: r.points.length, q: RG.rgQuantities(w, r) })) };
}, E);
/** The height range (mm) of a picked element's drawn body within 100 mm of the plane y = `cy` (mm), from the loaded 3D meshes' own cut. */
const cutZ = (id, x) => page.evaluate(async ({ E, id, x }) => {
  const F = await import(E + 'model-floors.js'), S = await import(E + 'floor-shape.js'), { ModelWriter } = await import(E + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  const f = F.readDrawnFloors(w).find((y) => y.id === id), s = S.solidOf(f);
  const P = s.closed.points, out = [];
  for (const t of s.closed.tris) for (let k = 0; k < 3; k++) { const a = P[t[k]], b = P[t[(k + 1) % 3]]; if (Math.abs(a[0] - x) < 1 && Math.abs(a[1] - 2000) < 1) out.push(a[2]); void b; }
  return [Math.min(...out), Math.max(...out)];
}, { E, id, x });

try {
  await ctx.addCookies(labCookie());
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Shaped'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 60000 });
  await wait();

  await page.getByText('Plan', { exact: true }).first().click().catch(() => {});
  await page.waitForTimeout(800);
  console.log('== floors 6 x 4 m, 200 mm: two floors and a flat roof');
  for (const [x, use] of [[0, 'floor'], [8000, 'floor'], [16000, 'roof']]) {
    await page.evaluate(async ({ E, x, use }) => {
      const F = await import(E + 'model-floors.js'), A = window.bimcraftPicture.ext;
      A.commit(F.placeDrawnFloor({ storey: A.S.data.levels[0].guid, points: [[x, 0], [x + 6000, 0], [x + 6000, 4000], [x, 4000]], kind: 'concrete', thickness: 200, use }), { label: 'Floor', verb: 'Drew' });
    }, { E, x, use });
    await wait();
  }
  await pick(0);
  await zoom(-500, -500, 6500, 4500);
  ok(await page.locator('[data-mp-shapeon]').count() === 1, 'a floor: Properties has Shape the slab', await txt('[data-mp-shape]'));
  await page.click('[data-mp-shapeon]'); await wait(); await pick(0);
  await typeIn('[data-mp-shapenext]', '-40'); await pick(0);
  await page.click('[data-mp-shapeadd]'); await page.waitForTimeout(400);
  await clickAt([3000, 2000]); await wait();
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  let M = await model();
  ok(M.floors[0].shape?.points.length === 1 && near(M.floors[0].shape.points[0].h, -40) && near(M.floors[0].shape.points[0].p[0], 3000, 60), 'a point in the middle at -40', M.floors[0].shape);
  let z = await cutZ(M.floors[0].id, M.floors[0].shape.points[0].p[0]);
  ok(near(z[1], -40) && near(z[0], -240), 'the top dips to -40 and the underside too (-240)', z);
  ok(near(M.floors[0].sol.volume, 4.8, 1e-3), 'follow: 4.800 m3', M.floors[0].sol);
  await pick(0);
  await shot('01-follow-plan');
  await page.selectOption('[data-mp-shapeunder]', 'flat'); await wait(); await pick(0);
  M = await model();
  ok(near(M.floors[0].sol.thinnest, 160) && near(M.floors[0].sol.volume, 4.8 - 24 * 0.04 / 3, 0.01), 'flat underside: 160 at the middle, volume ' + M.floors[0].sol.volume.toFixed(3), M.floors[0].sol);
  ok((await txt('[data-mp-shapevol]')) === M.floors[0].sol.volume.toFixed(3) + ' m³' && (await txt('[data-mp-shapethin]')) === '160', 'Properties shows the volume and the thinnest', [await txt('[data-mp-shapevol]'), await txt('[data-mp-shapethin]')]);
  await shot('02-flat-props');
  await undo(); M = await model();
  ok(M.floors[0].shape.under === 'follow', 'one Undo: follows again');

  console.log('== grips: drag, box at the grip, Delete');
  await pick(0);
  { const a = await at([3000, 2000]), b = await at([4000, 2500]); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up(); await wait(); }
  M = await model();
  ok(near(M.floors[0].shape.points[0].p[0], 4000, 120) && near(M.floors[0].shape.points[0].p[1], 2500, 120), 'the grip drags the point', M.floors[0].shape.points);
  await undo(); await pick(0);
  await clickAt([3000, 2000]);
  ok(await page.locator('[data-shape-box]').count() === 1, 'a click on the grip opens a box for the height');
  await page.fill('[data-shape-box]', '-60'); await page.press('[data-shape-box]', 'Enter'); await wait();
  M = await model();
  ok(near(M.floors[0].shape.points[0].h, -60), 'the typed height', M.floors[0].shape.points);
  await undo(); await pick(0);
  await clickAt([3000, 2000]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.keyboard.press('Delete'); await wait();
  M = await model();
  ok(M.floors.length === 3 && M.floors[0].shape.points.length === 0, 'Delete removes the point, not the floor', [M.floors.length, M.floors[0].shape]);
  await undo(); M = await model();
  ok(M.floors[0].shape.points.length === 1, 'Undo brings it back');

  console.log('== section through the first floor');
  await page.selectOption('[data-mp-shapeunder]', 'flat').catch(async () => { await pick(0); await page.selectOption('[data-mp-shapeunder]', 'flat'); });
  await wait();
  await page.click('[data-res-tools] > summary'); await page.click('[data-mtool="section"]'); await page.waitForTimeout(500);
  await zoom(-1500, -500, 7500, 4500);
  await clickAt([-1000, 2000]); await clickAt([7000, 2000]); await wait();
  await page.click('[data-res-sheetsopen]');
  await page.waitForFunction(() => window.bimcraftRes.state.sheets?.length, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  const li = page.locator('[data-res-shlist] li', { hasText: /section/i }).first();
  if (await li.count()) { await li.locator('button, a').first().click().catch(() => li.click()); await page.waitForTimeout(1500); }
  await shot('03-section-flat');
  await page.click('[data-res-shclose]');
  await undo(); await wait();

  console.log('== copy, paste on a second floor and a flat roof');
  await pick(0);
  await zoom(-500, -500, 6500, 4500);
  await page.click('[data-mp-shapecopy]'); await page.waitForTimeout(300);
  ok(/5 shape points copied/.test(await status()), 'Copy says 5 points', await status());
  for (const [i, x] of [[1, 8000], [2, 16000]]) {
    await pick(i);
    await page.click('[data-mp-shapepaste]'); await page.waitForTimeout(500);
    await zoom(x - 2500, -1500, x + 7500, 5500);
    await clickAt([x, 0]); await wait(); await page.waitForTimeout(500);
    M = await model();
    ok(M.floors[i].shape?.points.length === 1 && near(M.floors[i].shape.points[0].p[0], x + 3000, 120) && near(M.floors[i].shape.points[0].h, -40) && near(M.floors[i].sol.zMin, M.floors[0].sol.zMin, 1), (i === 2 ? 'the flat roof' : 'the second floor') + ' gets the same dip | ' + await status(), M.floors[i]);
  }
  await mode('3D'); await page.evaluate(() => window.bimcraftPicture.ext.host.viewer()?.view('iso')); await page.waitForTimeout(2000);
  await shot('04-three-floors-3d'); await mode('Plan');

  console.log('== the ground: paste gives a hollow with break lines');
  await page.evaluate(async (E) => {
    const T = await import(E + 'res-terrain.js'), A = window.bimcraftPicture.ext;
    await T.loadTin();
    const pts = [];
    for (const x of [-3000, 7000, 17000, 27000]) for (const y of [8000, 14000, 20000, 26000]) pts.push({ x, y, z: -300 });
    A.commit(T.placeTerrain({ source: 'sketch', points: pts, interval: 500 }), { label: 'Ground', verb: 'Placed' });
  }, E);
  await wait();
  await page.waitForFunction(() => !!window.bimcraftRes.state.terrain, null, { timeout: 60000 });
  await zoom(-3000, 8000, 27000, 26000);
  M = await model(); const g0 = M.ground;
  await pickGround();
  ok(await page.locator('[data-mp-shapecopy]').count() === 1 && await page.locator('[data-mp-shapepaste]').count() === 1, 'the ground: Properties has Copy and Paste shape points');
  await page.click('[data-mp-shapepaste]'); await page.waitForTimeout(600);
  await zoom(-3000, 8000, 27000, 26000);
  await clickAt([0, 15000]); await wait(); await page.waitForTimeout(800);
  M = await model();
  ok(M.ground.n === g0.n + 5 && M.ground.lines === 4 && near(M.ground.hollow, -340, 3) && near(M.ground.flat, -300, 1), 'a hollow with its 4 break lines | ' + await status(), M.ground);
  await shot('05-ground-hollow');
  await undo(); M = await model();
  ok(M.ground.n === g0.n && M.ground.lines === 0 && near(M.ground.hollow, -300, 0.5) && near(M.ground.vol, g0.vol, 0.01), 'one Undo removes it', M.ground);

  console.log('== a road region: depth 150, height +20, material, color');
  await page.click('[data-res-tools] > summary'); await page.click('[data-mtool="region"]'); await page.waitForTimeout(500);
  await zoom(-16000, 8000, 27000, 26000);
  await page.selectOption('[data-res-rgkind]', 'paving-base');
  for (const p of [[1000, 16000], [21000, 16000], [21000, 19000], [1000, 19000]]) await clickAt(p);
  await page.keyboard.press('Enter'); await wait();
  M = await model();
  const drawnPts = await page.evaluate(() => window.bimcraftRes.state.regions[0]?.points.map((p) => p.map(Math.round)));
  ok(M.regions.length === 1 && drawnPts.length === 4, 'the road region is drawn: ' + JSON.stringify(drawnPts), M.regions);
  const pickRegion = async () => { await page.evaluate(() => { const R = window.bimcraftRes; R.api.setTool('select'); R.api.host.select([R.api.kb() + R.state.regions[0].id]); }); await page.waitForTimeout(700); };
  await pickRegion();
  await typeIn('[data-mp-rgdepth]', '150'); await pickRegion();
  await typeIn('[data-mp-rglift]', '20'); await pickRegion();
  const mat = await page.$$eval('[data-mp-rgmaterial] option', (o) => o.map((x) => x.value).filter(Boolean));
  await page.selectOption('[data-mp-rgmaterial]', mat[0]); await wait(); await pickRegion();
  M = await model();
  const R = M.regions[0];
  ok(near(R.depth, 150) && near(R.lift, 20) && R.material === mat[0], 'depth, height and material (' + mat[0] + ')', R);
  ok(near(g0.vol - M.ground.vol, R.q.area * 0.13, 0.05) && near(R.q.volume, R.q.area * 0.15, 0.01), 'ground down by ' + (g0.vol - M.ground.vol).toFixed(3) + ' m3 (' + R.q.area.toFixed(2) + ' m2 x 130 below the old surface); region ' + R.q.volume.toFixed(3), [R.q.volume, g0.vol - M.ground.vol]);
  await page.fill('[data-mp-rgcolor]', '#cc2244').catch(() => {});
  await page.evaluate(() => document.querySelector('[data-mp-rgcolor]')?.dispatchEvent(new Event('change'))); await wait(); await pickRegion();
  ok((await model()).regions[0].colour === '#cc2244', 'a color of its own', (await model()).regions[0].colour);
  await shot('06-region-props');
  await mode('3D'); await page.evaluate(() => window.bimcraftPicture.ext.host.viewer()?.view('iso')); await page.waitForTimeout(2000);
  await shot('07-region-3d'); await mode('Plan');
  await zoom(-3000, 8000, 27000, 26000);
  await page.click('[data-res-tools] > summary'); await page.click('[data-mtool="section"]'); await page.waitForTimeout(500);
  await clickAt([12000, 12000]); await clickAt([12000, 23000]); await wait();
  await page.click('[data-res-sheetsopen]');
  await page.waitForTimeout(1500);
  const li3 = page.locator('[data-res-shlist] li', { hasText: /section/i }).last();
  if (await li3.count()) { await li3.locator('button, a').first().click().catch(() => li3.click()); await page.waitForTimeout(1500); }
  await shot('08-region-section');
  await page.click('[data-res-shclose]');

  console.log('== schedule, save and reopen');
  const sched = await page.evaluate(async (E) => {
    const D = await import(E + 'quantity-schedules.js'), { ModelWriter } = await import(E + 'model-write.js');
    const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
    return D.regionInputs(w);
  }, E);
  const listed = await page.evaluate(() => { const sel = [...document.querySelectorAll('select')].find((x) => x.querySelector('option[value="groundregions"]')); if (!sel) return null; sel.value = 'groundregions'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true; });
  await page.waitForTimeout(800);
  const table = await page.evaluate(() => [...document.querySelectorAll('table')].map((x) => x.textContent).find((x) => /Area on the slope/.test(x)) || '');
  ok(listed && sched.length === 1 && sched[0].material === mat[0] && table.includes('Paving base') && table.includes(mat[0]), 'the Ground regions schedule lists the road', [listed, table.slice(0, 200)]);
  const saved = await page.evaluate(() => new TextDecoder().decode(window.bimcraftPicture.ext.ed().save()));
  const before = await model();
  await page.setInputFiles('[data-file]', { name: 'shape-saved.ifc', mimeType: 'application/x-step', buffer: Buffer.from(saved) });
  await page.waitForTimeout(3000);
  await page.waitForFunction(() => window.bimcraftRes?.state?.regions?.length === 1 && window.bimcraftFloors.state.floors.length === 3, null, { timeout: 120000 });
  await wait();
  M = await model();
  ok(M.regions[0].colour === '#cc2244' && near(M.regions[0].lift, 20) && M.regions[0].material === mat[0] && near(M.regions[0].depth, 150), 'reopened: color, height, material, depth', M.regions[0]);
  ok(M.floors.every((f, i) => f.shape && near(f.sol.volume, before.floors[i].sol.volume, 1e-4)) && near(M.ground.vol, before.ground.vol, 0.01), 'reopened: the three shaped floors and the ground', M.floors.map((f) => f.sol));
} catch (e) {
  ok(false, 'the run stopped', String(e.stack || e).slice(0, 700));
  await shot('99-stopped');
}
const real = problems.filter((p) => !/status of 429/.test(p));
ok(!real.length, 'no page errors' + (problems.length > real.length ? ' (the server rate limit answered ' + (problems.length - real.length) + ' requests with 429)' : ''), real.slice(0, 5));
await browser.close();
console.log(`${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

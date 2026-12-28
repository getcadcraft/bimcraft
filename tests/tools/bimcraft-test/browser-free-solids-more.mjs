#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-free-solids-more.mjs — the Solid tool (MW.1658), second part: opens the file browser-free-solids.mjs saved (tmp/mw1658/saved.ifc); 3D grips, a face picked in 3D, an upright outline edited, category, Delete. Part one: an L outline on a plan extruded both ways with a
 * taper, Edit the outline, a round cut drawn in a section and moved, a half profile turned in an elevation, up to a floor's
 * underside, a work plane solid, the Solids schedule, save and reopen.
 *   node tools/bimcraft-test/browser-free-solids.mjs      (on the lab server)
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
const SHOTS = 'tmp/mw1658', ONLY = process.argv[2] || '';   // a section on its own (face, 9) when the server is busy
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const rel = (a, b, e = 0.015) => Math.abs(a - b) <= e * Math.abs(b);
const browser = await launch({ webgl: true, args: ['--host-resolver-rules=MAP getcadcraft.com 127.0.0.1'] });
const ctx = await browser.newContext({ viewport: { width: 1700, height: 1200 }, acceptDownloads: true, ignoreHTTPSErrors: true });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('response', (x) => { if (x.status() >= 400) problems.push(x.status() + ' ' + x.url().replace(BASE, '').split('?')[0]); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 60000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const screenOf = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await screenOf(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
const look = async (x0, y0, scale) => { const y = y0 + 1600, x = x0 - 1800; await page.evaluate(([x, y, s]) => { const pv = window.bimcraftPlan.view; pv.scale = s; pv.cx = x; pv.cy = y; pv.userMoved = true; pv.render(); }, [x, y, scale]); await page.waitForTimeout(200); };
const tool = async (name) => { await page.evaluate((n) => document.querySelector('[data-mtool="' + n + '"]').click(), name); await page.waitForTimeout(250); };
const field = async (sel, value) => { await page.fill(sel, value); await page.press(sel, 'Enter'); await settled(); };
const rowSet = async (where, attr, value) => { const s = '[data-solid-row="' + where + '"] [' + attr + ']'; await page.fill(s, value); await page.press(s, 'Tab'); await page.waitForTimeout(100); };
const rowSel = async (where, attr, value) => { await page.selectOption('[data-solid-row="' + where + '"] [' + attr + ']', value); await page.waitForTimeout(150); };
const rowClick = async (where, attr) => { await page.click('[data-solid-row="' + where + '"] [' + attr + ']'); await settled(); };
const read = () => page.evaluate(async () => {
  const B = '/assets/apps/bimcraft/dev/';
  const SM = await import(B + 'solids-model.js'), CM = await import(B + 'cutters-model.js'), { ModelWriter } = await import(B + 'model-write.js');
  const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  const solids = SM.readSolids(w).map((s) => { const p = CM.worldPoints(w, s.id); const ext = (k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))]; return { ...s, box: [ext(0), ext(1), ext(2)] }; });
  let wall = 0;
  for (const e of CM.candidatesOf(w)) if (e.kind === 'wall') wall += CM.volumeOf(w, e.id);
  return { solids, wall };
});
const commit = (src) => page.evaluate(async (src) => {
  const M = {};
  for (const [k, f] of [['OPS', 'model-ops'], ['MW', 'model-walls'], ['MF', 'model-floors'], ['RS', 'res-sheets']]) M[k] = await import('/assets/apps/bimcraft/dev/' + f + '.js');
  const A = window.bimcraftPicture.ext, lv = A.S.data.levels;
  A.commit(new Function('M', 'lv', 'return ' + src)(M, lv), { label: 'Test', verb: 'Drew' });
}, src);
const pick = async (guid) => { await page.evaluate((g) => { const A = window.bimcraftPicture.ext, s = window.bimcraftSolids.list().find((x) => x.guid === g); A.host.select([A.kb() + s.id]); A.renderProps(); A.drawOverlay(); }, guid); await page.waitForTimeout(400); };
const undo = async () => { await page.evaluate(() => document.querySelector('[data-undo]').click()); await settled(); };
const newest = (r, had) => r.solids.find((s) => !had.has(s.guid));
const ids = (r) => new Set(r.solids.map((s) => s.guid));

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.bimcraftPicture?.ext, null, { timeout: 90000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.locator('input[type=file]').first().setInputFiles(path.join(SHOTS, 'saved.ifc'));
  await page.waitForFunction(() => window.bimcraftPicture?.ext?.ed?.(), null, { timeout: 90000 }); await page.waitForTimeout(3000);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }); await settled();
  let r = await read();
  const L1 = r.solids.find((s) => s.rec.kind === 'extrude' && s.rec.taper === 5);
  ok(r.solids.length === 5 && !!L1, 'the saved file opens with its solids', r.solids.length);
  if (ONLY === 'hatch') {
    console.log('== 10. a solid with a material, cut by a section');
    const L = r.solids.find((s) => s.rec.taper === 5);
    await page.evaluate(() => document.querySelector('[data-model-layout="split"]')?.click()); await page.waitForTimeout(800);
    await pick(L.guid);
    const mat = await page.evaluate(() => [...document.querySelector('[data-mp-smat]').options].map((o) => o.value).find((v) => /concrete/i.test(v)) || document.querySelector('[data-mp-smat]').options[1].value);
    await page.selectOption('[data-mp-smat]', mat); await settled();
    const y = Math.round(L.box[1][0] + 100), had = await page.evaluate(async () => { const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftPicture.ext.ed(); return RS.readSectionLines(new ModelWriter(ed.W, ed.api, ed.mid)).map((s) => s.guid); });
    await commit(`M.RS.placeSectionLine({ level: lv[0].guid, a: [-500, ${y}], b: [8500, ${y}] })`); await settled();
    const all = await page.evaluate(async () => { const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftPicture.ext.ed(); return RS.readSectionLines(new ModelWriter(ed.W, ed.api, ed.mid)).map((s) => s.guid); });
    await page.setViewportSize({ width: 1700, height: 2200 });
    await page.evaluate((g) => window.bimcraftElevEdit.open('section:' + g), all.find((g) => !had.includes(g))); await page.waitForTimeout(2500); await settled();
    const n = await page.locator('[data-ev-trim-hatch]').count();
    ok(n > 0, 'the section hatches the cut solid by its material', [mat, n, y]);
    await shot('14-hatch');
    await page.evaluate(() => document.querySelector('[data-ev-close]')?.click()); await page.setViewportSize({ width: 1700, height: 1200 });
    await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1200);
    const inPlan = await page.evaluate((g) => { const s = window.bimcraftSolids.list().find((x) => x.guid === g), d = (window.bimcraftPlan.view.scene.drafting || []).find((x) => x.noEdge && x.kind === 'hatch' && x.segs.length && String(x.key).endsWith(String(s.id))); return d ? [d.segs.length / 4, d.rings.length] : null; }, L.guid);
    ok(!!inPlan, 'the plan hatches the cut solid by its material', inPlan);
    await look(3000, 2500, 0.09); await shot('15-plan-hatch');
  }
  if (!ONLY) {
  console.log('== 8. plan and section pictures, 3D grips, face picked in 3D, an upright outline edited');
  await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(600);
  await tool('select'); await page.evaluate(() => window.bimcraftPicture.ext.host.select([]));
  await look(3000, 2500, 0.09); await shot('9-plan');
  const sec2 = await page.evaluate(async () => { const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftPicture.ext.ed(); return RS.readSectionLines(new ModelWriter(ed.W, ed.api, ed.mid)).map((s) => s.guid); });
  await page.setViewportSize({ width: 1700, height: 2200 });
  await page.evaluate((g) => window.bimcraftElevEdit.open('section:' + g), sec2[0]); await page.waitForTimeout(1200); await shot('10-section');
  await page.evaluate(() => window.bimcraftElevEdit.open('elevation:south')); await page.waitForTimeout(1200); await shot('11-elevation');
  await page.evaluate(() => document.querySelector('[data-ev-close]')?.click()); await page.waitForTimeout(500);
  await page.setViewportSize({ width: 1700, height: 1200 });
  await page.evaluate(() => document.querySelector('[data-model-layout="split"]')?.click()); await page.waitForTimeout(1200);
  await page.evaluate(() => window.bimcraftPicture.ext.host.viewer().view('iso')); await page.waitForTimeout(800);
  const upright = r.solids.find((s) => s.rec.kind === 'extrude' && !s.rec.cut && Math.abs(s.frame.n[2]) < 0.1) || r.solids.find((s) => s.rec.cut);
  const flatOne = r.solids.find((s) => s.guid === L1.guid);
  await pick(flatOne.guid);
  const grip = await page.evaluate((g) => {
    const B = window.bimcraftSolids, s = B.list().find((x) => x.guid === g), v = window.bimcraftPicture.ext.host.viewer(), ed = window.bimcraftPicture.ext.ed();
    const C = ed.api.GetCoordinationMatrix(ed.mid), m = (q) => { const [x, y, z] = [q[0] / 1000, q[2] / 1000, -q[1] / 1000]; return [C[0] * x + C[4] * y + C[8] * z + C[12], C[1] * x + C[5] * y + C[9] * z + C[13], C[2] * x + C[6] * y + C[10] * z + C[14]]; };
    const rings = B.cage(s), top = rings[rings.length - 1], c = [0, 1, 2].map((k) => top.reduce((a, p) => a + p[k], 0) / top.length);
    const ring = s.rec.outline.map((p) => [p[0], p[1]]), cu = ring.reduce((a, p) => a + p[0], 0) / ring.length, cv = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    const w = [0, 1, 2].map((k) => s.frame.o[k] + s.frame.x[k] * cu + s.frame.y[k] * cv + s.frame.n[k] * s.rec.d1);
    void c; return { a: v.project(m(w)), b: v.project(m(w.map((x, k) => x + s.frame.n[k] * 500))) };
  }, flatOne.guid);
  await shot('12-3d-grips');
  await page.mouse.move(grip.a.x, grip.a.y); await page.mouse.down(); await page.mouse.move(grip.b.x, grip.b.y, { steps: 6 }); await page.mouse.up(); await settled();
  r = await read();
  const after = r.solids.find((s) => s.guid === flatOne.guid).rec.d1;
  ok(Math.abs(after - flatOne.rec.d1 - 500) <= 30, 'the depth grip dragged in 3D: 500 deeper', [flatOne.rec.d1, after]);
  await pick(upright.guid);
  await page.click('[data-mp-sedit]'); await page.waitForTimeout(900);
  ok(await page.isVisible('[data-wpv-dialog] [data-solid-vertex]'), 'an upright outline is edited in the work plane viewer');
  await shot('13-wp-edit');
  await page.click('[data-wpv-close]'); await page.waitForTimeout(400);
  }
  if (!ONLY || ONLY === 'face') {
  const u2 = r.solids.find((s) => s.rec.limit);
  await page.evaluate(() => document.querySelector('[data-model-layout="split"]')?.click()); await page.waitForTimeout(800);
  await pick(u2.guid);
  await page.click('[data-mp-sfaceoff]'); await settled();
  await field('[data-mp-sd1]', '400');
  await pick(u2.guid);
  await page.click('[data-mp-sface]'); await page.waitForTimeout(500);
  const roofPt = await page.evaluate((g) => { const A = window.bimcraftPicture.ext, v = A.host.viewer(), s = window.bimcraftSolids.list().find((x) => x.guid === g); return v.screenOf(A.kb() + s.id); }, u2.guid);
  await page.evaluate(() => window.bimcraftPicture.ext.host.viewer().view('top')); await page.waitForTimeout(700);
  const onFloor = await page.evaluate(() => { const A = window.bimcraftPicture.ext, v = A.host.viewer(), ed = A.ed(), C = ed.api.GetCoordinationMatrix(ed.mid), top = C[5] * 3.5 + C[13], r0 = v.canvas.getBoundingClientRect(); for (let y = r0.top + 20; y < r0.bottom - 20; y += 12) for (let x = r0.left + 20; x < r0.right - 20; x += 12) { const h = v.hitAt(x, y); if (h && h.normal && h.normal[1] > 0.99 && Math.abs(h.point[1] - top) < 0.01) return [x, y]; } return null; });
  void roofPt;
  if (onFloor) { await page.mouse.click(onFloor[0], onFloor[1]); await settled(); }
  r = await read();
  const u3 = r.solids.find((s) => s.guid === u2.guid);
  ok(onFloor && u3.rec.limit && Math.abs(u3.rec.d1 - 3500) < 5, 'a face picked in 3D (the floor top at 3500)', [onFloor, u3.rec.d1, u3.rec.limit]);
  }
  if (!ONLY || ONLY === '9') {
  r = await read();
  const flat9 = r.solids.find((s) => s.rec.taper === 5);
  console.log('== 9. category, delete');
  await pick(flat9.guid);
  await page.selectOption('[data-mp-scat]', 'column'); await settled();
  await pick(flat9.guid);
  ok(await page.isVisible('[data-mp-scat]') && (await page.inputValue('[data-mp-scat]')) === 'column', 'as a Column it still shows the Solid properties');
  const count = (await read()).solids.length;
  const cutOne = (await read()).solids.find((s) => s.rec.cut);
  await pick(cutOne.guid);
  const whole = (await read()).wall;
  await page.keyboard.press('Delete'); await settled();
  r = await read();
  ok(r.solids.length === count - 1 && r.wall > whole + 0.03, 'Delete removes the cut solid and the wall is whole again', [r.solids.length, count, whole, r.wall]);
  await undo();
  ok((await read()).solids.length === count, 'Undo brings it back');
  }
  const mine = problems.filter((p) => !/429|library/.test(p));
  ok(!mine.length, 'no page errors', mine.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL ' + e.message.split('\n').slice(0, 4).join(' | ')); await shot('error').catch(() => {}); console.log(problems.slice(0, 8)); }
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

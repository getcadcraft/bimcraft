#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cutters-more.mjs — the Cutting solid (MW.375) in the lab, what browser-cutters.mjs does not click: the word CUTTER typed
 * in a command-line layout, a click on a wall face in 3D, an outline, a sleeve sized from a picked round duct, the walls schedule's net
 * area and the help topic.
 *   tools/gpu-remote/run.sh --session mw375 --lab -- tools/bimcraft-test/browser-cutters-more.mjs        (add --solid for the MW.1424 part alone, --join for MW.1522's)
 */
import fs from 'node:fs';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const rel = (a, b, e = 0.03) => Math.abs(a - b) <= e * Math.abs(b);
fs.mkdirSync('tmp/mw375', { recursive: true });
const browser = await launch({ webgl: true });
/** A signed-in tab on the lab; `layout` sets the workspace before the page's own scripts. */
async function tab(query, layout) {
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 1300 } });
  await ctx.addCookies(labCookie());
  if (layout) await ctx.addInitScript((l) => { try { localStorage.setItem('cc-workspace', l); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch (e) { /* none */ } }, layout);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.goto(BASE + '/lab/bimcraft' + query, { waitUntil: 'networkidle' });
  return { ctx, page, errors };
}
/** MW.1424: a solid as the cutter. An OBJ with a closed wedge (top sloping 900 → 1400) and an open one, a wall and a floor drawn over them. */
async function fromSolid() {
  console.log('== From a solid (MW.1424)');
  const shot = async (n) => page.screenshot({ path: 'tmp/mw375/mw1424-' + n + '.png' });
  const F = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
  const body = (name, dx, base, faces) => {   // OBJ is Y up: a plan point (x, y) at height h is written x h -y
    const P = [[1, -0.3, -0.1], [2, -0.3, -0.1], [2, 0.3, -0.1], [1, 0.3, -0.1], [1, -0.3, 0.9], [2, -0.3, 1.4], [2, 0.3, 1.4], [1, 0.3, 0.9]];
    return 'o ' + name + '\n' + P.map(([x, y, h]) => 'v ' + (x + dx) + ' ' + h + ' ' + -y).join('\n') + '\n' + faces.map((f) => 'f ' + f.map((i) => i + base).join(' ')).join('\n') + '\n';
  };
  fs.writeFileSync('tmp/mw375/wedge.obj', body('Wedge', 0, 0, F) + body('Gappy', 4, 8, F.slice(2)));
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 1600 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.cutters.hide'); localStorage.removeItem('bimcraft.walls'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  const settled = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); await page.waitForTimeout(500); };
  const openFile = async (f) => {
    await page.setInputFiles('[data-file]', f);
    const units = await page.waitForSelector('dialog[data-import-units]', { timeout: 8000 }).catch(() => null);
    if (units) { await page.selectOption('[data-iu-unit]', 'm'); await page.click('[data-iu-ok]'); }
    await page.waitForFunction(() => window.bimcraftPicture?.ext?.ed(), null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
    await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
    await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1200); await settled();
  };
  const commit = (src) => page.evaluate(async (src) => {
    const M = {};
    for (const [k, f] of [['OPS', 'model-ops'], ['MW', 'model-walls'], ['MF', 'model-floors'], ['MO', 'mass-options']]) M[k] = await import('/assets/apps/bimcraft/dev/' + f + '.js');
    const A = window.bimcraftPicture.ext, lv = A.S.data.levels;
    A.commit(new Function('M', 'lv', 'return ' + src)(M, lv), { label: 'Test', verb: 'Drew' });
  }, src);
  const read = () => page.evaluate(async () => {
    const CM = await import('/assets/apps/bimcraft/dev/cutters-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
    const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), pv = window.bimcraftPlan.view;
    const vol = {};
    for (const e of CM.candidatesOf(w)) if (e.kind !== 'mass') vol[e.kind] = (vol[e.kind] || 0) + CM.volumeOf(w, e.id);
    const src = CM.sourcesOf(w).map((s) => ({ ...s, key: window.bimcraftPicture.ext.kb() + s.id, vol: CM.volumeOf(w, s.id) }));
    const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    const xs = (pv.scene.walls || []).flatMap((x) => (x.pieces || []).flatMap((p) => p.map((q) => Math.round(q[0]))));
    return { vol, src, xs: [...new Set(xs)].sort((a, b) => a - b), wallArea: (pv.scene.walls || []).reduce((s, x) => s + (x.pieces || []).reduce((t, p) => t + area(p), 0), 0) / 1e6,
      list: CM.readCutters(w).map((c) => ({ guid: c.guid, key: window.bimcraftPicture.ext.kb() + c.id, shape: c.shape, problem: c.solid?.problem, n: c.openings.length, mode: c.mode, mass: c.massChanges })) };
  });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
  const drag = async (a, b) => { const [x0, y0] = await at(...a), [x1, y1] = await at(...b); await page.mouse.move(x0, y0, { steps: 2 }); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); await settled(); };
  const tool = async (n) => { await page.evaluate((n) => { const b = document.querySelector('[data-mtool="' + n + '"]'); b.closest('details')?.setAttribute('open', ''); b.click(); }, n); await page.waitForTimeout(400); };
  const pick = async (key) => { await page.evaluate((k) => { const A = window.bimcraftPicture.ext; A.host.select([k]); A.renderProps(); A.drawOverlay(); }, key); await page.waitForTimeout(400); };
  const look = async () => { await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale = 0.065; pv.cx = 3200; pv.cy = 0; pv.userMoved = true; pv.render(); }); await page.waitForTimeout(400); };
  const sectionLoss = () => page.evaluate(async () => {
    const WS = await import('/assets/apps/bimcraft/dev/wall-section-graphics.js'), CS = await import('/assets/apps/bimcraft/dev/cutters-shape.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
    const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), D = WS.sectionModel(w, window.bimcraftPicture.ext.S.data.levels[0].id, 0);
    const wall = D.walls[0], dir = [-1, 0], cut = { o: [1600, 0] };
    const area = (l) => Math.abs(l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6;
    const run = (c) => CS.cutSectionFaces(WS.wallSectionGraphics({ cuts: [{ key: wall.id, loops: [] }], bounds: null }, D.walls, [], [], { dir, cut }), c, cut, dir).cuts.filter((x) => x.key === wall.id).flatMap((x) => x.loops).reduce((s, l) => s + area(l), 0);
    return run(new Map()) - run(D.cutters);
  });

  await openFile('tmp/mw375/wedge.obj');
  await commit(`M.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: M.MW.typeAt('int-2x4', 200), height: 3000 })`); await settled();
  await commit(`M.MF.placeDrawnFloor({ storey: lv[0].guid, points: [[500, -1500], [3600, -1500], [3600, 1500], [500, 1500]], kind: 'concrete', thickness: 200 })`); await settled();
  await look();
  const R0 = await read();
  ok(R0.src.length === 2 && R0.vol.wall > 2 && R0.vol.drawnfloor > 1.5, 'the OBJ opened as two elements; a wall and a floor drawn', R0);
  await tool('cutter');
  await page.selectOption('[data-cutter-shape]', 'solid');
  ok(!(await page.isVisible('[data-cutter-width]')) && !(await page.isVisible('[data-cutter-base]')), 'From a solid: no sizes to type');
  ok(/mass or an imported solid/.test(await page.textContent('[data-model-hint]')), 'the hint says to click a solid', await page.textContent('[data-model-hint]'));
  await planClick(5700, 150);
  await shot('0-open-refused');
  let r = await read();
  ok(r.list.length === 0 && /not closed/.test(await page.textContent('[data-cutter-solidmsg]')) && await page.isVisible('[data-cutter-solidmsg]'), 'the open mesh is refused with a sentence', await page.textContent('[data-cutter-solidmsg]'));
  await shot('1-open');
  await planClick(1500, 200);
  r = await read();
  ok(r.list.length === 1 && r.list[0].shape === 'solid' && r.list[0].n === 2, 'a click on the wedge: wall and floor cut', r.list);
  ok(rel(R0.vol.wall - r.vol.wall, 0.2 * 1.15, 0.01), 'the wall loses 0.2 × 1000 × 1150 = 0.23 m³ (' + (R0.vol.wall - r.vol.wall).toFixed(4) + ')');
  ok(rel(R0.vol.drawnfloor - r.vol.drawnfloor, 0.06, 0.02), 'the floor loses 0.06 m³ (' + (R0.vol.drawnfloor - r.vol.drawnfloor).toFixed(4) + ')');
  ok(rel(R0.wallArea - r.wallArea, 0.2 * 0.4, 0.03) && r.xs.includes(1600) && r.xs.includes(2000), 'plan: the wall is cut where the solid crosses the cut height of 1200 (x 1600…2000)', [R0.wallArea - r.wallArea, r.xs]);
  const s1 = await sectionLoss();
  ok(rel(s1, 0.2 * 1.2, 0.03), 'a section at x 1600 loses 0.2 × 1.2 = 0.24 m² (' + s1.toFixed(4) + ' m²)');
  const sch = await page.evaluate(() => window.bimcraftPicture.ext.schedules().walls);
  ok(rel(parseFloat(String(sch.total[sch.head.indexOf('Cut by cutting solids')])), 0.23, 0.02), 'the walls schedule: 0.23 m³ cut', sch.total);
  await shot('2-cut');
  await page.evaluate(() => window.bimcraftElevEdit.open('elevation:south')); await page.waitForTimeout(1200);
  ok(await page.locator('[data-ev-cutter]').count() >= 6, 'the elevation draws its dashed edges', await page.locator('[data-ev-cutter]').count());
  await shot('3-elevation');
  await page.evaluate(() => window.bimcraftElevEdit.open(null)).catch(() => {}); await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1000); await look();

  console.log('== move 500, turn, hide the source');
  await tool('select'); await pick(r.list[0].key);
  ok(await page.isVisible('[data-mp-csource]') && /Wedge/.test(await page.textContent('[data-mp-csource]')), 'Properties name the source', await page.textContent('[data-mp-csource]').catch(() => null));
  const x0 = parseFloat((await page.inputValue('[data-mp-cx]')).replace(/[^0-9.-]/g, ''));
  await page.fill('[data-mp-cx]', String(x0 + 500)); await page.press('[data-mp-cx]', 'Enter'); await settled();
  let m = await read();
  ok(rel(R0.vol.wall - m.vol.wall, 0.23, 0.01) && m.xs.includes(2100) && m.xs.includes(2500) && !m.xs.includes(1600), 'moved 500 mm: 3D and plan follow (x 2100…2500)', [R0.vol.wall - m.vol.wall, m.xs]);
  await pick(m.list[0].key);
  await drag([2000, 0], [2500, 0]);
  m = await read();
  ok(m.xs.includes(2600) && m.xs.includes(3000), 'the middle grip dragged 500 along the wall: the source and cut follow', m.xs);
  const s2 = await sectionLoss();
  ok(s2 < 0.001, 'the section at x 1600 is whole again (the solid is now past it)', s2);
  await page.evaluate((k) => { const A = window.bimcraftPicture.ext; A.host.select([k]); }, m.src.find((x) => x.name === 'Wedge').key);
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('h'); await page.waitForTimeout(800);
  const hid = await page.evaluate(() => window.bimcraftPicture.ext.host.viewer().vis?.hidden.size);
  const h = await read();
  ok(hid >= 1 && rel(h.vol.wall, m.vol.wall, 1e-6) && rel(h.wallArea, m.wallArea, 1e-6), 'the source hidden: the cut stays', [hid, h.vol.wall, m.vol.wall]);
  await shot('4-hidden-source');

  console.log('== delete the source, undo');
  await pick(m.src.find((x) => x.name === 'Wedge').key);
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();
  let d = await read();
  ok(d.src.length === 1 && d.list[0].problem === 'missing' && d.list[0].n === 0 && rel(d.vol.wall, R0.vol.wall, 1e-6), 'deleted: the cut goes, the cutter says missing', d);
  await pick(d.list[0].key);
  ok(/Source missing/.test(await page.textContent('[data-mp-csource]')) && /is gone/.test(await page.textContent('[data-mp-csolidmsg]')), 'Properties say the source is missing');
  await shot('5-missing');
  await page.keyboard.press('Control+z'); await settled();
  d = await read();
  ok(d.src.length === 2 && d.list[0].n === 2 && rel(d.vol.wall, m.vol.wall, 1e-4), 'undo brings both back', d.list);

  console.log('== save, reopen');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  await dl.saveAs('tmp/mw375/mw1424.ifc');
  const text = fs.readFileSync('tmp/mw375/mw1424.ifc', 'utf8');
  ok(/IFCOPENINGELEMENT/.test(text) && /IFCTRIANGULATEDFACESET/.test(text) && /'Source'/.test(text), 'the IFC: openings with a face set and the reference to the source');
  await page.reload({ waitUntil: 'networkidle' });
  await openFile('tmp/mw375/mw1424.ifc'); await look();
  const o = await read();
  ok(o.list.length === 1 && o.list[0].n === 2 && o.list[0].problem === '' && rel(o.vol.wall, m.vol.wall, 1e-3) && o.xs.includes(2600), 'reopened: the cut and the link are there', o);
  await shot('6-reopened');

  console.log('== a click in 3D, and Keep inside on a mass');
  await tool('select'); await pick(o.list[0].key); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();
  let q = await read();
  ok(q.list.length === 0 && rel(q.vol.wall, R0.vol.wall, 1e-4) && q.src.length === 2, 'deleting the cutter heals the wall and keeps the solid', q);
  await page.evaluate(() => document.querySelector('[data-model-layout="split"]')?.click()); await page.waitForTimeout(1500); await settled();
  await page.evaluate(() => document.querySelector('[data-toolbar] [data-view="top"]')?.click()); await page.waitForTimeout(1500);
  await tool('cutter'); await page.selectOption('[data-cutter-shape]', 'solid');
  const pt = await page.evaluate(async () => {
    const CM = await import('/assets/apps/bimcraft/dev/cutters-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'), { apply4 } = await import('/assets/apps/bimcraft/dev/ifc-util.js');
    const A = window.bimcraftPicture.ext, ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), s = CM.sourcesOf(w).find((x) => x.name === 'Wedge');
    const P = CM.worldPoints(w, s.id), c = [0, 1, 2].map((k) => (Math.min(...P.map((p) => p[k])) + Math.max(...P.map((p) => p[k]))) / 2);
    const top = Math.max(...P.map((p) => p[2])), y = Math.max(...P.map((p) => p[1]));
    const v = apply4(ed.api.GetCoordinationMatrix(ed.mid), c[0] / 1000, top / 1000 - 0.2, -(y / 1000 - 0.05)), qq = A.host.viewer().project(v);
    return qq && [qq.x, qq.y];
  });
  if (pt) { await page.mouse.click(pt[0], pt[1]); await settled(); }
  q = await read();
  ok(q.list.length === 1 && q.list[0].n === 2, 'a click on the solid in 3D makes it the cutter', [pt, q.list]);
  await shot('7-3d');
  await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1000); await look();
  await commit(`M.MO.addMassOption({ name: 'M', pts: [[1500, -2000], [8000, -2000], [8000, 2000], [1500, 2000]], floors: 1, floorHeight: 3000 })`); await settled();
  await tool('select'); q = await read(); await pick(q.list[0].key);
  await page.selectOption('[data-mp-cmode]', 'keep'); await settled();
  q = await read();
  const delta = q.list[0].mass[0]?.delta;
  ok(rel(delta, -(78 - 0.69), 0.005) && rel(q.vol.wall, R0.vol.wall, 1e-4), 'Keep inside: the mass 78 m³ becomes the 0.69 m³ overlap, the wall whole (' + delta + ')', q);
  await shot('8-keep');
  const help = await page.evaluate(async () => (await (await fetch('/assets/apps/bimcraft/dev/help/help.js', { cache: 'no-store' })).text()).includes('From a solid'));
  ok(help, 'the help has From a solid');
  ok(!errors.length, 'no page error', errors);
  await ctx.close();
}
/** MW.1522: Add and Keep inside on a wall and a floor, in the lab. */
async function joinWalls() {
  console.log('== Walls and floors: Add and Keep inside (MW.1522)');
  fs.mkdirSync('tmp/mw1522', { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 1600 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage(), errors = [];
  const shot = async (n) => page.screenshot({ path: 'tmp/mw1522/' + n + '.png' });
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.cutters.hide'); localStorage.removeItem('bimcraft.walls'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  const settled = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); await page.waitForTimeout(500); };
  const openFile = async (file) => {
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => window.bimcraftPicture?.ext?.ed(), null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
    await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
    await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1200); await settled();
  };
  const blank = async (schema) => {
    const text = await page.evaluate(async (schema) => {
      const N = await import('/assets/apps/bimcraft/dev/new-model.js');
      const t = N.newBuilding({ name: 'Join', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 'join.ifc', now: new Date() });
      return schema === 'IFC2X3' ? t.replace(/FILE_SCHEMA\(\('IFC4[^']*'\)\)/, "FILE_SCHEMA(('IFC2X3'))") : t;
    }, schema);
    return { name: 'join-' + schema + '.ifc', mimeType: 'application/x-step', buffer: Buffer.from(text) };
  };
  const commit = (src) => page.evaluate(async (src) => {
    const M = {};
    for (const [k, f] of [['OPS', 'model-ops'], ['MF', 'model-floors'], ['SO', 'spaces-ops'], ['RP', 'res-roofplane'], ['RS', 'res-sheets']]) M[k] = await import('/assets/apps/bimcraft/dev/' + f + '.js');
    const A = window.bimcraftPicture.ext, lv = A.S.data.levels;
    A.commit(new Function('M', 'lv', 'return ' + src)(M, lv), { label: 'Test', verb: 'Drew' });
  }, src);
  const read = () => page.evaluate(async () => {
    const CM = await import('/assets/apps/bimcraft/dev/cutters-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'), MW = await import('/assets/apps/bimcraft/dev/model-walls.js'), MF = await import('/assets/apps/bimcraft/dev/model-floors.js');
    const A = window.bimcraftPicture.ext, ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), pv = window.bimcraftPlan.view;
    const walls = MW.readWalls(w), wall = walls.find((x) => !x.bulge), floor = MF.readDrawnFloors(w)[0];
    const net = (id, set) => { const d = w.defNamed(id, set); for (const h of d?.line.Quantities || []) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetVolume') return Number(q.VolumeValue.value ?? q.VolumeValue); } return null; };
    const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6;
    const rows = (pv.scene.walls || []).filter((r) => r.key === A.kb() + wall?.id);
    const sym = (pv.scene.symbols || []).filter((q) => q.cutEdge).flatMap((q) => q.lines).flatMap((l) => (Array.isArray(l[0]) ? l : [[l[0], l[1]], [l[2], l[3]]]));
    return { wall: wall && CM.volumeOf(w, wall.id), floor: floor && CM.volumeOf(w, floor.id), net: wall && net(wall.id, 'Qto_WallBaseQuantities'), wallId: wall?.id, floorId: floor?.id, wallGuid: wall?.guid, floorGuid: floor?.guid,
      plan: rows.flatMap((r) => r.pieces || []).reduce((s, p) => s + area(p), 0), layers: rows.flatMap((r) => r.layers || []).map((l) => [l.index, +l.polys.reduce((s, p) => s + area(p), 0).toFixed(4), l.hatch?.length || 0]),
      floorLines: sym.length, floorBox: sym.length ? [0, 1].flatMap((k) => [Math.round(Math.min(...sym.map((p) => p[k]))), Math.round(Math.max(...sym.map((p) => p[k])))]) : null,
      list: CM.readCutters(w).map((c) => ({ guid: c.guid, key: A.kb() + c.id, mode: c.mode, layer: c.layer, n: c.openings.length, failed: c.failed, targets: c.targets })) };
  });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
  const tool = async (n) => { await page.evaluate((n) => { const b = document.querySelector('[data-mtool="' + n + '"]'); b.closest('details')?.setAttribute('open', ''); b.click(); }, n); await page.waitForTimeout(400); };
  const pick = async (key) => { await tool('select'); await page.evaluate((k) => { const A = window.bimcraftPicture.ext; A.host.select([k]); A.renderProps(); A.drawOverlay(); }, key); await page.waitForTimeout(500); };
  const look = async (cx = 3000, cy = 0, scale = 0.14) => { await page.evaluate(([cx, cy, scale]) => { const pv = window.bimcraftPlan.view; pv.scale = scale; pv.cx = cx; pv.cy = cy; pv.userMoved = true; pv.render(); }, [cx, cy, scale]); await page.waitForTimeout(500); };
  const type = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Tab'); await settled(); };
  const textOf = (sel) => page.textContent(sel).catch(() => null);
  const sectionLoops = () => page.evaluate(async () => {
    const WS = await import('/assets/apps/bimcraft/dev/wall-section-graphics.js'), CS = await import('/assets/apps/bimcraft/dev/cutters-shape.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
    const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), D = WS.sectionModel(w, window.bimcraftPicture.ext.S.data.levels[0].id, 0);
    const wall = D.walls[0], dir = [-1, 0], cut = { o: [1600, 0] };
    const area = (l) => Math.abs(l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6;
    const out = CS.cutSectionFaces(WS.wallSectionGraphics({ cuts: [{ key: wall.id, loops: [] }], bounds: null }, D.walls, [], [], { dir, cut }), D.cutters, cut, dir).cuts.filter((x) => x.key === wall.id).flatMap((x) => x.loops);
    return { rings: out.length, area: out.reduce((s, l) => s + area(l), 0) };
  });
  const elevation = async (key, name) => { await page.evaluate((k) => window.bimcraftElevEdit.open(k), key); await page.waitForTimeout(2000);
    const drawn = await page.evaluateHandle(() => [...document.querySelectorAll('svg')].map((s) => [s, s.getBoundingClientRect()]).filter(([s, b]) => b.width > 300 && b.height > 100 && s.querySelector('path')).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)[0]?.[0] || document.body);
    await drawn.asElement().scrollIntoViewIfNeeded(); await drawn.asElement().screenshot({ path: 'tmp/mw1522/' + name + '.png' }); const n = await page.evaluate(() => document.querySelectorAll('[data-ev-cutter]').length); await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1200); await settled(); return n; };
  const view3d = async (name, dir = 'front') => { await page.evaluate(() => document.querySelector('[data-model-layout="split"]')?.click()); await page.waitForTimeout(1500); await settled(); await page.evaluate(() => document.querySelector('[data-toolbar] [data-view="iso"]')?.click()); await page.waitForTimeout(300); await page.evaluate((d) => document.querySelector('[data-toolbar] [data-view="' + d + '"]')?.click(), dir); await page.waitForTimeout(1500); await shot(name); await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1000); await settled(); };
  const schedule = () => page.evaluate(() => { const s = window.bimcraftPicture.ext.schedules().walls; return { head: s.head, total: s.total }; });
  const col = (s, name) => parseFloat(String(s.total[s.head.indexOf(name)]));

  const model = async () => {
    await commit(`M.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'ext-300', height: 3000 })`); await settled();
    const r = await read();
    await commit(`M.OPS.placeOpening({ wall: '${r.wallGuid}', typeKey: 'door-single', offset: 4000, width: 900, height: 2100, sill: 0 })`); await settled();
    await commit(`M.MF.placeDrawnFloor({ storey: lv[0].guid, points: [[0, 2000], [6000, 2000], [6000, 6000], [0, 6000]], kind: 'concrete', thickness: 250 })`); await settled();
  };
  const ghosts = async (show) => { await page.evaluate((show) => window.bimcraftCutters.setHidden(!show), show); await page.waitForTimeout(700); };
  const fine = async () => {
    await page.evaluate(() => { const S = window.bimcraftPlan.state; window.bimcraftViews.api.openRange(S.data.levels.find((l) => l.id === S.level).guid); });
    await page.waitForSelector('dialog[open] select[data-pv-detail]');
    await page.selectOption('dialog[open] select[data-pv-detail]', 'fine');
    await page.click('dialog[open] [data-pv-ok]'); await settled();
  };
  await openFile(await blank('IFC4'));
  await model(); await fine(); await look();
  const R0 = await read();
  ok(R0.wall > 4.5 && R0.floor > 5.9, 'a 6 × 3 × 0.3 wall with a door and a 6 × 4 × 0.25 floor', R0);
  await view3d('0-before');

  console.log('-- (a) a 600 box half in the wall, Add');
  await tool('cutter');
  await page.selectOption('[data-cutter-preset]', 'free'); await page.selectOption('[data-cutter-shape]', 'box');
  for (const [a, v] of [['width', '600'], ['depth', '600'], ['height', '3000'], ['base', '0']]) await type('[data-cutter-' + a + ']', v);
  await planClick(1500, 100);
  let r = await read();
  ok(r.list.length === 1, 'placed by a click on the wall (Cut)', r.list);
  await pick(r.list[0].key);
  ok(await page.isVisible('[data-mp-cmode]') && /Roofs and ceilings take Cut only/.test(await textOf('[data-mp-cmodenote]')), 'the card offers the modes for a wall', await textOf('[data-mp-cmodenote]'));
  await page.selectOption('[data-mp-cmode]', 'add'); await settled(); await pick(r.list[0].key);
  r = await read();
  const layer = await page.evaluate(() => document.querySelector('[data-mp-clayer]')?.selectedOptions[0].textContent);
  ok(/175/.test(layer), 'Material of: the thickest structural layer is picked', layer);
  ok(rel(r.wall - R0.wall, 0.54, 0.01) && rel(r.net - R0.net, 0.54, 0.01), 'the wall grows by 1.08 − 0.54 = 0.54 m³, NetVolume too (' + (r.wall - R0.wall).toFixed(4) + ', ' + (r.net - R0.net).toFixed(4) + ')', r);
  let sch = await schedule();
  ok(rel(col(sch, 'Added by solids'), 0.54, 0.01), 'the walls schedule: Added by solids 0.54', sch);
  ok(rel(r.plan - R0.plan, 0.18, 0.01), 'plan: the outline takes in the pier, + 0.6 × 0.3 m² (' + (r.plan - R0.plan).toFixed(4) + ')', r.layers);
  const core = (x) => x.layers.find((l) => l[0] === 2) || [2, 0, 0];
  ok(core(r)[1] > core(R0)[1] + 0.2 && core(r)[2] > core(R0)[2], 'plan at fine detail: the 175 layer takes the pier and hatches it', [core(R0), core(r)]);
  await ghosts(false); await look(1500, 0, 0.6); await shot('1-add-plan'); 
  let sec = await sectionLoops();
  ok(sec.rings === 1 && rel(sec.area, 0.6 * 3, 0.01), 'section at x 1600: one outline, 600 × 3000', sec);
  await look();
  await commit(`M.RS.placeSectionLine({ level: lv[0].guid, a: [1600, -1200], b: [1600, 1200] })`); await settled();
  const secGuid = await page.evaluate(async () => { const RS = await import('/assets/apps/bimcraft/dev/res-sheets.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const ed = window.bimcraftPicture.ext.ed(); return RS.readSectionLines(new ModelWriter(ed.W, ed.api, ed.mid))[0]?.guid; });
  await elevation('section:' + secGuid, '1-add-section');
  await page.evaluate((k) => window.bimcraftElevEdit.open(k), 'section:' + secGuid); await page.waitForTimeout(2500);
  const through = await page.evaluate(() => [...document.querySelectorAll('path.ev-ln')].flatMap((p) => p.getAttribute('d').split('M').filter(Boolean)).map((s) => s.split('L').map((q) => q.split(' ').map(Number))).filter(([a, b]) => Math.abs(a[0] - b[0]) < 1 && a[0] > -149 && a[0] < 449 && Math.abs(a[1] - b[1]) > 100).length);
  ok(through === 0, 'section view: no line shows through the wall and pier', through);
  await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(1200); await settled();
  await elevation('elevation:south', '1-add-elevation');
  await view3d('1-add-3d');
  await ghosts(true);

  console.log('-- (b) move it, (c) over the door');
  await pick(r.list[0].key);
  await type('[data-mp-cx]', '2500');
  let m = await read();
  ok(rel(m.wall - R0.wall, 0.54, 0.01) && rel(m.plan - R0.plan, 0.18, 0.01), 'moved: the wall follows in 3D and plan', [m.wall - R0.wall, m.plan - R0.plan]);
  await pick(m.list[0].key);
  await type('[data-mp-cx]', '4450');
  m = await read();
  ok(rel(m.wall - R0.wall, 0.54 - 0.6 * 0.3 * 2.1, 0.02) && Math.abs(m.plan - R0.plan) < 0.01, 'over the door: the door still goes through, nothing stands in it at the cut height', [m.wall - R0.wall, m.plan - R0.plan]);
  await ghosts(false); await look(4450, 0, 0.6); await shot('2-door-plan'); await view3d('2-door-3d'); await ghosts(true);

  console.log('-- (h) delete the solid');
  await look(); await pick(m.list[0].key); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();
  m = await read();
  ok(!m.list.length && rel(m.wall, R0.wall, 1e-6) && rel(m.net, R0.net, 1e-6) && rel(m.plan, R0.plan, 1e-6), 'deleted: the wall is whole again', m);

  console.log('-- (d) a cylinder of radius 2 m, Keep inside, the wall ticked');
  await tool('cutter');
  await page.selectOption('[data-cutter-shape]', 'cylinder'); await page.check('[data-cutter-through]');
  for (const [a, v] of [['diameter', '4000'], ['base', '-500']]) await type('[data-cutter-' + a + ']', v);
  await planClick(3000, 0);
  r = await read();
  await pick(r.list[0].key);
  await page.selectOption('[data-mp-cmode]', 'keep'); await settled(); await pick(r.list[0].key);
  r = await read();
  ok(rel(r.wall, R0.wall, 1e-6) && await page.isDisabled('[data-mp-ctargets]') && /ticked below/.test(await textOf('[data-mp-ckeepwhy]')), 'Keep inside: "everything it touches" is off, with the reason; nothing trimmed yet', [r.wall, R0.wall, r.list]);
  await page.check('[data-mp-ctarget="' + R0.wallGuid + '"]'); await settled(); await pick(r.list[0].key);
  r = await read();
  ok(r.list[0].n === 1 && !r.list[0].failed.length && r.wall < R0.wall - 0.5 && rel(r.net, R0.net - (R0.wall - r.wall), 0.005), 'ticked: trimmed; NetVolume equals the mesh (' + r.wall.toFixed(4) + ' / ' + r.net?.toFixed(4) + ')', r);
  sch = await schedule();
  ok(rel(col(sch, 'Cut by cutting solids'), R0.wall - r.wall, 0.01) && rel(col(sch, 'Net area'), r.wall / 0.3, 0.01), 'the walls schedule: the trimmed volume and the trimmed net area', sch);
  ok(r.plan > 0 && r.plan < R0.plan - 0.2, 'plan: the wall ends at the circle (' + r.plan.toFixed(3) + ' of ' + R0.plan.toFixed(3) + ' m²)');
  await ghosts(false); await look(); await shot('3-keep-plan');
  sec = await sectionLoops();
  ok(sec.area > 0.3 && sec.area < 0.9, 'section at x 1600: less than the full 0.9 m² height (' + sec.area.toFixed(3) + ')', sec);
  await elevation('section:' + secGuid, '3-keep-section');
  await elevation('elevation:south', '3-keep-elevation');
  await view3d('3-keep-3d');
  await ghosts(true);
  await pick(r.list[0].key); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();

  console.log('-- (e) the floor: a plinth under it, and a circle');
  r = await read();
  await commit(`M.SO.placeCutterOp({ shape: 'box', width: 1000, depth: 1000, height: 200, storey: lv[0].guid, origin: [1000, 3000, -450], angles: [0, 0, 0], mode: 'add' })`); await settled();
  let f = await read();
  ok(rel(f.floor - R0.floor, 0.2, 0.01) && f.floorLines > 0 && f.floorBox.join() === '500,1500,2500,3500', 'a plinth under the floor: + 0.2 m³, its outline in the plan', [f.floor - R0.floor, f.floorBox]);
  await ghosts(false); await look(3000, 4000, 0.12); await shot('4-plinth-plan'); await view3d('4-plinth-3d', 'left'); await ghosts(true);
  await pick(f.list[0].key); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();
  await commit(`M.SO.placeCutterOp({ shape: 'cylinder', diameter: 3000, height: 1000, storey: lv[0].guid, origin: [3000, 4000, -600], angles: [0, 0, 0], mode: 'keep', targets: ['${R0.floorGuid}'] })`); await settled();
  f = await read();
  ok(rel(f.floor, Math.PI * 1.5 * 1.5 * 0.25, 0.005) && f.floorBox?.join() === '1500,4500,2500,5500', 'the floor trimmed to the circle', [f.floor, f.floorBox]);
  const outline = await page.evaluate((id) => { const A = window.bimcraftPicture.ext, sym = window.bimcraftPlan.view.scene.symbols.filter((q) => q.key === A.kb() + id); const p = sym.flatMap((q) => [...(q.lines || []), ...(q.thin || [])]); return { n: sym.length, x: [Math.round(Math.min(...p.map((l) => l[0]))), Math.round(Math.max(...p.map((l) => l[0])))] }; }, R0.floorId);
  ok(outline.n === 1 && outline.x.join() === '1500,4500', 'plan: the floor itself is drawn as the circle, not its old rectangle', outline);
  await ghosts(false); await look(3000, 4000, 0.12); await shot('5-circle-plan'); await view3d('5-circle-3d', 'top'); await ghosts(true);
  await pick(f.list[0].key); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settled();
  f = await read();
  ok(rel(f.floor, R0.floor, 1e-6) && !f.list.length, 'deleted: the floor is whole', f);

  console.log('-- (f) a roof and a curved wall refuse Add');
  await commit(`M.RP.placeRoofPlane({ level: lv[0].guid, points: [[9000, -2000], [12000, -2000], [12000, 2000], [9000, 2000]], pitch: 0, base: 3000, thickness: 200 })`); await settled();
  await commit(`M.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [9000, 5000], b: [12000, 5000], bulge: 0.5 }], typeKey: 'ext-300', height: 3000 })`); await settled();
  await commit(`M.SO.placeCutterOp({ shape: 'box', width: 600, depth: 600, height: 4000, storey: lv[0].guid, origin: [10500, 0, 1000], angles: [0, 0, 0], mode: 'add' })`); await settled();
  r = await read(); await pick(r.list[0].key);
  ok(/a roof takes Cut only/.test(await textOf('[data-mp-ccut]')), 'the card says a roof takes Cut only', await textOf('[data-mp-ccut]'));
  await page.keyboard.press('Control+z'); await settled();
  await commit(`M.SO.placeCutterOp({ shape: 'box', width: 4000, depth: 4000, height: 2000, storey: lv[0].guid, origin: [10500, 5000, 0], angles: [0, 0, 0], mode: 'add' })`); await settled();
  r = await read(); await pick(r.list[0].key);
  ok(r.list[0].n === 0 && /a curved wall cannot be/.test(await textOf('[data-mp-ccut]')), 'and a curved wall', await textOf('[data-mp-ccut]'));
  await shot('6-refused');
  await page.keyboard.press('Control+z'); await settled();

  console.log('-- (g) save, reopen, IFC4 and IFC2x3');
  for (const schema of ['IFC4', 'IFC2X3']) {
    if (schema === 'IFC2X3') { await page.reload({ waitUntil: 'networkidle' }); await openFile(await blank(schema)); await model(); }
    const g = await read();
    await commit(`M.SO.placeCutterOp({ shape: 'box', width: 600, depth: 600, height: 3000, storey: lv[0].guid, origin: [1500, 150, 0], angles: [0, 0, 0], mode: 'add', layer: 1 })`); await settled();
    await commit(`M.SO.placeCutterOp({ shape: 'cylinder', diameter: 4000, height: 1000, storey: lv[0].guid, origin: [3000, -500, 1000], angles: [-90, 0, 0], mode: 'keep', targets: ['${g.wallGuid}'] })`); await settled();
    await look();
    const was = await read(), wsch = await schedule();
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click()),
      page.getByRole('button', { name: 'Save anyway' }).click({ timeout: 8000 }).catch(() => {})]);
    const file = 'tmp/mw1522/' + schema + '.ifc';
    await dl.saveAs(file);
    const text = fs.readFileSync(file, 'utf8');
    ok(text.includes("FILE_SCHEMA(('" + schema) && /IFCPROJECTIONELEMENT\(/.test(text) && /IFCRELPROJECTSELEMENT\(/.test(text), schema + ': the file holds a projection element and its relation');
    await page.reload({ waitUntil: 'networkidle' });
    await openFile(file); await look();
    const now = await read(), nsch = await schedule();
    ok(now.list.length === 2 && now.list.map((c) => c.mode).join() === 'add,keep' && now.list[0].layer === 1 && rel(now.wall, was.wall, 0.002) && rel(now.net, was.net, 0.002) && rel(now.plan, was.plan, 0.002) && nsch.total.join() === wsch.total.join(), schema + ' reopened: the same solids, volumes, plan and schedule', [was, now, wsch.total, nsch.total]);
    await shot('7-reopened-' + schema);
  }
  ok(!errors.length, 'no page error', errors);
}
if (process.argv.includes('--join')) {
  try { await joinWalls(); } catch (e) { fail++; console.log('  FAIL script: ' + (e.stack || e.message)); }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
}
if (process.argv.includes('--solid')) {
  try { await fromSolid(); } catch (e) { fail++; console.log('  FAIL script: ' + (e.stack || e.message)); }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close();
  process.exit(fail ? 1 : 0);
}
try {
  console.log('== CUTTER typed in the Duncan layout (a layout with a command line)');
  {
    const d = await tab('', 'duncan');
    await d.page.click('[data-empty] [data-new]'); await d.page.waitForSelector('dialog.bc-new'); await d.page.click('[data-new-ok]');
    await d.page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 60000 }); await d.page.waitForTimeout(1500);
    const box = await d.page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await d.page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });   // the drawing commands work with Draw on
    await d.page.waitForTimeout(500);
    await d.page.mouse.move(...box);
    await d.page.keyboard.type('CUTTER'); await d.page.keyboard.press('Enter'); await d.page.waitForTimeout(800);
    ok(await d.page.evaluate(() => window.bimcraftPlan.state.tool) === 'cutter', 'the word starts the tool', await d.page.evaluate(() => window.bimcraftPlan.state.tool));
    ok(!d.errors.length, 'no page error', d.errors);
    await d.ctx.close();
  }
  const { page, errors } = await tab('?space=paper&workspace=standard', 'standard');   // the classic window: its own tool rows
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.cutters.hide'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  console.log(await machine(page));
  const settled = async () => { await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); await page.waitForTimeout(500); };
  await page.click('[data-empty] [data-new]'); await page.waitForSelector('dialog.bc-new'); await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.evaluate(() => document.querySelector('[data-model-layout="plan"]')?.click()); await page.waitForTimeout(800);
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 60000 }); await settled();
  const commit = (src) => page.evaluate(async (src) => {
    const M = {};
    for (const [k, f] of [['OPS', 'model-ops'], ['MW', 'model-walls'], ['MEP', 'mep-model']]) M[k] = await import('/assets/apps/bimcraft/dev/' + f + '.js');
    const A = window.bimcraftPicture.ext, lv = A.S.data.levels;
    A.commit(new Function('M', 'lv', 'return ' + src)(M, lv), { label: 'Test', verb: 'Drew' });
  }, src);
  const read = () => page.evaluate(async () => {
    const CM = await import('/assets/apps/bimcraft/dev/cutters-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
    const ed = window.bimcraftPicture.ext.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
    return { wall: CM.candidatesOf(w).filter((e) => e.kind === 'wall').reduce((s, e) => s + CM.volumeOf(w, e.id), 0), list: CM.readCutters(w) };
  });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); await settled(); };
  const tool = async (n) => { await page.evaluate((n) => { const b = document.querySelector('[data-mtool="' + n + '"]'); b.closest('details')?.setAttribute('open', ''); b.click(); }, n); await page.waitForTimeout(300); };
  await commit(`M.OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 0], b: [8000, 0] }], typeKey: M.MW.typeAt('int-2x4', 200), height: 3000 })`); await settled();
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale = 0.08; pv.cx = 1500; pv.cy = 0; pv.userMoved = true; pv.render(); });

  await tool('cutter');
  ok(await page.isVisible('[data-mopts="cutter"]'), 'the options row shows', await page.evaluate(() => { const r = document.querySelector('[data-mopts="cutter"]'), chain = []; for (let e = r; e && e !== document.body; e = e.parentElement) if (e.hidden || getComputedStyle(e).display === 'none') chain.push(e.tagName + '.' + e.className + (e.hidden ? ' hidden' : '')); const s = window.bimcraftPlan.state; return { row: !!r, chain, tool: s.tool, on: s.on, layout: s.layout, btn: !!document.querySelector('[data-mtool="cutter"]') }; }));
  console.log('== an outline, clicked in the plan');
  const v0 = (await read()).wall;
  await page.selectOption('[data-cutter-shape]', 'outline');
  await page.fill('[data-cutter-height]', '800'); await page.press('[data-cutter-height]', 'Tab');
  await page.fill('[data-cutter-base]', '1000'); await page.press('[data-cutter-base]', 'Tab');
  for (const q of [[1000, -500], [2000, -500], [2000, 500], [1000, 500]]) await planClick(...q);
  await page.keyboard.press('Enter'); await settled();
  let r = await read();
  ok(r.list.length === 1 && r.list[0].shape === 'outline' && rel(v0 - r.wall, 1 * 0.2 * 0.8), 'a 1000 × 800 outline cuts 0.16 m³ right through (' + (v0 - r.wall).toFixed(4) + ')', r.list);

  console.log('== the walls schedule takes the through cut off the net area');
  const sch = await page.evaluate(() => window.bimcraftPicture.ext.schedules().walls);
  const num = (name) => parseFloat(String(sch.total[sch.head.indexOf(name)]).replace(',', '.'));
  ok(rel(num('Gross area') - num('Net area'), 0.8, 0.02) && rel(num('Deductions'), 0.8, 0.02), 'gross − net = 1 × 0.8 = 0.8 m²', sch);

  console.log('== a sleeve sized from a picked round duct');
  await commit(`M.MEP.placeRun({ storey: lv[0].guid, kind: 'duct', system: 'supply', shape: 'round', w: 200, points: [[6000, -1500, 1200], [6000, -600, 1200]] })`); await settled();
  await tool('select');
  const picked = await page.evaluate(async () => {
    const M = await import('/assets/apps/bimcraft/dev/mep-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js');
    const A = window.bimcraftPicture.ext, ed = A.ed(), run = M.readRuns(new ModelWriter(ed.W, ed.api, ed.mid))[0];
    if (!run) return null;
    A.host.select([A.kb() + (run.parts[0] ?? run.id)]); A.renderProps();
    return { w: M.sectionOf(run).w };
  });
  await tool('cutter'); await page.waitForTimeout(300);
  const dia = await page.inputValue('[data-cutter-diameter]');
  ok(!!picked && await page.inputValue('[data-cutter-preset]') === 'round' && parseFloat(dia) === Math.round(picked.w + 50), 'round sleeve, diameter = the duct + 25 mm all round', [picked, dia]);

  console.log('== a click on the wall face in 3D');
  await tool('select'); await page.evaluate(() => window.bimcraftPicture.ext.host.select([]));   // a picked duct would set the sleeve again
  await page.evaluate(() => document.querySelector('[data-model-layout="split"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-toolbar] [data-view="front"]').click()); await page.waitForTimeout(1500);
  await tool('cutter');   // the sizes are typed with the tool in hand: its row shows only then
  await page.selectOption('[data-cutter-preset]', 'free'); await page.selectOption('[data-cutter-shape]', 'box');
  for (const [a, v] of [['width', '600'], ['depth', '300'], ['height', '400']]) { await page.fill('[data-cutter-' + a + ']', v); await page.press('[data-cutter-' + a + ']', 'Tab'); }
  ok(await page.evaluate(() => window.bimcraftPlan.state.on && window.bimcraftPlan.state.tool === 'cutter'), 'split view, the tool in hand');
  const pt = await page.evaluate(async () => {
    const { apply4 } = await import('/assets/apps/bimcraft/dev/ifc-util.js');
    const A = window.bimcraftPicture.ext, ed = A.ed(), p = apply4(ed.api.GetCoordinationMatrix(ed.mid), 4, 1.5, 0.1);
    const q = A.host.viewer().project(p);
    return q && [q.x, q.y];
  });
  const b4 = await read();
  if (pt) { await page.mouse.click(pt[0], pt[1]); await settled(); }
  r = await read();
  ok(r.list.length === b4.list.length + 1 && rel(b4.wall - r.wall, 0.6 * 0.4 * 0.15, 0.05), 'a recess where the face was clicked: 0.036 m³ (' + (b4.wall - r.wall).toFixed(4) + ')', [pt, r.list.length]);
  await page.screenshot({ path: 'tmp/mw375/11-3d.png' });

  console.log('== the help topic');
  const help = await page.evaluate(async () => { const t = await (await fetch('/assets/apps/bimcraft/dev/help/help.js', { cache: 'no-store' })).text(); return t.includes('cutting-solids') && t.includes('Sleeves for pipes and ducts'); });
  ok(help, 'Cutting solids is in the app’s help');
  ok(!errors.length, 'no page error', errors);
} catch (e) { fail++; console.log('  FAIL script: ' + (e.stack || e.message)); }
console.log(pass + ' ok, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

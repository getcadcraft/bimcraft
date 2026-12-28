#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-view3d-lines.mjs — MW.1631 (0.16): a saved 3D view placed on a sheet as a line drawing, in the real /lab page. Sample house with one
 * round column added; views with a section box, a pale phase, an exploded view and a camera in a room; PDF, DWG, DXF (opened in lab CadCraft);
 * back to Picture; save the IFC and reopen.   node tools/bimcraft-test/browser-view3d-lines.mjs --part a|c|e|b|d [--shots <dir>]   (c uses the file a saved)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const HOUSE = path.join(REPO, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc');
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'a';   // a = the street view and its PDF, c = after a: reopen, DWG and DXF, b = section box and exploded, d = room and pale phase (each under 5 minutes on a loaded server)
const A = PART === 'a', B = PART === 'b' || PART === 'd', C = PART === 'c', T0 = Date.now();
const step = (s) => console.log('== ' + s + ' (' + Math.round((Date.now() - T0) / 1000) + ' s)');
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : path.join(REPO, 'tmp/shots/bimcraft-view3d-lines');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + JSON.stringify(d).slice(0, 600) : '')); } };

// the sample house with a round column (400 mm) standing in front of it, at COL (mm, project axes)
const COL = process.env.COL ? process.env.COL.split(',').map(Number) : [2000, -2500];
const IFC = path.join(SHOTS, 'house-column.ifc');
{
  let s = fs.readFileSync(HOUSE, 'utf8');
  const add = [`#9001=IFCCARTESIANPOINT((0.,0.));`, `#9002=IFCAXIS2PLACEMENT2D(#9001,$);`, `#9003=IFCCIRCLEPROFILEDEF(.AREA.,$,#9002,200.);`, `#9004=IFCCARTESIANPOINT((${COL[0]}.,${COL[1]}.,0.));`,
    `#9005=IFCAXIS2PLACEMENT3D(#9004,$,$);`, `#9006=IFCLOCALPLACEMENT(#25,#9005);`, `#9007=IFCDIRECTION((0.,0.,1.));`];
  add.push(`#9008=IFCEXTRUDEDAREASOLID(#9003,$,#9007,2800.);`, `#9009=IFCSHAPEREPRESENTATION(#15,'Body','SweptSolid',(#9008));`, `#9010=IFCPRODUCTDEFINITIONSHAPE($,$,(#9009));`, `#9011=IFCCOLUMN('2Yk3qmv5n1QxWcOlumn0x1',#5,'Round column',$,$,#9006,#9010,$,$);`);
  s = s.replace('(#59,#110,#175,', '(#9011,#59,#110,#175,').replace(/ENDSEC;\s*END-ISO-10303-21;\s*$/, add.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n');
  fs.writeFileSync(IFC, s);
}

const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimview3dlines'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
await ctx.addInitScript(() => { try { for (const [k, v] of Object.entries({ 'cc-autofocus': 'off', 'bimcraft.sheets.paper': 'a3', 'cc-newhere': 'skipped', 'cc-tours': 'off', 'bimcraft.model.units': 'mm' })) localStorage.setItem(k, v); } catch (e) { /* private mode */ } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429|favicon/.test(m.text())) errors.push('console ' + m.text()); if (/sheet-3d/.test(m.text())) errors.push('console ' + m.text()); });
const D = '[data-sh-dialog]';
const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const stageShot = (name) => page.locator(D + ' [data-sh-stage] > svg:first-child').screenshot({ path: path.join(SHOTS, name + '.png') });
const download = async (fn, name) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), fn()]); const f = path.join(SHOTS, name || dl.suggestedFilename()); await dl.saveAs(f); return f; };
const open = async (file) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 120000 }); await page.waitForTimeout(3000);
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForSelector('[data-look-set]', { state: 'attached' });
  await page.waitForTimeout(1500);
};
const modelOn = async () => {
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !(s.queue || []).length && window.bimcraftViews; }, null, { timeout: 120000 });
  await page.waitForTimeout(1000);
};
const camera = (eye, target) => page.evaluate(([eye, target]) => { const v = document.querySelector('[data-canvas]').viewer; v.camera.position.set(...eye); v.controls.target.set(...target); v.controls.update(); v.render(); }, [eye, target]);
const save = async (name) => {
  if (!await page.isVisible('[data-view-name]')) await page.evaluate(() => document.querySelector('[data-saved-views]').click());
  await page.waitForSelector('[data-view-name]', { state: 'visible' });
  await page.fill('[data-view-name]', name); await page.click('[data-view-save]'); await page.waitForTimeout(900);
};
const live = () => page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; return JSON.stringify({ cam: v.camera.position.toArray().map((x) => x.toFixed(3)), fov: v.camera.fov, look: v.look, clip: v.clip.length, explode: v.explode, vis: v.vis.toJSON(), size: v.renderer.domElement.width + 'x' + v.renderer.domElement.height }); });
/** What the stage holds inside the placed view: line pieces, fills, pictures, words; lines reaching outside the box. */
const stage = () => page.evaluate((d) => {
  const svg = document.querySelector(d + ' [data-sh-stage] > svg:first-child'), lines = [...svg.querySelectorAll('polyline')].map((p) => ({ w: +p.getAttribute('stroke-width'), c: p.getAttribute('stroke'), pts: p.getAttribute('points').split(' ').map((q) => q.split(',').map(Number)) }));
  return { images: svg.querySelectorAll('image').length, lines: lines.length, heavy: lines.filter((l) => l.w === 0.35 && l.pts.length === 2).length, light: lines.filter((l) => l.w === 0.18).length, pale: lines.filter((l) => l.w === 0.13).length, fills: svg.querySelectorAll('path[fill-rule="evenodd"]').length, text: svg.textContent, all: lines };
}, D);
const choose = async (how) => { await page.selectOption(D + ' [data-sh-draw]', how); await page.waitForTimeout(2500); };
/** A sheet of its own with one saved view, as lines; a picture of it; not kept. */
const tryView = async (name, shotName) => {
  await page.evaluate(() => window.bimcraftViews.api.openSheet(null)); await page.waitForSelector(D + '[open]');
  await page.click(D + ` [data-sh-add="view3d:${name}"]`); await page.waitForTimeout(1200);
  const pic = await stage(); await stageShot(shotName + '-picture');
  const t0 = Date.now(), before = await live();
  await choose('lines');
  const got = await stage(), ms = Date.now() - t0 - 2500;
  await stageShot(shotName + '-lines');
  ok(await live() === before, name + ': the live 3D view is as it was');
  console.log('  note: ' + name + ': ' + got.lines + ' lines (' + got.heavy + ' heavy, ' + got.light + ' light, ' + got.pale + ' pale), ' + got.fills + ' fills, about ' + Math.max(0, ms) + ' ms');
  ok(pic.images === 1 && got.images === 0 && got.lines > pic.lines + 10, name + ': Lines takes the place of the picture', { pic: [pic.images, pic.lines], got: [got.images, got.lines] });
  await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });
  return got;
};

let phased = false;
try {
  if (A || B) {
  await open(IFC);
  await modelOn();
  const house = await page.evaluate(() => {
    const v = document.querySelector('[data-canvas]').viewer, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], col = [];
    v.root.updateMatrixWorld(true);
    for (const m of v.meshes) {
      m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      if (b.max.x - b.min.x > 40 || b.max.z - b.min.z > 40) continue;
      b.min.toArray().forEach((x, i) => { lo[i] = Math.min(lo[i], x); }); b.max.toArray().forEach((x, i) => { hi[i] = Math.max(hi[i], x); });
    }
    return { lo, hi, size: v.sizeIfc(), tris: v.triangles() };
  });
  const c = house.lo.map((x, i) => (x + house.hi[i]) / 2);
  console.log('  note: house ' + house.lo.map((x) => x.toFixed(2)) + ' to ' + house.hi.map((x) => x.toFixed(2)) + ', ' + house.tris + ' triangles');
  step('save the views');
  if (A) {
  await camera([c[0] - 9, c[1] + 4, c[2] + 15], [c[0], c[1] - 0.5, c[2]]);
  await save('Street');
  }
  if (PART === 'b') {
  await camera([c[0] + 12, c[1] + 13, c[2] + 13], c);
  await page.evaluate((h) => window.bimcraftSection.set({ axis: 'box', box: { min: [0, 0, 0], max: [h.size[0], h.size[1], h.size[2] * 0.55] } }), house);
  await page.waitForTimeout(700); await save('Cut');
  await page.evaluate(() => window.bimcraftSection.set(null)); await page.waitForTimeout(500);
  await page.evaluate(() => window.bimcraftExplode.ui.set({ pct: 70, by: 'storey' })); await page.waitForTimeout(900);
  await camera([c[0] - 14, c[1] + 10, c[2] + 18], [c[0], c[1] + 1, c[2]]);
  await save('Apart');
  await page.evaluate(() => window.bimcraftExplode.ui.set(null)); await page.waitForTimeout(700);
  }
  if (PART === 'd') {
  await camera([c[0] - 1, house.lo[1] + 1.8, c[2] + 1], [c[0] + 2, house.lo[1] + 1.5, c[2] - 2]);
  await save('Room');
  // a phase: the doors are demolition; the view hides nothing and draws the other phases pale
  await page.evaluate(() => document.querySelector('[data-eg59-details] summary')?.click()); await page.waitForTimeout(1500);
  phased = await page.evaluate(() => { window.bimcraftFind.run([{ field: 'cls', op: 'is', value: 'IfcWall' }]); return !!document.querySelector('[data-eg59-set="existing"]'); });
  if (phased) {
    await page.evaluate(() => document.querySelector('[data-eg59-set="existing"]').click()); await page.waitForTimeout(1500);
    await page.evaluate(() => window.bimcraftFind.run([{ field: 'cls', op: 'is', value: 'IfcDoor' }]));
    await page.evaluate(() => document.querySelector('[data-eg59-set="demolish"]').click()); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.bimcraftFind.run([]); const set = (q, v) => { const s = document.querySelector(q); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }; set('[data-eg59-view]', 'demo'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const s = document.querySelector('[data-eg59-other]'); s.value = 'pale'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
    await camera([c[0] - 9, c[1] + 4, c[2] + 15], [c[0], c[1] - 0.5, c[2]]);
    await save('Demolition');
    await page.evaluate(() => { const s = document.querySelector('[data-eg59-view]'); s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(900);
  }
  ok(phased, 'phases are set for the pale view');
  }
  }
  await shot('0-views-saved');

  if (A) {
  step('Street on a sheet');
  await page.evaluate(() => window.bimcraftViews.api.openSheet(null)); await page.waitForSelector(D + '[open]');
  await page.fill(D + ' [data-sh-number]', 'A-930');
  await page.click(D + ' [data-sh-add="view3d:Street"]'); await page.waitForTimeout(1500);
  ok(await page.isVisible(D + ' [data-sh-draw]') && await page.inputValue(D + ' [data-sh-draw]') === '', 'the choice Picture / Lines, Picture at first');
  const pic = await stage(); await stageShot('1-street-picture');
  const before = await live();
  await choose('lines');
  const got = await stage(); await stageShot('1-street-lines');
  ok(got.images === 0 && got.heavy > 50 && got.light > 10, 'line work in two pens, no picture', { images: got.images, heavy: got.heavy, light: got.light });
  ok(/No scale/.test(got.text) && /Street/.test(got.text), 'frame words stay');
  ok(await live() === before, 'the live 3D view is as it was');
  const pdfFile = await download(() => page.click(D + ' [data-sh-pdf]'), 'lines.pdf');
  const pdf = fs.readFileSync(pdfFile).toString('latin1');
  ok(!/\/Subtype \/Image/.test(pdf) && (pdf.match(/^S$/gm) || []).length > 50, 'the PDF has the view as vectors, no image', (pdf.match(/^S$/gm) || []).length);
  execFileSync('timeout', ['60', 'pdftoppm', '-r', '220', '-png', pdfFile, path.join(SHOTS, 'pdf')]);
  await choose('');
  const back = await stage();
  ok(back.images === 1 && back.lines === pic.lines, 'back to Picture: as before', { lines: [back.lines, pic.lines], images: back.images });
  await choose('lines');
  await page.click(D + ' [data-sh-save]'); await page.waitForSelector(D, { state: 'detached' }); await page.waitForTimeout(1500);

  step('save the IFC');
  fs.writeFileSync(path.join(SHOTS, 'saved.ifc'), Buffer.from(await page.evaluate(() => window.bimcraftExplode.bytes())));   // the editor's own save
  }
  if (C) {
  const got = { heavy: 50 };
  step('reopen the saved IFC');
  await open(path.join(SHOTS, 'saved.ifc'));
  await modelOn();
  await page.waitForFunction(() => (window.bimcraftViews.state.sheets || []).some((s) => s.number === 'A-930'), null, { timeout: 60000 });
  await page.evaluate(() => window.bimcraftViews.api.openSheet(window.bimcraftViews.state.sheets.find((x) => x.number === 'A-930').id)); await page.waitForSelector(D + '[open]'); await page.waitForTimeout(2500);
  const again = await stage();
  await page.locator(D + ' [data-sh-view="0"]').first().click({ force: true }).catch(() => {}); await page.waitForTimeout(800);
  ok(again.images === 0 && again.heavy > 50, 'reopened: still line work', { images: again.images, heavy: again.heavy });
  ok(await page.inputValue(D + ' [data-sh-draw]').catch(() => null) === 'lines', 'reopened: the choice is Lines');
  await shot('7-reopened');
    await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });
  step('DWG and DXF');
  const cads = {};
  for (const fmt of ['dwg', 'dxf']) {
    await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click());
    await page.waitForSelector('[data-res-sheets-dlg][open]');
    await page.selectOption('[data-res-shwhich]', 'own');
    await page.waitForFunction(() => document.querySelectorAll('[data-res-shlist] button').length >= 1, null, { timeout: 120000 });
    await page.click('[data-res-shcad]'); await page.waitForSelector('[data-cad-dlg][open]');
    await page.selectOption('[data-cad-format]', fmt);
    if (await page.isVisible('[data-cad-layout]')) await page.selectOption('[data-cad-layout]', 'paper');
    cads[fmt] = await download(() => page.click('[data-cad-save]'));
    await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
    await page.waitForTimeout(700);
  }
  const cc = await ctx.newPage();
  cc.on('pageerror', (e) => errors.push('cadcraft ' + e.message));
  for (const fmt of ['dwg', 'dxf']) {
    await cc.goto(BASE + '/lab/cadcraft', { waitUntil: 'load', timeout: 120000 });
    await cc.waitForFunction(() => !!window.cadcraft, null, { timeout: 120000 });
    await cc.setInputFiles('[data-file]', cads[fmt]);
    let n = null;
    try {
      await cc.waitForFunction(() => window.cadcraft.doc.layers.has('A-SHEET-LINE'), null, { timeout: 90000 });
      n = await cc.evaluate(() => window.cadcraft.doc.all().filter((e) => e.layer === 'A-SHEET-LINE').length);
    } catch (e) { /* said below */ }
    ok(n > got.heavy, fmt.toUpperCase() + ' opened in CadCraft: ' + n + ' objects on the sheet line layer (' + path.basename(cads[fmt]) + ')', { n, heavy: got.heavy });
    await cc.waitForTimeout(1500);
    await cc.screenshot({ path: path.join(SHOTS, '2-cadcraft-' + fmt + '.png') });
  }
  await cc.close(); await page.bringToFront();

  }
  if (PART === 'e') {   // only the DXF part c saved, in CadCraft
    const file = path.join(SHOTS, fs.readdirSync(SHOTS).find((f) => f.endsWith('.dxf')));
    await page.goto(BASE + '/lab/cadcraft', { waitUntil: 'load', timeout: 150000 });
    await page.waitForFunction(() => !!window.cadcraft, null, { timeout: 120000 });
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => window.cadcraft.doc.layers.has('A-SHEET-LINE'), null, { timeout: 120000 });
    const n = await page.evaluate(() => window.cadcraft.doc.all().filter((e) => e.layer === 'A-SHEET-LINE').length);
    ok(n > 50, 'DXF opened in CadCraft: ' + n + ' objects on the sheet line layer (' + path.basename(file) + ')');
    await page.waitForTimeout(1500);
    await shot('2-cadcraft-dxf');
  }
  if (B) {
  step('section box, exploded, room, phase');
  if (PART === 'b') {
    const cut = await tryView('Cut', '3-cut');
    ok(cut.fills >= 1, 'the cut is shown with a fill', cut.fills);
    await tryView('Apart', '4-apart');
  } else {
    const room = await tryView('Room', '5-room');
    ok(room.all.filter((l) => l.w === 0.35 || l.w === 0.18 || l.w === 0.13).length > 3, 'in a room there is line work', room.lines);
    if (phased) { const demo = await tryView('Demolition', '6-pale'); ok(demo.pale > 10, 'the other phase is drawn pale', demo.pale); }
  }
  }
  ok(!errors.length, 'no page errors', errors.slice(0, 4));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | '));
  if (errors.length) console.log('  console: ' + errors.slice(0, 5).join(' | '));
  try { await shot('fail'); } catch (e2) { /* the page is gone */ }
} finally {
  console.log(`\n3D view as lines on a sheet in the browser: ${pass} passed, ${fail} failed (shots in ${SHOTS})`);
  await browser.close();
}
process.exit(fail ? 1 : 0);

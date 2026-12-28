#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-terrain-layers.mjs: MW.1535 in /lab/bimcraft (headless, real clicks): nine spot heights on a 30 m square sloping 1 in 10; a boundary drawn by
 * rectangle and removed; survey points added, moved, retyped and deleted; a ground type of three layers; a building pad; Save as slab, save and reopen.
 *   timeout 300 node tools/bimcraft-test/browser-terrain-layers.mjs [--shots <dir>]
 * Run as root: a session for its own test admin (tools/cadcraft-test/admin.php session bimterr). Fails on any console error.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimterr'], { encoding: 'utf8' }));

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* private window */ } });
const problems = [];
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });   // the shell's hardware report is rate limited on repeated runs
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 5).join(' | ')));
page.on('dialog', (d) => { console.log('  dialog: ' + d.message()); d.accept(); });
page.setDefaultTimeout(30000);
page.on('response', (r) => { if (r.status() === 429) console.log('  429: ' + r.url()); });

const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
const settled = async () => { await page.waitForTimeout(250); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state, r = window.bimcraftRes?.state; return s && !s.busy && !s.reloading && !s.queue.length && (!r.terrain || r.tr.finKey === r.terrain.key); }, null, { timeout: 60000 }); };
const T = () => page.evaluate(() => { const t = window.bimcraftRes.state.terrain; return t && { area: t.area, vols: t.layerVolumes, cut: t.cut, fill: t.fill, form: t.form, boundary: t.boundary.length, pts: t.pts.length, added: t.brush?.added.length || 0, removed: t.brush?.removed?.size || 0 }; });
const fin = (x, y) => page.evaluate(([x, y]) => window.bimcraftRes.state.tr.fin?.elevationAt(x, y) ?? null, [x, y]);
const status = async () => (await page.textContent('[data-status]')).trim();
const selectGround = async () => { await page.click('[data-mtool="select"]').catch(() => {}); await page.click('[data-rtab="props"]').catch(() => {}); await page.evaluate(() => { const A = window.bimcraftRes.api; A.host.select([A.kb() + window.bimcraftRes.state.terrain.id]); }); await page.waitForSelector('[data-mp-trtype]'); };
const undo = async () => { await page.click('[data-undo]'); await settled(); };
const tool = async (name) => { const b = page.locator('[data-mtool="' + name + '"]'); if (!(await b.isVisible())) await page.click('[data-res-tools] > summary'); await b.click(); };
const showGround = async () => {
  const inside = () => page.evaluate(() => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); return [[-2000, -2000], [32000, 32000]].every(([x, y]) => { const s = pv.toScreen([x, y]); return s.x > 10 && s.y > 10 && s.x < r.width - 10 && s.y < r.height - 10 && document.elementFromPoint(r.left + s.x, r.top + s.y) === pv.canvas; }); });
  await page.click('[data-model-fit]'); await page.waitForTimeout(500);
  for (let i = 0; i < 22 && !(await inside()); i++) { const c = await page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.move(c[0], c[1]); await page.mouse.wheel(0, 300); await page.waitForTimeout(250); }
};
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'bimlayers-'));
try {
  await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Ground MW1535');
  await page.fill('[data-new-levels]', '1');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();

  console.log('== nine spot heights, 30 m square, 1 in 10');
  await tool('terrain');
  const rows = [];
  for (const x of [0, 15, 30]) for (const y of [0, 15, 30]) rows.push([x, y, x / 10].join(' '));   // an XYZ file: easting, northing, height
  const survey = path.join(TMP, 'nine.xyz'); fs.writeFileSync(survey, rows.join('\n'));
  await page.selectOption('[data-res-trunit]', 'm');
  await page.setInputFiles('[data-res-trfile]', survey);
  await page.waitForSelector('dialog[open] button:has-text("Use these units")', { timeout: 15000 }).then(() => page.click('dialog[open] button:has-text("Use these units")')).catch(() => {});
  await page.waitForFunction(() => !!window.bimcraftRes.state.terrain && window.bimcraftRes.state.tr.fin, null, { timeout: 60000 });
  await settled();
  const t0 = await T(), z = [await fin(0, 0), await fin(15000, 15000), await fin(30000, 0)];
  ok(Math.abs(t0.area - 900) < 0.1 && t0.pts === 9, 'the ground: ' + t0.pts + ' points, ' + t0.area + ' m2');
  ok(Math.abs(z[2] - z[0] - 3000) < 1 && Math.abs(z[1] - z[0] - 1500) < 1, 'it slopes 1 in 10 along x: ' + z.map((v) => v.toFixed(0)).join(' / '));
  await showGround();
  await page.waitForSelector('[data-mopts="terrain"]:not([hidden]) [data-res-trmode]');

  console.log('== (a) boundary by rectangle');
  await page.selectOption('[data-res-trmode]', 'boundary');
  await page.selectOption('[data-res-trby]', 'rect');
  await planClick(5000, 5000); await planClick(25000, 25000); await settled();
  let t = await T();
  ok(t.boundary === 4 && Math.abs(t.area - 400) < 1 && (await fin(2000, 2000)) === null && (await fin(10000, 10000)) !== null, 'the ground ends at the boundary: ' + t.area + ' m2 | ' + await status());
  await shot(page, '01-boundary-plan');
  await selectGround();
  ok(/400\.0/.test(await page.textContent('[data-mp-trarea]')), 'Properties: area ' + await page.textContent('[data-mp-trarea]'));
  await page.click('[data-mp-trbndoff]'); await settled();
  t = await T();
  ok(t.boundary === 0 && Math.abs(t.area - 900) < 1, 'Remove boundary: ' + t.area + ' m2');
  await undo();
  ok((await T()).boundary === 4, 'one Undo brings the boundary back');
  await selectGround();
  await page.click('[data-mp-trbndoff]'); await settled();

  console.log('== From the site outline');
  await page.evaluate(async () => { const A = window.bimcraftRes.api, M = await import('/assets/apps/bimcraft/dev/model-site.js'); A.commit(M.setSiteOutline({ storey: A.S.data.levels.find((l) => l.id === A.S.level).guid, points: [[0, 0], [30000, 0], [30000, 10000], [0, 10000]] }), { label: 'site', verb: 'placed' }); });
  await settled();
  await tool('terrain'); await page.selectOption('[data-res-trmode]', 'boundary'); await page.click('[data-res-trsite]'); await page.waitForTimeout(800); await settled();
  ok(Math.abs((await T()).area - 300) < 1, 'the site outline as the boundary: ' + (await T()).area + ' m2 | ' + await status());
  await page.click('[data-res-trbndoff]'); await page.waitForTimeout(500); await settled();
  ok(Math.abs((await T()).area - 900) < 1, 'Remove boundary in the tool row: ' + (await T()).area + ' m2');

  console.log('== (b) survey points');
  await tool('terrain');
  await page.waitForSelector('[data-res-trmode]');
  await page.selectOption('[data-res-trmode]', 'points');
  await showGround();
  const m0 = await fin(20000, 22000);
  await page.fill('[data-res-trz]', String(Math.round(m0 + 1000))); await page.press('[data-res-trz]', 'Tab');
  await planClick(20000, 22000); await settled();
  t = await T();
  const P = await fin(20000, 22000);
  ok(t.added === 1 && Math.abs(P - m0 - 1000) < 40 && Math.abs(t.fill - 37.5) < 1.5 && t.cut < 0.05, 'add a point 1 m up: ' + (P - m0).toFixed(0) + ' mm, fill ' + t.fill + ' m3 (pyramid on a 112.5 m2 triangle: 37.5) | ' + await status());
  await shot(page, '02-point-added');
  // pick it and retype its height
  await planClick(20000, 22000); await page.waitForTimeout(200);
  await page.fill('[data-res-trz]', String(Math.round(m0 + 2000))); await page.press('[data-res-trz]', 'Tab'); await settled();
  ok(Math.abs((await fin(20000, 22000)) - m0 - 2000) < 40, 'retype the height: ' + ((await fin(20000, 22000)) - m0).toFixed(0) + ' mm up');
  // drag it
  const [ax, ay] = await at(20000, 22000), [bx, by] = await at(22000, 20000);
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 6 }); await page.mouse.up(); await settled();
  const moved = await page.evaluate(() => [...window.bimcraftRes.state.terrain.brush.added].pop());
  t = await T();
  ok(Math.abs(moved.x - 22000) < 200 && Math.abs(moved.y - 20000) < 200 && t.removed === 1, 'drag moves it to ' + Math.round(moved.x) + ', ' + Math.round(moved.y));
  // pick and delete
  await planClick(moved.x, moved.y); await page.waitForTimeout(200);
  await page.keyboard.press('Delete'); await settled();
  t = await T();
  ok(!!t && Math.abs((await fin(20000, 22000)) - m0) < 1 && t.fill < 0.05, 'Delete removes it: the ground as before (fill ' + t?.fill + ')');
  await undo();
  ok((await T()).fill > 1, 'one Undo brings the point back');
  await undo(); await undo(); await undo();
  ok((await T()).added === 0, 'three more Undo steps (move, height, add): the survey as it was');

  console.log('== (c) a type of three layers');
  await tool('terrain');
  await page.selectOption('[data-res-trmode]', 'boundary');
  await page.selectOption('[data-res-trby]', 'corners');
  await showGround();
  for (const [x, y] of [[5000, 5000], [25000, 5000], [25000, 25000], [5000, 25000], [5000, 5000]]) { await planClick(x, y); await page.waitForTimeout(150); }
  await settled();
  ok(Math.abs((await T()).area - 400) < 2, 'boundary by corners: ' + (await T()).area + ' m2');
  await selectGround();
  await page.fill('[data-mp-trdepth]', '3000'); await page.press('[data-mp-trdepth]', 'Enter'); await settled();
  await selectGround();
  await page.selectOption('[data-mp-trtype]', ''); await settled(); await selectGround();
  const edit = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await settled(); await selectGround(); };
  await page.click('[data-mp-lyadd]'); await settled(); await selectGround();
  await page.click('[data-mp-lyadd]'); await settled(); await selectGround();
  await edit('[data-mp-lyn="0"]', 'Topsoil'); await edit('[data-mp-lyn="1"]', 'Subsoil'); await edit('[data-mp-lyn="2"]', 'Rock');
  await edit('[data-mp-lyt="0"]', '300'); await edit('[data-mp-lyt="1"]', '1000');
  t = await T();
  const total = t.vols.reduce((a, b) => a + b, 0);
  ok(t.vols.length === 3 && Math.abs(t.vols[0] - 120) < 1.2 && Math.abs(total - 400 * 4.5) < 400 * 4.5 * 0.01, 'volumes ' + t.vols.join(' + ') + ' = ' + total.toFixed(1) + ' m3 (topsoil 120, ground 1800)');
  ok(/120\.0/.test(await page.textContent('[data-mp-lyvol="0"]')), 'Properties lists topsoil ' + await page.textContent('[data-mp-lyvol="0"]'));
  await shot(page, '03-type-props');
  await page.fill('[data-mp-lyt="0"]', '0'); await page.press('[data-mp-lyt="0"]', 'Enter'); await page.waitForTimeout(300);
  ok(/above zero/.test(await status()), 'a thickness of zero is refused: ' + await status());

  console.log('== section view: three bands');
  await tool('section');
  await showGround();
  await planClick(1000, 15000); await page.waitForTimeout(600); await planClick(29000, 15000); await settled();
  const sheetBands = async () => {
    await page.click('[data-res-sheetsopen]');
    await page.waitForFunction(() => window.bimcraftRes.state.sheets?.length, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => (window.bimcraftRes.state.sheets || []).map((sh) => ({ title: sh.title, colours: [...new Set(JSON.stringify(sh).match(/"color":"#[0-9a-f]{6}"/g) || [])] })));
    return r;
  };
  let bands = await sheetBands();
  const sec = bands.find((s) => /section/i.test(s.title));
  ok(!!sec && sec.colours.length >= 3, 'the section sheet draws three coloured bands: ' + JSON.stringify(sec));
  const li = page.locator('[data-res-shlist] li', { hasText: /section/i }).first();
  if (await li.count()) { await li.locator('button, a').first().click().catch(() => li.click()); await page.waitForTimeout(800); }
  await shot(page, '04-section');
  await page.click('[data-res-shclose]');

  console.log('== (d) a building pad cut into the slope');
  await tool('wall');
  await page.selectOption('[data-model-walltype]', 'ext-2x6');
  await showGround();
  for (const [x, y] of [[10000, 10000], [18000, 10000], [18000, 18000], [10000, 18000], [10000, 10000]]) { await planClick(x, y); await page.waitForTimeout(200); }
  await settled();
  await page.keyboard.press('Escape');
  const top0 = (await T()).vols[0];
  await tool('pad');
  await planClick(14000, 14000); await settled();
  t = await T();
  ok((await page.evaluate(() => window.bimcraftRes.state.pads.length)) === 1 && t.vols[0] < top0 - 1 && t.cut > 1, 'pad: topsoil ' + top0 + ' → ' + t.vols[0] + ' m3, cut ' + t.cut);
  bands = await sheetBands();
  const li2 = page.locator('[data-res-shlist] li', { hasText: /section/i }).first();
  if (await li2.count()) { await li2.locator('button, a').first().click().catch(() => li2.click()); await page.waitForTimeout(800); }
  await shot(page, '05-section-pad');
  await page.click('[data-res-shclose]');
  await page.click('[data-model-toggle]').catch(() => {}); await page.waitForTimeout(2000);
  await shot(page, '06-3d');
  await page.click('[data-model-toggle]').catch(() => {}); await page.waitForTimeout(800);

  console.log('== (e) save as slab, save, reopen');
  await tool('terrain'); await page.selectOption('[data-res-trmode]', 'points'); await showGround();
  await page.fill('[data-res-trz]', '2500'); await page.press('[data-res-trz]', 'Tab');
  await planClick(22000, 22500); await settled();
  await selectGround();
  await page.selectOption('[data-mp-trform]', 'slab'); await settled();
  const want = await T();
  ok(want.form === 'slab', 'saved as a slab (' + await status() + ')');
  const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]); return fs.readFileSync(await dl.path(), 'utf8'); };
  const reopen = async (ifc, name) => {
    await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer: Buffer.from(ifc) });
    await page.waitForTimeout(2500);
    if (await page.locator('[data-model-toggle]').isVisible() && !(await page.isVisible('[data-plan-wrap]'))) await page.click('[data-model-toggle]');
    await page.waitForFunction(() => window.bimcraftRes.state.terrain && window.bimcraftRes.state.tr.fin, null, { timeout: 60000 });
    await settled();
  };
  const same = (a, b) => a.form === b.form && Math.abs(a.area - b.area) < 0.01 && JSON.stringify(a.vols) === JSON.stringify(b.vols) && a.boundary === b.boundary && a.added === b.added && a.removed === b.removed;
  let ifc = await save();
  const count = (re) => (ifc.match(re) || []).length;
  ok(count(/=IFCSLAB\(/g) === 1 && count(/=IFCMATERIALLAYERSET\(\(#\d+,#\d+,#\d+\)/g) === 1, 'the file: ' + count(/=IFCSLAB\(/g) + ' IFCSLAB, ' + count(/=IFCMATERIALLAYERSET\(\(#\d+,#\d+,#\d+\)/g) + ' layer set of three');
  await reopen(ifc, 'slab.ifc');
  ok(same(await T(), want) && (await page.evaluate(() => window.bimcraftRes.state.pads.length)) === 1, 'reopened: slab, boundary, point, type and pad are there ' + JSON.stringify(await T()));
  await selectGround();
  ok((await page.inputValue('[data-mp-lyn="0"]')) === 'Topsoil', 'the type is read back');
  await shot(page, '07-reopened-slab');
  await page.selectOption('[data-mp-trform]', 'element'); await settled();
  ifc = await save();
  ok(count(/=IFCSLAB\(/g) === 0, 'back to a terrain element');
  await reopen(ifc, 'element.ifc');
  ok(same(await T(), { ...want, form: 'element' }), 'reopened as a terrain element: the same');

  ok(!problems.length, 'no console errors ' + problems.slice(0, 5).join(' || '));
} catch (e) {
  fail++; console.log('  FAIL (stopped) ' + e.message.split('\n').slice(0, 6).join(' | ')); console.log(problems.slice(0, 8).join('\n'));
  await shot(page, 'zz-stopped');
} finally {
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

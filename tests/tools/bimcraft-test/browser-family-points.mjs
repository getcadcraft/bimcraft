#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-points.mjs — MW.1657 in the lab, headless, real clicks: a brace and a panel made in the family editor (Points,
 * Test positions), placed by clicking column corners in the 3D view and corners in the plan, their points dragged by the grips,
 * copied to the next bay, listed in the family schedule with length and area, saved, reopened, exported as IFC.
 *   node tools/bimcraft-test/browser-family-points.mjs [--shots <dir>]      (as root: a session of its own test admin)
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
const oi = process.argv.indexOf('--only');
const ONLY = oi > 0 ? process.argv[oi + 1].split(',') : null;
const want = (k) => !ONLY || ONLY.includes(k);

let pass = 0, fail = 0;
const T0 = Date.now();
const ok = (c, m, d = '') => { m += ' [' + Math.round((Date.now() - T0) / 1000) + ' s]'; if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const adminPhp = path.join(REPO, 'tools/cadcraft-test/admin.php');
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'session', 'bimpoints'], { encoding: 'utf8' }));

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
let ctx = null, page = null;
async function fresh() {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });   // cmp-integration: the shell folds all but one Properties section otherwise
  await ctx.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  page = await ctx.newPage();
  // FX.933: every page test shares 127.0.0.1's rate limit: a 429 on the background hardware report or Library connect is not the page's fault (as browser-bundle.mjs)
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 16).join(' | ')));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
}
async function newBuilding(name, n = 1, h = 3000) {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name);
  await page.fill('[data-new-levels]', String(n));
  await page.fill('[data-new-height]', h + ' mm');
  await page.click('[data-new-ok]');
  await waitStatus(new RegExp('^New building ' + name));
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
}
const waitStatus = (re, timeout = 60000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y, opts) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, opts); };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const press = (sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const room = async (x0, y0, x1, y1) => { await page.click('[data-mtool="wall"]'); await planClick(x0, y0); await planClick(x1, y0); await planClick(x1, y1); await planClick(x0, y1); await planClick(x0, y0); await page.keyboard.press('Escape'); await settled(); };
const download = async (sel) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(sel)]); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) }; };
const fams = () => page.evaluate(() => window.bimcraftFamilies.state.fams.map((f) => ({ key: f.key, name: f.name, source: f.source, count: f.count, sizes: f.sizes.map((z) => ({ name: z.name, guid: z.guid, count: z.count, values: z.values })), solids: f.fam?.solids?.length || 0, params: (f.fam?.params || []).map((p) => p.key) })));
const famBy = async (key) => (await fams()).find((f) => f.key === key);
const ops = () => page.evaluate(() => window.bimcraftPlan.state.data.openings.map((o) => ({ guid: o.guid, id: o.id, family: o.family, typeId: o.typeId, w: Math.round(o.width) })));
const buildMenu = async () => { if (!(await page.$('[data-res-tools][open]'))) await page.click('[data-res-tools] > summary'); };
const pickKeys = async (ids) => page.evaluate((list) => { const kb = window.bimcraftRes.api.kb(); window.bimcraftVis.pick(list.map((i) => kb + i)); }, ids);
const undo = async () => { await page.click('[data-act="undo"]'); await settled(); };

/** The model read with the app's own modules (the very instances the page runs). */
const model = (fn, arg) => page.evaluate(async ([src, a]) => {
  const url = (f) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => new RegExp('/' + f + '\\.js(\\?|$)').test(n));
  const [MW, CM, MO, OH] = await Promise.all(['model-write', 'cutters-model', 'model-openings', 'opening-heads'].map((f) => import(url(f))));
  const e = window.bimcraftRes.api.ed(), w = () => new MW.ModelWriter(e.W, e.api, e.mid);
  return new Function('X', 'a', 'return (' + src + ')(X, a)')({ w, CM, MO, OH, e }, a);
}, [String(fn), arg]);
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ' = ' + Math.round(a * 1000) / 1000, 'want ' + b);
const editor = (expr) => page.evaluate(expr);
const fill = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Tab'); await page.waitForTimeout(120); };
const drawn = () => page.waitForFunction(() => { const E = window.bimcraftFamilyEditor?.state; return E && E.pv && !E.err; }, null, { timeout: 90000 });
async function newFamily(name, kind, base) {
  await page.evaluate(() => window.bimcraftFamilies.api.openNew());
  await page.waitForSelector('[data-fam-newdlg][open]');
  await page.fill('[data-fam-newnm]', name);
  await page.selectOption('[data-fam-newkind]', kind);
  if (base) await page.selectOption('[data-fam-newbase]', base);
  await page.click('[data-fam-newok]');
  await page.waitForSelector('[data-fam-editor][open]', { timeout: 30000 });
  await drawn(); await settled();
}
async function saveFamilyNow() {
  await page.click('[data-fe-save]');
  await page.waitForFunction(() => !document.querySelector('[data-fam-editor][open]'), null, { timeout: 60000 }).catch(async () => { await page.click('[data-fe-cancel]'); });
  await settled();
  await page.click('dialog[open][data-fam-dialog] button[value="close"]').catch(() => {});
}

try {
  await fresh();
  // the 3D sections open a building made in node (bin/test-bimcraft.mjs --fampoints-fixture): drawing it by hand takes most of the time limit
  const FIX = !!ONLY && (want('c') || want('e'));
  if (FIX) { execFileSync('node', [path.join(REPO, 'bin/test-bimcraft.mjs'), '--fampoints-fixture'], { stdio: 'ignore' }); await page.setInputFiles('[data-file]', '/tmp/mw1657-fix.ifc'); await page.waitForFunction(() => { try { return !!window.bimcraftRes?.api?.ed?.(); } catch (e) { return false; } }, null, { timeout: 120000 }); await page.waitForTimeout(3000); await press('[data-model-layout="plan"]'); await page.waitForFunction(() => window.bimcraftPlan?.state?.data?.levels?.length === 2 && window.bimcraftFamilies?.state?.fams?.length >= 2, null, { timeout: 120000 }); await page.waitForTimeout(1000); await settled(); }
  else await newBuilding('Braces', 2);
  let braceKey, panelKey;
  if (want('a')) {
  console.log('== a: a brace made in the editor');
  await newFamily('Brace', 'generic');
  const old = await editor(() => window.bimcraftFamilyEditor.state.fam.solids.map((s) => s.id));
  await page.click('[data-fe-tab="solids"]');
  await page.click('[data-fe-sadd="span"]');
  for (const id of old) { await page.click(`[data-fe-solid="${id}"]`); await page.click('[data-fe-srm]'); await page.waitForTimeout(150); }
  let fam = await editor(() => window.bimcraftFamilyEditor.state.fam);
  ok(fam.points?.length === 2 && fam.solids.length === 1 && fam.solids[0].op === 'span' && fam.solids[0].width === '100', 'a bar between two points, 100 x 100', JSON.stringify(fam.solids));
  await page.click(`[data-fe-solid="${fam.solids[0].id}"]`);
  ok(!!(await page.$('[data-fe-from]')) && !!(await page.$('[data-fe-to]')), 'point pickers in the solid form');
  await page.click('[data-fe-tab="points"]');
  await fill('[data-fe-ptname="0"]', 'Foot'); await fill('[data-fe-ptname="1"]', 'Head');
  await drawn(); await page.waitForTimeout(800);
  const boxOf = () => editor(() => { const E = window.bimcraftFamilyEditor.state; const m = E.pv.model; const b = m.box || m.group && null; return E.pv.bytes.length; });
  const b0 = await boxOf();
  await fill('[data-fe-test="1:x"]', '1000'); await fill('[data-fe-test="1:z"]', '3000'); await drawn(); await page.waitForTimeout(800);
  ok((await editor(() => window.bimcraftFamilyEditor.state.testPts))?.[1]?.join() === '1000,0,3000' && (await boxOf()) !== b0, 'Test positions typed: the preview is drawn again', String(await editor(() => JSON.stringify(window.bimcraftFamilyEditor.state.testPts))));
  await shot(page, 'a-1-test');
  const handles = await editor(() => window.bimcraftFamilyEditor.handles().map((h) => [h.x, h.y, h.h.label]));
  const vr = await (await page.$('[data-fe-view]')).boundingBox();
  if (handles.length === 2) {
    await page.mouse.move(vr.x + handles[1][0], vr.y + handles[1][1]); await page.mouse.down();
    await page.mouse.move(vr.x + handles[1][0] + 60, vr.y + handles[1][1] + 25, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(900);
  }
  const t1 = await editor(() => window.bimcraftFamilyEditor.state.testPts);
  ok(handles.length === 2 && t1 && t1[1].join() !== '1000,0,3000' && t1[1][2] === 3000, 'handle 2 dragged in the preview: the point moves level', JSON.stringify([handles.length, t1]));
  await page.click('[data-fe-testreset]'); await page.waitForTimeout(300);
  await saveFamilyNow();
  braceKey = (await fams()).find((f) => f.name === 'Brace')?.key;
  ok(!!braceKey, 'the brace is saved');

  console.log('== b: a panel');
  await newFamily('Panel', 'generic');
  const old2 = await editor(() => window.bimcraftFamilyEditor.state.fam.solids.map((s) => s.id));
  await page.click('[data-fe-tab="solids"]');
  await page.click('[data-fe-sadd="panel"]');
  for (const id of old2) { await page.click(`[data-fe-solid="${id}"]`); await page.click('[data-fe-srm]'); await page.waitForTimeout(150); }
  fam = await editor(() => window.bimcraftFamilyEditor.state.fam);
  ok(fam.points?.length === 4 && fam.solids[0].op === 'panel' && fam.solids[0].thickness === '20', 'a panel through four points, 20 thick', JSON.stringify(fam.solids));
  await drawn(); await page.waitForTimeout(600); await shot(page, 'b-1-panel');
  await saveFamilyNow();
  panelKey = (await fams()).find((f) => f.name === 'Panel')?.key;
  ok(!!panelKey, 'the panel is saved');

  } else if (FIX) {
    braceKey = (await fams()).find((f) => f.name === 'Brace')?.key; panelKey = (await fams()).find((f) => f.name === 'Panel')?.key;
    ok(!!braceKey && !!panelKey, 'the building with columns and both families is open', JSON.stringify(await fams()).slice(0, 300));
  } else {
    const rec = (key, name, points, solids) => ({ format: 'cadcraft-family', version: 1, key, name, kind: 'generic', host: 'none', params: [], points, solids });
    const files = [rec('fam-brace000', 'Brace', [{ name: 'Foot', at: [0, 0, 0] }, { name: 'Head', at: [3000, 0, 2000] }], [{ id: 's1', op: 'span', from: 1, to: 2, shape: 'rect', width: 100, height: 100 }]),
      rec('fam-panel000', 'Panel', [[0, 0, 0], [1200, 0, 0], [1200, 0, 900], [0, 0, 900]].map((at, i) => ({ name: 'C' + (i + 1), at })), [{ id: 's1', op: 'panel', pts: [1, 2, 3, 4], thickness: 20, side: 'front' }])];
    for (const f of files) {
      await page.evaluate(() => window.bimcraftFamilies.api.openList());
      await page.waitForSelector('[data-famlist-dialog][open]');
      await page.click('[data-famlist-file]');
      await page.setInputFiles('[data-fam-fileinput]', { name: f.name + '.ccfamily.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) });
      await page.waitForTimeout(1500); await settled();
      await page.click('dialog[open][data-famlist-dialog] button[value="close"]').catch(() => {});
      await page.click('dialog[open][data-fam-dialog] button[value="close"]').catch(() => {});
    }
    braceKey = (await fams()).find((f) => f.name === 'Brace')?.key; panelKey = (await fams()).find((f) => f.name === 'Panel')?.key;
    ok(!!braceKey && !!panelKey, 'brace and panel opened from family files', JSON.stringify(await fams()).slice(0, 300));
  }
  await buildMenu();
  const levels = await page.evaluate(() => window.bimcraftPlan.state.data.levels.map((l) => ({ guid: l.guid, id: l.id, elevation: l.elevation, name: l.name })));
  const goLevel = async (i) => { await press('[data-level="' + levels[i].guid + '"] .bc-level-pick input'); await settled(); await page.waitForTimeout(600); };
  const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  const placed = () => page.evaluate(() => window.bimcraftFamilies.state.elements.filter((e) => e.points).map((e) => ({ id: e.id, guid: e.guid, storey: e.storey, pts: e.points.map((p) => p.map(Math.round)), measure: e.measure })));
  const click3 = async (s) => { await page.mouse.move(s.x, s.y, { steps: 3 }); await page.waitForTimeout(150); await page.mouse.click(s.x, s.y); await page.waitForTimeout(400); };
  const pick = async (id) => { await press('[data-mtool="select"]'); await pickKeys([id]); await page.waitForTimeout(900); };
  const nearP = (p, q, z0, tol = 3) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] + z0 - q[2]) <= tol;
  let el1 = [];
  if (want('c') || want('e')) {
  console.log('== c: a brace placed by clicking column corners in 3D');
  await buildMenu();
  const column = async (xs) => { await buildMenu(); await press('[data-mtool="column"]'); await settled(); for (const x of xs) { await planClick(x, 0); await settled(); } await page.keyboard.press('Escape'); await settled(); };
  if (!FIX) { await column([1000, 4000]); if (want('c')) { await goLevel(1); await column([4000, 7000]); await goLevel(0); } }
  await press('[data-model-layout="3d"]'); await page.waitForTimeout(1500); await settled();
  // the screen point of a model point, when the 3D view really snaps to it there
  const spot = (cands) => page.evaluate((list) => {
    const V = window.bimcraftFamilies.api.view3d(), r = V.canvas.getBoundingClientRect();
    for (const p of list) {
      const s = V.project(p);
      if (!s) continue;
      const x = s.x, y = s.y;
      if (x < r.left + 4 || x > r.right - 4 || y < r.top + 4 || y > r.bottom - 4) continue;
      if (document.elementFromPoint(x, y) !== V.canvas) continue;
      for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const h = V.measure({ clientX: x + dx, clientY: y + dy });
        if (h && Math.hypot(h.p[0] - p[0], h.p[1] - p[1], h.p[2] - p[2]) < 3) return { x: x + dx, y: y + dy, p, snap: h.snap };
      }
    }
    return null;
  }, cands);
  const cornersAt = (x, z, s = 152.4) => [[x - s, -s, z], [x + s, -s, z], [x + s, s, z], [x - s, s, z]];
  const z1 = levels[0].elevation, z2 = levels[1].elevation, top = z2 + 3000;
  await page.evaluate(() => { try { window.bimcraftViewer3d?.fit?.(); } catch (e) { /* none */ } });
  // the wheel takes the camera back until the column tops are clear of the floating tool bar, which grows when a tool is on
  const clearView = async () => {
    for (let i = 0; i < 8; i++) {
      const clear = await page.evaluate((list) => { const V = window.bimcraftFamilies.api.view3d(); return list.every((p) => { const s = V.project(p); return s && document.elementFromPoint(s.x, s.y) === V.canvas; }); }, [[1000, -152.4, top], [4000, -152.4, top], [7000, -152.4, top], [1000, -152.4, z1], [4000, -152.4, z1]]);
      if (clear) break;
      await page.mouse.move(600, 520); await page.mouse.wheel(0, 120); await page.waitForTimeout(700);
    }
  };
  // the floating sun and look bar lies over the model: a click on it never reaches the view
  await page.addStyleTag({ content: '.bc-ao:has([data-sun-bar]), [data-sun-bar] { display: none !important; }' });
  // a wider window: the tool shows the plan beside the 3D view; the floating look and time panel is put away the same way
  await page.setViewportSize({ width: 1800, height: 1100 }); await page.waitForTimeout(800);
  await page.evaluate(() => { let n = document.querySelector('[data-look-set]'); while (n && !/absolute|fixed/.test(getComputedStyle(n).position)) n = n.parentElement; if (n && !n.querySelector('canvas')) n.style.display = 'none'; [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'No thanks')?.click(); });
  await shot(page, 'c-0-3d');
  if (want('c')) {
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), braceKey);
  await page.waitForTimeout(900);
  await clearView();
  const A0 = await spot(cornersAt(1000, z1)), B0 = await spot(cornersAt(4000, top)), C0 = await spot(cornersAt(7000, top));
  ok(!!(A0 && B0 && C0), 'column corners are found in the 3D view', JSON.stringify([A0, B0, C0, await page.evaluate(() => window.bimcraftPlan.state.data.columns?.map((c) => [c.x, c.y, c.width]))]));
  await page.waitForTimeout(600);
  ok(/Point 1 of 2.*Foot/.test(await status()), 'the status names the wanted point', await status());
  await click3(A0);
  ok(/Point 2 of 2.*Head/.test(await status()), 'after the first click: point 2', await status());
  await page.keyboard.press('Backspace'); await page.waitForTimeout(200);
  ok(/Point 1 of 2/.test(await status()), 'Backspace takes the last click back', await status());
  await click3(A0);
  await click3(B0); await settled(); await page.waitForTimeout(800);
  el1 = await placed();
  ok(el1.length === 1 && nearP(el1[0].pts[0], A0.p, z1) && nearP(el1[0].pts[1], B0.p, z1), 'a sloping bar spans the column base on level 1 and the column top on level 2', JSON.stringify([el1, A0.p, B0.p]));
  await shot(page, 'c-1-brace');
  await undo(); await page.waitForTimeout(500);
  ok((await placed()).length === 0, 'one Undo takes it away');
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), braceKey); await page.waitForTimeout(400);
  await click3(A0); await click3(B0); await settled(); await page.waitForTimeout(800);
  el1 = await placed();
  ok(el1.length === 1, 'placed again');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  console.log('== d: the top grip dragged to another column');
  if (el1.length) {
    await pick(el1[0].id);
    const grip = await page.evaluate((p) => { const s = window.bimcraftFamilies.api.view3d().project(p); return s && [s.x, s.y]; }, [el1[0].pts[1][0], el1[0].pts[1][1], el1[0].pts[1][2] + z1]);
    await clearView();
    const C1 = await spot(cornersAt(7000, top));
    if (grip && C1) {
      await page.mouse.move(grip[0], grip[1]); await page.waitForTimeout(200); await page.mouse.down();
      await page.mouse.move((grip[0] + C1.x) / 2, (grip[1] + C1.y) / 2, { steps: 4 }); await page.mouse.move(C1.x, C1.y, { steps: 6 }); await page.waitForTimeout(200); await page.mouse.up();
      await settled(); await page.waitForTimeout(900);
    }
    const el2 = await placed();
    ok(el2.length === 1 && nearP(el2[0].pts[1], C0.p, z1) && nearP(el2[0].pts[0], A0.p, z1), 'the brace follows the grip to the other column', JSON.stringify([grip, C1, el2]));
    await shot(page, 'd-1-dragged');
    await undo(); await page.waitForTimeout(600);
    ok(nearP((await placed())[0]?.pts[1], B0.p, z1), 'one Undo puts the point back');
  }

  }
  if (want('e')) {
  console.log('== e: a panel on four corners, one corner moved out of flat');
  // the opening between the two columns of the first bay: their inner faces, floor to column top
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), panelKey); await page.waitForTimeout(900);
  await clearView();
  const F = [];
  for (const [x, z] of [[1152.4, z1], [3847.6, z1], [3847.6, z1 + 3000], [1152.4, z1 + 3000]]) F.push(await spot([[x, -152.4, z], [x, 152.4, z]]));
  ok(F.every(Boolean), 'the four corners of the opening are found in the 3D view', JSON.stringify(F));
  if (F.every(Boolean)) {
    for (const q of F) await click3(q);
    await settled(); await page.waitForTimeout(900);
    await page.keyboard.press('Escape');
    let pan = (await placed()).find((e) => e.pts.length === 4);
    ok(!!pan && pan.pts.every((p, i) => nearP(p, F[i].p, z1)), 'the panel is on the four clicked corners', JSON.stringify(pan));
    if (pan) {
      await pick(pan.id);
      const area0 = pan.measure?.area;
      const inp = '[data-mp-fampt="2:y"]';
      ok(!!(await page.$(inp)), 'Properties lists the points with typed coordinates');
      ok(await page.evaluate(() => [...document.querySelectorAll('[data-mp-fampt]')].every((i) => i.scrollWidth <= i.clientWidth)), 'every typed coordinate is shown whole');
      if (await page.$(inp)) { await page.fill(inp, String(pan.pts[2][1] + 600)); await page.press(inp, 'Tab'); await settled(); await page.waitForTimeout(900); }
      pan = (await placed()).find((e) => e.pts.length === 4);
      ok(pan && pan.pts[2][1] !== Math.round(F[2].p[1]) && pan.measure?.area > area0 && !/cannot|error|failed/i.test(await status()), 'one corner out of flat: the panel is made again, no error', JSON.stringify([area0, pan?.measure, await status()]));
      await shot(page, 'e-1-twisted');
    }
  }

  }
  }
  if (want('f')) {
  console.log('== f: plan clicks and a plan grip');
  await press('[data-model-layout="plan"]'); await page.waitForTimeout(900); await settled();
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), braceKey); await page.waitForTimeout(500);
  await planClick(1000, 1500);
  if (await page.$('[data-fam-poff]')) { await page.fill('[data-fam-poff]', '2500'); await page.press('[data-fam-poff]', 'Tab'); await page.waitForTimeout(200); }
  await planClick(4000, 1500); await settled(); await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  let flat = (await placed()).find((e) => e.pts.length === 2 && Math.abs(e.pts[0][1] - 1500) < 60);
  ok(!!flat && flat.pts[0][2] === 0 && flat.pts[1][2] === 2500, 'plan clicks: level height, then the typed offset', JSON.stringify(await placed()));
  if (flat) {
    await pick(flat.id);
    const [ax, ay] = await at(flat.pts[1][0], flat.pts[1][1]), [bx, by] = await at(5000, 2000);
    await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 }); await page.mouse.move(bx, by, { steps: 4 }); await page.mouse.up();
    await settled(); await page.waitForTimeout(900);
    flat = (await placed()).find((e) => e.id === flat.id);
    ok(flat && Math.abs(flat.pts[1][0] - 5000) < 80 && Math.abs(flat.pts[1][1] - 2000) < 80 && flat.pts[1][2] === 2500, 'the plan grip moves that point only', JSON.stringify(flat));
  }

  console.log('== g: copied to the next bay');
  const before = await placed();
  const src = before.find((e) => e.id === el1[0]?.id) || before[0];
  if (src) {
    await pick(src.id);
    await page.evaluate(() => { window.bimcraftGrids.api.setTool('move'); window.bimcraftModify.setCopy(true); });
    await page.evaluate(() => window.bimcraftModify.moveBy([3000, 0])); await settled(); await page.waitForTimeout(900);
    await page.evaluate(() => window.bimcraftModify.setCopy(false));
    const after = await placed(), copy = after.find((e) => !before.some((b) => b.guid === e.guid));
    ok(after.length === before.length + 1 && !!copy && copy.pts.every((p, i) => Math.abs(p[0] - src.pts[i][0] - 3000) <= 1 && Math.abs(p[1] - src.pts[i][1]) <= 1 && p[2] === src.pts[i][2]), 'the copy keeps the span, one bay along', JSON.stringify([src, copy]));
  }

  }
  if (want('h')) {
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), braceKey); await page.waitForTimeout(500);
  await planClick(1000, 1500); await planClick(4000, 1500); await settled(); await page.keyboard.press('Escape');
  // a panel by four plan clicks, for its area in the schedule
  await page.evaluate((k) => window.bimcraftFamilies.api.startPlace(k), panelKey); await page.waitForTimeout(500);
  if (await page.$('[data-fam-poff]')) { await page.fill('[data-fam-poff]', '0'); await page.press('[data-fam-poff]', 'Tab'); }
  for (const [x, y] of [[1000, 3000], [2200, 3000], [2200, 3900], [1000, 3900]]) await planClick(x, y);
  await settled(); await page.waitForTimeout(900); await page.keyboard.press('Escape');
  ok((await placed()).some((e) => e.pts.length === 4 && e.measure?.area > 1e6), 'a panel placed by four plan clicks');
  console.log('== h: schedule, save and reopen, IFC');
  const all = await placed();
  await page.evaluate(() => window.bimcraftFamilies.api.openList());
  await page.waitForSelector('[data-famlist-dialog][open]');
  const csv = (await download('[data-famlist-sched]')).bytes.toString('utf8');
  ok(/Total length/.test(csv) && /Total area/.test(csv) && /Brace/.test(csv) && /Panel/.test(csv), 'the family schedule lists brace and panel with length and area', csv.slice(0, 600));
  await page.click('[data-famlist-dialog] button[value="close"]');
  const saved = await download('[data-save]'), txt = saved.bytes.toString('latin1');
  const file = '/tmp/mw1657-points.ifc'; fs.writeFileSync(file, saved.bytes);
  ok(/\.ifc$/i.test(saved.name) && /CadCraft_FamilyPoints/.test(txt) && /IFCTRIANGULATEDFACESET\(|IFCFACETEDBREP\(/.test(txt), 'the IFC written holds the points and the shapes: ' + saved.name);
  await page.setInputFiles('[data-file]', file);
  await page.waitForTimeout(3000); await settled();
  await page.waitForFunction(() => window.bimcraftFamilies?.state.elements.filter((e) => e.points).length > 0, null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const re = await placed();
  const sig = (l) => JSON.stringify(l.map((e) => [e.guid, e.pts, Math.round(e.measure?.length ?? e.measure?.area ?? 0)]).sort());
  ok(sig(re) === sig(all), 'opened again: the same points and sizes', sig(re) + ' / ' + sig(all));
  await press('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(1500);
  await shot(page, 'h-1-reopened');

  }
} catch (e) { fail++; console.log('  FAIL the run stopped: ' + e.message.split('\n').slice(0, 6).join(' | ')); await shot(page, 'stopped'); }
ok(!problems.length, 'no console or page errors', problems.slice(0, 5).join(' || '));
await browser.close();
console.log(fail ? fail + ' FAILED, ' + pass + ' ok' : 'all ' + pass + ' passed');
process.exit(fail ? 1 : 0);

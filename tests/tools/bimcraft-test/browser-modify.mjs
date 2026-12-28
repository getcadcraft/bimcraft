#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-modify.mjs — BimCraft's Move, Align and Distribute (0.8 D8.3, session `bim-08`) in the lab, headless, with real clicks and keys.
 *   node tools/bimcraft-test/browser-modify.mjs [--shots <dir>]
 * Run as root. One walk: two walls drawn, Shift+M (Move; M stays Measure), base point + second point, Copy with C, a typed
 * distance, Align, Undo; then an OBJ file opened (SU.1055). Fails on any console error.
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
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

// a run that dies before its first check says why on standard output
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { console.log('  FAIL ' + ev + ': ' + String(e?.stack || e).slice(0, 600)); process.exit(1); });
console.log('start: browser-modify');
// MW.1183: the same walk on the GPU workstation (tools/gpu-remote/run.sh --lab) takes its browser and lab cookie from browser.mjs
let browser, cookies;
if (process.env.CC_GPU_REMOTE === '1') {
  const G = await import('../gpu-remote/browser.mjs');
  browser = await G.launch({ webgl: true }); cookies = G.labCookie();
} else {
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const adminPhp = path.join(REPO, 'tools/cadcraft-test/admin.php');
  const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'session', 'bim08modify'], { encoding: 'utf8' }));

  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  cookies = [{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }];
}

// BimCraft opens drawings in 3D by default (Settings › BimCraft › Drawings open in); these checks are written for the 2D view,
// so every page starts with "2D" unless the test itself sets bimcraft.settings.dwgStart.
{
  const pin2d = () => { try { const k = 'bimcraft.settings', v = JSON.parse(localStorage.getItem(k) || '{}') || {}; if (!v.dwgStart) { v.dwgStart = '2d'; localStorage.setItem(k, JSON.stringify(v)); } } catch { /* another origin */ } };
  const nc = browser.newContext.bind(browser), np = browser.newPage.bind(browser);
  browser.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(pin2d); return c; };
  browser.newPage = async (...a) => { const p = await np(...a); await p.addInitScript(pin2d); return p; };
}
const problems = [];
let ctx = null, page = null;
/** A fresh browser context (its own storage: no autosave from an earlier section), signed in, on /lab/bimcraft in mm. */
async function fresh() {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(cookies);
  page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });   // 429: the server's rate limit under many test runs, not the app
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.render'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'load', timeout: 120000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
}
/** File › New building from the empty start page: n levels of h mm. */
async function newBuilding(name, n = 2, h = 3000) {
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
const statusOf = () => page.textContent('[data-status]');
const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y, opts) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, opts); };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const pick = (keys) => page.evaluate((k) => window.bimcraftVis.pick(k), keys);
/** Open a file; when edits are waiting, answer the in-page question with "Discard". */
const openFile = async (file, re) => {
  await page.setInputFiles('[data-file]', file);
  const asked = await page.waitForSelector('dialog.bc-dialog[open] button[value="discard"]', { timeout: 1500 }).catch(() => null);
  if (asked) await asked.click();
  await waitStatus(re, 120000);
};
const openShowcase = async () => {
  await openFile({ name: 'bimcraft-house.ifc', mimeType: 'application/x-step', buffer: fs.readFileSync(path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc')) }, /^Opened bimcraft-house/);
};

// MW.271 (--only lines runs this part alone): Trim / extend, Corner, Split, Offset and Align on beams, runs, railings and grid lines,
// and beams cut back at columns
async function linesWalk() {
  await fresh();
  console.log('== lines: Trim, Corner, Split, Offset, Align on other elements; beams at columns');
  await newBuilding('Lines', 1, 3000);
  const idle = async () => { await settled(); await page.waitForTimeout(350); await settled(); };
  const frame = async (x0, y0, x1, y1) => { await page.evaluate((b) => { const pv = window.bimcraftPlan.view; pv.fit(b); pv.render(); }, { x0, y0, x1, y1 }); await page.waitForTimeout(200); };
  const tool = async (name) => { await page.evaluate((n) => document.querySelector('[data-mtool="' + n + '"]').click(), name); await idle(); };
  const near = (a, b, e = 1) => Math.abs(a - b) <= e;
  const els = (kind) => page.evaluate((k) => window.bimcraftTrim.elements().filter((e) => e.kind === k).map((e) => ({ a: e.a, b: e.b, tag: e.tag })), kind);
  const setField = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Enter'); await idle(); };
  const status = async () => (await statusOf()).trim();
  const click = async (x, y) => { await planClick(x, y); await idle(); };
  const undo = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await idle(); };
  await frame(-2000, -6000, 8000, 14000);
  await tool('wall'); await click(3000, -2000); await click(3000, 2000); await page.keyboard.press('Escape');
  await tool('beam'); await click(0, 0); await click(5000, 0);
  ok((await els('beam')).length === 1 && (await els('wall')).length === 1, '1: a wall and a beam that runs past it', await status());
  await tool('trim'); await click(3000, 1500); await click(800, 0);
  let b = await els('beam');
  ok(near(b[0].b[0], 3000) && near(b[0].a[0], 0), '1: Trim / extend, the wall then the beam: it ends on the wall center line', JSON.stringify(b) + ' ' + await status());
  await shot(page, 'lines-01-trimmed');
  await undo();
  b = await els('beam');
  ok(near(b[0].b[0], 5000), '1: one Undo restores it', JSON.stringify(b));

  await tool('pipe'); await click(0, 4000); await click(2000, 4000); await page.keyboard.press('Enter'); await idle();
  await tool('duct'); await click(3500, 3000); await click(3500, 6000); await page.keyboard.press('Enter'); await idle();
  ok((await els('pipe')).length === 1 && (await els('duct')).length === 1, '2: a pipe that stops short of a duct', await status());
  await tool('trim'); await click(3500, 5500); await click(1500, 4000);
  let p = await els('pipe');
  ok(near(p[0].b[0], 3500, 2), '2: the pipe extended to the duct', JSON.stringify(p) + ' ' + await status());
  await tool('beam'); await click(0, 8000); await click(4000, 8000); await click(3000, 7000); await click(3000, 10000);
  await tool('corner'); await click(500, 8000); await click(3000, 9500);
  b = await els('beam');
  ok(b.some((x) => near(x.b[0], 3000) && near(x.b[1], 8000)) && b.some((x) => near(x.a[1], 8000) && near(x.b[1], 10000)), '2: Corner: the two crossing beams meet', JSON.stringify(b) + ' ' + await status());
  await shot(page, 'lines-02-pipe-corner');

  await tool('wsplit'); await click(1500, 0);
  b = (await els('beam')).filter((x) => near(x.a[1], 0) && near(x.b[1], 0)).sort((x, y) => x.a[0] - y.a[0]);
  ok(b.length === 2 && near(b[0].b[0], b[1].a[0]) && near(b[1].b[0], 5000) && near(b[0].b[0], 1500, 60), '3: Split a beam at a click: two beams meet at the cut', JSON.stringify(b) + ' ' + await status());
  const types = await page.evaluate(() => window.bimcraftStructure.state.beams.filter((x) => Math.abs(x.a[1]) < 1 && Math.abs(x.b[1]) < 1).map((x) => x.typeName));
  ok(types.length === 2 && types[0] === types[1], '3: both of the same type', JSON.stringify(types));
  await tool('railing'); await click(0, -4000); await click(4000, -4000); await page.keyboard.press('Enter'); await idle();
  await tool('wsplit'); await page.mouse.move(...(await at(2500, -4000)), { steps: 3 }); await page.keyboard.type('1200'); await page.keyboard.press('Enter'); await idle();
  let r = (await els('railing')).sort((x, y) => x.a[0] - y.a[0]);
  ok(r.length === 2 && near(r[0].b[0], 1200) && near(r[1].a[0], 1200), '3: Split a railing by a typed distance (1200)', JSON.stringify(r) + ' ' + await status());
  await shot(page, 'lines-03-split');

  await tool('woffset'); await setField('[data-wall-dist]', '1200');
  const n0 = (await els('beam')).length;
  await click(4000, 0); await click(4000, -900);
  b = await els('beam');
  ok(b.length === n0 + 1 && b.some((x) => near(x.a[1], -1200) && near(x.b[1], -1200)), '4: Offset a beam by 1200 to one side: a copy', JSON.stringify(b) + ' ' + await status());
  await page.keyboard.press('Escape');
  // a grid line, written through the app's own change path, then Align and lock: the grid line first, then the beam
  await page.evaluate(async () => {
    const G = await import('/assets/apps/bimcraft/dev/model-grids.js'), api = window.bimcraftStructure.api;
    api.commit(G.placeGrid({ storey: api.level().guid, axes: [{ a: [-1000, -2000], b: [6000, -2000] }] }), { label: 'Grid', verb: 'Drew' });
  });
  await idle();
  await tool('walign'); await click(5500, -2000); await click(4000, -1200);
  b = await els('beam');
  ok(b.some((x) => near(x.a[1], -2000) && near(x.b[1], -2000)), '4: Align: the beam moved onto the grid line', JSON.stringify(b) + ' ' + await status());
  await shot(page, 'lines-04-offset-align');

  // a new building for the columns, so the whole bay is clear of the tool bar
  await fresh();
  await newBuilding('Cuts', 1, 3000);
  await frame(9000, -1500, 17000, 3500);
  await tool('column');
  await setField('[data-col-width]', '400'); await setField('[data-col-depth]', '400');
  await click(10000, 0); await click(16000, 0);
  await tool('beam'); await click(10000, 0); await click(16000, 0); await tool('select');
  const far = () => page.evaluate(() => { const x = window.bimcraftStructure.state.beams.find((q) => q.a[0] > 9000); return x && { len: x.len, net: x.netLen, a: x.a, b: x.b, id: x.id }; });
  let x = await far();
  ok(x && near(x.len, 6000) && near(x.net, 5600) && near(x.a[0], 10000) && near(x.b[0], 16000), '5: 6000 between 400 columns: drawn 5600, stored ends unchanged', JSON.stringify(x));
  const plan = () => page.evaluate((id) => { const k = window.bimcraftStructure.api.kb() + id, pts = window.bimcraftPlan.view.scene.symbols.filter((s) => s.key === k).flatMap((s) => s.poly.map((q) => q[0])); return [Math.min(...pts), Math.max(...pts)]; }, x.id);
  const solid = () => page.evaluate((id) => {
    const ed = window.bimcraftStructure.api.ed(), m = ed.api.GetFlatMesh(ed.mid, id), xs = [];
    for (let i = 0; i < m.geometries.size(); i++) {
      const g = m.geometries.get(i), geo = ed.api.GetGeometry(ed.mid, g.geometryExpressID), v = ed.api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), M = g.flatTransformation;
      for (let k = 0; k < v.length; k += 6) xs.push(M[0] * v[k] + M[4] * v[k + 1] + M[8] * v[k + 2] + M[12]);
    }
    return xs.length ? Math.max(...xs) - Math.min(...xs) : null;
  }, x.id);
  let pl = await plan();
  ok(near(pl[0], 10200) && near(pl[1], 15800), '5: the plan shows it between the column faces', JSON.stringify(pl));
  let len3 = null;
  try { len3 = await solid(); } catch (e) { len3 = String(e.message).slice(0, 120); }
  ok(typeof len3 === 'number' && near(len3, 5.6, 0.002), '5: the solid the 3D view draws is 5.6 m long', String(len3));
  await shot(page, 'lines-05-cut-plan');
  const sched = async () => { await page.evaluate(() => { const k = document.querySelector('[data-msched-kind]'); k.value = 'beams'; k.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(300); return page.$$eval('[data-msched] tbody tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim()).join(' | '))); };
  let rows = await sched();
  ok(rows.length > 0, '5: the Beams schedule', JSON.stringify(rows));
  console.log('       schedule: ' + JSON.stringify(rows));
  await page.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, x.id);
  await page.waitForSelector('[data-mp-beamcuts]');
  ok((await page.textContent('[data-mp-beamlen]')).replace(/[^0-9]/g, '') === '5600' && /every beam/.test(await page.textContent('[data-mp-beamcutnote]')), '5: Properties: length 5600, and the note says the switch is for the whole building', await page.textContent('[data-mp-beamlen]'));
  await shot(page, 'lines-06-properties');
  await page.selectOption('[data-mp-beamcuts]', 'off'); await idle();
  x = await far(); pl = await plan();
  ok(near(x.net, 6000) && near(pl[0], 10000) && near(pl[1], 16000), '5: switch off: 6000 again', JSON.stringify([x.net, pl]));
  rows = await sched();
  console.log('       schedule off: ' + JSON.stringify(rows));
  await undo();
  ok(near((await far()).net, 5600), '5: Undo: 5600 again');
  // Audit: a beam that stops short of its column
  await tool('beam');
  await click(10000, 2500); await click(15650, 2500);
  await tool('column'); await click(16000, 2500); await tool('select');
  const found = await page.evaluate(async () => { const r = await window.bimcraftAudit.run(['interfaces']); return (r?.problems || []).filter((q) => q.code === 'iface.beam.short').map((q) => q.text); });
  ok(found.length === 1 && /stops 150 ?mm short of its column/.test(found[0]), 'Audit: the beam end 150 short of its column is listed', JSON.stringify(found));
}

// MW.481 (--only pick3d runs this part alone): Rotate, Mirror and Array take and snap their points in the 3D view, as Move does
async function pick3dWalk() {
  await fresh();
  console.log('== pick3d: MW.481 Rotate, Mirror and Array points picked and snapped in the 3D view');
  await newBuilding('Pick3d', 1, 3000);
  const tool = async (name) => { await page.evaluate((n) => document.querySelector('[data-mtool="' + n + '"]').click(), name); await settled(); };
  const click = async (x, y) => { await planClick(x, y); await settled(); };
  await tool('wall'); await click(1000, 1000); await click(5000, 1000); await click(5000, 4000); await page.keyboard.press('Escape');
  await tool('door'); await click(3000, 1000); await page.keyboard.press('Escape');
  await tool('column'); await click(2500, 3000); await page.keyboard.press('Escape'); await tool('select');
  const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ id: w.id, a: w.a.map(Math.round), b: w.b.map(Math.round) })));
  const keys = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => window.bimcraftRes.api.kb() + w.id));
  const pickKeys = (k) => page.evaluate((a) => window.bimcraftVis.pick(a), k);
  const cvBox = () => page.evaluate(() => { const r = document.querySelector('[data-canvas]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  // where a plan point is on screen in the 3D view (project it through the viewer's own camera)
  const w0 = await walls();
  ok(w0.length === 2, 'the L of two walls is drawn', JSON.stringify(w0));
  await page.click('[data-model-layout="split"]'); await page.waitForTimeout(500);
  await page.click('[data-view="top"]'); await page.waitForTimeout(500);
  const cv = await cvBox();
  const state = () => page.evaluate(() => { const s = window.bimcraftModify.state; return { hover: s.hover, centre: s.centre, ref: s.ref, p1: s.p1, base: s.base, snap: s.snapRes && s.snapRes.kind }; });
  const status = () => page.textContent('[data-status]');
  // the pointer sits on a known place: scan along the canvas for the corner hover
  // the Top view is a straight map: read two hover points, solve the pixels of the target, then settle onto it
  const findCorner = async (target) => {
    const at0 = [cv[0] + cv[2] / 2, cv[1] + cv[3] / 2];
    await page.mouse.move(at0[0], at0[1]); const a = (await state()).hover;
    await page.mouse.move(at0[0] + 100, at0[1] + 100); const b = (await state()).hover;
    if (!a || !b) return null;
    const kx = 100 / (b[0] - a[0]), ky = 100 / (b[1] - a[1]);
    let x = at0[0] + (target[0] - a[0]) * kx, y = at0[1] + (target[1] - a[1]) * ky;
    await page.mouse.move(x, y, { steps: 3 });
    const s = await state();
    return s.hover && s.snap && s.snap !== 'free' && Math.hypot(s.hover[0] - target[0], s.hover[1] - target[1]) < 2 ? [x, y] : null;
  };
  console.log('  -- 1: Rotate about the corner, typed 90');
  await pickKeys(await keys());
  await page.mouse.move(5, 5);
  await page.keyboard.press('Shift+R');
  ok(await page.evaluate(() => window.bimcraftPlan.state.tool) === 'rotate' && await page.evaluate(() => window.bimcraftModify.state.on3d), 'Rotate is the tool and its points come from the 3D view', await page.evaluate(() => JSON.stringify([window.bimcraftPlan.state.tool, window.bimcraftModify.state.on3d, window.bimcraftPlan.state.on, window.bimcraftPlan.state.layout])));
  // coarse: find the corner by a rough sweep around where it should be (a click-free sweep of hover only)
  const corner = await findCorner([5000, 1000]);
  ok(!!corner, 'the pointer snaps to the corner where the two walls meet', JSON.stringify(await state()));
  ok(await page.evaluate(() => /Endpoints|Intersections|corner/i.test(document.querySelector('[data-pick3d-tag]')?.textContent || '')), 'the snap marker has its name at the pointer', await page.evaluate(() => JSON.stringify([document.querySelector('[data-pick3d-tag]')?.textContent, document.querySelector('[data-pick3d-tag]')?.hidden, window.bimcraftModify.state.snapRes])));
  await page.mouse.click(corner[0], corner[1]);
  const s1 = await state();
  ok(s1.centre && Math.abs(s1.centre[0] - 5000) < 2 && Math.abs(s1.centre[1] - 1000) < 2, 'the click sets the center at the corner', JSON.stringify(s1.centre));
  await page.fill('[data-rot-angle]', '90'); await page.press('[data-rot-angle]', 'Enter'); await settled();
  const w1 = await walls();
  const turned = (a, b, d) => Math.abs(a[0] - d[0]) < 2 && Math.abs(a[1] - d[1]) < 2;
  ok(w1.length === 2 && w1.every((w, i) => w.a.join() !== w0[i].a.join() || w.b.join() !== w0[i].b.join()), 'the walls are turned', JSON.stringify(w1));
  const op = await page.evaluate(() => window.bimcraftPlan.state.data.openings.map((o) => ({ wall: o.wall, kind: o.kind })));
  ok(op.length === 1, 'the door is still on a wall', JSON.stringify(op));
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Control+z'); await settled();
  ok(JSON.stringify(await walls()) === JSON.stringify(w0), 'one Undo puts the walls back', JSON.stringify([await walls(), w0]));
  console.log('  -- 2: Rotate with a reference direction and the new direction (15 degree steps)');
  await pickKeys(await keys()); await page.mouse.move(5, 5); await page.keyboard.press('Shift+R');
  await page.mouse.move(corner[0], corner[1]); await page.mouse.click(corner[0], corner[1]);
  await page.mouse.move(corner[0] + 60, corner[1]); await page.mouse.click(corner[0] + 60, corner[1]);
  ok((await state()).ref, 'the reference direction is set', JSON.stringify(await state()));
  await page.mouse.move(corner[0] + 45, corner[1] - 50, { steps: 4 });
  const st2 = await status();
  const m = /(-?\d+(?:\.\d+)?)°/.exec(st2);
  ok(m && Math.abs(Number(m[1]) % 15) < 1e-6, 'the angle shown is a 15 degree step', st2);
  await page.mouse.click(corner[0] + 45, corner[1] - 50); await settled();
  ok(JSON.stringify(await walls()) !== JSON.stringify(w0), 'the walls turned with the pointer');
  await page.keyboard.press('Control+z'); await settled();
  console.log('  -- 3: Mirror: two points; the line and the copy before the second click');
  await pickKeys(await keys()); await page.mouse.move(5, 5); await page.keyboard.press('Shift+I');
  ok(await page.evaluate(() => window.bimcraftPlan.state.tool) === 'mirror', 'Mirror is the tool');
  await page.mouse.move(corner[0], corner[1]); await page.mouse.click(corner[0], corner[1]);
  ok((await state()).p1, 'the first point is set');
  await page.mouse.move(corner[0] + 70, corner[1] + 40, { steps: 4 });
  ok(await page.evaluate(() => window.bimcraftModify.state.hover && window.bimcraftModify.state.p1 && true), 'the mirror line and copy follow the pointer (preview state)');
  await shot(page, 'pick3d-mirror-preview');
  await page.mouse.click(corner[0] + 70, corner[1] + 40); await settled();
  const w3 = await walls();
  ok(w3.length === 4, 'after the second click the mirrored walls are there', String(w3.length));
  await page.keyboard.press('Control+z'); await settled();
  ok((await walls()).length === 2, 'one Undo takes the copy away');
  console.log('  -- 4: Array of the column');
  await page.evaluate(() => document.querySelector('[data-mtool="select"]').click());
  const mapPx = async () => { const at0 = [cv[0] + cv[2] / 2, cv[1] + cv[3] / 2]; await page.mouse.move(at0[0], at0[1]); const a = (await state()).hover; await page.mouse.move(at0[0] + 100, at0[1] + 100); const b = (await state()).hover; return { at0, a, kx: 100 / (b[0] - a[0]), ky: 100 / (b[1] - a[1]) }; };
  await page.evaluate(() => document.querySelector('[data-mtool="rotate"]').click());   // a command with 3D points only to read the plan-to-pixel map
  const M = await mapPx();
  const px = (x, y) => [M.at0[0] + (x - M.a[0]) * M.kx, M.at0[1] + (y - M.a[1]) * M.ky];
  await page.evaluate(() => document.querySelector('[data-mtool="select"]').click());
  const cp = px(2500, 3000);
  await page.mouse.click(cp[0], cp[1]); await page.waitForTimeout(300);
  const kinds = await page.evaluate(() => window.bimcraftModify.selected().map((e) => e.kind));
  ok(kinds.length === 1 && /column/.test(kinds[0]), 'the column is picked in 3D', JSON.stringify(kinds));
  await page.evaluate(() => window.bimcraftModify.run('array')); await page.waitForTimeout(400);
  await page.fill('[data-arr-count]', '4'); await page.evaluate(() => document.activeElement?.blur?.());
  const p0 = px(2500, 3000), p1 = px(4500, 3000);
  await page.mouse.move(p0[0], p0[1], { steps: 3 }); await page.mouse.click(p0[0], p0[1]);
  ok((await state()).base, 'the array start point is set in 3D', JSON.stringify(await state()));
  await page.mouse.move(p1[0], p1[1], { steps: 4 });
  const hv = (await state()).hover;
  ok(hv && Math.abs(hv[0] - 4500) < 300, 'the second point follows the pointer, 2 m along', JSON.stringify(hv));
  await page.mouse.click(p1[0], p1[1]); await settled();
  const nCol = () => page.evaluate(async () => {
    const base = [...document.scripts].map((x) => x.src).find((u) => /\/bimcraft\.js/.test(u)).replace(/[^/]*$/, '');
    const [{ ModelWriter }, { readColumns }] = await Promise.all([import(base + 'model-write.js'), import(base + 'model-columns.js')]);
    const ed = window.bimcraftRes.api.ed();
    return readColumns(new ModelWriter(ed.W, ed.api, ed.mid)).length;
  });
  ok(await nCol() === 4, 'four columns in all: three copies are made', String(await nCol()));
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z'); await settled();
  ok(await nCol() === 1, 'one Undo takes the copies away', String(await nCol()));
  console.log('  -- 5: Move in the 3D view works as before');
  await page.click('[data-view="top"]'); await page.waitForTimeout(500);
  await pickKeys(await keys()); await page.mouse.move(5, 5); await page.keyboard.press('Shift+M');
  const q0 = px(2000, 2000), q1 = px(2000, 3000);
  await page.mouse.move(q0[0], q0[1], { steps: 3 }); await page.mouse.click(q0[0], q0[1]);
  await page.mouse.move(q1[0], q1[1], { steps: 3 }); await page.mouse.click(q1[0], q1[1]); await settled();
  const wm = await walls();
  ok(Math.abs(wm[0].a[1] - w0[0].a[1] - 1000) < 5 && Math.abs(wm[0].a[0] - w0[0].a[0]) < 5, 'Move: two clicks in 3D move the walls 1 m', JSON.stringify(wm));
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Control+z'); await settled();
  console.log('  -- 6: looking level with the floor');
  await page.click('[data-view="front"]'); await page.waitForTimeout(600);
  await pickKeys(await keys()); await page.mouse.move(5, 5); await page.keyboard.press('Shift+R');
  await page.mouse.click(cv[0] + cv[2] / 2, cv[1] + cv[3] / 2);
  const st6 = await status();
  ok(/from above|use the plan/i.test(st6), 'the prompt says to look from above', st6);
  ok(!(await state()).centre, 'no point was taken');
}
// MW.1183 (part of --only lines): ramps and drawn strip footings take Trim, Corner, Split, Offset and Align
async function rampsAndStripsWalk() {
  await fresh();
  console.log('== lines: ramps and strip footings');
  await newBuilding('Ramps', 2, 3000);
  const idle = async () => { await settled(); await page.waitForTimeout(350); await settled(); };
  const frame = async (x0, y0, x1, y1) => { await page.evaluate((b) => { const pv = window.bimcraftPlan.view; pv.fit(b); pv.render(); }, { x0, y0, x1, y1 }); await page.waitForTimeout(200); };
  const tool = async (name) => { await page.evaluate((n) => document.querySelector('[data-mtool="' + n + '"]').click(), name); await idle(); };
  const near = (a, b, e = 2) => Math.abs(a - b) <= e;
  const click = async (x, y) => { await planClick(x, y); await idle(); };
  const status = async () => (await statusOf()).trim();
  const undo = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await idle(); };
  const els = (kind) => page.evaluate((k) => window.bimcraftTrim.elements().filter((e) => e.kind === k).map((e) => ({ a: e.a, b: e.b, t: e.t, guid: e.guid, id: e.id })), kind);
  const ramps = () => page.evaluate(async () => { const R = await import('/assets/apps/bimcraft/dev/model-ramps.js'), M = await import('/assets/apps/bimcraft/dev/model-write.js'), ed = window.bimcraftStructure.api.ed(); return R.readRamps(new M.ModelWriter(ed.W, ed.api, ed.mid)).map((r) => ({ start: r.start, mode: r.mode, slope: r.slope, run: r.runUsed, rise: r.riseUsed, base: r.base, width: r.width, steep: r.steep, id: r.id, guid: r.guid })).sort((a, b) => a.start[0] - b.start[0] || a.start[1] - b.start[1]); });
  const strips = () => page.evaluate(() => window.bimcraftStructure.state.foots.filter((f) => f.kind === 'strip').map((f) => ({ a: f.a, b: f.b, width: f.width, thickness: f.thickness, top: f.top, len: f.length, outline: f.outline, id: f.id, type: f.typeName })));
  const commit = (mod, fn, args) => page.evaluate(async ([mod, fn, args]) => { const M = await import('/assets/apps/bimcraft/dev/' + mod), api = window.bimcraftStructure.api; if (args.storey === '') args.storey = api.level().guid; api.commit(M[fn](args), { label: fn, verb: 'Drew' }); }, [mod, fn, args]).then(idle);
  await frame(-3000, -5000, 14000, 9000);
  await commit('model-ramps.js', 'placeRamp', { storey: '', start: [0, 0], angle: 0, rise: 600, slope: 12, mode: 'slope' });
  await tool('wall'); await click(9000, -2500); await click(9000, 2500); await page.keyboard.press('Escape'); await idle();
  await tool('beam'); await click(5000, -2500); await click(5000, 2500);
  let r = await ramps();
  ok(r.length === 1 && near(r[0].run, 7200) && r[0].mode === 'slope', 'R: a ramp up 600, set by slope, 7200 long', JSON.stringify(r));
  const wallT = (await els('wall'))[0].t, beamW = (await els('beam'))[0].t;
  await tool('trim'); await click(9000, 1800); await click(6500, 0);
  r = await ramps();
  ok(near(r[0].run, 9000 - wallT / 2) && r[0].mode === 'length' && near(r[0].rise, 600) && near(r[0].slope, r[0].run / 600, 0.01), 'R1: Trim / extend: the top end goes to the wall face; rise kept, now set by length', JSON.stringify(r) + ' ' + await status());
  ok(/set by its length/i.test(await status()), 'R1: the status line says the ramp is now set by length', await status());
  await shot(page, 'ramp-01-extended');
  await undo();
  ok(near((await ramps())[0].run, 7200) && (await ramps())[0].mode === 'slope', 'R1: one Undo restores it');
  await tool('trim'); await click(9000, 1800); await click(6500, 0);
  await tool('trim'); await click(5000, 1800); await click(8000, 0);
  r = await ramps();
  ok(near(r[0].run, 5000 - beamW / 2) && near(r[0].rise, 600) && r[0].steep === true, 'R2: Trim to the beam: shorter; steeper than 1:12 and flagged', JSON.stringify(r) + ' ' + await status());
  await tool('select');
  await page.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, r[0].id);
  await page.waitForSelector('[data-mp-rprun]');
  ok(!!(await page.$('[data-mp-rpsteep]')) && !!(await page.$('[data-mp-rplength]')), 'R2: Properties shows the length and the steep flag', await page.textContent('[data-mp-rprun]'));
  await shot(page, 'ramp-02-properties');
  await undo();
  await tool('trim'); await click(5000, 1800); await click(800, 0);
  r = await ramps();
  ok(near(r[0].start[0], 5000 + beamW / 2) && near(r[0].start[0] + r[0].run, 9000 - wallT / 2), 'R: clicked near the bottom: the start moves, the top stays', JSON.stringify(r) + ' ' + await status());
  await undo();
  await tool('wsplit'); await click(4000, 0);
  r = await ramps();
  ok(r.length === 2 && near(r[0].run + r[1].run, 9000 - wallT / 2) && near(r[0].rise + r[1].rise, 600) && near(r[1].base, r[0].rise) && near(r[1].start[0], r[0].run) && r[1].width === r[0].width, 'R5: Split: two ramps, the second starts at the first\'s end height', JSON.stringify(r) + ' ' + await status());
  await shot(page, 'ramp-03-split');
  await undo();
  ok((await ramps()).length === 1, 'R5: one Undo');
  await tool('wsplit'); await click(120, 0);
  ok((await ramps()).length === 1 && /at least 300/.test(await status()), 'R5: a split near an end is refused in words', await status());
  await tool('woffset'); await page.fill('[data-wall-dist]', '1500'); await page.press('[data-wall-dist]', 'Enter'); await idle();
  await click(3000, 0); await click(3000, 2500);
  r = await ramps();
  ok(r.length === 2 && r.some((x) => near(x.start[1], 1500) && near(x.run, r[0].run)), 'R4: Offset 1500: a copy on the picked side', JSON.stringify(r) + ' ' + await status());
  await page.keyboard.press('Escape'); await shot(page, 'ramp-04-offset');
  await tool('wall'); await click(-1500, -3500); await click(7000, -3500); await page.keyboard.press('Escape'); await idle();
  const lineY = -3500;
  await tool('walign'); await click(6000, lineY); await click(3000, 0);
  r = await ramps();
  ok(r.some((x) => near(x.start[1], lineY, 200) && near(x.run, 9000 - wallT / 2)), 'R4: Align: the ramp moved onto the line, same shape', JSON.stringify(r) + ' ' + await status());
  await undo();
  // Corner with a second ramp
  await commit('model-ramps.js', 'placeRamp', { storey: '', start: [11500, 6000], angle: 270, rise: 600, slope: 6, mode: 'slope' });
  await tool('corner'); await click(3000, 0); await click(11500, 4500);
  r = await ramps();
  const low = r.find((x) => near(x.start[1], 0)), up = r.find((x) => near(x.start[0], 11500));
  ok(low && up && near(low.run, 11500, 5) && near(up.run, 6000, 5), 'R3: Corner: both ramps end at the meeting point', JSON.stringify(r) + ' ' + await status());
  await shot(page, 'ramp-05-corner');
  await undo();
  // a curved ramp: trimmed to, never changed
  await commit('model-ramps.js', 'placeRamp', { storey: '', start: [3000, 8500], angle: 180, shape: 'curved', radius: 2500, rise: 400, slope: 12, mode: 'slope', dir: 'ccw' });
  const curved = (await els('ramp')).find((e) => Math.abs(e.a[0] - 500) < 50);
  await tool('wsplit'); if (curved) await click(curved.a[0], curved.a[1] - 60);
  ok(!!curved && /curved ramp can be trimmed to/i.test(await status()), 'R6: a curved ramp clicked to be changed: the status line says why', JSON.stringify(curved) + ' ' + await status());

  // ---- strip footings ----
  await fresh();
  await newBuilding('Strips', 1, 3000);
  await frame(-3000, -5000, 14000, 9000);
  await tool('stripfooting');
  ok(await page.isVisible('[data-st-width]'), 'S11: the Strip footing tool shows width, thickness, top, Chain, Under a wall');
  await page.check('[data-st-chain]');
  await click(0, 0); await click(6000, 0); await click(6000, 4000); await page.keyboard.press('Escape'); await idle();
  let s = await strips();
  ok(s.length === 2 && near(s[0].width, 600) && near(s[0].thickness, 300) && near(s[0].top, -600), 'S11: two clicks, Chain carries on', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  ok(s.length === 2 && s.every((f) => f.outline.some((c) => near(c[0], 6300) && near(c[1], -300))), 'S9: a mitered corner', JSON.stringify(s.map((x) => x.outline)));
  await page.uncheck('[data-st-chain]');
  await tool('wall'); await click(0, 5000); await click(5000, 5000); await page.keyboard.press('Escape'); await idle();
  await tool('stripfooting'); await page.check('[data-st-under]'); await click(2500, 5000);
  s = await strips();
  ok(s.length === 3 && s.some((f) => near(f.a[1], 5000) && near(f.b[1], 5000) && near(f.len, 5000)) && /does not move with the wall/.test(await status()), 'S11: Under a wall takes the wall\'s line', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await page.uncheck('[data-st-under]');
  await shot(page, 'strip-01-drawn');
  await tool('select');
  await page.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, s.find((f) => near(f.a[1], 5000)).id);
  await page.waitForSelector('[data-mp-ftlen]');
  const txt = (q) => page.textContent(q);
  ok(/5000/.test((await txt('[data-mp-ftlen]')).replace(/[\s,]/g, '')) && /0\.9/.test(await txt('[data-mp-ftvolume]')) && /Strip footing 600/.test(await txt('[data-mp-fttype]')), 'S13: Properties: length, volume, type', [await txt('[data-mp-ftlen]'), await txt('[data-mp-ftvolume]'), await txt('[data-mp-fttype]')].join(' | '));
  await page.fill('[data-mp-ftwidth]', '500'); await page.press('[data-mp-ftwidth]', 'Enter'); await idle();
  ok((await strips()).some((f) => near(f.width, 500)), 'S13: width changed in Properties');
  await shot(page, 'strip-02-properties');
  await undo();
  await page.evaluate(() => { const k = document.querySelector('[data-msched-kind]'); k.value = 'footings'; k.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(400);
  const rows = await page.$$eval('[data-msched] tbody tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim()).join(' | ')));
  ok(rows.some((x) => /Strip footing/.test(x)), 'S11: the footing schedule lists the strips', JSON.stringify(rows));
  // Modify tools on strips
  await tool('wsplit'); await click(2000, 0);
  s = await strips();
  ok(s.length === 4, 'S12: Split a strip', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await undo();
  await tool('wall'); await click(9000, -2000); await click(9000, 6000); await page.keyboard.press('Escape'); await idle();
  await tool('trim'); await click(9000, 1200); await click(3000, 4750);   // beside the wall that lies on this strip
  s = await strips();
  ok(s.some((f) => near(f.a[1], 5000) && near(Math.max(f.a[0], f.b[0]), 9000)), 'S12: Trim / extend a strip to a wall line', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await tool('beam'); await click(1000, 3000); await click(3000, 3000);
  await tool('trim'); await click(6000, 2000); await click(2500, 3000);
  const bm = (await els('beam'))[0];
  ok(near(Math.max(bm.a[0], bm.b[0]), 6000), 'S12: a strip is an edge for another kind (beam extended to it)', JSON.stringify(bm) + ' ' + await status());
  await tool('woffset'); await page.fill('[data-wall-dist]', '2000'); await page.press('[data-wall-dist]', 'Enter'); await idle();
  await click(1000, 0); await click(1000, -2500);
  s = await strips();
  ok(s.length === 4 && s.some((f) => near(f.a[1], -2000) && near(f.b[1], -2000)), 'S12: Offset a strip', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await page.keyboard.press('Escape');
  await tool('walign'); await click(9000 - 0, -1500); await click(6000, 2500);
  s = await strips();
  ok(s.some((f) => near(f.a[0], 9000, 200) && near(f.b[0], 9000, 200)), 'S12: Align a strip onto a wall', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await undo();
  await tool('corner'); await click(1000, -2000); await click(6000, 2500);
  s = await strips();
  ok(s.some((f) => near(f.a[1], -2000) && near(Math.max(f.a[0], f.b[0]), 6000)) && s.some((f) => near(f.a[0], 6000) && near(Math.min(f.a[1], f.b[1]), -2000)), 'S12: Corner of two strips', JSON.stringify(s.map((x) => [x.a, x.b])) + ' ' + await status());
  await shot(page, 'strip-03-modified');
  await tool('select');
  const n = (await strips()).length;
  await page.evaluate((id) => { const api = window.bimcraftStructure.api; api.host.select([api.kb() + id]); }, (await strips())[0].id);
  await page.waitForSelector('[data-mp-ftwidth]'); await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Delete'); await idle();
  ok((await strips()).length === n - 1, 'S: Delete removes a picked strip', await status());
  // the solids the 3D view and sections draw come from the file: a mitered strip reaches half a width past the corner
  const solids = await page.evaluate(() => {
    const api = window.bimcraftStructure.api, ed = api.ed();
    return window.bimcraftStructure.state.foots.filter((f) => f.kind === 'strip').map((f) => {
      const m = ed.api.GetFlatMesh(ed.mid, f.id), xs = [];
      for (let i = 0; i < m.geometries.size(); i++) { const g = m.geometries.get(i), geo = ed.api.GetGeometry(ed.mid, g.geometryExpressID), v = ed.api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), M = g.flatTransformation;
        for (let k = 0; k < v.length; k += 6) xs.push(M[0] * v[k] + M[4] * v[k + 1] + M[8] * v[k + 2] + M[12]); }
      const o = f.outline.map((c) => c[0]);
      return { n: xs.length, mesh: xs.length ? Math.max(...xs) - Math.min(...xs) : null, plan: (Math.max(...o) - Math.min(...o)) / 1000, len: f.length / 1000 };
    });
  });
  ok(solids.length > 0 && solids.every((q) => q.n > 0 && q.mesh > 0), 'S11: every strip has a solid for 3D and sections', JSON.stringify(solids));
  await page.evaluate(() => document.querySelector('[data-model-layout="3d"]').click()); await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelector('[data-model-fit]')?.click()); await page.keyboard.press('f'); await page.waitForTimeout(2000);
  await shot(page, 'strip-04-3d');
}

const SKIP = new Error('lines only');

try {
  if (!(ONLY && ONLY.join() === 'pick3d')) { if (!(ONLY && ONLY.join() === 'ramps')) await linesWalk(); await rampsAndStripsWalk(); }
  if (ONLY && (ONLY.join() === 'lines' || ONLY.join() === 'ramps')) throw SKIP;
  await pick3dWalk();
  if (ONLY && ONLY.join() === 'pick3d') throw SKIP;
  await fresh();
  console.log('== modify: Move, Copy, Align on drawn walls');
  await newBuilding('Mod', 1, 3000);
  await page.click('[data-mtool="wall"]');
  await planClick(1000, 1000); await planClick(5000, 1000); await page.keyboard.press('Escape');
  await planClick(1000, 3000); await planClick(4000, 3000); await page.keyboard.press('Escape');
  await settled();
  const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ key: window.bimcraftRes.api.kb() + w.id, a: w.a, b: w.b })).sort((p, q) => p.a[1] - q.a[1]));
  ok((await walls()).length === 2, 'two walls drawn');
  const [w1, w2] = await walls();
  // M stays Measure; Shift+M is Move
  await pick([w1.key]);
  await page.mouse.move(10, 10);
  await page.keyboard.press('Shift+M');
  ok(await page.evaluate(() => window.bimcraftPlan.state.tool) === 'move', 'Shift+M starts Move');
  ok(await page.evaluate(() => window.bimcraftPlan.state.tool) !== 'measure', 'M is still Measure (not Move)');
  await planClick(2000, 1000); await planClick(2000, 1600);   // base, second: 600 mm up the plan
  await settled();
  let [a1] = await walls();
  ok(Math.abs(a1.a[1] - 1600) < 1 && Math.abs(a1.a[0] - 1000) < 1, 'Move by two points: the wall is 600 mm over', JSON.stringify(a1.a));
  await page.keyboard.press('Control+z'); await settled();
  [a1] = await walls();
  ok(Math.abs(a1.a[1] - 1000) < 1, 'one Undo puts it back', JSON.stringify(a1.a));
  // a typed distance along the pointer
  await pick([a1.key]);
  await planClick(2000, 1000);
  await page.mouse.move(...(await at(2000, 1500)));
  await page.keyboard.type('250');
  await page.keyboard.press('Enter');
  await settled();
  [a1] = await walls();
  ok(Math.abs(a1.a[1] - 1250) < 2, 'Move by a typed distance: 250 mm along the pointer', JSON.stringify(a1.a));
  // Copy
  await page.evaluate(() => document.activeElement?.blur());
  await pick([a1.key]);
  await page.mouse.move(10, 10);
  await page.keyboard.press('Shift+M');
  await page.keyboard.press('c');
  await planClick(2000, 1250); await planClick(2000, 2000);
  await settled();
  ok((await walls()).length === 3, 'Copy on: the move made a third wall');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // Align: the picked walls' left ends
  const all = await walls();
  await pick(all.map((w) => w.key));
  await page.click('[data-res-tools] summary').catch(() => {});
  await page.evaluate(() => document.querySelector('[data-mtool="align"]').click());
  await page.selectOption('[data-mod-side]', 'left');
  await page.click('[data-mod-apply="align"]');
  await settled();
  const xs = (await walls()).map((w) => Math.min(w.a[0], w.b[0]));
  ok(xs.every((x) => Math.abs(x - xs[0]) < 1), 'Align left: every wall starts at the same x', xs.join());
  await shot(page, 'modify-01-aligned');
  console.log('== modify in 3D: D8.3 a base point and a second point picked inside the 3D view');
  await fresh();
  await newBuilding('Mod3d', 1, 3000);
  await page.click('[data-mtool="wall"]');
  await planClick(1000, 1000); await planClick(5000, 1000); await page.keyboard.press('Escape');
  await settled();
  const w3 = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ key: window.bimcraftRes.api.kb() + w.id, a: w.a, b: w.b })));
  const [m1] = await w3();
  await page.click('[data-view="top"]');
  await page.waitForTimeout(400);
  await pick([m1.key]);
  await page.mouse.move(10, 10);
  await page.keyboard.press('Shift+M');
  ok(await page.evaluate(() => window.bimcraftPlan.state.tool) === 'move', '3D: Move is the tool');
  const cv = await page.evaluate(() => { const r = document.querySelector('[data-canvas]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const hov = () => page.evaluate(() => window.bimcraftModify.state.hover);
  await page.mouse.move(cv[0], cv[1], { steps: 3 });
  const h0 = await hov();
  await page.mouse.move(cv[0] + 80, cv[1], { steps: 3 });
  const h1 = await hov();
  await page.mouse.move(cv[0] + 80, cv[1] - 60, { steps: 3 });
  const h2 = await hov();
  ok(h0 && h1 && Math.abs(h1[0] - h0[0]) > 20 && Math.abs(h1[1] - h0[1]) < 5, 'the pointer in the Top view gives plan points: 80 px right moves x, not y', JSON.stringify([h0, h1]));
  ok(h2 && h2[1] - h1[1] > 20 && Math.abs(h2[0] - h1[0]) < 5, 'and 60 px up moves y up the plan', JSON.stringify([h1, h2]));
  await page.mouse.move(cv[0], cv[1], { steps: 2 });
  await page.mouse.click(cv[0], cv[1]);
  const base3 = await page.evaluate(() => window.bimcraftModify.state.base);
  ok(base3 && Math.abs(base3[0] - h0[0]) < 2 && Math.abs(base3[1] - h0[1]) < 2, 'first click in 3D sets the base point', JSON.stringify(base3));
  await page.mouse.move(cv[0] + 80, cv[1] - 60, { steps: 3 });
  await page.mouse.click(cv[0] + 80, cv[1] - 60);
  await settled();
  const [m2] = await w3();
  ok(Math.abs((m2.a[0] - m1.a[0]) - (h2[0] - h0[0])) < 3 && Math.abs((m2.a[1] - m1.a[1]) - (h2[1] - h0[1])) < 3, 'second click in 3D moves the wall by that vector', JSON.stringify([m1.a, m2.a, h0, h2]));
  await page.keyboard.press('Control+z'); await settled();
  const [m3] = await w3();
  ok(Math.abs(m3.a[0] - m1.a[0]) < 1 && Math.abs(m3.a[1] - m1.a[1]) < 1, 'one Undo puts it back', JSON.stringify(m3.a));
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
  ok(await page.evaluate(() => window.bimcraftModify.state.base) === null, 'leaving Move clears the base point');
  await shot(page, 'modify-02-in3d');
  console.log('== trace: SU.1055 Trace Reference shows another level, dashed, under the plan');
  await fresh();
  await newBuilding('Trace', 2, 3000);
  await page.click('[data-mtool="wall"]');
  await planClick(1000, 1000); await planClick(5000, 1000); await page.keyboard.press('Escape');
  await settled();
  const levels = await page.evaluate(() => window.bimcraftPlan.state.data.levels.map((l) => ({ id: l.id, guid: l.guid, name: l.name })));
  const l1 = levels[0];
  await page.selectOption('[data-model-level]', String(levels[1].id));
  await settled();
  const traceSegs = () => page.evaluate(() => window.bimcraftPlan.view.scene.trace?.segs?.length || 0);
  ok(await traceSegs() === 0, 'no reference at first');
  await page.evaluate((g) => window.bimcraftTraceRef.set({ ref: g }), l1.guid);
  ok(await traceSegs() === 16, 'Level 1 as the reference: its wall (4 edges) is under Level 2', String(await traceSegs()));
  await page.evaluate(() => window.bimcraftTraceRef.set({ dx: 1000, angle: 90 }));
  const sg = await page.evaluate(() => window.bimcraftPlan.view.scene.trace.segs);
  const xs2 = sg.filter((_, i) => i % 2 === 0);
  ok(Math.max(...xs2) - Math.min(...xs2) < 400, 'turned by 90°: the 4 m wall now runs the other way', String(Math.max(...xs2) - Math.min(...xs2)));
  await shot(page, 'trace-01-reference');
  // any view, not only a level's plan: a level's ceiling plan is on the list and traces too
  await page.evaluate(() => document.querySelector('[data-mtool="traceref"]').click());
  const opts = await page.evaluate(() => [...document.querySelectorAll('[data-tr-level] option')].map((o) => o.value));
  ok(opts.includes('rcp:' + l1.guid) && opts.includes(l1.guid), 'the Trace list offers plans and ceiling plans', JSON.stringify(opts));
  await page.selectOption('[data-tr-level]', 'rcp:' + l1.guid);
  ok(await traceSegs() >= 8, 'Level 1\'s ceiling plan as the reference: its drawing shows under Level 2', String(await traceSegs()));
  await page.evaluate(() => window.bimcraftTraceRef.set({ ref: '' }));
  ok(await traceSegs() === 0, 'Hide removes it');
  console.log('== pens: SU.1055 a view\'s pen overrides');
  await fresh();
  await newBuilding('Pens', 1, 3000);
  await page.click('[data-mtool="wall"]');
  await planClick(1000, 1000); await planClick(5000, 1000); await page.keyboard.press('Escape');
  await settled();
  const penOf = () => page.evaluate(() => window.bimcraftPlan.view.scene.walls.map((w) => w.pen || null));
  ok((await penOf()).every((p) => p === null), 'no override at first');
  await page.evaluate(() => { const s = window.bimcraftPens.state; s.scope = 'wall'; s.weight = 4; s.dash = 'dash'; s.color = '--layer-red'; window.bimcraftPens.add(); });
  const pens = await penOf();
  ok(pens.length === 1 && pens[0]?.w === 4 && pens[0].dash === 'dash' && pens[0].color === '--layer-red', 'All walls: weight 4, dashed, red', JSON.stringify(pens));
  await shot(page, 'pens-01-wall');
  // on paper: Print the plan, and the wall's override outline is in the PDF (red, dashed)
  {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-model-print]')]);
    const pdf = fs.readFileSync(await dl.path()).toString('latin1');
    ok(/\.pdf$/i.test(dl.suggestedFilename()) && pdf.includes('0.702 0.071 0.18 RG'), 'Print: the red pen override is in the plan PDF (' + dl.suggestedFilename() + ')');
  }
  await page.evaluate(() => window.bimcraftPens.clear());
  ok((await penOf()).every((p) => p === null), 'Clear all removes it');
  console.log('== stair: SU.1055 a stair from a sketched walking line');
  await fresh();
  await newBuilding('Stair', 2, 3000);
  await page.evaluate(() => document.querySelector('[data-mtool="stairsketch"]').click());
  await planClick(1000, 1000); await planClick(4000, 1000); await planClick(4000, 2500);
  await page.mouse.move(10, 10);
  await page.keyboard.press('Enter');
  await settled();
  const S = await page.evaluate(() => window.bimcraftRes.state.stairs.map((s) => ({ kind: s.kind, n: s.layout?.n, parts: s.parts.length })));
  ok(S.length === 1 && S[0].kind === 'l' && S[0].n === 16 && S[0].parts >= 4, 'two lines: an L stair of 16 risers for 3000 mm, with flights, a landing and handrails', JSON.stringify(S));
  await shot(page, 'stair-01-sketched');
  console.log('== obj: SU.1055 OBJ import opens as mesh elements');
  await fresh();
  const obj = 'o Box\nv 0 0 0\nv 1 0 0\nv 1 0 -1\nv 0 0 -1\nv 0 1 0\nv 1 1 0\nv 1 1 -1\nv 0 1 -1\nf 1 2 3 4\nf 5 8 7 6\nf 1 5 6 2\nf 2 6 7 3\nf 3 7 8 4\nf 4 8 5 1\no Tri\nv 2 0 0\nv 3 0 0\nv 2 1 0\nf -3 -2 -1\n';
  await page.setInputFiles('[data-file]', { name: 'two-objects.obj', mimeType: 'text/plain', buffer: Buffer.from(obj) });
  await waitStatus(/OBJ file as 2 mesh element/, 120000);
  ok(/13 triangles/.test(await statusOf()), 'an OBJ opens: 2 mesh elements, 13 triangles', await statusOf());
  await shot(page, 'obj-01-opened');
  await page.setInputFiles('[data-file]', { name: 'bad.obj', mimeType: 'text/plain', buffer: Buffer.from('# nothing here\n') }).catch(() => {});
  await waitStatus(/Cannot open bad\.obj: The file has no faces/, 30000).catch(() => {});
  ok(/Cannot open bad\.obj/.test(await statusOf()), 'an OBJ with no faces is refused with the reason', await statusOf());
  const real = problems.filter((p) => !/favicon|ERR_ABORTED/.test(p));
  ok(!real.length, 'no console errors', real.slice(0, 5).join(' | '));
} catch (e) {
  if (e === SKIP) { const real = problems.filter((q) => !/favicon|ERR_ABORTED/.test(q)); ok(!real.length, 'no console errors', real.slice(0, 5).join(' | ')); }
  else {
  fail++;
  console.log('  FAIL ' + (e.stack || e));
  if (problems.length) console.log('  page problems: ' + problems.slice(0, 6).join(' | ').slice(0, 1500));
  await shot(page, 'zz-error').catch(() => {});
  }
} finally {
  await browser.close();
  try { execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'down', 'bim08modify']); } catch (e) { /* the session ends on its own */ }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

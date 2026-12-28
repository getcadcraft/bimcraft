#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-dims-points.mjs — MW.1698: add a point to a plan dimension and take one out, in the lab, headless, real clicks.
 *   node tools/bimcraft-test/browser-dims-points.mjs --shots tmp/shots/mw1698
 * Signs in with the BimCraft test admin (tools/bimcraft-test/admin.php session ... down in a finally). Fails on a console error.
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
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '';   // 1..4: a loaded server needs the run in pieces
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const shot = async (page, name) => { if (SHOTS) { await page.evaluate(() => document.querySelector('[data-model-fit]')?.click()); await page.waitForTimeout(300); const el = await page.$('[data-plan-wrap]'); await (el || page).screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const adminPhp = path.join(REPO, 'tools/bimcraft-test/admin.php');
const asAdmin = (cmd) => execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, cmd], { encoding: 'utf8' });

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const problems = [];
let browser = null;
try {
  const minted = JSON.parse(asAdmin('session'));
  const [cname, cvalue] = minted.cookie.split('=');
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ctx = null, page = null;
  async function fresh() {
    if (ctx) await ctx.close();
    ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await ctx.addCookies([{ name: cname, value: cvalue, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); const k = 'bimcraft.settings', v = JSON.parse(localStorage.getItem(k) || '{}') || {}; if (!v.dwgStart) { v.dwgStart = '2d'; localStorage.setItem(k, JSON.stringify(v)); } } catch (e) { /* none */ } });
    page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('response', (r) => { if (r.status() === 429) problems.push('429 ' + r.url()); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack).split('\n').slice(0, 16).join(' <- ').replace(/https:\/\/getcadcraft.com\/assets\/apps\/bimcraft\/dev\//g, '')));
    await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 90000 });
    await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
    await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
  }
  const waitStatus = (re, timeout = 150000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
  const status = () => page.textContent('[data-status]');
  const hint = () => page.textContent('[data-model-hint]');
  const blur = () => page.evaluate(() => document.activeElement?.blur());
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 150000 });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y, opts) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py, opts); };
  const pick = (keys) => page.evaluate((k) => window.bimcraftVis.pick(k), keys);
  const data = () => page.evaluate(() => { const d = window.bimcraftPlan.state.data, kb = window.bimcraftRes.api.kb(); return { walls: d.walls.map((w) => ({ guid: w.guid, key: kb + w.id, a: w.a, b: w.b, ext: w.extSide, type: w.typeKey })), openings: d.openings.map((o) => ({ guid: o.guid, wall: o.wallGuid, face: o.face, hand: o.hand, kind: o.kind })) }; });
  const allKeys = () => page.evaluate(() => { const kb = window.bimcraftRes.api.kb(), d = window.bimcraftPlan.state.data; return [...d.walls.map((w) => kb + w.id), ...(d.columns || []).map((c) => kb + c.id)]; });
  const near = (a, b, e = 2) => Math.abs(a - b) <= e;
  const frame = () => page.waitForTimeout(250);

  await fresh();
  await page.click('text=No thanks', { timeout: 3000 }).catch(() => {});
  console.log('== a wall of 6 m, two cross walls, one further on');
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'DimPt'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building DimPt/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  const tool = (name) => page.evaluate((n) => document.querySelector(`[data-mtool="${n}"]`)?.click(), name);
  const wall = async (a, b) => { await tool('wall'); await planClick(...a); await planClick(...b); await page.keyboard.press('Escape'); await settled(); await tool('select'); };
  const fit = async () => { await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.cx = 3500; pv.cy = 600; pv.scale = (pv.canvas.getBoundingClientRect().width * 0.85) / 11000; pv.userMoved = true; pv.render(); }); await page.waitForTimeout(300); };
  await fit();
  if (PART !== '4') {
  await wall([0, 0], [6000, 0]); await wall([2000, 0], [2000, 2000]); await wall([4000, 0], [4000, 2000]); await wall([7000, 500], [7000, 2000]);
  await fit();
  const nw = (await data()).walls.length;
  ok(nw === 4, 'four walls drawn: ' + nw, await page.evaluate(() => [window.bimcraftPlan.state.tool, document.querySelector('[data-status]')?.textContent, JSON.stringify(window.bimcraftPlan.state.data.walls.map((w) => [w.a, w.b]))].join(' / ')));
  if (nw !== 4) throw new Error('no walls: the rest would be meaningless');
  }
  const items = () => page.evaluate(() => window.bimcraftAnnos.items().filter((a) => a.kind === 'dim' || a.kind === 'chain'));
  const one = async () => (await items())[0];
  const dims = () => page.evaluate(() => (window.bimcraftPlan.view.scene.dims || []).filter((d) => d.anno && !d.overall).map((d) => { const u = [d.b[0] - d.a[0], d.b[1] - d.a[1]], l = Math.hypot(...u), n = [-u[1] / l, u[0] / l]; return { v: Math.round(l), a: [d.a[0] + n[0] * d.off, d.a[1] + n[1] * d.off], b: [d.b[0] + n[0] * d.off, d.b[1] + n[1] * d.off], key: d.key }; }));
  const vals = async () => (await dims()).map((d) => d.v).join('+');
  const ends = async () => { const d = await dims(); if (!d.length) return null; const all = d.flatMap((x) => [x.a, x.b]).sort((p, q) => p[0] - q[0] || p[1] - q[1]); return [all[0], all[all.length - 1]]; };
  const same = (A, B) => A && B && A.every((p, i) => Math.hypot(p[0] - B[i][0], p[1] - B[i][1]) < 0.1);
  let line0 = null, key = -1;
  if (PART !== '4') {
  await tool('dimPts');
  await page.evaluate(() => { const s = document.querySelector('[data-mopts="dimPts"] select:nth-of-type(1)'); const all = [...document.querySelectorAll('[data-mopts="dimPts"] select')]; const ref = all[1]; ref.value = 'center'; ref.dispatchEvent(new Event('change')); void s; });
  await planClick(0, 0); await planClick(6000, 0); await planClick(3000, -900); await settled();
  await tool('select');
  ok(await vals() === '6000', 'a plain dimension of 6000: ' + await vals());
  line0 = await ends(); key = (await dims())[0].key;
  }
  const select = async () => { await tool('select'); await pick([key]); await frame(); };
  const run = (id) => page.evaluate((i) => window.ccInput.run(i), id);
  const tl = () => page.evaluate(() => window.bimcraftPlan.state.tool);

  const ly = line0?.[0][1];
  if (!PART || PART === '1') {
  console.log('== right-click, command search');
  await select();
  const [rx, ry] = await at(1000, line0[0][1]);
  await page.mouse.click(rx, ry, { button: 'right' }); await frame();
  const menu = await page.evaluate(() => [...document.querySelectorAll('[data-bc-rclick] [role="menuitem"]')].map((b) => b.dataset.cmd + '=' + b.textContent.trim()));
  ok(menu.some((m) => m.startsWith('annot.addpoint=Add point')) && menu.some((m) => m.startsWith('annot.removepoint=Remove point')), 'the right-click menu has Add point and Remove point: ' + menu.slice(0, 3).join(' | '));
  await shot(page, '01-menu');
  await page.keyboard.press('Escape'); await frame();
  await select(); await blur(); await page.keyboard.press('Control+k');
  await page.waitForTimeout(500);
  await page.keyboard.type('add point'); await page.waitForTimeout(500);
  const found = await page.evaluate(() => [...document.querySelectorAll('[role="option"], [data-palette] li, .cc-palette li')].map((x) => x.textContent.trim()).filter((x) => /point to dimension/i.test(x)));
  ok(found.length > 0, 'the command search lists "Add point to dimension"', JSON.stringify(found));
  await page.keyboard.press('Escape'); await frame();

  console.log('== (a) add a point on a cross wall, (b) the second one, (g) the same twice');
  await select(); await run('annot.addpoint'); await frame();
  ok(await tl() === 'dimAddPt' && /add it to the dimension/.test(await hint()), 'Add point is on: "' + await hint() + '"');
  const [hx, hy] = await at(2000, 1000); await page.mouse.move(hx, hy, { steps: 3 }); await frame();
  await shot(page, '02-preview');
  await planClick(2000, 1000); await settled();
  ok((await one()).kind === 'chain' && (await one()).n === 3 && await vals() === '2000+4000', '(a) a chain of 3: ' + await vals());
  ok(same(await ends(), line0), '(a) the line is where it was', JSON.stringify([line0, await ends()]));
  ok(await tl() === 'dimAddPt', 'the command stays on');
  await planClick(4000, 1000); await settled();
  ok((await one()).n === 4 && await vals() === '2000+2000+2000' && same(await ends(), line0), '(b) three figures summing to 6000: ' + await vals());
  await planClick(4000, 1000); await frame();
  ok((await one()).n === 4 && /already has a point/.test(await status()), '(g) the same point twice is refused: "' + await status() + '"');
  await page.keyboard.press('Enter'); await frame();
  ok(await tl() === 'select', 'Enter ends the command');
  console.log('== (h) undo, redo');
  await blur(); await page.keyboard.press('Control+z'); await settled();
  ok(await vals() === '2000+4000', '(h) one Undo takes out one point: ' + await vals());
  await page.keyboard.press('Control+y'); await settled();
  ok(await vals() === '2000+2000+2000', '(h) Redo puts it back: ' + await vals());

  console.log('== (c) remove');
  await select(); await run('annot.removepoint'); await frame();
  ok(await tl() === 'dimRemPt', 'Remove point is on');
  const wit = async (x, ly) => { const y = ly / 2; const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 3 }); await frame(); return [x, y]; };
  await wit(2000, ly); await shot(page, '03-remove-hover');
  await planClick(2000, ly / 2); await settled();
  ok(await vals() === '4000+2000' && same(await ends(), line0), '(c) the point at 2000 is out: ' + await vals());
  await planClick(4000, ly / 2); await settled();
  ok((await one()).kind === 'dim' && await vals() === '6000' && same(await ends(), line0), '(c) again: a plain dim of 6000');
  ok(await tl() === 'select', 'two points left: the command is done');
  await select(); await run('annot.removepoint'); await frame();
  ok(await tl() === 'select' && /A dimension needs two points\. Delete it instead\./.test(await status()), '(c) again: refused: "' + await status() + '"');

  console.log('== (d) beyond the end, then the first point out');
  await select(); await run('annot.addpoint'); await planClick(7000, 1200); await settled();
  await page.keyboard.press('Escape'); await frame();
  ok(await tl() === 'select', 'Escape ends the command');
  let e = await ends();
  ok(await vals() === '6000+1000' && Math.abs(e[0][1] - ly) < 0.1 && Math.abs(e[1][1] - ly) < 0.1 && Math.abs(e[1][0] - 7000) < 0.1, '(d) 7000 overall, no sideways shift: ' + await vals() + ' ' + JSON.stringify(e));
  await select(); await run('annot.removepoint'); await frame(); await planClick(0, ly / 2); await settled();
  e = await ends();
  ok(await vals() === '1000' && Math.abs(e[0][1] - ly) < 0.1 && Math.abs(e[0][0] - 6000) < 0.1, '(d) the first point out, the rest keeps its place: ' + await vals() + ' ' + JSON.stringify(e));
  await blur(); await page.keyboard.press('Control+z'); await settled(); await page.keyboard.press('Control+z'); await settled();
  ok(await vals() === '6000', 'undone back to 6000: ' + await vals());

  }
  if (!PART || PART === '2') {
  console.log('== (i) point grips');
  await select(); await run('annot.addpoint'); await planClick(2000, 1000); await settled(); await page.keyboard.press('Escape');
  const dragGrip = async (from, to) => { await select(); const g = await page.evaluate(() => window.bimcraftAnnos.grips()); const q = g.slice(1).sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]))[0]; const [ax, ay] = await at(...q), [bx, by] = await at(...to); await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 8 }); await page.mouse.up(); await settled(); return g.length; };
  const ng = await dragGrip([2000, 1000], [4000, 1000]);
  ok(ng === 4, 'a grip on the line and one at each of the 3 points: ' + ng);
  ok(await vals() === '4000+2000' && same(await ends(), line0), '(i) dragged to the other cross wall: the figure changes, the line stays: ' + await vals());
  await dragGrip([4000, 1000], [3000, 3500]);
  ok(await vals() === '4000+2000', '(i) dropped on empty space: put back: ' + await vals());
  await select(); const gr = await page.evaluate(() => window.bimcraftAnnos.grips());
  const nb = gr.slice(1).find((q) => Math.abs(q[0] - 6000) < 100);
  await dragGrip([4000, 1000], nb);
  ok((await one()).kind === 'dim' && await vals() === '6000', '(i) dragged onto its neighbor: removed: ' + await vals());
  await blur(); await page.keyboard.press('Control+z'); await settled(); await page.keyboard.press('Control+z'); await settled();
  ok(await vals() === '2000+4000', 'two undos: back to the added point on the first cross wall: ' + await vals());

  }
  if (PART === '3') { await select(); await run('annot.addpoint'); await planClick(2000, 1000); await settled(); await page.keyboard.press('Escape'); await frame(); }
  if (!PART || PART === '3') {
  console.log('== (f) move the cross wall');
  const cross = await page.evaluate(() => { const d = window.bimcraftPlan.state.data, kb = window.bimcraftRes.api.kb(); const w = d.walls.find((x) => Math.abs(x.a[0] - 2000) < 1 && Math.abs(x.b[0] - 2000) < 1); return kb + w.id; });
  await pick([cross]); await frame();
  await page.fill('[data-mp-move]', '500'); await page.keyboard.press('Enter'); await settled();
  const vf = await vals();
  ok(vf === '2500+3500' || vf === '1500+4500', '(f) the wall moved 500: the figure follows: ' + vf);

  console.log('== (j) sheet, PDF, DXF');
  await select(); await run('annot.addpoint'); await planClick(4000, 1000); await settled(); await page.keyboard.press('Escape'); await frame();
  const nseg = (await dims()).length;
  const out = await page.evaluate(async () => {
    const base = '/assets/apps/bimcraft/dev/', CAD = await import(base + 'plan-cad.js'), PDF = await import(base + 'model-pdf.js'), RS = await import(base + 'res-sheets.js');
    const scene = window.bimcraftPlan.view.scene;
    const file = CAD.cadFile(CAD.planCad(scene, { units: 'mm', ratio: 50 }), 'dxf');
    const dxf = new TextDecoder().decode(file.bytes);
    const pdf = new TextDecoder('latin1').decode(PDF.planPdf(scene, { title: 'D', paper: 'a3', units: 'mm', scale: 50 }).bytes);
    const svg = RS.sheetSvg(RS.planSheet('A-101', 'Plan', scene, { paper: 'a3', units: 'mm', project: 'D', date: '2026-12-25' }), { paper: 'a3' });
    const lines = dxf.split(/\r?\n/).map((x) => x.trim());
    const entities = lines.filter((x, i) => x === 'DIMENSION' && lines[i - 1] === '0').length;
    const figs = scene.dims.filter((d) => d.anno).map((d) => d.text);
    return { entities, figs, pdf: figs.every((f) => pdf.includes('(' + f + ')') || pdf.includes(f)), svg: figs.every((f) => svg.includes('>' + f + '<')) };
  });
  ok(nseg === 3 && out.entities === 3, '(j) the DXF has three dimension entities', JSON.stringify(out));
  ok(out.pdf && out.svg, '(j) the PDF and the sheet have the figures ' + out.figs.join(', '), JSON.stringify(out));
  await shot(page, '04-chain');

  }
  if (!PART || PART === '4') {
  console.log('== (e) an aligned dimension on a wall at 30 degrees');
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.cx = 3000; pv.cy = 5500; pv.render(); });
  await wall([500, 4000], [5696, 7000]);
  await tool('dimPts');
  await planClick(500, 4000); await planClick(5696, 7000); await planClick(3600, 4900); await settled();
  await tool('select');
  const two = async () => (await dims()).filter((d) => d.key !== key);
  const k2 = (await two())[0].key, L30 = (await two())[0];
  const onL = (p) => { const u = [L30.b[0] - L30.a[0], L30.b[1] - L30.a[1]]; return Math.abs((p[0] - L30.a[0]) * u[1] - (p[1] - L30.a[1]) * u[0]) / Math.hypot(...u) < 0.1; };
  const sel2 = async () => { await tool('select'); await pick([k2]); await frame(); };
  await sel2(); await run('annot.addpoint'); await planClick(2232, 5000); await settled();
  ok((await two()).length === 2 && (await two()).every((d) => onL(d.a) && onL(d.b)), '(e) between the ends: fine, ' + (await two()).map((d) => d.v).join('+'));
  await page.keyboard.press('Escape');

  await sel2(); await run('annot.addpoint'); await planClick(...[500 + 5196 * 1.15, 4000 + 3000 * 1.15]); await settled(); await page.keyboard.press('Escape'); await frame();
  ok((await two()).length === 3 && (await two()).every((d) => onL(d.a) && onL(d.b)), '(e) a point outside the ends: the line keeps its direction, ' + (await two()).map((d) => d.v).join('+'));
  await sel2(); await run('annot.removepoint'); await frame();
  const g0 = await page.evaluate(() => window.bimcraftAnnos.grips());
  const first = g0.slice(1).sort((a, b) => a[0] - b[0])[0], mid = [(first[0] + L30.a[0]) / 2, (first[1] + L30.a[1]) / 2];
  await planClick(...mid); await settled();
  ok((await two()).length === 2 && (await two()).every((d) => onL(d.a) && onL(d.b)), '(e) the first point out of the angled chain: the line stays, ' + (await two()).map((d) => d.v).join('+'));
  await page.keyboard.press('Escape'); await frame();

  console.log('== (k) Properties lists all the points of a 10-point chain');
  await blur(); await page.keyboard.press('Control+z'); await settled();
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.cx = 3000; pv.cy = 0; pv.render(); });
  await tool('dimChain');
  for (let i = 0; i < 10; i++) await planClick(i * 600, 0);
  await page.keyboard.press('Enter'); await planClick(2500, -900); await settled();
  await tool('select');
  const k3 = (await dims()).find((d) => d.v === 600).key;
  const sel3 = async () => { await tool('select'); await pick([k3]); await frame(); };
  await sel3();
  const np = await page.evaluate(() => document.querySelectorAll('[data-pa-point]').length);
  const list = await page.evaluate(() => { const l = document.querySelector('[data-pa-points]'); return { scroll: l.scrollHeight > l.clientHeight, first: l.firstChild.textContent.trim() }; });
  ok(np === 10 && list.scroll, '(k) Properties lists all ' + np + ' points and scrolls; first: ' + list.first, JSON.stringify(list));
  await page.locator('[data-pa-points]').screenshot({ path: path.join(SHOTS || '/tmp', '05-points.png') });
  await page.click('[data-pa-ptremove="4"]'); await settled(); await sel3();
  ok(await page.evaluate(() => document.querySelectorAll('[data-pa-point]').length) === 9, '(k) a remove button takes its point out');
  await page.click('[data-pa-ptadd]'); await frame();
  ok(await tl() === 'dimAddPt', 'the Add point button in Properties starts the command');
  await planClick(2400, 0); await settled(); await page.keyboard.press('Escape'); await frame();
  await sel3();
  ok(await page.evaluate(() => document.querySelectorAll('[data-pa-point]').length) === 10, 'and a click adds the point back: 10');

  console.log('== the context menu key');
  await sel3(); await blur();
  await page.evaluate(() => { const c = window.bimcraftPlan.view.canvas; c.dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: 0, pointerType: '' })); });
  await frame();
  ok(await page.evaluate(() => !!document.querySelector('[data-bc-rclick] [data-cmd="annot.addpoint"]')), 'a keyboard context menu on the picked dimension has the commands');
  await page.keyboard.press('Escape');
  }
  const real = problems.filter((m) => !/lumberSchedule|connect-auto|status of 429/.test(m));
  ok(real.length === 0, 'no console errors', real.slice(0, 3).join(' | '));
  await shot(page, '06-final');
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e));
  console.log(problems.slice(0, 8).join('\n'));
  try { const p = browser.contexts()[0].pages()[0]; console.log('status: ' + await p.textContent('[data-status]', { timeout: 5000 }) + ' | dialog open: ' + await p.evaluate(() => !!document.querySelector('dialog[open]'))); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'fail.png'), timeout: 20000 }); } catch (e2) { console.log('(no page)'); }
} finally {
  if (browser) await browser.close().catch(() => {});
  try { asAdmin('down'); } catch (e) { console.log('  (could not disable the test admin: ' + e.message + ')'); }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

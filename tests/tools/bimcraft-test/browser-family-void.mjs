#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-void.mjs — MW.1647 in the lab, headless, real clicks: a window family with a round void and an arched door cut their
 * own outline; the hole follows the instance diameter (3D volume, plan, elevation, section); a recessed light with a box void cuts a
 * floor and a roof plane, the cut moves with it, Undo restores; the saved IFC carries the openings.
 *   node tools/bimcraft-test/browser-family-void.mjs [--shots <dir>]      (as root: a session of its own test admin)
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

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const adminPhp = path.join(REPO, 'tools/cadcraft-test/admin.php');
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'session', 'bimvoid'], { encoding: 'utf8' }));

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
let ctx = null, page = null;
async function fresh() {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });   // cmp-integration: the shell folds all but one Properties section otherwise
  await ctx.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  page = await ctx.newPage();
  // FX.933: every page test shares 127.0.0.1's rate limit: a 429 on the background hardware report or Library connect is not the page's fault (as browser-bundle.mjs)
  page.on('console', (m) => { if (m.type() === 'error' && !(/status of 429/.test(m.text()) && /\/api\/(v1\/hardware|library\/connect-auto)/.test(m.location().url || ''))) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 16).join(' | ')));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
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
const openingsNow = () => model((X) => X.MO.readOpenings(X.w()).filter((o) => o.head).map((o) => ({ guid: o.guid, id: o.id, kind: o.kind, width: o.width, offset: o.offset, sill: o.sill, head: o.head })));
const wallQ = () => model((X) => {
  const w = X.w(), id = w.byGuid(window.bimcraftPlan.state.data.walls[0].guid);
  let area = null;
  for (const d of w.defs(id)) { const l = w.api.GetLine(w.mid, d.def, false); if (l?.Name?.value === 'Qto_WallBaseQuantities') for (const h of l.Quantities) { const q = w.api.GetLine(w.mid, h.value, false); if (q.Name.value === 'NetSideArea') area = q.AreaValue.value; } }
  return { area, vol: X.CM.volumeOf(w, id), t: window.bimcraftPlan.state.data.walls[0].t };
});
const gapAt = (cutZ) => model((X, z) => { const o = X.MO.readOpenings(X.w()).find((q) => q.kind === 'window'); const c = X.OH.atCut(o, z); return c ? c.width : 0; }, cutZ);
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
const toolSize = async (kind, w, h) => { for (const [a, v] of [['ow', w], ['oh', h]]) { const f = page.locator(`[data-model-${a}="${kind}"]:visible`).first(); await f.fill(v + ' mm'); await f.press('Tab'); await page.waitForTimeout(150); } };
const selSolid = () => editor(() => window.bimcraftFamilyEditor.state.sel);
async function saveFamilyNow() {
  await page.click('[data-fe-save]');
  await page.waitForFunction(() => !document.querySelector('[data-fam-editor][open]'), null, { timeout: 60000 }).catch(async () => { await page.click('[data-fe-cancel]'); });
  await settled();
  await page.click('dialog[open][data-fam-dialog] button[value="close"]').catch(() => {});
}
const EV = {
  open: async (key) => { await page.evaluate((k) => window.bimcraftElevEdit.open(k), key); await page.waitForSelector('[data-ev-dialog]'); await page.waitForTimeout(900); },
  close: async () => { await page.evaluate(() => window.bimcraftElevEdit.close()); await page.waitForTimeout(250); },
};
/** The elevation's lines that lie on a circle of radius r round [cx, cz] (in the view's own x, y): how many, and the box they fill. */
const ringLines = () => page.evaluate(() => (window.bimcraftElevEdit.state.view?.lines || []).map((l) => [l[0], l[1], l[2], l[3]]));
const ring = (lines, r, cz) => {
  const slant = lines.filter((l) => Math.abs(l[0] - l[2]) > 0.01 && Math.abs(l[1] - l[3]) > 0.01);
  const xs = slant.flatMap((l) => [l[0], l[2]]), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const on = lines.filter((l) => [[l[0], l[1]], [l[2], l[3]]].every(([x, y]) => Math.abs(Math.hypot(x - cx, y - cz) - r) < 3));
  const P = on.flatMap((l) => [[l[0], l[1]], [l[2], l[3]]]);
  return { n: on.length, w: P.length ? Math.round(Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0]))) : 0, h: P.length ? Math.round(Math.max(...P.map((p) => p[1])) - Math.min(...P.map((p) => p[1]))) : 0 };
};
const view3d = async (name) => { await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(1500); await shot(page, name); await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300); };

try {
  await fresh();
  await newBuilding('Voids', 2);
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.click('[data-mtool="wall"]');
  await planClick(0, 0); await settled(); await planClick(8000, 0); await settled();
  await page.keyboard.press('Escape'); await settled();
  const q0 = await wallQ();

  if (want('a')) {   // a to c share one building; --only d skips them
  console.log('== a: a window family with a round void, made in the editor');
  await newFamily('Round window', 'window', 'win-fixed');
  for (const k of ['Width', 'Height']) await fill(`[data-fe-pval="${k}"]`, '1300');
  const n = await editor(() => window.bimcraftFamilyEditor.state.fam.params.length);
  await page.selectOption('[data-fe-paddkind]', 'length');
  await page.click('[data-fe-padd]');
  await fill(`[data-fe-pkey="${n}"]`, 'Diameter');
  await fill('[data-fe-pval="Diameter"]', '900');
  await page.check('[data-fe-pinst="Diameter"]');
  await page.click('[data-fe-tab="solids"]');
  const old = await editor(() => window.bimcraftFamilyEditor.state.fam.solids.map((s) => s.id));
  const sweep = async (radius, half, isVoid) => {
    await page.click('[data-fe-sadd="sweep"]');
    await page.click('[data-fe-ptrm="2"]');
    for (const [j, v] of [[0, '(Width / 2)'], [1, '-' + half], [2, '(Height / 2)']]) await fill(`[data-fe-ptv="0:${j}"]`, v);
    for (const [j, v] of [[0, '(Width / 2)'], [1, half], [2, '(Height / 2)']]) await fill(`[data-fe-ptv="1:${j}"]`, v);
    await fill('[data-fe-f="radius"]', radius);
    if (isVoid) await page.check('[data-fe-void]');
    return selSolid();
  };
  await sweep('(Diameter / 2 - 20)', '10', false);
  const v = await sweep('(Diameter / 2)', 'WallThickness', true);
  ok(await editor(() => window.bimcraftFamilyEditor.state.fam.solids.at(-1).void === true), 'the Void tick marks the solid');
  ok(/void/.test(await page.textContent(`[data-fe-solid="${v}"]`)), 'the list says it is a void');
  for (const id of old) { await page.click(`[data-fe-solid="${id}"]`); await page.click('[data-fe-srm]'); await page.waitForTimeout(120); }
  await drawn(); await page.waitForTimeout(1500); await shot(page, 'a-1-editor');
  await saveFamilyNow();
  const key = (await fams()).find((f) => f.name === 'Round window').key;
  await page.click('[data-mtool="window"]');
  await page.selectOption('[data-model-otype="window"]', key);
  await toolSize('window', 1300, 1300);
  await planClick(2000, 0); await settled(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  let o = (await openingsNow())[0];
  ok(o?.head?.kind === 'outline' && Math.abs(o.width - 1300) < 1, 'placed: the opening carries the outline', JSON.stringify(o));
  let q = await wallQ();

  near((q0.area - q.area) / (Math.PI * 0.45 ** 2), 1, 0.01, 'wall net side area less by the 900 circle (ratio)');
  near((q0.vol - q.vol) / (Math.PI * 0.45 ** 2 * q.t / 1000), 1, 0.02, '3D wall volume less by the round hole (ratio)');
  const mid = o.sill + 650;
  near(await gapAt(mid), 900, 1, 'plan gap at the middle of the hole');
  const planGap = () => page.evaluate(() => { const row = window.bimcraftPlan.view.scene.walls[0]; if (row.pieces.length !== 2) return 0; const xs = row.pieces.map((p) => p.map((r) => r[0])); xs.sort((a, b) => Math.min(...a) - Math.min(...b)); return Math.round(Math.min(...xs[1]) - Math.max(...xs[0])); });
  const cutZ = await page.evaluate(() => window.bimcraftPlan.view.scene.cutZ ?? 1200);
  near(await planGap(), await gapAt(cutZ), 2, 'the drawn plan gap is the hole width at the cut height (' + cutZ + ')');
  await EV.open('elevation:south');
  let e1 = ring(await ringLines(), 450, o.sill + 650);
  ok(e1.n >= 24 && Math.abs(e1.w - 900) <= 5 && Math.abs(e1.h - 900) <= 5, 'elevation: the wall shows a round outline 900 x 900', JSON.stringify(e1));
  await shot(page, 'a-2-elevation'); await EV.close();
  await view3d('a-3-3d');
  // a section across the window
  await page.click('[data-mtool="section"]'); await settled();
  const cx = o.offset + 650;
  await planClick(cx, -1500); await planClick(cx, 1500); await settled(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  const secKey = await page.evaluate(() => document.querySelector('[data-pb-plot^="section:"]')?.dataset.pbPlot || null);
  ok(!!secKey, 'a section drawn across the window');
  const secHole = async () => {
    await EV.open(secKey);
    const ys = await page.evaluate(() => (window.bimcraftElevEdit.state.view?.cuts || []).filter((c) => !/window/i.test(c.cls)).flatMap((c) => c.loops.map((l) => [Math.round(Math.min(...l.map((p) => p[1]))), Math.round(Math.max(...l.map((p) => p[1])))])));
    await shot(page, 'a-4-section'); await EV.close();
    return ys;
  };
  let ys = await secHole();
  ok(ys.some(([a, b]) => b === Math.round(o.sill + 200)) && ys.some(([a]) => a === Math.round(o.sill + 1100)), 'section: the wall is open from ' + (o.sill + 200) + ' to ' + (o.sill + 1100), JSON.stringify(ys));

  console.log('== b: Diameter 1200 on the instance');
  await page.click('[data-mtool="select"]');
  await pickKeys([o.id]);
  await page.waitForTimeout(500);
  const inst = page.locator('input[data-mp-inst="Diameter"]:visible, [data-mp-inst="Diameter"] input:visible, [data-fam-inst="Diameter"]:visible').first();
  if (await inst.count()) { await inst.fill('1200'); await inst.press('Enter'); } else ok(false, 'Properties shows the Diameter field', await page.evaluate(() => [...document.querySelectorAll('input')].filter((x) => x.offsetParent).map((x) => [...x.attributes].map((a) => a.name).filter((a) => a.startsWith('data-')).join()).join(' ')));
  await settled(); await page.waitForTimeout(500);
  near(await gapAt(mid), 1200, 1, 'the hole follows: gap at the middle');
  const q2 = await wallQ();
  near((q0.area - q2.area) / (Math.PI * 0.6 ** 2), 1, 0.01, 'wall net side area (ratio)');
  await EV.open('elevation:south'); e1 = ring(await ringLines(), 600, o.sill + 650); await shot(page, 'b-1-elevation'); await EV.close();
  ok(e1.n >= 24 && Math.abs(e1.w - 1200) <= 5, 'elevation: the outline is 1200 across', JSON.stringify(e1));
  ys = await secHole();
  ok(ys.some(([a, b]) => b === Math.round(o.sill + 50)), 'section follows: wall up to ' + (o.sill + 50), JSON.stringify(ys));

  console.log('== c: an arched door the same way');
  await newFamily('Arched door', 'door', 'door-single');
  await fill('[data-fe-pval="Width"]', '1000'); await fill('[data-fe-pval="Height"]', '2100');
  await page.click('[data-fe-tab="solids"]');
  await page.click('[data-fe-sadd="extrude"]');
  await page.selectOption('[data-fe-splane]', 'xz');
  await fill('[data-fe-f="at"]', '-WallThickness');
  await fill('[data-fe-f="depth"]', '2 * WallThickness');
  for (const [i, a, b] of [[0, '0', '0'], [1, 'Width', '0'], [2, 'Width', '(Height - Width * 0.2071)'], [3, '0', '(Height - Width * 0.2071)']]) { await fill(`[data-fe-ptv="${i}:0"]`, a); await fill(`[data-fe-ptv="${i}:1"]`, b); }
  await page.selectOption('[data-fe-ptarc="2"]', { index: 1 });
  await page.check('[data-fe-void]');
  await drawn(); await page.waitForTimeout(1500); await shot(page, 'c-1-editor');
  await saveFamilyNow();
  const dkey = (await fams()).find((f) => f.name === 'Arched door').key;
  const q3 = await wallQ();
  await page.click('[data-mtool="door"]');
  await page.selectOption('[data-model-otype="door"]', dkey);
  await toolSize('door', 1000, 2100);
  await planClick(6000, 0); await settled(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  const door = (await openingsNow()).find((x) => x.kind === 'door');
  ok(!!door, 'the arched door is placed with its outline');
  near(((q3.area - (await wallQ()).area)) / 2.0356, 1, 0.01, 'wall area less by the arched outline (ratio)');
  await EV.open('elevation:south');
  const top = (await ringLines()).filter((l) => Math.abs(l[0] - l[2]) > 0.01 && Math.abs(l[1] - l[3]) > 0.01 && Math.min(l[1], l[3]) > 1880);
  await shot(page, 'c-2-elevation'); await EV.close();
  const hi = Math.max(0, ...top.flatMap((l) => [l[1], l[3]]));
  ok(top.length >= 10 && Math.abs(hi - 2100) <= 2, 'elevation: the door hole has an arched top reaching 2100', top.length + ' ' + hi);
  await view3d('c-3-3d');

  }
  console.log('== d: a recessed light with a box void on a floor and on a roof');
  await newFamily('Recessed light', 'generic', null);
  await page.click('[data-fe-tab="solids"]');
  await page.click('[data-fe-sadd="box"]');
  for (const [f, val] of [['x0', '-150'], ['x1', '150'], ['y0', '-150'], ['y1', '150'], ['z0', '-80'], ['z1', '80']]) await fill(`[data-fe-f="${f}"]`, val);
  await page.check('[data-fe-void]');
  await drawn(); await shot(page, 'd-1-editor');
  await saveFamilyNow();
  const lkey = (await fams()).find((f) => f.name === 'Recessed light').key;
  // a floor on level 2 and a roof plane, then the light placed on each (the app's own operations)
  await page.evaluate(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((r) => r.name).find((x) => new RegExp('/' + f + '\\.js(\\?|$)').test(x));
    const [MF, RP] = await Promise.all(['model-floors', 'res-roofplane'].map((f) => import(url(f))));
    const L = window.bimcraftPlan.state.data.levels;
    window.bimcraftRes.api.commit(MF.placeDrawnFloor({ storey: L[1].guid, points: [[0, 1000], [6000, 1000], [6000, 6000], [0, 6000]], kind: 'concrete', thickness: 200 }), { label: 'floor', verb: 'Placed' });
    window.bimcraftRes.api.commit(RP.placeRoofPlane({ level: L[1].guid, points: [[10000, 0], [16000, 0], [16000, 4000], [10000, 4000]], pitch: 20, base: 3000 }), { label: 'roof', verb: 'Placed' });
  });
  await settled(); await page.waitForTimeout(600);
  const hosts = () => model((X) => X.CM.candidatesOf(X.w()).filter((c) => c.kind !== 'wall').map((c) => ({ kind: c.kind, guid: c.guid, vol: X.CM.volumeOf(X.w(), c.id) })));
  const h0 = await hosts();
  const place = async (guid, x, y, height) => {
    await page.evaluate(async ([key, g, x, y, height]) => {
      const url = (f) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => new RegExp('/' + f + '\\.js(\\?|$)').test(n));
      const FO = await import(url('family-ops'));
      window.bimcraftRes.api.commit(FO.placeFamily({ storey: window.bimcraftPlan.state.data.levels[1].guid, family: key, x, y, hosting: { mode: 'face', hostGuid: g, height } }), { label: 'light', verb: 'Placed' });
    }, [lkey, guid, x, y, height]);
    await settled(); await page.waitForTimeout(500);
  };
  const cuts = () => model((X) => X.CM.readCutters(X.w()).filter((c) => c.derived).map((c) => ({ n: c.openings.length, x: Math.min(...c.mesh.flat().map((p) => p[0])) })));
  const floor = h0.find((h) => h.kind !== 'roof'), roof = h0.find((h) => h.kind === 'roof');
  ok(!!floor && !!roof, 'a floor and a roof to put it on', JSON.stringify(h0));
  await place(floor.guid, 2000, 3000, -200);
  const vf = async () => (await hosts()).find((h) => h.guid === floor.guid).vol;
  near((floor.vol - (await vf())) / 0.0072, 1, 0.02, 'floor volume drops by the void inside it (ratio)');
  let c = await cuts();
  ok(c.length === 1 && c[0].n === 1, 'one cut, on the floor', JSON.stringify(c));
  const light = await page.evaluate((k) => window.bimcraftFamilies.state.elements.find((e) => e.family === k), lkey);
  await page.click('[data-mtool="select"]');
  await pickKeys([light.id]);
  await page.waitForSelector('[data-mp-famx]');
  await page.fill('[data-mp-famx]', '4000'); await page.press('[data-mp-famx]', 'Enter'); await settled(); await page.waitForTimeout(500);
  c = await cuts();
  near(c[0]?.x ?? 0, 3850, 2, 'typed X = 4000: the cut moves with the light');
  near((floor.vol - (await vf())) / 0.0072, 1, 0.02, 'still one hole (ratio)');
  await undo(); await page.waitForTimeout(500);
  near((await cuts())[0]?.x ?? 0, 1850, 2, 'Undo once: the cut is back');
  await view3d('d-2-floor');
  const rvol = async () => (await hosts()).find((h) => h.guid === roof.guid).vol;
  const r0 = await rvol();
  await place(roof.guid, 12000, 2000, 9000);
  const took = r0 - (await rvol());
  ok(took > 0.002, 'roof: the light cuts it (' + Math.round(took * 1e5) / 1e5 + ' m3)');
  await view3d('d-3-roof');

  console.log('== e: the IFC file');
  const text = await page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
  const count = (re) => (text.match(re) || []).length;
  const min = want('a') ? 4 : 2;
  ok(count(/IFCOPENINGELEMENT\(/g) >= min && count(/IFCRELVOIDSELEMENT\(/g) >= min && count(/IFCRELFILLSELEMENT\(/g) >= min && (!want('a') || /IFCINDEXEDPOLYCURVE/.test(text)), 'IFC: openings, voids and fills' + (want('a') ? ', with an arc profile' : ''), [count(/IFCOPENINGELEMENT\(/g), count(/IFCRELVOIDSELEMENT\(/g), count(/IFCRELFILLSELEMENT\(/g)].join(' '));
  fs.writeFileSync('/tmp/mw1647-voids.ifc', text);
  // opened again from the file: the same outlines and the same cuts
  const facts = () => model((X) => { const w = X.w(); return { open: X.MO.readOpenings(w).filter((o) => o.head).map((o) => o.kind + ' ' + Math.round(X.OH.headArea(o.head, o.width, o.height))).sort(), hosts: X.CM.candidatesOf(w).map((c) => c.kind + ' ' + Math.round((X.CM.volumeOf(w, c.id) || 0) * 1000)).sort() }; });
  const before = await facts();
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.setInputFiles('[data-file]', '/tmp/mw1647-voids.ifc');
  await page.waitForTimeout(3000);
  if (!(await page.$('[data-plan-wrap]:not([hidden])'))) await page.evaluate(() => (document.querySelector('[data-model-toggle]') || document.querySelector('[data-act="draw"]'))?.click());
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 60000 }); await settled();
  const after = await facts();
  ok(JSON.stringify(after) === JSON.stringify(before), 'the file opened again: the same outlines and host volumes', JSON.stringify([before, after]));
  await view3d('e-1-reopened');
} catch (e) {
  ok(false, 'stopped: ' + e.message.split('\n')[0]);
  if (page) await shot(page, 'zz-stopped').catch(() => {});
} finally {
  if (problems.length) ok(false, 'no page errors', problems.slice(0, 6).join(' | '));
  await browser.close();
  try { execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'down', 'bimvoid']); } catch (e) { /* the session ends anyway */ }
}
console.log(`${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

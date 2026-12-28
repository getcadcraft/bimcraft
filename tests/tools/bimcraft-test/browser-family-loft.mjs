#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-loft.mjs — MW.1735 in the lab, headless, real clicks: a loft made in the family editor (a square and a 12-sided
 * outline on a guide), a third section, a bent guide, straight runs, a parameter on the top size with two sizes, a loft void in a
 * window that cuts the wall, the file saved, opened again, the loft placed, saved and opened again.
 *   node tools/bimcraft-test/browser-family-loft.mjs [--shots <dir>]      (as root: a session of its own test admin)
 */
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
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'session', 'bimloft'], { encoding: 'utf8' }));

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
const editor = (expr) => page.evaluate(expr);
const fill = async (sel, v) => { await page.fill(sel, v); await page.press(sel, 'Tab'); await page.waitForTimeout(120); };
const drawn = () => page.waitForFunction(() => { const E = window.bimcraftFamilyEditor?.state; return E && E.pv && !E.err; }, null, { timeout: 45000 }).catch(async (e) => { console.log('  state', JSON.stringify(await page.evaluate(() => { const E = window.bimcraftFamilyEditor.state; return { err: E.err, pv: !!E.pv, s: E.fam.solids.map((x) => ({ path: x.path, at: x.sections?.map((c) => c.at) })) }; }))); await shot(page, 'zz-drawn'); throw e; });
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
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ' = ' + Math.round(a * 10000) / 10000, 'want ' + b);
const volume = async () => { await page.waitForTimeout(300); const el = await page.$('[data-fe-loftvol]'); return el ? Number(await el.getAttribute('data-fe-loftvol')) : NaN; };
const loftMeshNow = () => page.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/family-model\.js(\?|$)/.test(n));
  const FM = await import(url), E = window.bimcraftFamilyEditor.state, ev = FM.evaluateFamily(E.fam, E.values, { wallThickness: E.wall });
  if (!ev.ok) return { error: ev.error.key };
  const s = ev.solids.get(E.sel) || ev.voids.get(E.sel), P = s.mesh.points, end = s.ends[1].map((i) => P[i]);
  return { n: P.length, maxY: Math.max(...P.map((p) => Math.abs(p[1]))), maxX: Math.max(...P.map((p) => p[0])), endY: [Math.min(...end.map((p) => p[1])), Math.max(...end.map((p) => p[1]))] };
});
const state = () => page.evaluate(() => { const s = window.bimcraftFamilyEditor.state.fam.solids.find((x) => x.op === 'loft'); return { at: s.sections.map((c) => c.at), n: s.sections.map((c) => c.profile.length), path: s.path, smooth: s.smooth !== false, version: window.bimcraftFamilyEditor.state.fam.version }; });
const err = () => page.evaluate(() => window.bimcraftFamilyEditor.state.err);
const gon = (i, k, r) => Math.round(r * Math.cos(2 * Math.PI * i / k - 3 * Math.PI / 4) * 1000) / 1000;
const gonS = (i, k, r) => Math.round(r * Math.sin(2 * Math.PI * i / k - 3 * Math.PI / 4) * 1000) / 1000;
const centre = async (sel) => { await page.locator(sel).evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); };
const addLoft = async (alone = true) => {
  await page.click('[data-fe-tab="solids"]');
  const old = await editor(() => window.bimcraftFamilyEditor.state.fam.solids.map((s) => s.id));
  await page.click('[data-fe-sadd="loft"]');
  const id = await selSolid();
  for (const o of alone ? old : []) { await page.click(`[data-fe-solid="${o}"]`); await page.click('[data-fe-srm]'); await page.waitForTimeout(120); }
  await page.click(`[data-fe-solid="${id}"]`);
  return id;
};
const openFile = async (file) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.setInputFiles('[data-file]', file);
  await page.waitForTimeout(3000);
  if (!(await page.$('[data-plan-wrap]:not([hidden])'))) await page.evaluate(() => (document.querySelector('[data-model-toggle]') || document.querySelector('[data-act="draw"]'))?.click());
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 60000 }); await settled();
};
const saveText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
const wallVol = () => page.evaluate(async () => {
  const url = (f) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => new RegExp('/' + f + '\\.js(\\?|$)').test(n));
  const [MW, CM] = await Promise.all(['model-write', 'cutters-model'].map((f) => import(url(f))));
  const e = window.bimcraftRes.api.ed(), w = new MW.ModelWriter(e.W, e.api, e.mid);
  return CM.volumeOf(w, w.byGuid(window.bimcraftPlan.state.data.walls[0].guid));
});
const view3d = async (name) => { await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(2000); await shot(page, name); await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300); };

try {
  await fresh();
  await newBuilding('Lofts', 1);
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.click('[data-mtool="wall"]');
  await planClick(0, 4000); await settled(); await planClick(8000, 4000); await settled();
  await page.keyboard.press('Escape'); await settled();

  console.log('== a: a new family, a loft: square 400 to 12-sided 200 on a guide 1000 high');
  await newFamily('Tapered leg', 'generic', null);
  await addLoft();
  await drawn(); await page.waitForTimeout(600);
  let s = await state();
  ok(s.at.join() === '0,1' && s.n.join() === '4,4' && s.path.length === 2, 'a new loft: two rectangles on a straight upright guide', JSON.stringify(s));
  await page.click('[data-fe-loftdraw="1"]');
  await centre('[data-fe-sketch]');
  for (let k = 0; k < 8; k++) {   // eight points more, each by a click on a segment middle of the sketch
    const box = await page.locator('[data-fe-sketch]').boundingBox();
    await centre('[data-fe-sketch]');
    const box2 = await page.locator('[data-fe-sketch]').boundingBox(); Object.assign(box, box2);
    const m = await editor(() => { const K = window.bimcraftFamilyEditor.sketch(), P = K.pts; let best = null, bl = -1; for (const q of K.mids) { const d = Math.hypot(P[q.i].x - P[(q.i + 1) % P.length].x, P[q.i].y - P[(q.i + 1) % P.length].y); if (d > bl) { bl = d; best = { x: q.x, y: q.y }; } } return best; });
    await page.mouse.click(box.x + m.x, box.y + m.y); await page.waitForTimeout(200);
  }
  ok((await state()).n[1] === 12, 'eight points added on the sketch: 12', JSON.stringify(await state()));
  for (let i = 0; i < 12; i++) { await fill(`[data-fe-ptv="${i}:0"]`, String(gon(i, 12, 100))); await fill(`[data-fe-ptv="${i}:1"]`, String(gonS(i, 12, 100))); }
  await drawn(); await page.waitForTimeout(900);
  let v = await volume();
  ok(v > 0.03 && v < 0.16, 'volume shown and plausible: ' + v + ' m3');
  near(v, 0.0869, 0.002, 'volume of the taper');
  await centre('[data-fe-view]'); await shot(page, 'a-1-taper');
  await centre('[data-fe-sketchbox]'); await shot(page, 'a-2-sketch');

  console.log('== b: a third section, a bent guide, straight runs');
  await page.click('[data-fe-loftadd]');
  s = await state();
  ok(s.at.join() === '0,0.5,1' && (await page.inputValue('[data-fe-loftat="1"]')) === '50', 'a third section at 50 %', JSON.stringify(s.at));
  await fill('[data-fe-loftat="1"]', '110');
  ok(/out of order|100 %/.test(await (async () => { await page.waitForTimeout(800); return err(); })()), 'a place past 100 % is refused in words', await err());
  await fill('[data-fe-loftat="1"]', '50');
  await page.click('[data-fe-loftsw="guide"]');
  await centre('[data-fe-sketch]');
  const sb = await page.locator('[data-fe-sketch]').boundingBox();
  await page.mouse.click(sb.x + sb.width * 0.85, sb.y + sb.height / 2); await page.waitForTimeout(300);
  ok((await state()).path.length === 3, 'a click on the sketch adds a guide point');
  for (const [i, p] of [[0, ['0', '0', '0']], [1, ['0', '0', '500']], [2, ['500', '0', '1000']]]) for (let j = 0; j < 3; j++) await fill(`[data-fe-ptv="${i}:${j}"]`, p[j]);
  await drawn(); await page.waitForTimeout(900);
  let m = await loftMeshNow();
  ok(!m.error && m.maxX > 500 && Math.abs(m.endY[0] + m.endY[1]) < 1 && m.maxY <= 201, 'the shape follows the bend without twisting', JSON.stringify(m));
  const vs = await volume();
  await centre('[data-fe-view]'); await shot(page, 'b-1-bent-smooth');
  await page.uncheck('[data-fe-loftsmooth]'); await drawn(); await page.waitForTimeout(900);
  const vf = await volume(), m2 = await loftMeshNow();
  ok((await state()).smooth === false && vf > 0 && Math.abs(vf - vs) > 1e-5 && m2.n < m.n, 'smooth off: straight runs (' + m2.n + ' points from ' + m.n + ')', vs + ' ' + vf);
  await centre('[data-fe-view]'); await shot(page, 'b-2-bent-straight');
  await page.check('[data-fe-loftsmooth]');

  console.log('== c: a parameter on the top size, two sizes');
  await page.click('[data-fe-tab="params"]');
  const np = await editor(() => window.bimcraftFamilyEditor.state.fam.params.length);
  await page.selectOption('[data-fe-paddkind]', 'length');
  await page.click('[data-fe-padd]');
  await fill(`[data-fe-pkey="${np}"]`, 'Top');
  await fill('[data-fe-pval="Top"]', '200');
  await page.click('[data-fe-tab="solids"]');
  await page.click('[data-fe-loftdraw="2"]');
  for (let i = 0; i < 12; i++) { await fill(`[data-fe-ptv="${i}:0"]`, `Top / 200 * ${gon(i, 12, 100)}`); await fill(`[data-fe-ptv="${i}:1"]`, `Top / 200 * ${gonS(i, 12, 100)}`); }
  await drawn(); await page.waitForTimeout(600);
  const t200 = await volume();
  await fill('[data-fe-pv="Top"]', '300'); await drawn(); await page.waitForTimeout(900);
  const t300 = await volume();
  ok(t300 > t200 + 0.005, 'the top follows the parameter: ' + t200 + ' then ' + t300 + ' m3');
  await fill('[data-fe-pv="Top"]', '200');
  await page.click('[data-fe-tab="types"]');
  for (let i = 0; i < 2; i++) { await page.click('[data-fe-typeadd]'); await page.waitForTimeout(200); }
  const rowsN = await page.locator('[data-fe-type]').count();
  const topCol = 1 + (await editor(() => window.bimcraftFamilyEditor.state.fam.params.filter((p) => !p.formula && !p.instance).findIndex((p) => p.key === 'Top')));
  await fill(`[data-fe-cell="${rowsN - 2}:${topCol}"]`, '260'); await fill(`[data-fe-cell="${rowsN - 2}:0"]`, 'Small top');
  await fill(`[data-fe-cell="${rowsN - 1}:${topCol}"]`, '300'); await fill(`[data-fe-cell="${rowsN - 1}:0"]`, 'Wide top');
  await saveFamilyNow();
  const leg = (await fams()).find((f) => f.name === 'Tapered leg');
  const ver = await page.evaluate((k) => window.bimcraftFamilies.state.fams.find((f) => f.key === k).fam.version, leg.key);
  ok(ver === 7, 'saved as family version 7', String(ver));
  const tops = leg.sizes.map((z) => z.values.Top);
  ok(tops.includes(260) && tops.includes(300), 'saved with two sizes that differ', JSON.stringify(leg.sizes));

  console.log('== d: a loft void in a window cuts the wall');
  await newFamily('Loft window', 'window', 'win-fixed');
  await fill('[data-fe-pval="Width"]', '1000'); await fill('[data-fe-pval="Height"]', '1000');
  await addLoft(false);   // the window keeps its frame: a family needs a solid that is not a void
  await page.click('[data-fe-loftsw="guide"]');
  for (const [i, y] of [[0, '-WallThickness'], [1, 'WallThickness']]) for (const [j, val] of [[0, 'Width / 2'], [1, y], [2, 'Height / 2']]) await fill(`[data-fe-ptv="${i}:${j}"]`, val);
  await page.check('[data-fe-void]');
  await drawn(); await page.waitForTimeout(1500);
  ok(!(await err()) && /loft void/i.test(await page.textContent('[data-fe-panel]')), 'the void is drawn and the note says how elevations read it', await err());
  await centre('[data-fe-view]'); await shot(page, 'd-1-window-editor');
  await saveFamilyNow();
  const win = (await fams()).find((f) => f.name === 'Loft window').key;
  const v0 = await wallVol();
  await page.click('[data-mtool="window"]');
  await page.selectOption('[data-model-otype="window"]', win);
  await toolSize('window', 1000, 1000);
  await planClick(2000, 4000); await settled(); await page.waitForTimeout(600);
  await page.keyboard.press('Escape'); await settled();
  const cut = v0 - (await wallVol());
  ok(cut > 0.008 && cut < 0.06, 'placed: the wall is cut by the loft (' + Math.round(cut * 1e5) / 1e5 + ' m3)');
  await view3d('d-2-wall-3d');

  console.log('== e: saved, opened again, the loft placed, saved and opened again');
  fs.writeFileSync('/tmp/mw1735-a.ifc', await saveText());
  await openFile('/tmp/mw1735-a.ifc');
  const again = (await page.evaluate(() => window.bimcraftFamilies.api.kb && 1), await (async () => { await page.evaluate((k) => window.bimcraftFamilies.api.openFamily(k), leg.key); await page.waitForSelector(`[data-fam-dialog="${leg.key}"][open]`); return true; })());
  ok(again && (await page.locator('[data-fam-dialog] [data-fam-size]').count()) >= 2, 'reopened: the loft family and its sizes are there');
  await page.click('[data-fam-dialog] [data-fam-place]');
  await page.waitForTimeout(600);
  await planClick(2000, 1500); await settled(); await page.waitForTimeout(400);
  await planClick(4000, 1500); await settled(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await settled();
  const placed = await page.evaluate((k) => window.bimcraftFamilies.state.elements.filter((e) => e.family === k).length, leg.key);
  ok(placed >= 1, 'the loft placed in the project: ' + placed);
  await view3d('e-1-placed');
  const text = await saveText();
  ok(/IFCTRIANGULATEDFACESET\(/.test(text), 'IFC: the loft is written as facets');
  fs.writeFileSync('/tmp/mw1735-b.ifc', text);
  await openFile('/tmp/mw1735-b.ifc');
  const after = await page.evaluate((k) => window.bimcraftFamilies.state.elements.filter((e) => e.family === k).length, leg.key);
  ok(after === placed, 'IFC saved and opened again: the lofts are there (' + after + ')');
  await view3d('e-2-reopened');
} catch (e) {
  ok(false, 'stopped: ' + e.message.split('\n')[0]);
  if (page) await shot(page, 'zz-stopped').catch(() => {});
} finally {
  if (problems.length) ok(false, 'no page errors', problems.slice(0, 6).join(' | '));
  await browser.close();
  try { execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'down', 'bimloft']); } catch (e) { /* the session ends anyway */ }
}
console.log(`${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-thin.mjs — MW.1802 in the lab, headless, real clicks: an open L made a bent plate (side, ends), a bowl shell, a
 * tapering channel, a gutter, a thickness parameter followed by the placed element, the tight arc refused, saved, opened again,
 * written to IFC and read back, a newer version refused.
 *   tools/gpu-remote/run.sh --session mw1802 --lab -- tools/bimcraft-test/browser-family-thin.mjs
 *   node tools/bimcraft-test/browser-family-thin.mjs [--shots <dir>]      (as root, on this machine)
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, remote, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : remote ? 'tmp/shots' : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const browser = await launch({ webgl: true });
const problems = [];
let ctx = null, page = null;
async function fresh() {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });   // cmp-integration: the shell folds all but one Properties section otherwise
  await ctx.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  page = await ctx.newPage();
  // FX.933: every page test shares 127.0.0.1's rate limit: a 429 on the background hardware report or Library connect is not the page's fault (as browser-bundle.mjs)
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location().url || '')); });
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
const openFile = async (file) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 120000 });
  await page.setInputFiles('[data-file]', file);
  await page.waitForTimeout(3000);
  if (!(await page.$('[data-plan-wrap]:not([hidden])'))) await page.evaluate(() => (document.querySelector('[data-model-toggle]') || document.querySelector('[data-act="draw"]'))?.click());
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 60000 }); await settled();
};
const saveText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
const view3d = async (name) => { await page.click('[data-model-layout="3d"]').catch(() => {}); await page.waitForTimeout(2000); await shot(page, name); await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300); };

/** What the editor's chosen solid evaluates to. */
const made = () => page.evaluate(async () => {
  const find = (re) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => re.test(n));
  const FM = await import(find(/\/family-model\.js(\?|$)/)), P = await import(find(/\/family-points\.js(\?|$)/));
  const E = window.bimcraftFamilyEditor.state, ev = FM.evaluateFamily(E.fam, E.values, { wallThickness: E.wall });
  if (!ev.ok) return { error: ev.error.key };
  const s = ev.solids.get(E.sel) || ev.voids.get(E.sel), raw = E.fam.solids.find((x) => x.id === E.sel);
  const out = { op: s.op, raw: raw.profile, thin: raw.thin, n: raw.profile?.length ?? raw.sections.map((c) => c.profile.length).join() };
  if (s.mesh) { out.vol = P.meshVolume(s.mesh) / 1e9; out.tris = s.mesh.tris.length; }
  else {
    const flat = []; s.profile.forEach((a, i) => { flat.push(a); if (a[2]) flat.push(...FM.arcPoints(a, s.profile[(i + 1) % s.profile.length], a[2])); });
    out.area = Math.abs(flat.reduce((t, a, i) => { const q = flat[(i + 1) % flat.length]; return t + a[0] * q[1] - q[0] * a[1]; }, 0) / 2);
    out.box = [0, 1].map((c) => [Math.min(...flat.map((q) => q[c])), Math.max(...flat.map((q) => q[c]))]).flat().map((v) => Math.round(v * 10) / 10);
  }
  return out;
});
const wait = () => page.waitForTimeout(700);
const pick = async (sel, v) => { await page.selectOption(sel, v); await wait(); };
const line = async (pts) => {   // the open line typed into the table: points removed or added to the count wanted
  let n = await page.locator('[data-fe-pt]').count();
  while (n > pts.length) { await page.click(`[data-fe-ptrm="${n - 1}"]`); await page.waitForTimeout(150); n--; }
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts[i].length; j++) await fill(`[data-fe-ptv="${i}:${j}"]`, String(pts[i][j]));
  await wait();
};
const addForm = async (op) => {
  await page.click('[data-fe-tab="solids"]');
  const old = await editor(() => window.bimcraftFamilyEditor.state.fam.solids.map((s) => s.id));
  await page.click(`[data-fe-sadd="${op}"]`);
  const id = await selSolid();
  return { id, old };
};
const only = async (id, old) => { for (const o of old) { await page.click(`[data-fe-solid="${o}"]`); await page.click('[data-fe-srm]'); await page.waitForTimeout(120); } await page.click(`[data-fe-solid="${id}"]`); };
const centre = async (sel) => { await page.locator(sel).evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); };
const shotView = async (name) => { await wait(); await centre('[data-fe-view]'); await shot(page, name + '-view'); await centre('[data-fe-sketchbox]'); await shot(page, name + '-sketch'); };
const elementVolume = () => page.evaluate(async () => {
  const find = (f) => performance.getEntriesByType('resource').map((r) => r.name).find((n) => new RegExp('/' + f + '\\.js(\\?|$)').test(n));
  const [MW, CM, FO] = await Promise.all(['model-write', 'cutters-model', 'family-ops'].map((f) => import(find(f))));
  const e = window.bimcraftRes.api.ed(), w = new MW.ModelWriter(e.W, e.api, e.mid), el = FO.readFamilyElements(w)[0];
  return el ? CM.volumeOf(w, el.id) : null;
});

try {
  await fresh();
  console.log('  ' + await machine(page));
  await newBuilding('Thin', 1);
  await page.click('[data-model-layout="plan"]').catch(() => {});

  console.log('== a: an open L of three points, extruded, 5 thick');
  await newFamily('Bent plate', 'generic', null);
  const a = await addForm('extrude'); await only(a.id, a.old);
  ok((await page.locator('[data-fe-thinkind]').inputValue()) === 'closed', 'a new extrusion is a closed outline, with the choice beside it');
  await pick('[data-fe-thinkind]', 'open');
  await line([[0, 0], [200, 0], [200, 150]]);
  let m = await made();
  ok(m.n === 3 && m.thin?.t === '5' && m.thin.side === 'left' && Math.abs(m.area - 5 * 345) < 1e-6, 'a bent plate 5 thick, side left', JSON.stringify(m));
  const leftBox = m.box;
  const ring = await editor(() => window.bimcraftFamilyEditor.sketch().ring), mids = await editor(() => window.bimcraftFamilyEditor.sketch().mids.length);
  ok(ring === 6 && mids === 2, 'the sketch draws the open line (2 pieces) with its outline light (6 corners)', ring + ' ' + mids);
  await shotView('a1-left');
  await pick('[data-fe-thinside]', 'right');
  m = await made();
  ok(Math.abs(m.area - 5 * 355) < 1e-6 && m.box[1] === leftBox[1] + 5 && m.box[2] === leftBox[2] - 5, 'side right: it grows the other way', JSON.stringify([leftBox, m.box]));
  await shotView('a2-right');
  await pick('[data-fe-thinends]', 'round');
  m = await made();
  ok(m.box[0] === -2.5 || m.box[0] === -2.4 || m.box[0] < 0, 'round ends bulge past the line', JSON.stringify(m.box));
  await shotView('a3-round');
  await pick('[data-fe-thinends]', 'square');
  await pick('[data-fe-thinside]', 'left');
  await centre('[data-fe-sketch]');
  const box = await page.locator('[data-fe-sketch]').boundingBox(), mid = await editor(() => window.bimcraftFamilyEditor.sketch().mids[0]);
  await page.mouse.click(box.x + mid.x, box.y + mid.y); await wait();
  ok((await page.locator('[data-fe-pt]').count()) === 4, 'a click on a piece of the open line adds a point');
  await page.click('[data-fe-ptrm="1"]'); await wait();
  ok((await made()).n === 3, 'and it is removed again');
  await pick('[data-fe-thinkind]', 'closed');
  m = await made();
  ok(!m.thin && Math.abs(m.area - 15000) < 1e-6, 'Closed outline again: the three points close', JSON.stringify(m));
  await pick('[data-fe-thinkind]', 'open');

  console.log('== b: the thickness as a parameter, followed by the placed element');
  await page.click('[data-fe-tab="params"]');
  const np = await editor(() => window.bimcraftFamilyEditor.state.fam.params.length);
  await page.selectOption('[data-fe-paddkind]', 'length');
  await page.click('[data-fe-padd]');
  await fill(`[data-fe-pkey="${np}"]`, 'Sheet');
  await fill('[data-fe-pval="Sheet"]', '5');
  await page.click('[data-fe-tab="solids"]');
  await fill('[data-fe-thint]', 'Sheet'); await wait();
  m = await made();
  ok(m.thin.t === 'Sheet' && Math.abs(m.area - 5 * 345) < 1e-6, 'thickness = Sheet', JSON.stringify(m));
  await saveFamilyNow();
  const plate = (await fams()).find((f) => f.name === 'Bent plate');
  const version = await page.evaluate((k) => window.bimcraftFamilies.state.fams.find((f) => f.key === k).fam.version, plate.key);
  ok(version === 8, 'saved as family version 8', String(version));
  await page.evaluate(async (k) => {
    const find = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/family-ops\.js(\?|$)/.test(n));
    const FO = await import(find), api = window.bimcraftRes.api, storey = window.bimcraftPlan.state.data.levels[0].guid;
    await api.ed().modelChange(FO.placeFamily({ storey, family: k, x: 1000, y: 1000 }));
  }, plate.key);
  await settled();
  const v5 = await elementVolume();
  await page.evaluate((k) => { window.bimcraftFamilies.api.editFamily(k); }, plate.key);
  await page.waitForSelector('[data-fam-editor][open]', { timeout: 30000 });
  await drawn();
  await page.click('[data-fe-tab="types"]');   // the placed element's own size: its Sheet value
  const col = 1 + (await editor(() => window.bimcraftFamilyEditor.state.fam.params.filter((p) => !p.formula && !p.instance).findIndex((p) => p.key === 'Sheet')));
  const rows = await page.locator('[data-fe-type]').count();
  console.log('  sizes in the Types tab: ' + rows);
  for (let i = 0; i < rows; i++) await fill(`[data-fe-cell="${i}:${col}"]`, '12');
  await wait();
  await saveFamilyNow();
  const v12 = await elementVolume();
  ok(v5 > 0 && v12 / v5 > 2.3 && v12 / v5 < 2.45, 'the placed element follows the thickness: volume ratio ' + (v12 / v5).toFixed(3), v5 + ' ' + v12);

  console.log('== c: an arc revolved to a bowl, lofted channel, swept gutter, the tight arc');
  await newFamily('Bowl', 'generic', null);
  const c = await addForm('revolve'); await only(c.id, c.old);
  await pick('[data-fe-thinkind]', 'open');
  await line([[0, 0], [150, 150]]);
  const arcs = await page.locator('[data-fe-ptarc="0"] option').evaluateAll((o) => o.map((x) => x.value));
  await pick('[data-fe-ptarc="0"]', arcs[1]);
  m = await made();
  ok(!m.error && m.n === 2 && m.raw[0][2] > 0.4 && m.area > 1000, 'a quarter arc revolved gives a bowl shell', JSON.stringify(m));
  await shotView('c1-bowl');
  await line([[3, 0], [-3, 0]]);
  await pick('[data-fe-ptarc="0"]', arcs[1]);
  await fill('[data-fe-thint]', '10'); await wait();
  const why = await page.evaluate(() => window.bimcraftFamilyEditor.state.err);
  ok(/arc 1 is tighter than the thickness/.test(why), 'an arc of radius about 3 with 10 inward is refused in words', why);
  ok((await editor(() => window.bimcraftFamilyEditor.sketch().pts.length)) === 2, 'the line stays drawn, so it can be put right');
  await shot(page, 'c2-refused');
  await line([[0, 0], [150, 150]]);
  await fill('[data-fe-thint]', '5'); await wait();
  ok(!(await made()).error, 'and it draws again once the line is put right');

  const l = await addForm('loft');
  await pick('[data-fe-thinkind]', 'open');
  m = await made();
  ok(!m.error && m.n === '4,4' && m.vol > 0.001 && m.vol < 0.01, 'two open lines lofted: a tapering channel ' + m.vol + ' m3', JSON.stringify(m));
  await shotView('c3-loft');
  await page.click('[data-fe-srm]'); await wait();

  const g = await addForm('sweep');
  await pick('[data-fe-thinkind]', 'open');
  ok((await page.locator('[data-fe-loftsw]').allInnerTexts()).join() === 'Outline,Path', 'a swept line has an Outline and a Path to draw');
  await page.click('[data-fe-loftsw="guide"]'); await wait();
  for (const [i, p] of [[0, [0, 0, 0]], [1, [2000, 0, 0]], [2, [2000, 1500, 0]]]) for (let j = 0; j < 3; j++) await fill(`[data-fe-ptv="${i}:${j}"]`, String(p[j]));
  await wait();
  m = await made();
  ok(!m.error && m.op === 'mesh' && m.vol > 0.004 && m.vol < 0.007, 'an open line swept along a path: a gutter ' + m.vol + ' m3', JSON.stringify(m));
  await shotView('c4-gutter');
  await saveFamilyNow();
  const bowl = (await fams()).find((f) => f.name === 'Bowl');
  ok(bowl?.solids === 2, 'saved with the bowl and the gutter', JSON.stringify(bowl));

  console.log('== d: written to IFC, opened again, read back; a newer version refused');
  await page.evaluate(async (k) => {
    const find = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/family-ops\.js(\?|$)/.test(n));
    const FO = await import(find), api = window.bimcraftRes.api, storey = window.bimcraftPlan.state.data.levels[0].guid;
    await api.ed().modelChange(FO.placeFamily({ storey, family: k, x: 4000, y: 1000 }));
  }, bowl.key);
  await settled();
  await view3d('d1-placed');
  const text = await saveText();
  ok(/IFCEXTRUDEDAREASOLID\(/.test(text) && /IFCREVOLVEDAREASOLID\(/.test(text) && /IFC(TRIANGULATEDFACESET|FACETEDBREP)\(/.test(text), 'the IFC holds ordinary solids');
  const file = '/tmp/mw1802-thin.ifc', f2 = path.join(SHOTS || '.', 'mw1802-thin.ifc');
  const where = SHOTS ? f2 : file;
  fs.writeFileSync(where, text);
  await openFile(where);
  const again = await fams();
  ok(again.find((f) => f.name === 'Bent plate')?.count === 1 && again.find((f) => f.name === 'Bowl')?.count === 1 && (await elementVolume()) > 0, 'reopened: both families and their elements, as solids', JSON.stringify(again.map((f) => [f.name, f.count])));
  const kept = await page.evaluate(async () => {
    const find = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/family-model\.js(\?|$)/.test(n));
    const FM = await import(find), I = await import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/i18n\.js(\?|$)/.test(n)));
    const fam = window.bimcraftFamilies.state.fams.find((f) => f.name === 'Bowl').fam;
    const r = FM.readFamily({ ...fam, version: 9 });
    return { version: fam.version, thin: fam.solids.map((s) => !!s.thin), says: I.t(r.errors[0].key, r.errors[0].fill) };
  });
  ok(kept.version === 8 && kept.thin.join() === 'true,true', 'the forms reopen as open lines with a thickness', JSON.stringify(kept));
  ok(/version 9; this BimCraft reads versions 1 to 8/.test(kept.says), 'a newer version is refused with the new sentence', kept.says);
  ok(!problems.length, 'no console errors', problems.slice(0, 5).join(' / '));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message || e));
  if (page) await shot(page, 'zz-fail');
} finally {
  await browser.close();
}
console.log(pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

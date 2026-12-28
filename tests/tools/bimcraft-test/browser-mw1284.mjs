#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/f01 lib/scanbim
/**
 * browser-mw1284.mjs — MW.1284 in /lab/bimcraft: Make levels from a scan, the catch on fitted wall faces, and elements coloured by their distance from the scan.
 *   tools/gpu-remote/run.sh --session mw1284 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1284.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import { makeRoom } from '../../lib/scanbim/test/test.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, 'tmp/shots/mw1284'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' — ' + JSON.stringify(d).slice(0, 600) : '')); } };
const IFC = path.join(REPO, 'fixtures/f01/house.ifc');
const Z0 = 7300;
const R = makeRoom({ z0: Z0, step: 40, sigma: 3, seed: 11 });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1284-')), XYZ = path.join(TMP, 'two-storeys.xyz');
{
  const L = [], put = (x, y, z) => L.push((x / 1000).toFixed(4) + ' ' + (y / 1000).toFixed(4) + ' ' + (z / 1000).toFixed(4) + ' 180 180 180');
  for (const dz of [0, 3000]) for (let i = 0; i < R.n; i++) put(R.x[i], R.y[i], R.z[i] + dz);
  put(2000, 2500, Z0 + 1200);   // one stray point in the lower storey's slice, clear of every wall
  fs.writeFileSync(XYZ, L.join('\n') + '\n');
}
const problems = [];
const browser = await launch({ webgl: true });
async function open({ addon = true, file = IFC } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper&lang=en', { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(async () => { try { const r = await navigator.storage.getDirectory(); await r.removeEntry('cadcraft-clouds', { recursive: true }); } catch { /* none */ } try { Object.keys(localStorage).filter((k) => /scanbim|cc-addons|bimcraft\.(snap|scan)/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch { /* none */ } });
  await page.reload({ waitUntil: 'networkidle', timeout: 90000 });
  while (await page.$('[data-autosave-dialog][open] [data-autosave-discard]')) { await page.click('[data-autosave-dialog][open] [data-autosave-discard]').catch(() => {}); await page.waitForTimeout(200); }
  await page.click('text=No thanks', { timeout: 2000 }).catch(() => {});
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => { const c = document.querySelector('[data-canvas]'); return c && c.viewer && !c.viewer.box.isEmpty(); }, null, { timeout: 90000 });
  if (addon) {
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.ccAddons.loader.setEnabled('pointcloud', true));
    await page.waitForFunction(() => !!window.ccPointCloud && window.ccAddons.list().find((a) => a.id === 'pointcloud')?.state === 'active', null, { timeout: 60000 });
  }
  return { ctx, page };
}
const tab = async (page, name) => {
  await page.waitForFunction((n) => [...document.querySelectorAll('.bc-rtab')].some((b) => b.textContent.includes(n) || (n === 'Point clouds' && b.textContent.includes('Nuages de points'))), name, { timeout: 25000 }).catch(async (e) => {
    console.log('     tabs: ' + await page.evaluate(() => JSON.stringify({ tabs: [...document.querySelectorAll('.bc-rtab')].map((b) => b.textContent.trim()), addons: (window.ccAddons?.list() || []).filter((a) => /pointcloud|scanbim/.test(a.id)).map((a) => [a.id, a.state, a.error || '']), status: document.querySelector('[data-status]')?.textContent })));
    throw e;
  });
  await page.evaluate((n) => [...document.querySelectorAll('.bc-rtab')].find((b) => b.textContent.includes(n) || (n === 'Point clouds' && b.textContent.includes('Nuages de points'))).click(), name);
};
const model0 = (page) => page.evaluate(async () => { const l = await window.ccScanBim.api.model.levels(); return { levels: l.map((x) => ({ name: x.name, z: Math.round(x.elevation) })) }; });
const ONLY = (process.argv[2] || '1234');   // which lanes to run (4 = MW.1488)

try {
  let ctx, page;
  if (ONLY.includes('1')) {
  ({ ctx, page } = await open());
  console.log('== ' + (await machine(page)));
  console.log('== levels from a scan');
  await page.evaluate(() => window.ccAddons.loader.setEnabled('scanbim', true));
  await page.waitForFunction(() => window.ccAddons.list().find((a) => a.id === 'scanbim')?.state === 'active', null, { timeout: 30000 });
  await tab(page, 'Point clouds');
  await page.waitForSelector('[data-pc-panel]', { state: 'visible', timeout: 20000 });
  await page.evaluate(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm' }); });
  await page.setInputFiles('[data-pc-file]', XYZ);
  await page.waitForSelector('[data-pc-info] table', { timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-pc-build]').click());
  await page.waitForFunction(() => window.ccPointCloud.cloud, null, { timeout: 180000 });
  await tab(page, 'Scan to BIM');
  await page.waitForSelector('[data-sb-cloud]', { timeout: 20000 });
  await page.click('[data-sb="floors"]');
  await page.waitForSelector('[data-sb-storeys] tr:nth-child(3)', { timeout: 120000 });
  const model = () => page.evaluate(async () => { const a = window.ccScanBim.api; const [w, l] = await Promise.all([a.model.walls(), a.model.levels()]); return { walls: w.length, levels: l.map((x) => ({ name: x.name, z: x.elevation })) }; });
  const before = await model();
  const typed = await page.evaluate(() => Math.round(window.ccScanBim.state.storeys[1].floor) + 25);
  await page.fill('[data-sb-edit="floor1"]', String(typed));
  await page.dispatchEvent('[data-sb-edit="floor1"]', 'change');
  const floors = await page.evaluate(() => window.ccScanBim.state.storeys.map((s) => Math.round(s.floor)));
  ok(floors.length === 2 && floors[1] === typed, 'two floors found, the second height typed over: ' + floors.join(', '));
  const make = async () => { await page.evaluate(() => { window.ccScanBim.state.message = ''; }); await page.click('[data-sb="makelevels"]'); await page.waitForFunction(() => /Levels made/.test(document.querySelector('[data-sb-message]')?.textContent || ''), null, { timeout: 60000 }); return page.textContent('[data-sb-message]'); };
  const m1 = await make(), one = await model();
  const added = one.levels.filter((l) => !before.levels.some((b) => b.name === l.name));
  ok(/made: 2\./.test(m1) && /mm\): 0\./.test(m1), 'the line says two made, none already there: ' + m1);
  ok(one.levels.length === before.levels.length + 2 && floors.every((f) => added.some((l) => Math.abs(l.z - f) <= 1)), 'two levels at the table heights, named as new levels', added);
  ok(added.every((l) => /^Level \d+$/.test(l.name)) && one.walls === before.walls, 'no wall made; names: ' + added.map((l) => l.name).join(', '));
  await page.screenshot({ path: path.join(SHOTS, '01-levels.png') });
  await page.evaluate(() => document.querySelector('[data-undo]').click()); await page.waitForTimeout(1500);
  ok((await model()).levels.length === before.levels.length, 'ONE undo takes both levels out');
  await make();
  const m3 = await make();
  ok(/made: 0\./.test(m3) && /mm\): 2\./.test(m3) && (await model()).levels.length === before.levels.length + 2, 'asked again: none made, two already there');

  console.log('== the catch on a fitted wall face');
  await ctx.close();
  }
  if (ONLY.includes('2')) {
  // the slice and the Wall tool work on BimCraft's own open point cloud: the same scan, opened there, its floor set on the Ground floor level
  ({ ctx, page } = await open({ addon: false }));
  await page.evaluate(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm', text: '' }); });
  await page.waitForTimeout(6000);
  await page.setInputFiles('[data-cloud-input]', XYZ);
  await page.waitForFunction(() => window.bimcraftCloud?.state?.()?.kept > 0 && window.bimcraftCloud.state().read > 0, null, { timeout: 90000 }).catch(async (e) => {
    console.log('     cloud: ' + await page.evaluate(() => JSON.stringify({ st: window.bimcraftCloud?.state?.() || null, status: document.querySelector('[data-status]')?.textContent, dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.trim().slice(0, 200)) })));
    await page.screenshot({ path: path.join(SHOTS, 'cloud-open.png') });
    throw e;
  });
  await page.waitForTimeout(1500);
  const wallTool = () => page.evaluate(() => document.querySelector('[data-mtool="wall"]').click());
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  await page.evaluate(() => { if (!window.bimcraftPlan?.state?.on) document.querySelector('[data-model-toggle]').click(); });
  await page.waitForFunction(() => window.bimcraftPlan?.state?.on, null, { timeout: 60000 });
  await settled();
  console.log('     plan level: ' + (await page.evaluate(() => { const sel = document.querySelector('[data-model-level]'), o = [...sel.options].find((x) => /^Ground/.test(x.textContent.trim())) || sel.options[0]; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); return o.textContent; })));
  await page.waitForTimeout(1500); await settled();
  await page.evaluate(() => document.querySelector('[data-scan-floor]').click());
  await page.waitForTimeout(2000);
  await wallTool();
  await page.waitForFunction(() => window.bimcraftScan?.state?.faces?.length > 3, null, { timeout: 60000 }).catch(() => {});
  const S = await page.evaluate(() => ({ n: window.bimcraftScan?.state?.slice?.n || 0, faces: (window.bimcraftScan?.state?.faces || []).map((f) => ({ a: f.a, b: f.b })), level: window.bimcraftPlan.state.level }));
  ok(S.n > 500 && S.faces.length >= 6, 'the slice on the Ground floor level has ' + S.n + ' points and ' + S.faces.length + ' fitted face lines', S.faces.length);
  const len = (f) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
  // the partition's two faces: parallel, 100 mm apart
  const pairs = [];
  for (let i = 0; i < S.faces.length; i++) for (let j = i + 1; j < S.faces.length; j++) { const f = S.faces[i], g = S.faces[j], L = len(f), n = [-(f.b[1] - f.a[1]) / L, (f.b[0] - f.a[0]) / L]; const d = Math.abs((g.a[0] - f.a[0]) * n[0] + (g.a[1] - f.a[1]) * n[1]); if (d > 70 && d < 130) pairs.push([f, g, d]); }
  ok(pairs.length >= 1, 'both faces of the partition are offered, ' + (pairs[0] ? Math.round(pairs[0][2]) : '-') + ' mm apart');
  const clear = await page.evaluate((faces) => { const w = window.bimcraftPlan.state.data.walls; const far = (p) => w.every((q) => { const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - q.a[0]) * dx + (p[1] - q.a[1]) * dy) / l2)); return Math.hypot(p[0] - q.a[0] - dx * t, p[1] - q.a[1] - dy * t) > 500; }); return faces.map((f) => [0.3, 0.33, 0.5, 0.7].every((t) => far([f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t]))); }, S.faces);
  const face = S.faces.filter((f, i) => clear[i]).sort((a, b) => len(b) - len(a))[0] || S.faces.slice().sort((a, b) => len(b) - len(a))[0];
  console.log('     face ' + JSON.stringify(face) + (clear.some(Boolean) ? ' (clear of model walls)' : ' (near model walls)'));
  const along = (f, t) => [f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t];
  const look = (box) => page.evaluate((b) => { const pv = window.bimcraftPlan.view; pv.fit(b); }, box);
  const boxOf = (f) => ({ x0: Math.min(f.a[0], f.b[0]) - 800, y0: Math.min(f.a[1], f.b[1]) - 800, x1: Math.max(f.a[0], f.b[0]) + 800, y1: Math.max(f.a[1], f.b[1]) + 800 });
  await look(boxOf(face));
  const at = (p) => page.evaluate((q) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen(q); return [r.left + s.x, r.top + s.y]; }, p);
  const snap = () => page.evaluate(() => { const s = window.bimcraftPlan.view.overlay?.snap; return s ? { kind: s.kind, p: s.p } : null; });
  const nl = len(face), nrm = [-(face.b[1] - face.a[1]) / nl, (face.b[0] - face.a[0]) / nl];
  const off = (p) => Math.abs((p[0] - face.a[0]) * nrm[0] + (p[1] - face.a[1]) * nrm[1]);
  const near = (t, d) => { const p = along(face, t); return [p[0] + nrm[0] * d, p[1] + nrm[1] * d]; };
  const hover = async (p) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(300); return snap(); };
  const px = await page.evaluate(() => window.bimcraftPlan.view.pxToMm(6));
  let s = await hover(near(0.33, px));
  ok(s?.kind === 'scanface' && off(s.p) < 1, 'near a fitted face the pointer catches on the face line', s);
  ok(await page.evaluate(() => window.bimcraftPlan.view.snapLabels?.scanface === 'Scan wall face'), 'the snap tip names it');
  await page.screenshot({ path: path.join(SHOTS, '02-face-catch.png') });
  const nW = await page.evaluate(() => window.bimcraftPlan.state.data.walls.length);
  for (const t of [0.3, 0.7]) { const [x, y] = await at(near(t, px)); await page.mouse.move(x, y, { steps: 3 }); await page.mouse.click(x, y); await page.waitForTimeout(300); }
  await page.keyboard.press('Escape'); await settled();
  const walls = await page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ a: w.a, b: w.b })));
  const made = walls[walls.length - 1];
  ok(walls.length === nW + 1 && off(made.a) <= 1.5 && off(made.b) <= 1.5, 'the wall drawn with two clicks lies on the face line (' + (made ? off(made.a).toFixed(1) + ', ' + off(made.b).toFixed(1) : '-') + ' mm off)', walls.length - nW);
  // the single stray point
  const stray = await page.evaluate(() => {
    const s = window.bimcraftScan.state.slice, g = window.bimcraftScan.state.grid;
    for (let i = 0; i < s.n; i++) {
      const x = s.xy[2 * i], y = s.xy[2 * i + 1];
      let alone = true;
      for (let k = 0; k < s.n && alone; k++) if (k !== i && Math.abs(s.xy[2 * k] - x) < 500 && Math.abs(s.xy[2 * k + 1] - y) < 500) alone = false;
      if (alone) return [x, y];
    }
    return null;
  });
  ok(!!stray, 'the slice holds the single stray point', stray);
  await look({ x0: stray[0] - 1500, y0: stray[1] - 1500, x1: stray[0] + 1500, y1: stray[1] + 1500 });
  await wallTool();
  s = await hover([stray[0] + 20, stray[1] + 20]);
  ok(s?.kind === 'cloud' && Math.hypot(s.p[0] - stray[0], s.p[1] - stray[1]) < 3, 'near a single point it still catches the point', { s, stray });
  await page.evaluate(() => window.bimcraftSnap.setApp({ kinds: { scanface: false } }));
  await look(boxOf(face));
  s = await hover(near(0.5, px));
  ok(s?.kind !== 'scanface', 'switched off in the snap settings: no face catch', s);
  ok(await page.evaluate(() => !!document.querySelector('[data-snap-kind="scanface"]')), 'Settings has its row');
  await page.keyboard.press('Escape');
  await ctx.close();
  }
  if (ONLY.includes('3')) {
  console.log('== elements coloured by distance from the scan');
  ({ ctx, page } = await open());
  await tab(page, 'Point clouds');
  await page.waitForSelector('[data-pc-panel]', { state: 'visible', timeout: 20000 });
  await page.evaluate(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm', text: '' }); });
  const made3 = await page.evaluate(async () => {
    const c = window.ccPointCloud, M = c.host.model();
    const base = '/assets/apps/bimcraft/dev/addons/pointcloud/';
    const type = (k) => window.bimcraftKeyInfo(k)?.type || '';
    const area = (e) => { let a = 0; const t = e.tris; for (let i = 0; i < t.length; i += 9) { const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2], vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2]; a += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } return a; };
    const cx = (e) => { let s = 0; for (let i = 0; i < e.tris.length; i += 3) s += e.tris[i]; return s / (e.tris.length / 3); };
    const all = M.elements.filter((e) => /^Ifc(Wall|Slab|Column)/.test(type(e.key)));
    const xs = all.map(cx), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const near = M.elements.filter((e) => area(e) > 0.5);   // the whole model: a half model can be placed off it
    const walls = near.filter((e) => /Wall/.test(type(e.key))).sort((p, q) => area(q) - area(p));
    const A = walls[0], B = walls[1], C = walls[walls.length - 1];
    // a registered scan is in the model's OWN coordinates, which the viewer may hold shifted: with a first cloud open the host hands the model over in them
    const scanOf = async (els, id) => {
    const V = [];
    const c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity], Ct = els.find((e) => e.key === C.key).tris;
    for (let i = 0; i < Ct.length; i++) { c0[i % 3] = Math.min(c0[i % 3], Ct[i]); c1[i % 3] = Math.max(c1[i % 3], Ct[i]); }
    for (const e of els) {
      if (e.key === C.key) continue;
      const t = e.tris, d = e.key === A.key ? 0.04 : e.key === B.key ? -0.04 : 0;
      for (let i = 0; i < t.length; i += 9) {
        const a = [t[i], t[i + 1], t[i + 2]], b = [t[i + 3], t[i + 4], t[i + 5]], cc = [t[i + 6], t[i + 7], t[i + 8]];
        const u = b.map((v, k) => v - a[k]), w = cc.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
        for (const p of [a, b, cc]) V.push(...p.map((x, k) => x + n[k] / l * d));
      }
    }
    // plain points (no mesh reader, which would turn and level a mesh): about 2000 a square metre, none within 150 mm of wall C
    const L = [];
    let seed = 1; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    for (let i = 0; i < V.length; i += 9) {
      const a = V.slice(i, i + 3), u = [0, 1, 2].map((k) => V[i + 3 + k] - a[k]), w = [0, 1, 2].map((k) => V[i + 6 + k] - a[k]);
      const n = Math.ceil(1000 * Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]));
      for (let s = 0; s < n; s++) {
        let r = rnd(), q = rnd(); if (r + q > 1) { r = 1 - r; q = 1 - q; }
        const p = a.map((x, k) => x + u[k] * r + w[k] * q);
        if (p.every((x, k) => x > c0[k] - 0.15 && x < c1[k] + 0.15)) continue;
        L.push(p[0].toFixed(4) + ' ' + p[1].toFixed(4) + ' ' + p[2].toFixed(4) + ' 180 180 180');
      }
    }
    const file = new File([L.join('\n') + '\n'], 'room-scan.xyz');
    const cloud = await c.PC.buildCloud(file, c.getStore(), { id, name: file.name, nodeCap: 20000 });
    await c.setCloud(cloud);
    return cloud;
    };
    await scanOf(near, 'mw1284-a');
    const own = c.host.model(c).elements.filter((e) => area(e) > 0.5);
    const cloud = await scanOf(own, 'mw1284');
    return { A: A.key, B: B.key, C: C.key, count: cloud.count, compared: all.length, base };
  });
  ok(await page.evaluate(() => window.ccPointCloud.host.model(window.ccPointCloud).elements.every((e) => !/^Ifc(Space|OpeningElement)/.test(window.bimcraftKeyInfo(e.key)?.type || ''))), 'rooms and openings are not part of what the scan is compared with');
  ok(made3.count > 5000, 'a scan of one half of the model, one wall 40 mm proud of the model and one 40 mm short: ' + made3.count + ' points', made3);
  await page.waitForFunction(() => !document.querySelector('[data-pcx-run]').disabled, null, { timeout: 30000 });
  await page.evaluate(() => { document.querySelector('[data-pc-sec="compare"]').open = true; });
  await page.selectOption('[data-pcx-mode]', 'elements');
  await page.fill('[data-pcx-tol]', '20');
  await page.click('[data-pcx-run]');
  await page.waitForSelector('[data-pcx-el]', { timeout: 240000 });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-pcx-el]')].map((r) => ({ key: Number(r.dataset.pcxEl), cells: [...r.children].map((c) => c.textContent) })));
  const colors = () => page.evaluate(() => { const v = document.querySelector('[data-canvas]').viewer; return v.colorMap ? [...v.colorMap] : []; });
  let list = await rows(), col = new Map(await colors());
  const ra = list.find((r) => r.key === made3.A), rb = list.find((r) => r.key === made3.B), none = list.filter((r) => r.cells[1] === 'No scan here');
  ok(ra && ra.cells[3] === 'behind' && Number(ra.cells[1]) > 20, 'the wall the scan stands outside of reads behind: ' + JSON.stringify(ra?.cells));
  ok(rb && rb.cells[3] === 'in front of the scan' && Number(rb.cells[1]) > 20, 'the wall the scan lies inside of reads in front: ' + JSON.stringify(rb?.cells));
  ok(col.get(made3.A) && col.get(made3.A) !== '#26a641' && col.get(made3.B) && col.get(made3.B) !== '#26a641', 'both painted yellow to red: ' + col.get(made3.A) + ', ' + col.get(made3.B));
  ok([...col.values()].includes('#26a641'), 'elements within tolerance are painted green');
  ok(none.length >= 1 && none.every((r) => !col.has(r.key)), none.length + ' elements read No scan here and stay unpainted');
  console.log('     rows ' + JSON.stringify(list.map((r) => [r.key, ...r.cells.slice(1)])) + ' placed ' + await page.evaluate(() => window.ccPointCloud.placement().how));
  ok(list.length <= made3.compared, 'the list holds walls, slabs and columns only: ' + list.length);
  console.log('     ' + (await page.textContent('[data-pcx-cmp-out]')));
  await page.screenshot({ path: path.join(SHOTS, '03-elements.png') });
  await page.evaluate((k) => { document.querySelectorAll('.nh-offer').forEach((n) => n.remove()); document.querySelector('[data-pcx-el="' + k + '"]').click(); }, made3.A);
  ok(await page.evaluate((k) => { const v = document.querySelector('[data-canvas]').viewer; return v.selection.size === 1 && v.selection.has(k); }, made3.A), 'a click on a row picks the element');
  await page.evaluate((k) => { document.querySelector('[data-canvas]').viewer.select(k); document.dispatchEvent(new Event('pointerup')); }, [made3.A, made3.B]);
  await page.waitForSelector('[data-pcx-only]', { state: 'visible', timeout: 5000 });
  await page.evaluate(() => document.querySelector('[data-pcx-only]').click());
  list = await rows(); col = new Map(await colors());
  ok(list.length === 2 && col.size === 2, 'Only picked elements: two rows, two painted', [list.length, col.size]);
  await page.evaluate(() => document.querySelector('[data-pcx-only]').click());
  await page.selectOption('[data-pcx-mode]', 'points');
  ok((await colors()).length === 0 && (await page.locator('[data-pcx-row]').count()) > 0, 'Color: Scan points takes the element colors off and lists as before');
  await page.selectOption('[data-pcx-mode]', 'elements');
  await page.evaluate(() => document.querySelector('[data-pcx-clear]').click());
  ok((await colors()).length === 0, 'Clear colors puts the colors back');
  }
  if (ONLY.includes('4')) {
  console.log('== MW.1488: a job with progress and Stop, levels at ceilings, a level picked in 3D');
  ({ ctx, page } = await open());
  await page.evaluate(() => window.ccAddons.loader.setEnabled('scanbim', true));
  await page.waitForFunction(() => window.ccAddons.list().find((a) => a.id === 'scanbim')?.state === 'active', null, { timeout: 30000 });
  await tab(page, 'Point clouds');
  await page.waitForSelector('[data-pc-panel]', { state: 'visible', timeout: 20000 });
  await page.evaluate(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm' }); });
  await page.setInputFiles('[data-pc-file]', XYZ);
  await page.waitForSelector('[data-pc-info] table', { timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-pc-build]').click());
  await page.waitForFunction(() => window.ccPointCloud.cloud, null, { timeout: 180000 });
  await tab(page, 'Scan to BIM');
  await page.waitForSelector('[data-sb-cloud]', { timeout: 20000 });
  const model = () => page.evaluate(async () => { const a = window.ccScanBim.api; const [w, l] = await Promise.all([a.model.walls(), a.model.levels()]); return { walls: w.length, levels: l.map((x) => ({ name: x.name, z: Math.round(x.elevation) })) }; });
  const before = await model();
  // slow the reading down so that Stop has something to stop
  await page.evaluate(() => { const c = window.ccPointCloud.cloud, orig = c.forEachNode.bind(c); window.__orig = orig; c.forEachNode = (fn, o) => orig(async (i, r, k) => { await new Promise((res) => setTimeout(res, 700)); await fn(i, r, k); }, o); });
  await page.click('[data-sb="floors"]');
  await page.waitForSelector('.shell-busy button:has-text("Stop")', { timeout: 20000 });
  await page.waitForTimeout(900);
  const card = await page.evaluate(() => ({ card: document.querySelector('.shell-busy').textContent.replace(/\s+/g, ' ').trim(), line: document.querySelector('[data-sb-busy]')?.textContent || '', bar: document.querySelector('.shell-busy [role="progressbar"]')?.getAttribute('aria-valuenow') }));
  ok(/Reading the heights/.test(card.card) && /\d+ %/.test(card.line), 'Find floors shows the busy card and the share read', card);
  await page.screenshot({ path: path.join(SHOTS, '10-busy.png') });
  const t0 = Date.now();
  await page.click('.shell-busy button:has-text("Stop")');
  await page.waitForFunction(() => !window.ccScanBim.state.busy, null, { timeout: 10000 });
  const ms = Date.now() - t0;
  const st = await page.evaluate(() => ({ rows: window.ccScanBim.state.storeys, msg: document.querySelector('[data-sb-message]')?.textContent || '' }));
  ok(ms < 1500 && st.rows === null && /Stopped/.test(st.msg), 'Stop ends it in ' + ms + ' ms, no rows: ' + st.msg, st);
  ok(JSON.stringify(await model()) === JSON.stringify(before), 'and the model is untouched');
  await page.evaluate(() => { window.ccPointCloud.cloud.forEachNode = window.__orig; });
  await page.click('[data-sb="floors"]');
  await page.waitForSelector('[data-sb-storeys] tr:nth-child(3)', { timeout: 120000 });
  const storeys = await page.evaluate(() => window.ccScanBim.state.storeys.map((s) => ({ floor: s.floor, ceiling: s.ceiling })));
  ok(storeys.length === 2 && storeys.every((s) => s.ceiling != null), 'run again to the end: two storeys with ceilings ' + JSON.stringify(storeys.map((s) => [Math.round(s.floor), Math.round(s.ceiling)])));
  // Propose runs in a worker, with Stop
  // count the answers that come back from a worker: a fall-back to the page's thread would give none
  await page.evaluate(() => { const W = window.Worker; window.__answers = 0; window.Worker = class extends W { constructor(u, o) { super(u, o); if (/propose-worker/.test(String(u))) this.addEventListener('message', (e) => { if (e.data.S) window.__answers++; }); } }; });
  await page.click('[data-sb="proposeall"]');
  await page.waitForSelector('[data-sb-walls]', { timeout: 120000 });
  ok(await page.evaluate(() => window.ccScanBim.state.all.filter(Boolean).every((s) => s.walls.length >= 4)), 'Propose every floor (in the worker) finds walls on both');
  ok(await page.evaluate(() => window.__answers === 2), 'both storeys were worked out in the worker');
  await page.evaluate(() => { const c = window.ccPointCloud.cloud; c.forEachNode = (fn, o) => window.__orig(async (i, r, k) => { await new Promise((res) => setTimeout(res, 700)); await fn(i, r, k); }, o); });
  await page.click('[data-sb="propose"]');
  await page.waitForSelector('.shell-busy button:has-text("Stop")', { timeout: 20000 });
  await page.click('.shell-busy button:has-text("Stop")');
  await page.waitForFunction(() => !window.ccScanBim.state.busy, null, { timeout: 10000 });
  ok(await page.evaluate(() => window.ccScanBim.state.S === null && /Stopped/.test(document.querySelector('[data-sb-message]')?.textContent || '')), 'Stop ends Propose with no proposals');
  await page.evaluate(() => { window.ccPointCloud.cloud.forEachNode = window.__orig; });

  await page.check('[data-sb-atceiling="0"]');
  const make = async () => { await page.evaluate(() => { window.ccScanBim.state.message = ''; }); await page.click('[data-sb="makelevels"]'); await page.waitForFunction(() => /Levels made/.test(document.querySelector('[data-sb-message]')?.textContent || ''), null, { timeout: 60000 }); return page.textContent('[data-sb-message]'); };
  const m1 = await make(), one = await model();
  const added = one.levels.filter((l) => !before.levels.some((b) => b.name === l.name));
  ok(/made: 3\./.test(m1) && added.length === 3 && added.some((l) => Math.abs(l.z - storeys[0].ceiling) <= 1 && / ceiling$/.test(l.name)), 'three levels made, one at the ceiling of floor 1: ' + m1, added);
  const m2 = await make();
  ok(/made: 0\./.test(m2) && /mm\): 3\./.test(m2) && /at that height: 1\./.test(m2) && (await model()).levels.length === one.levels.length, 'run again: 0 made: ' + m2);
  await page.check('[data-sb-allceilings]');
  ok(await page.evaluate(() => window.ccScanBim.state.storeys.every((s) => s.atCeiling)), 'the header box ticks every ceiling');
  await page.uncheck('[data-sb-allceilings]');

  // ---- picking
  const look = (target, from) => page.evaluate(async ({ target, from }) => {
    const v = document.querySelector('[data-canvas]').viewer, x = window.ccPointCloud, P = x.placement(), o = x.cloud.origin;
    const { apply4 } = await import('/assets/apps/bimcraft/dev/ifc-util.js');
    const world = (f) => apply4(P.M, f[0] - o[0] + P.T[0], f[1] - o[1] + P.T[1], f[2] - o[2] + P.T[2]);
    const t = world(target), c = world(from);
    v.controls.target.set(...t); v.camera.position.set(...c); v.camera.near = 0.02; v.camera.updateProjectionMatrix(); v.controls.update();
    for (let i = 0; i < 6; i++) { v.render(); await new Promise((res) => setTimeout(res, 400)); }
    const r = v.canvas.getBoundingClientRect(), p = v.camera.position.clone().set(...t).project(v.camera);
    const model = apply4(P.F, ...target).map((n) => n * 1000);
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, z: model[2] };
  }, { target, from });
  const pickOn = async (target, from) => {
    const at = await look(target, from);
    await page.evaluate(() => { window.ccScanBim.state.pick3d = null; });
    await page.mouse.click(at.x, at.y);
    await page.waitForFunction(() => window.ccScanBim.state.pick3d, null, { timeout: 30000 }).catch(() => {});
    return { at, c: await page.evaluate(() => window.ccScanBim.state.pick3d) };
  };
  const Z = (m) => (Z0 + m) / 1000;
  await page.click('[data-sb="pick3d"]');
  ok(await page.evaluate(() => window.ccScanBim.state.picking && document.querySelector('[data-canvas]').style.cursor === 'crosshair'), 'Pick a level in 3D: a cross over the view');
  let r = await pickOn([2.0, 2.5, Z(3000)], [2.0, 1.6, Z(4600)]);
  ok(r.c && !r.c.why && Math.abs(r.c.z - r.at.z) < 5 && r.c.there, 'upper floor: ' + (r.c?.z?.toFixed(1)) + ' mm against ' + r.at.z.toFixed(1) + ', level there: ' + r.c?.there, r.c);
  ok(await page.locator('[data-sb="pickadd"]').count() === 0, 'nothing to add where a level is');
  await page.screenshot({ path: path.join(SHOTS, '11-pick-floor.png') });
  r = await pickOn([2.0, 2.5, Z(5700)], [2.0, 1.6, Z(4200)]);
  ok(r.c && !r.c.why && Math.abs(r.c.z - r.at.z) < 5 && !r.c.there, 'upper ceiling: no level there ' + r.c?.z?.toFixed(1) + ' against ' + r.at.z.toFixed(1), r.c);
  await page.check('[data-sb-side="ceiling"]');
  await page.waitForFunction(() => window.ccScanBim.state.pick3d?.side === 'ceiling', null, { timeout: 10000 });
  const nameShown = await page.textContent('[data-sb-pickname]');
  await page.screenshot({ path: path.join(SHOTS, '12-pick-ceiling.png') });
  const n0 = (await model()).levels.length;
  await page.click('[data-sb="pickadd"]');
  await page.waitForFunction(() => /Added the level/.test(document.querySelector('[data-sb-message]')?.textContent || ''), null, { timeout: 30000 });
  let now = await model();
  const got = now.levels.find((l) => Math.abs(l.z - r.at.z) < 5);
  ok(now.levels.length === n0 + 1 && got && / ceiling/.test(got.name) && nameShown.includes(got.name), 'Add makes the level ' + got?.name + ' at ' + got?.z);
  ok(await page.evaluate(() => window.ccScanBim.state.picking), 'the tool stays for the next pick');
  await page.evaluate(() => document.querySelector('[data-undo]').click()); await page.waitForTimeout(1500);
  ok((await model()).levels.length === n0, 'ONE undo removes it');
  r = await pickOn([2.0, 5.0, Z(4500)], [2.0, 3.0, Z(4500)]);
  ok(r.c && /wall or another upright/.test(r.c.why || ''), 'a wall is refused: ' + r.c?.why, r.c);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !window.ccScanBim.state.picking && !document.querySelector('[data-canvas]').viewer.measuring && !document.querySelector('[data-sb-pickcard]')), 'Escape leaves');

  // ---- add the ceiling level for good, save as IFC, reopen
  await page.click('[data-sb="pick3d"]');
  r = await pickOn([2.0, 2.5, Z(5700)], [2.0, 1.6, Z(4200)]);
  await page.check('[data-sb-side="ceiling"]');
  await page.click('[data-sb="pickadd"]');
  await page.waitForFunction(() => /Added the level/.test(document.querySelector('[data-sb-message]')?.textContent || ''), null, { timeout: 30000 });
  await page.keyboard.press('Escape');
  const want = (await model()).levels;
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1500);
  await page.getByText('Properties and library', { exact: true }).last().click();
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.ccScanBim.startPick(); window.ccScanBim.state.pick3d = { z: 12345.6, side: 'floor', name: 'Level 12' }; window.ccScanBim.render(); });
  const wide = await page.evaluate(() => { const c = document.querySelector('[data-sb-pickcard]'), root = document.querySelector('[data-sb-root]'); return { card: c && [c.scrollWidth, c.clientWidth], root: [root.scrollWidth, root.clientWidth] }; });
  ok(wide.card && wide.card[1] > 200 && wide.card[0] <= wide.card[1] + 1 && wide.root[0] <= wide.root[1] + 1, 'phone width: the card does not scroll sideways', wide);
  await page.evaluate(() => document.querySelector('[data-sb-pickcard]')?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, '13-phone.png') });
  await page.evaluate(() => window.ccScanBim.stopPick());
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(1000);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const saved = path.join(TMP, 'saved.ifc'); await dl.saveAs(saved);
  await page.close();
  await ctx.close();
  const storeysInFile = (fs.readFileSync(saved, 'utf8').match(/IFCBUILDINGSTOREY\(/g) || []).length;
  ok(storeysInFile === want.length, 'the saved IFC holds ' + storeysInFile + ' storeys');
  ({ ctx, page } = await open({ addon: false, file: saved }));
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.ccAddons.loader.setEnabled('scanbim', true));
  await page.waitForFunction(() => !!window.ccScanBim, null, { timeout: 30000 });
  const back = (await model0(page)).levels;
  ok(want.every((w) => back.some((l) => l.name === w.name && Math.abs(l.z - w.z) <= 1)), 'saved as IFC and reopened: the levels are there (' + back.map((l) => l.name).join(', ') + ')', { want, back });
  await ctx.close();
  }
} catch (e) { fail++; console.log('  FAIL exception: ' + String(e.stack || e).slice(0, 1200)); }
finally { await browser.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
// the site's own rate limit answering many test runs at once is not the app's error
const real = problems.filter((p) => !/status of 429/.test(p));
if (real.length) { fail++; console.log('  FAIL console problems:\n' + real.slice(0, 8).join('\n')); } else { pass++; console.log('  ok   no console errors'); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;

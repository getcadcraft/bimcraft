#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-export.mjs — MW.1622 in the lab: one family size saved as GLB / STEP from the card and by the assistant tools,
 * and the files opened in the ModelCraft and PartCraft lab builds.
 *   FAMX_DIR=<fixtures> node tools/bimcraft-test/browser-family-export.mjs [--shots <dir>] [--only bim,mc,pc]
 *   (on a loaded server run the parts one at a time; mc and pc read the files bim saved in --shots)
 * The fixtures (model.ifc: a table family of two sizes and a window family with a cut) are written by
 *   FAMX_OUT=<fixtures> node bin/test-bimcraft.mjs --families --only export
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const DIR = process.env.FAMX_DIR;
if (!DIR || !fs.existsSync(path.join(DIR, 'model.ifc'))) { console.log('Set FAMX_DIR to the fixtures (see the head of this file).'); process.exit(2); }
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : DIR;
fs.mkdirSync(SHOTS, { recursive: true });
const oi = process.argv.indexOf('--only');
const want = (k) => oi < 0 || process.argv[oi + 1].split(',').includes(k);
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const adminPhp = path.join(REPO, 'tools/cadcraft-test/admin.php');
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'session', 'famx'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
const open = async (app) => {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push(app + ' console: ' + m.text() + ' ' + (m.location().url || '')); });
  page.on('pageerror', (e) => problems.push(app + ' pageerror: ' + e.message));
  await page.goto(BASE + '/lab/' + app + '?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  return page;
};
const solids = (b) => (b.toString('latin1').match(/MANIFOLD_SOLID_BREP\('/g) || []).length;
const glbJson = (b) => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
const files = {};
let page = null;
try {
  if (want('bim')) {
  console.log('== BimCraft: the family card');
  page = await open('bimcraft');
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 120000 });
  await page.click('[data-empty] [data-new]', { timeout: 120000 });
  await page.waitForSelector('dialog.bc-new', { timeout: 60000 });
  await page.fill('[data-new-name]', 'Families');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 120000 });
  await settled();
  for (const name of ['table.ccfamily.json', 'window.ccfamily.json']) {
    if (!(await page.$('[data-res-tools][open]'))) await page.click('[data-res-tools] > summary');
    await page.click('[data-fam-list]');
    await page.waitForSelector('[data-famlist-dialog][open]', { timeout: 60000 });
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 60000 }), page.click('[data-famlist-file]')]);
    await fc.setFiles({ name, mimeType: 'application/octet-stream', buffer: fs.readFileSync(path.join(DIR, name)) });
    await page.waitForFunction(() => /families opened|family opened/i.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
    await settled();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  }
  const all = await page.evaluate(() => window.bimcraftFamilies.state.fams.map((f) => [f.name, f.key, f.sizes.map((z) => z.name)]));
  console.log('     ' + JSON.stringify(all).slice(0, 500));
  const key = { table: all.find((x) => x[0] === 'Test table')?.[1], win: all.find((x) => x[0] === 'Test window')?.[1] };
  const openFam = async (k) => { await page.evaluate((x) => window.bimcraftFamilies.api.openFamily(x), k); await page.waitForSelector('[data-fam-dialog="' + k + '"][open]', { timeout: 30000 }); };
  const download = async (fn) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) }; };
  const save = async (k, size, fmt) => {
    await openFam(k);
    const f = await download(() => page.click(`[data-fam-dialog="${k}"] [data-fam-sizes] tbody tr:has(td:text-is("${size}")) [data-fam-${fmt}]`));
    fs.writeFileSync(path.join(SHOTS, f.name), f.bytes); files[f.name] = f.bytes;
    return f;
  };
  await openFam(key.table);
  ok(await page.$$eval('[data-fam-sizes] [data-fam-glb]', (n) => n.length) === 2 && await page.$$eval('[data-fam-sizes] [data-fam-step]', (n) => n.length) === 2, 'two buttons, GLB and STEP, on each of the two size rows');
  ok(/flat faces/.test(await page.textContent('[data-fam-exportnote]')), 'the line under the sizes says the STEP is made of flat faces', await page.textContent('[data-fam-exportnote]'));
  await page.screenshot({ path: path.join(SHOTS, 'card.png') });
  await page.keyboard.press('Escape');
  let f = await save(key.table, 'Large', 'glb');
  const j = glbJson(f.bytes);
  ok(f.name === 'Test table Large.glb' && j.nodes.length === 1 && j.nodes[0].name === 'Test table Large' && j.materials.length === 2, 'GLB of Large: ' + f.name + ', one named node, two materials', JSON.stringify([f.name, j.nodes, j.materials?.length]));
  ok(/Saved Test table Large\.glb/.test(await page.textContent('[data-status]')), 'the status line says it was saved');
  await page.keyboard.press('Escape');
  f = await save(key.table, 'Large', 'step');
  ok(f.name === 'Test table Large.step' && solids(f.bytes) === 5, 'STEP of Large: ' + f.name + ', 5 closed bodies', JSON.stringify([f.name, solids(f.bytes)]));
  await page.keyboard.press('Escape');
  f = await save(key.win, '900 x 1200', 'glb');
  await page.keyboard.press('Escape');
  const g = await save(key.win, '900 x 1200', 'step');
  ok(solids(g.bytes) === 1 && glbJson(f.bytes).nodes.length === 1, 'the window family with a cut: GLB and STEP, one body (no wall)', JSON.stringify([solids(g.bytes)]));
  await page.keyboard.press('Escape');

  console.log('== assistant tools (window.bimcraftControl)');
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read', 'edit', 'export'] }));
  let id = 0;
  const call = (name, args) => page.evaluate(async ([n, a, i]) => (await window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: 'tools/call', params: { name: n, arguments: a } }, 'famx', { name: 'Test assistant', version: '1' })), [name, args, ++id]);
  const list = await call('families_list', {});
  const txt = JSON.stringify(list.result);
  ok(!list.error && /Test table/.test(txt) && /Test window/.test(txt) && /Small/.test(txt) && /Large/.test(txt), 'families_list names both families and the table\'s sizes', txt.slice(0, 300));
  let res = null;
  const small = await download(async () => { res = await call('family_export', { family: 'Test table', size: 'Small', format: 'glb' }); });
  ok(small.name === 'Test table Small.glb' && !res.result.isError, 'family_export writes the smaller table: ' + small.name, JSON.stringify(res.result).slice(0, 300));
  const bad = await call('family_export', { family: 'Test table', size: 'Huge', format: 'step' });
  ok(bad.result?.isError && /Small/.test(JSON.stringify(bad.result)) && /Large/.test(JSON.stringify(bad.result)), 'a wrong size name lists the sizes', JSON.stringify(bad).slice(0, 300));
  await page.close();

  }
  if (want('mc')) {
  console.log('== ModelCraft lab opens the GLB');
  page = await open('modelcraft');
  await page.waitForFunction(() => window.modelcraft && window.modelcraft.model);
  await page.setInputFiles('[data-file-import]', path.join(SHOTS, 'Test table Large.glb'));
  await page.waitForFunction(() => [...window.modelcraft.model.defs.values()].some((d) => d.mesh?.faceCount), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const mc = await page.evaluate(async () => {
    const m = window.modelcraft.model, json = m.toJSON ? m.toJSON() : null;
    let faces = 0, meshes = 0;
    for (const d of m.defs.values()) { if (d.mesh) { meshes++; faces += d.mesh.faceCount; } }
    const bb = m.bbox();
    const paints = new Set();
    for (const d of m.defs.values()) if (d.mesh) for (const p of (d.mesh.paints?.values ? d.mesh.paints.values() : d.mesh.paints || [])) paints.add(JSON.stringify(p));
    const mats = [...paints].filter((p) => p && p !== 'null');
    return { units: m.units, names: [...m.defs.values()].map((d) => d.name), meshes, faces, lo: [...bb.min], hi: [...bb.max], mats, keys: Object.keys(m) };
  });
  console.log('     ' + JSON.stringify(mc).slice(0, 1200));
  await page.screenshot({ path: path.join(SHOTS, 'modelcraft.png') });
  const ext = mc.hi.map((v, i) => v - mc.lo[i]).sort((a, b) => b - a), k = ext[0] / 1600;
  ok(mc.names.includes('Test table Large') && mc.faces === 60, 'ModelCraft: named "Test table Large", 60 faces', JSON.stringify([mc.names, mc.faces]));
  ok(Math.abs(ext[1] / k - 900) < 0.5 && Math.abs(ext[2] / k - 750) < 0.5 && [1, 1 / 25.4, 0.001].some((u) => Math.abs(k - u) < u * 0.001), 'ModelCraft: 1600 x 900 x 750 mm (' + k.toFixed(6) + ' model units a mm)', JSON.stringify(ext));
  ok(mc.lo.some((v) => Math.abs(v) < 1e-6), 'ModelCraft: it stands on the ground', JSON.stringify([mc.lo, mc.hi]));
  await page.close();

  }
  if (want('pc')) {
  console.log('== PartCraft lab opens the STEP');
  for (const [name, bodies, want] of [['Test table Large.step', 5, [1600, 750, 900]], ['Test window 900 x 1200.step', 1, [900, 1200, 120]]]   /* PartCraft keeps Y up: width, height, depth */) {
    page = await open('partcraft');
    await page.waitForFunction(() => window.partcraft);
    const dlg = 'dialog.pc-dialog[open]';
    await page.setInputFiles('[data-file]', path.join(SHOTS, name));
    await page.waitForSelector(`${dlg} [data-mesh-import], ${dlg} [data-step-open-as]`, { timeout: 90000 });
    await page.waitForFunction(() => { const b = document.querySelector('dialog.pc-dialog[open] button[data-key="new"]'); return b && !b.disabled; }, null, { timeout: 90000 });
    await page.click(`${dlg} button[data-key="new"]`);
    await page.waitForFunction(() => window.partcraft.part?.features?.some((x) => x.type === 'import') && window.partcraft.regen?.mesh?.indices?.length, null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    const pc = await page.evaluate(() => {
      const r = window.partcraft.regen, P = r.mesh.positions, lo = [1e12, 1e12, 1e12], hi = [-1e12, -1e12, -1e12];
      for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i + c]); hi[c] = Math.max(hi[c], P[i + c]); }
      return { bodies: (r.bodies || []).length, size: hi.map((v, c) => +(v - lo[c]).toFixed(2)), ymin: +lo[1].toFixed(2), errors: (r.errors || []).length ?? 0 };
    });
    await page.screenshot({ path: path.join(SHOTS, 'partcraft-' + bodies + '.png') });
    ok(pc.bodies === bodies && pc.size.every((v, i) => Math.abs(v - want[i]) < 0.1) && Math.abs(pc.ymin) < 0.1, name + ' in PartCraft: ' + bodies + ' bodies, ' + want.join(' x ') + ' mm (width, height, depth), standing on the ground', JSON.stringify(pc));
    await page.close();
  }
  }
} catch (e) {
  fail++;
  console.log('  FAIL ' + (e.stack || e.message || e));
  if (page) await page.screenshot({ path: path.join(SHOTS, 'zz-failure.png') }).catch(() => {});
} finally {
  await browser.close();
  try { execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'down', 'famx']); } catch (e) { /* the session ends anyway */ }
}
const real = problems.filter((p) => !/favicon|ResizeObserver loop/.test(p));
ok(!real.length, 'no console errors', real.slice(0, 4).join(' | '));
console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

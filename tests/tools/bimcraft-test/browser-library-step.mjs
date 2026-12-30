#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-library-step.mjs — MW.1626 in the lab, headless: STEP parts read into Library items under the card with Stop, placed at
 * true size with their colors, kept in My objects, a large one thinned and stopped, GLB / OBJ as before.
 *   node tools/bimcraft-test/browser-library-step.mjs [--shots <dir>] [--part abecdf]      (as root)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bigStep } from './library-big-step.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const IFC = '/var/www/CADCRAFT/testfiles/samples/Ifc4_SampleHouse.ifc';
const FIX = (f) => path.join(REPO, 'fixtures/step', f);
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
const PARTS = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'abc';   // each part fits a short time limit on a loaded server
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const php = (...a) => JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', ...a], { encoding: 'utf8' }));

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1626-'));
fs.copyFileSync(FIX('plate.step'), path.join(TMP, 'renamed.ifc'));
fs.writeFileSync(path.join(TMP, 'cube.obj'), 'v 0 0 0\nv 300 0 0\nv 300 200 0\nv 0 200 0\nv 0 0 100\nv 300 0 100\nv 300 200 100\nv 0 200 100\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n');
{
  const tri = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), ix = new Uint16Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]);
  const bin = Buffer.concat([Buffer.from(tri.buffer), Buffer.from(ix.buffer)]);
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 24 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 12, type: 'SCALAR' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }] }));
  const j = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
  const head = (a, b) => { const h = Buffer.alloc(8); h.writeUInt32LE(a, 0); h.writeUInt32LE(b, 4); return h; };
  const body = Buffer.concat([head(j.length, 0x4e4f534a), j, head(bin.length, 0x004e4942), bin]);
  const top = Buffer.alloc(12); top.writeUInt32LE(0x46546c67, 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(12 + body.length, 8);
  fs.writeFileSync(path.join(TMP, 'tet.glb'), Buffer.concat([top, body]));
}

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const admin = php(path.join(REPO, 'tools/markupcraft-test/admin.php'), 'up');
const tok = php(path.join(REPO, 'tools/bimcraft-test/my-objects-helper.php'), 'token');

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript((t) => { try { if (location.pathname.startsWith('/lab/')) { sessionStorage.setItem('bimcraft.library.token', JSON.stringify({ token: t, expires_at: null })); } } catch { /* another origin */ } }, tok.token);
// This server's API names its files on lab.getcadcraft.com (its own base address); the page here is getcadcraft.com, so those are answered from this machine
await ctx.route('https://lab.getcadcraft.com/**', async (route) => {
  const req = route.request(), u = new URL(req.url());
  const cors = { 'access-control-allow-origin': BASE, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const auth = (await req.allHeaders()).authorization;
  const r = await new Promise((resolve, reject) => https.get({ host: '127.0.0.1', servername: 'getcadcraft.com', path: u.pathname + u.search, rejectUnauthorized: false, headers: { Host: 'getcadcraft.com', ...(auth ? { Authorization: auth } : {}) } }, (res) => {
    const parts = []; res.on('data', (d) => parts.push(d)); res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(parts) }));
  }).on('error', reject));
  return route.fulfill({ status: r.status, body: r.body, headers: { ...cors, 'content-type': r.type || 'application/json' } });
});
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const waitStatus = (re, timeout = 90000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const status = () => page.textContent('[data-status]');

const openApp = async (model = true) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 90000 });
  // the 3D viewer, for measuring what was placed: the same module the app loaded
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/viewer3d\.js(\?|$)/.test(n)) || '/assets/apps/bimcraft/dev/viewer3d.js';   // the list holds only the first few hundred files
    const { Viewer3D } = await import(url);
    const r = Viewer3D.prototype.render;
    Viewer3D.prototype.render = function (...a) { window.__v = this; return r.apply(this, a); };
  });
  if (!model) { await page.click('[data-rtab="library"]'); return; }
  await page.setInputFiles('[data-file]', IFC);
  await waitStatus(/Opened|Ifc4_SampleHouse/);
  await page.waitForFunction(() => !!window.__v);
  await page.click('[data-rtab="library"]');
};
const filesSource = async () => { if (await page.$('.bc-lib-detail .bc-linkbtn')) await page.click('.bc-lib-detail .bc-linkbtn'); await page.click('.bc-lib-src:has-text("Files")'); };
const pick = async (...files) => { await filesSource(); await page.setInputFiles('[data-lib-file]', files); };
/** Place the open detail's item at x,y and give the size (mm) of what was placed, from the 3D view. */
const place = async (xy, name) => {
  await page.click('[data-lib-place]');
  await page.fill('[data-place-xy]', xy);
  await page.press('[data-place-xy]', 'Enter');
  await page.waitForSelector('dialog.bc-dialog [data-ask-number]');
  await page.keyboard.press('Enter');
  await waitStatus(new RegExp('^Placed ' + name));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    const v = window.__v, keys = [...v.selection];
    if (!keys.length) return null;
    // a placed Library item is drawn as a copy (instanced) or as triangles of a merged mesh: both are measured from what is drawn
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], colors = new Set();
    const add = (x, y, z, M) => { const e = M.elements, p = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } };
    const mul = (a, b) => { const o = a.clone(); return o.multiply(b); };
    for (const m of v.drawn()) {
      m.updateWorldMatrix(true, false);
      const g = m.geometry, P = g.attributes.position, ix = g.index, C = g.attributes.color;
      const mats = [m.material].flat();
      const corner = (i, M) => add(P.getX(i), P.getY(i), P.getZ(i), M);
      if (m.userData.keys) {
        m.userData.keys.forEach((k, n) => {
          if (!keys.includes(k)) return;
          const local = m.matrix.clone(); m.getMatrixAt(n, local);
          const M = mul(m.matrixWorld, local);
          const count = ix ? ix.count : P.count;
          for (let i = 0; i < count; i++) { const v0 = ix ? ix.getX(i) : i; corner(v0, M); if (C) colors.add([C.getX(v0), C.getY(v0), C.getZ(v0)].map((x) => x.toFixed(2)).join()); }
          if (m.instanceColor) { const a = m.instanceColor.array; colors.add('i ' + [a[n * 3], a[n * 3 + 1], a[n * 3 + 2]].map((x) => x.toFixed(2)).join()); }
          if (!C) for (const mt of mats) if (mt.color) colors.add('#' + mt.color.getHexString());
        });
      } else if (m.userData.triIds) {
        const ids = m.userData.triIds;
        for (let f = 0; f < ids.length; f++) {
          if (!keys.includes(ids[f])) continue;
          for (let c = 0; c < 3; c++) { const i = ix ? ix.getX(f * 3 + c) : f * 3 + c; corner(i, m.matrixWorld); if (C && !c) colors.add([C.getX(i), C.getY(i), C.getZ(i)].map((x) => x.toFixed(2)).join()); }
          if (!C) for (const mt of mats) if (mt.color) colors.add('#' + mt.color.getHexString());
        }
      }
    }
    return { n: keys.length, size: lo[0] < Infinity ? [0, 1, 2].map((k) => Math.round((hi[k] - lo[k]) * 10000) / 10) : null, colors: [...colors].slice(0, 8) };
  });
};
/** Remove the objects this test kept (also any a cut-off run left behind). */
const dropKept = () => page.evaluate(async (t) => {
  const h = { Authorization: 'Bearer ' + t };
  const items = (await (await fetch('/api/v1/library/my-items?q=assembly-colored', { headers: h })).json()).data.items || [];
  for (const x of items) if (/^assembly-colored/.test(x.name)) await fetch('/api/v1/library/my-items?uuid=' + encodeURIComponent(x.uuid), { method: 'DELETE', headers: h });
  return items.length;
}, tok.token);
const openCard = async (name) => { await page.click(`.bc-lib-card:has-text("${name}")`); await page.waitForSelector('[data-lib-place]'); };

try {
  await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' });
  await page.fill('input[name="email"]', admin.email);
  await page.fill('input[name="password"]', admin.password);
  await Promise.all([page.waitForNavigation(), page.click('form button[type="submit"]')]);
  await openApp(!PARTS.includes('f'));
  let got;

  if (PARTS.includes('a')) {
  console.log('== A STEP part (a plate with holes, 100 x 60 x 10 mm)');
  await filesSource();
  ok(/STEP/.test(await page.textContent('.bc-lib-files')), 'the Files source says it reads STEP');
  ok((await page.getAttribute('[data-lib-file]', 'accept')).includes('.step'), 'the picker takes .step and .stp');
  await pick(FIX('plate.step'));
  await waitStatus(/Read plate\.step: 1 item/);
  ok((await page.$$('.bc-lib-card')).length === 1 && !!(await page.$('.bc-lib-card img')), 'one item with a preview');
  await openCard('plate');
  await shot(page, '01-plate-detail');
  got = await place('2000, 1500', 'plate');
  ok(got && got.size && Math.abs(got.size[0] - 100) < 0.6 && Math.abs(got.size[2] - 60) < 0.6 && Math.abs(got.size[1] - 10) < 0.6, 'placed at true size (3D, mm x / up / z): ' + JSON.stringify(got));
  await shot(page, '02-plate-placed');

  console.log('== An assembly of colored solids');
  await page.click('[data-rtab="library"]');
  await pick(FIX('assembly-colored.step'));
  await waitStatus(/Read assembly-colored\.step: 1 item/);
  await openCard('assembly-colored');
  ok(/3 solids/.test(await page.textContent('.bc-lib-detail')), 'the note says the 3 solids were joined');
  got = await place('3000, 1500', 'assembly-colored');
  ok(got && got.size && Math.abs(got.size[0] - 100) < 0.6 && Math.abs(got.size[1] - 40) < 0.6, 'assembly placed at true size: ' + JSON.stringify(got?.size));
  ok(got && got.colors.length >= 2, 'it shows its colors in 3D: ' + JSON.stringify(got?.colors));
  await shot(page, '03-colored-placed');

  }
  if (PARTS.includes('b')) {
  console.log('== Keep in My objects');
  await page.click('[data-rtab="library"]');
  await dropKept();
  await pick(FIX('assembly-colored.step'));
  await waitStatus(/Read assembly-colored\.step: 1 item/);
  await openCard('assembly-colored');
  await page.click('[data-lib-keep]');
  await waitStatus(/Kept 1 object in My objects|not|could/i);
  ok(/Kept 1 object/.test(await status()), 'kept: ' + await status());
  }
  if (PARTS.includes('e')) {
  console.log('== A freshly loaded page: place it again from My objects');   // the page was loaded anew above (run part e on its own)
  await page.click('[data-rtab="library"]');
  await page.click('.bc-lib-src:has-text("My objects")');
  await page.waitForSelector('.bc-lib-card:has-text("assembly-colored")');
  await shot(page, '03b-my-objects');
  await page.click('.bc-lib-card:has-text("assembly-colored") >> nth=0', { timeout: 30000 });
  await page.waitForSelector('[data-lib-place]');
  got = await place('2000, 1500', 'assembly-colored');
  ok(got && got.size && Math.abs(got.size[0] - 100) < 0.6 && got.colors.length >= 2, 'placed again from My objects, with colors: ' + JSON.stringify(got));
  await dropKept();
  }
  if (PARTS.includes('c')) {
  console.log('== A GLB and an OBJ');
  await pick(path.join(TMP, 'tet.glb'), path.join(TMP, 'cube.obj'));
  const asked = await page.waitForSelector('dialog[open]', { timeout: 6000 }).catch(() => null);
  if (asked) { await shot(page, '04-obj-units'); await page.click('dialog[open] button:has-text("Import"), dialog[open] button:has-text("OK"), dialog[open] button[type="submit"], dialog[open] .btn-cc >> nth=0'); }
  await waitStatus(/Read 2 file/);
  ok((await page.$$('.bc-lib-card')).length === 2, 'GLB and OBJ → 2 items (units asked before the card: ' + !!asked + ')');

  console.log('== A STEP renamed to .ifc is still IFC');
  const before = (await page.$$eval('.bc-lib-card', (c) => c.map((x) => x.textContent))).join('|');
  await pick(path.join(TMP, 'renamed.ifc'));
  await page.waitForTimeout(6000);
  const after = (await page.$$eval('.bc-lib-card', (c) => c.map((x) => x.textContent))).join('|');
  ok(!/renamed/.test(after), 'renamed.ifc: no STEP item (status: ' + (await status()).slice(0, 120) + ')');
  problems.length = problems.filter((p) => !/renamed|IFC|ifc/i.test(p)).length;

  }
  if (PARTS.includes('d')) {
    console.log('== A large STEP');
    const big = bigStep({ stacks: 205, slices: 500 });
    const file = path.join(TMP, 'ball.step');
    fs.writeFileSync(file, big.bytes);
    console.log(`  ${big.triangles} triangles, ${(big.bytes.length / 1048576).toFixed(1)} MB`);
    const t0 = Date.now();
    await pick(file);
    await page.waitForSelector('.shell-busy');
    const seen = new Set();
    let shotCard = false;
    while (!/Read ball\.step/.test(await status()) && Date.now() - t0 < 200000) {
      const c = await page.evaluate(() => { const card = document.querySelector('.shell-busy'); return card && { stage: card.querySelector('.shell-busy-stage')?.textContent, now: card.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow') }; });
      if (c) { seen.add(c.stage); if (!shotCard && Number(c.now) > 20) { shotCard = true; await shot(page, '05-big-card'); } }
      await page.waitForTimeout(700);
    }
    console.log(`  read in ${((Date.now() - t0) / 1000).toFixed(0)} s; stages seen: ${[...seen].join(' / ')}`);
    ok(seen.size >= 2 && shotCard, 'the card showed stages and a filling bar');
    await openCard('ball');
    const detail = await page.textContent('.bc-lib-detail');
    ok(/Thinned to fit the Library: [\d,]+ of [\d,]+ triangles/.test(detail), 'the note says it was thinned: ' + (detail.match(/Thinned[^.]*\./) || [''])[0]);
    got = await place('6000, 1500', 'ball');
    ok(got && got.size && Math.abs(got.size[1] - 1000) < 5, 'the large item places: ' + JSON.stringify(got?.size));

  }
  if (PARTS.includes('f')) {
    console.log('== Stop at half (a large STEP, over 200,000 triangles; the list holds the plate first)');
    const file = path.join(TMP, 'ball.step');
    fs.writeFileSync(file, bigStep({ stacks: 205, slices: 500 }).bytes);
    await pick(FIX('plate.step'));
    await waitStatus(/Read plate\.step: 1 item/);
    const list = (await page.$$eval('.bc-lib-card', (c) => c.map((x) => x.textContent))).join('|');
    await pick(file);
    await page.waitForFunction(() => Number(document.querySelector('.shell-busy [role="progressbar"]')?.getAttribute('aria-valuenow') || 0) >= 40, null, { timeout: 120000 });
    await page.click('.shell-busy [data-shell-busy-stop], .shell-busy .shell-busy-stop');
    await page.waitForSelector('.shell-busy', { state: 'detached', timeout: 20000 });
    await page.waitForTimeout(4000);
    ok((await page.$$eval('.bc-lib-card', (c) => c.map((x) => x.textContent))).join('|') === list, 'stopped: the card closed and the list is as before');
    // and at once after the start
    await pick(file);
    await page.waitForSelector('.shell-busy');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.shell-busy', { state: 'detached', timeout: 20000 });
    await page.waitForTimeout(2000);
    ok((await page.$$eval('.bc-lib-card', (c) => c.map((x) => x.textContent))).join('|') === list, 'Esc at once: the list is as before');
  }
  for (let i = problems.length - 1; i >= 0; i--) if (/status of 429/.test(problems[i])) problems.splice(i, 1);   // the server's rate limit on repeated runs
  ok(!problems.length, 'no console errors ' + problems.join(' | ').slice(0, 600));
} catch (e) {
  fail++; console.log('  FAIL ' + e.message.split('\n').slice(0, 6).join('\n'));
  await shot(page, '99-failure');
  console.log('  status: ' + await status().catch(() => '?'), problems.join(' | ').slice(0, 600));
} finally {
  await browser.close();
  try { php(path.join(REPO, 'tools/markupcraft-test/admin.php'), 'down'); } catch { /* the helper has no down */ }
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

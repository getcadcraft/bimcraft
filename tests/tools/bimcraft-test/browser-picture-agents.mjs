#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-picture-agents.mjs — MW.1607 in the real page, /lab/bimcraft, headless: picture_place through the page's scripting bridge
 * (window.bimcraftControl), with a stand-in desktop bridge for files by path (what Studio gives). Scale by dpi and by two points,
 * anchor, turn, a picture brought down to the limits, a PDF page drawn on a canvas, dry run and preview that change nothing, one Undo,
 * refusals in words, and a plain browser tab that says it cannot read paths.
 *   timeout 300 node tools/bimcraft-test/browser-picture-agents.mjs [--main | --see] [--shots dir]   (--see: the drawn picture and a plain tab; on a loaded server run --main and --see apart)   (root: a test admin session)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const shotsArg = process.argv.indexOf('--shots'), SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : null;
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 400) + ')' : '')); } };
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'mw1607'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
let page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const throttled = new Set();
page.on('response', (r) => { if (r.status() === 429) throttled.add(r.url()); });
ctx.on('response', (r) => { if (r.status() >= 400) console.log('  http ' + r.status() + ' ' + r.url()); });
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'my-script'), [method, params, ++id]);
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

const BRIDGE = () => {
  const files = new Map();
  window.__desk = { files };
  window.cadcraftDesktop = {
    version: 1,
    async openDialog() { return null; }, async saveDialog() { return null; },
    async readFile(p) { if (!files.has(p)) throw new Error('not found'); return files.get(p); },
    async writeFile(p, b) { files.set(p, b); }, async stat(p) { return files.has(p) ? { size: files.get(p).length, mtime: 1 } : null; },
    async launchFiles() { return []; }, onOpenFiles() {},
  };
};
const settings = () => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cadcraft.assistants.bimcraft', JSON.stringify({ enabled: true, groups: ['read', 'edit'], folders: ['/home/u/Jobs'] })); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'], folders: ['/home/u/Jobs'] } })); };
const start = async () => {
  console.log('  .. load');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });
  await page.evaluate(settings);
  await page.reload({ waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 }); console.log('  .. reloaded', await page.evaluate(() => Object.keys(window).filter((k) => /^bimcraft/.test(k)).join(' ')));
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Picture agents'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await page.evaluate(() => window.bimcraftControl.configure({ folders: ['/home/u/Jobs'] }));
};
/** Test files made in the page: PNGs with two marks 1000 px apart, and an A3 one-picture PDF. */
const makeFiles = () => page.evaluate(async () => {
  const blobBytes = async (c, type) => new Uint8Array(await (await new Promise((r) => c.toBlob(r, type, 0.9))).arrayBuffer());
  const draw = (w, h) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#000'; g.lineWidth = 6; g.strokeRect(20, 20, w - 40, h - 40);
    for (const x of [500, 1500]) { g.beginPath(); g.moveTo(x - 60, 500); g.lineTo(x + 60, 500); g.moveTo(x, 440); g.lineTo(x, 560); g.stroke(); }
    return c;
  };
  const f = window.__desk.files;
  f.set('/home/u/Jobs/plan.png', await blobBytes(draw(2000, 1000), 'image/png'));
  f.set('/home/u/Jobs/big.png', await blobBytes(draw(6000, 3000), 'image/png'));
  const jpg = await blobBytes(draw(1754, 1240), 'image/jpeg');
  const enc = (s) => new TextEncoder().encode(s), parts = [], offs = [];
  let len = 0;
  const push = (b) => { parts.push(b); len += b.length; };
  const content = 'q 1190.551 0 0 841.89 0 0 cm /Im0 Do Q';
  push(enc('%PDF-1.5\n'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1190.551 841.89] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  objs.forEach((o, i) => { offs.push(len); push(enc(`${i + 1} 0 obj\n${o}\nendobj\n`)); });
  offs.push(len); push(enc(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width 1754 /Height 1240 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`)); push(jpg); push(enc('\nendstream\nendobj\n'));
  const xref = len;
  push(enc(`xref\n0 6\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const pdf = new Uint8Array(len); let at = 0; for (const p of parts) { pdf.set(p, at); at += p.length; }
  f.set('/home/u/Jobs/scan.pdf', pdf);
  f.set('/home/u/Jobs/fake.png', enc('just some text, not a picture at all'));
});
const describe = async () => (await call('model_describe', {})).structuredContent;
const place = async (a) => { const r = await call('picture_place', a); await settled(); return r.isError ? { error: r.content?.[0]?.text || 'error' } : r.structuredContent; };
const count = async () => ((await describe()).pictures || []).length;

const PART = process.argv.includes('--see') ? 'see' : process.argv.includes('--main') ? 'main' : 'all';
async function tab() {
  const J = '/home/u/Jobs/';
  console.log('== a plain browser tab');
  const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await c2.addCookies(await ctx.cookies());
  const p2 = await c2.newPage();
  p2.on('pageerror', (e) => problems.push('tab pageerror: ' + e.message));
  const main = page; page = p2;
  await start();
  const x = await place({ path: J + 'plan.png', at: [0, 0], scale: 100, dpi: 254 });
  ok(/Picture background/.test(x.error || ''), 'without Studio the tool says it cannot read paths', x);
  page = main;
}
await ctx.addInitScript(BRIDGE);
try {
  await start();
  await makeFiles();
  const tl = (await rpc('tools/list', {})).result.tools.map((t) => t.name);
  ok(tl.includes('picture_place'), 'tools/list has picture_place');
  const levels = (await describe()).levels, L2 = levels[1].name, J = '/home/u/Jobs/';

  if (PART === 'see') {
    console.log('== seen on the plan');
    const s = await place({ path: J + 'plan.png', at: [0, 0], scale: 50, dpi: 254 });
    ok(s.width_mm === 10000, 'placed on the level shown', s);
    await page.waitForTimeout(2500); await shot('mw1607-seen');
    const painted = await page.evaluate(() => { let n = 0; for (const c of document.querySelectorAll('[data-plan-wrap] canvas')) { try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 255 && d[i + 2] === 255 && d[i + 3] === 255) n++; } catch (e) { /* not 2d */ } } return n; });
    ok(painted > 500, 'white picture pixels are painted on the plan', painted);
    await tab();
    throw Object.assign(new Error('done'), { done: true });
  }
  console.log('== scale with dpi');
  let r = await place({ path: J + 'plan.png', level: L2, at: [4000, 3000], scale: 100, dpi: 254 });
  ok(r.mm_per_px === 10 && r.width_mm === 20000 && r.height_mm === 10000 && r.level === L2, '2000 x 1000 at 1:100, 254 dpi: 20 m x 10 m on ' + L2, r);
  let pics = (await describe()).pictures;
  ok(pics?.length === 1 && pics[0].center[0] === 4000 && pics[0].center[1] === 3000 && pics[0].level === L2, 'model_describe: centred at at, on the level', pics);
  await page.click('[data-model-layout="plan"]');
  const lvBtn = await page.$('[data-level]');
  if (lvBtn) { await page.selectOption('[data-level]', { label: L2 }).catch(() => {}); await settled(); }
  await page.evaluate(() => window.bimcraftPlan?.fit?.()); await page.waitForTimeout(1500);
  await shot('mw1607-dpi');

  console.log('== Undo button');
  await page.click('[data-act="undo"]'); await settled();
  ok((await count()) === 0, 'one click of Undo removes it', await count());

  console.log('== two points, turn, anchor');
  r = await place({ path: J + 'plan.png', level: L2, at: [0, 0], points: [[500, 500], [1500, 500]], distance_mm: 5000 });
  ok(r.mm_per_px === 5, 'two marks 1000 px apart = 5000 mm: 5 mm a pixel', r);
  const marks = async () => { const p = (await describe()).pictures.at(-1); const k = p.width_mm / 2000, a = p.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return (u, v) => { const x = (u - 1000) * k, y = (500 - v) * k; return [p.center[0] + x * c - y * s, p.center[1] + x * s + y * c]; }; };
  let q = await marks();
  ok(Math.abs(Math.hypot(q(1500, 500)[0] - q(500, 500)[0], q(1500, 500)[1] - q(500, 500)[1]) - 5000) < 1, 'the marks are 5000 mm apart in the plan');
  r = await place({ path: J + 'plan.png', level: L2, at: [3000, 4000], anchor: [500, 500], angle: 90, scale: 100, dpi: 254 });
  q = await marks();
  ok(r.angle === 90 && Math.abs(q(500, 500)[0] - 3000) < 1 && Math.abs(q(500, 500)[1] - 4000) < 1, 'turned 90, the anchor pixel lies at at', { r, at: q(500, 500) });

  console.log('== too large, and a PDF page');
  r = await place({ path: J + 'big.png', level: L2, at: [0, 0], points: [[500, 500], [1500, 500]], distance_mm: 5000 });
  ok(r.pixels?.w === 4096 && Math.abs(r.width_mm - 30000) < 1 && /smaller/.test(r.note || ''), '6000 px is brought down to 4096 and keeps 30 m', r);
  r = await place({ path: J + 'scan.pdf', level: L2, at: [0, 0], scale: 50 });
  ok(Math.abs(r.width_mm - 21000) < 20 && Math.abs(r.height_mm - 14850) < 20, 'an A3 PDF page at 1:50 is 21 m x 14.85 m', r);

  console.log('== dry run and preview change nothing');
  const n = await count();
  const d = (await call('ifc_batch', { dry_run: true, steps: [{ tool: 'picture_place', args: { path: J + 'plan.png', level: L2, at: [0, 0], scale: 100, dpi: 254 } }] })).structuredContent;
  ok(d && !d.refused.length && (await count()) === n, 'ifc_batch dry_run', d);
  const pv = await call('ifc_batch', { preview: true, steps: [{ tool: 'picture_place', args: { path: J + 'plan.png', level: L2, at: [0, 0], scale: 100, dpi: 254 } }] });
  ok(!pv.isError && (await count()) === n, 'ifc_batch preview waits for the person and changes nothing', pv.content?.[0]?.text?.slice(0, 200));
  await page.waitForTimeout(500); await shot('mw1607-preview');
  const apply = await page.$('[data-bp-apply], [data-batch-apply]');
  if (apply) { await apply.click(); await settled(); ok((await count()) === n + 1, 'the card\'s Apply places it'); await page.click('[data-act="undo"]'); await settled(); }

  console.log('== refusals');
  const no = async (a, re, label) => { const before = await count(), x = await place(a); ok(re.test(x.error || '') && (await count()) === before, label, x); };
  await no({ path: J + 'fake.png', at: [0, 0], scale: 100, dpi: 254 }, /not a PNG, JPG or PDF/, 'a wrong type');
  await no({ path: J + 'plan.png', at: [0, 0], scale: 100, dpi: 254, points: [[0, 0], [1, 1]], distance_mm: 5 }, /exactly one way/, 'both scale forms');
  await no({ path: '/etc/passwd', at: [0, 0], scale: 100, dpi: 254 }, /outside the folders/, 'a path outside the allowed folders');
  while ((await describe()).pictures.filter((p) => p.level === L2).length < 8) { const x = await place({ path: J + 'plan.png', level: L2, at: [0, 0], scale: 100, dpi: 254 }); if (x.error) break; }
  await no({ path: J + 'plan.png', level: L2, at: [0, 0], scale: 100, dpi: 254 }, /already has 8 pictures/, 'a ninth picture on a level');

  if (PART !== 'main') await tab();
} catch (e) { if (!e.done) ok(false, 'the run stopped: ' + e.message.split('\n')[0]); }
finally {
  const real = problems.filter((p) => !/429|Too Many Requests/.test(p));
  ok(!real.length, 'no page errors', real.slice(0, 5));
  console.log(`\n${pass} ok, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
}

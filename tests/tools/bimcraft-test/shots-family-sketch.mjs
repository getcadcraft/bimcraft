#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shots-family-sketch.mjs — the pictures of the help topic bimcraft/drive-a-family-shape (MW.1536), by its own worked example, in the lab.
 *   tools/gpu-remote/run.sh --session doc-mw1536 --lab -- tools/bimcraft-test/shots-family-sketch.mjs
 * Writes tmp/shots-mw1536/<n>.png; turn them into public_html/assets/help/img/bimcraft/drive-a-family-shape-<n>.webp.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots-mw1536');
fs.mkdirSync(OUT, { recursive: true });

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const ed = (fn, a) => page.evaluate(fn, a);
const frame = () => ed(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const skBox = () => page.$eval('[data-fe-sketch]', (n) => { n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
async function pick(ref, dx = 0, dy = 0) {
  await skBox(); await frame();
  const s = await ed((q) => window.bimcraftFamilyEditor.rel.spot(q), ref); const r = await skBox();
  if (!s) throw new Error('no spot for ' + ref);
  await page.mouse.click(r.x + s[0] + dx, r.y + s[1] + dy); await frame();
}
const emptyClick = async () => { const r = await skBox(); await page.mouse.click(r.x + r.w - 8, r.y + 8); await frame(); };
const tool = (k) => page.click(`[data-fe-sktool="${k}"]`);
const tab = (k) => page.click(`[data-fe-tab="${k}"]`);
const lastCon = () => ed(() => { const E = window.bimcraftFamilyEditor.state; return E.fam.solids.find((s) => s.id === E.sel).cons.at(-1); });
async function typeVal(id, v) { await page.fill(`[data-fe-conval="${id}"]`, v); await page.press(`[data-fe-conval="${id}"]`, 'Enter'); await frame(); }
async function param(name, value) {
  await tab('params');
  const n = await ed(() => window.bimcraftFamilyEditor.state.fam.params.length);
  await page.selectOption('[data-fe-paddkind]', 'length');
  await page.click('[data-fe-padd]');
  await page.fill(`[data-fe-pkey="${n}"]`, name); await page.press(`[data-fe-pkey="${n}"]`, 'Tab');
  await page.fill(`[data-fe-pval="${name}"]`, String(value)); await page.press(`[data-fe-pval="${name}"]`, 'Tab');
}
/** The sketch with its tools and list, the control in use ringed with its step number. */
async function shot(n, target) {
  await page.evaluate(() => { document.activeElement?.blur(); });
  await skBox(); await frame();
  await page.$eval('[data-fe-sktools]', (e) => e.scrollIntoView({ block: 'start' }));
  await frame();
  const clip = await page.evaluate(([sel, n]) => {
    document.querySelectorAll('[data-hw-ring]').forEach((e) => e.remove());
    const host = document.querySelector('[data-fam-editor]');
    const box = (q) => document.querySelector(q)?.getBoundingClientRect();
    const parts = ['[data-fe-sktools]', '[data-fe-sketch]', '[data-fe-cons]'].map(box).filter((r) => r && r.width);
    const x0 = Math.min(...parts.map((r) => r.left)) - 26, y0 = Math.min(...parts.map((r) => r.top)) - 26;
    const x1 = Math.max(...parts.map((r) => r.right)) + 26, y1 = Math.max(...parts.map((r) => r.bottom)) + 14;
    const r = box(sel);
    const d = document.createElement('div'); d.setAttribute('data-hw-ring', '');
    d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`;
    const b = document.createElement('div'); b.setAttribute('data-hw-ring', ''); b.textContent = String(n);
    b.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;width:34px;height:34px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 20px/28px Arial,sans-serif;text-align:center;left:${r.left - 24}px;top:${r.top - 24}px`;
    host.append(d, b);
    const X = Math.max(0, x0), Y = Math.max(0, y0);
    return { x: X, y: Y, width: Math.min(innerWidth, x1) - X, height: Math.min(innerHeight, y1) - Y };
  }, [target, n]);
  await page.screenshot({ path: path.join(OUT, n + '.png'), clip });
  await page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((e) => e.remove()));
  console.log('shot', n, JSON.stringify(clip));
}

let rc = 0;
try {
  await page.goto(BASE + '/lab/bimcraft?shot=1&workspace=pro-cad1&space=paper', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'No thanks' }).click({ timeout: 4000 }).catch(() => {});
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Shop');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  await page.evaluate(() => window.bimcraftFamilies.api.openNew());
  await page.waitForSelector('[data-fam-newdlg][open]');
  await page.fill('[data-fam-newnm]', 'Panel');
  await page.selectOption('[data-fam-newkind]', 'generic');
  await page.click('[data-fam-newok]');
  await page.waitForSelector('[data-fam-editor][open]', { timeout: 30000 });
  await param('W', 600); await param('H', 400);
  await tab('planes');
  await page.selectOption('[data-fe-planeaddaxis]', 'x');
  await page.click('[data-fe-planeadd]');
  await page.fill('[data-fe-planename="Plane1"]', 'Left'); await page.press('[data-fe-planename="Plane1"]', 'Tab');
  await tab('solids'); await frame();
  const first = await ed(() => window.bimcraftFamilyEditor.state.fam.solids[0].id);
  await page.click('[data-fe-sadd="extrude"]');
  await page.waitForSelector('[data-fe-sketchbox]:not([hidden])');
  const rect = await ed(() => window.bimcraftFamilyEditor.state.sel);
  await page.click(`[data-fe-solid="${first}"]`);
  await page.click('[data-fe-srm]');
  await page.click(`[data-fe-solid="${rect}"]`);
  const list = [[0, 0], [600, 0], [600, 400], [0, 400]];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { await page.fill(`[data-fe-ptv="${i}:${j}"]`, String(list[i][j])); await page.press(`[data-fe-ptv="${i}:${j}"]`, 'Tab'); }
  await frame();
  // 1: the two dimensions, labelled
  await tool('dist'); await pick('s0'); await emptyClick(); await typeVal((await lastCon()).id, 'W');
  await tool('dist'); await pick('s1'); await emptyClick(); await typeVal((await lastCon()).id, 'H');
  await shot(1, '[data-fe-sktool="dist"]');
  // 2: align the left edge and lock it
  await tool('align'); await pick('s3'); await pick('pl:Left', 0, -50);
  const al = await lastCon();
  await page.click(`[data-fe-conlock="${al.id}"]`); await frame();
  await shot(2, `[data-fe-conlock="${al.id}"]`);
  // 3: W = 900
  await tab('params'); await page.fill('[data-fe-pval="W"]', '900'); await page.press('[data-fe-pval="W"]', 'Tab');
  await tab('solids'); await frame();
  const wid = await ed(() => { const E = window.bimcraftFamilyEditor.state; return E.fam.solids.find((s) => s.id === E.sel).cons.find((c) => c.val === 'W').id; });
  await shot(3, `[data-fe-conval="${wid}"]`);
  // 4: three guide lines, equal spacing
  for (const x of [100, 200, 500]) {
    await tool('guide');
    for (const v of [0, 400]) { await skBox(); await frame(); const s = await ed(([a, b]) => window.bimcraftFamilyEditor.sketch().V.S(a, b), [x, v]); const r = await skBox(); await page.mouse.click(r.x + s[0], r.y + s[1]); await frame(); }
  }
  await tool('eqspace'); for (const q of ['s3', 'g0', 'g1', 'g2', 's1']) await pick(q, 0, q === 's3' || q === 's1' ? -25 : 12);
  await page.click('[data-fe-skdone]'); await frame();
  const g = await ed(() => { const E = window.bimcraftFamilyEditor.state; return E.fam.solids.find((s) => s.id === E.sel).guides.map((q) => Math.round(q[0])); });
  console.log('guides at', g.join(), 'err:', await page.textContent('[data-fe-err]'));
  if (g.join() !== '225,450,675') rc = 1;
  await shot(4, '[data-fe-sktool="eqspace"]');
} catch (e) {
  rc = 1; console.log('FAIL', e.stack || e.message);
  await page.screenshot({ path: path.join(OUT, 'zz.png') }).catch(() => {});
}
await browser.close();
process.exit(rc);

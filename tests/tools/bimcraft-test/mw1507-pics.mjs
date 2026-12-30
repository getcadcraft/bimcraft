#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mw1507-pics.mjs: the pictures of the help topic permit-set-from-the-model (roadmap MW.1507), from /lab/bimcraft. The sheets themselves, and
 * the stage list with its Make button ringed.
 *   node tools/bimcraft-test/mw1507-house.mjs   (the model; for pictures make it with the English strings loaded, so type names read as words)
 *   tools/gpu-remote/run.sh --session mw1507-doc --lab --with tmp/mw1507 --timeout 900 -- tools/bimcraft-test/mw1507-pics.mjs --shots tmp/mw1507-pics
 */
// gpu-with: tools/shell-test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from '../shell-test/lab-page.mjs';

const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 3000) + ')' : '')); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1507-'));
const DEV = '/assets/apps/bimcraft/dev/';
const lab = await openLab('mw1507');
const errs = [];
let page = null;
const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 150000 });
async function open(file) {
  ({ page } = await lab.page('bimcraft', { layout: 'pro-cad1', viewport: { width: 1600, height: 1700 }, storage: { 'bimcraft.model.units': 'mm', 'bimcraft.pb.mode': 'kind' }, prepare: false }));
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 429/.test(m.text())) errs.push(m.text().slice(0, 900)); });
  await page.setInputFiles('[data-file]', file);
  await page.waitForFunction(() => window.bimcraftLive?.editor || /Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await settled();
  await page.waitForTimeout(1500);
}
const read = () => page.evaluate(async (d) => {
  const VM = await import(d + 'views-model.js'), { ModelWriter } = await import(d + 'model-write.js');
  const e = window.bimcraftRes.api.ed(), w = new ModelWriter(e.W, e.api, e.mid);
  return { sheets: VM.readSheets(w).map((s) => ({ id: s.id, number: s.number, title: s.title, views: s.views.map((v) => v.kind + ':' + v.ref + '@' + v.ratio), notes: (s.ownNotes || []).length })), callouts: VM.readCallouts(w).map((c) => ({ id: c.id, name: c.name, scale: c.scale })) };
}, DEV);
async function openSets() {
  await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click());
  await page.waitForSelector('[data-res-sheets-dlg][open]');
  await page.waitForFunction(() => document.querySelectorAll('[data-res-shlist] button, [data-res-shempty]').length >= 1, null, { timeout: 180000 });
  if (!(await page.isVisible('[data-shs]'))) await page.click('[data-res-shsets]');
  await page.waitForSelector('[data-shs] [data-shs-set]');
}
const closeSheets = () => page.evaluate(() => document.querySelector('[data-res-sheets-dlg]').close());
const pages = async (n, name) => {
  await page.waitForFunction((n) => document.querySelectorAll('[data-shs-page]').length === n && !document.querySelector('[data-shs-drawing]'), n, { timeout: 120000 })
    .catch(async (e) => { console.log('    pages shown: ' + await page.$$eval('[data-shs-page]', (l) => l.length) + ', wanted ' + n); throw e; });
  await page.waitForTimeout(800);
  const list = await page.$$('[data-shs-page]'), out = [];
  for (let i = 0; i < list.length; i++) {
    out.push(await list[i].evaluate((x) => [...x.querySelectorAll('text')].map((t) => t.textContent).join(' | ')));
    if (SHOTS) {
      const svg = await list[i].$('svg');
      if (svg) {
        const was = await svg.evaluate((v) => { const s = v.getAttribute('style') || ''; v.style.width = '1100px'; v.style.maxWidth = 'none'; v.style.maxHeight = 'none'; v.style.height = 'auto'; return s; });
        await svg.screenshot({ path: path.join(SHOTS, name + '-' + String(i + 1).padStart(2, '0') + '.png'), timeout: 20000 }).catch((e) => console.log('    shot: ' + e.message.slice(0, 100)));
        await svg.evaluate((v, s) => v.setAttribute('style', s), was);
      }
    }
  }
  return out;
};
async function make() {
  await page.waitForSelector('[data-shs-make]:not([disabled])');
  await page.click('[data-shs-make]');
  await page.waitForFunction(() => /Sheets added|not made/.test(document.querySelector('[data-shs-msg]')?.textContent || ''), null, { timeout: 180000 });
  await settled();
  return page.textContent('[data-shs-msg]');
}
const undo = async (key = 'Control+z') => { await page.click('body', { position: { x: 5, y: 5 } }).catch(() => {}); await page.keyboard.press(key); await page.waitForTimeout(2000); await settled(); };
const show = (list) => list.forEach((s) => console.log(`    ${s.number} ${s.title} [${s.views.join(', ')}]${s.notes ? ' notes ' + s.notes : ''}`));

try {
  await open(path.resolve('tmp/mw1507/house.ifc'));
  await openSets();
  await page.fill('[data-shs-name]', 'Permit set'); await page.click('[data-shs-new]');
  await page.selectOption('[data-shs-mode]', 'rule');
  await page.fill('[data-shs-stage]', 'Permit'); await page.press('[data-shs-stage]', 'Tab'); await settled();
  await page.waitForSelector('[data-shs-lines]');
  await page.selectOption('[data-res-shpaper]', 'a1'); await page.waitForTimeout(800); await settled();
  // the list, its Make button ringed and numbered
  await page.evaluate(() => {
    const b = document.querySelector('[data-shs-make]'); b.scrollIntoView({ block: 'center' });
    b.style.outline = '4px solid #f97316'; b.style.outlineOffset = '3px'; b.style.position = 'relative'; b.style.overflow = 'visible';
    const d = document.createElement('span'); d.dataset.pic = '1'; d.textContent = '1';
    d.style.cssText = 'position:absolute;right:-16px;top:-16px;width:24px;height:24px;border-radius:50%;background:#f97316;color:#fff;font:bold 14px/24px sans-serif;text-align:center';
    b.appendChild(d);
  });
  const clip = await page.evaluate(() => {
    const els = [document.querySelector('[data-shs-make]'), document.querySelector('[data-shs-lines]'), ...document.querySelectorAll('[data-shs-lines] *')];
    const r = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
    const x = Math.max(0, Math.min(...r.map((q) => q.left)) - 20), y = Math.max(0, Math.min(...r.map((q) => q.top)) - 50);
    return { x, y, width: Math.max(...r.map((q) => q.right)) + 30 - x, height: Math.max(...r.map((q) => q.bottom)) + 30 - y };
  });
  console.log('    clip ' + JSON.stringify(clip));
  await page.screenshot({ path: path.join(SHOTS, 'list.png'), clip });
  await page.evaluate(() => { const b = document.querySelector('[data-shs-make]'); b.style.outline = ''; b.querySelector('[data-pic]')?.remove(); });
  console.log('    said: ' + await make());
  let now = await read();
  show(now.sheets);
  await pages(now.sheets.length, 'permit');
  await page.fill('[data-shs-stage]', 'Construction'); await page.press('[data-shs-stage]', 'Tab'); await settled();
  await page.waitForSelector('[data-shs-rooms] input');
  const before = now.sheets;
  console.log('    said: ' + await make());
  now = await read();
  const made = now.sheets.filter((s) => !before.some((x) => x.id === s.id));
  show(made);
  await pages(made.length, 'construction');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('[data-shs-publish]')]);
  await dl.saveAs(path.join(SHOTS, 'set.pdf'));   // the pictures of the sheets are cut from this PDF (the preview page has the sheet list over it)
  ok(made.length > 0, 'pictures taken');
} catch (e) { fail++; console.log('  FAIL crashed: ' + (e.stack || e).toString().slice(0, 900)); try { await shot('crash'); } catch (x) { /* none */ } }
ok(errs.length === 0, 'no page errors', [...new Set(errs)].slice(0, 3));
await lab.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nMW.1507 pictures: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

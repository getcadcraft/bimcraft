#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sheet-drawn.mjs: MW.1507 in /lab/bimcraft, the test house (mw1507-house.mjs, saved as tmp/mw1507/house.ifc): Make missing from the
 * Permit and Construction ready lists draws the site, roof and ceiling plans, enlarged rooms, details, notes, building data and build-ups.
 *   node tools/bimcraft-test/mw1507-house.mjs   (writes the model)
 *   tools/gpu-remote/run.sh --session mw1507 --lab --with tmp/mw1507 --timeout 600 -- tools/bimcraft-test/browser-sheet-drawn.mjs --shots tmp/mw1507-shots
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
  ({ page } = await lab.page('bimcraft', { layout: 'docked', viewport: { width: 1600, height: 1700 }, storage: { 'bimcraft.model.units': 'mm', 'bimcraft.pb.mode': 'kind' }, prepare: false }));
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
  const s0 = (await read()).sheets.length;
  let msg = await make();
  console.log('    said: ' + msg);
  let now = await read();
  show(now.sheets);
  const by = (re) => now.sheets.filter((s) => re.test(s.title));
  ok(by(/^Site plan/).length === 1 && by(/^Site plan/)[0].views[0]?.startsWith('site:'), 'permit: a drawn site plan sheet');
  ok(by(/^Roof plan/)[0]?.views[0]?.startsWith('roofplan:'), 'permit: a drawn roof plan sheet');
  ok(by(/^Notes/)[0]?.notes === 1, 'permit: the notes sheet holds the note set');
  ok(by(/^Building data/).flatMap((s) => s.views).length >= 4, 'permit: the building data sheet holds its tables', by(/^Building data/));
  ok(by(/^Build-ups/).flatMap((s) => s.views).length >= 4, 'permit: the build-ups sheets hold the four kinds of table', by(/^Build-ups/));
  let pg = await pages(now.sheets.length - s0, 'permit');
  const all = () => pg.join(' || ');
  ok(/setback 3000/.test(all()) && /\| N \|/.test(all()) && /Building line/.test(all()), 'site plan drawn: setback distances, north, building line');
  ok(/ridge/.test(all()) && /hip/.test(all()) && /(30°)/.test(all()), 'roof plan drawn: slopes, ridge and hips');
  ok(/Level 1/.test(all()) && /Level 2/.test(all()) && /Kitchen/.test(all()) && /All dimensions to be checked/.test(all()), 'building data and notes print their content');
  ok(/Floor build-ups/.test(all()) && /Roof build-ups/.test(all()) && /Ceiling build-ups/.test(all()) && /Test partition/.test(all()), 'the four build-up tables print');
  ok(await page.isDisabled('[data-shs-make]'), 'pressing Make again makes nothing new (the button is off)');
  await closeSheets();
  await undo();
  ok((await read()).sheets.length === s0, 'one Undo takes back all sheets of the Make', (await read()).sheets.length);
  await undo('Control+y');
  ok((await read()).sheets.length === now.sheets.length, 'redo brings them back');
  // construction
  await openSets();
  await page.selectOption('[data-shs-set]', { label: 'Permit set' });
  await page.fill('[data-shs-stage]', 'Construction'); await page.press('[data-shs-stage]', 'Tab'); await settled();
  await page.waitForSelector('[data-shs-rooms] input');
  const ticks = await page.$$eval('[data-shs-room]', (l) => l.map((x) => x.dataset.shsRoom + '=' + x.checked));
  console.log('    rooms: ' + ticks.join(', '));
  ok(ticks.filter((x) => x.endsWith('=true')).length === 4, 'the rooms list ticks the kitchen, both bathrooms and the stair', ticks);
  if (SHOTS) await (await page.$('[data-shs]')).screenshot({ path: path.join(SHOTS, 'list.png') }).catch(() => {});
  // a paper large enough for the big rooms at 1:25
  await page.selectOption('[data-res-shpaper]', 'a1'); await page.waitForTimeout(800); await settled();
  await page.waitForSelector('[data-shs-rooms] input');
  const before = now.sheets;
  msg = await make();
  console.log('    said: ' + msg);
  now = await read();
  const made = now.sheets.filter((s) => !before.some((x) => x.id === s.id));
  show(made);
  const kinds = (k) => made.flatMap((s) => s.views.filter((v) => v.startsWith(k + ':')));
  ok(kinds('rcp').length === 2, 'construction: two ceiling plans', kinds('rcp'));
  ok(kinds('callout').length === 4 && kinds('callout').every((v) => /@(20|25)$/.test(v)) && now.callouts.length === 4, 'enlarged plans of the kitchen, two bathrooms and the stair at 1:20 / 1:25', [kinds('callout'), now.callouts]);
  ok(kinds('buildup').length === 6 && kinds('buildup').every((v) => /@(5|10)$/.test(v)), 'six drawn build-ups at 1:5 / 1:10', kinds('buildup'));
  pg = await pages(made.length, 'construction');
  ok(/Total \d+/.test(all()) && /Outside/.test(all()) && /Top/.test(all()) && /Kitchen/.test(all()), 'details and enlarged plans print');
  ok(await page.isDisabled('[data-shs-make]'), 'construction: Make again makes nothing new');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('[data-shs-publish]')]);
  const pdf = path.join(tmp, 'set.pdf'); await dl.saveAs(pdf);
  const count = (fs.readFileSync(pdf).toString('latin1').match(/\/Type \/Page /g) || []).length;
  ok(count === made.length, 'the PDF of the set has a page per sheet', [count, made.length]);
  if (SHOTS) fs.copyFileSync(pdf, path.join(SHOTS, 'set.pdf'));
  await closeSheets();
  // a wall type's layers change: its drawn build-up follows
  await page.evaluate(async (d) => { const O = await import(d + 'model-ops.js'); const ly = (mat, t, fn, core) => ({ mat, t, function: fn, core, kind: 'material', materialId: 'material-' + mat });
    window.bimcraftRes.api.commit(O.saveWallAssembly({ version: 1, key: 'wall-mw1507', name: 'Test partition', exterior: false, layers: [ly('gypsum', 25, 'finish', false), ly('studs', 140, 'structure', true), ly('gypsum', 25, 'finish', false)] }), { label: 'Wall type', verb: 'Changed' }); }, DEV);
  await settled(); await page.waitForTimeout(1500);
  await openSets();
  await page.selectOption('[data-shs-set]', { label: 'Permit set' });
  pg = await pages(made.length, 'changed');
  ok(/Total 190/.test(all()), 'the drawn build-up follows the wall type (total 190)', (all().match(/Total \d+/g) || []).join());
  await closeSheets();
  // the sheet editor lists the new views to place
  await page.evaluate(() => { for (const d of document.querySelectorAll('[data-pb-tree] details')) d.open = true; });
  await page.click('[data-pb-newsheet]');
  await page.waitForSelector('[data-sh-src]');
  const src = await page.$$eval('[data-sh-add]', (l) => l.map((x) => x.dataset.shAdd.split(':')[0]));
  ok(['site', 'roofplan', 'buildup'].every((k) => src.includes(k)), 'the sheet editor lists the site plan, roof plan and build-ups to place', [...new Set(src)]);
} catch (e) { fail++; console.log('  FAIL crashed: ' + (e.stack || e).toString().slice(0, 900)); try { await shot('crash'); } catch (x) { /* none */ } }
ok(errs.length === 0, 'no page errors', [...new Set(errs)].slice(0, 3));
await lab.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nsheet drawn views in the browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

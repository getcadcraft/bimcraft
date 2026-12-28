#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sheet-stage-sets.mjs: MW.1300 in /lab/bimcraft, the sample house: a sheet set that fills itself by stage and discipline, and the
 * sheets the stage should have, the missing ones made and tagged.
 *   1 two sheets tagged Permit / Architectural from the Project browser; a set by stage and discipline holds exactly those, ticks grayed
 *   2 a third sheet tagged: it is in the set when the page is opened again; one PDF of three pages; the receipt lists them
 *   3 back to by hand: the set keeps the sheets of that moment
 *   4 the stage list: ready list, add a line, remove a line, pick a sheet; Make the missing sheets; one undo takes them all back
 *   5 save and open: the rule and the list are kept
 *   tools/gpu-remote/run.sh --session mw1300 --lab --timeout 600 -- tools/bimcraft-test/browser-sheet-stage-sets.mjs --shots tmp/mw1300
 */
// gpu-with: tools/shell-test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from '../shell-test/lab-page.mjs';

const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 6000) + ')' : '')); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1300-'));
const DEV = '/assets/apps/bimcraft/dev/';
const lab = await openLab('mw1300');
const errs = [];
let page = null;
const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 150000 });
async function open(file) {
  ({ page } = await lab.page('bimcraft', { layout: 'docked', viewport: { width: 1600, height: 1700 }, storage: { 'bimcraft.model.units': 'mm', 'bimcraft.pb.mode': 'kind' }, prepare: false }));
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 429/.test(m.text())) errs.push(m.text().slice(0, 1400)); });
  if (file) await page.setInputFiles('[data-file]', file);
  else await page.locator('[data-sample-open]').first().click();
  await page.waitForFunction(() => window.bimcraftLive?.editor || /Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await settled();
  await page.waitForTimeout(1500);
}
const read = () => page.evaluate(async (d) => {
  const VM = await import(d + 'views-model.js'), V = await import(d + 'view-schemes.js'), SS = await import(d + 'sheet-sets.js'), L = await import(d + 'sheet-stage-lists.js'), { ModelWriter } = await import(d + 'model-write.js');
  const e = window.bimcraftRes.api.ed(), w = new ModelWriter(e.W, e.api, e.mid);
  return { sheets: VM.readSheets(w).map((s) => ({ id: s.id, number: s.number, title: s.title, views: s.views.length })), props: V.readSchemes(w).props, sets: SS.readSets(w), lists: L.readStageLists(w) };
}, DEV);
const commitSheets = (list) => page.evaluate(async ([d, list]) => { const M = await import(d + 'views-model.js'); for (const [n, t] of list) window.bimcraftRes.api.commit(M.saveSheet({ number: n, title: t, paper: '', views: [] }), { label: 'Sheet', verb: 'Placed' }); }, [DEV, list]);
const groups = () => page.evaluate(() => { for (const d of document.querySelectorAll('[data-pb-tree] details')) d.open = true; });
async function tag(ids, field, value) {
  await groups();
  await page.click(`[data-pb-sheet="${ids[0]}"]`, { button: 'right' });
  await page.click(`[data-pb-set${field}]`); await page.waitForSelector('[data-vp-dialog]');
  await page.fill('[data-vp-value]', value);
  for (const id of ids.slice(1)) await page.check(`[data-vp-view="sheet:${id}"]`);
  await page.click('[data-vp-ok]'); await page.waitForFunction(() => !document.querySelector('[data-vp-dialog]')); await page.waitForTimeout(600);
  await settled();
}
async function openSets(which = null) {
  await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click());
  await page.waitForSelector('[data-res-sheets-dlg][open]');
  await page.waitForFunction(() => document.querySelectorAll('[data-res-shlist] button, [data-res-shempty]').length >= 1, null, { timeout: 180000 });
  if (which) { await page.selectOption('[data-res-shwhich]', which); await page.waitForTimeout(500); await page.waitForFunction(() => !document.querySelector('[data-res-shprogress]'), null, { timeout: 180000 }); }
  if (!(await page.isVisible('[data-shs]'))) await page.click('[data-res-shsets]');
  await page.waitForSelector('[data-shs] [data-shs-set]');
}
const closeSheets = () => page.evaluate(() => document.querySelector('[data-res-sheets-dlg]').close());
const rows = () => page.$$eval('[data-shs-row]', (r) => r.map((x) => ({ k: x.dataset.shsRow, on: x.querySelector('input').checked, off: x.querySelector('input').disabled })));
const lineStates = () => page.$$eval('[data-shs-line]', (r) => r.map((x) => x.dataset.shsLine + '=' + x.querySelector('[data-shs-line-state]').dataset.shsLineState));
const pagesShown = (n) => page.waitForFunction((n) => document.querySelectorAll('[data-shs-page]').length === n && !document.querySelector('[data-shs-drawing]'), n, { timeout: 90000 }).catch(async (e) => {
  console.log('    preview: ' + await page.evaluate(() => JSON.stringify({ pages: document.querySelectorAll('[data-shs-page]').length, drawing: !!document.querySelector('[data-shs-drawing]'), msg: document.querySelector('[data-shs-msg]')?.textContent, busy: window.bimcraftPlan.state.busy, rel: window.bimcraftPlan.state.reloading, q: window.bimcraftPlan.state.queue.length, mid: window.bimcraftRes.api.ed()?.mid })));
  console.log('    errors: ' + [...new Set(errs)].slice(0, 2).join(' || '));
  throw e; });

try {
  await open(null);
  const first = (await read()).sheets.length;
  // a section line across the house (the sample has none), so that Make has a section to draw
  await page.evaluate(async (d) => { const RS = await import(d + 'res-sheets.js'); const lv = window.bimcraftPlan.state.data.levels[0]; window.bimcraftRes.api.commit(RS.placeSectionLine({ level: lv.guid, a: [-20000, 2000], b: [30000, 2000] }), { label: 'Section', verb: 'Placed' }); }, DEV);
  await settled(); await page.waitForTimeout(1500);
  await commitSheets([['A-601', 'Ground plan'], ['A-602', 'Wall details'], ['A-603', 'Roof plan']]);
  await page.waitForSelector('[data-pb-sheet]'); await settled(); await page.waitForTimeout(800);
  const s0 = (await read()).sheets, id = (n) => s0.find((s) => s.number === n).id, a = id('A-601'), b = id('A-602'), c = id('A-603');
  ok(s0.length === first + 3, 'three sheets added to the sample house', s0);
  // 1
  await tag([a, b], 'discipline', 'Architectural');
  await tag([a, b], 'stage', 'Permit');
  await openSets();
  await page.fill('[data-shs-name]', 'Permit set'); await page.click('[data-shs-new]');
  await page.selectOption('[data-shs-mode]', 'rule');
  await page.fill('[data-shs-stage]', 'Permit'); await page.press('[data-shs-stage]', 'Tab');
  await page.check('[data-shs-disc="Architectural"]');
  let r = await rows();
  ok(r.map((x) => x.k).join() === [a, b].join() && r.every((x) => x.on && x.off), '1 the rule set lists exactly the two sheets, ticks grayed, in the project order', r);
  await pagesShown(2);
  ok(true, '1 the preview draws the two sheets (the dialog lists the model\'s sheets)');
  await shot('1-rule-set');
  await closeSheets();
  // 2
  await tag([c], 'discipline', 'Architectural'); await tag([c], 'stage', 'Permit');
  await openSets();
  await page.selectOption('[data-shs-set]', { label: 'Permit set' });
  r = await rows();
  ok(r.map((x) => x.k).join() === [a, b, c].join(), '2 a third sheet tagged is in the set when the page is opened again', r);
  await pagesShown(3);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('[data-shs-publish]')]);
  const pdf = path.join(tmp, 'set.pdf'); await dl.saveAs(pdf);
  const txt = fs.readFileSync(pdf).toString('latin1');
  ok((txt.match(/\/Type \/Page /g) || []).length === 3, '2 one PDF of three pages', (txt.match(/\/Type \/Page /g) || []).length);
  await page.waitForFunction(() => /Published/.test(document.querySelector('[data-shs-msg]')?.textContent || ''), null, { timeout: 90000 });
  const of = await page.$eval('[data-shs-receipt-of]', (x) => x.textContent);
  ok(of === 'Sheets: A-601, A-602, A-603', '2 the receipt lists the three sheets', of);
  await shot('2-published');
  // 3
  await settled();
  await page.selectOption('[data-shs-mode]', 'hand');
  await settled();
  const k = (await read()).sets[0];
  ok(!k.rule && k.sheets.join() === [a, b, c].join(), '3 by hand again: the set keeps the sheets it held', k);
  await page.selectOption('[data-shs-mode]', 'rule');
  await page.fill('[data-shs-stage]', 'Permit'); await page.press('[data-shs-stage]', 'Tab');
  await page.check('[data-shs-disc="Architectural"]');
  // 4
  await page.waitForSelector('[data-shs-lines]');
  let l = await lineStates();
  ok(l.join('|') === 'Site plan=missing|Floor plans=missing|Roof plan=there|Elevations=missing|Sections=missing|Notes=missing|Schedules=missing|Building data=missing|Build-ups=missing', '4 the ready list for Permit, each line there or missing', l);
  await page.fill('[data-shs-line-new]', 'Wall build-ups'); await page.click('[data-shs-line-add]'); await settled();
  await page.click('[data-shs-line="Notes"] [data-shs-line-remove]'); await settled();
  l = await lineStates();
  ok(l.includes('Wall build-ups=missing') && !l.some((x) => x.startsWith('Notes=')), '4 a line added, a line removed', l);
  await page.selectOption('[data-shs-line="Site plan"] [data-shs-line-pick]', a); await settled();
  ok((await lineStates()).includes('Site plan=there'), '4 a sheet picked from the menu answers a line');
  await page.selectOption('[data-shs-line="Site plan"] [data-shs-line-pick]', ''); await settled();
  await shot('4-list');
  const before = (await read()).sheets.length;
  await page.click('[data-shs-make]');
  await page.waitForFunction(() => /Sheets added|not made/.test(document.querySelector('[data-shs-msg]')?.textContent || ''), null, { timeout: 180000 });
  await settled();
  const msg = await page.textContent('[data-shs-msg]');
  const now = await read(), made = now.sheets.filter((s) => !s0.some((x) => x.id === s.id));
  console.log('    made: ' + made.map((s) => `${s.number} ${s.title} [${s.views}]`).join('; '));
  console.log('    said: ' + msg);
  ok(/Sheets added: \d+/.test(msg) && /Added empty, for you to fill: Site plan, Wall build-ups\./.test(msg), '4 it says which were added empty', msg);
  ok(made.length >= 4 && new Set(now.sheets.map((s) => s.number)).size === now.sheets.length, '4 sheets made, no number twice', made);
  ok(made.every((s) => now.props['sheet:' + s.id]?.stage === 'Permit' && now.props['sheet:' + s.id]?.discipline === 'Architectural'), '4 each made sheet is tagged', made.map((s) => now.props['sheet:' + s.id]));
  const plans = made.filter((s) => s.title.startsWith('Floor plans'));
  ok(plans.length === 2 && plans.every((s) => s.views === 1) && made.filter((s) => /^(Elevations|Sections|Schedules)/.test(s.title)).every((s) => s.views > 0), '4 a floor plan per level; plans, elevations and schedules hold their views', made);
  l = await lineStates();
  ok(l.every((x) => x.endsWith('=there')), '4 every line is there afterwards', l);
  await pagesShown(3 + made.length);
  await shot('4-made');
  await closeSheets();
  await page.click('body', { position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z'); await page.waitForTimeout(1500); await settled();
  const u = await read();
  ok(u.sheets.length === before && made.every((s) => !u.props['sheet:' + s.id]), '4 one undo takes the made sheets and their tags back', [u.sheets.length, before]);
  await page.keyboard.press('Control+y'); await page.waitForTimeout(1500); await settled();
  ok((await read()).sheets.length === before + made.length, '4 redo brings them back');
  // the made sheets as drawn
  await openSets('own');
  await page.selectOption('[data-shs-set]', { label: 'Permit set' });
  await pagesShown(3 + made.length);
  if (SHOTS) await (await page.$('[data-shs-preview]')).screenshot({ path: path.join(SHOTS, '5-preview.png') });
  await closeSheets();
  // 5
  const b64 = await page.evaluate(async () => { const e = window.bimcraftRes.api.ed(); const bytes = await e.save(); const x = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes; let s = ''; for (let i = 0; i < x.length; i += 32768) s += String.fromCharCode(...x.subarray(i, i + 32768)); return btoa(s); });
  const ifc = path.join(tmp, 'saved.ifc'); fs.writeFileSync(ifc, Buffer.from(b64, 'base64'));
  const kept = await read();
  await page.context().close();
  await open(ifc);
  const again = await read();
  ok(JSON.stringify(again.sets[0]?.rule) === JSON.stringify(kept.sets[0].rule) && JSON.stringify(again.lists) === JSON.stringify(kept.lists) && again.lists[0]?.lines.length === 9, '5 saved and opened: the rule and the stage list are kept', [again.sets, again.lists]);
  await openSets();
  await page.selectOption('[data-shs-set]', { label: 'Permit set' });
  ok((await rows()).length === 3 + made.length && (await lineStates()).every((x) => x.endsWith('=there')), '5 the set and the list read as before');
  await shot('5-reopened');
} catch (e) { fail++; console.log('  FAIL crashed: ' + (e.stack || e).toString().slice(0, 700)); try { await shot('crash'); } catch (x) { /* none */ } }
ok(errs.length === 0, 'no page errors', [...new Set(errs)].slice(0, 3));
await lab.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nsheet stage sets in the browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

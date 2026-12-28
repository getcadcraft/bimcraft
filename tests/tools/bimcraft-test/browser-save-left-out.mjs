#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-save-left-out.mjs — /lab/bimcraft (the dev build): the fold "Not carried by this file" under Save as IFC.
 *   tools/gpu-remote/run.sh --session mw1268 --lab --timeout 600 -- tools/bimcraft-test/browser-save-left-out.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const SHOTS = path.resolve('tmp/mw1268');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== '' ? ' — ' + String(x).slice(0, 600) : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); } catch (e) { /* private window */ } delete window.showSaveFilePicker; performance.setResourceTimingBufferSize(20000); });
let page = await ctx.newPage();
const problems = [];
const watch = (p) => {
  p.setDefaultTimeout(30000);
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) problems.push(m.text()); });
  p.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  p.on('dialog', (d) => d.accept());
};
watch(page);
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const go = async () => { await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load' }); await page.waitForSelector('[data-empty] [data-new]'); };
const fresh = async (name) => {
  await go();
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name);
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.waitForFunction(() => window.bimcraftMep && window.bimcraftLive?.editor && window.bimcraftLeftOut, null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  await roomCheck(true);
};
/** The setting through its own checkbox: the test account keeps settings between runs, so every run sets what it needs and puts it back. */
const roomCheck = (on) => page.evaluate((v) => {
  const c = document.querySelector('[name="bcSaveRoomCheck"]');
  if (!c) return null;
  if (window.bimcraftSettings.saveRoomCheck !== v) { c.checked = !v; c.click(); }
  return { now: window.bimcraftSettings.saveRoomCheck, label: c.parentElement.textContent.trim() };
}, on);
const openBytes = async (name, buffer) => {
  await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer });
  await page.waitForFunction((n) => new RegExp('Opened .*' + n).test(document.querySelector('[data-status]')?.textContent || ''), name.replace(/\.ifc$/, ''), { timeout: 90000 });
  await page.waitForFunction(() => window.bimcraftLive?.editor && window.bimcraftLeftOut);
  await page.waitForTimeout(1500);
};
/** Model ops through the app's own commit (one undo step each). */
const commit = async (kind, spec) => {
  await page.evaluate(async ({ kind, spec }) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/model-ops\.js/.test(n));
    const O = await import(url), S = await import(url.replace('model-ops.js', 'spaces-ops.js'));
    const ed = window.bimcraftLive.editor;
    const storey = O.snapshotModel(ed).levels[0].guid;
    const op = kind === 'walls' ? O.drawWalls({ storey, segs: spec, height: 3000 })
      : kind === 'bounds' ? S.drawBounds({ storey, kind: 'area', scheme: 'gross', lines: spec })
        : S.placeArea({ storey, scheme: 'gross', seed: spec });
    const n = ed.changes.length;
    window.bimcraftMep.commit(op, { label: 'test', verb: 'Placed' });
    // the page takes a change in its turn (a reload of the last one may still run): wait for this one to be in
    for (let i = 0; i < 150 && window.bimcraftLive.editor.changes.length <= n; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 2000));
  }, { kind, spec });
};
const unit = () => page.evaluate(() => { const s = document.querySelector('[data-ifc-unit]'); return s && { value: s.value, first: s.options[0].textContent, values: [...s.options].map((o) => o.value).join(), next: s.previousElementSibling?.getAttribute('data-ifc-schema') !== null }; });
const setUnit = (v) => page.selectOption('[data-ifc-unit]', v, { force: true });
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const clickSave = () => page.evaluate(() => document.querySelector('[data-save]').click());
const dialog = () => page.locator('dialog[data-ifc-schema-dialog]');
const read = async (dl) => ({ name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) });
const download = async (act) => { const w = page.waitForEvent('download', { timeout: 30000 }); await act(); const d = await read(await w); await page.waitForTimeout(700); return d; };
const panel = () => page.locator('[data-save-left-out="panel"]');
const openFold = async () => {
  await panel().evaluate((d) => { d.open = false; });
  await page.waitForTimeout(100);
  await panel().evaluate((d) => { d.scrollIntoView({ block: 'center' }); d.querySelector('summary').click(); });
  await page.waitForTimeout(700);
  // the app's own section fold (compact screens) may have closed the whole Changes section, Save and all: open it as a person would
  if (!(await panel().isVisible())) { console.log('    the Changes section was folded: opened'); await panel().evaluate((d) => d.closest('section').querySelector('[data-af]').click()); await page.waitForTimeout(500); }
  return (await panel().innerText()).trim();
};
/** Any model op through the app's own commit. `make` runs in the page with the modules of the dev build. */
const op = async (make, arg) => {
  await page.evaluate(async ({ make, arg }) => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/model-ops\.js/.test(n));
    const load = (f) => import(url.replace('model-ops.js', f));
    const ed = window.bimcraftLive.editor;
    const O = await load('model-ops.js'), o = await (new Function('load', 'O', 'ed', 'arg', 'return (async () => {' + make + '})()'))(load, O, ed, arg);
    const n = ed.changes.length;
    window.bimcraftMep.commit(o, { label: 'test', verb: 'Placed' });
    for (let i = 0; i < 150 && window.bimcraftLive.editor.changes.length <= n; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 1500));
  }, { make, arg });
};
const STOREY = 'const storey = O.snapshotModel(ed).levels[0].guid;';

try {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  console.log('== 1. a new, empty building');
  await fresh('Empty house');
  await page.evaluate(() => localStorage.removeItem('bimcraft.maps'));
  ok(await panel().count() === 1 && !(await panel().evaluate((d) => d.open)), 'the fold is under Save as IFC, closed');
  console.log('    sets in the empty file: ' + JSON.stringify(await page.evaluate(() => { const x = new TextDecoder().decode(window.bimcraftLive.editor.save()); return [...x.matchAll(/IFCPROPERTYSET\('[^']*',[^,]+,'(CadCraft_[A-Za-z]+)',\$,\(([^)]*)\)/g)].map((m) => m[1] + ':' + [...m[2].matchAll(/#(\d+)/g)].map((r) => (new RegExp('#' + r[1] + "=IFCPROPERTYSINGLEVALUE\\('([^']*)'").exec(x) || [])[1]).join()); })));
  let s = await openFold();
  ok(/Not carried by this file/.test(s) && /Everything in the model is written to the file\./.test(s) && !/In the file as CadCraft data/.test(s), 'it reads: everything is written', s);
  await shot('1-empty');
  const plain = await download(clickSave);
  ok(!(await dialog().count()) && /\.ifc$/.test(plain.name), 'Save is one click', plain.name);

  console.log('== 2. a house with a linked model, a map layer, two sheets and a schedule');
  await fresh('Left house');
  await op(STOREY + 'return O.drawWalls({ storey, segs: arg, height: 3000 });', [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }, { a: [6000, 4000], b: [0, 4000] }, { a: [0, 4000], b: [0, 0] }]);
  await op("const L = await load('model-links.js'); return L.addLink({ name: 'garage.ifc', location: 'garage.ifc' });");
  await op(STOREY + "const V = await load('views-model.js'); return V.saveSheet({ number: 'A-201', title: 'Elevations', paper: 'A1', views: [{ kind: 'elevation', ref: 'north', x: 200, y: 150, ratio: 100 }] });");
  await op("const S = await load('schedule-layouts.js'); return S.saveSetupsOp([{ id: 'set1', name: 'Doors', source: 'doors', layout: {}, props: [] }]);");
  await page.evaluate(() => localStorage.setItem('bimcraft.maps', JSON.stringify({ layers: [{ kind: 'xyz', name: 'Streets', url: 'https://example.invalid/{z}/{x}/{y}.png', visible: false, opacity: 1 }], internet: false })));
  const before = await page.evaluate(async () => {
    const url = [...performance.getEntriesByType('resource')].map((e) => e.name).find((n) => /\/bimcraft\/dev\/model-ops\.js/.test(n));
    const T = await import(url.replace('model-ops.js', 'ifc-export-tidy.js'));
    return new TextDecoder().decode(T.tidyForExport(window.bimcraftLive.editor.save()).bytes);
  });
  s = await openFold();
  console.log('    fold: ' + s.replace(/\n+/g, ' | '));
  ok(/Not in the file/.test(s) && /Linked models: 1 \(linked files are not copied into the IFC\)/.test(s) && /Map layers: 1/.test(s), 'linked model and map layer are not in the file', s);
  ok(/In the file as CadCraft data/.test(s) && /Sheets: 2/.test(s) && /Schedules: 1/.test(s) && /Elements with CadCraft editing data: \d+/.test(s), 'sheets, schedule and elements are CadCraft data', s);
  ok(!/: 0\b/.test(s) && !/no shape/i.test(s) && !/could not be counted/.test(s), 'no zero lines, nothing failed', s);
  await shot('2-house');
  await panel().locator('[data-left-copy]').click();
  await page.waitForTimeout(500);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  ok(/^Not in the file\n- Linked models: 1/.test(clip.replace(/\r/g, '')) && /Sheets: 2/.test(clip), 'Copy puts the lines on the clipboard', clip);
  const txt = await download(() => panel().locator('[data-left-save]').click());
  ok(/^Left house-not-carried\.txt$/.test(txt.name) && txt.bytes.toString('utf8').replace(/\r/g, '') === clip.replace(/\r/g, ''), 'Save the list writes <name>-not-carried.txt', txt.name);
  const saved = await download(clickSave);
  const bare = (x) => x.replace(/^FILE_NAME\(.*$/m, '').split('\n').filter((l) => l.trim() && !/DocInfo|CadCraft_Shell/.test(l)).join('\n');
  ok(!(await dialog().count()) && bare(saved.bytes.toString('utf8')) === bare(before), 'the file written is the same as without the list', saved.name);

  console.log('== 3. IFC 4.3: the conversion notes');
  // an IFC4 file with a door style, which IFC 4.3 replaces with a door type: the converter has a note about it
  { const t0 = saved.bytes.toString('utf8'), i = t0.lastIndexOf('ENDSEC;');
    const styled = t0.slice(0, i) + "#900001=IFCDOORSTYLE('3MW1268doorstyle00000',$,'D',$,$,$,$,$,.SINGLE_SWING_LEFT.,.WOOD.,.F.,.F.);\n" + t0.slice(i);
    await go();
    await page.setInputFiles('[data-file]', { name: 'styled.ifc', mimeType: 'application/x-step', buffer: Buffer.from(styled) });
    await page.waitForFunction(() => /Opened .*styled/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
    await page.waitForFunction(() => window.bimcraftLive?.editor && window.bimcraftLeftOut && window.bimcraftMep);
    await page.waitForTimeout(2000); }
  await op(STOREY + 'return O.drawWalls({ storey, segs: arg, height: 3000 });', [{ a: [0, 8000], b: [6000, 8000] }]);
  await openFold();
  await page.selectOption('[data-ifc-schema]', 'IFC4X3_ADD2', { force: true });
  let got = null; const take = (d) => { got = d; }; page.on('download', take);
  await clickSave(); await page.waitForTimeout(6000);
  if (await dialog().count()) { await dialog().locator('[data-ifc-schema-choice="go"]').click(); await page.waitForTimeout(3000); }
  page.off('download', take);
  const x = got && await read(got);
  ok(x && /FILE_SCHEMA\(\('IFC4X3/.test(x.bytes.toString('utf8')), 'the file is IFC4X3', x && x.name);
  const said = await page.evaluate(() => window.bimcraftLeftOut.read().said.length);
  s = await openFold();
  console.log('    notes: ' + said + ' · fold: ' + s.replace(/\n+/g, ' | ').slice(0, 900));
  ok(said > 0 && /Changed for IFC 4\.3/.test(s) && /IfcDoorType/.test(s), 'the notes of the conversion are listed (' + said + ')', s);
  await shot('3-ifc43');
  await page.selectOption('[data-ifc-schema]', 'IFC4', { force: true });

  console.log('== 4. under the room warnings');
  await op(STOREY + "const S = await load('spaces-ops.js'); return S.drawBounds({ storey, kind: 'area', scheme: 'gross', lines: arg });", [{ a: [0, 20000], b: [4000, 20000] }, { a: [4000, 20000], b: [4000, 23000] }, { a: [4000, 23000], b: [0, 23000] }]);
  await op(STOREY + "const S = await load('spaces-ops.js'); return S.placeArea({ storey, scheme: 'gross', seed: arg });", [2000, 21500]);
  await clickSave();
  await dialog().waitFor();
  const d = dialog().locator('[data-save-left-out="dialog"]');
  ok(await d.count() === 1 && !(await d.evaluate((e) => e.open)) && /not enclosed/i.test(await dialog().innerText()), 'the question has the fold, closed, under the list');
  await d.locator('summary').click();
  await page.waitForTimeout(700);
  const inside = await dialog().innerText();
  ok(/Linked models: 1/.test(inside) && /Sheets: 2/.test(inside) && /Schedules: 1/.test(inside), 'it lists the same lines', inside);
  await d.locator('[data-left-copy]').click();
  ok(await dialog().count() === 1, 'Copy does not close the question');
  await shot('4-question');
  ok(!!(await download(() => dialog().locator('[data-ifc-schema-choice="anyway"]').click())).bytes.length, 'Save anyway writes the file');
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e));
  console.log('    status: ' + await status().catch(() => ''));
  await shot('zz-failed').catch(() => {});
}
await page.evaluate(() => localStorage.removeItem('bimcraft.maps')).catch(() => {});
ok(problems.length === 0, 'no console errors', problems.slice(0, 4).join(' | '));
await browser.close();
console.log(`\nbrowser-save-left-out: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

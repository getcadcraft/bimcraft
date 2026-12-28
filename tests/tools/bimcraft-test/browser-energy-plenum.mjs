#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-energy-plenum.mjs — MW.1616 on the real /lab/bimcraft page: Return through the ceiling space chosen on a unit, the pane's list of rooms
 * split and kept ducted, the saved file's return plenum, the lighting share input, the two columns of the Units table after a run (the page's engine
 * call is answered with a native EnergyPlus run of the same file, EP_NATIVE), and the choice after save and open again.
 *   EP_NATIVE=<energyplus 26.2.0> node tools/bimcraft-test/browser-energy-plenum.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
import { placeUnits } from './energy-units-model.mjs';
import { plenumBuilding } from './energy-plenum-model.mjs';
import { objects, nodeFaults } from './energy-units-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/energy-plenum');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

// the model: five rooms, two air handlers with diffusers and ducts, made with the app's own operations
const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const quietly = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const ed0 = await quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(new TextEncoder().encode(plenumBuilding({ ceilings: [{}, null, {}, {}, {}] }))); return new IfcEditor(WebIFC, m); });
await placeUnits({ WebIFC, ed: ed0, D });
const bytes = await quietly(() => (ed0.save ? ed0.save() : ed0.api.SaveModel(ed0.mid)));
const IFC = path.join(SHOTS, 'plenum.ifc');
fs.writeFileSync(IFC, bytes instanceof Uint8Array ? bytes : bytes.text ?? bytes);
delete globalThis.document;

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { performance.setResourceTimingBufferSize(20000); for (const [k, v] of [['cc-fit', 'never'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off'], ['bimcraft.model.units', 'mm']]) localStorage.setItem(k, v); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  const errs = [], warns = [];
  page.on('console', (m) => { if (/energy/i.test(m.text())) warns.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const open = async (file) => {
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 90000 });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMepEq?.state?.eqs?.length) b.click(); });
    await page.waitForFunction(() => window.bimcraftMepEq?.state?.eqs?.length === 6, null, { timeout: 60000 });
  };
  const select = async (tag) => {
    await page.evaluate((tag) => { const M = window.bimcraftMep; M.api.host.select([M.api.kb() + window.bimcraftMepEq.state.eqs.find((e) => e.tag === tag).id]); }, tag);
    await page.waitForTimeout(900);
    await page.getByText('Properties', { exact: true }).first().click();
    await page.waitForSelector('[data-mp-eqsec-head]', { state: 'visible', timeout: 15000 });
  };
  // wait for the model to hold the value (the page can be slow when the machine is busy), then for Properties to be drawn again
  const held = async (name, v) => { await page.waitForFunction(([name, v]) => String(window.bimcraftMepEq.state.eqs.find((e) => e.tag === 'AHU-1')?.values[name] ?? '') === v, [name, v], { timeout: 45000 }); await page.waitForTimeout(1200); };
  const NAMES = { returnpath: 'returnPath' };
  const pick = async (key, v) => { await page.selectOption('[data-mp-eqsec-' + key + ']', v); await page.waitForFunction(([name, v]) => String(window.bimcraftMepEq.state.eqs.find((e) => e.tag === 'AHU-1')?.values[name] ?? '') === v, [NAMES[key], v], { timeout: 60000 }); await page.waitForTimeout(1200); };
  const value = () => page.evaluate(() => { const s = document.querySelector('[data-mp-eqsec-returnpath]'); return { v: s?.value, words: [...(s?.options || [])].map((o) => o.textContent), label: (s?.closest('dd')?.previousElementSibling || s?.closest('label'))?.textContent?.trim() }; });
  const pane = async () => {
    await page.click('[data-rtab="energy"]');
    await page.waitForSelector('[data-energy-ep] *', { state: 'attached' });
    await page.evaluate(() => { let n = document.querySelector('[data-energy-ep]'); for (; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true; });
    await page.evaluate(() => { globalThis.bimcraftEpAddon = true; globalThis.dispatchEvent(new Event('cc-bimcraft-ep-addon')); });
    await page.waitForSelector('[data-ep-units-table]', { state: 'attached', timeout: 90000 }).catch(async (e) => {
      console.log('  pane: ' + await page.evaluate(() => document.querySelector('[data-energy-ep]')?.textContent?.slice(0, 1500)));
      console.log('  warnings: ' + warns.join(' | ').slice(0, 1500));
      throw e;
    });
    await page.locator('[data-ep-units]').scrollIntoViewIfNeeded();
  };
  const table = () => page.evaluate(() => [...document.querySelectorAll('[data-ep-units-table] tbody tr[data-ep-unit]')].map((tr) => Object.fromEntries([...tr.cells].map((c) => [c.dataset.epUnitCol, c.textContent]))));
  const notes = () => page.evaluate(() => [...document.querySelectorAll('[data-ep-unit-notes] li')].map((li) => li.textContent));
  const save = async (name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-ep-save]')]); const p = path.join(SHOTS, name); await d.saveAs(p); return fs.readFileSync(p, 'utf8'); };

  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(3000);
  await open(IFC);

  console.log('== Properties: Return on AHU-1');
  await select('AHU-1');
  let s = await value();
  ok(s.v === 'ducted' && s.words.join('|') === 'Ducted|Through the ceiling space' && s.label === 'Return', 'Return: Ducted by default, or Through the ceiling space', s);
  await pick('returnpath', 'ceiling');
  s = await value();
  ok(s.v === 'ceiling', 'chosen and shown', s);
  await shot('01-return');

  console.log('== the pane');
  await pane();
  let t = await table(), n = await notes();
  ok(n.some((x) => /^1: the return goes through the ceiling space.*2\.7 m above the floor/.test(x)) && n.some((x) => /^2: no ceiling element, so its return stays ducted/.test(x)), 'the pane lists the room split and the room kept ducted with its reason', n);
  ok(/return through the ceiling space/.test(t.find((r) => r.unit === 'AHU-1')?.sections || '') && t[0].rise === undefined, 'the table says it; no extra columns before a run', t);
  await shot('02-pane');
  const text = await save('plenum.idf');
  const o = objects(text);
  ok(o.filter((x) => x[0] === 'AirLoopHVAC:ReturnPlenum').length === 1 && o.some((x) => x[0] === 'Zone' && /AHU-1 ceiling space 1/.test(x[1])) && o.some((x) => x[0] === 'AirLoopHVAC:ReturnPath' && x.includes('AirLoopHVAC:ReturnPlenum')), 'the saved file holds the return plenum objects', o.map((x) => x[0]));
  ok(!nodeFaults(text).length, 'every node joined', nodeFaults(text));

  console.log('== the lighting share, and a file with a year in it');
  await page.click('[data-rtab="daylight"]');
  await page.waitForSelector('[data-energy-in="lightsToCeiling"]', { state: 'attached', timeout: 90000 }).catch(() => {});
  const box = await page.evaluate(() => { const i = document.querySelector('[data-energy-in="lightsToCeiling"]'); if (!i) return null; for (let n = i; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true; i.value = '0.3'; i.dispatchEvent(new Event('change', { bubbles: true })); return { label: i.closest('label')?.textContent, value: i.value }; });
  ok(box && /Share of lighting heat that goes to the ceiling space/.test(box.label), 'the energy inputs carry the lighting share', box);
  await pane();
  await page.setInputFiles('[data-ep-epw]', { name: 'x.epw', mimeType: 'text/plain', buffer: Buffer.from('LOCATION,x\n') });
  await page.waitForTimeout(800);
  const year = objects(await save('plenum-year.idf')).filter((x) => x[0] === 'Lights').map((x) => x[8]);
  ok(year.filter((x) => x === '0.3').length === 1 && year.filter((x) => x === '0').length === 4, 'a year file: the share is the return air fraction of the split room only', year);

  const engine = process.env.EP_NATIVE;
  if (engine && fs.existsSync(engine)) {
    console.log('== a run, answered by the native engine on the saved file');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1616-b-'));
    fs.writeFileSync(path.join(dir, 'in.idf'), text);
    try { execFileSync(engine, ['-D', '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const read = (f) => fs.readFileSync(path.join(dir, 'eplusout.' + f), 'utf8');
    const files = { err: read('err'), eio: read('eio'), eso: read('eso') };
    ok(/Completed Successfully/.test(files.err) && !/\*\*\s+(Severe|Fatal)\s+\*\*/.test(files.err), 'the engine runs the file the browser saved with 0 severe and 0 fatal', files.err.slice(-600));
    fs.rmSync(dir, { recursive: true, force: true });
    const set = await page.evaluate(async (files) => {
      const url = performance.getEntriesByType('resource').map((e) => e.name).find((u) => /\/energy-ep-run\.js/.test(u));
      if (!url) return null;
      const R = await import(url);
      R.hooks.run = async () => ({ files, log: [] });
      R.setEngine('/engine-stand-in/');
      window.dispatchEvent(new Event('cc-bimcraft-ep-addon'));
      return url;
    }, files);
    ok(!!set, 'the engine call is answered here', set);
    await page.waitForSelector('[data-ep-run="design"]:not([disabled])', { state: 'attached', timeout: 30000 });
    await page.evaluate(() => document.querySelector('[data-ep-run="design"]').click());
    await page.waitForSelector('[data-ep-unit-col="rise"]', { state: 'attached', timeout: 90000 });
    await page.locator('[data-ep-units]').scrollIntoViewIfNeeded();
    t = await table();
    const a1 = t.find((r) => r.unit === 'AHU-1'), a2 = t.find((r) => r.unit === 'AHU-2');
    ok(/^\d+(\.\d+)? \/ \d+(\.\d+)?$/.test(a1.rise) && /^\d+(\.\d+)? \/ \d+(\.\d+)?$/.test(a1.space) && a2.rise === '—', 'two more columns: the return air rise and the ceiling space temperature, only for that unit', t);
    console.log('    ' + a1.rise + ' · ' + a1.space);
    await shot('03-columns');
    await page.evaluate(async (url) => (await import(url)).setEngine(null), set);
  }

  console.log('== save the model and open it again (IFC)');
  const saved = await page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
  const file = path.join(SHOTS, 'saved.ifc'); fs.writeFileSync(file, saved);
  await page.reload({ waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(3000);
  await open(file);
  await select('AHU-1');
  s = await value();
  ok(s.v === 'ceiling', 'the choice is back after opening the IFC', s);
  await pane();
  n = await notes();
  ok(n.some((x) => /^1: the return goes through the ceiling space/.test(x)) && n.some((x) => /^2: no ceiling element/.test(x)), 'and the pane lists the rooms again', n);
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('FAIL ' + e.message.slice(0, 900)); }
finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-energy-units.mjs — MW.1615 on the real /lab/bimcraft page: the sections of an air handler typed in Properties, the Units table of the energy
 * pane (rooms, the room the unit is run from), the saved file's unit objects, and the sections after save and open again. Simulating in the browser is
 * not checked (no hosted engine build); with EP_NATIVE=<energyplus 26.2.0> the file the browser saved is run by the engine here.
 *   node tools/bimcraft-test/browser-energy-units.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
import { unitBuilding, placeUnits } from './energy-units-model.mjs';
import { objects, nodeFaults } from './energy-units-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/energy-units');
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
const ed0 = await quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(new TextEncoder().encode(unitBuilding())); return new IfcEditor(WebIFC, m); });
await placeUnits({ WebIFC, ed: ed0, D });
const STAGE = process.env.STAGE || 'all';   // 'props' | 'units' | 'all'
if (STAGE === 'units') {   // the sections the Properties stage types, put in by the same operation
  const EQ = await import(new URL('mep/equipment.js', D)), { ModelWriter } = await import(new URL('model-write.js', D));
  const g = EQ.readEquipment(new ModelWriter(WebIFC, ed0.api, ed0.mid)).find((e) => e.tag === 'AHU-1').guid;
  await quietly(() => ed0.modelChange(EQ.changeEquipment(g, { values: { returnFan: 'fan', heatCoil: 'gas', oaMode: 'freetemp', recovery: 'wheel', supplyPa: 600, oaHighC: 21 } }), { label: 'x' }));
}
const bytes = await quietly(() => (ed0.save ? ed0.save() : ed0.api.SaveModel(ed0.mid)));
const IFC = path.join(SHOTS, 'units.ifc');
fs.writeFileSync(IFC, bytes instanceof Uint8Array ? bytes : bytes.text ?? bytes);
delete globalThis.document;

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { for (const [k, v] of [['cc-fit', 'never'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off'], ['bimcraft.model.units', 'mm']]) localStorage.setItem(k, v); } catch (e) { /* none */ } });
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
  const NAMES = { returnfan: 'returnFan', heatcoil: 'heatCoil', coolcoil: 'coolCoil', oamode: 'oaMode', recovery: 'recovery', supplypa: 'supplyPa', supplyeff: 'supplyEff', oahighc: 'oaHighC' };
  const pick = async (key, v) => { await page.selectOption('[data-mp-eqsec-' + key + ']', v); await held(NAMES[key], v); };
  const type = async (key, v, kept = v) => { const sel = '[data-mp-eqsec-' + key + ']'; await page.fill(sel, v); await page.press(sel, 'Enter'); await held(NAMES[key], kept); };
  const sections = () => page.evaluate(() => ({ labels: [...document.querySelectorAll('[data-mp-eqsec-head] ~ dd [aria-label], [data-mp-eqsec-head] ~ * [aria-label]')].map((e) => e.getAttribute('aria-label')),
    values: Object.fromEntries([...document.querySelectorAll('input, select')].flatMap((e) => [...e.attributes].filter((a) => a.name.startsWith('data-mp-eqsec-')).map((a) => [a.name.slice(14), e.value]))), hint: document.querySelector('[data-mp-eqsec-hint]')?.textContent || '' }));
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

  let s, t, text, o;
  if (STAGE !== 'units') {
  console.log('== Properties: the sections of AHU-1');
  await select('AHU-1');
  s = await sections();
  ok(s.values.supplypa === '' && s.values.heatcoil === 'water' && s.values.coolcoil === 'water' && s.values.oamode === 'min' && s.values.returnfan === 'none' && s.values.recovery === 'none' && /assumed/.test(s.hint) && s.values.returnpa === undefined && s.values.oahighc === undefined, 'nothing typed: the defaults, and it says they are assumed', s);
  await pick('returnfan', 'fan'); await pick('heatcoil', 'gas'); await pick('oamode', 'freetemp'); await pick('recovery', 'wheel'); await type('supplypa', '600'); await type('oahighc', '21');
  s = await sections();
  ok(s.values.returnfan === 'fan' && s.values.returnpa === '' && s.values.heatcoil === 'gas' && s.values.oamode === 'freetemp' && s.values.recovery === 'wheel' && s.values.recoveryeff === '' && s.values.supplypa === '600' && s.values.oahighc === '21' && !/assumed/.test(s.hint), 'typed and shown', s);
  await type('supplyeff', '4', ''); s = await sections();
  ok(s.values.supplyeff === '', 'an efficiency of 4 is refused', s.values.supplyeff);
  await shot('01-sections');

  }
  if (STAGE !== 'props') {
  console.log('== the Units table');
  await pane();
  t = await table();
  const a1 = t.find((r) => r.unit === 'AHU-1'), a2 = t.find((r) => r.unit === 'AHU-2');
  ok(t.length === 2 && a1.rooms === '1, 2' && a2.rooms === '3, 4' && ['1', '2'].includes(a1.control) && ['3', '4'].includes(a2.control), 'two units, their rooms and the room each is run from', t);
  ok(a1.flow === '800' && a2.flow === 'sized by the run' && /supply fan 600 Pa at 0\.6, return fan 250 Pa at 0\.6, gas heating coil, chilled water cooling coil, free cooling by outdoor temperature up to 21 °C, heat recovery wheel 0\.7/.test(a1.sections), 'sections in words and airflow', t);
  const n = await notes();
  ok(n.some((x) => /AHU-2: no section is typed/.test(x)), 'the pane says the assumed sections of AHU-2', n);
  await shot('02-units');
  text = await save('units.idf');
  const faults = nodeFaults(text);
  o = objects(text);
  const has = (type, name) => o.some((x) => x[0] === type && x[1] === name);
  ok(!faults.length, 'the saved file: every node joined', faults);
  ok(has('Fan:SystemModel', 'AHU-1 return fan') && has('Coil:Heating:Fuel', 'AHU-1 heating coil') && has('Coil:Cooling:Water', 'AHU-1 cooling coil') && has('HeatExchanger:AirToAir:SensibleAndLatent', 'AHU-1 heat recovery') && o.find((x) => x[1] === 'AHU-1 outdoor air controller')?.[8] === 'FixedDryBulb', 'the saved file has the objects of those sections', o.map((x) => x[0]));
  ok(o.filter((x) => x[0] === 'ZoneHVAC:IdealLoadsAirSystem').length === 1 && o.filter((x) => x[0] === 'AirLoopHVAC').length === 2, 'ideal loads only for room 5; two air loops');
  const engine = process.env.EP_NATIVE;
  if (engine && fs.existsSync(engine)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1615-b-'));
    fs.writeFileSync(path.join(dir, 'in.idf'), text);
    try { execFileSync(engine, ['-D', '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const err = fs.readFileSync(path.join(dir, 'eplusout.err'), 'utf8');
    ok(/Completed Successfully/.test(err) && !/\*\*\s+(Severe|Fatal)\s+\*\*/.test(err), 'the engine runs the file the browser saved with 0 severe and 0 fatal', err.slice(-600));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  console.log('== the tick off');
  await page.click('[data-ep-units-write]');
  await page.waitForTimeout(1500);
  text = await save('units-off.idf');
  ok(!/AirLoopHVAC|Fan:SystemModel/.test(text) && objects(text).filter((x) => x[0] === 'ZoneHVAC:IdealLoadsAirSystem').length === 5, 'with the tick off: five ideal loads and no unit');
  await page.click('[data-ep-units-write]');
  await page.waitForTimeout(800);

  }
  if (STAGE !== 'units') {
  console.log('== save the model and open it again');
  const saved = await page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
  const file = path.join(SHOTS, 'saved.ifc'); fs.writeFileSync(file, saved);
  await page.reload({ waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(3000);
  await open(file);
  await select('AHU-1');
  s = await sections();
  ok(s.values.returnfan === 'fan' && s.values.heatcoil === 'gas' && s.values.oamode === 'freetemp' && s.values.recovery === 'wheel' && s.values.supplypa === '600' && s.values.oahighc === '21', 'the sections are back', s);
  await pane();
  t = await table();
  ok(t.find((r) => r.unit === 'AHU-1')?.rooms === '1, 2', 'the table again after opening', t);
  await select('AHU-1');
  await pick('coolcoil', 'none');
  await pane();
  await page.waitForTimeout(1500);
  t = await table();
  ok(/no cooling coil/.test(t.find((r) => r.unit === 'AHU-1')?.sections || ''), 'a section changed in Properties is in the table when the tab is shown again', t);
  await shot('03-again');
  }
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('FAIL ' + e.message.slice(0, 900)); }
finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

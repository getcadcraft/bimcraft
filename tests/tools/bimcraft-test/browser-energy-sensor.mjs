#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-energy-sensor.mjs — MW.1617 on the real /lab/bimcraft page: a Room sensor placed with the equipment tool, linked to a unit in Properties, seen on
 * the unit and in the Units table, moved to the other room (the table's "run from" changes), one Undo per step, the problems, the saved file, and the
 * link after a reload (recovered autosave). With EP_NATIVE=<energyplus 26.2.0> the year file the browser saved is run by the engine here.
 *   node tools/bimcraft-test/browser-energy-sensor.mjs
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
const SHOTS = path.join(ROOT, 'tmp/shots/energy-sensor');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const EP = await import(new URL('energy-ep.js', D));
const quietly = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const ed0 = await quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(new TextEncoder().encode(unitBuilding())); return new IfcEditor(WebIFC, m); });
await placeUnits({ WebIFC, ed: ed0, D });
const STAGE = process.env.STAGE || 'link';   // 'link': place, link, move, undo, problems; 'file': the saved file and the reload; 'hours' (needs EP_NATIVE): the table after a year run
// the room AHU-1 is run from with no sensor, and the other of its two
const load = EP.prepareModel(WebIFC, ed0.api, ed0.mid, {}).modelUnits.find((u) => u.name === 'AHU-1').controlName;
const other = load === '1' ? '2' : '1', xOf = (room) => (Number(room) - 1) * 5000 + 2500;
if (STAGE !== 'link') {   // the sensor the first stage places, put in by the same operations
  const EQ = await import(new URL('mep/equipment.js', D)), RS = await import(new URL('mep/room-sensor.js', D)), OPS = await import(new URL('model-ops.js', D)), { ModelWriter } = await import(new URL('model-write.js', D));
  const list = () => EQ.readEquipment(new ModelWriter(WebIFC, ed0.api, ed0.mid));
  await quietly(() => ed0.modelChange(EQ.placeEquipment({ storey: OPS.snapshotModel(ed0).levels[0].guid, kind: 'sensor', values: {}, x: xOf(other), y: 1000, z: 1500, tag: 'T1' }), { label: 'x' }));
  await quietly(() => ed0.modelChange(RS.setSensorUnit(list().find((e) => e.tag === 'T1').guid, list().find((e) => e.tag === 'AHU-1').guid), { label: 'x' }));
}
const bytes = await quietly(() => ed0.api.SaveModel(ed0.mid));
const EPW = '/root/cc-energy-engine/EnergyPlus-26.2.0-4bd7a1f26f-Linux-Ubuntu24.04-x86_64/WeatherData/USA_IL_Chicago-OHare.Intl.AP.725300_TMY3.epw';
// with EP_NATIVE: the year run of this very model, by the engine here, handed to the page in place of its worker (no engine build is hosted)
let ran = null;
if (STAGE === 'hours' && process.env.EP_NATIVE && fs.existsSync(process.env.EP_NATIVE)) {
  const ed1 = await quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); });
  const r = EP.prepareModel(WebIFC, ed1.api, ed1.mid, { mode: 'year' }), UN = await import(new URL('energy-ep-units.js', D));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1617-p-'));
  fs.writeFileSync(path.join(dir, 'in.idf'), r.text + r.setpointAsk);
  try { execFileSync(process.env.EP_NATIVE, ['-w', EPW, '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
  const read = (n) => fs.readFileSync(path.join(dir, n), 'utf8');
  const files = { err: read('eplusout.err'), eio: read('eplusout.eio'), eso: read('eplusout.eso') };
  const hours = UN.setpointsFromEso(EP.parseEso(files.eso)), u = r.units.find((x) => x.name === 'AHU-1');
  ran = { files, want: u.rooms.map((x) => { const h = hours.get([...r.zoneOf].find(([, z]) => z.id === x.id)[0]); return { room: x.name, above: String(Math.round(h.aboveH)), below: String(Math.round(h.belowH)) }; }) };
  fs.rmSync(dir, { recursive: true, force: true });
}
const IFC = path.join(SHOTS, 'units.ifc');
fs.writeFileSync(IFC, bytes);
delete globalThis.document;

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { for (const [k, v] of [['cc-fit', 'never'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off'], ['bimcraft.model.units', 'mm']]) localStorage.setItem(k, v); } catch (e) { /* none */ } });
  if (ran) await ctx.route(/energy-ep-worker\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: 'onmessage = () => postMessage({ files: ' + JSON.stringify(ran.files) + ', log: [] });' }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const eqs = () => page.evaluate(() => window.bimcraftMepEq.state.eqs.map((e) => ({ kind: e.kind, tag: e.tag, guid: e.guid, x: e.x, y: e.y, z: e.z })));
  const changes = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const changed = async (n) => { await page.waitForFunction((v) => window.bimcraftLive.editor.changes.length === v, n, { timeout: 45000 }).catch(() => {}); await page.waitForTimeout(1500); return changes(); };
  const select = async (tag) => {
    await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
    await page.evaluate((tag) => { const M = window.bimcraftMep; M.api.host.select([M.api.kb() + window.bimcraftMepEq.state.eqs.find((e) => e.tag === tag).id]); }, tag);
    await page.waitForTimeout(900);
    await page.getByText('Properties', { exact: true }).first().click();
    await page.waitForSelector('[data-mp-eqtag]', { state: 'visible', timeout: 30000 });
    await page.waitForTimeout(600);
  };
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
  const pane = async () => {
    await page.evaluate(() => document.querySelector('[data-rtab="energy"]').click());
    await page.waitForSelector('[data-energy-ep] *', { state: 'attached' });
    await page.evaluate(() => { let n = document.querySelector('[data-energy-ep]'); for (; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true; });
    await page.evaluate(() => { globalThis.bimcraftEpAddon = true; globalThis.dispatchEvent(new Event('cc-bimcraft-ep-addon')); });
    await page.waitForSelector('[data-ep-units-table]', { state: 'attached', timeout: 90000 });
    await page.locator('[data-ep-units]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
  };
  const lines = () => page.evaluate(() => [...document.querySelectorAll('[data-ep-unit-room="AHU-1"]')].map((tr) => ({ why: tr.dataset.epUnitRunFrom || '', text: tr.textContent })));
  const control = () => page.evaluate(() => document.querySelector('[data-ep-unit="AHU-1"] [data-ep-unit-col="control"]')?.textContent);
  const runFrom = async (room, why) => { const c = await control(), l = await lines(); return { ok: c === room && l.length === 2 && l.filter((x) => x.why).length === 1 && l.find((x) => x.why).why === why && l.find((x) => x.why).text.startsWith(room + ' '), got: { c, l } }; };
  const undo = async () => { const n = await changes(); await page.evaluate(() => document.querySelector('[data-undo]').click()); return (await changed(n - 1)) === n - 1; };
  const redo = async () => { const n = await changes(); await page.evaluate(() => document.querySelector('[data-act="redo"]').click()); return (await changed(n + 1)) === n + 1; };
  const opened = () => page.waitForFunction(() => window.bimcraftMepEq?.state?.eqs?.length >= 6, null, { timeout: 90000 });
  const modelOn = async () => { await page.waitForTimeout(2000); await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMepEq?.state?.eqs?.length) b.click(); }); await opened(); };

  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.setInputFiles('[data-file]', IFC);
  await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 90000 }).catch(async (e) => { console.log('  errors: ' + errs.join(' | ')); console.log('  status: ' + await page.evaluate(() => [...document.querySelectorAll('[data-status], [role="status"]')].map((x) => x.textContent).join(' | ').slice(0, 600))); await shot('00-fail'); throw e; });
  console.log('  opened');
  await modelOn().catch(async (e) => { console.log(await page.evaluate(() => JSON.stringify({ n: window.bimcraftMepEq?.state?.eqs?.length, has: !!window.bimcraftMepEq, status: [...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' | ').slice(0, 300), toggle: document.querySelector('[data-model-toggle]')?.getAttribute('aria-pressed') }))); await shot('00-fail'); throw e; });
  console.log('  model on: ' + errs.join(' | '));

  const guid = async (tag) => (await eqs()).find((e) => e.tag === tag).guid;
  let n, r, s;
  if (STAGE === 'link') {
  console.log('== place a Room sensor with the equipment tool');
  await pane();
  ok((await control()) === load && (await lines()).every((l) => !l.why || l.why === 'load'), 'before: AHU-1 is run from the largest cooling load (room ' + load + ')', await lines());
  await page.evaluate(() => { const b = document.querySelector('[data-mtool="equip"]'); if (b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForSelector('[data-eq-kind]', { state: 'visible', timeout: 15000 });
  const kinds = await page.evaluate(() => [...document.querySelector('[data-eq-kind]').options].map((o) => o.textContent));
  ok(kinds.includes('Room sensor'), 'Room sensor is one more entry of the equipment list', kinds);
  await page.selectOption('[data-eq-kind]', 'sensor');
  await page.fill('[data-eq-tag]', 'T1'); await page.press('[data-eq-tag]', 'Tab');
  n = await changes();
  const [px, py] = await page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [xOf(other), 1000]);
  await page.mouse.move(px, py, { steps: 3 }); await page.mouse.click(px, py);
  ok((await changed(n + 1)) === n + 1, 'placed, one undo step');
  s = (await eqs()).find((e) => e.kind === 'sensor');
  ok(s && s.tag === 'T1' && s.z === 1500 && Math.abs(s.x - xOf(other)) < 600, 'the sensor is in room ' + other + ' at 1500', s);
  await shot('01-placed');

  console.log('== link it');
  await select('T1');
  const options = await page.evaluate(() => [...document.querySelector('[data-mp-eqsensor-controls]').options].map((o) => o.textContent));
  ok(options.join() === 'No unit,AHU-1,AHU-2' && (await text('[data-mp-eqsensor-room]')) === other, 'Properties: Controls lists the air handling units; it says its room', [options, await text('[data-mp-eqsensor-room]')]);
  n = await changes();
  await page.selectOption('[data-mp-eqsensor-controls]', await guid('AHU-1'));
  ok((await changed(n + 1)) === n + 1, 'linked, one undo step');
  await shot('02-linked');
  await select('AHU-1');
  ok((await text('[data-mp-eqsensor]')) === 'T1, in ' + other, 'the unit says its sensor and room', await text('[data-mp-eqsensor]'));
  await shot('03-unit');
  await pane();
  r = await runFrom(other, 'sensor');
  ok(r.ok && /sensor T1/.test((await lines()).find((l) => l.why).text), 'the Units table: AHU-1 run from room ' + other + ' (sensor T1), a line per room', r.got);
  await shot('04-units');

  console.log('== move it to the other room');
  await select('T1');
  n = await changes();
  await page.fill('[data-mp-eqx]', String(xOf(load))); await page.press('[data-mp-eqx]', 'Enter');
  ok((await changed(n + 1)) === n + 1, 'moved, one undo step');
  await pane();
  r = await runFrom(load, 'sensor');
  ok(r.ok, 'the table: now run from room ' + load, r.got);
  await shot('05-moved');

  console.log('== one Undo per step');
  ok(await undo(), 'undo: the move');
  await pane();
  r = await runFrom(other, 'sensor');
  ok(r.ok, 'the table: back to room ' + other, r.got);
  ok(await undo(), 'undo: the link');
  await pane();
  r = await runFrom(load, 'load');
  ok(r.ok, 'no link: the largest cooling load again', r.got);
  await select('T1');
  ok((await page.evaluate(() => document.querySelector('[data-mp-eqsensor-controls]').value)) === '', 'Controls is empty');
  ok((await undo()) && (await eqs()).every((e) => e.kind !== 'sensor'), 'undo: the sensor');
  ok((await redo()) && (await redo()), 'redo: the sensor and its link');
  await select('AHU-1');
  ok((await text('[data-mp-eqsensor]')) === 'T1, in ' + other, 'the link is back', await text('[data-mp-eqsensor]'));

  console.log('== problems');
  const problems = () => page.evaluate(() => { const list = window.ccProblems?.all?.() || window.ccProblems?.list?.() || []; return JSON.stringify(list); });
  await select('T1');
  n = await changes();
  await page.selectOption('[data-mp-eqsensor-controls]', await guid('AHU-2'));
  await changed(n + 1);
  await page.waitForTimeout(2000);
  await page.evaluate(() => (document.querySelector('[data-problems-open], [data-problems-toggle], [data-problems-button]'))?.click());
  await page.waitForTimeout(1000);
  const said = await page.evaluate(() => document.body.innerText);
  const inStore = await problems();
  ok(/does not serve its room/.test(said + inStore), 'linked to a unit that does not serve the room: in the problems list', inStore.slice(0, 600));
  ok(/AHU-1 serves 2 rooms and has no room sensor/.test(said + inStore), 'a unit of two rooms with no sensor: a note', inStore.slice(0, 600));
  await shot('06-problems');
  ok(await undo(), 'undo: the relink');
  }
  if (STAGE === 'hours') {
    ok(!!ran, 'the engine run is there (EP_NATIVE)');
    await pane();
    await page.setInputFiles('[data-ep-epw]', EPW);
    await page.waitForTimeout(1200);
    console.log('== the hours in the table after a year run (the engine\'s own output for this model)');
    await page.fill('[data-ep-engine]', 'https://getcadcraft.com/engine-stand-in/');
    await page.evaluate(() => document.querySelector('[data-ep-engine-save]').click());
    await page.waitForFunction(() => { const b = document.querySelector('[data-ep-run="year"]'); return b && !b.disabled; }, null, { timeout: 30000 });
    await page.evaluate(() => document.querySelector('[data-ep-run="year"]').click());
    await page.waitForFunction(() => /above the cooling setpoint \d/.test(document.querySelector('[data-ep-units]')?.textContent || ''), null, { timeout: 90000 });
    const l = await lines();
    ok(ran.want.every((w) => l.some((x) => x.text.startsWith(w.room + ' ') && x.text.includes('above the cooling setpoint ' + w.above + ' h, below the heating setpoint ' + w.below + ' h'))) && /sensor T1/.test(l.find((x) => x.why)?.text || ''), 'a line per room with its hours, the sensor\'s room marked', { l, want: ran.want });
    await page.locator('[data-ep-units]').scrollIntoViewIfNeeded();
    await shot('06-hours');
  }
  if (STAGE === 'file') {

  console.log('== the saved year file');
  await pane();
  const epw = EPW;
  if (fs.existsSync(epw)) await page.setInputFiles('[data-ep-epw]', epw);
  await page.waitForTimeout(1200);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-ep-save]')]);
  const idfPath = path.join(SHOTS, 'year.idf'); await dl.saveAs(idfPath);
  const idf = fs.readFileSync(idfPath, 'utf8');
  const cz = objects(idf).find((o) => o[0] === 'SetpointManager:SingleZone:Reheat' && o[1] === 'AHU-1 supply setpoint')?.[5] || '';
  ok(!nodeFaults(idf).length && cz.startsWith('Zone ' + other + ' ') && (idf.match(/Setpoint Not Met Time/g) || []).length === 4, 'the file runs AHU-1 from room ' + other + ' and asks for the hours of both rooms', cz);
  const engine = process.env.EP_NATIVE;
  if (engine && fs.existsSync(engine)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1617-b-'));
    fs.writeFileSync(path.join(dir, 'in.idf'), idf);
    try { execFileSync(engine, ['-w', epw, '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const err = fs.readFileSync(path.join(dir, 'eplusout.err'), 'utf8'), eso = fs.readFileSync(path.join(dir, 'eplusout.eso'), 'utf8');
    ok(/Completed Successfully/.test(err) && !/\*\*\s+(Severe|Fatal)\s+\*\*/.test(err) && /Zone Cooling Setpoint Not Met Time/.test(eso), 'the engine runs the year file the browser saved: 0 severe, 0 fatal, the hours reported', err.slice(-600));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // an edit, so that there is unsaved work for the autosave to keep
  await select('T1');
  n = await changes();
  await page.fill('[data-mp-eqz]', '1600'); await page.press('[data-mp-eqz]', 'Enter');
  ok((await changed(n + 1)) === n + 1, 'the sensor raised to 1600');
  console.log('== reload');
  await page.waitForTimeout(8000);   // the autosave
  await page.reload({ waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-autosave-recover]', { state: 'visible', timeout: 60000 });
  await page.click('[data-autosave-recover]');
  await page.waitForTimeout(5000);
  const state = () => page.evaluate(() => JSON.stringify({ eqs: window.bimcraftMepEq?.state?.eqs?.length, changes: window.bimcraftLive?.editor?.changes?.length, toggle: document.querySelector('[data-model-toggle]')?.getAttribute('aria-pressed'), dialog: !!document.querySelector('[data-autosave-dialog]'), status: [...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).filter(Boolean).join(' | ').slice(0, 400) }));
  await page.waitForFunction(() => window.bimcraftLive?.editor, null, { timeout: 90000 }).catch(() => {});
  console.log('  recovered: ' + await state());
  await modelOn().catch(async (e) => { console.log('  ' + await state()); await shot('07-fail'); throw e; });
  await select('AHU-1');
  ok((await text('[data-mp-eqsensor]')) === 'T1, in ' + other, 'after the reload (recovered work): the sensor and its link', await text('[data-mp-eqsensor]'));
  await pane();
  r = await runFrom(other, 'sensor');
  ok(r.ok, 'the table after the reload', r.got);
  await shot('07-reload');
  }
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('FAIL ' + e.message.slice(0, 900) + ' ' + (e.stack.match(/browser-energy-sensor\.mjs:\d+/g) || []).join(' ')); }
finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

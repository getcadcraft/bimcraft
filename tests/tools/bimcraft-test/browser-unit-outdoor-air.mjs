#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-unit-outdoor-air.mjs — MW.1562 on the real /lab/bimcraft page: two air handlers and a room. A unit's outdoor air and outdoor air for heating are
 * typed in Properties; the heat they need shows on the unit, in the equipment schedule (and its CSV), in the heating loads of the building and in the Room
 * loads schedule; the notes come and go; the model is saved and opened again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IFC = path.join(ROOT, 'tools/bimcraft-test/fixtures/unit-outdoor-air.ifc');
const SHOTS = path.join(ROOT, 'tmp/shots/unit-outdoor-air');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 700) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { for (const [k, v] of [['cc-fit', 'never'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off'], ['bimcraft.model.units', 'mm']]) localStorage.setItem(k, v); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const open = async (file) => {
    await page.setInputFiles('[data-file]', file);
    await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 90000 });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMepEq?.state?.eqs?.length) b.click(); });
    await page.waitForFunction(() => window.bimcraftMepEq?.state?.eqs?.length === 2, null, { timeout: 60000 });
  };
  const select = async (tag) => {
    await page.evaluate((tag) => { const M = window.bimcraftMep; M.api.host.select([M.api.kb() + window.bimcraftMepEq.state.eqs.find((e) => e.tag === tag).id]); }, tag);
    await page.waitForTimeout(900);
    await page.getByText('Properties', { exact: true }).first().click();
    await page.waitForSelector('[data-mp-eqopt="outdoorAir"]', { state: 'visible', timeout: 15000 });
  };
  const type = async (key, value) => {
    const sel = '[data-mp-eqopt="' + key + '"]';
    await page.fill(sel, value); await page.press(sel, 'Enter');
    await page.waitForTimeout(2000);
  };
  const unitText = () => page.evaluate(() => { const q = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent).join(' | '); return { heat: q('[data-mp-eqoa]'), over: q('[data-mp-eqoa-over]'), designer: q('[data-mp-eqoa-designer]'),
    oa: document.querySelector('[data-mp-eqopt="outdoorAir"]')?.value, oah: document.querySelector('[data-mp-eqopt="outdoorAirHeating"]')?.value, label: document.querySelector('[data-mp-eqopt="outdoorAirHeating"]')?.getAttribute('aria-label') }; });
  const openLoads = async () => {
    await page.evaluate(() => document.querySelector('[data-rtab="daylight"]').click());
    await page.waitForSelector('[data-energy]', { state: 'attached', timeout: 30000 });
    await page.evaluate(() => { const d = document.querySelector('[data-energy]'); if (!d.open) d.querySelector('summary').click(); });
    await page.waitForTimeout(400);
  };
  const work = async () => { await openLoads(); await page.click('[data-energy-run]'); await page.waitForSelector('[data-energy-row]', { timeout: 90000 }); await page.waitForTimeout(800); };
  const input = async (key, v) => {
    await openLoads();
    await page.evaluate(([key, v]) => { const b = document.querySelector('[data-energy-in="' + key + '"]'); b.value = v; b.dispatchEvent(new Event('change', { bubbles: true })); }, [key, v]);
    await page.waitForTimeout(800);
  };
  const loadsNow = async () => { await openLoads(); return page.evaluate(() => { const q = (s) => document.querySelector(s)?.textContent || ''; return { total: q('[data-energy-total]'), line: q('[data-energy-oa]'), plant: q('[data-energy-plant]'), twice: q('[data-energy-oa-twice]'), designer: q('[data-energy-oa-designer]'),
    rooms: [...document.querySelectorAll('[data-energy-row]')].map((tr) => tr.cells[1].textContent) }; }); };
  const watts = (s) => Number((s.match(/:\s*([\d \u202f\u00a0]+?)\s*W/) || [])[1]?.replace(/\D/g, ''));
  const schedule = async (kind) => {
    await page.evaluate(() => document.querySelector('[data-rtab="quantities"]')?.click());
    await page.evaluate((kind) => { const s = document.querySelector('[data-msched-kind]'); s.value = kind; s.dispatchEvent(new Event('change', { bubbles: true })); }, kind);
    await page.waitForTimeout(900);
    return page.evaluate(() => { const c = (s) => [...document.querySelectorAll(s)].map((x) => x.textContent); return { head: c('[data-msched] thead th'), rows: [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.cells].map((x) => x.textContent)), foot: c('[data-msched] tfoot td'), note: c('[data-schedule-note]').join(' ') }; });
  };
  const csv = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.evaluate(() => document.querySelector('[data-msched-csv]').click())]); return fs.readFileSync(await d.path(), 'utf8'); };

  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.removeItem('bimcraft.energy'));
  await open(IFC);

  console.log('== project temperatures and the loads before any outdoor air');
  await work();
  const keys = await page.evaluate(() => [...document.querySelectorAll('[data-energy] input')].map((i) => Object.entries(i.dataset).map((x) => x.join('=')).join(',') + ':' + i.value));
  console.log('        boxes ' + JSON.stringify(keys));
  await input('ti', '20'); await input('te', '-10'); await work();
  const before = await loadsNow();
  ok(before.line === '' && before.plant === '' && before.twice === '' && before.rooms.length === 1, 'no unit states outdoor air: no new line', before);

  console.log('== 500 L/s on AHU-1');
  await select('AHU-1');
  let u = await unitText();
  ok(u.heat === '' && u.oa === '' && u.oah === '' && /Outdoor air for heating \(L\/s\)/.test(u.label), 'Properties offers the two values, empty', u);
  await type('outdoorAir', '500'); u = await unitText();
  ok(u.oa === '500' && /Heat for outdoor air: 18\.1 kW/.test(u.heat) && /Designer is responsible/.test(u.designer) && u.over === '', 'on the unit: 18.1 kW', u);
  await shot('01-unit');
  let l = await loadsNow();
  if (!l.line) { await work(); l = await loadsNow(); }
  ok(watts(l.line) === 18108 && /18\.1 kW/.test(l.line), 'building line: Outdoor air at units 18 108 W', l);
  ok(Math.abs(watts(l.plant) - (Number(before.rooms[0].replace(/\D/g, '')) + 18108)) <= 1 && JSON.stringify(l.rooms) === JSON.stringify(before.rooms) && l.total === before.total, 'plant total rises by exactly the line; no room changes', [before, l]);
  ok(/counted twice/.test(l.twice) && /Designer is responsible/.test(l.designer), 'rooms at 0.5 air changes: the double counting note', l);
  await shot('02-loads');
  await input('ach', '0.2'); await work(); l = await loadsNow();
  ok(l.twice === '' && watts(l.line) === 18108, 'at 0.2 air changes the note goes', l);
  await input('ach', '0.5'); await work();
  let s = await schedule('mepeq');
  const col = (name) => s.head.findIndex((h) => h.startsWith(name));
  const row = (flow) => s.rows.find((r) => r[col('Outdoor air (')] === flow);
  ok(col('Outdoor air (L/s)') > 0 && col('Outdoor air for heating (L/s)') > 0 && col('Heat for outdoor air') > 0 && row('500')?.[col('Heat for outdoor air')] === '18.1' && row('500')?.[col('Outdoor air for heating')] === '', 'the equipment schedule: the three columns', s);
  await shot('03-schedule');

  console.log('== heating 200 L/s');
  await select('AHU-1'); await type('outdoorAirHeating', '200'); u = await unitText();
  ok(/7\.2 kW/.test(u.heat) && u.oa === '500' && u.oah === '200', 'on the unit: 7.2 kW', u);
  s = await schedule('mepeq');
  ok(row('500')?.[col('Outdoor air for heating')] === '200' && row('500')?.[col('Heat for outdoor air')] === '7.2', 'the Outdoor air column still says 500; heat 7.2', s);
  l = await loadsNow();
  ok(watts(l.line) === 7243, 'building line 7 243 W', l);

  console.log('== two units; more outdoor air than scheduled airflow');
  await select('AHU-2'); await type('outdoorAir', '900'); u = await unitText();
  ok(/32\.6 kW/.test(u.heat) && /Outdoor air 900 L\/s is more than the scheduled airflow 800 L\/s/.test(u.over), 'the unit says 900 is more than 800', u);
  await shot('04-over');
  l = await loadsNow();
  ok(watts(l.line) === 39838, 'two units add up', l);
  s = await schedule('mepeq');
  ok(Number(s.foot.at(-1)) === 39.8, 'schedule total 39.8 kW', s);
  const text = await csv();
  ok(/Outdoor air \(L\/s\),Outdoor air for heating \(L\/s\),Heat for outdoor air \(kW\)/.test(text) && /500,200,7\.2/.test(text) && /900,,32\.6/.test(text), 'the schedule CSV carries them', text);
  const rl = await schedule('roomloads');
  const rlText = await csv();
  ok(/Outdoor air at units: 39838 W/.test(rl.note) && /Heating plant total/.test(rl.note) && /Outdoor air at units: 39838 W/.test(rlText), 'the Room loads schedule and its CSV say the line and the plant total', [rl.note, rlText.slice(0, 500)]);

  console.log('== save and open again');
  const saved = await page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
  const file = path.join(SHOTS, 'saved.ifc'); fs.writeFileSync(file, saved);
  await page.reload({ waitUntil: 'networkidle' });
  await open(file);
  await select('AHU-1'); u = await unitText();
  ok(u.oa === '500' && u.oah === '200' && /7\.2 kW/.test(u.heat), 'AHU-1: the values are back', u);
  await select('AHU-2'); u = await unitText();
  ok(u.oa === '900' && u.oah === '' && /more than/.test(u.over), 'AHU-2: the values are back', u);
  await type('outdoorAir', ''); u = await unitText();
  ok(u.oa === '' && u.heat === '' && u.over === '', 'emptied: taken away', u);
  console.log('== the duct check names it (an air handler with ducts)');
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', path.join(ROOT, 'tools/bimcraft-test/fixtures/duct-inline.ifc'));
  await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMep?.state?.runs?.length) b.click(); });
  await page.waitForFunction(() => window.bimcraftMep?.state?.runs?.length === 3, null, { timeout: 60000 });
  await select('AHU-1'); await type('scheduledFlow', '800'); await select('AHU-1'); await type('outdoorAir', '900');
  await page.evaluate(() => document.querySelector('#bc-tab-calc')?.click());
  await page.waitForSelector('[data-mepcalc] [data-mepc-tab="ducts"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-tab="ducts"]').click());
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-check="ducts"]').click());
  await page.waitForSelector('[data-mepcalc] [data-mepc-unit]', { timeout: 30000 });
  const lines = await page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-mepc-unit]')].map((li) => li.textContent));
  ok(lines.some((x) => /⚠ .*AHU-1: outdoor air 900 L\/s is more than the scheduled airflow 800 L\/s/.test(x)), 'the duct check lists it with the unit air findings', lines);
  await shot('05-duct-check');
  ok(errs.length === 0, 'no page errors', errs);
} catch (e) { fail++; console.log('FAIL ' + e.message.slice(0, 600)); }
finally { await browser.close(); }
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

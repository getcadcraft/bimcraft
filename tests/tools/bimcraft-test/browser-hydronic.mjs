#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hydronic.mjs — MW.1587 on the real /lab/bimcraft page: heating and chilled water pipes sized from the loads. Model:
 * node tools/bimcraft-test/make-hydronic.mjs.   node tools/bimcraft-test/browser-hydronic.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IFC = path.join(ROOT, 'tmp/shots/hydronic/hydronic.ifc');
const SHOTS = path.join(ROOT, 'tmp/shots/hydronic');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { for (const [k, v] of [['cc-fit', 'never'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off'], ['bimcraft.model.units', 'mm']]) localStorage.setItem(k, v); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { localStorage.removeItem('bimcraft.hydronic'); localStorage.removeItem('bimcraft.energy'); });
  await page.setInputFiles('[data-file]', IFC);
  await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMepEq?.state?.eqs?.length) b.click(); });
  await page.waitForFunction(() => window.bimcraftMepEq?.state?.eqs?.length >= 7, null, { timeout: 60000 });

  const calcTab = async () => { await page.evaluate(() => { document.querySelector('[data-rtab="calc"]').click(); }); await page.waitForSelector('[data-mepcalc] [data-mepc-tab="pipes"]', { timeout: 120000 }); await page.evaluate(() => { document.querySelector('[data-mepcalc] [data-mepc-tab="pipes"]').click(); const d = document.querySelector('[data-hyd]'); if (!d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(300); };
  const click = async (sel) => { await page.evaluate((s) => document.querySelector('[data-mepcalc] ' + s).click(), sel); await page.waitForTimeout(900); };
  const set = async (key, v) => { await page.evaluate(([k, v]) => { const i = document.querySelector('[data-mepcalc] [data-hyd-field="' + k + '"]'); i.value = v; i.dispatchEvent(new Event('change')); }, [key, v]); };
  const read = () => page.evaluate(() => {
    const p = document.querySelector('[data-mepcalc]'), rows = (s) => [...p.querySelectorAll(s + ' tbody tr')].map((r) => [...r.cells].map((c) => c.textContent));
    const q = (s) => p.querySelector(s)?.textContent || '';
    return { pipes: rows('[data-hyd-pipes]'), circuits: rows('[data-hyd-circuits]'), pump: q('[data-hyd-pump]'), undecided: q('[data-hyd-undecided]'), notes: q('[data-hyd-notes]'), balancing: q('[data-hyd-balancing]'), designer: q('[data-hyd-designer]'), error: q('[data-hyd-error]'), say: q('[data-hyd-say]'), stale: q('[data-hyd-stale]') };
  });
  const calc = async () => { await calcTab(); await click('[data-hyd-calc]'); await page.waitForTimeout(600); return read(); };
  const NOM = { '1/8': 1, '1/4': 2, '3/8': 3, '1/2': 4, '3/4': 5, '1': 6, '1-1/4': 7, '1-1/2': 8, '2': 9, '2-1/2': 10, '3': 11 };
  const flows = (r) => r.pipes.map((x) => Number(x[1]));
  const proposed = (r) => r.pipes.map((x) => x[3]);

  const PART = process.env.PART === 'dash' ? 'a' : process.env.PART || 'ab';
  let r;
  if (PART.includes('a')) {
  console.log('== (b) Calculate: flows, sizes, index run, pump');
  r = await calc();
  ok(r.designer === 'Designer is responsible for confirming values', 'the designer sentence is shown', r.designer);
  ok(r.pipes.length === 9 && flows(r).every((f) => f > 0) && proposed(r).every((s) => NOM[s]), 'every connected pipe has a flow and a proposed size', r.pipes);
  const byFlow = [...r.pipes].sort((a, b) => Number(b[1]) - Number(a[1]));
  ok(NOM[byFlow[0][3]] > NOM[byFlow.at(-1)[3]], 'the main is larger than the branches', byFlow.map((x) => x[1] + ':' + x[3]));
  console.log('  circuits ' + JSON.stringify(r.circuits));
  ok(r.circuits.length === 3 && r.circuits[0][0].startsWith('R-3') && r.circuits[0][5] === 'yes', 'the index run is the farthest radiator', r.circuits);
  ok(/Pump duty: [\d.]+ l\/s at [\d.]+ kPa/.test(r.pump), 'pump flow and head shown', r.pump);
  ok(/R-1/.test(r.balancing) && /R-2/.test(r.balancing), 'the balancing list names the other circuits', r.balancing);
  console.log('== (a) outputs From the room');
  const outs = r.circuits.map((c) => c[1]);
  ok(outs.every((o) => /^\d+ \(from the room\)$/.test(o)) && new Set(outs).size > 1, 'each radiator shows its own room\'s heating load', outs);
  await shot('calc');
  await page.evaluate(() => document.querySelector('[data-mepcalc] [data-hyd-circuits] tbody tr').click());
  await page.waitForTimeout(900);
  const status = await page.evaluate(() => [...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' | '));
  const said = status.match(/[^|]*\b(\d+)\b[^|]*(element|shown|selected|picked)[^|]*/gi);
  console.log('  status after clicking the index circuit: ' + JSON.stringify(said));
  ok(/(\d+) (elements? )?(shown|selected|picked)|(shown|selected|picked)[^|]*\d+|\d+ element/i.test(status.replace(/Opened [^|]*/g, '')), 'a click on a circuit picks its pipes in the model', status.slice(0, 400));
  await shot('index');

  console.log('== (h) an undecided leg is listed and set');
  ok(/not connected to the source or a terminal/.test(r.undecided), 'the stray pipe is listed', r.undecided);
  await click('[data-hyd-set-flow]');
  r = await read();
  ok(r.undecided === '' && /not connected to the source/.test(r.notes), 'after Set as Flow it is decided (and noted as not connected)', { u: r.undecided, n: r.notes });

  console.log('== (c) 6 kW typed on R-1');
  const before = r;
  await page.evaluate(() => { const M = window.bimcraftMep; M.api.host.select([M.api.kb() + window.bimcraftMepEq.state.eqs.find((e) => e.tag === 'R-1').id]); });
  await page.waitForTimeout(900);
  await page.getByText('Properties', { exact: true }).first().click();
  await page.waitForSelector('[data-mp-eqwater="heatW"]', { state: 'visible', timeout: 15000 });
  await page.fill('[data-mp-eqwater="heatW"]', '6000'); await page.press('[data-mp-eqwater="heatW"]', 'Enter');
  await page.waitForTimeout(2000);
  r = await calc();
  const r1 = r.circuits.find((c) => c[0].startsWith('R-1'));
  ok(/^6000 \(typed\)$/.test(r1?.[1] || ''), 'R-1 shows 6000 typed', r1);
  const flowOfR1 = (t) => Number(t.circuits.find((c) => c[0].startsWith('R-1'))[2]);
  const grown = r.pipes.filter((x, i) => NOM[x[3]] > NOM[before.pipes[i]?.[3]]);
  ok(flowOfR1(r) > flowOfR1(before) * 2 && grown.length >= 1, 'its flow and its branch size grow', { grown, a: proposed(before), b: proposed(r) });

  console.log('== (d) 70/60');
  const at50 = r;
  await calcTab(); await set('ret', '60'); r = await calc();
  const sum = (t) => t.circuits.reduce((s, c) => s + Number(c[2]), 0);
  ok(Math.abs(sum(r) / sum(at50) - 2) < 0.05 && r.pipes.every((x, i) => NOM[x[3]] >= NOM[at50.pipes[i][3]]) && r.pipes.some((x, i) => NOM[x[3]] > NOM[at50.pipes[i][3]]), 'flows double and sizes grow', { ratio: sum(r) / sum(at50), a: proposed(at50), b: proposed(r) });

  console.log('== (e) Apply sizes, then Undo');
  const sizesNow = (t) => t.pipes.map((x) => x[2]);
  const was = sizesNow(r);
  await click('[data-hyd-apply]');
  let a = await read();
  ok(/Sizes applied to \d+ runs/.test(a.say) && a.pipes.every((x) => x[2] === x[3]), 'the pipes have the proposed sizes', { say: a.say, a: sizesNow(a), p: proposed(a) });
  await shot('applied');
  const dash = await page.evaluate(() => { const syms = (window.bimcraftPlan?.view?.scene?.symbols || []).filter((x) => x.dashed?.length && !x.lines?.length); return { n: syms.length }; });
  ok(dash.n >= 3, 'after Apply (legs written) the return pipes are drawn dashed on the plan', dash);
  if (process.env.PART === 'dash') { await browser.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
  console.log('== (f) the schedules');
  const schedule = async (kind) => {
    await page.evaluate(() => document.querySelector('[data-rtab="quantities"]')?.click());
    await page.evaluate((kind) => { const s = document.querySelector('[data-msched-kind]'); s.value = kind; s.dispatchEvent(new Event('change', { bubbles: true })); }, kind);
    await page.waitForTimeout(900);
    return page.evaluate(() => { const c = (s) => [...document.querySelectorAll(s)].map((x) => x.textContent); return { head: c('[data-msched] thead th'), rows: [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.cells].map((x) => x.textContent)) }; });
  };
  const sp = await schedule('pipes');
  ok(sp.head.includes('Leg') && sp.head.includes('Flow (l/s)') && sp.rows.filter((x) => x.some((c) => c === 'Return')).length >= 3 && sp.rows.some((x) => Number(x.at(-1)) > 0), 'the pipe schedule shows Leg and Flow', sp);
  const se = await schedule('mepeq');
  ok(se.head.includes('Heat output (W)') && se.rows.some((x) => x.includes('6000 / ') || x.some((c) => /6000/.test(c))), 'the equipment schedule shows outputs', se);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(2500);
  a = await calc();
  ok(JSON.stringify(sizesNow(a)) === JSON.stringify(was), 'ONE Undo puts the sizes back', { was, now: sizesNow(a) });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click('[data-hyd-csv]')]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  ok(/Pressure drop \(kPa\)/.test(text) && /Designer is responsible/.test(text) && /Pump duty/.test(text), 'CSV saved', text.slice(0, 300));

  }
  if (PART.includes('b')) {
  if (!PART.includes('a')) await calc();
  console.log('== (g) chilled water');
  await calcTab();
  await page.evaluate(() => { const s = document.querySelector('[data-hyd-system]'); s.value = 'chw'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(500);
  r = await calc();
  ok(r.circuits.length === 1 && r.circuits[0][0].startsWith('FC-1') && r.pipes.length === 2 && /Pump duty/.test(r.pump), 'the chilled water system has its own table', r);
  await shot('chilled');

  console.log('== (10) the pump in the heating workflow');
  await page.evaluate(() => document.querySelector('[data-rtab="daylight"]').click());
  await page.waitForSelector('[data-energy]', { state: 'attached', timeout: 120000 });
  await page.evaluate(() => { const d = document.querySelector('[data-energy]'); if (!d.open) d.querySelector('summary').click(); });
  await page.waitForTimeout(400);
  await page.click('[data-energy-run]');
  await page.waitForSelector('[data-energy-row]', { timeout: 180000 });
  await page.waitForTimeout(800);
  const pumpLine = await page.evaluate(() => { const d = document.querySelector('[data-hvac-flow]'); if (d && !d.open) d.querySelector('summary').click(); const p = document.querySelector('[data-hvac-pump]'); return p ? { kind: p.getAttribute('data-hvac-pump'), text: p.textContent } : null; });
  ok(pumpLine?.kind === 'drawn' && /drawn pipes/.test(pumpLine.text), 'the heating workflow shows the drawn network\'s pump duty', pumpLine);

  console.log('== (i) domestic water sizing still works');
  await calcTab();
  await page.evaluate(() => { const i = document.querySelector('[data-mepcalc] [data-mepc-field="pipes.system"]'); i.value = 'cw'; i.dispatchEvent(new Event('change')); document.querySelector('[data-mepcalc] [data-mepc-check="pipes"]').click(); });
  await page.waitForTimeout(900);
  const cw = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-mepcalc] [data-mepc-table="pipes"] tbody tr').length, said: document.querySelector('[data-mepc-say]')?.textContent }));
  ok(cw.rows >= 1, 'the cold water check answers as before', cw);

  }
  console.log('== plan');
  await page.evaluate(() => document.querySelector('[data-rtab="props"]')?.click());
  await shot('plan');
  ok(errs.length === 0, 'no page errors', errs);
} finally {
  await browser.close();
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

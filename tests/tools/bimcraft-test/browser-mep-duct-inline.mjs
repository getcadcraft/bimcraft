#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mep-duct-inline.mjs — MW.1247 on the real /lab/bimcraft page: an air handler, a main with a fire damper, two branches with volume
 * dampers and two diffusers. The critical path lists the dampers; a typed loss, a terminal's own pressure and a scheduled airflow are typed in
 * Properties; the dampers are removed. Metric, then an inch project.
 * The model: node bin/test-bimcraft-duct-inline.mjs --fixture tools/bimcraft-test/fixtures/duct-inline.ifc
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session <name> --lab --timeout 600 --with tools/bimcraft-test/fixtures/duct-inline.ifc -- tools/bimcraft-test/browser-mep-duct-inline.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IFC = path.join(ROOT, 'tools/bimcraft-test/fixtures/duct-inline.ifc');
const SHOTS = path.join(ROOT, 'tmp/shots/mep-duct-inline');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 700) + ')' : '')); } };

const browser = await launch({ webgl: true });
try {
  for (const units of ['mm', 'ftin']) {
    console.log('\n== ' + units);
    const imp = units === 'ftin';
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addCookies(labCookie());
    await ctx.addInitScript((u) => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', u); } catch (e) { /* private mode */ } }, units);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'networkidle' });
    await page.setInputFiles('[data-file]', IFC);
    await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && !window.bimcraftMep?.state?.runs?.length) b.click(); });
    await page.waitForFunction(() => window.bimcraftMep?.state?.runs?.length === 3, null, { timeout: 60000 }).catch(() => {});
    const shot = (n) => page.screenshot({ path: path.join(SHOTS, units + '-' + n + '.png') });
    const calc = async () => {
      await page.evaluate(() => document.querySelector('#bc-tab-calc')?.click());
      await page.waitForSelector('[data-mepcalc] [data-mepc-tab="ducts"]', { timeout: 20000 });
      await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-tab="ducts"]').click());
    };
    const check = async (limit) => {
      await calc();
      if (limit !== undefined) await page.evaluate((v) => { const i = document.querySelector('[data-mepcalc] [data-mepc-field="ducts.unitLimit"]'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, String(limit));
      await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-check="ducts"]').click());
      await page.waitForSelector('[data-mepcalc] [data-mepc-fan]', { timeout: 30000 });
      await page.waitForTimeout(500);
      return page.evaluate(() => { const q = (s) => [...document.querySelectorAll('[data-mepcalc] ' + s)]; return {
        fan: q('[data-mepc-fan]')[0].textContent, pa: Number((q('[data-mepc-fan]')[0].textContent.match(/needs ([\d.]+)/) || [])[1]),
        losses: q('[data-mepc-loss]').map((tr) => [tr.dataset.mepcLoss, tr.children[0].textContent, Number(tr.children[1].textContent)]),
        units: q('[data-mepc-unit]').map((li) => [li.dataset.mepcUnit, li.textContent]) }; });
    };
    const props = async () => { await page.waitForTimeout(900); await page.getByText('Properties', { exact: true }).first().click(); await page.waitForTimeout(600); };
    // select something in the model, then type in its Properties
    const select = async (what) => {
      await page.evaluate((w) => {
        const M = window.bimcraftMep, kb = M.api.kb();
        const id = w.run ? M.state.runs.find((r) => r.valves.some((v) => v.kind === w.run) && (w.run !== 'damper-volume' || r.points[0][0] < 10000)).parts[0] : window.bimcraftMepEq.state.eqs.find((e) => e.tag === w.tag).id;
        M.api.host.select([kb + id]);
      }, what);
      await props();
    };
    const type = async (sel, value) => {
      await page.waitForSelector(sel, { state: 'visible', timeout: 15000 });
      await page.fill(sel, value); await page.press(sel, 'Enter');
      await page.waitForTimeout(2500);
    };

    const a = await check();
    console.log('        ' + a.fan + ' ' + JSON.stringify(a.losses));
    const inline = a.losses.filter((x) => x[0].startsWith('damper'));
    ok(inline.map((x) => x[1]).join() === 'Fire damper,Volume damper' && inline.every((x) => x[2] > 0), 'the critical path lists Fire damper and Volume damper with their pressure', a.losses);
    ok(Math.abs(a.losses.filter((x) => x[0] !== 'total').reduce((n, x) => n + x[2], 0) - a.losses.at(-1)[2]) < (imp ? 0.03 : 0.3) && Math.abs(a.losses.at(-1)[2] - a.pa) < (imp ? 0.01 : 0.11), 'the list adds up to the fan pressure', a);
    ok(a.units.length === 1 && a.units[0][0] === 'none' && /AHU-1: no scheduled airflow typed/.test(a.units[0][1]), 'the air handler is listed once: no scheduled airflow typed', a.units);
    await shot('01-check');
    await page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-tab="missing"]').click());
    await page.evaluate(() => document.querySelector('[data-mepcalc] [data-miss-find]').click());
    await page.waitForSelector('[data-mepcalc] [data-miss-table], [data-mepcalc] [data-miss-none]', { timeout: 60000 }).catch(() => {});
    ok(await page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-miss-row="scheduled"]')].length === 1), 'Missing inputs lists the scheduled airflow');

    await select({ run: 'damper-fire' });
    const usual = await page.getAttribute('[data-mp-meplossk]', 'placeholder');
    const labels = await page.evaluate(() => ['[data-mp-meplossk]', '[data-mp-meplosspa]'].map((s) => document.querySelector(s)?.getAttribute('aria-label')));
    ok(usual === '0.15' && labels[0] === 'Fire damper: Loss coefficient' && labels[1] === 'Fire damper: or pressure loss (' + (imp ? 'in. w.g.' : 'Pa') + ')', 'Properties of the damper: the usual coefficient and the pressure box', { usual, labels });
    await shot('02-damper-props');
    await page.locator('[data-mp-meplosspa]').scrollIntoViewIfNeeded();
    await shot('02b-damper-fields');
    await type('[data-mp-meplosspa]', imp ? '0.2' : '40');
    const b = await check();
    const fire = b.losses.find((x) => x[0] === 'damper-fire');
    ok(fire && fire[1] === 'Fire damper (typed)' && Math.abs(fire[2] - (imp ? 0.2 : 40)) < 0.01 && b.pa > a.pa, 'a typed pressure is used and the row says typed', b.losses);

    await page.evaluate(() => document.querySelectorAll('[data-mepcalc] details').forEach((d) => { d.open = true; d.dispatchEvent(new Event('toggle')); }));
    const own = await page.evaluate(() => ({ head: [...document.querySelectorAll('[data-mepcalc] [data-fanpt-table="balance"] th')].map((t) => t.textContent), cells: [...document.querySelectorAll('[data-mepcalc] [data-fanpt-ownloss]')].map((t) => t.textContent) }));
    ok(own.head.some((h) => /Open damper’s own loss|Open damper's own loss/.test(h)) && own.cells.length === 2 && own.cells.every((c) => Number(c) > 0), 'the balancing table shows the open damper’s own loss beside what it takes up', own);
    await page.evaluate(() => document.querySelector('[data-mepcalc] [data-fanpt-table="balance"]')?.scrollIntoView({ block: 'center' }));
    await shot('02c-balance');

    await select({ tag: 'D-1' });
    await type('[data-mp-eqopt="terminalPa"]', imp ? '0.3' : '60');
    const c = await check();
    const term = c.losses.find((x) => x[0] === 'terminal');
    ok(term && Math.abs(term[2] - (imp ? 0.3 : 60)) < 0.01 && c.pa > b.pa, 'a diffuser’s own pressure is counted at the terminal', c.losses);
    await select({ tag: 'D-1' });
    await type('[data-mp-eqopt="terminalPa"]', '');

    await select({ tag: 'AHU-1' });
    await type('[data-mp-eqopt="scheduledFlow"]', imp ? '1060' : '500');
    const d = await check(5);
    console.log('        ' + JSON.stringify(d.units));
    ok(d.units.length === 1 && d.units[0][0] === 'equal' && /Air handler AHU-1: scheduled .*terminals .*\(96 %\): equal within 5 %/.test(d.units[0][1]), '96 % reads as equal within 5 %', d.units);
    const e = await check(3);
    console.log('        ' + JSON.stringify(e.units));
    ok(e.units[0][0] === 'short' && (imp ? /short by 43 cfm/ : /scheduled 500 L\/s, terminals 480 L\/s \(96 %\): short by 20 L\/s/).test(e.units[0][1]), 'beyond the limit: a warning, short by the difference', e.units);
    ok(await page.evaluate(() => /AHU-1/.test([...document.querySelectorAll('[data-mepcalc] [data-mepc-problems] li')].map((l) => l.textContent).join())), 'and it is in the result’s warnings');
    await shot('03-short');

    // remove every damper: the result is the plain network's
    for (const kind of ['damper-fire', 'damper-volume', 'damper-volume']) {
      await page.evaluate((k) => { const M = window.bimcraftMep; const r = M.state.runs.find((x) => x.valves.some((v) => v.kind === k)); M.api.host.select([M.api.kb() + r.parts[0]]); }, kind);
      await props();
      await page.click('[data-mp-mepdelvalve]');
      await page.waitForTimeout(3000);
    }
    const f = await check(5);
    console.log('        ' + f.fan);
    const friction = c.losses.filter((x) => x[0] === 'friction' || x[0] === 'fittings').reduce((n, x) => n + x[2], 0);
    ok(f.losses.length === 0 && Math.abs(f.pa - friction) < (imp ? 0.03 : 0.3), 'dampers removed: no list, the fan pressure is friction and fittings alone', { f, friction });
    ok(!errs.length, 'no console errors', errs);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// runs-as: root
/**
 * browser-pipespecs-eu.mjs (FX.1468): the five European starter pipe specs in the real /lab/bimcraft page.
 * Run: tools/gpu-remote/run.sh --session pipespecs-eu --lab [--local] -- tools/bimcraft-test/browser-pipespecs-eu.mjs
 *
 * A new building: Build › Pipe specs; each of the five European starters is added and its table read back (sizes, first and last
 * row, its two source pages and the read date); Save keeps them in the model. Then one run with a bend is drawn in each spec at a
 * middle size and read back from the model (material = the spec, the size, its parts) and from the plan (its label).
 * No console errors. Shots in tmp/shots/pipespecs-eu.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/pipespecs-eu');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
// key, sizes, first row, last row (name / od / wall / id), the size drawn
const EU = [
  ['en-10253-weld', 11, 'DN15 / 21.3 / 2 / 17.3', 'DN150 / 168.3 / 4.5 / 159.3', 'DN50'],
  ['copper-en1057', 13, '15 / 15 / 0.7 / 13.6', '267 / 267 / 3 / 261', '28'],
  ['ppr-sdr6', 10, 'd20 / 20 / 3.4 / 13.2', 'd125 / 125 / 20.8 / 83.4', 'd32'],
  ['pp-ht-1451', 8, 'd32 / 32 / 1.8 / 28.4', 'd160 / 160 / 3.9 / 152.2', 'd110'],
  ['pvc-kg-sn4', 8, 'd110 / 110 / 3.2 / 103.6', 'd500 / 500 / 12.3 / 475.4', 'd160'],
];
const browser = await launch({ webgl: true });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  const waitStatus = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout: 60000 });
  const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const at = async (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  const buildMenu = async () => { await page.click('[data-res-tools] summary'); };
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, kind: r.kind, mat: r.mat, size: r.size, parts: r.parts.length })));
  const num = (s) => String(Math.round(parseFloat(s) * 1000) / 1000);

  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'EU SPECS');
  await page.fill('[data-new-levels]', '1');
  await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building EU SPECS/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  console.log(await machine(page));

  // ---- the manager: each starter's table ----
  await buildMenu();
  await page.click('[data-res-tools] [data-pspec-open]');
  await page.waitForSelector('[data-pspec-dialog][open]');
  const names = {};
  for (let i = 0; i < EU.length; i++) {
    const [key, n, first, last] = EU[i];
    names[key] = await page.$eval('[data-pspec-starter] option[value="' + key + '"]', (o) => o.textContent.trim());
    await page.selectOption('[data-pspec-starter]', key);
    await page.waitForFunction((k) => document.querySelectorAll('[data-pspec-item]').length === k, i + 1);
    await page.waitForFunction((k) => document.querySelectorAll('[data-pspec-row]').length === k, n);
    const rows = await page.$$eval('[data-pspec-row]', (r) => r.map((x) => ['name', 'od', 'wall', 'id'].map((c) => x.querySelector('[data-pspec-c="' + c + '"]')?.value)));
    const rd = (r) => [r[0], num(r[1]), num(r[2]), num(r[3])].join(' / ');
    const src = await page.$$eval('[data-pspec-src] a', (a) => a.map((x) => x.href));
    const srcText = await page.textContent('[data-pspec-src]');
    const pane = await page.textContent('[data-pspec-pane]');
    const note = await page.evaluate(() => document.querySelector('[data-pspec-f="note"]')?.value || '');
    ok(rows.length === n && rd(rows[0]) === first && rd(rows[n - 1]) === last, key + ': ' + n + ' sizes, ' + first + ' … ' + last, rd(rows[0]) + ' … ' + rd(rows[n - 1]));
    ok(src.length === 2 && src.every((u) => u.startsWith('https://')) && /2026-12-26/.test(srcText) && /Designer is responsible for confirming values\./.test(note || pane) && !/null|undefined/.test(pane), key + ': two source pages, read 2026-12-26, the designer line in its note', src.join(' ') + ' | ' + srcText.slice(0, 120));
    await page.screenshot({ path: path.join(SHOTS, 'manager-' + key + '.png') });
  }
  await page.click('[data-pspec-save]');
  await settled();
  ok(/5 pipe specs saved/.test(await status()), 'Save: the five specs are kept in the model', await status());

  // ---- one run with a bend in each spec ----
  for (let i = 0; i < EU.length; i++) {
    const [key, , , , size] = EU[i], y = i * 3000;
    await buildMenu();
    await page.click('[data-mtool="pipe"]');
    const mat = await page.$$eval('[data-mep-mat] option', (o, nm) => (o.find((x) => x.textContent.trim() === 'Spec: ' + nm) || {}).value || '', names[key]);
    await page.selectOption('[data-mep-mat]', mat);
    const sizes = await page.$$eval('[data-mep-size] option', (o) => o.map((x) => x.textContent));
    await page.selectOption('[data-mep-size]', size);
    await planClick(0, y); await planClick(6000, y); await planClick(6000, y + 2000); await page.keyboard.press('Enter');
    await settled();
    const R = await runs(), r = R[R.length - 1];
    ok(mat.startsWith('spec:') && sizes.length === EU[i][1] && R.length === i + 1 && r.mat === mat && r.size === size && r.parts === 3, key + ': a run drawn at ' + size + ' (pipe, bend, pipe) is in the spec; the size list holds its ' + EU[i][1] + ' sizes', JSON.stringify(r) + ' ' + sizes.length + ' ' + await status());
  }
  const labels = await page.evaluate(() => (window.bimcraftPlan.view.scene.rooms || []).flatMap((r) => r.label || []));
  ok(EU.every((e) => labels.some((l) => l.startsWith(e[4] + ' '))), 'the plan labels each run with its size', JSON.stringify(labels).slice(0, 300));
  await page.keyboard.press('Escape');
  await page.screenshot({ path: path.join(SHOTS, 'runs.png') });
  ok(!problems.length, 'no console errors', problems.join(' | '));
} finally { await browser.close(); }
console.log(pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

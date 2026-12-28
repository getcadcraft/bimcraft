#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-acoustics-between.mjs — MW.1276 in the real /lab page: Room acoustics › Between two rooms. Three offices in a row (a door from Office 1
 * to Office 2): the shared wall, typed values, the levels and words, softer finishes, the door, a wall type with bands missing, all pairs, the CSV.
 *   tools/gpu-remote/run.sh --session mw1276 --lab --timeout 600 -- tools/bimcraft-test/browser-acoustics-between.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MODEL = path.join(ROOT, 'tools/bimcraft-test/fixtures/mw1276-offices.ifc'), OUT = path.join(ROOT, 'tmp/mw1276');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch({ webgl: false });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('bt-once')) { localStorage.setItem('bimcraft.model.units', 'm'); localStorage.removeItem('bimcraft.acoustics'); sessionStorage.setItem('bt-once', '1'); } } catch (e) { /* none */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const waitStatus = (re, timeout = 90000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const openModel = async () => { await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' }); await page.setInputFiles('[data-file]', MODEL); await waitStatus(/^Opened /); await page.click('[data-eg49-details] summary'); await page.waitForSelector('[data-eg49-rooms] tbody tr'); };
const text = async (sel) => ((await page.$(sel)) ? (await page.textContent(sel)).trim() : null);
const pick = async (sel, part) => { const v = await page.$eval(sel, (s, p) => [...s.options].find((o) => o.textContent.includes(p))?.value, part); await page.selectOption(sel, v); await page.waitForTimeout(400); };
const options = (sel) => page.$$eval(sel + ' option', (o) => o.map((x) => x.textContent));
const fill = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await page.waitForTimeout(400); };
const levels = async () => { const m = /Normal voice: about (-?\d+) dB\(A\) in .*?\. Raised voice: about (-?\d+) dB\(A\)/.exec(await text('[data-eg49-bt-levels]') || ''); return m ? [Number(m[1]), Number(m[2])] : null; };
const pairsTable = () => page.$$eval('[data-eg49-bt-all] tbody tr', (r) => r.map((x) => [...x.children].map((c) => c.textContent)));

try {
  await openModel();
  await page.click('[data-eg49-between] summary');
  await page.waitForSelector('[data-eg49-bt-from]');
  ok((await options('[data-eg49-bt-from]')).length === 3, 'three rooms can be the talking room', await options('[data-eg49-bt-from]'));
  await pick('[data-eg49-bt-from]', 'Office 1');
  let to = await options('[data-eg49-bt-to]');
  ok(to.length === 1 && /Office 2/.test(to[0]), 'from Office 1 only the room that shares a wall is offered', to);
  await pick('[data-eg49-bt-from]', 'Office 2');
  to = await options('[data-eg49-bt-to]');
  ok(to.length === 2, 'from the middle office both neighbors are offered', to);
  await pick('[data-eg49-bt-from]', 'Office 1');
  await pick('[data-eg49-bt-to]', 'Office 2');
  const area = await text('[data-eg49-bt-area]');
  ok(/Shared wall: 11[.,]4\d? m/.test(area), 'the shared wall area comes from the model', area);
  ok(await page.$eval('[data-eg49-bt-wall]', (s) => s.value) === 'typed' && !(await page.$('[data-eg49-bt-levels]')), 'a layered wall is not guessed: typed values, no figure yet');
  ok(/no value at 125, 250, 500, 1000, 2000, 4000 Hz/.test(await text('[data-eg49-bt-missing]') || ''), 'and it says which bands are missing', await text('[data-eg49-bt-missing]'));
  ok(/every wall of this type/.test(await text('[data-eg49-bt-shared]') || ''), 'the panel says the wall values are shared by walls of the same type');
  const R = [22, 33, 42, 47, 44, 46];
  for (let i = 0; i < 6; i++) await fill('[data-eg49-bt-r="' + i + '"]', R[i]);
  const l1 = await levels(), say = await text('[data-eg49-bt-say]');
  console.log('  levels: ' + JSON.stringify(l1) + ' · ' + say + ' · ' + await text('[data-eg49-bt-diff]'));
  ok(l1 && l1[0] >= 25 && l1[0] <= 31 && Math.abs(l1[1] - l1[0] - 6) <= 1, 'normal voice about 28 dB(A), raised about 6 more', l1);
  ok(say === 'A normal voice is heard but not understood; a raised voice is understood in part.', 'the plain line at 35 dB(A) background', say);
  const dRow = await page.$$eval('[data-eg49-bt-d]', (c) => c.map((x) => Number(x.textContent)));
  ok(dRow.length === 6 && dRow.every((v, i) => Math.abs(v - R[i]) <= 6), 'a level difference for each band, near R', dRow);
  ok(/Sound also goes round a wall/.test(await text('[data-eg49-bt-limit]')), 'the limit is under the result');
  await fill('[data-eg49-bt-bg]', 20);
  ok(/heard and understood/.test(await text('[data-eg49-bt-say]')), 'a quiet listening room: speech is understood', await text('[data-eg49-bt-say]'));
  await fill('[data-eg49-bt-bg]', 35);

  // softer finishes in Office 2 (the finishes of the reverberation table)
  await pick('[data-eg49-select]', 'Office 2');
  await page.selectOption('[data-eg49-finish="floor"]', 'carpet'); await page.waitForTimeout(300);
  await page.selectOption('[data-eg49-finish="ceiling"]', 'ceiling-tile'); await page.waitForTimeout(500);
  const l2 = await levels();
  ok(l2 && l2[0] < l1[0] && l2[1] < l1[1], 'softer finishes in the listening room: the levels fall', [l1, l2]);

  // the door
  ok(!!(await page.$('[data-eg49-bt-door]')) && !(await page.$('[data-eg49-bt-weak]')), 'the door is offered, not yet counted');
  await page.click('[data-eg49-bt-door]'); await page.waitForTimeout(500);
  const l3 = await levels();
  ok(l3 && l3[0] > l2[0] + 5, 'door counted: the levels rise', [l2, l3]);
  ok(/door is the weak part/.test(await text('[data-eg49-bt-weak]') || ''), 'and it says the door is the weak part');
  ok(await page.inputValue('[data-eg49-bt-doorr]') === '20', 'the door has a default of 20 dB');
  await fill('[data-eg49-bt-doorr]', 35);
  const l4 = await levels();
  ok(l4 && l4[0] < l3[0], 'a better door lowers the level', [l3, l4]);
  await fill('[data-eg49-bt-doorr]', 20);
  const clipped = await page.$$eval('[data-eg49-between] input[data-eg49-bt-r], [data-eg49-between] [data-eg49-bt-bg], [data-eg49-between] [data-eg49-bt-doorr], [data-eg49-bt-bands]', (n) => { const box = document.querySelector('[data-eg49-between]').getBoundingClientRect(); return n.filter((x) => { const r = x.getBoundingClientRect(); return r.right > box.right + 2 || r.width < 40; }).length; });
  ok(clipped === 0, 'the fields and the band table fit the narrow panel', clipped);
  await page.screenshot({ path: path.join(OUT, 'between.png'), fullPage: false });
  await (await page.$('[data-eg49-bt-bands]')).screenshot({ path: path.join(OUT, 'between-bands.png') });
  await (await page.$('[data-eg49-between]')).screenshot({ path: path.join(OUT, 'between-fold.png') });

  // all pairs, worst first, CSV (both walls are the same type, so they share the values)
  let rows = await pairsTable();
  ok(rows.length === 2 && Number(rows[0][6]) > Number(rows[1][6]) && /door counted/.test(rows[0][4]) && /no door/.test(rows[1][4]), 'two pairs, the one with the door first', rows.map((r) => [r[0], r[1], r[4], r[6]]));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-eg49-bt-csv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  console.log(csv);
  ok(/-between-rooms\.csv$/.test(dl.suggestedFilename()) && csv.trim().split('\r\n').length === 3 && /Talking in,Listening in/.test(csv) && /Office 3/.test(csv), 'the CSV has a header and both pairs', dl.suggestedFilename());

  // a wall type from the list: the mass law leaves the high bands of a board empty
  await page.selectOption('[data-eg49-bt-wall]', 'gypsum'); await page.waitForTimeout(500);
  await fill('[data-eg49-bt-h]', 12.5);
  for (let i = 0; i < 6; i++) await fill('[data-eg49-bt-r="' + i + '"]', '');
  const ph = await page.$$eval('[data-eg49-bt-r]', (i) => i.map((x) => x.placeholder));
  ok(ph[0] !== '' && ph[4] === '' && ph[5] === '' && /2000, 4000 Hz/.test(await text('[data-eg49-bt-missing]') || ''), 'gypsum board: estimates up to the critical range, none above, and it says so', [ph, await text('[data-eg49-bt-missing]')]);
  await fill('[data-eg49-bt-r="4"]', 30); await fill('[data-eg49-bt-r="5"]', 33);
  ok(!!(await levels()), 'typing the missing bands gives a figure', await levels());
  await page.selectOption('[data-eg49-bt-wall]', 'typed'); await page.waitForTimeout(500);
  await fill('[data-eg49-bt-thirds]', '30 30 30 35 35 35 40 40 40 45 45 45 45 45 45 45');
  ok(await page.inputValue('[data-eg49-bt-r="0"]') === '30' && await page.inputValue('[data-eg49-bt-r="3"]') === '45', 'sixteen third-octave values fill the six bands', await page.$$eval('[data-eg49-bt-r]', (i) => i.map((x) => x.value)));
  const l5 = await levels();

  // kept across a reload
  await openModel();
  await page.waitForSelector('[data-eg49-bt-from]');
  await pick('[data-eg49-bt-from]', 'Office 1');
  ok(JSON.stringify(await levels()) === JSON.stringify(l5) && await page.isChecked('[data-eg49-bt-door]'), 'the fold, wall values and door are kept after a reload', [l5, await levels()]);
  ok(!problems.length, 'no page errors', problems.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL ' + e.message); try { await page.screenshot({ path: path.join(OUT, 'fail.png') }); } catch (x) { /* none */ } }
await browser.close();
console.log('mw1276 browser: ' + pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

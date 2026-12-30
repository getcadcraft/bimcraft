#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-parquet.mjs: the Parquet files (MW.1325) in the real lab page /lab/bimcraft: the issue package of a model with 50 or
 * more elements of 4 classes, and Download Parquet on Quantity totals and on the Find table. Each file is read with
 * parquet-read.mjs and compared with its CSV; with pyarrow or duckdb on the machine it is opened with that too.
 *
 *   tools/gpu-remote/run.sh --session mw1325 --lab -- tools/bimcraft-test/browser-parquet.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { launch, labCookie, remote, BASE } from '../gpu-remote/browser.mjs';
import { readParquet, readCsv, sameAsCsv } from './parquet-read.mjs';

// gpu-with: tools/gpu-remote
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== '' ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-pq-'));
const SHOTS = path.join(process.cwd(), 'tmp', 'mw1325-shots'); fs.mkdirSync(SHOTS, { recursive: true });

const browser = await launch({ webgl: true });
console.log(remote ? 'on workstation11a, ' + browser.version() : 'on the server, ' + browser.version());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(45000);
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
const T = (ms) => page.waitForTimeout(ms);
const save = async (click, as) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click()]);
  const f = path.join(TMP, as); await dl.saveAs(f);
  return { name: dl.suggestedFilename(), file: f, data: fs.readFileSync(f) };
};
const clickAll = (sel) => page.evaluate((s) => { const b = document.querySelector(s); for (let d = b.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; b.click(); }, sel);
const parquets = [];
const keepPq = (f, rows) => parquets.push({ file: f, rows });

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await T(3000);
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Parquet house'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await T(1500);
  await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js');
    const A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0].guid;
    const seg = (a, b) => ({ a, b });
    await A.commit(OPS.drawWalls({ storey: L, segs: [...Array.from({ length: 24 }, (_, i) => seg([i * 3000, 0], [i * 3000 + 2500, 0])), seg([0, -9000], [6000, -9000]), seg([6000, -9000], [6000, -3000]), seg([6000, -3000], [0, -3000]), seg([0, -3000], [0, -9000])], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls' });
    const walls = OPS.snapshotModel(A.ed()).walls.filter((w) => Math.abs(w.a[1]) < 1);
    for (const [i, w] of walls.entries()) if (i < 24) await A.commit(OPS.placeOpening({ wall: w.guid, typeKey: i < 16 ? 'door-single' : 'win-casement', offset: i < 16 ? 200 : 600, face: 'left' }), { label: 'Opening' });
    await A.commit(OPS.placeFloor({ storey: L, seed: [3000, -6000], mode: 'room', kind: 'concrete' }), { label: 'Floor' });
  });
  await T(3000);
  const nEls = await page.evaluate(() => window.bimcraftModels.list().find((m) => m.active).elements);
  ok(nEls >= 50, 'a model with 50 or more elements: ' + nEls);

  console.log('== record an issue with the package');
  await page.evaluate(() => { const d = document.querySelector('[data-issues-details]'); d.open = true; d.scrollIntoView({ block: 'start' }); });
  await page.waitForSelector('[data-il]');
  await page.click('[data-il-issue]');
  await page.waitForSelector('[data-il-form]');
  await page.fill('[data-il-code]', 'A'); await page.fill('[data-il-name]', 'Council');
  await page.evaluate(() => { const s = document.querySelector('[data-il-snapshot]'); if (s?.checked) s.click(); const p = document.querySelector('[data-il-pack]'); if (!p.checked) p.click(); });
  const zipped = await save(() => page.click('[data-il-issue-go]'), 'a.zip');
  const b64 = zipped.data.toString('base64');
  const entries = await page.evaluate(async (b64) => {
    const { unzip } = await import('/assets/apps/bimcraft/dev/bcf.js');
    const m = await unzip(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return (m instanceof Map ? [...m] : Object.entries(m)).map(([n, d]) => { const u = d.data || d; let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return [d.name || n, btoa(s)]; });
  }, b64);
  const files = new Map(entries.map(([n, d]) => [n, Buffer.from(d, 'base64')]));
  ok(files.has('03-elements.parquet') && files.has('03-elements.csv') && files.has('04-quantities.parquet'), 'the zip holds the Parquet files: ' + zipped.name, [...files.keys()]);
  ok(files.get('00-cover.txt').toString('utf8').includes('03-elements.parquet'), 'the cover names them', files.get('00-cover.txt').toString('utf8'));
  for (const n of ['03-elements', '04-quantities']) {
    const pq = readParquet(files.get(n + '.parquet')), diff = sameAsCsv(pq, files.get(n + '.csv').toString('utf8'));
    ok(!diff, n + '.parquet reads back as the CSV: ' + pq.numRows + ' rows, ' + pq.names.length + ' columns', diff);
    const f = path.join(TMP, n + '.parquet'); fs.writeFileSync(f, files.get(n + '.parquet')); keepPq(f, pq.numRows);
    if (n === '03-elements') {
      const classes = new Set(pq.columns[1]);
      console.log('   columns: ' + pq.names.map((h, i) => h + ':' + pq.types[i]).join(', '));
      ok(pq.numRows === nEls && classes.size >= 4, 'a row an element, 4 or more classes: ' + [...classes].join(' '), pq.numRows);
      ok(pq.columns.slice(5).some((c) => c.includes(null)) && pq.types.slice(5).includes('double'), 'quantities are numbers; elements without one hold a null');
    }
  }

  console.log('== Quantity totals: CSV and Parquet');
  await page.evaluate(() => { const d = document.querySelector('[data-qto-details]'); d.open = false; d.open = true; d.scrollIntoView({ block: 'start' }); });
  await page.waitForSelector('[data-qto-view]');
  for (const view of ['totals', 'rows', 'spaces']) {
    await page.selectOption('[data-qto-view]', view);
    await page.waitForSelector('[data-qto-parquet]');
    await T(500);
    const csv = await save(() => clickAll('[data-qto-csv]'), view + '.csv'), pqf = await save(() => clickAll('[data-qto-parquet]'), view + '.parquet');
    const pq = readParquet(pqf.data), diff = sameAsCsv(pq, csv.data.toString('utf8'));
    ok(/\.parquet$/.test(pqf.name) && !diff, view + ': ' + pqf.name + ' says what ' + csv.name + ' says (' + pq.numRows + ' rows)', diff);
    keepPq(pqf.file, pq.numRows);
    if (view === 'rows') { await page.locator('[data-qto-parquet]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, 'qto.png') }); }
  }

  console.log('== the Find table: CSV and Parquet');
  await page.evaluate(() => { const d = document.querySelector('[data-find-details]'); d.open = false; d.open = true; });
  await page.waitForSelector('[data-find-everything]', { state: 'attached' });
  await clickAll('[data-find-everything]');
  await page.waitForSelector('[data-ftb-parquet]');
  await T(1000);
  const fc = await save(() => page.click('[data-ftb-csv]'), 'found.csv'), fp = await save(() => page.click('[data-ftb-parquet]'), 'found.parquet');
  const found = readParquet(fp.data), lines = readCsv(fc.data.toString('utf8'));
  const [head, , ...rows] = lines;   // the CSV's second line is the column kinds, which is not data
  const diff = sameAsCsv(found, [head, ...rows].map((r) => r.map((c) => '"' + c.replace(/"/g, '""') + '"').join(',')).join('\r\n') + '\r\n');
  ok(/ found\.parquet$/.test(fp.name) && !diff, fp.name + ' says what the table CSV says (' + found.numRows + ' rows, ' + found.names.length + ' columns)', diff);
  keepPq(fp.file, found.numRows);
  await page.screenshot({ path: path.join(SHOTS, 'find.png') });

  console.log('== another Parquet reader, if the machine has one');
  const code = 'import sys\ntry:\n import pyarrow.parquet as pq\n t = pq.read_table(sys.argv[1])\n print("pyarrow", t.num_rows, t.num_columns)\nexcept ImportError:\n import duckdb\n r = duckdb.sql("select * from read_parquet(\'" + sys.argv[1].replace(chr(92), "/") + "\')").fetchall()\n print("duckdb", len(r))\n';
  let reader = '';
  for (const exe of ['python', 'python3']) {
    const p = spawnSync(exe, ['-I', '-c', 'try:\n import pyarrow\n print("pyarrow")\nexcept ImportError:\n import duckdb\n print("duckdb")'], { encoding: 'utf8', timeout: 30000 });
    if (p.status === 0) { reader = exe; break; }
  }
  if (!reader) console.log('   neither pyarrow nor duckdb on this machine: not checked');
  else for (const { file, rows: n } of parquets) {
    const p = spawnSync(reader, ['-I', '-c', code, file], { encoding: 'utf8', timeout: 60000 });
    ok(p.status === 0 && Number(p.stdout.split(' ')[1]) === n, path.basename(file) + ': ' + p.stdout.trim(), (p.stderr || '').slice(-400));
  }
  ok(!problems.length, 'no page errors', problems.slice(0, 5));
} catch (e) { ok(false, 'the run stopped', String(e.stack || e).split('\n').slice(0, 6).join(' | ')); await page.screenshot({ path: path.join(SHOTS, 'stopped.png') }).catch(() => {}); }
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

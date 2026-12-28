#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ids-results.mjs — MW.1608 in the lab: the objects under each IDS specification, the filters, the model colored by pass or
 * fail (3D and plan), the HTML / XLSX / PDF reports, Make issues. Sample house fixtures/showcase/bimcraft-house.ifc with a FireRating
 * added to three of its doors and a non-Latin door name (in a temporary copy).
 *   node tools/bimcraft-test/browser-ids-results.mjs [--shots <dir>]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TMPD = fs.mkdtempSync(path.join(os.tmpdir(), 'ids-res-'));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + d + ')' : '')); } };

// the sample house: doors 1060, 1352, 2521 get Pset_DoorCommon.FireRating (the other four lack it); door 2733 gets a non-Latin name
let ifc = fs.readFileSync(path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc'), 'utf8');
let next = 990000;
for (const pset of ['#1187', '#1429', '#2694']) {
  const re = new RegExp('^' + pset + "=(IFCPROPERTYSET\\('.{22}',#5,'Pset_DoorCommon',\\$,\\(#\\d+,#\\d+)\\)\\);", 'm');
  if (!re.test(ifc)) throw new Error('fixture changed: ' + pset);
  ifc = ifc.replace(re, (m, head) => '#' + next + "=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('30'),$);\n" + pset + '=' + head + ',#' + next++ + '));');
}
for (const pset of ['#2807', '#2916', '#3025', '#3135']) {
  const re = new RegExp('^' + pset + "=(IFCPROPERTYSET\\('.{22}',#5,'Pset_DoorCommon',\\$,\\(#\\d+,#\\d+)\\)\\);", 'm');
  if (!re.test(ifc)) throw new Error('fixture changed: ' + pset);
  ifc = ifc.replace(re, (m, head) => '#' + next + "=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL(''),$);\n" + pset + '=' + head + ',#' + next++ + '));');
}
ifc = ifc.replace(/('0otZ4oiuv98w1YXOseDOcK',#5,)'Single swing door'/, "$1'Drzwi \\X2\\0141\\X0\\azienka'");
const spec = (name, extra, appl, req) => '<specification name="' + name + '" ifcVersion="IFC4 IFC4X3_ADD2"' + extra + '><applicability ' + (name.startsWith('No ') ? 'minOccurs="0" maxOccurs="0"' : 'minOccurs="1" maxOccurs="unbounded"') + '>' + appl + '</applicability>' + (req ? '<requirements>' + req + '</requirements>' : '') + '</specification>';
const sv = (v) => '<simpleValue>' + v + '</simpleValue>';
const entity = (n) => '<entity><name>' + sv(n) + '</name></entity>';
const IDS_TEXT = '<?xml version="1.0" encoding="UTF-8"?><ids xmlns="http://standards.buildingsmart.org/IDS" xmlns:xs="http://www.w3.org/2001/XMLSchema"><info><title>Results IDS</title><version>2</version><author>a@example.com</author></info><specifications>'
  + spec('Walls have a name', '', entity('IFCWALL'), '<attribute><name>' + sv('Name') + '</name></attribute>')
  + spec('Doors have a fire rating', ' description="Every door states its rating"', entity('IFCDOOR'), '<property dataType="IFCLABEL"><propertySet>' + sv('Pset_DoorCommon') + '</propertySet><baseName>' + sv('FireRating') + '</baseName></property>')
  + spec('No patio slab', '', entity('IFCSLAB') + '<attribute><name>' + sv('Name') + '</name><value>' + sv('Patio') + '</value></attribute>', '')
  + '</specifications></ids>';

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimidsres'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const R = '[data-ids-results] ';
const step = (m) => console.log('== ' + m + ' (' + Math.round(process.uptime()) + 's)');
const listed = () => page.evaluate(() => { const p = document.querySelector('[data-ids-shown]'); return { failed: Number(p?.dataset.failed), passed: Number(p?.dataset.passed), rows: document.querySelectorAll('[data-ids-obj]').length, failedRows: document.querySelectorAll('[data-ids-obj="failed"]').length, perSpec: [...document.querySelectorAll('[data-ids-specs] > li')].map((l) => l.querySelectorAll('[data-ids-obj]').length) }; });
const choose = async (f, v) => { if (f === 'text') await page.fill(R + '[data-ids-f="text"]', v); else await page.selectOption(R + '[data-ids-f="' + f + '"]', v); await page.waitForTimeout(400); };
const colors = () => page.evaluate(() => {
  const v = window.bimcraftPicture.viewer(), c = v.colorMap, ids = window.bimcraftIds.results.state(), kb = 0;
  const count = {}; for (const x of c?.values() || []) count[x] = (count[x] || 0) + 1;
  const pv = window.bimcraftPlan?.view, lg = pv?.lookOf?.();
  return { on: ids.on, counts: ids.counts, painted: count, size: c?.size || 0, plan: lg?.look || null, planSame: !!lg && !!c && [...lg.colorOf].every(([k, x]) => c.get(k) === x) };
});
const save = async (fmt) => { const [dl] = await Promise.all([page.waitForEvent('download'), page.click(R + '[data-ids-save="' + fmt + '"]')]); const f = path.join(TMPD, dl.suggestedFilename()); await dl.saveAs(f); return { name: dl.suggestedFilename(), file: f, bytes: fs.readFileSync(f) }; };
const RED = '#e8756b', GREEN = '#5cb874', GREY = '#b4b7bb';

try {
  step('open');
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 150000 });
  await page.waitForFunction(() => window.ccProblems && window.bimcraftIds && window.bimcraftPicture);
  await page.setInputFiles('[data-file]', { name: 'house.ifc', mimeType: 'application/x-step', buffer: Buffer.from(ifc) });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  await page.evaluate(() => { let p = document.querySelector('[data-ids-details]'); while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; } });
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.waitForFunction(() => window.bimcraftPlan?.view, null, { timeout: 30000 }).catch(() => {});
  await page.click('[data-model-layout="split"]').catch(() => {});
  await page.setInputFiles('[data-ids-input]', { name: 'results.ids', mimeType: 'application/xml', buffer: Buffer.from(IDS_TEXT) });
  await page.waitForSelector(R + '[data-ids-obj]');
  step('list');
  let l = await listed();
  ok(l.failed === 5 && l.passed === 16 && l.perSpec.join() === '13,7,1', 'objects under each specification: 13 walls, 7 doors (4 failed), 1 prohibited slab', JSON.stringify(l));
  const firstDoor = await page.textContent('[data-ids-specs] > li:nth-child(2) [data-ids-obj]');
  ok(/Door/.test(firstDoor) && /FireRating/.test(firstDoor) && /Failed/.test(firstDoor), 'failed rows first, with class, name and the requirement', firstDoor);
  await page.click('[data-ids-specs] > li:nth-child(2) [data-ids-obj] button');
  await page.waitForFunction(() => window.bimcraftPicture.viewer().selection.size === 1);
  ok(true, 'a click selects the object');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'list.png') });
  step('filters');
  await choose('result', 'failed');
  l = await listed();
  ok(l.failed === 5 && l.passed === 0 && l.rows === 5 && l.failedRows === 5, 'Result failed: only failed rows, counts follow', JSON.stringify(l));
  await choose('req', 'property');
  l = await listed();
  ok(l.rows === 4 && l.perSpec.join() === '0,4,0', 'Requirement property: only those', JSON.stringify(l));
  await choose('req', ''); await choose('result', 'all');
  await choose('text', 'łazienka');
  l = await listed();
  ok(l.rows === 1 && l.failed === 1, 'text: a door\'s name, that row', JSON.stringify(l));
  await choose('text', '');
  step('colors');
  const before = await colors();
  ok(before.size === 0, 'no colors before', JSON.stringify(before));
  await page.click(R + '[data-ids-color]');
  await page.waitForSelector(R + '[data-ids-keys]');
  let c = await colors();
  ok(c.painted[RED] === 5 && c.painted[GREEN] === 16 && c.painted[GREY] > 0 && c.plan === 'ids' && c.planSame, 'failing red (5), passing green (16), the rest grey, in 3D and in the plan', JSON.stringify(c));
  ok(/Failed: 5/.test(await page.textContent(R + '[data-ids-key="fail"]')), 'the key with counts');
  if (SHOTS) {
    await page.evaluate(() => { const v = window.bimcraftPicture.viewer(); v.select([]); v.view('iso'); v.frameKeys([...v.colorMap].filter(([, c]) => c !== '#b4b7bb').map(([k]) => k)); });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(SHOTS, 'colors.png') });
    await page.click('[data-model-layout="plan"]');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SHOTS, 'plan.png') });
    const red = await page.evaluate(() => { const c = window.bimcraftPlan.view.ctx.canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 232) < 12 && Math.abs(d[i + 1] - 117) < 14 && Math.abs(d[i + 2] - 107) < 14) n++; return n; });
    ok(red > 20, 'the plan paints failing doors red (' + red + ' pixels)');
    await page.click('[data-model-layout="split"]');
  }
  await choose('spec', '1');
  c = await colors();
  ok(c.painted[RED] === 4 && c.painted[GREEN] === 3, 'one specification: only its objects colored', JSON.stringify(c.painted));
  await choose('spec', '');
  await page.click(R + '[data-ids-color]');
  c = await colors();
  ok(!c.on && c.size === 0 && c.plan !== 'ids', 'Clear: the look from before is back', JSON.stringify(c));
  await page.click(R + '[data-ids-color]');
  await page.evaluate(() => window.bimcraftColor?.set?.('cls')).catch(() => {});
  step('reports');
  if (!(await colors()).on) await page.click(R + '[data-ids-color]');
  const html = await save('html');
  const h = html.bytes.toString('utf8');
  ok(/house-ids-report\.html/.test(html.name) && h.includes('Results IDS') && h.includes('Łazienka'.slice(0, 1) + 'azienka') && (h.match(/<h3>/g) || []).length === 3 && h.includes('Every door states its rating'), 'HTML report: summary, specifications, the three failure sections', html.name);
  const x = await save('xlsx');
  const py = path.join(TMPD, 'x.py');
  fs.writeFileSync(py, 'import sys,zipfile,re\nz=zipfile.ZipFile(sys.argv[1])\nprint(",".join(re.findall(r\'<sheet name="([^"]+)"\', z.read("xl/workbook.xml").decode())))\nfor i in (2,3):\n    print(z.read("xl/worksheets/sheet%d.xml"%i).decode().count("<row "))\n');
  const xo = execFileSync('python3', ['-I', py, x.file], { encoding: 'utf8' }).trim().split('\n');
  ok(xo[0] === 'Summary,Specifications,Failures' && xo[1] === '4' && xo[2] === '6', 'XLSX: three sheets; 3 specifications and 5 failures, as the panel', JSON.stringify(xo));
  const pdf = await save('pdf');
  ok(pdf.bytes.slice(0, 4).toString() === '%PDF', 'PDF saved', pdf.name);
  try {
    const text = execFileSync('pdftotext', ['-layout', pdf.file, '-'], { encoding: 'utf8' });
    ok(text.includes('Łazienka') && /IDS check report/.test(text) && /Failures/.test(text), 'PDF: summary, failures, and the non-Latin letter prints', text.slice(0, 200));
  } catch (e) { console.log('  (pdftotext not available: ' + e.message.split('\n')[0] + ')'); }
  fs.copyFileSync(pdf.file, '/tmp/mw1608-report.pdf');
  await choose('result', 'failed');
  const hf = (await save('html')).bytes.toString('utf8');
  ok(hf.includes('Filtered: Result: Failed'), 'a filtered report names the filter');
  await page.check(R + '[data-ids-everything]');
  ok(!(await save('html')).bytes.toString('utf8').includes('Filtered: '), 'Save everything ignores the filters');
  await choose('result', 'all');
  step('a door passes after an edit');
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read', 'edit', 'export'] }));
  const set = await page.evaluate(() => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools.call', params: { name: 'element_set', arguments: { guid: '0otZ4oiuv98w1YXOseDOcK', set: 'Pset_DoorCommon', property: 'Reference', value: 'x' } } }, 's', { name: 'Test', version: '1' }));
  ok(!set.result?.isError, 'edit through the assistant tools', JSON.stringify(set).slice(0, 200));
  const set2 = await page.evaluate(() => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 2, method: 'tools.call', params: { name: 'element_set', arguments: { guid: '0otZ4oiuv98w1YXOseDOcK', set: 'Pset_DoorCommon', property: 'FireRating', value: '30' } } }, 's', { name: 'Test', version: '1' }));
  console.log('   element_set FireRating: ' + JSON.stringify(set2.result?.structuredContent || set2.result?.content?.[0]?.text).slice(0, 250));
  await page.waitForFunction(() => window.bimcraftIds.session.state.result?.counts.failedElements === 4, null, { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(1200);
  l = await listed();
  c = await colors();
  ok(l.failed === 4 && c.painted[RED] === 4 && c.painted[GREEN] === 17, 'the list and the colors follow the edit', JSON.stringify({ l, c: c.painted }));
  step('assistant report');
  const [dlr, rep] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 3, method: 'tools.call', params: { name: 'ids_check', arguments: { report: { format: 'pdf' } } } }, 's', { name: 'Test', version: '1' }))]);
  ok(!rep.result?.isError && /ids-report\.pdf$/.test(dlr.suggestedFilename()) && rep.result.structuredContent.report.bytes > 1000, 'ids_check saves a report', JSON.stringify(rep).slice(0, 200));
  step('Make issues, saved file');
  await choose('result', 'passed');
  await page.click('[data-ids-make]');
  await page.waitForTimeout(2500);
  const status = await page.textContent('[data-status]');
  ok(/issue/i.test(status), 'Make issues still makes them', status);
  c = await colors();
  ok(c.on && c.size > 0, 'colors stay on after making issues', JSON.stringify(c.painted));
  await choose('result', 'all');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const saved = path.join(TMPD, 'saved.ifc'); await dl.saveAs(saved);
  const st = fs.readFileSync(saved, 'utf8');
  ok(!/IFCCOLOURRGB\('',0\.909/.test(st) && !st.includes('e8756b') && !st.includes('5cb874'), 'the saved model carries no IDS colors');
  step('panel closed');
  await page.evaluate(() => { document.querySelector('[data-ids-details]').open = false; });
  await page.waitForTimeout(500);
  c = await colors();
  ok(!c.on && c.size === 0, 'closing the panel takes the colors off', JSON.stringify(c));
  await page.evaluate(() => { document.querySelector('[data-ids-details]').open = true; });
  await page.waitForSelector(R + '[data-ids-color]');
  await page.click(R + '[data-ids-color]');
  await page.click('[data-ids-forget]');
  await page.waitForTimeout(800);
  c = await colors();
  ok(!c.on && c.size === 0, 'forgetting the check takes the colors off', JSON.stringify(c));
  step('reopen in a fresh tab');
  const p2 = await ctx.newPage();   // the first tab has an unsaved change (the forgotten IDS): it would ask before opening another file
  p2.setDefaultTimeout(60000);
  p2.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.close({ runBeforeUnload: false });
  await p2.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await p2.waitForFunction(() => window.bimcraftIds && window.bimcraftPicture);
  await p2.setInputFiles('[data-file]', saved);
  await p2.waitForFunction(() => /^Opened saved/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await p2.waitForTimeout(2000);
  const re = await p2.evaluate(() => ({ size: window.bimcraftPicture.viewer().colorMap?.size || 0, on: window.bimcraftIds.results.state().on, pset: !!window.bimcraftIds.session }));
  ok(!re.on && re.size === 0, 'reopened: no colors', JSON.stringify(re));
  const real = errors.filter((e) => !/429 .*\/api\/v1\/hardware/.test(e));   // the lab's rate limit on an unrelated call
  ok(!real.length, 'no page errors', real.slice(0, 3).join(' | '));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message).slice(0, 700));
  console.log('  errors: ' + errors.slice(0, 5).join(' | '));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {});
} finally {
  await browser.close();
  fs.rmSync(TMPD, { recursive: true, force: true });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

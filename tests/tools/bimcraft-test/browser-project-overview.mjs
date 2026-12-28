#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-project-overview.mjs: MW.1638 Project overview on the real /lab/bimcraft page, headless.
 *   node tools/bimcraft-test/browser-project-overview.mjs [a|b|c]   (on the lab server; elsewhere through tools/gpu-remote/run.sh --lab)
 * No argument: all parts. a = open, numbers, PDF; b = every card's button; c = assistant, narrow window, larger model.
 * Sample house: open by button and by command, each card's button opens its tool, a late deliverable, a new sheet counts,
 * PDF saved and read back, print page, the assistant's tool, narrow window, time to open (and on the larger lab model).
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); } };
const tmp = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), 'tmp/po-shots'); fs.mkdirSync(tmp, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1300, height: 850 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/429|Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
const P = '[data-po-dialog]';
const PART = process.argv[2] || 'abc';
const T0 = Date.now();
const at = (what) => console.log('     [' + Math.round((Date.now() - T0) / 1000) + ' s] ' + what);
const wait = (n = 500) => page.waitForTimeout(n);
const run = (id) => page.evaluate((i) => window.ccInput.run(i), id);
const card = (id) => page.evaluate((i) => { const c = document.querySelector('[data-po-card="' + i + '"]'); return c ? [...c.querySelectorAll('[data-po-line]')].map((l) => ({ label: l.querySelector('dt').textContent, value: l.querySelector('dd').textContent, tone: l.dataset.tone || '' })) : null; }, id);
const val = async (id, label) => (await card(id))?.find((l) => l.label === label)?.value;
const openPo = async () => { await run('file.overview'); await page.waitForSelector(P, { state: 'visible' }); };
const closeAll = async () => { await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await wait(200); };
const lastMs = () => page.evaluate(() => Math.round(window.bimcraftOverview.lastMs));
try {
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('[data-sample-open]', { state: 'attached', timeout: 60000 });
  await page.waitForFunction(() => window.bimcraftOverview && window.ccInput, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-sample-open]').click());
  await page.waitForFunction(() => window.bimcraftKeyInfo && !document.querySelector('[data-models-sec]').hidden, null, { timeout: 60000 });
  await wait(2500);

  at('sample open');
  if (PART.includes('a')) {
  console.log('== 1 open by the button and by the command');
  await page.click('[data-po-open]'); await page.waitForSelector(P, { state: 'visible' });
  const ids = await page.$$eval(P + ' [data-po-card]', (a) => a.map((n) => n.dataset.poCard));
  ok(ids.length === 16, 'sixteen cards', ids);
  ok((await page.textContent('[data-po-open]')).trim() === 'Project overview', 'the button is beside Documents with its words');
  console.log('     time to open on the sample house: ' + await lastMs() + ' ms');
  await page.screenshot({ path: path.join(tmp, 'overview.png') });
  ok(Number(await val('models', 'Loaded')) === 1 && /sample/i.test(await val('models', 'Active model') || ''), 'models card', await card('models'));
  console.log('     project: ' + JSON.stringify(await card('project')));
  ok((await card('project')).length >= 2, 'project card has real values');
  await wait(800);
  ok(!(await page.textContent(P)).includes('Loading'), 'the two file cards filled in');
  ok(!/po\.(go|c|l|st)\./.test(await page.textContent(P)), 'no untranslated key on screen', (await page.textContent(P)).match(/po\.[a-z.]+/g));
  await page.click(P + ' [data-po-close]');
  await openPo();
  ok(true, 'the command file.overview opens it');
  await closeAll();
  await page.evaluate(() => window.ccInput.setStyle('home')); await wait(1200);
  const inMenu = await page.evaluate(() => !!window.ccInput && JSON.stringify(window.ccInput.styles?.home || window.ccInput.current()).includes('file.overview'));
  ok(inMenu, 'File menu of the menu-bar style lists it');
  await page.evaluate(() => window.ccInput.setStyle('cadcraft')); await wait(800);

  console.log('== 2 a late deliverable, and a sheet');
  await openPo();
  const sheets0 = Number(await val('sheets', 'Sheets') || 0);
  await closeAll();
  await page.evaluate(() => window.bimcraftDeliverables.open());
  const D = '[data-dl-dialog]';
  await page.fill(D + ' [data-dl-newtitle]', 'Soil report'); await page.click(D + ' [data-dl-add]'); await wait();
  const rid = await page.evaluate(() => window.bimcraftDeliverables.read().deliverables[0].id);
  const due = D + ' [data-dl-row="' + rid + '"] [data-dl-due]';
  await page.fill(due, '2026-01-15'); await page.press(due, 'Tab'); await wait();
  await closeAll();
  await openPo();
  ok(await val('deliverables', 'Total') === '1' && await val('deliverables', 'Late') === '1', 'the overview counts the new deliverable as late', await card('deliverables'));
  ok((await card('deliverables')).find((l) => l.label === 'Late')?.tone === 'alert', 'in the late tone');
  const col = await page.$eval(P + ' [data-po-card="deliverables"] [data-tone="alert"] dd', (n) => getComputedStyle(n).color);
  const plain = await page.$eval(P + ' [data-po-card="deliverables"] [data-po-line]:not([data-tone]) dd', (n) => getComputedStyle(n).color);
  ok(col !== plain, 'the late line has its own colour: ' + col + ' against ' + plain);
  await page.screenshot({ path: path.join(tmp, 'overview-late.png') });
  await page.evaluate(async () => {
    const V = await import('/assets/apps/bimcraft/dev/views-model.js');
    window.bimcraftRes.api.commit(V.saveSheet({ number: 'A-900', title: 'Overview check', paper: 'a3', views: [] }), { label: 'sheet', verb: 'Made' });
  }).catch(async (e) => { console.log('     (sheet through Draw: ' + e.message.split('\n')[0] + ')'); });
  await wait(1500);
  await page.click(P + ' [data-po-refresh]'); await wait();
  const sheets1 = Number(await val('sheets', 'Sheets') || 0);
  ok(sheets1 === sheets0 + 1, 'one more sheet after adding one (' + sheets0 + ' to ' + sheets1 + ')');
  ok(Number(await val('changes', 'Unsaved steps')) > 0, 'unsaved steps are counted', await card('changes'));

  console.log('== 3 Save as PDF and Print give the same list');
  const onScreen = await page.evaluate(() => window.bimcraftOverview.read());
  const [dlf] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(P + ' [data-po-pdf]')]);
  const pdfPath = path.join(tmp, 'overview.pdf'); await dlf.saveAs(pdfPath);
  const pdf = fs.readFileSync(pdfPath, 'latin1');
  const words = [...pdf.matchAll(/\((?:\\.|[^\\)])*\)\s*Tj/g)].map((m) => m[0].replace(/\)\s*Tj$/, '').slice(1).replace(/\\(.)/g, '$1')).join(' ');
  const lost = onScreen.cards.filter((c) => !c.loading).flatMap((c) => [c.title, ...c.lines.map((l) => l.value)]).filter((s) => /^[\x20-\x7e]+$/.test(s)).filter((s) => !s.split(/\s+/).every((w) => words.includes(w)));
  ok(pdf.startsWith('%PDF') && /project overview\.pdf$/.test(dlf.suggestedFilename()) && !lost.length, 'the PDF has every card and value (' + dlf.suggestedFilename() + ', ' + pdf.length + ' bytes)', lost);
  const html = await page.evaluate(() => { let h = ''; window.bimcraftOverview.setPrintHook((x) => { h = x; }); document.querySelector('[data-po-print]').click(); window.bimcraftOverview.setPrintHook(null); return h; });
  ok(html.includes('Soil report') === onScreen.cards.some((c) => c.lines.some((l) => l.value.includes('Soil report'))) && onScreen.cards.filter((c) => !c.loading).every((c) => html.includes('<h2>' + c.title)), 'the print page has every card');

  }
  if (PART.includes('b')) {
  await openPo();
  const ids = await page.$$eval(P + ' [data-po-card]', (a) => a.map((n) => n.dataset.poCard));
  await closeAll();
  console.log('== 4 each card button opens its tool');
  const vis = (sel) => page.isVisible(sel);
  const TOOLS = {
    projectinfo: '[data-pi-dialog]', models: '[data-models-sec]', sheets: '[data-res-sheets-dlg]', schedules: '[data-msched-sec]', deliverables: '[data-dl-dialog]', dates: '[data-dl-dialog] [data-ds-newname], [data-dl-dialog] [data-ds-new], [data-dl-dialog] .bc-ds-newname',
    parties: '[data-rs-dialog], .bc-rs-dialog', issues: '[data-rpane="issues"]', clash: '[data-clash-details][open]', requirements: '[data-ids-details][open]', designchecks: '[data-rpane="design"]', options: '[data-mw286-details][open]', changes: '[data-changes]', documents: '.cc-vault, [data-vault-dialog], dialog[open]', dashboard: '[data-dash-details][open], [data-dash-dialog], [data-dash]',
  };
    for (const id of (process.argv[3] ? process.argv[3].split(',') : ids)) {
    at(id);
    await closeAll();
    await openPo();
    const go = await page.getAttribute(P + ' [data-po-card="' + id + '"] [data-po-go]', 'data-po-go');
    const to = go;
    if (id === 'folder') {
      const chooser = page.waitForEvent('filechooser', { timeout: 6000 }).then(() => true).catch(() => false);
      await page.evaluate(() => { window.__picked = false; const f = window.showDirectoryPicker; window.showDirectoryPicker = async (...a) => { window.__picked = true; throw new DOMException('cancel', 'AbortError'); }; });
      await page.click(P + ' [data-po-card="folder"] [data-po-go]'); await wait(800);
      ok(await page.evaluate(() => window.__picked) || await chooser, 'folder: the folder picker is asked for');
      continue;
    }
    await page.click(P + ' [data-po-card="' + id + '"] [data-po-go]'); await wait(id === 'schedules' || id === 'sheets' || id === 'documents' ? 2500 : 900);
    const sel = TOOLS[to];
    let seen = false; for (const s of (sel || '').split(', ')) if (s && await vis(s + ' >> nth=0').catch(() => false)) { seen = true; break; }
    ok(seen && !(await page.$(P)), id + ': its button closes the overview and opens the tool', { to, open: await page.$$eval('dialog[open]', (a) => a.map((d) => d.className + ' ' + d.getAttributeNames().join(' '))) });
  }
  await closeAll();

  }
  if (PART.includes('c')) {
  console.log('== 5 the assistant tool, a narrow window');
  const data = await page.evaluate(async () => window.bimcraftOverview.data());
  ok(data.cards.length === 16 && !data.cards.some((c) => c.loading), 'the data for the assistant has every card, files read');
  const tool = await page.evaluate(async () => { const c = window.ccHost?.control || window.bimcraftControl; try { if (!c?.call) return 'no handle'; const r = await c.call('project_overview', {}); return JSON.stringify(r).slice(0, 200); } catch (e) { return 'err ' + e.message; } });
  console.log('     project_overview: ' + tool);
  await openPo();
  await page.setViewportSize({ width: 700, height: 900 }); await wait(600);
  const fit = await page.$eval(P, (d) => ({ over: d.scrollWidth - d.clientWidth, cols: getComputedStyle(d.querySelector('.bc-po-grid')).gridTemplateColumns.split(' ').length }));
  ok(fit.over <= 1 && fit.cols <= 2, 'the cards reflow on a narrow window', fit);
  await page.screenshot({ path: path.join(tmp, 'overview-narrow.png') });
  await page.setViewportSize({ width: 1600, height: 950 }); await closeAll();

  console.log('== 6 the larger lab model');
  await page.goto(BASE + '/lab/bimcraft?open=hillside-ranch.ifc', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.bimcraftKeyInfo && window.ccInput && document.querySelector('[data-models-sec]') && !document.querySelector('[data-models-sec]').hidden, null, { timeout: 90000 });
  await wait(4000);
  const times = [];
  for (let i = 0; i < 3; i++) { await openPo(); times.push(await lastMs()); await closeAll(); }
  console.log('     time to open on hillside-ranch.ifc (2.9 MB), three times: ' + times.join(', ') + ' ms');
  ok(Math.max(...times) < 3000, 'opens in under 3 s on the larger model');
  }
} catch (e) { fail++; console.log('  FAIL run stopped: ' + e.message.split('\n').slice(0, 6).join(' | ')); await page.screenshot({ path: path.join(tmp, 'stopped.png') }).catch(() => {}); }
ok(!errors.length, 'no page error', errors.slice(0, 6));
console.log(pass + ' passed, ' + fail + ' failed');
await browser.close();
process.exit(fail ? 1 : 0);

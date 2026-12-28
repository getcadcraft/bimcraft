#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * MW.1659 issue markups in the real page, /lab, headless:
 *   nice -n 10 timeout 300 node tools/bimcraft-test/browser-issue-markups.mjs [--shots <dir>]   run as root (a test admin session)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimmarkups'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('console', (m) => { if (m.type() === 'error' || /issue markups/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-mk-'));
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const wait = (ms) => page.waitForTimeout(ms);
const marks = () => page.evaluate(() => (window.__list = window.bimcraftIssueMarkups ? null : null, window.bimcraftIssues.list().length));
const drawn = (host) => page.$$eval(`[data-mk-ov="${host}"] [data-mk-id]`, (l) => l.map((g) => g.dataset.mkKind).sort());
const pt = (host, p) => page.evaluate(([h, p]) => window.bimcraftIssueMarkups.client(h, p), [host, p]);
const tool = (kind, inDialog = false) => page.click(`${inDialog ? '[data-sh-dialog] ' : '[data-issues] '}[data-mk-tool="${kind}"]`);
const words = (text, inDialog = false) => page.fill(`${inDialog ? '[data-sh-dialog] ' : '[data-issues] '}[data-mk-words]`, text);
const clickAt = async (p) => { await page.mouse.click(p[0], p[1]); await wait(250); };
const dragTo = async (a, b) => { await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up(); await wait(250); };
const openIssues = async () => { await page.evaluate(() => document.querySelector('[data-rtab="issues"]').click()); await page.waitForTimeout(250); };
/** The saved IFC opened in a new page: also run alone, --reopen <file.ifc> <markups>. */
async function reopen(ifcFile, n) {
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await p2.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await p2.setInputFiles('#bc-file', ifcFile);
  await p2.waitForFunction(() => window.bimcraftIssueMarkups?.count() > 0, null, { timeout: 90000 }).catch(() => {});
  const got = await p2.evaluate(() => [window.bimcraftIssueMarkups?.count(), window.bimcraftIssues?.list()[0]?.title, window.bimcraftIssues?.list()[0]?.viewpoints]);
  ok(got[0] === n && got[1] === 'Check the corner', 'reopened: issue and markups are there', got);
}
const ri = process.argv.indexOf('--reopen');
if (ri > 0) { await reopen(process.argv[ri + 1], Number(process.argv[ri + 2])); ok(!problems.some((p) => /pageerror/.test(p)), 'no page errors', problems); await browser.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Markup house'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await wait(1200); await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await page.evaluate(async () => { const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'); const A = window.bimcraftRes.api; const L = OPS.snapshotModel(A.ed()).levels[0]; A.commit(OPS.drawWalls({ storey: L.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }, { a: [6000, 4000], b: [0, 4000] }, { a: [0, 4000], b: [0, 0] }], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls' }); });
  await wait(2000);

  console.log('== an issue');
  await openIssues();
  await page.click('[data-bcf-new]');
  await page.fill('[data-bcf-f-title]', 'Check the corner');
  await page.click('[data-bcf-form] button[type=submit]');
  await wait(1000); await openIssues();
  ok(await page.isVisible('[data-issues] [data-mk-row]'), 'the Markup row shows for the chosen issue');

  console.log('== sheet');
  await page.evaluate(() => window.bimcraftViews.api.openSheet(null));
  await page.waitForSelector('[data-sh-dialog]');
  await page.click('[data-sh-dialog] [data-act="save"]').catch(async () => { await page.click('[data-sh-save]'); });
  await wait(2000);
  const sheetId = await page.evaluate(() => { window.bimcraftViews.api.render?.(); return window.bimcraftViews.state.sheets[0]?.id; });
  ok(!!sheetId, 'a sheet is saved', sheetId);
  await page.evaluate((id) => window.bimcraftViews.api.openSheet(id), sheetId);
  await page.waitForSelector('[data-sh-dialog] [data-mk-row]');
  await wait(600);
  await tool('cloud', true);
  await dragTo(await pt('sheet', [40, 180]), await pt('sheet', [120, 230]));
  await words('Widen this', true); await tool('arrow', true);
  await dragTo(await pt('sheet', [180, 120]), await pt('sheet', [130, 170]));
  await tool('stamp', true);
  await clickAt(await pt('sheet', [200, 200]));
  await wait(600);
  ok(JSON.stringify(await drawn('sheet')) === '["arrow","cloud","stamp"]', 'cloud, arrow with words and Approved stamp on the sheet', await drawn('sheet'));
  await shot('1-sheet');
  const [pdfDl] = await Promise.all([page.waitForEvent('download'), page.click('[data-sh-pdf]')]);
  const pdfFile = path.join(TMP, 'sheet.pdf'); await pdfDl.saveAs(pdfFile);
  const pdf = fs.readFileSync(pdfFile, 'latin1'), block = pdf.slice(pdf.indexOf('/OC /MK BDC'), pdf.indexOf('EMC'));
  ok(pdf.includes('/Name (Markups)') && pdf.includes('/OCProperties') && block.includes('(Approved)') && block.includes('(Widen this)'), 'the sheet PDF has the Markups layer with them inside');
  if (SHOTS) fs.copyFileSync(pdfFile, path.join(SHOTS, 'sheet.pdf'));
  await page.keyboard.press('Escape'); await wait(300);
  await page.evaluate(() => document.querySelector('[data-sh-dialog]')?.close?.()); await wait(600);

  console.log('== plan');
  await openIssues();
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await wait(1500);
  await tool('freehand');
  const P = async (x, y) => pt('plan', [x, y]);
  await page.mouse.move(...await P(1000, 1000)); await page.mouse.down();
  for (const [x, y] of [[1500, 1400], [2000, 1100], [2500, 1500], [3000, 1200]]) await page.mouse.move(...await P(x, y), { steps: 3 });
  await page.mouse.up(); await wait(400);
  await tool('dimcheck');
  await clickAt(await P(80, 2500)); await clickAt(await P(5920, 2500));
  await wait(1500);
  const dimText = await page.$$eval('[data-mk-ov="plan"] [data-mk-kind="dimcheck"] text', (l) => l.map((t) => t.textContent).join(' '));
  ok(JSON.stringify(await drawn('plan')) === '["dimcheck","freehand"]' && /\d/.test(dimText), 'freehand and a dimension check on the plan: ' + dimText, await drawn('plan'));
  await shot('2-plan');

  console.log('== section');
  await page.evaluate(() => window.bimcraftElevEdit.open('elevation:south'));
  await wait(2000); await openIssues();
  await tool('cloud');
  await page.evaluate(() => document.querySelector('.bc-ev-stage').scrollIntoView({ block: 'center' })); await wait(500);
  await page.waitForFunction(() => { const s = document.querySelector('.bc-ev-stage')?.getBoundingClientRect(), o = document.querySelector('[data-mk-ov="elev"]')?.getBoundingClientRect(); return s && o && Math.abs(s.top - o.top) < 2 && Math.abs(s.left - o.left) < 2; });
  await dragTo(await pt('elev', [1000, 500]), await pt('elev', [3000, 2000]));
  await wait(800);
  ok(JSON.stringify(await drawn('elev')) === '["cloud"]', 'a cloud on an elevation', await drawn('elev'));
  await shot('3-elevation');
  await page.click('[data-ev-close]'); await wait(800);

  console.log('== 3D');
  await page.evaluate(() => { window.bimcraftIssueMarkups.setTool(null); document.querySelector('[data-model-layout="3d"]').click(); });
  await wait(2000); await openIssues();
  const box = await page.evaluate(() => { const r = window.bimcraftViews && document.querySelector('[data-mk-row]') && null; const c = [...document.querySelectorAll('canvas')].filter((x) => x.getClientRects().length).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0].getBoundingClientRect(); return [c.left, c.top, c.width, c.height]; });
  // two points on the model: found by trying the screen
  const hits = await page.evaluate(([l, t, w, h]) => { const out = []; for (let j = 3; j < 17 && out.length < 40; j++) for (let i = 3; i < 17; i++) { const x = l + w * i / 20, y = t + h * j / 20; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS' && window.bimcraftIssueMarkups.hit3d(x, y)) out.push([x, y]); } return out; }, box);
  await shot('3d-before');
  ok(hits.length > 4, 'the model is on screen', hits.length);
  const A = hits[0], B = hits[Math.floor(hits.length / 2)];
  await tool('arrow');
  await clickAt(B); await clickAt(A);
  await words('This beam'); await tool('text');
  await clickAt(B);
  await wait(600);
  ok(JSON.stringify(await drawn('3d')) === '["arrow","text"]', 'an arrow and a text in 3D', await drawn('3d'));
  await shot('4-3d');
  const where = () => page.$eval('[data-mk-ov="3d"] [data-mk-kind="arrow"] polyline', (p) => p.getAttribute('points'));
  const before = await where();
  await page.evaluate(() => window.bimcraftIssueMarkups.setTool(null));
  await page.mouse.move(box[0] + 60, box[1] + box[3] - 60); await page.mouse.down(); await page.mouse.move(box[0] + 220, box[1] + box[3] - 90, { steps: 8 }); await page.mouse.up(); await wait(900);
  ok(before !== await where(), 'turning the view moves them with the model');
  await shot('5-3d-turned');

  console.log('== hide and show');
  await openIssues();
  await page.click('[data-issues] [data-mk-hide]'); await wait(500);
  ok((await page.$$('[data-mk-ov] [data-mk-id]')).length === 0, 'hidden: none drawn');
  await page.click('[data-issues] [data-mk-hide]'); await wait(500);
  ok((await drawn('3d')).length === 2, 'shown again');

  console.log('== views in the panel');
  const views = await page.$$eval('[data-issue-view2d]', (l) => l.map((b) => [b.dataset.issueView2d.split(':')[0], b.textContent]));
  ok(['sheet', 'plan', 'elevation'].every((k) => views.some((v) => v[0] === k)), 'the issue lists its sheet, plan and elevation views', views);
  await page.click('[data-issue-view2d^="plan:"]'); await wait(2500);
  ok((await drawn('plan')).length === 2, 'the plan view opens with its markups', await drawn('plan'));
  await shot('6-show-plan');

  console.log('== undo');
  const count = () => page.evaluate(() => window.bimcraftIssueMarkups.count());
  const c0 = await count();
  await page.evaluate(() => document.querySelector('[data-undo]')?.click()); await wait(2500);
  ok(await count() === c0 - 1, 'one Undo takes back one markup', [c0, await count()]);
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+y'); await wait(2500);
  ok(await count() === c0, 'Redo brings it back', await count());

  console.log('== the sheet again, in a PDF reader');
  await page.evaluate((id) => window.bimcraftViews.api.openSheet(id), sheetId);
  await page.waitForSelector('[data-sh-dialog] [data-sh-pdf]'); await wait(1500);
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-sh-pdf]')]);
  const f2 = path.join(TMP, 'sheet2.pdf'); await dl2.saveAs(f2);
  await shot('7-sheet-again');
  if (SHOTS) fs.copyFileSync(f2, path.join(SHOTS, 'sheet2.pdf'));
  ok(fs.readFileSync(f2, 'latin1').slice(fs.readFileSync(f2, 'latin1').indexOf('/OC /MK BDC')).includes("19'-1"), 'the plan view placed on the sheet brings its markups into the PDF');
  const reader = await page.evaluate(async (b64) => {
    const L = await import('/assets/vendor/pdfjs/current/build/pdf.min.mjs'); L.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/current/build/pdf.worker.min.mjs';
    const doc = await L.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise, pg = await doc.getPage(1), cfg = await doc.getOptionalContentConfig();
    const groups = cfg.getOrder ? cfg.getOrder().map((id) => [id, cfg.getGroup(id).name]) : [];
    const red = async (on) => { const c2 = await doc.getOptionalContentConfig(); if (groups[0]) c2.setVisibility(groups[0][0], on); const vp = pg.getViewport({ scale: 1 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp, optionalContentConfigPromise: Promise.resolve(c2) }).promise; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 90 && d[i + 2] < 90) n++; return n; };
    return { names: groups.map((g) => g[1]), on: await red(true), off: await red(false) };
  }, fs.readFileSync(f2).toString('base64'));
  ok(reader.names.join() === 'Markups' && reader.on > 100 && reader.off === 0, 'a PDF reader (pdf.js) lists the layer "Markups"; off hides the markups', reader);
  await page.evaluate(() => document.querySelector('[data-sh-dialog]')?.close?.()); await wait(500);

  console.log('== BCF');
  await openIssues();
  const [bcfDl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-bcf-save]')]);
  const bcfFile = path.join(TMP, 'i.bcf'); await bcfDl.saveAs(bcfFile);
  const read = await page.evaluate(async (b64) => { const B = await import('/assets/apps/bimcraft/dev/bcf.js'); const r = await B.readBcf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); const t = r.topics[0]; return { files: t.kept.files.map((f) => f[0]), views: t.viewpoints.map((v) => ({ snap: v.snapshot?.length || 0, lines: v.lines?.children.length || 0 })), snaps: t.viewpoints.map((v) => v.snapshot ? btoa(Array.from(v.snapshot, (c) => String.fromCharCode(c)).join('')) : '') }; }, fs.readFileSync(bcfFile).toString('base64'));
  ok(read.files.includes('cadcraft-markups.json') && read.views.every((v) => v.snap > 1000) && read.views[0].lines > 0, 'BCF: our file, Lines and a picture for every view', read.views);
  if (SHOTS) read.snaps.forEach((s, i) => s && fs.writeFileSync(path.join(SHOTS, 'snapshot-' + i + '.png'), Buffer.from(s, 'base64')));
  await page.evaluate(() => document.querySelector('[data-sh-dialog]')?.close?.()); await openIssues();
  await page.click('[data-issues] button[aria-label^="Delete"]'); await wait(1200);
  ok(await count() === 0 && !(await page.$('[data-issue]')), 'the issues are cleared');
  await page.setInputFiles('[data-bcf-input]', bcfFile); await wait(2000);
  ok(await count() === c0, 'import brings the issue and its markups back', await count());
  await page.setInputFiles('[data-bcf-input]', bcfFile); await wait(2000);
  ok(await count() === c0 && (await page.$$('[data-issue]')).length === 1, 'the same file again: nothing doubles', await count());

  console.log('== save and reopen the model');
  const [ifcDl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]')?.click())]);
  const ifcFile = path.join(TMP, 'm.ifc'); await ifcDl.saveAs(ifcFile);
  ok(fs.readFileSync(ifcFile, 'utf8').includes('CadCraft_Issues'), 'the saved IFC carries the issues');
  if (SHOTS) fs.copyFileSync(ifcFile, path.join(SHOTS, 'model.ifc'));
  await reopen(ifcFile, c0);
  const real = problems.filter((p) => !/429/.test(p));
  ok(real.length === 0, 'no console errors', real.slice(0, 6));
} catch (e) { fail++; console.log('  FAIL (threw) ' + e.message.split('\n').slice(0, 6).join(' | ')); console.log(problems.slice(0, 6)); await shot('error'); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

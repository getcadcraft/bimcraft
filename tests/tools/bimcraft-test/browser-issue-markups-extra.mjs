#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * MW.1659, second run (/lab, headless): move, words and delete; print off; a section; a 2D view captured with a new issue; views
 * opened from the panel; a saved 3D view on a sheet.
 *   nice -n 10 timeout 300 node tools/bimcraft-test/browser-issue-markups-extra.mjs [--shots <dir>]   run as root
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
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimmarkups2'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
page.on('console', (m) => { if (/issue markups/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' @ ' + String(e.stack).split('\n').slice(1, 8).join(' < ')));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-mk2-'));
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const wait = (ms) => page.waitForTimeout(ms);
const drawn = (host) => page.$$eval(`[data-mk-ov="${host}"] [data-mk-id]`, (l) => l.map((g) => g.dataset.mkKind).sort());
const pt = (host, p) => page.evaluate(([h, p]) => window.bimcraftIssueMarkups.client(h, p), [host, p]);
const tool = (kind) => page.click(`[data-issues] [data-mk-tool="${kind}"]`);
const noTool = () => page.evaluate(() => window.bimcraftIssueMarkups.setTool(null));
const all = () => page.evaluate(() => window.bimcraftIssueMarkups.all());
const clickAt = async (p) => { await page.mouse.click(p[0], p[1]); await wait(300); };
const dragTo = async (a, b) => { await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up(); await wait(300); };
const openIssues = async () => { await page.evaluate(() => document.querySelector('[data-rtab="issues"]').click()); await wait(300); };
const layout = async (name) => { await page.evaluate((n) => document.querySelector(`[data-model-layout="${n}"]`).click(), name); await wait(1500); };
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.click('[data-empty] [data-new]');
  await page.fill('[data-new-name]', 'Markup extra'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await wait(1500); await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), R = await import('/assets/apps/bimcraft/dev/res-sheets.js'), V = await import('/assets/apps/bimcraft/dev/views-bim.js');
    const A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0];
    A.commit(OPS.drawWalls({ storey: L.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }, { a: [6000, 4000], b: [0, 4000] }, { a: [0, 4000], b: [0, 0] }], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls' });
    A.commit(R.placeSectionLine({ level: L.guid, a: [3000, -1500], b: [3000, 5500] }), { label: 'Section' });
    A.commit(V.writeViewsOp({ views: [{ name: 'Corner', pos: [-6, 5, 8], dir: [0.66, -0.35, -0.66], fov: 50 }] }), { label: 'View' });
  });
  await wait(3000);
  await layout('plan');
  await openIssues();
  await page.click('[data-bcf-new]'); await page.fill('[data-bcf-f-title]', 'Extra'); await page.click('[data-bcf-form] button[type=submit]'); await wait(2500);
  await openIssues();
  ok((await page.$$('[data-issue-view2d^="plan:"]')).length === 1, 'an issue made with the plan alone on screen keeps the plan as its view');

  if (!process.argv.includes('--last')) {   // the whole run can pass 300 s on a loaded machine: --last runs the final part alone
  console.log('== move, words, delete on the plan');
  await tool('arrow'); await clickAt(await pt('plan', [1000, 1000])); await clickAt(await pt('plan', [3000, 2000])); await wait(1200);
  await noTool(); await openIssues();
  const was = (await all())[0];
  const mid = await pt('plan', [2000, 1500]);
  await dragTo(mid, [mid[0] + 60, mid[1] + 40]); await wait(1500);
  const moved = (await all())[0];
  ok(was && moved && Math.abs(moved.pts[0][0] - was.pts[0][0]) > 100, 'a drag moves a markup', [was?.pts, moved?.pts]);
  await openIssues(); await page.fill('[data-issues] [data-mk-words]', 'Changed words'); await page.press('[data-issues] [data-mk-words]', 'Tab'); await wait(1500);
  ok((await all())[0]?.text === 'Changed words', 'the words of a selected markup change', (await all())[0]?.text);
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Delete'); await wait(2000);
  ok((await all()).length === 0, 'Delete removes it');
  await page.evaluate(() => document.querySelector('[data-undo]').click()); await wait(3500);
  ok((await all()).length === 1 && (await all())[0].text === 'Changed words', 'one Undo brings it back', await all());

  console.log('== print off');
  await openIssues();
  const planPdf = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 40000 }), page.evaluate(() => document.querySelector('[data-model-print]').click())]); const f = path.join(TMP, 'p.pdf'); await d.saveAs(f); return fs.readFileSync(f, 'latin1'); };
  ok((await planPdf()).includes('/Name (Markups)'), 'the plan PDF has the layer');
  await openIssues(); await page.click('[data-issues] [data-mk-print]'); await wait(400);
  ok(!(await planPdf()).includes('/Name (Markups)'), 'Print markups off: the plan PDF has none');
  await openIssues(); await page.click('[data-issues] [data-mk-print]'); await wait(400);

  console.log('== section');
  const key = await page.evaluate(async () => { const R = await import('/assets/apps/bimcraft/dev/res-sheets.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const e = window.bimcraftRes.api.ed(); return 'section:' + R.readSectionLines(new ModelWriter(e.W, e.api, e.mid))[0].guid; });
  await page.evaluate((k) => window.bimcraftElevEdit.open(k), key); await wait(3000); await openIssues();
  await tool('cloud');
  await page.evaluate(() => document.querySelector('.bc-ev-stage').scrollIntoView({ block: 'center' })); await wait(800);
  await page.waitForFunction(() => { const s = document.querySelector('.bc-ev-stage')?.getBoundingClientRect(), o = document.querySelector('[data-mk-ov="elev"]')?.getBoundingClientRect(); return s && o && Math.abs(s.top - o.top) < 2; });
  await dragTo(await pt('elev', [500, 300]), await pt('elev', [2500, 1800])); await wait(1500);
  ok(JSON.stringify(await drawn('elev')) === '["cloud"]', 'a cloud in a section', await drawn('elev'));
  await shot('8-section');
  await noTool(); await page.evaluate(() => window.bimcraftElevEdit.close()); await wait(1000); await openIssues();
  await page.click('[data-issue-view2d^="section:"]'); await wait(3500);
  ok(JSON.stringify(await drawn('elev')) === '["cloud"]', 'the section view opens from the panel with its cloud', await drawn('elev'));
  await page.evaluate(() => window.bimcraftElevEdit.close()); await wait(800);

  }
  console.log('== 3D view on a sheet, sheet view from the panel');
  await layout('3d'); await wait(1000); await openIssues();
  const box = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].filter((x) => x.getClientRects().length).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0].getBoundingClientRect(); return [c.left, c.top, c.width, c.height]; });
  const hits = await page.evaluate(([l, t, w, h]) => { const out = []; for (let j = 6; j < 15 && out.length < 12; j++) for (let i = 6; i < 15; i += 2) { const x = l + w * i / 20, y = t + h * j / 20; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS' && window.bimcraftIssueMarkups.hit3d(x, y)) out.push([x, y]); } return out; }, box);
  await tool('arrow'); await clickAt(hits[0]); await clickAt(hits[hits.length - 1]); await wait(1200);
  await noTool();
  await page.evaluate(() => { window.bimcraftViews.api.render?.(); window.bimcraftViews.api.openSheet(window.bimcraftViews.state.sheets[0]?.id || null); });
  await page.waitForSelector('[data-sh-dialog] [data-sh-add="view3d:Corner"]'); await wait(800);
  await page.click('[data-sh-dialog] [data-sh-add="view3d:Corner"]'); await wait(3000);
  const [d3] = await Promise.all([page.waitForEvent('download'), page.click('[data-sh-pdf]')]);
  const f3 = path.join(TMP, 's3.pdf'); await d3.saveAs(f3);
  if (SHOTS) fs.copyFileSync(f3, path.join(SHOTS, 'sheet3d.pdf'));
  ok(fs.readFileSync(f3, 'latin1').includes('/OC /MK BDC'), 'a 3D view placed on a sheet brings the 3D markups');
  await shot('9-sheet-3d');
  await page.click('[data-sh-dialog] [data-mk-tool="stamp"]'); await page.waitForSelector('[data-mk-ov="sheet"].is-drawing'); await clickAt(await page.evaluate(() => window.bimcraftIssueMarkups.client('sheet', [200, 200]))); await wait(1500);
  ok((await all()).some((m) => m.kind === 'stamp' && m.anchor.view.startsWith('sheet:')), 'a stamp is drawn on the sheet', await all());
  await noTool(); await page.evaluate(() => document.querySelector('[data-sh-dialog]').close()); await wait(1000); await openIssues();
  await page.click('[data-issue-view2d^="sheet:"]'); await page.waitForSelector('[data-mk-ov="sheet"] [data-mk-kind="stamp"]', { timeout: 40000 }).catch(() => {});
  ok(!!(await page.$('[data-sh-dialog]')) && (await drawn('sheet')).includes('stamp'), 'the sheet view opens from the panel with its stamp', await drawn('sheet'));
  ok(!problems.some((p) => /pageerror|issue markups/.test(p)), 'no page errors', problems.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL (threw) ' + e.message.split('\n').slice(0, 5).join(' | ')); console.log(problems.slice(0, 6)); await shot('error-extra'); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

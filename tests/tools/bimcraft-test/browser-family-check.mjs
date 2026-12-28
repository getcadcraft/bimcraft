#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-family-check.mjs — MW.1722 in the lab, headless, real clicks: a family checked over every size, switch and range.
 *   node tools/bimcraft-test/browser-family-check.mjs [--shots <dir>]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const minted = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session', 'bimfam'], { encoding: 'utf8' }));

// ---- the family files
const P = (key, value) => ({ key, kind: 'length', value });
const win = { format: 'cadcraft-family', version: 1, key: 'fam-chkwin01', name: 'Check window', kind: 'window', host: 'wall', base: 'win-double-hung', ifc: { class: 'IfcWindow' },
  params: [P('Width', 900), P('Height', 1200), P('Frame', 50), { key: 'Louvre', kind: 'yesno', value: 0 }],
  solids: [{ id: 's1', name: 'Jamb', op: 'box', x0: '0', y0: '-60', z0: '0', x1: 'Frame', y1: '60', z1: 'Height', style: 'frame' },
    { id: 's2', name: 'Glass', op: 'box', x0: 'Frame', y0: '-5', z0: 'Frame', x1: 'Frame + Width - 2 * Frame - if(Louvre, 300, 0)', y1: '5', z1: 'Height - Frame', style: 'glass' }],
  booleans: [], sizes: [600, 900, 1200, 350].map((w) => ({ name: 'W' + w, values: { Width: w, Height: 1200, Frame: 50 } })) };
const many = { format: 'cadcraft-family', version: 1, key: 'fam-chkmany1', name: 'Many switches', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' },
  params: Array.from({ length: 12 }, (_, i) => ({ key: 'S' + i, kind: 'yesno', value: 0 })),
  solids: Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, op: 'box', x0: String(i * 100), y0: '0', z0: '0', x1: String(i * 100 + 50), y1: '50', z1: '50', visible: 'S' + i })),
  sizes: Array.from({ length: 200 }, (_, i) => ({ name: 'n' + i, values: {} })) };
many.params.push(P('L', 50)); many.solids.push({ id: 'base', op: 'box', x0: '0', y0: '100', z0: '0', x1: 'L', y1: '150', z1: '50' });
many.sizes = many.sizes.map((z, i) => ({ name: z.name, values: { L: 50 + i } }));
const cut = { format: 'cadcraft-family', version: 1, key: 'fam-chkcut01', name: 'Cut block', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' },
  params: [{ key: 'Big', kind: 'yesno', value: 0 }, P('Width', 600), P('Frame', 50)],
  solids: [{ id: 's1', name: 'Block', op: 'box', x0: '0', y0: '0', z0: '0', x1: '100', y1: '100', z1: '100' },
    { id: 's2', name: 'Cutter', op: 'extrude', plane: 'xy', at: 'if(Big, -10, 20)', depth: 'if(Big, 120, 40)', profile: [['if(Big, -10, 20)', 'if(Big, -10, 20)'], ['if(Big, 110, 60)', 'if(Big, -10, 20)'], ['if(Big, 110, 60)', 'if(Big, 110, 60)'], ['if(Big, -10, 20)', 'if(Big, 110, 60)']] },
    { id: 's3', name: 'Head', op: 'extrude', plane: 'xz', at: '200', depth: '50', profile: [['0', '0'], ['Width', '0'], ['Width - Frame', '400'], ['Frame', '400']] }],
  booleans: [{ id: 'b1', op: 'difference', a: 's1', b: 's2' }] };

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies([{ name: minted.name, value: minted.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* none */ } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location().url || '')); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 9).join(' / ')));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle', timeout: 90000 });
  const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  await page.click('[data-empty] [data-new]', { timeout: 90000 });
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Checks');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 90000 });
  await settled();
  await page.click('[data-mtool="wall"]'); await planClick(0, 0); await planClick(8000, 0); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await settled();

  const openFile = async (file) => {
    if (!(await page.$('[data-res-tools][open]'))) await page.click('[data-res-tools] > summary');
    await page.click('[data-fam-list]');
    await page.waitForSelector('[data-famlist-dialog][open]', { timeout: 60000 });
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-famlist-file]')]);
    await fc.setFiles({ name: file.key + '.ccfamily.json', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(file)) });
    await page.waitForFunction((n) => window.bimcraftFamilies.state.fams.some((f) => f.name === n), file.name, { timeout: 90000 });
    await settled();
    await page.keyboard.press('Escape');
  };
  const keyOf = (name) => page.evaluate((n) => window.bimcraftFamilies.state.fams.find((f) => f.name === n)?.key, name);
  const edit = async (name) => {
    const k = await keyOf(name);
    await page.evaluate((x) => window.bimcraftFamilies.api.openFamily(x), k);
    await page.waitForSelector(`[data-fam-dialog="${k}"][open]`);
    await page.click('[data-fam-edit]');
    await page.waitForSelector('[data-fam-editor][open]', { timeout: 60000 });
    return k;
  };
  const closeAll = async () => { for (let i = 0; i < 3 && (await page.$('dialog[open]')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); } };
  const findings = () => page.$$eval('[data-fe-report] [data-fe-finding]', (n) => n.map((x) => x.textContent));
  const check = async () => { await page.click('[data-fe-check]'); await page.waitForSelector('[data-fe-checkfirst]', { timeout: 120000 }); return { first: await page.textContent('[data-fe-checkfirst]'), lines: await findings() }; };

  console.log('== the window family: ranges, Check, a finding in the preview');
  await openFile(win);
  await edit('Check window');
  ok(await page.isVisible('[data-fe-pmin="Width"]') && await page.isVisible('[data-fe-pmax="Width"]') && await page.isVisible('[data-fe-check]'), 'Smallest and Largest on a number row; Check beside Save');
  let r = await check();
  ok(r.lines.length === 1 && /As the size is/.test(r.lines[0]) && /W350/.test(r.lines[0]) && /Louvre yes/i.test(r.lines[0]), 'before a range: only the 350 size fails, with Louvre on', JSON.stringify(r));
  await page.fill('[data-fe-pmin="Width"]', '250'); await page.press('[data-fe-pmin="Width"]', 'Tab');
  await page.fill('[data-fe-pmax="Width"]', '1500'); await page.press('[data-fe-pmax="Width"]', 'Tab');
  await page.fill('[data-fe-pmax="Frame"]', '40'); await page.press('[data-fe-pmax="Frame"]', 'Tab');
  ok(/from \d|must be/.test(await page.textContent('[data-fe-err]')), 'a largest under the value is refused with the range', await page.textContent('[data-fe-err]'));
  r = await check();
  const width = r.lines.find((l) => /^Width from/.test(l));
  ok(width && /Width from 250( mm)? to (399|400|401)( mm)?:/.test(width) && /W600, W900, W1200/.test(width) && /Louvre yes/i.test(width) && !r.lines.some((l) => /Louvre no/i.test(l)), 'Width from 250 to about 400 under Louvre on, the three sizes', JSON.stringify(r));
  ok(/cases run/.test(r.first) && /built in full/.test(r.first) && !/Sampled/.test(r.first), 'the first line counts cases and full builds', r.first);
  await shot(page, 'report');
  await page.click('[data-fe-report] [data-fe-finding]:has-text("Width from")');
  await page.waitForTimeout(1200);
  const pv = await page.evaluate(() => ({ w: window.bimcraftFamilyEditor.state.values.Width, l: window.bimcraftFamilyEditor.state.values.Louvre, box: document.querySelector('[data-fe-pv="Louvre"]')?.checked, wi: document.querySelector('[data-fe-pv="Width"]')?.value }));
  ok(pv.l === 1 && pv.w >= 250 && pv.w <= 401 && pv.box === true, 'a click on the finding sets the preview to that case', JSON.stringify(pv));
  await shot(page, 'finding');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(500);
  const fit = await page.evaluate(() => { const d = document.querySelector('[data-fam-editor]'); return { over: d.scrollWidth - d.clientWidth, check: d.querySelector('[data-fe-check]').getBoundingClientRect().bottom <= 800 }; });
  ok(fit.over <= 1 && fit.check, 'on a 390 px phone the report and the range boxes fit, Check stays on screen', JSON.stringify(fit));
  await shot(page, 'phone');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('[data-fe-save]');
  await page.waitForSelector('[data-fam-editor]', { state: 'detached', timeout: 60000 });
  await settled();
  const stored = await page.evaluate(() => window.bimcraftFamilies.state.fams.find((f) => f.name === 'Check window').fam);
  ok(stored.version === 6 && stored.params[0].min === 250 && stored.params[0].max === 1500, 'Save passes with the 350 size; the range is kept', JSON.stringify([stored.version, stored.params[0]]));
  await closeAll();

  console.log('== a value outside the range on a placed window');
  await page.click('[data-mtool="window"]'); await planClick(4000, 0); await settled(); await page.keyboard.press('Escape');
  await page.click('[data-mtool="select"]').catch(() => {});
  await planClick(4000, 0);
  await page.waitForSelector('[data-mp-otype]', { timeout: 30000 });
  await page.selectOption('[data-mp-otype]', await keyOf('Check window'));
  await settled();
  await page.waitForSelector('[data-mp-ow]');
  await page.fill('[data-mp-ow]', '2000'); await page.press('[data-mp-ow]', 'Enter');
  await page.waitForTimeout(1500); await settled();
  const said = await page.evaluate(() => [document.querySelector('[data-status]')?.textContent, ...[...document.querySelectorAll('[role="alert"], .toast, [data-model-msg]')].map((x) => x.textContent)].join(' | '));
  const widths = await page.evaluate(() => window.bimcraftPlan.state.data.openings.map((o) => Math.round(o.width)));
  ok(/Width must be from 250 mm to 1500 mm/.test(said) && !widths.includes(2000), 'Width 2000 is refused with the range', JSON.stringify([said.slice(0, 300), widths]));

  console.log('== family_check by an assistant');
  await page.evaluate(() => window.bimcraftControl.configure({ enabled: true, groups: ['read'] }));
  const res = await page.evaluate(() => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'family_check', arguments: { family: 'Check window' } } }, 'famchk', { name: 'Test assistant', version: '1' }));
  const txt = JSON.stringify(res.result || res);
  ok(!res.error && !res.result?.isError && /Width from 250/.test(txt) && /Louvre/.test(txt), 'family_check returns the same findings', txt.slice(0, 400));

  console.log('== a cut that leaves nothing, a folding outline');
  await openFile(cut);
  await edit('Cut block');
  await page.fill('[data-fe-pmin="Frame"]', '20'); await page.press('[data-fe-pmin="Frame"]', 'Tab');
  await page.fill('[data-fe-pmax="Frame"]', '500'); await page.press('[data-fe-pmax="Frame"]', 'Tab');
  r = await check();
  ok(r.lines.some((l) => /Nothing is left/.test(l) && /Big yes/i.test(l) && /building in full/.test(l)), 'the big cutter: nothing left, found building in full', JSON.stringify(r));
  ok(r.lines.some((l) => /^Frame from (299|300|301)( mm)? to 500( mm)?: .*crosses itself/.test(l)), 'the outline folds from Frame = Width / 2', JSON.stringify(r.lines));
  await shot(page, 'cut');
  await page.click('[data-fe-cancel]');
  await closeAll();

  console.log('== 12 switches and 200 sizes: budget, sampled, Stop');
  await openFile(many);
  await edit('Many switches');
  await page.click('[data-fe-check]');
  await page.waitForSelector('[data-fe-checkstop]', { timeout: 20000 });
  await page.click('[data-fe-checkstop]');
  await page.waitForSelector('[data-fe-checkfirst]', { timeout: 60000 });
  let first = await page.textContent('[data-fe-checkfirst]');
  ok(/Stopped before the end/.test(first), 'Stop works', first);
  const t0 = Date.now();
  r = await check().then(async (x) => { await page.waitForFunction(() => !document.querySelector('[data-fe-check]').disabled, null, { timeout: 180000 }); return { first: await page.textContent('[data-fe-checkfirst]'), lines: await findings() }; });
  ok(/2000 of \d+ cases run/.test(r.first) && /Sampled/.test(r.first) && !/Stopped/.test(r.first), 'finishes within the budget and says it was sampled (' + Math.round((Date.now() - t0) / 1000) + ' s)', r.first);
  await shot(page, 'many');
} catch (e) {
  fail++; console.log('  FAIL ' + e.message.split('\n').slice(0, 8).join(' / '));
} finally {
  await browser.close();
}
ok(!problems.length, 'no console errors', problems.slice(0, 3).join(' | '));
console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

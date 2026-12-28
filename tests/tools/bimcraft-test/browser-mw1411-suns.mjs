#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1411-suns.mjs — MW.1411 (named suns) in the real /lab page, headless: a 10 x 8 m house with its place set; add two suns, pick one
 * on Level 1 and one on a copy of its plan, both on a sheet and its PDF, change a sun, pick one on a placed view, study and sun path, save and
 * reopen, remove, undo, and a file from before the suns.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --lab --timeout 600 -- tools/bimcraft-test/browser-mw1411-suns.mjs
 */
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
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
import { launch, labCookie } from '../gpu-remote/browser.mjs';
const t0 = Date.now();
const browser = await launch({});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const problems = [], notMine = [];
const page = await ctx.newPage();
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
page.on('console', (m) => { if (m.type() !== 'error') return; if (/status of 429/.test(m.text())) { notMine.push(m.text()); return; } problems.push('console: ' + m.text()); });   // 429: the site's own rate limit, many test runs at once
page.on('pageerror', (e) => { if (e.message === 'Unexpected end of input') { notMine.push(e.message); return; } problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 14).join(' | ')); });
const waitStatus = (re, timeout = 60000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout });
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 90000 });
const E = '/assets/apps/bimcraft/dev/';
const txt = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const typeIn = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Enter'); await settled(); await page.waitForTimeout(500); };
const planSym = () => page.evaluate(() => window.bimcraftPlan.view.scene.symbols.filter((s) => s.dashed?.length).map((s) => s.dashed.length));

const shadowInfo = () => page.evaluate(() => { const s = window.bimcraftPlan.view.scene.sunShadow; if (!s) return null; const xs = s.pieces.flat().map((p) => p[0]), ys = s.pieces.flat().map((p) => p[1]); return { down: s.down, n: s.pieces.length, maxX: xs.length ? Math.max(...xs) : null, minX: xs.length ? Math.min(...xs) : null, maxY: ys.length ? Math.max(...ys) : null, minY: ys.length ? Math.min(...ys) : null, holes: s.holes?.length, text: s.text, alt: s.alt, az: s.az }; });

try {
  await ctx.addCookies(labCookie());
  await page.goto(BASE + '/lab/bimcraft?space=paper&workspace=standard', { waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Sun'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Sun/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await settled();
  console.log('== 1. a 10 x 8 m house, 3 m high walls, a place set (latitude 47, longitude 8)');
  await page.evaluate(async (E) => {
    const OPS = await import(E + 'model-ops.js'), MW = await import(E + 'model-walls.js');
    const A = window.bimcraftPicture.ext, lv = A.S.data.levels;
    A.commit(OPS.drawWalls({ storey: lv[0].guid, segs: [{ a: [0, 0], b: [10000, 0] }, { a: [10000, 0], b: [10000, 8000] }, { a: [10000, 8000], b: [0, 8000] }, { a: [0, 8000], b: [0, 0] }], typeKey: MW.typeAt('int-2x4', 200), height: 3000 }), { label: 'Walls', verb: 'Drew' });
  }, E);
  await settled();
  await page.evaluate(async (E) => {
    const { ModelWriter } = await import(E + 'model-write.js'); const A = window.bimcraftPicture.ext;
    const comp = (deg) => { const sgn = deg < 0 ? -1 : 1; let a = Math.abs(deg); const d = Math.floor(a); a = (a - d) * 60; const m = Math.floor(a); a = (a - m) * 60; const s = Math.floor(a); return [sgn * d, sgn * m, sgn * s, Math.round((a - s) * 1e6) * sgn]; };
    A.commit((ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => { const id = ed.api.GetLineIDsWithType(ed.mid, ed.W.IFCSITE).get(0); const s = w.touch(id); s.RefLatitude = comp(47); s.RefLongitude = comp(8); w.write(s); return { id }; }); }, { label: 'Place', verb: 'Set' });
  }, E);
  await settled();
  await page.evaluate(() => window.bimcraftPicture.ext.fitPlan());
  ok(await page.locator('[data-sun-on]').count() === 1, 'the plan view bar has the Sun shadows switch');
  ok(await shadowInfo() === null, 'off: no shadow in the scene');


  const sun = () => page.evaluate(() => { const s = window.bimcraftPlan.view.scene.sunShadow; if (!s) return null; const xs = s.pieces.flat().map((p) => p[0]), ys = s.pieces.flat().map((p) => p[1]); return { date: s.date, minutes: s.minutes, sig: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(Math.round).join(), az: Math.round(s.az), alt: Math.round(s.alt) }; });
  const rest = async (ms = 1500) => { await page.waitForTimeout(ms); await settled(); await page.waitForTimeout(600); };
  const bar = () => page.evaluate(() => ({ pick: document.querySelector('[data-sun-pick]')?.value, names: [...document.querySelectorAll('[data-sun-pick] option')].map((o) => o.textContent), date: document.querySelector('[data-sun-pdate]').value, time: document.querySelector('[data-sun-clock]').textContent, uses: document.querySelector('[data-sun-uses]').textContent }));
  const setTime = async (v) => { await page.evaluate((v) => { const s = document.querySelector('[data-sun-time]'); s.value = String(v); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await rest(); };
  const setDate = async (v) => { await page.fill('[data-sun-pdate]', v); await page.dispatchEvent('[data-sun-pdate]', 'change'); await rest(); };
  const tone60 = async () => { await page.fill('[data-sun-tone]', '60'); await page.dispatchEvent('[data-sun-tone]', 'change'); await rest(); };
  const save = async (name) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]); const f = path.join(os.tmpdir(), name + '-' + process.pid + '.ifc'); await dl.saveAs(f); return f; };
  const reopen = async (f) => { await page.setInputFiles('[data-file]', f); await page.waitForTimeout(4000); if (await page.evaluate(() => document.querySelector('[data-plan-wrap]')?.hidden)) await page.click('[data-model-toggle]'); await page.waitForSelector('[data-plan-wrap]:not([hidden])', { timeout: 30000 }); await rest(2500); };
  const level1 = async () => { await page.evaluate(() => { const A = window.bimcraftPicture.ext, l = A.S.data.levels[0]; A.showKind(l.id, 'plan'); }); await rest(); };
  const copyView = async () => { await page.evaluate((id) => window.bimcraftViews.api.openCallout(id), copyId); await rest(); };
  const tmp = os.tmpdir(), grayPdf = (s) => (s.match(/\n0\.4 g\n[\s\S]*?f/g) || []);

  console.log('== 2. a file saved before there are named suns');
  await page.check('[data-sun-on]'); await rest(); await setDate('2026-06-21'); await setTime(540); await tone60();
  const oldFile = await save('mw1411-old');
  let b = await bar();
  ok(b.pick === '' && b.names.length === 1 && b.names[0] === 'Project sun' && b.uses === '', 'the sun list holds Project sun only', JSON.stringify(b));

  console.log('== 3. Suns: add Summer noon and Winter 3 pm');
  await setTime(720);
  await page.click('[data-sun-suns]'); await page.waitForSelector('[data-suns][open]');
  await page.fill('[data-suns-new]', 'Summer noon'); await page.click('[data-suns-add]'); await rest(2000);
  await page.fill('[data-suns-new]', 'summer NOON'); await page.click('[data-suns-add]');
  ok(/already a sun/.test(await txt('[data-suns-note]') || ''), 'a second sun of the same name is refused', await txt('[data-suns-note]'));
  await page.fill('[data-suns-new]', 'Winter 3 pm'); await page.click('[data-suns-add]'); await rest(2000);
  await page.fill('[data-suns-date="sun-2"]', '2026-12-21'); await page.dispatchEvent('[data-suns-date="sun-2"]', 'change'); await rest(2000);
  await page.fill('[data-suns-time="sun-2"]', '15:00'); await page.dispatchEvent('[data-suns-time="sun-2"]', 'change'); await rest(2000);
  await shot('1-suns');
  await page.click('[data-suns-close]'); await rest(500);
  b = await bar();
  ok(b.names.join() === 'Project sun,Summer noon,Winter 3 pm', 'the bar lists them', b.names.join());

  console.log('== 4. Level 1 picks Summer noon, a copy of the plan picks Winter 3 pm');
  await setTime(540);   // the project sun at 9:00
  await page.selectOption('[data-sun-pick]', 'sun-1'); await rest();
  const one = await sun();
  ok(one && one.date === '2026-06-21' && one.minutes === 720, 'Level 1 stands at Summer noon', JSON.stringify(one));
  await shot('2-level1-summer');
  const copyId = await page.evaluate(async (E) => { const VC = await import(E + 'view-copies.js'), { ModelWriter } = await import(E + 'model-write.js'); const A = window.bimcraftPicture.ext, l = A.S.data.levels[0]; await A.commit(VC.duplicateView({ of: 'plan:' + l.guid, mode: 'own', name: 'Level 1 winter' }), { label: 'Copy', verb: 'Made' }); await new Promise((r) => setTimeout(r, 2500)); const ed = A.ed(); return VC.readCopies(new ModelWriter(ed.W, ed.api, ed.mid)).at(-1).id; }, E);
  await rest(2000); await copyView();
  if (!(await page.isChecked('[data-sun-on]'))) { await page.check('[data-sun-on]'); await rest(2000); }
  await tone60();
  await page.selectOption('[data-sun-pick]', 'sun-2'); await rest();
  const two = await sun(); b = await bar();
  ok(two && two.date === '2026-12-21' && two.minutes === 900 && two.sig !== one.sig, 'the copy stands at Winter 3 pm with its own shadow', JSON.stringify([one, two]));
  ok(b.uses === 'Changes Winter 3 pm, used by 1 view', 'the bar says what a change does', b.uses);
  await shot('3-copy-winter');
  await level1(); const one2 = await sun(); b = await bar();
  ok(one2 && one2.sig === one.sig && b.pick === 'sun-1' && b.date === '2026-06-21', 'Level 1 still shows its own', JSON.stringify([one2, b]));

  console.log('== 5. both on a sheet, and its PDF');
  const guid = await page.evaluate(() => window.bimcraftPicture.ext.S.data.levels[0].guid);
  const openSheet = async (id) => { await page.evaluate((id) => window.bimcraftViews.api.openSheet(id), id); await page.waitForSelector('dialog.bc-sh-dlg[open]', { timeout: 90000 }); await page.waitForTimeout(2500); };
  /** The gray shadow fills inside each placed view of the sheet on screen: their outlines, relative to the view's box. */
  const sheetShadows = () => page.evaluate(() => { const st = document.querySelector('[data-sh-stage]'); const boxes = [...st.querySelectorAll('rect[data-sh-view]')].map((r) => r.getBBox()); const fills = [...st.querySelectorAll('path[fill="rgb(102,102,102)"]')].map((p) => p.getBBox()); return boxes.map((v) => fills.filter((f) => { const cx = f.x + f.width / 2, cy = f.y + f.height / 2; return cx >= v.x - 30 && cx <= v.x + v.width + 30 && cy >= v.y - 30 && cy <= v.y + v.height + 30; }).map((f) => [f.x - v.x, f.y - v.y, f.width, f.height].map((n) => n.toFixed(1)).join(' ')).join(';')); });
  const sheetPdf = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-sh-pdf]')]); const f = path.join(tmp, 'mw1411-' + process.pid + '.pdf'); await d.saveAs(f); const s = fs.readFileSync(f, 'latin1'); if (SHOTS) fs.copyFileSync(f, path.join(SHOTS, 'sheet.pdf')); fs.rmSync(f, { force: true }); return s; };
  await openSheet(null);
  await page.click(`[data-sh-add="plan:${guid}"]`); await page.click(`[data-sh-add="callout:${copyId}"]`); await page.waitForTimeout(1500);
  /** Pick a placed view (they overlap when just added): its context menu picks it, Escape puts the menu away. */
  const pickView = async (i) => { await page.dispatchEvent(`rect[data-sh-view="${i}"]`, 'contextmenu'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); };
  const move = async (i, x) => { await pickView(i); await page.fill('[data-sh-pos="x"]', x); await page.press('[data-sh-pos="x"]', 'Tab'); await page.waitForTimeout(600); };
  await move(0, "0' 4\""); await move(1, "1' 1\"");
  let S = await sheetShadows();
  ok(S.length === 2 && S[0] && S[1] && S[0] !== S[1], 'the sheet shows both, each with its own shadows', JSON.stringify(S));
  await shot('4-sheet');
  const pdf1 = await sheetPdf();
  ok(pdf1.startsWith('%PDF') && grayPdf(pdf1).length >= 2, 'the PDF of the sheet has both shadows', String(grayPdf(pdf1).length));
  await page.click('[data-sh-save]'); await rest(2500);
  const sheetId = await page.evaluate(async (E) => { const VM = await import(E + 'views-model.js'), { ModelWriter } = await import(E + 'model-write.js'); const ed = window.bimcraftPicture.ext.ed(); return VM.readSheets(new ModelWriter(ed.W, ed.api, ed.mid)).at(-1).id; }, E);

  console.log('== 6. Winter 3 pm to 14:00 from the bar: the copy and its placed view follow');
  await copyView(); await setTime(840);
  const two14 = await sun(); b = await bar();
  ok(two14.minutes === 840 && two14.sig !== two.sig && b.time === '14:00', 'the copy follows', JSON.stringify([two14, b]));
  await level1(); ok((await sun()).sig === one.sig, 'Level 1 does not');
  await openSheet(sheetId);
  const S14 = await sheetShadows();
  ok(S14[0] === S[0] && S14[1] !== S[1], 'on the sheet the placed copy follows and Level 1 does not', JSON.stringify([S, S14]));

  console.log('== 7. a sun picked on the placed view follows that sun');
  await pickView(0);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[data-sh-sun] option')].map((o) => o.textContent));
  ok(opts.join() === "The view's own sun,Project sun,Summer noon,Winter 3 pm", 'the placed view has the same list', opts.join());
  await page.selectOption('[data-sh-sun]', 'sun-2'); await page.waitForTimeout(1500);
  const Sp = await sheetShadows();
  ok(Sp[0] && Sp[0] !== S14[0], 'the placed Level 1 takes Winter 3 pm', JSON.stringify(Sp));
  await page.click('[data-sh-save]'); await rest(2500);
  await copyView(); await setTime(600);
  b = await bar();
  ok(b.uses === 'Changes Winter 3 pm, used by 2 views', 'the placed view counts as a user', b.uses);
  await openSheet(sheetId);
  const S10 = await sheetShadows();
  ok(S10[0] !== Sp[0] && S10[1] !== S14[1], 'both placed views follow the change to 10:00', JSON.stringify([Sp, S10]));
  await pickView(0);
  await page.selectOption('[data-sh-sun]', ''); await page.click('[data-sh-save]'); await rest(2500);
  await copyView(); await setTime(840);

  console.log('== 8. sun path and study opened from the copy start at its sun');
  await page.click('[data-sun-study]'); await page.waitForSelector('[data-study][open]');
  ok(await page.inputValue('[data-study-date]') === '2026-12-21' && await page.inputValue('[data-study-at]') === '14:00', 'the study starts at 21 December 14:00');
  await page.click('[data-study-cancel]');
  await page.click('[data-model-layout="split"]'); await rest(2000); await copyView();
  await page.click('[data-sun-path]'); await rest(2500);
  const P = await page.evaluate(() => window.bimcraftSunShadows.path());
  ok(P.on && P.date === '2026-12-21', 'the sun path stands at 21 December', JSON.stringify({ on: P.on, date: P.date }));
  await shot('5-sunpath');
  await page.click('[data-sun-path]'); await page.click('[data-model-layout="plan"]').catch(() => {}); await rest();

  console.log('== 9. save and reopen');
  const file = await save('mw1411');
  await reopen(file); await level1(); b = await bar();
  ok(b.names.join() === 'Project sun,Summer noon,Winter 3 pm' && b.pick === 'sun-1' && b.date === '2026-06-21' && b.time === '12:00', 'reopened: the suns and Level 1\'s pick', JSON.stringify(b));
  await copyView(); await rest(1500); b = await bar(); const two2 = await sun();
  ok(b.pick === 'sun-2' && b.time === '14:00' && two2?.sig === two14.sig, 'and the copy\'s', JSON.stringify([b, two2]));

  console.log('== 10. remove Summer noon; one undo brings it back');
  await level1();
  await page.click('[data-sun-suns]'); await page.waitForSelector('[data-suns][open]');
  await page.click('[data-suns-remove="sun-1"]'); await rest(2500);
  const said = await txt('[data-suns-note]');
  ok(said === 'Summer noon removed. 1 view was reset to the project sun.', 'the line says one view was reset', said);
  await shot('6-removed');
  await page.click('[data-suns-close]'); await rest(2500);
  b = await bar(); const back = await sun();
  ok(b.pick === '' && b.time === '9:00' && back.minutes === 540 && b.names.join() === 'Project sun,Winter 3 pm', 'Level 1 is back on the project sun', JSON.stringify([b, back]));
  await page.click('[data-undo]'); await rest(4000);
  b = await bar();
  ok(b.pick === 'sun-1' && b.time === '12:00' && b.names.length === 3, 'one undo step brings the sun and the pick back', JSON.stringify(b));

  console.log('== 11. the file saved before the suns opens on the project sun');
  await reopen(oldFile); await level1(); b = await bar();
  ok(b.pick === '' && b.names.join() === 'Project sun' && b.time === '9:00', 'every view on the project sun', JSON.stringify(b));
  fs.rmSync(file, { force: true }); fs.rmSync(oldFile, { force: true });
  console.log('== done in ' + Math.round((Date.now() - t0) / 1000) + ' s');
} catch (e) { fail++; console.log('FAIL exception: ' + e.message.split('\n')[0]); await shot('zz-fail').catch(() => {}); }
await browser.close();
if (problems.length) { fail++; console.log('PROBLEMS:\n  ' + problems.slice(0, 8).join('\n  ')); }
if (notMine.length) console.log('not counted: ' + notMine.length + ' (rate limit or a cut download)');
console.log(`browser mw1411: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);

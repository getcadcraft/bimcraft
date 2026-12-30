#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mep-drain-checks.mjs — MW.1240 on the real /lab/bimcraft page. A sanitary drain in cast iron (a pipe spec of one's own) continued
 * in PVC: Check connections asks for a declared change of material; Properties › Material change and Coupling; Save as IFC and open again.
 * Then the model's Design fall for drains beside the plumbing standard, the check's line and the three numbers in Properties.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-mep-drain-checks.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/mep-drain-checks');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };

const browser = await launch({ webgl: true });
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch (e) { /* private mode */ } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::ERR|status of 4\d\d|429/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const waitStatus = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout: 90000 });
  const settled = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 }); };
  const at = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
  const planClick = async (x, y) => { const [px, py] = await at(x, y);
    if (!(await page.evaluate(([a, b]) => document.elementFromPoint(a, b) === window.bimcraftPlan.view.canvas, [px, py]))) console.log('  note: (' + x + ', ' + y + ') is not on the plan canvas: ' + [px, py]);
    await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
  const tool = async (name) => { await page.click('[data-res-tools] summary'); await page.click('[data-mtool="' + name + '"]'); };
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, parts: r.parts, points: r.points, mat: r.mat, size: r.size, slope: r.slope, matChange: r.matChange, coupling: r.coupling })));
  const pick = async (guid) => {
    await page.evaluate(() => window.bimcraftMep.api.host.select([]));
    const r = (await runs()).find((x) => x.guid === guid);
    await page.evaluate((id) => window.bimcraftMep.api.host.select([window.bimcraftMep.api.kb() + id]), r.parts[0]);
    await page.waitForSelector('[data-mp-mepsys]', { timeout: 20000 });
  };
  const changes = () => page.evaluate(() => window.bimcraftLive.editor.changes.length);
  const undo = async () => { await page.locator('[data-undo]').first().click(); await settled(); };
  const check = async () => {
    await page.click('[data-res-tools] summary'); await page.click('[data-mep-check]');
    await page.waitForSelector('[data-mep-issues]:not([hidden])', { timeout: 20000 });
    return page.evaluate(() => ({ lines: [...document.querySelectorAll('[data-mep-issue]')].map((b) => ({ code: b.dataset.mepIssue, text: b.textContent, error: b.closest('li').className })), count: document.querySelector('[data-mep-matchanges]')?.textContent || '' }));
  };
  const select = async (sel, v) => { await page.selectOption(sel, v); await settled(); };
  const draw = async (from, to, { system = 'san', mat, slope }) => {
    await tool('pipe');
    await page.selectOption('[data-mep-sys]', system);
    await planClick(...from);
    await page.selectOption('[data-mep-sys]', system);
    await page.selectOption('[data-mep-mat]', mat);
    await page.selectOption('[data-mep-size]', '4');
    await page.fill('[data-mep-slope]', slope); await page.press('[data-mep-slope]', 'Enter');
    const n = (await runs()).length;
    await planClick(...to);
    await page.keyboard.press('Enter');
    await settled();
    await page.keyboard.press('Escape');
    const R = await runs();
    ok(R.length === n + 1, 'drawn: ' + mat + ' ' + system + ' at ' + slope, R);
    return R[R.length - 1].guid;
  };

  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Drains');
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Drains/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.click('[data-model-layout="plan"]');
  await settled();
  console.log('canvas ' + await page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }) + ', 6 m to the right of the origin at ' + JSON.stringify(await at(6000, 0)) + ', 19 m up at ' + JSON.stringify(await at(0, 19000)));

  console.log('\nMaterial change');
  await tool('pipe');
  await page.click('[data-mopts="pipe"] [data-pspec-open]');
  await page.setInputFiles('[data-pspec-file]', { name: 'cast-iron.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ name: 'Cast iron', material: 'Cast iron', sizes: [{ name: '4', od: 114.3, wall: 5 }] })) });
  await page.waitForTimeout(500);
  await page.click('[data-pspec-save]');
  await settled();
  ok(await page.$$eval('[data-mep-mat] option', (o) => o.map((x) => x.value)).then((v) => v.includes('spec:cast-iron')), 'a pipe spec "Cast iron" is offered as a material');
  const ci = await draw([0, 0], [3000, 0], { mat: 'spec:cast-iron', slope: '0' });
  const pvc = await draw([3000, 0], [6000, 0], { mat: 'pvc', slope: '0' });
  let c = await check();
  const mc = c.lines.filter((l) => l.code === 'mat-change');
  ok(mc.length === 1 && /^Pipe run \(.+\): the material changes here \(Cast iron to PVC\) and no change is declared\.$/.test(mc[0].text), 'the check lists the undeclared change, cast iron to PVC', c.lines);
  await page.screenshot({ path: path.join(SHOTS, '01-undeclared.png') });
  await pick(ci);
  ok(await page.$$eval('[data-mp-mepmatchange] option', (o) => o.map((x) => x.textContent).join('|')) === 'None|First end|Second end|Both ends' && await page.isVisible('[data-mp-mepcoupling]') && await page.getAttribute('[data-mp-mepcoupling]', 'maxlength') === '80', 'Properties: Material change with four choices and a Coupling box of 80 characters');
  let n0 = await changes();
  await select('[data-mp-mepmatchange]', 'second');
  ok(await changes() === n0 + 1, 'marking the end is one undo step');
  await page.waitForSelector('[data-mp-mepcoupling]');
  await page.fill('[data-mp-mepcoupling]', 'Shielded coupling'); await page.press('[data-mp-mepcoupling]', 'Tab'); await settled();
  let R = await runs();
  ok(await changes() === n0 + 2 && R.find((r) => r.guid === ci).coupling === 'Shielded coupling', 'the coupling note is one more step', R.find((r) => r.guid === ci));
  await page.screenshot({ path: path.join(SHOTS, '02-properties.png') });
  c = await check();
  ok(!c.lines.some((l) => /^mat-change/.test(l.code)) && c.count === 'Declared material changes: 1', 'the line is gone; "Declared material changes: 1"', c);
  await page.screenshot({ path: path.join(SHOTS, '03-declared.png') });
  await undo(); await undo();
  c = await check();
  ok(c.lines.some((l) => l.code === 'mat-change') && !c.count, 'two undos: the change is undeclared again', c);
  await page.keyboard.press('Control+y'); await settled(); await page.keyboard.press('Control+y'); await settled();
  ok((await runs()).find((r) => r.guid === ci).coupling === 'Shielded coupling', 'redo brings both back');
  await pick(pvc);
  await select('[data-mp-mepmat]', 'spec:cast-iron');
  c = await check();
  ok(c.lines.filter((l) => l.code === 'mat-change-none').length === 1 && /declared at an end where the material does not change/.test(c.lines.find((l) => l.code === 'mat-change-none').text) && !c.count, 'the second run made cast iron too: the check warns', c);
  await undo();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]);
  await waitStatus(/^Saved /);
  const bytes = fs.readFileSync(await dl.path());
  ok(/'MaterialChange'/.test(bytes.toString('utf8')), 'Save as IFC: the mark is in the file', dl.suggestedFilename());
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.setInputFiles('[data-file]', { name: 'drains-again.ifc', mimeType: 'application/octet-stream', buffer: bytes });
  await waitStatus(/^Opened /);
  if (!(await page.isVisible('[data-plan-wrap]'))) await page.click('[data-model-toggle]');
  await page.waitForFunction(() => window.bimcraftMep?.state.runs.length === 2, null, { timeout: 60000 }).catch(async () => { await page.click('[data-model-toggle]'); });
  await page.click('[data-model-layout="plan"]');
  await settled();
  R = await runs();
  ok(R.some((r) => r.matChange === 'second' && r.coupling === 'Shielded coupling'), 'opened again: mark and note are kept', R);
  c = await check();
  ok(c.count === 'Declared material changes: 1' && !c.lines.some((l) => /^mat-change/.test(l.code)), 'and the check says the same', c);
  const sup = await draw([0, 3000], [3000, 3000], { system: 'cw', mat: 'copper', slope: '0' });
  await pick(sup);
  ok(!(await page.$('[data-mp-mepmatchange]')) && !(await page.$('[data-mp-mepcoupling]')), 'a supply pipe has neither field');

  console.log('\nDesign fall');
  const flat = await draw([0, 1500], [3000, 1500], { mat: 'pvc', slope: '1.5%' });
  c = await check();
  ok(!c.lines.some((l) => l.code === 'design-fall'), 'no design fall set: no line');
  await tool('pipe');
  ok(await page.isVisible('[data-mep-designfall]') && await page.inputValue('[data-mep-designfall]') === '', 'Design fall for drains (%) beside the plumbing standard, empty');
  n0 = await changes();
  await page.fill('[data-mep-designfall]', '2'); await page.press('[data-mep-designfall]', 'Enter'); await settled();
  ok(await changes() === n0 + 1 && await page.inputValue('[data-mep-designfall]') === '2', 'typed 2: saved in the model, one step');
  await page.screenshot({ path: path.join(SHOTS, '04-design-box.png') });
  await page.fill('[data-mep-designfall]', '99'); await page.press('[data-mep-designfall]', 'Enter'); await settled();
  ok(await changes() === n0 + 1 && await page.inputValue('[data-mep-designfall]') === '2', 'a number out of range is refused', [await changes(), n0, await page.inputValue('[data-mep-designfall]'), await page.textContent('[data-status]')]);
  await page.keyboard.press('Escape');
  c = await check();
  const df = c.lines.filter((l) => l.code === 'design-fall');
  ok(df.length === 1 && /^Pipe run \(.+\): falls 1\.5 %, flatter than the design fall of 2 % \(the smallest allowed for this size is 1 %\)$/.test(df[0].text) && !df[0].error, 'the check warns: falls 1.5 %, design 2 %, smallest 1 %', c.lines);
  await page.screenshot({ path: path.join(SHOTS, '05-design-check.png') });
  await pick(flat);
  ok(await page.textContent('[data-mp-mepfallline]') === 'Fall 1.5 % · design 2 % · smallest allowed 1 %', 'Properties: the three numbers on one line', await page.textContent('[data-mp-mepfallline]'));
  await page.screenshot({ path: path.join(SHOTS, '06-fall-line.png') });
  await page.fill('[data-mp-mepslope]', '0.5%'); await page.press('[data-mp-mepslope]', 'Enter'); await settled();
  await page.waitForSelector('[data-mp-mepmin]');
  ok(/Flatter than the plumbing code/.test(await page.textContent('[data-mp-mepmin]')), 'under the smallest allowed: the minimum warning as before');
  c = await check();
  ok(!c.lines.some((l) => l.code === 'design-fall'), '…and it wins: no design line for that run', c.lines);
  await undo();
  await tool('pipe');
  await page.fill('[data-mep-designfall]', ''); await page.press('[data-mep-designfall]', 'Enter'); await settled();
  await page.keyboard.press('Escape');
  c = await check();
  await pick(flat);
  ok(!c.lines.some((l) => l.code === 'design-fall') && await page.textContent('[data-mp-mepfallline]') === 'Fall 1.5 % · smallest allowed 1 %', 'emptied: the design lines are gone', c.lines);
  ok(!errs.length, 'no console errors', errs);
} catch (e) {
  fail++; console.log('  FAIL ' + e.message, errs);
  try { const p = browser.contexts()[0].pages()[0]; await p.screenshot({ path: path.join(SHOTS, 'fail.png') }); console.log('status: ' + await p.textContent('[data-status]')); } catch (x) { /* none */ }
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

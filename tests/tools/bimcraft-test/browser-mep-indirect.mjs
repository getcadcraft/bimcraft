#!/usr/bin/env node
// lane: browser
// time-limit: 290
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mep-indirect.mjs — MW.1239 on the real /lab/bimcraft page. A sanitary drain and a condensate pipe that tees off it and ends
 * in the open: Check connections lists the open end; Properties › Indirect discharge marks it; the check counts it instead, warns when a
 * pipe is drawn onto it; undo; Save as IFC and open again; a cold water pipe has no such field.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session <name> --lab --timeout 600 -- tools/bimcraft-test/browser-mep-indirect.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'tmp/shots/mep-indirect');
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
  const runs = () => page.evaluate(() => window.bimcraftMep.state.runs.map((r) => ({ guid: r.guid, parts: r.parts, points: r.points, mat: r.mat, size: r.size, slope: r.slope, system: r.system, indirect: r.indirect })));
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
    return page.evaluate(() => ({ lines: [...document.querySelectorAll('[data-mep-issue]')].map((b) => ({ code: b.dataset.mepIssue, text: b.textContent })), count: document.querySelector('[data-mep-indirect]')?.textContent || '' }));
  };
  const select = async (sel, v) => { await page.selectOption(sel, v); await settled(); };
  const draw = async (from, to, { system = 'san', mat = 'pvc', size }) => {
    await tool('pipe');
    await page.selectOption('[data-mep-sys]', system);
    await planClick(...from);
    await page.selectOption('[data-mep-sys]', system);
    await page.selectOption('[data-mep-mat]', mat);
    await page.selectOption('[data-mep-size]', size);
    await page.fill('[data-mep-slope]', '0'); await page.press('[data-mep-slope]', 'Enter');
    const n = (await runs()).length;
    await planClick(...to);
    await page.keyboard.press('Enter');
    await settled();
    await page.keyboard.press('Escape');
    const R = await runs();
    ok(R.length === n + 1, 'drawn: ' + system + ' NPS ' + size, R);
    return R[R.length - 1].guid;
  };

  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 120000 });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Indirect');
  await page.fill('[data-new-levels]', '1');
  await page.click('[data-new-ok]');
  await waitStatus(/^New building Indirect/);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await page.click('[data-model-layout="plan"]');
  await settled();

  const san = await draw([0, 0], [6000, 0], { size: '3' });
  const cond = await draw([3000, 0], [3000, 2000], { system: 'cond', size: '2' });
  const open = (c) => c.lines.filter((l) => l.code === 'open-end' && /ondensate/.test(l.text));
  let c = await check();
  ok(open(c).length === 1 && /^Pipe run \(.+\): nothing on its end\.$/.test(open(c)[0].text) && !c.count, 'the condensate pipe is listed: nothing on its end', c);
  await page.screenshot({ path: path.join(SHOTS, '01-open.png') });
  await page.locator('[data-mep-issue="open-end"]', { hasText: 'ondensate' }).click();
  await page.waitForSelector('[data-mp-mepindirect]', { timeout: 20000 });
  ok(await page.$$eval('[data-mp-mepindirect] option', (o) => o.map((x) => x.textContent).join('|')) === 'None|First end|Second end|Both ends', 'picked from the line: Properties shows Indirect discharge with four choices');
  ok(/air gap/.test(await page.textContent('[data-mp-mepindirectnote]')), 'with the note under it');
  let n0 = await changes();
  await select('[data-mp-mepindirect]', 'second');
  ok(await changes() === n0 + 1 && (await runs()).find((r) => r.guid === cond).indirect === 'second', 'Second end chosen: one undo step', await runs());
  await page.waitForSelector('[data-mp-mepindirect]');
  await page.screenshot({ path: path.join(SHOTS, '02-properties.png') });
  c = await check();
  ok(!open(c).length && c.count === 'Indirect discharge ends: 1 (meant to be open)', 'the line is gone; the count line reads 1', c);
  await page.screenshot({ path: path.join(SHOTS, '03-marked.png') });
  await draw([3000, 2000], [4500, 2000], { system: 'cond', size: '2' });
  c = await check();
  const j = c.lines.filter((l) => l.code === 'indirect-joined');
  ok(j.length === 1 && /marked as an indirect discharge, but something is connected to it\.$/.test(j[0].text) && !c.count, 'a pipe drawn onto the marked end: the check warns', c);
  await page.evaluate(() => window.bimcraftMep.api.host.select([]));
  await page.click('[data-mep-issue="indirect-joined"]');
  await page.waitForSelector('[data-mp-mepindirect]', { timeout: 20000 });
  ok(await page.inputValue('[data-mp-mepindirect]') === 'second', 'its line selects the marked pipe');
  await page.screenshot({ path: path.join(SHOTS, '04-joined.png') });
  await undo();
  c = await check();
  ok((await runs()).length === 2 && c.count === 'Indirect discharge ends: 1 (meant to be open)' && !c.lines.some((l) => l.code === 'indirect-joined'), 'Undo takes the new pipe back', c);
  await undo();
  c = await check();
  ok(open(c).length === 1 && !c.count && (await runs()).find((r) => r.guid === cond).indirect === '', 'Undo again takes the mark back', c);
  await page.keyboard.press('Control+y'); await settled();
  ok((await runs()).find((r) => r.guid === cond).indirect === 'second', 'Redo brings the mark back');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-save]')]);
  await waitStatus(/^Saved /);
  const bytes = fs.readFileSync(await dl.path());
  ok(/'IndirectEnd'/.test(bytes.toString('utf8')), 'Save as IFC: the mark is in the file', dl.suggestedFilename());
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.setInputFiles('[data-file]', { name: 'indirect-again.ifc', mimeType: 'application/octet-stream', buffer: bytes });
  await waitStatus(/^Opened /);
  if (!(await page.isVisible('[data-plan-wrap]'))) await page.click('[data-model-toggle]');
  await page.waitForFunction(() => window.bimcraftMep?.state.runs.length === 2, null, { timeout: 60000 }).catch(async () => { await page.click('[data-model-toggle]'); });
  await page.click('[data-model-layout="plan"]');
  await settled();
  ok((await runs()).some((r) => r.system === 'cond' && r.indirect === 'second'), 'opened again: the mark is still set', await runs());
  c = await check();
  ok(!open(c).length && c.count === 'Indirect discharge ends: 1 (meant to be open)', 'and the check says the same', c);
  const cw = await draw([0, 3500], [3000, 3500], { system: 'cw', mat: 'copper', size: '1' });
  await pick(cw);
  ok(!(await page.$('[data-mp-mepindirect]')), 'a cold water pipe has no such field');
  await page.screenshot({ path: path.join(SHOTS, '05-cold-water.png') });
  ok(!errs.length, 'no console errors', errs);
} catch (e) {
  fail++; console.log('  FAIL ' + e.message, errs);
  try { const p = browser.contexts()[0].pages()[0]; await p.screenshot({ path: path.join(SHOTS, 'fail.png') }); console.log('status: ' + await p.textContent('[data-status]')); } catch (x) { /* none */ }
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

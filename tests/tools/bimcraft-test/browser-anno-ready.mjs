#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-anno-ready.mjs — the ready structural plan symbols in the real /lab page: add two from the list, place and turn one, type the
 * deck tag's text, change the view scale, edit a symbol in the family editor, add again (no second one), save and reopen.
 *   tools/gpu-remote/run.sh --session anno-ready --lab -- tools/bimcraft-test/browser-anno-ready.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
const SHOTS = 'tmp/anno-ready';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(500); await quiet(); };
const screenOf = (x, y) => page.evaluate(([x, y]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([x, y]); return [r.left + s.x, r.top + s.y]; }, [x, y]);
const planClick = async (x, y) => { const [px, py] = await screenOf(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.click(px, py); };
const tool = async (name) => { if (!(await page.isVisible(`[data-mtool="${name}"]`))) await page.click('[data-annot-tools] > summary'); await page.click(`[data-mtool="${name}"]`); await settled(); };
const download = async (click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click()]); return { name: d.suggestedFilename(), path: await d.path() }; };
/** The placed symbols as the plan draws them: where, the size of the drawing in paper mm, the words. */
const drawn = (p = page) => p.evaluate(() => (window.bimcraftPlan.view.scene.annos || []).filter((a) => a.kind === 'symbol').map((a) => {
  const g = a.prims[0].geom, pts = g.flatMap((i) => i.pts || []), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { at: a.prims[0].at, w: Math.round((Math.max(...xs) - Math.min(...xs)) * 10) / 10, h: Math.round((Math.max(...ys) - Math.min(...ys)) * 10) / 10, words: g.filter((i) => i.kind === 'text').map((i) => i.text), rot: g.filter((i) => i.kind === 'text').map((i) => i.rot || 0) };
}));
const options = () => page.$$eval('[data-pa-symopt] option', (o) => o.map((x) => [x.value, x.textContent]));
const openList = async () => { await page.click('[data-pa-symready]'); await page.waitForSelector('[data-ready-dialog]'); };
try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('bimcraft.walls'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  console.log(await machine(page));
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Ready symbols'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  if (!(await page.isVisible('[data-mtool="wrect"]'))) await page.click('[data-wall-shapes] > summary');
  await page.click('[data-mtool="wrect"]'); await planClick(0, 0); await planClick(8000, 6000); await settled();

  console.log('== the list');
  await tool('annoSymbol');
  ok(await page.isVisible('[data-pa-symready]'), 'the options row has Add ready symbols');
  await openList();
  const list = await page.$$eval('[data-ready-dialog] li', (li) => li.map((l) => [l.querySelector('span').textContent, l.querySelectorAll('svg polyline, svg polygon').length]));
  ok((await page.textContent('[data-ready-dialog] h3')) === 'Structural plans' && list.length === 7 && list.every((l) => l[1] > 0), 'Structural plans: seven, each with a picture', list);
  ok(list.map((l) => l[0]).join('|') === 'One-way span|Two-way span|Deck tag|Area reinforcement|Bar mark|Top layer mark|Bottom layer mark', 'their names', list.map((l) => l[0]));
  ok(await page.getByRole('checkbox', { name: 'One-way span' }).count() === 1, 'each tick is named for a screen reader');
  await page.click('[data-ready-ok]');
  ok(await page.isVisible('[data-ready-dialog]'), 'Add with nothing ticked keeps the dialog');
  await page.check('[data-ready="ready-str-one-way"]'); await page.check('[data-ready="ready-str-deck-tag"]');
  await shot('1-list');
  await page.click('[data-ready-ok]'); await settled();
  let opts = await options();
  ok(opts.map((o) => o[1]).join('|') === 'One-way span|Deck tag', 'both are among the project\'s annotation symbols', opts);

  console.log('== place, turn, type');
  await page.selectOption('[data-pa-symopt]', 'ready-str-one-way');
  await planClick(2500, 3000); await settled();
  await page.selectOption('[data-pa-symopt]', 'ready-str-deck-tag');
  await planClick(5500, 3000); await settled();
  let S = await drawn();
  ok(S.length === 2 && S[0].w === 24 && S[1].words[0] === 'Deck type', 'both placed; the deck tag shows its default words', S);
  await page.click('[data-mtool="select"]'); await settled();
  await planClick(2500, 3000); await settled();
  ok(!(await page.isVisible('[data-pa-symtext]')), 'a span arrow has no text to type');
  await page.click('[data-pa-symturn]'); await settled();
  S = await drawn();
  ok(S.length === 2 && S.some((s) => s.h === 24 && s.w < 5), 'the one-way span is turned 90 degrees', S);
  await planClick(5500, 3000); await settled();
  await page.fill('[data-pa-symtext]', '75 mm deck'); await page.press('[data-pa-symtext]', 'Tab'); await settled();
  S = await drawn();
  ok(S.some((s) => s.words[0] === '75 mm deck'), 'the deck type typed is drawn', S);
  await page.click('[data-pa-symturn]'); await settled(); await page.click('[data-pa-symturn]'); await settled();
  S = await drawn();
  ok(S.some((s) => s.words[0] === '75 mm deck' && Math.abs(s.rot[0]) < 0.01), 'turned upside down, the words still read the right way up', S);
  await shot('2-placed');

  console.log('== view scale');
  const paper = () => page.evaluate(() => ({ ratio: window.bimcraftPlan.view.scene.annoRatio }));
  const before = { s: await drawn(), r: (await paper()).ratio };
  const level = await page.getAttribute('[data-pb-range]', 'data-pb-range');
  await page.click(`[data-pb-range="${level}"]`);
  await page.waitForSelector('[data-pv-scale]');
  const changed = await page.evaluate(() => { const s = document.querySelector('[data-pv-scale]'); const o = [...s.options].map((o) => o.value).filter((v) => v !== '0' && v !== s.value); s.value = o.includes('200') ? '200' : o[o.length - 1]; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; });
  await page.click('[data-pv-ok]');
  await settled();
  const after = { s: await drawn(), r: (await paper()).ratio };
  ok(after.r === Number(changed) && after.r !== before.r && JSON.stringify(after.s.map((x) => [x.w, x.h])) === JSON.stringify(before.s.map((x) => [x.w, x.h])), 'another view scale: the same paper size', { changed, before: before.r, after: after.r, b: before.s, a: after.s });
  await shot('3-scale');

  console.log('== the family editor');
  await page.evaluate(() => window.bimcraftFamilies.api.openList());
  await page.click('[data-famlist-open="ready-str-one-way"]');
  await page.click('[data-fam-edit]');
  await page.waitForSelector('[data-fe-sympart="shaft"]');
  await page.click('[data-fe-sympart="shaft"]');
  const fields = await page.$$eval('[data-fe-symfields] input', (i) => i.map((x) => x.value));
  const at = fields.indexOf('12');
  ok(at >= 0, 'its lines are there to edit', fields);
  const input = (await page.$$('[data-fe-symfields] input'))[at];
  await input.fill('14'); await input.press('Tab'); await page.waitForTimeout(600);
  await shot('4-editor');
  await page.click('[data-fe-save]'); await settled();
  S = await drawn();
  ok(S.some((s) => s.h === 26), 'the edited line is drawn on the placed symbol', S);

  console.log('== adding again');
  await page.click('[data-mtool="select"]').catch(() => {}); await tool('annoSymbol');
  await openList();
  ok(await page.isDisabled('[data-ready="ready-str-one-way"]') && await page.isDisabled('[data-ready="ready-str-deck-tag"]') && !(await page.isDisabled('[data-ready="ready-str-two-way"]')), 'those two cannot be ticked');
  ok((await page.$$('[data-ready-present]')).length === 2 && /Already in this project/.test(await page.textContent('[data-ready-dialog]')), 'the list says they are already in the project');
  await shot('5-again');
  for (const k of ['two-way', 'area-reinf', 'bar-mark', 'top-layer', 'bottom-layer']) await page.check(`[data-ready="ready-str-${k}"]`);
  await page.click('[data-ready-ok]'); await settled();
  opts = await options();
  ok(opts.length === 7 && new Set(opts.map((o) => o[0])).size === 7, 'the other five added, none twice', opts);
  let y = 1000;
  for (const k of ['two-way', 'area-reinf', 'bar-mark', 'top-layer', 'bottom-layer']) { await page.selectOption('[data-pa-symopt]', 'ready-str-' + k); await planClick(y, 1200); await settled(); y += 1500; }
  S = await drawn();
  ok(S.length === 7 && ['B1', 'T', 'B'].every((w) => S.some((s) => s.words.includes(w))), 'all seven placed', S.map((s) => s.words));
  await shot('6-all');

  console.log('== save, reopen');
  const saved = await download(() => page.click('[data-save]'));
  const keep = path.join(SHOTS, 'ready.ifc');
  fs.copyFileSync(saved.path, keep);
  const second = await ctx.newPage();
  second.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await second.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await second.setInputFiles('[data-file]', keep);
  await second.waitForFunction(() => !!window.bimcraftLive?.editor, null, { timeout: 90000 });
  await second.waitForSelector('[data-model-layout="plan"]', { timeout: 60000 });
  await second.click('[data-model-layout="plan"]');
  await second.waitForFunction(() => (window.bimcraftPlan.view.scene?.annos || []).filter((a) => a.kind === 'symbol').length >= 7, null, { timeout: 60000 }).catch(() => {});
  const again = await drawn(second);
  await second.screenshot({ path: path.join(SHOTS, '7-reopened.png') });
  ok(again.length === 7 && again.some((s) => s.words[0] === '75 mm deck') && again.some((s) => s.h === 26), 'reopened: seven symbols, the typed words and the edited line', again);
  await second.close();
  const real = problems.filter((m) => !/status of 429/.test(m));
  ok(real.length === 0, 'no console errors', real.slice(0, 5));
} catch (e) { fail++; console.log('  FAIL ' + e.message.slice(0, 900)); console.log(problems.slice(0, 8)); await shot('zz-error').catch(() => {}); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

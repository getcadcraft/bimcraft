/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-curtain-corner.mjs — MW.1675 on the real /lab page, by clicks, typing and drags: a top that follows Level 2, offsets, the end
 * grips (drag and typed length), the corner of two systems (sections and sizes), No mullion (mitred glass), 135 degrees, Save and
 * reopen, a corner parted and met again.
 *   node tools/bimcraft-test/browser-curtain-corner.mjs --part top --shots tmp/mw1675      (on the lab server; then --part corner, then
 *   --part none: parts so each stays inside five minutes; corner and none start from the file the part before saved)
 */
import fs from 'node:fs';
import path from 'node:path';
import { openLab } from './bk-page.mjs';

process.env.BK_WAIT = 'load';
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'top';
const L = await openLab({ tag: 'mw1675', units: 'mm', viewport: { width: 1600, height: 1600 } });
const { page, ok } = L;
page.setDefaultTimeout(12000);
fs.mkdirSync('tmp/mw1675', { recursive: true });
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const J = (x) => JSON.stringify(x);
const wait = async () => { await page.waitForTimeout(400); await L.settled(); await page.waitForTimeout(300); await L.settled(); };
const state = () => page.evaluate(() => {
  const api = window.bimcraftCurtain.api; api.read();
  return api.list().map((c) => ({ guid: c.guid, id: c.id, top: c.topLevel, len: c.totals.uMax - c.totals.uMin, h: c.totals.vMax - c.totals.vMin, z: c.frame.o[2], u: c.linesU.map((l) => Math.round(l.at)), v: c.linesV.map((l) => Math.round(l.at)),
    e: c.corner ? c.corner.e : null, posts: c.corner?.p.length || 0, q: c.corner?.p[0]?.q.length || 0, set: c.cornerSet, glass: c.totals.glass, plates: c.plates.length }));
});
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const planClick = async (x, y) => { await page.evaluate(([x, y]) => { window.bimcraftPlan.move([x, y]); window.bimcraftPlan.click([x, y]); }, [x, y]); await page.waitForTimeout(250); await L.settled(); };
/** The drawing below the tool rows that lie over the canvas's upper part: y = 0 at 1150 px from the window's top. */
const frame = () => page.evaluate(() => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); pv.scale = r.width / 13000; pv.cx = 4000; pv.cy = 0; pv.userMoved = true; for (let i = 0; i < 2; i++) { const y = r.top + pv.toScreen([0, 0]).y; pv.cy += (1150 - y) / pv.scale; } pv.render(); });
const system = async (a, b) => { await L.tool('curtain'); await wait(); await planClick(...a); await planClick(...b); await wait(); await L.tool('select'); await wait(); };
const clear = async () => { await page.keyboard.press('Escape'); await page.evaluate(() => window.bimcraftVis.pick([])); await page.waitForTimeout(200); };
/** A real click on the plan picks what is there. */
const pickAt = async (x, y) => { await clear(); await frame(); await L.mouseClick(x, y); await wait(); };
/** Open the panel a control stands in, as a person would. */
const reveal = async (sel) => { if (!(await page.isVisible(sel))) { await page.click(`section.bc-sec:has(${sel}) [data-af="closed"]`); await page.waitForSelector(sel, { state: 'visible', timeout: 10000 }); } };
const field = async (attr, value) => { await reveal(`[${attr}]`); await page.fill(`[${attr}]`, value); await page.press(`[${attr}]`, 'Tab'); await wait(); };
const choose = async (attr, value) => { await page.selectOption(`[${attr}]`, value); await wait(); };
const act = async (name) => { await page.click(`[data-act="${name}"]`); await wait(); };
const grips = () => page.evaluate(() => window.bimcraftCurtainGrips.gripsOf());
const drag = async (from, to, typed = '') => {
  await frame();
  const a = await L.at(...from), b = await L.at(...to);
  await page.mouse.move(...a, { steps: 3 }); await page.mouse.down(); await page.mouse.move(...b, { steps: 8 });
  if (typed) { await page.keyboard.type(typed); await page.keyboard.press('Enter'); }
  await page.mouse.up(); await wait();
};
const level2 = () => page.evaluate(() => window.bimcraftRes.api.ed() && [...document.querySelectorAll('[data-lv-elev]')].map((x) => [x.getAttribute('data-lv-elev'), x.value]));
const t0 = Date.now(), head = (text) => console.log('== ' + text + '  [' + Math.round((Date.now() - t0) / 1000) + ' s]');
const keep = (name) => path.resolve('tmp/mw1675/' + name + '.ifc');
const save = async (name) => fs.writeFileSync(keep(name), Buffer.from(await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()))));
const open = async (name, n) => {
  await page.setInputFiles('[data-file]', keep(name)); await L.waitStatus(/^Opened /, 120000);
  await page.waitForTimeout(1500);
  if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]', { timeout: 90000 });
  await page.waitForFunction((n) => window.bimcraftCurtain && (window.bimcraftCurtain.api.read(), window.bimcraftCurtain.api.list().length === n), n, { timeout: 90000 });
  await page.click('[data-model-layout="split"]', { timeout: 30000 }); await wait();
  await frame();
};
const iso = async (name) => { await page.evaluate(() => window.bimcraftRes.api.host.viewer().view('iso')); await page.waitForTimeout(900); await L.shot(name); };

let s, g;
try {
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });
  if (PART === 'top') {
  await L.newBuilding({ name: 'Corner', levels: 2, height: '3000 mm' });
  await page.click('[data-model-layout="split"]'); await wait();
  await frame();

  head('1: a top that follows Level 2');
  await L.tool('curtain'); await wait();
  await field('data-cw-sv', '1000');
  await L.tool('select'); await wait();
  await system([0, 0], [6000, 0]);
  s = await state();
  const lv = await level2();
  const l2 = lv?.find((x) => parseFloat(x[1].replace(/[^0-9.-]/g, '')) === 3000)?.[0];
  if (!s.length || !l2) { throw new Error('no system or no level list: ' + await status() + ' ' + J(lv)); }
  ok(s.length === 1 && s[0].top === l2 && near(s[0].h, 3000) && J(s[0].v) === '[1000,2000]', 'drawn: 6000 long, its top follows Level 2, 3000 high', J(s));
  await field(`data-lv-elev="${l2}"`, '3500');
  s = await state();
  ok(near(s[0].h, 3500) && J(s[0].v) === '[1000,2000,3000]' && s[0].plates === 16, 'Level 2 typed to 3500: 3500 high, the level lines carry on, panes remade', J(s));
  await pickAt(750, 0);
  ok(await page.locator('[data-mp-cwtoplevel]').count() === 1 && /3500/.test(await page.locator('[data-mp-cwheight]').textContent()), 'the card: Top = Level 2, Height shown and not typed', await page.locator('[data-mp-cwheight]').textContent().catch(() => 'none'));
  await field('data-mp-cwtopoffset', '-200');
  ok(await page.locator('[data-mp-cwbaseoffset]').count() === 1, 'the system stays picked after a change in the card');
  await field('data-mp-cwbaseoffset', '100');
  s = await state();
  ok(near(s[0].h, 3200) && near(s[0].z, 100), 'top offset -200 and base offset 100: 3200 high from 100', J(s));
  await L.shot('1-card');
  await field(`data-lv-elev="${l2}"`, '50');
  const said = await status();
  ok(/at or below/.test(said) && near((await state())[0].h, 3200), 'Level 2 typed below the base: refused in words, nothing changed', said);
  await pickAt(750, 0);
  await field('data-mp-cwbaseoffset', '0'); await field('data-mp-cwtopoffset', '0');
  s = await state();
  ok(near(s[0].h, 3500) && near(s[0].z, 0), 'offsets back to 0', J(s));

  head('2: the end grips');
  await pickAt(750, 0);
  g = await grips();
  ok(g.length === 2 && near(g[1].p[0], 6000), 'a picked system has a grip at each end', J(g));
  await drag([6000, 0], [7500, 0]);
  s = await state();
  ok(near(s[0].len, 7500, 20) && J(s[0].u) === '[1500,3000,4500,6000]', 'the end grip dragged 1500 along: 7500 long, lines inside stay, a spaced grid carries on', J(s));
  await L.shot('2-grips');
  await act('undo'); s = await state();
  ok(near(s[0].len, 6000) && J(s[0].u) === '[1500,3000,4500]', 'one Undo puts it back', J(s));
  await pickAt(750, 0);
  await drag([6000, 0], [6600, 0], '7000');
  s = await state();
  ok(near(s[0].len, 7000, 0.01), 'a length typed while the grip is held, Enter: 7000', J(s));
  await act('undo');

  await save('top');
  } else if (PART === 'corner') {
  await open('top', 1);
  head('3: the corner');
  await system([6000, 0], [6000, 4500]);
  s = await state();
  ok(s.length === 2 && s[0].posts === 1 && near(s[0].e[1], 75) && near(s[1].e[0], 75), 'a second system at 90 degrees: the shared post', J(s));
  await pickAt(6000, 0);
  ok(await page.locator('[data-mp-cwckind1]').count() === 1 && await page.locator('[data-mp-cwckind0]').count() === 0, 'a click on the post picks the owner: its End corner is in the card');
  await field('data-mp-cwcwidth1', '120');
  s = await state();
  ok(near(s[0].e[1], 60) && near(s[1].e[0], 75) && s[0].posts === 1, 'width 120: the post changes and the panes end at its faces', J(s));
  await pickAt(6000, 0);
  await field('data-mp-cwcdepth1', '120');
  s = await state();
  ok(near(s[1].e[0], 60), 'depth 120: the other system ends at its face too', J(s));
  await pickAt(6000, 0);
  await choose('data-mp-cwcsection1', 'angle');
  s = await state();
  ok(s[0].q === 6, 'section Angle: an L', J(s));
  await iso('3-angle');
  await pickAt(6000, 0);
  await field('data-mp-cwcwidth1', '40');
  ok(/does not fit/.test(await status()) && (await state())[0].q === 6, 'an L shorter than the corner: refused in words', await status());
  await pickAt(6000, 0);
  await choose('data-mp-cwcsection1', 'round');
  s = await state();
  ok(s[0].q === 32 && near(s[0].e[1], 75), 'section Round', J(s));
  await iso('4-round');
  await pickAt(6000, 0);
  const mats = await page.locator('[data-mp-cwcmat1] option').count();
  if (mats > 1) { const v = await page.locator('[data-mp-cwcmat1] option').nth(1).getAttribute('value'); await choose('data-mp-cwcmat1', v); ok((await state())[0].set[1].material === v, 'the post takes a project material', v); } else console.log('  (no project material in a new building: the material list holds "As the border" only)');

  await save('corner');
  } else {
  await open('corner', 2);
  const glass0 = (await state()).reduce((n, c) => n + c.glass, 0);
  head('4: No mullion');
  await pickAt(5300, 0);
  await choose('data-mp-cwckind1', 'none');
  s = await state();
  ok(s[0].posts === 0 && s[0].e[1].c === 0 && near(Math.abs(s[0].e[1].k), 1, 1e-6) && near(Math.abs(s[1].e[0].k), 1, 1e-6), 'No mullion: no post, both end panes mitred', J(s.map((c) => c.e)));
  const glass1 = s[0].glass + s[1].glass;
  ok(glass1 - glass0 > 3e5, 'the glass area is up by the strips (m2: ' + ((glass1 - glass0) / 1e6).toFixed(3) + ')');
  await L.shot('5-none-plan');
  await iso('6-none-3d');
  await act('undo'); s = await state();
  ok(s[0].posts === 1, 'one Undo: the post again', J(s.map((c) => c.e)));
  await act('redo');
  await pickAt(5300, 0);
  await field('data-mp-cwcjoint1', '10');
  s = await state();
  ok(near(s[0].e[1].c, 7.071, 0.01), 'a 10 mm glass joint', J(s[0].e));
  await pickAt(5300, 0);
  await field('data-mp-cwcjoint1', '0');

  head('5: 135 degrees, reopen, part and meet');
  await clear();
  await pickAt(6000, 3000);
  await page.keyboard.press('Delete'); await wait();
  s = await state();
  ok(s.length === 1 && !s[0].e, 'the second deleted: the first has its own end post', J(s));
  await system([6000, 0], [9000, 3000]);
  s = await state();
  ok(s.length === 2 && s[0].posts === 0 && near(Math.abs(s[0].e?.[1]?.k), Math.tan(Math.PI / 8), 1e-4), 'at 135 degrees the mitre follows (the owner kept its choice)', J(s.map((c) => c.e)));
  await iso('7-135');
  await save('n135');
  const was = J((await state()).map((c) => [c.e, c.posts, c.set, Math.round(c.glass), c.top, c.plates]));
  await page.reload({ waitUntil: 'load', timeout: 150000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });
  await open('n135', 2);
  const now = J((await state()).map((c) => [c.e, c.posts, c.set, Math.round(c.glass), c.top, c.plates]));
  ok(now === was, 'saved, reopened: the same corner', now + ' / ' + was);
  await pickAt(7500, 1500);
  g = await grips();
  ok(g.length === 2, 'the second system picked after reopen: two grips', J(g));
  await drag([6000, 0], [6800, -900]);
  s = await state();
  ok(!s[0].e && !s[1].e, 'its grip dragged away from the corner: both have their own end posts', J(s.map((c) => c.e)));
  await L.shot('8-parted');
  await pickAt(7900, 1050);
  g = await grips();
  if (g.length === 2) await drag(g[0].p, [6000, 0]);
  s = await state();
  ok(s[0].e?.[1]?.k !== undefined && s[0].posts === 0, 'dragged back: the corner returns with its settings', J([g, s.map((c) => [c.e, c.len])]));
  await L.shot('9-back');
  }
} catch (e) {
  ok(false, 'the run stopped: ' + String(e.message).split('\n').slice(0, 8).join(' | '));
  await L.shot('9-stopped');
}
const code = L.done();
await L.close();
process.exit(code);

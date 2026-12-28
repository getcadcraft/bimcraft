/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-curtain-panes.mjs — MW.1634 on the real /lab page: a pane type of one's own, applied by clicks in the plan and the 3D
 * view, an empty pane, the totals and schedule, Save and reopen; one corner post where two systems meet (90 and 135 degrees),
 * gone when they part, Undo, the Corner post tick.
 *   node tools/bimcraft-test/browser-curtain-panes.mjs --part panes --shots tmp/mw1634     (on the lab server; then --part corner, then
 *   --part reopen: parts so each stays inside five minutes on a slow machine; reopen reads the files the first two saved)
 */
import fs from 'node:fs';
import path from 'node:path';
import { openLab, M } from './bk-page.mjs';

process.env.BK_WAIT = 'load';
const PART = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'panes';
const L = await openLab({ tag: 'mw1634', units: 'mm', viewport: { width: 1600, height: 1100 } });
const { page, ok } = L;
const SAVE = (name) => path.resolve('tmp/mw1634/' + name);
fs.mkdirSync('tmp/mw1634', { recursive: true });
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const J = (x) => JSON.stringify(x);
const wait = async () => { await page.waitForTimeout(500); await L.settled(); await page.waitForTimeout(400); await L.settled(); };
const state = () => page.evaluate(() => {
  const api = window.bimcraftCurtain.api; api.read();
  return api.list().map((c) => ({ guid: c.guid, id: c.id, plates: c.plates.length, panels: c.totals.panels, net: c.totals.net, glass: c.totals.glass, byType: c.totals.byType, types: c.paneTypes,
    corner: c.corner ? { e: c.corner.e, posts: c.corner.p.length } : null, ticked: c.cornerPost, mullions: c.totals.mullions }));
});
const posts = (s) => s.reduce((n, c) => n + (c.corner?.posts || 0), 0);
const pick = async (i = 0) => { await page.evaluate((i) => { window.bimcraftCurtain.api.read(); const c = window.bimcraftCurtain.api.list()[i]; window.bimcraftVis.pick([window.bimcraftRes.api.kb() + c.id]); }, i); await page.waitForSelector('[data-mp-cwpaneapply]', { timeout: 20000 }); };
const act = async (name) => { await page.click(`[data-act="${name}"]`); await wait(); };
const planClick = async (x, y) => { await page.evaluate(([x, y]) => { window.bimcraftPlan.move([x, y]); window.bimcraftPlan.click([x, y]); }, [x, y]); await page.waitForTimeout(300); await L.settled(); };
const screen3d = (mm) => page.evaluate((q) => {
  const v = window.bimcraftRes.api.host.viewer(), ed = window.bimcraftRes.api.ed(), C = ed.api.GetCoordinationMatrix(ed.mid), k = 0.001;
  const p = [q[0] * k, q[2] * k, -q[1] * k];
  return v.project([C[0] * p[0] + C[4] * p[1] + C[8] * p[2] + C[12], C[1] * p[0] + C[5] * p[1] + C[9] * p[2] + C[13], C[2] * p[0] + C[6] * p[1] + C[10] * p[2] + C[14]]);
}, mm);
const click3d = async (mm) => { const s = await screen3d(mm); await page.mouse.move(s.x, s.y, { steps: 3 }); await page.mouse.click(s.x, s.y); await wait(); };
const front = async () => { await page.evaluate(() => window.bimcraftRes.api.host.viewer().view('front')); await page.waitForTimeout(900); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const symbols = () => page.evaluate(() => { const c = window.bimcraftCurtain.api.list()[0], k = window.bimcraftRes.api.kb() + c.id; const s = window.bimcraftPlan.view.scene.symbols.find((x) => x.key === k); return { solid: s.solid.map((p) => { const xs = p.map((q) => q[0]); return [Math.round(Math.min(...xs)), Math.round(Math.max(...xs))]; }), lines: s.lines.length }; });
const system = async (a, b) => { await L.tool('curtain'); await wait(); await planClick(...a); await planClick(...b); await wait(); await L.tool('select'); await wait(); };
/** A change the Properties have no box for (the length): the app's own op, then the screen brought up to date. */
const stretch = (guid, len, h = 3000) => page.evaluate(async ([url, guid, len, h]) => { const CW = await import(url), host = window.bimcraftRes.api.host; window.bimcraftRes.api.ed().modelChange(CW.changeCurtain(guid, { outline: [[0, 0], [len, 0], [len, h], [0, h]] }), { label: 'Lengthen', verb: 'Changed' }); host.afterEdit(); }, [M('model-curtain.js'), guid, len, h]).then(wait);

try {
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });
  if (PART === 'reopen') {
    const key = (x) => J(x.map((c) => [c.plates, Math.round(c.glass), c.byType, c.types, c.corner]));
    for (const name of ['panes', 'corner']) {
      if (name !== 'panes') { await page.reload({ waitUntil: 'load', timeout: 150000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 }); }
      await page.setInputFiles('[data-file]', SAVE(name) + '.ifc'); await L.waitStatus(/^Opened /, 120000);
      if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]');
      await page.waitForFunction(() => window.bimcraftCurtain && (window.bimcraftCurtain.api.read(), window.bimcraftCurtain.api.list().length >= 1), null, { timeout: 120000 }); await wait();
      const was = JSON.parse(fs.readFileSync(SAVE(name) + '.json', 'utf8')), now = await state();
      ok(key(now) === key(was) && (name === 'panes' ? now[0].byType.p1 === 4 : posts(now) === 1), 'saved, reopened: ' + (name === 'panes' ? 'the same panes, type and totals' : 'one post, the same setbacks'), key(now) + ' / ' + key(was));
      await L.shot('7-reopened-' + name);
    }
  } else {
  await L.newBuilding({ name: 'Panes', levels: 2, height: '3000 mm' });
  await page.click('[data-model-layout="split"]'); await wait();
  await L.frame(-2000, -5000, 11000, 8000);
  await L.tool('curtain'); await wait();
  await page.fill('[data-cw-sv]', '1000'); await page.press('[data-cw-sv]', 'Tab');
  await L.tool('select'); await wait();
  await system([0, 0], [6000, 0]);
  let s = await state();
  if (!s.length) { await L.shot('0-failed'); throw new Error('no curtain system: ' + await status()); }
  ok(s.length === 1 && s[0].plates === 12 && near(s[0].glass, s[0].net) && !s[0].corner && s[0].ticked, '1: a curtain system of 4 x 3 panes, all glass, Corner post ticked', J(s));
  const glass0 = s[0].glass;

  if (PART === 'panes') {
  console.log('== a pane type of one\'s own');
  await pick();
  await page.fill('[data-mp-cwtadd]', 'Spandrel'); await page.press('[data-mp-cwtadd]', 'Enter'); await wait();
  await pick();
  await page.fill('[data-mp-cwtthick]', '30'); await page.press('[data-mp-cwtthick]', 'Tab'); await wait();
  s = await state();
  ok(s[0].types.length === 1 && s[0].types[0].name === 'Spandrel' && s[0].types[0].thickness === 30 && s[0].types[0].kind === 'solid', 'type Spandrel, 30 mm, solid', J(s[0].types));
  await pick();
  ok((await page.locator('[data-mp-cwtmat] option').first().textContent()) === 'Aluminum', 'its material starts as aluminum');
  await page.selectOption('[data-mp-cwpanepick]', 'p1');
  await page.click('[data-mp-cwpaneapply]');
  ok(/Click panes/.test(await status()), 'the status says to click panes', await status());
  await planClick(750, 0);
  ok((await page.locator('[data-cw-rows] [data-cw-row]').count()) === 3, 'a plan click on stacked panes asks which row');
  await L.shot('1-which-row');
  await page.click('[data-cw-row="1"]'); await wait();
  await planClick(2250, 0); await page.click('[data-cw-row="1"]'); await wait();
  await front();
  await click3d([3750, 0, 500]); await click3d([5250, 0, 500]);
  s = await state();
  ok(s[0].byType.p1 === 4 && s[0].plates === 12 && s[0].glass < glass0, 'the four bottom panes are solid (2 clicked in the plan, 2 in 3D); glass area less', J(s[0]) + ' ' + await status());
  await page.keyboard.press('Escape'); await wait();
  const glass4 = s[0].glass;
  await pick();
  ok(await page.locator('[data-mp-cwtremove]').isDisabled(), 'a type in use cannot be removed');
  await page.selectOption('[data-mp-cwpanepick]', 'empty');
  await page.click('[data-mp-cwpaneapply]');
  await front();
  await click3d([2250, 0, 1500]);
  await page.keyboard.press('Escape'); await wait();
  s = await state();
  ok(s[0].byType.empty === 1 && s[0].plates === 11 && s[0].panels === 11 && s[0].glass < glass4 - 1e6, 'one pane empty: no plate, glass area of the remaining glass only', J(s[0]));
  await front(); await L.shot('2-panes-3d');
  let sym = await symbols();
  ok(sym.solid.some(([a, b]) => b - a > 1300) && sym.solid.filter(([a, b]) => b - a > 1300).length >= 3, 'the plan draws the solid panels filled', J(sym));
  await L.shot('3-panes-plan');
  await pick();
  const glassText = await page.locator('[data-mp-cwglass]').textContent();
  ok(glassText.replace(/[^\d.,/ ]/g, '').length > 0 && (await page.locator('[data-mp-cwpanes]').textContent()) === '11', 'Properties: 11 panes and the glass area', glassText);
  await page.evaluate(() => { const h = document.querySelector('[data-msched-sec] [data-af="closed"]'); if (h) h.click(); });
  await page.selectOption('[data-msched-kind]', 'curtain'); await page.waitForTimeout(400);
  const sch = await page.evaluate(() => ({ head: [...document.querySelectorAll('[data-msched] thead th')].map((x) => x.textContent), row: [...document.querySelector('[data-msched] tbody tr').children].map((c) => c.textContent) }));
  ok(sch.head.slice(-2).join('|') === 'Spandrel panes|Empty panes' && sch.row.slice(-2).join('|') === '4|1', 'the schedule has the pane type counts, last', J(sch));
  await L.shot('4-schedule');

  const keep = SAVE('panes');
  fs.writeFileSync(keep + '.ifc', Buffer.from(await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()))));
  fs.writeFileSync(keep + '.json', J(await state()));
  } else {
  console.log('== the corner post');
  await system([6000, 0], [6000, 4500]);
  s = await state();
  ok(s.length === 2 && posts(s) === 1 && s[0].corner?.e[1] === 75 && s[1].corner?.e[0] === 75, 'a second system at 90 degrees: one post, both set back 75', J(s.map((c) => c.corner)));
  const symC = await symbols();
  ok(symC.solid.some(([a, b]) => a === 5925 && b === 6075), 'the plan shows one post at the corner', J(symC.solid));
  await page.evaluate(() => window.bimcraftRes.api.host.viewer().view('iso')); await page.waitForTimeout(900); await L.shot('5-corner-90');
  await stretch(s[0].guid, 7000);
  s = await state();
  ok(posts(s) === 0 && !s[0].corner && !s[1].corner, 'the first lengthened: the post is gone, end posts back', J(s.map((c) => c.corner)));
  await stretch(s[0].guid, 6000);
  s = await state();
  ok(posts(s) === 1, 'brought back: one post again', J(s.map((c) => c.corner)));
  await act('undo'); s = await state();
  ok(posts(s) === 0, 'Undo once: back one step', J(s.map((c) => c.corner)));
  await act('redo'); s = await state();
  ok(posts(s) === 1, 'Redo: the post again');
  await pick(1);
  await page.click('[data-mp-cwcorner]'); await wait();
  s = await state();
  ok(posts(s) === 0 && !s[1].ticked, 'Corner post unticked: two posts', J(s.map((c) => c.corner)));
  await act('undo'); s = await state();
  ok(posts(s) === 1, 'Undo the tick: one post');
  await pick(1);
  await page.keyboard.press('Delete'); await wait();
  s = await state();
  ok(s.length === 1 && !s[0].corner, 'the other deleted: its end post is back', J(s));
  await system([6000, 0], [9000, 3000]);
  s = await state();
  ok(posts(s) === 1 && near(s[0].corner.e[1], 75 * Math.tan(Math.PI / 8), 0.01), '135 degrees: one post, set back by the mitre', J(s.map((c) => c.corner)));
  await page.evaluate(() => window.bimcraftRes.api.host.viewer().view('iso')); await page.waitForTimeout(900); await L.shot('6-corner-135');
  const keep2 = SAVE('corner');
  fs.writeFileSync(keep2 + '.ifc', Buffer.from(await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()))));
  fs.writeFileSync(keep2 + '.json', J(await state()));
  }
  }
} catch (e) {
  ok(false, 'the run stopped: ' + String(e.message).split('\n')[0]);
  await L.shot('9-stopped');
}
const code = L.done();
await L.close();
process.exit(code);

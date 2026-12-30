/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-curtain-infill.mjs — MW.1475 on the real /lab page: a door and a window set into panes of a curtain system (Properties,
 * a click in the 3D view and in the plan), grid changes under them, the schedules, Save and reopen, Delete, the refusals.
 *   tools/gpu-remote/run.sh --session mw1475b --lab --timeout 600 -- tools/bimcraft-test/browser-curtain-infill.mjs --shots tmp/mw1475
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from './bk-page.mjs';

process.env.BK_WAIT = 'load';   // the lab page keeps fetching: do not wait for a quiet network
const L = await openLab({ tag: 'mw1475', units: 'mm', viewport: { width: 1600, height: 1100 } });
const { page, ok } = L;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-cwin-'));
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const J = (x) => JSON.stringify(x);
const wait = async () => { await page.waitForTimeout(500); await L.settled(); await page.waitForTimeout(400); await L.settled(); };
const state = (i = 0) => page.evaluate((i) => {
  const api = window.bimcraftCurtain.api; api.read();
  const c = api.list()[i];
  return c && { guid: c.guid, id: c.id, panes: c.totals.panels, net: c.totals.net, doors: c.totals.doors, windows: c.totals.windows, plates: c.plates.length,
    placed: c.placed.map((r) => ({ kind: r.entry.kind, why: r.why, guid: r.entry.guid, id: r.id, w: r.rect ? r.rect.u1 - r.rect.u0 : null, h: r.rect ? r.rect.v1 - r.rect.v0 : null, hand: r.entry.hand, face: r.entry.face })) };
}, i);
const door = (s) => s.placed.find((r) => r.kind === 'door');
const pickSystem = async (i = 0) => { await page.evaluate((i) => { window.bimcraftCurtain.api.read(); const c = window.bimcraftCurtain.api.list()[i]; window.bimcraftVis.pick([window.bimcraftRes.api.kb() + c.id]); }, i); await page.waitForSelector('[data-mp-cwindoor]', { timeout: 20000 }); };
const pickId = async (id) => { await page.evaluate((id) => window.bimcraftVis.pick([window.bimcraftRes.api.kb() + id]), id); await page.waitForTimeout(500); };
const typeInto = async (locator, value) => { await locator.fill(value); await locator.press('Tab'); await wait(); };
const press = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(300); };
const act = async (name) => { await page.click(`[data-act="${name}"]`); await wait(); };
/** The screen point in the 3D view of the middle of a model point (mm, level 1), through the same conversion the app's face click reads back. */
const screen3d = (mm) => page.evaluate((q) => {
  const v = window.bimcraftRes.api.host.viewer(), ed = window.bimcraftRes.api.ed();
  const C = ed.api.GetCoordinationMatrix(ed.mid), k = 0.001;
  // the viewer's axes: y up, metres, IFC y is -z
  const p = [q[0] * k, q[2] * k, -q[1] * k];
  const w = [C[0] * p[0] + C[4] * p[1] + C[8] * p[2] + C[12], C[1] * p[0] + C[5] * p[1] + C[9] * p[2] + C[13], C[2] * p[0] + C[6] * p[1] + C[10] * p[2] + C[14]];
  return v.project(w);
}, mm);
const click3d = async (mm) => { const s = await screen3d(mm); await page.mouse.move(s.x, s.y, { steps: 3 }); await page.mouse.click(s.x, s.y); await wait(); };
const front = async () => { await page.evaluate(() => window.bimcraftRes.api.host.viewer().view('front')); await page.waitForTimeout(900); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const openFile = async (file) => { await page.reload({ waitUntil: 'load' }); await page.setInputFiles('[data-file]', file); await L.waitStatus(/^Opened /, 120000); if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]'); await page.waitForFunction(() => window.bimcraftCurtain && (window.bimcraftCurtain.api.read(), window.bimcraftCurtain.api.list().length >= 1), null, { timeout: 120000 }); await wait(); };
const planSymbols = () => page.evaluate(() => window.bimcraftPlan.view.scene?.symbols?.filter((s) => s.opening).map((s) => ({ opening: s.opening, arcs: s.arcs.length, guid: s.guid })) ?? null);

try {
  await page.waitForSelector('[data-empty] [data-new]', { timeout: 90000 });   // the plan and tool hooks appear with the first model
  await L.newBuilding({ name: 'Panes', levels: 2, height: '3000 mm' });
  await page.click('[data-model-layout="split"]'); await wait();
  await L.frame(-1500, -3000, 9500, 8000);
  await L.tool('curtain'); await wait();
  const planClick = async (x, y) => { await page.evaluate(([x, y]) => { window.bimcraftPlan.move([x, y]); window.bimcraftPlan.click([x, y]); }, [x, y]); await page.waitForTimeout(300); await L.settled(); };
  await planClick(0, 0); await planClick(6000, 0); await wait();
  await L.tool('select'); await wait();
  let s = await state();
  if (!s) { await L.shot('mw1475-0-failed'); throw new Error('no curtain system: ' + await status()); }
  ok(s && s.panes === 4 && s.plates === 4, '1: a curtain system 6000 long, 3000 high, four panes', J(s));
  const net0 = s.net;

  console.log('== 1. a door in the second pane, clicked in the 3D view');
  await front();
  await pickSystem();
  await press('[data-mp-cwindoor]');
  ok(/Click a pane/.test(await status()), 'the status says to click a pane', await status());
  await click3d([2250, 0, 1500]);
  s = await state();
  ok(s.doors === 1 && s.plates === 3 && near(door(s).w, 1450) && near(door(s).h, 2900), 'a framed door 1450 x 2900 stands in the pane, its glass gone', J(s) + ' ' + await status());
  await front(); await L.shot('mw1475-1-door-3d');
  let sym = await planSymbols();
  ok(sym === null || (sym.length === 1 && sym[0].opening === 'door' && sym[0].arcs >= 1), 'the plan shows the door with its swing', J(sym));
  await L.shot('mw1475-2-plan');
  await act('undo'); s = await state();
  ok(s.doors === 0 && s.plates === 4, 'Undo takes it away', J(s));
  await act('redo'); s = await state();
  ok(s.doors === 1 && s.plates === 3, 'Redo brings it back', J(s));
  const guid = door(s).guid;

  console.log('== 3. the grid line beside the door moves 200, then goes');
  await pickSystem();
  await typeInto(page.locator('[data-mp-cwlinesu] [data-mp-cwline]').nth(1), '3200');
  s = await state();
  ok(near(door(s).w, 1650) && door(s).guid === guid, 'the door is 200 wider, the same GlobalId', J(door(s)));
  await pickId(door(s).id);
  ok((await page.locator('[data-mp-cwinguid]').textContent()) === guid && /Curtain system 1/.test(await page.locator('[data-mp-cwin]').textContent()), 'picked, the door shows its own Properties, its system and GlobalId');
  await L.shot('mw1475-3-door-props');
  await pickSystem();
  await press('[data-mp-cwlinex="u1"]'); await wait();
  s = await state();
  ok(near(door(s).w, 2950) && door(s).guid === guid && !door(s).why, 'the line removed: the door is in the bigger pane', J(door(s)));
  await act('undo'); await act('undo');
  s = await state();
  ok(near(door(s).w, 1450), 'two Undo steps put the grid back', J(door(s)));

  console.log('== 4 and 2. a level line at 1000, then a window in the fourth pane');
  await pickSystem();
  await typeInto(page.locator('[data-mp-cwadd' + 'v]'), '1000');
  s = await state();
  await pickSystem();
  const why = await page.locator('[data-mp-cwinentry][data-why="base"]').textContent().catch(() => '');
  ok(door(s).why === 'base' && /not placed/.test(why) && /base of the system/.test(why), 'the door is listed as not placed, and the sentence says why', J(door(s)) + why);
  await L.shot('mw1475-4-not-placed');
  await front();
  await pickSystem();
  await press('[data-mp-cwinwindow]');
  await click3d([5250, 0, 2000]);
  s = await state();
  const win = () => s.placed.find((r) => r.kind === 'window');
  ok(s.windows === 1 && near(win().h, 1925) && near(win().w, 1425), 'the window fills the pane above the level line that was clicked', J(s) + ' ' + await status());
  await front(); await L.shot('mw1475-5-window-3d');
  await pickSystem();
  await press('[data-mp-cwlinex="v0"]'); await wait();
  s = await state();
  ok(s.doors === 1 && s.windows === 1 && door(s).guid === guid && near(win().h, 2900), 'the level line removed: the door is back, the window in the whole pane', J(s));

  console.log('== hinge and swing side');
  await pickId(door(s).id);
  await page.selectOption('[data-mp-cwinhand]', 'b'); await wait();
  await pickId(door(await state()).id);
  await page.selectOption('[data-mp-cwinface]', 'right'); await wait();
  s = await state();
  ok(door(s).hand === 'b' && door(s).face === 'right' && door(s).guid === guid, 'hinge side and swing side flip on the same door', J(door(s)));

  console.log('== 5. schedules');
  await page.evaluate(() => { const h = document.querySelector('[data-msched-sec] [data-af="closed"]'); if (h) h.click(); });
  const sched = async (kind) => { await page.selectOption('[data-msched-kind]', kind); await page.waitForTimeout(400); return page.evaluate(() => ({ head: [...document.querySelectorAll('[data-msched] thead th')].map((x) => x.textContent), rows: [...document.querySelectorAll('[data-msched] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)) })); };
  const D = await sched('doors');
  ok(D.rows.length === 1 && D.rows[0].some((c) => /1,?450/.test(c)) && D.rows[0].some((c) => /2,?900/.test(c)) && D.rows[0].includes('Curtain system 1'), 'Doors lists the door with width, height and the system as host', J(D));
  await L.shot('mw1475-6-doors-schedule');
  const W = await sched('windows');
  ok(W.rows.length === 1 && W.rows[0].includes('Curtain system 1'), 'Windows lists the window', J(W));
  const C = await sched('curtain');
  const col = (n) => C.rows[0][C.head.indexOf(n)];
  ok(col('Doors') === '1' && col('Windows') === '1' && col('Panes') === '2' && s.net < net0 - 2 * 1400 * 2800, 'Curtain systems: one door, one window, two glass panes, less glass', J(C) + ' ' + s.net + ' of ' + net0);
  await L.shot('mw1475-7-curtain-schedule');

  console.log('== 6. save, reload, open');
  const before = await state();
  const file = path.join(TMP, 'saved.ifc');
  fs.writeFileSync(file, Buffer.from(await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()))));
  await openFile(file);
  s = await state();
  const key = (x) => J(x.placed.map(({ id, ...r }) => r));
  ok(key(s) === key(before) && s.doors === 1 && s.windows === 1, 'reopened: the door and window are where they were, the list the same', key(s) + ' / ' + key(before));

  console.log('== 7. Delete the door');
  await pickId(door(s).id);
  await page.keyboard.press('Delete'); await wait();
  s = await state();
  ok(s.doors === 0 && s.plates === 3 && s.placed.length === 1, 'Delete: the pane glass is back', J(s));
  await act('undo'); s = await state();
  ok(s.doors === 1 && door(s).guid === guid, 'one Undo returns the door', J(s));

  console.log('== plan click');
  await L.frame(-1500, -3000, 7500, 3000);
  await pickSystem();
  await press('[data-mp-cwinwindow]');
  // the drawing tools float over the top of the plan: move the plan so the system lies clear of them before the real click
  await page.evaluate((y) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(), s = pv.toScreen([750, 0]); pv.cy += (y - (r.top + s.y)) / pv.scale; pv.userMoved = true; pv.render(); }, 900);
  const pt = await L.at(750, 0);
  ok(await page.evaluate(([x, y]) => document.elementFromPoint(x, y) === window.bimcraftPlan.view.canvas, pt), 'the pane in the plan is clear of the tools', J(pt));
  await L.mouseClick(750, 0); await wait();
  s = await state();
  ok(s.windows === 2, 'a click on the plan sets a window in that pane', J(s) + ' ' + await status());
  await L.shot('mw1475-9-plan-click');
  if (s.windows === 2) await act('undo');

  console.log('== 8. an arc system and a sloping one say why not');
  await page.evaluate(async () => {
    const CW = await import('/assets/apps/bimcraft/dev/model-curtain.js'), P = await import('/assets/apps/bimcraft/dev/workplane/plane.js');
    const api = window.bimcraftRes.api, storey = window.bimcraftPlan.state.data.levels[0].guid;
    api.commit(CW.placeCurtain({ storey, ...CW.wallCurtain({ a: [0, 4000, 0], b: [6000, 4000, 0], height: 3000, bulge: 0.2 }), source: 'line' }), { label: 'arc' });
  });
  await wait();
  await page.evaluate(async () => {
    const CW = await import('/assets/apps/bimcraft/dev/model-curtain.js'), P = await import('/assets/apps/bimcraft/dev/workplane/plane.js');
    const api = window.bimcraftRes.api, storey = window.bimcraftPlan.state.data.levels[0].guid;
    api.commit(CW.placeCurtain({ storey, frame: P.frame([0, 8000, 0], [0, -0.7071067811865476, 0.7071067811865476], [1, 0, 0]), outline: [[0, 0], [6000, 0], [6000, 3000], [0, 3000]], source: 'face' }), { label: 'slope' });
  });
  await wait();
  for (const [i, re, name] of [[1, /along an arc/, 'arc'], [2, /upright curtain system/, 'sloping']]) {
    const plates = (await state(i)).plates;
    await pickSystem(i);
    await press('[data-mp-cwindoor]');
    const msg = await status(), after = await state(i);
    ok(re.test(msg) && after.plates === plates && after.placed.length === 0, `the ${name} system says why not and nothing changes`, msg + ' ' + J(after));
  }
  await L.shot('mw1475-8-refused');
} catch (e) { ok(false, 'the run: ' + e.message.split('\n')[0] + ' | first page error: ' + (L.problems[0] || 'none') + ' | ' + (e.stack || '').split('\n').slice(1, 3).join(' ').trim()); await L.shot('mw1475-0-failed'); }
const code = L.done();
await L.close();
process.exit(code);

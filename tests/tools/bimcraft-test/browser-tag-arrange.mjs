#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1706: lining up tags and straightening leaders in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1706 --lab --timeout 600 -- tools/bimcraft-test/browser-tag-arrange.mjs [--views] */
import fs from 'node:fs';
import { start } from './mw-bim-harness.mjs';
console.log('== starting');
process.on('exit', (c) => console.log('== node exit ' + c));
process.on('uncaughtException', (e) => { console.log('uncaught: ' + (e.stack || e)); process.exit(1); });
const T = await start('mw1706a', 'mw1706a', { viewport: { width: 1920, height: 1300 } });
const { page, ok, shot } = T;
console.log('== browser up');
page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(120000);
await T.ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-workspace', 'standard'); localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
const wait = (ms) => page.waitForTimeout(ms);
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const boxes = () => page.evaluate(() => window.bimcraftTags.boxes());
const picked = () => page.evaluate(() => window.bimcraftTags.picked().map((x) => x.key));
const angles = () => page.evaluate(() => window.bimcraftTags.angles());
const mid = (it) => [0, 1].map((k) => it.plan.reduce((a, q) => a + q[k], 0) / it.plan.length);
const one = async (key) => (await boxes()).find((b) => b.key === key);
const run = (id) => page.evaluate((c) => window.ccInput.run(c), id).then(() => wait(350));
const select = () => page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click()).then(() => wait(200));
const undo = async () => { await page.keyboard.press('Control+z'); await T.settled(); await wait(400); };
const escape = async () => { await page.keyboard.press('Escape'); await wait(150); };
/** Click the first tag, Ctrl+click the others. */
async function pickTags(keys) {
  await select(); await escape();
  for (let i = 0; i < keys.length; i++) {
    const b = await one(keys[i]); const [x, y] = await T.at(...mid(b));
    if (i) await page.keyboard.down('Control');
    await page.mouse.click(x, y); await wait(120);
    if (i) await page.keyboard.up('Control');
  }
  await wait(200);
}
const panelAlign = async (side) => { await run('modify.align'); await page.selectOption('[data-mod-side]', side); await page.evaluate(() => document.querySelector('[data-mod-apply="align"]').click()); await T.settled(); await wait(500); };
const panelDistribute = async (axis, mode) => { await run('modify.distribute'); await page.selectOption('[data-mod-axis]', axis); await page.selectOption('[data-mod-mode]', mode); await page.evaluate(() => document.querySelector('[data-mod-apply="distribute"]').click()); await T.settled(); await wait(500); };
const spread = (a) => Math.max(...a) - Math.min(...a);
const places = async () => JSON.stringify((await boxes()).map((b) => [b.guid, Math.round(b.box.minX), Math.round(b.box.minY)]).sort());
const dragPlan = async (a, b, { alt = false, hold = false } = {}) => {
  const [x, y] = await T.at(...a), [tx, ty] = await T.at(...b);
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + tx) / 2, (y + ty) / 2, { steps: 4 }); await page.mouse.move(tx, ty, { steps: 4 });
  if (hold) return;
  await page.mouse.up(); if (alt) await page.keyboard.up('Alt'); await T.settled(); await wait(400);
};

if (process.argv.includes('--views')) { await views(); await T.finish(); }

async function views() {
  const vm = () => page.evaluate(() => window.bimcraftElevMarks.marks());
  const evAt = (x, y) => page.evaluate(([x, y]) => { const s = document.querySelector('[data-ev-svg]'), p = new DOMPoint(x, -y).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);
  const front = async () => { await page.evaluate(() => document.querySelector('.bc-ev-stage').scrollIntoView({ block: 'center', behavior: 'instant' })); await wait(250); };   // the page scrolls smoothly on its own
  const evClick = async (x, y, o) => { await front(); const [a, b] = await evAt(x, y); if (o?.ctrl) await page.keyboard.down('Control'); await page.mouse.click(a, b); if (o?.ctrl) await page.keyboard.up('Control'); await wait(250); await T.settled(); };
  const bc = (m) => [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2];
  const evUndo = async () => { await page.keyboard.press('Control+z'); await wait(300); await T.settled(); await wait(600); };
  const after = async () => { await wait(400); await T.settled(); await wait(600); };
  const snap = async () => JSON.stringify((await vm()).map((m) => [m.el, Math.round(m.offset[0]), Math.round(m.offset[1])]).sort());
  const pickAll = async () => { let i = 0; for (const m of await vm()) await evClick(...bc(m), { ctrl: i++ > 0 }); };
  let step = 'start';
  try {
    step = 'model';
    await T.newPlan();
    await page.click('[data-model-layout="plan"]').catch(() => {}); await wait(800);
    await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.6; pv.render(); });
    await T.tool('wall');
    for (const [x, y] of [[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]]) { await T.planClick(x, y); await T.settled(); }
    await page.keyboard.press('Escape'); await wait(150);
    await T.tool('door');
    for (const [x, y] of [[900, 4000], [2500, 4000], [4900, 4000]]) { await T.planClick(x, y); await T.settled(); }
    await page.keyboard.press('Escape'); await wait(150);
    await T.tool('window');
    for (const [x, y] of [[3800, 4000]]) { await T.planClick(x, y); await T.settled(); }
    await page.keyboard.press('Escape'); await wait(150);
    const res = await page.evaluate(() => { const all = [...document.querySelectorAll('script[src], link[href]')].map((e) => e.src || e.href).concat(performance.getEntriesByType('resource').map((e) => e.name)); return new URL('res-sheets.js', all.find((n) => /\/assets\/apps\/bimcraft\/[^/]+\/[^/]+\.js/.test(n))).href; });
    await page.evaluate(async (u) => { const RS = await import(u), S = window.bimcraftPlan.state, lv = S.data.levels.find((l) => l.id === S.level); window.bimcraftRes.api.commit(RS.placeSectionLine({ level: lv.guid, a: [-1000, 2000], b: [7000, 2000] }), { label: 'Section A', verb: 'Placed' }); }, res);
    await T.settled();
    await page.waitForSelector('[data-pb-section]', { state: 'attached' });
    const sec = await page.evaluate(() => 'section:' + document.querySelector('[data-pb-section]').dataset.pbSection);
    step = 'marks';
    await page.evaluate((k) => window.bimcraftElevEdit.open(k), sec);
    await page.waitForSelector('[data-ev-tool="vmark"]'); await wait(1500);
    const seen = await page.evaluate(() => window.bimcraftElevMarks.seen());
    await page.click('[data-ev-tool="vmark"]'); await wait(400);
    for (const e of seen.filter((x) => x.of === 'door' || x.of === 'window').sort((a, b) => a.x - b.x)) await evClick(e.x, e.y);
    await page.click('[data-ev-tool="select"]'); await wait(400);
    let M = await vm();
    ok(M.length === 4, '(j) four marks in the section', M.length);
    await shot('v1-marks');
    step = 'ragged';
    let i = 0;
    for (const m of [...M].sort((a, b) => a.x - b.x)) {
      const [x, y] = bc((await vm()).find((q) => q.id === m.id));
      await front();
      const [fx, fy] = await evAt(x, y), [tx, ty] = await evAt(x + 130 * i, y + 1500 + 350 * i);
      await page.keyboard.down('Alt'); await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(tx, ty, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Alt'); await after(); i++;
    }
    const ragged = await snap();
    step = 'pick';
    await pickAll();
    ok(await page.evaluate(() => document.querySelectorAll('.bc-ev-stage [data-ev-vmark][aria-selected="true"]').length) === 4, '(9) Ctrl+click picks the four marks', await page.evaluate(() => [...document.querySelectorAll('.bc-ev-stage [data-ev-vmark]')].map((e) => e.getAttribute('aria-selected'))));
    await shot('v2-picked');
    step = 'align';
    await page.selectOption('[data-evm-align-side]', 'right');
    await page.click('[data-evm-align]'); await after();
    M = await vm();
    const rights = M.map((m) => m.box[2]);
    ok(spread(rights) <= 10, '(j) Align right in the section', rights.map(Math.round));
    await shot('v3-right');
    await evUndo();
    ok((await snap()) === ragged, '(j) one Undo takes the alignment back');
    step = 'straighten';
    await pickAll();
    await page.click('[data-evm-straighten]'); await after();
    const said = await page.evaluate(() => document.querySelector('[data-ev-hint]')?.textContent + ' | ' + document.querySelector('[data-status]')?.textContent);
    ok(/straightened/.test(said) && (await snap()) !== ragged, '(j) Straighten leaders moves the marks and says how many', said);
    await shot('v4-straight');
    await evUndo();
    ok((await snap()) === ragged, '(j) one Undo takes the straightening back');
    step = 'nudge';
    await pickAll();
    await front();
    const n0 = await vm();
    await page.keyboard.press('ArrowRight'); await after();
    const n1 = await vm();
    const dx = n1.map((m) => m.offset[0] - n0.find((q) => q.id === m.id).offset[0]);
    ok(spread(dx) < 1 && dx[0] > 1, '(j) an arrow nudges every picked mark', dx);
    await evUndo();
    ok((await snap()) === ragged, '(j) one Undo takes the nudge back');
    step = 'group drag';
    await pickAll();
    {
      const [x, y] = bc((await vm())[0]); await front();
      const [fx, fy] = await evAt(x, y), [tx, ty] = await evAt(x + 300, y + 500);
      const g0 = await vm();
      await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(tx, ty, { steps: 6 }); await page.mouse.up(); await after();
      const g1 = await vm();
      const d = g1.map((m) => { const q = g0.find((w) => w.id === m.id); return [m.offset[0] - q.offset[0], m.offset[1] - q.offset[1]]; });
      ok(spread(d.map((q) => q[0])) < 15 && spread(d.map((q) => q[1])) < 15 && d[0][1] > 200, '(j) picked marks drag together', d.map((q) => q.map(Math.round)));
    }
    step = 'menu';
    {
      await pickAll();
      const [x, y] = bc((await vm())[0]); await front();
      const [fx, fy] = await evAt(x, y);
      await page.mouse.click(fx, fy, { button: 'right' }); await wait(500);
      const L = await page.evaluate(() => [...document.querySelectorAll('ul.shell-panel-menu[data-bc-rclick] li, ul.shell-panel-menu[data-bc-rclick] button')].map((e) => (e.textContent || '').trim()).filter(Boolean));
      ok(L.some((s) => /Straighten leaders/.test(s)) && L.some((s) => /^Align/.test(s)), '(g) right-click on view marks', L.slice(0, 10));
      await shot('v5-menu');
    }
  } catch (e) { ok(false, 'script error at ' + step + ': ' + (e.stack || e).toString().slice(0, 500)); await shot('v-error').catch(() => {}); }
}

let step = 'start';
page.on('pageerror', (e) => console.log('    pageerror at ' + step + ': ' + String(e.stack || e).slice(0, 700)));
try {
  await T.newPlan();
  await page.click('[data-model-layout="plan"]').catch(() => {}); await wait(800);
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.render(); pv.scale *= 0.45; const c = pv.canvas.getBoundingClientRect(); void c; pv.render(); });
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; const r = pv.canvas.getBoundingClientRect(); const p = pv.fromCanvas(r.width / 2, r.height / 2); pv.cx += 8500 - p[0]; pv.cy += 1000 - p[1]; pv.render(); });
  step = 'model';
  const chain = async (pts) => { await T.tool('wall'); for (const [x, y] of pts) { await T.planClick(x, y); await T.settled(); } await escape(); };
  await chain([[0, 0], [15000, 0], [15000, 8000], [0, 8000], [0, 0]]);
  for (const x of [3000, 6000, 9000, 12000]) await chain([[x, 0], [x, 8000]]);
  await chain([[0, -4000], [4000, -4000]]);
  await chain([[6000, -6000], [9464, -4000]]);
  await chain([[12000, -6000], [12000, -2000]]);
  await T.tool('door');
  for (const [x, y] of [[2000, -4000], [7732, -5000], [12000, -4000]]) { await T.planClick(x, y); await T.settled(); }
  await escape();
  await T.tool('window');
  for (const x of [1400, 3900, 7900, 13600]) { await T.planClick(x, 8000); await T.settled(); }
  await escape();
  step = 'tags';
  await T.tool('tagroom');
  for (const [x, y] of [[1100, 6500], [4600, 3000], [7300, 5200], [10800, 2000], [13500, 4300]]) { await T.planClick(x, y); await T.settled(); }
  await T.tool('tagMark');
  for (const [x, y] of [[2000, -4000], [7732, -5000], [12000, -4000], [1400, 8000], [3900, 8000], [7900, 8000], [13600, 8000]]) { await T.planClick(x, y); await T.settled(); }
  await T.tool('noteText');
  await T.planClick(17000, 5000); await page.waitForSelector('[data-anno-text]'); await page.fill('[data-anno-text]', 'NOTEONE'); await page.click('[data-anno-text-ok]'); await T.settled();
  await select(); await escape(); await wait(600);
  let G = await boxes();
  const rooms = G.filter((b) => b.kind === 'room').sort((a, b) => a.box.minX - b.box.minX);
  const marks = await page.evaluate(() => window.bimcraftAnnos.marks().map((m) => ({ guid: m.guid, of: m.of, text: m.text })));
  const ofMark = (of) => G.filter((b) => marks.some((m) => m.guid === b.guid && m.of === of)).sort((a, b) => a.box.minX - b.box.minX);
  const doors = ofMark('door'), wins = ofMark('window');
  const note = G.find((b) => !marks.some((m) => m.guid === b.guid) && b.kind !== 'room');
  ok(rooms.length === 5 && doors.length === 3 && wins.length === 4 && !!note, 'five room tags, three door marks, four window marks and a note drawn', [rooms.length, doors.length, wins.length, G.map((g) => g.kind)]);
  await shot('01-ragged');

  step = 'a: pick';
  await pickTags(rooms.map((r) => r.key));
  let P = await picked();
  ok(P.length === 5, '(1) Ctrl+click picks five room tags', P.length);
  await shot('02-picked');
  step = 'a: align left';
  const start0 = await places();
  await panelAlign('left');
  G = await boxes();
  const lefts = rooms.map((r) => G.find((b) => b.key === r.key).box.minX);
  const paper = await page.evaluate(() => window.bimcraftTags.ratio());
  ok(spread(lefts) <= 0.1 * paper, '(a) Align left: the five drawn boxes have the same left edge (scale ' + paper + ')', lefts.map(Math.round));
  ok((await picked()).length === 5, 'the tags stay picked after the step', await picked());
  await shot('03-align-left');
  await undo();
  ok((await places()) === start0, '(a) one Undo restores all five');
  step = 'a: align middle doors';
  await pickTags(doors.map((r) => r.key));
  ok((await picked()).length === 3, 'three door marks picked (walls at 0, 30, 90 degrees)', await picked());
  await panelAlign('middle');
  G = await boxes();
  const mids = doors.map((r) => { const b = G.find((x) => x.key === r.key).box; return (b.minY + b.maxY) / 2; });
  ok(spread(mids) <= 0.1 * paper, '(a) Align middle: three door mark middles on one screen line', mids.map(Math.round));
  await shot('04-align-middle');
  await undo();

  step = 'b: distribute';
  await pickTags(wins.map((r) => r.key));
  ok((await picked()).length === 4, 'four window marks picked', await picked());
  await panelDistribute('h', 'gaps');
  G = await boxes();
  const wb = wins.map((r) => G.find((x) => x.key === r.key).box).sort((a, b) => a.minX - b.minX);
  const gaps = wb.slice(1).map((b, i) => b.minX - wb[i].maxX);
  ok(spread(gaps) <= 0.1 * paper, '(b) Distribute: equal gaps between four window marks', gaps.map(Math.round));
  await shot('05-distribute');
  await undo();

  step = 'c: mixed';
  const five = [rooms[0].key, rooms[2].key, doors[0].key, doors[2].key, note.key];
  const before = await places();
  await pickTags(five);
  ok((await picked()).length === 5, '(c) two room tags, two door marks and a text note picked', await picked());
  await panelAlign('top');
  G = await boxes();
  const tops = five.map((k) => G.find((x) => x.key === k).box.maxY);
  ok(spread(tops) <= 0.1 * paper, '(c) Align top lines up all five', tops.map(Math.round));
  await shot('06-mixed-top');
  await undo();
  ok((await places()) === before, '(c) ONE Undo restores all five');

  step = 'window pick';
  await select(); await escape();
  {
    const [ax, ay] = await T.at(-800, 8900), [bx, by] = await T.at(14900, 7300);
    await page.keyboard.down('Shift'); await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Shift'); await wait(400);
    const got = await picked();
    console.log('   Shift+drag over the window marks picked ' + got.length + ' tags, status: ' + (await status()));
    await escape();
  }

  step = 'f: nudge';
  await pickTags([rooms[1].key]);
  let b0 = (await one(rooms[1].key)).box;
  await page.keyboard.press('ArrowRight'); await T.settled(); await wait(500);
  let b1 = (await one(rooms[1].key)).box;
  ok(Math.abs(b1.minX - b0.minX - paper) < 2 && Math.abs(b1.minY - b0.minY) < 2, '(f) an arrow moves the picked tag one paper millimeter', [b1.minX - b0.minX, b1.minY - b0.minY]);
  await wait(1200);
  await page.keyboard.press('Shift+ArrowUp'); await T.settled(); await wait(500);
  let b2 = (await one(rooms[1].key)).box;
  ok(Math.abs(b2.minY - b1.minY - 10 * paper) < 3, '(f) Shift+arrow: ten', b2.minY - b1.minY);
  await wait(1200);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await T.settled(); await wait(1500);
  let b3 = (await one(rooms[1].key)).box;
  ok(Math.abs(b3.minX - b2.minX + 4 * paper) < 3, 'four quick presses move four', b3.minX - b2.minX);
  await undo();
  let b4 = (await one(rooms[1].key)).box;
  ok(Math.abs(b4.minX - b2.minX) < 2 && Math.abs(b4.minY - b2.minY) < 2, '(f) one Undo takes back the run', [b4.minX - b2.minX, b4.minY - b2.minY]);
  await undo(); await undo();

  step = 'd: straighten';
  const lead = async (key) => {   // turn a door mark's leader on in its properties
    await pickTags([key]);
    if (!(await page.evaluate(() => !!document.querySelector('[data-pa-mleader]')))) return false;
    const has = (await angles())[0]?.deg;
    if (has === null) { await page.evaluate(() => document.querySelector('[data-pa-mleader]').click()); await T.settled(); await wait(400); }
    return true;
  };
  /** Drag the tag (Alt: no catch) so that its leader leaves at `deg` on screen. */
  const setAngle = async (key, deg, R = 1500) => {
    for (let i = 0; i < 2; i++) {
      await pickTags([key]);
      const a = (await angles())[0], r = deg * Math.PI / 180;
      const want = [a.tip[0] - R * Math.cos(r), a.tip[1] - R * Math.sin(r)];
      const c = mid(await one(key)), to = [c[0] + want[0] - a.from[0], c[1] + want[1] - a.from[1]];
      if (Math.hypot(to[0] - c[0], to[1] - c[1]) < 5) break;
      await dragPlan(c, to, { alt: true });
    }
    await pickTags([key]);
    return (await angles())[0]?.deg;
  };
  ok(await lead(doors[0].key), 'the door mark properties offer a leader');
  ok(await lead(doors[1].key), 'a second door mark gets a leader');
  const d38 = await setAngle(doors[0].key, 38);
  const d8 = await setAngle(doors[1].key, 8);
  ok(Math.abs(d38 - 38) < 2 && Math.abs(d8 - 8) < 2, '(e) Alt-drag puts leaders at 38 and 8 degrees', [d38, d8]);
  const at38 = (await one(doors[0].key)).box, at8 = (await one(doors[1].key)).box;
  await pickTags([doors[0].key, doors[1].key, rooms[3].key, rooms[4].key]);
  await run('annot.leader.straighten'); await T.settled(); await wait(500);
  const said = await status();
  console.log('    status: ' + said);
  ok(/2 leaders straightened/.test(said) && /2 tags have no leader/.test(said), '(d) the status line counts', said);
  await pickTags([doors[0].key]); const a1 = (await angles())[0].deg;
  await pickTags([doors[1].key]); const a2 = (await angles())[0].deg;
  ok(Math.abs(a1 - 45) < 0.5 && Math.abs(a2) < 0.5, '(d) 38 degrees becomes 45, 8 becomes level', [a1, a2]);
  const m38 = (await one(doors[0].key)).box, m8 = (await one(doors[1].key)).box;
  ok(Math.hypot(m38.minX - at38.minX, m38.minY - at38.minY) < 400 && Math.hypot(m8.minX - at8.minX, m8.minY - at8.minY) < 400, '(d) by the shorter way', [m38.minX - at38.minX, m38.minY - at38.minY, m8.minX - at8.minX, m8.minY - at8.minY]);
  await shot('07-straightened');
  await undo();
  await pickTags([doors[0].key]);
  ok(Math.abs((await angles())[0].deg - d38) < 0.5, '(d) one Undo takes the straightening back');

  step = 'e: catch';
  {
    await setAngle(doors[1].key, 8);
    const a = (await angles())[0], c = mid(await one(doors[1].key)), pxmm = await page.evaluate(() => window.bimcraftPlan.view.pxToMm(3));
    const level = a.tip[1] + pxmm;   // 3 px off level
    const to = [c[0], c[1] + level - a.from[1]];
    await dragPlan(c, to, { hold: true });
    await shot('08-guide');
    await page.mouse.up(); await T.settled(); await wait(400);
    await pickTags([doors[1].key]);
    const got = (await angles())[0].deg;
    ok(Math.abs(got) < 0.3, '(e) a drag within a few px of level catches level', got);
    await undo();
    await pickTags([doors[1].key]);
    await dragPlan(c, to, { alt: true });
    await pickTags([doors[1].key]);
    const free = (await angles())[0].deg;
    ok(Math.abs(free) > 0.3, '(e) with Alt it goes where the pointer puts it', free);
    await undo();
  }

  step = 'group drag';
  await pickTags([rooms[0].key, rooms[1].key, note.key]);
  {
    const G0 = await boxes(), c = mid(G0.find((x) => x.key === rooms[0].key));
    await dragPlan(c, [c[0] + 500, c[1] - 700]);
    const G1 = await boxes();
    const d = [rooms[0].key, rooms[1].key, note.key].map((k) => { const a = G0.find((x) => x.key === k).box, b = G1.find((x) => x.key === k).box; return [Math.round(b.minX - a.minX), Math.round(b.minY - a.minY)]; });
    ok(d.every((q) => Math.abs(q[0] - d[0][0]) < 3 && Math.abs(q[1] - d[0][1]) < 3 && Math.abs(q[0]) > 200), '(6) several picked tags dragged together keep their spacing', d);
    await undo();
  }

  step = 'g: menu';
  const MENU = 'ul.shell-panel-menu[data-bc-rclick]';
  const rows = () => page.evaluate((m) => [...document.querySelectorAll(m + ' [data-cmd], ' + m + ' button, ' + m + ' li')].map((e) => (e.textContent || '').trim()).filter(Boolean), MENU);
  await pickTags([rooms[0].key, rooms[1].key]);
  {
    const [x, y] = await T.at(...mid(await one(rooms[0].key)));
    await page.mouse.click(x, y, { button: 'right' }); await wait(500);
    const L = await rows();
    ok(L.some((s) => /^Align/.test(s)) && L.some((s) => /^Distribute/.test(s)) && L.some((s) => /Straighten leaders/.test(s)), '(g) right-click on tags: Align, Distribute, Straighten leaders', L.slice(0, 14));
    await shot('09-menu');
    await escape(); await escape();
    const [wx, wy] = await T.at(2000, 0);
    await page.mouse.click(wx, wy); await wait(200); await page.mouse.click(wx, wy, { button: 'right' }); await wait(500);
    const L2 = await rows();
    ok(L2.length > 0 && !L2.some((s) => /Straighten leaders/.test(s)), '(g) not for a wall alone', L2.slice(0, 10));
    await escape(); await escape();
  }
  step = 'g: keys';
  await page.evaluate(() => window.ccInput.setStyle('bldgkeys')); await wait(400);
  await pickTags([rooms[0].key, rooms[3].key]);
  await page.keyboard.press('a'); await page.keyboard.press('l'); await wait(600);
  ok(await page.evaluate(() => !!document.querySelector('[data-mod-side]')?.offsetParent) && (await picked()).length === 2, '(g) the keys A L open Align with the tags still picked', await picked());
  await page.selectOption('[data-mod-side]', 'left'); await page.evaluate(() => document.querySelector('[data-mod-apply="align"]').click()); await T.settled(); await wait(500);
  { const G1 = await boxes(); ok(Math.abs(G1.find((x) => x.key === rooms[0].key).box.minX - G1.find((x) => x.key === rooms[3].key).box.minX) < 0.1 * paper, '(g) and it lines them up'); }
  await undo();
  await pickTags([doors[0].key]);
  await page.keyboard.press('l'); await page.keyboard.press('s'); await T.settled(); await wait(600);
  ok(/straightened/.test(await status()), '(g) the keys L S straighten', await status());
  await undo();
  await page.evaluate(() => window.ccInput.setStyle('cadcraft')); await wait(300);

  step = 'h: turned';
  await page.evaluate(() => { const pv = window.bimcraftPlan.view, o = pv.setScene.bind(pv); pv.setScene = (s) => o({ ...s, turn: 30 }); pv.setTurn(30); pv.scale *= 0.85; pv.render(); });
  await pickTags([rooms[0].key, rooms[2].key, rooms[4].key]);
  ok((await picked()).length === 3, 'turned plan: three tags picked', await picked());
  await panelAlign('left');
  {
    const G1 = await boxes();   // page axes of the turned screen
    const xs = [rooms[0], rooms[2], rooms[4]].map((r) => G1.find((x) => x.key === r.key).box.minX);
    ok(spread(xs) <= 0.1 * paper, '(h) on a turned plan Align left is the screen\'s left', xs.map(Math.round));
  }
  await shot('10-turned');
  await undo();
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; delete pv.setScene; pv.setTurn(0); pv.scale /= 0.85; pv.render(); });

  step = 'i: arrange keeps';
  await pickTags([rooms[0].key, rooms[1].key, rooms[2].key]);
  await panelAlign('bottom');
  const kept = [rooms[0], rooms[1], rooms[2]];
  const k0 = (await boxes()).filter((b) => kept.some((r) => r.key === b.key)).map((b) => [b.key, Math.round(b.box.minX), Math.round(b.box.minY)]);
  const moved = await page.evaluate(() => window.bimcraftSpaces.read().tags.filter((t) => t.kind === 'room').map((t) => ({ auto: t.auto, offset: t.offset })));
  await T.tool('tagroom');
  const keepBox = await page.evaluate(() => { const c = document.querySelector('[data-sp-keep]'); if (c && !c.checked) c.click(); return !!c && c.checked; });
  await page.evaluate(() => document.querySelector('[data-sp-arrange]').click()); await T.settled(); await wait(500);
  await select(); await escape();
  const k1 = (await boxes()).filter((b) => kept.some((r) => r.key === b.key)).map((b) => [b.key, Math.round(b.box.minX), Math.round(b.box.minY)]);
  console.log('    status: ' + (await status()) + '; keep ticked: ' + keepBox + '; tags: ' + JSON.stringify(moved));
  ok(keepBox && JSON.stringify(k0.sort()) === JSON.stringify(k1.sort()), '(i) Arrange room tags with "Keep tags I moved" leaves the aligned tags', [k0, k1]);

  step = 'k: print and reload';
  ok((await boxes()).length === 13 && (await boxes()).some((b) => b.guid === note.guid), 'all thirteen tags, the note too, are still there before the print', (await boxes()).length);
  const guids = [doors[0].guid, doors[1].guid, doors[2].guid, note.guid];
  await pickTags((await boxes()).filter((b) => guids.includes(b.guid)).map((b) => b.key));
  await panelAlign('top');
  await select(); await escape();
  const wanted = await places();
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-save]').click());
  const saved = await dl, ifc = '/tmp/mw1706-saved.ifc'; await saved.saveAs(ifc);
  await page.goto('https://getcadcraft.com/lab/bimcraft', { waitUntil: 'load' });
  await page.waitForSelector('[data-file]', { state: 'attached', timeout: 60000 });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => !!window.bimcraftLive?.editor, null, { timeout: 90000 });
  await wait(1500);
  await page.evaluate(() => document.querySelector('[data-rcpt-close]')?.click());
  if (!(await page.evaluate(() => !!window.bimcraftPlan?.state?.on))) await page.click('[data-model-toggle]');
  await page.waitForFunction(() => window.bimcraftPlan?.state?.on && window.bimcraftPlan.state.data?.walls?.length >= 8, null, { timeout: 120000 });
  await T.settled();
  await page.click('[data-model-layout="plan"]').catch(() => {}); await wait(800);
  await page.waitForFunction(() => window.bimcraftTags && window.bimcraftTags.boxes().length >= 13, null, { timeout: 30000 }).catch(() => {});
  ok((await places()) === wanted, '(k) after save and reload every tag is where it was put');
  console.log('    sheet source: ' + await page.evaluate(() => { const A = window.bimcraftRes.api, lv = A.S.data.levels[0]; const sc = A.sceneFor(lv.id); return JSON.stringify({ shown: A.S.level, first: lv.id, key: window.bimcraftViews?.api?.viewKey?.(), views: [...new Set(window.bimcraftAnnos.marks().map((m) => m.guid))].length, annos: (sc.annos || []).length, texts: (sc.annos || []).flatMap((a) => (a.prims || []).filter((p) => p.text || p.s).map((p) => p.text || p.s)).slice(0, 20), prim: (sc.annos || [])[0]?.prims?.[0] }); }));
  await page.click('[data-pb-newsheet]'); await page.waitForSelector('[data-sh-dialog]');
  const planKey = await page.evaluate(() => 'plan:' + window.bimcraftRes.api.S.data.levels[0].guid);
  await page.click(`[data-sh-add="${planKey}"]`); await wait(2000);
  await page.selectOption('[data-sh-scale]', '200').catch(() => {}); await wait(2500);
  const texts = await page.evaluate(() => [...document.querySelectorAll('[data-sh-dialog] svg text')].map((t) => { const r = t.getBoundingClientRect(); return { s: t.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  await shot('11-sheet');
  {
    const B = await boxes(), list = await page.evaluate(() => window.bimcraftAnnos.marks().map((m) => ({ guid: m.guid, text: m.text, of: m.of })));
    const pairs = list.filter((m) => m.of === 'door').map((m) => ({ s: m.text, b: B.find((x) => x.guid === m.guid) })).concat([{ s: 'NOTEONE', b: B.find((x) => x.guid === note.guid) }]);
    const S = pairs.map((p) => ({ ...p, t: texts.find((t) => t.s === p.s) })).filter((p) => p.t);
    ok(S.length === 4, '(10) the sheet carries the three door marks and the note', texts.map((t) => t.s).filter((q) => /^([DW]\d|NOTE)/.test(q)));
    if (S.length === 4) {
      const ys = S.map((p) => p.t.y), k = (S[2].t.x - S[0].t.x) / (mid(S[2].b)[0] - mid(S[0].b)[0]);
      const tops = S.map((p) => p.t.y + k * (p.b.box.maxY - p.b.box.minY) / -2);   // the text's middle back to the box's top
      const marksY = ys.slice(0, 3);
      ok(spread(marksY) < 1.5, '(10) on the sheet the three aligned door marks are on one line', marksY);
      const err = S.map((p) => Math.abs((p.t.x - S[0].t.x) - k * (mid(p.b)[0] - mid(S[0].b)[0])));
      ok(Math.max(...err.slice(0, 3)) < 3, '(10) and they stand on the sheet where the plan has them', [err, tops.map(Math.round)]);
    }
    const pdfP = page.waitForEvent('download', { timeout: 60000 });
    await page.click('[data-sh-pdf]');
    const pdf = await pdfP; await pdf.saveAs('/tmp/mw1706-sheet.pdf');
    ok(fs.readFileSync('/tmp/mw1706-sheet.pdf', 'latin1').startsWith('%PDF'), 'the sheet PDF downloads');
  }
} catch (e) { ok(false, 'script error at ' + step + ': ' + (e.stack || e).toString().slice(0, 500)); await shot('error').catch(() => {}); }
await T.finish();

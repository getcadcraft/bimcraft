#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1811.mjs — MW.1811: ceilings, curtain walls, ramps and footings picked, dragged, typed and deleted in a section and an elevation, in the
 * real page (/lab/bimcraft).
 *   tools/gpu-remote/run.sh --session mw1811 --lab -- tools/bimcraft-test/browser-MW.1811.mjs
 */
import { openLab } from './bk-page.mjs';

const L = await openLab({ tag: 'mw1811', units: 'mm', viewport: { width: 1800, height: 1500 } });
const { page, ok, inPage } = L;
let code = 1;
page.on('pageerror', (e) => console.log('  note pageerror stack', String(e.stack).split('\n').slice(0, 6).join(' | ')));
const run = (fn, arg) => page.evaluate(async ([src, a]) => {
  const D = '/assets/apps/bimcraft/dev/';
  const M = {};
  for (const [k, f] of Object.entries({ OPS: 'model-ops.js', SH: 'res-sheets.js', CW: 'model-curtain.js', RM: 'model-ramps.js', FT: 'model-footings.js', PIN: 'pin.js', MW: 'model-write.js' })) M[k] = await import(D + f);
  M.A = window.bimcraftRes.api;
  M.W = () => { const ed = M.A.ed(); return new M.MW.ModelWriter(ed.W, ed.api, ed.mid); };
  // eslint-disable-next-line no-new-func
  return await (new Function('M', 'a', 'return (' + src + ')(M, a);'))(M, a);
}, [fn.toString(), arg]);
const settle = async () => { await page.waitForTimeout(1200); await L.settled(); };
const hint = () => inPage(() => document.querySelector('[data-ev-hint]')?.textContent || '');
const scr = (x, y) => inPage(([x, y]) => { const p = new DOMPoint(x, -y).matrixTransform(document.querySelector('[data-ev-svg]').getScreenCTM()); return [p.x, p.y]; }, [x, y]);
const items = () => inPage(() => window.bimcraftElevKinds.items());
const grips = () => inPage(() => window.bimcraftElevKinds.grips());
const clear = async () => { await inPage(() => { window.bimcraftElevEdit.state.sel = null; window.bimcraftElevEdit.draw(); }); await page.waitForTimeout(400); };
const ksel = () => inPage(() => document.querySelector('[data-ev-ksel]')?.getAttribute('data-ev-ksel') || '');
/** Click at a view point until the wanted kind is picked (a second click on a spot takes the next larger thing). */
const pick = async (kind, x, y) => {
  await L.settled();
  await page.waitForSelector('[data-ev-svg] [data-ev-level]', { state: 'attached' });
  await clear();
  for (let i = 0; i < 6; i++) { const [px, py] = await scr(x, y); await page.mouse.move(px, py, { steps: 2 }); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); if (await ksel() === kind) return true; }
  console.log('  note no ' + kind + ' at', Math.round(x), Math.round(y), await ksel(), await hint(), JSON.stringify(await inPage(() => [window.bimcraftElevEdit.state.key, window.bimcraftElevEdit.state.sel, window.bimcraftElevEdit.state.tool])), JSON.stringify((await items())?.[kind + 's']?.map((e) => [e.x0, e.x1, e.y0, e.y1])));
  await L.shot('x-nopick-' + kind + '-' + Math.round(x));
  return false;
};
/** Drag a grip by (dx, dy) view mm; → the status line while held. */
const drag = async (name, dx, dy) => {
  const g = (await grips()).find((q) => q.name === name);
  if (!g) throw new Error('no grip ' + name + ' ' + JSON.stringify(await grips()));
  const s = await inPage(() => document.querySelector('[data-ev-svg]').getScreenCTM().a);
  await page.mouse.move(g.x, g.y, { steps: 2 });
  await page.mouse.down();
  await page.mouse.move(g.x + dx * s, g.y - dy * s, { steps: 8 });
  const during = await hint();
  await page.mouse.up();
  await settle();
  return during;
};
let base = 0;   // the changes that made the building: Undo never goes below them
const undo = async () => { if (await nChanges() <= base) { console.log('  note nothing to undo'); return; } await inPage(() => document.querySelector('[data-undo]').click()); await settle(); };
const nChanges = async () => (await L.changes()).length;
try {
  await L.newBuilding({ name: 'ElevBuild', levels: 2, height: '3000 mm' });
  const made = await run(async ({ OPS, SH, CW, RM, FT, A, W }) => {
    const wait = () => new Promise((r) => setTimeout(r, 700));
    const go = async (op) => { A.commit(op, { label: 'x' }); await wait(); };
    const snap = () => OPS.snapshotModel(A.ed());
    const [L1] = snap().levels;
    const ring = [[0, 0], [8000, 0], [8000, 5000], [0, 5000], [0, 0]];
    await go(OPS.drawWalls({ storey: L1.guid, segs: ring.slice(1).map((p, i) => ({ a: ring[i], b: p })), height: 3000 }));
    await go(OPS.placeCeiling({ storey: L1.guid, seed: [4000, 2500], mode: 'room', height: 2400 }));
    await go(CW.placeCurtain({ storey: L1.guid, ...CW.wallCurtain({ a: [9500, 1000, 0], b: [12500, 1000, 0], height: 2500 }), source: 'line', spacingU: 1000, spacingV: 1200 }));
    await go(RM.placeRamp({ storey: L1.guid, start: [-6300, 1000], angle: 0, rise: 300, width: 1200, mode: 'length', length: 5000 }));
    await go(FT.placeStrips({ storey: L1.guid, segs: ring.slice(1).map((p, i) => ({ a: ring[i], b: p })), width: 600, thickness: 300, top: -300 }));
    await go(SH.placeSectionLine({ level: L1.guid, a: [-7500, 200], b: [13500, 200], look: 'left' }));
    return { section: SH.readSectionLines(W())[0].guid };
  });
  base = await nChanges();
  await inPage(() => { document.querySelector('[data-model-layout="plan"]')?.click(); });
  const openView = async (key) => {
    await inPage((k) => window.bimcraftElevEdit.open(k), key);
    await page.waitForSelector('[data-ev-svg] [data-ev-level]', { state: 'attached' });
    await page.addStyleTag({ content: '.bc-ev-stage { min-height: 760px !important; }' });
    await page.locator('[data-ev-svg]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
  };
  await openView('section:' + made.section);
  await L.shot('1-section');
  const model = () => run(({ OPS, CW, RM, FT, W, A }) => {
    const s = OPS.snapshotModel(A.ed()), c = CW.readCurtains(W())[0], r = RM.readRamps(W())[0];
    const us = c.outline.map((p) => p[0]), vs = c.outline.map((p) => p[1]);
    return { ceiling: s.derived.ceilings[0]?.height, cwH: Math.max(...vs) - Math.min(...vs), cwL: Math.max(...us) - Math.min(...us), panes: c.totals.panels,
      rise: r.rise, run: r.runUsed, footings: FT.readFootings(W()).map((f) => ({ guid: f.guid, top: f.top, t: f.thickness })) };
  });
  let it = await items();
  ok(it.ceilings.length === 1 && it.curtains.length === 1 && it.ramps.length === 1 && it.footings.length >= 3, 'the section offers the ceiling, curtain wall, ramp and footings', JSON.stringify([it.ceilings.length, it.curtains.length, it.ramps.length, it.footings.length]));
  const cx = (o) => (o.x0 + o.x1) / 2, cy = (o) => (o.y0 + o.y1) / 2;

  console.log('== the ceiling');
  let ce = it.ceilings[0];
  ok(await pick('ceiling', 6200, ce.y0 + 5), 'click the ceiling line: the ceiling is picked, not the wall behind it');
  ok(/Ceiling 2,?400/.test(await hint()), 'the status line says its height', await hint());
  await L.shot('2-ceiling');
  let n0 = await nChanges();
  let during = await drag('mid', 0, 3000 - ce.y0 - 20);
  let m = await model();
  ok(Math.abs(m.ceiling - 3000) < 2 && /Level 2/.test(during), 'dragged to the level line above: it catches, the hint names the level', JSON.stringify([m.ceiling, during]));
  ok(await nChanges() === n0 + 1, 'one change');
  await inPage(() => window.bimcraftElevEdit.close()); await settle();
  const view = async (layout, kind) => { await inPage(([l, k]) => { const s = document.querySelector('[data-model-viewkind]'); if (s && s.value !== k) { s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); } document.querySelector('[data-model-layout="' + l + '"]')?.click(); }, [layout, kind]); await page.waitForTimeout(2500); await settle(); };
  await view('plan', 'rcp'); await L.shot('3-rcp-after-ceiling');
  await view('3d', 'plan'); await L.shot('3b-3d-after-ceiling');
  await view('plan', 'plan');
  await openView('section:' + made.section);
  await undo();
  ok(Math.abs((await model()).ceiling - 2400) < 2, 'Undo once restores it');

  console.log('== the curtain wall');
  let cw = (await items()).curtains[0];
  ok(await pick('curtain', cw.x0 + 700, 900), 'click the curtain wall: picked');
  const gn = (await grips()).map((g) => g.name).sort().join();
  ok(gn === 'a,b,base,mid,top', 'its grips: both ends, top, base, middle', gn);
  const p0 = (await model()).panes;
  during = await drag('top', 0, 500);
  m = await model();
  ok(Math.abs(m.cwH - 3000) <= 15, 'the top grip dragged 500 up: it is 3000 high', JSON.stringify([m.cwH, p0, m.panes, during]));
  await L.shot('4-curtain-top');
  await undo();

  console.log('== the ramp');
  let rp = (await items()).ramps[0];
  const onRamp = () => [rp.foot[0] + (rp.head[0] - rp.foot[0]) * 0.6, rp.foot[1] + (rp.head[1] - rp.foot[1]) * 0.6 - 60];
  ok(await pick('ramp', ...onRamp()), 'click the slope of the ramp: picked');
  n0 = await nChanges();
  await drag('top', 0, 300);
  const why = await hint();
  ok(/1:8/.test(why) && /allowed 1:12/.test(why) && await nChanges() === n0, 'its top to 600 is refused with the rule, nothing changes', why);
  await L.shot('5-ramp-refused');
  await drag('top', 0, 100);
  m = await model();
  ok(Math.abs(m.rise - 400) <= 15 && Math.abs(m.run - 5000) < 2, 'to an allowed height it changes, and keeps its length in the plan', JSON.stringify([m.rise, m.run, await hint()]));
  await undo();

  console.log('== the footing');
  it = await items();
  let ft = it.footings.find((f) => f.x0 < 0 && f.x1 < 1000);
  ok(await pick('footing', cx(ft), cy(ft)), 'click a strip footing: picked');
  const gid = await inPage(() => window.bimcraftElevEdit.state.sel.footing);
  const one = async () => (await model()).footings.find((f) => f.guid === gid);
  await drag('depth', 0, -300);
  let f = await one();
  ok(Math.abs(f.t - 600) <= 15 && Math.abs(f.top + 300) < 2, 'the depth grip dragged down 300: 600 deep, the top stays', JSON.stringify(f));
  ok(await page.locator('[data-tdim-layer="elev"] [data-tdim="top"]').count() === 1, 'its top figure stands on it');
  await page.locator('[data-tdim-layer="elev"] [data-tdim="top"]').click();
  await page.waitForSelector('[data-tdim-input]', { timeout: 5000 });
  await page.keyboard.press('Control+a'); await page.keyboard.type('-450'); await page.keyboard.press('Enter'); await settle();
  f = await one();
  ok(Math.abs(f.top + 450) < 2, 'typing -450 on the top figure puts it there', JSON.stringify(f));
  await L.shot('6-footing');

  console.log('== pinned, and delete');
  await run(async ({ OPS, PIN, A }) => { A.commit(PIN.setPinned([OPS.snapshotModel(A.ed()).derived.ceilings[0].guid], true), { label: 'pin' }); await new Promise((r) => setTimeout(r, 700)); });
  await settle();
  ce = (await items()).ceilings[0];
  ok(await pick('ceiling', 6200, ce.y0 + 5), 'the pinned ceiling is picked');
  n0 = await nChanges();
  await drag('mid', 0, 300);
  ok(/pinned/i.test(await hint()) && await nChanges() === n0 && Math.abs((await model()).ceiling - 2400) < 2, 'a drag refuses with the pin\'s message', await hint());
  it = await items();
  ft = it.footings.find((x) => x.guid === gid);
  const count = (await model()).footings.length;
  await pick('footing', cx(ft), cy(ft));
  await page.keyboard.press('Delete'); await settle();
  ok((await model()).footings.length === count - 1, 'Delete removes the picked footing');
  await undo();
  ok((await model()).footings.length === count, 'one Undo brings it back');
  await inPage(() => window.bimcraftElevEdit.close()); await settle();

  console.log('== the elevation, square to the curtain wall');
  await openView('elevation:south');
  cw = (await items()).curtains[0];
  ok(await pick('curtain', cw.x0 + 700, 900), 'click the curtain wall in the South elevation: picked');
  const l0 = (await model()).cwL;
  await drag('b', 800, 0);
  const l1 = (await model()).cwL;
  ok(Math.abs(l1 - l0 - 800) <= 20, 'an end dragged along: it is 800 longer', JSON.stringify([l0, l1, await hint()]));
  await L.shot('7-elevation');
  await undo();
  ok(Math.abs((await model()).cwL - l0) < 2, 'Undo puts it back');
  code = L.done();
} catch (e) { console.error(e); await L.shot('x-error'); code = 1; }
await L.close();
process.exit(code);

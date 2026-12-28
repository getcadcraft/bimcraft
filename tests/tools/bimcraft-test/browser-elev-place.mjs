#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-elev-place.mjs — MW.1720: placed objects, equipment, railings, pipes, ducts and trays picked, dragged, typed and deleted in a section, in the
 * real page (/lab/bimcraft).
 *   node tools/bimcraft-test/browser-elev-place.mjs [--shots <dir>]   (or through tools/gpu-remote/run.sh --lab on workstation11a)
 */
import { openLab } from './bk-page.mjs';

const L = await openLab({ tag: 'bkelevplace', units: 'mm', viewport: { width: 1800, height: 1500 } });
const { page, ok, inPage } = L;
let code = 1;
const run = (fn, arg) => page.evaluate(async ([src, a]) => {
  const D = '/assets/apps/bimcraft/dev/';
  const M = {};
  for (const [k, f] of Object.entries({ OPS: 'model-ops.js', SH: 'res-sheets.js', FAM: 'family-ops.js', EQ: 'mep/equipment.js', MEP: 'mep-model.js', CON: 'mep/connections.js', RAIL: 'res-railing.js', ST: 'res-stair.js', EL: 'res-elec.js', MW: 'model-write.js' })) M[k] = await import(D + f);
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
  console.log('  note no ' + kind + ' at', Math.round(x), Math.round(y), await ksel(), await hint(), JSON.stringify(await inPage(() => [window.bimcraftElevEdit.state.key, window.bimcraftElevEdit.state.sel, window.bimcraftElevEdit.state.tool])), JSON.stringify((await items())?.equipment?.map((e) => [e.x0, e.x1, e.y0, e.y1])));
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
  await L.newBuilding({ name: 'ElevPlace', levels: 2, height: '3000 mm' });
  const made = await run(async ({ OPS, SH, FAM, EQ, MEP, RAIL, ST, EL, A, W }) => {
    const wait = () => new Promise((r) => setTimeout(r, 700));
    const go = async (op) => { A.commit(op, { label: 'x' }); await wait(); };
    const snap = () => OPS.snapshotModel(A.ed());
    const [L1] = snap().levels;
    const ring = [[0, 0], [13000, 0], [13000, 4000], [0, 4000], [0, 0]];
    await go(OPS.drawWalls({ storey: L1.guid, segs: ring.slice(1).map((p, i) => ({ a: ring[i], b: p })), height: 3000 }));
    await go(OPS.placeCeiling({ storey: L1.guid, seed: [6000, 2000], mode: 'room', height: 2700 }));
    const north = snap().walls.find((w) => Math.abs(w.a[1] - 4000) < 1 && Math.abs(w.b[1] - 4000) < 1);
    await go(FAM.placeFamily({ storey: L1.guid, family: 'fam-table', x: 1000, y: 2000 }));
    await go(FAM.placeFamily({ storey: L1.guid, family: 'fam-lavatory', x: 2600, y: 3900, hosting: { mode: 'vertical', hostGuid: north.guid, height: 850 } }));
    await go(EQ.placeEquipment({ storey: L1.guid, kind: 'boiler', x: 4500, y: 1500, tag: 'B-1' }));
    const b = EQ.readEquipment(W())[0], port = EQ.portsAt(b)[0];
    await go(MEP.placeRun({ storey: L1.guid, ...MEP.runDefaults('pipe', 'hw'), points: [port.at.slice(), [port.at[0], port.at[1], 2450], [port.at[0] + 700, port.at[1], 2450]], ends: [{ eq: b.guid, port: port.name }, null] }));
    await go(MEP.placeRun({ storey: L1.guid, ...MEP.runDefaults('pipe', 'cw'), points: [[6300, 1000, 2300], [7500, 1000, 2300], [7500, 2000, 2300]] }));
    await go(MEP.placeRun({ storey: L1.guid, ...MEP.runDefaults('pipe', 'cw'), points: [[7500, 2000, 2300], [7500, 3200, 2300]] }));
    await go(MEP.placeRun({ storey: L1.guid, kind: 'duct', system: 'supply', shape: 'rect', w: 300, h: 200, points: [[300, 700, 2400], [3300, 700, 2400]] }));
    await go(MEP.placeRun({ storey: L1.guid, kind: 'duct', system: 'tray', shape: 'rect', w: 300, h: 100, points: [[3900, 600, 1800], [6000, 600, 1800]] }));
    await go(RAIL.placeRailing({ level: L1.guid, points: [[11800, 700], [12800, 700]], height: 1000 }));
    await go(ST.placeStair({ level: L1.guid, start: [8200, 3000], angle: 0, kind: 'straight', top: 'rise', rise: 1500 }));
    await go(EL.placeDevice({ level: L1.guid, kind: 'socket', wall: north.guid, side: -1, offset: 5600, at: [5600, 3900], height: 500 }));
    await go(SH.placeSectionLine({ level: L1.guid, a: [-1000, 200], b: [14000, 200], look: 'left' }));
    return { section: SH.readSectionLines(W())[0].guid, port: port.name };
  });
  base = await nChanges();
  await inPage(() => { document.querySelector('[data-model-layout="plan"]')?.click(); });
  await inPage((g) => window.bimcraftElevEdit.open('section:' + g), made.section);
  await page.waitForSelector('[data-ev-svg] [data-ev-level]', { state: 'attached' });
  await page.addStyleTag({ content: '.bc-ev-stage { min-height: 760px !important; }' });
  await page.locator('[data-ev-svg]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await L.shot('1-section');
  let it = await items();
  ok(it.objects.length === 2 && it.equipment.length === 1 && it.runs.length === 5 && it.railings.length >= 2, 'the section offers the table, basin, boiler, five runs, the floor railing and stair handrails', JSON.stringify([it.objects.length, it.equipment.length, it.runs.length, it.railings.length]));
  const table = () => items().then((i) => i.objects.find((o) => o.x0 < 1600));
  const basin = () => items().then((i) => i.objects.find((o) => o.x0 > 1600));
  const boiler = () => items().then((i) => i.equipment[0]);
  const cx = (o) => (o.x0 + o.x1) / 2, cy = (o) => (o.y0 + o.y1) / 2;

  console.log('== the table');
  let t = await table();
  ok(await pick('object', cx(t), cy(t)), 'click the table: picked');
  ok((await grips()).some((g) => g.name === 'mid'), 'its grip shows');
  ok(/Base 0/.test(await hint()), 'the status line says its height', await hint());
  ok(await page.locator('[data-tdim-layer="elev"] [data-tdim="base"]').count() === 1, 'its height figure stands on it');
  await L.shot('2-table');
  let n0 = await nChanges();
  let during = await drag('mid', 0, 300);
  let now = await table();
  ok(Math.abs(now.y0 - 300) <= 15 && /Base 3\d\d|Base 29\d/.test(during), 'dragged up 300: its base reads level + 300', JSON.stringify([now.y0, during]));
  ok(await nChanges() === n0 + 1, 'one change');
  await undo();
  ok(Math.abs((await table()).y0) < 2, 'one Undo puts it back');
  t = await table(); await pick('object', cx(t), cy(t));
  during = await drag('mid', 0, 2980);
  ok(Math.abs((await table()).y0 - 3000) < 2 && /Level 2/.test(during), 'near the upper level it snaps to it', JSON.stringify([(await table()).y0, during]));
  await undo();
  t = await table(); await pick('object', cx(t), cy(t));
  await page.locator('[data-tdim-layer="elev"] [data-tdim="base"]').click();
  await page.waitForSelector('[data-tdim-input]', { timeout: 5000 }).catch(() => console.log('  note no field opened'));
  await page.keyboard.press('Control+a'); await page.keyboard.type('450'); await page.keyboard.press('Enter'); await settle();
  console.log('  note after typing:', await inPage(() => [document.querySelector('[data-status]')?.textContent, document.querySelector('[data-ev-hint]')?.textContent, document.querySelector('[data-tdim-layer="elev"]')?.textContent]).then(JSON.stringify));
  ok(Math.abs((await table()).y0 - 450) < 2, 'typing 450 on the figure puts the base there', String((await table()).y0));
  await undo();

  console.log('== the basin');
  let b = await basin();
  ok(await pick('object', cx(b), cy(b)), 'click the basin: picked');
  await drag('mid', 500, 0);
  const b2 = await basin();
  const host = await run(({ FAM, W }) => FAM.readFamilyElements(W()).find((e) => e.host?.hostGuid)?.host || null);
  ok(Math.abs(b2.x0 - b.x0 - 500) <= 15 && !!host?.hostGuid && Math.abs(b2.y0 - b.y0) < 2, 'dragged along: it moves 500 and stays on its wall', JSON.stringify([b.x0, b2.x0, host]));
  await undo();

  console.log('== the boiler and its pipe');
  let bo = await boiler();
  ok(await pick('equipment', cx(bo), bo.y0 + 100), 'click the boiler: picked');
  const fixedEnd = () => run(({ MEP, W }) => MEP.readRuns(W()).find((r) => r.ends[0]).points[0][2]);
  const e0 = await fixedEnd();
  await drag('mid', 0, 200);
  ok(Math.abs((await boiler()).y0 - bo.y0 - 200) <= 15 && Math.abs(await fixedEnd() - e0 - 200) <= 15, 'dragged up 200: the fixed pipe end follows', JSON.stringify([e0, await fixedEnd()]));
  await L.shot('3-boiler');
  await undo();
  it = await items();
  const bp = it.runs.find((r) => !r.tray && r.pts.length === 3 && r.pts[0][0] < 6000);
  ok(await pick('run', bp.pts[2][0] - 100, bp.pts[2][1]), 'click the pipe fixed to the boiler: picked');
  n0 = await nChanges();
  await drag('mid', 0, 100);
  const why = await hint();
  ok(/B-1/.test(why) && /Move the equipment/.test(why) && await nChanges() === n0, 'dragging it is refused, naming the boiler', why);

  console.log('== the free pipes');
  const free = () => run(({ MEP, W }) => MEP.readRuns(W()).filter((r) => r.system === 'cw' && !r.ends[0]).map((r) => r.points.map((q) => q[2])));
  const problems = () => run(({ CON, W }) => { const r = CON.checkConnections(W()); return (Array.isArray(r) ? r : r?.problems || r?.issues || []).length; });
  const c0 = await problems();
  it = await items();
  const p1 = it.runs.find((r) => !r.tray && r.pts.length === 3 && r.pts[0][0] > 6000);
  ok(await pick('run', p1.pts[0][0] + 200, p1.pts[0][1]), 'click the free pipe: picked');
  const gn = (await grips()).map((g) => g.name).sort().join();
  ok(gn === 'a,b,mid', 'grips at both ends and the middle', gn);
  ok(/Centre 2,?300/.test(await hint()), 'the status line says its centre height', await hint());
  await L.shot('4-pipe');
  await drag('mid', 0, 150);
  const zs = await free();
  ok(zs.length === 2 && zs.flat().every((z) => Math.abs(z - 2450) <= 15), 'both pipes and the elbow are 150 higher, still joined', JSON.stringify(zs));
  ok(await problems() <= c0, 'Check connections finds nothing new', JSON.stringify([c0, await problems()]));
  await undo();
  ok((await free()).flat().every((z) => Math.abs(z - 2300) < 1), 'one Undo puts both back');

  console.log('== the duct');
  it = await items();
  const du = it.runs.find((r) => !r.tray && r.run === 'duct');
  ok(await pick('run', du.pts[0][0] + 600, du.pts[0][1]), 'click the duct: picked');
  ok(await page.locator('[data-tdim-layer="elev"] [data-tdim="under"]').count() === 1, 'the underside figure shows too');
  during = await drag('a', 0, 100);
  const slope = await run(({ MEP, W }) => MEP.readRuns(W()).find((r) => r.kind === 'duct' && r.system === 'supply').slope);
  ok(Math.abs(slope - 100 / 3000) < 0.002 && /Slope 3\.\d\d %/.test(during), 'one end up 100: the slope reads the worked figure (3.33 %)', JSON.stringify([slope, during]));
  await L.shot('5-duct');
  await undo();

  console.log('== the tray');
  it = await items();
  const tr = it.runs.find((r) => r.tray);
  ok(await pick('run', tr.pts[0][0] + 500, tr.pts[0][1]), 'click the tray: picked');
  const ceil = (await items()).ceilings[0];
  during = await drag('mid', 0, ceil.y0 - (tr.mid[1] - tr.half) - 4);
  const after = (await items()).runs.find((r) => r.tray);
  ok(Math.abs(after.mid[1] - after.half - ceil.y0) < 2 && /ceiling/.test(during), 'moved up: the underside snaps to the ceiling edge', JSON.stringify([after.mid[1] - after.half, ceil, during]));
  console.log('  note ceiling underside', ceil.y0);
  await L.shot('6-tray');
  await undo();

  console.log('== the railings');
  const rh = () => run(({ RAIL, W }) => RAIL.readRailings(W())[0].height);
  it = await items();
  const rl = it.railings.find((r) => !r.stair);
  ok(await pick('railing', cx(rl) + 100, cy(rl)), 'click the railing on the floor: picked');
  await drag('top', 0, 100);
  ok(Math.abs(await rh() - 1100) <= 15, 'its top dragged to 1100', String(await rh()));
  await L.shot('7-railing');
  await undo();
  it = await items();
  const sr = it.railings.find((r) => r.stair);
  ok(await pick('railing', sr.x0 + (sr.x1 - sr.x0) * 0.75, sr.y0 + (sr.y1 - sr.y0) * 0.75) || await pick('railing', cx(sr), cy(sr)), 'click the stair handrail: picked');
  n0 = await nChanges();
  await drag('base', 0, 200);
  const sw = await hint();
  ok(/follows its stair/.test(sw) && await nChanges() === n0, 'its base is refused in words', sw);

  console.log('== the socket');
  it = await items();
  const so = it.devices[0];
  ok(!!so && await pick('device', cx(so), cy(so)), 'click the socket: picked');
  during = await drag('mid', 0, 400);
  const mh = await run(({ EL, W }) => EL.readDevices(W())[0].height);
  ok(Math.abs(mh - 900) <= 15, 'dragged up 400: its mounting height is 900', JSON.stringify([mh, during]));
  await undo();

  console.log('== delete');
  bo = await boiler();
  await pick('equipment', cx(bo), bo.y0 + 100);
  await page.keyboard.press('Delete'); await settle();
  ok((await items()).equipment.length === 0, 'Delete takes the boiler');
  await undo();
  ok((await items()).equipment.length === 1, 'one Undo brings it back');
  await inPage(() => window.bimcraftElevEdit.close());
  await page.waitForTimeout(800);
  await L.shot('8-plan');
  code = L.done();
} catch (e) { console.error(e); await L.shot('x-error'); code = 1; }
await L.close();
process.exit(code);

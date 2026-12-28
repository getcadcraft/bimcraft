#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1784.mjs — MW.1784: a picked door or window in the plan shows its distances to the wall ends, the next opening and a wall
 * butting in; a typed distance moves it. In the real page (/lab/bimcraft), on the workstation:
 *   tools/gpu-remote/run.sh --session mw1784 --lab -- tools/bimcraft-test/browser-mw1784.mjs [--shots tmp/shots] [ip=<lab server>]
 */
import { openLab } from './bk-page.mjs';

const L = await openLab({ tag: 'mw1784', units: 'mm', viewport: { width: 1900, height: 1100 } });
const { page, ok, inPage } = L;
await inPage(() => localStorage.removeItem('bimcraft.tdim'));
const wait = async (ms = 500) => { await page.waitForTimeout(ms); await L.settled(); await page.waitForTimeout(400); };
/** The plan at a readable scale, the box's middle (x) right of the floating Draw bar. */
const frame = (cy) => inPage((cy) => { const st = document.querySelector('.bc-stage'); if (st) st.scrollTop = 0; const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); pv.scale = 0.13; pv.cx = 3000 - (1110 - (r.left + r.width / 2)) / pv.scale; pv.cy = cy; pv.userMoved = true; pv.render(); }, cy);
const planClick = async (x, y) => { await inPage(([x, y]) => { window.bimcraftPlan.move([x, y]); window.bimcraftPlan.click([x, y]); }, [x, y]); await page.waitForTimeout(250); await L.settled(); };
const model = () => inPage(() => { const S = window.bimcraftPlan.state; return { walls: S.data.walls.map((w) => ({ guid: w.guid, id: w.id, len: w.len, a: w.a, b: w.b, t: w.t })), openings: S.data.openings.map((o) => ({ guid: o.guid, id: o.id, wall: o.wall, kind: o.kind, offset: o.offset, width: o.width, face: o.face })), n: window.bimcraftRes.api.ed().changes.length }; });
const figs = () => inPage(() => window.bimcraftTempDims.list());
const by = (list) => Object.fromEntries(list.filter((d) => !d.id.startsWith('shown:')).map((d) => [d.id, d]));
const ids = (list) => Object.keys(by(list)).sort().join();
const status = () => inPage(() => document.querySelector('[data-status]')?.textContent || '');
const near = (a, b) => Math.abs(a - b) < 1;
/** A real click on the door or window itself (the middle of its width on the wall's line). */
async function pick(guid) {
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const M = await model(), o = M.openings.find((x) => x.guid === guid), w = M.walls.find((x) => x.id === o.wall);
  const s = (o.offset + o.width / 2) / w.len;
  await L.mouseClick(w.a[0] + (w.b[0] - w.a[0]) * s, w.a[1] + (w.b[1] - w.a[1]) * s);
  await wait(400);
}
async function type(id, text) {
  const d = (await figs()).find((x) => x.id === id);
  if (!d) throw new Error('no figure ' + id);
  await page.mouse.click(d.x, d.y);
  await page.waitForTimeout(250);
  if (!await page.$('[data-tdim-input="' + id + '"]')) throw new Error('no field for ' + id);
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await wait(700);
}
const undo = async () => { await inPage(() => document.querySelector('[data-undo]').click()); await wait(900); };
let code = 1;
try {
  await L.newBuilding({ name: 'Figures', levels: 1, height: '3000 mm' });
  await inPage(() => document.querySelector('[data-model-layout="plan"]').click()); await wait();
  await page.getByText('No thanks').click().catch(() => {});
  await frame(0);
  await L.tool('wall');
  await planClick(0, 0); await planClick(6000, 0); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await L.tool('wall');
  await planClick(2200, 0); await planClick(2200, 1800); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await L.tool('door'); await planClick(1000, 0);
  await L.tool('window'); await planClick(4300, 0);
  await L.tool('select');
  let M = await model();
  const host = M.walls.find((w) => near(w.len, 6000)), door = M.openings.find((o) => o.kind === 'door'), win = M.openings.find((o) => o.kind === 'window');
  ok(M.walls.length === 2 && door && win, 'a 6 m wall with a door, a window and a wall butting in', JSON.stringify(M));

  console.log('== 1. the door');
  await pick(door.guid);
  let F = by(await figs());
  ok(ids(await figs()) === 'fromstart,nextwall', 'figures to the wall start and to the butting wall', ids(await figs()));
  const butt = M.walls.find((w) => w.guid !== host.guid), bx = butt.a[0], face0 = bx - butt.t / 2, face1 = bx + butt.t / 2;
  ok(bx > door.offset + door.width && bx < win.offset, 'the butting wall stands between them', String(bx));
  ok(F.nextwall && near(F.nextwall.value, face0 - door.offset - door.width), 'the second runs to the butting wall\'s face', JSON.stringify([F.nextwall?.value, face0, door]));
  const e0 = door.offset - F.fromstart.value;
  const propStart = await inPage(() => document.querySelector('[data-mp-ostart]')?.value);
  ok(propStart !== undefined && near(parseFloat(String(propStart).replace(/[^\d.-]/g, '')), F.fromstart.value), 'the same figure as Properties › From start', String(propStart) + ' / ' + F.fromstart.value);
  await L.shot('1-door');

  console.log('== 2. type 900');
  let n = (await model()).n;
  await type('fromstart', '900');
  M = await model();
  let d = M.openings.find((o) => o.guid === door.guid);
  ok(near(d.offset, e0 + 900) && M.n === n + 1, 'the door moved to 900 from the wall start, one change', JSON.stringify([d.offset, e0, M.n - n]));
  F = by(await figs());
  ok(F.fromstart && near(F.fromstart.value, 900) && F.nextwall && near(F.nextwall.value, face0 - (e0 + 900) - d.width), 'both figures follow', JSON.stringify([F.fromstart?.value, F.nextwall?.value]));
  await L.shot('2-typed');
  await undo();
  M = await model();
  ok(near(M.openings.find((o) => o.guid === door.guid).offset, door.offset), 'one Undo puts the door back');
  await pick(door.guid);
  n = (await model()).n;
  await type('fromstart', '0');
  M = await model();
  ok(near(M.openings.find((o) => o.guid === door.guid).offset, e0) && M.n === n + 1, 'zero is allowed: the door stands at the wall end', JSON.stringify([M.openings.find((o) => o.guid === door.guid).offset, e0]));
  await undo();

  console.log('== 3. the window');
  await pick(win.guid);
  F = by(await figs());
  ok(ids(await figs()) === 'fromend,prevwall', 'figures to the butting wall\'s other face and to the wall end', ids(await figs()));
  ok(F.prevwall && near(F.prevwall.value, win.offset - face1), 'the first runs to the other face', String(F.prevwall?.value));
  await L.shot('3-window');
  n = (await model()).n;
  await type('fromend', '9000');
  M = await model();
  ok(M.n === n && near(M.openings.find((o) => o.guid === win.guid).offset, win.offset), 'a value past the end: nothing moves', String(M.n - n));
  ok(/fit in that wall/.test(await status()), 'and it says it does not fit', await status());
  await pick(win.guid);
  n = (await model()).n;
  await type('prevwall', '250');
  M = await model();
  ok(near(M.openings.find((o) => o.guid === win.guid).offset, face1 + 250) && M.n === n + 1, 'typed against the butting wall\'s face', String(M.openings.find((o) => o.guid === win.guid).offset));
  await undo();

  console.log('== 4. the switch, and many picked');
  await pick(win.guid);
  await page.click('[data-tdim-switch]'); await page.click('[data-tdim-kind="plan"]'); await page.keyboard.press('Escape'); await wait(300);
  ok(ids(await figs()) === '', 'Plan switched off: no figures', ids(await figs()));
  await page.click('[data-tdim-switch]'); await page.click('[data-tdim-kind="plan"]'); await page.keyboard.press('Escape'); await wait(300);

  console.log('== 5. the elevation of the same wall');
  await page.setViewportSize({ width: 1900, height: 1900 });   // the elevation's drawing stands below its toolbars
  await inPage(() => window.bimcraftElevEdit.open('elevation:south')); await wait();
  await page.locator('[data-ev-opening]').first().scrollIntoViewIfNeeded(); await wait(400);
  const boxes = [];
  for (let i = 0; i < 2; i++) boxes.push(await page.locator('[data-ev-opening]').nth(i).boundingBox());
  const b = boxes.sort((p, q) => q.x - p.x)[0];   // the window: the one on the right seen from the south
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait(900);
  const E = await inPage(() => window.bimcraftTempDimViews.list('elev'));
  const pw = E.find((x) => x.id === 'prevwall');
  ok(pw && near(pw.value, win.offset - face1) && E.some((x) => x.id === 'fromend'), 'the elevation has the crossing wall figure too', JSON.stringify(E.map((x) => [x.id, x.value])));
  await L.shot('4-elevation');
  await inPage(() => window.bimcraftElevEdit.close?.()); await wait(400);
  if (await page.$('[data-ev-svg]')) { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await wait(400); }
  await page.setViewportSize({ width: 1900, height: 1100 }); await wait(400);

  console.log('== 5b. the 3D view');
  await inPage(() => document.querySelector('[data-model-layout="split"]').click()); await wait();
  await inPage((id) => window.bimcraftRes.api.host.select([window.bimcraftRes.api.kb() + id]), win.id); await wait(2500);
  const T = await inPage(() => window.bimcraftTempDimViews.list('d3'));
  ok(T.some((x) => x.id === 'prevwall' && near(x.value, win.offset - face1)), 'the 3D view has it too', JSON.stringify(T.map((x) => [x.id, x.value])));
  await L.shot('4b-3d');
  await inPage(() => window.bimcraftRes.api.host.select([])); await wait(300);
  await inPage(() => document.querySelector('[data-model-layout="plan"]').click()); await wait();

  console.log('== 6. a wall drawn right to left, and the other face');
  await L.tool('select');
  await frame(-3000);
  await L.tool('wall');
  await planClick(6000, -4000); await planClick(0, -4000); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await L.tool('wall');
  await planClick(2200, -4000); await planClick(2200, -2200); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await L.tool('door'); await planClick(1000, -4000);   // left of the butting wall on the page: towards this wall's END
  await L.tool('select');
  M = await model();
  const rev = M.walls.find((w) => near(w.a[1], -4000) && near(w.len, 6000)), d2 = M.openings.find((o) => o.wall === rev?.id);
  ok(rev && rev.a[0] > rev.b[0] && d2, 'a door in a wall drawn from right to left', JSON.stringify([rev, d2]));
  const x0 = 6000 - d2.offset - d2.width, x1 = 6000 - d2.offset;   // the door's jambs on the page
  for (const flip of [false, true]) {
    await pick(d2.guid);
    if (flip) { await inPage(() => document.querySelector('[data-mp-face]').click()); await wait(700); await pick(d2.guid); }
    F = by(await figs());
    const face = (await model()).openings.find((o) => o.guid === d2.guid).face;
    ok(F.prevwall && F.fromend && near(F.prevwall.value, face0 - x1) && Math.abs(F.fromend.value - x0) <= rev.t / 2 + 1, 'face ' + face + ': to the butting wall and to the wall end', JSON.stringify([F.prevwall?.value, face0 - x1, F.fromend?.value, x0]));
  }
  await L.shot('5-reversed');
  code = L.done();
} catch (e) { console.error(e); await L.shot('error'); code = 1; L.done(); }
await L.close();
process.exit(code);

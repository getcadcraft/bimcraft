/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-room-plan.mjs — MW.1750: "Lay out these rooms" on the real /lab/bimcraft page:
 *   tools/gpu-remote/run.sh --session mw1750 --lab --timeout 600 -- tools/bimcraft-test/browser-room-plan.mjs --shots tmp/mw1750
 * The brief typed in the Project stages section, the window and its preview, Place, the model read back (rooms, areas, doors, a walk
 * through them), the brief's table, one Undo, a typed outline refused, a typed width x depth, feet, and the assistant tool in the page.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 700) + ')' : '')); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch { /* private window */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') { if (/status of 429/.test(m.text())) console.log('  note: ' + m.text().slice(0, 200)); else problems.push('console: ' + m.text()); } });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(400); await quiet(); };
const D = '/assets/apps/bimcraft/dev/';
/** The model's ground level: walls, doors, rooms with areas, and who a walk from `start` through the doors reaches. */
const reading = (start = 'Hall') => page.evaluate(async ([D, start]) => {
  const [OPS, { ModelWriter }, MS, MR, MW, MO] = await Promise.all(['model-ops.js', 'model-write.js', 'model-slabs.js', 'model-rooms.js', 'model-walls.js', 'model-openings.js'].map((f) => import(D + f)));
  const ed = window.bimcraftRes.api.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), lv = OPS.snapshotModel(ed).levels[0];
  const loops = MS.storeyLoops(w, lv.id).rooms, spaces = MS.readDerived(w).spaces.filter((s) => s.storey === lv.id);
  const walls = MW.readWalls(w, lv.id), doors = MO.readOpenings(w, lv.id, walls).filter((o) => o.kind === 'door');
  const roomAt = (p) => { const l = MR.loopAt(loops, p); return l ? spaces.find((s) => MR.loopAt(loops, s.seed) === l)?.name ?? null : null; };
  const links = doors.map((o) => {
    const wl = walls.find((x) => x.id === o.wall), u = [(wl.b[0] - wl.a[0]) / wl.len, (wl.b[1] - wl.a[1]) / wl.len], n = [-u[1], u[0]], s = o.offset + o.width / 2, off = wl.t / 2 + 60;
    const c = [wl.a[0] + u[0] * s, wl.a[1] + u[1] * s];
    return [roomAt([c[0] + n[0] * off, c[1] + n[1] * off]), roomAt([c[0] - n[0] * off, c[1] - n[1] * off])];
  });
  const seen = new Set([start]);
  for (let more = true; more;) { more = false; for (const [a, b] of links) { if (a && b && seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); more = true; } } }
  return { walls: walls.map((x) => x.typeKey), doors: doors.length, links, seen: [...seen], rooms: spaces.map((s) => ({ name: s.name, area: MR.loopAt(loops, s.seed)?.area / 1e6 })) };
}, [D, start]);
const briefRows = () => page.$$eval('[data-st-brief-row]', (r) => r.map((x) => x.dataset.stStatus + '|' + x.querySelector('td').textContent));
const openBrief = async () => {
  if (!(await page.evaluate(() => document.querySelector('[data-stages-details]')?.open))) await page.click('[data-stages-details] > summary');
  await page.waitForSelector('[data-st-sec="brief"]');
  if (!(await page.evaluate(() => document.querySelector('[data-st-sec="brief"]').open))) await page.click('[data-st-sec="brief"] > summary');
};
const planDone = () => page.waitForFunction(() => window.bimcraftRoomPlan && !document.querySelector('[data-rp-place]').disabled || document.querySelector('[data-rp-error], [data-rp-overlap]'), null, { timeout: 30000 });
const openWindow = async () => { await openBrief(); await page.click('[data-st-layout-rooms]'); await page.waitForSelector('[data-rp-dlg][open]'); await planDone(); };
const rooms = () => page.$$eval('[data-rp-preview] [data-rp-room]', (g) => g.map((x) => ({ name: x.dataset.rpRoom, within: x.dataset.rpWithin, title: x.querySelector('title').textContent })));
const retype = async (sel, value) => { await page.fill(sel, value); await page.waitForTimeout(600); };

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'm'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new], [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Room plan'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.evaluate(() => { const s = document.querySelector('[data-model-units]'); if (s && [...s.options].some((o) => o.value === 'm')) { s.value = 'm'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await page.click('[data-model-layout="plan"]'); await settled();
  await openBrief();
  await page.fill('[data-st-rooms-text]', 'Living; 28\nKitchen; 12\nHall; 8\nBedroom; 2; 12\nBath; 5');
  await page.click('[data-st-rooms-add]');
  await page.waitForSelector('[data-st-layout-rooms]');
  ok((await briefRows()).length === 5 && (await briefRows()).every((r) => r.startsWith('notdrawn')), 'a brief of five lines, none drawn yet', await briefRows());

  await openWindow();
  let R = await rooms();
  ok(R.length === 6 && R.map((r) => r.name).join() === 'Living,Kitchen,Hall,Bedroom 1,Bedroom 2,Bath' && R.every((r) => r.within === '1'), 'the window previews six rooms, all within tolerance', R);
  ok((await page.$$('[data-rp-preview] [data-rp-door="outside"]')).length === 1 && (await page.$$('[data-rp-preview] [data-rp-door="inside"]')).length === 5, 'preview: one outside door and five inside');
  ok(/Outline .* m x .* m/.test(await page.textContent('[data-rp-size]')), 'the outline size is stated, outside of the walls', await page.textContent('[data-rp-size]'));
  await shot('1-window');

  await page.selectOption('[data-rp-outline]', 'typed');
  await retype('[data-rp-ow]', '5'); await retype('[data-rp-od]', '5');
  const err = await page.textContent('[data-rp-error]');
  ok(/too small/.test(err) && /25\.00 m²/.test(err) && /77\.00 m²/.test(err) && await page.isDisabled('[data-rp-place]'), 'a typed 5 x 5 m outline is refused with the numbers', err);
  await shot('2-too-small');
  await page.selectOption('[data-rp-outline]', 'auto'); await page.waitForTimeout(600);
  const bath = page.locator('[data-rp-row]').nth(4);
  await bath.locator('[data-rp-width]').fill('2.0'); await bath.locator('[data-rp-depth]').fill('2.5'); await page.waitForTimeout(700);
  R = await rooms();
  const m = /([\d.]+) m x ([\d.]+) m/.exec(R.find((r) => r.name === 'Bath').title);
  ok(m && Math.abs(Math.max(+m[1], +m[2]) / Math.min(+m[1], +m[2]) / 1.25 - 1) <= 0.1, 'a Bath typed 2.0 x 2.5 keeps its proportion within 10 %', R.find((r) => r.name === 'Bath'));
  await bath.locator('[data-rp-width]').fill(''); await bath.locator('[data-rp-depth]').fill(''); await page.waitForTimeout(700);
  await page.click('[data-rp-pastebox] > summary'); await page.fill('[data-rp-paste]', 'Studio; 30\nBath; 2 x 2.5\nnot a room'); await page.click('[data-rp-paste-use]'); await page.waitForTimeout(700);
  ok((await rooms()).length === 2, 'a pasted list replaces the rows', await rooms());
  await page.click('[data-rp-cancel]');
  await page.waitForSelector('[data-rp-dlg]', { state: 'detached' });
  ok((await reading()).walls.length === 0, 'Cancel places nothing');

  await openWindow();
  const outer = await page.inputValue('[data-rp-outer]');
  await page.click('[data-rp-place]');
  await page.waitForSelector('[data-rp-dlg]', { state: 'detached' });
  await settled();
  let G = await reading();
  const target = { Living: 28, Kitchen: 12, Hall: 8, 'Bedroom 1': 12, 'Bedroom 2': 12, Bath: 5 };
  ok(G.rooms.length === 6 && G.rooms.every((r) => target[r.name] && Math.abs(r.area / target[r.name] - 1) <= 0.05), 'Place: six named rooms in the model, areas within 5 %', G.rooms);
  ok(G.walls.filter((k) => k === outer).length === 4 && G.walls.filter((k) => k === 'int-2x4').length >= 1, 'outer and inner walls', G.walls);
  ok(G.doors === 6 && G.links.some(([a, b]) => (a === 'Hall' && !b) || (b === 'Hall' && !a)) && G.seen.length === 6, 'a door into every room, an outside door on the Hall, all reached walking from it', G);
  await openBrief();
  const br = await briefRows();
  ok(br.length === 5 && br.every((r) => r.startsWith('met')), 'the brief table turns to met', br);
  await page.waitForTimeout(1500);
  await shot('3-placed');
  await page.evaluate(() => window.bimcraftRes.api.ed().undo());
  G = await reading();
  ok(!G.walls.length && !G.doors && !G.rooms.length, 'one Undo empties the level', G);
  await page.evaluate(() => window.bimcraftRes.api.ed().redo());
  ok((await reading()).rooms.length === 6, 'Redo brings it back');
  await openWindow();
  ok(!!(await page.$('[data-rp-overlap]')) && await page.isDisabled('[data-rp-place]'), 'over the walls already there: it says so and waits');
  await page.click('[data-rp-anyway]');
  ok(!(await page.isDisabled('[data-rp-place]')), 'Place anyway enables Place');
  await page.click('[data-rp-pickat]');
  await page.waitForSelector('[data-rp-dlg]', { state: 'detached' });
  const box = await page.evaluate(() => { const c = [...document.querySelectorAll('[data-plan-wrap] canvas, [data-plan-wrap] svg')].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: c.x, y: c.y, w: c.width, h: c.height }; });
  await page.mouse.click(box.x + box.w * 0.9, box.y + box.h * 0.8);
  await page.waitForSelector('[data-rp-dlg][open]'); await page.waitForTimeout(700);
  const at = [await page.inputValue('[data-rp-x]'), await page.inputValue('[data-rp-y]')];
  ok(Number(at[0]) > 5 && at.every((v) => Number.isFinite(Number(v))), 'Pick the corner on the plan: the window comes back with the clicked corner', at);
  await page.click('[data-rp-cancel]');
  await page.evaluate(() => window.bimcraftRes.api.ed().undo());

  // the assistant tool, with the page's own model
  const A = await page.evaluate(async (D) => {
    const [AG, { createDispatcher }] = await Promise.all([import(D + 'agents.js'), import(D + 'host.js')]);
    const ed = window.bimcraftRes.api.ed();
    const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'] });
    for (const def of AG.modelTools({ ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label }) })) d.tool(def);
    const list = [{ name: 'Living', area_m2: 28 }, { name: 'Kitchen', area_m2: 12 }, { name: 'Hall', area_m2: 8 }, { name: 'Bedroom', count: 2, area_m2: 12 }, { name: 'Bath', area_m2: 5 }];
    const n = ed.changes.length;
    const pre = (await d.call('rooms_layout', { rooms: list, preview: true })).structuredContent;
    const untouched = ed.changes.length === n;
    const done = (await d.call('rooms_layout', { rooms: list })).structuredContent;
    ed.undo();
    const g = (x) => JSON.stringify(x.rooms.map((r) => [r.name, r.given_width_mm, r.given_depth_mm]));
    return { untouched, same: g(pre) === g(done), rooms: done.rooms.length, doors: done.doors.length };
  }, D);
  ok(A.untouched && A.same && A.rooms === 6 && A.doors === 6, 'rooms_layout in the page: preview places nothing and gives the plan it then places', A);

  // feet and inches
  await page.evaluate(() => { const s = document.querySelector('[data-model-units]'); s.value = 'ftin'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await settled();
  await openWindow();
  const head = await page.textContent('[data-rp-rooms] thead'), size = await page.textContent('[data-rp-size]'), first = (await rooms())[0].title;
  ok(/ft²/.test(head) && /\(ft\)/.test(head) && /'/.test(size) && /ft²/.test(size) && /ft²/.test(first), 'imperial: sizes read and shown in feet and square feet', { head, size, first });
  ok(Math.abs(Number(await page.inputValue('[data-rp-area]')) - 301.39) < 0.5, 'the brief\'s 28 m² shows as 301.39 ft²', await page.inputValue('[data-rp-area]'));
  await shot('4-imperial');
  await page.click('[data-rp-cancel]');
  await page.evaluate(() => { try { localStorage.removeItem('bimcraft.model.units'); } catch (e) { /* none */ } });
} catch (e) {
  ok(false, 'the run finished', e.message);
  await shot('error').catch(() => {});
} finally {
  ok(!problems.length, 'no console or page errors', problems.slice(0, 5));
  await browser.close();
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. */
// gpu-with: tools/bimcraft-test
/**
 * browser-link-read.mjs — MW.1295 in the real /lab/bimcraft page: a two-room house made with BimCraft is saved as IFC, linked into an empty
 * model with the page's own Link a model… button, placed 5 m further in x, and read through the page's scripting bridge: rooms with number
 * and long name, one element's property sets, doors and windows, and what bounds a room (also for a file that records no boundaries).
 *   tools/gpu-remote/run.sh --session mw1295 --lab -- tools/bimcraft-test/browser-link-read.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, 'tmp/shots/mw1295'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 600) + ')' : '')); } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:bimcraft', JSON.stringify({ on: { python: true } })); } catch (e) { /* none */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'mw1295'), [method, params, ++id]);
const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
const got = async (name, args) => { const r = await call(name, args); if (r.isError) console.log('  note  ' + name + ': ' + r.content?.[0]?.text?.slice(0, 300)); return r.structuredContent || {}; };
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; });
const settled = async () => { await quiet(); await page.waitForTimeout(400); await quiet(); };
const newModel = async (name) => {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
};
const start = async () => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })));
  await page.reload({ waitUntil: 'networkidle' });
};
const link = async (text, name) => {
  await page.evaluate(([text, name]) => {
    window.__linkFile = new File([text], name, { lastModified: 1000 });
    window.showOpenFilePicker = async () => [{ kind: 'file', name, getFile: async () => window.__linkFile }];
  }, [text, name]);
  const n = await page.evaluate(() => window.bimcraftLinks?.state.loaded.size || 0);
  await page.click('[data-link-add]');
  await page.waitForFunction((n) => window.bimcraftLinks?.state.loaded.size === n + 1, n);
  await settled();
};
const move = async (linkId) => {
  await page.evaluate(async (linkId) => {
    const M = await import('/assets/apps/bimcraft/dev/model-links.js');
    window.bimcraftLive.editor.modelChange(M.changeLink(linkId, { m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5000, 0, 0, 1] }), { label: 'move link' });
    window.bimcraftLive.refresh(true);
  }, linkId);
  await page.waitForTimeout(1500); await settled();
};

try {
  console.log('== a two-room house, drawn in BimCraft');
  await start();
  await newModel('House');
  const house = await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js');
    const ed = window.bimcraftLive.editor, L = OPS.snapshotModel(ed).levels[0];
    const ring = (pts) => pts.map((p, i) => ({ a: p, b: pts[(i + 1) % pts.length] }));
    ed.modelChange(OPS.drawWalls({ storey: L.guid, segs: ring([[0, 0], [6000, 0], [6000, 4000], [0, 4000]]), height: 3000 }), { label: 'walls' });
    ed.modelChange(OPS.drawWalls({ storey: L.guid, segs: [{ a: [3000, 0], b: [3000, 4000] }], height: 3000 }), { label: 'partition' });
    const south = OPS.snapshotModel(ed).walls.find((w) => Math.abs(w.a[1]) < 1 && Math.abs(w.b[1]) < 1 && Math.min(w.a[0], w.b[0]) < 100);
    ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'door-single', offset: 1000, face: 'right' }), { label: 'door' });
    ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'win-fixed', offset: 4000, face: 'right' }), { label: 'window' });
    const bytes = ed.save();
    return { text: typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes), south: south.guid };
  });
  ok((house.text.match(/=IFCSPACE\(/g) || []).length === 2 && /=IFCRELSPACEBOUNDARY\(/.test(house.text), 'the house saved as IFC: two rooms, with room boundaries');

  console.log('== linked into an empty model, 5 m further in x');
  await start();
  await newModel('Empty');
  await link(house.text, 'house.ifc');
  await move('link-1');
  const tl = (await rpc('tools/list', {})).result.tools;
  const want = ['link_rooms_list', 'link_element_properties', 'link_openings_list', 'link_room_boundaries'];
  ok(want.every((n) => tl.some((t) => t.name === n)), 'the scripting bridge offers the four calls', want.filter((n) => !tl.some((t) => t.name === n)));
  const before = await page.evaluate(() => window.bimcraftLive.editor.changes.length);

  const rooms = (await got('link_rooms_list')).rooms || [];
  ok(rooms.length === 2 && rooms.every((r) => r.guid && r.number && r.long_name), '1. rooms with guid, number, long_name: ' + rooms.map((r) => r.number + ' ' + r.long_name).join(', '), rooms);
  const west = rooms.find((r) => Math.min(...r.outline.map((p) => p[0])) < 7000) || rooms[0];
  ok(west && near(Math.min(...west.outline.map((p) => p[0])), 5000, 200), 'the west room starts near x 5000 (placed 5 m further)', west?.outline);
  const pr = await got('link_element_properties', { link: 'link-1', guid: west.guid });
  ok(pr.kind === 'room' && pr.sets?.some((s) => s.name === 'Pset_SpaceCommon') && pr.sets.some((s) => s.properties.some((p) => p.name === 'NetFloorArea')), '2. a room: property sets and quantities (' + (pr.sets || []).map((s) => s.name).join(', ') + ')', pr);
  const wp = await got('link_element_properties', { link: 'link-1', guid: house.south });
  ok(wp.kind === 'wall' && wp.sets?.length > 0, '2. a wall: ' + (wp.sets || []).length + ' sets', wp);
  const op = (await got('link_openings_list', { link: 'link-1' })).openings || [];
  const door = op.find((o) => o.kind === 'door'), win = op.find((o) => o.kind === 'window');
  // the south wall starts at x 0: the door's middle is 1000 + half its width along it, then 5000 more
  ok(op.length === 2 && door?.wall === house.south && win?.wall === house.south && door.storey && door.width > 0 && door.height > 0, '3. one door, one window, both in the south wall', op);
  const along = (o, offset) => [offset + o.width / 2, 6000 - offset - o.width / 2].map((x) => x + 5000);
  ok(door && win && along(door, 1000).some((x) => near(door.at[0], x, 5)) && along(win, 4000).some((x) => near(win.at[0], x, 5)), '3. at: in the open model\'s coordinates, 5000 further in x', [door?.at, win?.at]);
  const bd = await got('link_room_boundaries', { link: 'link-1', room: west.guid });
  const walls = (bd.boundaries || []).filter((b) => b.kind === 'wall');
  ok(bd.has_boundaries === true && walls.length === 4 && walls.filter((b) => b.outside === true).length === 3 && walls.filter((b) => b.outside === false).length === 1, '4. boundaries: four walls, three outside, the partition inside', bd.boundaries?.map((b) => [b.kind, b.outside]));
  let r = await call('link_element_properties', { link: 'link-1', guid: '0NoSuchGuidInThisLink0' });
  ok(r.isError && /no element with GlobalId/.test(r.content?.[0]?.text || ''), 'a guid that is not in the link is refused in words', r.content?.[0]?.text);
  ok(await page.evaluate(() => window.bimcraftLive.editor.changes.length) === before, 'the reads changed nothing in the open model');

  console.log('== the same four calls from the Python console (the Python add-on)');
  await page.waitForSelector('.pyp-ta', { state: 'attached' });
  await page.evaluate((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = s; ta.dispatchEvent(new Event('input')); document.querySelector('.pyp-con').textContent = ''; [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === 'Run').click(); },
    `import cadcraft as cc
rooms = cc.link_rooms_list()["rooms"]
print("ROOMS", [(r["number"], r["long_name"]) for r in rooms])
g = rooms[0]["guid"]
print("KIND", cc.link_element_properties(link="link-1", guid=g)["kind"])
print("OPENINGS", sorted(o["kind"] for o in cc.link_openings_list(link="link-1")["openings"]))
b = cc.link_room_boundaries(link="link-1", room=g)
print("BOUNDS", b["has_boundaries"], b["total"])
`);
  await page.waitForFunction(() => /Done in|Traceback|Error on line/.test(document.querySelector('.pyp-con')?.textContent || ''), null, { timeout: 180000 });
  const con = await page.evaluate(() => document.querySelector('.pyp-con').textContent);
  ok(/ROOMS \[\('101', 'Room 1'\), \('102', 'Room 2'\)\]/.test(con) && /KIND room/.test(con) && /OPENINGS \['door', 'window'\]/.test(con) && /BOUNDS True \d+/.test(con), 'the Python console: cc.link_rooms_list and the three new calls', con.slice(0, 600));

  console.log('== the same house with no boundary lines, as a second link');
  await link(house.text.replace(/^#\d+=IFCRELSPACEBOUNDARY\(.*$\n/gm, ''), 'bare.ifc');
  const nb = await got('link_room_boundaries', { link: 'link-2', room: west.guid });
  ok(nb.has_boundaries === false && nb.boundaries?.length === 0 && /records no room boundaries/.test(nb.note || ''), 'has_boundaries false, a sentence, an empty list', nb);
  await page.screenshot({ path: path.join(SHOTS, '1-linked.png') });
  ok(!problems.length, 'no console errors', problems);
} catch (e) { fail++; console.log('  FAIL threw ' + e.message); try { await page.screenshot({ path: path.join(SHOTS, 'fail.png') }); } catch (x) { /* none */ } }
await browser.close();
console.log(fail ? 'FAILED ' + fail + ' (' + pass + ' passed)' : 'ok ' + pass + ' passed');
process.exit(fail ? 1 : 0);

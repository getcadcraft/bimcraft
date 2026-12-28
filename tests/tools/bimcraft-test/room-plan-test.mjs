/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-plan-test.mjs — MW.1750: a floor plan laid out from a list of rooms. DOM-free, run on its own:
 *   node tools/bimcraft-test/room-plan-test.mjs
 * The pure layout over lists of 1 to 40 rooms, then placing on BimCraft's real IFC model (walls, doors, rooms read back from the model,
 * a walk through the doors), the assistant tool rooms_layout, and the command line writing a file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const vendor = (p) => JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', p)).href);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const m = { 'manifold-3d': ${vendor('manifold-3d/current/manifold.js')}, 'proj4': ${vendor('proj4/current/proj4.esm.min.js')}, 'three': ${vendor('three/current/three.module.js')}, 'delaunator': ${vendor('delaunator/current/index.js')}, 'robust-predicates': ${vendor('robust-predicates/current/index.js')} };
  return m[spec] ? { url: m[spec], shortCircuit: true } : next(spec, ctx);
}`), import.meta.url);
const WebIFC = await import(path.join(APP, 'ifc/api.js'));
const { IfcModel } = await imp('ifc-model.js');
const quiet = (fn) => async (...a) => { const log = console.log, warn = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = log; console.warn = warn; } };

let good = 0, bad = 0;
const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; if (!cond) console.log('  FAIL ' + label + (detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) + ')' : '')); else console.log('  ok   ' + label); };
const RP = await imp('room-plan.js');
const BRIEF = [{ name: 'Living', area: 28 }, { name: 'Kitchen', area: 12 }, { name: 'Hall', area: 8 }, { name: 'Bedroom', count: 2, area: 12 }, { name: 'Bath', area: 5 }];
const fails = (fn) => { try { fn(); return null; } catch (e) { return e; } };

console.log('== the layout');
/** No gap, no overlap, inside the outline; every room reached; the walls' runs never overlap each other. */
function sound(p) {
  const to = p.wall.outer, ti = p.wall.inner, W = p.outline.width, D = p.outline.depth, out = [];
  // grow every clear rectangle back to its wall centre lines: they must tile the outline's centre rectangle exactly
  const cells = p.rooms.map(({ rect: r }) => {
    const x0 = r.x - ti / 2, x1 = r.x + r.width + ti / 2, y0 = r.y - ti / 2, y1 = r.y + r.depth + ti / 2;
    const snap = (v, inner, edge, outerV) => (Math.abs(inner - outerV) < 1e-6 ? edge : v);
    return [snap(x0, r.x, to / 2, to), snap(y0, r.y, to / 2, to), snap(x1, r.x + r.width, W - to / 2, W - to), snap(y1, r.y + r.depth, D - to / 2, D - to)];
  });
  const area = cells.reduce((s, c) => s + (c[2] - c[0]) * (c[3] - c[1]), 0);
  if (Math.abs(area - (W - to) * (D - to)) > 1e-4) out.push('gap ' + area + ' of ' + (W - to) * (D - to));
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    const a = cells[i], b = cells[j];
    if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-6 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-6) out.push('overlap ' + i + ' ' + j);
  }
  const runs = p.walls.inner;
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    const a = runs[i], b = runs[j], v = a.a[0] === a.b[0], u = b.a[0] === b.b[0];
    if (v !== u) continue;
    const k = v ? 0 : 1, l = 1 - k;
    if (Math.abs(a.a[k] - b.a[k]) < 1e-6 && Math.min(a.b[l], b.b[l]) - Math.max(a.a[l], b.a[l]) > -1e-6) out.push('runs not merged ' + i + ' ' + j);
  }
  if (p.unreached.length) out.push('unreached ' + p.unreached);
  if (p.doors.length !== p.rooms.length) out.push('doors ' + p.doors.length);
  return out;
}
const LISTS = {
  brief: BRIEF, one: [{ name: 'Studio', area: 30 }], two: [{ name: 'Room', width: 3, depth: 4 }, { name: 'Store', area: 6 }],
  bath: [...BRIEF.slice(0, 4), { name: 'Bath', width: 2, depth: 2.5 }], office: [{ name: 'Lobby', area: 20 }, { name: 'Office', count: 6, area: 14 }, { name: 'Meeting', area: 30 }, { name: 'WC', count: 2, area: 3 }],
};
for (const n of [3, 7, 12, 25, 40]) LISTS['n' + n] = Array.from({ length: n }, (_, i) => ({ name: i ? 'Room ' + i : 'Hall', area: 5 + (i * 7) % 19 }));
for (const [key, rooms] of Object.entries(LISTS)) {
  const t0 = Date.now(), p = RP.planRooms({ rooms }), ms = Date.now() - t0;
  const want = RP.expandRooms(rooms);
  const areaOk = p.rooms.every((r, i) => Math.abs(r.given.area / want[i].area - 1) <= 0.05);
  const shapeOk = p.rooms.every((r, i) => { const q = r.given.width / r.given.depth, a = Math.max(q, 1 / q); if (!want[i].width) return a <= 2.5 + 1e-6; const t = want[i].width / want[i].depth, b = Math.max(t, 1 / t); return Math.abs(a / b - 1) <= 0.1 + 1e-6; });
  const s = sound(p);
  ok(areaOk && shapeOk && !p.outside.length && !s.length, key + ': ' + p.rooms.length + ' rooms, areas within 5 %, shapes within limits, tiles, doors (' + ms + ' ms)', { s, out: p.outside, areaOk, shapeOk });
  if (key === 'n40') ok(ms < 8000, 'forty rooms inside the time limit', ms);
}
const p1 = RP.planRooms({ rooms: BRIEF }), p2 = RP.planRooms({ rooms: BRIEF });
ok(JSON.stringify(p1) === JSON.stringify(p2), 'the same list gives the same plan');
ok(p1.rooms.length === 6 && p1.rooms.map((r) => r.name).join() === 'Living,Kitchen,Hall,Bedroom 1,Bedroom 2,Bath', 'count makes Bedroom 1 and Bedroom 2', p1.rooms.map((r) => r.name));
ok(p1.rooms[p1.entrance].name === 'Hall' && p1.doors[0].from === -1 && p1.doors[0].room === p1.entrance, 'the front door is on the Hall');
ok(RP.planRooms({ rooms: BRIEF, entrance: 'living' }).entrance === 0 && fails(() => RP.planRooms({ rooms: BRIEF, entrance: 'Loft' }))?.key === 'roomplan.err.entrance', 'a named entrance; an unknown one is refused');
ok(RP.planRooms({ rooms: [{ name: 'A', area: 9 }, { name: 'B', area: 30 }] }).entrance === 1, 'no hall: the largest is the entrance');
let e = fails(() => RP.planRooms({ rooms: BRIEF, outline: { width: 5, depth: 5 } }));
ok(e?.key === 'roomplan.err.small' && e.fill.have === 25 && e.fill.need > 77, 'a 5 x 5 m outline is refused with the numbers', e?.fill);
e = fails(() => RP.planRooms({ rooms: BRIEF, outline: { width: 15, depth: 10 } }));
ok(e?.key === 'roomplan.err.big' && e.fill.have === 150, 'an outline more than 15 % too big is refused', e?.fill);
const need = p1.outline.width * p1.outline.depth;
const typed = RP.planRooms({ rooms: BRIEF, outline: { width: 11, depth: need / 11 } });
ok(Math.abs(typed.outline.width - 11) < 1e-9 && !typed.outside.length && !sound(typed).length, 'a typed outline of the needed size: all within', typed.outside);
ok(fails(() => RP.planRooms({ rooms: [] }))?.key === 'roomplan.err.none' && fails(() => RP.planRooms({ rooms: [{ name: 'x' }] }))?.key === 'roomplan.err.area'
  && fails(() => RP.planRooms({ rooms: [{ name: 'x', width: 3 }] }))?.key === 'roomplan.err.sides' && fails(() => RP.planRooms({ rooms: [{ name: 'x', area: 9, count: 100 }] }))?.key === 'roomplan.err.count', 'bad rows are refused');
const lines = RP.parseRoomLines('Living; 28\nBedroom; 2; 12\nBath; 2.0 x 2.5\nnonsense\n');
ok(lines.rooms.length === 3 && lines.rooms[1].count === 2 && lines.rooms[2].width === 2 && lines.rooms[2].depth === 2.5 && lines.skipped.length === 1, 'pasted lines: area, count, width x depth', lines);

console.log('== in the model');
const { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), N = await imp('new-model.js'), { ModelWriter } = await imp('model-write.js');
const BM = await imp('room-plan-bim.js'), MS = await imp('model-slabs.js'), MR = await imp('model-rooms.js'), MW = await imp('model-walls.js'), MO = await imp('model-openings.js');
const open = async () => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Plan', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'plan.ifc', now: new Date('2026-12-25T12:00:00Z') }))); return new IfcEditor(WebIFC, eng); };
const mm = BRIEF.map((r) => ({ name: r.name, count: r.count, area: r.area }));
/** What the model holds on a level: rooms by name with their clear areas, and the walk from the entrance through the doors. */
function reading(ed, start) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid), lv = OPS.snapshotModel(ed).levels[0];
  const loops = MS.storeyLoops(w, lv.id).rooms, spaces = MS.readDerived(w).spaces.filter((s) => s.storey === lv.id);
  const walls = MW.readWalls(w, lv.id), doors = MO.readOpenings(w, lv.id, walls).filter((o) => o.kind === 'door');
  const roomAt = (p) => { const l = MR.loopAt(loops, p); return l ? spaces.find((s) => MR.loopAt(loops, s.seed) === l)?.name ?? null : null; };
  const links = doors.map((o) => {
    const wl = walls.find((x) => x.id === o.wall), u = [(wl.b[0] - wl.a[0]) / wl.len, (wl.b[1] - wl.a[1]) / wl.len], n = [-u[1], u[0]], s = o.offset + o.width / 2, off = wl.t / 2 + 60;
    const c = [wl.a[0] + u[0] * s, wl.a[1] + u[1] * s];
    return [roomAt([c[0] + n[0] * off, c[1] + n[1] * off]), roomAt([c[0] - n[0] * off, c[1] - n[1] * off])];
  });
  const seen = new Set([start]);
  for (let more = true; more;) { more = false; for (const [a, b] of links) { if (!a || !b) continue; if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); more = true; } } }
  return { walls, doors, links, seen, rooms: spaces.map((s) => ({ name: s.name, area: MR.loopAt(loops, s.seed)?.area / 1e6 })) };
}
let ed = await open();
const level = () => OPS.snapshotModel(ed).levels[0];
const opts = () => ({ storey: level().guid, rooms: mm });
const op = BM.placeRoomPlan(opts());
ed.modelChange(op, { label: 'test' });
let R = reading(ed, 'Hall');
const res = op.result();
ok(R.rooms.length === 6 && ['Living', 'Kitchen', 'Hall', 'Bedroom 1', 'Bedroom 2', 'Bath'].every((n) => R.rooms.some((r) => r.name === n)), 'six rooms in the model, named', R.rooms);
const target = { Living: 28, Kitchen: 12, Hall: 8, 'Bedroom 1': 12, 'Bedroom 2': 12, Bath: 5 };
ok(R.rooms.every((r) => Math.abs(r.area / target[r.name] - 1) <= 0.05), 'their clear areas in the model within 5 %', R.rooms);
ok(R.walls.filter((x) => x.typeKey === 'ext-2x6').length === 4 && R.walls.filter((x) => x.typeKey === 'int-2x4').length === res.plan.walls.inner.length, 'four outer walls and the inner runs', R.walls.map((x) => x.typeKey));
ok(R.doors.length === 6 && R.links.filter(([a, b]) => !a || !b).length === 1 && R.links.some(([a, b]) => (a === 'Hall' && !b) || (b === 'Hall' && !a)), 'six doors; one to the outside, on the Hall', R.links);
ok(R.seen.size === 6, 'walking the doors from the Hall reaches every room', [...R.seen]);
ok(res.rooms.length === 6 && res.walls.length === R.walls.length && res.doors.length === 6, 'the result names what it made');
ed.undo();
R = reading(ed, 'Hall');
ok(!R.walls.length && !R.doors.length && !R.rooms.length, 'one Undo empties the level', R);
ed.redo();
ok(reading(ed, 'Hall').rooms.length === 6, 'Redo brings it back');
e = fails(() => ed.modelChange(BM.placeRoomPlan(opts()), { label: 'again' }));
ok(e?.key === 'roomplan.err.overlap', 'walls already inside the outline: refused', e?.key || e?.message);
ed.modelChange(BM.placeRoomPlan({ ...opts(), at: [20000, 0] }), { label: 'beside' });
ok(reading(ed, 'Hall').rooms.length === 12, 'at a typed origin beside the first: six more rooms');
for (const [key, rooms] of Object.entries({ bath: [...mm.slice(0, 4), { name: 'Bath', width: 2000, depth: 2500 }], office: LISTS.office, n25: LISTS.n25 })) {
  ed = await open();
  const o2 = BM.placeRoomPlan({ storey: level().guid, rooms });
  const err = fails(() => ed.modelChange(o2, { label: key }));
  if (err) { ok(false, key + ' places', err.key + ' ' + JSON.stringify(err.fill || err.message)); continue; }
  const r2 = o2.result(), got = reading(ed, r2.plan.rooms[r2.plan.entrance].name);
  ok(got.rooms.length === r2.plan.rooms.length && got.seen.size === got.rooms.length, key + ' in the model: ' + got.rooms.length + ' rooms, all reached through the doors', { n: got.rooms.length, seen: got.seen.size });
  ok(got.rooms.every((r) => Math.abs(r.area / r2.plan.rooms.find((x) => x.name === r.name).given.area - 1) < 0.01), key + ': the model\'s areas are the preview\'s', got.rooms);
  if (key === 'bath') { const b = r2.plan.rooms[r2.plan.rooms.length - 1].given; ok(Math.abs(Math.max(b.width, b.depth) / Math.min(b.width, b.depth) / 1.25 - 1) <= 0.1, 'a Bath typed 2.0 x 2.5 keeps its proportion within 10 %', b); }
}

console.log('== the assistant tool');
const AG = await imp('agents.js'), { createDispatcher } = await imp('host.js');
ed = await open();
const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'] });
for (const def of AG.modelTools({ ed: () => ed, apply: async (label, o) => ed.modelChange(o, { label: 'Assistant: ' + label }) })) d.tool(def);
const call = async (a) => { const r = await d.call('rooms_layout', a); return r.isError ? { error: r.content?.[0]?.text } : r.structuredContent; };
const list = [{ name: 'Living', area_m2: 28 }, { name: 'Kitchen', area_m2: 12 }, { name: 'Hall', area_m2: 8 }, { name: 'Bedroom', count: 2, area_m2: 12 }, { name: 'Bath', area_m2: 5 }];
const pre = await call({ rooms: list, preview: true });
ok(!pre.error && pre.rooms.length === 6 && !reading(ed, 'Hall').walls.length && ed.changes.length === 0, 'preview returns the plan and places nothing', pre.error || pre);
const placed = await call({ rooms: list });
ok(!placed.error && placed.walls.length >= 5 && placed.doors.length === 6 && placed.rooms.length === 6 && placed.rooms.every((r) => r.guid && r.asked_m2 && r.given_m2), 'placing returns walls, doors, rooms and asked against given', placed.error || placed);
ok(!placed.error && !pre.error && JSON.stringify(placed.rooms.map((r) => [r.name, r.given_width_mm, r.given_depth_mm])) === JSON.stringify(pre.rooms.map((r) => [r.name, r.given_width_mm, r.given_depth_mm])), 'the same plan as the preview');
const again = await call({ rooms: list });
ok(/already/.test(again.error || ''), 'over existing walls it refuses in words', again);
const over = await call({ rooms: list, at: [30000, 0], outline: { width_mm: 5000, depth_mm: 5000 } });
ok(/25/.test(over.error || ''), 'a 5 x 5 m outline is refused with the numbers', over);

console.log('== the command line');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-'));
fs.writeFileSync(path.join(dir, 's.json'), JSON.stringify({ new: { name: 'rooms', levels: 1 }, steps: [{ tool: 'rooms_layout', args: { rooms: list } }] }));
const c = spawnSync(process.execPath, [path.join(ROOT, 'tools/cli/cadcraft.mjs'), 'bim', 's.json', '-o', 'house.ifc', '--json'], { cwd: dir, encoding: 'utf8', timeout: 100000 });
const txt = fs.existsSync(path.join(dir, 'house.ifc')) ? fs.readFileSync(path.join(dir, 'house.ifc'), 'latin1') : '';
const n = (re) => (txt.match(re) || []).length;
ok(c.status === 0 && n(/IFCDOOR\(/g) === 6 && n(/IFCSPACE\(/g) === 6 && /'Bedroom 2'/.test(txt), 'cadcraft bim places it in a saved file', (c.stdout + c.stderr).slice(0, 400));
fs.rmSync(dir, { recursive: true, force: true });
console.log(good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);

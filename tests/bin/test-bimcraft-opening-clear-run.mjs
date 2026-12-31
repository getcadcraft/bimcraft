#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft-opening-clear-run.mjs`: a door, window or wall opening stays clear of the walls joined at the ends of its
 * wall, whether it is placed, typed, dragged, replaced or changed with others. A file that already holds one reaching into a joining
 * wall still opens and can still be edited; it may not reach further.
 */
import path from 'node:path';
import fs from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const V = (f) => pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', f)).href;
const map = { 'manifold-3d': V('manifold-3d/current/manifold.js'), proj4: V('proj4/current/proj4.esm.min.js'), three: V('three/current/three.module.js'), delaunator: V('delaunator/current/index.js'), 'robust-predicates': V('robust-predicates/current/index.js') };
register('data:text/javascript,' + encodeURIComponent(`const m = ${JSON.stringify(map)};
export async function resolve(spec, ctx, next) { if (m[spec]) return { url: m[spec], shortCircuit: true }; return next(spec, ctx); }`), import.meta.url);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

let good = 0, bad = 0;
const ok = (c, label, detail) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && detail !== undefined ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
const near = (a, b) => Math.abs(a - b) < 0.6;
const refusal = (fn) => { try { fn(); return ''; } catch (e) { return e.key || e.message; } };
const CLEAR = 'model.err.clearrun';

const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), NM = await imp('new-model.js');
const SH = await imp('wall-shape.js'), EV = await imp('elev-edit.js'), RP = await imp('element-replace.js'), DC = await imp('design-checks.js');
const MP = await imp('match-props.js'), ES = await imp('elements-size.js'), DO = await imp('design-options.js');

const boot = async (bytes) => { const eng = await IfcModel.create(WebIFC, null); await eng.load(bytes); return new IfcEditor(WebIFC, eng); };
let ed;
const fresh = async () => { ed = await boot(new TextEncoder().encode(NM.newBuilding({ name: 'Clear run', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'c.ifc', now: new Date('2026-12-30T12:00:00Z') }))); };
const snap = () => OPS.snapshotModel(ed);
const draw = (pts, more = {}) => ed.modelChange(OPS.drawWalls({ storey: snap().levels[0].guid, segs: pts.slice(1).map((p, i) => ({ a: pts[i], b: p })), typeKey: 'ext-2x6', height: 3000, ...more }));
const wallFrom = (a, b) => snap().walls.find((w) => Math.hypot(w.a[0] - a[0], w.a[1] - a[1]) < 1 && Math.hypot(w.b[0] - b[0], w.b[1] - b[1]) < 1);
const openings = () => snap().openings;
const get = (guid) => openings().find((o) => o.guid === guid);
const place = (spec) => { const r = ed.modelChange(OPS.placeOpening(spec)); return openings().find((o) => o.id === r.id); };
const change = (guid, ch) => ed.modelChange(OPS.changeOpening(guid, ch));
const holes = () => snap().walls.flatMap((w) => w.holes || []);
const where = (guid) => { const o = get(guid); return { offset: Math.round(o.offset), width: Math.round(o.width) }; };
/** The doors and windows the Design checks find past the ends of their wall. */
const flagged = () => {
  const s = snap();
  const walls = s.walls.map((w) => ({ guid: w.guid, storey: w.storey, a: w.a, b: w.b, len: w.len, t: w.t, height: w.height }));
  const list = s.openings.map((o) => ({ guid: o.guid, kind: o.kind, wall: o.wallGuid, offset: o.offset, width: o.width, top: o.sill + o.height, name: '' }));
  return DC.openingChecks({ walls, openings: list }, DC.DESIGN_START).filter((f) => f.kind === 'pastend').map((f) => f.guids[0]);
};

/** A 6000 × 4000 room of four joined walls. */
async function room() {
  await fresh();
  const P = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
  draw([...P, P[0]]);
  return { south: wallFrom(P[0], P[1]), east: wallFrom(P[1], P[2]), north: wallFrom(P[2], P[3]), west: wallFrom(P[3], P[0]) };
}

console.log('== the Width box and the From start / From end boxes');
let R = await room();
const t = R.south.t, h = t / 2;
const door = place({ wall: R.south.guid, typeKey: 'door-single', offset: 1000 });
let before = where(door.guid);
let why = refusal(() => change(door.guid, { width: 6000 - h }));
ok(why === CLEAR, 'a width over the clear run (but under the wall\'s own length) is refused', why || 'accepted');
ok(JSON.stringify(where(door.guid)) === JSON.stringify(before) && !flagged().length, 'and nothing changed', where(door.guid));
why = refusal(() => change(door.guid, { width: 6000 - t }));
ok(!why && near(get(door.guid).offset, h) && !flagged().length, 'a width of exactly the clear run goes in, face to face', why || where(door.guid));
change(door.guid, { width: 900, offset: 1000 });
for (const [what, offset, at] of [['the wall\'s start', 0, h], ['the wall\'s end', 6000 - 900, 6000 - h - 900], ['far past the end', 99999, 6000 - h - 900]]) {
  why = refusal(() => change(door.guid, { offset }));
  ok(!why && near(get(door.guid).offset, at) && !flagged().length, 'an offset at ' + what + ' stops at the joining wall\'s face', why || where(door.guid));
  change(door.guid, { offset: 1000 });
}
ok(!refusal(() => change(door.guid, { offset: h })) && !flagged().length, 'typed hard against the joining wall\'s face: accepted');
change(door.guid, { offset: 6000 - h - 900 - 10 });
why = refusal(() => change(door.guid, { width: 1200 }));
ok(!why && near(get(door.guid).offset, 6000 - h - 1200) && !flagged().length, 'widening beside a corner slides it back off the joining wall', why || where(door.guid));

console.log('== placing');
why = refusal(() => place({ wall: R.north.guid, typeKey: 'door-single', width: 6000 - h }));
ok(why === CLEAR, 'a door wider than the clear run is refused', why || 'accepted');
let beside = null;
why = refusal(() => { beside = place({ wall: R.east.guid, typeKey: 'door-single', offset: 0 }); });
ok(!why && near(beside.offset, h) && !flagged().length, 'a door placed at the wall\'s start goes in beside the joining wall', why || flagged());
why = refusal(() => place({ wall: R.east.guid, typeKey: 'win-fixed', width: 4000 - h }));
ok(why === CLEAR, 'a window wider than the clear run is refused', why || 'accepted');
let wide = null;
why = refusal(() => { wide = place({ wall: R.north.guid, typeKey: 'door-single', width: 6000 - t }); });
ok(!why && near(wide.offset, h) && !flagged().length, 'a door as wide as the clear run goes in', why);

console.log('== several at once, Match properties, Set size');
const win = place({ wall: R.west.guid, typeKey: 'win-fixed', offset: 1000 });
before = JSON.stringify([where(door.guid), where(win.guid)]);
why = refusal(() => ed.modelChange(OPS.changeOpenings([door.guid, win.guid], { width: 4000 - h })));
ok(why === CLEAR && JSON.stringify([where(door.guid), where(win.guid)]) === before, 'one too wide for its wall refuses the change to all', why || 'accepted');
const win2 = place({ wall: R.south.guid, typeKey: 'win-fixed', offset: 3000 });
let said = null;
const match = MP.matchOp({ kind: 'window', guid: 'source', values: { width: 4000 - h } }, [win.guid], { type: false, height: false, sill: false });
why = refusal(() => ed.modelChange((e) => (said = match(e))));
ok(!why && said.nofit === 1 && near(get(win.guid).width, win.width), 'Match properties leaves out the window that would cut a corner', why || said);
const set = ES.setSizes({ guids: [win.guid, win2.guid], size: { width: 4000 - h } });
why = refusal(() => ed.modelChange((e) => (said = set(e))));
ok(!why && said.skipped?.[0]?.reason === CLEAR && near(get(win.guid).width, win.width) && near(get(win2.guid).width, 4000 - h), 'Set size changes the one in the long wall and says why it left the other out', why || said);
ok(!flagged().length, 'nothing in the room reaches into a corner', flagged());

console.log('== wall openings (no door or window)');
R = await room();
const hole = (more) => ed.modelChange(SH.addWallOpening({ wall: R.south.guid, offset: 1000, width: 900, height: 2000, sill: 0, ...more }));
why = refusal(() => hole({ offset: h, width: 6000 - h }));
ok(why === CLEAR, 'adding one wider than the clear run is refused', why || 'accepted');
why = refusal(() => hole({ offset: 0 }));
ok(why === CLEAR && !holes().length, 'adding one inside the corner is refused', why || 'accepted');
hole();
for (const [what, ch] of [['width', { width: 6000 - 1000 }], ['offset', { offset: 0 }]]) {
  why = refusal(() => ed.modelChange(SH.changeWallOpening(holes()[0].guid, ch)));
  ok(why === CLEAR && near(holes()[0].offset, 1000) && near(holes()[0].width, 900), 'its ' + what + ' box refuses the same', why || holes()[0]);
}

// a grip drag in a view (wall-shape-view.js), given the clear stretch of the wall; a face that draws 1 mm as 1 unit
const SV = await imp('wall-shape-view.js');
const flat = { sOf: (x) => x, xOf: (s) => s, zOf: (y) => y, yOf: (z) => z };
const held = { offset: 1000, width: 900, sill: 0, height: 2000 }, run = [h, 6000 - h];
for (const [x, at] of [[-9000, h], [9000, 6000 - h - 900]]) {
  const n = SV.dragOpening(flat, R.south, held, 'move', [x, 0], [0, 0], run);
  ok(near(n.offset, at) && near(n.width, 900), 'its ' + (x < 0 ? 'left' : 'right') + ' drag stops at the face', n);
}
const pulled = SV.dragOpening(flat, R.south, held, 'e', [99999, 0], [1900, 0], run);
ok(near(pulled.offset + pulled.width, 6000 - h), 'and its side stops there when widened', pulled);

console.log('== elevation: placing and dragging stop at the joining wall');
R = await room();
const d2 = place({ wall: R.south.guid, typeKey: 'door-single', offset: 1000 });
const F = EV.frameOf('elevation:south', { levels: snap().levels });
for (const [dx, offset] of [[-9000, h], [9000, 6000 - h - d2.width]]) {
  why = refusal(() => ed.modelChange(EV.moveOpeningInView(F, snap(), d2.guid, dx, 0)));
  ok(!why && near(get(d2.guid).offset, offset) && !flagged().length, 'a door dragged ' + (dx < 0 ? 'left' : 'right') + ' past the end stops at the face', why || where(d2.guid));
}
change(d2.guid, { offset: 2500 });
const x0 = EV.viewItemsOf(F, snap()).walls.find((w) => w.guid === R.south.guid).x0;
why = refusal(() => ed.modelChange(EV.openingInView(F, snap(), { wall: R.south.guid, x: x0, y: 900, typeKey: 'win-fixed' })));
ok(!why && openings().length === 2 && !flagged().length, 'a window clicked at the very end of the wall goes in clear of the corner', why || flagged());

console.log('== Replace');
await fresh();
const L = 16 * 12 * 25.4 + h;   // the garage door's width and half a wall: inside the wall's line, over the clear run
draw([[0, 0], [L, 0], [L, 3000], [0, 3000], [0, 0]]);
const small = place({ wall: wallFrom([0, 0], [L, 0]).guid, typeKey: 'door-single', offset: 1000 });
why = refusal(() => ed.modelChange(RP.replaceOpenings([small.guid], { kind: 'door', typeKey: 'door-garage' })));
ok(why === CLEAR && get(small.guid), 'a type too wide for the clear run is refused', why || 'accepted');

console.log('== a free end takes nothing; a low wall is not in a high window\'s way');
await fresh();
draw([[0, 0], [3000, 0]]);
const free = wallFrom([0, 0], [3000, 0]);
why = refusal(() => place({ wall: free.guid, typeKey: 'door-single', offset: 0, width: 3000 }));
ok(!why, 'a door the full length of a free wall goes in', why);
await fresh();
draw([[0, 0], [3000, 0]]);
draw([[0, 0], [0, 2000]], { height: 900 });
const by = wallFrom([0, 0], [3000, 0]);
why = refusal(() => place({ wall: by.guid, typeKey: 'win-fixed', offset: 0, width: 900, height: 900, sill: 1200 }));
ok(!why, 'a window above a 900 high wall at the corner goes in', why);
let low = null;
why = refusal(() => { low = place({ wall: by.guid, typeKey: 'win-fixed', offset: 0, width: 900, height: 600, sill: 300 }); });
ok(!why && near(low.offset, h), 'one beside it stops at its face', why || low?.offset);

console.log('== design options: only a wall sure to stand beside the door takes its end');
await fresh();
draw([[0, 0], [3000, 0]]);
draw([[0, 0], [0, 2000]]);
ed.modelChange(DO.addSet('Porch', 'Without'));
ed.modelChange(DO.addOption('Porch', 'With'));
ed.modelChange(DO.assign([wallFrom([0, 0], [0, 2000]).guid], 'Porch', 'With'));
const front = wallFrom([0, 0], [3000, 0]);
let porch = null;
why = refusal(() => { porch = place({ wall: front.guid, typeKey: 'door-single', offset: 0 }); });
ok(!why && near(porch.offset, 0), 'a wall of an option that is not the primary one is not in the way', why || porch?.offset);
ed.modelChange(DO.setPrimary('Porch', 'With'));
change(porch.guid, { offset: 1000 });
why = refusal(() => change(porch.guid, { offset: 0 }));
ok(!why && near(get(porch.guid).offset, h), 'once that option is the primary, the door stops at its wall', why || where(porch.guid));

console.log('== a file that already holds a door reaching into the joining walls');
await fresh();
draw([[0, 0], [3000, 0]]);
const old = place({ wall: wallFrom([0, 0], [3000, 0]).guid, typeKey: 'door-single', offset: 0, width: 3000 });
draw([[0, 2000], [0, 0]]);
draw([[3000, 0], [3000, 2000]]);
ed = await boot(ed.save());
ok(near(get(old.guid).width, 3000) && near(get(old.guid).offset, 0) && flagged().includes(old.guid), 'it opens as it was drawn, and the Design checks name it', where(old.guid));
why = refusal(() => change(old.guid, { hand: 'b' })) || refusal(() => change(old.guid, { width: 3000, height: 2000 }));
ok(!why && get(old.guid).hand === 'b' && near(get(old.guid).width, 3000), 'its other fields still change', why);
why = refusal(() => change(old.guid, { width: 2950 }));
ok(!why && near(get(old.guid).width, 2950), 'it can be narrowed a step at a time', why);
why = refusal(() => change(old.guid, { width: 3000 }));
ok(why === CLEAR, 'but not widened into the wall again', why || 'accepted');
why = refusal(() => change(old.guid, { offset: 50 }));
ok(!why && near(get(old.guid).offset, 0), 'nor moved further into a corner', why || where(old.guid));
change(old.guid, { width: 900 });
ok(!refusal(() => change(old.guid, { offset: h })) && !flagged().length, 'once it is narrow enough it moves clear', flagged());
why = refusal(() => change(old.guid, { offset: 0 }));
ok(!why && near(get(old.guid).offset, h), 'and, clear now, it may not go back', why || where(old.guid));

console.log(`test-bimcraft-opening-clear-run: ${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);

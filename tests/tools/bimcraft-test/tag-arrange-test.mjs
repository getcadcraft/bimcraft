#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1706: tags lined up and spaced, leaders straightened, one undo step. No DOM.
 *   node tools/bimcraft-test/tag-arrange-test.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const V = (p) => JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', p)).href);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${V('manifold-3d/current/manifold.js')}, shortCircuit: true };
  if (spec === 'proj4') return { url: ${V('proj4/current/proj4.esm.min.js')}, shortCircuit: true };
  if (spec === 'three') return { url: ${V('three/current/three.module.js')}, shortCircuit: true };
  if (spec === 'delaunator') return { url: ${V('delaunator/current/index.js')}, shortCircuit: true };
  if (spec === 'robust-predicates') return { url: ${V('robust-predicates/current/index.js')}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else { fail++; console.log('FAIL ' + m, d === undefined ? '' : JSON.stringify(d)); } };
const near = (a, b, e = 0.05) => Math.abs(a - b) <= e;

const G = await load('tag-arrange.js'), { turnPt } = await load('plan-turn.js');
const at = (deg, L = 1000) => [L * Math.cos(deg * Math.PI / 180), L * Math.sin(deg * Math.PI / 180)];
// straighten: the nearest of level, upright, 45; the shortest move
for (const [from, to] of [[38, 45], [8, 0], [-8, 0], [80, 90], [130, 135], [-170, 180], [22, 0], [23, 45]]) {
  const tip = at(from), s = G.straighten([0, 0], tip), now = G.leaderAngle(s.d, tip);
  ok(near(Math.abs(now), Math.abs(to), 1e-6), 'a leader at ' + from + ' goes to ' + to, now);
  ok(near(s.d[0] * (tip[0] - s.d[0]) + s.d[1] * (tip[1] - s.d[1]), 0, 1e-6), 'the tag moved square to the new leader (the shortest way) at ' + from);
  ok(near(Math.hypot(...s.d), 1000 * Math.abs(Math.sin((from - to) * Math.PI / 180)), 1e-6), 'the length of that move at ' + from);
}
ok(Math.hypot(...G.straighten([0, 0], [500, 500]).d) === 0, 'a leader already at 45 does not move');
{ const tip = at(8), s = G.straighten([0, 0], tip, 30), now = G.leaderAngle(s.d, tip, 30); ok(near(((now % 45) + 45) % 45, 0, 1e-6) || near(((now % 45) + 45) % 45, 45, 1e-6), 'a turned plan: level and upright are the screen’s', now); }
ok(G.catchLeader([0, 0], at(3), [0, 0], 0, 100)?.deg === 0 && G.catchLeader([0, 0], at(20), [0, 0], 0, 100) === null, 'the drag catch holds within its distance only');
const box = (x, y, w = 400, h = 200) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
{
  const items = [{ key: 'a', box: box(0, 0) }, { key: 'b', box: box(900, 700) }, { key: 'c', box: box(300, 1500) }];
  for (const turn of [0, 90, 30]) {
    const m = G.alignTags(items, { side: 'left' }, turn);
    const lefts = items.map((it) => { const d = m.get(it.key) || [0, 0]; return Math.min(...it.box.map((q) => turnPt([q[0] + d[0], q[1] + d[1]], turn)[0])); });
    ok(lefts.every((v) => near(v, lefts[0], 1e-6)), 'align left is the screen’s left, turn ' + turn, lefts);
  }
  const d = G.distributeTags([...items, { key: 'd', box: box(3000, 100) }], { axis: 'h' });
  const xs = [...items, { key: 'd', box: box(3000, 100) }].map((it) => it.box[0][0] + (d.get(it.key)?.[0] || 0)).sort((p, q) => p - q);
  ok(near(xs[1] - xs[0], xs[2] - xs[1]) && near(xs[2] - xs[1], xs[3] - xs[2]), 'distribute: equal gaps', xs);
}

// ---- the one step, on a model: room tags, door marks on walls at 0, 30 and 90 degrees, a text note
const require = createRequire(path.join(ROOT, 'tools/bimcraft-test/package.json'));
void require;
const own = path.join(APP, 'ifc/api.js'), WebIFC = await import(pathToFileURL(fs.existsSync(own) ? own : path.join(ROOT, 'lib/ifc/api.js')).href);
const { IfcModel } = await load('ifc-model.js'), { IfcEditor } = await load('ifc-edit.js'), { ModelWriter } = await load('model-write.js');
const OPS = await load('model-ops.js'), N = await load('new-model.js'), SP = await load('spaces-ops.js'), RB = await load('room-bounds.js'), PA = await load('plan-annos.js'), PM = await load('plan-marks.js'), TO = await load('tag-arrange-ops.js'), MW = await load('model-walls.js');
const quiet = async (fn) => { const k = [console.log, console.warn, console.error]; console.log = console.warn = console.error = () => {}; try { return await fn(); } finally { [console.log, console.warn, console.error] = k; } };
const text = N.newBuilding({ name: 'Tags', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 't.ifc', now: new Date('2026-12-25T12:00:00Z') });
const eng = await quiet(() => IfcModel.create(WebIFC, null));
await quiet(() => eng.load(new TextEncoder().encode(text)));
const ed = new IfcEditor(WebIFC, eng), W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const L1 = OPS.snapshotModel(ed).levels[0];
const c30 = Math.cos(Math.PI / 6), s30 = 0.5;
ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 5000] }, { a: [6000, 5000], b: [0, 5000] }, { a: [0, 5000], b: [0, 0] }], typeKey: 'int-2x4' }));
ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [8000, 0], b: [8000 + 4000 * c30, 4000 * s30] }], typeKey: 'int-2x4' }));
const walls = MW.readWalls(W());
for (const w of [walls[0], walls[1], walls[4]]) ed.modelChange(OPS.placeOpening({ wall: w.guid, typeKey: 'door-single', offset: 1000, width: 900 }));
const snap = OPS.snapshotModel(ed);
const room = snap.derived.spaces[0];
ok(!!room, 'the four walls make a room');
ed.modelChange(SP.placeTags([{ target: room.guid, offset: [300, 200], paper: 2.5 }]));
const view = 'plan:' + L1.guid;
ed.modelChange(PA.savePlanAnnos(snap.openings.map((o, i) => ({ kind: 'mark', view, level: L1.guid, of: 'door', ref: PM.markRef('door', o.guid), src: 'mark', shape: 'circle', offset: [100 * i, -500], leader: true }))));
ed.modelChange(PA.savePlanAnno({ kind: 'text', view, level: L1.guid, p: [2000, 7000], text: 'A note', rot: 0 }));
const ctx = () => PA.planContext(W(), L1.id);
const places = () => PA.readPlanAnnos(W()).map((d) => ({ guid: d.guid, kind: d.kind, p: d.kind === 'text' ? d.p : PM.placeAt(PM.markFrame(d, ctx()), d.offset) }));
const before = places(), tag0 = RB.readTags(W())[0];
const marks = before.filter((x) => x.kind === 'mark');
ok(marks.length === 3, 'three door marks', marks.length);
const line = 3000, n0 = ed.changes.length;
ed.modelChange(TO.tagsOp([...marks.map((m) => ({ store: 'anno', guid: m.guid, at: [m.p[0], line] })), { store: 'anno', guid: before.find((x) => x.kind === 'text').guid, by: [50, -20] }, { store: 'tag', guid: tag0.guid, by: [-100, 40] }]));
ok(ed.changes.length === n0 + 1, 'marks, a note and a room tag: one undo step');
const after = places(), tag1 = RB.readTags(W())[0];
ok(after.filter((x) => x.kind === 'mark').every((m) => near(m.p[1], line, 0.02)), 'door marks on walls at 0, 30 and 90 degrees stand on one line', after.map((x) => x.p));
ok(after.filter((x) => x.kind === 'mark').every((m) => near(m.p[0], marks.find((q) => q.guid === m.guid).p[0], 0.02)), 'and did not move along it');
ok(near(after.find((x) => x.kind === 'text').p[0], 2050) && near(after.find((x) => x.kind === 'text').p[1], 6980), 'the note moved');
ok(near(tag1.offset[0], 200) && near(tag1.offset[1], 240) && tag1.auto === false, 'the room tag moved and counts as moved by hand', tag1.offset);
ed.undo();
ok(places().every((x) => { const b = before.find((q) => q.guid === x.guid); return near(x.p[0], b.p[0], 0.02) && near(x.p[1], b.p[1], 0.02); }) && near(RB.readTags(W())[0].offset[0], 300), 'one undo puts all of them back');
ed.redo();
ok(near(RB.readTags(W())[0].offset[0], 200), 'redo moves them again');
// a leader is not dropped by an offset of exactly [0, 0]
ed.modelChange(TO.tagsOp([{ store: 'tag', guid: tag0.guid, by: [100, 100], leader: [500, 500] }]));
ed.modelChange(TO.tagsOp([{ store: 'tag', guid: tag0.guid, at: null, by: [-RB.readTags(W())[0].offset[0], -RB.readTags(W())[0].offset[1]] }]));
const z = RB.readTags(W())[0];
ok(near(z.offset[0], 0) && near(z.offset[1], 0) && z.leader && near(z.leader[0], 500), 'back on the label point: the leader stays', z);

console.log('tag-arrange: ' + pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

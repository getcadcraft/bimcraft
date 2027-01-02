#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-update.mjs — building again from the same drawing (mep/from2d.js readBuilt, matchBuilt, buildFrom2d):
 * what the drawing changed is updated in place, the rest is left as it is, nothing is doubled or removed. On a new building.
 *   node bin/test-bimcraft-from2d-update.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const { default: EN } = await import(pathToFileURL(path.join(APP, 'lang/en.json')).href, { with: { type: 'json' } });
(await imp('i18n.js')).init({ strings: EN });
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const EQ = await imp('mep/equipment.js');
const M = await imp('mep-model.js');
const F2 = await imp('mep/from2d.js');

const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'U', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'u.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const [level, above] = OPS.snapshotModel(ed).levels.map((l) => l.guid);

// a boiler, a radiator and one heating pipe joined to both, as a drawing gives them, and two pieces that nothing here touches
const drawing = ({ radX = 3000, ref = 'Maker 22-600', radiator = true } = {}) => [
  { type: 'insert', handle: '2A', x: 0, y: 0, rot: 0, mep: { role: 'equip', uid: 'B1', eq: 'boiler', p: { a: 440, b: 340 }, svc: 'HF' } },
  ...(radiator ? [{ type: 'insert', handle: '2B', x: radX, y: 2000, rot: 0, mep: { role: 'equip', uid: 'R1', eq: 'radiator', p: { a: 1200, b: 120 }, svc: 'HF', ref } }] : []),
  { type: 'poly', pts: [[0, 0], [0, 1000], [radX - 900, 1000], [radX - 900, 2000], [radX - 600, 2000]], mep: { role: 'cl', r: 'P1', k: 'pipe', mode: 'single', svc: 'HF', size: 'DN20', ends: [{ eq: 'B1', port: 'flow' }, { eq: 'R1', port: 'flow' }] } },
  { type: 'insert', handle: '2C', x: 0, y: 5000, rot: 0, mep: { role: 'equip', uid: 'T1', eq: 'tank', p: { a: 600 }, svc: 'HF' } },
  { type: 'insert', handle: '2D', x: 2000, y: 5000, rot: 0, mep: { role: 'equip', uid: 'F1', eq: 'fancoil', p: { a: 900, b: 600 }, svc: 'HF' } },
];
const matched = (d, name = 'plan.dxf', on = level, update) => F2.matchBuilt(F2.planFrom2d(d), F2.readBuilt(writer(), on), name, update);
const build = (plan, on = level) => ed.modelChange(F2.buildFrom2d(plan, on, 'plan.dxf'), { label: 'build' });
const equipment = () => EQ.readEquipment(writer()), runs = () => M.readRuns(writer());
const of = (kind) => equipment().find((e) => e.kind === kind);
const refOf = (kind) => { const w = writer(); return w.readPset(EQ.readEquipment(w).find((e) => e.kind === kind).id, 'Pset_ManufacturerTypeInformation')?.ModelReference; };
const changes = (p) => { const { others, known, held, loose, ...n } = p.changes; return n; };

let p = matched(drawing());
assert.deepEqual(changes(p), { place: 5, update: 0, same: 0, gone: 0 }, 'first build: everything is new');
build(p);
assert.equal(equipment().length, 4); assert.equal(runs().length, 1);
const ids = () => [of('boiler').guid, of('radiator').guid, runs()[0].guid];
const first = ids();
assert.deepEqual(runs()[0].ends.map((e) => e?.eq), [first[0], first[1]], 'the run is joined to both');

p = matched(drawing());
assert.deepEqual(changes(p), { place: 0, update: 0, same: 5, gone: 0 }, 'the same drawing again: nothing to do');

// what is done in the model stays while the drawing says the same
ed.modelChange(EQ.changeEquipment(first[0], { x: -250 }), { label: 'move in the model' });
ed.modelChange(M.changeRun(first[2], { insulation: 13 }), { label: 'insulate' });
p = matched(drawing());
assert.deepEqual(changes(p), { place: 0, update: 0, same: 5, gone: 0 });

// the radiator moved 1 m in the drawing: it and its pipe are updated in place
p = matched(drawing({ radX: 4000 }));
assert.deepEqual(changes(p), { place: 0, update: 2, same: 3, gone: 0 }, 'the radiator and the pipe');
assert.equal(p.changes.known, true, 'most of the drawing is as it was: the same drawing');
build(p);
assert.equal(equipment().length, 4, 'not doubled'); assert.equal(runs().length, 1);
assert.deepEqual(ids(), first, 'the same elements');
assert.equal(of('radiator').x, 4000);
assert.equal(of('boiler').x, -250, 'the boiler moved in the model stays where it was put');
assert.equal(runs()[0].insulation, 13, 'the pipe keeps its insulation');
assert.deepEqual(runs()[0].ends.map((e) => e?.eq), [first[0], first[1]], 'and stays joined');
assert.ok(runs()[0].points.some((q) => q[0] > 3000), 'and reaches the new place');
ed.undo();
assert.equal(of('radiator').x, 3000, 'one Undo takes the whole update back');
ed.redo();
assert.equal(of('radiator').x, 4000);
assert.deepEqual(changes(matched(drawing({ radX: 4000 }))), { place: 0, update: 0, same: 5, gone: 0 }, 'and it is up to date');

// a changed product reference
p = matched(drawing({ radX: 4000, ref: 'Maker 33-600' }));
assert.equal(p.changes.update, 1);
build(p);
assert.equal(refOf('radiator'), 'Maker 33-600');

// taken out of the drawing: left in the model, and said
p = matched(drawing({ radX: 4000, radiator: false }));
assert.equal(p.changes.gone, 1);
assert.equal(p.equipment.length, 3);

// deleted in the model: placed again, and the pipe joined to it
ed.modelChange(EQ.removeEquipment([first[1]]), { label: 'delete' });
p = matched(drawing({ radX: 4000, ref: 'Maker 33-600' }));
assert.deepEqual(changes(p), { place: 1, update: 1, same: 3, gone: 0 });
build(p);
assert.equal(equipment().length, 4); assert.equal(runs().length, 1);
assert.equal(runs()[0].ends[1]?.eq, of('radiator').guid);

// another drawing, or another level: its own pieces
p = matched(drawing(), 'other.dxf');
assert.deepEqual([p.changes.place, p.changes.others], [5, ['plan.dxf']]);
assert.equal(matched(drawing(), 'plan.dxf', above).changes.place, 5);

// by object handle where the records have no id (a block of the person's own), and only by a handle the file really gives
const bare = (x, handle) => [{ type: 'insert', handle, x, y: 0, rot: 0, mep: { role: 'equip', eq: 'radiator', p: { a: 1000, b: 100 }, svc: 'HF' } }];
build(matched(bare(0, '3C'), 'plan.dxf', above), above);
// its one piece moved: nothing shows that it is the same drawing, so the person says so
assert.equal(matched(bare(500, '3C'), 'plan.dxf', above).changes.place, 1);
assert.deepEqual(changes(matched(bare(500, '3C'), 'plan.dxf', above, true)), { place: 0, update: 1, same: 0, gone: 0 });
assert.equal(matched(bare(500, '3D'), 'plan.dxf', above, true).changes.place, 1);
const model = (handle) => ({ blocks: [{ name: '*Model_Space', entities: [{ type: 'INSERT', handle, insert: { x: 0, y: 0 }, rotation: 0, mep: bare(0)[0].mep }] }] });
assert.equal(F2.entitiesFromModel(model('2F'))[0].handle, '2F');
assert.equal(F2.entitiesFromModel(model('DXF7'))[0].handle, undefined, 'a DXF without handles (R12): the reader\'s own numbering is not one');
console.log('from2d update: all checks passed');

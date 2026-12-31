#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-values.mjs — what building again from a drawing (mep/from2d.js) may write: a value set in the model is
 * overwritten only when the drawing itself changed that value (never by a default); what the drawing changes or takes out is seen; and
 * a run joined by hand to one the drawing moves is counted. On a new building.
 *   node bin/test-bimcraft-from2d-values.mjs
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
const { renameElement } = await imp('rename-ops.js');

const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'V', levels: N.stackLevels(40, 3000, (i) => 'Level ' + (i + 1)), fileName: 'v.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const levels = OPS.snapshotModel(ed).levels.map((l) => l.guid);
let next = 0;
const level = () => levels[next++];   // a level of its own for each check

const radiator = (x, { length = 1200, ref, tag, z, y = 0 } = {}) => ({ type: 'insert', handle: '2A', x, y, rot: 0, mep: { role: 'equip', eq: 'radiator', p: { a: length, b: 100 }, svc: 'HF', ...(ref ? { ref } : {}), ...(tag ? { tag } : {}), ...(z !== undefined ? { z } : {}) } });
const pipe = (pts, { svc = 'HF', size = 'DN20', z, r = '1' } = {}) => ({ type: 'poly', pts, mep: { role: 'cl', r, k: 'pipe', mode: 'single', svc, size, ...(z !== undefined ? { z } : {}) } });
const duct = (pts, size) => ({ type: 'poly', pts, mep: { role: 'cl', r: 'd', k: 'duct', mode: 'single', svc: 'SA', size } });
const still = pipe([[0, 5000], [3000, 5000]], { r: '9' });   // a piece no revision touches: the drawing is still the same one

const matched = (d, on, opts) => F2.matchBuilt(F2.planFrom2d(d, opts), F2.readBuilt(writer(), on), 'plan.dxf', true);
const build = (d, on, opts) => { const p = matched(d, on, opts); ed.modelChange(F2.buildFrom2d(p, on, 'plan.dxf'), { label: 'build' }); return p; };
const model = (op) => ed.modelChange(op, { label: 'in the model' });
const onLevel = (list, guid) => { const w = writer(), s = w.byGuid(guid); return list(w).filter((x) => x.storey === s); };
const runs = (on) => onLevel(M.readRuns, on), equipment = (on) => onLevel(EQ.readEquipment, on);
const run = (on, r = '1') => { const w = writer(); return runs(on).find((x) => w.readPset(x.id, F2.FROM_PSET)?.Run === r); };
const ref = (on) => { const w = writer(); return w.readPset(equipment(on)[0].id, 'Pset_ManufacturerTypeInformation')?.ModelReference; };
const ends = (r) => [r.points[0], r.points[r.points.length - 1]].map((q) => q.map(Math.round));

const failed = [];
async function check(name, fn) { try { await fn(); console.log('  ok    ' + name); } catch (e) { failed.push(name); console.log('  FAIL  ' + name + '\n' + e.message); } }

await check('material and class set in the model stay when the drawing lengthens the pipe', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { mat: 'copper', cls: 'L', size: '3/4', insulation: 25 }));
  const p = build([pipe([[0, 0], [7000, 0]]), still], on);
  assert.equal(p.changes.update, 1);
  const r = run(on);
  assert.deepEqual([r.mat, r.cls, r.size, r.insulation, ends(r)[1]], ['copper', 'L', '3/4', 25, [7000, 0, 300]]);
});

await check('a new size in the drawing is taken from the material the pipe has in the model', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { mat: 'copper', cls: 'K', size: '3/4' }));
  build([pipe([[0, 0], [6000, 0]], { size: 'DN25' }), still], on);
  assert.deepEqual([run(on).mat, run(on).cls, run(on).size], ['copper', 'K', '1']);
  model(M.changeRun(run(on).guid, { size: '1-1/4' }));
  build([pipe([[0, 0], [7000, 0]], { size: '1"' }), still], on);
  assert.deepEqual([run(on).size, ends(run(on))[1]], ['1-1/4', [7000, 0, 300]], 'the same size written another way is no change');
});

await check('a size the pipe\'s material in the model is not made in leaves the pipe as it is, and says so', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { mat: 'pex', cls: 'SDR9', size: '3/4' }));
  const p = build([pipe([[0, 0], [6000, 0]], { size: 'DN100' }), still], on);
  assert.deepEqual([p.changes.update, p.changes.held], [0, 1]);
  assert.deepEqual([run(on).mat, run(on).size], ['pex', '3/4']);
});

await check('another default height in the dialog moves nothing built before', () => {
  const on = level();
  const d = (to) => [radiator(8000), pipe([[0, 0], [to, 0]]), still];
  build(d(6000), on);
  assert.equal(matched(d(6000), on, { zPipe: 500 }).changes.update, 0, 'only the default changed');
  build(d(7000), on, { zPipe: 500 });
  assert.deepEqual(ends(run(on)), [[0, 0, 300], [7000, 0, 300]]);
});

await check('a height set in the model stays while the drawing gives none; a height the drawing gives is taken', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { points: [[0, 0, 900], [6000, 0, 900]] }));
  build([pipe([[0, 0], [7000, 0]]), still], on);
  assert.deepEqual(ends(run(on)), [[0, 0, 900], [7000, 0, 900]]);
  build([pipe([[0, 0], [7000, 0]], { z: 1200 }), still], on);
  assert.deepEqual(ends(run(on)), [[0, 0, 1200], [7000, 0, 1200]]);
});

await check('the route set in the model stays when the drawing changes only the pipe\'s size', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { points: [[0, 800, 300], [6000, 800, 300]] }));
  build([pipe([[0, 0], [6000, 0]], { size: 'DN25' }), still], on);
  assert.deepEqual([ends(run(on)), run(on).size], [[[0, 800, 300], [6000, 800, 300]], '1']);
});

await check('equipment resized under an unchanged path: the route is as a fresh build; one edited in the model keeps its corners', () => {
  const drawing = (length) => [radiator(0, { length }), pipe([[600, 0], [600, 2000], [5000, 2000]]), still];
  const fresh = level();
  build(drawing(1600), fresh);
  const built = level();
  build(drawing(1200), built);
  build(drawing(1600), built);
  assert.deepEqual(run(built).points.map((q) => q.map(Math.round)), run(fresh).points.map((q) => q.map(Math.round)));
  const edited = level();
  build(drawing(1200), edited);
  const pts = run(edited).points.map((q) => (Math.round(q[1]) === 2000 ? [q[0], 2500, q[2]] : q));
  model(M.changeRun(run(edited).guid, { points: pts }));
  build(drawing(1600), edited);
  const after = run(edited);
  assert.ok(after.ends[0], 'still joined');
  assert.deepEqual(ends(after)[1], [5000, 2500, 300], 'the far end stays where the model has it');
});

await check('a run joined to other equipment in the model is left as it is when the drawing lengthens it', () => {
  const on = level();
  build([pipe([[600, 0], [5000, 0]]), still], on);
  model(EQ.placeEquipment({ storey: on, kind: 'radiator', values: { ...EQ.equipmentDefaults('radiator') }, x: 0, y: 0, z: 150, rot: 0 }));
  const eq = equipment(on)[0], port = EQ.portsAt(eq).find((p) => p.kind === 'pipe');
  model(M.changeRun(run(on).guid, { ends: [{ eq: eq.guid, port: port.name }, null], points: [port.at, ...run(on).points] }));
  const was = ends(run(on));
  const p = build([pipe([[600, 0], [6000, 0]]), still], on);
  assert.deepEqual([p.changes.update, p.changes.held], [0, 1]);
  assert.deepEqual([run(on).ends[0]?.eq, ends(run(on))], [eq.guid, was]);
});

await check('a duct\'s height set in the model stays when the drawing changes its width', () => {
  const on = level();
  build([duct([[0, 0], [6000, 0]], '300x200'), still], on);
  model(M.changeRun(run(on, 'd').guid, { h: 250 }));
  build([duct([[0, 0], [6000, 0]], '400x200'), still], on);
  assert.deepEqual([run(on, 'd').w, run(on, 'd').h], [400, 250]);
});

await check('equipment: values, reference, tag and height set in the model stay when the drawing moves it', () => {
  const on = level();
  build([radiator(0, { ref: 'Maker 22', tag: 'R-1' }), still], on);
  model(EQ.changeEquipment(equipment(on)[0].guid, { z: 600, tag: 'MINE', values: { length: 1500 } }));
  model(OPS.op((w) => { w.upsertPset(equipment(on)[0].id, 'Pset_ManufacturerTypeInformation', [['ModelReference', 'IFCLABEL', 'Chosen 33']]); return { id: null, ids: [] }; }));
  const p = build([radiator(1000, { ref: 'Maker 22', tag: 'R-1' }), still], on);
  assert.equal(p.changes.update, 1);
  const e = equipment(on)[0];
  assert.deepEqual([e.x, e.z, e.values.length, e.tag, ref(on)], [1000, 600, 1500, 'MINE', 'Chosen 33']);
});

await check('equipment: a move made in the model stays when the drawing changes only the size', () => {
  const on = level();
  build([radiator(0), still], on);
  model(EQ.changeEquipment(equipment(on)[0].guid, { x: -250 }));
  build([radiator(0, { length: 1400 }), still], on);
  assert.deepEqual([equipment(on)[0].x, equipment(on)[0].values.length], [-250, 1400]);
});

await check('flow to return is seen and nothing else (HF to HR, CHF to CHR)', () => {
  for (const [flow, back] of [['HF', 'HR'], ['CHF', 'CHR']]) {
    const on = level();
    build([pipe([[0, 0], [6000, 0]], { svc: flow }), still], on);
    assert.equal(run(on).leg, 'flow');
    model(M.changeRun(run(on).guid, { insulation: 19 }));
    const p = build([pipe([[0, 0], [6000, 0]], { svc: back }), still], on);
    assert.equal(p.changes.update, 1, flow + ' to ' + back);
    assert.deepEqual([run(on).leg, run(on).insulation], ['return', 19]);
    assert.equal(matched([pipe([[0, 0], [6000, 0]], { svc: back }), still], on).changes.update, 0, 'and then up to date');
  }
});

await check('a reference and a tag taken out of the drawing are taken off the part', () => {
  const on = level();
  build([radiator(0, { ref: 'Maker 30kW', tag: 'B-01' }), still], on);
  const p = build([radiator(0), still], on);
  assert.equal(p.changes.update, 1);
  assert.deepEqual([equipment(on)[0].tag, ref(on)], ['', undefined]);
  assert.equal(matched([radiator(0), still], on).changes.update, 0);
});

await check('taken out of the drawing but since changed in the model: kept, and not counted as updated', () => {
  const on = level();
  build([radiator(0, { tag: 'B-01' }), still], on);
  model(EQ.changeEquipment(equipment(on)[0].guid, { tag: 'MINE' }));
  assert.equal(matched([radiator(0), still], on).changes.update, 0);
});

await check('a branch drawn in the model on a pipe the drawing moves is counted as left unconnected', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  const storey = on;
  model(M.placeRun({ ...M.runDefaults('pipe', 'hhw'), storey, points: [[3000, 2000, 300], [3000, 0, 300]] }));
  assert.equal(matched([pipe([[0, 0], [7000, 0]]), still], on).changes.loose, 0, 'lengthened: the branch is still on it');
  const p = matched([pipe([[0, -600], [6000, -600]]), still], on);
  assert.equal(p.changes.loose, 1, 'said before building');
  assert.equal(ed.modelChange(F2.buildFrom2d(p, on, 'plan.dxf'), { label: 'build' }).left, 1, 'and as the model then is');
});

// an air handler's supply to a ceiling diffuser: a duct fixed at both ends, on no level leg as first built
const unit = { type: 'insert', handle: '4A', x: 0, y: 0, rot: 0, mep: { role: 'equip', uid: 'A1', eq: 'ahu', p: { a: 2400, b: 1200 }, svc: 'SA' } };
const outlet = { type: 'insert', handle: '4B', x: 8000, y: 3000, rot: 0, mep: { role: 'equip', uid: 'D1', eq: 'diffuser_round', p: { a: 600 }, svc: 'SA' } };
const fixedTo = (o, ...to) => ({ ...o, mep: { ...o.mep, ends: to } });
const supply = (path) => [unit, outlet, fixedTo(duct(path, '300'), { eq: 'A1', port: 'air out' }, { eq: 'D1', port: 'neck' }), still];
// a radiator and the pipe drawn from its flow port
const known = (o) => ({ ...o, mep: { ...o.mep, uid: 'R1' } });
const joined = (to, { x = 0, z, more = [] } = {}) => [known(radiator(x, { z })), ...more, fixedTo(pipe([[600, 0], [to, 0]]), { eq: 'R1', port: 'flow' }, null), still];
const points = (r) => r.points.map((q) => q.map(Math.round));
const nameOf = (guid) => { const w = writer(); return w.api.GetLine(w.mid, w.byGuid(guid) ?? w.productByGuid(guid), false).Name?.value; };

await check('a duct fixed at both ends keeps its height when the drawing routes it elsewhere', () => {
  const path = [[1250, 0], [7000, 0], [7000, 1000], [8000, 1000], [8000, 3000]];
  const fresh = level();
  build(supply(path), fresh);
  const on = level();
  build(supply([[1250, 0], [8000, 0], [8000, 3000]]), on);
  build(supply(path), on);
  assert.deepEqual(points(run(on, 'd')), points(run(fresh, 'd')));
});

await check('a height set in the model stays when the drawing\'s own height is the same as before', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]], { z: 1200 }), still], on);
  model(M.changeRun(run(on).guid, { points: [[0, 0, 2400], [6000, 0, 2400]] }));
  build([pipe([[0, 0], [7000, 0]], { z: 1200 }), still], on);
  assert.deepEqual(ends(run(on)), [[0, 0, 2400], [7000, 0, 2400]]);
  build([pipe([[0, 0], [7000, 0]], { z: 1500 }), still], on);
  assert.deepEqual(ends(run(on)), [[0, 0, 1500], [7000, 0, 1500]], 'a new height in the drawing is taken');
});

await check('a rise or a drop added in the model is not flattened by a new route: the run is left and counted', () => {
  // a step, a riser at an end, and a sloped leg drawn to a higher point
  for (const own of [[[0, 0, 300], [3000, 0, 300], [3000, 0, 1500], [6000, 0, 1500]], [[0, 0, 300], [6000, 0, 300], [6000, 0, 1500]], [[0, 0, 300], [3000, 0, 300], [6000, 0, 1500]]]) {
    const on = level();
    build([pipe([[0, 0], [6000, 0]]), still], on);
    model(M.changeRun(run(on).guid, { points: own }));
    const p = build([pipe([[0, 0], [7000, 0]]), still], on);
    assert.deepEqual([p.changes.update, p.changes.held], [0, 1]);
    assert.deepEqual(points(run(on)), own);
  }
});

await check('a run renamed in the model keeps its name; an unnamed one is named for its new size', () => {
  const on = level();
  const two = (to, size) => [pipe([[0, 0], [to, 0]], { size }), pipe([[0, 2000], [to, 2000]], { r: '2', size }), still];
  build(two(6000, 'DN20'), on);
  model(renameElement(run(on).guid, 'Primary flow'));
  const was = nameOf(run(on, '2').guid);
  build(two(7000, 'DN25'), on);
  assert.equal(nameOf(run(on).guid), 'Primary flow');
  assert.notEqual(nameOf(run(on, '2').guid), was);
  ed.undo(); ed.redo();
  assert.equal(nameOf(run(on).guid), 'Primary flow', 'and after Redo');
});

await check('equipment replaced by another kind in the model is not placed again, and its pipe stays on it', () => {
  const on = level();
  build(joined(5000), on);
  const guid = equipment(on)[0].guid;
  model(EQ.changeEquipment(guid, { kind: 'pump', values: {} }));
  const p = build(joined(6000), on);
  assert.deepEqual([p.changes.place, p.changes.gone], [0, 0]);
  assert.deepEqual(equipment(on).map((e) => [e.kind, e.guid]), [['pump', guid]]);
  assert.equal(run(on).ends[0]?.eq, guid);
  const q = build(joined(6000, { x: 500 }), on);
  assert.deepEqual([q.changes.held, equipment(on)[0].kind, equipment(on)[0].x], [1, 'pump', 0], 'moved in the drawing: left, and counted');
});

await check('a pipe joined by hand to other equipment stays on it when the drawing\'s own is placed again', () => {
  const on = level();
  build(joined(5000), on);
  model(EQ.removeEquipment([equipment(on)[0].guid]));
  model(EQ.placeEquipment({ storey: on, kind: 'radiator', values: { ...EQ.equipmentDefaults('radiator') }, x: 0, y: 0, z: 150, rot: 0 }));
  const own = equipment(on)[0].guid;
  model(M.changeRun(run(on).guid, { ends: [{ eq: own, port: 'flow' }, null] }));
  build(joined(6000), on);
  assert.equal(run(on).ends[0]?.eq, own);
});

await check('a duct shape set in the model is not replaced when the drawing changes its size', () => {
  const on = level();
  build([duct([[0, 0], [6000, 0]], '300'), still], on);
  model(M.changeRun(run(on, 'd').guid, { shape: 'rect', w: 400, h: 150 }));
  const p = build([duct([[0, 0], [6000, 0]], '350'), still], on);
  assert.deepEqual([p.changes.update, p.changes.held], [0, 1]);
  assert.deepEqual([run(on, 'd').shape, run(on, 'd').w, run(on, 'd').h], ['rect', 400, 150]);
});

await check('instruments and field welds stay where they are when the drawing lengthens the pipe at its start', () => {
  const on = level();
  build([pipe([[0, 0], [6000, 0]]), still], on);
  model(M.changeRun(run(on).guid, { instruments: [{ s: 1500, tag: 'TI-1', kind: 'TI', loc: 'field' }], fieldWelds: [3000] }));
  build([pipe([[-2000, 0], [6000, 0]]), still], on);
  const r = run(on), x = (s) => Math.round(r.points[0][0] + s);
  assert.deepEqual([r.instruments.map((v) => x(v.s)), r.fieldWelds.map(x)], [[1500], [3000]]);
});

await check('an object copied in the drawing, with the same record id, does not rewire the run joined to the first', () => {
  const on = level();
  build(joined(5000), on);
  model(M.changeRun(run(on).guid, { ends: [null, null], points: [[900, 700, 300], [5000, 700, 300]] }));
  const copy = { ...known(radiator(0, { y: 4000 })), handle: '2F' };
  const p = build(joined(5000, { more: [copy] }), on);
  assert.deepEqual([p.changes.place, p.changes.update], [1, 0]);
  assert.deepEqual([points(run(on)), run(on).ends], [[[900, 700, 300], [5000, 700, 300]], [null, null]]);
});

await check('a branch left behind by a run that only follows its moved equipment is counted', () => {
  const on = level(), low = -260;   // the radiator's flow port is then at the pipe's own height
  build(joined(6000, { z: low }), on);
  const port = run(on).points[0];
  model(M.changeRun(run(on).guid, { points: [port, [2500, port[1], 300], [2500, 1500, 300], [6000, 1500, 300]] }));
  model(M.placeRun({ ...M.runDefaults('pipe', 'hhw'), storey: on, points: [[-400, 2000, 300], [-400, port[1], 300]] }));
  const p = matched(joined(6000, { x: 600, z: low }), on);
  assert.equal(p.changes.held, 0);
  assert.equal(ed.modelChange(F2.buildFrom2d(p, on, 'plan.dxf'), { label: 'build' }).left, 1);
});

await check('a maker and a model typed on a piece stay when the drawing moves and resizes it', () => {
  const on = level(), typed = () => { const w = writer(), s = w.readPset(equipment(on)[0].id, 'CadCraft_Equipment'); return [s.Maker, s.Model]; };
  build([radiator(0), still], on);
  model(OPS.op((w) => { w.upsertPset(equipment(on)[0].id, 'CadCraft_Equipment', [['Maker', 'IFCLABEL', 'Acme'], ['Model', 'IFCLABEL', 'R22']]); return { id: null, ids: [] }; }));
  build([radiator(800, { length: 1400 }), still], on);
  assert.deepEqual([equipment(on)[0].x, ...typed()], [800, 'Acme', 'R22']);
});

await check('a damper set in the model stays when the update routes its duct again to follow the equipment', () => {
  const to = (x, y) => [unit, { ...outlet, x, y }, supply([[1250, 0], [8000, 0], [8000, 3000]])[2], still];   // only the diffuser moves
  const on = level(), air = () => runs(on).find((r) => r.kind === 'duct');
  build(to(8000, 3000), on);
  model(M.changeRun(air().guid, { points: [air().points[0], [8500, -500, air().points[1][2]], air().points[2]] }));
  model(M.addValve(air().guid, M.runLength(air()) * 0.75, 'damper-volume'));
  // the revision also draws a second duct with a damper of its own, which does not stand for the lost one
  const own = duct([[0, 9000], [4000, 9000]], '200');
  const second = [{ ...own, mep: { ...own.mep, r: 'e' } }, { type: 'insert', handle: '7D', x: 2000, y: 9000, rot: 0, mep: { role: 'sym', sym: 'damper', r: 'e' } }];
  assert.equal(build([...to(2000, 200), ...second], on).changes.held, 0);
  assert.equal(runs(on).filter((r) => r.kind === 'duct').flatMap((r) => r.valves).length, 2);
  assert.deepEqual([equipment(on).find((e) => e.kind === 'diffuser_round').x, air().valves.map((v) => v.kind)], [2000, ['damper-volume']]);
});

assert.deepEqual(failed, [], failed.length + ' checks failed');
console.log('from2d values: all checks passed');

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-cut.mjs — building again from a drawing (mep/from2d.js) after the model has changed what a built run is made
 * of: cut by a pump, a fan, a unit or a reducer, joined to a part the drawing does not give, or given more corners. No piece of
 * it is routed again or written in part; it is counted as not updated, and every later build says so again. No new run is placed to
 * equipment left for it, or over what is left of it. On a new building.
 *   node bin/test-bimcraft-from2d-cut.mjs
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
const { inlineOnRun } = await imp('mep/place-inline.js');
const { splitRun, elbowPoints } = await imp('mep/catalog.js');
const { chainOps } = await imp('mep/hvac.js');

const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'C', levels: N.stackLevels(32, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const levels = OPS.snapshotModel(ed).levels.map((l) => l.guid);
let next = 0;
const level = () => levels[next++];   // a level of its own for each check

const pipe = (pts, { svc = 'HF', size = 'DN20', r = '1', ends } = {}) => ({ type: 'poly', pts, mep: { role: 'cl', r, k: 'pipe', mode: 'single', svc, size, ...(ends ? { ends } : {}) } });
const duct = (pts, size) => ({ type: 'poly', pts, mep: { role: 'cl', r: 'd', k: 'duct', mode: 'single', svc: 'SA', size } });
const radiator = (x, { tag, y = 0 } = {}) => ({ type: 'insert', handle: '2A', x, y, rot: 0, mep: { role: 'equip', uid: 'R1', eq: 'radiator', p: { a: 1200, b: 100 }, svc: 'HF', ...(tag ? { tag } : {}) } });
const still = pipe([[0, 5000], [3000, 5000]], { r: '9' });   // a piece no revision touches: the drawing is still the same one

const matched = (d, on) => F2.matchBuilt(F2.planFrom2d(d), F2.readBuilt(writer(), on), 'plan.dxf', true);
const build = (d, on) => { const p = matched(d, on); const r = ed.modelChange(F2.buildFrom2d(p, on, 'plan.dxf'), { label: 'build' }); return { ...p, left: r?.left }; };
const model = (op) => ed.modelChange(op, { label: 'in the model' });
const onLevel = (list, guid) => { const w = writer(), s = w.byGuid(guid); return list(w).filter((x) => x.storey === s); };
const runs = (on) => onLevel(M.readRuns, on), equipment = (on) => onLevel(EQ.readEquipment, on);
const run = (on, r = '1') => { const w = writer(); return runs(on).find((x) => w.readPset(x.id, F2.FROM_PSET)?.Run === r); };
const round = (q) => q.map((v) => Math.round(v));
/** Every run and piece of equipment on a level, as it is. */
const seen = (on) => ({
  runs: runs(on).map((r) => [r.guid, r.points.map(round), r.ends, r.system, r.leg, r.size, r.shape, Math.round(r.w), Math.round(r.h), r.valves.map((v) => [v.kind, Math.round(v.s)])]).sort(),
  equipment: equipment(on).map((e) => [e.guid, Math.round(e.x), Math.round(e.y), e.tag]).sort(),
});
const cut = (on, s, kind = 'pump', guid = run(on, kind === 'fan' ? 'd' : '1').guid) => { const made = inlineOnRun(writer(), { run: guid, s, kind, values: {} }); model(made.op); return made; };
/** A reducer put on a run, as the catalog does it: the run keeps the first part and a new run is the rest. */
const reduce = (on, s, to) => {
  const r = run(on), c = splitRun(r, s);
  model(chainOps([M.changeRun(r.guid, c.a), M.placeRun({ storey: on, kind: r.kind, system: r.system, mat: r.mat, cls: r.cls, size: to, slope: r.slope, ...c.b })]));
};
const counts = (p) => [p.changes.update, p.changes.held, p.changes.loose];
/** The revision is left out, everything stays, and the next build says the same. */
function left(d, on, held = 1) {
  const before = seen(on);
  const first = build(d, on);
  assert.deepEqual(counts(first), [0, held, 0], 'not updated, and counted');
  assert.equal(first.left, 0);
  assert.deepEqual(seen(on), before, 'every piece as it was');
  assert.deepEqual(counts(matched(d, on)), [0, held, 0], 'and said again');
}

const failed = [];
async function check(name, fn) { try { await fn(); console.log('  ok    ' + name); } catch (e) { failed.push(name); console.log('  FAIL  ' + name + '\n' + e.message); } }

const straight = [pipe([[0, -1500], [6000, -1500]]), still];

await check('a pipe cut by a pump is not moved, and the same drawing again has nothing to do', () => {
  const on = level();
  build(straight, on);
  cut(on, 3000);
  assert.equal(runs(on).length, 3, 'two halves and the other pipe');
  assert.deepEqual(counts(matched(straight, on)), [0, 0, 0]);
  left([pipe([[0, -2200], [7000, -2200]]), still], on);
});

await check('a pipe cut by a pump is not lengthened at either end', () => {
  const on = level();
  build(straight, on);
  cut(on, 3000);
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
  left([pipe([[-1000, -1500], [6000, -1500]]), still], on);
});

await check('a change of size, service or leg does not reach the other piece, so neither is written', () => {
  const on = level();
  build(straight, on);
  cut(on, 3000);
  for (const o of [{ size: 'DN25' }, { svc: 'HR' }, { svc: 'CHF' }]) left([pipe([[0, -1500], [6000, -1500]], o), still], on);
});

await check('a run in three pieces is left, and so is one in four', () => {
  const on = level();
  build(straight, on);
  cut(on, 2000);
  cut(on, 1500, 'pump', runs(on).find((r) => r.points.some((q) => Math.round(q[0]) === 6000)).guid);
  assert.equal(runs(on).length, 4);
  left([pipe([[0, -2200], [7000, -2200]]), still], on);
  cut(on, 1000, 'pump', runs(on).find((r) => r.points.some((q) => Math.round(q[0]) === 6000)).guid);
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
});

await check('a duct cut by a fan is not moved or resized', () => {
  const on = level();
  const d = (to, size, y = 0) => [duct([[0, y], [to, y]], size), still];
  build(d(6000, '300'), on);
  cut(on, 3000, 'fan');
  assert.equal(runs(on).length, 3);
  left(d(7000, '300'), on);
  left(d(6000, '350'), on);
  left(d(7000, '300', -700), on);
});

await check('a pipe cut by a reducer is not moved or lengthened', () => {
  const on = level();
  build(straight, on);
  reduce(on, 3000, '1/2');
  assert.equal(runs(on).length, 3);
  assert.deepEqual(counts(matched(straight, on)), [0, 0, 0]);
  left([pipe([[0, -2200], [7000, -2200]]), still], on);
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
});

await check('a reducer on a pipe first moved in the model is still seen', () => {
  const on = level();
  build(straight, on);
  model(M.changeRun(run(on).guid, { points: [[0, -900, 300], [6000, -900, 300]] }));
  reduce(on, 3000, '1/2');
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
});

await check('a pipe cut by a pump that was then taken out is still in two pieces', () => {
  const on = level();
  build(straight, on);
  const { unit } = cut(on, 3000);
  model(EQ.removeEquipment([unit]));
  left([pipe([[0, -2200], [7000, -2200]]), still], on);
});

await check('a pipe moved in the model, cut, and its pump taken out is still in two pieces', () => {
  const on = level();
  build(straight, on);
  model(M.changeRun(run(on).guid, { points: [[0, -900, 300], [6000, -900, 300]] }));
  const { unit } = cut(on, 3000);
  model(EQ.removeEquipment([unit]));
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
});

await check('with the pump and the far piece taken out again the run is one, and is updated', () => {
  const on = level();
  build(straight, on);
  const { unit, runs: [, far] } = cut(on, 3000);
  model(M.removeRuns([far]));
  model(EQ.removeEquipment([unit]));
  const p = build([pipe([[0, -2200], [7000, -2200]]), still], on);
  assert.deepEqual(counts(p), [1, 0, 0]);
  assert.deepEqual(run(on).points.map(round), [[0, -2200, 300], [7000, -2200, 300]]);
});

await check('a corner added to a pipe in the model is not dropped by a new route', () => {
  const on = level();
  build(straight, on);
  const r = run(on);
  model(M.changeRun(r.guid, { points: elbowPoints(r, 1, 90, 1, 800) }));
  left([pipe([[0, -1500], [7000, -1500]]), still], on);
});

await check('equipment at either end of a cut pipe stays, and so does its pipe', () => {
  const on = level();
  const d = (x, o) => [radiator(x, o), pipe([[x + 600, 0], [6000, 0]], { ends: [{ eq: 'R1', port: 'flow' }, null] }), still];
  build(d(0), on);
  assert.ok(run(on).ends[0], 'joined');
  cut(on, 2500);
  left(d(0).map((x, i) => (i === 1 ? pipe([[600, 0], [7000, 0]], { ends: [{ eq: 'R1', port: 'flow' }, null] }) : x)), on);
  left(d(-800), on, 2);
  // a tag is the equipment's own: it reaches all of it
  const p = build(d(0, { tag: 'R-7' }), on);
  assert.deepEqual([...counts(p), equipment(on).find((e) => e.kind === 'radiator').tag], [1, 0, 0, 'R-7']);
});

await check('equipment on the far piece of a cut pipe stays too, and another pipe on it is not sent after it', () => {
  const on = level();
  const far = { type: 'insert', handle: '2B', x: 8000, y: 0, rot: 0, mep: { role: 'equip', uid: 'R2', eq: 'radiator', p: { a: 1200, b: 100 }, svc: 'HF' } };
  const d = (x) => [far && { ...far, x }, pipe([[0, 0], [x - 600, 0]], { ends: [null, { eq: 'R2', port: 'flow' }] }), pipe([[0, -1000], [x + 600, -1000], [x + 600, 0]], { svc: 'HR', r: '2', ends: [null, { eq: 'R2', port: 'return' }] }), still];
  build(d(8000), on);
  assert.ok(run(on).ends[1] && run(on, '2').ends[1], 'both joined');
  cut(on, 3000);
  left(d(9000), on, 3);
});

await check('equipment on a cut pipe the drawing no longer has stays too', () => {
  const on = level();
  build([radiator(0), pipe([[600, 0], [6000, 0]], { ends: [{ eq: 'R1', port: 'flow' }, null] }), still], on);
  cut(on, 2500);
  left([radiator(-800), still], on);
});

await check('the rest of the drawing is still updated', () => {
  const on = level();
  build([...straight, pipe([[0, 2000], [6000, 2000]], { r: '2' })], on);
  cut(on, 3000);
  const p = build([pipe([[0, -2200], [7000, -2200]]), still, pipe([[0, 2000], [7000, 2000]], { r: '2' })], on);
  assert.deepEqual(counts(p), [1, 1, 0]);
  assert.equal(Math.round(run(on, '2').points[1][0]), 7000);
});

// a radiator with a pipe on each side, each drawn from its port away from it
const flowPipe = (x, r = '1') => pipe([[x - 600, 0], [-4000, 0]], { r, ends: [{ eq: 'R1', port: 'flow' }, null] });
const returnPipe = (x, r = '1') => pipe([[x + 600, 0], [8000, 0]], { r, svc: 'HR', ends: [{ eq: 'R1', port: 'return' }, null] });

await check('a new pipe is not placed to equipment left for a cut run', () => {
  const on = level();
  build([radiator(0), returnPipe(0), still], on);
  cut(on, 3000);
  for (const x of [1500, -1500]) left([radiator(x), returnPipe(x), flowPipe(x, '2'), still], on, 3);
});

await check('and it is placed where the drawing leaves that equipment as it is', () => {
  const on = level();
  build([radiator(0), returnPipe(0), still], on);
  cut(on, 3000);
  const p = build([radiator(0), returnPipe(0), flowPipe(0, '2'), still], on);
  assert.deepEqual([p.changes.place, p.changes.held], [1, 0]);
  assert.deepEqual(run(on, '2').points.map(round).at(-1), [-4000, 0, 300]);
});

await check('with the noted piece deleted, the run is not placed again over the rest', () => {
  for (const by of [(on) => cut(on, 3000), (on) => reduce(on, 3000, '1/2')]) {
    const on = level();
    build(straight, on);
    by(on);
    model(M.removeRuns([run(on).guid]));
    left(straight, on);
    left([pipe([[0, -1500], [7000, -1500]]), still], on);
  }
});

await check('a cut run that the drawing redraws as two, or as another run, is not placed over', () => {
  const on = level();
  build(straight, on);
  reduce(on, 3000, '1/2');
  left([pipe([[0, -1500], [3000, -1500]]), pipe([[3000, -1500], [6000, -1500]], { r: '2', size: 'DN15' }), still], on, 2);
  left([pipe([[0, -1500], [7000, -1500]], { r: '5' }), still], on);
});

await check('one side of a reducer given another height since is still seen', () => {
  for (const side of ['noted', 'far']) {
    const on = level();
    build(straight, on);
    reduce(on, 3000, '1/2');
    const r = runs(on).find((x) => x.points.some((q) => Math.round(q[0]) === (side === 'noted' ? 0 : 6000)) && Math.round(x.points[0][1]) === -1500);
    model(M.changeRun(r.guid, { points: r.points.map((q) => [q[0], q[1], 900]) }));   // the height typed in Properties
    left([pipe([[0, -1500], [7000, -1500]]), still], on);
  }
});

await check('a size written another way, or an object copied in the drawing, says nothing of a cut run', () => {
  const on = level();
  const d = (o) => [radiator(0), pipe([[600, 0], [6000, 0]], { ends: [{ eq: 'R1', port: 'flow' }, null], ...o }), still];
  build(d(), on);
  cut(on, 2500);
  assert.deepEqual(counts(matched(d({ size: '3/4"' }), on)), [0, 0, 0]);
  assert.equal(matched([...d(), { ...radiator(0, { y: 3000 }), handle: '2F' }], on).changes.held, 0);
});

await check('a pipe drawn in the model above a built one does not hold it', () => {
  const on = level();
  build(straight, on);
  const r = run(on);
  model(M.placeRun({ storey: on, kind: 'pipe', system: r.system, mat: r.mat, cls: r.cls, size: r.size, points: [[0, -1500, 900], [6000, -1500, 900]] }));
  assert.deepEqual(counts(build([pipe([[0, -1500], [7000, -1500]]), still], on)), [1, 0, 0]);
});

await check('with the cut undone the run is updated again', () => {
  const on = level();
  build(straight, on);
  cut(on, 3000);
  ed.undo();
  assert.deepEqual(counts(build([pipe([[0, -2200], [7000, -2200]]), still], on)), [1, 0, 0]);
  assert.deepEqual(run(on).points.map(round), [[0, -2200, 300], [7000, -2200, 300]]);
});

assert.deepEqual(failed, [], failed.length + ' checks failed');
console.log('from2d cut: all checks passed');

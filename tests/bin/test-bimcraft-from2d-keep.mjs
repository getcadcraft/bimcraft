#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-keep.mjs — what building again from a drawing (mep/from2d.js) must not harm: the parts of another drawing that
 * happens to have the same file name (and so the same object handles and run numbers), and valves set on a run in the model.
 *   node bin/test-bimcraft-from2d-keep.mjs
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
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'K', levels: N.stackLevels(6, 3000, (i) => 'Level ' + (i + 1)), fileName: 'k.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const levels = OPS.snapshotModel(ed).levels.map((l) => l.guid);

const radiator = (handle, x, y, length = 1200) => ({ type: 'insert', handle, x, y, rot: 0, mep: { role: 'equip', eq: 'radiator', p: { a: length, b: 100 }, svc: 'HF' } });
const pipe = (pts) => ({ type: 'poly', pts, mep: { role: 'cl', r: '1', k: 'pipe', mode: 'single', svc: 'HF', size: 'DN20' } });
const trv = (x, sym = 'trv') => ({ type: 'insert', x, y: 0, mep: { role: 'sym', sym, r: '1', gap: 0, svc: 'HF', size: 'DN20' } });

const matched = (d, on, update) => F2.matchBuilt(F2.planFrom2d(d), F2.readBuilt(writer(), on), 'plan.dxf', update);
const build = (d, on, update) => { const p = matched(d, on, update); ed.modelChange(F2.buildFrom2d(p, on, 'plan.dxf'), { label: 'build' }); return p; };
const counts = (p) => ({ place: p.changes.place, update: p.changes.update, same: p.changes.same });
const on = (list, i) => { const w = writer(), s = w.byGuid(levels[i]); return list(w).filter((x) => x.storey === s); };

const failed = [];
async function check(name, fn) { try { await fn(); console.log('  ok    ' + name); } catch (e) { failed.push(name); console.log('  FAIL  ' + name + '\n' + e.message); } }

await check('another drawing with the same file name moves and resizes nothing', () => {
  const mine = () => [radiator('2A', 0, 0), radiator('2B', 3000, 0), pipe([[0, -3000], [4000, -3000]])];
  const other = (x = 11000) => [radiator('2A', 8000, 4000, 600), radiator('2B', x, 4000, 800), pipe([[8000, 7000], [9000, 7000]])];
  const seen = () => ({ eq: on(EQ.readEquipment, 0).map((e) => [e.guid, e.x, e.y, e.values.length]), runs: on(M.readRuns, 0).map((r) => [r.guid, r.points]) });
  build(mine(), levels[0]);
  const before = seen();
  const kept = () => { const now = seen(); for (const list of ['eq', 'runs']) for (const row of before[list]) assert.deepEqual(now[list].find((x) => x[0] === row[0]), row); };
  const p = matched(other(), levels[0]);
  assert.deepEqual(counts(p), { place: 3, update: 0, same: 0 }, 'the other drawing is placed on its own');
  assert.equal(p.changes.known, false, 'and the person is told it may be another drawing');
  build(other(), levels[0]);
  kept();
  assert.equal(on(EQ.readEquipment, 0).length, 4);
  // each drawing is then set against its own parts
  assert.deepEqual(counts(matched(mine(), levels[0])), { place: 0, update: 0, same: 3 });
  assert.deepEqual(counts(build(other(12000), levels[0])), { place: 0, update: 1, same: 2 });
  kept();
});

await check('a drawing changed all over is updated only when the person says it is the same one', () => {
  const at = (y) => [radiator('2A', 0, y), radiator('2B', 3000, y), pipe([[0, y - 3000], [4000, y - 3000]])];
  build(at(0), levels[1]);
  assert.deepEqual(counts(matched(at(500), levels[1])), { place: 3, update: 0, same: 0 });
  assert.deepEqual(counts(build(at(500), levels[1], true)), { place: 0, update: 3, same: 0 });
  assert.deepEqual(on(EQ.readEquipment, 1).map((e) => e.y), [500, 500]);
});

const line = (from, to, valve) => [pipe([[from, 0], [to, 0]]), ...(valve === undefined ? [] : [trv(valve)])];
const run = (i) => on(M.readRuns, i)[0];
// each in-line part by kind and where it stands (x, mm)
const valves = (i) => run(i).valves.map((v) => [v.kind, Math.round(run(i).points[0][0] + v.s)]);
const model = (op) => ed.modelChange(op, { label: 'in the model' });

await check('a valve added in the model stays when the drawing changes its run', () => {
  build(line(0, 4000, 1000), levels[2]);
  model(M.addValve(run(2).guid, 2500, 'ball'));
  assert.deepEqual(valves(2), [['trv', 1000], ['ball', 2500]]);
  build(line(-500, 4000, 1000), levels[2], true);
  assert.deepEqual(valves(2), [['trv', 1000], ['ball', 2500]], 'the run is longer at its start: both stand where they stood');
  build(line(-500, 4000, 1500), levels[2], true);
  assert.deepEqual(valves(2), [['trv', 1500], ['ball', 2500]], 'the drawing\'s valve moves, once');
  build(line(-500, 4000), levels[2], true);
  assert.deepEqual(valves(2), [['ball', 2500]], 'the drawing\'s valve taken out of the drawing goes, the model\'s stays');
  // the drawing gets the valve that was added by hand, and loses it again
  build([...line(-500, 4000), trv(2500, 'ball')], levels[2], true);
  assert.deepEqual(valves(2), [['ball', 2500]], 'not doubled');
  build(line(-500, 4200), levels[2], true);
  assert.deepEqual(valves(2), [['ball', 2500]], 'and still the model\'s own');
});

await check('a drawing\'s valve removed or moved in the model stays so', () => {
  build(line(0, 4000, 1000), levels[3]);
  model(M.moveValve(run(3).guid, 0, 1800));
  build(line(0, 5000, 1000), levels[3], true);
  assert.deepEqual(valves(3), [['trv', 1800]], 'where it was put, and not doubled');
  model(M.removeValve(run(3).guid, 0));
  build(line(0, 4500, 1000), levels[3], true);
  build(line(0, 4600, 1200), levels[3], true);
  assert.deepEqual(valves(3), [], 'not brought back');
});

await check('a drawing that takes out one of two like valves and moves the other keeps the other as it was set', () => {
  const balls = (...at) => [pipe([[0, 0], [4000, 0]]), ...at.map((x) => trv(x, 'ball'))];
  build(balls(1000, 3000), levels[5]);
  model(M.removeValve(run(5).guid, 0));
  model(M.changeRun(run(5).guid, { valves: run(5).valves.map((v) => ({ ...v, lossK: 7 })) }));
  build(balls(3200), levels[5], true);
  assert.deepEqual(valves(5), [['ball', 3200]], 'the one the model still has moves as in the drawing');
  assert.equal(run(5).valves[0].lossK, 7, 'with the loss set on it');
});

await check('a run whose new line has no room for the model\'s valves is left as it is', () => {
  build(line(0, 3000), levels[4]);
  for (const [s, kind] of [[500, 'ball'], [1500, 'check'], [2500, 'gate']]) model(M.addValve(run(4).guid, s, kind));
  const before = [run(4).points, valves(4)];
  const p = build(line(0, 150), levels[4], true);
  assert.deepEqual([p.changes.update, p.changes.held], [0, 1]);
  assert.deepEqual([run(4).points, valves(4)], before);
});

assert.deepEqual(failed, [], failed.length + ' checks failed');
console.log('from2d keep: all checks passed');

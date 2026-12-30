/* SPDX-License-Identifier: Apache-2.0 */
/**
 * build-errors-test.mjs — 0.16 MW.1628: the build errors in the edit tools' answers and model_errors_check, through host.js's dispatcher on
 * a real IFC model, DOM-free. `node tools/bimcraft-test/build-errors-test.mjs`. Millimetres.
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
// the engine's 3D library, which the page takes from its import map (as render-test.mjs does)
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return s === 'three' ? { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/three/current/three.module.js')).href)}, shortCircuit: true } : next(s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await load('ifc/api.js');   // BimCraft's own engine, as the page uses it
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
let bad = 0, good = 0;
const ok = (c, label, detail) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && detail !== undefined ? ' (' + JSON.stringify(detail).slice(0, 500) + ')' : '')); };

const { IfcModel } = await load('ifc-model.js'), { IfcEditor } = await load('ifc-edit.js'), { ModelWriter } = await load('model-write.js');
const OPS = await load('model-ops.js'), N = await load('new-model.js'), AG = await load('agents.js'), { createDispatcher } = await load('host.js');
const E = await load('build-errors.js'), BR = await load('batch-run.js'), J = await load('step-journal.js');

async function model() {
  const bytes = new TextEncoder().encode(N.newBuilding({ name: 'Errors', levels: N.stackLevels(2, 3000, (i) => 'L' + (i + 1)), fileName: 'e.ifc', now: new Date('2026-12-25T12:00:00Z') }));
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(bytes);
  const ed = new IfcEditor(WebIFC, eng);
  const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read', 'edit'] });
  const env = { ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label: 'Assistant: ' + label }) };
  for (const def of AG.modelTools(env)) d.tool(def);
  const call = async (n, a = {}) => { const r = await d.call(n, a); if (r.isError) throw new Error(n + ': ' + (r.content?.[0]?.text || 'error')); return r.structuredContent; };
  return { ed, env, call, L: OPS.snapshotModel(ed).levels };
}
const fix = (call, e) => call(e.fix.tool, e.fix.args);
const check = async (call, a = {}) => (await call('model_errors_check', a)).errors;
const kinds = (list) => list.map((e) => e.kind);

console.log('== walls over each other');
{
  const { ed, call, L } = await model();
  let r = await call('walls_add', { level: L[0].guid, points: [[0, 0], [6000, 0]] });
  ok(r.errors?.length === 0 && r.errorsBefore === 0, 'a wall: no errors', r);
  const first = r.walls[0];
  r = await call('walls_add', { level: L[0].guid, points: [[3000, 0], [9000, 0]] });
  const e = r.errors?.[0];
  ok(r.errors?.length === 1 && e.kind === 'walls_overlap' && e.guids.includes(first) && e.guids.includes(r.walls[0]), 'a second on half of it: walls_overlap with both ids', r);
  ok(e && Math.abs(e.figures.length - 3000) < 2 && e.fix?.tool && e.storey === 'L1' && /overlap/.test(e.message), 'figures, storey, message and a fix', e);
  if (e) await fix(call, e);
  ok((await check(call)).length === 0, 'the fix clears it', { e: e?.fix, left: await check(call) });
  const { entries } = J.readJournal(new ModelWriter(WebIFC, ed.api, ed.mid));
  ok(entries.length >= 2 && entries.every((x) => !('errors' in (x.result || {}))), 'the step journal holds the results without the errors', entries.map((x) => x.result));
}

console.log('== joins, stacked walls and phases are not errors');
{
  const { call, L } = await model();
  const all = [];
  const add = async (pts, extra = {}) => { const r = await call('walls_add', { level: L[0].guid, points: pts, ...extra }); all.push(...(r.errors || [])); return r.walls; };
  await add([[0, 0], [6000, 0], [6000, 4000]]);   // an L
  await add([[3000, 0], [3000, 3000]]);   // a T
  await add([[6000, 4000], [9000, 4000]]);
  await add([[9000, 4000], [12000, 4000]]);   // end to end
  const low = await add([[0, 6000], [4000, 6000]], { height: 1000 });
  ok(all.length === 0, 'L, T, end to end: no errors', all);
  const w = await add([[0, 8000], [4000, 8000]]), w2 = await add([[0, 8000], [4000, 8000]]);
  ok((await check(call, { kinds: ['walls_overlap'] })).length >= 1, 'two walls on one line are an error', w2);
  await call('phase_set', { guids: w, phase: 'demolish' });
  ok((await check(call, { kinds: ['walls_overlap'] })).length === 0, 'a demolished wall under a new one is not', await check(call));
  await call('walls_add', { level: L[0].guid, points: [[0, 9000], [4000, 9000]] });
  await call('walls_add', { level: L[0].guid, points: [[0, 9400], [4000, 9400]] });
  ok((await check(call, { kinds: ['walls_overlap'] })).length === 0, 'two walls side by side, apart, are not', await check(call));
  void low;
}

console.log('== a door past its wall end');
{
  const { ed, env, call, L } = await model();
  const wall = (await call('walls_add', { level: L[0].guid, points: [[0, 0], [5000, 0]] })).walls[0];
  const r = await call('opening_add', { wall, kind: 'door', offset: 1000 });
  ok(r.errors?.length === 0, 'a door inside: no errors', r);
  // the tools fit a door into its wall, so it is moved past the end the way another program would leave it: its placement alone
  await env.apply('move the door', OPS.op((w) => {
    const o = OPS.snapshotModel(ed).openings.find((x) => x.guid === r.door);
    const lp = w.api.GetLine(w.mid, w.api.GetLine(w.mid, o.openingId, false).ObjectPlacement.value, false);
    const ax = w.api.GetLine(w.mid, lp.RelativePlacement.value, false), loc = w.api.GetLine(w.mid, ax.Location.value, false);
    const c = loc.Coordinates.map((x) => Number(x?.value ?? x));
    const p = w.point3(c[0] + w.u(3800), c[1], c[2]);
    const ax2 = w.make('IFCAXIS2PLACEMENT3D', w.H(p), ax.Axis ? w.H(ax.Axis.value) : null, ax.RefDirection ? w.H(ax.RefDirection.value) : null);
    const t = w.touch(w.api.GetLine(w.mid, o.openingId, false).ObjectPlacement.value); t.RelativePlacement = w.H(ax2); w.write(t);
    return { id: o.id, ids: [o.id] };
  }));
  const list = await check(call), e = list[0];
  ok(list.length === 1 && e.kind === 'opening_off_wall' && e.guids[0] === r.door && e.guids[1] === wall && e.figures.reason === 'end' && e.figures.by > 0, 'opening_off_wall with the door, the wall and by how much', list);
  if (e) await fix(call, e);
  ok((await check(call)).length === 0, 'the fix (opening_change) clears it', await check(call));
}

console.log('== two levels at 3000');
{
  const { call, L } = await model();
  const r = await call('level_set', { level: L[0].guid, elevation: 3000, shift_above: false });
  const e = r.errors?.[0];
  ok(r.errors?.length === 1 && e.kind === 'levels_same_height' && e.guids.length === 2 && e.fix.tool === 'level_set', 'levels_same_height with both ids', r);
  if (e) await fix(call, e);
  ok((await check(call)).length === 0, 'the fix (level_set) clears it', await check(call));
}

console.log('== a level lowered under its doors');
{
  const { call, L } = await model();
  const wall = (await call('walls_add', { level: L[0].guid, points: [[0, 0], [5000, 0]] })).walls[0];
  await call('opening_add', { wall, kind: 'door', offset: 1000 });
  const r = await call('level_set', { level: L[0].guid, height: 1800 }).catch((x) => ({ refused: x.message }));
  if (r.refused) console.log('  (refused: ' + r.refused + ')');
  else ok(r.errors.some((e) => e.kind === 'opening_off_wall' && e.figures.reason === 'top'), 'the door taller than the wall is listed', r.errors);
  if (!r.refused && r.errors.length) { await fix(call, r.errors.find((e) => e.kind === 'opening_off_wall')); ok((await check(call)).length === 0, 'its fix clears it', await check(call)); }
}

console.log('== a floor of no thickness in a batch');
{
  const { ed, env, call, L } = await model();
  const steps = [{ tool: 'floor_add', args: { level: L[0].guid, points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]] } }, { tool: 'element_set', args: { guid: '$1.floor', set: 'CadCraft_DrawnFloor', property: 'Thickness', value: 0 } }];
  const { checkSchema } = await load('host.js');
  const dry = await BR.dryRunBatch(ed, { steps, makeTools: AG.modelTools, env, check: checkSchema });
  ok(dry.errors?.length === 1 && dry.errors[0].kind === 'zero_size' && dry.errorsBefore === 0 && !dry.refused.length, 'the trial run lists zero_size', dry);
  ok((await check(call)).length === 0, 'and changes nothing');
  await call('floor_add', steps[0].args);
  const floor = (await call('floor_add', { level: L[0].guid, points: [[6000, 0], [9000, 0], [9000, 3000]] })).floor;
  await call('element_set', { guid: floor, set: 'CadCraft_DrawnFloor', property: 'Thickness', value: 0 });
  const list = await check(call);
  ok(list.length === 1 && list[0].kind === 'zero_size' && list[0].guids[0] === floor && list[0].figures.what === 'thickness', 'zero_size on the floor', list);
  ok(list[0]?.text('ftin') !== list[0]?.message && !JSON.stringify(list[0]).includes('"text"'), 'the sentence in the person\'s units; not in the JSON', [list[0]?.text('ftin'), list[0]?.message]);
  if (list[0]) await fix(call, list[0]);
  ok((await check(call)).length === 0, 'the fix (delete) clears it', await check(call));
}

console.log('== limits and kinds');
{
  const { call, L } = await model();
  for (let i = 0; i < 3; i++) await call('walls_add', { level: L[0].guid, points: [[0, 0], [4000, 0]] });
  const all = await call('model_errors_check', {});
  const one = await call('model_errors_check', { limit: 1 });
  ok(all.count >= 2 && one.errors.length === 1 && one.truncated && (await check(call, { kinds: ['zero_size'] })).length === 0 && (await check(call, { level: L[1].guid })).length === 0, 'limit, kinds, level', [all.count, kinds(all.errors)]);
  const r = await call('selection_set', { guids: [] }).catch(() => ({}));
  ok(!('errors' in r), 'selection_set is not checked');
}

console.log(`\n${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);

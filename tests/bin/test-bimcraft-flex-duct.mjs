#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-flex-duct.mjs — a flexible duct whose Shape is changed in Properties: set to Round it is a rigid round duct everywhere (its
 * parts, the duct schedule, the cut list, the pressure loss, Check connections, the saved file), Undo brings the flexible duct back, and one
 * that was rectangular in between does not turn flexible again.
 *   node bin/test-bimcraft-flex-duct.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VENDOR = path.join(ROOT, 'public_html/assets/vendor');
const VERBOSE = process.argv.includes('--verbose');
const MAP = {
  'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', three: 'three/current/three.module.js',
  delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js',
};
const urls = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, pathToFileURL(path.join(VENDOR, v)).href]));
register('data:text/javascript,' + encodeURIComponent(`const map = ${JSON.stringify(urls)};
export async function resolve(spec, ctx, next) { return Object.hasOwn(map, spec) ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }`), import.meta.url);

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js');
const M = await app('mep-model.js'), L = await app('line-elements.js');
const { ductCutListOf } = await app('mep/spools.js');
const { copyToLevels } = await app('copy-to-levels.js'), { inlineOnRun } = await app('mep/place-inline.js');
const { checkConnections } = await app('mep/connections.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const quiet = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };

/** A building with two levels (or a saved file), and what the tests ask of its duct runs. */
async function model(bytes = null) {
  const engine = await quiet(() => IfcModel.create(WebIFC, null));
  await quiet(() => engine.load(bytes || new TextEncoder().encode(N.newBuilding({ name: 'N', levels: N.stackLevels(2, 3000, (i) => 'L' + i), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') }))));
  const ed = new IfcEditor(WebIFC, engine);
  const w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const [level, above] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
  const go = (op) => ed.modelChange(op, { label: 't' });
  const runs = () => M.readRuns(w());
  const run = (guid) => runs().find((r) => r.guid === guid);
  const draw = (type) => { const had = new Set(runs().map((r) => r.guid)); go(M.placeRun({ storey: level, kind: 'duct', system: 'supply', w: 200, h: 200, flow: 100, points: [[0, 0, 2700], [3000, 0, 2700], [3000, 3000, 2700]], ...M.ductTypeFields(type) })); return runs().find((r) => !had.has(r.guid)).guid; };
  /** What Properties › Shape does (mep-ui.js). */
  const shape = (guid, v) => { const r = run(guid), f = M.ductTypeFields(v); go(M.changeRun(guid, { ...f, h: f.shape === 'round' ? r.w : (f.shape === 'oval' && !(r.w > r.h) ? r.w / 2 : r.h) })); };
  const stored = (guid) => w().readPset(run(guid).id, 'CadCraft_MepRun') || {};
  /** Everything that tells a flexible duct from a rigid one, for a model with this one run. */
  const says = (guid) => {
    const r = run(guid), W = w(), line = (id) => ed.api.GetLine(ed.mid, id, false), txt = (v) => String(v?.value ?? v ?? '');
    return {
      type: M.ductTypeOf(r),
      flexParts: r.parts.filter((id) => txt(line(id).PredefinedType) === 'FLEXIBLESEGMENT' || W.readPset(id, 'CadCraft_Duct')?.Flexible === '1' || /flex/i.test(txt(line(id).Name))).length,
      schedule: M.runSchedules(W).ducts.map((x) => (x.flex ? 'flex' : x.shape)).join(),
      cutList: ductCutListOf(W).map((x) => (x.flex ? 'flex' : x.shape) + ' ' + x.length + ' x ' + x.qty),
      loss: M.ductLoss(r, 'mm').rate,
      long: checkConnections(W).issues.filter((i) => i.code === 'flex-long').length,
    };
  };
  return { ed, w, above, go, runs, run, draw, shape, stored, says };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// what a duct drawn as each type says: the changed runs are compared with these
const drawn = {};
for (const type of ['round', 'flex']) { const B = await model(); drawn[type] = B.says(B.draw(type)); }

await section('drawn round and drawn flexible differ in all of it', () => {
  const r = drawn.round, f = drawn.flex;
  ok(r.type === 'round' && r.flexParts === 0 && r.schedule === 'round' && r.long === 0, 'a round duct', r);
  ok(f.type === 'flex' && f.flexParts > 0 && f.schedule === 'flex' && f.long === 1, 'a flexible duct', f);
  ok(f.loss > r.loss * 1.2 && !same(f.cutList, r.cutList), 'the flexible one loses more pressure and is cut otherwise', [r, f]);
});

await section('flexible set to Round', async () => {
  const B = await model(), g = B.draw('flex');
  B.shape(g, 'round');
  ok(same(B.says(g), drawn.round), 'is what a duct drawn round is', [B.says(g), drawn.round]);
  B.ed.undo();
  ok(same(B.says(g), drawn.flex), 'Undo: the flexible duct is back', [B.says(g), drawn.flex]);
  B.ed.redo();
  ok(same(B.says(g), drawn.round), 'Redo: round again', B.says(g));
  const C = await model(B.ed.save());
  ok(same(C.says(g), drawn.round), 'saved and opened again: still round', C.says(g));
  B.go(M.changeRun(g, { w: 250, h: 250 }));
  ok(B.says(g).type === 'round' && B.says(g).flexParts === 0, 'a later change of its size keeps it round', B.says(g));
  B.shape(g, 'flex');
  ok(B.says(g).type === 'flex' && B.says(g).flexParts > 0 && B.says(g).schedule === 'flex', 'and it can be set to Flexible round again', B.says(g));
});

await section('flexible, then Rectangular or Flat oval, then Round', async () => {
  for (const between of ['rect', 'oval']) {
    const B = await model(), g = B.draw('flex');
    B.shape(g, between);
    ok(B.says(g).type === between && B.says(g).flexParts === 0, between, B.says(g));
    const C = await model(B.ed.save());
    C.shape(g, 'round');
    ok(same(C.says(g), drawn.round), between + ' to Round is a rigid duct', [C.says(g), drawn.round]);
  }
  // a file written before this was put right: rectangular, with the mark still in its definition
  const B = await model(), g = B.draw('rect');
  B.go(OPS.op((w) => { const id = M.readRuns(w)[0].id; w.upsertPset(id, 'CadCraft_MepRun', [['Flex', 'IFCLABEL', '1']]); return { id, ids: [id] }; }));
  const C = await model(B.ed.save());
  ok(C.says(g).type === 'rect' && C.stored(g).Flex === '1', 'an older file with the mark left on a rectangular duct', C.stored(g));
  C.shape(g, 'round');
  const r = C.says(g);
  ok(r.type === 'round' && r.flexParts === 0 && r.schedule === 'round', 'set to Round it is a rigid duct', r);
});

await section('a flexible duct changed otherwise stays flexible', async () => {
  const B = await model(), g = B.draw('flex');
  B.go(M.changeRun(g, { w: 250, h: 250 }));
  B.go(M.changeRun(g, { system: 'return' }));
  B.go(M.moveRunHeight(g, 100));
  ok(B.says(g).type === 'flex' && B.says(g).flexParts > 0 && B.says(g).schedule === 'flex', 'size, system and height', B.says(g));
  B.go(L.splitLine({ kind: 'duct', guid: g }, 1500));
  ok(B.runs().length === 2 && B.runs().every((r) => r.flex), 'both halves of a split', B.runs().map((r) => r.flex));
});

await section('a run made from another one is what that one is', async () => {
  const makes = {
    'copied beside it': (B, g) => B.go(L.offsetLine(L.readLineElements(B.w(), B.run(g).storey).find((e) => e.guid === g), 900)),
    'copied to another level': (B, g) => B.go(copyToLevels({ runs: [g], levels: [B.above] })),
    'cut by a fan put in it': (B, g) => B.go(inlineOnRun(B.w(), { run: g, s: 1500, kind: 'fan' }).op),
    pasted: (B, g) => B.ed.pasteElements(B.ed.elements().snapshot([B.run(g).id]), {}),
  };
  for (const [how, make] of Object.entries(makes)) {
    const now = {};
    for (const [was, type, to] of [['flexible', 'flex'], ['set to Round', 'flex', 'round'], ['drawn round', 'round']]) {
      const B = await model(), g = B.draw(type);
      if (to) B.shape(g, to);
      make(B, g);
      now[was] = B.runs().map((r) => M.ductTypeOf(r) + ' ' + (B.stored(r.guid).Flex ?? 'no mark'));
    }
    ok(same(now, { flexible: ['flex 1', 'flex 1'], 'set to Round': ['round 0', 'round 0'], 'drawn round': ['round no mark', 'round no mark'] }), how, now);
  }
});

await section('a duct that never was flexible carries no mark', async () => {
  const B = await model(), g = B.draw('round');
  B.shape(g, 'rect'); B.shape(g, 'round');
  ok(!('Flex' in B.stored(g)) && same(B.says(g), drawn.round), 'nothing new in its definition', B.stored(g));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-run-name.mjs — a pipe or duct run keeps the name a person gave it when the run is changed (an in-line pump cuts it, its size
 * or system changes, it is split or moved, a pump is turned round); the name BimCraft gives a run still follows its size and system.
 *   node bin/test-bimcraft-run-name.mjs [--verbose]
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
const M = await app('mep-model.js'), PI = await app('mep/place-inline.js'), L = await app('line-elements.js'), S = await app('scale-runs.js'), X = await app('xform.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const quiet = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };

/** A new building, one run on its first level, and what the tests ask of it. */
async function model(bytes = null) {
  const engine = await quiet(() => IfcModel.create(WebIFC, null));
  await quiet(() => engine.load(bytes || new TextEncoder().encode(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') }))));
  const ed = new IfcEditor(WebIFC, engine);
  const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const level = OPS.snapshotModel(ed).levels[0].guid;
  const go = (op) => ed.modelChange(op, { label: 't' });
  const runs = () => M.readRuns(writer());
  const nameOf = (r) => ed.api.GetLine(ed.mid, r.id, false).Name?.value || '';
  const run = (guid) => runs().find((r) => r.guid === guid);
  const name = (guid) => nameOf(run(guid));
  const type = (guid, text) => ed.setAttribute(run(guid).id, 'Name', text);   // Properties › Name
  const draw = (spec) => { const before = new Set(runs().map((r) => r.guid)); go(M.placeRun({ storey: level, points: [[0, 0, 2400], [6000, 0, 2400]], ...spec })); return runs().find((r) => !before.has(r.guid)).guid; };
  const pipe = () => draw({ kind: 'pipe', system: 'hhw', mat: 'steel', cls: '40', size: '2' });
  return { ed, writer, level, go, runs, run, name, type, draw, pipe };
}
const pump = (B, guid) => { const made = PI.inlineOnRun(B.writer(), { run: guid, s: 3000, kind: 'pump' }); B.go(made.op); return made; };

await section('an in-line pump keeps the typed name', async () => {
  const B = await model(), g = B.pipe();
  const auto = B.name(g);
  B.type(g, 'Kitchen heating main');
  const made = pump(B, g);
  ok(B.name(g) === 'Kitchen heating main', 'the first run keeps the typed name', B.name(g));
  ok(B.name(made.runs[1]) === auto, 'the second run is a new run with the usual name', B.name(made.runs[1]));
  B.ed.undo();
  ok(B.name(g) === 'Kitchen heating main' && B.runs().length === 1, 'Undo: one run, the typed name', B.name(g));
  B.ed.redo();
  ok(B.name(g) === 'Kitchen heating main' && B.runs().length === 2, 'Redo: two runs, the typed name', B.name(g));
  B.go(PI.turnRound(made.unit));
  ok(B.name(g) === 'Kitchen heating main', 'Turn round keeps it', B.name(g));
});

await section('the usual name still follows size and system', async () => {
  const B = await model(), g = B.pipe();
  ok(B.name(g) === 'Pipe run 2" Heating hot water', 'the usual name', B.name(g));
  B.go(M.changeRun(g, { size: '3' }));
  ok(B.name(g) === 'Pipe run 3" Heating hot water', 'a new size', B.name(g));
  B.go(M.changeRun(g, { system: 'chw' }));
  ok(B.name(g) === 'Pipe run 3" Chilled water', 'a new system', B.name(g));
  B.go(M.setRunSizes([{ guid: g, size: '2' }]));
  ok(B.name(g) === 'Pipe run 2" Chilled water', 'sizes set for several runs', B.name(g));
  const made = pump(B, g);
  ok(B.name(g) === 'Pipe run 2" Chilled water' && B.name(made.runs[1]) === B.name(g), 'a pump leaves both runs with the usual name', [B.name(g), B.name(made.runs[1])]);
});

await section('a typed name stays through every other change of the run', async () => {
  const B = await model(), g = B.pipe();
  B.type(g, 'Riser to roof');
  B.go(M.changeRun(g, { size: '3' }));
  ok(B.name(g) === 'Riser to roof' && B.run(g).size === '3', 'a new size', B.name(g));
  B.go(M.changeRun(g, { system: 'chw' }));
  ok(B.name(g) === 'Riser to roof', 'a new system', B.name(g));
  B.go(M.setRunSizes([{ guid: g, size: '2' }]));
  ok(B.name(g) === 'Riser to roof', 'sizes set for several runs', B.name(g));
  const before = new Set(B.runs().map((r) => r.guid));
  B.go(L.splitLine({ kind: 'pipe', guid: g, storey: B.level }, 2000));
  const other = B.runs().find((r) => !before.has(r.guid));
  ok(B.name(g) === 'Riser to roof' && !!other && B.name(other.guid) === 'Pipe run 2" Chilled water', 'Split: the first part keeps it', [B.name(g), other && B.name(other.guid)]);
});

await section('the usual name with words added to it is a typed name', async () => {
  const B = await model(), g = B.pipe();
  B.type(g, 'Pipe run 2" Heating hot water, kitchen');
  pump(B, g);
  ok(B.name(g) === 'Pipe run 2" Heating hot water, kitchen', 'a pump leaves it', B.name(g));
});

await section('Scale with sizes changes the duct itself', async () => {
  const B = await model();
  const auto = B.draw({ kind: 'duct', system: 'supply', shape: 'rect', w: 400, h: 200 });
  const typed = B.draw({ kind: 'duct', system: 'return', shape: 'rect', w: 400, h: 200, points: [[0, 3000, 2400], [6000, 3000, 2400]] });
  B.type(typed, 'Plant room return');
  B.go(OPS.op((w) => { S.planRunScale(w, { guids: [auto, typed], f: X.scaling([0, 0], 2), sizes: true })(); return { id: null, ids: [] }; }));
  ok(B.name(auto) === 'Duct run 800×400 Supply air', 'the usual name follows the new size', B.name(auto));
  ok(B.name(typed) === 'Plant room return' && B.run(typed).w === 800, 'the typed name stays', B.name(typed));
});

await section('after save and reopen (duct size marks are not ASCII)', async () => {
  const A = await model();
  const round = A.draw({ kind: 'duct', system: 'supply', shape: 'round', w: 315, h: 315 });
  const rect = A.draw({ kind: 'duct', system: 'exhaust', shape: 'rect', w: 400, h: 200, points: [[0, 3000, 2400], [6000, 3000, 2400]] });
  const typed = A.draw({ kind: 'duct', system: 'return', shape: 'rect', w: 400, h: 200, points: [[0, 6000, 2400], [6000, 6000, 2400]] });
  A.type(typed, 'Sala Ø principal × 2');
  const B = await model(A.ed.save());
  B.go(M.changeRun(round, { w: 250, h: 250 }));
  B.go(M.changeRun(rect, { w: 500 }));
  B.go(M.changeRun(typed, { w: 500 }));
  ok(B.name(round) === 'Duct run Ø250 Supply air', 'a round duct follows', B.name(round));
  ok(B.name(rect) === 'Duct run 500×200 Exhaust air', 'a rectangular duct follows', B.name(rect));
  ok(B.name(typed) === 'Sala Ø principal × 2', 'the typed name stays', B.name(typed));
});

await section('usual names of an earlier time are still followed', async () => {
  const B = await model();
  const tray = B.draw({ kind: 'duct', system: 'tray', shape: 'rect', w: 300, h: 100 });
  B.type(tray, 'Duct run 300×100 Cable tray');   // as 0.16 named a tray
  B.go(M.changeRun(tray, { w: 450 }));
  ok(B.name(tray) === 'Tray run 450×100 Cable tray', 'a tray named by 0.16 follows', B.name(tray));
  const g = B.pipe();
  M.SYSTEM_LOOK.set('pipe:hhw', { name: 'Boiler loop' });   // Systems browser › rename, after the run was drawn
  B.go(M.changeRun(g, { size: '3' }));
  ok(B.name(g) === 'Pipe run 3" Boiler loop', 'a run of a renamed system follows', B.name(g));
  B.go(M.changeRun(g, { size: '2' }));
  ok(B.name(g) === 'Pipe run 2" Boiler loop', 'and again', B.name(g));
  M.SYSTEM_LOOK.clear();
});

await section('a duct name follows where the stored duct differs from the name', async () => {
  const A = await model();
  const flex = A.draw({ kind: 'duct', system: 'supply', shape: 'round', flex: true, w: 200, h: 200 });
  A.go(M.changeRun(flex, { shape: 'round', flex: false }));   // Properties › Shape: Flexible to Round
  A.go(M.changeRun(flex, { shape: 'rect', flex: false, w: 300, h: 150 }));
  ok(A.name(flex) === 'Duct run 300×150 Supply air', 'a flexible duct set to round, then to rectangular', A.name(flex));
  // the same building in feet: 17.5" is 444.5 mm, kept as 1.458333 ft = 444.4998 mm
  const mm = 'IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);', ifc = new TextDecoder().decode((await model()).ed.save());
  const line = ifc.split('\n').find((x) => x.includes(mm)), id = line?.match(/#(\d+)/)[1];
  const feet = ifc.replace(line, [`#900001=${mm}`, '#900002=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);', '#900003=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(304.8),#900001);',
    `#${id}=IFCCONVERSIONBASEDUNIT(#900002,.LENGTHUNIT.,'FOOT',#900003);`].join('\n'));
  const B = await model(new TextEncoder().encode(feet));
  const g = B.draw({ kind: 'duct', system: 'supply', shape: 'rect', w: 444.5, h: 200 });
  ok(B.writer().unitMm === 304.8 && B.name(g) === 'Duct run 445×200 Supply air' && B.run(g).w < 444.5, 'a 17.5" duct in a file in feet', [B.writer().unitMm, B.name(g), B.run(g).w]);
  B.go(M.changeRun(g, { w: 500 }));
  ok(B.name(g) === 'Duct run 500×200 Supply air', 'its name follows a new size', B.name(g));
  B.type(g, 'Duct run 445×200 Supply air, east');
  B.go(M.changeRun(g, { w: 444.5 }));
  B.go(M.changeRun(g, { w: 600 }));
  ok(B.name(g) === 'Duct run 445×200 Supply air, east', 'a typed name still stays', B.name(g));
});

await section('an emptied name is given again', async () => {
  const B = await model(), g = B.pipe();
  B.type(g, '');
  B.go(M.changeRun(g, { size: '3' }));
  ok(B.name(g) === 'Pipe run 3" Heating hot water', 'no name is not a typed name', B.name(g));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

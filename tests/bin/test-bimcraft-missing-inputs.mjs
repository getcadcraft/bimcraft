#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft-missing-inputs.mjs` (MW.1231): the list of missing inputs of the pipe, duct, gas and ventilation checks
 * (mep-missing.js) on small models made by hand, so every count can be read off the drawing beside its test.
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

const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const M = await imp('mep-model.js'), C = await imp('mep-calc.js'), E = await imp('mep/equipment.js'), PORTS = await imp('mep/ports.js'), MM = await imp('mep-missing.js');
const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), NM = await imp('new-model.js');
const { CONNECTOR_PSET } = await imp('family-model.js');

async function building() {
  const log = console.log; console.log = () => {};
  const eng = await IfcModel.create(WebIFC, null);
  await eng.load(new TextEncoder().encode(NM.newBuilding({ name: 'MI', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'm.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  console.log = log;
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const lvl = OPS.snapshotModel(ed).levels[0].guid, go = (op) => ed.modelChange(op, { label: 't' });
  return { ed, w, lvl, go };
}
const diffuser = (B, x, y, tag) => [...B.go(E.placeEquipment({ storey: B.lvl, kind: 'diffuser', values: { neck: 250, face: 400, system: 'supply' }, x, y, z: 2700, rot: 0, tag, name: 'diffuser' })).made.keys()][0];
const portAt = (B, guid) => PORTS.readPorts(B.w()).find((p) => p.ownerGuid === guid && p.kind === 'duct');
const duct = (B, points) => B.go(M.placeRun({ storey: B.lvl, kind: 'duct', system: 'supply', shape: 'rect', w: 200, h: 150, flow: 0, points }));

/** A fixture with one pipe connector, as a family writes it (no geometry needed by the check). */
const fixtureOn = (B, system, name, x, y) => B.go(OPS.op((w) => {
  const st = w.byGuid(B.lvl), sl = w.api.GetLine(w.mid, st, false), lp = w.placeAt(sl.ObjectPlacement.value, x, y, 2400, 0), g = w.gid();
  const id = w.make('IFCSANITARYTERMINAL', g, w.ownerHistory(), w.L(name), null, null, w.H(lp), null, null, 'NOTDEFINED');
  w.noteGuid(g, id); w.contain(id, st);
  const plp = w.make('IFCLOCALPLACEMENT', w.H(lp), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
  const port = w.make('IFCDISTRIBUTIONPORT', w.guid(), w.ownerHistory(), w.L('in'), null, null, w.H(plp), null, 'SINK', 'PIPE', 'NOTDEFINED');
  w.make('IFCRELNESTS', w.guid(), w.ownerHistory(), null, null, w.H(id), [w.H(port)]);
  w.upsertPset(port, CONNECTOR_PSET, [['Key', 'IFCIDENTIFIER', 'c'], ['Domain', 'IFCLABEL', 'pipe'], ['System', 'IFCLABEL', system], ['Size', 'IFCPOSITIVELENGTHMEASURE', 15], ['Flow', 'IFCLABEL', 'in'], ['Fixture', 'IFCLABEL', 'odd']]);
  return { id, ids: [id] };
}));

// `--fixture <file.ifc>`: writes the model tools/bimcraft-test/browser-missing-inputs.mjs opens, then stops.
if (process.argv.includes('--fixture')) {
  const out = process.argv[process.argv.indexOf('--fixture') + 1];
  const B = await building();
  const near_ = diffuser(B, 2000, 2000, 'T-near'), deep = diffuser(B, 9000, 6000, 'T-deep'), fed = diffuser(B, 12000, 0, 'T-fed');
  const a = portAt(B, near_).at, b = portAt(B, deep).at, f = portAt(B, fed).at, z = a[2];
  duct(B, [[0, 0, z], [f[0], f[1], z]]);
  duct(B, [[2000, 0, z], [a[0], a[1], z]]);
  duct(B, [[9000, 0, z], [9000, 3000, z]]);
  duct(B, [[9000, 3000, z], [b[0], b[1], z]]);
  B.go(C.setLoad(fed, { airflowLps: 100 }));
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[0, -3000, 2400], [10000, -3000, 2400]], slope: 0, valves: [{ s: 2000, kind: 'strainer' }] }));
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[4000, -3000, 2400], [4000, -6000, 2400]], slope: 0 }));
  fixtureOn(B, 'cw', 'Basin A', 4000, -6000);
  fs.writeFileSync(out, B.ed.save());
  console.log('written ' + out);
  process.exit(0);
}

console.log('== a duct tree, counted by hand');
{
  const B = await building();
  const near_ = diffuser(B, 3000, 2000, 'T-near'), deep = diffuser(B, 9000, 6000, 'T-deep'), fed = diffuser(B, 12000, 0, 'T-fed');
  const a = portAt(B, near_).at, b = portAt(B, deep).at, f = portAt(B, fed).at, z = a[2];
  // main: source → (tee at x 3000) → (tee at x 9000) → T-fed; T-near one branch off the first tee; T-deep behind a branch and a second run
  duct(B, [[0, 0, z], [f[0], f[1], z]]);
  duct(B, [[3000, 0, z], [a[0], a[1], z]]);
  duct(B, [[9000, 0, z], [9000, 3000, z]]);
  duct(B, [[9000, 3000, z], [b[0], b[1], z]]);
  B.go(C.setLoad(fed, { airflowLps: 100 }));
  const source = [0, 0, z];
  const run = () => MM.findMissing(B.w(), { ducts: { source } });
  const before = C.calcDucts(B.w(), { system: 'supply', source });
  const r = run();
  ok(r.items.map((x) => x.name + ' ' + x.what + ' ' + x.held).join(' | ') === 'T-deep airflow 5 | T-near airflow 3', 'the terminal deep in the tree holds back 4 pieces + itself, the one near the fan 2 + itself; worst first', r.items);
  ok(r.total === 8 && r.items.every((x) => x.check === 'ducts' && x.system === 'supply' && x.guid), 'the total is the sum, each line names its element', r);
  ok(before.res.segs.length === 6 && r.checksEmpty.some((c) => c.check === 'pipes') && r.checksEmpty.some((c) => c.check === 'gas') && r.checksEmpty.some((c) => c.check === 'vent'), 'checks with nothing to read are listed, not thrown', r.checksEmpty);
  B.go(C.setLoad(deep, { airflowLps: 80 }));
  const one = run();
  ok(one.items.length === 1 && one.items[0].name === 'T-near' && one.items[0].held === 3, 'with a value the line is gone', one.items);
  const filled = C.calcDucts(B.w(), { system: 'supply', source });
  ok(filled.res.segs.length === 6, 'and the check reads that terminal: main cut at both tees, two branch pieces', filled.res.segs.length);
  B.ed.undo();
  ok(run().items.length === 2, 'ONE Undo brings the line back');
  // the source guessed: no equipment sends air. It takes the first end of the first run
  const g = MM.findMissing(B.w(), {});
  const src = g.items.find((x) => x.what === 'source');
  ok(g.items[0] === src && src.held === C.calcDucts(B.w(), { system: 'supply' }).res.segs.length && src.name === '' && src.guid, 'a system with no source equipment is one first line that holds back every result row of the system', g.items);
  B.go(C.setLoad(deep, { airflowLps: 80 })); B.go(C.setLoad(near_, { airflowLps: 80 }));
  const none = run();
  ok(!none.items.length && none.total === 0 && none.checksRun === 1, 'nothing missing', none);
}

console.log('== equal counts, order by name; a terminal on no run');
{
  const B = await building();
  const two = diffuser(B, 3000, 2000, 'T-10'), one = diffuser(B, 3000, -2000, 'T-9'), off = diffuser(B, 30000, 30000, 'T-off');
  const a = portAt(B, two).at, b = portAt(B, one).at, z = a[2];
  duct(B, [[0, 0, z], [6000, 0, z]]);
  duct(B, [[3000, 0, z], [a[0], a[1], z]]);
  duct(B, [[3000, 0, z], [b[0], b[1], z]]);
  const r = MM.findMissing(B.w(), { ducts: { source: [0, 0, z] } });
  const by = Object.fromEntries(r.items.map((x) => [x.name, x.held]));
  ok(by['T-off'] === 1, 'a terminal on no run holds back itself only', r.items);
  ok(r.items.length === 3 && by['T-9'] === 3 && by['T-10'] === 3 && r.items[0].name === 'T-9' && r.items.every((x, i) => !i || r.items[i - 1].held > x.held || (r.items[i - 1].held === x.held && r.items[i - 1].name.localeCompare(x.name, 'en', { numeric: true }) < 0)), 'worst first, then by name', r.items.map((x) => [x.name, x.held]));
}

console.log('== a fixture with no fixture units, and no source equipment (pipes); gas with no input');
{
  const B = await building();
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[0, 0, 2400], [10000, 0, 2400]], slope: 0 }));
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[4000, 0, 2400], [4000, 3000, 2400]], slope: 0 }));
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'gas', mat: 'steel', cls: '40', size: '1', points: [[0, 9000, 2400], [8000, 9000, 2400]], slope: 0 }));
  fixtureOn(B, 'cw', 'Basin A', 4000, 3000);
  fixtureOn(B, 'gas', 'Cooker', 8000, 9000);
  const ports = M.readFixturePorts(B.w());
  ok(ports.length === 2, 'two fixtures with a connector', ports);
  const r = MM.findMissing(B.w(), { pipes: { opts: {} }, gas: { sourceKpa: 14 } });
  const line = (w, s) => r.items.find((x) => x.what === w && x.system === s);
  ok(line('units', 'cw')?.name.startsWith('Basin A') && line('units', 'cw').held === 3, 'the fixture without units: the main up to the tee, the branch, and itself', r.items);
  ok(line('gas', 'gas')?.name.startsWith('Cooker') && line('gas', 'gas').held === 2, 'the appliance with no gas input: one piece and itself', r.items);
  ok(line('source', 'cw')?.held === 3 && r.items.indexOf(line('source', 'cw')) < r.items.indexOf(line('units', 'cw')), 'the guessed source of the water system comes first and holds back its three result rows', r.items);
  ok(r.items.every((x) => x.held > 0) && r.total === r.items.reduce((t, x) => t + x.held, 0), 'whole numbers, summed', r.total);
  ok(JSON.stringify(MM.systemsOf(B.w())) === '{"pipes":["cw"],"ducts":[],"gas":["gas"]}', 'the systems read', MM.systemsOf(B.w()));
}

console.log('== a regulator with no outlet pressure');
{
  const B = await building();
  B.go(M.placeRun({ storey: B.lvl, kind: 'pipe', system: 'gas', mat: 'steel', cls: '40', size: '1', points: [[0, 0, 2400], [8000, 0, 2400]], slope: 0, valves: [{ s: 4000, kind: 'regulator' }] }));
  const r = MM.findMissing(B.w(), { gas: { sourceKpa: 14 } });
  const x = r.items.find((i) => i.what === 'outlet');
  ok(x && x.held === 2 && x.show.length > 0, 'the regulator holds back the piece up to it and itself; a click picks the run\'s parts', r.items);
}

console.log('== rooms');
{
  const B = await building();
  B.go(OPS.drawWalls({ storey: B.lvl, segs: [[[0, 0], [5000, 0]], [[5000, 0], [5000, 4000]], [[5000, 4000], [0, 4000]], [[0, 4000], [0, 0]]].map(([a, b]) => ({ a, b })) }));
  const st = { rules: { all: { mode: 'people', ach: 0, perPersonLps: 10, perM2Lps: 0, areaPerPersonM2: 0 } }, limits: {}, people: {} };
  const r = MM.findMissing(B.w(), { vent: st });
  ok(r.items.length === 1 && r.items[0].what === 'people' && r.items[0].check === 'vent' && r.items[0].held === 2, 'a room with no people holds back its row and the totals row', r.items);
  const filled = MM.findMissing(B.w(), { vent: { rules: { all: { mode: 'ach', ach: 1, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 } }, limits: {}, people: {} } });
  ok(!filled.items.length && filled.checksRun === 1, 'by air changes the same room needs nothing', filled);
  // MW.1418: a use with no rates row, and a row with nothing typed
  const { setRoomsUse } = await imp('load-takedown-read.js'), { readRooms } = await imp('ventilation-model.js');
  const space = readRooms(B.w(), st)[0].space;
  B.go(setRoomsUse([B.w().guidOf(space)], 'Lab'));
  const all = { mode: 'ach', ach: 1, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 }, zero = { mode: 'ach', ach: 0, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 };
  const lab = MM.findMissing(B.w(), { vent: { rules: { all }, limits: {}, people: {} } });
  ok(lab.items.length === 1 && lab.items[0].what === 'userate' && lab.items[0].held === 2, 'a use with no rates row is listed', lab.items);
  const z = MM.findMissing(B.w(), { vent: { rules: { all, lab: zero }, limits: {}, people: {} } });
  ok(z.items.length === 1 && z.items[0].what === 'zerorate', 'a row with every rate at zero is listed', z.items);
}

console.log('\n' + good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);

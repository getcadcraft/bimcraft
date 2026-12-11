#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-connectors.mjs — connectors on families: the recipe reads and refuses them (family-model.js), the editor's
 * changes keep them right (family-edit.js), and every placed element gets them as IfcDistributionPort (family-ops.js) that
 * follow its size, its family and its deletion, one undo step each; pipe runs drawn from a connector, or an element placed
 * where a run ends, are connected to its port (mep-model.js). On a new building made here (IFC4, mm); no other files.
 *   node bin/test-bimcraft-connectors.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const I18N = await import(pathToFileURL(path.join(APP, 'i18n.js')).href);
I18N.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const FM = await imp('family-model.js');
const FE = await imp('family-edit.js');
const FO = await imp('family-ops.js');
const M = await imp('mep-model.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const dec = (b) => new TextDecoder().decode(b);
const count = (txt, re) => (txt.match(re) || []).length;
const danglingRefs = (txt) => {
  const defined = new Set([...txt.matchAll(/^#(\d+)=/gm)].map((m) => m[1])), out = new Set();
  for (const line of txt.split('\n')) for (const m of line.replace(/^#\d+=/, '').replace(/'(?:[^']|'')*'/g, '').matchAll(/#(\d+)/g)) if (!defined.has(m[1])) out.add('#' + m[1]);
  return [...out];
};
async function building() {
  const text = N.newBuilding({ name: 'Connectors', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-10-23T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng);
  return { ed, levels: OPS.snapshotModel(ed).levels, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
}

// a basin on a stand: water in at the back, the drain out of its bottom
const basin = () => ({
  format: 'cadcraft-family', version: 1, key: 'fam-testbasin', name: 'Test basin', kind: 'fixture', host: 'none', ifc: { class: 'IfcSanitaryTerminal' },
  params: [{ key: 'Width', kind: 'length', value: 500 }, { key: 'Depth', kind: 'length', value: 400 }, { key: 'Height', kind: 'length', value: 850 }],
  solids: [{ id: 's1', op: 'box', x0: '(-Width / 2)', y0: '0', z0: '0', x1: '(Width / 2)', y1: 'Depth', z1: 'Height', style: 'stone' }], booleans: [],
  connectors: [
    { id: 'c1', name: 'Cold water', domain: 'pipe', system: 'cw', x: '(Width / 4)', y: 'Depth', z: '550', dir: '+y', size: '20', flow: 'in' },
    { id: 'c2', name: 'Drain', domain: 'pipe', system: 'san', x: '0', y: '(Depth / 2)', z: '0', dir: '-z', size: '40', flow: 'out' },
  ],
});

// ============================================================================================ the recipe
console.log('== connectors in a recipe (family-model.js)');
let r = FM.readFamily(basin());
ok(r.ok && r.family.connectors.length === 2 && r.family.connectors[1].dir === '-z' && r.family.connectors[1].flow === 'out', 'a family with two connectors reads', JSON.stringify(r.errors));
const plain = FM.readFamily({ ...basin(), connectors: undefined });
ok(plain.ok && !('connectors' in plain.family), 'a family without connectors keeps no "connectors" field (its stored recipe is as before)');
const refused = (patch) => FM.readFamily({ ...basin(), connectors: [{ ...basin().connectors[0], ...patch }] });
ok(refused({ dir: 'up' }).errors[0]?.key === 'fam.err.connfield' && refused({ dir: 'up' }).errors[0].fill.field === 'dir', 'a way out that is not one of the six: refused, naming the field');
ok(refused({ domain: 'wire' }).errors[0]?.key === 'fam.err.connector', 'a domain other than pipe or duct: refused');
ok(refused({ system: 'Cold Water!' }).errors[0]?.key === 'fam.err.connfield', 'a system key that is not a key: refused');
ok(refused({ x: 'Widht / 2' }).errors[0]?.key === 'fam.err.unknown', 'an expression naming an unknown parameter: refused');
const doorRecipe = { format: 'cadcraft-family', version: 1, key: 'fam-d', name: 'D', kind: 'door', host: 'wall', base: 'door-single',
  params: [{ key: 'Width', kind: 'length', value: 900 }, { key: 'Height', kind: 'length', value: 2100 }], solids: basin().solids, booleans: [] };
const door = FM.readFamily({ ...doorRecipe, connectors: basin().connectors });
ok(!door.ok && door.errors.some((e) => e.key === 'fam.err.connhosted'), 'connectors on a door or window family: refused (fam.err.connhosted)');
const tooMany = FM.readFamily({ ...basin(), connectors: Array.from({ length: 25 }, (_, i) => ({ ...basin().connectors[0], id: 'c' + (i + 1) })) });
ok(tooMany.errors.some((e) => e.key === 'fam.err.toomany' && e.fill.what === 'connectors'), 'more than 24 connectors: refused');
const fam = r.family;
let ev = FM.evaluateFamily(fam, { Width: 800, Depth: 500 });
ok(ev.ok && near(ev.connectors[0].p[0], 200) && near(ev.connectors[0].p[1], 500) && near(ev.connectors[0].p[2], 550) && ev.connectors[0].dir.join() === '0,1,0' && ev.connectors[1].size === 40,
  'evaluated at 800 × 500: cold water at (200, 500, 550) out along +y; the drain 40 mm', JSON.stringify(ev.connectors?.[0]));
ok(FM.evaluateFamily({ ...fam, connectors: [{ ...fam.connectors[0], size: '(Width - Width)' }] }).error?.key === 'fam.err.connsize', 'a connector whose size comes out 0: refused (fam.err.connsize)');

// ============================================================================================ editing
console.log('== editing connectors (family-edit.js)');
let e = FE.addConnector(fam, { domain: 'duct', system: 'exhaust' });
ok(e.ok && e.id === 'c3' && e.fam.connectors[2].domain === 'duct' && e.fam.connectors[2].system === 'exhaust' && fam.connectors.length === 2, 'add a duct connector: c3, the recipe passed in unchanged');
e = FE.setConnector(e.fam, 'c3', { z: 'Height', dir: '+z', size: 125, name: 'Hood' });
ok(e.ok && e.fam.connectors[2].z === 'Height' && e.fam.connectors[2].size === '125' && e.fam.connectors[2].name === 'Hood', 'set its height to a parameter, its size to a number, its name');
ok(FE.setConnector(e.fam, 'c3', { z: 'Nope' }).error?.key === 'fam.err.unknown' && FE.setConnector(e.fam, 'c3', { dir: 'sideways' }).error?.key === 'fam.err.connfield', 'an unknown name or way out: refused');
ok(FE.removeParam(e.fam, 'Height').error?.key === 'fam.err.paramused' && /Hood z/.test(FE.removeParam(e.fam, 'Height').error.fill.where), 'a parameter a connector uses cannot be removed (the connector is named)');
const ren = FE.renameParam(e.fam, 'Depth', 'D');
ok(ren.ok && ren.fam.connectors[0].y === 'D' && ren.fam.connectors[1].y === '(D / 2)', 'renaming a parameter rewrites the connectors that use it');
e = FE.removeConnector(e.fam, 'c3');
ok(e.ok && e.fam.connectors.length === 2, 'remove a connector');
const two = FE.removeConnector(FE.removeConnector(fam, 'c1').fam, 'c2');
ok(two.ok && !('connectors' in two.fam), 'removing the last one leaves no "connectors" field');
ok(FE.addConnector(doorRecipe).error?.key === 'fam.err.connhosted', 'no connector can be added to a hosted family');

// ============================================================================================ ports on placed elements
console.log('== ports on placed elements (family-ops.js, IFC4 mm)');
const B = await building();
const { ed, levels } = B;
const L1 = levels[0].guid;
ed.modelChange(FO.importFamily(basin()), { label: 'Import' });
const n0 = ed.changes.length;
ed.modelChange(FO.placeFamily({ storey: L1, family: 'fam-testbasin', x: 1000, y: 2000, rot: 90, guid: 'basin0000000000000001' }), { label: 'Place' });
ok(ed.changes.length === n0 + 1, 'placed: one undo step');
let w = B.w();
FO.familyWriter(w);
const el = w.byGuidAny('basin0000000000000001');
let ports = FO.elementPorts(w, el);
ok(ports.length === 2, 'the element has its two ports', String(ports.length));
const st = w.api.GetLine(w.mid, levels[0].id, false).ObjectPlacement.value;
const at = (pid) => { const M = w.relMatrix(st, w.api.GetLine(w.mid, pid, false).ObjectPlacement.value); return { p: [M[12], M[13], M[14]], z: [M[8], M[9], M[10]] }; };
const byKey = (k) => ports.find((p) => w.readPset(p, FM.CONNECTOR_PSET)?.Key === k);
let cw = at(byKey('c1')), dr = at(byKey('c2'));
// turned 90°: the family's +x is the level's +y, its +y the level's −x
ok(near(cw.p[0], 1000 - 400) && near(cw.p[1], 2000 + 125) && near(cw.p[2], 550) && near(cw.z[0], -1, 1e-9), 'cold water at (600, 2125, 550) in the level, its Z (the way out) along the level\'s −x (the element is turned 90°)', JSON.stringify(cw));
ok(near(dr.p[0], 1000 - 200) && near(dr.p[1], 2000) && near(dr.z[2], -1, 1e-9), 'the drain at (800, 2000, 0), pointing down');
let txt = dec(ed.save());
ok(count(txt, /IFCDISTRIBUTIONPORT\(/g) === 2 && /IFCDISTRIBUTIONPORT\([^;]*\.SINK\.,\.PIPE\.,\.DOMESTICCOLDWATER\.\)/.test(txt) && /IFCDISTRIBUTIONPORT\([^;]*\.SOURCE\.,\.PIPE\.,\.SEWAGE\.\)/.test(txt),
  'IfcDistributionPort: SINK / PIPE / DOMESTICCOLDWATER for the tap, SOURCE / PIPE / SEWAGE for the drain');
ok(/IFCRELNESTS\('[^']*',#\d+,\$,\$,#\d+,\(#\d+,#\d+\)\)/.test(txt) && count(txt, /'CadCraft_Connector'/g) === 2 && /IFCPOSITIVELENGTHMEASURE\(40\.\)/.test(txt), 'nested on the element; each with CadCraft_Connector (its key, system, size 40)');
ok(danglingRefs(txt).length === 0, 'no reference to a missing line', danglingRefs(txt).join(' '));

// another size: the ports follow
ed.modelChange(FO.newSize('fam-testbasin', { name: 'Wide', values: { Width: 900, Depth: 400, Height: 850 } }), { label: 'Size' });
w = B.w(); FO.familyWriter(w);
const wide = FO.readFamilies(w).find((f) => f.key === 'fam-testbasin').sizes.find((s) => s.name === 'Wide');
ed.modelChange(FO.setFamilySize(['basin0000000000000001'], wide.guid), { label: 'Resize' });
w = B.w(); FO.familyWriter(w);
ports = FO.elementPorts(w, w.byGuidAny('basin0000000000000001'));
cw = at(ports.find((p) => w.readPset(p, FM.CONNECTOR_PSET)?.Key === 'c1'));
txt = dec(ed.save());
ok(ports.length === 2 && near(cw.p[1], 2000 + 225) && count(txt, /IFCDISTRIBUTIONPORT\(/g) === 2, 'another size (900 wide): still two ports, the tap now 225 off the middle; the old ports are gone');

// the family saved with a connector moved: every element's ports follow
const edited = FE.setConnector(FM.familyFor(w, 'fam-testbasin'), 'c2', { z: '100' });
ed.modelChange(FO.saveFamily(edited.fam), { label: 'Save family' });
w = B.w(); FO.familyWriter(w);
ports = FO.elementPorts(w, w.byGuidAny('basin0000000000000001'));
ok(near(at(ports.find((p) => w.readPset(p, FM.CONNECTOR_PSET)?.Key === 'c2')).p[2], 100) && count(dec(ed.save()), /IFCDISTRIBUTIONPORT\(/g) === 2, 'the family saved with its drain 100 up: the element\'s drain port moved with it');

// undo and redo
ed.undo();
w = B.w(); FO.familyWriter(w);
ports = FO.elementPorts(w, w.byGuidAny('basin0000000000000001'));
ok(near(at(ports.find((p) => w.readPset(p, FM.CONNECTOR_PSET)?.Key === 'c2')).p[2], 0), 'undo: the drain port is back at 0');
ed.redo();

// deleted: its ports go with it
ed.modelChange(FO.removeFamilyElements(['basin0000000000000001']), { label: 'Delete' });
txt = dec(ed.save());
ok(count(txt, /IFCDISTRIBUTIONPORT\(/g) === 0 && count(txt, /'CadCraft_Connector'/g) === 0 && danglingRefs(txt).length === 0, 'the element deleted: its ports and their sets go too, nothing left dangling');

// the file opens again
const eng2 = await quiet(IfcModel.create)(WebIFC, null);
ed.undo();
const m2 = await quiet((b) => eng2.load(b))(ed.save());
ok(m2.elements >= 1, 'the file with ports opens again (' + m2.elements + ' elements)');

// ============================================================================================ runs from connectors
console.log('== pipe runs and connectors (mep-model.js)');
const C = await building();
const L1c = C.levels[0].guid;
C.ed.modelChange(FO.importFamily(basin()), { label: 'Import' });
C.ed.modelChange(FO.placeFamily({ storey: L1c, family: 'fam-testbasin', x: 1000, y: 1000, rot: 0, guid: 'basin0000000000000002' }), { label: 'Place' });
let fx = M.readFixturePorts(C.w());
const drain = fx.find((q) => q.key === 'c2');
ok(fx.length === 2 && drain && near(drain.p[0], 1000) && near(drain.p[1], 1200) && near(drain.dir[2], -1, 1e-9) && drain.system === 'san' && near(drain.size, 40) && drain.flow === 'out' && !drain.connected,
  'readFixturePorts: the basin\'s drain at (1000, 1200, 0) in its level, pointing down, sanitary, 40 mm, out, free', JSON.stringify(drain));
// a drain from the basin: down 400, then along x (as the Pipe tool draws it when started on the connector)
const n1 = C.ed.changes.length;
C.ed.modelChange(M.placeRun({ storey: L1c, kind: 'pipe', system: 'san', mat: 'pvc', cls: '40', size: '1-1/2', slope: 0, points: [[1000, 1200, 0], [1000, 1200, -400], [3000, 1200, -400]] }), { label: 'Pipe run' });
fx = M.readFixturePorts(C.w());
let tx = dec(C.ed.save());
ok(C.ed.changes.length === n1 + 1 && fx.find((q) => q.key === 'c2').connected && !fx.find((q) => q.key === 'c1').connected, 'a drain drawn from the connector: one undo step; the drain port is connected, the tap is still free');
const drainId = fx.find((q) => q.key === 'c2').id;
ok(new RegExp('IFCRELCONNECTSPORTS[(][^;]*#' + drainId + '[,)]').test(tx) && danglingRefs(tx).length === 0, 'IfcRelConnectsPorts names the basin\'s drain port');
// a second basin placed where a cold-water run already ends: connected when placed
C.ed.modelChange(M.placeRun({ storey: L1c, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[5125, 4000, 550], [5125, 1400, 550]] }), { label: 'Pipe run' });
C.ed.modelChange(FO.placeFamily({ storey: L1c, family: 'fam-testbasin', x: 5000, y: 1000, rot: 0, guid: 'basin0000000000000003' }), { label: 'Place' });
fx = M.readFixturePorts(C.w());
const tap2 = fx.find((q) => q.owner !== drain.owner && q.key === 'c1');
ok(tap2 && near(tap2.p[0], 5125) && near(tap2.p[1], 1400) && tap2.connected, 'a basin placed with its tap on the end of a cold-water run: connected to it', JSON.stringify(tap2));
// the run deleted: the connector is free again, nothing dangling
const cwRun = M.readRuns(C.w()).find((r) => r.system === 'cw');
C.ed.modelChange(M.removeRuns([cwRun.guid]), { label: 'Delete' });
fx = M.readFixturePorts(C.w());
tx = dec(C.ed.save());
ok(!fx.find((q) => q.id === tap2.id).connected && danglingRefs(tx).length === 0, 'the run deleted: the basin\'s tap is free again, nothing left dangling');
C.ed.undo();
ok(M.readFixturePorts(C.w()).find((q) => q.id === tap2.id)?.connected, 'undo: connected again');
// moved off: a run no longer touching is not connected when it is made again
C.ed.modelChange(M.changeRun(M.readRuns(C.w()).find((r) => r.system === 'san').guid, { points: [[1000, 1300, 0], [1000, 1300, -400], [3000, 1300, -400]] }), { label: 'Change' });
ok(!M.readFixturePorts(C.w()).find((q) => q.key === 'c2' && q.owner === drain.owner).connected, 'the drain run moved 100 off the connector: no longer connected');

console.log('== loose fittings (mep/loose-fittings.js, MW.533)');
const LF = await imp('mep/loose-fittings.js');
{
  const fit = (id, at, o = {}) => ({ id, storey: 1, at, size: 0, ports: o.ports === undefined ? [{ at, size: 50, connected: !!o.conn }] : o.ports });
  const anc = (owner, at) => ({ owner, storey: 1, at });
  // connected: a port is linked, so never loose even with nothing near
  ok(LF.findLoose([fit(1, [0, 0, 0], { conn: true })], []).length === 0, 'a fitting with a connected port is not loose');
  // touching with no links: a run end 30 mm away, within its own size 50
  ok(LF.findLoose([fit(2, [0, 0, 0])], [anc(9, [30, 0, 0])]).length === 0, 'touching a run end with no links: kept');
  // standing alone: nearest port 500 mm away
  ok(LF.findLoose([fit(3, [0, 0, 0])], [anc(9, [500, 0, 0])]).join() === '3', 'standing alone: loose');
  // its own ports never count; another fitting\'s port does
  ok(LF.findLoose([fit(4, [0, 0, 0])], [anc(4, [10, 0, 0])]).join() === '4', 'its own port is not a neighbour');
  ok(LF.findLoose([fit(5, [0, 0, 0])], [anc(6, [10, 0, 100])]).join() === '5', 'out of reach in height: loose');
  ok(LF.findLoose([fit(5, [0, 0, 0])], [anc(6, [10, 0, 10])]).length === 0, 'another fitting\'s port in reach: kept');
  // another storey does not count
  ok(LF.findLoose([fit(7, [0, 0, 0])], [{ owner: 9, storey: 2, at: [0, 0, 0] }]).join() === '7', 'a port on another level is not a neighbour');
  // no ports: judged at its placement point at the default size
  ok(LF.findLoose([fit(8, [0, 0, 0], { ports: [] })], []).join() === '8', 'no ports and nothing near: loose');
  ok(LF.findLoose([fit(8, [0, 0, 0], { ports: [] })], [anc(9, [LF.DEFAULT_SIZE - 1, 0, 0])]).length === 0, 'no ports, a run end inside the default reach: kept');
  // a model with no links at all, every fitting touching its runs: nothing listed
  ok(LF.findLoose([fit(10, [0, 0, 0]), fit(11, [1000, 0, 0])], [anc(20, [20, 0, 0]), anc(21, [1010, 0, 0])]).length === 0, 'no links anywhere, all touching: not emptied');
}
{
  // a model drawn here: its fittings belong to their run and are never listed, before and after deleting a run
  const D = await building();
  const S = D.levels[0].guid;
  D.ed.modelChange(M.placeRun({ storey: S, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[0, 0, 550], [2000, 0, 550], [2000, 2000, 550]] }), { label: 'Pipe run' });
  D.ed.modelChange(M.placeRun({ storey: S, kind: 'pipe', system: 'hw', mat: 'copper', cls: 'L', size: '1/2', points: [[0, 500, 550], [2000, 500, 550], [2000, 2500, 550]] }), { label: 'Pipe run' });
  ok(LF.readLoose(D.w()).length === 0, 'drawn here: no loose fittings');
  D.ed.modelChange(M.removeRuns([M.readRuns(D.w())[0].guid]), { label: 'Delete' });
  ok(LF.readLoose(D.w()).length === 0, 'drawn here, a run deleted: still none');
  const CC = await imp('mep/connections.js');
  ok(!CC.checkConnections(D.w()).issues.some((i) => i.code === 'loose'), 'Check connections shows no loose line for a drawn model');
}
{
  // the made-for-it IFC (tools/bimcraft-test/loose-fixture.mjs): three bends alone; a linked one, a touching one, a valve and a manifold kept
  const { looseFixtureIfc } = await import(pathToFileURL(path.join(ROOT, 'tools/bimcraft-test/loose-fixture.mjs')).href);
  const open = async (text) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(new TextEncoder().encode(text)); const ed = new IfcEditor(WebIFC, eng); return { ed, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) }; };
  const F = await open(await looseFixtureIfc());
  const found = LF.readLoose(F.w());
  ok(found.length === 3 && found.every((f) => f.kind === 'BEND'), 'fixture IFC: three loose bends, not the linked, touching, valve or manifold ones', JSON.stringify(found.map((f) => f.kind)));
  const CC2 = await imp('mep/connections.js');
  const line = CC2.checkConnections(F.w()).issues.find((i) => i.code === 'loose');
  ok(line && line.fill.n === 3 && line.ids.length === 3, 'Check connections: one line "Loose fittings: 3"');
  const n0 = F.ed.changes.length;
  F.ed.modelChange(LF.removeLoose(found.map((f) => f.id)), { label: 'Remove loose fittings' });
  ok(F.ed.changes.length === n0 + 1 && LF.readLoose(F.w()).length === 0 && danglingRefs(dec(F.ed.save())).length === 0, 'removed in one undo step, nothing dangling');
  F.ed.undo();
  ok(LF.readLoose(F.w()).length === 3, 'one Undo brings all three back');
  const F2 = await open(await looseFixtureIfc({ nolinks: true }));
  ok(LF.readLoose(F2.w()).length === 0 && !CC2.checkConnections(F2.w()).issues.some((i) => i.code === 'loose'), 'no port links, every fitting touching: nothing listed');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-type-eaves-test.mjs — MW.1708: the eaves a roof type keeps (validateAssembly, addRoof, Apply to roofs of this type, save and
 * reopen) and the fascia boards and soffits of mansard, barrel and profile-shaped roofs. DOM-free: node tools/bimcraft-test/roof-type-eaves-test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const V = (p) => JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', p)).href);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const m = { 'manifold-3d': ${V('manifold-3d/current/manifold.js')}, proj4: ${V('proj4/current/proj4.esm.min.js')}, three: ${V('three/current/three.module.js')}, delaunator: ${V('delaunator/current/index.js')}, 'robust-predicates': ${V('robust-predicates/current/index.js')} };
  return m[spec] ? { url: m[spec], shortCircuit: true } : next(spec, ctx);
}`), import.meta.url);
const imp = (f) => import(path.join(APP, f));
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const own = path.join(APP, 'ifc/api.js');
const WebIFC = await import(fs.existsSync(own) ? own : path.join(ROOT, 'lib/ifc/api.js'));
const [{ IfcModel }, OPS, MS, { IfcEditor }, { ModelWriter }, N, UT, TO, WA, ET, RE] = await Promise.all(['ifc-model.js', 'model-ops.js', 'model-slabs.js', 'ifc-edit.js', 'model-write.js', 'new-model.js', 'ifc-util.js', 'element-type-ops.js', 'wall-assemblies.js', 'element-types.js', 'roof-eaves.js'].map(imp));

let good = 0, bad = 0;
const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' ' + JSON.stringify(d) : '')); };
const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
const quiet = (f) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await f(...a); } finally { console.log = l; console.warn = w; } };

async function open(bytes) {
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(bytes);
  const ed = new IfcEditor(WebIFC, eng);
  return { ed, W: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
}
async function building() {
  const c = await open(new TextEncoder().encode(N.newBuilding({ name: 'Eaves', levels: N.stackLevels(3, 3000, (i) => 'Level ' + (i + 1)), fileName: 'e.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const lv = OPS.snapshotModel(c.ed).levels[1];
  const box = (x0) => c.ed.modelChange(OPS.drawWalls({ storey: lv.guid, segs: [[[0, 0], [8000, 0]], [[8000, 0], [8000, 6000]], [[8000, 6000], [0, 6000]], [[0, 6000], [0, 0]]].map(([a, b]) => ({ a: [a[0] + x0, a[1]], b: [b[0] + x0, b[1]] })), typeKey: 'ext-2x6', height: 2700, extSide: 'right' }));
  return { ...c, lv, box };
}
const roofsOf = (c) => MS.readDerived(c.W()).roofs;
const count = (c, cls) => UT.ids(c.ed.api, c.ed.mid, cls).length;

console.log('== The type record');
const layers = [{ mat: 'generic', t: 250, function: 'structure', core: true }];
const rec = WA.validateAssembly({ version: 1, key: 'roof-a', name: 'A', layers, eaves: { overhang: 600, rake: 300, fasciaHeight: 200, soffit: true, other: 1 } });
ok(JSON.stringify(rec.eaves) === JSON.stringify({ overhang: 600, rake: 300, fasciaHeight: 200, soffit: true }), 'a roof type keeps the four eave fields', rec.eaves);
ok(!('eaves' in WA.validateAssembly({ version: 1, key: 'roof-a', name: 'A', layers })) && !('eaves' in WA.validateAssembly({ version: 1, key: 'floor-a', name: 'A', layers, eaves: { overhang: 1 } })), 'a type without eaves, and a floor type, have no eaves field');
ok(JSON.stringify(RE.cleanEaves({ overhang: -1, rake: 'x', soffit: false })) === '{"soffit":false}', 'out of range numbers are left out');

console.log('== Keep, new roofs, apply');
const c = await building();
c.box(0);
c.ed.modelChange(OPS.placeRoof({ storey: c.lv.guid, seed: [4000, 3000], pitch: 30, overhang: 600, rake: 300, fascia: 200, soffit: true, gables: [1, 3] }));
const gen = ET.elementType('roof', 'roof-generic', c.W());
c.ed.modelChange(TO.saveElementType({ ...gen, eaves: RE.eavesOfRoof(roofsOf(c)[0]), gutters: { on: true, width: 150 } }, [roofsOf(c)[0].guid]));
const ty = () => ET.elementType('roof', 'roof-generic', c.W());
ok(ty().eaves?.overhang === 600 && ty().eaves.rake === 300 && ty().eaves.fasciaHeight === 200 && ty().eaves.soffit === true && ty().gutters?.width === 150, 'kept on the type: eaves and gutters together', ty().eaves);
const r0 = roofsOf(c)[0];
const pset = c.W().readPset(ty().id, 'CadCraft_RoofType');
const set = WA.readAssemblyRecords(c.W(), 'roof')[0];
ok(!!set && !set.issue, 'the type record reads back without an issue', set?.message);
c.box(20000);
c.ed.modelChange(OPS.placeRoof({ storey: c.lv.guid, seed: [24000, 3000], pitch: 30, gables: [1, 3], typeKey: 'roof-generic' }));
let r1 = roofsOf(c)[1];
ok(near(r1.overhang, 600) && near(r1.rake, 300) && near(r1.fascia, 200) && r1.soffit === true, 'a new roof of the type given nothing takes the type\'s eaves', [r1.overhang, r1.rake, r1.fascia, r1.soffit]);
c.ed.modelChange(OPS.changeDerived([r1.guid], { overhang: 700 }));
c.ed.modelChange(OPS.placeRoof({ storey: c.lv.guid, seed: [24000, 3000], pitch: 30, overhang: 100, fascia: 0, soffit: false, typeKey: 'roof-generic' }));
const r2 = roofsOf(c)[2];
ok(near(r2.overhang, 100) && r2.fascia === 0 && r2.soffit === false, 'what the caller passes wins over the type', [r2.overhang, r2.fascia, r2.soffit]);
c.ed.undo();
// one edge with its own overhang on the first roof, then the type goes to 450
c.ed.modelChange(OPS.changeDerived([r0.guid], { edges: '@x=g', gables: [1, 3] }));
const walls = OPS.snapshotModel(c.ed).walls.filter((w) => w.a[0] < 9000 && w.b[0] < 9000 && Math.abs(w.a[1]) < 1 && Math.abs(w.b[1]) < 1);
const east = OPS.snapshotModel(c.ed).walls.filter((w) => Math.abs(w.a[0] - 8000) < 1 && Math.abs(w.b[0] - 8000) < 1), west = OPS.snapshotModel(c.ed).walls.filter((w) => Math.abs(w.a[0]) < 1 && Math.abs(w.b[0]) < 1);
c.ed.modelChange(OPS.changeDerived([r0.guid], { edges: `${walls[0].guid}=p::900;${east[0].guid}=g;${west[0].guid}=g`, gables: [] }));
c.ed.modelChange(TO.saveElementType({ ...ty(), eaves: { ...ty().eaves, overhang: 450 } }));
ok(near(roofsOf(c)[0].overhang, 600), 'saving the type does not move roofs by itself', roofsOf(c)[0].overhang);
let rep = null;
const n0 = c.ed.changes.length, ap = TO.applyRoofType('roof-generic');
c.ed.modelChange((e) => { const r = ap(e); rep = r.rep; return r; });
const after = roofsOf(c);
ok(c.ed.changes.length === n0 + 1, 'Apply is one undo step');
ok(rep.changed === 2 && rep.total === 2 && rep.edges === 1, 'two roofs changed, one edge keeps its own overhang', rep);
ok(after.every((r) => near(r.overhang, 450) && r.gutters?.width === 150) && /=p::900/.test(after[0].edges), 'both roofs follow the type and take its gutters; the edge keeps 900', after.map((r) => [r.overhang, r.edges]));
c.ed.undo();
ok(near(roofsOf(c)[0].overhang, 600) && near(roofsOf(c)[1].overhang, 700), 'one Undo restores both', roofsOf(c).map((r) => r.overhang));

console.log('== Save and open again');
const bytes = c.ed.save();
const txt = new TextDecoder().decode(bytes);
ok(/EavesOverhang/.test(txt) && /GableOverhang/.test(txt), 'the eaves are plain properties on the type too');
const d = await open(bytes);
const t2 = ET.elementType('roof', 'roof-generic', d.W());
ok(t2.eaves?.overhang === 450 && t2.eaves.rake === 300 && t2.eaves.soffit === true && t2.gutters?.width === 150, 'opened again: the type keeps eaves and gutters', t2.eaves);
ok(roofsOf(d).map((r) => Math.round(r.overhang)).join() === '600,700' && roofsOf(d).every((r) => near(r.fascia, 200)), 'opened again: the roofs keep their values', roofsOf(d).map((r) => r.overhang));

console.log('== Boards and soffits on the other shapes');
const RR = await imp('res-roof.js');
const square = [[0, 0], [8000, 0], [8000, 6000], [0, 6000]];
const shapes = { mansard: { kind: 'mansard', lower: 70, upper: 20, brk: 1800 }, barrel: { kind: 'barrel', rise: 1500 }, profile: { kind: 'profile', section: [[0, 0], [0.5, 1500], [1, 0]], width: 6000 } };
for (const [name, shape] of Object.entries(shapes)) {
  const kinds = RR.edgeKinds(square, [], { pitch: 30, overhang: 600, shape });
  const p = RR.roofGeometry(square, kinds, { thickness: 200, plate: 2700, fascia: 200, soffit: true });
  const eaves = name === 'mansard' ? 4 : 2;
  ok(!p.error && p.fascia.filter((x) => x.board).length === eaves && p.soffit.length === eaves, name + ': a board and a soffit on every eave', p.error || [p.fascia.length, p.soffit.length]);
  ok(!p.error && p.soffit.every((s) => s.z <= 2700 + 1 && p.fascia.some((f) => f.edge === s.edge && s.z <= f.a[2] - 200 + 0.5)), name + ': each soffit is level, at or below the board\'s foot and the plate', p.error || p.soffit.map((s) => s.z));
  const off = RR.roofGeometry(square, kinds, { thickness: 200, plate: 2700, fascia: 0, soffit: false });
  ok(!off.error && !off.soffit.length && off.fascia.every((x) => !x.board), name + ': off = none');
  const flush = RR.roofGeometry(square, RR.edgeKinds(square, [], { pitch: 30, overhang: 0, shape }), { thickness: 200, plate: 2700, fascia: 200, soffit: true });
  ok(!flush.error && !flush.soffit.length, name + ': no soffit without an overhang', flush.error || flush.soffit.length);
}
for (const [name, shape] of [['mansard', shapes.mansard], ['barrel', shapes.barrel]]) {
  const b = await building();
  b.box(0);
  b.ed.modelChange(OPS.placeRoof({ storey: b.lv.guid, seed: [4000, 3000], overhang: 600, fascia: 200, soffit: true, shape }));
  const mem = () => UT.ids(b.ed.api, b.ed.mid, 'IFCMEMBER').filter((id) => b.W().readPset(id, 'CadCraft_Fascia'));
  ok(mem().length === 1 && count(b, 'IFCCOVERING') === 1, name + ': the file has the fascia member and the soffit covering', [mem().length, count(b, 'IFCCOVERING')]);
  const q = b.W().readPset(mem()[0], 'CadCraft_Fascia');
  ok(q && q.EaveLength > 15000 && near(q.Height, 200), name + ': the board\'s height and length are in the file', q);
  const e2 = await open(b.ed.save());
  ok(count(e2, 'IFCCOVERING') === 1 && near(roofsOf(e2)[0].fascia, 200) && roofsOf(e2)[0].soffit, name + ': opened again with both');
  b.ed.modelChange(OPS.changeDerived([roofsOf(b)[0].guid], { fascia: 0, soffit: false }));
  ok(mem().length === 0 && count(b, 'IFCCOVERING') === 0, name + ': off takes both away', [mem().length, count(b, 'IFCCOVERING')]);
}
console.log(`\n${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);

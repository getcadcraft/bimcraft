/* SPDX-License-Identifier: Apache-2.0 */
/**
 * A second unit in brackets on a dimension (MU.2): 12'-6" [381 cm]. The words, the drawing's setting and a dimension's own,
 * saving and opening, the ops that write a dimension again, and the DXF and DWG alternate units. Node only, no libraries.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// the public repo keeps the build in app/ (this file in tests/); the site keeps it in public_html/assets/apps/bimcraft/dev (this file in bin/)
const app = [path.join(here, '../app'), path.join(here, '../../app'), path.join(here, '../public_html/assets/apps/bimcraft/dev')]
  .find((d) => fs.existsSync(path.join(d, 'model-tools.js')));
const load = (f) => import(pathToFileURL(path.join(app, f)));
const WebIFC = await load('ifc/api.js');
const [{ IfcModel }, N, OPS, { IfcEditor }, { ModelWriter }, PA, WD, DU, CAD] = await Promise.all(['ifc-model.js', 'new-model.js', 'model-ops.js',
  'ifc-edit.js', 'model-write.js', 'plan-annos.js', 'wall-dimensions.js', 'dim-units.js', 'plan-cad.js'].map(load));
const DA = await load('dim-alt.js');
const quiet = (fn) => async (...a) => { const l = console.log; console.log = () => {}; try { return await fn(...a); } finally { console.log = l; } };
const open = async (bytes) => {
  const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes);
  const ed = new IfcEditor(WebIFC, eng);
  return { ed, W: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
};
const building = () => new TextEncoder().encode(N.newBuilding({ name: 'Two units', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'u.ifc', now: new Date('2026-12-01T12:00:00Z') }));
const pt = (p) => ({ k: 'p', p });

// ---- the words
let { ed, W } = await open(building());
const L = OPS.snapshotModel(ed).levels[0];
const view = 'plan:' + L.guid;
const annos = () => PA.readPlanAnnos(W());
const anno = (kind) => annos().find((a) => a.kind === kind);
const words = (kind, units = 'ftin') => {
  const g = PA.annoGeometry(anno(kind), PA.planContext(W(), L.id), { ratio: 50, units });
  return g.dims.length ? g.dims.map((d) => d.text) : [g.text];
};
ed.modelChange(PA.savePlanAnno({ kind: 'dim', view, level: L.guid, axis: 'x', offset: -400, refs: [pt([0, 0]), pt([3810, 0])] }));
ed.modelChange(PA.savePlanAnno({ kind: 'chain', view, level: L.guid, axis: 'x', offset: -900, overall: true, refs: [pt([0, 0]), pt([1524, 0]), pt([3810, 0])] }));
ed.modelChange(PA.savePlanAnno({ kind: 'spot', view, level: L.guid, ref: pt([0, 0]), z: 3810 }));
assert.deepEqual(words('dim'), ['12\'-6"'], 'no second unit: the words as before');
const steps = ed.changes.length;
ed.modelChange(DU.saveDrawingAlt('cm'));
assert.equal(ed.changes.length, steps + 1, 'the drawing\'s second unit is one undo step');
assert.equal(DA.readDrawingAlt(W()), 'cm');
assert.deepEqual(words('dim'), ['12\'-6" [381 cm]']);
assert.deepEqual(words('chain'), ['5\'-0" [152.4 cm]', '7\'-6" [228.6 cm]', '12\'-6" [381 cm]'], 'every part of a chain and its overall line');
assert.deepEqual(words('spot'), ['+12\'-6" [+3.810 m]'], 'a spot level');
assert.deepEqual(words('dim', 'mm'), ['3810 [381 cm]']);
assert.deepEqual(words('dim', 'cm'), ['381'], 'the drawing\'s own unit is not written twice');
assert.deepEqual(words('spot', 'mm'), ['+3.810'], 'metric levels read in metres: not repeated in brackets');
ed.undo();
assert.equal(DA.readDrawingAlt(W()), '');
assert.deepEqual(words('dim'), ['12\'-6"'], 'undo takes it back');
ed.redo();
assert.deepEqual(words('dim'), ['12\'-6" [381 cm]']);

// ---- a dimension's own choice, over the drawing's
const own = (patch) => {
  const { id, guid, storey, geometry, issue, ...spec } = anno('dim');
  ed.modelChange(PA.savePlanAnno({ ...spec, alt: undefined, units: undefined, ...patch, guid, level: L.guid }));
};
own({ alt: 'none' });
assert.equal(anno('dim').alt, 'none');
assert.deepEqual(words('dim'), ['12\'-6"'], 'none: no brackets on this one');
assert.deepEqual(words('chain')[0], '5\'-0" [152.4 cm]', 'the others keep the drawing\'s');
own({ alt: 'mm' });
assert.deepEqual(words('dim'), ['12\'-6" [3810 mm]']);
own({ alt: 'm' });
assert.deepEqual(words('dim'), ['12\'-6" [3.81 m]']);
own({ units: 'cm', alt: 'ftin' });
assert.deepEqual(words('dim'), ['381 cm [12\'-6"]'], 'its own units first, then its second unit');
own({ units: 'cm' });
assert.deepEqual(words('dim'), ['381 cm'], 'own units equal to the drawing\'s second unit: once');
own({ alt: 'furlong' });
assert.equal(anno('dim').alt, undefined, 'an unknown unit is not stored');
own({ alt: 'ftdec' });
assert.deepEqual(words('dim'), ['12\'-6" [12.5 ft]']);
assert.equal(DU.dimFmt('', 'ftin', 'cm')(3810), '12\'-6" [381 cm]');
assert.equal(DU.dimFmt('mm', 'ftin')(3810), '3810 mm', 'without a second unit dimFmt is as before');

// ---- unify units leaves second units alone
ed.modelChange(DU.unifyDims(''));
assert.equal(anno('dim').alt, 'ftdec');

// ---- saved and opened
({ ed, W } = await open(ed.save()));
assert.equal(DA.readDrawingAlt(W()), 'cm');
assert.equal(anno('dim').alt, 'ftdec');
const level = OPS.snapshotModel(ed).levels[0];
assert.equal(PA.planContext(W(), level.id).dimAlt, 'cm');
assert.equal(PA.extraContext(W(), level.id).dimAlt, 'cm', 'the plan view\'s own context carries it too');

// ---- DXF and DWG: the text as shown, and a dimension style with the alternate units
const dimsOf = (units) => ['dim', 'chain'].flatMap((kind) => PA.annoGeometry(anno(kind), PA.planContext(W(), level.id), { ratio: 50, units }).dims);
const scene = (dims) => ({ walls: [], symbols: [], rooms: [], dims });
function dxfRecords(bytes) {
  const lines = new TextDecoder().decode(bytes).split(/\r?\n/), out = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i]), value = lines[i + 1];
    if (code === 0) out.push({ type: value.trim() }); else if (out.length) out.at(-1)[code] ??= value;
  }
  return out;
}
const styles = (records) => Object.fromEntries(records.filter((r) => r.type === 'DIMSTYLE').map((r) => [r[2], r]));

const plain = CAD.planCad(scene(dimsOf('ftin').map(({ alt, ...d }) => ({ ...d, text: d.text.replace(/ \[.*\]/, '') }))), { units: 'ftin', ratio: 50 });
assert.deepEqual(plain.tables.dimstyles.map((d) => d.name), ['Standard']);
const plainDxf = dxfRecords(CAD.cadFile(plain, 'dxf').bytes);
assert(Object.values(styles(plainDxf)).every((r) => r[170] === undefined && r[143] === undefined && r[4] === undefined), 'no second unit: no alternate units written');

const made = CAD.planCad(scene(dimsOf('ftin')), { units: 'ftin', ratio: 50 });
assert.deepEqual(made.tables.dimstyles.map((d) => d.name), ['Standard', 'Standard-alt-cm', 'Standard-alt-ftdec']);
const records = dxfRecords(CAD.cadFile(made, 'dxf').bytes), S = styles(records);
assert.equal(Number(S['Standard-alt-cm'][170]), 1);
assert.equal(Number(S['Standard-alt-cm'][143]), 2.54, 'an inch drawing: 2.54 cm to the inch');
assert.equal(Number(S['Standard-alt-cm'][171]), 2);
assert.equal(Number(S['Standard-alt-cm'][273]), 2);
assert.equal(Number(S['Standard-alt-cm'][285]), 8);
assert.equal(S['Standard-alt-cm'][4], ' cm');
assert.equal(S['Standard-alt-cm'][40], S.Standard[40], 'the same scale as Standard');
assert.equal(S.Standard[170], undefined);
const written = records.filter((r) => r.type === 'DIMENSION');
assert.deepEqual(written.map((r) => [r[1], r[3]]), [
  ['12\'-6" [12.5 ft]', 'Standard-alt-ftdec'], ['5\'-0" [152.4 cm]', 'Standard-alt-cm'], ['7\'-6" [228.6 cm]', 'Standard-alt-cm'], ['12\'-6" [381 cm]', 'Standard-alt-cm'],
]);
const { readDwg } = await load('dwg/read.js');
const dwg = await readDwg(CAD.cadFile(made, 'dwg').bytes);
const vars = Object.fromEntries(dwg.tables.dimstyles.map((d) => [d.name, d.vars]));
assert(vars['Standard-alt-cm'].DIMALT, 'DWG: alternate units on');
assert.equal(vars['Standard-alt-cm'].DIMALTF, 2.54);
assert.equal(vars['Standard-alt-cm'].DIMALTD, 2);
assert.equal(vars['Standard-alt-cm'].DIMAPOST, ' cm');
assert(!vars.Standard.DIMALT);
const inDwg = dwg.blocks.flatMap((b) => b.entities || []).filter((e) => e.type.startsWith('DIMENSION'));
assert.deepEqual(inDwg.map((e) => e.style), written.map((r) => r[3]), 'DWG: each dimension on its style');

// an office setup that writes the file in another unit: the factor follows the unit
const inMetres = styles(dxfRecords(CAD.cadFile(made, 'dxf', { name: 'Office', units: 'm' }).bytes));
assert(Math.abs(Number(inMetres['Standard-alt-cm'][143]) - 100) < 1e-9, 'a metre file: 100 cm to the unit');
assert(Math.abs(Number(inMetres['Standard-alt-ftdec'][143]) - 1000 / 304.8) < 1e-9);

// feet and inches as the second unit of a millimetre file: architectural, from inches
const arch = DA.altStyleVars('ftin', 1);
assert.deepEqual([arch.DIMALTU, arch.DIMALTD, arch.DIMALTZ, arch.DIMAPOST], [4, 4, 3, '']);
assert.equal(arch.DIMALTF, 1 / 25.4);

// ---- wall dimensions, and the ops that write one again keep its units and second unit
const WT = await load('wall-tools.js'), VC = await load('view-copies.js'), DO = await load('design-options.js'), DC = await load('design-option-copy.js');
const MW = await load('model-walls.js'), MG = await load('model-grids.js');
const fresh = async () => {
  const doc = await open(building()), lv = OPS.snapshotModel(doc.ed).levels[0];
  doc.ed.modelChange(OPS.drawWalls({ storey: lv.guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [0, 3810], b: [6000, 3810] }], typeKey: 'int-2x4', height: 2700 }));
  const [a, b] = MW.readWalls(doc.W()).map((x) => x.guid);
  const save = (refs) => doc.ed.modelChange(WD.saveWallDimension({ refs, axis: 'aligned', offset: 300, view: 'plan:' + lv.guid, level: lv.guid, units: 'cm', alt: 'ftin' }));
  const kept = () => WD.readWallDimensions(doc.W()).map((d) => [d.units, d.alt]);
  return { ...doc, lv, a, b, save, kept, across: () => save([{ wall: a, reference: 'center', station: 0.5 }, { wall: b, reference: 'center', station: 0.5 }]) };
};
let doc = await fresh();
doc.across();
assert.deepEqual(doc.kept(), [['cm', 'ftin']]);
const d = WD.readWallDimensions(doc.W())[0], r = WD.resolveDimension(d, MW.readWalls(doc.W()));
assert.equal(DU.dimFmt(d.units, 'ftin', DA.altOf(d, 'mm', 'ftin'))(r.value), '381 cm [12\'-6"]');
const split = doc.ed.modelChange(WT.splitWall(doc.a, { s: 2000 }));
assert.equal(WD.readWallDimensions(doc.W())[0].refs[0].wall, split.parts.find((g) => g !== doc.a), 'the dimension moved to the other piece');
assert.deepEqual(doc.kept(), [['cm', 'ftin']], 'after Split');
doc.ed.modelChange(WT.rejoinWalls(doc.a, split.parts.find((g) => g !== doc.a)));
assert.deepEqual(doc.kept(), [['cm', 'ftin']], 'after Rejoin');
doc.ed.modelChange(VC.duplicateView({ of: 'plan:' + doc.lv.guid, mode: 'own', name: 'Copy' }));
assert.deepEqual(doc.kept(), [['cm', 'ftin'], ['cm', 'ftin']], 'on a copy of the view');

doc = await fresh();
doc.ed.modelChange(DO.addSet('Entrance', 'Canopy'));
doc.ed.modelChange(DO.assign([doc.a, doc.b], 'Entrance', 'Canopy'));
doc.across();
doc.ed.modelChange(DC.duplicateOption('Entrance', 'Canopy', 'Porch'));
assert.deepEqual(doc.kept(), [['cm', 'ftin'], ['cm', 'ftin']], 'on a copy of a design option');

doc = await fresh();
doc.ed.modelChange(MG.placeGrid({ storey: doc.lv.guid, axes: [{ tag: 'A', a: [-500, 1500], b: [6500, 1500] }] }));
doc.save([{ wall: doc.a, reference: 'center', station: 0.5 }, { grid: 'A', near: [3000, 1500] }]);
doc.ed.modelChange(MG.changeGridAxis('A', { tag: 'B' }));
assert.equal(WD.readWallDimensions(doc.W())[0].refs[1].grid, 'B', 'the grid line was renamed');
assert.deepEqual(doc.kept(), [['cm', 'ftin']], 'after the grid rename');

// ---- where both units do not fit between the extension lines, the plan and its PDF still write the first
assert.equal(DA.withoutAlt('12\'-6" [381 cm]'), '12\'-6"');
assert.equal(DA.withoutAlt('12\'-6" [381 cm] EQ'), '12\'-6" EQ');
const { planPdf } = await load('model-pdf.js'), { PlanView } = await load('model-planview.js');
const made610 = (mm) => PA.annoGeometry({ kind: 'dim', axis: 'x', offset: -400, refs: [pt([0, 0]), pt([mm, 0])], storey: 1 },
  { storey: 1, walls: [], openings: [], levels: [], columns: [], grids: [], dimAlt: 'cm' }, { ratio: 64, units: 'ftin' }).dims;
const inPdf = (mm) => {
  const out = planPdf(scene(made610(mm)), { paper: 'letter', units: 'ftin', scale: 64 }), text = Buffer.from(out.bytes).toString('latin1');
  return (s) => text.includes('(' + s + ') Tj');
};
assert(inPdf(3810)('12\'-6" [381 cm]'), 'a long dimension prints both');
assert(inPdf(610)('2\'-0"'), 'a short one still prints its first unit');
assert(!inPdf(610)('2\'-0" [61 cm]'));
const drawn = (mm, pxPerMm) => {
  const said = [];
  const g = new Proxy({ measureText: (s) => ({ width: s.length * 6 }), fillText: (s) => said.push(s) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
  PlanView.prototype.drawDim.call({ scale: pxPerMm, turn: 0, scene: {}, colors: () => ({}) }, g, made610(mm)[0], '#000', (p) => ({ x: p[0] * pxPerMm, y: p[1] * pxPerMm }));
  return said;
};
assert.deepEqual(drawn(3810, 0.1), ['12\'-6" [381 cm]']);
assert.deepEqual(drawn(610, 0.1), ['2\'-0"'], 'on screen too');

// ---- one figure, never twice (an element's own units can turn the first figure into the second one)
{
  const dims = [{ alt: 'cm', text: '381 cm [381 cm]' }, { alt: 'cm', text: '381 cm [381 cm] EQ' }, { alt: 'mm', text: '381 cm [3810 mm]' }, { text: 'EQ' }];
  DA.sayOnce(dims);
  assert.deepEqual(dims.map((d) => [d.text, d.alt]), [['381 cm', ''], ['381 cm EQ', ''], ['381 cm [3810 mm]', 'mm'], ['EQ', undefined]]);
  assert.match(fs.readFileSync(path.join(app, 'mui-data.js'), 'utf8'), /x\.scene\?\.\(scene\);\r?\n\s*sayOnce\(scene\.dims\);/, 'the plan runs it after every extension');
}

// ---- the two views' own code, run with a stand-in for the page
const fake = () => new Proxy(function () {}, {
  get: (o, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'then' ? undefined : k in o ? o[k] : (o[k] = fake())),
  apply: () => fake(), construct: () => fake(),
});
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = fake();
globalThis.window = fake();
const DV = await load('drafting-views.js'), PAU = await load('plan-annos-ui.js'), WDU = await load('wall-dimensions-ui.js');

// a drafting view: no model under it, the drawing's second unit holds there too
{
  const doc = await open(building()), lv = OPS.snapshotModel(doc.ed).levels[0];
  doc.ed.modelChange(DV.saveDraftingView({ name: 'Detail', scale: 10, level: lv.guid }));
  const vid = DV.readDraftingViews(doc.W())[0].id, key = DV.draftingKey(vid);
  doc.ed.modelChange(PA.savePlanAnno({ kind: 'dim', view: key, level: lv.guid, axis: 'x', offset: -400, refs: [pt([0, 0]), pt([3810, 0])] }));
  doc.ed.modelChange(DU.saveDrawingAlt('cm'));
  globalThis.bimcraftViews = { api: { viewKey: () => key } };
  const A = { S: { callout: vid, level: lv.id, data: OPS.snapshotModel(doc.ed), units: 'ftin', kind: 'plan', tool: 'select' }, ed: () => doc.ed, units: () => 'ftin',
    viewRange: () => ({ scale: 10 }), kb: () => '', t: (k) => k, root: fake(), host: fake() };
  let ext;
  PAU.mountPlanAnnos({ extend(e) { if (e.draftingViews && e.scene) ext = e; return A; } });
  const shown = () => { ext.refresh(); const sc = { walls: [], symbols: [], rooms: [], dims: [], draftingView: true }; ext.scene(sc); return sc.dims.map((x) => x.text); };
  assert.deepEqual(shown(), ['12\'-6" [381 cm]'], 'in a drafting view');
  doc.ed.modelChange(DU.saveDrawingAlt(''));
  assert.deepEqual(shown(), ['12\'-6"'], 'and follows the setting');
}

// picking new references for a wall dimension previews it in its own units
{
  const doc = await fresh();
  const refs = [{ wall: doc.a, reference: 'center', station: 0.5 }, { wall: doc.b, reference: 'center', station: 0.5 }];
  doc.ed.modelChange(WD.saveWallDimension({ refs, axis: 'y', offset: 300, view: 'plan:' + doc.lv.guid, level: doc.lv.guid, units: 'mm', alt: 'none' }));
  doc.ed.modelChange(DU.saveDrawingAlt('cm'));
  const snap = () => ({ ...OPS.snapshotModel(doc.ed), walls: MW.readWalls(doc.W()) });
  let data = snap(), ext, rebind;
  const A = { root: fake(), S: { callout: null, level: data.levels[0].id, kind: 'plan', get data() { return data; }, on: true, tool: 'wallDimension' }, t: (k) => k,
    ed: () => doc.ed, units: () => 'ftin', kb: () => 'k', viewRange: () => ({ scale: 50 }), host: { status() {}, select() {} },
    pv: () => ({ pxToMm: (n) => n * 5, scene: { walls: data.walls } }), commit(op) { doc.ed.modelChange(op); data = snap(); ext.refresh(); },
    drawOverlay() {}, setTool() { ext.toolChanged(); }, renderProps() {} };
  globalThis.bimcraftViews = { api: { viewKey: () => 'plan:' + doc.lv.guid } };
  WDU.mountWallDimensions({ extend(e) { if (e.scene) ext = e; return A; } });
  ext.refresh();
  const shown = () => { const sc = {}; ext.scene(sc); return sc.dims.map((x) => x.text); };
  const before = shown();
  const none = () => {};
  ext.props([{ guid: WD.readWallDimensions(doc.W())[0].guid }], { field: none, select: none, lenInput: () => ({}), one: () => ({}), button: (label, attr, fn) => { if (attr === 'data-mp-dimrebind') rebind = fn; } });
  rebind();
  ext.click([3000, 0]); ext.click([3000, 3810]);
  ext.move([3500, 2000]);
  const over = { points: [], lines: [], dims: [] }; ext.overlay(over);
  assert.deepEqual(over.dims.map((x) => x.text), before, 'the preview reads as the dimension will');
  assert.deepEqual(before, ['3810 mm']);
}

console.log('Second unit checks passed: words, drawing and own setting, save and open, DXF and DWG alternate units, copies, short dimensions, drafting views, rebind preview.');

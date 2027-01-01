/* SPDX-License-Identifier: Apache-2.0 */
// 0.13 MU.3: units per object. A building is made with the app's own modules, elements get units of their own, and what writes
// their lengths is read back: the store, the schedules, dimensions, tags, Find, copies, the question, the mixed-units line and
// Unify units.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// the public repo keeps the app in app/ (this file in tests/bin/); the test run lays it out in public_html/assets/apps/bimcraft/dev
const app = [path.join(here, '../public_html/assets/apps/bimcraft/dev'), path.join(here, '../../app')].find((d) => fs.existsSync(path.join(d, 'model-tools.js')));
const vendor = pathToFileURL(path.join(here, '../public_html/assets/vendor') + path.sep).href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  const at = { 'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js' }[spec];
  return at ? { url: ${JSON.stringify(vendor)} + at, shortCircuit: true } : next(spec, ctx);
}`), import.meta.url);
const load = (f) => import(pathToFileURL(path.join(app, f)));

const WebIFC = await load('ifc/api.js');
const { IfcModel } = await load('ifc-model.js');
const N = await load('new-model.js');
const OPS = await load('model-ops.js');
const { IfcEditor } = await load('ifc-edit.js');
const { ModelWriter } = await load('model-write.js');
const OU = await load('object-units.js');
const UI = await load('object-units-ui.js');
const DU = await load('dim-units.js');
const PA = await load('plan-annos.js');
const WDIM = await load('wall-dimensions.js');
const SD = await load('schedule-data.js');
const SL = await load('schedule-layouts.js');
const TS = await load('tag-style.js');
const FT = await load('find-table.js');
const PL = await load('model-plan.js');
const XF = await load('model-xform.js');
const X = await load('xform.js');
const MM = await load('model-modify.js');
const WT = await load('wall-tools.js');
const WD = await load('wall-divide.js');
const DC = await load('drawn-clip.js');
const CB = await load('clipboard.js');
const FO = await load('family-ops.js');
const MEP = await load('mep-model.js');
const { mergeJournals } = await load('trust-agents.js');
const SPEC = await load('spec-model.js');
const SA = await load('schedule-agents.js');
const EX = await load('plan-export.js');
const CAD = await load('plan-cad.js');
const PDF = await load('model-pdf.js');
const TO = await load('res-takeoff.js');
const PS = await load('props-sheet.js');
const SP = await load('spaces-ops.js');
const MG = await load('model-groups.js');
const EQ = await load('mep/equipment.js');
const SW = await load('sweeps-model.js');
const UR = await load('unrolled-model.js');
const TD = await load('tempdims-ui.js');
const { fmtLen } = await load('model-units.js');

const quiet = (fn) => async (...a) => { const l = console.log; console.log = () => {}; try { return await fn(...a); } finally { console.log = l; } };
const open_ = async (bytes) => { const engine = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => engine.load(b))(bytes); return new IfcEditor(WebIFC, engine); };
const t = (key) => key;
const done = [];
const step = async (name, fn) => { try { await fn(); } catch (e) { console.error('FAILED: ' + name); throw e; } done.push(name); };
/** A figure written with a unit's mark (a figure in the drawing's feet and inches has none). */
const marked = (s) => / (mm|cm|m|in|ft)$/.test(String(s));
const P = [[0, 0], [8000, 0], [8000, 5000], [0, 5000]];

/** Two levels; on the first: four outside walls, a partition, a door and a window in the south wall, a floor and a ceiling. */
async function building() {
  const text = N.newBuilding({ name: 'Units', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'u.ifc', now: new Date('2026-12-26T12:00:00Z') });
  const ed = await open_(new TextEncoder().encode(text));
  const [L1, L2] = OPS.snapshotModel(ed).levels;
  ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: L2.guid, extSide: 'right' }));
  ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [4000, 0], b: [4000, 5000] }], typeKey: 'int-2x4', topLevel: L2.guid }));
  const walls = OPS.snapshotModel(ed).walls;
  const south = walls.find((x) => x.a[1] === 0 && x.b[1] === 0), north = walls.find((x) => x.a[1] === 5000 && x.b[1] === 5000);
  ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'door-single', offset: 1000, face: 'left' }));
  ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'win-double-hung', offset: 5500, face: 'right' }));
  ed.modelChange(OPS.placeFloor({ storey: L1.guid, seed: [2000, 2500], mode: 'room', kind: 'wood' }));
  ed.modelChange(OPS.placeCeiling({ storey: L1.guid, seed: [2000, 2500], mode: 'room', height: 2700 }));
  const openings = OPS.snapshotModel(ed).openings;
  return { ed, L1, L2, south, north, door: openings.find((o) => o.kind === 'door'), window: openings.find((o) => o.kind === 'window') };
}
const W = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const unitsNow = (ed) => Object.fromEntries(OU.objectUnits(W(ed)).byGuid);
const schedules = (ed) => SD.modelSchedules(ed, { units: 'ftin', t });

await step('the rule', () => {
  assert.equal(OU.commonUnits(['cm', 'cm']), 'cm');
  assert.equal(OU.commonUnits(['cm', '']), '');
  assert.equal(OU.commonUnits(['cm', 'mm']), '');
  assert.equal(OU.commonUnits([]), '');
  const own = { byId: new Map([[1, 'cm'], [2, 'cm'], [3, 'mm']]) };
  const lenOf = OU.lenFor(own, 'ftin');
  assert.equal(lenOf([1, 2])(1000), '100 cm');
  assert(!marked(lenOf([1, 3])(1000)) && !marked(lenOf([4])(1000)) && !marked(lenOf([])(1000)));
  assert.equal(OU.unitKey(own, 'cm', 1), '', 'units equal to the drawing\'s are the drawing\'s');
  assert.equal(OU.unitKey(own, 'ftin', 1), 'cm');
  const wall = { guid: 'w', id: 1, ownUnits: 'cm' }, door = { guid: 'd', id: 2, wall: 1, ownUnits: 'mm' }, other = { guid: 'o', id: 3, ownUnits: 'm' };
  assert.equal(OU.endsUnits(wall, wall), 'cm');
  assert.equal(OU.endsUnits(wall, door), 'mm', 'an opening and the wall that holds it: the opening\'s');
  assert.equal(OU.endsUnits(door, wall), 'mm');
  assert.equal(OU.endsUnits(wall, other), '', 'two elements with different units: the drawing\'s');
  assert.equal(OU.endsUnits(wall, { ...other, ownUnits: 'cm' }), 'cm');
  assert.equal(OU.endsUnits(wall, null), '', 'a free point or a grid line');
  const plain = { guid: 'p', id: 4, wall: 1, wallUnits: 'cm' };
  assert.equal(OU.endsUnits(wall, plain), 'cm', 'a door with no units of its own counts as part of its wall');
  assert.equal(OU.endsUnits(plain, { ...plain, guid: 'q', id: 5 }), 'cm', 'and so does the piece of wall between two of them');
  assert.equal(OU.endsUnits(plain, plain), '', 'its own width is its own');
  const byGuid = new Map([['asm', 'cm'], ['p1', 'mm'], ['p2', 'mm'], ['p3', 'm']]);
  assert.equal(OU.assemblyUnits(byGuid, { guid: 'asm', parts: [{ guid: 'p1' }] }), 'cm', 'an assembly with units of its own');
  assert.equal(OU.assemblyUnits(byGuid, { guid: 'x', parts: [{ guid: 'p1' }, { guid: 'p2' }] }), 'mm', 'else its pieces\' when they agree');
  assert.equal(OU.assemblyUnits(byGuid, { guid: 'x', parts: [{ guid: 'p1' }, { guid: 'p3' }] }), '');
  assert.equal(OU.assemblyUnits(byGuid, null), '');
});

await step('nothing set: the drawing\'s units everywhere, and no property set in the file', async () => {
  const { ed } = await building();
  assert.deepEqual(unitsNow(ed), {});
  const { all } = schedules(ed);
  for (const r of [...all.walls.rows, ...all.doors.rows, ...all.windows.rows]) assert(!r.some(marked), r.join(' | '));
  assert(!new TextDecoder().decode(ed.save()).includes('CadCraft_ObjectUnits'));
});

await step('set, one undo step each, saved in the IFC, read back after reopening', async () => {
  const { ed, south, door } = await building();
  const n = ed.changes.length;
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  assert.equal(ed.changes.length, n + 2);
  assert.deepEqual(unitsNow(ed), { [south.guid]: 'cm', [door.guid]: 'mm' });
  const snap = OPS.snapshotModel(ed);
  assert.equal(snap.walls.find((x) => x.guid === south.guid).ownUnits, 'cm');
  assert.equal(snap.openings.find((x) => x.guid === door.guid).ownUnits, 'mm');
  assert.equal(snap.walls.filter((x) => x.ownUnits).length, 1);
  const saved = ed.save(), file = new TextDecoder().decode(saved);
  assert(file.includes('CadCraft_ObjectUnits') && file.includes("IFCLABEL('cm')") && file.includes("IFCLABEL('mm')"));
  assert.deepEqual(unitsNow(await open_(saved)), { [south.guid]: 'cm', [door.guid]: 'mm' });
  ed.undo(); ed.undo();
  assert.deepEqual(unitsNow(ed), {});
  ed.redo();
  assert.deepEqual(unitsNow(ed), { [south.guid]: 'cm' });
  ed.modelChange(OPS.setObjectUnits([south.guid], ''));
  assert.deepEqual(unitsNow(ed), {}, '"Drawing units" takes the set away');
  assert(!new TextDecoder().decode(ed.save()).includes('CadCraft_ObjectUnits'));
});

await step('the schedules: a row about one element in its units, a row or total of several in theirs only when they agree', async () => {
  const { ed, south, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  const { all, snap } = schedules(ed);
  // walls are listed by type: the wall in centimeters has a line of its own among the outside walls
  assert.equal(all.walls.rows.length, 3, JSON.stringify(all.walls.rows));
  const cm = all.walls.rows.filter((r) => r[3].endsWith(' cm'));
  assert.equal(cm.length, 1);
  assert(cm[0][1].endsWith(' cm') && cm[0][2] === '1', cm[0].join(' | '));
  assert.equal(all.walls.rows.filter((r) => !marked(r[1]) && !marked(r[3])).length, 2);
  assert(!marked(all.walls.total[3]), 'walls in different units: the total is in the drawing\'s');
  assert(all.doors.rows[0][2].endsWith(' mm') && all.doors.rows[0][3].endsWith(' mm'), all.doors.rows[0].join(' | '));
  assert(!all.windows.rows[0].some(marked), all.windows.rows[0].join(' | '));
  // every outside and inside wall in centimeters: the lines merge again and the total is in centimeters
  ed.modelChange(OPS.setObjectUnits(snap.walls.map((x) => x.guid), 'cm'));
  const again = schedules(ed).all.walls;
  assert.equal(again.rows.length, 2);
  assert(again.rows.every((r) => r[3].endsWith(' cm')) && again.total[3].endsWith(' cm'), JSON.stringify(again));
});

await step('a room\'s perimeter, and the subtotals of a schedule grouped by hand', async () => {
  const { ed, south } = await building();
  const spaces = OPS.snapshotModel(ed).derived.spaces;
  assert.equal(spaces.length, 2);
  ed.modelChange(OPS.setObjectUnits([spaces[0].guid], 'm'));
  const rooms = schedules(ed).all.rooms;
  assert.equal(rooms.rows.filter((r) => r[4].endsWith(' m')).length, 1, JSON.stringify(rooms.rows));
  assert.equal(rooms.rows.filter((r) => !marked(r[4])).length, 1);
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const { all, snap, w } = schedules(ed);
  SD.withTables(all, snap);
  const { laid } = SL.layOut(all.walls.table, { groupBy: 'thickness', totals: 'groups' }, { units: 'ftin', t, w });
  const at = laid.kinds.indexOf('length'), subtotals = laid.lines.filter((l) => l.kind === 'subtotal');
  assert(at >= 0 && subtotals.length >= 2, JSON.stringify(laid.lines));
  for (const l of subtotals) assert.equal(l.cells[at].endsWith(' cm'), l.ids.every((id) => snap.ownUnits.byId.get(id) === 'cm'), JSON.stringify(l));
  assert.equal(subtotals.filter((l) => l.cells[at].endsWith(' cm')).length, 1, JSON.stringify(subtotals));
});

await step('the specification: door sizes and the total length of a wall type', async () => {
  const { ed, south, door } = await building();
  const kept = (k, p) => k + (p ? ' ' + Object.values(p).join(' ; ') : '');
  const facts = () => {
    const list = SPEC.specSections(W(ed), OPS.snapshotModel(ed), { t: kept, units: 'ftin', fmtLen: (mm) => fmtLen(mm, 'ftin'), fmtArea: String });
    const of = (group, key) => list.filter((s) => s.group === group).flatMap((s) => s.facts.filter((f) => f.startsWith(key)));
    return { size: of('door', 'spec.fact.size')[0], walls: of('wall', 'spec.fact.walls') };
  };
  const before = facts();
  assert(!before.size.includes(' mm') && before.walls.every((f) => !f.includes(' cm')), JSON.stringify(before));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  assert(/\d mm x \d+ mm ; 1$/.test(facts().size), facts().size);
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  assert(facts().walls.every((f) => !f.includes(' cm')), 'one wall of a type in centimeters: the total of the type is not');
  ed.modelChange(OPS.setObjectUnits(OPS.snapshotModel(ed).walls.map((x) => x.guid), 'cm'));
  assert(facts().walls.length === 2 && facts().walls.every((f) => f.includes(' cm')), JSON.stringify(facts().walls));
});

await step('the assistant\'s schedule tools read and export the same figures', async () => {
  const { ed, door } = await building();
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  let got = null;
  const tools = new Map(SA.scheduleTools({ ed: () => ed, units: () => 'ftin', download: (name, data) => { got = data; } }).map((x) => [x.name, x]));
  const read = await tools.get('schedule_read').run({ source: 'doors' });
  assert(/\d mm"/.test(JSON.stringify(read)), JSON.stringify(read).slice(0, 600));
  await tools.get('schedule_export').run({ source: 'doors', format: 'csv' });
  assert(/\d mm\b/.test(String(got)), String(got).slice(0, 300));
});

await step('the takeoff: a wall in its own units is an item of its own, named in them', async () => {
  const { ed, south } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const snap = OPS.snapshotModel(ed);
  const items = TO.modelQuantities({ name: 'Units', units: 'ftin', levels: snap.levels, scenes: new Map(), walls: snap.walls, openings: [], roofs: [], founds: [], cabinets: [], devs: [], rooms: [], lumber: [], fmtLen: (mm) => fmtLen(mm, 'ftin'), own: OU.objectUnits(W(ed)).byGuid }, (key, fill) => key + ' ' + (fill?.h ?? '')).items;
  const names = Object.entries(items).filter(([k]) => k.startsWith('wall:ext-2x6')).map(([, v]) => v.name).sort();
  assert.equal(names.length, 2, JSON.stringify(names));
  assert.equal(names.filter((n) => n.endsWith(' cm')).length, 1, JSON.stringify(names));
});

await step('dimensions on the plan: read from what their two ends are on', async () => {
  const { ed, L1, south, north, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  const ctx = PA.planContext(W(ed), L1.id);
  const rec = (kind, refs, extra = {}) => ({ kind, version: 1, view: 'plan:' + L1.guid, storey: L1.id, axis: 'aligned', offset: 600, refs, ...extra });
  const say = (r) => PA.annoGeometry(r, ctx, { units: 'ftin', ratio: 50 }).dims.map((d) => d.text);
  const wall = (guid, station) => ({ k: 'w', wall: guid, reference: 'center', station });
  const jamb = (edge) => ({ k: 'o', open: door.guid, reference: 'center', edge });
  const [both] = say(rec('dim', [wall(south.guid, 0), wall(south.guid, 1)]));
  assert.equal(both, '800 cm');
  assert(say(rec('dim', [wall(south.guid, 0), jamb('s')]))[0].endsWith(' mm'), 'the door and the wall that holds it');
  assert(!marked(say(rec('dim', [wall(south.guid, 0), wall(north.guid, 0)]))[0]), 'two walls with different units');
  assert(!marked(say(rec('dim', [wall(south.guid, 0), { k: 'p', p: [3000, 2000] }]))[0]), 'an end on no element');
  assert(say(rec('dim', [wall(south.guid, 0), wall(south.guid, 1)], { units: 'm' }))[0].endsWith(' m'), 'a dimension with units of its own keeps them');
  const chain = say(rec('chain', [wall(south.guid, 0), jamb('s'), jamb('e'), wall(south.guid, 1)], { overall: true }));
  assert.deepEqual(chain.map((x) => x.split(' ').at(-1)), ['mm', 'mm', 'mm', 'cm'], chain.join(' / '));
});

await step('the plan\'s own wall dimensions', async () => {
  const { ed, L1, south, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  const snap = OPS.snapshotModel(ed);
  const walls = snap.walls.filter((x) => x.storey === L1.id), openings = snap.openings.filter((x) => x.storey === L1.id);
  const outlines = new Map(walls.map((x) => [x.guid, []]));   // measured along the center line: no faces needed
  const dims = PL.wallDims(walls, outlines, openings, (mm) => String(Math.round(mm)), { own: OU.dimOwn('ftin'), from: 'center' });
  const mine = dims.filter((d) => d.wall === south.guid);
  assert.equal(mine.find((d) => d.overall).text, '800 cm');
  assert.equal(mine.find((d) => d.overall).units, 'cm');
  assert(mine.filter((d) => !d.overall).some((d) => d.units === 'mm' && d.text.endsWith(' mm')), JSON.stringify(mine));
  assert(dims.filter((d) => d.wall !== south.guid).every((d) => !d.units && !marked(d.text)));
  // the plan's files carry the dimension's text as it is written
  const scene = { ...EX.planSceneOf(snap, L1.id), dims };
  const dxf = new TextDecoder().decode(CAD.cadFile(CAD.planCad(scene, { units: 'mm', ratio: 50 }), 'dxf').bytes);
  assert(dxf.includes('800 cm'), 'DXF');
  assert(Buffer.from(PDF.planPdf(scene, { units: 'ftin', title: 'Level 1' }).bytes).toString('latin1').includes('(800 cm)'), 'PDF');
});

await step('tags, Find, and a note that writes a field of the element', async () => {
  const { ed, L1, south, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  const d = OPS.snapshotModel(ed).openings.find((o) => o.guid === door.guid);
  const size = TS.secondText({ width: d.width, height: d.height, ownUnits: d.ownUnits }, { shape: 'box', second: 'size' }, 'ftin');
  assert(/^\d+ mm × \d+ mm$/.test(size), size);
  assert(!marked(TS.secondText({ width: d.width, height: d.height }, { shape: 'box', second: 'size' }, 'ftin')));
  const ref = { k: 'o', open: door.guid, reference: 'center', edge: 'c' };
  assert(/^\d+ mm wide$/.test(PA.noteText({ text: '{width} wide', ref }, PA.planContext(W(ed), L1.id), L1.id, 'ftin')));
  const table = FT.buildTable(ed, [south.guid, door.guid], { units: 'ftin' });
  const row = (g) => table.rows.find((r) => r.guid === g);
  const lengths = (g) => Object.entries(row(g).v).filter(([k]) => Object.hasOwn(row(g).mm, k) && row(g).mm[k] !== null).map(([, v]) => v);
  assert(lengths(south.guid).length && lengths(south.guid).every((v) => v.endsWith(' cm')), JSON.stringify(row(south.guid).v));
  assert(lengths(door.guid).length && lengths(door.guid).every((v) => v.endsWith(' mm')), JSON.stringify(row(door.guid).v));
});

await step('furniture alike but in other units is a line of its own', async () => {
  const { ed, L1 } = await building();
  for (const x of [1000, 2500]) ed.modelChange(FO.placeFamily({ storey: L1.guid, family: 'fam-table', x, y: 2500, rot: 0 }));
  let rows = schedules(ed).all.furniture.rows;
  assert.equal(rows.length, 1, JSON.stringify(rows));
  const tables = OU.objectUnits(W(ed)).byGuid.size;
  assert.equal(tables, 0);
  const guid = FO.readFamilyElements(W(ed))[0].guid;
  ed.modelChange(OPS.setObjectUnits([guid], 'in'));
  rows = schedules(ed).all.furniture.rows;
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.equal(rows.filter((r) => r.some((c) => / in$/.test(c))).length, 1, JSON.stringify(rows));
});

await step('a pipe run\'s pieces take the run\'s units, also after they are drawn again', async () => {
  const { ed, L1 } = await building();
  ed.modelChange(MEP.placeRun({ storey: L1.guid, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: [[500, 500, 2700], [3000, 500, 2700], [3000, 2000, 2700]] }));
  const run = MEP.readRuns(W(ed))[0];
  ed.modelChange(OPS.setObjectUnits([run.guid], 'cm'));
  const parts = () => MEP.readRuns(W(ed))[0].parts.map((id) => OU.objectUnits(W(ed)).byId.get(id) || '');   // parts = the express ids of the pipes and fittings
  assert(parts().length >= 3 && parts().every((u) => u === 'cm'), JSON.stringify(parts()));
  ed.modelChange(MEP.changeRun(run.guid, { points: [[500, 500, 2700], [3500, 500, 2700], [3500, 2000, 2700]] }));
  assert(parts().every((u) => u === 'cm'), JSON.stringify(parts()));
  // a second run of the same pipe in the drawing's units keeps a row of its own in the pipe schedule (the split mep-ui.js gives)
  ed.modelChange(MEP.placeRun({ storey: L1.guid, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: [[500, 4000, 2700], [3000, 4000, 2700]] }));
  const split = (id) => { const u = OU.unitKey(OU.objectUnits(W(ed)), 'ftin', id); return u ? '|' + u : ''; };
  const rows = [MEP.runSchedules(W(ed)).pipes.length, MEP.runSchedules(W(ed), split).pipes.length];
  assert.deepEqual(rows, [1, 2], JSON.stringify(rows));
});

await step('units stay with an element when it is moved or changed', async () => {
  const { ed, L1, south, door } = await building();
  const spaces = OPS.snapshotModel(ed).derived.spaces.filter((x) => x.storey === L1.id);
  const floor = OPS.snapshotModel(ed).derived.floors[0], ceiling = OPS.snapshotModel(ed).derived.ceilings[0];
  const all = [south.guid, door.guid, ...spaces.map((x) => x.guid), floor.guid, ceiling.guid];
  ed.modelChange(OPS.setObjectUnits(all, 'cm'));
  const partition = OPS.snapshotModel(ed).walls.find((x) => x.typeKey === 'int-2x4');
  ed.modelChange(MM.moveElements([{ guid: partition.guid, dx: 300, dy: 0 }]));
  ed.modelChange(OPS.changeOpening(door.guid, { offset: 1400 }));
  ed.modelChange(OPS.changeWalls([south.guid], { typeKey: 'int-2x4' }));
  const snap = OPS.snapshotModel(ed);
  assert.equal(snap.walls.find((x) => x.guid === south.guid).ownUnits, 'cm');
  assert.equal(snap.openings.find((x) => x.guid === door.guid).ownUnits, 'cm');
  assert.equal(snap.derived.spaces.filter((x) => x.storey === L1.id && x.ownUnits === 'cm').length, 2, 'rooms found again keep their units');
  assert.equal(snap.derived.floors[0].ownUnits, 'cm');
  assert.equal(snap.derived.ceilings[0].ownUnits, 'cm');
});

await step('copies and pieces keep the units: to another level, move with copy, mirror, split, divide in height, paste', async () => {
  const fresh = async () => {
    const b = await building();
    b.ed.modelChange(OPS.setObjectUnits([b.south.guid], 'cm'));
    b.ed.modelChange(OPS.setObjectUnits([b.door.guid], 'mm'));
    return b;
  };
  const cm = (ed) => OPS.snapshotModel(ed).walls.filter((x) => x.ownUnits === 'cm').length;
  const mm = (ed) => OPS.snapshotModel(ed).openings.filter((x) => x.ownUnits === 'mm').length;
  let { ed, L1, L2, south, door } = await fresh();
  ed.modelChange(OPS.copyLevel({ from: L1.guid, to: L2.guid }));
  assert.deepEqual([cm(ed), mm(ed)], [2, 2], 'copy level');
  ({ ed, south } = await fresh());
  ed.modelChange(MM.moveElements([{ guid: south.guid, dx: 0, dy: -3000 }], { copy: true }));
  assert.deepEqual([cm(ed), mm(ed)], [2, 2], 'move with copy');
  ({ ed, south } = await fresh());
  ed.modelChange(XF.xformElements([south.guid], X.translation(0, -3000), { copy: true }));
  assert.deepEqual([cm(ed), mm(ed)], [2, 2], 'transform with copy');
  ({ ed, south } = await fresh());
  ed.modelChange(WT.splitWall(south.guid, { s: 4000 }));
  assert.deepEqual([cm(ed), mm(ed)], [2, 1], 'split');
  const plain = await fresh();   // the north wall: no door or window to cross a course
  plain.ed.modelChange(OPS.setObjectUnits([plain.north.guid], 'm'));
  plain.ed.modelChange(WD.courseWall(plain.north.guid, { course: 1500 }));
  assert.equal(OPS.snapshotModel(plain.ed).walls.filter((x) => x.ownUnits === 'm').length, 2, 'divide in height');
  ({ ed, L2, south, door } = await fresh());
  const data = DC.collectDrawn(W(ed), { walls: [south.guid] });
  const clip = CB.drawnClip(data, {});
  const checked = CB.validateDrawn(clip.data);
  assert(checked, 'the clip passes its check');
  ed.modelChange(DC.pasteDrawn(checked, { mode: 'levels', levels: [L2.guid], sameModel: true }));
  assert.deepEqual([cm(ed), mm(ed)], [2, 2], 'copy and paste');
  const other = await building();
  other.ed.modelChange(DC.pasteDrawn(checked, { mode: 'levels', levels: [other.L2.guid] }));
  assert.deepEqual([cm(other.ed), mm(other.ed)], [1, 1], 'paste into another model brings the units');
  // a placed library item: duplicate and paste in the same model go through placeLike, and so does a transform with copy
  const lib = await building();
  const item = { id: 'x1', name: 'Chair', cls: 'IfcFurniture', ifcClass: 'IfcFurniture', version: 1, body: { type: 'box', x: -250, y: -250, z: 0, w: 500, d: 500, h: 900 }, plan: [], params: [], properties: [] };
  const placed = lib.ed.placeItem(item, { storey: lib.L1.id, x: 1500, y: 1500, rot: 0, itemNumber: '1', quantity: 1, notes: '' });
  const guidOf = (id) => lib.ed.api.GetLine(lib.ed.mid, id, false).GlobalId.value;
  const inCm = () => [...OU.objectUnits(W(lib.ed)).byGuid.values()].filter((u) => u === 'cm').length;
  lib.ed.modelChange(OPS.setObjectUnits([guidOf(placed.id)], 'cm'));
  const twin = lib.ed.placeLike(placed.id, { storey: lib.L1.id, x: 2500, y: 1500, rot: 0, itemNumber: '2' });
  assert.equal(OU.objectUnits(W(lib.ed)).byGuid.get(guidOf(twin.id)), 'cm', 'a placed item: duplicate');
  lib.ed.modelChange(XF.xformElements([guidOf(placed.id)], X.translation(0, 1500), { copy: true }));
  assert.equal(inCm(), 3, 'a placed item: transform with copy');
});

await step('choosing units nothing else shows asks first; Unify units takes everything back in one step', async () => {
  const { ed, L1, south, north } = await building();
  const asked = [];
  let answer = 'back';
  const A = { ed: () => ed, units: () => 'ftin', t, commit: (op, opts) => ed.modelChange(op, opts), renderProps: () => {}, selectedKeys: () => [], mergeJournals };
  const ask = async (q) => { asked.push(q.to); return answer; };
  const choose = (guids, units) => UI.chooseObjectUnits({ A, guids, units, ask });
  assert.equal(await choose([south.guid], 'cm'), 'back');
  assert.deepEqual(unitsNow(ed), {});
  answer = 'mix';
  assert.equal(await choose([south.guid], 'cm'), 'set');
  assert.equal(await choose([north.guid], 'cm'), 'set');
  assert.deepEqual(asked, ['cm', 'cm'], 'once centimeters are on the drawing it is not asked about them again');
  assert.equal(await choose([north.guid], ''), 'set', 'back to the drawing\'s units: nothing to ask');
  assert.equal(asked.length, 2);
  assert.deepEqual(unitsNow(ed), { [south.guid]: 'cm' });
  // the parts of a selection that stand for their element
  const w = W(ed);
  assert.deepEqual(UI.unitTargets(w, [w.byGuid(south.guid), w.byGuid(L1.guid)], null), [south.guid], 'a level has no units of its own');
  // Unify units: the elements' and the dimensions' own units, as one undo step
  const rec = { kind: 'dim', version: 1, view: 'plan:' + L1.guid, axis: 'aligned', offset: 600, units: 'm', refs: [{ k: 'p', p: [0, -1000] }, { k: 'p', p: [3000, -1000] }] };
  ed.modelChange(PA.savePlanAnno({ ...rec, level: L1.guid }));
  assert.deepEqual(UI.otherUnits(W(ed), []).sort(), ['cm', 'm']);
  const n = ed.changes.length;
  ed.modelChange(DU.unifyEverything(mergeJournals));
  assert.equal(ed.changes.length, n + 1);
  assert.deepEqual(unitsNow(ed), {});
  assert(DU.readAllDims(W(ed)).every((d) => !d.units));
  ed.undo();
  assert.deepEqual(unitsNow(ed), { [south.guid]: 'cm' });
  assert(DU.readAllDims(W(ed)).some((d) => d.units === 'm'));
});

await step('a door or window with no units of its own counts as part of its wall, except for its own width', async () => {
  const { ed, L1, south, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const plan = () => {
    const snap = OPS.snapshotModel(ed), walls = snap.walls.filter((x) => x.storey === L1.id);
    const outlines = new Map(walls.map((x) => [x.guid, []]));
    return PL.wallDims(walls, outlines, snap.openings.filter((x) => x.storey === L1.id), (mm) => String(Math.round(mm)), { own: OU.dimOwn('ftin'), from: 'center' })
      .filter((d) => d.wall === south.guid).map((d) => d.units || '');
  };
  assert.deepEqual(plan(), ['cm', '', 'cm', '', 'cm', 'cm'], 'the pieces of wall, the two openings\' widths, the whole');
  const rec = (refs) => ({ kind: 'dim', version: 1, view: 'plan:' + L1.guid, storey: L1.id, axis: 'aligned', offset: 600, refs });
  const say = (refs) => PA.annoGeometry(rec(refs), PA.planContext(W(ed), L1.id), { units: 'ftin', ratio: 50 }).dims[0].text;
  const end = { k: 'w', wall: south.guid, reference: 'center', station: 0 }, jamb = (edge) => ({ k: 'o', open: door.guid, reference: 'center', edge });
  assert(say([end, jamb('s')]).endsWith(' cm'), say([end, jamb('s')]));
  assert(!marked(say([jamb('s'), jamb('e')])), 'the door\'s width: the door has no units of its own');
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  assert(say([end, jamb('s')]).endsWith(' mm') && say([jamb('s'), jamb('e')]).endsWith(' mm'), 'the door\'s own units');
});

await step('the list of wall dimensions, the title of an unrolled view and the choice of one dimension', async () => {
  const { ed, L1, south } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const snap = OPS.snapshotModel(ed);
  const ends = [0, 1].map((station) => ({ k: 'w', wall: south.guid, reference: 'center', station }));
  assert.equal(OU.dimUnitsOf({ refs: ends }, snap), 'cm');
  assert.equal(OU.dimUnitsOf({ refs: ends, units: 'm' }, snap), 'm');
  const title = (walls) => UR.unrolledUnits({ walls }, snap.ownUnits.byGuid);   // the walls picked for the view
  const east = snap.walls.find((x) => x.a[0] === 8000 && x.b[0] === 8000);
  assert.deepEqual([title([south.guid]), title([south.guid, east.guid])], ['cm', ''], 'the walls\' units when they agree');
  // the drawing's unit, picked by name on a dimension of a wall in centimeters, is kept: "none" there stands for the wall's
  const rec = { kind: 'dim', version: 1, view: 'plan:' + L1.guid, storey: L1.id, axis: 'aligned', offset: 600, refs: ends };
  const plain = { ...rec, refs: [0, 1].map((station) => ({ k: 'w', wall: east.guid, reference: 'center', station })) };
  const pick = async (r) => {
    let saved = null;
    await DU.setDimUnits({ A: { units: () => 'ftin', ed: () => ed, renderProps: () => {}, S: { data: snap } }, t, recs: [], rec: r, units: 'ftin', save: (u) => { saved = u; } });
    return saved;
  };
  assert.deepEqual([await pick(rec), await pick(plain)], ['ftin', '']);
  assert(!marked(PA.annoGeometry({ ...rec, units: 'ftin' }, PA.planContext(W(ed), L1.id), { units: 'ftin', ratio: 50 }).dims[0].text));
});

await step('Enter on a temporary dimension\'s field left as shown moves nothing', () => {
  const fields = [];
  const node = () => {
    const on = {};
    return { style: {}, dataset: {}, value: '', setAttribute(k, v) { if (k === 'value') this.value = v; }, addEventListener(k, fn) { on[k] = fn; }, remove() {}, focus() {}, select() {}, fire: (k, e) => on[k](e) };
  };
  const had = { document: globalThis.document, window: globalThis.window };
  globalThis.document = { createElement: node, body: { append: (n) => fields.push(n) } };
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  try {
    const field = TD.mountTempDims({ extend: () => ({ units: () => 'mm', t, root: { querySelector: () => null }, host: { status: () => {} } }) });
    const set = [];
    const enter = (typed) => {
      field.openAt({ id: 'len', text: '8.18 m', units: 'm', value: 8184.15, min: 10, apply: (mm) => set.push(mm) }, { x: 0, y: 0 });
      if (typed) fields.at(-1).value = typed;
      fields.at(-1).fire('keydown', { key: 'Enter', preventDefault: () => {}, stopPropagation: () => {} });
    };
    enter();
    assert.deepEqual(set, [], '8.18 m stands for 8184.15 mm: reading it back would shorten the wall');
    enter('8.2 m');
    assert.deepEqual(set, [8200]);
  } finally { Object.assign(globalThis, had); }
});

await step('Find and a spreadsheet: what is there stays when it comes back, and a bare number in a file is in the drawing\'s units', async () => {
  for (const [drawing, other] of [['mm', 'cm'], ['m', 'cm'], ['cm', 'm'], ['ftin', 'cm']]) {
    const { ed, south, north, door, window: win } = await building();
    const guids = [north.guid, south.guid, door.guid, win.guid];
    const csv = () => {
      const table = FT.buildTable(ed, guids, { units: drawing });
      return PS.tableToCsv(FT.exportTable(table, table.rows, table.cols.filter((c) => c.size || c.id === 'Name').map((c) => c.id)));
    };
    const planned = async (text) => PS.planChanges(ed, await PS.readPropsTable(text, 'x.csv'), { units: drawing }).changes.map((c) => c.column + ' ' + c.value);
    const before = csv();   // written before anything had units of its own
    ed.modelChange(OPS.setObjectUnits([north.guid], other));
    assert.deepEqual(await planned(before), [], drawing + ': a file from before the wall had units');
    assert.deepEqual(await planned(csv()), [], drawing + ': a table that mixes units, exported and imported');
    const table = FT.buildTable(ed, guids, { units: drawing }), cols = table.cols.filter((c) => c.size).map((c) => c.id);
    const block = table.rows.map((r) => cols.map((c) => r.v[c]).join('\t')).join('\n');
    assert.equal(FT.checkEdits(ed, table, FT.pasteEdits(table.rows, cols, [0, 0], block)).cells, 0, drawing + ': its own cells pasted back');
  }
  const { ed, south } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const height = () => OPS.snapshotModel(ed).walls.find((x) => x.guid === south.guid).height;
  const file = (v) => PS.readPropsTable('GlobalId,Size.Height\nread only,text\n' + south.guid + ',' + v + '\n', 'x.csv');
  for (const [typed, mm] of [['3100', 3100], ['320 cm', 3200]]) {
    PS.applyChanges(ed, PS.planChanges(ed, await file(typed), { units: 'mm' }), { label: 'import', verb: 'changed' });
    assert.equal(height(), mm, 'imported: the cell said ' + typed);
  }
  FT.applyEdits(ed, FT.buildTable(ed, [south.guid], { units: 'mm' }), [{ guid: south.guid, colId: 'Size.Height', value: '290' }], { label: 'typed', verb: 'changed' });
  assert.equal(height(), 2900, 'typed in the cell: the wall\'s own units');
  // with no element units anywhere, a rounder figure written with its unit is a change like any other
  const b = await building();
  const cell = (v) => PS.readPropsTable('GlobalId,Size.Height\nread only,text\n' + b.south.guid + ',' + v + '\n', 'x.csv');
  PS.applyChanges(b.ed, PS.planChanges(b.ed, await cell('3004'), { units: 'mm' }), { label: 'import', verb: 'changed' });
  assert.equal(PS.planChanges(b.ed, await cell('3 m'), { units: 'mm' }).changes.length, 1, '3 m over a height of 3004 mm');
  assert.equal(PS.planChanges(b.ed, await cell('3004'), { units: 'mm' }).changes.length, 0, 'the height as written');
});

await step('a group\'s other instances are made again with their own units', async () => {
  const { ed, L1, north } = await building();
  ed.modelChange(OPS.placeOpening({ wall: north.guid, typeKey: 'win-double-hung', offset: 3000, face: 'right' }));
  ed.modelChange(SP.groupOp({ name: 'G1', members: [north.guid] }));
  ed.modelChange(SP.placeInstanceOp({ group: MG.readGroups(W(ed))[0].guid, dx: 0, dy: 3000 }));
  const wallAt = (y) => OPS.snapshotModel(ed).walls.find((x) => x.storey === L1.id && Math.abs(x.a[1] - y) < 1);
  const openingsAt = (y) => OPS.snapshotModel(ed).openings.filter((o) => o.wallGuid === wallAt(y).guid).sort((a, b) => a.offset - b.offset);
  const read = (y) => [wallAt(y).ownUnits || '', ...openingsAt(y).map((o) => o.ownUnits || '')];
  ed.modelChange(OPS.setObjectUnits([wallAt(8000).guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([openingsAt(8000)[0].guid], 'mm'));
  ed.modelChange(OPS.setObjectUnits([openingsAt(5000)[0].guid], 'in'));
  const other = wallAt(8000).guid;
  ed.modelChange(OPS.placeOpening({ wall: wallAt(5000).guid, typeKey: 'door-single', offset: 1000, face: 'left' }));
  assert.notEqual(wallAt(8000).guid, other, 'the other instance was made again');
  assert.deepEqual([read(5000), read(8000)], [['', '', 'in'], ['cm', '', 'mm']]);
  ed.modelChange(OPS.setObjectUnits([wallAt(8000).guid], ''));
  ed.modelChange(OPS.setObjectUnits([wallAt(5000).guid], 'm'));
  ed.modelChange(OPS.placeOpening({ wall: wallAt(5000).guid, typeKey: 'win-double-hung', offset: 5500, face: 'right' }));
  assert.deepEqual(read(8000).slice(0, 3), ['', '', 'mm'], 'one that had none gets none from the edited one');
});

await step('a pipe piece or a roof part picked: the choice is the run\'s or the roof\'s, and Properties follows it', async () => {
  const { ed, L1 } = await building();
  ed.modelChange(MEP.placeRun({ storey: L1.guid, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: [[500, 500, 2700], [3000, 500, 2700], [3000, 2000, 2700]] }));
  const run = MEP.readRuns(W(ed))[0], parts = () => MEP.readRuns(W(ed))[0].parts;
  const pick = (id) => UI.unitTargets(W(ed), [id], { walls: [], openings: [], derived: [], ext: [{ it: { guid: run.guid } }] });
  assert.deepEqual(pick(parts()[0]), [run.guid]);
  const own = () => parts().map((id) => OU.objectUnits(W(ed)).byId.get(id) || '-');
  ed.modelChange(OPS.setObjectUnits(pick(parts()[0]), 'cm'));
  ed.modelChange(OPS.setObjectUnits(pick(parts().at(-1)), ''));
  assert(own().every((u) => u === '-'), JSON.stringify(own()));
  // classic Properties of a piece that takes its run's units; nominal sizes and the values of a type stay in the drawing's
  ed.modelChange(OPS.setObjectUnits([run.guid], 'cm'));
  const rows = async (id) => {
    const p = OU.markLengthRows(await ed.model.properties(id), OU.objectUnits({ api: ed.model.api, mid: ed.model.modelID }).byId.get(id), 'ftin');
    return Object.fromEntries(p.sets.flatMap((s) => s.rows.map((r) => [s.name + '.' + r.name, r.value])));
  };
  const pipe = await rows(parts()[0]);
  assert(pipe['CadCraft_Pipe.Length'].endsWith(' cm') && pipe['CadCraft_Pipe.OuterDiameter'].endsWith(' cm'), JSON.stringify(pipe));
  assert(!marked(pipe['Pset_PipeSegmentTypeCommon.NominalDiameter']), pipe['Pset_PipeSegmentTypeCommon.NominalDiameter']);
  const south = OPS.snapshotModel(ed).walls.find((x) => x.a[1] === 0 && x.b[1] === 0);
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  const wall = await rows(W(ed).byGuid(south.guid));
  assert(wall['CadCraft_Wall.Thickness'].endsWith(' cm') && !marked(wall['CadCraft_WallType (type).Thickness']), JSON.stringify(wall));
  // a roof the same way
  ed.modelChange(OPS.placeRoof({ storey: L1.guid, seed: [4000, 2500], kind: 'gable' }));
  const roof = OPS.snapshotModel(ed).derived.roofs[0];
  assert.deepEqual(UI.unitTargets(W(ed), [roof.parts[0]], { walls: [], openings: [], derived: [{ guid: roof.guid }], ext: [] }), [roof.guid]);
});

await step('alike equipment in other units is a line of its own; a sweep is offered units too', async () => {
  const { ed, L1, south } = await building();
  for (const x of [1000, 4000]) ed.modelChange(EQ.placeEquipment({ storey: L1.guid, kind: 'ahu', values: {}, x, y: 2000, rot: 0 }));
  ed.modelChange(OPS.setObjectUnits([EQ.readEquipment(W(ed))[0].guid], 'cm'));
  const split = (id) => { const u = OU.unitKey(OU.objectUnits(W(ed)), 'ftin', id); return u ? '|' + u : ''; };
  assert.deepEqual([EQ.equipmentSchedule(W(ed)).length, EQ.equipmentSchedule(W(ed), split).length], [1, 2]);
  ed.modelChange(SW.addSweep({ mode: 'walls', hosts: [{ guid: south.guid, side: 'L' }], profile: SW.allProfiles(W(ed))[0] }));
  assert.deepEqual(UI.unitTargets(W(ed), [SW.readSweeps(W(ed))[0].id], null), [SW.readSweeps(W(ed))[0].guid]);
});

// ---- the mixed-units line and question in Properties (the browser half of dim-units.js), on a stand-in for the page
/** Like i18n's t, but the fills come back with the key, so the units named in a sentence can be read. */
const say = (key, fill) => (fill ? key + ' ' + JSON.stringify(fill) : key);
const node = (tag) => ({ tag, attrs: {}, kids: [], on: {}, returnValue: '', setAttribute(k, v) { this.attrs[k] = String(v); }, addEventListener(k, fn) { this.on[k] = fn; }, append(...x) { this.kids.push(...x); }, querySelector() { return this; }, focus() {}, remove() {} });
const h = (tag, attrs = {}, ...kids) => { const n = node(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids.filter((x) => x != null)); return n; };
const words = (n) => (typeof n === 'string' ? [n] : n.kids.flatMap(words));
const find = (n, attr) => (typeof n !== 'object' ? null : attr in n.attrs ? n : n.kids.reduce((hit, k) => hit || find(k, attr), null));
/** Runs `fn` with a page whose dialogs answer `answer`; → the words of the questions it asked. */
async function onPage(answer, fn) {
  const asked = [], had = globalThis.document;
  globalThis.document = { createElement: (tag) => Object.assign(node(tag), { showModal() { asked.push(words(this).join(' | ')); this.returnValue = answer; queueMicrotask(() => this.on.close()); } }), body: node('body') };
  try { await fn(); } finally { globalThis.document = had; }
  return asked;
}
/** The app around dim-units.js as the model stands now; `labels` collects the names of the undo steps. */
const appOn = (ed, L1, state = {}) => {
  const labels = [];
  const A = { ed: () => ed, units: () => 'ftin', t: say, S: { data: OPS.snapshotModel(ed), level: L1.id, ...state }, renderProps: () => {}, mergeJournals, commit: (op, opts) => { labels.push(opts.label); ed.modelChange(op, opts); } };
  return { A, labels };
};
/** Draws one dimension of any kind and returns its record. */
const add = (ed, op) => { const had = new Set(DU.readAllDims(W(ed)).map((d) => d.guid)); ed.modelChange(op); return DU.readAllDims(W(ed)).find((d) => !had.has(d.guid)).spec; };
const dim = (ed, L1, rec) => add(ed, PA.savePlanAnno({ kind: 'dim', view: 'plan:' + L1.guid, axis: 'aligned', offset: 600, ...rec, level: L1.guid }));
const free = (y) => [{ k: 'p', p: [0, y] }, { k: 'p', p: [3000, y] }];
const on = (guid, station) => ({ k: 'w', wall: guid, reference: 'center', station });
/** The mixed-units line of a dimension's Properties: its units, its words and its Unify units button (null: no line). */
const line = (A) => { const n = DU.mixedNote({ A, t: say, el: h, recs: DU.readAllDims(W(A.ed())) }); return n && { units: find(n, 'data-mixu-to').kids.map((o) => o.attrs.value), text: words(n).join(' | '), go: find(n, 'data-mixu-go') }; };
/** Picks `units` in a dimension's Units list → the questions asked and what the dimension was saved with (null: not saved). */
const pickUnits = async (A, rec, units, answer = 'back') => {
  let saved = null;
  const asked = await onPage(answer, () => DU.setDimUnits({ A, t: say, recs: DU.readAllDims(W(A.ed())), rec, units, save: (u) => { saved = u; } }));
  return { asked, saved };
};

await step('the mixed-units line and the question count what is drawn, not only a dimension\'s own units', async () => {
  const { ed, L1, south, north } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid, north.guid], 'cm'));
  add(ed, WDIM.saveWallDimension({ refs: [{ wall: south.guid, reference: 'center', station: 0.5 }, { wall: north.guid, reference: 'center', station: 0.5 }], axis: 'y', offset: 300, view: 'plan:' + L1.guid, level: L1.guid }));
  const loose = dim(ed, L1, { refs: free(-1000) });
  add(ed, PA.savePlanAnno({ kind: 'spot', view: 'plan:' + L1.guid, ref: on(south.guid, 0), level: L1.guid }));
  const { A } = appOn(ed, L1);
  const said = line(A);
  assert.deepEqual(said?.units, ['cm', 'ftin'], 'the dimension between two walls in centimeters is drawn in them, and so is the spot level on one');
  assert(said.text.includes('model.units.cm 2, model.units.ftin 1'), said.text);
  assert.deepEqual(await pickUnits(A, loose, 'cm'), { asked: [], saved: 'cm' }, 'centimeters are on the drawing already');
});

await step('a chain counts every unit it writes, in any order of its points, and picking the elements\' units asks too', async () => {
  const fresh = async () => {
    const b = await building();
    b.ed.modelChange(OPS.setObjectUnits([b.south.guid], 'cm'));
    b.ed.modelChange(OPS.setObjectUnits([b.door.guid], 'mm'));
    const jamb = (edge) => ({ k: 'o', open: b.door.guid, reference: 'center', edge });
    const chain = (units) => add(b.ed, PA.savePlanAnno({ kind: 'chain', view: 'plan:' + b.L1.guid, axis: 'aligned', offset: 600, overall: true, units, refs: [on(b.south.guid, 0), on(b.south.guid, 1), jamb('s'), jamb('e')], level: b.L1.guid }));
    dim(b.ed, b.L1, { refs: free(-1000) });
    return { ...b, chain };
  };
  let b = await fresh();
  b.chain();
  assert.deepEqual(line(appOn(b.ed, b.L1).A)?.units.sort(), ['cm', 'ftin', 'mm'], 'the pieces in the door\'s millimeters, the whole in the wall\'s centimeters');
  // "The elements' units" on a dimension, then on a chain, that had the drawing's by name
  b = await fresh();
  const held = dim(b.ed, b.L1, { refs: [on(b.south.guid, 0), on(b.south.guid, 1)], units: 'ftin' });
  let r = await pickUnits(appOn(b.ed, b.L1).A, held, '');
  assert(r.asked.length === 1 && r.asked[0].includes('"to":"model.units.cm"') && r.saved === null, JSON.stringify(r));
  b = await fresh();
  r = await pickUnits(appOn(b.ed, b.L1).A, b.chain('ftin'), '');
  assert(r.asked.length === 1 && r.asked[0].includes('"to":"model.units.mm"') && r.saved === null, JSON.stringify(r));
});

await step('with Dimensions on, the units of walls and openings are on the drawing', async () => {
  const { ed, L1, south, north, door } = await building();
  ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
  ed.modelChange(OPS.setObjectUnits([door.guid], 'mm'));
  ed.modelChange(OPS.setObjectUnits([north.guid], 'm'));
  const loose = dim(ed, L1, { refs: free(-1000) });
  const { A } = appOn(ed, L1, { dims: true });
  A.S.data = { ...A.S.data, walls: A.S.data.walls.map((x) => (x.guid === north.guid ? { ...x, bulge: 0.2 } : x)) };   // the view dimensions no curved wall
  const said = line(A);
  assert.deepEqual(said?.units.sort(), ['cm', 'ftin', 'mm'], 'the view writes the wall\'s and the door\'s units, not the curved wall\'s');
  assert(said.text.includes('model.units.cm (mixu.viewdims)'), said.text);
  assert.deepEqual(await pickUnits(A, loose, 'cm'), { asked: [], saved: 'cm' });
});

await step('Unify units from a dimension says when it also takes the elements\' units off, and names the undo step for it', async () => {
  const en = JSON.parse(fs.readFileSync(path.join(app, 'lang/en.json'), 'utf8'));
  for (const key of ['objunits.dim.sub', 'objunits.dim.note']) assert(en[key] && en['@context'][key], key);
  for (const own of [true, false]) {
    const { ed, L1, south } = await building();
    if (own) ed.modelChange(OPS.setObjectUnits([south.guid], 'cm'));
    const loose = dim(ed, L1, { refs: free(-1000) });
    dim(ed, L1, { refs: free(-2000), units: 'mm' });
    const label = own ? 'objunits.unify.label' : 'mixu.label';
    let { A, labels } = appOn(ed, L1);
    const said = line(A);
    assert.equal(said.text.includes('objunits.dim.note'), own, said.text);
    said.go.on.click();
    assert.deepEqual([labels, unitsNow(ed)], [[label], {}], 'the line\'s button');
    ed.undo();
    ({ A, labels } = appOn(ed, L1));
    const { asked } = await pickUnits(A, loose, 'm', 'unify');
    const keys = own ? ['objunits.dim.sub', 'objunits.ask.unify'] : ['mixu.sub', 'mixu.unify'];
    assert(asked.length === 1 && keys.every((k) => asked[0].includes(k)), asked.join());
    assert.deepEqual([labels, unitsNow(ed)], [[label], {}], 'the question\'s button');
  }
});

await step('element Properties do not show the mixed-units line for a dimension\'s units alone', async () => {
  const { ed, L1, south, north } = await building();
  dim(ed, L1, { refs: free(-1000), units: 'mm' });
  const note = async () => {
    let block;
    await onPage('back', () => { block = UI.objectUnitsBlock({ kb: () => 0, selectedKeys: () => [W(ed).byGuid(south.guid)], picked: () => null, api: appOn(ed, L1).A }); });
    assert(find(block, 'data-objunits'), 'the Units list');
    return find(block, 'data-objunits-note');
  };
  assert.equal(await note(), null);
  ed.modelChange(OPS.setObjectUnits([north.guid], 'cm'));
  assert(await note(), 'an element writes other units: the line is there, dimensions\' units included');
});

console.log('MU.3 units per object: ' + done.length + ' checks passed: ' + done.join('; ') + '.');

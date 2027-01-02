/* SPDX-License-Identifier: Apache-2.0 */
/**
 * Units per object (0.13 MU.3), second part: spot levels, the dimensions placed in elevations and sections (on screen and on sheets),
 * the schedules of types and their layers, and sweeps and ceiling coves. The building, the views and the panel are made by the app's
 * own modules on a stand-in for the page. Node only, no libraries.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = [path.join(here, '../app'), path.join(here, '../../app'), path.join(here, '../public_html/assets/apps/bimcraft/dev')]
  .find((d) => fs.existsSync(path.join(d, 'model-tools.js')));
// the sheets' module names the 3D library (for its pictures of 3D views, none here); a clone has no copy of it
register('data:text/javascript,' + encodeURIComponent("export const resolve = (spec, ctx, next) => (spec === 'three' ? { url: 'data:text/javascript,', shortCircuit: true } : next(spec, ctx));"), import.meta.url);
const load = (f) => import(pathToFileURL(path.join(app, f)));

// ---- a page that only holds what is put on it
const none = () => {};
class Node_ {
  constructor(tag) { Object.assign(this, { tag, kids: [], on: {}, attrs: {}, style: {}, dataset: {}, textContent: '', value: '', classList: { add: none, remove: none, toggle: none, contains: () => false } }); }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'value') this.value = v; }
  append(...k) { this.kids.push(...k.flat().filter((x) => x !== null && x !== undefined && x !== false)); }
  prepend(...k) { this.kids.unshift(...k); }
  replaceChildren(...k) { this.kids = k; }
  addEventListener(k, fn) { this.on[k] = fn; }
  fire(k, e) { this.on[k]({ preventDefault: none, stopPropagation: none, target: this, ...e }); }
  all() { return [this, ...this.kids.flatMap((k) => k.all?.() || [])]; }
  words() { return this.textContent + this.kids.map((k) => (k.words ? k.words() : String(k))).join(''); }
  with(attr, v) { return this.all().find((x) => attr in x.attrs && (v === undefined || x.attrs[attr] === v)); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 800 }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  removeAttribute() {} remove() {} focus() {} select() {} after() {} closest() { return null; } contains() { return false; }
}
const body = new Node_('body');
globalThis.localStorage = { getItem: () => null, setItem: none };
globalThis.window = { addEventListener: none, innerWidth: 1200, innerHeight: 800 };
globalThis.document = Object.assign(new Node_('document'), { body, head: new Node_('head'), createElement: (t) => new Node_(t), createElementNS: (_, t) => new Node_(t), createTextNode: (s) => s, getElementById: () => null });
globalThis.setInterval = () => 0;

const { t, init } = await load('i18n.js');
init({ strings: JSON.parse(fs.readFileSync(path.join(app, 'lang/en.json'), 'utf8')) });
const WebIFC = await load('ifc/api.js');
const [{ IfcModel }, N, OPS, { IfcEditor }, { ModelWriter }, DU, OU, UI, RS, EE, PA, SD, TY, SW, CO, UR, QS] = await Promise.all(['ifc-model.js', 'new-model.js', 'model-ops.js', 'ifc-edit.js',
  'model-write.js', 'dim-units.js', 'object-units.js', 'object-units-ui.js', 'res-sheets.js', 'elev-edit.js', 'plan-annos.js', 'schedule-data.js', 'element-types-ui.js', 'sweeps-model.js', 'coves.js', 'unrolled-model.js',
  'quantity-schedules.js'].map(load));
const { fmtLen } = await load('model-units.js');
const { mountRsuSheets } = await load('rsu-sheets.js'), { mountElevEdit } = await load('elev-edit-ui.js'), SU = await load('sweeps-ui.js');
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = none; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };

let passed = 0, steps = 0;
const step = async (name, fn) => { steps++; try { await fn(); passed++; } catch (e) { console.error('FAIL ' + name + ': ' + e.message); } };

// ---- the building: a 6 m × 4 m room 3 m high on each of two levels, a door in the south wall, a window in each long wall at the same place
let eng, model, ed;
const open = async (bytes) => { eng = await quiet(IfcModel.create)(WebIFC, null); model = await quiet((b) => eng.load(b, none, { worker: false }))(bytes); ed = new IfcEditor(WebIFC, eng); };
await open(new TextEncoder().encode(N.newBuilding({ name: 'Own units', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'u.ifc', now: new Date('2026-12-01T12:00:00Z') })));
const W = () => new ModelWriter(ed.W, ed.api, ed.mid), snap = () => OPS.snapshotModel(ed);
const [L1, L2] = snap().levels, corners = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
for (const l of [L1, L2]) ed.modelChange(OPS.drawWalls({ storey: l.guid, segs: corners.map((a, i) => ({ a, b: corners[(i + 1) % 4] })), typeKey: 'ext-2x6', height: 3000 }));
const wallAt = (l, y) => snap().walls.find((w) => w.storey === l.id && w.a[1] === y && w.b[1] === y);
const south = wallAt(L1, 0), north = wallAt(L1, 4000), above = wallAt(L2, 0);
ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'door-single', offset: 500 }));
ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'win-fixed', offset: 3000, width: 1200, height: 1100, sill: 900 }));
ed.modelChange(OPS.placeOpening({ wall: north.guid, typeKey: 'win-fixed', offset: 1000, width: 1200, height: 1100, sill: 900 }));
const door = snap().openings.find((o) => o.kind === 'door'), win = snap().openings.find((o) => o.kind === 'window' && o.wall === south.id);
ed.modelChange(OPS.placeRoof({ storey: L2.guid, seed: [3000, 2000], kind: 'gable' }));
await open(ed.save());   // the sheets draw the shapes of the file as it was opened

let units = 'ftin';
const S = { on: true, kind: 'plan', callout: null, level: L1.id, tool: 'select', dims: false, get units() { return units; }, data: snap() };
const labels = [];
const change = (op) => { const r = ed.modelChange(op); S.data = snap(); return r; };
const own = (list, u) => change(OPS.setObjectUnits([].concat(list).map((x) => x.guid), u));
const host = { model: () => model, ifc: () => eng, editor: () => ed, fileName: () => 'House.ifc', status: none, viewer: () => ({ selection: new Set() }), select: none };
const A = {
  S, t, host, root: new Node_('root'), ed: () => ed, units: () => units, kb: () => 0, pv: () => null, ask: () => null, annoKey: () => '', level: () => S.data.levels[0], selectedKeys: () => [], loopsOf: (id) => OPS.loopsOf(ed, id), schedules: () => [], sceneFor: () => ({}), sizeName: () => '', storeyMatrix: () => null,
  commit(op, o) { labels.push(o?.label); change(op); },
};
const exts = [], modelUi = { extend: (e) => { exts.push(e); return A; } };
/** What `fn` gives with these units on, which are taken off again. */
const withUnits = (pairs, fn) => { for (const [x, u] of pairs) own(x, u); try { return fn(); } finally { own(pairs.flatMap(([x]) => x), ''); } };

await step('a spot level reads in the units of the element it was put on', () => {
  const on = { k: 'w', wall: south.guid, reference: 'center', station: 0.5 };
  const say = (rec, u = 'ftin') => PA.annoGeometry({ kind: 'spot', storey: L1.id, z: 2743.2, ...rec }, PA.planContext(W(), L1.id), { ratio: 50, units: u }).text;
  const onDoor = { k: 'o', open: door.guid, edge: 's', reference: 'center' };
  assert.equal(say({ ref: on }), '+9\'-0"');
  withUnits([[south, 'cm']], () => {
    assert.equal(say({ ref: on }), '+2.743 m', 'a metric level reads in meters, as on a spot level given centimeters');
    assert.equal(say({ ref: onDoor }), '+2.743 m', 'a door with no units of its own counts as part of its wall');
    assert.equal(say({ ref: { k: 'p', p: [3000, 2000] } }), '+9\'-0"', 'on no element: the drawing\'s');
    assert.equal(say({ ref: { ...on, wall: north.guid } }), '+9\'-0"');
    assert.equal(say({ ref: on, units: 'ftin' }), '+9\'-0"', 'a spot level given units keeps them, also the drawing\'s');
    assert.equal(say({ ref: on, units: 'in' }), '+108 in');
    assert.equal(say({ ref: on }, 'mm'), '+2.743', 'every metric level reads in meters already');
    // Properties: the mixed-units line counts it, and its Units list says what the default is
    const rec = { kind: 'spot', view: 'plan:' + L1.guid, ref: on, z: 0 };
    change(PA.savePlanAnno({ ...rec, level: L1.guid }));
    const el = (tag, attrs = {}, ...kids) => { const n = new Node_(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
    const note = DU.mixedNote({ A, t, el, recs: [...DU.readAllDims(W()), { spec: { kind: 'dim', units: 'ftin', refs: [] }, units: 'ftin' }] });
    assert(note && /Centimeters/.test(note.words()), 'centimeters are on the drawing: ' + note?.words());
    assert.equal(OU.measuresOwn(rec, S.data), true);
    assert.equal(OU.measuresOwn({ ...rec, ref: { ...on, wall: north.guid } }, S.data), false);
  });
  withUnits([[south, 'cm'], [door, 'in']], () => assert.equal(say({ ref: onDoor }), '+108 in'));
});

// ---- dimensions placed in elevations and sections
const sec = change(RS.placeSectionLine({ level: L1.guid, a: [-1000, 2000], b: [7000, 2000], look: 'left', depth: 3000 })).guid;
const put = (view, a, b) => { const had = new Set(EE.readViewDims(W()).map((d) => d.id)); change(EE.addViewDim({ view, a, b })); return EE.readViewDims(W()).find((d) => !had.has(d.id)).id; };
const E = 'elevation:south', at = (o) => [o.offset, o.offset + o.width];
const [x0, x1] = at(win), sill = win.sill;
const D = {
  wall: put(E, [0, 0], [6000, 0]), window: put(E, [x0, sill], [x1, sill]), below: put(E, [x0, 0], [x1, 0]), sill: put(E, [x0 + 300, 0], [x0 + 300, sill]), side: put(E, [0, 0], [x0, 0]),
  height: put(E, [5000, 0], [5000, 3000]), both: put(E, [5500, 0], [5500, 6000]), free: put(E, [7000, 0], [8000, 0]), half: put(E, [0, 1500], [2510, 1500]),
  back: put('elevation:north', [-6000, 0], [0, 0]), cut: put('section:' + sec, [0, 0], [6000, 0]),
};
const R = { frames: [], terrain: null, get secs() { return RS.readSectionLines(W()); } };
const sheets = mountRsuSheets({ R, t, L: (mm) => fmtLen(mm, units), writer: W, bandOf: () => null, groundLevel: () => S.data.levels[0], creditsSchedule: () => null, A, PAPER_KEY: 'x', interiorCtx: new Map() });
mountElevEdit(modelUi);
const EV = globalThis.window.bimcraftElevEdit, dlg = new Node_('section'), svg = new Node_('svg');
svg.parentElement = new Node_('div');
dlg.querySelector = (q) => (q === '[data-ev-svg]' ? svg : q.startsWith('[data-ev-tool') ? new Node_('button') : null);
/** The figures of the placed dimensions, by name: on sheets and on screen, which have to say the same. */
function figures() {
  const out = {}, input = sheets.setInput(), view = (l, r) => l.find((x) => x.ref === r).view;
  for (const [key, v] of [[E, view(input.elevations, 'south')], ['elevation:north', view(input.elevations, 'north')], ['section:' + sec, view(input.sections, sec)]]) {
    const mine = EE.readViewDims(W(), key), notes = v.notes.filter((n) => n.t === 'dim' && n.a && mine.some((d) => d.a === n.a || (String(d.a) === String(n.a) && String(d.b) === String(n.b) && d.off === n.off)));
    Object.assign(EV.state, { dlg, key, tool: 'select', sel: null });
    EV.draw();
    for (const d of mine) {
      const name = Object.keys(D).find((k) => D[k] === d.id), onSheet = notes.find((n) => String(n.a) === String(d.a) && String(n.b) === String(d.b)).text;
      out[name] = onSheet;
      const onScreen = svg.with('data-ev-dim', d.id).all().find((x) => x.tag === 'text').textContent;
      assert([onSheet, onSheet.replace(/ \[.*/, '')].includes(onScreen), name + ': the view says ' + onScreen + ', the sheet ' + onSheet);   // a short one drops its second unit on screen
    }
  }
  return out;
}
const drawn = Object.fromEntries(Object.entries(D).map(([k, id]) => [k, fmtLen(EE.readViewDims(W()).find((d) => d.id === id).len, 'ftin')]));
const cm = (k) => Math.round(EE.readViewDims(W()).find((d) => d.id === D[k]).len) / 10 + ' cm', mm = (k) => Math.round(EE.readViewDims(W()).find((d) => d.id === D[k]).len) + ' mm';
await step('nothing set: the drawing\'s units in every view', () => assert.deepEqual(figures(), drawn));
await step('a wall in centimeters: what lies on its edges', () => {
  withUnits([[south, 'cm']], () => assert.deepEqual(figures(), { ...drawn, wall: cm('wall'), sill: cm('sill'), side: cm('side'), height: cm('height') },
    'its length, its height, a sill above its foot and the way to a window; not the window\'s own width, a free point, two walls in different units, or the wall behind'));
  withUnits([[[south, above], 'cm']], () => assert.equal(figures().both, cm('both'), 'over two walls that have the same'));
  withUnits([[north, 'cm']], () => assert.deepEqual(figures(), { ...drawn, back: cm('back'), cut: cm('cut') }, 'the north wall: seen from the north and in the section, not through the south wall'));
});
await step('a window in millimeters, in and out of a wall in centimeters', () => {
  withUnits([[win, 'mm']], () => assert.deepEqual(figures(), { ...drawn, window: mm('window'), below: mm('below'), sill: mm('sill'), side: mm('side') }, 'below it, in line with its edges, too'));
  withUnits([[south, 'cm'], [win, 'mm']], () => { const f = figures(); assert.deepEqual([f.wall, f.window, f.sill], [cm('wall'), mm('window'), mm('sill')]); });
});
await step('a dimension left behind by its element, and a unit that is the drawing\'s own', () => {
  own([south, win], 'cm');
  change(OPS.changeOpening(win.guid, { offset: win.offset + 120 }));
  let f = figures();
  assert.deepEqual([f.window, f.below, f.side, f.wall], [drawn.window, drawn.below, drawn.side, cm('wall')], 'it does not follow the window, and no longer reads in its units');
  ed.undo(); S.data = snap();
  units = 'cm';
  f = figures();
  assert.deepEqual([f.window, f.wall], ['120', '600'], 'no mark when it is the drawing\'s unit');
  units = 'ftin';
  change(DU.saveDrawingAlt('cm'));
  f = figures();
  assert.deepEqual([f.wall, f.free], [cm('wall'), drawn.free + ' [100 cm]'], 'with centimeters as second unit too: once');
  change(DU.saveDrawingAlt('mm'));
  assert.equal(figures().wall, '600 cm [6000 mm]');
  change(DU.saveDrawingAlt(''));
  own([south, win], '');
});
await step('an unrolled elevation', () => {
  change(UR.saveUnrolled({ name: 'Round', walls: [south.guid], side: 'left' }));
  const key = 'unrolled:' + UR.readUnrolled(W())[0].id;
  change(EE.addViewDim({ view: key, a: [0, 0], b: [6000, 0] }));
  const say = () => sheets.setInput().unrolled[0].view.notes.filter((n) => n.t === 'dim').map((n) => n.text);
  assert.deepEqual(say(), [drawn.wall]);
  withUnits([[south, 'cm']], () => assert.deepEqual(say(), ['600 cm']));
});

// ---- types and their layers
const sch = () => SD.modelSchedules(ed, { units, t }).all;
const sum = (sc, j) => sc.nums.reduce((s, r) => s + r[j], 0);
await step('Layers: a type\'s elements in other units are lines of their own', () => {
  const plain = sch().layers, type = plain.rows[0][1], mine = (sc) => sc.rows.filter((r) => r[0] === plain.rows[0][0] && r[1] === type), per = mine(plain).length;
  assert(per > 1 && plain.rows.every((r) => !/ cm$/.test(r[6])));
  withUnits([[south, 'cm']], () => {
    const sc = sch().layers, rows = mine(sc), cmRows = rows.filter((r) => / cm$/.test(r[6]));
    assert.deepEqual([rows.length, cmRows.length], [2 * per, per], 'each layer once in the wall\'s centimeters and once for the others');
    assert(cmRows.every((r) => r[7] === '1') && rows.filter((r) => !/ cm$/.test(r[6])).every((r) => r[7] === '7'), 'one wall and seven');
    assert.equal(sum(sc, 3).toFixed(0), sum(plain, 3).toFixed(0), 'the volumes add up to the same');
    assert.deepEqual(sc.total, plain.total);
    const walls = sch().walls;
    assert.deepEqual(walls.rows.map((r) => r[2]).sort(), ['1', '7'], 'as in Walls by type');
  });
  withUnits([[snap().walls, 'cm']], () => assert.equal(mine(sch().layers).length, per, 'all in centimeters: one line a layer'));
  units = 'cm';
  withUnits([[south, 'cm']], () => assert.deepEqual(sch().layers.rows.length, plain.rows.length, 'the drawing\'s own unit splits nothing'));
  units = 'ftin';
});
await step('Roof types: one line for the roofs in each unit', () => {
  const list = [{ key: 'a', name: 'Eaves', eaves: { overhang: 600, rake: 300 } }, { key: 'b', name: 'Unused', eaves: { overhang: 450 } }], roofs = [{ id: 1, typeKey: 'a' }, { id: 2, typeKey: 'a' }, { id: 3, typeKey: 'a' }];
  const sc = (byId) => TY.roofTypeSchedule(list, roofs, { t, units: 'mm', len: (v) => fmtLen(v, 'mm'), own: { byId } });
  const cells = (s) => s.rows.map((r) => [r[0], r[1], r[2], r[3], r[5]].join('|'));
  assert.deepEqual(cells(sc(new Map())), ['Eaves|600|300||3', 'Unused|450|||0']);
  const split = sc(new Map([[2, 'cm']]));
  assert.deepEqual(cells(split), ['Eaves|600|300||2', 'Eaves|60 cm|30 cm||1', 'Unused|450|||0']);
  assert.deepEqual(split.ids, [[1, 3], [2], []]);
  assert.deepEqual(cells(sc(new Map([[1, 'cm'], [2, 'cm'], [3, 'cm']]))), ['Eaves|60 cm|30 cm||3', 'Unused|450|||0']);
});
await step('Wall types, takeoff data: one line per type, in its walls\' units when they all have the same', () => {
  const assembly = { layers: [], takeoff: { unit: { name: 'Block', length: 400, height: 200 }, mortar: { name: 'Lime', joint: 10 } } };
  const walls = [1, 2].map((id) => ({ id, guid: 'w' + id, typeKey: 'blocks', typeName: 'Blocks', assembly, storey: 1, len: 1000, height: 1000, t: 200, a: [0, 0], b: [1000, 0] }));
  const row = (byId) => QS.quantitySchedules({ walls, openings: [], levels: [], ownUnits: { byId } }, { fmtLen: (v) => fmtLen(v, 'mm'), fmtArea: String, t, unit: 'mm' }).walltakeoff.rows.map((r) => r.slice(1, 3));
  assert.deepEqual(row(new Map()), [['Block, 400 mm x 200 mm', 'Lime, 10 mm']]);
  assert.deepEqual(row(new Map([[1, 'cm']])), [['Block, 400 mm x 200 mm', 'Lime, 10 mm']]);
  assert.deepEqual(row(new Map([[1, 'cm'], [2, 'cm']])), [['Block, 40 cm x 20 cm', 'Lime, 1 cm']]);
});

// ---- sweeps and coves
await step('sweeps: a Units list, their lengths in the panel and a schedule line of their own', () => {
  const profile = SW.allProfiles(W())[0];
  for (const w of [south, north]) change(SW.addSweep({ mode: 'walls', where: 'top', hosts: [{ guid: w.guid, side: 'L' }], stop: false, profile }));
  const [a, b] = SW.readSweeps(W());
  assert.deepEqual(UI.unitTargets(W(), [a.id], null), [a.guid], 'it is offered units');
  const rows = () => SU.sweepSchedule(W(), { t, units, len: (v) => fmtLen(v, units) }), whole = fmtLen(a.length + b.length, 'ftin');
  assert.deepEqual(rows().rows.map((r) => r.slice(2)), [['2', whole]]);
  assert.deepEqual(rows().ids, [[a.id, b.id]], 'a line picks all its sweeps');
  withUnits([[a, 'cm']], () => {
    assert.deepEqual(rows().rows.map((r) => r.slice(2)).sort(), [['1', fmtLen(a.length, 'cm') + ' cm'], ['1', fmtLen(b.length, 'ftin')]].sort());
    assert.equal(rows().total[3], whole, 'a total of both: the drawing\'s units');
    assert.deepEqual(rows().ids, rows().rows.map((r) => [(/ cm$/.test(r[3]) ? a : b).id]), 'and a line in other units its own');
    change(OPS.changeWall(south.guid, { height: 2900 }));   // the sweep is built again
    assert.equal(OU.objectUnits(W()).byGuid.get(a.guid), 'cm', 'it keeps its units when its wall changes');
    ed.undo(); S.data = snap();
  });
});
await step('a ceiling cove and its strip: one choice for both, read and typed in it', () => {
  change(CO.addCove({ mode: 'walls', hosts: [{ guid: south.guid, side: 'L' }], drop: 254, strip: { on: true, kelvin: 3000, brightness: 80 } }));
  const c = CO.readCoves(W())[0], pair = [c.cove.guid, c.strip.guid].sort();
  for (const p of [c.cove, c.strip]) assert.deepEqual(UI.unitTargets(W(), [p.id], null).sort(), pair, 'the cove or the strip picked');
  SU.mountSweeps(modelUi);
  const panel = globalThis.window.bimcraftSweeps;
  const item = () => { panel.open(); panel.render(); return A.root.with('data-cv-item', c.group); }, field = () => item().with('data-cv-edrop');
  assert(item().words().includes('10"') && field().value === '10"', item().words());
  own([c.cove, c.strip], 'cm');
  assert.equal(field().value, '25.4 cm');
  assert(item().words().includes(fmtLen(c.length, 'cm') + ' cm') && !item().words().includes('"'), item().words());
  const i = field(); i.value = '30'; i.fire('change');
  item().with('data-cv-apply').fire('click');
  assert.equal(Math.round(CO.readCoves(W())[0].drop), 300, 'a bare number is in the cove\'s centimeters');
  assert.deepEqual(pair.map((g) => OU.objectUnits(W()).byGuid.get(g)), ['cm', 'cm'], 'and both keep them');
});

console.log('Units per object in views, schedules and sweeps: ' + passed + ' of ' + steps + ' steps passed.');
if (passed !== steps) process.exitCode = 1;

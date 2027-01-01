/* SPDX-License-Identifier: Apache-2.0 */
/**
 * The second unit in brackets (MU.2) on the figures BimCraft writes itself: a plan's wall and grid dimensions, the click-and-type
 * figures, and the dimensions and level marks of elevations and sections, on screen, on sheets, in the PDF and in DXF. The views are
 * made by the app's own modules on a stand-in for the page. Node only, no libraries.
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
  append(...k) { this.kids.push(...k.filter((x) => x && typeof x === 'object')); }
  replaceChildren(...k) { this.kids = k; }
  addEventListener(k, fn) { this.on[k] = fn; }
  fire(k, e) { this.on[k]({ preventDefault: none, stopPropagation: none, ...e }); }
  all() { return [this, ...this.kids.flatMap((k) => k.all?.() || [])]; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 800 }; }
  getScreenCTM() { return { a: 0.05, d: 0.05, e: 0, f: 0 }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  removeAttribute() {} remove() {} focus() {} select() {} after() {} closest() { return null; } contains() { return false; }
}
const body = new Node_('body');
globalThis.localStorage = { getItem: () => null, setItem: none };
globalThis.window = { addEventListener: none, innerWidth: 1200, innerHeight: 800 };
globalThis.document = Object.assign(new Node_('document'), { body, head: new Node_('head'), createElement: (t) => new Node_(t), createElementNS: (_, t) => new Node_(t), createTextNode: () => new Node_('#text'), getElementById: () => null });
globalThis.DOMPoint = class { constructor(x, y) { this.x = x; this.y = y; } matrixTransform(m) { return { x: this.x * m.a + m.e, y: this.y * m.d + m.f }; } };
globalThis.setInterval = () => 0;   // the figures' look a few times a second: asked for by hand here

const { t, init } = await load('i18n.js');
init({ strings: JSON.parse(fs.readFileSync(path.join(app, 'lang/en.json'), 'utf8')) });
const WebIFC = await load('ifc/api.js');
const [{ IfcModel }, N, OPS, { IfcEditor }, { ModelWriter }, DU, MG, RS, CAD, EE, CV, UR, PA] = await Promise.all(['ifc-model.js', 'new-model.js', 'model-ops.js', 'ifc-edit.js',
  'model-write.js', 'dim-units.js', 'model-grids.js', 'res-sheets.js', 'plan-cad.js', 'elev-edit.js', 'comforts-views.js', 'unrolled-model.js', 'plan-annos.js'].map(load));
const { fmtLen } = await load('model-units.js'), { planPdf } = await load('model-pdf.js');
const { mountMuiData } = await load('mui-data.js'), { mountGrids } = await load('model-grids-ui.js'), { mountTempDims } = await load('tempdims-ui.js'), { mountTempDimViews } = await load('tempdims-views-ui.js');
const { mountRsuSheets } = await load('rsu-sheets.js'), { mountElevEdit } = await load('elev-edit-ui.js');
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = none; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };

let passed = 0, steps = 0;
const step = async (name, fn) => { steps++; try { await fn(); passed++; } catch (e) { console.error('FAIL ' + name + ': ' + e.message); } };

// ---- the building: a 6 m × 3.81 m room, two levels 3048 mm apart, a door 200 mm from a corner, a grid of three lines
let eng, model, ed;
const open = async (bytes) => { eng = await quiet(IfcModel.create)(WebIFC, null); model = await quiet((b) => eng.load(b, none, { worker: false }))(bytes); ed = new IfcEditor(WebIFC, eng); };
await open(new TextEncoder().encode(N.newBuilding({ name: 'Two units', levels: N.stackLevels(2, 3048, (i) => 'Level ' + (i + 1)), fileName: 'u.ifc', now: new Date('2026-12-01T12:00:00Z') })));
const W = () => new ModelWriter(ed.W, ed.api, ed.mid), snap = () => OPS.snapshotModel(ed);
const [L1] = snap().levels, corners = [[0, 0], [6000, 0], [6000, 3810], [0, 3810]];
ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: corners.map((a, i) => ({ a, b: corners[(i + 1) % 4] })), typeKey: 'int-2x4', height: 2700 }));
const south = snap().walls.find((w) => w.a[1] === 0 && w.b[1] === 0), west = snap().walls.find((w) => w.a[0] === 0 && w.b[0] === 0);
ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'door-single', offset: 200 }));
ed.modelChange(MG.placeGrid({ storey: L1.guid, axes: [0, 3048, 6096].map((x, i) => ({ tag: String(i + 1), a: [x, -1000], b: [x, 5000], fam: 'u' })) }));
ed.modelChange(MG.changeGrid({ dims: true }));

let units = 'ftin', picked = [];
const S = { on: true, kind: 'plan', callout: null, level: L1.id, tool: 'select', dims: true, wallFrom: 'center', wallGrow: 'start', get units() { return units; }, data: snap() };
const second = (u) => { ed.modelChange(DU.saveDrawingAlt(u)); S.data = snap(); };
const saves = [];
const host = { model: () => model, ifc: () => eng, editor: () => ed, fileName: () => 'House.ifc', status: none, viewer: () => ({ selection: new Set(picked) }), select: none };
const pv = { pxToMm: (px) => px * 10, scale: 0.1, toScreen: (p) => ({ x: p[0] * 0.1, y: -p[1] * 0.1 }), canvas: body, scene: { dims: [] }, hit: () => null };
const exts = [];
const A = {
  S, t, host, root: new Node_('root'), ed: () => ed, units: () => units, kb: () => 0, pv: () => pv, ask: () => null, viewRange: () => ({ scale: 50 }), level: () => S.data.levels[0],
  selectedKeys: () => picked, wallsHere: () => S.data.walls.filter((w) => w.storey === S.level), gripWall: () => S.data.walls.find((w) => w.id === picked[0]) || null,
  drawOverlay: none, loopsOf: () => ({ rooms: [], outlines: [] }), schedules: () => [], sceneFor: () => ({}), sizeName: () => '', storeyMatrix: () => null,
  commit(op, o) { saves.push(o?.label); ed.modelChange(op); S.data = snap(); },
};
const modelUi = { extend: (e) => { exts.push(e); return A; } };
const field = mountTempDims(modelUi);
mountGrids(modelUi);
const grid = exts.find((e) => e.settled);
grid.refresh?.();
const plan = mountMuiData({ MS: { pv: null }, S, exts: [grid], PR: {}, ed: () => ed, kb: () => 0, projectWallType: () => null, host, CUT: 1200, RCP_CUT: 2300 });
const scene = () => { grid.refresh?.(); return plan.makeScene({ full: true }); };
const texts = (dims) => dims.map((d) => d.text);
const wallTexts = (guid) => texts(scene().dims.filter((d) => d.wall === guid));
const gridTexts = () => texts(scene().dims.filter((d) => d.grid));
const plainScene = JSON.stringify(scene().dims);

await step('a plan\'s wall and grid dimensions', () => {
  assert.deepEqual(wallTexts(west.guid), ['12\'-6"'], 'no second unit: as before');
  assert.deepEqual(gridTexts(), ['10\'-0"', '10\'-0"', '20\'-0"']);
  assert(!/alt/.test(plainScene), 'and nothing new on them');
  second('cm');
  assert.equal(S.data.dimAlt, 'cm');
  assert.deepEqual(wallTexts(west.guid), ['12\'-6" [381 cm]']);
  assert.deepEqual(wallTexts(south.guid).at(-1), '19\'-8 1/4" [600 cm]', 'the whole wall, after its door\'s chain');
  assert(wallTexts(south.guid).length >= 4 && wallTexts(south.guid).every((s) => / \[[\d.]+ cm\]$/.test(s)), 'every part of the chain');
  assert.deepEqual(gridTexts(), ['10\'-0" [304.8 cm]', '10\'-0" [304.8 cm]', '20\'-0" [609.6 cm]']);
  units = 'cm';
  assert.deepEqual([wallTexts(west.guid), gridTexts()], [['381'], ['304.8', '304.8', '609.6']], 'the drawing\'s own unit is not written twice');
  units = 'ftin';
});

await step('a wall with units of its own', () => {
  ed.modelChange(OPS.setObjectUnits([west.guid], 'cm')); S.data = snap();
  assert.deepEqual(wallTexts(west.guid), ['381 cm'], 'its unit is the second one: once');
  second('mm');
  assert.deepEqual(wallTexts(west.guid), ['381 cm [3810 mm]']);
  second('ftin');
  assert.deepEqual(wallTexts(west.guid), ['381 cm'], 'no bracket when the second unit is the drawing\'s own');
  ed.modelChange(OPS.setObjectUnits([west.guid], ''));
  second('cm');
});

const dimsOf = (cad) => cad.blocks[0].entities.filter((e) => e.type === 'DIMENSION');
const said = (items) => items.filter((i) => i.t === 'text').map((i) => i.s);
await step('sheets, PDF, DXF and DWG of that plan', () => {
  const sc = scene(), all = texts(sc.dims), stub = wallTexts(south.guid)[0], first = stub.replace(/ \[.*/, '');   // between the corner and the door
  const placed = PA.annoGeometry({ kind: 'dim', storey: L1.id, axis: 'aligned', offset: 500, refs: [{ k: 'p', p: [0, 0] }, { k: 'p', p: [254, 0] }] }, PA.planContext(W(), L1.id), { ratio: 50, units: 'ftin' }).dims;
  assert.deepEqual(texts(placed), ['10" [25.4 cm]']);
  const sheet = said(RS.buildSet({ plans: [{ title: 'Level 1', scene: { ...sc, dims: [...sc.dims, ...placed], scale: 50 } }] }, { units: 'ftin' })[0].items);
  assert(sheet.includes('12\'-6" [381 cm]') && sheet.includes('20\'-0" [609.6 cm]'), 'a sheet writes both');
  assert(sheet.includes(first) && !sheet.includes(stub), 'and the first alone where both do not fit');
  assert(sheet.includes('10" [25.4 cm]'), 'a dimension someone placed keeps both on a sheet, as the Help says');
  const pdf = Buffer.from(planPdf({ ...sc, scale: 50 }, { paper: 'tabloid', units: 'ftin', scale: 50 }).bytes).toString('latin1');
  assert(pdf.includes('(12\'-6" [381 cm]) Tj') && !pdf.includes('(' + stub + ') Tj'), 'the PDF agrees');
  const dims = dimsOf(CAD.planCad(sc, { units: 'ftin', ratio: 50 }));
  assert.deepEqual(dims.map((e) => e.text).sort(), all.slice().sort(), 'DXF and DWG: the whole text');
  assert(dims.every((e) => e.style === 'Standard-alt-cm'));
});

// ---- the figures to click and type
const key = (k) => ({ key: k });
const typed = (d, s) => { field.openAt(d, { x: 0, y: 0 }); const i = body.kids.at(-1), was = i.value; if (s) i.value = s; i.fire('keydown', key('Enter')); return was; };
const mark = (id) => MG.toPlan(W(), L1.id, MG.readGrids(W())).flatMap((g) => g.axes).find((x) => x.tag === id).a[0];
await step('a picked wall\'s, door\'s and grid line\'s figures', () => {
  S.dims = false; picked = [west.id];
  let items = field.items();
  const len = items.find((d) => d.id === 'len'), side = items.find((d) => d.id.startsWith('side'));
  assert.deepEqual([len.text, side.text], ['12\'-6" [381 cm]', '19\'-8 1/4" [600 cm]']);
  const over = { dims: [] }; exts[0].overlay(over);
  assert.deepEqual(over.dims.map((d) => [d.text, d.alt]), [[len.text, 'cm'], [side.text, 'cm']], 'drawn with both, and marked for the short ones');
  const before = saves.length;
  assert.equal(typed(len), '12\'-6"', 'the field opens on the first unit alone');
  assert.equal(saves.length, before, 'and Enter on it as shown moves nothing');
  typed(len, '13\'');
  assert.equal(saves.length, before + 1);
  assert(Math.abs(S.data.walls.find((w) => w.guid === west.guid).len - 13 * 304.8) < 1, 'what is typed is feet and inches');
  ed.undo(); S.data = snap();

  picked = [S.data.openings[0].id];
  items = field.items();
  assert(items.length && items.every((d) => / \[[\d.]+ cm\]$/.test(d.text)), texts(items).join(' | '));

  grid.refresh?.();
  const ax = MG.readGrids(W()).flatMap((g) => g.axes).find((x) => x.tag === '2');
  picked = [ax.axisId];
  items = field.items();
  assert.deepEqual(texts(items), ['10\'-0" [304.8 cm]', '10\'-0" [304.8 cm]']);
  assert.equal(typed(items[0], '12\''), '10\'-0"');
  assert(Math.abs(Math.abs(mark('2') - 3048) - 2 * 304.8) < 0.5, 'the line stands 12 ft off, not 12 cm');
  ed.undo(); S.data = snap();

  // the length the plan already draws
  S.dims = true; picked = []; pv.scene = scene();
  const shown = field.items().find((d) => d.id === 'shown:' + west.guid);
  assert.equal(shown.text, '12\'-6" [381 cm]');
  assert.equal(typed(shown), '12\'-6"');
});

// ---- elevations and sections
const sec = ed.modelChange(RS.placeSectionLine({ level: L1.guid, a: [4000, -1000], b: [4000, 5000], look: 'right', depth: 3000 })).guid;
ed.modelChange(EE.addViewDim({ view: 'elevation:south', a: [0, 0], b: [1524, 0] }));
ed.modelChange(EE.addViewDim({ view: 'elevation:south', a: [0, 0], b: [0, 254] }));
await open(ed.save());   // the sheets draw the shapes of the file as it was opened
S.data = snap();
const R = { frames: [], terrain: null, get secs() { return RS.readSectionLines(W()); } };
const sheets = mountRsuSheets({ R, t, L: (mm) => fmtLen(mm, units), writer: W, bandOf: () => null, groundLevel: () => S.data.levels[0], creditsSchedule: () => null, A, PAPER_KEY: 'x', interiorCtx: new Map() });
const notesOf = () => { const i = sheets.setInput(), get = (l, r) => l.find((x) => x.ref === r).view; return { input: i, south: get(i.elevations, 'south'), sec: get(i.sections, sec) }; };
const dimsIn = (v) => v.notes.filter((x) => x.t === 'dim').map((x) => x.text), levelsIn = (v) => v.notes.filter((x) => x.t === 'level').map((x) => x.text);
await step('elevations and sections on sheets and in DXF', () => {
  assert.equal(S.data.dimAlt, 'cm', 'the second unit is saved with the file');
  const { input, south: E, sec: C } = notesOf();
  assert(dimsIn(E).includes('10\'-0" [304.8 cm]'), 'the height between levels: ' + dimsIn(E));
  assert(dimsIn(E).includes('5\'-0" [152.4 cm]') && dimsIn(E).includes('10" [25.4 cm]'), 'a dimension placed in the view');
  assert(dimsIn(E).length === 4 && dimsIn(E).every((s) => / \[[\d.]+ cm\]$/.test(s)), 'and the overall width');
  assert(dimsIn(C).includes('10\'-0" [304.8 cm]'), 'a section too');
  assert(levelsIn(E).includes('10\'-0" [304.8 cm]'), 'a level mark: ' + levelsIn(E));
  const k = 1 / 50, items = said(RS.viewItems(E, (p) => [p[0] * k, p[1] * k], k));
  assert(items.includes('5\'-0" [152.4 cm]') && items.includes('10"') && !items.includes('10" [25.4 cm]'), 'a short one writes the first alone');
  assert(items.includes('10\'-0"') && items.includes('[304.8 cm]'), 'a level mark has its second unit on a line of its own');
  const cad = CAD.setCad({ elevations: [input.elevations.find((x) => x.ref === 'south')], sections: [] }, { units: 'ftin' }), dims = dimsOf(cad);
  assert(cad.blocks[0].entities.some((e) => e.type === 'TEXT' && e.value === '[304.8 cm]'), 'a level mark\'s second line in DXF and DWG too');
  assert.deepEqual(dims.map((e) => e.text).sort(), dimsIn(E).slice().sort());
  assert(dims.every((e) => e.style === 'Standard-alt-cm'));
  second('');
  const bare = notesOf().south;
  assert(dimsIn(bare).length === 4 && ![...dimsIn(bare), ...levelsIn(bare)].some((s) => s.includes('[')) && !bare.notes.some((x) => 'alt' in x), 'no second unit: as before');
  second('cm');
});

await step('a room\'s and an unrolled elevation, and a level mark with a head of its own', () => {
  const U = { ok: true, levels: [{ y: 3048, name: 'Level 2' }], stations: [], openings: [], lines: [], length: 6000, stationY: -500, groundY: 0, bounds: { x0: 0, x1: 6000, y0: -1000, y1: 4000 } }, fmt = (mm) => fmtLen(mm, 'ftin');
  assert.deepEqual([UR.unrolledSheetView(U, { fmt }), UR.unrolledSheetView(U, { fmt, alt: 'cm' })].map((v) => [v.notes[0].text, v.notes[0].alt]), [['10\'-0"', undefined], ['10\'-0" [304.8 cm]', 'cm']]);
  const view = { bounds: { x0: 0, y0: 0, x1: 3810, y1: 2700 }, frame: { x0: 0, x1: 3810, y0: 0, y1: 2700 }, dir: [0, 1], d0: 0, d1: 1000 };
  const room = (o) => CV.viewNotes(view, { kind: 'interior', fmt: (mm) => fmtLen(mm, 'ftin'), unit: 'ftin', ...o }).map((x) => x.text);
  assert.deepEqual(room({}), ['12\'-6"', '8\'-10 5/16"']);
  assert.deepEqual(room({ alt: 'cm' }), ['12\'-6" [381 cm]', '8\'-10 5/16" [270 cm]']);
  assert.deepEqual(room({ alt: 'cm', roomUnits: 'cm' }), ['381 cm', '270 cm'], 'a room in centimeters: once');
  const level = { t: 'level', y: 0, x0: 0, x1: 1000, name: 'Level 2', text: '10\'-0" [304.8 cm]', alt: 'cm' };
  const drawn = (note) => said(CV.noteItems([note], (p) => p, 1));
  assert.deepEqual(drawn(level), ['Level 2', '10\'-0"', '[304.8 cm]']);
  const own = [{ kind: 'text', at: [0, 0], h: 2, text: '{Elevation}' }];
  assert.deepEqual(drawn({ ...level, head: { start: 'none', end: own } }), ['10\'-0"'], 'one figure in a head of the project\'s own');
});

await step('an elevation on screen, and its click-and-type figures', () => {
  mountElevEdit(modelUi);
  const EV = globalThis.window.bimcraftElevEdit, dlg = new Node_('section'), svg = new Node_('svg'), stage = new Node_('div');
  svg.parentElement = stage; svg.closest = () => null; stage.clientLeft = stage.clientTop = 0;
  dlg.querySelector = (q) => (q === '[data-ev-svg]' ? svg : q.startsWith('[data-ev-tool') ? new Node_('button') : null);
  Object.assign(EV.state, { dlg, key: 'elevation:south', tool: 'select', sel: { wall: south.guid } });
  EV.draw();
  const words = () => svg.all().filter((x) => x.tag === 'text').map((x) => x.textContent);
  assert(words().includes('5\'-0" [152.4 cm]') && words().includes('10"'), 'the dimensions placed there: ' + words().join(' | '));
  assert(words().some((s) => s.endsWith('10\'-0" [304.8 cm]')), 'the level lines');
  mountTempDimViews(modelUi, field);
  const T = globalThis.window.bimcraftTempDimViews;
  T.sync();
  const figs = Object.fromEntries(T.list('elev').map((d) => [d.id, d.text]));
  assert.equal(figs.height, '8\'-10 5/16" [270 cm]');
  assert.equal(figs.length, '19\'-8 1/4" [600 cm]');
  assert(!/\[/.test(figs.baselevel), 'a level\'s name is no figure');
  const g = stage.all().find((x) => x.attrs['data-tdim'] === 'height');
  g.fire('keydown', key('Enter'));
  const input = body.kids.at(-1);
  assert.equal(input.value, '8\'-10 5/16"', 'the field opens on the first unit alone');
  input.value = '9\''; input.fire('keydown', key('Enter'));
  assert(Math.abs(snap().walls.find((w) => w.guid === south.guid).height - 9 * 304.8) < 0.5);
});

console.log('Second unit on the views\' own figures: ' + passed + ' of ' + steps + ' steps passed.');
if (passed !== steps) process.exitCode = 1;

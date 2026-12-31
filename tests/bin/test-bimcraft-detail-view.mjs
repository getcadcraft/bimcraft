#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-detail-view.mjs — a detail file shown in a callout on a section or an elevation (FX.854, detail-view*.js), on a real
 * model of two levels: the callout saved as its own file, the file worked on, and its section back in the callout, on the sheets and
 * in the CAD file, with none of it in the model. The views are made by the module the sheets use (rsu-sheets.js), not by a copy of it.
 *
 *   node bin/test-bimcraft-detail-view.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-detail-view.mjs from the clone)
 */
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
// the sheets' module names the 3D library (for its pictures of 3D views, none here); a clone has no copy of it
register('data:text/javascript,' + encodeURIComponent("export const resolve = (spec, ctx, next) => (spec === 'three' ? { url: 'data:text/javascript,', shortCircuit: true } : next(spec, ctx));"), import.meta.url);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail !== '' ? ' (' + detail + ')' : '')); } };
const keyOf = (fn) => { try { fn(); return ''; } catch (e) { return e.key || String(e); } };

const { t } = await imp('i18n.js');
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { IfcFile } = await imp('ifc/model.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const RS = await imp('res-sheets.js');
const VM = await imp('views-model.js');
const VC = await imp('view-copies.js');
const PV = await imp('projected-views.js');
const CAD = await imp('plan-cad.js');
const SH = await imp('rsu-sheets.js');
const FILE = await imp('detail-file-ui.js');
const DV = await imp('detail-view.js');
const DRAW = await imp('detail-view-draw.js');
const UI = await imp('detail-view-ui.js');

const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const open = async (bytes) => {   // what the page holds: the engine, the viewer's model, the editor
  const eng = await quiet(IfcModel.create)(WebIFC, null), model = await quiet((b) => eng.load(b, () => {}, { worker: false }))(bytes);
  return { eng, model, ed: new IfcEditor(WebIFC, eng) };
};
const draw = (ed, op) => ed.modelChange(op, { label: 'x' });
const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const count = (ed) => IfcFile.open(ed.save()).ofType('IFCPRODUCT', true).length;

/* ---- the building: a room of two levels, floor, roof, a door in the south wall ---- */
const start = await open(new TextEncoder().encode(N.newBuilding({ name: 'P', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-26T12:00:00Z') })));
const [L1, L2] = OPS.snapshotModel(start.ed).levels.map((l) => l.guid);
const corners = [[0, 0], [6000, 0], [6000, 5000], [0, 5000]];
const walls = corners.map((a, i) => draw(start.ed, OPS.drawWalls({ storey: L1, segs: [{ a, b: corners[(i + 1) % 4] }], typeKey: 'ext-2x6', height: 3000 })).id);   // south, east, north, west
const guidOf = (ed, id) => String(ed.api.GetLine(ed.mid, id, false).GlobalId.value);
draw(start.ed, OPS.placeOpening({ wall: guidOf(start.ed, walls[0]), typeKey: 'door-single', offset: 1000 }));
const floor = draw(start.ed, OPS.placeFloor({ storey: L1, seed: [3000, 2500], typeKey: 'floor-concrete-screed' })).id;
const roof = draw(start.ed, OPS.placeRoof({ storey: L1, seed: [3000, 2500], pitch: 2, overhang: 0, typeKey: 'roof-concrete-flat' })).id;
const sec = draw(start.ed, RS.placeSectionLine({ level: L1, a: [4000, -1000], b: [4000, 6000], look: 'right', depth: 3000 })).guid;   // across the south and north walls
const SEC = 'section:' + sec;

/* ---- the page round the open project: what model-ui hands the sheets and the callout's dialog ---- */
async function page(bytes) {
  const { eng, model, ed } = await open(bytes);
  const snap = () => OPS.snapshotModel(ed);
  const A = {
    ed: () => ed, kb: () => 0, units: () => 'mm', S: { get data() { return snap(); } }, ask: () => null, sceneFor: () => ({}), schedules: () => [], loopsOf: () => [], root: document.body,
    host: { model: () => model, ifc: () => eng, fileName: () => 'House.ifc', status: () => {}, viewer: () => null },
  };
  const R = { frames: [], terrain: null, get secs() { return RS.readSectionLines(writer(ed)); } };
  const sheets = SH.mountRsuSheets({ R, t, L: (mm) => String(Math.round(mm)), writer: () => writer(ed), bandOf: () => null, groundLevel: () => snap().levels[0], creditsSchedule: () => null, A, PAPER_KEY: 'x', interiorCtx: new Map() });
  let made = null, at = '';   // the drawings, made again after each step, undo and redo
  const views = () => { const now = [ed.changes.length, ed.undone.length, ed.serial].join(); if (now !== at) { made = sheets.setInput(); at = now; } return made; };
  return { ed, A, views, view: (id) => { const i = views(); return [...i.projCallouts, ...i.sections, ...i.elevations].find((v) => v.ref === id)?.view || null; } };
}
// the sheets' module makes its toolbar buttons when it is mounted: a page that only holds them
const none = () => {}, node = () => ({ style: {}, dataset: {}, classList: { add: none, remove: none, toggle: none }, append: none, setAttribute: none, addEventListener: none, replaceChildren: none, remove: none, querySelector: () => null, querySelectorAll: () => [] });
globalThis.window = { addEventListener: none };
globalThis.document = { ...node(), head: node(), body: node(), createElement: node, createElementNS: node, createTextNode: node, getElementById: () => null };

/* view mm of the section: x along the view's right, y the height above Level 1. Looking along [1, 0] its right is [0, -1]. */
const eaves = [-600, 2200, 600, 3900];   // round the head of the south wall, where the roof sits
const P = await page(start.ed.save());
const W = () => writer(P.ed);
const co = draw(P.ed, VM.saveCallout({ name: 'Eaves', parent: SEC, crop: eaves, scale: 10 })).callout;
const callout = () => VM.readCallouts(W()).find((c) => c.id === co);
const sum = (v) => v.lines.reduce((n, l) => n + Math.hypot(l[2] - l[0], l[3] - l[1]), 0);
const cutArea = (v) => v.cuts.flatMap((c) => c.loops).reduce((n, lp) => { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length / 2 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); return n + Math.abs(q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]; return s + (p[0] * r[1] - r[0] * p[1]) / 2; }, 0)); }, 0);
const near = (a, b, tol = 0.002) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

console.log('== a callout on a section or an elevation, saved as its own file');
const saved = FILE.projectedDetail(P.A, callout(), SEC);
{
  const f = IfcFile.open(saved.bytes);
  ok(f.has(walls[0]) && f.has(roof), 'the south wall and the roof over it are in it');
  ok(!f.has(walls[2]) && !f.has(floor) && !f.has(walls[3]), 'the north wall, the floor below the frame and the west wall far behind the cut are not', saved.count);
  ok(saved.name === 'House - Eaves detail.ifc', 'it is named after the model and the callout', saved.name);
  const north = { name: 'North', crop: [-4000, 500, -3000, 1500], scale: 10 };   // the north elevation looks south: its right is [-1, 0]
  const g = IfcFile.open(FILE.projectedDetail(P.A, north, 'elevation:north').bytes);
  ok(g.has(walls[2]) && !g.has(walls[0]), 'an elevation takes the face seen, not the wall at the far side of the building');
  ok(keyOf(() => FILE.projectedDetail(P.A, { ...callout(), crop: [50000, 0, 51000, 1000] }, SEC)) === 'detailfile.err.none', 'an empty frame says so');
  ok(keyOf(() => FILE.projectedDetail(P.A, callout(), 'section:gone')) === 'model.co.missing', 'and so does a view that is gone');
  // a wall that slants away from an elevation: its near end, outside the frame, does not say how deep the frame looks
  const slant = await open(new TextEncoder().encode(N.newBuilding({ name: 'S', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 's.ifc', now: new Date('2026-12-26T12:00:00Z') })));
  const ground = OPS.snapshotModel(slant.ed).levels[0].guid, turned = (x, y) => [x * Math.cos(Math.PI / 6) - y * Math.sin(Math.PI / 6), x * Math.sin(Math.PI / 6) + y * Math.cos(Math.PI / 6)];
  const [long, short] = [[turned(0, 0), turned(20000, 0)], [turned(12000, -500), turned(12400, -500)]].map(([a, b]) => draw(slant.ed, OPS.drawWalls({ storey: ground, segs: [{ a, b }], typeKey: 'ext-2x6', height: 3000 })).id);
  const mid = turned(12200, -500)[0], h = IfcFile.open(FILE.projectedDetail((await page(slant.ed.save())).A, { name: 'Slant', crop: [mid - 700, 1000, mid + 700, 1600], scale: 10 }, 'elevation:south').bytes);
  ok(h.has(long) && h.has(short), 'a wall that slants away is taken with what stands before it in the frame', h.has(long) + ' ' + h.has(short));
}

console.log('== the file as it was saved: the same drawing');
const now = new Date(2026, 11, 31, 9);
const same = await quiet(UI.openDetail)({ name: 'eaves.ifc', bytes: saved.bytes }, now);
{
  const before = P.view(co), rec = UI.detailRecord(P.A, same, callout(), SEC);
  ok(before && !before.fromDetail && before.lines.length > 4, 'the callout draws the model before', before?.lines.length);
  ok(rec.file === 'eaves.ifc' && rec.on === '2026-12-31' && rec.view === SEC, 'the record says which file, when and for which view');
  const n0 = count(P.ed);
  draw(P.ed, DV.setDetailView(co, rec));
  const after = P.view(co);
  ok(after.fromDetail?.file === 'eaves.ifc' && after.fromDetail.stale === '', 'the callout shows the file', JSON.stringify(after.fromDetail));
  ok(near(cutArea(before), cutArea(after), 0.01), 'an unchanged file cuts the same shapes at the same place', cutArea(before) + ' / ' + cutArea(after));
  ok(['x0', 'y0', 'x1', 'y1'].every((k) => near(before.bounds[k], after.bounds[k])), 'in the same frame');
  const box = (v) => { const q = v.cuts.flatMap((c) => c.loops).flatMap((lp) => (Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length / 2 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]))); return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))]; };
  ok(box(before).every((v, i) => Math.abs(v - box(after)[i]) < 0.2), 'to a fifth of a millimetre', box(before) + ' / ' + box(after));
  ok(count(P.ed) === n0, 'nothing was added to the model');
  P.ed.undo();
  ok(!P.view(co).fromDetail, 'one undo shows the model again');
  P.ed.redo();
  ok(P.view(co).fromDetail?.file === 'eaves.ifc', 'and redo the file');
}

console.log('== the detail worked on: what was added is in the callout, not in the model');
const detail = await open(saved.bytes);
draw(detail.ed, OPS.drawWalls({ storey: L1, segs: [{ a: [2500, 250], b: [5500, 250] }], typeKey: 'ext-2x6', height: 2700 }));   // a second leaf beside the south wall
const worked = await quiet(UI.openDetail)({ name: 'eaves worked.ifc', bytes: detail.ed.save() }, now);
{
  const n0 = count(P.ed), sec0 = P.view(sec), was = P.view(co);
  let said = [];
  const why = await UI.showDetailFile(P.A, { name: 'eaves worked.ifc', size: 1, arrayBuffer: async () => detail.ed.save() }, {
    find: () => ({ callout: callout(), key: SEC }), commit: (op, c) => { said = [c.name]; draw(P.ed, op); return null; },
  });
  const v = P.view(co);
  ok(why === null && said[0] === 'Eaves' && v.fromDetail.file === 'eaves worked.ifc', 'the file chosen in the dialog is shown, in place of the one before', why);
  ok(cutArea(v) > cutArea(was) * 1.2, 'the second leaf is cut in the callout', cutArea(was) + ' / ' + cutArea(v));
  ok(count(P.ed) === n0 && P.A.S.data.walls.length === 4, 'the model still has its four walls');
  ok(near(sum(P.view(sec)), sum(sec0), 1e-9) && !P.view(sec).fromDetail, 'the section itself is as it was');
  ok(v.lines.every((l) => l[4] === null) && v.cuts.every((c) => c.key === null), 'no line of it can be taken for an element of the model');
  ok(v.lines.every((l) => l[0] >= -600.01 && l[0] <= 600.01 && l[2] >= -600.01 && l[2] <= 600.01 && l[1] >= 2199.9 && l[3] <= 3900.1), 'it stays in the frame');
  const text = new TextDecoder().decode(P.ed.save()), again = await page(P.ed.save());
  ok(text.includes('CadCraft_DetailViews') && again.view(co)?.fromDetail?.file === 'eaves worked.ifc' && near(cutArea(again.view(co)), cutArea(v)), 'it is still shown when the project is saved and opened again');
}

console.log('== layers, sheets and the CAD file');
{
  ok(!P.view(co).cuts.some((c) => c.layers), 'a coarse view draws no layers');
  draw(P.ed, PV.setProjectedView(SEC, { detail: 'fine' }));
  const v = P.view(co), layered = v.cuts.filter((c) => c.layers?.length > 1);
  ok(layered.length === 2, 'a fine view draws the layers of both leaves', layered.length);
  const at = (scale) => RS.viewItems({ ...v, scale }, (p) => p.map((x) => x / scale), 1 / scale).filter((i) => i.t === 'line').length;
  ok(at(10) > at(50), 'hatched for the scale it is placed at', at(10) + ' / ' + at(50));
  const input = P.views();
  const sheet = RS.composeSheet({ number: 'A-501', title: 'Details', views: [{ kind: 'callout', ref: co, scale: 10, x: 300, y: 300 }] }, { ...input, callouts: input.projCallouts }, { paper: 'tabloid', units: 'mm' });
  ok(!sheet.missing.length && sheet.items.length > 20, 'the sheet draws it', sheet.items.length);
  ok(input.projCallouts.find((c) => c.ref === co).viewFor('', false).fromDetail?.file === 'eaves worked.ifc', 'in a phase view too');
  const cad = CAD.sheetAsCad(sheet, { units: 'mm' });
  const bytes = CAD.cadFile(cad, 'dxf');
  ok((bytes.bytes || bytes).length > 1000, 'and so does the DXF of the sheet');
  draw(P.ed, PV.setProjectedView(SEC, { detail: 'coarse' }));
}

console.log('== a view that moved, a frame that grew');
{
  const planeNow = () => DRAW.viewPlane(W(), SEC), rec = DV.readDetailViews(W()).get(co);
  ok(DRAW.staleOf(rec, planeNow(), eaves) === '', 'up to date');
  draw(P.ed, VM.saveCallout({ id: co, crop: [-600, 2200, 900, 3900] }));
  const grown = P.view(co);
  ok(grown.fromDetail.stale === 'frame' && grown.notes.some((n) => n.s === t('detailview.stale.frame', { file: 'eaves worked.ifc' })), 'a larger frame is said to be out of date, on the drawing too');
  P.ed.undo();
  draw(P.ed, VM.saveCallout({ id: co, crop: [-500, 2300, 500, 3800] }));
  const small = P.view(co);
  ok(small.fromDetail.stale === '' && small.lines.every((l) => Math.abs(l[0]) <= 500.01) && small.cuts.every((c) => c.loops.flat().every((p) => Math.abs(p[0]) <= 500.01)), 'a smaller one cuts the drawing');
  P.ed.undo();
  const moved = { ...planeNow(), o: [4500, -1000] };
  ok(DRAW.staleOf(rec, moved, eaves) === 'moved' && DRAW.staleOf(rec, { ...planeNow(), world: planeNow().world.map((x, i) => (i === 14 ? x + 200 : x)) }, eaves) === 'moved', 'a section line or a level that moved is noticed');
  ok(!DRAW.shows(rec, { ...planeNow(), key: 'elevation:north' }, eaves) && !DRAW.shows(rec, planeNow(), [50000, 0, 51000, 900]), 'a record for another view, or for another place, is not shown');
}

console.log('== callouts inside it, duplicates, deleting');
{
  const inner = draw(P.ed, VM.saveCallout({ name: 'Inner', parent: 'callout:' + co, crop: [-200, 2400, 300, 3000], scale: 5 })).callout;
  ok(P.view(inner)?.fromDetail?.file === 'eaves worked.ifc', 'a callout drawn in it shows its part of the file');
  const link = draw(P.ed, VC.duplicateView({ of: 'callout:' + co, mode: 'linked', name: 'Linked' })).copy, own = draw(P.ed, VC.duplicateView({ of: 'callout:' + inner, mode: 'own', name: 'Own' })).copy;
  ok(P.view(link)?.fromDetail && P.view(own)?.fromDetail, 'a linked and an own duplicate show it');
  draw(P.ed, DV.setDetailView(co, null));
  ok(!P.view(co).fromDetail && !P.view(link).fromDetail && !P.view(inner).fromDetail && P.view(own).fromDetail, 'Show the model again: the views that follow it change with it, an own copy keeps what it shows');
  P.ed.undo();
  draw(P.ed, VC.deleteCopy(own));
  ok(!DV.readDetailViews(W()).has(own), 'a deleted duplicate leaves nothing');
  draw(P.ed, VC.deleteCopy(link));
  draw(P.ed, VM.deleteCallout(co));
  ok(DV.readDetailViews(W()).size === 0, 'nor does a deleted callout');
  const next = draw(P.ed, VM.saveCallout({ name: 'New', parent: SEC, crop: eaves, scale: 10 })).callout;
  ok(next === co && !P.view(next).fromDetail, 'so a new callout that gets its number shows the model');
  for (let i = 0; i < 2; i++) P.ed.undo();
  ok(P.view(co)?.fromDetail?.file === 'eaves worked.ifc', 'and undo of the deletion brings the drawing back');
  // an older BimCraft deletes the callout and leaves the drawing: the next callout or duplicate that gets the number is made here
  const pj = W().api.GetLineIDsWithType(P.ed.mid, WebIFC.IFCPROJECT).get(0), before = P.ed.changes.length;
  draw(P.ed, VC.duplicateView({ of: 'callout:' + co, mode: 'own', name: 'Kept' }));
  draw(P.ed, OPS.op((w) => { w.upsertPset(pj, 'CadCraft_CalloutViews', [[co, 'IFCTEXT', '']]); return { id: pj, ids: [] }; }));
  const mine = draw(P.ed, VM.saveCallout({ name: 'Mine', parent: SEC, crop: eaves, scale: 10 })).callout;
  ok(mine === co && !P.view(mine).fromDetail && DV.readDetailViews(W()).size === 1, 'a new callout does not show what an older version left under its number');
  P.ed.undo();
  const again = draw(P.ed, VC.duplicateView({ of: SEC, mode: 'own', name: 'Section again' })).copy;
  ok(again === co && !P.view(again).fromDetail && DV.readDetailViews(W()).size === 1, 'nor does a duplicate');
  while (P.ed.changes.length > before) P.ed.undo();
  ok(P.view(co)?.fromDetail?.file === 'eaves worked.ifc', 'and undo gives it back');
  draw(P.ed, RS.removeSectionLines([sec]));
  ok(DV.readDetailViews(W()).size === 0, 'a deleted section takes the drawings of its callouts with it');
  P.ed.undo();
  ok(P.view(co)?.fromDetail?.file === 'eaves worked.ifc', 'and brings them back with undo');
}

console.log('== a jogged section, an elevation, a view on the upper level');
{
  const jog = draw(P.ed, RS.placeSectionLine({ level: L1, a: [2000, -1000], b: [4500, 6000], points: [[2000, -1000], [2000, 2500], [4500, 2500], [4500, 6000]], look: 'right', depth: 3000 })).guid;
  const crop = [-5600, 1000, -4400, 2000], c = draw(P.ed, VM.saveCallout({ name: 'Jog', parent: 'section:' + jog, crop, scale: 10 })).callout;   // the north wall, cut by the second piece
  const cal = VM.readCallouts(W()).find((x) => x.id === c), d = FILE.projectedDetail(P.A, cal, 'section:' + jog), f = IfcFile.open(d.bytes);
  ok(f.has(walls[2]) && !f.has(walls[0]), 'the piece of the line that is in the frame says what goes into the file', d.count);
  const r = await quiet(UI.openDetail)({ name: 'j.ifc', bytes: d.bytes }, now), before = P.view(c);
  draw(P.ed, DV.setDetailView(c, UI.detailRecord(P.A, r, cal, 'section:' + jog)));
  const after = P.view(c);
  ok(after.fromDetail?.stale === '' && cutArea(before) > 1000 && near(cutArea(after), cutArea(before), 0.01), 'and the file is cut by the same pieces', cutArea(before) + ' / ' + cutArea(after));
  r.close();

  const e = draw(P.ed, VM.saveCallout({ name: 'Door', parent: 'elevation:south', crop: [500, -100, 2500, 2400], scale: 20 })).callout, ec = VM.readCallouts(W()).find((x) => x.id === e);
  const ed = await quiet(UI.openDetail)({ name: 'd.ifc', bytes: FILE.projectedDetail(P.A, ec, 'elevation:south').bytes }, now), was = P.view(e);
  draw(P.ed, DV.setDetailView(e, UI.detailRecord(P.A, ed, ec, 'elevation:south')));
  // the wall stands alone in the file, so its outline comes without the seams of its mesh: every line drawn is one of the model's
  const on = (l, m) => { const L = Math.hypot(m[2] - m[0], m[3] - m[1]), d = (x, y) => Math.abs((x - m[0]) * (m[3] - m[1]) - (y - m[1]) * (m[2] - m[0])) / L, s = (x, y) => ((x - m[0]) * (m[2] - m[0]) + (y - m[1]) * (m[3] - m[1])) / L; return [[l[0], l[1]], [l[2], l[3]]].every(([x, y]) => d(x, y) < 1 && s(x, y) > -5 && s(x, y) < L + 5); };
  const v = P.view(e), odd = v.lines.filter((l) => !was.lines.some((m) => on(l, m)));
  ok(v.fromDetail?.stale === '' && v.lines.length >= 12 && !odd.length, 'an elevation shows the face seen, with the door in it', v.lines.length + ' lines, not in the model: ' + JSON.stringify(odd));
  ed.close();

  const up = draw(P.ed, RS.placeSectionLine({ level: L2, a: [4000, -1000], b: [4000, 6000], look: 'right', depth: 3000 })).guid;
  const uc = draw(P.ed, VM.saveCallout({ name: 'Up', parent: 'section:' + up, crop: [-600, -800, 600, 900], scale: 10 })).callout, u = VM.readCallouts(W()).find((x) => x.id === uc), w0 = P.view(uc);
  draw(P.ed, DV.setDetailView(uc, UI.detailRecord(P.A, same, u, 'section:' + up)));
  ok(near(cutArea(P.view(uc)), cutArea(w0), 0.01) && P.view(uc).fromDetail?.stale === '', 'heights are measured from the section’s own level', cutArea(w0) + ' / ' + cutArea(P.view(uc)));
}

console.log('== what is refused');
{
  const rows0 = JSON.stringify(W().readPset(W().api.GetLineIDsWithType(P.ed.mid, WebIFC.IFCPROJECT).get(0), 'CadCraft_DetailViews'));
  const show = (over = {}, file = {}) => UI.showDetailFile(over.A || P.A, { name: 'x.ifc', size: 1, arrayBuffer: async () => saved.bytes, ...file }, { find: () => ({ callout: callout(), key: SEC }), commit: (op) => { draw(P.ed, op); return null; }, ...over });
  ok(await quiet(show)({}, { arrayBuffer: async () => new TextEncoder().encode('not a model') }) === t('insert.err.format'), 'a file that is not a model');
  ok(await show({}, { size: 60 * 1024 * 1024 }) === t('insert.err.big', { mb: 50 }), 'a file that is too large, before it is read');
  ok(await show({ find: () => ({ callout: { ...callout(), crop: [50000, 0, 51000, 900] }, key: SEC }) }) === t('detailview.err.none'), 'a file with nothing in the frame');
  ok(await show({ find: () => null }) === t('model.err.co.gone'), 'a callout deleted while the file was read');
  let n = 0;
  ok(await show({ A: { ...P.A, ed: () => (n++ ? start.ed : P.ed) } }) === t('model.err.co.gone'), 'another project opened while the file was read');
  const rec = DV.readDetailViews(W()).get(co), big = { ...UI.detailRecord(P.A, same, callout(), SEC), lines: Array.from({ length: 80000 }, (_, i) => i) };
  ok(keyOf(() => draw(P.ed, DV.setDetailView(co, big))) === 'detailview.err.big', 'a drawing too large for the project');
  ok(keyOf(() => draw(P.ed, DV.setDetailView('callout-999', big))) === 'model.err.co.gone', 'a callout that is not there');
  ok(JSON.stringify(W().readPset(W().api.GetLineIDsWithType(P.ed.mid, WebIFC.IFCPROJECT).get(0), 'CadCraft_DetailViews')) === rows0 && !!rec, 'each leaves the project as it was');
}

console.log('== a record written by hand or by another program');
{
  const pj = W().api.GetLineIDsWithType(P.ed.mid, WebIFC.IFCPROJECT).get(0), good = UI.detailRecord(P.A, same, callout(), SEC);
  const put = (o) => { draw(P.ed, OPS.op((w) => { w.upsertPset(pj, 'CadCraft_DetailViews', [[co, 'IFCTEXT', typeof o === 'string' ? o : JSON.stringify({ v: 1, ...o })]]); return { id: pj, ids: [] }; })); const r = DV.readDetailViews(W()).get(co) || null, v = P.view(co); P.ed.undo(); return { r, v }; };
  ok(['{', '[]', 'null', '{"v":2}'].every((s) => { const x = put(s); return x.r === null && !x.v.fromDetail; }), 'one that is not a drawing is left out: the callout shows the model');
  ok(put({ ...good, lines: [1, 2, 3] }).r === null && put({ ...good, lines: [1, 2, 'a', 4] }).r === null && put({ ...good, plane: { ...good.plane, dir: null } }).r === null, 'so is one with numbers missing or wrong');
  const bad = put({ ...good, file: 'a\u0007b' + 'c'.repeat(500), cuts: [{ cls: 'IfcWall', loops: [[0, 25000, 1000, 25000, 1000, 30000], [1, 2]], layers: [{ polys: [[0, 25000, 1000, 25000, 1000, 30000]], fill: 'url(x)', color: 'red" onload="x', ink: 5, pattern: [{ angle: 'x' }] }], edges: [{ paths: [[0, 0, 1, 1]], color: '"' }] }] });
  const ly = bad.r?.cuts[0];
  ok(ly && ly.loops.length === 1 && ly.layers[0].fill === 'solid' && ly.layers[0].color === '#ffffff' && ly.layers[0].fillColor === '#333333' && !ly.layers[0].patternLines && !ly.boundaries[0].color && bad.r.file.length === 120 && !/\u0007/.test(bad.r.file), 'colours, hatches and names are cleaned', JSON.stringify(ly?.layers));
  const wall = (layer) => ({ ...good, cuts: [{ cls: 'IfcWall', loops: [[-3000, 25000, 1000, 25000, 1000, 30000]], layers: [{ polys: [[-3000, 25000, 1000, 25000, 1000, 30000]], fill: 'pat:OWN', color: '#ffffff', ink: '#333333', ...layer }] }] }), family = { angle: 45, x: 0, y: 0, dx: 0, dy: 3, dashes: [] };
  const hatch = (layer) => put(wall(layer)).r.cuts[0].layers[0];
  ok(hatch({ pattern: [family] }).patternLines?.length === 1 && hatch({ pattern: [family] }).fill === 'pat:OWN', 'a hatch pattern of the project is kept');
  ok(!hatch({ pattern: [{ ...family, x: 1e300 }] }).patternLines && !hatch({ pattern: [family, { ...family, dashes: [1e300] }] }).patternLines, 'one with sizes out of all measure is not: the hatching would never end');
  ok(hatch({ pattern: [family], fill: '"><b' }).fill === 'solid' && hatch({ color: ['#aabbcc'] }).color === '#ffffff', 'nor a fill or a colour that is not one');
  ok(put({ ...good, lines: Array.from({ length: 80000 }, (_, i) => i) }).r === null && put(JSON.stringify({ v: 1, ...good, note: 'x'.repeat(DV.MAX_TEXT) })).r === null, 'a record larger than BimCraft writes is left out, so the project still opens');
}
same.close(); worked.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

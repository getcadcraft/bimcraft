#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-unit-words.mjs — three messages that spoke of the wrong unit or the wrong thing:
 *   - Change to window / door and Replace name the size they make in the units the person works in, as the Door and Window tools do;
 *     a size the file has already keeps its name;
 *   - "Place here" with nothing (or no point) in X, Y gives an example in the box's own unit;
 *   - an Array whose spacing is far too large says so, and adds nothing.
 * The real tools on a real model, with the page around them stood in for.
 *   node bin/test-bimcraft-unit-words.mjs [--verbose]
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

// the page: only what mounting the tools asks of it
class Node {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.attributes = {}; this.children = []; this.listeners = {}; this.dataset = {}; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  append(...kids) { this.children.push(...kids); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  click() { for (const fn of this.listeners.click || []) fn({}); }
}
globalThis.window = { addEventListener() {} };
globalThis.document = { documentElement: { lang: 'en' }, createElement: (tag) => new Node(tag), addEventListener() {}, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
const I18N = await app('i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const t = I18N.t;
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js'), SH = await app('wall-shape.js'), COL = await app('model-columns.js');
const U = await app('model-units.js'), { readFamilies } = await app('family-ops.js');
const { mountReplace } = await app('replace-ui.js'), { mountOpeningChange } = await app('wall-opening-ui.js');
const { mountLibraryPlace } = await app('library-place-ui.js'), { mountModify } = await app('modify-ui.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const later = () => new Promise((r) => setTimeout(r, 0));   // Replace says its line a task later

let ed, status = { text: '', bad: false };
async function fresh() {
  const text = N.newBuilding({ name: 'Words', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'w.ifc', now: new Date('2026-12-30T12:00:00Z') });
  const eng = await IfcModel.create(WebIFC, null);
  await eng.load(new TextEncoder().encode(text));
  ed = new IfcEditor(WebIFC, eng);
}
const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const snap = () => OPS.snapshotModel(ed);
const wall = (y = 0) => ed.modelChange(OPS.drawWalls({ storey: snap().levels[0].guid, segs: [{ a: [0, y], b: [9000, y] }], typeKey: 'ext-2x6', height: 3000 })).id;

// the tools' side of the page (model-ui.js extend()): sizeName is the Door and Window tools' own (mui-tools.js)
const picked = new Set(), applyArray = new Node('button');
const A = {
  S: { on: true, tool: 'select', units: 'ftin', data: null }, t, units: () => A.S.units,
  root: { querySelector: (s) => (s === '[data-arr-apply]' ? applyArray : null), querySelectorAll: () => [], append() {} },
  host: { status(text, bad = false) { status = { text, bad }; }, viewer: () => ({ selection: picked }), select: (keys) => { picked.clear(); for (const k of keys) picked.add(k); } },
  ed: () => ed, kb: () => 0, selectedKeys: () => [...picked],
  commit(op, meta) { try { ed.modelChange(op, meta); A.S.data = snap(); } catch (e) { A.host.status(e.key ? t(e.key, e.fill || {}) : e.message, true); } },
  sizeName: (v) => U.fmtLen(v.Width, A.S.units) + ' × ' + U.fmtLen(v.Height, A.S.units),
  setTool: (name) => { A.S.tool = name; for (const x of exts) x.toolChanged?.(name); },
  drawOverlay() {}, level: () => snap().levels[0], snapAt: (p) => ({ p, kind: 'free' }), pv: () => null, wallsHere: () => snap().walls,
};
const exts = [];
const modelUi = { extend: (x) => { exts.push(x); return A; } };
mountReplace(modelUi); mountOpeningChange(modelUi); mountModify(modelUi);

// ---------------------------------------------------------------------------------------------- the size a changed door or window gets
/** What Properties lists under Size for the one door or window there is: "name (how many)" (mui-props.js). */
const sizes = (o) => readFamilies(W()).find((f) => f.key === o.family && f.source !== 'guess').sizes.filter((z) => z.guid).map((z) => z.name + ' (' + z.count + ')');
const only = (kind) => snap().openings.filter((o) => o.kind === kind);
const see = () => { A.S.data = snap(); };
const door = (host, more = {}) => { const v = { Width: 762, Height: 2032 }; ed.modelChange(OPS.placeOpening({ wall: snap().walls.find((x) => x.id === host).guid, typeKey: 'door-single', offset: 1000, width: v.Width, height: v.Height, sizeName: A.sizeName(v), ...more })); see(); };
const pick = (o) => A.host.select([o.id]);

for (const [units, doorSize, windowSize] of [['ftin', '2\'-6" × 6\'-8" (1)', '2\'-6" × 4\'-0" (1)'], ['mm', '762 × 2032 (1)', '762 × 1219 (1)'], ['cm', '76.2 × 203.2 (1)', '76.2 × 121.92 (1)']]) {
  A.S.units = units;
  await fresh();
  door(wall());
  ok(sizes(only('door')[0]).join() === doorSize, units + ': the placed door\'s size', sizes(only('door')[0]));
  pick(only('door')[0]);
  window.bimcraftOpeningChange.run('window');   // right-click > Change to window
  await later();
  ok(only('window').length === 1 && !only('door').length, units + ': the door is a window', status);
  ok(sizes(only('window')[0]).join() === windowSize, units + ': the window\'s size is written like the door\'s', sizes(only('window')[0]));
  ed.undo(); see();
  ok(only('door').length === 1 && sizes(only('door')[0]).join() === doorSize, units + ': Undo brings the door and its size back', only('door').map(sizes));
  ed.redo(); see();
  ok(only('window').length === 1 && sizes(only('window')[0]).join() === windowSize, units + ': Redo writes the same size', only('window').map(sizes));
  pick(only('window')[0]);
  window.bimcraftReplace.apply([only('window')[0].guid], { kind: 'door', typeKey: 'door-single' });   // Replace…, one of its list
  await later();
  ok(only('door').length === 1 && sizes(only('door')[0]).join() === doorSize, units + ': and Replace… names a door\'s size the same way', only('door').map(sizes));
}

// a wall opening's Change to window
A.S.units = 'ftin';
await fresh();
wall();
ed.modelChange(SH.addWallOpening({ wall: snap().walls[0].guid, offset: 1000, width: 914.4, height: 1219.2, sill: 900 }));
see();
window.bimcraftOpeningChange.run('window', snap().walls[0].holes[0].guid);
ok(only('window').length === 1 && sizes(only('window')[0]).join() === '3\'-0" × 4\'-0" (1)', 'a wall opening changed to a window: its size in feet and inches', only('window').map(sizes));
ed.undo(); A.S.units = 'mm'; ed.redo(); see();
ok(only('window').length === 1 && sizes(only('window')[0]).join() === '3\'-0" × 4\'-0" (1)', 'Undo, another display unit, Redo: the size that comes back is the one that was made', only('window').map(sizes));
ed.undo(); A.S.units = 'ftin'; see();
door(snap().walls[0].id, { offset: 5000 });
window.bimcraftReplace.apply([only('door')[0].guid], { kind: 'window', typeKey: 'win-fixed' });
await later();
ed.undo(); A.S.units = 'mm'; ed.redo(); see();
ok(only('window').length === 1 && sizes(only('window')[0]).join() === '2\'-6" × 4\'-0" (1)', 'the same after Replace', only('window').map(sizes));
A.S.units = 'ftin';

// a size the file already has is stored data: it is used as it is, never renamed
await fresh();
const host = wall();
ed.modelChange(OPS.placeOpening({ wall: snap().walls[0].guid, typeKey: 'win-fixed', offset: 5000, width: 762, height: 1219.2, sill: 900 }));   // no name given: 0.17 wrote "762 × 1219"
ok(sizes(only('window')[0]).join() === '762 × 1219 (1)', 'a file made before: its window\'s stored size name', sizes(only('window')[0]));
door(host);
pick(only('door')[0]);
window.bimcraftOpeningChange.run('window');
await later();
ok(only('window').length === 2 && sizes(only('window')[0]).join() === '762 × 1219 (2)', 'a door changed to that size joins it, and its name stays', sizes(only('window')[0]));

// ---------------------------------------------------------------------------------------------- X, Y and "Place here"
const nothing = () => {};
const box = { value: '', placeholder: '', closest: () => null, focus: nothing }, plain = { value: '', setAttribute: nothing };
let pasted = null;
const ctx = {
  ST: { placing: null, ifc: { modelID: 0, api: { GetCoordinationMatrix: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } }, storeyElevs: new Map(), viewer: { setGhost: nothing } },
  ui: { placebar: { querySelector: () => null } }, status: (text, bad = false) => { status = { text, bad }; },
  guard: (fn) => fn(), commitPaste: (clip, at) => { pasted = at; }, toWorld: (p) => p, toLocal: (p) => p, settings: {},
  pb: { xy: box, storey: plain, mount: null, snap: plain, at: plain, name: plain },
};
const place = mountLibraryPlace(ctx);
const placeAt = (text) => { box.value = text; status = { text: '', bad: false }; pasted = null; place.typedPlace(); return pasted; };
for (const units of U.UNITS) {
  U.setDisplayUnits(units);
  ctx.ST.placing = { rot: 0, paste: {}, entry: { item: { name: 'Wall', plan: null, body: null } } };
  place.syncPlacebar();
  const hint = box.placeholder;
  ok(!placeAt('') && status.bad && status.text.includes(hint), units + ': "Place here" with an empty box gives the box\'s own example', { hint, said: status.text });
  ok(units === 'mm' || !/millimet/i.test(status.text), units + ': and does not ask for millimeters', status.text);
  ok(!placeAt('5') && status.bad && status.text.includes(hint), units + ': the same for one number alone', status.text);
  const at = placeAt(hint);
  ok(at && Math.abs(at.x - 1200) < 2 && Math.abs(at.y - 3400) < 2, units + ': the example, typed as it stands, places it', { hint, at, said: status.text });
}
U.setDisplayUnits('ftin');
ok(Math.abs((placeAt("5', 4'") || {}).x - 1524) < 0.01, 'feet typed in the box are read as before', pasted);

// ---------------------------------------------------------------------------------------------- Array
const M = window.bimcraftModify;
/** Count and Spacing typed in Tool options, then Apply. */
const array = (what, count, spacing, fit = false) => { A.setTool('array'); pick(what); Object.assign(M.state, { acount: String(count), aspac: spacing, afit: fit }); status = { text: '', bad: false }; applyArray.click(); };
const LARGE = /spacing is too large/i;
for (const units of ['ftin', 'mm']) {
  A.S.units = units;
  await fresh();
  const w0 = wall();
  see();
  const n = () => snap().walls.length, lengths = () => snap().walls.map((x) => Math.round(x.len));
  for (const spacing of ['1e30 mm', '1e17 mm', '0,1e30 mm', '1e30 mm<45']) {
    array({ id: w0 }, 3, spacing);
    ok(n() === 1 && status.bad && LARGE.test(status.text), units + ': a row of walls ' + spacing + ' apart: the spacing is named, nothing is added', { walls: n(), lengths: lengths(), said: status.text });
    while (n() > 1) ed.undo();
  }
  array({ id: w0 }, 3, '1e30 mm', true);
  ok(n() === 1 && LARGE.test(status.text), units + ': the same with Fit', { walls: n(), said: status.text });
  while (n() > 1) ed.undo();
  // other elements have no length to be too short: they were sent off without a word
  const col = ed.modelChange(COL.placeColumns({ storey: snap().levels[0].guid, points: [[500, 3000]], shape: 'rect', width: 300, depth: 300 })).id;
  see();
  array({ id: col }, 3, '1e30 mm');
  ok(COL.readColumns(W()).length === 1 && LARGE.test(status.text), units + ': a row of columns: the same', { columns: COL.readColumns(W()).length, said: status.text });
}
// ordinary and generous spacings go in as before
await fresh();
const w1 = wall();
see();
array({ id: w1 }, 3, '5000 mm');
ok(snap().walls.length === 3 && !status.bad, 'three walls 5 m apart', { walls: snap().walls.length, said: status.text });
array({ id: w1 }, 3, '100 km');
ok(snap().walls.length === 5 && !status.bad, 'three walls 100 km apart', { walls: snap().walls.length, said: status.text });
array({ id: w1 }, 1, '1e30 mm');
ok(snap().walls.length === 5 && status.text === t('model.array.err.count'), 'a wrong count is still said first', status.text);
array({ id: w1 }, 3, '');
ok(snap().walls.length === 5 && status.text === t('model.array.err.spacing'), 'no spacing: the message as before', status.text);

console.log(`test-bimcraft-unit-words: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

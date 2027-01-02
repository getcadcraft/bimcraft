#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-size-names.mjs — sizes named in the units the person works in, and what Array takes for its Count and Spacing:
 *   - a door or window placed by clicking in an elevation (elev-edit-ui.js) and one the assistant places or changes (agents.js:
 *     opening_add, opening_change, rooms_layout) names the size it makes as the Door and Window tools do; a size the file has keeps its
 *     name; the name stays through Undo, another display unit and Redo; without a window (no display unit) it is whole millimeters;
 *   - Array refuses a Count that is not a whole number, and a Spacing it cannot read is answered with what can be typed.
 * The real view, tools and Array on a real model, with the page around them stood in for.
 *   node bin/test-bimcraft-size-names.mjs [--verbose]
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

// the page: only what the elevation view and the Array row ask of it (selectors: one [data-x], [data-x="v"] or .class)
const camel = (k) => k.slice(5).replace(/-(.)/g, (all, c) => c.toUpperCase());
const matches = (n, sel) => { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel); return m ? m[1] in n.attributes && (m[2] === undefined || n.attributes[m[1]] === m[2]) : sel[0] === '.' && n.className.split(' ').includes(sel.slice(1)); };
class Node {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.attributes = {}; this.children = []; this.parent = null; this.listeners = {}; this.dataset = {}; this.style = {}; this.className = ''; this.textContent = ''; this.value = ''; }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = String(v); if (k.startsWith('data-')) this.dataset[camel(k)] = String(v); }
  append(...kids) { for (const k of kids) { if (k instanceof Node) k.parent = this; this.children.push(k); } }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((k) => k !== this); this.parent = null; }
  * all() { for (const k of this.children) if (k instanceof Node) { yield k; yield* k.all(); } }
  querySelectorAll(sel) { return [...this.all()].filter((n) => matches(n, sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let n = this; n; n = n.parent) if (matches(n, sel)) return n; return null; }
  get classList() { const of = () => new Set(this.className.split(' ').filter(Boolean)), put = (s) => { this.className = [...s].join(' '); }; return { add: (c) => put(of().add(c)), remove: (c) => { const s = of(); s.delete(c); put(s); }, contains: (c) => of().has(c), toggle: (c, on) => { const s = of(); if (on) s.add(c); else s.delete(c); put(s); } }; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatchEvent(e) { for (const fn of this.listeners[e.type] || []) fn(e); return true; }
  click() { this.dispatchEvent({ type: 'click', target: this, currentTarget: this }); }
  focus() {}
  getBoundingClientRect() { return { top: 0, bottom: 0, height: 0 }; }
  getScreenCTM() { return { inverse: () => null }; }   // the view drawn one to one: a click is given in the view's own mm
}
globalThis.DOMPoint = class { constructor(x, y) { this.x = x; this.y = y; } matrixTransform() { return this; } };
globalThis.window = { addEventListener() {} };
globalThis.document = { documentElement: { lang: 'en' }, head: new Node('head'), createElement: (tag) => new Node(tag), createElementNS: (ns, tag) => new Node(tag), addEventListener() {}, getElementById: () => null, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
const I18N = await app('i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const t = I18N.t;
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js'), { fmtLen } = await app('model-units.js'), { readFamilies } = await app('family-ops.js');
const { mountElevEdit } = await app('elev-edit-ui.js'), { mountModify } = await app('modify-ui.js'), { modelTools } = await app('agents.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

let ed, status = { text: '', bad: false };
const snap = () => OPS.snapshotModel(ed);
const see = () => { A.S.data = snap(); };
async function fresh() {
  const text = N.newBuilding({ name: 'Sizes', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 's.ifc', now: new Date('2026-12-31T12:00:00Z') });
  const eng = await IfcModel.create(WebIFC, null);
  await eng.load(new TextEncoder().encode(text));
  ed = new IfcEditor(WebIFC, eng);
  see();
}
const wall = () => { ed.modelChange(OPS.drawWalls({ storey: snap().levels[0].guid, segs: [{ a: [0, 0], b: [9000, 0] }], typeKey: 'ext-2x6', height: 3000 })); see(); return snap().walls[0]; };

// the tools' side of the page (model-ui.js extend()): sizeName is the Door and Window tools' own (mui-tools.js)
const root = new Node('main'), plan = new Node('div'), apply = new Node('button'), picked = new Set(), exts = [];
plan.setAttribute('data-plan-wrap', ''); apply.setAttribute('data-arr-apply', ''); root.append(plan, apply);
const A = {
  S: { on: true, tool: 'select', units: 'ftin', data: null }, t, root, units: () => A.S.units, ask: () => null,
  host: { status(text, bad = false) { status = { text, bad }; }, viewer: () => ({ selection: picked }), select: (keys) => { picked.clear(); for (const k of keys) picked.add(k); } },
  ed: () => ed, kb: () => 0, selectedKeys: () => [...picked],
  commit(op, meta) { try { ed.modelChange(op, meta); see(); } catch (e) { const why = e.key ? t(e.key, e.fill || {}) : e.message; A.host.status(why, true); meta?.onError?.(e, why); } },
  sizeName: (v) => fmtLen(v.Width, A.S.units) + ' × ' + fmtLen(v.Height, A.S.units),
  setTool: (name) => { A.S.tool = name; for (const x of exts) x.toolChanged?.(name); },
  drawOverlay() {}, level: () => snap().levels[0], snapAt: (p) => ({ p, kind: 'free' }), pv: () => null, wallsHere: () => snap().walls,
};
const modelUi = { extend: (x) => { exts.push(x); return A; }, show() {} };
mountElevEdit(modelUi); mountModify(modelUi);

/** What Properties lists under Size for a door or window: "name (how many)" (mui-props.js). */
const sizes = (o) => readFamilies(new ModelWriter(WebIFC, ed.api, ed.mid)).find((f) => f.key === o.family && f.source !== 'guess').sizes.filter((z) => z.guid).map((z) => z.name + ' (' + z.count + ')').join(', ');
const only = (kind) => snap().openings.filter((o) => o.kind === kind);
const listed = (kind) => (only(kind).length ? sizes(only(kind)[0]) : 'no ' + kind);

/** Undo, another display unit, Redo: what comes back is what was made. */
function undoRedo(units, other) { ed.undo(); see(); const gone = snap().openings.length; A.S.units = other; ed.redo(); see(); A.S.units = units; return gone; }

// ------------------------------------------------------------------------------------------------- Door and Window in an elevation
const V = window.bimcraftElevEdit;
/** Door or Window in the elevation's own bar, then a click on the wall at x, y (mm in the view). */
function clickIn(kind, x, y) {
  if (V.state.dlg) V.draw(); else V.open('elevation:south');
  V.state.dlg.querySelector('[data-ev-tool="' + kind + '"]').click();
  const svg = V.state.dlg.querySelector('[data-ev-svg]');
  svg.dispatchEvent({ type: 'pointerdown', target: svg.querySelector('[data-ev-wall]'), currentTarget: svg, clientX: x, clientY: -y, button: 0 });
}
await section('a door and a window placed by clicking in an elevation', async () => {
  for (const [units, door, win] of [['ftin', '3\'-0" × 6\'-8" (1)', '4\'-0" × 4\'-0" (1)'], ['cm', '91.44 × 203.2 (1)', '121.92 × 121.92 (1)'], ['mm', '914 × 2032 (1)', '1219 × 1219 (1)']]) {
    A.S.units = units;
    await fresh(); wall(); V.close();
    clickIn('door', 2000, 500);
    clickIn('window', 6000, 1600);
    ok(only('door').length === 1 && only('window').length === 1 && !status.bad, units + ': both are placed', { openings: snap().openings.length, status });
    ok(listed('door') === door, units + ': the door\'s size reads as the Door tool writes it', listed('door'));
    ok(listed('window') === win, units + ': the window\'s size too', listed('window'));
    ok(undoRedo(units, units === 'mm' ? 'ftin' : 'mm') === 1 && listed('window') === win, units + ': Undo, another display unit, Redo: the same name', listed('window'));
  }
  // a size the file has is stored data: it is used as it is, never renamed
  A.S.units = 'ftin';
  await fresh(); V.close();
  ed.modelChange(OPS.placeOpening({ wall: wall().guid, typeKey: 'door-single', offset: 5000 })); see();   // no name given, as an elevation did in 0.17
  ok(listed('door') === '914 × 2032 (1)', 'a file made before: its door\'s stored size name', listed('door'));
  clickIn('door', 2000, 500);
  ok(only('door').length === 2 && listed('door') === '914 × 2032 (2)', 'a door of that size placed in an elevation joins it, and its name stays', listed('door'));
});

// ---------------------------------------------------------------------------------------------------------------- the assistant's tools
const applied = async (label, op) => { const r = ed.modelChange(op, { label }); see(); return r; };
const inWindow = modelTools({ ed: () => ed, apply: applied, units: () => A.S.units }), noWindow = modelTools({ ed: () => ed, apply: applied });
const call = (name, args, tools = inWindow) => tools.find((x) => x.name === name).run(args);
await section('the assistant places and changes doors and windows', async () => {
  for (const [units, door, typed, wider, french] of [
    ['ftin', '3\'-0" × 6\'-8" (1)', '2\'-6" × 4\'-0" (1)', '3\'-0" × 4\'-0"', '6\'-0" × 6\'-8" (1)'],
    ['cm', '91.44 × 203.2 (1)', '76.2 × 121.92 (1)', '91.44 × 121.92', '182.88 × 203.2 (1)'],
    ['mm', '914 × 2032 (1)', '762 × 1219 (1)', '914 × 1219', '1829 × 2032 (1)']]) {
    const other = units === 'mm' ? 'ftin' : 'mm';
    A.S.units = units;
    await fresh();
    const host = wall().guid, d = (await call('opening_add', { wall: host, kind: 'door', offset: 1000 })).door;
    ok(listed('door') === door, units + ': opening_add, a door of its type\'s own size', listed('door'));
    const w = (await call('opening_add', { wall: host, kind: 'window', offset: 6000, width: 762, height: 1219.2 })).window;
    ok(listed('window') === typed, units + ': opening_add, a window of a given width and height', listed('window'));
    ok(undoRedo(units, other) === 1 && listed('window') === typed, units + ': Undo, another display unit, Redo: the same name', listed('window'));
    await call('opening_change', { guid: w, width: 914.4 });
    ok(listed('window').split(', ').includes(wider + ' (1)'), units + ': opening_change, the width alone', listed('window'));
    ok(undoRedo(units, other) === 2 && listed('window').split(', ').includes(wider + ' (1)'), units + ': and after Undo, another display unit and Redo', listed('window'));
    await call('opening_change', { guid: w, offset: 5000 });
    ok(listed('window').split(', ').includes(wider + ' (1)') && listed('window').split(', ').length === 2, units + ': moving it along the wall makes no size', listed('window'));
    await call('opening_change', { guid: d, type: 'door-double', width: 1828.8 });
    ok(listed('door') === french, units + ': opening_change to another type', listed('door'));
    await fresh();
    await call('rooms_layout', { rooms: [{ name: 'Hall', area_m2: 9 }, { name: 'Bedroom', count: 2, area_m2: 12 }] });
    const all = door.replace('(1)', '(' + only('door').length + ')');
    ok(only('door').length > 2 && listed('door') === all, units + ': rooms_layout, a door into every room', listed('door'));
    ok(undoRedo(units, other) === 0 && listed('door') === all, units + ': and after Undo, another display unit and Redo', listed('door'));
  }
  // a stored name stays
  A.S.units = 'ftin';
  await fresh();
  const host = wall().guid;
  ed.modelChange(OPS.placeOpening({ wall: host, typeKey: 'win-fixed', offset: 5000, width: 762, height: 1219.2 })); see();
  await call('opening_add', { wall: host, kind: 'window', offset: 1000, width: 762, height: 1219.2 });
  ok(only('window').length === 2 && listed('window') === '762 × 1219 (2)', 'a window of a size the file has joins it, and its name stays', listed('window'));
  // two sizes that read the same in feet and inches: an assistant gives 914 for a 3'-0" door (914.4 mm); the list still tells them apart
  await fresh();
  const host1 = wall().guid;
  await call('opening_add', { wall: host1, kind: 'door', offset: 500 });
  const near = (await call('opening_add', { wall: host1, kind: 'door', offset: 2500, width: 914 })).door;
  ok(listed('door') === '3\'-0" × 6\'-8" (1), 914 × 2032 (1)', 'a width of 914 mm beside 3\'-0": a size of its own that does not read 3\'-0" too', listed('door'));
  await call('opening_change', { guid: near, width: 915 });
  ok(listed('door') === '3\'-0" × 6\'-8" (1), 914 × 2032 (0), 915 × 2032 (1)', 'and changed to 915 mm', listed('door'));
  await call('opening_change', { guid: near, width: 914.4 });
  ok(listed('door') === '3\'-0" × 6\'-8" (2), 914 × 2032 (0), 915 × 2032 (0)', 'changed to 914.4 mm it joins 3\'-0"', listed('door'));
  // no window, no display unit: as before
  await fresh();
  const host2 = wall().guid, w2 = (await call('opening_add', { wall: host2, kind: 'window', offset: 1000 }, noWindow)).window;
  await call('opening_change', { guid: w2, width: 762 }, noWindow);
  ok(listed('window').split(', ').includes('1219 × 1219 (0)') && listed('window').split(', ').includes('762 × 1219 (1)'), 'without a display unit the names are whole millimeters, as before', listed('window'));
});

// ---------------------------------------------------------------------------------------------------------------- Array
const M = window.bimcraftModify;
/** Count and Spacing typed in Tool options, then Apply. */
function array(count, spacing, more = {}) {
  A.setTool('array'); A.host.select([snap().walls[0].id]);
  Object.assign(M.state, { amode: 'linear', acount: String(count), aspac: spacing, afit: false }, more);
  status = { text: '', bad: false }; const n = snap().walls.length;
  apply.click();
  return snap().walls.length - n;
}
await section('Array: Count and Spacing', async () => {
  for (const units of ['ftin', 'mm']) {
    A.S.units = units;
    await fresh(); wall();
    for (const count of ['2.5', '2,5', '3.0001']) ok(array(count, '1000 mm') === 0 && status.bad && /whole number/i.test(status.text), units + ': a Count of ' + count + ' is refused, and the line says it is a whole number', { walls: snap().walls.length, status });
    ok(array('2.5', '', { amode: 'radial', centre: [0, 5000] }) === 0 && status.bad && /whole number/i.test(status.text), units + ': the same round a center', status);
    for (const count of ['1', '0', '', '501']) ok(array(count, '1000 mm') === 0 && status.text === t('model.array.err.count'), units + ': a Count of "' + count + '" is answered as before', status);
    for (const spacing of ['abc', '5 kg', '1000<x', '1000,', '0']) ok(array('3', spacing) === 0 && status.bad && status.text === t('model.err.typed'), units + ': a Spacing of "' + spacing + '" is answered with what can be typed, not with clicking a base point', status);
    // a base point clicked and the pointer somewhere over the plan: what was typed still counts, it is not passed over
    A.setTool('array'); M.state.base = [0, 0]; M.state.hover = [1234, 567];
    M.state.acount = '3'; M.state.aspac = '12OO mm'; A.host.select([snap().walls[0].id]); status = { text: '', bad: false };
    const n = snap().walls.length; apply.click();
    ok(snap().walls.length === n && status.text === t('model.err.typed'), units + ': a base point clicked and a Spacing that cannot be read: no copies where the pointer is', { walls: snap().walls.length, status });
    M.state.aspac = ''; apply.click();
    ok(snap().walls.length === n + 2, units + ': with the Spacing box empty Apply takes the two points, as before', { walls: snap().walls.length, status });
    // what worked still does
    for (const spacing of ['', '  ']) ok(array('3', spacing) === 0 && status.text === t('model.array.err.spacing'), units + ': no Spacing typed: click a base point, as before', status);
    ok(array('3', '1000 mm') === 2 && !status.bad && array('3.0', '@0,2000 mm') === 2 && array('3', '4\'<90') === 2, units + ': spacings that can be read add their copies', { walls: snap().walls.length, status });
  }
});

console.log(`test-bimcraft-size-names: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

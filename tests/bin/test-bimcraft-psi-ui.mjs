#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-psi-ui.mjs — the Junction heat loss dialog (FX.854, psi-junction-ui.js), driven the way a person drives it: opened from
 * the Envelope schedule's button, the layers of the selected walls, floor and roof, the order reversed, a conductivity and the depth
 * typed, a material with no conductivity, a parapet, a three-way corner, a fixing, and the result on screen. The building is a real model; the page is a small stand-in for the
 * DOM with only what the dialog uses (the browser draws nothing here: the picture's canvas only counts what is drawn on it).
 *
 *   node bin/test-bimcraft-psi-ui.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-psi-ui.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);

/* ---- the stand-in page ---- */
let drawn = 0;
const context = () => new Proxy({ fillRect: () => { drawn++; } }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
class Node {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.attributes = new Map(); this.childNodes = []; this.parentNode = null; this.listeners = {};
    this.style = {}; this.dataset = {}; this.className = '';
    Object.assign(this, { onclick: null, onchange: null, onpaste: null, selected: false, disabled: false, checked: false, hidden: false, placeholder: '', width: 0, height: 0, open: false });
  }
  get value() {
    if (this._value !== undefined) return this._value;
    if (this.tagName === 'SELECT') { const o = this.childNodes.find((c) => c.selected) || this.childNodes[0]; return o ? o.value : ''; }
    return this.attributes.get('value') ?? '';
  }
  set value(v) { this._value = String(v); }
  setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'placeholder') this.placeholder = String(v); }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  append(...kids) { for (const k of kids) { if (k instanceof Node) { k.remove(); k.parentNode = this; } this.childNodes.push(k); } }
  prepend(...kids) { const old = this.childNodes; this.childNodes = []; this.append(...kids); this.childNodes.push(...old); }
  replaceChildren(...kids) { for (const c of this.childNodes) if (c instanceof Node) c.parentNode = null; this.childNodes = []; this.append(...kids); }
  remove() { const p = this.parentNode; if (p) p.childNodes = p.childNodes.filter((c) => c !== this); this.parentNode = null; }
  get textContent() { return this.childNodes.map((c) => (c instanceof Node ? c.textContent : String(c))).join(''); }
  matches(sel) {
    const m = /^([a-z0-9]*)((?:\[[^\]]+\])*)$/i.exec(sel);
    if (!m || (m[1] && m[1].toUpperCase() !== this.tagName)) return false;
    return [...m[2].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, k, v]) => this.attributes.has(k) && (v === undefined || this.attributes.get(k) === v));
  }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.childNodes) if (c instanceof Node) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  getContext() { return context(); }
  showModal() { this.open = true; }
  close() { this.open = false; for (const fn of this.listeners.close || []) fn({}); }
}
globalThis.document = { documentElement: { lang: '', dir: '' }, createElement: (tag) => new Node(tag), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });

(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { t } = await imp('i18n.js');
const J = await imp('psi-junction.js');
const P = await imp('psi-junction-3d.js');
const SCHEDULE = await imp('envelope-schedule-ui.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };

/* ---- a room with a layered floor and a layered flat roof ---- */
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const text = N.newBuilding({ name: 'P', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-26T12:00:00Z') });
const eng = await quiet(IfcModel.create)(WebIFC, null);
await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
const ed = new IfcEditor(WebIFC, eng);
const L1 = OPS.snapshotModel(ed).levels[0].guid;
const draw = (op) => ed.modelChange(op, { label: 'x' });
const corners = [[0, 0], [5000, 0], [5000, 4000], [0, 4000]];
const walls = corners.map((a, i) => draw(OPS.drawWalls({ storey: L1, segs: [{ a, b: corners[(i + 1) % 4] }], typeKey: 'ext-2x6', height: 3000 })).id);
const floor = draw(OPS.placeFloor({ storey: L1, seed: [2500, 2000], typeKey: 'floor-concrete-screed' })).id;
const roof = draw(OPS.placeRoof({ storey: L1, seed: [2500, 2000], pitch: 2, overhang: 0, typeKey: 'roof-concrete-flat' })).id;

const KEY = 100000;
const picked = [walls[0], walls[1], floor, roof];
const host = (selection) => ({
  editor: () => ({ api: ed.api, mid: ed.mid }),
  model: () => ({ keyBase: KEY, classOf: new Map([...walls, floor, roof].map((id) => [id, 'x'])) }),
  viewer: () => ({ selection: new Set(selection.map((id) => KEY + id)) }),
  root: new Node('div'),
});

/* ---- what a person does ---- */
const $ = (box, sel) => box.querySelector(sel);
const $$ = (box, sel) => box.querySelectorAll(sel);
const click = (n) => { if (!n.disabled) n.onclick({ target: n, stopPropagation() {} }); };
const type = (n, v) => { n.value = v; n.onchange({ target: n }); };
const layers = (d, slot) => $$($(d, `[data-psi-slot="${slot}"]`), 'tr').slice(1).map((tr) => $$(tr, 'td')[0].textContent);
const boxes = (d) => $$(d, '[data-psi-k]');
const LAMBDA_TYPED = '0.13';
const fillEmpty = (d) => { for (;;) { const b = boxes(d).find((x) => x.value === ''); if (!b) return; type(b, LAMBDA_TYPED); } };
const shown = async (d) => {
  for (let i = 0; i < 1200; i++) {
    const r = $(d, '[data-psi-result]');
    if ($(r, '[data-psi-int]') || $(r, '[data-psi-chi]') || $(r, '[data-psi-error]')) return r;
    await new Promise((res) => setTimeout(res, 50));
  }
  throw new Error('no result');
};
const workOut = async (d) => { click($(d, '[data-psi-run]')); return shown(d); };
const fix = (x, n) => (Math.abs(x) < 0.5 * 10 ** -n ? 0 : x).toFixed(n);
/** What the engine says for the layers the dialog was given, with the typed figure where there is none. */
const filled = (id) => J.elementLayers(ed.api, ed.mid, [id])[0].layers.map((l) => ({ ...l, k: l.k ?? Number(LAMBDA_TYPED) }));
const engine = (junction, idA, idB, { reach = null, height = null } = {}) => J.junctionPsi(junction, filled(idA), filled(idB), { reach, height });
const element = (d, n) => Number($(d, `[data-psi-element="${n}"]`).value);
const openFrom = (h, noloads) => {
  const panel = new Node('div');
  const sc = noloads ? { noloads: true, note: 'x' } : { options: { levels: [], kinds: [], facings: [], rooms: [] }, byFacing: [], byRoom: [], data: [], line: '' };
  SCHEDULE.decorateEnvelope(sc, panel, { host: h, fmtArea: String, rerender: () => {} });
  const button = $(panel, '[data-psi-open]');
  ok(!!button && button.textContent === t('env.psi.btn'), 'the Envelope schedule has the button ' + (noloads ? 'before the loads are worked out' : 'with the loads worked out'));
  click(button);
  return $(h.root, '[data-psi-dialog]');
};

console.log('== opened from the Envelope schedule, with the selection');
{
  const h = host(picked), d = openFrom(h, true);
  ok(!!d && d.open, 'the button opens the dialog');
  ok($(d, '[data-psi-check]').textContent === t('env.psi.check'), 'it says an engineer or assessor must check the result');
  ok($(d, '[data-psi-junction]').value === 'corner', 'two walls picked: it starts at a corner');
  const choices = $$($(d, '[data-psi-element="0"]'), 'option').map((o) => Number(o.value));
  ok(choices.sort((a, b) => a - b).join() === [walls[0], walls[1]].sort((a, b) => a - b).join(), 'the walls offered are the selected ones, not the others', choices.join());
  d.close();
  ok(!$(h.root, '[data-psi-dialog]'), 'closing takes it away');
}

console.log('== the order, a material with no conductivity, the result');
{
  const h = host(picked), d = openFrom(h, false);
  const before = layers(d, 0);
  ok(before.length > 1 && before[0] === 'Siding', 'a wall is listed from the outside', before.join());
  click($(d, '[data-psi-reverse="0"]'));
  ok(layers(d, 0).join() === [...before].reverse().join(), 'Reverse the order turns the list round', layers(d, 0).join());
  click($(d, '[data-psi-reverse="0"]'));
  ok(layers(d, 0).join() === before.join(), 'and back');

  const empty = boxes(d).filter((b) => b.value === '');
  ok(empty.length === 2, 'siding, which has no typical figure, gets an empty box in each wall', empty.length);
  ok($(d, '[data-psi-run]').disabled && !$(d, '[data-psi-need-k]').hidden && $(d, '[data-psi-need-k]').textContent === t('env.psi.need.k'), 'until it is typed, Work out is off and the dialog says why');
  type(empty[0], LAMBDA_TYPED);
  ok($(d, '[data-psi-run]').disabled, 'one box still empty: still off');
  ok(boxes(d).includes(empty[1]), 'typing keeps the other boxes in place');
  type(empty[1], LAMBDA_TYPED);
  ok(!$(d, '[data-psi-run]').disabled && $(d, '[data-psi-need-k]').hidden, 'every layer has a figure: Work out is on');

  drawn = 0;
  const r = await workOut(d), want = engine('corner', Number($(d, '[data-psi-element="0"]').value), Number($(d, '[data-psi-element="1"]').value));
  ok($(r, '[data-psi-int]').textContent === t('env.psi.res.int', { psi: fix(want.psiInternal, 3) }), 'psi on inside dimensions', $(r, '[data-psi-int]').textContent);
  ok($(r, '[data-psi-ext]').textContent === t('env.psi.res.ext', { psi: fix(want.psiExternal, 3) }), 'psi on outside dimensions', $(r, '[data-psi-ext]').textContent);
  ok($(r, '[data-psi-frsi]').textContent === t('env.psi.res.frsi', { f: fix(want.fRsi, 2) }), 'fRsi', $(r, '[data-psi-frsi]').textContent);
  ok($(r, '[data-psi-cold]').textContent === t('env.psi.res.cold', { t: fix(-3 + want.fRsi * 24, 1), ti: '21', te: '-3' }), 'the coldest inside surface', $(r, '[data-psi-cold]').textContent);
  const canvas = $(r, '[data-psi-picture]');
  ok(!!canvas && canvas.width > 0 && canvas.getAttribute('role') === 'img' && !!canvas.getAttribute('aria-label') && drawn > 100, 'a temperature picture is drawn, with a name', drawn);
  ok($$(r, '[data-psi-flank]').length === 2, 'the two elements taken off are listed');

  const was = $(r, '[data-psi-int]').textContent;
  const framing = layers(d, 0).indexOf('Wood framing');   // the thickest layer, so the result moves
  type(boxes(d).find((b) => b.getAttribute('data-psi-k') === '0' && b.getAttribute('data-psi-layer') === String(framing)), '0.5');
  ok($(d, '[data-psi-result]').textContent === '', 'a changed conductivity takes the old result off the screen');
  ok($((await workOut(d)), '[data-psi-int]').textContent !== was, 'and gives a new one');

  type($(d, '[data-psi-in="te"]'), '21');
  ok($((await workOut(d)), '[data-psi-error]').textContent === t('env.psi.err.temp'), 'inside not warmer than outside is refused');
  d.close();
}

console.log('== wall to floor: how far the floor goes in');
{
  const h = host(picked), d = openFrom(h, true);
  type($(d, '[data-psi-junction]'), 'floor');
  ok(layers(d, 1).includes('Screed') || layers(d, 1).length === 4, 'the floor\'s layers come from the selected floor', layers(d, 1).join());
  fillEmpty(d);
  const wall = Number($(d, '[data-psi-element="0"]').value), reach = $(d, '[data-psi-in="reach"]');
  const whole = J.elementLayers(ed.api, ed.mid, [wall])[0].layers.reduce((s, l) => s + l.d, 0);
  ok(reach.value === '' && reach.placeholder !== '', 'left empty, the depth it would use is shown', reach.placeholder);
  const first = $((await workOut(d)), '[data-psi-ext]').textContent;
  ok(first === t('env.psi.res.ext', { psi: fix(engine('floor', wall, floor).psiExternal, 3) }), 'the result with the depth left empty', first);
  type(reach, String(Math.round(whole)));
  ok($(d, '[data-psi-result]').textContent === '', 'a typed depth takes the old result off the screen');
  const through = $((await workOut(d)), '[data-psi-ext]').textContent;
  ok(through !== first && through === t('env.psi.res.ext', { psi: fix(engine('floor', wall, floor, { reach: Math.round(whole) }).psiExternal, 3) }), 'a slab through the whole wall', through);
  d.close();
}

console.log('== wall to roof, with a roof that has layers');
{
  const h = host(picked), d = openFrom(h, true);
  type($(d, '[data-psi-junction]'), 'roof');
  ok(Number($(d, '[data-psi-element="1"]').value) === roof, 'the roof is taken before the floor', $(d, '[data-psi-element="1"]').value);
  ok(layers(d, 1).length === 3, 'its layers: insulation, concrete, plaster (the membrane has no thickness)', layers(d, 1).join());
  fillEmpty(d);
  const wall = Number($(d, '[data-psi-element="0"]').value);
  const text = $((await workOut(d)), '[data-psi-int]').textContent;
  ok(text === t('env.psi.res.int', { psi: fix(engine('roof', wall, roof).psiInternal, 3) }), 'the result', text);
  d.close();
}

console.log('== a roof picked in the 3D view is one of its planes');
{
  const planes = [];
  const { ids } = await imp('ifc-util.js');
  for (const rid of ids(ed.api, ed.mid, 'IFCRELAGGREGATES')) {
    const rel = ed.api.GetLine(ed.mid, rid, false);
    if (rel.RelatingObject?.value === roof) planes.push(...rel.RelatedObjects.map((x) => x.value));
  }
  ok(planes.length >= 2, 'the roof is made of planes', planes.length);
  const one = J.elementLayers(ed.api, ed.mid, planes);
  ok(one.length === 1 && one[0].id === roof && one[0].kind === 'roof', 'its planes are read as the one roof', JSON.stringify(one.map((e) => [e.id, e.kind])));
  const h = host([walls[0], planes[0]]);
  h.model = () => ({ keyBase: KEY, classOf: new Map([walls[0], planes[0]].map((id) => [id, 'x'])) });
  const d = openFrom(h, true);
  type($(d, '[data-psi-junction]'), 'roof');
  ok(!$(d, '[data-psi-need]') && Number($(d, '[data-psi-element="1"]').value) === roof && layers(d, 1).length === 3, 'with a plane selected, the junction has its roof', layers(d, 0).join());
  d.close();
}

console.log('== a parapet');
{
  const h = host(picked), d = openFrom(h, true);
  type($(d, '[data-psi-junction]'), 'parapet');
  ok(element(d, 1) === roof && layers(d, 1).length === 3, 'its wall and its roof', layers(d, 1).join());
  fillEmpty(d);
  const wall = element(d, 0), height = $(d, '[data-psi-in="height"]');
  ok(height.placeholder === '300' && $(d, '[data-psi-in="reach"]').placeholder !== '', 'left empty, the height and depth it would use are shown');
  const low = $((await workOut(d)), '[data-psi-ext]').textContent;
  ok(low === t('env.psi.res.ext', { psi: fix(engine('parapet', wall, roof).psiExternal, 3) }), 'the result', low);
  type(height, '0');
  ok($(d, '[data-psi-result]').textContent === '', 'a typed height takes the old result off the screen');
  const flat = $((await workOut(d)), '[data-psi-ext]').textContent;
  ok(flat !== low && flat === t('env.psi.res.ext', { psi: fix(engine('parapet', wall, roof, { height: 0 }).psiExternal, 3) }), 'with no parapet above the roof', flat);
  d.close();
}

console.log('== the corner of two walls and a roof');
{
  const h = host(picked), d = openFrom(h, true);
  type($(d, '[data-psi-junction]'), 'corner3');
  const a = element(d, 0), b = element(d, 1);
  ok($$(d, '[data-psi-slot]').length === 3 && a !== b && element(d, 2) === roof, 'two walls and the roof', [a, b, element(d, 2)].join());
  fillEmpty(d);
  const r = await workOut(d), want = P.cornerChi(filled(a), filled(b), filled(roof));
  ok($(r, '[data-psi-int]').textContent === t('env.psi.res.chi.int', { chi: fix(want.chiInternal, 3) }), 'chi on inside dimensions', $(r, '[data-psi-int]').textContent);
  ok($(r, '[data-psi-ext]').textContent === t('env.psi.res.chi.ext', { chi: fix(want.chiExternal, 3) }), 'chi on outside dimensions', $(r, '[data-psi-ext]').textContent);
  ok($(r, '[data-psi-edges]').textContent === t('env.psi.res.edges', { walls: fix(want.psi.ab.internal, 3), a: fix(want.psi.ar.internal, 3), b: fix(want.psi.br.internal, 3) }), 'the edges it goes with');
  ok($(r, '[data-psi-frsi]').textContent === t('env.psi.res.frsi', { f: fix(want.fRsi, 2) }) && !$(r, '[data-psi-picture]'), 'fRsi, and no picture');
  d.close();
}

console.log('== a fixing');
{
  const h = host([roof]), d = openFrom(h, true);
  ok($(d, '[data-psi-junction]').value === 'fixing' && element(d, 0) === roof, 'only a roof picked: it starts at a fixing');
  fillEmpty(d);
  const whole = filled(roof).reduce((s, l) => s + l.d, 0), box = (k) => $(d, `[data-psi-in="${k}"]`);
  ok(box('d').value === '8' && box('k').value === '50' && box('from').value === '0' && box('to').placeholder === String(Math.round(whole)) && box('count').value === '4', 'a steel fixing through the whole of it to start with', box('to').placeholder);
  const r = await workOut(d), want = P.pointBridge(filled(roof), { d: 8, k: 50, from: 0, to: whole }, { rsi: J.RSI.up });
  ok($(r, '[data-psi-chi]').textContent === t('env.psi.res.chi.fix', { chi: fix(want.chi, 4) }), 'chi of one fixing, with the roof\'s surface resistance', $(r, '[data-psi-chi]').textContent);
  ok($(r, '[data-psi-du]').textContent === t('env.psi.res.chi.u', { n: '4', u: fix(want.u, 3), with: fix(want.u + 4 * want.chi, 3) }), 'the U-value with four of them', $(r, '[data-psi-du]').textContent);
  type(box('count'), '0');
  ok(!$((await workOut(d)), '[data-psi-du]'), 'no number of fixings: no corrected U');
  type(box('d'), '0');
  ok($((await workOut(d)), '[data-psi-error]').textContent === t('env.psi.err.fixing'), 'no diameter is refused');
  d.close();
}

console.log('== nothing to work with');
{
  const h = host([]), d = openFrom(h, true);
  ok($(d, '[data-psi-need]').textContent === t('env.psi.none') && !$(d, '[data-psi-run]'), 'nothing selected: it says what to select');
  d.close();
  const h2 = host([walls[0]]), d2 = openFrom(h2, true);
  type($(d2, '[data-psi-junction]'), 'floor');
  ok($(d2, '[data-psi-need]').textContent === t('env.psi.need.floor') && !$(d2, '[data-psi-run]'), 'a wall without a floor: it says so');
  d2.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

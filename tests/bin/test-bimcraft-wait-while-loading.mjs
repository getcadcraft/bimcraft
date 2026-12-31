#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-wait-while-loading.mjs — tools and keys while no model is there to act on. Between two project tabs the app has no model for a moment
 * (nor while a first file is read): the tools of the toolbox and tool rows, and Copy, Paste and Delete on the Edit toolbar, asked for an IFC file to be
 * opened with the building on screen. They say to wait. And Ctrl+A with nothing open, a 2D drawing open or a tab loading was left to the browser, which
 * highlighted the words of the whole page: Select all answers now, and text boxes, dialogs, the help panel and Settings keep their own Ctrl+A.
 * The project tabs (model-tabs-ui.js), the Edit menu (edit-menu-ui.js, edit-menu-wire.js), the keys (short-stages-wire.js) and BimCraft's side of the
 * layouts (workspace-bimcraft.js) are the app's own; the page, the 3D view and the models are small stand-ins.
 *   node bin/test-bimcraft-wait-while-loading.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-wait-while-loading.mjs from the clone)
 */
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
// nothing here draws in 3D or reads the info box, so the two bare imports of the page's import map are empty
register('data:text/javascript,' + encodeURIComponent(`const empty = { three: '', 'cc-workspace': 'export const fieldsIn = () => [];' };
export async function resolve(spec, ctx, next) { return spec in empty ? { url: 'data:text/javascript,' + encodeURIComponent(empty[spec]), shortCircuit: true } : next(spec, ctx); }`), import.meta.url);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);

let pass = 0, fail = 0;
const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + '\n         is ' + x + '\n     wanted ' + y); } };

/* ---- the stand-in page: one element for each selector asked for ---- */
const NONE = /data-rvt|data-folder|data-pb-sec|dialog|data-ws|\.bc-modelbar/;
class Node {
  constructor() { Object.assign(this, { dataset: {}, style: {}, options: [], files: [], hidden: false, title: '', found: new Map(), attrs: new Map(), classList: { toggle() {}, add() {}, remove() {}, contains: () => false } }); }
  querySelector(sel) { if (NONE.test(sel)) return null; if (!this.found.has(sel)) this.found.set(sel, new Node()); return this.found.get(sel); }
  querySelectorAll() { return []; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.get(k) ?? null; } hasAttribute(k) { return this.attrs.has(k); }
  get parentElement() { return (this.up ||= new Node()); } closest() { return new Node(); } contains() { return false; } matches() { return false; }
  addEventListener() {} dispatchEvent() {} append() {} prepend() {} before() {} after() {} replaceChildren() {} remove() {} click() {}
}
const keys = [], page = { dialogOpen: false };
globalThis.window = globalThis;
globalThis.Node = Node;
globalThis.document = {
  documentElement: new Node(), head: new Node(), body: new Node(), createElement: () => new Node(), createElementNS: () => new Node(), createComment: () => new Node(),
  querySelector: (sel) => (sel === 'dialog[open]' && page.dialogOpen ? new Node() : null), addEventListener(type, fn) { if (type === 'keydown') keys.push(fn); },
};
globalThis.addEventListener = () => {};
globalThis.MutationObserver = class { observe() {} };
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem() {}, removeItem() {} } });

const { init, t } = await imp('i18n.js');
init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { mountModelTabs } = await imp('model-tabs-ui.js');
const { mountEditMenu } = await imp('edit-menu-ui.js');
const { mountEditMenuWire } = await imp('edit-menu-wire.js');
const { mountShortStagesWire } = await imp('short-stages-wire.js');
const { createBimcraftWorkspace } = await imp('workspace-bimcraft.js');
const WAIT = t('ws.why.busy'), OPEN = t('edit.need.ifc');

/* ---- the app round them (bimcraft.js) ---- */
const root = new Node(), empty = root.querySelector('[data-empty]'), models = [], picked = [];
const ST = { mode: 'none', editor: null, busy: false, placing: null, ifcName: '', model: {}, srcMemo: {} };
let said = '';
const status = (text) => { if (text) said = text; };
const guard = async (fn) => {
  if (ST.busy) { status(t('busy.wait')); return; }
  ST.busy = true;
  try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); } finally { ST.busy = false; }
};
const vec = () => ({ toArray: () => [0, 0, 0], fromArray() {} });
const viewer = {
  camera: { position: vec(), lookAt() {} }, controls: { target: vec(), update() {} }, vis: { hidden: new Set(), isolated: null, ghost: false, version: 0 },
  selection: new Set(), select(k) { picked.push(k); }, shownKeys: () => [1, 2, 3], allKeys: () => new Set(), applyVisibility() {}, resize() {}, render() {},
};
const ui = { toolbar: new Node(), canvasWrap: new Node(), dwg: new Node(), equip: new Node(), storeyList: new Node(), file: { accept: '.ifc' } };
ui.dwg.hidden = true;
/** The Edit menu's own buttons: what they say is what the layouts' Copy, Paste and Delete say (the shell's ccInput). */
const buttons = ['copy', 'paste', 'delete'].map((act) => Object.assign(new Node(), { dataset: { act, titleDefault: act } }));
const { act, whyNot, currentClip, picks, syncEdit } = mountEditMenu({
  ST, status, guard, undo() {}, rebuild: async () => {}, undoHook: { undone() {}, redone() {} }, libItems: new Map(), clearProps() {}, showMany() {}, showProps() {}, afterPick() {}, stopPlacing() {},
  editButtons: buttons, MENU_TITLE: {}, store: { getItem: () => null }, NOT_BUILT: { dwg: t('edit.dwg.notbuilt') }, elementSnaps: new Map(),
});
window.ccInput = { why: (id) => { const b = buttons.find((x) => 'edit.' + x.dataset.act === id); return b?.getAttribute('aria-disabled') === 'true' ? b.title : ''; } };
mountShortStagesWire({ ST, ui, status, guard, act, root });
mountEditMenuWire({ ST, ui, status, guard, syncEdit, act, currentClip, whyNot, picks, editMenu: new Node(), NOT_BUILT: { dwg: t('edit.dwg.notbuilt') }, root });
const S = { on: false, tool: 'select', busy: false, reloading: false, data: null };
const { adapter } = createBimcraftWorkspace({
  root, props: new Node(), statusEl: new Node(), status, commands: { ids: [], execute() {}, describe: () => ({ enabled: true, reason: '' }) },
  views: { elevationViews: () => [], render() {}, workspaceSettings: () => null, copies: () => [] },
  modelUi: { extend: () => ({ S, root, t, units: () => 'mm', pv: () => null, ed: () => null, kb: () => 0, selectedKeys: () => [], ask: () => null, setTool() {},
    workspaceWallControls: () => Object.fromEntries(['row', 'type', 'reference', 'side', 'shape', 'top', 'height', 'typedRow', 'typed', 'units'].map((k) => [k, new Node()])) }) },
  current: () => ({ editor: ST.mode === 'ifc' ? ST.editor : null, name: ST.ifcName, busy: ST.busy || !!ST.placing, placing: !!ST.placing, selection: [], viewer: ST.viewer, mode: ST.mode }),   // addons-wire.js
});

/* ---- what a person does ---- */
const at = (...names) => ({ closest: (list) => (list.split(',').some((s) => names.includes(s.trim())) ? {} : null) });   // the element with the cursor: what it is, or is in
const STAGE = at();
const OWN = {
  'a text box': at('input'), 'a text area': at('textarea'), 'a list': at('select'), 'editable text': at('[contenteditable="true"]', '[contenteditable]:not([contenteditable="false"])'),
  'a dialog': at('dialog'), 'the help panel': at('[data-help-panel]'), Settings: at('[data-app-settings]'),
};
/** A key pressed: what the status line says then, and whether the browser's own action (highlighting the words of the page) is stopped. */
const press = (key, target = STAGE, more = {}) => {
  const e = { key, target, ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more };
  said = '';
  for (const fn of keys) fn(e);
  return { said, stopped: e.defaultPrevented };
};
const click = (name) => { said = ''; act(name); return said; };
const reasons = () => ['toolbox', 'toolrows'].map((block) => ['valve', 'pad', 'edit.copy', 'edit.paste', 'edit.delete'].map((id) => { const a = adapter.can(id, block); return a.enabled ? 'ready' : a.reason; }));
const both = (row) => [row, row];
const left = { said: '', stopped: false };
/** Ctrl+A everywhere it can be pressed while there is no model to pick in. */
const selectAll = (what, answer) => {
  picked.length = 0;
  same(press('a'), { said: answer, stopped: true }, what + ': Ctrl+A says why and highlights nothing');
  same(press('A', STAGE, { ctrlKey: false, metaKey: true }), { said: answer, stopped: true }, what + ': Cmd+A too');
  for (const [name, target] of Object.entries(OWN)) same(press('a', target), left, what + ': Ctrl+A in ' + name + ' stays there');
  page.dialogOpen = true;
  same(press('a'), left, what + ': with a dialog open Ctrl+A is the dialog\'s');
  page.dialogOpen = false;
  same([press('a', STAGE, { ctrlKey: false }), press('a', STAGE, { shiftKey: true }), press('a', STAGE, { altKey: true })], [left, left, left], what + ': A by itself, Ctrl+Shift+A and Ctrl+Alt+A are left alone');
  same(press('a', STAGE, { defaultPrevented: true }).said, '', what + ': a key something else already took is left alone');
  same(picked, [], what + ': nothing is picked');
};

/* ---- nothing open: the old answers stay ---- */
syncEdit();
const NOTHING_OPEN = [t('tbx.why.ifc'), t('tbx.why.ifc'), OPEN, t('edit.need.ifc.paste'), OPEN];
same(reasons(), both(NOTHING_OPEN), 'nothing open: the toolbox and the tool rows ask for a model');
same(['copy', 'paste', 'delete'].map(click), [OPEN, t('edit.need.ifc.paste'), OPEN], 'nothing open: so do Copy, Paste and Delete');
selectAll('nothing open', OPEN);

/* ---- a first file is being read ---- */
ST.busy = true; syncEdit();
same(reasons(), both(Array(5).fill(WAIT)), 'the first file being read: the tools say to wait');
same([adapter.can('door', 'toolbox').enabled, adapter.can('file.open', 'toolbox').enabled], [true, true], 'the first file being read: Door (it waits and then starts) and Open are not refused, as before');
selectAll('the first file being read', WAIT);
ST.busy = false;
same(reasons(), both(NOTHING_OPEN), 'the file could not be read: the tools ask for a model again');

/* ---- a 2D drawing ---- */
Object.assign(ST, { mode: 'dwg', dwgView: { fit() {} } }); ui.dwg.hidden = false; ui.canvasWrap.hidden = true;
selectAll('a 2D drawing', OPEN);
same(press('c'), { said: t('edit.dwg.notbuilt'), stopped: false }, 'a 2D drawing: Ctrl+C says what it said');
Object.assign(ST, { mode: 'none', dwgView: null }); ui.dwg.hidden = true; ui.canvasWrap.hidden = false;

/* ---- two project tabs ---- */
let read = null, reading = Promise.resolve();
const put = (list) => { models.push(...list); ST.active = models[0]; ST.editor = models[0].editor; ST.mode = 'ifc'; empty.hidden = true; syncEdit(); };
const entry = (name) => ({ name: name + '.ifc', file: { name: name + '.ifc' }, editor: { changes: [], undone: [], canRedo: false }, ifc: { WebIFC: {}, api: {}, close() {} } });
ST.viewer = viewer;
const tabs = mountModelTabs({
  ST, root, status, guard, models, ui, frame: async () => {}, unsavedIn: () => false, undoHook: () => null, syncVis() {}, setPressed() {}, applyColor() {}, stopPlacing() {}, afterPick() {},
  openIfc: async (data, file, where, { adopt }) => { await reading; put(adopt.models); },   // ifc-open-ui.js: the tab's editor is there once its strings are
  open: async (file) => { models.length = 0; put([file.entry]); },
});
put([entry('House')]);
await guard(() => tabs.openInNewTab({ name: 'House copy.ifc', entry: entry('House copy') }));
const READY = ['ready', 'ready', t('edit.need.pick.one'), t('edit.paste.nothing'), t('edit.need.pick')];
same(reasons(), both(READY), 'a model open: the tools are ready, or say what is missing');

reading = new Promise((r) => { read = r; });
const switching = guard(() => tabs.switchTo(tabs.state().tabs[0].id));   // a click on the first tab
same([ST.mode, ST.editor, ST.busy], ['ifc', null, true], 'the first tab is coming forward: no model yet');
same(reasons(), both(Array(5).fill(WAIT)), 'a tab coming forward: the toolbox and the tool rows say to wait');
same(adapter.can('door', 'toolbox').enabled, true, 'a tab coming forward: Door waits and then starts, as before');
for (const name of ['copy', 'cut', 'paste', 'paste-in-place', 'duplicate', 'delete']) same(click(name), WAIT, 'a tab coming forward: ' + name + ' on the Edit toolbar says to wait');
selectAll('a tab coming forward', WAIT);
picked.length = 0;
same([click('select-none'), picked], ['', [null]], 'a tab coming forward: Select none still clears the pick');
read();
await switching;

/* ---- the tab is there ---- */
same(reasons(), both(READY), 'the tab is in front: the tools are ready again');
same(['copy', 'paste', 'delete'].map(click), [t('edit.need.pick.one'), t('edit.paste.nothing'), t('edit.need.pick')], 'the tab is in front: Copy, Paste and Delete answer for its model');
picked.length = 0;
same([press('a'), picked], [{ said: t('edit.selectall.done', { n: 3 }), stopped: true }, [[1, 2, 3]]], 'a model open: Ctrl+A picks every element shown, once');
for (const [name, target] of Object.entries(OWN)) same(press('a', target), left, 'a model open: Ctrl+A in ' + name + ' stays there');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

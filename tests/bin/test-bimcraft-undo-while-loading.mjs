#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-undo-while-loading.mjs — Undo and Redo pressed while a project tab is still coming forward. Between two tabs the app has no
 * model for a moment, and Undo answered "Open an IFC first." with the building on screen. It says to wait, and no step is taken until the tab
 * is ready. The same while a wall just drawn is still being redrawn: the model is closed and read again then, and a step taken from the closed
 * one was off the list but still in the building. The tabs (model-tabs-ui.js), the ribbon's commands (workspace/commands.js, engine.js), the
 * Edit menu (edit-menu-ui.js) and the Draw module's changes (mui-changes.js) are the app's own; the page, the 3D view and the two change lists
 * are small stand-ins.
 *   node bin/test-bimcraft-undo-while-loading.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-undo-while-loading.mjs from the clone)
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
class Node {
  constructor() { Object.assign(this, { dataset: {}, style: {}, classList: { toggle() {}, add() {}, remove() {} }, files: [], hidden: false }); }
  querySelector() { return new Node(); }
  querySelectorAll() { return []; }
  setAttribute() {} getAttribute() { return null; } addEventListener() {} append() {} before() {} replaceChildren() {} remove() {}
}
globalThis.window = globalThis;
globalThis.document = { documentElement: new Node(), head: new Node(), body: new Node(), createElement: () => new Node(), addEventListener() {} };
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem() {}, removeItem() {} } });

const { init, t } = await imp('i18n.js');
init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { mountModelTabs } = await imp('model-tabs-ui.js');
const { mountEditMenu } = await imp('edit-menu-ui.js');
const { createCommands } = await imp('workspace/commands.js');
const { ENGINE, engineWhy } = await imp('workspace/engine.js');
const { mountMuiChanges } = await imp('mui-changes.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra))); } };

/* ---- the app round them ---- */
const root = new Node(), models = [], ST = { mode: 'none', editor: null, busy: false, model: {}, srcMemo: {} };
let said = '', drawn = 0;
const status = (text) => { if (text) said = text; };
const guard = async (fn) => {   // bimcraft.js
  if (ST.busy) { status(t('busy.wait')); return; }
  ST.busy = true;
  try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); } finally { ST.busy = false; }
};
const vec = () => ({ toArray: () => [0, 0, 0], fromArray() {} });
ST.viewer = {
  camera: { position: vec(), lookAt() {} }, controls: { target: vec(), update() {} }, vis: { hidden: new Set(), isolated: null, ghost: false, version: 0 },
  selection: new Set(), select() {}, allKeys: () => new Set(), applyVisibility() {}, resize() {}, render() {},
};
/** A tab's model with its own list: two steps made, one of them taken back. */
const entry = (name) => {
  const editor = {
    changes: [{ journal: true, label: name + ' 1' }], undone: [{ journal: true, label: name + ' 2' }],
    get canRedo() { return this.undone.length > 0; },
    undo() { const c = this.changes.pop(); if (c) this.undone.push(c); return c; },
    redo() { const c = this.undone.pop(); if (c) this.changes.push(c); return c; },
    now: (id) => id,
  };
  return { name: name + '.ifc', file: { name: name + '.ifc' }, editor, ifc: { WebIFC: {}, api: {}, close() {} } };
};
const steps = (m) => m.editor.changes.length + '/' + m.editor.undone.length;
let reading = Promise.resolve(), showing = Promise.resolve();
const put = (list) => { models.push(...list); ST.active = models[0]; ST.editor = models[0].editor; ST.mode = 'ifc'; };
const tabs = mountModelTabs({
  ST, root, status, guard, models, ui: { storeyList: new Node(), file: { accept: '.ifc' } }, frame: async () => {}, unsavedIn: () => false, undoHook: () => null,
  syncVis() {}, setPressed() {}, applyColor() {}, stopPlacing() {}, afterPick() {},
  openIfc: async (data, file, at, { adopt }) => { await reading; put(adopt.models); await showing; },   // ifc-open-ui.js: the tab's editor is there once its strings are, then its view is put back
  open: async (file) => { models.length = 0; put([file.entry]); },
});
const state = () => ({ document: ST.mode === 'ifc' ? ST.editor : null, busy: ST.busy, canUndo: !!ST.editor?.changes.length, canRedo: !!ST.editor?.canRedo, selection: [], levels: [], view: null });   // addons-wire.js
const redraw = () => guard(async () => { drawn++; });
const undo = () => { if (ST.editor?.undo()) redraw(); };   // editing-addons-ui.js
const menu = mountEditMenu({
  ST, status, guard, undo, rebuild: async () => { drawn++; }, undoHook: { undone() {}, redone() {} }, libItems: new Map(), clearProps() {}, showMany() {}, editButtons: [],
  store: { getItem: () => null }, NOT_BUILT: {}, elementSnaps: new Map(),
});
const commands = createCommands({ t, state, explain: status, actions: { undo, redo: menu.redo, save() {} } });
const press = { ribbon: (id) => commands.execute(id), 'Edit menu': (id) => menu.act(id) };
const answer = (how, id) => { said = ''; press[how](id); return said; };
const WAIT = t('ws.why.busy'), OPEN = t('ws.why.open');
const clash = () => engineWhy(root, ENGINE.clash, state(), t);

/* ---- nothing open: the old answers stay ---- */
ok(answer('ribbon', 'undo') === OPEN && answer('ribbon', 'redo') === OPEN && clash() === OPEN, 'nothing open: the ribbon asks for an IFC', said);
ok(answer('Edit menu', 'undo') === t('edit.need.ifc.edit'), 'nothing open: so does the Edit menu', said);
ST.busy = true;
ok(answer('ribbon', 'undo') === WAIT, 'the first file being read: Undo says to wait', said);
ST.busy = false;

/* ---- two tabs, each with a step to undo and one to redo ---- */
const house = entry('House'), copy = entry('House copy');
put([house]);
await guard(() => tabs.openInNewTab({ name: 'House copy.ifc', entry: copy }));
ok(tabs.size === 2 && ST.editor === copy.editor && models[0] === copy, 'two tabs, the second in front');

let read, shown;
reading = new Promise((r) => { read = r; }); showing = new Promise((r) => { shown = r; });
const first = tabs.state().tabs[0].id, switching = guard(() => tabs.switchTo(first));   // a click on the first tab
ok(ST.editor === null && ST.mode === 'ifc' && ST.busy, 'the first tab is coming forward: no model yet');
for (const how of Object.keys(press)) for (const id of ['undo', 'redo']) { const a = answer(how, id); ok(a === WAIT, `${how}, ${id} while the tab is read: says to wait`, a); }
ok(commands.describe('save').reason === WAIT && clash() === WAIT, 'the other ribbon buttons say so too', [commands.describe('save').reason, clash()]);

read();
await new Promise((r) => setTimeout(r, 5));
ok(ST.editor === house.editor && ST.busy, 'the model is back, its view is not');
for (const how of Object.keys(press)) for (const id of ['undo', 'redo']) { const a = answer(how, id); ok(a === WAIT && steps(house) === '1/1', `${how}, ${id} while the view is put back: says to wait, and no step is taken`, [a, steps(house)]); }
ok(steps(copy) === '1/1' && drawn === 0, 'the other tab is not touched');

shown();
await switching;
ok(!ST.busy && tabs.frontId === first, 'the first tab is in front');
for (const how of Object.keys(press)) for (const [id, want] of [['undo', '0/2'], ['redo', '1/1']]) {
  drawn = 0;
  press[how](id);
  await new Promise((r) => setTimeout(r, 5));
  ok(steps(house) === want && drawn === 1, `${how}, ${id} once it is ready: one step, and the view follows`, [steps(house), drawn]);
}
ok(steps(copy) === '1/1', 'the other tab is as it was', steps(copy));

/* ---- a wall just drawn is still being redrawn: the Draw module does that itself, not through guard() ---- */
let redrawn;
const S = { busy: false, reloading: false, queue: [] };
const draw = mountMuiChanges({ S, exts: [], PR: {}, ed: () => ST.editor, kb: () => 0, drawOverlay() {}, host: { status, rebuild: () => new Promise((r) => { redrawn = r; }) } });
ST.modelUi = { edit: () => false, redrawing: draw.redrawing };
draw.scheduleRebuild(null);
drawn = 0;
for (const id of ['undo', 'redo']) { const a = answer('Edit menu', id); ok(!ST.busy && a === WAIT && steps(house) === '1/1' && drawn === 0, `Edit menu, ${id} while a drawn wall is redrawn: says to wait, and no step is taken`, [a, steps(house), drawn]); }
redrawn();
await new Promise((r) => setTimeout(r, 5));
for (const [id, want] of [['undo', '0/2'], ['redo', '1/1']]) {
  press['Edit menu'](id);
  await new Promise((r) => setTimeout(r, 5));
  ok(steps(house) === want, `Edit menu, ${id} once the wall is drawn: one step`, steps(house));
}
Object.assign(S, { reloading: true, reloadT: Date.now() });   // a reload the module did not start
ok(answer('Edit menu', 'undo') === WAIT && steps(house) === '1/1', 'Edit menu, undo while another reload runs: says to wait', steps(house));
S.reloadT -= 60000;   // it failed and never said so
press['Edit menu']('undo');
await new Promise((r) => setTimeout(r, 5));
ok(steps(house) === '0/2', 'a reload that failed does not hold Undo for ever', steps(house));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

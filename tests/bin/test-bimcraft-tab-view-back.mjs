#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-tab-view-back.mjs — a project tab comes back with the view it was left with. In a layout with view tabs (the ribbon) a tab left on
 * a floor plan came back in 3D: its view was asked for while the app was still busy bringing the tab forward, so the request was dropped, and the
 * layout starts a model's view tabs at {3D} a moment after it opens. The project tabs (model-tabs-ui.js) and BimCraft's side of the layouts
 * (workspace-bimcraft.js) are the app's own; the page, the plan pane, the 3D view and the shell's strip of view tabs are small stand-ins that keep
 * the rules of model-ui.js and app-workspace.js.
 *   node bin/test-bimcraft-tab-view-back.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-tab-view-back.mjs from the clone)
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

/* ---- the stand-in page: one element for each selector asked for ---- */
const NONE = /data-rvt|data-pb-sec|dialog/;   // no Revit file or folder on screen, no Project Browser, no dialog
class Node {
  constructor() { Object.assign(this, { dataset: {}, style: {}, options: [], files: [], hidden: false, found: new Map(), attrs: new Map(), classList: { toggle() {}, add() {}, remove() {}, contains: () => false } }); }
  querySelector(sel) { if (NONE.test(sel)) return null; if (!this.found.has(sel)) this.found.set(sel, new Node()); return this.found.get(sel); }
  querySelectorAll() { return []; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); } getAttribute(k) { return this.attrs.get(k) ?? null; } hasAttribute(k) { return this.attrs.has(k); }
  get parentElement() { return (this.up ||= new Node()); } closest() { return new Node(); } contains() { return false; } matches() { return false; }
  addEventListener() {} dispatchEvent() {} append() {} prepend() {} before() {} after() {} insertBefore() {} replaceChildren() {} remove() {} click() {}
}
globalThis.window = globalThis;
globalThis.Node = Node;
globalThis.document = { documentElement: new Node(), head: new Node(), body: new Node(), createElement: () => new Node(), createElementNS: () => new Node(), createComment: () => new Node(), querySelector: () => null, addEventListener() {} };
globalThis.addEventListener = () => {};
globalThis.MutationObserver = class { observe() {} };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem() {}, removeItem() {} } });
// a frame as in a browser: what is asked for during one runs in the next
const queue = [];
globalThis.requestAnimationFrame = (fn) => { if (queue.push(fn) === 1) setTimeout(() => { for (const f of queue.splice(0)) f(); }, 8); return 1; };
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));   // bimcraft.js

const { init } = await imp('i18n.js');
init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { t } = await imp('i18n.js');
const { mountModelTabs } = await imp('model-tabs-ui.js');
const { createBimcraftWorkspace } = await imp('workspace-bimcraft.js');

let pass = 0, fail = 0;
const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + '\n         is ' + x + '\n     wanted ' + y); } };

/* ---- the app round them (bimcraft.js, ifc-open-ui.js) ---- */
const root = new Node(), models = [], ST = { mode: 'none', editor: null, busy: false, placing: null, ifcName: '' };
const guard = async (fn) => {
  if (ST.busy) return;
  ST.busy = true;
  try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); } finally { ST.busy = false; ST.workspace?.refresh(); }
};
const vec = () => { let at = [0, 0, 0]; return { toArray: () => [...at], fromArray: (a) => { at = [...a]; } }; };
ST.viewer = {
  camera: { position: vec(), lookAt() {} }, controls: { target: vec(), update() {} }, vis: { hidden: new Set(), isolated: null, ghost: false, version: 0 },
  selection: new Set(), select() {}, allKeys: () => new Set(), applyVisibility() {}, resize() {}, render() {}, canvas: { parentElement: new Node() },
};

/* ---- the plan pane (model-ui.js, mui-layout.js, mui-levels.js, elev-edit-ui.js) ---- */
const S = { on: false, level: null, kind: 'plan', layout: 'split', tool: 'select', callout: null, data: null, wall: { reference: 'center', side: 'left', typeKey: '' } };
const pv = { cx: 0, cy: 0, scale: 1 };
let elevation = null;
const fit = () => Object.assign(pv, { cx: 0, cy: 0, scale: 1 });
const show = (on) => { S.on = on && !!ST.editor; if (!S.on) elevation = null; };
const showKind = (level, kind) => { show(true); if (S.level !== level || S.kind !== kind) elevation = null; S.level = level; S.kind = kind; fit(); };
const readLevels = () => { S.data = ST.editor ? { levels: ST.editor.levels, walls: [] } : null; if (S.data && !S.data.levels.some((l) => l.id === S.level)) S.level = S.data.levels[0].id; };
const A = {
  S, root, t, ed: () => null, kb: () => 0, pv: () => pv, units: () => 'mm', selectedKeys: () => [], setTool: (n) => { S.tool = n; }, prepareWorkspace: readLevels,
  workspaceWallControls: () => Object.fromEntries(['row', 'type', 'reference', 'side', 'shape', 'top', 'height', 'typedRow', 'typed', 'units'].map((k) => [k, new Node()])),
  ask(what, key) { if (what === 'elevationKey') return elevation; if (what === 'elevationClose') elevation = null; if (what === 'elevationOpen') { show(true); elevation = key; } return true; },
  activateWorkspaceView(level, camera = null, kind = 'plan') {
    elevation = null;
    if (level === null) { show(false); return; }
    const was = S.on && S.level === level && S.kind === kind;
    S.layout = 'plan';
    if (!was) showKind(level, kind);
    requestAnimationFrame(() => { if (!S.on || S.level !== level) return; if (camera) Object.assign(pv, camera); else if (!was) fit(); });
  },
};
ST.modelUi = {
  extend: () => A,
  viewState: () => ({ on: S.on, level: S.level, kind: S.kind, layout: S.layout, cam: S.on ? { ...pv } : null }),
  setViewState(v) { if (!v.on) { if (S.on) show(false); return; } show(true); S.layout = v.layout; showKind(v.level, v.kind); if (v.cam) requestAnimationFrame(() => this.setPlanCam(v.cam)); },
  setPlanCam(cam) { if (S.on) Object.assign(pv, cam); },
  opened() { S.level = null; S.data = null; show(false); },
};
/** The app's own Plan, Split and 3D buttons. */
const layoutButton = (how) => { if (how === '3d') { S.layout = 'split'; show(false); return; } S.layout = how; if (!S.on) { readLevels(); show(true); fit(); } };

/* ---- a layout's view tabs (app-workspace.js: goView, refreshViewtabs, refresh) ---- */
let blocks = {}, opened = [], active = null, token;
const views = { elevationViews: () => [{ key: 'elevation:south', kind: 'elevation', name: 'South elevation' }], render() {}, workspaceSettings: () => null, copies: () => [] };
const { adapter, api } = createBimcraftWorkspace({
  root, modelUi: ST.modelUi, views, commands: { ids: [], execute() {}, describe: () => ({ enabled: true, reason: '' }) }, props: new Node(), status() {}, statusEl: new Node(),
  current: () => ({ editor: ST.mode === 'ifc' ? ST.editor : null, name: ST.ifcName, busy: ST.busy || !!ST.placing, selection: [], viewer: ST.viewer, mode: ST.mode }),   // addons-wire.js
});
const ctx = { has: (b) => b in blocks, block: (b) => blocks[b] || null, open: (id) => goView(id), tool: () => new Node(), palette() {} };
const mode = () => blocks.viewtabs?.mode;
function goView(id) { if (mode() === 'open') { if (!opened.includes(id)) opened.push(id); active = id; } adapter.views.go(id, mode() || 'all', ctx); soon(); }
let asked = false;
function soon() { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; refresh(); }); }
function refresh() {
  if (mode() === 'open') {
    const now = adapter.views.token();
    if (now !== token) { token = now; opened = now ? [adapter.views.initial()] : []; active = opened[0] || null; }
    opened = opened.filter((id) => adapter.views.list().some((v) => v.id === id));
    if (active && !opened.includes(active)) active = opened[0] || null;
  }
  if (Object.keys(blocks).length) adapter.refresh(ctx);
}
api.attach({ has: ctx.has, refresh: soon, layout: 'test', view: () => adapter.views.list().find((v) => v.id === (mode() === 'open' ? active : adapter.views.current())) || null });

/* ---- the project tabs ---- */
const model = (name) => ({ name: name + '.ifc', file: { name: name + '.ifc' }, editor: { changes: [], levels: [{ id: 11, guid: 'L1', name: 'Level 1', elevation: 0 }, { id: 12, guid: 'L2', name: 'Level 2', elevation: 3000 }] }, ifc: { api: {}, close() {} } });
const bring = async (list) => {   // ifc-open-ui.js openIfc
  await frame();
  models.push(...list); ST.mode = 'ifc'; ST.active = models[0]; ST.editor = models[0].editor; ST.ifcName = models[0].name;
  ST.modelUi.opened(); ST.workspace?.opened();
};
const tabs = mountModelTabs({
  ST, root, status() {}, guard, models, frame, ui: { storeyList: new Node(), file: { accept: '.ifc' } }, unsavedIn: () => false, undoHook: () => null,
  setActive: (m) => { ST.active = m; ST.editor = m.editor; ST.ifcName = m.name; ST.workspace?.refresh(); },   // federation-ui.js
  syncVis() {}, setPressed() {}, applyColor() {}, stopPlacing() {}, afterPick() {}, openIfc: (data, file, at, { adopt }) => bring(adopt.models), open: async (file) => { models.length = 0; if (file.wait) { ST.workspace?.refresh(); return file.wait(); } return bring([file.entry]); },
});
const settled = async () => { for (let i = 0; i < 6; i++) await frame(); };
const front = async (i) => { await guard(() => tabs.switchTo(tabs.state().tabs[i].id)); await settled(); };
/** What is on screen: the strip of view tabs (the open one with a star), the plan pane, and its camera. */
const screen = () => ({ ...(mode() === 'open' ? { strip: opened.map((id) => (id === active ? '*' : '') + id).join(' ') } : {}),
  pane: !S.on ? '3D' : elevation || `${S.kind} ${S.level} ${S.layout}`, cam: S.on ? [pv.cx, pv.cy, pv.scale] : null });
/** Leaves tab 1 as it is, looks at tab 0 and comes back: `during` runs while tab 1 is coming forward. */
const awayAndBack = async (during = null) => {
  const left = screen();
  await front(0);
  const away = screen();
  const back = guard(() => tabs.switchTo(tabs.state().tabs[1].id));
  during?.();
  await back; await settled();
  return { left, away, back: screen() };
};

/* ---- every kind of layout, two models each ---- */
models.length = 0;
await guard(() => bring([model('House')]));
await guard(() => tabs.openInNewTab({ name: 'Garage.ifc', entry: model('Garage') }));
ST.workspace = api;
const enter = async (b) => { blocks = b; opened = []; active = null; token = undefined; adapter.entered(ctx); refresh(); await settled(); };
const THREE_D = { strip: '*3d:default', pane: '3D', cam: null };

await enter({ ribbon: {}, viewtabs: { mode: 'open' } });
same(screen(), THREE_D, 'view tabs: a model starts at {3D}');
goView('plan:L2'); await settled(); Object.assign(pv, { cx: 2500, cy: 1500, scale: 0.4 });
let r = await awayAndBack();
same(r.left, { strip: '3d:default *plan:L2', pane: 'plan 12 plan', cam: [2500, 1500, 0.4] }, 'view tabs: the second project tab is left on the plan of Level 2, zoomed in');
same(r.away, THREE_D, 'view tabs: the first one, left in 3D, is in 3D');
same(r.back, r.left, 'view tabs: back on the plan of Level 2, with its zoom, and its view tab is the open one');
same(api.currentView(), 'plan:L2', 'view tabs: and the next change of tab knows it');
same((await awayAndBack()).back, r.left, 'view tabs: the same a second time');

goView('plan:L1'); await settled();
r = await awayAndBack(() => goView('plan:L2'));
same(r.back.pane, 'plan 11 plan', 'view tabs: a view clicked while the tab is loading does not get in the way');
{ const { pane } = screen(); ST.busy = true; goView('plan:L2'); same(screen().pane, pane, 'view tabs: a view clicked while the app is busy is still not opened'); ST.busy = false; }

goView('rcp:L2'); await settled();
r = await awayAndBack();
same(r.back, { ...r.left, strip: '3d:default *rcp:L2' }, 'view tabs: a ceiling plan comes back');
goView('elevation:south'); await settled();
r = await awayAndBack();
same([r.left.pane, r.back.pane, r.back.strip], ['elevation:south', 'elevation:south', '3d:default *elevation:south'], 'view tabs: an elevation comes back');
layoutButton('3d');
r = await awayAndBack();
same([r.left.pane, r.back.pane], ['3D', '3D'], 'the 3D button, with an elevation the open view tab: 3D comes back');
goView('3d:default'); await settled();
r = await awayAndBack();
same(r.back, THREE_D, 'view tabs: a tab left in 3D comes back in 3D');

// the app's own Plan, Split and 3D buttons change the pane and not the open view tab
layoutButton('plan'); Object.assign(pv, { cx: 900, cy: 800, scale: 0.2 });
r = await awayAndBack();
same(r.back, { strip: '*3d:default', pane: 'plan 11 plan', cam: [900, 800, 0.2] }, 'the Plan button, with {3D} the open view tab: the plan comes back');
layoutButton('split');
same((await awayAndBack()).back.pane, 'plan 11 split', 'the Split button: plan and 3D come back side by side');
goView('plan:L2'); await settled(); layoutButton('3d');
r = await awayAndBack();
same([r.left.pane, r.back.pane], ['3D', '3D'], 'the 3D button, with a plan the open view tab: 3D comes back');

// a project tab with two models, the second one the model being edited: the layout starts its view tabs twice, once for each
models.push(model('Frame')); ST.active = models[1]; ST.editor = models[1].editor; ST.ifcName = models[1].name; ST.workspace.refresh(); await settled();
goView('plan:L2'); await settled(); Object.assign(pv, { cx: 40, cy: 30, scale: 0.6 });
r = await awayAndBack();
same([r.back, ST.ifcName], [r.left, 'Frame.ifc'], 'two models, the second being edited: its plan comes back, with its view tab the open one');
same([r.left.strip, r.left.pane], ['3d:default *plan:L2', 'plan 12 plan'], 'two models: that was the plan of Level 2');

// New tab, and Cancel in its dialog: the project tab in front goes away and comes back, whether or not the page was drawn in between
for (const [how, wait] of [['at once', () => {}], ['after a while', settled]]) {
  const was = screen();
  await guard(() => tabs.openInNewTab({ name: 'None.ifc', wait })); await settled();
  same([tabs.state().tabs.length, screen()], [2, was], 'a new tab given up ' + how + ': back on the plan');
}

await enter({ palettes: {}, viewtabs: { mode: 'all' } });   // the toolbox layout: a tab for every view, opened with the app's own buttons
showKind(12, 'plan'); S.layout = 'plan'; Object.assign(pv, { cx: 70, cy: 60, scale: 0.5 });
r = await awayAndBack();
same([r.away.pane, r.back], ['3D', { pane: 'plan 12 plan', cam: [70, 60, 0.5] }], 'a tab for every view: the plan comes back');
layoutButton('3d');
same((await awayAndBack()).back.pane, '3D', 'a tab for every view: 3D comes back as 3D');

await enter({ palettes: {} });   // no view tabs at all
showKind(12, 'plan'); S.layout = 'split'; Object.assign(pv, { cx: 5, cy: 6, scale: 0.7 });
same((await awayAndBack()).back, { pane: 'plan 12 split', cam: [5, 6, 0.7] }, 'palettes and no view tabs: plan and 3D come back side by side');

const classic = async () => { adapter.leaving(ctx); blocks = {}; adapter.left({ ...ctx, was: 'test' }); await settled(); };
await classic();   // no layout file on: the app as it is without one
showKind(12, 'plan'); S.layout = 'plan'; Object.assign(pv, { cx: 1, cy: 2, scale: 0.9 });
same((await awayAndBack()).back, { pane: 'plan 12 plan', cam: [1, 2, 0.9] }, 'the classic layout: the plan comes back');

// the layout is changed while the project tab is behind another one
const ribbon = () => enter({ ribbon: {}, viewtabs: { mode: 'open' } });
for (const [name, to] of [['a layout without view tabs', () => enter({ palettes: {} })], ['the classic layout', classic]]) {
  await ribbon(); goView('plan:L2'); await settled(); Object.assign(pv, { cx: 8, cy: 9, scale: 0.3 });
  await front(0); await to(); await front(1);
  same(screen(), { pane: 'plan 12 plan', cam: [8, 9, 0.3] }, 'left on a plan under view tabs, back in ' + name + ': on the plan');
  layoutButton('3d'); await front(0); await ribbon(); await front(1);
  same(screen(), THREE_D, 'and left in 3D there, back under view tabs: in 3D');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

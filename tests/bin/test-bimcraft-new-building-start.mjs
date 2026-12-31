#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-new-building-start.mjs — File > New building, driven as a person drives it: the dialog opened, filled in and Create pressed.
 *   - A building nobody has changed has nothing to undo. What it starts with (the two view schemes, the drawing details, the office's text
 *     sizes) is in the file and saved with it, and is no step in Changes. It still counts as unsaved: closing it asks (Help says so), and
 *     another app that asks for the building gets it as it is now, not the bytes it was opened from.
 *   - The first thing a person makes is the first step, also a whole building from numbers.
 *   - Levels takes a whole number: 2.5 is refused in words.
 * The models are real. The page is a small stand-in for the DOM with only what the dialogs use. The shell's Drawing details is its own store
 * (docinfo.js), wired as app-docinfo.js wires it. The Project browser (views-ui.js) needs a real page, so the function it runs when a new
 * file starts is taken from its source and run here.
 *
 *   node bin/test-bimcraft-new-building-start.mjs [--verbose]     (npm test; or node tests/bin/… straight from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const SHELL = fs.existsSync(MIRROR) ? path.join(ROOT, 'public_html/assets/js') : path.join(ROOT, '..', 'devshell/site/assets/js');
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);

/* ---- the stand-in page ---- */
class Node {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.attributes = new Map(); this.childNodes = []; this.parentNode = null; this.listeners = {};
    this.style = {}; this.dataset = {}; this.className = '';
    Object.assign(this, { selected: false, disabled: false, checked: false, hidden: false, open: false, returnValue: '' });
  }
  get value() {
    if (this._value !== undefined) return this._value;
    if (this.tagName === 'SELECT') { const all = this.querySelectorAll('option'), o = all.find((c) => c.selected) || all[0]; return o ? o.value : ''; }
    return this.attributes.get('value') ?? '';
  }
  set value(v) { this._value = String(v); }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  append(...kids) { for (const k of kids) { if (k instanceof Node) { k.remove(); k.parentNode = this; } this.childNodes.push(k); } }
  replaceChildren(...kids) { for (const c of this.childNodes) if (c instanceof Node) c.parentNode = null; this.childNodes = []; this.append(...kids); }
  remove() { const p = this.parentNode; if (p) p.childNodes = p.childNodes.filter((c) => c !== this); this.parentNode = null; }
  get textContent() { return this.childNodes.map((c) => (c instanceof Node ? c.textContent : String(c))).join(''); }
  set textContent(v) { this.replaceChildren(String(v)); }
  matches(sel) {
    const m = /^([a-z0-9]*)((?:\[[^\]]+\])*)$/i.exec(sel);
    if (!m || (m[1] && m[1].toUpperCase() !== this.tagName)) return false;
    return [...m[2].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, k, v]) => (k === 'value' ? this.value === v : this.attributes.has(k) && (v === undefined || this.attributes.get(k) === v)));
  }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.childNodes) if (c instanceof Node) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let n = this; n; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  select() {}
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; for (const fn of this.listeners.close || []) fn({}); }
}
const body = new Node('body');
globalThis.document = { documentElement: { lang: '', dir: '' }, body, createElement: (tag) => new Node(tag), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} };
const stored = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => { stored.set(k, String(v)); }, removeItem: (k) => { stored.delete(k); } } });
if (typeof navigator === 'undefined') globalThis.navigator = { language: 'en-US' };

(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { t } = await imp('i18n.js');
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const VS = await imp('view-schemes.js');
const SM = await imp('shell-mount.js');
const { mountMuiChanges } = await imp('mui-changes.js');
const { mountNewBuilding } = await imp('new-building-ui.js');
const { mountLibraryDrop } = await imp('library-drop-ui.js');
const { mountAnnoScale } = await imp('anno-scale-ui.js');
const { readAnnoStandard } = await imp('anno-standard.js');
const { setDefaults } = await imp('defaults-hook.js');
const { setDisplayUnits } = await imp('model-units.js');
const { createDocInfo } = await import(pathToFileURL(path.join(SHELL, 'docinfo.js')).href);
setDisplayUnits('mm');   // the same start on every machine: a metric building

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 300))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const tick = () => new Promise((r) => setTimeout(r, 0));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- the window: its events, and the shell's Drawing details as app-docinfo.js wires it ---- */
const bus = new EventTarget();
globalThis.window = globalThis;
globalThis.addEventListener = (...a) => bus.addEventListener(...a);
globalThis.removeEventListener = (...a) => bus.removeEventListener(...a);
globalThis.dispatchEvent = (e) => bus.dispatchEvent(e);
const WHO = 'A drafter';
const PERSIST_MS = 250;   // app-docinfo.js hands the details to the app this long after they change
{
  const info = createDocInfo();
  let adapter = {}, timer = null;
  info.on((why) => { if (why === 'set' || why === 'signoff' || why === 'begin') { clearTimeout(timer); timer = setTimeout(() => adapter.persist?.(info.save()), PERSIST_MS); } });
  const api = { info, attach(a = {}) { adapter = a; return info; }, load(json) { info.load(json); }, save() { if (info.empty()) return null; info.stamp(WHO); return info.save(); },
    begin() { info.begin({ by: WHO, author: WHO }); }, registerTools() {}, refresh() {} };
  window.ccDocInfo = api;
  window.addEventListener('cc-doc-new', () => api.begin());
}

/* ---- what the page hands the New building dialog (bimcraft.js), with the model in a real engine ---- */
const ST = { mode: '', ifc: null, model: null, editor: null, modelUi: null, bimShell: null, ifcName: '' };
const said = [];
const status = (m) => { said.push(String(m)); };
const S = { busy: false, reloading: false, reloadT: 0, queue: [], level: null };
const { commit } = mountMuiChanges({ S, exts: [], PR: {}, ed: () => ST.editor, kb: () => '', mergeJournals: (a) => a,
  host: { afterEdit: () => ST.bimShell.changed(), rebuild: () => tick(), status },
  drawOverlay() {}, refresh() {}, selectedKeys: () => [], renderLevels() {}, fillLevelSelect() {}, buildScene() {} });
const settle = async () => { await tick(); for (let i = 0; i < 400 && (S.busy || S.reloading || S.queue.length); i++) await sleep(25); };
ST.modelUi = { extend: () => ({ commit, S, ed: () => ST.editor }), show() {} };
ST.annoUi = mountAnnoScale(ST.modelUi);
const shell = ST.bimShell = SM.mountBimShell({ ifc: () => ST.ifc, model: () => ST.model, editor: () => ST.editor, mode: () => ST.mode, control: {}, saved: () => false, dirty: () => false,
  name: () => 'model', selection: () => [], onSelection: () => () => {}, after: () => shell.changed() });
const CLOSE = mountLibraryDrop({ ST, ui: {}, status, models: [], cur: () => null });
let template = null, large = false;   // Start from: a template file's bytes; large = a file so big that the page's panels read it a moment later
const NB = mountNewBuilding({ ST, ui: {}, status, guard: (f) => f(), open: async () => {}, openFolder: async () => {}, renderChanges: () => { if (!large) shell.changed(); }, root: new Node('div'),
  templates: { startField: async () => ({ choice: () => (template ? {} : null), row: new Node('div'), pane: new Node('div'), block() {} }), build: async () => ({ bytes: template, from: 'House' }) },
  keepEdits: async () => false,
  openIfc: async (bytes, file) => {
    ST.ifc = await loaded(bytes); ST.editor = new IfcEditor(WebIFC, ST.ifc); ST.model = { modelID: ST.editor.mid }; ST.mode = 'ifc'; ST.ifcName = file.name; ST.bytes = bytes;
    S.level = OPS.snapshotModel(ST.editor).levels[0]?.id ?? null;
    if (large) setTimeout(() => shell.changed(), 20); else shell.changed();
  } });
async function loaded(bytes) { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return eng; }

/* The Project browser's part (views-ui.js): the function it runs when a new file starts. */
const viewsStart = /addEventListener\('cc-doc-new', (\(\) => \{[\s\S]*?\r?\n {2}\})\);/.exec(fs.readFileSync(path.join(APP, 'views-ui.js'), 'utf8'))?.[1] || '() => {}';
window.addEventListener('cc-doc-new', new Function('W', 'readSchemes', 'addReadyMade', 'run', 't', 'R', 'render', 'return ' + viewsStart)(
  () => new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid), VS.readSchemes, VS.addReadyMade, commit, t, {}, () => {}));

/* ---- what a person does ---- */
const type = (dlg, sel, v) => { const n = dlg.querySelector(sel); n.value = v; for (const fn of n.listeners.input || []) fn({ target: n }); };
/** A button of the dialog's form: the form's own submit listeners, then (unless one of them stopped it) the dialog closes with the button's value. */
const press = (dlg, value) => {
  let stopped = false;
  for (const fn of dlg.querySelector('form').listeners.submit || []) fn({ submitter: { value }, preventDefault() { stopped = true; } });
  if (!stopped) { dlg.returnValue = value; dlg.close(); }
  return !stopped;
};
/** File > New building with nothing open: `fill(dlg)` types into the dialog, then Create. → { made, words: the dialog's message when it stayed open } */
async function newBuilding(fill = () => {}, wait = true) {
  ST.mode = ''; ST.ifc = ST.model = ST.editor = null; said.length = 0;
  const done = NB.askNewBuilding();
  let dlg = null;
  for (let i = 0; i < 400 && !(dlg = body.querySelector('dialog')); i++) await tick();
  if (!dlg) throw new Error('the New building dialog did not open');
  fill(dlg);
  if (!press(dlg, 'ok')) { const words = dlg.querySelector('[role="alert"]').textContent; press(dlg, 'cancel'); await done; return { made: false, words }; }
  await done;
  if (wait) await handedOver();
  return { made: ST.mode === 'ifc', words: '' };
}
/** The shell has handed its details over by now. */
const handedOver = async () => { await settle(); await sleep(PERSIST_MS + 150); await settle(); };
/** Closing: → the question's words (answered with Cancel), or '' when nothing is asked. */
async function closing() {
  const stay = CLOSE.keepEdits();
  await tick();
  const dlg = body.querySelector('dialog'), words = dlg ? dlg.querySelector('p').textContent : '';
  if (dlg) press(dlg, 'cancel');
  return (await stay) ? words : '';
}
const wall = (y = 0) => commit(OPS.drawWalls({ storey: levelsOf(ST.editor)[0].guid, segs: [{ a: [0, y], b: [4000, y] }], typeKey: 'ext-2x6' }), { label: 'Wall', verb: 'Drew' });
const undo = (ed) => { ed.undo(); shell.changed(); };
const steps = (ed) => ed.changes.map((c) => c.label);
const schemes = (ed) => VS.readSchemes(new ModelWriter(ed.W, ed.api, ed.mid));
const details = (ed) => SM.readShell(ed.api, ed.mid).docinfo;
const wallsOf = (ed) => OPS.snapshotModel(ed).walls.length;
const levelsOf = (ed) => OPS.snapshotModel(ed).levels;
const reopened = async (bytes) => new IfcEditor(WebIFC, await loaded(bytes));

await section('File > New building, Create: a building nobody has changed', async () => {
  const r = await newBuilding();
  const ed = ST.editor;
  ok(r.made && !!ed, 'Create makes the building', r.words);
  ok(ed.changes.length === 0, 'it has nothing to undo', steps(ed));
  ok(ed.unsavedSteps === 0, 'and no change counts as unsaved', ed.unsavedSteps);
  const sc = schemes(ed), di = details(ed);
  ok(sc.schemes.length === 2 && sc.offered, 'the two ready-made view schemes are in the file', sc.schemes.map((s) => s.name));
  ok(!!di && di.created > 0 && di.author === WHO, 'so are the drawing details: the day it was started and its author', di);
  const back = await reopened(ed.save());
  ok(schemes(back).schemes.length === 2 && details(back)?.created === di?.created && details(back)?.author === WHO, 'and Save as IFC writes both');
  const handed = await reopened(ed.dirty ? ed.save() : ST.bytes);   // dwg-open-ui.js handIfc; Studio and an embedding page ask `dirty` too
  ok(schemes(handed).schemes.length === 2 && details(handed)?.author === WHO, 'handed to another app before any save, it has both', { dirty: ed.dirty });
  let q = await closing();
  ok(CLOSE.unsavedIn(ed) && q.includes('New building.ifc') && !/\d/.test(q), 'it is not saved anywhere yet, so closing it asks, without a count of changes', q);

  wall();
  await settle();
  ok(ed.changes.length === 1 && wallsOf(ed) === 1, 'a wall drawn is the one step', steps(ed));
  q = await closing();
  ok(q === t('unsaved.text', { n: 1, file: 'New building.ifc' }), 'closing asks about that one change', q);
  undo(ed);
  ok(ed.changes.length === 0 && wallsOf(ed) === 0, 'Undo takes the wall away, and there is nothing more to undo', steps(ed));
  ok(schemes(ed).schemes.length === 2 && details(ed)?.created === di?.created, 'what the building started with stays in the file');

  window.ccDocInfo.info.set({ title: 'House' }, { by: WHO });   // a title typed in Drawing details
  await handedOver();
  ok(ed.changes.length === 1 && ed.changes[0].label === t('shellmount.sheet.docinfo') && details(ed)?.title === 'House', 'a title the person types in Drawing details is a step of theirs', steps(ed));
  undo(ed);
  ok(ed.changes.length === 0 && details(ed)?.title === '' && details(ed)?.created === di?.created, 'and Undo takes the title back, not the day the building was started', details(ed));
});

await section('A wall drawn at once, before the shell hands its details over', async () => {
  await newBuilding(undefined, false);
  const ed = ST.editor;
  await settle();
  wall();
  await handedOver();
  ok(ed.changes.length === 1 && ed.changes[0].label === 'Wall', 'the wall is the one step', steps(ed));
  undo(ed);
  ok(wallsOf(ed) === 0 && details(ed)?.author === WHO && schemes(ed).schemes.length === 2, 'Undo takes back the wall and nothing else', details(ed));
});

await section('New building with "Also make the walls, floors and roof"', async () => {
  const r = await newBuilding((dlg) => { dlg.querySelector('[data-gen-on]').checked = true; });
  const ed = ST.editor;
  ok(r.made && wallsOf(ed) > 0, 'Create makes the building with its walls', r.words);
  ok(ed.changes.length === 1, 'the walls, floors and roof are the one step', steps(ed));
  undo(ed);
  ok(ed.changes.length === 0 && wallsOf(ed) === 0, 'one Undo takes them away and leaves nothing to undo', steps(ed));
  ok(schemes(ed).schemes.length === 2 && details(ed)?.created > 0, 'the schemes and the drawing details stay in the file');
});

await section('New building from a template, after a file with a calc sheet of its own', async () => {
  const src = await reopened(new TextEncoder().encode(N.newBuilding({ name: 'House', levels: N.stackLevels(2, 3000, (i) => 'L' + i), fileName: 'h.ifc', now: new Date('2026-10-14T12:00:00Z') })));
  src.modelChange(VS.addReadyMade());
  src.modelChange(SM.writeShellOp({ docinfo: { format: 'cadcraft-docinfo', v: 1, title: 'House', author: 'Its maker', created: 1 } }));
  for (const big of [false, true]) {
    template = null; large = false;
    await newBuilding();
    shell.host.file.set('calcs', { sheets: [{ name: 'Mine' }] });
    ok(SM.readShell(ST.editor.api, ST.editor.mid).calcs?.sheets?.length === 1, 'the file before it holds a calc sheet');
    template = src.save(); large = big;
    await newBuilding();
    const ed = ST.editor, what = big ? 'a large template: ' : 'a small template: ';
    ok(levelsOf(ed).length === 2 && ed.changes.length === 0, what + 'opened, with nothing to undo', steps(ed));
    const di = details(ed);
    ok(di?.author === WHO && di.created > 1 && di.title === '', what + 'the details are the new building\'s, not the template\'s', di);
    ok(SM.readShell(ed.api, ed.mid).calcs === null, what + 'the calc sheet of the file before it is not in this one');
    ok(window.ccDocInfo.info.get().author === WHO, what + 'Drawing details shows the same', window.ccDocInfo.info.get());
  }
  template = null; large = false;
});

await section('The office\'s text sizes (Default Policies)', async () => {
  setDefaults({ get: (id) => (id === 'all.anno.dimension' ? 3.5 : undefined), source: () => 'policies' });
  await newBuilding();
  setDefaults(null);
  const ed = ST.editor;
  ok(readAnnoStandard(new ModelWriter(ed.W, ed.api, ed.mid)).heights.dimension === 3.5, 'the new building has them');
  ok(ed.changes.length === 0 && schemes(ed).schemes.length === 2 && details(ed)?.author === WHO, 'and nothing to undo', steps(ed));
});

await section('Levels takes a whole number', async () => {
  for (const typed of ['2.5', '0.5']) {
    const r = await newBuilding((dlg) => type(dlg, '[data-new-levels]', typed));
    ok(!r.made, 'Levels ' + typed + ' makes no building', ST.editor ? levelsOf(ST.editor).length + ' levels were made, and the page said: ' + said.join(' ') : undefined);
    ok(r.words === t('new.err.levels.whole') && /whole number/i.test(r.words), 'the dialog says in words that Levels takes a whole number', r.words);
  }
  for (const typed of ['0', '-1', '201', '']) {
    const r = await newBuilding((dlg) => type(dlg, '[data-new-levels]', typed));
    ok(!r.made && r.words === t('new.err.levels'), 'Levels ' + (typed || 'left empty') + ' is refused as it was', r.words);
  }
  for (const [typed, n] of [['1', 1], ['3.0', 3], ['12', 12]]) {
    const r = await newBuilding((dlg) => type(dlg, '[data-new-levels]', typed));
    ok(r.made && levelsOf(ST.editor).length === n, 'Levels ' + typed + ' makes ' + n, r.made ? levelsOf(ST.editor).length : r.words);
    ok(said.includes(t('new.done', { name: t('new.default.name'), n })), 'and the status line says how many', said);
  }
});

await section('The editor: what a file starts with is no step only before the first step', async () => {
  const ed = await reopened(new TextEncoder().encode(N.newBuilding({ name: 'S', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 's.ifc', now: new Date('2026-12-30T12:00:00Z') })));
  ed.modelChange(VS.addReadyMade(), { label: 'Schemes', fileStart: true });
  ok(ed.changes.length === 0 && ed.unsavedSteps === 0 && schemes(ed).schemes.length === 2, 'before any step: written, and not a step', steps(ed));
  ok(ed.dirty, 'the model is not what the file it was opened from holds');
  ed.markSaved();
  ok(!ed.dirty, 'until it is saved');
  ed.modelChange(OPS.drawWalls({ storey: levelsOf(ed)[0].guid, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: 'ext-2x6' }), { label: 'Wall' });
  ed.modelChange(SM.writeShellOp({ docinfo: { format: 'cadcraft-docinfo', v: 1, title: 'Late' } }), { label: 'Details', fileStart: true });
  ok(ed.changes.length === 2, 'after a step it is a step like any other', steps(ed));
  ed.undo();
  ed.modelChange(SM.writeShellOp({ docinfo: { format: 'cadcraft-docinfo', v: 1, title: 'Later' } }), { label: 'Details', fileStart: true });
  ed.undo(); ed.undo();
  ok(ed.changes.length === 0 && wallsOf(ed) === 0 && details(ed) === null && schemes(ed).schemes.length === 2, 'Undo to the end: the wall and the late details are gone, the start is still there');
  ed.modelChange(SM.writeShellOp({ docinfo: { format: 'cadcraft-docinfo', v: 1, title: 'Between' } }), { label: 'Details', fileStart: true });
  ok(ed.changes.length === 1, 'while there is something to redo it is a step too', steps(ed));
  ed.modelChange(VS.addReadyMade(), { label: 'Schemes' });
  ok(ed.changes.length === 2, 'a change that is not marked as the start is a step, as before', steps(ed));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-command-line-keys.mjs — Ctrl+Z and Ctrl+A in a layout with a command line (found in BimCraft 0.17, PRO-cad1 Ribbon).
 * Ctrl+Z did nothing while the text cursor was in the command line of the status strip, and in a ribbon layout Ctrl+A selected the words
 * on the page instead of the elements. While nothing is typed in the line, Undo, Redo, Save, Open and Select all act on the model, as
 * the help says; with something typed in it, and in every other box, dialog, the help panel and Settings, the keys stay the field's own.
 * No libraries: the app's two key handlers (workspace/commands.js, edit-menu-wire.js) with stand-in elements and key events.
 *   node bin/test-bimcraft-command-line-keys.mjs [--verbose]     (npm test; or node tests/bin/test-bimcraft-command-line-keys.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra))); } };
const same = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), m, got);

/* ---- stand-in elements: closest() and matches() for the selectors the two handlers ask about ---- */
/** One simple selector: a tag, [attr] or [attr="value"], with one :not(...) at its end. Anything else is an error, never a silent "no". */
function one(n, sel) {
  const not = sel.match(/:not\((.+)\)$/);
  if (not) return one(n, sel.slice(0, not.index)) && !one(n, not[1]);
  const m = sel.match(/^([a-z]*)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/i);
  if (!m || !sel) throw new Error('this test does not read the selector ' + JSON.stringify(sel));
  if (m[1] && n.tag !== m[1].toLowerCase()) return false;
  return !m[2] || (m[2] in n.attrs && (m[3] === undefined || n.attrs[m[2]] === m[3]));
}
function node(tag, attrs = {}, parent = null, value = undefined) {
  const n = { tag, attrs, parentElement: parent, value };
  n.matches = (list) => list.split(',').some((s) => one(n, s.trim()));
  n.closest = (list) => { for (let x = n; x; x = x.parentElement) if (x.matches(list)) return x; return null; };
  return n;
}
const body = node('body'), stage = node('div', { class: 'bc-stage' }, body);   // the drawing: no field has the cursor
const strip = node('footer', { 'data-ws-blk': 'statusbar' }, body);
/** The command line as the shell builds it in the status strip (app-cmdline.js dockedCommandLine). */
const line = (typed = '') => node('input', { type: 'text', 'data-ws-cmd': '' }, node('form', { role: 'search' }, strip), typed);
const dialog = node('dialog', { open: '' }, body), settings = node('div', { 'data-app-settings': '' }, body), help = node('aside', { 'data-help-panel': '' }, body);
const FIELDS = {
  'an empty box': node('input', { type: 'text' }, body, ''),
  'a box with a word in it': node('input', { type: 'text' }, body, 'Level 1'),
  'a text area': node('textarea', {}, body, ''),
  'a list': node('select', {}, body, ''),
  'editable text': node('div', { contenteditable: 'true' }, body),
  'a box in a dialog': node('input', { type: 'text' }, dialog, ''),
  'a button in a dialog': node('button', {}, dialog),
  'a box in Settings': node('input', { type: 'text' }, settings, ''),
  'the Settings panel': node('div', {}, settings),
  'the help panel': node('div', {}, help),
};
const press = (target, key, more = {}) => {
  const e = { key, target, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, ...more };
  e.preventDefault = () => { e.defaultPrevented = true; };
  return e;
};
const ctrl = (target, key, more = {}) => press(target, key, { ctrlKey: true, ...more });

console.log('== Ctrl+Z, Ctrl+Y, Ctrl+S and Ctrl+O (workspace/commands.js)');
{
  const { shortcutCommand, isTextEntry } = await imp('workspace/commands.js');
  same(shortcutCommand(ctrl(stage, 'z')), 'undo', 'Ctrl+Z in the drawing undoes');
  same(shortcutCommand(ctrl(line(), 'z')), 'undo', 'Ctrl+Z with the cursor in the empty command line undoes');
  same(shortcutCommand(press(line(), 'z', { metaKey: true })), 'undo', 'Cmd+Z there too');
  same(shortcutCommand(ctrl(line(), 'y')), 'redo', 'Ctrl+Y in the empty command line redoes');
  same(shortcutCommand(ctrl(line(), 'Z', { shiftKey: true })), 'redo', 'Ctrl+Shift+Z there too');
  same(shortcutCommand(ctrl(line(), 's')), 'save', 'Ctrl+S in the empty command line saves the model');
  same(shortcutCommand(ctrl(line(), 'o')), 'open', 'Ctrl+O in the empty command line opens a file');
  for (const key of ['z', 'y', 's', 'o']) same(shortcutCommand(ctrl(line('wal'), key)), null, 'letters typed in the command line: Ctrl+' + key.toUpperCase() + ' is the field\'s own');
  same(shortcutCommand(ctrl(line(' '), 'z')), null, 'a space typed in it counts as typed');
  for (const key of ['w', 'v', 'f', 'Escape', 'Enter']) same(shortcutCommand(press(line(), key), { live: true, wall: { placing: true } }), null, 'the plain key ' + key + ' in the command line is the line\'s, not a tool\'s');
  same(shortcutCommand(ctrl(line(), 'z', { altKey: true })), null, 'Ctrl+Alt+Z is not Undo');
  same(shortcutCommand(ctrl(line(), 'z', { defaultPrevented: true })), null, 'a key something else already took is left alone');
  for (const [name, n] of Object.entries(FIELDS)) for (const key of ['z', 'y', 's']) same(shortcutCommand(ctrl(n, key)), null, 'Ctrl+' + key.toUpperCase() + ' in ' + name + ' stays there');
  same(shortcutCommand({ target: FIELDS['an empty box'] }), null, 'a box the browser fills in by itself sends a key without a name: nothing happens');
  ok(isTextEntry(line()) && isTextEntry(line('wal')), 'the command line is still a text field for the single keys of the tools');
}

console.log('== Ctrl+A and the other Edit keys (edit-menu-wire.js)');
{
  // the handler the app puts on the document, with stand-ins for the page
  const listeners = {}, page = { dialogOpen: false };
  globalThis.document = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, querySelector: (sel) => (sel === 'dialog[open]' && page.dialogOpen ? dialog : null) };
  globalThis.window = { addEventListener() {}, getSelection: () => '' };
  const { mountEditMenuWire } = await imp('edit-menu-wire.js');
  const ran = [], ST = { mode: 'ifc', editor: {}, workspace: { active: false }, picturesUi: null };
  mountEditMenuWire({ ST, ui: { toolbar: { addEventListener() {}, querySelectorAll: () => [] }, dwg: { hidden: true }, canvasWrap: { hidden: false } }, status() {}, guard() {}, syncEdit() {},
    act: (name) => ran.push(name), currentClip: () => null, whyNot: () => '', picks: () => [7], editMenu: { contains: () => false, open: false }, NOT_BUILT: {}, root: {} });
  same((listeners.keydown || []).length, 1, 'one key handler for the Edit keys');
  /** Send a key to the page: → what ran, and whether the browser's own action (selecting the page's words) was stopped. */
  const send = (e) => { ran.length = 0; for (const fn of listeners.keydown || []) fn(e); return { ran: [...ran], stopped: e.defaultPrevented }; };
  const did = (name) => ({ ran: [name], stopped: true }), NOTHING = { ran: [], stopped: false };

  for (const [layout, active] of [['no ribbon', false], ['a ribbon', true]]) {
    ST.workspace.active = active;
    same(send(ctrl(stage, 'a')), did('select-all'), layout + ': Ctrl+A in the drawing picks every element shown, and the page\'s words are not selected');
    same(send(ctrl(line(), 'a')), did('select-all'), layout + ': Ctrl+A with the cursor in the empty command line does the same');
    same(send(press(line(), 'a', { metaKey: true })), did('select-all'), layout + ': Cmd+A there too');
    same(send(ctrl(line(), 'A')), did('select-all'), layout + ': with Caps Lock on too');
    same(send(ctrl(line('wal'), 'a')), NOTHING, layout + ': letters typed in the command line: Ctrl+A selects them, as in any box');
    same(send(press(line(), 'a')), NOTHING, layout + ': the letter A by itself is typed');
    same(send(ctrl(line(), 'a', { shiftKey: true })), NOTHING, layout + ': Ctrl+Shift+A is not Select all');
    same(send(ctrl(line(), 'a', { altKey: true })), NOTHING, layout + ': nor is Ctrl+Alt+A');
    for (const [name, n] of Object.entries(FIELDS)) same(send(ctrl(n, 'a')), NOTHING, layout + ': Ctrl+A in ' + name + ' stays there');
    for (const key of ['c', 'x', 'v', 'd']) same(send(ctrl(line(), key)), NOTHING, layout + ': Ctrl+' + key.toUpperCase() + ' in the command line stays the line\'s');
    same(send(press(line(), 'Delete')), NOTHING, layout + ': Delete in the command line stays the line\'s');
    same(send(press(stage, 'Delete')), did('delete'), layout + ': Delete in the drawing deletes the pick, as before');
    same(send({ target: FIELDS['an empty box'] }).ran, [], layout + ': a box the browser fills in by itself sends a key without a name: nothing happens');
    page.dialogOpen = true;
    same(send(ctrl(stage, 'a')), NOTHING, layout + ': with a dialog open Ctrl+A is the dialog\'s');
    same(send(ctrl(line(), 'a')), NOTHING, layout + ': also from the command line');
    page.dialogOpen = false;
  }
  // the other Edit keys in the drawing do what they did in each kind of layout
  ST.workspace.active = false;
  for (const [key, name] of [['c', 'copy'], ['x', 'cut'], ['v', 'paste'], ['d', 'duplicate'], ['y', 'redo']]) same(send(ctrl(stage, key)), did(name), 'no ribbon: Ctrl+' + key.toUpperCase() + ' in the drawing is ' + name + ', as before');
  ST.workspace.active = true;
  for (const key of ['c', 'x', 'v', 'd']) same(send(ctrl(stage, key)), NOTHING, 'a ribbon: Ctrl+' + key.toUpperCase() + ' in the drawing is left alone, as before');
  ST.editor = null;
  same(send(ctrl(stage, 'a')), NOTHING, 'no model open: Ctrl+A is left to the browser, as before');
  ST.editor = {}; ST.mode = 'dwg';
  same(send(ctrl(stage, 'a')), NOTHING, 'a 2D drawing open: Ctrl+A is left to the browser, as before');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

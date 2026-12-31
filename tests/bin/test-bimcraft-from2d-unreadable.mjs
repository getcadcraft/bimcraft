#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-unreadable.mjs — the Build 3D from a drawing dialog (mep/from2d-ui.js): once another file is chosen, the drawing
 * read before cannot be built any more. A file that cannot be read leaves nothing to build. The building is a real model; the page is a
 * small stand-in for the DOM with only what the dialog uses.
 *   node bin/test-bimcraft-from2d-unreadable.mjs     (npm test; or node tests/bin/test-bimcraft-from2d-unreadable.mjs from the clone)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);

/* ---- the stand-in page ---- */
class Node {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.attributes = new Map(); this.childNodes = []; this.parentNode = null; this.listeners = {};
    Object.assign(this, { dataset: {}, className: '', disabled: false, checked: false });
  }
  get value() { return this._value ?? this.attributes.get('value') ?? ''; }
  set value(v) { this._value = String(v); }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  append(...kids) { for (const k of kids) { if (k instanceof Node) k.parentNode = this; this.childNodes.push(k); } }
  replaceChildren(...kids) { this.childNodes = []; this.append(...kids); }
  remove() { const p = this.parentNode; if (p) p.childNodes = p.childNodes.filter((c) => c !== this); this.parentNode = null; }
  get textContent() { return this.childNodes.map((c) => (c instanceof Node ? c.textContent : String(c))).join(''); }
  set textContent(v) { this.childNodes = [String(v)]; }
  querySelectorAll(sel) {
    const attr = /^\[([\w-]+)\]$/.exec(sel)?.[1], out = [];
    const walk = (n) => { for (const c of n.childNodes) if (c instanceof Node) { if (attr ? c.attributes.has(attr) : c.tagName === sel.toUpperCase()) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  showModal() {}
  close() { for (const fn of this.listeners.close || []) fn({}); }
}
globalThis.document = { documentElement: { lang: '', dir: '' }, createElement: (tag) => new Node(tag), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} };
const fire = async (node, type) => { for (const fn of node.listeners[type] || []) await fn({}); };

const { default: EN } = await import(pathToFileURL(path.join(APP, 'lang/en.json')).href, { with: { type: 'json' } });
(await imp('i18n.js')).init({ strings: EN });
const { t } = await imp('i18n.js');
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const EQ = await imp('mep/equipment.js');
const { mountFrom2d } = await imp('mep/from2d-ui.js');

const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'D', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'd.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const levels = OPS.snapshotModel(ed).levels;
const equipment = () => EQ.readEquipment(new ModelWriter(WebIFC, ed.api, ed.mid));

const root = new Node('div');
const ui = mountFrom2d({ extend: () => ({
  t, root, units: () => 'mm', ed: () => ({ W: WebIFC, api: ed.api, mid: ed.mid }), S: { data: { levels }, level: levels[0].id },
  host: { status: () => {} }, commit: (op, { label }) => ed.modelChange(op, { label }),
}) });

const file = (name, text) => ({ name, text: async () => text });
const good = file('plan.json', JSON.stringify([{ type: 'insert', x: 0, y: 0, rot: 0, mep: { role: 'equip', uid: 'T1', eq: 'tank', p: { a: 600 }, svc: 'HF' } }]));
const one = (sel) => root.querySelector(sel);
const choose = async (f) => { const input = one('[data-f2d-file]'); input.files = [f]; await fire(input, 'change'); };
const press = async () => { const b = one('[data-f2d-build]'); if (b && !b.disabled) await fire(b, 'click'); };   // a disabled button takes no click
const nothingToBuild = async (when) => {
  await press();
  assert.equal(equipment().length, 0, when + ': Build 3D builds nothing');
  assert.equal(one('[data-f2d-build]').disabled, true, when + ': Build 3D is off');
  assert.equal(one('[data-f2d-sum]').textContent, '', when + ': the counts of the drawing before are gone');
};

for (const [bad, why] of [[file('broken.json', '{"entities": ['), t('mep.f2d.err.json')], [file('broken.dxf', 'not a drawing\nat all\n'), t('mep.f2d.err.read', { file: 'broken.dxf' })]]) {
  ui.open();
  await choose(good);
  assert.equal(one('[data-f2d-build]').disabled, false, 'a good drawing can be built');
  await choose(bad);
  assert.equal(one('[data-f2d-err]').textContent, why, bad.name + ': the reason is said');
  await nothingToBuild(bad.name);
  assert.equal(one('[data-f2d-say]').textContent, t('mep.f2d.pick'), bad.name + ': nothing is said to have been read');
}

// another file chosen while a height box holds no length: no plan can be made of it yet, and the one before must not stand in for it
ui.open();
await choose(good);
one('[data-f2d-zpipe]').value = 'abc';
await fire(one('[data-f2d-zpipe]').parentNode, 'change');   // the dialog listens on the box's label
await choose(file('other.json', await good.text()));
await nothingToBuild('a height that is no length');

// with the height put right, the file chosen last is the one built
one('[data-f2d-zpipe]').value = '300';
await fire(one('[data-f2d-zpipe]').parentNode, 'change');
assert.equal(one('[data-f2d-build]').disabled, false, 'it can be built now');
await press();
assert.equal(equipment().length, 1, 'built once');

console.log('test-bimcraft-from2d-unreadable: all checks passed');

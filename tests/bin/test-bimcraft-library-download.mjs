#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-library-download.mjs — the Library's Files… and a downloaded DWG or DXF that is itself the block (libdownload.js, library-view.js
 * readFile): with no block in it, the drawing comes in as one item, from its base point and in its own units. Drawings with blocks give what they gave.
 *
 *   node bin/test-bimcraft-library-download.mjs [--verbose]        (npm test; or node tests/bin/test-bimcraft-library-download.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const EN = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
(await imp('i18n.js')).init({ strings: EN });

let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { LibraryPanel } = await imp('library-view.js');

// drawings as the readers hand them on (libitem.js drawing model)
const line = (x1, y1, x2, y2, more = {}) => ({ type: 'LINE', layer: '0', start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, ...more });
const rect = (w, h, more) => [line(0, 0, w, 0, more), line(w, 0, w, h, more), line(w, h, 0, h, more), line(0, h, 0, 0, more)];
const drawing = (entities, { blocks = [], units = 1, base = null, layers = [] } = {}) => ({ header: { INSUNITS: units, ...(base ? { INSBASE: base } : {}) }, tables: { layers: [{ name: '0' }, ...layers] },
  blocks: [{ name: '*Model_Space', base: { x: 0, y: 0, z: 0 }, entities }, ...blocks] });
/** The panel reads one file: what it lists and what it says. */
async function read(db, name) {
  const panel = Object.assign(Object.create(LibraryPanel.prototype), { box: { querySelector: () => null }, host: { readDrawing: async () => db, status() {} } });
  await panel.readFile({ name, arrayBuffer: async () => new ArrayBuffer(16) }, { quiet: true });
  return { entries: panel.fileEntries, notes: panel.fileNotes };
}
/** The size and the lowest corner of an item's plan, in mm. */
const box = (item) => { const xs = [], ys = []; for (const e of item.plan.entities) for (const [k, v] of Object.entries(e)) { if (/^x\d?$/.test(k)) xs.push(v); if (/^y\d?$/.test(k)) ys.push(v); if (k === 'pts') for (let i = 0; i < v.length; i++) { const p = v[i]; if (Array.isArray(p)) { xs.push(p[0]); ys.push(p[1]); } else if (typeof p === 'object') { xs.push(p.x); ys.push(p.y); } } } return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), x: Math.min(...xs), y: Math.min(...ys) }; };

let r = await read(drawing(rect(30, 24)), 'RANGE-36.dxf');
ok(r.entries.length === 1 && r.entries[0].name === 'RANGE-36', 'a download that is itself the block gives one item, named after the file', JSON.stringify(r.entries.map((e) => e.name)));
let b = box(r.entries[0].item);
ok(near(b.w, 762) && near(b.h, 609.6), 'inches in the file are inches in the item (30 x 24)', JSON.stringify(b));
const got = await r.entries[0].load();
ok(got.meta.sourceFile === 'RANGE-36.dxf' && /^[0-9a-f]{64}$/.test(got.meta.sha256), 'the item says which file it came from', JSON.stringify(got.meta));
r = await read(drawing(rect(30, 24), { base: { x: 30, y: 0, z: 0 } }), 'a.dxf');
b = box(r.entries[0].item);
ok(near(b.x, -762) && near(b.y, 0), 'it is placed by the base point of the drawing', JSON.stringify(b));

r = await read(drawing([...rect(30, 24), line(0, 0, 500, 500, { layer: 'NOTES' })], { layers: [{ name: 'NOTES', off: true }] }), 'a.dxf');
ok(r.entries.length === 1 && near(box(r.entries[0].item).w, 762) && r.notes.includes(EN['lib.files.dwg.hidden']), 'what is on a layer that is off is left out, and that is said', JSON.stringify(r.notes));

const chair = { name: 'CHAIR', base: { x: 0, y: 0, z: 0 }, entities: rect(20, 20) };
const insert = { type: 'INSERT', layer: '0', block: 'CHAIR', insert: { x: 100, y: 100, z: 0 }, scale: { x: 1, y: 1, z: 1 }, rotation: 0, attribs: [] };
r = await read(drawing([insert, ...rect(300, 300)], { blocks: [chair] }), 'room.dxf');
ok(r.entries.length === 1 && r.entries[0].name === 'CHAIR' && near(box(r.entries[0].item).w, 508), 'a drawing with a block still gives the block', JSON.stringify(r.entries.map((e) => e.name)));

r = await read(drawing([]), 'empty.dxf');
ok(r.entries.length === 0 && r.notes.includes(EN['lib.files.dwg.nothing']), 'an empty drawing gives no item, and that is said', JSON.stringify(r.notes));
r = await read(drawing([{ type: '3DSOLID', layer: '0' }]), 'solid.dwg');
ok(r.entries.length === 0 && r.notes.includes(EN['lib.files.dwg.nothing']), 'so does one with only a 3D solid', JSON.stringify(r.notes));
r = await read(drawing(Array.from({ length: 50001 }, (_, i) => line(i, 0, i, 1))), 'survey.dxf');
ok(r.entries.length === 0 && r.notes.includes(EN['lib.files.dwg.toomany']), 'a drawing with too many objects for one item is refused, not cut short', JSON.stringify(r.notes.slice(0, 3)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

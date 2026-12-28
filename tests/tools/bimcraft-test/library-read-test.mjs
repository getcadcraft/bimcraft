#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** library-read-test.mjs — MW.1626: STEP, glTF and OBJ read into one Library item (bimcraft/dev/library-read.js), and Stop on the worker wrapper. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bigStep } from './library-big-step.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/bimcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const R = await import(DEV + 'library-read.js');
const A = await import(DEV + 'library-read-async.js');
const L = await import(DEV + 'libitem.js');
const { isClosed } = await import(DEV + 'ifc-place.js');
const fix = (f) => fs.readFileSync(path.join(REPO, 'fixtures/step', f));
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const range = (P, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return [lo, hi]; };

// a plate with four holes: units, base, closed after the weld, stages
const stages = [];
let r = R.readSolid(fix('plate.step'), 'step', { name: 'plate', onStage: (s, f) => stages.push([s, f]) });
let it = r.items[0];
ok(it && it.body.type === 'mesh', 'plate: a mesh item');
ok(near(it.params.width, 100) && near(it.params.depth, 60) && near(it.params.height, 10), 'plate: 100 x 60 x 10 mm ' + JSON.stringify(it.params));
ok(near(range(it.body.positions, 2)[0], 0) && near(range(it.body.positions, 1)[1], 0) && near(range(it.body.positions, 0)[0], -50), 'plate: base at z 0, back at y 0, centred');
ok(isClosed(it.body.indices), 'plate: closed after the weld');
ok(!it.source_attrs['CC-RENDER-PARTS'], 'plate: no colors in the file, none on the item');
ok(['read', 'weld', 'finish'].every((s) => stages.some((x) => x[0] === s)) && stages.some((x) => x[0] === 'read' && x[1] === 1), 'plate: stages, the face count reaches the end');
ok(L.validateItem(L.cleanItem(it), { partial: true }).errors?.length === 0 || L.validateItem(L.cleanItem(it), { partial: true }).ok, 'plate: the item validates ' + JSON.stringify(L.validateItem(L.cleanItem(it), { partial: true })).slice(0, 300));
for (const f of ['box.step', 'box-inch.step', 'rounded.step', 'sphere.step', 'torus.step', 'vase.step', 'boss.step', 'loft.step']) {
  const x = R.readSolid(fix(f), 'step', { name: f }).items[0];
  ok(x && isClosed(x.body.indices), f + ': closed');
  if (f === 'box-inch.step') ok(near(x.params.width, 50.8) && near(x.params.height, 12.7), 'inch file in mm ' + JSON.stringify(x.params));
}
// several colored solids
r = R.readSolid(fix('assembly-colored.step'), 'step', { name: 'assembly' });
it = r.items[0];
const parts = (it.source_attrs['CC-RENDER-PARTS'] || '').split(';').map((s) => s.match(/^(\d+)-(\d+) (#\w+)$/));
ok(parts.length === 2 && parts.every(Boolean) && +parts[0][1] === 0 && +parts[1][2] === it.body.indices.length / 3 - 1 && +parts[1][1] === +parts[0][2] + 1, 'colored: two ranges over every triangle ' + it.source_attrs['CC-RENDER-PARTS']);
ok(parts.map((p) => p && p[3]).sort().join() === '#1a4dcc,#cc1a1a', 'colored: red and blue');
ok(isClosed(it.body.indices) && r.notes.some((n) => /3 solids/.test(n)), 'colored: closed, note says 3 solids');
ok(near(it.params.width, 100) && near(it.params.height, 40), 'colored: size ' + JSON.stringify(it.params));
// too many colors
const many = R.colorParts(Array.from({ length: 300 }, (_, i) => i), Array.from({ length: 100 }, (_, i) => i + 1), ['', ...Array.from({ length: 100 }, (_, i) => '#' + (i + 1000).toString(16).padStart(6, '0'))]);
ok(many.parts.startsWith('0-99 #') && !many.parts.includes(';') && /too many colors/.test(many.note), 'past 64 parts: one color and a note');

// a large one: thinned, noted, closed, under the limit (the limit is lowered here: the full 200,000 is the browser test's, browser-library-step.mjs)
const big = bigStep({ stacks: 60, slices: 80 });
const full = L.LIMITS.triangles;
L.LIMITS.triangles = 3000;
r = R.readSolid(big.bytes, 'step', { name: 'ball' });
it = r.items[0];
const n = it.body.indices.length / 3;
ok(big.triangles > 3000 && n <= 3000 && n > 2500, `big: ${big.triangles} → ${n} triangles`);
ok(isClosed(it.body.indices), 'big: still closed after thinning');
ok(near(it.params.width, big.diameter, 5) && near(it.params.height, big.diameter, 5), 'big: true size ' + JSON.stringify(it.params));
ok(r.notes.some((x) => /Thinned/.test(x) && x.includes((big.triangles - n).toLocaleString('en-US'))), 'big: the note says how many were removed ' + r.notes.join(' | '));
L.LIMITS.triangles = full;
// the size of the item as JSON is checked too
const bytes8 = L.LIMITS.bytes;
L.LIMITS.bytes = 120000;
r = R.readSolid(big.bytes, 'step', { name: 'ball' });
ok(JSON.stringify(r.items[0]).length <= 120000 && r.notes.some((x) => /Thinned/.test(x)), 'over the size limit: thinned to ' + JSON.stringify(r.items[0]).length);
L.LIMITS.bytes = bytes8;
// a curved STEP over the limit is first read again coarser (the limit is lowered for the test)
const limit = L.LIMITS.triangles;
L.LIMITS.triangles = 500;
r = R.readSolid(fix('rounded.step'), 'step', { name: 'rounded' });
ok(r.items[0] && r.items[0].body.indices.length / 3 <= 500 && r.notes.some((x) => /coarsely|Thinned/.test(x)), 'rounded over a low limit: ' + r.notes.join(' | '));
ok(isClosed(r.items[0].body.indices), 'rounded over a low limit: closed');
L.LIMITS.triangles = 8;
const cube = 'v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 1\nv 1 0 1\nv 1 1 1\nv 0 1 1\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n';
r = R.readSolid(new TextEncoder().encode(cube), 'obj', { name: 'cube', units: 'm' });
ok(r.items.length === 1 && r.items[0].body.indices.length / 3 <= 8 && r.notes.some((x) => /Thinned/.test(x)), 'an OBJ over the limit is thinned, not refused: ' + r.notes.join(' | '));
L.LIMITS.triangles = limit;

// OBJ and glTF under the limit: the items of before
const same = (bytes, kind, opts) => JSON.stringify(R.readSolid(bytes, kind, opts)) === JSON.stringify(L.itemFromMesh(bytes, kind, opts));
ok(same(new TextEncoder().encode(cube), 'obj', { name: 'cube', units: 'mm' }), 'OBJ: the same item as itemFromMesh');
const tri = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), ix = new Uint16Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]);
const bin = Buffer.concat([Buffer.from(tri.buffer), Buffer.from(ix.buffer)]);
const gltf = (materials) => new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 24 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 12, type: 'SCALAR' }],
  ...(materials ? { materials } : {}), meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, ...(materials ? { material: 0 } : {}) }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }] }));
ok(same(gltf(null), 'gltf', { name: 'tet' }), 'glTF without materials: the same item as itemFromMesh');
r = R.readSolid(gltf([{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }]), 'gltf', { name: 'tet' });
ok(r.items[0].source_attrs['CC-RENDER-PARTS'] === '0-3 #ff0000', 'glTF material color: ' + r.items[0].source_attrs['CC-RENDER-PARTS']);

// refused STEP: the reader's code
try { R.readSolid(new TextEncoder().encode('hello'), 'step', {}); ok(false, 'not STEP throws'); } catch (e) { ok(e.code === 'step.err.not_step' || e.code === 'step.err.bad_file', 'not STEP: ' + e.code); }

// Stop on the wrapper: one worker, ended; nothing arrives later
let ended = 0, fake;
const make = () => (fake = { terminate() { ended++; }, postMessage() {} });
const ac = new AbortController();
const p = A.readSolidAsync(new Uint8Array(4), 'step', {}, { signal: ac.signal, makeWorker: make });
ac.abort();
await p.then(() => ok(false, 'stopped read rejects'), (e) => ok(e.stopped === true, 'stopped read rejects with stopped'));
ok(ended === 1 && fake.onmessage === null, 'the worker is ended and unheard');
const gone = new AbortController(); gone.abort();
await A.readSolidAsync(new Uint8Array(4), 'step', {}, { signal: gone.signal, makeWorker: make }).then(() => ok(false, 'no'), (e) => ok(e.stopped, 'stopped before the start'));
let onPage = 0;
const out = await A.readSolidAsync(fix('box.step'), 'step', { name: 'box' }, { onPage: () => onPage++, makeWorker: () => { throw new Error('no worker'); } });
ok(onPage === 1 && out.items.length === 1, 'no worker: read on the page');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

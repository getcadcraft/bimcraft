#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft-measure-worker.mjs` (PERF.81): what Measure needs of a large element is made in a Worker while the pointer
 * moves. The answer is the same as the one made on the page and as the code before gave; a click never waits for the Worker; and
 * where there is none, or it fails, the page makes the answer itself.
 */
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VEN = pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/three/current') + path.sep).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: ${JSON.stringify(VEN)} + 'three.module.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: ${JSON.stringify(VEN)} + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const THREE = await import('three');
const { Viewer3D } = await imp('viewer3d.js');
const M = await imp('measure.js');

let passed = 0, failed = 0;
const ok = (cond, label, detail) => { if (cond) passed++; else failed++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (cond || detail === undefined ? '' : '  -> ' + JSON.stringify(detail)?.slice(0, 300))); };
const part = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { ok(false, name + ' ran to its end', String(e?.message || e)); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sameList = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]) || x === b[i]);
const until = async (cond, ms = 20000) => { const t0 = Date.now(); while (!cond() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 5)); return cond(); };

// ---- a Worker as a browser has it, on a Node thread
const made = [];
class PageWorker {
  constructor(url) {
    this.asked = 0; this.over = false;
    this.t = new NodeWorker(`const { parentPort, workerData } = require('node:worker_threads');
      globalThis.self = globalThis; globalThis.postMessage = (m, list) => parentPort.postMessage(m, list);
      import(workerData).then(() => parentPort.on('message', (data) => globalThis.onmessage({ data })));`, { eval: true, workerData: String(url) });
    this.t.on('message', (data) => this.onmessage?.({ data }));
    this.t.on('error', (e) => this.onerror?.({ message: e.message }));
    made.push(this);
  }
  postMessage(m, list) { this.asked++; this.sent = [m.positions.length, m.indices.length]; this.t.postMessage(m, list); }
  terminate() { this.over = true; this.t.terminate(); }
}

// ---- elements: wavy and flat stretches with steps between them, every quad with corners of its own, a few slivers, repeats and triangles without area
let state = 7;
const rand = () => (state = (state * 48271) % 2147483647) / 2147483647;
function surface(n, { at = [0, 0, 0], step = 0.05, lift = 0.15 } = {}) {
  const pos = [], idx = [];
  const z = (i, j) => (i > n / 2 ? 0 : 0.1 * Math.sin(i * 0.2) * Math.cos(j * 0.3));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const up = (Math.floor(i / 13) + Math.floor(j / 17)) % 2 ? lift : 0, s = pos.length / 3;
    for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) pos.push(at[0] + a * step + (rand() < 0.1 ? 0.00002 : 0), at[1] + up + z(a, b), at[2] + b * step);
    idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    if (rand() < 0.02) idx.push(s, s + 2, s + 3);
    if (rand() < 0.02) idx.push(s, s, s + 1);
    if (rand() < 0.02) idx.push(s, s + 3, s + 2);
  }
  return { pos, idx };
}
function batchOf(parts) {   // [[key, { pos, idx }]…]
  const P = [], I = [], elems = { ids: [], t0: [], tn: [], v0: [], vn: [] }, triIds = [];
  for (const [key, { pos, idx }] of parts) {
    const v0 = P.length / 3;
    elems.ids.push(key); elems.t0.push(I.length / 3); elems.tn.push(idx.length / 3); elems.v0.push(v0); elems.vn.push(pos.length / 3);
    for (const p of pos) P.push(p);
    for (const i of idx) I.push(v0 + i);
    for (let t = 0; t < idx.length / 3; t++) triIds.push(key);
  }
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I), triIds: Uint32Array.from(triIds), elems: Object.fromEntries(Object.entries(elems).map(([k, a]) => [k, Uint32Array.from(a)])) };
}
/** The 3D view as far as Measure needs it, looking down at the middle of the elements. */
function viewOf(batches, matrix = new THREE.Matrix4()) {
  const v = Object.create(Viewer3D.prototype), camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 1000);
  camera.position.set(2.2, 6, 6.5); camera.lookAt(2.6, 0, 2.6); camera.updateMatrixWorld();
  const _meshes = batches.map((b) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.positions, 3)); g.setIndex(new THREE.BufferAttribute(b.indices, 1));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.userData = { batch: b, triIds: b.triIds, nSolid: b.triIds.length };
    m.matrixAutoUpdate = false; m.matrix.copy(matrix); m.updateMatrixWorld(true);
    return m;
  });
  return Object.assign(v, { layers: new Map(), camera, canvas: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 600 }) }, section: null, _meshes });
}
/** measureAt0 as it was before: a string for every triangle and corner, an object for every point. */
function asBefore(h, x, y) {
  const m = h.object, b = m.userData.batch, key = m.userData.triIds[h.faceIndex], run = M.runOf(b, key), I = b.indices, P = b.positions;
  const t0 = b.elems.t0[run], tn = b.elems.tn[run], w = (i) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m.matrixWorld).toArray();
  let tri = t0;
  while ([0, 1, 2].some((k) => I[tri * 3 + k] !== I[h.faceIndex * 3 + k])) tri++;
  const local = M.runEdges(P, I, t0, tn, 30), edges = [];
  for (let i = 0; i < local.length; i += 3) edges.push(...new THREE.Vector3(local[i], local[i + 1], local[i + 2]).applyMatrix4(m.matrixWorld).toArray());
  const seen = new Map();
  for (let i = 0; i < edges.length; i += 3) { const p = edges.slice(i, i + 3); seen.set(p.map((v) => Math.round(v * 1e4)).join(), p); }
  const s = M.snapTo([...seen.values()], edges, [x, y], (p) => { const q = this.project(p); return q ? [q.x, q.y] : null; });
  const reg = M.faceRegionSlow(b, run, tri);
  return { key, point: s ? s.point : h.point.toArray(), snap: s ? s.kind : 'face', face: { area: reg.area * Math.abs(m.matrixWorld.determinant()) ** (2 / 3), normal: reg.normal, tris: Float32Array.from(reg.tris.flatMap((t) => [0, 1, 2].flatMap((k) => w(I[t * 3 + k])))) } };
}
const plain = (r) => r && { ...r, face: r.face && { ...r.face, tris: [...r.face.tris] } };
const spots = [];
for (let i = 0; i < 11; i++) for (let j = 0; j < 6; j++) spots.push([60 + i * 53, 180 + j * 47]);

const BIG = 12, SMALL = 11;
const fine = surface(106), wide = surface(4, { step: 1, at: [-4.05, 0, 0] }), n0 = fine.pos.length / 3;   // the wide quads have edges long enough to be on, away from a corner
const large = batchOf([[SMALL, surface(6, { at: [5.5, 0, 0] })], [BIG, { pos: [...fine.pos, ...wide.pos], idx: [...fine.idx, ...wide.idx.map((i) => n0 + i)] }]]);
const turned = new THREE.Matrix4().makeRotationY(0.3).setPosition(0.4, 0.1, -0.2);
const fresh = (b) => ({ ...b });   // the same element with nothing kept for it yet
const mid = spots[20];

globalThis.Worker = PageWorker;
await part('a pointer moving onto a large element', async () => {
  const v = viewOf([large], turned), page = viewOf([fresh(large)], turned), before = viewOf([fresh(large)], turned);
  const [mid, next, third] = spots.filter((p) => page.measureAt(...p)?.key === BIG).slice(10);
  let calls = 0;
  const later = () => { calls++; };
  const first = v.measureAt(...mid, later);
  ok(first.snap === 'face' && first.face === null && first.key === BIG && first.point.length === 3, 'the first answer is the point on the face, without the corners and edges', plain(first));
  ok(made.length === 1 && calls === 0, 'the rest is asked of one Worker', [made.length, calls]);
  v.measureAt(...next, later); v.measureAt(...third, later);
  ok(made.length === 1 && made[0].asked === 1, 'moves in the meantime ask nothing more', [made.length, made[0]?.asked]);
  ok(same(made[0]?.sent, [large.elems.vn[1] * 3, large.elems.tn[1] * 3]) && large.elems.t0[1] > 0, 'the Worker gets the element alone', made[0]?.sent);
  ok(await until(() => calls > 0) && calls === 1, 'the view is told once that they are here', calls);
  before.measureAt0 = asBefore;
  // the lattice of points, and points beside the middles of the long edges
  const E = M.runEdges(large.positions, large.indices, large.elems.t0[1], large.elems.tn[1], 30), points = [...spots];
  for (let i = 0; i < E.length; i += 6) if (Math.hypot(E[i] - E[i + 3], E[i + 2] - E[i + 5]) > 0.5) {
    const q = v.project(new THREE.Vector3((E[i] + E[i + 3]) / 2, (E[i + 1] + E[i + 4]) / 2, (E[i + 2] + E[i + 5]) / 2).applyMatrix4(turned).toArray());
    for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) points.push([q.x + dx, q.y + dy]);
  }
  const kinds = {}, wrong = [], old = [];
  for (const p of points) {
    const a = plain(v.measureAt(...p, later)), b = plain(page.measureAt(...p));
    if (a) kinds[a.snap] = (kinds[a.snap] || 0) + 1;
    if (!same(a, b)) wrong.push(p);
    if (!same(b, plain(before.measureAt(...p)))) old.push(p);
  }
  ok(kinds.vertex > 2 && kinds.edge > 2 && kinds.face > 2, 'the points tried are corners, edges and faces', kinds);
  ok(!wrong.length, `with the Worker's tables ${points.length} points give what the page gives by itself: element, point, snap, face`, wrong);
  ok(!old.length, 'and what the code before gave', old);
  ok(made.length === 1 && made[0].asked === 1 && calls === 1, 'and nothing was asked again', [made[0].asked, calls]);
  // the element moves (exploded view, another model's place): its corners are elsewhere
  for (const x of [v, page]) { x._meshes[0].matrix.setPosition(0.9, 0, 0.1); x._meshes[0].updateMatrixWorld(true); }
  const moved = v.measureAt(...mid, later);
  ok(moved.face === null && await until(() => calls === 2), 'a large element that has moved is asked for again', [calls]);
  ok(spots.every((p) => same(plain(v.measureAt(...p, later)), plain(page.measureAt(...p)))), 'and gives what the page gives there');
  v._tables.end();
});

await part('a click, and small elements', async () => {
  const v = viewOf([fresh(large)]), page = viewOf([fresh(large)]);
  let calls = 0;
  v.measureAt(...mid, () => { calls++; });
  const click = plain(v.measureAt(...mid));
  ok(calls === 0 && click.face && same(click, plain(page.measureAt(...mid))), 'a click before the Worker has answered gets the whole answer at once', click?.snap);
  ok(await until(() => calls === 1) && same(plain(v.measureAt(...mid)), click), 'and the same after it has answered');
  const n = made.length;
  const b = batchOf([[SMALL, surface(60)]]), s = viewOf([b]), was = viewOf([fresh(b)]);
  was.measureAt0 = asBefore;
  ok(spots.every((p) => same(plain(s.measureAt(...p, () => { calls++; })), plain(was.measureAt(...p)))) && made.length === n && calls === 1, 'an element of a few thousand triangles is answered at once, as before, without a Worker', [made.length - n, calls]);
  v._tables.end();
});

await part('two large elements one after the other', async () => {
  const right = surface(106, { at: [2.7, 0, 0], step: 0.026 }), left = surface(106, { at: [0, 0, 0], step: 0.025 });
  const v = viewOf([batchOf([[1, left]]), batchOf([[2, right]])]), n = made.length, seen = [];
  const keyAt = (p) => v.measureAt(...p, () => {}).key;
  const a = spots.find((p) => v._meshes[0] && viewOf([batchOf([[1, left]])]).measureAt(...p)), b = spots.find((p) => viewOf([batchOf([[2, right]])]).measureAt(...p) && !viewOf([batchOf([[1, left]])]).measureAt(...p));
  let at = null;
  const look = (p) => { at = p; const r = v.measureAt(...p, () => { seen.push(at === b ? 'b' : 'a'); look(at); }); look.last = r; return r; };
  ok(a && b, 'a point on each');
  look(a); look(b);   // on to the second while the first is being made
  ok(await until(() => look.last.face && look.last.key === 2) && look.last.key === 2, 'the second is made after the first, for where the pointer is by then', [look.last?.key, seen]);
  ok(made.length === n + 1 && made[n].asked === 2, 'by the same Worker, one at a time', [made.length - n, made[n]?.asked]);
  ok(keyAt(a) === 1 && made[n].asked === 2, 'and the first one is kept');
  v._tables.end();
});

await part('the same element drawn anew, or in two batches', async () => {
  const roof = (h) => { const s = surface(4, { step: 1, lift: 0 }); return { pos: s.pos.map((p, i) => (i % 3 === 1 ? h : p)), idx: s.idx }; };
  const v = viewOf([batchOf([[5, roof(0)]])]);
  const c = v.project([4, 0, 4]), low = v.measureAt(c.x - 3, c.y - 3);
  ok(low.snap === 'vertex' && low.point[1] === 0, 'a corner of the element', low);
  const w = viewOf([batchOf([[5, roof(1)]])]);   // an edit: the view gets a new batch, the element keeps its number
  v._meshes = w._meshes;
  const q = v.project([4, 1, 4]), high = v.measureAt(q.x - 3, q.y - 3);
  ok(high.snap === 'vertex' && high.point[1] === 1, 'after an edit made it higher, the corner is where it is now', high);
  // two materials: two batches, one element
  const near = surface(3, { step: 1, lift: 0, at: [0, 0, 2] }), far = surface(3, { step: 1, lift: 0, at: [3.5, 0, 2] });
  const two = viewOf([batchOf([[6, near]]), batchOf([[6, far]])]);
  const p1 = two.project([0.5, 0, 2]), p2 = two.project([3.5, 0, 2]);
  two.measureAt(p1.x, p1.y + 3);
  const other = two.measureAt(p2.x + 3, p2.y + 3);
  ok(other.snap === 'vertex' && Math.abs(other.point[0] - 3.5) < 1e-3, 'the part under the pointer has its own corners, whichever part came first', other);
});

await part('without a Worker', async () => {
  const want = plain(viewOf([fresh(large)]).measureAt(...mid)), warn = console.warn;
  const said = [];
  console.warn = (...a) => said.push(a.join(' '));
  const tries = async (label, W, waits = false) => {
    globalThis.Worker = W;
    const v = viewOf([fresh(large)]), n = said.length;
    let calls = 0;
    const got = v.measureAt(...mid, () => { calls++; });
    if (waits) {
      ok(got.face === null && await until(() => calls === 1), label + ': the view is told', [calls]);
      ok(same(plain(v.measureAt(...mid, () => { calls++; })), want) && calls === 1, label + ': the page makes the whole answer', calls);
    } else ok(same(plain(got), want) && calls === 0, label + ': the page makes the whole answer at once', got.snap);
    const next = v._tables.w;
    v.measureAt(...spots[10], () => {});
    ok(!next && !v._tables.w && said.length - n <= 1, label + ': it is not tried again', said.length - n);
  };
  const quiet = class { postMessage() {} terminate() {} };
  await tries('no Worker in this browser', undefined);
  await tries('Workers forbidden', class { constructor() { throw new Error('SecurityError'); } });
  await tries('a Worker that does not load', class extends quiet { constructor() { super(); setTimeout(() => this.onerror({ message: '', preventDefault() {} }), 5); } }, true);
  await tries('a Worker that runs out of memory', class extends quiet { constructor() { super(); setTimeout(() => { this.onmessage({ data: { ready: true } }); this.onmessage({ data: { error: 'Array buffer allocation failed' } }); }, 5); } }, true);
  const wait = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => wait(f, ms > 10000 ? 20 : ms, ...a);
  await tries('a Worker that never starts', quiet, true);
  globalThis.setTimeout = wait;
  globalThis.ccMeasureWorker = false;
  await tries('Workers switched off', PageWorker);
  delete globalThis.ccMeasureWorker;
  console.warn = warn;
  globalThis.Worker = PageWorker;
});

await part('the Worker is let go', async () => {
  const wait = globalThis.setTimeout, n = made.length;
  globalThis.setTimeout = (f, ms, ...a) => wait(f, ms === 5000 ? 30 : ms, ...a);
  const v = viewOf([fresh(large)]);
  let calls = 0;
  v.measureAt(...mid, () => { calls++; });
  await until(() => calls === 1);
  ok(calls === 1 && await until(() => made[n].over), 'a while after its last element');
  globalThis.setTimeout = wait;
  v._meshes = viewOf([fresh(large)])._meshes;
  v.measureAt(...mid, () => { calls++; });
  ok(await until(() => calls === 2) && made.length === n + 2 && v.measureAt(...mid).face, 'and another is started when one is needed', [calls, made.length - n]);
  v._tables.end();
});

await part('the Measure tool looks again', async () => {
  const node = () => ({ classList: { add() {}, remove() {}, toggle() {} }, style: {}, dataset: {}, append() {}, replaceChildren() {}, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  globalThis.window = globalThis;
  globalThis.document = { createElement: node, createTextNode: node, body: node() };
  const { mountWalkMeasure } = await imp('walk-measure-ui.js');
  const asked = [];
  let here = false, drawn = null;
  const viewer = { measureAt: (x, y, later) => { asked.push([x, y, later]); return { key: 3, point: [x, 0, y], snap: here || !later ? 'vertex' : 'face', face: null }; }, project: ([x, , y]) => ({ x, y }), setMeasureOverlay: (o) => { drawn = o; } };
  const ST = { viewer, mode: 'ifc', meas: null }, um = { bar: node(), out: node(), labels: node(), copy: node() };
  const tool = mountWalkMeasure({ ST, um, ui: { canvasWrap: node(), canvas: node() }, root: node(), status() {}, setPressed() {}, stopPlacing() {}, guard: (g) => g() });
  tool.measureOn();
  viewer.measuring.move(10, 11);
  ok(typeof asked[0][2] === 'function' && drawn.hover.snap === 'face', 'a move says how to be told', drawn?.hover);
  viewer.measuring.move(20, 21);
  here = true;
  asked[0][2]?.();
  ok(asked.length === 3 && same(asked[2].slice(0, 2), [20, 21]) && drawn.hover.snap === 'vertex' && drawn.hover.point[0] === 20, 'told, it looks where the pointer is by then and shows the corner', [asked.length, drawn.hover]);
  viewer.measuring.click(20, 21);
  ok(asked[3][2] === null && same(ST.meas.a, [20, 0, 21]), 'a click does not wait to be told', ST.meas.a);
  const n = asked.length;
  tool.measureOff();
  asked[1][2]?.();
  ok(asked.length === n && drawn === null, 'after Measure was closed it does not look', asked.length - n);
  tool.measureOn();
  asked[1][2]?.();
  ok(asked.length === n && ST.meas.hover === null, 'nor for a pointer from before it was opened again', asked.length - n);
  tool.measureOff();
});

await part('the tables one by one, against the code before', async () => {
  const T = await imp('measure-tables.js');
  const cases = [
    ['wavy and flat', surface(20)],
    ['negative coordinates', surface(16, { at: [-3.1, -0.4, -7] })],
    ['survey-sized coordinates', surface(16, { at: [612345, 250, -3412345], step: 2, lift: 3 })],
    ['corners that round to -0', surface(5, { at: [-0.00004, -0.00004, -0.00004] })],
  ];
  const m = [...turned.elements];
  for (const [name, s] of cases) {
    const b = batchOf([[1, surface(5)], [2, s], [3, surface(3)]]), P = b.positions, I = b.indices, t0 = b.elems.t0[1], tn = b.elems.tn[1];
    const { lo, ...copy } = T.elementCopy(P, I, t0, tn);
    const here = T.elementTables({ positions: P, indices: I, t0, tn, matrix: m }), there = T.elementTables({ ...copy, matrix: m });
    there.lookup.lo += lo;
    const flat = (t) => [t.edges, t.points, t.lookup.head, t.lookup.next, t.faces.tv, t.faces.start, t.faces.other, t.faces.tris];
    ok(copy.positions.length === b.elems.vn[1] * 3 && lo === b.elems.v0[1] && there.lookup.lo === here.lookup.lo && flat(here).every((a, i) => sameList(a, flat(there)[i])), name + ': the element alone gives the tables it gives in its batch');
    const edges = [], seen = new Map(), local = M.runEdges(P, I, t0, tn, 30);
    for (let i = 0; i < local.length; i += 3) edges.push(...new THREE.Vector3(local[i], local[i + 1], local[i + 2]).applyMatrix4(turned).toArray());
    for (let i = 0; i < edges.length; i += 3) { const p = edges.slice(i, i + 3); seen.set(p.map((v) => Math.round(v * 1e4)).join(), p); }
    ok(edges.length > 0 && sameList([...here.edges], edges) && sameList([...here.points], [...seen.values()].flat()), `${name}: the same ${edges.length / 6} edges and ${seen.size} corners, in order`);
    const byName = new Map();
    for (let t = t0; t < t0 + tn; t++) { const k = I.slice(t * 3, t * 3 + 3).join(); if (!byName.has(k)) byName.set(k, t); }
    let off = 0;
    for (const [k, t] of byName) if (T.triangleAt(here.lookup, I, t0, ...k.split(',').map(Number)) !== t) off++;
    ok(byName.size < tn && !off && T.triangleAt(here.lookup, I, t0, 0, 1, 2) === -1 && T.triangleAt(here.lookup, I, t0, I[t0 * 3], 0, 0) === -1, name + ': the first triangle with those corners, or none', off);
    const got = fresh(b);
    M.adjacency(got, 1, there.faces);
    let bad = 0, most = 0;
    for (let t = t0; t < t0 + tn; t += 5) { const a = M.faceRegion(got, 1, t), z = M.faceRegionSlow(got, 1, t); most = Math.max(most, a.tris.length); if (!same(a, z)) bad++; }
    ok(!bad && most > 2, `${name}: the same flat faces (up to ${most} triangles)`, bad);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

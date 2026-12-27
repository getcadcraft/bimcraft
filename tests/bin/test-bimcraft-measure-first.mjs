#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-measure-first.mjs — the tables Measure builds the first time the pointer goes onto an element (PERF.81):
 * positions welded by number give what the string keys they replaced gave — the same feature edges, corners, triangle
 * under the pointer and flat face, in the same order — and a worker of the shared pool, given one element on its own,
 * sends back the same tables the page builds.
 *
 *   node bin/test-bimcraft-measure-first.mjs [--build dev|x.y] [--verbose]
 *
 * The meshes are made here: unwelded patches with seams, slivers and degenerate triangles, repeated triangles, negative
 * and survey-sized coordinates, and a second element behind the first.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const VERBOSE = process.argv.includes('--verbose');
const APP = path.join(REPO, 'public_html/assets/apps/bimcraft', arg('--build') || 'dev');
const V = await import(pathToFileURL(path.join(APP, 'ifc-vis.js')).href);
const M = await import(pathToFileURL(path.join(APP, 'measure.js')).href);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const same = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const sameRows = (a, b) => a.length === b.length && a.every((row, i) => same(row, b[i]));

// ---------------------------------------------------------------- the code before, kept as the reference
const q = (P, o) => Math.round(P[o] * 1e4) + ',' + Math.round(P[o + 1] * 1e4) + ',' + Math.round(P[o + 2] * 1e4);
function runEdgesByString(P, I, t0, tn, angle = 30, out = []) {
  const cos = Math.cos(angle * Math.PI / 180), n = [0, 0, 0], seen = new Map();
  for (let t = t0; t < t0 + tn; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    n[0] = uy * vz - uz * vy; n[1] = uz * vx - ux * vz; n[2] = ux * vy - uy * vx;
    const l = Math.hypot(n[0], n[1], n[2]);
    if (!(l > 0)) continue;
    n[0] /= l; n[1] /= l; n[2] /= l;
    const v = [a, b, c], h = v.map((o) => q(P, o));
    for (let k = 0; k < 3; k++) {
      const i0 = v[k], i1 = v[(k + 1) % 3], h0 = h[k], h1 = h[(k + 1) % 3];
      if (h0 === h1) continue;
      const key = h0 < h1 ? h0 + '|' + h1 : h1 + '|' + h0;
      const other = seen.get(key);
      if (!other) { seen.set(key, [i0, i1, n[0], n[1], n[2]]); continue; }
      seen.delete(key);
      if (other[2] * n[0] + other[3] * n[1] + other[4] * n[2] <= cos) out.push(P[i0], P[i0 + 1], P[i0 + 2], P[i1], P[i1 + 1], P[i1 + 2]);
    }
  }
  for (const [i0, i1] of seen.values()) out.push(P[i0], P[i0 + 1], P[i0 + 2], P[i1], P[i1 + 1], P[i1 + 2]);
  return out;
}
const cornersByString = (edges) => {
  const seen = new Map();
  for (let i = 0; i < edges.length; i += 3) { const p = [edges[i], edges[i + 1], edges[i + 2]]; seen.set(p.map((v) => Math.round(v * 1e4)).join(), p); }
  return [...seen.values()];
};

// ---------------------------------------------------------------- meshes
let state = 7;
const rand = () => (state = (state * 48271) % 2147483647) / 2147483647;
/** Two elements of n × n quads, each quad with corners of its own (welded only by position). */
function mesh(n, { at = [0, 0, 0], step = 0.05, rough = 0 } = {}) {
  const P = new Float32Array(2 * n * n * 4 * 3), I = [];
  let v = 0;
  for (const lift of [0, 0.5]) {
    const z = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) z.push((Math.floor(i / 4) + Math.floor(j / 4)) % 2 ? 0 : rough * Math.floor(rand() * 3));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
        const jitter = rand() < 0.1 ? 0.00002 : 0;   // inside 0.1 mm: still the same corner
        P[v * 3] = at[0] + a * step + jitter; P[v * 3 + 1] = at[1] + lift + z[a * (n + 1) + b]; P[v * 3 + 2] = at[2] + b * step; v++;
      }
      const s = v - 4;
      I.push(s, s + 1, s + 2, s, s + 2, s + 3);
      if (rand() < 0.03) I.push(s, s + 2, s + 3);   // the same triangle twice
      if (rand() < 0.03) I.push(s, s, s + 1);        // degenerate
      if (rand() < 0.02) I.push(s, s + 2, s + 1);    // the other way round: a third triangle on those edges
    }
    if (lift === 0) mesh.split = I.length / 3;
  }
  const indices = Uint32Array.from(I), split = mesh.split;
  return { positions: P, indices, elems: { ids: [11, 12], t0: [0, split], tn: [split, indices.length / 3 - split] } };
}

const cases = [
  ['flat patches', mesh(16)],
  ['a rough surface', mesh(16, { rough: 0.02 })],
  ['negative coordinates', mesh(12, { at: [-3.1, -0.4, -7], rough: 0.01 })],
  ['survey-sized coordinates', mesh(12, { at: [612345, 250, -3412345], step: 2, rough: 1 })],
  ['corners that round to −0', mesh(4, { at: [-0.00004, -0.00004, -0.00004] })],
];

for (const [name, b] of cases) {
  console.log('\n== ' + name);
  const { positions: P, indices: I, elems: E } = b;
  for (const r of [0, 1]) {
    const t0 = E.t0[r], tn = E.tn[r];
    const edges = V.runEdges(P, I, t0, tn, 30);
    ok(edges.length > 0 && same(edges, runEdgesByString(P, I, t0, tn, 30)), `element ${r}: the same ${edges.length / 6} feature edges, in order`);
    ok(sameRows(M.corners(Float64Array.from(edges)), cornersByString(edges)), `element ${r}: the same corners, in order`);
    const find = M.cornerTable(I, t0, tn);
    let wrong = 0;
    for (let t = t0; t < t0 + tn; t++) {
      let first = t0;
      while (I[first * 3] !== I[t * 3] || I[first * 3 + 1] !== I[t * 3 + 1] || I[first * 3 + 2] !== I[t * 3 + 2]) first++;
      if (find(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]) !== first) wrong++;
    }
    ok(wrong === 0 && find(I[t0 * 3], I[t0 * 3], I[t0 * 3]) === -1, `element ${r}: the first triangle with those corners, or none (${wrong} wrong)`);
    let faces = 0, differ = 0, largest = 0;
    for (let t = t0; t < t0 + tn; t += 7) {
      const got = M.faceRegion(b, r, t), want = M.faceRegionSlow(b, r, t);
      faces++;
      largest = Math.max(largest, got.tris.length);
      if (!Object.is(got.area, want.area) || !same(got.tris, want.tris) || !same(got.normal, want.normal)) differ++;
    }
    ok(differ === 0 && largest > 2, `element ${r}: ${faces} flat faces the same as before (up to ${largest} triangles)`);
  }
}

console.log('\n== one element on its own, and in a worker');
{
  const { createPool } = await import(pathToFileURL(path.join(APP, 'compute/pool.js')).href);
  const { nodeMakeWorker } = await import(pathToFileURL(path.join(REPO, 'tools/compute-test/node-pool.mjs')).href);
  const pool = createPool({ workerUrl: pathToFileURL(path.join(APP, 'compute/pool-worker.js')).href, size: 1, makeWorker: nodeMakeWorker });
  const matrix = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 5.5, 2, -3, 1];   // turned a quarter and moved
  const place = (p) => [p[2] + 5.5, p[1] + 2, -p[0] - 3];
  for (const [name, b] of cases) {
    const { positions: P, indices: I, elems: E } = b, r = 1, t0 = E.t0[r], tn = E.tn[r];
    const here = M.hoverTables({ positions: P, indices: I, matrix, t0, tn });
    const plain = V.runEdges(P, I, t0, tn, 30), placed = [];
    for (let i = 0; i < plain.length; i += 3) placed.push(...place([plain[i], plain[i + 1], plain[i + 2]]));
    const copy = M.elementCopy(P, I, t0, tn), lo = copy.lo;
    ok(lo > 0 && copy.indices.length === tn * 3 && copy.positions.length < P.length, `${name}: the copy holds only the element`);
    const there = await pool.run(pathToFileURL(path.join(APP, 'measure.js')).href, 'hoverTables', { positions: copy.positions, indices: copy.indices, matrix },
      { transfer: [copy.positions.buffer, copy.indices.buffer] });
    there.corners.lo += lo;
    ok(here.edges.length > 0 && same(here.edges, placed), `${name}: the edges are placed by the element's matrix`);
    ok(same(there.edges, here.edges) && same(there.points, here.points) && there.corners.lo === here.corners.lo
      && same(there.corners.head, here.corners.head) && same(there.corners.next, here.corners.next)
      && ['eid', 'start', 'list'].every((k) => same(there.faces[k], here.faces[k])), `${name}: the worker's tables are the page's`);
    const fresh = { ...b, positions: P.slice() };   // its own tables, so the worker's can be taken
    M.adoptFaces(fresh, r, there.faces);
    let differ = 0;
    for (let t = t0; t < t0 + tn; t += 11) {
      const got = M.faceRegion(fresh, r, t), want = M.faceRegionSlow(fresh, r, t);
      if (!Object.is(got.area, want.area) || !same(got.tris, want.tris)) differ++;
    }
    const find = M.cornerTable(I, t0, tn, there.corners), want = M.cornerTable(I, t0, tn);
    let wrong = 0;
    for (let t = t0; t < t0 + tn; t++) if (find(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]) !== want(I[t * 3], I[t * 3 + 1], I[t * 3 + 2])) wrong++;
    ok(differ === 0 && wrong === 0, `${name}: flat faces and the triangle under the pointer from the worker's tables`);
  }
  pool.close();
}

console.log('\n== weld');
{
  const P = [0, 0, 0, 1, 0, 0, 0.00001, 0, 0, 1, 0, 0, 0, 1, 0];
  const w = V.weld(P, 5);
  ok(w.count === 3 && same([...w.ids], [0, 1, 0, 1, 2]), 'one id per place, in the order first seen: ' + [...w.ids]);
  const some = V.weld(P, 3, [9, 4, 1, 0, 9], 1);
  ok(some.count === 3 && same([...some.ids], [0, 1, 2]), 'through an index, from a place in it');
  ok(V.weld(P, 0).count === 0, 'nothing to weld');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

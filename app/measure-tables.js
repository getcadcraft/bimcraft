/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-tables.js — what Measure needs of an element before it can snap to it: its feature edges and corners as placed, which
 * triangle has which corners, and which triangles share an edge (PERF.81). No DOM, no three.js. The page makes the tables for a
 * small element and for a click; for a pointer moving onto a large one they are made in a Worker (measure-worker.js), by the
 * same functions, so a measurement is the same either way.
 *
 *   elementTables({ positions, indices, t0, tn, matrix, edgesOnly }) → { edges, points, lookup, faces }   typed arrays: they move between threads
 *     edges, points      placedEdges(P, I, t0, tn, matrix): the feature edges in the world [x y z x y z …], and their corners [x y z …]
 *     lookup             lookupTable(I, t0, tn): read by triangleAt
 *     faces              edgeTable(P, I, t0, tn): read by measure.js faceRegion
 *   Triangles are counted from the element's first one.
 *
 *   const w = new TableWorker();
 *   w.ask({ positions, indices, t0, tn, matrix, edgesOnly }, take(tables), later()) → true: they are being made; `take` gets them, then
 *                                              the newest `later` is called. false: no Worker here, the page makes them itself
 */
import { runEdges, weldIds } from './ifc-vis.js';

export const LARGE = 20000;   // triangles: below this the page makes the tables within a frame or two (about 40 ms at this size)
const START_MS = 20000;       // a Worker that has not started by then is not coming (as in ifc/mesh-stream.js)
const IDLE_MS = 5000;         // the Worker is let go this long after its last element

/** The triangles on each edge (edges matched by position, 0.1 mm), filed under its lower vertex: start[v] … start[v + 1] hold (higher vertex, triangle), triangles ascending. */
export function edgeTable(P, I, t0, tn) {
  const { ids: tv, count } = weldIds(P, I, t0, tn);
  const start = new Int32Array(count + 1);
  for (let c = 0; c < tn * 3; c++) { const x = tv[c], y = tv[c - (c % 3) + (c + 1) % 3]; if (x !== y) start[(x < y ? x : y) + 1]++; }
  for (let v = 0; v < count; v++) start[v + 1] += start[v];
  const next = start.slice(0, count), other = new Int32Array(start[count]), tris = new Int32Array(start[count]);
  for (let c = 0; c < tn * 3; c++) {
    const x = tv[c], y = tv[c - (c % 3) + (c + 1) % 3];
    if (x === y) continue;
    const at = next[x < y ? x : y]++;
    other[at] = x < y ? y : x; tris[at] = (c / 3) | 0;
  }
  return { tv, start, other, tris };
}

/** The element's triangles by their first index: head[index − lo] is the first of them, next[t] the one after t, −1 the end. */
export function lookupTable(I, t0, tn) {
  let lo = Infinity, hi = -1;
  for (let t = t0; t < t0 + tn; t++) { const a = I[t * 3]; if (a < lo) lo = a; if (a > hi) hi = a; }
  if (hi < 0) lo = 0;
  const head = new Int32Array(hi - lo + 1).fill(-1), next = new Int32Array(tn);
  for (let t = tn - 1; t >= 0; t--) { const a = I[(t0 + t) * 3] - lo; next[t] = head[a]; head[a] = t; }
  return { lo, head, next };
}

/** The first of the element's triangles with these three indices, or −1 (as a triangle of the whole batch). */
export function triangleAt({ lo, head, next }, I, t0, a, b, c) {
  for (let t = head[a - lo] ?? -1; t >= 0; t = next[t]) if (I[(t0 + t) * 3 + 1] === b && I[(t0 + t) * 3 + 2] === c) return t0 + t;
  return -1;
}

/** Point (x, y, z) placed by `m` (16 numbers, column by column), written to out[at …]: three.js applyMatrix4 without an object for each point. */
function place(m, x, y, z, out, at) {
  const w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
  out[at] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w;
  out[at + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w;
  out[at + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
}

/** The triangles `tris` of a batch, placed by `m`: nine numbers each. */
export function placedTriangles(P, I, tris, m) {
  const out = new Float32Array(tris.length * 9);
  let at = 0;
  for (const t of tris) for (let k = 0; k < 3; k++, at += 3) { const v = I[t * 3 + k] * 3; place(m, P[v], P[v + 1], P[v + 2], out, at); }
  return out;
}

/** The element's feature edges placed by `m`, and their distinct corners (0.1 mm). */
export function placedEdges(P, I, t0, tn, m) {
  const local = runEdges(P, I, t0, tn, 30), edges = new Float64Array(local.length);
  for (let i = 0; i < local.length; i += 3) place(m, local[i], local[i + 1], local[i + 2], edges, i);
  const seen = new Map();
  for (let i = 0; i < edges.length; i += 3) seen.set(Math.round(edges[i] * 1e4) + ',' + Math.round(edges[i + 1] * 1e4) + ',' + Math.round(edges[i + 2] * 1e4), i);
  const points = new Float64Array(seen.size * 3);
  let n = 0;
  for (const i of seen.values()) { points[n++] = edges[i]; points[n++] = edges[i + 1]; points[n++] = edges[i + 2]; }
  return { edges, points };
}

export function elementTables({ positions: P, indices: I, t0 = 0, tn = I.length / 3, matrix, edgesOnly = false }) {
  return { ...placedEdges(P, I, t0, tn, matrix), ...(edgesOnly ? {} : { lookup: lookupTable(I, t0, tn), faces: edgeTable(P, I, t0, tn) }) };
}

/** One element of a batch by itself: its stretch of the positions, and its indices counted from the start of that stretch (`lo`). */
export function elementCopy(P, I, t0, tn) {
  let lo = Infinity, hi = -1;
  for (let i = t0 * 3, end = (t0 + tn) * 3; i < end; i++) { const v = I[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const indices = new Uint32Array(tn * 3);
  for (let i = 0; i < indices.length; i++) indices[i] = I[t0 * 3 + i] - lo;
  return { lo, positions: P.slice(lo * 3, (hi + 1) * 3), indices };
}

export class TableWorker {
  constructor() {
    this.broken = globalThis.ccMeasureWorker === false;   // window.ccMeasureWorker = false keeps the work on the page
    this.w = null;
    this.job = null;      // { take, lo } while an element is being made
    this.later = null;
    this.timer = 0;
  }

  /** One element at a time: while one is being made, another is not queued. `later` looks again, and asks for what the pointer is on by then. */
  ask({ positions, indices, t0, tn, matrix, edgesOnly = false }, take, later) {
    if (this.broken) return false;
    if (!this.job) {
      try {
        if (this.w) clearTimeout(this.timer); else this.start();
        const { lo, ...copy } = elementCopy(positions, indices, t0, tn);
        this.w.postMessage({ ...copy, matrix: [...matrix], edgesOnly }, [copy.positions.buffer, copy.indices.buffer]);
        this.job = { take, lo };
      } catch (e) { this.fail(e); return false; }   // no Worker, or no memory for the copy
    }
    this.later = later;
    return true;
  }

  start() {
    const w = this.w = new Worker(new URL('./measure-worker.js', import.meta.url), { type: 'module' });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(new Error('it did not start')), START_MS);   // i18n-ignore: for the console warning in fail()
    w.onmessage = ({ data }) => {
      clearTimeout(this.timer);
      if (data.ready) return;
      if (data.error) { this.fail(new Error(data.error)); return; }
      const { take, lo } = this.job;
      this.job = null;
      this.timer = setTimeout(() => this.end(), IDLE_MS);
      if (data.lookup) data.lookup.lo += lo;
      take(data);
      this.again();
    };
    w.onerror = (e) => { e.preventDefault?.(); this.fail(new Error(e.message || 'it failed to load')); };   // i18n-ignore: as above
  }

  again() { const f = this.later; this.later = null; f?.(); }

  end() {
    clearTimeout(this.timer);
    if (this.w) { this.w.onmessage = this.w.onerror = null; this.w.terminate(); }
    this.w = this.job = null;
  }

  /** A Worker cannot be used here: from now on the page makes the tables, beginning with the element that was asked for. */
  fail(err) {
    this.broken = true;
    console.warn('measure: corners and edges of large elements are worked out on the page:', err?.message || err);
    this.end();
    this.again();
  }
}

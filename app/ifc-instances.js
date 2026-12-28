/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-instances.js — repeated elements kept as one shape and a list of placements (model side; no DOM, no three.js).
 *
 * A repeated element's pieces go into an "instanced" batch: it reads like any other batch (positions, normals, indices,
 * triIds, elems, color, storey), but the big arrays are only made when something asks for them, and are let go again once
 * nothing holds them. The viewer (viewer-instances.js) draws such batches from the shared shapes without ever asking.
 *
 *   batch.inst = { shapes: Shape[], n, shape: Uint32Array, ids: Uint32Array (element keys), m: Float64Array(16 n) }
 *   Shape = { sid, pos, nrm, idx }          in its own frame (mesh-share.js)
 *
 * Instancing is used only when it is worth it: a shape and colour repeated at least `minCount` times and saving at least
 * `minGroup` triangles, of at least `minTris` triangles itself (many tiny instances draw slower than one merged mesh), and in all at least `minSaved` triangles saved in the model; else the model is built as before.
 * window.ccIfcInstancing = false turns it off; { minSaved, minCount, minGroup, minTris } changes the thresholds (tests).
 */
import { placeInto } from './ifc/mesh-share.js';
import { openElements } from './caps-closed.js';

export const INSTANCE_LIMITS = { minCount: 4, minGroup: 500, minSaved: 200000, minTris: 200 };

export function instanceLimits() {
  const w = typeof window !== 'undefined' ? window.ccIfcInstancing : globalThis.ccIfcInstancing;
  return w === false ? null : { ...INSTANCE_LIMITS, ...(w || {}) };
}

/** A placement the instanced draw can take: not mirrored, not flattened, and the shape near its own origin (32-bit on the card). */
function drawable(m, shape) {
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (!(det > 0)) return false;
  if (shape.far === undefined) { shape.far = false; for (let i = 0; i < shape.pos.length; i++) if (Math.abs(shape.pos[i]) > 1e6) { shape.far = true; break; } }
  return !shape.far;
}
function shapeOpen(shape) {
  if (shape.open === undefined) {
    // in the shape's own units: openElements compares corners at 0.1 mm of a metre, so file units finer than metres only make it stricter
    shape.open = openElements(shape.pos, shape.idx, new Uint32Array(shape.idx.length / 3)).size > 0;
  }
  return shape.open;
}

/**
 * records = [{ storey, space, color, id, shape, m }] in stream order → a Set of the records to draw as copies (empty: none).
 * An element of several pieces with an open one stays merged, so its section cut face is judged over all of it as before.
 */
export function planInstances(records, limits = instanceLimits()) {
  const out = new Set();
  if (!limits) return out;
  const groups = new Map();
  const pieces = new Map();
  for (const r of records) pieces.set(r.id, (pieces.get(r.id) || 0) + 1);
  const merged = new Set();
  for (const r of records) if (pieces.get(r.id) > 1 && (r.space || !drawable(r.m, r.shape) || shapeOpen(r.shape))) merged.add(r.id);
  for (const r of records) {
    if (r.space || merged.has(r.id) || !drawable(r.m, r.shape)) continue;
    const key = r.shape.sid + '|' + r.color.join(',');
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    g.push(r);
  }
  let saved = 0;
  const take = [];
  for (const g of groups.values()) {
    const s = (g.length - 1) * (g[0].shape.idx.length / 3);
    if (g.length >= limits.minCount && s >= limits.minGroup && g[0].shape.idx.length / 3 >= limits.minTris) { saved += s; take.push(g); }
  }
  if (saved < limits.minSaved) return out;
  for (const g of take) for (const r of g) out.add(r);
  return out;
}

/** An instanced batch from its list: { storey, space, color, shapes, shape: [...], ids: [...], m: [...16n], part? }. */
export function instancedBatch({ storey, space = false, color, shapes, shape, ids, m, part }) {
  const n = ids.length;
  const inst = { shapes, n, shape: Uint32Array.from(shape), ids: Uint32Array.from(ids), m: m instanceof Float64Array ? m : Float64Array.from(m) };
  // one run per element (pieces of one element follow one another)
  const E = { ids: [], t0: [], tn: [], v0: [], vn: [], i0: [], in: [] };
  let t = 0, v = 0;
  for (let i = 0; i < n; i++) {
    const s = shapes[inst.shape[i]], nt = s.idx.length / 3, nv = s.pos.length / 3, last = E.ids.length - 1;
    if (last >= 0 && E.ids[last] === inst.ids[i]) { E.tn[last] += nt; E.vn[last] += nv; E.in[last]++; }
    else { E.ids.push(inst.ids[i]); E.t0.push(t); E.tn.push(nt); E.v0.push(v); E.vn.push(nv); E.i0.push(i); E.in.push(1); }
    t += nt; v += nv;
  }
  const elems = {};
  for (const k of Object.keys(E)) elems[k] = Uint32Array.from(E[k]);
  const held = {};   // name → WeakRef: the same array while anything holds it
  const lazy = (name, make) => { let a = held[name]?.deref(); if (!a) { a = make(); held[name] = new WeakRef(a); instancedBatch.made++; } return a; };
  const nv = v, nt = t;
  const b = { storey, space, color, inst, elems, triCount: nt, vertCount: nv };
  if (part) b.part = part;
  const place = (which) => {
    const out = new Float32Array(nv * 3), other = new Float32Array(nv * 3);
    let at = 0;
    for (let i = 0; i < n; i++) { const s = shapes[inst.shape[i]]; placeInto(s.pos, s.nrm, inst.m, i * 16, which === 'positions' ? out : other, which === 'positions' ? other : out, at); at += s.pos.length / 3; }
    return out;
  };
  Object.defineProperties(b, {
    positions: { enumerable: true, get: () => lazy('positions', () => place('positions')) },
    normals: { enumerable: true, get: () => lazy('normals', () => place('normals')) },
    indices: { enumerable: true, get: () => lazy('indices', () => {
      const out = new Uint32Array(nt * 3);
      let k = 0, base = 0;
      for (let i = 0; i < n; i++) { const s = shapes[inst.shape[i]]; for (let j = 0; j < s.idx.length; j++) out[k++] = base + s.idx[j]; base += s.pos.length / 3; }
      return out;
    }) },
    triIds: { enumerable: true, get: () => lazy('triIds', () => {
      const out = new Uint32Array(nt);
      for (let r = 0; r < elems.ids.length; r++) out.fill(elems.ids[r], elems.t0[r], elems.t0[r] + elems.tn[r]);
      return out;
    }) },
  });
  return b;
}
instancedBatch.made = 0;   // arrays made on demand so far (tests: nothing should ask on open)

/** The box [min, max] of element run r of an instanced batch, without making its arrays. */
export function instRunBox(b, r, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]) {
  const I = b.inst, E = b.elems, m = I.m;
  for (let i = E.i0[r], end = E.i0[r] + E.in[r]; i < end; i++) {
    const P = I.shapes[I.shape[i]].pos, o = i * 16;
    for (let j = 0; j < P.length; j += 3) {
      const x = P[j], y = P[j + 1], z = P[j + 2];
      for (let k = 0; k < 3; k++) {
        const w = Math.fround(m[o + k] * x + m[o + 4 + k] * y + m[o + 8 + k] * z + m[o + 12 + k]);
        if (w < lo[k]) lo[k] = w; if (w > hi[k]) hi[k] = w;
      }
    }
  }
  return { lo, hi };
}

/** One element's own placed triangles as a small batch (highlight): { positions, indices }. */
export function instRunGeometry(b, r) {
  const I = b.inst, E = b.elems;
  const positions = new Float32Array(E.vn[r] * 3), indices = new Uint32Array(E.tn[r] * 3);
  let v = 0, k = 0;
  for (let i = E.i0[r], end = E.i0[r] + E.in[r]; i < end; i++) {
    const s = I.shapes[I.shape[i]];
    placeInto(s.pos, s.nrm, I.m, i * 16, positions, null, v);
    for (let j = 0; j < s.idx.length; j++) indices[k++] = v + s.idx[j];
    v += s.pos.length / 3;
  }
  return { positions, indices };
}

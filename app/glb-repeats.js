/* SPDX-License-Identifier: Apache-2.0 */
/**
 * glb-repeats.js: the repeated parts of a render scene, so glb-bim.js can write each once and place it many times (MW.1700).
 * No DOM, no three.js.
 *
 * The repeats are found in what is drawn: every element's own triangles in the scene's items (their `elems` runs, the model
 * batches' own). Two elements are copies when their pieces have the same vertices in the same order and one rigid placement
 * (turned, moved, or mirrored; never stretched) takes the one onto the other within FIT_TOL. This does not depend on the
 * on-screen instancing (ifc-instances.js: only large models, at least 4 copies of 200 triangles, no mirrored ones), so three
 * equal chairs in a small model are found too, and what is written is exactly what the view shows (hidden, painted, staged).
 *
 *   planRepeats(items) → { groups, rest }
 *     groups = [{ prims: [{ pos, nor, uv, idx }], members: [{ items: [item index per prim], matrix, mirrored }] }]
 *              pos/nor are in the part's own frame; matrix (16, column-major) places it in the scene
 *     rest   = Map(item index → the index array left to the storey × look batches) for the items that lost triangles
 */
import { planarUVs } from './render/materials.js';

export const FIT_TOL = 3e-4;      // metres: a copy's vertices lie this close to the placed shared shape
const ORTHO_TOL = 5e-3;           // how far from a rigid placement the first estimate may be before it is rejected
const MIN_BYTES = 240;            // a part smaller than this (two triangles) costs more as a node than inside its batch

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

/** Every element's pieces (one per item it has triangles in), with their vertices placed in the scene. → Map key → [piece] */
function piecesOf(items) {
  const byKey = new Map(), source = new Map();
  items.forEach((it, ii) => {
    const E = it.elems, g = it.geometry;
    if (it.lines || !E?.ids || !g) return;
    const P = g.getAttribute('position')?.array, N = g.getAttribute('normal')?.array;
    if (!P || !N) return;
    const all = g.index ? g.index.array : null, nv = P.length / 3, dr = g.drawRange || { start: 0, count: Infinity };
    const start = dr.start || 0, end = Math.min(all ? all.length : nv, start + (Number.isFinite(dr.count) ? dr.count : Infinity));
    const idx = all ? all.slice(start, end) : Uint32Array.from({ length: Math.max(0, end - start) }, (_, k) => start + k);
    const run = new Int32Array(nv).fill(-1);
    for (let r = 0; r < E.ids.length; r++) run.fill(r, E.v0[r], E.v0[r] + E.vn[r]);
    source.set(ii, { idx, run });
    const tris = new Map();
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const r = run[idx[t]];
      if (r < 0) continue;
      let a = tris.get(E.ids[r]);
      if (!a) tris.set(E.ids[r], (a = []));
      a.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    const M = it.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (const [key, list] of tris) {
      const used = [...new Set(list)].sort((a, b) => a - b), local = new Map(used.map((v, k) => [v, k]));
      const pos = new Float64Array(used.length * 3), nor = new Float64Array(used.length * 3);
      used.forEach((v, k) => {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
        for (let c = 0; c < 3; c++) pos[k * 3 + c] = M[c] * x + M[4 + c] * y + M[8 + c] * z + M[12 + c];
        const n = unit([0, 1, 2].map((c) => M[c] * nx + M[4 + c] * ny + M[8 + c] * nz));
        nor.set(n, k * 3);
      });
      const tri = Uint32Array.from(list, (v) => local.get(v));
      let h = 0x811c9dc5;
      for (const v of tri) h = Math.imul(h ^ v, 0x01000193);
      let a = byKey.get(key);
      if (!a) byKey.set(key, (a = []));
      a.push({ item: ii, key, used, pos, nor, tri, sig: used.length + ':' + tri.length + ':' + (h >>> 0), look: String(it.look || 'default') });
    }
  });
  return { byKey, source };
}

/** One element as a shape: its pieces in a fixed order, the vertices in one list. */
function unitOf(key, pieces) {
  pieces.sort((a, b) => (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : a.look < b.look ? -1 : a.look > b.look ? 1 : 0));
  const n = pieces.reduce((s, p) => s + p.pos.length, 0);
  const pos = new Float64Array(n), nor = new Float64Array(n);
  let o = 0;
  for (const p of pieces) { pos.set(p.pos, o); nor.set(p.nor, o); o += p.pos.length; }
  const c = [0, 0, 0];
  for (let i = 0; i < n; i++) c[i % 3] += pos[i] / (n / 3);
  let spread = 0;
  for (let i = 0; i < n; i += 3) spread += Math.hypot(pos[i] - c[0], pos[i + 1] - c[1], pos[i + 2] - c[2]) / (n / 3);
  return { key, pieces, pos, nor, c, spread, sig: pieces.map((p) => p.sig).join('|') };
}

/** Do the triangles' windings agree with the vertex normals (false: the engine left a mirrored element inside out)? */
function outward(u) {
  let s = 0;
  for (const p of u.pieces) for (let t = 0; t < p.tri.length; t += 3) {
    const [a, b, c] = [p.tri[t], p.tri[t + 1], p.tri[t + 2]].map((v) => at(p.pos, v));
    const n = cross(sub(b, a), sub(c, a));
    s += dot(n, at(p.nor, p.tri[t])) + dot(n, at(p.nor, p.tri[t + 1])) + dot(n, at(p.nor, p.tri[t + 2]));
  }
  return s >= 0;
}

/** The shape's own frame: the middle of its foot. Four well-spread vertices give the placement of any copy. */
function frameOf(u) {
  const n = u.pos.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = u.pos[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const origin = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  const local = new Float64Array(n * 3);
  for (let i = 0; i < n * 3; i++) local[i] = u.pos[i] - origin[i % 3];
  const best = (f) => { let i0 = 0, m = -1; for (let i = 0; i < n; i++) { const v = f(sub(at(u.pos, i), u.c), at(u.pos, i)); if (v > m) { m = v; i0 = i; } } return [i0, m]; };
  const [a] = best((d) => Math.hypot(...d));
  const A = at(u.pos, a);
  const [b] = best((d, p) => Math.hypot(...sub(p, A)));
  const ab = unit(sub(at(u.pos, b), A));
  const [c, off] = best((d, p) => Math.hypot(...cross(sub(p, A), ab)));
  const up = unit(cross(ab, sub(at(u.pos, c), A)));
  const [d, height] = best((v, p) => Math.abs(dot(sub(p, A), up)));
  if (off < 1e-5) return null;   // every vertex on one line: nothing to place
  return { origin, local, a, b, c, d: height > 1e-3 ? d : -1 };
}

/** The inverse of a 3×3 given as three columns. */
function inverse(x, y, z) {
  const det = dot(x, cross(y, z));
  if (Math.abs(det) < 1e-12) return null;
  return [cross(y, z), cross(z, x), cross(x, y)].map((r) => r.map((v) => v / det));   // rows
}

/** The rigid placement taking the rep's own frame onto unit u, or null. → { m: 16 column-major, det: ±1 } */
function fit(rep, u) {
  const F = rep.frame, L = F.local;
  const tries = F.d < 0 ? [1, -1] : [0];
  for (const side of tries) {
    const edges = (P) => {
      const a = at(P, F.a), x = sub(at(P, F.b), a), y = sub(at(P, F.c), a);
      return [x, y, side ? unit(cross(x, y)).map((v) => v * side) : sub(at(P, F.d), a)];
    };
    const p = edges(L), q = edges(u.pos);
    if (side) p[2] = unit(cross(p[0], p[1]));
    const inv = inverse(...p);
    if (!inv) continue;
    // A = Q · P⁻¹, as columns
    const col = [0, 1, 2].map((j) => [0, 1, 2].map((i) => q[0][i] * inv[0][j] + q[1][i] * inv[1][j] + q[2][i] * inv[2][j]));
    let off = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) off = Math.max(off, Math.abs(dot(col[i], col[j]) - (i === j ? 1 : 0)));
    if (off > ORTHO_TOL) continue;
    const x = unit(col[0]), y = unit(sub(col[1], x.map((v) => v * dot(x, col[1])))), det = Math.sign(dot(cross(col[0], col[1]), col[2])) || 1;
    const z = cross(x, y).map((v) => v * det);
    const turn = (v) => [0, 1, 2].map((i) => x[i] * v[0] + y[i] * v[1] + z[i] * v[2]);
    const n = L.length / 3, t = [0, 0, 0];
    for (let i = 0; i < n; i++) { const w = turn(at(L, i)); for (let k = 0; k < 3; k++) t[k] += (u.pos[i * 3 + k] - w[k]) / n; }
    let good = true;
    for (let i = 0; i < n && good; i++) {
      const w = turn(at(L, i));
      if (Math.hypot(w[0] + t[0] - u.pos[i * 3], w[1] + t[1] - u.pos[i * 3 + 1], w[2] + t[2] - u.pos[i * 3 + 2]) > FIT_TOL) good = false;
      else if (Math.hypot(...sub(turn(at(rep.nor, i)), at(u.nor, i))) > 0.05) good = false;
    }
    if (!good) continue;
    const r = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
    return { det, m: [r(x[0]), r(x[1]), r(x[2]), 0, r(y[0]), r(y[1]), r(y[2]), 0, r(z[0]), r(z[1]), r(z[2]), 0, r(t[0]), r(t[1]), r(t[2]), 1] };
  }
  return null;
}

export function planRepeats(items) {
  const { byKey, source } = piecesOf(items);
  const buckets = new Map();
  for (const [key, pieces] of byKey) {
    const u = unitOf(key, pieces);
    if (u.pos.length / 3 * 24 + u.pieces.reduce((s, p) => s + p.tri.length * 4, 0) < MIN_BYTES) continue;
    let list = buckets.get(u.sig);
    if (!list) buckets.set(u.sig, (list = []));
    let found = false;
    for (const g of list) {
      if (Math.abs(g.rep.spread - u.spread) > 1e-3) continue;
      const f = fit(g.rep, u);
      if (f) { g.units.push({ u, f }); found = true; break; }
    }
    if (found) continue;
    u.frame = frameOf(u);
    if (!u.frame) continue;
    const f = fit(u, u);
    if (f) list.push({ rep: u, units: [{ u, f }] });
  }
  const groups = [], taken = new Map();
  for (const list of buckets.values()) for (const g of list) {
    if (g.units.length < 2) continue;
    let { rep, units } = g;
    // the shared shape is taken from a copy that is the right way out, when one is
    if (!outward(rep)) {
      const other = units.find((x) => outward(x.u));
      if (other) {
        other.u.frame = frameOf(other.u);
        const again = units.map((x) => ({ u: x.u, f: fit(other.u, x.u) }));
        if (again.every((x) => x.f)) { rep = other.u; units = again; }
      }
    }
    const flip = !outward(rep);
    let o = 0;
    const prims = rep.pieces.map((p) => {
      const nv = p.pos.length / 3;
      const pos = Float32Array.from(rep.frame.local.subarray(o * 3, (o + nv) * 3)), nor = Float32Array.from(p.nor);
      const idx = Uint32Array.from(p.tri);
      if (flip) for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
      o += nv;
      return { pos, nor, idx, uv: planarUVs(Float32Array.from(p.pos), nor, [0, 1, 0]) };
    });
    groups.push({ prims, members: units.map(({ u, f }) => ({ items: u.pieces.map((p) => p.item), looks: u.pieces.map((p) => p.look), matrix: f.m, mirrored: f.det < 0, key: u.key })) });
    for (const { u } of units) for (const p of u.pieces) {
      let s = taken.get(p.item);
      if (!s) taken.set(p.item, (s = new Set()));
      for (const v of p.used) s.add(v);
    }
  }
  const rest = new Map();
  for (const [ii, s] of taken) {
    const { idx } = source.get(ii), left = [];
    for (let t = 0; t + 2 < idx.length; t += 3) if (!s.has(idx[t])) left.push(idx[t], idx[t + 1], idx[t + 2]);
    rest.set(ii, Uint32Array.from(left));
  }
  return { groups, rest };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stands-on.js — a component that stands on the face it is placed on (0.14 MW.518). DOM-free: tools/modelcraft-test/test-stands-on.mjs runs it.
 *
 * A component definition may carry `stands = {on, back, fit, margin}`:
 *   on      'any' (every face) | 'upright' (faces within 0.5° of vertical) | 'level' (faces within 0.5° of level); no setting = as before
 *   back    which of the component's own sides lies on the face: 'z' (its bottom, blue down, the origin plane side), 'y' or 'x'
 *           (the side at the low end of that axis). The opposite side faces out.
 *   fit     a component made to stretch (dynamic.js) takes the size of the flat face it is placed on
 *   margin  kept free on every side when it fits (model units, >= 0)
 * Tolerances: a face counts as upright when |n · up| <= sin 0.5° (about 0.0087) and as level when |n · up| >= cos 0.5°; the frame is
 * built in 64-bit and its back axis equals the face normal to 1e-9 (the test checks it).
 * All vectors are in one space (the caller moves the face into the space the copy is placed in). Matrices are column-major, as vec.js.
 */
import { add, sub, mul, dot, cross, len, norm } from './vec.js';

export const STAND_ON = ['any', 'upright', 'level'];
export const STAND_BACK = ['z', 'y', 'x'];
const AX = { x: 0, y: 1, z: 2 };
/** 0.5° in radians: how far from vertical or level a face may be and still count as upright or level. */
export const FACE_TOL = (0.5 * Math.PI) / 180;
const SIN_TOL = Math.sin(FACE_TOL), COS_TOL = Math.cos(FACE_TOL);
const FLAT = 1e-6;   // the up direction's part in the face smaller than this: the face is level for working out the turn

/** An untrusted setting made into a clean one, or null (no setting). */
export function cleanStands(j) {
  if (!j || typeof j !== 'object' || !STAND_ON.includes(j.on)) return null;
  const back = STAND_BACK.includes(j.back) ? j.back : 'z';
  const margin = Number.isFinite(j.margin) && j.margin >= 0 && j.margin < 1e9 ? j.margin : 0;
  return { on: j.on, back, fit: j.fit === true, margin };
}
/** The setting a definition works by: a stretched copy follows its original. → clean setting or null. */
export function standsOf(model, def) {
  if (!def) return null;
  const src = def.dyn ? model.def(def.dyn.src) || def : def;
  return cleanStands(src.stands);
}
/** May a component with `on` stand on a face with normal n (up = the model's blue)? */
export function faceOk(on, n, up) {
  const c = Math.abs(dot(norm(n), norm(up)));
  if (on === 'upright') return c <= SIN_TOL;
  if (on === 'level') return c >= COS_TOL;
  return on === 'any';
}
const parity = (a, b, c) => ((b - a + 3) % 3 === 1 && (c - b + 3) % 3 === 1 ? 1 : -1);   // +1 when (a, b, c) is a cyclic turn of (x, y, z)

/**
 * The frame of the standing component: its back axis along n, its up axis (z, or y when the back is z) as near `up` as the face
 * allows, on a level face its side axis along `side` (the model's red). → {cols: [cx, cy, cz] unit vectors, up: the axis index
 * that follows up, level} — right-handed (cx × cy = cz).
 */
export function frameOn(n, up, back, side) {
  const a = AX[back], b = back === 'z' ? 1 : 2, c = 3 - a - b;
  const N = norm(n);
  const u = sub(up, mul(N, dot(N, up)));
  const cols = [null, null, null];
  cols[a] = N;
  const s = parity(a, b, c);   // col_c = s * (col_a x col_b)
  let level = len(u) < FLAT;
  if (!level) {
    cols[b] = norm(u);
    cols[c] = mul(cross(cols[a], cols[b]), s);
  } else {
    let r = sub(side, mul(N, dot(N, side)));
    if (len(r) < FLAT) r = sub([0, 1, 0], mul(N, N[1]));
    cols[c] = norm(r);
    cols[b] = mul(cross(cols[c], cols[a]), s);
  }
  return { cols, a, b, c, level };
}

/**
 * The placement of a component whose box is `box` ({min, max} in its own coordinates) standing on a face with normal n at point hit:
 * its back side's middle on `hit`. n must face the viewer; the caller flips it. → 16 numbers.
 */
export function standMatrix(box, st, n, up, side, hit) {
  const f = frameOn(n, up, st.back, side);
  const anchor = [0, 1, 2].map((k) => (k === f.a ? box.min[k] : (box.min[k] + box.max[k]) / 2));
  let t = hit.slice();
  for (let k = 0; k < 3; k++) t = sub(t, mul(f.cols[k], anchor[k]));
  const [x, y, z] = f.cols;
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1];
}

/**
 * The largest axis-aligned rectangle (in the face's plane, along unit directions U and V) that contains the point `hit` and lies
 * inside the face, from the face's triangles (holes are left out of the triangles, so they stay out of the rectangle).
 * → {u0, u1, v0, v1, centre: 3D point, exact: true when the face is that rectangle}. A face of more than 400 triangles gives its
 * bounding rectangle (exact false, approx true).
 */
export function faceRect(tris, hit, U, V) {
  const P = tris.map((t) => t.map((p) => [dot(p, U), dot(p, V)]));
  const origin = hit, hu = dot(hit, U), hv = dot(hit, V);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, area = 0;
  for (const t of P) {
    for (const [u, v] of t) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    area += Math.abs(tri2(t));
  }
  const full = (u1 - u0) * (v1 - v0);
  const tol = 1e-9 * Math.max(1, full);
  let best = { u0, u1, v0, v1, exact: true };
  if (Math.abs(full - area) > tol) {
    best = null;
    if (P.length <= 400) {
      const us = new Set(), vs = new Set();
      for (const t of P) for (const [u, v] of t) { us.add(u); vs.add(v); }
      const Us = [...us].sort((p, q) => p - q), Vs = [...vs].sort((p, q) => p - q);
      if (Us.length <= 40 && Vs.length <= 40) {
        let top = 0;
        const L = (arr, x) => arr.filter((w) => w <= x + 1e-12), R = (arr, x) => arr.filter((w) => w >= x - 1e-12);
        for (const a of L(Us, hu)) for (const b of R(Us, hu)) for (const c of L(Vs, hv)) for (const d of R(Vs, hv)) {
          const A = (b - a) * (d - c);
          if (A <= top + 1e-15) continue;
          let inside = 0;
          for (const t of P) inside += clipArea(t, a, b, c, d);
          if (Math.abs(inside - A) <= 1e-9 * Math.max(1, A)) { top = A; best = { u0: a, u1: b, v0: c, v1: d, exact: false }; }
        }
      }
    }
    if (!best) best = { u0, u1, v0, v1, exact: false, approx: true };
  }
  // the point of the plane at (u, v): the hit moved along U and V
  const centre = add(origin, add(mul(U, (best.u0 + best.u1) / 2 - hu), mul(V, (best.v0 + best.v1) / 2 - hv)));
  return { ...best, centre };
}
const tri2 = (t) => ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
/** Area of triangle t (2D points) inside the rectangle [a, b] x [c, d] (Sutherland-Hodgman against the four sides). */
function clipArea(t, a, b, c, d) {
  let poly = t;
  const cut = (inside, meet) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], ip = inside(p), iq = inside(q);
      if (ip) out.push(p);
      if (ip !== iq) out.push(meet(p, q));
    }
    poly = out;
  };
  cut((p) => p[0] >= a, (p, q) => [a, p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0])]);
  if (poly.length) cut((p) => p[0] <= b, (p, q) => [b, p[1] + ((q[1] - p[1]) * (b - p[0])) / (q[0] - p[0])]);
  if (poly.length) cut((p) => p[1] >= c, (p, q) => [p[0] + ((q[0] - p[0]) * (c - p[1])) / (q[1] - p[1]), c]);
  if (poly.length) cut((p) => p[1] <= d, (p, q) => [p[0] + ((q[0] - p[0]) * (d - p[1])) / (q[1] - p[1]), d]);
  let s = 0;
  for (let i = 1; i + 1 < poly.length; i++) s += tri2([poly[0], poly[i], poly[i + 1]]);
  return Math.abs(s);
}

/**
 * The size [x, y, z] (the component's own axes) a fitting component takes on a face: along its two in-plane axes the face's
 * rectangle less the margin on each side; along its back axis the size it has. → {size, rect, centre} or null when the margins
 * leave nothing (the face is too small).
 */
export function fitSize(box, st, f, tris, hit) {
  const own = [0, 1, 2].map((k) => box.max[k] - box.min[k]);
  const r = faceRect(tris, hit, f.cols[f.b], f.cols[f.c]);   // along the component's b and c axes
  const m = st.margin || 0;
  const wb = r.u1 - r.u0 - 2 * m, wc = r.v1 - r.v0 - 2 * m;
  if (!(wb > 1e-9) || !(wc > 1e-9)) return null;
  const size = own.slice();
  size[f.b] = wb; size[f.c] = wc;
  return { size, rect: r, centre: r.centre };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * Section box (0.14 MW.317): one six-sided box that cuts the model, kept in the file and with each scene.
 *
 *   box = { on, min:[x,y,z], max:[x,y,z], turn }   an axis-aligned box in a frame turned about the vertical (z) by `turn`
 *                                                  radians through the origin; it keeps what lies INSIDE.
 * Faces are numbered 0 = -x, 1 = +x, 2 = -y, 3 = +y, 4 = -z (bottom), 5 = +z (top), in the turned frame.
 * Pure functions on plain data: no three.js, no model.
 */

/** The smallest gap two opposite faces keep (a face stops this far before the other). */
export const MIN_GAP = 1e-3;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pt = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => fin(v) && Math.abs(v) < 1e9);

/** A box from a file or a scene, every field checked; null when it is not one. */
export function cleanBox(b) {
  if (!b || typeof b !== 'object' || !pt(b.min) || !pt(b.max)) return null;
  const min = b.min.slice(), max = b.max.slice();
  for (let i = 0; i < 3; i++) if (!(max[i] - min[i] >= MIN_GAP)) return null;
  const turn = fin(b.turn) ? ((b.turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) : 0;
  return { on: b.on !== false, min, max, turn };
}
export function copyBox(b) { return b ? { on: b.on !== false, min: b.min.slice(), max: b.max.slice(), turn: b.turn || 0 } : null; }
export function sameBox(a, b) {
  if (!a || !b) return !a && !b;
  return a.on === b.on && a.turn === b.turn && a.min.every((v, i) => v === b.min[i]) && a.max.every((v, i) => v === b.max[i]);
}

/** World point → the box's own frame (turned back by `turn` about z). */
export function toLocal(b, p) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn);
  return [c * p[0] + s * p[1], -s * p[0] + c * p[1], p[2]];
}
export function toWorld(b, q) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn);
  return [c * q[0] - s * q[1], s * q[0] + c * q[1], q[2]];
}
/** Is world point p inside (or on, within eps) the box? */
export function boxContains(b, p, eps = 1e-9) {
  const q = toLocal(b, p);
  for (let i = 0; i < 3; i++) if (q[i] < b.min[i] - eps || q[i] > b.max[i] + eps) return false;
  return true;
}
/** The six faces as {n: outward unit normal (world), d: plane offset (n·x = d), axis, side}. */
export function boxFaces(b) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn);
  const ax = [[c, s, 0], [-s, c, 0], [0, 0, 1]];
  const out = [];
  for (let f = 0; f < 6; f++) {
    const axis = f >> 1, hi = f & 1, sg = hi ? 1 : -1, v = hi ? b.max[axis] : b.min[axis];
    out.push({ n: ax[axis].map((x) => x * sg), d: v * sg, axis, side: hi });
  }
  return out;
}
/** The six clip planes for three.js (keeps n·x + c >= 0): {n: inward normal, c}. */
export function clipPlanes(b) { return boxFaces(b).map((f) => ({ n: f.n.map((x) => -x), c: f.d })); }
/** The face's centre in world space. */
export function faceCentre(b, f) {
  const axis = f >> 1, q = b.min.map((v, i) => (v + b.max[i]) / 2);
  q[axis] = f & 1 ? b.max[axis] : b.min[axis];
  return toWorld(b, q);
}
/** The eight corners in world space. */
export function boxCorners(b) {
  const out = [];
  for (let i = 0; i < 8; i++) out.push(toWorld(b, [i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]]));
  return out;
}
/** Move face f to local coordinate v; it stops MIN_GAP short of the opposite face. Returns a new box. */
export function setFace(b, f, v) {
  const axis = f >> 1, hi = f & 1, r = copyBox(b);
  if (!fin(v)) return r;
  if (hi) r.max[axis] = Math.max(v, r.min[axis] + MIN_GAP); else r.min[axis] = Math.min(v, r.max[axis] - MIN_GAP);
  return r;
}
/** The face's position along its own axis (local coordinate). */
export function faceValue(b, f) { return f & 1 ? b.max[f >> 1] : b.min[f >> 1]; }
/** Drag face f by `delta` along its outward normal. */
export function dragFace(b, f, delta) { return setFace(b, f, faceValue(b, f) + ((f & 1) ? delta : -delta)); }
/** Turn the box about the vertical to `turn` radians, keeping its centre where it is. */
export function turnBox(b, turn) {
  const r = copyBox(b), cen = toWorld(b, b.min.map((v, i) => (v + b.max[i]) / 2));
  r.turn = ((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const q = toLocal(r, cen), h = b.min.map((v, i) => (b.max[i] - v) / 2);
  for (let i = 0; i < 3; i++) { r.min[i] = q[i] - h[i]; r.max[i] = q[i] + h[i]; }
  return r;
}
/** A box round world points (corners of a bounding box, say) with a margin (a fraction of the largest side, at least `minMargin`). */
export function fitBox(pts, turn = 0, margin = 0.02, minMargin = 1e-3) {
  if (!pts || !pts.length) return null;
  const tmp = { turn };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) { const q = toLocal(tmp, p); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } }
  const m = Math.max(minMargin, margin * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  return cleanBox({ on: true, min: lo.map((v) => v - m), max: hi.map((v) => v + m), turn });
}
/** The 8 corners of an axis-aligned world bounding box {min,max}. */
export function bboxCorners(bb) {
  const out = [];
  for (let i = 0; i < 8; i++) out.push([i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]]);
  return out;
}
/** Put face f back to the extent of the points `pts` (a face's double-click: back to the model's extent, plus the margin). */
export function resetFace(b, f, pts, margin = 0.02) {
  const fit = fitBox(pts, b.turn, margin);
  return fit ? setFace(b, f, faceValue(fit, f)) : copyBox(b);
}

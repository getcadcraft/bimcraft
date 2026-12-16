/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-host.js: the maths of hosting a placed item on any face (MW.637). No DOM, no three.js; model axes (Z up), mm.
 * The item's base goes on the picked face and its own Z runs along the face's outward normal. Its X stays level on a
 * wall or slope (so its Y runs up the face); on a level face it is the model's X, so a floor top places as on a floor
 * and an underside hangs the item. A turn (R) goes round the normal. IFC keeps it as the placement's Axis and
 * RefDirection; nothing is baked into the geometry.
 *
 *   faceFrame(normal, turnDeg) → { x, y, z }        unit vectors
 *   faceOrigin(point, frame, box) → [x, y, z]       the item's insertion point: box.z0 (its base) lies on the face
 *   boxCorners(origin, frame, box) → 8 points       bottom 0-3, top 4-7 (the ghost)
 *   tiltDeg(normal) → 0 (top) … 90 (side) … 180 (underside)
 *   isTilted(z) → the placement's Z is not straight up
 *   turnOf(x, y) → the turn about Z in degrees of an orientation with these X and Y axes
 *   rotZ(v, deg) → v turned about Z
 *   levelFor(storeys [{ id, elevation }], z) → the id of the level an item whose middle is at z belongs to
 */
const D2R = Math.PI / 180;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const tidy = (v) => v.map((c) => (Math.abs(c) < 1e-9 ? 0 : c));
const add = (p, ...terms) => terms.reduce((q, [v, k]) => [q[0] + v[0] * k, q[1] + v[1] * k, q[2] + v[2] * k], p);

/** A normal picked from drawn triangles (32-bit vertices): a face square to an axis is read as exactly square. */
export function cleanNormal(n) {
  const u = unit(n), i = u.findIndex((c) => Math.abs(c) > 0.99999);
  return i < 0 ? u : [0, 1, 2].map((k) => (k === i ? Math.sign(u[i]) : 0));
}

export function faceFrame(normal, turnDeg = 0) {
  const z = cleanNormal(normal);
  const x0 = Math.abs(z[2]) > 0.99999 ? [1, 0, 0] : unit(cross([0, 0, 1], z));
  const y0 = unit(cross(z, x0));
  const c = Math.cos(turnDeg * D2R), s = Math.sin(turnDeg * D2R);
  const x = tidy(unit(add([0, 0, 0], [x0, c], [y0, s])));
  return { x, y: tidy(unit(cross(z, x))), z: tidy(z) };
}

export const faceOrigin = (p, f, box) => add(p, [f.z, -(box?.z0 || 0)]);

export function boxCorners(o, f, b) {
  const at = (x, y, z) => add(o, [f.x, x], [f.y, y], [f.z, z]);
  return [b.z0, b.z1].flatMap((z) => [at(b.x0, b.y0, z), at(b.x1, b.y0, z), at(b.x1, b.y1, z), at(b.x0, b.y1, z)]);
}

export const tiltDeg = (n) => Math.acos(Math.max(-1, Math.min(1, cleanNormal(n)[2]))) / D2R;
export const isTilted = (z) => !(z[2] / (Math.hypot(z[0], z[1], z[2]) || 1) > 1 - 1e-9);

/** Read from X; when X stands upright (an item turned a quarter on a wall) from Y, so a plain move never spins it. */
export function turnOf(x, y) {
  if (Math.hypot(x[0], x[1]) > 1e-6) return Math.atan2(x[1], x[0]) / D2R;
  return Math.atan2(y[1], y[0]) / D2R - 90;
}

export function rotZ(v, deg) {
  const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  return tidy([v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]);
}

export function levelFor(storeys, z) {
  const sorted = [...storeys].sort((a, b) => a.elevation - b.elevation);
  let found = sorted[0] || null;
  for (const s of sorted) if (s.elevation <= z + 1) found = s;
  return found ? found.id : null;
}

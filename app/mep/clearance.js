/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/clearance.js: service and maintenance clearances round a component (s-3357). No DOM: bin/test-bimcraft-clearance.mjs runs it.
 * A component keeps up to six distances (mm) in its own property set CadCraft_ServiceClearance: Front, Back, Left, Right, Top, Bottom.
 * They are read in the component's own axes, so they turn with it: right = its local +X, back = its local +Y, front = local -Y.
 * The clearance is a box outward from each face of the component's own extent; it is never geometry, so it adds no quantity or mass.
 *
 *   headingOf(x) → { u, back }                the horizontal axes of a component from its local X axis in viewer space (y up)
 *   boxOf(tris, F) → [a0, a1, h0, h1, b0, b1]  the component's extent along right, up and back (m)
 *   zoneCorners(box, F, side, d) → 8 corners   the clearance box of one side, d metres deep
 *   checkSides({ box, F, values, obstacles, skip }) → [{ side, need, have, missing, by }]   metres; obstacles [{ key, box, tris }]
 */
export const PSET = 'CadCraft_ServiceClearance';
export const SIDES = ['front', 'back', 'left', 'right', 'top', 'bottom'];
export const PROP = { front: 'Front', back: 'Back', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
/** Faces that only rest against the edge of a clearance (the floor a unit stands on) are not inside it. */
const SKIN = 0.002;
const AXIS = { left: [0, -1], right: [0, 1], bottom: [1, -1], top: [1, 1], front: [2, -1], back: [2, 1] };   // [local axis, direction]

export function headingOf(x) {
  const l = Math.hypot(x?.[0] || 0, x?.[2] || 0);
  const u = l > 1e-6 ? [x[0] / l, 0, x[2] / l] : [1, 0, 0];
  return { u, back: [u[2], 0, -u[0]] };
}
const local = (F, x, y, z) => [F.u[0] * x + F.u[2] * z, y, F.back[0] * x + F.back[2] * z];
const world = (F, a, h, b) => [F.u[0] * a + F.back[0] * b, h, F.u[2] * a + F.back[2] * b];

export function boxOf(tris, F) {
  const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) {
    const p = local(F, tris[i], tris[i + 1], tris[i + 2]);
    for (let k = 0; k < 3; k++) { if (p[k] < box[2 * k]) box[2 * k] = p[k]; if (p[k] > box[2 * k + 1]) box[2 * k + 1] = p[k]; }
  }
  return box;
}

/** The clearance box of one side as local limits [a0, a1, h0, h1, b0, b1]. */
function zoneOf(box, side, d) {
  const z = box.slice(), [axis, dir] = AXIS[side];
  const face = box[2 * axis + (dir > 0 ? 1 : 0)];
  z[2 * axis] = dir > 0 ? face : face - d;
  z[2 * axis + 1] = dir > 0 ? face + d : face;
  return z;
}

export function zoneCorners(box, F, side, d) {
  const [a0, a1, h0, h1, b0, b1] = zoneOf(box, side, d);
  return [h0, h1].flatMap((h) => [world(F, a0, h, b0), world(F, a1, h, b0), world(F, a1, h, b1), world(F, a0, h, b1)]);
}

/** The part of a polygon (local points) with sign * p[k] <= sign * at. */
function cut(poly, k, at, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], dp = sign * (p[k] - at), dq = sign * (q[k] - at);
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const f = dp / (dp - dq); out.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1]), p[2] + f * (q[2] - p[2])]); }
  }
  return out;
}

export function checkSides({ box, F, values, obstacles, skip = null }) {
  const out = [];
  for (const side of SIDES) {
    const need = values?.[side] || 0;
    if (!(need > 0)) continue;
    const [axis, dir] = AXIS[side], face = box[2 * axis + (dir > 0 ? 1 : 0)];
    const lim = zoneOf(box, side, need);
    for (let k = 0; k < 3; k++) if (k !== axis) { lim[2 * k] += SKIN; lim[2 * k + 1] -= SKIN; }
    const zc = zoneCorners(box, F, side, need);
    const zb = [0, 1, 2].map((k) => Math.min(...zc.map((c) => c[k]))).concat([0, 1, 2].map((k) => Math.max(...zc.map((c) => c[k]))));
    let have = need, by = null;
    for (const o of obstacles) {
      if (skip?.has(o.key)) continue;
      const b = o.box;
      if (b[0] > zb[3] || b[3] < zb[0] || b[1] > zb[4] || b[4] < zb[1] || b[2] > zb[5] || b[5] < zb[2]) continue;
      const T = o.tris;
      for (let i = 0; i < T.length; i += 9) {
        let poly = [local(F, T[i], T[i + 1], T[i + 2]), local(F, T[i + 3], T[i + 4], T[i + 5]), local(F, T[i + 6], T[i + 7], T[i + 8])];
        for (let k = 0; k < 3 && poly.length; k++) { poly = cut(poly, k, lim[2 * k + 1], 1); if (poly.length) poly = cut(poly, k, lim[2 * k], -1); }
        for (const p of poly) { const d = Math.max(0, dir * (p[axis] - face)); if (d < have - 0.0005) { have = d; by = o.key; } }
      }
    }
    out.push({ side, need, have, missing: need - have, by });
  }
  return out;
}

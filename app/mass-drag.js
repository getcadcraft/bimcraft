/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-drag.js: what dragging a face of a mass in the 3D view does (MW.594). No DOM, no three.js (Node test:
 * tools/bimcraft-test/mass-faces-test.mjs). Numbers in mm: xy world, z from the mass's own base, as mass-faces.js takes them.
 * The faces themselves are moved by mass-faces.js; here: which face a ray hits, what a drag or a Ctrl drag makes of the whole
 * solid (blocks standing on the moved face go with it), and refusing a result whose bodies would run into each other.
 *
 *   facesOf(solid) -> [{ body, face, n: [x,y,z] outward, pts: [[x,y,z]..] }]
 *   pickFace(solid, o, d) -> { body, face, t, point } | null      ray origin o, direction d; only faces turned to the ray
 *   dragSolid(solid, body, face, dist, copy) -> { bodies }        throws { key: 'model.err.massface.*' }
 *   alongNormal(o, d, p, n) -> distance along the line p + s n closest to the ray, or null when the ray runs along it
 */
import { bodiesOf, moveFace, faceNormal, bodyFaces } from './mass-faces.js';

const E = 1e-6, NEAR = 0.5;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const signed = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
/** Bodies with anticlockwise outlines, so a side index means the same edge everywhere. */
const tidy = (solid) => bodiesOf(solid).map((b) => ({ pts: signed(b.pts) < 0 ? b.pts.slice().reverse() : b.pts.map((q) => q.slice()), z0: b.z0 || 0, h: b.h }));

export function facesOf(solid) {
  const out = [];
  tidy(solid).forEach((b, body) => {
    const polys = bodyFaces(b);   // top, bottom, then the sides in edge order
    polys.forEach((pts, i) => {
      const face = i === 0 ? 'top' : i === 1 ? 'bottom' : i - 2;
      out.push({ body, face, n: faceNormal(b, face), pts });
    });
  });
  return out;
}

function inPoly(x, y, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) c = !c;
  }
  return c;
}

export function pickFace(solid, o, d) {
  let best = null;
  for (const f of facesOf(solid)) {
    const k = dot(f.n, d);
    if (k > -E) continue;   // turned away (the hidden side of a joined block too)
    const t = dot(sub(f.pts[0], o), f.n) / k;
    if (!(t > 0) || (best && t >= best.t)) continue;
    const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    // the polygon in two axes of its own plane: flat faces keep x, y; a side keeps (along the edge, z)
    let inside;
    if (Math.abs(f.n[2]) > 0.5) inside = inPoly(p[0], p[1], f.pts);
    else {
      const a = f.pts[0], b = f.pts[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const u = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L;
      inside = u >= 0 && u <= L && p[2] >= a[2] && p[2] <= f.pts[2][2];
    }
    if (inside) best = { body: f.body, face: f.face, t, point: p };
  }
  return best;
}

export function alongNormal(o, d, p, n) {
  const w = sub(p, o), a = dot(n, n), b = dot(n, d), c = dot(d, d);
  const den = a * c - b * b;
  if (den < a * c * 0.02) return null;   // within about 8 degrees of the line: the closest point jumps about
  return (b * dot(d, w) - c * dot(n, w)) / den;
}

/** Do two bodies share volume (more than a touching face)? */
export function overlap(a, b) {
  if (Math.min(a.z0 + a.h, b.z0 + b.h) - Math.max(a.z0, b.z0) <= NEAR) return false;
  const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const n = a.pts.length, m = b.pts.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const p = a.pts[i], q = a.pts[(i + 1) % n], r = b.pts[j], s = b.pts[(j + 1) % m];
    const L1 = Math.hypot(q[0] - p[0], q[1] - p[1]), L2 = Math.hypot(s[0] - r[0], s[1] - r[1]);
    const d1 = cr(p, q, r) / L1, d2 = cr(p, q, s) / L1, d3 = cr(r, s, p) / L2, d4 = cr(r, s, q) / L2;
    if (d1 * d2 < 0 && d3 * d4 < 0 && Math.min(Math.abs(d1), Math.abs(d2), Math.abs(d3), Math.abs(d4)) > NEAR) return true;
  }
  // no edges cross: one may still lie inside the other; a point just inside each edge tells
  const inside = (A, B) => A.pts.some((p, i) => {
    const q = A.pts[(i + 1) % A.pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const x = (p[0] + q[0]) / 2 - (q[1] - p[1]) / L, y = (p[1] + q[1]) / 2 + (q[0] - p[0]) / L;   // 1 mm in (anticlockwise)
    return inPoly(x, y, A.pts) && inPoly(x, y, B.pts);
  });
  return inside(a, b) || inside(b, a);
}

/** Is block c standing on face `face` of body p? (its underside on the roof, its top under the floor, or an edge in the side's plane) */
function standsOn(c, p, face) {
  if (face === 'top') return Math.abs(c.z0 - (p.z0 + p.h)) <= NEAR && overlap({ ...c, z0: 0, h: 10 }, { ...p, z0: 0, h: 10 });
  if (face === 'bottom') return Math.abs(c.z0 + c.h - p.z0) <= NEAR && overlap({ ...c, z0: 0, h: 10 }, { ...p, z0: 0, h: 10 });
  if (Math.min(c.z0 + c.h, p.z0 + p.h) - Math.max(c.z0, p.z0) <= NEAR) return false;
  const a = p.pts[face], b = p.pts[(face + 1) % p.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = faceNormal(p, face);
  const off = (q) => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1], u = (q) => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L;
  return c.pts.some((q, i) => {
    const r = c.pts[(i + 1) % c.pts.length];
    return Math.abs(off(q)) <= NEAR && Math.abs(off(r)) <= NEAR && Math.min(L, Math.max(u(q), u(r))) - Math.max(0, Math.min(u(q), u(r))) > NEAR && c.pts.every((s) => off(s) >= -NEAR);
  });
}

export function dragSolid(solid, body, face, dist, copy = false) {
  if (!Number.isFinite(dist)) refuse('model.err.massface.dist');
  const bodies = tidy(solid), p = bodies[body];
  if (!p) refuse('model.err.massface.face');
  if (face !== 'top' && face !== 'bottom' && !(Number.isInteger(face) && face >= 0 && face < p.pts.length)) refuse('model.err.massface.face');
  let out;
  if (copy) {   // Ctrl: a copy of the face pulled out, as a block of its own joined to the mass
    if (!(dist >= 1)) refuse('model.err.massface.dist');
    let block;
    if (face === 'top') block = { pts: p.pts.map((q) => q.slice()), z0: p.z0 + p.h, h: dist };
    else if (face === 'bottom') block = { pts: p.pts.map((q) => q.slice()), z0: p.z0 - dist, h: dist };
    else {
      const a = p.pts[face], b = p.pts[(face + 1) % p.pts.length], n = faceNormal(p, face);
      const pts = [a, b, [b[0] + n[0] * dist, b[1] + n[1] * dist], [a[0] + n[0] * dist, a[1] + n[1] * dist]].map((q) => [q[0], q[1]]);
      if (signed(pts) < 0) pts.reverse();
      block = { pts, z0: p.z0, h: p.h };
    }
    out = [...bodies, block];
  } else {
    const moved = moveFace(p, face, dist), n = faceNormal(p, face);
    out = bodies.map((c, i) => {
      if (i === body) return { pts: moved.pts, z0: moved.z0, h: moved.h };
      if (i < body || !standsOn(c, p, face)) return c;   // only blocks made later stand on it, never what it stands on
      return { pts: c.pts.map((q) => [q[0] + n[0] * dist, q[1] + n[1] * dist]), z0: c.z0 + n[2] * dist, h: c.h };
    });
  }
  // pushed into another part of the mass (or a block pulled into one): the same words as a face through a face
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    if (overlap(out[i], out[j]) && !(bodies[i] && bodies[j] && overlap(bodies[i], bodies[j]))) refuse('model.err.massface.shape');
  }
  return { bodies: out };
}

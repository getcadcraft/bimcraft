/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-faces.js: push and pull the faces of a building mass (MW.594, lane 1 kernel). No DOM, no IFC: plain numbers (mm).
 * A mass is a prism { pts: [[x,y]..] anticlockwise, z0, h } while it is one; a pulled block that is not a full-height bay makes a
 * solid of several prisms { bodies: [prism..] } (written as a faceted BREP; the swept solid stays when there is one body).
 *   faceCount(p), faceNormal(p, face)           faces: 'top', 'bottom', or a side index i (edge pts[i] -> pts[i+1])
 *   moveFace(p, face, d)   -> prism              top/bottom change the height, a side moves its edge along its outward normal, the
 *                                                neighbouring edges follow (their lines meet the moved line); refuses a result that
 *                                                crosses itself or is flat
 *   pullBlock(p, side, {u0,u1,v0,v1}, d) -> solid   the region of a side face (u along the edge from its start, v up from z0), pulled out
 *                                                by d (d>0) as a block joined to the mass; full height keeps one prism (a bay in the outline)
 *   pushRegion(p, side, {u0,u1}, d) -> prism     full-height region pushed in by d: a notch in the outline
 *   measure(solid, floorHeight) -> { footprint_m2, gross_m2, volume_m3, floors, envelope_m2 }
 *   bodyFaces(prism) -> [[[x,y,z]..]..]          outward polygons, for a faceted BREP
 */
import { measureCage } from './mass-cage.js';   // MW.1366: a freeform mass
const E = 1e-6;
const area2 = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function segCross(a, b, c, d) {
  const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
  return ((d1 > E && d2 < -E) || (d1 < -E && d2 > E)) && ((d3 > E && d4 < -E) || (d3 < -E && d4 > E));
}
export function simple(P) {
  const n = P.length;
  if (n < 3 || Math.abs(area2(P)) < 1) return false;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (segCross(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return false;
  }
  return true;
}
const norm = (p) => ({ pts: area2(p.pts) < 0 ? p.pts.slice().reverse() : p.pts.map((q) => q.slice()), z0: p.z0 || 0, h: p.h });
export const faceCount = (p) => p.pts.length + 2;
export function faceNormal(p, face) {
  if (face === 'top') return [0, 0, 1];
  if (face === 'bottom') return [0, 0, -1];
  const a = p.pts[face], b = p.pts[(face + 1) % p.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, 0];   // anticlockwise outline: outward is to the right of the edge
}
function meet(p1, d1, p2, d2) {   // lines p + t d
  const k = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(k) < E) return null;
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / k;
  return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}
export function moveFace(prism, face, d) {
  const p = norm(prism);
  if (!Number.isFinite(d)) refuse('model.err.massface.dist');
  if (face === 'top') { if (p.h + d < 1) refuse('model.err.massface.flat'); return { ...p, h: p.h + d }; }
  if (face === 'bottom') { if (p.h + d < 1) refuse('model.err.massface.flat'); return { ...p, z0: p.z0 - d, h: p.h + d }; }
  const n = p.pts.length;
  if (!Number.isInteger(face) || face < 0 || face >= n) refuse('model.err.massface.face');
  const nm = faceNormal(p, face), a = p.pts[face], b = p.pts[(face + 1) % n];
  const a2 = [a[0] + nm[0] * d, a[1] + nm[1] * d], dir = [b[0] - a[0], b[1] - a[1]];
  const prev = p.pts[(face + n - 1) % n], next = p.pts[(face + 2) % n];
  const A = meet(a2, dir, prev, [a[0] - prev[0], a[1] - prev[1]]), B = meet(a2, dir, b, [next[0] - b[0], next[1] - b[1]]);
  if (!A || !B) refuse('model.err.massface.parallel');
  const pts = p.pts.map((q) => q.slice());
  pts[face] = A; pts[(face + 1) % n] = B;
  if (!simple(pts) || area2(pts) <= 0) refuse('model.err.massface.shape');
  return { ...p, pts };
}
const along = (p, side, u) => {
  const a = p.pts[side], b = p.pts[(side + 1) % p.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L];
};
const edgeLen = (p, side) => { const a = p.pts[side], b = p.pts[(side + 1) % p.pts.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
function notch(p, side, u0, u1, d) {   // d>0 out, d<0 in
  const L = edgeLen(p, side);
  if (!(u0 >= 0 && u1 <= L + E && u1 - u0 > 1)) refuse('model.err.massface.region');
  const nm = faceNormal(p, side), s = (q) => [q[0] + nm[0] * d, q[1] + nm[1] * d];
  const A = along(p, side, u0), B = along(p, side, u1), add = [];
  if (u0 > E) add.push(A);
  add.push(s(A), s(B));
  if (u1 < L - E) add.push(B);
  const pts = p.pts.slice(0, side + 1).concat(add, p.pts.slice(side + 1));
  if (!simple(pts)) refuse('model.err.massface.shape');
  return { ...p, pts };
}
export function pushRegion(prism, side, { u0, u1 }, d) {
  const p = norm(prism);
  return notch(p, side, u0, u1, -Math.abs(d));
}
export function pullBlock(prism, side, { u0, u1, v0 = 0, v1 }, d) {
  const p = norm(prism);
  if (!(d > 0)) refuse('model.err.massface.dist');
  const top = v1 === undefined ? p.h : v1;
  if (!(top > v0 && v0 >= 0 && top <= p.h + E)) refuse('model.err.massface.region');
  if (v0 <= E && top >= p.h - E) return { bodies: [notch(p, side, u0, u1, d)] };   // full height: a bay in the outline
  const L = edgeLen(p, side);
  if (!(u0 >= 0 && u1 <= L + E && u1 - u0 > 1)) refuse('model.err.massface.region');
  const nm = faceNormal(p, side), A = along(p, side, u0), B = along(p, side, u1), s = (q) => [q[0] + nm[0] * d, q[1] + nm[1] * d];
  const blockPts = [A, B, s(B), s(A)];   // anticlockwise: along the edge, then out
  if (area2(blockPts) < 0) blockPts.reverse();
  return { bodies: [p, { pts: blockPts, z0: p.z0 + v0, h: top - v0 }] };
}
export const bodiesOf = (s) => (s.bodies ? s.bodies : [norm(s)]);
export function measure(solid, floorHeight = 3200) {
  if (solid.cage) return measureCage(solid.cage, floorHeight);
  const bs = bodiesOf(solid);
  const main = bs[0];
  let fp = 0, vol = 0, env = 0;
  for (const b of bs) {
    const a = Math.abs(area2(b.pts));
    vol += a * b.h; env += b.pts.reduce((s, q, i) => { const r = b.pts[(i + 1) % b.pts.length]; return s + Math.hypot(r[0] - q[0], r[1] - q[1]); }, 0) * b.h;
  }
  const top = Math.max(...bs.map((b) => b.z0 + b.h)), base = Math.min(...bs.map((b) => b.z0));
  const floors = Math.max(1, Math.round((top - base) / floorHeight));
  fp = Math.abs(area2(main.pts));
  // gross floor area: each floor's plan area is the union of the bodies that stand at that floor's mid height (bodies do not overlap)
  let gross = 0;
  for (let k = 0; k < floors; k++) {
    const zm = base + (k + 0.5) * floorHeight;
    for (const b of bs) if (zm >= b.z0 && zm <= b.z0 + b.h) gross += Math.abs(area2(b.pts));
  }
  return { footprint_m2: fp / 1e6, gross_m2: gross / 1e6, volume_m3: vol / 1e9, floors, envelope_m2: env / 1e6 };
}
export function bodyFaces(p) {
  const q = norm(p), n = q.pts.length, z0 = q.z0, z1 = q.z0 + q.h;
  const out = [q.pts.map((a) => [a[0], a[1], z1]), q.pts.slice().reverse().map((a) => [a[0], a[1], z0])];
  for (let i = 0; i < n; i++) { const a = q.pts[i], b = q.pts[(i + 1) % n]; out.push([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]); }
  return out;
}

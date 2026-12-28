/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-points.js (MW.1657): families placed by several points. No DOM, no IFC: the point list of a recipe, the values formulas read
 * (p2.x, dist_1_2), the two solids that follow points (a bar between two points, a panel through three or four) as closed meshes, and
 * the move between an element's own axes and its level's.
 *
 * A family: points: [{ name, at: [x, y, z] }] (mm, where the editor's preview puts them). A placed element keeps its points relative to
 * point 1, which is its origin, in the element's axes (turned with it).
 *
 * Solids: { op: 'span', from, to (point numbers from 1), shape: rect | round | outline, width, height | radius | profile [[across, up]],
 * start, end (offsets), roll (degrees), toward: 'x' | 'y' } and { op: 'panel', pts: [n, n, n(, n)], thickness, side: front | back | middle }.
 */
export const MAX_POINTS = 12;
export const POINT_OPS = ['span', 'panel'];
export const SHAPES = ['rect', 'round', 'outline'];
export const SIDES = ['front', 'back', 'middle'];
const TOL = 1;   // mm: nearer than this is the same place; four corners within this of one plane are flat
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const fail = (key, fill = {}) => ({ ok: false, error: { key, fill } });

export const isPointFamily = (fam) => !!fam?.points?.length;
export const defaultPoints = (fam) => relative(fam.points.map((p) => p.at));
export const relative = (pts) => pts.map((p) => sub(p, pts[0]));

/** The names formulas may read in a family of n points. */
export function pointNames(n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push('p' + i + '.x', 'p' + i + '.y', 'p' + i + '.z');
    for (let j = 1; j <= n; j++) if (i !== j) out.push('dist_' + i + '_' + j);
  }
  return out;
}
export function pointEnv(pts) {
  const env = {};
  pts.forEach((p, i) => {
    ['x', 'y', 'z'].forEach((k, a) => { env['p' + (i + 1) + '.' + k] = p[a]; });
    pts.forEach((q, j) => { if (i !== j) env['dist_' + (i + 1) + '_' + (j + 1)] = len(sub(q, p)); });
  });
  return env;
}
/** The first two points that are in the same place, or null. */
export function samePoints(pts) {
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (len(sub(pts[i], pts[j])) < TOL) return [i + 1, j + 1];
  return null;
}
/** `given` (absolute or relative) as n points relative to the first; null when it is not n finite points. */
export function cleanPoints(given, n) {
  if (!Array.isArray(given) || given.length !== n) return null;
  if (given.some((p) => !Array.isArray(p) || p.length < 3 || p.slice(0, 3).some((v) => !Number.isFinite(Number(v)) || Math.abs(Number(v)) > 1e7))) return null;
  return relative(given.map((p) => p.slice(0, 3).map(Number)));
}

const D2R = Math.PI / 180;
/** An element's own axes → its level's: turned by rot (degrees) about z, moved to the origin. */
export function toLevel(origin, rot, local) {
  const c = Math.cos(rot * D2R), s = Math.sin(rot * D2R);
  return local.map((p) => [origin[0] + p[0] * c - p[1] * s, origin[1] + p[0] * s + p[1] * c, origin[2] + p[2]]);
}
export function toLocal(rot, pts) {
  const c = Math.cos(rot * D2R), s = Math.sin(rot * D2R);
  return pts.map((p) => { const d = sub(p, pts[0]); return [d[0] * c + d[1] * s, -d[0] * s + d[1] * c, d[2]]; });
}

const area2 = (poly) => poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const side2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segsCross = (a, b, c, d) => side2(a, b, c) * side2(a, b, d) < -1e-9 && side2(c, d, a) * side2(c, d, b) < -1e-9;
/** Triangles (indices) of a simple counter-clockwise polygon, by ear clipping. */
export function earClip(poly) {
  const idx = poly.map((_, i) => i), tris = [];
  let guard = idx.length * idx.length + 8;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length && !cut; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = poly[ia], b = poly[ib], c = poly[ic];
      if (side2(a, b, c) <= 1e-9) continue;
      if (idx.some((j) => j !== ia && j !== ib && j !== ic && side2(a, b, poly[j]) >= 0 && side2(b, c, poly[j]) >= 0 && side2(c, a, poly[j]) >= 0)) continue;
      tris.push([ia, ib, ic]); idx.splice(k, 1); cut = true;
    }
    if (!cut) break;
  }
  for (let k = 1; k + 1 < idx.length; k++) tris.push([idx[0], idx[k], idx[k + 1]]);
  return tris;
}
/** A closed mesh: points, faces (polygons, outward), tris (the same surface in triangles). */
const meshOf = (points, faces, faceTris) => ({ points, faces, tris: faces.flatMap((f, i) => (faceTris[i] || (f.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]])).map((t) => t.map((k) => f[k]))) });
export function meshVolume(mesh) {
  return mesh.tris.reduce((v, t) => v + dot(mesh.points[t[0]], cross(mesh.points[t[1]], mesh.points[t[2]])), 0) / 6;
}

/** A profile as [across, up] points, counter-clockwise; null when it has no area or crosses itself. */
export function profileOf(spec) {
  let pts;
  if (spec.shape === 'round') pts = Array.from({ length: 24 }, (_, i) => [spec.radius * Math.cos(i * Math.PI / 12), spec.radius * Math.sin(i * Math.PI / 12)]);
  else if (spec.shape === 'outline') pts = spec.profile.map((p) => [p[0], p[1]]);
  else { const w = spec.width / 2, h = spec.height / 2; pts = [[-w, -h], [w, -h], [w, h], [-w, h]]; }
  if ((spec.shape === 'rect' && !(spec.width > 0.01 && spec.height > 0.01)) || (spec.shape === 'round' && !(spec.radius > 0.01))) return null;
  const a = area2(pts);
  if (!(Math.abs(a) > 1)) return null;
  for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) if (segsCross(pts[i], pts[i + 1], pts[j], pts[(j + 1) % pts.length])) return null;
  if (a < 0) pts.reverse();
  return pts;
}
/** The frame of a bar from a to b: along, right, up. Up stays as near world up as it can; an upright bar turns its top toward `toward`. */
export function barFrame(a, b, roll = 0, toward = 'x') {
  const u = unit(sub(b, a));
  const ref = Math.abs(u[2]) > 0.9999 ? (toward === 'y' ? [0, 1, 0] : [1, 0, 0]) : [0, 0, 1];
  const up0 = unit(sub(ref, mul(u, dot(ref, u)))), r0 = cross(u, up0);
  const c = Math.cos(roll * D2R), s = Math.sin(roll * D2R);
  return { u, right: add(mul(r0, c), mul(up0, s)), up: add(mul(up0, c), mul(r0, -s)) };
}
/** A bar from point a to point b. spec: profile fields, start, end, roll, toward, name. → { ok, mesh, length } */
export function spanMesh(a, b, spec) {
  const d = len(sub(b, a));
  if (d < TOL) return fail('fam.err.pts.short', { name: spec.name });
  if (d - spec.start - spec.end < TOL) return fail('fam.err.pts.short', { name: spec.name });
  const prof = profileOf(spec);
  if (!prof) return fail('fam.err.flat', { name: spec.name });
  const f = barFrame(a, b, spec.roll, spec.toward), n = prof.length;
  const S = add(a, mul(f.u, spec.start)), E = sub(b, mul(f.u, spec.end));
  const at = (o) => prof.map((p) => add(o, add(mul(f.right, p[0]), mul(f.up, p[1]))));
  const points = [...at(S), ...at(E)];
  const cap = earClip(prof), faces = [], tris = [];
  // seen with (right, up) a counter-clockwise profile faces the start
  faces.push(prof.map((_, i) => i)); tris.push(cap);
  faces.push(prof.map((_, i) => n + (n - 1 - i))); tris.push(cap.map((t) => [n - 1 - t[0], n - 1 - t[2], n - 1 - t[1]]));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, n + i, n + j, j]); tris.push(null); }
  return { ok: true, mesh: meshOf(points, faces, tris), length: len(sub(E, S)) };
}
/** A panel through three or four corners. spec: thickness, side, name. → { ok, mesh, area, split } */
export function panelMesh(Q, spec) {
  const n = Q.length;
  if (!(spec.thickness > 0.01)) return fail('fam.err.flat', { name: spec.name });
  const triples = n === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3], [0, 1, 3], [1, 2, 3]];
  let best = [0, 0, 0];
  for (const t of triples) { const c = cross(sub(Q[t[1]], Q[t[0]]), sub(Q[t[2]], Q[t[0]])); if (len(c) > len(best)) best = c; }
  // the corners are on one line when no three of them hold an area
  if (len(best) < 100) return fail('fam.err.pts.line', { name: spec.name });
  // the normal by the order clicked (right-hand rule): the sum over the edges, else the widest corner
  let sum = [0, 0, 0];
  Q.forEach((p, i) => { sum = add(sum, cross(sub(p, Q[0]), sub(Q[(i + 1) % n], Q[0]))); });
  const nrm = unit(len(sum) > len(best) * 0.01 ? sum : best);
  let split = null, surface = [[0, 1, 2]], flat = true;
  if (n === 4) {
    const c0 = mul(Q.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / 4);
    flat = Q.every((p) => Math.abs(dot(sub(p, c0), nrm)) <= TOL);
  }
  const ax = unit(cross(Math.abs(nrm[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], nrm)), ay = cross(nrm, ax);
  const flat2 = Q.map((p) => [dot(sub(p, Q[0]), ax), dot(sub(p, Q[0]), ay)]);
  if (n === 4) {
    if (segsCross(flat2[0], flat2[1], flat2[2], flat2[3]) || segsCross(flat2[1], flat2[2], flat2[3], flat2[0])) return fail('fam.err.pts.cross', { name: spec.name });
    if (flat) surface = earClip(flat2);
    else {
      split = len(sub(Q[2], Q[0])) <= len(sub(Q[3], Q[1])) ? '1-3' : '2-4';
      surface = split === '1-3' ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
    }
  }
  const area = surface.reduce((s, t) => s + len(cross(sub(Q[t[1]], Q[t[0]]), sub(Q[t[2]], Q[t[0]]))) / 2, 0);
  const off = mul(nrm, spec.thickness);
  const base = spec.side === 'back' ? Q.map((p) => sub(p, off)) : spec.side === 'middle' ? Q.map((p) => sub(p, mul(off, 0.5))) : Q.map((p) => p.slice());
  const points = [...base, ...base.map((p) => add(p, off))];
  const faces = [], tris = [];
  if (!split && n === 4) {
    faces.push([0, 1, 2, 3].map((i) => n + i)); tris.push(surface);
    faces.push([3, 2, 1, 0]); tris.push(surface.map((t) => [3 - t[0], 3 - t[2], 3 - t[1]]));
  } else for (const t of surface) { faces.push(t.map((i) => n + i)); tris.push(null); faces.push([t[0], t[2], t[1]]); tris.push(null); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, n + j, n + i]); tris.push(null); }
  return { ok: true, mesh: meshOf(points, faces, tris), area, split };
}
/** The plan outline of a mesh: the convex hull of its points seen from above. */
export function hull2(points) {
  const P = [...new Map(points.map((p) => [Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10), [p[0], p[1]]])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && side2(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.slice().reverse())];
}

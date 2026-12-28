/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slab-points.js — copy and paste of shape points between floors, flat roofs and the ground, and break lines in the ground's triangles
 * (MW.1655). No DOM, millimetres: bin/test-bimcraft.mjs --shape.
 *
 * A copied set: { from: 'floor' | 'ground', base: [x, y], z0, points: [{ p: [x, y], h }], lines: [[i, j]], edges: [[i, j]] }
 *   floor:  points are the outline's corners then the shape points; h from the slab's top; edges = the outline's sides.
 *   ground: h is the height itself (world); z0 = the height of the point nearest the base.
 * The base is the lower left corner of what was copied; a paste puts it on the picked point. Between floors and the ground the base
 * point's height counts as zero.
 */
import { checkShape, SHAPE_DEFAULTS } from './floor-shape.js';
import { MAX_POINTS, onFloor } from './floor-falls.js';

let clip = null;
export const copied = () => clip;
export const forget = () => { clip = null; };
const corner = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
const near = (a, b, d = 25) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;

export function copyFloor(f) {
  const s = f.shape;
  if (!s) return null;
  const n = f.points.length;
  const points = [...f.points.map((p, i) => ({ p: [p[0], p[1]], h: s.corners[i] ?? 0 })), ...s.points.map((q) => ({ p: [q.p[0], q.p[1]], h: q.h }))];
  const at = (ref) => (ref[0] === 'c' ? 0 : n) + Number(ref.slice(1));
  clip = { from: 'floor', base: corner(f.points), z0: 0, points, lines: s.lines.map((l) => [at(l.a), at(l.b)]), edges: f.points.map((_, i) => [i, (i + 1) % n]) };
  return clip;
}
/** points: the ground's [{ x, y, z }] (world mm); lines: pairs of their places in that list. */
export function copyGround(points, lines = []) {
  if (points.length < 1) return null;
  const base = corner(points.map((p) => [p.x, p.y]));
  let z0 = points[0].z, best = Infinity;
  for (const p of points) { const d = Math.hypot(p.x - base[0], p.y - base[1]); if (d < best) { best = d; z0 = p.z; } }
  clip = { from: 'ground', base, z0, points: points.map((p) => ({ p: [p.x, p.y], h: p.z })), lines: lines.map((l) => [l[0], l[1]]), edges: [] };
  return clip;
}

/** The set on floor f with its base at `at` (the floor's plan) → { shape, pasted, left } or { err: lang key }. */
export function pasteOnFloor(set, f, at) {
  const holes = (f.openings || []).map((o) => o.points);
  const had = f.shape || SHAPE_DEFAULTS;
  const corners = f.points.map((_, i) => had.corners?.[i] ?? null);
  const points = (had.points || []).map((q) => ({ p: [q.p[0], q.p[1]], h: q.h }));
  let lines = (had.lines || []).map((l) => ({ ...l }));
  const refs = [];
  let pasted = 0, left = 0;
  set.points.forEach((q) => {
    const p = [q.p[0] - set.base[0] + at[0], q.p[1] - set.base[1] + at[1]], h = set.from === 'ground' ? q.h - set.z0 : q.h;
    const c = f.points.findIndex((o) => near(o, p));
    if (c >= 0) { corners[c] = h; refs.push('c' + c); pasted++; return; }
    if (!onFloor(p, f.points, holes)) { refs.push(null); left++; return; }
    let i = points.findIndex((o) => near(o.p, p));
    if (i < 0) i = points.push({ p, h }) - 1; else points[i] = { p: points[i].p, h };
    refs.push('p' + i); pasted++;
  });
  if (!pasted) return { err: 'shape.err.pasteoff' };
  if (points.length > MAX_POINTS) return { err: 'shape.err.pastemany' };
  let shape = { under: had.under, least: had.least, points, corners, lines };
  let r = checkShape(shape, f);
  if (r.err) return { err: r.err.key };
  for (const [i, j] of set.lines) {
    if (!refs[i] || !refs[j]) continue;
    const next = { ...shape, lines: [...shape.lines, { a: refs[i], b: refs[j] }] };
    if (!checkShape(next, f).err) shape = next;   // one that crosses a line already there is left out
  }
  r = checkShape(shape, f);
  return r.err ? { err: r.err.key } : { shape: r.clean, pasted, left };
}

/** The set on the ground with its base at `at` (world) and the ground `zAt` there → { points: [{ x, y, z }], lines: [[i, j]] }. */
export function pasteOnGround(set, at, zAt) {
  const points = set.points.map((q) => ({ x: q.p[0] - set.base[0] + at[0], y: q.p[1] - set.base[1] + at[1], z: set.from === 'floor' ? zAt + q.h : q.h }));
  return { points, lines: [...set.edges, ...set.lines] };
}

// ------------------------------------------------------------------------------------------------------------ break lines
const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const edgeKey = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
/** How far p is from the segment a-b, and where along it (0…1). */
function onSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
  return { t, d: Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / Math.sqrt(L2) };
}
const properCross = (p, q, r, s) => orient(p, q, r) * orient(p, q, s) < -1e-6 && orient(r, s, p) * orient(r, s, q) < -1e-6;
/**
 * The triangles (faces over pts, anticlockwise) with a → b as an edge, or a chain of edges through the points lying on it, made by
 * turning the diagonals that cross it. `kept` (edge keys) are never turned and gets the new ones. → faces, or null when it cannot.
 */
export function constrainEdge(pts, faces, a, b, kept = new Set(), used = null) {
  if (a === b) return faces;
  const A = pts[a], B = pts[b];
  const inUse = used || new Set(faces.flat());
  let mid = -1, at = Infinity;
  for (const i of inUse) {
    if (i === a || i === b) continue;
    const s = onSeg(pts[i], A, B);
    if (s.d < 1 && s.t > 1e-6 && s.t < 1 - 1e-6 && s.t < at) { at = s.t; mid = i; }
  }
  if (mid >= 0) {
    const f1 = constrainEdge(pts, faces, a, mid, kept, inUse);
    return f1 && constrainEdge(pts, f1, mid, b, kept, inUse);
  }
  const F = faces.map((f) => f.slice());
  for (let guard = 0; guard < 2000; guard++) {
    const edges = new Map();
    F.forEach((f, t) => { for (let k = 0; k < 3; k++) { const key = edgeKey(f[k], f[(k + 1) % 3]); if (!edges.has(key)) edges.set(key, []); edges.get(key).push(t); } });
    if (edges.has(edgeKey(a, b))) { kept.add(edgeKey(a, b)); return F; }
    const can = [];
    for (const [key, ts] of edges) {
      const [c, d] = key.split('_').map(Number);
      if (ts.length !== 2 || kept.has(key) || !properCross(A, B, pts[c], pts[d])) continue;
      const e = F[ts[0]].find((i) => i !== c && i !== d), g = F[ts[1]].find((i) => i !== c && i !== d);
      if (properCross(pts[e], pts[g], pts[c], pts[d])) can.push({ ts, c, d, e, g, done: !properCross(A, B, pts[e], pts[g]) });   // a convex four-corner
    }
    if (!can.length) return null;
    const x = can.find((y) => y.done) || can[guard % can.length];   // a turn that takes a crossing away first
    const { ts, c, d, e, g } = x;
    F[ts[0]] = orient(pts[e], pts[g], pts[c]) > 0 ? [e, g, c] : [e, c, g];
    F[ts[1]] = orient(pts[e], pts[g], pts[d]) > 0 ? [e, g, d] : [e, d, g];
  }
  return null;
}

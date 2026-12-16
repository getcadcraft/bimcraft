/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-shape.js — the Cutting solid's shape as flat geometry (MW.375): its convex prisms, their slice by a plane, and what a
 * slice takes out of a drawn plan or section face. No DOM, no model writing: bin/test-bimcraft.mjs --cutters runs it in Node.
 *
 *   prismsOf(c, M) → [{ bottom: [[x, y, z]…], top: […] }]   the solid as convex prisms, in the axes M leads into
 *   slice(prism, o, n, ex, ey) → convex polygon [[u, v]…] | []   where the plane (point o, normal n) cuts it, in (ex, ey) coords
 *   shadow(prism, ex, ey) → convex polygon                      the whole prism projected on (ex, ey)
 *   cutFlat(polys, cuts) → polys less every convex cut · cutPaths(paths, cuts) → the parts of polylines outside every cut
 *   solidsByHost(w, storey) → Map(element id → [prisms in that storey's axes]) of what cuts it now
 *   cutSectionFaces(view, byKey, cut, dir, hatch) → the section view with the walls' analytic cut faces less the cutting solids
 */
import { subtractConvex, segmentOutside } from './walls/layerjoin.js';
import { apply4, inv4, mul4 } from './ifc-util.js';
import { profilePoints, readCutters, cutterFrame } from './cutters-model.js';

export const ROUND_SIDES = 32;
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Convex hull, counter-clockwise. */
export function hull(points) {
  const P = points.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return [];
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const out = [...half(P), ...half(P.slice().reverse())];
  return out.length >= 3 ? out : [];
}
const isConvex = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const z = cross(p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]); if (Math.abs(z) < 1e-9) continue; if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) return false; } return true; };
/** A counter-clockwise outline as convex pieces (itself, or ear-clipped triangles). */
function convexParts(p) {
  if (isConvex(p)) return [p];
  const rest = p.slice(), out = [];
  const inTri = (q, a, b, c) => cross(a, b, q) > 1e-9 && cross(b, c, q) > 1e-9 && cross(c, a, q) > 1e-9;
  for (let guard = 0; rest.length > 3 && guard < 500; guard++) {
    let cut = false;
    for (let i = 0; i < rest.length && !cut; i++) {
      const a = rest[(i + rest.length - 1) % rest.length], b = rest[i], c = rest[(i + 1) % rest.length];
      if (cross(a, b, c) <= 1e-9 || rest.some((q) => q !== a && q !== b && q !== c && inTri(q, a, b, c))) continue;
      out.push([a, b, c]); rest.splice(i, 1); cut = true;
    }
    if (!cut) break;
  }
  if (rest.length === 3) out.push(rest);
  return out;
}
/** The solid's outline in its own X/Y, counter-clockwise (a cylinder as a polygon of ROUND_SIDES sides). */
export function outlineOf(c) {
  if (c.shape !== 'cylinder') return profilePoints(c);
  return Array.from({ length: ROUND_SIDES }, (_, i) => { const a = (i / ROUND_SIDES) * 2 * Math.PI; return [Math.cos(a) * c.diameter / 2, Math.sin(a) * c.diameter / 2]; });
}
export function prismsOf(c, M) {
  return convexParts(outlineOf(c)).map((p) => ({ bottom: p.map((q) => apply4(M, q[0], q[1], 0)), top: p.map((q) => apply4(M, q[0], q[1], c.height)) }));
}
const edgesOf = (pr) => pr.bottom.flatMap((b, i) => { const j = (i + 1) % pr.bottom.length; return [[b, pr.bottom[j]], [pr.top[i], pr.top[j]], [b, pr.top[i]]]; });
export function slice(pr, o, n, ex, ey) {
  const d = (p) => dot3([p[0] - o[0], p[1] - o[1], p[2] - o[2]], n), pts = [];
  for (const [a, b] of edgesOf(pr)) {
    const da = d(a), db = d(b);
    if ((da > 1e-7 && db > 1e-7) || (da < -1e-7 && db < -1e-7)) continue;
    const t = Math.abs(da - db) < 1e-9 ? 0 : da / (da - db);
    for (const s of Math.abs(da - db) < 1e-9 ? [0, 1] : [t]) pts.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * s));
  }
  return hull(pts.map((p) => [dot3(p, ex), dot3(p, ey)]));
}
export const shadow = (pr, ex, ey) => hull([...pr.bottom, ...pr.top].map((p) => [dot3(p, ex), dot3(p, ey)]));

const box = (p) => p.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const meet = (a, b) => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;
export function cutFlat(polys, cuts) {
  let list = polys;
  for (const c of cuts) {
    if (c.length < 3) continue;
    const cb = box(c), next = [];
    for (const p of list) { if (meet(box(p), cb)) next.push(...subtractConvex(p, c)); else next.push(p); }
    list = next;
  }
  return list;
}
export function cutPaths(paths, cuts) {
  let list = paths;
  for (const c of cuts) {
    if (c.length < 3) continue;
    const next = [];
    for (const path of list) for (let i = 0; i + 1 < path.length; i++) next.push(...segmentOutside([path[i], path[i + 1]], c));
    list = next;
  }
  return list;
}

export function solidsByHost(w, storey) {
  const out = new Map(), list = readCutters(w);
  if (!list.length) return out;
  const I = inv4(w.storeyWorld(storey));
  for (const c of list) {
    if (!c.openings.length) continue;
    const pr = prismsOf(c, mul4(I, cutterFrame(w, c)));
    for (const o of c.openings) { if (!out.has(o.host)) out.set(o.host, []); out.get(o.host).push(...pr); }
  }
  return out;
}
/** A section's cut faces: x = along the view (right), y = up; `cut.o` the plane's point, `dir` the way it looks (plan). */
export function cutSectionFaces(view, byKey, cut, dir, hatch) {
  if (!cut || !byKey?.size || !view.cuts?.some((c) => byKey.has(c.key))) return view;
  const right = [dir[1], -dir[0], 0], up = [0, 0, 1], n = [dir[0], dir[1], 0], o = [cut.o[0], cut.o[1], 0];
  const cuts = view.cuts.map((c) => {
    const holes = (byKey.get(c.key) || []).map((pr) => slice(pr, o, n, right, up)).filter((p) => p.length >= 3);
    if (!holes.length) return c;
    const row = { ...c, loops: cutFlat(c.loops, holes) };
    if (c.layers) {
      row.layers = c.layers.map((l) => { const polys = cutFlat(l.polys, holes); return { ...l, polys, hatch: l.hatch?.length && hatch ? polys.flatMap((p) => hatch(p, l)) : [] }; });
      row.boundaries = (c.boundaries || []).map((b) => ({ ...b, paths: cutPaths(b.paths || [], holes) })).filter((b) => b.paths.length);
    }
    return row;
  });
  return { ...view, cuts: cuts.filter((c) => c.loops.length) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-solid.js — a Cutting solid made from another solid (a mass, an imported solid): the triangle mesh, whether it is
 * closed, and its section by a plane as outlines and as convex pieces (what the flat cut takes away). No DOM, no model.
 *
 *   closedProblem(tris) → '' | 'empty' | 'open'      every edge must be shared by exactly two triangles, turned opposite ways
 *   sectionLoops(tris, o, n, ex, ey) → [[[u, v]…]…]   the outlines where the plane (point o, normal n) cuts the mesh
 *   sectionPieces(tris, o, n, ex, ey) → [convex ccw]  the same area as convex polygons (holes left out of it)
 *   featureEdges(tris, deg) → [[a, b]]                the edges where the surface turns by more than `deg`
 * A tris is [[[x, y, z], [x, y, z], [x, y, z]]…].
 */
import { triangulate } from './ifc/geo-tri.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const key3 = (p) => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100) + ',' + Math.round(p[2] * 100);   // 0.01 mm
const key2 = (p) => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100);

export function closedProblem(tris) {
  if (!tris || tris.length < 4) return 'empty';
  const edges = new Map();   // "a|b" (a < b) → +1 one way, -1 the other; and how many triangles
  for (const t of tris) {
    const k = t.map(key3);
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;   // a sliver with two corners in one place
    for (let i = 0; i < 3; i++) {
      const a = k[i], b = k[(i + 1) % 3], fwd = a < b, id = fwd ? a + '|' + b : b + '|' + a;
      const e = edges.get(id) || [0, 0];
      e[0] += fwd ? 1 : -1; e[1]++; edges.set(id, e);
    }
  }
  if (!edges.size) return 'empty';
  for (const [turn, count] of edges.values()) if (turn !== 0 || count !== 2) return 'open';
  return '';
}

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inRing = (p, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

/** Drop points that lie on the straight line between their neighbours. */
function tidy(ring) {
  const out = ring.slice();
  for (let i = 0; i < out.length && out.length > 3;) {
    const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(cr) <= 1e-6 * (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1)) out.splice(i, 1); else i++;
  }
  return out;
}

export function sectionLoops(tris, o, n, ex, ey) {
  const len = Math.hypot(...n) || 1, N = n.map((v) => v / len);
  const segs = [];
  for (const t of tris) {
    // a corner exactly on the plane counts as just above it, the same for every triangle that shares it
    const d = t.map((p) => { const v = dot(sub(p, o), N); return Math.abs(v) < 1e-4 ? 1e-4 : v; });
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if ((d[i] > 0) === (d[j] > 0)) continue;
      // from the lower-keyed corner, so both triangles of an edge get the very same point
      const [p, q, dp, dq] = key3(t[i]) < key3(t[j]) ? [t[i], t[j], d[i], d[j]] : [t[j], t[i], d[j], d[i]];
      const s = dp / (dp - dq), at = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * s);
      pts.push([dot(at, ex), dot(at, ey)]);
    }
    if (pts.length === 2 && key2(pts[0]) !== key2(pts[1])) segs.push(pts);
  }
  const at = new Map();
  segs.forEach((s, i) => { for (const p of s) { const k = key2(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  const used = new Array(segs.length).fill(false), loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const loop = [segs[i][0]];
    let end = segs[i][1];
    const start = key2(segs[i][0]);
    while (key2(end) !== start) {
      loop.push(end);
      const next = (at.get(key2(end)) || []).find((j) => !used[j]);
      if (next === undefined) break;
      used[next] = true;
      end = key2(segs[next][0]) === key2(end) ? segs[next][1] : segs[next][0];
    }
    if (key2(end) === start && loop.length >= 3) { const r = tidy(loop); if (r.length >= 3 && Math.abs(area2(r)) > 1) loops.push(r); }
  }
  return loops;
}

const convexAt = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= -1e-6 * (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
/** Join neighbouring triangles while the joined polygon stays convex (fewer pieces: fewer splits in the wall's faces). */
function joinConvex(polys) {
  const list = polys.slice();
  let joined = list.length < 600;   // a very dense section stays as triangles
  while (joined) {
    joined = false;
    const by = new Map();
    for (let i = 0; i < list.length && !joined; i++) {
      const p = list[i];
      for (let e = 0; e < p.length && !joined; e++) {
        const a = key2(p[e]), b = key2(p[(e + 1) % p.length]), other = by.get(b + '|' + a);
        if (!other) { by.set(a + '|' + b, [i, e]); continue; }
        const [j, f] = other, q = list[j];
        if (j === i) continue;
        // p from the shared edge's end round to its start, then q's corners between them
        const merged = [];
        for (let k = 1; k <= p.length; k++) merged.push(p[(e + k) % p.length]);
        for (let k = 2; k < q.length; k++) merged.push(q[(f + k) % q.length]);
        if (!merged.every((v, k) => convexAt(merged[(k + merged.length - 1) % merged.length], v, merged[(k + 1) % merged.length]))) continue;
        list[j] = merged; list.splice(i, 1); joined = true;
      }
    }
  }
  return list.map(tidy);
}

export function sectionPieces(tris, o, n, ex, ey) {
  const loops = sectionLoops(tris, o, n, ex, ey);
  if (!loops.length) return [];
  const depth = loops.map((l, i) => loops.filter((m, j) => j !== i && inRing(l[0], m)).length);
  const out = [];
  loops.forEach((outer, i) => {
    if (depth[i] % 2) return;
    const ccw = (r) => (area2(r) < 0 ? r.slice().reverse() : r), cw = (r) => (area2(r) > 0 ? r.slice().reverse() : r);
    const ring = ccw(outer), holes = loops.filter((h, j) => depth[j] === depth[i] + 1 && inRing(h[0], outer)).map(cw);
    const all = [...ring, ...holes.flat()], idx = triangulate(ring, holes), tri = [];
    for (let k = 0; k + 2 < idx.length; k += 3) { const t = ccw([all[idx[k]], all[idx[k + 1]], all[idx[k + 2]]]); if (Math.abs(area2(t)) > 1e-3) tri.push(t); }
    out.push(...joinConvex(tri));
  });
  return out.filter((p) => p.length >= 3);
}

export function featureEdges(tris, deg = 20) {
  const cos = Math.cos((deg * Math.PI) / 180), edges = new Map();
  for (const t of tris) {
    const m = crossV(sub(t[1], t[0]), sub(t[2], t[0])), l = Math.hypot(...m);
    if (!(l > 1e-6)) continue;
    const nn = m.map((v) => v / l), k = t.map(key3);
    for (let i = 0; i < 3; i++) {
      const a = k[i], b = k[(i + 1) % 3], id = a < b ? a + '|' + b : b + '|' + a;
      const e = edges.get(id);
      if (e) e.n2 = nn; else edges.set(id, { a: t[i], b: t[(i + 1) % 3], n1: nn, n2: null });
    }
  }
  return [...edges.values()].filter((e) => !e.n2 || dot(e.n1, e.n2) < cos).map((e) => [e.a, e.b]);
}

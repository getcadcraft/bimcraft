/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-outline.js — MW.1654: the outline of a roof made from walls. It is the walls' outline under the roof's seed until the roof is given its
 * own (CadCraft_Roof.Points, plan mm of the walls' level, anticlockwise); then its edge settings are keyed by edge number ('@i') only.
 * Pure (no DOM, no IFC). Every reader of such a roof takes its outline here:
 *   roofOutline(r, L) → { poly, holes, area, perimeter } | null      L = storeyLoops(w, the walls' level)
 *   isOwn(r) · edgeWallsFor(r, walls) → the walls that may key an edge ([] for its own outline)
 *   cornerMap(prev, next)  → per new edge, the old edge whose settings it takes (a corner moved, added or removed)
 *   lineMap(prev, next)    → the same for a whole new outline: the old edge on the same line and facing the same way, else null
 *   reshape(r, walls, prev, next, map) → { points, edges, gutters, glazing }      the roof's settings on the new outline
 *   backToWalls(r, walls, outline)     → { edges, gutters, glazing, lost }         and back on the walls' outline
 */
import { loopAt, labelPoint } from './model-rooms.js';
import { parseEdges, formatEdges, edgeWalls } from './res-roof.js';

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; };
const D = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const copy = (p) => p.map((q) => [q[0], q[1]]);

export const isOwn = (r) => Array.isArray(r?.points) && r.points.length >= 3;
export function roofOutline(r, L) {
  if (!isOwn(r)) return loopAt(L.outlines, r.seed) || null;
  const poly = copy(r.points);
  return { poly, holes: [], area: Math.abs(area2(poly)), perimeter: poly.reduce((s, p, i) => s + D(p, poly[(i + 1) % poly.length]), 0) };
}
/** The walls' outline a roof with its own outline goes back to: under its seed, else under the middle of its own outline. */
export function wallsOutline(r, L) { return loopAt(L.outlines, r.seed) || (isOwn(r) ? loopAt(L.outlines, labelPoint(r.points)) : null) || null; }
export const edgeWallsFor = (r, walls) => (isOwn(r) ? [] : walls);

export function cornerMap(prev, next) {
  const n = next.length;
  if (n === prev.length) return next.map((_, i) => i);
  const longer = n > prev.length ? next : prev, shorter = n > prev.length ? prev : next;
  let j = 0;   // the corner that is new (or gone)
  while (j < shorter.length && D(longer[j], shorter[j]) < 0.5) j++;
  if (n > prev.length) return next.map((_, k) => (k < j ? k : j === 0 ? (k === 0 ? prev.length - 1 : k - 1) : k - 1));
  return next.map((_, k) => (k < j - 1 || (k === j - 1) ? k : k < j ? k : k + 1));
}

export function lineMap(prev, next) {
  return next.map((a, i) => {
    const b = next[(i + 1) % next.length], L = D(a, b);
    if (L < 1) return null;
    let best = null, most = 0;
    for (let j = 0; j < prev.length; j++) {
      const c = prev[j], d = prev[(j + 1) % prev.length], M = D(c, d);
      if (M < 1) continue;
      const u = [(d[0] - c[0]) / M, (d[1] - c[1]) / M];
      const off = (p) => Math.abs(u[0] * (p[1] - c[1]) - u[1] * (p[0] - c[0]));
      if (off(a) > 5 || off(b) > 5 || u[0] * (b[0] - a[0]) + u[1] * (b[1] - a[1]) <= 0) continue;
      const s = (p) => u[0] * (p[0] - c[0]) + u[1] * (p[1] - c[1]);
      const over = Math.min(M, s(b)) - Math.max(0, s(a));
      if (over >= Math.min(L, M) / 2 && over > most) { most = over; best = j; }
    }
    return best;
  });
}

/** Each old edge's own setting (or null), whatever it was keyed by. */
function perEdge(r, walls, outline) {
  const map = parseEdges(r.edges), gables = new Set(r.gables || []);
  const guids = isOwn(r) ? [] : edgeWalls(outline, walls);
  return outline.map((_, i) => map.get(guids[i] || '@' + i) || (gables.has(i) && !map.size ? { kind: 'gable' } : null));
}
/** Gutters (picked edges and outlets) and glazing (picked edges) name edges by number: carried to the new outline. */
function carried(r, prev, next, map) {
  const from = (old) => map.map((j, i) => (j === old ? i : null)).filter((i) => i !== null);
  const edgeList = (list) => map.map((j, i) => (j !== null && list.includes(j) ? i : null)).filter((i) => i !== null);
  let gutters = r.gutters || null, glazing = r.glazing || null;
  if (gutters) {
    const outlets = [];
    for (const o of gutters.outlets || []) {
      const a = prev[o.edge], b = prev[(o.edge + 1) % prev.length];
      if (!a) continue;
      const at = [a[0] + (b[0] - a[0]) * o.t, a[1] + (b[1] - a[1]) * o.t];
      let best = null;
      for (const i of from(o.edge)) {
        const c = next[i], d = next[(i + 1) % next.length], L2 = D(c, d) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((at[0] - c[0]) * (d[0] - c[0]) + (at[1] - c[1]) * (d[1] - c[1])) / L2));
        const far = D(at, [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]);
        if (!best || far < best.far) best = { far, edge: i, t: Math.round(t * 10000) / 10000 };
      }
      if (best) outlets.push({ edge: best.edge, t: best.t });
    }
    const edges = Array.isArray(gutters.edges) ? edgeList(gutters.edges) : 'all';
    gutters = { ...gutters, edges, outlets };
  }
  if (glazing && Array.isArray(glazing.edges)) {
    const edges = edgeList(glazing.edges);
    glazing = edges.length ? { ...glazing, edges } : null;
  }
  return { gutters, glazing };
}

/** prev → next: `map[i]` = the old edge new edge i takes after. The result is anticlockwise (the settings turn with it). */
export function reshape(r, walls, prev, next, map) {
  const old = perEdge(r, walls, prev);
  let points = copy(next), m = map.slice();
  if (area2(points) < 0) {
    const n = points.length;
    points = points.reverse();
    m = points.map((_, k) => map[(((n - 2 - k) % n) + n) % n]);
  }
  const edges = new Map();
  m.forEach((j, i) => { if (j !== null && old[j]) edges.set('@' + i, { ...old[j] }); });
  return { points, edges: formatEdges(edges), ...carried(r, prev, points, m) };
}

export function backToWalls(r, walls, outline) {
  const prev = r.points, map = lineMap(prev, outline.poly), old = perEdge(r, walls, prev), guids = edgeWalls(outline.poly, walls);
  const edges = new Map(), used = new Set();
  map.forEach((j, i) => {
    const key = guids[i] || '@' + i;
    if (j !== null && old[j] && !edges.has(key)) { edges.set(key, { ...old[j] }); used.add(j); }
  });
  const lost = old.filter((e, j) => e && !used.has(j)).length;
  return { edges: formatEdges(edges), lost, ...carried(r, prev, outline.poly, map) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-falls.js — a floor finish that falls to floor drains and channel drains (0.14 MW.152). Pure: no DOM, no model, plan
 * millimetres. Tests: bin/test-bimcraft.mjs --falls. The element it is written as is in floor-falls-model.js.
 *
 * The finish's thickness at a point is least + fall × (the straight distance in plan to the NEAREST drain). It is not the way
 * round an opening or a re-entrant corner, and this is a drawing aid, not a drainage calculation.
 *
 *   cleanFalls(f, outline, openings) → { fall, least, limit, grid, drains } | null
 *   onFloor(p, outline, openings) → bool · drainOnFloor(drain, outline, openings) → bool
 *   nearest(drains, p) → { i, d, foot } · heightAt(falls, p) → mm
 *   fallsMesh(outline, openings, falls) → { top: { points, tris }, closed: { points, tris },
 *                                           stats: { atDrain, thickest, highestAt, volume, area }, ridges, arrows }
 *   parseFall(text) → rise over run | null · ratioText(fall) → "1:80" · percentText(fall) → "1.25 %"
 *   edgeSlopeCorners(outline, edgeIndex, high, fall) → corner heights of a top that slopes from one edge
 *
 * The plan mesh is our own: the outline and openings (their corners) are ear-clipped with a bridge to each opening, every other
 * point (along the edges and the channels, the drains, a grid inside) splits the triangle or edge it lands on, and inner edges
 * are flipped until Delaunay. Ridges are found on that mesh: where the nearest drain differs along an edge, the point where the
 * two distances are equal is found by halving, and the points of each triangle are joined.
 */

export const FALLS_PSET = 'CadCraft_FloorFalls';
export const FALLS_DEFAULTS = { fall: 1 / 80, least: 20, limit: 100, grid: 150 };
export const FALLS_IMPERIAL = { fall: 1 / 48, least: 0.75 * 25.4, limit: 4 * 25.4, grid: 6 * 25.4 };
export const FALL_RANGE = [1 / 200, 1 / 10], LEAST_RANGE = [5, 200], MAX_DRAINS = 12;
const ON = 1;            // a drain this close to an edge is on the floor
const SAME = 1;          // two mesh points closer than this are one
const MAX_INNER = 5000;  // inner grid points at most: a large floor gets a coarser grid

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segPoint(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return [a[0] + dx * t, a[1] + dy * t];
}
const edgesOf = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
const toRing = (p, ring) => Math.min(...edgesOf(ring).map(([a, b]) => dist(p, segPoint(p, a, b))));
function inRing(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** On the floor: inside the outline or on its edge, and not inside an opening (its edge counts as floor). */
export function onFloor(p, outline, openings = []) {
  if (!inRing(p, outline) && toRing(p, outline) > ON) return false;
  return !openings.some((h) => inRing(p, h) && toRing(p, h) > ON);
}
export function drainOnFloor(d, outline, openings = []) {
  if (d.kind === 'point') return onFloor(d.at, outline, openings);
  const L = dist(d.a, d.b), n = Math.max(2, Math.ceil(L / 25));
  for (let k = 0; k <= n; k++) if (!onFloor([d.a[0] + (d.b[0] - d.a[0]) * k / n, d.a[1] + (d.b[1] - d.a[1]) * k / n], outline, openings)) return false;
  return true;
}

const pt = (q) => Array.isArray(q) && q.length === 2 && q.every((v) => typeof v === 'number' && Number.isFinite(v));
function cleanDrain(d) {
  if (d?.kind === 'point' && pt(d.at)) return { kind: 'point', at: [d.at[0], d.at[1]] };
  if (d?.kind === 'channel' && pt(d.a) && pt(d.b) && dist(d.a, d.b) >= 50) return { kind: 'channel', a: [d.a[0], d.a[1]], b: [d.b[0], d.b[1]] };
  return null;
}
const within = (v, [lo, hi]) => Number.isFinite(v) && v >= lo - 1e-12 && v <= hi + 1e-12;
/** The settings, every drain checked against the floor; null when anything is out of range or off the floor. */
export function cleanFalls(f, outline, openings = []) {
  if (f?.mode === 'heights') return checkHeights(f, outline, openings).clean || null;
  if (!f || !Array.isArray(f.drains) || !f.drains.length || f.drains.length > MAX_DRAINS) return null;
  const s = { ...FALLS_DEFAULTS, ...f };
  if (!within(s.fall, FALL_RANGE) || !within(s.least, LEAST_RANGE) || !within(s.limit, [1, 2000]) || !within(s.grid, [25, 1000])) return null;
  const drains = f.drains.map(cleanDrain);
  if (drains.some((d) => !d || (outline && !drainOnFloor(d, outline, openings)))) return null;
  return { fall: s.fall, least: s.least, limit: s.limit, grid: s.grid, drains };
}

export function nearest(drains, p) {
  let best = null;
  drains.forEach((d, i) => {
    const foot = d.kind === 'point' ? d.at : segPoint(p, d.a, d.b), r = dist(p, foot);
    if (!best || r < best.d) best = { i, d: r, foot };
  });
  return best;
}
export const heightAt = (falls, p, outline, openings) => (falls.mode === 'heights' ? heightsAt(falls, p, outline, openings) : falls.least + falls.fall * nearest(falls.drains, p).d);

// ------------------------------------------------------------------------------------------------------------ the plan mesh
const area2 = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
const turned = (r, ccw) => ((area2(r) > 0) === ccw ? r.slice() : r.slice().reverse());
/** Corners that lie on the straight line of their neighbours are left out of the first triangles (they are put back as edge points). */
function corners(r) {
  const out = r.filter((q, i) => dist(q, r[(i + 1) % r.length]) > SAME);
  for (let i = 0; out.length > 3 && i < out.length; i++) {
    const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
    if (dist(b, segPoint(b, a, c)) < 0.01) { out.splice(i, 1); i = -1; }
  }
  return out;
}
function segCross(a, b, c, d) {
  const o1 = cross(a, b, c), o2 = cross(a, b, d), o3 = cross(c, d, a), o4 = cross(c, d, b);
  if (((o1 > 1e-7 && o2 < -1e-7) || (o1 < -1e-7 && o2 > 1e-7)) && ((o3 > 1e-7 && o4 < -1e-7) || (o3 < -1e-7 && o4 > 1e-7))) return true;
  const on = (p, q, r) => dist(r, segPoint(r, p, q)) < 0.01 && dist(r, p) > 0.01 && dist(r, q) > 0.01;
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}
/** One ring of point numbers: each opening joined to the outline by the shortest clear line, taken there and back. */
function bridge(P, outer, holes) {
  let ring = outer.slice();
  const rest = holes.slice().sort((a, b) => Math.max(...b.map((i) => P[i][0])) - Math.max(...a.map((i) => P[i][0])));
  while (rest.length) {
    const hole = rest.shift();
    const walls = [ring, hole, ...rest].flatMap((r) => r.map((i, k) => [P[i], P[r[(k + 1) % r.length]]]));
    const tries = [];
    for (let h = 0; h < hole.length; h++) for (let o = 0; o < ring.length; o++) tries.push([dist(P[hole[h]], P[ring[o]]), h, o]);
    tries.sort((a, b) => a[0] - b[0]);
    const clear = ([, h, o]) => {
      const a = P[hole[h]], b = P[ring[o]];
      if (walls.some(([c, d]) => segCross(a, b, c, d))) return false;
      return leavesInward(P, ring, o, a);   // matters where a corner is used twice
    };
    const t = tries.find(clear) || tries[0];
    const [, h, o] = t;
    const loop = [...hole.slice(h), ...hole.slice(0, h), hole[h]];
    ring = [...ring.slice(0, o + 1), ...loop, ring[o], ...ring.slice(o + 1)];
  }
  return ring;
}
/** Does the line from ring corner `k` towards `to` leave it into the floor (anticlockwise ring: the floor is on the left)? */
function leavesInward(P, ring, k, to) {
  const prev = P[ring[(k + ring.length - 1) % ring.length]], here = P[ring[k]], next = P[ring[(k + 1) % ring.length]];
  const l1 = cross(prev, here, to) > 1e-7, l2 = cross(here, next, to) > 1e-7;
  return cross(prev, here, next) >= -1e-7 ? l1 && l2 : l1 || l2;
}
function earClip(P, ring) {
  const r = ring.slice(), out = [];
  const inTri = (p, a, b, c) => cross(a, b, p) >= -1e-7 && cross(b, c, p) >= -1e-7 && cross(c, a, p) >= -1e-7;
  let guard = r.length * r.length + 10;
  while (r.length > 3 && guard-- > 0) {
    let cut = -1;
    for (let k = 0; k < r.length && cut < 0; k++) {
      const i = r[(k + r.length - 1) % r.length], j = r[k], l = r[(k + 1) % r.length];
      if (i === l || cross(P[i], P[j], P[l]) <= 1e-7) continue;
      if (r.some((q) => q !== i && q !== j && q !== l && inTri(P[q], P[i], P[j], P[l]))) continue;
      // a bridged corner is in the ring twice: the new edge has to leave THIS use of each end into the floor and cross nothing
      if (!leavesInward(P, r, (k + r.length - 1) % r.length, P[l]) || !leavesInward(P, r, (k + 1) % r.length, P[i])) continue;
      if (r.some((a, m) => { const b = r[(m + 1) % r.length]; return a !== i && a !== l && b !== i && b !== l && segCross(P[i], P[l], P[a], P[b]); })) continue;
      cut = k;
    }
    if (cut < 0) cut = r.findIndex((j, k) => Math.abs(cross(P[r[(k + r.length - 1) % r.length]], P[j], P[r[(k + 1) % r.length]])) <= 1e-7);   // a flat or doubled-back corner
    if (cut < 0) break;
    const i = r[(cut + r.length - 1) % r.length], j = r[cut], l = r[(cut + 1) % r.length];
    if (cross(P[i], P[j], P[l]) > 1e-7) out.push([i, j, l]);
    r.splice(cut, 1);
  }
  if (r.length === 3 && cross(P[r[0]], P[r[1]], P[r[2]]) > 1e-7) out.push([r[0], r[1], r[2]]);
  return out;
}
/** Triangles with their directed edges, so the neighbour across an edge is found at once. */
function triMesh(P) {
  const tris = [], edge = new Map();
  const key = (a, b) => a * 1e7 + b;
  const fixed = new Set();   // edges a fold line lies on: never flipped (heights mode)
  const fixKey = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
  const set = (t, v) => { tris[t] = v; for (let k = 0; k < 3; k++) edge.set(key(v[k], v[(k + 1) % 3]), t); };
  const unset = (t) => { const v = tris[t]; for (let k = 0; k < 3; k++) edge.delete(key(v[k], v[(k + 1) % 3])); };
  const third = (t, a, b) => tris[t].find((v) => v !== a && v !== b);
  function inCircle(a, b, c, d) {
    const ax = P[a][0] - P[d][0], ay = P[a][1] - P[d][1], bx = P[b][0] - P[d][0], by = P[b][1] - P[d][1], cx = P[c][0] - P[d][0], cy = P[c][1] - P[d][1];
    const A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy;
    const det = ax * (by * C - B * cy) - ay * (bx * C - B * cx) + A * (bx * cy - by * cx);
    return det > 1e-9 * (A + B + C) * (A + B + C);
  }
  function legalize(stack) {
    let guard = 200000;
    while (stack.length && guard-- > 0) {
      const [a, b] = stack.pop(), t = edge.get(key(a, b)), u = edge.get(key(b, a));
      if (t === undefined || u === undefined) continue;   // an edge of the floor stays
      if (fixed.size && fixed.has(fixKey(a, b))) continue;
      const c = third(t, a, b), d = third(u, a, b);
      if (!inCircle(a, b, c, d) || cross(P[a], P[d], P[c]) <= 1e-6 || cross(P[b], P[c], P[d]) <= 1e-6) continue;
      unset(t); unset(u);
      set(t, [a, d, c]); set(u, [b, c, d]);
      stack.push([a, d], [d, b], [b, c], [c, a]);
    }
  }
  /** Add a point: split the triangle (or the edge, and the triangle across it) it lands on. */
  function insert(p) {
    let best = -1, bestIn = -Infinity;
    for (let t = 0; t < tris.length; t++) {
      const [a, b, c] = tris[t];
      let m = Infinity;
      for (const [i, j] of [[a, b], [b, c], [c, a]]) { m = Math.min(m, cross(P[i], P[j], p) / (dist(P[i], P[j]) || 1)); if (m < bestIn) break; }
      if (m > bestIn) { bestIn = m; best = t; if (m > 0.02) break; }
    }
    if (best < 0 || bestIn < -ON - 0.5) return -1;
    const v = tris[best];
    const same = v.find((i) => dist(P[i], p) < SAME);
    if (same !== undefined) return same;
    const n = P.push([p[0], p[1]]) - 1;
    let on = -1;
    for (let k = 0; k < 3; k++) if (dist(p, segPoint(p, P[v[k]], P[v[(k + 1) % 3]])) < 0.05) on = k;
    if (on < 0) {
      const [a, b, c] = v;
      unset(best);
      set(best, [a, b, n]); set(tris.length, [b, c, n]); set(tris.length, [c, a, n]);
      legalize([[a, b], [b, c], [c, a]]);
      return n;
    }
    const a = v[on], b = v[(on + 1) % 3], c = v[(on + 2) % 3], u = edge.get(key(b, a));
    unset(best);
    const d = u === undefined ? null : third(u, a, b);
    if (u !== undefined) unset(u);
    set(best, [a, n, c]); set(tris.length, [n, b, c]);
    if (u !== undefined) { set(u, [b, n, d]); set(tris.length, [n, a, d]); }
    legalize(d === null ? [[c, a], [b, c]] : [[c, a], [b, c], [a, d], [d, b]]);
    return n;
  }
  /** The directed edges with no triangle on the other side: the floor's rim and its openings'. */
  const rim = () => tris.flatMap((v) => [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]).filter(([a, b]) => !edge.has(key(b, a)));
  /** The triangles round vertex v, each as [v, p, q] anticlockwise, and whether the edge a-b is in the mesh. */
  const around = (v) => tris.filter((t) => t.includes(v)).map((t) => { const k = t.indexOf(v); return [v, t[(k + 1) % 3], t[(k + 2) % 3]]; });
  const has = (a, b) => edge.has(key(a, b)) || edge.has(key(b, a));
  return { tris, set, insert, legalize, rim, fixed, fixKey, around, has };
}

function planMesh(outline, openings, falls) {
  const ox = Math.min(...outline.map((q) => q[0])), oy = Math.min(...outline.map((q) => q[1]));
  const loc = (q) => [q[0] - ox, q[1] - oy];   // near the floor's own corner: full precision far from the origin
  const out = turned(outline.map(loc), true), holes = openings.map((h) => turned(h.map(loc), false));
  const area = area2(out) + holes.reduce((s, h) => s + area2(h), 0);
  const grid = Math.max(falls.grid, Math.sqrt(Math.max(area, 0) / MAX_INNER));
  const P = [];
  const add = (r) => r.map((q) => P.push(q) - 1);
  const first = earClip(P, bridge(P, add(corners(out)), holes.map((h) => add(corners(h)))));
  const M = triMesh(P);
  for (const v of first) M.set(M.tris.length, v);
  M.legalize(first.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]]));
  const along = (a, b, step) => { const n = Math.max(1, Math.ceil(dist(a, b) / step)); for (let k = 0; k <= n; k++) M.insert([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); };
  const drains = falls.drains.map((d) => (d.kind === 'point' ? { kind: 'point', at: loc(d.at) } : { kind: 'channel', a: loc(d.a), b: loc(d.b) }));
  // the drains first (they are kept as they are), then the corners and edges, then the grid clear of both
  for (const d of drains) if (d.kind === 'point') M.insert(d.at); else along(d.a, d.b, grid / 2);
  for (const ring of [out, ...holes]) for (const [a, b] of edgesOf(ring)) along(a, b, grid);
  const hole0 = holes.map((h) => turned(h, true));
  const x1 = Math.max(...out.map((q) => q[0])), y1 = Math.max(...out.map((q) => q[1]));
  for (let j = 1; j * grid < y1; j++) for (let i = 1; i * grid < x1; i++) {
    const p = [i * grid, j * grid];
    if (!inRing(p, out) || hole0.some((h) => inRing(p, h))) continue;
    if ([out, ...hole0].some((r) => toRing(p, r) < grid * 0.3) || nearest(drains, p).d < grid * 0.3) continue;
    M.insert(p);
  }
  return { P, M, drains, out, holes: hole0, ox, oy, grid };
}

// ------------------------------------------------------------------------------------------------------------ ridges and arrows
function ridgesOf(P, tris, drains) {
  const at = P.map((p) => nearest(drains, p).i);
  const dTo = (i, p) => nearest([drains[i]], p).d;
  const cache = new Map();
  const crossing = (a, b) => {
    const [i, j] = a < b ? [a, b] : [b, a], k = i + '_' + j;
    if (!cache.has(k)) {
      let lo = P[i], hi = P[j];
      for (let n = 0; n < 40; n++) {
        const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
        if (dTo(at[i], m) - dTo(at[j], m) <= 0) lo = m; else hi = m;
      }
      cache.set(k, lo);
    }
    return cache.get(k);
  };
  const segs = [];
  for (const v of tris) {
    const q = [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]].filter(([a, b]) => at[a] !== at[b]).map(([a, b]) => crossing(a, b));
    if (q.length === 2) segs.push([q[0], q[1]]);
    else if (q.length === 3) { const c = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3]; for (const e of q) segs.push([e, c]); }
  }
  return joinStraight(segs.filter(([a, b]) => dist(a, b) > 0.01));
}
/** Pieces that run on in the same straight line become one. */
function joinStraight(segs) {
  const key = (p) => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20);
  const ends = new Map(), list = segs.map((s) => s.slice());
  list.forEach((s, i) => { for (const p of s) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const used = new Set(), out = [];
  const walk = (from, tip) => {
    for (;;) {
      const here = ends.get(key(tip)) || [];
      const next = here.length === 2 ? here.find((i) => !used.has(i)) : undefined;
      if (next === undefined) return tip;
      const s = list[next], far = key(s[0]) === key(tip) ? s[1] : s[0];
      if (dist(tip, segPoint(tip, from, far)) > 0.6) return tip;
      used.add(next); tip = far;
    }
  };
  list.forEach((s, i) => {
    if (used.has(i)) return;
    used.add(i);
    const b = walk(s[0], s[1]), a = walk(b, s[0]);
    out.push([a, b]);
  });
  return out;
}
/** Arrows down the fall: for each drain, one in each quarter round a point drain (each side of a channel) that has floor. */
function arrowsOf(points, drains, fall) {
  const near = points.map((p) => nearest(drains, p));
  const out = [];
  drains.forEach((d, i) => {
    const groups = new Map(), all = [];
    const mid = d.kind === 'point' ? d.at : [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2];
    points.forEach((p, k) => {
      if (near[k].i !== i) return;
      all.push(k);
      const dx = p[0] - mid[0], dy = p[1] - mid[1];
      let g;
      if (d.kind === 'point') { if (Math.abs(dx) < 1 || Math.abs(dy) < 1) return; g = (dx > 0 ? 'e' : 'w') + (dy > 0 ? 'n' : 's'); }
      else { const s = cross(d.a, d.b, p) / dist(d.a, d.b); if (Math.abs(s) < 1) return; g = s > 0 ? 'l' : 'r'; }
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(k);
    });
    if (!groups.size) groups.set('all', all);
    for (const ks of groups.values()) {
      const far = Math.max(0, ...ks.map((k) => near[k].d));
      if (far < 250) continue;
      const k = ks.filter((j) => near[j].d >= far - 1).sort((a, b) => dist(points[a], mid) - dist(points[b], mid))[0];
      const p = points[k], f = near[k].foot;
      out.push({ at: [f[0] + (p[0] - f[0]) * 0.6, f[1] + (p[1] - f[1]) * 0.6], dir: [(f[0] - p[0]) / near[k].d, (f[1] - p[1]) / near[k].d], fall, reach: near[k].d, drain: i });
    }
  });
  return out;
}
/** The point of the floor farthest from every drain, refined from the best mesh points by small steps. */
function farthest(candidates, drains, out, holes, step) {
  const d = (p) => nearest(drains, p).d;
  const best = candidates.map((p) => [d(p), p]).sort((a, b) => b[0] - a[0]).slice(0, 12);
  let top = best[0];
  for (const start of best) {
    let [v, p] = start, s = step;
    for (let n = 0; s > 0.005 && n < 400; n++) {
      let moved = false;
      for (let a = 0; a < 16; a++) {
        const q = [p[0] + Math.cos(a * Math.PI / 8) * s, p[1] + Math.sin(a * Math.PI / 8) * s];
        if (d(q) <= v + 1e-9 || (!inRing(q, out) && toRing(q, out) > 0.001) || holes.some((h) => inRing(q, h) && toRing(q, h) > 0.001)) continue;
        v = d(q); p = q; moved = true; break;
      }
      if (!moved) s /= 2;
    }
    if (v > top[0]) top = [v, p];
  }
  return { d: top[0], p: top[1] };
}

// ------------------------------------------------------------------------------------------------------------ the finish
export function fallsMesh(outline, openings, falls) {
  if (falls.mode === 'heights') return heightsMesh(outline, openings, falls);
  const { P, M, drains, out, holes, ox, oy, grid } = planMesh(outline, openings, falls);
  const back = (q) => [q[0] + ox, q[1] + oy];
  const z = P.map((p) => falls.least + falls.fall * nearest(drains, p).d);
  const tris = M.tris.map((v) => v.slice());
  let volume = 0, area = 0;
  for (const [a, b, c] of tris) { const s = cross(P[a], P[b], P[c]) / 2; area += s; volume += s * (z[a] + z[b] + z[c]) / 3; }
  const top = P.map((p, i) => [...back(p), z[i]]);
  const n = top.length, closedPoints = [...top, ...top.map((q) => [q[0], q[1], 0])], closed = [];
  for (const [a, b, c] of tris) closed.push([a, b, c], [n + a, n + c, n + b]);
  for (const [a, b] of M.rim()) closed.push([n + a, n + b, b], [n + a, b, a]);
  const ridges = drains.length > 1 ? ridgesOf(P, tris, drains) : [];
  const used = [...new Set(tris.flat())].map((i) => P[i]);
  const high = farthest([...used, ...ridges.flat()], drains, out, holes, grid);
  return {
    top: { points: top, tris },
    closed: { points: closedPoints, tris: closed },
    stats: { atDrain: falls.least, thickest: falls.least + falls.fall * high.d, highestAt: back(high.p), volume, area },
    ridges: ridges.map((s) => s.map(back)),
    arrows: arrowsOf(used, drains, falls.fall).map((a) => ({ ...a, at: back(a.at) })),
  };
}

// ------------------------------------------------------------------------------------------------------------ heights you set
/*
 * The second way to shape the finish: heights typed at points, at the outline's corners and along fold lines.
 *   falls = { mode: 'heights', least, limit, edge, points: [{ p: [x, y], h }], corners: [h | null per outline corner],
 *             lines: [{ a, b }] }      a, b: 'p<n>' (a point) or 'c<n>' (an outline corner), numbered from 0
 * Heights are above the floor's top, never under `least`. The plan mesh takes the corners, the points and the lines as fixed
 * edges (a line is put in as edges and never flipped across); the height inside a triangle is the plane through its three
 * corners. A fold line across an opening is cut by it. An opening's own corners take the height of the surface without it.
 */
export const HEIGHTS_EDGE = 40, HEIGHTS_EDGE_IMPERIAL = 1.5 * 25.4;
export const MAX_POINTS = 60, MAX_LINES = 80;
const APART = 25;   // two height points (or a point and a corner) closer than this are one place
const refIndex = (r) => (typeof r === 'string' && /^[pc]\d+$/.test(r) ? [r[0], Number(r.slice(1))] : null);
const lineCross = (a, b, c, d) => {
  const o1 = cross(a, b, c), o2 = cross(a, b, d), o3 = cross(c, d, a), o4 = cross(c, d, b);
  return ((o1 > 1e-7 && o2 < -1e-7) || (o1 < -1e-7 && o2 > 1e-7)) && ((o3 > 1e-7 && o4 < -1e-7) || (o3 < -1e-7 && o4 > 1e-7));
};
/** { mode } or null for the other way. */
export const modeOf = (f) => (f?.mode === 'heights' ? 'heights' : 'drains');
/** Where a reference sits. */
export function refPoint(f, outline, r) {
  const x = refIndex(r);
  if (!x) return null;
  if (x[0] === 'p') return f.points?.[x[1]]?.p || null;
  return outline[x[1]] || null;
}
/** The heights settings checked against the floor → { clean } or { err: { key, n, what } } (what: 'edge' | 'point' | 'corner' | 'line'). */
export function checkHeights(f, outline, openings = [], range = null) {   // range { lo, hi }: MW.1655, a shaped slab: up or down from the slab's top
  const bad = (key, what, n = 0) => ({ err: { key, what, n } });
  if (!f || f.mode !== 'heights') return bad('model.err.heights.mode', 'edge');
  const s = { ...FALLS_DEFAULTS, ...f };
  if (!range && !within(s.least, LEAST_RANGE)) return bad('model.err.falls.least', 'edge');
  if (!range && !within(s.limit, [1, 2000])) return bad('model.err.falls.limit', 'edge');
  if (range) s.least = range.lo;
  const hi = range ? range.hi : 2000;
  const edge = Number.isFinite(f.edge) ? f.edge : Math.max(HEIGHTS_EDGE, s.least);
  if (!(edge >= s.least - 1e-9) || edge > hi) return bad('model.err.heights.below', 'edge');
  const pts = Array.isArray(f.points) ? f.points : [];
  if (pts.length > MAX_POINTS) return bad('model.err.heights.many', 'point');
  const points = [];
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i];
    if (!q || !pt(q.p) || !Number.isFinite(q.h)) return bad('model.err.heights.point', 'point', i + 1);
    if (!(q.h >= s.least - 1e-9) || q.h > hi) return bad('model.err.heights.below', 'point', i + 1);
    if (outline && !onFloor(q.p, outline, openings)) return bad('model.err.heights.off', 'point', i + 1);
    for (let j = 0; j < i; j++) if (dist(q.p, points[j].p) < APART) return bad('model.err.heights.same', 'point', i + 1);
    if (outline && outline.some((c) => dist(c, q.p) < APART)) return bad('model.err.heights.same', 'point', i + 1);
    points.push({ p: [q.p[0], q.p[1]], h: q.h });
  }
  const n = outline ? outline.length : (f.corners || []).length;
  const corners = [];
  for (let i = 0; i < n; i++) {
    const h = f.corners?.[i];
    if (h === null || h === undefined) { corners.push(null); continue; }
    if (!Number.isFinite(h) || h > hi) return bad('model.err.heights.point', 'corner', i + 1);
    if (!(h >= s.least - 1e-9)) return bad('model.err.heights.below', 'corner', i + 1);
    corners.push(h);
  }
  const rawLines = Array.isArray(f.lines) ? f.lines : [];
  if (rawLines.length > MAX_LINES) return bad('model.err.heights.many', 'line');
  const lines = [], seen = new Set();
  for (let i = 0; i < rawLines.length; i++) {
    const a = rawLines[i]?.a, b = rawLines[i]?.b;
    const A = outline ? refPoint({ points }, outline, a) : [0, 0], B = outline ? refPoint({ points }, outline, b) : [1, 1];
    const ia = refIndex(a), ib = refIndex(b);
    if (!A || !B || !ia || !ib) return bad('model.err.heights.line', 'line', i + 1);
    if (ia[0] === 'c' && ia[1] >= n || ib[0] === 'c' && ib[1] >= n) return bad('model.err.heights.line', 'line', i + 1);
    const k = [a, b].sort().join('-');
    if (a === b || seen.has(k) || (outline && dist(A, B) < APART)) return bad('model.err.heights.line', 'line', i + 1);
    seen.add(k);
    lines.push({ a, b });
  }
  if (outline) {
    for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) {
      const L = [lines[i], lines[j]];
      if (new Set([L[0].a, L[0].b, L[1].a, L[1].b]).size < 4) continue;   // they meet at an end: fine
      const [A, B, C, D] = [refPoint({ points }, outline, L[0].a), refPoint({ points }, outline, L[0].b), refPoint({ points }, outline, L[1].a), refPoint({ points }, outline, L[1].b)];
      if (lineCross(A, B, C, D)) return bad('model.err.heights.cross', 'line', i + 1);
    }
  }
  const slope = cleanSlope(f.slope, n);
  return { clean: { mode: 'heights', fall: s.fall, least: s.least, limit: s.limit, grid: s.grid, edge, points, corners, lines, ...(slope ? { slope } : {}) } };
}

/**
 * A slope from one edge of the outline (edge i runs from corner i to corner i+1): every corner's height is `high` less `fall` times
 * its distance square to the line of that edge; a corner behind the line takes `high`. → { corners: [h per corner] }, or
 * { err: 'edge' | 'fall' | 'limit' | 'below', n } (n: the corner, from 1, that would be under `least`; 0: `high` itself).
 */
export function edgeSlopeCorners(outline, edgeIndex, high, fall, { least = FALLS_DEFAULTS.least, limit = FALLS_DEFAULTS.limit } = {}) {
  const a = outline?.[edgeIndex], b = outline?.[(edgeIndex + 1) % (outline?.length || 1)];
  if (!a || !b || dist(a, b) < 1) return { err: 'edge', n: 0 };
  if (!(fall >= FALL_RANGE[0] - 1e-12 && fall <= FALL_RANGE[1] + 1e-12)) return { err: 'fall', n: 0 };
  if (!Number.isFinite(high) || high > limit + 1e-9 || high > 2000) return { err: 'limit', n: 0 };
  if (!(high >= least - 1e-9)) return { err: 'below', n: 0 };
  const n = inward(outline, edgeIndex), corners = [];
  for (let i = 0; i < outline.length; i++) {
    const d = (outline[i][0] - a[0]) * n[0] + (outline[i][1] - a[1]) * n[1];
    const h = Math.round((high - fall * Math.max(0, d)) * 1e6) / 1e6;
    if (!(h >= least - 1e-9)) return { err: 'below', n: i + 1 };
    corners.push(h);
  }
  return { corners };
}
/** The unit normal of edge i that points into the outline (either winding). */
function inward(outline, i) {
  const a = outline[i], b = outline[(i + 1) % outline.length], l = dist(a, b), s = area2(outline) > 0 ? 1 : -1;
  return [-(b[1] - a[1]) / l * s, (b[0] - a[0]) / l * s];
}
/** The plan arrow of such a slope: square to the edge, down the fall, on the floor. → { at, dir, fall, reach } or null. */
export function edgeSlopeArrow(outline, openings, edgeIndex, fall) {
  const a = outline?.[edgeIndex], b = outline?.[(edgeIndex + 1) % (outline?.length || 1)];
  if (!a || !b || dist(a, b) < 1) return null;
  const n = inward(outline, edgeIndex), deep = Math.max(0, ...outline.map((c) => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]));
  for (const along of [0.5, 0.25, 0.75]) for (const out of [0.5, 0.25, 0.1]) {
    const at = [a[0] + (b[0] - a[0]) * along + n[0] * deep * out, a[1] + (b[1] - a[1]) * along + n[1] * deep * out];
    if (onFloor(at, outline, openings)) return { at, dir: n, fall, reach: Math.max(deep, 600), drain: -1 };
  }
  return null;
}
/** The slope record, when it still names an edge of a floor with `n` corners: { edge, fall } or null. */
export const cleanSlope = (s, n) => (s && Number.isInteger(s.edge) && s.edge >= 0 && s.edge < n && s.fall > 0 ? { edge: s.edge, fall: s.fall } : null);

function locateZ(B, p) {
  let best = -1, bestIn = -Infinity;
  B.M.tris.forEach(([a, b, c], t) => {
    const A = cross(B.P[a], B.P[b], B.P[c]);
    if (A <= 0) return;
    const m = Math.min(cross(B.P[a], B.P[b], p), cross(B.P[b], B.P[c], p), cross(B.P[c], B.P[a], p)) / A;
    if (m > bestIn) { bestIn = m; best = t; }
  });
  if (best < 0) return null;
  const [a, b, c] = B.M.tris[best], A = cross(B.P[a], B.P[b], B.P[c]);
  const wa = cross(p, B.P[b], B.P[c]) / A, wb = cross(B.P[a], p, B.P[c]) / A, wc = 1 - wa - wb;
  return wa * B.z[a] + wb * B.z[b] + wc * B.z[c];
}
/** Put the fold line a → b in as edges: walk from a, split every edge it crosses, fix the edges. false when it could not. */
function constrain(M, P, a, b, zAlong, setZ) {
  let cur = a, guard = 800;
  while (cur !== b && guard-- > 0) {
    let moved = false;
    for (const [, p, q] of M.around(cur)) {
      if (p === b || q === b) { M.fixed.add(M.fixKey(cur, b)); cur = b; moved = true; break; }
      let through = null;
      for (const w of [p, q]) if (dist(P[w], P[cur]) > SAME && dist(P[w], segPoint(P[w], P[cur], P[b])) < 0.3) through = w;
      if (through !== null) { M.fixed.add(M.fixKey(cur, through)); cur = through; moved = true; break; }
      if (cross(P[cur], P[p], P[b]) > 1e-9 && cross(P[cur], P[q], P[b]) < -1e-9) {
        const r = [P[q][0] - P[p][0], P[q][1] - P[p][1]], s = [P[b][0] - P[cur][0], P[b][1] - P[cur][1]];
        const den = r[0] * s[1] - r[1] * s[0];
        if (Math.abs(den) < 1e-12) continue;
        const u = ((P[cur][0] - P[p][0]) * s[1] - (P[cur][1] - P[p][1]) * s[0]) / den;
        const X = [P[p][0] + r[0] * u, P[p][1] + r[1] * u];
        const k = M.insert(X);
        if (k < 0) return false;
        setZ(k, zAlong(P[k]), false);
        if (!M.has(cur, k)) return false;
        M.fixed.add(M.fixKey(cur, k)); cur = k; moved = true; break;
      }
    }
    if (!moved) return false;
  }
  return cur === b;
}

function heightsBuild(outline, openings, falls, noHoles = false) {
  const ox = Math.min(...outline.map((q) => q[0])), oy = Math.min(...outline.map((q) => q[1]));
  const loc = (q) => [q[0] - ox, q[1] - oy];
  const holesIn = noHoles ? [] : openings;
  const out = turned(outline.map(loc), true), holes = holesIn.map((h) => turned(h.map(loc), false));
  const edgeH = falls.edge;
  const cornerList = outline.map((q, i) => ({ p: loc(q), h: falls.corners?.[i] ?? edgeH, ref: 'c' + i }));
  let outer = null;
  if (holes.length) outer = heightsBuild(outline, [], falls, true);
  const P = [];
  const add = (r) => r.map((q) => P.push(q) - 1);
  const first = earClip(P, bridge(P, add(corners(out)), holes.map((h) => add(corners(h)))));
  const M = triMesh(P);
  for (const v of first) M.set(M.tris.length, v);
  M.legalize(first.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]]));
  const Z = [], ref = [];
  const setZ = (i, z, force = true, r = null) => { if (i >= 0 && (force || Z[i] === undefined)) { Z[i] = z; if (r) ref[i] = r; } };
  for (const c of cornerList) setZ(M.insert(c.p), c.h, true, c.ref);
  for (const h of holes) for (const q of h) { const k = M.insert(q); if (k >= 0 && Z[k] === undefined) setZ(k, outer ? locateZ(outer, q) ?? edgeH : edgeH, false); }
  const ids = new Map();
  cornerList.forEach((c) => ids.set(c.ref, M.insert(c.p)));
  falls.points.forEach((q, i) => { const k = M.insert(loc(q.p)); ids.set('p' + i, k); setZ(k, q.h, true, 'p' + i); });
  const ridges = [];
  const hole0 = holes.map((h) => turned(h, true));
  const ringEdges = [out, ...holes].flatMap((r) => edgesOf(r));
  const onTheFloor = (p) => (inRing(p, out) || toRing(p, out) <= ON) && !hole0.some((h) => inRing(p, h) && toRing(p, h) > ON);
  for (const L of falls.lines) {
    const ia = ids.get(L.a), ib = ids.get(L.b);
    if (ia === undefined || ib === undefined || ia < 0 || ib < 0) continue;
    const A = P[ia], Bp = P[ib], hA = Z[ia], hB = Z[ib], len2 = (Bp[0] - A[0]) ** 2 + (Bp[1] - A[1]) ** 2;
    const tOf = (q) => Math.max(0, Math.min(1, ((q[0] - A[0]) * (Bp[0] - A[0]) + (q[1] - A[1]) * (Bp[1] - A[1])) / len2));
    const zAlong = (q) => hA + (hB - hA) * tOf(q);
    const ts = [0, 1];
    for (const [c, d] of ringEdges) if (segCross(A, Bp, c, d)) {
      const r = [Bp[0] - A[0], Bp[1] - A[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) > 1e-12) { const t = ((c[0] - A[0]) * s[1] - (c[1] - A[1]) * s[0]) / den; if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); }
    }
    ts.sort((x, y) => x - y);
    const at = (t) => [A[0] + (Bp[0] - A[0]) * t, A[1] + (Bp[1] - A[1]) * t];
    for (let k = 0; k + 1 < ts.length; k++) {
      if (ts[k + 1] - ts[k] < 1e-6 || dist(at(ts[k]), at(ts[k + 1])) < SAME) continue;
      if (!onTheFloor(at((ts[k] + ts[k + 1]) / 2))) continue;
      const end = (t, i0) => { if (t === 0) return ia; if (t === 1) return ib; const q = at(t), j = M.insert(q); setZ(j, zAlong(P[j] || q), true); return j; };
      const j0 = end(ts[k]), j1 = end(ts[k + 1]);
      if (j0 < 0 || j1 < 0 || j0 === j1) continue;
      if (constrain(M, P, j0, j1, zAlong, (i, z) => setZ(i, z, false))) ridges.push([j0, j1]);
    }
  }
  const z = P.map((_, i) => Z[i] ?? edgeH);
  return { P, M, z, ref, ox, oy, out, holes: hole0, ridges, ids };
}

/** MW.1655: the same triangles for a shaped slab (floor-shape.js), and the height at a point of them (null off the mesh). */
export const slabBuild = (outline, openings, falls) => heightsBuild(outline, openings, falls);
export const surfaceZ = (B, p) => locateZ(B, [p[0] - B.ox, p[1] - B.oy]);

/** The finish's mesh for heights you set (the same shape fallsMesh answers). */
function heightsMesh(outline, openings, falls) {
  const B = heightsBuild(outline, openings, falls);
  const { P, M, z, ox, oy } = B;
  const back = (q) => [q[0] + ox, q[1] + oy];
  const tris = M.tris.map((v) => v.slice());
  let volume = 0, area = 0;
  for (const [a, b, c] of tris) { const s = cross(P[a], P[b], P[c]) / 2; area += s; volume += s * (z[a] + z[b] + z[c]) / 3; }
  const top = P.map((p, i) => [...back(p), z[i]]);
  const n = top.length, closedPoints = [...top, ...top.map((q) => [q[0], q[1], 0])], closed = [];
  for (const [a, b, c] of tris) closed.push([a, b, c], [n + a, n + c, n + b]);
  for (const [a, b] of M.rim()) closed.push([n + a, n + b, b], [n + a, b, a]);
  const used = [...new Set(tris.flat())];
  let lo = used[0], hi = used[0];
  for (const i of used) { if (z[i] < z[lo]) lo = i; if (z[i] > z[hi]) hi = i; }
  const arrows = tris.map(([a, b, c]) => {
    const A = cross(P[a], P[b], P[c]);
    if (A <= 0) return null;
    const gx = (z[a] * (P[b][1] - P[c][1]) + z[b] * (P[c][1] - P[a][1]) + z[c] * (P[a][1] - P[b][1])) / A;
    const gy = (z[a] * (P[c][0] - P[b][0]) + z[b] * (P[a][0] - P[c][0]) + z[c] * (P[b][0] - P[a][0])) / A;
    const m = Math.hypot(gx, gy);
    return { A, m, at: [(P[a][0] + P[b][0] + P[c][0]) / 3, (P[a][1] + P[b][1] + P[c][1]) / 3], dir: [-gx / (m || 1), -gy / (m || 1)] };
  }).filter((a) => a && a.m > 1 / 400 && a.A / 2 > 0.02 * area).sort((x, y) => y.A - x.A).slice(0, 12)
    .map((a) => ({ at: back(a.at), dir: a.dir, fall: a.m, reach: Math.sqrt(a.A), drain: -1 }));
  return {
    top: { points: top, tris },
    closed: { points: closedPoints, tris: closed },
    stats: { atDrain: z[lo], thinnest: z[lo], thinnestAt: back(P[lo]), thinnestRef: B.ref[lo] || null, thickest: z[hi], thickestAt: back(P[hi]), thickestRef: B.ref[hi] || null, highestAt: back(P[hi]), volume, area },
    ridges: B.ridges.map(([a, b]) => [back(P[a]), back(P[b])]),
    arrows,
  };
}
const hCache = new WeakMap();
/** The height of the finish at p for heights you set (null when p is off the floor's mesh). */
function heightsAt(falls, p, outline, openings = []) {
  let c = hCache.get(falls);
  if (!c || c.o !== outline) { c = { o: outline, B: heightsBuild(outline, openings, falls) }; hCache.set(falls, c); }
  return locateZ(c.B, [p[0] - c.B.ox, p[1] - c.B.oy]);
}

// ------------------------------------------------------------------------------------------------------------ the fall as words
/** "1:80", "1 : 80", "1.25 %", "1,25%" → rise over run; null when it is none of these. */
export function parseFall(text) {
  const s = String(text ?? '').trim().replace(/,/g, '.');
  let m = /^1\s*(?::|in)\s*(\d+(?:\.\d+)?)$/i.exec(s);
  if (m) return Number(m[1]) > 0 ? 1 / Number(m[1]) : null;
  m = /^(\d+(?:\.\d+)?)\s*%$/.exec(s);
  return m && Number(m[1]) > 0 ? Number(m[1]) / 100 : null;
}
const tidy = (v, dp) => String(Math.round(v * 10 ** dp) / 10 ** dp);
export const ratioText = (fall) => '1:' + tidy(1 / fall, 1);
export const percentText = (fall) => tidy(fall * 100, 2) + ' %';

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
export const heightAt = (falls, p) => falls.least + falls.fall * nearest(falls.drains, p).d;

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
    if (best < 0 || bestIn < -ON - 0.5) return;
    const v = tris[best];
    if (v.some((i) => dist(P[i], p) < SAME)) return;
    const n = P.push([p[0], p[1]]) - 1;
    let on = -1;
    for (let k = 0; k < 3; k++) if (dist(p, segPoint(p, P[v[k]], P[v[(k + 1) % 3]])) < 0.05) on = k;
    if (on < 0) {
      const [a, b, c] = v;
      unset(best);
      set(best, [a, b, n]); set(tris.length, [b, c, n]); set(tris.length, [c, a, n]);
      legalize([[a, b], [b, c], [c, a]]);
      return;
    }
    const a = v[on], b = v[(on + 1) % 3], c = v[(on + 2) % 3], u = edge.get(key(b, a));
    unset(best);
    const d = u === undefined ? null : third(u, a, b);
    if (u !== undefined) unset(u);
    set(best, [a, n, c]); set(tris.length, [n, b, c]);
    if (u !== undefined) { set(u, [b, n, d]); set(tris.length, [n, a, d]); }
    legalize(d === null ? [[c, a], [b, c]] : [[c, a], [b, c], [a, d], [d, b]]);
  }
  /** The directed edges with no triangle on the other side: the floor's rim and its openings'. */
  const rim = () => tris.flatMap((v) => [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]).filter(([a, b]) => !edge.has(key(b, a)));
  return { tris, set, insert, legalize, rim };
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

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-route.js — the shortest way on foot between two places in a furnished room, with its length, its narrowest place and the widest
 * width that still passes (MW.1126). DOM-free; imports only furnish.js (point in polygon). Plan millimetres. tools/bimcraft-test/walk-route-test.mjs
 * (node bin/test-bimcraft.mjs --walk-route) runs it in Node.
 *
 * The method (ours, plain geometry): the walker is a disc of diameter `width`. The disc's center may be anywhere at least width / 2 from every
 * wall edge, hole edge and obstacle edge. The shortest way for the center is a string pulled tight round the corners that stick into the free
 * space; round such a corner it runs along an arc of radius width / 2. We build the graph of tight pieces: for every such corner a circle of
 * radius width / 2, the straight tangent pieces between two circles (outer and crossing) and from the two ends to a circle, and the arcs
 * between the points where tangents touch a circle. A piece is kept when it stays width / 2 from every edge (exact segment-to-segment
 * distance, no grid). An arc is drawn as chords that lie OUTSIDE the arc (at most 0.25 mm), so the clear width is never less than asked. The
 * shortest way over that graph is found by Dijkstra.
 *
 *   routeInRoom(room { poly, holes? }, obstacles [[x, y]…][], from, to, { width }) → { ok, path, length, narrow: { width, at, a, b } | null, lead, why? }
 *   widestRoute(…same…, { max = 2000 })   → { ok, width, route } the largest width (to 1 mm) for which a route exists, with the route
 *   routeThrough(rooms [{ id, poly, holes?, obstacles? }], doors [{ id, x, y, w, rooms: [id, id|null] }], from { room, at }, to { room, at }, { width })
 *        → the same shape plus via: [door ids]; a door narrower than the width is not passed and is named in why; a door's width is a candidate for narrow
 *   widestThrough(…same…, { max })
 *
 * Ends: a start or end nearer than width / 2 to an edge (a door's middle, the front of a piece) is allowed. The rule: the end leaves along a
 * short straight lead to the nearest place where the disc fits; that lead is part of the path and its length, but it is not measured for the
 * narrowest place (it is the door or the piece itself). Narrowest: along the path (without the leads) the clear gap at each point is the distance
 * to the nearest edge plus the distance to the nearest edge of a different thing lying on the far side (angle over 120°); the least of these is
 * the narrowest place, and a, b name the two things (an obstacle's index in the list, or 'wall' for the walls and holes).
 */
import { pointInPoly } from './furnish.js';
import { pieceRect } from './fit-check.js';

export const LEAD_MIN = 250, MAX_CORNERS = 200, MAX_ROOMS = 60, SAGITTA = 0.25;
const EPS = 1e-6, TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------- geometry
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function ptSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = a[0] + dx * t - p[0], y = a[1] + dy * t - p[1];
  return Math.sqrt(x * x + y * y);
}
function closest(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + dx * t, a[1] + dy * t];
}
/** Exact distance between two segments (0 when they cross). */
function segSeg(p, q, a, b) {
  const d1 = cross(p, q, a), d2 = cross(p, q, b), d3 = cross(a, b, p), d4 = cross(a, b, q);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(ptSeg(p, a, b), ptSeg(q, a, b), ptSeg(a, p, q), ptSeg(b, p, q));
}

// ---------------------------------------------------------------------------------------------------------------- the free space
function scene(room, obstacles) {
  const rings = [{ pts: room.poly, thing: 'wall', hole: false }];
  for (const h of room.holes || []) rings.push({ pts: h, thing: 'wall', hole: true });
  obstacles.forEach((o, i) => rings.push({ pts: o, thing: i, hole: false, obstacle: true }));
  const edges = [];
  for (const r of rings) for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length]; if (a[0] !== b[0] || a[1] !== b[1]) edges.push({ a, b, thing: r.thing }); }
  const area = room.poly.reduce((s, p, i) => { const q = room.poly[(i + 1) % room.poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const ccw = area >= 0;
  // corners that stick into the free space: every obstacle and hole vertex, and the room's reflex vertices
  const corners = [], seen = new Set();
  const add = (p) => { const k = Math.round(p[0] * 100) + ':' + Math.round(p[1] * 100); if (!seen.has(k)) { seen.add(k); corners.push(p); } };
  const n = room.poly.length;
  room.poly.forEach((p, i) => { const c = cross(room.poly[(i + n - 1) % n], p, room.poly[(i + 1) % n]); if (ccw ? c < -1e-9 : c > 1e-9) add(p); });
  for (const r of rings.slice(1)) for (const p of r.pts) add(p);
  return { room, edges, corners, obstacles, free: (p) => pointInPoly(room.poly, p) && !(room.holes || []).some((h) => pointInPoly(h, p)) && !obstacles.some((o) => pointInPoly(o, p)) };
}
const minDist = (S, p) => { let m = Infinity; for (const e of S.edges) { const d = ptSeg(p, e.a, e.b); if (d < m) m = d; } return m; };
const segOk = (S, p, q, r) => { for (const e of S.edges) if (segSeg(p, q, e.a, e.b) < r - EPS) return false; return true; };
const okCenter = (S, p, r) => minDist(S, p) >= r - EPS && S.free(p);

/** The place an end leaves from: the end itself when the disc fits there, else the nearest place where it does (a lead along the free side). */
function leadOf(S, E, r) {
  if (okCenter(S, E, r)) return E;
  // a door's middle lies on the wall's line, up to LEAD_MIN outside the room, whatever the width: a narrow walker (the widest-way search starts at 1 mm) still leads in to where the disc fits
  const near = S.edges.filter((e) => ptSeg(E, e.a, e.b) < Math.max(r, LEAD_MIN) - EPS).slice(0, 8);
  const cand = [];
  const nrm = (e) => { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  for (const e of near) { const f = closest(E, e.a, e.b), n = nrm(e); for (const s of [1, -1]) cand.push([f[0] + s * n[0] * r, f[1] + s * n[1] * r]); }
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const ni = nrm(near[i]), nj = nrm(near[j]), det = ni[0] * nj[1] - ni[1] * nj[0];
    if (Math.abs(det) < 1e-9) continue;
    for (const si of [1, -1]) for (const sj of [1, -1]) {
      const ci = ni[0] * near[i].a[0] + ni[1] * near[i].a[1] + si * r, cj = nj[0] * near[j].a[0] + nj[1] * near[j].a[1] + sj * r;
      cand.push([(ci * nj[1] - cj * ni[1]) / det, (ni[0] * cj - nj[0] * ci) / det]);
    }
  }
  let best = null, bd = Infinity;
  for (const c of cand) { const d = Math.hypot(c[0] - E[0], c[1] - E[1]); if (d < bd && okCenter(S, c, r)) { bd = d; best = c; } }
  return best;
}

class Heap {
  constructor() { this.a = []; }
  push(d, v) { const a = this.a; a.push([d, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}
const plen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

/** The arc round (c, r) from angle a counter-clockwise by `span`, as chords outside it: starts and ends on the circle, tangent there. */
function arcPoints(c, r, a, span) {
  const smax = Math.min(0.5, 2 * Math.acos(r / (r + SAGITTA))), n = Math.max(1, Math.ceil(span / smax)), s = span / n, R = r / Math.cos(s / 2);
  const pts = [[c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]];
  for (let k = 0; k < n; k++) { const an = a + (k + 0.5) * s; pts.push([c[0] + R * Math.cos(an), c[1] + R * Math.sin(an)]); }
  pts.push([c[0] + r * Math.cos(a + span), c[1] + r * Math.sin(a + span)]);
  return pts;
}

/** The tight way for a disc of radius r from a to b (both places where the disc fits). → { path, length } | null | { limit } */
function tightPath(S, a, b, r) {
  if (S.corners.length > MAX_CORNERS) return { limit: 'corners' };
  if (segOk(S, a, b, r)) return { path: [a, b], length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  const C = S.corners, nodes = [], adj = [], byKey = new Map(), onCirc = C.map(() => []);
  const node = (p, circ, ang) => {
    const key = circ < 0 ? 'e' + nodes.length : circ + ':' + Math.round(((ang % TAU) + TAU) % TAU * 1e9);
    let id = byKey.get(key);
    if (id === undefined) { id = nodes.length; nodes.push({ p, circ, ang: ((ang % TAU) + TAU) % TAU }); adj.push([]); byKey.set(key, id); if (circ >= 0) onCirc[circ].push(id); }
    return id;
  };
  const link = (u, v, pts) => { const w = plen(pts); adj[u].push({ to: v, w, pts }); adj[v].push({ to: u, w, pts: pts.slice().reverse() }); };
  const freeAt = new Map();
  const freeNode = (p) => { const k = p[0].toFixed(6) + ',' + p[1].toFixed(6); let v = freeAt.get(k); if (v === undefined) { v = S.free(p); freeAt.set(k, v); } return v; };
  const tryTangent = (p, q, ci, ai, cj, aj) => {
    if (!freeNode(p) || !freeNode(q) || !segOk(S, p, q, r)) return;
    link(node(p, ci, ai), node(q, cj, aj), [p, q]);
  };
  const S0 = node(a, -1, 0), T0 = node(b, -1, 0);
  const pol = (c, ang) => [c[0] + r * Math.cos(ang), c[1] + r * Math.sin(ang)];
  for (let i = 0; i < C.length; i++) {
    for (const [P, id] of [[a, S0], [b, T0]]) {
      const d = Math.hypot(P[0] - C[i][0], P[1] - C[i][1]);
      if (d < r - EPS) continue;
      const al = Math.atan2(P[1] - C[i][1], P[0] - C[i][0]), be = Math.acos(Math.min(1, r / d));
      for (const s of [1, -1]) {
        const ang = al + s * be, q = pol(C[i], ang);
        if (!freeNode(q) || !segOk(S, P, q, r)) continue;
        const nid = node(q, i, ang), pts = [P, q];
        adj[id].push({ to: nid, w: plen(pts), pts }); adj[nid].push({ to: id, w: plen(pts), pts: pts.slice().reverse() });
      }
    }
    for (let j = i + 1; j < C.length; j++) {
      const dx = C[j][0] - C[i][0], dy = C[j][1] - C[i][1], d = Math.hypot(dx, dy);
      if (d < 1e-9) continue;
      const u = Math.atan2(dy, dx);
      for (const s of [1, -1]) {
        const w = u + s * Math.PI / 2;   // outer: both touch points on the same side
        tryTangent(pol(C[i], w), pol(C[j], w), i, w, j, w);
        if (d >= 2 * r - 1e-9) { const phi = Math.acos(Math.min(1, 2 * r / d)), w2 = u + s * phi; tryTangent(pol(C[i], w2), pol(C[j], w2 + Math.PI), i, w2, j, w2 + Math.PI); }   // crossing
      }
    }
  }
  // arcs between neighbours on a circle, checked when first needed
  const sorted = C.map((_, i) => onCirc[i].slice().sort((x, y) => nodes[x].ang - nodes[y].ang));
  const arcCache = new Map();
  const arc = (ci, k) => {   // counter-clockwise from the k-th to the next node on circle ci
    const key = ci + ':' + k;
    if (arcCache.has(key)) return arcCache.get(key);
    const list = sorted[ci], from = nodes[list[k]], to = nodes[list[(k + 1) % list.length]];
    let span = to.ang - from.ang; if (span <= 1e-12) span += TAU;
    let res = null;
    const pts = arcPoints(C[ci], r, from.ang, span);
    let good = true;
    for (let m = 1; good && m < pts.length - 1; m++) if (!freeNode(pts[m])) good = false;
    for (let m = 1; good && m < pts.length; m++) if (!segOk(S, pts[m - 1], pts[m], r)) good = false;
    if (good) res = { pts, w: plen(pts), to: list[(k + 1) % list.length], from: list[k] };
    arcCache.set(key, res);
    return res;
  };
  const dist = new Float64Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(null), done = new Uint8Array(nodes.length);
  const heap = new Heap();
  dist[S0] = 0; heap.push(0, S0);
  const relax = (u, v, w, pts) => { if (dist[u] + w < dist[v] - 1e-12) { dist[v] = dist[u] + w; prev[v] = { u, pts }; heap.push(dist[v], v); } };
  while (heap.size) {
    const [d, u] = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (u === T0) break;
    for (const e of adj[u]) relax(u, e.to, e.w, e.pts);
    const nd = nodes[u];
    if (nd.circ >= 0 && sorted[nd.circ].length > 1) {
      const list = sorted[nd.circ], k = list.indexOf(u), n = list.length;
      const fw = arc(nd.circ, k), bw = arc(nd.circ, (k + n - 1) % n);
      if (fw) relax(u, fw.to, fw.w, fw.pts);
      if (bw) relax(u, bw.from, bw.w, bw.pts.slice().reverse());
    }
  }
  if (!Number.isFinite(dist[T0])) return null;
  const rev = [];
  for (let v = T0; prev[v];) { rev.push(prev[v].pts); v = prev[v].u; }
  const path = [];
  for (const pts of rev.reverse()) for (const p of pts) { const l = path[path.length - 1]; if (!l || Math.abs(l[0] - p[0]) > 1e-9 || Math.abs(l[1] - p[1]) > 1e-9) path.push(p); }
  return { path, length: plen(path) };
}

/** The narrowest place along a path (see the head of the file). → { width, at, a, b } | null */
function narrowOf(S, path) {
  if (path.length < 2) return null;
  const pts = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 4));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  let best = null;
  const near = new Array(S.edges.length);
  for (const p of pts) {
    let ia = -1, da = Infinity;
    for (let i = 0; i < S.edges.length; i++) { const e = S.edges[i], q = closest(p, e.a, e.b), d = Math.hypot(q[0] - p[0], q[1] - p[1]); near[i] = { d, q }; if (d < da) { da = d; ia = i; } }
    const ea = S.edges[ia], qa = near[ia].q, va = [qa[0] - p[0], qa[1] - p[1]];
    let db = Infinity, ib = -1;
    for (let i = 0; i < S.edges.length; i++) {
      if (S.edges[i].thing === ea.thing && typeof ea.thing === 'number') continue;
      const { d, q } = near[i];
      if (d >= db) continue;
      const vb = [q[0] - p[0], q[1] - p[1]], dot = va[0] * vb[0] + va[1] * vb[1], mag = Math.hypot(va[0], va[1]) * Math.hypot(vb[0], vb[1]);
      if (mag > 1e-12 && dot / mag > -0.5) continue;   // not on the far side
      db = d; ib = i;
    }
    if (ib < 0) continue;
    const w = da + db;
    if (!best || w < best.width) best = { width: w, at: p, a: ea.thing, b: S.edges[ib].thing };
  }
  return best && { width: Math.round(best.width * 10) / 10, at: [Math.round(best.at[0] * 10) / 10, Math.round(best.at[1] * 10) / 10], a: best.a, b: best.b };
}

const fail = (why, extra = {}) => ({ ok: false, path: [], length: 0, narrow: null, why, ...extra });

export function routeInRoom(room, obstacles, from, to, { width = 800 } = {}) {
  const r = width / 2;
  if (!(width > 0)) return fail('width');
  if (!room?.poly || room.poly.length < 3) return fail('no-room');
  obstacles = obstacles || [];
  const S = scene(room, obstacles);
  if (S.corners.length > MAX_CORNERS) return fail('limit-corners', { limit: MAX_CORNERS, corners: S.corners.length });
  const a = leadOf(S, from, r), b = leadOf(S, to, r);
  if (!a) return fail('start-blocked');
  if (!b) return fail('end-blocked');
  const t = tightPath(S, a, b, r);
  if (!t) return fail('no-way');
  const path = [...(a !== from ? [from] : []), ...t.path, ...(b !== to ? [to] : [])];
  return { ok: true, path, length: plen(path), narrow: narrowOf(S, t.path), lead: [a !== from ? plen([from, a]) : 0, b !== to ? plen([b, to]) : 0] };
}

function bisect(tryWidth, max) {
  const first = tryWidth(1);
  if (!first.ok) return { ok: false, width: 0, route: first };
  const top = tryWidth(max);
  if (top.ok) return { ok: true, width: max, route: top };
  let lo = 1, hi = max, best = first;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2), x = tryWidth(mid); if (x.ok) { lo = mid; best = x; } else hi = mid; }
  return { ok: true, width: lo, route: best };
}
export function widestRoute(room, obstacles, from, to, { max = 2000 } = {}) {
  return bisect((w) => routeInRoom(room, obstacles, from, to, { width: w }), max);
}

// ---------------------------------------------------------------------------------------------------------------- rooms joined by doors
export function routeThrough(rooms, doors, from, to, { width = 800 } = {}) {
  if (rooms.length > MAX_ROOMS) return fail('limit-rooms', { limit: MAX_ROOMS, rooms: rooms.length });
  const byId = new Map(rooms.map((r) => [r.id, r]));
  if (!byId.has(from.room) || !byId.has(to.room)) return fail('no-room');
  const usable = [], tooNarrow = [];
  for (const d of doors) (d.w >= width - EPS ? usable : tooNarrow).push(d);
  // points: 0 = start, 1 = end, then the usable doors
  const pts = [{ at: from.at, rooms: [from.room] }, { at: to.at, rooms: [to.room] }, ...usable.map((d) => ({ at: [d.x, d.y], rooms: d.rooms.filter((x) => x !== null && byId.has(x)), door: d }))];
  const legCache = new Map();
  const leg = (i, j, roomId) => {
    const k = Math.min(i, j) + ':' + Math.max(i, j) + ':' + roomId;
    if (!legCache.has(k)) {
      const R = byId.get(roomId), L0 = routeInRoom(R, R.obstacles || [], pts[Math.min(i, j)].at, pts[Math.max(i, j)].at, { width });
      const nm = (x) => (typeof x === 'number' && R.names?.[x] !== undefined ? R.names[x] : x);   // a room's obstacles may carry their names
      legCache.set(k, L0.narrow ? { ...L0, narrow: { ...L0.narrow, a: nm(L0.narrow.a), b: nm(L0.narrow.b) } } : L0);
    }
    const L = legCache.get(k);
    return i < j ? L : { ...L, path: L.path.slice().reverse() };
  };
  const dist = new Array(pts.length).fill(Infinity), prev = new Array(pts.length).fill(null), done = new Array(pts.length).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < pts.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === 1) break;
    done[u] = true;
    for (let v = 0; v < pts.length; v++) {
      if (v === u || done[v]) continue;
      const shared = pts[u].rooms.find((x) => pts[v].rooms.includes(x));
      if (shared === undefined) continue;
      if (u === 0 && v === 1 && shared !== from.room) continue;
      const L = leg(u, v, shared);
      if (L.ok && dist[u] + L.length < dist[v]) { dist[v] = dist[u] + L.length; prev[v] = { u, L }; }
    }
  }
  if (!Number.isFinite(dist[1])) {
    const wasNarrow = tooNarrow.filter((d) => d.rooms.some((x) => x !== null && byId.has(x)));
    return fail(wasNarrow.length ? 'door-too-narrow' : 'no-way', { doors: wasNarrow.map((d) => d.id) });
  }
  const legs = [];
  for (let v = 1; prev[v]; v = prev[v].u) legs.unshift(prev[v].L);
  const path = [];
  for (const L of legs) for (const p of L.path) { const l = path[path.length - 1]; if (!l || Math.abs(l[0] - p[0]) > 1e-9 || Math.abs(l[1] - p[1]) > 1e-9) path.push(p); }
  const via = []; for (let v = 1; prev[v]; v = prev[v].u) if (prev[v].u !== 0) via.unshift(pts[prev[v].u].door.id);
  let narrow = null;
  for (const L of legs) if (L.narrow && (!narrow || L.narrow.width < narrow.width)) narrow = L.narrow;
  for (const id of via) { const d = doors.find((x) => x.id === id); if (!narrow || d.w < narrow.width) narrow = { width: d.w, at: [d.x, d.y], a: 'door', b: id }; }
  return { ok: true, path, length: plen(path), narrow, via };
}
export function widestThrough(rooms, doors, from, to, { max = 2000 } = {}) {
  return bisect((w) => routeThrough(rooms, doors, from, to, { width: w }), max);
}

/** The middle of a piece's front edge (the place a walk to the piece arrives at): the edge whose middle lies furthest the way the piece faces. */
export function frontOf(p) {
  const rect = pieceRect(p), a = (p.rot * Math.PI) / 180, f = [Math.sin(a), -Math.cos(a)];
  const mid = [rect.reduce((u, q) => u + q[0], 0) / rect.length, rect.reduce((u, q) => u + q[1], 0) / rect.length];
  let best = null;
  for (let i = 0; i < rect.length; i++) { const m = [(rect[i][0] + rect[(i + 1) % rect.length][0]) / 2, (rect[i][1] + rect[(i + 1) % rect.length][1]) / 2], v = (m[0] - mid[0]) * f[0] + (m[1] - mid[1]) * f[1]; if (!best || v > best.v) best = { v, m }; }
  return best.m;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * link-source.js — rooms and walls of the loaded linked models, for the tools that only saw the open model (0.12 FX.481, /suggest #1990):
 * the lighting check, the load check and wall-mounted devices. No DOM: bin/test-bimcraft.mjs --linkrooms runs it in Node.
 *
 * A linked model is never changed and nothing of it is copied into the open model: it is read where it is and its points are carried through
 * the link's placement (model-links.js `m`, the linked file's millimetres → the open model's).
 *
 *   setLinkProvider(fn)        links-ui.js hands over the loaded links: fn() → [{ id ('link-n'), name, w (a ModelWriter over the LINKED model), m }]
 *   loadedLinks() → that list ([] with no provider or no link loaded)
 *   pickLinks(which) → the links meant by `which`: 'links' | 'all' (every loaded one) | a link's id | a link's name
 *   linkWalls(link) → [{ guid, a, b, t, z0, z1, link, linkName }]   every straight wall of the link, centre line a → b and thickness t, in the OPEN
 *        model's own millimetres (Z up). A wall BimCraft drew is read from its CadCraft_Wall set; any other IfcWall from its shape (the long axis of
 *        its plan outline), so an architect's export from another program hosts devices too
 *   linkDoors(which) → [{ guid, name, link, linkName, a, b, height }]   0.16 MW.1041: the IfcDoors of the link, jambs in the open model's world mm
 *   linkWallsAt(hostW, storey, which) → the same, for the walls that stand at that level's plan cut (1200 mm up), in the level's plan axes
 *   linkRooms(hostW, which) → [{ storey (the OPEN model's level the room stands on | null), name, poly, z, link, linkName }]   IfcSpace outlines
 *        (the bottom face of each space's shape) where the link has spaces, else the rooms its drawn walls close (mep-calc.js roomsOf)
 *   roomsFor(hostW, from) → { rooms, from: 'model' | 'links', links: [name], asked }   from = 'auto' (the open model; when it has no room, every
 *        loaded link), 'model', 'links' or one link's id / name
 */
import { ids, val, apply4, inv4, productTriangles } from './ifc-util.js';
import { readWalls } from './model-walls.js';
import { readLevels } from './model-levels.js';
import { roomsOf } from './mep-calc.js';

let provider = null;
export const setLinkProvider = (fn) => { provider = typeof fn === 'function' ? fn : null; };
export function loadedLinks() { try { return (provider ? provider() : []) || []; } catch (e) { return []; } }
export function pickLinks(which) {
  if (Array.isArray(which)) return which;   // link entries handed in as they are (a link about to be placed somewhere else)
  const all = loadedLinks();
  if (!which || which === 'links' || which === 'all' || which === 'auto') return all;
  const s = String(which).toLowerCase();
  return all.filter((l) => l.id === which || String(l.name).toLowerCase() === s);
}

const PLAN_CUT = 1200;
const list = (w, cls, inherited = false) => { try { return ids(w.api, w.mid, cls, inherited); } catch (e) { return []; } };
const cache = new WeakMap();   // the link's api → Map(key → value); a reloaded link is another model id, so nothing goes stale
function kept(link, key, make) {
  let m = cache.get(link.w.api);
  if (!m) { m = new Map(); cache.set(link.w.api, m); }
  const k = link.w.mid + ':' + key;
  if (!m.has(k)) m.set(k, make());
  return m.get(k);
}
/** Triangles of a product in the model's own millimetres (Z up). */
export function trianglesMm(w, id) {
  let Ci = null;
  try { Ci = inv4([...w.api.GetCoordinationMatrix(w.mid)]); } catch (e) { Ci = null; }
  const t = productTriangles(w.api, w.mid, id, w.unitMm, Ci);
  const p = t.positions, out = new Array(p.length);
  for (let i = 0; i < p.length; i++) out[i] = p[i] * w.unitMm;
  return { positions: out, indices: t.indices };
}
/**
 * The centre line and thickness of a wall from its shape: the smallest rectangle round its plan outline (tried along every edge of the outline's
 * convex hull), so a mitred end, a gable or a sloped top does not turn it.
 */
function longAxis(P) {
  const pts = [];
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { pts.push([P[i], P[i + 1]]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-9) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-9) upper.pop(); upper.push(p); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  if (hull.length < 3) return { len: 0, t: 0, a: [0, 0], b: [0, 0], z0, z1 };
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i], q = hull[(i + 1) % hull.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1e-6) continue;
    const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], v = [-u[1], u[0]];
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const h of hull) { const s = (h[0] - p[0]) * u[0] + (h[1] - p[1]) * u[1], t = (h[0] - p[0]) * v[0] + (h[1] - p[1]) * v[1]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const A = (s1 - s0) * (t1 - t0);
    if (!best || A < best.A - 1e-6) best = { A, p, u, v, s0, s1, t0, t1 };
  }
  let { p, u, v, s0, s1, t0, t1 } = best;
  if (t1 - t0 > s1 - s0) { [u, v] = [v, [-u[0], -u[1]]]; [s0, s1, t0, t1] = [t0, t1, -s1, -s0]; }   // the long side is the wall's run
  const tc = (t0 + t1) / 2, at = (s) => [p[0] + u[0] * s + v[0] * tc, p[1] + u[1] * s + v[1] * tc];
  return { a: at(s0), b: at(s1), t: t1 - t0, len: s1 - s0, z0, z1 };
}
const world = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * (p[2] || 0) + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * (p[2] || 0) + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * (p[2] || 0) + M[14]];

/** The link's walls in ITS OWN millimetres (kept per loaded model). */
function ownWalls(link) {
  return kept(link, 'walls', () => {
    const w = link.w, out = [], done = new Set(), worlds = new Map();
    const W = (st) => { if (!worlds.has(st)) worlds.set(st, w.storeyWorld(st)); return worlds.get(st); };
    let drawn = [];
    try { drawn = readWalls(w); } catch (e) { drawn = []; }
    for (const x of drawn) {
      if (!x.storey || !(x.t > 0)) continue;
      const M = W(x.storey), a = world(M, [x.a[0], x.a[1], x.z || 0]), b = world(M, [x.b[0], x.b[1], x.z || 0]);
      out.push({ guid: x.guid, a: [a[0], a[1]], b: [b[0], b[1]], t: x.t, z0: a[2], z1: a[2] + (x.height > 0 ? x.height : 2700), how: 'drawn' });
      done.add(x.id);
    }
    const all = new Set([...list(w, 'IFCWALL', true), ...list(w, 'IFCWALL'), ...list(w, 'IFCWALLSTANDARDCASE')]);
    for (const id of all) {
      if (done.has(id)) continue;
      let tri = null;
      try { tri = trianglesMm(w, id); } catch (e) { tri = null; }
      if (!tri || tri.positions.length < 9) continue;
      const box = longAxis(tri.positions);
      if (!(box.len > 50) || !(box.t > 5) || box.t > box.len) continue;   // not a straight wall this can stand a device on
      out.push({ guid: w.guidOf(id), a: box.a, b: box.b, t: box.t, z0: box.z0, z1: box.z1, how: 'shape' });
    }
    return out;
  });
}
export function linkWalls(link) {
  const m = link.m;
  return ownWalls(link).map((x) => {
    const a = apply4(m, x.a[0], x.a[1], x.z0), b = apply4(m, x.b[0], x.b[1], x.z0);
    return { guid: x.guid, a: [a[0], a[1]], b: [b[0], b[1]], t: x.t, z0: a[2], z1: a[2] + (x.z1 - x.z0), link: link.id, linkName: link.name, how: x.how };
  });
}
/**
 * 0.16 MW.1041: the IfcDoors of each loaded link, for Door clearance. A door's placement is its start jamb on the wall's center line and its
 * X axis runs along the door (the way BimCraft's own doors are placed); its width and height are OverallWidth and OverallHeight (the
 * height is 2100 when the file has none). Carried through the link's `m` into the open model's world. → [{ guid, name, link, linkName,
 * a: [x, y, z], b: [x, y, z] (the two jambs, world mm), height }]. A door with no width is skipped. With no link loaded: [].
 */
export function linkDoors(which = 'links') {
  const out = [];
  for (const link of pickLinks(which)) {
    const w = link.w, k = w.unitMm;
    for (const id of list(w, 'IFCDOOR')) {
      try {
        const line = w.api.GetLine(w.mid, id, false), lp = line?.ObjectPlacement?.value;
        const width = Number(val(line?.OverallWidth) || 0) * k;
        if (!lp || !(width > 0)) continue;
        const M = w.api.GetWorldTransformMatrix(w.mid, lp), X = Math.hypot(M[0], M[1]) || 1;
        const o = [M[12] * k, M[13] * k, M[14] * k], e = [o[0] + M[0] / X * width, o[1] + M[1] / X * width, o[2]];
        const a = apply4(link.m, o[0], o[1], o[2]), b = apply4(link.m, e[0], e[1], e[2]);
        out.push({ guid: String(val(line.GlobalId) || ''), name: String(val(line.Name) || ''), link: link.id, linkName: link.name, a: [a[0], a[1], a[2]], b: [b[0], b[1], b[2]], height: Number(val(line.OverallHeight) || 0) * k || 2100 });
      } catch (e) { /* a door that cannot be read is skipped */ }
    }
  }
  return out;
}
export function linkWallsAt(hostW, storey, which = 'links') {
  const lv = readLevels(hostW).find((l) => l.id === storey);
  if (!lv) return [];
  const Mi = inv4(hostW.storeyWorld(storey)), cut = lv.elevation + PLAN_CUT, out = [];
  for (const link of pickLinks(which)) for (const x of linkWalls(link)) {
    if (!(x.z0 <= cut && x.z1 >= cut)) continue;
    const a = apply4(Mi, x.a[0], x.a[1], lv.elevation), b = apply4(Mi, x.b[0], x.b[1], lv.elevation);
    out.push({ guid: x.guid, a: [a[0], a[1]], b: [b[0], b[1]], t: x.t, link: x.link, linkName: x.linkName });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------ rooms
const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
/** The outline of the bottom face of a shape: the edges of its lowest triangles that belong to one triangle only, joined; the biggest loop. */
function bottomOutline(tri) {
  const P = tri.positions, I = tri.indices;
  let z0 = Infinity;
  for (let i = 2; i < P.length; i += 3) z0 = Math.min(z0, P[i]);
  const key = (i) => Math.round(P[i * 3] * 10) + ',' + Math.round(P[i * 3 + 1] * 10);
  const edges = new Map(), pt = new Map();
  for (let k = 0; k + 2 < I.length; k += 3) {
    const t = [I[k], I[k + 1], I[k + 2]];
    if (t.some((i) => P[i * 3 + 2] > z0 + 1)) continue;
    const ks = t.map(key);
    if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
    t.forEach((i, j) => pt.set(ks[j], [P[i * 3], P[i * 3 + 1]]));
    for (let j = 0; j < 3; j++) { const a = ks[j], b = ks[(j + 1) % 3], e = a < b ? a + '|' + b : b + '|' + a; edges.set(e, (edges.get(e) || 0) + 1); }
  }
  const next = new Map();
  for (const [e, n] of edges) { if (n !== 1) continue; const [a, b] = e.split('|'); if (!next.has(a)) next.set(a, []); if (!next.has(b)) next.set(b, []); next.get(a).push(b); next.get(b).push(a); }
  const seen = new Set();
  let best = null;
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [start];
    seen.add(start);
    let prev = null, cur = start;
    for (let guard = 0; guard < 100000; guard++) {
      const nx = (next.get(cur) || []).find((k) => k !== prev && (!seen.has(k) || (k === start && loop.length > 2)));
      if (!nx || nx === start) break;
      loop.push(nx); seen.add(nx); prev = cur; cur = nx;
    }
    if (loop.length < 3) continue;
    const poly = loop.map((k) => pt.get(k)), A = Math.abs(area2(poly));
    if (!best || A > best.A) best = { poly, A };
  }
  if (!best || best.A < 2 * 1e4) return null;   // under 0.01 m²: not a room
  // points on a straight run are dropped (a triangulated face leaves them along its edges)
  const p = best.poly, out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1) out.push(b);
  }
  return out.length >= 3 ? { poly: area2(out) < 0 ? out.reverse() : out, z: z0 } : null;
}
function ownRooms(link) {
  return kept(link, 'rooms', () => {
    const w = link.w, out = [];
    for (const id of list(w, 'IFCSPACE')) {
      let tri = null;
      try { tri = trianglesMm(w, id); } catch (e) { tri = null; }
      if (!tri || tri.positions.length < 9) continue;
      const o = bottomOutline(tri);
      if (!o) continue;
      const l = w.api.GetLine(w.mid, id, false), nm = [val(l.Name), val(l.LongName)].map((s) => String(s || '').trim()).filter(Boolean);
      out.push({ guid: val(l.GlobalId), name: [...new Set(nm)].join(' ') || 'Space #' + id, poly: o.poly, z: o.z, how: 'space' });   // i18n-ignore: a fallback name for a nameless space
    }
    if (out.length) return out;
    let drawn = [];
    try { drawn = roomsOf(w); } catch (e) { drawn = []; }
    return drawn.map((r) => ({ guid: '', name: r.name, poly: r.poly, z: r.z || 0, how: 'walls' }));
  });
}
export function linkRooms(hostW, which = 'links') {
  const levels = readLevels(hostW), out = [];
  for (const link of pickLinks(which)) for (const r of ownRooms(link)) {
    const poly = r.poly.map((p) => { const q = apply4(link.m, p[0], p[1], r.z); return [q[0], q[1]]; });
    const z = apply4(link.m, r.poly[0][0], r.poly[0][1], r.z)[2];
    // the open model's level this room stands on: the highest one at or below its floor (half a metre of slack for a floor build-up)
    let lv = null;
    for (const l of levels) if (l.elevation <= z + 500) lv = l;
    out.push({ storey: lv ? lv.id : null, level: lv ? lv.name : '', name: r.name, guid: r.guid || '', poly, z, link: link.id, linkName: link.name, how: r.how });
  }
  return out;
}
/** The rooms a check runs on, and where they came from. */
export function roomsFor(hostW, from = 'auto') {
  const asked = from || 'auto';
  if (asked === 'model' || asked === 'auto') {
    let own = [];
    try { own = roomsOf(hostW); } catch (e) { own = []; }
    if (asked === 'model' || own.length) return { rooms: own, from: 'model', links: [], asked };
  }
  const links = pickLinks(asked === 'auto' ? 'links' : asked);
  return { rooms: links.length ? linkRooms(hostW, asked === 'auto' ? 'links' : asked) : [], from: 'links', links: links.map((l) => l.name), asked };
}

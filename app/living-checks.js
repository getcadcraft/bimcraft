/* SPDX-License-Identifier: Apache-2.0 */
/**
 * living-checks.js — BimCraft's Living checks (0.13 MW.100): is the furnished home comfortable? The kitchen triangle, the free turning
 * circle, the narrowest way and beds and bathrooms against the number of people. DOM-free; imports only furnish.js. node bin/test-bimcraft.mjs --living
 * Every figure is a STARTING FIGURE OF OURS (comfort, not a regulation), typed over by the person. Plan millimetres of each level.
 *
 *   input = { rooms: [{ storey, poly, holes, name, labels?, guid, doors?: [{ x, y, w, h }] }], pieces: [{ guid, room (index in rooms), family, name,
 *             x, y, rot, w, d, h }], marks?: { guid: role } }
 *   roleOf(piece, marks) → 'sink' | 'hob' | 'fridge' | 'bed' | 'bed2' | 'wc' | 'bath' | 'shower' | 'basin' | null
 *       the person's mark first (a mark of 'none' says "not this"), then the family, then whole words of the name (ROLE_WORDS, English)
 *   kitchenTriangle(room, pieces, limits) → { findings, legs }         turningSpace(room, pieces, doors, limits) → { r, x, y, dia, tol }
 *   walkingWidth(room, pieces, doors, limits) → [{ from, to, width, at, … }]       peopleChecks(rooms, pieces, limits) → [finding]
 *   runLivingChecks(input, limits) → { findings, counted }   finding = { id, group: 'living', kind, level ('act' | 'look' | 'ok'), vars, figures, guids, storey, draw }
 *       draw = { kind: 'triangle', points, crossed } | { kind: 'circle', x, y, r } | { kind: 'point', x, y }
 * Precision: the turning circle is found by branch and bound to 2 mm; the way is found on a grid of 10 mm (a bedroom) to about 25 mm (a large hall)
 * and is good to one cell.
 */
import { PIECES, footprint, roomEdges, doorZones, pointInPoly, distToSegment, polyArea } from './furnish.js';

export const LIVING_START = { people: 0, legShort: 1200, legLong: 2700, sumMax: 6600, turnDia: 1500, walkMin: 900, perBath: 4, perWc: 4 };
export const LIVING_FIELDS = Object.keys(LIVING_START);
export const LIVING_RANGE = { people: [0, 200], legShort: [300, 3000], legLong: [1000, 10000], sumMax: [2000, 20000], turnDia: [500, 3000], walkMin: [300, 2000], perBath: [1, 50], perWc: [1, 50] };
export const LIVING_UNITS = { people: 'count', perBath: 'count', perWc: 'count' };

export const ROLES = ['sink', 'hob', 'fridge', 'bed', 'bed2', 'wc', 'bath', 'shower', 'basin'];
const FAMILY_ROLE = { 'fam-kitchensink': 'sink', 'fam-bed': 'bed', 'fam-wc': 'wc', 'fam-bathtub': 'bath', 'fam-shower': 'shower', 'fam-lavatory': 'basin' };
/** Whole words per role, lower case; one table so another language is one more list. */
export const ROLE_WORDS = {
  sink: ['sink'], hob: ['hob', 'cooktop', 'hotplate', 'stove', 'cooker'], fridge: ['fridge', 'refrigerator', 'freezer'],
  bed: ['bed', 'bunk'], wc: ['wc', 'toilet'], bath: ['bath', 'bathtub', 'tub'], shower: ['shower'], basin: ['basin', 'washbasin', 'lavatory'],
};
/** MW.1259: plumbing fixtures no role of the Living checks names (read only by the fixture count; phrases are matched whole). */
export const FIXTURE_WORDS = { urinal: ['urinal', 'urinals'], fountain: ['drinking fountain', 'drinking fountains', 'bubbler'] };
/** Words of a room's name, per kind of room. */
export const ROOM_WORDS = {
  kitchen: ['kitchen', 'kitchenette', 'galley'],
  bath: ['bath', 'bathroom', 'bathrooms', 'shower', 'ensuite', 'en-suite', 'washroom', 'restroom'],
  toilet: ['wc', 'toilet', 'toilets', 'lavatory', 'cloakroom'],
  entrance: ['entrance', 'entry', 'foyer', 'vestibule', 'lobby', 'hall', 'hallway'],
};
export const wordsOf = (...texts) => { const ws = texts.filter(Boolean).join(' ').toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean); return [...ws, ...ws.flatMap((w) => (w.includes('-') ? w.split('-').filter(Boolean) : []))]; };   // 'en-suite' is one word and two
export const roomIs = (kind, ...texts) => { const ws = wordsOf(...texts); return ROOM_WORDS[kind].some((w) => ws.includes(w)); };
const roomText = (r) => (r.labels && r.labels.length ? r.labels : [r.name]);
export const wantsTurning = (r) => ['kitchen', 'bath', 'toilet', 'entrance'].some((k) => roomIs(k, ...roomText(r)));

export function roleOf(piece, marks = {}) {
  const m = marks && piece.guid ? marks[piece.guid] : undefined;
  let role = null;
  if (m === 'none') return null;
  if (m && ROLES.includes(m === 'bed2' ? 'bed' : m)) role = m;
  else if (FAMILY_ROLE[piece.family]) role = FAMILY_ROLE[piece.family];
  else {
    const ws = wordsOf(piece.name, piece.label, String(piece.family || '').replace(/^generic:/, ''));
    for (const r of Object.keys(ROLE_WORDS)) if (ROLE_WORDS[r].some((w) => ws.includes(w))) { role = r; break; }
  }
  if (role === 'bed' && Math.min(piece.w || 0, piece.d || 0) >= 1400) role = 'bed2';
  return role;
}

// ---------------------------------------------------------------------------------------------------------------- geometry
const rad = (d) => (d * Math.PI) / 180;
const centreOf = (r) => [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
/** The four plan corners of a piece: furnish.js's frame for a family it knows, else centred on (x, y) with its front along rot. */
export function pieceRect(p) {
  if (PIECES[p.family]) return footprint(p);
  const c = Math.cos(rad(p.rot || 0)), s = Math.sin(rad(p.rot || 0));
  return [[-p.w / 2, -p.d / 2], [p.w / 2, -p.d / 2], [p.w / 2, p.d / 2], [-p.w / 2, p.d / 2]].map(([u, v]) => [p.x + u * c - v * s, p.y + u * s + v * c]);
}
/** The way a piece faces (unit vector) and the middle of its front edge. */
export function frontOf(p, rect) {
  const f = [Math.sin(rad(p.rot || 0)), -Math.cos(rad(p.rot || 0))], mid = centreOf(rect);
  let best = null;
  for (let i = 0; i < 4; i++) { const m = [(rect[i][0] + rect[(i + 1) % 4][0]) / 2, (rect[i][1] + rect[(i + 1) % 4][1]) / 2], v = (m[0] - mid[0]) * f[0] + (m[1] - mid[1]) * f[1]; if (!best || v > best.v) best = { v, m }; }
  return { f, at: best.m };
}
const anticlockwise = (room) => ({ ...room, poly: polyArea(room.poly) < 0 ? [...room.poly].reverse() : room.poly, holes: room.holes || [] });
const ringSegs = (ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
const segDist = (p, s) => distToSegment(p, s[0], s[1]);
const cross2 = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const segsCross = (a, b, c, d) => { const d1 = cross2(a, b, c), d2 = cross2(a, b, d), d3 = cross2(c, d, a), d4 = cross2(c, d, b); return d1 * d2 < 0 && d3 * d4 < 0; };
/** Does the segment a–b touch the rectangle (a corner of it inside, or an edge crossed)? */
const segHitsRect = (a, b, rect) => pointInPoly(rect, a) || pointInPoly(rect, b) || ringSegs(rect).some((s) => segsCross(a, b, s[0], s[1]));
const inFloor = (room, p) => pointInPoly(room.poly, p) && !room.holes.some((h) => pointInPoly(h, p));
const r0 = (v) => Math.round(v);

class MaxHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] >= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] > a[m][0]) m = l; if (r < a.length && a[r][0] > a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

// ---------------------------------------------------------------------------------------------------------------- the kitchen triangle
const mmFig = (id, value) => ({ id, value: r0(value), unit: 'mm' });
const countFig = (id, value) => ({ id, value, unit: 'count' });
const keyOf = (room, ri) => room.storey + ':' + ri;
const mkF = (kind, level, id, vars, figures, guids, storey, draw) => ({ id: kind + ':' + id, group: 'living', kind, level, vars, figures, guids: guids.filter(Boolean), storey, ...(draw ? { draw } : {}) });

/**
 * Sink, hob and fridge of a room: legs between the middles of their fronts, straight. Several of a role: the three that make the shortest sum.
 * → { findings, legs: { sinkhob, hobfridge, fridgesink, sum } | null }. `pieces` carry `role` (runLivingChecks sets it).
 */
export function kitchenTriangle(roomIn, pieces, limits = {}, ri = 0) {
  const v = { ...LIVING_START, ...limits }, room = roomIn, out = [], key = keyOf(room, ri), name = room.name || '';
  const by = (role) => pieces.filter((p) => p.role === role);
  const sinks = by('sink'), hobs = by('hob'), fridges = by('fridge');
  const isKitchen = roomIs('kitchen', ...roomText(room));
  if (!sinks.length || !hobs.length || !fridges.length) {
    if (!isKitchen && !(sinks.length || hobs.length || fridges.length)) return { findings: out, legs: null };
    const missing = [!sinks.length && 'sink', !hobs.length && 'hob', !fridges.length && 'fridge'].filter(Boolean);
    out.push(mkF('trimissing', 'look', key, { name, missing: missing.map((m) => m).join(', '), missingKeys: missing }, [countFig('missing', missing.length)], [...sinks, ...hobs, ...fridges].map((p) => p.guid), room.storey));
    return { findings: out, legs: null };
  }
  const front = (p) => { const rect = pieceRect(p); return { p, rect, at: frontOf(p, rect).at }; };
  const S = sinks.map(front), H = hobs.map(front), F = fridges.map(front);
  let best = null;
  for (const s of S) for (const h of H) for (const f of F) {
    const a = Math.hypot(s.at[0] - h.at[0], s.at[1] - h.at[1]), b = Math.hypot(h.at[0] - f.at[0], h.at[1] - f.at[1]), c = Math.hypot(f.at[0] - s.at[0], f.at[1] - s.at[1]);
    if (!best || a + b + c < best.sum - 1e-9) best = { s, h, f, a, b, c, sum: a + b + c };
  }
  const t = best, many = sinks.length > 1 || hobs.length > 1 || fridges.length > 1;
  const pts = [t.s.at, t.h.at, t.f.at], guids = [t.s.p.guid, t.h.p.guid, t.f.p.guid];
  const legs = { sinkhob: t.a, hobfridge: t.b, fridgesink: t.c, sum: t.sum };
  const legFigs = [mmFig('legSinkHob', t.a), mmFig('legHobFridge', t.b), mmFig('legFridgeSink', t.c), mmFig('legSum', t.sum)];
  // what stands across a leg: another piece taller than 600 that is not one of the three
  const names = ['sinkhob', 'hobfridge', 'fridgesink'], ends = [[t.s, t.h], [t.h, t.f], [t.f, t.s]];
  const blockers = [];
  for (const q of pieces) {
    if (guids.includes(q.guid) || !(q.h > 600)) continue;
    const rect = pieceRect(q);
    ends.forEach(([A, B], i) => { if (segHitsRect(A.at, B.at, rect) && !blockers.some((b) => b.q === q && b.leg === i)) blockers.push({ q, leg: i }); });
  }
  const draw = { kind: 'triangle', points: pts.map((x) => [r0(x[0]), r0(x[1])]), crossed: blockers.length > 0 };
  const lv = [t.a, t.b, t.c];
  const bad = [];
  lv.forEach((d, i) => {
    if (d < v.legShort) bad.push(mkF('legshort', 'act', key + ':' + names[i], { name, leg: names[i] }, [mmFig('leg', d), mmFig('legShortLimit', v.legShort), ...(many ? [countFig('nearestThree', 1)] : [])], guids, room.storey, { kind: 'triangle', points: pts.map((x) => [r0(x[0]), r0(x[1])]), crossed: false, leg: i }));
    else if (d > v.legLong) bad.push(mkF('leglong', 'act', key + ':' + names[i], { name, leg: names[i] }, [mmFig('leg', d), mmFig('legLongLimit', v.legLong), ...(many ? [countFig('nearestThree', 1)] : [])], guids, room.storey, { kind: 'triangle', points: pts.map((x) => [r0(x[0]), r0(x[1])]), crossed: false, leg: i }));
  });
  if (t.sum > v.sumMax) bad.push(mkF('summax', 'act', key, { name }, [mmFig('legSum', t.sum), mmFig('sumLimit', v.sumMax), ...(many ? [countFig('nearestThree', 1)] : [])], guids, room.storey, draw));
  for (const b of blockers) bad.push(mkF('crossed', 'act', key + ':' + names[b.leg] + ':' + b.q.guid, { name, leg: names[b.leg], piece: b.q.name || '' }, [mmFig('leg', lv[b.leg]), mmFig('pieceHeight', b.q.h)], [b.q.guid, ...guids], room.storey, { ...draw, crossed: true, leg: b.leg }));
  out.push(mkF('triangle', 'ok', key, { name, many: many ? 1 : 0 }, legFigs, guids, room.storey, draw));
  out.push(...bad);
  return { findings: out, legs };
}

// ---------------------------------------------------------------------------------------------------------------- the free turning circle
/**
 * The largest circle inside the room, clear of every piece and of the door swing zones. Signed distance to the free floor is 1-Lipschitz, so a
 * branch and bound over square cells (a cell is dropped when its centre's distance plus its half-diagonal cannot beat the best) finds it to `tol`.
 * → { r, x, y, dia, tol } (r = 0 when there is no free floor).
 */
export function turningSpace(roomIn, pieces, doors = [], limits = {}) {
  const room = anticlockwise(roomIn), tol = 2;
  const edges = roomEdges(room.poly), rects = pieces.map(pieceRect), dz = doors.length && edges.length ? doorZones(edges, doors) : [];
  const obst = [...rects, ...dz];
  const segs = [...ringSegs(room.poly), ...room.holes.flatMap(ringSegs), ...obst.flatMap(ringSegs)];
  const f = (p) => { let d = Infinity; for (const s of segs) { const x = segDist(p, s); if (x < d) d = x; } return inFloor(room, p) && !obst.some((o) => pointInPoly(o, p)) ? d : -d; };
  const xs = room.poly.map((q) => q[0]), ys = room.poly.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const side = Math.max(x1 - x0, y1 - y0) / 24 || 1, nx = Math.ceil((x1 - x0) / side), ny = Math.ceil((y1 - y0) / side), hs = side / 2;
  const heap = new MaxHeap();
  let best = { r: 0, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const add = (cx, cy, h) => { const v = f([cx, cy]); if (v > best.r) best = { r: v, x: cx, y: cy }; heap.push(v + h * Math.SQRT2, [cx, cy, h]); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) add(x0 + (i + 0.5) * side, y0 + (j + 0.5) * side, hs);
  let guard = 0;
  while (heap.size && guard++ < 400000) {
    const [ub, [cx, cy, h]] = heap.pop();
    if (ub <= best.r + tol) break;
    const q = h / 2;
    for (const [dx, dy] of [[-q, -q], [q, -q], [-q, q], [q, q]]) add(cx + dx, cy + dy, q);
  }
  const r = Math.max(0, best.r);
  return { r, x: best.x, y: best.y, dia: 2 * r, tol };
}

// ---------------------------------------------------------------------------------------------------------------- the widest way
/** A grid of the room: free cells, the distance to the walls, and for each cell the nearest and second nearest piece (so one piece can be left out cheaply). */
function wayGrid(room, rects, doorRects) {
  const xs = room.poly.map((q) => q[0]), ys = room.poly.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cell = Math.max(10, Math.ceil(Math.sqrt(((x1 - x0) * (y1 - y0)) / 110000) / 5) * 5);
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), ny = Math.max(1, Math.ceil((y1 - y0) / cell)), n = nx * ny;
  const g = { x0, y0, cell, nx, ny, inRoom: new Uint8Array(n), wall: new Float32Array(n), d1: new Float32Array(n).fill(1e9), d2: new Float32Array(n).fill(1e9), id1: new Int16Array(n).fill(-1), inDoor: new Uint8Array(n) };
  const wallSegs = [...ringSegs(room.poly), ...room.holes.flatMap(ringSegs)], pieceSegs = rects.map(ringSegs);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, p = [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell];
    if (!inFloor(room, p)) continue;
    g.inRoom[k] = 1;
    let m = Infinity; for (const s of wallSegs) { const d = segDist(p, s); if (d < m) m = d; } g.wall[k] = m;
    rects.forEach((rc, id) => {
      const d = pointInPoly(rc, p) ? 0 : Math.min(...pieceSegs[id].map((s) => segDist(p, s)));
      if (d < g.d1[k]) { g.d2[k] = g.d1[k]; g.d1[k] = d; g.id1[k] = id; } else if (d < g.d2[k]) g.d2[k] = d;
    });
    if (doorRects.some((dr) => pointInPoly(dr, p))) g.inDoor[k] = 1;
  }
  return g;
}
const cellAt = (g, p) => { const i = Math.floor((p[0] - g.x0) / g.cell), j = Math.floor((p[1] - g.y0) / g.cell); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; };
/** Clearance (distance to the nearest wall or piece other than `skip`) of a cell; the wall does not count inside a door's swing zone. */
const clearOf = (g, k, skip) => { if (!g.inRoom[k]) return -1; const o = g.id1[k] === skip ? g.d2[k] : g.d1[k]; return g.inDoor[k] ? Math.min(o, 3000) : Math.min(o, g.wall[k], 3000); };
/**
 * The widest way from `start` over the free floor: best[k] = the largest w for which a path of width w (clearance w/2 all along) reaches cell k.
 * A widest-path search (largest bottleneck first) over 8 neighbours; `from` remembers the way back so the narrowest place can be found.
 */
function widest(g, start, skip) {
  const n = g.nx * g.ny, best = new Float32Array(n).fill(-1), from = new Int32Array(n).fill(-1), heap = new MaxHeap();
  const c0 = clearOf(g, start, skip);
  if (c0 <= 0) return { best, from };
  best[start] = c0; heap.push(c0, start);
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (heap.size) {
    const [b, k] = heap.pop();
    if (b < best[k]) continue;
    const i = k % g.nx, j = (k - i) / g.nx;
    for (const [di, dj] of nb) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a >= g.nx || c >= g.ny) continue;
      const m = c * g.nx + a, cl = clearOf(g, m, skip);
      if (cl <= 0) continue;
      const v = Math.min(b, cl);
      if (v > best[m]) { best[m] = v; from[m] = k; heap.push(v, m); }
    }
  }
  return { best, from };
}
const centreOfCell = (g, k) => { const i = k % g.nx, j = (k - i) / g.nx; return [g.x0 + (i + 0.5) * g.cell, g.y0 + (j + 0.5) * g.cell]; };

/** The door's way into the floor: step inward from the door's middle (the middle is in the wall) until the first free cell. */
function doorStart(g, room, edges, d) {
  const e = edges.find((x) => distToSegment([d.x, d.y], x.a, x.b) < 400) || edges[0];
  if (!e) return -1;
  for (let s = 0; s <= Math.ceil(600 / g.cell); s++) { const q = [d.x + e.n[0] * g.cell * s, d.y + e.n[1] * g.cell * s], k = cellAt(g, q); if (k >= 0 && g.inRoom[k]) return k; }
  return -1;
}
const REACH_FAMILY = ['fam-wardrobe'];
const REACH_WORDS = ['wardrobe', 'closet'];
const needsWay = (p) => !!p.role || REACH_FAMILY.includes(p.family) || wordsOf(p.name).some((w) => REACH_WORDS.includes(w));

/**
 * The widest way from each door to the front of each piece that has a role (and a wardrobe), and from each door to each other door of the room. Only
 * the best door counts for a piece. → [{ kind: 'piece' | 'doors', piece, door, other, width (mm, to the nearest cell), at: [x, y] the narrowest place }]
 */
export function walkingWidth(roomIn, pieces, doors = [], limits = {}) {
  const room = anticlockwise(roomIn), out = [];
  if (!doors.length) return out;
  const edges = roomEdges(room.poly);
  if (!edges.length) return out;
  const targets = pieces.filter((p) => needsWay(p) && !(PIECES[p.family]?.at === 'free' || PIECES[p.family]?.at === 'tuck'));
  if (!targets.length && doors.length < 2) return out;
  const rects = pieces.map(pieceRect), dz = doorZones(edges, doors), g = wayGrid(room, rects, dz);
  const starts = doors.map((d) => doorStart(g, room, edges, d));
  const trace = (from, k, skip) => {   // the pinch on the way back to the start: of the cells nearly as tight as the tightest, the one with a wall or piece close on both sides
    const cells = [];
    let mc = Infinity, guard = 0;
    for (let c = k; c >= 0 && guard++ < 1e6; c = from[c]) { const cl = clearOf(g, c, skip); cells.push([c, cl]); if (cl < mc) mc = cl; }
    let m = cells[0][0], ms = Infinity;
    for (const [c, cl] of cells) {
      if (cl > mc + g.cell) continue;
      const o = g.id1[c] === skip ? g.d2[c] : g.d1[c], score = (o < 1e8 ? o : 0) + g.wall[c];
      if (score < ms) { ms = score; m = c; }
    }
    return centreOfCell(g, m).map(r0);
  };
  const pick = (res, goal, around) => {   // the best cell within `around` mm of the goal point
    let bestK = -1, bv = -1;
    const r = Math.ceil(around / g.cell), gk = cellAt(g, goal);
    if (gk < 0) return { k: -1, v: -1 };
    const gi = gk % g.nx, gj = (gk - gi) / g.nx;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = gi + di, j = gj + dj;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.ny || Math.hypot(di, dj) * g.cell > around) continue;
      const k = j * g.nx + i;
      if (res.best[k] > bv) { bv = res.best[k]; bestK = k; }
    }
    return { k: bestK, v: bv };
  };
  const runs = new Map();   // per door: per skipped piece
  const widestFrom = (di, skip) => { const key = di + ':' + skip; if (!runs.has(key)) runs.set(key, widest(g, starts[di], skip)); return runs.get(key); };
  for (const p of targets) {
    const id = pieces.indexOf(p), rect = rects[id], { f, at } = frontOf(p, rect), goal = [at[0] + f[0] * 150, at[1] + f[1] * 150];
    let bestD = null;
    doors.forEach((d, di) => {
      if (starts[di] < 0) return;
      const res = widestFrom(di, id), { k, v } = pick(res, goal, 200);
      const w = v > 0 ? 2 * v : 0;
      if (!bestD || w > bestD.width) bestD = { width: w, di, at: k >= 0 && v > 0 ? trace(res.from, k, id) : [r0(goal[0]), r0(goal[1])] };
    });
    if (bestD) out.push({ kind: 'piece', piece: p.guid, door: bestD.di + 1, width: bestD.width, at: bestD.at, goal: goal.map(r0), cell: g.cell });
  }
  for (let a = 0; a < doors.length; a++) for (let b = a + 1; b < doors.length; b++) {
    if (starts[a] < 0 || starts[b] < 0) continue;
    const res = widestFrom(a, -2), v = res.best[starts[b]], w = v > 0 ? 2 * v : 0;
    out.push({ kind: 'doors', door: a + 1, other: b + 1, width: w, at: v > 0 ? trace(res.from, starts[b], -2) : [r0(doors[a].x), r0(doors[a].y)], cell: g.cell });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- beds, bathrooms, toilets per person
/** `pieces` carry `room` (an index of `rooms`) and `role`. → findings (limits.people 0 = nothing is checked, except that a home with nothing to count says so). */
export function peopleChecks(rooms, pieces, limits = {}) {
  const v = { ...LIVING_START, ...limits }, out = [], people = Math.round(Number(v.people) || 0);
  const beds = pieces.filter((p) => p.role === 'bed' || p.role === 'bed2');
  const noBeds = !beds.length;
  const storey = rooms[0]?.storey ?? null;
  if ((!pieces.length && rooms.length) || (people > 0 && noBeds)) {
    out.push(mkF('nofurniture', 'look', 'home', {}, [countFig('pieces', pieces.length)], [], storey));
    return out;
  }
  if (!(people > 0)) return out;
  const places = beds.reduce((s, p) => s + (p.role === 'bed2' ? 2 : 1), 0);
  const bathRooms = new Set(pieces.filter((p) => p.role === 'bath' || p.role === 'shower').map((p) => p.room));
  const wcs = pieces.filter((p) => p.role === 'wc');
  const idOf = (p) => p.guid;
  if (places < people) out.push(mkF('bedsshort', 'act', 'home', { people, places }, [countFig('people', people), countFig('places', places)], beds.map(idOf), storey));
  if (bathRooms.size === 0 || people / bathRooms.size >= v.perBath) out.push(mkF('bathsshort', 'act', 'home', { people, baths: bathRooms.size }, [countFig('people', people), countFig('bathrooms', bathRooms.size), countFig('perBathLimit', v.perBath)], pieces.filter((p) => p.role === 'bath' || p.role === 'shower').map(idOf), storey));
  if (wcs.length === 0 || people / wcs.length >= v.perWc) out.push(mkF('wcshort', 'act', 'home', { people, wcs: wcs.length }, [countFig('people', people), countFig('toilets', wcs.length), countFig('perWcLimit', v.perWc)], wcs.map(idOf), storey));
  return out;
}

/** Limits as numbers: the typed value when it is in range, else the starting figure. */
export function livingLimits(raw = {}) {
  const out = {};
  for (const k of LIVING_FIELDS) { const n = Number(raw?.[k]), [lo, hi] = LIVING_RANGE[k]; out[k] = raw?.[k] !== undefined && raw[k] !== '' && raw[k] !== null && Number.isFinite(n) && n >= lo && n <= hi ? n : LIVING_START[k]; }
  return out;
}

export function runLivingChecks(input, limits = {}) {
  const v = livingLimits(limits), rooms = (input.rooms || []).map((r) => ({ ...r })), marks = input.marks || {};
  const all = (input.pieces || []).map((p) => ({ ...p, role: roleOf(p, marks) }));
  const findings = [];
  const counted = { rooms: rooms.length, pieces: all.length, roles: all.filter((p) => p.role).length };
  rooms.forEach((room, ri) => {
    if (!room.poly || room.poly.length < 3) return;
    const mine = all.filter((p) => p.room === ri), doors = room.doors || [], key = keyOf(room, ri), name = room.name || '';
    findings.push(...kitchenTriangle(room, mine, v, ri).findings);
    if (wantsTurning(room)) {
      const t = turningSpace(room, mine, doors, v);
      if (t.dia < v.turnDia) findings.push(mkF('turnshort', 'act', key, { name }, [mmFig('turnFree', t.dia), mmFig('turnLimit', v.turnDia)], mine.map((p) => p.guid), room.storey, { kind: 'circle', x: r0(t.x), y: r0(t.y), r: r0(t.r) }));
    }
    for (const w of walkingWidth(room, mine, doors, v)) {
      if (w.width >= v.walkMin) continue;
      const p = w.kind === 'piece' ? mine.find((q) => q.guid === w.piece) : null;
      findings.push(mkF(w.kind === 'piece' ? 'walkpiece' : 'walkdoors', 'act', key + ':' + (w.kind === 'piece' ? w.piece : w.door + '-' + w.other), { name, piece: p?.name || '', door: w.door, other: w.other ?? '' }, [mmFig('walkGot', Math.round(w.width / 10) * 10), mmFig('walkLimit', v.walkMin)], p ? [p.guid] : [], room.storey, { kind: 'point', x: w.at[0], y: w.at[1] }));
    }
  });
  findings.push(...peopleChecks(rooms, all, v));
  findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'act' ? -1 : a.level === 'ok' ? 1 : b.level === 'act' ? 1 : b.level === 'ok' ? -1 : 0));
  return { findings, counted };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-draw.js — MW.265: a whole room in one step, and two rooms made one. No DOM: tools/bimcraft-test/room-draw-test.mjs runs
 * it in Node. Plan millimetres. The rooms themselves are the ones the walls enclose (model-slabs.js syncDerived makes them);
 * this file only works out which walls are missing, and writes walls, floor and tag as ONE undo step.
 *
 *   offsetSides(points, dists)           an anticlockwise outline with side i (point i → i+1) moved dists[i] outward (− inward),
 *                                        corners where the moved sides meet
 *   planRoom(points, { mode, t, walls }) mode 'inside' (the outline is the inside faces) | 'center' (the wall centre lines).
 *                                        → { centres, segs: [{ a, b }] (walls to draw), reused: [guid] }. A side that runs along a
 *                                        straight wall of the level (their bodies would overlap) moves onto that wall's line.
 *   drawRoom({ storey, points, mode, typeKey, floor, ceiling, topLevel, height })   the op: walls, floors, ceilings (MW.686, when
 *                                        asked), tags (when the level has some)
 *   joinPlan(loopA, loopB, walls)        the wall stretches both rooms stand against → [{ guid, s0, s1, whole }]
 *   openingsIn(plan, openings)           the doors, windows and wall openings that go with those stretches (or are cut by them)
 *   joinRooms({ storey, a, b })          the op: shared stretches out (with what stands in them), one room (a's), one floor
 */
import { op, settleFor } from './model-ops.js';
import { readWalls, addWall, deleteWalls, wallType, typeThickness } from './model-walls.js';
import { storeyLoops, readDerived, addFloor, addCeiling, deleteDerived, syncDerived } from './model-slabs.js';
import { surfacesOf } from './room-link.js';   // MW.686
import { loopAt, labelPoint, inPoly, area } from './model-rooms.js';
import { readTags, addTag } from './room-bounds.js';
import { deleteSegmentIn } from './wall-tools.js';
import { val } from './ifc-util.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const PARALLEL = Math.sin(0.5 * Math.PI / 180);
const MIN_STRETCH = 10;   // a missing piece shorter than this needs no wall of its own: the walls' bodies already meet
export const SNAP_SLACK = 25;   // mm past touching bodies at which a drawn side still counts as lying on a wall

/** Anticlockwise, without repeated or in-line points. */
export function tidyOutline(points) {
  let p = points.map((q) => [Number(q[0]), Number(q[1])]).filter((q, i, all) => !i || len(sub(q, all[i - 1])) > 1);
  if (p.length > 1 && len(sub(p[0], p[p.length - 1])) <= 1) p.pop();
  for (let i = 0; p.length > 3 && i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length];
    if (Math.abs(cross(unit(sub(p[i], a)), unit(sub(c, p[i])))) < 1e-9) { p.splice(i, 1); i = -1; }
  }
  if (p.length >= 3 && area(p) < 0) p.reverse();
  return p;
}

/** Corners of the lines { p, u }: line i-1 meets line i at corner i (parallel neighbours: line i's own start). */
function corners(lines, fallback) {
  return lines.map((L, i) => {
    const K = lines[(i + lines.length - 1) % lines.length], den = cross(K.u, L.u);
    if (Math.abs(den) < 1e-9) return fallback[i];
    const s = cross(sub(L.p, K.p), L.u) / den;
    return [K.p[0] + K.u[0] * s, K.p[1] + K.u[1] * s];
  });
}
export function offsetSides(points, dists) {
  const n = points.length;
  const lines = points.map((a, i) => { const u = unit(sub(points[(i + 1) % n], a)), d = dists[i] || 0; return { p: [a[0] + u[1] * d, a[1] - u[0] * d], u }; });
  return corners(lines, points);
}

/** Walls a drawn room can stand on: straight ones that close rooms. */
const usable = (walls) => walls.filter((w) => !w.bulge && !(w.half && !w.half.bounds));

export function planRoom(points, { mode = 'inside', t, walls = [] }) {
  const outline = tidyOutline(points);
  if (outline.length < 3 || !(area(outline) > 1e4) || !(t > 0)) refuse('roomdraw.err.small');
  const drawn = mode === 'inside' ? offsetSides(outline, outline.map(() => t / 2)) : outline;
  const have = usable(walls), n = drawn.length;
  // 1. each side onto the wall it runs along: overlapping walls first, then walls that go on from it end to end
  const lines = drawn.map((a, i) => {
    const b = drawn[(i + 1) % n], u = unit(sub(b, a)), L = len(sub(b, a));
    let best = null;
    for (const w of have) {
      const wu = unit(sub(w.b, w.a));
      if (Math.abs(cross(u, wu)) > PARALLEL) continue;
      const off = Math.abs(cross(u, sub(w.a, a))), tol = (t + w.t) / 2 + SNAP_SLACK;
      if (off > tol) continue;
      const s0 = dot(sub(w.a, a), u), s1 = dot(sub(w.b, a), u);
      const over = Math.min(L, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1));
      if (over < -tol) continue;
      const rank = over > tol ? 0 : 1;
      if (!best || rank < best.rank || (rank === best.rank && off < best.off)) best = { rank, off, p: w.a, u: dot(wu, u) < 0 ? [-wu[0], -wu[1]] : wu };
    }
    return best ? { p: best.p, u: best.u } : { p: a, u };
  });
  const centres = corners(lines, drawn);
  for (let i = 0; i < n; i++) {
    const was = sub(drawn[(i + 1) % n], drawn[i]), now = sub(centres[(i + 1) % n], centres[i]);
    if (!(dot(was, now) > 0) || len(now) < t) refuse('roomdraw.err.small');   // two sides fell onto the same walls
  }
  // 2. what of each side no wall covers yet
  const segs = [], reused = new Set();
  for (let i = 0; i < n; i++) {
    const a = centres[i], b = centres[(i + 1) % n], u = unit(sub(b, a)), L = len(sub(b, a));
    const covered = [];
    for (const w of have) {
      if (Math.abs(cross(u, sub(w.a, a))) > 1 || Math.abs(cross(u, sub(w.b, a))) > 1) continue;
      const s = [dot(sub(w.a, a), u), dot(sub(w.b, a), u)].sort((x, y) => x - y), lo = Math.max(0, s[0]), hi = Math.min(L, s[1]);
      if (hi - lo > MIN_STRETCH) { covered.push([lo, hi]); reused.add(w.guid); }
    }
    covered.sort((x, y) => x[0] - y[0]);
    let from = 0;
    const at = (s) => [a[0] + u[0] * s, a[1] + u[1] * s];
    for (const [lo, hi] of [...covered, [L, L]]) {
      if (lo - from > MIN_STRETCH) segs.push({ a: at(from), b: at(lo) });
      from = Math.max(from, hi);
    }
  }
  return { centres, segs, reused: [...reused] };
}

/** The rooms of a level that lie inside an outline of wall centre lines. */
const roomsIn = (loops, centres) => loops.filter((r) => { const p = labelPoint(r.poly); return inPoly(p[0], p[1], centres); });

export function drawRoom({ storey, points, mode = 'inside', typeKey, floor = null, ceiling = null, topLevel = '', height = 0 }) {
  const pts = points.map((p) => [p[0], p[1]]);
  return op((w) => {
    const st = w.byGuid(storey);
    if (!st) refuse('model.err.nolevel');
    const type = wallType(typeKey, w);
    if (!type) refuse('model.err.walltype');
    const plan = planRoom(pts, { mode, t: typeThickness(type), walls: readWalls(w, st) });
    const before = new Set(readDerived(w).spaces.filter((s) => s.storey === st).map((s) => s.guid));
    // an anticlockwise outline: the outside of each wall is on the right of the way it runs
    const walls = plan.segs.map((s) => addWall(w, { storey: st, a: s.a, b: s.b, typeKey, topLevel, height, extSide: 'right' }));
    settleFor(w, [st]);
    const L = storeyLoops(w, st), inside = roomsIn(L.rooms, plan.centres);
    const floors = readDerived(w).floors.filter((f) => f.storey === st && f.mode === 'room');
    const made = new Map(walls.map((x) => [x.guid, x.id]));
    let floorN = 0;
    if (floor) for (const loop of inside) {
      if (floors.some((f) => loopAt(L.rooms, f.seed) === loop)) continue;
      const f = addFloor(w, { ...floor, storey: st, seed: labelPoint(loop.poly), mode: 'room' });
      made.set(f.guid, f.id); floorN++;
    }
    let ceilingN = 0;   // MW.686
    if (ceiling) for (const loop of inside) {
      const D = readDerived(w), at = labelPoint(loop.poly);
      if (surfacesOf(D, L, { storey: st, seed: at, ceilingLink: '' }).ceiling.state !== 'none') continue;
      const c = addCeiling(w, { ...ceiling, storey: st, seed: at, mode: 'room' });
      made.set(c.guid, c.id); ceilingN++;
    }
    if (!walls.length && !floorN && !ceilingN) refuse('roomdraw.err.have');
    syncDerived(w, st);
    const fresh = readDerived(w).spaces.filter((s) => s.storey === st && !before.has(s.guid));
    // tags follow the level's habit: where rooms are tagged, the new ones are tagged too
    const tags = readTags(w).filter((x) => x.storey === st && x.kind === 'room');
    if (tags.length) for (const s of fresh) addTag(w, { target: s.guid, paper: tags[tags.length - 1].paper });
    const ids = walls.map((x) => x.id);
    return { id: ids[ids.length - 1] ?? null, ids, made, counts: { walls: walls.length, floors: floorN, ceilings: ceilingN, reused: plan.reused.length, rooms: fresh.map((s) => s.guid) } };
  });
}

// --------------------------------------------------------------------------------------------------------- join rooms
/** Where a room's inside faces run along a wall: stations from the wall's start, with the side (+1 left, −1 right). */
function facesAlong(loop, wall) {
  const u = unit(sub(wall.b, wall.a)), L = len(sub(wall.b, wall.a)), out = [];
  for (let i = 0; i < loop.poly.length; i++) {
    const p = loop.poly[i], q = loop.poly[(i + 1) % loop.poly.length], e = unit(sub(q, p));
    if (Math.abs(cross(u, e)) > PARALLEL) continue;
    const off = cross(u, sub(p, wall.a));
    if (Math.abs(Math.abs(off) - wall.t / 2) > 1) continue;
    const s = [dot(sub(p, wall.a), u), dot(sub(q, wall.a), u)].sort((x, y) => x - y), lo = Math.max(0, s[0]), hi = Math.min(L, s[1]);
    if (hi - lo > 1) out.push({ lo, hi, side: Math.sign(off) });
  }
  return out;
}
/** Stations of a wall where another wall's line meets it, with that wall's thickness. */
function junctions(wall, walls) {
  const u = unit(sub(wall.b, wall.a)), L = len(sub(wall.b, wall.a)), out = [{ s: 0, t: wall.t }, { s: L, t: wall.t }];
  for (const o of walls) {
    if (o.guid === wall.guid || o.bulge) continue;
    const v = unit(sub(o.b, o.a)), den = cross(u, v);
    if (Math.abs(den) < PARALLEL) continue;
    const d = sub(o.a, wall.a), s = cross(d, v) / den, r = cross(d, u) / den, reach = wall.t / 2 + 1;
    if (r < -reach || r > len(sub(o.b, o.a)) + reach || s < -o.t || s > L + o.t) continue;
    out.push({ s: Math.max(0, Math.min(L, s)), t: o.t });
  }
  return out;
}
export function joinPlan(loopA, loopB, walls) {
  const out = [];
  for (const wall of walls) {
    if (wall.bulge) continue;
    const A = facesAlong(loopA, wall), B = facesAlong(loopB, wall), L = len(sub(wall.b, wall.a));
    const J = junctions(wall, walls);
    for (const a of A) for (const b of B) {
      if (a.side === b.side) continue;
      let lo = Math.max(a.lo, b.lo), hi = Math.min(a.hi, b.hi);
      if (hi - lo <= wall.t) continue;
      // out to where the walls that end the two rooms meet this one (a room's face stops half their thickness short)
      const near = (s) => J.filter((j) => Math.abs(j.s - s) <= j.t / 2 + 2).sort((x, y) => Math.abs(x.s - s) - Math.abs(y.s - s))[0];
      lo = near(lo)?.s ?? lo; hi = near(hi)?.s ?? hi;
      out.push({ guid: wall.guid, s0: lo, s1: hi, whole: lo < 50 && hi > L - 50 });
    }
  }
  return out;
}
export function openingsIn(plan, openings) {
  return openings.filter((o) => plan.some((x) => x.guid === o.wallGuid && (x.whole || (o.offset + o.width > x.s0 + 0.5 && o.offset < x.s1 - 0.5))));
}
const loopsFor = (L, derived, st, a, b) => {
  const of = (g) => { const s = derived.spaces.find((x) => x.guid === g && x.storey === st); const loop = s && loopAt(L.rooms, s.seed); if (!loop) refuse('roomdraw.err.noroom'); return { s, loop }; };
  const A = of(a), B = of(b);
  if (A.loop === B.loop) refuse('roomdraw.err.same');
  return [A, B];
};

export function joinRooms({ storey, a, b }) {
  const fixed = new Map();
  return op((w) => {
    const st = w.byGuid(storey);
    if (!st) refuse('model.err.nolevel');
    const L = storeyLoops(w, st), D = readDerived(w), [A, B] = loopsFor(L, D, st, a, b);
    const walls = readWalls(w, st), plan = joinPlan(A.loop, B.loop, walls);
    if (!plan.length) refuse('roomdraw.err.nowall');
    // one room, one floor, one ceiling: the first room's own stay; the second's go where the first already has one
    const on = (list, loop) => list.filter((x) => x.storey === st && x.mode === 'room' && !x.held && loopAt(L.rooms, x.seed) === loop);
    const gone = [B.s.guid];
    if (on(D.floors, A.loop).length) gone.push(...on(D.floors, B.loop).map((x) => x.guid));
    if (on(D.ceilings, A.loop).length) gone.push(...on(D.ceilings, B.loop).map((x) => x.guid));
    deleteDerived(w, gone);
    for (const guid of new Set(plan.map((x) => x.guid))) {
      const stretches = plan.filter((x) => x.guid === guid);
      if (stretches.some((x) => x.whole)) { deleteWalls(w, [guid]); continue; }
      // from the far end back, so the stations of the nearer stretches stay good
      for (const x of stretches.sort((p, q) => q.s0 - p.s0)) deleteSegmentIn(w, guid, x.s0, x.s1, (i) => { const k = guid + ':' + x.s0 + ':' + i; if (!fixed.has(k)) fixed.set(k, val(w.guid())); return fixed.get(k); });
    }
    settleFor(w, [st]);
    const id = w.byGuid(A.s.guid);
    return { id, ids: id ? [id] : [] };
  });
}

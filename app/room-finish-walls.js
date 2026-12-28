/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-finish-walls.js — MW.265: finish walls (linings) along a room's sides. No DOM: tools/bimcraft-test/room-draw-test.mjs
 * runs it in Node. Plan millimetres. These are ordinary walls of a chosen type standing inside the room against the walls
 * around it; room finishes as data (finishes-model.js) are something else.
 *
 *   sideHosts(poly, walls)                    per side of a room's inside outline (side i = point i → i+1): the walls it runs on
 *   finishPlan(poly, walls, t, sides)         → [{ side, a, b, host, hosts }] centre lines half a thickness into the room, meeting
 *                                             at the corners; a side with no wall (a room separator) or already lined gets none
 *   carriedOpenings(fin, walls, openings, height)   the doors, windows and wall openings of the host walls as plain wall
 *                                             openings at the same place on the finish wall
 *   addFinishWalls({ storey, room, sides, typeKey, height })     the op (one undo step); height 0 = the room's own
 *   flipFinishWall(guid)                      the op: that side to the other face of its host, its neighbours trimmed to suit
 *   readFinish(w, id) · finishWallsOf(w, roomGuid)
 *
 * Each made wall carries CadCraft_FinishWall: Room (GlobalId), RoomName, Host (GlobalId), Side, Sides, Face ('room' | 'other').
 */
import { op, settleFor, afterWallMoveFor } from './model-ops.js';
import { readWalls, addWall, updateWall, regenWalls, wallType, typeThickness } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { readLevels } from './model-levels.js';
import { spaceHeight } from './space-boundaries.js';
import { readWallOpenings, putOpening } from './wall-shape.js';
import { offsetSides } from './room-draw.js';
import { ids } from './ifc-util.js';
import { tieFrom, writeTie } from './wall-host.js';   // MW.1653

export const FINISH_PSET = 'CadCraft_FinishWall';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const PARALLEL = Math.sin(0.5 * Math.PI / 180);

export function sideHosts(poly, walls) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], u = unit(sub(b, a)), L = len(sub(b, a)), out = [];
    for (const w of walls) {
      if (w.bulge || Math.abs(cross(u, unit(sub(w.b, w.a)))) > PARALLEL) continue;
      if (Math.abs(Math.abs(cross(u, sub(w.a, a))) - w.t / 2) > 1) continue;
      const s = [dot(sub(w.a, a), u), dot(sub(w.b, a), u)].sort((x, y) => x - y), over = Math.min(L, s[1]) - Math.max(0, s[0]);
      if (over > 10) out.push({ guid: w.guid, over });
    }
    return out.sort((x, y) => y.over - x.over).map((x) => x.guid);
  });
}

export function finishPlan(poly, walls, t, sides = null, lined = new Set()) {
  const hosts = sideHosts(poly, walls);
  const take = poly.map((_, i) => (!sides || sides.includes(i)) && hosts[i].length > 0 && !hosts[i].some((g) => lined.has(g)));
  const line = offsetSides(poly, take.map((x) => (x ? -t / 2 : 0)));
  const out = [];
  poly.forEach((p, i) => {
    if (!take[i]) return;
    const a = line[i], b = line[(i + 1) % poly.length];
    if (!(dot(sub(b, a), sub(poly[(i + 1) % poly.length], p)) > 0) || len(sub(b, a)) < 20) return;   // a jog shorter than the lining
    out.push({ side: i, a, b, host: hosts[i][0], hosts: hosts[i] });
  });
  return out;
}

export function carriedOpenings(fin, walls, openings, height) {
  const u = unit(sub(fin.b, fin.a)), L = len(sub(fin.b, fin.a)), out = [];
  for (const o of openings) {
    if (!fin.hosts.includes(o.wallGuid)) continue;
    const w = walls.find((x) => x.guid === o.wallGuid), e = unit(sub(w.b, w.a));
    const at = (s) => dot(sub([w.a[0] + e[0] * s, w.a[1] + e[1] * s], fin.a), u);
    const s = [at(o.offset), at(o.offset + o.width)].sort((x, y) => x - y), lo = Math.max(0, s[0]), hi = Math.min(L, s[1]);
    const sill = Math.max(0, o.sill), top = Math.min(height, o.sill + o.height);
    if (hi - lo >= 50 && top - sill >= 50) out.push({ offset: lo, width: hi - lo, sill, height: top - sill, of: o.guid, ...(o.head && Math.abs(hi - lo - o.width) < 1 && Math.abs(top - sill - o.height) < 1 ? { head: o.head } : {}) });   // MW.266: a whole opening keeps its shaped head (all are symmetric)
  }
  return out;
}

export function readFinish(w, id) {
  const ps = w.readPset(id, FINISH_PSET);
  return ps && ps.Room ? { room: String(ps.Room), roomName: String(ps.RoomName || ''), host: String(ps.Host || ''), side: Number(ps.Side), sides: Number(ps.Sides), face: ps.Face === 'other' ? 'other' : 'room' } : null;
}
/** Every finish wall of the file (or of one room): { guid, id, storey, a, b, t, …readFinish }. */
export function finishWallsOf(w, room = null, walls = readWalls(w)) {
  let any = false;
  try { any = ids(w.api, w.mid, 'IFCWALL', true).length > 0; } catch (e) { any = walls.length > 0; }
  if (!any) return [];
  return walls.map((x) => { const f = readFinish(w, x.id); return f && (!room || f.room === room) ? { guid: x.guid, id: x.id, storey: x.storey, a: x.a, b: x.b, t: x.t, ...f } : null; }).filter(Boolean);
}

export function addFinishWalls({ storey, room, sides = null, typeKey, height = 0 }) {
  const want = sides ? sides.slice() : null;
  return op((w) => {
    const st = w.byGuid(storey);
    if (!st) refuse('model.err.nolevel');
    const type = wallType(typeKey, w);
    if (!type) refuse('model.err.walltype');
    const L = storeyLoops(w, st), D = readDerived(w), space = D.spaces.find((s) => s.guid === room && s.storey === st);
    const loop = space && loopAt(L.rooms, space.seed);
    if (!loop) refuse('roomdraw.err.noroom');
    const levels = readLevels(w), li = levels.findIndex((l) => l.id === st);
    const h = height > 0 ? height : spaceHeight({ level: levels[li], above: levels[li + 1] || null }, loop, L, D.ceilings.filter((c) => c.storey === st)).h;
    const lined = new Set(finishWallsOf(w, room, L.walls).map((x) => x.guid));
    const plan = finishPlan(loop.poly, L.walls, typeThickness(type), want, lined);
    if (!plan.length) refuse(lined.size ? 'roomdraw.err.lined' : 'roomdraw.err.noside');
    const hostWalls = readWalls(w), openings = [...readOpenings(w, null, hostWalls), ...readWallOpenings(w, hostWalls)];
    const name = [space.number, space.name].filter(Boolean).join(' ');
    const made = new Map();
    const walls = plan.map((fin) => {
      // the outside of the lining against its host (on the right of the way round the room), the finished face to the room
      const r = addWall(w, { storey: st, a: fin.a, b: fin.b, typeKey, height: h, extSide: 'right' });
      w.upsertPset(r.id, FINISH_PSET, [['Room', 'IFCIDENTIFIER', room], ['RoomName', 'IFCLABEL', name], ['Host', 'IFCIDENTIFIER', fin.host], ['Side', 'IFCINTEGER', fin.side], ['Sides', 'IFCINTEGER', loop.poly.length], ['Face', 'IFCLABEL', 'room']]);
      made.set(r.guid, r.id);
      return { fin, guid: r.guid };
    });
    settleFor(w, [st]);
    const now = readWalls(w), cut = new Set();
    let holes = 0;
    for (const { fin, guid } of walls) {
      const wall = now.find((x) => x.guid === guid);
      for (const o of carriedOpenings({ ...fin, a: wall.a, b: wall.b }, hostWalls, openings, h)) { putOpening(w, wall, o, w.gid()); cut.add(guid); holes++; }
    }
    if (cut.size) regenWalls(w, st, [...cut]);
    const list = [...made.values()];
    return { id: list[list.length - 1], ids: list, made, counts: { walls: list.length, openings: holes } };
  });
}

/** Where the line through a along u meets the line through p along v (null: parallel). */
const meet = (a, u, p, v) => { const den = cross(u, v); if (Math.abs(den) < 1e-9) return null; const s = cross(sub(p, a), v) / den; return [a[0] + u[0] * s, a[1] + u[1] * s]; };

export function flipFinishWall(guid) {
  return op((w) => {
    const before = readWalls(w), wall = before.find((x) => x.guid === guid), f = wall && readFinish(w, wall.id);
    if (!f) refuse('roomdraw.err.notfinish');
    const host = before.find((x) => x.guid === f.host && !x.bulge);
    if (!host) refuse('roomdraw.err.nohost');
    const u = unit(sub(host.b, host.a)), n = [-u[1], u[0]];
    const off = cross(u, sub([(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2], host.a));
    const roomSide = (f.face === 'room' ? 1 : -1) * Math.sign(off || 1);
    const move = (p) => [p[0] - 2 * off * n[0], p[1] - 2 * off * n[1]];
    const a = move(wall.a), b = move(wall.b), face = f.face === 'room' ? 'other' : 'room';
    const ops0 = readOpenings(w, null, before);
    updateWall(w, guid, { a, b }, { carryJoined: false });
    w.upsertPset(wall.id, FINISH_PSET, [['Face', 'IFCLABEL', face]]);
    // the linings either side run to this one while it is in the room, and on to the host's face when it is not
    const target = face === 'room' ? { p: a, u: unit(sub(b, a)) } : { p: [host.a[0] + n[0] * roomSide * host.t / 2, host.a[1] + n[1] * roomSide * host.t / 2], u };
    // MW.1653: its tie now says the other face (the neighbours below only get longer or shorter along their hosts)
    const moved = readWalls(w).find((x) => x.guid === guid), tie = tieFrom(host, moved);
    if (tie) writeTie(w, wall.id, tie);
    const changed = [];
    for (const x of finishWallsOf(w, f.room, before)) {
      if (x.guid === guid || x.storey !== wall.storey || x.face !== 'room') continue;
      const d = ((x.side - f.side) % f.sides + f.sides) % f.sides;
      if (d !== 1 && d !== f.sides - 1) continue;
      const end = d === 1 ? 'a' : 'b';   // the next side starts at this one's end of the room, the one before ends there
      const p = meet(x.a, unit(sub(x.b, x.a)), target.p, target.u);
      if (!p || len(sub(p, x[end])) > wall.t + host.t + 50) continue;
      updateWall(w, x.guid, { [end]: p }, { carryJoined: false });
      changed.push(x.guid);
    }
    if (changed.length) afterWallMoveFor(w, before, ops0, changed);
    settleFor(w, [wall.storey], [guid, ...changed]);
    return { id: wall.id, ids: [wall.id] };
  });
}

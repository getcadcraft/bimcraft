/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors (keys the page translates). */
/**
 * room-plan-bim.js: room-plan.js's plan written into the model: outer and inner walls on one level, a door into every room and the rooms
 * named, ONE undo step. No DOM (tools/bimcraft-test/room-plan-test.mjs runs it in Node). The model is in millimetres, the layout in metres.
 *
 *   planForModel(w, opts) → { plan, types }     the layout with the chosen wall types' thicknesses and door width; changes nothing
 *   wallsInside(w, storey, at, outline) → n      walls of the level that reach into the rectangle
 *   placeRoomPlan(opts) → op; .result() → { plan, walls [guid], doors [guid], rooms [{ guid, name, area_m2 }] }
 *   opts: { storey (GlobalId), rooms [{ name, count?, area? (m²) | width, depth (mm) }], outline? { width, depth } (mm, outside of the walls),
 *           entrance?, outerType?, innerType?, doorType?, at? [x, y] (mm, the outline's lower left corner), overlap? }
 */
import { op, settleFor, afterOpeningsFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readWalls, addWall, wallType, typeThickness } from './model-walls.js';
import { addOpening, openingType } from './model-openings.js';
import { storeyLoops, readDerived, updateDerived } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { planRooms } from './room-plan.js';

export const DEFAULT_TYPES = { outer: 'ext-2x6', inner: 'int-2x4', door: 'door-single' };
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };

/** A refusal's fill with its areas (square metres) as text: the outline's numbers. */
export const errorFill = (fill, area) => (fill && fill.need !== undefined ? { ...fill, have: area(fill.have), need: area(fill.need), rooms: area(fill.rooms) } : fill);

export function planForModel(w, { rooms, outline = null, entrance = '', outerType, innerType, doorType } = {}) {
  const outer = outerType || DEFAULT_TYPES.outer, inner = innerType || DEFAULT_TYPES.inner, door = doorType || DEFAULT_TYPES.door;
  const to = wallType(outer, w), ti = wallType(inner, w), d = openingType(door);
  if (!to || !ti) refuse('model.err.walltype');
  if (!d || d.kind !== 'door' || d.garage) refuse('model.err.opentype');
  const m = (v) => (v === undefined || v === null || v === '' ? v : Number(v) / 1000);
  const plan = planRooms({
    rooms: (rooms || []).map((r) => ({ name: r.name, count: r.count, area: r.area, width: m(r.width), depth: m(r.depth) })),
    outline: outline && (outline.width || outline.depth) ? { width: m(outline.width), depth: m(outline.depth) } : null,
    wall: { outer: typeThickness(to) / 1000, inner: typeThickness(ti) / 1000 }, door: { width: d.width / 1000 }, entrance,
  });
  return { plan, types: { outer, inner, door } };
}

/** Does the segment a-b reach into the box [x0, y0, x1, y1]? */
function reaches(a, b, [x0, y0, x1, y1]) {
  let t0 = 0, t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - x0], [d[0], x1 - a[0]], [-d[1], a[1] - y0], [d[1], y1 - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}
export function wallsInside(w, storey, at, outline) {
  const st = w.byGuid(storey);
  if (!st) refuse('model.err.nolevel');
  const box = [at[0] - 1, at[1] - 1, at[0] + outline.width * 1000 + 1, at[1] + outline.depth * 1000 + 1];
  return readWalls(w, st).filter((x) => reaches(x.a, x.b, box)).length;
}

/** opts.sizeName({ Width, Height }): the name of the doors' size when the file does not have it yet (without it: whole mm). */
export function placeRoomPlan(opts = {}) {
  let last = null, doorSize = null;   // doorSize: the name given once, kept for Redo
  const run = op((w) => {
    const st = w.byGuid(opts.storey);
    if (!st) refuse('model.err.nolevel');
    const { plan, types } = planForModel(w, opts);
    const at = opts.at && opts.at.every((v) => Number.isFinite(Number(v))) ? [Number(opts.at[0]), Number(opts.at[1])] : [0, 0];
    const there = wallsInside(w, opts.storey, at, plan.outline);
    if (there && !opts.overlap) refuse('roomplan.err.overlap', { n: there });
    const levels = readLevels(w), i = levels.findIndex((l) => l.id === st), above = levels[i + 1];
    const top = above ? { topLevel: above.guid } : { height: levels[i].height };
    const P = (p) => [at[0] + p[0] * 1000, at[1] + p[1] * 1000];
    const before = new Set(readDerived(w).spaces.filter((s) => s.storey === st).map((s) => s.guid));
    const add = (s, typeKey) => addWall(w, { storey: st, a: P(s.a), b: P(s.b), typeKey, extSide: 'right', ...top });
    const made = [...plan.walls.outer.map((s) => add(s, types.outer)), ...plan.walls.inner.map((s) => add(s, types.inner))];
    settleFor(w, [st]);
    const mine = new Set(made.map((x) => String(x.guid?.value ?? x.guid)));
    const walls = readWalls(w, st).filter((x) => mine.has(x.guid));
    const doors = [], hosts = new Set();
    for (const d of plan.doors) {
      const along = d.axis === 'x' ? 0 : 1, across = 1 - along;
      const line = at[across] + d.at * 1000, s0 = at[along] + d.s0 * 1000, width = d.width * 1000;
      const host = walls.find((x) => Math.abs(x.a[across] - line) < 1 && Math.abs(x.b[across] - line) < 1
        && Math.min(x.a[along], x.b[along]) <= s0 + 1 && Math.max(x.a[along], x.b[along]) >= s0 + width - 1);
      if (!host) refuse('roomplan.err.door', { name: plan.rooms[d.room].name });
      const forward = host.b[along] > host.a[along];
      const offset = forward ? s0 - host.a[along] : host.a[along] - (s0 + width);
      // the leaf swings into the room it opens to (the front door: into the entrance room)
      const r = plan.rooms[d.room].rect, c = P([r.x + r.width / 2, r.y + r.depth / 2]);
      const left = (host.b[0] - host.a[0]) * (c[1] - host.a[1]) - (host.b[1] - host.a[1]) * (c[0] - host.a[0]) > 0;
      const o = addOpening(w, { wall: host.guid, typeKey: types.door, offset, width, face: left ? 'left' : 'right', sizeName: doorSize ??= opts.sizeName?.({ Width: width, Height: openingType(types.door).height }) });
      doors.push(o.guid); hosts.add(host.guid);
    }
    afterOpeningsFor(w, [...hosts]);
    const loops = storeyLoops(w, st).rooms;
    const fresh = readDerived(w).spaces.filter((s) => s.storey === st && !before.has(s.guid));
    const named = [], taken = new Set();
    for (const room of plan.rooms) {
      const loop = loopAt(loops, P([room.rect.x + room.rect.width / 2, room.rect.y + room.rect.depth / 2]));
      const space = loop && readDerived(w).spaces.find((s) => s.storey === st && !taken.has(s.guid) && loopAt(loops, s.seed) === loop);
      if (!space) refuse('roomplan.err.rooms', { made: fresh.length, n: plan.rooms.length });
      taken.add(space.guid);
      updateDerived(w, space.guid, { name: room.name });
      named.push({ guid: space.guid, name: room.name, area_m2: Math.round(Math.abs(loop.area) / 1e4) / 100 });
    }
    // a wall that missed its neighbour would leave one big room: the count must be the list's (with other walls inside, they may cut more)
    if (!there && fresh.length !== plan.rooms.length) refuse('roomplan.err.rooms', { made: fresh.length, n: plan.rooms.length });
    const plain = (g) => String(g?.value ?? g);
    last = { plan, walls: walls.map((x) => x.guid), doors: doors.map(plain), rooms: named };
    const ids = made.map((x) => x.id);
    return { id: ids[ids.length - 1], ids, made: new Map(made.map((x) => [plain(x.guid), x.id])) };
  });
  const o = (ed) => run(ed);
  o.result = () => last;
  return o;
}

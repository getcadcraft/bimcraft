/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-link.js — MW.686: what a room holds. No DOM: bin/test-bimcraft.mjs --roomdraw runs it in Node. Plan millimetres.
 * The holding itself is in model-slabs.js (CadCraft_Room FloorLink, CeilingLink; syncDerived).
 *
 *   surfacesOf(D, L, room, drawn) → { floor, ceiling }, each { state, el }:
 *        D = readDerived(w), L = the level's loops (storeyLoops), room = one of D.spaces, drawn = readDrawnFloors(w, storey).
 *        state  'none'      nothing over (under) the room
 *               'linked'    it takes the room's outline
 *               'held'      let go: it keeps the outline it had
 *               'building'  the whole building's one
 *               'outline'   a ceiling or floor drawn by hand
 *               'shared'    one that covers this room and another: left as it is
 *   makeSurfaces({ guid, floor, ceiling }) → op: the floor and / or ceiling a room has none of, in one undo step
 *   keepLinked({ guid, kind: 'floor' | 'ceiling', on }) → op: the room holds it (it takes the room's outline) or lets it go
 */
import { op } from './model-ops.js';
import { readDerived, storeyLoops, syncDerived, addFloor, addCeiling, holdSurface, FLOOR_PSET, CEILING_PSET, ROOM_PSET } from './model-slabs.js';
import { loopAt, ceilingLoop, labelPoint, inPoly } from './model-rooms.js';
import { readDrawnFloors } from './model-floors.js';
import { round } from './model-write.js';
import { val } from './ifc-util.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
// the property set names are read on use: model-slabs.js is in an import circle with this file, so they are not set yet at load
const KINDS = { floor: ['floors', 'floorLink', 'FloorLink', () => FLOOR_PSET], ceiling: ['ceilings', 'ceilingLink', 'CeilingLink', () => CEILING_PSET] };

export function surfacesOf(D, L, room, drawn = []) {
  const loop = loopAt(L.rooms, room.seed), out = {};
  for (const [kind, [list, key]] of Object.entries(KINDS)) {
    out[kind] = { state: 'none', el: null };
    if (!loop) continue;
    const here = D[list].filter((x) => x.storey === room.storey);
    const follows = (x) => x.mode === 'room' && !x.held && loopAt(L.rooms, x.seed) === loop;
    const own = here.find((x) => x.guid === room[key] && x.mode === 'room' && !x.held) || here.find(follows);
    if (own) { out[kind] = { state: 'linked', el: own }; continue; }
    const at = labelPoint(loop.poly);
    const shape = (x) => x.held || (x.mode === 'building' ? loopAt(L.outlines, x.seed) : x.mode === 'outline' ? ceilingLoop(x, L) : null);
    const others = [...here.map((x) => [x, shape(x), x.held ? 'held' : x.mode]), ...(kind === 'floor' ? drawn.filter((f) => f.storey === room.storey && f.use !== 'roof').map((f) => [f, { poly: f.points }, 'outline']) : [])];
    for (const [x, s, how] of others) {
      if (!s || !inPoly(at[0], at[1], s.poly)) continue;
      const rooms = L.rooms.filter((r) => inPoly(...labelPoint(r.poly), s.poly)).length;
      out[kind] = { state: rooms > 1 ? 'shared' : how, el: x };
      break;
    }
  }
  return out;
}

/** The room, its level's loops and what it has, inside an op. */
function facts(w, guid) {
  const D = readDerived(w), room = D.spaces.find((s) => s.guid === guid);
  if (!room) refuse('model.err.gone');
  const L = storeyLoops(w, room.storey), loop = loopAt(L.rooms, room.seed);
  if (!loop) refuse('model.err.noroom');
  return { D, L, room, loop, has: surfacesOf(D, L, room, readDrawnFloors(w, room.storey)) };
}

export function makeSurfaces({ guid, floor = null, ceiling = null }) {
  const fixed = {};
  return op((w) => {
    const { room, loop, has } = facts(w, guid);
    const made = new Map();
    for (const [kind, spec, add] of [['floor', floor, addFloor], ['ceiling', ceiling, addCeiling]]) {
      if (!spec || has[kind].state !== 'none') continue;
      const g = fixed[kind] ||= val(w.guid());
      const r = add(w, { ...spec, storey: room.storey, seed: labelPoint(loop.poly), mode: 'room', guid: g });
      made.set(r.guid, r.id);
    }
    if (!made.size) refuse('roomdraw.err.linked');
    syncDerived(w, room.storey);
    return { id: room.id, ids: [...made.values()], made };
  });
}

export function keepLinked({ guid, kind, on }) {
  return op((w) => {
    const { room, loop, has } = facts(w, guid);
    const [, , prop, psetName] = KINDS[kind], pset = psetName(), { state, el } = has[kind];
    if (state !== (on ? 'held' : 'linked')) refuse('model.err.gone');
    if (on) {
      const sd = labelPoint(loop.poly);
      w.upsertPset(el.id, pset, [['Held', 'IFCBOOLEAN', false], ['ShapeKey', 'IFCIDENTIFIER', ''], ...(kind === 'ceiling' ? [['Mode', 'IFCLABEL', 'room']] : []),
        ['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))]]);
    } else holdSurface(w, kind, el.id, loop);
    w.upsertPset(room.id, ROOM_PSET, [[prop, 'IFCIDENTIFIER', on ? el.guid : '-']]);
    syncDerived(w, room.storey);
    return { id: room.id, ids: [room.id] };
  });
}

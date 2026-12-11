/* SPDX-License-Identifier: Apache-2.0 */
/**
 * block-connect.js — connectors on placed blocks and library items, in the model (0.14 MW.447, lanes 2 and 3). No DOM.
 * The maths (matching, the pull, the join list) is connectors.js (lib/paramblock, shared); this file reads and writes what a PLACED item keeps:
 *
 *   CadCraft_LibraryItem.Connectors   (IFCTEXT, JSON list) on the element: its connectors in its own coordinates, as placed
 *   CadCraft_BlockJoins.Joins         (IFCTEXT, JSON [[guidA, connectorA, guidB, connectorB], …]) on BOTH joined elements
 *
 * A join is live only while both elements list it, both still exist with those connectors and the two points still meet (so moving one
 * item away on its own ends the join without anyone saying so, and deleting an item frees its neighbours' connectors). Files made by an
 * earlier version have neither set and read as "no connectors". Another program sees two ordinary property sets.
 *
 *   readBlocks(w)                        → { items: [{ id, guid, name, storey, x, y, z, rot, connectors, stored }], joins }
 *   pullFor(state, moving, reach)        → { connector, to: {item, connector}, placement, distance, mark: [x, y] } | null
 *   joinOp(pairs) / releaseOp(guid)      → (ed) => result   for IfcEditor.modelChange
 *   rowOf(state, guid)                   → [guid]   the item and everything joined to it
 */
import { ModelWriter } from './model-write.js';
import { placedItems } from './model-move.js';
import * as C from './connectors.js';

export const LIB_PSET = 'CadCraft_LibraryItem';
export const JOIN_PSET = 'CadCraft_BlockJoins';
const MEET_MM = 2, MEET_DEG = 1;

const parse = (s) => { try { return JSON.parse(String(s || '[]')); } catch { return []; } };
export const connectorsText = (list) => JSON.stringify(C.cleanConnectors(list));

/** The placed items of the model with their connectors and the joins they keep, and the joins that are alive. */
export function readBlocks(w, storey = null) {
  const items = [], world = new Map();
  try { for (const p of w.placements()) world.set(p.id, p); } catch { /* no placements */ }
  for (const it of placedItems(w, storey)) {
    let lib = null, jp = null;
    try { lib = w.readPset(it.id, LIB_PSET); jp = w.readPset(it.id, JOIN_PSET); } catch { /* an element without sets */ }
    items.push({ id: it.id, guid: it.guid, name: it.name, storey: it.storey, x: it.x, y: it.y, z: it.z, rot: it.rot, itemNumber: it.itemNumber,
      wx: world.get(it.id)?.x ?? it.x, wy: world.get(it.id)?.y ?? it.y, wrot: world.get(it.id)?.rot ?? it.rot,   // the same item in the model's own axes (where a pointer works)
      connectors: C.cleanConnectors(parse(lib?.Connectors)), stored: C.joinsFromText(jp?.Joins) });
  }
  return { items, joins: aliveJoins(items) };
}

const key = (j) => [C.joinKey(j.a.item, j.a.connector), C.joinKey(j.b.item, j.b.connector)].sort().join('|');
function meets(a, ca, b, cb) {
  if (a.storey !== b.storey) return false;
  const wa = C.worldConnector(ca, a), wb = C.worldConnector(cb, b);
  if (Math.hypot(wa.x - wb.x, wa.y - wb.y) > MEET_MM) return false;
  const d = Math.abs(C.normDeg(wa.dir - wb.dir - (ca.mode === 'end' ? 180 : 0)));
  return d <= MEET_DEG;
}
function aliveJoins(items) {
  const by = new Map(items.map((i) => [i.guid, i])), count = new Map(), first = new Map();
  for (const it of items) for (const j of it.stored) {
    if (j.a.item !== it.guid && j.b.item !== it.guid) continue;   // a join keeps to the items it names
    const k = key(j);
    (count.get(k) || count.set(k, new Set()).get(k)).add(it.guid);
    if (!first.has(k)) first.set(k, j);
  }
  let out = [];
  for (const [k, j] of first) {
    if (count.get(k).size < 2) continue;   // both sides must say so
    const a = by.get(j.a.item), b = by.get(j.b.item);
    const ca = a?.connectors.find((c) => c.name === j.a.connector), cb = b?.connectors.find((c) => c.name === j.b.connector);
    if (!a || !b || !ca || !cb || !C.matches(ca, cb) || !meets(a, ca, b, cb)) continue;
    const r = C.addJoin(out, j.a.item, j.a.connector, j.b.item, j.b.connector);
    if (r.ok) out = r.joins;
  }
  return out;
}

export const rowOf = (state, guid) => C.rowOf(state.joins, guid);
export const joinedTo = (state, guid) => state.joins.filter((j) => j.a.item === guid || j.b.item === guid);

/**
 * The pull for an item that is placed or dragged. moving: { guid (null for a new item), connectors, x, y, rot, z?, storey }.
 * frame 'plan' = the storey's own plan axes (moving an item); 'world' = the model's axes (the pointer while placing).
 * The item's own joins do not count (moving it on its own ends them), the others' connectors that are taken are not offered.
 */
export function pullFor(state, moving, reach, frame = 'plan') {
  if (!(reach > 0) || !moving.connectors?.length) return null;
  const self = moving.guid || '#new';
  const others = state.items.filter((i) => i.guid !== moving.guid && i.connectors.length && (moving.storey === null || moving.storey === undefined || i.storey === moving.storey))
    .map((i) => ({ item: i.guid, connectors: i.connectors, placement: frame === 'world' ? { x: i.wx, y: i.wy, rot: i.wrot, z: i.z } : { x: i.x, y: i.y, rot: i.rot, z: i.z } }));
  const taken = C.takenSet(state.joins.filter((j) => j.a.item !== moving.guid && j.b.item !== moving.guid));
  const r = C.pull({ item: self, connectors: moving.connectors, placement: { x: moving.x, y: moving.y, rot: moving.rot || 0, z: moving.z || 0 } }, others, reach, taken);
  if (!r) return null;
  const target = others.find((o) => o.item === r.to.item), tc = target.connectors.find((c) => c.name === r.to.connector);
  const m = C.worldConnector(tc, target.placement);
  return { ...r, mark: [m.x, m.y], targetName: state.items.find((i) => i.guid === r.to.item)?.name || '' };
}

/** Write each item's own join list from the whole list (an item that no longer has any is cleared). */
function writeJoins(w, state, joins) {
  for (const it of state.items) {
    const mine = joins.filter((j) => j.a.item === it.guid || j.b.item === it.guid);
    const text = C.joinsToText(mine);
    if (!mine.length && !it.stored.length) continue;
    if (text === C.joinsToText(it.stored)) continue;
    w.upsertPset(it.id, JOIN_PSET, [['Joins', 'IFCTEXT', text]]);
  }
}

/** Join pairs [{ a: {item, connector}, b: {item, connector} }] (guids): one change. */
export function joinOp(pairs) {
  return (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => {
    const state = readBlocks(w);
    let joins = state.joins;
    for (const p of pairs) { const r = C.addJoin(joins, p.a.item, p.a.connector, p.b.item, p.b.connector); if (r.ok) joins = r.joins; }
    writeJoins(w, state, joins);
    return { id: null, ids: [] };
  });
}
/** The picked item leaves its row: its joins go, its neighbours' connectors are free again. */
export function releaseOp(guid) {
  return (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => {
    const state = readBlocks(w);
    writeJoins(w, state, C.release(state.joins, guid));
    return { id: null, ids: [] };
  });
}

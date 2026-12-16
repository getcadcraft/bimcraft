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
import { ModelWriter, scaleT } from './model-write.js';
import { faceFrame, cleanNormal } from './face-host.js';   // MW.637 lane 1: items on one plane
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
    let frame = null;   // MW.637: the item's own axes in the model (origin mm, X, Z unit vectors): what two items on one face compare
    try { const M = scaleT(w.api.GetWorldTransformMatrix(w.mid, it.lp), w.unitMm); frame = { o: [M[12], M[13], M[14]], x: [M[0], M[1], M[2]], z: [M[8], M[9], M[10]] }; } catch { /* no frame: no plane pull */ }
    items.push({ id: it.id, guid: it.guid, name: it.name, storey: it.storey, x: it.x, y: it.y, z: it.z, rot: it.rot, itemNumber: it.itemNumber, tilted: !!it.tilted, frame,
      wx: world.get(it.id)?.x ?? it.x, wy: world.get(it.id)?.y ?? it.y, wrot: world.get(it.id)?.rot ?? it.rot,   // the same item in the model's own axes (where a pointer works)
      connectors: C.cleanConnectors(parse(lib?.Connectors)), stored: C.joinsFromText(jp?.Joins) });
  }
  return { items, joins: aliveJoins(items) };
}

const key = (j) => [C.joinKey(j.a.item, j.a.connector), C.joinKey(j.b.item, j.b.connector)].sort().join('|');
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A connector in the model's axes: its point and the way it points (in the item's own X, Y plane). Null when the item has no frame. */
export function worldConnector3(c, f) {
  if (!f) return null;
  const X = f.x, Z = f.z, Y = cross3(Z, X), a = (c.dir || 0) * Math.PI / 180, k = Math.cos(a), s = Math.sin(a);
  return { p: [0, 1, 2].map((i) => f.o[i] + X[i] * c.x + Y[i] * c.y + Z[i] * (c.z || 0)), d: [0, 1, 2].map((i) => X[i] * k + Y[i] * s) };
}
/** Two connectors of tilted items meet when their points are within 2 mm and their directions agree (opposite for end to end) within 1 degree. */
function meets3(a, ca, b, cb) {
  const wa = worldConnector3(ca, a.frame), wb = worldConnector3(cb, b.frame);
  if (!wa || !wb) return false;
  if (Math.hypot(wa.p[0] - wb.p[0], wa.p[1] - wb.p[1], wa.p[2] - wb.p[2]) > MEET_MM) return false;
  const c = Math.max(-1, Math.min(1, dot3(wa.d, wb.d) * (ca.mode === 'end' ? -1 : 1)));
  return Math.acos(c) * 180 / Math.PI <= MEET_DEG;
}
function meets(a, ca, b, cb) {
  if (a.tilted || b.tilted) return !!(a.tilted && b.tilted) && meets3(a, ca, b, cb);   // MW.637: on a face, in 3D; a flat item never joins a tilted one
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
  if (moving.guid && state.items.find((i) => i.guid === moving.guid)?.tilted) return null;   // MW.637: a tilted item pulls on its own plane (pullPlane)
  const self = moving.guid || '#new';
  const others = state.items.filter((i) => i.guid !== moving.guid && !i.tilted && i.connectors.length && (moving.storey === null || moving.storey === undefined || i.storey === moving.storey))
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

const D2R = Math.PI / 180;
/**
 * MW.637: the pull on a face. moving: { guid (null for a new item), connectors, origin: [x, y, z] (the item's insertion point in the
 * model's axes, mm), z: [x, y, z] (the face's outward normal; the item's Z), turn (degrees about the normal, from faceFrame(z, 0).x) }.
 * Only items whose base lies in the same plane (normals within 1 degree, plane distance within 2 mm) and on the same side count:
 * they are written in the plane's own two axes and the same C.pull runs. The result is { connector, to, origin, turn, distance, mark: [x, y, z],
 * targetName } or null. A pair whose connectors stand at different heights above the face cannot meet and is not offered.
 */
export function pullPlane(state, moving, reach) {
  if (!(reach > 0) || !moving.connectors?.length) return null;
  const n = cleanNormal(moving.z), B = faceFrame(n, 0), d0 = dot3(n, moving.origin);
  const flat = (o, X) => ({ x: dot3(o, B.x), y: dot3(o, B.y), rot: C.normDeg(Math.atan2(dot3(X, B.y), dot3(X, B.x)) / D2R) });
  const near = state.items.filter((i) => i.guid !== moving.guid && i.connectors.length && i.frame
    && Math.acos(Math.max(-1, Math.min(1, dot3(cleanNormal(i.frame.z), n)))) / D2R <= MEET_DEG && Math.abs(dot3(n, i.frame.o) - d0) <= MEET_MM);
  const others = near.map((i) => ({ item: i.guid, connectors: i.connectors, placement: { ...flat(i.frame.o, i.frame.x), z: 0 } }));
  if (!others.length) return null;
  const taken = C.takenSet(state.joins.filter((j) => j.a.item !== moving.guid && j.b.item !== moving.guid));
  const me = flat(moving.origin, B.x.map((c, k) => c * Math.cos(moving.turn * D2R) + B.y[k] * Math.sin(moving.turn * D2R)));
  const r = C.pull({ item: moving.guid || '#new', connectors: moving.connectors, placement: { x: me.x, y: me.y, rot: moving.turn, z: 0 } }, others, reach, taken);
  if (!r) return null;
  const target = others.find((o) => o.item === r.to.item), tc = target.connectors.find((c) => c.name === r.to.connector), mc = moving.connectors.find((c) => c.name === r.connector);
  if (Math.abs((tc.z || 0) - (mc.z || 0)) > MEET_MM) return null;
  const m = C.worldConnector(tc, target.placement);
  const at = (x, y) => [0, 1, 2].map((i) => n[i] * d0 + B.x[i] * x + B.y[i] * y);
  const o = at(r.placement.x, r.placement.y);   // the insertion point on the plane
  return { connector: r.connector, to: r.to, distance: r.distance, turn: r.placement.rot, origin: [o[0], o[1], o[2]], mark: at(m.x, m.y), targetName: state.items.find((i) => i.guid === r.to.item)?.name || '' };
}

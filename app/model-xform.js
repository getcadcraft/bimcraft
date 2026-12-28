/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-xform.js — Rotate, Mirror, Scale (MW.612, scaling() in xform.js) and Array for the elements BimCraft draws (0.12.2 FX.716, session message-fixes modify), and the
 * copies Move needs for the kinds it could not copy before (stairs, ramps, railings, roof planes, devices, paving, library items).
 * No DOM: bin/test-bimcraft.mjs --modify runs it in Node. Plan mm and degrees in the elements' own storey axes (xform.js).
 *
 *   xformElements(guids, f, { copy })         f = rotation(c, deg) | reflection(p, q) | translation(dx, dy) → op (ONE undo step)
 *   arrayElements(guids, copies)              copies = [f1, f2, …]: plain copies (no live link), one transform each → op (ONE undo step)
 *   copyKindIn(w, e, f, newGuid)              one copy of a non-wall element (what Move-with-copy uses)
 *   canTransform(kind, f, e?) → null | 'shape'  null when the kind can be turned / mirrored / copied this way, else why not
 *
 * What goes with what: a wall takes its doors and windows (they sit in the wall's own frame) and the devices on it; the walls joined
 * to a turned wall (an end on one of its ends) follow it, so a room stays closed; the rooms, floors and ceilings that follow the
 * walls are settled once at the end. A mirror keeps each wall's start on its start, so its outside stays outside (the wall's exterior
 * side, a left / right location line and a curve swap sides), and a door keeps its hinge end and swings to the mirrored face.
 * Things that cannot be mirrored right (a library item, a picture, a wall with an edited profile) are refused by name; nothing is
 * mirrored wrong. A pinned element refuses Rotate, Mirror and Move (pin.js).
 */
import { op, settleFor, afterWallMove } from './model-ops.js';
import { readWalls, updateWall, addWall } from './model-walls.js';
import { carryHosts } from './wall-host.js';   // MW.1653
import { wholeStackGuids, carryStacks } from './wall-stack-model.js';   // MW.823: a stacked wall turns, mirrors and copies as one
import { readOpenings, addOpening, updateOpening } from './model-openings.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readBeams, remakeBeam, writeBeamIn } from './model-beams.js';   // MW.419
import { mirrorBlockouts } from './beam-blockouts.js';   // MW.1227
import { readDrawnFloors, writeDrawnFloor, xformDrawnFloor } from './model-floors.js';
import { placedItems, moveItemsIn } from './model-move.js';
import { readPointElements, setElementPointsIn, copyPointElementIn } from './family-ops.js';   // MW.1657
import { xformStairIn } from './res-stair.js';
import { xformRampIn } from './model-ramps.js';
import { carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { xformRailingIn } from './res-railing.js';
import { xformRoofPlaneIn } from './res-roofplane.js';
import { xformDeviceIn, xformWallDevicesIn } from './res-elec.js';
import { xformHardscapeIn } from './res-terrain.js';
import { movables } from './model-modify.js';
import { extraCount, seedPlan, scaleExtrasIn, scaleSizesIn, sizedOpening } from './scale-extra.js';   // MW.612: notes, drafting, tags, pictures, rooms' points, sizes
import { planRunScale } from './scale-runs.js';   // MW.757: pipe and duct runs
import { readEquipment, placeEquipmentIn } from './mep/equipment.js';
import { moveTreeIn } from './planting-model.js';
import { pinGuard } from './pin-core.js';
import { flipSide } from './xform.js';
import { val } from './ifc-util.js';
import { t as tr } from './i18n.js';

const fail = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };
const D2R = Math.PI / 180;
/** The word for a movable's kind (model.pin.kind.*). */
const KIND_WORD = { wall: 'wall', floor: 'floor', column: 'column', beam: 'beam', stair: 'stair', ramp: 'ramp', railing: 'railing', roofplane: 'roof', device: 'device', hardscape: 'hardscape', picture: 'picture', item: 'item' };
export const kindWord = (kind) => tr('model.pin.kind.' + (KIND_WORD[kind] || 'element'));

/** null = this kind can take f; else the reason ('kind' = not at all, 'shape' = a wall with an edited profile cannot be mirrored). */
export function canTransform(kind, f, e = null) {
  if (kind === 'picture') return 'kind';
  if (f.flip && kind === 'item') return 'kind';
  if (f.flip && kind === 'wall' && e?.shape) return 'shape';
  return null;
}

/** One copy of a non-wall element: where f puts it, under newGuid. Walls are made by xformWallsIn. */
export function copyKindIn(w, e, f, newGuid) {
  switch (e.kind) {
    case 'floor': {
      const fl = readDrawnFloors(w).find((x) => x.guid === e.guid);
      const r = writeDrawnFloor(w, { storey: w.guidOf(fl.storey), points: fl.points.map((q) => f.pt(q)), kind: fl.kind, use: fl.use, thickness: fl.thickness, offset: fl.offset, ground: fl.ground, guid: newGuid, shape: fl.shape });
      return r.id;
    }
    case 'column': {
      const c = readColumns(w).find((x) => x.guid === e.guid);
      return remakeColumn(w, { ...c, id: null, guid: newGuid, at: f.pt(c.at), angle: f.ang(c.angle || 0) });
    }
    case 'beam': {   // MW.419: a mirror runs the arc the other way round, so its bulge changes sign
      const x = readBeams(w).find((y) => y.guid === e.guid);
      return writeBeamIn(w, { ...x, id: null, guid: newGuid, a: f.pt(x.a), b: f.pt(x.b), bulge: f.flip ? -x.bulge : x.bulge, blockouts: f.flip ? mirrorBlockouts(x.blockouts) : x.blockouts, cutA: '', cutB: '' });   // MW.1227
    }
    case 'stair': return xformStairIn(w, e.guid, f, newGuid).id;
    case 'ramp': return xformRampIn(w, e.guid, f, newGuid).id;
    case 'railing': return xformRailingIn(w, e.guid, f, newGuid).id;
    case 'roofplane': return xformRoofPlaneIn(w, e.guid, f, newGuid).id;
    case 'device': return xformDeviceIn(w, e.guid, f, newGuid).id;
    case 'hardscape': return xformHardscapeIn(w, e.guid, f, newGuid).id;
    case 'item': return copyItemIn(w, e.guid, f);
    case 'ptfam': {   // MW.1657: every point goes where f puts it
      const q = readPointElements(w).find((x) => x.guid === e.guid);
      return copyPointElementIn(w, q, { ...xformPoints(q, f), guid: newGuid });
    }
    default: return fail('model.xform.err.kind', { kind: kindWord(e.kind) });
  }
}

/** MW.1657: an element placed by points under f: its points (level mm, heights kept), its turn and, mirrored, its flip. */
function xformPoints(q, f) {
  return { points: q.points.map((p) => [...f.pt([p[0], p[1]]), p[2]]), rot: f.kind === 'scale' ? q.rot : f.ang(q.rot), flip: f.flip ? !q.flip : q.flip };
}

/** A placed library item copied: the same type and data, its insertion point where f puts it, turned by f. Rotation and shift only. */
function copyItemIn(w, guid, f) {
  const it = placedItems(w).find((x) => x.guid === guid);
  if (!it) fail('comforts.err.noitem');
  const row = w.placements().find((p) => p.id === it.id) || {};
  const p = f.pt([it.x, it.y]), rot = f.ang(it.rot);
  const Ws = w.storeyWorld(it.storey), sr = Math.atan2(Ws[1], Ws[0]) / D2R;
  const opts = { storey: it.storey, x: Ws[0] * p[0] + Ws[4] * p[1] + Ws[12], y: Ws[1] * p[0] + Ws[5] * p[1] + Ws[13], z: it.z, rot: rot + sr, itemNumber: w.nextItemNumber(), quantity: row.quantity, notes: row.notes };
  // placeLike keeps its own journal; this op's journal takes it over (the copy is part of ONE undo step)
  const outer = w.journal; w.journal = null;
  let r;
  try { r = w.placeLike(it.id, opts); } finally { w.journal = outer; }
  outer.created.push(...r.journal.created);
  for (const [k, v] of r.journal.before) if (!outer.before.has(k) && !outer.created.includes(k)) outer.before.set(k, v);
  for (const k of ['deleted', 'retyped']) if (r.journal[k]?.length) outer[k] = [...(outer[k] || []), ...r.journal[k]];
  return r.id;
}

/** MW.612: an opening's left edge once its wall is scaled by f: its middle keeps its share of the wall, its size stays. Other transforms: unchanged. */
const scaledOffset = (f, o) => (f.kind === 'scale' ? (o.offset + o.width / 2) * f.k - o.width / 2 : o.offset);

/** Walls (with their doors and windows and the devices on them), turned or mirrored in place or copied. */
function xformWallsIn(w, guids, f, { copy, gid, storeys, sizes = false, report = {} }) {
  const walls = readWalls(w), ops0 = readOpenings(w, null, walls);
  const mine = wholeStackGuids(walls, guids).map((g) => walls.find((x) => x.guid === g)).filter(Boolean);   // MW.823
  if (!mine.length) return { made: new Map() };
  const target = (x) => ({
    a: f.pt(x.a), b: f.pt(x.b), bulge: f.flip ? -(x.bulge || 0) : (x.bulge || 0),
    extSide: f.flip ? flipSide(x.extSide) : x.extSide,
    justification: f.flip ? ({ left: 'right', right: 'left' }[x.justification] || x.justification) : x.justification,
  });
  for (const x of mine) storeys.add(x.storey);
  const placed = (o, x) => (sizes ? sizedOpening(o, x.height, f.k, report) : { offset: scaledOffset(f, o), width: o.width, height: o.height });
  const made = new Map();
  if (copy) {
    for (const x of mine) {
      const n = target(x);
      const r = addWall(w, { storey: x.storey, a: n.a, b: n.b, typeKey: x.typeKey, baseOffset: x.baseOffset, topLevel: x.topLevel, topOffset: x.topOffset, height: x.fixedHeight, extSide: n.extSide, bulge: n.bulge, justification: n.justification, guid: gid(x.guid), ...(x.ts ? { taper: { ts: x.ts, te: x.te, fix: f.flip ? (x.fix === 'left' ? 'right' : 'left') : x.fix } } : {}) });   // FX.1069: a copy keeps its two thicknesses (a mirror swaps the held face)
      made.set(r.guid, r.id);
      for (const o of ops0.filter((q) => q.wallGuid === x.guid)) {
        addOpening(w, { wall: r.guid, typeKey: o.typeKey, family: o.family, detail: o.detail, values: o.values, instance: o.instance, sizeName: o.sizeName, ...placed(o, x), sill: o.sill,
          hand: o.hand, face: f.flip ? flipSide(o.face) : o.face, guid: gid(o.guid), openingGuid: gid(o.opening), library: o.library ? { typeId: o.typeId } : null });
      }
    }
    carryStacks(w, walls, new Map(mine.map((x) => [x.guid, gid(x.guid)])));
    carryHosts(w, walls, new Map(mine.map((x) => [x.guid, gid(x.guid)])));   // MW.1653
    return { made };
  }
  // in place: nothing pinned may move (the walls, their doors and windows), then every wall is written at its new place
  for (const x of mine) { pinGuard(w, x.id); for (const o of ops0.filter((q) => q.wallGuid === x.guid)) pinGuard(w, o.id); }
  const sel = new Set(mine.map((x) => x.guid));
  const olds = mine.flatMap((x) => [[x.a, f.pt(x.a)], [x.b, f.pt(x.b)]]);
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1;
  // the walls outside the selection that end on an end of a moved wall follow that end, so the corner stays closed
  const follow = [];
  for (const o of walls) {
    if (sel.has(o.guid) || !mine.some((x) => x.storey === o.storey)) continue;
    const a = olds.find(([p]) => near(o.a, p)), b = olds.find(([p]) => near(o.b, p));
    if (a || b) follow.push({ o, a: a ? a[1] : o.a, b: b ? b[1] : o.b });
  }
  for (const x of mine) {
    const n = target(x), ch = { a: n.a, b: n.b };
    if (f.flip && x.ts) ch.taperFlip = true;   // FX.1069: the held face is the other one once the wall is mirrored
    if (f.flip) { ch.extSide = n.extSide; if (n.justification !== x.justification) ch.justification = n.justification; if (x.bulge) ch.bulge = n.bulge; }
    updateWall(w, x.guid, ch, { carryJoined: false });
  }
  for (const { o, a, b } of follow) { storeys.add(o.storey); updateWall(w, o.guid, { a, b }, { carryJoined: false }); }
  afterWallMove(w, walls, ops0, follow.map((q) => q.o.guid), false);   // the doors of a stretched neighbour keep their place
  if (f.flip) for (const o of ops0.filter((q) => sel.has(q.wallGuid))) updateOpening(w, o.guid, { face: flipSide(o.face) });
  if (f.kind === 'scale') for (const o of ops0.filter((q) => sel.has(q.wallGuid))) updateOpening(w, o.guid, placed(o, mine.find((x) => x.guid === o.wallGuid)));   // MW.612: a door stays at the same share of the wall; its size stays unless Scale sizes too
  xformWallDevicesIn(w, [...sel], f);
  return { made };
}

/** The whole job for one transform; shared by xformElements and arrayElements. → Map(source GlobalId → the copy's GlobalId) for copies. */
function core(w, guids, f, { copy, gids, tag = '', storeys, sizes = false, report = {} }) {
  const info = new Map(movables(w).map((e) => [e.guid, e])), walls = readWalls(w);
  const gid = (g) => { const k = tag + g; if (!gids.has(k)) gids.set(k, val(w.guid())); return gids.get(k); };
  const list = guids.map((g) => info.get(g));
  if (list.some((e) => !e)) fail('model.move.err.kind');
  for (const e of list) {
    const why = canTransform(e.kind, f, walls.find((x) => x.guid === e.guid) || e);
    if (why === 'shape') fail('model.xform.err.shape', { kind: kindWord(e.kind) });
    if (why) fail(f.flip ? 'model.mirror.err.kind' : 'model.xform.err.kind', { kind: kindWord(e.kind) });
  }
  const copyOf = new Map();
  const wallIds = list.filter((e) => e.kind === 'wall').map((e) => e.guid);
  if (wallIds.length) { xformWallsIn(w, wallIds, f, { copy, gid, storeys, sizes, report }); if (copy) for (const g of wallIds) copyOf.set(g, gid(g)); }
  const items = [];
  for (const e of list) {
    if (e.kind === 'wall') continue;
    storeys.add(e.storey);
    // MW.757: runs are scaled together afterwards (scale-runs.js); equipment goes to its scaled place and keeps its size
    if (f.kind === 'scale' && e.kind === 'run') continue;
    if (f.kind === 'scale' && e.kind === 'equipment') {
      if (!copy) { const q = readEquipment(w).find((x) => x.guid === e.guid), p = f.pt([q.x, q.y]); pinGuard(w, q.id); placeEquipmentIn(w, e.guid, p[0], p[1]); }
      continue;
    }
    if (copy) { const id = copyKindIn(w, e, f, gid(e.guid)); copyOf.set(e.guid, w.guidOf(id)); continue; }
    if (e.kind === 'ptfam') { const q = readPointElements(w).find((x) => x.guid === e.guid), to = xformPoints(q, f); setElementPointsIn(w, e.guid, to.points, to); continue; }   // MW.1657 (it guards its own pin)
    pinGuard(w, w.productByGuid(e.guid));
    switch (e.kind) {
      case 'floor': xformDrawnFloor(w, readDrawnFloors(w).find((x) => x.guid === e.guid), f.pt); break;
      case 'column': { const c = readColumns(w).find((x) => x.guid === e.guid); remakeColumn(w, { ...c, at: f.pt(c.at), angle: f.ang(c.angle || 0) }); break; }
      case 'beam': { const x = readBeams(w).find((y) => y.guid === e.guid); remakeBeam(w, { ...x, a: f.pt(x.a), b: f.pt(x.b), bulge: f.flip ? -x.bulge : x.bulge, blockouts: f.flip ? mirrorBlockouts(x.blockouts) : x.blockouts }); break; }
      case 'stair': xformStairIn(w, e.guid, f); break;
      case 'ramp': xformRampIn(w, e.guid, f); break;
      case 'railing': xformRailingIn(w, e.guid, f); break;
      case 'roofplane': xformRoofPlaneIn(w, e.guid, f); break;
      case 'device': xformDeviceIn(w, e.guid, f); break;
      case 'hardscape': xformHardscapeIn(w, e.guid, f); break;
      case 'tree': {
        if (f.kind !== 'scale') return fail('model.xform.err.kind', { kind: kindWord(e.kind) });
        const at = [e.box.minX, e.box.minY], q = f.pt(at);
        moveTreeIn(w, e.guid, q[0] - at[0], q[1] - at[1]);
        break;
      }
      case 'item': {
        if (f.kind === 'scale') {   // MW.612: a placed item goes to its scaled place and keeps its size and its turn
          const it = placedItems(w).find((x) => x.guid === e.guid), q = it ? f.pt([it.x, it.y]) : null;
          if (q) items.push({ guid: e.guid, drot: 0, about: f.centre, dx: q[0] - it.x, dy: q[1] - it.y });
          break;
        }
        items.push({ guid: e.guid, drot: f.deg || 0, about: f.centre, ...(f.kind === 'move' ? { dx: f.pt([0, 0])[0], dy: f.pt([0, 0])[1] } : {}) });
        break;
      }
      default: fail('model.xform.err.kind', { kind: kindWord(e.kind) });
    }
  }
  if (items.length) moveItemsIn(w, items);
  if (copy) carryObjectUnits(w, [...gids].filter(([k]) => k.startsWith(tag)).map(([k, to]) => [k.slice(tag.length), to]));   // MU.3: copies keep their units
  return copyOf;
}

/**
 * Rotate, mirror or shift the elements in place, or make a copy of them where f puts them. ONE undo step.
 * Scale (MW.612) also takes: extra (scale-extra.js classifyScale: notes, drafting, tags, pictures, lines), sizes (Scale sizes
 * too), textHeight (notes' text grows too) and report ({} filled with what stayed: left, capped, kept).
 */
export function xformElements(guids, f, { copy = false, extra = null, sizes = false, textHeight = false, report = null } = {}) {
  const gids = new Map();   // the GlobalIds of copies, fixed on the first run so Redo makes the same ones
  return op((w) => {
    const scale = f.kind === 'scale', more = scale && extraCount(extra) > 0, R = report || {};
    if (!guids.length && !more) fail('model.move.nothing');
    R.left = []; R.capped = 0; R.kept = 0;
    const storeys = new Set();
    // the rooms whose walls are all scaled are found again where the walls land: read before anything moves
    let reseed = null;
    if (scale && !copy) {
      const walls = new Set(readWalls(w).map((x) => x.guid));
      reseed = seedPlan(w, guids.filter((g) => walls.has(g)), extra?.bounds || []);
    }
    const gidOf = (g) => { if (!gids.has(g)) gids.set(g, val(w.guid())); return gids.get(g); };
    const runs = scale ? planRunScale(w, { guids, f, copy, sizes, gid: gidOf, report: R }) : null;   // read before anything moves
    const copyOf = core(w, guids, f, { copy, gids, storeys, sizes: scale && sizes, report: R });
    const ran = runs ? runs() : { ids: [], copies: new Map() };
    for (const [from, to] of ran.copies) copyOf.set(from, to);
    if (copy) carryObjectUnits(w, [...ran.copies]);   // MU.3
    const { moved: scaledRooms, touched: touchedRooms } = reseed ? reseed(f) : { moved: new Set(), touched: new Set() };
    if (scale && sizes) scaleSizesIn(w, copy ? guids.map((g) => copyOf.get(g)) : guids, f.k, R);
    let extras = [];
    if (more) {
      const gid = (g) => { if (!gids.has(g)) gids.set(g, val(w.guid())); return gids.get(g); };
      extras = scaleExtrasIn(w, extra, f, { copy, gid, copyOf: (g) => copyOf.get(g) ?? gids.get(g), textHeight, scaledRooms, touchedRooms, storeys, left: R.left, sizes, report: R });
    }
    settleFor(w, storeys);
    const ids = guids.map((g) => (copy ? copyOf.get(g) : g)).map((g) => (g ? w.byGuid(g) : null)).filter((x) => x !== null && x !== undefined);
    for (const id of [...extras, ...ran.ids]) if (id && !ids.includes(id)) ids.push(id);
    return { id: ids[0] ?? null, ids, made: copy ? new Map(ids.map((id) => [w.guidOf(id), id])) : undefined };
  });
}

/** Plain copies, one transform each (Array): `copies` = [f1, f2, …]: the originals stay, no live link. ONE undo step. */
export function arrayElements(guids, copies) {
  const gids = new Map();
  return op((w) => {
    if (!guids.length) fail('model.move.nothing');
    if (!copies.length) fail('model.array.err.count');
    const storeys = new Set(), ids = [];
    copies.forEach((f, k) => {
      const copyOf = core(w, guids, f, { copy: true, gids, tag: k + ':', storeys });
      for (const g of guids) { const id = w.byGuid(copyOf.get(g)); if (id !== null && id !== undefined) ids.push(id); }
    });
    settleFor(w, storeys);
    return { id: ids[0] ?? null, ids, made: new Map(ids.map((id) => [w.guidOf(id), id])) };
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * headroom-cut.js — the cut a stair or a ramp makes in a floor above it (0.12.1 DOME.20). No DOM: bin/test-bimcraft.mjs --dome20.
 * One rule for both: a floor above is opened over the part of the walking surface whose height plus the headroom reaches the
 * floor's underside. It works on both kinds of floor: those that follow rooms (CadCraft_Floor) and floors by outline
 * (CadCraft_DrawnFloor, flat roofs left alone). Each opening is an IfcOpeningElement voiding that floor, with the property set
 * the owner names (CadCraft_StairWell Stair = guid, CadCraft_RampCut Ramp = guid) and ShapeKey: an opening that would be made
 * the same again is left as it is, so this can run after every change.
 *
 *   floorsAbove(w, levels?) → (level) → [{ id, guid, z0, z1 (level's own heights), outline | null, lp }]
 *   syncCut(w, { owner, set, prop, name, storey, levels, targets (levels whose floors may be cut), headroom, surface, floors })
 *       surface(zMin, zMax) → plan polygons (the owner's level's axes) of the walking surface higher than zMin and not above zMax
 *   dropCuts(w, cuts, keep (Set of owner guids)) → count            openings of owners that are gone, or whose floor is gone
 *   cutsOfOwner(w, set, prop, guid) → [{ id, host (express id) | null, key, points }]
 */
import { ids, val, inv4, mul4, apply4 } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readDrawnFloors } from './model-floors.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { overlapArea } from './spaces-geom.js';

const MIN_OVERLAP = 100;   // mm²: floors that only touch the surface along an edge are not cut
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };

export function floorsAbove(w, levels = readLevels(w)) {
  let derived = null, drawn = null;
  const loops = new Map(), cache = new Map();
  return (level) => {
    if (cache.has(level.id)) return cache.get(level.id);
    derived ||= readDerived(w).floors;
    drawn ||= readDrawnFloors(w);
    const out = [], lpOf = (id) => w.api.GetLine(w.mid, id, false)?.ObjectPlacement?.value ?? null;
    for (const f of derived) {
      if (f.storey !== level.id) continue;
      if (!loops.has(level.id)) loops.set(level.id, storeyLoops(w, level.id));
      const L = loops.get(level.id), loop = f.held || loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
      out.push({ id: f.id, guid: f.guid, z0: f.offset - f.thickness, z1: f.offset, outline: loop?.poly || null, lp: lpOf(f.id) });
    }
    for (const f of drawn) if (f.storey === level.id && f.use !== 'roof') out.push({ id: f.id, guid: f.guid, z0: f.offset - f.thickness, z1: f.offset, outline: f.points, lp: lpOf(f.id) });
    cache.set(level.id, out);
    return out;
  };
}

export function cutsOfOwner(w, set, prop, guid) {
  return scanCuts(w, [[set, prop]]).filter((c) => guid === null || c.owner === guid);
}
/** One pass over the model's openings for several kinds of cut: [[set, prop]…]. Openings a door or window fills are not looked into. */
export function scanCuts(w, kinds) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCOPENINGELEMENT'); } catch (e) { return []; }
  if (!list.length) return [];
  const H = w.hostIndex(), out = [];
  for (const id of list) {
    if (H.fills.get(id)?.length) continue;
    for (const [set, prop] of kinds) {
      const ps = w.readPset(id, set);
      if (!ps) continue;
      const points = String(ps.Points || '').split(';').map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite)).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]);
      out.push({ id, set, owner: ps[prop], host: H.voidHost.get(id) ?? null, key: String(ps.ShapeKey || ''), points });
      break;
    }
  }
  return out;
}

export function syncCut(w, { owner, set, prop, name, storey, levels, targets, headroom, surface, floors, known = null }) {
  const have = known ? known.filter((c) => c.set === set && c.owner === owner) : cutsOfOwner(w, set, prop, owner), want = [];
  const base = levels.find((l) => l.id === storey);
  if (base) for (const lv of targets) {
    const rise = lv.elevation - base.elevation;
    let M = null;
    for (const f of floors(lv)) {
      const polys = surface(rise + f.z0 - headroom, rise + f.z1 + 1);
      if (!polys.length) continue;
      M ||= mul4(inv4(w.storeyWorld(lv.id)), w.storeyWorld(storey));
      for (const poly of polys) {
        const pts = poly.map(([x, y]) => { const q = apply4(M, x, y, 0); return [q[0], q[1]]; });
        if (f.outline && !(overlapArea(f.outline, pts) > MIN_OVERLAP)) continue;
        want.push({ f, pts, key: hash(JSON.stringify([f.guid, f.z0, f.z1, pts], (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))) });
      }
    }
  }
  const gone = [];
  for (const o of have) { const x = want.find((y) => !y.kept && y.f.id === o.host && y.key === o.key); if (x) x.kept = true; else gone.push(o.id); }
  if (gone.length) w.dropProduct(gone);
  let made = 0;
  for (const x of want) {
    if (x.kept) continue;
    const f = x.f, nm = w.L(name);
    // the opening sits in the floor's own placement (the level's axes, z = 0 at the level): through its whole thickness
    const opl = w.make('IFCLOCALPLACEMENT', f.lp ? w.H(f.lp) : null, w.H(w.axis3(0, 0, 0, 0)));
    const oid = w.make('IFCOPENINGELEMENT', w.guid(), w.ownerHistory(), nm, null, null, w.H(opl), null, null, ...(w.v4 ? ['OPENING'] : []));
    w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(x.pts), f.z0 - 10, f.z1 - f.z0 + 20)])]);
    w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(f.id), w.H(oid));
    w.upsertPset(oid, set, [[prop, 'IFCIDENTIFIER', owner], ['ShapeKey', 'IFCIDENTIFIER', x.key], ['Points', 'IFCTEXT', x.pts.map((q) => round(w.u(q[0]), 3) + ',' + round(w.u(q[1]), 3)).join(';')]]);
    made++;
  }
  return gone.length + made;
}

export function dropCuts(w, cuts, keep) {
  const gone = cuts.filter((o) => !keep.has(o.owner) || o.host === null || !val(w.api.GetLine(w.mid, o.host, false)?.GlobalId)).map((o) => o.id);
  if (gone.length) w.dropProduct(gone);
  return gone.length;
}

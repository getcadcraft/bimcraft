/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-relevel.js — 0.15 MW.619: move elements to another level and set their material. No DOM: node bin/test-bimcraft.mjs --relevel
 * runs it; relevel-ui.js is the Properties block and model-ui.js hooks it in.
 *
 *   moveToLevel({ guids, level, keep })  → op   keep 'height' (the element stays at the same height in the building: its offset from the
 *        new level changes) or 'offset' (it keeps its offset from its level, and moves up or down with the level). ONE change.
 *        result: { moved: [{ guid, kind }], skipped: [{ guid, kind, why }], ids }   why = a key of relevel.skip.*
 *        Walls (their doors and windows go with them), columns, beams, drawn floors and placed library items move. A top that follows a
 *        level above follows the level the same number up from the new one ('offset'), or stays on its level while that is still above
 *        the base ('height'); otherwise it becomes a fixed height that keeps the element's size. Nothing moves when nothing can: the op
 *        throws relevel.err.nothing with that result as `report`.
 *   setMaterial({ guids, material }) → op   material = a project material id (readMaterials). The element gets that one material (and its
 *        colour on the shape). Walls and floors whose material is made of layers by their type are skipped (change the type).
 *
 *   moveToLevel({ guids, level, withBranch: true })   MW.1279: an item's connected pipe or duct branch moves with it (relevel-branch.js);
 *        everything keeps its height above its level. An item standing on a wall is seated on the wall at the same place on the new
 *        level (none there: the whole move is refused). result adds branchParts and openAt: [{ id, name }] (the tees left open).
 *        planMove(…, { withBranch }) says the same without writing; its skipped has why 'branch.err.*' or 'relevel.err.nowall'.
 *
 * How a move is written: the element's placement is made relative to the new level (PlacementRelTo), it is contained in the new level, and
 * the level-dependent values are written again by the element's own writer (updateWall, remakeColumn, remakeBeam, writeFloorShape).
 */
import { op, settleFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readWalls, updateWall, wallSpan } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readBeams, remakeBeam } from './model-beams.js';
import { readDrawnFloors, writeFloorShape } from './model-floors.js';
import { placedItems } from './model-move.js';
import { readMaterials } from './project-materials.js';
import { adoptMaterial } from './favourite-materials.js';   // MW.687
import { levelUp } from './match-props.js';
import { isPinned } from './pin-core.js';
import { readStairs, changeStairIn } from './res-stair.js';
import { readRamps, changeRampIn } from './model-ramps.js';
import { readRailings, setRailingIn, RAIL_PSET } from './res-railing.js';
import { readRoofPlanes, relevelRoofPlaneIn } from './res-roofplane.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { readFamilyElements } from './family-ops.js';   // MW.1279: placed families (a basin) move too
import { readHost, writeHost, dropHost, buildScene, surfaceOf, hostLocal } from './family-host.js';
import { readFixturePorts } from './mep-model.js';
import { branchOf, moveBranch } from './relevel-branch.js';

const fail = (key, extra = {}) => { throw Object.assign(new Error(key), { key, ...extra }); };

/** The element leaves its storey's containment for another's (an empty relation goes). */
function recontain(w, id, storey) {
  for (const rid of ids(w.api, w.mid, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (!(r.RelatedElements || []).some((h) => h.value === id)) continue;
    const rest = r.RelatedElements.filter((h) => h.value !== id);
    if (rest.length) { const l = w.touch(rid); l.RelatedElements = rest; w.write(l); } else { w.touch(rid); deleteLine(w.api, w.mid, rid); }
  }
  w.contain(id, storey);
}
/** Placement relative to the new storey, the same local x, y, z (the caller writes the z it wants after); containment follows. */
export function rehome(w, id, toStorey) {
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value, to = w.api.GetLine(w.mid, toStorey, false)?.ObjectPlacement?.value;
  if (!lp || !to) return false;
  const pl = w.touch(lp); pl.PlacementRelTo = w.H(to); w.write(pl);
  recontain(w, id, toStorey);
  return true;
}
const kindOf = (w) => {
  const m = new Map();
  for (const x of readWalls(w)) m.set(x.guid, { kind: 'wall', x });
  for (const x of readColumns(w)) m.set(x.guid, { kind: 'column', x });
  for (const x of readBeams(w)) m.set(x.guid, { kind: 'beam', x });
  for (const x of readDrawnFloors(w)) m.set(x.guid, { kind: 'floor', x });
  for (const x of placedItems(w)) m.set(x.guid, { kind: 'item', x });
  for (const x of readFamilyElements(w)) if (!m.has(x.guid)) m.set(x.guid, { kind: 'item', x: { ...x, family: x.family } });   // MW.1279
  for (const x of readStairs(w)) m.set(x.guid, { kind: 'stair', x });   // 0.15 MW.619 resume: stairs, ramps, railings and roof planes
  for (const x of readRamps(w)) m.set(x.guid, { kind: 'ramp', x });
  for (const x of readRailings(w)) m.set(x.guid, { kind: 'railing', x });
  const lv = readLevels(w);
  for (const x of readRoofPlanes(w)) m.set(x.guid, { kind: 'roofplane', x: { ...x, host: x.storey, storey: lv.find((l) => l.guid === x.level)?.id ?? null } });   // a roof plane is "on" its level but held by the level above
  return m;
};

// ---- MW.1279: the wall an item stands on, on another level ----
const WALL_REACH = 100;
function probes(w, x) {
  return [[x.x, x.y], ...readFixturePorts(w).filter((p) => p.owner === x.id).map((p) => [p.p[0], p.p[1]])];
}
/** The distance from p to a straight wall's centre line, when p is beside the wall's length; else Infinity. */
function offWall(p, wl) {
  const dx = wl.b[0] - wl.a[0], dy = wl.b[1] - wl.a[1], L = Math.hypot(dx, dy) || 1, s = ((p[0] - wl.a[0]) * dx + (p[1] - wl.a[1]) * dy) / L;
  if (wl.bulge || s < -1 || s > L + 1) return { d: Infinity };
  return { d: Math.abs((p[0] - wl.a[0]) * dy - (p[1] - wl.a[1]) * dx) / L, u: [dx / L, dy / L] };
}
/** null = the item stands on no wall; else { wall } (the wall at the same place on the target level) or { wall: null }. */
function seatOf(w, x, from, to, walls) {
  const host = x.family ? readHost(w, x.id) : null, at = probes(w, x);
  let on = null;
  for (const wl of walls.filter((q) => q.storey === from)) {
    for (const p of at) {
      const o = offWall(p, wl), near = o.d <= wl.t / 2 + WALL_REACH, hosted = host?.kind === 'wall' && host.hostGuid === wl.guid;
      if ((hosted || (!host?.hostGuid && near)) && o.u && (!on || o.d < on.d)) on = { wl, p, d: o.d, u: o.u };
    }
  }
  if (!on) return null;
  let best = null;
  for (const wl of walls.filter((q) => q.storey === to)) {
    const o = offWall(on.p, wl);
    if (!o.u || Math.abs(o.u[0] * on.u[1] - o.u[1] * on.u[0]) > 0.001 || Math.abs(o.d - on.d) > 10) continue;
    if (!best || Math.abs(o.d - on.d) < best.off) best = { wl, off: Math.abs(o.d - on.d) };
  }
  return { wall: best?.wl || null };
}
/** What an item's branch and wall say about a move: { branch, seat, why } (why = the reason it is refused). */
function branchPlan(w, x, target, walls, withBranch) {
  let branch = null;
  if (withBranch) {
    try { branch = branchOf(w, { id: x.id, storey: x.storey }); }
    catch (e) { if (!e.key) throw e; return { why: e.key, fill: e.fill }; }
  }
  const seat = branch || x.family ? seatOf(w, x, x.storey, target.id, walls) : null;
  if (seat && !seat.wall && (withBranch || readHost(w, x.id)?.kind === 'wall')) return { why: 'relevel.err.nowall' };
  return { branch, seat };
}

/** The top of a member (column or beam) on the new level: { topLevel, topOffset, height } for writeColumn / writeBeam. */
function topFor(levels, e, old, target, keep, absTopFrom) {
  const me = levels.findIndex((l) => l.id === old.id);
  const topIx = e.topLevel ? levels.findIndex((l) => l.guid === e.topLevel) : -1;
  if (keep === 'offset') {
    const up = me >= 0 && topIx > me ? topIx - me : 0, nt = levelUp(levels, target.id, up);
    if (up && nt) return { topLevel: nt.guid, topOffset: e.topOffset || 0, height: e.height };
    return { topLevel: '', topOffset: 0, height: absTopFrom };   // a fixed height keeps its size
  }
  const lv = topIx >= 0 ? levels[topIx] : null;
  if (lv && lv.elevation > target.elevation + 1) return { topLevel: lv.guid, topOffset: e.topOffset || 0, height: e.height };
  return { topLevel: '', topOffset: 0, height: old.elevation + absTopFrom - target.elevation };
}

export function moveToLevel({ guids = [], level, keep = 'height', withBranch = false } = {}) {
  const list = [...new Set(guids)];
  if (withBranch) keep = 'offset';   // MW.1279: a branch keeps its heights above the floor, so its item does too
  return op((w) => {
    const levels = readLevels(w), target = levels.find((l) => l.guid === level);
    if (!target) fail('relevel.err.nolevel');
    if (keep !== 'height' && keep !== 'offset') fail('relevel.err.keep');
    const all = kindOf(w), walls = readWalls(w), opens = readOpenings(w, null, walls);
    const out = { moved: [], skipped: [], ids: [], id: null, branchParts: 0, openAt: [] };
    const storeys = new Set([target.id]);
    const skip = (guid, kind, why) => out.skipped.push({ guid, kind, why });
    for (const guid of list) {
      const hit = all.get(guid);
      if (!hit) { skip(guid, '', w.productByGuid(guid) ? 'kind' : 'none'); continue; }
      const { kind, x } = hit, st = kind === 'item' ? x.storey : x.storey, old = levels.find((l) => l.id === st);
      if (!old) { skip(guid, kind, 'nolevel'); continue; }
      if (old.id === target.id) { skip(guid, kind, 'same'); continue; }
      const id = x.id;
      if (isPinned(w, id)) { skip(guid, kind, 'pinned'); continue; }
      const dz = old.elevation - target.elevation;   // what the element's offset from its level gains when it keeps its height
      try {
        if (kind === 'wall') {
          const { baseZ, topZ } = wallSpan(x, levels);
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          const ch = { baseOffset: keep === 'height' ? baseZ - target.elevation : x.baseOffset };
          const me = levels.findIndex((l) => l.id === old.id), topIx = x.topLevel ? levels.findIndex((l) => l.guid === x.topLevel) : -1;
          if (keep === 'offset') {
            const up = me >= 0 && topIx > me ? topIx - me : 0, nt = levelUp(levels, target.id, up);
            if (up && nt) { ch.topLevel = nt.guid; ch.topOffset = x.topOffset; } else if (x.topLevel) ch.height = x.height;
          } else if (x.topLevel) {
            const lv = levels[topIx];
            if (!(lv && lv.elevation > baseZ + 1)) ch.height = topZ - baseZ;
          }
          // its doors and windows are placed in its own frame: they only change level
          for (const o of opens.filter((q) => q.wallGuid === guid)) recontain(w, o.id, target.id);
          updateWall(w, guid, ch);
          storeys.add(old.id);
        } else if (kind === 'column') {
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          const base = keep === 'height' ? (x.baseOffset || 0) + dz : (x.baseOffset || 0);
          const top = topFor(levels, x, old, target, keep, x.h + (keep === 'offset' ? 0 : 0));
          remakeColumn(w, { ...x, storey: target.id, baseOffset: base, ...top, onGround: false });
        } else if (kind === 'beam') {
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          const top = topFor(levels, x, old, target, keep, x.top);
          remakeBeam(w, { ...x, storey: target.id, ...top });
        } else if (kind === 'floor') {
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          writeFloorShape(w, { ...x, offset: keep === 'height' ? x.offset + dz : x.offset });
        } else if (kind === 'stair' || kind === 'ramp') {   // they stand on their level's floor: no offset to keep a height with
          if (keep === 'height') { skip(guid, kind, 'height'); continue; }
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          const me = levels.findIndex((l) => l.id === old.id), topIx = x.topLevel ? levels.findIndex((l) => l.guid === x.topLevel) : -1;
          const up = me >= 0 && topIx > me ? topIx - me : 0, nt = up ? levelUp(levels, target.id, up) : null;
          const topLevel = nt ? nt.guid : '';
          if (kind === 'stair') changeStairIn(w, guid, { topLevel }); else changeRampIn(w, guid, { topLevel });
        } else if (kind === 'railing') {
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          w.upsertPset(id, RAIL_PSET, [['Level', 'IFCIDENTIFIER', target.guid]]);
          setRailingIn(w, { ...x, storey: target.id, level: target.guid, base: keep === 'height' ? x.base + dz : x.base });
        } else if (kind === 'roofplane') {
          const above = levels[levels.findIndex((l) => l.id === target.id) + 1] || target;   // held by the level above its own
          const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value, to = w.api.GetLine(w.mid, above.id, false)?.ObjectPlacement?.value;
          if (!lp || !to) { skip(guid, kind, 'place'); continue; }
          const pl = w.touch(lp); pl.PlacementRelTo = w.H(to); w.write(pl);
          recontain(w, id, above.id);
          relevelRoofPlaneIn(w, { ...x, storey: above.id }, target.guid, above.id, keep === 'height' ? x.base + dz : x.base);
          storeys.add(above.id);
        } else {   // a placed library item or family
          const plan = branchPlan(w, x, target, walls, withBranch);
          // a refused branch stops the whole move: nothing is half moved
          if (plan.why && withBranch) fail(plan.why, { fill: plan.fill });
          if (plan.why) { skip(guid, kind, plan.why); continue; }
          const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement.value;
          if (!rehome(w, id, target.id)) { skip(guid, kind, 'place'); continue; }
          const z = keep === 'height' ? (x.z || 0) + dz : (x.z || 0);
          w.movePlacement(lp, x.x, x.y, z, Math.round(x.rot * 1e6) / 1e6);
          if (x.family) {   // its host record follows: onto the wall on the new level, or none
            const host = readHost(w, id);
            if (host && plan.seat?.wall && host.kind === 'wall') {
              const S = surfaceOf(buildScene(w, target.id), plan.seat.wall.guid);
              if (S) writeHost(w, id, { mode: host.mode, kind: 'wall', hostGuid: plan.seat.wall.guid, local: hostLocal(S, x.x, x.y, z, x.rot) });
            } else if (host) dropHost(w, id);
          }
          if (plan.branch) {
            const b = moveBranch(w, plan.branch, old.id, target.id);
            out.branchParts += b.parts; out.openAt.push(...b.openAt.map((o) => ({ ...o, level: old.name })));
          }
        }
      } catch (e) {
        if (e && e.key && !withBranch) { skip(guid, kind, e.key); continue; }
        throw e;
      }
      storeys.add(old.id);
      out.moved.push({ guid, kind }); out.ids.push(id); out.id ??= id;
    }
    if (!out.moved.length) fail('relevel.err.nothing', { report: out });
    settleFor(w, [...storeys]);
    return out;
  });
}

/** The IfcMaterial association of an element made of layers (a wall or a floor of a type)? */
function layered(w, id) {
  const m = w.materialRel(id);
  const d = m?.def ? w.api.GetLine(w.mid, m.def, false) : null;
  return !!d && /LAYERSET/i.test(d.constructor?.name || '');
}
const rgb01 = (hex) => [1, 3, 5].map((o) => Math.round((parseInt(hex.slice(o, o + 2), 16) / 255) * 1e4) / 1e4);

export function setMaterial({ guids = [], material, favourite = null, copyName } = {}) {
  const list = [...new Set(guids)];
  return op((w) => {
    const mat = favourite ? adoptMaterial(w, favourite, copyName) : readMaterials(w).find((m) => m.id === material);   // MW.687: a favourite is copied in, in the same step
    if (!mat) fail('relevel.err.nomaterial');
    const out = { changed: [], skipped: [], ids: [], id: null };
    const matId = w.material(mat.name), style = w.surfaceStyle(mat.name + ' (CadCraft)', rgb01(mat.color));
    for (const guid of list) {
      const id = w.productByGuid(guid);
      if (!id) { out.skipped.push({ guid, kind: '', why: 'none' }); continue; }
      if (isPinned(w, id)) { out.skipped.push({ guid, kind: '', why: 'pinned' }); continue; }
      if (layered(w, id)) { out.skipped.push({ guid, kind: '', why: 'layers' }); continue; }
      const cur = w.materialRel(id);
      if (cur && cur.def === matId) { out.skipped.push({ guid, kind: '', why: 'same' }); continue; }
      if (cur) {
        const r = w.api.GetLine(w.mid, cur.rel, false), rest = (r.RelatedObjects || []).filter((h) => h.value !== id), l = w.touch(cur.rel);
        if (rest.length) { l.RelatedObjects = rest; w.write(l); w.associateMaterial(id, matId); } else { l.RelatingMaterial = w.H(matId); w.write(l); }
      } else w.associateMaterial(id, matId);
      for (const item of w.bodyItemsOf(id)) {   // the colour: one style per shape item
        for (const st of w.styledOf(item)) { if (w.api.GetLine(w.mid, st, false)) { w.touch(st); deleteLine(w.api, w.mid, st); } }
        w._styled?.delete(item);
        w.styleItem(item, style);
      }
      out.changed.push({ guid }); out.ids.push(id); out.id ??= id;
    }
    if (!out.changed.length) fail('relevel.err.nomat', { report: out });
    return out;
  });
}

/** What moveToLevel would do, without writing: { would: [{guid, kind}], skipped } (the assistant's dry run). */
export function planMove(w, { guids = [], level, keep = 'height', withBranch = false } = {}) {
  if (withBranch) keep = 'offset';
  const levels = readLevels(w), target = levels.find((l) => l.guid === level);
  if (!target) fail('relevel.err.nolevel');
  const all = kindOf(w), out = { would: [], skipped: [] };
  for (const guid of new Set(guids)) {
    const hit = all.get(guid);
    if (!hit) { out.skipped.push({ guid, kind: '', why: w.productByGuid(guid) ? 'kind' : 'none' }); continue; }
    if (hit.x.storey === target.id) out.skipped.push({ guid, kind: hit.kind, why: 'same' });
    else if (isPinned(w, hit.x.id)) out.skipped.push({ guid, kind: hit.kind, why: 'pinned' });
    else if (keep === 'height' && (hit.kind === 'stair' || hit.kind === 'ramp')) out.skipped.push({ guid, kind: hit.kind, why: 'height' });
    else {
      const b = hit.kind === 'item' ? branchPlan(w, hit.x, target, readWalls(w), withBranch) : {};
      if (b.why) out.skipped.push({ guid, kind: hit.kind, why: b.why, fill: b.fill });
      else out.would.push({ guid, kind: hit.kind, ...(b.branch ? { parts: b.branch.parts } : {}) });
    }
  }
  return out;
}
export function planMaterial(w, { guids = [], material, offered = null } = {}) {
  const mat = offered || readMaterials(w).find((m) => m.id === material || m.name.toLowerCase() === String(material).toLowerCase());
  if (!mat) fail('relevel.err.nomaterial');
  const out = { would: [], skipped: [], material: mat };
  for (const guid of new Set(guids)) {
    const id = w.productByGuid(guid);
    if (!id) out.skipped.push({ guid, kind: '', why: 'none' });
    else if (isPinned(w, id)) out.skipped.push({ guid, kind: '', why: 'pinned' });
    else if (layered(w, id)) out.skipped.push({ guid, kind: '', why: 'layers' });
    else out.would.push({ guid });
  }
  return out;
}

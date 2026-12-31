/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-ops.js — what the building tools do to the model, as changes for IfcEditor.modelChange (0.5 part 3, track BM):
 * each op is a function (editor) → { journal, id, ids, made } that writes through a ModelWriter, so it is ONE undo step and
 * a redo runs it again. Ops name storeys and elements by GlobalId (stable across undo / redo), never by expressID.
 * No DOM: bin/test-bimcraft.mjs --model runs it in Node.
 *
 *   ed.modelChange(drawWalls({ storey, segs: [{ a, b }], typeKey, … }), { label, verb })
 *   ed.modelChange(changeWall(guid, { a, b, typeKey, height, … }))
 *   ed.modelChange(removeWalls([guid…]))
 *   ed.modelChange(newLevel({ name, elevation, height }))  ·  ed.modelChange(changeLevel(guid, { name, elevation, height }))
 *
 * Every op ends by bringing the walls it may have changed up to date (model-walls.js regenWalls): joins, heights that
 * follow a level, quantities.
 */
import { syncWallFinishCoverings } from './finishes/wall-finishes.js';   // 0.10 BK.25-28 (bim-finishes-10)
import { writeAssembly, validateAssembly, assertAssembliesEditable } from './wall-assemblies.js';
import { readMaterials } from './project-materials.js';
import { syncWallDimensions } from './wall-dimensions.js';
import { keepDimHolds } from './wall-dim-holds.js';
import { syncPlanAnnos } from './plan-annos.js';   // 0.12.2 FX.717: dimensions between any points, spot levels, text: they follow the elements
import { syncClassDefaults } from './classify-model.js';   // 0.10 BK.94: default classification codes by class follow every change
import { ModelWriter } from './model-write.js';
import { pinSkipped } from './pin-core.js';   // MW.315
import { readLevels, addLevel, setLevel } from './model-levels.js';
import { loopAt, labelPoint, ceilingLoop } from './model-rooms.js';   // 0.12 DOME.28
import { addWall, updateWall, deleteWalls, regenWalls, readWalls, wallLevelsPassed, regenAttached, wallShapeHooks, moveAdoptedOpenings } from './model-walls.js';
import { siteOf } from './daylight-bim-sky.js';   // 0.13 MW.113: the project's place, for a window's sunshade
import { readStyles, writeStyles, cleanStyle, cleanName, freeName } from './opening-styles.js';   // 0.14 MW.563
import { readPStyles, writePStyles, cleanPStyle, applyPStyle, updatePStyle, freePName, newPStyleId } from './projecting-styles.js';   // 0.16 MW.1140: named styles for projecting windows
import { addOpening, updateOpening, deleteOpenings, readOpenings, regenOpenings, adoptLibraryOpenings, addNiche, updateNiche, deleteNiches, readNiches } from './model-openings.js';
import { readCurtainOpenings, syncCurtainCorners, curtainLevelSnapshot, syncCurtainLevels } from './model-curtain.js';   // MW.1475, MW.1634
import { syncDerived, readDerived, storeyLoops, addFloor, addCeiling, addRoof, updateDerived, deleteDerived, holdSurface } from './model-slabs.js';
import { wallPath } from './model-tools.js';
import { val } from './ifc-util.js';
import { markMade } from './design-options.js';   // MW.286
import { peersOf } from './design-option-read.js';
import { t as tr } from './i18n.js';
import { readReportAs } from './report-as-core.js';   // 0.9 D8.12-C
import { objectUnits, tagUnits, writeObjectUnits, carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { readDrawingAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { readRoofWindows, removeRoofWindowsIn } from './roof-window.js';   // 0.14 MW.221: they are windows in the schedules
import { syncResidential } from './res-follow.js';   // 0.5 part 4 track RC: wall framing follows its doors and windows
import { holdPlan } from './wall-tools.js';   // 0.9 WT.3 / WT.7: the Hold block (locks) after a wall change
import { syncSpaces } from './spaces-sync.js';
import { syncPlacedRooms } from './room-lookup.js';   // 0.10 BK.22 (bk-r3-types-10): devices, plan symbols and linked assets know the room they stand in after every change   // 0.10 (bk-tools-a-10): model groups, area boundaries, areas, tags, shafts and vertical openings follow every change
import { ensureNumbers } from './element-numbers.js';   // MW.492: every element has its own short number
import { addJoins, removeJoins, switchJoins, touchingPairs, unsyncJoins, syncJoins } from './joins-model.js';   // MW.1531
import { syncBeamCuts } from './model-beams.js';   // MW.271: beams stop at column faces after any change
import { syncBeamSystems } from './beam-system.js';   // MW.1794: beam systems follow their floor
import { syncFamilyCuts } from './family-cuts.js';   // MW.1647
import { syncFamilyHosts } from './family-host.js';   // DC.123: a family hosted on a floor, roof, wall or reference plane follows it when it moves
import { hostSnapshot, keepHosted, carryHosts } from './wall-host.js';   // MW.1653
import { stackSnapshot, keepStacks, stackHost, stackMoveOpening, carryStacks } from './wall-stack-model.js';   // MW.823: stacked walls stay one through every change

/** MW.286: what a run made while a design option is edited belongs to it. Called inside every op after it wrote, and by the writers
 *  with a wrapper of their own (tags and notes, wall dimensions). `made` = the GlobalIds the run handed out. */
export const runCommitHooks = (w, made) => { try { markMade(w, made.map(val)); } catch (e) { /* an option mark never stops a change */ } };

/** Wrap a writing function as an op: a fresh writer on the editor's model, one journal. */
export function op(fn) {
  const seq = [];   // 0.7 BIM-FAM-SOLID: the GlobalIds a run makes are handed out again, in order, when Redo runs the op again (a size made by one step is found by the next)
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    let n = 0;
    const fresh = w.guid.bind(w);
    const made = [];   // MW.286: the GlobalIds this run handed out
    w.guid = () => { let g; if (n < seq.length) g = seq[n++]; else { g = fresh(); seq.push(g); n++; } made.push(val(g)); return g; };
    return w.run(writer => {
      assertAssembliesEditable(writer); readMaterials(writer);
      const stacks = stackSnapshot(writer);   // MW.823
      const hosts = hostSnapshot(writer);   // MW.1653: walls hosted on walls
      const curtains = curtainLevelSnapshot(writer);   // MW.1675: a moved level carries its curtain systems
      const result = fn(writer);
      keepStacks(writer, stacks, { afterWallMove: (...a) => afterWallMove(...a), settle: (...a) => settle(...a) });
      keepHosted(writer, hosts, { afterWallMove: (...x) => afterWallMove(...x), settle: (...x) => settle(...x) });   // MW.1653
      runCommitHooks(writer, made.slice());
      // 2026-11-02: a Library door / window standing where a wall now runs goes into it (placed first, the wall drawn after)
      const took = adoptLibraryOpenings(writer);
      if (took.length) afterOpenings(writer, took);
      keepDimHolds(writer);   // MW.542: locked dimensions to grid lines, columns and openings: the follower moves
      syncCurtainLevels(writer, curtains);   // MW.1675: a top that follows a level (before the corners: heights)
      syncCurtainCorners(writer);   // MW.1634: one post where two curtain systems meet
      syncWallDimensions(writer);
      syncPlanAnnos(writer);
      syncClassDefaults(writer);
      unsyncJoins(writer);   // MW.1531: walls, floors and cutting solids work on their own numbers
      syncSpaces(writer);
      syncWallFinishCoverings(writer);   // 0.10 bim-finishes-10: the finish coverings follow a wall that moved, changed type or went (nothing when the file has none)
      syncPlacedRooms(writer);
      syncFamilyHosts(writer);   // DC.123
      syncFamilyCuts(writer);   // MW.1647: a family's void cuts the floor, roof or wall face it is on
      syncBeamSystems(writer);   // MW.1794: before the column cuts, which then work on the beams as laid
      syncBeamCuts(writer);   // MW.271
      syncJoins(writer);   // MW.1531: joined elements give way to each other as they now stand
      try { ensureNumbers(writer); } catch (e) { /* MW.492: numbering never stops a change */ }
      return result;
    });
  };
}
const storeyId = (w, guid) => {
  const id = w.byGuid(guid);
  if (!id) throw Object.assign(new Error('model.err.nolevel'), { key: 'model.err.nolevel' });
  return id;
};
/** Fresh GlobalIds fixed into the op the first time it runs, so a redo makes the same elements again. */
const fix = (w, list) => { for (const s of list) if (!s.guid) s.guid = val(w.guid()); };
/** After doors / windows changed in these walls: the walls, then what follows them (RC: their framing). */
function afterOpenings(w, guids) {
  const walls = readWalls(w), storeys = new Set();
  for (const g of guids) { const x = walls.find((y) => y.guid === g); if (x) { regenWalls(w, x.storey, [g]); storeys.add(x.storey); } }
  for (const st of storeys) syncResidential(w, st);
}
/** Regenerate every storey's walls (after a level change: heights that follow a level). */
export function regenAll(w) {
  let n = 0;
  for (const l of readLevels(w)) { n += regenWalls(w, l.id).walls; syncDerived(w, l.id); }
  return n;
}
/** After walls changed on these storeys: joins, then rooms / floors / ceilings / roofs that follow them. */
function settle(w, storeys, force = null) {
  const set = new Set([...storeys].filter((s) => s !== null && s !== undefined));
  for (const s of set) { regenWalls(w, s, force); syncDerived(w, s); }
  // 0.7 BIM-MLWALL: a wall that runs up through a level closes that level's rooms, so the levels above a changed one are brought
  // up to date too when they hold rooms, floors or ceilings of their own or a wall now passes them (nothing else there can change)
  const levels = readLevels(w);
  if (levels.length > 1 && set.size) {
    const lowest = Math.min(...[...set].map((s) => levels.findIndex((l) => l.id === s)).filter((i) => i >= 0));
    if (Number.isFinite(lowest) && lowest < levels.length - 1) {
      const D = readDerived(w), walls = readWalls(w), have = new Set([...D.spaces, ...D.floors, ...D.ceilings].map((x) => x.storey));
      const passed = new Set();
      for (const x of walls) if (set.has(x.storey)) for (const l of wallLevelsPassed(x, levels)) passed.add(l.id);
      for (const l of levels.slice(lowest + 1)) if (!set.has(l.id) && (passed.has(l.id) || have.has(l.id))) syncDerived(w, l.id);
    }
  }
  regenAttached(w);   // 0.9 WT.6: walls attached to a roof, slab or ceiling follow it once those are up to date
}
/** For ops written elsewhere (model-trim.js, 0.6): the same follow-ups as this file's own wall changes. */
export const afterWallMoveFor = (w, before, ops0, guids) => afterWallMove(w, before, ops0, guids, false);
export const settleFor = (w, storeys, force = null) => settle(w, storeys, force);
export const afterOpeningsFor = (w, guids) => afterOpenings(w, guids);   // MW.244 (match-props.js, copy-to-levels.js)

/** Edit a project type and all its instances as one undoable transaction. */
export function saveWallAssembly(input, assign = []) {
  const recipe = validateAssembly(input); let typeGuid = null;
  return op(w => {
    const before = readWalls(w), openings = readOpenings(w, null, before);
    typeGuid ||= val(w.guid());
    const result = writeAssembly(w, recipe, typeGuid);
    const affected = before.filter(x => x.typeKey === recipe.key || assign.includes(x.guid));
    for (const wall of affected) updateWall(w, wall.guid, { typeKey: recipe.key, refreshType: true }, { carryJoined: false, previousType: wall.assembly });
    const guids = rejoinAssemblyCorners(w, before, affected.map(x => x.guid));
    afterWallMove(w, before, openings, guids, true);
    settle(w, affected.map(x => x.storey));
    return { id: affected[0]?.id ?? null, ids: affected.map(x => x.id), typeId: result.id };
  });
}

// Intersect the final axes, after every instance has its new core offset. Intersecting
// against a neighbour's old axis during each update would leave an open L corner.
function rejoinAssemblyCorners(w, before, changed) {
  const changedSet = new Set(changed), after = new Map(readWalls(w).map(x => [x.guid, x]));
  const buckets = new Map(), nodes = [];
  for (const wall of before) for (const end of ['a', 'b']) {
    const p = wall[end], x = Math.floor(p[0]), y = Math.floor(p[1]);
    let node = null;
    for (let dx = -1; dx <= 1 && !node; dx++) for (let dy = -1; dy <= 1 && !node; dy++) {
      node = (buckets.get(`${wall.storey}:${x+dx}:${y+dy}`) || []).find(n => Math.hypot(n.p[0]-p[0],n.p[1]-p[1]) <= 1);
    }
    if (!node) {
      node = { p, ends: [] }; nodes.push(node);
      const key = `${wall.storey}:${x}:${y}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(node);
    }
    node.ends.push({ wall, end });
  }
  const edits = new Map();
  for (const node of nodes) {
    if (node.ends.length !== 2 || !node.ends.some(e => changedSet.has(e.wall.guid))) continue;
    const [a, b] = node.ends, A = after.get(a.wall.guid), B = after.get(b.wall.guid);
    if (!A || !B || A.bulge || B.bulge) continue;
    const u = [A.b[0]-A.a[0],A.b[1]-A.a[1]], v = [B.b[0]-B.a[0],B.b[1]-B.a[1]];
    const cross = u[0]*v[1]-u[1]*v[0];
    if (Math.abs(cross) < 1e-9 * A.len * B.len) continue;
    const s = ((B.a[0]-A.a[0])*v[1]-(B.a[1]-A.a[1])*v[0])/cross;
    const p = [A.a[0]+s*u[0],A.a[1]+s*u[1]];
    if (Math.hypot(p[0]-node.p[0],p[1]-node.p[1]) > 4*Math.max(A.t,B.t)) continue;
    for (const e of [a,b]) {
      if (!edits.has(e.wall.guid)) edits.set(e.wall.guid, {});
      edits.get(e.wall.guid)[e.end] = p;
    }
  }
  for (const [guid, ch] of edits) { updateWall(w, guid, ch, { carryJoined: false }); changedSet.add(guid); }
  return [...changedSet];
}

/** Draw walls on a storey: segs [{ a, b }] in its plan axes (mm). One undo step for all of them. */
export function drawWalls({ storey, segs, typeKey, baseOffset = 0, topLevel = '', topOffset = 0, height = 0, extSide = 'left' }) {
  const list = segs.map((s) => ({ ...s }));
  return op((w) => {
    fix(w, list);
    const st = storeyId(w, storey);
    const made = new Map();
    for (const s of list) {
      const r = addWall(w, { storey: st, a: s.a, b: s.b, typeKey: s.typeKey || typeKey, baseOffset, topLevel, topOffset, height, extSide: s.extSide || extSide, guid: s.guid, bulge: s.bulge || 0, justification: s.justification || 'center' });   // 0.6 round 2: curved walls, the location line
      made.set(r.guid, r.id);
    }
    settle(w, [st]);
    const ids = [...made.values()];
    return { id: ids[ids.length - 1], ids, made };
  });
}

/**
 * 0.7 SU.461 (a floor plan copied up to the next floor): everything the Draw tools made on level `from` — walls with their doors and
 * windows, and the floors and ceilings (not roofs: they belong to the top) — drawn again on level `to` (GlobalIds), in one undo step.
 * A wall that follows the level above follows the level the same number of levels above `to` (a fixed height stays); rooms there
 * appear by themselves. → { id, ids, made, counts: { walls, openings, floors, ceilings } }. Copying onto a level that already has
 * walls adds to them (the page asks first).
 */
export function copyLevel({ from, to, newLevel: spec = null }) {
  const keep = new Map();   // (to = null and newLevel { name, elevation, height }: the level is made in the same step)   // source GlobalId → the GlobalIds its copy gets, fixed the first time so a redo makes the same elements again
  const fresh = (w, key, n = 1) => { if (!keep.has(key)) keep.set(key, Array.from({ length: n }, () => val(w.guid()))); return keep.get(key); };
  return op((w) => {
    const src = storeyId(w, from);
    let dst;
    if (to) dst = storeyId(w, to);
    else { const [lg] = fresh(w, 'new-level'); dst = addLevel(w, { ...spec, guid: lg }).id; }
    if (src === dst) throw Object.assign(new Error('model.err.copysame'), { key: 'model.err.copysame' });
    const levels = readLevels(w), si = levels.findIndex((l) => l.id === src), di = levels.findIndex((l) => l.id === dst);
    const walls = readWalls(w, src);
    if (!walls.length) throw Object.assign(new Error('model.err.copynone'), { key: 'model.err.copynone' });
    const made = new Map(), map = new Map();
    for (const x of walls) {
      const top = x.topLevel ? levels.findIndex((l) => l.guid === x.topLevel) : -1;
      const nt = top >= 0 ? levels[top + (di - si)] : null;
      const [g] = fresh(w, x.guid);
      const r = addWall(w, { storey: dst, a: x.a, b: x.b, typeKey: x.typeKey, baseOffset: x.baseOffset, topLevel: nt ? nt.guid : '', topOffset: nt ? x.topOffset : 0, height: nt ? 0 : x.height, extSide: x.extSide, guid: g, bulge: x.bulge || 0, justification: x.justification, ...(x.ts ? { taper: { ts: x.ts, te: x.te, fix: x.fix } } : {}) });
      made.set(r.guid, r.id); map.set(x.guid, r.guid);
    }
    carryStacks(w, walls, map);   // MW.823
    carryHosts(w, walls, map);   // MW.1653
    let openings = 0;
    for (const o of readOpenings(w, src, walls)) {
      const [g, og] = fresh(w, o.guid, 2);
      const r = addOpening(w, { wall: map.get(o.wallGuid), typeKey: o.typeKey, family: o.family, values: o.values, sizeName: o.sizeName, offset: o.offset, width: o.width, height: o.height, sill: o.sill, hand: o.hand, face: o.face, detail: o.detail, style: o.style, guid: g, openingGuid: og });
      made.set(r.guid, r.id); openings++;
    }
    settle(w, [dst]);
    afterOpenings(w, [...map.values()]);
    const D = readDerived(w);
    let floors = 0, ceilings = 0;
    for (const f of D.floors.filter((x) => x.storey === src)) { const [g] = fresh(w, f.guid); const r = addFloor(w, { storey: dst, seed: f.seed, mode: f.mode, kind: f.kind, thickness: f.thickness, offset: f.offset, guid: g }); made.set(r.guid, r.id); floors++; if (f.held) holdSurface(w, 'floor', r.id, f.held); }
    for (const c of D.ceilings.filter((x) => x.storey === src)) { const [g] = fresh(w, c.guid); const r = addCeiling(w, { storey: dst, seed: c.seed, mode: c.mode, height: c.height, thickness: c.thickness, points: c.points, guid: g }); made.set(r.guid, r.id); ceilings++; if (c.held) holdSurface(w, 'ceiling', r.id, c.held); }
    // walls-shape-10 (WT.6): each wall's profile, slant and wall openings go with it; an attachment goes to the copied floor or ceiling
    // (a roof is not copied: that link is dropped)
    const hooks = wallShapeHooks();
    if (hooks?.copy) {
      const D2 = readDerived(w), wo = hooks.openings(w, walls), touched = [];
      const attach = (g) => { const hit = keep.get(g)?.[0]; return hit && [...D2.floors, ...D2.ceilings].some((x) => x.guid === hit) ? hit : ''; };
      for (const x of walls) if ((x.shape || wo.some((o) => o.wallGuid === x.guid)) && hooks.copy(w, x, map.get(x.guid), { guidFor: (k) => fresh(w, 'wo:' + k)[0], attach, openings: wo })) touched.push(map.get(x.guid));
      if (touched.length) regenWalls(w, dst, touched);
    }
    carryObjectUnits(w, [...keep].map(([src0, [g]]) => [src0, g]));   // 0.13 MU.3: the copies keep the elements' own units
    const ids = [...made.values()];
    return { id: ids[ids.length - 1], ids, made, counts: { walls: walls.length, openings, floors, ceilings } };
  });
}

/** Extend a face-referenced chain and settle its corners in the same undo step. */
export function drawWallPath({ storey, points, guids, typeKey, thickness, reference, extSide, axisOffset, ...top }) {
  const segs = wallPath(points, thickness, reference, extSide, axisOffset);
  let existing = null;
  return op((w) => {
    existing ??= guids.slice();
    const st = storeyId(w, storey), made = new Map();
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (existing[i]) updateWall(w, existing[i], { a: seg.a, b: seg.b, extSide }, { carryJoined: false });
      else {
        if (!seg.guid) seg.guid = val(w.guid());
        const r = addWall(w, { storey: st, ...seg, typeKey, extSide, ...top });
        made.set(r.guid, r.id);
      }
    }
    settle(w, [st]);
    return { id: [...made.values()].at(-1), made };
  });
}

/** Change one wall (see model-walls.js updateWall); walls joined at a moved end move with it, and what they host keeps
 *  its place (or fits itself in again). */
export function changeWall(guid, changes, opts = {}) {
  return op((w) => {
    const before = readWalls(w), wall = before.find((x) => x.guid === guid);
    if (!wall) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
    const ops0 = readOpenings(w, null, before);
    const r = updateWall(w, guid, changes, opts);
    // 0.9 WT.3 / WT.7: a wall that moved keeps its locks (the walls held to it follow; a lock it would break refuses the change)
    if (changes.a || changes.b || changes.typeKey || changes.justification || changes.extSide || changes.taper !== undefined) {
      const after = readWalls(w), done = new Map(r.guids.map((g) => [g, after.find((x) => x.guid === g)]).filter(([, x]) => x).map(([g, x]) => [g, { a: x.a, b: x.b }]));
      const more = holdPlan(w, before, done, [guid]);
      for (const [g, m] of more) if (!done.has(g)) { updateWall(w, g, { a: m.a, b: m.b }, { carryJoined: false }); r.guids.push(g); }
    }
    afterWallMove(w, before, ops0, r.guids, !!changes.typeKey || changes.taper !== undefined);   // FX.1069: a taper change makes the hosted doors and windows again
    settle(w, [wall.storey], r.guids);
    return { id: w.byGuid(guid), ids: [w.byGuid(guid)] };
  });
}
/**
 * 0.9 FX.22 (wall-square.js): a change worked out on the level's walls, written as one undo step. plan(walls) → Map guid →
 * { a, b }. Each wall is written with carryJoined off: the plan names every wall that moves. An empty plan changes nothing.
 */
export function changeWallsBy(guid, plan) {
  return op((w) => {
    const before = readWalls(w), wall = before.find((x) => x.guid === guid);
    if (!wall) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
    const moves = holdPlan(w, before, plan(peersOf(before, wall)), [guid]), guids = [...moves.keys()], ops0 = readOpenings(w, null, before);   // 0.9 WT.3: the locks hold
    for (const g of guids) updateWall(w, g, moves.get(g), { carryJoined: false });
    if (guids.length) { afterWallMove(w, before, ops0, guids, false); settle(w, [wall.storey], guids); }
    return { id: w.byGuid(guid), ids: [w.byGuid(guid)] };
  });
}
/** Doors and windows of walls that moved or changed: same place in the world when a wall end slid along its line; made
 *  again for a new thickness; fitted into a shorter wall (or the change is refused: model.err.nofit). */
export function afterWallMove(w, before, ops0, guids, rethick) {
  const after = readWalls(w);
  for (const g of guids) {
    const A = before.find((x) => x.guid === g), B = after.find((x) => x.guid === g);
    if (!A || !B) continue;
    const mine = ops0.filter((o) => o.wallGuid === g);
    const uA = [(A.b[0] - A.a[0]) / A.len, (A.b[1] - A.a[1]) / A.len], uB = [(B.b[0] - B.a[0]) / B.len, (B.b[1] - B.a[1]) / B.len];
    const sameLine = Math.abs(uA[0] * uB[1] - uA[1] * uB[0]) < 1e-9 && uA[0] * uB[0] + uA[1] * uB[1] > 0;
    const shift = sameLine ? (B.a[0] - A.a[0]) * uA[0] + (B.a[1] - A.a[1]) * uA[1] : 0;
    const moved = Math.abs(shift) > 1e-6 || Math.abs(A.len - B.len) > 1e-6 || Math.abs(A.t - B.t) > 1e-6 || rethick;
    if (!moved) continue;
    for (const o of mine) updateOpening(w, o.guid, { offset: o.offset - shift });
    if (Math.abs(shift) > 1e-6 || B.len < A.len - 1e-6) moveAdoptedOpenings(w, B, shift);   // MW.767
  }
  wallShapeHooks()?.afterMove?.(w, before, after, guids);   // 0.9 WT.6: wall openings (no door or window) keep their place too
}

/** Change several walls the same way (Properties with many picked; "Change type…"). */
export function changeWalls(guids, changes) {
  return op((w) => {
    const all = readWalls(w), ops0 = readOpenings(w, null, all);
    const storeys = new Set();
    let skipped = 0, last = null;
    for (const g of guids) {
      const wall = all.find((x) => x.guid === g);
      if (!wall) continue;
      try { updateWall(w, g, changes, { carryJoined: false }); }
      catch (e) { if (e.key === 'model.pin.err.prop') { skipped++; last = e; continue; } throw e; }   // MW.315: a pinned wall keeps its heights: it is left out, the others change
      storeys.add(wall.storey);
    }
    if (last && !storeys.size) throw last;   // every wall of the change was pinned: refused, with the reason
    pinSkipped.n = skipped;
    afterWallMove(w, all, ops0, guids, !!changes.typeKey || changes.taper !== undefined);
    settle(w, storeys, guids);
    const ids = guids.map((g) => w.byGuid(g)).filter(Boolean);
    return { id: ids[0] ?? null, ids };
  });
}
/**
 * 0.10 BK.7 (wall-typeswap.js): give several walls another type INSIDE an op that is already running (the swap and its report are one
 * undo step). Each wall is changed as changeWall changes one: its location line stays, the walls joined to it follow at the corners
 * (FX.65) and its locks hold (WT.3 / WT.7); then the doors and windows, joins, rooms and quantities follow once for all of them.
 */
export function retypeWallsIn(w, guids, typeKey) {
  const before = readWalls(w), ops0 = readOpenings(w, null, before);
  const touched = new Set(), storeys = new Set();
  for (const g of guids) {
    const wall = before.find((x) => x.guid === g);
    if (!wall) continue;
    const was = readWalls(w), r = updateWall(w, g, { typeKey });
    const now = readWalls(w), done = new Map(r.guids.map((x) => [x, now.find((y) => y.guid === x)]).filter(([, x]) => x).map(([x, y]) => [x, { a: y.a, b: y.b }]));
    for (const [g2, m] of holdPlan(w, was, done, [g])) if (!done.has(g2)) { updateWall(w, g2, { a: m.a, b: m.b }, { carryJoined: false }); r.guids.push(g2); }
    for (const x of r.guids) touched.add(x);
    storeys.add(wall.storey);
  }
  afterWallMove(w, before, ops0, [...touched], true);
  settle(w, storeys, [...touched]);
  const ids = guids.map((g) => w.byGuid(g)).filter(Boolean);
  return { id: ids[0] ?? null, ids };
}

/** Put a door or window in a wall: { wall (GlobalId), typeKey, offset, width, height, sill, hand, face }. */
export function placeOpening(spec, before = null) {
  const s = { ...spec };
  return op((w) => {
    if (before) Object.assign(s, before(w));   // MW.750: a favourite family is copied in first, in the same undo step
    if (!s.guid) { s.guid = val(w.guid()); s.openingGuid = val(w.guid()); }
    const at = stackHost(w, s), r = addOpening(w, { ...at, clear: true });   // MW.823: the step of a stacked wall that holds it
    afterOpenings(w, [at.wall]);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id], [r.opening, w.byGuid(r.opening)]]) };
  });
}
/**
 * 2026-11-02: a Library door or window (an item of kind door | window) into a wall: its type, made once per item version with its
 * mesh and frame (IfcPlacer.typeFor), then the opening as for any door (fixed size: the item's). `placeOpts` = the Library's
 * { library, sha256, sourceFile } for the type's CadCraft_LibraryItem set.
 */
export function placeLibraryOpening(item, spec, placeOpts = {}) {
  const s = { ...spec };
  return op((w) => {
    if (!s.guid) { s.guid = val(w.guid()); s.openingGuid = val(w.guid()); }
    const { id: typeId } = w.typeFor(item, placeOpts);
    const at = stackHost(w, s), r = addOpening(w, { ...at, library: { typeId }, clear: true });
    afterOpenings(w, [at.wall]);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id], [r.opening, w.byGuid(r.opening)]]) };
  });
}
/** Move a door or window along its wall (or to another wall), resize it, flip it, change its type. */
export function changeOpening(guid, changes) {
  return op((w) => {
    const r = updateOpening(w, guid, stackMoveOpening(w, guid, changes), { clear: true });   // MW.823
    afterOpenings(w, r.walls);
    const id = w.byGuid(guid);
    return { id, ids: [id] };
  });
}
/** MW.46: a niche into a wall. → { id, ids, made, depth, held } (held: the depth was changed to fit the wall's back). */
export function placeNiche(spec) {
  const s = { ...spec };
  return op((w) => {
    if (!s.guid) s.guid = val(w.guid());
    const r = addNiche(w, s);
    afterOpenings(w, [s.wall]);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]), depth: r.depth, held: r.held };
  });
}
/** MW.46: change a niche (offset, sizes, depth, face, wall). */
export function changeNiche(guid, changes) {
  return op((w) => {
    const r = updateNiche(w, guid, changes);
    afterOpenings(w, r.walls);
    const id = w.byGuid(guid);
    return { id, ids: [id], depth: r.depth, held: r.held };
  });
}
/** The same change to several doors / windows (Properties with many picked): one undo step. */
export function changeOpenings(guids, changes, before = null) {
  return op((w) => {
    const hosts = new Set(), more = before ? before(w) : null;   // MW.750
    for (const g of guids) for (const h of updateOpening(w, g, more ? { ...changes, ...more } : changes, { clear: true }).walls) hosts.add(h);
    afterOpenings(w, [...hosts]);
    const ids = guids.map((g) => w.byGuid(g)).filter(Boolean);
    return { id: ids[0] ?? null, ids };
  });
}

/** Delete doors and windows; their walls close up. */
export function removeOpenings(guids) {
  return op((w) => {
    const r = deleteOpenings(w, guids), rn = deleteNiches(w, guids);
    afterOpenings(w, [...new Set([...r.walls, ...rn.walls])]);
    return { id: null, ids: [] };
  });
}
/** Delete what is picked of the tools' elements: walls (with what they host) and doors / windows, as one change. */
export function removeElements({ walls = [], openings = [], derived = [] }) {
  return op((w) => {
    const storeys = new Set(), hosts = new Set();
    if (derived.length) removeRoofWindowsIn(w, readRoofWindows(w).filter((x) => derived.includes(x.roof)).map((x) => x.guid));   // 0.14 MW.221: a roof takes its windows
    if (derived.length) for (const st of deleteDerived(w, derived)) storeys.add(st);   // 0.12 #1987: a room under a deleted ceiling grows back
    if (openings.length) { for (const g of deleteOpenings(w, openings).walls) hosts.add(g); for (const g of deleteNiches(w, openings).walls) hosts.add(g); }
    if (walls.length) for (const s of deleteWalls(w, walls).storeys) storeys.add(s);
    const all = readWalls(w);
    for (const g of hosts) { const x = all.find((y) => y.guid === g); if (x) storeys.add(x.storey); }
    settle(w, storeys, [...hosts]);
    return { id: null, ids: [] };
  });
}

/** A floor (or a ceiling) for the room at `seed` — or under the whole building — on a level (GlobalId). */
export function placeFloor(spec) {
  const s = { ...spec };
  return op((w) => {
    if (!s.guid) s.guid = val(w.guid());
    const st = storeyId(w, s.storey);
    const r = addFloor(w, { ...s, storey: st });
    syncDerived(w, st);   // 0.12 #1987: the room over it is bounded by it
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}
export function placeCeiling(spec) {
  const s = { ...spec };
  return op((w) => {
    if (!s.guid) s.guid = val(w.guid());
    const st = storeyId(w, s.storey);
    const r = addCeiling(w, { ...s, storey: st });
    syncDerived(w, st);   // 0.12 #1987: the room under it is as tall as the ceiling now, and bounded by it
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}
/**
 * 0.12 DOME.28: "Fill the rooms": a ceiling in every room of a level that has none over it yet (a ceiling by room, by building or by outline that holds
 * the room's label point counts as one). One undo step; redo makes the same ceilings (GlobalIds are fixed the first time).
 * → { id, ids, made, count, skipped } — refusals: model.err.noroom (no room on the level), model.err.ce.allhave (every room has one).
 */
export function placeCeilings(spec) {
  const s = { ...spec }, fixed = [];
  return op((w) => {
    const st = storeyId(w, s.storey), L = storeyLoops(w, st), have = readDerived(w).ceilings.filter((c) => c.storey === st);
    if (!L.rooms.length) throw Object.assign(new Error('model.err.noroom'), { key: 'model.err.noroom' });
    const made = new Map(), made_ids = [];
    let skipped = 0, n = 0;
    for (const room of L.rooms) {
      const at = labelPoint(room.poly);
      if (have.some((c) => { const lp = ceilingLoop(c, L); return lp && loopAt([lp], at) !== null; })) { skipped++; continue; }
      const guid = fixed[n] ||= val(w.guid());
      n++;
      const r = addCeiling(w, { storey: st, seed: at, mode: 'room', height: s.height, thickness: s.thickness, typeKey: s.typeKey || '', guid });
      made.set(r.guid, r.id); made_ids.push(r.id);
    }
    if (!n) throw Object.assign(new Error('model.err.ce.allhave'), { key: 'model.err.ce.allhave' });
    syncDerived(w, st);
    return { id: made_ids[0], ids: made_ids, made, count: n, skipped };
  });
}
/** A roof over the building whose walls are on `storey` (GlobalId), around the point `seed`. */
export function placeRoof(spec) {
  const s = { ...spec };
  return op((w) => {
    if (!s.guid) s.guid = val(w.guid());
    const r = addRoof(w, { ...s, storey: storeyId(w, s.storey) });
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}
/** Change a room's name or number, a floor's / ceiling's / roof's numbers; the shape is made again. */
export function changeDerived(guids, changes) {
  return op((w) => {
    const storeys = new Set();
    for (const g of [].concat(guids)) { const r = updateDerived(w, g, changes); if (r.storey !== null) storeys.add(r.storey); }
    for (const st of storeys) syncDerived(w, st);
    regenAttached(w);   // 0.9 WT.6: a changed roof, floor or ceiling takes the walls attached to it along
    const ids = [].concat(guids).map((g) => w.byGuid(g)).filter(Boolean);
    return { id: ids[0] ?? null, ids };
  });
}

/** Delete walls with their openings, doors and windows; the walls they joined are cleaned up again. */
export function removeWalls(guids) {
  return op((w) => {
    const r = deleteWalls(w, guids);
    settle(w, r.storeys);
    return { id: null, ids: [] };
  });
}

/** A new level (storey) in the building. */
export function newLevel({ name, elevation, height }) {
  const fixed = { guid: null };
  return op((w) => {
    if (!fixed.guid) fixed.guid = val(w.guid());
    const r = addLevel(w, { name, elevation, height, guid: fixed.guid });
    regenAll(w);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}

/**
 * 0.9 DC.119: a new level below the lowest one (a basement, a footing level). Its top meets the lowest level's floor: elevation = lowest
 * elevation - height, so the elevation is negative when the lowest level is at 0. Nothing else moves. The name is "Level -n" (the next free);
 * the height is the one asked for, else the lowest level's. One undo step; redo makes the same level (the GlobalId is fixed the first time).
 */
export function newLevelBelow({ name, height } = {}) {
  const fixed = { guid: null };
  return op((w) => {
    const levels = readLevels(w);
    const low = levels[0];
    const h = height > 0 ? height : (low ? low.height : 3000);
    const used = new Set(levels.map((l) => l.name));
    let n = levels.filter((l) => l.elevation < -0.5).length + 1, nm = name;
    if (!nm) { nm = tr('new.level.below', { n }); while (used.has(nm)) nm = tr('new.level.below', { n: ++n }); }
    if (!fixed.guid) fixed.guid = val(w.guid());
    const r = addLevel(w, { name: nm, elevation: (low ? low.elevation : 0) - h, height: h, guid: fixed.guid });
    regenAll(w);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}

/** Rename, move or change the height of a level (levels above move with it by default); walls follow. */
export function changeLevel(guid, changes) {
  return op((w) => {
    const r = setLevel(w, guid, changes);
    regenAll(w);
    return { id: w.byGuid(guid), ids: r.moved };
  });
}

/** For the UI: the levels and walls now (no change). */
export function snapshotModel(ed) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const walls = readWalls(w);
  let reported = null;
  try { reported = readReportAs(ed.api, ed.mid); } catch (e) { reported = null; }   // 0.9 D8.12-C: elements reported as another class
  for (const h of wallShapeHooks()?.openings?.(w, walls) || []) { const x = walls.find((q) => q.id === h.wall); if (x) (x.holes ||= []).push(h); }   // MW.266: the holes with no door or window, on their wall
  const snap = { levels: readLevels(w), walls, openings: readOpenings(w, null, walls), roofWindows: readRoofWindows(w), curtainOpenings: curtainOpeningsOf(w), niches: readNiches(w, null, walls), site: siteOf(ed.api, ed.mid), derived: readDerived(w), unitMm: w.unitMm, v4: w.v4, reported };
  // 0.13 MU.3: the elements with units of their own say so (el.ownUnits), for Properties, the schedules, tags and dimensions
  snap.ownUnits = objectUnits(w);
  snap.dimAlt = readDrawingAlt(w);   // 0.13 MU.2: the drawing's second unit, or ''
  const d = snap.derived || {};
  tagUnits(snap.ownUnits, snap.walls, ...snap.walls.map((x) => x.holes), snap.openings, snap.roofWindows, snap.curtainOpenings, snap.niches, d.spaces, d.floors, d.ceilings, d.roofs);
  return snap;
}
/** 0.13 MU.3: give these elements (by GlobalId) units of their own; '' = the drawing's units again. One undo step. */
export const setObjectUnits = (guids, units) => op((w) => {
  const r = writeObjectUnits(w, guids, units);
  return { id: r.ids[0] ?? null, ids: r.ids, made: new Map() };
});
/** MW.1475: the doors and windows standing in curtain panes, for the schedules (they are in no wall). */
function curtainOpeningsOf(w) { try { return readCurtainOpenings(w); } catch (e) { console.error(e); return []; } }
/** The rooms and building outlines of a level, from its walls now (the plan's labels and the tools' hover). */
/** A level's room loops (storeyLoops), kept while the model's lines are unchanged (#1995: a set of sheets read every level's loops twice,
 *  for the plans and again for the schedules: 6 s at 3,400 walls). Keyed by the IfcFile and its version; nobody changes a result. */
const loopMemo = new WeakMap();
export function loopsOf(ed, storey) {
  const f = ed?.api?.file?.(ed.mid) || null;
  if (!f) return storeyLoops(new ModelWriter(ed.W, ed.api, ed.mid), storey);
  let m = loopMemo.get(f);
  if (!m || m.v !== f.version) loopMemo.set(f, (m = { v: f.version, by: new Map() }));
  if (!m.by.has(storey)) m.by.set(storey, storeyLoops(new ModelWriter(ed.W, ed.api, ed.mid), storey));
  return m.by.get(storey);
}

// ---------------------------------------------------------------------------------------- 0.14 MW.563: named door and window styles
const sErr = (key) => Object.assign(new Error(key), { key });
const usersOf = (w, id) => readOpenings(w, null, readWalls(w)).filter((o) => o.style === id);
/** Every element that follows style `id` takes its settings again (one change). */
function restyle(w, id) {
  const users = usersOf(w, id), hosts = new Set();
  for (const o of users) for (const h of updateOpening(w, o.guid, { style: id }).walls) hosts.add(h);
  afterOpenings(w, [...hosts]);
  return users;
}
/** MW.697: inside another op, the elements that follow these styles take what the styles hold now (standards-file.js). */
export function restyleIn(w, styleIds) { for (const id of styleIds) restyle(w, id); }
const nameFree = (list, name, except = '') => { if (!name) throw sErr('ostyle.err.name'); if (list.some((x) => x.id !== except && x.name.toLowerCase() === name.toLowerCase())) throw sErr('ostyle.err.used'); };
/** Make a style of one door's or window's settings and put it on that element. */
export function saveOpeningStyle(guid, name) {
  return op((w) => {
    const list = readStyles(w), cur = readOpenings(w, null, readWalls(w)).find((x) => x.guid === guid);
    if (!cur || cur.library) throw sErr('ostyle.err.none');
    const nm = cleanName(name); nameFree(list, nm);
    const st = cleanStyle({ id: 'ostyle-' + val(w.guid()), name: nm, kind: cur.kind, typeKey: cur.typeKey, detail: cur.detail || {}, width: cur.width, height: cur.height, sill: cur.kind === 'window' ? cur.sill : null });
    if (!st) throw sErr('ostyle.err.none');
    writeStyles(w, [...list, st]);
    afterOpenings(w, updateOpening(w, guid, { style: st.id }).walls);
    const id = w.byGuid(guid);
    return { id, ids: [id], style: st.id };
  });
}
/** Change a style (name, type, settings, start sizes): every element that follows it takes the new settings, one undo step. */
export function editOpeningStyle(styleId, changes) {
  return op((w) => {
    const list = readStyles(w), cur = list.find((x) => x.id === styleId);
    if (!cur) throw sErr('ostyle.err.none');
    const ch = changes || {};
    const next = cleanStyle({ ...cur, ...ch, detail: ch.detail !== undefined ? { ...(cur.typeKey === (ch.typeKey ?? cur.typeKey) ? cur.detail || {} : {}), ...(ch.detail || {}) } : (cur.typeKey === (ch.typeKey ?? cur.typeKey) ? cur.detail : {}), kind: cur.kind, id: cur.id, name: ch.name !== undefined ? ch.name : cur.name });
    if (!next) throw sErr(ch.name !== undefined && !cleanName(ch.name) ? 'ostyle.err.name' : 'ostyle.err.none');
    nameFree(list, next.name, cur.id);
    writeStyles(w, list.map((x) => (x.id === cur.id ? next : x)));
    const users = restyle(w, cur.id), ids = users.map((o) => w.byGuid(o.guid)).filter(Boolean);
    return { id: ids[0] ?? null, ids, count: users.length };
  });
}
/** A copy of a style under a free name (nothing follows it yet). */
export function copyOpeningStyle(styleId) {
  return op((w) => {
    const list = readStyles(w), cur = list.find((x) => x.id === styleId);
    if (!cur) throw sErr('ostyle.err.none');
    writeStyles(w, [...list, { ...cur, id: 'ostyle-' + val(w.guid()), name: freeName(cleanName(cur.name + ' copy'), list) }]);
    return { id: null, ids: [] };
  });
}
/** Delete a style; the elements that followed it keep their settings and are free of it. */
export function deleteOpeningStyle(styleId) {
  return op((w) => {
    const list = readStyles(w);
    if (!list.some((x) => x.id === styleId)) throw sErr('ostyle.err.none');
    const users = usersOf(w, styleId);
    for (const o of users) updateOpening(w, o.guid, { style: null });
    writeStyles(w, list.filter((x) => x.id !== styleId));
    const ids = users.map((o) => w.byGuid(o.guid)).filter(Boolean);
    return { id: ids[0] ?? null, ids };
  });
}
/** Read styles from a cleaned file (parseStyleFile): a name in use is kept beside as "name (2)" ('both') or replaced ('replace'; its elements follow). */
export function importOpeningStyles(styles, onUsed = 'both') {
  return op((w) => {
    let list = readStyles(w), changed = false;
    for (const s of styles) {
      const used = list.find((x) => x.name.toLowerCase() === s.name.toLowerCase());
      if (used && onUsed === 'replace' && used.kind === s.kind) { list = list.map((x) => (x === used ? { ...s, id: used.id } : x)); changed = true; continue; }
      const st = cleanStyle({ ...s, id: 'ostyle-' + val(w.guid()), name: used ? freeName(s.name, list) : s.name });
      if (st) list.push(st);
    }
    writeStyles(w, list);
    for (const x of list) if (usersOf(w, x.id).length && changed) restyle(w, x.id);
    return { id: null, ids: [] };
  });
}

// ---------------------------------------------------------------------------------------- 0.16 MW.1140: styles for projecting windows
const pErr = (key) => Object.assign(new Error(key), { key });
const pWindows = (w) => readOpenings(w, null, readWalls(w)).filter((o) => o.kind === 'window' && !o.library);
const pNameFree = (list, name, except = '') => { if (!name) throw pErr('pstyle.err.name'); if (list.some((x) => x.id !== except && x.name.toLowerCase() === name.toLowerCase())) throw pErr('pstyle.err.used'); };
/** One window's project changed on its own (its style id set or cleared), its wall redrawn. */
const pSet = (w, o, project, hosts) => { for (const h of updateOpening(w, o.guid, { project }).walls) hosts.add(h); };
/** Make a style of one projecting window's figures and put the window on it. */
export function saveProjectingStyle(guid, name) {
  return op((w) => {
    const list = readPStyles(w), cur = pWindows(w).find((x) => x.guid === guid);
    if (!cur || !cur.project) throw pErr('pstyle.err.none');
    const nm = cleanName(name); pNameFree(list, nm);
    const st = cleanPStyle({ id: newPStyleId(list), name: nm, figures: cur.project });
    if (!st) throw pErr('pstyle.err.none');
    writePStyles(w, [...list, st]);
    const hosts = new Set(); pSet(w, cur, { ...cur.project, style: st.id }, hosts); afterOpenings(w, [...hosts]);
    const id = w.byGuid(guid);
    return { id, ids: [id], style: st.id };
  });
}
/** Put a style on a window: its figures fitted to the window (cut figures named in `cut`). */
export function applyProjectingStyle(guid, styleId) {
  return op((w) => {
    const st = readPStyles(w).find((x) => x.id === styleId), cur = pWindows(w).find((x) => x.guid === guid);
    if (!st || !cur) throw pErr('pstyle.err.none');
    const r = applyPStyle(st, cur, null);
    if (!r.project) throw pErr('model.err.proj');
    const hosts = new Set(); pSet(w, cur, r.project, hosts); afterOpenings(w, [...hosts]);
    const id = w.byGuid(guid);
    return { id, ids: [id], cut: r.cut };
  });
}
/** The style takes the figures of one window; with `also`, every other window that follows it takes them too (one that they do not fit is left as it was and named in `left`). */
export function updateProjectingStyle(styleId, guid, also) {
  return op((w) => {
    const list = readPStyles(w), st = list.find((x) => x.id === styleId), cur = pWindows(w).find((x) => x.guid === guid);
    if (!st || !cur || !cur.project) throw pErr('pstyle.err.none');
    const next = updatePStyle(st, cur.project);
    writePStyles(w, list.map((x) => (x.id === st.id ? next : x)));
    const hosts = new Set(), left = [], done = [];
    pSet(w, cur, { ...cur.project, style: st.id }, hosts);
    if (also) for (const o of pWindows(w).filter((x) => x.guid !== guid && x.project?.style === st.id)) {
      const r = applyPStyle(next, o, null);
      if (!r.project || r.cut.length) { left.push(o.name || o.mark || o.guid); continue; }
      pSet(w, o, r.project, hosts); done.push(o.guid);
    }
    afterOpenings(w, [...hosts]);
    const ids = [guid, ...done].map((g) => w.byGuid(g)).filter(Boolean);
    return { id: ids[0] ?? null, ids, left, count: done.length };
  });
}
export function renameProjectingStyle(styleId, name) {
  return op((w) => {
    const list = readPStyles(w), st = list.find((x) => x.id === styleId);
    if (!st) throw pErr('pstyle.err.none');
    const nm = cleanName(name); pNameFree(list, nm, st.id);
    writePStyles(w, list.map((x) => (x.id === st.id ? { ...x, name: nm } : x)));
    return { id: null, ids: [] };
  });
}
/** Delete a style; its windows keep their own figures and follow nothing. */
export function deleteProjectingStyle(styleId) {
  return op((w) => {
    const list = readPStyles(w);
    if (!list.some((x) => x.id === styleId)) throw pErr('pstyle.err.none');
    const hosts = new Set(), users = pWindows(w).filter((o) => o.project?.style === styleId);
    for (const o of users) pSet(w, o, { ...o.project, style: '' }, hosts);
    writePStyles(w, list.filter((x) => x.id !== styleId));
    afterOpenings(w, [...hosts]);
    const ids = users.map((o) => w.byGuid(o.guid)).filter(Boolean);
    return { id: ids[0] ?? null, ids };
  });
}

/** MW.1531: join, unjoin and switch the join order. pairs: [[GlobalId, GlobalId]]; each is one undo step. */
export const joinElementsOp = (pairs, out = null) => op((w) => { const r = addJoins(w, pairs); if (out) Object.assign(out, r); return { id: null, ids: [] }; });
/** Everything that meets any of these, joined to it. */
export const joinTouchingOp = (guids, out = null) => op((w) => {
  const pairs = touchingPairs(w, guids);
  if (!pairs.length) throw Object.assign(new Error('joins.err.none'), { key: 'joins.err.none' });
  const r = addJoins(w, pairs); if (out) Object.assign(out, r);
  return { id: null, ids: [] };
});
export const unjoinOp = (pairs) => op((w) => { removeJoins(w, pairs); return { id: null, ids: [] }; });
export const switchJoinOp = (pairs) => op((w) => { switchJoins(w, pairs); return { id: null, ids: [] }; });

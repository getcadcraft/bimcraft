/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-stack-model.js — stacked walls in the model (MW.823; the rules are wall-stack.js). No DOM.
 *
 * Written as ordinary IfcWall elements, one per step, so every program reads walls and every quantity is per wall type. Ours:
 *   CadCraft_WallStackTypes on the IfcProject: Types (JSON) — the project's stacked wall types
 *   CadCraft_WallStack on each step's wall:    Stack (one id per placed stack), Type (the stack type's id), Step (0 = lowest), Steps
 * A stack with a step missing (another program deleted a wall) is not treated as a stack: its walls are plain walls.
 *
 * keepStacks(w, before, hooks) runs inside every change (model-ops.js op): the steps follow the one that was moved, take the type
 * list's heights and types, and are deleted together. So move, drag, delete, mirror and a stack type edit need no code of their own.
 */
import { ids } from './ifc-util.js';
import { carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { readWalls, addWall, updateWall, deleteWalls, wallType, typeThickness } from './model-walls.js';
import { readOpenings, readNiches, openingType } from './model-openings.js';
import { cleanStackType, stepOffsets, stepBands, stepFor, offsetLine, joinStacks, TYPES_MAX } from './wall-stack.js';
import { t as tr } from './i18n.js';

export const TYPES_PSET = 'CadCraft_WallStackTypes';
export const STACK_PSET = 'CadCraft_WallStack';
const fail = (key, fill) => { throw Object.assign(new Error(tr(key, fill)), { key, fill }); };
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;

/** The project's stacked wall types (junk in the file is left out, never an error). */
export function readStackTypes(w) {
  const pid = projectId(w), raw = pid ? w.readPset(pid, TYPES_PSET)?.Types : null;
  if (!raw) return [];
  try {
    const doc = JSON.parse(String(raw)), seen = new Set();
    return (Array.isArray(doc?.types) ? doc.types : []).map(cleanStackType).filter((x) => x && !seen.has(x.id) && seen.add(x.id)).slice(0, TYPES_MAX);
  } catch (e) { return []; }
}
export function writeStackTypes(w, types) {
  const pid = projectId(w);
  if (!pid) fail('stack.err.project');
  if (types.length > TYPES_MAX) fail('stack.err.many');
  w.upsertPset(pid, TYPES_PSET, [['Types', 'IFCTEXT', JSON.stringify({ version: 1, types })]]);
}
/** Types that came with a paste and are not here yet (same id = kept as this project has it). `typeMap`: renamed wall types. */
export function addStackTypes(w, raw, typeMap = new Map()) {
  if (!raw.length) return;
  const have = readStackTypes(w);
  const add = raw.map(cleanStackType).filter((t) => t && !have.some((x) => x.id === t.id))
    .map((t) => ({ ...t, steps: t.steps.map((s) => ({ ...s, typeKey: typeMap.get(s.typeKey) || s.typeKey })) }));
  if (add.length) writeStackTypes(w, [...have, ...add]);
}
export function writeMark(w, wallId, { id, type, k, n }) {
  w.upsertPset(wallId, STACK_PSET, [['Stack', 'IFCIDENTIFIER', id], ['Type', 'IFCIDENTIFIER', type], ['Step', 'IFCINTEGER', k], ['Steps', 'IFCINTEGER', n]]);
}

/** What the change may have to keep: the whole stacks as they are before it. null when the project has no stacked wall types. */
export function stackSnapshot(w) {
  if (!readStackTypes(w).length) return null;
  const by = new Map();
  for (const x of readWalls(w)) {
    if (!x.stack) continue;
    if (!by.has(x.stack.id)) by.set(x.stack.id, []);
    by.get(x.stack.id)[x.stack.k] = x;
  }
  return by;
}

const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-6;
const differs = (a, b) => Math.abs((a || 0) - (b || 0)) > 1e-6;
const lineMoved = (x, p) => !near(x.a, p.a) || !near(x.b, p.b) || differs(x.bulge, p.bulge) || x.extSide !== p.extSide;

/**
 * Bring every stack into line. `before` = stackSnapshot (before the change); hooks = { afterWallMove, settle } (model-ops.js).
 */
export function keepStacks(w, before, hooks) {
  const types = readStackTypes(w);
  if (!types.length) return;
  let walls = readWalls(w);
  const groups = new Map();
  for (const x of walls) if (x.stackMark) { if (!groups.has(x.stackMark.id)) groups.set(x.stackMark.id, []); groups.get(x.stackMark.id).push(x); }
  const dead = [];
  const byGuid = new Map(walls.map((x) => [x.guid, x]));
  // a step of a whole stack was deleted: the whole stack goes
  for (const [id, was] of before || []) {
    const gone = was.filter((p) => !byGuid.has(p.guid));
    if (!gone.length) continue;
    for (const p of was) if (byGuid.has(p.guid)) dead.push(p.guid);
    groups.delete(id);
  }
  const plans = [];
  for (const [id, list] of groups) {
    const mark = list[0].stackMark, type = types.find((t) => t.id === mark.type);
    if (!type) continue;
    const pending = list.length === 1 && mark.n === 0;
    const prev = before?.get(id) || null;
    const have = [];
    for (const x of list) have[x.stackMark.k] = x;
    const whole = pending || (mark.n > 1 && list.length === mark.n && have.length === mark.n && have.every(Boolean) && list.every((x) => x.storey === list[0].storey));
    if (!whole) continue;   // a broken mark: plain walls
    const n = type.steps.length;
    const thick = type.steps.map((s) => { const T = wallType(s.typeKey, w); if (!T) fail('stack.err.walltype', { name: type.name }); return typeThickness(T); });
    let drv = have[0], offsetBase = have[0].baseOffset;
    const top = have[have.length - 1];
    let topSpec = { topLevel: top.topLevel, topOffset: top.topOffset, height: top.fixedHeight };
    const span = () => (top.baseOffset + top.height) - have[0].baseOffset;
    let total = pending ? have[0].height : span();
    if (prev && !pending) {
      for (let k = 0; k < prev.length; k++) {
        const x = have[k], p = prev[k];
        if (!x || !p) continue;
        if (x.typeKey !== p.typeKey) fail('stack.err.type', { name: type.name });
        if (x.ts) fail('stack.err.taper');
        if (k < prev.length - 1 && (differs(x.fixedHeight, p.fixedHeight) || x.topLevel !== p.topLevel || differs(x.topOffset, p.topOffset))) fail('stack.err.height', { name: type.name });
      }
      const moved = prev.map((p, k) => k).filter((k) => have[k] && lineMoved(have[k], prev[k]) && Math.abs(have[k].t - prev[k].t) < 0.5);
      if (moved.length) drv = have[moved.includes(0) ? 0 : moved[0]];
      const lifted = prev.map((p, k) => k).filter((k) => have[k] && differs(have[k].baseOffset, prev[k].baseOffset));
      const oldBase = prev[0].baseOffset, oldTop = prev[prev.length - 1];
      offsetBase = lifted.length ? oldBase + (have[lifted[0]].baseOffset - prev[lifted[0]].baseOffset) : oldBase;
      const topEdited = top === have[prev.length - 1] && (differs(top.fixedHeight, oldTop.fixedHeight) && !top.topLevel || top.topLevel !== oldTop.topLevel || differs(top.topOffset, oldTop.topOffset));
      if (topEdited && type.steps[n - 1].height !== null) fail('stack.err.height', { name: type.name });
      const cum = prev.length > 1 ? oldTop.baseOffset - oldBase : 0;   // what stood under the top step
      // a new top: the stack is as tall as the level it goes up to says, or as the lower steps plus the typed height
      if (topEdited) total = top.topLevel ? (top.baseOffset + top.height) - offsetBase : cum + top.fixedHeight;
      else total = top.topLevel ? (top.baseOffset + top.height) - offsetBase : (oldTop.baseOffset + oldTop.height) - oldBase;
    }
    // the stack's line: the lowest step's, or worked back from the step that was moved
    const extSide = drv.extSide;
    const offs = stepOffsets(type.align, thick, extSide);
    const drvK = pending ? 0 : drv.stackMark.k;
    const drvThick = stepOffsets(type.align, have.map((x) => x.t), extSide);
    const base = drvK ? offsetLine(drv.a, drv.b, drv.bulge, -(drvThick[drvK] || 0)) : { a: drv.a, b: drv.b };
    const bulge = drv.bulge || 0;
    const bands = stepBands(type.steps, { offset: offsetBase, total });
    if (!bands) fail('stack.err.short', { name: type.name });
    plans.push({ id, type, have, thick, extSide, bulge, bands, topSpec, storey: have[0].storey, justification: have[0].justification,
      base: { a: base.a, b: base.b, t: thick[0], bulge }, lines: offs.map((o) => offsetLine(base.a, base.b, bulge, o)) });
  }
  joinStacks(plans);
  walls = readWalls(w);
  const ops0 = readOpenings(w, null, walls), niches = readNiches(w, null, walls);
  const changed = new Set(), storeys = new Set();
  if (dead.length) for (const s of deleteWalls(w, dead).storeys) storeys.add(s);
  const marked = [];
  for (const P of plans) {
    const n = P.type.steps.length, extra = P.have.slice(n);
    if (extra.length) {
      if (extra.some((x) => ops0.some((o) => o.wallGuid === x.guid) || niches.some((o) => o.wallGuid === x.guid))) fail('stack.err.opens', { name: P.type.name });
      deleteWalls(w, extra.map((x) => x.guid));
      storeys.add(P.storey);
    }
    for (let k = 0; k < n; k++) {
      const s = P.type.steps[k], band = P.bands[k], line = P.lines[k], isTop = k === n - 1;
      const follow = isTop && s.height === null && P.topSpec.topLevel;
      const just = k === 0 ? P.justification : P.type.align;
      let x = P.have[k];
      if (!x) {
        const r = addWall(w, { storey: P.storey, a: line.a, b: line.b, bulge: P.bulge, typeKey: s.typeKey, baseOffset: band.baseOffset,
          topLevel: follow ? P.topSpec.topLevel : '', topOffset: follow ? P.topSpec.topOffset : 0, height: band.height, extSide: P.extSide, justification: just });
        const from = P.have.find(Boolean);
        if (from) carryObjectUnits(w, [[from.guid, r.guid]]);   // MU.3: a new course keeps the wall's units
        marked.push([r.id, { id: P.id, type: P.type.id, k, n }]);
        changed.add(r.guid); storeys.add(P.storey);
        continue;
      }
      const ch = {};
      if (x.typeKey !== s.typeKey) ch.typeKey = s.typeKey;
      if (!near(x.a, line.a) || !near(x.b, line.b) || ch.typeKey) { ch.a = line.a; ch.b = line.b; }
      if (differs(x.bulge, P.bulge)) ch.bulge = P.bulge;
      if (x.extSide !== P.extSide) ch.extSide = P.extSide;
      if (x.justification !== just) ch.justification = just;
      if (differs(x.baseOffset, band.baseOffset)) ch.baseOffset = band.baseOffset;
      if (follow) {
        if (x.topLevel !== P.topSpec.topLevel) ch.topLevel = P.topSpec.topLevel;
        if (differs(x.topOffset, P.topSpec.topOffset)) ch.topOffset = P.topSpec.topOffset;
      } else if (x.topLevel || differs(x.fixedHeight, band.height)) ch.height = band.height;
      if (Object.keys(ch).length) {
        // the location line is set from the plan's own numbers: no shift of the centre line when the type or side changes
        if ((ch.justification || ch.extSide || ch.typeKey) && !ch.a) { ch.a = line.a; ch.b = line.b; }
        updateWall(w, x.guid, ch, { carryJoined: false });
        changed.add(x.guid); storeys.add(P.storey);
      }
      if (x.stackMark.n !== n || x.stackMark.id !== P.id) marked.push([x.id, { id: P.id, type: P.type.id, k, n }]);
    }
  }
  for (const [wallId, m] of marked) writeMark(w, wallId, m);
  if (changed.size) hooks.afterWallMove(w, walls, ops0, [...changed].filter((g) => walls.some((x) => x.guid === g)), false);
  if (changed.size || dead.length || marked.length) hooks.settle(w, storeys, [...changed]);
  // no door, window or niche across a joint
  const now = readWalls(w), holes = [...readOpenings(w, null, now), ...readNiches(w, null, now)];
  for (const P of plans) {
    for (const x of now) {
      if (x.stack?.id !== P.id) continue;
      for (const o of holes) {
        if (o.wallGuid !== x.guid) continue;
        const z = o.kind === 'door' && x.stack.k === 0 ? x.baseOffset : o.sill || 0;   // sills are measured from the level
        if (z < x.baseOffset - 0.5 || z + o.height > x.baseOffset + x.height + 0.5) fail('stack.err.joint');
      }
    }
  }
}

/**
 * A door or window asked for on a step of a stack goes into the step that holds it, at the same place along the wall. A sill is
 * measured from the level (model-openings.js), a door stands on the stack's base. → the spec to add, or throws stack.err.joint.
 * A plain wall: the spec unchanged.
 */
export function stackHost(w, spec) {
  const walls = readWalls(w), x = walls.find((y) => y.guid === spec.wall);
  if (!x?.stack) return spec;
  const steps = walls.filter((y) => y.stack?.id === x.stack.id).sort((p, q) => p.stack.k - q.stack.k);
  const kind = openingType(spec.typeKey)?.kind, type = openingType(spec.typeKey);
  const base = steps[0].baseOffset, sill = kind === 'door' ? base : Number.isFinite(spec.sill) ? spec.sill : type?.sill || 0;
  const hit = stepFor(steps.map((y) => y.height), sill - base, spec.height > 0 ? spec.height : type?.height || 0);
  if (!hit) fail('stack.err.joint');
  const to = steps[hit.k];
  if (to.guid === x.guid) return spec;
  const u = [(x.b[0] - x.a[0]) / x.len, (x.b[1] - x.a[1]) / x.len], v = [(to.b[0] - to.a[0]) / to.len, (to.b[1] - to.a[1]) / to.len];
  const at = Number.isFinite(spec.offset) ? spec.offset : (x.len - (spec.width || type?.width || 0)) / 2;
  const p = [x.a[0] + u[0] * at, x.a[1] + u[1] * at];
  const offset = x.bulge ? at : (p[0] - to.a[0]) * v[0] + (p[1] - to.a[1]) * v[1];
  return { ...spec, wall: to.guid, offset };
}
/** A door or window already placed, moved or resized: on a stack it goes to the step that holds it. → the changes to make. */
export function stackMoveOpening(w, opening, changes) {
  const walls = readWalls(w), o = readOpenings(w, null, walls).find((q) => q.guid === opening);
  if (!o) return changes;
  const to = walls.find((y) => y.guid === (changes.wall || o.wallGuid));
  if (!to?.stack) return changes;
  const s = stackHost(w, { wall: to.guid, typeKey: changes.typeKey || o.typeKey, sill: changes.sill ?? o.sill, height: changes.height ?? o.height, width: changes.width ?? o.width, offset: changes.offset ?? o.offset });
  return s.wall === to.guid ? changes : { ...changes, wall: s.wall, offset: s.offset, sill: changes.sill ?? o.sill };
}

// ---------------------------------------------------------------------------------------------- the changes of their own (wrapped by op, wall-stack-ui.js)
/** Mark walls just drawn as the lowest step of a new stack each; keepStacks then builds the steps above. */
export function markStacksIn(w, guids, typeId) {
  if (!readStackTypes(w).some((t) => t.id === typeId)) fail('stack.err.notype');
  for (const g of guids) { const id = w.byGuid(g); if (id) writeMark(w, id, { id: g, type: typeId, k: 0, n: 0 }); }
}
/** Add or change a type (new: give it an id). Every placed stack of it follows (keepStacks). */
export function saveStackTypeIn(w, input) {
  const type = cleanStackType(input);
  if (!type) fail('stack.err.bad');
  for (const s of type.steps) if (!wallType(s.typeKey, w)) fail('stack.err.walltype', { name: type.name });
  const list = readStackTypes(w);
  if (list.some((x) => x.id !== type.id && x.name.toLowerCase() === type.name.toLowerCase())) fail('stack.err.name');
  writeStackTypes(w, list.some((x) => x.id === type.id) ? list.map((x) => (x.id === type.id ? type : x)) : [...list, type]);
}
export function deleteStackTypeIn(w, id) {
  if (readWalls(w).some((x) => x.stack?.type === id)) fail('stack.err.used');
  writeStackTypes(w, readStackTypes(w).filter((t) => t.id !== id));
}
/** The steps of the stacks the walls named belong to. */
const stepsOf = (walls, guids) => { const ids = new Set(walls.filter((x) => guids.includes(x.guid) && x.stack).map((x) => x.stack.id)); return walls.filter((x) => x.stack && ids.has(x.stack.id)); };
/** Unstack: the walls stay as they are, as plain walls. → the storeys touched */
export function unstackIn(w, guids) {
  const list = stepsOf(readWalls(w), guids);
  if (!list.length) fail('stack.err.none');
  for (const x of list) writeMark(w, x.id, { id: '', type: '', k: 0, n: 0 });
  return { storeys: new Set(list.map((x) => x.storey)), ids: list.map((x) => x.id) };
}
/** Placed stacks take another stack type (keepStacks lays them out). */
export function retypeStackIn(w, guids, typeId) {
  if (!readStackTypes(w).some((t) => t.id === typeId)) fail('stack.err.notype');
  const list = stepsOf(readWalls(w), guids);
  if (!list.length) fail('stack.err.none');
  for (const x of list) writeMark(w, x.id, { ...x.stack, type: typeId });
  return { ids: list.map((x) => x.id) };
}

/** Every wall of the stacks the picked walls belong to (the picked ones included, in order). */
export function wholeStackGuids(walls, guids) {
  const stacks = new Set(walls.filter((x) => guids.includes(x.guid) && x.stack).map((x) => x.stack.id));
  if (!stacks.size) return guids;
  return [...guids, ...walls.filter((x) => x.stack && stacks.has(x.stack.id) && !guids.includes(x.guid)).map((x) => x.guid)];
}
/** Copies of walls keep their stack when every step was copied: `pairs` = Map(source GlobalId → copy GlobalId). */
export function carryStacks(w, walls, pairs) {
  const by = new Map();
  for (const x of walls) if (x.stack && pairs.has(x.guid)) { if (!by.has(x.stack.id)) by.set(x.stack.id, []); by.get(x.stack.id).push(x); }
  for (const list of by.values()) {
    const n = list[0].stack.n;
    if (list.length !== n) continue;
    const id = pairs.get(list.find((x) => x.stack.k === 0).guid);
    for (const x of list) writeMark(w, w.byGuid(pairs.get(x.guid)), { id, type: x.stack.type, k: x.stack.k, n });
  }
}

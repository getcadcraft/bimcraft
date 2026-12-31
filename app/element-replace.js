/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-replace.js: Replace (0.16 FX.1326, request s-2962: "I wanted to turn a door already placed into a window and found no way of
 * doing that"). DOM-free; `node bin/test-bimcraft.mjs --replace` runs it on a real model in Node.
 *
 *   targetSize(old, wall, kind, type) → { offset, width, height, sill }   what an opening becomes (pure; the dialog shows it before)
 *   replaceOpenings(guids, { kind: 'door' | 'window' | 'opening', typeKey, sizeName })   op: doors and windows become another type, a door of a
 *       window, a window of a door, or a plain wall opening: all of them ONE undo step (many at once). sizeName({ Width, Height }) names a
 *       size the file does not have yet, in the units the person works in (without it: whole mm); a size it has keeps its name
 *   replaceFurniture(guids, familyKey)   op: furniture pieces become another starter furniture family, same place, rotation, level
 *   replaceTypes(w, kind) → [{ key, name, kind, width, height, sill }]   what a door / window can become (starter types + the file's families)
 *
 * The rules (also written in help/replace-and-change.md):
 *   - the host wall stays; the CENTER stays when the width changes (moved only as far as the wall's ends and the walls joined there
 *     need: model-openings.js clearOffset, else model.err.clearrun);
 *   - the width and height stay when the new type allows them: a type allows 40 % to 250 % of its own default; otherwise the type's own
 *     size is used (a 900 mm door replaced by a garage door becomes 4877 mm wide);
 *   - door → window: height = the smaller of the old height and the window's default, sill = the window's default sill (900 mm when it
 *     has none), moved down so the head stays under the wall top;
 *   - window → door: sill = the wall's base, height = the door's default, kept under the wall top;
 *   - the hinge side and the face a door swings to are kept between doors (and between windows);
 *   - a head, reveal, lintel, style or detail the old element carried and the new kind has no use for goes with the old element: the new
 *     one is written fresh, as elementsToOpenings does it;
 *   - a refusal is thrown as a model.err.* key and nothing is changed: model.err.nofit (too wide for the wall), model.err.replaceoverlap
 *     (it would stand in a neighbor opening), model.err.opentype, model.err.noopening.
 * Redo: the GlobalIds of the new elements are made once (`fresh ||=`, as openingToElement does) and handed out again.
 */
import { op } from './model-ops.js';
import { readWalls, regenWalls } from './model-walls.js';
import { readOpenings, addOpening, deleteOpenings, keepClear, DOOR_TYPES, WINDOW_TYPES, openingType, openingTypeName } from './model-openings.js';
import { readWallOpenings, putOpening } from './wall-shape.js';
import { syncResidential } from './res-follow.js';
import { familyFor, forgetFamilyIndex } from './family-model.js';
import { openingFamilies, readFamilyElements, placeInto, elementPorts, familyWriter } from './family-ops.js';
import { STARTER_FURNITURE } from './family-starters.js';
import { val } from './ifc-util.js';
import { objectUnits, carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object

const fail = (key, fill = {}) => { throw Object.assign(new Error(key), { key, fill }); };
const KINDS = ['door', 'window', 'opening'];
export const ALLOW = [0.4, 2.5];   // a type allows this share of its own default size
const allows = (def, v) => v >= def * ALLOW[0] - 0.5 && v <= def * ALLOW[1] + 0.5;

/** The type a key names: a starter type, or a wall-hosted family of the kind (its base type). → { type, family } | null */
export function resolveType(w, kind, key) {
  const t = key ? openingType(key) : (kind === 'window' ? WINDOW_TYPES : DOOR_TYPES)[0];
  if (t && !t.roof) return t.kind === kind ? { type: t, family: '' } : null;
  const fam = w && key ? familyFor(w, key) : null;
  const base = fam && fam.host === 'wall' ? openingType(fam.base) : null;
  return base && base.kind === kind && !base.roof ? { type: base, family: key } : null;
}

/**
 * What an opening becomes. `old` = { kind: 'door' | 'window' | 'opening', offset, width, height, sill }; `wall` = { len, height, baseOffset };
 * `kind` the new kind, `type` its type (null for a plain opening). Pure. Throws model.err.nofit when it is wider than the wall.
 */
export function targetSize(old, wall, kind, type) {
  const base = wall.baseOffset || 0, center = old.offset + old.width / 2;
  let width = old.width, height = old.height, sill = Math.max(old.sill, base);
  if (kind !== 'opening') {
    width = allows(type.width, old.width) ? old.width : type.width;
    if (kind === 'door') {
      sill = base;
      height = old.kind === 'window' ? type.height : allows(type.height, old.height) ? old.height : type.height;
    } else if (old.kind === 'door') {
      height = Math.min(old.height, type.height);
      sill = Number.isFinite(type.sill) ? type.sill : 900;
    } else {
      const keep = allows(type.height, old.height);
      height = keep ? old.height : type.height;
      sill = keep ? old.sill : (Number.isFinite(type.sill) ? type.sill : 900);
    }
  }
  const room = wall.height;   // from the wall's base up
  if (height > room) height = room;
  if (kind !== 'door' && sill - base + height > room + 0.5) sill = Math.max(base, base + room - height);
  if (width > wall.len + 0.5) fail('model.err.nofit');
  const offset = Math.max(0, Math.min(wall.len - width, center - width / 2));
  return { offset, width, height, sill };
}

/** The types a door or window can be replaced by: starters first, then the file's own families of the kind. */
export function replaceTypes(w, kind) {
  const list = kind === 'window' ? WINDOW_TYPES : DOOR_TYPES;
  const out = list.map((x) => ({ key: x.key, name: openingTypeName(x), kind, width: x.width, height: x.height, sill: kind === 'door' ? 0 : x.sill, starter: true }));
  if (!w) return out;
  for (const f of openingFamilies(w, kind)) {
    if (f.starter) continue;
    const r = resolveType(w, kind, f.key);
    if (r) out.push({ key: f.key, name: f.name, kind, width: r.type.width, height: r.type.height, sill: kind === 'door' ? 0 : r.type.sill, starter: false });
  }
  return out;
}

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 1;

/**
 * Doors / windows (by GlobalId) become `kind` of `typeKey`. ONE undo step. → { id, ids, made, replaced: [{ from, to, kind, typeKey, name,
 * width, height, sill }] }.
 */
export function replaceOpenings(guids, { kind, typeKey = null, sizeName = null } = {}) {
  const list = [...new Set(guids || [])];
  let fresh = null;
  return op((w) => {
    if (!KINDS.includes(kind)) fail('model.err.opentype');
    const walls = readWalls(w), all = readOpenings(w, null, walls), mine = all.filter((o) => list.includes(o.guid));
    if (!mine.length) fail('model.err.noopening');
    const res = kind === 'opening' ? { type: null, family: '' } : resolveType(w, kind, typeKey);
    if (!res) fail('model.err.opentype');
    // what each becomes, and whether it can stand there: nothing is written before every one is checked
    const plan = mine.map((o) => {
      const wall = walls.find((x) => x.id === o.wall), to = targetSize(o, wall, kind, res.type);
      to.offset = keepClear(walls, wall, to, { was: o, slide: true });
      return { o, wall, to };
    });
    const others = [...all.filter((o) => !list.includes(o.guid)), ...readWallOpenings(w, walls)];
    plan.forEach((p, i) => {
      const hit = (q) => q.wall === p.wall.id && overlap(p.to.offset, p.to.offset + p.to.width, q.offset, q.offset + q.width) && overlap(p.to.sill, p.to.sill + p.to.height, q.sill, q.sill + q.height);
      if (others.some(hit) || plan.some((q, j) => j > i && q.wall.id === p.wall.id && hit({ wall: q.wall.id, ...q.to }))) fail('model.err.replaceoverlap');
    });
    const units = objectUnits(w).byGuid;   // MU.3: read before the old ones go
    deleteOpenings(w, mine.map((o) => o.guid));
    fresh ||= mine.map(() => ({ guid: val(w.guid()), openingGuid: val(w.guid()) }));
    const made = new Map(), ids = [], replaced = [];
    plan.forEach(({ o, wall, to }, i) => {
      let r;
      if (kind === 'opening') {
        const id = putOpening(w, wall, to, fresh[i].guid);
        r = { id, guid: fresh[i].guid };
      } else {
        const same = o.kind === kind;
        r = addOpening(w, {
          wall: wall.guid, typeKey: res.type.key, family: res.family, offset: to.offset, width: to.width, height: to.height, sill: to.sill,
          hand: same ? o.hand : 'a', face: o.face, guid: fresh[i].guid, openingGuid: fresh[i].openingGuid,
          sizeName: fresh[i].sizeName ??= sizeName?.({ Width: to.width, Height: to.height }) || null,   // kept for Redo, as the GlobalIds are
          ...(same ? { detail: o.detail, style: o.style } : {}),
        });
      }
      carryObjectUnits(w, [[o.guid, r.guid]], units);
      made.set(r.guid, r.id); ids.push(r.id);
      replaced.push({ from: o.guid, to: r.guid, kind, typeKey: res.type?.key || '', name: res.type ? (res.family ? familyFor(w, res.family)?.name : openingTypeName(res.type)) || res.type.key : '', ...to, wasKind: o.kind });
    });
    for (const st of new Set(plan.map((p) => p.wall.storey))) { regenWalls(w, st, plan.filter((p) => p.wall.storey === st).map((p) => p.wall.guid)); syncResidential(w, st); }
    return { id: ids[0] ?? null, ids, made, replaced };
  });
}

/** The starter furniture families a piece can become (the dialog's list). */
export const FURNITURE_FAMILIES = STARTER_FURNITURE;

/** Furniture pieces (by GlobalId) become another starter furniture family, at the same place, rotation, height and level. ONE undo step. */
export function replaceFurniture(guids, familyKey) {
  const list = [...new Set(guids || [])];
  const keep = list.map(() => ({ guid: null }));   // the new pieces' GlobalIds, made once and handed out again on Redo
  return op((w) => {
    familyWriter(w);
    if (!STARTER_FURNITURE.includes(familyKey)) fail('model.err.opentype');
    const els = readFamilyElements(w), mine = list.map((g) => els.find((e) => e.guid === g)).filter(Boolean);
    if (!mine.length) fail('fam.err.noelement');
    const specs = mine.map((e) => ({ e, storey: val(w.api.GetLine(w.mid, e.storey, false)?.GlobalId) }));
    if (specs.some((s) => !s.storey)) fail('model.err.nolevel');
    const units = objectUnits(w).byGuid;   // MU.3: read before the old ones go
    w.dropProduct(mine.flatMap((e) => [e.id, ...elementPorts(w, e.id)]));
    forgetFamilyIndex(w);
    const ids = [], made = new Map(), replaced = [];
    specs.forEach(({ e, storey }, i) => {
      const k = keep[list.indexOf(e.guid)] || keep[i];
      const r = placeInto(w, { storey, family: familyKey, x: e.x, y: e.y, rot: e.rot }, k);
      if (Math.abs(e.z) > 0.5) { const l = w.api.GetLine(w.mid, r.id, false); w.movePlacement(l.ObjectPlacement.value, e.x, e.y, e.z, e.rot); }
      for (const [g, id] of r.made) made.set(g, id);
      ids.push(r.id);
      replaced.push({ from: e.guid, to: val(w.api.GetLine(w.mid, r.id, false).GlobalId), family: familyKey, was: e.family, x: e.x, y: e.y, rot: e.rot });
      carryObjectUnits(w, [[e.guid, replaced.at(-1).to]], units);
    });
    return { id: ids[0] ?? null, ids, made, replaced };
  });
}

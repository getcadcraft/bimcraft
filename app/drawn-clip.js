/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawn-clip.js — drawn walls, doors, windows, floors, ceilings, columns, beams, stairs, ramps, railings and roofs copied out of one model and made again in
 * this one or another (MW.813). No DOM: node bin/test-bimcraft.mjs --matchcopy runs it; element-paste-ui.js is the page's side,
 * clipboard.js (drawnClip, validateDrawn) keeps and checks the clip, element-specs.js makes the elements.
 *
 *   collectDrawn(w, { walls, openings, columns, beams, floors, ceilings (GlobalIds) }) → data for drawnClip (null: nothing)
 *     data: the specs, each with `lv` (which of data.levels it was on) and `up`; data.levels [{ name, elevation, step (levels
 *     above the lowest copied one) }]; the type pack of their types and materials; custom door and window families; their styles.
 *     A wall takes its doors, windows, niches and wall openings, picked or not.
 *   pasteDrawn(data, { mode: 'place' | 'levels', levels (level GlobalIds), sameModel }) → op (one undo step)
 *     'place': each on the level of the same name, else the nearest elevation (result.used says which).
 *     'levels': the lowest copied level lands on each chosen level, the others the same number of levels above it.
 *     Plan positions are kept. In the model they came from, onto a level where the originals still stand, the copies go beside
 *     them (their width plus BESIDE_GAP along X) and result.beside says so.
 *     A type, family or style this model already has under that name is kept; one that differs is named in result.kept.
 *     result: { perLevel, used [{ from, to }], kept [names], skipped [{ level, kind, … why }], above [level names], library
 *               (Library doors and windows left out), keptHeight, beside }. Nothing made: throws drawnclip.err.nothing with it.
 *
 * Stairs, ramps, free railings and roofs (MW.1064) are carried as settings, not as the lines written: the kind's own maker writes them
 * again (a stair its railings and well). A stair or ramp follows the level above as walls do, else keeps its own height. A roof is
 * made over the walls of its level, which must be in the same paste or already stand there, else it is skipped ("nowalls").
 * Not carried: rooms (found from the walls), tags, dimensions; a wall's attachment to something that is not copied with it.
 */
import { op } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readWalls, wallType, typeName, WALL_TYPES, wallShapeHooks } from './model-walls.js';
import { carryHosts } from './wall-host.js';   // MW.1653
import { wholeStackGuids, carryStacks, readStackTypes, addStackTypes } from './wall-stack-model.js';   // MW.823
import { readOpenings, readNiches, libraryOf } from './model-openings.js';
import { readDerived } from './model-slabs.js';
import { readColumns } from './model-columns.js';
import { readStairs, stairHeight } from './res-stair.js';
import { readRamps } from './model-ramps.js';
import { readRailings } from './res-railing.js';
import { readBeams } from './model-beams.js';
import { makeElements, levelsUp } from './element-specs.js';
import { readAssemblies, assemblyKind } from './wall-assemblies.js';
import { elementType, elementTypes } from './element-types.js';
import { makeTypePack, readTypePack, importTypesInto } from './type-pack.js';
import { readTypeValues, listTypeValues, typeValueId } from './type-values.js';
import { familyFile, importRecipeInto, readPointElements } from './family-ops.js';
import { familyIndex, readFamily } from './family-model.js';
import { STARTER_KEYS } from './family-starters.js';
import { readStyles, writeStyles, cleanStyle, freeName } from './opening-styles.js';
import { val } from './ifc-util.js';
import { objectUnits, carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object

export const BESIDE_GAP = 100;   // mm, as clipboard.js GAP_MM

const only = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const WALL = ['guid', 'a', 'b', 'typeKey', 'baseOffset', 'topOffset', 'height', 'extSide', 'bulge', 'justification', 'ts', 'te', 'fix', 'half', 'shape', 'stack', 'hostTie'];
const OPENING = ['guid', 'wallGuid', 'kind', 'typeKey', 'family', 'values', 'instance', 'sizeName', 'offset', 'width', 'height', 'sill', 'hand', 'face', 'detail', 'style', 'shade', 'project'];
const NICHE = ['wallGuid', 'offset', 'width', 'height', 'sill', 'depth', 'face'];
const COLUMN = ['guid', 'at', 'shape', 'profileId', 'width', 'depth', 'angle', 'topLevel', 'topOffset', 'height', 'h', 'baseOffset', 'onGround', 'section', 'material'];
const BEAM = ['guid', 'a', 'b', 'bulge', 'shape', 'profileId', 'width', 'depth', 'section', 'material', 'topLevel', 'topOffset', 'height', 'top', 'cutA', 'cutB', 'endRise'];
const FLOOR = ['guid', 'seed', 'mode', 'kind', 'thickness', 'offset', 'typeKey', 'frame'];
const CEILING = ['guid', 'seed', 'mode', 'height', 'thickness', 'typeKey', 'points', 'pattern', 'gridU', 'gridV', 'gridX', 'gridY', 'gridAngle', 'ceilingKind', 'filmWidth', 'shrink', 'barLength', 'drop', 'direction'];
const STAIR = ['guid', 'kind', 'turn', 'start', 'angle', 'width', 'riserMax', 'tread', 'split', 'gap', 'railings', 'railHeight', 'well', 'fixedHeight', 'top', 'rise', 'post', 'through', 'end', 'land', 'built', 'plate', 'wallSide', 'embed', 'sdepth', 'open', 'uturn', 'showOn', 'showAs', 'groundFoot', 'levelStart'];
const RAMP = ['guid', 'start', 'angle', 'width', 'rise', 'riseUsed', 'mode', 'slope', 'shape', 'radius', 'dir', 'sweep', 'length', 'thickness', 'maxRise', 'landing', 'kind', 'ruleSet', 'own', 'driveMax', 'easing', 'cut', 'headroom'];
const RAILING = ['guid', 'points', 'height', 'base', 'kind', 'profileId', 'spec'];
const ROOF = ['guid', 'seed', 'points', 'pitch', 'overhang', 'thickness', 'gables', 'typeKey', 'edges', 'rake', 'plate', 'fascia', 'soffit', 'shape', 'gutters', 'glazing'];
const WALLOPENING = ['guid', 'wallGuid', 'offset', 'width', 'height', 'sill', 'head', 'reveal', 'lintel'];

export function collectDrawn(w, picks) {
  const s = { walls: [], openings: [], columns: [], beams: [], floors: [], ceilings: [], stairs: [], ramps: [], railings: [], roofs: [], placed: [], ...picks };
  const levels = readLevels(w), allWalls = readWalls(w), allOpenings = readOpenings(w, null, allWalls), D = readDerived(w);
  const whole = wholeStackGuids(allWalls, s.walls);   // MW.823: a stacked wall is copied whole
  const walls = allWalls.filter((x) => whole.includes(x.guid));
  const wallSet = new Set(walls.map((x) => x.guid));
  const hosted = allOpenings.filter((o) => wallSet.has(o.wallGuid));
  const loose = allOpenings.filter((o) => s.openings.includes(o.guid) && !wallSet.has(o.wallGuid));
  const niches = readNiches(w, null, allWalls).filter((n) => !n.foreign && wallSet.has(n.wallGuid));
  const columns = readColumns(w).filter((x) => s.columns.includes(x.guid));
  const beams = readBeams(w).filter((x) => s.beams.includes(x.guid));
  const floors = D.floors.filter((x) => s.floors.includes(x.guid));
  const ceilings = D.ceilings.filter((x) => s.ceilings.includes(x.guid));
  const stairs = readStairs(w).filter((x) => s.stairs.includes(x.guid)).map((x) => ({ ...x, height: stairHeight(w, x, levels).height + (x.baseOffset || 0), topNext: x.top !== 'rise' && !x.topLevel && levels.findIndex((l) => l.id === x.storey) + 1 < levels.length }));
  const ramps = readRamps(w).filter((x) => s.ramps.includes(x.guid));
  const railings = readRailings(w).filter((x) => s.railings.includes(x.guid));
  // a roof stands on its walls' level: that is the level it is copied with (its own storey is the one above)
  const roofs = D.roofs.filter((x) => s.roofs.includes(x.guid)).map((x) => ({ ...x, storey: levels.find((l) => l.guid === x.walls)?.id ?? null }));
  const placed = s.placed.length ? readPointElements(w).filter((x) => s.placed.includes(x.guid)) : [];   // MW.1657
  const used = [...new Set([...placed, ...walls, ...hosted, ...loose, ...columns, ...beams, ...floors, ...ceilings, ...stairs, ...ramps, ...railings, ...roofs].map((x) => x.storey))]
    .map((id) => levels.findIndex((l) => l.id === id)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (!used.length) return null;
  const lv = (x) => used.indexOf(levels.findIndex((l) => l.id === x.storey));
  const rows = (list, keys, more = () => ({})) => list.filter((x) => lv(x) >= 0).map((x) => ({ ...only(x, keys), lv: lv(x), ...more(x) }));
  const up = (x) => ({ up: levelsUp(levels, x) });
  const opening = (o) => ({ ...(o.library ? { library: true, typeId: o.typeId } : {}) });
  const hooks = wallShapeHooks();
  const wallOpenings = hooks?.openings && walls.length ? hooks.openings(w, walls).filter((o) => wallSet.has(o.wallGuid)) : [];
  const data = {
    levels: used.map((i) => ({ name: levels[i].name.slice(0, 200), elevation: levels[i].elevation, step: i - used[0] })),
    walls: rows(walls, WALL, (x) => ({ ...up(x), joinOff: { a: !!x.joinOff?.a, b: !!x.joinOff?.b } })),
    hosted: rows(hosted, OPENING, opening),
    loose: rows(loose, OPENING, (o) => { const h = allWalls.find((x) => x.guid === o.wallGuid); return { ...opening(o), hostLine: { guid: h.guid, a: h.a, b: h.b, t: h.t, bulge: h.bulge || 0 } }; }),
    niches: niches.map((n) => ({ ...only(n, NICHE), lv: lv(walls.find((x) => x.guid === n.wallGuid)) })),
    columns: rows(columns, COLUMN, up), beams: rows(beams, BEAM, up), floors: rows(floors, FLOOR), ceilings: rows(ceilings, CEILING),
    wallOpenings: wallOpenings.map((o) => ({ ...only(o, WALLOPENING), ...(o.lintel ? { lintel: { ...o.lintel, guid: '' } } : {}), lv: lv(o) })),
    stairs: rows(stairs, STAIR, (x) => ({ height: x.height, up: x.top === 'rise' ? 0 : x.topLevel ? levelsUp(levels, x) : x.topNext ? 1 : 0 })),
    ramps: rows(ramps, RAMP, (x) => ({ up: levelsUp(levels, x) })), railings: rows(railings, RAILING), roofs: rows(roofs, ROOF),
    placed: rows(placed, ['guid', 'family', 'values', 'instance', 'points', 'rot', 'flip']),
    pack: null, families: [], styles: [],
    stacks: readStackTypes(w).filter((t) => walls.some((x) => x.stack?.type === t.id)),   // MW.823
  };
  // their types: the project's own wall types, and every floor and ceiling type (a starter may have been changed); a starter wall type is in every model
  const own = new Set(readAssemblies(w).map((x) => x.key));
  const keys = [...new Set([...walls.map((x) => x.typeKey).filter((k) => own.has(k)),
    ...[...floors, ...ceilings, ...roofs].map((x) => x.typeKey).filter((k) => k && elementType(assemblyKind(k), k, w))])];
  const openings = [...hosted, ...loose];
  const wanted = new Set(openings.flatMap((o) => [typeValueId(o.kind, o.typeKey), typeValueId(o.kind, o.family)]));
  const values = listTypeValues(readTypeValues(w)).map((v) => typeValueId(v.kind, v.key)).filter((id) => wanted.has(id));
  if (keys.length || values.length) data.pack = makeTypePack(w, { keys, values });
  for (const key of new Set(openings.filter((o) => !o.library && o.family && !STARTER_KEYS.includes(o.family)).map((o) => o.family))) {
    const f = familyFile(w, key);
    if (f) data.families.push(f);
  }
  for (const key of new Set(placed.map((x) => x.family))) { const f = familyFile(w, key); if (f && !data.families.some((q) => q.key === f.key)) data.families.push(f); }
  const styleIds = new Set(openings.map((o) => o.style).filter(Boolean));
  if (styleIds.size) data.styles = readStyles(w).filter((x) => styleIds.has(x.id));
  if (!data.stacks.length) delete data.stacks;   // the clip's check keeps no empty list
  const units = objectUnits(w).byGuid;   // MU.3: an element's own units go with it
  if (units.size) for (const row of [...data.walls, ...data.hosted, ...data.loose, ...data.columns, ...data.beams, ...data.floors, ...data.ceilings, ...data.stairs, ...data.ramps, ...data.railings, ...data.roofs]) if (units.has(row.guid)) row.ownUnits = units.get(row.guid);
  return JSON.parse(JSON.stringify(data));   // the same plain data a clip read back from storage gives
}

// ------------------------------------------------------------------------------------------------ what this model already has
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** What makes a type the same type: its layers (and which side of the building it is for). */
const typeSig = (t) => JSON.stringify([t.exterior === true, t.layers.map((l) => [l.mat, Math.round(l.t * 1000) / 1000, l.function, !!l.core, l.kind || 'material', l.priority ?? null])]);

/** The pack's types against this model's → { map: clip key → key here, kept: [name], add: [pack type] }. */
function matchTypes(w, types) {
  const map = new Map(), kept = [], add = [];
  for (const t of types) {
    const wall = t.kind === 'wall', r = t.recipe;
    const list = wall ? [...readAssemblies(w), ...WALL_TYPES.map((x) => wallType(x.key))] : elementTypes(w, t.kind);
    const name = (x) => (wall ? typeName(x) : x.name);
    const byKey = list.find((x) => x.key === r.key);
    if (byKey && typeSig(byKey) === typeSig(r)) { map.set(r.key, byKey.key); continue; }
    const mine = byKey && same(name(byKey), r.name) ? byKey : list.find((x) => same(name(x), r.name));
    if (!mine) { add.push(t); continue; }
    map.set(r.key, mine.key);
    if (typeSig(mine) !== typeSig(r)) kept.push(name(mine));
  }
  return { map, kept, add };
}

const familySig = (f) => { const { key, sizes, uses, revision, starter, ...rest } = f; void key; void sizes; void uses; void revision; void starter; return JSON.stringify(rest); };
function matchFamilies(w, families, kept) {
  const map = new Map();
  for (const raw of families) {
    const r = readFamily(raw);
    if (!r.ok) continue;
    const have = [...familyIndex(w).groups].filter(([, g]) => g.fam);
    const sig = (key) => { const x = readFamily(familyFile(w, key)); return x.ok ? familySig(x.family) : ''; };
    const byKey = have.find(([k]) => k === r.family.key);
    if (byKey && sig(byKey[0]) === familySig(r.family)) { map.set(r.family.key, byKey[0]); continue; }
    const byName = have.find(([, g]) => same(g.fam.name, r.family.name));
    if (!byName) { map.set(r.family.key, importRecipeInto(w, raw)); continue; }
    map.set(r.family.key, byName[0]);
    if (sig(byName[0]) !== familySig(r.family)) kept.push(byName[1].fam.name);
  }
  return map;
}
function matchStyles(w, styles, famMap, kept) {
  const map = new Map();
  if (!styles.length) return map;
  const have = readStyles(w), sig = (x) => JSON.stringify([x.typeKey, x.detail, x.width, x.height, x.sill]);
  let added = false;
  for (const raw of styles) {
    const s = cleanStyle(raw);
    if (!s || !s.id) continue;
    const mine = have.find((x) => same(x.name, s.name));
    if (mine) { map.set(s.id, mine.id); if (sig(mine) !== sig(s)) kept.push(mine.name); continue; }
    const id = have.some((x) => x.id === s.id) ? 'ostyle-' + val(w.guid()) : s.id;
    have.push({ ...s, id, name: freeName(s.name, have) });
    map.set(s.id, id); added = true;
  }
  if (added) writeStyles(w, have);
  return map;
}

/** Where each copied level goes in a paste in place: the same name, else the nearest elevation, else the lowest. */
export function placeLevels(levels, copied) {
  return copied.map((from) => {
    const byName = levels.find((l) => same(l.name, from.name));
    if (byName) return { to: byName, how: 'name' };
    const near = levels.slice().sort((a, b) => Math.abs(a.elevation - from.elevation) - Math.abs(b.elevation - from.elevation))[0];
    return { to: near, how: 'elevation' };
  });
}

/** How wide the copied things are along the plan's X (mm): how far a copy beside the originals moves. */
function widthX(d) {
  const xs = [];
  for (const x of d.walls) xs.push(x.a[0], x.b[0]);
  for (const x of d.beams) xs.push(x.a[0], x.b[0]);
  for (const x of d.columns) xs.push(x.at[0] - x.width / 2, x.at[0] + x.width / 2);
  for (const o of d.loose) { const h = o.hostLine, L = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]) || 1, ux = (h.b[0] - h.a[0]) / L; xs.push(h.a[0] + ux * o.offset, h.a[0] + ux * (o.offset + o.width)); }
  for (const x of [...d.floors, ...d.ceilings, ...(d.roofs || [])]) xs.push(x.seed[0]);
  for (const x of [...(d.stairs || []), ...(d.ramps || [])]) xs.push(x.start[0]);
  for (const x of d.railings || []) for (const p of x.points) xs.push(p[0]);
  for (const x of d.placed || []) for (const p of x.points) xs.push(p[0]);
  return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
}

export function pasteDrawn(data, opts = {}) {
  const fixed = [];
  return op((w) => pasteDrawnIn(w, data, opts, fixed));
}
/** The paste inside a writer `w`, so it can share one undo step (MW.286 Duplicate option). `inPlace`: exactly where the originals
 *  stand; `onMade(guid, id, sourceGuid)` is called as each element is made; `replaces`: openings that do not count as taking a place. */
export function pasteDrawnIn(w, data, { mode = 'place', levels: chosen = [], sameModel = false, inPlace = false, onMade = null, replaces = null, shift = [0, 0] } = {}, fixed = []) {
    const levels = readLevels(w);
    if (!levels.length) throw Object.assign(new Error('model.err.nolevel'), { key: 'model.err.nolevel' });
    const out = { perLevel: [], used: [], kept: [], skipped: [], above: [], library: 0, keptHeight: 0, beside: false, id: null, ids: [], made: new Map() };

    // the types, families and styles first: the elements are made with what this model calls them
    let typeMap = new Map();
    if (data.pack) {
      const r = readTypePack(data.pack);
      if (!r.ok) throw Object.assign(new Error('typepack.err.format'), { key: 'typepack.err.format', fill: { why: r.errors[0] } });
      const m = matchTypes(w, r.pack.types);
      typeMap = m.map; out.kept.push(...m.kept);
      const mats = new Set(m.add.flatMap((t) => t.recipe.layers.map((l) => l.materialId)));
      const skipValues = new Set(m.map.keys());
      const typeValues = (r.pack.typeValues || []).filter((v) => !(v.kind === 'wall' && skipValues.has(v.key)));
      if (m.add.length || typeValues.length) {
        const added = importTypesInto(w, { ...r.pack, materials: r.pack.materials.filter((x) => mats.has(x.id)), types: m.add, families: undefined, typeValues }, 'copy', fixed);
        for (const [from, to] of Object.entries(added.newKeys || {})) typeMap.set(from, to);
      }
    }
    const famMap = matchFamilies(w, data.families, out.kept);
    const styleMap = matchStyles(w, data.styles, famMap, out.kept);
    const typed = (x) => ({ ...x, typeKey: typeMap.get(x.typeKey) || x.typeKey });
    const opening = (o) => ({ ...o, family: famMap.get(o.family) || o.family, style: o.style ? styleMap.get(o.style) || null : null });
    for (const x of data.walls) if (!wallType(typeMap.get(x.typeKey) || x.typeKey, w)) throw Object.assign(new Error('model.err.walltype'), { key: 'model.err.walltype' });
    addStackTypes(w, data.stacks || [], typeMap);   // MW.823
    // a Library door or window is its Library item: only the model that holds that item can make another
    const openingsHere = (list) => list.map(opening).filter((o) => {
      if (!o.library) return true;
      if (sameModel && libraryOf(w, o.typeId)) return true;
      out.library++;
      return false;
    });
    const specs = {
      walls: data.walls.map(typed), hosted: openingsHere(data.hosted), loose: openingsHere(data.loose), niches: data.niches, columns: data.columns,
      beams: data.beams, floors: data.floors.map(typed), ceilings: data.ceilings.map(typed), wallOpenings: data.wallOpenings,
      stairs: data.stairs || [], ramps: data.ramps || [], railings: data.railings || [], roofs: (data.roofs || []).map(typed),
      placed: (data.placed || []).map((x) => ({ ...x, family: famMap.get(x.family) || x.family })),
    };

    // which level each copied level goes to
    const pairs = [];   // [copied level index, target level]
    if (mode === 'place') {
      placeLevels(levels, data.levels).forEach((p, i) => {
        const own = inPlace ? levels.find((l) => same(l.name, data.levels[i].name) && Math.abs(l.elevation - data.levels[i].elevation) < 1) : null;   // two levels of one name
        pairs.push([i, own || p.to]);
        if (p.how !== 'name') out.used.push({ from: data.levels[i].name, to: p.to.name });
      });
    } else {
      const picked = levels.filter((l) => chosen.includes(l.guid));
      if (!picked.length) throw Object.assign(new Error('copylv.err.nolevels'), { key: 'copylv.err.nolevels' });
      for (const t of picked) data.levels.forEach((from, i) => {
        const to = levels[levels.indexOf(t) + from.step];
        if (to) pairs.push([i, to]); else out.above.push(from.name);
      });
    }

    // beside the originals when they are still standing where the copies would go
    let dx = 0;
    if (sameModel && !inPlace) {
      const lists = [readWalls(w), readColumns(w), readBeams(w), readOpenings(w), readDerived(w).floors, readDerived(w).ceilings, readStairs(w), readRamps(w), readRailings(w), data.placed?.length ? readPointElements(w) : []];
      const where = new Map(lists.flat().map((x) => [x.guid, x.storey]));
      const originals = ['walls', 'columns', 'beams', 'floors', 'ceilings', 'loose', 'stairs', 'ramps', 'railings', 'placed'].flatMap((k) => data[k] || []);
      if (pairs.some(([i, to]) => originals.some((x) => x.lv === i && where.get(x.guid) === to.id))) { dx = widthX(data) + BESIDE_GAP; out.beside = true; }
    }

    const allWalls = readWalls(w);
    const note = (guid, id, from) => { out.made.set(guid, id); out.ids.push(id); out.id ??= id; onMade?.(guid, id, from); };
    for (const [i, to] of pairs) {
      const at = Object.fromEntries(Object.entries(specs).map(([k, list]) => [k, list.filter((x) => x.lv === i)]));
      const tally = { skipped: out.skipped, kept: 0, note };
      const copied = new Map();
      tally.note = (guid, id, from) => { if (from) copied.set(from, guid); note(guid, id, from); };
      const n = makeElements(w, at, to, { levels, allWalls, out: tally, shift: [dx + (shift[0] || 0), shift[1] || 0], tolerant: true, replaces });
      carryStacks(w, at.walls, copied);   // MW.823
      carryHosts(w, at.walls, copied);   // MW.1653
      carryObjectUnits(w, [...copied], new Map(Object.values(at).flat().filter((x) => x?.ownUnits).map((x) => [x.guid, x.ownUnits])));   // MU.3
      out.keptHeight += tally.kept;
      const had = out.perLevel.find((x) => x.guid === to.guid);
      if (had) for (const [k, v] of Object.entries(n)) had[k] += v; else out.perLevel.push({ guid: to.guid, name: to.name, ...n });
    }
    out.kept = [...new Set(out.kept)];
    if (!out.ids.length) throw Object.assign(new Error('drawnclip.err.nothing'), { key: 'drawnclip.err.nothing', report: out });
    return out;
}

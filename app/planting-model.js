/* SPDX-License-Identifier: Apache-2.0 */
/**
 * planting-model.js — Tree and Planting as elements of the open model (MW.368). No DOM: bin/test-bimcraft.mjs --planting runs it on a real IFC.
 * The numbers and the placement are tree-mesh.js and planting.js (metres, plan x/y); this file is the model side (millimetres, world axes).
 *
 *   placeTree({ x, y, spec, seed, species, speciesName, kind, name }) → op        ONE tree: IfcGeographicElement .USERDEFINED. ObjectType "Tree", its body a mapped item of a
 *        shared IfcGeographicElementType (one per crown shape and size: trees with the same numbers share one mesh), standing on the finished ground (else on the ground level)
 *   changeTree(guid, { x, y, height, crown, shape, trunkClear, trunkDia, leaf, seed, species, speciesName, kind }) → op      a tree of a Planting that is moved or changed is PINNED
 *   removeTrees([guid]) → op
 *   placePlanting({ mode: 'area' | 'line', points, mix, spacing | count, regularity, sizeVar, seed, margin, offset, name }) → op
 *        ONE IfcGeographicElement ObjectType "Planting" (a foot-print of the area or the line, pset CadCraft_Planting: Record = the numbers) that owns its trees (CadCraft_Tree.Planting = its GlobalId)
 *   changePlanting(guid, changes) → op         changes any of the numbers: the trees that are not pinned are made again, pinned ones stay where they are
 *   releasePlanting(guid) → op                 the trees become single trees (pinned, owned by nothing); the Planting element goes
 *   removePlantings([guid]) → op               the Planting and its trees
 *   readTrees(w), readPlantings(w), plantList(w) → rows by species, plantListCsv(rows, head)
 *   moveTreeIn(w, guid, dx, dy)                Move: a tree moved by hand is pinned
 * Lengths in the records and the property sets: millimetres of the model (the file's own unit in the sets), world axes; heights and widths in a tree's CadCraft_Tree.Spec in metres.
 */
import { round } from './model-write.js';
import { ids, val, inv4, apply4 } from './ifc-util.js';
import { t as tr } from './i18n.js';
import { readLevels } from './model-levels.js';
import { readWalls, wallOutlines } from './model-walls.js';
import { planLoops } from './model-rooms.js';
import { op, fail, readTerrain, finishedSurface, readHardscape, siteOf, siteMap } from './res-terrain.js';
import { addGroundFollower } from './ground-followers.js';
import { treeSpec, treeMesh, treeKey, treePlan } from './tree-mesh.js';
import { plantArea, plantLine, countBy } from './planting.js';

export const TREE_PSET = 'CadCraft_Tree', PLANTING_PSET = 'CadCraft_Planting';
export const MIX_DEFAULT = [
  { key: 'tree', kind: 'tree', share: 70, minWidth: 3000, maxWidth: 4000 },
  { key: 'shrub', kind: 'shrub', share: 30, minWidth: 1000, maxWidth: 1600 },
];
export const PLANTING_DEFAULTS = { spacing: 4000, count: 0, regularity: 0.4, sizeVar: 0.3, seed: 1, margin: 500, offset: 0, mix: MIX_DEFAULT };
export const LIMITS = { plants: 5000, mix: 12 };
const COLOUR = { trunk: [0.42, 0.3, 0.2], leaf: [0.3, 0.55, 0.26], bare: [0.45, 0.36, 0.27] };
const r3 = (v) => Math.round(v * 1000) / 1000;
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ---- the numbers of one plant → a tree spec (metres) ----
/** A plant of the layout (width, height in m) as a tree spec: sizes on a 0.25 m grid (0.1 m for shrubs) so trees of one kind share a mesh; the crown is rounded DOWN, never wider than the clear radius it was placed with. */
export function specOfPlant(p) {
  const shrub = p.kind === 'shrub', step = shrub ? 0.1 : 0.25;
  const crown = Math.max(step, r3(Math.floor(p.width / step + 1e-9) * step)), height = Math.max(step, r3(Math.round(p.height / step) * step));
  return treeSpec({ height, crown, shape: p.shape || 'round', leaf: p.leaf !== false, ...(shrub ? { trunkClear: Math.min(0.2, height * 0.1), trunkDia: 0.03 } : {}) });
}
const packSpec = (s) => [s.shape, s.height, s.crown, s.trunkClear, s.trunkDia, s.leaf ? 1 : 0].join('|');
function unpackSpec(text) {
  const [shape, h, c, tc, td, l] = String(text || '').split('|');
  return treeSpec({ shape, height: Number(h), crown: Number(c), trunkClear: Number(tc), trunkDia: Number(td), leaf: l !== '0' });
}

// ---- where things stand ----
/** The frame trees are written in: the site's axes (as the terrain), else the first level's. → { container, lp, local(x, y, z) world mm → the container's mm } */
function frameOf(w) {
  const site = siteOf(w);
  if (site !== null && site !== undefined) return { container: site, lp: w.api.GetLine(w.mid, site, false).ObjectPlacement?.value ?? null, local: siteMap(w) };
  const st = ids(w.api, w.mid, 'IFCBUILDINGSTOREY')[0];
  if (st === undefined) fail('model.err.nolevel');
  const Mi = inv4(w.storeyWorld(st));
  return { container: st, lp: w.api.GetLine(w.mid, st, false).ObjectPlacement?.value ?? null, local: (x, y, z) => apply4(Mi, x, y, z) };
}
const levelZ = (w) => { const L = readLevels(w); const g = L.find((l) => Math.abs(l.elevation) < 1) || L[0]; return g ? g.elevation : 0; };
/** The finished ground (a surface in world mm) or null when the model has none (or the ground code is not loaded). */
function groundOf(w) { try { const trn = readTerrain(w); return trn ? finishedSurface(w, trn) : null; } catch (e) { return null; } }
const zOn = (fin, base, x, y) => { const z = fin ? fin.elevationAt(x, y) : null; return z === null || z === undefined || !Number.isFinite(z) ? base : z; };
/** What a plant must keep out of, as polygons in world mm: the buildings' outlines (closed wall loops) and the paving. */
export function keepOuts(w) {
  const out = [];
  try {
    for (const lv of readLevels(w)) {
      const walls = readWalls(w, lv.id);
      if (!walls.length) continue;
      const L = planLoops([...wallOutlines(walls.map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, off: x.joinOff, ts: x.ts, te: x.te, fix: x.fix }))).values()]);
      const M = w.storeyWorld(lv.id);
      for (const o of L.outlines) out.push(o.poly.map(([x, y]) => { const q = apply4(M, x, y, 0); return [q[0], q[1]]; }));
    }
  } catch (e) { /* no walls to keep out of */ }
  try { for (const h of readHardscape(w)) if (h.points.length >= 3) out.push(h.points.map((p) => [p[0], p[1]])); } catch (e) { /* no paving */ }
  return out;
}

// ---- the shared tree mesh: one type per spec ----
function treeType(w, spec, seed, C) {
  const key = treeKey(spec, seed);
  if (C.types.has(key)) return C.types.get(key);
  if (!C.scanned) {
    C.scanned = true;
    let list = []; try { list = ids(w.api, w.mid, 'IFCGEOGRAPHICELEMENTTYPE'); } catch (e) { list = []; }
    for (const id of list) {
      const l = w.api.GetLine(w.mid, id, false), tag = val(l.Tag);
      const map = l.RepresentationMaps?.[0]?.value;
      if (tag && map && !C.types.has(tag)) C.types.set(tag, { id, map, key: tag, rel: [] });
    }
    if (C.types.has(key)) return C.types.get(key);
  }
  const m = treeMesh(spec, seed), n = m.pos.length / 3, coords = new Array(n);
  for (let i = 0; i < n; i++) coords[i] = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]].map((v) => round(w.u(v * 1000), 3));
  const list = w.make('IFCCARTESIANPOINTLIST3D', coords, ...(w.x3 ? [null] : []));
  const PI = (k) => w.T('IFCPOSITIVEINTEGER', k), tri = [];
  for (let i = 0; i < m.idx.length; i += 3) tri.push([PI(m.idx[i] + 1), PI(m.idx[i + 1] + 1), PI(m.idx[i + 2] + 1)]);
  const set = (a, b) => w.make('IFCTRIANGULATEDFACESET', w.H(list), null, w.T('IFCBOOLEAN', false), tri.slice(a, b), null);
  const trunk = set(0, m.trunkTris), crown = set(m.trunkTris, tri.length);
  w.styleItem(trunk, w.surfaceStyle(tr('trp.style.trunk'), COLOUR.trunk, 0));
  w.styleItem(crown, w.surfaceStyle(tr(spec.leaf ? 'trp.style.leaf' : 'trp.style.bare'), spec.leaf ? COLOUR.leaf : COLOUR.bare, 0));
  const rep = w.rep('body', 'Body', 'Tessellation', [trunk, crown]);
  const map = w.make('IFCREPRESENTATIONMAP', w.H(w.origin()), w.H(rep));
  const name = tr('trp.type.name', { shape: tr('trp.shape.' + spec.shape), h: r3(spec.height), c: r3(spec.crown) });
  const id = w.make('IFCGEOGRAPHICELEMENTTYPE', w.guid(), w.ownerHistory(), w.L(name), null, null, [], [w.H(map)], w.L(key), w.L('Tree'), w.E('USERDEFINED'));   // i18n-ignore: IFC ObjectType
  const rec = { id, map, key, rel: [] };
  C.types.set(key, rec);
  return rec;
}
const newCtx = () => ({ types: new Map(), scanned: false });
/** After a batch: each type gets ONE relation to the occurrences made in it, and the container ONE relation to all of them. */
function finishBatch(w, C, F, made) {
  for (const t of C.types.values()) if (t.rel.length) { w.make('IFCRELDEFINESBYTYPE', w.guid(), w.ownerHistory(), null, null, t.rel.map((i) => w.H(i)), w.H(t.id)); t.rel = []; }
  if (made.length) w.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', w.guid(), w.ownerHistory(), null, null, made.map((i) => w.H(i)), w.H(F.container));
}
const packRows = (t, spec) => [
  ['Spec', 'IFCTEXT', packSpec(spec)], ['Species', 'IFCLABEL', t.species || t.kind || 'tree'], ['SpeciesName', 'IFCLABEL', t.speciesName || ''], ['Kind', 'IFCLABEL', t.kind === 'shrub' ? 'shrub' : 'tree'],
  ['Seed', 'IFCINTEGER', Math.round(t.seed || 0)], ['Planting', 'IFCLABEL', t.planting || ''], ['Pinned', 'IFCBOOLEAN', !!t.pinned]];
/** One tree into the open writer. t = { x, y, z (world mm; z from the ground when absent), spec (metres), seed, species, speciesName, kind, name, planting, pinned } → its id */
function writeTree(w, t, F, C, made) {
  const spec = treeSpec(t.spec), type = treeType(w, spec, t.seed || 0, C), guid = t.guid || val(w.guid());
  const [lx, ly, lz] = F.local(t.x, t.y, t.z);
  const place = w.placeAt(F.lp, round(lx, 3), round(ly, 3), round(lz, 3), 0);
  const mi = w.make('IFCMAPPEDITEM', w.H(type.map), w.H(w.operator()));
  const rep = w.make('IFCSHAPEREPRESENTATION', w.H(w.ctxOf('body')), w.L('Body'), w.L('MappedRepresentation'), [w.H(mi)]);
  const pds = w.make('IFCPRODUCTDEFINITIONSHAPE', null, null, [w.H(rep)]);
  const nm = t.name || t.speciesName || tr(t.kind === 'shrub' ? 'trp.kind.shrub' : 'trp.name');
  const id = w.make('IFCGEOGRAPHICELEMENT', guid, w.ownerHistory(), w.L(nm), null, w.L('Tree'), w.H(place), w.H(pds), null, 'USERDEFINED');   // i18n-ignore: IFC ObjectType
  w.noteGuid(guid, id);
  w.upsertPset(id, TREE_PSET, packRows(t, spec));
  type.rel.push(id); made.push(id);
  return id;
}

// ---- reading ----
const posOf = (w, line) => { const M = w.api.GetWorldTransformMatrix(w.mid, line.ObjectPlacement.value); return [M[12] * w.unitMm, M[13] * w.unitMm, M[14] * w.unitMm]; };
export function readTrees(w) {
  const out = [];
  let list = []; try { list = ids(w.api, w.mid, 'IFCGEOGRAPHICELEMENT'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, TREE_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    if (!l.ObjectPlacement) continue;
    const [x, y, z] = posOf(w, l), spec = unpackSpec(ps.Spec);
    out.push({ id, guid: val(l.GlobalId), name: val(l.Name) || '', x, y, z, spec, seed: Number(ps.Seed) || 0, species: ps.Species || 'tree', speciesName: ps.SpeciesName || '', kind: ps.Kind === 'shrub' ? 'shrub' : 'tree', planting: ps.Planting || '', pinned: ps.Pinned === true || ps.Pinned === 'true' || ps.Pinned === 1 });
  }
  return out;
}
export function readPlantings(w) {
  const out = [];
  let list = []; try { list = ids(w.api, w.mid, 'IFCGEOGRAPHICELEMENT'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, PLANTING_PSET);
    if (!ps || !ps.Record) continue;
    let rec = null; try { rec = JSON.parse(ps.Record); } catch (e) { continue; }
    const l = w.api.GetLine(w.mid, id, false);
    out.push({ id, guid: val(l.GlobalId), name: val(l.Name) || '', rec, count: Number(ps.Count) || 0 });
  }
  return out;
}
/** The plant list: the model's trees counted by species (a plain Tree or Shrub is its own row). rows [{ key, name, kind, count, planted (in a Planting), single }] by name; total */
export function plantList(w, trees = readTrees(w)) {
  const by = new Map();
  for (const t of trees) {
    let r = by.get(t.species);
    if (!r) by.set(t.species, r = { key: t.species, name: t.speciesName || '', kind: t.kind, count: 0, planted: 0, single: 0 });
    r.count++; if (t.planting) r.planted++; else r.single++;
  }
  const rows = [...by.values()].sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key));
  return { rows, total: trees.length };
}
/** The plant list as a table's rows (text); head: the column labels the caller translated. */
export const plantListRows = (list, label) => list.rows.map((r) => [r.name || label(r), r.key, String(r.count), String(r.planted), String(r.single)]);

// ---- layout of a Planting ----
function cleanRec(rec) {
  const r = { ...PLANTING_DEFAULTS, ...rec };
  r.mode = r.mode === 'line' ? 'line' : 'area';
  r.points = (r.points || []).map((p) => [round(Number(p[0]), 1), round(Number(p[1]), 1)]);
  if (r.points.length < (r.mode === 'line' ? 2 : 3) || r.points.some((p) => !p.every(Number.isFinite))) fail(r.mode === 'line' ? 'trp.err.line' : 'trp.err.area');
  r.mix = (r.mix?.length ? r.mix : MIX_DEFAULT).slice(0, LIMITS.mix).map((m) => ({
    key: String(m.key || m.kind || 'tree'), name: String(m.name || ''), kind: m.kind === 'shrub' ? 'shrub' : 'tree', share: Math.max(0, num(m.share, 0)),
    minWidth: Math.max(200, num(m.minWidth, 3000)), maxWidth: Math.max(200, num(m.maxWidth, num(m.minWidth, 3000))), height: m.height > 0 ? num(m.height, 0) : 0, shape: m.shape || '', leaf: m.leaf === false ? false : true }));
  if (!r.mix.some((m) => m.share > 0)) fail('trp.err.mix');
  for (const m of r.mix) if (m.maxWidth < m.minWidth) m.maxWidth = m.minWidth;
  r.spacing = Math.max(300, num(r.spacing, 4000)); r.count = Math.max(0, Math.floor(num(r.count, 0)));
  r.regularity = Math.min(1, Math.max(0, num(r.regularity, 0.4))); r.sizeVar = Math.min(1, Math.max(0, num(r.sizeVar, 0.3)));
  r.seed = Math.floor(num(r.seed, 1)); r.margin = Math.max(0, num(r.margin, 500)); r.offset = num(r.offset, 0);
  return r;
}
/** The plants of a record, not counting the pinned: [{ x, y, z (world mm), plant: { key, kind, width, height (m), shape?, leaf?, name? } }] and how many darts found no room. */
export function layout(w, recIn, { pinned = [], keepOut = null, fin = undefined } = {}) {
  const rec = cleanRec(recIn), k = 1 / 1000, ko = keepOut || keepOuts(w), g = fin === undefined ? groundOf(w) : fin, base = levelZ(w);
  const ground = (x, y) => zOn(g, base, x * 1000, y * 1000) * k;
  const mix = rec.mix.map((m) => ({ key: m.key, name: m.name, kind: m.kind, share: m.share, minWidth: m.minWidth * k, maxWidth: m.maxWidth * k, ...(m.height > 0 ? { height: m.height * k } : {}), ...(m.shape ? { shape: m.shape } : {}), ...(m.leaf === false ? { leaf: false } : {}) }));
  const pin = pinned.map((t) => ({ x: t.x * k, y: t.y * k, z: t.z * k, key: t.species, kind: t.kind, width: t.spec.crown, height: t.spec.height }));
  const o = { mix, seed: rec.seed, sizeVar: rec.sizeVar, regularity: rec.regularity, keepOut: ko.map((p) => p.map(([x, y]) => [x * k, y * k])), margin: rec.margin * k, ground, pinned: pin, ...(rec.count ? { count: rec.count } : { spacing: rec.spacing * k }) };
  const pts = rec.points.map(([x, y]) => [x * k, y * k]);
  const r = rec.mode === 'line' ? plantLine({ ...o, line: pts, offset: rec.offset * k }) : plantArea({ ...o, area: pts });
  const plants = r.plants.filter((p) => !p.pinned).slice(0, LIMITS.plants);
  return { rec, skipped: r.skipped, plants: plants.map((p) => ({ x: p.x * 1000, y: p.y * 1000, z: p.z * 1000, plant: p })) };
}
const speciesRows = (plants) => { const c = countBy(plants); return Object.keys(c).sort().map((k) => k + ':' + c[k]).join('; '); };

function writePlantingShape(w, id, rec, F) {
  const S = F.local, pts = rec.points.map(([x, y]) => { const q = S(x, y, 0); return [q[0], q[1]]; });
  w.setShape(id, [w.rep('foot', 'FootPrint', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', [w.H(w.polyline2(pts, rec.mode !== 'line'))])])]);
}
/** The Planting's trees are written (the pinned ones stay): fills `made`, returns the new ids. */
function growTrees(w, pl, rec, F, C, made, pinned, trees) {
  const lay = layout(w, rec, { pinned });
  const planted = [];
  lay.plants.forEach((p, i) => {
    const spec = specOfPlant(p.plant);
    planted.push(writeTree(w, { x: p.x, y: p.y, z: p.z, spec, seed: (lay.rec.seed + i) | 0, species: p.plant.key, speciesName: p.plant.name || '', kind: p.plant.kind, planting: pl.guid, pinned: false }, F, C, made));
  });
  return { lay, planted };
}
function setPlantingRows(w, id, rec, trees) {
  const all = trees.map((t) => ({ key: t.species }));
  w.upsertPset(id, PLANTING_PSET, [['Record', 'IFCTEXT', JSON.stringify(rec)], ['Count', 'IFCINTEGER', trees.length], ['Species', 'IFCTEXT', speciesRows(all)]]);
}

// ---- the ops ----
export function placeTree(spec) {
  return op((w) => {
    const F = frameOf(w), C = newCtx(), made = [];
    const kind = spec.kind === 'shrub' ? 'shrub' : 'tree', fin = groundOf(w), x = num(spec.x, NaN), y = num(spec.y, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) fail('trp.err.at');
    const z = Number.isFinite(Number(spec.z)) ? Number(spec.z) : zOn(fin, levelZ(w), x, y);
    const id = writeTree(w, { x, y, z, spec: treeSpec(spec.spec || spec), seed: spec.seed || 0, species: spec.species || kind, speciesName: spec.speciesName || '', kind, name: spec.name || '', planting: '', pinned: false, guid: spec.guid }, F, C, made);
    finishBatch(w, C, F, made);
    return { id, ids: [id], made: new Map([[w.guidOf(id), id]]) };
  });
}
export function placePlanting(spec) {
  return op((w) => {
    const rec = cleanRec({ ...PLANTING_DEFAULTS, ...spec, mix: spec.mix });
    const F = frameOf(w), C = newCtx(), made = [], guid = spec.guid || val(w.guid());
    const id = w.make('IFCGEOGRAPHICELEMENT', guid, w.ownerHistory(), w.L(spec.name || tr('planting.name')), null, w.L('Planting'), w.H(w.placeAt(F.lp, 0, 0, 0, 0)), null, null, 'USERDEFINED');   // i18n-ignore: IFC ObjectType
    w.noteGuid(guid, id); w.contain(id, F.container);
    const { lay, planted } = growTrees(w, { guid }, rec, F, C, made, [], []);
    if (!planted.length) fail('trp.err.empty');
    finishBatch(w, C, F, made);
    writePlantingShape(w, id, lay.rec, F);
    setPlantingRows(w, id, lay.rec, lay.plants.map((p) => ({ species: p.plant.key })));
    return { id, ids: [id, ...planted], made: new Map([[guid, id]]), count: planted.length };
  });
}
export function changePlanting(guid, ch) {
  return op((w) => {
    const pl = readPlantings(w).find((x) => x.guid === guid);
    if (!pl) fail('model.err.gone');
    const rec = cleanRec({ ...pl.rec, ...ch });
    const mine = readTrees(w).filter((t) => t.planting === guid), pinned = mine.filter((t) => t.pinned), loose = mine.filter((t) => !t.pinned);
    if (loose.length) w.dropProduct(loose.map((t) => t.id));
    const F = frameOf(w), C = newCtx(), made = [];
    const { lay, planted } = growTrees(w, pl, rec, F, C, made, pinned, mine);
    finishBatch(w, C, F, made);
    if (ch.points || ch.mode) writePlantingShape(w, pl.id, lay.rec, F);
    if (typeof ch.name === 'string' && ch.name.trim()) { const l = w.touch(pl.id); l.Name = w.L(ch.name.trim()); w.write(l); }
    setPlantingRows(w, pl.id, lay.rec, [...pinned, ...lay.plants.map((p) => ({ species: p.plant.key }))]);
    return { id: pl.id, ids: [pl.id, ...planted], count: planted.length + pinned.length };
  });
}
export function releasePlanting(guid) {
  return op((w) => {
    const pl = readPlantings(w).find((x) => x.guid === guid);
    if (!pl) fail('model.err.gone');
    const mine = readTrees(w).filter((t) => t.planting === guid);
    for (const t of mine) w.upsertPset(t.id, TREE_PSET, [['Planting', 'IFCLABEL', ''], ['Pinned', 'IFCBOOLEAN', true]]);
    w.dropProduct([pl.id]);
    return { id: mine[0]?.id ?? null, ids: mine.map((t) => t.id) };
  });
}
export function removePlantings(guids) {
  return op((w) => {
    const list = readPlantings(w).filter((x) => guids.includes(x.guid)), gs = new Set(list.map((x) => x.guid));
    const trees = readTrees(w).filter((t) => gs.has(t.planting));
    if (list.length) w.dropProduct([...list.map((x) => x.id), ...trees.map((t) => t.id)]);
    return { id: null, ids: [] };
  });
}
export function removeTrees(guids) {
  return op((w) => {
    const list = readTrees(w).filter((t) => guids.includes(t.guid));
    if (list.length) w.dropProduct(list.map((t) => t.id));
    // a Planting keeps counting what it owns: the count is read back from its trees
    for (const pl of readPlantings(w)) { const n = readTrees(w).filter((t) => t.planting === pl.guid).length; if (n !== pl.count) w.upsertPset(pl.id, PLANTING_PSET, [['Count', 'IFCINTEGER', n]]); }
    return { id: null, ids: [] };
  });
}
function setPlace(w, t, x, y, z) {
  const F = frameOf(w), [lx, ly, lz] = F.local(x, y, z), l = w.api.GetLine(w.mid, t.id, false);
  w.movePlacement(l.ObjectPlacement.value, round(lx, 3), round(ly, 3), round(lz, 3), 0);
}
export function changeTree(guid, ch) {
  return op((w) => {
    const t = readTrees(w).find((x) => x.guid === guid);
    if (!t) fail('model.err.gone');
    const fin = groundOf(w), base = levelZ(w);
    const x = ch.x !== undefined ? num(ch.x, t.x) : t.x, y = ch.y !== undefined ? num(ch.y, t.y) : t.y;
    const spec = treeSpec({ ...t.spec, ...Object.fromEntries(['height', 'crown', 'shape', 'trunkClear', 'trunkDia', 'leaf'].filter((k) => ch[k] !== undefined).map((k) => [k, ch[k]])) });
    const seed = ch.seed !== undefined ? Math.floor(num(ch.seed, 0)) : t.seed;
    const shaped = packSpec(spec) !== packSpec(t.spec) || (seed !== t.seed && !spec.leaf);
    const rows = [];
    if (shaped || seed !== t.seed) rows.push(['Spec', 'IFCTEXT', packSpec(spec)], ['Seed', 'IFCINTEGER', seed]);
    if (ch.species !== undefined) rows.push(['Species', 'IFCLABEL', String(ch.species || ch.kind || t.kind)], ['SpeciesName', 'IFCLABEL', String(ch.speciesName || '')]);
    if (ch.kind) rows.push(['Kind', 'IFCLABEL', ch.kind === 'shrub' ? 'shrub' : 'tree']);
    if (t.planting) rows.push(['Pinned', 'IFCBOOLEAN', true]);   // changed by hand: kept through regeneration
    if (rows.length) w.upsertPset(t.id, TREE_PSET, rows);
    if (shaped) {
      const F = frameOf(w), C = newCtx(), type = treeType(w, spec, seed, C), made = [];
      // the old relation to the former type goes, the new type takes it
      for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
        const r = w.api.GetLine(w.mid, rid, false);
        if ((r.RelatedObjects || []).some((h) => h.value === t.id)) { const keep = r.RelatedObjects.filter((h) => h.value !== t.id); const q = w.touch(rid); if (keep.length) { q.RelatedObjects = keep; w.write(q); } else w.dropProduct && null; }
      }
      const mi = w.make('IFCMAPPEDITEM', w.H(type.map), w.H(w.operator()));
      w.setShape(t.id, [w.make('IFCSHAPEREPRESENTATION', w.H(w.ctxOf('body')), w.L('Body'), w.L('MappedRepresentation'), [w.H(mi)])]);
      type.rel.push(t.id); finishBatch(w, C, F, made);
    }
    if (ch.x !== undefined || ch.y !== undefined || ch.z !== undefined) setPlace(w, t, x, y, ch.z !== undefined ? num(ch.z, t.z) : zOn(fin, base, x, y));
    if (typeof ch.name === 'string' && ch.name.trim()) { const l = w.touch(t.id); l.Name = w.L(ch.name.trim()); w.write(l); }
    return { id: t.id, ids: [t.id] };
  });
}
/** Move (model-modify.js): a tree moved by hand is pinned. */
export function moveTreeIn(w, guid, dx, dy) {
  const t = readTrees(w).find((x) => x.guid === guid);
  if (!t) fail('model.err.gone');
  const x = t.x + dx, y = t.y + dy;
  setPlace(w, t, x, y, zOn(groundOf(w), levelZ(w), x, y));
  if (t.planting) w.upsertPset(t.id, TREE_PSET, [['Pinned', 'IFCBOOLEAN', true]]);
  return t.id;
}
/** The ground changed (a pad, a brushed height, a new terrain): every tree stands on it again, in the same change. */
export function treesOnGround(w) {
  let list = []; try { list = readTrees(w); } catch (e) { return 0; }
  if (!list.length) return 0;
  const fin = groundOf(w);
  if (!fin) return 0;
  let n = 0;
  for (const t of list) { const z = zOn(fin, t.z, t.x, t.y); if (Math.abs(z - t.z) > 1) { setPlace(w, t, t.x, t.y, z); n++; } }
  return n;
}
addGroundFollower(treesOnGround);
export { treePlan };

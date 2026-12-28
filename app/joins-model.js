/* SPDX-License-Identifier: Apache-2.0 */
/**
 * joins-model.js — joining walls, floors, structural slabs, columns and beams with an order (MW.1531). No DOM:
 * tools/bimcraft-test/joins-test.mjs runs it in Node.
 *
 * A join is a pair with a winner. The record is the property set CadCraft_Joins on the IfcProject, property List (IfcText)
 * "aGuid,bGuid,winnerGuid;…". The element that gives way (the loser) is cut by the winner's body: one IfcOpeningElement
 * (ObjectType CadCraft.Join) on the loser, the shape of the overlap, so another program reads the net body; pset
 * CadCraft_JoinOpening { Winner, Element (the loser), Volume m³, Area m² (net area taken where the cut goes through),
 * Layers "m³,m³,…" per material layer of a layered loser, Key (what the opening was made from) }.
 * A pair whose bodies do not overlap stays on record and is idle; bodies that only touch (within 1 mm) have no opening.
 *
 * Quantities: NetVolume (and NetSideArea / NetArea) of the loser less the overlap; the numbers from before are kept in
 * CadCraft_JoinDeduct and given back before every change is followed (unsyncJoins), so the walls, floors and cutting solids
 * work on their own numbers; syncJoins takes the overlap off again at the end of the step.
 *
 *   readJoins(w) → [{ a, b, wins }]                     (GlobalIds)
 *   joinElements(w) → Map(guid → { id, guid, kind, name })
 *   addJoins(w, pairs) → { made, refused: [keys] }      (inside an op)     · removeJoins(w, pairs) · switchJoins(w, pairs)
 *   touchingPairs(w, guids) → pairs of each of these with everything it meets that can be joined
 *   unsyncJoins(w) · syncJoins(w)                       (model-ops.js op(); ifc-edit.js removeElements)
 */
import { ids, val, inv4, apply4, isDeleted } from './ifc-util.js';
import { round, ModelWriter } from './model-write.js';
import { worldTris, layersOfHost } from './cutters-model.js';
import { boolean, hasManifold } from './ifc/geo-bool.js';
import { Mesh } from './ifc/geo-mesh.js';
import { cutPriority, categoryOfClass } from './section-cut-priority.js';
import { readCutPriorities } from './cut-priority.js';
import { t as tr } from './i18n.js';

export const JOIN_PSET = 'CadCraft_Joins', JOIN_OPEN_PSET = 'CadCraft_JoinOpening', JOIN_DEDUCT_PSET = 'CadCraft_JoinDeduct', JOIN_TYPE = 'CadCraft.Join';
const QTOS = { wall: 'Qto_WallBaseQuantities', floor: 'Qto_SlabBaseQuantities', column: 'Qto_ColumnBaseQuantities', beam: 'Qto_BeamBaseQuantities' };
const AREA_OF = { wall: 'NetSideArea', floor: 'NetArea' };
const CLASSES = [['IFCWALL', 'wall'], ['IFCWALLSTANDARDCASE', 'wall'], ['IFCSLAB', 'floor'], ['IFCSLABSTANDARDCASE', 'floor'],
  ['IFCCOLUMN', 'column'], ['IFCCOLUMNSTANDARDCASE', 'column'], ['IFCBEAM', 'beam'], ['IFCBEAMSTANDARDCASE', 'beam']];
const TINY = 1000;   // mm³: less than this is no overlap
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const safe = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const get = (w, id) => w.api.GetLine(w.mid, id, false);
const projectOf = (w) => safe(w, 'IFCPROJECT')[0];

// ---------------------------------------------------------------------------------------------------------------- the record
export function readJoins(w) {
  const pj = projectOf(w), ps = pj === undefined ? null : w.readPset(pj, JOIN_PSET);
  return String(ps?.List || '').split(';').map((x) => x.split(',')).filter((x) => x.length === 3).map(([a, b, wins]) => ({ a, b, wins }));
}
function writeJoins(w, list) {
  w.upsertPset(projectOf(w), JOIN_PSET, [['List', 'IFCTEXT', list.map((j) => [j.a, j.b, j.wins].join(',')).join(';')]]);
}
export const loserOf = (j) => (j.wins === j.a ? j.b : j.a);
const samePair = (j, a, b) => (j.a === a && j.b === b) || (j.a === b && j.b === a);

/** Everything that can be joined. A slab that is part of a roof, stair or ramp is not. */
export function joinElements(w) {
  const out = new Map(), parent = new Map();
  for (const rid of safe(w, 'IFCRELAGGREGATES')) { const r = get(w, rid); for (const h of r.RelatedObjects || []) parent.set(h.value, r.RelatingObject?.value); }
  const not = new Set(['IFCROOF', 'IFCSTAIR', 'IFCSTAIRFLIGHT', 'IFCRAMP', 'IFCRAMPFLIGHT'].flatMap((c) => safe(w, c)));
  for (const [cls, kind] of CLASSES) for (const id of safe(w, cls)) {
    const l = get(w, id);
    if (!l?.Representation || !l.ObjectPlacement || not.has(parent.get(id))) continue;
    const guid = val(l.GlobalId);
    out.set(guid, { id, guid, kind, name: val(l.Name) || '' });
  }
  return out;
}

/** The one material an element is made of (lower case), '' when it has none or several. */
export function materialKey(w, id) {
  const names = new Set(), seen = new Set(), walk = (ref, depth = 0) => {
    const l = ref ? get(w, ref) : null;
    if (!l || depth > 6 || seen.has(ref)) return;
    seen.add(ref);
    if (l.ForLayerSet) walk(l.ForLayerSet.value, depth + 1);
    else if (l.ForProfileSet) walk(l.ForProfileSet.value, depth + 1);
    else if (l.MaterialLayers) for (const h of l.MaterialLayers) walk(h.value, depth + 1);
    else if (l.MaterialProfiles) for (const h of l.MaterialProfiles) walk(h.value, depth + 1);
    else if (l.Materials) for (const h of l.Materials) walk(h.value, depth + 1);
    else if (l.Material !== undefined) walk(l.Material?.value, depth + 1);
    else if (l.Name) names.add(String(val(l.Name) || '').trim().toLowerCase());
  };
  let def = w.materialRel(id)?.def ?? null;
  if (!def) for (const rid of safe(w, 'IFCRELDEFINESBYTYPE')) { const r = get(w, rid); if ((r.RelatedObjects || []).some((h) => h.value === id)) { def = w.materialRel(r.RelatingType?.value)?.def ?? null; break; } }
  walk(def);
  return names.size === 1 ? [...names][0] : '';
}

// ---------------------------------------------------------------------------------------------------------------- meshes
const meshOfTris = (tris) => {
  const m = new Mesh();
  for (const t of tris) { const b = m.vertexCount; for (const p of t) m.vertex(p, [0, 0, 1]); m.idx.push(b, b + 1, b + 2); }
  return m;
};
/** An element's placement in the world, mm. */
function frameOfElement(w, id) {
  const lp = get(w, id).ObjectPlacement.value, h = w.api.GetWorldTransformMatrix(w.mid, lp).slice();
  h[12] *= w.unitMm; h[13] *= w.unitMm; h[14] *= w.unitMm;
  return h;
}
/** The element's body as it stands (openings included) in the axes I leads into (mm). */
const bodyIn = (w, id, I) => meshOfTris(worldTris(w, id).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2]))));
/** The mesh with every corner pushed out `by` mm along the faces that meet there (a prism grows by `by` all round). */
function grow(mesh, by) {
  const P = mesh.pos, key = (i) => [0, 1, 2].map((k) => Math.round(P[3 * i + k] * 100)).join(), dirs = new Map();
  for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => mesh.idx[t + j]);
    const u = [0, 1, 2].map((k) => P[3 * b + k] - P[3 * a + k]), v = [0, 1, 2].map((k) => P[3 * c + k] - P[3 * a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n);
    if (!(len > 1e-9)) continue;
    const unit = n.map((x) => x / len), dk = unit.map((x) => Math.round(x * 100)).join();
    for (const i of [a, b, c]) { const k = key(i); if (!dirs.has(k)) dirs.set(k, new Map()); dirs.get(k).set(dk, unit); }
  }
  const tris = [];
  for (let t = 0; t + 2 < mesh.idx.length; t += 3) {
    tris.push([0, 1, 2].map((j) => {
      const i = mesh.idx[t + j], d = dirs.get(key(i));
      const p = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
      if (d) for (const n of d.values()) for (let k = 0; k < 3; k++) p[k] += n[k] * by;
      return p;
    }));
  }
  return meshOfTris(tris);
}
const boxesMeet = (a, b, slack) => !!a && !!b && [0, 1, 2].every((k) => a.min[k] <= b.max[k] + slack && b.min[k] <= a.max[k] + slack);
/** Do the two bodies overlap or touch (within 1 mm)? `cache` keeps each element's world mesh. */
export function meet(w, x, y, cache = new Map()) {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const world = (e) => { if (!cache.has(e.id)) cache.set(e.id, bodyIn(w, e.id, I)); return cache.get(e.id); };
  const A = world(x), B = world(y);
  if (A.isEmpty || B.isEmpty || !boxesMeet(A.bounds(), B.bounds(), 1)) return false;
  if (!hasManifold()) return true;
  const r = boolean('INTERSECTION', A, grow(B, 1));
  return !r || (!r.isEmpty && Math.abs(r.volume()) > 1);
}

// ---------------------------------------------------------------------------------------------------------------- who wins
/** The one of the two the section priorities put first (their overrides included); equal = the first. */
export function defaultWinner(w, x, y, pr = readCutPriorities(w, 0)) {
  const p = (e) => cutPriority({ priority: pr.own[e.id], category: categoryOfClass(w.api.GetNameFromTypeCode(get(w, e.id).type).replace(/^IFC(.)(.*)$/i, (m, a, b) => 'Ifc' + a.toUpperCase() + b.toLowerCase())), typeKey: pr.typeOf[e.id] }, pr.types, pr.cats);
  return p(y) > p(x) ? y : x;
}
/** May these two be joined at all? Throws the reason. */
function allowed(x, y) {
  if (!x || !y) refuse('joins.err.kind');
  if (x.guid === y.guid) refuse('joins.err.same');
  if (x.kind === 'wall' && y.kind === 'wall') refuse('joins.err.walls');
  if ((x.kind === 'beam' && y.kind === 'column') || (x.kind === 'column' && y.kind === 'beam')) refuse('joins.err.beamcolumn');
}

// ---------------------------------------------------------------------------------------------------------------- changes
/** pairs: [[aGuid, bGuid]]. Pairs that cannot be joined are left out; when none can, the first reason is thrown. */
export function addJoins(w, pairs) {
  const E = joinElements(w), list = readJoins(w), cache = new Map(), pr = readCutPriorities(w, 0), refused = [];
  let made = 0;
  for (const [a, b] of pairs) {
    try {
      const x = E.get(a), y = E.get(b);
      allowed(x, y);
      if (list.some((j) => samePair(j, a, b))) refuse('joins.err.already');
      if (!meet(w, x, y, cache)) refuse('joins.err.apart');
      list.push({ a, b, wins: defaultWinner(w, x, y, pr).guid });
      made++;
    } catch (e) { if (!e.key) throw e; refused.push(e.key); }
  }
  if (!made) refuse(refused[0] || 'joins.err.none');
  writeJoins(w, list);
  return { made, refused };
}
export function removeJoins(w, pairs) {
  const list = readJoins(w), left = list.filter((j) => !pairs.some(([a, b]) => samePair(j, a, b)));
  if (left.length === list.length) refuse('joins.err.none');
  writeJoins(w, left);
  return list.length - left.length;
}
export function switchJoins(w, pairs) {
  const list = readJoins(w);
  let n = 0;
  for (const j of list) if (pairs.some(([a, b]) => samePair(j, a, b))) { j.wins = loserOf(j); n++; }
  if (!n) refuse('joins.err.none');
  writeJoins(w, list);
  return n;
}
/** Each of these with everything that meets it, can be joined to it and is not yet. */
export function touchingPairs(w, guids) {
  const E = joinElements(w), list = readJoins(w), cache = new Map(), out = [];
  for (const a of guids) {
    const x = E.get(a);
    if (!x) continue;
    for (const y of E.values()) {
      try { allowed(x, y); } catch (e) { continue; }
      if (list.some((j) => samePair(j, a, y.guid)) || out.some(([p, q]) => samePair({ a: p, b: q }, a, y.guid))) continue;
      if (meet(w, x, y, cache)) out.push([a, y.guid]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- reading the openings
/** The join openings in the file: [{ id, host, winner, loser, volume, area, layers, key }]. */
export function joinOpenings(w) {
  const all = safe(w, 'IFCOPENINGELEMENT').filter((id) => val(get(w, id)?.ObjectType) === JOIN_TYPE);
  if (!all.length) return [];
  const H = w.hostIndex();
  return all.map((id) => {
    const ps = w.readPset(id, JOIN_OPEN_PSET) || {};
    return { id, host: H.voidHost.get(id) ?? null, winner: String(ps.Winner || ''), loser: String(ps.Element || ''), volume: Number(ps.Volume || 0), area: Number(ps.Area || 0),
      layers: String(ps.Layers || '').split(',').filter(Boolean).map(Number), key: String(ps.Key || '') };
  });
}

// ---------------------------------------------------------------------------------------------------------------- quantities
const quantity = (w, id, set, name) => {
  const d = w.defNamed(id, set);
  for (const h of d?.line.Quantities || []) { const q = get(w, h.value); if (val(q?.Name) === name) return Number(val(name === 'NetVolume' ? q.VolumeValue : q.AreaValue)); }
  return null;
};
/** Give the losers the numbers they had before their joins (unless something has written new ones since). */
function restoreQuantities(w, E) {
  for (const e of E.values()) {
    const rec = w.readPset(e.id, JOIN_DEDUCT_PSET);
    if (!rec || rec.Written === undefined || rec.Written === '') continue;
    const set = QTOS[e.kind], now = quantity(w, e.id, set, 'NetVolume');
    if (now !== null && Math.abs(now - Number(rec.Written)) < 1e-5) w.upsertQto(e.id, set, [['NetVolume', 'volume', Number(rec.Base) * 1e9]]);
    if (rec.AreaWritten !== undefined && rec.AreaWritten !== '') {
      const a = quantity(w, e.id, set, AREA_OF[e.kind]);
      if (a !== null && Math.abs(a - Number(rec.AreaWritten)) < 1e-5) w.upsertQto(e.id, set, [[AREA_OF[e.kind], 'area', Number(rec.AreaBase) * 1e6]]);
    }
    w.upsertPset(e.id, JOIN_DEDUCT_PSET, [['Written', 'IFCLABEL', ''], ['AreaWritten', 'IFCLABEL', '']]);
  }
}
function takeQuantities(w, e, volume, area) {
  const set = QTOS[e.kind], base = quantity(w, e.id, set, 'NetVolume');
  if (base === null) return;
  const net = round(Math.max(0, base - volume), 6), props = [['Base', 'IFCVOLUMEMEASURE', round(base, 6)], ['Written', 'IFCVOLUMEMEASURE', net]];
  w.upsertQto(e.id, set, [['NetVolume', 'volume', net * 1e9]]);
  const name = AREA_OF[e.kind], baseA = name && area > 0 ? quantity(w, e.id, set, name) : null;
  if (baseA !== null && baseA !== undefined) {
    const netA = round(Math.max(0, baseA - area), 6);
    w.upsertQto(e.id, set, [[name, 'area', netA * 1e6]]);
    props.push(['AreaBase', 'IFCAREAMEASURE', round(baseA, 6)], ['AreaWritten', 'IFCAREAMEASURE', netA]);
  } else props.push(['AreaWritten', 'IFCLABEL', '']);
  w.upsertPset(e.id, JOIN_DEDUCT_PSET, props);
}

// ---------------------------------------------------------------------------------------------------------------- the sync
/** Everything about an element that its cut depends on, as text: where it stands, its body, and what else is cut out of it or
 *  put on it. Read from the file's values, so it does not change when the same shape is written again. */
function signature(w, id, H) {
  const out = [], line = (v, depth) => {
    if (v === null || v === undefined || depth > 40) { out.push('-'); return; }
    if (Array.isArray(v)) { out.push('['); for (const x of v) line(x, depth + 1); out.push(']'); return; }
    if (typeof v !== 'object') { out.push(typeof v === 'number' ? String(Math.round(v * 1e5)) : String(v)); return; }
    if (v.type === 5) { line(get(w, v.value), depth + 1); return; }
    if ('value' in v) { line(v.value, depth + 1); return; }
    for (const k of Object.keys(v)) if (k !== 'expressID' && k !== 'ContextOfItems' && k !== 'OwnerHistory') line(v[k], depth + 1);
  };
  const one = (e) => { const l = get(w, e); out.push(frameOfElement(w, e).map((x) => Math.round(x * 100)).join()); line(get(w, l.Representation?.value)?.Representations, 0); };
  one(id);
  for (const o of [...(H.voids.get(id) || []), ...[...H.projHost].filter(([, host]) => host === id).map(([p]) => p)]) {
    if (val(get(w, o)?.ObjectType) !== JOIN_TYPE && get(w, o)?.Representation) one(o);
  }
  return out.join('|');
}
const hash = (s) => { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x1000193) >>> 0; b = Math.imul(b ^ c, 0x85ebca6b) >>> 0; } return a.toString(36) + b.toString(36) + s.length.toString(36); };

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** A closed mesh (mm) as items of a body. */
function meshBody(w, mesh) {
  const at = new Map(), positions = [], indices = [], Q = mesh.pos;
  const ix = mesh.idx.map((i) => {
    const q = [Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]], k = q.map((v) => Math.round(v * 100)).join(',');
    let n = at.get(k);
    if (n === undefined) { n = positions.length / 3; at.set(k, n); positions.push(...q); }
    return n;
  });
  for (let t = 0; t < ix.length; t += 3) if (ix[t] !== ix[t + 1] && ix[t + 1] !== ix[t + 2] && ix[t] !== ix[t + 2]) indices.push(ix[t], ix[t + 1], ix[t + 2]);
  return w.bodyItems({ positions, indices });
}
const boxMesh = (lo, hi) => {
  const P = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i === 1 || i === 2 || i === 5 || i === 6 ? hi[0] : lo[0], i === 2 || i === 3 || i === 6 || i === 7 ? hi[1] : lo[1], i > 3 ? hi[2] : lo[2]]);
  return meshOfTris([[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map((f) => f.map((i) => P[i])));
};
/** The overlap's volume (m³) in each material layer of a wall (across its Y, from the exterior face) or a floor (from the top). */
function layerShares(w, e, layers, base, overlap) {
  if (layers.length < 2) return [];
  const b = base.bounds(), axis = e.kind === 'wall' ? 1 : 2, total = layers.reduce((s, l) => s + l.t, 0);
  if (!(total > 0)) return [];
  let fromHigh = true;
  if (e.kind === 'wall') fromHigh = String(w.readPset(e.id, 'CadCraft_Wall')?.ExteriorSide || 'left').toLowerCase() !== 'right';
  const k = (b.max[axis] - b.min[axis]) / total;
  let at = 0;
  return layers.map((l) => {
    const lo = b.min.map((v) => v - 10), hi = b.max.map((v) => v + 10), from = at * k, to = (at + l.t) * k;
    at += l.t;
    lo[axis] = fromHigh ? b.max[axis] - to : b.min[axis] + from;
    hi[axis] = fromHigh ? b.max[axis] - from : b.min[axis] + to;
    if (!(hi[axis] - lo[axis] > 0.01)) return 0;
    const r = boolean('INTERSECTION', overlap, boxMesh(lo, hi));
    return r && !r.isEmpty ? Math.abs(r.volume()) / 1e9 : 0;
  });
}
/** Cut one loser by its winners, in turn. */
function cutLoser(w, e, winners, key) {
  const lp = get(w, e.id).ObjectPlacement.value, I = inv4(frameOfElement(w, e.id));
  const base = bodyIn(w, e.id, I);
  if (base.isEmpty || !hasManifold()) return;
  // the winners' bodies are read before any of the openings is put on: a winner may be cut by others
  const bodies = winners.map((x) => ({ x, mesh: bodyIn(w, x.id, I) }));
  let carve = base;
  const b0 = base.bounds(), normal = e.kind === 'wall' ? 1 : e.kind === 'floor' ? 2 : -1;
  const layers = normal >= 0 ? layersOfHost(w, e.id).layers : [];   // once: it reads the walls
  for (const { x, mesh } of bodies) {
    if (mesh.isEmpty || !boxesMeet(carve.bounds(), mesh.bounds(), 1)) continue;
    const overlap = boolean('INTERSECTION', carve, mesh);
    if (!overlap || overlap.isEmpty || !(Math.abs(overlap.volume()) > TINY)) continue;
    const volume = Math.abs(overlap.volume()) / 1e9;
    const cutter = boolean('INTERSECTION', grow(carve, 1), mesh) || overlap;   // out past the faces, so no face is shared with them
    const ob = overlap.bounds();
    const through = normal >= 0 && ob.min[normal] <= b0.min[normal] + 0.5 && ob.max[normal] >= b0.max[normal] - 0.5;
    const area = through ? volume / ((b0.max[normal] - b0.min[normal]) / 1000) : 0;
    const shares = normal >= 0 ? layerShares(w, e, layers, base, overlap) : [];
    carve = boolean('DIFFERENCE', carve, mesh) || carve;
    const olp = w.make('IFCLOCALPLACEMENT', w.H(lp), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
    const oid = w.make('IFCOPENINGELEMENT', w.guid(), w.ownerHistory(), w.L(tr('model.join.opening')), null, w.L(JOIN_TYPE), w.H(olp), null, null, ...(w.v4 ? ['RECESS'] : []));
    const body = meshBody(w, cutter);
    w.setShape(oid, [w.rep('body', 'Body', body.type, body.items)]);
    w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(e.id), w.H(oid));
    w.upsertPset(oid, JOIN_OPEN_PSET, [['Winner', 'IFCIDENTIFIER', x.guid], ['Element', 'IFCIDENTIFIER', e.guid], ['Volume', 'IFCVOLUMEMEASURE', round(volume, 6)],
      ['Area', 'IFCAREAMEASURE', round(area, 6)], ['Layers', 'IFCTEXT', shares.map((v) => round(v, 6)).join(',')], ['Key', 'IFCIDENTIFIER', key]]);
  }
}

const anyJoin = (w) => {
  const pj = projectOf(w);
  return pj !== undefined && w.readPset(pj, JOIN_PSET) !== null;
};
const hasCutters = (w) => safe(w, 'IFCGROUP').some((id) => w.readPset(id, 'CadCraft_Cutter'));
/** Before a step is followed: the losers get their own numbers back. With cutting solids in the model the join openings go too,
 *  so a cutting solid measures what it takes from the whole element; syncJoins makes them again. */
export function unsyncJoins(w) {
  if (!anyJoin(w)) return;
  restoreQuantities(w, joinElements(w));
  if (hasCutters(w)) { const all = joinOpenings(w); if (all.length) w.dropProduct(all.map((o) => o.id)); }
}
/** After everything has settled: every active join has its opening, made again only where something it depends on changed. */
export function syncJoins(w) {
  const R = { made: 0, kept: 0, dropped: 0 };
  if (!anyJoin(w)) return R;
  const E = joinElements(w), all = readJoins(w), list = all.filter((j) => E.has(j.a) && E.has(j.b));
  if (list.length !== all.length) writeJoins(w, list);   // a deleted element takes its joins with it
  restoreQuantities(w, E);
  const winners = new Map();   // loser guid → winners, in the order of the record
  for (const j of list) { const l = loserOf(j); if (!winners.has(l)) winners.set(l, []); winners.get(l).push(E.get(j.wins)); }
  const H = w.hostIndex(), sigs = new Map(), sig = (e) => { if (!sigs.has(e.id)) sigs.set(e.id, signature(w, e.id, H)); return sigs.get(e.id); };
  const have = new Map();   // loser guid → its openings
  const lost = [];
  for (const o of joinOpenings(w)) {
    const e = E.get(o.loser);
    if (!e || e.id !== o.host || !winners.has(o.loser)) { lost.push(o); continue; }   // unjoined, switched, or brought along by a copy
    if (!have.has(o.loser)) have.set(o.loser, []);
    have.get(o.loser).push(o);
  }
  const keys = new Map(), dirty = new Set();
  for (const [g, ws] of winners) {
    const key = hash(sig(E.get(g)) + '#' + ws.map((x) => x.guid + ':' + sig(x)).join('#'));
    keys.set(g, key);
    const mine = have.get(g) || [];
    // no opening is also right for a pair that is apart or only touches: told by the key kept on the element
    const was = mine.length ? mine[0].key : String(w.readPset(E.get(g).id, JOIN_DEDUCT_PSET)?.Idle || '');
    if (was !== key || mine.some((o) => o.key !== key || !ws.some((x) => x.guid === o.winner))) dirty.add(g);
  }
  // a winner that is cut itself must be read whole
  for (const g of dirty) for (const x of winners.get(g)) if (have.has(x.guid)) dirty.add(x.guid);
  const drop = [...lost, ...[...dirty].flatMap((g) => have.get(g) || [])];
  if (drop.length) { w.dropProduct(drop.map((o) => o.id)); R.dropped = drop.length; }
  // every winner's body is read before any new opening is put on: cut the winners last
  const order = [...dirty], rank = (g, seen = new Set()) => { if (seen.has(g)) return 0; seen.add(g); return 1 + Math.max(0, ...order.filter((o) => (winners.get(o) || []).some((x) => x.guid === g)).map((o) => rank(o, seen))); };
  const ranks = new Map(order.map((g) => [g, rank(g)]));
  order.sort((a, b) => ranks.get(a) - ranks.get(b));
  for (const g of order) {
    try { cutLoser(w, E.get(g), winners.get(g), keys.get(g)); } catch (e) { console.warn('join:', e); }   // i18n-ignore: a console note
  }
  const now = new Map();
  for (const o of joinOpenings(w)) { if (!now.has(o.loser)) now.set(o.loser, []); now.get(o.loser).push(o); }
  for (const g of winners.keys()) {
    const e = E.get(g), mine = now.get(g) || [];
    if (dirty.has(g)) R.made += mine.length; else R.kept += mine.length;
    if (mine.length) takeQuantities(w, e, mine.reduce((s, o) => s + o.volume, 0), mine.reduce((s, o) => s + o.area, 0));
    else w.upsertPset(e.id, JOIN_DEDUCT_PSET, [['Idle', 'IFCIDENTIFIER', keys.get(g)]]);
  }
  return R;
}
/** After a delete that is not a building-tool step (ifc-edit.js removeElements): → a journal to join to the delete's, or null. */
export function followJoins(W, api, mid) {
  if (!safe({ api, mid }, 'IFCPROJECT').length) return null;
  const w = new ModelWriter(W, api, mid);
  if (!anyJoin(w)) return null;
  return w.run((x) => { unsyncJoins(x); syncJoins(x); return {}; }).journal;
}

/** What the joins and the cutting solids took, per element, for the schedules (cut: cutters-model.js cutVolumes).
 *  → { map: Map(id → { cut, add, net, area }), any: does a join count in it } */
export function withJoinCuts(w, cut, list) {
  const joins = joinCuts(w), map = new Map(cut);
  let any = false;
  for (const id of list) {
    const j = joins.get(id);
    if (!j) continue;
    const c = map.get(id) || { cut: 0, add: 0, area: 0 }, rec = w.readPset(id, JOIN_DEDUCT_PSET);
    map.set(id, { cut: c.cut + j.volume, add: c.add || 0, net: Number(rec?.Written ?? c.net ?? 0), area: (c.area || 0) + j.area });
    any = true;
  }
  return { map, any };
}

/** Per element: what its joins took, for the layer quantities and the property panel. → Map(id → { volume m³, area m², layers m³[] }) */
export function joinCuts(w) {
  const out = new Map();
  for (const o of joinOpenings(w)) {
    if (o.host === null || isDeleted(w.api, w.mid, o.id)) continue;
    const c = out.get(o.host) || { volume: 0, area: 0, layers: [] };
    c.volume += o.volume; c.area += o.area;
    o.layers.forEach((v, i) => { c.layers[i] = (c.layers[i] || 0) + v; });
    out.set(o.host, c);
  }
  return out;
}

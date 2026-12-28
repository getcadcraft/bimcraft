/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-system.js: a beam system (MW.1794): an outline filled with parallel beams, kept as one element that lays itself out again.
 * No DOM: tools/bimcraft-test/beam-system-test.mjs runs it in Node. Millimetres, in the level's own plan axes.
 *
 * ONE IfcElementAssembly (USERDEFINED, ObjectType "Beam system"), contained in its level, aggregates ordinary IfcBeams written by
 * model-beams.js, so schedules and the IFC export read each beam once. The beams are parts of the assembly, not contained in the level.
 *   SYSTEM_PSET = 'CadCraft_BeamSystem' on the assembly: Record (the data as JSON text), Count, Dropped, Sig (what the layout was made from)
 *   MEMBER_PSET = 'CadCraft_BeamSystemMember' on each beam: System (the assembly's GlobalId), Key ("line-piece": the same line keeps its beam)
 * record: { host ('' or a floor's GlobalId: the outline follows it), poly, holes, mode 'spacing'|'count', spacing, count,
 *   direction 'edge'|'angle', angle, start, endOffset, minLen, shape, width, depth, section, material, profileId,
 *   top 'floor' (beam tops under the host floor) | 'level' (the level above) | 'fixed', topLevel, topOffset, height }
 *
 *   readBeamSystems(w) · floorsFor(w, storey) / floorByGuid(w, guid) → { guid, storey, poly, holes, offset, thickness }
 *   placeBeamSystem({ storey, rec }) → op · changeBeamSystem(guid, ch) → op · removeBeamSystems(guids) → op
 *   syncBeamSystems(w) → n laid again (the host floor changed or went); model-ops.js op() runs it after every change
 * Errors: struct.err.beamsystem.{none,many,outline,gone}.
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readDrawnFloors, polyProblem } from './model-floors.js';
import { readDerived, storeyLoops } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { floorOpenings } from './res-framing.js';
import { writeBeamIn, remakeBeam, BEAM_DEFAULTS, SYSTEM_PSET, MEMBER_PSET } from './model-beams.js';
import { MATERIALS } from './struct-types.js';
import { systemLayout, MIN_SPACING, MIN_PIECE, MAX_LINES } from './beam-system-layout.js';

export { SYSTEM_PSET, MEMBER_PSET };
export const SYSTEM_DEFAULTS = { host: '', poly: [], holes: [], mode: 'spacing', spacing: 600, count: 7, direction: 'edge', angle: 0, start: 300, endOffset: 0, minLen: 300,
  shape: 'rect', width: BEAM_DEFAULTS.width, depth: BEAM_DEFAULTS.depth, section: '', material: 'concrete', profileId: '', top: 'level', topLevel: '', topOffset: 0, height: BEAM_DEFAULTS.height };
const WORD = 'Beam system';   // i18n-ignore: IFC ObjectType and Name (a person renames it)
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const num = (v, d, lo, hi) => { const n = v === null || v === '' || v === undefined ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const ring = (r) => (Array.isArray(r) ? r.filter((p) => p && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))).map((p) => [Number(p[0]), Number(p[1])]) : []);

/** A whole record with every field in range; unknown fields are dropped. */
export function cleanRecord(r = {}) {
  const D = SYSTEM_DEFAULTS;
  return {
    host: String(r.host || ''), poly: ring(r.poly), holes: (r.holes || []).map(ring).filter((h) => h.length >= 3),
    mode: r.mode === 'count' ? 'count' : 'spacing', spacing: num(r.spacing, D.spacing, MIN_SPACING, 1e6), count: Math.round(num(r.count, D.count, 1, MAX_LINES)),
    direction: r.direction === 'angle' ? 'angle' : 'edge', angle: num(r.angle, 0, -360, 360), start: num(r.start, D.start, 0, 1e7), endOffset: num(r.endOffset, 0, 0, 1e6), minLen: num(r.minLen, D.minLen, MIN_PIECE, 1e7),
    shape: r.shape === 'steel' ? 'steel' : r.shape === 'profile' ? 'profile' : 'rect', width: num(r.width, D.width, 10, 1e5), depth: num(r.depth, D.depth, 10, 1e5), section: String(r.section || ''),
    material: MATERIALS.includes(r.material) ? r.material : 'concrete', profileId: String(r.profileId || ''),
    top: r.top === 'floor' || r.top === 'fixed' ? r.top : 'level', topLevel: String(r.topLevel || ''), topOffset: num(r.topOffset, 0, -1e6, 1e6), height: num(r.height, D.height, -1e7, 1e7),
  };
}

// ---- the host floors ----
/** The outline and holes a floor has now, or null when it has none (a floor from walls whose room is open). */
function drawnInfo(f) { return { guid: f.guid, storey: f.storey, poly: f.points, holes: f.openings.map((o) => o.points), offset: f.offset, thickness: f.thickness }; }
function derivedInfo(w, f, cache) {
  let loop = f.held;
  if (!loop) {
    const L = cache.get(f.storey) || cache.set(f.storey, storeyLoops(w, f.storey)).get(f.storey);
    loop = loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
  }
  if (!loop?.poly) return null;
  return { guid: f.guid, storey: f.storey, poly: loop.poly, holes: [...(loop.holes || []), ...floorOpenings(w, f.id)], offset: f.offset, thickness: f.thickness };
}
export function floorByGuid(w, guid, cache = new Map()) {
  const d = readDrawnFloors(w).find((f) => f.guid === guid);
  if (d) return drawnInfo(d);
  const f = readDerived(w).floors.find((x) => x.guid === guid);
  return f ? derivedInfo(w, f, cache) : null;
}
export function floorsFor(w, storey) {
  const cache = new Map(), out = readDrawnFloors(w, storey).map(drawnInfo), have = new Set(out.map((f) => f.guid));
  for (const f of readDerived(w).floors) if (f.storey === storey && !have.has(f.guid)) { const i = derivedInfo(w, f, cache); if (i) out.push(i); }
  return out;
}

// ---- reading ----
function relOf(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return rid; }
  return null;
}
function partsOf(w, id) {
  const rid = relOf(w, id);
  if (rid === null) return [];
  const out = [];
  for (const h of w.api.GetLine(w.mid, rid, false).RelatedObjects || []) {
    const ps = w.readPset(h.value, MEMBER_PSET);
    if (ps) out.push({ id: h.value, guid: val(w.api.GetLine(w.mid, h.value, false).GlobalId), key: String(ps.Key || '') });
  }
  return out;
}
export function readBeamSystems(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCELEMENTASSEMBLY'); } catch (e) { return out; }
  if (!list.length) return out;
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, SYSTEM_PSET);
    if (!ps) continue;
    let rec = null;
    try { rec = cleanRecord(JSON.parse(String(ps.Record || ''))); } catch (e) { rec = null; }
    if (!rec) continue;
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id) ?? null, rec, dropped: Number(ps.Dropped) || 0, sig: String(ps.Sig || ''), parts: partsOf(w, id) });
  }
  return out;
}

// ---- writing ----
/** The beam fields' top for this record on this level. */
function topFields(w, rec, storey, host) {
  if (rec.top === 'floor' && host) return { topLevel: '', height: host.offset - host.thickness, topOffset: rec.topOffset };
  if (rec.top === 'level') {
    const levels = readLevels(w), me = levels.find((l) => l.id === storey);
    const chosen = levels.find((l) => l.guid === rec.topLevel && me && l.elevation > me.elevation);
    const up = chosen || levels.filter((l) => me && l.elevation > me.elevation).sort((a, b) => a.elevation - b.elevation)[0];
    if (up) return { topLevel: up.guid, height: rec.height, topOffset: rec.topOffset };
  }
  return { topLevel: '', height: rec.height, topOffset: 0 };
}
function hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16); }
function planFor(w, rec, storey, host) {
  const L = systemLayout(rec.poly, rec.holes, rec), top = topFields(w, rec, storey, host);
  const sig = hash(JSON.stringify([L.beams.map((b) => [b.key, ...b.a.map((v) => Math.round(v)), ...b.b.map((v) => Math.round(v))]), host ? [top.height, top.topLevel] : 0]));
  return { L, top, sig };
}

function writeSystem(w, { id = null, storey, rec: recIn, old = null, follow = false }) {
  const rec = { ...recIn };
  let host = null;
  if (rec.host) {
    host = floorByGuid(w, rec.host);
    if (host) { rec.poly = host.poly; rec.holes = host.holes; storey = host.storey; }
    else if (!w.byGuid(rec.host)) {   // the floor is gone: the beams stay on the outline it last had, at the height they had
      rec.host = '';
      if (rec.top === 'floor') rec.top = 'fixed';
    }
  }
  if (polyProblem(rec.poly)) refuse('struct.err.beamsystem.outline');
  const { L, top, sig } = planFor(w, rec, storey, host);
  if (L.capped) refuse('struct.err.beamsystem.many');
  if (!L.beams.length && !follow) refuse('struct.err.beamsystem.none');
  if (rec.top === 'floor' && host) rec.height = top.height;
  if (top.topLevel) rec.topLevel = top.topLevel;
  const st = w.api.GetLine(w.mid, storey, false);
  let existing = new Map();
  const stale = [];
  if (id === null) {
    const args = [w.guid(), w.ownerHistory(), w.L(WORD), null, w.L(WORD), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'SITE', 'USERDEFINED'];
    id = w.make('IFCELEMENTASSEMBLY', ...args);
    w.contain(id, storey);
  } else {
    const parts = partsOf(w, id);
    if (old && old.storey !== storey) { moveStorey(w, id, storey); stale.push(...parts.map((p) => p.id)); }   // the host went to another level: new beams there
    else existing = new Map(parts.map((p) => [p.key, p.id]));
  }
  const guid = val(w.api.GetLine(w.mid, id, false).GlobalId);
  const spec = { shape: rec.shape, width: rec.width, depth: rec.depth, section: rec.section || (rec.shape === 'steel' ? BEAM_DEFAULTS.section : ''), material: rec.shape === 'steel' ? 'steel' : rec.material, profileId: rec.profileId || undefined, ...top };
  const kids = [], keep = new Set();
  for (const b of L.beams) {
    const beam = { ...BEAM_DEFAULTS, ...spec, storey, a: b.a, b: b.b, bulge: 0, endRise: 0, blockouts: [], cutA: '', cutB: '' };
    const had = existing.get(b.key);
    const bid = had !== undefined ? remakeBeam(w, { ...beam, id: had }) : writeBeamIn(w, { ...beam, part: true });
    if (had === undefined) w.upsertPset(bid, MEMBER_PSET, [['System', 'IFCIDENTIFIER', guid], ['Key', 'IFCIDENTIFIER', b.key]]);
    kids.push(bid); keep.add(b.key);
  }
  const gone = [...stale, ...[...existing].filter(([k]) => !keep.has(k)).map(([, v]) => v)];
  if (gone.length) w.dropProduct(gone);
  const rid = relOf(w, id);
  if (!kids.length) { if (rid !== null) deleteLine(w.api, w.mid, rid); }
  else if (rid === null) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(id), kids.map((k) => w.H(k)));
  else { const r = w.touch(rid); r.RelatedObjects = kids.map((k) => w.H(k)); w.write(r); }
  w.upsertPset(id, SYSTEM_PSET, [['Record', 'IFCTEXT', JSON.stringify(round3(rec))], ['Count', 'IFCINTEGER', kids.length], ['Dropped', 'IFCINTEGER', L.dropped], ['Sig', 'IFCIDENTIFIER', sig]]);
  w.noteGuid(guid, id);
  return { id, guid, count: kids.length, dropped: L.dropped };
}
const round3 = (rec) => ({ ...rec, poly: rec.poly.map((p) => p.map((v) => round(v, 3))), holes: rec.holes.map((h) => h.map((p) => p.map((v) => round(v, 3)))) });
function moveStorey(w, id, storey) {
  for (const rid of ids(w.api, w.mid, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = w.api.GetLine(w.mid, rid, false), list = r.RelatedElements || [];
    if (!list.some((h) => h.value === id)) continue;
    const rest = list.filter((h) => h.value !== id);
    if (!rest.length) deleteLine(w.api, w.mid, rid);
    else { const l = w.touch(rid); l.RelatedElements = rest; w.write(l); }
  }
  w.contain(id, storey);
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value;
  if (lp) { const l = w.touch(lp); l.PlacementRelTo = w.api.GetLine(w.mid, storey, false).ObjectPlacement; w.write(l); }
}

/** storey = the level's GlobalId (a hosted system stands on its floor's level whatever is given). */
export function placeBeamSystem({ storey, rec }) {
  const clean = cleanRecord(rec);
  return op((w) => {
    const st = storey ? w.byGuid(storey) : null;
    if (!st && !clean.host) refuse('model.err.nolevel');
    const r = writeSystem(w, { storey: st, rec: clean });
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]), system: r };
  });
}
export function changeBeamSystem(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readBeamSystems(w).find((x) => x.guid === guid);
    if (!cur) refuse('struct.err.beamsystem.gone');
    const r = writeSystem(w, { id: cur.id, storey: cur.storey, rec: cleanRecord({ ...cur.rec, ...c }), old: cur });
    return { id: r.id, ids: [r.id], made: new Map(), system: r };
  });
}
export function removeBeamSystems(guids) {
  return op((w) => {
    const list = readBeamSystems(w).filter((x) => guids.includes(x.guid));
    if (list.length) w.dropProduct(list.flatMap((x) => [x.id, ...x.parts.map((p) => p.id)]));
    return { id: null, ids: [] };
  });
}
/** Systems on a floor that changed since they were laid out are laid again. */
export function syncBeamSystems(w) {
  let n = 0, list = [];
  try { list = readBeamSystems(w); } catch (e) { return 0; }
  for (const s of list) {
    if (!s.rec.host) continue;
    try {
      const host = floorByGuid(w, s.rec.host);
      if (!host && w.byGuid(s.rec.host)) continue;   // the floor has no outline just now (its room is open): the beams stay as they are
      if (host && host.storey === s.storey && planFor(w, { ...s.rec, poly: host.poly, holes: host.holes }, host.storey, host).sig === s.sig) continue;
      writeSystem(w, { id: s.id, storey: s.storey, rec: s.rec, old: s, follow: true });
      n++;
    } catch (e) { console.error(e); }   // one system that cannot be laid never stops the change that was made
  }
  return n;
}

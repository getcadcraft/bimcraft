/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plantsteel-bim.js: a pipe rack as IFC steel in BimCraft (0.13 FX.745 P6a, lane plant-steel). No DOM: tools/bimcraft-test/test-plant-rack.mjs runs it in Node.
 *
 * The generator is plantsteel/plantsteel.js (lib/plantsteel, copied byte for byte by tools/plantsteel/sync.mjs). This module writes what it makes: one
 * IfcElementAssembly (USERDEFINED, ObjectType "Pipe rack" or "Platform") that aggregates ONE IfcColumn, IfcBeam or IfcMember per generated member, so the frame
 * analysis (analysis-bim.js: IfcBeam, IfcColumn, IfcMember, an extruded section on its axis) reads every one of them. Braces are IfcMember (.BRACE.).
 *
 *   PLANT_PSET = 'CadCraft_PlantSteel' on the assembly: Kind ('rack' | 'platform'), Record (the record as JSON text), Level
 *   MEMBER_PSET = 'CadCraft_PlantMember' on each member: Plant (the assembly's GlobalId), Key ("C-2-A", "B-T1-3", "S-T1-A-2", "BR-2-A-1" ...), Role ("Tier beam"), Grade
 *   Names: "<Role> <Key>" ("Tier beam B-T1-3"): the tier beams are ordinary IfcBeam elements a pipe support can find and bear on (the Plant add-on).
 *
 *   readPlants(w) -> [{ id, guid, storey, kind, rec, parts: [{ id, guid, key }] }]
 *   placePlant({ storey, rec }) -> op (one undo step)       rec: a plantsteel record of kind rack or platform, plan coordinates, z relative to the level
 *   changePlant(guid, rec) -> op                            the members are changed by key: the same IfcBeam / IfcColumn stays the same element (its GlobalId), a key that is gone is removed
 *   removePlants(guids) -> op
 *   generate(rec) -> the generator's answer with this module's section lookup (the dialog's preview and the tests use it)
 * Placement: a member's reference line is its centroid line: a generated member positioned 'top' (a beam whose top of steel is at the tier height) is carried down by half its
 * section depth, and the end of a brace that lands on a tier beam is carried to that beam's centroid line, so the analysis finds every joint on the members' axes.
 * Guard rails, ladders and deck panels are not written here in 0.13 (a platform's deck and its guards stay in DetailCraft): a platform writes its members only.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { memberSpec, profileDef, setTyping, setWeight } from './struct-types.js';
import { build as plantBuild, clean as plantClean } from './plantsteel/plantsteel.js';

export const PLANT_PSET = 'CadCraft_PlantSteel';
export const MEMBER_PSET = 'CadCraft_PlantMember';
const refuse = (key, vars) => { throw Object.assign(new Error(key), { key, vars }); };
const KINDS = ['rack', 'platform'];
const CLS = { beam: ['IFCBEAM', 'IFCBEAMTYPE', 'BEAM', 'Pset_BeamCommon', 'Qto_BeamBaseQuantities'], column: ['IFCCOLUMN', 'IFCCOLUMNTYPE', 'COLUMN', 'Pset_ColumnCommon', 'Qto_ColumnBaseQuantities'], brace: ['IFCMEMBER', 'IFCMEMBERTYPE', 'BRACE', 'Pset_MemberCommon', 'Qto_MemberBaseQuantities'] };

/** The generator's profile lookup from BimCraft's section catalogue (shapes/sections.js). */
export function profileOf(name) {
  try { const s = memberSpec({ shape: 'steel', section: name }); return { name: s.section, depth: s.depth, width: s.width, mass: s.mass, kind: s.rec.kind }; } catch (e) { return null; }
}
export function generate(rec) { return plantBuild(rec, { profileOf, lookup: null }); }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = len(a); return [a[0] / n, a[1] / n, a[2] / n]; };

/**
 * The member's section axes along its direction d for a roll of `rot` degrees, as DetailCraft turns them (geom.js frame): at no roll u (across) = up x d and v (depth) = d x u
 * for anything not upright; for an upright member u = (0,-1,0) and v = (1,0,0); the roll turns u and v about d. IFC: the profile's X is u, its Y is v, its Z runs along d.
 */
export function sectionAxes(d, rot) {
  const upright = Math.abs(d[0]) < 1e-9 && Math.abs(d[1]) < 1e-9;
  const u0 = upright ? [0, -1, 0] : unit(cross([0, 0, 1], d));
  const v0 = cross(d, u0);
  const r = (rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return { u: add(mul(u0, c), mul(v0, s)), v: add(mul(u0, -s), mul(v0, c)) };
}

/** The reference line of a generated member: its centroid line, and the members' ends that land on a tier beam carried to that beam's centroid line. */
function lines(rec, gen) {
  const tierD = rec.kind === 'rack' ? rec.tiers.map((t) => (profileOf(t.beamSection)?.depth || 0)) : [];
  const tierZ = rec.kind === 'rack' ? rec.tiers.map((t) => rec.baseZ + t.z) : [];
  const out = new Map();
  for (const g of gen.members) {
    const prof = profileOf(g.profile);
    let A = g.start.slice(), B = g.end.slice();
    const d = unit(sub(B, A)), ax = sectionAxes(d, g.rotation);
    const depth = prof ? prof.depth : 0;
    if (g.position === 'top') { const s = mul(ax.v, -depth / 2); A = add(A, s); B = add(B, s); }
    else if (g.position === 'bottom') { const s = mul(ax.v, depth / 2); A = add(A, s); B = add(B, s); }
    if (g.type === 'brace') {   // a brace lands on the column line at a tier height: that is the tier beam's centroid line
      for (const P of [A, B]) for (let k = 0; k < tierZ.length; k++) if (Math.abs(P[2] - tierZ[k]) < 1) P[2] = tierZ[k] - tierD[k] / 2;
    }
    out.set(g.key, { A, B });
  }
  return out;
}

export function readPlants(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCELEMENTASSEMBLY'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, PLANT_PSET);
    if (!ps) continue;
    let rec = null;
    try { rec = plantClean(JSON.parse(String(ps.Record || ''))); } catch (e) { rec = null; }
    if (!rec || !KINDS.includes(rec.kind)) continue;
    const l = w.api.GetLine(w.mid, id, false);
    out.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, kind: rec.kind, rec, parts: partsOf(w, id) });
  }
  return out;
}
function relOf(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return rid; }
  return null;
}
function partsOf(w, id) {
  const rid = relOf(w, id);
  if (rid === null) return [];
  const r = w.api.GetLine(w.mid, rid, false), out = [];
  for (const h of r.RelatedObjects || []) {
    const p = w.api.GetLine(w.mid, h.value, false);
    const ps = w.readPset(h.value, MEMBER_PSET);
    if (p && ps) out.push({ id: h.value, guid: val(p.GlobalId), key: String(ps.Key || '') });
  }
  return out;
}

function writeMember(w, lp, g, line, plantGuid, existing) {
  const [cls, typeCls, predefined, commonPset, qto] = CLS[g.type];
  const spec = memberSpec({ shape: 'steel', section: g.profile }, w);
  const A = line.A, B = line.B, L = len(sub(B, A));
  if (!(L >= 50)) refuse('struct.err.beam.short');
  const d = unit(sub(B, A)), ax = sectionAxes(d, g.rotation);
  const name = w.L((g.role || cls) + ' ' + g.key);
  let id = existing;
  if (id === undefined || id === null) {
    const args = [w.guid(), w.ownerHistory(), name, null, null, w.H(w.placeAt(lp, A[0], A[1], A[2], 0)), null, null];
    if (w.v4) args.push(predefined);
    id = w.make(cls, ...args);
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, A[0], A[1], A[2], 0);
    const l = w.touch(id); l.Name = name; w.write(l);
  }
  const frame = w.axisFrame([0, 0, 0], d, ax.u);
  w.setShape(id, [
    w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(profileDef(w, spec), frame, L)]),
    w.rep('axis', 'Axis', 'Curve3D', [w.polyline3([[0, 0, 0], [B[0] - A[0], B[1] - A[1], B[2] - A[2]]])]),
  ]);
  setTyping(w, id, { cls: typeCls, predefined, name: spec.name, spec, material: 'steel', cardinal: 5 });
  const common = [['Reference', 'IFCIDENTIFIER', spec.name], ['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]];
  if (g.type === 'beam') common.splice(1, 0, ['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(L))], ['Slope', 'IFCPLANEANGLEMEASURE', 0]);
  w.upsertPset(id, commonPset, common);
  w.upsertQto(id, qto, [['Length', 'length', L], ['CrossSectionArea', 'area', spec.area], ['NetVolume', 'volume', spec.area * L]]);
  if (spec.mass > 0) setWeight(w, id, qto, spec.mass * L / 1000);
  w.upsertPset(id, MEMBER_PSET, [['Plant', 'IFCIDENTIFIER', plantGuid], ['Key', 'IFCIDENTIFIER', g.key], ['Role', 'IFCLABEL', g.role || ''], ['Grade', 'IFCLABEL', g.material || '']]);
  return id;
}

/** Writes (or rewrites) one record inside a writer: the assembly and its members, by key. */
function writePlant(w, { id = null, guid = null, storey, rec }) {
  const res = generate(rec);
  const bad = res.problems.find((p) => p.code === 'section' || p.code === 'record');
  if (bad) refuse('struct.err.section', bad.fills);
  const L = lines(rec, res);
  const st = w.api.GetLine(w.mid, storey, false);
  const word = rec.kind === 'platform' ? 'Platform' : 'Pipe rack';   // i18n-ignore: IFC ObjectType
  let existing = new Map();
  if (id === null) {
    guid = guid || w.guid();
    id = w.make('IFCELEMENTASSEMBLY', guid, w.ownerHistory(), w.L(word), null, w.L(word), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'SITE', 'USERDEFINED');
    w.contain(id, storey);
  } else {
    existing = new Map(partsOf(w, id).map((p) => [p.key, p.id]));
  }
  const g0 = val(w.api.GetLine(w.mid, id, false).GlobalId);
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement.value;
  const kids = [], keep = new Set();
  for (const g of res.members) {
    const mid = writeMember(w, lp, g, L.get(g.key), g0, existing.get(g.key));
    kids.push(mid); keep.add(g.key);
  }
  const gone = [...existing].filter(([k]) => !keep.has(k)).map(([, v]) => v);
  if (gone.length) w.dropProduct(gone);
  const rid = relOf(w, id);
  if (rid === null) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(id), kids.map((k) => w.H(k)));
  else { const r = w.touch(rid); r.RelatedObjects = kids.map((k) => w.H(k)); w.write(r); }
  w.upsertPset(id, PLANT_PSET, [['Kind', 'IFCLABEL', rec.kind], ['Record', 'IFCTEXT', JSON.stringify(rec)], ['Members', 'IFCINTEGER', res.members.length]]);
  w.noteGuid(g0, id);
  return { id, guid: g0, members: res.members.length, removed: gone.length };
}

export function placePlant(spec) {
  const rec = plantClean(spec.rec);
  if (!rec || !KINDS.includes(rec.kind)) refuse('rack.err.record');
  return op((w) => {
    const st = w.byGuid(spec.storey);
    if (!st) refuse('model.err.nolevel');
    const r = writePlant(w, { storey: st, rec, guid: spec.guid || null });
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]), plant: r };
  });
}

export function changePlant(guid, recIn) {
  const rec = plantClean(recIn);
  if (!rec || !KINDS.includes(rec.kind)) refuse('rack.err.record');
  return op((w) => {
    const cur = readPlants(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    if (cur.kind !== rec.kind) refuse('rack.err.record');
    const r = writePlant(w, { id: cur.id, storey: cur.storey, rec });
    return { id: r.id, ids: [r.id], made: new Map(), plant: r };
  });
}

export function removePlants(guids) {
  return op((w) => {
    const list = readPlants(w).filter((x) => guids.includes(x.guid));
    if (list.length) w.dropProduct(list.flatMap((x) => [x.id, ...x.parts.map((p) => p.id)]));
    return { id: null, ids: [] };
  });
}

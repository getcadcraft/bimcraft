/* SPDX-License-Identifier: Apache-2.0 */
/**
 * portalframe-bim.js: a portal frame building as IFC members (0.14 MW.393). No DOM: tools/bimcraft-test/portalframe-test.mjs runs it in Node.
 *
 * The layout is portalframe.js. This module writes what it makes: ONE IfcElementAssembly (USERDEFINED, ObjectType "Portal frame building") that aggregates one IfcColumn, IfcBeam or
 * IfcMember per generated member (columns; rafters, truss chords, purlins, girts and eave struts as beams; haunch pieces, truss webs and bracing as members) and one IfcFooting per column
 * base, so schedules, the IFC export and the frame analysis (analysis-bim.js) read every piece as an ordinary element. It also makes one grid line per frame and two levels, Eave and Ridge.
 *
 *   PORTAL_PSET = 'CadCraft_PortalFrame' on the assembly: Record (the inputs as JSON text), Members, GridTags ("F1;F2"), LevelGuids ("eave;ridge")
 *   MEMBER_PSET = 'CadCraft_PortalMember' on each piece: Portal (the assembly's GlobalId), Key ("C-2-A", "P-3-A1"), Role
 *
 *   readPortals(w) -> [{ id, guid, storey, rec, parts: [{ id, guid, key }] }]
 *   portalSchedule(w) -> { columns, beams }: the building's (and released) pieces as rows for the Structure Columns and Beams schedules
 *   placePortal({ storey, rec }) -> op (one undo step)       changePortal(guid, rec) -> op (the same elements stay, by key)
 *   releasePortal(guid) -> op   the assembly goes, its pieces stay as loose elements      removePortals([guid]) -> op   the building and its pieces
 *   sectionSpec(name, material) -> spec    a steel section from the catalogue, or "WxD" (mm) for timber
 *   startSections(span, material) -> { frame, purlin }     the starting sizes (portalframe.js RULE); only a starting point, nothing is designed
 * The haunch is a diagonal piece (see portalframe.js). Member reference lines are centre lines; no cardinal offset is used so every joint is on the members' axes.
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { memberSpec, profileDef, setTyping, setWeight } from './struct-types.js';
import { familyRows } from './shapes/sections.js';
import { build as portalBuild, clean as portalClean } from './portalframe.js';
import { readLevels, addLevel, setLevel } from './model-levels.js';
import { mergeGridAxesIn } from './model-grids.js';
import { writeFooting, FOOTING_DEFAULTS } from './model-footings.js';

export const PORTAL_PSET = 'CadCraft_PortalFrame';
export const MEMBER_PSET = 'CadCraft_PortalMember';
const refuse = (key, vars) => { throw Object.assign(new Error(key), { key, vars }); };
const CLS = { beam: ['IFCBEAM', 'IFCBEAMTYPE', 'BEAM', 'Pset_BeamCommon', 'Qto_BeamBaseQuantities'], column: ['IFCCOLUMN', 'IFCCOLUMNTYPE', 'COLUMN', 'Pset_ColumnCommon', 'Qto_ColumnBaseQuantities'], brace: ['IFCMEMBER', 'IFCMEMBERTYPE', 'BRACE', 'Pset_MemberCommon', 'Qto_MemberBaseQuantities'] };
const WORD = 'Portal frame building';   // i18n-ignore: IFC ObjectType

/** A steel catalogue section, or a timber "WxD" size in millimetres. */
export function sectionSpec(text, material, w = null) {
  if (material === 'timber') {
    const m = /^\s*(\d+(?:\.\d+)?)\s*[x*×]\s*(\d+(?:\.\d+)?)\s*$/i.exec(String(text || ''));
    if (!m || !(Number(m[1]) >= 10) || !(Number(m[2]) >= 10)) refuse('portal.err.size');
    return memberSpec({ shape: 'rect', width: Number(m[1]), depth: Number(m[2]), material: 'timber' }, w);
  }
  return memberSpec({ shape: 'steel', section: text }, w);
}
/** The stated rule (portalframe.js RULE): a steel frame section about span/60 deep, the nearest IPE not smaller; a timber frame span/20 deep and 0.4 of it wide, to 10 mm. */
export function startSections(span, material) {
  if (material === 'timber') { const d = Math.max(100, Math.ceil(span / 20 / 10) * 10), b = Math.max(60, Math.ceil(d * 0.4 / 10) * 10); return { frame: b + 'x' + d, purlin: '60x' + Math.max(100, Math.min(240, Math.ceil(span / 80 / 10) * 10)), brace: '60x100' }; }
  const want = span / 60, rows = familyRows('IPE');
  return { frame: (rows.find((r) => r.d >= want) || rows[rows.length - 1]).name, purlin: span > 18000 ? 'UPN160' : 'UPN120', brace: 'UPN80' };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = len(a); return [a[0] / n, a[1] / n, a[2] / n]; };
/** The section's axes along d for a roll `rot` degrees: u across, v the depth (as plantsteel-bim.js). */
function axes(d, rot) {
  const upright = Math.abs(d[0]) < 1e-9 && Math.abs(d[1]) < 1e-9;
  const u0 = upright ? [0, -1, 0] : unit(cross([0, 0, 1], d)), v0 = cross(d, u0);
  const r = (rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return { u: [u0[0] * c + v0[0] * s, u0[1] * c + v0[1] * s, u0[2] * c + v0[2] * s], v: [-u0[0] * s + v0[0] * c, -u0[1] * s + v0[1] * c, -u0[2] * s + v0[2] * c] };
}

function relOf(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return rid; }
  return null;
}
function partsOf(w, id) {
  const rid = relOf(w, id);
  if (rid === null) return [];
  const out = [];
  for (const h of w.api.GetLine(w.mid, rid, false).RelatedObjects || []) {
    const p = w.api.GetLine(w.mid, h.value, false), ps = w.readPset(h.value, MEMBER_PSET);
    if (p && ps) out.push({ id: h.value, guid: val(p.GlobalId), key: String(ps.Key || '') });
  }
  return out;
}
export function readPortals(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCELEMENTASSEMBLY'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, PORTAL_PSET);
    if (!ps) continue;
    let rec = null;
    try { rec = portalClean(JSON.parse(String(ps.Record || ''))); } catch (e) { rec = null; }
    if (!rec) continue;
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id) ?? null, rec, parts: partsOf(w, id), gridTags: String(ps.GridTags || '').split(';').filter(Boolean), levelGuids: String(ps.LevelGuids || '').split(';').filter(Boolean) });
  }
  return out;
}

/** An element's quantities by name, in mm, mm² and kg. */
function quantitiesOf(w, id, name) {
  const out = {};
  for (const h of w.defNamed(id, name)?.line.Quantities || []) {
    const q = w.api.GetLine(w.mid, h.value, false);
    if (q?.LengthValue !== undefined && q.LengthValue !== null) out[val(q.Name)] = Number(val(q.LengthValue)) * w.unitMm;
    else if (q?.AreaValue !== undefined && q.AreaValue !== null) out[val(q.Name)] = Number(val(q.AreaValue)) * 1e6;
    else if (q?.WeightValue !== undefined && q.WeightValue !== null) out[val(q.Name)] = Number(val(q.WeightValue));
  }
  return out;
}
/**
 * The pieces the Structure schedules' own readers skip (they carry no CadCraft_Column / CadCraft_Beam set, so the Structure tools never remake a sloped rafter as a level beam):
 * every IfcColumn and IfcBeam with the portal piece set, released ones too. -> { columns: [row], beams: [row] }, row = { id, typeName, h and netLen (the length, mm), _s: { name, material, area (mm²), mass (kg/m) } }.
 */
export function portalSchedule(w) {
  const out = { columns: [], beams: [] };
  for (const [list, type, own] of [[out.columns, 'column', 'CadCraft_Column'], [out.beams, 'beam', 'CadCraft_Beam']]) {
    const [cls, , , common, qto] = CLS[type];
    let found = [];
    try { found = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of found) {
      if (!w.readPset(id, MEMBER_PSET) || w.readPset(id, own)) continue;
      const q = quantitiesOf(w, id, qto), name = String(w.readPset(id, common)?.Reference || ''), len = q.Length || 0;
      list.push({ id, typeName: name, h: len, netLen: len, _s: { name, material: q.GrossWeight > 0 ? 'steel' : 'timber', area: q.CrossSectionArea || 0, mass: len > 0 ? (q.GrossWeight || 0) * 1000 / len : 0 } });
    }
  }
  return out;
}

function writeMember(w, lp, g, specs, portalGuid, existing, angle) {
  const [cls, typeCls, predefined, commonPset, qto] = CLS[g.type];
  const spec = specs[g.sect];
  const A = g.a, B = g.b, L = len(sub(B, A));
  if (!(L >= 50)) refuse('struct.err.beam.short');
  const d = unit(sub(B, A));
  const rot = g.type === 'column' ? angle + 90 : 0;
  const ax = axes(d, rot);
  const name = w.L(g.role + ' ' + g.key);
  let id = existing;
  if (id === undefined || id === null) {
    const args = [w.guid(), w.ownerHistory(), name, null, null, w.H(w.placeAt(lp, A[0], A[1], A[2], 0)), null, null];
    if (w.v4) args.push(predefined);
    id = w.make(cls, ...args);
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, A[0], A[1], A[2], 0);
    const l = w.touch(id); l.Name = name; w.write(l);
  }
  w.setShape(id, [
    w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(profileDef(w, spec), w.axisFrame([0, 0, 0], d, ax.u), L)]),
    w.rep('axis', 'Axis', 'Curve3D', [w.polyline3([[0, 0, 0], [B[0] - A[0], B[1] - A[1], B[2] - A[2]]])]),
  ]);
  setTyping(w, id, { cls: typeCls, predefined, name: spec.name, spec, material: spec.material, cardinal: 5 });
  const common = [['Reference', 'IFCIDENTIFIER', spec.name], ['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]];
  if (g.type === 'beam') common.splice(1, 0, ['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(L))], ['Slope', 'IFCPLANEANGLEMEASURE', round(Math.atan2(Math.abs(B[2] - A[2]), Math.hypot(B[0] - A[0], B[1] - A[1])), 6)]);
  w.upsertPset(id, commonPset, common);
  w.upsertQto(id, qto, [['Length', 'length', L], ['CrossSectionArea', 'area', spec.area], ['NetVolume', 'volume', spec.area * L]]);
  if (spec.mass > 0) setWeight(w, id, qto, spec.mass * L / 1000);
  w.upsertPset(id, MEMBER_PSET, [['Portal', 'IFCIDENTIFIER', portalGuid], ['Key', 'IFCIDENTIFIER', g.key], ['Role', 'IFCLABEL', g.role]]);
  return id;
}

function writePortal(w, { id = null, storey, rec, old = null }) {
  const gen = portalBuild(rec);
  if (gen.problems.length) refuse('portal.err.record');
  const specs = {};
  for (const [k, f, mat] of [['col', 'colSection'], ['rafter', 'rafterSection'], ['purlin', 'purlinSection'], ['girt', 'girtSection'], ['brace', 'braceSection']]) specs[k] = sectionSpec(rec[f], rec.material, w), void mat;
  const st = w.api.GetLine(w.mid, storey, false);
  let existing = new Map();
  if (id === null) {
    id = w.make('IFCELEMENTASSEMBLY', w.guid(), w.ownerHistory(), w.L(WORD), null, w.L(WORD), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'SITE', 'USERDEFINED');
    w.contain(id, storey);
  } else existing = new Map(partsOf(w, id).map((p) => [p.key, p.id]));
  const guid = val(w.api.GetLine(w.mid, id, false).GlobalId);
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement.value;
  const kids = [], keep = new Set();
  for (const g of gen.members) { kids.push(writeMember(w, lp, g, specs, guid, existing.get(g.key), rec.angle)); keep.add(g.key); }
  for (const f of gen.footings) {
    const fid = writeFooting(w, { ...FOOTING_DEFAULTS, kind: 'pad', width: f.size, length: f.size, thickness: f.thickness, angle: rec.angle, top: 0, piles: 0, at: f.at, storey, id: existing.get(f.key) ?? null }, []);
    w.upsertPset(fid, MEMBER_PSET, [['Portal', 'IFCIDENTIFIER', guid], ['Key', 'IFCIDENTIFIER', f.key], ['Role', 'IFCLABEL', 'Footing']]);
    kids.push(fid); keep.add(f.key);
  }
  const gone = [...existing].filter(([k]) => !keep.has(k)).map(([, v]) => v);
  if (gone.length) w.dropProduct(gone);
  const rid = relOf(w, id);
  if (rid === null) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(id), kids.map((k) => w.H(k)));
  else { const r = w.touch(rid); r.RelatedObjects = kids.map((k) => w.H(k)); w.write(r); }
  // levels (Eave, Ridge) and one grid line per frame
  const elev = readLevels(w).find((l) => l.id === storey)?.elevation || 0;
  const levelGuids = old ? [...old.levelGuids] : [];
  gen.levels.forEach((lv, i) => {
    const want = elev + lv.z;
    if (levelGuids[i] && w.byGuid(levelGuids[i])) setLevel(w, levelGuids[i], { elevation: want, shiftAbove: false });
    else levelGuids[i] = addLevel(w, { name: lv.name, elevation: want, height: 1000 }).guid;
  });
  const gridTags = mergeGridAxesIn(w, storey, { remove: old ? old.gridTags : [], add: gen.grids });
  w.upsertPset(id, PORTAL_PSET, [['Record', 'IFCTEXT', JSON.stringify(rec)], ['Members', 'IFCINTEGER', gen.members.length], ['GridTags', 'IFCTEXT', gridTags.join(';')], ['LevelGuids', 'IFCTEXT', gen.levels.length ? levelGuids.join(';') : '']]);
  w.noteGuid(guid, id);
  return { id, guid, members: gen.members.length, removed: gone.length };
}

export function placePortal(spec) {
  const rec = portalClean(spec.rec);
  if (!rec) refuse('portal.err.record');
  return op((w) => {
    const st = w.byGuid(spec.storey);
    if (!st) refuse('model.err.nolevel');
    const r = writePortal(w, { storey: st, rec });
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]), portal: r };
  });
}
export function changePortal(guid, recIn) {
  const rec = portalClean(recIn);
  if (!rec) refuse('portal.err.record');
  return op((w) => {
    const cur = readPortals(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    const r = writePortal(w, { id: cur.id, storey: cur.storey, rec, old: cur });
    return { id: r.id, ids: [r.id], made: new Map(), portal: r };
  });
}
/** Release: the assembly and its record go; every piece stays where it is as a loose column, beam, member or footing. */
export function releasePortal(guid) {
  return op((w) => {
    const cur = readPortals(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    const rid = relOf(w, cur.id);
    const stp = w.api.GetLine(w.mid, cur.storey, false).ObjectPlacement;
    for (const p of cur.parts) {   // the pieces were placed relative to the assembly (which stands at the level's own origin): they are placed relative to the level now
      const pl = w.api.GetLine(w.mid, p.id, false).ObjectPlacement?.value;
      if (pl && stp) { const l = w.touch(pl); l.PlacementRelTo = stp; w.write(l); }
    }
    if (rid !== null) deleteLine(w.api, w.mid, rid);
    w.dropProduct([cur.id]);
    return { id: null, ids: [], released: cur.parts.length };
  });
}
export function removePortals(guids) {
  return op((w) => {
    const list = readPortals(w).filter((x) => guids.includes(x.guid));
    if (list.length) w.dropProduct(list.flatMap((x) => [x.id, ...x.parts.map((p) => p.id)]));
    return { id: null, ids: [] };
  });
}

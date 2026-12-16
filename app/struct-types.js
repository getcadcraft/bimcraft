/* SPDX-License-Identifier: Apache-2.0 */
/**
 * struct-types.js — what columns, beams, footings and piles share (0.12 FX.478 / FX.479, suggestions #1982 and #1983):
 * the cross-section of a member (a rectangle, a circle, or a steel section from the section catalogue shapes/sections.js),
 * its IFC profile, and the element type with its material. No DOM: bin/test-bimcraft.mjs --structure runs it in Node.
 *
 *   MATERIALS ['concrete', 'steel', 'timber'] · materialName(key) → the IfcMaterial name written in the file
 *   sectionFamilies() → [{ id, source }] · sectionNames(family) → [names] · sectionLabel(name) → 'W12x26'
 *   memberProfiles(w) → [profile] the project's own drawn profiles (CadCraft_Profiles) and the starters; profileKey(p) → text that changes when the profile does
 *   memberSpec({ shape: 'rect'|'round'|'steel'|'profile', width, depth, section, material, profileId }, w?) →   (MW.624: 'profile' = a drawn profile of the project, centred on its box; needs w)
 *     { shape, width, depth, section, material, area (mm²), mass (kg/m | 0), name (the type's name), rec (the catalogue row | null) }
 *     width = across (the profile's X), depth = the profile's Y; a steel section's come from the catalogue. Throws
 *     struct.err.section for a name the catalogue does not have.
 *   sectionLoops(spec) → [[ [u, v]… ]] the outline for plan previews (outer first)
 *   profileDef(w, spec) → id of a parametric IfcProfileDef (IfcRectangleProfileDef, IfcCircleProfileDef, IfcIShapeProfileDef,
 *     IfcUShapeProfileDef, IfcLShapeProfileDef, IfcRectangleHollowProfileDef, IfcCircleHollowProfileDef), centred, a NEW line
 *   typeFor(w, { cls, predefined, name, spec?, material? }) → { id, set } the IfcColumnType / IfcBeamType / IfcFootingType /
 *     IfcPileType of that name (made once per file); with a spec, IFC4 files give it an IfcMaterialProfileSet (one
 *     IfcMaterialProfile: the material and the profile). IfcFootingType and IfcPileType do not exist in IFC2x3: { id: null }.
 *   setTyping(w, id, { cls, predefined, name, spec?, material, cardinal? }) — the occurrence defined by that type (moved off
 *     another one) and given its material: an IfcMaterialProfileSetUsage of the type's set (IFC4, members), else the IfcMaterial.
 *   setWeight(w, id, qtoName, kg) — an IfcQuantityWeight 'GrossWeight' in the element's quantity set
 *   sizeText(w, mm) — a size for a type name in the file's own units (whole mm, or inches)
 */
import { FAMILIES, familyRows, findSection, displayName, outline, exactArea } from './shapes/sections.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { cleanProfiles, startingProfiles, profileBounds, profileArea, flattenLoop } from './profiles.js';   // MW.624: a drawn profile as the section of a member

export const MATERIALS = ['concrete', 'steel', 'timber'];
const MAT_NAME = { concrete: 'Concrete', steel: 'Steel', timber: 'Timber' };   // i18n-ignore: material names in the file
export const materialName = (key) => MAT_NAME[key] || MAT_NAME.concrete;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export const sectionFamilies = () => FAMILIES.map((f) => ({ id: f.id, source: f.source }));
export const sectionNames = (family) => familyRows(family).map((p) => p.name);
export const sectionLabel = (name) => displayName(name);
export const sectionRecord = (name) => findSection(String(name || ''));

/** A steel section's box: across (the profile's X) and depth (its Y). */
function boxOf(p) {
  if (p.kind === 'I' || p.kind === 'C') return { width: p.bf, depth: p.d };
  if (p.kind === 'L') return { width: p.b, depth: p.h ?? p.b };
  if (p.kind === 'RHS') return { width: p.b, depth: p.h };
  if (p.kind === 'CHS') return { width: p.D, depth: p.D };
  return { width: p.b || 0, depth: p.t || 0 };
}
/** A size for a type name: whole millimetres, or inches when the file is in feet or inches. */
export function sizeText(w, mm) {
  const imperial = w && (Math.abs(w.unitMm - 304.8) < 0.01 || Math.abs(w.unitMm - 25.4) < 0.01);
  return imperial ? String(round(mm / 25.4, 2)) + '"' : String(Math.round(mm));
}

export const PROFILES_PSET = 'CadCraft_Profiles';
/** The project's drawn profiles (its own and the starters), read straight from the file (sweeps-model.js keeps them; no import of it, to keep the structure code free of cycles). */
export function memberProfiles(w) {
  const own = [];
  try {
    const pj = ids(w.api, w.mid, 'IFCPROJECT')[0], ps = pj != null ? w.readPset(pj, PROFILES_PSET) : null;
    if (ps && typeof ps.Profiles === 'string') own.push(...cleanProfiles(JSON.parse(ps.Profiles)).doc.profiles);
  } catch (e) { /* none */ }
  const have = new Set(own.map((p) => p.id));
  return [...startingProfiles().filter((p) => !have.has(p.id)), ...own];
}
export const profileKey = (p) => JSON.stringify(p.loops) + '|' + (p.name || '');
export function memberSpec(s, w = null) {
  if (s.shape === 'profile') {
    const p = w ? memberProfiles(w).find((x) => x.id === s.profileId) : null;
    if (!p) refuse('struct.err.profile');
    const b = profileBounds(p), material = MATERIALS.includes(s.material) ? s.material : 'concrete';
    return { shape: 'profile', width: b.x1 - b.x0, depth: b.y1 - b.y0, section: p.id, material, area: profileArea(p), mass: 0, name: materialName(material) + ' ' + p.name, rec: null, profile: p, profileId: p.id, ox: (b.x0 + b.x1) / 2, oy: (b.y0 + b.y1) / 2 };   // i18n-ignore: a type name in the file
  }
  const material = MATERIALS.includes(s.material) ? s.material : 'concrete';
  if (s.shape === 'steel') {
    const rec = findSection(String(s.section || ''));
    if (!rec) refuse('struct.err.section');
    const b = boxOf(rec);
    return { shape: 'steel', width: b.width, depth: b.depth, section: rec.name, material: 'steel', area: rec.areaPub || exactArea(rec), mass: rec.massPub || 0, name: displayName(rec.name), rec };
  }
  const M = materialName(material === 'steel' ? 'concrete' : material), mat = material === 'steel' ? 'concrete' : material;
  if (s.shape === 'round') {
    const d = Number(s.width);
    return { shape: 'round', width: d, depth: d, section: '', material: mat, area: Math.PI * (d / 2) ** 2, mass: 0, name: M + ' D' + sizeText(w, d), rec: null };   // i18n-ignore: a type name in the file
  }
  const wd = Number(s.width), dp = Number(s.depth);
  return { shape: 'rect', width: wd, depth: dp, section: '', material: mat, area: wd * dp, mass: 0, name: M + ' ' + sizeText(w, wd) + ' x ' + sizeText(w, dp), rec: null };
}

export function sectionLoops(spec) {
  if (spec.profile) return spec.profile.loops.map((l) => flattenLoop(l).map(([x, y]) => [x - spec.ox, y - spec.oy]));
  if (spec.rec) return outline(spec.rec, 4);
  const hw = spec.width / 2, hd = spec.depth / 2;
  if (spec.shape === 'round') { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([hw * Math.cos(a), hw * Math.sin(a)]); } return [pts]; }
  return [[[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]];
}

export function profileDef(w, spec) {
  const U = (mm) => round(w.u(mm)), opt = (mm) => (mm > 0 ? U(mm) : null);
  const pos = () => w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null));
  const nm = w.L(spec.name), p = spec.rec;
  if (spec.profile) {   // MW.624: the drawn outline (arcs as chords), its holes kept, centred on its box
    const [outer, ...holes] = sectionLoops(spec);
    return w.profileVoids(outer, holes, spec.name);
  }
  if (!p) {
    if (spec.shape === 'round') return w.make('IFCCIRCLEPROFILEDEF', 'AREA', nm, pos(), U(spec.width / 2));
    return w.make('IFCRECTANGLEPROFILEDEF', 'AREA', nm, pos(), U(spec.width), U(spec.depth));
  }
  if (p.kind === 'I') return w.make('IFCISHAPEPROFILEDEF', 'AREA', nm, pos(), U(p.bf), U(p.d), U(p.tw), U(p.tf), opt(p.r), ...(w.v4 ? [null, null] : []));
  if (p.kind === 'C') return w.make('IFCUSHAPEPROFILEDEF', 'AREA', nm, pos(), U(p.d), U(p.bf), U(p.tw), U(p.tf), opt(p.r), null, null, ...(w.v4 ? [] : [null]));
  if (p.kind === 'L') return w.make('IFCLSHAPEPROFILEDEF', 'AREA', nm, pos(), U(p.h ?? p.b), U(p.b), U(p.t), null, null, null, ...(w.v4 ? [] : [null, null]));
  if (p.kind === 'RHS') return w.make('IFCRECTANGLEHOLLOWPROFILEDEF', 'AREA', nm, pos(), U(p.b), U(p.h), U(p.t), opt(p.ri), opt(p.ro));
  if (p.kind === 'CHS') return w.make('IFCCIRCLEHOLLOWPROFILEDEF', 'AREA', nm, pos(), U(p.D / 2), U(p.t));
  return w.make('IFCRECTANGLEPROFILEDEF', 'AREA', nm, pos(), U(spec.width), U(spec.depth));
}

const V4_ONLY = new Set(['IFCFOOTINGTYPE', 'IFCPILETYPE']);
const alive = (w, id) => { try { return !!w.api.GetLine(w.mid, id, false); } catch (e) { return false; } };

export function typeFor(w, { cls, predefined, name, spec = null, material = null }) {
  if (!w.v4 && V4_ONLY.has(cls)) return { id: null, set: null };
  if (!w._structTypes) w._structTypes = new Map();
  const key = cls + '|' + name;
  let id = w._structTypes.get(key);
  if (id && !alive(w, id)) id = null;
  if (!id) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { list = []; }
    for (const t of list) { if (val(w.api.GetLine(w.mid, t, false).Name) === name) { id = t; break; } }
  }
  let set = null;
  if (!id) {
    id = w.make(cls, w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, null, null, predefined);
    if (spec && w.v4) {
      const mat = w.material(materialName(material || spec.material));
      const mp = w.make('IFCMATERIALPROFILE', w.L(name), null, w.H(mat), w.H(profileDef(w, spec)), null, null);
      set = w.make('IFCMATERIALPROFILESET', w.L(name), null, [w.H(mp)], null);
      w.associateMaterial(id, set);
    }
  } else if (spec && w.v4) {
    const m = w.materialRel(id);
    if (m?.def && /PROFILESET$/i.test(w.api.GetLine(w.mid, m.def, false)?.constructor?.name || '')) set = m.def;
  }
  w._structTypes.set(key, id);
  return { id, set };
}

export function setTyping(w, id, { cls, predefined, name, spec = null, material = 'concrete', cardinal = 5 }) {
  const type = typeFor(w, { cls, predefined, name, spec, material });
  if (type.id) {
    for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r.RelatingType?.value === type.id || !(r.RelatedObjects || []).some((h) => h.value === id)) continue;
      const keep = r.RelatedObjects.filter((h) => h.value !== id);
      const l = w.touch(rid);
      if (keep.length) { l.RelatedObjects = keep; w.write(l); } else deleteLine(w.api, w.mid, rid);
    }
    w.relateType(id, type.id);
  }
  // the material: a usage of the type's profile set (IFC4 members), else the material itself
  const cur = w.materialRel(id);
  const curLine = cur?.def ? w.api.GetLine(w.mid, cur.def, false) : null;
  const isUsage = /USAGE$/i.test(curLine?.constructor?.name || '');
  const mat = w.material(materialName(material));
  // MW.558: a material put on this element itself (Level and material, or Find's table) stays when the element is made again
  if (cur && !isUsage && /^IFCMATERIAL$/i.test(curLine?.constructor?.name || '') && cur.def !== mat
    && (type.set || !['concrete', 'timber', 'steel'].some((m) => val(curLine.Name) === materialName(m)))) return type;
  if (type.set) {
    if (isUsage && curLine.ForProfileSet?.value === type.set) return type;
    const usage = w.make('IFCMATERIALPROFILESETUSAGE', w.H(type.set), cardinal, null);
    if (cur) { const l = w.touch(cur.rel); l.RelatingMaterial = w.H(usage); w.write(l); if (isUsage) { w.touch(cur.def); deleteLine(w.api, w.mid, cur.def); } }
    else w.associateMaterial(id, usage);
    return type;
  }
  if (cur && !isUsage && cur.def === mat) return type;
  if (cur) { const l = w.touch(cur.rel); l.RelatingMaterial = w.H(mat); w.write(l); if (isUsage) { w.touch(cur.def); deleteLine(w.api, w.mid, cur.def); } }
  else w.associateMaterial(id, mat);
  return type;
}

export function setWeight(w, id, qtoName, kg) {
  const d = w.defNamed(id, qtoName);
  if (!d) return;
  const v = round(kg, 3);
  for (const h of d.line.Quantities || []) {
    const q = w.api.GetLine(w.mid, h.value, false);
    if (val(q?.Name) === 'GrossWeight') { const l = w.touch(h.value); l.WeightValue = v; w.write(l); return; }
  }
  const q = w.make('IFCQUANTITYWEIGHT', w.T('IFCLABEL', 'GrossWeight'), null, null, v, ...(w.v4 ? [null] : []));
  const s = w.touch(d.def); s.Quantities = [...(s.Quantities || []), w.H(q)]; w.write(s);
}

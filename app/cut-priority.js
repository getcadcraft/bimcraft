/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cut-priority.js — the cut priority of elements and the project's start values, kept in the IFC (0.14 MW.495, lane 2). No DOM.
 * An element's own value is the property set CadCraft_CutPriority, property Priority (IfcInteger 0..999; -1 = none, the start
 * value of its category applies). The project's own table of category start values is the same set on the IfcProject, one
 * property per category (Column, Beam, StructuralFloor, Wall, Floor, Roof, Finish, Other); a missing property = the start value.
 * Quantities and the 3D body are never touched.
 *
 *   readCutPriorities(w, keyBase) → { own: { key: n }, cats: { category: n } }   for a section's resolveCuts
 *   readCategoryTable(w) → { category: n }  (every category, start values filled in)
 *   setCutPriorityOp(ids, n|null) → op for IfcEditor.modelChange      setCategoryOp(table) → op
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { CATEGORY_PRIORITY, PRIORITY_MAX } from './section-cut-priority.js';

export const CUT_PRIORITY_PSET = 'CadCraft_CutPriority';
export const CATEGORY_PROPS = { column: 'Column', beam: 'Beam', structuralFloor: 'StructuralFloor', wall: 'Wall', floor: 'Floor', roof: 'Roof', finish: 'Finish', other: 'Other' };
const op = (fn) => (ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => fn(w)); };
const whole = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= PRIORITY_MAX ? Math.round(n) : null; };

export function readCategoryTable(w) {
  const pj = ids(w.api, w.mid, 'IFCPROJECT')[0], ps = pj === undefined ? null : w.readPset(pj, CUT_PRIORITY_PSET), out = {};
  for (const [c, name] of Object.entries(CATEGORY_PROPS)) out[c] = whole(ps?.[name]) ?? CATEGORY_PRIORITY[c];
  return out;
}
/** The elements' own values: id → n (one pass over the property links). */
export function readOwnPriorities(w) {
  const out = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    if (!d) continue;
    const ps = w.api.GetLine(w.mid, d, false);
    if (val(ps?.Name) !== CUT_PRIORITY_PSET) continue;
    let n = null;
    for (const h of ps.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Priority') n = whole(val(p.NominalValue)); }
    if (n === null) continue;
    for (const h of r.RelatedObjects || []) out.set(h.value, n);
  }
  return out;
}
/** The element → type links (id → type id) and the types' own values (type id → n). A type keeps its value in its own property set. */
export function typeOfMap(w) {
  const out = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = w.api.GetLine(w.mid, rid, false), t = r?.RelatingType?.value;
    if (t) for (const h of r.RelatedObjects || []) out.set(h.value, t);
  }
  return out;
}
function typePset(w, tid) {
  const l = w.api.GetLine(w.mid, tid, false);
  for (const h of l?.HasPropertySets || []) { const ps = w.api.GetLine(w.mid, h.value, false); if (val(ps?.Name) === CUT_PRIORITY_PSET) return { id: h.value, line: ps, type: l }; }
  return null;
}
export function readTypePriority(w, tid) {
  const d = typePset(w, tid);
  if (!d) return null;
  for (const h of d.line.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Priority') return whole(val(p.NominalValue)); }
  return null;
}
export function readCutPriorities(w, keyBase = 0) {
  const own = {}, typeOf = {}, types = {};
  for (const [id, n] of readOwnPriorities(w)) own[keyBase + id] = n;
  for (const [id, t] of typeOfMap(w)) {
    if (!(t in types)) types[t] = readTypePriority(w, t);
    if (types[t] !== null) typeOf[keyBase + id] = t;
  }
  for (const t of Object.keys(types)) if (types[t] === null) delete types[t];
  return { own, typeOf, types, cats: readCategoryTable(w) };
}
/** Set (n 0..999) or clear (null) the value of a type, kept in the type's own property set (a cleared value is -1: the category applies). */
export function setTypePriorityOp(tid, n) {
  const v = n === null || n === undefined || n === '' ? -1 : whole(n);
  if (v === null) throw new Error('cut priority: 0 to 999');   // i18n-ignore: a programming error (the field checks first)
  return op((w) => {
    const d = typePset(w, tid);
    if (!d) {
      const ps = w.pset(CUT_PRIORITY_PSET, [['Priority', 'IFCINTEGER', v]]), t = w.touch(tid);
      t.HasPropertySets = [...(t.HasPropertySets || []), w.H(ps)]; w.write(t);
    } else {
      for (const h of d.line.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Priority') { const q = w.touch(h.value); q.NominalValue = w.T('IFCINTEGER', v); w.write(q); } }
    }
    return { id: tid, ids: [tid], made: new Map() };
  });
}
/** Set (n a whole number 0..999) or clear (n null) the own value of elements by express id. */
export function setCutPriorityOp(list, n) {
  const v = n === null || n === undefined || n === '' ? -1 : whole(n);
  if (v === null) throw new Error('cut priority: 0 to 999');   // i18n-ignore: a programming error (the field checks first)
  return op((w) => {
    const done = [];
    for (const id of [...new Set(list || [])]) { w.upsertPset(id, CUT_PRIORITY_PSET, [['Priority', 'IFCINTEGER', v]]); done.push(id); }
    return { id: done[0], ids: done, made: new Map() };
  });
}
export function setCategoryOp(table) {
  return op((w) => {
    const pj = ids(w.api, w.mid, 'IFCPROJECT')[0];
    const rows = Object.entries(CATEGORY_PROPS).map(([c, name]) => [name, 'IFCINTEGER', whole(table?.[c]) ?? CATEGORY_PRIORITY[c]]);
    w.upsertPset(pj, CUT_PRIORITY_PSET, rows);
    return { id: pj, ids: [pj], made: new Map() };
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-style-store.js: the project's door and window tag style in its IFC file (MW.47, 0.13), beside the annotation sizes
 * (anno-standard.js): property set CadCraft_TagStyle on IfcProject { Style: JSON }. A project with no such set draws as it always
 * did (doors in a box, windows in a hexagon, no second line). The choice itself is tag-style.js. No DOM.
 *
 *   readTagStyleW(w) → style              (the defaults when the file has none or it cannot be read)
 *   saveTagStyle(style) → op              one undo step; a style that is the defaults removes nothing but is written as such
 *   propsFor(w, style) → Map guid → { field: value }   the property values the second lines of doors and windows ask for
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { cleanTagStyle, readTagStyle, formulaProps, roomFormulaProps, setTagValueTypes } from './tag-style.js';
import { readTypeValues, typeValueTypes } from './type-values.js';   // MW.809: what kind of number a type value of a name is
import { propReader } from './schedule-layouts.js';   // MW.564: a property in a formula is read as a schedule property column is
import { symbolLookup } from './anno-symbols.js';   // MW.748

export const STYLE_PSET = 'CadCraft_TagStyle', STYLE_FORMAT = 'cadcraft-tagstyle 1';
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

export function readTagStyleW(w) {
  try { setTagValueTypes(typeValueTypes(readTypeValues(w))); } catch (e) { setTagValueTypes(null); }   // MW.809: before the style is checked
  try {
    const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, STYLE_PSET);
    if (!ps || !ps.Style) return cleanTagStyle(null);
    return readTagStyle(String(ps.Style));
  } catch (e) { return cleanTagStyle(null); }
}
export function saveTagStyle(style) {
  const clean = cleanTagStyle(style);
  return op((w) => {
    const pj = project(w);
    w.upsertPset(pj, STYLE_PSET, [['Style', 'IFCTEXT', JSON.stringify({ format: STYLE_FORMAT, style: clean })]]);
    return { id: pj, ids: [], style: clean };
  });
}
/** MW.748: { door?, window? } → the drawing of the tag head each style names (absent when the family is gone: the shape stands). */
export function headsFor(w, style) {
  const look = symbolLookup(w), out = {};
  for (const kind of ['door', 'window']) { const g = style[kind].head && look(style[kind].head); if (g) out[kind] = g; }
  return out;
}
export function propsFor(w, style) {
  const fields = [...new Set([style.door.second, style.window.second].filter((s) => s.startsWith('p:')))], out = new Map();
  const fx = [style.door.second, style.window.second].map((k) => formulaProps(k));   // MW.564: names in a formula that are properties
  if (!fields.length && !fx[0].length && !fx[1].length) return out;
  const read = fx[0].length || fx[1].length ? propReader(w) : null;
  for (const cls of ['IFCDOOR', 'IFCWINDOW']) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      const guid = w.guidOf(id), row = {};
      if (!guid) continue;
      for (const n of fx[cls === 'IFCDOOR' ? 0 : 1]) {
        let r = null; try { r = read(id, n); } catch (e) { r = null; }
        if (r && r.value !== undefined && r.value !== null && r.value !== '') row['n:' + n] = r.calc ? { calc: r.calc } : typeof r.value === 'boolean' ? (r.value ? 'Yes' : 'No') : r.value;
      }
      for (const f of fields) {
        const dot = f.indexOf('.'), pset = f.slice(2, dot), name = f.slice(dot + 1);
        let ps = null;
        try { ps = w.readPset(id, pset); } catch (e) { ps = null; }
        const v = ps ? ps[name] : undefined;
        if (v !== undefined && v !== null && v !== '') row[f] = typeof v === 'object' && 'value' in v ? val(v) : v;
      }
      if (Object.keys(row).length) out.set(guid, row);
    }
  }
  return out;
}

/** MW.564: the values a room tag formula reads as properties of the room (by the names the formula uses): Map guid → { 'n:<name>': value }. */
export function roomPropsFor(w, rooms, kind) {
  const names = roomFormulaProps(kind), out = new Map();
  if (!names.length || !w) return out;
  const read = propReader(w);
  for (const r of rooms || []) {
    const row = {};
    for (const n of names) { let v = null; try { v = read(r.id, n); } catch (e) { v = null; } if (v && v.value !== undefined && v.value !== null && v.value !== '') row['n:' + n] = typeof v.value === 'boolean' ? (v.value ? 'Yes' : 'No') : v.value; }
    if (Object.keys(row).length) out.set(r.guid, row);
  }
  return out;
}

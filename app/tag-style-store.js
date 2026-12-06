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
import { cleanTagStyle, readTagStyle } from './tag-style.js';

export const STYLE_PSET = 'CadCraft_TagStyle', STYLE_FORMAT = 'cadcraft-tagstyle 1';
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

export function readTagStyleW(w) {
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
export function propsFor(w, style) {
  const fields = [...new Set([style.door.second, style.window.second].filter((s) => s.startsWith('p:')))], out = new Map();
  if (!fields.length) return out;
  for (const cls of ['IFCDOOR', 'IFCWINDOW']) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      const guid = w.guidOf(id), row = {};
      if (!guid) continue;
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

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * guides-model.js: where the guide lines are kept (MW.331). ONE property set on the project, CadCraft_Guides { Guides (JSON text), Format 'cadcraft-guides 1' }:
 * optional (a file without it opens as it always did, an older build ignores it), cleaned on load (guides.js cleanGuides). Not an element and not a drawing:
 * no exporter writes a guide into a sheet, a PDF or a DXF, and the IFC carries them only as this one property set of the project.
 *   readGuides(w) → [guide]        saveGuidesOp(list) → op for IfcEditor.modelChange (ONE undo step; a list that did not change is refused)
 */
import { ids } from './ifc-util.js';
import { op } from './model-ops.js';
import { cleanGuides, cleanStyle, cleanHidden, DEFAULT_STYLE, MAX } from './guides.js';

export const GUIDES_PSET = 'CadCraft_Guides', GUIDES_FORMAT = 'cadcraft-guides 1';
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const projectId = (w) => { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; };

/** The guides and their style (colour and dash, one for the file). A file without a style reads as the default. */
export function readGuideSet(w) {
  const pid = projectId(w);
  if (pid === null) return { guides: [], style: { ...DEFAULT_STYLE }, hidden: [] };
  const ps = w.readPset(pid, GUIDES_PSET);
  let style = null, hidden = null;
  if (ps && ps.Guides) { try { const j = JSON.parse(String(ps.Guides)); style = j.style; hidden = j.hidden; } catch (e) { style = null; } }
  return { guides: ps && ps.Guides ? cleanGuides(String(ps.Guides)) : [], style: cleanStyle(style), hidden: cleanHidden(hidden) };
}
export const readGuides = (w) => readGuideSet(w).guides;
/** style or hidden omitted: the file's own stays (hidden: the views whose guides are hidden, MW.606). A change of style or of hidden alone is a change (one undo step). */
export function saveGuidesOp(list, style, hidden) {
  const guides = cleanGuides(list);
  if (Array.isArray(list) && list.length > MAX) throw fail('guides.err.many', { n: MAX });
  return op((w) => {
    const pid = projectId(w);
    if (pid === null) throw fail('guides.err.noproject');
    const cur = readGuideSet(w), st = style === undefined ? cur.style : cleanStyle(style), hid = hidden === undefined ? cur.hidden : cleanHidden(hidden);
    if (JSON.stringify(cur.guides) === JSON.stringify(guides) && JSON.stringify(cur.style) === JSON.stringify(st) && JSON.stringify(cur.hidden) === JSON.stringify(hid)) throw fail('guides.err.same');
    const json = JSON.stringify({ format: 'cadcraft-guides', version: 1, guides, style: st, hidden: hid });
    w.upsertPset(pid, GUIDES_PSET, [['Guides', 'IFCTEXT', json], ['Format', 'IFCLABEL', GUIDES_FORMAT]]);
    return { id: pid, ids: [pid], made: new Map(), guides, style: st, hidden: hid };
  });
}

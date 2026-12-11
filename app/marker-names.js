/* SPDX-License-Identifier: Apache-2.0 */
/**
 * marker-names.js (0.14 MW.488): the rules for typing a section, elevation or callout name at its marker on the plan. No DOM.
 *   MARKER_MAX                       the longest name of each kind (a section or elevation marker keeps 8 letters, a callout 60)
 *   cleanMarkerName(kind, text)      → the name as it will be kept (controls and runs of blanks gone, cut to the longest)
 *   markerNameCheck(kind, items, id, text) → { name } | { key, name }   the name to keep, or the lang key of the refusal:
 *                                    'model.err.mk.empty' (nothing typed), 'model.err.mk.dup.<kind>' (another view of the kind has it)
 *   markerRename(kind, id, name)     → the op the Project browser and Properties already use for that kind: saveCallout for a callout,
 *                                    changeSectionLine for a section line or an elevation marker (one undo step)
 * items = the views of that kind as { id, name } (a section line's id is its GlobalId, a callout's its "callout-<n>").
 */
import { saveCallout } from './views-model.js';
import { changeSectionLine } from './res-sheets.js';

export const MARKER_MAX = { section: 8, elevation: 8, callout: 60 };
const FLAT = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
export const cleanMarkerName = (kind, text) => Array.from(FLAT(text)).slice(0, MARKER_MAX[kind] || 60).join('');
const same = (a, b) => FLAT(a).toLocaleLowerCase() === FLAT(b).toLocaleLowerCase();

export function markerNameCheck(kind, items, id, text) {
  const name = cleanMarkerName(kind, text);
  if (!name) return { key: 'model.err.mk.empty', name };
  if ((items || []).some((x) => x.id !== id && same(x.name, name))) return { key: 'model.err.mk.dup.' + kind, name };
  return { name };
}

export function markerRename(kind, id, name) {
  return kind === 'callout' ? saveCallout({ id, name }) : changeSectionLine(id, { name });
}

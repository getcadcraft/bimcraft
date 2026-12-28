/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-thin-words.js (MW.1802): English sentences for thin sheet forms until the language files carry the keys (a language
 * file that has the key wins). Translator notes: a "thin" form is made from a line that does not close, given a thickness, like
 * a bent metal plate. "Left" and "right" are sides of that line seen walking it from its first point to its last.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'fam.ed.thin.kind': 'Drawn as',
  'fam.ed.thin.closed': 'Closed outline',
  'fam.ed.thin.open': 'Open line',
  'fam.ed.thin.t': 'Thickness',
  'fam.ed.thin.side': 'Side',
  'fam.ed.thin.left': 'Left',
  'fam.ed.thin.right': 'Right',
  'fam.ed.thin.center': 'Centre',
  'fam.ed.thin.ends': 'Ends',
  'fam.ed.thin.square': 'Square',
  'fam.ed.thin.round': 'Round',
  'fam.ed.thin.note': 'The line does not close: the form is a sheet of the thickness given. Left and right are seen walking the line from its first point to its last. A family with such a form cannot be published to the Library yet.',
  'fam.ed.thin.outline': 'Outline',
  'fam.ed.thin.path': 'Path',
  'fam.ed.thin.pts': 'Points of the open line',
  'fam.err.thin.newer': 'This family file is version {v}; this BimCraft reads versions 1 to 8.',
  'fam.err.thin.points': '{name}: an open line takes at least two different points.',
  'fam.err.thin.thickness': '{name}: the thickness must be more than 0.',
  'fam.err.thin.arc': '{name}: arc {n} is tighter than the thickness on its inner side (thickness {t}). Make the arc wider, the thickness smaller, or use the other side.',
  'fam.err.thin.cross': '{name}: the thickened line crosses or touches itself. Make the thickness smaller or change the line.',
  'fam.err.thin.long': '{name}: the thickened outline has {n} points; a loft or sweep takes {max}. Use fewer points, fewer arcs or square ends.',
  'fam.err.thin.path': '{name}: the path of a swept line takes 2 to 32 points.',
  'fam.err.thin.bend': '{name}: the path bends tighter than the section is wide. Make the bend wider or the section smaller.',
};

/** Put the sentences into the catalog in use (only the keys it does not carry), so every place that shows a key by t() reads them. */
export function thinWords() {
  const s = lazyStrings();
  if (s['fam.ed.thin.kind'] !== undefined && s['fam.err.thin.bend'] !== undefined) return;
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

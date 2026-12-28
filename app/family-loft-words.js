/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-loft-words.js (MW.1735): English sentences for the family loft until the language files carry the keys (a language file
 * that has the key wins). Translator notes: a "loft" is a solid that passes through two or more drawn flat shapes ("sections")
 * one after another, following a line in space (the "guide"). "Section" here is one of those flat shapes, not a drawing view.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'fam.ed.op.loft': 'Loft',
  'fam.ed.loft.sections': 'Sections',
  'fam.ed.loft.section': 'Section {n}',
  'fam.ed.loft.at': 'Place along the guide (%)',
  'fam.ed.loft.add': 'Add a section',
  'fam.ed.loft.remove': 'Remove this section',
  'fam.ed.loft.draw': 'Draw',
  'fam.ed.loft.guide': 'Guide',
  'fam.ed.loft.smooth': 'Smooth',
  'fam.ed.loft.note': 'The solid passes through every section in turn, along the guide. Each section is drawn square to the guide. Smooth rounds the guide and the shape; without it the runs are straight. The file holds the loft as flat facets.',
  'fam.ed.loft.pts': 'Points of section {n}',
  'fam.ed.loft.pts.guide': 'Points of the guide',
  'fam.ed.loft.volume': 'Volume: {v} m³',
  'fam.ed.loft.door': 'In a door or window, a loft void cuts the wall along the loft; elevations and areas use its widest outline seen face on.',
  'fam.err.loft.count': '{name}: a loft takes 2 to 12 sections.',
  'fam.err.loft.path': '{name}: the guide of a loft takes 2 to 32 points.',
  'fam.err.loft.order': '{name}: the sections are out of order. Each one must be further along the guide than the one before it, from 0 to 100 %.',
  'fam.err.loft.outline': '{name}: the outline of section {n} takes 3 to 64 points.',
  'fam.err.loft.cross': '{name}: a section outline crosses itself or has no area (section {n}; 0 = between two sections).',
  'fam.err.loft.bend': '{name}: the guide bends tighter than the section is wide. Make the bend wider or the section smaller.',
  'fam.err.loft.through': 'The loft void does not go right through the wall ({t} mm thick). Run its guide across the wall, from one face or past it to the other.',
};

/** Put the sentences into the catalog in use (only the keys it does not carry), so every place that shows a key by t() reads them. */
export function loftWords() {
  const s = lazyStrings();
  if (s['fam.ed.op.loft'] !== undefined && s['fam.err.loft.through'] !== undefined) return;
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

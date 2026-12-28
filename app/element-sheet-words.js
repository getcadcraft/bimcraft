/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-sheet-words.js — English for "Sheet for the selection" (MW.1649) until the language files carry the keys (a language file
 * that has a key wins). Translator notes: a "sheet" is a drawing page; "elevation" is a straight-on side view; "section" is a
 * view of a cut; "angled view" is a line drawing seen from above at an angle; "parts list" is a table of the elements with counts;
 * {name} is the sheet's title or an element's name; {n} is a number.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'input.cmd.sheet.selection': 'Sheet for the selection',
  'model.es.dialog': 'Sheet for the selection',
  'model.es.count': 'Elements chosen: {n}. The sheet shows these and nothing else; doors and windows come with their wall.',
  'model.es.title': 'Sheet title',
  'model.es.paper': 'Paper',
  'model.es.block': 'Title block',
  'model.es.scale': 'Scale',
  'model.es.scale.fit': 'Largest that fits',
  'model.es.include': 'Include',
  'model.es.make': 'Make the sheet',
  'model.es.plan.part': 'Plan',
  'model.es.plan': 'Plan: {name}',
  'model.es.front': 'Front elevation',
  'model.es.side': 'Side elevation',
  'model.es.section': 'Section',
  'model.es.axon.part': 'Angled view',
  'model.es.axon': 'Angled view: {name}',
  'model.es.axon.down': 'Looking down (degrees)',
  'model.es.axon.round': 'Turned round (degrees)',
  'model.es.list': 'Parts list',
  'model.es.col.mark': 'Mark',
  'model.es.col.category': 'Category',
  'model.es.col.type': 'Type',
  'model.es.col.size': 'Size',
  'model.es.col.count': 'Count',
  'model.es.col.total': 'Total',
  'model.es.cat.wall': 'Wall',
  'model.es.cat.window': 'Window',
  'model.es.cat.door': 'Door',
  'model.es.cat.stair': 'Stair',
  'model.es.cat.railing': 'Railing',
  'model.es.cat.slab': 'Slab',
  'model.es.cat.roof': 'Roof',
  'model.es.cat.column': 'Column',
  'model.es.cat.beam': 'Beam',
  'model.err.es.none': 'Choose the elements first, then make their sheet.',
  'model.err.es.shape': 'The chosen elements have no shape to draw.',
  'model.err.es.parts': 'Include at least one view or the parts list.',
  'model.err.es.gone': 'That sheet of chosen elements is no longer in the model.',
};
/** Put the English in the catalog for every key no language file has. */
export function layElementSheetWords() {
  const s = lazyStrings();
  for (const [k, v] of Object.entries(EN)) if (!(k in s)) s[k] = v;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-void-words.js (MW.1647): English sentences for family voids until the language files carry the keys (a language file
 * that has the key wins). Translator notes: a "void" is a solid in a family that is not drawn: it cuts a hole in the wall, floor,
 * roof or ceiling the family stands in or on. "Outline" is the edge of that hole seen face on. "Sweep" is a round bar along a path.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'fam.ed.void': 'Void (cuts the host)',
  'fam.ed.void.note': 'A void is not drawn: it cuts the wall, floor, roof or ceiling the family is in or on. A door or window takes its hole from the void; other families cut when placed on a floor, roof, ceiling or wall face.',
  'fam.ed.void.item': 'void',
  'fam.err.void.operand': 'A void cannot be used in a Boolean: {id}. Untick Void or remove the Boolean.',
  'fam.err.void.only': 'A family needs at least one solid that is not a void.',
  'fam.err.void.script': 'A script cannot make a void. Draw the void as a solid of its own.',
  'fam.err.void.curved': 'A family with a void cannot go into a curved wall.',
  'fam.err.void.count': 'A door or window family takes one void: this one has {n}.',
  'fam.err.void.shape': 'The void of a door or window must be a box, an extrusion on the front (x z) plane, or a straight sweep going across the wall.',
  'fam.err.void.through': 'The void does not go right through the wall ({t} mm thick). Make it start and end at or past both faces.',
  'fam.err.void.outline': 'The void outline is too complex: a level or upright line may cross it only twice.',
  'fam.cut.name': 'Void of {name}',
  'fam.err.void.fit': 'The void does not fit in the wall: it reaches past an end, the foot or the top of the wall.',
};

/** Put the sentences into the catalog in use (only the keys it does not carry), so every place that shows a key by t() reads them. */
export function voidWords() {
  const s = lazyStrings();
  if (s['fam.ed.void'] !== undefined && s['fam.err.void.fit'] !== undefined) return;
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

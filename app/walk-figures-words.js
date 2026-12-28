/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-figures-words.js (MW.1599): the words of the hand at doors. The English stands here until the keys are in lang/en.json
 * (a translator note stands beside each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const WALK_WORDS = {
  // translator: label of a tick in the Walk bar; "hand" is your own arm, drawn reaching for a door handle
  'walk.hand': 'Show my hand at doors',
  // translator: tooltip of the tick "Show my hand at doors": it only changes your own view, not what the others see
  'walk.hand.title': 'Off: your own arm is not drawn when you open a door. The others still see your figure take the handle.',
};

export const tw = (key, vars = {}) => (has(key) || !(key in WALK_WORDS) ? t(key, vars) : fill(WALK_WORDS[key], vars));

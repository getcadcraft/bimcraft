/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-check-words.js (MW.1722): English sentences for family ranges and the family check until the language files carry the
 * keys (a language file that has the key wins). Translator notes: a "range" is the smallest and largest value a number parameter
 * of a family may take. "Check" draws the family over every size, switch and range and reports where it breaks. A "switch" is a
 * yes / no parameter or a choice. A "size" is one named set of values of the family. "Built in full" means the real shape was
 * made, not only worked out from the formulas.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'fam.err.range': '{name} must be from {min} to {max}.',
  'fam.err.range.min': '{name} must be at least {min}.',
  'fam.err.range.max': '{name} must be at most {max}.',
  'fam.err.range.order': 'The smallest value of {name} is above its largest.',
  'fam.err.folds': '"{name}": its outline crosses itself.',
  'fam.err.nothing': 'Nothing is left of "{name}" after the cut.',
  'fam.err.open': '"{name}" does not come out closed when built in full.',
  'fam.ed.min': 'Smallest',
  'fam.ed.max': 'Largest',
  'fam.ed.check': 'Check',
  'fam.check.title': 'Check of this family',
  'fam.check.stop': 'Stop',
  'fam.check.running': 'Checking: {ran} of {total}',
  'fam.check.first': '{ran} of {cases} cases run, {built} built in full.',
  'fam.check.sampled': 'Sampled: there are more cases than the limit of {budget}.',
  'fam.check.partial': 'The limit was too small to run every size with every switch setting.',
  'fam.check.stopped': 'Stopped before the end.',
  'fam.check.clean': 'No failure found.',
  'fam.check.range': '{param} from {lo} to {hi}: {why}',
  'fam.check.value': '{param} at {lo}: {why}',
  'fam.check.own': 'As the size is: {why}',
  'fam.check.allmin': 'All ranged numbers at their smallest: {why}',
  'fam.check.allmax': 'All ranged numbers at their largest: {why}',
  'fam.check.sizes': 'Sizes: {list}',
  'fam.check.with': 'With {list}',
  'fam.check.default': 'default values',
  'fam.check.build': 'found building in full',
  'fam.check.unused': 'Switches nothing in the family reads: {list}',
  'fam.check.show': 'Show this case in the preview',
};

/** Put the sentences into the catalog in use (only the keys it does not carry). */
export function checkWords() {
  const s = lazyStrings();
  if (s['fam.err.range'] !== undefined && s['fam.check.show'] !== undefined) return;
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

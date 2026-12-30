/* SPDX-License-Identifier: Apache-2.0 */
/**
 * build-errors-words.js — the words of the build errors (build-errors.js, 0.16 MW.1628). English lives here; a language file that has the
 * key wins, so the translation run can add them without a change in the code.   say(key, vars) → text
 */
import { t, has, fill } from './i18n.js';

export const BUILD_ERROR_WORDS = {
  'builderr.zero_size': '{name} has no size: its {what} is {value}.',
  'builderr.what.thickness': 'thickness', 'builderr.what.height': 'height', 'builderr.what.length': 'length', 'builderr.what.width': 'width', 'builderr.what.depth': 'depth', 'builderr.what.area': 'area',
  'builderr.opening.start': '{name} starts {by} before its wall does.',
  'builderr.opening.end': '{name} runs {by} past the end of its wall.',
  'builderr.opening.top': '{name} is {by} taller than its wall allows.',
  'builderr.opening.base': '{name} starts {by} below the base of its wall.',
  'builderr.opening.size': '{name} has no size.',
  'builderr.opening.overlap': '{name} and {other} overlap in their wall.',
  'builderr.opening.novoid': '{name} has no opening in its wall.',
  'builderr.opening.nohost': '{name} is not in a wall.',
  'builderr.levels_same_height': 'Levels {a} and {b} are at the same height ({at}).',
  'builderr.walls_overlap': 'Two walls overlap over {len}: {a} and {b}.',
  'builderr.name.wall': 'Wall', 'builderr.name.door': 'Door', 'builderr.name.window': 'Window', 'builderr.name.floor': 'Floor', 'builderr.name.roof': 'Roof', 'builderr.name.beam': 'Beam', 'builderr.name.column': 'Column',
  'batchplan.receipt.errors.head': 'Build errors',
  'batchplan.receipt.errors.preview': 'Build errors the plan would leave',
  'batchplan.receipt.errors.none': 'No new build errors.',
  'batchplan.receipt.errors.failed': 'The build errors could not be checked.',
};

export function say(key, vars = {}) {
  return has(key) ? t(key, vars) : fill(BUILD_ERROR_WORDS[key] ?? key, vars);
}

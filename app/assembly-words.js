/* SPDX-License-Identifier: Apache-2.0 */
/**
 * assembly-words.js — English sentences for assemblies with no core, until the language files carry the keys (a language
 * file that has the key wins). Translator notes: "core" is the structural middle group of layers of a wall, floor, roof or
 * ceiling type; "location line" is the line a wall is drawn on; {line} is the name of a location line (comforts.just.*).
 */
import { t, has } from './i18n.js';

const EN = {
  'wall.nocore.follows': 'This type has no core. The wall now follows the location line: {line}.',
  'wall.nocore.switched': 'This wall type has no core, so the location line is now: {line}.',
  'wall.nocore.lines': 'No core lines: this type has no core',   // a greyed line at the end of the location line list
  'wall.nocore.dims': 'Walls with no core are dimensioned to the outside face ({n}).',
  'wall.nocore.dimpick': 'This wall type has no core: its finish face is used instead.',
  'assembly.nocore': 'no core',
  'assembly.nocore.note': 'No layer is marked as core: this assembly has none.',
  'asched.group.nocore': '{name} | {id} | {usage} | Total {total} mm; no core',   // the heading of a type in the assembly schedule
  'typepack.note.nocore': '"{name}" has no structure layer in the file and came in with no core.',
};
export function nc(key, fill = {}) {
  if (has(key) || !EN[key]) return t(key, fill);
  return EN[key].replace(/\{(\w+)\}/g, (m, k) => (k in fill ? String(fill[k]) : m));
}

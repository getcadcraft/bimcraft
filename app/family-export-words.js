/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English strings of saving one family size as GLB or STEP (MW.1622), kept here until the translation run
   copies them into lang/en.json; other languages fall back to this English. Read through FXW(), which lets t() win when it knows the key. */
import { t, has, fill } from './i18n.js';

export const STRINGS = {
  // Translator: button on a size's row in a family's card: save this one size as a GLB 3D file. "GLB" is a file type name.
  'fam.export.glb': 'GLB',
  // Translator: button on a size's row: save this one size as a STEP CAD file. "STEP" is a file type name.
  'fam.export.step': 'STEP',
  // Translator: tooltip of the GLB button.
  'fam.export.glb.title': 'Save this size alone as a GLB 3D file',
  // Translator: tooltip of the STEP button.
  'fam.export.step.title': 'Save this size alone as a STEP file (made of flat faces)',
  // Translator: line under the table of sizes in a family's card.
  'fam.export.note': 'GLB and STEP save one size on its own. The STEP file is made of flat faces: round parts come out as many small faces.',
  // Translator: status line after saving. {file} is the file name.
  'fam.export.saved': 'Saved {file}.',
  // Translator: error. {name} is what was asked for, {list} the names there are.
  'fam.export.nofamily': 'There is no family named "{name}" here. Families: {list}.',
  'fam.export.nofamilies': 'There are no families here to save.',
  // Translator: error: several families and none was named. {list} their names.
  'fam.export.whichfamily': 'Say which family: {list}.',
  // Translator: error. {name} is the size asked for, {family} the family, {list} its sizes.
  'fam.export.nosize': '{family} has no size named "{name}". Sizes: {list}.',
  // Translator: error: the family has no size at all.
  'fam.export.nosizes': '{family} has no sizes yet.',
  // Translator: error: a hole or join in the family's shape could not be worked out, so no file is written. {family} is its name.
  'fam.export.cut': '{family} was not saved: one of its cuts or joins could not be made here, and the file would have shown the shape uncut.',
  // Translator: error: the shape of the family could not be built. {family} is its name, {why} the reason.
  'fam.export.build': '{family} could not be built: {why}',
  // Translator: error: the family has no solid shapes (a tag or a symbol). {family} is its name.
  'fam.export.empty': '{family} has no solid shapes to save.',
  // Translator: error: the STEP shape did not close. {family} is its name.
  'fam.export.open': '{family} was not saved as STEP: one of its solids does not close.',
};
export function FXW(key, vars) {
  if (has(key)) return t(key, vars);
  return fill(STRINGS[key] || key, vars || {});
}

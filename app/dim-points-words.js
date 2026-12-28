/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-points-words.js (MW.1698): the words of adding a point to a plan dimension or taking one out. The English stands here until the
 * keys are in lang/en.json (a translation run holds the language files); importing this module lays it into the page's catalog for
 * every key the catalog lacks.
 */
import { has, lazyStrings } from './i18n.js';

export const DIMPT_WORDS = {
  // translator: command (command search) on a picked plan dimension
  'input.cmd.annot.addpoint': 'Add point to dimension',
  // translator: command (command search) on a picked plan dimension
  'input.cmd.annot.removepoint': 'Remove point from dimension',
  // translator: button in Properties of a plan dimension, and the name of the undo step
  'annos.dimpt.add': 'Add point',
  // translator: name of the undo step
  'annos.dimpt.remove': 'Remove point',
  // translator: name of the undo step: a point of a dimension was dragged onto another element
  'annos.dimpt.move': 'Move point',
  // translator: refusal
  'annos.dimpt.max': 'A dimension holds at most 64 points.',
  // translator: refusal
  'annos.dimpt.two': 'A dimension needs two points. Delete it instead.',
  // translator: refusal; "place" means the same position along the dimension line
  'annos.dimpt.same': 'The dimension already has a point at that place.',
  'annos.dimpt.gone': 'That point cannot be read from the model.',
  'annos.dimpt.pick': 'Select one dimension first.',
  // translator: label at the pointer over the witness line that a click takes out
  'annos.dimpt.hud': 'Remove this point',
  // translator: {n} is the number of a point of the dimension, counted along its line
  'annos.dimpt.point': 'Point {n}',
  // translator: spoken name of the small remove button beside point {n}
  'annos.dimpt.removen': 'Remove point {n}',
  // translator: hint in the drawing bar
  'annos.hint.dimaddpt': 'Click a point to add it to the dimension. Tab steps through the faces of a wall. Enter or Esc ends.',
  // translator: hint in the drawing bar; a witness line is the short line from the measured point to the dimension line
  'annos.hint.dimrempt': 'Click the witness line of the point to take out. Enter or Esc ends.',
};

export function seedDimPointWords() {
  const s = lazyStrings();
  for (const k of Object.keys(DIMPT_WORDS)) if (!has(k)) s[k] = DIMPT_WORDS[k];
}
seedDimPointWords();

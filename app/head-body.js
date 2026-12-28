/* SPDX-License-Identifier: Apache-2.0 */
/**
 * head-body.js — MW.266, MW.1647: the solid of an opening with a shaped head or a drawn outline: its outline in the wall's face plane
 * (arcs kept as arcs), pushed through the wall `deep` to each side. Used for plain wall openings (wall-shape.js) and for doors and
 * windows whose family carries a void (model-openings.js).
 */
import { headPath } from './opening-heads.js';
import { profileCurve } from './model-arcs.js';

export function headBody(w, head, width, height, deep) {
  const prof = w.make('IFCARBITRARYCLOSEDPROFILEDEF', 'AREA', null, w.H(profileCurve(w, headPath(head, width, height))));
  return w.extrudeAt(prof, w.axisFrame([0, deep, 0], [0, -1, 0], [1, 0, 0]), 2 * deep);   // the profile's x runs along the wall, its y up
}

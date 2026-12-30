/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-words.js — the words of the shaped slab, the point copy and paste and the ground regions' height and material (MW.1655).
 * English lives here; shapeWords() lays into the catalog only the keys no language file has, so t() answers them everywhere (errors too),
 * and the translation run can add them without a change in the code.
 */
import { has, lazyStrings } from './i18n.js';

export const SHAPE_WORDS = {
  'shape.title': 'Shape the slab',
  'shape.none': 'The slab is flat.',
  'shape.start': 'Shape the slab',
  'shape.stop': 'Make the slab flat',
  'shape.under': 'Underside',
  'shape.under.follow': 'Follows the top (same thickness)',
  'shape.under.flat': 'Stays flat (thickness varies)',
  'shape.thinnest': 'Thinnest',
  'shape.volume': 'Volume of the slab',
  'shape.box': 'Height of the point from the top of the slab',
  'shape.points': 'Shape points',
  'shape.copy': 'Copy the shape points',
  'shape.paste': 'Paste shape points',
  'shape.copied': '{n} shape points copied.',
  'shape.pasted': '{n} shape points pasted.',
  'shape.paste.left': '{n} points were outside and were left out.',
  'shape.paste.zero': 'The height of the base point is taken as zero.',
  'shape.note': 'Heights are from the top of the slab, up or down. Drag a point in the plan to move it, click it to type its height, Delete removes it. Walls, rooms and stairs stay on the flat top.',
  'shape.hint.paste': 'Click where the lower left corner of what was copied goes. Esc cancels.',
  'shape.err.area': 'A raised or sunk area keeps a flat slab.',
  'shape.err.beamblock': 'A beam and block floor keeps a flat slab.',
  'shape.err.joists': 'A floor with joists keeps the same thickness everywhere: set the underside to follow the top.',
  'shape.err.least': 'The least thickness is from 5 mm to 2000 mm.',
  'shape.err.range': 'A height of the shape is from 2000 mm below to 2000 mm above the top of the slab.',
  'shape.err.thin': 'The slab would be thinner than its least thickness. Raise the low point, lower the least thickness or make the slab thicker.',
  'shape.err.thin.at': '{what} would leave the slab {have} thick, less than its least thickness.',
  'shape.err.nothing': 'Copy shape points first.',
  'shape.err.pasteoff': 'None of the copied points fall on this floor.',
  'shape.err.pastemany': 'A floor takes 60 shape points at most; paste fewer.',
  'shape.err.copymany': 'The ground has more than 5000 points: too many to copy.',
  'res.rg.lift': 'Height above the ground',
  'res.rg.material': 'Material',
  'res.rg.nomaterial': 'By its kind',
  'res.rg.color': 'Color',
  'res.rg.color.kind': 'Color of its kind',
  'sched.title.groundregions': 'Ground regions',
  'sched.col.areaslope': 'Area on the slope',
};

export function shapeWords() {
  let s = null;
  for (const [k, v] of Object.entries(SHAPE_WORDS)) if (!has(k)) (s ||= lazyStrings())[k] = v;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solids-words.js (MW.1658): English words for the free Solid until the language files carry the keys (a language file that has
 * the key wins). Translator notes: a "solid" is a free 3D shape the person draws (an outline pushed out, or turned about a line),
 * not a material state. "Outline" is the closed edge drawn. "Taper" is the angle by which the sides lean in. "Turn" is revolve.
 * A "cut" solid removes its volume from what it meets. SOLID is a command word and stays in English.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'solid.name': 'Solid',
  'solid.tool.title': 'Solid: draw an outline on a plan, work plane, section or elevation, then extrude it or turn it about an axis; it can also cut (command word SOLID)',
  'solid.where': 'Draw on', 'solid.where.plan': 'This plan', 'solid.where.wp': 'Work plane',
  'solid.draw': 'Shape', 'solid.draw.line': 'Line', 'solid.draw.polyline': 'Polyline', 'solid.draw.rect': 'Rectangle', 'solid.draw.circle': 'Circle', 'solid.draw.arc': 'Arc',
  'solid.base': 'Height above level', 'solid.offset': 'Distance behind the view plane',
  'solid.d1': 'Depth up or towards you', 'solid.d2': 'Depth down or away', 'solid.taper': 'Taper °', 'solid.angle': 'Turn angle °',
  'solid.cut': 'Cut', 'solid.cut.note': 'A cut solid is shown see-through and removes its volume from walls, floors, roofs, ceilings, masses, beams, columns and other solids it meets. Curved walls cannot be cut.',
  'solid.cut.takes': { one: 'Cuts {n} element, {v}', other: 'Cuts {n} elements, {v}' },
  'solid.cut.failed': 'Something it meets could not be cut.', 'solid.cut.curved': 'A curved wall cannot be cut: the solid leaves it whole.',
  'solid.category': 'Category', 'solid.cat.generic': 'Generic model', 'solid.cat.furniture': 'Furniture', 'solid.cat.column': 'Column', 'solid.cat.beam': 'Beam', 'solid.cat.member': 'Member', 'solid.cat.plate': 'Plate', 'solid.cat.footing': 'Footing',
  'solid.material': 'Material', 'solid.material.none': 'None',
  'solid.extrude': 'Extrude', 'solid.turn': 'Turn', 'solid.face': 'Up to a face', 'solid.face.pick': 'Pick a face', 'solid.face.again': 'Pick another', 'solid.face.off': 'Remove the limit', 'solid.face.taken': 'Face taken.',
  'solid.face.use3d': 'Pick the face in the plan or the 3D view.',
  'solid.limit.on': 'The depth follows the picked face.', 'solid.limit.gone': 'The picked face is gone or no longer flat. The last depth is kept.', 'solid.limit.behind': 'The picked face is now on the other side of the outline. The last depth is kept.', 'solid.limit.flat': 'The picked face now runs along the extrusion. The last depth is kept.',
  'solid.prop.name': 'Name', 'solid.kind': 'Made by', 'solid.kind.extrude': 'Extrude', 'solid.kind.turn': 'Turn about an axis',
  'solid.volume': 'Volume', 'solid.level': 'Level', 'solid.outline': 'Outline', 'solid.edit': 'Edit the outline', 'solid.edit.done': 'Done editing',
  'solid.made': 'Solid made: {v}', 'solid.need.outline': 'Draw a closed outline first.',
  'solid.hint.line': 'Click the start and end of each line; a click on the first point closes the outline.',
  'solid.hint.polyline': 'Click the corners; click the first point or press Enter to close. Backspace takes back.',
  'solid.hint.rect': 'Click two opposite corners.', 'solid.hint.circle': 'Click the centre, then a point on the circle.',
  'solid.hint.arc': 'Arc: click the start, the end, then a point on the arc. The next arc starts where this one ended.',
  'solid.hint.closed': 'Outline closed. Choose Extrude or Turn.', 'solid.hint.axis': 'Turn: click the first point of the axis.', 'solid.hint.axis2': 'Click the second point of the axis.',
  'solid.hint.face': 'Click a flat face in the 3D view, or an element or the solid itself in the plan.',
  'solid.hint.edit': 'Click a corner to pick it up. Drawing a new closed outline replaces the old one.', 'solid.hint.edit2': 'Click where the corner goes.',
  'solid.sch.title': 'Solids', 'solid.sch.name': 'Name', 'solid.sch.category': 'Category', 'solid.sch.material': 'Material', 'solid.sch.volume': 'Volume (m³)', 'solid.sch.level': 'Level', 'solid.sch.cut': 'Cut', 'solid.sch.yes': 'Yes',
  'model.solid.name': 'Solid',
  'model.err.solid.outline': 'The outline needs at least three corners (or two arcs) and some area.', 'model.err.solid.cross': 'The outline crosses itself.',
  'model.err.solid.depth': 'Give a depth on at least one side.', 'model.err.solid.taper': 'That taper makes the outline cross itself. The largest that works here is {max}°.',
  'model.err.solid.angle': 'The turn angle is between 0 and 360 degrees.', 'model.err.solid.axis': 'The axis needs two different points.',
  'model.err.solid.axisside': 'The whole outline must be on one side of the axis (it may touch it).', 'model.err.solid.face': 'No flat face to measure to there.',
};

export function solidWords() {
  const s = lazyStrings();
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

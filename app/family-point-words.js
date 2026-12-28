/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-point-words.js (MW.1657): English sentences for families placed by points until the language files carry the keys (a language
 * file that has the key wins). Translator notes: a "point" is one of the numbered places a person clicks to put such a family in the model.
 * "Bar between two points" is a solid that runs from one point to another; "Panel through points" is a flat sheet with a thickness whose
 * corners are three or four points. "Roll" turns a bar about its own length. "Test positions" moves the points in the editor's preview.
 */
import { lazyStrings } from './i18n.js';

export const EN = {
  'fam.pt.tab': 'Points',
  'fam.ed.tab.points': 'Points',
  'fam.ed.op.span': 'Bar between two points',
  'fam.ed.op.panel': 'Panel through points',
  'fam.pt.intro': 'A family with points is placed by clicking them one after another. Point 1 is the element\'s origin. A formula can read p2.x, p2.y, p2.z (from point 1) and dist_1_2.',
  'fam.pt.add': 'Add point',
  'fam.pt.name': 'Name of point {n}',
  'fam.pt.default': 'Default {axis} of point {n}',
  'fam.pt.up': 'Move point {n} up',
  'fam.pt.down': 'Move point {n} down',
  'fam.pt.remove': 'Remove point {n}',
  'fam.pt.point': 'Point {n}',
  'fam.pt.named': 'Point {n}: {name}',
  'fam.pt.test': 'Test positions',
  'fam.pt.test.note': 'Type a position, or drag a numbered handle in the preview. Test positions are not saved.',
  'fam.pt.test.reset': 'Back to defaults',
  'fam.pt.test.of': 'Test {axis} of point {n}',
  'fam.pt.span': 'Bar between two points',
  'fam.pt.panel': 'Panel through points',
  'fam.pt.from': 'From point',
  'fam.pt.to': 'To point',
  'fam.pt.corner': 'Corner {n}',
  'fam.pt.nocorner': 'none (triangle)',
  'fam.pt.shape': 'Profile',
  'fam.pt.shape.rect': 'Rectangle',
  'fam.pt.shape.round': 'Round',
  'fam.pt.shape.outline': 'Outline',
  'fam.pt.width': 'Profile width',
  'fam.pt.height': 'Profile height',
  'fam.pt.radius': 'Radius',
  'fam.pt.outline': 'Outline points (across, up)',
  'fam.pt.start': 'Start offset',
  'fam.pt.end': 'End offset',
  'fam.pt.offsets.note': 'A positive offset stops the bar short of its point; a negative one runs it past.',
  'fam.pt.roll': 'Roll (degrees)',
  'fam.pt.toward': 'Upright bar: profile top toward',
  'fam.pt.thickness': 'Thickness',
  'fam.pt.side': 'Side',
  'fam.pt.side.front': 'In front (corners clicked anticlockwise)',
  'fam.pt.side.back': 'Behind',
  'fam.pt.side.middle': 'Centred',
  'fam.pt.panel.note': 'Four corners that are not flat are drawn as two triangles, split along the shorter diagonal.',
  'fam.pt.own.note': 'Each element placed by points has a shape of its own, so the file grows with every one.',
  'fam.err.pts.count': 'A family placed by points has 2 to 12 points.',
  'fam.err.pts.bad': 'Point {n} has no usable default position.',
  'fam.err.pts.same': 'Points {a} and {b} are in the same place. Put them apart.',
  'fam.err.pts.line': 'The corners of {name} are on one line. Move one of them.',
  'fam.err.pts.cross': 'The corners of {name} cross over. Give them in order round the edge.',
  'fam.err.pts.short': '{name}: the end offsets leave no length between its points.',
  'fam.err.pts.ref': '{name} names a point the family does not have.',
  'fam.err.pts.host': 'A door or window family, or a script family, cannot be placed by points.',
  'fam.err.pts.nested': '{name}: a family placed by points cannot be put inside another family.',
  'fam.err.pts.none': '{name}: bars and panels between points need the family to have points.',
  'fam.err.pts.used': 'Point {n} is used by a solid or a formula. Change that first.',
  'fam.err.pts.void': '{name}: a bar or panel between points cannot be a void.',
  'fam.pt.place': 'Point {n} of {total}: {name}. Click it; Backspace takes back the last point, Escape leaves.',
  'fam.pt.place.3d': 'Point {n} of {total}: {name}. Click a corner, edge, face or level; Backspace takes back the last point, Escape leaves.',
  'fam.pt.offset': 'Height above the level',
  'fam.pt.placed': 'Placed {name}.',
  'fam.pt.moved': 'Moved point {n}.',
  'fam.pt.props': 'Points (from the level)',
  'fam.pt.coord': '{axis} of point {n}',
  'fam.pt.length': 'Length',
  'fam.pt.area': 'Area',
  'copylv.n.placed': '{n} placed by points',
  'copylv.kind.placed': 'Placed by points',
  'fam.pt.sched.length': 'Total length',
  'fam.pt.sched.area': 'Total area (m²)',
  'fam.pt.grip': 'Point {n} of {name}: drag to move it.',
};

export function pointWords() {
  const s = lazyStrings();
  if (s['fam.pt.tab'] !== undefined && s['fam.pt.grip'] !== undefined) return;
  for (const k of Object.keys(EN)) if (s[k] === undefined) s[k] = EN[k];
}

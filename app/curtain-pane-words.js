/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English strings of the pane types and the corner post of curtain systems (MW.1634), kept here until the
   translation run copies them into lang/en.json (a translator note stands beside each); other languages fall back to this English.
   Read through PW(), which lets t() win when it knows the key. */
import { t, has, fill, lazyStrings } from './i18n.js';

export const PANE_WORDS = {
  // translator: Properties of a curtain system: heading over the list of pane types (what fills a pane: glass, a solid panel, nothing)
  'curtain.pane.title': 'Pane types',
  // translator: name of the ready pane type that is ordinary glass
  'curtain.pane.glass': 'Glass',
  // translator: name of the ready pane type that is an opaque panel
  'curtain.pane.solid': 'Solid panel',
  // translator: a pane with nothing in it: a hole
  'curtain.pane.empty': 'Empty',
  // translator: list label: the pane type to put into panes
  'curtain.pane.pick': 'Type to apply',
  // translator: button: the next clicks on panes give them the chosen type
  'curtain.pane.apply': 'Apply to panes',
  // translator: status line while applying a pane type; Escape is the key on the keyboard
  'curtain.pane.hint': 'Click panes to give them this type: in the plan or the 3D view. Escape ends.',
  // translator: field label: the name of a pane type
  'curtain.pane.name': 'Name',
  // translator: list label: whether a pane type is glass or an opaque panel
  'curtain.pane.kind': 'Kind',
  // translator: field label: the thickness of a pane type; empty means as the system's panes
  'curtain.pane.thickness': 'Thickness',
  // translator: list label: the material of a pane type
  'curtain.pane.material': 'Material',
  // translator: first entry of the material list of a glass pane type
  'curtain.pane.mat.glass': 'Glass',
  // translator: first entry of the material list of a solid pane type
  'curtain.pane.mat.aluminium': 'Aluminum',
  // translator: field label of the box for the name of a new pane type
  'curtain.pane.add': 'New type',
  // translator: hint inside that box
  'curtain.pane.add.ph': 'name, then Enter',
  // translator: button that removes a pane type
  'curtain.pane.remove': 'Remove type',
  // translator: note under a pane type that panes use, which is why it cannot be removed; {n} = how many panes
  'curtain.pane.used': 'Used by {n} panes',
  // translator: message when a new or renamed pane type has no name
  'curtain.pane.noname': 'Give the pane type a name.',
  // translator: title of a box asking which of the panes above each other was meant
  'curtain.pane.which': 'Which pane?',
  // translator: button in that box: row {n} counted from the bottom, with the heights it spans
  'curtain.pane.row': 'Row {n} from the bottom ({from} to {to})',
  // translator: name of the undo step: a pane was given a type
  'curtain.pane.undo': 'Pane type',
  // translator: schedule column: number of panes of one type; {name} = the type's name
  'curtain.pane.col': '{name} panes',
  // translator: Properties of a curtain system: tick box; where two systems meet at an angle they share one post
  'curtain.corner': 'Corner post',
  // translator: note under that tick box
  'curtain.corner.note': 'One post where this system meets another at an angle (15 to 165 degrees).',
  // translator: field label: what the top of a curtain system follows: a level of the building, or a height typed in
  'curtain.top.follow': 'Top',
  // translator: first entry of that list: the top is a typed height, it follows no level
  'curtain.top.height': 'Height',
  // translator: field label: distance of the top above the level it follows (negative = below)
  'curtain.top.offset': 'Top offset',
  // translator: field label: distance of the base of the system above its own level (negative = below)
  'curtain.base.offset': 'Base offset',
  // translator: status line: the level a curtain system's top followed was deleted
  'curtain.top.gone': 'The level the top followed is gone: the curtain system keeps its height.',
  // translator: refusal: the chosen level and offset put the top at or below the base of the curtain system
  'model.err.cw.topbelow': 'The top of a curtain system would be at or below its base: nothing was changed.',
  // translator: refusal: only an upright system drawn along a line, not attached to a roof, can follow a level
  'model.err.cw.topkeep': 'A system laid on a face or attached to a roof keeps its own top.',
  // translator: heading in Properties for the corner at the start point of the line the system was drawn along
  'curtain.corner.start': 'Start corner',
  // translator: heading in Properties for the corner at the end point of that line
  'curtain.corner.end': 'End corner',
  // translator: list label: what stands at a corner of two curtain systems: a mullion, or nothing
  'curtain.corner.kind': 'Corner',
  // translator: entry: a mullion (a post) stands at the corner
  'curtain.corner.mullion': 'Mullion',
  // translator: entry: no post; the two glass panes meet, each edge cut at half the corner angle
  'curtain.corner.none': 'No mullion (mitred glass)',
  // translator: list label: the cross-section shape of the corner mullion
  'curtain.corner.section': 'Section',
  // translator: cross-section shape: a solid block
  'curtain.corner.block': 'Block',
  // translator: cross-section shape: an L with two legs, one along each system
  'curtain.corner.angle': 'Angle',
  // translator: cross-section shape: a round post
  'curtain.corner.round': 'Round',
  // translator: field label: width of the corner mullion
  'curtain.corner.width': 'Width',
  // translator: field label: depth of the corner mullion
  'curtain.corner.depth': 'Depth',
  // translator: list label: material of the corner mullion
  'curtain.corner.material': 'Material',
  // translator: first entry of that list: the same material as the border pieces
  'curtain.corner.mat.frame': 'As the border',
  // translator: field label: the gap left between two glass panes that meet at a corner without a post (0 to 30 mm)
  'curtain.corner.joint': 'Glass joint',
  // translator: name of the undo step: a corner of two curtain systems was changed
  'curtain.corner.undo': 'Curtain corner',
  // translator: refusal; {what} = the mark of a door or window, such as D1
  'model.err.cw.cornerdoor': 'The corner cannot go without a mullion: the end pane holds {what}.',
  // translator: refusal: a door or a window was to go into a pane whose edge is cut at a corner
  'model.err.cw.in.mitred': 'This pane is mitred at a corner: it cannot take a door or a window.',
  // translator: refusal: the typed size of a corner mullion cannot be built at this angle
  'model.err.cw.cornersize': 'That size does not fit this corner.',
};
// MW.1675: the refusals above are read by the editor's own t(): laid into the catalog where a language file does not have them yet
try { const S = lazyStrings(); for (const [k, v] of Object.entries(PANE_WORDS)) if (k.startsWith('model.err.') && !(k in S)) S[k] = v; } catch (e) { /* no catalog: PW() still reads the English here */ }

/** The language file's string when it has one, else the English here. */
export const PW = (key, vars = {}) => (has(key) ? t(key, vars) : fill(PANE_WORDS[key] ?? key, vars));

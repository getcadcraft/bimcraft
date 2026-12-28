/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-markups-words.js (MW.1659): the words of issue markups. The English stands here until the keys are in lang/en.json (a
 * translator note stands beside each); `kw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const MARKUP_WORDS = {
  // translator: heading of the small row of drawing tools for the chosen issue
  'mk.row': 'Markup',
  // translator: tools that draw over a view, for an issue: a revision-style cloud, an arrow, words, a free line, a measured distance, a framed verdict
  'mk.cloud': 'Cloud',
  'mk.arrow': 'Arrow',
  'mk.text': 'Text',
  'mk.freehand': 'Freehand',
  'mk.dimcheck': 'Dimension check',
  'mk.stamp': 'Stamp',
  // translator: label of the box holding the words of a markup
  'mk.words': 'Words',
  'mk.color': 'Color',
  // translator: label of the choice of a stamp's word
  'mk.stampword': 'Stamp word',
  'mk.stamp.approved': 'Approved',
  'mk.stamp.rejected': 'Rejected',
  'mk.stamp.revise': 'Revise',
  'mk.stamp.info': 'For information',
  // translator: a stamp whose word is typed in the Words box
  'mk.stamp.typed': 'Typed words',
  'mk.delete': 'Delete markup',
  'mk.hide': 'Hide this issue’s markups',
  'mk.show': 'Show this issue’s markups',
  'mk.hideall': 'Hide all markups',
  'mk.showall': 'Show all markups',
  'mk.print': 'Print markups',
  // translator: tooltip of the "Print markups" tick
  'mk.print.title': 'Off: PDF, DWG and DXF output leave all markups out. On: they are on their own layer, "Markups".',
  // translator: said after a tool is picked
  'mk.how.cloud': 'Drag a box, or click two corners.',
  'mk.how.arrow': 'Drag from the tail to the head, or click both.',
  'mk.how.text': 'Type the words, then click where they go.',
  'mk.how.freehand': 'Drag to draw.',
  'mk.how.dimcheck': 'Click the two points to measure.',
  'mk.how.stamp': 'Click where the stamp goes.',
  'mk.need.words': 'Type the words in the Words box first.',
  'mk.need.issue': 'Choose an issue in the Issues list first.',
  'mk.need.sheet': 'Save the sheet first, then open it again to draw on it.',
  'mk.need.point': 'Click on the model.',
  'mk.added': 'Markup added to “{title}”.',
  'mk.deleted': 'Markup deleted.',
  // translator: the name of an undo step
  'mk.undo.label': 'issue markups',
  'mk.undo.issues': 'issues',
  'mk.undo.verb': 'Changed',
  // translator: the name of a view kept with an issue; {name} is a view or sheet name
  'mk.view.sheet': 'Sheet {name}',
  'mk.view.plan': 'Plan {name}',
  'mk.view.rcp': 'Ceiling plan {name}',
  'mk.view.elevation': 'Elevation {name}',
  'mk.view.section': 'Section {name}',
  'mk.view.gone': 'That view is no longer in the model.',
  // translator: said after a BCF file is merged into the list; all are numbers
  'mk.merged': 'Added: issues {added}, comments {comments}, views {views}, markups {markups}.',
  // translator: line in the Save dialog's list of what only BimCraft reads back; {n} is a number
  'mk.leftout': 'Issues and their markups: {n}',
};

export const kw = (key, vars = {}) => (has(key) || !(key in MARKUP_WORDS) ? t(key, vars) : fill(MARKUP_WORDS[key], vars));

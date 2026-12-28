/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outside-words.js — the words of Design checks' "Outside the shell" group (0.16 MW.1586). English lives here; a language file that has
 * the key wins, so the translation run can add them without a change in the code.   say(key, vars) → text
 */
import { t, has, fill } from './i18n.js';

export const OUTSIDE_WORDS = {
  'dc.group.outsideshell': 'Outside the shell',
  'dc.f.shellpast.title': '{name} sticks out past the outside walls',
  'dc.f.shellpast.why': 'Part of it is beyond the outside face of the walls of its level{wall}.',
  'dc.f.shellout.title': '{name} is outside the building',
  'dc.f.shellout.why': 'All of it is beyond the outside face of the walls of its level. It may be meant: a porch, for one.',
  'dc.f.shellroof.title': '{name} comes through the roof',
  'dc.f.shellroof.why': 'Its top is above the outer surface of the roof over it.',
  'dc.f.shellnone.title': 'Outside the shell was not checked on {level}',
  'dc.f.shellnone.why': 'No closed outline of outside walls is known on this level, so nothing says where its outside is. Draw outside walls that close, or mark the walls as external.',
  'dc.f.shell.wall': ', at {wall}',
  'dc.fig.past': 'Past the outside face',
  'dc.fig.outlen': 'Length outside',
  'dc.fig.outarea': 'Area outside',
  'dc.fig.above': 'Above the roof',
  'dc.n.outsideshell': '{n} beams, members, ceilings and floors',
  'dc.see.outsideshell': 'It looks only at what comes out past the outside walls or through the roof. Columns, walls, ducts, pipes, furniture and the roof itself with its overhang are not looked at, nor are elements under a window canopy or rafters and purlins past the walls. Floors with the use Balcony or Canopy, elements marked Meant to stick out, and beams and members whose name or type holds balcony, canopy, overhang, cantilever or eave (English words only) are left alone. A courtyard closed by walls counts as outside when its space is named courtyard, patio, light well or the like. A floor counts as inside when it is inside the walls of its own level or of the level below.',
  'dc.basis.confirm': 'Designer is responsible for confirming values.',
  'dc.limit.shell_tol': 'Outside the shell: tolerance',
  'dc.shell.meant': 'Meant to stick out',
  'dc.shell.marked': 'Marked Meant to stick out. Undo, or clear the mark in the element\'s Properties, to have it checked again.',
  'dc.shell.prop': 'Meant to stick out',
  'dc.shell.prop.help': 'Design checks leaves a marked element out of Outside the shell.',
  'dc.shell.bcf': 'Save as BCF',
  'dc.shell.bcf.saved': 'Saved {n} issues to {file}.',
  'dc.shell.word.beam': 'Beam',
  'dc.shell.word.member': 'Member',
  'dc.shell.word.wall': 'a wall',
  'model.fl.use.balcony': 'Balcony',
  'model.fl.use.canopy': 'Canopy',
  'model.fl.balcony': 'Balcony',
  'model.fl.canopy': 'Canopy',
};

export function say(key, vars = {}) {
  if (has(key)) return t(key, vars);
  const en = OUTSIDE_WORDS[key];
  return en === undefined ? t(key, vars) : fill(en, vars);
}

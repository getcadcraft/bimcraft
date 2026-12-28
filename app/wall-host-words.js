/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-host-words.js — MW.1653: the English words of walls hosted on walls. They are laid into the catalog only where the language
 * file has no key, so a translated page keeps its own words once the keys are in lang/*.json.
 */
import { lazyStrings } from './i18n.js';

export const WORDS = {
  'hostwall.tool.hint': 'Click the wall to host on, near the face the picked wall is to lie against. Esc cancels.',
  'hostwall.button': 'Host on a wall',
  'hostwall.free': 'Set free',
  'hostwall.row': 'Host wall',
  'hostwall.named': '{type} on {level}, {length} long',
  'hostwall.face': 'Face',
  'hostwall.face.inside': 'Inside face',
  'hostwall.face.outside': 'Outside face',
  'hostwall.gap': 'Gap to the face',
  'hostwall.start': 'From the host start',
  'hostwall.end': 'From the host end',
  'hostwall.note': 'This wall follows its host and has the same door and window openings. Edit an opening on the host.',
  'hostwall.opening': 'Comes from the host wall: change it there.',
  'hostwall.hosted': 'Walls hosted on this wall: {n}',
  'hostwall.done': 'The wall is now hosted: it follows its host and takes its openings.',
  'hostwall.freed': 'The wall is set free. Its openings stay as ordinary openings.',
  'hostwall.err.same': 'Pick another wall: a wall cannot host itself.',
  'hostwall.err.curved': 'A curved wall cannot be hosted or be a host.',
  'hostwall.err.taper': 'A wall with two thicknesses cannot be hosted or be a host.',
  'hostwall.err.slant': 'A slanted wall cannot be hosted or be a host.',
  'hostwall.err.stack': 'A stacked wall cannot be hosted or be a host.',
  'hostwall.err.level': 'The host must be on the same level.',
  'hostwall.err.cycle': 'A wall cannot host its own host.',
  'hostwall.err.short': 'The wall would be too short against that host.',
  'hostwall.err.off': 'This wall is hosted: it can only move along its host. Choose Set free in its properties to move it off.',
  'hostwall.err.derived': 'This opening comes from the host wall. Change it on the host.',
  'hostwall.err.value': 'Type a length.',
  'hostwall.del.title': 'Other walls are hosted here',
  'hostwall.del.line': 'Hosted walls: {n}. Delete them too, or set them free where they stand?',
  'hostwall.del.too': 'Delete them too',
  'hostwall.del.free': 'Set them free',
  'hostwall.del.cancel': 'Cancel',
};

export function ensureWords() {
  try { const s = lazyStrings(); for (const [k, v] of Object.entries(WORDS)) if (!(k in s)) s[k] = v; } catch (e) { /* no catalog yet */ }
}
ensureWords();

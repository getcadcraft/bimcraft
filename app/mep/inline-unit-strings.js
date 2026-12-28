/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English strings of a unit cut into a pipe or duct run (MW.1701), kept here until the translation run copies them into
   lang/en.json; other languages fall back to this English. Read through IT(), which lets t() win when it knows the key.
   Translators: a "unit" is a pump, fan or other piece of equipment with two connections in line; a "run" is a drawn pipe or duct;
   a "leg" is one straight stretch of a run between two corners. {have} {want} are connection sizes (DN50, 2", 300×200 mm);
   {need} {length} are millimetres. */
import { t, has } from '../i18n.js';

export const STRINGS = {
  'mep.eq.err.inline.not': 'This unit does not have two connections facing each other in line, so it does not cut a run.',
  'mep.eq.err.inline.tray': 'Units are not cut into cable trays or conduits.',
  'mep.eq.err.inline.onpipe': 'This unit has pipe connections: it goes on a pipe, not on a duct.',
  'mep.eq.err.inline.onduct': 'This unit has duct connections: it goes on a duct, not on a pipe.',
  'mep.eq.err.inline.pipesize': 'This unit’s connection is {have} and the pipe is {want}: add a reducer each side, or use a unit with {want} connections.',
  'mep.eq.err.inline.ductsize': 'This unit’s connection is {have} and the duct is {want}: add a reducer each side, or use a unit with {want} connections.',
  'mep.eq.err.inline.shape': 'This unit’s connection is {have} and the duct is {want}, of another shape: add a transition each side, or draw the duct in the unit’s shape.',
  'mep.eq.err.inline.system': 'This unit’s connections are for another service than this run.',
  'mep.eq.err.inline.level': 'Units go on level or gently sloped runs for now.',
  'mep.eq.err.inline.short': 'This leg is too short for the unit: it needs {need} mm between its connections and the leg is {have} mm long.',
  'mep.eq.err.inline.nearend': 'Too near a corner or an end of the run: the unit needs {need} mm of straight run each side of the point.',
  'mep.eq.err.inline.valve': 'A valve is in the way here.',
  'mep.eq.err.inline.weld': 'A field weld is in the way here.',
  'mep.eq.err.inline.instrument': 'An instrument is in the way here.',
  'mep.eq.err.inline.branch': 'A branch joins the run here.',
  'mep.eq.err.inline.corners': 'The run cannot be cut here: two of its corners are on one spot.',
  'mep.eq.err.inline.turnsize': 'The two connections differ in size or shape, so the ends cannot be swapped.',
  'mep.eq.altfree': 'Hold Alt to place it freely.',
  'mep.eq.turnround': 'Turn round',
  'mep.eq.turnround.hint': 'Swaps the unit’s two ends; the runs stay where they are.',
  'mep.eq.hud.inline': '{name} cuts the run here · Alt places it freely',
  'mep.eq.done.inline': '{name} placed in the run and connected on both sides.',
};

export function IT(key, vars = {}) {
  if (has(key)) return t(key, vars);
  return String(STRINGS[key] ?? t(key, vars)).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}

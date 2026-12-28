/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-check-ui.js — Mark as checked for the room heating and cooling loads: the record lives on the project of the IFC in its own set
 * (CadCraft_RoomLoadsCheck), the figures are each room's heat loss and cooling peak and the totals of this model's rooms (linked models' rooms are left out).
 *
 *   roomCheck(host) → calcCheck() on this set   · roomCheckBlock(host, rooms | null, rerender) → element   · leadLine(schedule) → the CSV's first line
 */
import { calcCheck, checkBlock } from './calc-check-ui.js';
import { roomFigures } from './calc-check.js';
import * as W from './ifc/api.js';

export const ROOM_CHECK_PSET = 'CadCraft_RoomLoadsCheck';
export function roomCheck(host, rerender = () => {}) {
  return calcCheck({
    editor: () => host.editor?.() || null, W: host.W || W, pset: ROOM_CHECK_PSET, status: host.status,
    figures: (run) => roomFigures(run.rooms),
    write: (change, label) => { host.editor().modelChange(change, { label, verb: null }); host.afterEdit(); rerender(); },
  });
}
export const roomCheckBlock = (host, rooms, rerender) => checkBlock(roomCheck(host, rerender), rooms ? { rooms, key: rooms } : null);
/** The CSV of a schedule that names who checked it starts with that line. */
export function leadLine(sc) {
  if (!sc?.lead) return '';
  const s = String(sc.lead).replace(/^[=+\-@\t\r]/, "'$&");
  return (/[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s) + '\r\n';
}

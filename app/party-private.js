/* SPDX-License-Identifier: Apache-2.0 */
/**
 * party-private.js (MW.1639): "Private to my firm". A note carries the id of the party it is private to; the parties are the model's own list
 * (responsibilities.js). It is a rule for what is handed over, not a lock: whoever holds the file can read it. No DOM.
 *
 *   plan text note       property PrivateTo in the annotation's set CadCraft_PlanAnno
 *   own sheet note set   privateTo in the set's JSON (CadCraft_NoteSets)
 *   issue and comment    privateTo on the object (in a .bcf: the file bimcraft-private.json in the issue's folder, bcf.js)
 *
 * "This computer works for" is kept on this computer, per project (by the project's GlobalId), never in the file.
 */
import { ids, val } from './ifc-util.js';
import { readResponsibilities } from './responsibilities.js';

export const PROP = 'PrivateTo';
export const PARTY_RE = /^[a-z][a-z0-9]{0,11}$/;
export const partyId = (v) => (PARTY_RE.test(String(v ?? '')) ? String(v) : '');

const store = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
export function projectGuid(w) {
  const list = ids(w.api, w.mid, 'IFCPROJECT');
  return list.length ? String(val(w.api.GetLine(w.mid, list[0], false).GlobalId) || '') : '';
}
const keyOf = (w, kind) => 'bimcraft.' + kind + ':' + projectGuid(w);
/** The party this computer works for in this project, or '' when none is set or the one set is no longer in the list. */
export function readMyParty(w) {
  const id = partyId(store()?.getItem(keyOf(w, 'myparty')));
  return id && readResponsibilities(w).parties.some((p) => p.id === id) ? id : '';
}
export function writeMyParty(w, id) {
  const s = store();
  if (!s) return;
  if (partyId(id)) s.setItem(keyOf(w, 'myparty'), id); else s.removeItem(keyOf(w, 'myparty'));
}
/** The host's tick "Guests see only the date schedules for all parties" (off by default). */
export const readGuestSchedules = (w) => store()?.getItem(keyOf(w, 'guestdates')) === '1';
export function writeGuestSchedules(w, on) {
  const s = store();
  if (!s) return;
  if (on) s.setItem(keyOf(w, 'guestdates'), '1'); else s.removeItem(keyOf(w, 'guestdates'));
}
export const partyName = (w, id) => readResponsibilities(w).parties.find((p) => p.id === id)?.name || id;
// ---- what is shown and printed (kept on this computer, for every project)
const flag = (k) => store()?.getItem('bimcraft.' + k) === '1';
const setFlag = (k, on) => { const s = store(); if (!s) return; if (on) s.setItem('bimcraft.' + k, '1'); else s.removeItem('bimcraft.' + k); };
export const hidePrivate = () => flag('hideprivate');
export const setHidePrivate = (on) => setFlag('hideprivate', on);
export const printMine = () => flag('printprivate');
export const setPrintMine = (on) => setFlag('printprivate', on);
let forParty = null;   // set while something is drawn for another party (the issue package): its own notes only, and only when ticked
export async function printingFor(party, fn) { forParty = party || null; try { return await fn(); } finally { forParty = null; } }
/** May this note be printed? A public one always; a private one only when "Print my private notes" is ticked and it is this computer's party's. */
export function printable(w, privateTo) {
  if (!privateTo) return true;
  const mine = readMyParty(w);
  return printMine() && privateTo === mine && (!forParty || forParty === mine);
}
/** Is this note one of another party's (shown read-only, never printed)? With no party set here, every private note is. */
export const isOthers = (w, privateTo) => !!privateTo && privateTo !== readMyParty(w);

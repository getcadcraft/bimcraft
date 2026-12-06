/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pin-core.js — what the writer needs to know about a pin (0.12.2 FX.716): the property set, the test and the refusal. No imports
 * of the model modules (model-write.js loads this one); the operations are in pin.js.
 */
import { t as tr } from './i18n.js';

export const PIN_PSET = 'CadCraft_Pin';
const isTrue = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v ?? ''));

/** The word a person knows the element by: wall, door, window, floor, ... else "element". */
export function pinKindOf(w, id) {
  const cls = String(w.api.GetLine(w.mid, id, false)?.constructor?.name || '').toLowerCase();
  const map = [['wall', 'wall'], ['door', 'door'], ['window', 'window'], ['slab', 'floor'], ['column', 'column'], ['stair', 'stair'], ['ramp', 'ramp'], ['railing', 'railing'], ['roof', 'roof'],
    ['covering', 'ceiling'], ['beam', 'beam'], ['footing', 'footing'], ['pile', 'pile'], ['furnishing', 'item'], ['member', 'member'], ['annotation', 'picture'], ['space', 'room'], ['curtain', 'curtain'], ['proxy', 'item']];
  for (const [k, v] of map) if (cls.includes(k)) return v;
  return 'element';
}
/** Which of these element ids are pinned (a writer is needed to read the property sets). */
export function pinnedAmong(w, list) { return list.filter((id) => isPinned(w, id)); }
export function isPinned(w, id) {
  if (id === null || id === undefined) return false;
  const ps = w.readPset(id, PIN_PSET);
  return !!ps && isTrue(ps.Pinned);
}
export function pinGuard(w, id) {
  if (!isPinned(w, id)) return;
  const kind = tr('model.pin.kind.' + pinKindOf(w, id));
  throw Object.assign(new Error(tr('model.pin.err', { kind })), { key: 'model.pin.err', fill: { kind } });
}
/** The same for a GlobalId. */
export function pinGuardGuid(w, guid) { const id = w.productByGuid(guid); if (id !== null && id !== undefined) pinGuard(w, id); }


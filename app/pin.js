/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pin.js — Pin and Unpin (0.12.2 FX.716, session message-fixes modify). A pinned element cannot be moved, turned, mirrored,
 * trimmed, split, stretched by a joined wall's edit or deleted until it is unpinned. Stored in the model, on the element itself:
 * the property set CadCraft_Pin { Pinned: true } (the pattern of the wall holds), so it survives Save and reopen, travels with
 * the element in other programs' files and works for any IFC product, ours or not. No DOM; bin/test-bimcraft.mjs --modify runs it.
 *
 *   isPinned(w, id)            true when the element holds a CadCraft_Pin with Pinned on
 *   pinGuard(w, id)            throws the refusal "<kind> is pinned. Unpin it first." (key model.pin.err) when it is pinned
 *   pinnedGuidsIn(w)           the GlobalIds of every pinned element, in file order
 *   setPinned(guids, on)       → op (ONE undo step); an element already in that state is left alone; nothing to change → refused
 *   unpinAll()                 → op, every pinned element
 *   pinKindOf(w, id)           the plain word for what the element is (a key suffix of model.pin.kind.*)
 */
import { op } from './model-ops.js';
import { val } from './ifc-util.js';
import { PIN_PSET, isPinned, pinGuard, pinGuardGuid, pinKindOf } from './pin-core.js';
export { PIN_PSET, isPinned, pinGuard, pinGuardGuid, pinKindOf };

export function pinnedGuidsIn(w) {
  const out = [];
  w.defs(-1);   // builds the index of property sets by element
  for (const [id, defs] of w._defs || []) {
    for (const d of defs) {
      const l = w.api.GetLine(w.mid, d.def, false);
      if (!l || val(l.Name) !== PIN_PSET) continue;
      if (isPinned(w, id)) { const g = w.guidOf(id); if (g) out.push(g); }
      break;
    }
  }
  return out;
}

/** Pin or unpin the elements with these GlobalIds. */
export function setPinned(guids, on) {
  const list = [...new Set(guids)];
  return op((w) => {
    const changed = [];
    for (const g of list) {
      const id = w.productByGuid(g);
      if (id === null || id === undefined) continue;
      if (isPinned(w, id) === !!on) continue;
      w.upsertPset(id, PIN_PSET, [['Pinned', 'IFCBOOLEAN', !!on]]);
      changed.push(id);
    }
    if (!changed.length) throw Object.assign(new Error(on ? 'model.pin.err.already' : 'model.pin.err.notpinned'), { key: on ? 'model.pin.err.already' : 'model.pin.err.notpinned' });
    return { id: changed[0], ids: changed };
  });
}
export function unpinAll() {
  return op((w) => {
    const g = pinnedGuidsIn(w);
    if (!g.length) throw Object.assign(new Error('model.pin.err.none'), { key: 'model.pin.err.none' });
    const ids = [];
    for (const x of g) { const id = w.productByGuid(x); w.upsertPset(id, PIN_PSET, [['Pinned', 'IFCBOOLEAN', false]]); ids.push(id); }
    return { id: ids[0], ids };
  });
}

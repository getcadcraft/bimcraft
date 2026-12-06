/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Systems cabling adapter for BimCraft (copied from tools/syscabling/src/syscabling/hosts/bimcraft.js by tools/syscabling/sync.mjs). 0.13 LVS.
 *
 * Everything is the open model: a read (api.model.read) rebuilds the connection model from the IFC elements and their CadCraft_Syscabling property sets;
 * a write (api.model.write) puts what changed into the model as ONE undo step. The app's own ifc-util.js is imported here and handed to the engine, because
 * a line web-ifc has deleted stays in its lists until that file's ids() filters it.
 */
import { readModel, writeChanges } from './syscabling/ifc.js';
import { ids, val, deleteLine } from '../../ifc-util.js';

const util = { ids, val, deleteLine };

export function makeHost(api) {
  const t = api.t;
  const have = () => !!(api.model && typeof api.model.current === 'function' && api.model.current());
  const levels = () => (have() && typeof api.model.levels === 'function' ? api.model.levels() : []);
  return {
    id: 'bimcraft',
    notes: [t('syscabling.bim.note')],
    levels,
    read() {
      if (!have()) throw new Error(t('syscabling.nomodel'));
      return api.model.read((w) => readModel(w, util));
    },
    async commit(label, model, changes, extra = {}) {
      if (!have()) throw new Error(t('syscabling.nomodel'));
      const lv = levels();
      const snap = JSON.parse(JSON.stringify({ ...model, changes: undefined }));
      const settings = extra.settings ? JSON.parse(JSON.stringify(extra.settings)) : null;
      const ch = { put: [...changes.put], drop: [...changes.drop] };
      const storey = lv[0] ? lv[0].guid : '';
      return api.model.write(label, (w) => writeChanges(w, util, { model: snap, changes: ch, storey, settings }));
    },
    /** The model's own lines, for a tab that must work on elements it did not make (Library items placed in the model): fn(w, util) as in ifc.js. */
    raw(fn) {
      if (!have()) throw new Error(t('syscabling.nomodel'));
      return api.model.read((w) => fn(w, util));
    },
    rawWrite(label, fn) {
      if (!have()) throw new Error(t('syscabling.nomodel'));
      return api.model.write(label, (w) => fn(w, util));
    },
    /** The GlobalId of the element selected in the app ('' when nothing is): lane B, the Cabinet and Rack tabs open the cabinet that goes with it. */
    selectionGuid() {
      if (!have() || typeof api.model.selection !== 'function') return '';
      const sel = api.model.selection();
      if (!sel || !sel.length) return '';
      return api.model.read((w) => w.guidOf(Number(sel[0]))) || '';
    },
    /** Select the element with this GlobalId in the app (the plan and the 3-D view follow). → true when it was found. */
    selectGuid(guid) {
      if (!have() || typeof api.model.select !== 'function') return false;
      const id = api.model.read((w) => w.productByGuid(guid));
      if (!id) return false;
      api.model.select([id]);
      return true;
    },
    selectionPoint() {
      if (!have() || typeof api.model.selection !== 'function') return null;
      const sel = api.model.selection();
      if (!sel || !sel.length) return null;
      return api.model.read((w) => {
        const l = w.api.GetLine(w.mid, Number(sel[0]), false);
        if (!l || !l.ObjectPlacement) return null;
        const M = w.api.GetWorldTransformMatrix(w.mid, l.ObjectPlacement.value);
        return [M[12] * w.unitMm, M[13] * w.unitMm, M[14] * w.unitMm];
      });
    },
  };
}

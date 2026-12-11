/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the RF add-on's adapter for BimCraft (copied from tools/rf/src/rf/hosts/bimcraft.js by tools/rf/sync.mjs). 0.14 MW.431.
 *
 * BimCraft shows the Wi-Fi coverage part only. It reads one level through the add-on API (model.levels, model.levelPlan: walls, openings, rooms) and keeps the person's
 * access points, losses, wall-class changes and limits in the model file itself (a property set on the project, CadCraft_Wifi), so a saved file brings them back.
 * Nothing is drawn into the model's elements; the map is drawn in the panel and is calculated again from the kept inputs when the file is opened.
 */
const PSET = 'CadCraft_Wifi';
const projectOf = (w) => { try { const v = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT); return v.size() ? v.get(0) : null; } catch { return null; } };

export function makeHost(api) {
  const t = api.t;
  let timer = null, pending = null;
  const flush = async () => {
    timer = null; const s = pending; pending = null; if (!s) return;
    try { await api.model.write(t('rf.wifi.save.label'), (w) => { const pid = projectOf(w); if (pid !== null) w.upsertPset(pid, PSET, [['State', 'IFCTEXT', JSON.stringify(s)]]); }); } catch { /* no model open: kept in the page only */ }
  };
  const wifi = {
    levels: () => { try { return api.model.levels().map((l) => ({ guid: l.guid, name: l.name })); } catch { return []; } },
    plan: (storey) => api.model.levelPlan(storey),
    roomName: (r, i) => t('rf.wifi.room', { n: i + 1 }),
    async load() {
      try { return await api.model.read((w) => { const pid = projectOf(w); const p = pid === null ? null : w.readPset(pid, PSET); return p && p.State ? JSON.parse(String(p.State)) : null; }); } catch { return null; }
    },
    save(state) { pending = state; if (timer) clearTimeout(timer); timer = setTimeout(flush, 700); return Promise.resolve(); },
    flush,
    /** 0.14 MW.431: the coloured map under the walls of the plan itself (api.planOverlay, an addition inside 1.7); a host without it keeps the map in the panel. */
    overlay: (storey, spec) => { try { api.planOverlay?.set(storey, spec); } catch { /* the plan is not showing */ } },
  };
  return { id: 'bimcraft', notes: [], wifi, actions: [] };
}

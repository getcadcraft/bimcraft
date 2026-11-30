/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Lightning, earthing and busbars adapter for BimCraft (copied from tools/substation/src/substation/hosts/bimcraft.js by
 * tools/substation/sync.mjs). 0.12 EC.13. Read-only: it reads the open model's solid shapes (every product that has a shape, as triangles in
 * meters, z up) for the rolling sphere and writes nothing into the model. A very large model is thinned: at most MAX_TRIANGLES triangles are kept.
 */
import { ids, lengthUnitMm, productTriangles } from '../../ifc-util.js';

const CLASSES = ['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCSLAB', 'IFCROOF', 'IFCCOLUMN', 'IFCBEAM', 'IFCMEMBER', 'IFCPLATE', 'IFCCURTAINWALL', 'IFCSTAIR', 'IFCRAILING', 'IFCCOVERING', 'IFCBUILDINGELEMENTPROXY', 'IFCCHIMNEY'];
const MAX_TRIANGLES = 60000;

export function makeHost(api) {
  const t = api.t;
  const read = () => {
    const r = api.model.read((w) => {
      const mm = lengthUnitMm(w.api, w.mid), pos = [], idx = [];
      for (const cls of CLASSES) {
        let list = [];
        try { list = ids(w.api, w.mid, cls); } catch { list = []; }
        for (const id of list) {
          let tri = null;
          try { tri = productTriangles(w.api, w.mid, id, mm); } catch { tri = null; }
          if (!tri || !tri.indices.length) continue;
          const base = pos.length / 3;
          for (let i = 0; i < tri.positions.length; i++) pos.push(tri.positions[i] * mm / 1000);   // file units to meters
          for (let i = 0; i < tri.indices.length; i++) idx.push(base + tri.indices[i]);
        }
      }
      return { positions: pos, indices: idx };
    });
    if (!r || !r.indices || !r.indices.length) return null;
    let zMin = Infinity;
    for (let i = 2; i < r.positions.length; i += 3) zMin = Math.min(zMin, r.positions[i]);
    if (Number.isFinite(zMin)) for (let i = 2; i < r.positions.length; i += 3) r.positions[i] -= zMin;   // the lowest point is the ground
    const n = r.indices.length / 3;
    if (n > MAX_TRIANGLES) { const keep = Math.ceil(n / MAX_TRIANGLES), idx = []; for (let k = 0; k < n; k += keep) idx.push(r.indices[k * 3], r.indices[k * 3 + 1], r.indices[k * 3 + 2]); r.indices = idx; }
    const cur = api.model.current && api.model.current();
    r.name = cur && cur.name ? '(' + cur.name + ')' : '';
    return r;
  };
  return { id: 'bimcraft', notes: [t('substation.bim.note')], actions: [], structure: async () => read() };
}

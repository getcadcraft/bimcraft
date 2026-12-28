/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-lamps-bim.js — what the open models hold for view-lamps.js (MW.1767): the fittings (render-bim.js bimLamps, each with its
 * GlobalId) and the switches (res-elec.js Controls). Reads only.
 *   lampData(viewer, models) → { lamps, switches: Map(key → { guid, name, controls }) }     models: bimcraft.js's [{ mi, ifc, model }]
 */
import * as WebIFC from './ifc/api.js';
import { bimLamps } from './render-bim.js';
import { readDevices, isSwitch } from './res-elec.js';
import { ModelWriter } from './model-write.js';

export function lampData(viewer, models) {
  const list = models.map((m) => ({ mi: m.mi, api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0 }));
  const guidOf = new Map();
  const guid = (key) => {
    if (!guidOf.has(key)) {
      const m = [...list].reverse().find((x) => key >= x.keyBase) || list[0];
      let g = null;
      try { g = m.api.GetLine(m.mid, key - m.keyBase, false)?.GlobalId?.value || null; } catch (e) { g = null; }
      guidOf.set(key, g || 'key:' + key);
    }
    return guidOf.get(key);
  };
  let lamps = [];
  try { lamps = bimLamps(viewer, list).map((l) => ({ ...l, guid: guid(l.key) })); } catch (e) { console.warn('view-lamps: the fittings could not be read:', e); }   // i18n-ignore: a console note
  const switches = new Map();
  for (const m of list) {
    try {
      for (const d of readDevices(new ModelWriter(WebIFC, m.api, m.mid))) if (isSwitch(d.kind)) switches.set(m.keyBase + d.id, { guid: d.guid, name: d.tag, controls: d.controls });
    } catch (e) { console.warn('view-lamps: the switches could not be read:', e); }   // i18n-ignore: a console note
    // a switch of another program's file has no list of lights: it is still a switch, and says so when used
    for (const cls of ['IFCSWITCHINGDEVICE', 'IFCSWITCHINGDEVICETYPE']) {
      if (cls.endsWith('TYPE')) continue;
      try {
        const v = m.api.GetLineIDsWithType(m.mid, WebIFC[cls]);
        for (let i = 0; i < v.size(); i++) { const key = m.keyBase + v.get(i); if (!switches.has(key)) switches.set(key, { guid: guid(key), name: '', controls: [] }); }
      } catch (e) { /* not in this schema */ }
    }
  }
  return { lamps, switches };
}

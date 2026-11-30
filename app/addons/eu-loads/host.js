/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the European loads add-on's adapter for BimCraft (copied from tools/eu-loads/src/eu-loads/hosts/bimcraft.js by tools/eu-loads/sync.mjs).
 * 0.12 SU.1979. Plain facts out of the open model, in metres, watts per square metre kelvin and degrees:
 *
 *   rooms      every IfcSpace with geometry (drawn here or imported from any program): floor area and volume of its own shape, and what bounds
 *              it, found from geometry by BimCraft's own reader (energy-bim.js gatherEnergy: no IfcRelSpaceBoundary is read or needed). Each part:
 *              the element, its kind, whether outside, the ground or another room lies beyond, its area, its U-value and where that came from
 *              (the IFC's ThermalTransmittance, its material layers, or a labelled default), and which way it faces: the compass bearing of the
 *              part's mean outward direction from the model's true north (IfcSite), and its tilt.
 *   g          a window's solar transmittance when the IFC has one (Pset_DoorWindowGlazingType.SolarHeatGainTransmittance)
 *   perimeter  the length of the lowest level's exterior walls drawn with BimCraft's wall tool (null when there are none: an imported model)
 *   flags      what is missing: parts on a default U-value, rooms whose shell meets nothing somewhere, rooms with nothing outside
 * North is the site's true north, or the map grid's north when the model is placed on a map. A model with neither is read with +Y as north,
 * and the result says so.
 * What the designer states is kept in the drawing: CadCraft_EuLoads on IfcProject (Settings = JSON text), one undo step. The loads are written
 * to each room: CadCraft_EuLoads (ours) and the standard Pset_SpaceThermalDesign (TotalHeatLoss, TotalSensibleHeatGain), one undo step.
 */
import { gatherRooms } from '../../daylight-bim.js';
import { gatherEnergy, uValues } from '../../energy-bim.js';
import { readGeoref, fileToMap } from '../../ifc-geo.js';
import { readWalls } from '../../model-walls.js';

export const PSET = 'CadCraft_EuLoads';
const R2D = 180 / Math.PI;

/** Compass bearing (° clockwise from north) and tilt (0 = facing up, 90 = upright, 180 = facing down) of an outward direction. north = [x, y] in plan. */
export function facingOf(n, north) {
  const N = north || [0, 1], E = [N[1], -N[0]];
  const tilt = Math.acos(Math.max(-1, Math.min(1, n[2]))) * R2D;
  const az = Math.hypot(n[0], n[1]) < 1e-6 ? 0 : (Math.atan2(n[0] * E[0] + n[1] * E[1], n[0] * N[0] + n[1] * N[1]) * R2D + 360) % 360;
  return { az, tilt };
}
function perimeterOf(w) {
  try {
    const ext = readWalls(w).filter((x) => x.assembly?.exterior && x.len > 0);
    if (!ext.length) return null;
    const zOf = (st) => Math.min(...ext.filter((x) => x.storey === st).map((x) => x.z ?? 0));
    const low = [...new Set(ext.map((x) => x.storey))].sort((a, b) => zOf(a) - zOf(b))[0];
    const len = ext.filter((x) => x.storey === low).reduce((s, x) => s + x.len, 0) / 1000;
    return len > 0 ? len : null;
  } catch { return null; }
}

/** North in the model's plan axes, [x, y]: the site's true north, or the map grid's north for a model placed on a map (grid north, within the
 *  grid's convergence of true north), or null. */
export function northOf(geo) {
  if (!geo) return null;
  if (geo.kind === 'site') return Array.isArray(geo.north) ? geo.north : null;
  try {
    const o = fileToMap(geo, [0, 0, 0]), x = fileToMap(geo, [1, 0, 0]), y = fileToMap(geo, [0, 1, 0]);
    const a = x[0] - o[0], b = x[1] - o[1], c = y[0] - o[0], d = y[1] - o[1], det = a * d - b * c;
    if (!(Math.abs(det) > 1e-12)) return null;
    const v = [-c / det, a / det], l = Math.hypot(v[0], v[1]);
    return l > 1e-12 ? [v[0] / l, v[1] / l] : null;
  } catch { return null; }
}

export function readModel(w) {
  const g = gatherRooms(w.W, w.api, w.mid, { keep: true });
  const geo = readGeoref(w.api, w.mid), site = geo && geo.kind === 'site' ? geo : null, north = northOf(geo);
  const out = { rooms: [], north: !!north, perimeter: null, site: site ? { lat: site.lat, lon: site.lon, elev: site.elev } : null, flags: { defaults: [], open: [], sealed: [], windows: (g.unassigned || []).length } };
  if (!g.rooms.length) return out;
  const e = gatherEnergy(w.W, w.api, w.mid, g), u = uValues(w.W, w.api, w.mid, [...e.ids]);
  const gOf = (id) => { let ps = null; try { ps = w.readPset(id, 'Pset_DoorWindowGlazingType'); } catch { ps = null; } const x = Number(ps?.SolarHeatGainTransmittance); return x > 0 && x <= 1 ? x : null; };
  for (const r of e.rooms) {
    const name = [r.name, r.longName].filter(Boolean).join(' ') || '#' + r.id;
    const parts = [];
    for (const p of r.parts) {
      if (p.id === null) continue;
      const info = u.get(p.id), f = facingOf(p.n || [0, 0, p.exposure === 'ground' ? -1 : 0], north);
      let kind = info?.kind || 'other';
      if (p.exposure === 'ground') kind = 'floor';
      else if (kind !== 'window' && kind !== 'door' && f.tilt < 60) kind = 'roof';
      else if (kind !== 'window' && kind !== 'door' && f.tilt > 120) kind = 'floor';
      else if (kind === 'roof' || kind === 'floor') kind = 'wall';
      const row = { id: p.id, name: p.name || info?.name || '', kind, exposure: p.exposure, adj: p.adj, area: p.area, u: info?.u ?? 0.5, source: info?.source || 'default', az: f.az, tilt: f.tilt };
      if (kind === 'window') { const gv = gOf(p.id); if (gv !== null) row.g = gv; }
      parts.push(row);
      if (row.source === 'default' && p.exposure !== 'adjacent') out.flags.defaults.push({ room: r.id, id: p.id, name: row.name, kind });
    }
    if (r.open > 0.05) out.flags.open.push({ room: r.id, name, area: r.open });
    if (!parts.some((p) => p.exposure !== 'adjacent')) out.flags.sealed.push({ room: r.id, name });
    out.rooms.push({ id: r.id, guid: r.guid, name, area: r.floorArea, volume: r.volume, height: r.floorArea > 0 ? r.volume / r.floorArea : 0, parts });
  }
  out.perimeter = perimeterOf(w);
  return out;
}

export function makeHost(api) {
  // above 0 while the add-on itself writes, and for a moment after: the app tells add-ons about every change, our own included
  let writing = 0;
  const done = () => { setTimeout(() => { writing--; }, 60); };
  const project = (w) => { const v = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT); return v.size() ? v.get(0) : null; };
  return {
    id: 'bimcraft',
    writing: () => writing > 0,
    hasModel: () => !!api.model.current(),
    modelName: () => api.model.current()?.name || '',
    async read() { if (!api.model.current()) return null; const b = await api.model.read(readModel); b.name = api.model.current()?.name || ''; return b; },
    select(id) { try { api.model.select([id]); } catch { /* the view has no such element any more */ } },
    selection: () => { try { return api.model.selection(); } catch { return []; } },
    /** rows: [{ guid, heat (W) | null, heatSpecific, cool (W) | null, coolAt, heatKWh, coolKWh }]; method = one line of text. → how many rooms were written */
    async writeResults(rows, method) {
      if (!api.model.current()) throw new Error(api.t('eul.err.no-model'));
      let n = 0;
      writing++;
      try {
        await api.model.write(api.t('eul.bim.save.label'), (w) => {
          for (const r of rows) {
            const id = w.byGuid(r.guid);
            if (id === null || id === undefined) continue;
            const own = [['Method', 'IFCTEXT', method]], std = [];
            if (Number.isFinite(r.heat)) { own.push(['HeatingDesignLoad', 'IFCPOWERMEASURE', r.heat], ['HeatingSpecificLoad', 'IFCREAL', r.heatSpecific ?? 0]); std.push(['TotalHeatLoss', 'IFCPOWERMEASURE', r.heat]); }
            if (Number.isFinite(r.cool)) { own.push(['CoolingPeakLoad', 'IFCPOWERMEASURE', r.cool], ['CoolingPeakTime', 'IFCTEXT', r.coolAt || ''], ['HeatingEnergyNeed', 'IFCREAL', r.heatKWh ?? 0], ['CoolingEnergyNeed', 'IFCREAL', r.coolKWh ?? 0]); std.push(['TotalSensibleHeatGain', 'IFCPOWERMEASURE', r.cool]); }
            w.upsertPset(id, PSET, own);
            if (std.length) w.upsertPset(id, 'Pset_SpaceThermalDesign', std);
            n++;
          }
          return n;
        });
      } finally { done(); }
      return n;
    },
    settings: {
      read: async () => (api.model.current() ? api.model.read((w) => { const p = project(w); return p === null ? null : (w.readPset(p, PSET) || {}).Settings ?? null; }) : null),
      async write(json) {
        if (!api.model.current()) throw new Error(api.t('eul.err.no-model'));
        writing++;
        try { await api.model.write(api.t('eul.bim.keep'), (w) => { const p = project(w); if (p !== null) w.upsertPset(p, PSET, [['Settings', 'IFCTEXT', json]]); }); } finally { done(); }
      },
    },
  };
}

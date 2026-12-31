/* SPDX-License-Identifier: Apache-2.0 */
/**
 * imported-host.js — imported-docs.js wired to the open model (suggestion #1993, 2026-11-24): the plan matrix of any storey and the opened
 * file's schedules and rooms, kept while the model is the same (made again after an edit reloads it). Used by mui-schedules.js (the Schedules
 * panel and the drawing set's schedules), spaces-ui.js (Room and Tag Room on a model from another program) and rsu-sheets.js (which levels
 * get a plan, which get a framing plan).
 *
 *   planMatrix(model, api) → (storey expressID) → M | null   viewer → that storey's plan (model-plan.js viewerToPlan, as mui-data.js cuts it)
 *   openedSchedules(host, skip, fmt) → importedSchedules' result, or null when no model is open
 *   openedRooms(host, storey, skip) → importedRooms of one storey
 *   levelsWithShapes(model) → Set(storey expressID) of storeys holding any element with a shape (spaces left out)
 *   framingLevels(model) → Map(storey expressID → [keys]) of storeys holding beams, members or columns (a framing plan each)
 */
import { lengthUnitMm } from './ifc-util.js';
import { viewerToPlan } from './model-plan.js';
import { importedSchedules, importedRooms, quantityIndex, areaUnitMm2, cadcraftIds, shapes, minRect } from './imported-docs.js';

export const FRAMING = new Set(['IfcBeam', 'IfcBeamStandardCase', 'IfcMember', 'IfcMemberStandardCase', 'IfcColumn', 'IfcColumnStandardCase']);

export function planMatrix(model, api) {
  let C = null, u = 1000;
  try { C = api.GetCoordinationMatrix(model.modelID); u = lengthUnitMm(api, model.modelID); } catch (e) { return () => null; }
  const memo = new Map();
  return (storey) => {
    if (memo.has(storey)) return memo.get(storey);
    let M = null;
    try {
      const l = api.GetLine(model.modelID, storey, false);
      const W = l?.ObjectPlacement ? [...api.GetWorldTransformMatrix(model.modelID, l.ObjectPlacement.value)] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      W[12] *= u; W[13] *= u; W[14] *= u;
      M = viewerToPlan(C, W);
    } catch (e) { M = null; }
    memo.set(storey, M);
    return M;
  };
}

// one cache per open model: the file's quantities, area unit and plan matrices are read once; schedules and rooms again only after it changed
let cache = null;
function base(host) {
  const model = host.model?.(), ifc = host.ifc?.();
  if (!model || !ifc?.api || model.modelID === null || model.modelID === undefined) return null;
  const sig = model.modelID + ':' + (model.batches?.length || 0) + ':' + (model.triangles || 0);
  if (!cache || cache.model !== model || cache.sig !== sig) {
    const api = ifc.api, mid = model.modelID;
    cache = { model, sig, api, mid, unitMm: lengthUnitMm(api, mid), planM: planMatrix(model, api), qto: quantityIndex(api, mid), areaMm2: areaUnitMm2(api, mid), own: cadcraftIds(api, mid), sched: new Map(), rooms: new Map() };
  }
  return cache;
}
const skipSig = (skip) => skip.size + ':' + [...skip].slice(0, 8).join(',');
const withOwn = (c, skip) => (c.own.size ? new Set([...skip, ...c.own]) : skip);   // what BimCraft wrote is the drawn model's, never "imported"

export function openedSchedules(host, { skip = new Set(), levels = [], fmtLen, fmtArea, units = '', own = null } = {}) {   // own (MU.3): objectUnits()
  const c = base(host);
  if (!c) return null;
  const k = skipSig(skip) + '|' + units + '|' + levels.map((l) => l.id + '=' + l.name).join(',') + (own?.byId.size ? '|' + [...own.byId].join(';') : '');
  if (!c.sched.has(k)) c.sched.set(k, importedSchedules({ model: c.model, api: c.api, mid: c.mid, unitMm: c.unitMm, levels, planM: c.planM, skip: withOwn(c, skip), fmtLen, fmtArea, units, own, qto: c.qto, areaMm2: c.areaMm2 }));
  return c.sched.get(k);
}

/** MW.860: the sizes of elements from their shapes, for the furniture schedule: Map(id → { w, d, h }) mm (the smallest rectangle round the plan). */
export function openedSizes(host, ids) {
  const c = base(host), out = new Map();
  if (!c || !ids.length) return out;
  const kb = c.model.keyBase || 0;
  for (const [key, s] of shapes(c.model, new Set(ids.map((id) => kb + id)), c.planM)) {
    const r = minRect(s.pts);
    if (r) out.set(key - kb, { w: r.long, d: r.short, h: s.z1 - s.z0 });
  }
  return out;
}

export function openedRooms(host, storey, skip = new Set()) {
  const c = base(host);
  if (!c) return [];
  const k = storey + '|' + skipSig(skip);
  if (!c.rooms.has(k)) {
    const M = c.planM(storey);
    c.rooms.set(k, M ? importedRooms({ model: c.model, api: c.api, mid: c.mid, M, storey, skip: withOwn(c, skip), areaMm2: c.areaMm2, qto: c.qto }) : []);
  }
  return c.rooms.get(k);
}

export function levelsWithShapes(model) {
  const out = new Set();
  for (const b of model?.batches || []) if (!b.space && b.indices?.length) out.add(b.storey);
  return out;
}

export function framingLevels(model) {
  const out = new Map(), kb = model?.keyBase || 0, cls = model?.classOf;
  if (!cls) return out;
  for (const b of model.batches || []) {
    if (b.space) continue;
    for (const key of b.elems?.ids || []) {
      if (!FRAMING.has(cls.get(key - kb))) continue;
      if (!out.has(b.storey)) out.set(b.storey, new Set());
      out.get(b.storey).add(key);
    }
  }
  return new Map([...out].map(([s, keys]) => [s, [...keys]]));
}

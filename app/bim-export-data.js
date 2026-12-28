/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: IFC names and values are file data, never words of ours. */
/**
 * bim-export-data.js — what the open IFC models hold, gathered once for Save a copy as JSON-LD, CityJSON and .3dm (MW.1340).
 * Read from the model itself (the engine's lines, so an edit shows), DOM-free; Node tests drive it.
 *
 *   collectModel(entry) → { mi, name, sites, buildings, storeys, spaces, elements Map(id → rec), types Map(id → rec),
 *                           lengthM, georef-free }   entry = { mi, ifc, model, name, visible }
 *       rec = { id, key, cls, guid, name, longName, tag, description, predefined, objectType, storey (storey id | null), parent (spatial id),
 *               type (type id | null), sets [{ name, quantities, props [{ name, type, value, unit }] }], materials [names],
 *               parts [ids] (openings in a wall, aggregated parts), filled [ids] (on an opening) }
 *       storeys also carry elevation (metres). Lengths, areas, volumes and masses are in SI (m, m2, m3, kg).
 *   meshesOf(entry, { keys }) → Promise<Map(element id → { positions (metres, the file's own coordinates, Z up),
 *                           parts [{ color [r,g,b], alpha, indices }] })>
 *   scopeIds(data, picked) → Set of element and space ids that are in scope (picked = Set of viewer keys, or null = all)
 */
import { ids, lengthUnitMm } from './ifc-util.js';
import { gatherMesh } from './mesh-export-bim.js';

export const sv = (v) => (v && typeof v === 'object' && 'value' in v ? (v.value === '' || v.value === null || v.value === undefined ? null : v.value) : v ?? null);
const text = (v) => { const x = sv(v); return x === null ? '' : String(x); };
const refs = (list) => (Array.isArray(list) ? list : list ? [list] : []).filter((h) => h && typeof h === 'object' && 'value' in h).map((h) => h.value);
const PREFIX = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 0.001, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12 };
const enumName = (v) => String(sv(v) ?? '').replace(/\./g, '').toUpperCase();

/** How many SI units (m2, m3, kg) one of the file's units of this kind is; null when the file says nothing. */
export function unitFactor(api, mid, get, kind, power) {
  const one = (id, depth = 0) => {
    const u = get(id);
    if (!u || depth > 3) return null;
    if (u.ConversionFactor) {
      const m = get(u.ConversionFactor.value);
      const base = m && m.UnitComponent ? one(m.UnitComponent.value, depth + 1) : null;
      const v = Number(sv(m?.ValueComponent));
      return base !== null && Number.isFinite(v) ? v * base : null;
    }
    const p = PREFIX[enumName(u.Prefix)] ?? 1;
    return kind === 'MASSUNIT' ? p * 1e-3 : p ** power;   // the SI mass name is the gram
  };
  for (const aid of ids(api, mid, 'IFCUNITASSIGNMENT')) {
    for (const uid of refs(get(aid)?.Units)) if (enumName(get(uid)?.UnitType) === kind) return one(uid);
  }
  return null;
}

export function collectModel(entry) {
  const { api } = entry.ifc, M = entry.model, mid = M.modelID, keyBase = M.keyBase || 0;
  const cache = new Map();
  const get = (id) => { if (!cache.has(id)) { let l = null; try { l = api.GetLine(mid, id, false); } catch { l = null; } cache.set(id, l); } return cache.get(id); };
  const lengthM = lengthUnitMm(api, mid) / 1000;
  const areaM = unitFactor(api, mid, get, 'AREAUNIT', 2) ?? lengthM ** 2;
  const volumeM = unitFactor(api, mid, get, 'VOLUMEUNIT', 3) ?? lengthM ** 3;
  const massKg = unitFactor(api, mid, get, 'MASSUNIT', 1) ?? 1;
  const all = (name, inherited = false) => ids(api, mid, name, inherited);
  const clsOf = (id) => {
    const known = M.classOf?.get(id);
    if (known) return known;
    try { const l = get(id); if (l?.constructor && /^Ifc/.test(l.constructor.name)) return l.constructor.name; } catch { /* below */ }
    try { const n = api.GetNameFromTypeCode(api.GetLineType(mid, id)); return 'Ifc' + String(n).replace(/^IFC/i, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()); } catch { return 'IfcElement'; }
  };
  const rec = (id) => {
    const l = get(id) || {};
    return { id, key: keyBase + id, cls: clsOf(id), guid: text(l.GlobalId), name: text(l.Name), longName: text(l.LongName), tag: text(l.Tag), description: text(l.Description),
      predefined: text(l.PredefinedType).replace(/\./g, ''), objectType: text(l.ObjectType), storey: null, parent: null, type: null, sets: [], materials: [], parts: [], filled: [], host: null };
  };
  const data = { mi: entry.mi, name: entry.name, lengthM, sites: [], buildings: [], storeys: [], spaces: [], elements: new Map(), types: new Map() };
  const known = new Map();   // id → rec, spatial and element alike
  const add = (list, id) => { const r = rec(id); list.push(r); known.set(id, r); return r; };
  for (const id of all('IFCSITE')) add(data.sites, id);
  for (const id of all('IFCBUILDING')) add(data.buildings, id);
  for (const id of all('IFCBUILDINGSTOREY')) { const s = add(data.storeys, id); const e = Number(sv(get(id)?.Elevation)); s.elevation = Number.isFinite(e) ? e * lengthM : 0; }
  data.storeys.sort((a, b) => a.elevation - b.elevation);
  for (const id of all('IFCSPACE')) add(data.spaces, id);
  for (const id of all('IFCELEMENT', true)) { const r = rec(id); data.elements.set(id, r); known.set(id, r); }

  // ---- relations: who holds whom
  for (const rid of all('IFCRELAGGREGATES')) {
    const r = get(rid), up = r?.RelatingObject?.value;
    for (const id of refs(r?.RelatedObjects)) {
      const c = known.get(id);
      if (!c) continue;
      c.parent = up ?? null;
      if (data.elements.has(id) && data.elements.has(up)) data.elements.get(up).parts.push(id);
    }
  }
  for (const rid of all('IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = get(rid), up = r?.RelatingStructure?.value;
    for (const id of refs(r?.RelatedElements)) { const c = known.get(id); if (c) c.parent = up ?? null; }
  }
  for (const rid of all('IFCRELVOIDSELEMENT')) {
    const r = get(rid), host = data.elements.get(r?.RelatingBuildingElement?.value), o = data.elements.get(r?.RelatedOpeningElement?.value);
    if (host && o) { host.parts.push(o.id); o.host = host.id; }
  }
  for (const rid of all('IFCRELFILLSELEMENT')) {
    const r = get(rid), o = data.elements.get(r?.RelatingOpeningElement?.value), c = data.elements.get(r?.RelatedBuildingElement?.value);
    if (o && c) o.filled.push(c.id);
  }
  // the storey of everything: up the containment and aggregation chain (an opening goes by its wall)
  const storeyIds = new Set(data.storeys.map((s) => s.id));
  const storeyOf = (c) => {
    let x = c;
    for (let n = 0; x && n < 32; n++) {
      if (storeyIds.has(x.id)) return x.id;
      x = known.get(x.parent ?? x.host);
    }
    return null;
  };
  for (const c of [...data.spaces, ...data.elements.values()]) c.storey = storeyOf(c) ?? (storeyIds.has(M.storeyOf?.get(c.id)) ? M.storeyOf.get(c.id) : null);

  // ---- property and quantity sets
  const measureName = (p) => String(p?.NominalValue?.name || p?.NominalValue?.constructor?.name || '').toUpperCase();
  const measure = (type, value) => {
    if (typeof value !== 'number') return { value };
    if (/LENGTHMEASURE/.test(type)) return { value: value * lengthM, unit: 'm' };
    if (/AREAMEASURE/.test(type)) return { value: value * areaM, unit: 'm2' };
    if (/VOLUMEMEASURE/.test(type)) return { value: value * volumeM, unit: 'm3' };
    if (/MASSMEASURE/.test(type)) return { value: value * massKg, unit: 'kg' };
    return { value };
  };
  const tidy = (v) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(12)) : v);
  const one = (p) => {
    if (!p) return null;
    const name = text(p.Name);
    if (!name) return null;
    if (p.NominalValue !== undefined && p.NominalValue !== null) {
      const type = measureName(p);
      let value = sv(p.NominalValue);
      if (value === null) return null;
      if (type === 'IFCBOOLEAN' || type === 'IFCLOGICAL') value = value === true || value === 'T' || value === '.T.' ? true : value === false || value === 'F' || value === '.F.' ? false : String(value);
      else if (/MEASURE$|^IFCINTEGER$|^IFCREAL$/.test(type) && Number.isFinite(Number(value))) value = Number(value);
      const m = measure(type, value);
      return { name, type, value: tidy(m.value), ...(m.unit ? { unit: m.unit } : {}) };
    }
    const list = p.EnumerationValues || p.ListValues;
    if (Array.isArray(list)) return { name, type: 'LIST', value: list.map(sv).filter((v) => v !== null) };
    for (const [field, k, unit, type] of [['LengthValue', lengthM, 'm', 'IFCQUANTITYLENGTH'], ['AreaValue', areaM, 'm2', 'IFCQUANTITYAREA'], ['VolumeValue', volumeM, 'm3', 'IFCQUANTITYVOLUME'],
      ['WeightValue', massKg, 'kg', 'IFCQUANTITYWEIGHT'], ['CountValue', 1, '', 'IFCQUANTITYCOUNT'], ['TimeValue', 1, 's', 'IFCQUANTITYTIME']]) {
      const v = Number(sv(p[field]));
      if (p[field] !== undefined && p[field] !== null && Number.isFinite(v)) return { name, type, value: tidy(v * k), ...(unit ? { unit } : {}) };
    }
    return null;
  };
  const sets = new Map();
  const setOf = (id) => {
    if (!sets.has(id)) {
      const s = get(id);
      const props = s ? refs(s.HasProperties || s.Quantities).map((h) => one(get(h))).filter(Boolean) : [];
      sets.set(id, s && props.length ? { name: text(s.Name) || 'Properties', quantities: !!s.Quantities, props } : null);
    }
    return sets.get(id);
  };
  for (const rid of all('IFCRELDEFINESBYPROPERTIES')) {
    const r = get(rid), s = r?.RelatingPropertyDefinition ? setOf(r.RelatingPropertyDefinition.value) : null;
    if (s) for (const id of refs(r.RelatedObjects)) known.get(id)?.sets.push(s);
  }
  for (const rid of all('IFCRELDEFINESBYTYPE')) {
    const r = get(rid), tid = r?.RelatingType?.value;
    if (tid === undefined || tid === null) continue;
    for (const id of refs(r.RelatedObjects)) {
      const c = known.get(id);
      if (!c) continue;
      c.type = tid;
      if (!data.types.has(tid)) { const t = rec(tid); t.sets = refs(get(tid)?.HasPropertySets).map(setOf).filter(Boolean); data.types.set(tid, t); }
    }
  }
  // ---- materials: a material, a layer or profile set (and its usage), a list, a constituent set
  const names = (id, depth = 0) => {
    const m = get(id);
    if (!m || depth > 4) return [];
    const next = m.ForLayerSet || m.ForProfileSet || m.Material;
    if (next) return names(next.value, depth + 1);
    const inside = m.MaterialLayers || m.Materials || m.MaterialConstituents || m.MaterialProfiles;
    if (inside) return refs(inside).flatMap((h) => names(h, depth + 1));
    const n = text(m.Name);
    return n ? [n] : [];
  };
  for (const rid of all('IFCRELASSOCIATESMATERIAL')) {
    const r = get(rid);
    if (!r?.RelatingMaterial) continue;
    const found = [...new Set(names(r.RelatingMaterial.value))];
    if (!found.length) continue;
    for (const id of refs(r.RelatedObjects)) { const c = known.get(id) || data.types.get(id); if (c) c.materials = found; }
  }
  for (const c of data.elements.values()) { const t = c.type && data.types.get(c.type); if (t && !c.materials.length) c.materials = t.materials; }
  return data;
}

/** The inverse of the viewer's coordination matrix (a rigid move with a uniform scale, column-major). */
function rigidInverse(m) {
  const s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1;
  const r = [m[0] / s2, m[4] / s2, m[8] / s2, 0, m[1] / s2, m[5] / s2, m[9] / s2, 0, m[2] / s2, m[6] / s2, m[10] / s2, 0, 0, 0, 0, 1];
  r[12] = -(r[0] * m[12] + r[4] * m[13] + r[8] * m[14]);
  r[13] = -(r[1] * m[12] + r[5] * m[13] + r[9] * m[14]);
  r[14] = -(r[2] * m[12] + r[6] * m[13] + r[10] * m[14]);
  return r;
}

export async function meshesOf(entry, { keys = null, progress = () => {} } = {}) {
  let C = null;
  try { C = [...entry.ifc.api.GetCoordinationMatrix(entry.model.modelID)]; } catch { C = null; }
  const back = C && C.length === 16 ? rigidInverse(C) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const { elements } = await gatherMesh([{ ...entry, visible: true }], { matrixOf: () => back, lift: 0, spaces: true, progress, isOut: (key) => (!keys || keys.has(key) ? null : 'unpicked') });
  const keyBase = entry.model.keyBase || 0, out = new Map();
  for (const e of elements) {
    const p = e.positions, positions = new Array(p.length);
    for (let i = 0; i < p.length; i += 3) { positions[i] = p[i]; positions[i + 1] = -p[i + 2]; positions[i + 2] = p[i + 1]; }   // Y up → Z up
    out.set(e.key - keyBase, { positions, parts: e.parts });
  }
  return out;
}

export function scopeIds(data, picked) {
  const list = [...data.spaces, ...data.elements.values()];
  return new Set(list.filter((c) => !picked || picked.has(c.key)).map((c) => c.id));
}

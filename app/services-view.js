/* SPDX-License-Identifier: Apache-2.0 */
/**
 * services-view.js — the Services view (MW.1704): which elements are building services, of which system, and in which color.
 * DOM-free, no three.js: the Node test runs it. services-view-ui.js draws it.
 *
 *   isServiceClass(cls)                  a class that is a service by itself (pipes, ducts, cables, equipment, terminals …)
 *   readServices(api, WebIFC, modelID, classOf, keyBase, trades)
 *       → { items: Map(key → system record | null), systems: [record] }   trades = explode-trade.js readTrades of the same model
 *         record { id, name, color '#rrggbb', custom, order }
 *   standardColor(key, predefined, name) → '#rrggbb' | null
 *   levelsOf([{ mi, z, storeys: [{ id, name, elevation, guid }] }]) → storeys of all models grouped by height, lowest first
 *   encodeServices(spec) / decodeServices(text)     the row a saved view keeps: "<storey GlobalId or all>|<hidden system names>"
 */
import { PIPE_SYSTEMS, DUCT_SYSTEMS } from './mep-model.js';

export { encodeServices, decodeServices } from './services-row.js';

export const NO_SYSTEM_COLOR = '#9aa0a6';

const SERVICE = /^Ifc(Pipe|Duct|CableCarrier|Cable|Flow|Valve|Pump|Fan|Boiler|Chiller|Tank|Sensor|Controller|ElectricDistribution)/;
const MORE = new Set(['Damper', 'Filter', 'UnitaryEquipment', 'AirTerminal', 'AirTerminalBox', 'SpaceHeater', 'SanitaryTerminal', 'WasteTerminal', 'LightFixture', 'Lamp', 'Outlet', 'SwitchingDevice'].map((c) => 'Ifc' + c));
export const isServiceClass = (cls) => SERVICE.test(cls || '') || MORE.has(cls);
const MEP_TRADES = new Set(['plumb', 'hvac', 'elec']);
/** Groups that are MEP systems; a plain IfcSystem counts only when it says it is one (our own set, or its words). */
const SURE_SYSTEM = /^ifc(distributionsystem|distributioncircuit|electricalcircuit)$/i;
const PLAIN_SYSTEM = /^ifcsystem$/i;

const BY_TYPE = {
  DOMESTICCOLDWATER: 'pipe:cw', WATERSUPPLY: 'pipe:cw', DOMESTICHOTWATER: 'pipe:hw', SEWAGE: 'pipe:san', WASTEWATER: 'pipe:san', DRAINAGE: 'pipe:cond', CONDENSATE: 'pipe:cond',
  VENT: 'pipe:vent', STORMWATER: 'pipe:storm', RAINWATER: 'pipe:storm', CHILLEDWATER: 'pipe:chw', HEATING: 'pipe:hhw', GAS: 'pipe:gas', FIREPROTECTION: 'pipe:fire', REFRIGERATION: 'pipe:refl', CONDENSERWATER: 'pipe:cdw',
  AIRCONDITIONING: 'duct:supply', EXHAUST: 'duct:exhaust', VENTILATION: 'duct:supply', ELECTRICAL: 'duct:tray', ELECTRICALSYSTEM: 'duct:tray', LIGHTING: 'duct:conduit', POWERGENERATION: 'duct:tray', DATA: 'duct:conduit',
};
const BY_WORDS = [[/sprinkler|fire ?protect/i, 'pipe:fire'], [/chilled/i, 'pipe:chw'], [/heating/i, 'pipe:hhw'], [/hot ?water/i, 'pipe:hw'], [/cold ?water/i, 'pipe:cw'], [/sanit|sewage|waste|soil/i, 'pipe:san'], [/storm|rain/i, 'pipe:storm'], [/\bgas\b/i, 'pipe:gas'], [/refrig/i, 'pipe:refl'],
  [/exhaust|extract/i, 'duct:exhaust'], [/return ?air/i, 'duct:return'], [/(outside|outdoor|fresh) ?air/i, 'duct:outside'], [/supply ?air|ventilat/i, 'duct:supply'], [/cable|tray/i, 'duct:tray'], [/electric|power|lighting|circuit/i, 'duct:conduit']];
const ORDER = [...Object.keys(PIPE_SYSTEMS).map((k) => 'pipe:' + k), ...Object.keys(DUCT_SYSTEMS).map((k) => 'duct:' + k)];

export const hexOf = (rgb) => '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c * 255))).toString(16).padStart(2, '0')).join('');
const stdOf = (key) => { const [kind, k] = String(key || '').split(':'); const S = (kind === 'pipe' ? PIPE_SYSTEMS : kind === 'duct' ? DUCT_SYSTEMS : null)?.[k]; return S ? hexOf(S.rgb) : null; };
/** The system key a system counts as: its own key, else what its type says, else what its name says. */
export function systemKey(key, predefined, name) {
  if (stdOf(key)) return key;
  const words = String(name || '');
  const typed = BY_TYPE[String(predefined || '').toUpperCase()];
  // VENTILATION says nothing about the direction: the name does
  if (typed && !(typed === 'duct:supply' && /exhaust|extract|return|outside|outdoor|fresh/i.test(words))) return typed;
  return BY_WORDS.find(([re]) => re.test(words.replace(/[_.]/g, ' ')))?.[1] || typed || null;
}
export const standardColor = (key, predefined, name) => stdOf(systemKey(key, predefined, name));

const ref = (x) => (x && typeof x === 'object' ? x.value : x);
const txt = (x) => String(ref(x) ?? '').replace(/^\.|\.$/g, '');

export function readServices(api, WebIFC, modelID, classOf, keyBase = 0, trades = null) {
  const each = (type, fn) => {
    if (!type) return;
    let list;
    try { list = api.GetLineIDsWithType(modelID, type); } catch (e) { return; }
    for (let i = 0; i < list.size(); i++) { try { const r = api.GetLine(modelID, list.get(i), false); if (r) fn(r, list.get(i)); } catch (e) { /* unreadable */ } }
  };
  const get = (id) => { try { return api.GetLine(modelID, id, false); } catch (e) { return null; } };
  const name = (id) => { try { return String(api.GetNameFromTypeCode(api.GetLineType(modelID, id)) || ''); } catch (e) { return ''; } };

  // who is in which group
  const groups = new Map();   // group id → member ids
  each(WebIFC.IFCRELASSIGNSTOGROUP, (r) => {
    const g = ref(r.RelatingGroup);
    if (g === undefined) return;
    const list = groups.get(g) || groups.set(g, []).get(g);
    for (const h of r.RelatedObjects || []) list.push(ref(h));
  });
  // our own set on a group: the system's key and the person's color
  const own = new Map();
  each(WebIFC.IFCRELDEFINESBYPROPERTIES, (r) => {
    const objs = (r.RelatedObjects || []).map(ref).filter((id) => groups.has(id));
    if (!objs.length) return;
    const d = get(ref(r.RelatingPropertyDefinition));
    if (txt(d?.Name) !== 'CadCraft_MepSystem') return;
    const rec = {};
    for (const h of d.HasProperties || []) { const p = get(ref(h)); if (p) rec[txt(p.Name)] = String(ref(p.NominalValue) ?? ''); }
    for (const id of objs) own.set(id, rec);
  });
  const systems = new Map();   // group id → record
  for (const gid of groups.keys()) {
    const cls = name(gid), mine = own.get(gid);
    if (!mine && !SURE_SYSTEM.test(cls) && !PLAIN_SYSTEM.test(cls)) continue;
    const g = get(gid);
    const said = txt(g?.PredefinedType), label = txt(g?.Name) || txt(g?.LongName) || txt(g?.ObjectType);
    const key = systemKey(mine?.Key, said && said !== 'NOTDEFINED' && said !== 'USERDEFINED' ? said : txt(g?.ObjectType), mine?.Label || label);
    if (!mine && PLAIN_SYSTEM.test(cls) && !key) continue;
    const custom = /^#[0-9a-f]{6}$/i.test(mine?.Color || '');
    const at = ORDER.indexOf(key);
    systems.set(gid, { id: gid, name: label || mine?.Label || '#' + gid, color: custom ? mine.Color.toLowerCase() : stdOf(key) || (/electric/i.test(cls) ? stdOf('duct:conduit') : '#7a6ff0'), custom, order: at < 0 ? ORDER.length : at });
  }
  const assigned = new Map();   // element or port → records
  for (const [gid, rec] of systems) for (const m of groups.get(gid)) (assigned.get(m) || assigned.set(m, []).get(m)).push(rec);

  // ports and what they join
  const owner = new Map();
  each(WebIFC.IFCRELCONNECTSPORTTOELEMENT, (r) => owner.set(ref(r.RelatingPort), ref(r.RelatedElement)));
  each(WebIFC.IFCRELNESTS, (r) => { for (const h of r.RelatedObjects || []) if (/^ifcdistributionport$/i.test(name(ref(h)))) owner.set(ref(h), ref(r.RelatingObject)); });
  const ported = new Set(owner.values()), joined = new Map();   // element → records of what its connected ports lead to
  const lead = (from, port) => {
    const el = owner.get(from), other = owner.get(port);
    if (el === undefined) return;
    const recs = [...(assigned.get(other) || []), ...(assigned.get(port) || [])];
    if (recs.length) (joined.get(el) || joined.set(el, []).get(el)).push(...recs);
  };
  each(WebIFC.IFCRELCONNECTSPORTS, (r) => { const a = ref(r.RelatingPort), b = ref(r.RelatedPort); lead(a, b); lead(b, a); });
  const portOwn = new Map();   // element → records of its ports' own systems
  for (const [port, el] of owner) if (assigned.has(port)) (portOwn.get(el) || portOwn.set(el, []).get(el)).push(...assigned.get(port));

  const first = (list) => (list && list.length ? [...list].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name) || a.id - b.id)[0] : null);
  /** A pipe or duct part is of the system it is assigned to; equipment and devices follow their connected ports first. */
  const RUN = /^Ifc(PipeSegment|PipeFitting|DuctSegment|DuctFitting|CableSegment|CableFitting|CableCarrierSegment|CableCarrierFitting|FlowSegment|FlowFitting)$/;
  const items = new Map(), used = new Set();
  for (const [id, cls] of classOf) {
    if (cls === 'IfcSpace') continue;
    if (!(isServiceClass(cls) || assigned.has(id) || ported.has(id) || MEP_TRADES.has(trades?.get(keyBase + id)))) continue;
    const a = first(assigned.get(id)), j = first(joined.get(id)), p = first(portOwn.get(id));
    const rec = RUN.test(cls) ? a || j || p : j || a || p;
    items.set(keyBase + id, rec);
    if (rec) used.add(rec);
  }
  return { items, systems: [...used] };
}

/** Storeys of all models by height (within 250 mm = one level), lowest first. z = the model's own lift in metres. */
export function levelsOf(models) {
  const all = [];
  for (const m of models) for (const s of m.storeys || []) all.push({ mi: m.mi, id: s.id, name: s.name, guid: s.guid || '', z: (s.elevation || 0) * (m.unit || 1) + (m.z || 0) });
  all.sort((a, b) => a.z - b.z || a.mi - b.mi);
  const out = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s.z - last.z <= 0.25 && !last.list.some((x) => x.mi === s.mi)) last.list.push(s);
    else out.push({ z: s.z, list: [s] });
  }
  for (const l of out) l.name = [...new Set(l.list.map((s) => s.name))].join(' / ');
  return out;
}

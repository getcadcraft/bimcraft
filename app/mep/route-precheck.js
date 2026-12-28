/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/route-precheck.js — the check run before "Route automatically" (MW.1561): does the model hold the parts it should, and does
 * every part the route feeds have a connector for that system? No DOM: tools/bimcraft-test/route-precheck-test.mjs runs it in Node.
 *
 *   precheck(w, what, { hot }) → { what, rows, findings, missing, ready }
 *     what      'ducts' | 'drain' | 'water' | 'ref'; hot = the hot water side is routed too (water only)
 *     rows      [{ key, storey (GlobalId, '' = no level, '*' = all storeys), storeyName, found, expected (null = not stated), diff }]
 *     missing   [{ id (express), guid, name, storey, storeyName, system: 'duct'|'drain'|'cw'|'hw'|'ref' }]
 *     findings  [{ type: 'count', key, storey, storeyName, found, expected, ids }, { type: 'connector', …missing }]
 *     A count of all storeys is a finding only when no single storey of that kind already differs.
 *   readExpected(w) → [{ k (kind key), s (storey GlobalId or '*'), n }] · writeExpected(w, rows) (on a ModelWriter, in one op)
 *   setExpected(rows, key, storey, n | null) → rows · fromModel(rows, result) → rows with every row of this check set to what is found
 * Kind keys: 'air:supply|return|exhaust|other' (air terminals), 'fx:wc|lav|sink|shower|bath|laundry|urinal|bidet|other'
 * (plumbing fixtures), 'eq:<equipment kind>' and 'unit:<IFC class>' (units brought in from elsewhere).
 * Kept on the IfcProject: CadCraft_MepExpected { Rows (JSON) }.
 */
import { ids, val } from '../ifc-util.js';
import { EQUIPMENT, readEquipment, portsAt } from './equipment.js';
import { readPorts } from './ports.js';

export const EXPECTED_PSET = 'CadCraft_MepExpected';
export const ROUTES = ['ducts', 'drain', 'water', 'ref'];
const CONNECTOR = 'CadCraft_Connector';
const PRE_FIXTURE = { TOILETPAN: 'wc', WCSEAT: 'wc', WASHHANDBASIN: 'lav', SINK: 'sink', SHOWER: 'shower', BATH: 'bath', URINAL: 'urinal', BIDET: 'bidet' };
const HOT = new Set(['lav', 'sink', 'shower', 'bath', 'laundry']);   // a toilet, urinal or bidet without a hot connector is not a finding
const DRAIN_TYPES = ['DRAINAGE', 'WASTEWATER', 'SEWAGE'];

const lines = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const get = (w, id) => { try { return w.api.GetLine(w.mid, id, false); } catch (e) { return null; } };
const str = (v) => { const x = val(v); return x === null || x === undefined ? '' : String(x); };
const projectOf = (w) => lines(w, 'IFCPROJECT')[0] ?? null;

// ---------------------------------------------------------------- expected numbers
const cleanRows = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.k === 'string' && typeof r.s === 'string' && Number.isInteger(r.n) && r.n >= 0);
export function readExpected(w) {
  const p = projectOf(w);
  if (!p) return [];
  try { return cleanRows(JSON.parse(String(w.readPset(p, EXPECTED_PSET)?.Rows || '[]'))); } catch (e) { return []; }   // a hand-edited file: no numbers rather than guessed ones
}
export function writeExpected(w, rows) {
  const p = projectOf(w);
  if (p) w.upsertPset(p, EXPECTED_PSET, [['Rows', 'IFCTEXT', JSON.stringify(cleanRows(rows))]]);
  return p;
}
export function setExpected(rows, key, storey, n) {
  const out = rows.filter((r) => !(r.k === key && r.s === storey));
  if (n !== null && n !== undefined && Number.isInteger(n) && n >= 0) out.push({ k: key, s: storey, n });
  return out;
}
/** "Take the numbers from the model now": every row of this check becomes what is found; other checks' rows stay. */
export function fromModel(rows, result) {
  let out = rows;
  for (const r of result.rows) out = setExpected(out, r.key, r.storey, r.found > 0 ? r.found : null);
  return out;
}

// ---------------------------------------------------------------- the parts of the model
/** Which routes count a kind (and so show its expected numbers). */
export function routesOfKey(key) {
  if (key.startsWith('air:')) return ['ducts'];
  if (key.startsWith('fx:')) return ['drain', 'water'];
  if (key.startsWith('unit:')) return key === 'unit:split' ? ['ref'] : key === 'unit:tank' ? ['water'] : ['ducts'];
  const kind = key.slice(3), def = EQUIPMENT[kind];
  if (!def || kind === 'refnet') return [];   // the router makes its own joints
  let ports = [];
  try { ports = def.build(Object.fromEntries(def.fields.map((f) => [f[0], f[2]]))).ports; } catch (e) { return []; }
  const out = [];
  if (ports.some((p) => p.kind === 'duct' && p.name !== 'flue')) out.push('ducts');
  if (kind === 'heater' || kind === 'tank') out.push('water');
  if (ports.some((p) => /^ref/.test(p.system))) out.push('ref');
  return out;
}

/** Every port written in the file, by the element that owns it: { pipe | duct | null, system (our key or ''), flow }. */
function filePorts(w) {
  const by = new Map();
  for (const p of readPorts(w)) {
    if (p.owner == null || p.role === 'run') continue;
    const c = w.readPset(p.id, CONNECTOR);
    const port = { domain: p.kind, system: p.system || '', flow: p.flow, fixture: '' };
    if (c) { port.domain = c.Domain === 'duct' ? 'duct' : 'pipe'; port.system = String(c.System || ''); port.flow = c.Flow === 'out' ? 'SOURCE' : 'SINK'; port.fixture = String(c.Fixture || ''); }
    else if (!port.system && p.systemType) {
      port.system = DRAIN_TYPES.includes(p.systemType) ? 'san' : p.systemType === 'WATERSUPPLY' ? 'cw' : p.systemType === 'REFRIGERATION' ? 'refl' : '';
      if (!port.system && !['NOTDEFINED', 'USERDEFINED'].includes(p.systemType)) port.system = 'x';   // another service: never counted
    }
    if (!by.has(p.owner)) by.set(p.owner, []);
    by.get(p.owner).push(port);
  }
  return by;
}
/** Whether these ports connect a part to the system being routed. A plain port (no system) counts by its flow direction. */
export function hasConnector(ports, system) {
  const pipe = ports.filter((p) => p.domain !== 'duct');
  if (system === 'duct') return ports.some((p) => p.domain === 'duct' || (!p.domain && (p.system === '' || ['supply', 'return', 'exhaust'].includes(p.system))));
  if (system === 'drain') return pipe.some((p) => p.system === 'san' || (!p.system && p.flow !== 'SINK'));
  if (system === 'cw') return pipe.some((p) => p.system === 'cw' || (!p.system && p.flow !== 'SOURCE'));
  if (system === 'hw') return pipe.some((p) => p.system === 'hw') || pipe.filter((p) => !p.system && p.flow !== 'SOURCE').length > 1;
  return pipe.some((p) => /^ref/.test(p.system) || !p.system);
}

function typeMap(w) {
  const out = new Map();
  for (const rid of lines(w, 'IFCRELDEFINESBYTYPE')) {
    const r = get(w, rid), t = r?.RelatingType?.value;
    if (!t) continue;
    for (const h of r.RelatedObjects || []) out.set(h.value, t);
  }
  return out;
}
const typeName = (w, id) => { const l = id ? get(w, id) : null; return l ? String(w.api.GetNameFromTypeCode(l.type) || '').toUpperCase() : ''; };
const predefined = (w, l, typeId) => str(l.PredefinedType) || (typeId ? str(get(w, typeId)?.PredefinedType) : '');
const airSystem = (ports) => ports.find((p) => ['supply', 'return', 'exhaust'].includes(p.system))?.system || 'other';

/** → [{ id, guid, name, storey, key, ports }] — every part a route could count: our equipment, fixtures, terminals, units. */
export function readParts(w) {
  const so = w.storeyOf(), byPort = filePorts(w), types = typeMap(w), out = [], seen = new Set();
  const add = (id, key, ports, name = '') => {
    const l = get(w, id);
    if (!l || seen.has(id)) return;
    seen.add(id);
    out.push({ id, guid: str(l.GlobalId), name: str(l.Name) || name || str(l.Tag) || str(l.GlobalId), storey: so.get(id) ?? null, key, ports });
  };
  for (const eq of readEquipment(w)) {
    const mine = portsAt(eq).filter((p) => p.name !== 'flue').map((p) => ({ domain: p.kind, system: p.system, flow: p.direction === 'out' ? 'SOURCE' : 'SINK' }));
    const air = (EQUIPMENT[eq.kind].clsOf?.(eq.values) || EQUIPMENT[eq.kind].cls)[0] === 'IFCAIRTERMINAL';
    add(eq.id, air ? 'air:' + airSystem(mine) : 'eq:' + eq.kind, mine, eq.tag);
  }
  const fixture = (id, l) => {
    const ports = byPort.get(id) || [], pre = predefined(w, l, types.get(id));
    if (pre === 'CISTERN') return;
    add(id, 'fx:' + (ports.find((p) => p.fixture)?.fixture || PRE_FIXTURE[pre] || 'other'), ports);
  };
  const air = (id) => { const ports = byPort.get(id) || []; add(id, 'air:' + airSystem(ports), ports); };
  for (const id of lines(w, 'IFCSANITARYTERMINAL')) if (!seen.has(id)) fixture(id, get(w, id));
  for (const id of lines(w, 'IFCAIRTERMINAL')) if (!seen.has(id)) air(id);
  for (const id of lines(w, 'IFCFLOWTERMINAL')) {   // IFC2X3: what it is comes from its type (or its connectors)
    if (seen.has(id)) continue;
    const t = typeName(w, types.get(id));
    if (t === 'IFCSANITARYTERMINALTYPE' || (byPort.get(id) || []).some((p) => p.fixture)) fixture(id, get(w, id));
    else if (t === 'IFCAIRTERMINALTYPE') air(id);
  }
  const unit = (cls, key) => { for (const id of lines(w, cls)) if (!seen.has(id)) add(id, key(predefined(w, get(w, id), types.get(id))), byPort.get(id) || []); };
  unit('IFCUNITARYEQUIPMENT', (pre) => (pre === 'SPLITSYSTEM' ? 'unit:split' : 'unit:unitary'));
  unit('IFCFAN', () => 'unit:fan');
  unit('IFCAIRTERMINALBOX', () => 'unit:airbox');
  unit('IFCTANK', () => 'unit:tank');
  return out;
}

const SYSTEMS_OF = (what, part, hot) => {
  if (what === 'ducts') return ['duct'];
  if (what === 'drain') return part.key.startsWith('fx:') ? ['drain'] : [];
  if (what === 'ref') return ['ref'];
  if (!part.key.startsWith('fx:')) return [];   // water: a heater or tank is counted; its connectors come with it unless brought in
  return hot && HOT.has(part.key.slice(3)) ? ['cw', 'hw'] : ['cw'];
};

function storeysOf(w) {
  const out = new Map();
  for (const id of lines(w, 'IFCBUILDINGSTOREY')) { const l = get(w, id); out.set(id, { guid: str(l.GlobalId), name: str(l.Name) || str(l.GlobalId), z: Number(val(l.Elevation)) || 0 }); }
  return out;
}

export function precheck(w, what, { hot = false } = {}) {
  const storeys = storeysOf(w);
  const cache = new Map();
  const counts = (key) => { if (!cache.has(key)) cache.set(key, routesOfKey(key).includes(what)); return cache.get(key); };
  const parts = readParts(w).filter((p) => counts(p.key));
  const expected = readExpected(w).filter((r) => counts(r.k));
  const byGuid = new Map([...storeys.values()].map((s) => [s.guid, s]));
  const tally = new Map();   // key|storey guid → express ids
  const at = (key, s) => { const k = key + '|' + s; if (!tally.has(k)) tally.set(k, { key, storey: s, ids: [] }); return tally.get(k); };
  for (const p of parts) {
    at(p.key, storeys.get(p.storey)?.guid ?? '').ids.push(p.id);
    at(p.key, '*').ids.push(p.id);
  }
  for (const r of expected) at(r.k, r.s);
  const want = new Map(expected.map((r) => [r.k + '|' + r.s, r.n]));
  const z = (s) => (s === '*' ? Infinity : byGuid.get(s)?.z ?? -Infinity);
  const rows = [...tally.values()].sort((a, b) => a.key.localeCompare(b.key) || z(a.storey) - z(b.storey) || a.storey.localeCompare(b.storey)).map((r) => {
    const found = r.ids.length, exp = want.has(r.key + '|' + r.storey) ? want.get(r.key + '|' + r.storey) : null;
    return { key: r.key, storey: r.storey, storeyName: byGuid.get(r.storey)?.name ?? '', found, expected: exp, diff: exp === null ? null : found - exp, ids: r.ids };
  });
  const differs = new Set(rows.filter((r) => r.diff && r.storey !== '*').map((r) => r.key));
  const findings = rows.filter((r) => r.diff && !(r.storey === '*' && differs.has(r.key)))
    .sort((a, b) => z(a.storey) - z(b.storey) || a.key.localeCompare(b.key))
    .map((r) => ({ type: 'count', key: r.key, storey: r.storey, storeyName: r.storeyName, found: r.found, expected: r.expected, ids: r.ids }));
  const missing = [];
  for (const p of parts) for (const system of SYSTEMS_OF(what, p, hot)) {
    if (hasConnector(p.ports, system)) continue;
    const s = storeys.get(p.storey);
    missing.push({ id: p.id, guid: p.guid, name: p.name, storey: s?.guid ?? '', storeyName: s?.name ?? '', system });
  }
  // water: a heater or tank brought in without any pipe connector cannot feed or be fed
  if (what === 'water') for (const p of parts) if (p.key === 'unit:tank' && !p.ports.some((x) => x.domain !== 'duct')) { const s = storeys.get(p.storey); missing.push({ id: p.id, guid: p.guid, name: p.name, storey: s?.guid ?? '', storeyName: s?.name ?? '', system: 'cw' }); }
  missing.sort((a, b) => z(a.storey) - z(b.storey) || a.name.localeCompare(b.name) || a.system.localeCompare(b.system));
  findings.push(...missing.map((m) => ({ type: 'connector', ...m })));
  return { what, rows, findings, missing, ready: findings.length === 0 };
}

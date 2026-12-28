/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/unit-air.js — a unit's scheduled airflow against the design airflow of the terminals joined to it (MW.1247). DOM-free, no IFC.
 *
 *   unitAirflows(network, { limitPct = 5 }) → [{ key, name, kind, side: 'supply' | 'return', system, scheduled, terminals (L/s), count, pct, diff, state }]
 *     network: { units: [{ key, name, kind, scheduled (L/s or null) }],
 *                systems: [{ system, segs: [{ a, b }], ports: [{ unit, flow: 'SOURCE' | 'SINK' | 'SOURCEANDSINK', node }], terminals: [{ node, lps }] }] }
 *     On the supply system the air leaves a unit by its outlet (SOURCE); on return and exhaust it arrives at its inlet (SINK). What is reached
 *     along the runs are the diffusers and grilles, and other units' opposite ports: such a unit counts as ONE consumer, with the airflow of its own
 *     terminals (its scheduled airflow when none hang from it).
 *     state: 'equal' (within the limit) | 'short' | 'over' | 'none' (nothing typed: listed once) | 'nothing' (typed, nothing joined).
 */
export const UNIT_KINDS = ['ahu', 'fan', 'terminal'];
export const RETURN_SYSTEMS = ['return', 'exhaust'];
export const LIMIT_DEFAULT = 5;
export const cleanLimit = (v) => (Number.isFinite(Number(v)) && Number(v) >= 1 && Number(v) <= 25 ? Number(v) : LIMIT_DEFAULT);

function sideOf(system) { return system === 'supply' ? 'supply' : RETURN_SYSTEMS.includes(system) ? 'return' : null; }

/** What a unit reaches on one system: { lps, count } over its terminals and the units below it. */
function reach(sys, adj, key, away, towards, units, seen, got = null) {
  seen.add(key);
  const starts = sys.ports.filter((p) => p.unit === key && p.node != null && (p.flow === away || p.flow === 'SOURCEANDSINK')).map((p) => p.node);
  const visited = new Set(starts), queue = [...starts];
  while (queue.length) for (const n of adj.get(queue.shift()) || []) if (!visited.has(n)) { visited.add(n); queue.push(n); }
  let lps = 0, count = 0;
  if (!starts.length) return { lps, count };
  for (const t of sys.terminals) if (visited.has(t.node)) { lps += t.lps || 0; count++; got?.push(t); }
  for (const p of sys.ports) {
    if (p.unit === key || p.node == null || !visited.has(p.node) || seen.has(p.unit) || !(p.flow === towards || p.flow === 'SOURCEANDSINK') || !units.has(p.unit)) continue;
    const below = reach(sys, adj, p.unit, away, towards, units, seen, got);
    lps += below.count ? below.lps : units.get(p.unit).scheduled || 0;
    count++;
  }
  return { lps, count };
}

const adjacency = (s) => {
  const adj = new Map();
  for (const g of s.segs) for (const [a, b] of [[g.a, g.b], [g.b, g.a]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); }
  return adj;
};

/** MW.1615: the supply terminals a unit reaches along the supply runs (through terminal boxes below it), each once. */
export function supplyTerminals(network, key) {
  const units = new Map(network.units.map((u) => [u.key, u])), got = [];
  for (const s of network.systems) if (sideOf(s.system) === 'supply') reach(s, adjacency(s), key, 'SOURCE', 'SINK', units, new Set(), got);
  return [...new Set(got)];
}

export function unitAirflows(network, { limitPct = LIMIT_DEFAULT } = {}) {
  const limit = cleanLimit(limitPct), units = new Map(network.units.map((u) => [u.key, u])), rows = [];
  const systems = network.systems.filter((s) => sideOf(s.system)).map((s) => {
    const adj = new Map();
    for (const g of s.segs) for (const [a, b] of [[g.a, g.b], [g.b, g.a]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); }
    return { ...s, adj };
  });
  for (const u of network.units) {
    const scheduled = Number(u.scheduled) > 0 ? Number(u.scheduled) : null, base = { key: u.key, name: u.name, kind: u.kind, scheduled };
    if (scheduled === null) { rows.push({ ...base, side: 'supply', system: 'supply', terminals: 0, count: 0, pct: null, diff: null, state: 'none' }); continue; }
    let listed = 0;
    for (const side of ['supply', 'return']) {
      let lps = 0, count = 0, system = side;
      for (const s of systems) {
        if (sideOf(s.system) !== side) continue;
        const r = reach(s, s.adj, u.key, side === 'supply' ? 'SOURCE' : 'SINK', side === 'supply' ? 'SINK' : 'SOURCE', units, new Set());
        if (r.count) { lps += r.lps; count += r.count; system = s.system; }
      }
      if (!count) continue;
      const diff = lps - scheduled;
      rows.push({ ...base, side, system, terminals: lps, count, pct: lps / scheduled * 100, diff, state: Math.abs(diff) <= scheduled * limit / 100 + 1e-9 ? 'equal' : diff < 0 ? 'short' : 'over' });
      listed++;
    }
    if (!listed) rows.push({ ...base, side: 'supply', system: 'supply', terminals: 0, count: 0, pct: null, diff: null, state: 'nothing' });
  }
  return rows;
}

// MW.1562: the outdoor air a unit states, and the heat it takes to warm that air from the outside to the inside design temperature.
// Sensible heat only: no heat recovery, no humidity. Flows in L/s; air 1.2 kg/m³ and 1006 J/(kg·K).
export const AIR_RHO = 1.2, AIR_CP = 1006, LEAKAGE_ACH = 0.3;
const given = (v) => v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v));
export const statesOutdoorAir = (v) => given(v?.outdoorAir) || given(v?.outdoorAirHeating);
/** The flow used when heating: the heating value when stated (0 too), else the outdoor air. */
export const heatingOutdoorAir = (v) => (given(v?.outdoorAirHeating) ? Number(v.outdoorAirHeating) : given(v?.outdoorAir) ? Number(v.outdoorAir) : 0);
/** Which of the two values is more than the unit's scheduled airflow: [{ key, lps }] (none when no scheduled airflow is typed). */
export function outdoorOverScheduled(v) {
  const s = Number(v?.scheduledFlow);
  if (!(s > 0)) return [];
  return ['outdoorAir', 'outdoorAirHeating'].filter((k) => given(v?.[k]) && Number(v[k]) > s + 1e-9).map((key) => ({ key, lps: Number(v[key]) }));
}
/**
 * units: [{ key, storey, outdoorAir, outdoorAirHeating }]; rooms: [{ storey, ti, ach }] (each room's effective values); ti, te: the project's.
 * A unit's inside temperature is the mean of the rooms on its level (the project's when the level has none, so also when no room differs).
 * → { rows: [{ key, lps, watts, ti, te, rooms (how many the mean is of) }] (units that state outdoor air), total (W), doubleCount }
 */
export function outdoorAirHeat({ units = [], rooms = [], ti, te }) {
  const rows = units.filter(statesOutdoorAir).map((u) => {
    const on = rooms.filter((r) => u.storey != null && r.storey === u.storey);
    const inside = on.length ? on.reduce((s, r) => s + r.ti, 0) / on.length : ti;
    const lps = heatingOutdoorAir(u);
    return { key: u.key, lps, watts: AIR_RHO * AIR_CP * (lps / 1000) * Math.max(0, inside - te), ti: inside, te, rooms: on.length };
  });
  const counted = units.some((u) => Number(u.outdoorAir) > 0 || Number(u.outdoorAirHeating) > 0);
  return { rows, total: rows.reduce((s, r) => s + r.watts, 0), doubleCount: counted && rooms.some((r) => r.ach > LEAKAGE_ACH + 1e-9) };
}

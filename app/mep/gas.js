/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/gas.js — fuel-gas pipe sizing from appliance loads by the longest-length method, zone by zone behind each regulator (MW.452).
 * DOM-free, no IFC, import-free except network.js's tree. Our own build from the published flow equations; NO printed sizing table of any code is
 * copied or built in, and nothing here has been checked against a code table (the test checks the equations against hand arithmetic).
 *
 * THE EQUATIONS (the empirical fuel-gas flow equations published in the open literature and quoted by the model fuel-gas codes; US customary units):
 *   low pressure  (zone start under 10 kPa ≈ 1.5 psi):   Q = 2313 · D^2.623 · ( ΔH / (Cr · L) )^0.541
 *   higher pressure (10 kPa and over):                    Q = 2237 · D^2.623 · ( (P1² − P2²) / (Cr · L) )^0.541
 *   Q gas flow in cubic feet per hour (cfh) · D inside diameter in inches · L length in feet · ΔH drop in inches of water column ·
 *   P1, P2 absolute pressures in psi · Cr a gas factor.  Cr is 0.6094 for natural gas (relative density 0.60) and 1.2462 for propane (1.52);
 *   for another relative density S this module interpolates Cr = 0.6094 · (S / 0.60)^0.7704 (the exponent that passes through both published
 *   values), and says so. Solved for the drop:  ΔH = Cr · L · (Q / (2313 D^2.623))^(1/0.541);  P1² − P2² = Cr · L · (Q / (2237 D^2.623))^(1/0.541).
 *   Flow from the appliance input:  Q (m³/h) = kW · 3.6 / heating value (MJ/m³);  1 m³ = 35.3147 ft³.
 *
 * THE METHOD (longest length): the load on a pipe is the sum of the appliance inputs downstream of it; ONE length is used for every pipe of a
 * zone: the longest run from the zone's start (the source, or a regulator) to its farthest terminal (an appliance, or the next regulator),
 * plus a fittings allowance in percent (a setting). Each pipe takes the smallest nominal size of its material whose drop over that length is
 * within the zone's allowed drop. The pressure at each appliance is then worked down the real path (real lengths plus the same allowance),
 * so it is at least what the method promises.
 *
 *   gasPreset(key) → { key, rd, hv, cr }   GAS_PRESETS: natural gas, propane (both editable by the caller: { rd, hv })
 *   crFor(rd) → Cr · flowCfh(kw, hv) · dropLow(cfh, dIn, lFt, cr) → inches w.c. · dropHigh(cfh, dIn, lFt, cr, p1Psia) → psi absolute at the end
 *   TYPICAL → starting values for usual appliances (typical, to be replaced by the nameplate)
 *   sizeGas({ graph, source, sourceKpa, appliances, regulators, runAttrs, opts }) → { ok, zones, segs, apps, problems (plain codes), unreached, cycles }
 *     graph from network.js · appliances [{ key, node, kw, minKpa, label }] · regulators [{ key, node, kpa, label }]
 *     runAttrs { runId → { mat, sizes: [{ key, idMm }] (smallest first), label } } · opts { fitPct, gas: { rd, hv }, lowDropKpa, highDropPct }
 */
import { buildTree, accumulate } from './network.js';

export const LOW_LIMIT_KPA = 10;      // under this a zone is "low pressure" (about 1.5 psi)
export const ATM_KPA = 101.325;
const KPA_PSI = 6.894757293168361, KPA_INWC = 0.249088908333, FT = 0.3048, IN = 25.4, FT3 = 35.3146667;
export const GAS_PRESETS = {
  natural: { key: 'natural', rd: 0.60, hv: 37.3 },   // heating value MJ/m³ ≈ 1000 Btu/ft³
  propane: { key: 'propane', rd: 1.52, hv: 93.2 },   // ≈ 2500 Btu/ft³
};
export const gasPreset = (key) => ({ ...(GAS_PRESETS[key] || GAS_PRESETS.natural), cr: crFor((GAS_PRESETS[key] || GAS_PRESETS.natural).rd) });
const CR_NG = 0.6094, CR_EXP = Math.log(1.2462 / 0.6094) / Math.log(1.52 / 0.60);
export const crFor = (rd) => (Math.abs(rd - 0.60) < 1e-9 ? CR_NG : Math.abs(rd - 1.52) < 1e-9 ? 1.2462 : CR_NG * (rd / 0.60) ** CR_EXP);

/** Typical inputs (kW) and least inlet pressure (kPa) of usual appliances: starting values, marked typical in the app; the nameplate replaces them. */
export const TYPICAL = [
  { key: 'cooktop', kw: 10, minKpa: 1.0 }, { key: 'range', kw: 18, minKpa: 1.0 }, { key: 'dryer', kw: 7, minKpa: 1.0 },
  { key: 'wh-storage', kw: 12, minKpa: 1.0 }, { key: 'wh-tankless', kw: 29, minKpa: 1.0 }, { key: 'furnace', kw: 22, minKpa: 1.0 },
  { key: 'boiler', kw: 29, minKpa: 1.0 }, { key: 'fireplace', kw: 15, minKpa: 1.0 }, { key: 'kitchen-range', kw: 35, minKpa: 1.0 },
];

export const flowCfh = (kw, hv) => kw * 3.6 / hv * FT3;
/** Drop in inches w.c. of cfh through an inside diameter dIn (in) over lFt (ft), low pressure. */
export const dropLow = (cfh, dIn, lFt, cr) => (cfh <= 0 ? 0 : cr * lFt * (cfh / (2313 * dIn ** 2.623)) ** (1 / 0.541));
/** Absolute pressure (psi) left at the end of the length, from p1 psia, higher pressure. */
export const dropHigh = (cfh, dIn, lFt, cr, p1) => { if (cfh <= 0) return p1; const d2 = cr * lFt * (cfh / (2237 * dIn ** 2.623)) ** (1 / 0.541); return Math.sqrt(Math.max(0, p1 * p1 - d2)); };

const lowKpa = (cfh, idMm, lM, crv) => dropLow(cfh, idMm / IN, lM / FT, crv) * KPA_INWC;
const pipeDrop = (cfh, idMm, lM, crv, pKpa) => {
  if (pKpa < LOW_LIMIT_KPA) return lowKpa(cfh, idMm, lM, crv);
  const p1 = (pKpa + ATM_KPA) / KPA_PSI, p2 = dropHigh(cfh, idMm / IN, lM / FT, crv, p1);
  return pKpa - (p2 * KPA_PSI - ATM_KPA);
};

export function sizeGas(o) {
  const { graph, source, appliances = [], regulators = [], runAttrs = {} } = o, op = o.opts || {};
  const fit = 1 + Math.max(0, op.fitPct ?? 20) / 100;
  const rd = op.gas?.rd ?? GAS_PRESETS.natural.rd, hv = op.gas?.hv ?? GAS_PRESETS.natural.hv, cr = op.gas?.cr ?? crFor(rd);
  const lowDrop = op.lowDropKpa ?? 0.125, highPct = op.highDropPct ?? 10;   // 0.125 kPa ≈ 0.5 in. w.c.; 10 % of the zone's start pressure
  const problems = [];
  const tree = buildTree(graph.segs, source);
  const regAt = new Map(regulators.filter((r) => r.node != null).map((r) => [r.node, r]));
  const appAt = new Map(); for (const a of appliances) if (a.node != null) { (appAt.get(a.node) || appAt.set(a.node, []).get(a.node)).push(a); }
  for (const a of appliances) if (a.node == null) problems.push({ code: 'gas.off', key: a.key, label: a.label });
  for (const r of regulators) if (r.node == null) problems.push({ code: 'gas.regoff', key: r.key, label: r.label });
  for (const a of appliances) if (a.node != null && !(a.kw > 0)) problems.push({ code: 'gas.noload', key: a.key, label: a.label });
  // zones, top-down: a segment is in the zone of its upper node; a regulator node ends that zone and starts a new one
  const zones = [{ id: 0, startNode: source, kpa: o.sourceKpa, label: 'source', segs: [], terminals: [], parentZone: null }];
  const zoneOfNode = new Map([[source, 0]]), within = new Map([[source, 0]]), endLen = new Map();
  for (const id of tree.order) {
    const s = tree.segOf.get(id), z = zoneOfNode.get(s.a), L = within.get(s.a) + s.length * fit, rg = regAt.get(s.b);
    zones[z].segs.push(id); endLen.set(s.b, L);
    if (rg && s.b !== source) {
      const nz = { id: zones.length, startNode: s.b, kpa: rg.kpa, label: rg.label, regKey: rg.key, segs: [], terminals: [], parentZone: z };
      zones.push(nz); zoneOfNode.set(s.b, nz.id); within.set(s.b, 0);
      zones[z].terminals.push({ node: s.b, reg: nz.id, len: L });
    } else { zoneOfNode.set(s.b, z); within.set(s.b, L); }
  }
  const zn = zoneOfNode;
  for (const [node, list] of appAt) { const z = zn.get(node); for (const a of list) { if (z == null) problems.push({ code: 'gas.unreached', key: a.key, label: a.label }); else zones[z].terminals.push({ node, app: a, len: within.get(node) }); } }
  // loads: kW at nodes → downstream sum per segment, in cfh
  const kwAt = new Map(); for (const a of appliances) if (a.node != null && a.kw > 0) kwAt.set(a.node, (kwAt.get(a.node) || 0) + a.kw);
  const kwBelow = accumulate(tree, kwAt);
  const segRows = new Map(), zoneRows = [];
  for (const z of zones) {
    const startKpa = z.kpa;
    if (!(startKpa > 0)) { problems.push({ code: 'gas.nopressure', zone: z.id, label: z.label }); }
    const ends = z.terminals.filter((t) => (t.reg != null ? kwBelow.get(tree.parent.get(t.node)) > 0 : t.app.kw > 0));
    const L = ends.reduce((m, t) => Math.max(m, t.len || 0), 0);
    const minNeed = Math.max(0, ...ends.filter((t) => t.app).map((t) => t.app.minKpa || 0), ...ends.filter((t) => t.reg != null).map((t) => zones[t.reg].kpa || 0));
    let allowed = startKpa < LOW_LIMIT_KPA ? Math.min(lowDrop, startKpa - minNeed) : startKpa * highPct / 100;
    if (startKpa < LOW_LIMIT_KPA && allowed <= 0) { if (ends.length) problems.push({ code: 'gas.nodrop', zone: z.id, label: z.label, need: minNeed, kpa: startKpa }); allowed = Math.max(allowed, 0.001); }
    const zr = { id: z.id, label: z.label, regKey: z.regKey || null, startKpa, low: startKpa < LOW_LIMIT_KPA, longestM: L, allowedKpa: allowed, segs: [], parentZone: z.parentZone };
    zoneRows.push(zr);
    for (const id of z.segs) {
      const s = tree.segOf.get(id), kw = kwBelow.get(id) || 0, at = runAttrs[s.run];
      const row = { id, run: s.run, zone: z.id, kw, cfh: flowCfh(kw, hv), lengthM: s.length * fit, usedM: L, label: at?.label || '', size: null, idMm: null, dropKpa: null, status: 'ok', from: s.a, to: s.b };
      segRows.set(id, row); zr.segs.push(id);
      if (!(kw > 0) || !at || !(L > 0)) { row.status = !(kw > 0) ? 'noload' : 'nosizes'; continue; }
      let pick = null;
      for (const sz of at.sizes) { if (pipeDrop(row.cfh, sz.idMm, L, cr, startKpa) <= allowed + 1e-12) { pick = sz; break; } }
      if (!pick) { pick = at.sizes[at.sizes.length - 1]; row.status = 'toosmall'; problems.push({ code: 'gas.big', run: s.run, zone: z.id, label: at.label }); }
      if (pick) { row.size = pick.key; row.idMm = pick.idMm; row.dropOverUsed = pipeDrop(row.cfh, pick.idMm, L, cr, startKpa); }
    }
  }
  // pressure down the real paths with the chosen sizes (a regulator holds its outlet while its inlet allows it)
  const pAt = new Map([[source, o.sourceKpa]]), regIn = new Map();
  for (const id of tree.order) {
    const s = tree.segOf.get(id), row = segRows.get(id), pin = pAt.get(s.a);
    let pout = pin;
    if (row && row.idMm) { const d = pipeDrop(row.cfh, row.idMm, s.length * fit, cr, pin); row.dropKpa = d; pout = pin - d; }
    const rg = regAt.get(s.b);
    if (rg) { regIn.set(rg.key, pout); if (pout < rg.kpa) problems.push({ code: 'gas.reginlow', key: rg.key, label: rg.label, have: pout, want: rg.kpa }); pAt.set(s.b, Math.min(rg.kpa, pout)); }
    else pAt.set(s.b, pout);
  }
  const apps = [];
  for (const a of appliances) {
    if (a.node == null || zn.get(a.node) == null) continue;
    const p = pAt.get(a.node), ok = !(a.minKpa > 0) || p >= a.minKpa - 1e-9;
    apps.push({ key: a.key, label: a.label, zone: zn.get(a.node), kw: a.kw, minKpa: a.minKpa || 0, kpa: p, ok });
    if (!ok && a.kw > 0) problems.push({ code: 'gas.low', key: a.key, label: a.label, have: p, want: a.minKpa });
  }
  for (const id of tree.cycles) problems.push({ code: 'gas.loop', seg: id, run: graph.segs.find((x) => x.id === id)?.run });
  for (const id of tree.unreached) problems.push({ code: 'gas.nosource', seg: id, run: graph.segs.find((x) => x.id === id)?.run });
  // per run: the largest size any of its pieces needs
  const need = new Map();
  for (const row of segRows.values()) if (row.size) { const at = runAttrs[row.run], i = at.sizes.findIndex((x) => x.key === row.size), cur = need.get(row.run); if (!cur || i > cur.i) need.set(row.run, { i, size: row.size }); }
  const proposals = [...need].filter(([run, v]) => runAttrs[run].current !== v.size).map(([guid, v]) => ({ guid, size: v.size }));
  return { ok: true, pressureAt: pAt, zones: zoneRows, segs: [...segRows.values()], apps, problems, proposals, regIn, tree, params: { rd, hv, cr, fitPct: op.fitPct ?? 20, lowDropKpa: lowDrop, highDropPct: highPct }, nodeZone: zn };
}

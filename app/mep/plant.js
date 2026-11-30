/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/plant.js — hydronic plant for BimCraft's MEP (FX.614, 2026-11-28, from a message: "outdoor units like chiller, VRV unit and
 * hydronic chillers and heat pumps"). No DOM: tools/bimcraft-test/plant-test.mjs runs it in Node. Like mep/hvac.js this is an
 * EQUIPMENT PACK for mep/equipment.js: each kind joins that module's table when this file loads (mep/hvac.js imports it), so
 * placing, changing, removing, ports, plan symbols, Properties, runs fixed to ports, the Connections check, the add-on API and the
 * IFC writing are the existing ones.
 *
 *   kind          what                                          IFC4 occurrence · PredefinedType (ObjectType)             IFC2X3 occurrence + type
 *   chiller-air   air-cooled chiller (chilled water)            IfcChiller AIRCOOLED ("Air-cooled chiller")               IfcEnergyConversionDevice + IfcChillerType AIRCOOLED
 *   chiller-water water-cooled chiller (chilled + condenser)    IfcChiller WATERCOOLED ("Water-cooled chiller")           (same, WATERCOOLED)
 *   heatpump-aw   air-to-water heat pump, monobloc              IfcChiller AIRCOOLED ("Air-to-water heat pump")           (same)
 * IFC4 and IFC4X3 have no heat pump class (checked against the schemas in ifc/: IfcChillerTypeEnum = AIRCOOLED, WATERCOOLED,
 * HEATRECOVERY; there is no IfcHeatPump): an air-to-water heat pump is a reversible air-cooled chiller, which is what the class
 * says, and the ObjectType and the property set CadCraft_HvacPlant (Mode) say which one it is.
 *
 * Ports (equipment.js's port shape; pipe ports are steel NPS like the other water equipment): chilled water out/in (`chw-out`,
 * `chw-in`, system chw), condenser water (`cdw-in`, `cdw-out`, system cdw, water-cooled only), the heat pump's circuit
 * (`hw-out`, `hw-in`; system hhw, or chw: the person picks) and its condensate drain (cond). A connection left on `auto` takes
 * its size from the flow the nominal capacity carries (waterSize: ΔT 5.5 K on the chilled side, 5 K on the heating side, 5.5 K on
 * the condenser with the heat rejected = capacity × 1.2, at most 2.4 m/s in Schedule 40 steel). **Typical example values, not any
 * maker's data**: the unit maker's drawing and the engineer decide; the footprint, the clearances and the electrical input are
 * a plain generic starting point too. Power is a property (the electrical supply and the typical input), not a port: ports are
 * pipes and ducts.
 *
 * The set CadCraft_HvacPlant on each piece (and Pset_ChillerTypeCommon.NominalCapacity on the chillers) is what a schedule or the
 * asset register reads: Mode, NominalCapacity (W), CapacityBasis, ElectricalSupply, ElectricalInputTypical (W), the chilled /
 * condenser / heating flows (m³/s), the three clearances (file units), Basis.
 *
 *   PLANT · PLANT_KINDS · registerPlant() (idempotent; runs on import) · CHILLER_CAPACITIES · HP_CAPACITIES · waterSize(kw, kind, line)
 *   → NPS name · flows(kind, kw) → { chw, cdw, hw } L/s · clearancesOf(kind, v) → { sides, ends, top } mm · plantSets(info, w) →
 *   rows for equipment.js's `psets` hook (the VRF unit uses it too) · plantInfo(kind, v) → what the sets and Properties say
 */
import { EQUIPMENT, EQUIPMENT_KINDS, npsOd } from './equipment.js';
import { STEEL } from './tables.js';

const IN = 25.4;
const box = (x0, y0, z0, x1, y1, z1) => ({ t: 'box', a: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], b: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] });
const cyl = (p0, p1, r) => ({ t: 'cyl', p0, p1, r });
const rect = (x0, y0, x1, y1) => ({ type: 'poly', layer: '0', color: null, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true });
const line = (pts) => ({ type: 'poly', layer: '0', color: null, pts, closed: false });
const circle = (x, y, r) => ({ type: 'circle', layer: '0', color: null, x, y, r });
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };

/** Nominal capacities offered (kW, choice values; language keys mep.eq.c.<kw>). */
export const CHILLER_CAPACITIES = ['100', '150', '200', '300', '400', '500', '700', '1000'];
export const HP_CAPACITIES = ['16', '25', '40', '60', '80', '120', '160', '250'];
/** Water connection sizes offered besides `auto` (choice values may not hold "/", so no 2-1/2). */
export const WATER_SIZES = ['2', '3', '4', '5', '6', '8', '10', '12'];
const sizeChoice = 'choice:auto,' + WATER_SIZES.join(',');
const SUPPLY = { chiller: 'choice:v400,v460,v575', hp: 'choice:v230,v400,v460' };

// ---- typical sizing (see the header) ----
const DT = { chw: 5.5, cdw: 5.5, hw: 5 };   // K
const CP = 4.186;                            // kJ/(kg·K), water
const COP = { 'chiller-air': 3.0, 'chiller-water': 5.0, 'heatpump-aw': 3.2 };   // typical full-load figures: only the electrical input shown is derived from them
const VMAX = 2.4;                            // m/s
/** The water flows (L/s) of a unit of this nominal capacity (kW): chilled / heating at its own ΔT, condenser = capacity × 1.2 at 5.5 K. */
export function flows(kind, kw) {
  const k = Number(kw);
  if (!(k > 0)) return { chw: 0, cdw: 0, hw: 0 };
  return {
    chw: kind === 'heatpump-aw' ? 0 : k / (CP * DT.chw),
    cdw: kind === 'chiller-water' ? k * 1.2 / (CP * DT.cdw) : 0,
    hw: kind === 'heatpump-aw' ? k / (CP * DT.hw) : 0,
  };
}
/** The smallest offered pipe that carries the flow (L/s) at no more than 2.4 m/s (Schedule 40 inside diameter). */
export function pipeFor(lps) {
  for (const n of WATER_SIZES) {
    const [od, wall] = STEEL[n], id = (od - 2 * wall) * IN / 1000;   // m
    if (lps / 1000 / (Math.PI * id * id / 4) <= VMAX) return n;
  }
  return WATER_SIZES[WATER_SIZES.length - 1];
}
/** A size field's value → the pipe: `auto` takes the flow's, else the one picked. line: chw | cdw | hw. */
export function waterSize(v, kind, kw, line) { return v === 'auto' || !v ? pipeFor(flows(kind, kw)[line]) : String(v); }

/** Service clearances (mm) of a kind, a plain generic starting point: beside it for air / the tube pull, at its ends, above it. */
export function clearancesOf(kind, v) {
  if (kind === 'chiller-air') return { sides: 1500, ends: 1500, top: 3000 };       // free air in, nothing over the fans
  if (kind === 'chiller-water') return { sides: 1000, ends: Math.round(Number(v.length) || 3000), top: 1000 };   // tube pull = the shell's length at one end
  return { sides: 600, ends: 1000, top: 1500 };                                      // heat pump: service side and air path
}
const MODE = { 'chiller-air': 'Cooling only', 'chiller-water': 'Cooling only', 'heatpump-aw': 'Heating and cooling' };   // i18n-ignore: property value written into the file

/** What a plant piece says about itself (the sets and Properties read it): null for a kind that is not one. */
export function plantInfo(kind, v) {
  if (!PLANT[kind]) return null;
  const kw = Number(v.capacity), f = flows(kind, kw), c = clearancesOf(kind, v);
  return { kind, mode: MODE[kind], kw, basis: kind === 'heatpump-aw' ? 'Heating' : 'Cooling', supply: v.supply, inputKw: Math.round(kw / COP[kind] * 10) / 10, flows: f, clear: c };   // i18n-ignore: property value
}
const VOLTS = { v230: '230 V, 1 phase', v400: '400 V, 3 phase', v460: '460 V, 3 phase', v575: '575 V, 3 phase' };   // i18n-ignore: property value written into the file
/**
 * Property-set rows for equipment.js's `psets` hook: [[set, [[name, ifcType, value], …]], …]. `info` = plantInfo(), or any object
 * with the same names (the VRF unit's: mode, kw, basis). Lengths are written in the file's units, like the ports'.
 */
export function plantSets(info, w, { chiller = false } = {}) {
  const m3s = (lps) => Math.round(lps / 1000 * 1e7) / 1e7;
  const rows = [['Mode', 'IFCLABEL', info.mode], ['NominalCapacity', 'IFCPOWERMEASURE', Math.round(info.kw * 1000)], ['CapacityBasis', 'IFCLABEL', info.basis]];
  if (info.supply) rows.push(['ElectricalSupply', 'IFCLABEL', VOLTS[info.supply] || info.supply]);
  if (info.inputKw) rows.push(['ElectricalInputTypical', 'IFCPOWERMEASURE', Math.round(info.inputKw * 1000)]);
  if (info.flows) {
    if (info.flows.chw) rows.push(['ChilledWaterFlow', 'IFCVOLUMETRICFLOWRATEMEASURE', m3s(info.flows.chw)]);
    if (info.flows.cdw) rows.push(['CondenserWaterFlow', 'IFCVOLUMETRICFLOWRATEMEASURE', m3s(info.flows.cdw)]);
    if (info.flows.hw) rows.push(['HeatingWaterFlow', 'IFCVOLUMETRICFLOWRATEMEASURE', m3s(info.flows.hw)]);
  }
  if (info.clear) for (const [n, k] of [['ClearanceSides', 'sides'], ['ClearanceEnds', 'ends'], ['ClearanceAbove', 'top']]) rows.push([n, 'IFCLENGTHMEASURE', Math.round(w.u(info.clear[k]) * 1e6) / 1e6]);
  rows.push(['Basis', 'IFCTEXT', 'Generic starting point: typical sizes and figures for coordination, not a maker\'s data. The engineer and the unit maker\'s drawing decide.']);   // i18n-ignore: written into the file
  const sets = [['CadCraft_HvacPlant', rows]];
  if (chiller) sets.push(['Pset_ChillerTypeCommon', [['NominalCapacity', 'IFCPOWERMEASURE', Math.round(info.kw * 1000)]]]);
  return sets;
}

// ---- ports ----
const pipe = (name, system, direction, nps, at, axis) => ({ name, kind: 'pipe', system, direction, shape: 'round', size: npsOd(nps), nominal: nps, at, axis });
const stub = (p, back) => cyl(p.at.map((c, i) => c - p.axis[i] * back), p.at, p.size / 2);
const MECH = 'mechanical/equipment';
const CHILLER = (pre) => ['IFCCHILLER', 'IFCCHILLERTYPE', pre, 'IFCENERGYCONVERSIONDEVICE', 'IFCCHILLERTYPE', pre];

export const PLANT = {
  'chiller-air': {
    cls: CHILLER('AIRCOOLED'), category: MECH, objectType: 'Air-cooled chiller',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['capacity', 'choice:' + CHILLER_CAPACITIES.join(','), '300'], ['length', 'len', 4000], ['width', 'len', 2200], ['height', 'len', 2400], ['size', sizeChoice, 'auto'], ['supply', SUPPLY.chiller, 'v400']],
    psets: (v, w) => plantSets(plantInfo('chiller-air', v), w, { chiller: true }),
    info: (v) => plantInfo('chiller-air', v),
    build(v) {
      const L = v.length, W = v.width, H = v.height;
      if (L < 1500 || W < 1000 || H < 1200) refuse('mep.eq.err.fit');
      const nps = waterSize(v.size, 'chiller-air', v.capacity, 'chw'), od = npsOd(nps);
      if (2.6 * od > W || 2.6 * od > H - 300) refuse('mep.eq.err.fit');
      // water connections on the +x end: supply above return, low on the frame; fans on top (plan shows them as circles)
      const g = Math.max(2.4 * od, 150), at = [L / 2 + 75, 0, 350];
      const ports = [pipe('chw-out', 'chw', 'out', nps, [at[0], g / 2, at[2]], [1, 0, 0]), pipe('chw-in', 'chw', 'in', nps, [at[0], -g / 2, at[2]], [1, 0, 0])];
      const n = Math.max(2, Math.round(L / 1100)), r = Math.min(W * 0.42, L / n * 0.4);
      const fans = Array.from({ length: n }, (_, i) => -L / 2 + L / n * (i + 0.5));
      return { w: L + 75, d: W, h: H + 60,
        solids: [box(-L / 2, -W / 2, 0, L / 2, W / 2, H), ...fans.map((x) => cyl([x, 0, H], [x, 0, H + 60], r)), ...ports.map((p) => stub(p, 75))],
        plan: [rect(-L / 2, -W / 2, L / 2, W / 2), ...fans.map((x) => circle(x, 0, r))], ports };
    },
  },
  'chiller-water': {
    cls: CHILLER('WATERCOOLED'), category: MECH, objectType: 'Water-cooled chiller',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['capacity', 'choice:' + CHILLER_CAPACITIES.join(','), '300'], ['length', 'len', 3200], ['width', 'len', 1200], ['height', 'len', 1900], ['size', sizeChoice, 'auto'], ['supply', SUPPLY.chiller, 'v400']],
    psets: (v, w) => plantSets(plantInfo('chiller-water', v), w, { chiller: true }),
    info: (v) => plantInfo('chiller-water', v),
    build(v) {
      const L = v.length, W = v.width, H = v.height;
      if (L < 1500 || W < 700 || H < 1000) refuse('mep.eq.err.fit');
      const nE = waterSize(v.size, 'chiller-water', v.capacity, 'chw'), nC = waterSize(v.size, 'chiller-water', v.capacity, 'cdw'), oE = npsOd(nE), oC = npsOd(nC);
      if (2.6 * Math.max(oE, oC) > W || 2.6 * Math.max(oE, oC) > H - 200) refuse('mep.eq.err.fit');
      // evaporator (chilled water) on the +x end, condenser water on the -x end; supply above return on each
      const gE = Math.max(2.4 * oE, 150), gC = Math.max(2.4 * oC, 150), zE = H * 0.35, zC = H * 0.35;
      const ports = [pipe('chw-out', 'chw', 'out', nE, [L / 2 + 75, gE / 2, zE], [1, 0, 0]), pipe('chw-in', 'chw', 'in', nE, [L / 2 + 75, -gE / 2, zE], [1, 0, 0]),
        pipe('cdw-in', 'cdw', 'in', nC, [-L / 2 - 75, gC / 2, zC], [-1, 0, 0]), pipe('cdw-out', 'cdw', 'out', nC, [-L / 2 - 75, -gC / 2, zC], [-1, 0, 0])];
      return { w: L + 150, d: W, h: H,
        solids: [box(-L / 2, -W / 2, 0, L / 2, W / 2, H * 0.55), box(-L / 2 + 100, -W / 2 + 50, H * 0.55, L / 2 - 100, W / 2 - 50, H), ...ports.map((p) => stub(p, 75))],
        plan: [rect(-L / 2, -W / 2, L / 2, W / 2), line([[-L / 2, -W / 2], [L / 2, W / 2]])], ports };
    },
  },
  'heatpump-aw': {
    cls: CHILLER('AIRCOOLED'), category: MECH, objectType: 'Air-to-water heat pump',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['capacity', 'choice:' + HP_CAPACITIES.join(','), '40'], ['length', 'len', 2000], ['width', 'len', 950], ['height', 'len', 1500], ['size', sizeChoice, 'auto'], ['system', 'sys:pipe', 'hhw'], ['drain', 'nps', '1'], ['supply', SUPPLY.hp, 'v400']],
    psets: (v, w) => plantSets(plantInfo('heatpump-aw', v), w, { chiller: true }),
    info: (v) => plantInfo('heatpump-aw', v),
    build(v) {
      const L = v.length, W = v.width, H = v.height;
      if (L < 900 || W < 500 || H < 800) refuse('mep.eq.err.fit');
      const nps = waterSize(v.size, 'heatpump-aw', v.capacity, 'hw'), od = npsOd(nps), dr = npsOd(v.drain);
      if (2.6 * od > W || 2.6 * od > H - 200) refuse('mep.eq.err.fit');
      // monobloc: only water and condensate leave it. Water on the +x end low (supply above return); condensate at the foot of the same end
      const g = Math.max(2.4 * od, 120);
      const ports = [pipe('hw-out', v.system, 'out', nps, [L / 2 + 75, g / 2, 300], [1, 0, 0]), pipe('hw-in', v.system, 'in', nps, [L / 2 + 75, -g / 2, 300], [1, 0, 0]),
        pipe('drain', 'cond', 'out', v.drain, [L / 2 + 75, 0, Math.max(80, dr)], [1, 0, 0])];
      const r = Math.min(W, H) * 0.4;
      return { w: L + 75, d: W, h: H + 50,
        solids: [box(-L / 2, -W / 2, 0, L / 2, W / 2, H), cyl([-L / 4, 0, H], [-L / 4, 0, H + 50], r), ...ports.map((p) => stub(p, 75))],
        plan: [rect(-L / 2, -W / 2, L / 2, W / 2), circle(-L / 4, 0, r)], ports };
    },
  },
};
export const PLANT_KINDS = Object.keys(PLANT);

/** Add the pack's kinds to the MEP equipment table (once). */
export function registerPlant() {
  for (const k of PLANT_KINDS) {
    if (!EQUIPMENT[k]) EQUIPMENT[k] = PLANT[k];
    if (!EQUIPMENT_KINDS.includes(k)) EQUIPMENT_KINDS.push(k);
  }
  return PLANT_KINDS.slice();
}
registerPlant();

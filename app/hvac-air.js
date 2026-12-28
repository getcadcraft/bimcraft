/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: Modelica source text, library class names and developer identifiers; the words a person reads come from t() in hvac-air-ui.js */
/**
 * hvac-air.js — the air side and cooling of the HVAC workflow (0.16 FX.1354): an air handler with a cooling coil, a fan, supply ducts and one branch with a damper
 * per zone, sized from the zones' cooling loads; the coil and chiller figures from moist air; the same system as Modelica text; and a quick check by our own solver.
 * DOM-free (node tools/bimcraft-test/hvac-air-test.mjs). A design aid, to be checked by an engineer.
 *
 *   airState(tC, rh) → { t, w (kg/kg), h (J/kg dry air) }
 *   buildAirSystem({ zones, equipment, runs, supplyT, roomT, roomRh, outdoorT, outdoorRh, freshLps (L/s per m²) }) → system
 *   toModelicaAir(system, { library, name }) → { ok, text, problems }       TEXT: nothing here runs OpenModelica
 *   simulateAir(system, { hours, dt }) → { zones: [{ id, name, Tend, y }], energy: { cooling (kWh), electric (kWh), peak (W) } }
 *
 * Assumed and said on the page: supply air leaves the cooling coil at 95 % relative humidity at most; duct air is 1.2 kg/m³; pressure drops of the coil 150 Pa,
 * filter 100 Pa, damper 50 Pa and air terminal 30 Pa; fan and motor 60 % efficient; a branch is twice the side of its zone's floor long.
 */
import { roundLoss, AIR } from './mep/sizing.js';
import { lint, LIBRARIES } from './hvac-modelica.js';

const CPA = 1006, CPV = 1860, LV = 2501000, PATM = 101325, K0 = 273.15;
export const DROPS = Object.freeze({ coil: 150, filter: 100, damper: 50, terminal: 30 });
export const FAN_EFF = 0.6;
export const DUCT_MM = Object.freeze([100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000]);

export function airState(t, rh) {
  const ps = 610.94 * Math.exp(17.625 * t / (t + 243.04)), pv = Math.min(1, Math.max(0, rh)) * ps;
  const w = 0.62198 * pv / (PATM - pv);
  return { t, w, h: CPA * t + w * (LV + CPV * t) };
}

/** The smallest standard round duct (mm) whose air speed at V m³/s is at or under vmax (m/s). */
export function ductFor(V, vmax) {
  for (const d of DUCT_MM) if (V / (Math.PI * (d / 1000) ** 2 / 4) <= vmax) return d;
  return DUCT_MM[DUCT_MM.length - 1];
}
const ductDp = (V, mm, len) => (V > 0 ? roundLoss(V, mm / 1000).rate * len : 0);

export function buildAirSystem({ zones, equipment = [], runs = [], supplyT = 13, roomT = 24, roomRh = 0.5, outdoorT = 32, outdoorRh = 0.4, freshLps = 1, vMain = 6, vBranch = 4 } = {}) {
  if (!(roomT > supplyT)) throw new Error('supply air must be colder than the room');
  const notes = [];
  const cooled = zones.filter((z) => z.cool > 0 && z.area > 0);
  const branches = cooled.map((z) => {
    const fresh = Math.max(0, freshLps) * z.area / 1000;                  // m³/s
    const forLoad = z.cool / (AIR.rho * CPA * (roomT - supplyT));
    const V = Math.max(forLoad, fresh), d = ductFor(V, vBranch), length = Math.max(2, 2 * Math.sqrt(z.area));
    return { zone: z.id, name: z.name, area: z.area, cool: z.cool, C: z.C, V, fresh, m: V * AIR.rho, mm: d, length, dp: ductDp(V, d, length) };
  });
  const V = branches.reduce((s, b) => s + b.V, 0), fresh = Math.min(V, branches.reduce((s, b) => s + b.fresh, 0)), m = V * AIR.rho;
  const supply = runs.filter((r) => r && r.kind === 'duct' && (r.system || 'supply') === 'supply');
  let length = 0;
  for (const r of supply) { const p = r.points || []; for (let i = 1; i < p.length; i++) length += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], (p[i][2] || 0) - (p[i - 1][2] || 0)) / 1000; }
  if (!length) { length = 2 * Math.sqrt(branches.length * 25) + 10; notes.push('duct-estimated'); }
  const mm = ductFor(V, vMain), mains = { length, mm, dp: ductDp(V, mm, length), runs: supply.length };
  const unit = equipment.find((e) => e.kind === 'ahu'), fan = equipment.find((e) => e.kind === 'fan');
  if (!unit) notes.push('ahu-generic');
  const dp = mains.dp + Math.max(0, ...branches.map((b) => b.dp)) + DROPS.coil + DROPS.filter + DROPS.damper + DROPS.terminal;
  // the air handler: outside and return air mixed, cooled and dried to the supply state
  const out = airState(outdoorT, outdoorRh), room = airState(roomT, roomRh), a = V > 0 ? fresh / V : 0;
  const mix = { t: a * out.t + (1 - a) * room.t, w: a * out.w + (1 - a) * room.w, h: a * out.h + (1 - a) * room.h };
  const sat = airState(supplyT, 0.95), off = sat.w < mix.w ? sat : { t: supplyT, w: mix.w, h: CPA * supplyT + mix.w * (LV + CPV * supplyT) };
  const sensible = m * (CPA + mix.w * CPV) * Math.max(0, mix.t - off.t), total = Math.max(sensible, m * Math.max(0, mix.h - off.h));
  return {
    supplyT, roomT, roomRh, outdoorT, outdoorRh, freshShare: a,
    ahu: { tag: unit?.tag || 'AHU1', V, m, fresh, sensible, total, latent: total - sensible, mixT: mix.t, water: m * Math.max(0, mix.w - off.w) * 3600 },
    fan: { tag: fan?.tag || unit?.tag || 'AHU1', dp, power: V * dp / FAN_EFF },
    mains, branches, notes,
  };
}

// ------------------------------------------------------------------------------------------------ Modelica text
const N = (x) => { if (!Number.isFinite(x)) throw new Error('not finite: ' + x); return String(Math.round(x * 1e6) / 1e6); };
const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';

export function toModelicaAir(sys, { library = 'buildings', name = 'AirSideFromBim' } = {}) {
  const L = LIBRARIES[library];
  if (!L) return { ok: false, text: '', problems: [{ code: 'library', severity: 'error', text: 'unknown library ' + library }] };
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) name = 'AirSideFromBim';
  const P = L.pkg, n = sys.branches.length, a = sys.ahu;
  if (!n) return { ok: false, text: '', problems: [{ code: 'no-zones', severity: 'error', text: 'no cooled zone' }] };
  const out = [], eq = [], w = (s = '') => out.push(s);
  w(`within;`);
  w(`model ${name} "Air side and cooling of the BIM model, made by BimCraft (FX.1354): ${n} zones, library ${P}"`);
  w(`  replaceable package Medium = ${P}.Media.Air;`);
  w(`  // Design values: supply air ${sys.supplyT} C, room ${sys.roomT} C, outside ${sys.outdoorT} C. The coil is sensible only here; the latent share is in BimCraft's table.`);
  w(`  parameter Real mTot(unit="kg/s") = ${N(a.m)} "Supply air, sum of the branches";`);
  w(`  parameter Real mOut(unit="kg/s") = ${N(a.fresh * AIR.rho)} "Fresh air";`);
  w(`  parameter Real TSup(unit="K") = ${N(sys.supplyT + K0)} "Supply air set point";`);
  w(`  ${P}.Fluid.Sources.Boundary_pT outAir(redeclare package Medium = Medium, T = ${N(sys.outdoorT + K0)}, nPorts = 2) "Outside air and exhaust";`);
  w(`  ${P}.Fluid.Movers.FlowControlled_m_flow fanOut(redeclare package Medium = Medium, m_flow_nominal = mOut, addPowerToMedium = false) "Fresh air";`);
  w(`  ${P}.Fluid.Movers.FlowControlled_m_flow fanRet(redeclare package Medium = Medium, m_flow_nominal = mTot, addPowerToMedium = false) "Return air";`);
  w(`  ${P}.Fluid.Movers.FlowControlled_m_flow fanSup(redeclare package Medium = Medium, m_flow_nominal = mTot, addPowerToMedium = false) "${sys.fan.tag}";`);
  w(`  Modelica.Blocks.Sources.Constant outSet(k = mOut);`);
  w(`  Modelica.Blocks.Sources.Constant retSet(k = mTot - mOut);`);
  w(`  Modelica.Blocks.Sources.Constant supSet(k = mTot);`);
  w(`  ${P}.Fluid.MixingVolumes.MixingVolume mixBox(redeclare package Medium = Medium, m_flow_nominal = mTot, V = 0.5, nPorts = 3) "Mixing box";`);
  w(`  ${P}.Fluid.HeatExchangers.HeaterCooler_u coil(redeclare package Medium = Medium, m_flow_nominal = mTot, dp_nominal = ${DROPS.coil}, Q_flow_nominal = ${N(a.sensible)}) "Cooling coil of ${a.tag}";`);
  w(`  ${P}.Fluid.Sensors.TemperatureTwoPort senSup(redeclare package Medium = Medium, m_flow_nominal = mTot);`);
  w(`  Modelica.Blocks.Sources.Constant tSet(k = TSup);`);
  w(`  Modelica.Blocks.Continuous.LimPID pidCoil(controllerType = Modelica.Blocks.Types.SimpleController.PI, k = 0.2, Ti = 120, yMax = 0, yMin = -1.2);`);
  w(`  ${P}.Fluid.FixedResistances.PressureDrop mainDuct(redeclare package Medium = Medium, m_flow_nominal = mTot, dp_nominal = ${N(sys.mains.dp + DROPS.filter)}) "Supply duct, ${N(sys.mains.length)} m, ${sys.mains.mm} mm, with filter";`);
  w(`  ${P}.Fluid.MixingVolumes.MixingVolume supPlenum(redeclare package Medium = Medium, m_flow_nominal = mTot, V = 0.1, nPorts = ${n + 1}) "Supply split";`);
  w(`  ${P}.Fluid.MixingVolumes.MixingVolume retPlenum(redeclare package Medium = Medium, m_flow_nominal = mTot, V = 0.1, nPorts = ${n + 2}) "Return collection";`);
  eq.push(`  connect(outAir.ports[1], fanOut.port_a);`, `  connect(fanOut.port_b, mixBox.ports[1]);`, `  connect(fanRet.port_b, mixBox.ports[2]);`);
  eq.push(`  connect(mixBox.ports[3], fanSup.port_a);`, `  connect(fanSup.port_b, coil.port_a);`, `  connect(coil.port_b, senSup.port_a);`, `  connect(senSup.port_b, mainDuct.port_a);`, `  connect(mainDuct.port_b, supPlenum.ports[1]);`);
  eq.push(`  connect(retPlenum.ports[${n + 1}], fanRet.port_a);`, `  connect(retPlenum.ports[${n + 2}], outAir.ports[2]);`);
  eq.push(`  connect(outSet.y, fanOut.m_flow_in);`, `  connect(retSet.y, fanRet.m_flow_in);`, `  connect(supSet.y, fanSup.m_flow_in);`);
  eq.push(`  connect(tSet.y, pidCoil.u_s);`, `  connect(senSup.T, pidCoil.u_m);`, `  connect(pidCoil.y, coil.u);`);
  sys.branches.forEach((b, i) => {
    const z = id(b.zone), k = i + 2;
    w(`  // ---- ${b.name.replace(/[\r\n"]/g, ' ')}: cooling ${Math.round(b.cool)} W, ${N(b.V * 1000)} L/s, duct ${b.mm} mm`);
    w(`  ${P}.Fluid.FixedResistances.PressureDrop duct_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, dp_nominal = ${N(Math.max(1, b.dp + DROPS.terminal))});`);
    w(`  ${P}.Fluid.Actuators.Dampers.Exponential dam_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, dpDamper_nominal = ${DROPS.damper});`);
    w(`  ${P}.Fluid.MixingVolumes.MixingVolume room_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, V = ${N(b.area * 2.7)}, nPorts = 2) "Room air";`);
    w(`  Modelica.Thermal.HeatTransfer.Components.HeatCapacitor mass_${z}(C = ${N(b.C)}, T(start = ${N(sys.roomT + K0)}, fixed = true));`);
    w(`  Modelica.Thermal.HeatTransfer.Sources.FixedHeatFlow gain_${z}(Q_flow = ${N(b.cool)}) "Design cooling load";`);
    w(`  Modelica.Thermal.HeatTransfer.Sensors.TemperatureSensor sen_${z};`);
    w(`  Modelica.Blocks.Sources.Constant set_${z}(k = ${N(sys.roomT + K0)});`);
    w(`  Modelica.Blocks.Continuous.LimPID pid_${z}(controllerType = Modelica.Blocks.Types.SimpleController.PI, k = 0.5, Ti = 900, yMax = 1, yMin = ${N(b.V > 0 ? b.fresh / b.V : 0)}, reverseActing = false);`);
    eq.push(`  connect(supPlenum.ports[${k}], duct_${z}.port_a);`, `  connect(duct_${z}.port_b, dam_${z}.port_a);`, `  connect(dam_${z}.port_b, room_${z}.ports[1]);`, `  connect(room_${z}.ports[2], retPlenum.ports[${i + 1}]);`);
    eq.push(`  connect(gain_${z}.port, mass_${z}.port);`, `  connect(mass_${z}.port, room_${z}.heatPort);`, `  connect(mass_${z}.port, sen_${z}.port);`);
    eq.push(`  connect(sen_${z}.T, pid_${z}.u_m);`, `  connect(set_${z}.y, pid_${z}.u_s);`, `  connect(pid_${z}.y, dam_${z}.y);`);
  });
  w(`equation`);
  for (const e of eq) w(e);
  w(`  annotation(experiment(StartTime = 0, StopTime = 86400, Interval = 60, Tolerance = 1e-6));`);
  w(`end ${name};`);
  const text = out.join('\n') + '\n';
  const lp = lint(text).map((p) => ({ code: 'lint-' + p.code, severity: 'error', text: p.text }));
  return { ok: !lp.length, text, problems: lp, library: L.id, simulated: false };
}

// ------------------------------------------------------------------------------------------------ our own quick check
/** Each zone's design cooling load held all day; its damper (PI) between the fresh-air flow and the design flow of supply air. Not OpenModelica. */
export function simulateAir(sys, { hours = 24, dt = 60, cop = 3 } = {}) {
  const zs = sys.branches.map((b) => ({ b, T: sys.roomT, I: 0, y: 1 }));
  const steps = Math.round(hours * 3600 / dt);
  let cooling = 0, electric = 0, peak = 0;
  for (let s = 0; s < steps; s++) {
    let V = 0;
    for (const z of zs) {
      const b = z.b, e = z.T - sys.roomT, min = b.V > 0 ? b.fresh / b.V : 0;
      const raw = 0.5 * (e + z.I / 900) + 1;                       // starts at the design flow
      z.y = Math.min(1, Math.max(min, raw));
      if (z.y === raw || (raw > 1 && e < 0) || (raw < min && e > 0)) z.I += e * dt;
      z.T += (b.cool - z.y * b.m * CPA * (z.T - sys.supplyT)) * dt / b.C;
      V += z.y * b.V;
    }
    const share = sys.ahu.V > 0 ? V / sys.ahu.V : 0, coil = sys.ahu.total * share, fan = sys.fan.power * share ** 3;
    cooling += coil * dt / 3.6e6; electric += (coil / cop + fan) * dt / 3.6e6; peak = Math.max(peak, coil);
  }
  return { zones: zs.map((z) => ({ id: z.b.zone, name: z.b.name, Tend: z.T, y: z.y, flow: z.y * z.b.V })), energy: { cooling, electric, peak }, cop, solver: 'bimcraft-euler', modelica: false };
}

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: Modelica source text, library class names and developer identifiers; the words a person reads come from t() in hvac-flow-ui.js */
/**
 * hvac-modelica.js — the heating system of a BIM model as one connected Modelica model, a quick solver of our own for the same system, and a side-by-side
 * comparison of alternatives (0.16 FX.1354 parts 2, 3 and 4). DOM-free (node tools/bimcraft-test/hvac-flow-test.mjs).
 *
 *   LIBRARIES                        'buildings' | 'ibpsa' | 'aixlib' → { pkg, medium, radiator (true when the library has a radiator model) }
 *   buildSystem({ zones, equipment, runs, supplyT, returnT, te, valveDp, effSource }) → system
 *       system = { supplyT, returnT, te, source: { tag, Q (W) }, pump: { tag, dp (Pa), m (kg/s) }, mains: { length (m), dn (mm), dp (Pa), runs }, branches: [{ zone, Q, m, dp, ti, G, C, dn }], notes: [] }
 *       Equipment and runs are read from api.mep.equipment() / api.mep.runs(): the first boiler / heater / heat pump and the first pump give the tags, the runs of the
 *       heating system (`hhw`) give the mains' length and size; with none in the model a generic piece is sized and the note says so.
 *   toModelica(system, { library, name }) → { ok, text, problems, map }   a connected model: heater, pump, supply and return manifolds, per zone a branch, valve, radiator, a room
 *       (heat capacity + conductance to outside) and a PI thermostat. It is TEXT: nothing here runs OpenModelica (none is installed); lint() checks only its structure.
 *   lint(text) → [problem]            names unique, every connect() names a declared component, blocks balanced, no NaN
 *   simulate(system, { hours, dt, start }) → { t, zones: [{ id, T[] (°C), Q[] (W), y[] }], energy: { heat (kWh), peak (W) } }   OUR OWN explicit solver, not OpenModelica
 *   compare(systemAlternatives, prices) → rows   one row per alternative: source kW, flow, pump head, radiator size factor, yearly energy, cost where prices are typed
 */
import { darcyWater, WATER } from './mep/flow.js';

const CP = 4186;            // J/(kg K) water
const K0 = 273.15;
export const EXPONENT = 1.3;   // radiator heat output ~ (mean excess temperature)^n, n typical 1.3 (EN 442 type radiators)

export const LIBRARIES = Object.freeze({
  buildings: { id: 'buildings', pkg: 'Buildings', medium: 'Buildings.Media.Water', radiator: true },
  ibpsa: { id: 'ibpsa', pkg: 'IBPSA', medium: 'IBPSA.Media.Water', radiator: false },
  aixlib: { id: 'aixlib', pkg: 'AixLib', medium: 'AixLib.Media.Water', radiator: true },
});
const DN_STEPS = [10, 12, 15, 20, 25, 32, 40, 50, 65, 80, 100];   // inside diameter steps (mm), typical nominal sizes

/** The smallest nominal size whose water speed at flow m (kg/s) stays at or under vmax (m/s). */
export function dnFor(m, vmax = 0.8) {
  const q = m / WATER.rho;
  for (const dn of DN_STEPS) { const A = Math.PI * (dn / 1000) ** 2 / 4; if (q / A <= vmax) return dn; }
  return DN_STEPS[DN_STEPS.length - 1];
}
const pipeDp = (m, dn, len) => darcyWater(m / WATER.rho, dn / 1000) * len;

export function buildSystem({ zones, equipment = [], runs = [], supplyT = 70, returnT = 55, te = null, valveDp = 10000, effSource = 0.92, vmax = 0.8 } = {}) {
  const notes = [];
  const dT = supplyT - returnT;
  if (!(dT > 0)) throw new Error('supply must be warmer than return');
  const heated = zones.filter((z) => z.heat > 0);
  const branches = heated.map((z) => {
    const Q = z.heat, m = Q / (CP * dT), dn = dnFor(m, vmax);
    const out = te ?? z.te ?? -3;
    const G = Q / Math.max(0.1, z.ti - out);
    const dp = pipeDp(m, dn, Math.max(2, 2 * Math.sqrt(z.area)));   // a branch as long as twice the side of its floor: a labelled estimate
    return { zone: z.id, name: z.name, Q, m, dn, dp, ti: z.ti, G, C: z.C, terminal: z.terminal };
  });
  const Qsum = branches.reduce((s, b) => s + b.Q, 0), msum = Qsum / (CP * dT);
  const heating = runs.filter((r) => r && r.kind !== 'duct' && /^(hhw|hw|hwr)$/.test(r.system || ''));
  let length = 0;
  for (const r of heating) { const p = r.points || []; for (let i = 1; i < p.length; i++) length += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], (p[i][2] || 0) - (p[i - 1][2] || 0)) / 1000; }
  if (!length) { length = 2 * Math.sqrt(branches.reduce((s, b) => s + (b.Q > 0 ? 1 : 0), 0) * 25) + 10; notes.push('mains-estimated'); }
  const dn = dnFor(msum, vmax);
  const mains = { length, dn, dp: pipeDp(msum, dn, length), runs: heating.length };
  const src = equipment.find((e) => /^(boiler|heater|heatpump)/.test(e.kind || ''));
  const pmp = equipment.find((e) => e.kind === 'pump');
  if (!src) notes.push('source-generic');
  if (!pmp) notes.push('pump-generic');
  const worst = Math.max(0, ...branches.map((b) => b.dp));
  const pumpDp = mains.dp + worst + valveDp + 3000;   // + 3 kPa for the radiator itself
  return {
    supplyT, returnT, te: te ?? heated[0]?.te ?? -3, valveDp, effSource,
    source: { tag: src?.tag || 'B1', Q: Qsum * 1.1, kind: src?.kind || 'boiler' },
    pump: { tag: pmp?.tag || 'P1', dp: pumpDp, m: msum },
    mains, branches, notes,
  };
}

// ------------------------------------------------------------------------------------------------ Modelica text
const N = (x) => { if (!Number.isFinite(x)) throw new Error('not finite: ' + x); return String(Math.round(x * 1e6) / 1e6); };
const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';

export function toModelica(sys, { library = 'buildings', name = 'HvacFromBim' } = {}) {
  const L = LIBRARIES[library];
  const problems = [];
  if (!L) return { ok: false, text: '', problems: [{ code: 'library', text: 'unknown library ' + library }], map: {} };
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) name = 'HvacFromBim';
  const P = L.pkg, n = sys.branches.length;
  if (!n) return { ok: false, text: '', problems: [{ code: 'no-zones', text: 'no heated zone' }], map: {} };
  const map = { zones: {}, heater: 'heater', pump: 'pump' };
  const out = [];
  const w = (s = '') => out.push(s);
  w(`within;`);
  w(`model ${name} "Heating system of the BIM model, made by BimCraft (FX.1354): ${n} zones, library ${P}"`);
  w(`  replaceable package Medium = ${L.medium};`);
  w(`  // Design values from the model: supply ${sys.supplyT} C, return ${sys.returnT} C, outside ${sys.te} C. Written by BimCraft; not run through OpenModelica by this tool.`);
  w(`  parameter Real TSup(unit="K") = ${N(sys.supplyT + K0)} "Supply set point";`);
  w(`  parameter Real mTot(unit="kg/s") = ${N(sys.pump.m)} "Design flow, sum of the branches";`);
  w(`  parameter Real dpPump(unit="Pa") = ${N(sys.pump.dp)} "Pump head at the design flow";`);
  w(`  parameter Real TOut(unit="K") = ${N(sys.te + K0)} "Outside air";`);
  w(`  ${P}.Fluid.Sources.Boundary_pT bou(redeclare package Medium = Medium, p = 300000, nPorts = 1) "Pressure reference (expansion vessel)";`);
  w(`  ${P}.Fluid.HeatExchangers.HeaterCooler_u heater(redeclare package Medium = Medium, m_flow_nominal = mTot, dp_nominal = 2000, Q_flow_nominal = ${N(sys.source.Q)}) "${sys.source.tag}";`);
  w(`  ${P}.Fluid.Movers.FlowControlled_dp pump(redeclare package Medium = Medium, m_flow_nominal = mTot, addPowerToMedium = false) "${sys.pump.tag}";`);
  w(`  Modelica.Blocks.Sources.Constant dpSet(k = dpPump);`);
  w(`  ${P}.Fluid.Sensors.TemperatureTwoPort senSup(redeclare package Medium = Medium, m_flow_nominal = mTot);`);
  w(`  Modelica.Blocks.Sources.Constant supSet(k = TSup);`);
  w(`  Modelica.Blocks.Continuous.LimPID pidHeater(controllerType = Modelica.Blocks.Types.SimpleController.PI, k = 0.2, Ti = 120, yMax = 1, yMin = 0);`);
  w(`  ${P}.Fluid.FixedResistances.PressureDrop mainSup(redeclare package Medium = Medium, m_flow_nominal = mTot, dp_nominal = ${N(sys.mains.dp / 2)}) "Supply main, ${N(sys.mains.length)} m, DN ${sys.mains.dn}";`);
  w(`  ${P}.Fluid.FixedResistances.PressureDrop mainRet(redeclare package Medium = Medium, m_flow_nominal = mTot, dp_nominal = ${N(sys.mains.dp / 2)}) "Return main";`);
  w(`  ${P}.Fluid.MixingVolumes.MixingVolume supMan(redeclare package Medium = Medium, m_flow_nominal = mTot, V = 0.002, nPorts = ${n + 1}) "Supply manifold";`);
  w(`  ${P}.Fluid.MixingVolumes.MixingVolume retMan(redeclare package Medium = Medium, m_flow_nominal = mTot, V = 0.002, nPorts = ${n + 2}) "Return manifold";`);
  w(`  Modelica.Thermal.HeatTransfer.Sources.FixedTemperature outdoor(T = TOut);`);
  const eq = [];
  eq.push(`  connect(bou.ports[1], retMan.ports[${n + 2}]);`);
  eq.push(`  connect(retMan.ports[1], mainRet.port_a);`, `  connect(mainRet.port_b, pump.port_a);`, `  connect(pump.port_b, heater.port_a);`);
  eq.push(`  connect(dpSet.y, pump.dp_in);`);
  eq.push(`  connect(heater.port_b, senSup.port_a);`, `  connect(senSup.port_b, mainSup.port_a);`, `  connect(mainSup.port_b, supMan.ports[1]);`);
  eq.push(`  connect(senSup.T, pidHeater.u_m);`, `  connect(supSet.y, pidHeater.u_s);`, `  connect(pidHeater.y, heater.u);`);
  sys.branches.forEach((b, i) => {
    const z = id(b.zone), k = i + 2;
    map.zones[b.zone] = { temp: `cap_${z}.T`, valve: `val_${z}.y`, flow: `val_${z}.m_flow` };
    w(`  // ---- ${b.name.replace(/[\r\n"]/g, ' ')}: heat ${Math.round(b.Q)} W, flow ${N(b.m)} kg/s, DN ${b.dn}`);
    w(`  Modelica.Thermal.HeatTransfer.Components.HeatCapacitor cap_${z}(C = ${N(b.C)}, T(start = ${N(b.ti + K0)}, fixed = true));`);
    w(`  Modelica.Thermal.HeatTransfer.Components.ThermalConductor env_${z}(G = ${N(b.G)}) "Heat loss to outside at the design point";`);
    w(`  Modelica.Thermal.HeatTransfer.Sensors.TemperatureSensor sen_${z};`);
    w(`  Modelica.Blocks.Sources.Constant set_${z}(k = ${N(b.ti + K0)});`);
    w(`  Modelica.Blocks.Continuous.LimPID pid_${z}(controllerType = Modelica.Blocks.Types.SimpleController.PI, k = 0.5, Ti = 900, yMax = 1, yMin = 0);`);
    w(`  ${P}.Fluid.FixedResistances.PressureDrop br_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, dp_nominal = ${N(Math.max(1, b.dp))});`);
    w(`  ${P}.Fluid.Actuators.Valves.TwoWayLinear val_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, dpValve_nominal = ${N(sys.valveDp)});`);
    if (L.radiator) {
      w(`  ${P}.Fluid.HeatExchangers.Radiators.RadiatorEN442_2 rad_${z}(redeclare package Medium = Medium, Q_flow_nominal = ${N(b.Q)}, T_a_nominal = ${N(sys.supplyT + K0)}, T_b_nominal = ${N(sys.returnT + K0)}, TAir_nominal = ${N(b.ti + K0)}, TRad_nominal = ${N(b.ti + K0)}, m_flow_nominal = ${N(b.m)}, dp_nominal = 3000, n = ${EXPONENT});`);
      eq.push(`  connect(rad_${z}.heatPortCon, cap_${z}.port);`, `  connect(rad_${z}.heatPortRad, cap_${z}.port);`);
    } else {   // IBPSA has no radiator model: a water volume that gives its heat to the room through a conductance sized at the design mean excess temperature
      const Tm = (sys.supplyT + sys.returnT) / 2, dTm = Math.max(1, Tm - b.ti);
      w(`  ${P}.Fluid.MixingVolumes.MixingVolume rad_${z}(redeclare package Medium = Medium, m_flow_nominal = ${N(b.m)}, V = 0.003, nPorts = 2) "Radiator as a water volume with a heat conductance (IBPSA has no radiator model)";`);
      w(`  Modelica.Thermal.HeatTransfer.Components.ThermalConductor rg_${z}(G = ${N(b.Q / dTm)});`);
      eq.push(`  connect(rad_${z}.heatPort, rg_${z}.port_a);`, `  connect(rg_${z}.port_b, cap_${z}.port);`);
      problems.push({ code: 'ibpsa-radiator', severity: 'info', text: 'IBPSA has no radiator model: zone ' + b.zone + ' uses a water volume and a fixed conductance (no n = 1.3 curve).', zone: b.zone });
    }
    const outPorts = L.radiator ? ['rad_' + z + '.port_a', 'rad_' + z + '.port_b'] : ['rad_' + z + '.ports[1]', 'rad_' + z + '.ports[2]'];
    eq.push(`  connect(supMan.ports[${k}], br_${z}.port_a);`, `  connect(br_${z}.port_b, val_${z}.port_a);`, `  connect(val_${z}.port_b, ${outPorts[0]});`, `  connect(${outPorts[1]}, retMan.ports[${k}]);`);
    eq.push(`  connect(cap_${z}.port, sen_${z}.port);`, `  connect(cap_${z}.port, env_${z}.port_a);`, `  connect(env_${z}.port_b, outdoor.port);`);
    eq.push(`  connect(sen_${z}.T, pid_${z}.u_m);`, `  connect(set_${z}.y, pid_${z}.u_s);`, `  connect(pid_${z}.y, val_${z}.y);`);
  });
  w(`equation`);
  for (const e of eq) w(e);
  w(`  annotation(experiment(StartTime = 0, StopTime = 86400, Interval = 60, Tolerance = 1e-6));`);
  w(`end ${name};`);
  const text = out.join('\n') + '\n';
  const lp = lint(text);
  for (const p of lp) problems.push({ code: 'lint-' + p.code, severity: 'error', text: p.text });
  return { ok: !lp.length, text, problems, map, library: L.id, simulated: false };
}

/** Structure check only (not a Modelica parser): unique names, connect() names declared, ports in range, no NaN. */
export function lint(text) {
  const out = [];
  if (/NaN|Infinity|undefined/.test(text)) out.push({ code: 'number', text: 'a value is not a number' });
  const lines = text.split('\n');
  const decl = new Map();
  for (const ln of lines) {
    const m = /^\s{2}([A-Za-z_][\w.]*)\s+(?:\(\s*)?([A-Za-z_]\w*)\s*(?:\(|;|=)/.exec(ln);
    if (m && !/^(parameter|connect|replaceable|annotation|equation|within|model|end)$/.test(m[1])) {
      const cls = m[1], nm = m[2];
      if (decl.has(nm)) out.push({ code: 'dup', text: 'declared twice: ' + nm });
      const np = /nPorts\s*=\s*(\d+)/.exec(ln);
      decl.set(nm, np ? Number(np[1]) : 0);
    }
    const pm = /^\s{2}parameter Real (\w+)/.exec(ln);
    if (pm) decl.set(pm[1], 0);
  }
  const used = new Map();
  for (const ln of lines) {
    const c = /^\s*connect\((.+),\s*(.+)\);/.exec(ln);
    if (!c) continue;
    for (const side of [c[1], c[2]]) {
      const m = /^([A-Za-z_]\w*)\.(\w+)(?:\[(\d+)\])?/.exec(side.trim());
      if (!m || !decl.has(m[1])) { out.push({ code: 'connect', text: 'connect names no component: ' + side }); continue; }
      if (m[3]) { const n = decl.get(m[1]); if (!n || Number(m[3]) < 1 || Number(m[3]) > n) out.push({ code: 'port', text: 'port out of range: ' + side }); }
      const key = m[1] + '.' + m[2] + (m[3] ? '[' + m[3] + ']' : '');
      used.set(key, (used.get(key) || 0) + 1);
    }
  }
  const model = /^model\s+(\w+)/m.exec(text), end = /^end\s+(\w+);/m.exec(text);
  if (!model || !end || model[1] !== end[1]) out.push({ code: 'blocks', text: 'model and end do not match' });
  return out;
}

// ------------------------------------------------------------------------------------------------ our own quick solver
/** One explicit-Euler run of the same system: room heat capacity, loss conductance, radiator curve n = 1.3, a PI thermostat on each valve. Not OpenModelica. */
export function simulate(sys, { hours = 24, dt = 60, start = null, sample = 900, te = null } = {}) {
  const Te = te ?? sys.te, steps = Math.round(hours * 3600 / dt);
  const Tm0 = (sys.supplyT + sys.returnT) / 2;
  const zs = sys.branches.map((b) => ({ b, T: start ?? b.ti, I: 0, t: [], Q: [], y: [], Tn: [] }));
  const t = [], dTm = sys.supplyT - sys.returnT;
  let heat = 0, peak = 0;
  for (let s = 0; s <= steps; s++) {
    let Qsum = 0;
    for (const z of zs) {
      const b = z.b, e = b.ti - z.T;
      const Kp = 0.5, Ti = 900;
      let y = Kp * (e + z.I / Ti);
      const sat = Math.min(1, Math.max(0, y));
      if (sat === y || (y > 1 && e < 0) || (y < 0 && e > 0)) z.I += e * dt;
      y = sat;
      const nom = (Tm0 - b.ti), Q = nom > 0 ? b.Q * y * (Math.max(0, Tm0 - z.T) / nom) ** EXPONENT : 0;
      z.Q_now = Q; z.y_now = y; Qsum += Q;
      if (s % Math.max(1, Math.round(sample / dt)) === 0) { z.t.push(z.T); z.Q.push(Q); z.y.push(y); }
    }
    if (s % Math.max(1, Math.round(sample / dt)) === 0) t.push(s * dt);
    heat += Qsum * dt / 3.6e6 / sys.effSource; peak = Math.max(peak, Qsum);
    for (const z of zs) z.T += (z.Q_now - z.b.G * (z.T - Te)) * dt / z.b.C;
  }
  return { t, zones: zs.map((z) => ({ id: z.b.zone, name: z.b.name, T: z.t, Q: z.Q, y: z.y, Tend: z.T })), energy: { heat, peak }, solver: 'bimcraft-euler', modelica: false, dTm };
}

// ------------------------------------------------------------------------------------------------ alternatives
/**
 * compare(alternatives, prices) → rows. An alternative = { name, system } (buildSystem's result) plus optional `cop` (a heat pump: yearly energy = heat / COP instead of / efficiency)
 * and `annualHeat` (kWh a year the zones need; the zone sum). prices = { energy (per kWh), sourcePerKw, pipePerM, radiatorPerKw } typed by the person: a price left out leaves that cost blank,
 * the total is only shown when every price it needs was typed.
 */
export function compare(alts, { annualHeat = 0, prices = {} } = {}) {
  const base = alts[0]?.system;
  const rows = alts.map((a) => {
    const s = a.system, kw = s.source.Q / 1000;
    const Tm = (s.supplyT + s.returnT) / 2;
    const ti = s.branches[0]?.ti ?? 21, nom0 = base ? (base.supplyT + base.returnT) / 2 - ti : Tm - ti;
    const sizeFactor = nom0 > 0 && Tm - ti > 0 ? (nom0 / (Tm - ti)) ** EXPONENT : null;   // radiator output per size, relative to the first alternative: > 1 = bigger radiators
    const eff = a.cop ?? s.effSource;
    const yearly = annualHeat / eff;
    const pumpW = s.pump.dp * (s.pump.m / WATER.rho) / 0.3;   // hydraulic power / an assumed overall pump efficiency 0.3: labelled
    const row = { name: a.name, supplyT: s.supplyT, returnT: s.returnT, kw, flow: s.pump.m * 3.6, dpKpa: s.pump.dp / 1000, mainsDn: s.mains.dn, pumpW, sizeFactor, eff, yearly, cost: null, costParts: {} };
    const have = ['energy', 'sourcePerKw', 'pipePerM', 'radiatorPerKw'].every((k) => Number.isFinite(prices[k]));
    if (have) {
      const parts = { energy: yearly * prices.energy, source: kw * prices.sourcePerKw, pipes: s.mains.length * prices.pipePerM, radiators: kw * prices.radiatorPerKw * (sizeFactor ?? 1) };
      row.costParts = parts; row.cost = parts.energy + parts.source + parts.pipes + parts.radiators;
    }
    return row;
  });
  return rows;
}
/**
 * FX.1354: many supply temperatures at once, not just two. make(supplyT, returnT) → the system (buildSystem); every step keeps the first alternative's temperature spread.
 * With a heat pump, cop = the COP at copAt (°C) and copPerK = how much it gains for each degree colder supply (both typed; without cop the source's own efficiency is used).
 * → compare()'s rows, coldest first.
 */
export function sweepSupply(make, { from, to, step = 5, spread, base = null, cop = null, copAt = null, copPerK = 0, annualHeat = 0, prices = {} } = {}) {
  if (!(step >= 1) || !(spread > 0) || !(to >= from)) return [];
  const alts = [];
  for (let s = from; s <= to + 1e-9 && alts.length < 30; s += step) {
    const c = Number(cop) > 0 ? Number(cop) + (Number(copPerK) || 0) * ((Number(copAt) || s) - s) : undefined;
    if (c !== undefined && !(c > 0)) continue;
    alts.push({ name: s + '/' + (s - spread), system: make(s, s - spread), ...(c ? { cop: c } : {}) });
  }
  // radiator size stays relative to the first system (base), so the table's radiator cost means the same as in the two-way table
  return base ? compare([{ name: '', system: base }, ...alts], { annualHeat, prices }).slice(1) : compare(alts, { annualHeat, prices });
}
/** The cheapest alternative by total cost, or null when no row has a cost. */
export function best(rows) {
  const priced = rows.filter((r) => r.cost !== null);
  return priced.length ? priced.reduce((a, b) => (b.cost < a.cost ? b : a)) : null;
}

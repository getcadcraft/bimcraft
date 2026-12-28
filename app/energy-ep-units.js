/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-ep-units.js — the air handling units of a model in the EnergyPlus file (MW.1615). DOM-free. energy-ep.js writes the rooms; this module says
 * which units serve which rooms, writes the air loop of each unit (and the hot and chilled water loops of their water coils) and reads back what a
 * run reports for them. Another part of a unit (a return path of another kind, another sensor) is added here.
 *
 *   readUnitModel(W, api, mid, g)  → { units: [{ key, name, values, terminals: [{ id, lps, room }] }], rooms: [{ id, name }] }   g = gatherRooms(…, keep)
 *   unitsForEnergy(model)          → { units: [{ key, name, sections, flowLps, oaLps, minOaLps, rooms: [{ id, name, lps, share }] }], notes: [{ key, vars }] }
 *   unitsIdf(units, { zones, mode })  → { text, served: Set(room id), zoneText(roomId) }   zones: Map(room id → { zone, supply, node, ret })
 *   unitsFromEso(map)              → Map(UNIT NAME → { fanKwh, returnFanKwh, heatKwh, coolKwh, oaFraction, econHours })   map = parseEso()
 *   unitSizesFromEio(eio)          → Map(UNIT NAME → { heatW, coolW })   the coil sizes of a run
 *
 * Every node of a loop is taken from one table per unit (N below), never typed twice: the engine refuses a file for one wrong name.
 */
import { unitNetwork } from './mep-calc.js';
import { supplyTerminals } from './mep/unit-air.js';
import { sensorLinks } from './mep/room-sensor.js';   // MW.1617
import { readEquipment } from './mep/equipment.js';
import { sectionsOf } from './mep/unit-sections.js';
import { ModelWriter } from './model-write.js';
import { UT } from './energy-units-strings.js';
import { apply4, zupToYup, yupToZup } from './ifc-util.js';

export const OA_DEFAULT_SHARE = 0.2;   // minimum outdoor air of a unit that states none, as a share of its supply airflow (said in the notes)
export const SUPPLY_MIN_C = 12, SUPPLY_MAX_C = 45;
export const HW_SUPPLY_C = 80, CHW_SUPPLY_C = 6.7;

const f = (x, d = 6) => (Number.isFinite(x) ? (Math.round(x * 10 ** d) / 10 ** d).toString() : '0');
const obj = (type, fields) => type + ',\n' + fields.map((v, i) => '  ' + String(v ?? '') + (i === fields.length - 1 ? ';' : ',')).join('\n') + '\n';
const clean = (s) => String(s ?? '').replace(/[,;!\n\r]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- reading the model
/** Is the plan point p (mm, world) over the floor or ceiling of a room (`sp` = gatherRooms' product), from a little below to `up` metres above? */
function over(sp, p, up) {
  const x = p[0] / 1000, y = p[1] / 1000, z = p[2] / 1000, tr = sp.tr;
  if (z < sp.box.lo[2] - 0.3 || z > sp.box.hi[2] + up) return false;
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const ax = tr[i], ay = tr[i + 1], bx = tr[i + 3], by = tr[i + 4], cx = tr[i + 6], cy = tr[i + 7];
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) continue;
    const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
    if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) return true;
  }
  return false;
}

/** MW.1617: how far in front of a sensor's back its room is looked for (mm): the face it sits on, then through half a wall. */
const SENSOR_PROBES = [15, 170, 320, 0];
/**
 * The room sensors and where each is: [{ id, guid, name, unit (the GlobalId of the unit it controls, or ''), room (space id or null) }], by tag.
 * The room is the one whose volume holds the sensor; on a wall between two rooms, the side it faces. rooms: g = gatherRooms(…, keep).
 */
export function readSensors(W, api, mid, g, w = new ModelWriter(W, api, mid)) {
  const all = readEquipment(w).filter((e) => e.kind === 'sensor');
  if (!all.length) return [];
  const links = sensorLinks(w);
  const spaces = g.rooms.map((r) => ({ id: r.id, sp: g.prods.get(r.id) })).filter((x) => x.sp);
  const C = api.GetCoordinationMatrix(mid);
  const inShells = (p) => { const q = apply4(C, ...zupToYup(p[0] / 1000, p[1] / 1000, p[2] / 1000)); return yupToZup(...q).map((v) => v * 1000); };
  return all.map((e) => {
    const M = e.storey ? w.storeyWorld(e.storey) : null, a = M ? Math.atan2(M[1], M[0]) : 0, th = a + e.rot * Math.PI / 180;
    const x = (M ? M[12] : 0) + e.x * Math.cos(a) - e.y * Math.sin(a), y = (M ? M[13] : 0) + e.x * Math.sin(a) + e.y * Math.cos(a), z = (M ? M[14] : 0) + e.z + 40;
    let room = null;
    for (const d of SENSOR_PROBES) {
      const p = inShells([x - Math.sin(th) * d, y + Math.cos(th) * d, z]);
      room = spaces.find((s) => over(s.sp, p, 0))?.id ?? null;
      if (room !== null) break;
    }
    return { id: e.id, guid: e.guid, tag: e.tag, name: sensorName(e), unit: links.get(e.id) || '', room };
  }).sort((p, q) => p.name.localeCompare(q.name, undefined, { numeric: true }) || p.id - q.id);
}
export const unitName = (e) => e.tag || 'AHU ' + String(e.guid).slice(-6);
export const sensorName = (e) => e.tag || UT('mep.eq.kind.sensor') + ' ' + String(e.guid).slice(-6);

export function readUnitModel(W, api, mid, g) {
  const w = new ModelWriter(W, api, mid);
  const rooms = g.rooms.map((r) => ({ id: r.id, name: r.name || String(r.id) }));
  const ahus = readEquipment(w).filter((e) => e.kind === 'ahu');
  if (!ahus.length) return { units: [], rooms };
  const net = unitNetwork(w);
  const spaces = rooms.map((r) => ({ id: r.id, sp: g.prods.get(r.id) })).filter((x) => x.sp);
  // a room holds the terminal; else (a ceiling void) the room it is over
  const roomAt = (p) => (spaces.find((x) => over(x.sp, p, 0.3)) || spaces.find((x) => over(x.sp, p, 1.2)))?.id ?? null;
  // the room shells are where the geometry engine put them (it moves a model near the origin); the ports are in the file's own place
  const C = api.GetCoordinationMatrix(mid);
  const inShells = (p) => { const q = apply4(C, ...zupToYup(p[0] / 1000, p[1] / 1000, p[2] / 1000)); return yupToZup(...q).map((v) => v * 1000); };
  const sensors = readSensors(W, api, mid, g, w);
  const units = ahus.map((e) => ({ key: e.id, guid: e.guid, name: unitName(e), values: e.values, sensors: sensors.filter((s) => s.unit === e.guid),
    terminals: supplyTerminals(net, e.id).map((t) => ({ id: t.owner, lps: t.lps || 0, room: roomAt(inShells(t.at)) })) }));
  return { units, rooms };
}

export function unitsForEnergy(model) {
  const notes = [], roomName = new Map(model.rooms.map((r) => [r.id, r.name]));
  const note = (key, vars) => notes.push({ key, vars });
  // names that are unique in the file (the readers upper-case them) and short enough for the engine
  const used = new Set();
  const units = model.units.map((u) => {
    const base = clean(u.name).slice(0, 30).trim() || 'AHU';
    let name = base;
    for (let i = 2; used.has(name.toUpperCase()); i++) name = base + ' ' + i;
    used.add(name.toUpperCase());
    return { ...u, name };
  });
  // each room goes to the unit with more of its terminal airflow (terminals counted when no airflow is typed)
  const claims = new Map();
  for (const u of units) {
    const by = new Map();
    for (const t of u.terminals) if (t.room !== null && roomName.has(t.room)) { const c = by.get(t.room) || { lps: 0, n: 0 }; c.lps += t.lps; c.n++; by.set(t.room, c); }
    for (const [room, c] of by) { if (!claims.has(room)) claims.set(room, []); claims.get(room).push({ u, ...c }); }
  }
  const owner = new Map();
  for (const [room, list] of claims) {
    list.sort((a, b) => b.lps - a.lps || b.n - a.n || a.u.name.localeCompare(b.u.name));
    owner.set(room, list[0]);
    if (list.length > 1) note('epu.note.shared', { room: roomName.get(room), unit: list[0].u.name });
  }
  const out = [];
  for (const u of units) {
    const mine = model.rooms.filter((r) => owner.get(r.id)?.u === u).map((r) => ({ id: r.id, name: r.name, lps: owner.get(r.id).lps, n: owner.get(r.id).n }));
    const outside = u.terminals.filter((t) => t.room === null).length;
    if (!mine.length) { note('epu.note.noroom', { unit: u.name }); continue; }
    if (outside) note('epu.note.outside', { unit: u.name, n: outside });
    const sections = sectionsOf(u.values);
    if (sections.assumed) note('epu.note.assumed', { unit: u.name });
    const flowLps = Number(u.values.scheduledFlow) > 0 ? Number(u.values.scheduledFlow) : null;
    if (flowLps === null) note('epu.note.noflow', { unit: u.name });
    const sum = mine.reduce((s, r) => s + r.lps, 0), count = mine.reduce((s, r) => s + r.n, 0);
    if (!(sum > 0) || mine.some((r) => !(r.lps > 0))) {
      if (!(sum > 0)) note('epu.note.noshare', { unit: u.name });
    }
    const rooms = mine.map((r) => ({ id: r.id, name: r.name, lps: r.lps, share: sum > 0 && mine.every((x) => x.lps > 0) ? r.lps / sum : r.n / count }));
    let oaLps = null, minOaLps = 0, minOaFraction = null;
    if (sections.outdoor !== 'none') {
      const stated = u.values.outdoorAir;
      if (stated !== undefined && stated !== null && stated !== '') {
        oaLps = Number(stated); minOaLps = oaLps;
        if (flowLps !== null && minOaLps > flowLps) { minOaLps = flowLps; note('epu.note.oaover', { unit: u.name }); }
      } else {
        minOaFraction = OA_DEFAULT_SHARE;   // a share of the supply airflow, so it holds for a sized airflow too
        note('epu.note.nooa', { unit: u.name });
      }
    }
    // MW.1617: the unit is run from its linked sensor's room when it serves it (the first such sensor); else prepareModel takes the largest cooling load
    const sensor = (u.sensors || []).find((s) => rooms.some((r) => r.id === s.room)) || null;
    out.push({ key: u.key, name: u.name, sections, flowLps, oaLps, minOaLps, minOaFraction, rooms, ...(sensor ? { sensor: { id: sensor.id, name: sensor.name, room: sensor.room } } : {}) });
  }
  return { units: out, notes };
}

/**
 * MW.1617: what is wrong between the units and the room sensors, from readUnitModel() and unitsForEnergy():
 * [{ code: 'sensor.notserved' | 'sensor.none' | 'sensor.second', ids: [express ids], vars: { unit, sensor, room } }].
 */
export function sensorFindings(model, found) {
  const out = [], roomName = new Map(model.rooms.map((r) => [r.id, r.name])), served = new Map(found.units.map((u) => [u.key, u]));
  for (const u of model.units) {
    const f = served.get(u.key), mine = u.sensors || [];
    for (const s of mine) if (!f?.rooms.some((r) => r.id === s.room)) out.push({ code: 'sensor.notserved', ids: [s.id, u.key], vars: { unit: u.name, sensor: s.name, room: s.room === null ? '' : roomName.get(s.room) } });
    for (const s of mine.slice(1)) out.push({ code: 'sensor.second', ids: [s.id, u.key], vars: { unit: u.name, sensor: s.name } });
    if (f && f.rooms.length > 1 && !mine.length) out.push({ code: 'sensor.none', ids: [u.key], vars: { unit: u.name, n: f.rooms.length } });
  }
  return out;
}

// ---------------------------------------------------------------- writing
/**
 * The air loops of `units`. zones: Map(room id → { zone, supply, node, ret }) of the rooms written as zones, with the node names the zone uses.
 * Returns the objects of the loops (`text`), the rooms served, the equipment of one served zone (`zoneText`) and, for a year, the outputs asked for.
 */
export function unitsIdf(units, { zones, mode = 'design' }) {
  const list = units.map((u) => ({ ...u, rooms: u.rooms.filter((r) => zones.has(r.id)) })).filter((u) => u.rooms.length);
  const served = new Set(), byRoom = new Map();
  let text = '';
  const water = { hot: [], cold: [] };   // demand branches of the two water loops: { coil type, coil, in, out }
  const out = [];
  const oaNodes = [];
  const ask = [];   // MW.1617: the setpoint hours of the rooms of a unit with no sensor: asked for by a run, not written in the file
  const returns = [];   // MW.1616: the units with a return through a ceiling space, for reading a run
  if (list.length) {
    text += obj('Curve:Biquadratic', ['Unit constant biquadratic', 1, 0, 0, 0, 0, 0, -100, 100, -100, 100, '', '', 'Temperature', 'Temperature', 'Dimensionless']);
    text += obj('Curve:Quadratic', ['Unit constant quadratic', 1, 0, 0, 0, 2, '', '', 'Dimensionless', 'Dimensionless']);
    text += obj('Curve:Quadratic', ['Unit part load', 0.85, 0.15, 0, 0, 1, '', '', 'Dimensionless', 'Dimensionless']);
  }
  const flow = (lps) => (lps === null ? 'autosize' : f(lps / 1000));
  if (list.some((u) => u.minOaFraction !== null)) text += obj('Schedule:Constant', ['Unit outdoor air share', 'Any', f(OA_DEFAULT_SHARE)]);   // i18n-ignore: EnergyPlus input file text
  list.forEach((u) => {
    const P = u.name, S = u.sections, N = (s) => P + ' ' + s;
    const loop = N('air loop');
    const n = {
      in: N('loop inlet node'), retOut: N('return fan outlet node'), mixed: N('mixed air node'), coolOut: N('cooling coil outlet node'), heatOut: N('heating coil outlet node'),
      out: N('loop outlet node'), dIn: N('demand inlet node'), dOut: N('demand outlet node'),
      oaIn: N('outdoor air inlet node'), hxOut: N('recovery outlet node'), relief: N('mixer relief node'), exhaust: N('exhaust node'),
    };
    // the supply branch, in airflow order: [type, name, inlet, outlet]; each takes the node the one before left
    const parts = [];
    let at = n.in;
    const add = (type, name, outNode) => { parts.push([type, name, at, outNode]); at = outNode; };
    if (S.returnFan) add('Fan:SystemModel', N('return fan'), n.retOut);
    const afterReturn = at;
    const hasOa = S.outdoor !== 'none';
    if (hasOa) add('AirLoopHVAC:OutdoorAirSystem', N('outdoor air system'), n.mixed);
    if (S.cooling !== 'none') add(S.cooling === 'dx' ? 'CoilSystem:Cooling:DX' : 'Coil:Cooling:Water', S.cooling === 'dx' ? N('cooling coil system') : N('cooling coil'), n.coolOut);
    if (S.heating !== 'none') add(S.heating === 'water' ? 'Coil:Heating:Water' : S.heating === 'gas' ? 'Coil:Heating:Fuel' : 'Coil:Heating:Electric', N('heating coil'), n.heatOut);
    const fanIn = at;
    add('Fan:SystemModel', N('supply fan'), n.out);

    const controllers = [];
    for (const [type, name, inlet, outlet] of parts) {
      if (name === N('supply fan') || name === N('return fan')) {
        const fan = name === N('supply fan') ? S.supply : S.returnFan;
        text += obj('Fan:SystemModel', [name, 'Always on', inlet, outlet, flow(u.flowLps), 'Discrete', '0', f(fan.pa, 1), '0.9', '1', 'autosize', 'TotalEfficiencyAndPressure', '', '', f(fan.eff, 3)]);
      } else if (type === 'Coil:Cooling:Water') {
        const wIn = N('cooling coil water inlet node'), wOut = N('cooling coil water outlet node');
        text += obj(type, [name, 'Always on', 'autosize', 'autosize', 'autosize', 'autosize', 'autosize', 'autosize', 'autosize', wIn, wOut, inlet, outlet, 'SimpleAnalysis', 'CrossFlow']);
        controllers.push(N('cooling controller'));
        text += obj('Controller:WaterCoil', [N('cooling controller'), 'Temperature', 'Reverse', 'Flow', outlet, wIn, 'autosize', 'autosize', '0']);
        water.cold.push({ type, name, in: wIn, out: wOut });
      } else if (type === 'CoilSystem:Cooling:DX') {
        const coil = N('cooling coil');
        text += obj(type, [name, 'Always on', inlet, outlet, outlet, 'Coil:Cooling:DX:SingleSpeed', coil, 'None', 'Yes', 'No', 'No']);
        text += obj('Coil:Cooling:DX:SingleSpeed', [coil, 'Always on', 'autosize', 'autosize', '3', 'autosize', '', '', inlet, outlet, 'Unit constant biquadratic', 'Unit constant quadratic', 'Unit constant biquadratic', 'Unit constant quadratic', 'Unit part load']);
      } else if (type === 'Coil:Heating:Water') {
        const wIn = N('heating coil water inlet node'), wOut = N('heating coil water outlet node');
        text += obj(type, [name, 'Always on', 'autosize', 'autosize', wIn, wOut, inlet, outlet, 'UFactorTimesAreaAndDesignWaterFlowRate', 'autosize', f(HW_SUPPLY_C), '16', '70', '35', '0.5']);
        controllers.push(N('heating controller'));   // the engine wants them in airflow order: the cooling coil is upstream
        text += obj('Controller:WaterCoil', [N('heating controller'), 'Temperature', 'Normal', 'Flow', outlet, wIn, 'autosize', 'autosize', '0']);
        water.hot.push({ type, name, in: wIn, out: wOut });
      } else if (type === 'Coil:Heating:Electric') {
        text += obj(type, [name, 'Always on', '1', 'autosize', inlet, outlet, outlet]);
      } else if (type === 'Coil:Heating:Fuel') {
        text += obj(type, [name, 'Always on', 'NaturalGas', '0.8', 'autosize', inlet, outlet, outlet]);
      } else {   // the outdoor air system: mixer, controller, heat recovery
        const hr = S.recovery, mixerOa = hr ? n.hxOut : n.oaIn;
        const econ = S.outdoor === 'freetemp' ? 'FixedDryBulb' : S.outdoor === 'freeheat' ? 'DifferentialEnthalpy' : 'NoEconomizer';
        text += obj('AirLoopHVAC:OutdoorAirSystem', [name, N('outdoor air controllers'), N('outdoor air equipment')]);
        text += obj('AirLoopHVAC:ControllerList', [N('outdoor air controllers'), 'Controller:OutdoorAir', N('outdoor air controller')]);
        text += obj('AirLoopHVAC:OutdoorAirSystem:EquipmentList', [N('outdoor air equipment'), ...(hr ? ['HeatExchanger:AirToAir:SensibleAndLatent', N('heat recovery')] : []), 'OutdoorAir:Mixer', N('mixer')]);
        text += obj('OutdoorAir:Mixer', [N('mixer'), outlet, mixerOa, n.relief, inlet]);
        text += obj('Controller:OutdoorAir', [N('outdoor air controller'), n.relief, inlet, outlet, n.oaIn, f(u.minOaLps / 1000), flow(u.flowLps), econ, 'ModulateFlow',
          econ === 'NoEconomizer' ? '' : f(S.highC, 1), '', '', '', '', 'NoLockout', 'FixedMinimum', '', u.minOaFraction === null ? '' : 'Unit outdoor air share']);
        if (hr) {
          const eff = f(hr.eff, 3), lat = hr.kind === 'wheel' ? f(hr.eff, 3) : '0';
          text += obj('HeatExchanger:AirToAir:SensibleAndLatent', [N('heat recovery'), 'Always on', 'autosize', eff, lat, eff, lat, n.oaIn, n.hxOut, n.relief, n.exhaust, '0', 'Yes',
            hr.kind === 'wheel' ? 'Rotary' : 'Plate', 'None', '-23.3', '0.083', '0.012', 'No']);   // held to the mixed air setpoint, not locked out by free cooling (a lockout stops it all winter)
        }
        oaNodes.push(n.oaIn);
      }
    }

    text += obj('Branch', [N('supply branch'), '', ...parts.flat()]);
    text += obj('BranchList', [N('branches'), N('supply branch')]);
    if (controllers.length) text += obj('AirLoopHVAC:ControllerList', [N('coil controllers'), ...controllers.flatMap((c) => ['Controller:WaterCoil', c])]);
    text += obj('AirLoopHVAC', [loop, controllers.length ? N('coil controllers') : '', '', flow(u.flowLps), N('branches'), '', n.in, n.dOut, n.dIn, n.out, '1']);
    text += obj('Sizing:System', [loop, 'Sensible', u.sections.outdoor !== 'none' && u.minOaLps > 0 ? f(u.minOaLps / 1000) : 'autosize', '1', '7', '0.008', '11', '0.008', '12.8', '35', 'NonCoincident', 'No', 'No', '0.0085', '0.008', 'DesignDay', '', '', '', '', 'DesignDay', '', '', '', '', '', 'ZoneSum']);

    // the unit is run from one room: its temperature sets the supply air; the coils and the mixed air follow it
    const control = u.control ?? u.rooms[0].id, cz = zones.get(control);
    text += obj('SetpointManager:SingleZone:Reheat', [N('supply setpoint'), 'Temperature', f(SUPPLY_MIN_C), f(SUPPLY_MAX_C), cz.zone, cz.node, cz.supply, n.out]);
    const follow = [...(hasOa ? [n.mixed] : []), ...(hasOa && S.recovery ? [n.hxOut] : []), ...(S.cooling !== 'none' ? [n.coolOut] : []), ...(S.heating !== 'none' ? [n.heatOut] : [])];
    if (follow.length) {
      text += obj('NodeList', [N('setpoint nodes'), ...follow]);
      text += obj('SetpointManager:MixedAir', [N('mixed air setpoint'), 'Temperature', n.out, fanIn, n.out, N('setpoint nodes')]);
    }

    // the way to the rooms and back
    const zin = u.rooms.map((r, i) => N('room ' + (i + 1) + ' terminal inlet node'));
    text += obj('AirLoopHVAC:SupplyPath', [N('supply path'), n.dIn, 'AirLoopHVAC:ZoneSplitter', N('splitter')]);
    text += obj('AirLoopHVAC:ZoneSplitter', [N('splitter'), n.dIn, ...zin]);
    // MW.1616: rooms with a ceiling-space return go through their ceiling space's return plenum (one a level), the others straight to the mixer
    const above = new Map();
    for (const r of u.rooms) { const z = zones.get(r.id); if (z.plenum) { if (!above.has(z.plenum)) above.set(z.plenum, []); above.get(z.plenum).push(z.ret); } }
    const plenums = [...above].map(([zone, rets], i) => ({ zone, rets, name: N('return plenum ' + (i + 1)), out: N('return plenum ' + (i + 1) + ' outlet node') }));
    text += obj('AirLoopHVAC:ReturnPath', [N('return path'), n.dOut, ...plenums.flatMap((p) => ['AirLoopHVAC:ReturnPlenum', p.name]), 'AirLoopHVAC:ZoneMixer', N('return mixer')]);
    for (const p of plenums) text += obj('AirLoopHVAC:ReturnPlenum', [p.name, p.zone, p.zone + ' node', p.out, '', ...p.rets]);
    text += obj('AirLoopHVAC:ZoneMixer', [N('return mixer'), n.dOut, ...u.rooms.filter((r) => !zones.get(r.id).plenum).map((r) => zones.get(r.id).ret), ...plenums.map((p) => p.out)]);
    if (plenums.length) {
      const through = u.rooms.filter((r) => zones.get(r.id).plenum), total = through.reduce((s, r) => s + r.share, 0) || 1;
      returns.push({ name: P, node: n.dOut, rooms: u.rooms.map((r) => ({ zone: zones.get(r.id).zone, share: r.share })), spaces: plenums.map((p) => p.zone), through: total });
      for (const [key, name] of [[n.dOut, 'System Node Temperature'], ...u.rooms.map((r) => [zones.get(r.id).zone, 'Zone Mean Air Temperature']), ...plenums.map((p) => [p.zone, 'Zone Mean Air Temperature'])]) out.push(obj('Output:Variable', [key, name, 'Hourly']));
    }
    u.rooms.forEach((r, i) => {
      const z = zones.get(r.id), tag = N('room ' + (i + 1));
      served.add(r.id);
      byRoom.set(r.id, obj('ZoneHVAC:EquipmentConnections', [z.zone, tag + ' equipment list', z.supply, '', z.node, z.ret])
        + obj('ZoneHVAC:EquipmentList', [tag + ' equipment list', 'SequentialLoad', 'ZoneHVAC:AirDistributionUnit', tag + ' distribution', '1', '1', '', ''])
        + obj('ZoneHVAC:AirDistributionUnit', [tag + ' distribution', z.supply, 'AirTerminal:SingleDuct:ConstantVolume:NoReheat', tag + ' terminal'])
        + obj('AirTerminal:SingleDuct:ConstantVolume:NoReheat', [tag + ' terminal', 'Always on', zin[i], z.supply, u.flowLps === null ? 'autosize' : f(u.flowLps * r.share / 1000)]));
    });

    // MW.1617: hours each served room is above its cooling and below its heating setpoint (the units run all year, so while the unit runs)
    if (mode === 'year') for (const r of u.rooms) for (const name of SETPOINT_VARS) (u.sensor ? out : ask).push(obj('Output:Variable', [zones.get(r.id).zone, name, 'RunPeriod']));

    if (mode === 'year') {
      const ask = (key, name) => { out.push(obj('Output:Variable', [key, name, 'RunPeriod'])); };
      ask(N('supply fan'), 'Fan Electricity Energy');   // i18n-ignore: EnergyPlus output name
      if (S.returnFan) ask(N('return fan'), 'Fan Electricity Energy');   // i18n-ignore: EnergyPlus output name
      if (S.heating !== 'none') ask(N('heating coil'), 'Heating Coil Heating Energy');   // i18n-ignore: EnergyPlus output name
      if (S.cooling !== 'none') ask(N('cooling coil'), 'Cooling Coil Total Cooling Energy');   // i18n-ignore: EnergyPlus output name
      if (hasOa) ask(loop, 'Air System Outdoor Air Flow Fraction');   // i18n-ignore: EnergyPlus output name
      // hour by hour, to count the hours the dampers were open past the minimum (the engine's status variable only says free cooling was allowed)
      if (S.outdoor === 'freetemp' || S.outdoor === 'freeheat') out.push(obj('Output:Variable', [loop, 'Air System Outdoor Air Flow Fraction', 'Hourly']));   // i18n-ignore: EnergyPlus output name
    }
  });
  if (oaNodes.length) text += obj('OutdoorAir:NodeList', oaNodes);
  if (water.hot.length) text += waterLoop('Hot water', water.hot, { heating: true });   // i18n-ignore: EnergyPlus input file text
  if (water.cold.length) text += waterLoop('Chilled water', water.cold, { heating: false });   // i18n-ignore: EnergyPlus input file text
  text += out.join('');
  return { text, served, returns, setpointAsk: ask.join(''), units: list, zoneText: (id) => byRoom.get(id) || '', plant: water.hot.length > 0 || water.cold.length > 0 };
}

/** One water loop with a pump, a bought (district) source, a bypass on each side and the coils as its demand. */
function waterLoop(name, coils, { heating }) {
  const N = (s) => name + ' ' + s, temp = heating ? HW_SUPPLY_C : CHW_SUPPLY_C;
  const source = heating ? 'DistrictHeating:Water' : 'DistrictCooling';
  const node = (s) => N(s + ' node');
  const sIn = node('supply inlet'), sOut = node('supply outlet'), dIn = node('demand inlet'), dOut = node('demand outlet');
  let t = '';
  const pipe = (p, a, b) => { t += obj('Pipe:Adiabatic', [p, a, b]); return ['Pipe:Adiabatic', p, a, b]; };
  const branch = (b, comp) => { t += obj('Branch', [b, '', ...comp]); };
  // supply side: pump, source and bypass in parallel, outlet pipe
  const pumpOut = node('pump outlet');
  t += obj('Pump:VariableSpeed', [N('pump'), sIn, pumpOut, 'autosize', '179352', 'autosize', '0.9', '0', '0', '1', '0', '0', '0', 'Intermittent']);
  branch(N('supply inlet branch'), ['Pump:VariableSpeed', N('pump'), sIn, pumpOut]);
  t += obj(source, [N('source'), node('source inlet'), node('source outlet'), 'autosize']);
  branch(N('source branch'), [source, N('source'), node('source inlet'), node('source outlet')]);
  branch(N('supply bypass branch'), pipe(N('supply bypass'), node('supply bypass inlet'), node('supply bypass outlet')));
  branch(N('supply outlet branch'), pipe(N('supply outlet pipe'), node('supply outlet pipe inlet'), sOut));
  // demand side: inlet pipe, the coils and a bypass in parallel, outlet pipe
  branch(N('demand inlet branch'), pipe(N('demand inlet pipe'), dIn, node('demand inlet pipe outlet')));
  const coilBranches = coils.map((c) => { const b = c.name + ' water branch'; branch(b, [c.type, c.name, c.in, c.out]); return b; });
  branch(N('demand bypass branch'), pipe(N('demand bypass'), node('demand bypass inlet'), node('demand bypass outlet')));
  branch(N('demand outlet branch'), pipe(N('demand outlet pipe'), node('demand outlet pipe inlet'), dOut));
  const side = (kind, branches) => {
    const all = [N(kind + ' inlet branch'), ...branches, N(kind + ' outlet branch')];
    t += obj('BranchList', [N(kind + ' branches'), ...all]);
    t += obj('Connector:Splitter', [N(kind + ' splitter'), all[0], ...branches]);
    t += obj('Connector:Mixer', [N(kind + ' mixer'), all[all.length - 1], ...branches]);
    t += obj('ConnectorList', [N(kind + ' connectors'), 'Connector:Splitter', N(kind + ' splitter'), 'Connector:Mixer', N(kind + ' mixer')]);
  };
  side('supply', [N('source branch'), N('supply bypass branch')]);
  side('demand', [...coilBranches, N('demand bypass branch')]);
  t += obj('PlantLoop', [N('loop'), 'Water', '', N('operation'), sOut, heating ? '100' : '98', heating ? '0' : '1', 'autosize', '0', 'autocalculate', sIn, sOut, N('supply branches'), N('supply connectors'), dIn, dOut, N('demand branches'), N('demand connectors'), 'SequentialLoad']);
  t += obj('Sizing:Plant', [N('loop'), heating ? 'Heating' : 'Cooling', f(temp, 1), heating ? '11' : '6.7']);
  t += obj('PlantEquipmentList', [N('equipment'), source, N('source')]);
  const op = heating ? 'PlantEquipmentOperation:HeatingLoad' : 'PlantEquipmentOperation:CoolingLoad';
  t += obj(op, [N('load operation'), '0', '1000000000', N('equipment')]);
  t += obj('PlantEquipmentOperationSchemes', [N('operation'), op, N('load operation'), 'Always on']);
  t += obj('Schedule:Constant', [N('temperature'), 'Any', f(temp, 1)]);
  t += obj('SetpointManager:Scheduled', [N('supply setpoint'), 'Temperature', N('temperature'), sOut]);
  return t;
}

// ---------------------------------------------------------------- reading a run
const SETPOINT_VARS = ['Zone Cooling Setpoint Not Met Time', 'Zone Heating Setpoint Not Met Time'];   // i18n-ignore: EnergyPlus output names
/** MW.1617: parseEso() → Map(ZONE NAME → { aboveH, belowH }) hours above the cooling setpoint and below the heating setpoint. */
export function setpointsFromEso(map) {
  const out = new Map();
  for (const [k, v] of map) {
    const m = /^(.*)\|Zone (Cooling|Heating) Setpoint Not Met Time \[[^\]]*\]$/i.exec(k);
    if (!m) continue;
    const zone = m[1].toUpperCase();
    if (!out.has(zone)) out.set(zone, {});
    out.get(zone)[m[2].toLowerCase() === 'cooling' ? 'aboveH' : 'belowH'] = v;
  }
  return out;
}
const UNIT_KEY = /^(.*) (SUPPLY FAN|RETURN FAN|HEATING COIL|COOLING COIL|AIR LOOP)\|(.*) \[[^\]]*\]$/i;
/** The year's figures of each unit, from parseEso(): energies in kWh (the variables are joules), the outdoor air fraction and the hours free cooling was open. */
export function unitsFromEso(map, { open = null } = {}) {   // open = openHoursFromEso(the same text)
  const out = new Map();
  for (const [k, v] of map) {
    const m = UNIT_KEY.exec(k);
    if (!m) continue;
    const name = m[1].toUpperCase(), part = m[2].toUpperCase(), variable = m[3];
    let field = null, value = v / 3.6e6;
    if (/^Fan Electricity Energy$/i.test(variable)) field = part === 'RETURN FAN' ? 'returnFanKwh' : 'fanKwh';
    else if (/^Heating Coil Heating Energy$/i.test(variable)) field = 'heatKwh';
    else if (/^Cooling Coil Total Cooling Energy$/i.test(variable)) field = 'coolKwh';
    else if (/^Air System Outdoor Air Flow Fraction$/i.test(variable)) { field = 'oaFraction'; value = v; }
    if (!field) continue;
    if (!out.has(name)) out.set(name, {});
    out.get(name)[field] = value;
  }
  for (const [name, hours] of open || []) if (out.has(name)) out.get(name).econHours = hours;
  return out;
}
/** Free cooling units: the hours of the run period whose outdoor air fraction is above the lowest of the period. eplusout.eso text → Map(UNIT NAME → hours). */
export function openHoursFromEso(text) {
  const ids = new Map(), values = new Map();
  let data = false;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!data) {
      const m = /^(\d+),\d+,(.*) AIR LOOP,Air System Outdoor Air Flow Fraction \[[^\]]*\] !Hourly/i.exec(line);
      if (m) ids.set(m[1], m[2].toUpperCase());
      if (/^End of Data Dictionary/i.test(line)) data = true;
      continue;
    }
    const x = line.split(',');
    if (x[0] === '1') { values.clear(); continue; }   // a new environment: the design days come first, the weather run last
    const name = ids.get(x[0]);
    if (!name || x.length !== 2) continue;
    if (!values.has(name)) values.set(name, []);
    values.get(name).push(Number(x[1]));
  }
  return new Map([...values].map(([name, v]) => { const least = v.reduce((a, b) => Math.min(a, b), 1); return [name, v.filter((y) => y > least + 0.005).length]; }));
}
/** The coil sizes a run chose (eplusout.eio "Component Sizing Information"): Map(UNIT NAME → { heatW, coolW }). */
export function unitSizesFromEio(eio) {
  const out = new Map();
  for (const line of String(eio || '').split(/\r?\n/)) {
    if (!/^\s*Component Sizing Information,/i.test(line)) continue;
    const x = line.split(',').map((v) => v.trim());
    const [, type, name, what, value] = x;
    const m = /^(.*) (HEATING|COOLING) COIL$/i.exec(name || ''), w = Number(value);
    if (!m || !Number.isFinite(w) || !/(Capacity|Rated Capacity|Total Cooling Capacity).*\[W\]|Capacity \[W\]|Design Coil Load \[W\]/i.test(what || '') || !/Coil/i.test(type)) continue;
    const key = m[1].toUpperCase(), field = m[2].toUpperCase() === 'HEATING' ? 'heatW' : 'coolW';
    if (!out.has(key)) out.set(key, {});
    out.get(key)[field] = w;
  }
  return out;
}

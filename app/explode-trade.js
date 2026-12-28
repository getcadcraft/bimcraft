/* SPDX-License-Identifier: Apache-2.0 */
/**
 * explode-trade.js — the exploded view pulled apart BY TRADE (0.16 MW.1563). DOM-free, no three.js: the Node test runs it.
 *
 *   TRADES                          the six, in the fixed order they are stacked
 *   systemTrade(text)               the trade a system's type / name says ('hvac' | 'plumb' | 'elec' | null)
 *   tradeOf(element)                one trade for every element; element = { cls, typeCls, predefined, loadBearing, roof,
 *                                   system (trade of its system), connected (trade through its ports), parent (trade of the
 *                                   assembly it is a part of) }
 *   readTrades(api, WebIFC, modelID, classOf, keyBase, roofIds) → Map(key → trade) for every element in classOf but spaces
 *   tradeOffsets(boxes, {dir, gap, off}) → Map(trade → [dx, dy, dz]) at slider 100, viewer axes (Y up)
 *
 * Built on lib/clashfix/disciplines.js (disciplineOfIfc), which is not changed: clash checks and the dashboard count as before.
 */
import { disciplineOfIfc } from './clashfix/disciplines.js';

export const TRADES = ['arch', 'struct', 'plumb', 'hvac', 'elec', 'other'];
const FROM_DISCIPLINE = { architecture: 'arch', structure: 'struct', plumbing: 'plumb', mechanical: 'hvac', electrical: 'elec' };

const set = (s) => new Set(s.split(' ').map((c) => 'Ifc' + c));
/** Classes that say their trade whatever system they are in. */
const FIXED = {
  arch: set('Wall WallStandardCase WallElementedCase CurtainWall Door DoorStandardCase Window WindowStandardCase Covering Railing Stair StairFlight Ramp RampFlight Roof Chimney ShadingDevice Furniture FurnishingElement SystemFurnitureElement TransportElement GeographicElement'),
  struct: set('Beam BeamStandardCase Column ColumnStandardCase Member MemberStandardCase Plate PlateStandardCase Footing Pile CaissonFoundation DeepFoundation ReinforcingBar ReinforcingMesh ReinforcingElement Tendon TendonAnchor TendonConduit ElementAssembly Fastener MechanicalFastener DiscreteAccessory BuildingElementComponent Bearing'),
  hvac: set('DuctSegment DuctFitting DuctSilencer AirTerminal AirTerminalBox Damper'),
  elec: set('CableCarrierSegment CableCarrierFitting CableSegment CableFitting LightFixture Lamp Outlet SwitchingDevice ElectricAppliance ElectricDistributionBoard ElectricDistributionPoint ElectricFlowStorageDevice ElectricGenerator ElectricMotor ElectricTimeControl Transformer JunctionBox ProtectiveDevice ProtectiveDeviceTrippingUnit SolarDevice CommunicationsAppliance AudioVisualAppliance MotorConnection Alarm'),
};
/** Classes whose trade is their system's (or their neighbor's); this is what they are with neither. */
const BY_SYSTEM = {
  plumb: 'PipeSegment PipeFitting SanitaryTerminal WasteTerminal StackTerminal Interceptor FireSuppressionTerminal',
  hvac: 'Fan AirToAirHeatRecovery Coil CooledBeam Chiller CoolingTower Humidifier SpaceHeater UnitaryEquipment Boiler HeatExchanger Compressor Condenser Evaporator EvaporativeCooler Burner EngineDrivenEquipment TubeBundle',
  elec: 'Sensor Controller Actuator UnitaryControlElement',
  other: 'Valve Pump Tank Filter FlowTerminal FlowSegment FlowFitting FlowController FlowMovingDevice FlowStorageDevice FlowTreatmentDevice EnergyConversionDevice DistributionElement DistributionFlowElement DistributionControlElement DistributionChamberElement FlowMeter FlowInstrument Chamber BuildingElementProxy VibrationIsolator',
};
const SYSTEM_CLASS = new Map(Object.entries(BY_SYSTEM).flatMap(([t, s]) => s.split(' ').map((c) => ['Ifc' + c, t])));
/** IFC2X3 files often give only a general class; the type object's class says what it is (IfcDuctSegmentType → IfcDuctSegment). */
const GENERAL = set('FlowTerminal FlowSegment FlowFitting FlowController FlowMovingDevice FlowStorageDevice FlowTreatmentDevice EnergyConversionDevice DistributionElement DistributionFlowElement DistributionControlElement BuildingElementProxy');
const SLABS = set('Slab SlabStandardCase SlabElementedCase');

const HVAC_WORDS = /heating|chilled|cooling|condenser ?water|refrig|hvac|air ?condition|ventilat|exhaust|hydronic|(supply|return|outside|outdoor|fresh|extract) ?air|\bduct|\bhhw|\bchw|\bcdw|steam/;
const ELEC_WORDS = /electric|lighting|\bpower\b|\bdata\b|telephone|telecom|communication|signal|fire ?alarm|security|audio|television|\bearthing|lightning|conveying ?cable|cable/;
const PLUMB_WORDS = /water|drain|sewage|sanitary|sewer|waste|storm|rain|\bvent|\bgas\b|oil|compressed|vacuum|sprinkler|fire ?protect|standpipe|plumbing|condensate|fuel|irrigation/;

export function systemTrade(text) {
  const s = String(text || '').toLowerCase().replace(/[_.]/g, ' ').replace(/domestic(cold|hot)water/g, '$& water');
  if (!s.trim()) return null;
  if (HVAC_WORDS.test(s)) return 'hvac';
  if (/fire ?alarm/.test(s)) return 'elec';
  if (PLUMB_WORDS.test(s)) return 'plumb';
  if (ELEC_WORDS.test(s)) return 'elec';
  return null;
}

/** The class an element is judged as. */
export const judgedClass = (cls, typeCls) => (typeCls && GENERAL.has(cls) ? String(typeCls).replace(/Type$/, '') : cls);

export function tradeOf(el = {}) {
  const cls = judgedClass(el.cls, el.typeCls);
  if (el.roof || cls === 'IfcRoof') return 'arch';
  if (SLABS.has(cls)) return el.loadBearing === true || String(el.predefined || '') === 'BASESLAB' ? 'struct' : 'arch';
  if (el.parent) return el.parent;   // a curtain wall's mullion, a stair's stringer, a truss's chord
  for (const t of Object.keys(FIXED)) if (FIXED[t].has(cls)) return t;
  if (el.system) return el.system;
  if (el.connected) return el.connected;
  const d = SYSTEM_CLASS.get(cls);
  if (d && d !== 'other') return d;
  return FROM_DISCIPLINE[disciplineOfIfc(cls)] && !GENERAL.has(cls) ? FROM_DISCIPLINE[disciplineOfIfc(cls)] : 'other';
}

/** Whether a class takes its trade from its system (so a neighbor's system can speak for it). */
export const bySystem = (cls) => SYSTEM_CLASS.has(cls);

const ref = (x) => (x && typeof x === 'object' ? x.value : x);
const txt = (x) => String(ref(x) ?? '').replace(/^\.|\.$/g, '');

/** Every element's trade. `classOf` is ifc-model.js's Map(expressID → class); keys are keyBase + expressID. */
export function readTrades(api, WebIFC, modelID, classOf, keyBase = 0, roofIds = null) {
  const each = (type, fn) => {
    if (!type) return;
    let list;
    try { list = api.GetLineIDsWithType(modelID, type); } catch (e) { return; }   // a schema without the class
    for (let i = 0; i < list.size(); i++) { try { const r = api.GetLine(modelID, list.get(i), false); if (r) fn(r, list.get(i)); } catch (e) { /* unreadable: judged by its class */ } }
  };
  const name = (id) => { try { return String(api.GetNameFromTypeCode(api.GetLineType(modelID, id)) || ''); } catch (e) { return ''; } };
  // systems → members
  const sysText = new Map(), system = new Map();
  const textOfGroup = (gid) => {
    if (!sysText.has(gid)) {
      let t = null;
      try {
        if (/^ifc(distributionsystem|distributioncircuit|system|electricalcircuit|buildingsystem)$/i.test(name(gid))) {
          const g = api.GetLine(modelID, gid, false);
          // the typed value first (IFC4), else the object type, else the name a person or another program gave it
          t = systemTrade(txt(g.PredefinedType)) || systemTrade(txt(g.ObjectType)) || systemTrade(txt(g.Name)) || systemTrade(txt(g.LongName))
            || (/electricalcircuit/i.test(name(gid)) ? 'elec' : null);
        }
      } catch (e) { /* no system */ }
      sysText.set(gid, t);
    }
    return sysText.get(gid);
  };
  each(WebIFC.IFCRELASSIGNSTOGROUP, (r) => {
    const t = textOfGroup(ref(r.RelatingGroup));
    if (t) for (const h of r.RelatedObjects || []) system.set(ref(h), t);
  });
  // type objects
  const typeCls = new Map();
  each(WebIFC.IFCRELDEFINESBYTYPE, (r) => {
    let c = '';
    for (const h of r.RelatedObjects || []) {
      const id = ref(h);
      if (!GENERAL.has(classOf.get(id))) continue;
      if (!c) c = name(ref(r.RelatingType)).replace(/type$/i, '');
      typeCls.set(id, c);
    }
  });
  // GetNameFromTypeCode may give upper case: matched to the camel names the tables use
  const CAMEL = new Map([...SYSTEM_CLASS.keys(), ...Object.values(FIXED).flatMap((s) => [...s])].map((c) => [c.toUpperCase(), c]));
  for (const [id, c] of typeCls) typeCls.set(id, CAMEL.get(c.toUpperCase()) || c);
  // slabs: load bearing, foundation
  const slabs = new Map();
  for (const [id, c] of classOf) if (SLABS.has(c)) {
    let p = '';
    try { p = txt(api.GetLine(modelID, id, false)?.PredefinedType); } catch (e) { /* none */ }
    slabs.set(id, { predefined: p, loadBearing: false });
  }
  if (slabs.size) each(WebIFC.IFCRELDEFINESBYPROPERTIES, (r) => {
    const objs = (r.RelatedObjects || []).map(ref).filter((id) => slabs.has(id));
    if (!objs.length) return;
    const d = api.GetLine(modelID, ref(r.RelatingPropertyDefinition), false);
    for (const h of d?.HasProperties || []) {
      const p = api.GetLine(modelID, ref(h), false);
      if (txt(p?.Name) !== 'LoadBearing') continue;
      const v = ref(p.NominalValue);
      if (v === true || v === 'T' || v === '.T.') for (const id of objs) slabs.get(id).loadBearing = true;
    }
  });
  // assemblies: a part takes the trade of a curtain wall, stair, ramp, railing, roof or framed assembly it belongs to
  const whole = new Map(), parts = new Map();
  each(WebIFC.IFCRELAGGREGATES, (r) => {
    const w = ref(r.RelatingObject), c = classOf.get(w) || CAMEL.get(name(w).toUpperCase());
    let t = null;
    if (c === 'IfcElementAssembly') t = 'struct';
    else if (FIXED.arch.has(c)) t = 'arch';
    if (t) parts.set(w, (parts.get(w) || []).concat((r.RelatedObjects || []).map(ref)));
    if (t) whole.set(w, t);
  });
  const parent = new Map();
  const give = (w, t, depth) => { for (const p of parts.get(w) || []) if (!parent.has(p) && depth < 6) { parent.set(p, t); give(p, t, depth + 1); } };
  for (const [w, t] of whole) give(w, t, 0);
  // ports: who is connected to whom
  const owner = new Map(), near = new Map();
  each(WebIFC.IFCRELCONNECTSPORTTOELEMENT, (r) => owner.set(ref(r.RelatingPort), ref(r.RelatedElement)));
  each(WebIFC.IFCRELNESTS, (r) => { for (const h of r.RelatedObjects || []) if (/^ifcdistributionport$/i.test(name(ref(h)))) owner.set(ref(h), ref(r.RelatingObject)); });
  const link = (a, b) => { if (a !== undefined && b !== undefined && a !== b) { (near.get(a) || near.set(a, []).get(a)).push(b); (near.get(b) || near.set(b, []).get(b)).push(a); } };
  each(WebIFC.IFCRELCONNECTSPORTS, (r) => link(owner.get(ref(r.RelatingPort)), owner.get(ref(r.RelatedPort))));
  // a port's own system speaks for its element
  for (const [port, el] of owner) if (!system.has(el) && system.has(port)) system.set(el, system.get(port));
  // through the ports, nearest first: what has no system takes the trade of what it is connected to
  const connected = new Map(), queue = [];
  for (const id of near.keys()) {
    const own = system.get(id) || (FIXED.hvac.has(classOf.get(id)) ? 'hvac' : FIXED.elec.has(classOf.get(id)) ? 'elec' : classOf.get(id) === 'IfcSanitaryTerminal' ? 'plumb' : null);
    if (own) queue.push([id, own]);
  }
  for (let i = 0; i < queue.length; i++) {
    const [id, t] = queue[i];
    for (const n of near.get(id) || []) if (!system.has(n) && !connected.has(n)) { connected.set(n, t); queue.push([n, t]); }
  }
  const out = new Map();
  for (const [id, cls] of classOf) {
    if (cls === 'IfcSpace') continue;
    const s = slabs.get(id);
    out.set(keyBase + id, tradeOf({ cls, typeCls: typeCls.get(id), predefined: s?.predefined, loadBearing: s?.loadBearing, roof: roofIds?.has(id), system: system.get(id), connected: connected.get(id), parent: parent.get(id) }));
  }
  return out;
}

/**
 * Where each shown trade goes at slider 100: boxes = Map(trade → {min: [x,y,z], max: [x,y,z]}) in place. The first shown trade
 * stays; each next one is put so its box begins one gap beyond the end of the one before it, upward or along the building's
 * longer side. A trade that is switched off, or has nothing, takes no room.
 */
export function tradeOffsets(boxes, { dir = 'up', gap = 3, off = [] } = {}) {
  const out = new Map(), shown = TRADES.filter((t) => boxes.has(t) && !off.includes(t));
  let axis = 1;
  if (dir === 'side') {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const b of boxes.values()) { x0 = Math.min(x0, b.min[0]); x1 = Math.max(x1, b.max[0]); z0 = Math.min(z0, b.min[2]); z1 = Math.max(z1, b.max[2]); }
    axis = x1 - x0 >= z1 - z0 ? 0 : 2;
  }
  let end = null;
  for (const t of shown) {
    const b = boxes.get(t), d = [0, 0, 0];
    if (end !== null) d[axis] = end + gap - b.min[axis];
    end = b.max[axis] + d[axis];
    out.set(t, d);
  }
  return out;
}

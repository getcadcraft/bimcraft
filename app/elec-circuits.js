/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-circuits.js — electrical circuits as objects (0.12 FX.480, /suggest #1991): a circuit belongs to a panel, has a breaker and a cable, and
 * feeds devices; the panel schedule, the load, wire-size and voltage-drop checks are worked out from those objects. No DOM:
 * bin/test-bimcraft.mjs --circuits runs it in Node. The physics is elec-wire.js (read its header for the method).
 *
 * In the file (IFC4 and IFC4X3; IFC2X3 in brackets):
 *   IfcDistributionCircuit .ELECTRICAL. [IfcElectricalCircuit]   one per circuit; Name = its name, LongName = "<panel tag>-<number>"
 *        CadCraft_Circuit: Panel (the board's GlobalId), Number, Poles (1 | 2 | 3), Phase (text, e.g. A, AB, ABC), Volts, BreakerA, Material (cu | al),
 *        Size (the conductor's size label), LengthM (a typed cable length; 0 = worked out from where the devices stand), Breaker, Cable (GlobalIds)
 *   IfcRelAssignsToGroup          the circuit's members: its devices, its breaker and its cable
 *   IfcDistributionSystem .ELECTRICAL. [IfcSystem]   one per panel (CadCraft_PanelSystem: Panel), serving the building; the board is assigned to it and
 *        the panel's circuits are its parts (IfcRelAggregates), as IfcDistributionCircuit asks
 *   IfcProtectiveDevice .CIRCUITBREAKER. [IfcFlowController, ObjectType CIRCUITBREAKER]   a part of the board (IfcRelAggregates), placed on it;
 *        Pset_ElectricalDeviceCommon: RatedCurrent, RatedVoltage, NumberOfPoles
 *   IfcCableSegment .CABLESEGMENT. [IfcFlowSegment, ObjectType CABLESEGMENT]   in the board's level, no shape (a cable's route is not drawn);
 *        Pset_CableSegmentTypeConductorSegment: CrossSectionalArea (m²), Material; Pset_CableSegmentTypeCableSegment: NumberOfCores, RatedVoltage;
 *        Qto_CableSegmentBaseQuantities: Length
 *   IfcDistributionPort × 2 + IfcRelConnectsPorts   the breaker's outgoing port joined to the cable's incoming one
 *   each device keeps CadCraft_Electrical.Circuit = the circuit's number, so the device schedule and older files read the same
 *   the project's CadCraft_ElectricalSettings: MaxDropPct, ConductorTempC, LoadFactor, PowerFactor, ResistanceFactor, ReactanceMohmPerM, Sizes
 *        (metric | awg), AmpacityName, Ampacity (the person's own table as text; see elec-wire.js parseAmpacity)
 *
 *   readCircuits(w) → [{ id, guid, name, number, panel, poles, phases (1 | 3), phase, volts, breakerA, material, size, lengthM, breaker, cable, devices: [guid] }]
 *   readElecSettings(w) → { maxDropPct, tempC, loadFactor, pf, factor, xMohmPerM, sizes, ampacityName, ampacityText }   · setElecSettings(ch) → op
 *   addCircuit(spec) · changeCircuit(guid, ch) · removeCircuits(guids) · assignDevices(circuitGuid | null, deviceGuids) · circuitsFromLabels(panelGuid, opts) → ops
 *   cableRoute(w, circuit, devs, opts) → { lengthM, taps: [{ guid, atM, amps }], typed }
 *   checkCircuits(w, { units }) → { circuits: [row], unassigned: [device], problems, proposals: [{ guid, size }], settings, notes }
 *   panelSchedule(w, panelGuid, { units, t }) → { panel, head, rows, total, phases: { A, B, C } (watts), keys: [circuit guid per row] }
 *   scheduleCsv(schedule) → text
 *   MW.498 the cable makeup: CadCraft_Circuit gains Makeup (name or empty), Sets, Kind (cable | conduit), PhaseCount, NeutralSize/Material, EarthSize/Material (only once a
 *        circuit has one; a file from before reads as one set, phase conductors from the poles, no neutral or earth of its own). The project's list is
 *        CadCraft_ElectricalMakeups.Makeups (JSON text). The cable gets NumberOfCores = conductors per set × sets, CadCraft_Conductor_Phase | Neutral | Earth, CadCraft_CableMakeup.
 *   readMakeups(w) · cleanMakeup(m) · setMakeups(list, { renames }) → op · setMakeup(circuitGuids, name | '') → op (one change) · makeupShort(m) · circuitMakeup(c) · coreCount(m)
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { t as tr } from './i18n.js';
import { isMetric } from './display-units.js';   // MW.269: an inch project's panel schedule gives cable lengths in feet
import { readDevices, isBoard, voltsOf, cmpTag, ELEC_PSET } from './res-elec.js';
import { MATERIALS, sizeArea, sizeLabel, resistancePerM, current, voltageDrop, chainDrop, parseAmpacity, pickSize } from './elec-wire.js';

export const CIRCUIT_PSET = 'CadCraft_Circuit';
export const PANEL_SYS_PSET = 'CadCraft_PanelSystem';
export const SETTINGS_PSET = 'CadCraft_ElectricalSettings';
export const MAKEUP_PSET = 'CadCraft_ElectricalMakeups';   // MW.498: the project's list of cable makeups (one text property, JSON)
export const SETTINGS_DEFAULTS = { maxDropPct: 3, tempC: 75, loadFactor: 1, pf: 1, factor: 1, xMohmPerM: 0, sizes: 'metric', ampacityName: '', ampacityText: '',
  // the space around a panel (elec-panel-space.js), mm; commonly published figures, typed over by the person
  workDepth: 914, workWidthMin: 762, workHeight: 1981, dedicatedAbove: 1829, panelSpaces: true };
/** Figure key → [property, lowest, highest] in mm; a value outside them reads as the default and is refused when typed. */
export const SPACE_FIGURES = { workDepth: ['WorkDepth', 300, 5000], workWidthMin: ['WorkWidthMin', 300, 3000], workHeight: ['WorkHeight', 1000, 4000], dedicatedAbove: ['DedicatedAbove', 100, 6000] };
const fail = (key, params) => { throw Object.assign(new Error(key), { key, params }); };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const list = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const circuitClass = (w) => (w.v4 ? 'IFCDISTRIBUTIONCIRCUIT' : 'IFCELECTRICALCIRCUIT');
const project = (w) => list(w, 'IFCPROJECT')[0];
const round = (v, d = 6) => { const k = 10 ** d; return Math.round(v * k) / k; };
/** A breaker or a cable of ours by its GlobalId (model-write.js byGuid does not look in these classes). */
function partByGuid(w, guid, kind) {
  if (!guid) return null;
  for (const cls of kind === 'breaker' ? ['IFCPROTECTIVEDEVICE', 'IFCFLOWCONTROLLER'] : ['IFCCABLESEGMENT', 'IFCFLOWSEGMENT']) for (const id of list(w, cls)) if (w.guidOf(id) === guid) return id;
  return null;
}

// ------------------------------------------------------------------------------------------------------------ reading
export function readElecSettings(w) {
  const pj = project(w);
  const ps = (pj !== undefined && w.readPset(pj, SETTINGS_PSET)) || {};
  const pos = (v, d) => (num(v, 0) > 0 ? num(v) : d);
  const spaces = {};
  for (const [k, [name, lo, hi]] of Object.entries(SPACE_FIGURES)) { const v = Math.round(Number(ps[name]) * w.unitMm * 1e6) / 1e6; spaces[k] = v >= lo - 1e-6 && v <= hi + 1e-6 ? v : SETTINGS_DEFAULTS[k]; }
  return { ...spaces, panelSpaces: !(ps.PanelSpaces === false || String(ps.PanelSpaces).toLowerCase() === 'false' || ps.PanelSpaces === 'F'), maxDropPct: pos(ps.MaxDropPct, SETTINGS_DEFAULTS.maxDropPct), tempC: Number.isFinite(Number(ps.ConductorTempC)) && ps.ConductorTempC !== null && ps.ConductorTempC !== undefined ? Number(ps.ConductorTempC) : SETTINGS_DEFAULTS.tempC,
    loadFactor: Math.min(1, pos(ps.LoadFactor, 1)), pf: Math.min(1, pos(ps.PowerFactor, 1)), factor: pos(ps.ResistanceFactor, 1), xMohmPerM: Math.max(0, num(ps.ReactanceMohmPerM, 0)),
    sizes: ps.Sizes === 'awg' ? 'awg' : 'metric', ampacityName: String(ps.AmpacityName || '').trim(), ampacityText: String(ps.Ampacity || '') };
}
// ------------------------------------------------------------------------------------------------------------ cable makeups (MW.498)
const KINDS = ['cable', 'conduit'];
const isNum = (v) => Number.isFinite(Number(v));
/** One conductor { size, material } | null (none): a label kept as typed in its own notation (never converted), the metal cu | al. */
function cleanCond(c, what, name) {
  if (!c || c === 'none' || (typeof c === 'object' && !String(c.size ?? '').trim())) return null;
  const size = String(c.size).trim();
  if (!sizeLabel(size)) fail('elc.err.size');
  const material = c.material === undefined || c.material === '' ? 'cu' : c.material;
  if (!MATERIALS[material]) fail('elc.err.material');
  return { size: sizeLabel(size), material };
}
/** A makeup checked and tidied: { name, kind, sets, phase: { count, size, material }, neutral | null, earth | null }. */
export function cleanMakeup(m) {
  const name = String(m?.name ?? '').trim().slice(0, 80);
  if (!name) fail('elc.err.mk.name');
  const kind = m.kind === undefined ? 'cable' : m.kind;
  if (!KINDS.includes(kind)) fail('elc.err.mk.kind', { name });
  const sets = m.sets === undefined ? 1 : Number(m.sets);
  if (!Number.isInteger(sets) || sets < 1 || sets > 20) fail('elc.err.mk.sets', { name });
  const count = Number(m.phase?.count);
  if (!Number.isInteger(count) || count < 1 || count > 3) fail('elc.err.mk.count', { name });
  const phase = cleanCond(m.phase, 'phase', name);
  if (!phase) fail('elc.err.mk.phase', { name });
  return { name, kind, sets, phase: { count, ...phase }, neutral: cleanCond(m.neutral), earth: cleanCond(m.earth) };
}
/** The project's makeups, in the order kept. A damaged entry is skipped. */
export function readMakeups(w) {
  const pj = project(w), ps = pj !== undefined ? w.readPset(pj, MAKEUP_PSET) : null;
  if (!ps || !String(ps.Makeups || '').trim()) return [];
  let raw = [];
  try { raw = JSON.parse(String(ps.Makeups)); } catch (e) { return []; }
  const out = [];
  for (const m of Array.isArray(raw) ? raw : []) { try { const c = cleanMakeup(m); if (!out.some((x) => x.name === c.name)) out.push(c); } catch (e) { /* skipped */ } }
  return out;
}
/** What a circuit carries, as one makeup-shaped object (its own values, or the named makeup's, which were copied in when it was set). */
export const circuitMakeup = (c) => ({ name: c.makeup || '', kind: c.kind, sets: c.sets, phase: { count: c.phaseCount, size: c.size, material: c.material }, neutral: c.neutral, earth: c.earth });
/** Conductors in all: per set × sets. */
export const coreCount = (m) => (m.phase.count + (m.neutral ? 1 : 0) + (m.earth ? 1 : 0)) * m.sets;
/**
 * The short form for the wire column, in the notation the sizes were typed in:
 * "3 × 4 mm² + N + PE Cu", "2 sets 3 × 4/0 AWG + N + G Al". A conductor of another size or metal than the phase says so.
 */
export function makeupShort(m, t = tr) {
  const metric = (s) => /^[\d.]+$/.test(s), sz = (s) => (metric(s) ? s + ' mm²' : /awg|kcmil/i.test(s) ? s : s + ' AWG');
  const awg = !metric(m.phase.size), mat = (x) => (x === 'al' ? 'Al' : 'Cu');
  const same = [m.neutral, m.earth].every((x) => !x || x.material === m.phase.material);
  const one = (label, c) => (c ? ' + ' + label + (c.size !== m.phase.size ? ' ' + sz(c.size) : '') + (same ? '' : ' ' + mat(c.material)) : '');
  return (m.sets > 1 ? t('elc.mk.short.sets', { n: m.sets }) + ' ' : '') + m.phase.count + ' × ' + sz(m.phase.size) + (same ? '' : ' ' + mat(m.phase.material)) + one('N', m.neutral) + one(awg ? 'G' : 'PE', m.earth) + (same ? ' ' + mat(m.phase.material) : '');
}
/** group id → the ids assigned to it. */
function members(w) {
  const m = new Map();
  for (const rid of list(w, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false), g = r?.RelatingGroup?.value;
    if (g === undefined) continue;
    if (!m.has(g)) m.set(g, []);
    for (const h of r.RelatedObjects || []) m.get(g).push(h.value);
  }
  return m;
}
export function readCircuits(w, devs = null) {
  const out = [], mem = members(w);
  const D = devs || readDevices(w), byId = new Map(D.map((d) => [d.id, d]));
  for (const id of list(w, circuitClass(w))) {
    const ps = w.readPset(id, CIRCUIT_PSET);
    if (!ps) continue;   // ours only: another program's circuits are left alone
    const l = w.api.GetLine(w.mid, id, false);
    const poles = [1, 2, 3].includes(num(ps.Poles)) ? num(ps.Poles) : 1;
    // MW.498: a file from before has no Sets: one set, the phase conductors from the poles, the size and metal it had, no neutral or earth of its own
    const detail = ps.Sets !== undefined && ps.Sets !== null, material = MATERIALS[ps.Material] ? ps.Material : 'cu';
    const cond = (k) => (detail && String(ps[k + 'Size'] || '').trim() && sizeLabel(ps[k + 'Size']) ? { size: sizeLabel(ps[k + 'Size']), material: MATERIALS[ps[k + 'Material']] ? ps[k + 'Material'] : material } : null);
    out.push({ id, guid: val(l.GlobalId), name: String(val(l.Name) || ''), number: String(ps.Number ?? ''), panel: String(ps.Panel || ''), poles, phases: poles === 3 ? 3 : 1, phase: String(ps.Phase || ''),
      detail, makeup: detail ? String(ps.Makeup || '').trim() : '', sets: detail && num(ps.Sets) >= 1 ? Math.round(num(ps.Sets)) : 1, kind: KINDS.includes(ps.Kind) ? ps.Kind : 'cable',
      phaseCount: detail && [1, 2, 3].includes(num(ps.PhaseCount)) ? num(ps.PhaseCount) : poles, neutral: cond('Neutral'), earth: cond('Earth'),
      standby: ps.Standby === true || /^(\.?T\.?|true)$/i.test(String(ps.Standby)), standbySet: ps.Standby !== undefined && ps.Standby !== null, standbyKind: String(ps.StandbyKind || '').trim(),   // MW.1299
      volts: num(ps.Volts), breakerA: num(ps.BreakerA), material, size: String(ps.Size || ''), lengthM: Math.max(0, num(ps.LengthM)),
      breaker: String(ps.Breaker || ''), cable: String(ps.Cable || ''), devices: (mem.get(id) || []).map((x) => byId.get(x)).filter(Boolean).sort((a, b) => cmpTag(a.tag, b.tag)).map((d) => d.guid) });
  }
  return out.sort((a, b) => a.panel.localeCompare(b.panel) || cmpTag(a.number, b.number));
}

// ------------------------------------------------------------------------------------------------------------ the cable's route
/** A device's point in the building's own millimetres (its level's plan point lifted to its mounting height). */
function devicePoint(w, d, cache) {
  if (!cache.has(d.storey)) cache.set(d.storey, d.storey ? w.storeyWorld(d.storey) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const M = cache.get(d.storey), p = [d.at[0], d.at[1], d.height || 0];
  return [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
}
/** Cables run square to the building, not as the crow flies: |dx| + |dy| + |dz|, mm. */
const runLen = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
/**
 * Where the circuit's cable goes: from the panel to the nearest device, then on to the nearest one not yet fed, and so on (one cable, each device
 * tapping it where it stands). A typed length replaces the worked-out one; the whole load is then taken at its far end.
 * opts.amps(device) → the device's current.
 */
export function cableRoute(w, c, devs, opts = {}) {
  const byGuid = new Map(devs.map((d) => [d.guid, d])), cache = new Map();
  const mine = c.devices.map((g) => byGuid.get(g)).filter(Boolean), panel = byGuid.get(c.panel);
  const amps = opts.amps || (() => 0);
  if (c.lengthM > 0) return { lengthM: c.lengthM, typed: true, taps: [{ guid: '', atM: c.lengthM, amps: mine.reduce((s, d) => s + amps(d), 0) }] };
  if (!panel || !mine.length) return { lengthM: 0, typed: false, taps: [] };
  let at = devicePoint(w, panel, cache), run = 0;
  const left = mine.map((d) => ({ d, p: devicePoint(w, d, cache) })), taps = [];
  while (left.length) {
    let bi = 0, bd = Infinity;
    left.forEach((x, i) => { const L = runLen(at, x.p); if (L < bd) { bd = L; bi = i; } });
    const [x] = left.splice(bi, 1);
    run += bd; at = x.p;
    taps.push({ guid: x.d.guid, atM: run / 1000, amps: amps(x.d) });
  }
  return { lengthM: run / 1000, typed: false, taps };
}

// ------------------------------------------------------------------------------------------------------------ writing
function relAppend(w, cls, parentKey, listKey, parent, kids, makeArgs) {
  for (const rid of list(w, cls)) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (r?.[parentKey]?.value === parent) { const l = w.touch(rid); l[listKey] = [...(l[listKey] || []), ...kids.map((k) => w.H(k))]; w.write(l); return rid; }
  }
  return w.make(cls, w.guid(), w.ownerHistory(), null, null, ...makeArgs(kids.map((k) => w.H(k)), w.H(parent)));
}
const aggregate = (w, parent, kids) => relAppend(w, 'IFCRELAGGREGATES', 'RelatingObject', 'RelatedObjects', parent, kids, (K, P) => [P, K]);
/** Into a group. IFC4 lets a group have several assignments (each write its own line); IFC2X3 one, extended. */
function assign(w, group, kids) {
  if (!kids.length) return;
  if (!w.v4) { relAppend(w, 'IFCRELASSIGNSTOGROUP', 'RelatingGroup', 'RelatedObjects', group, kids, (K, G) => [K, null, G]); return; }
  w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, kids.map((k) => w.H(k)), null, w.H(group));
}
/** Take these ids out of every circuit of ours they are in (the assignment goes when nothing is left in it). */
function unassign(w, kids, circuits) {
  const gone = new Set(kids), ours = new Set(circuits.map((c) => c.id));
  for (const rid of list(w, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (!ours.has(r?.RelatingGroup?.value) || !(r.RelatedObjects || []).some((h) => gone.has(h.value))) continue;
    const keep = r.RelatedObjects.filter((h) => !gone.has(h.value));
    w.touch(rid);
    if (keep.length) { r.RelatedObjects = keep; w.write(r); } else deleteLine(w.api, w.mid, rid);
  }
}
/** The panel's own system: found by the board's GlobalId, else made (serving the building, the board assigned to it). */
function panelSystem(w, panel) {
  const cls = w.v4 ? 'IFCDISTRIBUTIONSYSTEM' : 'IFCSYSTEM';
  for (const x of list(w, cls)) if (w.readPset(x, PANEL_SYS_PSET)?.Panel === panel.guid) return x;
  const name = w.L(tr('elc.ifc.panelsystem', { tag: panel.tag }));
  const id = w.v4 ? w.make(cls, w.guid(), w.ownerHistory(), name, null, null, null, 'ELECTRICAL') : w.make(cls, w.guid(), w.ownerHistory(), name, null, w.L('ELECTRICAL'));
  w.upsertPset(id, PANEL_SYS_PSET, [['Panel', 'IFCIDENTIFIER', panel.guid]]);
  const b = list(w, 'IFCBUILDING')[0];
  if (b !== undefined) w.make('IFCRELSERVICESBUILDINGS', w.guid(), w.ownerHistory(), null, null, w.H(id), [w.H(b)]);
  assign(w, id, [panel.id]);
  return id;
}
function port(w, owner, name, flow) {
  const pid = w.v4 ? w.make('IFCDISTRIBUTIONPORT', w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, flow, 'CABLE', 'ELECTRICAL')
    : w.make('IFCDISTRIBUTIONPORT', w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, flow);
  if (w.v4) w.make('IFCRELNESTS', w.guid(), w.ownerHistory(), null, null, w.H(owner), [w.H(pid)]);
  else w.make('IFCRELCONNECTSPORTTOELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(pid), w.H(owner));
  return pid;
}
const longName = (panel, number) => (panel?.tag ? panel.tag + '-' : '') + number;
/** What a circuit's breaker and cable say, written again from the circuit as it is now. */
function writeParts(w, c, devs, units) {
  const volts = c.volts || defaultVolts(c, devs, units);
  const b = partByGuid(w, c.breaker, 'breaker'), k = partByGuid(w, c.cable, 'cable');
  if (b) w.upsertPset(b, 'Pset_ElectricalDeviceCommon', [['RatedCurrent', 'IFCELECTRICCURRENTMEASURE', round(c.breakerA, 3)], ['RatedVoltage', 'IFCELECTRICVOLTAGEMEASURE', round(volts, 3)], ['NumberOfPoles', 'IFCINTEGER', c.poles]]);
  if (k) {
    const mm2 = sizeArea(c.size);
    if (mm2) w.upsertPset(k, 'Pset_CableSegmentTypeConductorSegment', [['CrossSectionalArea', 'IFCAREAMEASURE', round(mm2 * 1e-6, 9)], ['Material', 'IFCLABEL', MATERIALS[c.material].ifc]]);
    w.upsertPset(k, 'Pset_CableSegmentTypeCableSegment', [['NumberOfCores', 'IFCINTEGER', c.detail ? coreCount(circuitMakeup(c)) : c.poles === 3 ? 4 : c.poles === 2 ? 3 : 2], ['RatedVoltage', 'IFCELECTRICVOLTAGEMEASURE', round(volts, 3)]]);
    if (c.detail) {   // MW.498: one record per conductor kind (Count is per set), and the kind of cable
      const rec = (kind, n, x) => w.upsertPset(k, 'CadCraft_Conductor_' + kind, [['Count', 'IFCINTEGER', x ? n : 0], ['Size', 'IFCLABEL', x ? x.size : ''], ['CrossSectionalArea', 'IFCAREAMEASURE', x ? round((sizeArea(x.size) || 0) * 1e-6, 9) : 0], ['Material', 'IFCLABEL', x ? MATERIALS[x.material].ifc : '']]);
      rec('Phase', c.phaseCount, { size: c.size, material: c.material }); rec('Neutral', 1, c.neutral); rec('Earth', 1, c.earth);
      w.upsertPset(k, 'CadCraft_CableMakeup', [['Name', 'IFCLABEL', c.makeup], ['Kind', 'IFCLABEL', c.kind], ['Sets', 'IFCINTEGER', c.sets]]);
    }
    const route = cableRoute(w, c, devs);
    w.upsertQto(k, 'Qto_CableSegmentBaseQuantities', [['Length', 'length', round(route.lengthM * 1000, 1)]]);
  }
}
function defaultVolts(c, devs, units) {
  const byGuid = new Map(devs.map((d) => [d.guid, d]));
  let v = 0;
  for (const g of c.devices) { const d = byGuid.get(g); if (d) v = Math.max(v, voltsOf(d.kind, units)); }
  if (c.poles === 3) v = Math.max(v, voltsOf('socket.3ph', units));
  else if (c.poles === 2) v = Math.max(v, voltsOf('cooker', units));
  return v || voltsOf('socket', units);
}
const setLabels = (w, devs, number) => { for (const d of devs) if (d.circuit !== number) w.upsertPset(d.id, ELEC_PSET, [['Circuit', 'IFCLABEL', number]]); };
function cleanSpec(s) {
  const out = {};
  if (s.name !== undefined) out.name = String(s.name).trim().slice(0, 80);
  if (s.number !== undefined) out.number = String(s.number).trim().slice(0, 20);
  if (s.poles !== undefined) { if (![1, 2, 3].includes(Number(s.poles))) fail('elc.err.poles'); out.poles = Number(s.poles); }
  if (s.phase !== undefined) { const p = String(s.phase).toUpperCase().replace(/[^ABC]/g, ''); out.phase = [...new Set(p)].sort().join(''); }
  if (s.volts !== undefined) { if (!(Number(s.volts) >= 0 && Number(s.volts) <= 100000)) fail('elc.err.volts'); out.volts = Number(s.volts); }
  if (s.breakerA !== undefined) { if (!(Number(s.breakerA) >= 0 && Number(s.breakerA) <= 10000)) fail('elc.err.breaker'); out.breakerA = Number(s.breakerA); }
  if (s.material !== undefined) { if (!MATERIALS[s.material]) fail('elc.err.material'); out.material = s.material; }
  if (s.size !== undefined) { const z = String(s.size).trim(); if (z && !sizeLabel(z)) fail('elc.err.size'); out.size = z ? sizeLabel(z) : ''; }
  if (s.lengthM !== undefined) { if (!(Number(s.lengthM) >= 0 && Number(s.lengthM) <= 100000)) fail('elc.err.length'); out.lengthM = Number(s.lengthM); }
  if (s.standby !== undefined) out.standby = !!s.standby;   // MW.1299
  if (s.standbyKind !== undefined) out.standbyKind = String(s.standbyKind).trim().slice(0, 60);
  // MW.498: the makeup by name ('' = own values), or the own values
  if (s.makeup !== undefined) out.makeup = String(s.makeup).trim();
  if (s.sets !== undefined) { if (!Number.isInteger(Number(s.sets)) || Number(s.sets) < 1 || Number(s.sets) > 20) fail('elc.err.mk.sets', { name: '' }); out.sets = Number(s.sets); }
  if (s.kind !== undefined) { if (!KINDS.includes(s.kind)) fail('elc.err.mk.kind', { name: '' }); out.kind = s.kind; }
  if (s.phaseCount !== undefined) { if (![1, 2, 3].includes(Number(s.phaseCount))) fail('elc.err.mk.count', { name: '' }); out.phaseCount = Number(s.phaseCount); }
  for (const k of ['neutral', 'earth']) {
    const K = k[0].toUpperCase() + k.slice(1);
    if (s[k + 'Size'] !== undefined) { const z = String(s[k + 'Size']).trim(); if (z && !sizeLabel(z)) fail('elc.err.size'); out[k + 'Size'] = z ? sizeLabel(z) : ''; }
    if (s[k + 'Material'] !== undefined) { if (!MATERIALS[s[k + 'Material']]) fail('elc.err.material'); out[k + 'Material'] = s[k + 'Material']; }
  }
  return out;
}
const psetRows = (c) => [['Panel', 'IFCIDENTIFIER', c.panel], ['Number', 'IFCLABEL', c.number], ['Poles', 'IFCINTEGER', c.poles], ['Phase', 'IFCLABEL', c.phase], ['Volts', 'IFCREAL', round(c.volts, 3)], ['BreakerA', 'IFCREAL', round(c.breakerA, 3)],
  ['Material', 'IFCLABEL', c.material], ['Size', 'IFCLABEL', c.size], ['LengthM', 'IFCREAL', round(c.lengthM, 3)], ['Breaker', 'IFCIDENTIFIER', c.breaker], ['Cable', 'IFCIDENTIFIER', c.cable],
  // MW.1299: only once set, so a file from before is written as it was
  ...(c.standby || c.standbySet ? [['Standby', 'IFCBOOLEAN', !!c.standby]] : []), ...(c.standbyKind || c.standbyKindSet ? [['StandbyKind', 'IFCLABEL', c.standbyKind || '']] : []),
  ...(c.detail ? [['Makeup', 'IFCLABEL', c.makeup || ''], ['Sets', 'IFCINTEGER', c.sets], ['Kind', 'IFCLABEL', c.kind], ['PhaseCount', 'IFCINTEGER', c.phaseCount],
    ['NeutralSize', 'IFCLABEL', c.neutral?.size || ''], ['NeutralMaterial', 'IFCLABEL', c.neutral?.material || ''], ['EarthSize', 'IFCLABEL', c.earth?.size || ''], ['EarthMaterial', 'IFCLABEL', c.earth?.material || '']] : [])];

/** One circuit written inside a running writer. fixed = { guid, breaker, cable } keeps a redo the same objects. */
function addIn(w, spec, fixed, units) {
  const devs = readDevices(w), have = readCircuits(w, devs);
  const panel = devs.find((d) => d.guid === spec.panel);
  if (!panel || !isBoard(panel.kind)) fail('elc.err.panel');
  const s = cleanSpec(spec);
  let number = s.number;
  if (!number) { let n = 1; while (have.some((c) => c.panel === panel.guid && c.number === String(n))) n++; number = String(n); }
  if (have.some((c) => c.panel === panel.guid && c.number === number)) fail('elc.err.number');
  const feed = [...new Set(spec.devices || [])].map((g) => devs.find((d) => d.guid === g));
  if (feed.some((d) => !d || isBoard(d.kind))) fail('elc.err.device');
  const c = { guid: fixed.guid ||= val(w.guid()), name: s.name || tr('elc.name.default', { n: number }), number, panel: panel.guid, poles: s.poles || 1, phase: s.phase || '', volts: s.volts || 0, breakerA: s.breakerA || 0,
    material: s.material || 'cu', size: s.size || '', lengthM: s.lengthM || 0, breaker: fixed.breaker ||= val(w.guid()), cable: fixed.cable ||= val(w.guid()), devices: feed.map((d) => d.guid) };
  c.phases = c.poles === 3 ? 3 : 1;
  Object.assign(c, { detail: false, makeup: '', sets: 1, kind: 'cable', phaseCount: c.poles, neutral: null, earth: null });
  const ln = longName(panel, number);
  const id = w.v4 ? w.make('IFCDISTRIBUTIONCIRCUIT', c.guid, w.ownerHistory(), w.L(c.name), null, null, w.L(ln), 'ELECTRICAL') : w.make('IFCELECTRICALCIRCUIT', c.guid, w.ownerHistory(), w.L(c.name), w.X(ln), w.L('ELECTRICAL'));
  w.noteGuid(c.guid, id);
  aggregate(w, panelSystem(w, panel), [id]);
  // the breaker: a part of the board, placed on it
  const pl = w.api.GetLine(w.mid, panel.id, false), st = panel.storey ? w.api.GetLine(w.mid, panel.storey, false) : null;
  const bName = w.L(tr('elc.ifc.breaker', { name: ln })), kName = w.L(tr('elc.ifc.cable', { name: ln }));
  const bLp = pl?.ObjectPlacement ? w.H(w.placeAt(pl.ObjectPlacement.value, 0, 0, 0, 0)) : null;
  const bid = w.v4 ? w.make('IFCPROTECTIVEDEVICE', c.breaker, w.ownerHistory(), bName, null, null, bLp, null, w.T('IFCIDENTIFIER', ln), 'CIRCUITBREAKER')
    : w.make('IFCFLOWCONTROLLER', c.breaker, w.ownerHistory(), bName, null, w.L('CIRCUITBREAKER'), bLp, null, w.T('IFCIDENTIFIER', ln));
  w.noteGuid(c.breaker, bid);
  aggregate(w, panel.id, [bid]);
  // the cable: in the board's level; its route is not drawn, so it has no shape
  const kLp = st?.ObjectPlacement ? w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)) : null;
  const kid = w.v4 ? w.make('IFCCABLESEGMENT', c.cable, w.ownerHistory(), kName, null, null, kLp, null, w.T('IFCIDENTIFIER', ln), 'CABLESEGMENT')
    : w.make('IFCFLOWSEGMENT', c.cable, w.ownerHistory(), kName, null, w.L('CABLESEGMENT'), kLp, null, w.T('IFCIDENTIFIER', ln));
  w.noteGuid(c.cable, kid);
  if (panel.storey) w.contain(kid, panel.storey);
  const out = port(w, bid, 'Load', 'SOURCE'), inn = port(w, kid, 'Line', 'SINK');   // i18n-ignore: IFC port names
  w.make('IFCRELCONNECTSPORTS', w.guid(), w.ownerHistory(), null, null, w.H(inn), w.H(out), null);
  w.upsertPset(id, CIRCUIT_PSET, psetRows(c));
  if (feed.length) unassign(w, feed.map((d) => d.id), have);
  assign(w, id, [bid, kid, ...feed.map((d) => d.id)]);
  setLabels(w, feed, number);
  writeParts(w, c, devs, units);
  return { id, guid: c.guid };
}
export function addCircuit(spec, { units = 'mm' } = {}) {
  const fixed = { guid: spec.guid || null };
  return op((w) => { const r = addIn(w, spec, fixed, units); return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]), guid: r.guid }; });
}
const MK_OWN = ['sets', 'kind', 'phaseCount', 'neutralSize', 'neutralMaterial', 'earthSize', 'earthMaterial'];
/** The circuit as it is after the change: a named makeup's values copied in, or own values; a phase conductor changed by hand is own values too. */
function withMakeup(w, c, s) {
  const nx = { ...c, ...s };
  for (const k of ['neutral', 'earth']) {
    if (s[k + 'Size'] === undefined && s[k + 'Material'] === undefined) continue;
    const size = s[k + 'Size'] !== undefined ? s[k + 'Size'] : c[k]?.size || '';
    nx[k] = size ? { size, material: s[k + 'Material'] || c[k]?.material || nx.material } : null;
  }
  if (s.makeup) {
    const m = readMakeups(w).find((x) => x.name === s.makeup);
    if (!m) fail('elc.err.mk.gone', { name: s.makeup });
    Object.assign(nx, { detail: true, makeup: m.name, kind: m.kind, sets: m.sets, phaseCount: m.phase.count, size: m.phase.size, material: m.phase.material, neutral: m.neutral, earth: m.earth });
  } else if (s.makeup === '' || MK_OWN.some((k) => s[k] !== undefined)) { nx.makeup = ''; nx.detail = true; }   // own values
  else if (s.size !== undefined || s.material !== undefined) nx.makeup = '';   // the phase conductor changed by hand: no longer the makeup's
  if (nx.detail) {
    if (!(s.makeup || s.phaseCount !== undefined) && s.poles !== undefined && nx.phaseCount < nx.poles && !c.makeup) nx.phaseCount = nx.poles;   // own values follow the poles up
    if (nx.phaseCount < nx.poles) fail('elc.err.mk.phases', { name: c.name, makeup: nx.makeup || tr('elc.mk.own'), count: nx.phaseCount, poles: nx.poles });
  }
  return nx;
}
function changeIn(w, guid, ch, units, devs, all) {
    const c = all.find((x) => x.guid === guid);
    if (!c) fail('elc.err.gone');
    const s = cleanSpec(ch), nx = withMakeup(w, c, s);
    nx.standbyKindSet = !!c.standbyKind;   // MW.1299: a cleared text is written as empty
    if (s.number !== undefined) {
      if (!s.number) fail('elc.err.number');
      if (all.some((x) => x.guid !== guid && x.panel === c.panel && x.number === s.number)) fail('elc.err.number');
    }
    nx.phases = nx.poles === 3 ? 3 : 1;
    const panel = devs.find((d) => d.guid === c.panel);
    if (s.name !== undefined || s.number !== undefined) {
      const l = w.touch(c.id);
      if (s.name) l.Name = w.L(s.name);
      if (s.number !== undefined) { if (w.v4) l.LongName = w.L(longName(panel, nx.number)); else l.Description = w.X(longName(panel, nx.number)); }
      w.write(l);
    }
    w.upsertPset(c.id, CIRCUIT_PSET, psetRows(nx));
    if (s.number !== undefined) setLabels(w, devs.filter((d) => c.devices.includes(d.guid)), nx.number);
    writeParts(w, nx, devs, units);
    return { id: c.id, ids: [c.id] };
}
export function changeCircuit(guid, ch, { units = 'mm' } = {}) {
  return op((w) => { const devs = readDevices(w); return changeIn(w, guid, ch, units, devs, readCircuits(w, devs)); });
}
/** One makeup (by name; '' = own values) put on every one of these circuits: one change, so one undo step. */
export function setMakeup(guids, name, { units = 'mm' } = {}) {
  return op((w) => {
    if (!guids.length) fail('elc.err.gone');
    const ids = [];
    for (const g of new Set(guids)) { const devs = readDevices(w); ids.push(...changeIn(w, g, { makeup: name }, units, devs, readCircuits(w, devs)).ids); }
    return { id: ids[0], ids };
  });
}
/**
 * The project's list of makeups, written whole. opts.renames = { oldName: newName } keeps the circuits on a makeup that was renamed.
 * A makeup that circuits use cannot be dropped (the circuits are named); one that is changed is written again to the circuits that use it.
 */
export function setMakeups(listIn, { renames = {}, units = 'mm' } = {}) {
  return op((w) => {
    const pj = project(w);
    if (pj === undefined) fail('elc.err.noproject');
    const next = [];
    for (const m of listIn) { const c = cleanMakeup(m); if (next.some((x) => x.name === c.name)) fail('elc.err.mk.dup', { name: c.name }); next.push(c); }
    const devs = readDevices(w), all = readCircuits(w, devs);
    const to = (n) => renames[n] || n;
    const dropped = [...new Set(all.map((c) => c.makeup).filter(Boolean))].filter((n) => !next.some((m) => m.name === to(n)));
    if (dropped.length) fail('elc.err.mk.inuse', { name: dropped[0], circuits: all.filter((c) => dropped.includes(c.makeup)).map((c) => c.name).join(', ') });
    w.upsertPset(pj, MAKEUP_PSET, [['Makeups', 'IFCTEXT', next.length ? JSON.stringify(next) : ' ']]);
    const ids = [];
    for (const c of all.filter((x) => x.makeup)) {
      const m = next.find((x) => x.name === to(c.makeup));
      const d2 = readDevices(w); ids.push(...changeIn(w, c.guid, { makeup: m.name }, units, d2, readCircuits(w, d2)).ids);
    }
    return { id: null, ids };
  });
}
/** Devices into a circuit (out of any other one), or out of every circuit when circuitGuid is null. */
export function assignDevices(circuitGuid, deviceGuids, { units = 'mm' } = {}) {
  return op((w) => {
    const devs = readDevices(w), all = readCircuits(w, devs);
    const c = circuitGuid ? all.find((x) => x.guid === circuitGuid) : null;
    if (circuitGuid && !c) fail('elc.err.gone');
    const feed = [...new Set(deviceGuids)].map((g) => devs.find((d) => d.guid === g));
    if (feed.some((d) => !d || isBoard(d.kind))) fail('elc.err.device');
    unassign(w, feed.map((d) => d.id), all);
    if (c) assign(w, c.id, feed.map((d) => d.id));
    setLabels(w, feed, c ? c.number : '');
    const after = readCircuits(w, readDevices(w));
    for (const x of after) if (x.guid === circuitGuid || all.find((y) => y.guid === x.guid)?.devices.some((g) => deviceGuids.includes(g))) writeParts(w, x, devs, units);   // the cables that got longer or shorter
    return { id: c?.id ?? null, ids: c ? [c.id] : [] };
  });
}
export function removeCircuits(guids) {
  return op((w) => {
    const devs = readDevices(w), all = readCircuits(w, devs), gone = all.filter((c) => guids.includes(c.guid));
    if (gone.length !== new Set(guids).size) fail('elc.err.gone');
    for (const c of gone) {
      setLabels(w, devs.filter((d) => c.devices.includes(d.guid)), '');
      const parts = [partByGuid(w, c.breaker, 'breaker'), partByGuid(w, c.cable, 'cable')].filter(Boolean), ports = [];
      for (const cls of ['IFCRELNESTS', 'IFCRELCONNECTSPORTTOELEMENT']) for (const rid of list(w, cls)) {
        const r = w.api.GetLine(w.mid, rid, false);
        if (cls === 'IFCRELNESTS' && parts.includes(r?.RelatingObject?.value)) ports.push(...(r.RelatedObjects || []).map((h) => h.value));
        if (cls !== 'IFCRELNESTS' && parts.includes(r?.RelatedElement?.value) && r.RelatingPort) ports.push(r.RelatingPort.value);
      }
      w.dropProduct([...ports, ...parts, c.id]);
    }
    return { id: null, ids: [] };
  });
}
/** Every circuit label the devices carry that is not a circuit yet becomes one on this panel, feeding the devices that carry it. One change. */
export function circuitsFromLabels(panelGuid, { units = 'mm' } = {}) {
  const fixed = new Map();
  return op((w) => {
    const devs = readDevices(w), all = readCircuits(w, devs), inOne = new Set(all.flatMap((c) => c.devices));
    const panel = devs.find((d) => d.guid === panelGuid);
    if (!panel || !isBoard(panel.kind)) fail('elc.err.panel');
    const by = new Map();
    for (const d of devs) { if (isBoard(d.kind) || !d.circuit || inOne.has(d.guid)) continue; if (!by.has(d.circuit)) by.set(d.circuit, []); by.get(d.circuit).push(d); }
    const made = new Map(), idl = [];
    for (const label of [...by.keys()].sort(cmpTag)) {
      if (all.some((c) => c.panel === panel.guid && c.number === label)) continue;   // that number is taken on this panel: left as a label
      if (!fixed.has(label)) fixed.set(label, {});
      const feed = by.get(label), three = feed.some((d) => d.kind === 'socket.3ph');
      const r = addIn(w, { panel: panel.guid, number: label, devices: feed.map((d) => d.guid), poles: three ? 3 : 1 }, fixed.get(label), units);
      made.set(r.guid, r.id); idl.push(r.id);
    }
    if (!idl.length) fail('elc.err.nolabels');
    return { id: idl[0], ids: idl, made };
  });
}
export function setElecSettings(ch) {
  return op((w) => {
    const pj = project(w);
    if (pj === undefined) fail('elc.err.noproject');
    const rows = [];
    const real = (k, name, lo, hi) => { if (ch[k] === undefined) return; const v = Number(ch[k]); if (!(v >= lo && v <= hi)) fail('elc.err.setting'); rows.push([name, 'IFCREAL', round(v, 6)]); };
    real('maxDropPct', 'MaxDropPct', 0.1, 50); real('tempC', 'ConductorTempC', -50, 250); real('loadFactor', 'LoadFactor', 0.1, 1); real('pf', 'PowerFactor', 0.1, 1);
    real('factor', 'ResistanceFactor', 0.5, 3); real('xMohmPerM', 'ReactanceMohmPerM', 0, 10);
    if (ch.sizes !== undefined) rows.push(['Sizes', 'IFCLABEL', ch.sizes === 'awg' ? 'awg' : 'metric']);
    if (ch.ampacityText !== undefined) {
      const text = String(ch.ampacityText).slice(0, 20000);
      if (text.trim() && !parseAmpacity(text).ok) fail('elc.err.ampacity');
      rows.push(['Ampacity', 'IFCTEXT', text.trim() ? text : ' ']);
    }
    if (ch.ampacityName !== undefined) rows.push(['AmpacityName', 'IFCLABEL', String(ch.ampacityName).trim().slice(0, 120) || ' ']);
    for (const [k, [name, lo, hi]] of Object.entries(SPACE_FIGURES)) {
      if (ch[k] === undefined) continue;
      const v = Number(ch[k]);
      if (!(v >= lo - 1e-6 && v <= hi + 1e-6)) fail('elc.err.setting');
      rows.push([name, 'IFCLENGTHMEASURE', round(w.u(v))]);
    }
    if (ch.panelSpaces !== undefined) rows.push(['PanelSpaces', 'IFCBOOLEAN', !!ch.panelSpaces]);
    if (rows.length) w.upsertPset(pj, SETTINGS_PSET, rows);
    return { id: null, ids: [] };
  });
}

// ------------------------------------------------------------------------------------------------------------ checks
const problem = (code, severity, text, c, extra = {}) => ({ code, severity, text, about: c ? [{ id: c.guid, label: c.name }] : [], ...extra });
/**
 * Every circuit worked out: load, current, the cable's length and the voltage at its last device, the breaker against the load, the conductor
 * against the breaker (only with the person's capacity table), and the size that would pass.
 */
export function checkCircuits(w, { units = 'mm', t = tr } = {}) {
  const S = readElecSettings(w), devs = readDevices(w), circuits = readCircuits(w, devs), byGuid = new Map(devs.map((d) => [d.guid, d]));
  const amp = S.ampacityText.trim() ? parseAmpacity(S.ampacityText) : { ok: false, rows: new Map(), errors: [] };
  const table = amp.ok ? amp.rows : null;
  const rows = [], problems = [], proposals = [], notes = [];
  if (!table) notes.push({ key: 'elc.note.noampacity' });
  if (S.factor === 1) notes.push({ key: 'elc.note.nominal' });
  const inOne = new Set();
  for (const c of circuits) {
    const mine = c.devices.map((g) => byGuid.get(g)).filter(Boolean), panel = byGuid.get(c.panel);
    mine.forEach((d) => inOne.add(d.guid));
    const volts = c.volts || defaultVolts(c, devs, units), watts = mine.reduce((s, d) => s + (d.load || 0), 0);
    const amps = current({ watts, volts, phases: c.phases, pf: S.pf });
    const route = cableRoute(w, c, devs, { amps: (d) => current({ watts: d.load || 0, volts, phases: c.phases, pf: S.pf }) });
    const mm2 = sizeArea(c.size), xPerM = S.xMohmPerM / 1000;
    let dropV = null, dropPct = null;
    if (mm2 && route.lengthM > 0) {
      const rPerM = resistancePerM(c.material, mm2, S.tempC, S.factor) / c.sets;   // MW.498: sets in parallel share the current
      dropV = route.typed ? voltageDrop({ amps, lengthM: route.lengthM, phases: c.phases, rPerM, xPerM, pf: S.pf }) : chainDrop({ taps: route.taps, phases: c.phases, rPerM, xPerM, pf: S.pf });
      dropPct = dropV / volts * 100;
    }
    const capacity1 = table && c.size ? table.get(sizeLabel(c.size)) ?? null : null, capacity = capacity1 === null ? null : capacity1 * c.sets;   // each set carries its own: a code may ask for a reduction
    const row = { guid: c.guid, name: c.name, number: c.number, panel: c.panel, panelTag: panel?.tag || '', poles: c.poles, phase: c.phase, volts, watts, amps, breakerA: c.breakerA, material: c.material, size: c.size,
      lengthM: route.lengthM, lengthTyped: route.typed, dropV, dropPct, capacity, sets: c.sets, kind: c.kind, makeup: c.makeup, detail: c.detail, phaseCount: c.phaseCount, neutral: c.neutral, earth: c.earth,
      wire: c.detail && c.size ? makeupShort(circuitMakeup(c), t) : c.size ? c.size + ' ' + (c.material === 'al' ? 'Al' : 'Cu') : '', devices: mine.map((d) => ({ guid: d.guid, tag: d.tag, kind: d.kind, load_w: d.load })), status: 'ok', issues: [] };
    const flag = (code, sev, text, extra) => { row.issues.push(code); if (sev === 'error') row.status = 'fail'; else if (sev === 'warning' && row.status === 'ok') row.status = 'warn'; problems.push(problem(code, sev, text, c, extra)); };
    const f1 = (v) => String(Math.round(v * 10) / 10), f2 = (v) => String(Math.round(v * 100) / 100);
    if (!panel) flag('elec.nopanel', 'error', t('elc.p.nopanel', { name: c.name }));
    if (!mine.length) flag('elec.empty', 'info', t('elc.p.empty', { name: c.name }));
    if (!(c.breakerA > 0)) flag('elec.nobreaker', 'warning', t('elc.p.nobreaker', { name: c.name }));
    else if (amps > c.breakerA * S.loadFactor + 1e-9) flag('elec.overload', 'error', t('elc.p.overload', { name: c.name, amps: f1(amps), breaker: f1(c.breakerA), pct: Math.round(S.loadFactor * 100) }), { req: c.breakerA * S.loadFactor, found: amps });
    if (!mm2) flag('elec.nosize', 'warning', t('elc.p.nosize', { name: c.name }));
    if (c.sets > 1) flag('elec.sets', 'info', t('elc.p.sets', { name: c.name, n: c.sets }));
    for (const [k, cd] of [['neutral', c.neutral], ['earth', c.earth]]) if (cd && mm2 && sizeArea(cd.size) < mm2 - 1e-9) flag('elec.' + k + 'small', 'info', t('elc.p.' + k + 'small', { name: c.name, size: cd.size, phase: c.size }));
    if (dropPct !== null && dropPct > S.maxDropPct + 1e-9) flag('elec.drop', 'error', t('elc.p.drop', { name: c.name, pct: f2(dropPct), max: f2(S.maxDropPct), size: c.size }), { req: S.maxDropPct, found: dropPct });
    if (table && mm2 && c.breakerA > 0) {
      if (capacity === null) flag('elec.nocapacity', 'warning', t('elc.p.nocapacity', { name: c.name, size: c.size }));
      else if (capacity + 1e-9 < c.breakerA) flag('elec.ampacity', 'error', t('elc.p.ampacity', { name: c.name, size: c.size, cap: f1(capacity), breaker: f1(c.breakerA) }), { req: c.breakerA, found: capacity });
    }
    // the size that passes: the drop limit, and the breaker's rating when there is a capacity table
    // (a circuit with no size yet gets a proposal only when there is a capacity table: voltage drop alone would offer a wire far too thin to carry the breaker's current)
    if (mine.length && route.lengthM > 0 && (row.issues.includes('elec.drop') || row.issues.includes('elec.ampacity') || (table && row.issues.includes('elec.nosize')))) {
      const pick = pickSize({ amps: amps / c.sets, minAmps: c.breakerA / c.sets, ...(route.typed ? { lengthM: route.lengthM } : { taps: route.taps.map((x) => ({ ...x, amps: x.amps / c.sets })) }), volts, phases: c.phases, material: c.material, tempC: S.tempC, factor: S.factor, xPerM, pf: S.pf,
        maxDropPct: S.maxDropPct, system: S.sizes, ampacity: table });
      if (pick && pick.size !== sizeLabel(c.size) && (!mm2 || pick.mm2 > mm2)) { row.needs = pick.size; proposals.push({ guid: c.guid, size: pick.size, dropPct: pick.dropPct, ampacityChecked: pick.ampacityChecked }); }
    }
    rows.push(row);
  }
  const unassigned = devs.filter((d) => !isBoard(d.kind) && (d.load || 0) > 0 && !inOne.has(d.guid));
  if (unassigned.length) problems.push({ code: 'elec.unassigned', severity: 'warning', text: t('elc.p.unassigned', { n: unassigned.length }), about: unassigned.slice(0, 10).map((d) => ({ id: d.guid, label: d.tag })) });
  return { circuits: rows, unassigned: unassigned.map((d) => ({ guid: d.guid, tag: d.tag, kind: d.kind, load_w: d.load, label: d.circuit })), problems, proposals, settings: { ...S, ampacityRows: table ? table.size : 0, ampacityErrors: amp.errors }, notes };
}
/** The sizes a check proposed, applied in one change. */
export function applySizes(proposals, { units = 'mm' } = {}) {
  const ops = proposals.map((p) => changeCircuit(p.guid, { size: p.size }, { units }));
  return (ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: mergeJournals(r.journal, r2.journal) } : r2; } return r; };
}
function mergeJournals(a, b) {
  if (!a) return b; if (!b) return a;
  const before = new Map(a.before);
  for (const [k, v] of b.before) if (!before.has(k) && !a.created.includes(k)) before.set(k, v);
  return { ...b, created: [...a.created, ...b.created], before };
}

/** A panel's schedule, from its circuits. */
export function panelSchedule(w, panelGuid, { units = 'mm', t = tr, check = null } = {}) {
  const feet = !isMetric(units);
  const r = check || checkCircuits(w, { units, t });
  const mine = r.circuits.filter((c) => c.panel === panelGuid);
  const f1 = (v) => (Number.isFinite(v) ? (Math.round(v * 10) / 10).toFixed(1) : ''), f2 = (v) => (Number.isFinite(v) ? (Math.round(v * 100) / 100).toFixed(2) : '');
  const phases = { A: 0, B: 0, C: 0 };
  for (const c of mine) { const ph = (c.phase || (c.poles === 3 ? 'ABC' : '')).split('').filter((p) => phases[p] !== undefined); for (const p of ph) phases[p] += c.watts / ph.length; }
  const rows = mine.map((c) => [c.number, c.name, c.breakerA ? f1(c.breakerA).replace(/\.0$/, '') : '', String(c.poles), c.phase, String(Math.round(c.volts)), String(c.devices.length), String(Math.round(c.watts)), f1(c.amps),
    c.wire, c.lengthM ? f1(feet ? c.lengthM / 0.3048 : c.lengthM) : '', f2(c.dropPct), t('elc.status.' + c.status)]);
  const watts = mine.reduce((s, c) => s + c.watts, 0);
  // MW.498: the CSV also gets the sets, each conductor's size and the kind (the pane and the Calculations report keep their columns)
  const xhead = ['sets', 'phasesize', 'neutralsize', 'earthsize', 'kind'].map((k) => t('elc.sch.' + k)), xrow = (c) => [String(c.sets), c.size, c.neutral?.size || '', c.earth?.size || '', t('elc.mk.kind.' + c.kind)];
  const head = ['number', 'name', 'breaker', 'poles', 'phase', 'volts', 'devices', 'load', 'amps', 'wire', 'length', 'drop', 'status'].map((k) => t('elc.sch.' + k + (k === 'length' && feet ? '.ft' : '')));
  return { panel: { guid: panelGuid, tag: mine[0]?.panelTag || '' }, head, rows, keys: mine.map((c) => c.guid), total: [t('model.sch.total'), String(mine.length), '', '', '', '', String(mine.reduce((s, c) => s + c.devices.length, 0)), String(Math.round(watts)), '', '', '', '', ''],
    phases: { A: Math.round(phases.A), B: Math.round(phases.B), C: Math.round(phases.C) }, extra: { head: xhead, rows: mine.map(xrow), total: xhead.map(() => '') } };
}
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const scheduleCsv = (sch) => [sch.head.concat(sch.extra?.head || []), ...sch.rows.map((r, i) => r.concat(sch.extra?.rows[i] || [])), sch.total.concat(sch.extra?.total || [])].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

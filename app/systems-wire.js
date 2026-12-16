/* SPDX-License-Identifier: Apache-2.0 */
/**
 * systems-wire.js — MW.499 lane 2 (the reader): plain input rows for systems-tree.js from the open model. No DOM.
 *   readSystemsInput(w, { lengthOf? }) → { systems, runs, fittings, served, loose }   (shape: see systems-tree.js)
 * It reuses what the schedules read (mep-model.js runSchedules / readRuns, mep/ports.js readPorts): the lengths are the Pipes and
 * Ducts schedules' own numbers (model units → mm → `lengthOf(mm)`, default: mm), nothing is counted a second time.
 *   systems   the model's IfcSystem / IfcDistributionSystem groups that carry our CadCraft_MepSystem set (Key "pipe:cw"), named as
 *             the file says; a key no group holds yet (runs written by an older build) still gets a row, named by its label.
 *             Groups another program made are not read here (nothing to merge, nothing to guess).
 *   source    equipment ports of the system that give (flow SOURCE); served = equipment whose ports only take (SINK)
 *   runs      one row per size of a system (schedule rows), with the part ids; `open` = a run end whose port is joined to nothing (the run named by its line, else its tag)
 *   served    also a fixture placed from a family whose connector is joined to a run (a basin on its drain and supply)
 *   loose     pipe and duct parts that belong to no run and no system group (a segment another program or a script left alone)
 */
import { ids, val } from './ifc-util.js';
import { readRuns, runSchedules, systemLabel, readFixturePorts } from './mep-model.js';
import { readPorts } from './mep/ports.js';
import { readCircuits, cableRoute } from './elec-circuits.js';
import { readDevices, isBoard } from './res-elec.js';

const SYS_PSET = 'CadCraft_MepSystem';
const LOOSE_CLASSES = ['IFCPIPESEGMENT', 'IFCPIPEFITTING', 'IFCDUCTSEGMENT', 'IFCDUCTFITTING', 'IFCVALVE'];
const line = (w, id) => { try { return w.api.GetLine(w.mid, id, false); } catch (e) { return null; } };
const nameOf = (w, id) => { const l = line(w, id); return String(val(l?.Name) ?? '') || '#' + id; };

export function readSystemsInput(w, opts = {}) {
  const lengthOf = opts.lengthOf || ((mm) => mm);
  const byKey = new Map();
  const add = (kind, system, rec = {}) => {
    const key = kind + ':' + system;
    if (!byKey.has(key)) byKey.set(key, { id: rec.id ?? key, kind, key, name: rec.name || systemLabel(kind, system), color: rec.color || null, source: [], ids: [] });
    return byKey.get(key);
  };
  // the groups the file holds
  for (const cls of ['IFCDISTRIBUTIONSYSTEM', 'IFCSYSTEM']) {
    let list = []; try { list = ids(w.api, w.mid, cls); } catch (e) { list = []; }
    for (const id of list) {
      const ps = w.readPset(id, SYS_PSET); if (!ps || !ps.Key) continue;
      const [kind, ...rest] = String(ps.Key).split(':');
      if (kind !== 'pipe' && kind !== 'duct') continue;
      const S = add(kind, rest.join(':'), { id, name: nameOf(w, id), color: ps.Color ? String(ps.Color) : null });
      S.groupId = id;
    }
  }
  // what is assigned to each group
  const held = new Map();
  try {
    for (const rid of ids(w.api, w.mid, 'IFCRELASSIGNSTOGROUP')) {
      const r = line(w, rid), g = r?.RelatingGroup?.value; if (!g) continue;
      if (!held.has(g)) held.set(g, []);
      for (const h of r.RelatedObjects || []) held.get(g).push(h.value);
    }
  } catch (e) { /* none */ }
  const runs = [], fittings = [], served = [], loose = [];
  const sysOfRow = (kind, system) => byKey.get(kind + ':' + system) || add(kind, system);
  const S = runSchedules(w);
  for (const r of S.pipes) { const s = sysOfRow('pipe', r.system); runs.push({ id: null, system: s.id, size: r.label, length: lengthOf(r.length), ids: r.ids.slice() }); }
  for (const r of S.ducts) { const s = sysOfRow('duct', r.system); runs.push({ id: null, system: s.id, size: r.label, length: lengthOf(r.length), ids: r.ids.slice() }); }
  for (const f of S.fittings) { const s = sysOfRow(f.kind, f.system); fittings.push({ system: s.id, what: f.name || f.what, valve: !!f.valve, n: f.ids.length, ids: f.ids.slice() }); }
  // open ends: a run end where one of the run's own ports is joined to nothing (named by the run's line, else its tag); they go to the
  // first size row of the run's system. An end on a fixture, on equipment, on another run or in a tee has no such port.
  const portList = readPorts(w), portById = new Map(portList.map((p) => [p.id, p]));
  const free = portList.filter((p) => p.role === 'run' && !p.connectedTo && p.at);
  for (const r of readRuns(w)) {
    const s = sysOfRow(r.kind, r.system);
    const open = [r.points[0], r.points[r.points.length - 1]].map((q, i) => (free.some((p) => p.run === r.guid && Math.hypot(p.at[0] - q[0], p.at[1] - q[1], (p.at[2] || 0) - q[2]) < 1) ? i : null)).filter((i) => i !== null);
    if (!open.length) continue;
    const hit = runs.find((x) => x.system === s.id && x.ids.some((i) => r.parts.includes(i)));
    if (hit) { hit.open = hit.open || []; for (const i of open) hit.open.push({ id: r.id, name: (r.line || nameOf(w, r.id)) + (i ? ' (end)' : ' (start)') }); }
  }
  // equipment ports: source and served
  const seen = new Set();
  const equip = new Map();   // owner|system → { src, snk }
  for (const p of portList) {
    if (p.role !== 'equipment' || !p.kind || !p.system || !p.owner) continue;
    const k = p.owner + '|' + p.kind + ':' + p.system;
    if (!equip.has(k)) equip.set(k, { owner: p.owner, kind: p.kind, system: p.system, src: false, snk: false });
    const e = equip.get(k);
    if (p.flow === 'SOURCE' || p.flow === 'SOURCEANDSINK') e.src = true; else if (p.flow === 'SINK') e.snk = true;
  }
  for (const e of equip.values()) {
    const s = sysOfRow(e.kind, e.system);
    if (seen.has(s.id + '|' + e.owner)) continue;
    seen.add(s.id + '|' + e.owner);
    const nm = nameOf(w, e.owner);
    if (e.src) s.source.push({ id: e.owner, name: nm });
    else if (e.snk) served.push({ system: s.id, id: e.owner, name: nm });
    s.ids.push(e.owner);
  }
  // connectors of placed families (not equipment ports): a fixture is served by the system it is joined to; other family equipment
  // that gives (flow out) is a source
  for (const f of readFixturePorts(w)) {
    if (!f.connected) continue;
    const q = portById.get(portById.get(f.id)?.connectedTo);
    const system = (q?.role === 'run' && q.system) || f.system;
    if (!system) continue;
    const s = sysOfRow(q?.kind || f.domain, system);
    if (seen.has(s.id + '|' + f.owner)) continue;
    seen.add(s.id + '|' + f.owner);
    const nm = nameOf(w, f.owner);
    if (!f.fixture && f.flow === 'out') s.source.push({ id: f.owner, name: nm });
    else served.push({ system: s.id, id: f.owner, name: nm });
    s.ids.push(f.owner);
  }
  // elements the file assigned to a group but no run or port reached
  for (const s of byKey.values()) if (s.groupId) for (const id of held.get(s.groupId) || []) if (!s.ids.includes(id)) s.ids.push(id);
  // parts in no system: not a part of a run, not held by a system or circuit group, not counted in a system above
  const inSystem = new Set();
  for (const r of readRuns(w)) { inSystem.add(r.id); for (const i of r.parts) inSystem.add(i); }
  for (const s of byKey.values()) for (const i of s.ids) inSystem.add(i);
  for (const r of [...runs, ...fittings]) for (const i of r.ids) inSystem.add(i);
  for (const cls of ['IFCSYSTEM', 'IFCDISTRIBUTIONSYSTEM', 'IFCDISTRIBUTIONCIRCUIT', 'IFCELECTRICALCIRCUIT']) {
    let list = []; try { list = ids(w.api, w.mid, cls); } catch (e) { list = []; }
    for (const g of list) for (const i of held.get(g) || []) inSystem.add(i);
  }
  for (const cls of LOOSE_CLASSES) {
    let list = []; try { list = ids(w.api, w.mid, cls); } catch (e) { list = []; }
    for (const id of list) if (!inSystem.has(id)) { inSystem.add(id); loose.push({ id, name: nameOf(w, id) }); }
  }
  return { systems: [...byKey.values()], runs, fittings, served, loose };
}

/**
 * Electrical panels as a kind (MW.499 lane 3): one system per panel the circuits name; its source is the panel's own board when the model
 * has one with that tag, each circuit is a "run" (size = "number size", length = the cable length), the devices on a circuit are what it serves.
 * Read from our own circuits only (elec-circuits.js readCircuits); another program's circuits and cable trays are not read.
 * Returns { systems, runs, served } to add to readSystemsInput's rows.
 */
export function readElectricalInput(w) {
  const out = { systems: [], runs: [], served: [] };
  let circuits = [], devs = [];
  try { devs = readDevices(w); circuits = readCircuits(w, devs); } catch (e) { return out; }
  const byGuid = new Map(devs.map((d) => [d.guid, d]));
  const sys = new Map();
  for (const c of circuits) {
    // a circuit keeps its board's GlobalId; the tree shows the board's tag
    const board = devs.find((d) => isBoard(d.kind) && d.guid === c.panel);
    const panel = board?.tag || c.panel || '—';
    const key = 'electrical:' + (c.panel || '—');
    if (!sys.has(key)) {
      const S = { id: key, kind: 'electrical', key, name: panel, color: null, source: board ? [{ id: board.id, name: board.tag }] : [], ids: board ? [board.id] : [] };
      sys.set(key, S); out.systems.push(S);
    }
    const S = sys.get(key), mine = c.devices.map((g) => byGuid.get(g)).filter(Boolean);
    out.runs.push({ id: c.id, system: key, size: ((c.number ? c.number + ' ' : '') + (c.size || '')).trim() || String(c.name || c.id), length: cableRoute(w, c, devs).lengthM * 1000, ids: [c.id, ...mine.map((d) => d.id)] });
    for (const d of mine) out.served.push({ system: key, id: d.id, name: d.tag || d.kind });
  }
  return out;
}

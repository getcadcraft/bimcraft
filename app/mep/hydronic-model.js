/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/hydronic-model.js — the open model read for mep/hydronic.js (MW.1587), and the edits it offers. DOM-free: it reads through a
 * ModelWriter (`w`).
 *
 *   calcHydronic(w, { system: 'hhw'|'chw', settings?, rooms?, names? }) → solveHydronic's result, plus pipes[].guid / partIds, units[], proposals[]
 *     rooms: [{ guid, name, heatW, coolW, has(pointMm) → bool }] (the design loads of the rooms; without them nothing comes "From the room")
 *     names: (kind) → the words for a piece that has no tag
 *   setOutputs(guid, values) → op (CadCraft_MepCalc on a piece: typed outputs and pressure drops; null takes one away) · readOutputs(w, id)
 *   applyHydronic(res) → op: the proposed sizes, the worked-out legs and each pipe's design flow, in ONE undo step
 *
 * A piece is a SOURCE (boiler, chiller, heat pump), a TERMINAL (radiator, convector, fan coil, air handler, a manifold with underfloor
 * loops) or a PASS-THROUGH (pump, tank, manifold, anything else with water connections).
 */
import { readRuns, runVertices, sectionOf, worldOf, setRunSizes, setCalcProps } from '../mep-model.js';
import { readPorts } from './ports.js';
import { sizesFor, pipeSize } from './pipes.js';
import { readEquipment } from './equipment.js';
import { readLoops } from './ufh-model.js';
import { solveHydronic, DROP_DEFAULTS } from './hydronic.js';

const IN = 25.4;
/** The last result of each system in this session (the schedule and the heating workflow read it): { [system]: { res, stamp } }. */
export const LAST = {};
export const OUTPUT_KINDS = ['radiator', 'convector', 'fancoil', 'ahu', 'manifold'];
const SOURCE_KINDS = new Set(['boiler', 'boiler_wall', 'chiller-air', 'chiller-water', 'heatpump-aw']);
export const SOURCE_OUTPUT_KINDS = ['boiler', 'boiler_wall'];
/** Property names in CadCraft_MepCalc (watts and kPa); -1 = not typed (the file keeps the row). */
export const OUTPUT_PROPS = { heatW: 'HeatOutputW', coolW: 'CoolOutputW', dpKpa: 'PressureDropKpa', valveKpa: 'ValveDropKpa' };

export function readOutputs(w, id) {
  let p = {};
  try { p = w.readPset(id, 'CadCraft_MepCalc') || {}; } catch { p = {}; }
  const out = {};
  for (const [k, n] of Object.entries(OUTPUT_PROPS)) { const x = p[n] === undefined || p[n] === '' || p[n] === null ? NaN : Number(p[n]); out[k] = Number.isFinite(x) && (k === 'heatW' || k === 'coolW' ? x > 0 : x >= 0) ? x : null; }
  return out;
}
export function setOutputs(guid, values) {
  const rows = [];
  for (const [k, n] of Object.entries(OUTPUT_PROPS)) if (values[k] !== undefined) rows.push([n, 'IFCREAL', values[k] === null || values[k] === '' ? -1 : Number(values[k])]);
  return setCalcProps(guid, rows);
}

const sideOfManifold = (name) => (/^(main-)?flow/.test(name) ? 'flow' : 'return');

export function calcHydronic(w, o = {}) {
  const system = o.system === 'chw' ? 'chw' : 'hhw', cold = system === 'chw', cache = new Map(), rooms = o.rooms || [];
  const word = o.names || ((k) => k);
  const runs = [], info = new Map();
  for (const r of readRuns(w)) {
    if (r.kind !== 'pipe' || r.system !== system) continue;
    const sec = sectionOf(r);
    if (!sec) continue;
    const sizes = sizesFor(r.mat, r.cls).map((key) => { const p = pipeSize(r.mat, r.cls, key); return p ? { key, idMm: p.id * IN, epsMm: p.roughnessMm ?? null } : null; }).filter(Boolean);
    runs.push({ id: r.guid, leg: r.leg, verts: runVertices(r).map(worldOf(w, r.storey, cache)), valves: r.valves || [], sizes, size: r.size, label: sec.label, mat: r.mat });
    info.set(r.guid, r);
  }
  const eqs = new Map(readEquipment(w).map((e) => [e.id, e]));
  const byOwner = new Map();
  for (const p of readPorts(w)) {
    if (p.role !== 'equipment' || p.kind !== 'pipe' || p.system !== system || !p.at) continue;
    if (!byOwner.has(p.owner)) byOwner.set(p.owner, []);
    byOwner.get(p.owner).push({ name: p.portName || p.name, flow: p.flow, p: p.storey ? worldOf(w, p.storey, cache)(p.at) : p.at });
  }
  const loops = cold ? [] : readLoops(w);
  const roomAt = (pt) => rooms.find((r) => r.has(pt)) || rooms.find((r) => r.above?.(pt)) || null;
  const mean = (list) => list.reduce((a, q) => [a[0] + q.p[0] / list.length, a[1] + q.p[1] / list.length, a[2] + q.p[2] / list.length], [0, 0, 0]);
  const pieces = [], units = [];
  for (const [owner, ports] of byOwner) {
    const e = eqs.get(owner);
    if (!e) continue;
    const guid = w.guidOf(owner), name = e.tag || word(e.kind), mine = loops.filter((l) => l.manifold === e.guid);
    // a manifold passes the water on to its outlets; its underfloor loops are one more terminal at its main connections (below)
    const role = SOURCE_KINDS.has(e.kind) ? 'source' : OUTPUT_KINDS.includes(e.kind) && e.kind !== 'manifold' ? 'terminal' : 'pass';
    const typed = readOutputs(w, owner);
    const pc = { id: owner, key: guid, name, kind: e.kind, role, loops: mine,
      ports: ports.map((q) => ({ name: q.name, p: q.p, side: e.kind === 'manifold' ? sideOfManifold(q.name) : role === 'source' ? (q.flow === 'SINK' ? 'return' : 'flow') : role === 'terminal' ? (q.flow === 'SOURCE' ? 'return' : 'flow') : 'both' })),
      dpKpa: typed.dpKpa ?? (DROP_DEFAULTS[role === 'source' ? 'source' : e.kind] || DROP_DEFAULTS.other)[0], valveKpa: typed.valveKpa ?? (DROP_DEFAULTS[e.kind] || [0, 0])[1] };
    if (role === 'source') pc.sourceW = (cold ? typed.coolW : typed.heatW) || (e.values.capacity ? Number(e.values.capacity) * 1000 : 0);
    if (role === 'terminal') {
      pc.typedW = cold ? typed.coolW : typed.heatW;
      const room = roomAt(mean(ports));
      pc.roomRef = room; pc.room = room?.name || '';
      units.push(pc);
    }
    pieces.push(pc);
    if (e.kind === 'manifold' && mine.length) {
      const zone = { ...pc, role: 'terminal', valveKpa: 0, dpKpa: typed.dpKpa ?? DROP_DEFAULTS.manifold[0], ports: pc.ports.filter((q) => /^main-/.test(q.name)) };
      pieces.push(zone); units.push(zone);
    }
  }
  // loops: each has its own room; its load goes to its manifold
  const loopUnits = [];
  for (const l of loops) {
    // the loop's room; a loop laid on a drawn outline takes the room its pipe lies in
    let room = rooms.find((r) => r.guid === l.room) || rooms.find((r) => r.name === l.roomName) || null;
    if (!room && l.points?.length) {
      const c = l.points.reduce((a, q) => [a[0] + q[0] / l.points.length, a[1] + q[1] / l.points.length], [0, 0]);
      room = roomAt(worldOf(w, l.storey, cache)([c[0], c[1], 0]));
    }
    const typed = readOutputs(w, l.id);
    loopUnits.push({ loop: l, roomRef: room, typedW: typed.heatW });
  }
  // "From the room": the room's design load less what is typed there, in equal parts between the others
  const all = [...units.filter((u) => u.kind !== 'manifold'), ...loopUnits];
  const load = (room) => Math.max(0, Number(cold ? room.coolW : room.heatW) || 0);
  for (const u of all) {
    if (u.typedW) { u.outputW = u.typedW; u.from = 'typed'; continue; }
    if (!u.roomRef) { u.outputW = 0; u.from = 'none'; continue; }
    const there = all.filter((x) => x.roomRef === u.roomRef), fixed = there.reduce((a, x) => a + (x.typedW || 0), 0), share = there.filter((x) => !x.typedW).length;
    u.outputW = Math.max(0, load(u.roomRef) - fixed) / share; u.from = 'room';
  }
  for (const u of units.filter((x) => x.kind === 'manifold')) {
    const mine = loopUnits.filter((x) => u.loops.includes(x.loop));
    u.outputW = mine.reduce((a, x) => a + x.outputW, 0); u.from = mine.some((x) => x.from === 'room') ? 'room' : mine.every((x) => x.from === 'typed') ? 'typed' : 'none';
    u.room = [...new Set(mine.map((x) => x.roomRef?.name).filter(Boolean))].join(', ');
  }
  // names that tell two alike pieces apart: the room, else a number
  const count = new Map();
  for (const pc of pieces.filter((x) => !(x.kind === 'manifold' && x.role === 'pass'))) { const n = pc.name + (pc.room ? ' · ' + pc.room : ''); const i = (count.get(n) || 0) + 1; count.set(n, i); pc.name = i > 1 ? n + ' (' + i + ')' : n; }

  const res = solveHydronic({ system, runs, pieces, settings: o.settings });
  const partIds = (guid) => (info.get(guid)?.parts || []).slice();
  const label = (guid) => { const r = runs.find((x) => x.id === guid); return r ? r.label : guid; };
  const guidsOf = (ids) => ids.map((id) => w.guidOf(id)).filter(Boolean);
  res.units = units.map((u) => ({ id: u.id, guid: u.key, name: u.name, kind: u.kind, room: u.room, from: u.from, outputW: u.outputW }));
  res.pipes = res.pipes.map((p) => ({ ...p, guid: p.run, partIds: partIds(p.run) }));
  res.circuits = res.circuits.map((c) => ({ ...c, guid: c.key, partIds: c.runs.flatMap(partIds), guids: [c.key, ...guidsOf(c.runs.flatMap(partIds))] }));
  res.undecided = res.undecided.map((u) => ({ ...u, label: label(u.id), partIds: partIds(u.id), guids: guidsOf(partIds(u.id)) }));
  res.guessed = res.guessed.map((g) => ({ guid: g, leg: null }));
  if (res.ring) res.ring = { ...res.ring, names: res.ring.runs.map(label), guids: guidsOf(res.ring.runs.flatMap(partIds)) };
  res.notes = res.notes.map((n) => ({ ...n, ...(n.run ? { vars: { ...n.vars, name: label(n.run) }, partIds: partIds(n.run) } : {}) }));
  res.proposals = res.pipes.filter((p) => p.carries && p.proposed && p.proposed !== p.size).map((p) => ({ guid: p.run, size: p.proposed }));
  // the legs as the calculation used them, for Apply
  res.apply = res.ok ? res.pipes.map((p) => ({ guid: p.run, leg: p.leg, designLps: p.flowLps, ...(p.carries && p.proposed && p.proposed !== p.size ? { size: p.proposed } : {}) })) : [];
  return res;
}

export const applyHydronic = (res) => setRunSizes(res.apply);

/** The words and order of the CSV: pipes, circuits, pump. `t(key, vars)` gives the headings in the person's language. */
export function hydronicCsv(res, t) {
  const n = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '');
  const rows = [[t('hyd.col.leg'), t('hyd.col.flow'), t('hyd.col.size'), t('hyd.col.proposed'), t('hyd.col.v'), t('hyd.col.rate'), t('hyd.col.length')]];
  for (const p of res.pipes) rows.push([t('hyd.leg.' + p.leg), n(p.flowLps, 4), p.size, p.proposed || '', n(p.V), n(p.rate, 0), n(p.length)]);
  rows.push([], [t('hyd.col.circuit'), t('hyd.col.output'), t('hyd.col.flow'), t('hyd.col.total'), t('hyd.col.surplus'), t('hyd.col.index')]);
  for (const c of res.circuits) rows.push([c.name, n(c.outputW, 0), n(c.lps, 4), n(c.totalKpa), n(c.surplusKpa), c.index ? t('hyd.yes') : '']);
  if (res.pump) rows.push([], [t('hyd.pump.csv'), n(res.pump.lps, 4), n(res.pump.headKpa)]);
  rows.push([], [t('hyd.designer')]);
  return rows.map((r) => r.map((v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n') + '\n';
}

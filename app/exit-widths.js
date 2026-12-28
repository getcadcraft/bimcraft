/* SPDX-License-Identifier: Apache-2.0 */
/**
 * exit-widths.js — People in the building, Exit widths (MW.1296): is each door wide enough for the people who leave by it, for a named
 * scenario of who is where? DOM-free: tools/bimcraft-test/exit-widths-test.mjs (node bin/test-bimcraft.mjs --exit-widths) runs it in Node.
 *
 *   exitLoads(scene, counts, { blocked, exits }) → { people: Map opening id → n, rooms: [{ index, id, name, level, levelName, people, at, reachable }] }
 *        counts { room id: people }. Everyone in a room leaves by the room's nearest exit, walked from the middle of the room, by the same
 *        routes the run uses (people-sim.js routeToExit); a tie goes to the lower opening id. Every door on that way counts the room.
 *   widthCheck(scene, counts, { mmPerPerson, blocked, exits }) → { people, rooms, rows, findings } or null when no width per person is given
 *        rows     [{ id, exit, name?, level, levelName, at, people, needed_mm, clear_mm, ok, short_mm }]   every exit door, and each inner door people pass
 *        findings [{ kind: 'short' | 'noway', id?, room?, level, levelName, at, people, short_mm? }]
 *   occupancyCheck(scene, info, counts, { mmPerPerson, limit, packLimit }) → { rows, findings }   (MW.1491) how many each room holds
 *        info Map room id → { number, levelName, area_m2 }; limit = the scenario's smallest area per person (m²), packLimit = { m2, pack, clause }:
 *        the larger figure wins. A room's doors let out (sum of its door openings) / mmPerPerson people; null without that width.
 *        findings [{ kind: 'limit' | 'doors' | 'nodoor', room, name, level, levelName, at, people, allowed?, lets? }]
 *   cleanScenarios(raw) → [{ name, m2PerPerson, minM2PerPerson?, loads: { room id: { room, n } } }]; throws Error(key)
 *   resolveLoads(loads, rooms) → { loads: { room id: n }, dropped: [room names] }
 *   readScenarios(w) / writeScenarios(w, list)                 property set CadCraft_PeopleScenarios on IfcProject (one IfcText, JSON)
 *
 * The width per person and the area per person are the person's numbers; no figure from a rule is built in. A stair's own width is not
 * checked: people from an upper level are counted at the doors they pass, including the exit below.
 */
import { routeToExit } from './people-sim.js';
import { labelPoint } from './model-rooms.js';
import { ids } from './ifc-util.js';
import { parseRecord, recordError, readRecordPset } from './record-contract.js';

export const SCENARIO_PSET = 'CadCraft_PeopleScenarios';
export const MAX_SCENARIOS = 12;
const fail = (key) => { throw Object.assign(new Error(key), { key }); };

export function exitLoads(scene, counts = {}, o = {}) {
  const routes = routeToExit(scene, o);
  const people = new Map();
  const rooms = routes.map((r) => {
    const room = scene.rooms[r.room], n = Math.max(0, Math.floor(Number(counts[room.id]) || 0));
    if (n && r.reachable) for (const id of new Set(r.through)) people.set(id, (people.get(id) || 0) + n);
    return { index: r.room, id: room.id, name: room.name || room.id, level: room.level, levelName: room.levelName || '', z: room.z || 0, people: n, at: r.at, reachable: r.reachable, through: r.through };
  });
  return { people, rooms };
}

export function widthCheck(scene, counts, { mmPerPerson, blocked, exits } = {}) {
  const per = Number(mmPerPerson);
  if (!(per > 0) || !Number.isFinite(per)) return null;
  const loads = exitLoads(scene, counts, { blocked, exits });
  const rows = [], findings = [];
  for (const op of scene.openings) {
    if (op.kind !== 'door') continue;
    const n = loads.people.get(op.id) || 0;
    if (!op.exit && !n) continue;
    const room = scene.rooms[op.end[0].room];
    const needed = Math.round(n * per * 1000) / 1000, clear = Math.round(op.w * 1000) / 1000;
    const ok = needed <= clear + 1e-6;
    const row = { id: op.id, exit: !!op.exit, level: room.level, levelName: room.levelName || '', z: room.z || 0, at: op.end[0].p.map(Math.round), people: n, needed_mm: needed, clear_mm: clear, ok, short_mm: ok ? 0 : Math.ceil(needed - clear - 1e-6) };
    rows.push(row);
    if (!ok) findings.push({ kind: 'short', id: op.id, level: row.level, levelName: row.levelName, z: row.z, at: row.at, people: n, short_mm: row.short_mm });
  }
  rows.sort((a, b) => Number(b.exit) - Number(a.exit) || String(a.id).localeCompare(String(b.id)));
  for (const r of loads.rooms) if (r.people && !r.reachable) findings.push({ kind: 'noway', room: r.id, name: r.name, level: r.level, levelName: r.levelName, z: r.z, at: r.at, people: r.people });
  return { people: loads.rooms.reduce((s, r) => s + r.people, 0), rooms: loads.rooms, rows, findings };
}

const inside = (p, poly) => {
  let in_ = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) in_ = !in_;
  }
  return in_;
};

export function occupancyCheck(scene, info, counts = {}, { mmPerPerson, limit, packLimit } = {}) {
  const per = Number(mmPerPerson) > 0 ? Number(mmPerPerson) : null;
  const typed = Number(limit) > 0 ? Number(limit) : null, fromPack = Number(packLimit?.m2) > 0 ? Number(packLimit.m2) : null;
  const m2 = Math.max(typed || 0, fromPack || 0) || null;
  const source = !m2 ? null : typed === m2 ? { kind: 'scenario' } : { kind: 'pack', pack: String(packLimit.pack || ''), clause: String(packLimit.clause || '') };
  const floor = exitLoads(scene, counts).rooms;   // for a floor point when the label point falls in a hole
  const rows = [], findings = [];
  scene.rooms.forEach((room, index) => {
    const extra = info.get(room.id) || {}, area = Number(extra.area_m2) || 0, people = Math.max(0, Math.floor(Number(counts[room.id]) || 0));
    const doors = scene.openings.filter((o) => o.kind === 'door' && o.end.some((e) => e.room === index));
    const width = doors.reduce((s, o) => s + o.w, 0);
    let at = labelPoint(room.poly);   // the point the room's tag uses
    if ((room.holes || []).some((h) => inside(at, h))) at = floor[index].at;
    at = at.map(Math.round);
    const allowed = m2 ? Math.floor(area / m2 + 1e-9) : null, lets = per ? Math.floor(width / per + 1e-9) : null;
    const row = { room: room.id, name: room.name || room.id, number: extra.number || '', level: room.level, levelName: room.levelName || '', at,
      area_m2: area, people, m2_each: people ? area / people : null, limit_m2: m2, limit_from: source, allowed, doors: doors.length, doors_mm: Math.round(width), lets_out: lets, findings: [] };
    const add = (kind, more) => { row.findings.push(kind); findings.push({ kind, room: room.id, name: row.name, level: row.level, levelName: row.levelName, at, people, ...more }); };
    if (allowed !== null && people > allowed) add('limit', { allowed, m2 });
    if (people && !doors.length) add('nodoor', {});
    else if (lets !== null && people > lets) add('doors', { lets });
    rows.push(row);
  });
  return { rows, findings };
}

export function cleanScenarios(raw) {
  if (!Array.isArray(raw)) fail('eg48.w.err.list');
  if (raw.length > MAX_SCENARIOS) fail('eg48.w.err.many');
  const names = new Set();
  return raw.map((s) => {
    const name = String(s?.name ?? '').trim();
    if (!name || name.length > 60) fail('eg48.w.err.name');
    if (names.has(name.toLowerCase())) fail('eg48.w.err.dup');
    names.add(name.toLowerCase());
    const m2PerPerson = Number(s.m2PerPerson);
    if (!(m2PerPerson >= 0.5 && m2PerPerson <= 200)) fail('eg48.w.err.m2');
    let minM2;
    if (s.minM2PerPerson !== undefined && s.minM2PerPerson !== null && s.minM2PerPerson !== '') {   // MW.1491: the occupancy limit; empty = none
      minM2 = Number(s.minM2PerPerson);
      if (!(minM2 >= 0.1 && minM2 <= 200)) fail('eg48.w.err.minm2');
    }
    const loads = {};
    for (const [id, v] of Object.entries(s.loads || {})) {
      const rec = v && typeof v === 'object' ? v : { n: v };
      if (rec.n === '' || rec.n === null || rec.n === undefined) continue;
      const n = Number(rec.n);
      if (!(n >= 0 && n <= 100000)) fail('eg48.w.err.count');
      loads[id] = { room: String(rec.room ?? ''), n: Math.floor(n) };
    }
    return { name, m2PerPerson, ...(minM2 ? { minM2PerPerson: minM2 } : {}), loads };
  });
}

/** Room ids change when rooms change: a count is matched by id and name, else by a name only one room has; a count whose room is gone is dropped and named. */
export function resolveLoads(stored, rooms) {
  const loads = {}, dropped = [], byId = new Map(rooms.map((r) => [r.id, r]));
  const byName = new Map();
  for (const r of rooms) byName.set(r.name, byName.has(r.name) ? null : r);
  const later = [];
  for (const [id, rec] of Object.entries(stored || {})) {
    const r = byId.get(id);
    if (r && (!rec.room || r.name === rec.room)) loads[id] = rec.n;
    else later.push([id, rec]);
  }
  for (const [id, rec] of later) {
    const r = rec.room ? byName.get(rec.room) : null;
    if (r && !(r.id in loads)) loads[r.id] = rec.n;
    else dropped.push(rec.room || id);
  }
  return { loads, dropped };
}

export function readScenarios(w) {
  const project = w && ids(w.api, w.mid, 'IFCPROJECT')[0];
  const ps = project && readRecordPset(w, project, SCENARIO_PSET, 'scenarios');
  if (!ps) return [];
  const doc = parseRecord(ps.Scenarios, 'scenarios', false);
  try { return cleanScenarios(doc.scenarios); } catch (e) { throw recordError('scenarios', 'corrupt'); }
}
export function writeScenarios(w, list) {
  const clean = cleanScenarios(list);
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  if (!project) fail('eg48.w.err.noproject');
  w.upsertPset(project, SCENARIO_PSET, [['Scenarios', 'IFCTEXT', JSON.stringify({ version: 1, scenarios: clean })]]);
}

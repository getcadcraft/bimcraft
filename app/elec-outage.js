/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-outage.js — what goes dark (MW.1299): the devices that lose their supply when a circuit's breaker, or a whole panel, is off, the rooms left
 * with no lighting, and the emergency loads with no standby supply. It only reads: nothing in the model changes. No DOM:
 * bin/test-bimcraft.mjs --elecoutage runs it in Node.
 *
 *   What counts: the circuits and their devices (elec-circuits.js); "Emergency load" and "Standby supply" are the person's own ticks (a device's
 *   CadCraft_Electrical.Emergency; Standby / StandbyKind on a circuit's CadCraft_Circuit or on the panel's CadCraft_Electrical). A panel fed from
 *   another panel is not followed. A device on no circuit is never off. A device on a standby supply is listed (the breaker still cuts it from the
 *   panel) and counts as fed: a luminaire among them keeps its room lit. An exit sign is not room lighting.
 *
 *   standbyOf(circuit, panel) → { standby, kind }                      (the circuit's own tick wins over the panel's)
 *   outage(circuits, devices, rooms, { off: [circuit guid] } | { panel: guid }) → { devices, rooms_dark: [index], watts, emergency_without_standby,
 *        emergency_on_standby, unassigned }        devices: readDevices rows with .room = an index into rooms (-1 none); rooms: [{ name, level }]
 *   emergencyGaps(circuits, devices) → { gaps: [row], unassigned: [device] }     emergency loads on circuits with no standby; on no circuit
 *   readOutage(w, rooms, opts) → { circuits, devices, rooms, result }            the model's own lists, with each device's room and level
 *   outageCsv(result | null, gaps, { t, rooms }) → text
 */
import { readDevices, isBoard, isLight, cmpTag } from './res-elec.js';
import { readCircuits } from './elec-circuits.js';
import { roomFinder } from './elec-loads.js';
import { readLevels } from './model-levels.js';

export function standbyOf(circuit, panel) {
  if (circuit?.standby) return { standby: true, kind: circuit.standbyKind || '' };
  if (panel?.standby) return { standby: true, kind: panel.standbyKind || '' };
  return { standby: false, kind: '' };
}
/** Room lighting: a luminaire, but not an exit sign. */
const lights = (d) => isLight(d.kind) && d.kind !== 'luminaire.exit';
/** device guid → its circuit (the first one that names it). */
function circuitOfDevice(circuits) {
  const m = new Map();
  for (const c of circuits) for (const g of c.devices) if (!m.has(g)) m.set(g, c);
  return m;
}
function row(d, c, panel) {
  const s = standbyOf(c, panel);
  return { guid: d.guid, tag: d.tag, kind: d.kind, room: d.room ?? -1, level: d.levelName || '', watts: d.load || 0, emergency: !!d.emergency, standby: s.standby, standbyKind: s.kind,
    circuit: c?.guid || '', number: c?.number || '', panel: panel?.tag || '' };
}
const order = (a, b) => a.room - b.room || cmpTag(a.tag, b.tag);

export function outage(circuits, devices, rooms, { off = [], panel = null } = {}) {
  const byGuid = new Map(devices.map((d) => [d.guid, d])), of = circuitOfDevice(circuits), wanted = new Set(off);
  const cut = new Set((panel ? circuits.filter((c) => c.panel === panel) : circuits.filter((c) => wanted.has(c.guid))).map((c) => c.guid));
  const out = [];
  for (const d of devices) {
    const c = of.get(d.guid);
    if (!c || !cut.has(c.guid) || isBoard(d.kind)) continue;
    out.push(row(d, c, byGuid.get(c.panel)));
  }
  out.sort(order);
  const dead = new Set(out.filter((r) => !r.standby).map((r) => r.guid)), dark = [];
  (rooms || []).forEach((_, i) => {
    const here = devices.filter((d) => d.room === i && lights(d));
    if (here.length && here.every((d) => dead.has(d.guid))) dark.push(i);
  });
  return { devices: out, rooms_dark: dark, watts: out.reduce((s, r) => s + r.watts, 0),
    emergency_without_standby: out.filter((r) => r.emergency && !r.standby), emergency_on_standby: out.filter((r) => r.emergency && r.standby),
    unassigned: devices.filter((d) => !isBoard(d.kind) && !of.has(d.guid)) };
}

export function emergencyGaps(circuits, devices) {
  const byGuid = new Map(devices.map((d) => [d.guid, d])), of = circuitOfDevice(circuits), gaps = [], unassigned = [];
  for (const d of devices) {
    if (!d.emergency || isBoard(d.kind)) continue;
    const c = of.get(d.guid);
    if (!c) { unassigned.push(d); continue; }
    const r = row(d, c, byGuid.get(c.panel));
    if (!r.standby) gaps.push(r);
  }
  return { gaps: gaps.sort((a, b) => a.panel.localeCompare(b.panel) || cmpTag(a.number, b.number) || cmpTag(a.tag, b.tag)), unassigned };
}

/** The model's circuits and devices, each device with its level's name and the index of the room it stands in. rooms: link-source.js roomsFor. */
export function readOutage(w, rooms = [], opts = null) {
  const devs = readDevices(w), find = roomFinder(w, rooms), levels = readLevels(w);
  const devices = devs.map((d) => {
    const r = isBoard(d.kind) ? undefined : find(d);
    return { ...d, room: r ? rooms.indexOf(r) : -1, levelName: levels.find((l) => l.id === d.storey)?.name || '' };
  });
  const list = rooms.map((r) => ({ name: r.name, level: levels.find((l) => l.id === r.storey)?.name || '' }));
  const circuits = readCircuits(w, devs);
  return { circuits, devices, rooms: list, result: opts ? outage(circuits, devices, list, opts) : null };
}

/** A room's name, with its level only where two rooms share the name. */
export function roomName(rooms, i) {
  const r = rooms[i];
  if (!r) return '';
  return rooms.filter((x) => x.name === r.name).length > 1 && r.level ? r.name + ' (' + r.level + ')' : r.name;
}

const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function outageCsv(result, gaps, { t, rooms = [] }) {
  const head = ['list', 'device', 'kind', 'room', 'level', 'watts', 'panel', 'circuit', 'emergency', 'standby'].map((k) => t('elc.out.csv.' + k));
  const lines = [head];
  const put = (list, r) => lines.push([list, r.tag, t('res.el.kind.' + r.kind), roomName(rooms, r.room), r.level, Math.round(r.watts), r.panel, r.number,
    r.emergency ? t('elc.out.yes') : '', r.standby ? (r.standbyKind || t('elc.out.yes')) : '']);
  for (const r of result?.devices || []) put(t('elc.out.csv.off'), r);
  for (const r of gaps.gaps) put(t('elc.out.csv.gap'), r);
  return lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}

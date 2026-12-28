/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-loads.js — the electrical load of each room (0.12 FX.481, /suggest #1990): the devices that stand in a room, their watts, and watts per
 * square metre. The rooms are handed in, so they can be the open model's or a linked model's (link-source.js roomsFor). No DOM:
 * bin/test-bimcraft.mjs --linkrooms runs it in Node.
 *
 *   loadsByRoom(w, rooms, { t }) → { rooms: [{ name, level, link, areaM2, devices, watts, wPerM2, byCircuit: [{ circuit, devices, watts }] }],
 *                                    outside: { devices, watts }, total: { devices, watts, areaM2 } }
 *        rooms: [{ storey (a level of the open model | null = any), name, poly [[x, y]…] in the model's own millimetres, link?, linkName? }]
 *        A device on a wall counts for the room it faces (60 mm in front of it); a ceiling device for the room it is over. Panels carry no load.
 *        Loads are the devices' own watts (planning figures until typed): connected load, no diversity.
 */
import { readDevices, isBoard, DEVICES, cmpTag } from './res-elec.js';
import { readLevels } from './model-levels.js';

const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };

/**
 * The room each device stands in (MW.1299 shares it with the load per room): a wall device counts for the room it faces (60 mm in front of it),
 * a ceiling device for the room it is over. → (device) => the room of `rooms` | undefined
 */
export function roomFinder(w, rooms) {
  const worlds = new Map();
  return (d) => {
    if (!worlds.has(d.storey)) worlds.set(d.storey, d.storey ? w.storeyWorld(d.storey) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const M = worlds.get(d.storey), on = DEVICES[d.kind].mount === 'wall';
    const p = on ? [d.at[0] + Math.cos(d.angle) * 60, d.at[1] + Math.sin(d.angle) * 60] : d.at;
    const x = M[0] * p[0] + M[4] * p[1] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[13];
    return rooms.find((r) => (r.storey === null || r.storey === d.storey) && inPoly(x, y, r.poly));
  };
}
export function loadsByRoom(w, rooms) {
  const levels = readLevels(w);
  const out = (rooms || []).map((r) => ({ name: r.name, level: levels.find((l) => l.id === r.storey)?.name || '', link: r.linkName || '', storey: r.storey ?? null, poly: r.poly, areaM2: areaOf(r.poly) / 1e6, devices: 0, watts: 0, by: new Map() }));
  const outside = { devices: 0, watts: 0 }, find = roomFinder(w, out);
  for (const d of readDevices(w)) {
    if (isBoard(d.kind)) continue;
    const room = find(d);
    const tgt = room || outside;
    tgt.devices++; tgt.watts += d.load || 0;
    if (room) { const k = d.circuit || ''; const c = room.by.get(k) || { circuit: k, devices: 0, watts: 0 }; c.devices++; c.watts += d.load || 0; room.by.set(k, c); }
  }
  const list = out.map((r) => ({ name: r.name, level: r.level, link: r.link, areaM2: r.areaM2, devices: r.devices, watts: r.watts, wPerM2: r.areaM2 > 0 ? r.watts / r.areaM2 : 0, byCircuit: [...r.by.values()].sort((a, b) => cmpTag(a.circuit, b.circuit)) }));
  return { rooms: list, outside, total: { devices: list.reduce((s, r) => s + r.devices, 0) + outside.devices, watts: list.reduce((s, r) => s + r.watts, 0) + outside.watts, areaM2: list.reduce((s, r) => s + r.areaM2, 0) } };
}

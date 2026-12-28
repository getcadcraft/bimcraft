/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-loads-link.js — rooms of the loaded linked models for the Room loads schedule (0.15 MW.617), read only: a linked model is never changed, so its rooms are
 * listed with the inputs the linked file holds (CadCraft_RoomLoads, else Pset_SpaceThermalRequirements) and the loads are left to that model.
 *
 *   linkRoomInputs(host) → [{ name, level, areaMm2, own: { ti?, … }, linkName, linkId, guid }]   one per IfcSpace of every loaded link (link-source.js linkRooms)
 */
import { linkRooms, pickLinks } from './link-source.js';
import { readRoomInputs } from './energy-bim.js';
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';

const area = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

export function linkRoomInputs(host) {
  const e = host.editor();
  if (!e) return [];
  const links = pickLinks('links');
  if (!links.length) return [];
  const hostW = new ModelWriter(e.W, e.api, e.mid);
  const byLink = new Map();   // link id → Map(guid → own inputs)
  for (const link of links) {
    const spaces = new Map();
    for (const id of ids(link.w.api, link.w.mid, 'IFCSPACE')) { const l = link.w.api.GetLine(link.w.mid, id, false); if (l) spaces.set(val(l.GlobalId), id); }
    const own = readRoomInputs(link.w, [...spaces.values()]);
    byLink.set(link.id, new Map([...spaces].map(([g, id]) => [g, own.get(id) || {}])));
  }
  return linkRooms(hostW, 'links').map((r) => ({ name: r.name, level: r.level, areaMm2: area(r.poly), own: byLink.get(r.link)?.get(r.guid) || {}, linkName: r.linkName, linkId: r.link, guid: r.guid }));
}

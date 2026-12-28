/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — IFC identifiers only; the words a person reads come from hvac-flow-ui.js. */
/**
 * hvac-ifczones.js — the model's own thermal zones (IfcZone, its rooms grouped by IfcRelAssignsToGroup): read them so the HVAC workflow can group by them, and write the
 * zones the workflow made back as IfcZone (0.16 FX.1354). DOM-free.
 *
 *   readIfcZones(w) → Map(room GlobalId → zone name)          w = a ModelWriter
 *   writeIfcZones(zones) → op                                 an op for editor.modelChange / agents' edit(): one undo step; replaces the zones this wrote before
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine } from './ifc-util.js';

/** ObjectType of a zone written here: only these are replaced on the next write, a zone another program made is never touched. */
export const OURS = 'CadCraft.HvacZone';

function groups(w) {
  const rels = [];
  for (const rid of list(w, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const g = r?.RelatingGroup?.value ? w.api.GetLine(w.mid, r.RelatingGroup.value, false) : null;
    if (g && String(g.constructor?.name || '').toUpperCase() === 'IFCZONE') rels.push({ rid, zid: r.RelatingGroup.value, zone: g, members: (r.RelatedObjects || []).map((h) => h.value) });
  }
  return rels;
}
const list = (w, c) => { try { return ids(w.api, w.mid, c); } catch { return []; } };

export function readIfcZones(w) {
  const out = new Map();
  for (const rel of groups(w)) {
    const name = String(val(rel.zone.Name) ?? val(rel.zone.LongName) ?? '').trim() || '#' + rel.zid;
    for (const id of rel.members) { const g = w.guidOf(id); if (g && !out.has(g)) out.set(g, name); }
  }
  return out;
}

export function writeIfcZones(zones) {
  return op((w) => {
    const old = groups(w).filter((r) => String(val(r.zone.ObjectType) ?? '') === OURS);
    const drop = (id) => { w.touch(id); (w.journal.deleted ||= []).push(id); deleteLine(w.api, w.mid, id); };
    for (const r of old) drop(r.rid);
    for (const id of new Set(old.map((r) => r.zid))) drop(id);
    let written = 0, rooms = 0;
    for (const z of zones) {
      const members = z.rooms.map((r) => w.productByGuid(r.guid)).filter((id) => id !== null && id !== undefined);
      if (!members.length) continue;
      const head = [w.guid(), w.ownerHistory(), w.L(z.name), w.X('Thermal zone made from the rooms by the HVAC workflow'), w.L(OURS)];
      const zid = w.make('IFCZONE', ...head, ...(w.v4 ? [w.L(z.name)] : []));
      w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, members.map((id) => w.H(id)), null, w.H(zid));
      written++; rooms += members.length;
    }
    return { zones: written, roomsZoned: rooms, replaced: new Set(old.map((r) => r.zid)).size };
  });
}

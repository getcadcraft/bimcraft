/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/room-sensor.js — the room sensor's link to the air handling unit it controls (MW.1617). DOM-free. The sensor is the equipment kind `sensor`
 * (mep/equipment.js, an IfcSensor TEMPERATURESENSOR). The link is written twice: as the standard IfcRelFlowControlElements (unit = the flow element,
 * sensor = the control element) for other tools, and as `Controls` (the unit's GlobalId) in the sensor's CadCraft_MepEquipment set. It is read from
 * the relation first, else from the property. Which room a sensor is in: energy-ep-units.js readSensors().
 *
 *   sensorLinks(w) → Map(sensor express id → unit GlobalId)
 *   setSensorUnit(sensorGuid, unitGuid | null) → op (one undo step)
 */
import { op } from '../model-ops.js';
import { ids, val, deleteLine } from '../ifc-util.js';
import { EQ_PSET, readEquipment } from './equipment.js';

const REL = 'IFCRELFLOWCONTROLELEMENTS';
const relsOf = (w) => { try { return ids(w.api, w.mid, REL); } catch { return []; } };

export function sensorLinks(w) {
  const out = new Map(), related = new Map();
  for (const rid of relsOf(w)) {
    const r = w.api.GetLine(w.mid, rid, false), unit = r.RelatingFlowElement?.value;
    if (!unit) continue;
    for (const h of r.RelatedControlElements || []) related.set(h.value, unit);
  }
  const all = readEquipment(w), units = new Set(all.filter((e) => e.kind === 'ahu').map((e) => e.guid));   // a unit that is gone is no link
  for (const e of all) {
    if (e.kind !== 'sensor') continue;
    const unit = related.get(e.id);
    const guid = unit ? val(w.api.GetLine(w.mid, unit, false)?.GlobalId) : String(w.readPset(e.id, EQ_PSET)?.Controls || '');
    if (units.has(guid)) out.set(e.id, guid);
  }
  return out;
}

export function setSensorUnit(sensorGuid, unitGuid) {
  return op((w) => {
    const all = readEquipment(w), sensor = all.find((e) => e.guid === sensorGuid && e.kind === 'sensor');
    const unit = unitGuid ? all.find((e) => e.guid === unitGuid && e.kind === 'ahu') : null;
    if (!sensor || (unitGuid && !unit)) throw Object.assign(new Error('mep.err.none'), { key: 'mep.err.none' });
    // out of whatever it controlled
    for (const rid of relsOf(w)) {
      const r = w.api.GetLine(w.mid, rid, false), list = r.RelatedControlElements || [];
      if (!list.some((h) => h.value === sensor.id)) continue;
      const line = w.touch(rid), keep = list.filter((h) => h.value !== sensor.id);
      if (keep.length) { line.RelatedControlElements = keep; w.write(line); } else deleteLine(w.api, w.mid, rid);
    }
    if (unit) {
      // a flow element has one such relation (IFC): a second sensor joins it
      const rid = relsOf(w).find((x) => w.api.GetLine(w.mid, x, false).RelatingFlowElement?.value === unit.id);
      if (rid) { const line = w.touch(rid); line.RelatedControlElements = [...(line.RelatedControlElements || []), w.H(sensor.id)]; w.write(line); }
      else w.make(REL, w.guid(), w.ownerHistory(), null, null, [w.H(sensor.id)], w.H(unit.id));
    }
    w.upsertPset(sensor.id, EQ_PSET, [['Controls', 'IFCLABEL', unit ? unit.guid : '']]);
    return { id: sensor.id, ids: [sensor.id] };
  });
}

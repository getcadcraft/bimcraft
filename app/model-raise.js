/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-raise.js — up and down for Move and Copy (MW.819): the kinds that keep a height of their own, and the change of it. No DOM.
 *   heightless(w, list)   list = movables() entries → the ones that cannot go up or down (no height setting of their own, a wall held
 *                         by an attached top or base, a column whose base is the ground)
 *   raiseIn(w, kind, guid, dz)   inside a running writer: the element's base / height offset changes by dz mm
 * The height that changes: wall base offset (and top offset, so it keeps its height) · column base offset (and top) · drawn floor height
 * offset · beam top offset · railing base · roof plane eave height · device mounting height · equipment and placed item elevation.
 * Stairs, ramps, pipe and duct runs, paving, trees, pictures and grid lines have none here: they are not moved up or down.
 */
import { readWalls, updateWall } from './model-walls.js';
import { readColumns, raiseColumnIn } from './model-columns.js';
import { readBeams, remakeBeam } from './model-beams.js';
import { changeDrawnFloorIn, readDrawnFloors } from './model-floors.js';
import { readRailings, setRailingIn } from './res-railing.js';
import { readRoofPlanes, relevelRoofPlaneIn } from './res-roofplane.js';
import { raiseDeviceIn } from './res-elec.js';
import { readEquipment, changeEquipmentIn } from './mep/equipment.js';
import { placedItems, moveItemsIn } from './model-move.js';
import { readPointElements, setElementPointsIn } from './family-ops.js';   // MW.1657
import { val } from './ifc-util.js';

export const HEIGHT_KINDS = Object.freeze(['wall', 'column', 'floor', 'beam', 'railing', 'roofplane', 'device', 'equipment', 'item']);

export function heightless(w, list) {
  const walls = list.some((e) => e.kind === 'wall') ? readWalls(w) : [], cols = list.some((e) => e.kind === 'column') ? readColumns(w) : [];
  return list.filter((e) => {
    if (!HEIGHT_KINDS.includes(e.kind)) return true;
    if (e.kind === 'wall') { const s = walls.find((x) => x.guid === e.guid)?.shape; return !!(s && (s.attachTop || s.attachBase)); }
    if (e.kind === 'column') return !!cols.find((x) => x.guid === e.guid)?.onGround;
    return false;
  });
}

const find = (list, guid) => { const x = list.find((y) => y.guid === guid); if (!x) throw Object.assign(new Error('model.err.gone'), { key: 'model.err.gone' }); return x; };

export function raiseIn(w, kind, guid, dz) {
  if (kind === 'wall') {
    const x = find(readWalls(w), guid);
    updateWall(w, guid, { baseOffset: x.baseOffset + dz, ...(x.topLevel ? { topOffset: x.topOffset + dz } : {}) }, { carryJoined: false });
  } else if (kind === 'column') raiseColumnIn(w, find(readColumns(w), guid), dz);
  else if (kind === 'floor') changeDrawnFloorIn(w, guid, { offset: find(readDrawnFloors(w), guid).offset + dz });
  else if (kind === 'beam') { const x = find(readBeams(w), guid); remakeBeam(w, { ...x, topOffset: x.topOffset + dz }); }
  else if (kind === 'railing') { const r = find(readRailings(w), guid); setRailingIn(w, { ...r, base: r.base + dz }); }
  else if (kind === 'roofplane') { const r = find(readRoofPlanes(w), guid); relevelRoofPlaneIn(w, r, r.level, r.storey, r.base + dz); }
  else if (kind === 'device') raiseDeviceIn(w, guid, dz);
  else if (kind === 'equipment') { const e = find(readEquipment(w), guid); changeEquipmentIn(w, guid, { z: (e.z || 0) + dz }); }
  else if (kind === 'ptfam') { const e = find(readPointElements(w), guid); setElementPointsIn(w, guid, e.points.map((p) => [p[0], p[1], p[2] + dz])); }   // MW.1657
  else if (kind === 'item') { const it = find(placedItems(w), guid); moveItemsIn(w, [{ guid, z: it.z + dz }]); }
  else throw Object.assign(new Error('model.move.err.kind'), { key: 'model.move.err.kind' });
}

/** The element's own name, for a status line. */
export const elementName = (w, guid) => { const id = w.byGuid(guid); return id == null ? '' : String(val(w.api.GetLine(w.mid, id, false).Name) || '').trim(); };

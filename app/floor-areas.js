/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-areas.js — a raised or sunk area of a floor (0.12.1 DOME.20). No DOM: bin/test-bimcraft.mjs --dome20. Plan millimetres.
 *
 * The area is a floor by outline of its own (model-floors.js: selectable, grips, openings, schedules) with the property set
 * CadCraft_FloorArea: Host (the GlobalId of the floor it was drawn on, one that follows rooms or one by outline, an area
 * included), Step (its surface over the host's: + raised, − sunk), EdgeThickness, HostTop and HostBottom (kept by the sync),
 * EdgeFaceArea. Its Body is its slab plus its EDGE FACES: thin upright faces inside its outline that close the gap between
 * the two floors (raised: from the host's underside up to the area's underside; sunk: from the area's surface up to the host's).
 * The host is cut by one vertical opening (slab-openings.js, its group's Owner = the area's GlobalId), so the cut is made,
 * kept, measured and let go by the same machinery as every other vertical opening.
 * syncFloorAreas(w) runs after every change (spaces-sync.js): the cut follows the area's outline, the area follows the host's
 * surface, and deleting the area gives the host its floor back. A host that is deleted leaves the area as a floor on its own.
 *
 *   AREA_DEFAULTS (our own starting figures, not from a standard) · areaHost(w, storey, points) → host | null
 *   placeFloorArea({ storey, points, step, thickness, kind, edge, guid }) → op · changeFloorArea(guid, { step, edge }) → op
 *   Errors: model.err.fa.nohost, model.err.fa.overlap, model.err.fa.step
 */
import { op } from './model-ops.js';
import { readDrawnFloors, writeDrawnFloor, writeFloorShape, polyProblem, AREA_PSET } from './model-floors.js';
import { hatchOwners } from './hatch.js';   // 0.12 DOME.29
import { hostsOf, readShafts, addShaft, changeShaft, removeShafts } from './slab-openings.js';
import { overlapArea, absArea } from './spaces-geom.js';
import { readLevels } from './model-levels.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';

export { AREA_PSET };
export const AREA_DEFAULTS = { step: -304.8, edge: 25, kind: '' };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const WITHIN = 0.98;   // the share of the outline that must lie on the floor (an area drawn to a wall face may touch its edge)

/** Is the outline wholly on this floor (its openings apart)? */
export function liesOn(host, points) {
  const A = absArea(points);
  const inHoles = (host.outline.holes || []).reduce((s, h) => s + overlapArea(h, points), 0);
  return A > 0 && overlapArea(host.outline.poly, points) - inHoles >= WITHIN * A;
}
/** The floor an area drawn here would be cut from: of this level's floors that hold the whole outline, the smallest (an area inside an area is cut from the inner one). */
export function areaHost(w, storey, points, hosts = hostsOf(w), not = '') {
  return hosts.filter((h) => (h.kind === 'floor' || h.kind === 'drawnfloor') && h.storey === storey && h.guid !== not && liesOn(h, points))
    .sort((a, b) => absArea(a.outline.poly) - absArea(b.outline.poly) || b.z1 - a.z1)[0] || null;
}
/** Refuse an area outline that runs onto another area cut from the same floor. */
function clearOfOthers(floors, guid, hostGuid, points) {
  if (floors.some((f) => f.guid !== guid && f.fa && f.fa.host === hostGuid && overlapArea(f.points, points) > 1000)) refuse('model.err.fa.overlap');
}
function psetRows(w, fa) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  return [['Host', 'IFCIDENTIFIER', fa.host], L('Step', fa.step), L('EdgeThickness', fa.edge), L('HostTop', fa.hostTop), L('HostBottom', fa.hostBottom)];
}
/** The area's surface and edge faces from its host as it is now, written. */
function writeArea(w, f) {
  w.upsertPset(f.id, AREA_PSET, psetRows(w, f.fa));
  writeFloorShape(w, f);
}

export function placeFloorArea(spec) {
  const s = { ...AREA_DEFAULTS, ...spec, points: spec.points.map((q) => [q[0], q[1]]) };
  return op((w) => {
    const pr = polyProblem(s.points);
    if (pr) refuse(pr);
    if (!(Math.abs(s.step) >= 1 && Math.abs(s.step) <= 10000)) refuse('model.err.fa.step');
    const storey = w.byGuid(s.storey);
    if (!storey) refuse('model.err.nolevel');
    const hosts = hostsOf(w), lv = readLevels(w).find((l) => l.id === storey), host = areaHost(w, storey, s.points, hosts);
    if (!host) refuse('model.err.fa.nohost');
    clearOfOthers(readDrawnFloors(w), '', host.guid, s.points);
    const hostTop = host.z1 - lv.elevation, hostBottom = host.z0 - lv.elevation;
    const hostDrawn = host.kind === 'drawnfloor' ? readDrawnFloors(w).find((f) => f.guid === host.guid) : null;
    const kind = s.kind || hostDrawn?.kind || 'concrete';
    const r = writeDrawnFloor(w, { storey: s.storey, points: s.points, kind, use: 'floor', thickness: s.thickness > 0 ? s.thickness : host.thickness, offset: hostTop + s.step, guid: s.guid });
    const f = readDrawnFloors(w).find((x) => x.id === r.id);
    writeArea(w, { ...f, fa: { host: host.guid, step: s.step, edge: s.edge, hostTop, hostBottom } });
    const l = w.touch(r.id); const nm = w.L(tr(s.step > 0 ? 'model.fa.raised' : 'model.fa.sunk')); l.Name = nm; l.ObjectType = nm; w.write(l);
    return r;
  });
}

export function changeFloorArea(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const f = readDrawnFloors(w).find((x) => x.guid === guid);
    if (!f?.fa) refuse('model.err.fl.none');
    const fa = { ...f.fa };
    if (c.step !== undefined) { if (!(Math.abs(c.step) >= 1 && Math.abs(c.step) <= 10000)) refuse('model.err.fa.step'); fa.step = c.step; }
    if (c.edge !== undefined) { if (!(c.edge >= 3 && c.edge <= 500)) refuse('model.err.length'); fa.edge = c.edge; }
    writeArea(w, { ...f, fa, offset: fa.hostTop + fa.step });
    const l = w.touch(f.id); const nm = w.L(tr(fa.step > 0 ? 'model.fa.raised' : 'model.fa.sunk')); l.Name = nm; l.ObjectType = nm; w.write(l);
    return { id: f.id, ids: [f.id] };
  });
}

/** After every change (inside the change's own undo step). → the number of things put right. */
export function syncFloorAreas(w) {
  const areas = readDrawnFloors(w).filter((f) => f.fa);
  const hatches = hatchOwners(w);   // 0.12 DOME.29: a hatch's cut is owned by the hatch (hatch.js), not by an area
  const cuts = readShafts(w).filter((s) => s.owner && !hatches.has(s.owner));
  if (!areas.length && !cuts.length) return 0;
  let n = 0;
  const done = new Set();
  // an outer area before the areas cut into it: each follows the floor under it as it is by then
  const depth = (f, seen = new Set()) => { const h = areas.find((x) => x.guid === f.fa.host); if (!h || seen.has(f.guid)) return 0; seen.add(f.guid); return 1 + depth(h, seen); };
  const levels = readLevels(w);
  let hosts = null;
  for (const a0 of areas.slice().sort((a, b) => depth(a) - depth(b))) {
    hosts ||= hostsOf(w);
    let a = readDrawnFloors(w).find((x) => x.guid === a0.guid);
    const host = hosts.find((h) => h.guid === a.fa.host && h.storey === a.storey);
    const mine = cuts.filter((s) => s.owner === a.guid);
    if (!host) continue;   // its floor is gone: it stays as a floor on its own (its cut is dropped below)
    const lv = levels.find((l) => l.id === a.storey);
    const hostTop = host.z1 - lv.elevation, hostBottom = host.z0 - lv.elevation;
    if (Math.abs(hostTop - a.fa.hostTop) > 0.05 || Math.abs(hostBottom - a.fa.hostBottom) > 0.05 || Math.abs(a.offset - (hostTop + a.fa.step)) > 0.05) {
      a = { ...a, fa: { ...a.fa, hostTop, hostBottom }, offset: hostTop + a.fa.step };
      writeArea(w, a); hosts = null; n++;
    }
    const cut = mine[0];
    if (!cut) { addShaft(w, { kind: 'vertical', storey: lv.guid, points: a.points, host: a.fa.host, owner: a.guid, name: tr('model.fa.cut') }); n++; }
    else if (!samePoints(cut.points, a.points)) { changeShaft(w, cut.guid, { points: a.points }); n++; }
    if (cut) done.add(cut.guid);
  }
  const stray = cuts.filter((s) => !done.has(s.guid)).map((s) => s.guid);
  if (stray.length) n += removeShafts(w, stray);
  return n;
}
function samePoints(a, b) {
  if (a.length !== b.length) return false;
  return a.every((p) => b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05));
}

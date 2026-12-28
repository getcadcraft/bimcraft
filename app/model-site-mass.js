/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-mass.js — a building mass from CivilCraft's site study, developed into a BimCraft building (0.7 LC.1 B2, session
 * `massing`). No DOM: bin/test-bimcraft.mjs --mass07 runs it in Node.
 *
 * CivilCraft's "Masses as IFC" (civilcraft/dev/ifc-massing.js) writes, per mass, an IfcBuilding with one IfcBuildingStorey per
 * floor and ONE IfcBuildingElementProxy whose shape is the footprint extruded to the roof, with the property set CadCraft_SiteMass
 * (MassId, Use, Floors, FloorHeight, Height, GroundFloorLevel, FootprintArea, GrossFloorArea, BaseOnSlope, Ground, Parcel).
 *
 *   readMasses(w) → [{ id, guid, name, massId, use, floors, floorHeight (mm), gfa / footprint (m²), base, parcel, building,
 *                      storeys [storey ids, lowest first], pts (the footprint in world mm, counter-clockwise) }]
 *   developMass({ guid, typeKey }) → op     the proxy becomes what it stands for, in ONE undo step: on every storey of its building
 *       walls round the footprint (the footprint is the walls' outer face; each wall follows the level above, the top one has
 *       the floor height) and a floor slab under the whole building; the building keeps the mass's pset (CadCraft_SiteMass, plus
 *       Developed = true) so the study stays traceable; the proxy is removed. A flat roof only when asked (`roof`, 0.15 MW.695); a neighbor
 *       mass (site-place.js) first gets its own building and levels.
 *   Errors: model.err.mass.none (no such mass), model.err.mass.nostoreys, model.err.mass.shape.
 */
import { op, settleFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { buildShellIn, gableEnds } from './building-from-numbers.js';   // MW.966: Develop uses the generator
import { addBuilding, buildingsOf, storeyNames, uniqueBuildingName } from './building-add.js';
import { ids, val, apply4, readOwnPset } from './ifc-util.js';
import { scaleT } from './model-write.js';
import { ringArea as area } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { readCage, limitOfCage, sliceAt, zRange } from './mass-cage.js';   // MW.1366
import { developFreeIn } from './mass-link.js';

export const MASS_PSET = 'CadCraft_SiteMass';
/** MW.966: what a city model said about a building (cityjson-mass.js writes it on the mass). */
export const CITY_PSET = 'CadCraft_CityModel';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

/** The footprint of a proxy: its extruded profile's outline, world mm. */
function footprintOf(w, id) {
  const line = w.api.GetLine(w.mid, id, true);
  const reps = line.Representation?.Representations || [];
  for (const r of reps) for (let it of r.Items || []) {
    while (it.FirstOperand) it = it.FirstOperand;   // MW.375: a cutting solid keeps inside or adds round the mass's own solid
    const curve = it.SweptArea?.OuterCurve;
    if (!curve?.Points) continue;
    const local = curve.Points.map((p) => (p.Coordinates || []).map((c) => Number(val(c)) * w.unitMm)).filter((q) => q.length >= 2);
    const lp = line.ObjectPlacement?.value ?? line.ObjectPlacement?.expressID;
    const M = lp ? scaleT(w.api.GetWorldTransformMatrix(w.mid, lp), w.unitMm) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    let pts = local.map((q) => apply4(M, q[0], q[1], 0)).map((q) => [q[0], q[1]]);
    if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts = pts.slice(0, -1);   // a closed polyline repeats its first point
    return pts;
  }
  return null;
}

/** pset property Solid (mass-options.js reshapeOption) -> [{ pts, z0, h }] or null. */
function solidOfPset(ps) {
  const txt = String(ps?.Solid ?? '').trim();
  if (!txt) return null;
  try {
    const a = JSON.parse(txt);
    if (a && a.cage) return null;   // MW.1366: a freeform mass (cageOfPset)
    const list = (Array.isArray(a) ? a : []).map((b) => ({ pts: (b.p || []).map((q) => [Number(q[0]), Number(q[1])]), z0: Number(b.z) || 0, h: Number(b.h) }));
    return list.length && list.every((b) => b.pts.length >= 3 && b.pts.every((q) => q.every(Number.isFinite)) && b.h > 0) ? list : null;
  } catch (e) { return null; }
}

/** MW.1366: the freeform cage of pset property Solid, or null. */
function cageOfPset(ps) {
  const txt = String(ps?.Solid ?? '').trim();
  if (!txt.startsWith('{')) return null;
  try { return readCage(JSON.parse(txt).cage); } catch (e) { return null; }
}
/** The largest outline on the ground of a freeform mass: what stands for its footprint. */
export function cageFootprint(cage) {
  const m = limitOfCage(cage), [lo] = zRange(m), loops = sliceAt(m, lo + 0.5).loops;
  return loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0] || null;
}

export function readMasses(w) {
  const out = [];
  let levels = null;   // read once there is a mass: a model with none is not gone through for them (FX.1315)
  for (const id of ids(w.api, w.mid, 'IFCBUILDINGELEMENTPROXY')) {
    const ps = readOwnPset(w.api, w.mid, id, MASS_PSET);
    if (!ps) continue;
    levels ||= readLevels(w);
    let pts = footprintOf(w, id);
    const solid = solidOfPset(ps);   // 0.14 MW.594: a mass whose faces were pulled (a faceted BREP) says its bodies here
    if (solid) pts = solid[0].pts.map((q) => q.slice());
    const cage = cageOfPset(ps);
    if (cage) pts = cageFootprint(cage);
    if (!pts || pts.length < 3) continue;
    if (area(pts) < 0) pts = pts.reverse();
    const building = w.storeyOfId(id);
    const mine = new Set();
    for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r.RelatingObject?.value === building) for (const h of r.RelatedObjects || []) mine.add(h.value);
    }
    const line = w.api.GetLine(w.mid, id, false);
    out.push({
      id, guid: val(line.GlobalId), name: val(line.Name) || '', massId: String(ps.MassId || ''), use: String(ps.Use || ''), floors: Math.round(Number(ps.Floors) || 0),
      floorHeight: (Number(ps.FloorHeight) || 0) * w.unitMm, footprint: Number(ps.FootprintArea) || 0, gfa: Number(ps.GrossFloorArea) || 0,
      base: String(ps.BaseOnSlope || ''), parcel: String(ps.Parcel || ''), building, storeys: levels.filter((l) => mine.has(l.id)).map((l) => l.id), pts, solid, cage,
      // 0.15 MW.695: a neighboring building fetched from the map sits on the site with no storeys until it is developed
      neighbor: ps.Neighbor === 'yes', roofKind: String(ps.RoofKind || ''), pitch: Number(ps.RoofPitch) || 0, attrs: w.readPset(id, CITY_PSET), height: (Number(ps.Height) || 0) * w.unitMm, heightFrom: String(ps.HeightFrom || ''), source: String(ps.Source || ''), key: String(ps.Key || ''),
    });
  }
  return out;
}

/** A point inside a (possibly concave) polygon: the middle of the widest stretch of the scan line through its centre. */
export function insidePoint(P) {
  const ys = P.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let best = null;
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const y = y0 + (y1 - y0) * f, xs = [];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) if (!best || xs[k + 1] - xs[k] > best.w) best = { w: xs[k + 1] - xs[k], p: [(xs[k] + xs[k + 1]) / 2, y] };
  }
  return best ? best.p : [P[0][0], P[0][1]];
}

/** 0.15 MW.695: a neighbor mass gets its own IfcBuilding with one level a floor, standing where the mass stands. */
function ownBuilding(w, m) {
  const lp = w.api.GetLine(w.mid, m.id, false).ObjectPlacement?.value;
  const z = lp ? scaleT(w.api.GetWorldTransformMatrix(w.mid, lp), w.unitMm)[14] : 0;
  const site = ids(w.api, w.mid, 'IFCSITE')[0];
  const sp = site === undefined ? null : w.api.GetLine(w.mid, site, false).ObjectPlacement?.value;
  const z0 = z - (sp ? scaleT(w.api.GetWorldTransformMatrix(w.mid, sp), w.unitMm)[14] : 0);
  const have = buildingsOf(w).map((b) => b.name);
  const name = uniqueBuildingName(have, m.name);
  const used = readLevels(w).map((l) => l.name);
  const n = Math.max(1, m.floors), fh = m.floorHeight > 0 ? m.floorHeight : 3000;
  const names = storeyNames(used, name, Array.from({ length: n }, (_, k) => ({ name: 'Level ' + (k + 1) })));   // i18n-ignore: IFC file data, as the other levels are named
  const made = addBuilding(w, { name, content: true, levels: names.map((nm, k) => ({ name: nm, elevation: z0 + k * fh, height: fh })) });
  return { building: made.id, storeys: made.storeys.map((s) => s.id) };
}

export function developMass({ guid, typeKey = 'ext-2x6', roof = false }) {
  const freeInfo = {};
  const run = op((w) => {
    let m = readMasses(w).find((x) => x.guid === guid);   // (a proxy is not among the classes byGuid indexes)
    if (!m) refuse('model.err.mass.none');
    const proxy = m.id;
    if (m.neighbor && !m.storeys.length && m.pts.length >= 3) m = { ...m, ...ownBuilding(w, m) };
    if (!m.storeys.length) refuse('model.err.mass.nostoreys');
    if (m.pts.length < 3 || Math.abs(area(m.pts)) < 1) refuse('model.err.mass.shape');
    if (m.cage) return developFreeIn(w, m, { wallType: typeKey, info: freeInfo });   // MW.1366: walls, floors and roof on its faces
    const levels = readLevels(w).filter((l) => m.storeys.includes(l.id));
    // MW.966: a roof only when asked, of the kind the mass states (a city model's), else flat (change it in Properties). A kind this footprint cannot take falls back.
    let kind = roof ? m.roofKind || 'flat' : '';
    if (kind === 'gable' && m.pts.length !== 4 && !gableEnds(m.pts).length) kind = 'hip';
    const made = buildShellIn(w, { levels, pts: m.pts, topHeight: m.floorHeight, wallType: typeKey, roof: kind, pitch: m.pitch || 30, overhang: m.roofKind ? 300 : 0 });
    const { walls, floors, roofs } = made;
    if (m.attrs) w.upsertPset(m.building, CITY_PSET, Object.entries(m.attrs).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, 'IFCLABEL', String(v)]));
    // the building keeps the study's numbers; the proxy has done its work
    w.upsertPset(m.building, MASS_PSET, [['MassId', 'IFCLABEL', m.massId], ['Use', 'IFCLABEL', m.use], ['Floors', 'IFCINTEGER', m.floors], ['Developed', 'IFCBOOLEAN', true], ['BaseOnSlope', 'IFCLABEL', m.base], ['Parcel', 'IFCLABEL', m.parcel],
      ...(m.neighbor ? [['Source', 'IFCLABEL', m.source], ['HeightFrom', 'IFCLABEL', m.heightFrom], ['Key', 'IFCLABEL', m.key]] : [])]);
    w.dropProduct([proxy]);
    return { id: walls[0] ?? null, ids: [...walls, ...floors, ...roofs], made: new Map() };
  });
  run.info = freeInfo;   // MW.1366: a freeform mass says here what was made and what was not
  return run;
}

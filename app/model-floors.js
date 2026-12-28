/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-floors.js — floors and slabs of any shape (0.6 DF.18, session `bim-draw`): an outline drawn by hand (balconies,
 * cantilevers, landings), with openings cut in it. No DOM: bin/test-bimcraft.mjs --draw06 runs it in Node. Plan millimetres
 * in the storey's own axes.
 *
 * A drawn floor is IfcSlab (.FLOOR., or .LANDING.) contained in its level, placed at the level; Body = its outline swept down
 * from its top (Offset above the level) by its thickness. Each opening is an IfcOpeningElement in the slab's placement, its
 * outline swept through the whole thickness, IfcRelVoidsElement (cc-ifc cuts it). The material, Pset_SlabCommon,
 * Qto_SlabBaseQuantities (Width = thickness, Perimeter, GrossArea, NetArea, GrossVolume, NetVolume), CadCraft_DrawnFloor
 * (Points "x,y;…", Kind wood | concrete, Use floor | landing | roof, Thickness, Offset) and CadCraft_FloorOpening (Points) on each
 * opening. Unlike the floors that follow rooms (model-slabs.js), a drawn floor stays where it was drawn.
 *
 *   polyProblem(points) → lang key | null   fewer than 3 corners, crossing itself, or almost no area
 *   inside(poly, hole) → bool                every corner of `hole` inside `poly` and no edges crossing
 *   readDrawnFloors(w, storey?) → [{ id, guid, storey, points, kind, use, thickness, offset, area, openings: [{ id, guid,
 *                                   points }] }]
 *   placeDrawnFloor({ storey, points, kind, use, thickness, offset }) → op · changeDrawnFloor(guid, { kind, use, thickness,
 *   offset, points }) → op · addFloorOpening(guid, points) → op · removeFloorOpenings(guids) → op · removeDrawnFloors(guids) → op
 *   removeDrawn(guids) → op: walls (with their doors and windows), doors, windows and these floors by GlobalId, one undo step
 *   Errors: model.err.fl.shape (not a usable outline), model.err.fl.hole (an opening outside the floor or crossing its edge or
 *   another opening), model.err.fl.thick.
 */
import { op, settleFor } from './model-ops.js';
import { readWalls, deleteWalls } from './model-walls.js';
import { readOpenings, deleteOpenings } from './model-openings.js';
import { FLOOR_KINDS } from './model-slabs.js';
import { assignType, releaseType, typeTotal } from './element-types.js';   // 0.10 BK.24 (bk-r3-types-10): a drawn floor takes a layered floor type
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { readFrame, writeFrame, bodyItems as frameItems, cleanFrame } from './floor-frame.js';   // 0.12 DOME.30: a floor framed with joists
import { t as tr } from './i18n.js';
import { say } from './outside-words.js';   // 0.16 MW.1586: the Balcony and Canopy uses
import { ruleOf } from './quantity-method.js';   // 0.10 BK.42 (bk-measure-10): the project's measurement method; null under the default
import { outlineArea } from './quantities/rules.js';   // BK.11 (bk-quantities-10): the one stated measuring rule, shared with the schedules and TakeoffCraft
import { ringArea as area } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { groundLookup, readTerrain } from './res-terrain.js';   // 0.16 MW.1182: a floor's top on the ground
import { addGroundFollower, addLevelFollower } from './ground-followers.js';
import { syncFloorFalls, bodyItem } from './floor-falls-model.js';
import { readShape, writeShape, carryShape, checkShape, cannotShape, solidOf } from './floor-shape.js';   // MW.1655: the slab shaped by points
import { syncHeadroomCuts } from './stair-ramp-cuts.js';

export const DRAWN_PSET = 'CadCraft_DrawnFloor', OPENING_PSET = 'CadCraft_FloorOpening', AREA_PSET = 'CadCraft_FloorArea';   // AREA_PSET: a raised or sunk area (floor-areas.js, 0.12.1 DOME.20)
const areaOf = (w, id) => { const p = w.readPset(id, AREA_PSET); if (!p || !p.Host) return null; const mm = (k) => (Number(p[k]) || 0) * w.unitMm; return { host: String(p.Host), step: mm('Step'), edge: mm('EdgeThickness'), hostTop: mm('HostTop'), hostBottom: mm('HostBottom') }; };
/** The edge faces of a raised or sunk area: [[z0, z1]…] bands between the two floors, and their face area (outline length × heights). */
export function edgeBands(f) {
  if (!f.fa) return [];
  const ab = f.offset - f.thickness, at = f.offset, out = [];
  if (ab - f.fa.hostBottom > 0.5) out.push([f.fa.hostBottom, ab]);   // raised: the side from the floor's underside up to the area's
  if (f.fa.hostTop - at > 0.5) out.push([at, f.fa.hostTop]);          // sunk: the pit's side from the area's surface up to the floor's
  return out;
}
function edgeItems(w, pts, f) {
  const out = [], e = f.fa?.edge > 0 ? f.fa.edge : 25;
  for (const [z0, z1] of edgeBands(f)) for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 1) continue;
    const n = [-(b[1] - a[1]) / d * e, (b[0] - a[0]) / d * e];   // inward (the outline is anticlockwise)
    out.push(w.extrude(w.profile([a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]), z0, z1 - z0));
  }
  return out;
}
/** Use → [name key, IfcSlab PredefinedType]. 0.12 (#1987): a flat roof is a slab drawn with Use roof, written as IfcSlab .ROOF., outside. */
export const FLOOR_USES = { floor: ['model.fl.drawn', 'FLOOR'], landing: ['model.fl.landing', 'LANDING'], roof: ['model.fl.roof', 'ROOF'], balcony: ['model.fl.balcony', 'FLOOR'], canopy: ['model.fl.canopy', 'USERDEFINED'] };
const useOf = (u) => (FLOOR_USES[u] ? u : 'floor');
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const perim = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
function crosses(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function selfCrossing(p) {
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    if (Math.abs(i - j) <= 1 || (i === 0 && j === p.length - 1)) continue;
    if (crosses(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) return true;
  }
  return false;
}
const ccw = (p) => (area(p) < 0 ? p.slice().reverse() : p.slice());
export function polyProblem(points) {
  if (!points || points.length < 3) return 'model.err.fl.shape';
  if (selfCrossing(points) || Math.abs(area(points)) < 10000) return 'model.err.fl.shape';   // under 0.01 m²
  return null;
}
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export function inside(poly, hole) {
  if (!hole.every((q) => inPoly(q, poly))) return false;
  for (let i = 0; i < hole.length; i++) for (let j = 0; j < poly.length; j++) if (crosses(hole[i], hole[(i + 1) % hole.length], poly[j], poly[(j + 1) % poly.length])) return false;
  return true;
}
const ptsText = (p) => p.map((q) => round(q[0], 3) + ',' + round(q[1], 3)).join(';');
const ptsOf = (s) => String(s || '').split(';').map((x) => x.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite));

export function readDrawnFloors(w, storey = null) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCSLAB'); } catch (e) { return out; }
  const so = w.storeyOf(), H = w.hostIndex();
  for (const id of list) {
    const ps = w.readPset(id, DRAWN_PSET);
    if (!ps) continue;
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const line = w.api.GetLine(w.mid, id, false);
    const points = ptsOf(ps.Points).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]);
    const openings = (H.voids.get(id) || []).map((oid) => ({ id: oid, guid: val(w.api.GetLine(w.mid, oid, false)?.GlobalId), points: ptsOf(w.readPset(oid, OPENING_PSET)?.Points).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]) })).filter((o) => o.points.length >= 3);
    out.push({ id, guid: val(line.GlobalId), storey: st, points, kind: ps.Kind === 'concrete' ? 'concrete' : 'wood', use: useOf(ps.Use),
      thickness: Number(ps.Thickness) * w.unitMm, offset: (Number(ps.Offset) || 0) * w.unitMm, area: Math.abs(area(points)), openings, typeKey: ps.TypeKey || '', fa: areaOf(w, id), frame: ps.TypeKey ? null : readFrame(w, id), ...shapeOfSlab(w, id), ...groundOf(w, ps) });
  }
  return out;
}

const shapeOfSlab = (w, id) => { const s = readShape(w, id); return s ? { shape: s } : {}; };

// ---------------------------------------------------------------------------------------------------------- on the ground (MW.1182)
export const GROUND_MEASURES = ['high', 'low', 'mid'];
const SAMPLE_STEP = 500, SAMPLE_MOST = 400;
function groundOf(w, ps) {
  if (ps.GroundTop === undefined) return {};
  if (!(ps.GroundTop === true || /^(\.?T\.?|true)$/i.test(String(ps.GroundTop)))) return { hadGround: true };
  return { ground: { measure: GROUND_MEASURES.includes(ps.GroundMeasure) ? ps.GroundMeasure : 'high', above: (Number(ps.GroundAbove) || 0) * w.unitMm, levelOffset: (Number(ps.GroundLevelOffset) || 0) * w.unitMm, state: String(ps.GroundState || '') } };
}
const centroid = (p) => {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], k = q[0] * r[1] - r[0] * q[1]; a += k; x += (q[0] + r[0]) * k; y += (q[1] + r[1]) * k; }
  return a ? [x / (3 * a), y / (3 * a)] : p[0];
};
/** Where the ground is read under an outline: the corners, the edge middles and a grid about 500 mm apart inside, 400 points at most. */
export function groundSamples(points) {
  const out = [...points];
  for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const room = Math.max(1, SAMPLE_MOST - out.length);
  let step = SAMPLE_STEP;
  while ((Math.floor((x1 - x0) / step) + 1) * (Math.floor((y1 - y0) / step) + 1) > room) step *= 1.2;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inPoly([x, y], points)) out.push([x, y]);
  return out.slice(0, SAMPLE_MOST);
}
/** The ground height under an outline as `measure` asks ('high' | 'low' | 'mid'), from the level; null where no sample found ground. */
export function groundUnder(points, measure, ground) {
  const hit = groundSamples(points).map((p) => ({ p, z: ground(p[0], p[1]) })).filter((x) => x.z !== null && Number.isFinite(x.z));
  if (!hit.length) return null;
  if (measure === 'low') return Math.min(...hit.map((x) => x.z));
  if (measure !== 'mid') return Math.max(...hit.map((x) => x.z));
  const c = centroid(points), at = ground(c[0], c[1]);
  if (at !== null && Number.isFinite(at)) return at;
  return hit.reduce((a, b) => (Math.hypot(a.p[0] - c[0], a.p[1] - c[1]) <= Math.hypot(b.p[0] - c[0], b.p[1] - c[1]) ? a : b)).z;
}
/** The top a floor on the ground should have → { offset, state: 'ok' | 'noground' } or null (the ground cannot be read now: keep it). */
function groundTop(w, f) {
  const ground = groundLookup(w, f.storey ?? w.storeyOf().get(f.id));
  if (!ground) {
    let has = false;
    try { has = !!readTerrain(w); } catch (e) { has = false; }
    return has ? null : { offset: f.offset, state: 'noground' };
  }
  const z = groundUnder(f.points, f.ground.measure, ground);
  return z === null ? { offset: f.offset, state: 'noground' } : { offset: Math.round((z + f.ground.above) * 100) / 100, state: 'ok' };
}
/** How far the ground lies below the underside at the corner where it is lowest (negative: the floor is that far in the ground); null outside the ground. */
export function gapUnderCorner(w, f) {
  const ground = groundLookup(w, f.storey);
  if (!ground) return null;
  const zs = f.points.map((p) => ground(p[0], p[1])).filter((z) => z !== null && Number.isFinite(z));
  return zs.length ? f.offset - f.thickness - Math.min(...zs) : null;
}
/** Floors whose top is on the ground are set again after the ground or a pad changed (res-terrain.js, same undo step). → how many moved. */
export function rebuildFloorsOnGround(w) {
  let n = 0;
  let list = [];
  try { list = readDrawnFloors(w).filter((f) => f.ground); } catch (e) { return 0; }
  for (const f of list) {
    const r = groundTop(w, f);
    if (!r || (Math.abs(r.offset - f.offset) < 0.01 && r.state === f.ground.state)) continue;
    writeFloorShape(w, f);
    n++;
  }
  if (n) { syncFloorFalls(w); syncHeadroomCuts(w); }   // the finish with its falls, and the cuts over stairs, follow the floor as after a typed top
  return n;
}
addGroundFollower(rebuildFloorsOnGround);
addLevelFollower(rebuildFloorsOnGround);

/** Shape, quantities and sets of a drawn floor (its openings' shapes follow its thickness). */
export function writeFloorShape(w, f) {   // 0.12.1 DOME.13: exported for the Dome add-on (its floors with a stair hole)
  if (!(f.thickness >= 10)) refuse('model.err.fl.thick');
  const pts = ccw(f.points);
  let fit = null;   // MW.1182: a top on the ground is read again wherever the floor is written (typed, moved, reshaped, ground changed)
  if (f.ground && !f.fa) { fit = groundTop(w, f); if (fit) f = { ...f, offset: fit.offset }; }
  const fr = f.fa || f.typeKey ? null : cleanFrame(f.frame);   // 0.12 DOME.30: framed = sheathing + joists in the same total thickness (not for a raised or sunk area or a typed floor)
  const holes0 = (f.openings || []).map((h) => ccw(h.points));
  // MW.1655: a slab shaped by points is one triangulated body in place of the extrusion; a changed outline keeps what still lies on it
  let shape = null, solid = null;
  if (f.shape && !cannotShape(f)) {
    const g = { ...f, points: pts, openings: f.openings || [] };
    const s = carryShape(f.shape, f.shape.rings, g);
    const r = checkShape(s, g);
    if (r.err) throw Object.assign(new Error(r.err.key), { key: r.err.key });
    shape = r.clean;
    solid = solidOf({ ...g, shape });
  }
  if (solid) {
    const { item, type } = bodyItem(w, solid.closed);
    w.setShape(f.id, [w.rep('body', 'Body', type, [item])]);
  } else w.setShape(f.id, [w.rep('body', 'Body', 'SweptSolid', [...(fr ? frameItems(w, pts, holes0, { offset: f.offset, thickness: f.thickness, frame: fr }) : [w.extrude(w.profile(pts), f.offset - f.thickness, f.thickness)]), ...edgeItems(w, pts, f)])]);
  writeShape(w, f.id, shape, [pts, ...holes0]);
  writeFrame(w, f.id, pts, holes0, { offset: f.offset, thickness: f.thickness, frame: fr });
  if (f.fa) w.upsertPset(f.id, AREA_PSET, [['EdgeFaceArea', 'IFCAREAMEASURE', round(perim(pts) * edgeBands(f).reduce((s, [a, b]) => s + b - a, 0) / 1e6, 6)]]);
  const holes = f.openings || [];
  const A = Math.abs(area(pts)), hArea = outlineArea(A, holes.map((h) => Math.abs(area(h.points))), ruleOf(w, 'floor')).deductions;   // BK.11: the shared rule
  w.upsertQto(f.id, 'Qto_SlabBaseQuantities', [['Width', 'length', f.thickness], ['Perimeter', 'length', perim(pts)], ['GrossArea', 'area', A], ['NetArea', 'area', A - hArea], ['GrossVolume', 'volume', solid ? solid.grossVolume : A * f.thickness], ['NetVolume', 'volume', solid ? solid.volume : (A - hArea) * f.thickness]]);
  w.upsertPset(f.id, DRAWN_PSET, [['Points', 'IFCTEXT', ptsText(pts.map((q) => [w.u(q[0]), w.u(q[1])]))], ['Kind', 'IFCLABEL', f.kind], ['Use', 'IFCLABEL', f.use],
    ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.thickness))], ['Offset', 'IFCLENGTHMEASURE', round(w.u(f.offset))], ...(f.typeKey !== undefined && (f.typeKey || f.hadType) ? [['TypeKey', 'IFCIDENTIFIER', f.typeKey || '']] : []),
    ...(f.ground && !f.fa ? [['GroundTop', 'IFCBOOLEAN', true], ['GroundMeasure', 'IFCLABEL', f.ground.measure], ['GroundAbove', 'IFCLENGTHMEASURE', round(w.u(f.ground.above || 0))], ['GroundLevelOffset', 'IFCLENGTHMEASURE', round(w.u(f.ground.levelOffset || 0))], ['GroundState', 'IFCLABEL', fit?.state || f.ground.state || 'ok']]
      : f.hadGround ? [['GroundTop', 'IFCBOOLEAN', false]] : [])]);
  const [cut0, cutH] = cutSpan(f, solid);
  for (const h of holes) w.setShape(h.id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(ccw(h.points)), cut0, cutH)])]);
  if (solid) w.upsertPset(f.id, 'CadCraft_SlabShapeSizes', [['Thinnest', 'IFCPOSITIVELENGTHMEASURE', round(w.u(solid.thinnest))], ['Thickest', 'IFCPOSITIVELENGTHMEASURE', round(w.u(solid.thickest))]]);
}
/** From where and how far an opening's solid reaches: through the whole slab, a shaped one too. */
function cutSpan(f, solid) {
  const lo = solid ? Math.min(f.offset - f.thickness, solid.zMin - f.thickness) : f.offset - f.thickness;
  const hi = solid ? Math.max(f.offset, solid.zMax) : f.offset;
  return [lo - 10, hi - lo + 20];
}
export function writeOpening(w, f, points, guid) {   // 0.12.1 DOME.13: exported for the Dome add-on
  const fl = w.api.GetLine(w.mid, f.id, false);
  const opl = w.make('IFCLOCALPLACEMENT', w.H(fl.ObjectPlacement.value), w.H(w.axis3(0, 0, 0, 0)));
  const g = guid || val(w.guid());
  const oid = w.make('IFCOPENINGELEMENT', g, w.ownerHistory(), w.L(tr('model.fl.opening')), null, null, w.H(opl), null, null, ...(w.v4 ? ['OPENING'] : []));
  const [cut0, cutH] = cutSpan(f, f.shape && !cannotShape(f) ? solidOf(f) : null);
  w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(ccw(points)), cut0, cutH)])]);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(f.id), w.H(oid));
  w.upsertPset(oid, OPENING_PSET, [['Points', 'IFCTEXT', ptsText(points.map((q) => [w.u(q[0]), w.u(q[1])]))]]);
  return oid;
}

/** The writer-level body of placeDrawnFloor (D8.3 Copy uses it inside its own op). */
export function writeDrawnFloor(w, spec) {
  const s = { kind: 'concrete', use: 'floor', offset: 0, ...spec, points: spec.points.map((q) => [q[0], q[1]]) };
  {
    const pr = polyProblem(s.points);
    if (pr) refuse(pr);
    const storey = w.byGuid(s.storey);
    if (!storey) refuse('model.err.nolevel');
    const k = FLOOR_KINDS.find((x) => x.key === s.kind) || FLOOR_KINDS[1];
    const T = s.thickness > 0 ? s.thickness : k.t;
    const st = w.api.GetLine(w.mid, storey, false);
    const g = w.gid(s.guid);
    s.guid = g;
    s.use = useOf(s.use);
    const name = w.L(say(FLOOR_USES[s.use][0]));
    const id = w.make('IFCSLAB', g, w.ownerHistory(), name, null, name, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, FLOOR_USES[s.use][1]);
    w.noteGuid(g, id);
    w.contain(id, storey);
    const ty = s.typeKey ? assignType(w, id, 'floor', s.typeKey) : null;   // BK.24: the type gives the thickness and the layers
    if (!ty) w.associateMaterial(id, w.material(tr('model.mat.' + k.mat)));
    w.upsertPset(id, 'Pset_SlabCommon', [['IsExternal', 'IFCBOOLEAN', s.use === 'roof'], ['LoadBearing', 'IFCBOOLEAN', true]]);
    writeFloorShape(w, { id, storey, points: s.points, kind: k.key, use: s.use, thickness: ty ? typeTotal(ty) : T, offset: s.offset, openings: [], typeKey: s.typeKey || '', frame: s.frame || null, ...(s.ground ? { ground: s.ground } : {}), ...(s.shape ? { shape: s.shape } : {}) });
    return { id, ids: [id], made: new Map([[g, id]]) };
  }
}
export function placeDrawnFloor(spec) {
  const s = { ...spec };
  return op((w) => writeDrawnFloor(w, s));
}

/** Turn or mirror a drawn floor and its openings in place (f.pt maps a plan point; 0.12.2 FX.716): inside an op, with a writer. */
export function xformDrawnFloor(w, f, pt) {
  const mv = (pts) => pts.map((q) => pt(q));
  const nf = { ...f, points: mv(f.points), openings: f.openings.map((h) => ({ ...h, points: mv(h.points) })) };
  writeFloorShape(w, nf);
  for (const h of nf.openings) w.upsertPset(h.id, OPENING_PSET, [['Points', 'IFCTEXT', ptsText(ccw(h.points).map((q) => [w.u(q[0]), w.u(q[1])]))]]);
}
/** Move a drawn floor and its openings by (dx, dy) mm (D8.3 Move): inside an op, with a writer. */
export function shiftDrawnFloor(w, f, dx, dy) {
  const mv = (pts) => pts.map((q) => [q[0] + dx, q[1] + dy]);
  const nf = { ...f, points: mv(f.points), openings: f.openings.map((h) => ({ ...h, points: mv(h.points) })) };
  writeFloorShape(w, nf);
  for (const h of nf.openings) w.upsertPset(h.id, OPENING_PSET, [['Points', 'IFCTEXT', ptsText(ccw(h.points).map((q) => [w.u(q[0]), w.u(q[1])]))]]);
}

export function changeDrawnFloor(guid, ch) {
  const c = { ...ch };
  return op((w) => changeDrawnFloorIn(w, guid, c));
}
/** The writer-level body of changeDrawnFloor (element-type-ops.js changes several floors inside one op). */
export function changeDrawnFloorIn(w, guid, c) {
  {
    const f = readDrawnFloors(w).find((x) => x.guid === guid);
    if (!f) refuse('model.err.fl.none');
    const nf = { ...f, ...c, hadType: !!f.typeKey };
    // MW.1182: c.ground = { measure, above } puts the top on the ground (the typed top is kept for the way back), null takes it off
    if (c.ground !== undefined) {
      if (c.ground) nf.ground = { measure: 'high', above: 0, ...(f.ground || { levelOffset: f.offset }), ...c.ground, state: '' };
      else if (f.ground) { nf.ground = null; nf.hadGround = true; if (!Number.isFinite(c.offset)) nf.offset = f.ground.levelOffset; }
    }
    // BK.24: a type swap keeps the floor (outline, openings, GlobalId); '' takes the type off; a typed floor's thickness is its type's
    if (c.typeKey !== undefined) { if (c.typeKey) nf.thickness = typeTotal(assignType(w, f.id, 'floor', c.typeKey)); else releaseType(w, f.id); }
    else if (f.typeKey) nf.thickness = f.thickness;
    if (c.points) { const pr = polyProblem(c.points); if (pr) refuse(pr); if (!f.openings.every((h) => inside(c.points, h.points))) refuse('model.err.fl.hole'); }
    if (c.use && c.use !== f.use) {
      const u = useOf(c.use); nf.use = u;
      const l = w.touch(f.id); l.PredefinedType = FLOOR_USES[u][1]; l.Name = w.L(say(FLOOR_USES[u][0])); l.ObjectType = l.Name; w.write(l);
      if (u === 'roof' || f.use === 'roof') w.upsertPset(f.id, 'Pset_SlabCommon', [['IsExternal', 'IFCBOOLEAN', u === 'roof']]);
    }
    if (c.kind && c.kind !== f.kind) {
      const k = FLOOR_KINDS.find((x) => x.key === c.kind) || FLOOR_KINDS[1];
      const rel = w.materialRel(f.id);
      if (rel) { const r = w.touch(rel.rel); r.RelatingMaterial = w.H(w.material(tr('model.mat.' + k.mat))); w.write(r); }
    }
    if (nf.shape && cannotShape(nf)) refuse(cannotShape(nf));
    writeFloorShape(w, nf);
    return { id: f.id, ids: [f.id] };
  }
}

export function addFloorOpening(guid, points) {
  const pts = points.map((q) => [q[0], q[1]]);
  let og = null;
  return op((w) => {
    const f = readDrawnFloors(w).find((x) => x.guid === guid);
    if (!f) refuse('model.err.fl.none');
    if (polyProblem(pts)) refuse('model.err.fl.shape');
    if (!inside(f.points, pts) || f.openings.some((h) => pts.some((q) => inPoly(q, h.points)) || h.points.some((q) => inPoly(q, pts)))) refuse('model.err.fl.hole');
    if (!og) og = val(w.guid());
    writeOpening(w, f, pts, og);
    writeFloorShape(w, { ...readDrawnFloors(w).find((x) => x.guid === guid) });   // the net quantities
    return { id: f.id, ids: [f.id] };
  });
}

export function removeFloorOpenings(guids) {
  return op((w) => {
    const gone = guids.map((g) => w.byGuid(g) || readDrawnFloors(w).flatMap((f) => f.openings).find((o) => o.guid === g)?.id).filter(Boolean);
    const hosts = readDrawnFloors(w).filter((f) => f.openings.some((o) => gone.includes(o.id)));
    if (gone.length) w.dropProduct(gone);
    for (const f of hosts) writeFloorShape(w, readDrawnFloors(w).find((x) => x.guid === f.guid));
    return { id: hosts[0]?.id ?? null, ids: hosts.map((f) => f.id) };
  });
}

export function removeDrawnFloors(guids) {
  return op((w) => {
    const fs = readDrawnFloors(w).filter((f) => guids.includes(f.guid));
    const list = fs.flatMap((f) => [f.id, ...f.openings.map((o) => o.id)]);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

/**
 * Drawn elements taken away by GlobalId, whatever kind each is: walls (with their doors and windows), doors, windows and
 * floors drawn by outline; any other GlobalId is left alone. One undo step (an add-on's run replacing what it made before).
 * (PR getcadcraft/bimcraft#22, ChimingLu.)
 */
export function removeDrawn(guids) {
  return op((w) => {
    const want = new Set(guids);
    const floors = readDrawnFloors(w).filter((f) => want.has(f.guid));
    if (floors.length) w.dropProduct(floors.flatMap((f) => [f.id, ...f.openings.map((o) => o.id)]));
    const walls = readWalls(w).filter((x) => want.has(x.guid)).map((x) => x.guid);
    const openings = readOpenings(w).filter((o) => want.has(o.guid) && !walls.includes(o.wallGuid)).map((o) => o.guid);
    const storeys = new Set(), hosts = new Set();
    if (openings.length) for (const g of deleteOpenings(w, openings).walls) hosts.add(g);
    if (walls.length) for (const s of deleteWalls(w, walls).storeys) storeys.add(s);
    const left = readWalls(w);
    for (const g of hosts) { const x = left.find((y) => y.guid === g); if (x) storeys.add(x.storey); }
    settleFor(w, storeys, [...hosts]);
    return { id: null, ids: [] };
  });
}

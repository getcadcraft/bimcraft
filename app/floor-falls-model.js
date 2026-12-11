/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-falls-model.js — the finish with falls as an element of its own on a floor by outline (0.14 MW.152). No DOM:
 * bin/test-bimcraft.mjs --falls. Plan millimetres in the storey's axes. The geometry is floor-falls.js.
 *
 * IfcCovering (.FLOORING.) contained in the floor's level, placed at the floor's top (level + its Offset); Body = the closed
 * mesh (IfcTriangulatedFaceSet; IfcFacetedBrep in an IFC2X3 file). CadCraft_FloorFalls: Host (the floor's GlobalId), Fall
 * (rise over run), Least, Limit, Grid, Drains "p:x,y;c:x1,y1,x2,y2" and HostShape (the floor's outline and openings as they
 * were), lengths in the file's unit. The floor itself is not changed.
 * syncFloorFalls(w) runs after every change (spaces-sync.js), inside the change's own undo step: the finish follows its floor's
 * outline, openings, offset and level; a floor moved, turned or mirrored takes its drains with it; a drain left off the floor
 * goes (with the last one the finish goes); a deleted floor takes its finish along. A copy of a floor has no finish.
 *
 *   readFalls(w, storey?) → [{ id, guid, storey, host, falls }]
 *   fallsOf(floor, falls) → floor-falls.js fallsMesh, kept while neither changes
 *   setFalls(floorGuid, falls | null) → op. Errors: model.err.falls.drain, .fall, .least, .limit, .many, model.err.fl.none
 */
import { op } from './model-ops.js';
import { readDrawnFloors } from './model-floors.js';
import { FALLS_PSET, FALLS_DEFAULTS, FALL_RANGE, LEAST_RANGE, MAX_DRAINS, cleanFalls, drainOnFloor, fallsMesh } from './floor-falls.js';
import { round } from './model-write.js';
import { pinGuard } from './pin-core.js';
import { ids, val } from './ifc-util.js';
import { t as tr } from './i18n.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const nums = (s) => String(s).split(',').map(Number);

function drainText(w, drains) {
  const f = (p) => round(w.u(p[0]), 6) + ',' + round(w.u(p[1]), 6);
  return drains.map((d) => (d.kind === 'point' ? 'p:' + f(d.at) : 'c:' + f(d.a) + ',' + f(d.b))).join(';');
}
function drainsOf(w, text) {
  return String(text || '').split(';').map((part) => {
    const [k, rest] = part.split(':'), v = rest ? nums(rest).map((x) => x * w.unitMm) : [];
    if (k === 'p' && v.length === 2 && v.every(Number.isFinite)) return { kind: 'point', at: v };
    if (k === 'c' && v.length === 4 && v.every(Number.isFinite)) return { kind: 'channel', a: [v[0], v[1]], b: [v[2], v[3]] };
    return null;
  }).filter(Boolean);
}
const ringsOf = (floor) => [floor.points, ...floor.openings.map((h) => h.points)];
const shapeText = (w, rings) => rings.map((r) => r.map((p) => round(w.u(p[0]), 4) + ',' + round(w.u(p[1]), 4)).join(';')).join('|');
const ringsFrom = (w, text) => String(text || '').split('|').filter(Boolean).map((r) => r.split(';').map((x) => nums(x).map((v) => v * w.unitMm)));

export function readFalls(w, storey = null) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCOVERING'); } catch (e) { return []; }
  const out = [];
  let so = null;
  for (const id of list) {
    const ps = w.readPset(id, FALLS_PSET);
    if (!ps?.Host) continue;
    so ||= w.storeyOf();
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const mm = (k, d) => (Number(ps[k]) > 0 ? Number(ps[k]) * w.unitMm : d);
    const falls = { fall: Number(ps.Fall) || FALLS_DEFAULTS.fall, least: mm('Least', FALLS_DEFAULTS.least), limit: mm('Limit', FALLS_DEFAULTS.limit), grid: mm('Grid', FALLS_DEFAULTS.grid), drains: drainsOf(w, ps.Drains) };
    if (!falls.drains.length) continue;
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, host: String(ps.Host), falls, shape: String(ps.HostShape || '') });
  }
  return out;
}

const meshes = new Map();
export function fallsOf(floor, falls) {
  const key = JSON.stringify([ringsOf(floor), falls.fall, falls.least, falls.grid, falls.drains]);
  let m = meshes.get(key);
  if (!m) {
    m = fallsMesh(floor.points, floor.openings.map((h) => h.points), falls);
    if (meshes.size > 24) meshes.delete(meshes.keys().next().value);
    meshes.set(key, m);
  }
  return m;
}

/** The mesh as a shape item, in the covering's own axes (mm in). */
function bodyItem(w, closed) {
  const xyz = closed.points.map((p) => p.map((v) => round(w.u(v), 6)));
  if (w.v4) {
    const list = w.make('IFCCARTESIANPOINTLIST3D', xyz, ...(w.x3 ? [null] : []));
    const item = w.make('IFCTRIANGULATEDFACESET', w.H(list), null, w.T('IFCBOOLEAN', true), closed.tris.map((t3) => t3.map((i) => w.T('IFCPOSITIVEINTEGER', i + 1))), null);
    return { item, type: 'Tessellation' };
  }
  const points = xyz.map((p) => w.point3(p[0], p[1], p[2]));
  const faces = closed.tris.map((t3) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', t3.map((i) => w.H(points[i])))), w.T('IFCBOOLEAN', true)))])));
  return { item: w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces))), type: 'Brep' };
}

/** The finish of `floor` written (made when `id` is null) → its express id. */
function write(w, floor, falls, id, guid) {
  const mesh = fallsOf(floor, falls);
  if (!id) {
    const st = w.api.GetLine(w.mid, floor.storey, false);
    const g = w.gid(guid), name = w.L(tr('falls.element'));
    id = w.make('IFCCOVERING', g, w.ownerHistory(), name, null, name, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, floor.offset, 0)), null, null, 'FLOORING');
    w.noteGuid(g, id);
    w.contain(id, floor.storey);
    w.associateMaterial(id, w.material(tr('falls.material')));
  } else {
    const l = w.api.GetLine(w.mid, id, false);
    w.movePlacement(l.ObjectPlacement.value, 0, 0, floor.offset, 0);
  }
  const { item, type } = bodyItem(w, mesh.closed);
  w.styleItem(item, w.surfaceStyle(tr('falls.material'), [0.66, 0.7, 0.72], 0));
  w.setShape(id, [w.rep('body', 'Body', type, [item])]);
  w.upsertPset(id, FALLS_PSET, [['Host', 'IFCIDENTIFIER', floor.guid], ['Fall', 'IFCREAL', falls.fall],
    ['Least', 'IFCPOSITIVELENGTHMEASURE', round(w.u(falls.least))], ['Limit', 'IFCPOSITIVELENGTHMEASURE', round(w.u(falls.limit))], ['Grid', 'IFCPOSITIVELENGTHMEASURE', round(w.u(falls.grid))],
    ['Drains', 'IFCTEXT', drainText(w, falls.drains)], ['HostShape', 'IFCTEXT', shapeText(w, ringsOf(floor))]]);
  w.upsertQto(id, 'Qto_CoveringBaseQuantities', [['GrossArea', 'area', mesh.stats.area], ['NetArea', 'area', mesh.stats.area]]);
  return id;
}

export function setFalls(floorGuid, falls) {
  const f = falls ? { ...FALLS_DEFAULTS, ...falls, drains: falls.drains.map((d) => ({ ...d })) } : null;
  let made = null;
  return op((w) => {
    const floor = readDrawnFloors(w).find((x) => x.guid === floorGuid);
    if (!floor) refuse('model.err.fl.none');
    pinGuard(w, floor.id);
    const have = readFalls(w).filter((x) => x.host === floorGuid);
    if (!f || !f.drains.length) { if (have.length) w.dropProduct(have.map((x) => x.id)); return { id: floor.id, ids: [floor.id] }; }
    if (f.drains.length > MAX_DRAINS) refuse('model.err.falls.many');
    if (!(f.fall >= FALL_RANGE[0] - 1e-12 && f.fall <= FALL_RANGE[1] + 1e-12)) refuse('model.err.falls.fall');
    if (!(f.least >= LEAST_RANGE[0] && f.least <= LEAST_RANGE[1])) refuse('model.err.falls.least');
    const clean = cleanFalls(f, floor.points, floor.openings.map((h) => h.points));
    if (!clean) refuse(f.limit >= 1 && f.limit <= 2000 ? 'model.err.falls.drain' : 'model.err.falls.limit');
    if (!made) made = have[0]?.guid || val(w.guid());
    write(w, floor, clean, have[0]?.id ?? null, made);
    return { id: floor.id, ids: [floor.id] };
  });
}

/** The move, turn or mirror that takes the old rings to the new ones, or null when the outline was reshaped instead. */
export function rigidMap(before, after) {
  const a = before[0], b = after[0];
  if (!a || a.length !== b.length || before.length !== after.length) return null;
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (a.filter((p, i) => d(p, b[i]) < 0.5).length >= 2) return null;   // two corners where they were: it was reshaped
  for (const flip of [1, -1]) {
    const to = flip > 0 ? b : b.slice().reverse();
    // a mirrored ring is wound again, so its corners come back in reverse order
    const u = [a[1][0] - a[0][0], a[1][1] - a[0][1]], v = [to[1][0] - to[0][0], to[1][1] - to[0][1]], lu = Math.hypot(...u);
    if (!lu || Math.abs(lu - Math.hypot(...v)) > 0.5) continue;
    const ang = Math.atan2(v[1], v[0]) - Math.atan2(flip * u[1], u[0]), c = Math.cos(ang), s = Math.sin(ang);
    const T = (p) => { const x = p[0] - a[0][0], y = flip * (p[1] - a[0][1]); return [to[0][0] + c * x - s * y, to[0][1] + s * x + c * y]; };
    if (!a.every((p, i) => d(T(p), to[i]) < 1)) continue;
    if (!before.slice(1).every((r) => after.slice(1).some((q) => q.length === r.length && r.every((p) => q.some((x) => d(T(p), x) < 1))))) continue;
    return T;
  }
  return null;
}

/** After every change (inside the change's own undo step). → the number of finishes put right. */
export function syncFloorFalls(w) {
  const list = readFalls(w);
  if (!list.length) return 0;
  const floors = readDrawnFloors(w);
  let n = 0;
  const seen = new Set();
  for (const x of list) {
    const floor = floors.find((f) => f.guid === x.host);
    if (!floor || seen.has(x.host)) { w.dropProduct([x.id]); n++; continue; }
    seen.add(x.host);
    const lp = w.api.GetLine(w.mid, w.api.GetLine(w.mid, x.id, false).ObjectPlacement.value, false);
    const at = w.api.GetLine(w.mid, lp.RelativePlacement.value, false);
    const z = Number(val(w.api.GetLine(w.mid, at.Location.value, false).Coordinates[2])) * w.unitMm;
    const sameShape = x.shape === shapeText(w, ringsOf(floor));
    if (sameShape && x.storey === floor.storey && Math.abs(z - floor.offset) < 0.05) continue;
    let drains = x.falls.drains;
    if (!sameShape) {
      const T = rigidMap(ringsFrom(w, x.shape), ringsOf(floor));
      if (T) drains = drains.map((d) => (d.kind === 'point' ? { ...d, at: T(d.at) } : { ...d, a: T(d.a), b: T(d.b) }));
      drains = drains.filter((d) => drainOnFloor(d, floor.points, floor.openings.map((h) => h.points)));
    }
    n++;
    if (!drains.length) { w.dropProduct([x.id]); continue; }
    const falls = { ...x.falls, drains };
    if (x.storey !== floor.storey) { w.dropProduct([x.id]); write(w, floor, falls, null, x.guid); }
    else write(w, floor, falls, x.id, x.guid);
  }
  return n;
}

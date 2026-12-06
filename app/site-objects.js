/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: IFC file data (names inside the model); the words people read come from sitelink-bim-ui.js through t() */
/**
 * site-objects.js — the IFC elements a site-link package becomes in BimCraft (0.13 FX.720 P5, lane site-link). No DOM. Each writer makes ONE element per
 * object, a real native element: it is selected, scheduled and saved like any other, and carries CadCraft_SiteLinked (written by sitelink-bim.js).
 *
 *   writers = { wall, road, kerb, lot, fence }      each (pkg, obj, meta, existing) → op     existing = the GlobalId a former package made for this object, or null
 *   removeLocals(guids) → op                                                              the elements of objects the owner removed
 *
 *   wall   IfcWall .USERDEFINED. ObjectType "Retaining wall", tessellated from the wall's path / outer / top / bottom; pset CadCraft_RetainingWall; no CadCraft_Wall,
 *          so the wall tools (readWalls) never treat it as a building wall
 *   road   IfcCivilElement, ObjectType = the part ("Pavement", "Sidewalk" …), tessellated surface, grouped per road in an IfcGroup named for the alignment
 *   kerb   IfcCivilElement, ObjectType "Kerb", tessellated, CadCraft_Kerb (Height, Width, Length) + Qto length
 *   lot    IfcSlab .USERDEFINED. ObjectType "Parking" (its surface, or the outline draped when none) + one IfcAnnotation "ParkingBays" (stall lines as FootPrint curves);
 *          CadCraft_Parking (Region, TableRead, Source, Angle, counts, stall and aisle sizes)
 *   fence  placeFence (fence-bim.js): one IfcRailing, CadCraft_Fence
 * Geometry is in model mm (the package's units × the unit, shifted to the link's origin), world axes, taken into the site's axes as the terrain is.
 */
import * as SL from './sitelink.js';
import { op, siteMap, finishedSurface } from './res-terrain.js';
import { readLevels } from './model-levels.js';
import * as FN from './fence/index.js';
import { round } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { fenceRecord, layoutMm, fenceItems, FENCE_PSET } from './fence-bim.js';

function mergeJournals(a, b) {
  if (!a) return b; if (!b) return a;
  const before = new Map(a.before);
  for (const [k, v] of b.before) if (!before.has(k) && !a.created.includes(k)) before.set(k, v);
  return { ...b, created: [...a.created, ...b.created], before };
}
const UNIT_MM = { m: 1000, ft: 304.8 };
const siteOf = (w) => { try { return ids(w.api, w.mid, 'IFCSITE')[0] ?? null; } catch { return null; } };
const PART_TYPE = { lane: 'Pavement', shoulder: 'Pavement shoulder', gutter: 'Gutter', strip: 'Verge', walk: 'Sidewalk' };
const COLOUR = { wall: [0.62, 0.6, 0.57], road: [0.3, 0.3, 0.32], kerb: [0.72, 0.72, 0.7], lot: [0.36, 0.37, 0.4], bays: [0.95, 0.95, 0.9] };

const frame = (pkg, meta) => {
  const k = UNIT_MM[pkg.units], o = meta.origin || pkg.origin;
  return { k, sx: (pkg.origin.x - o.x) * k, sy: (pkg.origin.y - o.y) * k, sz: (pkg.origin.z - o.z) * k };
};
/** [x, y] relative, package units → world mm. */
const xy = (F) => (p) => [p[0] * F.k + F.sx, p[1] * F.k + F.sy];

function tessellation(w, F, pos, idx) {
  const S = siteMap(w), r6 = (v) => round(w.u(v), 3), n = pos.length / 3, coords = new Array(n);
  for (let i = 0; i < n; i++) coords[i] = S(pos[i * 3] * F.k + F.sx, pos[i * 3 + 1] * F.k + F.sy, pos[i * 3 + 2] * F.k + F.sz).map(r6);
  const list = w.make('IFCCARTESIANPOINTLIST3D', coords, ...(w.x3 ? [null] : []));
  const PI = (k) => w.T('IFCPOSITIVEINTEGER', k), tri = new Array(idx.length / 3);
  for (let i = 0; i < tri.length; i++) tri[i] = [PI(idx[i * 3] + 1), PI(idx[i * 3 + 1] + 1), PI(idx[i * 3 + 2] + 1)];
  return w.make('IFCTRIANGULATEDFACESET', w.H(list), null, w.T('IFCBOOLEAN', false), tri, null);
}
/** A closed prism from a polyline of plan points between two level arrays (a wall): top and bottom at each station, inner path and outer path. */
function wallMesh(F, d) {
  const n = d.path.length, pos = [], idx = [];
  const P = (pt, z) => { pos.push(pt[0], pt[1], z); return pos.length / 3 - 1; };
  const I = d.path.map((p, i) => [P(p, d.top[i]), P(p, d.bottom[i])]), O = d.outer.map((p, i) => [P(p, d.top[i]), P(p, d.bottom[i])]);
  const quad = (a, b, c, e) => idx.push(a, b, c, a, c, e);
  for (let i = 0; i + 1 < n; i++) {
    quad(I[i][0], I[i + 1][0], O[i + 1][0], O[i][0]);      // top
    quad(I[i][1], O[i][1], O[i + 1][1], I[i + 1][1]);      // bottom
    quad(I[i][0], I[i][1], I[i + 1][1], I[i + 1][0]);      // inner face
    quad(O[i][0], O[i + 1][0], O[i + 1][1], O[i][1]);      // outer face
  }
  quad(I[0][0], O[0][0], O[0][1], I[0][1]); quad(I[n - 1][0], I[n - 1][1], O[n - 1][1], O[n - 1][0]);   // ends
  return { pos: Float64Array.from(pos), idx: Uint32Array.from(idx) };
}

/** Make or remake the element of an object: the old one (same GlobalId) is dropped first. → { id, guid } */
function element(w, pkg, obj, existing, cls, objectType, predefined, bodyOf, rgb) {
  const guid = existing || val(w.guid());
  const old = existing ? w.productByGuid(existing) : null;
  if (old != null) w.dropProduct([old]);
  const site = siteOf(w), sl = w.api.GetLine(w.mid, site, false), nm = w.L(obj.name || obj.id);
  const body = bodyOf(w);
  const place = w.H(w.placeAt(sl.ObjectPlacement?.value ?? null, 0, 0, 0, 0));
  const args = [guid, w.ownerHistory(), nm, null, w.L(objectType), place, null, null];
  if (predefined) args.push(predefined);
  const id = w.make(cls, ...args);
  w.noteGuid(guid, id);
  w.contain(id, site);
  if (body) { w.styleItem(body, w.surfaceStyle(objectType, rgb, 0)); w.setShape(id, [w.rep('body', 'Body', 'Tessellation', [body])]); }
  return { id, guid };
}
const result = (made) => ({ id: made[0]?.id ?? null, ids: made.map((m) => m.id), made: new Map(made.map((m) => [m.guid, m.id])) });
const mk = (fn) => (pkg, obj, meta, existing) => op((w) => fn(w, pkg, obj, meta, existing, frame(pkg, meta)));

export const writers = {
  wall: mk((w, pkg, obj, meta, existing, F) => {
    const d = obj.data, m = wallMesh(F, { path: d.path.map(xy(F)), outer: d.outer.map(xy(F)), top: d.top.map((z) => z * F.k + F.sz), bottom: d.bottom.map((z) => z * F.k + F.sz) });
    const e = element(w, pkg, obj, existing, 'IFCWALL', 'Retaining wall', 'USERDEFINED', (ww) => tessellation(ww, { k: 1, sx: 0, sy: 0, sz: 0 }, m.pos, m.idx), COLOUR.wall);
    w.upsertPset(e.id, 'CadCraft_RetainingWall', [['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(d.thickness * F.k))], ['MaxHeight', 'IFCLENGTHMEASURE', round(w.u(d.maxH * F.k))], ['Length', 'IFCLENGTHMEASURE', round(w.u(d.length * F.k))], ['Pad', 'IFCLABEL', d.pad], ['Edge', 'IFCINTEGER', d.edge], ['TopA', 'IFCLENGTHMEASURE', round(w.u(d.top[0] * F.k))], ['TopB', 'IFCLENGTHMEASURE', round(w.u(d.top[d.top.length - 1] * F.k))]]);
    w.upsertQto(e.id, 'Qto_WallBaseQuantities', [['Length', 'length', d.length * F.k], ['Height', 'length', d.maxH * F.k]]);
    return result([e]);
  }),
  road: mk((w, pkg, obj, meta, existing, F) => {
    const d = obj.data, { pos, idx } = SL.decodeMesh(d), type = PART_TYPE[d.part] || d.part;
    const e = element(w, pkg, obj, existing, 'IFCCIVILELEMENT', type, null, (ww) => tessellation(ww, F, pos, idx), COLOUR.road);
    w.upsertPset(e.id, 'CadCraft_RoadPart', [['Part', 'IFCLABEL', d.part], ['Side', 'IFCLABEL', d.side], ['Alignment', 'IFCLABEL', d.alignment.name], ['Length', 'IFCLENGTHMEASURE', round(w.u(d.length * F.k))], ['Area', 'IFCAREAMEASURE', round(d.area * F.k * F.k / 1e6, 3)]]);
    groupUnder(w, 'road:' + d.alignment.id, d.alignment.name, e.id);
    return result([e]);
  }),
  kerb: mk((w, pkg, obj, meta, existing, F) => {
    const d = obj.data, { pos, idx } = SL.decodeMesh(d);
    const e = element(w, pkg, obj, existing, 'IFCCIVILELEMENT', 'Curb', null, (ww) => tessellation(ww, F, pos, idx), COLOUR.kerb);
    w.upsertPset(e.id, 'CadCraft_Kerb', [['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(d.h * F.k))], ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(d.w * F.k))], ['Length', 'IFCLENGTHMEASURE', round(w.u(d.length * F.k))], ['Side', 'IFCLABEL', d.side]]);
    w.upsertQto(e.id, 'Qto_CivilElementBaseQuantities', [['Length', 'length', d.length * F.k]]);
    groupUnder(w, 'road:' + d.alignment.id, d.alignment.name, e.id);
    return result([e]);
  }),
  lot: mk((w, pkg, obj, meta, existing, F) => {
    const d = obj.data, S = siteMap(w), P = xy(F);
    let surface = null;
    if (d.surface) { const m = SL.decodeMesh(d.surface); surface = (ww) => tessellation(ww, F, m.pos, m.idx); }
    else {   // no ground sent: the outline as a flat fan at the link's level
      const n = d.boundary.length, pos = [], idx = [];
      d.boundary.forEach((p) => pos.push(p[0], p[1], 0));
      for (let i = 1; i + 1 < n; i++) idx.push(0, i, i + 1);
      surface = (ww) => tessellation(ww, F, Float64Array.from(pos), Uint32Array.from(idx), false);
    }
    const e = element(w, pkg, obj, existing, 'IFCSLAB', 'Parking', 'USERDEFINED', surface, COLOUR.lot);
    const oo = d.opts;
    w.upsertPset(e.id, 'CadCraft_Parking', [['Region', 'IFCLABEL', d.table.region], ['TableRead', 'IFCBOOLEAN', d.table.read], ['Source', 'IFCTEXT', d.table.source || ''], ['Angle', 'IFCPLANEANGLEMEASURE', oo.angle], ['Traffic', 'IFCLABEL', oo.traffic],
      ['Standard', 'IFCINTEGER', d.counts.s], ['Accessible', 'IFCINTEGER', d.counts.a], ['Van', 'IFCINTEGER', d.counts.v], ['Total', 'IFCINTEGER', d.counts.total],
      ['StallWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(oo.stallW * F.k))], ['StallLength', 'IFCPOSITIVELENGTHMEASURE', round(w.u(oo.stallL * F.k))], ['AisleWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(oo.aisleW * F.k))]]);
    // the bay lines: one annotation of FootPrint curves, its own GlobalId derived from the lot's
    const bayGuid = existing ? bayGuidOf(w, e.guid) : null;
    if (bayGuid != null) w.dropProduct([bayGuid]);
    const site = siteOf(w), sl = w.api.GetLine(w.mid, site, false), g2 = val(w.guid());
    const curves = d.stalls.map((s) => w.H(w.polyline2(s.c.map((p) => { const q = P(p); return S(q[0], q[1], F.sz).slice(0, 2); }), true)));
    const nm = w.L(obj.name + ' bays');
    const aid = w.make('IFCANNOTATION', g2, w.ownerHistory(), nm, null, w.L('ParkingBays'), w.H(w.placeAt(sl.ObjectPlacement?.value ?? null, 0, 0, 0, 0)), null);
    w.noteGuid(g2, aid);
    w.contain(aid, site);
    w.setShape(aid, [w.rep('foot', 'FootPrint', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', curves)])]);
    w.upsertPset(aid, 'CadCraft_ParkingBays', [['Lot', 'IFCLABEL', e.guid], ['Bays', 'IFCINTEGER', d.stalls.length]]);
    return result([e]);
  }),
  fence: mk((w, pkg, obj, meta, existing, F) => {
    const d = obj.data, u = d.units === 'm' ? 1000 : 304.8, lv = readLevels(w)[0];
    if (!lv) throw Object.assign(new Error('model.err.nolevel'), { key: 'model.err.nolevel' });
    const M = w.storeyWorld(lv.id), st = w.api.GetLine(w.mid, lv.id, false), finished = finishedSurface(w);
    const guid = existing || val(w.guid()), old = existing ? w.productByGuid(existing) : null;
    if (old != null) w.dropProduct([old]);
    // plan points in the storey's own frame (mm); the ground is read at each post in world mm and given back relative to the storey's level
    const pts = d.pts.map((p) => [p.x * F.k + F.sx - M[12], p.y * F.k + F.sy - M[13]]);
    const gates = (d.gates || []).map((g) => ({ s: g.s * u, width: g.width * u, name: g.name }));
    const rec = fenceRecord(pts, { id: d.id || 'fc1', name: obj.name, closed: !!d.closed, style: d.style === 'rails' ? 'rails' : 'panel', height: d.height * u, gates });
    const zAt = (xm, ym) => { const z = finished ? finished.elevationAt(xm * 1000 + M[12], ym * 1000 + M[13]) : null; return Number.isFinite(z) ? (z - M[14]) / 1000 : 0; };
    const layout = layoutMm(FN.build(rec, { zAt, units: 'm' }));
    if (!layout.posts.length) throw Object.assign(new Error('fence.err.empty'), { key: 'fence.err.empty' });
    const id = w.make('IFCRAILING', guid, w.ownerHistory(), w.L(obj.name), null, w.L('Fence'), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['USERDEFINED'] : ['NOTDEFINED']));
    w.noteGuid(guid, id);
    w.contain(id, lv.id);
    const items = fenceItems(w, layout, rec), sty = w.surfaceStyle('Fence', [0.42, 0.45, 0.47], 0);
    for (const it of items) w.styleItem(it, sty);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
    const s2 = layout.stats;
    w.upsertPset(id, FENCE_PSET, [['Record', 'IFCTEXT', JSON.stringify(rec)], ['Style', 'IFCLABEL', rec.style], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(rec.height * 1000))],
      ['Posts', 'IFCINTEGER', layout.posts.length], ['Panels', 'IFCINTEGER', rec.style === 'panel' ? layout.panels.length : 0], ['Rails', 'IFCINTEGER', layout.rails.length], ['Gates', 'IFCINTEGER', layout.gates.length],
      ['Length', 'IFCLENGTHMEASURE', round(w.u(s2.length))], ['PanelArea', 'IFCAREAMEASURE', round(s2.panelArea / 1e6, 4)], ['Draped', 'IFCBOOLEAN', !!finished]]);
    return result([{ id, guid }]);
  }),
};

/** The IfcGroup of one road: made on first use (Name = the alignment's, pset CadCraft_RoadGroup.AlignmentId), and the element joins it. */
function groupUnder(w, alignId, name, elementId) {
  let gid = null;
  for (const id of ids(w.api, w.mid, 'IFCGROUP')) { const p = w.readPset(id, 'CadCraft_RoadGroup'); if (p && p.AlignmentId === alignId) { gid = id; break; } }
  if (gid === null) {
    gid = w.make('IFCGROUP', w.guid(), w.ownerHistory(), w.L(name + ' road'), null, w.L('Road'));
    w.upsertPset(gid, 'CadCraft_RoadGroup', [['AlignmentId', 'IFCLABEL', alignId]]);
  }
  for (const rid of ids(w.api, w.mid, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (r.RelatingGroup?.value === gid) { const l = w.touch(rid); l.RelatedObjects = [...l.RelatedObjects, w.H(elementId)]; w.write(l); return gid; }
  }
  w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, [w.H(elementId)], null, w.H(gid));
  return gid;
}
function bayGuidOf(w, lotGuid) {
  try { for (const id of ids(w.api, w.mid, 'IFCANNOTATION')) { const p = w.readPset(id, 'CadCraft_ParkingBays'); if (p && p.Lot === lotGuid) return id; } } catch { /* none */ }
  return null;
}

export function removeLocals(guids) {
  return op((w) => {
    const list = [];
    for (const g of guids) { const id = w.productByGuid(g); if (id != null) { list.push(id); const b = bayGuidOf(w, g); if (b != null) list.push(b); } }
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

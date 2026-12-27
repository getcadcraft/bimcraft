/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words of its own: headings and units come from the caller (model-schedule.js's heads, t(), fmtLen, fmtArea). */
/**
 * imported-docs.js — the documents of an OPENED model, not only a drawn one (suggestion #1993, 2026-11-24). No DOM: tools/bimcraft-test/imported-docs-test.mjs
 * runs it in Node over the public samples. A model from another program has no BimCraft walls, doors or rooms (model-slabs.js readDerived only
 * knows the IfcSpaces BimCraft wrote, with CadCraft_Room), so the Schedules came back empty, Tag Room found no room and the drawing set had one plan.
 * This module reads what such a file DOES have, the same way for every exporter:
 *
 *   areaUnitMm2(api, mid) → mm² per area unit the file states (IfcUnitAssignment AREAUNIT; default m²)
 *   quantityIndex(api, mid) → Map(expressID → { <quantity name>: number })  every IfcElementQuantity value, as the file states it
 *   cutSpaces(model, { M, storey }) → Map(key → { poly, holes, area, perimeter, at })
 *       each IfcSpace of that storey cut level with its own floor, 1000 mm up (half its height when it is lower), in plan mm (M = model-plan.js
 *       viewerToPlan for the storey); the largest closed loop is the room, loops inside it its holes; `at` = a label point inside it
 *   importedRooms({ model, api, mid, M, storey, skip, areaMm2, qto }) → [{ id, key, guid, storey, number, name, poly, holes, area, areaFrom, perimeter, seed, imported }]
 *       the storey's IfcSpaces that BimCraft did not write (`skip`: their expressIDs); number = Name, name = LongName (as model-slabs.js);
 *       area = the file's NetFloorArea (else GrossFloorArea) when it states one, else the cut's (areaFrom 'file' | 'shape')
 *   importedSchedules(ctx) → { doors, windows, walls, rooms }: rows in model-schedule.js's columns for the file's own IfcDoor, IfcWindow, IfcWall
 *       and IfcSpace (the drawn ones are left to model-schedule.js: ctx.skip). Sizes: the element's own attributes (OverallWidth / OverallHeight),
 *       else its quantity set, else measured from its shape (a wall: the smallest rectangle round its plan, its height from the shape) — each row
 *       says which in `from`. ctx = { model, api, mid, unitMm, levels [{ id, name }], planM(storey) → M | null, skip: Set(expressID), fmtLen, fmtArea }
 *   mergeSchedules(all, imp, { fmtLen, fmtArea, t }) appends `imp` to model-schedule.js's result and makes each total again.
 */
import { ids, val } from './ifc-util.js';
import { chainLoops } from './model-plan.js';
import { area as ringArea, perim, labelPoint } from './model-rooms.js';
import { pointInRing } from './geom2d.js';
import { lenFor, unitKey } from './object-units.js';   // 0.13 MU.3: units per object

const SPACE_CUT = 1000;   // mm above the space's own floor
const SI_PREFIX = { KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3 };
const num = (v) => { const x = Number(val(v)); return Number.isFinite(x) ? x : null; };
const safeIds = (api, mid, cls, inh = false) => { try { return ids(api, mid, cls, inh); } catch (e) { return []; } };

/** mm² per area unit of the file (an SI square metre with its prefix, or a converted unit such as the square foot). */
export function areaUnitMm2(api, mid) {
  let assign = null;
  try {
    const proj = safeIds(api, mid, 'IFCPROJECT')[0];
    const p = proj ? api.GetLine(mid, proj, false) : null;
    if (p?.UnitsInContext) assign = api.GetLine(mid, p.UnitsInContext.value, true);
    if (!assign) { const a = safeIds(api, mid, 'IFCUNITASSIGNMENT')[0]; if (a) assign = api.GetLine(mid, a, true); }
  } catch (e) { assign = null; }
  for (const u of assign?.Units || []) {
    if (!u || val(u.UnitType) !== 'AREAUNIT') continue;
    if (u.ConversionFactor) {
      const f = u.ConversionFactor, arr = Array.isArray(f.value) ? f.value : null;
      const v = Number(arr ? val(arr[0]) : val(f.ValueComponent));
      if (Number.isFinite(v) && v > 0) return v * 1e6;
      return /FOOT/i.test(String(val(u.Name) || '')) ? 92903.04 : 1e6;
    }
    const pre = val(u.Prefix), k = pre ? SI_PREFIX[pre] ?? 1 : 1;
    return 1e6 * k * k;
  }
  return 1e6;
}

/** Every quantity the file states, by element: IfcRelDefinesByProperties → IfcElementQuantity → its quantities (Length/Area/Volume/Count/Weight value). */
export function quantityIndex(api, mid) {
  const out = new Map(), qsets = new Set(safeIds(api, mid, 'IFCELEMENTQUANTITY'));
  if (!qsets.size) return out;
  const read = new Map();
  const valuesOf = (qs) => {
    if (read.has(qs)) return read.get(qs);
    const o = {};
    try {
      const l = api.GetLine(mid, qs, false);
      for (const h of l.Quantities || []) {
        const q = api.GetLine(mid, h.value, false), n = q && val(q.Name);
        if (!n) continue;
        const v = num(q.LengthValue ?? q.AreaValue ?? q.VolumeValue ?? q.CountValue ?? q.WeightValue);
        if (v !== null && o[n] === undefined) o[n] = v;
      }
    } catch (e) { /* a quantity set this reader cannot read: none */ }
    read.set(qs, o);
    return o;
  };
  for (const rid of safeIds(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    if (!qsets.has(d)) continue;
    const vals = valuesOf(d);
    for (const h of r.RelatedObjects || []) {
      const cur = out.get(h.value);
      if (!cur) out.set(h.value, { ...vals }); else for (const [k, v] of Object.entries(vals)) if (cur[k] === undefined) cur[k] = v;
    }
  }
  return out;
}

/** expressIDs of the elements BimCraft wrote (any property set named CadCraft_…): the drawn model's own schedules list them, never these. */
export function cadcraftIds(api, mid) {
  const own = new Set(), sets = new Set(), dome = new Set();
  for (const id of safeIds(api, mid, 'IFCPROPERTYSET')) { const l = api.GetLine(mid, id, false), nm = String(val(l?.Name) || ''); if (/^CadCraft_/.test(nm) && !/^CadCraft_(ElementNumbers?|ObjectUnits)$/.test(nm)) { sets.add(id); if (nm === 'CadCraft_Dome') dome.add(id); } }
  if (!sets.size) return own;
  const onlyDome = new Set();   // 0.12 DOME.7: the elements whose only CadCraft_ set is the Dome generator's
  for (const rid of safeIds(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false), def = r?.RelatingPropertyDefinition?.value;
    if (sets.has(def)) for (const h of r.RelatedObjects || []) { if (dome.has(def)) onlyDome.add(h.value); else own.add(h.value); }
  }
  // the dome's other elements stay BimCraft's own; a door or window the Dome generator wrote has no door set of BimCraft's, so no drawn schedule lists it: it is listed as the file's own (with the wall or shell it fills)
  const dw = new Set([...safeIds(api, mid, 'IFCDOOR', true), ...safeIds(api, mid, 'IFCWINDOW', true)]);
  for (const id of onlyDome) if (!own.has(id) && !dw.has(id)) own.add(id);
  return own;
}

/** One triangle against z = h (model-plan.js triCut, the same ordering of an edge's ends so loops close). */
function triCut(X, Y, Z, a, b, c, h, out) {
  const v = [a, b, c], above = v.map((i) => Z[i] > h);
  const n = above.filter(Boolean).length;
  if (n === 0 || n === 3) return;
  const pts = [];
  for (let k = 0; k < 3; k++) {
    const p = v[k], q = v[(k + 1) % 3];
    if (above[k] === above[(k + 1) % 3]) continue;
    const [i, j] = X[p] < X[q] || (X[p] === X[q] && (Y[p] < Y[q] || (Y[p] === Y[q] && Z[p] < Z[q]))) ? [p, q] : [q, p];
    const t = (h - Z[i]) / (Z[j] - Z[i]);
    pts.push(X[i] + (X[j] - X[i]) * t, Y[i] + (Y[j] - Y[i]) * t);
  }
  if (pts.length === 4 && (pts[0] !== pts[2] || pts[1] !== pts[3])) out.push(pts[0], pts[1], pts[2], pts[3]);
}
const ringOf = (flat) => { const r = []; for (let i = 0; i + 1 < flat.length - 2; i += 2) r.push([flat[i], flat[i + 1]]); return r; };

/** Each IfcSpace of a storey, cut in plan. */
export function cutSpaces(model, { M, storey }) {
  const out = new Map();
  for (const b of model.batches || []) {
    if (!b.space || b.storey !== storey) continue;
    const P = b.positions, I = b.indices, E = b.elems, n = P.length / 3;
    const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      X[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; Y[i] = M[1] * x + M[5] * y + M[9] * z + M[13]; Z[i] = M[2] * x + M[6] * y + M[10] * z + M[14];
    }
    for (let r = 0; r < E.ids.length; r++) {
      let zmin = Infinity, zmax = -Infinity;
      for (let v = E.v0[r], ve = E.v0[r] + E.vn[r]; v < ve; v++) { if (Z[v] < zmin) zmin = Z[v]; if (Z[v] > zmax) zmax = Z[v]; }
      if (!(zmax > zmin)) continue;
      const h = zmin + Math.min(SPACE_CUT, (zmax - zmin) / 2), segs = [];
      for (let t = E.t0[r]; t < E.t0[r] + E.tn[r]; t++) triCut(X, Y, Z, I[t * 3], I[t * 3 + 1], I[t * 3 + 2], h, segs);
      if (!segs.length) continue;
      const rings = chainLoops(segs).map(ringOf).filter((q) => q.length >= 3).map((q) => (ringArea(q) < 0 ? q.reverse() : q));
      if (!rings.length) continue;
      rings.sort((a, c) => ringArea(c) - ringArea(a));
      const poly = rings[0], holes = rings.slice(1).filter((q) => pointInRing(q[0][0], q[0][1], poly));
      const prev = out.get(E.ids[r]);
      if (prev && prev.outer >= ringArea(poly)) continue;   // a space in two batches (two colours): the larger piece
      const area = ringArea(poly) - holes.reduce((s, q) => s + ringArea(q), 0);
      out.set(E.ids[r], { poly, holes, area, perimeter: perim(poly) + holes.reduce((s, q) => s + perim(q), 0), at: labelPoint(poly), outer: ringArea(poly) });
    }
  }
  return out;
}

const fileArea = (q, areaMm2) => { if (!q) return null; for (const k of ['NetFloorArea', 'GrossFloorArea']) if (typeof q[k] === 'number' && q[k] > 0) return q[k] * areaMm2; return null; };

/** The storey's IfcSpaces BimCraft did not write, as rooms with an outline. */
export function importedRooms({ model, api, mid, M, storey, skip = new Set(), areaMm2 = null, qto = null }) {
  const kb = model.keyBase || 0, cuts = cutSpaces(model, { M, storey }), out = [];
  areaMm2 ??= areaUnitMm2(api, mid);
  for (const [key, c] of cuts) {
    const id = key - kb;
    if (skip.has(id)) continue;
    const l = api.GetLine(mid, id, false);
    if (!l) continue;
    const fa = fileArea(qto?.get(id), areaMm2);
    out.push({ id, key, guid: val(l.GlobalId) || '', storey, number: val(l.Name) || '', name: val(l.LongName) || '', poly: c.poly, holes: c.holes,
      area: fa ?? c.area, areaFrom: fa !== null ? 'file' : 'shape', shapeArea: c.area, perimeter: c.perimeter, seed: c.at, imported: true });
  }
  out.sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  return out;
}

// --------------------------------------------------------------------------------------------------------------- schedules
/** Plan points of each wanted element (its storey's plan axes), z range: Map(key → { pts: [x, y, …], z0, z1 }). */
export function shapes(model, want, planM) {
  const out = new Map(), Ms = new Map();
  for (const b of model.batches || []) {
    if (b.space) continue;
    const E = b.elems;
    let any = false;
    for (let r = 0; r < E.ids.length && !any; r++) any = want.has(E.ids[r]);
    if (!any) continue;
    if (!Ms.has(b.storey)) Ms.set(b.storey, planM(b.storey));
    const M = Ms.get(b.storey), P = b.positions;
    if (!M) continue;
    for (let r = 0; r < E.ids.length; r++) {
      const key = E.ids[r];
      if (!want.has(key)) continue;
      let s = out.get(key);
      if (!s) out.set(key, (s = { pts: [], z0: Infinity, z1: -Infinity }));
      for (let v = E.v0[r], ve = E.v0[r] + E.vn[r]; v < ve; v++) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        s.pts.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13]);
        const Z = M[2] * x + M[6] * y + M[10] * z + M[14];
        if (Z < s.z0) s.z0 = Z; if (Z > s.z1) s.z1 = Z;
      }
    }
  }
  return out;
}
/** The smallest rectangle round a set of plan points (rotating over the convex hull's edges) → { long, short } in mm. */
export function minRect(flat) {
  const p = [];
  for (let i = 0; i + 1 < flat.length; i += 2) p.push([Math.round(flat[i] * 100) / 100, Math.round(flat[i + 1] * 100) / 100]);
  if (p.length < 2) return null;
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
  if (hull.length < 2) return null;
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const q of hull) { const s = q[0] * u[0] + q[1] * u[1], t = -q[0] * u[1] + q[1] * u[0]; if (s < u0) u0 = s; if (s > u1) u1 = s; if (t < v0) v0 = t; if (t > v1) v1 = t; }
    const w = u1 - u0, h = v1 - v0;
    if (!best || w * h < best.area) best = { area: w * h, long: Math.max(w, h), short: Math.min(w, h) };
  }
  return best && { long: best.long, short: best.short };
}

/** element → its type object's name (IfcRelDefinesByType; IFC2x3 door and window styles are types too). */
function typeNames(api, mid) {
  const m = new Map();
  for (const rid of safeIds(api, mid, 'IFCRELDEFINESBYTYPE')) {
    const r = api.GetLine(mid, rid, false), ty = r?.RelatingType?.value;
    const name = ty ? val(api.GetLine(mid, ty, false)?.Name) : '';
    if (!name) continue;
    for (const h of r.RelatedObjects || []) m.set(h.value, String(name));
  }
  return m;
}
/** door or window → the wall it is in (IfcRelFillsElement → its opening → IfcRelVoidsElement). */
function hostsOf(api, mid) {
  const wallOfOpening = new Map(), out = new Map();
  for (const rid of safeIds(api, mid, 'IFCRELVOIDSELEMENT')) { const r = api.GetLine(mid, rid, false); if (r?.RelatedOpeningElement) wallOfOpening.set(r.RelatedOpeningElement.value, r.RelatingBuildingElement?.value); }
  for (const rid of safeIds(api, mid, 'IFCRELFILLSELEMENT')) {
    const r = api.GetLine(mid, rid, false), host = wallOfOpening.get(r?.RelatingOpeningElement?.value);
    if (host !== undefined && r?.RelatedBuildingElement) out.set(r.RelatedBuildingElement.value, host);
  }
  return out;
}
/** A wall's type as a person reads it: its type object's name, else its ObjectType, else its Name without an exporter's ":12345" id. */
function wallTypeName(l, types, id) {
  return types.get(id) || val(l.ObjectType) || String(val(l.Name) || '').replace(/:\d+$/, '') || '';
}
/** World z (mm) of an element's placement origin, minus its storey's. */
function sillOf(api, mid, l, storeyZ, unitMm) {
  try { if (!l.ObjectPlacement || storeyZ === null) return null; return api.GetWorldTransformMatrix(mid, l.ObjectPlacement.value)[14] * unitMm - storeyZ; } catch (e) { return null; }
}

export function importedSchedules(ctx) {
  const { model, api, mid, unitMm = 1000, levels = [], planM, skip = new Set(), fmtLen = String, fmtArea = String, own = null, units = '' } = ctx;
  const lenOf = lenFor(own, units, fmtLen);   // MU.3: an element's own units
  const kb = model.keyBase || 0, so = model.storeyOf || new Map();
  const levelName = (id) => levels.find((l) => l.id === id)?.name || '';
  const levelIx = (id) => { const i = levels.findIndex((l) => l.id === id); return i < 0 ? 1e9 : i; };
  const qto = ctx.qto || quantityIndex(api, mid), areaMm2 = ctx.areaMm2 ?? areaUnitMm2(api, mid);
  const types = typeNames(api, mid), hosts = hostsOf(api, mid);
  const storeyZ = new Map();
  const zOf = (st) => { if (!storeyZ.has(st)) { let z = null; try { const l = api.GetLine(mid, st, false); if (l?.ObjectPlacement) z = api.GetWorldTransformMatrix(mid, l.ObjectPlacement.value)[14] * unitMm; } catch (e) { z = null; } storeyZ.set(st, z); } return storeyZ.get(st); };
  // by the class and its standard subclasses, and by the model's own class of each shaped element (an engine opened in a Worker may not
  // answer the inherited lookup: the page found no IfcWallStandardCase that way, Node did)
  const SUB = { IFCWALL: ['IFCWALLSTANDARDCASE', 'IFCWALLELEMENTEDCASE'], IFCDOOR: ['IFCDOORSTANDARDCASE'], IFCWINDOW: ['IFCWINDOWSTANDARDCASE'] };
  const listOf = (cls) => {
    const out = new Set([...safeIds(api, mid, cls, true), ...(SUB[cls] || []).flatMap((c) => safeIds(api, mid, c))]);
    const re = new RegExp('^' + cls.replace(/^IFC/, 'Ifc') + '(StandardCase|ElementedCase)?$', 'i');
    for (const [id, c] of model.classOf || []) if (re.test(String(c))) out.add(id);
    return [...out].filter((id) => !skip.has(id));
  };
  const doorIds = listOf('IFCDOOR'), winIds = listOf('IFCWINDOW'), wallIds = listOf('IFCWALL');
  const sh = shapes(model, new Set([...doorIds, ...winIds, ...wallIds].map((id) => kb + id)), planM || (() => null));

  // doors and windows: mark, type, width, height (sill), level, the wall they are in
  const opening = (list, kind) => {
    const rows = [];
    for (const id of list) {
      const l = api.GetLine(mid, id, false);
      if (!l) continue;
      const q = qto.get(id) || {}, s = sh.get(kb + id), st = so.get(id);
      let width = num(l.OverallWidth), height = num(l.OverallHeight), from = 'file';
      width = width !== null && width > 0 ? width * unitMm : typeof q.Width === 'number' ? q.Width * unitMm : null;
      height = height !== null && height > 0 ? height * unitMm : typeof q.Height === 'number' ? q.Height * unitMm : null;
      if ((width === null || height === null) && s) { const r = minRect(s.pts); from = 'shape'; if (width === null && r) width = r.long; if (height === null) height = s.z1 - s.z0; }
      const sill = kind === 'window' ? sillOf(api, mid, l, st !== undefined ? zOf(st) : null, unitMm) : null;
      const host = hosts.get(id), hl = host !== undefined ? api.GetLine(mid, host, false) : null;
      rows.push({ id, storey: st, mark: String(val(l.Tag) || val(l.Name) || ''), type: types.get(id) || String(val(l.ObjectType) || ''), width, height, sill, wall: hl ? wallTypeName(hl, types, host) : '', from });
    }
    rows.sort((a, b) => levelIx(a.storey) - levelIx(b.storey) || String(a.mark).localeCompare(String(b.mark), undefined, { numeric: true }));
    const L = (o) => (mm) => (mm === null || !Number.isFinite(mm) ? '' : lenOf([o.id])(mm));
    return {
      rows: rows.map((o) => [o.mark, o.type, L(o)(o.width), L(o)(o.height), ...(kind === 'window' ? [L(o)(o.sill)] : []), levelName(o.storey), o.wall]),
      nums: rows.map((o) => [o.width ?? 0, o.height ?? 0, o.sill ?? 0]), ids: rows.map((o) => [o.id]), from: rows.map((o) => o.from), list: rows,
    };
  };
  const doors = opening(doorIds, 'door'), windows = opening(winIds, 'window');

  // walls by type: count, length, side area gross / deductions (the doors and windows in them) / net
  const inWall = new Map();
  for (const o of [...doors.list, ...windows.list]) { const h = hosts.get(o.id); if (h !== undefined && o.width && o.height) inWall.set(h, (inWall.get(h) || 0) + o.width * o.height); }
  const groups = new Map();
  for (const id of wallIds) {
    const l = api.GetLine(mid, id, false);
    if (!l) continue;
    const q = qto.get(id) || {}, s = sh.get(kb + id), r = s ? minRect(s.pts) : null;
    const len = typeof q.Length === 'number' && q.Length > 0 ? q.Length * unitMm : r ? r.long : null;
    const thick = typeof q.Width === 'number' && q.Width > 0 ? q.Width * unitMm : r ? r.short : null;
    const height = typeof q.Height === 'number' && q.Height > 0 ? q.Height * unitMm : s ? s.z1 - s.z0 : null;
    if (len === null) continue;   // no quantity and no shape: nothing to measure
    const gross = typeof q.GrossSideArea === 'number' && q.GrossSideArea > 0 ? q.GrossSideArea * areaMm2 : height !== null ? len * height : 0;
    const ded = inWall.get(id) || 0;
    const net = typeof q.NetSideArea === 'number' && q.NetSideArea > 0 ? q.NetSideArea * areaMm2 : Math.max(0, gross - ded);
    const name = wallTypeName(l, types, id), uk = unitKey(own, units, id), k = name + '|' + Math.round(thick || 0) + (uk ? '|' + uk : '');
    if (!groups.has(k)) groups.set(k, { name, t: thick || 0, n: 0, len: 0, gross: 0, ded: 0, area: 0, ids: [] });
    const g = groups.get(k);
    g.n++; g.len += len; g.gross += gross; g.ded += ded; g.area += net; g.ids.push(id);
  }
  const wl = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name) || a.t - b.t);
  const walls = {
    rows: wl.map((g) => [g.name, g.t ? lenOf(g.ids)(g.t) : '', String(g.n), lenOf(g.ids)(g.len), fmtArea(g.gross), fmtArea(g.ded), fmtArea(g.area)]),
    nums: wl.map((g) => [g.n, g.len, g.area, g.gross, g.ded]), ids: wl.map((g) => g.ids),
  };

  // rooms: every level's IfcSpaces BimCraft did not write
  const rl = [];
  for (const lv of levels) {
    const M = planM ? planM(lv.id) : null;
    if (!M) continue;
    for (const r of importedRooms({ model, api, mid, M, storey: lv.id, skip, areaMm2, qto })) rl.push(r);
  }
  rl.sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }) || levelIx(a.storey) - levelIx(b.storey));
  const rooms = {
    rows: rl.map((r) => [r.number, r.name, levelName(r.storey), fmtArea(r.area), lenOf([r.id])(r.perimeter)]),
    nums: rl.map((r) => [r.area, r.perimeter]), ids: rl.map((r) => [r.id]), list: rl,
  };
  return { doors, windows, walls, rooms };
}

/** Append the opened file's rows to model-schedule.js's schedules and total them again (the drawn rows first, as before). */
export function mergeSchedules(all, imp, { fmtLen = String, fmtArea = String, t = (k) => k, lenOf = null } = {}) {   // lenOf (MU.3): object-units.js lenFor
  if (!all || !imp) return all;
  const add = (k) => {
    const s = all[k], x = imp[k];
    if (!s || !x?.rows?.length) return false;
    // a copy: an extension's schedule may be memoised (quantities-ui.js), so it is never changed in place
    all[k] = { ...s, rows: [...s.rows, ...x.rows], nums: [...(s.nums || []), ...x.nums], ids: [...(s.ids || []), ...x.ids], imported: x.rows.length };
    return true;
  };
  for (const k of ['doors', 'windows']) if (add(k)) all[k].total = [t('model.sch.count', { n: all[k].rows.length })];
  if (add('walls')) {
    const n = all.walls.nums, sum = (i) => n.reduce((s, r) => s + (Number(r[i]) || 0), 0);
    all.walls.total = [t('model.sch.total'), '', String(sum(0)), (lenOf ? lenOf(all.walls.ids.flat()) : fmtLen)(sum(1)), fmtArea(sum(3)), fmtArea(sum(4)), fmtArea(sum(2))];
  }
  if (add('rooms')) all.rooms.total = [t('model.sch.total'), '', '', fmtArea(all.rooms.nums.reduce((s, r) => s + (Number(r[0]) || 0), 0)), ''];
  return all;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-read.js — the open BimCraft model as the plain data design-checks.js reads (0.12 DOME.22). No DOM, read only (nothing is
 * written): bin/test-bimcraft.mjs --design.
 *
 *   readDesignInput(ed, { t }) → input (the shape is in design-checks.js's header)
 *
 * Floors and ceilings are read from the shape they have in the file: an upright extruded outline, less the openings that void it
 * (stairwells, shafts, a floor's own holes). So it does not matter which tool or add-on made them. What is not read: a floor or
 * ceiling whose shape is anything else (a sloped or mesh solid, a revolved one), ducts and roofs. Beams are read only for their
 * bearing (beam-bearing-read.js), not as anything overhead.
 */
import { UT } from './energy-units-strings.js';   // MW.1617: the room sensor's name
import { ModelWriter } from './model-write.js';
import { ids, val, apply4, inv4 } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readBearingInput } from './beam-bearing-read.js';
import { readOffDrawingInput } from './off-drawing-read.js';
import { getDisplayUnits } from './model-units.js';
import { readWalls, wallType } from './model-walls.js';
import { arcPoints } from './model-arcs.js';
import { readOpenings, openingSymbol } from './model-openings.js';
import { openingType, handKind } from './opening-types.js';
import { readRuns, runVertices, sectionOf } from './mep-model.js';   // 0.16 MW.1041: what may stand in a door's swing
import { readEquipment, buildEquipment } from './mep/equipment.js';
import { readFamilyElements } from './family-ops.js';
import { familyFor } from './family-model.js';
import { op } from './model-ops.js';
import { readColumns } from './model-columns.js';
import { gridSpecOf } from './ceiling-grid.js';   // 0.16 MW.1471
import './mep/equip-more.js';   // registers the round diffuser, air valve and filter grille kinds
import { productTriangles } from './ifc-util.js';
import { readWallOpenings, readShape } from './wall-shape.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { readStairs, stairHeight, stairLayout, SPIRAL_LIMITS } from './res-stair.js';
import { readRamps, rampLayout } from './model-ramps.js';
import { failedChecks, isKind, ruleSetOf } from './ramp-rules.js';   // 0.14 MW.344
import { readDrawnFloors } from './model-floors.js';
import { readRailings } from './res-railing.js';
import { separatorLines } from './room-bounds.js';
import { segDist, ringDist, inPoly, wallPoint, outsideWalls } from './design-checks.js';
import { PIECES } from './furnish.js';
import { linkDoors } from './link-source.js';   // 0.16 MW.1041
import { readShellInput } from './outside-shell-read.js';   // 0.16 MW.1586
import { placedFurniture, roomOpenings } from './furnish-model.js';   // 0.13 MW.100: the furniture and doors the fit check reads, read the same way

const safe = (fn, dflt) => { try { return fn(); } catch (e) { console.error(e); return dflt; } };
const list = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const refOf = (h) => (h && typeof h === 'object' && h.type === 5 ? h.value : null);

/** The points (file units) of a profile's outer curve and holes, or null for a profile that is not a drawn outline. */
function profilePoints(w, profileId) {
  const p = w.api.GetLine(w.mid, profileId, false);
  if (!p) return null;
  const curve = (id) => {
    const c = id === null ? null : w.api.GetLine(w.mid, id, false);
    if (!c) return null;
    if (Array.isArray(c.Points)) {
      const pts = c.Points.map((h) => w.api.GetLine(w.mid, refOf(h), false)?.Coordinates?.map((q) => Number(val(q))));
      return pts.every(Boolean) ? pts : null;
    }
    const lid = refOf(c.Points), l = lid === null ? null : w.api.GetLine(w.mid, lid, false);   // IfcIndexedPolyCurve → IfcCartesianPointList2D
    if (!l?.CoordList || c.Segments?.length) return null;
    return l.CoordList.map((row) => row.map((q) => Number(val(q))));
  };
  const outer = curve(refOf(p.OuterCurve));
  if (!outer) return null;
  const holes = (p.InnerCurves || []).map((h) => curve(refOf(h))).filter(Boolean);
  const open = (pts) => (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9 ? pts.slice(0, -1) : pts);
  return { outer: open(outer), holes: holes.map(open) };
}

/** An element's upright extrusions in model mm: [{ poly, holes, z0, z1 }]. Anything else gives none. */
export function prismsOf(w, id) {
  const out = [];
  const line = w.api.GetLine(w.mid, id, false);
  const lp = refOf(line?.ObjectPlacement), shapeId = refOf(line?.Representation);
  if (lp === null || shapeId === null) return out;
  const M = w.api.GetWorldTransformMatrix(w.mid, lp), k = w.unitMm;
  const world = M.map((v, i) => (i >= 12 && i < 15 ? v * k : v));
  const shape = w.api.GetLine(w.mid, shapeId, false);
  for (const rh of shape?.Representations || []) {
    const rep = w.api.GetLine(w.mid, refOf(rh), false);
    if (String(val(rep?.RepresentationIdentifier) || 'Body') !== 'Body') continue;
    for (const ih of rep?.Items || []) {
      const it = w.api.GetLine(w.mid, refOf(ih), false);
      if (!it || refOf(it.SweptArea) === null || it.Depth === undefined || it.Axis !== undefined) continue;
      const pr = profilePoints(w, refOf(it.SweptArea));
      if (!pr) continue;
      const pos = refOf(it.Position) === null ? null : w.api.GetLine(w.mid, refOf(it.Position), false);
      const loc = pos ? w.api.GetLine(w.mid, refOf(pos.Location), false)?.Coordinates?.map((q) => Number(val(q))) : [0, 0, 0];
      const dirOf = (h) => (refOf(h) === null ? null : w.api.GetLine(w.mid, refOf(h), false)?.DirectionRatios?.map((q) => Number(val(q))));
      const axis = pos ? dirOf(pos.Axis) : null, ref = pos ? dirOf(pos.RefDirection) : null, dir = dirOf(it.ExtrudedDirection) || [0, 0, 1];
      if (axis && Math.abs(axis[2] - 1) > 1e-6) continue;
      if (Math.abs(Math.abs(dir[2]) - 1) > 1e-6) continue;
      const rl = ref ? Math.hypot(ref[0], ref[1]) || 1 : 1, c = ref ? ref[0] / rl : 1, s = ref ? ref[1] / rl : 0;
      const local = (q) => [(loc?.[0] || 0) + c * q[0] - s * q[1], (loc?.[1] || 0) + s * q[0] + c * q[1]];
      const z = loc?.[2] || 0, depth = Number(val(it.Depth)) * Math.sign(dir[2]);
      const place = (q) => { const [x, y] = local(q); const p = apply4(world, x * k, y * k, z * k); return [p[0], p[1]]; };
      const za = apply4(world, 0, 0, z * k)[2], zb = apply4(world, 0, 0, (z + depth) * k)[2];
      if (Math.abs(world[10] - 1) > 1e-6) continue;   // a tipped placement: not a flat floor
      out.push({ poly: pr.outer.map(place), holes: pr.holes.map((h) => h.map(place)), z0: Math.min(za, zb), z1: Math.max(za, zb) });
    }
  }
  return out;
}

/** element id → the element it is a part of (IfcRelAggregates). */
function aggregates(w) {
  const m = new Map();
  for (const rid of list(w, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), whole = r?.RelatingObject?.value;
    for (const h of r?.RelatedObjects || []) m.set(h.value, whole);
  }
  return m;
}
const nameOf = (w, id) => { const l = w.api.GetLine(w.mid, id, false); return String(val(l?.Name) || ''); };
const guidOfId = (w, id) => String(val(w.api.GetLine(w.mid, id, false)?.GlobalId) || '');

/** A box (plan mm), turned `deg` degrees about its middle → its four corners. */
const boxPoly = (x, y, bw, bd, deg = 0) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-bw / 2, -bd / 2], [bw / 2, -bd / 2], [bw / 2, bd / 2], [-bw / 2, bd / 2]].map(([p, q]) => [x + p * c - q * s, y + p * s + q * c]); };
const SIZE = (e, k, d) => { const v = Number(e.instance?.[k] ?? e.values?.[k]); return v > 0 ? v : d; };
/** The things that can stand in a door's swing, each { guid, kind, name, storey, poly, z0, z1 } (plan mm of its level, z above the level). */
export function readThings(w, t = (k) => k) {
  const out = [];
  const word = (k) => t('dc.thing.' + k);
  for (const r of safe(() => readRuns(w), [])) safe(() => {
    const sec = sectionOf(r);
    if (!sec || !r.storey) return;
    const V = runVertices(r), ins = r.insulation || 0, wd = (sec.round ? sec.od || sec.w : sec.w) + 2 * ins, hh = (sec.round ? sec.od || sec.w : sec.h) + 2 * ins;
    for (let i = 1; i < V.length; i++) {
      const p = V[i - 1], q = V[i], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      const z0 = Math.min(p[2], q[2]) - hh / 2, z1 = Math.max(p[2], q[2]) + hh / 2;
      const poly = L < 1 ? boxPoly(p[0], p[1], wd, wd) : (() => { const nx = -dy / L * wd / 2, ny = dx / L * wd / 2; return [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]]; })();
      out.push({ guid: r.guid, kind: r.kind === 'duct' ? 'duct' : 'pipe', name: word(r.kind === 'duct' ? 'duct' : 'pipe'), storey: r.storey, poly, z0, z1 });
    }
  }, null);
  for (const e of safe(() => readEquipment(w), [])) safe(() => {
    if (!e.storey) return;
    const b = buildEquipment(e.kind, e.values).built;
    out.push({ guid: e.guid, kind: 'equipment', name: word('equipment'), storey: e.storey, poly: boxPoly(e.x, e.y, b.w, b.d, e.rot), z0: e.z, z1: e.z + b.h });
  }, null);
  for (const e of safe(() => readFamilyElements(w), [])) safe(() => {
    if (!e.storey || PIECES[e.family] || e.category === 'furniture') return;   // furniture stays with the Fit check
    out.push({ guid: e.guid, kind: 'element', name: word('element'), storey: e.storey, poly: boxPoly(e.x, e.y, SIZE(e, 'Width', 600), SIZE(e, 'Depth', 600), e.rot), z0: e.z, z1: e.z + SIZE(e, 'Height', 800) });
  }, null);
  for (const c of safe(() => readColumns(w), [])) safe(() => {
    if (!c.storey || !(c.width > 0)) return;
    out.push({ guid: c.guid, kind: 'column', name: word('column'), storey: c.storey, poly: boxPoly(c.at[0], c.at[1], c.width, c.shape === 'round' ? c.width : (c.depth || c.width), c.angle || 0), z0: c.baseOffset || 0, z1: (c.baseOffset || 0) + (c.h || 3000) });
  }, null);
  return out;
}

/** 0.16 MW.1471: the equipment kinds that sit in a ceiling (a sidewall register and a wall cap do not). */
const CEILING_KINDS = new Set(['diffuser', 'grille', 'diffuser_round', 'air_valve', 'grille_filter']);
/** The convex hull of plan points (monotone chain), anticlockwise. */
function hull(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
}
/** Ceiling air terminals in their level's plan axes (ceiling-terminals.js): our equipment by its own outline, any other IfcAirTerminal by its shape. */
export function readTerminals(w, t, levelName, localOf) {
  const out = [], seen = new Set();
  const name = (word, tag, st) => word + (tag ? ' ' + tag : '') + ' (' + levelName(st) + ')';
  for (const e of safe(() => readEquipment(w), [])) safe(() => {
    seen.add(e.id);
    if (!e.storey || !CEILING_KINDS.has(e.kind)) return;
    const first = buildEquipment(e.kind, e.values).built.plan[0], a = (e.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const at = (x, y) => [e.x + x * c - y * s, e.y + x * s + y * c];
    const shape = first.type === 'circle' ? { round: { x: at(first.x, first.y)[0], y: at(first.x, first.y)[1], r: first.r } } : { poly: first.pts.map(([x, y]) => at(x, y)) };
    out.push({ guid: e.guid, name: name(UT('mep.eq.kind.' + e.kind), e.tag, e.storey), storey: e.storey, z: e.z, ...shape });
  }, null);
  const storeys = safe(() => w.storeyOf(), new Map()), Ci = safe(() => inv4([...w.api.GetCoordinationMatrix(w.mid)]), null);   // the shapes come shifted to the origin
  for (const id of list(w, 'IFCAIRTERMINAL')) safe(() => {
    const st = storeys.get(id);
    if (seen.has(id) || !st) return;
    const P = productTriangles(w.api, w.mid, id, w.unitMm, Ci).positions, pts = [];
    let z = Infinity;
    for (let i = 0; i < P.length; i += 3) {
      const world = [P[i] * w.unitMm, P[i + 1] * w.unitMm, P[i + 2] * w.unitMm], p = localOf(st, world);
      pts.push(p);
      z = Math.min(z, world[2]);
    }
    const poly = pts.length > 2 ? hull(pts) : [];
    if (poly.length < 3) return;
    const l = w.api.GetLine(w.mid, id, false);
    out.push({ guid: val(l.GlobalId), name: name(String(val(l.Name) || '') || t('dc.word.terminal'), '', st), storey: st, z: z - safe(() => w.storeyWorld(st)[14], 0), poly });
  }, null);
  return out;
}

/** MW.1259 the person's fixture table: kept in the model (property set CadCraft_FixtureTable on the project). */
export const FIXTURE_PSET = 'CadCraft_FixtureTable';
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export function readFixtureText(w) {
  const p = projectId(w), v = p ? w.readPset(p, FIXTURE_PSET)?.Table : null;
  return typeof v === 'string' ? v : '';
}
export function setFixtureText(text) {
  return op((w) => {
    const s = String(text || '').slice(0, 20000);
    if (projectId(w)) w.upsertPset(projectId(w), FIXTURE_PSET, [['Table', 'IFCTEXT', s]]);
    return { id: null, ids: [] };
  });
}

/** MW.1259 everything that may be a plumbing fixture: placed family pieces, and sanitary terminals of the file that are not one. */
function readFixturePieces(w, levelName) {
  const out = [], seen = new Set(), families = new Map();
  const famName = (key) => { if (!families.has(key)) families.set(key, safe(() => familyFor(w, key)?.name || '', '')); return families.get(key); };
  const nameOfId = (id) => safe(() => String(val(w.api.GetLine(w.mid, id, false)?.Name) || ''), '');
  for (const e of safe(() => readFamilyElements(w), [])) {
    seen.add(e.id);
    out.push({ guid: e.guid, family: PIECES[e.family] ? e.family : 'generic:' + e.family, name: [nameOfId(e.id), e.size, PIECES[e.family] ? '' : famName(e.family)].filter(Boolean).join(' '), storey: e.storey, level: levelName(e.storey) });
  }
  const storeys = safe(() => w.storeyOf(), new Map());
  for (const id of safe(() => ids(w.api, w.mid, 'IFCSANITARYTERMINAL'), [])) safe(() => {
    if (seen.has(id)) return;
    const l = w.api.GetLine(w.mid, id, false), st = storeys.get(id) ?? null;
    out.push({ guid: val(l.GlobalId), family: '', name: [val(l.Name), val(l.ObjectType)].filter(Boolean).join(' '), sanitary: String(val(l.PredefinedType) || ''), storey: st, level: levelName(st) });
  }, null);
  return out;
}

export function readDesignInput(ed, { t = (k) => k, drawingCache = null, drawingShown = () => true } = {}) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const levels = safe(() => readLevels(w), []), lvById = new Map(levels.map((l) => [l.id, l]));
  const levelName = (st) => lvById.get(st)?.name || '';
  const worlds = new Map();
  const toWorld = (st, p, z = 0) => { if (!worlds.has(st)) worlds.set(st, w.storeyWorld(st)); return apply4(worlds.get(st), p[0], p[1], z); };
  // a point of the model in one level's own plan axes (rooms and walls are read in those)
  const localOf = (st, p) => { if (!st) return null; if (!worlds.has(st)) worlds.set(st, w.storeyWorld(st)); const q = apply4(inv4(worlds.get(st)), p[0], p[1], p[2]); return [q[0], q[1]]; };
  const endAt = (p, st) => ({ x: p[0], y: p[1], z: p[2], storey: st, local: localOf(st, p) });
  const walls = safe(() => readWalls(w), []);
  // 0.15 MW.688 ground along outside walls: the level's floor height, the wall's base above it and its bottom line
  const groundFields = (x) => ({ elev: toWorld(x.storey, [0, 0])[2], baseOffset: x.baseOffset, levelName: levelName(x.storey), bottom: x.shape ? safe(() => readShape(x).profile?.bottom || null, null) : null });
  // 0.12 DOME.24: the building a level hangs under, and whether the file calls a wall external (Pset_WallCommon IsExternal, or an exterior wall type)
  const upOf = safe(() => aggregates(w), new Map()), buildingOfStorey = (st) => { const b = upOf.get(st); return b === undefined || b === null ? '' : guidOfId(w, b); };
  const buildingNames = new Map();
  const buildingName = (st) => { const b = upOf.get(st); if (b === undefined || b === null) return ''; if (!buildingNames.has(b)) buildingNames.set(b, nameOf(w, b)); return buildingNames.get(b); };
  const isExternal = (x) => safe(() => { const v = w.readPset(x.id, 'Pset_WallCommon')?.IsExternal; return v === true || String(v).toLowerCase() === 'true' || !!(x.assembly || wallType(x.typeKey))?.exterior; }, false);
  const wallList = walls.map((x) => ({ guid: x.guid, storey: x.storey, a: x.a, b: x.b, bulge: x.bulge, len: x.len, t: x.t, base: toWorld(x.storey, x.a, x.baseOffset)[2], height: x.height, shaped: !!x.shape, external: isExternal(x), building: buildingOfStorey(x.storey), buildingName: buildingName(x.storey), ...groundFields(x) }));
  const wallBy = new Map(walls.map((x) => [x.guid, x]));
  // doors, windows and plain gaps on BimCraft walls
  const openings = [];
  const read = safe(() => readOpenings(w, null, walls), []);
  for (const o of read) {
    const wl = wallBy.get(o.wallGuid);
    if (!wl) continue;
    openings.push({ guid: o.guid, kind: o.kind, wall: o.wallGuid, offset: o.offset, width: o.width, height: o.height, sillAbs: o.sill, top: o.sill - wl.baseOffset + o.height,
      name: (o.kind === 'door' ? t('dc.word.door') : t('dc.word.window')) + (o.mark ? ' ' + o.mark : '') + ' (' + levelName(o.storey) + ')' });
  }
  // 0.16 MW.1041: doors for Door clearance: the two jambs, the wall's thickness and the swing area of the plan symbol (null where the door has none)
  const doors = [];
  for (const o of read) {
    if (o.kind !== 'door') continue;
    safe(() => {
      const wl = wallBy.get(o.wallGuid);
      if (!wl) return;
      const type = openingType(o.typeKey), hinged = !type || !!(type.leaves || type.sidelites || type.bifold || type.pivot || type.revolving) && !type.slide && !type.pocket && !type.barn && !type.garage;
      const swing = hinged && !wl.bulge ? openingSymbol(o, wl).poly : null;
      const a = wallPoint(wl, o.offset), b = wallPoint(wl, o.offset + o.width);
      doors.push({ guid: o.guid, name: t('dc.word.door') + (o.mark ? ' ' + o.mark : '') + ' (' + levelName(o.storey) + ')', storey: o.storey, a, b, t: wl.t, height: o.sill + o.height, swing, sides: swing ? 'known' : 'both', kind: handKind(type) || 'none' });
    }, null);
  }
  for (const o of safe(() => readWallOpenings(w, walls), [])) {
    const wl = wallBy.get(o.wallGuid);
    if (wl) openings.push({ guid: o.guid, kind: 'gap', wall: o.wallGuid, offset: o.offset, width: o.width, height: o.height, sillAbs: o.sill, top: o.sill - wl.baseOffset + o.height, name: '' });
  }
  // doors that are not on a BimCraft wall (another program's, or an add-on's own solids): their placement, as a way into a room
  const hosted = new Set(openings.map((o) => o.guid)), so = safe(() => w.storeyOf(), new Map());
  const doorPoints = [];
  for (const id of list(w, 'IFCDOOR')) {
    const g = guidOfId(w, id), st = so.get(id);
    if (hosted.has(g) || !st || !lvById.has(st)) continue;
    safe(() => {
      const line = w.api.GetLine(w.mid, id, false), lp = line.ObjectPlacement?.value, stLp = w.api.GetLine(w.mid, st, false).ObjectPlacement?.value;
      if (!lp || !stLp) return;
      const M = w.relMatrix(stLp, lp), width = Number(val(line.OverallWidth) || 0) * w.unitMm;
      doorPoints.push({ guid: g, storey: st, points: [[M[12], M[13]], [M[12] + M[0] * width / 2, M[13] + M[1] * width / 2]] });
      const hgt = Number(val(line.OverallHeight) || 0) * w.unitMm || 2100;
      if (width > 0) doors.push({ guid: g, name: t('dc.word.door') + (String(val(line.Name) || '') ? ' ' + val(line.Name) : '') + ' (' + levelName(st) + ')', storey: st, a: [M[12], M[13]], b: [M[12] + M[0] * width, M[13] + M[1] * width], t: 100, height: hgt, swing: null, sides: 'both' });
    }, null);
  }
  // 0.16 MW.1041: the doors of loaded linked models, on the open model's level whose floor they stand on (their swing side is not read)
  safe(() => {
    const lows = levels.map((l) => ({ l, z: toWorld(l.id, [0, 0])[2] })).sort((p, q) => q.z - p.z);
    for (const d of linkDoors('links')) {
      const lv = lows.find((x) => x.z <= d.a[2] + 50);
      if (!lv) continue;
      const Mi = inv4(worlds.get(lv.l.id) || (worlds.set(lv.l.id, w.storeyWorld(lv.l.id)), worlds.get(lv.l.id))), la = apply4(Mi, d.a[0], d.a[1], d.a[2]), lb = apply4(Mi, d.b[0], d.b[1], d.b[2]);
      doors.push({ guid: d.guid, name: t('dc.door.inlink', { name: (t('dc.word.door') + (d.name ? ' ' + d.name : '')) + ' (' + lv.l.name + ')', model: d.linkName }), storey: lv.l.id, a: [la[0], la[1]], b: [lb[0], lb[1]], t: 100, height: d.height + (d.a[2] - lv.z), swing: null, sides: 'both', link: d.linkName });
    }
  }, null);
  // 0.16 MW.1041: what may stand in a door's swing, read once per call (not per door): runs, equipment, family elements that are not furniture, columns
  const things = safe(() => readThings(w, t), []);
  // floors and ceilings, from their shapes
  const parts = aggregates(w), R = safe(() => w.hostIndex(), { voids: new Map() });
  const drawn = new Map(safe(() => readDrawnFloors(w), []).map((f) => [f.id, f]));
  const slabs = [];
  const add = (id, kind) => safe(() => {
    const whole = parts.get(id) ?? null;
    if (whole !== null && w.api.GetLine(w.mid, whole, false)?.type === w.api.GetTypeCodeFromName('IFCROOF')) return;   // a roof's face slabs are not floors
    const d = drawn.get(id);
    if (d && d.use === 'roof') return;
    // 0.12.1 DOME.20 (lane draw): a raised or sunk area's body is its slab (first) and then its edge faces, which are not floors
    const prisms = d?.fa ? prismsOf(w, id).slice(0, 1) : prismsOf(w, id);
    if (!prisms.length) return;
    const voids = (R.voids.get(id) || []).flatMap((o) => prismsOf(w, o).map((p) => p.poly));
    const st = so.get(id), g = guidOfId(w, id);
    const label = (nameOf(w, id) || (kind === 'ceiling' ? t('dc.word.ceiling') : t('dc.word.floor'))) + (levelName(st) ? ' (' + levelName(st) + ')' : '');
    for (const p of prisms) slabs.push({ guid: g, id, partOf: whole, name: label, kind, poly: p.poly, holes: [...p.holes, ...voids], z0: p.z0, z1: p.z1, edge: !!d && (d.use === 'floor' || d.use === 'landing' || d.use === 'balcony'), level: lvById.get(st)?.elevation ?? 0, storey: st });
  }, null);
  for (const id of list(w, 'IFCSLAB')) {
    if (safe(() => String(w.api.GetLine(w.mid, id, false).PredefinedType?.value || ''), '') === 'ROOF') continue;
    add(id, 'floor');
  }
  for (const id of list(w, 'IFCCOVERING')) if (safe(() => !!w.readPset(id, 'CadCraft_Ceiling'), false)) add(id, 'ceiling');
  // 0.16 MW.1471: the suspended ceilings in their level's own axes (where the grid origin is kept), and the air terminals
  const ceilings = [], terminals = safe(() => readTerminals(w, t, levelName, localOf), []);
  let notFlatCeilings = 0;
  if (terminals.length) {
    const derived = new Map(safe(() => readDerived(w).ceilings, []).map((c) => [c.guid, c])), have = new Set();
    for (const s of slabs) {
      if (s.kind !== 'ceiling' || !s.storey) continue;
      have.add(s.guid);
      const zl = safe(() => worlds.get(s.storey) || (worlds.set(s.storey, w.storeyWorld(s.storey)), worlds.get(s.storey)), null);
      if (!zl) continue;
      const loc = (ring) => ring.map((p) => localOf(s.storey, [p[0], p[1], s.z0]));
      const d = derived.get(s.guid);
      ceilings.push({ guid: s.guid, name: s.name, storey: s.storey, z: s.z0 - zl[14], poly: loc(s.poly), holes: s.holes.map(loc), spec: gridSpecOf(d) });
    }
    notFlatCeilings = [...derived.keys()].filter((g) => !have.has(g)).length;
  }
  // stairs
  const partGuids = (idList) => new Set((idList || []).map((i) => guidOfId(w, i)));
  const stairs = [];
  for (const st of safe(() => readStairs(w), [])) {
    safe(() => {
      const { height } = stairHeight(w, st, levels), L = stairLayout({ ...st, height });
      if (L.error) return;
      const walk = [];
      for (const pc of L.pieces) for (const tr of (pc.kind === 'landing' ? [{ poly: pc.poly, z: pc.z }] : pc.treads || [])) {
        // the middle of each tread and points a fifth of the way in from its corners
        const c = [tr.poly.reduce((s, q) => s + q[0], 0) / tr.poly.length, tr.poly.reduce((s, q) => s + q[1], 0) / tr.poly.length];
        for (const q of [c, ...tr.poly.map((q) => [q[0] + (c[0] - q[0]) * 0.2, q[1] + (c[1] - q[1]) * 0.2])]) { const p = toWorld(st.storey, q, tr.z); walk.push({ x: p[0], y: p[1], z: p[2] }); }
      }
      // 0.14 MW.523: a cantilevered stair stands out of a wall: how many of its treads have a wall of its level on their wall side (wall centre line within half the wall's thickness and 50 mm of the tread's edge)
      let cant = null;
      if (L.built?.mode === 'cantilever') {
        const lines = walls.filter((x) => x.storey === st.storey).map((x) => ({ pts: x.bulge ? arcPoints(x.a, x.b, x.bulge) : [x.a, x.b], reach: (x.t || 0) / 2 + 50 }));
        const pts = L.built.wall.filter(Boolean);
        const held = pts.filter((q) => lines.some((ln) => ln.pts.some((p, i) => i < ln.pts.length - 1 && segDist(q, p, ln.pts[i + 1]) <= ln.reach))).length;
        cant = { gap: L.built.gap, treads: pts.length, held, side: t('res.st.wallside.' + L.built.side).toLowerCase() };
      }
      const levelAtZ = (z) => levels.find((l) => Math.abs(toWorld(l.id, [0, 0])[2] - z) < 60)?.id ?? null;
      const foot = toWorld(st.storey, L.walk[0], L.base || 0), head = toWorld(st.storey, L.walk[L.walk.length - 1], (L.base || 0) + height);
      stairs.push({ guid: st.guid, kind: st.kind, width: st.width, riser: L.riser, tread: L.tread, ...(L.curved ? { narrow: L.curved.narrow, narrowMin: SPIRAL_LIMITS.treadMin } : {}), ...(cant ? { cant } : {}), ...(L.winders ? { winders: L.winders } : {}), built: L.built?.mode || 'solid', walk, parts: partGuids(st.parts),
        ends: [endAt(foot, st.storey), endAt(head, levelAtZ(head[2]))],
        name: t('dc.word.stair') + ' (' + levelName(st.storey) + ')' });
    }, null);
  }
  // ramps
  const ramps = [];
  for (const r of safe(() => readRamps(w), [])) {
    safe(() => {
      const rise = r.riseUsed > 0 ? r.riseUsed : r.rise, L = rampLayout(r, rise);
      if (L.error || !(rise > 0)) return;
      const walk = [], hw = r.width / 2 * 0.8;
      for (const pc of L.pieces) {
        const n = Math.max(2, Math.ceil((pc.s1 - pc.s0) / 150));
        for (let i = 0; i <= n; i++) {
          const f = i / n, along = pc.s0 + (pc.s1 - pc.s0) * f, z = pc.z0 + (pc.z1 - pc.z0) * f;
          for (const across of [-hw, 0, hw]) { const q = L.P(along, across); const p = toWorld(r.storey, q, z); walk.push({ x: p[0], y: p[1], z: p[2] }); }
        }
      }
      const levelAtZ = (z) => levels.find((l) => Math.abs(toWorld(l.id, [0, 0])[2] - z) < 60)?.id ?? null;
      const foot = toWorld(r.storey, L.P(0, 0)), head = toWorld(r.storey, L.P(L.run, 0), rise);
      const broken = isKind(r.kind) ? failedChecks(r, L, rise).map((c) => ({ ...c, word: t('model.ramp.rule.' + c.rule) })) : null;   // 0.14 MW.344: a ramp with a kind is judged by its rule set
      ramps.push({ guid: r.guid, width: r.width, slope: L.slope, walk, parts: partGuids(r.parts), ...(broken ? { ruleBroken: broken, ruleSet: r.kind === 'driveway' ? t('model.ramp.kind.driveway') : t(ruleSetOf(r.ruleSet).nameKey) } : {}),
        ends: [endAt(foot, r.storey), endAt(head, levelAtZ(head[2]))],
        name: t('dc.word.ramp') + ' (' + levelName(r.storey) + ')' });
    }, null);
  }
  // rooms: the closed spaces the walls enclose, on every level
  const rooms = [];
  const spaces = safe(() => readDerived(w).spaces, []);
  for (const lv of levels) {
    safe(() => {
      if (!walls.some((x) => x.storey === lv.id)) return;
      const L = storeyLoops(w, lv.id), seps = separatorLines(w, lv.id) || [];
      const here = wallList.filter((x) => x.storey === lv.id);
      let n = 0;
      for (const r of L.rooms) {
        n++;
        const sp = spaces.find((s) => s.storey === lv.id && inPoly(s.seed, r.poly) && !(r.holes || []).some((h) => inPoly(s.seed, h)));
        const edgePts = [r.poly, ...(r.holes || [])].flatMap((ring) => ring.map((a, i) => [(a[0] + ring[(i + 1) % ring.length][0]) / 2, (a[1] + ring[(i + 1) % ring.length][1]) / 2]));
        const bounding = (L.walls || here).filter((x) => edgePts.some((p) => segDist(p, x.a, x.b) <= x.t / 2 + 30)).map((x) => x.guid);
        const separated = seps.some((s) => { const m = [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2]; return [0.25, 0.5, 0.75].some((f) => ringDist([s[0][0] + (s[1][0] - s[0][0]) * f, s[0][1] + (s[1][1] - s[0][1]) * f], r.poly) < 5) || ringDist(m, r.poly) < 5; });
        const label = sp ? [sp.number, sp.name].filter(Boolean).join(' ') : t('dc.word.room', { n });
        rooms.push({ storey: lv.id, poly: r.poly, holes: r.holes || [], area: r.area, guid: sp?.guid || '', walls: bounding, separated, name: label + ' (' + lv.name + ')', labels: sp ? [sp.number, sp.name, sp.objectType] : [] });
      }
    }, null);
  }
  // 0.13 MW.100 Living: the furniture standing in each room and the doors of its walls (furnish-model.js's reading, the one the fit check uses)
  const pieces = [], doorsOf = new Map();
  rooms.forEach((r, ri) => safe(() => {
    const sg = lvById.get(r.storey)?.guid;   // furnish-model.js takes the level's GlobalId
    if (!sg) return;
    if (!doorsOf.has(r.storey)) doorsOf.set(r.storey, roomOpenings(ed, sg).doors);
    r.doors = doorsOf.get(r.storey).filter((o) => inPoly([o.x, o.y], r.poly) || ringDist([o.x, o.y], r.poly) < 400);
    for (const p of placedFurniture(ed, sg, r)) pieces.push({ guid: p.id, room: ri, family: p.family, name: [p.name, p.label].filter(Boolean).join(' '), x: p.x, y: p.y, rot: p.rot, w: p.w, d: p.d, h: p.h });
  }, null));
  // what stops a fall: guard railings (not handrails), and walls as barriers
  const guards = safe(() => readRailings(w), []).filter((r) => r.kind === 'guard' && r.storey !== null).map((r) => ({ points: r.points.map((q) => { const p = toWorld(r.storey, q); return [p[0], p[1]]; }), z: toWorld(r.storey, r.points[0] || [0, 0], r.base)[2], height: r.height }));
  const solids = [];
  for (const x of walls) {
    const base = toWorld(x.storey, x.a, x.baseOffset)[2];
    const pts = [];
    const n = x.bulge ? 12 : 1;
    for (let i = 0; i <= n; i++) { const q = wallPoint(x, x.len * i / n), p = toWorld(x.storey, q); pts.push([p[0], p[1]]); }
    for (let i = 0; i < n; i++) solids.push({ a: pts[i], b: pts[i + 1], t: x.t, z0: base, z1: base + x.height });
  }
  const bearing = safe(() => readBearingInput(w, walls), { beams: [], supports: [], raw: {} });
  bearing.imperial = ['ftin', 'ft', 'in'].includes(getDisplayUnits());
  const offDrawing = safe(() => readOffDrawingInput(w, { walls, cache: drawingCache, shown: drawingShown, levelName, toWorld }), { walls: [], columns: [], drawings: [], raw: {} });
  const fixtures = safe(() => readFixturePieces(w, levelName), []), fixtureText = safe(() => readFixtureText(w), '');
  const shell = safe(() => readShellInput(w, { walls, levels, outside: outsideWalls({ walls: wallList, rooms }), slabs, drawn, rooms, toWorld, t }), null);   // 0.16 MW.1586
  return { shell, fixtures, fixtureText, offDrawing, bearing, levels: levels.map((l) => ({ ...l, storey: l.id, elev: l.elevation, building: buildingOfStorey(l.id) })), walls: wallList, openings, doorPoints, doors, things, rooms, pieces, stairs, ramps, slabs, guards, solids, terminals, ceilings, notFlatCeilings, covered: new Set() };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-slabs.js — rooms, floors, ceilings and roofs over drawn walls (0.5 part 3, BM.6). No DOM: bin/test-bimcraft.mjs
 * --model runs it in Node. They are found from the walls (model-rooms.js planLoops) and follow them: each remembers a
 * point inside what it covers (its seed), and syncDerived() makes it again from whatever loop holds that point after the
 * walls change.
 *
 *   readDerived(w) → { spaces, floors, ceilings, roofs }   the ones the tools made (by their CadCraft_* pset), with
 *                    { id, guid, storey, seed, … their parameters }
 *   storeyLoops(w, storey) → { walls, rooms, outlines }   the level's rooms and building outlines from its drawn walls
 *   syncDerived(w, storey) → { made, changed, dropped }   rooms: a space for every closed room (new ones numbered and named
 *                    "Room N"), spaces whose room is gone deleted, shapes and quantities made again where they changed;
 *                    floors, ceilings and roofs of that level: made again from their loop
 *   addFloor(w, { storey, seed, mode: 'room'|'building', kind, thickness, offset, guid })
 *   addCeiling(w, { storey, seed, mode, height, thickness, guid })
 *   addRoof(w, { storey (the walls' level), seed, pitch, overhang, gables: [edge…], thickness, guid })
 *   updateDerived(w, guid, changes) · deleteDerived(w, guids)
 *   MW.686: a room holds its floor and ceiling (CadCraft_Room FloorLink, CeilingLink): they take its loop, also when it is drawn
 *                    again. holdSurface(w, 'floor' | 'ceiling', id, loop) lets one go: it keeps that outline (Held). room-link.js
 *   CEILING_PATTERNS   0.6 DC.117 (bim-views_PART_2): the short list of grids a ceiling plan draws on a ceiling — '' none, '600x600',
 *                    '600x1200', '2x2', '2x4' ({ key, u, v } module in mm); CadCraft_Ceiling Pattern, changed by updateDerived
 *
 * Written as: IfcSpace (.SPACE.) aggregated into its storey (Name = its number, LongName = its name; Body = the room swept up
 * to the next level, or to its ceiling when one is drawn lower (0.12 #1987); Qto_SpaceBaseQuantities NetFloorArea, GrossFloorArea, NetPerimeter,
 * Height, NetVolume (+ FinishCeilingHeight under a ceiling); IfcRelSpaceBoundary to its walls, floor and ceiling (space-boundaries.js); CadCraft_Room);
 * IfcSlab (.FLOOR.) contained in its storey, the loop swept down from its top (CadCraft_Floor, Qto_SlabBaseQuantities, a
 * material); IfcCovering (.CEILING.) (CadCraft_Ceiling, Qto_CoveringBaseQuantities); IfcRoof (.HIP_ROOF. / .GABLE_ROOF.)
 * contained in the level above the walls (or theirs when there is none) and aggregating one IfcSlab (.ROOF.) per roof face
 * — each an IfcExtrudedAreaSolid of the face in its own sloped plane, swept straight up (faces meet cleanly at ridges and
 * hips) by as much as makes the roof's thickness square to the face — and one IfcWall
 * per gable end (the triangle between the wall top and the roof), CadCraft_Roof (WallsLevel, Seed, PitchDegrees, Overhang,
 * Thickness, Gables), Qto_RoofBaseQuantities (GrossArea, NetArea, ProjectedArea). Each keeps a ShapeKey (a short hash of
 * what its shape was made from), so an unchanged one is left alone.
 */
import { roofOutline, isOwn } from './roof-outline.js';   // MW.1654
import { roomWallsHidden } from './design-option-read.js';   // MW.286
import { ids, val, inv4, mul4, apply4 } from './ifc-util.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls, wallOutlines, buildingOutlines, wallsThrough, PLAN_CUT, boundingWalls, storedShape } from './model-walls.js';
import { planLoops, loopAt, labelPoint, ceilingLoop, inPoly, area as loopArea, perim } from './model-rooms.js';
import { roofPlan } from './model-roof.js';
import { writeRoofParts, edgeKinds, roofGeometry, ROOF_DEFAULTS, readShape } from './res-roof.js';
import { cleanGlazing, glazingText, sectionOfProfile } from './res-roofcurved.js';   // 0.15 MW.613: glazing on pitched planes
import { cleanGutters } from './res-gutters.js';   // 0.15 MW.613
import { shapeText } from './res-roofshape.js';
import { memberProfiles } from './struct-types.js';   // MW.1054: the project's drawn profiles   // 0.5 part 4 RC.1 (bim-residential)
import { spaceHeight, floorOf, writeBoundaries, boundaryIndex } from './space-boundaries.js';   // 0.12 #1987: room height under its ceiling, IfcRelSpaceBoundary
import { syncResidential } from './res-follow.js';   // 0.5 part 4 track RC: foundations (and more) follow the walls too
import { t as tr } from './i18n.js';
import { pinGuardProps } from './pin-core.js';   // MW.315
import { ruleOf } from './quantity-method.js';   // 0.10 BK.42 (bk-measure-10): the project's measurement method; null under the default
import { outlineArea } from './quantities/rules.js';   // BK.11 (bk-quantities-10): the one stated measuring rule, shared with the schedules and TakeoffCraft
import { separatorLines } from './room-bounds.js';
import { readFrame, writeFrame, bodyItems as frameItems, cleanFrame, bbSettingRows, FRAME_PSET } from './floor-frame.js';   // 0.12 DOME.30: a floor framed with joists
import { ensureTypeLine, assignType, releaseType, typeTotal } from './element-types.js';   // 0.10 BK.24 (bk-r3-types-10): floors, roofs and ceilings take a layered type   // 0.10 (bk-tools-a-10): room separators bound rooms like a wall with no thickness

export const ROOM_PSET = 'CadCraft_Room', FLOOR_PSET = 'CadCraft_Floor', CEILING_PSET = 'CadCraft_Ceiling', ROOF_PSET = 'CadCraft_Roof';
const IN = 25.4;
export const FLOOR_KINDS = [
  { key: 'wood', t: 12 * IN, mat: 'floor-wood' },
  { key: 'concrete', t: 6 * IN, mat: 'concrete' },
];
const D2R = Math.PI / 180;
export const CEILING_PATTERNS = [
  { key: '', u: 0, v: 0 }, { key: '600x600', u: 600, v: 600 }, { key: '600x1200', u: 600, v: 1200 }, { key: '2x2', u: 2 * 12 * IN, v: 2 * 12 * IN }, { key: '2x4', u: 2 * 12 * IN, v: 4 * 12 * IN },
  { key: 'custom', u: 0, v: 0 },   // 0.12 FX.612: the panel size is the ceiling's own GridU x GridV
];

// ---------------------------------------------------------------------------------------------------------------- reading
export function storeyLoops(w, storey, choice = {}) {
  // 0.7 BIM-MLWALL: walls of other levels that run up through this one close its rooms too (joined with this level's own walls)
  const levels = readLevels(w);
  const all = levels.length > 1 ? readWalls(w) : readWalls(w, storey);
  const gone = roomWallsHidden(w, choice);   // MW.286: a wall of an option that is not primary bounds no room
  const walls = [...all.filter((x) => x.storey === storey), ...(levels.length > 1 ? wallsThrough(all, levels, storey, PLAN_CUT) : [])].filter((x) => !gone.has(x.guid));
  const wallPolys = wallOutlines(walls.map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, off: x.joinOff, ts: x.ts, te: x.te, fix: x.fix })));
  // 0.12.1 DOME.21: half walls close no room (unless they were asked to): the rooms are found from the others' own joins
  const bound = boundingWalls(walls);
  const polys = bound.length === walls.length ? [...wallPolys.values()] : [...wallOutlines(bound.map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, off: x.joinOff, ts: x.ts, te: x.te, fix: x.fix }))).values()];
  return { walls, wallPolys, ...planLoops(polys, { lines: separatorLines(w, storey) }), outlines: buildingOutlines(walls) };   // wallPolys: 0.12 #1987 (space boundaries)
}


/**
 * MW.686: a floor or ceiling its room has let go of keeps the outline it had (Held, HeldPoints "x,y;…|x,y;…": the outline, then its holes;
 * file units) → the loop, or null for one that follows.
 */
const roofPoints = (w, ps) => { const p = ptsOf(ps.Points).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]); return p.length >= 3 ? p : null; };   // MW.1654
function heldOf(w, ps) {
  if (!(ps.Held === true || /^(\.?T\.?|true)$/i.test(String(ps.Held ?? '')))) return null;
  const rings = String(ps.HeldPoints || '').split('|').map((s) => ptsOf(s).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm])).filter((r) => r.length >= 3);
  if (!rings.length) return null;
  const [poly, ...holes] = rings;
  return { poly, holes, area: Math.abs(loopArea(poly)) - holes.reduce((s, h) => s + Math.abs(loopArea(h)), 0), perimeter: perim(poly) + holes.reduce((s, h) => s + perim(h), 0) };
}
/** MW.686: hold a floor or ceiling at a loop (a ceiling also becomes one drawn by outline, which everything that reads ceilings knows). */
export function holdSurface(w, kind, id, loop) {
  const units = (ring) => ptsText(ring.map((q) => [w.u(q[0]), w.u(q[1])]));
  const sd = labelPoint(loop.poly);
  w.upsertPset(id, kind === 'ceiling' ? CEILING_PSET : FLOOR_PSET, [['Held', 'IFCBOOLEAN', true], ['HeldPoints', 'IFCTEXT', [loop.poly, ...(loop.holes || [])].map(units).join('|')],
    ...(kind === 'ceiling' ? [['Mode', 'IFCLABEL', 'outline'], ['Points', 'IFCTEXT', units(loop.poly)]] : []),
    ['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))]]);
}
const linkOf = (v) => { const s = String(v || '').trim(); return s === '-' ? '' : s; };   // MW.686: the GlobalId a room holds, '' = none
/** MW.686: the floor or ceiling a room holds comes to where the room is now (its seed is put there, so it takes the room's loop). */
function followRoom(D, sp, loop) {
  for (const [list, key] of [[D.floors, 'floorLink'], [D.ceilings, 'ceilingLink']]) {
    const x = sp[key] && list.find((y) => y.guid === sp[key] && y.storey === sp.storey && y.mode === 'room' && !y.held);
    if (x) x.seed = labelPoint(loop.poly);
  }
}
/** MW.686: each room writes down the floor and ceiling that follow it: the ones it holds, else the ones that lie in it. */
function writeLinks(w, L, D, storey, rooms) {
  for (const [list, key, prop] of [[D.floors, 'floorLink', 'FloorLink'], [D.ceilings, 'ceilingLink', 'CeilingLink']]) {
    const here = list.filter((x) => x.storey === storey && x.mode === 'room' && !x.held), used = new Set(), want = [];
    for (const r of rooms) {
      const x = here.find((y) => y.guid === r.sp[key] && !used.has(y.guid));
      if (x) used.add(x.guid); else want.push(r);
    }
    for (const r of want) {
      const x = here.find((y) => !used.has(y.guid) && loopAt(L.rooms, y.seed) === r.loop);
      if (x) used.add(x.guid);
      if ((x?.guid || '') !== (r.sp[key] || '')) w.upsertPset(r.sp.id, ROOM_PSET, [[prop, 'IFCIDENTIFIER', x?.guid || '-']]);
    }
  }
}

export function readDerived(w) {
  const so = w.storeyOf(), agg = aggParents(w);
  const out = { spaces: [], floors: [], ceilings: [], roofs: [] };
  const seedOf = (ps) => [Number(ps.SeedX) * w.unitMm, Number(ps.SeedY) * w.unitMm];
  for (const id of safeIds(w, 'IFCSPACE')) {
    const ps = w.readPset(id, ROOM_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    out.spaces.push({ id, guid: val(l.GlobalId), storey: agg.get(id) ?? null, seed: seedOf(ps), number: val(l.Name) || '', name: val(l.LongName) || '', objectType: val(l.ObjectType) || '', key: ps.ShapeKey || '',
      bounds: ps.Boundaries === undefined || ps.Boundaries === null ? -1 : Number(ps.Boundaries),   // 0.12 #1987
      floorLink: linkOf(ps.FloorLink), ceilingLink: linkOf(ps.CeilingLink) });   // MW.686
  }
  for (const id of safeIds(w, 'IFCSLAB')) {
    const ps = w.readPset(id, FLOOR_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    out.floors.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, seed: seedOf(ps), mode: ps.Mode === 'building' ? 'building' : 'room', kind: ps.Kind || 'wood',
      thickness: Number(ps.Thickness) * w.unitMm, offset: Number(ps.Offset || 0) * w.unitMm, key: ps.ShapeKey || '', typeKey: ps.TypeKey || '', frame: ps.TypeKey ? null : readFrame(w, id), held: heldOf(w, ps) });
  }
  for (const id of safeIds(w, 'IFCCOVERING')) {
    const ps = w.readPset(id, CEILING_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    const mode = ps.Mode === 'building' ? 'building' : ps.Mode === 'outline' ? 'outline' : 'room';   // 0.12 DOME.28: 'outline' = drawn by hand (Points)
    out.ceilings.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, seed: seedOf(ps), mode, held: heldOf(w, ps), points: mode === 'outline' ? ptsOf(ps.Points).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]) : null,
      height: Number(ps.Height) * w.unitMm, thickness: Number(ps.Thickness) * w.unitMm, key: ps.ShapeKey || '', typeKey: ps.TypeKey || '', pattern: CEILING_PATTERNS.some((x) => x.key === ps.Pattern) ? ps.Pattern : '',
      // 0.12 FX.612: a suspended grid of its own: custom panel size, an origin picked on the ceiling plan (null = the outline's centre), an angle (degrees)
      gridU: ps.GridU > 0 ? Number(ps.GridU) * w.unitMm : 0, gridV: ps.GridV > 0 ? Number(ps.GridV) * w.unitMm : 0,
      gridX: ps.GridOrigin === 'set' ? Number(ps.GridX) * w.unitMm : null, gridY: ps.GridOrigin === 'set' ? Number(ps.GridY) * w.unitMm : null, gridAngle: Number(ps.GridAngle) || 0,
      // MW.55: a stretch ceiling (Kind 'stretch'; absent on every other ceiling) with its film settings (mm; Shrink in percent) and the seam Direction ('u' | 'v' | '' = fewest strips)
      ceilingKind: ps.Kind === 'stretch' ? 'stretch' : '', filmWidth: ps.FilmWidth > 0 ? Number(ps.FilmWidth) * w.unitMm : 0, shrink: Number.isFinite(Number(ps.Shrink)) && ps.Shrink !== undefined && ps.Shrink !== null ? Number(ps.Shrink) : null,
      barLength: ps.BarLength > 0 ? Number(ps.BarLength) * w.unitMm : 0, drop: ps.Drop !== undefined && ps.Drop !== null && Number.isFinite(Number(ps.Drop)) ? Number(ps.Drop) * w.unitMm : null, direction: ps.Direction === 'u' || ps.Direction === 'v' ? ps.Direction : '' });
  }
  for (const id of safeIds(w, 'IFCROOF')) {
    const ps = w.readPset(id, ROOF_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    out.roofs.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, walls: ps.WallsLevel || '', seed: seedOf(ps), pitch: Number(ps.PitchDegrees), overhang: Number(ps.Overhang) * w.unitMm,
      thickness: Number(ps.Thickness) * w.unitMm, points: roofPoints(w, ps), gables: String(ps.Gables || '').split(',').filter((x) => x !== '').map(Number), key: ps.ShapeKey || '', typeKey: ps.TypeKey || '', parts: partsOf(w, id),
      // RC.1: per-wall edges, rake overhang, plate height (0 = the walls' top), fascia height (0 = none), soffit
      edges: ps.Edges || '', rake: ps.Rake !== undefined && ps.Rake !== null ? Number(ps.Rake) * w.unitMm : null, plate: Number(ps.PlateHeight || 0) * w.unitMm,
      fascia: ps.FasciaHeight !== undefined && ps.FasciaHeight !== null ? Number(ps.FasciaHeight) * w.unitMm : 0, soffit: ps.Soffit === true || /^(\.?T\.?|true)$/i.test(String(ps.Soffit ?? '')),
      shape: withProfile(w, shapeOfPset(ps, w.unitMm)), gutters: cleanGutters(ps.Gutters), glazing: cleanGlazing(ps.Glazing), gutterTotals: gutterTotalsOf(w, id) });   // MW.367: barrel / mansard (null for a pitched roof); MW.613: gutters and downpipes (null = none)
  }
  return out;
}
/** MW.613: what the roof's own gutters and downpipes add up to (CadCraft_RoofGutters, written with its parts), mm; null = none. */
function gutterTotalsOf(w, id) {
  const g = w.readPset(id, 'CadCraft_RoofGutters');
  return g ? { gutter: Number(g.GutterLength || 0) * w.unitMm, outlets: Number(g.Outlets || 0), pipes: Number(g.Downpipes || 0), downpipe: Number(g.DownpipeLength || 0) * w.unitMm } : null;
}
/** MW.367: the barrel / mansard / glazing settings stored on a roof (mm / degrees), or null. */
function shapeOfPset(ps, u) {
  const kind = String(ps.Shape || '').trim();
  if (kind !== 'barrel' && kind !== 'mansard' && kind !== 'profile') return null;
  const L = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v) * u);
  return readShape({ kind, rise: L(ps.ShapeRise), springs: String(ps.ShapeSprings || ''), lower: ps.ShapeLower === undefined ? undefined : Number(ps.ShapeLower), upper: ps.ShapeUpper === undefined ? undefined : Number(ps.ShapeUpper),
    brk: L(ps.ShapeBreak), barsAlong: L(ps.BarsAlong), barsAcross: L(ps.BarsAcross), barW: L(ps.BarWidth), barD: L(ps.BarDepth),
    profile: ps.ProfileId, flip: ps.Flip, section: typeof ps.ProfileSection === 'string' && ps.ProfileSection.trim() ? ps.ProfileSection : undefined });   // MW.1054: ProfileSection = JSON { w, p: [[t, z mm]] }
}
/** MW.1054: a profile roof takes its line from the project's profile of that id (so a changed profile is followed); one that is gone keeps the line it was made with (gone: true). */
function withProfile(w, sh) {
  if (!sh || sh.kind !== 'profile') return sh;
  let p = null;
  try { p = sh.profile ? memberProfiles(w).find((x) => x.id === sh.profile) : null; } catch (e) { p = null; }
  if (!p) return readShape({ ...sh, gone: !!sh.profile });
  const r = sectionOfProfile(p.loops[0]);
  if (r.error) return Object.assign(readShape({ ...sh, gone: false }), { error: r.error });   // kept as it was made; a new roof or a change is refused with this
  return readShape({ ...sh, section: r.section, width: r.width, gone: false });
}
/** The pset rows for a roof's shape (empty Shape = pitched). */
function shapeRows(w, sh) {
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  if (!sh) return [['Shape', 'IFCLABEL', ' ']];
  const rows = [['Shape', 'IFCLABEL', sh.kind], L('ShapeRise', sh.rise), ['ShapeSprings', 'IFCLABEL', sh.springs], ['ShapeLower', 'IFCREAL', sh.lower], ['ShapeUpper', 'IFCREAL', sh.upper], L('ShapeBreak', sh.brk),
    L('BarsAlong', sh.barsAlong), L('BarsAcross', sh.barsAcross), L('BarWidth', sh.barW), L('BarDepth', sh.barD)];
  if (sh.kind === 'profile') rows.push(['ProfileId', 'IFCIDENTIFIER', sh.profile || ' '], ['Flip', 'IFCBOOLEAN', !!sh.flip], ['ProfileSection', 'IFCTEXT', JSON.stringify({ w: round(sh.width, 3), p: (sh.section || []).map((q) => [round(q[0], 6), round(q[1], 3)]) })]);
  return rows;
}
function safeIds(w, cls) { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } }
/** element → the storey it is aggregated into (spaces) */
function aggParents(w) {
  const m = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    for (const h of r.RelatedObjects || []) m.set(h.value, r.RelatingObject?.value);
  }
  return m;
}
function partsOf(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (r.RelatingObject?.value === id) return (r.RelatedObjects || []).map((h) => h.value);
  }
  return [];
}
/** A short hash of what a shape is made from (rounded to 0.01 mm). */
function shapeKey(...parts) {
  const s = JSON.stringify(parts, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

// ---------------------------------------------------------------------------------------------------------------- writing
function levelOf(levels, storey) { const i = levels.findIndex((l) => l.id === storey); return i >= 0 ? { level: levels[i], above: levels[i + 1] || null, index: i } : null; }

/** 0.12 (#1987): a room is as tall as its ceiling (space-boundaries.js spaceHeight) and is tied to its walls, floor and ceiling (IfcRelSpaceBoundary).
 *  ctx = { L, D, storey, bounds } (storeyLoops, readDerived, the level, boundaryIndex): without it, the level's height and no boundaries, as before. */
function spaceFacts(loop, lv, ctx) {
  if (!ctx) { const h = lv.above ? lv.above.elevation - lv.level.elevation : lv.level.height; return { h, ceiling: null, floor: null, key: shapeKey(loop.poly, loop.holes, h) }; }
  const on = (list) => list.filter((x) => x.storey === ctx.storey);
  const H = spaceHeight(lv, loop, ctx.L, on(ctx.D.ceilings)), floor = floorOf(ctx.L, loop, on(ctx.D.floors));
  return { ...H, floor, key: shapeKey(loop.poly, loop.holes, H.h, floor?.guid || '', H.ceiling?.guid || '') };   // a floor or ceiling put in or taken out writes it again
}
function writeSpace(w, id, loop, lv, ctx = null) {
  const H = spaceFacts(loop, lv, ctx), h = H.h, key = H.key;
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profileVoids(loop.poly, loop.holes), 0, h)])]);
  const a = loop.area;
  w.upsertQto(id, 'Qto_SpaceBaseQuantities', [['Height', 'length', h], ['NetPerimeter', 'length', loop.perimeter], ['GrossPerimeter', 'length', perim(loop.poly)], ['NetFloorArea', 'area', a], ['GrossFloorArea', 'area', Math.abs(loopArea(loop.poly))], ['NetVolume', 'volume', a * h],
    ['FinishCeilingHeight', 'length', h]]);
  const nb = ctx ? writeBoundaries(w, id, loop, { L: ctx.L, h, floor: H.floor, ceiling: H.ceiling, old: ctx.bounds?.get(id) || [] }) : null;
  const sd = labelPoint(loop.poly);
  w.upsertPset(id, ROOM_PSET, [['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))], ['ShapeKey', 'IFCIDENTIFIER', key], ...(nb === null ? [] : [['Boundaries', 'IFCINTEGER', nb]])]);
}
function addSpace(w, storey, loop, lv, number, name, ctx = null) {
  const st = w.api.GetLine(w.mid, storey, false);
  const lp = w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0);
  const id = w.make('IFCSPACE', w.guid(), w.ownerHistory(), w.L(number), null, null, w.H(lp), null, w.L(name), 'ELEMENT', ...(w.v4 ? ['SPACE', null] : ['INTERNAL', null]));
  // spaces decompose their storey
  let rel = null;
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === storey) { rel = rid; break; } }
  if (rel) { const r = w.touch(rel); r.RelatedObjects = [...(r.RelatedObjects || []), w.H(id)]; w.write(r); }
  else w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(storey), [w.H(id)]);
  w.upsertPset(id, 'Pset_SpaceCommon', [['Reference', 'IFCIDENTIFIER', number], ['IsExternal', 'IFCBOOLEAN', false]]);
  writeSpace(w, id, loop, lv, ctx);
  return id;
}

function writeFloor(w, f, loop) {
  const poly = loop.poly, holes = loop.holes || [];
  const fr = f.typeKey ? null : cleanFrame(f.frame);   // 0.12 DOME.30: framed = sheathing + joists, same total thickness
  const key = shapeKey(poly, holes, f.thickness, f.offset, ...(fr ? [fr] : []));   // an unframed floor's key is what it always was
  if (f.key === key) return false;
  w.setShape(f.id, [w.rep('body', 'Body', 'SweptSolid', fr ? frameItems(w, poly, holes, { offset: f.offset, thickness: f.thickness, frame: fr }) : [w.extrude(w.profileVoids(poly, holes), f.offset - f.thickness, f.thickness)])]);
  writeFrame(w, f.id, poly, holes, { offset: f.offset, thickness: f.thickness, frame: fr });
  const a = outlineArea(Math.abs(loopArea(poly)), holes.map((h) => Math.abs(loopArea(h))), ruleOf(w, 'floor')).net;   // BK.11: the shared rule; BK.42: by the project's method
  w.upsertQto(f.id, 'Qto_SlabBaseQuantities', [['Width', 'length', f.thickness], ['Perimeter', 'length', perim(poly)], ['GrossArea', 'area', Math.abs(loopArea(poly))], ['NetArea', 'area', a], ['NetVolume', 'volume', a * f.thickness]]);
  const sd = labelPoint(poly);
  w.upsertPset(f.id, FLOOR_PSET, [['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))], ['ShapeKey', 'IFCIDENTIFIER', key]]);
  return true;
}
function writeCeiling(w, c, loop) {
  const poly = loop.poly, holes = loop.holes || [];
  const key = shapeKey(poly, holes, c.height, c.thickness);
  if (c.key === key) return false;
  w.setShape(c.id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profileVoids(poly, holes), c.height, c.thickness)])]);
  const a = outlineArea(Math.abs(loopArea(poly)), holes.map((h) => Math.abs(loopArea(h))), ruleOf(w, 'finish.ceiling')).net;   // BK.11: the shared rule; BK.42: by the project's method
  w.upsertQto(c.id, 'Qto_CoveringBaseQuantities', [['Width', 'length', c.thickness], ['GrossArea', 'area', Math.abs(loopArea(poly))], ['NetArea', 'area', a]]);
  const sd = labelPoint(poly);
  w.upsertPset(c.id, CEILING_PSET, [['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))], ['ShapeKey', 'IFCIDENTIFIER', key]]);
  return true;
}

export function addFloor(w, { storey, seed, mode = 'room', kind = 'wood', thickness, offset = 0, guid, typeKey = '', frame = null, loop: given = null } = {}) {
  const k = FLOOR_KINDS.find((x) => x.key === kind) || FLOOR_KINDS[0];
  const loop = given || pickLoop(w, storey, seed, mode);   // MW.286: a duplicated floor keeps its source's outline
  const st = w.api.GetLine(w.mid, storey, false);
  const lp = w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0);
  const g = w.gid(guid);
  const name = w.L(tr('model.floor.' + k.key));
  const id = w.make('IFCSLAB', g, w.ownerHistory(), name, null, name, w.H(lp), null, null, 'FLOOR');
  w.noteGuid(g, id);
  w.contain(id, storey);
  // BK.24: with a type, the thickness is the type's and the material is its layer set
  const ty = typeKey ? assignType(w, id, 'floor', typeKey) : null;
  if (!ty) w.associateMaterial(id, w.material(tr('model.mat.' + k.mat)));
  const T = ty ? typeTotal(ty) : thickness > 0 ? thickness : k.t;
  w.upsertPset(id, FLOOR_PSET, [['Mode', 'IFCLABEL', mode], ['Kind', 'IFCLABEL', k.key], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(T))], ['Offset', 'IFCLENGTHMEASURE', round(w.u(offset))], ['TypeKey', 'IFCIDENTIFIER', typeKey || null],
    ['SeedX', 'IFCLENGTHMEASURE', round(w.u(seed[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(seed[1]))], ['ShapeKey', 'IFCIDENTIFIER', '']]);
  w.upsertPset(id, 'Pset_SlabCommon', [['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]]);
  const fr = ty ? null : cleanFrame(frame);
  if (fr) w.upsertPset(id, FRAME_PSET, fr.construction === 'beamblock' ? bbSettingRows(w, fr) : [['Construction', 'IFCLABEL', 'framed']]);   // writeFloor reads it back from the frame given here
  writeFloor(w, { id, thickness: T, offset, key: '', frame: fr, typeKey: ty ? typeKey : '' }, loop);
  return { id, guid: g };
}
export function addCeiling(w, { storey, seed, mode = 'room', height, thickness = 0.5 * IN, guid, typeKey = '', points = null, loop: given = null } = {}) {
  if (mode === 'outline') {   // 0.12 DOME.28: a ceiling drawn by outline keeps its corners (CadCraft_Ceiling Points) and covers just that
    const pr = outlineProblem(points);
    if (pr) throw Object.assign(new Error(pr), { key: pr });
    points = ccwPts(points); seed = labelPoint(points);
  }
  const loop = given || (mode === 'outline' ? ceilingLoop({ mode, points }, null) : pickLoop(w, storey, seed, mode));
  const st = w.api.GetLine(w.mid, storey, false);
  const lp = w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0);
  const g = w.gid(guid);
  const name = w.L(tr('model.ceiling'));
  const id = w.make('IFCCOVERING', g, w.ownerHistory(), name, null, name, w.H(lp), null, null, 'CEILING');
  w.noteGuid(g, id);
  w.contain(id, storey);
  const ty = typeKey ? assignType(w, id, 'ceiling', typeKey) : null;   // BK.24
  if (ty) thickness = typeTotal(ty); else w.associateMaterial(id, w.material(tr('model.mat.gypsum')));
  w.upsertPset(id, CEILING_PSET, [['Mode', 'IFCLABEL', mode], ['Height', 'IFCLENGTHMEASURE', round(w.u(height))], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(thickness))], ['TypeKey', 'IFCIDENTIFIER', typeKey || null],
    ...(mode === 'outline' ? [['Points', 'IFCTEXT', ptsText(points.map((q) => [w.u(q[0]), w.u(q[1])]))]] : []),
    ['SeedX', 'IFCLENGTHMEASURE', round(w.u(seed[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(seed[1]))], ['ShapeKey', 'IFCIDENTIFIER', '']]);
  writeCeiling(w, { id, height, thickness, key: '' }, loop);
  return { id, guid: g };
}
const ptsText = (p) => p.map((q) => round(q[0], 3) + ',' + round(q[1], 3)).join(';');
const ptsOf = (s) => String(s || '').split(';').map((x) => x.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite));
const ccwPts = (p) => (loopArea(p) < 0 ? p.slice().reverse() : p.slice());
/** A drawn ceiling outline must have 3 or more corners, no crossing edges and more than 0.01 m²: a lang key, or null. */
export function outlineProblem(p) {
  if (!Array.isArray(p) || p.length < 3 || p.some((q) => !Array.isArray(q) || !q.every(Number.isFinite))) return 'model.err.ce.shape';
  if (Math.abs(loopArea(p)) < 10000) return 'model.err.ce.shape';
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    if (Math.abs(i - j) <= 1 || (i === 0 && j === p.length - 1)) continue;
    const a = p[i], b = p[(i + 1) % p.length], c = p[j], d = p[(j + 1) % p.length];
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return 'model.err.ce.shape';
  }
  return null;
}
/** The room (or building outline) at a seed on a storey, or a refusal. */
function pickLoop(w, storey, seed, mode) {
  const L = storeyLoops(w, storey);
  const loop = loopAt(mode === 'building' ? L.outlines : L.rooms, seed);
  if (!loop) throw Object.assign(new Error(mode === 'building' ? 'model.err.nobuilding2' : 'model.err.noroom'), { key: mode === 'building' ? 'model.err.nobuilding2' : 'model.err.noroom' });
  return loop;
}

// ---- roofs ----
export function addRoof(w, { storey, seed, pitch = 26.565, overhang, gables = [], thickness = 8 * IN, guid, edges = '', rake, plate = 0, fascia, soffit, typeKey = '', shape = null, gutters = null, glazing = null, host: hostLevel = null, points = null } = {}) {
  const shp = withProfile(w, readShape(shape));   // MW.1054
  if (shp?.error) throw Object.assign(new Error(shp.error), { key: shp.error });
  const rty = typeKey ? ensureTypeLine(w, 'roof', typeKey).type : null;   // BK.24: a typed roof is as thick as its type
  if (rty) thickness = typeTotal(rty);
  // MW.1708: the type's eaves fill only what the caller left out (the tool and file readers pass their own)
  const te = rty?.eaves || {};
  overhang = overhang ?? te.overhang ?? 12 * IN;
  rake = rake ?? te.rake ?? null;
  fascia = fascia ?? te.fasciaHeight ?? ROOF_DEFAULTS.fascia;
  soffit = soffit ?? te.soffit ?? true;
  if (rty && gutters == null && rty.gutters) gutters = rty.gutters;   // MW.613: a new roof of a type takes the type's gutters and downpipes (the roof's own setting is the override)
  const L = storeyLoops(w, storey);
  const own = isOwn({ points }) ? points : null;
  const outline = roofOutline({ seed, points: own }, L);
  if (!outline) throw Object.assign(new Error('model.err.nobuilding2'), { key: 'model.err.nobuilding2' });
  const kinds = edgeKinds(outline.poly, L.walls, { pitch, overhang, rake, gables, edges, shape: shp, points: own });
  const plan = roofGeometry(outline.poly, kinds, { thickness, plate: 0, fascia, soffit });
  if (plan.error) throw Object.assign(new Error(plan.error), { key: plan.error });
  const levels = readLevels(w), lv = levelOf(levels, storey);
  const host = levels.find((l) => l.id === hostLevel) || lv.above || lv.level;   // a generated building keeps its roof on its own top level
  const st = w.api.GetLine(w.mid, host.id, false);
  const lp = w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0);
  const g = w.gid(guid);
  const name = w.L(tr('model.roof'));
  const id = w.make('IFCROOF', g, w.ownerHistory(), name, null, name, w.H(lp), null, null, ...(w.v4 ? [gables.length || edges ? 'GABLE_ROOF' : 'HIP_ROOF'] : ['NOTDEFINED']));
  w.noteGuid(g, id);
  w.contain(id, host.id);
  const wallsGuid = lv.level.guid;
  w.upsertPset(id, ROOF_PSET, [['WallsLevel', 'IFCIDENTIFIER', wallsGuid], ['PitchDegrees', 'IFCREAL', pitch], ['Overhang', 'IFCLENGTHMEASURE', round(w.u(overhang))],
    ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(thickness))], ['Gables', 'IFCLABEL', gables.join(',')], ['SeedX', 'IFCLENGTHMEASURE', round(w.u(seed[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(seed[1]))], ['ShapeKey', 'IFCIDENTIFIER', ''],
    ['Edges', 'IFCTEXT', edges || null], ['Rake', 'IFCLENGTHMEASURE', rake === null || rake === undefined ? null : round(w.u(rake))], ['PlateHeight', 'IFCLENGTHMEASURE', round(w.u(plate || 0))],
    ['FasciaHeight', 'IFCLENGTHMEASURE', round(w.u(fascia || 0))], ['Soffit', 'IFCBOOLEAN', !!soffit], ['TypeKey', 'IFCIDENTIFIER', typeKey || null], ...shapeRows(w, shp), ...(cleanGutters(gutters) ? [['Gutters', 'IFCTEXT', JSON.stringify(cleanGutters(gutters))]] : []), ...(cleanGlazing(glazing) ? [['Glazing', 'IFCTEXT', JSON.stringify(cleanGlazing(glazing))]] : [])]);
  if (own) w.upsertPset(id, ROOF_PSET, [['Points', 'IFCTEXT', own.map((p) => `${round(w.u(p[0]), 4)},${round(w.u(p[1]), 4)}`).join(';')]]);   // MW.1654
  if (rty) assignType(w, id, 'roof', typeKey);
  writeRoof(w, { points: own, id, guid: g, storey: host.id, walls: wallsGuid, seed, pitch, overhang, gables, thickness, key: '', parts: [], edges, rake, plate, fascia, soffit, shape: shp, gutters: cleanGutters(gutters), glazing: cleanGlazing(glazing) }, { outline, levels, L });
  return { id, guid: g };
}

/** Make a roof's parts again (its face slabs and gable walls) from the walls' outline under it. */
function writeRoof(w, r, ctx = {}) {
  const levels = ctx.levels || readLevels(w);
  const wallsLv = levels.find((l) => l.guid === r.walls);
  if (!wallsLv) return false;
  const L = ctx.L || storeyLoops(w, wallsLv.id);
  const outline = ctx.outline || roofOutline(r, L);
  if (!outline) return false;
  // the roof sits on the tallest wall's top (or its own plate height), in its own storey's axes
  const top = L.walls.reduce((m, x) => Math.max(m, x.baseOffset + x.height), 0) || wallsLv.height;
  const key = shapeKey(outline.poly, r.pitch, r.overhang, r.gables, r.thickness, top, wallsLv.elevation, r.edges || '', r.rake, r.plate || 0, r.fascia || 0, !!r.soffit, shapeText(r.shape), r.gutters || null, glazingText(r.glazing),
    L.walls.map((x) => [x.guid, x.a, x.b, x.t, x.baseOffset + x.height]));
  if (r.key === key && r.parts.length) return false;
  // RC.1 (res-roof.js): faces from the walls' outline with a pitch per wall, gable walls, fascia, soffit
  if (r.shape?.error) return false;   // MW.1054: a profile that no longer gives a line: the roof stays as it was made
  const made = writeRoofParts(w, r, { wallsLv, L, outline, top });
  if (!made) return false;
  const sd = isOwn(r) ? r.seed : labelPoint(outline.poly);   // MW.1654: its own outline keeps the seed that finds the walls again
  w.upsertPset(r.id, ROOF_PSET, [...(r.shape?.kind === 'profile' && !r.shape.gone ? shapeRows(w, r.shape).filter((q) => q[0] === 'ProfileSection') : []), ['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))], ['ShapeKey', 'IFCIDENTIFIER', key]]);
  return true;
}

// ---------------------------------------------------------------------------------------------------------------- sync
/** MW.1054: roofs made from a drawn profile follow it: made again for every level that has one (called in the same step as the profile's change). */
export function syncProfileRoofs(w) {
  let n = 0;
  const D = readDerived(w), levels = readLevels(w), done = new Set();
  for (const r of D.roofs) {
    if (r.shape?.kind !== 'profile') continue;
    const lv = levels.find((l) => l.guid === r.walls);
    if (!lv || done.has(lv.id)) continue;
    done.add(lv.id);
    const k = syncDerived(w, lv.id);
    n += (k?.changed || 0) + (k?.made || 0);
  }
  return n;
}
/** Bring a level's rooms, floors, ceilings (and the roofs over its walls) up to date with its walls. */
export function syncDerived(w, storey) {
  const levels = readLevels(w), lv = levelOf(levels, storey);
  if (!lv) return { made: 0, changed: 0, dropped: 0 };
  const L = storeyLoops(w, storey);
  const D = readDerived(w);
  let made = 0, changed = 0, dropped = 0;
  // rooms
  const taken = new Set(), gone = [];
  const spaces = D.spaces.filter((x) => x.storey === storey);
  const SB = { L, D, storey, bounds: boundaryIndex(w) };   // 0.12 #1987: what writeSpace needs for the height and the boundaries
  const alive = [], redrawn = [];   // MW.686
  for (const sp of spaces) { const loop = loopAt(L.rooms, sp.seed); if (loop) followRoom(D, sp, loop); }
  for (const sp of spaces) {
    const loop = loopAt(L.rooms, sp.seed);
    if (!loop || taken.has(loop)) {
      gone.push(sp.id);
      if (!loop && (sp.floorLink || sp.ceilingLink)) redrawn.push({ sp, old: storedShape(w, sp.id)?.points });   // MW.686: redrawn away from its point
      continue;
    }
    taken.add(loop);
    alive.push({ sp, loop });
    // 0.12 #1987: the key holds its height under its ceiling and its floor and ceiling; Boundaries = how many it was given, so a room
    // written before 0.12 (none said) or one that lost a wall's boundary is written again
    if (sp.key !== spaceFacts(loop, lv, SB).key || sp.bounds !== (SB.bounds.get(sp.id) || []).length) { writeSpace(w, sp.id, loop, lv, SB); changed++; }
  }
  if (gone.length) { w.dropProduct(gone); dropped += gone.length; }
  const used = new Set(D.spaces.filter((x) => x.storey === storey && !gone.includes(x.id)).map((x) => x.number));
  let n = 1;
  for (const loop of L.rooms) {
    if (taken.has(loop)) continue;
    while (used.has(roomNumber(lv.index, n))) n++;
    const num = roomNumber(lv.index, n);
    used.add(num);
    const id = addSpace(w, storey, loop, lv, num, tr('model.room.name', { n }), SB);
    alive.push({ sp: { id, storey, floorLink: '', ceilingLink: '' }, loop, fresh: true });
    made++;
  }
  // MW.686: a room drawn again over where one stood (one new room there, no doubt which) takes its floor and ceiling along
  for (const { sp, old } of redrawn) {
    const there = old?.length >= 3 ? alive.filter((r) => r.fresh && inPoly(...labelPoint(r.loop.poly), old)) : [];
    if (there.length !== 1) continue;
    const r = there[0];
    r.sp.floorLink = sp.floorLink; r.sp.ceilingLink = sp.ceilingLink; r.fresh = false;
    followRoom(D, r.sp, r.loop);
    w.upsertPset(r.sp.id, ROOM_PSET, [['FloorLink', 'IFCIDENTIFIER', sp.floorLink || '-'], ['CeilingLink', 'IFCIDENTIFIER', sp.ceilingLink || '-']]);
    writeSpace(w, r.sp.id, r.loop, lv, { ...SB, bounds: boundaryIndex(w) });
  }
  // floors and ceilings on this level
  for (const f of D.floors.filter((x) => x.storey === storey)) {
    const loop = f.held || loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
    if (loop && writeFloor(w, f, loop)) changed++;
  }
  for (const c of D.ceilings.filter((x) => x.storey === storey)) {
    const loop = c.held || ceilingLoop(c, L);
    if (loop && writeCeiling(w, c, loop)) changed++;
  }
  writeLinks(w, L, D, storey, alive);   // MW.686
  // roofs over this level's walls
  for (const r of D.roofs.filter((x) => x.walls === lv.level.guid)) if (writeRoof(w, r, { levels, L })) changed++;
  changed += syncResidential(w, storey, { levels, L });
  return { made, changed, dropped };
}
const roomNumber = (levelIndex, n) => String((levelIndex + 1) * 100 + n);

/** Change a floor, ceiling, roof or room: { thickness, offset, kind, height, pitch, overhang, gables, name, number }. */
/** The frame's settings into the slab's pset (writeFloor then makes the body and the figures): null puts the floor back to a slab. */
function writeFramePset(w, id, frame) {
  const f = cleanFrame(frame);
  if (!f) { if (w.readPset(id, FRAME_PSET)) w.upsertPset(id, FRAME_PSET, [['Construction', 'IFCLABEL', 'concrete']]); return; }
  if (f.construction === 'beamblock') { w.upsertPset(id, FRAME_PSET, bbSettingRows(w, f)); return; }   // 0.13 MW.108
  w.upsertPset(id, FRAME_PSET, [['Construction', 'IFCLABEL', 'framed'], ['JoistSpacing', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.spacing))], ['JoistDirection', 'IFCREAL', round(f.direction, 4)],
    ['SheathingThickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.sheathing))], ['JoistWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.width))], ['Joists3D', 'IFCBOOLEAN', f.joists3d]]);
}
export function updateDerived(w, guid, ch = {}) {
  const D = readDerived(w);
  const all = [...D.spaces.map((x) => ['space', x]), ...D.floors.map((x) => ['floor', x]), ...D.ceilings.map((x) => ['ceiling', x]), ...D.roofs.map((x) => ['roof', x])];
  const hit = all.find(([, x]) => x.guid === guid);
  if (!hit) throw Object.assign(new Error('model.err.gone'), { key: 'model.err.gone' });
  const [kind, x] = hit;
  const L = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))], PL = (k, v) => [k, 'IFCPOSITIVELENGTHMEASURE', round(w.u(v))];
  if (kind === 'space') {
    const l = w.touch(x.id);
    if (ch.number !== undefined && String(ch.number).trim()) l.Name = w.L(String(ch.number).trim());
    if (ch.name !== undefined && String(ch.name).trim()) l.LongName = w.L(String(ch.name).trim());
    w.write(l);
    if (ch.number !== undefined) w.upsertPset(x.id, 'Pset_SpaceCommon', [['Reference', 'IFCIDENTIFIER', String(ch.number).trim()]]);
    return { kind, storey: x.storey };
  }
  const rows = [['ShapeKey', 'IFCIDENTIFIER', '']];
  // 0.10 BK.24: a type swap. The element is the same element (its GlobalId, place, room and data stay): only its type, its
  // thickness and its material change. '' takes the type off (the thickness stays). While it has a type, the type gives the thickness.
  if (ch.typeKey !== undefined) {
    if (ch.typeKey) { const ty = assignType(w, x.id, kind, ch.typeKey); ch = { ...ch, thickness: typeTotal(ty) }; }
    else releaseType(w, x.id);
    rows.push(['TypeKey', 'IFCIDENTIFIER', ch.typeKey || '']);
  } else if (x.typeKey && ch.thickness !== undefined) { ch = { ...ch }; delete ch.thickness; }
  if (kind === 'floor') {
    if (Number.isFinite(ch.offset) && Math.abs(ch.offset - x.offset) > 1e-6) pinGuardProps(w, x.id, ['heightOffset']);   // MW.315: a pinned floor keeps its height (its thickness and type stay free)
    if (ch.thickness > 0) rows.push(PL('Thickness', ch.thickness));
    if (Number.isFinite(ch.offset)) rows.push(L('Offset', ch.offset));
    if (ch.frame !== undefined) writeFramePset(w, x.id, ch.frame);   // 0.12 DOME.30: null = concrete
    if (ch.kind && FLOOR_KINDS.some((k) => k.key === ch.kind)) { rows.push(['Kind', 'IFCLABEL', ch.kind]); const nm = w.L(tr('model.floor.' + ch.kind)); const l = w.touch(x.id); l.Name = nm; l.ObjectType = nm; w.write(l); }
    w.upsertPset(x.id, FLOOR_PSET, rows);
  } else if (kind === 'ceiling') {
    if (ch.thickness > 0) rows.push(PL('Thickness', ch.thickness));
    if (Number.isFinite(ch.height)) rows.push(L('Height', ch.height));
    if (ch.points !== undefined && x.mode === 'outline') {   // 0.12 DOME.28: the outline drawn again
      const pr = outlineProblem(ch.points);
      if (pr) throw Object.assign(new Error(pr), { key: pr });
      const pts = ccwPts(ch.points), sd = labelPoint(pts);
      rows.push(['Held', 'IFCBOOLEAN', false], ['Points', 'IFCTEXT', ptsText(pts.map((q) => [w.u(q[0]), w.u(q[1])]))], ['SeedX', 'IFCLENGTHMEASURE', round(w.u(sd[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(sd[1]))]);
    }
    if (ch.pattern !== undefined) {
      if (!CEILING_PATTERNS.some((p) => p.key === ch.pattern)) throw Object.assign(new Error('model.err.ce.pattern'), { key: 'model.err.ce.pattern' });
      rows.push(['Pattern', 'IFCLABEL', ch.pattern]);
    }
    // 0.12 FX.612: the suspended grid (CadCraft_Ceiling GridU / GridV / GridOrigin / GridX / GridY / GridAngle; plain properties, IFC-safe)
    if (Number.isFinite(ch.gridU) && ch.gridU > 0) rows.push(PL('GridU', ch.gridU));
    if (Number.isFinite(ch.gridV) && ch.gridV > 0) rows.push(PL('GridV', ch.gridV));
    if (ch.gridX === null) rows.push(['GridOrigin', 'IFCLABEL', 'auto']);
    else if (Number.isFinite(ch.gridX) && Number.isFinite(ch.gridY)) rows.push(['GridOrigin', 'IFCLABEL', 'set'], L('GridX', ch.gridX), L('GridY', ch.gridY));
    if (Number.isFinite(ch.gridAngle)) rows.push(['GridAngle', 'IFCREAL', round(((ch.gridAngle % 180) + 180) % 180, 4)]);
    // MW.55: the stretch ceiling's kind and film settings (plain properties, IFC-safe); Kind '' turns it back into a plain ceiling
    if (ch.ceilingKind !== undefined) {
      if (ch.ceilingKind !== '' && ch.ceilingKind !== 'stretch') throw Object.assign(new Error('model.err.ce.kind'), { key: 'model.err.ce.kind' });
      rows.push(['Kind', 'IFCLABEL', ch.ceilingKind]);
    }
    if (Number.isFinite(ch.filmWidth)) { if (!(ch.filmWidth >= 300)) throw Object.assign(new Error('model.err.ce.film'), { key: 'model.err.ce.film' }); rows.push(PL('FilmWidth', ch.filmWidth)); }
    if (Number.isFinite(ch.shrink)) { if (!(ch.shrink >= 0 && ch.shrink < 50)) throw Object.assign(new Error('model.err.ce.shrink'), { key: 'model.err.ce.shrink' }); rows.push(['Shrink', 'IFCREAL', round(ch.shrink, 4)]); }
    if (Number.isFinite(ch.barLength)) { if (!(ch.barLength >= 300)) throw Object.assign(new Error('model.err.ce.bar'), { key: 'model.err.ce.bar' }); rows.push(PL('BarLength', ch.barLength)); }
    if (Number.isFinite(ch.drop)) { if (!(ch.drop >= 0)) throw Object.assign(new Error('model.err.ce.drop'), { key: 'model.err.ce.drop' }); rows.push(L('Drop', ch.drop)); }
    if (ch.direction !== undefined) { if (!['', 'u', 'v'].includes(ch.direction)) throw Object.assign(new Error('model.err.ce.dir'), { key: 'model.err.ce.dir' }); rows.push(['Direction', 'IFCLABEL', ch.direction]); }
    w.upsertPset(x.id, CEILING_PSET, rows);
  } else {
    if (ch.thickness > 0) rows.push(PL('Thickness', ch.thickness));
    if (Number.isFinite(ch.overhang) && ch.overhang >= 0) rows.push(L('Overhang', ch.overhang));
    if (Number.isFinite(ch.pitch)) {
      if (!(ch.pitch > 1 && ch.pitch < 80)) throw Object.assign(new Error('model.err.pitch'), { key: 'model.err.pitch' });
      rows.push(['PitchDegrees', 'IFCREAL', ch.pitch]);
    }
    if (Array.isArray(ch.gables)) {
      rows.push(['Gables', 'IFCLABEL', ch.gables.join(',')]);
      if (w.v4) { const l = w.touch(x.id); l.PredefinedType = ch.gables.length ? 'GABLE_ROOF' : 'HIP_ROOF'; w.write(l); }
    }
    // RC.1: per-wall edges, rake overhang, plate height, fascia, soffit
    if (typeof ch.edges === 'string') rows.push(['Edges', 'IFCTEXT', ch.edges || ' ']);
    if (Number.isFinite(ch.rake) && ch.rake >= 0) rows.push(L('Rake', ch.rake));
    if (Number.isFinite(ch.plate) && ch.plate >= 0) rows.push(L('PlateHeight', ch.plate));
    if (Number.isFinite(ch.fascia) && ch.fascia >= 0) rows.push(L('FasciaHeight', ch.fascia));
    if (typeof ch.soffit === 'boolean') rows.push(['Soffit', 'IFCBOOLEAN', ch.soffit]);
    if (ch.gutters !== undefined) rows.push(['Gutters', 'IFCTEXT', ch.gutters === null || ch.gutters.on === false ? ' ' : JSON.stringify(cleanGutters({ ...(x.gutters || {}), ...ch.gutters }) || ' ')]);   // 0.15 MW.613: null / { on: false } = none
    if (ch.glazing !== undefined) rows.push(['Glazing', 'IFCTEXT', ch.glazing === null || ch.glazing.on === false ? ' ' : JSON.stringify(cleanGlazing({ ...(x.glazing || {}), ...ch.glazing }) || ' ')]);   // 0.15 MW.613: panes and bars on the chosen planes; null = none
    // MW.367: the shape (a barrel, a mansard, glazing); null = back to a pitched roof
    let newShape = x.shape;
    if (ch.shape !== undefined) { newShape = ch.shape === null ? null : withProfile(w, readShape({ ...(x.shape || {}), ...ch.shape }));
      if (newShape?.error) throw Object.assign(new Error(newShape.error), { key: newShape.error }); rows.push(...shapeRows(w, newShape)); }
    // a roof that can't be made with the new numbers is refused, not left broken
    const levels = readLevels(w), wl = levels.find((l) => l.guid === x.walls);
    if (wl) {
      const SL = storeyLoops(w, wl.id), o = roofOutline(x, SL);
      const nx = { pitch: ch.pitch ?? x.pitch, overhang: ch.overhang ?? x.overhang, gables: ch.gables ?? x.gables, edges: typeof ch.edges === 'string' ? ch.edges : x.edges, rake: ch.rake ?? x.rake, shape: newShape, points: x.points };
      const pl = o && roofGeometry(o.poly, edgeKinds(o.poly, SL.walls, nx), { thickness: ch.thickness > 0 ? ch.thickness : x.thickness, fascia: ch.fascia ?? x.fascia, soffit: ch.soffit ?? x.soffit });
      if (pl?.error) throw Object.assign(new Error(pl.error), { key: pl.error });
    }
    w.upsertPset(x.id, ROOF_PSET, rows);
    return { kind, storey: levels.find((l) => l.guid === x.walls)?.id ?? null };
  }
  return { kind, storey: x.storey };
}

export function deleteDerived(w, guids) {
  const D = readDerived(w), list = [];
  for (const x of [...D.spaces, ...D.floors, ...D.ceilings, ...D.roofs]) if (guids.includes(x.guid)) { list.push(x.id, ...(x.parts || [])); }
  if (list.length) w.dropProduct(list);
  return new Set([...D.floors, ...D.ceilings].filter((x) => guids.includes(x.guid) && x.storey !== null).map((x) => x.storey));   // 0.12 #1987: levels whose rooms follow
}

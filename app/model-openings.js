/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-openings.js — doors and windows hosted in walls (0.5 part 3, BM.4): starter types, the IFC they are written as,
 * reading them back, and their plan symbols. No DOM: bin/test-bimcraft.mjs --model runs it in Node.
 *
 *   DOOR_TYPES, WINDOW_TYPES, openingType(key)       key, kind ('door' | 'window'), default width / height / sill (mm)
 *   handKind(type)           'hinges' | 'slides' | 'folds' | null: what flipping the hand (a | b) changes
 *   readOpenings(w, storey?) → [{ id, guid, kind, typeKey, typeName, openingId, wall (id), wallGuid, storey, offset, width,
 *                                 height, sill, hand ('a' | 'b'), face ('left' | 'right') }]
 *   addOpening(w, { wall, typeKey, offset, width, height, sill, hand, face, guid })   → { id, guid, opening }
 *   updateOpening(w, guid, { offset, width, height, sill, typeKey, hand, face, wall })   (wall: another wall's GlobalId)
 *   deleteOpenings(w, guids) → { walls: [GlobalIds of the hosts] }
 *   regenOpenings(w, wall)       shapes of everything a wall hosts (after its thickness changed)
 *   fitOffset(wall, width, offset, { gap }) → the offset clamped so the opening stays in the wall, or null when it can't
 *   openingSymbol(op, wall)  → { lines, arcs, thin, dashed, poly } plan symbol (swing arc, leaves, panels, sash lines)
 *
 * 0.14 MW.153: a window with CadCraft_ProjectingWindow (projecting-window.js) has the box / bay / bow solids for its body instead
 * of the flat parts; the opening in the wall is the same.
 *
 * Offsets run along the wall from its start (the wall's own X) to the opening's near edge; `sill` is above the level's
 * floor; `face` is the side of the wall a door swings to (its left = +Y of the wall's axes, or its right) — for a window,
 * the side its frame sits on (the outside); `hand` is the end of the opening the hinges are at ('a' = towards the wall's
 * start).
 *
 * Written as (Design Transfer View): IfcOpeningElement (.OPENING.) placed relative to the WALL's placement at (offset, 0,
 * sill − the wall's base offset), X along the wall, its Body a box through the wall (10 mm proud of each face), related
 * by IfcRelVoidsElement (the wall's shape is cut by it — cc-ifc booleans); the IfcDoor / IfcWindow placed relative to the
 * opening (same axes), OverallWidth / OverallHeight, PredefinedType + OperationType (doors) / PartitioningType (windows),
 * its Body built from the parameters (frame, leaves or sashes, glass — coloured with IfcStyledItem), IfcRelFillsElement,
 * contained in the storey, typed by its family's size (0.6 DC.114, family-model.js: one IfcDoorType / IfcWindowType — IFC2X3
 * IfcDoorStyle / IfcWindowStyle — per family and size, grouped by the family's IfcGroup; files from before families keep
 * their one IfcDoorType per starter kind with CadCraft_DoorType Key until an element is changed), Pset_DoorCommon / Pset_WindowCommon (Reference, IsExternal = the wall's), Qto_DoorBaseQuantities
 * / Qto_WindowBaseQuantities (Width, Height, Area), CadCraft_Door / CadCraft_Window (TypeKey = the starter kind its plan
 * symbol and hand follow, Family = its family's key, Width, Height, Sill, Hand, Face); the body is the family's solids
 * (family-starters.js: the starter kinds drawn exactly as before families) for its size and its wall; the opening gets CadCraft_Opening (Width, Height) so the wall's net quantities can take it off. Moving or
 * deleting the wall moves or deletes all of it (placements are relative; model-walls.js deleteWalls).
 */
import { ids, val, deleteLine } from './ifc-util.js';
import { pinGuard } from './pin-core.js';
import { round } from './model-write.js';
import { readWalls, WALL_PSET, wallLevelsPassed } from './model-walls.js';
import { readLevels } from './model-levels.js';
import { t as tr } from './i18n.js';
import { FLOOR, openingAdvice, advise } from './draw-advice.js';   // 0.10 BK.73
import { DOOR_TYPES, WINDOW_TYPES, openingType, openingTypeName, handKind } from './opening-types.js';
import { STYLES, familyFor, familyIndex, sizeTypeFor, evaluateFamily, bodyItems, solidItem, sizeValues, evalCtx, readInstance, writeInstance, instanceValues, rangeProblem } from './family-model.js';
import { hostFrame, hostOffset, openingCut, wallGeom } from './model-arcs.js';
import { taperOf, facesAt, thicknessAt } from './wall-taper.js';   // FX.1069: a wall thicker at one end: the opening takes the thickness where it stands
import { SUNSHADE_PSET, cleanShade, shadeSolids, shadePlan } from './sunshade.js';   // 0.13 MW.113: a sunshade on a window
import { PROJECT_PSET, refusal as projectRefusal, fitProject, projectSolids, projectPlan } from './projecting-window.js';   // 0.14 MW.153: a window standing out from its wall
import { foreignNiche } from './niche-recess.js';   // MW.46: another program's box recess read as a niche
import { typeFrame } from './ifc-place.js';   // 0.6 round 2 (bim-comforts_PART_2): openings in curved walls
import { readStyles } from './opening-styles.js';   // 0.14 MW.563: named styles
import { readHead, outlineBox, outlineSimple, SHAPE_PSET } from './opening-heads.js';   // MW.1647: the hole a family's void cuts
import { headBody } from './head-body.js';
import { voidWords } from './family-void-words.js';
import { hull2 } from './family-points.js';   // MW.1735: a loft void seen face on
import { loftWords } from './family-loft-words.js';
import { cleanDetail, kindSolids, barSolids, kindSymbol, pivotAt } from './opening-kinds.js';   // 0.14 MW.221: more kinds, glazing bars
import { cornerAt } from './design-checks.js';   // where a wall joined at an end begins: the Design checks' rule
import { rivalWalls } from './design-option-read.js';

const IN = 25.4;
export const DOOR_PSET = 'CadCraft_Door';
export const WINDOW_PSET = 'CadCraft_Window';
export const OPENING_PSET = 'CadCraft_Opening';
/**
 * 0.7 BIM-MLWALL: a door's sill is 0 — except on a wall that runs up through levels, where a door on an upper level stands on that
 * level's floor: the sill is then that floor's height above the wall's own level. Anything else comes out 0.
 */
export function doorSill(w, host, sill) {
  if (!(sill > 0)) return 0;
  const levels = readLevels(w), base = levels.find((l) => l.id === host.storey);
  if (!base) return 0;
  return wallLevelsPassed(host, levels).some((l) => Math.abs(l.elevation - base.elevation - sill) <= 1) ? sill : 0;
}
const PROUD = 10;   // the opening box stands this far out of each wall face, so the cut always goes through

export { DOOR_TYPES, WINDOW_TYPES, ROOF_WINDOW, openingType, openingTypeName, handKind } from './opening-types.js';
const FRAME = 1.5 * IN, LEAF = 1.75 * IN, WFRAME = 2 * IN, WDEPTH = 4.5 * IN, GLASS = 6;

// ---------------------------------------------------------------------------------------------------------------- reading
/** MW.272: a sill is above the level, a wall's height above its base: on a raised wall (a course) the top is measured from the base. */
const raised = (host) => Math.max(0, host.baseOffset || 0);
const keynoteKey = (w, id) => { const k = w.readPset(id, 'CadCraft_Keynote')?.Key; return k ? String(k) : ''; };
export function readOpenings(w, storey = null, walls = readWalls(w)) {
  const R = w.hostIndex(), out = [];
  const byId = new Map(walls.map((x) => [x.id, x]));
  for (const cls of ['IFCDOOR', 'IFCWINDOW']) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      const ps = w.readPset(id, cls === 'IFCDOOR' ? DOOR_PSET : WINDOW_PSET);
      if (!ps) continue;
      const openingId = R.filledBy.get(id), wallId = openingId ? R.voidHost.get(openingId) : null, wall = byId.get(wallId);
      if (!wall || (storey !== null && wall.storey !== storey)) continue;
      const line = w.api.GetLine(w.mid, id, false), op = w.api.GetLine(w.mid, openingId, false);
      const M = w.relMatrix(wall.lp, op.ObjectPlacement.value);
      const typeId = typeOf(w, id), library = ps.Library ? libraryOf(w, typeId) : null, size = typeId && !library ? familyIndex(w).sizes.get(typeId) : null;
      out.push({
        id, guid: val(line.GlobalId), kind: cls === 'IFCDOOR' ? 'door' : 'window', typeKey: ps.TypeKey || '', typeName: val(line.ObjectType) || val(line.Name) || '',
        openingId, opening: val(op.GlobalId), wall: wallId, wallGuid: wall.guid, storey: wall.storey,
        offset: hostOffset(wall, M, Number(ps.Width) * w.unitMm), width: Number(ps.Width) * w.unitMm, height: Number(ps.Height) * w.unitMm, sill: M[14] + wall.baseOffset,
        hand: ps.Hand === 'b' ? 'b' : 'a', face: ps.Face === 'right' ? 'right' : 'left', name: val(line.Name) || '', mark: val(line.Tag) || '',
        family: String(ps.Family || size?.family || ps.TypeKey || ''), typeId, sizeName: size?.name || '', values: size?.values || {},
        ...(() => { const h = readHead(w, openingId); return h ? { head: h } : {}; })(),   // MW.1647: the outline its family's void cuts
        instance: (() => { if (library) return {}; const f0 = familyFor(w, String(ps.Family || size?.family || '')); return f0 ? readInstance(w, id, f0) : {}; })(),   // 0.7 BIM-FAM-MORE (7): what this element sets itself
        library,   // 2026-11-02: a Library door / window (its type and frame), else null
        shade: cls === 'IFCWINDOW' && !library ? readShade(w, id) : null,   // 0.13 MW.113: the sunshade of a window, else null
        project: cls === 'IFCWINDOW' && !library ? readProject(w, id) : null,   // 0.14 MW.153: it stands out as a box, bay or bow, else null
        detail: library ? null : readDetail(w, id),   // 0.14 MW.221: the settings of its kind and its glazing bars, else null
        style: library ? null : readStyleId(w, id),   // 0.14 MW.563: the id of its style, else null
        ...(keynoteKey(w, id) ? { keynote: keynoteKey(w, id) } : {}),   // MW.1093: the keynote picked from the project's table
      });
    }
  }
  return out;
}

/** 0.13 MW.113: the sunshade a window carries (CadCraft_Sunshade, lengths in the file's unit), cleaned, or null. */
const SHADE_LEN = { projection: 'Projection', thickness: 'Thickness', above: 'Above', past: 'Past', depth: 'Depth', blade: 'Blade', spacing: 'Spacing', standoff: 'Standoff' };
function readShade(w, id) {
  const ps = w.readPset(id, SUNSHADE_PSET);
  if (!ps || !ps.Kind) return null;
  const raw = { kind: String(ps.Kind), count: ps.Count, tilt: ps.Tilt, latitude: ps.Latitude };
  for (const [k, n] of Object.entries(SHADE_LEN)) if (ps[n] !== undefined && ps[n] !== null) raw[k] = Number(ps[n]) * w.unitMm;
  return cleanShade(raw);
}
/** Take a property set of ours off an element, with its lines. */
export function dropOwnPset(w, id, name) {
  const d = w.defNamed(id, name);
  if (!d) return;
  const props = (d.line.HasProperties || []).map((h) => h.value);
  w.touch(d.rel); deleteLine(w.api, w.mid, d.rel); w.dropTree(d.def); for (const p of props) w.dropTree(p);
  w._defs = null;
}
/** Replace the window's sunshade set: gone when there is none. */
function writeShade(w, id, shade) {
  dropOwnPset(w, id, SUNSHADE_PSET);
  if (!shade) return;
  const L = (v) => round(w.u(v));
  const rows = [['Kind', 'IFCLABEL', shade.kind]];
  for (const [k, n] of Object.entries(SHADE_LEN)) if (shade[k] !== undefined) rows.push([n, 'IFCPOSITIVELENGTHMEASURE', L(shade[k])]);
  if (shade.count !== undefined) rows.push(['Count', 'IFCINTEGER', shade.count]);
  if (shade.tilt !== undefined) rows.push(['Tilt', 'IFCREAL', shade.tilt]);
  if (Number.isFinite(shade.latitude)) rows.push(['Latitude', 'IFCREAL', shade.latitude]);
  w.upsertPset(id, SUNSHADE_PSET, rows);
}
/** The sunshade's solids added to a window's body items (styled one grey). */
function shadeItems(w, op, host) {
  const items = [];
  const sols = shadeSolids(op.shade, op, host);
  if (!sols.length) return items;
  const st = w.surfaceStyle(tr('shade.style'), [0.62, 0.64, 0.66], 0);
  for (const q of sols) {
    const frame = w.axisFrame([q.x0, 0, 0], [1, 0, 0], [0, 1, 0]);   // its X = the wall's across, its Y = up, its Z = along
    const it = w.extrudeAt(w.profile(q.pts), frame, q.x1 - q.x0);
    w.styleItem(it, st);
    items.push(it);
  }
  return items;
}

/** 0.14 MW.153: the projecting settings a window carries (CadCraft_ProjectingWindow, lengths in the file's unit), as stored, or null. */
const PROJECT_LEN = { out: 'Out', seat: 'Seat', seatIn: 'SeatIn', head: 'Head', over: 'Overhang', frame: 'Frame', glass: 'Glass', sill: 'SillThickness', sillOut: 'SillPast' };   // MW.1140: the last two only when the sill board is there (an older build ignores them)
function readProject(w, id) {
  const ps = w.readPset(id, PROJECT_PSET);
  if (!ps || !ps.Kind) return null;
  const raw = { kind: String(ps.Kind) };
  if (ps.Angle !== undefined && ps.Angle !== null) raw.angle = Number(ps.Angle);
  if (ps.Panes !== undefined && ps.Panes !== null) raw.panes = Number(ps.Panes);
  if (typeof ps.Style === 'string' && ps.Style) raw.style = ps.Style;   // MW.1140: the saved projecting style it follows
  for (const [k, n] of Object.entries(PROJECT_LEN)) if (ps[n] !== undefined && ps[n] !== null) raw[k] = Math.round(Number(ps[n]) * w.unitMm * 1e6) / 1e6;
  return raw;
}
function writeProject(w, id, p) {
  dropOwnPset(w, id, PROJECT_PSET);
  if (!p) return;
  const rows = [['Kind', 'IFCLABEL', p.kind]];
  for (const [k, n] of Object.entries(PROJECT_LEN)) if (p[k] !== undefined && (!(k === 'sill' || k === 'sillOut') || p.sill > 0)) rows.push([n, 'IFCLENGTHMEASURE', round(w.u(p[k]))]);
  if (p.angle !== undefined) rows.push(['Angle', 'IFCREAL', p.angle]);
  if (p.panes !== undefined) rows.push(['Panes', 'IFCINTEGER', p.panes]);
  if (p.style) rows.push(['Style', 'IFCLABEL', p.style]);
  w.upsertPset(id, PROJECT_PSET, rows);
}
/** The projecting window's solids, styled as a window's frame and glass (the boards as the frame). */
/**
 * FX.1108: a projecting window in a CURVED wall. How far the wall's outer and inner faces lie out of the straight line square to the wall at
 * the window's middle (the opening's own x axis), at x along the window: + toward the outside. The same circle as wallGeom.at; NaN where the
 * curve is too tight for the window's width. null for a straight wall.
 */
export function curveShifts(host, op) {
  const k = host.bulge ? wallGeom(host).arc : null;
  if (!k) return null;
  const s = op.face === 'right' ? -1 : 1, W = op.width;
  const mk = (off) => { const rho = k.R - off * k.sg; return (x) => { const dx = x - W / 2; return Math.abs(dx) < rho * 0.98 ? s * k.sg * (rho - Math.sqrt(rho * rho - dx * dx)) : NaN; }; };
  return { faceShift: mk(s * host.t / 2), innerShift: mk(-s * host.t / 2) };
}
/** The wall as projecting-window.js reads it: its thickness and, in a curved wall, where the faces lie. */
const projWall = (host, op) => ({ t: host.t, ...(curveShifts(host, op) || {}) });
function projectItems(w, op, host) {
  const style = (k) => w.surfaceStyle(tr(STYLES[k].name), STYLES[k].rgb, STYLES[k].tr);
  const frame = style('frame'), glass = style('glass');
  const s = op.face === 'right' ? -1 : 1, inner = -s * host.t / 2;
  return projectSolids(op.project, op, projWall(host, op)).map((q) => {
    let { pts, z0, z1 } = q;
    if (q.part === 'seat') {   // 1 mm above the wall's own sill face and inside its inner face, so the two surfaces do not flicker
      z0 += 1; z1 += 1;
      pts = pts.map(([x, y]) => [x, Math.abs(y - inner) < 0.01 ? y + s : y]);
    }
    if (q.part === 'sill') pts = pts.map(([x, y]) => [x, Math.abs(y - s * host.t / 2) < 0.01 ? y - s : y]);   // MW.1140: its back 1 mm into the wall's outer face, no flicker
    const it = w.extrude(w.profile(pts), z0, z1 - z0);
    w.styleItem(it, q.tag === 'glass' ? glass : frame);
    return it;
  });
}

/** 0.14 MW.221: CadCraft_OpeningDetail (lengths in the file's unit): [our name, IFC property, type]. */
export const DETAIL_PSET = 'CadCraft_OpeningDetail';
const DETAIL_ROWS = [['barsAcross', 'BarsAcross', 'IFCINTEGER'], ['barsUp', 'BarsUp', 'IFCINTEGER'], ['barWidth', 'BarWidth', 'len'], ['pivot', 'PivotOffset', 'len'], ['wings', 'Wings', 'IFCINTEGER'],
  ['blades', 'Blades', 'IFCINTEGER'], ['pitch', 'BladePitch', 'len'], ['fill', 'BladeFill', 'IFCLABEL'], ['panels', 'Panels', 'IFCINTEGER'], ['track', 'TrackBeyond', 'len']];
export function readDetail(w, id) {
  const ps = w.readPset(id, DETAIL_PSET);
  if (!ps) return null;
  const out = {};
  for (const [k, n, ty] of DETAIL_ROWS) if (ps[n] !== undefined && ps[n] !== null) out[k] = ty === 'len' ? Math.round(Number(ps[n]) * w.unitMm * 1e6) / 1e6 : ty === 'IFCLABEL' ? String(ps[n]) : Number(ps[n]);
  return out;
}
/** 0.14 MW.563: the id of the style an element follows (CadCraft_OpeningStyle): an older build ignores the set. */
export const STYLE_ID_PSET = 'CadCraft_OpeningStyle';
export function readStyleId(w, id) { const v = w.readPset(id, STYLE_ID_PSET)?.StyleId; return typeof v === 'string' && v ? v : null; }
export function writeStyleId(w, id, styleId) {
  if (readStyleId(w, id) === (styleId || null)) return;
  dropOwnPset(w, id, STYLE_ID_PSET);
  if (styleId) w.upsertPset(id, STYLE_ID_PSET, [['StyleId', 'IFCIDENTIFIER', styleId]]);
}
export function writeDetail(w, id, detail) {
  dropOwnPset(w, id, DETAIL_PSET);
  if (!detail) return;
  w.upsertPset(id, DETAIL_PSET, DETAIL_ROWS.filter(([k]) => detail[k] !== undefined).map(([k, n, ty]) => (ty === 'len' ? [n, 'IFCLENGTHMEASURE', round(w.u(detail[k]))] : [n, ty, detail[k]])));
}
/** The solids of opening-kinds.js as styled IFC items, in the opening's axes. */
export function solidItems(w, solids) {
  const styles = new Map();
  return solids.map((q) => {
    let st = styles.get(q.style);
    if (!st) { const d = STYLES[q.style] || STYLES.frame; styles.set(q.style, st = w.surfaceStyle(tr(d.name), d.rgb, d.tr)); }
    const it = q.box ? w.box(...q.box) : q.poly ? w.extrude(w.profile(q.poly), q.z0, q.z1 - q.z0)
      : w.extrudeAt(w.profile(q.section), w.axisFrame([q.x0, 0, 0], [1, 0, 0], [0, 1, 0]), q.x1 - q.x0);
    w.styleItem(it, st);
    return it;
  });
}
/** A tilt and turn window's type says how its sash moves (IfcWindowPanelProperties belongs to a type: one type per hand). */
function panelOperation(w, typeId, hand) {
  if (!w.v4 || !typeId) return;
  const tl = w.api.GetLine(w.mid, typeId, false);
  const has = (tl?.HasPropertySets || []).some((h) => /WINDOWPANELPROPERTIES/i.test(w.api.GetLine(w.mid, h.value, false)?.constructor?.name || ''));
  if (has) return;
  const pp = w.make('IFCWINDOWPANELPROPERTIES', w.guid(), w.ownerHistory(), null, null, hand === 'b' ? 'TILTANDTURNRIGHTHAND' : 'TILTANDTURNLEFTHAND', 'MIDDLE', null, null, null);
  const l = w.touch(typeId);
  l.HasPropertySets = [...(l.HasPropertySets || []), w.H(pp)];
  w.write(l);
}

/** Where an opening of `width` can go in `wall` (length len): the offset clamped to [gap, len − width − gap]; null if it can't fit. */
export function fitOffset(wall, width, offset, { gap = 0 } = {}) {
  const max = wall.len - width - gap;
  if (max < gap - 1e-6) return null;
  return Math.max(gap, Math.min(max, offset));
}

/**
 * The stretch of `wall` clear of the walls joined at its ends, [s0, s1] mm from its start: the ends the Design checks hold a door or
 * window to (design-checks.js cornerAt). Given a sill and a height, only walls standing at those heights count. A wall of a design
 * option counts only where it is sure to stand with `wall`: the primary option's, or `wall`'s own option's (never a rival's).
 */
export function clearRun(walls, wall, { sill, height } = {}) {
  const own = (o) => o.opt?.[0] === wall.opt?.[0] && o.opt?.[1] === wall.opt?.[1];
  let there = walls.filter((o) => !rivalWalls(o, wall) && (!o.altOption || own(o)));
  if (Number.isFinite(sill) && height > 0) there = there.filter((o) => o.baseOffset < sill + height - 1 && o.baseOffset + o.height > sill + 1);
  return [cornerAt(wall, there, 'a'), wall.len - cornerAt(wall, there, 'b')];
}
/**
 * Where a door, window or wall opening `op` { offset, width, sill, height } that a person places, sizes or moves stands clear of those
 * walls: its offset, or null when it cannot. `slide`: stop it at the joining wall's face, as a door or window stops at its wall's end
 * (fitOffset); else (a wall opening, which is refused past its wall's end too) the offset is kept or refused. `was` { offset, width }:
 * the same one as it is on this wall now; one that already reaches into a joining wall (an existing file) may stay so, not reach further.
 */
export function clearOffset(walls, wall, op, { was = null, slide = false } = {}) {
  const [s0, s1] = clearRun(walls, wall, op);
  const lo = was ? Math.min(s0, was.offset) : s0, hi = was ? Math.max(s1, was.offset + was.width) : s1;
  const at = slide ? Math.max(lo, Math.min(hi - op.width, op.offset)) : op.offset;
  return at < lo - 0.5 || at + op.width > hi + 0.5 ? null : at;
}
/** clearOffset for an operation: refused with its reason instead of null. */
export function keepClear(walls, wall, op, how) {
  const at = clearOffset(walls, wall, op, how);
  if (at === null) throw Object.assign(new Error('model.err.clearrun'), { key: 'model.err.clearrun' });
  return at;
}

// ---------------------------------------------------------------------------------------------------------------- writing
/** The type an element is defined by (IfcRelDefinesByType), or null. */
export function typeOf(w, id) {
  if (!w._typeOf) {
    w._typeOf = new Map();
    for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
      const r = w.api.GetLine(w.mid, rid, false);
      for (const h of r?.RelatedObjects || []) w._typeOf.set(h.value, r.RelatingType?.value ?? null);
    }
  }
  return w._typeOf.get(id) ?? null;
}
/** The family of a door / window: its key's recipe (a family of the same kind), else its starter kind's. */
function openingFamily(w, key, type) {
  const fam = familyFor(w, key);
  if (fam && fam.host === 'wall' && openingType(fam.base)?.kind === type.kind) return fam;
  return familyFor(w, type.key);
}
/** Move an element to another type: off its old IfcRelDefinesByType (dropped when empty), onto the new one. */
function retype(w, id, typeId) {
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (!(r.RelatedObjects || []).some((h) => h.value === id)) continue;
    if (r.RelatingType?.value === typeId) return;
    const rest = r.RelatedObjects.filter((h) => h.value !== id);
    const l = w.touch(rid);
    if (rest.length) { l.RelatedObjects = rest; w.write(l); } else dropRel(w, rid);
  }
  w.relateType(id, typeId);
  if (w._typeOf) w._typeOf.set(id, typeId);
  w._famIndex = null;
}

export function addOpening(w, { wall, typeKey, family = '', values = {}, instance = {}, sizeName = null, offset, width, height, sill, hand = 'a', face = 'left', guid, openingGuid, library = null, detail, style = null, clear = false } = {}) {
  // 2026-11-02: a Library door / window (library = { typeId }: its type, made by IfcPlacer.typeFor) — fixed size, its own mesh
  const lib = library ? libraryOf(w, library.typeId) : null;
  if (library && !lib) throw Object.assign(new Error('model.err.libopening'), { key: 'model.err.libopening' });
  if (lib) {   // its own size, unless the Library lets that axis be stretched (then the asked size)
    width = lib.frame.stretch.includes('x') && width >= 100 ? width : lib.frame.width;
    height = lib.frame.stretch.includes('z') && height >= 100 ? height : lib.frame.height;
    if (openingType(typeKey)?.kind !== lib.kind) typeKey = libraryBase(lib.kind, width);
    family = '';
  }
  const fam0 = family ? familyFor(w, family) : null;
  if (fam0 && fam0.host === 'wall' && openingType(fam0.base)) typeKey = fam0.base;
  const type = openingType(typeKey);
  if (!type || type.roof) throw Object.assign(new Error('model.err.opentype'), { key: 'model.err.opentype' });   // a roof window goes on a roof (roof-window.js)
  const walls = readWalls(w), host = walls.find((x) => x.guid === wall);
  if (!host) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
  const W = width > 0 ? width : type.width, H = height > 0 ? height : type.height, S = type.kind === 'door' ? doorSill(w, host, sill) : (Number.isFinite(sill) ? sill : type.sill);
  let off = fitOffset(host, W, Number.isFinite(offset) ? offset : (host.len - W) / 2);
  if (off === null) throw Object.assign(new Error('model.err.nofit'), { key: 'model.err.nofit' });
  if (S - (type.kind === 'door' ? 0 : raised(host)) + H > host.height + 1) throw Object.assign(new Error('model.err.tootall'), { key: 'model.err.tootall' });
  if (clear) off = keepClear(walls, host, { offset: off, width: W, sill: S, height: H }, { slide: true });
  const door = type.kind === 'door';
  // the opening, in the wall
  const og = w.gid(openingGuid);
  const hf = hostFrame(host, off, W);   // a curved wall: square to it at the opening's middle
  const olp = w.placeAt(host.lp, hf.x, hf.y, S - host.baseOffset, hf.ang);
  const opening = w.make('IFCOPENINGELEMENT', og, w.ownerHistory(), w.L(tr('model.opening')), null, null, w.H(olp), null, null, ...(w.v4 ? ['OPENING'] : []));
  w.noteGuid(og, opening);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(opening));
  // the door or window, in the opening
  const g = w.gid(guid);
  const lp = w.placeAt(olp, 0, 0, 0, 0);
  const fam = lib ? null : openingFamily(w, family || typeKey, type);
  const outside = lib ? null : rangeProblem(fam, { ...values, ...instance, Width: W, Height: H });   // MW.1722
  if (outside) throw Object.assign(new Error(outside.key), outside);
  const name = w.L(lib ? lib.name : fam.name);
  const tail = door ? (w.v4 ? [round(w.u(H)), round(w.u(W)), 'DOOR', type.op[hand === 'b' ? 1 : 0], null] : [round(w.u(H)), round(w.u(W))])
    : (w.v4 ? [round(w.u(H)), round(w.u(W)), 'WINDOW', type.part, null] : [round(w.u(H)), round(w.u(W))]);
  const id = w.make(door ? 'IFCDOOR' : 'IFCWINDOW', g, w.ownerHistory(), name, null, name, w.H(lp), null, w.T('IFCIDENTIFIER', nextMark(w, door)), ...tail);
  w.noteGuid(g, id);
  w.make('IFCRELFILLSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(opening), w.H(id));
  w.contain(id, host.storey);
  const vals = lib ? {} : sizeValues(fam, { ...values, Width: W, Height: H, ...(type.tiltturn ? { RightHand: hand === 'b' ? 1 : 0 } : {}) });
  w.relateType(id, lib ? library.typeId : sizeTypeFor(w, fam, vals, { name: sizeName }));
  if (w._typeOf) w._typeOf = null;
  const op = { kind: type.kind, typeKey, family: lib ? '' : fam.key, values: vals, width: W, height: H, sill: S, hand: hand === 'b' ? 'b' : 'a', face: face === 'right' ? 'right' : 'left', offset: off, library: lib };
  op.detail = lib ? null : cleanDetail(type, detail, detail !== null);   // detail null = a copy of one that has none
  op.style = lib || !style || !readStyles(w).some((x) => x.id === style && x.kind === type.kind) ? null : style;   // 0.14 MW.563
  op.instance = lib ? {} : instanceValues(fam, instance);
  writeOpening(w, { id, opening }, op, host);
  if (!lib) writeInstance(w, id, fam, op.instance);
  return { id, guid: g, opening: og };
}

/**
 * A Library door / window type → { typeId, kind, name, key (uuid@version), frame (ifc-place.js libraryFrame, mm) } | null.
 * Only a door or window type that carries its frame (CadCraft_OpeningFrame) can go in a wall.
 */
export function libraryOf(w, typeId) {
  if (!typeId) return null;
  let line;
  try { line = w.api.GetLine(w.mid, typeId, false); } catch (e) { return null; }
  const cls = String(line?.constructor?.name || '').toUpperCase();
  const kind = /^IFCDOOR(TYPE|STYLE)$/.test(cls) ? 'door' : /^IFCWINDOW(TYPE|STYLE)$/.test(cls) ? 'window' : null;
  const frame = kind ? typeFrame(w, typeId) : null;
  if (!frame) return null;
  const lp = w.typePsets(typeId)['CadCraft_LibraryItem']?.props || {};
  const key = lp.ItemUuid?.value ? lp.ItemUuid.value + '@' + (lp.ItemVersion?.value ?? '') : (lp.ItemSha256?.value ? 'sha:' + lp.ItemSha256.value : 'library');
  return { typeId, kind, name: val(line.Name) || (kind === 'door' ? 'Door' : 'Window'), key, frame };   // i18n-ignore: fallback names written into the file
}
/**
 * 2026-11-02: Library doors / windows standing on their own (placed before the wall, or the wall drawn or moved later) that now
 * sit in a straight wall of their level — their middle inside the wall's thickness, their width along it — are set into it: the
 * free element goes and a hosted one with the same GlobalId takes its place (addOpening). One that would not fit stays free.
 * → [GlobalIds of the walls that took one].
 */
export function adoptLibraryOpenings(w) {
  const R = w.hostIndex(), cands = [];
  for (const cls of ['IFCDOOR', 'IFCWINDOW']) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      if (R.filledBy.has(id)) continue;
      const lib = libraryOf(w, typeOf(w, id));
      if (lib) cands.push({ id, lib });
    }
  }
  if (!cands.length) return [];
  const walls = readWalls(w).filter((x) => !x.bulge), took = new Set();
  for (const { id, lib } of cands) {
    const line = w.api.GetLine(w.mid, id, false), elp = line.ObjectPlacement?.value;
    if (!elp) continue;
    const f = lib.frame;
    // the door's middle and its width / thickness axes in its own axes (mm): the frame turned back
    const back = (x, y) => (f.turn ? [-y, x] : [x, y]);   // inverse of (x, y) → (y, −x)
    const c = back(f.width / 2 - f.dx, -f.dy), cz = f.height / 2 - f.dz;
    const ux = back(1, 0), uy = back(0, 1);
    for (const wall of walls) {
      const M = w.relMatrix(wall.lp, elp);
      const P = (x, y, z) => [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
      const D = (x, y) => [M[0] * x + M[4] * y, M[1] * x + M[5] * y];
      const m = P(c[0], c[1], cz), along = D(...ux), across = D(...uy);
      if (Math.abs(along[1]) > 0.02 || (taperOf(wall) ? (m[1] > facesAt(wall, m[0]).yl + 1 || m[1] < facesAt(wall, m[0]).yr - 1) : Math.abs(m[1]) > wall.t / 2 + 1) || m[0] < 0 || m[0] > wall.len) continue;   // across the wall, beside it or past its ends
      const hand = along[0] < 0 ? 'b' : 'a', face = across[1] < 0 ? 'right' : 'left';   // the same mirrors libraryBody makes
      const offset = m[0] - f.width / 2, sill = m[2] - f.height / 2 + wall.baseOffset;
      if (fitOffset(wall, f.width, offset) === null || Math.abs(fitOffset(wall, f.width, offset) - offset) > 1) continue;
      if ((lib.kind === 'door' ? 0 : sill) + f.height > wall.height + 1) continue;
      const guid = val(line.GlobalId), typeKey = libraryBase(lib.kind, f.width);
      w.dropProduct([id]);
      w._typeOf = null;
      addOpening(w, { wall: wall.guid, typeKey, offset, sill: lib.kind === 'door' ? 0 : sill, hand, face, guid, library: { typeId: lib.typeId } });
      took.add(wall.guid);
      break;
    }
  }
  return [...took];
}

/** The starter kind whose plan symbol a Library door / window takes: double doors from 48 in wide, else single; a fixed window. */
export function libraryBase(kind, width) {
  if (kind === 'window') return 'win-fixed';
  return width >= 48 * IN ? 'door-double' : 'door-single';
}
/**
 * The mapped body of a Library door / window in its opening: turned and moved by its frame, stretched where the Library allows it
 * (x: to the opening's width, z: to its height, y: to the wall's thickness), mirrored for its hand and face.
 */
function libraryBody(w, op, host) {
  const f = op.library.frame, hb = op.hand === 'b', fr = op.face === 'right', st = f.stretch || [];
  const sx = hb ? -1 : 1, sy = fr ? -1 : 1;
  const kx = st.includes('x') ? op.width / f.width : 1, kz = st.includes('z') ? op.height / f.height : 1;
  const ky = st.includes('y') && f.depth > 0 && host?.t > 0 ? openingFit(host, op).t / f.depth : 1;
  const e1 = f.turn ? [0, -1] : [1, 0], e2 = f.turn ? [1, 0] : [0, 1];   // the turn (x, y) → (y, −x)
  const z0 = (v) => (Object.is(v, -0) ? 0 : v);
  const a1 = w.dir(z0(sx * e1[0]), z0(sy * e1[1]), 0), a2 = w.dir(z0(sx * e2[0]), z0(sy * e2[1]), 0), a3 = w.dir(0, 0, 1);
  const o = w.point3(round(w.u(sx * kx * f.dx + (hb ? op.width : 0))), round(w.u(sy * ky * f.dy)), round(w.u(kz * f.dz)));
  // the scales go with the type's own axes: its X becomes the opening's width unless the frame turned it (then its Y does)
  const s1 = f.turn ? ky : kx, s2 = f.turn ? kx : ky, r6 = (v) => Math.round(v * 1e6) / 1e6;
  const opr = kx === 1 && ky === 1 && kz === 1
    ? w.make('IFCCARTESIANTRANSFORMATIONOPERATOR3D', w.H(a1), w.H(a2), w.H(o), null, w.H(a3))
    : w.make('IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM', w.H(a1), w.H(a2), w.H(o), r6(s1), w.H(a3), r6(s2), r6(kz));
  const items = [];
  const t = w.api.GetLine(w.mid, op.library.typeId, false);
  for (const h of t.RepresentationMaps || []) {
    const m = w.api.GetLine(w.mid, h.value, false), rep = m?.MappedRepresentation ? w.api.GetLine(w.mid, m.MappedRepresentation.value, false) : null;
    if (val(rep?.RepresentationIdentifier) === 'Body') items.push(w.make('IFCMAPPEDITEM', w.H(h.value), w.H(opr)));
  }
  if (!items.length) throw Object.assign(new Error('model.err.libopening'), { key: 'model.err.libopening' });
  return items;
}

/** The next free mark for a door ("D1", "D2" …) or a window ("W1" …): one more than the highest of that letter in the file. */
export function nextMark(w, door) {
  const letter = door ? 'D' : 'W';   // i18n-ignore: door and window marks written into the file (as on drawings)
  let hi = 0;
  for (const id of ids(w.api, w.mid, door ? 'IFCDOOR' : 'IFCWINDOW')) {
    const m = String(val(w.api.GetLine(w.mid, id, false)?.Tag) || '').match(/^([A-Z])(\d+)$/);
    if (m && m[1] === letter) hi = Math.max(hi, Number(m[2]));
  }
  return letter + (hi + 1);
}

/** Shapes, psets and quantities of a door / window and its opening, from its parameters and the host wall. */
/**
 * FX.1069: the wall's thickness where an opening stands and the lateral span its cut must cover, in the opening's own axes (which sit on the
 * middle of the opening and, in a tapered wall, on the middle between the two faces there, hostFrame): { t, c, y0, y1 }. A uniform wall: t = its
 * thickness, c = 0, the span +-t/2, exactly as before.
 */
export function openingFit(host, op) {
  if (!taperOf(host) || host.bulge) return { t: host.t, c: 0, y0: -host.t / 2, y1: host.t / 2 };
  const m = facesAt(host, op.offset + op.width / 2), a = facesAt(host, op.offset), b = facesAt(host, op.offset + op.width), c = (m.yl + m.yr) / 2;
  return { t: m.yl - m.yr, c, y0: Math.min(a.yr, b.yr) - c, y1: Math.max(a.yl, b.yl) - c };
}
function writeOpening(w, { id, opening }, op, host) {
  const type = openingType(op.typeKey) || (op.kind === 'door' ? DOOR_TYPES[0] : WINDOW_TYPES[0]);
  const fit = openingFit(host, op), t = fit.t;   // FX.1069: in a tapered wall the thickness at the opening's middle (the wall's own, else)
  // 0.14 MW.153: a projecting window follows its width: when a change leaves too little room it is cut to what fits, and said so.
  // FX.1108: in a curved wall its front stays flat and its posts, seat and head reach back to the curved face.
  if (op.kind === 'window' && !op.library && op.project) {
    const fit = fitProject(op.project, op, projWall(host, op));
    if (fit.cut) advise('opening', [[fit.project ? 'projcut' : 'projgone', { v: fit.project ? Math.round(fit.project.out) : 0 }]], op.guid ? { id: op.guid, label: 'Window' } : null);   // i18n-ignore: IFC name
    op.project = fit.project;
  }
  // the family's solids for this size and this wall (a starter kind's recipe is doorParts / windowParts, box for box);
  // a Library door / window: its own mesh, mapped from its type (2026-11-02)
  const fam = op.library ? null : openingFamily(w, op.family || op.typeKey, type);
  const ev = fam ? evaluateFamily(fam, { ...(op.values || {}), ...(op.instance || {}), Width: op.width, Height: op.height }, { wallThickness: t, face: op.face === 'right' ? -1 : 1, ...evalCtx(w) }) : null;
  if (ev && !ev.ok) throw Object.assign(new Error(ev.error.key), { key: ev.error.key, fill: ev.error.fill });
  // MW.1647: a family that carries a void cuts that outline instead of its width × height
  const hole = ev?.voids?.size ? voidHole(ev, op, host, t) : null;
  if (hole?.mesh) w.setShape(opening, [w.rep('body', 'Body', 'Brep', [solidItem(w, { op: 'mesh', mesh: hole.mesh })])]);   // MW.1735: a loft void cuts its own shape
  else if (hole) w.setShape(opening, [w.rep('body', 'Body', 'SweptSolid', [headBody(w, hole, op.width, op.height, Math.max(Math.abs(fit.y0), Math.abs(fit.y1)) + PROUD)])]);
  else {
    const cut = openingCut(host, op, PROUD);   // a curved wall: jambs along the radius
    w.setShape(opening, [w.rep('body', 'Body', 'SweptSolid', [cut ? w.extrude(w.profile(cut), 0, op.height) : w.box(0, fit.y0 - PROUD, 0, op.width, fit.y1 + PROUD, op.height)])]);
  }
  dropOwnPset(w, opening, SHAPE_PSET);
  if (hole) w.upsertPset(opening, SHAPE_PSET, [['Head', 'IFCLABEL', 'outline'], ['Through', 'IFCPOSITIVELENGTHMEASURE', round(w.u(t))], ['Outline', 'IFCTEXT', JSON.stringify(hole.pts)]]);
  if (op.library) w.setShape(id, [w.rep('body', 'Body', 'MappedRepresentation', libraryBody(w, op, host))]);
  else {
    const projecting = op.kind === 'window' && !!op.project;   // 0.14 MW.153: the projecting solids stand in for the flat parts
    // 0.14 MW.221: the kinds boxes cannot say (louvres, a drum, garage sections) have their own body, unless the family was edited here
    const special = !projecting && fam.key === type.key && !(fam.revision > 1) ? kindSolids(type, op, t, op.detail) : null;
    const body = projecting ? { type: 'SweptSolid', items: projectItems(w, op, host) } : special ? { type: 'SweptSolid', items: solidItems(w, special) } : bodyItems(w, ev);
    if (!projecting && op.detail?.barsAcross + op.detail?.barsUp > 0) body.items.push(...solidItems(w, barSolids((type.kind === 'door' ? doorParts : windowParts)(type, op, t), type, op.detail)));
    const shade = op.kind === 'window' && op.shade ? shadeItems(w, op, host) : [];   // 0.13 MW.113
    w.setShape(id, [w.rep('body', 'Body', shade.length && body.type === 'SweptSolid' && !projecting ? 'SolidModel' : body.type, [...body.items, ...shade])]);
  }
  if (op.kind === 'window' && !op.library) writeShade(w, id, op.shade || null);
  if (op.kind === 'window' && !op.library) writeProject(w, id, op.project || null);
  if (!op.library) writeDetail(w, id, op.detail || null);
  if (!op.library) writeStyleId(w, id, op.style || null);   // 0.14 MW.563
  if (!op.library && type.tiltturn) panelOperation(w, typeOf(w, id), op.hand);
  const door = op.kind === 'door';
  const external = !!w.readPset(host.id, 'Pset_WallCommon')?.IsExternal;
  w.upsertPset(id, door ? DOOR_PSET : WINDOW_PSET, [['TypeKey', 'IFCIDENTIFIER', op.typeKey], ['Family', 'IFCIDENTIFIER', fam ? fam.key : ''], ...(op.library ? [['Library', 'IFCIDENTIFIER', op.library.key]] : []), ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(op.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(op.height))],
    ['Sill', 'IFCLENGTHMEASURE', round(w.u(op.sill))], ['Hand', 'IFCLABEL', op.hand], ['Face', 'IFCLABEL', op.face], ...(type.pivot ? [['PivotOffset', 'IFCLENGTHMEASURE', round(w.u(pivotAt(op.width, op.detail)))]] : [])]);
  w.upsertPset(id, door ? 'Pset_DoorCommon' : 'Pset_WindowCommon', [['Reference', 'IFCIDENTIFIER', fam ? fam.name : op.library.name], ['IsExternal', 'IFCBOOLEAN', external]]);
  w.upsertQto(id, door ? 'Qto_DoorBaseQuantities' : 'Qto_WindowBaseQuantities', [['Width', 'length', op.width], ['Height', 'length', op.height], ['Area', 'area', op.width * op.height]]);
  w.upsertPset(opening, OPENING_PSET, [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(op.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(op.height))]]);
  // the element's own size attributes follow
  const l = w.touch(id);
  l.OverallWidth = round(w.u(op.width)); l.OverallHeight = round(w.u(op.height));
  if (door && w.v4) l.OperationType = type.op[op.hand === 'b' ? 1 : 0];
  w.write(l);
}
/** MW.1647: the outline a door's or window's void cuts, in the opening's own x (along the wall) and z (up), arcs as bulges.
 *  Refuses, in words, what the wall's drawings and numbers cannot follow. */
export function voidHole(ev, op, host, t) {
  voidWords();
  loftWords();
  const no = (key, fill = {}) => { throw Object.assign(new Error(key), { key, fill }); };
  if (host?.bulge) no('fam.err.void.curved');
  if (ev.voids.size > 1) no('fam.err.void.count', { n: ev.voids.size });
  const s = [...ev.voids.values()][0];
  const through = (y0, y1) => { if (!(y0 <= -t / 2 + 0.5 && y1 >= t / 2 - 0.5)) no('fam.err.void.through', { t: Math.round(t) }); };
  let pts = null, mesh = null;
  if (s.op === 'mesh' && s.from === 'loft') {   // MW.1735: one end at or past each face; the drawings take its widest outline
    const P = s.mesh.points, face = t / 2 - 0.5;
    const out = (dir) => s.ends.findIndex((ring) => ring.every((i) => P[i][1] * dir >= face));
    const front = out(-1), back = out(1);
    if (front < 0 || back < 0 || front === back) no('fam.err.loft.through', { t: Math.round(t) });
    // an end that stops flush with a face is carried a little past it, so the cut always goes through
    const points = P.map((p) => p.slice());
    for (const [e, dir] of [[front, -1], [back, 1]]) for (const i of s.ends[e]) if (points[i][1] * dir < t / 2 + 0.5) points[i][1] = dir * (t / 2 + PROUD);
    mesh = { ...s.mesh, points };
    pts = hull2(P.map((p) => [p[0], p[2]]));
  } else if (s.op === 'box') {
    const [x0, y0, z0, x1, y1, z1] = s.box; through(y0, y1);
    pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  } else if (s.op === 'extrude' && s.plane === 'xz') {
    through(s.at, s.at + s.depth);
    pts = s.profile.map((p) => (p[2] ? [p[0], p[1], p[2]] : [p[0], p[1]]));
  } else if (s.op === 'sweep' && s.path.every((p) => Math.abs(p[0] - s.path[0][0]) < 0.01 && Math.abs(p[2] - s.path[0][2]) < 0.01)) {
    through(Math.min(...s.path.map((p) => p[1])), Math.max(...s.path.map((p) => p[1])));
    const [x, , z] = s.path[0], r = s.radius;
    pts = [[x - r, z, 1], [x + r, z, 1]];
  } else no('fam.err.void.shape');
  if (!outlineSimple(pts)) no('fam.err.void.outline');
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  pts = pts.map((p) => (p[2] ? [r6(p[0]), r6(p[1]), p[2]] : [r6(p[0]), r6(p[1])]));
  const [x0, z0, x1, z1] = outlineBox(pts), low = op.sill - (op.kind === 'door' ? 0 : raised(host));
  if (host && (op.offset + x0 < -1 || op.offset + x1 > host.len + 1 || low + z0 < -1 || low + z1 > host.height + 1)) no('fam.err.void.fit');
  return { kind: 'outline', pts, ...(mesh ? { mesh } : {}) };
}
/** A door's boxes in the opening's axes (x along, y across the wall, z up): frame, then leaves (closed) or panels. */
export function doorParts(type, op, t) {
  const W = op.width, H = op.height, f = Math.min(FRAME, W / 6), out = [];
  const box = (x0, y0, z0, x1, y1, z1, style) => out.push({ box: [x0, y0, z0, x1, y1, z1], style });
  const y0 = -t / 2, y1 = t / 2;
  box(0, y0, 0, f, y1, H, 'frame'); box(W - f, y0, 0, W, y1, H, 'frame'); box(f, y0, H - f, W - f, y1, H, 'frame');
  const s = op.face === 'right' ? -1 : 1;   // leaves sit at the face they swing to
  const ly0 = s > 0 ? y1 - LEAF : y0, ly1 = s > 0 ? y1 : y0 + LEAF;
  const inner = W - 2 * f, top = H - f;
  if (type.garage) box(f, -LEAF / 2, 0, W - f, LEAF / 2, top, 'garage');
  else if (type.pivot) box(f, -LEAF / 2, 0, W - f, LEAF / 2, top - 3, 'leaf');   // it turns about a point in the wall, so it stands in the middle
  else if (type.revolving) { box(f, -LEAF / 2, 0, W - f, LEAF / 2, top, 'glass'); box(W / 2 - LEAF / 2, -W / 2, 0, W / 2 + LEAF / 2, W / 2, top, 'glass'); }
  else if (type.slide) {
    const half = inner / 2 + 25;
    box(f, -LEAF, 0, f + half, 0, top, 'glass'); box(W - f - half, 0, 0, W - f, LEAF, top, 'glass');
    box(f, -LEAF, 0, f + 40, 0, top, 'leaf'); box(W - f - 40, 0, 0, W - f, LEAF, top, 'leaf');
  } else if (type.pocket) box(f, -LEAF / 2, 0, W - f, LEAF / 2, top, 'leaf');
  else if (type.bifold) box(f, -LEAF / 2, 0, W - f, LEAF / 2, top, 'leaf');   // folded shut in 3D
  else if (type.barn) {
    // a slab hung on the wall face, a little wider than the opening, under its track
    const yb = s > 0 ? y1 : y0 - LEAF, yt = s > 0 ? y1 + LEAF : y0;
    box(-50, yb, 0, W + 50, yt, H + 25, 'leaf');
    box(-50, s > 0 ? yt : yb - 25, H + 40, 2 * W, s > 0 ? yt + 25 : yb, H + 80, 'frame');
  } else if (type.sidelites) {
    const sl = Math.min(type.sidelites, W / 4);
    box(f, -GLASS / 2, 0, f + sl, GLASS / 2, top, 'glass'); box(W - f - sl, -GLASS / 2, 0, W - f, GLASS / 2, top, 'glass');
    box(f + sl, y0, 0, f + sl + f, y1, top, 'frame'); box(W - f - sl - f, y0, 0, W - f - sl, y1, top, 'frame');
    box(f + sl + f, ly0, 0, W - f - sl - f, ly1, top - 3, 'leaf');
  } else if (type.leaves === 2) {
    if (type.glazed) {
      // glass in a rail-and-stile frame on each leaf
      for (const [a, b] of [[f, f + inner / 2 - 2], [f + inner / 2 + 2, W - f]]) {
        const st = 100;
        box(a, ly0, 0, a + st, ly1, top - 3, 'leaf'); box(b - st, ly0, 0, b, ly1, top - 3, 'leaf');
        box(a + st, ly0, 0, b - st, ly1, 200, 'leaf'); box(a + st, ly0, top - 3 - st, b - st, ly1, top - 3, 'leaf');
        box(a + st, (ly0 + ly1) / 2 - GLASS / 2, 200, b - st, (ly0 + ly1) / 2 + GLASS / 2, top - 3 - st, 'glass');
      }
    } else { box(f, ly0, 0, f + inner / 2 - 2, ly1, top - 3, 'leaf'); box(f + inner / 2 + 2, ly0, 0, W - f, ly1, top - 3, 'leaf'); }
  } else box(f, ly0, 0, W - f, ly1, top - 3, 'leaf');
  return out;
}
/** A window's boxes: frame (at the face it sits on), sashes' rails and stiles, glass. */
export function windowParts(type, op, t) {
  const W = op.width, H = op.height, f = Math.min(WFRAME, W / 6, H / 6), out = [];
  const box = (x0, y0, z0, x1, y1, z1, style) => out.push({ box: [x0, y0, z0, x1, y1, z1], style });
  const d = Math.min(WDEPTH, t), s = op.face === 'right' ? -1 : 1;
  const y0 = s > 0 ? t / 2 - d : -t / 2, y1 = y0 + d;
  box(0, y0, 0, f, y1, H, 'frame'); box(W - f, y0, 0, W, y1, H, 'frame');
  box(f, y0, 0, W - f, y1, f, 'frame'); box(f, y0, H - f, W - f, y1, H, 'frame');
  const gy = (y0 + y1) / 2;
  if (type.rail) { const m = H / 2; box(f, y0 + d * 0.15, m - f / 2, W - f, y1 - d * 0.15, m + f / 2, 'frame'); }
  if (type.stile) { const m = W / 2; box(m - f / 2, y0 + d * 0.15, f, m + f / 2, y1 - d * 0.15, H - f, 'frame'); }
  box(f, gy - GLASS / 2, f, W - f, gy + GLASS / 2, H - f, 'glass');
  if (type.well) {
    const { x0, x1, near, far, bottom, top, gauge } = windowWell(op, t);
    const Y = (v) => s * v;
    const wall = (a, b, c, d) => box(a, Math.min(Y(b), Y(d)), bottom, c, Math.max(Y(b), Y(d)), top, 'frame');
    wall(x0 - gauge, near, x0, far + gauge);
    wall(x1, near, x1 + gauge, far + gauge);
    wall(x0, far, x1, far + gauge);
  }
  return out;
}

/** A starter well, not a code-compliance check: clear width >= 48 inches and 36 inches projection. */
export function windowWell(op, thickness) {
  const width = Math.max(48 * IN, op.width + 12 * IN);
  return { x0: (op.width - width) / 2, x1: (op.width + width) / 2, near: thickness / 2, far: thickness / 2 + 36 * IN, bottom: -6 * IN, top: op.height, gauge: IN };
}

/** `clear`: a person asked for this change (its size, place or wall), so it is held clear of the joining walls (clearOffset). */
export function updateOpening(w, guid, ch = {}, { clear = false } = {}) {
  const walls = readWalls(w);
  const all = readOpenings(w, null, walls);
  const cur = all.find((x) => x.guid === guid);
  if (!cur) throw Object.assign(new Error('model.err.noopening'), { key: 'model.err.noopening' });
  let host = walls.find((x) => x.id === cur.wall);
  const touched = new Set([host.guid]);
  const op = { ...cur };
  if ((Number.isFinite(ch.offset) && Math.abs(ch.offset - cur.offset) > 1e-6) || (ch.wall && ch.wall !== host.guid)) pinGuard(w, cur.id);   // 0.12.2 FX.716: a pinned door or window does not slide or change wall
  for (const k of ['width', 'height', 'sill']) if (Number.isFinite(ch[k]) && ch[k] >= 0) op[k] = ch[k];
  if (cur.library) {   // a Library door / window keeps its own size along any axis the Library does not let it be stretched
    const st = cur.library.frame.stretch || [];
    if (!st.includes('x')) op.width = cur.width;
    if (!st.includes('z')) op.height = cur.height;
    ch = { ...ch, family: undefined, values: undefined };
  }
  if (op.kind === 'door') op.sill = cur.sill;   // a door keeps its floor (0, or an upper level's on a through wall)
  if (ch.typeKey && openingType(ch.typeKey)?.kind === op.kind) { op.typeKey = ch.typeKey; if (!cur.library) { op.family = ch.typeKey; op.values = {}; } }
  if (ch.family) {
    const f = familyFor(w, ch.family);
    if (f && f.host === 'wall' && openingType(f.base)?.kind === op.kind) { op.family = f.key; op.typeKey = f.base; if (!ch.values) op.values = {}; if (!(ch.width > 0)) op.width = sizeValues(f, ch.values || {}).Width; if (!(ch.height > 0)) op.height = sizeValues(f, ch.values || {}).Height; }
  }
  if (ch.values && typeof ch.values === 'object') { op.values = { ...op.values, ...ch.values }; if (Number.isFinite(ch.values.Width) && !(ch.width > 0)) op.width = ch.values.Width; if (Number.isFinite(ch.values.Height) && !(ch.height > 0)) op.height = ch.values.Height; }
  if (ch.hand === 'a' || ch.hand === 'b') op.hand = ch.hand;
  if (!cur.library && (ch.detail !== undefined || op.typeKey !== cur.typeKey)) op.detail = cleanDetail(openingType(op.typeKey), { ...(cur.detail || {}), ...(ch.detail || {}) }, op.typeKey !== cur.typeKey);   // 0.14 MW.221
  if (!cur.library) {   // 0.14 MW.563: a style sets the type and settings (its sizes are start values for placing, not kept here); a hand change of either frees the element
    if (ch.style !== undefined && ch.style !== null) {
      const st = readStyles(w).find((x) => x.id === ch.style);
      if (!st || st.kind !== op.kind) throw Object.assign(new Error('ostyle.err.none'), { key: 'ostyle.err.none' });
      if (st.typeKey !== cur.typeKey) { op.typeKey = st.typeKey; op.family = st.typeKey; op.values = {}; }
      op.detail = cleanDetail(openingType(st.typeKey), st.detail, true); op.style = st.id;
    } else if (ch.style === null || ch.typeKey || ch.family || ch.detail !== undefined) op.style = null;
  }
  if ('shade' in ch && op.kind === 'window' && !cur.library) op.shade = ch.shade ? cleanShade(ch.shade) : null;   // 0.13 MW.113
  if ('project' in ch && op.kind === 'window' && !cur.library) op.project = ch.project || null;   // 0.14 MW.153
  if (ch.face === 'left' || ch.face === 'right') op.face = ch.face;
  if (!(op.width >= FLOOR && op.height >= FLOOR)) throw Object.assign(new Error('model.err.small'), { key: 'model.err.small' });   // 0.10 BK.73: under 100 mm is unusual, not impossible
  advise('opening', openingAdvice(op), op.guid ? { id: op.guid, label: op.kind === 'window' ? 'Window' : 'Door' } : null);   // i18n-ignore: IFC names
  // another wall: the opening is related to it, placed relative to it
  if (ch.wall && ch.wall !== host.guid) {
    const to = walls.find((x) => x.guid === ch.wall);
    if (!to) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
    for (const rid of ids(w.api, w.mid, 'IFCRELVOIDSELEMENT')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r.RelatedOpeningElement?.value !== cur.openingId) continue;
      const l = w.touch(rid); l.RelatingBuildingElement = w.H(to.id); w.write(l);
    }
    const pl = w.touch(w.api.GetLine(w.mid, cur.openingId, false).ObjectPlacement.value);
    pl.PlacementRelTo = w.H(to.lp); w.write(pl);
    if (to.storey !== host.storey) { moveContainment(w, cur.id, to.storey); }
    host = to; touched.add(to.guid);
  }
  if (op.kind === 'door') op.sill = doorSill(w, host, op.sill);
  let off = fitOffset(host, op.width, Number.isFinite(ch.offset) ? ch.offset : op.offset);
  if (off === null) throw Object.assign(new Error('model.err.nofit'), { key: 'model.err.nofit' });
  if (op.sill - (op.kind === 'door' ? 0 : raised(host)) + op.height > host.height + 1) throw Object.assign(new Error('model.err.tootall'), { key: 'model.err.tootall' });
  const moved = host.id !== cur.wall;
  if (clear && (moved || Math.abs(off - cur.offset) > 0.5 || Math.abs(op.width - cur.width) > 0.5))   // its place along the wall or its width
    off = keepClear(walls, host, { offset: off, width: op.width, sill: op.sill, height: op.height }, { was: moved ? null : cur, slide: true });
  op.offset = off;
  if (ch.project && op.project) {   // 0.14 MW.153: figures asked for are refused, never changed behind the user's back
    const no = projectRefusal(op.project, op, projWall(host, op));
    if (no) { const key = no.why === 'curve' ? 'model.err.proj.clear' : 'model.err.proj'; throw Object.assign(new Error(key), { key, ...(no.why === 'curve' ? { fill: { v: Math.round(no.need || 150) } } : {}) }); }
    op.project = fitProject(op.project, op, projWall(host, op)).project;
  }
  const olp = w.api.GetLine(w.mid, cur.openingId, false).ObjectPlacement.value;
  const hf = hostFrame(host, off, op.width);
  w.movePlacement(olp, hf.x, hf.y, op.sill - host.baseOffset, hf.ang);
  if (cur.library) { writeOpening(w, { id: cur.id, opening: cur.openingId }, op, host); return { walls: [...touched] }; }   // its own type and name stay
  // its size: the family's type for these values (found, else made); the element moves to it when it is another one
  const fam = openingFamily(w, op.family || op.typeKey, openingType(op.typeKey));
  op.family = fam.key;
  // MW.1722: a value given now and outside its range is refused (one that was there before is left alone)
  const given = { ...(ch.values || {}), ...(ch.instance || {}), ...(Number.isFinite(ch.width) ? { Width: op.width } : {}), ...(Number.isFinite(ch.height) ? { Height: op.height } : {}) };
  const outside = rangeProblem(fam, given);
  if (outside) throw Object.assign(new Error(outside.key), outside);
  op.values = sizeValues(fam, { ...op.values, Width: op.width, Height: op.height, ...(openingType(op.typeKey)?.tiltturn ? { RightHand: op.hand === 'b' ? 1 : 0 } : {}) });
  const tid = sizeTypeFor(w, fam, op.values, { name: ch.sizeName || null });
  if (tid !== cur.typeId) retype(w, cur.id, tid);
  if (fam.key !== cur.family || op.typeKey !== cur.typeKey) { const nm = w.L(fam.name); const l = w.touch(cur.id); l.Name = nm; l.ObjectType = nm; w.write(l); }
  op.instance = instanceValues(fam, { ...(cur.instance || {}), ...(ch.instance || {}) });
  writeOpening(w, { id: cur.id, opening: cur.openingId }, op, host);
  writeInstance(w, cur.id, fam, op.instance);
  return { walls: [...touched] };
}
function moveContainment(w, id, storey) {
  for (const rid of ids(w.api, w.mid, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (!(r.RelatedElements || []).some((h) => h.value === id)) continue;
    const rest = r.RelatedElements.filter((h) => h.value !== id);
    const l = w.touch(rid);
    if (rest.length) { l.RelatedElements = rest; w.write(l); } else dropRel(w, rid);
  }
  w.contain(id, storey);
}

export function deleteOpenings(w, guids) {
  const all = readOpenings(w);
  const list = [], walls = new Set();
  for (const g of guids) {
    const o = all.find((x) => x.guid === g);
    if (!o) continue;
    list.push(o.id, o.openingId);
    walls.add(o.wallGuid);
  }
  if (list.length) w.dropProduct(list);
  return { walls: [...walls] };
}

/** After a wall's thickness (or type) changed: every opening it hosts made again for the new thickness. */
export function regenOpenings(w, wall, all = null) {
  const list = (all || readOpenings(w)).filter((o) => o.wall === wall.id);
  for (const o of list) {
    {   // FX.1069: the opening sits on the middle between the faces where it stands: moved when the wall's taper changed
      const hf = hostFrame(wall, o.offset, o.width), olp = w.api.GetLine(w.mid, o.openingId, false).ObjectPlacement.value;
      w.movePlacement(olp, hf.x, hf.y, o.sill - wall.baseOffset, hf.ang);
    }
    writeOpening(w, { id: o.id, opening: o.openingId }, o, wall);
  }
  let nn = 0;
  for (const n of readNiches(w).filter((x) => x.wall === wall.id)) {   // MW.46: a niche keeps its back when the wall's thickness changes
    try { writeNiche(w, n.id, { ...n, depth: clampDepth(wall.t, n.depth).depth }, wall); nn++; } catch (e) { /* too thin now: left as it was */ }
  }
  return list.length + nn;
}

/** Hosted openings follow a wall whose start moved along its own line: offsets keep their place in the world. */
export function keepPlaceOnMove(w, wallBefore, aAfter) {
  const L = Math.hypot(wallBefore.b[0] - wallBefore.a[0], wallBefore.b[1] - wallBefore.a[1]) || 1;
  const u = [(wallBefore.b[0] - wallBefore.a[0]) / L, (wallBefore.b[1] - wallBefore.a[1]) / L];
  return (aAfter[0] - wallBefore.a[0]) * u[0] + (aAfter[1] - wallBefore.a[1]) * u[1];
}

// ---------------------------------------------------------------------------------------------------------------- plan symbols
/**
 * The plan symbol of a door or window in `wall` (plan points a → b, thickness t): lines (heavy), arcs and thin lines (swing),
 * dashed (what is overhead or inside the wall), poly (the area a click picks). Plan millimetres.
 */
export function openingSymbol(op, wall) {
  const type = openingType(op.typeKey) || (op.kind === 'door' ? DOOR_TYPES[0] : WINDOW_TYPES[0]);
  const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) || 1;
  const u = [(wall.b[0] - wall.a[0]) / L, (wall.b[1] - wall.a[1]) / L], n = [-u[1], u[0]];
  const fit = openingFit(wall, op), c = fit.c;   // FX.1069: a tapered wall: the symbol sits on the middle between the faces at the opening, its jambs end on the true faces
  const P = wall.bulge ? wallGeom(wall).at : (x, y) => [wall.a[0] + u[0] * x + n[0] * (y + c), wall.a[1] + u[1] * x + n[1] * (y + c)];   // a curved wall: along its arc
  const seg = (p, q) => [p[0], p[1], q[0], q[1]];
  const t = fit.t, s = op.face === 'right' ? -1 : 1, x0 = op.offset, x1 = op.offset + op.width, W = op.width;
  const f0 = c || taperOf(wall) ? facesAt(wall, x0) : null, f1 = f0 ? facesAt(wall, x1) : null;
  const j0 = f0 ? [f0.yr - c, f0.yl - c] : [-t / 2, t / 2], j1 = f1 ? [f1.yr - c, f1.yl - c] : [-t / 2, t / 2];
  const out = { lines: [], arcs: [], thin: [], dashed: [], poly: [P(x0, j0[0]), P(x1, j1[0]), P(x1, j1[1]), P(x0, j0[1])] };
  // jambs across the wall at both ends of the opening
  out.lines.push(seg(P(x0, j0[0]), P(x0, j0[1])), seg(P(x1, j1[0]), P(x1, j1[1])));
  const ang = (v) => Math.atan2(v[1], v[0]);
  const own = op.kind === 'door' ? kindSymbol(type, op, t, op.detail) : null;   // 0.14 MW.221: pivot, revolving, garage tracks
  if (own) {
    const at = ([x, y]) => P(x0 + x, y);
    for (const k of ['lines', 'thin', 'dashed']) out[k].push(...own[k].map(([a, b, c, d]) => seg(at([a, b]), at([c, d]))));
    for (const a of own.arcs) {
      const c = at(a.c);
      if (a.from) {   // the short way from the open leaf to the shut one
        const p0 = at(a.from), p1 = at(a.to), a0 = ang([p0[0] - c[0], p0[1] - c[1]]);
        let d = ang([p1[0] - c[0], p1[1] - c[1]]) - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        out.arcs.push({ c, r: a.r, a0, a1: a0 + d });
      } else { const turn = ang(u); out.arcs.push({ c, r: a.r, a0: turn + a.a0, a1: turn + a.a1 }); }
    }
    if (own.reach) out.poly = [P(x0, own.reach[0]), P(x1, own.reach[0]), P(x1, own.reach[1]), P(x0, own.reach[1])];
  } else if (op.kind === 'door') {
    const f = Math.min(FRAME, W / 6), face = s * t / 2;
    if (type.slide) {
      const half = (W - 2 * f) / 2 + 25;
      out.lines.push(seg(P(x0 + f, -LEAF / 2), P(x0 + f + half, -LEAF / 2)), seg(P(x1 - f - half, LEAF / 2), P(x1 - f, LEAF / 2)));
      out.thin.push(seg(P(x0 + f, -LEAF), P(x0 + f + half, -LEAF)), seg(P(x1 - f - half, LEAF), P(x1 - f, LEAF)));
    } else if (type.pocket) {
      const into = op.hand === 'b' ? [x1 - f, x1 + W - 2 * f] : [x0 + f - (W - 2 * f), x0 + f];
      out.lines.push(seg(P(x0 + f, 0), P(x1 - f, 0)));
      out.dashed.push(seg(P(into[0], 0), P(into[1], 0)));
    } else if (type.bifold) {
      // two panels from each jamb, folded out at 30° toward the face it opens to (a closet bifold)
      const pw = (W - 2 * f) / 4, a = Math.PI / 6;
      for (const [hx, dir] of [[x0 + f, 1], [x1 - f, -1]]) {
        const p0 = P(hx, face), p1 = P(hx + dir * pw * Math.cos(a), face + s * pw * Math.sin(a)), p2 = P(hx + dir * 2 * pw * Math.cos(a), face);
        out.lines.push(seg(p0, p1), seg(p1, p2));
      }
      out.poly = [P(x0, -s * t / 2), P(x1, -s * t / 2), P(x1, face + s * pw), P(x0, face + s * pw)];
    } else if (type.barn) {
      // the slab on the wall face, slid open along the wall (dashed: where it goes)
      const yb = face + s * LEAF;
      out.lines.push(seg(P(x0 - 50, yb), P(x1 + 50, yb)));
      const into = op.hand === 'b' ? [x0 - W, x0 - 50] : [x1 + 50, x1 + W];
      out.dashed.push(seg(P(into[0], yb), P(into[1], yb)));
    } else if (type.sidelites) {
      const sl = Math.min(type.sidelites, W / 4), d0 = x0 + f + sl + f, d1 = x1 - f - sl - f, r = d1 - d0;
      out.thin.push(seg(P(x0 + f, 0), P(x0 + f + sl, 0)), seg(P(x1 - f - sl, 0), P(x1 - f, 0)));
      out.lines.push(seg(P(x0 + f + sl, -t / 2), P(x0 + f + sl, t / 2)), seg(P(x1 - f - sl, -t / 2), P(x1 - f - sl, t / 2)));
      const hx = op.hand === 'b' ? d1 : d0, dir = op.hand === 'b' ? -1 : 1;
      const H = P(hx, face), open = P(hx, face + s * r), shut = P(hx + dir * r, face);
      out.lines.push(seg(H, open));
      const a0 = ang([open[0] - H[0], open[1] - H[1]]), a1 = ang([shut[0] - H[0], shut[1] - H[1]]);
      let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      out.arcs.push({ c: H, r, a0, a1: a0 + d });
      out.poly = [P(x0, -s * t / 2), P(x1, -s * t / 2), P(x1, face + s * r), P(x0, face + s * r)];
    } else {
      const leaves = type.leaves === 2 ? [[x0 + f, 1, (W - 2 * f) / 2], [x1 - f, -1, (W - 2 * f) / 2]] : [[op.hand === 'b' ? x1 - f : x0 + f, op.hand === 'b' ? -1 : 1, W - 2 * f]];
      for (const [hx, dir, r] of leaves) {
        const H = P(hx, face), open = P(hx, face + s * r), shut = P(hx + dir * r, face);
        out.lines.push(seg(H, open));
        const a0 = ang([open[0] - H[0], open[1] - H[1]]), a1 = ang([shut[0] - H[0], shut[1] - H[1]]);
        // the short way round from the open leaf to the closed position
        let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        out.arcs.push({ c: H, r, a0, a1: a0 + d });
      }
      // the swing area picks too
      const ext = P(x0, face + s * (type.leaves === 2 ? (W - 2 * f) / 2 : W - 2 * f)), ext2 = P(x1, face + s * (type.leaves === 2 ? (W - 2 * f) / 2 : W - 2 * f));
      out.poly = [P(x0, -s * t / 2), P(x1, -s * t / 2), ext2, ext];
    }
  } else if (op.project && projectPlan(op.project, op, projWall(wall, op)).outline.length) {
    // 0.14 MW.153: a projecting window: the frame's outer line, a glass line a side, and the seat's edge where it comes into the room
    // FX.1108: in a curved wall its flat front is drawn flat: the points are in the opening's own straight axes (square to the wall at its middle)
    const plan = projectPlan(op.project, op, projWall(wall, op));
    let Q = P, Qx = x0;
    if (wall.bulge) {
      const g = wallGeom(wall), sc = x0 + W / 2, Mm = g.at(sc, 0), T = g.tan(sc);
      Q = (a, b) => [Mm[0] + T[0] * (a - W / 2) - T[1] * b, Mm[1] + T[1] * (a - W / 2) + T[0] * b]; Qx = 0;
    }
    const line = ([a, b]) => seg(Q(Qx + a[0], a[1]), Q(Qx + b[0], b[1]));
    out.lines.push(...plan.outline.map(line), ...plan.legs.map(line));
    out.thin.push(...plan.glass.map(line), ...plan.seat.map(line));
    out.lines.push(...(plan.sill || []).map(line));   // MW.1140: the sill board's outer line outside the frame line
    out.poly = wall.bulge ? [P(x0, -s * t / 2), P(x1, -s * t / 2), P(x1, s * t / 2), ...plan.outline.map(([, b]) => b).slice(0, -1).reverse().map(([a, b]) => Q(a, b)), P(x0, s * t / 2)] : [P(x0, -s * t / 2), P(x1, -s * t / 2), P(x1, s * t / 2), ...plan.outline.map(([, b]) => b).slice(0, -1).reverse().map(([a, b]) => P(x0 + a, b)), P(x0, s * t / 2)];
  } else {
    // a window: the frame line on its face, the glass line in the middle (two for sashes that pass), the sill on the other face
    const d = Math.min(WDEPTH, t), yf = s > 0 ? t / 2 - d : -t / 2, yb = yf + d, gy = (yf + yb) / 2;
    out.lines.push(seg(P(x0, yf), P(x1, yf)), seg(P(x0, yb), P(x1, yb)));
    if (type.stile) out.thin.push(seg(P(x0, gy - 8), P(x0 + W / 2 + 10, gy - 8)), seg(P(x1 - W / 2 - 10, gy + 8), P(x1, gy + 8)));
    else if (type.rail) out.thin.push(seg(P(x0, gy - 8), P(x1, gy - 8)), seg(P(x0, gy + 8), P(x1, gy + 8)));
    else out.thin.push(seg(P(x0, gy), P(x1, gy)));
    if (type.casement) {
      const hx = op.hand === 'b' ? x1 : x0, dir = op.hand === 'b' ? -1 : 1, r = W, face = s * t / 2;
      const H = P(hx, face), open = P(hx + dir * r * Math.cos(Math.PI / 6), face + s * r * Math.sin(Math.PI / 6));
      out.thin.push(seg(H, open));
    }
  }
  if (op.kind === 'window' && op.shade) {   // 0.13 MW.113: the sunshade, dashed outside the wall
    for (const ring of shadePlan(op.shade, { ...op, offset: x0 }, wall).map((r) => r.map(([a, b]) => [a - x0, b]))) for (let i = 0; i < ring.length; i++) { const p = P(x0 + ring[i][0], ring[i][1]), q = P(x0 + ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1]); out.dashed.push(seg(p, q)); }
  }
  if (type.well) {
    const well = windowWell(op, t), a = P(x0 + well.x0, s * well.near), b = P(x0 + well.x0, s * well.far), c = P(x0 + well.x1, s * well.far), d = P(x0 + well.x1, s * well.near);
    out.dashed.push(seg(a, b), seg(b, c), seg(c, d));
  }
  return out;
}

/** Delete a relationship line alone (never what it points at), journaled. */
function dropRel(w, rid) { w.touch(rid); deleteLine(w.api, w.mid, rid); }

// ---------------------------------------------------------------------------------------------------------------- niches (MW.46)
/**
 * A niche: a recess in ONE face of a wall, placed like a door or window but with no filling element.
 *   readNiches(w, storey?) → [{ id, guid, kind: 'niche', typeKey: 'niche', openingId (= id), wall (id), wallGuid, storey, offset, width, height, sill, depth, face, name }]
 *   addNiche(w, { wall, offset, width, height, sill, depth, face, guid }) → { id, guid, opening, depth, held }
 *   updateNiche(w, guid, { offset, width, height, sill, depth, face, wall }) → { walls, depth, held }
 *   fitNiche(wall, width, height, sill, offset, others, { from }) → the offset kept inside the wall and clear of doors, windows and other niches, or null
 *   clampDepth(thickness, depth) → { depth, held }   depth within [NICHE_MIN_DEPTH, thickness − NICHE_MIN_BACK]; held = it was changed
 * Written as an IfcOpeningElement, PredefinedType .RECESS. (IFC4; IFC2X3 has none), a box from the named face `depth` into the
 * wall (10 mm proud of the face), IfcRelVoidsElement to the wall; CadCraft_Niche (Width, Height, Sill, Depth, Face) marks it as
 * ours. NOT written to CadCraft_Opening: the wall's net volume takes off width × height × depth, its net side area is unchanged
 * (the niche's inner faces are a finishes question; gross and net side area both stay the wall's own).
 * A recess written by another program (typed as a recess, without CadCraft_Niche) is read as a niche (`foreign: true`) when it is one
 * box square to the face of a wall the tools read; any other shape is left as it is. Nothing is written until it is changed.
 * A curved wall takes none.
 */
export const NICHE_PSET = 'CadCraft_Niche';
export const NICHE_MIN_DEPTH = 20;   // mm
export const NICHE_MIN_BACK = 40;    // mm: the smallest wall left behind a niche
export const NICHE_DEFAULT = { width: 600, height: 300, sill: 1200, depth: 90 };

export function clampDepth(thickness, depth) {
  const max = thickness - NICHE_MIN_BACK;
  if (!(max >= NICHE_MIN_DEPTH)) throw Object.assign(new Error('model.err.nichethin'), { key: 'model.err.nichethin' });
  const d = Number.isFinite(depth) ? depth : NICHE_DEFAULT.depth;
  const v = Math.max(NICHE_MIN_DEPTH, Math.min(max, d));
  return { depth: v, held: Math.abs(v - d) > 1e-9 };
}

export function readNiches(w, storey = null, walls = readWalls(w)) {
  const R = w.hostIndex(), out = [], byId = new Map(walls.map((x) => [x.id, x]));
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCOPENINGELEMENT'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, NICHE_PSET);
    const wallId = R.voidHost.get(id), wall = byId.get(wallId);
    if (!wall || (storey !== null && wall.storey !== storey)) continue;
    const line = w.api.GetLine(w.mid, id, false);
    if (val(line.ObjectType) === 'CadCraft.Join') continue;   // MW.1531: a join's cut is not a niche
    if (!ps) {   // another program's recess: a niche when it is one box square to the face (niche-recess.js), else left as it is
      let box = null;
      if (!R.fills.has(id)) { try { box = foreignNiche(w, line, wall); } catch (e) { console.error(e); } }
      if (box) out.push({ id, guid: val(line.GlobalId), kind: 'niche', typeKey: 'niche', typeName: 'Niche', openingId: id, opening: val(line.GlobalId), wall: wallId, wallGuid: wall.guid, storey: wall.storey, ...box, name: val(line.Name) || '', foreign: true });   // i18n-ignore: IFC name
      continue;
    }
    const M = w.relMatrix(wall.lp, line.ObjectPlacement.value);
    const width = Number(ps.Width) * w.unitMm;
    out.push({
      id, guid: val(line.GlobalId), kind: 'niche', typeKey: 'niche', typeName: 'Niche', openingId: id, opening: val(line.GlobalId), wall: wallId, wallGuid: wall.guid, storey: wall.storey,
      offset: hostOffset(wall, M, width), width, height: Number(ps.Height) * w.unitMm, sill: M[14] + wall.baseOffset, depth: Number(ps.Depth) * w.unitMm,
      face: ps.Face === 'right' ? 'right' : 'left', name: val(line.Name) || '',   // i18n-ignore: IFC name
    });
  }
  return out;
}

/** The overlapping spans (along the wall) a niche must stay clear of: doors, windows and other niches that share its heights. */
function blockers(walls, wall, height, sill, others) {
  return others.filter((o) => (o.wall === wall.id) && o.sill < sill + height && o.sill + o.height > sill).map((o) => [o.offset, o.offset + o.width]).sort((a, b) => a[0] - b[0]);
}
/**
 * Where a niche `width` wide can go: inside [0, wall.len], outside every blocker. `from` (its present offset) keeps it in the gap
 * it is in, so a dragged niche stops at a door; without it the nearest gap that is wide enough takes it. null: none does.
 */
export function fitNiche(wall, width, height, sill, offset, others = [], { from = null } = {}) {
  const spans = blockers(null, wall, height, sill, others);
  const gaps = [];
  let x = 0;
  for (const [a, b] of spans) { if (a > x) gaps.push([x, a]); x = Math.max(x, b); }
  if (x < wall.len) gaps.push([x, wall.len]);
  const ok = gaps.filter(([a, b]) => b - a >= width - 1e-6);
  if (!ok.length) return null;
  const clamp = ([a, b]) => Math.max(a, Math.min(b - width, offset));
  let pick = null;
  if (from !== null) pick = ok.find(([a, b]) => from >= a - 1e-6 && from + width <= b + 1e-6) || null;
  if (!pick) {
    let best = Infinity;
    for (const g of ok) { const d = Math.abs(clamp(g) - offset); if (d < best) { best = d; pick = g; } }
  }
  return clamp(pick);
}

function othersOn(w, walls, host, except) {
  const ops = readOpenings(w, null, walls).filter((o) => o.wall === host.id);
  return [...ops, ...readNiches(w, null, walls).filter((n) => n.wall === host.id && n.guid !== except)];
}

/** Another program's opening lets go of its placement and shape before it is changed or deleted: other elements may share those lines. */
function detach(w, id) {
  const l = w.touch(id);
  l.ObjectPlacement = null; l.Representation = null;
  w.write(l);
}

function writeNiche(w, opening, n, host) {
  if (n.foreign) {   // another program's recess being changed: a body and a placement of its own on the wall (theirs may be anywhere, or shared)
    detach(w, opening);
    const l = w.touch(opening);
    l.ObjectPlacement = w.H(w.placeAt(host.lp, n.offset, 0, n.sill - host.baseOffset, 0));
    w.write(l);
  }
  const s = n.face === 'right' ? -1 : 1, fm = facesAt(host, n.offset + n.width / 2);   // FX.1069: a tapered wall: its faces where the niche stands
  const y0 = s > 0 ? fm.yl - n.depth : fm.yr - PROUD, y1 = s > 0 ? fm.yl + PROUD : fm.yr + n.depth;
  w.setShape(opening, [w.rep('body', 'Body', 'SweptSolid', [w.box(0, y0, 0, n.width, y1, n.height)])]);
  w.upsertPset(opening, NICHE_PSET, [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(n.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(n.height))],
    ['Sill', 'IFCLENGTHMEASURE', round(w.u(n.sill))], ['Depth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(n.depth))], ['Face', 'IFCLABEL', n.face]]);
}

export function addNiche(w, { wall, offset, width, height, sill, depth, face = 'left', guid } = {}) {
  const host = readWalls(w).find((x) => x.guid === wall);
  if (!host) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
  if (host.bulge) throw Object.assign(new Error('model.err.nichecurved'), { key: 'model.err.nichecurved' });
  const W = width > 0 ? width : NICHE_DEFAULT.width, H = height > 0 ? height : NICHE_DEFAULT.height, S = Number.isFinite(sill) && sill >= 0 ? sill : NICHE_DEFAULT.sill;
  if (!(W >= 50 && H >= 50)) throw Object.assign(new Error('model.err.small'), { key: 'model.err.small' });
  if (S - raised(host) + H > host.height + 1) throw Object.assign(new Error('model.err.tootall'), { key: 'model.err.tootall' });
  const cd = clampDepth(thicknessAt(host, (Number.isFinite(offset) ? offset : (host.len - W) / 2) + W / 2), depth);
  const walls = readWalls(w);
  const off = fitNiche(host, W, H, S, Number.isFinite(offset) ? offset : (host.len - W) / 2, othersOn(w, walls, host, null));
  if (off === null) throw Object.assign(new Error('model.err.nofit'), { key: 'model.err.nofit' });
  const g = w.gid(guid);
  const olp = w.placeAt(host.lp, off, 0, S - host.baseOffset, 0);
  const opening = w.make('IFCOPENINGELEMENT', g, w.ownerHistory(), w.L(tr('model.niche')), null, 'CadCraft_Niche', w.H(olp), null, null, ...(w.v4 ? ['RECESS'] : []));   // i18n-ignore: ObjectType marker
  w.noteGuid(g, opening);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(opening));
  writeNiche(w, opening, { width: W, height: H, sill: S, depth: cd.depth, face: face === 'right' ? 'right' : 'left' }, host);
  return { id: opening, guid: val(w.api.GetLine(w.mid, opening, false).GlobalId), opening: val(w.api.GetLine(w.mid, opening, false).GlobalId), depth: cd.depth, held: cd.held };
}

export function updateNiche(w, guid, ch = {}) {
  const walls = readWalls(w), cur = readNiches(w, null, walls).find((x) => x.guid === guid);
  if (!cur) throw Object.assign(new Error('model.err.noopening'), { key: 'model.err.noopening' });
  let host = walls.find((x) => x.id === cur.wall);
  const touched = new Set([host.guid]);
  const moved = (Number.isFinite(ch.offset) && Math.abs(ch.offset - cur.offset) > 1e-6) || (ch.wall && ch.wall !== host.guid);
  if (moved) pinGuard(w, cur.id);
  const n = { ...cur };
  for (const k of ['width', 'height', 'sill']) if (Number.isFinite(ch[k]) && ch[k] >= 0) n[k] = ch[k];
  if (Number.isFinite(ch.depth)) n.depth = ch.depth;
  if (ch.face === 'left' || ch.face === 'right') n.face = ch.face;
  if (!(n.width >= 50 && n.height >= 50)) throw Object.assign(new Error('model.err.small'), { key: 'model.err.small' });
  if (ch.wall && ch.wall !== host.guid) {
    const to = walls.find((x) => x.guid === ch.wall);
    if (!to) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
    if (to.bulge) throw Object.assign(new Error('model.err.nichecurved'), { key: 'model.err.nichecurved' });
    for (const rid of ids(w.api, w.mid, 'IFCRELVOIDSELEMENT')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r.RelatedOpeningElement?.value !== cur.id) continue;
      const l = w.touch(rid); l.RelatingBuildingElement = w.H(to.id); w.write(l);
    }
    if (!cur.foreign) {
      const pl = w.touch(w.api.GetLine(w.mid, cur.id, false).ObjectPlacement.value);
      pl.PlacementRelTo = w.H(to.lp); w.write(pl);
    }
    host = to; touched.add(to.guid);
  }
  if (n.sill - raised(host) + n.height > host.height + 1) throw Object.assign(new Error('model.err.tootall'), { key: 'model.err.tootall' });
  const cd = clampDepth(thicknessAt(host, (Number.isFinite(ch.offset) ? ch.offset : cur.offset) + n.width / 2), n.depth);
  n.depth = cd.depth;
  const onSame = host.id === cur.wall;
  const off = fitNiche(host, n.width, n.height, n.sill, Number.isFinite(ch.offset) ? ch.offset : cur.offset, othersOn(w, walls, host, guid), { from: onSame && !(ch.width || ch.height || ch.sill) ? cur.offset : null });
  if (off === null) throw Object.assign(new Error('model.err.nofit'), { key: 'model.err.nofit' });
  n.offset = off;
  if (!cur.foreign) w.movePlacement(w.api.GetLine(w.mid, cur.id, false).ObjectPlacement.value, off, 0, n.sill - host.baseOffset, 0);
  writeNiche(w, cur.id, n, host);
  return { walls: [...touched], depth: cd.depth, held: cd.held };
}

export function deleteNiches(w, guids) {
  const all = readNiches(w), list = [], walls = new Set();
  for (const g of guids) { const o = all.find((x) => x.guid === g); if (o) { if (o.foreign) { pinGuard(w, o.id); detach(w, o.id); } list.push(o.id); walls.add(o.wallGuid); } }
  if (list.length) w.dropProduct(list);
  return { walls: [...walls] };
}

/** The niche's plan symbol: its outline on the wall face, dashed (the cut outline itself steps in, model-plan.js wallPieces), and the pick area. */
export function nicheSymbol(n, wall) {
  const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) || 1;
  const u = [(wall.b[0] - wall.a[0]) / L, (wall.b[1] - wall.a[1]) / L], nn = [-u[1], u[0]];
  const P = (x, y) => [wall.a[0] + u[0] * x + nn[0] * y, wall.a[1] + u[1] * x + nn[1] * y];
  const seg = (p, q) => [p[0], p[1], q[0], q[1]];
  const s = n.face === 'right' ? -1 : 1, x0 = n.offset, x1 = n.offset + n.width, fm = facesAt(wall, (x0 + x1) / 2), yf = s > 0 ? fm.yl : fm.yr, yb = s > 0 ? fm.yl - n.depth : fm.yr + n.depth;
  const out = { lines: [], arcs: [], thin: [], dashed: [], poly: [P(x0, yb), P(x1, yb), P(x1, yf), P(x0, yf)] };
  const cut = n.cutZ;
  if (Number.isFinite(cut) && cut >= n.sill && cut <= n.sill + n.height) out.thin.push(seg(P(x0, yf), P(x1, yf)));   // the cut passes through: the step shows, the opening of it is a thin line
  else out.dashed.push(seg(P(x0, yb), P(x1, yb)), seg(P(x1, yb), P(x1, yf)), seg(P(x1, yf), P(x0, yf)), seg(P(x0, yf), P(x0, yb)));
  return out;
}

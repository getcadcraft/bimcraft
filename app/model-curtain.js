/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-curtain.js — curtain systems (session bk-tools-b-10): a glazed wall of panels between mullions on a grid, drawn like a
 * wall or laid on a face (By Face). No DOM: bin/test-bimcraft.mjs --tools-b runs it in Node. The layout (which panes and which
 * mullion pieces a grid makes, their sizes) is curtain/layout.js (lib/curtain, shared); this file is the IFC.
 *
 * A system lies in a plane: a FRAME { o, x, y, n } in model mm (workplane/plane.js), with its outline and its grid lines in that
 * plane's coordinates (u along x, v along y). Drawn like a wall: x runs along the line, y is up, the outline is the rectangle
 * 0,0 → length,height. By Face: the frame and the outline are the face's.
 *
 * IFC: IfcCurtainWall (IFC4 NOTDEFINED) contained in its level, no shape of its own, aggregating (IfcRelAggregates)
 *   IfcPlate   (IFC4 CURTAIN_PANEL) per pane: 'Body' / 'SweptSolid', the pane's outline pushed through the panel thickness, centred
 *              on the plane; material Glass; Qto_PlateBaseQuantities Width (thickness), Perimeter, GrossArea (grid line to grid
 *              line), NetArea (the pane made, between mullions), NetVolume
 *   IfcMember  (IFC4 MULLION) per mullion piece: 'Body' / 'SweptSolid', an IfcRectangleProfileDef (width on the face x depth) run
 *              along the piece, centred on the plane; material Aluminium; Qto_MemberBaseQuantities Length, CrossSectionArea,
 *              NetVolume; Pset_MemberCommon Span
 *   on the IfcCurtainWall: Pset_CurtainWallCommon (IsExternal), Qto_CurtainWallQuantities (Length, Height, Width, GrossSideArea,
 *              NetSideArea) and CadCraft_CurtainSystem: Source (line | face), Host (the GlobalId of the element whose face it
 *              lies on), the frame (OriginX/Y/Z, AxisX/Y/Z, NormalX/Y/Z), Outline (JSON, mm), GridU / GridV ("at:mullion;…", mm
 *              from the frame's origin), SpacingU / SpacingV (0 = lines set one by one), Border, MullionWidth, MullionDepth,
 *              PanelThickness, Panels, Mullions, MullionLength.
 *
 *   MW.1027: three more settings in the set, written only when chosen (or once had): MullionMaterial, FrameMaterial (border and head
 *   pieces; absent = as the mullions), PanelMaterial: a project material's name. Absent = aluminum mullions and frame, glass panes.
 *   readCurtains gives them as c.materials { mullion, frame, panel } ('' = default). A name the project lacks is kept as it is.
 *   A door or a window in a pane (curtain-infill.js): one setting more, Infill (IfcText: a JSON list), written only when there are
 *   entries or once were. A pane with an entry that keeps the rules gets no IfcPlate but an IfcDoor / IfcWindow with the entry's
 *   GlobalId, part of the same IfcRelAggregates (no opening element, no voids or fills), its body in its own axes (x along the
 *   pane, y to the left face, z up), OverallWidth / OverallHeight = the pane made, Pset_DoorCommon / Pset_WindowCommon, the base
 *   quantities and CadCraft_Door / CadCraft_Window (with InCurtain = the system's GlobalId). The element is kept and re-shaped
 *   when the system is made again, so what hangs on it stays. readCurtains gives c.infill, c.placed [{ entry, why, rect, id }].
 *   curtainInfill(guid, { at, kind, typeKey, hand, face, frame } | { set: entry guid, …changes } | { remove: at | entry guid }) → op
 *   readCurtainOpenings(w) → the doors and windows of all systems (for the schedules and Properties)
 *
 *   CURTAIN_DEFAULTS, MULLION_PROFILES [{ key, width, depth }]
 *   wallCurtain({ a, b, z, height }) → { frame, outline }      the frame and rectangle of a system drawn from a to b (model mm)
 *   readCurtains(w) → [{ id, guid, storey, source, host, frame, outline, linesU, linesV, spacingU, spacingV, border, mullion,
 *                        panel, parts: [ids], plates: [ids], members: [ids], totals }]
 * MW.1408: CadCraft_CurtainSystem also holds TopProfile ([[s,z]…] mm, curtain-top.js) when the top was typed by hand. Outline stays the
 * rectangle of the typed Height (the level Reset returns to); the layout is made up to the profile's highest point and cut down.
 *   setCurtainTopProfile(guid, line | null) → op
 *   placeCurtain(spec) → op   changeCurtain(guid, ch) → op   removeCurtains(guids) → op   moveCurtain(guid, d: [dx, dy, dz]) → op
 *   gridChange(guid, { dir 'u' | 'v', add | move: [i, at] | remove: i | spacing | lines }) → op
 *   mullionChange(guid, { dir 'u' | 'v' | 'border' | 'all', line?: i, on, width?, depth? }) → op
 *   Errors (only when there is nothing to make): model.err.cw.outline (no area), model.err.cw.none, model.err.cw.line (no such
 *   grid line), model.err.nolevel
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine, apply4 } from './ifc-util.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';
import { fromPlane, linePlane, polyArea, frame as makeFrame } from './workplane/plane.js';
import { layoutCurtain, cleanLines, linesAtSpacing, addLine, moveLine, removeLine, setMullions, linesText, parseLines } from './curtain/layout.js';
import { frameRows, frameFrom, localOf } from './model-workplane.js';
import { readMaterials } from './project-materials.js';   // MW.1027: the project's materials (name, color) for the three pieces' settings
import { curveOf, facetLayout, MAX_BULGE } from './curtain-arc.js';   // FX.1112: a system along an arc
import { cutCurtain, topLine } from './curtain-roof-cut.js';   // MW.494: a system's top cut by a roof
import { parseTop, topProblem, sliceTop, lowerLine, topEligible } from './curtain-top.js';   // MW.1408: a top profile of the system's own
import { cleanInfill, placeInfill, paneAt, rectOf, standing, infillSolids, INFILL_MAX, FRAME_DEFAULT } from './curtain-infill.js';
import { openingType, openingTypeName } from './opening-types.js';
import { solidItems, nextMark, DOOR_PSET, WINDOW_PSET } from './model-openings.js';
import { cleanPaneTypes, cleanPaneList, allTypes, panelTypes, glazed, SOLID_MARK, PANE_TYPES_MAX } from './curtain-panes.js';   // MW.1634: a type for each pane
import { cornerPlan, cleanCorner, cornerText, cleanSet, setText, cleanSetting, isDefaultSetting } from './curtain-corner.js';   // MW.1634: one post where two systems meet
import './curtain-pane-words.js';   // MW.1675: the English of this file's newer refusals

export const CURTAIN_PSET = 'CadCraft_CurtainSystem';
export const MULLION_PROFILES = [{ key: '50x150', width: 50, depth: 150 }, { key: '65x150', width: 65, depth: 150 }, { key: '50x100', width: 50, depth: 100 }, { key: '80x200', width: 80, depth: 200 }];
/** MW.1027: the three material settings (the project's material names; '' = the default: aluminum mullions, frame as mullions, glass panes). */
export const MATERIAL_KEYS = [['mullion', 'MullionMaterial'], ['frame', 'FrameMaterial'], ['panel', 'PanelMaterial']];
const noMats = () => ({ mullion: '', frame: '', panel: '' });
const cleanMats = (m) => { const o = noMats(); for (const [k] of MATERIAL_KEYS) o[k] = typeof m?.[k] === 'string' ? m[k].trim().slice(0, 100) : ''; return o; };
const hexRgb = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) / 255 * 1000) / 1000) : null);
export const CURTAIN_DEFAULTS = { spacingU: 1500, spacingV: 0, border: true, mullions: true, mullion: { width: 50, depth: 150 }, panel: { thickness: 25 }, height: 3000 };
/** MW.494: wall-shape.js hands in the roof reader a wall's attach uses (a Node run without it writes the square system). */
let ROOF = null;
export function setCurtainRoofHooks(h) { ROOF = h && typeof h.under === 'function' ? h : null; }
const val2 = (v) => (v === undefined || v === null || v === '-' ? '' : String(v));
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

/**
 * FX.1112: `bulge` (the wall's: tan of a quarter of the angle it turns; + bows to the right of a → b) draws the system along an arc from a
 * to b. Its frame is the chord's; its outline is the UNROLLED rectangle, as wide as the arc is long.
 */
export function wallCurtain({ a, b, z = 0, height, bulge = 0 }) {
  const F = linePlane(a, b, z);
  if (!F) return null;
  const C = Math.hypot(b[0] - a[0], b[1] - a[1]), bg = Math.abs(bulge) > 1e-9 ? Math.max(-MAX_BULGE, Math.min(MAX_BULGE, bulge)) : 0;
  const L = bg ? 4 * Math.atan(Math.abs(bg)) * (C / 2 / Math.sin(2 * Math.atan(Math.abs(bg)))) : C;
  return { frame: F, outline: [[0, 0], [L, 0], [L, height], [0, height]], ...(bg ? { bulge: bg } : {}) };
}
/** A rectangle outline (axis-aligned, from u 0): the only shape an arc system can have. */
const isRect = (o) => o.length === 4 && o.every((p) => p.every(Number.isFinite)) && new Set(o.map((p) => Math.round(p[0] * 1000))).size === 2 && new Set(o.map((p) => Math.round(p[1] * 1000))).size === 2;
/** The layout of a system as it is made: the grid's, and for an arc system its flat bays (curtain-arc.js). */
function layoutOf(c, strict = false) {
  const L = layoutCurtain(c);
  if (L.error || !(Math.abs(Number(c.bulge) || 0) > 1e-9)) return L;
  if (Math.abs(c.bulge) > MAX_BULGE + 1e-9) { if (strict) refuse('model.err.cw.bulge'); return L; }
  if (!isRect(c.outline) || c.source === 'face') { if (strict) refuse('model.err.cw.curvedshape'); return L; }
  if (strict && c.attachTop) refuse('model.err.cw.curvedattach');
  const F = facetLayout(L, c.bulge);
  return { ...L, panels: F.panels, mullions: F.mullions, totals: F.totals, curved: true };
}

/** A vector given as parts along the frame's x, n and y (the arc layout's) → the level's own axes. */
const plane3 = (Lc, F, [cx, cn, cv]) => Lc.D([F.x[0] * cx + F.n[0] * cn + F.y[0] * cv, F.x[1] * cx + F.n[1] * cn + F.y[1] * cv, F.x[2] * cx + F.n[2] * cn + F.y[2] * cv]);
function kids(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return (r.RelatedObjects || []).map((h) => h.value); }
  return [];
}
export function readCurtains(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCURTAINWALL'); } catch (e) { return out; }
  const so = w.storeyOf();
  let plates = null;
  for (const id of list) {
    const ps = w.readPset(id, CURTAIN_PSET), F = frameFrom(w, ps);
    if (!F) continue;
    let outline = [];
    try { outline = JSON.parse(String(ps.Outline || '[]')).map((p) => [Number(p[0]), Number(p[1])]).filter((p) => p.every(Number.isFinite)); } catch (e) { outline = []; }
    if (outline.length < 3) continue;
    const mm = (v) => (Number(v) || 0) * w.unitMm, parts = kids(w, id);
    if (!plates) plates = new Set(ids(w.api, w.mid, 'IFCPLATE'));
    const c = {
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id) ?? null, source: ps.Source === 'face' ? 'face' : 'line', host: ps.Host && ps.Host !== '-' ? String(ps.Host) : '',
      frame: F, outline, linesU: parseLines(ps.GridU), linesV: parseLines(ps.GridV), spacingU: mm(ps.SpacingU), spacingV: mm(ps.SpacingV), border: ps.Border === true || String(ps.Border) === 'true',
      mullion: { width: mm(ps.MullionWidth), depth: mm(ps.MullionDepth) }, panel: { thickness: mm(ps.PanelThickness) },
      materials: cleanMats({ mullion: val2(ps.MullionMaterial), frame: val2(ps.FrameMaterial), panel: val2(ps.PanelMaterial) }), hadMat: MATERIAL_KEYS.some(([, k]) => ps[k] !== undefined),
      bulge: Number(ps.Bulge) || 0,
      topProfile: parseTop(ps.TopProfile), hadTop: ps.TopProfile !== undefined,
      attachTop: ps.AttachTop && ps.AttachTop !== '-' ? String(ps.AttachTop) : '', hadAttach: ps.AttachTop !== undefined, cutKey: ps.CutKey ? String(ps.CutKey) : '',
      infill: cleanInfill(ps.Infill), hadInfill: ps.Infill !== undefined,
      // MW.1675: a top that follows a level (TopLevel = its GlobalId), the offset above it, and the base above the system's own level
      topLevel: ps.TopLevel && ps.TopLevel !== '-' ? String(ps.TopLevel) : '', hadTopLevel: ps.TopLevel !== undefined, topOffset: mm(ps.TopOffset), hadTopOffset: ps.TopOffset !== undefined, hadBase: ps.BaseOffset !== undefined,
      cornerSet: cleanSet(ps.CornerSet), hadCornerSet: ps.CornerSet !== undefined,   // MW.1675: the settings of its two corners
      cornerPost: ps.CornerPost === true || String(ps.CornerPost) === 'true', hadCorner: ps.CornerPost !== undefined, corner: cleanCorner(ps.CornerKey), hadCornerKey: ps.CornerKey !== undefined,
      ...(cleanCorner(ps.CornerKey) ? { ends: cleanCorner(ps.CornerKey).e } : {}),
      paneTypes: cleanPaneTypes(ps.PaneTypes), panes: cleanPaneList(ps.Panes), hadPaneTypes: ps.PaneTypes !== undefined, hadPanes: ps.Panes !== undefined,
      parts, plates: parts.filter((p) => plates.has(p)), members: parts.filter((p) => !plates.has(p)),
    };
    const L0 = shapedLayout(c);
    c.totals = L0.totals;
    let cutL = null;
    if (((c.attachTop && c.source === 'line' && ROOF) || profiled(c)) && !L0.curved) {   // MW.494: the counts, areas and lengths of the pieces the roof (MW.1408: or the profile) leaves
      try { const top = topOf(w, c, L0), cl = top && cutLayout(L0, top); if (cl) { cutL = cl; c.totals = { ...cl.totals, area: cl.totals.net }; c.cut = { top, heads: cl.cut.heads.length, headLength: cl.cut.totals.headLength, dropped: cl.cut.dropped }; } } catch (e) { if (!e.key) throw e; }
    }
    infillTotals(w, c, L0, cutL);
    for (const post of c.corner?.p || []) c.totals = { ...c.totals, mullions: c.totals.mullions + 1, mullionLength: c.totals.mullionLength + post.h };
    out.push(c);
  }
  return out;
}

/** Where each entry of a system stands (c.placed, with the element made), and the panes and glass area without them. */
function infillTotals(w, c, L0, cutL) {
  c.placed = [];
  const made = (cutL || L0).panels;
  if (c.infill.length) {
    const byGuid = new Map();
    for (const p of c.parts) if (!c.plates.includes(p)) byGuid.set(val(w.api.GetLine(w.mid, p, false).GlobalId), p);
    c.members = c.members.filter((p) => !c.infill.some((e) => byGuid.get(e.guid) === p));
    c.placed = placeInfill(c, L0, cutL).map((r) => ({ ...r, why: r.why === 'roof' && !c.attachTop ? 'profile' : r.why, id: r.why ? null : byGuid.get(r.entry.guid) ?? null }));
  }
  const ok = c.placed.filter((r) => !r.why);
  c.totals = { ...c.totals, ...paneTotals(c, L0, made, new Set(ok.map((r) => r.panel)), c.totals),
    doors: ok.filter((r) => r.entry.kind === 'door').length, windows: ok.filter((r) => r.entry.kind === 'window').length };
}
/**
 * MW.1634: what the panes add up to. `taken` = panels holding a door or a window. panels = the plates made (no empty ones), net = their
 * area (the net side area), glass = the area of the glass ones only, byType = { type id: panes }.
 */
function paneTotals(c, layout, made, taken, totals) {
  const kinds = panelTypes(c, layout, made), byType = {};
  let panels = totals.panels, net = totals.net, other = 0;
  made.forEach((p, i) => {
    if (taken.has(i)) { panels--; net -= p.net; return; }
    const k = kinds[i];
    if (!k) return;
    byType[k.id] = (byType[k.id] || 0) + 1;
    if (k.kind === 'empty') { panels--; net -= p.net; } else if (!glazed(k)) other += p.net;
  });
  return { panels, net, glass: Math.max(0, net - other), byType };
}
/** The doors and windows standing in panes, of every system: what the schedules and Properties list. */
export function readCurtainOpenings(w, systems = readCurtains(w)) {
  const out = [];
  systems.forEach((c, i) => {
    for (const r of c.placed) {
      if (r.id === null) continue;
      const line = w.api.GetLine(w.mid, r.id, false), Lc = localOf(w, c.storey);
      out.push({ id: r.id, guid: r.entry.guid, kind: r.entry.kind, typeKey: r.entry.typeKey, hand: r.entry.hand, face: r.entry.face, frame: r.entry.frame,
        width: r.rect.u1 - r.rect.u0, height: r.rect.v1 - r.rect.v0, sill: Lc.P(fromPlane(c.frame, r.rect.u0, r.rect.v0))[2],
        storey: c.storey, mark: val(line.Tag) || '', curtain: c.guid, curtainId: c.id, system: i + 1, rect: r.rect });
    }
  });
  return out;
}

/**
 * MW.494: the roof's underside along a drawn system as a line [[u, v]…] (mm along it, mm above its base), or null (not attached, or the
 * roof is gone / is not a roof / is not over the system: the system stays square). Refuses a system on a face or on a slope.
 */
function roofTop(w, c, L, cache = {}) {
  if (!c.attachTop || !ROOF) return null;
  if (c.source !== 'line') refuse('model.err.cw.attachface');
  const Lc = localOf(w, c.storey), F = c.frame, up = Lc.D(F.y), x = Lc.D(F.x);
  if (Math.abs(up[2]) < 0.999 || Math.abs(x[2]) > 0.01) refuse('model.err.cw.attachface');
  const r = ROOF.under(w, c.attachTop, c.storey, cache);
  if (r.kind !== 'roof') return null;
  const T = L.totals;
  const under = (u) => { const q = Lc.P(fromPlane(F, u, 0, 0)), z = r.under([q[0], q[1]]); return z === null || z === undefined ? null : z - q[2]; };
  return topLine(under, T.uMin, T.uMax, T.vMax);
}
/** MW.1408: does this system carry a profile that applies to it. */
const profiled = (c) => !!c.topProfile && !topEligible(c);
const boundsOf = (o) => { const us = o.map((p) => p[0]), vs = o.map((p) => p[1]); return { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }; };
/** The height (v) the layout is made up to: the typed rectangle's top, raised to the profile's highest point so cutCurtain can cut down to it. */
function topV(c) {
  const b = boundsOf(c.outline);
  return profiled(c) ? Math.max(b.v1, b.v0 + Math.max(...sliceTop(c.topProfile, 0, b.u1 - b.u0).map((p) => p[1]))) : b.v1;
}
/** layoutOf, with the rectangle raised for a profile (MW.1408). Spaced level lines carry on up into the raised part. */
function shapedLayout(c, strict = false) {
  if (!profiled(c)) return layoutOf(c, strict);
  const b = boundsOf(c.outline), v1 = topV(c), linesV = [...(c.linesV || [])];
  if (c.spacingV > 1) {
    const m = linesV[0]?.m ?? true;
    for (let at = (linesV.length ? linesV[linesV.length - 1].at : b.v0) + c.spacingV; at < v1 - 1; at += c.spacingV) if (!linesV.some((l) => Math.abs(l.at - at) < 1)) linesV.push({ at, m });
  }
  return layoutOf({ ...c, outline: [[b.u0, b.v0], [b.u1, b.v0], [b.u1, v1], [b.u0, v1]], linesV }, strict);
}
/** The line the system is cut down to: the profile, the roof's underside, or the lower of the two at each point; null for neither. */
function topOf(w, c, L, cache = {}) {
  const roof = roofTop(w, c, L, cache);
  if (!profiled(c)) return roof;
  const b = boundsOf(c.outline), own = sliceTop(c.topProfile, 0, b.u1 - b.u0).map(([s, z]) => [b.u0 + s, b.v0 + z]);
  return roof ? lowerLine(own, roof) : own;
}
const keyOf = (top) => (top ? JSON.stringify(top.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])) : '');
/** The layout as the roof leaves it: the same shape layoutCurtain gives, panes and pieces cut (cut.problem: a refusal key). */
function cutLayout(L, top, roofed = true) {
  const R = cutCurtain(L, top);
  if (R.error) refuse('model.err.cw.attachshape');
  if (!R.panes.length) refuse(roofed ? 'model.err.cw.roofbelow' : 'model.err.cw.top.low');
  const pieces = [...R.uprights, ...R.horizontals, ...R.heads.map((h) => ({ kind: 'head', a: h.a, b: h.b, length: h.length }))];
  const area = R.totals.area;
  return { ...L, panels: R.panes.map((q) => ({ glass: q.poly, perimeter: q.perimeter, gross: q.area, net: q.area })), mullions: pieces,
    totals: { ...L.totals, panels: R.panes.length, gross: area, net: area, mullions: pieces.length, mullionLength: pieces.reduce((t, m) => t + m.length, 0) }, cut: R };
}
/** MW.494: the attached systems whose roof changed are made again (called where the walls follow their roofs: model-walls.js regenAttached). */
export function regenCurtainRoofs(w) {
  if (!ROOF) return 0;
  let n = 0;
  const cache = {};
  for (const c of readCurtains(w)) {
    if (!c.attachTop || c.source !== 'line') continue;
    let key = '';
    try { key = keyOf(topOf(w, c, shapedLayout(c), cache)); } catch (e) { if (!e.key) throw e; continue; }
    if ((key || '-') === (c.cutKey || '-')) continue;
    try { writeCurtain(w, c); n++; } catch (e) { if (!e.key) throw e; }
  }
  return n;
}

/** MW.1675: a level's Z (mm), or null when `guid` is no level of the file. */
const storeyZ = (w, id) => apply4(w.storeyWorld(id), 0, 0, 0)[2];
const levelByGuid = (w, guid) => { const id = guid ? w.byGuid(guid) : null; return id !== null && id !== undefined && [...ids(w.api, w.mid, 'IFCBUILDINGSTOREY')].includes(id) ? id : null; };
/** The world Z of a drawn system's base. */
const baseZ = (c) => c.frame.o[2] + Math.min(...c.outline.map((p) => p[1])) * c.frame.y[2];
export const baseOffsetOf = (w, c) => baseZ(c) - storeyZ(w, c.storey);
/** Can the top of this system follow a level? '' = yes, else why not. */
export const followNo = (c) => (c.source !== 'line' || Math.abs(c.frame.y[2]) < 0.999 ? 'face' : c.attachTop ? 'roof' : c.outline.length !== 4 ? 'shape' : '');
/** The system with its height worked out from its two levels and offsets (every rebuild). A level that is gone leaves the height as it is. */
function followTop(w, c) {
  if (!c.topLevel) return c;
  const lv = levelByGuid(w, c.topLevel);
  if (lv === null) return { ...c, topLevel: '', hadTopLevel: true };
  if (followNo(c)) refuse('model.err.cw.topkeep');
  const b = boundsOf(c.outline), H = storeyZ(w, lv) + (c.topOffset || 0) - baseZ(c);
  if (!(H > 10)) refuse('model.err.cw.topbelow');
  const v1 = round(b.v0 + H, 3), linesV = [...(c.linesV || [])].sort((x, y) => x.at - y.at);
  if (c.spacingV > 1) {   // level lines by spacing carry on; lines above a lowered top stay in the file and are not drawn
    const m = linesV[0]?.m ?? true;
    for (let at = (linesV.length ? linesV[linesV.length - 1].at : b.v0) + c.spacingV; at < v1 - 1; at += c.spacingV) linesV.push({ at, m });
  }
  return { ...c, outline: [[b.u0, b.v0], [b.u1, b.v0], [b.u1, v1], [b.u0, v1]], linesV };
}
/** MW.1675: before a change: the levels' heights and each system's origin, so a level that moves carries its systems (null: no system). */
export function curtainLevelSnapshot(w) {
  let list = [];
  try { list = [...ids(w.api, w.mid, 'IFCCURTAINWALL')]; } catch (e) { return null; }
  if (!list.length) return null;
  const so = w.storeyOf(), z = new Map(), sys = new Map();
  for (const id of list) {
    const st = so.get(id), ps = w.readPset(id, CURTAIN_PSET);
    if (st === undefined || st === null || !ps || ps.OriginZ === undefined) continue;
    if (!z.has(st)) z.set(st, storeyZ(w, st));
    sys.set(id, { storey: st, originZ: Number(ps.OriginZ) || 0 });
  }
  return sys.size ? { z, sys } : null;
}
/**
 * MW.1675: after a change, in the same step: a system whose level moved has its origin moved with it (the pieces already stand on the level;
 * the origin is kept in model coordinates), and every system whose top follows a level is made again where its height changed. A top
 * brought to or below its base refuses the whole change. A level that was deleted leaves its systems at their last height.
 */
export function syncCurtainLevels(w, before) {
  let list = [];
  try { list = [...ids(w.api, w.mid, 'IFCCURTAINWALL')]; } catch (e) { return 0; }
  if (!list.length) return 0;
  const so = w.storeyOf(), todo = new Map();
  for (const id of list) {
    const was = before?.sys.get(id), ps = w.readPset(id, CURTAIN_PSET);
    if (!ps) continue;
    let moved = 0;
    if (was && so.get(id) === was.storey && (Number(ps.OriginZ) || 0) === was.originZ) {
      const dz = storeyZ(w, was.storey) - before.z.get(was.storey);
      if (Math.abs(dz) > 0.01) moved = dz;
    }
    let top = ps.TopLevel && ps.TopLevel !== '-' ? String(ps.TopLevel) : '';
    const lv = top && !moved ? levelByGuid(w, top) : null;
    if (lv !== null) {   // still as high as its levels ask: nothing to read or make (this runs after every change)
      try {
        const vs = JSON.parse(String(ps.Outline)).map((p) => Number(p[1])), v0 = Math.min(...vs);
        const H = storeyZ(w, lv) + (Number(ps.TopOffset) || 0) * w.unitMm - ((Number(ps.OriginZ) || 0) * w.unitMm + v0);
        if (Math.abs(H - (Math.max(...vs) - v0)) < 0.05) top = '';
      } catch (e) { /* read below */ }
    }
    if (moved || top) todo.set(id, { moved, top });
  }
  if (!todo.size) return 0;
  let n = 0;
  for (const c of readCurtains(w)) {
    const t = todo.get(c.id);
    if (!t) continue;
    const next = t.moved ? { ...c, frame: { ...c.frame, o: [c.frame.o[0], c.frame.o[1], c.frame.o[2] + t.moved] } } : c;
    if (c.topLevel) {
      const f = followTop(w, next);
      const h = (x) => { const b = boundsOf(x.outline); return b.v1 - b.v0; };
      if (!t.moved && f.topLevel && Math.abs(h(f) - h(c)) < 0.05) continue;
    }
    writeCurtain(w, next);
    n++;
  }
  return n;
}

/** The system's parts again (panes and mullion pieces), its sets and quantities. */
function writeCurtain(w, c) {
  c = followTop(w, { ...c, ends: c.corner?.e });   // MW.1634: the setbacks at a corner post (syncCurtainCorners decides them); MW.1675: the following top
  let L = shapedLayout(c, true);
  if (L.error) refuse('model.err.cw.outline');
  const top = L.curved ? null : topOf(w, c, L);
  if (top) L = cutLayout(L, top, !!c.attachTop);
  if (!L.panels.length && !L.mullions.length) refuse('model.err.cw.none');
  // doors and windows in panes: which pane each takes now; an element already there is kept and shaped again
  const uncut = top ? shapedLayout(c, true) : L;
  // MW.1408: with a profile the file keeps the typed rectangle and the level lines as set, not the raised ones the pieces are made from
  const kept0 = profiled(c) ? { outline: c.outline, linesU: uncut.linesU, linesV: cleanLines(c.linesV || [], boundsOf(c.outline).v0, topV(c)) } : L;
  const kept = c.topLevel ? { outline: kept0.outline, linesU: kept0.linesU, linesV: c.linesV || [] } : kept0;   // MW.1675: lines above a lowered top stay in the file
  const infill = cleanInfill(c.infill || []);
  const spots = infill.length ? placeInfill({ ...c, infill }, uncut, top ? L : null).filter((r) => !r.why) : [];
  const taken = new Set(spots.map((r) => r.panel));
  if (spots.some((r) => uncut.panels[r.panel]?.mit)) refuse('model.err.cw.in.mitred');   // MW.1675
  const paneTypes = cleanPaneTypes(c.paneTypes || []), panes = cleanPaneList(c.panes || []);
  const kinds = panelTypes({ paneTypes, panes }, uncut, L.panels);
  const typeSpec = new Map();   // MW.1634: a pane type's material and style, made once
  let thickest = c.panel.thickness;
  const old = kids(w, c.id), keep = new Map();
  for (const k of old) {
    const line = w.api.GetLine(w.mid, k, false), g = val(line.GlobalId), e = infill.find((x) => x.guid === g);
    if (!e) continue;
    if (line.Tag) e.mark = String(val(line.Tag)).slice(0, 20);
    const cls = String(line.constructor?.name || '').toUpperCase().replace(/STANDARDCASE$/, '');
    if (spots.some((r) => r.entry.guid === g) && cls === (e.kind === 'door' ? 'IFCDOOR' : 'IFCWINDOW')) keep.set(g, k);
  }
  const drop = old.filter((k) => ![...keep.values()].includes(k));
  if (drop.length) w.dropProduct(drop);
  const st = w.api.GetLine(w.mid, c.storey, false), lp = st.ObjectPlacement.value, F = c.frame, Lc = localOf(w, c.storey);
  const n = Lc.D(F.n), x = Lc.D(F.x), y = Lc.D(F.y);
  const mats = cleanMats(c.materials), aluName = tr('curtain.mat.aluminium'), glassName = tr('curtain.mat.glass');
  let lib = [];
  try { lib = readMaterials(w); } catch (e) { lib = []; }   // a damaged library: the pieces keep the names, the gray
  /** MW.1027: a piece's material and style: '' = the default (same names as before); a name = that project material, its color, else gray. */
  const spec = (name, dflt, solidDefault) => {
    if (!name || name === dflt.name) return dflt;
    const m = lib.find((x) => x.name === name) || lib.find((x) => x.name.toLowerCase() === name.toLowerCase());
    const rgb = hexRgb(m?.color) || [0.56, 0.58, 0.6];
    return { name, mat: w.material(name), style: w.surfaceStyle(name + ' (CadCraft curtain system)', rgb, solidDefault && m?.fill === 'none' ? 0.6 : 0) };   // i18n-ignore: style name kept in the IFC
  };
  const glassMat = w.material(glassName), aluMat = w.material(aluName);   // the order the file has always had: glass, aluminum, their styles
  const glassStyle = w.surfaceStyle('Glass (CadCraft curtain system)', [0.62, 0.8, 0.9], 0.6), aluStyle = w.surfaceStyle('Aluminum (CadCraft curtain system)', [0.56, 0.58, 0.6], 0);   // i18n-ignore: style names kept in the IFC
  const aluD = { name: aluName, mat: aluMat, style: aluStyle }, glassD = { name: glassName, mat: glassMat, style: glassStyle };
  const inner = spec(mats.mullion, aluD, false), frame = mats.frame ? spec(mats.frame, aluD, false) : inner, pane = spec(mats.panel, glassD, true);
  const T = c.panel.thickness, MW = c.mullion.width, MD = c.mullion.depth;
  const made = [];
  // MW.1675: a pane or a level piece whose end is cut at a corner: its plan section (a trapezoid across the system) pushed upward
  const uLo = boundsOf(c.outline).u0, uHi = boundsOf(c.outline).u1;
  const mitred = (mit, u0, u1, v0, v1, D) => {
    const side = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]];
    const s = side[0] * n[0] + side[1] * n[1] + side[2] * n[2] >= 0 ? 1 : -1;
    const a = (z) => (mit[0] ? uLo + mit[0].c + mit[0].k * z : u0), b = (z) => (mit[1] ? uHi - mit[1].c - mit[1].k * z : u1);
    let pts = [[a(-D / 2), -D / 2 * s], [b(-D / 2), -D / 2 * s], [b(D / 2), D / 2 * s], [a(D / 2), D / 2 * s]];
    if (polyArea(pts) < 0) pts = pts.reverse();
    return w.extrudeAt(w.profile(pts), w.axisFrame(Lc.P(fromPlane(F, 0, v0, 0)), y, x), v1 - v0);
  };
  const paneSpec = (k) => {
    if (!k) return pane;
    let s = typeSpec.get(k.id);
    if (!s) {
      if (k.kind === 'glass') s = !k.material ? pane : spec(k.material, glassD, true);
      else s = !k.material ? aluD : spec(k.material, aluD, false);
      typeSpec.set(k.id, s);
    }
    return s;
  };
  for (const [index, p] of L.panels.entries()) {
    if (taken.has(index) || kinds[index]?.kind === 'empty') continue;
    const k = kinds[index], look = paneSpec(k), T = k?.thickness > 0 ? k.thickness : c.panel.thickness;
    thickest = Math.max(thickest, T);
    const name = w.L(tr('curtain.panel'));
    const id = w.make('IFCPLATE', w.guid(), w.ownerHistory(), name, null, glazed(k) ? null : w.L(SOLID_MARK), w.H(w.placeAt(lp, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['CURTAIN_PANEL'] : []));
    // an arc system: a flat plate in its bay's plane (X along the chord, N toward n); its normal and its along-vector from the bay
    const solid = L.curved
      ? w.extrudeAt(w.profile(p.poly), w.axisFrame(Lc.P(fromPlane(F, p.origin[0] - p.z[0] * T / 2, 0, p.origin[1] - p.z[1] * T / 2)), plane3(Lc, F, [p.z[0], p.z[1], 0]), plane3(Lc, F, [p.x[0], p.x[1], 0])), T)
      : p.mit ? mitred(p.mit, Math.min(...p.glass.map((q) => q[0])), Math.max(...p.glass.map((q) => q[0])), Math.min(...p.glass.map((q) => q[1])), Math.max(...p.glass.map((q) => q[1])), T)
        : w.extrudeAt(w.profile(p.glass), w.axisFrame(Lc.P(fromPlane(F, 0, 0, -T / 2)), n, x), T);
    w.styleItem(solid, look.style);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
    w.associateMaterial(id, look.mat);
    w.upsertQto(id, 'Qto_PlateBaseQuantities', [['Width', 'length', T], ['Perimeter', 'length', p.perimeter], ['GrossArea', 'area', p.gross], ['NetArea', 'area', p.net], ['NetVolume', 'volume', p.net * T]]);
    made.push(id);
  }
  for (const m of L.mullions) {
    const name = w.L(tr('curtain.mullion'));
    const id = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), name, null, null, w.H(w.placeAt(lp, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['MULLION'] : []));
    const du = m.along ? 0 : (m.b[0] - m.a[0]) / m.length, dv = m.along ? 0 : (m.b[1] - m.a[1]) / m.length;
    const along = m.along ? plane3(Lc, F, m.along) : [x[0] * du + y[0] * dv, x[1] * du + y[1] * dv, x[2] * du + y[2] * dv], across = m.along ? plane3(Lc, F, m.across) : [-x[0] * dv + y[0] * du, -x[1] * dv + y[1] * du, -x[2] * dv + y[2] * du];
    const prof = w.make('IFCRECTANGLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(MW)), round(w.u(MD)));
    const solid = m.mit ? mitred(m.mit, Math.min(m.a[0], m.b[0]), Math.max(m.a[0], m.b[0]), m.a[1] - MW / 2, m.a[1] + MW / 2, MD)
      : w.extrudeAt(prof, w.axisFrame(Lc.P(m.along ? fromPlane(F, m.a[0], m.a[2], m.a[1]) : fromPlane(F, m.a[0], m.a[1], 0)), along, across), m.length);
    const piece = m.kind === 'border' || m.kind === 'head' ? frame : inner;
    w.styleItem(solid, piece.style);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
    w.associateMaterial(id, piece.mat);
    w.upsertPset(id, 'Pset_MemberCommon', [['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(m.length))], ['IsExternal', 'IFCBOOLEAN', true]]);
    w.upsertQto(id, 'Qto_MemberBaseQuantities', [['Length', 'length', m.length], ['CrossSectionArea', 'area', MW * MD], ['NetVolume', 'volume', MW * MD * m.length]]);
    made.push(id);
  }
  // MW.1634: the corner posts this system owns: a mullion piece standing on their plan section
  let posts = 0, postLength = 0;
  for (const post of c.corner?.p || []) {
    const id = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), w.L(tr('curtain.mullion')), null, w.L('CORNER_POST'), w.H(w.placeAt(lp, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['MULLION'] : []));
    const o = Lc.P([post.q[0][0], post.q[0][1], post.z]);
    const pts = post.q.map((q) => { const p = Lc.P([q[0], q[1], post.z]); return [p[0] - o[0], p[1] - o[1]]; });
    const solid = w.extrudeAt(w.profile(pts), w.axisFrame(o, [0, 0, 1], [1, 0, 0]), post.h);
    const area = Math.abs(polyArea(post.q));
    const look = post.m ? spec(post.m, aluD, false) : frame;
    w.styleItem(solid, look.style);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
    w.associateMaterial(id, look.mat);
    w.upsertPset(id, 'Pset_MemberCommon', [['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(post.h))], ['IsExternal', 'IFCBOOLEAN', true]]);
    w.upsertQto(id, 'Qto_MemberBaseQuantities', [['Length', 'length', post.h], ['CrossSectionArea', 'area', area], ['NetVolume', 'volume', area * post.h]]);
    made.push(id);
    posts++; postLength += post.h;
  }
  for (const r of spots) {
    const e = infill.find((x) => x.guid === r.entry.guid);
    made.push(writeInfill(w, c, e, r.rect, { lp, Lc, x, id: keep.get(e.guid) ?? null, frame, glassStyle }));
  }
  const rel = [...ids(w.api, w.mid, 'IFCRELAGGREGATES')].find((rid) => w.api.GetLine(w.mid, rid, false).RelatingObject?.value === c.id);
  if (rel !== undefined) { const l = w.touch(rel); l.RelatedObjects = made.map((k) => w.H(k)); w.write(l); }
  else if (made.length) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(c.id), made.map((k) => w.H(k)));
  const tt = { ...L.totals, ...paneTotals({ paneTypes, panes }, uncut, L.panels, taken, L.totals) }, Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v || 0))];
  w.upsertPset(c.id, 'Pset_CurtainWallCommon', [['IsExternal', 'IFCBOOLEAN', true]]);
  w.upsertQto(c.id, 'Qto_CurtainWallQuantities', [['Length', 'length', tt.uMax - tt.uMin], ['Height', 'length', tt.vMax - tt.vMin], ['Width', 'length', Math.max(thickest, L.mullions.length ? MD : 0)], ['GrossSideArea', 'area', tt.area], ['NetSideArea', 'area', tt.net]]);
  w.upsertPset(c.id, CURTAIN_PSET, [['Source', 'IFCLABEL', c.source === 'face' ? 'face' : 'line'], ['Host', 'IFCLABEL', c.host || '-'], ...frameRows(w, F),
    ['Outline', 'IFCTEXT', JSON.stringify(kept.outline.map((p) => [round(p[0], 3), round(p[1], 3)]))], ['GridU', 'IFCTEXT', linesText(kept.linesU) || '-'], ['GridV', 'IFCTEXT', linesText(kept.linesV) || '-'],
    Lm('SpacingU', c.spacingU), Lm('SpacingV', c.spacingV), ['Border', 'IFCBOOLEAN', !!c.border], Lm('MullionWidth', MW), Lm('MullionDepth', MD), Lm('PanelThickness', T),
    ...(Math.abs(c.bulge || 0) > 1e-9 ? [['Bulge', 'IFCREAL', round(c.bulge, 9)]] : []),
    ['Panels', 'IFCINTEGER', tt.panels], ['Mullions', 'IFCINTEGER', tt.mullions + posts], Lm('MullionLength', tt.mullionLength + postLength),
    ...(MATERIAL_KEYS.some(([k]) => mats[k]) || c.hadMat ? MATERIAL_KEYS.map(([k, name]) => [name, 'IFCLABEL', mats[k] || '-']) : []),
    ...(c.attachTop || c.hadAttach ? [['AttachTop', 'IFCLABEL', c.attachTop || '-'], ['CutKey', 'IFCTEXT', keyOf(top) || '-']] : []),
    ...(c.topProfile || c.hadTop ? [['TopProfile', 'IFCTEXT', c.topProfile ? JSON.stringify(c.topProfile) : '-']] : []),
    ...(infill.length || c.hadInfill ? [['Infill', 'IFCTEXT', JSON.stringify(infill)]] : []),
    ...(paneTypes.length || c.hadPaneTypes ? [['PaneTypes', 'IFCTEXT', JSON.stringify(paneTypes)]] : []),
    ...(panes.length || c.hadPanes ? [['Panes', 'IFCTEXT', JSON.stringify(panes)]] : []),
    ...(c.topLevel || c.hadTopLevel ? [['TopLevel', 'IFCIDENTIFIER', c.topLevel || '-']] : []),
    ...(c.topOffset || c.hadTopOffset ? [Lm('TopOffset', c.topOffset)] : []),
    ...(c.topLevel || c.hadBase ? [Lm('BaseOffset', baseOffsetOf(w, c))] : []),
    ...(c.cornerPost || c.hadCorner ? [['CornerPost', 'IFCBOOLEAN', !!c.cornerPost]] : []),
    ...(c.cornerSet?.some(Boolean) || c.hadCornerSet ? [['CornerSet', 'IFCTEXT', setText(c.cornerSet)]] : []),
    ...(c.corner || c.hadCornerKey ? [['CornerKey', 'IFCTEXT', cornerText(c.corner)]] : [])]);
  return L;
}

/** One door or window in its pane: made (with the entry's GlobalId), or the one there shaped again. */
function writeInfill(w, c, e, rect, { lp, Lc, x, id, frame }) {
  const door = e.kind === 'door', type = openingType(e.typeKey), W = rect.u1 - rect.u0, H = rect.v1 - rect.v0, F = c.frame;
  const name = w.L(openingTypeName(type));
  const place = w.make('IFCLOCALPLACEMENT', w.H(lp), w.H(w.axisFrame(Lc.P(fromPlane(F, rect.u0, rect.v0, 0)), [0, 0, 1], x)));
  const op = type.op?.[e.hand === 'b' ? 1 : 0];
  const gk = w.byGuid(e.guid);
  if (id === null) {
    if (gk !== null && gk !== undefined) e.guid = val(w.guid());   // a GlobalId the file uses for something else
    let mark = e.mark;
    const used = ids(w.api, w.mid, door ? 'IFCDOOR' : 'IFCWINDOW').some((k) => val(w.api.GetLine(w.mid, k, false)?.Tag) === mark);
    if (!mark || used) mark = nextMark(w, door);
    e.mark = mark;
    const tail = door ? (w.v4 ? [round(w.u(H)), round(w.u(W)), 'DOOR', op, null] : [round(w.u(H)), round(w.u(W))])
      : (w.v4 ? [round(w.u(H)), round(w.u(W)), 'WINDOW', type.part, null] : [round(w.u(H)), round(w.u(W))]);
    id = w.make(door ? 'IFCDOOR' : 'IFCWINDOW', e.guid, w.ownerHistory(), name, null, name, w.H(place), null, w.T('IFCIDENTIFIER', mark), ...tail);
    w.noteGuid(e.guid, id);
  } else {
    const l = w.touch(id), was = l.ObjectPlacement?.value;
    l.ObjectPlacement = w.H(place);
    l.Name = name; l.ObjectType = name;
    l.OverallWidth = round(w.u(W)); l.OverallHeight = round(w.u(H));
    if (door && w.v4) l.OperationType = op;
    if (!door && w.v4) l.PartitioningType = type.part;
    w.write(l);
    if (was) { const pl = w.api.GetLine(w.mid, was, false); w.touch(was); deleteLine(w.api, w.mid, was); if (pl?.RelativePlacement?.value) w.dropTree(pl.RelativePlacement.value); }
    e.mark = String(val(w.api.GetLine(w.mid, id, false).Tag) || e.mark || '');
  }
  const solids = infillSolids(e, W, H, Math.max(c.mullion.depth, c.panel.thickness, 50));
  const outer = solids.filter((q) => q.style === 'outer').map((q) => { const it = w.box(...q.box); w.styleItem(it, frame.style); return it; });
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [...outer, ...solidItems(w, solids.filter((q) => q.style !== 'outer'))])]);
  w.associateMaterial(id, frame.mat);
  const sill = Lc.P(fromPlane(F, rect.u0, rect.v0, 0))[2];
  w.upsertPset(id, door ? DOOR_PSET : WINDOW_PSET, [['TypeKey', 'IFCIDENTIFIER', e.typeKey], ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(W))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(H))],
    ['Sill', 'IFCLENGTHMEASURE', round(w.u(sill))], ['Hand', 'IFCLABEL', e.hand], ['Face', 'IFCLABEL', e.face], ['InCurtain', 'IFCIDENTIFIER', val(w.api.GetLine(w.mid, c.id, false).GlobalId)]]);
  w.upsertPset(id, door ? 'Pset_DoorCommon' : 'Pset_WindowCommon', [['Reference', 'IFCIDENTIFIER', openingTypeName(type)], ['IsExternal', 'IFCBOOLEAN', true]]);
  w.upsertQto(id, door ? 'Qto_DoorBaseQuantities' : 'Qto_WindowBaseQuantities', [['Width', 'length', W], ['Height', 'length', H], ['Area', 'area', W * H]]);
  return id;
}

/** A spec made whole: the grid from its spacings when no lines were given. */
function whole(spec) {
  const s = { ...CURTAIN_DEFAULTS, ...spec, mullion: { ...CURTAIN_DEFAULTS.mullion, ...(spec.mullion || {}) }, panel: { ...CURTAIN_DEFAULTS.panel, ...(spec.panel || {}) }, materials: cleanMats(spec.materials) };
  s.outline = (spec.outline || []).map((p) => [Number(p[0]), Number(p[1])]);
  if (s.outline.length >= 3 && polyArea(s.outline) < 0) s.outline.reverse();
  const us = s.outline.map((p) => p[0]), vs = s.outline.map((p) => p[1]);
  const on = s.mullions !== false;
  s.linesU = spec.linesU ? cleanLines(spec.linesU, Math.min(...us), Math.max(...us)) : linesAtSpacing(Math.min(...us), Math.max(...us), s.spacingU, on);
  s.linesV = spec.linesV ? cleanLines(spec.linesV, Math.min(...vs), Math.max(...vs)) : linesAtSpacing(Math.min(...vs), Math.max(...vs), s.spacingV, on);
  if (!on && spec.border === undefined) s.border = false;
  s.bulge = Number(spec.bulge) || 0;
  return s;
}
/** MW.271: a system made again, or a new one beside `like`, inside a running writer (line-elements.js). */
export function setCurtainIn(w, c) { writeCurtain(w, { ...c, corner: null }); return c.id; }   // MW.1675: the corner is worked out again after the step
export function copyCurtainIn(w, like, guid, { keepInfill = false } = {}) {
  const st = w.api.GetLine(w.mid, like.storey, false);
  const id = w.make('IFCCURTAINWALL', guid, w.ownerHistory(), w.L(tr('curtain.system')), null, null, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['NOTDEFINED'] : []));
  w.noteGuid(guid, id);
  w.contain(id, like.storey);
  // a copy's doors and windows are elements of their own: new GlobalIds and marks (keepInfill: the second half of a split moves them)
  const infill = keepInfill ? like.infill : (like.infill || []).map(({ mark, ...e }) => ({ ...e, guid: val(w.guid()) }));
  const like2 = { ...like, id, guid, infill, corner: null };
  if (like2.topLevel) { try { followTop(w, like2); } catch (e) { if (!e.key) throw e; like2.topLevel = ''; } }   // MW.1675: a copy that cannot follow keeps its height
  writeCurtain(w, like2);
  return id;
}
export function placeCurtain(spec) {
  const s0 = { ...spec };
  return op((w) => {
    const storey = w.byGuid(s0.storey);
    if (!storey) refuse('model.err.nolevel');
    const F = s0.frame && makeFrame(s0.frame.o, s0.frame.n, s0.frame.x);
    if (!F || (s0.outline || []).length < 3) refuse('model.err.cw.outline');
    const s = whole(s0);
    s.cornerPost = s0.cornerPost !== false;   // MW.1634: on for a new system
    s.corner = null;
    const st = w.api.GetLine(w.mid, storey, false), g = w.gid(s0.guid); s0.guid = g;
    const id = w.make('IFCCURTAINWALL', g, w.ownerHistory(), w.L(tr('curtain.system')), null, null, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, ...(w.v4 ? ['NOTDEFINED'] : []));
    w.noteGuid(g, id);
    w.contain(id, storey);
    s.hadBase = !!s0.baseOffset;
    writeCurtain(w, { ...s, id, storey, frame: F, bulge: s.bulge });
    return { id, ids: [id], made: new Map([[g, id]]), guid: g };
  });
}
/** MW.494: Attach top / Detach top on drawn systems (`roof` = a roof's GlobalId; '' detaches): ONE undo step. */
export function attachCurtainTop(guids, roof) {
  const list = [...guids], g = roof || '';
  return op((w) => {
    const all = readCurtains(w), mine = list.map((x) => all.find((c) => c.guid === x)).filter(Boolean);
    if (!mine.length) refuse('model.err.cw.gone');
    for (const c of mine) {
      if (g && c.source !== 'line') refuse('model.err.cw.attachface');
      if (g && ROOF && ROOF.under(w, g, c.storey, {}).kind !== 'roof') refuse('model.err.cw.attachroof');
      writeCurtain(w, { ...c, attachTop: g, hadAttach: c.hadAttach || !!g, ...(g ? { topLevel: '' } : {}) });
    }
    return { id: mine[0].id, ids: mine.map((c) => c.id) };
  });
}
const find = (w, guid) => { const c = readCurtains(w).find((x) => x.guid === guid); if (!c) refuse('model.err.cw.gone'); return c; };
/** MW.1408: set the typed top profile of a straight drawn system, or take it off (null = Reset, level at the typed Height): one undo step. */
export function setCurtainTopProfile(guid, line) {
  const next = line ? line.map(([s, z]) => [round(s, 3), round(z, 3)]) : null;
  return op((w) => {
    const c = find(w, guid);
    if (next) {
      const no = topEligible(c);
      if (no) refuse('model.err.cw.top.' + no);
      const b = boundsOf(c.outline), bad = topProblem(next, b.u1 - b.u0);
      if (bad) refuse(bad);
    }
    writeCurtain(w, { ...c, topProfile: next, hadTop: c.hadTop || !!next });
    return { id: c.id, ids: [c.id] };
  });
}
export function changeCurtain(guid, ch) {
  const c0 = { ...ch };
  return op((w) => {
    const c = find(w, guid), n = { ...c, ...c0, mullion: { ...c.mullion, ...(c0.mullion || {}) }, panel: { ...c.panel, ...(c0.panel || {}) }, materials: { ...c.materials, ...(c0.materials || {}) } };
    if (c0.frame) n.frame = makeFrame(c0.frame.o, c0.frame.n, c0.frame.x);
    if (Number.isFinite(c0.baseOffset)) {   // MW.1675: the base moves; a typed height keeps its size, a following top stays at its level
      if (followNo(c) === 'face') refuse('model.err.cw.topkeep');
      n.frame = { ...n.frame, o: [n.frame.o[0], n.frame.o[1], n.frame.o[2] + storeyZ(w, c.storey) + c0.baseOffset - baseZ(n)] };
      n.hadBase = true;
    }
    if (c0.topLevel) {
      if (followNo(n)) refuse('model.err.cw.topkeep');
      if (levelByGuid(w, c0.topLevel) === null) refuse('model.err.nolevel');
    } else if (c0.topLevel === '') n.hadTopLevel = c.hadTopLevel || !!c.topLevel;
    writeCurtain(w, n);
    return { id: c.id, ids: [c.id] };
  });
}
/** MW.1027: the material settings of several systems at once, ONE undo step (`mats` { mullion?, frame?, panel? }, '' = the default). */
export function curtainMaterials(guids, mats) {
  const list = [...guids], m = { ...mats };
  return op((w) => {
    const all = readCurtains(w), mine = list.map((x) => all.find((c) => c.guid === x)).filter(Boolean);
    if (!mine.length) refuse('model.err.cw.gone');
    for (const c of mine) writeCurtain(w, { ...c, materials: { ...c.materials, ...m }, hadMat: true });
    return { id: mine[0].id, ids: mine.map((c) => c.id) };
  });
}
export function moveCurtain(guid, d) {
  return op((w) => { const c = find(w, guid); writeCurtain(w, { ...c, frame: { ...c.frame, o: [c.frame.o[0] + d[0], c.frame.o[1] + d[1], c.frame.o[2] + (d[2] || 0)] } }); return { id: c.id, ids: [c.id] }; });
}
export function gridChange(guid, g) {
  const q = { ...g };
  return op((w) => {
    const c = find(w, guid), key = q.dir === 'v' ? 'linesV' : 'linesU', sp = q.dir === 'v' ? 'spacingV' : 'spacingU';
    const ax = c.outline.map((p) => p[q.dir === 'v' ? 1 : 0]), lo = Math.min(...ax), hi = q.dir === 'v' && profiled(c) ? topV(c) : Math.max(...ax);   // MW.1408: level lines may stand in the part a profile raised
    let lines = c[key];
    const n = { ...c };
    if (q.spacing !== undefined) { lines = linesAtSpacing(lo, hi, q.spacing, q.m !== false); n[sp] = q.spacing > 0 ? q.spacing : 0; }
    else {
      if (q.lines) lines = q.lines;
      else if (q.add !== undefined) lines = addLine(lines, q.add, q.m !== false);
      else if (q.move) { if (!lines[q.move[0]]) refuse('model.err.cw.line'); lines = moveLine(lines, q.move[0], q.move[1]); }
      else if (q.remove !== undefined) { if (!lines[q.remove]) refuse('model.err.cw.line'); lines = removeLine(lines, q.remove); }
      n[sp] = 0;   // set one by one now: no longer "every so much"
    }
    n[key] = cleanLines(lines, lo, hi);
    if (c.topLevel && q.dir === 'v' && q.spacing === undefined) n[key] = [...n[key], ...lines.filter((l) => l.at >= hi - 1).sort((a, b) => a.at - b.at)];   // MW.1675
    writeCurtain(w, n);
    return { id: c.id, ids: [c.id] };
  });
}
export function mullionChange(guid, m) {
  const q = { ...m };
  return op((w) => {
    const c = find(w, guid), n = { ...c, mullion: { ...c.mullion } };
    if (q.width > 0) n.mullion.width = q.width;
    if (q.depth > 0) n.mullion.depth = q.depth;
    if (q.on !== undefined) {
      const one = Number.isInteger(q.line) ? q.line : null;
      if (one !== null && q.dir !== 'border' && q.dir !== 'all' && !c[q.dir === 'v' ? 'linesV' : 'linesU'][one]) refuse('model.err.cw.line');
      if (q.dir === 'u' || q.dir === 'all') n.linesU = setMullions(c.linesU, q.on, q.dir === 'all' ? null : one);
      if (q.dir === 'v' || q.dir === 'all') n.linesV = setMullions(c.linesV, q.on, q.dir === 'all' ? null : one);
      if (q.dir === 'border' || q.dir === 'all') n.border = !!q.on;
    }
    writeCurtain(w, n);
    return { id: c.id, ids: [c.id] };
  });
}
const whyKey = (why) => 'model.err.cw.in.' + why;
/**
 * A door or a window in a pane, one undo step: { at, kind, typeKey, hand, face, frame } sets one in the pane that holds `at` (the
 * entry keeps the middle of that pane); { set: guid, typeKey, hand, face, frame } changes one; { remove: [u, v] | guid } takes it
 * out and the pane's glass comes back.
 */
export function curtainInfill(guid, spec) {
  const s = { ...spec };
  return op((w) => {
    const c = find(w, guid);
    let list = c.infill, added = s.newGuid || null;
    if (s.remove !== undefined) {
      const L = shapedLayout(c), pane = Array.isArray(s.remove) ? paneAt(L, s.remove) : null;
      const i = Array.isArray(s.remove) ? list.findIndex((e) => pane && paneAt(L, e.at) === pane) : list.findIndex((e) => e.guid === s.remove);
      if (i < 0) refuse(whyKey('gone'));
      list = list.filter((e, k) => k !== i);
    } else if (s.set !== undefined) {
      const e = list.find((x) => x.guid === s.set);
      if (!e) refuse(whyKey('gone'));
      list = list.map((x) => (x === e ? { ...e, ...Object.fromEntries(['typeKey', 'hand', 'face', 'frame'].filter((k) => s[k] !== undefined).map((k) => [k, s[k]])) } : x));
    } else {
      const bad = standing(c);
      if (bad) refuse(whyKey(bad));
      if (list.length >= INFILL_MAX) refuse(whyKey('many'));
      const L = shapedLayout(c);
      const pane = Array.isArray(s.at) && s.at.every(Number.isFinite) ? paneAt(L, s.at) : null;
      if (!pane) refuse(whyKey('nopane'));
      if (list.some((e) => paneAt(L, e.at) === pane)) refuse(whyKey('taken'));
      const b = rectOf(pane.cell);
      if (!b) refuse(whyKey('shape'));
      if (!added) added = s.newGuid = val(w.guid());   // a redo makes the same element again
      const e = cleanInfill([{ at: [round((b.u0 + b.u1) / 2, 3), round((b.v0 + b.v1) / 2, 3)], kind: s.kind, typeKey: s.typeKey, hand: s.hand, face: s.face, frame: s.frame ?? FRAME_DEFAULT, guid: added }])[0];
      if (!e) refuse(whyKey('gone'));
      const top = topOf(w, c, L), cut = top ? cutLayout(L, top, !!c.attachTop) : null;
      const r = placeInfill({ ...c, infill: [e] }, L, cut)[0];
      if (r.why) refuse(whyKey(r.why === 'roof' && !c.attachTop ? 'profile' : r.why));
      list = [...list, e];
    }
    writeCurtain(w, { ...c, infill: list, hadInfill: true });
    return { id: c.id, ids: [c.id], entry: added };
  });
}
/**
 * MW.1634: the system's pane types, one undo step: { add: { name, kind, thickness, material } } | { set: id, …changes } |
 * { remove: id } (only a type no pane uses; the two ready types stay).
 */
export function curtainPaneType(guid, spec) {
  const s = { ...spec };
  return op((w) => {
    const c = find(w, guid);
    let list = c.paneTypes, made = null;
    if (s.add) {
      if (list.length >= PANE_TYPES_MAX) refuse('model.err.cw.gone');
      made = 'p' + (list.reduce((n, t) => Math.max(n, Number(t.id.slice(1))), 0) + 1);
      const e = cleanPaneTypes([{ ...s.add, id: made }])[0];
      if (!e) refuse('model.err.cw.gone');
      list = [...list, e];
    } else if (s.set !== undefined) {
      const old = list.find((t) => t.id === s.set);
      if (!old) refuse('model.err.cw.gone');
      const e = cleanPaneTypes([{ ...old, ...Object.fromEntries(['name', 'kind', 'thickness', 'material'].filter((k) => s[k] !== undefined).map((k) => [k, s[k]])) }])[0];
      if (!e) refuse('model.err.cw.gone');
      list = list.map((t) => (t === old ? e : t));
    } else {
      if (!list.some((t) => t.id === s.remove)) refuse('model.err.cw.gone');
      // used = a pane of the system as it stands takes it (entries left over from removed grid lines do not count)
      if (c.totals.byType[s.remove]) refuse('model.err.cw.gone');
      list = list.filter((t) => t.id !== s.remove);
    }
    writeCurtain(w, { ...c, paneTypes: list, hadPaneTypes: true, panes: s.remove ? c.panes.filter((p) => p.type !== s.remove) : c.panes });
    return { id: c.id, ids: [c.id], type: made };
  });
}
/** The panes of a system as laid out (uncut), for a plan click that has to ask which of the panes above each other is meant. */
export function panesAtU(c, u) {
  const L = shapedLayout(c);
  if (L.error) return [];
  return L.panels.filter((p) => { const us = p.cell.map((q) => q[0]); return u >= Math.min(...us) - 1e-6 && u < Math.max(...us) + 1e-6; })
    .map((p) => { const vs = p.cell.map((q) => q[1]), us = p.cell.map((q) => q[0]); return { u: (Math.min(...us) + Math.max(...us)) / 2, v: (Math.min(...vs) + Math.max(...vs)) / 2, v0: Math.min(...vs), v1: Math.max(...vs), i: p.i }; })
    .filter((p, _, all) => p.i === all[0].i).sort((a, b) => a.v - b.v);
}
/** The type the pane holding `at` has now: a type id, 'empty', or '' for an ordinary pane / no pane. */
export function paneTypeAt(c, at) {
  const L = shapedLayout(c), p = L.error ? null : paneAt(L, at);
  return (p && c.panes.find((e) => paneAt(L, e.at) === p)?.type) || '';
}
/** MW.1634: give the pane that holds `at` a type ('glass' = the ordinary pane again; 'empty' = no pane): one undo step. */
export function curtainPane(guid, { at, type }) {
  const where = [at[0], at[1]];
  return op((w) => {
    const c = find(w, guid), L = shapedLayout(c);
    const p = where.every(Number.isFinite) ? paneAt(L, where) : null;
    if (!p) refuse('model.err.cw.in.nopane');
    if (type !== 'empty' && !allTypes(c.paneTypes).some((t) => t.id === type)) refuse('model.err.cw.gone');
    const rest = c.panes.filter((e) => paneAt(L, e.at) !== p);
    const b = { u: p.cell.map((q) => q[0]), v: p.cell.map((q) => q[1]) };
    const mid = [round((Math.min(...b.u) + Math.max(...b.u)) / 2, 3), round((Math.min(...b.v) + Math.max(...b.v)) / 2, 3)];
    // a cut pane's middle may lie outside it: then keep the place clicked
    const panes = type === 'glass' ? rest : [...rest, { at: paneAt(L, mid) === p ? mid : where, type }];
    writeCurtain(w, { ...c, panes, hadPanes: true });
    return { id: c.id, ids: [c.id] };
  });
}
/** MW.1634: what the corner plan needs of every system, read from the sets only (MW.1675: with the corner settings). */
function cornerSystems(w) {
  let list = [];
  try { list = [...ids(w.api, w.mid, 'IFCCURTAINWALL')]; } catch (e) { return { sys: [], any: false }; }
  if (!list.length) return { sys: [], any: false };
  const so = w.storeyOf(), sys = [];
  let any = false;
  for (const id of list) {
    const ps = w.readPset(id, CURTAIN_PSET), F = ps && frameFrom(w, ps);
    if (!F) continue;
    const ticked = ps.CornerPost === true || String(ps.CornerPost) === 'true', have = cleanCorner(ps.CornerKey);
    any = any || ticked || !!have;
    let o = [];
    try { o = JSON.parse(String(ps.Outline || '[]')); } catch (e) { o = []; }
    if (!Array.isArray(o) || o.length < 3) continue;
    const us = o.map((p) => Number(p[0])), vs = o.map((p) => Number(p[1]));
    const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const bulge = Number(ps.Bulge) || 0;
    // upright and drawn along a line: it counts where three ends meet, whether or not it takes a post itself
    const upright = ps.Source !== 'face' && F.y[2] > 0.999 && Math.abs(F.x[2]) < 0.01 && !bulge;
    if (!upright) { if (have) sys.push({ id, have, upright: false, ends: [] }); continue; }
    const rect = o.length === 4 && o.every((p) => [u0, u1].some((u) => Math.abs(p[0] - u) < 0.5) && [v0, v1].some((v) => Math.abs(p[1] - v) < 0.5));
    const eligible = rect && !(ps.TopProfile && ps.TopProfile !== '-') && !(ps.AttachTop && ps.AttachTop !== '-');
    const a = fromPlane(F, u0, v0), b = fromPlane(F, u1, v0);
    const depth = Math.max((Number(ps.MullionDepth) || 0) * w.unitMm, (Number(ps.PanelThickness) || 0) * w.unitMm, 1);
    sys.push({ id, have, upright: true, storey: so.get(id) ?? null, eligible, ticked, depth, ends: [[a[0], a[1]], [b[0], b[1]]], base: a[2], height: v1 - v0, n: [F.n[0], F.n[1]], set: cleanSet(ps.CornerSet) });
  }
  return { sys, any };
}
/**
 * MW.1634: the corner posts brought up to date (model-ops.js op(), after every change, inside the same step). Reads only the sets,
 * and makes a system again only where its CornerKey (the setbacks and posts it was made with) would change. `strict` (the corner's own
 * card): a system that cannot be made refuses the whole step.
 */
export function syncCurtainCorners(w, strict = false) {
  const { sys, any } = cornerSystems(w);
  if (!any) return 0;
  const plan = cornerPlan(sys.filter((s) => s.upright));
  const key = (p) => cornerText(p && (p.p.length || p.e.some((x) => x !== null)) ? p : null);
  const wrong = sys.filter((s) => key(plan.get(s.id)) !== cornerText(s.have));
  if (!wrong.length) return 0;
  const all = new Map(readCurtains(w).map((c) => [c.id, c]));
  let n = 0;
  for (const s of wrong) {
    const c = all.get(s.id), p = plan.get(s.id);
    if (!c) continue;
    try { writeCurtain(w, { ...c, corner: p && (p.p.length || p.e.some((x) => x !== null)) ? { e: p.e, p: p.p } : null }); n++; } catch (e) { if (!e.key || strict) throw e; }
  }
  return n;
}
/**
 * MW.1675: the corners as they stand, for Properties: Map(system id → [start corner | null, end corner | null]), a corner being
 * { owner, ownerEnd, other, otherEnd, angle, set } (system ids).
 */
export function curtainCorners(w) {
  const plan = cornerPlan(cornerSystems(w).sys.filter((s) => s.upright));
  return new Map([...plan].map(([id, p]) => [id, p.c]));
}
/**
 * MW.1675: change the corner at one end of a system ({ kind, section, width, depth, material, joint }: only what changes), one undo
 * step. The settings are kept by the system that owns the corner. Refused, nothing changed: a size that does not fit the angle, and
 * No mullion where a pane that would be cut holds a door or a window.
 */
export function curtainCorner(guid, end, patch) {
  const q = { ...patch };
  return op((w) => {
    const c = find(w, guid), at = curtainCorners(w).get(c.id)?.[end];
    if (!at) refuse('model.err.cw.gone');
    const all = readCurtains(w), owner = all.find((x) => x.id === at.owner), other = all.find((x) => x.id === at.other);
    const next = cleanSetting({ ...at.set, ...q });
    const put = (x, i, v) => { const set = [...x.cornerSet]; set[i] = v; return set; };
    const mine = put(owner, at.ownerEnd, isDefaultSetting(next) ? null : next);
    // written to the sets first, without rebuilding: the sync below makes both again from the plan these settings give
    const write = (x, set) => w.upsertPset(x.id, CURTAIN_PSET, [['CornerSet', 'IFCTEXT', setText(set)]]);
    write(owner, mine);
    if (other.cornerSet[at.otherEnd]) write(other, put(other, at.otherEnd, null));
    const after = cornerPlan(cornerSystems(w).sys.filter((s) => s.upright));
    if (after.get(owner.id)?.c[at.ownerEnd]?.bad) refuse('model.err.cw.cornersize');
    if (next.kind === 'none') {
      for (const x of [owner, other]) {
        const L = shapedLayout({ ...x, ends: after.get(x.id)?.e });
        const held = x.placed.find((r) => r.id !== null && L.panels.some((pane) => pane.mit && paneAt(L, r.entry.at) === pane));
        if (held) throw Object.assign(new Error('model.err.cw.cornerdoor'), { key: 'model.err.cw.cornerdoor', fill: { what: held.entry.mark || held.entry.kind } });
      }
    }
    syncCurtainCorners(w, true);
    return { id: owner.id, ids: [owner.id, other.id] };
  });
}
/** Delete: systems, and doors or windows of systems that stay (their entry goes, the glass comes back), in ONE undo step. */
export function removeCurtainItems(systems, entries) {
  const gone = [...systems], list = new Set(entries);
  return op((w) => {
    const all = readCurtains(w);
    const whole = all.filter((c) => gone.includes(c.guid)).flatMap((c) => [c.id, ...c.parts]);
    if (whole.length) w.dropProduct(whole);
    for (const c of readCurtains(w)) if (c.infill.some((e) => list.has(e.guid))) writeCurtain(w, { ...c, infill: c.infill.filter((e) => !list.has(e.guid)) });
    return { id: null, ids: [] };
  });
}
export function removeCurtains(guids) {
  return op((w) => {
    const list = readCurtains(w).filter((c) => guids.includes(c.guid)).flatMap((c) => [c.id, ...c.parts]);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

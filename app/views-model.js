/* SPDX-License-Identifier: Apache-2.0 */
import { sunFrame } from './sun-shadows-study.js';   // MW.320
import { cleanRegions, parseRegions, serializeRegions, regionProblem } from './plan-regions.js';   // MW.685
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { cleanStairSettings, STAIR_SETTINGS } from './stair-plan-graphics.js';   // MW.81: how stairs are drawn in the view
/**
 * views-model.js — views the BIM way (0.6 DF.19, session `bim-draw`): each plan's view range and what it shows, view templates
 * that carry those settings, and sheets you arrange yourself. No DOM: bin/test-bimcraft.mjs --draw06 runs it in Node.
 * Kept in the IFC as property sets other programs ignore (one undo step per change):
 *   on each level  CadCraft_PlanView  Cut, Top, Bottom, Depth (mm above the level; Top 0 = the level's height), HiddenClasses
 *                                     ("IfcFurniture,IfcSpace"), HiddenElements (GlobalIds), Template (a template's name or '');
 *                                     0.6 DC.117 (bim-views_PART_2): Scale (1:n the plan prints and goes onto sheets at, 0 = fit),
 *                                     CropX0 CropY0 CropX1 CropY1 (the crop region in the level's plan; all 0 = none),
 *                                     Underlay (another level's GlobalId drawn light under this one, '' = none)
 *   on each level  CadCraft_CeilingPlan  0.6 DC.117: the level's reflected ceiling plan — Cut (default 2300), Top (0 = the level's
 *                                     height), Scale, CropX0…CropY1, HiddenClasses, HiddenElements, Underlay; no template
 *   on the project CadCraft_ViewTemplates  one IfcText per template, named by it: JSON { cut, top, bottom, depth, hidden, scale }
 *                  CadCraft_Sheets         one IfcText per sheet ("sheet-<n>"): JSON { number, title, paper, views: [{ kind
 *                                          'plan' | 'elevation' | 'section' | 'schedule', ref (a level's GlobalId, 'north'…,
 *                                          a section line's GlobalId, a schedule kind), x, y (the view's middle, sheet mm),
 *                                          ratio (1:ratio, 0 = the largest standard scale that fits a third of the sheet) }] }
 *                                          (0.6 DC.117: kind 'rcp' = a ceiling plan, 'callout' = a callout, ref its id)
 *   on the project CadCraft_CalloutViews   0.6 DC.117 (c): one IfcText per callout ("callout-<n>"): JSON { name, parent (a view key:
 *                                          'plan:<level GlobalId>' | 'rcp:<level GlobalId>' | 'callout:<id>' | MW.1486 'section:<GlobalId>' | 'elevation:<side>'), crop [x0, y0, x1, y1]
 *                                          (mm in the root level's plan), scale (1:n, 0 = fit) }. A callout draws its parent's
 *                                          view (range, what it shows, floor or ceiling plan) cropped to its rectangle at its own
 *                                          scale; a parent gone (its level deleted) leaves it listed as missing until deleted.
 *   readCallouts(w) → [{ id, name, parent, crop, scale }]   parseViewKey(k) → { kind, ref } | null
 *   calloutRoot(callouts, id, levelGuids) → { kind, level, chain } | null (missing)   calloutsInside(callouts, id) → [ids]
 *   saveCallout({ id?, name, parent, crop, scale }) → op ({ callout })   deleteCallout(id) → op (with the callouts inside it and
 *       the drafting drawn in them: drafting.js)   Errors model.err.co.name, model.err.co.parent, model.err.co.gone
 *
 *   RANGE_DEFAULTS { cut 1200, top 0, bottom 0, depth 50 }
 *   readPlanViews(w, kind = 'plan' | 'rcp') → Map(level id → view)   readTemplates(w) → [template]   readSheets(w) → [sheet]
 *   effectiveView(view, templates, levelHeight) → { cut, top, bottom, depth, scale, crop, underlay, hiddenClasses: Set, hiddenGuids:
 *       Set, template }   a view with a template takes the template's range, scale and categories; its own hidden elements, crop
 *       ([x0, y0, x1, y1] plan mm | null) and underlay stay its own
 *   ops: setPlanView(levelGuid, { cut, top, bottom, depth, hiddenClasses, hiddenGuids, template, scale, crop, underlay }, kind) ·
 *       saveTemplate({ name, cut, top, bottom, depth, hidden, scale }, oldName?) · deleteTemplate(name) (views using it keep its settings as their own) · saveSheet(sheet)
 *       → op ({ id } = the sheet's id) · deleteSheet(id)
 *   ceilingGrid(poly, holes, pattern) → [x1, y1, x2, y2, …]   0.6 DC.117: a ceiling pattern's grid (model-slabs.js CEILING_PATTERNS)
 *       clipped to the ceiling's outline (minus its holes), a tile centred on the outline's box
 *   underlaySegments(scene, T) → [x1, y1, x2, y2, …]   0.6 DC.117: another level's plan scene (walls' outline, cut elements, door /
 *       window symbols) as plain segments, moved by T (4×4, that level's plan → this level's plan)
 *   Errors: model.err.vr.order (bottom ≤ cut ≤ top), model.err.vr.name, model.err.vr.template, model.err.sheet.none,
 *       model.err.vr.crop (a crop under 100 mm a side), model.err.vr.underlay (not another level), model.err.vr.scale
 */
import { op } from './model-ops.js';
import { cleanPhaseView } from './phase-scene.js';   // 0.14 MW.548
import { cleanCrop, cleanType, MAX_TYPES } from './viewport-types.js';   // MW.1529: a placed view's crop and viewport type
import { sheetOrder, cleanSheetOrder, ORDER_ROW } from './sheet-order.js';   // MW.269: the project's sheet order
import { cleanTurn, northOfAngle, northAngle, normDeg } from './plan-turn.js';   // MW.246: a view turned on the page
import { cleanPositions, MAX_POSITIONS } from './sheet-positions.js';   // MW.298: saved places for the views on a sheet
import { cleanSheetNotes } from './sheet-notes.js';   // 0.10 BK.157
import { cleanClouds, cleanCloudShow, cleanMarks } from './sheet-marks.js';   // MW.318: revision clouds and sheet marks
import { cleanSet, cleanPlaced, cleanSymbolPlace, cleanLegendFit, MAX_SETS, cleanCalcSet, cleanCalcPlaced, MAX_CALC_SETS } from './sheet-own-notes.js';   // MW.222: note sets of your own
import { readLevels } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { dropViewsIn } from './view-folders.js';   // MW.75
import { dropDetailViewsIn } from './detail-view.js';   // FX.854
import { removeDraftingInViews } from './drafting.js';   // 0.6 DC.117 (d): a callout deleted takes its drafting with it
import { setHandIn } from './pens.js';
import { parseDisplay, serializeDisplay, templateDisplay, cleanDisplay } from './view-display.js';   // MW.486
import { normHand } from './hand-lines.js';   // MW.69: a template can set the view's line style
import { copyFiltersIn, setFiltersIn, tplKey, readViewFilters } from './view-filters.js';   // MW.876: a plan template carries filters
import { followedAll, sets, KIND_PSET } from './kind-template-store.js';   // MW.289: ceiling plans follow a template of their own kind

export const PLANVIEW_PSET = 'CadCraft_PlanView', TEMPLATES_PSET = 'CadCraft_ViewTemplates', SHEETS_PSET = 'CadCraft_Sheets';
export const RANGE_DEFAULTS = { cut: 1200, top: 0, bottom: 0, depth: 50, scale: 0, detail: 'coarse', stairs: STAIR_SETTINGS };
export const CEILINGPLAN_PSET = 'CadCraft_CeilingPlan';
export const RCP_DEFAULTS = { cut: 2300, top: 0, bottom: 0, depth: 0, scale: 0, detail: 'coarse' };   // 0.6 DC.117: looks up from 2300 mm (about 7'-6")
const PSET_OF = { plan: PLANVIEW_PSET, rcp: CEILINGPLAN_PSET };
export const SHEET_KINDS = ['plan', 'rcp', 'callout', 'drafting', 'elevation', 'section', 'schedule', 'view3d', 'unrolled', 'site', 'roofplan', 'buildup'];   // MW.1507: the last three   // 0.14 MW.353: view3d = a saved 3D view by name, with its box w × h in mm; an older reader skips it
export const CALLOUTS_PSET = 'CadCraft_CalloutViews';   // 0.6 DC.117 (c)
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
const fin = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const scaleOf = (x) => Math.max(0, Math.min(10000, Math.round(fin(x, 0))));
/** A crop region from its four numbers (mm): ordered, or null when there is none (all 0) or it is not a real rectangle. */
export function cropOf(c) {
  if (!Array.isArray(c) || c.length !== 4 || !c.every((v) => Number.isFinite(Number(v)))) return null;
  const [a, b, d, e] = c.map(Number);
  if (!a && !b && !d && !e) return null;
  const r = [Math.min(a, d), Math.min(b, e), Math.max(a, d), Math.max(b, e)];
  return r[2] - r[0] >= 100 && r[3] - r[1] >= 100 ? r : null;
}
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

/** MW.81: a view's stairs setting from its property set; a file from before the build has none and reads as the start value (by scale). */
const flag = (v, d) => (v === undefined || v === null || v === '' ? d : v === true || /^(\.?T\.?|true)$/i.test(String(v)));
function readStairSettings(ps) {
  return cleanStairSettings({ detail: ps.StairDetail, text: flag(ps.StairText, false), numbers: ps.StairNumbers, breakLine: flag(ps.StairBreak, true), above: flag(ps.StairAbove, true) });
}
const stairRows = (st) => { const c = cleanStairSettings(st); return [['StairDetail', 'IFCLABEL', c.detail], ['StairText', 'IFCBOOLEAN', c.text], ['StairNumbers', 'IFCLABEL', c.numbers], ['StairBreak', 'IFCBOOLEAN', c.breakLine], ['StairAbove', 'IFCBOOLEAN', c.above]]; };
/** MW.246: the turn's rows (TurnBy '' as modeled | north | angle | wall; Turn in degrees, counter-clockwise on the page). */
const turnRows = (v) => { const c = cleanTurn(v); return [['TurnBy', 'IFCLABEL', c.turnBy], ['Turn', 'IFCREAL', c.turnDeg]]; };
/** MW.286: { set: option } from the view's JSON text; anything else is no choice. */
const parseChoice = (v) => { try { const o = JSON.parse(String(v || '')); return o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k, x]) => typeof x === 'string' && k).slice(0, 50)) : {}; } catch (e) { return {}; } };
export function readPlanViews(w, kind = 'plan') {
  const out = new Map(), D = kind === 'rcp' ? RCP_DEFAULTS : RANGE_DEFAULTS;
  for (const l of readLevels(w)) {
    const ps = w.readPset(l.id, PSET_OF[kind] || PLANVIEW_PSET);
    if (!ps) continue;
    out.set(l.id, {
      level: l.guid, kind, cut: fin(ps.Cut, D.cut / w.unitMm) * w.unitMm, top: fin(ps.Top, 0) * w.unitMm, bottom: fin(ps.Bottom, 0) * w.unitMm, depth: fin(ps.Depth, D.depth / w.unitMm) * w.unitMm,
      hiddenClasses: list(ps.HiddenClasses), hiddenGuids: list(ps.HiddenElements), template: String(ps.Template || ''),
      detail: PLAN_DETAILS.includes(ps.Detail) ? ps.Detail : 'coarse', scale: scaleOf(ps.Scale), crop: cropOf([ps.CropX0, ps.CropY0, ps.CropX1, ps.CropY1].map((v) => fin(v, 0) * w.unitMm)), underlay: String(ps.Underlay || ''),
      stairs: readStairSettings(ps), display: parseDisplay(ps.Display),   // MW.486
      designChoice: parseChoice(ps.DesignOptions),   // MW.286: a set's option this view shows (default: the primary)
      ...cleanTurn({ turnBy: String(ps.TurnBy || ''), turnDeg: fin(ps.Turn, 0) }),   // MW.246: a file from before has neither: as modeled
      regions: parseRegions(ps.Regions),   // MW.685: plan regions, their outlines and heights in mm
      ...(ps.SheetRef === 'off' ? { noSheetRef: true } : {}),   // MW.1269: callout tags of this view do not name the sheet; no row = they do
    });
  }
  if (kind === 'rcp') {   // MW.289: a ceiling plan that follows a template is listed with it, whether or not it has settings of its own
    const by = followedAll(w);
    if (by.size) for (const l of readLevels(w)) {
      const t = by.get('rcp:' + l.guid);
      if (t) out.set(l.id, { ...(out.get(l.id) || { level: l.guid, kind, ...RCP_DEFAULTS, hiddenClasses: [], hiddenGuids: [], template: '', crop: null, underlay: '' }), follow: t });
    }
  }
  return out;
}
/**
 * MW.246: the project's true north (IfcGeometricRepresentationContext.TrueNorth, in the file's world axes).
 * → { north: [x, y] unit, set } — set false when the file says nothing but "up the model's Y axis" and has no place on the earth.
 * placed: the caller's word that the model is georeferenced (then 0° is a real answer).
 */
export function readTrueNorth(w, placed = false) {
  for (const id of ids(w.api, w.mid, 'IFCGEOMETRICREPRESENTATIONCONTEXT')) {
    const r = w.api.GetLine(w.mid, id, true)?.TrueNorth?.DirectionRatios?.map((x) => Number(val(x)));
    const l = r && r.length >= 2 ? Math.hypot(r[0], r[1]) : 0;
    if (l > 1e-9) { const north = [r[0] / l, r[1] / l]; return { north, set: placed || Math.abs(northAngle(north)) > 1e-7 }; }
  }
  return { north: [0, 1], set: false };
}
/** MW.246: set true north: degrees counter-clockwise from the model's +Y (the sun, energy figures and exports read the same line). */
export function setTrueNorth(deg) {
  return op((w) => {
    if (!Number.isFinite(Number(deg))) refuse('model.err.vr.turn');
    const ctx = ids(w.api, w.mid, 'IFCGEOMETRICREPRESENTATIONCONTEXT');
    if (!ctx.length) refuse('model.err.vr.turn');
    const n = northOfAngle(Number(deg));
    for (const id of ctx) { const c = w.touch(id); c.TrueNorth = w.H(w.dir(n[0], n[1])); w.write(c); }
    return { id: project(w), ids: [] };
  });
}
/** MW.697: a floor plan template's record (untrusted, the file's or a standards file's) held to what a template may carry. */
export function cleanPlanTemplate(name, t) {
  return { name, cut: fin(t.cut, RANGE_DEFAULTS.cut), top: fin(t.top, 0), bottom: fin(t.bottom, 0), depth: fin(t.depth, RANGE_DEFAULTS.depth), hidden: Array.isArray(t.hidden) ? t.hidden.filter((c) => /^Ifc\w+$/.test(c)) : [], scale: scaleOf(t.scale), detail: PLAN_DETAILS.includes(t.detail) ? t.detail : 'coarse', stairs: cleanStairSettings(t.stairs), display: templateDisplay(cleanDisplay(t.display)), ...cleanTurn(t), ...phaseOf(t), ...(normHand(t.hand) ? { hand: normHand(t.hand) } : {}), ...(t.noSheetRef === true ? { noSheetRef: true } : {}) };
}
export function readTemplates(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, TEMPLATES_PSET), out = [];
  for (const [name, v] of Object.entries(ps || {})) {
    const t = json(v);
    if (!t) continue;
    out.push(cleanPlanTemplate(name, t));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** 0.9 D8.15: a placed view's scale ratio — any number (1:2.5, 1:64), 0 = the view's own / the one that fits. */
/** 0.14 MW.548: a placed view's phase view (Everything is not written, so an older reader sees the view it always did) and its Other phases pale switch; read data is untrusted: an unknown phase is Everything. */
const phaseOf = (x) => { const m = cleanPhaseView(x?.phase); return { ...(m !== 'all' ? { phase: m } : {}), ...(x?.pale === true && m !== 'all' ? { pale: true } : {}) }; };
const sunOf = (x) => ({ ...(sunFrame(x?.sun) ? { sun: String(x.sun) } : {}), ...(/^(project|sun-\d{1,6})$/.test(String(x?.sunId || '')) ? { sunId: String(x.sunId) } : {}) });   // MW.320; MW.1411: the named sun a placed view keeps
const ratioOf = (v) => { const r = fin(v, 0); return r > 0 ? Math.min(100000, Math.round(r * 1000) / 1000) : 0; };
/** MW.222: a sheet's own notes, symbol legend and keynote wrap: only what the file holds, so an older sheet reads as it did. */
const sheetExtras = (s) => {
  const own = cleanPlaced(s.ownNotes), sym = cleanSymbolPlace(s.symbolLegend), fit = cleanLegendFit(s.legendFit), calc = cleanCalcPlaced(s.calcBlocks);
  const clouds = cleanClouds(s.clouds), marks = cleanMarks(s.marks);   // MW.318
  return { ...(own.length ? { ownNotes: own } : {}), ...(calc.length ? { calcBlocks: calc } : {}), ...(sym ? { symbolLegend: sym } : {}), ...(fit ? { legendFit: fit } : {}), ...(clouds.length ? { clouds } : {}), ...(clouds.length && s.cloudShow && cleanCloudShow(s.cloudShow) !== 'current' ? { cloudShow: cleanCloudShow(s.cloudShow) } : {}), ...(marks.length ? { marks } : {}) };
};
export const NOTESETS_PSET = 'CadCraft_NoteSets';
/** MW.222: the project's note sets (one IfcText per set "notes-<n>": JSON { name, text }). */
export function readNoteSets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, NOTESETS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const s = json(v);
    if (s && /^notes-\d{1,4}$/.test(id)) out.push(cleanSet({ ...s, id }));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true })).slice(0, MAX_SETS);
}
/** Make or change a note set → op whose result has { noteSet: id }. */
export function saveNoteSet(set) {
  const S = cleanSet(set);
  return op((w) => ({ id: project(w), ids: [], noteSet: writeNoteSet(w, { ...S, privateTo: set?.privateTo }) }));   // MW.1639: undefined keeps the mark, '' takes it off
}
/** MW.1507: saveNoteSet's write, for an op that does more. → the set's id */
export function writeNoteSet(w, raw) {
    const S = cleanSet(raw);
    let fixed = S.id;
    if (!S.name) refuse('model.err.ns.name');
    const have = readNoteSets(w);
    const was = have.find((x) => x.id === fixed);
    if (!was) {
      if (have.length >= MAX_SETS) refuse('model.err.ns.many');
      if (!fixed) { let n = 1; while (have.some((x) => x.id === 'notes-' + n)) n++; fixed = 'notes-' + n; }
    }
    const pj = project(w);
    const party = raw?.privateTo === undefined ? was?.privateTo : S.privateTo;
    // MW.1639: a private set takes a number from 5000 up, drawn at random: a session never shows it to the others, so their new sets must not take its number
    const old = fixed;
    if (party && Number(fixed.slice(6)) < 5000) {
      do fixed = 'notes-' + (5000 + Math.floor(Math.random() * 5000)); while (have.some((x) => x.id === fixed));
    }
    w.upsertPset(pj, NOTESETS_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ name: S.name, text: S.text, ...(party ? { privateTo: party } : {}) })]]);
    if (was && old !== fixed) {   // the sheets that show it follow, and the old entry goes empty
      const rows = [];
      for (const [sid, v] of Object.entries(w.readPset(pj, SHEETS_PSET) || {})) {
        const s = json(v);
        if (!s?.ownNotes?.some((p) => p.set === old)) continue;
        s.ownNotes = s.ownNotes.map((p) => (p.set === old ? { ...p, set: fixed } : p));
        rows.push([sid, 'IFCTEXT', JSON.stringify(s)]);
      }
      if (rows.length) w.upsertPset(pj, SHEETS_PSET, rows);
      w.upsertPset(pj, NOTESETS_PSET, [[old, 'IFCTEXT', '']]);
    }
    return fixed;
}
export const CALCSETS_PSET = 'CadCraft_CalcSets';
/** MW.565: the project's calculation sets (one IfcText per set "calc-<n>": JSON { name, text }); a key an older version leaves out. */
export function readCalcSets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, CALCSETS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const s = json(v);
    if (s && /^calc-\d{1,4}$/.test(id)) out.push(cleanCalcSet({ ...s, id }));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true })).slice(0, MAX_CALC_SETS);
}
/** Make or change a calculation set → op whose result has { calcSet: id }. */
export function saveCalcSet(set) {
  const S = cleanCalcSet(set);
  let fixed = S.id;
  return op((w) => {
    if (!S.name) refuse('model.err.cs.name');
    const have = readCalcSets(w);
    if (!have.some((x) => x.id === fixed)) {
      if (have.length >= MAX_CALC_SETS) refuse('model.err.cs.many');
      if (!fixed) { let n = 1; while (have.some((x) => x.id === 'calc-' + n)) n++; fixed = 'calc-' + n; }
    }
    const pj = project(w);
    w.upsertPset(pj, CALCSETS_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ name: S.name, text: S.text })]]);
    return { id: pj, ids: [], calcSet: fixed };
  });
}
/** Delete a calculation set and take it off every sheet that shows it, in one step. */
export function deleteCalcSet(id) {
  return op((w) => {
    if (!readCalcSets(w).some((x) => x.id === id)) refuse('model.err.cs.gone');
    const pj = project(w), ps = w.readPset(pj, SHEETS_PSET) || {}, rows = [];
    for (const [sid, v] of Object.entries(ps)) {
      const s = json(v);
      if (!s?.calcBlocks?.some((p) => p.set === id)) continue;
      s.calcBlocks = s.calcBlocks.filter((p) => p.set !== id);
      if (!s.calcBlocks.length) delete s.calcBlocks;
      rows.push([sid, 'IFCTEXT', JSON.stringify(s)]);
    }
    if (rows.length) w.upsertPset(pj, SHEETS_PSET, rows);
    w.upsertPset(pj, CALCSETS_PSET, [[id, 'IFCTEXT', '']]);
    return { id: pj, ids: [], };
  });
}
/** Delete a note set and take it off every sheet that shows it, in one step. */
export function deleteNoteSet(id) {
  return op((w) => {
    if (!readNoteSets(w).some((x) => x.id === id)) refuse('model.err.ns.gone');
    const pj = project(w), ps = w.readPset(pj, SHEETS_PSET) || {}, rows = [];
    for (const [sid, v] of Object.entries(ps)) {
      const s = json(v);
      if (!s?.ownNotes?.some((p) => p.set === id)) continue;
      s.ownNotes = s.ownNotes.filter((p) => p.set !== id);
      if (!s.ownNotes.length) delete s.ownNotes;
      rows.push([sid, 'IFCTEXT', JSON.stringify(s)]);
    }
    if (rows.length) w.upsertPset(pj, SHEETS_PSET, rows);
    w.upsertPset(pj, NOTESETS_PSET, [[id, 'IFCTEXT', '']]);
    return { id: pj, ids: [] };
  });
}
/** MW.1529: a placement's crop (views with a scale only) and the name of its viewport type. */
const viewportOf = (x) => { const c = x.kind === 'schedule' || x.kind === 'view3d' ? null : cleanCrop(x.crop), ty = String(x.type || '').trim().slice(0, 60); return { ...(c ? { crop: c } : {}), ...(ty ? { type: ty } : {}) }; };
export const VPTYPES_PSET = 'CadCraft_ViewportTypes';
/** MW.1529: the project's own viewport types (the built-in ones are in viewport-types.js). */
export function readViewportTypes(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, VPTYPES_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) { const c = /^type-\d+$/.test(id) ? cleanType(json(v)) : null; if (c && !out.some((x) => x.name === c.name)) out.push({ id, ...c }); }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
/** Add a type, or change the one now called `oldName` (a new name moves every placed view using it). One undo step. */
export function saveViewportType(type, oldName = null) {
  return op((w) => {
    const c = cleanType(type), have = readViewportTypes(w), old = oldName ? have.find((x) => x.name === oldName) : null;
    if (!c) refuse('model.err.vp.name');
    if (have.some((x) => x !== old && x.name.toLowerCase() === c.name.toLowerCase())) refuse('model.err.vp.name');
    if (!old && have.length >= MAX_TYPES) refuse('model.err.vp.full');
    let n = 1; while (have.some((x) => x.id === 'type-' + n)) n++;
    const pj = project(w);
    w.upsertPset(pj, VPTYPES_PSET, [[old ? old.id : 'type-' + n, 'IFCTEXT', JSON.stringify(c)]]);
    if (old && old.name !== c.name) for (const s of readSheets(w)) if (s.views.some((v) => v.type === old.name)) writeSheet(w, { ...s, views: s.views.map((v) => (v.type === old.name ? { ...v, type: c.name } : v)) });
    return { id: pj, ids: [] };
  });
}
export function deleteViewportType(name) {
  return op((w) => {
    const old = readViewportTypes(w).find((x) => x.name === name), pj = project(w);
    if (!old) refuse('model.err.vp.gone');
    if (readSheets(w).some((s) => s.views.some((v) => v.type === name))) refuse('model.err.vp.used');
    w.upsertPset(pj, VPTYPES_PSET, [[old.id, 'IFCTEXT', '']]);
    return { id: pj, ids: [] };
  });
}
/** 0.14 MW.353: a placed 3D view's box, mm; other kinds have none. */
const boxOf = (x) => (x.kind === 'view3d' ? { w: round(Math.min(2000, Math.max(20, fin(x.w, 160))), 2), h: round(Math.min(2000, Math.max(20, fin(x.h, 110))), 2), ...(x.draw === 'lines' ? { draw: 'lines' } : {}) } : {});   // MW.1631: draw = a line drawing instead of the picture (an older build shows the picture)
export function readSheets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SHEETS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const s = json(v);
    if (!s || !/^sheet-\d+$/.test(id)) continue;
    out.push({ id, number: String(s.number || '').slice(0, 20), title: String(s.title || '').slice(0, 120), paper: String(s.paper || ''),
      views: (Array.isArray(s.views) ? s.views : []).filter((x) => SHEET_KINDS.includes(x.kind) && typeof x.ref === 'string').map((x) => ({ kind: x.kind, ref: x.ref.slice(0, x.kind === 'view3d' ? 80 : 64), x: fin(x.x, 0), y: fin(x.y, 0), ratio: ratioOf(x.ratio), ...(x.locked === true ? { locked: true } : {}), ...placedTurn(x), ...phaseOf(x), ...sunOf(x), ...boxOf(x), ...viewportOf(x) })),   // MW.298: a locked view; MW.669: its turn; MW.320: a study frame's sun time
      // 0.9 SU.1123: the sheet's title block (sheet-formats.js: 'strip', 'side' or a model's own 'titleblock-<n>') and its field words
      titleBlock: /^(strip|side|titleblock-\d+)$/.test(String(s.titleBlock || '')) ? s.titleBlock : '',
      fields: Object.fromEntries(Object.entries(s.fields && typeof s.fields === 'object' ? s.fields : {}).slice(0, 30).map(([k, v]) => [String(k).slice(0, 52), String(v ?? '').slice(0, 120)]).filter(([k, v]) => (/^[a-z0-9-]+$/.test(k) || /^@[a-z0-9]+\.[a-z0-9]+$/.test(k)) && v)),
      legend: (Array.isArray(s.legend) ? s.legend : []).slice(0, 60).map((e, i) => ({ n: e.kind === 'keynote' ? String(e.key || '').slice(0, 40) : i + 1, kind: e.kind === 'classification' || e.kind === 'keynote' ? e.kind : 'layer', key: String(e.key || '').slice(0, 80), text: String(e.text || e.key || '').slice(0, 160), count: Math.max(0, Math.round(fin(e.count, 0))) })).filter((e) => e.key), notes: cleanSheetNotes(s.notes), ...sheetExtras(s) });   // 0.10 BK.157: standard notes from a regulation pack
  }
  return sheetOrder(out.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.id.localeCompare(b.id)), cleanSheetOrder(json(ps?.[ORDER_ROW])));   // MW.269
}

/** MW.269: how this project orders its sheets ({ by: 'made' | 'number' | 'discipline', list }); a file without the row reads as 'made'. */
export function readSheetOrder(w) {
  const pj = project(w);
  return cleanSheetOrder(json(pj === undefined ? null : w.readPset(pj, SHEETS_PSET)?.[ORDER_ROW]));
}
export function saveSheetOrder(setting) {
  const S = cleanSheetOrder(setting);
  return op((w) => { const pj = project(w); w.upsertPset(pj, SHEETS_PSET, [[ORDER_ROW, 'IFCTEXT', JSON.stringify(S)]]); return { id: pj, ids: [] }; });
}

/** MW.298: the project's saved view positions (sheet-positions.js), kept as the row "positions" of CadCraft_Sheets; a file without it has none. */
export const POSITIONS_ROW = 'positions';
export function readSheetPositions(w) {
  const pj = project(w);
  return cleanPositions(json(pj === undefined ? null : w.readPset(pj, SHEETS_PSET)?.[POSITIONS_ROW])?.list);
}
/** MW.298: replace the saved positions (new ones without an id get "pos-<n>"). → op ({ positions }). */
export function saveSheetPositions(listIn) {
  const L = JSON.parse(JSON.stringify(listIn || []));
  return op((w) => {
    const have = readSheetPositions(w);
    let n = 1; const used = new Set([...have, ...L].map((p) => p.id));
    const fixed = L.slice(0, MAX_POSITIONS).map((p) => { if (p.id) return p; while (used.has('pos-' + n)) n++; used.add('pos-' + n); return { ...p, id: 'pos-' + n }; });
    const clean = cleanPositions(fixed);
    w.upsertPset(project(w), SHEETS_PSET, [[POSITIONS_ROW, 'IFCTEXT', clean.length ? JSON.stringify({ list: clean }) : '']]);
    return { id: project(w), ids: [], positions: clean };
  });
}
/** MW.298: move placed views on several sheets in ONE undo step. moves: [{ sheet, i (place in the sheet's views), dx, dy (mm) }]; lock: [{ sheet, i, locked }]. → op ({ moved }). */
export function moveSheetViews(moves, lock = []) {
  const M = JSON.parse(JSON.stringify(moves || [])), K = JSON.parse(JSON.stringify(lock || []));
  return op((w) => {
    const pj = project(w), sheets = readSheets(w), rows = [];
    let moved = 0;
    for (const id of new Set([...M, ...K].map((m) => m.sheet))) {
      const raw = json(w.readPset(pj, SHEETS_PSET)?.[id]), cur = sheets.find((s) => s.id === id);
      if (!raw || !cur) continue;
      const views = cur.views.map((v) => ({ ...v }));
      for (const m of M) if (m.sheet === id && views[m.i]) { views[m.i].x = round(views[m.i].x + fin(m.dx, 0), 2); views[m.i].y = round(views[m.i].y + fin(m.dy, 0), 2); moved++; }
      for (const m of K) if (m.sheet === id && views[m.i]) { if (m.locked) views[m.i].locked = true; else delete views[m.i].locked; }
      rows.push([id, 'IFCTEXT', JSON.stringify({ ...raw, views })]);
    }
    if (rows.length) w.upsertPset(pj, SHEETS_PSET, rows);
    return { id: pj, ids: [], moved };
  });
}

/** MW.73: what a view placed on a sheet opens. sheet: a read sheet; placedId: the place in sheet.views (a number, or 'titleblock' | 'picture' | 'note').
 *  → { kind: 'plan' | 'rcp' | 'section' | 'elevation' | 'callout' | '3d' | 'schedule' | null, key, why } — key is the key the browser rows and view tabs use
 *  ('plan:<guid>', 'elevation:north', 'section:<guid>', 'callout:<id>', a schedule's own key); kind null has a why: 'titleblock' | 'picture' | 'note' | 'none' | 'copy'. No DOM, no change. */
export function placedViewTarget(sheet, placedId) {
  if (typeof placedId === 'string' && /^(titleblock|picture|note)$/.test(placedId)) return { kind: null, key: null, why: placedId };
  const i = typeof placedId === 'number' ? placedId : /^\d+$/.test(String(placedId)) ? Number(placedId) : -1;
  const v = Array.isArray(sheet?.views) && i >= 0 ? sheet.views[i] : null;
  if (!v || typeof v.ref !== 'string' || !v.ref) return { kind: null, key: null, why: 'none' };
  const sides = ['north', 'east', 'south', 'west'];
  switch (v.kind) {
    case 'plan': case 'rcp': case 'callout': case 'drafting': case 'unrolled': return { kind: v.kind, key: v.kind + ':' + v.ref, why: '' };
    case 'section': return /^callout-\d+$/.test(v.ref) ? { kind: null, key: null, why: 'copy' } : { kind: 'section', key: 'section:' + v.ref, why: '' };   // a copy's own id is not a section line
    case 'elevation': return sides.includes(v.ref) ? { kind: 'elevation', key: 'elevation:' + v.ref, why: '' } : /^callout-\d+$/.test(v.ref) ? { kind: null, key: null, why: 'copy' } : { kind: 'elevation', key: 'section:' + v.ref, why: '' };
    case '3d': return { kind: '3d', key: '3d:' + v.ref, why: '' };
    case 'schedule': return { kind: 'schedule', key: v.ref, why: '' };
    default: return { kind: null, key: null, why: 'none' };
  }
}
/** MW.73: the sheets a view is placed on. model: { sheets: [read sheets] } (or the list itself); viewKey as placedViewTarget gives it. → [{ sheetId, number, name, placedId }] in sheet order. */
export function sheetsOfView(model, viewKey) {
  const list = Array.isArray(model) ? model : Array.isArray(model?.sheets) ? model.sheets : [], out = [];
  if (!viewKey) return out;
  for (const s of list) (s.views || []).forEach((v, i) => { if (placedViewTarget(s, i).key === viewKey) out.push({ sheetId: s.id, number: s.number || '', name: s.title || '', placedId: i }); });
  return out;
}

/** MW.1269: the sheets that draw a callout larger. → { number, n (its place among that sheet's views), more: [numbers of the other sheets] },
 *  the first by sheet number; null when it is on no sheet. A sheet without a number goes by its title. */
export function calloutSheetRef(calloutId, sheets) {
  const seen = new Set();
  const on = sheetsOfView(sheets, 'callout:' + calloutId).filter((x) => !seen.has(x.sheetId) && seen.add(x.sheetId))
    .map((x) => ({ number: x.number || x.name, n: x.placedId + 1 }))
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
  return on.length ? { number: on[0].number, n: on[0].n, more: on.slice(1).map((x) => x.number) } : null;
}

/** MW.669: a placed view's own turn on its sheet (degrees, counter-clockwise; absent = 0, as in a file from before). A schedule is not turned. */
export function placedTurn(v) { const d = v && v.kind !== 'schedule' ? normDeg(v.turn || 0) : 0; return d ? { turn: d } : {}; }
/** MW.669: where a view is placed: { n: its place among that sheet's views (from 1), sheet: the sheet's number or title } on the first sheet that
 *  holds it, else null. sheets: read sheets; viewKey as placedViewTarget gives it ('callout:<id>', 'section:<guid>', 'elevation:north'). */
export function sheetRefOf(sheets, viewKey) {
  const on = sheetsOfView(sheets, viewKey)[0];
  return on ? { n: on.placedId + 1, sheet: on.number || on.name } : null;
}

export function effectiveView(view, templates, levelHeight = 3000, kind = view?.kind || 'plan') {
  const t = view?.template && kind !== 'rcp' ? templates.find((x) => x.name === view.template) : null;
  if (kind === 'rcp' && view?.follow) return followedCeiling(view, levelHeight);   // MW.289
  const D = kind === 'rcp' ? RCP_DEFAULTS : RANGE_DEFAULTS;
  const src = t || view || D;
  const top = (src.top || 0) > 0 ? src.top : levelHeight;
  return {
    kind, ...cleanTurn(src), detail: src.detail || 'coarse', stairs: cleanStairSettings(src.stairs), cut: src.cut ?? D.cut, top, bottom: src.bottom ?? 0, depth: src.depth ?? RANGE_DEFAULTS.depth, scale: src.scale || 0,
    crop: view?.crop || null, underlay: view?.underlay || '', ...(t ? phaseOf(t) : {}),   // 0.14 MW.548: a template carries the phase view
    display: cleanDisplay(t ? { byElement: view?.display?.byElement, byCategory: t.display?.byCategory } : view?.display),   // MW.486: categories by the template, elements the view's own
    hiddenClasses: new Set(t ? t.hidden : view?.hiddenClasses || []), hiddenGuids: new Set(view?.hiddenGuids || []), template: t ? t.name : '', designChoice: view?.designChoice || {},
    regions: cleanRegions(view?.regions),   // MW.685: the view's own, never a template's
    ...((t || view)?.noSheetRef ? { noSheetRef: true } : {}),   // MW.1269: a template carries it
  };
}
/** MW.289: a ceiling plan that follows a template: the template's keys, the view's own hidden elements, crop and picked elements. */
function followedCeiling(view, levelHeight) {
  const { follow: t, ...own } = view, s = t.settings;
  const e = effectiveView({ ...own, cut: s.cut, top: s.top, scale: s.scale, detail: s.detail, hiddenClasses: s.hidden, display: { byElement: own.display?.byElement, byCategory: s.display.byCategory }, underlay: s.underlay === own.level ? '' : s.underlay, ...(sets(t, 'turn') ? s.turn : {}) }, [], levelHeight, 'rcp');
  return { ...e, template: t.name };
}
export function checkRange(r, levelHeight = 1e9) {
  const top = r.top > 0 ? r.top : levelHeight;
  if (!(r.bottom <= r.cut && r.cut <= top) || !(r.depth >= 0)) refuse('model.err.vr.order');
}

export { writePlanView };   // MW.289: written inside another op (kind-templates.js)
export function setPlanView(levelGuid, ch, kind = 'plan') {
  const c = { ...ch };
  return op((w) => writePlanView(w, levelGuid, c, kind));
}
/** MW.685: add copies of plan regions to the floor plans of other levels, in one undo step (heights stay above each level's floor). */
export function copyPlanRegions(regions, levelGuids) {
  const add = cleanRegions(regions), to = [...levelGuids];
  return op((w) => {
    let done = null;
    for (const guid of to) {
      const L = readLevels(w).find((l) => l.guid === guid);
      if (!L) refuse('model.err.nolevel');
      const have = readPlanViews(w).get(L.id)?.regions || [];
      let n = 1;
      const next = () => { while (have.some((r) => r.id === 'r' + n)) n++; return 'r' + n++; };
      done = writePlanView(w, guid, { regions: [...have, ...add.map((r) => ({ ...r, id: next() }))] }, 'plan');
    }
    if (!done) refuse('model.err.nolevel');
    return done;
  });
}
function writePlanView(w, levelGuid, c, kind) {
    const L = readLevels(w).find((l) => l.guid === levelGuid);
    if (!L) refuse('model.err.nolevel');
    const cur = readPlanViews(w, kind).get(L.id) || { ...(kind === 'rcp' ? RCP_DEFAULTS : RANGE_DEFAULTS), hiddenClasses: [], hiddenGuids: [], template: '', crop: null, underlay: '' };
    const nv = { ...cur, ...c };
    if (kind === 'rcp' && c.template) refuse('model.err.vr.template');   // ceiling plans take no template
    if (c.template && !readTemplates(w).some((t) => t.name === c.template)) refuse('model.err.vr.template');
    if (kind === 'rcp' && !(nv.cut > 0)) refuse('model.err.vr.order');
    checkRange(nv, L.height);
    if (c.regions !== undefined && (c.regions.length !== cleanRegions(c.regions).length || c.regions.some((r) => regionProblem(r, L.height)))) refuse('model.err.pr.bad');   // MW.685
    if (!PLAN_DETAILS.includes(nv.detail)) refuse('model.err.vr.detail');
    if (c.stairs !== undefined && !(c.stairs && typeof c.stairs === 'object')) refuse('model.err.vr.detail');
    nv.stairs = cleanStairSettings({ ...cur.stairs, ...(c.stairs || {}) });
    if ('crop' in c && c.crop !== null && !cropOf(c.crop)) refuse('model.err.vr.crop');
    if ('scale' in c && !(Number.isFinite(Number(c.scale)) && Number(c.scale) >= 0 && Number(c.scale) <= 10000)) refuse('model.err.vr.scale');
    if (nv.underlay && (nv.underlay === levelGuid || !readLevels(w).some((l) => l.guid === nv.underlay))) refuse('model.err.vr.underlay');
    const crop = cropOf(nv.crop) || [0, 0, 0, 0];
    w.upsertPset(L.id, PSET_OF[kind] || PLANVIEW_PSET, [
      ['Cut', 'IFCLENGTHMEASURE', round(w.u(nv.cut))], ['Top', 'IFCLENGTHMEASURE', round(w.u(nv.top || 0))], ['Bottom', 'IFCLENGTHMEASURE', round(w.u(nv.bottom))],
      ['Depth', 'IFCLENGTHMEASURE', round(w.u(nv.depth))], ['HiddenClasses', 'IFCTEXT', [...new Set(nv.hiddenClasses)].filter((x) => /^Ifc\w+$/.test(x)).join(',')],
      ['HiddenElements', 'IFCTEXT', [...new Set(nv.hiddenGuids)].join(',')], ['Template', 'IFCLABEL', nv.template || ''],
      ['Scale', 'IFCINTEGER', scaleOf(nv.scale)], ...['CropX0', 'CropY0', 'CropX1', 'CropY1'].map((k, i) => [k, 'IFCLENGTHMEASURE', round(w.u(crop[i]))]),
      ['Underlay', 'IFCLABEL', nv.underlay || ''], ['Detail', 'IFCLABEL', nv.detail], ...stairRows(nv.stairs), ['Display', 'IFCTEXT', serializeDisplay(nv.display)],
      ...(nv.turnBy || cur.turnBy ? turnRows(nv) : []),
      ...(Object.keys(nv.designChoice || {}).length || Object.keys(cur.designChoice || {}).length ? [['DesignOptions', 'IFCTEXT', JSON.stringify(parseChoice(JSON.stringify(nv.designChoice || {})))]] : []),   // MW.286
      ...(nv.regions?.length || cur.regions?.length ? [['Regions', 'IFCTEXT', serializeRegions(nv.regions)]] : []),   // MW.685
      ...(nv.noSheetRef || cur.noSheetRef ? [['SheetRef', 'IFCLABEL', nv.noSheetRef ? 'off' : '']] : []),   // MW.1269
    ]);
    return { id: L.id, ids: [] };
}

export function saveTemplate(t, oldName = null) {
  const T = { ...t, name: cleanName(t.name) };
  return op((w) => {
    if (T.detail !== undefined && !PLAN_DETAILS.includes(T.detail)) refuse('model.err.vr.detail');
    if (!T.name) refuse('model.err.vr.name');
    const all = readTemplates(w);
    if (all.some((x) => x.name === T.name && x.name !== oldName)) refuse('model.err.vr.name');
    if (w.readPset(project(w), KIND_PSET)?.[T.name]) refuse('model.err.vr.name');   // MW.289: one name, one template, whatever its kind
    checkRange({ cut: fin(T.cut, 1200), top: fin(T.top, 0), bottom: fin(T.bottom, 0), depth: fin(T.depth, 50) });
    const pj = project(w);
    const rows = [[T.name, 'IFCTEXT', JSON.stringify({ cut: fin(T.cut, 1200), top: fin(T.top, 0), bottom: fin(T.bottom, 0), depth: fin(T.depth, 50), hidden: (T.hidden || []).filter((c) => /^Ifc\w+$/.test(c)), scale: scaleOf(T.scale), detail: T.detail || 'coarse', stairs: cleanStairSettings(T.stairs), ...(serializeDisplay(templateDisplay(T.display)) ? { display: templateDisplay(T.display) } : {}), ...(cleanTurn(T).turnBy ? cleanTurn(T) : {}), ...phaseOf(T), ...(normHand(T.hand) ? { hand: normHand(T.hand) } : {}), ...(T.noSheetRef === true ? { noSheetRef: true } : {}) })]];
    if (oldName && oldName !== T.name) {
      rows.push([oldName, 'IFCTEXT', '']);
      // views that used the old name follow the new one
      for (const [lid, v] of readPlanViews(w)) if (v.template === oldName) w.upsertPset(lid, PLANVIEW_PSET, [['Template', 'IFCLABEL', T.name]]);
      const fl = readViewFilters(w).get(tplKey(oldName));   // MW.876: its filters go with the name
      if (fl) { setFiltersIn(w, tplKey(T.name), fl); setFiltersIn(w, tplKey(oldName), null); }
    }
    w.upsertPset(pj, TEMPLATES_PSET, rows);
    return { id: pj, ids: [] };
  });
}

export function deleteTemplate(name) {
  return op((w) => {
    const t = readTemplates(w).find((x) => x.name === name);
    if (!t) refuse('model.err.vr.template');
    // views that used it keep its settings as their own
    for (const [lid, v] of readPlanViews(w)) if (v.template === name) {
      w.upsertPset(lid, PLANVIEW_PSET, [['Cut', 'IFCLENGTHMEASURE', round(w.u(t.cut))], ['Top', 'IFCLENGTHMEASURE', round(w.u(t.top))], ['Bottom', 'IFCLENGTHMEASURE', round(w.u(t.bottom))],
        ['Depth', 'IFCLENGTHMEASURE', round(w.u(t.depth))], ['HiddenClasses', 'IFCTEXT', t.hidden.join(',')], ['Scale', 'IFCINTEGER', t.scale || 0], ['Template', 'IFCLABEL', ''], ['Detail', 'IFCLABEL', t.detail || 'coarse'], ...stairRows(t.stairs), ...turnRows(t), ['Display', 'IFCTEXT', serializeDisplay({ byElement: v.display?.byElement, byCategory: t.display?.byCategory })], ...(t.noSheetRef || v.noSheetRef ? [['SheetRef', 'IFCLABEL', t.noSheetRef ? 'off' : '']] : [])]);
      if (t.hand) setHandIn(w, 'plan:' + w.guidOf(lid), t.hand);
      if (readViewFilters(w).has(tplKey(name))) copyFiltersIn(w, tplKey(name), 'plan:' + w.guidOf(lid));   // MW.876: the filters stay with the plan as its own
    }
    setFiltersIn(w, tplKey(name), null);
    w.upsertPset(project(w), TEMPLATES_PSET, [[name, 'IFCTEXT', '']]);
    return { id: null, ids: [] };
  });
}

export function saveSheet(sheet) {
  const S = JSON.parse(JSON.stringify(sheet));
  let fixed = S.id || null;
  return op((w) => {
    fixed = writeSheet(w, fixed ? { ...S, id: fixed } : S);
    return { id: project(w), ids: [], sheet: fixed };
  });
}
/** MW.1300: saveSheet's write, for an op that makes several sheets in one undo step. → the sheet's id */
export function writeSheet(w, S) {
  let fixed = S.id || null;
    const pj = project(w);
    if (!fixed) { const have = readSheets(w); let n = 1; while (have.some((x) => x.id === 'sheet-' + n)) n++; fixed = 'sheet-' + n; }
    const views = (S.views || []).filter((x) => SHEET_KINDS.includes(x.kind)).map((x) => ({ kind: x.kind, ref: String(x.ref), x: round(fin(x.x, 0), 2), y: round(fin(x.y, 0), 2), ratio: ratioOf(x.ratio), ...(x.locked === true ? { locked: true } : {}), ...placedTurn(x), ...phaseOf(x), ...sunOf(x), ...boxOf(x), ...viewportOf(x) }));
    w.upsertPset(pj, SHEETS_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ number: String(S.number || '').slice(0, 20), title: String(S.title || '').slice(0, 120), paper: String(S.paper || ''), views, ...(S.titleBlock ? { titleBlock: String(S.titleBlock) } : {}), ...(S.fields && Object.values(S.fields).some(Boolean) ? { fields: Object.fromEntries(Object.entries(S.fields).filter(([, v]) => v).map(([k, v]) => [k, String(v).slice(0, 120)])) } : {}), ...(S.legend?.length ? { legend: S.legend.slice(0, 60).map((e) => ({ kind: e.kind, key: String(e.key).slice(0, 80), text: String(e.text || '').slice(0, 160), count: Math.round(fin(e.count, 0)) })) } : {}), ...(cleanSheetNotes(S.notes) ? { notes: cleanSheetNotes(S.notes) } : {}), ...sheetExtras(S) })]]);
    return fixed;
}

// ------------------------------------------------------------------------------------------- callouts (0.6 DC.117 (c))
/** A view's key: 'plan:<level GlobalId>' | 'rcp:<level GlobalId>' | 'callout:<id>' | 'section:<line GlobalId>' |
 *  'elevation:<side>' → { kind, ref } (null when it is none). MW.1486: an older BimCraft knows only the first three, so it skips a callout
 *  of a section or elevation when reading (the file opens as before). */
export function parseViewKey(k) {
  const m = /^(plan|rcp|callout|section|elevation):(.+)$/.exec(String(k || ''));
  if (m && m[1] === 'elevation' && !SIDES.includes(m[2])) return null;
  return m ? { kind: m[1], ref: m[2] } : null;
}
export const SIDES = ['north', 'east', 'south', 'west'];
export function readCallouts(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, CALLOUTS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const c = json(v);
    if (!c || !/^callout-\d+$/.test(id) || c.copy || !parseViewKey(c.parent)) continue;   // 0.9 D8.12-A: duplicated views share the set (view-copies.js)
    const crop = cropOf(Array.isArray(c.crop) ? c.crop.map(Number) : null);
    if (!crop) continue;
    out.push({ id, name: cleanName(c.name) || id, parent: String(c.parent).slice(0, 80), crop, scale: scaleOf(c.scale) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}
/** Where a callout's drawing comes from: its root view — { kind: 'plan' | 'rcp', level (GlobalId), chain: [ids, root first] } —
 *  or null when a view up its chain is gone (its level deleted: "missing"). `levels` = the levels' GlobalIds (a Set).
 *  MW.1486: a callout of a section or elevation gives { kind: 'section' | 'elevation', ref (the line's GlobalId or the side), chain };
 *  `sections` (a Set of section-line GlobalIds) says which lines still exist (absent: all do). */
export function calloutRoot(callouts, id, levels, sections = null) {
  const by = new Map(callouts.map((c) => [c.id, c])), chain = [];
  let cur = by.get(id);
  while (cur && chain.length < 50) {
    if (chain.includes(cur.id)) return null;   // a loop (a file edited by hand): treated as missing
    chain.unshift(cur.id);
    const p = parseViewKey(cur.parent);
    if (p.kind === 'elevation') return { kind: 'elevation', ref: p.ref, chain };
    if (p.kind === 'section') return !sections || sections.has(p.ref) ? { kind: 'section', ref: p.ref, chain } : null;
    if (p.kind !== 'callout') return levels.has(p.ref) ? { kind: p.kind, level: p.ref, chain } : null;
    cur = by.get(p.ref);
  }
  return null;
}
/** The callouts inside one (its children, theirs, …), not itself. */
export function calloutsInside(callouts, id) {
  const out = [], todo = [id];
  while (todo.length) { const p = 'callout:' + todo.pop(); for (const c of callouts) if (c.parent === p && !out.includes(c.id) && c.id !== id) { out.push(c.id); todo.push(c.id); } }
  return out;
}
/** 0.9 D8.12-A: the next free "callout-<n>" of the set, counting callouts, duplicated views and removed ones' names alike. */
export function nextViewId(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, CALLOUTS_PSET);
  const used = new Set(Object.entries(ps || {}).filter(([, v]) => v).map(([k]) => k));
  let n = 1; while (used.has('callout-' + n)) n++;
  return 'callout-' + n;
}
/** Make or change a callout: { id? (to change), name, parent (a view key), crop [x0, y0, x1, y1] (the root level's plan, mm),
 *  scale (1:n, 0 = fit) }. → op whose result has { callout: id }. */
export function saveCallout(c) {
  const C = JSON.parse(JSON.stringify(c));
  return op((w) => writeCallout(w, C));
}
/** MW.1507: saveCallout's write, for an op that does more. → { callout: its id } */
export function writeCallout(w, C) {
  let fixed = C.id || null;
    const pj = project(w), all = readCallouts(w);
    const was = fixed ? all.find((x) => x.id === fixed) : null;
    if (fixed && !was && C.id) refuse('model.err.co.gone');
    const nv = { name: cleanName(C.name ?? was?.name), parent: C.parent ?? was?.parent, crop: 'crop' in C ? cropOf(C.crop) : was?.crop, scale: 'scale' in C ? C.scale : was?.scale ?? 0 };
    if (!nv.name) refuse('model.err.co.name');
    if (!nv.crop) refuse('model.err.vr.crop');
    if (!(Number.isFinite(Number(nv.scale)) && Number(nv.scale) >= 0 && Number(nv.scale) <= 10000)) refuse('model.err.vr.scale');
    const p = parseViewKey(nv.parent);
    if (!p) refuse('model.err.co.parent');
    if (p.kind === 'callout') {
      if (!all.some((x) => x.id === p.ref) || p.ref === fixed || (fixed && calloutsInside(all, fixed).includes(p.ref))) refuse('model.err.co.parent');
    } else if (p.kind === 'section') { if (!w.byGuid(p.ref)) refuse('model.err.co.parent'); }
    else if (p.kind !== 'elevation' && !readLevels(w).some((l) => l.guid === p.ref)) refuse('model.err.co.parent');
    if (!fixed) { fixed = nextViewId(w); dropDetailViewsIn(w, [fixed]); }   // FX.854: an older BimCraft leaves the drawing of a callout it deletes
    w.upsertPset(pj, CALLOUTS_PSET, [[fixed, 'IFCTEXT', JSON.stringify({ name: nv.name, parent: nv.parent, crop: nv.crop.map((v) => round(v, 2)), scale: scaleOf(nv.scale) })]]);
    return { id: pj, ids: [], callout: fixed };
}
/** Delete a callout, the callouts inside it and the drafting drawn in any of them (drafting.js), in one step. */
export function deleteCallout(id) {
  return op((w) => {
    const all = readCallouts(w);
    if (!all.some((x) => x.id === id)) refuse('model.err.co.gone');
    const gone = [id, ...calloutsInside(all, id)];
    const drafting = dropCalloutsIn(w, gone);
    return { id: null, ids: [], callouts: gone, drafting };
  });
}
/** Inside an op: these callouts, the drafting, notes and dimensions drawn in them, and their places in folders. → drafting removed. */
function dropCalloutsIn(w, gone) {
  const pj = project(w), keys = new Set(gone.map((g) => 'callout:' + g));
  w.upsertPset(pj, CALLOUTS_PSET, gone.map((g) => [g, 'IFCTEXT', '']));
  const drafting = removeDraftingInViews(w, keys);
  for (const set of ['CadCraft_ViewNotes', 'CadCraft_ViewDims']) {   // MW.1486: written in a section or elevation callout (elev-edit.js)
    const rows = Object.entries(w.readPset(pj, set) || {}).filter(([, v]) => keys.has(json(v)?.view)).map(([k]) => [k, 'IFCTEXT', '']);
    if (rows.length) w.upsertPset(pj, set, rows);
  }
  dropViewsIn(w, [...keys]);   // MW.75
  dropDetailViewsIn(w, gone);   // FX.854: an id is used again, so nothing of it may stay
  return drafting;
}
/** MW.1486: inside an op, when section lines go: the callouts drawn on them, and those inside them, go too. → their ids. */
export function removeCalloutsOf(w, keys) {
  const all = readCallouts(w), top = all.filter((c) => keys.has(c.parent)).map((c) => c.id);
  const gone = [...new Set(top.flatMap((id) => [id, ...calloutsInside(all, id)]))];
  if (gone.length) dropCalloutsIn(w, gone);
  return gone;
}

export function deleteSheet(id) {
  return op((w) => {
    if (!readSheets(w).some((x) => x.id === id)) refuse('model.err.sheet.none');
    w.upsertPset(project(w), SHEETS_PSET, [[id, 'IFCTEXT', '']]);
    return { id: null, ids: [] };
  });
}

/** 0.6 DC.117: what an underlay draws — another level's walls (their joined outline), cut elements and door / window symbols
 *  (arcs as 12 chords) as segments in this level's plan; T maps that level's plan into this one (column-major 4×4). */
export function underlaySegments(sc, T) {
  const P = (x, y) => [T[0] * x + T[4] * y + T[12], T[1] * x + T[5] * y + T[13]];
  const out = [];
  const line = (a, b) => { const p = P(a[0], a[1]), q = P(b[0], b[1]); out.push(p[0], p[1], q[0], q[1]); };
  const segs = (f) => { for (let i = 0; i + 3 < f.length; i += 4) line([f[i], f[i + 1]], [f[i + 2], f[i + 3]]); };
  for (const pl of sc.wallEdges || (sc.walls || []).flatMap((w) => w.pieces || [])) for (let i = 0; i < pl.length; i++) line(pl[i], pl[(i + 1) % pl.length]);
  for (const c of sc.cut || []) segs(c.segs);
  for (const s of sc.symbols || []) {
    for (const l of [...(s.lines || []), ...(s.thin || [])]) segs(l);
    for (const a of s.arcs || []) {
      const n = 12;
      for (let i = 0; i < n; i++) { const t0 = a.a0 + (a.a1 - a.a0) * i / n, t1 = a.a0 + (a.a1 - a.a0) * (i + 1) / n; line([a.c[0] + a.r * Math.cos(t0), a.c[1] + a.r * Math.sin(t0)], [a.c[0] + a.r * Math.cos(t1), a.c[1] + a.r * Math.sin(t1)]); }
    }
  }
  return out;
}

/** 0.6 DC.117: a ceiling pattern's grid lines inside a ceiling's outline. poly [[x, y]…], holes [poly…], pattern { u, v } (mm
 *  along x and y; 0 = none). A tile is centred on the outline's box; each line is cut where it crosses the outline (even-odd). */
export function ceilingGrid(poly, holes = [], pattern = null) {
  const out = [];
  if (!pattern || !(pattern.u > 0) || !(pattern.v > 0) || !poly?.length) return out;
  const rings = [poly, ...(holes || [])];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // the spans of the line {axis = k} inside the rings: crossings sorted, taken in pairs
  const spans = (k, vertical) => {
    const xs = [];
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const [pa, qa, pb, qb] = vertical ? [a[0], a[1], b[0], b[1]] : [a[1], a[0], b[1], b[0]];
      if ((pa > k) === (pb > k)) continue;
      xs.push(qa + (qb - qa) * (k - pa) / (pb - pa));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.5) out.push(...(vertical ? [k, xs[i], k, xs[i + 1]] : [xs[i], k, xs[i + 1], k]));
  };
  const lines = (c, lo, hi, m, vertical) => { for (let k = c + m / 2 - Math.ceil((c + m / 2 - lo) / m) * m; k <= hi; k += m) if (k > lo + 1e-6 && k < hi - 1e-6) spans(k, vertical); };
  lines(cx, x0, x1, pattern.u, true);
  lines(cy, y0, y1, pattern.v, false);
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * agents.js — BimCraft for AI assistants and scripts: the Draw edits (0.6 DF.25, session `bim-draw`; docs/AGENTS-SPEC.md §5.2,
 * §6.3). The apps contain no AI: this gives the person's own assistant tools on the open model; Settings › BimCraft ›
 * Assistants decides which groups. Beside bim-agent.js (0.4 X.7: elements_find, elements_isolate, element_properties), which
 * keeps finding and showing elements; bimcraft.js configures the control channel. One source for both paths: the live window
 * (installAgents) and the headless core (tools/cli/headless/ifc.mjs).
 *
 *   modelTools(env) → [tool definitions] (DOM-free; the headless core and bin/test-bimcraft.mjs --draw06 run them)
 *     env = { ed() (an IfcEditor), apply(label, op) → Promise<op result> (one undo step "Assistant: <label>") }
 *   installAgents(modelUi, app) → registers modelTools + the window's own tools on host.control (bimcraft.js calls it once)
 *     app = { control, model(), selection() → keys, select(keys), save() → Promise<bool>, undo() → Promise, redo() → Promise, busy() → null | what }
 *   describeModel(ed) · levelRef(ed, nameOrGuid)
 * Units: millimetres; points [x, y] in the level's plan (as the Draw tools: x east, y north on an unturned level).
 *
 * Tools:
 *   model_describe  read    levels (name, guid, elevation, height), walls by type, doors, windows, rooms with areas, floors,
 *                           ramps, grids, columns, the site; the wall / door / window types the edit tools take
 *   walls_list      read    the walls drawn with BimCraft's tools on a level: guid, ends, type, thickness, height, length
 *   cloud_*, pipe_catalog_*   the open point cloud and the pipe spec catalogue (0.17; cloud-agents.js lists them)
 *   walls_add       edit    walls along points on a level (closed: back to the first); joined, rooms follow; one undo step
 *   opening_add     edit    a door or window in a wall (by its guid), at an offset along it or in its middle; one undo step
 *   floor_add       edit    a floor or slab of any outline on a level; one undo step
 *   levels_add      edit    levels at heights above the lowest; one undo step
 *   grid_add        edit    grid lines by count and spacing (1, 2, 3 … and A, B, C …); one undo step
 *   frame_break     read    what breaks first in the analysed frame (the Analysis tab's Break it; 0.8 round 3, EG.31)
 *   0.7 AS.5 (session assistants):
 *   0.8 (bim_PART_2):
 *   phase_describe  read    existing / demolish / new counts and GlobalIds (EG.59)
 *   phase_set       edit    mark elements existing / demolish / new, or clear; hosted doors and windows follow (EG.59)
 *   massing_describe read   massing options for a room program (EG.58)
 *   massing_add     edit    levels, walls and slabs for one of them (EG.58); keep: true keeps it as an option instead (0.10 BK.44)
 *   massing_option  edit    a kept massing option: make current, rename, develop, remove (0.10 BK.44, mass-options.js)
 *   furniture_add   edit    starter furniture in a room by rules, clear of doors and windows; what does not fit is listed (EG.60)
 *   element_set     edit    an element's Name / Description / ObjectType / Tag, or one property value (its own set; a type's
 *                           set only with type: true — every element of the type follows); IfcEditor's copy-on-write
 *   property_add    edit    FX.1407: a property the element lacks; documents_list (read), document_add / document_remove (edit):
 *                           its documents as IfcDocumentReference (data-agents.js)
 *   classification_candidates (read) · classification_propose (edit; changes no element, no undo step) · classification_proposals (read)   0.14 MW.517 (classify-agents.js)
 *   elements_set    edit    0.14 MW.511: element_set for many elements (guids or an elements_find filter), dryRun, one undo step, `skipped` with reasons
 *   elements_delete edit    elements by GlobalId: BimCraft-drawn walls / doors / windows / derived floors through the Draw
 *                           module (rooms and joins follow), any other element with its parts and openings; one undo step
 *   elements_scale  edit    0.15 MW.612: elements by GlobalId larger or smaller about a base point (factor, copy, dryRun), as the Scale tool; one undo step
 *   elements_move   edit    elements by GlobalId by [dx, dy, dz] mm (their placement; hosted parts follow); a BimCraft-
 *                           drawn wall moves through wall_change, a door or window along its wall through opening_change
 *   schedule_list / _read (read) · schedule_setup / _arrange / _remove (edit) · schedule_export (export) · finishes_get (read) · finishes_set (edit):
 *                           schedule set-ups in the office layout and room finishes (0.10 BK.61, BK.39, BK.29; schedule-agents.js)
 *   products_list, product_check, product_replace, purchase_set, purchase_list   a generic replaced by a manufacturer's family
 *                           (compared first) and purchase data (0.12 SU.1813, product-agents.js)
 *   wall_types_list read    the wall types with thickness and LOD tag; walls_swap_type (edit): many walls to one type in one undo step,
 *                           returns what moved (0.10 BK.7 / BK.16, wall-typeswap-agents.js)
 *   wall_change     edit    a drawn wall's ends or type; opening_change: a door's or window's offset, size, sill or type
 *   0.14 MW.255: walls_trim_extend (edit; the Trim / extend tool's plan and op) · walls_align (edit; Align and lock) · live: redo (edit),
 *                           steps_recent (read). The regulations check is the regs add-on's tool; app_info says whether it is there
 *   0.12 #1981 (place-agents.js): columns_add, stair_add, roof_add, roof_plane_add, foundation_add, curtain_wall_add, ramp_add, railing_add,
 *                           mep_run_add, equipment_add, room_set (edit) · equipment_kinds_list, rooms_list, building_elements_list (read):
 *                           each commits the op the person's own tool commits, one undo step
 *   plan_view_set / sheet_add / sheet_view_place / sheet_field_set / sheet_delete (edit) · sheet_list (read) · sheets_export_pdf (export): plan views
 *                           and your own sheets (MW.969, sheet-tools.js; window only)
 *   ifc_batch      edit    many edit-tool calls in one, all or nothing, one undo step; dry_run: true lists what would be made, changed and removed
 *                           and changes nothing (MW.681, batch-run.js; the one without a window is tools/cli/headless/bim-more.mjs);
 *                           preview: true shows the plan in the view and a card, and only the person's Apply makes it (MW.768, batch-preview.js)
 *   view_screenshot read    a picture of the view in front, for the check by sight (MW.1396, view-screenshot.js; window only)
 *   (live only) app_info, selection_get (read) · selection_set, undo (edit) · model_save (save) · usd_export (export, 0.7 AS.6)
 *   families_list (read) · family_export (export: one family size as GLB or STEP; the headless tool of the same name is in tools.mjs) (MW.1622)
 *   family_check (read): a family over every size, switch and number range, and where it breaks (MW.1722, family-check.js)
 *   · render_still, render_queue (export, 0.7 AS.6, session assistants-gaps: render-tools.js, a copy of ModelCraft's; only in the
 *   window, when the page hands `render`; the headless package carries render-tools.js without the renderer it loads on use)
 */
import { readResponsibilities } from './responsibilities.js';
import { shareTools } from './share-agents.js';   // MW.1680
import { copyFor } from './party-copy.js';   // MW.1639
import { getHost, toolResult, peekUndo, ToolError, checkSchema } from './host.js';
import { journaled } from './step-journal.js';
import { planForModel, placeRoomPlan, wallsInside, errorFill } from './room-plan-bim.js';   // MW.1750: a floor plan from a list of rooms
import { RULE_SETS } from './modelaudit/audit.js';
import { buildErrors, checkBuild, newErrors, BUILD_ERROR_KINDS } from './build-errors.js';   // MW.1628: the errors an edit left
import { mountStepsUi } from './steps-ui.js';
import { dryRunBatch, resolveRefs, snapshotElements, verifyApplied, touchedSince } from './batch-run.js';   // MW.681: ifc_batch and its dry run; MW.1124: the comparison after a real run
import { mountBatchPreview, designProbe, designAnswer, PREVIEW_HINT } from './batch-preview.js';   // MW.768: ifc_batch preview: shown to the person, made only by their Apply
import { runDesignChecks, readTypedLimits, roomAreaText } from './design-checks.js';
import { getDisplayUnits as areaUnits } from './model-units.js';   // 0.16: the Design checks the plan card lists
import { readDesignInput } from './design-read.js';
import { sideOf } from './off-drawing.js';
import { lenMark, fmtLen } from './model-units.js';
import { suggestGhosts } from './suggest-ghosts.js';   // MW.778: what a Suggest-only assistant proposes, drawn before the person accepts
import { renderTools } from './render-tools.js';
import { sheetTools } from './sheet-tools.js';   // MW.969: plan views and your own sheets
import { viewPictureTools } from './view-picture.js';   // 0.14 MW.572: views_list, view_picture, issue_picture
import { viewActiveTool } from './view-active.js';   // MW.684: view_active, the view the person has open
import { cloudTools } from './cloud-agents.js';   // 0.17 s-3347: read the open point cloud (boxes, sections, fits) and the pipe spec catalogue
import { viewServicesTool } from './services-agent.js';   // MW.1704: view_services
import { viewScreenshotTool } from './view-screenshot.js';   // MW.1396: view_screenshot, a picture of the view in front
import { readSheets } from './views-model.js';
import { readFormats } from './sheet-formats.js';
import { readSectionLines, scalesFor } from './res-sheets.js';
import { snapshotModel, drawWalls, placeOpening, loopsOf, op, changeWall, changeOpening, removeElements, changeLevel } from './model-ops.js';
import { readDerived } from './model-slabs.js';
import { movables, moveElements } from './model-modify.js';
import { xformElements, canTransform, kindWord } from './model-xform.js';   // 0.15 MW.612: elements_scale runs the Scale tool's own op
import { classifyScale, extraCount, leftWords } from './scale-extra.js';   // MW.612: notes, drafting, tags and pictures with them
import { scaling } from './xform.js';   // 0.10 BK.83: what the Move tool moves, moved by the Move tool's own command
import { EDITABLE_ATTRS } from './ifc-edit.js';
import { ids as idsOf } from './ifc-util.js';
import { WALL_TYPES, readWalls, wallTypes } from './model-walls.js';
import { DOOR_TYPES, WINDOW_TYPES } from './model-openings.js';
import { familyIndex } from './family-model.js';
import { placeDrawnFloor, readDrawnFloors, polyProblem } from './model-floors.js';
import { addLevels, readSite } from './model-site.js';
import { gridLayout, placeGrid, readGrids, toPlan } from './model-grids.js';
import { readColumns } from './model-columns.js';
import { readRamps } from './model-ramps.js';
import { ModelWriter } from './model-write.js';
import { val } from './ifc-util.js';
import { t } from './i18n.js';
import { phaseOp, phaseGuids, PHASES } from './phases.js';   // 0.8 EG.59 (bim_PART_2)
import { furnishPlan, furnishOp } from './furnish-model.js';   // 0.8 EG.60 (bim_PART_2)
import { KINDS as FURNISH_KINDS } from './furnish.js';
import { energyTools } from './energy-agents.js';   // 0.8 EG.13 (energy_PART_2's mount line 2, mounted by bim-sim_PART_2)
import { hvacTools } from './hvac-agents.js';   // 0.16 FX.1354
import { carbonTools } from './carbon-agents.js';
import { cost5dTools } from './cost5d-agents.js';
import { workStatusTools } from './work-status-agents.js';   // MW.1665
import { pvTools } from './pv-agents.js';
import { simTools } from './sim-agents.js';   // 0.8 EG.48 / EG.49 (bim-sim_PART_2): people in the building, escape distances, room acoustics
import { productTools } from './product-agents.js';   // 0.12 SU.1813: products_list, product_check, product_replace, purchase_set, purchase_list
import { typeSwapTools } from './wall-typeswap-agents.js';   // 0.10 BK.7 / BK.16 (bk-typeswap-10): wall_types_list, walls_swap_type
import { scheduleTools } from './schedule-agents.js';   // 0.10 BK.61 / BK.39 / BK.29 (bk-r3-schedules-10): schedule_list, _setup, _arrange, _read, _export, _remove, finishes_get, finishes_set
import { autodimTools } from './autodim-agents.js';   // 0.8 EG.20
import { narrationTools } from './narration-agents.js';   // 0.8 EG.50
import { scanTools } from './scan-agents.js';
import { scanProgressTools } from './scan-progress-agents.js';   // 0.8 EG.39 (bim-analysis_PART_4)   // 0.8 EG.37 (spikes_PART_4)
import { circuitTools } from './elec-circuit-agents.js';   // 0.12 FX.480 (/suggest #1991): circuits, the panel schedule, wire size and voltage drop
import { linkTools } from './link-agents.js';   // 0.12 FX.481 (/suggest #1990): linked models' walls and rooms, loads per room
import { elecTools } from './elec-agents.js';   // 0.9 GH.10 (bim-hosts-09): devices_add, device_change, lights_set, devices_delete, devices_list
import { mepInlineTools } from './mep-inline-agents.js';   // s-3355: valves and dampers on runs
import { mepTools } from './mep-agents.js';   // 0.8 EG.1–EG.4 (mep_PART_2's line 1)
import { massingOptions, buildOption } from './program-mass.js';   // 0.8 EG.58 (bim_PART_2)
import { generateBuilding, SHAPES, ROOF_KINDS } from './building-from-numbers.js';   // MW.966
import { readOptionSets, addMassOption, setCurrentOption, renameOption, removeMassOption, developOption } from './mass-options.js';   // 0.10 BK.44: massing options kept in the model
import { axisMeet, trimPlan, cutsOpening, reshapeWalls } from './model-trim.js';   // 0.14 MW.255: walls_trim_extend runs the Trim / extend tool's own plan and op
import { lineOfWall, alignDistance, alignRun } from './wall-tools.js';   // 0.14 MW.255: walls_align runs Align and lock's own maths and op
import { rules as regsProvider } from './rules-hook.js';   // 0.14 MW.255: app_info says whether the regulations add-on is on
import { withUnverified, trustTools, mergeJournals } from './trust-agents.js';   // 0.11 BK.143 (assistant-10's mount line, landed by bim-core-11)
import { pictureTools } from './picture-agents.js';   // MW.1607
import { renderPdfPage, preparePicture } from './picture-window.js';
import { readPictures } from './model-picture.js';
import { placeTools } from './place-agents.js';   // 0.12 #1981 (sg-1981): the placing tools the Draw tools have, for assistants and scripts (both paths)
import { checkTools } from './check-tools.js';   // 0.12 AC.22: clash_check, ids_check
import { classifyTools } from './classify-agents.js';   // 0.14 MW.517: classification_candidates, classification_propose, classification_proposals
import { dataTools } from './data-agents.js';   // FX.1407: property_add, documents_list, document_add, document_remove
import { lineTools } from './line-agents.js';   // 0.15 MW.603: lines_describe, lines_trim_extend, lines_align
import { siteTools } from './site-agents.js';   // 0.14 MW.571: site_describe, site_place_building
import { elementsSetTool } from './elements-set.js';   // 0.14 MW.511: elements_set, one change on many elements, one undo step
import { FILTERS as FIND_FILTERS } from './bim-agent.js';
import { askTools } from './ask-tools.js';   // 0.8 AC.8 ★ (bim_PART_2): walls_find, rooms_find, elements_above_find
import { stampIfc } from './checksum/checksum.js';

const LIMIT = 1000;
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const XY = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 2 };
const LEVEL = { type: 'string', maxLength: 255, description: 'A level by its name or GlobalId (default: the level at elevation 0, else the lowest).' };
const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
/** A refusal from a model op ({ key }) as a plain sentence. */
/** MW.1750: in the window the outer walls of a room layout are the Wall tool's exterior type, as the window "Lay out these rooms" takes them. */
const windowWall = (ed) => { try { const k = typeof window !== 'undefined' ? window.bimcraftPlan?.state?.wall?.typeKey : null; return k && wallTypes(writer(ed)).some((x) => x.key === k && x.exterior) ? k : undefined; } catch (e) { return undefined; } };
const said = (e) => (e?.key ? t(e.key) : String(e?.message || e));

/** The level asked for: by GlobalId, then by name (any case); none = the one at 0, else the lowest. */
export function levelRef(ed, ref) {
  const L = snapshotModel(ed).levels;
  if (!L.length) throw new Error('The model has no levels (IfcBuildingStorey).');
  if (!ref) return L.find((l) => Math.abs(l.elevation) < 1) || L[0];
  const s = String(ref).trim().toLowerCase();
  const l = L.find((x) => x.guid === ref) || L.find((x) => String(x.name).toLowerCase() === s);
  if (!l) throw new Error('No level "' + ref + '". Levels: ' + L.map((x) => x.name).join(', ') + '.');
  return l;
}

/** The model laid out (model_describe's body). */
export function describeModel(ed) {
  const w = writer(ed), snap = snapshotModel(ed);
  const levels = snap.levels.map((l) => ({ name: l.name, guid: l.guid, elevation: r1(l.elevation), height: r1(l.height) }));
  const byType = {};
  for (const x of snap.walls) byType[x.typeKey || 'other'] = (byType[x.typeKey || 'other'] || 0) + 1;
  const rooms = [];
  for (const l of snap.levels) { try { for (const r of loopsOf(ed, l.id).rooms || []) rooms.push({ level: l.name, area: r1(area(r.poly) / 1e6), areaUnit: 'm²' }); } catch (e) { /* a level the tools cannot read */ } }
  let grids = [], columns = 0, ramps = 0, floors = 0, site = null;
  try { grids = readGrids(w).flatMap((g) => g.axes.map((x) => x.tag)); } catch (e) { /* none */ }
  try { columns = readColumns(w).length; } catch (e) { /* none */ }
  try { ramps = readRamps(w).length; } catch (e) { /* none */ }
  try { floors = readDrawnFloors(w).length; } catch (e) { /* none */ }
  try { const s = readSite(w); site = s ? { outline: s.points.length >= 3, area: s.points.length >= 3 ? r1(area(s.points) / 1e6) : null } : null; } catch (e) { /* none */ }
  let pictures = [];
  try { pictures = readPictures(w).map((p) => ({ guid: p.guid, name: p.name, level: snap.levels.find((l) => l.id === p.storey)?.name ?? null, width_mm: r1(p.w * p.mmPerPx), height_mm: r1(p.h * p.mmPerPx), center: [r1(p.x), r1(p.y)], angle: r1(p.angle) })); } catch (e) { /* none */ }
  return { ...(pictures.length ? { pictures } : {}),
    units: 'mm', schema: snap.v4 ? 'IFC4' : 'IFC2X3', levels,
    walls: { count: snap.walls.length, byType },
    doors: snap.openings.filter((o) => o.kind === 'door').length, windows: snap.openings.filter((o) => o.kind === 'window').length,
    rooms, floorsByOutline: floors, ramps, grids, columns, site,
    types: { walls: WALL_TYPES.map((x) => x.key), doors: DOOR_TYPES.map((x) => x.key), windows: WINDOW_TYPES.map((x) => x.key) },
  };
}

/** Where an element's property `name` lives: its own sets first (set name optional), then its type's. → ref or null. */
export function propRef(ed, id, set, name) {
  const api = ed.api, mid = ed.mid, lc = (x) => String(x ?? '').toLowerCase();
  ed.index();
  const look = (psetId, fromType) => {
    const ps = api.GetLine(mid, psetId, false);
    if (!ps || !ps.HasProperties || (set && lc(val(ps.Name)) !== lc(set))) return null;
    for (const h of ps.HasProperties) { const p = api.GetLine(mid, h.value, false); if (p && lc(val(p.Name)) === lc(name)) return { psetId, propId: h.value, fromType, setName: val(ps.Name), propName: val(p.Name), single: !!p.NominalValue }; }
    return null;
  };
  for (const [psetId, rels] of ed.relsByPset) {
    if (!rels.some((rid) => (api.GetLine(mid, rid, false).RelatedObjects || []).some((h) => h.value === id))) continue;
    const r = look(psetId, false);
    if (r) return r;
  }
  for (const rid of idsOf(api, mid, 'IFCRELDEFINESBYTYPE')) {
    const rel = api.GetLine(mid, rid, false);
    if (!(rel.RelatedObjects || []).some((h) => h.value === id) || !rel.RelatingType) continue;
    for (const h of api.GetLine(mid, rel.RelatingType.value, false)?.HasPropertySets || []) { const r = look(h.value, true); if (r) return r; }
  }
  return null;
}

/** GlobalId → line id over every product of the model (the writer's byGuid knows only the Draw tools' classes). */
export function productIds(ed) {
  const out = new Map();
  for (const id of idsOf(ed.api, ed.mid, 'IFCPRODUCT', true)) { const g = val(ed.api.GetLine(ed.mid, id, false)?.GlobalId); if (g) out.set(g, id); }
  return out;
}

/** BimCraft's drawn elements by kind (the Draw module changes them so rooms, joins and framing follow). */
function drawnKinds(ed) {
  const w = writer(ed), snap = snapshotModel(ed);
  let derived = new Set();
  try { const d = readDerived(w); derived = new Set([...d.spaces, ...d.floors, ...d.ceilings, ...d.roofs].map((x) => x.guid)); } catch (e) { /* none */ }
  return { walls: new Set(snap.walls.map((x) => x.guid)), openings: new Set(snap.openings.map((o) => o.guid)), derived };
}

/** Move elements' placements by d (mm, world axes): the delta turned into each placement's parent axes. One journaled op. */
const movePlacements = (list, d) => op((w) => {
  const moved = [];
  for (const { guid: g, id } of list) {
    const el = id ? w.api.GetLine(w.mid, id, false) : null;
    const lp = el?.ObjectPlacement?.value;
    if (!lp) throw new Error(g + ' has no placement that can be moved.');
    const L = w.touch(lp);
    const rp = L.RelativePlacement ? w.api.GetLine(w.mid, L.RelativePlacement.value, false) : null;
    const loc = rp?.Location ? w.api.GetLine(w.mid, rp.Location.value, false) : null;
    const c = (loc?.Coordinates || []).map((x) => Number(val(x)));
    if (!rp || c.length !== 3 || c.some((x) => !Number.isFinite(x))) throw new Error(g + ' is not placed in 3D coordinates (a grid or 2D placement): it cannot be moved here.');
    let dl = d;
    if (L.PlacementRelTo) { const M = w.api.GetWorldTransformMatrix(w.mid, L.PlacementRelTo.value); dl = [M[0] * d[0] + M[1] * d[1] + M[2] * d[2], M[4] * d[0] + M[5] * d[1] + M[6] * d[2], M[8] * d[0] + M[9] * d[1] + M[10] * d[2]]; }
    const pt = w.point3(c[0] + w.u(dl[0]), c[1] + w.u(dl[1]), c[2] + w.u(dl[2]));
    const rp2 = w.make('IFCAXIS2PLACEMENT3D', w.H(pt), rp.Axis ? w.H(rp.Axis.value) : null, rp.RefDirection ? w.H(rp.RefDirection.value) : null);
    L.RelativePlacement = w.H(rp2);
    w.write(L);
    moved.push(id);
  }
  return { id: moved[0] ?? null, ids: moved };
});

const PROGRAM = { type: 'array', minItems: 1, maxItems: 200, description: 'The room program: rows of name, count and area_m2 (square meters per room); ground: true puts those rooms on the ground floor.',
  items: { type: 'object', additionalProperties: false, required: ['area_m2'], properties: { name: { type: 'string', maxLength: 60, description: 'Room name, for example Office.' }, count: { type: 'integer', minimum: 1, maximum: 1000, description: 'How many of this room (default 1).' },
    area_m2: { type: 'number', minimum: 0.5, maximum: 100000, description: 'Area of one room in square metres.' }, ground: { type: 'boolean', description: 'Keep these rooms on the ground floor.' } } } };
const MASSING_ARGS = {
  program: PROGRAM,
  envelope: { type: 'array', minItems: 3, maxItems: 1000, description: 'The buildable outline: points [x, y] in millimeters (the setback polygon from the zoning study). Or give width_m and depth_m.', items: { ...XY, description: 'A corner [x, y] in millimetres.' } },
  width_m: { type: 'number', minimum: 1, maximum: 10000, description: 'Or a rectangle of this width in meters, from the origin.' }, depth_m: { type: 'number', minimum: 1, maximum: 10000, description: 'and this depth in metres.' },
  floor_height_mm: { type: 'number', minimum: 2000, maximum: 8000, description: 'Floor-to-floor height in millimetres (default 3200).' }, height_cap_mm: { type: 'number', minimum: 0, maximum: 1000000, description: 'The tallest the building may be, in millimeters; 0 or none = no cap.' },
  efficiency: { type: 'number', minimum: 0.4, maximum: 1, description: 'The share of a floor that is usable rooms; the rest is walls, stairs and corridors (default 0.8).' },
};
const massingEnvelope = (a) => (a.envelope || (a.width_m && a.depth_m ? [[0, 0], [a.width_m * 1000, 0], [a.width_m * 1000, a.depth_m * 1000], [0, a.depth_m * 1000]] : null));
const massingFor = (a) => {
  const env = massingEnvelope(a);
  if (!env) throw new Error('Give the buildable outline: envelope (points in mm) or width_m and depth_m.');
  return massingOptions({ program: a.program, envelope: env, floorHeight: a.floor_height_mm || undefined, heightCap: a.height_cap_mm || 0, efficiency: a.efficiency || undefined });
};
/** The walls whose ends moved since `before` (snapshotModel walls): what an assistant is told moved, and by how much (mm). */
function wallsMoved(before, after) {
  const was = new Map(before.map((w) => [w.guid, w])), out = [];
  for (const w of after) {
    const o = was.get(w.guid);
    if (!o) continue;
    const da = Math.hypot(w.a[0] - o.a[0], w.a[1] - o.a[1]), db = Math.hypot(w.b[0] - o.b[0], w.b[1] - o.b[1]);
    if (da < 0.01 && db < 0.01) continue;
    out.push({ guid: w.guid, ...(da >= 0.01 ? { a: { from: o.a.map(r1), to: w.a.map(r1), by_mm: r1(da) } } : {}), ...(db >= 0.01 ? { b: { from: o.b.map(r1), to: w.b.map(r1), by_mm: r1(db) } } : {}), length: r1(w.len) });
  }
  return out;
}
/** A drawn wall of the snapshot by GlobalId, or a plain refusal. */
const drawnWall = (snap, guid) => { const w = snap.walls.find((x) => x.guid === guid); if (!w) throw new Error('No wall with GlobalId ' + guid + ' that the Draw tools know (see walls_list). Nothing changed.'); return w; };
/** left / right (seen going from the wall's start to its end) / center, or near: the face nearest `line`. */
function faceNear(wall, face, line) {
  if (face !== 'near') return face;
  const l = Math.hypot(line.u[0], line.u[1]) || 1, u = [line.u[0] / l, line.u[1] / l];
  const off = (f) => { const p = lineOfWall(wall, f).p; return Math.abs((p[0] - line.p[0]) * -u[1] + (p[1] - line.p[1]) * u[0]); };
  return off('left') <= off('right') ? 'left' : 'right';
}
const FACES = ['near', 'left', 'right', 'center'];

export function modelTools(env) {
  // every edit tool records its step in the model's journal, in the same undo step (step-journal.js; env.journal() === false: not)
  return rawModelTools(env).map((d) => (d.group === 'edit' ? withBuildErrors(env, journaled(env, d)) : d));
}

/** MW.1628: the answer of an edit says which build errors it left: errors (the new ones) and errorsBefore (how many there were). Outside
 *  journaled(), so they are not kept in the model. A batch checks once at its end (ctx.batch); a trial run is not checked. Nothing is refused. */
function withBuildErrors(env, tool) {
  if (tool.name === 'selection_set') return tool;
  return {
    ...tool,
    run: async (args, ctx) => {
      const skip = ctx?.batch || ctx?.preview || args?.dryRun || args?.dry_run;
      const ed = skip ? null : env.ed?.();
      let before = null;
      if (ed) { try { before = checkBuild(ed); } catch (e) { console.warn('build errors', e); } }
      const result = await tool.run(args, ctx);
      if (!before || env.ed() !== ed || !result || typeof result !== 'object' || Array.isArray(result) || 'errors' in result) return result;
      try { return { ...result, errors: newErrors(before, checkBuild(ed)), errorsBefore: before.length }; } catch (e) { console.warn('build errors', e); return result; }
    },
  };
}

function rawModelTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new Error('No IFC model is open in BimCraft.'); return ed; };
  /** One undo step; a model op's refusal comes back as its sentence (nothing changed). */
  const edit = async (label, op) => { try { return await env.apply(label, op); } catch (e) { throw new Error(said(e)); } };
  // 0.10 BK.44: the massing options kept in the open model, by set (none open: an empty list)
  const keptOptions = () => { const ed = env.ed(); if (!ed) return []; try { return readOptionSets(new ModelWriter(ed.W, ed.api, ed.mid)).map((s) => ({ set: s.set, options: s.options.map((o) => ({ guid: o.guid, name: o.option, current: o.current, floors: o.floors, height_mm: o.height, footprint_m2: o.footprint_m2, gross_m2: o.gross_m2, volume_m3: o.volume_m3, envelope_m2: o.envelope_m2, simplified: o.simplified })) })); } catch (e) { return []; } };
  const guidsOf = (r) => [...(r?.made?.keys?.() || [])];
  /** A door or window size the file does not have yet is named in the display unit, as the Door and Window tools name it (mui-tools.js); with no window to say the unit: whole mm.
   *  `family`: when a size of it already reads so (3'-0" is 914.4 mm; an assistant gives 914), whole mm too, so that the list tells the two apart. */
  const sizeName = (v, family = '') => {
    const u = env.units?.(), name = u ? fmtLen(v.Width, u) + ' × ' + fmtLen(v.Height, u) : null;
    return name && family && [...familyIndex(writer(E())).sizes.values()].some((s) => s.family === family && s.name === name) ? null : name;
  };
  return [
    {
      name: 'families_list', group: 'read', untrusted: true, title: 'List families',
      description: 'The families of the open model that can be saved on their own: name, kind, and their sizes with each size\'s values (lengths in millimetres) and how many are placed. family_export saves one size as GLB or STEP.',
      run: async () => {
        const ed = E(), X = await import('./family-export.js'), { familyWriter } = await import('./family-ops.js');
        const w = new ModelWriter(ed.W, ed.api, ed.mid);
        familyWriter(w);
        return { untrusted: true, families: X.exportableFamilies(w).map((f) => ({ name: f.name, kind: f.kind, host: f.host, sizes: f.sizes.map((z) => ({ name: z.name, values: z.values, placed: z.count })) })) };   // MW.1622
      },
    },
    {
      name: 'model_describe', group: 'read', untrusted: true, title: 'Describe the model',
      description: 'The open BimCraft model in millimetres: its levels (name, GlobalId, elevation, height), walls by type, doors, windows, rooms with their areas, floors drawn by outline, ramps, grid line tags, columns and the site; also the wall, door and window types walls_add and opening_add take.',
      run: () => describeModel(E()),
    },
    {
      name: 'walls_list', group: 'read', untrusted: true, title: 'List walls',
      description: 'The walls on a level that BimCraft\'s Draw tools can change: GlobalId, start and end (mm, in the level\'s plan), type, thickness, height, length, and the doors and windows in each.',
      inputSchema: obj({ level: LEVEL }),
      run: (a) => {
        const ed = E(), l = levelRef(ed, a.level), snap = snapshotModel(ed);
        const walls = snap.walls.filter((x) => x.storey === l.id);
        return { level: l.name, walls: walls.slice(0, LIMIT).map((x) => ({ guid: x.guid, a: x.a.map(r1), b: x.b.map(r1), type: x.typeKey, thickness: r1(x.t), ...(x.ts ? { thicknessStart: r1(x.ts), thicknessEnd: r1(x.te), thicknessNote: 'thickness is the mean of the two ends' } : {}), height: r1(x.height), length: r1(x.len),
          openings: snap.openings.filter((o) => o.wall === x.id).map((o) => ({ guid: o.guid, kind: o.kind, type: o.typeKey, offset: r1(o.offset), width: r1(o.width), height: r1(o.height) })) })) };
      },
    },
    {
      name: 'walls_add', group: 'edit', rollbackPreview: true, title: 'Add walls',
      description: 'Walls along points (mm, in the level\'s plan) on a level, joined to each other and to the walls there; rooms, floors and roofs follow as with the Wall tool. closed: true runs the last wall back to the first point. Type: one of model_describe\'s wall types (default ext-2x6). Height: mm, or leave it out to run up to the level above (the level\'s height on the top level). One undo step.',
      inputSchema: obj({ level: LEVEL, points: { description: 'Corner points [x, y] in millimetres, in the level\'s plan (at least 2).', type: 'array', items: XY, minItems: 2, maxItems: 500 }, closed: { description: 'true joins the last point back to the first (default false).', type: 'boolean' }, type: { description: 'Wall type key (ext-2x6, int-2x4, brick-2x4, cmu-8, concrete-200 …).', type: 'string', enum: WALL_TYPES.map((x) => x.key) }, height: { description: 'Wall height in millimetres (default: the level\'s height).', type: 'number', minimum: 100, maximum: 100000 } }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelRef(ed, a.level), L = snapshotModel(ed).levels, above = L[L.findIndex((x) => x.id === l.id) + 1];
        const pts = a.closed && a.points.length >= 3 ? [...a.points, a.points[0]] : a.points;
        const segs = [];
        for (let i = 0; i + 1 < pts.length; i++) if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) >= 1) segs.push({ a: pts[i], b: pts[i + 1] });
        if (!segs.length) throw new Error('The points make no wall (each wall needs two points at least 1 mm apart).');
        const top = a.height ? { height: a.height } : above ? { topLevel: above.guid } : { height: l.height };
        const r = await edit('add ' + segs.length + (segs.length > 1 ? ' walls' : ' wall'), drawWalls({ storey: l.guid, segs, typeKey: a.type || WALL_TYPES[0].key, ...top }));
        return { level: l.name, walls: guidsOf(r) };
      },
    },
    {
      name: 'opening_add', group: 'edit', rollbackPreview: true, title: 'Add a door or window',
      description: 'A door or window in a wall (its GlobalId from walls_list or walls_add): type from model_describe (default a single door / a fixed window), offset = mm from the wall\'s start to the opening\'s near edge (default: the middle), width and height in mm (default: the type\'s), sill for windows. Refused if it does not fit. One undo step.',
      inputSchema: obj({ wall: { description: 'The wall\'s GlobalId, from walls_list or walls_add.', type: 'string', minLength: 1, maxLength: 64 }, kind: { description: 'door or window.', type: 'string', enum: ['door', 'window'] }, type: { description: 'Opening type key (door-single, door-double, door-sliding … or a window type).', type: 'string', enum: [...DOOR_TYPES, ...WINDOW_TYPES].map((x) => x.key) }, offset: { description: 'Millimeters from the wall\'s start to the opening\'s near edge.', type: 'number', minimum: 0 }, width: { description: 'Opening width in millimetres.', type: 'number', minimum: 100, maximum: 20000 }, height: { description: 'Opening height in millimetres.', type: 'number', minimum: 100, maximum: 20000 }, sill: { description: 'Sill height above the floor in millimeters (windows).', type: 'number', minimum: 0, maximum: 20000 } }, ['wall', 'kind']),
      run: async (a) => {
        const ed = E();
        if (!readWalls(writer(ed)).some((x) => x.guid === a.wall)) throw new Error('No wall with GlobalId ' + a.wall + ' that the Draw tools know (see walls_list).');
        const typeKey = a.type || (a.kind === 'door' ? DOOR_TYPES[0].key : WINDOW_TYPES[0].key);
        const type = [...DOOR_TYPES, ...WINDOW_TYPES].find((x) => x.key === typeKey);
        if (type.kind !== a.kind) throw new Error(typeKey + ' is a ' + type.kind + ' type, not a ' + a.kind + '.');
        const r = await edit('add a ' + a.kind, placeOpening({ wall: a.wall, typeKey, offset: a.offset, width: a.width, height: a.height, sill: a.kind === 'window' ? a.sill : 0, sizeName: sizeName({ Width: a.width || type.width, Height: a.height || type.height }, typeKey) }));
        return { [a.kind]: guidsOf(r)[0] || null };
      },
    },
    {
      name: 'floor_add', group: 'edit', rollbackPreview: true, title: 'Add a floor',
      description: 'A floor or slab of any outline (mm, in the level\'s plan; at least three corners, not crossing itself) on a level: kind concrete | wood, use floor | slab, thickness in mm (default the kind\'s), offset = its top above the level (mm). One undo step.',
      inputSchema: obj({ level: LEVEL, points: { description: 'Outline corners [x, y] in millimetres, in the level\'s plan (at least 3).', type: 'array', items: XY, minItems: 3, maxItems: 500 }, kind: { description: 'concrete or wood.', type: 'string', enum: ['concrete', 'wood'] }, use: { description: 'floor or slab.', type: 'string', enum: ['floor', 'slab'] }, thickness: { description: 'Thickness in millimetres.', type: 'number', minimum: 10, maximum: 3000 }, offset: { description: 'Vertical offset from the level in millimeters (negative = below).', type: 'number', minimum: -10000, maximum: 10000 } }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelRef(ed, a.level);
        const pr = polyProblem(a.points);
        if (pr) throw new Error(t(pr));
        const r = await edit('add a floor', placeDrawnFloor({ storey: l.guid, points: a.points, kind: a.kind || 'concrete', use: a.use || 'floor', ...(a.thickness ? { thickness: a.thickness } : {}), offset: a.offset || 0 }));
        return { level: l.name, floor: guidsOf(r)[0] || null };
      },
    },
    {
      name: 'levels_add', group: 'edit', rollbackPreview: true, title: 'Add levels',
      description: 'Levels at these heights above the lowest level (mm); a height a level already has is skipped. Names follow the model\'s ("Level 3"). One undo step.',
      inputSchema: obj({ elevations: { description: 'Heights above the lowest level, in millimeters.', type: 'array', items: { type: 'number', minimum: -100000, maximum: 1000000 }, minItems: 1, maxItems: 200 } }, ['elevations']),
      run: async (a) => {
        const r = await edit('add levels', addLevels({ elevations: a.elevations }));
        return { levels: snapshotModel(E()).levels.map((l) => ({ name: l.name, guid: l.guid, elevation: r1(l.elevation) })), made: guidsOf(r) };
      },
    },
    {
      name: 'level_set', group: 'edit', rollbackPreview: true, title: 'Change a level',
      description: 'Rename a level, move it to another elevation or change its height, as the Levels panel does: walls on it and walls that run up to it follow. level: its name or GlobalId. elevation: millimeters, as model_describe reports it. shift_above (default true) moves the levels above by the same amount. One undo step.',
      inputSchema: obj({ level: LEVEL, name: { description: 'New name.', type: 'string', minLength: 1, maxLength: 100 }, elevation: { description: 'New elevation in millimetres.', type: 'number', minimum: -100000, maximum: 1000000 }, height: { description: 'New floor-to-floor height in millimetres.', type: 'number', minimum: 100, maximum: 100000 }, shift_above: { description: 'Move the levels above with it (default true).', type: 'boolean' } }, ['level']),
      run: async (a) => {
        const ed = E(), l = levelRef(ed, a.level);
        if (a.name === undefined && a.elevation === undefined && a.height === undefined) throw new Error('Say what changes: name, elevation or height.');
        await edit('change a level', changeLevel(l.guid, { name: a.name, elevation: a.elevation, height: a.height, shiftAbove: a.shift_above !== false }));
        return { levels: snapshotModel(E()).levels.map((x) => ({ name: x.name, guid: x.guid, elevation: r1(x.elevation), height: r1(x.height) })) };
      },
    },
    {
      name: 'model_errors_check', group: 'read', untrusted: true, title: 'Check for build errors',
      description: 'The build errors in the open model: zero_size (an element with no thickness, height, length or area), opening_off_wall (a door or window that does not fit its wall or overlaps another), levels_same_height, walls_overlap (two walls of one level over each other for more than 50 mm; joins at ends, stacked walls and walls of other design options or phases are not errors). Each has the GlobalIds, the figures in millimetres, a sentence and fix: the tool and arguments that would correct it. Only elements made with BimCraft\'s tools are checked. Changes nothing.',
      inputSchema: obj({ level: LEVEL, kinds: { type: 'array', items: { type: 'string', enum: BUILD_ERROR_KINDS }, maxItems: 4, description: 'Only these kinds (default all).' }, limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'How many to list (default 100).' } }),
      run: (a) => {
        const ed = E(), l = a.level ? levelRef(ed, a.level) : null;
        const all = buildErrors(ed, { only: a.kinds || null, storeys: l ? new Set([l.id]) : null }), n = a.limit || 100;
        return { untrusted: true, count: all.length, errors: all.slice(0, n), ...(all.length > n ? { truncated: true } : {}), ...(l ? { level: l.name } : {}) };
      },
    },
    {
      name: 'model_audit', group: 'read', untrusted: true, title: 'Audit the model',
      description: 'Runs the Audit on the open model and returns its findings: rooms, tags, clashes, interfaces, verification, roof cover, room area and likely (Likely mistakes: glass as a solid block, a solid mass where rooms would be, doors, windows, walls, columns, beams, stairs, slabs and rooms of an unlikely size, and parts past the outside walls; the limits and the findings marked Meant are those kept in the model). Run it after building. The findings are advice: nothing is changed or refused.',
      inputSchema: obj({ sets: { type: 'array', items: { type: 'string', enum: RULE_SETS }, maxItems: RULE_SETS.length, description: 'Only these rule sets (default all).' }, limit: { type: 'integer', minimum: 1, maximum: 400, description: 'How many findings to list (default 100).' } }),
      run: async (a) => {
        const ed = E();
        let model = env.model?.() || null;
        // with no window the drawn model is built from the open file, as the check command does
        if (!model) model = (await (await import('./check-run.js')).openContext({ ifc: ed.api, mid: ed.mid, editor: async () => ed }, null)).model;
        const sets = a.sets?.length ? RULE_SETS.filter((s) => a.sets.includes(s)) : RULE_SETS;
        const r = (await import('./audit-bim.js')).runAudit({ ed, model, sets, table: undefined, units: env.units?.() || 'mm' });
        const n = a.limit || 100;
        return { untrusted: true, count: r.problems.length, sets: r.summary.map((x) => ({ set: x.set, checked: x.checked, found: x.found, ...(x.meant ? { meant: x.meant } : {}) })),
          findings: r.problems.slice(0, n).map((p) => ({ code: p.code, severity: p.severity, text: p.text, about: (p.about || []).map((x) => ({ guid: x.id, label: x.label })) })),
          ...(r.problems.length > n ? { more: r.problems.length - n } : {}) };
      },
    },
    {
      name: 'grid_add', group: 'edit', rollbackPreview: true, title: 'Add grid lines',
      description: 'Grid lines laid out as Build › Grid does: numbered lines (u: count and spacing in mm, a number or one per bay) and lettered lines (v), from an origin (mm, in the level\'s plan), turned by angle (degrees), each running extend mm past the last crossing. Added to the model\'s grid (one per building). One undo step.',
      inputSchema: obj({ level: LEVEL, origin: { ...XY, description: 'Where the grid starts [x, y], in millimeters.' }, angle: { description: 'Rotation of the grid in degrees.', type: 'number', minimum: -360, maximum: 360 },
        u: { ...obj({ count: { type: 'integer', minimum: 0, maximum: 100 }, spacing: { anyOf: [{ type: 'number', minimum: 100 }, { type: 'array', items: { type: 'number', minimum: 100 }, maxItems: 100 }] } }, ['count']), description: 'Lines in the first direction: count and spacing (millimeters, one value or a list).' },
        v: { ...obj({ count: { type: 'integer', minimum: 0, maximum: 100 }, spacing: { anyOf: [{ type: 'number', minimum: 100 }, { type: 'array', items: { type: 'number', minimum: 100 }, maxItems: 100 }] } }, ['count']), description: 'Lines in the second direction: count and spacing (millimeters, one value or a list).' },
        extend: { description: 'How far the lines run past the last crossing, in millimeters.', type: 'number', minimum: 0, maximum: 20000 } }),
      run: async (a) => {
        const ed = E(), l = levelRef(ed, a.level);
        const axes = gridLayout({ origin: a.origin || [0, 0], angle: a.angle || 0, u: a.u || {}, v: a.v || {}, extend: a.extend ?? 1500 });
        if (!axes.length) throw new Error('Say how many lines: u.count and / or v.count.');
        await edit('add grid lines', placeGrid({ storey: l.guid, axes }));
        return { lines: readGrids(writer(ed)).flatMap((g) => g.axes.map((x) => x.tag)) };
      },
    },
    {
      name: 'phase_describe', group: 'read', title: 'Describe renovation phases', untrusted: true,
      description: 'Counts the elements marked existing, to demolish and new (the CadCraft_Phase property) and lists their GlobalIds, up to the limit for each phase. Elements with no phase are not listed: they count as new once a model is phased. Use phase_set to change a phase.',
      inputSchema: obj({ limit: { type: 'integer', minimum: 1, maximum: 500, description: 'How many GlobalIds to list for each phase (default 100).' } }),
      run: (a) => {
        const g = phaseGuids(writer(E())), n = a.limit || 100;
        return { counts: { existing: g.existing.length, demolish: g.demolish.length, new: g.new.length }, existing: g.existing.slice(0, n), demolish: g.demolish.slice(0, n), new: g.new.slice(0, n),
          note: 'Doors and windows follow their wall when a wall is phased; phase_set changes this.' };
      },
    },
    {
      name: 'phase_set', group: 'edit', rollbackPreview: true, title: 'Set the renovation phase',
      description: 'Mark elements (by GlobalId) as existing, demolish or new, or clear the phase. The doors and windows of a wall follow it unless hosted is false. One undo step.',
      outputSchema: { type: 'object', properties: { phase: { type: 'string' }, elements: { type: 'integer', description: 'Elements whose phase changed.' }, hosted: { type: 'integer', description: 'Doors and windows that followed their wall.' }, cleared: { type: 'integer', description: 'Phases taken off (phase clear).' } } },
      inputSchema: obj({ guids: { type: 'array', items: { type: 'string', minLength: 1, maxLength: 64 }, minItems: 1, maxItems: 5000, description: 'GlobalIds of the elements, from bim_elements_find.' }, phase: { type: 'string', enum: [...PHASES, 'clear'], description: 'existing, demolish or new; clear takes the phase off.' }, hosted: { type: 'boolean', description: 'Doors and windows of a wall follow the wall (default true).' } }, ['guids', 'phase']),
      run: async (a) => {
        const r = await edit('set phase ' + a.phase, phaseOp(a.guids, a.phase === 'clear' ? null : a.phase, { hosted: a.hosted !== false }));
        return { phase: a.phase, elements: r.counts.elements, hosted: r.counts.hosted, cleared: r.counts.cleared };
      },
    },
    {
      name: 'furniture_add', group: 'edit', rollbackPreview: true, title: 'Furnish a room',
      description: 'Places starter furniture in a room by rules (beds, sofas, wardrobes, desks with their chairs, tables, kitchen and bathroom pieces against the walls, clear of doors and windows) for renderings. Returns what was placed and what did not fit. The layout is a default for the person to review, not a design.',
      outputSchema: { type: 'object', properties: { room: {}, kind: { type: 'string' }, guessedKind: { type: ['boolean', 'null'] }, area_m2: { type: ['number', 'null'] }, placed: { type: 'array', items: { type: 'object', properties: { family: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, rot: { type: 'number' } } } }, skipped: { type: 'array', items: { type: 'object', properties: { family: { type: 'string' }, why: { type: 'string' } } } }, note: { type: 'string' } } },
      inputSchema: obj({ level: LEVEL, room: { type: 'integer', minimum: 0, maximum: 10000, description: 'The room by its index in the model_describe rooms list of the level.' }, at: { ...XY, description: 'Or a point [x, y] inside the room, in millimeters in the level\'s plan.' }, kind: { type: 'string', enum: FURNISH_KINDS, description: 'What the room is for; without it the kind is guessed from the size and the result says so.' } }),
      run: async (a) => {
        const ed = E(), l = levelRef(ed, a.level);
        if (a.room === undefined && !a.at) throw new Error('Say which room: room (its index from model_describe) or at [x, y] inside it, in mm.');
        const plan = furnishPlan(ed, { storey: l.guid, room: a.room ?? null, at: a.at || null, kind: a.kind || null });
        if (plan.error) throw new Error('No room there on level ' + l.name + ' (' + plan.rooms + ' rooms found). Check model_describe for the rooms and their indexes.');
        if (!plan.placements.length) throw new Error('Nothing fits in this room as ' + plan.kind + ': ' + plan.skipped.map((s) => s.family).join(', ') + '. Try another kind, or the room is too small.');
        await edit('furnish room', furnishOp(l.guid, plan.placements));
        return { room: plan.room, kind: plan.kind, guessedKind: plan.guessed, area_m2: plan.area_m2, placed: plan.placements.map((p) => ({ family: p.family, x: p.x, y: p.y, rot: p.rot })), skipped: plan.skipped,
          note: 'Defaults for the person to review: furnishing is a rule-based layout, not a design.' };
      },
    },
    {
      name: 'building_generate', group: 'edit', rollbackPreview: true, title: 'Build a building from numbers',
      description: 'A whole building from a few numbers, in one undo step: levels, a wall on every side of the footprint on every level, a floor under each level and a roof. The footprint is a rectangle, L, T or U from width and depth (the outside face of the walls), or your own corner points. In a model that already has walls it becomes a new building with its own levels (give `at` so it does not stand on the first one). All lengths in millimetres, pitch in degrees.',
      inputSchema: obj({ shape: { type: 'string', enum: SHAPES, description: 'Footprint shape (default rect).' }, width: { type: 'number', minimum: 1000, maximum: 1000000, description: 'Along X (default 12000).' }, depth: { type: 'number', minimum: 1000, maximum: 1000000, description: 'Along Y (default 8000).' },
        wing_width: { type: 'number', minimum: 500, maximum: 1000000, description: 'L, T, U: width of a wing (default a third of the width).' }, wing_depth: { type: 'number', minimum: 500, maximum: 1000000, description: 'L, T, U: depth of the bar the wings grow from (default half the depth).' },
        points: { type: 'array', items: XY, minItems: 3, maxItems: 200, description: 'Your own footprint corners instead of a shape.' }, floors: { type: 'integer', minimum: 1, maximum: 200, description: 'Default 2.' }, floor_height: { type: 'number', minimum: 1000, maximum: 100000, description: 'Default 3000.' },
        roof: { type: 'string', enum: ROOF_KINDS, description: 'Default gable (ridge along the long side).' }, pitch: { type: 'number', minimum: 1, maximum: 75, description: 'Degrees (default 30).' }, overhang: { type: 'number', minimum: 0, maximum: 5000, description: 'Default 300.' },
        wall_type: { type: 'string', enum: WALL_TYPES.map((x) => x.key), description: 'Default ext-2x6.' }, at: { ...XY, description: 'Where the footprint\'s corner stands (default 0, 0).' } }),
      outputSchema: { type: 'object', properties: { levels: { type: 'array', items: { type: 'string' } }, walls: { type: 'integer' }, floors: { type: 'integer' }, roofs: { type: 'integer' }, footprint_m2: { type: 'number' } } },
      run: async (a) => {
        const o = generateBuilding({ shape: a.shape, width: a.width, depth: a.depth, wingWidth: a.wing_width, wingDepth: a.wing_depth, points: a.points, floors: a.floors, floorHeight: a.floor_height, roof: a.roof, pitch: a.pitch, overhang: a.overhang, wallType: a.wall_type, at: a.at });
        await edit('build a building from numbers', o);
        const m = o.result();
        return { levels: m.levels.map((l) => l.name), walls: m.walls.length, floors: m.floors.length, roofs: m.roofs.length, footprint_m2: r1(area(m.pts) / 1e6) };
      },
    },
    {
      name: 'rooms_layout', group: 'edit', rollbackPreview: true, title: 'Lay out rooms from a list',
      description: 'A one-floor plan in a rectangle from a list of rooms, in one undo step: outer walls, inner walls, a door into every room, an outside door on the entrance room, and each room named. Give each room an area_m2, or width_mm and depth_mm (inside sizes; a room may be turned a quarter turn). Areas are kept within 5 %, typed proportions within 10 %, rooms given by area no longer than 2.5 times their width; rooms that miss are listed in `outside`. The outline is sized from the list (about 3:2) unless you give one (outside of the walls). preview: true returns the plan and places nothing. Not done: rooms that must touch named rooms, corridors made on purpose, other outline shapes, several floors, stairs, windows.',
      inputSchema: obj({
        rooms: { type: 'array', minItems: 1, maxItems: 60, description: 'The rooms. count makes "Bedroom 1", "Bedroom 2".', items: { type: 'object', additionalProperties: false, required: ['name'], properties: {
          name: { type: 'string', minLength: 1, maxLength: 80, description: 'Room name.' }, count: { type: 'integer', minimum: 1, maximum: 60, description: 'How many (default 1).' },
          area_m2: { type: 'number', minimum: 0.5, maximum: 10000, description: 'Inside area of one room, square metres.' }, width_mm: { type: 'number', minimum: 500, maximum: 200000, description: 'Or its inside width, millimetres,' }, depth_mm: { type: 'number', minimum: 500, maximum: 200000, description: 'and inside depth.' } } } },
        outline: { type: 'object', additionalProperties: false, required: ['width_mm', 'depth_mm'], description: 'The rectangle outside the walls, when it is given.', properties: { width_mm: { type: 'number', minimum: 1000, maximum: 1000000, description: 'Along X.' }, depth_mm: { type: 'number', minimum: 1000, maximum: 1000000, description: 'Along Y.' } } },
        entrance: { type: 'string', maxLength: 80, description: 'The room with the outside door (default: a hall, entry, lobby or corridor, else the largest).' },
        level: LEVEL, at: { ...XY, description: 'Where the outline\'s lower left corner stands, millimetres (default 0, 0).' },
        outer_wall_type: { type: 'string', enum: WALL_TYPES.map((x) => x.key), description: 'Default ext-2x6; in the window, the Wall tool\'s exterior type.' }, wall_type: { type: 'string', enum: WALL_TYPES.map((x) => x.key), description: 'Inner walls (default int-2x4).' },
        door_type: { type: 'string', enum: DOOR_TYPES.map((x) => x.key), description: 'Default door-single.' },
        preview: { type: 'boolean', description: 'true = return the plan and place nothing.' }, overlap: { type: 'boolean', description: 'true = place even where walls of the level already stand inside the outline.' },
      }, ['rooms']),
      outputSchema: { type: 'object', properties: { level: { type: 'string' }, preview: { type: 'boolean' }, outline: { type: 'object' }, rooms: { type: 'array', items: { type: 'object' } }, walls: { type: 'array', items: { type: 'string' } }, doors: { type: ['array', 'integer'] }, outside: { type: 'array', items: { type: 'string' } }, unreached: { type: 'array', items: { type: 'string' } }, tolerance: { type: 'object' } } },
      run: async (a, ctx) => {
        const ed = E(), l = levelRef(ed, a.level);
        const opts = { storey: l.guid, rooms: a.rooms.map((r) => ({ name: r.name, count: r.count, area: r.area_m2, width: r.width_mm, depth: r.depth_mm })), outline: a.outline ? { width: a.outline.width_mm, depth: a.outline.depth_mm } : null,
          entrance: a.entrance || '', outerType: a.outer_wall_type || windowWall(ed), innerType: a.wall_type, doorType: a.door_type, at: a.at || [0, 0], overlap: !!a.overlap, sizeName };
        let plan;
        try { plan = planForModel(writer(ed), opts).plan; } catch (e) { throw new Error(e?.key ? t(e.key, errorFill(e.fill, (v) => v + ' m²')) : String(e?.message || e)); }
        const r2m = (v) => Math.round(v * 100) / 100, there = wallsInside(writer(ed), l.guid, opts.at, plan.outline);
        const rows = plan.rooms.map((r) => ({ name: r.name, asked_m2: r2m(r.asked.area), given_m2: r2m(r.given.area), ...(r.asked.width ? { asked_width_mm: Math.round(r.asked.width * 1000), asked_depth_mm: Math.round(r.asked.depth * 1000) } : {}), given_width_mm: Math.round(r.given.width * 1000), given_depth_mm: Math.round(r.given.depth * 1000), within: r.within }));
        const out = { level: l.name, outline: { width_mm: Math.round(plan.outline.width * 1000), depth_mm: Math.round(plan.outline.depth * 1000), sized_from_list: plan.outline.auto }, outside: plan.outside, unreached: plan.unreached, tolerance: { area_percent: plan.tolerance.area * 100, proportion_percent: plan.tolerance.proportion * 100, longest_to_shortest_side: plan.tolerance.side } };
        if (a.preview || ctx?.preview) return { ...out, preview: true, rooms: rows, walls: [], doors: plan.doors.length, walls_on_level_inside: there };
        if (there && !opts.overlap) throw new Error(t('roomplan.err.overlap', { n: there }));
        const o = placeRoomPlan(opts);
        await edit('lay out ' + rows.length + ' rooms', o);
        const m = o.result();
        return { ...out, preview: false, rooms: rows.map((r, i) => ({ guid: m.rooms[i].guid, ...r })), walls: m.walls, doors: m.doors };
      },
    },
    {
      name: 'massing_describe', group: 'read', title: 'Massing options for a room program', untrusted: true,
      description: 'Works out building massing options for a room program: total net and gross area, then footprints (bar, block, tower) that fit the buildable outline under an optional height cap, each with its floors, coverage and which rooms go on which floor. Changes nothing; massing_add builds one or keeps it as an option. With a model open the answer also lists `kept`: the massing options kept in the model by set, with which is current (massing_option changes them).',
      inputSchema: obj(MASSING_ARGS, ['program']),
      run: (a) => {
        const r = massingFor(a);
        if (r.error) throw new Error(r.notes[r.notes.length - 1]);
        return { totals: r.totals, envelope_m2: r.envelope_m2, options: r.options.map((o) => ({ key: o.key, name: o.name, floors: o.floors, height_mm: o.height, footprint_m2: o.footprint_m2, gross_m2: o.gross_m2, surplus_m2: o.surplus_m2, coverage: o.coverage, fits: o.fits, stack: o.stack, notes: o.notes })), notes: r.notes, kept: keptOptions() };
      },
    },
    {
      name: 'massing_add', group: 'edit', rollbackPreview: true, title: 'Build a massing option',
      description: 'Builds one massing option from massing_describe as levels, walls round the footprint on every level and a floor slab, in one undo step. Pass the same program and outline plus the option key. The result is a starting mass for the design, not a finished building.',
      outputSchema: { type: 'object', properties: { option: { type: 'string' }, floors: { type: 'integer' }, footprint_m2: { type: 'number' }, gross_m2: { type: 'number' }, note: { type: 'string' }, kept: { type: 'array', items: { type: 'object' } } } },
      inputSchema: obj({ ...MASSING_ARGS, option: { type: 'string', minLength: 2, maxLength: 20, description: 'The option key from massing_describe, for example block2.' }, keep: { type: 'boolean', description: 'true = keep it as a massing option in the model (a building mass beside the other options) instead of building walls now.' }, set: { type: 'string', maxLength: 80, description: 'With keep: the option set\'s name (options of one set are alternatives; one is current).' } }, ['program', 'option']),
      run: async (a) => {
        const r = massingFor(a);
        const o = r.options.find((x) => x.key === a.option);
        if (!o) throw new Error('No option "' + a.option + '". The options for this program are: ' + (r.options.map((x) => x.key).join(', ') || 'none (see massing_describe notes)') + '.');
        if (a.keep) {   // 0.10 BK.44: kept beside the others as a building mass; nothing is built
          await edit('keep massing option ' + o.key, addMassOption({ set: a.set || '', name: o.name, pts: o.pts, floors: o.floors, floorHeight: o.floorHeight }));
          return { option: o.key, floors: o.floors, footprint_m2: o.footprint_m2, gross_m2: o.gross_m2, note: 'Kept as a massing option (a building mass); no walls yet. massing_option develops it or makes it current.', kept: keptOptions() };
        }
        await edit('build massing ' + o.key, buildOption(o));
        return { option: o.key, floors: o.floors, footprint_m2: o.footprint_m2, gross_m2: o.gross_m2, note: 'Walls and slabs only; no roof, stairs or rooms yet.' };
      },
    },
    {
      name: 'massing_option', group: 'edit', rollbackPreview: true, title: 'Change a kept massing option',
      description: 'Changes one massing option kept in the model (see `kept` in massing_describe): make it the current option of its set (its floors count as the floor areas; it is checked against the site boundary, building lines and servitudes), rename it, develop it into levels, walls and floor slabs, or remove it. One undo step.',
      inputSchema: obj({ guid: { type: 'string', minLength: 22, maxLength: 22, description: 'The option\'s GlobalId from `kept`.' }, action: { type: 'string', enum: ['current', 'rename', 'develop', 'remove'], description: 'What to do.' }, name: { type: 'string', minLength: 1, maxLength: 80, description: 'The new name, for rename.' } }, ['guid', 'action']),
      outputSchema: { type: 'object', properties: { action: { type: 'string' }, kept: { type: 'array', items: { type: 'object' } } } },
      run: async (a) => {
        if (a.action === 'rename' && !String(a.name || '').trim()) throw new Error('Give the new name.');
        const o = a.action === 'current' ? setCurrentOption(a.guid) : a.action === 'rename' ? renameOption(a.guid, { name: a.name }) : a.action === 'develop' ? developOption(a.guid) : removeMassOption(a.guid);
        await edit('massing option: ' + a.action, o);
        return { action: a.action, kept: keptOptions() };
      },
    },
    ...scanTools({ ...env, scan: () => (typeof window !== 'undefined' ? window.bimcraftScan?.state?.slice : null), levels: () => snapshotModel(env.ed()).levels }),   // spikes_PART_4: EG.37 phone scan to walls
    ...cloudTools({ ...env, level: levelRef, cloud: (level) => (typeof window !== 'undefined' ? window.bimcraftScan?.api.frame(level) : null) }),   // 0.17 s-3347 / s-3345: the open point cloud, and the pipe spec catalogue
    ...scanProgressTools({ ...env, progress: () => (typeof window !== 'undefined' ? window.bimcraftScanProgress : null) }),   // EG.39: the scan against the model and the 4D schedule
    ...autodimTools({ ...env, levels: () => snapshotModel(env.ed()).levels }),   // bim-model_PART_4: EG.20 dimension a plan by rules
    ...productTools(env),   // 0.12 SU.1813: replace a generic with a product (compared first) and purchase data
    ...typeSwapTools(env),   // bk-typeswap-10: swap many walls' type in one step, with the what-moved report (BK.7, BK.16)
    ...scheduleTools(env),   // bk-r3-schedules-10: schedule set-ups in the office layout, filled by the engine, exported; room finishes (BK.61, BK.39, BK.29)
    ...narrationTools(env),   // bim-model_PART_4: EG.50 narrated walkthroughs
    ...elecTools(env),   // bim-hosts-09: electrical devices for the assistant (GH.10)
    ...circuitTools(env),   // FX.480: electrical circuits as objects
    ...linkTools(env),   // FX.481: what the loaded linked models give
    ...mepInlineTools(env),   // s-3355: mep_inline_list, mep_inline_add, mep_inline_change
    ...mepTools(env),   // mep_PART_2: pipe, duct, cable and lighting calculations (EG.1–EG.4)
    ...energyTools(env), ...hvacTools(env), ...carbonTools(env), ...cost5dTools(env), ...pvTools(env),   // energy_PART_2: EnergyPlus, carbon, 5D cost and solar tools (EG.13–EG.17)
    ...workStatusTools(env),   // MW.1665: a status file, and coloring by status, cost or dates
    ...simTools(env),   // bim-sim_PART_2: people_run, escape_check, acoustics_check (EG.48, EG.49)
    ...lineTools(env),   // 0.15 MW.603: trim, extend and align for every element drawn along a line (line-agents.js)
    ...pictureTools({ ...env, levelRef }),   // MW.1607: a picture file or PDF page under a level's plan at a known scale (picture-agents.js)
    ...placeTools({ ...env, levelRef }),   // 0.12 #1981: columns, stairs, roofs, roof planes, foundations, curtain walls, ramps, railings, pipe / duct runs, equipment, rooms (place-agents.js)
    {
      name: 'element_set', group: 'edit', rollbackPreview: true, title: 'Set a name or property',
      description: 'Change one element (by GlobalId): an attribute (Name, Description, ObjectType, Tag), or one property value by its name (and set name, when two sets have it). The value keeps the property\'s IFC type (numbers stay numbers). A value the element shares with others is copied for it first; a property of the element\'s type changes every element of that type and needs type: true. One undo step.',
      inputSchema: obj({ guid: { description: 'The element\'s GlobalId.', type: 'string', minLength: 1, maxLength: 64 }, attribute: { description: 'Which attribute to change: Name, Description, ObjectType or Tag.', type: 'string', enum: EDITABLE_ATTRS }, set: { description: 'Name of the property set that holds the property.', type: 'string', maxLength: 255 }, property: { description: 'Name of the property to set.', type: 'string', minLength: 1, maxLength: 255 }, value: { description: 'The new value; null removes the property.', type: ['string', 'number', 'boolean', 'null'] }, type: { description: 'true changes the element\'s type instead of the element (default false).', type: 'boolean', default: false } }, ['guid', 'value']),
      run: async (a) => {
        const ed = E();
        if (!a.attribute === !a.property) throw new Error('Give an attribute or a property, one of them.');
        const id = productIds(ed).get(a.guid);
        if (!id) throw new Error('No element with GlobalId ' + a.guid + '.');
        if (env.busy?.()) throw new Error('The person is ' + env.busy() + ': try again when they finish.');
        let changed, what;
        if (a.attribute) { changed = ed.setAttribute(id, a.attribute, a.value); what = a.attribute; }
        else {
          const ref = propRef(ed, id, a.set, a.property);
          if (!ref) throw new Error('Element ' + a.guid + ' has no property "' + a.property + '"' + (a.set ? ' in "' + a.set + '"' : '') + '.');
          if (!ref.single) throw new Error(ref.setName + '.' + ref.propName + ' is not a single value (a list, an enumeration or a table): it cannot be set here.');
          if (ref.fromType && !a.type) throw new Error(ref.setName + '.' + ref.propName + ' belongs to the element\'s type: setting it changes every element of that type. Pass type: true to do that.');
          changed = ed.setProperty(id, ref, a.value === null ? '' : String(a.value));
          what = ref.setName + '.' + ref.propName;
        }
        const label = 'Assistant: set ' + what + ' = ' + String(a.value).slice(0, 60);
        if (changed) { const last = ed.changes[ed.changes.length - 1]; last.label = label; last.by = { kind: 'assistant', name: 'Assistant' }; env.refresh?.(); }
        return { changed: !!changed, undo: changed ? label : null };
      },
    },
    ...classifyTools({ env, E }),   // 0.14 MW.517: an assistant proposes classification codes, the person accepts them (nothing changes in the model until then)
    ...dataTools({ env, E, productIds }),   // FX.1407: a missing property, and an element's documents (data-agents.js)
    ...siteTools({ env, E }),   // 0.14 MW.571: read the lot, place the building on it
    elementsSetTool({ env, E, productIds, FILTERS: FIND_FILTERS }),   // 0.14 MW.511 lane 1: a name or one property on many elements (guids or a filter), dryRun, one undo step, skipped with reasons
    {
      name: 'elements_delete', group: 'edit', rollbackPreview: true, title: 'Delete elements',
      description: 'Delete elements by GlobalId, as one undo step. Walls, doors, windows and floors drawn with BimCraft\'s tools go through the Draw module (walls close up, rooms and joins follow); any other element goes with its parts and openings. Levels, the building and the site are not deleted. Drawn and other elements go in separate calls.',
      inputSchema: obj({ guids: { description: 'GlobalIds of the elements to delete.', type: 'array', items: { type: 'string', minLength: 1, maxLength: 64 }, minItems: 1, maxItems: 10000 } }, ['guids']),
      run: async (a) => {
        const ed = E(), k = drawnKinds(ed), P = productIds(ed);
        const unknown = a.guids.filter((g) => !P.has(g));
        if (unknown.length) throw new Error('No element with GlobalId ' + unknown.slice(0, 10).join(', ') + '. Nothing deleted.');
        const walls = a.guids.filter((g) => k.walls.has(g)), openings = a.guids.filter((g) => k.openings.has(g)), derived = a.guids.filter((g) => k.derived.has(g));
        const drawn = walls.length + openings.length + derived.length;
        if (drawn && drawn < a.guids.length) throw new Error('These mix elements drawn with BimCraft\'s tools and other elements: delete them in two calls.');
        if (drawn) { await edit('delete ' + drawn + (drawn === 1 ? ' element' : ' elements'), removeElements({ walls, openings, derived })); return { deleted: a.guids.length }; }
        let removed = [], refused = [];
        await edit('delete ' + a.guids.length + (a.guids.length === 1 ? ' element' : ' elements'), (editor) => {
          const r = editor.elements().remove(a.guids.map((g) => editor.now(P.get(g))));
          removed = r.removed || []; refused = r.refused || [];
          if (!removed.length) throw new Error('None of these can be deleted (levels, the building and the site stay).');
          return { id: null, ids: [], journal: r.journal };
        });
        return { deleted: removed.length, ...(refused.length ? { kept: refused.length } : {}) };
      },
    },
    {
      name: 'elements_move', group: 'edit', rollbackPreview: true, title: 'Move elements',
      description: 'Move elements (by GlobalId) by [dx, dy, dz] millimeters in the model\'s axes (x east, y north, z up on an unturned model), as one undo step; what is hosted on them or placed relative to them moves along. A floor, stair, ramp, railing or other element drawn with BimCraft\'s tools moves as the Move tool moves it, in its level\'s plan ([dx, dy] only). A wall drawn with BimCraft\'s tools moves with wall_change (its ends), a door or window along its wall with opening_change.',
      inputSchema: obj({ guids: { description: 'GlobalIds of the elements to move.', type: 'array', items: { type: 'string', minLength: 1, maxLength: 64 }, minItems: 1, maxItems: 10000 }, by: { description: 'Movement [dx, dy] or [dx, dy, dz] in millimetres.', type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 3 } }, ['guids', 'by']),
      run: async (a) => {
        const ed = E(), k = drawnKinds(ed);
        const drawn = a.guids.filter((g) => k.walls.has(g) || k.openings.has(g));
        if (drawn.length) throw new Error(drawn.slice(0, 5).join(', ') + (k.walls.has(drawn[0]) ? ' is a wall drawn with BimCraft\'s tools: move it with wall_change (its ends).' : ' is a door or window: move it along its wall with opening_change (offset).'));
        const d = [a.by[0], a.by[1], a.by[2] || 0], P = productIds(ed);
        const unknown = a.guids.filter((g) => !P.has(g));
        if (unknown.length) throw new Error('No element with GlobalId ' + unknown.slice(0, 10).join(', ') + '. Nothing moved.');
        // 0.10 BK.83: what the Draw tools keep as a drawn outline, path or spot (a floor by outline, a stair, a ramp, a railing, a roof plane, a
        // device, hardscape, a picture) is moved by the Move tool's own command, so its outline moves with its body. Moving only the
        // placement (below) left the outline where it was: the next change drew the element back at its old place.
        const spec = new Map(movables(writer(ed)).filter((e) => !['wall', 'item', 'column'].includes(e.kind)).map((e) => [e.guid, e.kind]));
        const own = a.guids.filter((g) => spec.has(g));
        if (own.length) {
          if (own.length < a.guids.length) throw new Error('These mix elements drawn with BimCraft\'s tools (' + [...new Set(own.map((g) => spec.get(g)))].join(', ') + ') and other elements: move them in two calls.');
          if (d[2]) throw new Error('A ' + spec.get(own[0]) + ' drawn with BimCraft\'s tools moves in its level\'s plan: give [dx, dy] only (its height is a property of its own).');
          const r = await edit('move ' + own.length + (own.length === 1 ? ' element' : ' elements'), moveElements(own.map((g) => ({ guid: g, dx: d[0], dy: d[1] }))));
          return { moved: (r?.ids || []).length || own.length, by: d };
        }
        const r = await edit('move ' + a.guids.length + (a.guids.length === 1 ? ' element' : ' elements'), movePlacements(a.guids.map((g) => ({ guid: g, id: P.get(g) })), d));
        return { moved: (r?.ids || []).length, by: d };
      },
    },
    {
      name: 'elements_scale', group: 'edit', rollbackPreview: true, dryRun: true, title: 'Scale elements',
      description: 'Make a layout larger (factor above 1) or smaller (below 1) about a base point [x, y] mm in the plan, as the Scale tool does. Give guids (elements drawn with BimCraft\'s tools: walls with their doors and windows, floors, columns, beams, roof planes, pipe and duct runs and the like, from walls_list or building_elements_list; also curtain walls drawn along a line, notes, dimensions, room tags, drafting items, pictures and traced drawings), or level (a level\'s GlobalId or name) for the whole floor plan of that level. Positions and outlines scale; dimensions then read the new lengths; heights stay. sizesToo: true also scales wall thickness, door and window sizes, column and beam sections, duct sizes and curtain wall spacing and sections (library items, steel sections, pipes and conduit keep their size). scaleTextHeight: true also grows the text of the scaled notes. copy: true leaves the originals and adds scaled copies. dryRun: true only reports what would change. With guids, anything Scale cannot take refuses the call with nothing changed; with level, it is left and listed in "left". A factor that is not above 0 or is 1 is refused. One undo step.',
      inputSchema: obj({ guids: { description: 'GlobalIds of what to scale.', type: 'array', items: { type: 'string', minLength: 1, maxLength: 64 }, maxItems: 10000 }, level: { description: 'Scale the whole floor plan of this level (GlobalId or name) instead of guids.', type: 'string', maxLength: 128 }, base: { ...XY, description: 'Base point [x, y] in millimetres: it stays where it is.' }, factor: { description: 'Scale factor, above 0 and not 1 (2 = twice as large, 0.5 = half).', type: 'number', exclusiveMinimum: 0, maximum: 1e5 }, sizesToo: { description: 'Scale wall thickness, door and window sizes and sections too. Default false.', type: 'boolean' }, scaleTextHeight: { description: 'Scale the text height of the scaled notes too. Default false.', type: 'boolean' }, copy: { description: 'Make scaled copies and keep the originals. Default false.', type: 'boolean' }, dryRun: { description: 'Report only; change nothing.', type: 'boolean' } }, ['base', 'factor']),
      run: async (a) => {
        const ed = E();
        let f;
        try { f = scaling(a.base, a.factor); } catch (e) { throw new Error(t(e.key || 'model.scale.err.factor') + ' Nothing scaled.'); }
        const w = writer(ed), all = movables(w), mv = new Map(all.map((e) => [e.guid, e]));
        let els, extra;
        if (a.level) {
          const lv = levelRef(ed, a.level);   // throws with the levels' names
          els = all.filter((e) => e.storey === lv.id && e.kind !== 'picture' && !(a.copy && e.kind === 'tree'));
          const ids = [];
          extra = classifyScale(w, { ids, level: lv.id, whole: true, elements: els, copy: !!a.copy });
        } else {
          const guids = a.guids || [];
          if (!guids.length) throw new Error('Give guids or level. Nothing scaled.');
          els = guids.map((g) => mv.get(g)).filter((e) => e && e.kind !== 'picture');
          const rest = guids.filter((g) => !els.some((e) => e.guid === g));
          const ids = rest.map((g) => w.byGuid(g));
          extra = classifyScale(w, { ids: ids.filter(Boolean), level: els[0]?.storey ?? (ids[0] ? w.storeyOf().get(ids[0]) : null) ?? null, elements: els, copy: !!a.copy });
          const bad = rest.filter((g, i) => !ids[i]);
          if (bad.length || extra.left.length) throw new Error((bad.length ? bad.slice(0, 5).join(', ') + ': no such element. ' : '') + (extra.left.length ? leftWords(extra.left) + '. ' : '') + 'These cannot be scaled: Scale takes elements drawn with BimCraft\'s tools, their notes, dimensions, tags, drafting, pictures, curtain walls drawn along a line and pipe and duct runs (not other products). Nothing scaled.');
        }
        const refused = els.filter((e) => canTransform(e.kind, f, e));
        if (refused.length) throw new Error(refused.slice(0, 5).map((e) => e.guid + ' (' + kindWord(e.kind) + ')').join(', ') + ' cannot be scaled. Nothing scaled.');
        if (!a.level && new Set(els.map((e) => e.storey)).size > 1) throw new Error('These are on different levels: scale them in separate calls. Nothing scaled.');
        const guids = els.map((e) => e.guid), kinds = [...new Set(els.map((e) => e.kind))];
        for (const k of ['annos', 'drafting', 'tags', 'pictures', 'bounds', 'refplanes', 'lines', 'grids', 'curtains', 'underlays']) if (extra[k].length) kinds.push(k);
        const count = guids.length + extraCount(extra);
        if (!count) throw new Error('Nothing here can be scaled.');
        const out = { factor: a.factor, base: a.base, copy: !!a.copy, sizesToo: !!a.sizesToo, kinds };
        if (a.dryRun) return { dryRun: true, would_scale: count, ...out, left: extra.left };
        const report = {};
        const r = await edit((a.copy ? 'scale copies of ' : 'scale ') + count + (count === 1 ? ' element' : ' elements'), xformElements(guids, f, { copy: !!a.copy, extra, sizes: !!a.sizesToo, textHeight: !!a.scaleTextHeight, report }));
        return { scaled: count, ...out, left: [...extra.left, ...(report.left || [])], ...(report.capped ? { doorsCappedToWallHeight: report.capped } : {}), ...(report.kept ? { keptOwnSize: report.kept } : {}), ...(a.copy ? { copies: (r?.ids || []).length } : {}) };
      },
    },
    {
      name: 'wall_change', group: 'edit', rollbackPreview: true, title: 'Change a wall',
      description: 'Change a wall drawn with BimCraft\'s tools (GlobalId from walls_list): its start a and end b (mm, in its level\'s plan) and/or its type. Joined walls, rooms and its doors and windows follow; a door that no longer fits refuses the change. One undo step.',
      inputSchema: obj({ guid: { description: 'The wall\'s GlobalId, from walls_list.', type: 'string', minLength: 1, maxLength: 64 }, a: { ...XY, description: 'New start point [x, y] in millimetres.' }, b: { ...XY, description: 'New end point [x, y] in millimetres.' }, type: { description: 'New wall type key.', type: 'string', enum: WALL_TYPES.map((x) => x.key) }, joined: { description: 'false = the walls joined to this one stay where they are (default true: they follow).', type: 'boolean' } }, ['guid']),
      run: async (a) => {
        if (!a.a && !a.b && !a.type) throw new Error('Say what changes: a, b or type.');
        await edit('change a wall', changeWall(a.guid, { ...(a.a ? { a: a.a } : {}), ...(a.b ? { b: a.b } : {}), ...(a.type ? { typeKey: a.type } : {}) }, a.joined === false ? { carryJoined: false } : {}));
        const x = snapshotModel(E()).walls.find((y) => y.guid === a.guid);
        return x ? { guid: a.guid, a: x.a.map(r1), b: x.b.map(r1), type: x.typeKey, length: r1(x.len) } : { guid: a.guid };
      },
    },
    {
      name: 'opening_change', group: 'edit', rollbackPreview: true, title: 'Change a door or window',
      description: 'Change a door or window (GlobalId): offset = mm from its wall\'s start to its near edge, width, height, sill (windows), type (of the same kind), or wall = another wall\'s GlobalId to move it there. Refused if it does not fit. One undo step.',
      inputSchema: obj({ guid: { description: 'The door or window\'s GlobalId.', type: 'string', minLength: 1, maxLength: 64 }, offset: { description: 'Millimeters from its wall\'s start to the opening\'s near edge.', type: 'number', minimum: 0 }, width: { description: 'New width in millimetres.', type: 'number', minimum: 100, maximum: 20000 }, height: { description: 'New height in millimetres.', type: 'number', minimum: 100, maximum: 20000 }, sill: { description: 'New sill height in millimetres.', type: 'number', minimum: 0, maximum: 20000 }, type: { description: 'New opening type key.', type: 'string', enum: [...DOOR_TYPES, ...WINDOW_TYPES].map((x) => x.key) }, wall: { description: 'GlobalId of another wall to move the opening to.', type: 'string', minLength: 1, maxLength: 64 } }, ['guid']),
      run: async (a) => {
        const { guid, type, ...rest } = a;
        if (!Object.keys(rest).length && !type) throw new Error('Say what changes: offset, width, height, sill, type or wall.');
        const was = snapshotModel(E()).openings.find((o) => o.guid === guid);
        await edit('change a ' + (was?.kind || 'door or window'), changeOpening(guid, { ...rest, ...(type ? { typeKey: type } : {}), ...(was ? { sizeName: sizeName({ Width: a.width ?? was.width, Height: a.height ?? was.height }, type || was.family) } : {}) }));
        const o = snapshotModel(E()).openings.find((x) => x.guid === guid);
        return o ? { guid, kind: o.kind, type: o.typeKey, offset: r1(o.offset), width: r1(o.width), height: r1(o.height) } : { guid };
      },
    },
    {
      name: 'walls_trim_extend', group: 'edit', rollbackPreview: true, title: 'Trim or extend a wall',
      description: 'Trim or extend one drawn wall to meet another, as the Trim / extend tool does: along its own center line to the other wall\'s center line, joined there. wall = the wall that changes, to = the wall it meets (same level). end = which end of wall moves, a (start) or b (end); without it the end nearer the meeting point moves. When wall crosses the other, the part at `end` is cut off (doors and windows wholly on it go with it). Refused if they are parallel, if the line does not reach the other wall, if a door or window would be cut through, or if either wall is curved. Returns the walls that moved and by how much (mm). One undo step.',
      inputSchema: obj({ wall: { description: 'GlobalId of the wall to trim or extend (walls_list).', type: 'string', minLength: 1, maxLength: 64 }, to: { description: 'GlobalId of the wall it should meet.', type: 'string', minLength: 1, maxLength: 64 }, end: { description: 'Which end of `wall` moves: a (its start) or b (its end).', type: 'string', enum: ['a', 'b'] } }, ['wall', 'to']),
      run: async (a) => {
        const snap = snapshotModel(E()), wall = drawnWall(snap, a.wall), edge = drawnWall(snap, a.to);
        if (wall.storey !== edge.storey) throw new Error('The two walls are on different levels. Nothing changed.');
        const meet = wall.guid === edge.guid ? null : axisMeet(wall.a, wall.b, edge.a, edge.b);
        const end = a.end || (meet && meet.t < 0.5 ? 'a' : 'b');
        const plan = trimPlan(wall, edge, end === 'a' ? wall.b : wall.a);
        if (plan.error) throw new Error(t(plan.error));
        const da = Math.hypot(plan.a[0] - wall.a[0], plan.a[1] - wall.a[1]), db = Math.hypot(plan.b[0] - wall.b[0], plan.b[1] - wall.b[1]);
        if (da < 0.01 && db < 0.01) return { changed: false, wall: wall.guid, note: 'The wall already ends where it meets the other one.' };
        const moved = da >= db ? 'a' : 'b';
        if (a.end && a.end !== moved) throw new Error('The two lines meet beyond end ' + moved + ' of the wall, so only end ' + moved + ' can reach it: give end "' + moved + '" or leave end out. Nothing changed.');
        const cut = cutsOpening(wall, plan, snap.openings);
        if (cut) throw new Error(t(cut));
        await edit('trim or extend a wall', reshapeWalls([{ guid: wall.guid, a: plan.a, b: plan.b }]));
        const after = snapshotModel(E()), now = after.walls.find((x) => x.guid === wall.guid), left = new Set(after.openings.map((o) => o.guid));
        const removed = snap.openings.filter((o) => !left.has(o.guid)).map((o) => ({ guid: o.guid, kind: o.kind }));
        return { changed: true, wall: wall.guid, end: moved, action: now.len > wall.len ? 'extended' : 'trimmed', by_mm: r1(moved === 'a' ? da : db), walls: wallsMoved(snap.walls, after.walls), ...(removed.length ? { removed } : {}) };
      },
    },
    {
      name: 'walls_align', group: 'edit', rollbackPreview: true, title: 'Align a wall',
      description: 'Move a drawn wall squarely so that one of its faces (or its center line) lies on a reference, as Align and lock does: a grid line (grid = its tag) or another wall\'s face (to_wall and to_face), on the same level and parallel. face = the face of the wall that moves: left or right (seen going from its start to its end), center, or near (the face nearest the reference). lock: true keeps it lined up from then on (a lock mark shows on the plan; moving the reference moves the wall, and a change that would break the lock is refused). Joined walls follow. Returns what moved and by how much (mm). One undo step.',
      inputSchema: obj({ wall: { description: 'GlobalId of the wall to move (walls_list).', type: 'string', minLength: 1, maxLength: 64 }, face: { description: 'Which line of that wall goes onto the reference.', type: 'string', enum: FACES }, grid: { description: 'Reference: a grid line\'s tag (model_describe grids).', type: 'string', minLength: 1, maxLength: 64 }, to_wall: { description: 'Or reference: another wall\'s GlobalId.', type: 'string', minLength: 1, maxLength: 64 }, to_face: { description: 'With to_wall: which line of that wall (near = the face nearest the wall that moves).', type: 'string', enum: FACES }, lock: { description: 'true keeps the two lined up (default false).', type: 'boolean' } }, ['wall', 'face']),
      run: async (a) => {
        const ed = E(), snap = snapshotModel(ed), wall = drawnWall(snap, a.wall);
        if (!a.grid === !a.to_wall) throw new Error('Give one reference: grid (a grid line tag) or to_wall (a wall). Nothing changed.');
        if (wall.bulge) throw new Error('A curved wall cannot be aligned. Nothing changed.');
        let target, to, face = a.face, refFace = null;
        if (a.grid) {
          const axes = toPlan(writer(ed), wall.storey, readGrids(writer(ed))).flatMap((g) => g.axes);
          const g = axes.find((x) => x.tag === a.grid) || axes.find((x) => String(x.tag).toLowerCase() === a.grid.toLowerCase());
          if (!g) throw new Error('No grid line "' + a.grid + '". Grid lines: ' + (axes.map((x) => x.tag).join(', ') || 'none') + '. Nothing changed.');
          target = { p: g.a, u: [g.b[0] - g.a[0], g.b[1] - g.a[1]] };
          to = { grid: g.tag };
          face = faceNear(wall, face, target);
        } else {
          const other = drawnWall(snap, a.to_wall);
          if (other.guid === wall.guid) throw new Error('The reference is the wall itself. Nothing changed.');
          if (other.storey !== wall.storey) throw new Error('The two walls are on different levels. Nothing changed.');
          if (other.bulge) throw new Error('A curved wall cannot be the reference. Nothing changed.');
          if (!a.to_face) throw new Error('Say which line of the reference wall: to_face (left, right, center or near). Nothing changed.');
          refFace = faceNear(other, a.to_face, lineOfWall(wall, 'center'));
          target = lineOfWall(other, refFace);
          face = faceNear(wall, face, target);
          to = { wall: other.guid, ref: refFace };
        }
        const d = alignDistance(lineOfWall(wall, face), target);
        if (d === null) throw new Error('The wall is not parallel to the reference. Nothing changed.');
        const lock = a.lock === true;
        const run = alignRun(wall.guid, d, lock ? { kind: 'line', wall: wall.guid, ref: face, to, off: 0 } : null, mergeJournals);
        const reference = a.grid ? { grid: to.grid } : { wall: to.wall, face: refFace };
        if (!run) return { changed: false, wall: wall.guid, face, reference, locked: false, note: 'The wall is already lined up.' };
        await edit(lock ? 'align and lock a wall' : 'align a wall', run);
        const u = [(wall.b[0] - wall.a[0]) / wall.len, (wall.b[1] - wall.a[1]) / wall.len];
        return { changed: true, wall: wall.guid, face, reference, moved_mm: r1(Math.abs(d)), by: [r1(-u[1] * d) || 0, r1(u[0] * d) || 0], locked: lock, walls: wallsMoved(snap.walls, snapshotModel(E()).walls) };
      },
    },
  ];
}

/** Registers the tools on this window's host.control (bimcraft.js calls it once, with the Draw module). */
export function installAgents(modelUi, app) {
  const C = app.control || getHost({ app: 'bimcraft' }).control;
  const A = modelUi.extend({ tools: [] });
  const ed = () => A.ed();
  const settle = async (ms = 60000) => { const t0 = Date.now(); while ((A.S.busy || A.S.reloading || A.S.queue?.length) && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 50)); };
  const idle = async () => { await settle(); const t0 = Date.now(); while (app.busy?.() && Date.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); };
  // ui_run / ui_type (host.js): "line" is Model Line; a typed point goes to the drawing tool in use, as the Draw bar's typed box does
  C.configure({ ui: {
    commands: () => [{ id: 'line', label: 'line (Model Line)' }],
    run: async (name) => {
      if (name !== 'line') return false;
      if (!A.ed()) throw new ToolError('not_open', 'No building model is open: open or start one first.', { next: ['ui_press the New building or Try a sample file button.'], retry: 'after_change' });
      if (!A.S.on) { document.querySelector('[data-model-toggle]')?.click(); await idle(); }   // the Draw bar holds the tool
      const b = document.querySelector('[data-mtool="modelline"]');
      if (!A.S.on || !b || b.disabled) return false;
      b.click();
      return A.S.tool === 'modelline' ? { command: 'line', waiting: 'first point as "x,y"' } : false;
    },
    type: async (text) => {
      if (!A.S.on || A.S.tool === 'select' || !window.bimcraftPlan || document.querySelector('dialog[open]')) return null;
      if (!window.bimcraftPlan.typed(text)) throw new ToolError('invalid_argument', 'The ' + A.S.tool + ' tool did not take "' + String(text).slice(0, 60) + '".', { next: ['Type a point as "x,y", "@dx,dy" or "length<angle".'] });
      await idle();
      return { into: A.S.tool };
    },
  } });
  // previews of edit tools: the steps the tool made are undone (AI-CONNECT-SPEC § 2.3). 0.14 MW.255: by what was recorded since the preview
  // began (it went by an `undo` field only element_set returns, so other previews stayed in the model), and nothing is left for redo.
  C.configure({ rollback: {
    begin: async (ctx) => {
      const tok = { e: ed(), n: ed()?.changes.length || 0, ghost: null };
      // MW.778: a change about to be suggested (not a preview asked for): note what is drawn now, to tell what the change adds, alters and removes
      if (ctx && !ctx.preview && ctx.group === 'edit' && suggestGhosts()) {
        try { await idle(); tok.ghost = suggestGhosts().begin(await setRows(ctx)); } catch (x) { tok.ghost = null; }
      }
      return tok;
    },
    rollback: async ({ e, n, ghost }, ctx) => {
      if (ghost && e && ed() === e) { try { await idle(); ghost.after(); } catch (x) { ghost = null; } }
      while (e && ed() === e && e.changes.length > n && String(e.changes[e.changes.length - 1].label || '').startsWith('Assistant: ')) {
        await idle();
        const had = e.changes.length;
        await app.undo();
        await idle();
        if (e.changes.length >= had) break;
        e.undone.pop();
      }
      if (ghost && e && ed() === e) { try { ghost.finish(ctx); } catch (x) { /* the item is listed without a draft */ } }
    },
  } });
  /** MW.778: the before / after rows of an elements_set suggestion, from the tool's own dry run (a filter is resolved there too). */
  const setRows = async (ctx) => {
    const a = ctx.args || {}, property = a.attribute || a.property;
    if (ctx.tool !== 'elements_set' || !property || a.dryRun) return [];
    try {
      const r = await edits.find((d) => d.name === 'elements_set').run({ ...a, dryRun: true }, ctx);
      return (r.preview || []).filter((p) => 'after' in p).map((p) => ({ guid: p.guid, property: (a.set ? a.set + '.' : '') + property, old: p.before, value: p.after }));
    } catch (x) { return []; }   // the run itself says what is wrong
  };
  C.configure({ undo: async (label, fn) => { await settle(); const e0 = ed(), mark = e0 ? e0.changes.length : 0; try { return await fn(); } finally { await settle(); if (e0 && ed() === e0) e0.group(mark, label); } } });   // PY.1: host.control.step(label, fn) = every edit fn makes is one undo step (the Python add-on)
  /** One undo step through the Draw module (the plan and the 3D view follow), labelled as the assistant's (or, for a replay, as `meta` says). */
  const apply0 = async (label, op, meta = null) => {
    const why = app.busy?.() || (A.S.chain?.points?.length ? 'drawing walls' : null);
    if (why) throw new Error('The person is ' + why + ': try again when they finish.');
    await settle();
    let res = null, err = null;
    const run = (editor) => { try { res = op(editor); return res; } catch (e) { err = e; throw e; } };
    A.commit(run, meta || { label: 'Assistant: ' + label, verb: '', by: { kind: 'assistant', name: 'Assistant' } });
    if (err) throw err;
    await settle();
    return res;
  };
  const apply = withUnverified(apply0);   // 0.11 BK.143 (bim-core-11): what an assistant makes is unverified until a person checks it (trust-agents.js)
  const keyOf = (guid) => { const e = ed(); const id = e ? writer(e).byGuid(guid) : null; return id ? (app.model()?.keyBase || 0) + id : null; };
  const guidOf = (key) => { const e = ed(); if (!e) return null; try { return val(e.api.GetLine(e.mid, key - (app.model()?.keyBase || 0), false)?.GlobalId) || null; } catch (x) { return null; } };
  const info = () => {
    const e = ed();
    return { app: 'bimcraft', title: 'BimCraft', file: A.host.fileName?.() || null, open: !!e, unsaved: !!e?.dirty, changes: e?.unsavedSteps || 0, draw: !!A.S.on, busy: app.busy?.() || null,
      levels: e ? snapshotModel(e).levels.length : 0, elements: app.model()?.elements ?? null };
  };
  // 0.14 MW.255: the regulations check is the add-on's own tool (addons/regs/main.js); with the add-on off, the core says so
  const regulationsState = () => {
    const tool = 'addon_regs_regulations_check';
    if (!regsProvider()) return { addon: 'off', note: 'The Building regulations add-on is off, so there is no regulations check. The person switches it on in Settings › Add-ons.' };
    let listed = false;
    try { listed = C.list().some((x) => x.name === tool); } catch (e) { listed = false; }
    return listed ? { addon: 'on', tool } : { addon: 'on', tool: null, note: 'The add-on is on but its assistant tool is not allowed yet: the person allows it in Settings › Add-ons › Assistant tools from add-ons.' };
  };
  const stepLabel = (c) => String(c.label || (c.kind === 'attr' ? 'set ' + c.attr : c.kind === 'prop' ? 'set ' + c.propName : c.kind));
  const stepRow = (c) => { const l = stepLabel(c); return { label: l.slice(0, 160), by: l.startsWith('Assistant: ') ? 'assistant' : 'person' }; };
  const live = [
    { name: 'app_info', group: 'read', title: 'About this window', description: 'BimCraft\'s window: the IFC file open, unsaved changes, whether Draw is on, levels and elements, what the person is in the middle of, and whether the Building regulations check is available (regulations).', run: () => ({ ...info(), regulations: regulationsState() }) },
    {
      name: 'analytical_model_get', group: 'read', title: 'The analytical model',
      description: 'The analytical model of the open model as JSON (format cadcraft-analytical-model, version 1; units in the file): nodes, members with section, material and releases, supports, load cases and combinations. Made from the beams, columns and braces, with the nodes the person locked. Changes nothing.',
      inputSchema: obj({}),
      run: () => {
        const am = app.analytical ? app.analytical() : null;
        const j = am ? am.json() : null;
        if (!j) throw new ToolError('unsupported', 'There is no analytical model: the open model has no beams, columns or braces.', { next: ['Open an IFC model with beams and columns.'] });
        return { untrusted: true, model: j };
      },
    },
    {
      name: 'analytical_node_lock', group: 'edit', title: 'Lock or free an analytical node',
      description: 'Lock a node of the analytical model where it is (or at x, y, z in mm), so it keeps its place when the model is made again; or free it (free: true). Get node ids from analytical_model_get. One undo step.',
      inputSchema: obj({ node: { description: 'The node id, e.g. n3.', type: 'string', maxLength: 40 }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' }, free: { description: 'true gives the node back to the model.', type: 'boolean' } }, ['node']),
      run: (a) => {
        const am = app.analytical ? app.analytical() : null;
        if (!am) throw new ToolError('unsupported', 'The analytical model is not available in this window.', { next: ['Open an IFC model in BimCraft.'] });
        const at = [a.x, a.y, a.z].every((v) => Number.isFinite(v)) ? [a.x, a.y, a.z] : null;
        if (!a.free && [a.x, a.y, a.z].some((v) => v !== undefined) && !at) throw new ToolError('invalid_argument', 'Give all of x, y and z, or none.', {});
        const r = a.free ? am.free(a.node, 'Assistant: free analytical node') : am.lock(a.node, at, 'Assistant: lock analytical node');
        if (!r.ok) throw new ToolError('invalid_argument', 'Could not ' + (a.free ? 'free' : 'lock') + ' ' + a.node + ': ' + r.error + '.', { next: ['Get the node ids with analytical_model_get.'] });
        return { node: a.node, locked: !a.free, at: r.at || null };
      },
    },
    {
      name: 'frame_break', group: 'read', title: 'What breaks first',
      description: 'Finds what gives way first in the analyzed frame of the open model: the strength combination that governs, the weakest beam, column or brace, and how far the loads can grow before the first one reaches its limit. Changes nothing; the findings also go to Problems. Needs a design code and its combinations chosen in the Analysis tab (Design checks).',
      inputSchema: obj({}),
      run: async () => {
        const an = app.analysis ? app.analysis() : null;
        if (!an || !an.runBreak) throw new ToolError('unsupported', 'Break it is not available in this window.', { next: ['Open an IFC model and the Analysis tab in BimCraft.'] });
        const r = await an.runBreak();
        if (!r || r.ok === false) throw new ToolError('invalid_argument', 'Break it could not run: ' + String((r && r.error) || 'no result') + '.', { next: ['Choose a design code and make the strength combinations in the Analysis tab (Design checks), then try again.'] });
        const f = r.findings.slice(0, LIMIT), q3 = (v) => (v === null || v === undefined ? null : Math.round(v * 1000) / 1000);
        return { first: f[0] ? { kind: f[0].kind, subject: f[0].subject.label || f[0].subject.id, util: r1(f[0].util), factor: r1(f[0].factor) } : null,
          findings: f.map((x) => ({ kind: x.kind, subject: x.subject.label || x.subject.id, guid: x.subject.kind === 'member' ? String(x.subject.id).replace(/\.\d+$/, '') : null, util: q3(x.util), factor: q3(x.factor), failing: !!x.failing })),
          combo: r.combo ? { name: r.combo.name, util: q3(r.combo.util), member: r.combo.member } : null,
          reserve: r.reserve ? { factor: r.reserve.factor === null ? null : Math.round(r.reserve.factor * 100) / 100, bounded: r.reserve.bounded !== false } : null, notChecked: r.notChecked.length };
      },
    },
    {
      name: 'compare_quantities', group: 'read', untrusted: true, title: 'Compare quantities and costs',   // MW.1619
      description: 'Changed quantities and costs between two versions of the model, as Compare versions shows them: the open model against a saved revision of it (the revision\'s name, such as "A.1") or against a second open model (its file name). The named one is the older side. Matched by GlobalId; prices are the newer side\'s price table (none: quantities only, and noCost says why). Quantities are volume, area, length and count, before, now and difference. Changes nothing.',
      inputSchema: obj({ against: { description: 'The older version: a saved revision\'s name, or the file name of another open model. Left out: the answer lists what there is to compare with.', type: 'string', maxLength: 200 } }),
      run: async (a) => {
        if (!window.bimcraftCompare?.assistant) throw new ToolError('unsupported', 'Compare versions is not available in this window.', { next: ['Open an IFC model in BimCraft.'] });
        const r = await window.bimcraftCompare.assistant(a?.against || '');
        if (r.error) throw new ToolError('unsupported', r.error, { next: r.choices?.length ? ['Use against: ' + r.choices.join(', ')] : ['Open a second model, or save a revision of this one.'] });
        return r;
      },
    },
    {
      name: 'selection_get', group: 'read', title: 'What is selected',
      description: 'What the person has selected in BimCraft: GlobalId, class and name of each (up to 1000).',
      run: () => { const e = ed(); return { selected: [...(app.selection() || [])].slice(0, LIMIT).map((k) => { const g = guidOf(k), l = e && g ? e.api.GetLine(e.mid, k - (app.model()?.keyBase || 0), false) : null; return { guid: g, class: l?.constructor?.name || null, name: l ? val(l.Name) || '' : null }; }) }; },
    },
    {
      name: 'selection_set', group: 'edit', dryRun: true, title: 'Select',
      description: 'Select elements by GlobalId to show them to the person (replace, add or remove). Changes nothing in the model.',
      inputSchema: obj({ guids: { description: 'GlobalIds of the elements to select; an unknown id refuses the whole call.', type: 'array', items: { type: 'string', maxLength: 64 }, maxItems: 100000 }, mode: { description: 'replace (default) selects only these; add keeps the current selection too; remove deselects these.', type: 'string', enum: ['replace', 'add', 'remove'] } }, ['guids']),
      run: (a, ctx) => {
        const keys = a.guids.map(keyOf), bad = a.guids.filter((g, i) => !keys[i]);
        if (bad.length) throw new Error('Unknown: ' + bad.slice(0, 10).join(', ') + '. Nothing selected.');
        const cur = [...(app.selection() || [])];
        const next = a.mode === 'add' ? [...new Set([...cur, ...keys])] : a.mode === 'remove' ? cur.filter((k) => !keys.includes(k)) : keys;
        if (!ctx.preview) app.select(next);
        return { selected: next.length };
      },
    },
    {
      name: 'undo', group: 'edit', title: 'Undo',
      description: 'Undo the assistant\'s last steps (labeled "Assistant: …"); steps the person made are only undone with any: true.',
      inputSchema: obj({ steps: { description: 'How many steps to undo (default 1).', type: 'integer', minimum: 1, maximum: 50 }, any: { description: 'true also undoes steps the person made, not only the assistant\'s (default false).', type: 'boolean' } }),
      preview: (a) => ({ wouldUndo: peekUndo(ed()?.changes || [], a.steps || 1, a.any) }),
      run: async (a) => {
        const undone = [];
        for (let i = 0; i < (a.steps || 1); i++) {
          const e = ed(), top = e?.changes[e.changes.length - 1];
          if (!top) break;
          const label = top.label || top.kind;
          if (!a.any && !String(label).startsWith('Assistant: ')) { if (!undone.length) throw new Error('The last step is the person\'s ("' + label + '"): pass any: true to undo it.'); break; }
          await settle();
          await app.undo();
          await settle();
          undone.push(label);
        }
        return { undone };
      },
    },
    {
      name: 'redo', group: 'edit', title: 'Redo',
      description: 'Put back the steps undo took back, the newest first (Redo). Only the assistant\'s own steps (labeled "Assistant: …"); a step of the person\'s is only redone with any: true. Any new change clears what could be redone (steps_recent lists what can).',
      inputSchema: obj({ steps: { description: 'How many steps to redo (default 1).', type: 'integer', minimum: 1, maximum: 50 }, any: { description: 'true also redoes steps the person made, not only the assistant\'s (default false).', type: 'boolean' } }),
      preview: (a) => ({ wouldRedo: peekUndo(ed()?.undone || [], a.steps || 1, a.any) }),
      run: async (a) => {
        if (!app.redo) throw new ToolError('unsupported', 'Redo is not available in this window.');
        const redone = [];
        for (let i = 0; i < (a.steps || 1); i++) {
          await idle();
          const e = ed(), top = e?.undone[e.undone.length - 1];
          if (!top) break;
          const label = stepLabel(top);
          if (!a.any && !label.startsWith('Assistant: ')) { if (!redone.length) throw new Error('The next step to redo is the person\'s ("' + label + '"): pass any: true to redo it.'); break; }
          const n = e.undone.length;
          await app.redo();
          await idle();
          if (e.undone.length >= n) throw new Error('"' + label + '" could not be redone' + (redone.length ? ' (redone before it: ' + redone.join(', ') + ')' : '') + '.');
          redone.push(label);
        }
        return { redone };
      },
    },
    {
      name: 'steps_recent', group: 'read', untrusted: true, title: 'Recent steps',
      description: 'The open model\'s undo and redo list: done = the last steps that undo would take back, newest first; redo = the steps that were undone and redo would put back, next first. Each has its label and whether the assistant or the person made it. history_describe, where the app has it, also tells what led to here (commands, assistant calls).',
      inputSchema: obj({ limit: { description: 'How many steps of each (default 10).', type: 'integer', minimum: 1, maximum: 100 } }),
      run: (a) => {
        const e = ed(), n = a.limit || 10, done = e?.changes || [], back = e?.undone || [];
        return { done: done.slice(-n).reverse().map(stepRow), redo: back.slice(-n).reverse().map(stepRow), counts: { done: done.length, redo: back.length } };
      },
    },
    { name: 'usd_export', group: 'export', title: 'Export USD', description: 'The open models as OpenUSD (storeys, disciplines and elements as prims, with their IFC data and colors), .usda (default), .usdc or .usdz, as Export › USD writes it. With a path (Studio) it is written there, else it downloads. Needs the 3D view of an IFC model.',
      inputSchema: obj({ format: { description: 'usda (text, default), usdc (binary) or usdz (packed with its textures).', type: 'string', enum: ['usda', 'usdc', 'usdz'] }, path: { type: 'string', minLength: 1, maxLength: 4096, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders); without it the file downloads.' }, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }),
      run: async (a) => {
        const fmt = a.format || (a.path && /\.(usd[acz])$/i.exec(a.path)?.[1].toLowerCase()) || 'usda';
        if (a.path && !new RegExp('\\.' + fmt + '$', 'i').test(a.path)) throw new Error('A .' + fmt + ' file ends in .' + fmt + '.');
        const r = await app.usd?.(fmt);
        if (!r) throw new Error('Open an IFC model in the 3D view first.');
        const bytes = typeof r.data === 'string' ? new TextEncoder().encode(r.data) : r.data;
        if (a.path) { if (!C.files.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).'); return { format: fmt, bytes: bytes.length, report: r.report, path: await C.files.write(a.path, bytes, { overwrite: a.overwrite }) }; }
        app.download(new Blob([bytes], { type: r.type }), r.base + '.' + fmt, r.type);
        return { format: fmt, bytes: bytes.length, report: r.report, downloaded: r.base + '.' + fmt };
      } },
    { name: 'family_export', group: 'export', title: 'Save a family size', description: 'One size of a family of the open model as its own file: GLB (metres, Y up, one named object with a part per material colour) or STEP (millimetres, Z up, a closed body per solid, made of flat faces: round parts are many small faces). Families and sizes: families_list. Without size the first size; an unknown name lists the ones there are. With a path (Studio) the file is written there, else it downloads.',
      inputSchema: obj({ family: { description: 'The family\'s name (may be left out when the model has only one).', type: 'string', maxLength: 120 }, size: { description: 'The size\'s name (default: the first size, named in the result).', type: 'string', maxLength: 120 }, format: { description: 'glb or step.', type: 'string', enum: ['glb', 'step'] }, path: { type: 'string', minLength: 1, maxLength: 4096, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders); without it the file downloads.' }, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }, ['format']),
      run: async (a) => {   // MW.1622
        const e = ed();
        if (!e) throw new Error('No IFC model is open in BimCraft.');
        if (a.path && !(a.format === 'glb' ? /\.glb$/i : /\.(step|stp)$/i).test(a.path)) throw new Error(a.format === 'glb' ? 'A GLB file ends in .glb.' : 'A STEP file ends in .step or .stp.');
        const X = await import('./family-export.js'), { familyScratch } = await import('./family-ifc.js'), { familyWriter } = await import('./family-ops.js'); const { IfcModel } = await import('./ifc-model.js');
        const w = new ModelWriter(e.W, e.api, e.mid);
        familyWriter(w);
        const scratch = await familyScratch(e.W, IfcModel);
        let r;
        try { r = await X.exportFromModel(scratch, w, a); } finally { scratch.close(); }
        const out = { family: r.family, size: r.size, ...(r.sizeChosen ? { note: 'No size was named: the first one, "' + r.size + '".' } : {}), format: r.format, bytes: r.bytes.length, triangles: r.triangles, bodies: r.bodies, sizeMm: r.box, ...(r.format === 'step' ? { faces: 'flat' } : {}) };
        if (a.path) { if (!C.files.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).'); return { ...out, path: await C.files.write(a.path, r.bytes, { overwrite: a.overwrite }) }; }
        app.download(new Blob([r.bytes]), r.fileName, a.format === 'glb' ? 'model/gltf-binary' : 'application/step');
        return { ...out, downloaded: r.fileName };
      } },
    { name: 'family_check', group: 'read', untrusted: true, title: 'Check a family', description: 'Draws one family of the open model over every size, every yes / no switch and choice, and each number parameter that has a smallest or largest value, and reports where it breaks: the parameter, the failing range (millimetres, degrees), the sizes and switch values, the reason. Above the budget of cases it takes a sample and says so. Changes nothing. Families: families_list.',
      inputSchema: obj({ family: { description: 'The family\'s name (may be left out when the model has only one).', type: 'string', maxLength: 120 }, budget: { description: 'Most cases to run (default 2000; 600 for a script family).', type: 'integer', minimum: 1, maximum: 20000 } }),
      run: async (a) => {   // MW.1722
        const e = ed();
        if (!e) throw new Error('No IFC model is open in BimCraft.');
        const X = await import('./family-check.js'), { familyScratch } = await import('./family-ifc.js'), { familyWriter } = await import('./family-ops.js'), { IfcModel } = await import('./ifc-model.js');
        const w = new ModelWriter(e.W, e.api, e.mid);
        familyWriter(w);
        const scratch = await familyScratch(e.W, IfcModel);
        try { return { untrusted: true, ...await X.checkFromModel(scratch, w, a) }; } finally { scratch.close(); }
      } },
    { name: 'party_copy', group: 'export', title: 'Save a copy for a party', description: 'A new IFC file for one party of the responsibilities table, without the notes private to other parties, the date schedules not made for it and the earlier model copies kept with issues (emptied), as File › Save a copy for a party does. The open model is not changed. Returns the list of what was left out. With a path (Studio) it is written there, else it downloads.',
      inputSchema: obj({ party: { description: 'The party\'s name or id, from the responsibilities table.', type: 'string', minLength: 1, maxLength: 120 }, path: { type: 'string', minLength: 1, maxLength: 4096, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders); without it the file downloads.' }, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }, ['party']),
      run: async (a) => {   // MW.1639
        const e = ed();
        if (!e) throw new Error('Open a building model first.');
        const parties = readResponsibilities(new ModelWriter(e.W, e.api, e.mid)).parties;
        const p = parties.find((x) => x.id === a.party) || parties.find((x) => x.name.toLowerCase() === String(a.party).trim().toLowerCase());
        if (!p) throw new Error('There is no party "' + a.party + '". The parties: ' + (parties.map((x) => x.name).join(', ') || 'none yet') + '.');
        if (a.path && !/\.ifc$/i.test(a.path)) throw new Error('A .ifc file ends in .ifc.');
        if (a.path && !C.files.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).');
        const copy = copyFor({ WebIFC: e.W, api: e.api }, e.save(), p.id), bytes = stampIfc(copy.bytes), left = copy.left;
        const out = { party: p.name, bytes: bytes.length, leftOut: left };
        if (a.path) return { ...out, path: await C.files.write(a.path, bytes, { overwrite: a.overwrite }) };
        const name = String(A.host.fileName?.() || 'model').replace(/\.[a-z0-9]+$/i, '') + ' - ' + p.name.replace(/[\\/:*?"<>|]+/g, ' ') + '.ifc';
        app.download(new Blob([bytes]), name, 'application/x-step');
        return { ...out, downloaded: name };
      } },
    { name: 'model_save', group: 'save', title: 'Save the model', description: 'BimCraft\'s own Save as IFC: a new file with every change (desktop: the save dialog; browser: a download). The original file is never changed. unit writes this one file in another length unit; rooms or areas that are not enclosed are returned as warnings.',
      inputSchema: obj({ unit: { description: 'Length unit of the saved file, for this save only (without it: the person\'s own pick).', type: 'string', enum: ['mm', 'cm', 'm', 'in', 'ft'] } }),
      run: async (a) => { const o = { tool: true, unit: a?.unit }; const saved = await app.save(o); return { saved, warnings: o.warnings || [], ...info() }; } },
  ];
  // after an edit outside the Draw module (element_set): the Changes list, Save as IFC and the Properties panel follow it, as a person's edit does
  // (2026-12-02 FX: re-selecting alone left Save off and the list empty). app.edited = the page's afterEdit; without it (headless core) a re-select.
  const refresh = () => { try { if (app.edited) app.edited(); else app.select([...(app.selection() || [])]); } catch (e) { /* nothing open */ } };
  /** MW.1607: a file by path (Studio's allowed folders) and what only a window can do with a picture. */
  const readFile = C.files.available ? async (p) => ({ bytes: new Uint8Array(await C.files.read(p)), name: String(p).split(/[\\/]/).pop() }) : null;
  const pictures = { prepare: preparePicture, renderPdf: (bytes, n) => renderPdfPage(bytes, n, A.root?.closest?.('main') || A.root) };
  const reads = { readFile, pictures, index: () => app.ask?.index?.() ?? null, classTables: (system) => app.classTables?.(system) ?? null, dictionary: () => app.dictionary?.() ?? null, tasks: () => app.tasks?.() || [], frameModel: () => app.frameModel?.() || null, units: () => A.units(), model: () => app.model?.() || null };
  const edits = modelTools({ ed, apply, refresh, busy: () => app.busy?.() || null, ...reads,
    journal: () => app.journalOn?.() !== false, schedules: () => A.schedules(), download: app.download ? (name, data, type) => app.download(new Blob([data], { type }), name, type) : null });   // schedules / units / download: bk-r3-schedules-10 (schedule-agents.js)
  for (const def of [...live.slice(0, 1), ...edits, ...live.slice(1), batchTool()]) C.tool(def);
  // MW.969: plan views and sheets (window only: a PDF of sheets needs the drawing code of the page)
  for (const def of sheetTools({ ed, apply, sheetsPdf: (ids) => A.ask('issueSheetsPdf', ids), sheetFacts: (sheet) => A.ask('sheetFacts', sheet), elementSheet: (guids) => A.ask('elementSheetSpec', guids), base: () => A.host.fileName?.(),
    deliver: app.download ? (name, data, type) => app.download(new Blob([data], { type }), name, type) : null })) C.tool(def);
  // MW.1638: the Project overview window's cards as data (project-overview.js); reads only, runs no check
  if (app.overview) C.tool({ name: 'project_overview', group: 'read', untrusted: true, title: 'Project overview',
    description: 'What the open project holds and what needs attention: project data, models, sheets, schedules, deliverables (late, next due), milestones, parties, issues, last clash run, last requirements check, design options, unsaved changes, saved revisions and the open folder. Cards of label and value; runs no check.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async () => { await idle(); if (!ed()) throw new ToolError('not_open', 'No building model is open: open or start one first.'); return app.overview(); } });
  const shared = live.filter((d) => d.name === 'usd_export' || d.name === 'model_save');   // MW.969: what api.app offers add-ons of the window's own tools
  const winTool = (d) => { shared.push(d); C.tool(d); };
  /** MW.681: many edit tools in one call, as the headless ifc_batch (same name and arguments, without `doc`). */
  function batchTool() {
    const names = edits.filter((t) => t.group === 'edit').map((t) => t.name);
    const groupOf = (name) => [...edits, ...live].find((t) => t.name === name)?.group || (/^(render_(still|queue)|usd_export)$/.test(name) ? 'export' : name === 'ifc_save' ? 'save' : null);
    // 0.16: the Design checks (runDesignChecks only) read from the copy of the model; the typed limits, else the starting figures. Add-on cover is not known on the copy.
    const checks = (api, mid) => {
      const input = readDesignInput({ W: ed().W, api, mid }, { t });
      const shape = ['walls', 'openings', 'rooms', 'stairs', 'ramps', 'slabs'].map((k) => ((input[k] || []).length ? 1 : 0)).join('');
      return { findings: runDesignChecks(input, readTypedLimits()).findings, shape };
    };
    const titleOf = (f) => t('dc.f.' + f.kind + '.title', f.kind === 'roomsmall' ? { ...f.vars, min: roomAreaText(f.vars.min, ['ftin', 'ft', 'in'].includes(areaUnits())) } : f.group === 'offdrawing' ? { ...f.vars, dist: lenMark(f.vars.dist || 0, areaUnits()), side: f.out ? t('dc.gw.side.' + sideOf(f.out)) : '' } : f.vars || {});   // 0.16 MW.1153
    const checkKey = () => { const e = ed(); return e ? [e.mid, e.api.file?.(e.mid)?.version, e.changes.length, JSON.stringify(readTypedLimits())].join('/') : ''; };
    const dry = async (a, inspect) => {
      await idle();
      const e = ed();
      if (!e) throw new Error('No IFC model is open in BimCraft.');
      return dryRunBatch(e, { steps: a.steps, makeTools: modelTools, env: reads, groupOf, check: checkSchema, limit: a.limit, inspect });
    };
    // 0.16: dry_run answers carry what the plan would do to the Design checks too
    const dryDesign = async (a) => {
      const probe = designProbe(checks, titleOf, checkKey());
      const r = await dry(a, { before: probe.before, after: probe.after });
      r.design = designAnswer(probe.get());
      return r;
    };
    const real = async (a, planned = null, who = null) => {
      await idle();
      const e = ed();
      if (!e) throw new Error('No IFC model is open in BimCraft.');
      let was = null, t0 = Date.now();
      try { was = snapshotElements(e.api, e.mid); } catch (err) { was = null; }   // MW.1124: the model as it is, read before the first step
      const tSnap = Date.now() - t0;
      let errorsWas = null;   // MW.1628: one check before the steps and one after them
      try { errorsWas = checkBuild(e); } catch (err) { console.warn('build errors', err); }
      const tools = new Map((who?.tools || edits).filter((t) => t.group === 'edit').map((t) => [t.name, t]));
      const start = e.changes.length, redo = e.undone.slice(), results = [], touched = [];   // MW.1793: what each step wrote
      for (let i = 0; i < a.steps.length; i++) {
        const st = a.steps[i], tool = tools.get(st.tool);
        try {
          if (!tool) throw new Error('"' + st.tool + '" is not an edit tool a batch can run.');
          const args = resolveRefs(st.args || {}, results);
          const bad = checkSchema(tool.inputSchema, args, 'steps[' + i + '].args');
          if (bad.length) throw new Error(bad.slice(0, 3).join(' '));
          const at = e.changes.length;
          results.push(await tool.run(args, { batch: true }));
          touched.push(touchedSince(e, at));
        } catch (err) {
          while (ed() === e && e.changes.length > start) { await idle(); const had = e.changes.length; await app.undo(); await idle(); if (e.changes.length >= had) break; }
          e.undone.splice(0, e.undone.length, ...redo);
          refresh();
          throw new ToolError('failed', 'Step ' + (i + 1) + ' (' + st.tool + ') was refused: ' + (err?.message || err) + (e.changes.length > start ? ' Some earlier steps could not be undone.' : ' Nothing was changed.'));
        }
      }
      await settle();
      const added = e.changes.length - start, label = who ? who.label : 'Assistant: ' + (a.label || 'batch of ' + a.steps.length + ' step' + (a.steps.length > 1 ? 's' : ''));
      if (added) { const step = e.group(start, label); step.label = label; if (who) delete step.by; else step.by = { kind: 'assistant', name: 'Assistant' }; refresh(); }
      // MW.1124: the model after, compared with the model before and, from a preview, with the plan. In memory; nothing is written and the model is not changed.
      let verified;
      if (was) {
        try {
          const t1 = Date.now();
          verified = verifyApplied({ before: was, after: snapshotElements(e.api, e.mid), touched, planned });
          console.info('[batch verify] snapshot before ' + tSnap + ' ms, after + compare ' + (Date.now() - t1) + ' ms');
        } catch (err) { verified = undefined; }
      }
      let left = {};
      if (errorsWas) { try { left = { errors: newErrors(errorsWas, checkBuild(e)), errorsBefore: errorsWas.length }; } catch (err) { console.warn('build errors', err); } }
      return { steps: a.steps.map((st, i) => ({ step: i + 1, tool: st.tool, result: results[i] })), undoSteps: added ? 1 : 0, undo: added ? label : null, ...(verified ? { verified } : {}), ...left };
    };
    // MW.768: the plan is kept and shown; only the card's Apply button (no tool) runs it through real(). Window only.
    const planner = app.three ? mountBatchPreview({
      editor: ed, unitMm: () => writer(ed()).unitMm, three: app.three, keyOf, root: A.root, units: areaUnits,
      checks, titleOf, checkKey, need3d: () => modelUi.need3d?.(), status: (text) => A.host.status?.(text), apply: (x) => real(x, x.planned || null),
      select: (keys) => { app.select?.(keys); },
    }) : null;
    // the person's Replay of a steps file (steps-ui.js): the same dry run, preview card and all-or-nothing run, as their own step.
    // Their own tool set: no "Assistant:" label, no unverified mark, and it works with assistants switched off.
    const replayTools = (label) => modelTools({ ed, refresh, busy: () => app.busy?.() || null, ...reads, journal: () => app.journalOn?.() !== false, journalBy: 'person',
      apply: (x, op) => apply0(x, op, { label, verb: '' }) });
    mountStepsUi({
      root: A.root, ed, status: (m, bad) => A.host.status?.(m, bad), download: app.download, fileName: () => A.host.fileName?.(),
      commit: (run, label, onError) => A.commit(run, { label, verb: '', onError }),
      planner: app.three ? mountBatchPreview({
        editor: ed, unitMm: () => writer(ed()).unitMm, three: app.three, keyOf, root: A.root, units: areaUnits,
        checks, titleOf, checkKey, need3d: () => modelUi.need3d?.(), status: (m) => A.host.status?.(m),
        apply: (x) => real(x, x.planned || null, { tools: replayTools(x.label), label: x.label }), select: (keys) => { app.select?.(keys); },
        words: { title: 'steps.replay.title', wait: 'steps.replay.wait' },
      }) : null,
      dry, idle,
    });
    // MW.1546: an assistant is told, once, with its next result from any tool, that a preview or suggestion of its own has gone out of date
    C.configure({ notice: (session) => {
      const sug = window.ccSuggest?.store, sid = session?.id;
      const stale = [...(planner?.takeStale(sid) || []), ...(sug?.takeStale?.(sid) || [])];
      if (!stale.length) return null;
      const kinds = [...new Set(stale.map((x) => x.kind))];
      return { stale, hint: kinds.includes('suggestion') ? sug.hint(kinds) : PREVIEW_HINT };
    } });
    C.tool({
      name: 'ifc_batch_previews', group: 'read', title: 'Waiting previews',
      description: 'The ifc_batch preview that is waiting for the person\'s Apply, if there is one: previews: [{ id, title, made, stale, steps, changes }]. stale true = the model changed after it was made, so the person can no longer apply it: make a fresh preview with ifc_batch from the model as it is now. A preview the person applied or discarded, or that a newer one replaced, is not listed.',
      inputSchema: obj({}),
      untrusted: true,   // the title is a label an assistant gave
      run: async () => { const previews = planner?.list() || []; return { previews, ...(previews.some((p) => p.stale) ? { hint: PREVIEW_HINT } : {}) }; },
    });
    const propose = async (a, ctx) => {
      if (!planner) throw new ToolError('unsupported', 'This window has no 3D view to show a preview in: use dry_run: true.');
      await idle();
      const would = await planner.propose(a, (inspect) => dry(a, inspect), ctx?.session?.id ?? null);
      return { preview: true, applied: false, waiting: 'Waiting for the person: the plan is shown to them in BimCraft. Only their Apply makes it, and nothing is changed until then. There is no tool that applies it.' + (would.refused.length ? ' Apply is off because a step is refused.' : ''), would };
    };
    return {
      name: 'ifc_batch', group: 'edit', title: 'Many edits in one call',
      description: 'Run several of the BimCraft edit tools in one call, all or nothing: if a step is refused, the steps before it are undone, and the error names the step; the whole batch is one undo step. A later step can use an earlier result: "$1.walls.0" (the first wall GlobalId of step 1; steps count from 1). dry_run: true runs the steps on a copy of the model and changes nothing (no undo step): the answer lists what would be made, changed and removed (kind, name, GlobalId, step), under remade what the tools would draw again unchanged but with a new GlobalId, and every warning or refusal by step; a step that would save or export is refused and listed. preview: true does the same dry run, then shows the plan to the person in the window (changes highlighted in the 3D view, a card with counts and wall quantities, Apply and Discard) and returns at once: only their Apply makes it, as one undo step, and it is refused if the model has changed since. A batch that ran (directly, or from the person\'s Apply) is compared in memory with the model as it was before: the answer carries verified: { made, changed, removed, remade, as_planned (null for a direct run), differs: [{ id, name, what }], more }; nothing is saved by the comparison. A batch that was refused has no verified.',
      inputSchema: obj({ steps: { type: 'array', minItems: 1, maxItems: 200, items: obj({ tool: { type: 'string', maxLength: 64, description: 'An edit tool: ' + names.join(', ') + '.' }, args: { type: 'object' } }, ['tool']) }, label: { type: 'string', maxLength: 100, description: 'The undo step\'s name (default: "batch of N steps").' }, dry_run: { type: 'boolean', description: 'true = change nothing; list what the batch would make, change and remove, with warnings and refusals by step.' }, limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'dry_run: how many entries of each list to return (default 100; counts gives the totals).' }, preview: { type: 'boolean', description: 'true = change nothing; show the plan to the person, who alone can apply it.' } }, ['steps']),
      preview: (a) => dry(a),
      run: (a, ctx) => (a.preview ? propose(a, ctx) : a.dry_run ? dryDesign(a) : real(a)),
    };
  }
  // 0.8 AC.8 ★ (bim_PART_2; ask-tools.js): "show me every 2-hour wall", "rooms under 70 sq ft", "what's above this ceiling". `app.ask` brings the model, the
  // property indexes, per-element boxes and the 3D highlight; without it (the contract checker, the headless core) the definitions are listed and answer "not open".
  for (const d of askTools(app.ask || { index: () => null, name: () => '' })) C.tool(d);
  for (const d of checkTools({ index: () => app.ask?.index?.() ?? null, name: () => app.ask?.name?.() ?? '', checks: app.checks || {}, files: C.files, download: app.download, mayExport: () => C.groups.includes('export') })) C.tool(d);   // MW.1608: ids_check can save its report   // 0.12 AC.22: the Clash check and Check against IDS, read only
  // MW.1680: a link that holds the model (share_link_make, share_link_read)
  for (const d of shareTools({ ed, readFile, files: C.files, download: app.download ? (name, data, type) => app.download(new Blob([data], { type }), name, type) : null, nameOf: () => app.ask?.name?.() || '',
    pageUrl: () => (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : ''), beforeSave: () => { try { window.dispatchEvent(new Event('bimcraft-before-save')); } catch { /* no window */ } } })) C.tool(d);
  for (const d of trustTools({ ed })) C.tool(d);   // BK.143: unverified_list (read only; only a person marks anything checked)
  // 0.7 AS.6 (assistants-gaps): the Render dialog's pictures and queue, through the page's own Render hooks (window only)
  if (app.render) for (const d of renderTools(C, app.render, { toolResult })) winTool(d);
  // 0.14 MW.572: pictures of the plans, sections, elevations and sheets (the Sheets dialog's own drawing) and of an issue's stored view; window only (app.issues is the page's)
  let drawView = null;   // view_picture's run, for view_screenshot's plans, sections and elevations
  if (app.issues) {
    const ww = () => { const e = ed(); return e && e.mid != null ? writer(e) : null; };
    const viewHost = {
      input: () => { if (!ed()) return null; if (!A.S.data) A.prepareWorkspace(); return A.S.data ? A.ask('sheetInput') : null; },
      opts: () => A.ask('sheetOpts'), units: () => A.units(),
      levels: () => (A.S.data?.levels || []).map((l) => ({ name: l.name, guid: l.guid })),
      sections: () => { const w = ww(); return w ? readSectionLines(w).map((s) => ({ name: s.name, ref: s.guid })) : []; },
      sheets: () => { const w = ww(); return w ? readSheets(w) : []; },
      formats: () => { const w = ww(); return w ? readFormats(w) : { formats: [], titleBlocks: [] }; },
      onScreen: () => (A.S.on ? (A.S.data?.levels || []).find((l) => l.id === A.S.level)?.guid || null : null),
      issues: () => app.issues(),
    };
    for (const d of viewPictureTools(C, viewHost, { toolResult })) { if (d.name === 'view_picture') drawView = d.run; winTool(d); }
  }
  // MW.684: which view is open (window only: app.three is the page's 3D view)
  if (app.three) {
    // MW.1396: the picture the Ask box's check by sight takes
    winTool(viewScreenshotTool({
      idle, isOpen: () => !!ed(),
      covered: () => (A.root.querySelector('dialog[data-sh-dialog][open]') ? 'sheet' : A.root.querySelector('dialog[data-schedule-expanded][open]') ? 'schedule' : null),
      plan: () => ({ on: !!A.S.on, layout: A.S.layout, kind: A.S.kind, callout: A.S.callout, evKey: A.ask('elevationKey') || null }),
      levelGuid: () => (A.S.data?.levels || []).find((l) => l.id === A.S.level)?.guid || null,
      three: app.three,
      picture: (x) => { if (!drawView) throw new Error('No picture: this view cannot be drawn.'); return drawView(x); },
    }, { toolResult }));
    winTool(viewServicesTool(() => (typeof window !== 'undefined' && window.bimcraftServices) || null, { ToolError }));   // MW.1704
    winTool(viewActiveTool({
      isOpen: () => !!ed(),
      plan: () => ({ on: !!A.S.on, layout: A.S.layout, levelId: A.S.level, kind: A.S.kind, callout: A.S.callout, evKey: A.ask('elevationKey') || null }),
      levels: () => A.S.data?.levels || [],
      info: () => A.ask('openViewInfo') || null,
      range: () => A.viewRange(),
      sheet: () => {   // the sheet editor, while it is open, is the view in front
        const d = A.root.querySelector('dialog[data-sh-dialog][open]');
        const v = (q) => d.querySelector(q)?.value || '';
        return d ? { number: v('[data-sh-number]'), title: v('[data-sh-title]'), paper: v('[data-sh-paper]') } : null;
      },
      scales: () => scalesFor(A.units()),
      three: app.three,
      guidOf,
      levelName: (id) => { const e = ed(); try { return val(e.api.GetLine(e.mid, id, false)?.Name) || null; } catch (x) { return null; } },
    }, { ToolError }));
  }
  // 0.8 P.5: the shell's Problems tools (problems_list / _show / _fix / _accept / _unaccept / _report; spec § 8), once the module is there
  { const reg = () => window.ccProblems?.registerTools?.(C, {}); if (window.ccProblems) reg(); else document.addEventListener('cc-problems-ready', reg, { once: true }); }
  app.appTools?.(shared);
  return C;
}

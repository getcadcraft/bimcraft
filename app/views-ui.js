/* SPDX-License-Identifier: Apache-2.0 */
import { printable } from './party-private.js';   // MW.1639
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { lw } from './sheet-legend-words.js';   // MW.1609
import { STAIR_DETAILS, STAIR_NUMBERS, cleanStairSettings } from './stair-plan-graphics.js';   // MW.81
import { readProjectedView, setProjectedView, readOwnProjectedView } from './projected-views.js';
import { mountKindTemplates } from './kind-templates-ui.js';   // MW.289: templates of ceiling plans, elevations, sections and 3D views
import { sets, viewKeys } from './kind-templates.js';
import { overlayProjected } from './kind-template-store.js';
import { CUE_DEFAULTS, cleanCue } from './depth-cue.js';   // MW.685
/**
 * views-ui.js — views the BIM way on screen (0.6 DF.19, session `bim-draw`), through model-ui.js `extend()`:
 *   Project browser  a section of the left panel [data-pb-sec] (made here, before the Links section): Floor plans (each level;
 *                    click = its plan, [data-pb-range=<guid>] = its view range), Elevations and Sections (on the drawing
 *                    set), 3D views (the saved views), Schedules, Sheets (yours [data-pb-sheet=<id>], New sheet
 *                    [data-pb-newsheet], Drawing set… [data-pb-set]), View templates ([data-pb-tpl=<name>], New template
 *                    [data-pb-newtpl]), Links; other modules add groups through browserGroups (family-ui.js: Families).
 *   View range       dialog [data-pv-dialog]: template, cut, top, bottom, depth below, scale [data-pv-scale], categories shown,
 *                    elements hidden in this view, crop region [data-pv-crop] (Draw on the plan [data-pv-cropdraw] → the Crop tool:
 *                    two corners; Clear [data-pv-cropclear]), underlay [data-pv-underlay] (another level drawn light under this
 *                    one); the plan cuts at the cut height, draws what is below down to bottom − depth thin, and what is above
 *                    the cut and under the top dashed. (Scale, crop, underlay: 0.6 DC.117, session bim-views_PART_2.)
 *   Ceiling plans    0.6 DC.117: each level's reflected ceiling plan ([data-pb-rcp=<guid>] shows it, [data-pb-rcprange=<guid>] its
 *                    range: cut, top, scale, categories, hidden elements, crop, underlay — no template); its scene gets each
 *                    ceiling's pattern grid (model-slabs.js CEILING_PATTERNS) and a height tag "CLG 2438"
 *   Templates        dialog [data-vt-dialog]: a named set of those settings; views using one follow it.
 *   Sheet editor     dialog [data-sh-dialog]: number, title, paper; add plans, elevations, sections and schedules, drag them
 *                    where they go, a scale each; Save (one undo step), PDF; res-sheets.js composeSheet draws it.
 *   Callouts         0.6 DC.117 (c): Project browser › Callouts ([data-pb-callout=<id>] opens one, [data-pb-coedit=<id>] its dialog
 *                    [data-co-dialog]: name, scale, Open, Draw again, Delete — the callouts inside it go too, asked first
 *                    [data-co-confirm]); New callout [data-pb-newcallout] or Annotate › Callout = the Callout tool (two corners on the
 *                    view shown). A callout shows its parent's view cropped at its own scale; the model bar says so [data-co-chip]
 *                    with Up [data-co-back]; its parent draws its rectangle and a tag (name, "1 / A-501" once on a sheet) that opens it
 *                    with the Select tool. Missing ([data-pb-comissing]): a parent gone, listed with Delete [data-pb-codel]. Sheets take
 *                    callouts (input.callouts, kind 'callout'). Drafting in each view: drafting-ui.js (mounted here).
 *   Duplicates       0.9 D8.12-A (bim-views-09): every plan, ceiling plan, callout, elevation and section row has Duplicate [data-pb-dup=<view
 *                    key>] → dialog [data-dup-dialog] (name [data-dup-name], Own copy / Linked [data-dup-mode]; the working style picks the
 *                    first); Project browser › Duplicated views ([data-pb-copy=<id>] opens one, [data-pb-cpedit=<id>] its dialog [data-cp-dialog]:
 *                    name, View range / Graphics of an own copy, Make own copy of a linked one, Delete). A copy of a plan, ceiling plan or
 *                    callout opens like a callout (S.callout = its id) with the chip [data-co-chip]; one of an elevation or section is a
 *                    sheet view (res-ui.js setInput). view-copies.js keeps them.
 * IFC: views-model.js. Test hook: window.bimcraftViews = { state, api }.
 */
import { readNoteSets, saveNoteSet, deleteNoteSet, readCalcSets, saveCalcSet, deleteCalcSet, readPlanViews, readTemplates, readSheets, readSheetOrder, saveSheetOrder, effectiveView, setPlanView, saveTemplate, deleteTemplate, saveSheet, deleteSheet, underlaySegments, ceilingGrid, RCP_DEFAULTS,
  readCallouts, saveCallout, deleteCallout, calloutRoot, calloutsInside, parseViewKey, placedViewTarget, sheetsOfView, sheetRefOf, calloutSheetRef } from './views-model.js';
import { cleanDisplay, setCategory, countElements } from './view-display.js';   // MW.486
import { mountDrafting } from './drafting-ui.js';
import { mountViewTiles } from './view-tiles.js';   // MW.643: Tile Views with chosen tiles, view sets
import { mountDraftingViews, readDraftingViews } from './drafting-views-ui.js';   // MW.236: views with no model in them
import { isDraftingId, idOfKey } from './drafting-views.js';
import { sunList, placedSunTime } from './sun-shadows-state.js';   // MW.1411
import { projectedRoot, calloutScales } from './view-callouts.js';   // MW.1486
import { setPlanGroups } from './plan-group-hook.js';   // MW.1486
import { readCopies, copyRoot, annotationKey, duplicateView, saveCopy, makeOwn, deleteCopy, projectedKind, canDepend } from './view-copies.js';   // 0.9 D8.12-A
import { readFolders } from './view-folders.js';   // MW.75
import { mountFolderUi, getMode, keyOfRow } from './view-folders-ui.js';
import { mountSchemeUi } from './view-schemes-ui.js';
import { readSchemes, addReadyMade } from './view-schemes.js';   // MW.299
import { readStyle } from './work-style.js';
import { printSheets } from './print-style.js';
import { calloutDetail, projectedDetail } from './detail-file-ui.js';   // FX.854
import { readDetailViews, detailFor, setDetailView, detailWords } from './detail-view.js';
import { viewPlane, staleOf, shows } from './detail-view-draw.js';
import { pickDetailFile, showDetailFile } from './detail-view-ui.js';
import { HAND_KEYS } from './hand-lines.js';   // MW.69: a view template's line style
import { PHASE_VIEWS, cleanPhaseView } from './phase-scene.js';   // 0.14 MW.548: the phase view of a placed view and of a template
import { readFormats, registerPapers, paperKey, saveFormat, deleteFormat, readLibrary, importLibrary, libraryText, cleanLogo, LOGO_MAX_CHARS } from './sheet-formats.js';   // 0.9 SU.1123   // 0.9 D8.12-B: through the pen table when the model prints through one   // 0.9 D8.12: which Duplicate is offered first   // 0.6 DC.117 (d): drafting lines and hatch regions in this view
import { CEILING_PATTERNS } from './model-slabs.js';
import { viewCrop, storedCrop, pageRect, rectCorners, turnPt, unturnPt, squareTurn, normDeg, northAngle, activeTurn } from './plan-turn.js';   // MW.246: a view turned on the page
import { setTrueNorth, moveSheetViews, readSheetPositions } from './views-model.js';
import { areaOf, applyPosition } from './sheet-positions.js';   // MW.298
import { savePositionDialog, applyPositionDialog, resultText } from './sheet-positions-ui.js';
import { ceilingPanels, gridSpecOf } from './ceiling-grid.js';   // 0.12 FX.612
import { stretchLayout, stretchSpecOf } from './stretch-ceiling.js';   // MW.55
import { bbLayout } from './beam-block.js';   // MW.108
import { loopAt, labelPoint, ceilingLoop } from './model-rooms.js';
import { readViews } from './views-bim.js';
import { buildLegend, legendToText, legendFromText, parseKeynoteFile } from './keynotes.js';
import { readKeynoteTable, saveKeynoteTableOp, keynotesIn, keynoteByGuid, usedOnSheet, keynoteEntries } from './keynote-table.js';   // MW.1093: keynotes picked from the project's table
import { readPlanAnnos } from './plan-annos.js';
import { readViewMarks } from './elev-marks.js';
import { readIssues } from './issue-set.js';   // MW.318
import { mountSheetMarks } from './sheet-marks-ui.js';   // MW.318: revision clouds, revision table, key plan, scale bar, north mark
import { mountNotesPicker, mountOwnNotes, mountCalcBlocks } from './sheet-notes-ui.js';   // 0.10 BK.157: standard notes from a regulation pack
import { mountViewportUi } from './viewport-ui.js';   // MW.1529: viewport types and the crop on the sheet
import { mountViewportActivate } from './viewport-activate.js';   // MW.1529: work on the model through a placed view
import { readViewportTypes } from './views-model.js';
import { composeSheet, arrangeSheet, setPdf, sheetSvg, PAPERS, scalesFor, readSectionLines, sectionTitle, isPortrait, baseKey, portraitKey, parseScale } from './res-sheets.js';
import { openTitleDesigner } from './title-designer.js';
import { readProjectInfo } from './project-info.js';   // 0.13 MW.83: the designer lists the project's fields by group   // 0.9 D8.17: draw your own title block
import { readDrawnFloors } from './model-floors.js';   // MW.108
import { ModelWriter } from './model-write.js';
import { readSets as readDesignSets } from './design-options.js';   // MW.286
import { readLimits } from './model-site-limits.js';   // MW.577
import { mul4, inv4 } from './ifc-util.js';
import { fmtLen, parseLen, isMetric, lenWhy } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { labelPapers } from './paper-labels.js';
import { mountElementSheetUi } from './element-sheet-ui.js';   // MW.1649
import { readElementSheets, setAxonAngles } from './element-sheet.js';
import { el } from './ui-util.js';

import { schedNameKey } from './schedule-data.js';   // FX.643: a schedule's name key
/** Categories a plan can leave out (IFC classes; a wall's StandardCase follows its class). */
export const CATEGORIES = [
  ['IfcWall', 'walls'], ['IfcDoor', 'doors'], ['IfcWindow', 'windows'], ['IfcSpace', 'rooms'], ['IfcSlab', 'slabs'], ['IfcRoof', 'roofs'],
  ['IfcColumn', 'columns'], ['IfcGrid', 'grids'], ['IfcStair', 'stairs'], ['IfcRamp', 'ramps'], ['IfcRailing', 'railings'], ['IfcBeam', 'beams'],
  ['IfcFurniture', 'furniture'], ['IfcFurnishingElement', 'furnishing'], ['IfcFlowTerminal', 'fixtures'], ['IfcLightFixture', 'lights'],
  ['IfcAnnotation', 'annotations'], ['IfcGeographicElement', 'site'],
  ['IfcPipeSegment', 'pipes'], ['IfcDuctSegment', 'ducts'],   // 0.6 DF.29: the pipe and duct runs (mep-ui.js) and other programs' segments
];
const PAPER_KEYS = Object.keys(PAPERS);
const CSS = `
.bc-pb details { margin: 0; }
.bc-pb summary { cursor: pointer; font-size: var(--fs-sm, .875rem); font-weight: 600; padding: .15rem 0; }
.bc-pb ul { list-style: none; margin: 0 0 .25rem; padding: 0 0 0 .9rem; display: grid; gap: .1rem; }
.bc-pb li { display: flex; align-items: center; gap: .25rem; min-width: 0; }
.bc-pb li > .bc-pb-go { flex: 1; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: none; border: 0; color: inherit; padding: .1rem .2rem; font: inherit; font-size: var(--fs-sm, .875rem); }
.bc-pb li > .bc-pb-go:hover, .bc-pb li > .bc-pb-go:focus-visible { color: var(--action); text-decoration: underline; }
.bc-pb .bc-pb-tag { font-size: .75rem; color: var(--ink-2); }
.bc-pb li:has(> .bc-pb-deps) { flex-wrap: wrap; }
.bc-pb li > .bc-pb-deps { flex: 0 0 100%; }
.bc-pb [data-pb-range], .bc-pb [data-pb-rcprange] { flex-shrink: 0; font: inherit; font-size: var(--fs-sm, .875rem); border: 1px solid currentColor; border-radius: .25rem; padding: .2rem .4rem; }
.bc-pb-actions { display: flex; flex-wrap: wrap; gap: .3rem; padding-left: .9rem; margin-bottom: .3rem; }
.bc-pv-cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: .1rem .6rem; margin: .25rem 0; }
.bc-pv-cats label { display: flex; gap: .35rem; align-items: center; font-size: var(--fs-sm, .875rem); }
.bc-pv-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .25rem .75rem; }
.bc-dialog.bc-sh-dlg { width: min(80rem, calc(100vw - 2rem)); max-width: none; max-height: calc(100vh - 2rem); }
.bc-dialog .bc-pv-h { margin: .75rem 0 .25rem; font-size: var(--fs-base, 1rem); }
.bc-sh-body { display: grid; grid-template-columns: 14rem minmax(0, 1fr); gap: .75rem; min-height: 0; }
.bc-sh-src { overflow: auto; max-height: 60vh; font-size: var(--fs-sm, .875rem); }
.bc-sh-src h3 { font-size: var(--fs-sm, .875rem); margin: .4rem 0 .15rem; }
.bc-sh-src ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .1rem; }
.bc-sh-src li { display: flex; gap: .3rem; align-items: center; }
.bc-sh-src li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-sh-stage { position: relative; border: var(--pen-1, 1px) solid var(--line); background: #fff; }
.bc-sh-stage > svg { display: block; width: 100%; height: auto; }
.bc-sh-ov { position: absolute; inset: 0; width: 100%; height: 100%; }
.bc-sh-ov rect { fill: transparent; stroke: var(--action); stroke-width: .6; stroke-dasharray: 3 2; cursor: move; touch-action: none; }
.bc-sh-ov rect[aria-selected="true"] { stroke-width: 1.2; stroke-dasharray: none; }
.bc-sh-ov rect[data-sh-crophandle] { fill: #fff; stroke: var(--action); stroke-width: .5; stroke-dasharray: none; cursor: crosshair; }
.bc-sh-ov polygon[data-sh-cropline] { stroke: var(--action); stroke-width: .6; stroke-dasharray: 3 2; }
.bc-sh-ov rect[data-sh-flash] { stroke-width: 2.4; stroke-dasharray: none; animation: bc-sh-flash 1.6s ease-out 2; }
@keyframes bc-sh-flash { 0%, 100% { stroke: var(--action); } 50% { stroke: #e0a100; fill: rgba(224, 161, 0, .25); } }
@media (prefers-reduced-motion: reduce) { .bc-sh-ov rect[data-sh-flash] { animation: none; fill: rgba(224, 161, 0, .25); } }
.bc-sh-menu { position: fixed; z-index: 10000; display: grid; min-width: 11rem; padding: .2rem; background: var(--sheet, #fff); border: var(--pen-1, 1px) solid var(--line); box-shadow: 0 2px 8px rgba(0, 0, 0, .25); }
.bc-sh-menu button { text-align: left; background: none; border: 0; padding: .3rem .5rem; font: inherit; color: inherit; cursor: pointer; }
.bc-sh-menu button:hover, .bc-sh-menu button:focus-visible { background: var(--action); color: var(--sheet, #fff); }
.bc-onsheet { display: inline-flex; align-items: center; gap: .3rem; font-size: var(--fs-sm, .875rem); white-space: nowrap; }
.bc-sh-head { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: end; margin-bottom: .5rem; }
.bc-sh-head label { display: grid; gap: .1rem; font-size: var(--fs-sm, .875rem); }
.bc-dialog.bc-ns-dlg { width: min(72rem, calc(100vw - 2rem)); max-width: none; max-height: calc(100vh - 2rem); }
.bc-ns-body { display: grid; grid-template-columns: 13rem minmax(0, 1fr) auto; gap: .75rem; align-items: start; }
.bc-ns-body label { display: grid; gap: .1rem; font-size: var(--fs-sm, .875rem); margin-bottom: .4rem; }
.bc-ns-body textarea { width: 100%; resize: vertical; }
.bc-ns-list { list-style: none; margin: 0 0 .4rem; padding: 0; display: grid; gap: .2rem; max-height: 40vh; overflow: auto; }
.bc-ns-list button { width: 100%; text-align: left; }
.bc-ns-preview { background: #fff; border: var(--pen-1, 1px) solid var(--line); max-height: 55vh; overflow: auto; }
.bc-ns-preview svg { display: block; }
@media (max-width: 900px) { .bc-ns-body { grid-template-columns: 1fr; } }
.bc-sh-sel { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-top: .4rem; font-size: var(--fs-sm, .875rem); min-height: 2rem; }
@media (max-width: 760px) { .bc-sh-body { grid-template-columns: 1fr; } .bc-sh-src { max-height: 30vh; } }
.bc-co-chip { display: inline-flex; align-items: center; gap: .35rem; font-size: var(--fs-sm, .875rem); white-space: nowrap; }
.bc-co-chip[hidden] { display: none; }
.bc-dup-modes { border: 0; padding: 0; margin: .5rem 0; display: grid; gap: .4rem; }
.bc-dup-modes legend { font-size: var(--fs-sm, .875rem); font-weight: 600; margin-bottom: .2rem; }
.bc-dup-mode { display: flex; gap: .5rem; align-items: flex-start; font-size: var(--fs-sm, .875rem); }
.bc-dup-mode input { margin-top: .2rem; }
`;

export function mountViewsBim(modelUi, o = {}) {
  if (typeof document !== 'undefined' && !document.getElementById('bc-pb-css')) { const st = document.createElement('style'); st.id = 'bc-pb-css'; st.textContent = CSS; document.head.append(st); }
  const R = { views: new Map(), rcps: new Map(), templates: [], sheets: [], callouts: [], copies: [], folders: [], dviews: [], existing: new Set(), fui: null, open: new Set(['unfiled', 'plans', 'rcp', 'callouts', 'drafting', 'copies', 'missing', 'sheets', 'tpl', 'families']), sec: null, crop: null, under: null, co: null, chip: null };
  let A = null, DV = null, SB = null, VT = null;   // DV: drafting-views-ui.js (MW.236), mounted below once A is there; SB: scope-boxes-views.js (MW.656)
  const t = (...a) => A.t(...a);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const L = (mm) => fmtLen(mm, A.units());
  const field = (label, input, attrs = {}) => el('label', { className: 'bc-dlg-field', ...attrs }, el('span', {}, label), input);
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });
  function read() {
    const w = W();
    if (!w) { R.views = new Map(); R.rcps = new Map(); R.templates = []; R.sheets = []; R.callouts = []; R.copies = []; R.folders = []; R.dviews = []; return; }
    try { R.views = readPlanViews(w); R.rcps = readPlanViews(w, 'rcp'); R.templates = readTemplates(w); R.sheets = readSheets(w); R.callouts = readCallouts(w); R.copies = readCopies(w); R.folders = readFolders(w); } catch (e) { R.views = new Map(); R.rcps = new Map(); R.templates = []; R.sheets = []; R.callouts = []; R.copies = []; }
    try { R.dviews = readDraftingViews(w); } catch (e) { R.dviews = []; }   // MW.236
    try { R.su?.reread(); } catch (e) { /* MW.299: the schemes stay as they were */ }
    // the callout shown was deleted (or its parent's level): back to the level's own view
    if (isDraftingId(A.S.callout)) { const v = R.dviews.find((x) => x.id === A.S.callout); if (!v || (DV && DV.holder(v)?.id !== A.S.level)) A.S.callout = null; }   // MW.236: deleted, or another level was chosen
    else if (A.S.callout && !rootOf(A.S.callout)) A.S.callout = null;
  }
  const levelOf = (id) => A.S.data?.levels.find((l) => l.id === id) || null;
  const levelByGuid = (g) => A.S.data?.levels.find((l) => l.guid === g) || null;
  /** The view range in force on a level: null = no settings of its own (model-ui.js keeps its plain cut). MW.656: a view set to
   *  crop from a scope box takes the box's rectangle as its crop. */
  const plainRange = () => ({ kind: 'plan', cut: 1200, top: null, bottom: 0, depth: 50, scale: 0, crop: null, underlay: '', hiddenClasses: new Set(), hiddenGuids: new Set(), template: '' });
  function rangeOf(levelId, kind = 'plan', callout = null) {
    const r = ownRange(levelId, kind, callout);
    if (isDraftingId(callout)) return r;
    const g = levelOf(levelId)?.guid, key = callout ? 'callout:' + callout : g ? (kind === 'rcp' ? 'rcp:' : 'plan:') + g : null;
    const box = key && SB ? SB.boxById(SB.showIn().get('crop:' + key)) : null;
    if (!box) return r;
    const e = r || { ...plainRange(), kind };
    return { ...e, crop: SB.cropFor(box, levelId, e), cropBox: box.id, ...(callout ? { callout } : {}) };
  }
  function ownRange(levelId, kind = 'plan', callout = null) {
    if (isDraftingId(callout)) return DV?.rangeOf(callout) || null;   // MW.236
    // 0.9 D8.12-A: a duplicated view: an own copy's range is its own; a linked one shows its source's
    const cp = callout ? R.copies.find((x) => x.id === callout) : null;
    if (cp) {
      if (cp.mode === 'linked') { const p = parseViewKey(cp.of); const e = rangeOf(levelId, kind, p?.kind === 'callout' ? p.ref : null); return e ? { ...e, callout: cp.id } : e; }
      if (cp.mode === 'dependent') { const p = parseViewKey(cp.of); const e = rangeOf(levelId, kind, p?.kind === 'callout' ? p.ref : null) || { ...plainRange(), kind }; const { cropBox, ...rest } = e; return { ...rest, crop: cp.range.crop, callout: cp.id }; }   // MW.656: all of its parent's, its own crop
      const e = effectiveView({ ...cp.range, kind }, R.templates, levelOf(levelId)?.height || 3000, kind);
      return { ...e, crop: cp.range.crop, ...(cp.range.template ? {} : { scale: cp.range.scale }), callout: cp.id, ...(cp.range.only ? { only: cp.range.only, overall: cp.range.overall, axis: cp.range.axis } : {}) };   // MW.1649: a plan of chosen elements alone
    }
    const v = (kind === 'rcp' ? R.rcps : R.views).get(levelId);
    const c = callout ? R.callouts.find((x) => x.id === callout) : null;
    if (!v && !c) return null;
    // 0.6 DC.117 (c): a callout draws its parent's view (as model-ui.js would with no settings of its own) cropped, at its scale
    const e = v || kind === 'rcp' ? effectiveView(v || null, R.templates, levelOf(levelId)?.height || 3000, kind)
      : { kind, cut: 1200, top: null, bottom: 0, depth: 50, scale: 0, crop: null, underlay: '', hiddenClasses: new Set(), hiddenGuids: new Set(), template: '' };
    if (c) Object.assign(e, { crop: c.crop, scale: c.scale, callout: c.id });
    // MW.246: a callout of a duplicated view (or of a callout) is turned as its parent is
    const pk = c ? parseViewKey(c.parent) : null;
    if (pk?.kind === 'callout' && rootOf(c.id)) { const p = rangeOf(levelId, kind, pk.ref); if (p) Object.assign(e, { turnBy: p.turnBy, turnDeg: p.turnDeg }); }
    return e;
  }
  // ------------------------------------------------------------------------------------- callouts (0.6 DC.117 (c))
  const levelGuids = () => new Set((A.S.data?.levels || []).map((l) => l.guid));
  // 0.9 D8.12-A: callouts and duplicated views share one chain (a callout drawn inside a copy, a copy of a callout)
  const rootOf = (id) => { const r = copyRoot(R.copies, R.callouts, id, { levels: levelGuids() }); return r && (r.kind === 'plan' || r.kind === 'rcp') ? { kind: r.kind, level: r.ref, chain: r.chain } : null; };
  const copyOf = (id) => R.copies.find((x) => x.id === id) || null;
  /** The key of the view shown: 'callout:<id>', else 'rcp:' / 'plan:' + the level's GlobalId. */
  function viewKey() {
    if (isDraftingId(A.S.callout)) return 'drafting:' + A.S.callout;   // MW.236
    if (A.S.callout && copyOf(A.S.callout)) return annotationKey(R.copies, A.S.callout);   // 0.9 D8.12-A: a linked copy draws in its source
    if (A.S.callout) return 'callout:' + A.S.callout;
    const g = levelOf(A.S.level)?.guid;
    return g ? (A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + g : null;
  }
  /** A view key in words: "Level 1 floor plan", "Level 1 ceiling plan", a callout's name. */
  function viewName(key) {
    if (idOfKey(key)) return DV?.nameOf(idOfKey(key)) || t('model.co.gone');   // MW.236
    const p = parseViewKey(key);
    if (!p) return '';
    if (p.kind === 'callout') return R.callouts.find((c) => c.id === p.ref)?.name || copyOf(p.ref)?.name || t('model.co.gone');
    if (p.kind === 'elevation' || p.kind === 'section') return anyName(key);   // MW.1486
    const lv = levelByGuid(p.ref);
    return lv ? t(p.kind === 'rcp' ? 'model.co.of.rcp' : 'model.co.of.plan', { level: lv.name }) : t('model.co.gone');
  }
  /** Where a view is placed: "<n> / <sheet number>" (its place among the sheet's views), else ''. MW.669: any view key, so callout tags,
   *  section heads and elevation markers say it the same way. */
  function sheetRef(key) {
    const r = sheetRefOf(R.sheets, key);
    return r ? t('model.co.ref', r) : '';
  }
  // ------------------------------------------------------------ MW.73: open a view placed on a sheet, and the way back ("On sheet A-101")
  /** The browser row of a view key: opening is the SAME call a click on that row makes (view tabs, the plan pane, the schedule picker). */
  function rowOfKey(key) {
    const m = /^([a-z0-9]+):(.*)$/.exec(key), q = (a, v) => A.root.querySelector('[data-pb-tree] [' + a + '="' + String(v).replace(/["\\]/g, '') + '"]');
    if (!m) return q('data-pb-sched', key);
    return { plan: () => q('data-pb-plan', m[2]), rcp: () => q('data-pb-rcp', m[2]), elevation: () => q('data-pb-elev', m[2]), section: () => q('data-pb-section', m[2]),
      callout: () => q('data-pb-callout', m[2]) || q('data-pb-copy', m[2]), drafting: () => q('data-pb-drafting', m[2]), unrolled: () => q('data-pb-unrolled', m[2]) }[m[1]]?.() || null;
  }
  function openByKey(key, kind) {
    const b = rowOfKey(key);
    if (!b) return false;
    b.click();
    if (kind === 'plan') b.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));   // with view tabs a click on a plan row selects it, a double-click opens its tab
    return true;
  }
  const tabsOn = () => { const q = { open: false }; try { A.root.dispatchEvent(new CustomEvent('bc-views-tabs', { detail: q })); } catch (e) { /* none */ } return q.open; };
  /** Open the placed views of a sheet: placed = [index, ...] of sheet.views (all of them when absent). Says what it did on the status line; changes nothing in the model. */
  function openPlaced(sheet, placed = null) {
    const idx = placed || (sheet.views || []).map((_, i) => i);
    const found = idx.map((i) => ({ i, tg: placedViewTarget(sheet, i) })), openable = found.filter((x) => x.tg.kind);
    if (!openable.length) { A.host.status(t(idx.length === 1 && found[0].tg.why === 'copy' ? 'model.sh.open.copy' : 'model.sh.open.none'), true); return 0; }
    const tabs = tabsOn(), list = tabs ? openable : openable.slice(0, 1), opened = [];
    for (const x of list) if (openByKey(x.tg.key, x.tg.kind)) opened.push(x);
    if (!opened.length) { A.host.status(t('model.sh.open.gone'), true); return 0; }
    const name = (x) => anyName(x.tg.key) || x.tg.key;
    if (!tabs && openable.length > 1) A.host.status(t('model.sh.open.first', { name: name(opened[0]), others: openable.slice(1).map(name).join(', ') }));
    else A.host.status(t('model.sh.open.done', { n: opened.length, names: opened.map(name).join(', ') }));
    return opened.length;
  }
  /** Sheets the open view is placed on (the view tab's key: a plan, a ceiling plan, a callout, an elevation or a section). */
  function openViewKey() { return A.ask('elevationKey') || (A.S.on ? viewKey() : null); }
  function renderOnSheet() {
    // the header of the open view: under the title of an elevation or section in the plan pane, else above the plan (the model bar can be hidden in a layout)
    const evh = A.root.querySelector('[data-ev-dialog] > h2'), wrap = A.root.querySelector('[data-plan-wrap]');
    if (!R.onSheet) R.onSheet = el('span', { className: 'bc-onsheet', 'data-on-sheet': '', hidden: true });
    const home = evh ? () => evh.after(R.onSheet) : wrap ? () => wrap.before(R.onSheet) : null;
    if (!home) return;
    if (!R.onSheet.isConnected || (evh ? R.onSheet.previousElementSibling !== evh : R.onSheet.nextElementSibling !== wrap)) home();
    const key = openViewKey(), on = key ? sheetsOfView(R.sheets, key) : [];
    R.onSheet.hidden = !on.length;
    if (!on.length) { R.onSheet.replaceChildren(); return; }
    const label = (x) => x.number || x.name || t('model.sh.untitled');
    R.onSheet.replaceChildren(...on.map((x, n) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-on-sheet-open': x.sheetId, title: t('model.sh.onsheet.open', { sheet: label(x) }), onClick: () => openSheet(x.sheetId, { flash: x.placedId }) }, (n === 0 ? t('model.sh.onsheet', { sheet: label(x) }) : label(x)))));
  }
  /** MW.1486: the root of a callout drawn on a section or elevation (null: a plan's, or gone). */
  const projOf = (id) => { let secs = []; try { const w = W(); secs = w ? readSectionLines(w) : []; } catch (e) { secs = []; } return projectedRoot(R.callouts, id, new Set(secs.map((x) => x.guid))); };
  function openCallout(id) {
    if (R.callouts.some((c) => c.id === id) && projOf(id)) { if (!A.S.on) modelUi.show(true); A.ask('elevationOpen', 'callout:' + id); return; }
    const r = rootOf(id), lv = r ? levelByGuid(r.level) : null;
    if (!lv) { A.host.status(t('model.co.missing'), true); return; }
    if (!A.S.on) modelUi.show(true);
    A.showKind(lv.id, r.kind, id);
  }
  /** Back from a callout to its parent view. */
  function backToParent() {
    const cp = copyOf(A.S.callout);
    const c = R.callouts.find((x) => x.id === A.S.callout);
    const p = cp ? parseViewKey(cp.of) : c ? parseViewKey(c.parent) : null;
    if (p?.kind === 'callout') { openCallout(p.ref); return; }
    const lv = p ? levelByGuid(p.ref) : levelOf(A.S.level);
    if (lv) A.showKind(lv.id, p?.kind === 'rcp' ? 'rcp' : 'plan');
  }
  const bubbleR = () => 5 * (rangeOf(A.S.level, A.S.kind, A.S.callout)?.scale || (isMetric(A.units()) ? 50 : 48));   // 5 mm on paper
  const tagOf = (c, r, T = activeTurn()) => { const b = viewCrop(c.crop, T); return unturnPt([b[2] + r * 1.6, b[3] + r * 1.6], T); };
  /** The callouts drawn on this view: their rectangles, a leader and a tag bubble (name, and where it is placed). */
  function addCallouts(scene) {
    const key = viewKey();
    if (!key) return;
    const r = bubbleR();
    // MW.1269: the view's switch "Sheet reference on callouts" (on unless turned off, or off in its template)
    const refs = !rangeOf(A.S.level, A.S.kind, A.S.callout)?.noSheetRef;
    for (const c of R.callouts) {
      if (c.parent !== key || !rootOf(c.id)) continue;
      // MW.246: the rectangle is square to the page of the view it is drawn on
      const T = scene.turn || 0, box = viewCrop(c.crop, T), [p0, p1, p2, p3] = rectCorners(box, T), at = tagOf(c, r, T), k = Math.SQRT1_2;
      const lead = unturnPt([box[2] + r * 1.6 - r * k, box[3] + r * 1.6 - r * k], T);
      scene.symbols.push({ key: null, callout: c.id, lines: [[...p0, ...p1], [...p1, ...p2], [...p2, ...p3], [...p3, ...p0], [...p2, ...lead]], arcs: [{ c: at, r, a0: 0, a1: Math.PI * 2 }] });
      const on = refs ? calloutSheetRef(c.id, R.sheets) : null;
      scene.rooms.push({ key: null, callout: c.id, at, label: refs ? [c.name, on ? t('model.co.ref', { n: on.n, sheet: on.number }) : '\u2013'] : [c.name] });
    }
  }
  /** MW.1269: resting the pointer on a callout's tag says every sheet that draws it. */
  function tagTip(e) {
    const canvas = e.target;
    if (canvas?.tagName !== 'CANVAS' || !canvas.closest('[data-plan-wrap]')) return;
    let tip = '';
    const key = A.S.on ? viewKey() : null, p = key && A.pv()?.toPlan(e.clientX, e.clientY);
    if (p && !rangeOf(A.S.level, A.S.kind, A.S.callout)?.noSheetRef) {
      const r = bubbleR(), c = R.callouts.find((x) => x.parent === key && rootOf(x.id) && Math.hypot(p[0] - tagOf(x, r)[0], p[1] - tagOf(x, r)[1]) <= r * 1.15);
      const on = c ? calloutSheetRef(c.id, R.sheets) : null;
      if (on) tip = t('model.co.tip', { name: c.name, sheets: [on.number, ...on.more].join(', ') });
    }
    if (tip) { canvas.title = tip; canvas.dataset.coTip = '1'; }
    else if (canvas.dataset.coTip) { canvas.removeAttribute('title'); delete canvas.dataset.coTip; }
  }
  /** Select tool: a click on a callout's tag opens it. */
  function tagClick(p) {
    const key = viewKey(), r = bubbleR();
    const c = R.callouts.find((x) => x.parent === key && rootOf(x.id) && Math.hypot(p[0] - tagOf(x, r)[0], p[1] - tagOf(x, r)[1]) <= r * 1.15);
    if (!c) return false;
    openCallout(c.id);
    return true;
  }
  /** The model bar says when a callout is shown, with the way back to its parent. */
  function renderChip() {
    const kindSel = A.root.querySelector('[data-model-viewkind]');
    if (!kindSel) return;
    if (!R.chip?.isConnected) {
      R.chip = el('span', { className: 'bc-co-chip', 'data-co-chip': '', hidden: true });
      (kindSel.closest('label') || kindSel).after(R.chip);
    }
    const cp = A.S.on && A.S.callout ? copyOf(A.S.callout) : null;
    if (cp) {   // 0.9 D8.12-A
      R.chip.hidden = false;
      R.chip.replaceChildren(el('strong', {}, t('model.dup.chip.' + cp.mode, { name: cp.name })),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-co-back': '', title: t('model.co.back', { name: viewName(cp.of) }), onClick: () => backToParent() }, icon('bi-arrow-90deg-up'), ' ' + t('model.co.up')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cp-chipedit': cp.id, title: t('model.dup.edit', { name: cp.name }), 'aria-label': t('model.dup.edit', { name: cp.name }), onClick: () => editCopy(cp.id) }, icon('bi-sliders')));
      return;
    }
    const c = A.S.on && A.S.callout ? R.callouts.find((x) => x.id === A.S.callout) : null;
    R.chip.hidden = !c;
    if (!c) { R.chip.replaceChildren(); return; }
    R.chip.replaceChildren(el('strong', {}, t('model.co.chip', { name: c.name })),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-co-back': '', title: t('model.co.back', { name: viewName(c.parent) }), onClick: () => backToParent() }, icon('bi-arrow-90deg-up'), ' ' + t('model.co.up')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-co-edit': c.id, title: t('model.co.edit', { name: c.name }), 'aria-label': t('model.co.edit', { name: c.name }), onClick: () => editCallout(c.id) }, icon('bi-sliders')));
  }
  const defaultScale = () => (isMetric(A.units()) ? 20 : 24);
  function nextName() { let n = R.callouts.length + 1; while (R.callouts.some((c) => c.name === t('model.co.default', { n }))) n++; return t('model.co.default', { n }); }
  /** The Callout tool: two corners on the view shown (a plan, a ceiling plan, a callout); `edit` = draw an existing one's again. */
  function startCallout(edit = null) {
    if (!A.S.on) modelUi.show(true);
    // MW.1486: on a section or elevation the rectangle is dragged in that view
    const open = A.ask('elevationKey');
    if (!edit && open && window.bimcraftViewCallouts?.start()) return;
    if (edit && projOf(edit)) { const c = R.callouts.find((x) => x.id === edit); A.ask('elevationOpen', c.parent); window.bimcraftViewCallouts?.start(edit); return; }
    if (edit) { const c = R.callouts.find((x) => x.id === edit); const p = c ? parseViewKey(c.parent) : null; if (p?.kind === 'callout') openCallout(p.ref); else { const lv = p ? levelByGuid(p.ref) : null; if (lv) A.showKind(lv.id, p.kind); } }
    R.co = { edit, a: null, at: null };
    A.setTool('callout');
    R.co = { edit, a: null, at: null };
  }
  function calloutClick(p) {
    const c = R.co;
    if (!c) return;
    if (!c.a) { c.a = p.slice(); const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.callout2'); return; }
    const T = activeTurn(), drawn = pageRect(c.a, p, T), rect = storedCrop(drawn, T);   // MW.246: drawn on the page, kept as centre and size
    if (rect[2] - rect[0] < 100 || rect[3] - rect[1] < 100) { A.host.status(t('model.err.vr.crop'), true); return; }
    R.co = null;
    A.setTool('select');
    if (c.edit) {
      const was = R.callouts.find((x) => x.id === c.edit);
      const why = run(saveCallout({ id: c.edit, crop: rect }), { label: was?.name || '', verb: t('model.verb.changed') });
      if (why) A.host.status(why, true);
      return;
    }
    const name = nextName(), parent = viewKey();
    const why = run(saveCallout({ name, parent, crop: rect, scale: defaultScale() }), { label: name, verb: t('model.verb.made') });
    if (why) A.host.status(why, true); else A.host.status(t('model.co.made', { name }));
  }
  function calloutOverlay(o) {
    const c = R.co;
    if (!c || A.S.tool !== 'callout' || !c.a || !c.at) return;
    const [x0, y0] = c.a, [x1, y1] = c.at;
    o.lines.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
    o.hud = { p: c.at, text: L(Math.abs(x1 - x0)) + ' × ' + L(Math.abs(y1 - y0)) };   // i18n-ignore: width × height
  }
  /** FX.854: save the callout's elements in a file of their own → why it could not be done (the dialog stays open), or null. */
  function detailOfCallout(c) {
    const r = rootOf(c.id), lv = r ? levelByGuid(r.level) : null, side = projOf(c.id);
    if (!lv && !side) return t('model.co.missing');
    try {
      const d = side ? projectedDetail(A, c, side.key) : calloutDetail(A, c, lv, A.turnOf(rangeOf(lv.id, r.kind, c.id)));
      A.host.download(d.name, d.bytes, 'application/x-step');
      A.host.status(t('model.co.detail.done', { n: d.count, file: d.name }));
      return null;
    } catch (e) {
      if (!e.key) console.error(e);
      return e.key ? t(e.key) : t('model.co.detail.failed', { why: String(e.message || e) });
    }
  }
  /** FX.854: the detail file a callout of a section or elevation shows → { own: its own, or its parent's; words } | null. */
  function shownDetail(c, side) {
    const w = side && W(), all = w ? readDetailViews(w) : new Map(), r = all.size ? detailFor(all, c.id, { callouts: R.callouts }) : null, plane = r && viewPlane(w, side.key);
    return plane && shows(r, plane, c.crop) ? { own: all.has(c.id), words: detailWords({ file: r.file, on: r.on, stale: staleOf(r, plane, c.crop) }, t) } : null;
  }
  async function showDetail(id, file) {
    A.host.status(t('detailview.reading', { file: file.name }));
    const why = await showDetailFile(A, file, {
      find: () => { const callout = R.callouts.find((x) => x.id === id), side = callout && projOf(id); return side ? { callout, key: side.key } : null; },
      commit: (op, c) => runIn(op, { label: c.name, verb: t('model.verb.changed') }),
    });
    A.host.status(why || t('detailview.done', { file: file.name }), !!why);
  }
  /** A callout's name, scale, parent; draw its rectangle again; delete it (and the callouts inside it, asked first). */
  function editCallout(id) {
    const c = R.callouts.find((x) => x.id === id);
    if (!c) return;
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-co-name': '', value: c.name, maxLength: 60 });
    const u = A.units(), list = projOf(id) ? calloutScales(isMetric(u), scalesFor(u)) : scalesFor(u);   // MW.1486: detail scales for a section's or elevation's
    const scale = el('select', { className: 'select-cc', 'data-co-scale': '' }, el('option', { value: '0' }, t('model.pv.scale.fit')), ...list.map((x) => el('option', { value: String(x.ratio) }, x.label)));
    scale.value = list.some((x) => x.ratio === c.scale) ? String(c.scale) : '0';
    const side = projOf(id), missing = !rootOf(id) && !side, det = shownDetail(c, side);
    dialog({ 'data-co-dialog': '' }, t('model.co.title', { name: c.name }),
      [field(t('model.co.name'), nm), field(t('model.pv.scale'), scale), el('p', { className: 'bc-muted', 'data-co-parent': '' }, t(missing ? 'model.co.parent.missing' : 'model.co.parent', { name: viewName(c.parent) })),
        el('p', { className: 'bc-muted' }, t('model.co.note')), det ? el('p', { 'data-co-shown': '' }, det.words) : null].filter(Boolean),
      [btn('ok', t('model.co.ok'), { 'data-co-ok': '' }, true), missing ? null : btn('open', t('model.co.open'), { 'data-co-open': '' }), missing ? null : btn('redraw', t('model.co.redraw'), { 'data-co-redraw': '' }),
        missing ? null : btn('detail', t('model.co.detail'), { 'data-co-detail': '' }),
        side ? btn('show', t('detailview.show'), { 'data-co-show': '' }) : null, det?.own ? btn('unshow', t('detailview.model'), { 'data-co-unshow': '' }) : null,
        btn('delete', t('model.co.delete'), { 'data-co-delete': '' }), btn('cancel', t('model.gp.cancel'))].filter(Boolean),
      (what) => {
        if (what === 'cancel' || !what) return null;
        if (what === 'detail') return detailOfCallout(c);
        if (what === 'show') { pickDetailFile(A.root, (f) => showDetail(id, f)); return null; }
        if (what === 'unshow') return runIn(setDetailView(id, null), { label: c.name, verb: t('model.verb.changed') });
        if (what === 'delete') { setTimeout(() => askDelete(id), 0); return null; }
        if (what === 'open') { setTimeout(() => openCallout(id), 0); return null; }
        if (!nm.value.trim()) return t('model.err.co.name');
        const why = run(saveCallout({ id, name: nm.value, scale: Number(scale.value) || 0 }), { label: nm.value.trim(), verb: t('model.verb.changed') });
        if (!why && what === 'redraw') setTimeout(() => startCallout(id), 0);
        return why;
      });
  }
  function askDelete(id) {
    const c = R.callouts.find((x) => x.id === id);
    if (!c) return;
    const inside = calloutsInside(R.callouts, id);
    if (!inside.length) { const why = run(deleteCallout(id), { label: c.name, verb: t('model.verb.deleted') }); if (why) A.host.status(why, true); return; }
    dialog({ 'data-co-confirm': '' }, t('model.co.del.title', { name: c.name }), [el('p', {}, t('model.co.del.inside', { n: inside.length }))],
      [btn('yes', t('model.co.del.yes', { n: inside.length + 1 }), { 'data-co-yes': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => (what === 'yes' ? run(deleteCallout(id), { label: c.name, verb: t('model.verb.deleted') }) : null));
  }
  // ------------------------------------------------------------------------------- duplicated views (0.9 D8.12-A)
  /** A view key in words, for any view Duplicate takes (elevations and sections too). */
  function anyName(key) {
    const m = /^(elevation|section):(.+)$/.exec(key || '');
    if (m?.[1] === 'elevation') return t('res.sh.elev.' + m[2]);
    if (m?.[1] === 'section') { let n = ''; try { n = readSectionLines(W()).find((x) => x.guid === m[2]) || null; } catch (e) { n = null; } return sectionTitle(n); }
    if (/^unrolled:/.test(key || '')) return A.ask('unrolledName', key.slice(9)) || t('model.un.name');   // MW.762
    return viewName(key);
  }
  const dupButton = (key) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-dup': key, title: t('model.dup.button.title', { name: anyName(key) }), 'aria-label': t('model.dup.button.title', { name: anyName(key) }), onClick: () => askDuplicate(key) }, icon('bi-copy'));
  function nextCopyName(key) { const base = anyName(key); let name = t('model.dup.default', { name: base }), n = 2; while (R.copies.some((c) => c.name === name)) name = t('model.dup.defaultn', { name: base, n: n++ }); return name; }
  /** Duplicate: a name and Own copy / Linked; the working style says which is offered first. */
  function askDuplicate(key) {
    if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return; }
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-dup-name': '', value: nextCopyName(key), maxLength: 60 });
    const first = readStyle().dup;
    const radio = (mode) => { const r = el('input', { type: 'radio', name: 'bc-dup-mode', value: mode, 'data-dup-mode': mode }); r.checked = mode === first; return el('label', { className: 'bc-dup-mode' }, r, el('span', {}, el('strong', {}, t('model.dup.' + mode)), ' ', el('span', { className: 'bc-muted' }, t('model.dup.' + mode + '.hint')))); };
    dialog({ 'data-dup-dialog': '' }, t('model.dup.title', { name: anyName(key) }),
      [field(t('model.dup.name'), nm), el('fieldset', { className: 'bc-dup-modes' }, el('legend', {}, t('model.dup.mode')), radio('own'), radio('linked'), canDepend(key, R.copies) ? radio('dependent') : null), el('p', { className: 'bc-muted' }, t('model.dup.note'))],
      [btn('ok', t('model.dup.ok'), { 'data-dup-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const mode = A.root.querySelector('[data-dup-dialog] [data-dup-mode]:checked')?.value || first;
        if (!nm.value.trim()) return t('model.err.co.name');
        const name = nm.value.trim();
        const why = runIn(duplicateView({ of: key, mode, name }), { label: name, verb: t('model.verb.made') });
        if (why) return why;
        A.host.status(t('model.dup.made.' + mode, { name }));
        if (!projectedKind(key)) setTimeout(() => { read(); const c = R.copies.filter((x) => x.name === name).pop(); if (c) openCallout(c.id); }, 0);
        return null;
      });
  }
  function openCopy(id) {
    const c = copyOf(id);
    if (!c) return;
    if (projectedKind(c.base)) { if (c.mode === 'own') openProjected(c.base, id); else A.host.status(t('model.dup.onsheets'), false); return; }
    openCallout(id);
  }
  /** A copy's dialog: name; View range or Graphics (own copies); Make own copy (linked ones); Open; Delete. */
  function editCopy(id) {
    const c = copyOf(id);
    if (!c) return;
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-cp-name': '', value: c.name, maxLength: 60 });
    const missing = !copyRoot(R.copies, R.callouts, id, { levels: levelGuids(), sections: null });
    const proj = projectedKind(c.base);
    // MW.701: a dependent elevation or section: its own crop is typed here (it has no drawing tool), or taken from a scope box
    const ownCrop = proj && c.mode === 'dependent' && !missing ? el('input', { type: 'text', className: 'bc-input', 'data-cp-crop': '', value: (c.range?.crop || []).map((v) => Math.round(v)).join(', ') }) : null;
    dialog({ 'data-cp-dialog': '' }, t('model.dup.edit', { name: c.name }),
      [field(t('model.dup.name'), nm), el('p', { className: 'bc-muted', 'data-cp-mode': c.mode }, t('model.dup.is.' + c.mode, { name: anyName(c.of) })), el('p', { className: 'bc-muted' }, t('model.dup.' + c.mode + '.hint')),
        ...(ownCrop ? [field(t('proj.crop'), ownCrop)] : []),
        ...(c.mode === 'dependent' && !missing ? SB?.cropFields('callout:' + id, proj ? c.base : null) || [] : [])],
      [btn('ok', t('model.co.ok'), { 'data-cp-ok': '' }, true),
        !missing && c.mode === 'own' ? btn('range', t(proj ? 'proj.settings' : 'model.pv.button'), { 'data-cp-range': '' }) : null,
        !missing && c.mode === 'linked' ? btn('own', t('model.dup.makeown'), { 'data-cp-makeown': '' }) : null,
        !missing && c.mode === 'dependent' ? btn('own', t('model.dup.detach'), { 'data-cp-detach': '' }) : null,
        !missing && c.mode === 'dependent' && !proj ? btn('cropdraw', t('model.pv.crop.draw'), { 'data-cp-cropdraw': '' }) : null,
        !missing && !proj ? btn('open', t('model.co.open'), { 'data-cp-open': '' }) : null,
        btn('delete', t('model.co.delete'), { 'data-cp-delete': '' }), btn('cancel', t('model.gp.cancel'))].filter(Boolean),
      (what) => {
        if (what === 'cancel' || !what) return null;
        if (what === 'delete') { if (A.S.callout === id) backToParent(); return runIn(deleteCopy(id), { label: c.name, verb: t('model.verb.deleted') }); }
        if (what === 'open') { setTimeout(() => openCopy(id), 0); return null; }
        if (what === 'own') return runIn(makeOwn(id), { label: c.name, verb: t('model.verb.changed') });
        if (!nm.value.trim()) return t('model.err.co.name');
        let why = nm.value.trim() === c.name ? null : runIn(saveCopy(id, { name: nm.value }), { label: nm.value.trim(), verb: t('model.verb.changed') });
        if (!why && ownCrop) {
          const text = ownCrop.value.trim(), parts = text ? text.split(',') : null, crop = parts ? parts.map((x) => Number(x.trim())) : null;
          if (crop && (parts.length !== 4 || parts.some((x) => !x.trim()) || crop.some((x) => !Number.isFinite(x)))) return t('proj.crop_error');
          if ((crop || []).join() !== (c.range?.crop || []).map((v) => Math.round(v)).join()) why = runIn(saveCopy(id, { range: { crop } }), { label: c.name, verb: t('model.verb.changed') });
        }
        if (!why && c.mode === 'dependent') why = SB?.applyCrop('callout:' + id, what === 'cropdraw') || null;
        if (!why && what === 'cropdraw') setTimeout(() => { const r = rootOf(id); if (r) startCrop(r.level, r.kind, id); }, 0);
        if (!why && what === 'range') setTimeout(() => { if (proj) openProjected(c.base, id); else { const r = rootOf(id); if (r) openRange(r.level, r.kind, id); } }, 0);
        return why;
      });
  }
  const guidOfKey = (k) => { const ed = A.ed(); if (!ed) return null; try { return ed.api.GetLine(ed.mid, k - A.kb(), false)?.GlobalId?.value || null; } catch (e) { return null; } };

  // ---------------------------------------------------------------------------------------------- the project browser
  function section() {
    if (R.sec?.isConnected) return R.sec;
    const links = A.root.querySelector('[data-links-sec]');
    if (!links) return null;
    R.sec = el('section', { className: 'bc-sec bc-pb', 'data-pb-sec': '' }, el('h2', { className: 'bc-h' }, t('model.pb.title')), el('div', { 'data-pb-tree': '' }));
    links.before(R.sec);
    return R.sec;
  }
  function group(key, title, n, items, actions = []) {
    const d = el('details', { 'data-pb-group': key }, el('summary', {}, title + (n !== null ? ' (' + n + ')' : '')), items.length ? el('ul', {}, ...items) : null, actions.length ? el('div', { className: 'bc-pb-actions' }, ...actions) : null);
    d.open = R.open.has(key);
    d.addEventListener('toggle', () => { if (d.open) R.open.add(key); else R.open.delete(key); });
    return d;
  }
  const row = (attrs, label, onClick, ...extra) => el('li', {}, el('button', { type: 'button', className: 'bc-pb-go', ...attrs, onClick }, label), ...extra);
  const small = (attrs, label, onClick, ic) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs, onClick }, ic ? icon(ic) : null, ic ? ' ' + label : label);
  function render() {
    const sec = section();
    if (!sec) return;
    const tree = sec.querySelector('[data-pb-tree]');
    const levels = (A.S.data?.levels || []).slice().reverse();
    const evKey = () => A.ask('elevationKey') || null;   // FX.612: the elevation or section shown in the plan pane
    const plans = levels.map((l) => {
      const v = R.views.get(l.id);
      return row({ 'data-pb-plan': l.guid, 'aria-current': l.id === A.S.level && A.S.on && A.S.kind !== 'rcp' && !evKey() ? 'true' : null }, l.name, () => { if (!VT?.openRow('plan', l.guid)) goPlan(l.id); },
        v?.template ? el('span', { className: 'bc-pb-tag' }, v.template) : null,
        el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-range': l.guid, title: t('model.pv.open', { level: l.name }), 'aria-label': t('model.pv.open', { level: l.name }), onClick: () => openRange(l.guid) }, icon('bi-sliders'), ' ' + t('model.pv.button')), dupButton('plan:' + l.guid));
    });
    // 0.6 DC.117: every level's reflected ceiling plan
    const rcps = levels.map((l) => row({ 'data-pb-rcp': l.guid, 'aria-current': l.id === A.S.level && A.S.on && A.S.kind === 'rcp' && !evKey() ? 'true' : null }, l.name, () => { if (VT?.openRow('rcp', l.guid)) return; A.ask('elevationClose'); A.showKind(l.id, 'rcp'); },
      el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-rcprange': l.guid, title: t('model.pv.rcpopen', { level: l.name }), 'aria-label': t('model.pv.rcpopen', { level: l.name }), onClick: () => openRange(l.guid, 'rcp') }, icon('bi-sliders'), ' ' + t('model.pv.button')), dupButton('rcp:' + l.guid)));
    const openSet = () => A.root.querySelector('[data-res-sheetsopen]')?.click();
    // 0.13 BV.3: the row opens the elevation for editing; the small button at its end plots it (a new sheet with the view on it) in place of the old edit button
    const plotButton = (key) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-plot': key, title: t('model.pb.plot', { name: anyName(key) }), 'aria-label': t('model.pb.plot', { name: anyName(key) }), onClick: () => openSheet(null, { view: key }) }, icon('bi-printer'));
    const graphicButton=(key)=>el('button',{type:'button',className:'bc-pb-ic btn-icon-cc','data-pb-projected':key,title:t('proj.settings'),'aria-label':t('proj.settings'),onClick:()=>openProjected(key)},icon('bi-sliders'));
    const elevs = ['north', 'east', 'south', 'west'].map((s) => row({ 'data-pb-elev': s, 'aria-current': evKey() === 'elevation:' + s ? 'true' : null }, t('res.sh.elev.' + s), () => { if (!VT?.openRow('elevation', 'elevation:' + s)) A.ask('elevationOpen', 'elevation:' + s); },graphicButton('elevation:'+s), dupButton('elevation:' + s), plotButton('elevation:' + s)));
    let secs = [];
    try { const w = W(); secs = w ? readSectionLines(w) : []; } catch (e) { secs = []; }
    const secRow = (s) => row({ 'data-pb-section': s.guid, 'data-pb-elevmarker': s.kind === 'elevation' ? s.name : null, 'aria-current': evKey() === 'section:' + s.guid ? 'true' : null }, sectionTitle(s), () => { if (!VT?.openRow('section', 'section:' + s.guid)) A.ask('elevationOpen', 'section:' + s.guid); },graphicButton('section:'+s.guid), dupButton('section:' + s.guid), plotButton('section:' + s.guid));
    const sections = secs.filter((s) => s.kind !== 'elevation').map(secRow);
    elevs.push(...secs.filter((s) => s.kind === 'elevation').map(secRow));   // 0.10 BT.10: the elevations you placed, after the four sides
    let views3d = [];
    try { const ed = A.ed(); views3d = ed ? readViews(ed.api, ed.mid).views : []; } catch (e) { views3d = []; }
    const v3 = views3d.map((v) => row({ 'data-pb-3d': v.name }, v.name, () => A.root.querySelector('[data-saved-views]')?.click(),
      v.template ? el('span', { className: 'bc-pb-tag' }, v.template) : null,
      el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-3dsettings': v.name, title: t('model.vt.view3d', { name: v.name }), 'aria-label': t('model.vt.view3d', { name: v.name }), onClick: () => KT().open3d(v.name) }, icon('bi-sliders'))));
    const sch = A.schedules?.() || {};
    const schedules = Object.keys(sch).filter((k) => sch[k]?.rows).map((k) => row({ 'data-pb-sched': k }, sch[k].title || t(schedNameKey(k)), () => goSchedule(k)));
    const sheets = R.sheets.map((s) => row({ 'data-pb-sheet': s.id }, (s.number ? s.number + ' ' : '') + (s.title || t('model.sh.untitled')), () => { if (!VT?.sheetRow(s.id)) openSheet(s.id); },
      s.views.length ? el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-sheetviews': s.id, title: t('model.sh.openviews'), 'aria-label': t('model.sh.openviews'), onClick: () => openPlaced(s) }, icon('bi-box-arrow-up-right')) : null));   // MW.73: Open its views
    const tpls = R.templates.map((x) => row({ 'data-pb-tpl': x.name }, x.name, () => openTemplate(x.name), el('span', { className: 'bc-pb-tag' }, t('model.vt.tag', { kind: t('model.vt.kind.plan'), n: [...R.views.values()].filter((v) => v.template === x.name).length }))));
    for (const x of KT().rows()) tpls.push(row({ 'data-pb-tpl': x.name, 'data-pb-tplkind': x.kind }, x.name, () => KT().edit(x.name), el('span', { className: 'bc-pb-tag' }, t('model.vt.tag', { kind: x.kindName, n: x.users }))));
    // 0.6 DC.117 (c): callouts (under the view each is drawn on), and those whose parent is gone
    const coEdit = (c) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-coedit': c.id, title: t('model.co.edit', { name: c.name }), 'aria-label': t('model.co.edit', { name: c.name }), onClick: () => editCallout(c.id) }, icon('bi-sliders'));
    const shown = new Set(R.callouts.filter((c) => rootOf(c.id) || projOf(c.id)).map((c) => c.id));   // MW.1486
    const live = R.callouts.filter((c) => shown.has(c.id)), gone = R.callouts.filter((c) => !shown.has(c.id));
    const callouts = live.map((c) => row({ 'data-pb-callout': c.id, 'aria-current': (A.S.on && A.S.callout === c.id) || evKey() === 'callout:' + c.id ? 'true' : null, title: viewName(c.parent) }, c.name, () => openCallout(c.id), el('span', { className: 'bc-pb-tag' }, viewName(c.parent)), coEdit(c), dupButton('callout:' + c.id)));
    // 0.9 D8.12-A: duplicated views (those whose source is gone are listed under Missing)
    const secSet = new Set(secs.map((x) => x.guid));
    const cpLive = R.copies.filter((c) => copyRoot(R.copies, R.callouts, c.id, { levels: levelGuids(), sections: secSet }));
    const cpEdit = (c) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-cpedit': c.id, title: t('model.dup.edit', { name: c.name }), 'aria-label': t('model.dup.edit', { name: c.name }), onClick: () => editCopy(c.id) }, icon('bi-sliders'));
    const copiesRows = cpLive.filter((c) => c.mode !== 'dependent').map((c) => row({ 'data-pb-copy': c.id, 'data-pb-copymode': c.mode, 'aria-current': A.S.on && A.S.callout === c.id ? 'true' : null, title: anyName(c.of) }, c.name, () => openCopy(c.id),
      el('span', { className: 'bc-pb-tag' }, t('model.dup.tag.' + c.mode)), cpEdit(c), dupButton('callout:' + c.id)));
    const cpGone = R.copies.filter((c) => !cpLive.includes(c)).map((c) => row({ 'data-pb-cpmissing': c.id }, c.name, () => editCopy(c.id), el('span', { className: 'bc-pb-tag' }, t('model.co.missingtag')),
      el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-cpdel': c.id, title: t('model.co.delete'), 'aria-label': t('model.co.delete'), onClick: () => run(deleteCopy(c.id), { label: c.name, verb: t('model.verb.deleted') }) }, icon('bi-trash'))));
    const missing = gone.map((c) => row({ 'data-pb-comissing': c.id }, c.name, () => editCallout(c.id), el('span', { className: 'bc-pb-tag' }, t('model.co.missingtag')),
      el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-codel': c.id, title: t('model.co.delete'), 'aria-label': t('model.co.delete'), onClick: () => askDelete(c.id) }, icon('bi-trash'))));
    missing.push(...cpGone);
    // MW.656: dependent views sit under the view they depend on
    const under = (key, li) => {
      const kids = cpLive.filter((c) => c.mode === 'dependent' && c.of === key);
      if (kids.length) li.append(el('ul', { className: 'bc-pb-deps', 'data-pb-deps': key }, ...kids.map((c) => row({ 'data-pb-copy': c.id, 'data-pb-copymode': c.mode, 'aria-current': A.S.on && A.S.callout === c.id ? 'true' : null, title: anyName(c.of) }, c.name, () => openCopy(c.id),
        el('span', { className: 'bc-pb-tag' }, t('model.dup.tag.dependent')), cpEdit(c)))));
    };
    const splitButton = (key, li) => { if (canDepend(key, R.copies)) li.querySelector(':scope > .bc-pb-go')?.after(el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-split': key, title: t('model.split.button', { name: anyName(key) }), 'aria-label': t('model.split.button', { name: anyName(key) }), onClick: () => SB?.askSplit(key) }, icon('bi-grid-1x2'))); };
    const parents = [...plans.map((li, i) => ['plan:' + levels[i].guid, li]), ...rcps.map((li, i) => ['rcp:' + levels[i].guid, li]),
      ...copiesRows.map((li) => ['callout:' + li.querySelector(':scope > .bc-pb-go').getAttribute('data-pb-copy'), li]),
      ...[...elevs, ...sections].map((li) => [keyOfRow(li), li])];   // MW.701
    for (const [key, li] of parents) { splitButton(key, li); under(key, li); }
    const links = A.root.querySelectorAll('[data-links] > li').length;
    // MW.75: By kind (the lists below) or By folder (the folder tree, then the views in no folder by kind). The rows are the same elements.
    const FU = folderUi(), SU = schemeUi(), scheme = SU.active(), mode = scheme ? 'scheme' : getMode(), rowByKey = new Map();   // MW.299: a scheme in use is a third list; the folder list is built only in By folder
    const draftings = DV?.rows({ row, dupKey: plotButton }) || [];   // MW.236
    for (const li of [...plans, ...rcps, ...elevs, ...sections, ...callouts, ...copiesRows, ...draftings]) { const k = keyOfRow(li); if (k) rowByKey.set(k, li); }
    R.existing = new Set(rowByKey.keys());
    R.labels = new Map([...rowByKey].map(([k, li]) => [k, li.querySelector(':scope > .bc-pb-go')?.textContent.trim() || k]));
    R.elevMarkers = new Set(secs.filter((x) => x.kind === 'elevation').map((x) => x.guid));
    const fold = mode === 'folder' ? FU.build(rowByKey) : null;
    const left = (list) => (fold ? list.filter((li) => !fold.filed.has(keyOfRow(li))) : list);
    const kindGroups = [
      group('plans', t('model.pb.plans'), left(plans).length, left(plans)),
      group('rcp', t('model.pb.rcps'), left(rcps).length, left(rcps)),
      group('callouts', t('model.pb.callouts'), left(callouts).length, left(callouts).length ? left(callouts) : [el('li', { className: 'bc-pb-tag' }, t('model.pb.nocallouts'))], [small({ 'data-pb-newcallout': '' }, t('model.pb.newcallout'), () => startCallout(), 'bi-plus-lg')]),
      group('copies', t('model.pb.copies'), left(copiesRows).length, left(copiesRows).length ? left(copiesRows) : [el('li', { className: 'bc-pb-tag' }, t('model.pb.nocopies'))]),
      ...(missing.length ? [group('missing', t('model.pb.missing'), missing.length, missing)] : []),
      group('drafting', t('model.pb.draftings'), left(draftings).length, left(draftings).length ? left(draftings) : [el('li', { className: 'bc-pb-tag' }, t('model.pb.nodraftings'))], [small({ 'data-pb-newdrafting': '' }, t('model.dv.newcmd'), () => DV.openNew(), 'bi-plus-lg'), small({ 'data-pb-dvinsert': '' }, t('model.dv.insert'), () => DV.openInsert(), 'bi-file-earmark-arrow-down'), small({ 'data-pb-dvcheck': '' }, t('model.dv.check'), () => DV.openCheck(), 'bi-file-earmark-diff')]),   // MW.236
      group('elev', t('model.pb.elevations'), left(elevs).length, left(elevs)),
      group('sections', t('model.pb.sections'), left(sections).length, left(sections).length ? left(sections) : [el('li', { className: 'bc-pb-tag' }, t('model.pb.nosections'))]),
    ];
    const unfiled = fold ? el('details', { 'data-pb-unfiled': '', 'data-pb-group': 'unfiled' }, el('summary', {}, t('model.vf.unfiled') + ' (' + [...rowByKey.keys()].filter((k) => !fold.filed.has(k)).length + ')'), ...kindGroups) : null;
    if (unfiled) { unfiled.open = R.open.has('unfiled'); unfiled.addEventListener('toggle', (e) => { if (e.target === unfiled) { if (unfiled.open) R.open.add('unfiled'); else R.open.delete('unfiled'); } }); }
    const modeBar = FU.toolbar(mode);
    tree.replaceChildren(
      modeBar,
      SU.toolbar(modeBar),
      ...(scheme ? SU.tree(scheme, rowByKey) : fold ? [...fold.nodes, unfiled] : kindGroups),
      group('3d', t('model.pb.views3d'), v3.length, v3.length ? v3 : [el('li', { className: 'bc-pb-tag' }, t('model.pb.no3d'))]),
      group('sched', t('model.pb.schedules'), schedules.length, schedules),
      group('sheets', t('model.pb.sheets'), sheets.length, scheme ? SU.sheetRows(scheme, new Map(R.sheets.map((x, i) => [x.id, sheets[i]]))) || sheets : sheets, [small({ 'data-pb-newsheet': '' }, t('model.pb.newsheet'), () => openSheet(null), 'bi-plus-lg'), small({ 'data-pb-set': '' }, t('model.pb.set'), openSet, 'bi-files'), small({ 'data-pb-sheetorder': '' }, t('model.so.open'), openSheetOrder, 'bi-sort-alpha-down'), small({ 'data-pb-applypos': '' }, t('model.sp.apply'), openApplyPositions, 'bi-arrows-move'), small({ 'data-pb-anno': '' }, t('model.anno.open'), () => A.ask('openAnnoSizes'), 'bi-fonts')]),   // 0.10 BK.10: the building's paper heights (anno-scale-ui.js)
      group('tpl', t('model.pb.templates'), tpls.length, tpls, [small({ 'data-pb-newtpl': '' }, t('model.pb.newtpl'), () => openTemplate(null), 'bi-plus-lg')]),
      ...(A.ask('underlayGroups', { group, row, small, icon }) || []),   // 0.13 FX.884: the drawings under the plans (model-trace-ui.js)
      ...A.askAll('browserGroups', { group, row, small, icon }),   // 0.6 DC.114: Families (family-ui.js)
      group('projinfo', t('pi.title'), null, [row({ 'data-pb-projinfo': '' }, t('pi.open'), () => A.root.querySelector('[data-pi-open]')?.click())]),   // 0.13 MW.83: a row for the project's information (project-info-ui.js)
      group('links', t('model.pb.links'), links, [row({ 'data-pb-links': '' }, t('model.pb.linksgo'), () => A.root.querySelector('[data-links-sec]')?.scrollIntoView({ block: 'nearest' }))]),
    );
    FU.install(tree);
    FU.after(rowByKey, !!fold);
  }
  // ------------------------------------------------------------ MW.75: folders of your own for views (view-folders.js, view-folders-ui.js)
  /** MW.299: schemes (view-schemes.js, view-schemes-ui.js): groups of views by the properties you choose, saved by name. */
  function schemeUi() {
    if (R.su) return R.su;
    R.su = mountSchemeUi({
      t, el, icon, field, dialog, btn, run, runIn, rerender: () => render(), tree: () => R.sec.querySelector('[data-pb-tree]'),
      writer: () => W(),
      ctx: () => {
        const levels = A.S.data?.levels || [], byGuid = new Map(levels.map((l) => [l.guid, l]));
        let secs = []; try { const w = W(); secs = w ? readSectionLines(w) : []; } catch (e) { secs = []; }
        return {
          levels, keys: [...R.existing], sheets: R.sheets, copies: R.copies, callouts: R.callouts, rootOf, elevMarkers: new Set(secs.filter((x) => x.kind === 'elevation').map((x) => x.guid)),
          nameOf: (k) => R.labels?.get(k) || anyName(k), sheetsOf: (k) => sheetsOfView(R.sheets, k),
          planScale: (guid, kind) => { const l = byGuid.get(guid), v = l && (kind === 'rcp' ? R.rcps : R.views).get(l.id); if (!v) return 0; try { return effectiveView(v, R.templates, l.height || 3000, kind).scale || 0; } catch (e) { return v.scale || 0; } },
        };
      },
    });
    if (typeof document !== 'undefined' && !document.getElementById('bc-vs-css')) { const st = document.createElement('style'); st.id = 'bc-vs-css'; st.textContent = R.su.CSS; document.head.append(st); }
    R.su.reread();
    return R.su;
  }
  // MW.630: a NEW project starts with the two ready-made schemes written in (no question). The shell says 'cc-doc-new' once the new file is open;
  // an older project that has none is still offered them (view-schemes-ui.js toolbar).
  if (typeof window !== 'undefined') window.addEventListener('cc-doc-new', () => {
    setTimeout(() => {
      try { const w = W(); if (!w) return; const cur = readSchemes(w); if (cur.schemes.length || cur.offered) return; run(addReadyMade(), { label: t('model.vs.bar'), verb: t('model.verb.changed'), fileStart: true }); R.su?.reread(); render(); } catch (e) { /* the offer stays for this project */ }
    }, 0);
  });
  function folderUi() {
    if (R.fui) return R.fui;
    R.fui = mountFolderUi({
      t, el, icon, field, dialog, btn, run, runIn, anyName,
      status: (m, e) => A.host.status(m, e), folders: () => R.folders, existing: () => R.existing, tree: () => R.sec.querySelector('[data-pb-tree]'), root: () => A.root,
      rerender: () => render(), canPlace: () => !!A.ask('sheetInput'), menuExtra: (key) => schemeUi().menuExtra(key), sheetMenuExtra: (id) => schemeUi().sheetMenuExtra(id),   // MW.630 sheets; MW.299: Set discipline / Set tag
      openKeys: (keys) => openKeysTogether(keys), placeKeys: (keys, name) => placeKeysOnSheet(keys, name),
    });
    return R.fui;
  }
  /** Open the views of a folder: a tab each when view tabs are on, else the first, with the status line naming the rest. The SAME call a click on each row makes. */
  function openKeysTogether(keys) {
    const tabs = tabsOn(), list = tabs ? keys : keys.slice(0, 1), opened = list.filter((k) => openByKey(k, k.split(':')[0]));
    if (!opened.length) { A.host.status(t('model.sh.open.gone'), true); return 0; }
    const name = (k) => anyName(k) || k;
    if (!tabs && keys.length > 1) A.host.status(t('model.sh.open.first', { name: name(opened[0]), others: keys.slice(1).map(name).join(', ') }));
    else A.host.status(t('model.sh.open.done', { n: opened.length, names: opened.map(name).join(', ') }));
    return opened.length;
  }
  /** Place every view of a folder on a new sheet (the sheet dialog's own add, so the sheet is not saved until you save it). */
  function placeKeysOnSheet(keys, folderName) { openSheet(null, { views: keys, title: folderName }); }

  function goPlan(id) {
    A.ask('elevationClose');   // FX.612: a plan row takes the pane back from an elevation
    if (!A.S.on) modelUi.show(true);
    A.goLevel(id);
  }
  function goSchedule(kind) {
    // FX.1184 (s-2817): Room loads and Envelope are added to the picker only while the schedules are drawn: their own events turn Draw on and pick them
    if (kind === 'roomloads' || kind === 'envelope') { const opt = A.root.querySelector('[data-msched-kind]'); if (!opt || ![...opt.options].some((x) => x.value === kind)) { globalThis.dispatchEvent?.(new CustomEvent(kind === 'roomloads' ? 'cc-bimcraft-roomloads' : 'cc-bimcraft-envelope', { detail: { room: '' } })); return; } }
    const sel = A.root.querySelector('[data-msched-kind]');
    if (sel && [...sel.options].some((x) => x.value === kind)) { sel.value = kind; sel.dispatchEvent(new Event('change')); }
    A.root.querySelector('[data-msched-sec]')?.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------------------------------------- range fields (shared)
  /** The range and category inputs of the view range and template dialogs. vals: { cut, top, bottom, depth, hidden: [] }. */
  function rangeFields(vals, prefix, rcp = false) {
    const u = A.units();
    const len = (k, v) => el('input', { type: 'text', className: 'bc-input', ['data-' + prefix + '-' + k]: '', value: v === null ? '' : L(v) });
    const inp = { cut: len('cut', vals.cut), top: len('top', vals.top > 0 ? vals.top : null), bottom: len('bottom', vals.bottom), depth: len('depth', vals.depth) };
    inp.top.placeholder = t('model.pv.top.auto');
    // 0.6 DC.117: the scale the plan prints and goes onto sheets at (0 = the largest that fits)
    const scale = el('select', { className: 'select-cc', ['data-' + prefix + '-scale']: '' }, el('option', { value: '0' }, t('model.pv.scale.fit')), ...scalesFor(u).map((x) => el('option', { value: String(x.ratio) }, x.label)));
    scale.value = scalesFor(u).some((x) => x.ratio === vals.scale) ? String(vals.scale) : '0';
    const detail = el('select', { className: 'select-cc', ['data-' + prefix + '-detail']: '' }, ...PLAN_DETAILS.map(d => el('option', { value: d }, t('model.pv.detail.' + d))));
    detail.value = vals.detail || 'coarse';
    // MW.81: how stairs are drawn in this view: a select, tread numbers, three ticks
    const sv = cleanStairSettings(vals.stairs), sd = (k) => ['data-' + prefix + '-stairs-' + k];
    const stairSel = el('select', { className: 'select-cc', [sd('detail')[0]]: '' }, ...STAIR_DETAILS.map((d) => el('option', { value: d }, t('model.pv.stairs.' + d))));
    stairSel.value = sv.detail;
    const stairNum = el('select', { className: 'select-cc', [sd('numbers')[0]]: '' }, ...STAIR_NUMBERS.map((d) => el('option', { value: d }, t('model.pv.stairs.numbers.' + d))));
    stairNum.value = sv.numbers;
    const tick = (k, on) => { const c = el('input', { type: 'checkbox', [sd(k)[0]]: '' }); c.checked = on; return c; };
    const stairText = tick('text', sv.text), stairBreak = tick('break', sv.breakLine), stairAbove = tick('above', sv.above);
    const noData = Number(A.S.stairInfo?.noData) || 0;
    const stairBox = rcp ? null : el('div', { ['data-' + prefix + '-stairbox']: '' },
      el('h3', { className: 'bc-pv-h' }, t('model.pv.stairs')),
      el('div', { className: 'bc-pv-grid' }, field(t('model.pv.stairs'), stairSel), field(t('model.pv.stairs.numbers'), stairNum)),
      el('p', { className: 'bc-pv-cats' }, el('label', {}, stairText, t('model.pv.stairs.text')), el('label', {}, stairBreak, t('model.pv.stairs.break')), el('label', {}, stairAbove, t('model.pv.stairs.above'))),
      el('p', { className: 'bc-muted' }, t('model.pv.stairs.note')),
      noData ? el('p', { className: 'bc-muted', [sd('nodata')[0]]: '' }, t('model.pv.stairs.nodata', { n: noData })) : null);
    const turn = turnFields(vals, prefix);   // MW.246
    const cats = CATEGORIES.map(([cls, key]) => {
      const c = el('input', { type: 'checkbox', ['data-' + prefix + '-cat']: cls });
      c.checked = !vals.hidden.includes(cls);
      return el('label', {}, c, t('model.pv.cat.' + key));
    });
    const vd = displayBlock(vals.display, prefix, prefix === 'pv');   // MW.486
    // MW.1269: callout tags name the sheet that draws them (view settings and view templates)
    const refTick = prefix === 'pv' || prefix === 'vt' ? el('input', { type: 'checkbox', ['data-' + prefix + '-sheetref']: '' }) : null;
    if (refTick) refTick.checked = !vals.noSheetRef;
    const box = el('div', {},
      el('div', { className: 'bc-pv-grid' }, field(t('model.pv.cut'), inp.cut), field(t('model.pv.top'), inp.top), rcp ? null : field(t('model.pv.bottom'), inp.bottom), rcp ? null : field(t('model.pv.depth'), inp.depth), field(t('model.pv.scale'), scale), field(t('model.pv.detail'), detail)),
      el('p', { className: 'bc-muted' }, t(rcp ? 'model.pv.rcp.note' : 'model.pv.range.note')),
      turn.box,
      stairBox,
      el('h3', { className: 'bc-pv-h' }, t('model.pv.cats')), el('div', { className: 'bc-pv-cats' }, ...cats),
      refTick ? el('p', { className: 'bc-pv-cats' }, el('label', {}, refTick, t('model.pv.sheetref'))) : null,
      ...vd.nodes);
    const value = () => {
      const g = (i) => (i.value.trim() === '' ? 0 : parseLen(i.value, u));
      const out = { cut: g(inp.cut), top: g(inp.top), bottom: inp.bottom.value.trim() === '' ? 0 : parseLen(inp.bottom.value, u), depth: g(inp.depth) };
      if (![out.cut, out.top, out.bottom, out.depth].every(Number.isFinite)) return null;
      out.hidden = CATEGORIES.map(([cls]) => cls).filter((cls) => !box.querySelector(`[data-${prefix}-cat="${cls}"]`).checked);
      out.scale = Number(scale.value) || 0;
      out.detail = detail.value;
      const tv = turn.value();
      if (!tv) return null;
      Object.assign(out, tv);
      out.stairs = cleanStairSettings({ detail: stairSel.value, numbers: stairNum.value, text: stairText.checked, breakLine: stairBreak.checked, above: stairAbove.checked });
      out.display = vd.value();
      if (refTick) out.noSheetRef = !refTick.checked;
      return out;
    };
    const disable = (on) => { for (const i of box.querySelectorAll('input, select, [data-pv-turn-pick]')) i.disabled = on && !(rcp && i === refTick); };
    return { box, value, disable };
  }
  /**
   * MW.246: Turn the view. As modeled, North up, an angle, or square to a line picked on the plan (view settings only; a template
   * keeps the angle). North up reads the project's true north: where it is not set the dialog says so and sets it here.
   */
  function turnFields(vals, prefix) {
    const attr = (k) => 'data-' + prefix + '-turn' + (k ? '-' + k : '');
    const opts = ['', 'north', 'angle', ...(prefix === 'pv' || vals.turnBy === 'wall' ? ['wall'] : [])];
    const sel = el('select', { className: 'select-cc', [attr('')]: '' }, ...opts.map((v) => el('option', { value: v }, t('model.pv.turn.' + (v || 'model')))));
    sel.value = opts.includes(vals.turnBy) ? vals.turnBy : '';
    const deg = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', [attr('deg')]: '', value: String(Math.round((vals.turnDeg || 0) * 1000) / 1000) });
    const degRow = field(t('model.pv.turn.deg'), deg);
    const nh = A.northHere();
    const now = Math.round(northAngle(nh.north) * 1000) / 1000;
    const north = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', [attr('truenorth')]: '', value: String(now) });
    const northNote = el('p', { className: 'bc-muted', [attr('northnote')]: '' }, nh.placed ? t('model.pv.turn.placed', { a: now }) : nh.set ? t('model.pv.turn.isset', { a: now }) : t('model.pv.turn.unset'));
    const northBox = el('div', {}, northNote, nh.placed || prefix !== 'pv' ? null : field(t('model.pv.turn.truenorth'), north), nh.placed || prefix !== 'pv' ? null : el('p', { className: 'bc-muted' }, t('model.pv.turn.truenorth.note')));
    const wallNote = el('p', { className: 'bc-muted' }, t('model.pv.turn.wall.note'));
    // a plain button that presses OK: a submit button here, even hidden, would be what Enter in a field presses
    let picking = false;
    const pick = prefix === 'pv' ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr('pick')]: '' }, t('model.pv.turn.pick')) : null;
    pick?.addEventListener('click', () => { picking = true; pick.closest('dialog')?.querySelector('[data-pv-ok]')?.click(); picking = false; });
    const wallBox = el('div', {}, wallNote, pick);
    const show = () => { degRow.hidden = sel.value !== 'angle' && sel.value !== 'wall'; northBox.hidden = sel.value !== 'north'; wallBox.hidden = sel.value !== 'wall' || !pick; };
    sel.addEventListener('change', show);
    show();
    const box = el('div', { [attr('box')]: '' }, el('div', { className: 'bc-pv-grid' }, field(t('model.pv.turn'), sel), degRow), northBox, wallBox,
      el('p', { className: 'bc-muted' }, t('model.pv.turn.note')));
    const num = (x) => Number(String(x).trim().replace(',', '.').replace(/°$/, ''));
    const value = () => {
      const by = sel.value, d = by === 'angle' || by === 'wall' ? num(deg.value || '0') : 0;
      if (!Number.isFinite(d)) return null;
      const out = { turnBy: by, turnDeg: normDeg(d), ...(picking ? { pick: true } : {}) };
      if (by === 'north' && !nh.placed && prefix === 'pv') {
        const n = num(north.value || '0');
        if (!Number.isFinite(n)) return null;
        if (Math.abs(n - now) > 1e-9) out.trueNorth = n;
      }
      return out;
    };
    return { box, value };
  }

  // ------------------------------------------------------------------------------- MW.246: pick the line a view is squared to
  function startSquare(levelGuid, kind = 'plan', copyId = null) {
    const lv = levelByGuid(levelGuid);
    if (!lv) return;
    if (!A.S.on) modelUi.show(true);
    if (copyId) { if (A.S.callout !== copyId) openCallout(copyId); }
    else if (A.S.level !== lv.id || A.S.kind !== kind || A.S.callout) A.showKind(lv.id, kind);
    R.square = { level: levelGuid, kind, copy: copyId, hover: null };
    A.setTool('turnline');
  }
  /** The straight wall, grid line or drafting line nearest a point, within reach → { a, b } | null. */
  function lineAt(p) {
    const sc = A.pv()?.scene;
    if (!sc) return null;
    const tol = A.pv().pxToMm(10), kb = A.kb();
    let best = null;
    const offer = (a, b, reach = 0) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (!l2) return;
      const s = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)), d = Math.max(0, Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy) - reach);
      if (d <= tol && (!best || d < best.d)) best = { a, b, d };
    };
    const shown = new Set((sc.walls || []).map((w) => w.key));
    for (const w of A.S.data?.walls || []) if (!w.bulge && shown.has(kb + w.id)) offer(w.a, w.b, w.t / 2);
    for (const g of sc.grids || []) offer(g.a, g.b);
    for (const d of sc.drafting || []) for (const l of d.lines || []) for (let i = 0; i + 1 < l.length + (d.closed ? 1 : 0); i++) offer(l[i], l[(i + 1) % l.length]);
    return best ? { a: best.a, b: best.b } : null;
  }
  function squareClick(p) {
    const c = R.square;
    if (!c) return;
    const line = lineAt(p);
    if (!line) { A.host.status(t('model.pv.turn.noline'), true); return; }
    const ch = { turnBy: 'wall', turnDeg: squareTurn(line.a, line.b) };
    R.square = null;
    A.setTool('select');
    if (A.pv()) A.pv().fitNext = true;
    const why = c.copy ? runIn(saveCopy(c.copy, { range: ch }), { label: copyOf(c.copy)?.name || '', verb: t('model.verb.changed') })
      : run(setPlanView(c.level, ch, c.kind), { label: t(c.kind === 'rcp' ? 'model.pv.rcpwhat' : 'model.pv.what', { level: levelByGuid(c.level)?.name || '' }), verb: t('model.verb.changed') });
    A.host.status(why || t('model.pv.turn.done', { a: Math.round(ch.turnDeg * 100) / 100 }), !!why);
  }
  function squareOverlay(o) {
    const line = R.square && A.S.tool === 'turnline' && R.square.hover ? lineAt(R.square.hover) : null;
    if (line) o.dashed.push([...line.a, ...line.b]);
  }

  function dialog(attrs, title, body, buttons, onSubmit) {
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const id = 'bc-' + Object.keys(attrs)[0] + '-h';
    const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'aria-labelledby': id, ...attrs },
      el('form', { method: 'dialog' }, el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h', id }, title), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('dialog.close'), title: t('dialog.close'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
        el('div', { className: 'dlg-body-cc' }, ...body, err), el('div', { className: 'dlg-foot-cc' }, ...buttons)));
    dlg.querySelector('form').addEventListener('submit', (e) => { const why = onSubmit(e.submitter?.value, e); if (why) { e.preventDefault(); err.textContent = why; } });
    dlg.addEventListener('close', () => { if (!dlg.hasAttribute('data-aside')) dlg.remove(); });   // MW.1529: a sheet stepped aside for Activate is kept
    A.root.append(dlg);
    dlg.showModal();
    return dlg;
  }
  const btn = (value, label, attrs = {}, primary = false) => el('button', { type: 'submit', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', value, ...attrs }, label);
  /** 0.9: run an op; a refusal comes back as its message (through model-ui's onError) so the dialog stays open with it. */
  function runIn(op, meta) { let why = null; try { A.commit(op, { ...meta, onError: (e, w) => { why = w; } }); } catch (e) { why = e.key ? t(e.key) : String(e.message || e); } return why; }
  /** Run an op; a refusal comes back as its message (the dialog stays open). */
  function run(op, meta) {
    try { A.commit(op, meta); return null; } catch (e) { return e.key ? t(e.key) : String(e.message || e); }
  }
  // MW.298: saved view positions. spCtx hands the dialogs (sheet-positions-ui.js) what this file owns.
  const spCtx = () => ({ el, t, icon, dialog, btn, field, W, run, status: (m, e) => A.host.status(m, e) });
  /** The placed views of a saved sheet as they draw: { views: [{ i, box, locked }], area, label } (the same composing the editor and the PDF use, so the boxes agree). */
  function boxesOf(s) {
    const input = A.ask('sheetInput'), opts = A.ask('sheetOpts') || { paper: 'tabloid', units: A.units() };
    if (!input) return null;
    input.callouts = calloutInput(input); input.viewportTypes = readViewportTypes(W()); input.draftings = DV?.sheetInput() || [];
    let FM = { formats: [], titleBlocks: [] };
    try { FM = readFormats(W()); registerPapers(FM.formats, PAPERS); } catch (e) { /* the built-ins */ }
    const paper = PAPERS[s.paper] ? s.paper : opts.paper, tb = FM.titleBlocks.find((b) => b.id === (s.titleBlock || 'strip')), fm = FM.formats.find((f) => paperKey(f) === paper);
    const made = composeSheet({ ...s, titleBlockSpec: tb && tb.id !== 'strip' ? tb : null, margin: fm?.margin ?? null }, input, { ...opts, paper, units: opts.units || A.units() });
    return { views: made.views.map((v) => ({ i: v.i, box: v.box, locked: !!s.views[v.i]?.locked })), area: areaOf(PAPERS[paper], fm?.margin ?? 10), label: (s.number ? s.number + ' ' : '') + (s.title || t('model.sh.untitled')) };
  }
  /** MW.1292: what the sheet tools ask about a sheet as it would be drawn: its drawing area, the views' boxes (sheet mm) and the schedules that can be placed. */
  function sheetFacts(s) {
    if (W() && !A.S.data) A.prepareWorkspace?.();
    const input = A.ask('sheetInput'), opts = A.ask('sheetOpts') || { paper: 'tabloid', units: A.units() };
    if (!input) return null;
    read();
    input.callouts = calloutInput(input); input.viewportTypes = readViewportTypes(W()); input.draftings = DV?.sheetInput() || [];
    let FM = { formats: [], titleBlocks: [] };
    try { FM = readFormats(W()); registerPapers(FM.formats, PAPERS); } catch (e) { /* the built-ins */ }
    const paper = PAPERS[s.paper] ? s.paper : opts.paper, tb = FM.titleBlocks.find((b) => b.id === (s.titleBlock || 'strip')), fm = FM.formats.find((f) => paperKey(f) === paper);
    const made = composeSheet({ ...s, titleBlockSpec: tb && tb.id !== 'strip' ? tb : null, margin: fm?.margin ?? null }, input, { ...opts, paper, units: opts.units || A.units() });
    return { area: made.area || areaOf(PAPERS[paper], fm?.margin ?? 10), views: made.views.map((v) => ({ i: v.i, box: v.box })), schedules: (input.schedules || []).map((x) => ({ key: x.ref, title: x.title })) };
  }
  /** MW.298: Apply positions on saved sheets from the Project browser: one undo step for all the sheets. */
  function openApplyPositions() {
    if (!W()) { A.host.status(t('model.sh.nomodel'), true); return; }
    read();
    applyPositionDialog(spCtx(), {
      sheets: R.sheets.map((s) => ({ id: s.id, label: (s.number ? s.number + ' ' : '') + (s.title || t('model.sh.untitled')), on: false })),
      apply(position, sheetIds) {
        const moves = []; let skipped = 0; const off = [];
        for (const id of sheetIds) {
          const s = R.sheets.find((x) => x.id === id), b = s && boxesOf(s);
          if (!b) continue;
          const r = applyPosition(position, b.views, b.area);
          for (const m of r.moves) moves.push({ sheet: id, i: m.i, dx: m.dx, dy: m.dy });
          skipped += r.skipped;
          if (r.off.length) off.push(b.label);
        }
        const why = moves.length ? run(moveSheetViews(moves), { label: position.name, verb: t('model.verb.changed') }) : null;
        return why ? { error: why } : { text: resultText(t, position.name, { moved: moves.length, skipped, off, sheets: sheetIds.length }) };
      },
    });
  }

  /** MW.486: "Display in this view": halftone and see-through (0..100) per category, and, with `count`, the line about the elements set one by one.
   *  → { nodes, value() → display }. A template carries the categories; the picked elements are the view's own. */
  function displayBlock(display, prefix, count) {
    let keepEl = cleanDisplay(display).byElement;
    const disp = cleanDisplay(display).byCategory;
    const rows = CATEGORIES.map(([cls, key]) => {
      const ht = el('input', { type: 'checkbox', ['data-' + prefix + '-ht']: cls, 'aria-label': t('model.pv.cat.' + key) + ': ' + t('model.vd.halftone') }); ht.checked = !!disp[cls]?.halftone;
      const st = el('input', { type: 'number', min: 0, max: 100, step: 5, className: 'bc-input bc-num', ['data-' + prefix + '-st']: cls, 'aria-label': t('model.pv.cat.' + key) + ': ' + t('model.vd.seethrough'), value: String(disp[cls]?.seeThrough || 0) });
      return { cls, ht, st, tr: el('tr', {}, el('td', {}, t('model.pv.cat.' + key)), el('td', {}, ht), el('td', {}, st)) };
    });
    const elCount = el('span', { ['data-' + prefix + '-vdcount']: '' });
    const showCount = () => { elCount.textContent = t('model.vd.count', { n: countElements(cleanDisplay({ byElement: keepEl })) }); };
    const clear = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ['data-' + prefix + '-vdclear']: '' }, t('model.vd.clearall'));
    clear.addEventListener('click', () => { keepEl = Object.create(null); showCount(); });
    showCount();
    const nodes = [el('h3', { className: 'bc-pv-h' }, t('model.vd.title')), el('p', { className: 'bc-muted' }, t('model.vd.note')),
      el('table', { className: 'bc-vd-table', ['data-' + prefix + '-vd']: '' }, el('thead', {}, el('tr', {}, el('th', {}, t('model.vd.category')), el('th', {}, t('model.vd.halftone')), el('th', {}, t('model.vd.seethrough')))), el('tbody', {}, ...rows.map((r) => r.tr))),
      ...(count ? [el('p', { className: 'bc-sh-sel' }, elCount, clear)] : [])];
    const value = () => {
      let cd = cleanDisplay(null);
      for (const r of rows) cd = setCategory(cd, r.cls, { halftone: r.ht.checked, seeThrough: Number(r.st.value) || 0 });
      return { byElement: keepEl, byCategory: cd.byCategory };
    };
    return { nodes, value };
  }

  /** MW.286: one choice per design option set (Primary or a named option), kept with the view: { nodes, value() }. */
  function designPickers(choice) {
    let sets = [];
    try { const w = W(); if (w) sets = readDesignSets(w); } catch (e) { sets = []; }
    const list = sets.map((s) => {
      const sel = el('select', { className: 'select-cc', 'data-pv-design': s.set }, el('option', { value: '' }, t('dopt.view.primary', { option: s.primary })), ...s.options.filter((o) => !o.primary).map((o) => el('option', { value: o.name }, o.name)));
      sel.value = s.options.some((o) => o.name === choice?.[s.set]) && choice[s.set] !== s.primary ? choice[s.set] : '';
      return [s.set, sel];
    });
    return { nodes: list.length ? [el('h3', { className: 'bc-pv-h' }, t('dopt.view.title')), ...list.map(([k, sel]) => field(k, sel))] : [],
      value: () => Object.fromEntries(list.filter(([, sel]) => sel.value).map(([k, sel]) => [k, sel.value])) };
  }

  function openProjected(key, copyId = null) {
    const cp = copyId ? copyOf(copyId) : null;   // 0.9 D8.12-A: an own copy of an elevation / section keeps its own graphics
    const settings = cp?.range ? { ...cp.range } : readOwnProjectedView(W(),key);
    const tplKind = cp ? null : viewKeys(W()).find((v) => v.key === key)?.kind, KB = tplKind ? KT().block(key, tplKind) : null;   // MW.289
    const detail=el('select',{className:'select-cc','data-pj-detail':''},...PLAN_DETAILS.map(d=>el('option',{value:d},t('model.pv.detail.'+d))));detail.value=settings.detail;
    const scale=el('input',{type:'number',min:0,max:10000,step:'any',className:'bc-input',value:settings.scale,'data-pj-scale':''});
    const crop=el('input',{type:'text',className:'bc-input',value:settings.crop?.join(', ')||'','data-pj-crop':''});
    const cutPri=el('input',{type:'checkbox','data-pj-cutpri':'',checked:settings.cutPriority!==false});   // 0.14 MW.495
    // MW.577: this view's flood lines; offered when the site has a flood record
    const flood=el('input',{type:'checkbox','data-pj-flood':'',checked:settings.floodLine!==false});
    const coRef=el('input',{type:'checkbox','data-pj-coref':'',checked:settings.noSheetRef!==true});   // MW.1486
    let hasFlood=false; try { const w=W(); hasFlood=!!w&&readLimits(w).floods.length>0; } catch (e) { hasFlood=false; }
    const floodValue=()=>(hasFlood?{floodLine:flood.checked}:{});
    // MW.685: depth cueing (depth-cue.js): on/off, from where lines start to fade, where they are faintest, and how faint
    const had=settings.depthCue, cueNow=had||CUE_DEFAULTS;
    const cueOn=el('input',{type:'checkbox','data-pj-cue':'',checked:!!had});
    const cueText=(mm,name)=>el('input',{type:'text',className:'bc-input',value:L(mm),['data-pj-cue-'+name]:''});
    const cueNear=cueText(cueNow.near,'near'), cueFar=cueText(cueNow.far,'far');
    const cueFaint=el('input',{type:'number',min:5,max:100,step:'any',className:'bc-input',value:cueNow.faint,'data-pj-cue-faint':''});
    const cueRows=el('div',{'data-pj-cue-rows':''},field(t('proj.cue.near'),cueNear),field(t('proj.cue.far'),cueFar),field(t('proj.cue.faint'),cueFaint),el('p',{className:'bc-muted'},t(key.startsWith('elevation:')?'proj.cue.from.side':'proj.cue.from.line')));
    cueRows.hidden=!had; cueOn.addEventListener('change',()=>{cueRows.hidden=!cueOn.checked;});
    const cueValue=()=>cueOn.checked?cleanCue({near:parseLen(cueNear.value,A.units()),far:parseLen(cueFar.value,A.units()),faint:Number(cueFaint.value)}):null;
    const body=[el('p',{},t('proj.scope')),field(t('model.pv.detail'),detail),field(t('model.pv.scale'),scale),field(t('proj.crop'),crop),...(key.startsWith('section:')?[el('label',{className:'d-block'},cutPri,' ',t('proj.cutpri'))]:[]),
      el('label',{className:'d-block'},cueOn,' ',t('proj.cue')),cueRows,...(cp?[]:[el('label',{className:'d-block'},coRef,' ',t('model.pv.sheetref'))]),...(hasFlood?[el('label',{className:'d-block'},flood,' ',t('proj.floodline'))]:[])];
    const cropKey = cp ? 'callout:' + cp.id : key;   // MW.701: Crop from: its own, or a scope box
    body.push(...(SB?.cropFields(cropKey, key) || []));
    if(settings.issue)body.unshift(el('p',{role:'alert'},settings.issue));
    if(key.startsWith('elevation:'))body.push(el('p',{},t('proj.elevation')));
    const vd=displayBlock(settings.display,'pj',true); body.push(...vd.nodes);   // MW.486
    const dp=designPickers(settings.designChoice); body.push(...dp.nodes);   // MW.286
    // 0.14 MW.548: this elevation's or section's own phase view, and whether the other phases are drawn pale
    const pjPh=el('select',{className:'select-cc','data-pj-phase':''},...PHASE_VIEWS.map((m)=>el('option',{value:m},t('eg59.view.'+m))));pjPh.value=cleanPhaseView(settings.phase);
    const pjPale=el('input',{type:'checkbox','data-pj-pale':'',checked:settings.pale===true,disabled:pjPh.value==='all'});pjPh.addEventListener('change',()=>{pjPale.disabled=pjPh.value==='all';});
    body.push(field(t('model.ph.view'),pjPh),el('label',{className:'d-block'},pjPale,' ',t('model.ph.pale')));
    const phaseValue=()=>({phase:pjPh.value,pale:pjPale.checked});
    if(KB)body.splice(1,0,...KB.nodes);
    dialog({'data-pj-dialog':''},t('proj.settings'),body,[btn('cancel',t('model.gp.cancel')),KB?.button(),btn('save',t('model.sh.save'),{'data-pj-save':'',disabled:!!settings.issue},true)].filter(Boolean),value=>{
      if(value!=='save'&&value!=='newtpl')return null;
      const values=crop.value.trim()?crop.value.split(',').map(x=>Number(x.trim())):null;
      if(values&&(crop.value.split(',').some(x=>!x.trim())||values.length!==4||values.some(x=>!Number.isFinite(x))))return t('proj.crop_error');
      const cue=cueValue();
      if(cueOn.checked&&!cue)return t('proj.cue.error');
      if (cp) return runIn(saveCopy(cp.id, { range: { detail: detail.value, scale: Number(scale.value), crop: values, cutPriority: cutPri.checked, depthCue: cue, floodLine: hasFlood ? flood.checked : settings.floodLine !== false, display: vd.value(), designChoice: dp.value(), ...phaseValue() } }), { label: cp.name, verb: t('model.verb.changed') }) || SB?.applyCrop(cropKey) || null;
      let ch={detail:detail.value,scale:Number(scale.value),crop:values,depthCue:cue,display:vd.value(),designChoice:dp.value(),...phaseValue(),...floodValue(),...(key.startsWith('section:')?{cutPriority:cutPri.checked}:{}),noSheetRef:!coRef.checked};
      const T=KB?.template();
      if(T) {   // MW.289: what the template sets is not written as the view's own
        ch={display:{byElement:vd.value().byElement,byCategory:KB.mode()==='copy'?T.settings.display.byCategory:settings.display?.byCategory},...floodValue(),...(sets(T,'crop')?{}:{crop:values})};
      }
      const own=setProjectedView(key,ch), op=KB?KB.op(own):own;
      if(value==='newtpl') { setTimeout(()=>KT().askNew(key,op),0); return null; }
      return run(op,{label:t('proj.settings'),verb:t('model.verb.changed')}) || SB?.applyCrop(cropKey) || null;
    });
    // MW.289: a template chosen shows its values in the fields it sets, which are then marked and locked
    // [control, the template key that sets it, say so beside it]
    const lockable=()=>[[detail,'detail'],[scale,'scale'],[crop,'crop'],[cutPri,'cutPriority'],[cueOn,'depthCue'],[cueRows,'depthCue',false],[vd.nodes[0],'display'],[vd.nodes[2],'display'],...dp.nodes.slice(1).map((n)=>[n,'designChoice']),[pjPh,'phase'],[pjPale,'phase',false],...(cp?[]:[[coRef,'noSheetRef']])]
      .map(([n,k,say])=>[n.closest('.bc-dlg-field')||n.closest('label')||n,k,say!==false]);
    const fill=(v)=>{
      detail.value=v.detail; scale.value=v.scale; crop.value=v.crop?.join(', ')||''; cutPri.checked=v.cutPriority!==false;
      const c=v.depthCue||CUE_DEFAULTS; cueOn.checked=!!v.depthCue; cueRows.hidden=!v.depthCue; cueNear.value=L(c.near); cueFar.value=L(c.far); cueFaint.value=c.faint;
      for(const n of vd.nodes) { for(const i of n.querySelectorAll('[data-pj-ht]'))i.checked=!!v.display?.byCategory?.[i.getAttribute('data-pj-ht')]?.halftone; for(const i of n.querySelectorAll('[data-pj-st]'))i.value=v.display?.byCategory?.[i.getAttribute('data-pj-st')]?.seeThrough||0; }
      for(const n of dp.nodes) for(const s of n.querySelectorAll?.('select[data-pv-design]')||[])s.value=v.designChoice?.[s.dataset.pvDesign]||'';
      coRef.checked=v.noSheetRef!==true;
      pjPh.value=cleanPhaseView(v.phase); pjPale.checked=v.pale===true; pjPale.disabled=pjPh.value==='all';
    };
    KB?.onChange((T,mode)=>{
      const all=lockable();
      KT().lock(all.map(([n])=>n),false);
      fill(T?overlayProjected(settings,T):settings);
      if(T) for(const [n,k,say] of all) if(sets(T,k)) KT().lock([n],true,T.name,say&&mode==='follow');
    });
  }

  // ---------------------------------------------------------------------------------------------- a plan's view range
  function openRange(levelGuid, kind = 'plan', copyId = null) {
    const lv = levelByGuid(levelGuid);
    if (!lv) return;
    const rcp = kind === 'rcp';   // 0.6 DC.117: a ceiling plan's range (no template, no bottom or depth: it looks up)
    const cp = copyId ? copyOf(copyId) : null;   // 0.9 D8.12-A: an own copy's range is its own
    if (copyId && cp?.mode !== 'own') return;
    const cropKey = cp ? 'callout:' + cp.id : (rcp ? 'rcp:' : 'plan:') + levelGuid;   // MW.656
    const v = cp ? { ...cp.range } : (rcp ? R.rcps : R.views).get(lv.id) || { ...(rcp ? RCP_DEFAULTS : { cut: 1200, top: 0, bottom: 0, depth: 50, scale: 0 }), hiddenClasses: [], hiddenGuids: [], template: '', crop: null, underlay: '' };
    const tpl = el('select', { className: 'select-cc', 'data-pv-template': '' }, el('option', { value: '' }, t('model.pv.notpl')), ...R.templates.map((x) => el('option', { value: x.name }, x.name)));
    tpl.value = v.template || '';
    const show = (name) => { const x = R.templates.find((q) => q.name === name); return x ? { cut: x.cut, top: x.top, bottom: x.bottom, depth: x.depth, hidden: x.hidden, scale: x.scale, detail: x.detail, stairs: x.stairs, turnBy: x.turnBy, turnDeg: x.turnDeg, display: x.display, noSheetRef: rcp ? v.noSheetRef : x.noSheetRef } : { noSheetRef: v.noSheetRef, cut: v.cut, top: v.top, bottom: v.bottom, depth: v.depth, hidden: v.hiddenClasses, scale: v.scale, detail: v.detail, stairs: v.stairs, turnBy: v.turnBy, turnDeg: v.turnDeg, display: v.display }; };
    const KB = rcp && !cp ? KT().block('rcp:' + levelGuid, 'rcp') : null;   // MW.289: a ceiling plan takes a template of its own kind
    let F = rangeFields(show(tpl.value), 'pv', rcp);
    const holder = el('div', {}, F.box);
    const tplNote = el('p', { className: 'bc-muted', 'data-pv-tplnote': '' });
    const sync = () => { F = rangeFields(show(tpl.value), 'pv', rcp); holder.replaceChildren(F.box); F.disable(!!tpl.value); tplNote.textContent = tpl.value ? t('model.pv.tpl.note', { name: tpl.value }) : ''; };
    tpl.addEventListener('change', sync);
    let hidden = v.hiddenGuids.slice();
    const hidCount = el('span', { 'data-pv-hidcount': '' });
    const showHid = () => { hidCount.textContent = t('model.pv.hidden', { n: hidden.length }); };
    const hideSel = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pv-hidesel': '' }, t('model.pv.hidesel'));
    hideSel.addEventListener('click', () => { const g = A.selectedKeys().map(guidOfKey).filter(Boolean); hidden = [...new Set([...hidden, ...g])]; showHid(); });
    const showAll = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pv-showall': '' }, t('model.pv.showall'));
    showAll.addEventListener('click', () => { hidden = []; showHid(); });
    showHid();
    // 0.13 FX.884: the drawings kept under this level's plan, each shown or not in this view (kept with the view's hidden elements)
    const drawings = (A.ask('underlaysOn', lv.id) || []).map((u) => {
      const c = el('input', { type: 'checkbox', 'data-pv-drawing': u.guid }); c.checked = !hidden.includes(u.guid);
      c.addEventListener('change', () => { hidden = hidden.filter((g) => g !== u.guid); if (!c.checked) hidden.push(u.guid); showHid(); });
      return el('label', {}, c, u.name || u.source);
    });
    showAll.addEventListener('click', () => { for (const x of drawings) x.querySelector('input').checked = true; });
    // 0.6 DC.117: the crop region (drawn on the plan) and the underlay (another level, light, under this one)
    let crop = v.crop ? v.crop.slice() : null;
    const cropText = el('span', { 'data-pv-crop': '' });
    const showCrop = () => { cropText.textContent = crop ? t('model.pv.crop.is', { w: L(crop[2] - crop[0]), h: L(crop[3] - crop[1]) }) : t('model.pv.crop.none'); clearCrop.disabled = !crop; };
    const clearCrop = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pv-cropclear': '' }, t('model.pv.crop.clear'));
    clearCrop.addEventListener('click', () => { crop = null; showCrop(); });
    const under = el('select', { className: 'select-cc', 'data-pv-underlay': '' }, el('option', { value: '' }, t('model.pv.underlay.none')),
      ...(A.S.data?.levels || []).filter((l) => l.guid !== levelGuid).slice().reverse().map((l) => el('option', { value: l.guid }, l.name)));
    under.value = (A.S.data?.levels || []).some((l) => l.guid === v.underlay) ? v.underlay : '';
    showCrop();
    const dp = designPickers(v.designChoice);   // MW.286
    dialog({ 'data-pv-dialog': '', 'data-pv-kind': kind, ...(cp ? { 'data-pv-copy': cp.id } : {}) }, cp ? t('model.dup.rangetitle', { name: cp.name }) : t(rcp ? 'model.pv.rcptitle' : 'model.pv.title', { level: lv.name }),
      [...(KB ? KB.nodes : []), rcp ? null : field(t('model.pv.template'), tpl), rcp ? null : tplNote, holder, el('h3', { className: 'bc-pv-h' }, t('model.pv.elements')), el('p', { className: 'bc-sh-sel' }, hidCount, hideSel, showAll),
        drawings.length ? el('div', {}, el('h3', { className: 'bc-pv-h' }, t('model.pv.drawings')), el('p', { className: 'bc-pv-cats' }, ...drawings)) : null,
        el('h3', { className: 'bc-pv-h' }, t('model.pv.crop')), el('p', { className: 'bc-sh-sel' }, cropText, btn('crop', t('model.pv.crop.draw'), { 'data-pv-cropdraw': '' }), clearCrop),
        ...(SB?.cropFields(cropKey) || []),
        field(t('model.pv.underlay'), under), el('p', { className: 'bc-muted' }, t('model.pv.underlay.note')),
        ...dp.nodes],
      [btn('ok', t('model.pv.ok'), { 'data-pv-ok': '' }, true), rcp || cp ? null : btn('astpl', t('model.pv.astpl'), { 'data-pv-astpl': '' }), KB?.button(), btn('cancel', t('model.gp.cancel'))].filter(Boolean),
      (what) => {
        if (what === 'cancel' || !what) return null;
        const val = F.value();
        if (!val) return lenWhy(t);
        if (what === 'astpl') { closeAndTemplate(val, levelGuid); return null; }
        if (KB) {   // MW.289: under a template only the view's own settings are written
          const T = KB.template();
          let own = null;
          if (T) own = setPlanView(levelGuid, { hiddenGuids: hidden, crop, display: { byElement: val.display.byElement, byCategory: KB.mode() === 'copy' ? T.settings.display.byCategory : v.display?.byCategory }, designChoice: dp.value(), noSheetRef: val.noSheetRef }, 'rcp');
          if (T || what === 'newtpl') {
            if (!own) {
              if (!(val.cut > 0 && val.cut <= (val.top || lv.height))) return t('model.err.vr.order');
              own = setPlanView(levelGuid, { cut: val.cut, top: val.top, bottom: 0, depth: 0, scale: val.scale, detail: val.detail, hiddenClasses: val.hidden, hiddenGuids: hidden, turnBy: val.turnBy, turnDeg: val.turnDeg, crop, underlay: under.value, display: val.display, designChoice: dp.value(), noSheetRef: val.noSheetRef }, 'rcp');
            }
            const op = KB.op(own);
            if (what === 'newtpl') { setTimeout(() => KT().askNew('rcp:' + levelGuid, op), 0); return null; }
            const why = run(op, { label: t('model.pv.rcpwhat', { level: lv.name }), verb: t('model.verb.changed') }) || SB?.applyCrop(cropKey, what === 'crop') || null;
            if (!why && what === 'crop') setTimeout(() => startCrop(levelGuid, kind), 0);
            return why;
          }
        }
        const own = { hiddenGuids: hidden, crop, underlay: under.value, display: val.display, designChoice: dp.value(), ...(rcp ? { noSheetRef: val.noSheetRef } : {}) };   // MW.486, MW.286, MW.1269
        const ch = tpl.value ? { template: tpl.value, ...own } : { cut: val.cut, top: val.top, bottom: val.bottom, depth: val.depth, scale: val.scale, detail: val.detail, stairs: val.stairs, hiddenClasses: val.hidden, turnBy: val.turnBy, turnDeg: val.turnDeg, noSheetRef: val.noSheetRef, template: '', ...own };
        // MW.246: Square to a wall with no line picked yet goes on to pick one; a turn that changes fits the view again
        const square = val.pick || (!tpl.value && val.turnBy === 'wall' && v.turnBy !== 'wall' && !val.turnDeg);
        if (square) { ch.turnBy = v.turnBy || ''; ch.turnDeg = v.turnDeg || 0; }
        const turns = tpl.value !== (v.template || '') || (!tpl.value && (ch.turnBy !== (v.turnBy || '') || ch.turnDeg !== (v.turnDeg || 0) || val.trueNorth !== undefined));
        if (rcp) { ch.bottom = 0; ch.depth = 0; }
        const top = (tpl.value ? 0 : val.top) || lv.height;
        if (!tpl.value && !((rcp ? val.cut > 0 : val.bottom <= val.cut) && val.cut <= top && (rcp || val.depth >= 0))) return t('model.err.vr.order');
        const north = !tpl.value && val.trueNorth !== undefined ? setTrueNorth(val.trueNorth) : null;
        if (turns && A.pv()) A.pv().fitNext = true;
        if (cp) {
          const op = saveCopy(cp.id, { range: ch });
          const why = runIn(north ? chain(north, op) : op, { label: cp.name, verb: t('model.verb.changed') }) || SB?.applyCrop(cropKey, what === 'crop') || null;
          if (!why && what === 'crop') setTimeout(() => startCrop(levelGuid, kind, cp.id), 0);
          if (!why && square) setTimeout(() => startSquare(levelGuid, kind, cp.id), 0);
          return why;
        }
        const op = KB ? KB.op(setPlanView(levelGuid, ch, kind)) : setPlanView(levelGuid, ch, kind);
        const why = run(north ? chain(north, op) : op, { label: t(rcp ? 'model.pv.rcpwhat' : 'model.pv.what', { level: lv.name }), verb: t('model.verb.changed') }) || SB?.applyCrop(cropKey, what === 'crop') || null;
        if (!why && what === 'crop') setTimeout(() => startCrop(levelGuid, kind), 0);   // the settings saved, then two corners on the plan
        if (!why && square) setTimeout(() => startSquare(levelGuid, kind), 0);   // MW.246: then the wall or line to square to
        return why;
      });
    sync();
    KB?.onChange((T, mode) => {
      KT().lock([under.closest('.bc-dlg-field')], false);
      F = rangeFields(T ? { cut: T.settings.cut, top: T.settings.top, bottom: 0, depth: 0, hidden: T.settings.hidden, scale: T.settings.scale, detail: T.settings.detail, ...T.settings.turn, display: { byElement: v.display?.byElement, byCategory: T.settings.display.byCategory }, noSheetRef: v.noSheetRef } : show(''), 'pv', rcp);
      holder.replaceChildren(F.box);
      under.value = T ? T.settings.underlay : v.underlay || '';
      if (T) {
        F.disable(true);
        KT().lock([under.closest('.bc-dlg-field')], true, T.name, mode === 'follow');
        if (mode === 'follow') holder.prepend(el('p', { className: 'bc-muted', 'data-tpl-mark': '' }, t('model.vt.mark', { name: T.name })));
      }
    });
  }
  function closeAndTemplate(val, levelGuid) { setTimeout(() => openTemplate(null, val, levelGuid), 0); }

  // ----------------------------------------------------------------------------------------------------- templates
  function openTemplate(name, preset = null, applyTo = null) {
    const x = name ? R.templates.find((q) => q.name === name) : null;
    const vals = x || preset || { cut: 1200, top: 0, bottom: 0, depth: 50, hidden: [], scale: 0 };
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-vt-name': '', value: x ? x.name : '', maxLength: 60 });
    const F = rangeFields({ ...vals, hidden: vals.hidden || [] }, 'vt');
    const users = [...R.views.values()].filter((v) => v.template === name).length;
    // MW.69: a template can set the line style of the views that use it; made from a plan's settings it takes that plan's
    const th = x ? x.hand : applyTo ? window.bimcraftPens?.handOf?.() : null;
    const hs = el('select', { className: 'select-cc', 'data-vt-hand': '' }, el('option', { value: '' }, t('model.vt.hand.own')), el('option', { value: 'ruled' }, t('model.pens.hand.ruled')), ...HAND_KEYS.map((k) => el('option', { value: k }, t('model.pens.hand.' + k))));
    hs.value = th ? th.hand : '';
    const hr = el('input', { type: 'range', min: 5, max: 100, step: 5, value: String(Math.round((th?.strength || 0.6) * 100)), 'data-vt-handstr': '', 'aria-label': t('model.pens.hand.strength') });
    // 0.14 MW.548: a template carries the phase view and the Other phases pale switch
    const phaseSel = (cur) => { const sel = el('select', { className: 'select-cc' }, ...PHASE_VIEWS.map((m) => el('option', { value: m }, t('eg59.view.' + m)))); sel.value = cleanPhaseView(cur); return sel; };
    const vtPh = phaseSel(x?.phase), vtPale = el('input', { type: 'checkbox', 'data-vt-pale': '' }); vtPh.setAttribute('data-vt-phase', ''); vtPale.checked = x?.pale === true;
    const buttons = [btn('ok', t('model.vt.ok'), { 'data-vt-ok': '' }, true)];
    if (x) buttons.push(btn('delete', t('model.vt.delete'), { 'data-vt-delete': '' }));
    buttons.push(btn('cancel', t('model.gp.cancel')));
    dialog({ 'data-vt-dialog': '' }, x ? t('model.vt.edit', { name: x.name }) : t('model.vt.new'),
      [field(t('model.vt.name'), nm), x ? el('p', { className: 'bc-muted' }, t('model.vt.users', { n: users })) : null, F.box, field(t('model.pens.hand'), hs), field(t('model.pens.hand.strength'), hr), field(t('model.ph.view'), vtPh), field(t('model.ph.pale'), vtPale)].filter(Boolean),
      buttons,
      (what) => {
        if (what === 'cancel' || !what) return null;
        if (what === 'delete') return run(deleteTemplate(x.name), { label: x.name, verb: t('model.verb.deleted') });
        const val = F.value();
        if (!val) return lenWhy(t);
        const clean = nm.value.replace(/\s+/g, ' ').trim();
        if (!clean || R.templates.some((q) => q.name === clean && q.name !== name)) return t('model.err.vr.name');
        if (!(val.bottom <= val.cut && (val.top === 0 || val.cut <= val.top) && val.depth >= 0)) return t('model.err.vr.order');
        const op = saveTemplate({ name: clean, ...val, phase: vtPh.value, pale: vtPale.checked, hand: hs.value ? { hand: hs.value, strength: Number(hr.value) / 100 } : null }, name);
        if (!applyTo) return run(op, { label: clean, verb: x ? t('model.verb.changed') : t('model.verb.made') });
        // made from a plan's settings: the template and that plan using it, one step
        return run(chain(op, setPlanView(applyTo, { template: clean })), { label: clean, verb: t('model.verb.made') });
      });
  }
  /** Two ops as one (one undo step): the second sees the first's changes. */
  const chain = (a, b) => (editor) => { const r1 = a(editor), r2 = b(editor); return { ...r2, journal: A.mergeJournals(r1.journal, r2.journal) }; };
  let kt = null;
  const KT = () => (kt ||= mountKindTemplates({ A, el, field, dialog, btn, run, W, chain, displayBlock, designPickers, rangeFields, anyName: (k) => anyName(k) }));   // MW.289

  // --------------------------------------------------------------------------------------------------- the sheets
  /** MW.269: how this project orders its sheets (sheet-order.js): the sheet list, the sheet index and the drawing set follow it. */
  function openSheetOrder() {
    const w = W();
    if (!w) { A.host.status(t('model.sh.nomodel'), true); return; }
    const cur = readSheetOrder(w);
    const by = el('select', { className: 'select-cc', 'data-so-by': '' }, ...['made', 'number', 'discipline'].map((k) => el('option', { value: k }, t('model.so.' + k))));
    by.value = cur.by;
    const list = el('input', { type: 'text', className: 'bc-input', 'data-so-list': '', value: cur.list.join(', '), maxLength: 200 });
    const listRow = field(t('model.so.list'), list), show = () => { listRow.hidden = by.value !== 'discipline'; };
    by.addEventListener('change', show); show();
    dialog({ 'data-so-dialog': '' }, t('model.so.title'), [field(t('model.so.title'), by), listRow, el('p', { className: 'bc-muted' }, t('model.so.note'))],
      [btn('ok', t('model.so.save'), { 'data-so-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => (what === 'ok' ? run(saveSheetOrder({ by: by.value, list: list.value }), { label: t('model.so.' + by.value), verb: t('model.verb.changed') }) : null));
  }
  /** MW.269: the sheets you arranged, drawn from `input` (rsu-sheets.js setInput) in the project's order, each on its own paper: the drawing set's second list. */
  function composeOwnSheets(input, opts) {
    const w = W();
    if (!w || !input) return [];
    input.callouts = calloutInput(input); input.viewportTypes = readViewportTypes(W());
    input.draftings = DV?.sheetInput() || [];
    try { input.noteSets = readNoteSets(w).filter((s) => printable(w, s.privateTo)); } catch (e) { input.noteSets = []; }   // MW.1639
    try { input.calcSets = readCalcSets(w); } catch (e) { input.calcSets = []; }   // MW.565
    let FM = { formats: [], titleBlocks: [] };
    try { FM = readFormats(w); registerPapers(FM.formats, PAPERS); } catch (e) { /* the built-ins */ }
    return readSheets(w).map((s) => {
      const paper = PAPERS[s.paper] ? s.paper : opts.paper, tb = FM.titleBlocks.find((b) => b.id === (s.titleBlock || 'strip')), fm = FM.formats.find((f) => paperKey(f) === paper);
      const made = composeSheet({ ...s, titleBlockSpec: tb && tb.id !== 'strip' ? tb : null, margin: fm?.margin ?? null }, input, { ...opts, paper, units: opts.units || A.units() });
      return { ...made, number: s.number, title: s.title, paper, id: s.id, revision: String(s.fields?.revision || ''), refs: s.views.map((v) => ({ kind: v.kind, ref: v.ref })) };   // MW.301: what a publish names, files and splits by
    });
  }
  function openSheet(id, pre = null) {   // pre.view: a view key ('elevation:north', 'section:<guid>', 'rcp:<guid>') put on the new sheet (0.13 BV.3: the browser's plot button)
    let input = A.ask('sheetInput');
    const opts = A.ask('sheetOpts') || { paper: 'tabloid', units: A.units() };
    if (!input) { A.host.status(t('model.sh.nomodel'), true); return; }
    input.callouts = calloutInput(input); input.viewportTypes = readViewportTypes(W());
    input.draftings = DV?.sheetInput() || [];   // MW.236
    if (id) read();   // MW.318: an issue recorded since (it gives the sheet's clouds their letter) is read before the sheet opens
    const have = id ? R.sheets.find((s) => s.id === id) : null;
    const D = have ? JSON.parse(JSON.stringify(have)) : { id: null, number: 'A-' + (501 + R.sheets.length), title: t('model.sh.newtitle'), paper: opts.paper, views: [] };
    if (!PAPERS[D.paper]) D.paper = opts.paper;
    let sel = -1, sheet = null;
    const units = opts.units || A.units();
    const num = el('input', { type: 'text', className: 'bc-input', 'data-sh-number': '', value: D.number, maxLength: 20 });
    const title = el('input', { type: 'text', className: 'bc-input', 'data-sh-title': '', value: D.title, maxLength: 120 });
    // 0.9 SU.1123: sheet sizes and title blocks from the library (sheet-formats.js): the built-ins and the model's own
    let FM = { formats: [], titleBlocks: [] };
    const readFM = () => { try { FM = readFormats(W()); registerPapers(FM.formats, PAPERS); } catch (e) { FM = { formats: [], titleBlocks: [] }; } };
    readFM();
    const paper = el('select', { className: 'select-cc', 'data-sh-paper': '' });
    const orient = el('select', { className: 'select-cc', 'data-sh-orient': '' }, el('option', { value: 'landscape' }, t('sh.orient.land')), el('option', { value: 'portrait' }, t('sh.orient.port')));   // 0.9 D8.14
    const tbSel = el('select', { className: 'select-cc', 'data-sh-tb': '' });
    const fieldsBox = el('div', { className: 'bc-sh-head', 'data-sh-fields': '' });
    D.fields = { ...(D.fields || {}) };
    const fillPapers = () => {
      const own = FM.formats.filter((f) => !f.builtin);
      paper.replaceChildren(...Object.keys(PAPERS).filter((k) => !k.startsWith('fmt:') && !isPortrait(k)).map((k) => el('option', { value: k }, /^a\d$/.test(k) ? k.toUpperCase() : t('res.sh.paper.' + k))), ...own.map((f) => el('option', { value: paperKey(f), 'data-sf-own': '' }, f.name)));
      labelPapers(paper, A.units());   // GH.3-A: names kept, sizes in the display unit
      for (const o of paper.querySelectorAll('[data-sf-own]')) { const f = own.find((x) => paperKey(x) === o.value); if (f) o.textContent = f.name + ' · ' + L(f.w) + ' × ' + L(f.h); }   // i18n-ignore: "w × h"
      if (!PAPERS[D.paper]) D.paper = opts.paper;
      paper.value = baseKey(D.paper); orient.value = isPortrait(D.paper) ? 'portrait' : 'landscape';
      tbSel.replaceChildren(...FM.titleBlocks.map((b) => el('option', { value: b.id }, b.builtin ? t('sf.tb.' + b.id) : b.name)));
      tbSel.value = FM.titleBlocks.some((b) => b.id === D.titleBlock) ? D.titleBlock : 'strip';
      fillFields();
    };
    const tbOf = () => FM.titleBlocks.find((b) => b.id === (D.titleBlock || 'strip')) || null;
    function fillFields() {
      const tb = tbOf();
      fieldsBox.replaceChildren(...(tb?.fields || []).map((f) => { const i = el('input', { type: 'text', className: 'bc-input', 'data-sh-field': f.key, value: D.fields[f.key] || '', maxLength: 120 }); i.addEventListener('input', () => { D.fields[f.key] = i.value; draw(); }); return field(f.label || t('sf.field.' + f.key), i); }));
    }
    tbSel.addEventListener('change', () => { D.titleBlock = tbSel.value === 'strip' ? '' : tbSel.value; fillFields(); draw(); });
    const formatsBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-formats': '', title: t('sf.manage.title') }, icon('bi-layout-text-window'), ' ' + t('sf.manage'));
    formatsBtn.addEventListener('click', () => openFormats(() => { readFM(); fillPapers(); draw(); }));
    fillPapers();
    num.addEventListener('input', () => { D.number = num.value; draw(); });
    title.addEventListener('input', () => { D.title = title.value; draw(); });
    const setPaper = () => {   // 0.9 D8.14: the paper and its orientation; a turned sheet keeps each view at the same place on it
      const [ow, oh] = PAPERS[D.paper] || [1, 1];
      D.paper = orient.value === 'portrait' ? portraitKey(paper.value) : baseKey(paper.value);
      const [nw, nh] = PAPERS[D.paper] || [ow, oh];
      if (nw !== ow || nh !== oh) for (const v of [...D.views, ...(D.ownNotes || []), ...(D.calcBlocks || []), D.symbolLegend].filter((v) => v && v.x !== undefined)) { v.x = round1(v.x * nw / ow); v.y = round1(v.y * nh / oh); }
      draw();
    };
    paper.addEventListener('change', setPaper); orient.addEventListener('change', setPaper);
    const arrange = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-arrange': '', title: t('model.sh.arrange.title') }, icon('bi-grid-1x2'), ' ' + t('model.sh.arrange'));
    arrange.addEventListener('click', () => {   // 0.8 EG.56: one scale that fits, shelf-packed; everything stays editable (drag, scale, remove)
      if (!D.views.length) { A.host.status(t('model.sh.empty'), true); return; }
      const r = arrangeSheet({ ...D, titleBlockSpec: tbOf() }, input, { paper: D.paper, units });
      D.views = r.views; sel = -1; draw();
      A.host.status(r.fits ? t('model.sh.arranged', { n: D.views.length, scale: r.label }) : t('model.sh.arranged.nofit', { scale: r.label }), !r.fits);
    });
    // MW.298: save where the views sit, apply the same places to this sheet
    const spViews = () => (sheet?.views || []).map((v) => ({ i: v.i, box: v.box, locked: !!D.views[v.i]?.locked }));
    const spArea = () => areaOf(PAPERS[D.paper], FM.formats.find((f) => paperKey(f) === D.paper)?.margin ?? 10);
    const spSave = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-savepos': '', title: t('model.sp.save.tip') }, icon('bi-pin-map'), ' ' + t('model.sp.save'));
    spSave.addEventListener('click', () => savePositionDialog(spCtx(), { views: spViews(), area: spArea() }));
    const spApply = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-applypos': '', title: t('model.sp.apply.tip') }, icon('bi-arrows-move'), ' ' + t('model.sp.apply'));
    spApply.addEventListener('click', () => applyPositionDialog(spCtx(), { sheets: null, apply: (position) => {
      const r = applyPosition(position, spViews(), spArea());
      for (const m of r.moves) { const v = D.views[m.i]; v.x = round1(v.x + m.dx); v.y = round1(v.y + m.dy); }
      draw();
      return { text: resultText(t, position.name, { moved: r.moves.length, skipped: r.skipped, off: r.off.length ? [num.value || t('model.sh.untitled')] : [] }) };
    } }));
    function spMove(i, position, n) {   // one view to one slot of a saved position
      const me = sheet?.views.find((o) => o.i === i), slot = position.slots[n], a = spArea();
      if (!me || !slot || D.views[i]?.locked) return;
      const r = applyPosition({ ...position, slots: [slot] }, [{ i, box: me.box }], a);
      const m = r.moves[0]; if (!m) return;
      D.views[i].x = round1(D.views[i].x + m.dx); D.views[i].y = round1(D.views[i].y + m.dy); sel = i; refocus = true; draw();
      A.host.status(r.off.length ? t('model.sp.off.one', { sheets: num.value || t('model.sh.untitled') }) : t('model.sp.moved', { name: position.name, n: n + 1 }), !!r.off.length);
    }
    // 0.8 EG.56 (decided 2026-10-29): a numbered legend from the model's classifications and layers; a keynote file (the person's own) gives the words; every line stays editable text
    let table = (() => { try { return readKeynoteTable(W()); } catch (e) { return { rows: [], source: '' }; } })();   // MW.1093: the saved keynote table: its words are there without loading the file again
    let notes = table.rows.length ? new Map(table.rows.map((r) => [r.key.toLowerCase(), r.text])) : null;
    const legendBox = el('textarea', { className: 'bc-input', 'data-sh-legend': '', rows: 6, hidden: true, 'aria-label': t('model.sh.legend.edit') });
    const legendOn = () => (D.legend || []).length > 0;
    const legendNote = el('p', { className: 'bc-muted', 'data-sh-legend-note': '', hidden: true }, t('keynote.sheet.note'));   // MW.1093: the list is made when the button is pressed
    const wrapOn = el('input', { type: 'checkbox', 'data-sh-legend-wrap': '' });
    const maxH = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-legend-max': '' });
    const fitRow = el('div', { className: 'bc-sh-sel', 'data-sh-legend-fit': '', hidden: true }, el('label', {}, wrapOn, ' ' + t('model.sh.legend.wrap')), field(t('model.sh.legend.max'), maxH), el('span', { className: 'bc-muted' }, t('model.sh.legend.max.hint')));
    const showFit = () => { fitRow.hidden = !(D.legend || []).length; wrapOn.checked = !!D.legendFit; maxH.disabled = !D.legendFit; maxH.value = D.legendFit?.max ? L(D.legendFit.max) : ''; };
    wrapOn.addEventListener('change', () => { if (wrapOn.checked) D.legendFit = { max: 0 }; else delete D.legendFit; showFit(); draw(); });
    maxH.addEventListener('change', () => {
      let v = 0;
      try { v = maxH.value.trim() ? parseLen(maxH.value, units) : 0; } catch (e) { showFit(); return; }
      D.legendFit = { max: v > 0 ? Math.round(Math.max(30, Math.min(2000, v)) * 100) / 100 : 0 }; showFit(); draw();
    });
    const showLegend = () => { legendBox.hidden = !legendOn(); legendNote.hidden = !legendOn(); legendBox.value = legendToText(D.legend || []); showFit(); };
    const makeLegend = () => {
      const src = window.bimcraftLegendSource?.() || A.ask('legendSource') || [];   // the window hook is for tests (a model with classifications is hard to build by clicks)
      // MW.1093: keynote marks in the views placed on this sheet: the legend lists those keys under their own keys; none: classifications and layers as before
      let used = [];
      try { const w = W(); used = usedOnSheet({ sheet: { views: D.views || [] }, planMarks: readPlanAnnos(w), viewMarks: readViewMarks(w), keyOf: ((m) => (g) => m.get(g))(keynoteByGuid(w)), rows: table.rows }); } catch (e) { console.error(e); }
      const lg = used.length ? buildLegend(keynoteEntries(used, table.rows), { notes }) : buildLegend(src, { notes });
      if (!lg.length) { A.host.status(t('model.sh.legend.none'), true); return; }
      if (!legendOn()) D.legendFit = { max: 0 };   // MW.222: a new legend wraps; one saved before stays as it was until ticked
      D.legend = lg; D.legendTitle = t('model.sh.legend.title'); showLegend(); draw();
      A.host.status(t('model.sh.legend.made', { n: lg.length }));
    };
    legendBox.addEventListener('input', () => { D.legend = legendFromText(legendBox.value, D.legend || []).map((e, i) => ({ ...e })); draw(); });
    const keynotesBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-keynotes': '', title: t('model.sh.legend.title.tip') }, icon('bi-list-ol'), ' ' + t('model.sh.legend'));
    keynotesBtn.addEventListener('click', () => { if (legendOn()) { D.legend = []; delete D.legendFit; showLegend(); draw(); } else makeLegend(); });
    const keyFile = el('input', { type: 'file', accept: '.txt,.csv,.tsv,.tab,text/plain,text/csv', hidden: true, 'data-sh-keyfile': '' });
    keyFile.addEventListener('change', async () => {
      const f = keyFile.files[0]; if (!f) return;
      const r = parseKeynoteFile(await f.text());
      if (!r.rows) { A.host.status(t('model.sh.legend.badfile'), true); return; }
      notes = r.notes; table = { rows: r.list, source: f.name };
      const why = runIn(saveKeynoteTableOp(r, f.name), { label: t('keynote.what', { name: f.name }), verb: t('model.verb.changed') });   // MW.1093: saved in the model, as the note sets beside are
      if (why) A.host.status(why, true);
      let lost = 0; try { const have = new Set(r.list.map((x) => x.key.toLowerCase())); for (const [k, n] of keynotesIn(W())) if (!have.has(k.toLowerCase())) lost += n; } catch (e) { lost = 0; }
      makeLegend(); A.host.status(t('model.sh.legend.file', { n: r.rows, bad: r.bad }) + (lost ? ' ' + t('keynote.lost', { n: lost }) : ''), false);
    });
    const keyFileBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-keyfilebtn': '', title: t('model.sh.legend.file.tip') }, icon('bi-file-earmark-text'), ' ' + t('model.sh.legend.fileb'));
    keyFileBtn.addEventListener('click', () => keyFile.click());
    const notesPick = mountNotesPicker({ D, draw: () => draw(), status: (m, e) => A.host.status(m, e), icon });   // BK.157: Standard notes
    // MW.222: note sets of your own (the model's) and the symbol legend
    let noteSets = null;
    const sets = () => noteSets || (noteSets = (() => { try { return readNoteSets(W()); } catch (e) { return []; } })());
    const ownPick = mountOwnNotes({ D, draw: () => draw(), status: (m, e) => A.host.status(m, e), icon, L, parse: (s) => parseLen(s, units), dialog, btn, sets, writer: () => { try { return W(); } catch (e) { return null; } },   // MW.1639
      save: (set) => { let id = set.id || ''; const make = saveNoteSet(set); const why = runIn((ed) => { const r = make(ed); id = r.noteSet; return r; }, { label: t('ns.what', { name: String(set.name || '').trim() }), verb: set.id ? t('model.verb.changed') : t('model.verb.made') }); noteSets = null; return why ? { why } : { id }; },
      remove: (id) => { const name = sets().find((x) => x.id === id)?.name || ''; const why = runIn(deleteNoteSet(id), { label: t('ns.what', { name }), verb: t('model.verb.deleted') }); noteSets = null; return why; },
      usedOn: (id) => { try { return readSheets(W()).filter((s) => s.ownNotes?.some((p) => p.set === id)).length; } catch (e) { return 0; } },
      values: () => ({ 'project.name': opts.project || '', ...(A.ask('sheetOpts')?.info || {}), date: opts.date || '', 'sheet.number': D.number || '', 'sheet.title': D.title || '' }) });
    // MW.565: calculation blocks: sets kept in the model beside the note sets, the table worked out from the model on every draw
    let calcSets = null;
    const csets = () => calcSets || (calcSets = (() => { try { return readCalcSets(W()); } catch (e) { return []; } })());
    const calcPick = mountCalcBlocks({ D, draw: () => draw(), status: (m, e) => A.host.status(m, e), icon, L, parse: (s) => parseLen(s, units), dialog, btn, sets: csets,
      save: (set) => { let id = set.id || ''; const make = saveCalcSet(set); const why = runIn((ed) => { const r = make(ed); id = r.calcSet; return r; }, { label: t('cs.what', { name: String(set.name || '').trim() }), verb: set.id ? t('model.verb.changed') : t('model.verb.made') }); calcSets = null; return why ? { why } : { id }; },
      remove: (id) => { const name = csets().find((x) => x.id === id)?.name || ''; const why = runIn(deleteCalcSet(id), { label: t('cs.what', { name }), verb: t('model.verb.deleted') }); calcSets = null; return why; },
      usedOn: (id) => { try { return readSheets(W()).filter((s) => s.calcBlocks?.some((p) => p.set === id)).length; } catch (e) { return 0; } },
      run: (text) => (typeof input.calcRun === 'function' ? input.calcRun(text) : { rows: [], error: 'no engine' }) });   // i18n-ignore: error code, worded by the sheet notes through t
    const symBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-symbols': '', 'aria-pressed': D.symbolLegend ? 'true' : 'false', title: t('model.sh.symbols.tip') }, icon('bi-diagram-2'), ' ' + t('model.sh.symbols'));
    const symBack = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-symbols-column': '', hidden: true }, t('model.sh.symbols.column'));
    symBtn.addEventListener('click', () => {
      if (D.symbolLegend) delete D.symbolLegend; else { D.symbolLegend = { lines: true, fills: true }; if (!D.views.length) A.host.status(t('model.sh.symbols.empty')); }   // MW.1609: a new legend lists lines and hatches too
      symBtn.setAttribute('aria-pressed', D.symbolLegend ? 'true' : 'false'); paintSym(); draw();
    });
    symBack.addEventListener('click', () => { delete D.symbolLegend.x; delete D.symbolLegend.y; draw(); });
    // MW.1609: what the legend lists besides the symbols, and in how many columns; shown while the sheet has a legend
    const symCheck = (key) => {
      const box = el('input', { type: 'checkbox', 'data-sh-legend': key });
      box.addEventListener('change', () => { if (!D.symbolLegend) return; if (box.checked) D.symbolLegend[key] = true; else delete D.symbolLegend[key]; draw(); });
      return [box, el('label', { title: lw('sleg.opt.' + key + '.tip') }, box, ' ' + lw('sleg.opt.' + key))];
    };
    const [symLines, symLinesL] = symCheck('lines'), [symFills, symFillsL] = symCheck('fills');
    const symCols = el('select', { className: 'bc-mb-select field-cc', 'data-sh-legend-columns': '' }, el('option', { value: '' }, lw('sleg.opt.columns.auto')), ...[1, 2, 3, 4].map((n) => el('option', { value: String(n) }, String(n))));
    symCols.addEventListener('change', () => { if (!D.symbolLegend) return; if (symCols.value) D.symbolLegend.columns = Number(symCols.value); else delete D.symbolLegend.columns; draw(); });
    const symOpts = el('span', { className: 'bc-sh-legend-opts', 'data-sh-legend-opts': '' }, symLinesL, ' ', symFillsL, ' ', el('label', {}, lw('sleg.opt.columns') + ' ', symCols));
    const paintSym = () => { symOpts.hidden = !D.symbolLegend; symLines.checked = !!D.symbolLegend?.lines; symFills.checked = !!D.symbolLegend?.fills; symCols.value = D.symbolLegend?.columns ? String(D.symbolLegend.columns) : ''; symCols.disabled = !(D.symbolLegend?.lines || D.symbolLegend?.fills); };
    paintSym();
    const fitNote = el('div', { className: 'bc-sh-sel', 'data-sh-fitnote': '', role: 'status', hidden: true });
    const stage = el('div', { className: 'bc-sh-stage', 'data-sh-stage': '' });
    const marks = mountSheetMarks({ D, stage, size: () => PAPERS[D.paper], draw: () => draw(), status: (m, e) => A.host.status(m, e), icon, selView: () => sel });   // MW.318
    const selBar = el('div', { className: 'bc-sh-sel', 'data-sh-selbar': '' });
    const srcList = (kind, list, label) => list.length ? [el('h3', {}, label), el('ul', {}, ...list.map((x) => el('li', {}, el('span', { title: x.title }, x.title),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-add': kind + ':' + x.ref, onClick: () => add(kind, x.ref) }, t('model.sh.add')))))] : [];
    const src = el('div', { className: 'bc-sh-src', 'data-sh-src': '' },
      ...srcList('plan', input.plans, t('model.pb.plans')), ...srcList('rcp', input.rcps || [], t('model.pb.rcps')), ...srcList('callout', input.callouts || [], t('model.pb.callouts')), ...srcList('drafting', input.draftings || [], t('model.pb.draftings')), ...srcList('elevation', input.elevations, t('model.pb.elevations')), ...srcList('interior', input.interiors || [], t('comforts.ie.src')),   // 0.6 round 2 (bim-comforts_PART_2)
      ...srcList('section', input.sections, t('model.pb.sections')), ...srcList('unrolled', input.unrolled || [], t('model.un.group')), ...srcList('view3d', input.views3d || [], t('model.pb.views3d')), ...srcList('site', input.sites || [], t('sdr.site')), ...srcList('roofplan', input.roofplans || [], t('sdr.roof')), ...srcList('buildup', input.buildups || [], t('sdr.buildups')), ...srcList('schedule', input.schedules, t('model.pb.schedules')));
    function add(kind, ref) {
      const [pw, ph] = PAPERS[D.paper];
      const n = D.views.length;
      const documentation=kind==='schedule'&&ref.startsWith('f06-');
      D.views.push({ kind, ref, x: documentation?pw/2:pw / 2 + (n % 3 - 1) * 20, y: documentation?(ph+28)/2:ph / 2 + 10 - (n % 3) * 10, ratio: 0, ...(kind === 'view3d' ? { w: Math.min(160, pw - 40), h: Math.min(110, ph - 60) } : {}) });
      sel = D.views.length - 1;
      draw();
    }
    function draw() {
      const tb = tbOf(), fm = FM.formats.find((f) => paperKey(f) === D.paper);
      input.noteSets = sets().filter((x) => printable(W(), x.privateTo)); input.calcSets = csets(); input.viewportTypes = readViewportTypes(W());
      try { input.issues = readIssues(W()).issues; } catch (e) { input.issues = []; }   // MW.318: the revision table and the clouds' current revision
      sheet = composeSheet({ ...D, titleBlockSpec: tb && tb.id !== 'strip' ? tb : null, margin: fm?.margin ?? null }, input, { ...opts, paper: D.paper, units });
      const [pw, ph] = PAPERS[D.paper];
      stage.innerHTML = sheetSvg(window.bimcraftIssueMarkups ? { ...sheet, items: sheet.items.filter((x) => !x.own) } : sheet, { paper: D.paper });   // generated here: text in it is escaped; MW.1659: markups are drawn once, by their own overlay
      stage.bcRedraw = draw; window.bimcraftIssueMarkups?.sheetDrawn(stage, D, sheet.views);   // MW.1659: the issues' markups are drawn over it
      stage.style.maxWidth = 'calc(56vh * ' + (pw / ph).toFixed(4) + ')';   // the whole dialog stays in the window
      const svgNS = 'http://www.w3.org/2000/svg';
      const ov = document.createElementNS(svgNS, 'svg');
      ov.setAttribute('class', 'bc-sh-ov'); ov.setAttribute('viewBox', `0 0 ${pw} ${ph}`); ov.setAttribute('preserveAspectRatio', 'none');
      const lockMarks = [];
      for (const v of sheet.views) {
        const r = document.createElementNS(svgNS, 'rect');
        const [x0, y0, x1, y1] = v.box;
        r.setAttribute('x', x0); r.setAttribute('y', ph - y1); r.setAttribute('width', Math.max(4, x1 - x0)); r.setAttribute('height', Math.max(4, y1 - y0));
        r.setAttribute('data-sh-view', String(v.i)); r.setAttribute('aria-selected', v.i === sel ? 'true' : 'false');
        r.setAttribute('tabindex', '0'); r.setAttribute('role', 'button'); r.setAttribute('aria-label', String(viewName(D.views[v.i])));
        r.addEventListener('pointerdown', (e) => { if (D.views[v.i]?.locked) { e.preventDefault(); sel = v.i; renderSel(); A.host.status(t('model.sp.locked'), true); return; } drag(e, v.i, r, ov); });   // MW.298: a locked view is not dragged
        if (D.views[v.i]?.locked) { r.setAttribute('data-sh-locked', ''); const lk = document.createElementNS(svgNS, 'text'); lk.setAttribute('x', x0 + 2); lk.setAttribute('y', ph - y1 + 8); lk.setAttribute('font-size', '7'); lk.setAttribute('data-sh-lockmark', ''); lk.setAttribute('pointer-events', 'none'); lk.textContent = '\u{1F512}'; lockMarks.push(lk); }   // i18n-ignore: the lock mark
        r.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); openFromSheet([v.i]); return; } nudge(e, v.i); });   // MW.73: Enter opens, arrows nudge
        r.addEventListener('contextmenu', (e) => { e.preventDefault(); sel = v.i; renderSel(); sheetMenu(e, v.i); });   // 0.9 D8.16: arrow keys move it 1 mm (Shift 10, Alt 0.1)
        ov.append(r);
      }
      for (const lk of lockMarks) ov.append(lk);
      ov.addEventListener('dblclick', (e) => {   // MW.73: a double-click on a placed view opens it; a drag that moved it does not
        e.preventDefault();
        if (Date.now() - dragEnd < 350) return;
        const r = e.target.closest?.('[data-sh-view]');
        if (r) openFromSheet([Number(r.getAttribute('data-sh-view'))]);
      });
      for (const b of sheet.blocks || []) {   // MW.222: the symbol legend and note blocks drag like views
        const r = document.createElementNS(svgNS, 'rect');
        const [x0, y0, x1, y1] = b.box;
        r.setAttribute('x', x0); r.setAttribute('y', ph - y1); r.setAttribute('width', x1 - x0); r.setAttribute('height', y1 - y0);
        r.setAttribute('data-sh-block', b.key); r.setAttribute('tabindex', '0'); r.setAttribute('role', 'button');
        r.setAttribute('aria-label', b.key === 'symbols' ? t('model.sh.symbols') : b.key.startsWith('mark:') ? t('smark.' + (D.marks?.[Number(b.key.slice(5))]?.type || 'revtable')) : b.key.startsWith('calc:') ? t('sheet.calc.btn') : t('sheet.own.btn'));
        r.addEventListener('pointerdown', (e) => dragBlock(e, b, r, ov));
        r.addEventListener('keydown', (e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
          if (!d) return;
          e.preventDefault();
          const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
          placeBlock(b.key, b.box[0] + d[0] * k, b.box[3] + d[1] * k);
          stage.querySelector(`[data-sh-block="${b.key}"]`)?.focus();
        });
        ov.append(r);
      }
      stage.append(ov);
      vp.overlay(ov, sheet.views);   // MW.1529: the crop handles
      marks.afterDraw();   // MW.318
      symBack.hidden = D.symbolLegend?.x === undefined;
      paintSym();
      const said = [...(sheet.overflow || []).map((o) => t(o.calc ? 'sheet.calc.overflow' : 'sheet.own.overflow', { name: o.name, n: o.n })), ...(sheet.unfilled?.length ? [t('sheet.own.unfilled', { fields: sheet.unfilled.map((f) => '{' + f + '}').join(' ') })] : []), ...(sheet.uncut || []).map((name) => t('model.sh.3d.uncut', { name }))];
      fitNote.hidden = !said.length;
      fitNote.replaceChildren(...said.map((x) => el('span', { className: 'bc-input-err' }, x)));
      if (refocus && sel >= 0) ov.querySelector(`[data-sh-view="${sel}"]`)?.focus();
      refocus = false;
      renderSel();
    }
    let refocus = false, applying = false, dragEnd = 0, tap = { i: -1, t: 0 };
    // MW.1529
    const vp = mountViewportUi({ D, el, t, icon, field, dialog, btn, W, run: runIn, status: (m, e) => A.host.status(m, e), paper: () => PAPERS[D.paper], sel: () => sel, draw: () => draw(), activate: (i) => activation.start(i) });
    const activation = mountViewportActivate({ A, el, t, D, btn,
      sheet: () => sheet, dialogBox: () => dlg, openPlaced, placedTarget: (i) => placedViewTarget(D, i), menuClose: () => menuClose(), viewKey: () => viewKey(), elevation: A.ask('elevationFrame'),
      dirty: () => { const s = D.id && R.sheets.find((x) => x.id === D.id), key = (x) => JSON.stringify([x.number, x.title, x.paper, x.views, x.titleBlock || '', x.fields || {}, x.legend || []]); return !s || key(s) !== key(D); },
      /** the sheet as it draws now (the model may have changed), for the pale backdrop and the frame */
      compose: () => { const next = A.ask('sheetInput'); if (next) { input = next; input.callouts = calloutInput(input); input.draftings = DV?.sheetInput() || []; } draw(); return sheet; },
      svg: (s) => sheetSvg(s, { paper: D.paper }), paper: () => PAPERS[D.paper],
      save: () => { const { titleBlockSpec, margin, ...keep } = D; void titleBlockSpec; void margin; const why = runIn(saveSheet(keep), { label: t('model.sh.what', { n: D.number || D.title }), verb: D.id ? t('model.verb.changed') : t('model.verb.made') }); if (!why && !D.id) D.id = R.sheets.find((s) => s.number === D.number && s.title === D.title)?.id || null; return why; },
      back: (i) => { sel = i; refocus = true; draw(); } });
    stage.addEventListener('dblclick', (e) => { if (!e.target.closest?.('[data-sh-view]')) A.host.status(t('model.sh.open.block'), true); });   // MW.73: the title block, a picture or a note has no view to open
    stage.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('[data-sh-view]')) e.preventDefault(); });
    const viewName = (v) => (input[v.kind === 'site' ? 'sites' : v.kind === 'roofplan' ? 'roofplans' : v.kind === 'buildup' ? 'buildups' : v.kind === 'plan' ? 'plans' : v.kind === 'rcp' ? 'rcps' : v.kind === 'callout' ? 'callouts' : v.kind === 'drafting' ? 'draftings' : v.kind === 'elevation' ? 'elevations' : v.kind === 'interior' ? 'interiors' : v.kind === 'section' ? 'sections' : v.kind === 'unrolled' ? 'unrolled' : v.kind === 'view3d' ? 'views3d' : 'schedules'] || []).find((x) => x.ref === v.ref)?.title || v.ref;
    /** MW.73: open placed views from the sheet editor. The sheet editor is a dialog: it closes first (it would cover the view); a draft with changes not saved says so. */
    const savedLike = () => !have || JSON.stringify([D.number, D.title, D.paper, D.views]) === JSON.stringify([have.number, have.title, have.paper, have.views]);
    function openFromSheet(placed) {
      const keep = JSON.parse(JSON.stringify({ ...D, views: D.views })), unsaved = !savedLike();
      if (!placed && !D.views.length) { A.host.status(t('model.sh.open.none'), true); return; }
      if (placed && placed.length === 1 && !placedViewTarget(keep, placed[0]).kind) { A.host.status(t(placedViewTarget(keep, placed[0]).why === 'copy' ? 'model.sh.open.copy' : 'model.sh.open.none'), true); return; }
      menuClose();
      dlg.close();
      openPlaced(keep, placed);
      if (unsaved) A.host.status(t('model.sh.open.unsaved'), true);
    }
    let menu = null;
    const menuClose = () => { menu?.remove(); menu = null; };
    function sheetMenu(e, i) {
      menuClose();
      const item = (label, fn, attr) => el('button', { type: 'button', role: 'menuitem', ...attr, onClick: () => { menuClose(); fn(); } }, label);
      menu = el('div', { className: 'bc-sh-menu', role: 'menu', 'data-sh-menu': '' }, item(t('model.sh.open.view'), () => openFromSheet([i]), { 'data-sh-menu-open': '' }), item(t('model.sh.open.all'), () => openFromSheet(null), { 'data-sh-menu-all': '' }),
        item(t('model.vp.activate'), () => activation.start(i), { 'data-sh-menu-activate': '' }),
        item(t(D.views[i]?.locked ? 'model.sp.unlock' : 'model.sp.lock'), () => { if (D.views[i]) { if (D.views[i].locked) delete D.views[i].locked; else D.views[i].locked = true; sel = i; refocus = true; draw(); } }, { 'data-sh-menu-lock': '' }),
        ...(!D.views[i]?.locked ? readSheetPositions(W()).flatMap((p) => p.slots.map((_, n) => item(t('model.sp.moveto', { name: p.name, n: n + 1 }), () => spMove(i, p, n), { 'data-sh-menu-slot': p.id + ':' + (n + 1) }))) : []));
      menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + 'px'; menu.style.top = Math.max(4, Math.min(e.clientY, window.innerHeight - 90 - 28 * Math.min(8, menu.children.length))) + 'px'; menu.style.maxHeight = '60vh'; menu.style.overflowY = 'auto';
      dlg.append(menu);
      menu.querySelector('button').focus();
      menu.addEventListener('keydown', (k) => { if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); menuClose(); } });
      setTimeout(() => document.addEventListener('pointerdown', (k) => { if (!menu?.contains(k.target)) menuClose(); }, { once: true, capture: true }), 0);
    }
    function nudge(e, i) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!d) return;
      e.preventDefault();
      if (D.views[i]?.locked) { A.host.status(t('model.sp.locked'), true); return; }   // MW.298
      const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1, v = D.views[i];
      sel = i; v.x = Math.round((v.x + d[0] * k) * 100) / 100; v.y = Math.round((v.y + d[1] * k) * 100) / 100;
      refocus = true; draw();
    }
    /** 0.9 D8.16: while dragging, a view's edges and middle stick to the border and to the other views' edges within 2.5 mm (Alt = free). */
    function snapTo(i, x, y, w, h, [pw, ph], margin) {
      const tx = [margin, pw - margin, pw / 2], ty = [margin, ph - margin, ph / 2];
      for (const o of sheet.views) if (o.i !== i) { tx.push(o.box[0], o.box[2], (o.box[0] + o.box[2]) / 2); ty.push(o.box[1], o.box[3], (o.box[1] + o.box[3]) / 2); }
      const best = (edges, targets) => { let b = 0, bd = 2.5; for (const e of edges) for (const g of targets) if (Math.abs(g - e) < bd) { bd = Math.abs(g - e); b = g - e; } return b; };
      return [x + best([x - w / 2, x, x + w / 2], tx), y + best([y - h / 2, y, y + h / 2], ty)];
    }
    function drag(e, i, r, ov) {
      e.preventDefault();
      sel = i;
      for (const q of ov.querySelectorAll('rect')) q.setAttribute('aria-selected', q === r ? 'true' : 'false');
      renderSel();
      const box = ov.getBoundingClientRect(), [pw, ph] = PAPERS[D.paper];
      const kx = pw / box.width, ky = ph / box.height, sx = e.clientX, sy = e.clientY, v = D.views[i], x0 = v.x, y0 = v.y;
      const rx = Number(r.getAttribute('x')), ry = Number(r.getAttribute('y'));
      r.setPointerCapture?.(e.pointerId);
      const me = sheet.views.find((o) => o.i === i), bw = me ? me.box[2] - me.box[0] : 0, bh = me ? me.box[3] - me.box[1] : 0, mg = FM.formats.find((f) => paperKey(f) === D.paper)?.margin ?? 10;
      let moved = false;
      const move = (ev) => {
        const dx = (ev.clientX - sx) * kx, dy = (ev.clientY - sy) * ky;
        let nx = x0 + dx, ny = y0 - dy;
        if (me && !ev.altKey) [nx, ny] = snapTo(i, nx, ny, bw, bh, [pw, ph], mg);
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 3) moved = true;
        r.setAttribute('x', rx + (nx - x0)); r.setAttribute('y', ry - (ny - y0)); v.x = round1(nx); v.y = round1(ny);
      };
      const up = (ev) => {
        r.removeEventListener('pointermove', move); r.removeEventListener('pointerup', up); r.removeEventListener('pointercancel', up);
        if (moved) { dragEnd = Date.now(); refocus = true; draw(); return; }
        // MW.73: a click that did not drag leaves the view where it was (the sheet is not redrawn: a redraw would swallow the second click); two such clicks on one view in a row open it
        v.x = x0; v.y = y0; r.setAttribute('x', rx); r.setAttribute('y', ry);
        const now = Date.now();
        if (ev?.type === 'pointerup' && tap.i === i && now - tap.t < 450) { tap = { i: -1, t: 0 }; openFromSheet([i]); } else tap = { i, t: now };
      };
      r.addEventListener('pointermove', move); r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up);
    }
    function placeBlock(key, x, y) {   // MW.222: x, y = the block's top left on the sheet, mm
      const at = key === 'symbols' ? (D.symbolLegend ||= {}) : key.startsWith('mark:') ? D.marks?.[Number(key.slice(5))] : key.startsWith('calc:') ? D.calcBlocks?.[Number(key.slice(5))] : D.ownNotes?.[Number(key.slice(6))];
      if (!at) return;
      at.x = round1(x); at.y = round1(y);
      draw(); ownPick.paint(); calcPick.paint(); marks.paint();
    }
    function dragBlock(e, b, r, ov) {
      e.preventDefault();
      const box = ov.getBoundingClientRect(), [pw, ph] = PAPERS[D.paper];
      const kx = pw / box.width, ky = ph / box.height, sx = e.clientX, sy = e.clientY, rx = Number(r.getAttribute('x')), ry = Number(r.getAttribute('y'));
      r.setPointerCapture?.(e.pointerId);
      let dx = 0, dy = 0, moved = false;
      const move = (ev) => {
        dx = (ev.clientX - sx) * kx; dy = (ev.clientY - sy) * ky;
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 3) moved = true;
        if (moved) { r.setAttribute('x', rx + dx); r.setAttribute('y', ry + dy); }
      };
      const up = () => {
        r.removeEventListener('pointermove', move); r.removeEventListener('pointerup', up); r.removeEventListener('pointercancel', up);
        if (moved) placeBlock(b.key, b.box[0] + dx, b.box[3] - dy);
      };
      r.addEventListener('pointermove', move); r.addEventListener('pointerup', up); r.addEventListener('pointercancel', up);
    }
    function renderSel() {
      const v = D.views[sel];
      const missing = sheet?.missing.length ? el('span', { className: 'bc-input-err', 'data-sh-missing': '' }, t('model.sh.missing', { n: sheet.missing.length })) : null;
      if (!v) { selBar.replaceChildren(el('span', { className: 'bc-muted' }, D.views.length ? t('model.sh.pick') : t('model.sh.empty')), missing || ''); return; }
      const scale = el('select', { className: 'select-cc', 'data-sh-scale': '' }, el('option', { value: '0' }, t('model.sh.autoscale')), ...scalesFor(units).map((s) => el('option', { value: String(s.ratio) }, s.label)), el('option', { value: 'typed', hidden: true }, t('model.sh.scale.typed')));
      const std = v.ratio === 0 || scalesFor(units).some((x) => x.ratio === v.ratio);
      scale.value = std ? String(v.ratio || 0) : 'typed';
      scale.disabled = v.kind === 'schedule' || v.kind === 'view3d';
      // 0.9 D8.15: any ratio typed (1:64, 1:256, 1:2.5, 1/4" = 1'); the list beside it fills the box with the usual ones
      const me = sheet?.views.find((o) => o.i === sel);
      const typed = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-scale-typed': '', value: v.ratio ? (scalesFor(units).find((x) => x.ratio === v.ratio)?.label || '1:' + v.ratio) : '', placeholder: me?.label || t('model.sh.autoscale'), 'aria-label': t('model.sh.scale.type'), disabled: v.kind === 'schedule' || v.kind === 'view3d' });   // i18n-ignore: a scale ratio
      const bad = el('span', { className: 'bc-input-err', 'data-sh-scale-bad': '', role: 'alert' });
      scale.addEventListener('change', () => { if (scale.value === 'typed') return; v.ratio = Number(scale.value); draw(); });
      const takeTyped = () => {
        if (applying) return;   // redrawing removes the box that has the focus, and that blurs it and fires change again: once is enough
        applying = true;
        try { takeTypedNow(); } finally { applying = false; }
      };
      const takeTypedNow = () => {
        const txt = typed.value.trim();
        if (!txt || /^(fit|auto)/i.test(txt)) { v.ratio = 0; draw(); return; }
        const r = parseScale(txt);
        if (r === null) { bad.textContent = t('model.sh.scale.bad'); return; }
        v.ratio = r; draw();
      };
      typed.addEventListener('change', takeTyped);
      typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); takeTyped(); } });
      // 0.9 D8.16: an exact place for it (the middle of the drawing, from the sheet's lower left corner)
      const pos = (k) => { const i = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-pos': k, value: L(v[k]) }); i.addEventListener('change', () => { if (applying) return; applying = true; try { try { v[k] = round1(parseLen(i.value, units)); } catch (e) { /* kept */ } refocus = false; draw(); } finally { applying = false; } }); return i; };
      // MW.669: turn this placed view on this sheet only (counter-clockwise, degrees); the view itself keeps its own settings
      const turnBits = [];
      if (v.kind === 'view3d') {   // 0.14 MW.353: a 3D view has a box size instead of a scale
        for (const k of ['w', 'h']) { const i = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sh-box': k, value: L(v[k]) }); i.addEventListener('change', () => { if (applying) return; applying = true; try { try { const n = round1(parseLen(i.value, units)); if (n >= 20 && n <= 2000) v[k] = n; } catch (e) { /* kept */ } refocus = false; draw(); } finally { applying = false; } }); turnBits.push(field(t('model.sh.3d.' + k), i)); }
        // 0.16 MW.1631: the view as the rendered picture, or as line work
        const words = { draw: 'Draw as', picture: 'Picture', lines: 'Lines' }, w3 = (k) => { const s = t('model.sh.3d.' + k); return s === 'model.sh.3d.' + k ? words[k] : s; };
        const how = el('select', { className: 'select-cc', 'data-sh-draw': '' }, el('option', { value: '' }, w3('picture')), el('option', { value: 'lines' }, w3('lines')));
        how.value = v.draw === 'lines' ? 'lines' : '';
        how.addEventListener('change', () => { if (how.value) v.draw = 'lines'; else delete v.draw; refocus = false; draw(); });
        turnBits.push(field(w3('draw'), how));
      } else if (v.kind !== 'schedule') {
        const setTurn = (deg) => { const d = normDeg(deg); if (d) v.turn = d; else delete v.turn; refocus = true; draw(); };
        const tin = el('input', { type: 'text', inputmode: 'decimal', className: 'bc-input bc-num', 'data-sh-turn': '', value: String(v.turn || 0) });
        tin.addEventListener('change', () => {
          if (applying) return;
          const d = Number(tin.value.trim().replace(/°$/, '').replace(',', '.'));
          if (!tin.value.trim() || !Number.isFinite(d)) { bad.textContent = t('model.sh.turn.bad'); return; }
          applying = true; try { setTurn(d); } finally { applying = false; }
        });
        tin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tin.dispatchEvent(new Event('change')); } });
        const quarter = (k, step, ic) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-turn-step': String(step), title: t('model.sh.turn.' + k), 'aria-label': t('model.sh.turn.' + k) }, icon(ic)); b.addEventListener('click', () => setTurn((v.turn || 0) + step)); return b; };
        turnBits.push(field(t('model.sh.turn'), tin), quarter('left', 90, 'bi-arrow-counterclockwise'), quarter('right', -90, 'bi-arrow-clockwise'));
      }
      // MW.1649: the angled view's two angles are the view's own (one undo step, at once: the drawing follows)
      if (/^axon:/.test(v.ref)) {
        const id = v.ref.slice(5), rec = readElementSheets(W()).get(id);
        if (rec) for (const k of ['down', 'round']) {
          const i = el('input', { type: 'text', inputmode: 'decimal', className: 'bc-input bc-num', ['data-sh-axon-' + k]: '', value: String(rec[k]) });
          i.addEventListener('change', () => {
            if (applying) return;
            const n = Number(i.value.trim().replace(/°$/, '').replace(',', '.'));
            if (!i.value.trim() || !Number.isFinite(n)) { bad.textContent = t('model.sh.turn.bad'); return; }
            applying = true;
            try {
              const why = run(setAxonAngles(id, { [k]: n }), { label: t('model.es.axon.part'), verb: t('model.verb.changed') });
              if (why) { bad.textContent = why; return; }
              const next = A.ask('sheetInput'); if (next) { input = next; input.callouts = calloutInput(input); input.draftings = DV?.sheetInput() || []; }
              refocus = false; draw();
            } finally { applying = false; }
          });
          turnBits.push(field(t('model.es.axon.' + k), i));
        }
      }
      const rm = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-sh-remove': '' }, icon('bi-x-lg'), ' ' + t('model.sh.remove'));
      rm.addEventListener('click', () => { D.views.splice(sel, 1); sel = -1; draw(); });
      const name = viewName(v);
      const vpBits = vp.bits(v, me);   // MW.1529: viewport type, crop, Activate
      // 0.14 MW.548: the view's own phase view and Other phases pale (plans)
      const phSel = el('select', { className: 'select-cc', 'data-sh-phase': '' }, ...PHASE_VIEWS.map((m) => el('option', { value: m }, t('eg59.view.' + m)))); phSel.value = cleanPhaseView(v.phase);
      const paleBox = el('input', { type: 'checkbox', 'data-sh-pale': '' }); paleBox.checked = v.pale === true; paleBox.disabled = phSel.value === 'all';
      phSel.addEventListener('change', () => { v.phase = phSel.value === 'all' ? undefined : phSel.value; if (!v.phase) v.pale = undefined; draw(); });
      paleBox.addEventListener('change', () => { v.pale = paleBox.checked || undefined; draw(); });
      const phaseBits = ['plan', 'rcp', 'callout', 'elevation', 'section'].includes(v.kind) ? [field(t('model.ph.view'), phSel), field(t('model.ph.pale'), paleBox)] : [];
      // MW.1411: the sun this placed view keeps: the view's own, the project sun or a named one (it follows later changes of that sun)
      const suns = sunList(), sunBits = [];
      if (['plan', 'callout', 'elevation', 'section'].includes(v.kind) && (suns.length || v.sunId)) {
        const sunSel = el('select', { className: 'select-cc', 'data-sh-sun': '' }, el('option', { value: '' }, t('sun.suns.view')), el('option', { value: 'project' }, t('sun.suns.project')), ...suns.map((s) => el('option', { value: s.id }, s.name)));
        sunSel.value = v.sunId && placedSunTime(v.sunId) ? v.sunId : '';
        sunSel.addEventListener('change', () => { const at = sunSel.value ? placedSunTime(sunSel.value) : null; if (at) { v.sunId = sunSel.value; v.sun = at.date + '|' + at.minutes; } else { delete v.sunId; delete v.sun; } refocus = false; draw(); });
        sunBits.push(field(t('sun.suns.pick'), sunSel));
      }
      selBar.replaceChildren(el('strong', {}, name), field(t('model.sh.scale'), scale), field(t('model.sh.scale.type'), typed), bad, ...turnBits, ...phaseBits, ...sunBits, field(t('model.sh.pos.x'), pos('x')), field(t('model.sh.pos.y'), pos('y')), ...vpBits, rm, missing || '', el('span', { className: 'bc-muted' }, t('model.sh.pos.hint')));
    }
    const buttons = [btn('save', t('model.sh.save'), { 'data-sh-save': '' }, true), btn('pdf', t('model.sh.pdf'), { 'data-sh-pdf': '' })];
    if (have) buttons.push(btn('delete', t('model.sh.delete'), { 'data-sh-delete': '' }));
    buttons.push(btn('cancel', t('model.sh.close')));
    const dlg = dialog({ 'data-sh-dialog': '' }, have ? t('model.sh.edit') : t('model.sh.new'),
      [el('div', { className: 'bc-sh-head' }, field(t('model.sh.number'), num), field(t('model.sh.titlef'), title), field(t('res.sh.paper'), paper), field(t('sh.orient'), orient), field(t('sf.tb'), tbSel), formatsBtn, arrange, spSave, spApply, keynotesBtn, keyFileBtn, notesPick.button, ownPick.button, calcPick.button, symBtn, symOpts, symBack, ...marks.buttons, keyFile), window.bimcraftIssueMarkups?.row() || null, fieldsBox,
        el('div', { className: 'bc-sh-body' }, src, el('div', {}, stage, selBar, fitNote, legendBox, legendNote, fitRow, notesPick.panel, ownPick.panel, calcPick.panel, marks.panel)), el('p', { className: 'bc-muted' }, t('model.sh.note'))],
      buttons,
      (what, e) => {
        if (what === 'cancel' || !what) return null;
        if (what === 'pdf') {
          e.preventDefault();
          const base = String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
          A.host.download(base + ' — ' + (D.number || t('model.sh.untitled')) + '.pdf', setPdf(printSheets([sheet]), { paper: D.paper, title: base }), 'application/pdf');   // i18n-ignore: a file name
          return null;
        }
        if (what === 'delete') return run(deleteSheet(have.id), { label: D.number || D.title, verb: t('model.verb.deleted') });
        if (!D.number.trim() && !D.title.trim()) return t('model.err.sheet.name');
        const { titleBlockSpec, margin, ...keep } = D; void titleBlockSpec; void margin;
        return run(saveSheet(keep), { label: t('model.sh.what', { n: D.number || D.title }), verb: have ? t('model.verb.changed') : t('model.verb.made') });
      });
    dlg.classList.add('bc-sh-dlg');
    showLegend();
    const pm = pre?.view ? /^(plan|rcp|elevation|section|drafting|unrolled):(.+)$/.exec(pre.view) : null;
    if (pm && !have) {
      const list = pm[1] === 'drafting' ? input.draftings : pm[1] === 'plan' ? input.plans : pm[1] === 'rcp' ? input.rcps || [] : pm[1] === 'elevation' ? input.elevations : pm[1] === 'unrolled' ? input.unrolled : input.sections;
      if ((list || []).some((x) => x.ref === pm[2])) { add(pm[1], pm[2]); D.title = anyName(pre.view); title.value = D.title; }
    }
    if (pre?.views && !have) {   // MW.75: every view of a folder; the ones the sheet cannot take are named
      const skipped = [];
      for (const key of pre.views) {
        const m = /^(plan|rcp|elevation|section|callout|drafting):(.+)$/.exec(key);
        const list = m ? { plan: input.plans, rcp: input.rcps || [], elevation: input.elevations, section: input.sections, callout: input.callouts || [], drafting: input.draftings }[m[1]] : null;
        if (m && (list || []).some((x) => x.ref === m[2])) add(m[1], m[2]); else skipped.push(anyName(key) || key);
      }
      if (pre.title) { D.title = pre.title; title.value = D.title; }
      if (skipped.length) A.host.status(t('model.vf.place.skipped', { n: skipped.length, names: skipped.join(', ') }), true);
    }
    draw();
    if (pre?.flash !== undefined) { const f = stage.querySelector(`[data-sh-view="${pre.flash}"]`); if (f) { f.setAttribute('data-sh-flash', ''); f.scrollIntoView?.({ block: 'nearest' }); setTimeout(() => f.removeAttribute('data-sh-flash'), 3400); } }   // MW.73: the way back from an open view
  }
  // ------------------------------------------------------------ sheet formats and title blocks (0.9 SU.1123, sheet-formats.js)
  function openFormats(after) {
    let FM = readFormats(W());
    const u = A.units();
    const list = el('ul', { className: 'bc-sf-list', 'data-sf-list': '' });
    const draw = () => {
      FM = readFormats(W());
      const own = [...FM.formats.filter((f) => !f.builtin).map((f) => ({ ...f, kind: 'format', text: f.name + ' — ' + L(f.w) + ' × ' + L(f.h) })), ...FM.titleBlocks.filter((b) => !b.builtin).map((b) => ({ ...b, kind: 'titleblock', text: b.name + ' — ' + t('sf.place.' + b.place) + ', ' + t('sf.nfields', { n: b.fields.length }) }))];   // i18n-ignore: "w × h"
      list.replaceChildren(...(own.length ? own.map((x) => el('li', { 'data-sf-item': x.id }, el('span', {}, x.text), ...tbControls(x), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-delete': x.id, onClick: () => { const why = runIn(deleteFormat(x.id), { label: x.name, verb: t('model.verb.deleted') }); if (why) err.textContent = why; else draw(); } }, t('model.co.delete')))) : [el('li', { className: 'bc-muted' }, t('sf.none'))]));
    };
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    // MW.1029: a logo (PNG or JPEG, kept as a picture address in the title block) and revision rows for a column; a file over the limit is refused, never scaled here
    const logoKb = Math.floor((LOGO_MAX_CHARS - 30) * 3 / 4 / 1024);
    const readLogo = (f) => new Promise((ok) => {
      if (!f) { ok(null); return; }
      if (!/^image\/(png|jpeg)$/.test(f.type)) { ok({ error: t('sf.logo.kind') }); return; }
      if (f.size > LOGO_MAX_CHARS) { ok({ error: t('sf.logo.big', { kb: logoKb }) }); return; }
      const fr = new FileReader();
      fr.onerror = () => ok({ error: t('sf.logo.kind') });
      fr.onload = () => {
        const href = String(fr.result), im = new Image();
        if (href.length > LOGO_MAX_CHARS) { ok({ error: t('sf.logo.big', { kb: logoKb }) }); return; }
        im.onerror = () => ok({ error: t('sf.logo.kind') });
        im.onload = () => { const lg = cleanLogo({ image: href, w: im.naturalWidth, h: im.naturalHeight }); ok(lg.ok ? { logo: lg.value } : { error: lg.error === 'model.err.sf.logosize' ? t('sf.logo.big', { kb: logoKb }) : t('sf.logo.kind') }); };
        im.src = href;
      };
      fr.readAsDataURL(f);
    });
    const logoPreview = (logo) => (logo ? el('img', { src: logo.image, alt: t('sf.logo'), className: 'bc-sf-logo', height: 24, 'data-sf-logo-img': '' }) : null);
    const tbControls = (x) => {   // the controls of an own title block in the list: logo, remove, revision rows (a column only)
      if (x.kind !== 'titleblock' || x.place === 'svg') return [];
      const keep = (extra) => runIn(saveFormat({ kind: 'titleblock', id: x.id, name: x.name, place: x.place, size: x.size, fields: x.fields, logo: x.logo, revisions: x.revisions, ...extra }), { label: x.name, verb: t('model.verb.changed') });
      const pick = el('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true, 'data-sf-logofile': x.id });
      pick.addEventListener('change', async () => {
        const r = await readLogo(pick.files[0]); pick.value = '';
        if (!r) return;
        if (r.error) { err.textContent = r.error; return; }
        const why = keep({ logo: r.logo }); err.textContent = why || ''; if (!why) draw();
      });
      const out = [' ', logoPreview(x.logo), ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-logo': x.id, onClick: () => pick.click() }, t('sf.logo.choose')), pick];
      if (x.logo) out.push(' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-logo-remove': x.id, onClick: () => { const why = keep({ logo: null }); err.textContent = why || ''; if (!why) draw(); } }, t('sf.logo.remove')));
      if (x.place === 'right') {
        const rows = el('input', { type: 'number', min: 0, max: 10, step: 1, className: 'bc-input bc-num', value: String(x.revisions || 0), 'data-sf-revrows': x.id, 'aria-label': t('sf.revrows') });
        rows.addEventListener('change', () => { const n = Math.max(0, Math.min(10, Math.round(Number(rows.value) || 0))); const why = keep({ revisions: n }); err.textContent = why || ''; if (!why) draw(); });
        out.push(' ', el('label', {}, t('sf.revrows') + ' ', rows));
      }
      return out;
    };
    const fname = el('input', { type: 'text', className: 'bc-input', 'data-sf-fname': '', maxLength: 60, placeholder: t('sf.fname.ph') });
    const fw = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sf-fw': '', value: L(841) }), fh = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sf-fh': '', value: L(594) }), fm = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sf-fmargin': '', value: L(10) });
    const addF = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-addformat': '' }, t('sf.addformat'));
    addF.addEventListener('click', () => { const why = runIn(saveFormat({ kind: 'format', name: fname.value, w: parseLen(fw.value, u), h: parseLen(fh.value, u), margin: parseLen(fm.value, u) }), { label: fname.value.trim(), verb: t('model.verb.made') }); err.textContent = why || ''; if (!why) { fname.value = ''; draw(); } });
    const tname = el('input', { type: 'text', className: 'bc-input', 'data-sf-tname': '', maxLength: 60, placeholder: t('sf.tname.ph') });
    const tplace = el('select', { className: 'select-cc', 'data-sf-tplace': '' }, el('option', { value: 'right' }, t('sf.place.right')), el('option', { value: 'bottom' }, t('sf.place.bottom')));
    const tsize = el('input', { type: 'text', className: 'bc-input bc-num', 'data-sf-tsize': '', value: L(70) });
    const tfields = el('textarea', { className: 'bc-input', rows: 4, 'data-sf-tfields': '', placeholder: t('sf.tfields.ph') });
    const staged = { logo: null }, stagedBox = el('span', { className: 'bc-sf-staged', 'data-sf-staged': '' });
    const showStaged = () => { stagedBox.replaceChildren(...(staged.logo ? [logoPreview(staged.logo), ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-newlogo-remove': '', onClick: () => { staged.logo = null; showStaged(); } }, t('sf.logo.remove'))] : [])); };
    const newLogoFile = el('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true, 'data-sf-newlogofile': '' });
    newLogoFile.addEventListener('change', async () => { const r = await readLogo(newLogoFile.files[0]); newLogoFile.value = ''; if (!r) return; if (r.error) { err.textContent = r.error; return; } err.textContent = ''; staged.logo = r.logo; showStaged(); });
    const newLogoBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-newlogo': '', onClick: () => newLogoFile.click() }, t('sf.logo.choose'));
    const trows = el('input', { type: 'number', min: 0, max: 10, step: 1, className: 'bc-input bc-num', value: '0', 'data-sf-trevrows': '' });
    const addT = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-addtb': '' }, t('sf.addtb'));
    addT.addEventListener('click', () => {
      const fields = tfields.value.split(/\n/).map((x) => x.trim()).filter(Boolean).map((x) => ({ key: x.replace(/\*$/, ''), label: x.replace(/\*$/, ''), size: /\*$/.test(x) ? 'large' : 'normal' }));
      const why = runIn(saveFormat({ kind: 'titleblock', name: tname.value, place: tplace.value, size: parseLen(tsize.value, u), fields, ...(staged.logo ? { logo: staged.logo } : {}), ...(tplace.value === 'right' && Number(trows.value) > 0 ? { revisions: Math.round(Number(trows.value)) } : {}) }), { label: tname.value.trim(), verb: t('model.verb.made') });
      err.textContent = why || ''; if (!why) { tname.value = ''; tfields.value = ''; staged.logo = null; trows.value = '0'; showStaged(); draw(); }
    });
    // 0.9 D8.17: a title block of your own: an SVG from a drawing program (its {{words}} become the fields) or one drawn here
    const svgFile = el('input', { type: 'file', accept: '.svg,image/svg+xml', hidden: true, 'data-sf-svgfile': '' });
    svgFile.addEventListener('change', async () => {
      const f = svgFile.files[0]; if (!f) return;
      const base = f.name.replace(/\.svg$/i, '').slice(0, 60);
      const why = runIn(saveFormat({ kind: 'titleblock', name: tname.value.trim() || base, place: 'svg', svg: await f.text() }), { label: tname.value.trim() || base, verb: t('model.verb.made') });
      err.textContent = why || ''; if (!why) { tname.value = ''; draw(); A.host.status(t('sf.svg.added', { name: base })); }
      svgFile.value = '';
    });
    const importSvg = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-importsvg': '', onClick: () => svgFile.click() }, icon('bi-filetype-svg'), ' ' + t('sf.importsvg'));
    const drawTb = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-drawtb': '', onClick: () => openTitleDesigner({
      el, dialog, btn, field, t, groups: (() => { try { return [...readProjectInfo(W(), { t: (k) => t(k) }).groups, { name: t('pi.codes'), fields: [{ key: 'codes', name: t('pi.codes') }] }]; } catch (e) { return []; } })(), papers: [['a4', 297, 210], ['a3', 420, 297], ['a2', 594, 420], ['a1', 841, 594], ['a0', 1189, 841], ['letter', 279.4, 215.9], ['tabloid', 431.8, 279.4]].map(([k, w, h]) => ({ label: (/^a\d$/.test(k) ? k.toUpperCase() : t('paper.name.' + k)) + ' · ' + w + ' × ' + h + ' mm', size: [w, h] })),   // i18n-ignore: "w × h mm"
      save: (name, svg) => { const why = runIn(saveFormat({ kind: 'titleblock', name, place: 'svg', svg }), { label: String(name).trim(), verb: t('model.verb.made') }); if (!why) draw(); return why; } }) }, icon('bi-pencil-square'), ' ' + t('sf.draw'));
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-sf-file': '' });
    file.addEventListener('change', async () => {
      const f = file.files[0]; if (!f) return;
      const r = readLibrary(await f.text());
      if (!r.ok) { err.textContent = t('sf.badfile', { why: r.error }); return; }
      const why = runIn(importLibrary(r), { label: t('sf.manage'), verb: t('model.verb.added') });
      err.textContent = why || ''; if (!why) { draw(); A.host.status(t('sf.imported', { n: r.formats.length + r.titleBlocks.length })); }
    });
    const imp = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-import': '', onClick: () => file.click() }, t('sf.import'));
    const exp = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sf-export': '', onClick: () => A.host.download(t('sf.filename') + '.json', libraryText(readFormats(W())), 'application/json') }, t('sf.export'));
    const dlg = dialog({ 'data-sf-dialog': '' }, t('sf.manage.title'),
      [el('p', { className: 'bc-muted' }, t('sf.lede')), el('h3', { className: 'bc-pv-h' }, t('sf.own')), list,
        el('h3', { className: 'bc-pv-h' }, t('sf.newformat')), el('div', { className: 'bc-sh-head' }, field(t('sf.name'), fname), field(t('sf.w'), fw), field(t('sf.h'), fh), field(t('sf.margin'), fm), addF),
        el('h3', { className: 'bc-pv-h' }, t('sf.newtb')), el('div', { className: 'bc-sh-head' }, field(t('sf.name'), tname), field(t('sf.place'), tplace), field(t('sf.size'), tsize)), field(t('sf.fields'), tfields), el('p', { className: 'bc-lib-actions' }, el('strong', {}, t('sf.logo') + ': '), newLogoBtn, newLogoFile, stagedBox, ' ', el('label', {}, t('sf.revrows') + ' ', trows)), el('p', {}, addT), el('p', { className: 'bc-lib-actions' }, drawTb, importSvg, svgFile), el('p', { className: 'bc-muted' }, t('sf.svg.hint')),
        el('p', { className: 'bc-lib-actions' }, imp, exp, file), err],
      [btn('cancel', t('model.sh.close'), { 'data-sf-close': '' }, true)], () => null);
    dlg.addEventListener('close', () => after?.());
    draw();
  }
  const round1 = (v) => Math.round(v * 10) / 10;
  /** 0.6 DC.117 (c): what a sheet can show of each callout (one whose parent is gone is not offered: it is missing). */
  /** MW.1507: what Make in Sheet sets needs beyond rsu-sheets.js's input (registered as A.ask('sheetExtras')). */
  function sheetExtras(input) {
    read();
    input.callouts = calloutInput(input); input.viewportTypes = readViewportTypes(W()); input.draftings = DV?.sheetInput() || [];
    return input;
  }
  function calloutInput(input = null) {
    const proj = input?.projCallouts || [];   // MW.1486: callouts of sections and elevations come drawn (rsu-sheets.js)
    return [...proj, ...[...R.callouts, ...R.copies.filter((c) => !projectedKind(c.base))].map((c) => {
      const r = rootOf(c.id), lv = r ? levelByGuid(r.level) : null;
      return lv ? { ref: c.id, level: lv.guid, title: c.name, dependent: c.mode === 'dependent', sunScene(at) { return r.kind === 'rcp' ? this.scene : { ...this.scene, sunShadow: A.sunShadowAt(lv.id, { when: at }, c.id) }; }, get scene() { return this._scene || (this._scene = Object.assign(A.sceneFor(lv.id, r.kind, c.id), { lookKey: c.mode === 'linked' || c.mode === 'dependent' ? annotationKey(R.copies, c.id) : 'callout:' + c.id })); } } : null;   // MW.63: the look the view shows
    }).filter(Boolean)];
  }

  // --------------------------------------------------------------------------- the crop tool (0.6 DC.117): two corners
  function startCrop(levelGuid, kind = 'plan', copyId = null) {
    const lv = levelByGuid(levelGuid);
    if (!lv) return;
    if (!A.S.on) modelUi.show(true);
    if (copyId) { if (A.S.callout !== copyId) openCallout(copyId); }
    else if (A.S.level !== lv.id || A.S.kind !== kind || A.S.callout) A.showKind(lv.id, kind);
    R.crop = { level: levelGuid, kind, a: null, at: null, copy: copyId };
    A.setTool('crop');
  }
  function cropClick(p) {
    const c = R.crop;
    if (!c) return;
    if (!c.a) { c.a = p.slice(); return; }
    const T = activeTurn(), rect = storedCrop(pageRect(c.a, p, T), T);   // MW.246
    if (rect[2] - rect[0] < 100 || rect[3] - rect[1] < 100) { A.host.status(t('model.err.vr.crop'), true); return; }
    const lv = levelByGuid(c.level);
    R.crop = null;
    A.setTool('select');
    if (c.copy) { const why = runIn(saveCopy(c.copy, { range: { crop: rect } }), { label: copyOf(c.copy)?.name || '', verb: t('model.verb.changed') }); if (why) A.host.status(why, true); return; }
    const why = run(setPlanView(c.level, { crop: rect }, c.kind), { label: t('model.pv.crop.what', { level: lv?.name || '' }), verb: t('model.verb.changed') });
    if (why) A.host.status(why, true);
  }
  function cropOverlay(o) {
    const c = R.crop;
    if (!c || A.S.tool !== 'crop' || !c.a || !c.at) return;
    const T = activeTurn(), box = pageRect(c.a, c.at, T), [p0, p1, p2, p3] = rectCorners(box, T);
    o.dashed.push([...p0, ...p1], [...p1, ...p2], [...p2, ...p3], [...p3, ...p0]);
    o.hud = { p: c.at, text: L(box[2] - box[0]) + ' × ' + L(box[3] - box[1]) };   // i18n-ignore: width × height
  }

  // ------------------------------------------------------------------------- the underlay (0.6 DC.117): another level
  /** Another level's walls, cut elements and door / window symbols as plain segments in this level's plan. Cached per model
   *  snapshot; never nested (an underlay's own underlay is not drawn). */
  function underlaySegs(fromId, toId) {
    const key = fromId + '>' + toId;
    if (R.under?.data === A.S.data && R.under.key === key) return R.under.segs;
    const Mf = A.storeyMatrix(fromId), Mt = A.storeyMatrix(toId);
    if (!Mf || !Mt) return null;
    R.under = { data: A.S.data, key, segs: null, busy: true };
    let sc;
    try { sc = A.sceneFor(fromId); } finally { R.under.busy = false; }
    R.under.segs = underlaySegments(sc, mul4(inv4(Mt), Mf));
    return R.under.segs;
  }
  function addUnderlay(scene) {
    if (R.under?.busy) return;   // drawing an underlay's own level: no underlay of its own
    const r = rangeOf(A.S.level, A.S.kind), lv = r?.underlay ? levelByGuid(r.underlay) : null;
    if (!lv || lv.id === A.S.level) return;
    const segs = underlaySegs(lv.id, A.S.level);
    if (segs?.length) scene.underlay = { segs, level: lv.guid };
  }

  // ------------------------------------------------------------------ a ceiling plan's ceilings (0.6 DC.117): grid + height
  function addCeilings(scene) {
    if (scene.kind !== 'rcp') return;
    const k = A.kb(), level = A.S.level;
    const cs = (A.S.data?.derived?.ceilings || []).filter((c) => c.storey === level);
    if (!cs.length) return;
    let loops = null;
    try { loops = A.loopsOf(level); } catch (e) { return; }
    for (const c of cs) {
      const lp = ceilingLoop(c, loops);
      if (!lp) continue;
      // 0.12 FX.612: the suspended grid (size preset or custom, picked origin, angle) and a diagonal through each cut panel
      if (c.ceilingKind === 'stretch') {   // MW.55: a stretch ceiling has no panel grid: its welded seams are drawn dashed
        const y = stretchLayout(lp.poly, lp.holes || [], stretchSpecOf(c)), dashed = [];
        if (y) for (let i = 0; i + 3 < y.seams.length; i += 4) dashed.push([y.seams[i], y.seams[i + 1], y.seams[i + 2], y.seams[i + 3]]);
        scene.symbols.push({ key: k + c.id, thin: [], lines: [], dashed, poly: lp.poly });
        scene.rooms.push({ key: k + c.id, at: labelPoint(lp.poly), label: [t('model.rcp.tag', { h: unitFmt(c.ownUnits, A.units(), L)(c.height) })] });
        continue;
      }
      const pn = ceilingPanels(lp.poly, lp.holes || [], gridSpecOf(c));
      const thin = [];
      for (const g of [pn.lines, pn.cuts]) for (let i = 0; i + 3 < g.length; i += 4) thin.push([g[i], g[i + 1], g[i + 2], g[i + 3]]);
      if (thin.length) scene.symbols.push({ key: k + c.id, thin, poly: lp.poly });
      scene.rooms.push({ key: k + c.id, at: labelPoint(lp.poly), label: [t('model.rcp.tag', { h: unitFmt(c.ownUnits, A.units(), L)(c.height) })] });
    }
  }

  // ------------------------------------------------------------------ MW.108: the beams of a beam-and-block floor, thin, with an arrow along the beams (the way they span)
  let bbMemo = null;
  function addBeams(scene) {
    if (scene.kind === 'rcp') return;
    const k = A.kb(), level = A.S.level, ed = A.ed(), snap = A.S.data;
    if (!ed || !snap) return;
    if (!bbMemo || bbMemo.snap !== snap || bbMemo.level !== level) {
      const list = [];
      try {
        const loops = A.loopsOf(level);
        for (const f of (snap.derived?.floors || []).filter((x) => x.storey === level && x.frame?.construction === 'beamblock')) { const lp = loopAt(f.mode === 'building' ? loops.outlines : loops.rooms, f.seed); if (lp) list.push({ id: f.id, poly: lp.poly, holes: lp.holes || [], frame: f.frame }); }
        for (const f of readDrawnFloors(new ModelWriter(ed.W, ed.api, ed.mid), level).filter((x) => x.frame?.construction === 'beamblock')) list.push({ id: f.id, poly: f.points, holes: f.openings.map((o) => o.points), frame: f.frame });
      } catch (e) { /* no floors read: nothing drawn */ }
      bbMemo = { snap, level, list };
    }
    for (const f of bbMemo.list) {
      const L = bbLayout(f.poly, f.holes, f.frame);
      if (L.error || !L.beams.length) continue;
      const thin = L.beams.map((b) => [b.a[0], b.a[1], b.b[0], b.b[1]]);
      const big = L.beams.reduce((m, b) => (b.length > m.length ? b : m), L.beams[0]);
      const dx = big.b[0] - big.a[0], dy = big.b[1] - big.a[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, mx = (big.a[0] + big.b[0]) / 2, my = (big.a[1] + big.b[1]) / 2, h = Math.min(300, d / 6);
      const a0 = [mx - ux * h, my - uy * h], a1 = [mx + ux * h, my + uy * h];   // the span arrow: a line along a beam with a head at one end
      const lines = [[a0[0], a0[1], a1[0], a1[1]], [a1[0], a1[1], a1[0] - ux * h * 0.4 - uy * h * 0.25, a1[1] - uy * h * 0.4 + ux * h * 0.25], [a1[0], a1[1], a1[0] - ux * h * 0.4 + uy * h * 0.25, a1[1] - uy * h * 0.4 - ux * h * 0.25]];
      scene.symbols.push({ key: k + f.id, thin, lines, poly: f.poly, beamblock: true });
    }
  }

  let elementSpec = null;
  A = modelUi.extend({
    composeOwnSheets,   // MW.269
    sheetExtras,   // MW.1507
    openSheetById: (id) => { read(); openSheet(id); },   // MW.1649: the sheet just made for the selection
    elementSheetSpec: (guids) => elementSpec?.(guids) || null,   // MW.1649: the assistant tool sheet_for_elements
    sheetFacts,   // MW.1292: for the sheet tools (agents.js, addons-wire.js)
    dependentPlans: () => calloutInput().filter((c) => c && c.dependent),   // MW.656: the set's DWG / DXF carries them too
    tools: ['crop', 'callout', 'turnline'],
    hint: (name) => (name === 'turnline' ? 'model.hint.turnline' : name === 'crop' ? (R.crop?.a ? 'model.hint.crop2' : 'model.hint.crop') : name === 'callout' ? (R.co?.a ? 'model.hint.callout2' : 'model.hint.callout') : null),
    typed: () => false,
    move(p) { if (R.crop) R.crop.at = p.slice(); if (R.co) R.co.at = p.slice(); if (R.square) R.square.hover = p.slice(); },
    click(p) {
      if (A.S.tool === 'crop') { cropClick(p); if (R.crop?.a && A.root.querySelector('[data-model-hint]')) A.root.querySelector('[data-model-hint]').textContent = t('model.hint.crop2'); }
      if (A.S.tool === 'callout') calloutClick(p);
      if (A.S.tool === 'turnline') squareClick(p);
    },
    overlay: (o) => { cropOverlay(o); calloutOverlay(o); squareOverlay(o); },
    escape() { if (A.S.tool !== 'crop' && A.S.tool !== 'callout' && A.S.tool !== 'turnline') return false; R.crop = null; R.co = null; R.square = null; A.setTool('select'); return true; },
    toolChanged(name) { if (name !== 'turnline') R.square = null; if (name !== 'crop') R.crop = null; if (name !== 'callout') R.co = null; else if (!R.co) R.co = { edit: null, a: null, at: null }; const m = A.root.querySelector('[data-annot-tools]'); if (m?.open && name === 'callout') m.open = false; },
    scene: (scene) => { addUnderlay(scene); addCeilings(scene); addBeams(scene); addCallouts(scene); SB?.decorate(scene); },
    draftingName: () => DV?.shown()?.name || null,   // MW.236: the print's title and file name
    sheetRefParts: (key) => sheetRefOf(R.sheets, key),   // MW.698: a section head's {Sheet} and {View}
    sheetRefText: (key) => sheetRef(key),   // MW.669: rsu-sheets.js (section heads, markers) and elev-edit-ui.js (the four sides) ask
    viewRange: (levelId, kind, callout) => rangeOf(levelId, kind, callout),
    openViewInfo: () => {   // MW.684: view_active (agents.js): the key and name of the view shown; an elevation or section with its own scale, crop and detail
      const ev = A.ask('elevationKey');
      if (!ev) { const key = A.S.on ? viewKey() : null; return key ? { key, name: anyName(key) } : null; }
      let settings = {}; try { settings = readProjectedView(W(), ev); } catch (e) { /* none of its own */ }
      return { key: ev, name: anyName(ev), settings, kind: elevationViews().find((v) => v.key === ev)?.kind };
    },
    selectClick: (p) => tagClick(p),
    viewTitle: () => { const d = DV?.shown(); if (d) return d.name; const c = A.S.callout ? R.callouts.find((x) => x.id === A.S.callout) || copyOf(A.S.callout) : null; return c ? t('model.co.print', { name: c.name }) : null; },
    refresh() { SB?.read(); read(); render(); renderChip(); DV?.sync(); renderOnSheet(); VT?.refresh(); },
  });
  SB = A.ask('scopeViews', { R, field, dialog, btn, runIn, anyName, viewName, rootOf, levelByGuid, rangeOf });   // MW.656 (scope-boxes-ui.js, mounted before this)
  VT = mountViewTiles(modelUi, { A, R, el, field, dialog, btn, runIn, t, W, openSheet, composeOwnSheets, elevationViews, read });   // MW.643
  DV = mountDraftingViews(modelUi, { A, R, el, icon, field, dialog, btn, runIn, t, rerender: () => render() });   // MW.236
  mountDrafting(modelUi, { viewKey, viewName, copyToDrafting: () => DV.copyToDrafting() });   // 0.6 DC.117 (d)
  const esUi = mountElementSheetUi(A, { el, t, fmt: L, labelPapers,   // MW.1649: Sheet for the selection
    papers: () => Object.keys(PAPERS).filter((k) => !k.startsWith('fmt:') && !isPortrait(k)).map((k) => [k, /^a\d$/.test(k) ? k.toUpperCase() : t('res.sh.paper.' + k)]),
    blocks: () => { let list = []; try { list = readFormats(W()).titleBlocks; } catch (e) { /* the built-ins */ } return (list.length ? list : [{ id: 'strip', builtin: true }]).map((b) => ({ id: b.id, name: b.builtin ? t('sf.tb.' + b.id) : b.name })); } });
  elementSpec = esUi.toolSpec;
  A.root.addEventListener('pointermove', tagTip);   // MW.1269
  A.root.addEventListener('bc-elev-view', () => { render(); renderOnSheet(); });   // FX.612: an elevation opened or closed in the plan pane: the open row shows as current
  /** F28-A: the bottom bar and Properties share the authoritative effective settings and transaction. */
  function workspaceSettings(levelId = A.S.level) {
    const lv = levelOf(levelId);
    if (!lv) return null;
    const v = R.views.get(lv.id);
    return { ...effectiveView(v || null, R.templates, lv.height || 3000, 'plan'), detail: v?.detail || 'coarse', ...rangeOf(lv.id) };
  }
  function setWorkspaceSettings(patch) {
    const lv = levelOf(A.S.level), current = workspaceSettings();
    if (!lv || !A.S.on || A.S.kind !== 'plan' || A.S.callout) return t('model.needs.ifc');
    if (current?.template) return t('model.pv.tpl.note', { name: current.template });
    if (patch.detail !== undefined && !PLAN_DETAILS.includes(patch.detail)) return t('model.err.vr.order');
    if (patch.scale !== undefined && (!Number.isFinite(patch.scale) || patch.scale < 0 || patch.scale > 10000)) return t('model.err.vr.order');
    const ch = {};
    if (patch.detail !== undefined) ch.detail = patch.detail;
    if (patch.scale !== undefined) ch.scale = patch.scale;
    return run(setPlanView(lv.guid, ch), { label: t('model.pv.what', { level: lv.name }), verb: t('model.verb.changed') });
  }
  /** 0.13 BV.2: the elevations and sections as view tabs: [{ key, name, kind }] (the four sides, the elevation markers placed, then the sections). */
  function elevationViews() {
    const out = ['north', 'east', 'south', 'west'].map((s) => ({ key: 'elevation:' + s, name: t('res.sh.elev.' + s), kind: 'elevation' }));
    let secs = [];
    try { const w = W(); secs = w ? readSectionLines(w) : []; } catch (e) { secs = []; }
    for (const s of secs.filter((x) => x.kind === 'elevation')) out.push({ key: 'section:' + s.guid, name: sectionTitle(s), kind: 'elevation' });
    for (const s of secs.filter((x) => x.kind !== 'elevation')) out.push({ key: 'section:' + s.guid, name: sectionTitle(s), kind: 'section' });
    return out;
  }
  const api = { askDelete, drafting: DV, copyToDrafting: () => DV.copyToDrafting(), elevationViews, openRange, openProjected, openTemplate, open3dSettings: (name) => KT().open3d(name), openSheet, render, rangeOf, startCrop, startCallout, openCallout, editCallout, viewKey, backToParent, workspaceSettings, setWorkspaceSettings,
    askDuplicate, editCopy, openCopy, copies: () => R.copies, anyName, openFormats,   // 0.9 D8.12-A
    openPlacedView: (sheetId, placedId) => { read(); const s = R.sheets.find((x) => x.id === sheetId); return s ? openPlaced(s, [placedId]) : 0; } };   // MW.1790: a finding's "Go to"
  // MW.1486: deleting a section that has callouts asks first, as deleting a callout with callouts inside it does
  setPlanGroups({ id: 'bc-section-callouts', groups: () => [], preview: () => ({}), move: async () => ({ message: '' }),
    guardDelete(guids) {
      const w = W(); if (!w) return null;
      const all = readCallouts(w), keys = new Set(guids.map((g) => 'section:' + g)), top = all.filter((c) => keys.has(c.parent));
      if (!top.length) return null;
      const n = new Set(top.flatMap((c) => [c.id, ...calloutsInside(all, c.id)])).size;
      return { title: t('model.co.del.section'), lines: [t('model.co.del.sectionn', { n })], yes: t('model.co.del.sectionyes') };
    } });
  if (typeof window !== 'undefined') window.bimcraftViews = { state: R, api };   // for tests
  return api;
}

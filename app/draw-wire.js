/* SPDX-License-Identifier: Apache-2.0 */
/**
 * draw-wire.js: bimcraft.js's 0 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountDrawWire(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { readViews } from './views-bim.js';   // MW.1621
import { mountModel } from './model-ui.js';
import { toViewer, fromViewer } from './ifc-place.js';
import { mountRes } from './res-ui.js';
import { mountTrim } from './model-trim-ui.js';
import { mountWallFinishes } from './finishes/finishes-ui.js';
import { mountSweeps } from './sweeps-ui.js';   // 0.14 MW.374: profiles and swept trims
import { mountWallTools } from './wall-tools-ui.js';
import { mountWallShape } from './wall-shape-ui.js';
import { mountReplace } from './replace-ui.js';   // FX.1326
import { mountOpeningChange } from './wall-opening-ui.js';   // MW.266
import { mountWallAdopt } from './wall-adopt-ui.js';   // MW.767
import { mountViewDisplay } from './view-display-ui.js';   // MW.486
import { mountStairSketch } from './stair-sketch-ui.js';
import { mountPhasePlan } from './phases-ui.js';
import { mountPicture } from './picture-ui.js';
import { mountTraceRef } from './trace-ref-ui.js';
import { mountModify } from './modify-ui.js';
import { mountPlanGroups } from './plan-group-ui.js';   // 0.12 DOME.18
import { mountSymbols } from './symbols-ui.js';
import { mountScopeBoxes } from './scope-boxes-ui.js';   // MW.656
import { mountPlanRegions } from './plan-regions-ui.js';   // MW.685
import { mountGrids } from './model-grids-ui.js';
import { mountStructure } from './struct-ui.js';   // 0.12 FX.478 / FX.479: Build › Beam, Footing
import { mountPlanMeasure } from './model-measure-ui.js';
import { mountRollover } from './rollover-bim.js';
import { mountFloors } from './model-floors-ui.js';
import { mountFloorFrame } from './floor-frame-ui.js';
import { mountCeilings } from './ceiling-ui.js';
import { mountHatch } from './hatch-ui.js';
import { mountPanelFocus } from './panel-focus.js';
import { t } from './i18n.js';
import { mountSite } from './model-site-ui.js';
import { mountSiteMap } from './site-map-ui.js';
import { mountSiteConstraints } from './model-site-constraints-ui.js';
import { mountSiteMass } from './model-site-mass-ui.js';
import { mountMep } from './mep-ui.js';
import { mountHvac } from './mep/hvac-ui.js';
import { mountWallAssemblies } from './wall-assemblies-ui.js';
import { mountElementTypes } from './element-types-ui.js';
import { mountAssetSymbols } from './asset-symbol-ui.js';
import { bimcraftSymbolSets } from './symbols-ui.js';
import { mountQuantities } from './quantities-ui.js';
import { mountWorkPlane } from './workplane-ui.js';
import { mountCurtain } from './curtain-ui.js';
import { mountFinishPlan } from './finishes-plan.js';   // 0.14 MW.220: brick and diagonal floors on the plan
import { mountWallDimensions } from './wall-dimensions-ui.js';
import { mountTempDims } from './tempdims-ui.js';   // 0.12.2 FX.729 / FX.732 (tempdims-ui.js): click a figure on the plan, type the length
import { mountTempDimViews } from './tempdims-views-ui.js';   // 0.14 MW.276
import { mountSnapSettings } from './snap-settings-ui.js';   // 0.12.2 FX.718: Settings › Snapping, the plan bar's SNAP / ORTHO / OBJ
import { mountSnapFeats } from './snap-feats-ui.js';   // 0.12.2 FX.718: the one snap list's element points
import { mountPlanAnnos } from './plan-annos-ui.js';   // 0.12.2 FX.717
import { mountFamilies } from './family-ui.js';
import { mountStandardsFile } from './standards-file-ui.js';   // MW.697
import { mountAnnoScale } from './anno-scale-ui.js';
import { mountViewsBim } from './views-ui.js';
import { mountAnnoOnly } from './anno-only-ui.js';
import { mountStructureView } from './structure-view-ui.js';   // MW.314
import { mountSunShadows } from './sun-shadows-ui.js';   // MW.320
import { mountReportAs } from './report-as.js';
import { mountClassify } from './classify-ui.js';
import { mountVerify } from './verify-ui.js';
import { mountSiteProgress } from './site-progress-ui.js';   // 0.14 MW.510
import { mountWorkStatus } from './work-status-ui.js';   // MW.1665
import { mountPurchase } from './purchase-ui.js';   // 0.12 SU.1813: Properties › Purchase, Schedules › Purchase list
import { mountLod } from './lod/lod-ui.js';
import { mountAudit } from './audit-ui.js';
import { mountDashboard } from './model-dashboard-ui.js';   // MW.576
import { mountScheduleLayouts } from './schedule-layouts-ui.js';
import { mountPack } from './pack-ui.js';
import { mountTypeValues } from './type-values-ui.js';   // MW.809
import { mountTypePacks } from './type-pack-ui.js';
import { mountLibraryKinds } from './library-kinds-bim.js';
import { el } from './ui-util.js';
import { mountElevEdit } from './elev-edit-ui.js';
import { mountElevSymbols } from './anno-symbols-ui.js';   // MW.748: annotation symbols in elevations and sections
import { mountElevMarks } from './elev-marks-ui.js';   // MW.712: marks in elevations and sections
import { mountView3dMarks } from './view3d-marks-ui.js';   // MW.1398: marks in saved 3D views
import { mountElevDraft } from './elev-draft-ui.js';   // MW.689: drafting lines, hatch and masks in elevations and sections
import { mountElevSurface } from './elev-surface-ui.js';   // MW.706: align a material's surface pattern on a face in an elevation or a section
import { mountElevKinds } from './elev-edit-kinds-ui.js';   // 0.14 MW.515: floors, roofs, beams, columns and stairs picked in elevations and sections
import { mountMarkerNames } from './marker-name-ui.js';   // 0.14 MW.488
import { mountWallShapeViews } from './wall-shape-view-ui.js';
import { mountUnrolled } from './unrolled-ui.js';   // MW.762
import { mountViewCallouts } from './view-callouts-ui.js';   // MW.1486: callouts in elevations and sections
import { mountElevCrop } from './elev-crop-ui.js';   // MW.1043: the crop frame of an open elevation or section
import { mountElevFinish } from './elev-finish-ui.js';   // 0.13 BK.26 / BK.28 (bim-13): finish zones picked and the tile set-out drawn on an elevation's face
import { mountSpaces } from './spaces-ui.js';
import { mountWallHost } from './wall-host-ui.js';   // MW.1653
import { mountRoomDraw } from './room-draw-ui.js';
import { mountGuides } from './guides-ui.js';
import { mountGuideViews } from './guides-views-ui.js';   // 0.14 MW.331 (sections, elevations)   // 0.14 MW.331
import { mountPens } from './pens-ui.js';
import { mountViewFilters } from './view-filters-ui.js';   // MW.876: rules that colour or hide elements per view
import { mountViewLooks } from './view-looks-ui.js';   // MW.63: the look each view shows, kept in the model
import { mountComforts } from './comforts-ui.js';
import { mountSunshade } from './sunshade-ui.js';   // 0.13 MW.113: a sunshade on a window
import { mountOpeningStyles } from './opening-styles-ui.js';   // 0.14 MW.563: named door and window styles
import { mountOpeningKinds } from './opening-kinds-ui.js';   // 0.14 MW.221: more door and window kinds, roof windows
import { mountProjecting } from './projecting-window-ui.js';   // 0.14 MW.153: a window standing out from its wall
import { mountNiche } from './niche-ui.js';   // MW.46: the Niche tool
import { mountHardwareSets } from './hardware-sets-ui.js';   // MW.756: door hardware sets
import { mountCutters } from './cutters-ui.js';   // MW.375: the Cutting solid tool
import { mountSolids } from './solids-ui.js';   // MW.1658: free solids
import { mountClashFix } from './clashfix-bim.js';
import { newGuid } from './bcf.js';
import { installAgents } from './agents.js';
import { mountBimShell } from './shell-mount.js';
import { mountSuggestGhosts } from './suggest-ghosts.js';   // MW.778
import { ids as idsOfType } from './ifc-util.js';
import { mountTrace } from './model-trace-ui.js';
import { mountLinks } from './links-ui.js';
import { mountPanels } from './panels-ui.js';
import { mountSiteContext } from './site-ctx-ui.js';
import { mountSiteRoads } from './site-roads-ui.js';   // 0.14 MW.585: the site file's streets and paths as context
import { mountScanProgress } from './scan-progress-ui.js';
import { statusAt, dayText } from './ifc-4d.js';
import { mountCloudSlice } from './cloud-slice-ui.js';
import { mountEvidence } from './scan-evidence-ui.js';   // MW.591

export function mountDrawWire(ctx) {
  const { ST, ui, emitViewMode, status, rebuild, download, coordMatrix, renderChanges, saveIfc, afterEdit, applySection, toWorld, toLocal, cur, entryOf, addModel, removeModel, placementOf, renderModels, scanProgElementKeys, makeUsd, renderHooks, fileHost, afterPick, index, colorOff, treeView, showProps, spacesIndex, fdView, runClash, models, nameOfKey, authorOf, renderIssues, guidOf, clearProps, showMany, readDrawingModel, root, redo, unsavedIn } = ctx;

  // ---- Draw (0.5 part 3, track BM; model-ui.js): the plan view of a level and the building tools ----
  ST.modelUi = mountModel({
    root,
    viewModeChanged: emitViewMode,
    editor: () => (ST.mode === 'ifc' ? ST.editor : null),
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    ifc: () => ST.ifc,
    viewer: () => ST.viewer,
    rebuild,
    select: (keys) => {
      if (!ST.viewer) return;
      ST.viewer.select(keys.length ? keys : null);
      afterPick();
      if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps();
    },
    status: (text, isError) => status(text, isError),
    afterEdit: renderChanges,
    download,   // schedules' CSV, the plan's PDF
    fileName: () => ST.ifcName,
    coords: () => ST.coordsUi,   // 0.6 DF.15: the plan's readout and markers
    // 0.8 BIM-FAM-MORE (family-ui.js): a family's hotspots as grips in the 3D view. list = [{ p: [x, y, z] model mm, kind }] | null; h = { start(i, e), move(i, ray { o, d: model mm }, e), end(i, e) }.
    // false while the section box owns the grips.
    grips3d: (list, h) => {
      if (!ST.viewer) return false;
      if (!list || !list.length) { if (ST.hot3d) { ST.hot3d = null; ST.viewer.setGrips(null); } return true; }
      if (ST.cut && ST.cut.axis === 'box') return false;
      const C = coordMatrix(), rel = (mm) => ST.viewer.relPoint(toWorld(toViewer(C, mm)));
      const mmOf = (r) => fromViewer(C, toLocal(ST.viewer.ifcPoint(r).toArray()));
      ST.hot3d = { on: (phase, i, e) => {
        const r = ST.viewer.rayIfc(e.clientX, e.clientY), o = mmOf(r.o), q = mmOf([r.o[0] + r.d[0], r.o[1] + r.d[1], r.o[2] + r.d[2]]);
        h[phase === 'start' ? 'start' : phase === 'end' ? 'end' : 'move'](i, { o, d: [q[0] - o[0], q[1] - o[1], q[2] - o[2]] }, e);
      } };
      ST.viewer.setGrips(list.map((g) => ({ p: rel(g.p), kind: g.kind || 'corner' })), -1);
      return true;
    },
    // 0.8 D8.3 (modify-ui.js): pointer points inside the 3D view — h = { move(mm|null, e), click(mm, e) } on the plane at a level's height (model mm, plan coordinates); null stops. false while an item is being placed.
    pointer3d: (elevMm, h) => {
      if (!ST.viewer) return false;
      if (!h) { if (ST.viewer.placing && ST.viewer.placing.ownerTag === 'pointer3d') ST.viewer.placing = null; return true; }
      if (ST.placing || (ST.viewer.placing && ST.viewer.placing.ownerTag !== 'pointer3d')) return false;
      ST.viewer.placeY = toWorld(toViewer(coordMatrix(), [0, 0, elevMm]))[1];
      const mm = (pt) => (pt ? fromViewer(coordMatrix(), toLocal([pt.x, pt.y, pt.z])).slice(0, 2) : null);
      ST.viewer.placing = { ownerTag: 'pointer3d', move: (pt, e) => h.move(mm(pt), e), click: (pt, e) => h.click(mm(pt), e), refuse: (why, e) => h.refuse?.(why, e) };
      return true;
    },
    // FX.1078 (mep/pipes-3d-ui.js): the 3D view for the pipe tool. ray(e) → { o, d } in model mm (x, y, z up, z absolute); project([x, y, z] model mm) → page { x, y } | null;
    // draw({ lines, dashed: [[x, y, z, x, y, z]…], marks: [[x, y, z, half]…] } model mm) draws on the view, null clears. null while there is no 3D view.
    view3d: () => {
      const v = ST.viewer;
      if (!v || typeof v.sceneRay !== 'function') return null;
      const C = coordMatrix(), w = (p) => toWorld(toViewer(C, p)), mm = (s) => fromViewer(C, toLocal(s));
      return {
        // MW.1657: a corner, edge or face under the pointer: { p: model mm, snap, key } | null
        measure: (e) => { const h = v.measureAt?.(e.clientX, e.clientY); return h && h.point ? { p: mm(h.point), snap: h.snap, key: h.key } : null; },
        ray: (e) => { const r = v.sceneRay(e.clientX, e.clientY), o = mm(r.o), q = mm([r.o[0] + r.d[0], r.o[1] + r.d[1], r.o[2] + r.d[2]]); return { o, d: [q[0] - o[0], q[1] - o[1], q[2] - o[2]] }; },
        project: (p) => v.project(w(p)),
        world: w, scene: v.scene, render: () => v.render(), canvas: v.canvas,   // MW.626: the brush's live ground is a mesh of its own in this scene
        // faint boxes for the space around a panel: [{ c: 8 corners in model mm, color }] (bottom 0-3, top 4-7); null removes them
        boxes: (list) => v.setSpaceBoxes?.((list || []).map((b) => ({ color: b.color, c: b.c.map(w) }))),
        draw: (o) => {
          if (!o) { v.setPlanOverlay(null); return true; }
          const seg = (s) => [...w(s.slice(0, 3)), ...w(s.slice(3, 6))];
          v.setPlanOverlay({ lines: (o.lines || []).map(seg), dashed: (o.dashed || []).map(seg), marks: (o.marks || []).map(([x, y, z, k]) => { const a = w([x, y, z]), b = w([x + k, y, z]); return [...a, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])]; }) });
          return true;
        },
      };
    },
    // MW.481 (modify-ui.js): what a Modify command draws on the pick plane in 3D. o = { lines, dashed: [[x1, y1, x2, y2]…], marks: [[x, y, half]…] } in plan mm at the level's height, or null to clear.
    overlay3d: (elevMm, o) => {
      if (!ST.viewer) return false;
      if (!o) { ST.viewer.setPlanOverlay(null); return true; }
      const C = coordMatrix(), w = (x, y) => toWorld(toViewer(C, [x, y, elevMm])), seg = ([a, b, c, d]) => [...w(a, b), ...w(c, d)];
      // MW.819: lines3 = pieces at their own heights, axis = { seg: [x1, y1, z1, x2, y2, z2], color } the held axis (model mm, z absolute)
      const seg3 = (s) => [...toWorld(toViewer(C, s.slice(0, 3))), ...toWorld(toViewer(C, s.slice(3, 6)))];
      ST.viewer.setPlanOverlay({ lines: [...(o.lines || []).map(seg), ...(o.lines3 || []).map(seg3)], dashed: (o.dashed || []).map(seg), axis: o.axis ? { seg: seg3(o.axis.seg), color: o.axis.color } : null, marks: (o.marks || []).map(([x, y, k]) => { const a = w(x, y), b = w(x + k, y); return [...a, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])]; }) });
      return true;
    },
  });
  if (ST.modelUi) mountRes(ST.modelUi);   // 0.5 part 4, track RC (res-ui.js): the residential tools join the plan's tools
  if (ST.modelUi) mountTrim(ST.modelUi);   // 0.6 DF.17 (model-trim-ui.js): trim, extend and corner walls
  if (ST.modelUi) { let wallFin = null; try { wallFin = mountWallFinishes(ST.modelUi); } catch (e) { console.error(e); } root.querySelector('[data-wall-finishes]')?.addEventListener('click', () => { wallFin?.open();   // 0.11 FX (bim-core-11): modelUi has no ask(); the mount's own handle opens the card (the button did nothing in 0.10)
 root.querySelectorAll('details.bc-mb-more[open]').forEach((d) => d.removeAttribute('open')); }); }   // 0.10 bim-finishes-10: the Walls menu's Wall finishes… button
  if (ST.modelUi) { let sw = null; try { sw = mountSweeps(ST.modelUi); } catch (e) { console.error(e); } root.querySelector('[data-sweeps-open]')?.addEventListener('click', () => { sw?.open(); root.querySelectorAll('details.bc-mb-more[open]').forEach((d) => d.removeAttribute('open')); }); }   // 0.14 MW.374 (sweeps-ui.js): the Walls menu's Profiles and sweeps… button
  if (ST.modelUi) mountWallTools(ST.modelUi);   // 0.9 WT.2-WT.7 (wall-tools-ui.js): wall shapes, split, offset, box stretch, align and lock, grid locks
  if (ST.modelUi) mountWallShape(ST.modelUi);   // 0.9 WT.6 (wall-shape-ui.js): attach top / base, profile, slant, wall openings
  if (ST.modelUi) { try { mountReplace(ST.modelUi); } catch (e) { console.error(e); } }   // FX.1326 (replace-ui.js): Replace… and the context menu's Replace entry
  if (ST.modelUi) mountOpeningChange(ST.modelUi);   // MW.266 (wall-opening-ui.js): Lintels schedule, Change to door / window / opening
  if (ST.modelUi) ST.adoptUi = mountWallAdopt(ST.modelUi);   // MW.767 (wall-adopt-ui.js): Make editable for walls another program wrote
  if (ST.modelUi) mountViewDisplay(ST.modelUi);   // MW.486 (view-display-ui.js): Display in this view, halftone or see-through for picked elements
  if (ST.modelUi) mountStairSketch(ST.modelUi);   // 0.8 SU.1055 (stair-sketch-ui.js)
  if (ST.modelUi) mountPhasePlan(ST.modelUi, ST.phasesUi);   // 0.8 EG.59: walls drawn in their phase's pen on the plan and the printed plan (phases-ui.js)
  if (ST.modelUi) ST.picturesUi = mountPicture(ST.modelUi, { viewer: () => ST.viewer, entry: () => (ST.mode === 'ifc' ? cur() : null), save: saveIfc });   // 0.8 D8.8 (picture-ui.js)
  if (ST.modelUi) mountTraceRef(ST.modelUi);   // 0.8 SU.1055 (trace-ref-ui.js)
  if (ST.modelUi) window.bimcraftSnap = mountSnapSettings(ST.modelUi, { t, status: (m, bad) => status(m, bad) });   // 0.12.2 FX.718 (snap-settings-ui.js; window.bimcraftSnap is for tests)
  if (ST.modelUi) mountSnapFeats(ST.modelUi);   // 0.12.2 FX.718 (snap-feats-ui.js): column, opening, beam, floor and line points for every tool's snap
  if (ST.modelUi) mountModify(ST.modelUi);   // 0.8 D8.3 (modify-ui.js)
  if (ST.modelUi) mountPlanGroups(ST.modelUi);   // 0.12 DOME.18: an add-on's group picked and dragged in the plan as one thing (plan-group-ui.js)
  if (ST.modelUi) mountSymbols(ST.modelUi);   // 0.8 GH.3-F/G (symbols-ui.js): Build › Symbol palette; plumbing plan symbols
  if (ST.modelUi) mountScopeBoxes(ST.modelUi);   // MW.656: before the grids, so a picked box's grips win over a window pick
  if (ST.modelUi) { try { mountPlanRegions(ST.modelUi); } catch (e) { console.error(e); } }   // MW.685 (plan-regions-ui.js): outlines on a floor plan with their own view range
  if (ST.modelUi) mountGrids(ST.modelUi);   // 0.6 DF.16 (model-grids-ui.js): grids and columns
  if (ST.modelUi) mountStructure(ST.modelUi);   // 0.12 FX.478 / FX.479 (struct-ui.js): beams, pad footings, pile caps, piles
  if (ST.modelUi) mountPlanMeasure(ST.modelUi, () => ST.mlist);   // 0.9 D9.3 (model-measure-ui.js): measuring on the plan; MW.1702: chains go to the Measurements list
  if (ST.modelUi) mountRollover(ST.modelUi);   // 0.10 BK.33 (rollover-bim.js): rest the pointer on a wall, door, window, room or dimension to read it
  if (ST.modelUi) mountFloors(ST.modelUi);   // 0.6 DF.18 (model-floors-ui.js): floors of any shape, ramps
  if (ST.modelUi) mountHatch(ST.modelUi);   // 0.12 DOME.29 (hatch-ui.js): an access hatch in a ceiling or floor
  if (ST.modelUi) mountCeilings(ST.modelUi);   // 0.12 DOME.28 (ceiling-ui.js): a ceiling by outline, Fill the rooms
  if (ST.modelUi) mountFloorFrame(ST.modelUi);   // 0.12 DOME.30 (floor-frame-ui.js): a floor's Construction, concrete or framed with joists
  mountPanelFocus(root, { t });
  if (ST.modelUi) mountSite(ST.modelUi);   // 0.6 DF.20 (model-site-ui.js): the site, the building on it, levels
  if (ST.modelUi) mountSiteMap(ST.modelUi, { placeChanged: () => ST.refreshSun?.() });   // 0.15 MW.695 (site-map-ui.js): pick the site's place on a map; neighboring buildings as masses
  if (ST.modelUi) mountSiteConstraints(ST.modelUi);   // 0.10 BK.104 (model-site-constraints-ui.js): building lines and servitudes; a wall over one is a Problems warning
  if (ST.modelUi) mountSiteMass(ST.modelUi);   // 0.7 LC.1 B2 (model-site-mass-ui.js): a CivilCraft building mass in Properties
  if (ST.modelUi) mountMep(ST.modelUi);   // 0.6 DF.29 (mep-ui.js): pipe and duct runs with their fittings, valves
  if (ST.modelUi) mountHvac(ST.modelUi);   // 0.8 SU.888 (sx-mep, mep/hvac-ui.js): Build › Line set and Line set sizes
  if (ST.modelUi) mountWallAssemblies(ST.modelUi);
  if (ST.modelUi) mountElementTypes(ST.modelUi);   // 0.10 BK.24 / BK.15 (element-types-ui.js): floor, roof and ceiling types with layers, Schedules › Layers, the sketch band setting
  if (ST.modelUi) mountAssetSymbols(ST.modelUi, { registry: bimcraftSymbolSets().registry });   // 0.10 BK.23 (asset-symbol-ui.js): Build › Symbol link; mounted after the tools that draw elements
  if (ST.modelUi) mountQuantities(ST.modelUi);   // 0.10 BK.84 / BK.11 / BK.40 (quantities-ui.js): Floors, Finishes and Wall types: takeoff data schedules, gross / deductions / net
  if (ST.modelUi) { const wpUi = mountWorkPlane(ST.modelUi); mountCurtain(ST.modelUi, wpUi); }   // 0.10 bk-tools-b-10 (workplane-ui.js, curtain-ui.js): the work plane tools and curtain systems
  if (ST.modelUi) { try { mountFinishPlan(ST.modelUi); } catch (e) { console.error(e); } }   // 0.14 MW.220
  if (ST.modelUi) mountWallDimensions(ST.modelUi);
  const tempDims = ST.modelUi ? mountTempDims(ST.modelUi) : null;
  if (ST.modelUi) mountPlanAnnos(ST.modelUi);   // 0.12.2 FX.717 (plan-annos-ui.js): Annotate › Dimension, Chain, Dimension this wall, Angular, Spot level, Text, Leader
  if (ST.modelUi) mountFamilies(ST.modelUi);   // 0.6 DC.114 (family-ui.js): Families (before the project browser, which lists them)
  if (ST.modelUi) ST.annoUi = mountAnnoScale(ST.modelUi);   // 0.10 BK.10 (before the views: they ask it for the dialog)
  if (ST.modelUi) ST.standardsUi = mountStandardsFile(ST.modelUi, { root, download, fileName: () => ST.ifcName });   // MW.697 (standards-file-ui.js): File › Save standards, Read standards
  if (ST.modelUi) mountAnnoOnly(ST.modelUi);   // MW.77 (anno-only-ui.js): Annotations only, fade or hide the model in a view
  if (ST.modelUi) mountStructureView(ST.modelUi);   // MW.314 (structure-view-ui.js): Structure, fade or hide what carries no load
  if (ST.modelUi) mountSunShadows(ST.modelUi, { views: () => ST.planViews, entry: () => (ST.mode === 'ifc' ? cur() : null) });   // MW.320 (sun-shadows-ui.js): Sun shadows on a plan, the study, the 3D sun path
  if (ST.modelUi) ST.planViews = mountViewsBim(ST.modelUi);   // 0.6 DF.19 (views-ui.js): the project browser, view ranges, templates, sheets
  if (ST.modelUi) ST.reportAsUi = mountReportAs({ modelUi: ST.modelUi, t, status, schema: () => { try { return ST.editor ? ST.editor.api.GetModelSchema(ST.editor.mid) : 'IFC4'; } catch (e) { return 'IFC4'; } } });   // 0.9 D8.12-C
  if (ST.modelUi) ST.classifyUi = mountClassify({ modelUi: ST.modelUi, t, status, focus: (guids) => { const keys = [...new Set(ctx.keysOfGuids ? ctx.keysOfGuids(guids) : [])]; if (keys.length && ST.viewer) { ST.viewer.select(keys); afterPick(); if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); ST.viewer.frameKeys(keys); } return keys.length; }, picked: () => (ST.viewer && ST.mode === 'ifc' && cur() ? [...ST.viewer.selection].filter((k) => entryOf(k) === cur()).map((k) => k - ST.model.keyBase) : []) });   // 0.10 BK.94
  // 0.10 BK.64 / BK.49 (verify-ui.js): Properties › Verification, the plan's marks, Schedules › Verification; BK.65 / BK.20 (audit-ui.js): Model checks › Audit
  if (ST.modelUi) ST.verifyUi = mountVerify({ modelUi: ST.modelUi, t, status, who: authorOf });
  if (ST.modelUi) ST.siteUi = mountSiteProgress({ modelUi: ST.modelUi, root, t, status, who: () => authorOf() || window.bimcraftLive?.live?.client?.o?.name || '', changed: () => { if (ST.fdOn && !window.bimcraftWorkStatus?.holds()) { ST.fdApplyNow?.(); } }, paint3d: (m) => { if (!ST.viewer || ST.colorField || ST.fdOn || window.bimcraftWorkStatus?.holds()) return false; ST.viewer.setColors(m); return true; } });   // 0.14 MW.510: Tools › Site progress (site-progress-ui.js)
  if (ST.modelUi) { try { mountWorkStatus({ modelUi: ST.modelUi, root, ST, status, index, treeView, syncVis: ctx.syncVis }); } catch (e) { console.error(e); } }   // MW.1665: Tools › Status and cost (work-status-ui.js)
  if (ST.modelUi) ST.purchaseUi = mountPurchase({ modelUi: ST.modelUi, t, status });   // 0.12 SU.1813 (purchase-ui.js)
  if (ST.modelUi) ST.lodUi = mountLod({ root, modelUi: ST.modelUi, editor: () => (ST.mode === 'ifc' ? ST.editor : null), model: () => (ST.mode === 'ifc' ? ST.model : null), t, status: (text, isError) => status(text, isError) });   // 0.10 bim-lod-10 (BK.13-BK.101)
  ST.auditUi = mountAudit({ root, editor: () => (ST.mode === 'ifc' ? ST.editor : null), model: () => (ST.mode === 'ifc' ? ST.model : null), t, status: (text, isError) => status(text, isError), nameOfKey, verify: ST.verifyUi, edit: (op, label) => { ST.editor.modelChange(op, { label, verb: '' }); ST.propIx = null; afterEdit(); } });   // edit: MW.1781, the Meant marks and limits
  if (ST.modelUi) ST.dashUi = mountDashboard({ root, modelUi: ST.modelUi, editor: () => (ST.mode === 'ifc' ? ST.editor : null), name: () => ST.ifcName, t, status: (text, isError) => status(text, isError) });   // MW.576: Model checks › Model dashboard
  if (ST.modelUi) mountHardwareSets({ modelUi: ST.modelUi, t, status });   // MW.756 (hardware-sets-ui.js): Hardware sets, the hardware schedule (before the schedule layouts, so its door column is in their tables)
  if (ST.modelUi) window.bimcraftSchedules = mountScheduleLayouts(ST.modelUi, { status });   // 0.10 BK.39 / BK.29 / BK.149 / BK.142 / BK.47 (schedule-layouts-ui.js; after classification, so its columns are in): set-ups, the office layout, finishes, exports, figure links, the specification
  if (ST.modelUi) mountPack(ST.modelUi, { status, docs: () => ST.tagsUi?.docs, prints: () => window.bimcraftIssueLog?.prints() || null, words: () => window.bimcraftIssueLog?.panel.words() || {} });   // 0.10 BK.63 / BK.170 (pack-ui.js; after the schedules, whose rooms table it reads)
  if (ST.modelUi) mountTypeValues({ modelUi: ST.modelUi, t, status });   // MW.809: Properties › Type values of a door, window or wall (type-values-ui.js)
  if (ST.modelUi) mountTypePacks({ modelUi: ST.modelUi, t, status });   // 0.10 BK.97
  ST.libKinds = mountLibraryKinds({ modelUi: ST.modelUi, t, status, el, download,
    placed: () => { try { const seen = new Map(); for (const p of ST.editor ? ST.editor.placer().placements() : []) if (p.uuid && p.library === 'librarycraft' && !seen.has(p.uuid)) seen.set(p.uuid, { uuid: p.uuid, name: p.equipment?.Name || p.name || '' }); return [...seen.values()]; } catch (e) { return []; } } });   // 0.10 BK.21 / BK.98
  if (ST.modelUi) { mountElevEdit(ST.modelUi); try { mountElevMarks(window.bimcraftElevEdit); } catch (e) { console.error(e); }   /* MW.712: first, a mark lies over everything */ try { mountElevDraft(window.bimcraftElevEdit); } catch (e) { console.error(e); }   /* MW.689: first, so a click on a drafting item over a floor or wall takes the item */ try { mountElevKinds(window.bimcraftElevEdit); } catch (e) { console.error(e); } try { mountElevSymbols(window.bimcraftElevEdit); } catch (e) { console.error(e); } /* MW.748 */ try { mountElevSurface(window.bimcraftElevEdit); } catch (e) { console.error(e); } /* MW.706 */ }   // 0.9 SU.1123 (elev-edit-ui.js): edit in elevation and section views
  if (ST.modelUi) { try { mountView3dMarks({ ST, ui, root, status, t, renderChanges, clearProps, keysOfGuids: (g) => ctx.keysOfGuids(g), showTab: (x) => ctx.showTab?.(x), ensureViews: () => ST.ensureViews(), get viewsUi() { return ST.viewsUi; }, get explodeUi() { return ST.explodeUi; } }); } catch (e) { console.error(e); } }   // MW.1398
  if (ST.modelUi) { try { window.bimcraftViewDisplay?.plugElev(window.bimcraftElevEdit); } catch (e) { console.error(e); } }   // MW.486: Display in this view in a section or elevation
  if (ST.modelUi) { try { mountMarkerNames(ST.modelUi); } catch (e) { console.error(e); } }   // 0.14 MW.488 (marker-name-ui.js): section, elevation and callout names typed at the marker
  if (ST.modelUi) { try { mountTempDimViews(ST.modelUi, tempDims); } catch (e) { console.error(e); } }   // 0.14 MW.276 (tempdims-views-ui.js): click-and-type figures in elevations, sections and 3D; before the shape tools, so a click on a figure is taken first
  if (ST.modelUi) mountWallShapeViews(ST.modelUi);   // 0.9 WT.6 (wall-shape-view-ui.js): profile grips, wall openings, slant and attach in those views and in 3D; the Walls menu's four Shape commands
  if (ST.modelUi) { try { mountUnrolled(ST.modelUi); } catch (e) { console.error(e); } }   // MW.762 (unrolled-ui.js): unrolled elevations with stations
  if (ST.modelUi) { try { mountElevCrop(window.bimcraftElevEdit); } catch (e) { console.error(e); } try { mountViewCallouts(window.bimcraftElevEdit); } catch (e) { console.error(e); } }   // MW.1043 (elev-crop-ui.js)
  if (ST.modelUi) { try { mountElevFinish(ST.modelUi); } catch (e) { console.error(e); } }   // 0.13 BK.26 / BK.28 (elev-finish-ui.js)
  if (ST.modelUi) mountSpaces(ST.modelUi);   // 0.10 (spaces-ui.js, bk-tools-a-10): rooms, separators, areas, tags, shafts, vertical openings, model groups; a Rooms menu after the Walls menu
  if (ST.modelUi) { try { mountRoomDraw(ST.modelUi); } catch (e) { console.error(e); } }   // 0.14 MW.265 (room-draw-ui.js): draw a room, join rooms, finish walls; in the Rooms menu
  if (ST.modelUi) { try { mountWallHost(ST.modelUi); } catch (e) { console.error(e); } }   // MW.1653 (wall-host-ui.js): walls hosted on walls, in a wall's Properties
  if (ST.modelUi) { try { mountGuides(ST.modelUi); } catch (e) { console.error(e); } }   // 0.14 MW.331 (guides-ui.js): guide lines, endless construction lines on the plan, never printed
  if (ST.modelUi) { try { mountGuideViews(ST.modelUi); } catch (e) { console.error(e); } }   // 0.14 MW.331: guide lines in sections and elevations (guides-views-ui.js)
  if (ST.modelUi) { try { mountViewLooks(ST.modelUi); } catch (e) { console.error(e); } }   // MW.63 (view-looks-ui.js)
  if (ST.modelUi) { try { mountViewFilters(ST.modelUi); } catch (e) { console.error(e); } }   // MW.876 (view-filters-ui.js)
  if (ST.modelUi) mountPens(ST.modelUi);   // 0.8 SU.1055 (pens-ui.js); 0.9 D8.12-B: after the views, so its scene hook sees their drafting and the dimensions
  if (ST.modelUi) mountSunshade(ST.modelUi);   // 0.13 MW.113 (sunshade-ui.js)
  if (ST.modelUi) mountOpeningStyles(ST.modelUi);   // 0.14 MW.563 (opening-styles-ui.js)
  if (ST.modelUi) mountOpeningKinds(ST.modelUi);   // 0.14 MW.221 (opening-kinds-ui.js)
  if (ST.modelUi) mountProjecting(ST.modelUi);   // 0.14 MW.153 (projecting-window-ui.js)
  if (ST.modelUi) mountNiche(ST.modelUi);   // MW.46 (niche-ui.js): a recess in one face of a wall
  if (ST.modelUi) mountCutters(ST.modelUi);   // MW.375 (cutters-ui.js): box, cylinder or outline that carves and stays as a ghost
  if (ST.modelUi) mountSolids(ST.modelUi);   // MW.1658 (solids-ui.js): extrude or turn an outline
  if (ST.modelUi) mountComforts(ST.modelUi);   // 0.6 round 2 (comforts-ui.js): drawing comforts — moving library items, dormers
  // 0.6 DF.25 (agents.js): an assistant draws walls, doors, windows, floors, levels and grids, each one undo step "Assistant: …"
  ST.clashFix = mountClashFix({   // 0.9 EG.42 (clashfix-bim.js; engine lib/clashfix): Propose fixes under the clash results + clashes_list / clash_fix_add
    viewer: () => ST.viewer, models: () => models, host: () => (ST.mode === 'ifc' ? cur() : null), editor: () => (ST.mode === 'ifc' ? ST.editor : null), modelUi: ST.modelUi,
    entryOf, nameOfKey, results: () => ST.clashRes, rerun: runClash, status: (m, bad) => status(m, bad), control: fileHost.control,
    show: (keys) => { ST.viewer.vis.isolate(keys, { ghost: true }); ST.viewer.applyVisibility(); ST.viewer.select(keys); afterPick(); showMany(); ST.viewer.frameKeys(keys); treeView.sync(); },
    addIssue: ({ title, description }) => { ST.issues.push({ guid: newGuid(), title, status: 'Open', type: 'Issue', author: authorOf() || 'BimCraft', created: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), description, comments: [], viewpoints: [] }); renderIssues(); },   // i18n-ignore: BCF values
  });
  if (ST.modelUi) installAgents(ST.modelUi, {
    control: fileHost.control,
    appTools: (list) => { ST.appTools = list; },   // MW.969: for add-ons' api.app
    overview: () => ST.overviewUi?.data(),   // MW.1638: project_overview
    frameModel: () => ST.analysisUi?.frameModel?.() || null,   // 0.8 EG.47 (bim-sim_PART_3): hazard_run source 'frame'
    ask: {   // 0.8 AC.8 ★ (bim_PART_2; ask-tools.js): the answer is selected and framed in 3D (view state only: nothing in the model changes)
      index: () => (ST.mode === 'ifc' && ST.model ? index() : null),
      spacesIndex: () => (ST.mode === 'ifc' && ST.model ? spacesIndex() : null),
      query: () => (ST.mode === 'ifc' && ST.model ? window.bimcraftQuery?.context?.() ?? null : null),   // 0.14 MW.365: the file's links and units for model_query
      model: () => (ST.mode === 'ifc' ? ST.model : null),
      name: () => ST.ifcName,
      bounds: (keys) => (ST.viewer ? ST.viewer.keyBoundsMap(keys) : new Map()),
      highlight: (keys, { frame = true } = {}) => {
        ST.viewer.vis.showAll(); ST.viewer.applyVisibility();
        ST.viewer.select(keys); afterPick(); if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected);
        if (frame) ST.viewer.frameKeys(keys);
        status(t('ask.found', { n: keys.length }));
      },
    },
    checks: { clash: () => (ST.mode === 'ifc' && ST.viewer && ST.model ? ST.clashApi || null : null), ids: () => (ST.mode === 'ifc' && ST.editor ? ST.idsApi || null : null), flood: () => (ST.mode === 'ifc' && ST.editor ? window.bimcraftHazard?.openingsMap || null : null) },   // 0.12 AC.22 (check-tools.js)
    classTables: async (system) => (ST.classifyUi ? ST.classifyUi.tables(system) : null),   // 0.14 MW.517: the code tables classification_propose checks against
    dictionary: () => ST.classifyUi?.dictionary?.() || null,   // MW.1463: the data dictionary, only while its switch is on
    analytical: () => ST.analysisUi?.analytical || null,   // 0.14 MW.388: the analytical model as JSON; lock or free a node
    analysis: () => ST.analysisUi?.panel || null,   // 0.8 EG.31: frame_break runs the Analysis tab's Break it
    model: () => (ST.mode === 'ifc' ? ST.model : null),
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps(); },
    save: saveIfc,
    journalOn: () => window.bimcraftSettings?.stepJournal !== false,   // step-journal.js: the setting that keeps tool steps in the file
    edited: afterEdit,   // agents.js refresh after element_set: Changes list, Save as IFC, Properties
    issues: () => ST.issues,   // 0.14 MW.572: issue_picture (the stored views of the BCF issues)
    usd: (format) => (ST.viewer && ST.mode === 'ifc' && models.length ? makeUsd(format) : null),   // 0.7 AS.6
    three: () => {   // MW.684: view_active (view-active.js): the 3D view and the open model's matrices
      if (!ST.viewer || ST.mode !== 'ifc' || !ST.model) return null;
      const c = cur();
      return c ? { viewer: ST.viewer, matrix: ST.viewer.modelMatrix(c.mi), coordination: [...c.ifc.api.GetCoordinationMatrix(c.model.modelID)], keyBase: c.model.keyBase || 0 } : null;
    },
    render: async () => {   // 0.7 AS.6 (assistants-gaps): render_still / render_queue, through the Render dialog's own hooks
      if (!ST.viewer || ST.mode !== 'ifc' || ST.viewer.box.isEmpty()) throw new Error('Open an IFC model in the 3D view first.');   // i18n-ignore: read by the assistant
      ST.modelUi?.need3d();
      const [H, RS] = await Promise.all([renderHooks(), import('./view-render-store.js')]);
      const names = () => (ST.mode === 'ifc' && ST.editor ? readViews(ST.editor.api, ST.editor.mid).views.map((v) => v.name) : []);
      // MW.1621: a saved view by name is one of the "scenes": the view opens (its render settings with it) before the settings are read
      const goScene = async (i) => { const api = await ST.ensureViews?.(), name = names()[i]; if (!api || name === undefined || (await api.goView(name)) === false) throw new Error('The saved view could not be shown.'); };   // i18n-ignore: read by the assistant
      const own = { ...H.saved };   // the model's planting and the model's light webs, over whatever the store gives
      return { scene: H.scene, viewSize: () => ({ w: ui.canvas.clientWidth, h: ui.canvas.clientHeight }), settings: () => ({ ...(RS.readSettings() || {}), ...(own.planting ? { planting: own.planting } : {}), ...(own.ies ? { ies: own.ies } : {}) }), scenes: names, goScene,
        fileBase: () => (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, ''), download: (blob, name) => fileHost.download(blob, name, blob.type || 'image/png'), appName: 'BimCraft',
        camera: H.camera, setCamera: H.setCamera, modelSun: H.modelSun };   // 0.14 MW.390: view_render
    },
    download: (blob, name, type) => fileHost.download(blob, name, type),
    undo: async () => { if (ST.coreCommands) ST.coreCommands.execute('undo'); else ui.undo.click(); },
    redo: async () => { if (ST.coreCommands) ST.coreCommands.execute('redo'); else redo(); },   // 0.14 MW.255: the assistant's redo, as Edit › Redo
    busy: () => (ST.busy ? 'opening or saving a file' : ST.placing ? 'placing a library item' : null),   // i18n-ignore: read by the assistant
  });
  ST.bimShell = mountBimShell({
    ghost: mountSuggestGhosts({ viewer: () => ST.viewer, model: () => ST.model, editor: () => (ST.mode === 'ifc' ? ST.editor : null), root, products: (ed) => idsOfType(ed.api, ed.mid, 'IFCPRODUCT', true) }),   // MW.778
    ifc: () => ST.ifc, model: () => ST.model, editor: () => ST.editor, mode: () => ST.mode, control: fileHost.control, saved: () => ST.savedOnce, dirty: () => unsavedIn(ST.editor), name: () => (ST.mode === 'dwg' ? ST.dwgOpen?.fileName : ST.ifcName) || 'model',   // a drawing open: its file name, as the title bar shows it
    selection: () => (ST.viewer ? [...ST.viewer.selection] : []),
    selectedIds: () => ST.selectedGuids?.() || [],   // 0.14 MW.589: the GUIDs, as the tools name elements
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys.length ? keys : null); afterPick(); if (ST.viewer.selection.size > 1) showMany(); else if (ST.viewer.selection.size) showProps(ST.viewer.selected); else clearProps(); },
    onSelection: (fn) => { const h = () => fn(); document.addEventListener('click', h); return () => document.removeEventListener('click', h); },
    after: afterEdit,
    size: () => (ST.viewer ? ST.viewer.sizeIfc() : null),   // 0.12 DI.1: the model's width, depth, height in metres (the viewer's box, rebuilt after each edit)
  });
  // 0.6 DF.22 (cloud-slice-ui.js): a point cloud's slice on the plan; the cloud is cloud-ui.js's (pc, made on its first open)
  if (ST.modelUi) ST.traceUi = mountTrace(ST.modelUi, { readDrawing: readDrawingModel,
    setShown: (key, on) => { if (on) ST.viewer.vis.unhide([key]); else ST.viewer.vis.hide([key]); ST.viewer.applyVisibility(); treeView.sync(); },   // 0.13 FX.884: the same Hide as the model tree's
  });   // 0.6 DF.23 (model-trace-ui.js)
  // 0.6 DF.21 (links-ui.js): linked models are federation entries flagged `link`, placed by an `adjust` matrix
  if (ST.modelUi) ST.linksUi = mountLinks(ST.modelUi, {
    root, fileHost, status,
    fed: {
      add: addModel, remove: removeModel, models: () => models, host: () => (ST.mode === 'ifc' ? cur() : null),
      setMatrix: (ent, M) => { ent.matrix = M; ST.viewer.setModelMatrix(ent.mi, placementOf(ent)); if (ST.cut) applySection(); ST.viewer.render(); },
      viewer: () => ST.viewer, refresh: renderModels,
    },
  });
  if (ST.modelUi) mountPanels(ST.modelUi);   // 0.8 EG.6 (bim-build_PART_5)
  if (ST.modelUi) ST.siteRoadsUi = mountSiteRoads(ST.modelUi);   // 0.14 MW.585 (site-roads-ui.js)
  if (ST.modelUi) ST.siteCtxUi = mountSiteContext(ST.modelUi, { roads: ST.siteRoadsUi });   // 0.8 EG.63 (civil_PART_4)
  ST.scanProgUi = mountScanProgress({
    pane: ui.sp,
    cloud: () => { const L = ST.pc?.has?.() ? ST.pc.layer?.() : null; if (!L?.cloud || !L.points) return null; L.points.updateMatrixWorld(true); return { cloud: L.cloud, matrix: [...L.points.matrixWorld.elements] }; },
    keys: scanProgElementKeys,
    bounds: (keys) => (ST.viewer ? ST.viewer.keyBoundsMap(keys) : new Map()),
    expected: () => (ST.fdTasks ? statusAt(fdView(), ST.fdDay) : null),
    dayLabel: () => (ST.fdTasks && ST.fdDay !== null ? dayText(ST.fdDay) : ''),
    name: nameOfKey, guid: guidOf,
    verify: (keys, o) => ST.verifyUi?.fromScan(keys, o),   // 0.10 BK.49: what the scan matched within tolerance → field-verified
    select: (keys) => { if (!ST.viewer) return; ST.viewer.select(keys); afterPick(); if (ST.viewer.selection.size) showProps(ST.viewer.selected); },
    setColors: (m) => { if (!ST.viewer) return; if (m && ST.colorField) colorOff(); ST.viewer.setColors(m); },
    setProblems: (list) => { ST.scanProgProblems = list; ST.brkScanSet?.(list); },
    status: (text, isError) => status(text, isError),
    download, fileName: () => ST.ifcName,
  });
  window.bimcraftScanProgress = ST.scanProgUi;   // tests
  if (ST.modelUi) ST.scanUi = mountCloudSlice(ST.modelUi, { cloud: () => ST.pc, viewer: () => ST.viewer, entry: () => { const ent = ST.mode === 'ifc' ? cur() : null; return ent ? { C: [...ent.ifc.api.GetCoordinationMatrix(ent.model.modelID)], P: ST.viewer.modelMatrix(ent.mi) } : null; } });
  if (ST.modelUi && ST.scanUi) ST.evidenceUi = mountEvidence({ modelUi: ST.modelUi, t, status, slice: () => ST.scanUi.slice?.(), source: () => ST.scanUi.source?.() || { kind: 'scan', file: '' }, viewer: () => ST.viewer });   // MW.591
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-data.js: model-ui.js's 21 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiData(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { roofOutline } from './roof-outline.js';   // MW.1654
import { onlySet, onlyScene, overallPlanDims } from './element-sheet.js';   // MW.1649
import { modelTriangles } from './res-views.js';
import { snapshotModel, loopsOf } from './model-ops.js';
import { startLevel } from './model-levels.js';
import { isDraftingId } from './drafting-views.js';   // MW.236
import { sayOnce, addAlt, altOf } from './dim-alt.js';   // 0.13 MU.2
import { t } from './i18n.js';
import { wallsThrough, wallOutlines } from './model-walls.js';
import { throughLook } from './through-show.js';   // MW.321
import { mergeRegionScenes } from './plan-regions.js';   // MW.685
import { joinDrawPairs, joinPlanScene } from './joins-draw.js';   // MW.1531
import { viewerToPlan, planCut, chainLoops, wallDims, wallPieces } from './model-plan.js';
import { setAnnoRatio, sceneAnno } from './anno-scale-bim.js';
import { annoState, applyAnnoOnly } from './anno-only.js';
import { isEmptyDisplay, applyDisplayToScene } from './view-display.js';   // MW.486
import { structureMode, structureSet, applyStructure } from './load-bearing.js';   // MW.314
import { sunShadowScene, sunView } from './sun-shadows-state.js';   // MW.320
import { collectSolids } from './sun-shadows-solids.js';
import { siteOf } from './daylight-bim-sky.js';   // MW.320
import { readMaterials } from './project-materials.js';
import { hiddenFor as designHidden, editOption as designEditing } from './design-options.js';   // MW.286
import { ModelWriter } from './model-write.js';
import { inv4, apply4 } from './ifc-util.js';
import { wallPlanGraphics, wallPlanEdges } from './wall-plan-graphics.js';
import { phaseSceneOf } from './phase-scene.js';   // 0.14 MW.548
import { layerSceneOf } from './layer-scene.js';   // 0.15 BK.128: the model layers that are switched off
import { openingSymbol } from './model-openings.js';
import { viewTurn, viewCrop, uprightScene } from './plan-turn.js';   // MW.246: a view turned on the page
import { readTrueNorth } from './views-model.js';
import { readGeoref } from './ifc-geo.js';
import { fmtLen, isMetric, fmtArea } from './model-units.js';
import { dimOwn } from './object-units.js';   // 0.13 MU.3: an element's own units
import { MEASURE_FROM } from './wall-square.js';
import { loopAt, labelPoint } from './model-rooms.js';
import { roofGeometry, edgeKinds, ROOF_DEFAULTS } from './res-roof.js';
import { gutterRuns, outletPoints } from './res-gutters.js';   // 0.15 MW.613
import { readStairs } from './res-stair.js';
import { stairDetailFor, cleanStairSettings } from './stair-plan-graphics.js';   // MW.81: a stair drawn to suit each view

export function mountMuiData(ctx) {
  const { MS, S, exts, PR, ed, kb, renderSchedule, fillLevelSelect, renderLevels, fillWallOpts, fillOpeningOpts, projectWallType, fillSlabOpts, drawOverlay, host } = ctx;

  // ---- data ----
  function refresh(fitToo = false) {
    if (!S.on || !ed()) return;
    S.data = snapshotModel(ed());
    const levels = S.data.levels;
    if (!levels.length) { host.status(t('model.err.nolevels'), true); return; }
    if (!levels.some((l) => l.id === S.level)) S.level = startLevel(levels).id;
    fillLevelSelect();
    renderLevels();
    fillWallOpts();
    fillOpeningOpts();
    fillSlabOpts();
    S.loops = loopsOf(ed(), S.level);
    // 0.6 DF.15: the level named in the plan's corner, the project origin and survey point drawn on it (coords-ui.js)
    try { S.planM = storeyWorldMm(ed().placer(), S.level); } catch (e) { S.planM = null; }
    host.coords?.()?.plan(null, level(), S.planM);
    for (const x of exts) x.refresh?.();
    if (MS.pv) MS.pv.markers = isDraftingId(S.callout) ? [] : host.coords?.()?.planMarkers(S.planM) || [];
    PR.src?.invalidate();   // 0.7.1 → 0.8: the regulations add-on's problems, re-checked a moment later
    cutPlan();
    buildScene();
    if (fitToo) ctx.fitPlan();
    else if (MS.pv && !MS.pv.userMoved && MS.pv.outsideView()) ctx.fitPlan();   // 0.7 SU.751: what you drew went off the edge of a view you have not moved: show it all
  }
  const level = () => S.data?.levels.find((l) => l.id === S.level) || null;
  const levelAbove = () => { const L = S.data?.levels || [], i = L.findIndex((l) => l.id === S.level); return i >= 0 ? L[i + 1] || null : null; };
  const wallsHere = () => (S.data?.walls || []).filter((w) => w.storey === S.level);
  const wallsOn = (storey) => (S.data?.walls || []).filter((w) => w.storey === storey);
  /**
   * 0.7 BIM-MLWALL: an opening is on the level whose floor-to-floor band holds its sill, so one high up a wall that runs through
   * levels is on the upper level's plan (it stays stored on the wall's own level, where the wall is).
   */
  function openingLevel(o) {
    const L = S.data.levels, wl = L.find((l) => l.id === o.storey);
    if (!wl) return o.storey;
    const z = wl.elevation + o.sill + 1;
    let best = wl;
    for (const l of L) if (l.elevation <= z && l.elevation > best.elevation) best = l;
    return best.id;
  }
  const openingsHere = () => (S.data?.openings || []).filter((o) => openingLevel(o) === S.level);
  const throughHere = (cut = ctx.CUT) => (S.data?.levels?.length > 1 ? wallsThrough(S.data.walls, S.data.levels, S.level, cut) : []);
  /** How far this level's floor is above the floor of the level `storey` where a wall starts (what an opening's sill adds up there). */
  const riseOver = (storey) => { const a = S.data.levels.find((l) => l.id === storey), b = level(); return a && b ? Math.max(0, b.elevation - a.elevation) : 0; };
  /** 0.6 DF.19: the plan's view range and what it hides (views-ui.js asks views-model.js); else the cut at CUT. */
  /** MW.286: elements of a design option the view does not show (its choice per set, else the primary), cached by the edit count. */
  let dsKey = null, dsVal = new Set();
  function designHiddenNow(choice) {
    const ifc = host.editor();   // the editor has W, api, mid and the change lists
    if (!ifc?.api || !ifc.W) return dsVal = new Set();
    const key = ifc.mid + ':' + (ifc.changes?.length ?? 0) + ':' + (ifc.undone?.length ?? 0) + ':' + JSON.stringify(choice || {});
    if (key === dsKey) return dsVal;
    try { dsVal = designHidden(new ModelWriter(ifc.W, ifc.api, ifc.mid), choice || {}); } catch (e) { dsVal = new Set(); }
    dsKey = key;
    return dsVal;
  }
  function viewRange() {
    const r0 = S.regionRange ? { ...viewRangeOwn(), ...S.regionRange } : viewRangeOwn();   // MW.685: a plan region's own cut while its part of the plan is made
    const de = designEditing();   // MW.286: while an option is edited the plan shows it, whatever the view chooses
    const dh = designHiddenNow(de ? { ...(r0.designChoice || {}), [de.set]: de.option } : r0.designChoice);
    S.designHidden = dh;   // MW.286: picking and snapping leave these out
    let r = dh.size ? { ...r0, hiddenGuids: new Set([...(r0.hiddenGuids || []), ...dh]), designHidden: dh } : r0;   // designHidden: what tags, dimensions and notes read
    if (r.only?.length) r = { ...r, onlySet: onlyNow(r.only) };   // MW.1649: a plan of chosen elements alone
    // MW.77: Annotations only, "show them for the check": a view that leaves out annotations shows them while the switch is on (what is saved is not touched)
    const st = annoState(annoKey());
    if (st.mode !== 'off' && st.leftOut && [...(r.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation')) return { ...r, hiddenClasses: new Set([...r.hiddenClasses].filter((c) => c.toLowerCase() !== 'ifcannotation')) };
    return r;
  }
  // MW.1649: the chosen elements with what they host, kept until the model changes
  let olKey = null, olVal = null;
  function onlyNow(list) {
    const e = ed();
    if (!e) return null;
    const key = e.mid + ':' + (e.changes?.length ?? 0) + ':' + (e.undone?.length ?? 0) + ':' + list.join(',');
    if (key === olKey) return olVal;
    try { olVal = onlySet(new ModelWriter(e.W, e.api, e.mid), list); } catch (e) { console.error(e); olVal = null; }
    olKey = key;
    return olVal;
  }
  function viewRangeOwn() {
    for (const x of exts) { const r = x.viewRange?.(S.level, S.kind, S.callout); if (r) return r; }
    // 0.6 DC.117: a ceiling plan with no settings of its own looks up from 2300 mm to the level's height
    if (S.kind === 'rcp') return { kind: 'rcp', cut: ctx.RCP_CUT, top: level()?.height || 3000, bottom: 0, depth: 0, hiddenClasses: new Set(), hiddenGuids: new Set() };
    return { cut: ctx.CUT, top: null, bottom: 0, depth: 50, hiddenClasses: new Set(), hiddenGuids: new Set() };
  }
  /** Keys of elements the view hides: by class (the model's classOf) and by GlobalId. */
  function hiddenKeys(r) {
    const model = host.model(), out = new Set();
    if (!model || (!r.hiddenClasses.size && !r.hiddenGuids.size && !r.onlySet)) return out;
    const lower = new Set([...r.hiddenClasses].map((c) => c.toLowerCase()));
    const api = host.ifc()?.api;
    for (const [id, cls] of model.classOf || []) {
      const c = String(cls).toLowerCase();
      if ((r.onlySet && !r.onlySet.ids.has(id)) || lower.has(c) || lower.has(c.replace(/standardcase$|elementedcase$/, ''))) { out.add(model.keyBase + id); continue; }
      if (r.hiddenGuids.size && api) { const g = api.GetLine(model.modelID, id, false)?.GlobalId?.value; if (g && r.hiddenGuids.has(g)) out.add(model.keyBase + id); }
    }
    return out;
  }
  const hiddenOwn = (r, cls, guid) => (r.onlySet && !r.onlySet.guids.has(guid)) || r.hiddenGuids.has(guid) || [...r.hiddenClasses].some((c) => c.toLowerCase() === cls.toLowerCase());

  /** Cut the rebuilt model's meshes for this level (what the tools did not draw). */
  function cutPlan() {
    const model = host.model(), ifc = host.ifc();
    if (!model || !ifc || isDraftingId(S.callout)) { S.cut = null; S.cutFor = null; return; }
    const r = viewRange();
    const tag = model.modelID + ':' + S.level + ':' + S.kind + ':' + model.batches.length + ':' + model.triangles + ':' + (model.welds?.drawn.length || 0) + ':' + [r.cut, r.top, r.bottom, r.depth, ...r.hiddenClasses, ...r.hiddenGuids, ...(r.only || [])].join(',');
    if (S.cutFor === tag && S.cut) return;
    const own = ownKeys(), skip = new Set([...own, ...hiddenKeys(r)]);
    const w = ed().placer();
    let M;
    try { M = viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), storeyWorldMm(w, S.level)); } catch (e) { S.cut = null; return; }
    // a ceiling plan (0.6 DC.117) looks up: nothing below the cut, what is above it up to the top
    const c = S.kind === 'rcp' ? planCut(model, { M, storey: S.level, cutZ: r.cut, skip, bottom: r.cut, depth: 0, top: r.top || level()?.height || 3000, welds: true })
      : planCut(model, { M, storey: S.level, cutZ: r.cut, skip, bottom: r.bottom, depth: r.depth, top: r.top, welds: true });
    // owner 2026-12-04: a library item wholly below the cut draws its own plan symbol (its FootPrint: a sink's bowl and taps), not the edges of its box
    if (S.kind !== 'rcp' && w.footprints) {
      try {
        const P = inv4(storeyWorldMm(w, S.level));
        for (const [id, s3] of w.footprints(S.level)) {
          const key = model.keyBase + id;
          if (!c.below.has(key)) continue;
          const segs = new Float64Array(s3.length / 3 * 2);
          for (let i = 0, j = 0; i < s3.length; i += 3, j += 2) { const p = apply4(P, s3[i], s3[i + 1], s3[i + 2]); segs[j] = p[0]; segs[j + 1] = p[1]; }
          c.below.set(key, segs);
        }
      } catch (e) { console.warn('library plan symbols:', e); }   // i18n-ignore: a console note
    }
    S.cut = { cut: [...c.cut].map(([key, segs]) => ({ key, segs, loops: chainLoops(segs) })), below: [...c.below].map(([key, segs]) => ({ key, segs, weld: c.welded.has(key) })), above: [...c.above].map(([key, segs]) => ({ key, segs, weld: c.welded.has(key) })), own };
    S.cutFor = tag;
  }
  function storeyWorldMm(w, storey) {
    const st = w.api.GetLine(w.mid, storey, false);
    const M = st?.ObjectPlacement ? [...w.api.GetWorldTransformMatrix(w.mid, st.ObjectPlacement.value)] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    M[12] *= w.unitMm; M[13] *= w.unitMm; M[14] *= w.unitMm;
    return M;
  }
  function ownKeys() {
    const k = kb(), s = new Set();
    for (const w of S.data?.walls || []) s.add(k + w.id);
    for (const o of S.data?.openings || []) s.add(k + o.id);
    for (const r of S.data?.derived?.roofs || []) for (const p of r.parts) s.add(k + p);
    for (const x of exts) x.ownKeys?.(s, k);
    return s;
  }
  /** MW.236: a drafting view's scene: only what was drawn in it. No model pass runs, and only the extensions that draw per view add to it. */
  function draftingScene(vr) {
    const sc = vr.scale || 10;
    const scene = { draftingView: true, through: [], walls: [], symbols: [], rooms: [], dims: [], cut: [], below: [], above: [], grids: [], crop: null, cutZ: vr.cut, scale: sc, anno: sceneAnno(sc), detail: 'fine',
      emptyBounds: { x0: -148.5 * sc, y0: -105 * sc, x1: 148.5 * sc, y1: 105 * sc } };
    for (const x of exts) if (x.draftingViews) x.scene?.(scene);
    return scene;
  }
  /** MW.246: true north in this level's plan axes, and whether the project says where it is. */
  function northHere() {
    try {
      const w = new ModelWriter(ed().W, ed().api, ed().mid);
      let placed = false;
      try { placed = !!readGeoref(w.api, w.mid); } catch (e) { placed = false; }
      const r = readTrueNorth(w, placed), M = storeyWorldMm(ed().placer(), S.level), n = r.north;
      return { north: [M[0] * n[0] + M[1] * n[1], M[4] * n[0] + M[5] * n[1]], set: r.set, placed };
    } catch (e) { return { north: [0, 1], set: false, placed: false }; }
  }
  /** MW.246: how far a view range turns its plan on the page. */
  const turnOf = (vr) => (vr?.turnBy ? viewTurn(vr, vr.turnBy === 'north' ? northHere().north : null) : 0);
  /**
   * The plan scene of the level shown (also for the sheets: api.sceneFor). MW.685: a floor plan with plan regions is made once
   * at the view's range and once at each region's, then put together by outline (plan-regions.js).
   */
  function makeScene(o = {}) {
    const scene = oneScene(o);
    const regions = S.kind === 'plan' && !isDraftingId(S.callout) ? viewRange().regions || [] : [];
    if (!regions.length) return scene;
    const keep = { cut: S.cut, cutFor: S.cutFor, outlines: S.outlines, stairInfo: S.stairInfo }, parts = [];
    try {
      for (const r of regions) {
        S.regionRange = { cut: r.cut, top: r.top > 0 ? r.top : level()?.height || 3000, bottom: r.bottom, depth: r.depth };
        S.cutFor = null;
        cutPlan();
        parts.push({ pts: r.pts, scene: oneScene(o) });
      }
    } finally { delete S.regionRange; Object.assign(S, keep); }
    const out = mergeRegionScenes(scene, parts);
    if (out.wallEdges || parts.some((p) => p.scene.wallEdges)) {   // the walls' outline round both sides of an outline's edge: no line shows along it
      const kept = out.walls.filter((x) => !x.faded && !x.ht && x.seeAlpha == null);
      out.wallEdges = kept.length ? wallPlanEdges(kept) : null;
    }
    return out;
  }
  /** 0.13 MU.2: the second unit of the figures the view writes itself, or ''. */
  const dimAlt = () => altOf(null, S.data?.dimAlt, S.units);
  function oneScene(o = {}) {
    const vr = viewRange();
    setAnnoRatio(vr.scale || 0);   // 0.10 BK.10: plan symbols and tags of this view are sized for its scale
    if (isDraftingId(S.callout)) return draftingScene(vr);
    const walls = wallsHere().filter((w) => !hiddenOwn(vr, 'IfcWall', w.guid));
    S.outlines = wallOutlines(walls.map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix })));
    const k = kb(), own = ownKeys(), allOps = openingsHere(), ops = allOps.filter((o) => !hiddenOwn(vr, o.kind === 'window' ? 'IfcWindow' : 'IfcDoor', o.guid));
    const byWall = new Map([...walls, ...throughHere(vr.cut)].map((w) => [w.id, w]));
    let materials = null;
    try { materials = readMaterials(new ModelWriter(ed().W, ed().api, ed().mid)); } catch { /* F02: preserve unsupported library; envelope only. */ }
    const through = throughScene(vr, k, materials), cutThrough = through.filter((x) => x.as === 'cut');   // MW.321: 'cut' ones are drawn and picked as this level's own walls
    const scene = {
      through: through.filter((x) => x.as !== 'cut'),
      walls: [...wallPlanGraphics(walls, S.outlines, [...allOps, ...(S.data?.niches || []).filter((n) => n.storey === S.level)], materials, { detail: vr.detail || 'coarse', cutZ: vr.cut, scale: vr.scale || 50, keyBase: k, priority: S.layerPriority !== false, sketch: S.lodSketch !== false }), ...cutThrough],   // 0.9 WT.5: layer priority at junctions (Settings › BimCraft › Walls)
      symbols: ops.filter((o) => byWall.has(o.wall) && (!S.drag?.op || S.drag.op.guid !== o.guid)).map((o) => ({ key: k + o.id, guid: o.guid, opening: o.kind === 'window' ? 'window' : 'door', ...openingSymbol(o, byWall.get(o.wall)) })),   // opening: MW.222, the symbol legend
      rooms: hiddenOwn(vr, 'IfcSpace', '') ? [] : roomsScene(), dims: [],
      cut: (S.cut?.cut || []).filter((c) => !own.has(c.key)),
      below: (S.cut?.below || []).filter((c) => !own.has(c.key)),
      above: (S.cut?.above || []).filter((c) => !own.has(c.key)),
      cutZ: vr.cut, crop: vr.crop || null, ...(vr.phase ? { phaseView: vr.phase, phasePale: vr.pale === true } : {}), scale: vr.scale || 0, anno: sceneAnno(vr.scale || 0), detail: vr.detail || 'coarse',   // 0.6 DC.117: the view's crop region and scale (sheets, print)
    };
    // MW.246: the view's turn (degrees); the crop becomes a rectangle square to the page; a turned view marks true north
    scene.turn = turnOf(vr);
    scene.crop = viewCrop(scene.crop, scene.turn);
    if (vr.turnBy) scene.north = northHere().north;
    { const nh = northHere(); if (nh.set) scene.trueNorth = nh.north; }   // MW.318: a north arrow placed on a sheet for a view that is not turned (the automatic mark stays with scene.north)
    scene.graphicWarnings = scene.walls.filter(w => w.graphicWarning).map(w => w.guid);
    if (scene.graphicWarnings.length) host.status(t('model.pv.layers.unavailable'), true);
    if (S.kind === 'rcp') {
      // 0.6 DC.117, a ceiling plan: the walls cut at its height, no door or window symbols, no rooms or dimensions; what is above
      // the cut (ceilings, lights, beams) drawn solid and thin, as a plan draws what is below it
      Object.assign(scene, { kind: 'rcp', symbols: [], rooms: [], below: scene.above, above: [] });
    } else scene.symbols.push(...roofsScene());
    // the walls' outline as one: their joins (mitres, T ends) are not drawn, as on a drafted plan
    const pieces = scene.walls.flatMap((w) => w.pieces || []);
    if (pieces.length) scene.wallEdges = wallPlanEdges(scene.walls);
    if (S.kind !== 'rcp') try { const jw = new ModelWriter(ed().W, ed().api, ed().mid); joinPlanScene(scene, joinDrawPairs(jw), k); } catch (e) { console.warn('joins:', e); }   // MW.1531: i18n-ignore: a console note
    if ((S.dims || o.full) && S.kind !== 'rcp') scene.dims = wallDims(walls, S.outlines, ops, (mm) => fmtLen(mm, S.units), { own: S.data?.ownUnits?.byId.size ? dimOwn(S.units) : null, exteriorOf: (w) => (w.assembly || projectWallType(w.typeKey))?.exterior ?? true, from: MEASURE_FROM.includes(S.wallFrom) ? S.wallFrom : 'center' });   // 0.9 D3: what the Length field reads
    addAlt(scene.dims, dimAlt());
    stairsInfo(scene, vr);   // MW.81
    // MW.320: Sun shadows on a plan: the walls of the whole building thrown on the ground for the chosen date and time
    if (S.kind !== 'rcp') { try { scene.sunShadow = sunShadowsHere(); } catch (e) { scene.sunShadow = null; } }
    scene.full = !!o.full;   // MW.375: a sheet's or a full print's scene: no ghosts
    for (const x of exts) x.scene?.(scene);
    sayOnce(scene.dims);   // 0.13 MU.2: after every extension has had its say
    uprightScene(scene, scene.turn);   // MW.246: texts of symbols and labels read from the bottom or the right
    // MW.77: Annotations only, per open view and session only (anno-only.js): the model pass faded or out; sheets and exports ask for the full view
    if (!o.full) { const st = annoState(annoKey()); if (st.mode !== 'off') return displayShown(applyAnnoOnly(scene, st), vr); }
    return displayShown(structureShown(onlyShown(scene, vr)), vr);   // MW.314: the view's Structure switch (kept in the file, so a sheet and a PDF show it too)
  }
  /** MW.1649: a plan of chosen elements alone: nothing else the plan would add (other marks, grids, labels), and their overall sizes. */
  function onlyShown(scene, vr) {
    if (!vr?.onlySet) return scene;
    const k = kb(), out = onlyScene(scene, vr.onlySet, new Set([...vr.onlySet.ids].map((id) => k + id)));
    const kept = out.walls.filter((x) => !x.faded && !x.ht && x.seeAlpha == null);
    out.wallEdges = kept.some((w) => w.pieces?.length) ? wallPlanEdges(kept) : null;
    if (vr.overall) {
      try {
        const model = host.model(), ifc = host.ifc(), M = viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), storeyWorldMm(ed().placer(), S.level));
        const skip = new Set();
        for (const b of model.batches || []) for (const key of b.triIds || []) if (!vr.onlySet.ids.has(key - k)) skip.add(key);
        out.dims = [...out.dims, ...addAlt(overallPlanDims(modelTriangles(model, M, { skip }), vr.axis || [1, 0], (mm) => fmtLen(mm, S.units), out.dims.length > 0), dimAlt())];
      } catch (e) { console.error(e); }
    }
    return out;
  }
  /** MW.486 (view-display.js): halftone or see-through for picked elements or a category, in this view only (a sheet and a PDF draw the same). */
  function displayShown(scene, vr) {
    try {
      const d = vr?.display;
      if (!d || isEmptyDisplay(d)) return scene;
      const model = host.model(), api = host.ifc()?.api, base = model?.keyBase || 0, classOf = model?.classOf || new Map();
      const norm = (c) => String(c || '').replace(/StandardCase$|ElementedCase$/, '');
      const guidOfKey = (key) => { try { return api?.GetLine(model.modelID, key - base, false)?.GlobalId?.value || ''; } catch (e) { return ''; } };
      const who = (x) => {
        if (x.guid) return { guid: x.guid, category: x.opening === 'window' ? 'IfcWindow' : x.opening === 'door' ? 'IfcDoor' : 'IfcWall' };
        if (typeof x.key === 'number' && model) return { guid: guidOfKey(x.key), category: norm(classOf.get(x.key - base)) };
        return null;
      };
      const out = applyDisplayToScene(scene, d, who);
      if (out !== scene && out.wallEdges) { const kept = out.walls.filter((x) => !x.ht && x.seeAlpha == null); out.wallEdges = kept.length ? wallPlanEdges(kept) : null; }
      return out;
    } catch (e) { return scene; }
  }
  /** MW.314 (load-bearing.js): Structure, fade or hide the elements that carry no load; the outline of the joined walls is the kept walls'. */
  function structureShown(scene) {
    try {
      if (!host.ifc()) return scene;
      const w = new ModelWriter(ed().W, ed().api, ed().mid), mode = structureMode(w, annoKey());
      if (mode === 'off') return scene;
      const set = structureSet(w), model = host.model();
      if (model?.keyBase !== undefined) for (const g of [...set]) { const id = w.byGuid(g); if (id) set.add(model.keyBase + id); }   // cut parts are keyed by the model's own line numbers
      const out = applyStructure(scene, mode, set);
      if (out.wallEdges) { const kept = out.walls.filter((x) => !x.faded); out.wallEdges = kept.length ? wallPlanEdges(kept) : null; }
      return out;
    } catch (e) { return scene; }
  }
  /** MW.320: the site's place and true north in this level's plan axes, or null when the project has no place. */
  function sunSiteHere() {
    const w = new ModelWriter(ed().W, ed().api, ed().mid), found = siteOf(w.api, w.mid);
    if (!found || !Number.isFinite(found.lat) || !Number.isFinite(found.lon)) return null;
    return { lat: found.lat, lon: found.lon, tz: Math.round(found.lon / 15), north: northHere().north };
  }
  /** MW.320: the sun's shadow of the whole building for the switch on this plan, or null. opt = { when, tone, force } for a study's frame. */
  function sunShadowsHere(opt = null) {
    if (!opt?.force && !sunView(annoKey()).on) return null;
    const site = sunSiteHere(), model = host.model(), ifc = host.ifc();
    if (!site || !model || !ifc) return null;
    const lv = (S.data?.levels || []).find((l) => l.id === S.level), elevation = lv?.elevation || 0;
    const tag = model.modelID + ':' + S.level + ':' + model.batches.length + ':' + model.triangles + ':' + elevation;
    if (MS.sunSolids?.tag !== tag || MS.sunSolids.model !== model) {
      const M = viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), storeyWorldMm(ed().placer(), S.level));
      MS.sunSolids = { tag, model, solids: collectSolids(model, { M, elevation }) };
    }
    const footprints = [];
    for (const l of S.data?.levels || []) if (l.elevation > -1) for (const o of loopsOf(ed(), l.id)?.outlines || []) footprints.push(o.poly);
    return sunShadowScene({ site, solids: MS.sunSolids.solids, footprints, viewTop: elevation + (viewRange().cut || 1200), view: annoKey(), kernel: MS.sunKernel || null, ...(opt || {}) });
  }
  /**
   * MW.81: what the view says about stairs goes on the scene (scene.stairs); rsu-stairs.js stairScene draws each stair from it. The
   * view settings read S.stairInfo: how many stairs have no tread data (read from another program as a plain solid) and so stay as the model draws them.
   */
  function stairsInfo(scene, vr) {
    scene.stairs = cleanStairSettings(vr.stairs);
    S.stairInfo = { mode: stairDetailFor({ stairs: scene.stairs, scale: vr.scale }), noData: stairsNoData() };
  }
  /** Stairs in the model with no tread data (read from another program as a plain solid): the view's settings say they are drawn as the model has them. */
  function stairsNoData() {
    const model = host.model();
    if (!model?.classOf) return 0;
    const own = new Set();
    try { const w = ed().placer(); for (const st of readStairs(w)) { own.add(st.id); for (const p of st.parts || []) own.add(p); } } catch (e) { return 0; }
    let n = 0;
    for (const [id, cls] of model.classOf) if (/^ifcstair/i.test(String(cls)) && !own.has(id)) n++;
    return n;
  }
  /** MW.77: the key the view's Annotations only state is kept under (this session only). */
  const annoKey = () => (S.callout ? 'callout:' + S.callout : (S.kind === 'rcp' ? 'rcp:' : 'plan:') + S.level);
  /**
   * 0.7 BIM-MLWALL: walls of other levels that this plan cuts (a wall that starts below and runs up past this floor), drawn
   * in the same poché but lighter and never picked: they are edited on the level they start on. Joined outlines come from
   * that level's walls, doors and windows are taken out at this level's cut height.
   */
  function throughScene(vr, k, materials = null) {
    const D = S.data;
    if (!D?.levels || D.levels.length < 2) return [];
    // MW.321: the wall's own Show on levels / Drawn there as (else its type's, else all levels and lighter): a level left out shows nothing
    const looks = new Map();
    const list = wallsThrough(D.walls, D.levels, S.level, vr.cut).filter((w) => !hiddenOwn(vr, 'IfcWall', w.guid)).filter((w) => { const as = throughLook(w, w.assembly, S.level, D.levels); if (as) looks.set(w.guid, as); return !!as; });
    if (!list.length) return [];
    const lvl = new Map(D.levels.map((l) => [l.id, l])), here = lvl.get(S.level), outlines = new Map();
    for (const st of new Set(list.map((w) => w.storey))) for (const [g, poly] of wallOutlines(D.walls.filter((w) => w.storey === st).map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix })))) { outlines.set(g, poly); S.outlines.set(g, poly); }   // S.outlines too: the opening tools measure the face ends from it
    return list.map((w) => {
      const poly = outlines.get(w.guid) || [], rel = here.elevation + vr.cut - lvl.get(w.storey).elevation, as = looks.get(w.guid);
      if (as === 'cut' && poly.length) {   // the same path as this level's walls (fills, pens, layers); the joins stay the home level's
        const row = wallPlanGraphics([w], outlines, (D.openings || []).filter((o) => o.wall === w.id), materials, { detail: vr.detail || 'coarse', cutZ: rel, scale: vr.scale || 50, keyBase: k, priority: S.layerPriority !== false, sketch: S.lodSketch !== false })[0];
        if (row) return { ...row, as, from: lvl.get(w.storey).name, homeGuid: w.guid, homeLevel: w.storey };
      }
      return { as, key: k + w.id, guid: w.guid, poly, from: lvl.get(w.storey).name, pieces: poly.length ? wallPieces(w, poly, (D.openings || []).filter((o) => o.wall === w.id), rel) : [] };
    });
  }
  /** 0.14 MW.548: the plan through its phase view: what the Phases section shows (phases-ui.js), else the view template's own. */
  function phaseShown(scene) {
    const p = scene?.screenPhase || (scene?.phaseView ? { view: scene.phaseView, pale: scene.phasePale } : null);
    const shown = p ? phaseSceneOf(scene, p.view, { pale: p.pale === true, edges: wallPlanEdges }) : scene;
    const fh = typeof window !== 'undefined' && scene?.lookKey ? window.bimcraftViewFilters?.hiddenGuids?.(scene.lookKey) : null;   // MW.876: elements a Hidden view filter takes out
    const off = typeof window !== 'undefined' ? window.bimcraftLayerOffGuids : null;
    return layerSceneOf(shown, fh && fh.size ? new Set([...(off || []), ...fh]) : off, wallPlanEdges);   // 0.15 BK.128
  }
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-layers-off', () => { try { if (MS.pv) buildScene(); } catch (e) { console.error(e); } });
  function buildScene() {
    if (!MS.pv) return;
    const scene = phaseShown(makeScene());
    MS.pv.gridUnit = isMetric(S.units) ? 1000 : 304.8;
    MS.pv.setScene(scene);
    if (MS.pv.fitNext) { MS.pv.fitNext = false; ctx.fitPlan(); }   // MW.246: the view was turned: show all of it
    renderSchedule();
    MS.pv.setSelection(selectedKeys());
    drawOverlay();
  }
  const selectedKeys = () => [...(host.viewer()?.selection || [])];
  /** Room labels: every space of this level drawn over its room (name, area). */
  function roomsScene() {
    const k = kb(), out = [];
    for (const sp of (S.data?.derived?.spaces || []).filter((x) => x.storey === S.level)) {
      const loop = S.loops && loopAt(S.loops.rooms, sp.seed);
      if (!loop) continue;
      out.push({ key: k + sp.id, poly: loop.poly, at: labelPoint(loop.poly), label: [sp.name || sp.number, fmtArea(loop.area, S.units)] });
    }
    return out;
  }
  /** Roofs on this level: the eave (dashed) and the ridges and hips (thin), from the walls under them. */
  function roofsScene() {
    const k = kb(), out = [];
    for (const r of (S.data?.derived?.roofs || []).filter((x) => x.storey === S.level)) {
      const wl = S.data.levels.find((l) => l.guid === r.walls);
      if (!wl) continue;
      const loops = wl.id === S.level ? S.loops : loopsOf(ed(), wl.id);
      const o = roofOutline(r, loops);
      const plan = o && roofGeometry(o.poly, edgeKinds(o.poly, wallsOn(wl.id), r), { thickness: r.thickness, fascia: r.fascia, soffit: r.soffit });
      if (!plan || plan.error) continue;
      const eave = plan.eave.map((p, i) => [p[0], p[1], plan.eave[(i + 1) % plan.eave.length][0], plan.eave[(i + 1) % plan.eave.length][1]]);
      // 0.15 MW.613: the gutters on the plan: a line along each eave run, beyond the fascia, and a small square at each outlet
      const gut = r.gutters ? [...gutterRuns(plan, r.gutters).map((g) => {
        const off = ROOF_DEFAULTS.fasciaT + r.gutters.width / 2;
        return [g.a[0] + g.out[0] * off, g.a[1] + g.out[1] * off, g.b[0] + g.out[0] * off, g.b[1] + g.out[1] * off];
      }), ...outletPoints(plan, r.gutters).flatMap(({ c }) => { const h = r.gutters.pipeSize / 2; return [[c[0] - h, c[1] - h, c[0] + h, c[1] - h], [c[0] + h, c[1] - h, c[0] + h, c[1] + h], [c[0] + h, c[1] + h, c[0] - h, c[1] + h], [c[0] - h, c[1] + h, c[0] - h, c[1] - h]]; })] : [];
      out.push({ key: k + r.id, dashed: eave, thin: [...plan.ridge, ...gut], poly: plan.eave, roof: true });
    }
    return out;
  }

  return { turnOf, northHere, annoKey, refresh, level, levelAbove, wallsHere, wallsOn, throughHere, riseOver, viewRange, cutPlan, storeyWorldMm, makeScene, buildScene, phaseShown, selectedKeys, stairsNoData, sunShadowsHere, sunSiteHere };
}

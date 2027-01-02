/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-sheets.js: res-ui.js's 12 bindings for this topic, moved out of mountRes() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountRsuSheets(ctx) is called once by mountRes(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountRes() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { frameOf, stepsOf, piecesOf, addJog, removeJogs, moveJog } from './section-jog.js';
import { jogView, jogGrids, jogImages } from './section-jog-view.js';   // 0.14 MW.491: a jogged section is made piece by piece
import { readUnrolled, unrolled, unrolledSheetView } from './unrolled-model.js';   // MW.762
import { cutInput } from './unrolled-cut.js';   // MW.870
import { readColumns } from './model-columns.js';
import { readLimits, floodLines } from './model-site-limits.js';   // MW.577
import { elevationMarkerOf, sectionDir, changeSectionLine, sectionTitle, PAPERS, buildSet, setPdf, sheetSvg } from './res-sheets.js';
import { el } from './ui-util.js';
import { readIssues } from './issue-set.js';
import { lw } from './sheet-legend-words.js';   // MW.1609
import { readDrawnFloors } from './model-floors.js';
import { readDerived } from './model-slabs.js';
import { readAssemblies } from './wall-assemblies.js';   // MW.1029
import { isMetric } from './model-units.js';
import { projectName, schedNameKey } from './schedule-data.js';
import { readProjectInfo, infoMap } from './project-info.js';   // 0.13 MW.83: the project's information words for title blocks
import { officeStrip } from './office-bim.js';
import { viewerToPlan } from './model-plan.js';
import { modelTriangles, elevationDirs, projectView } from './res-views.js';
import { onlySet, overallNotes, readElementSheets, axonElements, partItems, partsTable, partsWords, categoryWords, linePart } from './element-sheet.js';   // MW.1649
import { drawnInput } from './sheet-drawn-data.js';   // MW.1507
import { viewSun } from './sun-shadows-views.js';   // MW.760
import { readMaterials } from './project-materials.js';
import { groundViewLayers } from './res-terrain.js';
import { toPlan as gridsToPlan, readGrids, gridsInView } from './model-grids.js';
import { openingFacts, nicheFacts, viewNotes, ROOM_SIDES, interiorView, openingTag } from './comforts-views.js';
import { addAlt, altOf } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { viewDimUnits } from './view-dim-units.js';
import { wallGeom } from './model-arcs.js';
import { readDrafting } from './drafting.js';
import { viewItemsDrafting } from './elev-draft.js';   // MW.689
import { readViewNotes, readViewDims, frameOf as viewFrame } from './elev-edit.js';
import { readCallouts } from './views-model.js';   // MW.1486
import { projectedRoot, calloutMarks, framedOnly } from './view-callouts.js';   // MW.1486
import { readDetailViews, detailFor } from './detail-view.js';   // FX.854
import { viewPlane, showDetail, shows } from './detail-view-draw.js';
import { markContext, readViewMarks, seenElements, placeMarks, viewMarkNotes, ratioOf } from './elev-marks.js';   // MW.712
import { projectedBox } from './projected-views.js';
import { viewContext, viewSettings, limitView, matchNotes } from './scope-views.js';   // MW.701: scope boxes, dependent views
import { annotationKey } from './view-copies.js';
import { sectionModel, straightElevationWidth } from './wall-section-graphics.js';
import { readCopies } from './view-copies.js';
import { viewHidden, hiddenInModel, withoutHidden } from './design-options.js';   // MW.286
import { views3dSheet, sectionPicture } from './sheet-3d.js';   // 0.14 MW.353: saved 3D views on sheets
import { readViews } from './views-bim.js';
import { overlayView3d, readKindTemplates } from './kind-template-store.js';   // MW.289
import { placedItems } from './model-move.js';
import { loopAt } from './model-rooms.js';
import { documentPages } from './assembly-schedule-layout.js';
import { merge as mergeCredits } from './report/credits.js';
import { printSheets } from './print-style.js';
import { docSource, projectUnits, calcRows } from './doc-template.js';   // MW.565
import { readProjectDefs } from './tags.js';
import { propertyIndex } from './ifc-props.js';
import * as WebIFC from './ifc/api.js';
import { readSheets, readSheetOrder } from './views-model.js';   // MW.269: your own sheets and the project's sheet order
import { sheetOrder } from './sheet-order.js';
import { askCadFormat } from './cad-export-ui.js';
import { projectSetups } from './export-setups-ui.js';   // MW.658
import { frameFor } from './export-setups.js';   // MW.707
import { handContext, handForView } from './hand-views.js';   // MW.69
import { cadFile, setCad, sheetAsCad, CAD_FORMATS } from './plan-cad.js';
import { zipStored } from './render/webm.js';   // MW.1144: sheets as laid out, one file each
import { labelPapers } from './paper-labels.js';
import { levelsWithShapes, framingLevels, planMatrix } from './imported-host.js';   // #1993: every level with something on it; framing plans
import { planCut } from './model-plan.js';
import { structureMode, structureKeys, applyStructureView } from './load-bearing.js';
import { linkViewGroups } from './link-look.js';   // MW.622: linked models in sections and elevations
import { applyDisplayToView } from './view-display.js';   // MW.486
import { phaseGuids, phaseView } from './phases.js';   // MW.548
import { withoutKeys } from './view-filters.js';   // MW.876
import { cleanPhaseView, phaseLook, phaseProjection } from './phase-scene.js';   // MW.548
import { mul4 } from './ifc-util.js';   // MW.623: the Structure switch in sections and elevations
import { mountSheetSets } from './sheet-sets-ui.js';   // MW.301: sheet sets, Publish and receipts
import { headBook, setHeadUse } from './anno-heads.js';   // MW.698: level and section heads
import { openHeadTypes, useOptions, writerOf } from './anno-heads-ui.js';
import { readViewSymbols, symbolLookup, turnGeometry } from './anno-symbols.js';   // MW.748

export function mountRsuSheets(mc) {
  const { R, t, L, writer, bandOf, groundLevel, creditsSchedule } = mc;

  // ---- section lines and sheets (RC.5) ----
  function sectionScene(scene) {
    const k = mc.A.kb();
    const refOf = (guid) => mc.A.ask('sheetRefText', 'section:' + guid) || '';   // MW.669: "view / sheet" once the view is on a sheet
    const headLabel = (sl) => { const ref = refOf(sl.guid); return ref ? [sl.name, ref] : [sl.name]; };
    let book = null;   // MW.698: a section type's heads replace the built-in marks
    try { if (R.secs.length) book = headBook(writerOf(mc.A)); } catch (e) { console.error(e); }
    const headAt = (sl, at, dir, head, extra = {}) => {
      const ref = mc.A.ask('sheetRefParts', 'section:' + sl.guid);
      (scene.heads ||= []).push({ key: k + sl.id, at, dir, head, fields: { Label: sl.name, Sheet: ref?.sheet ?? '', View: ref?.n ?? '' }, ...extra });
    };
    for (const sl of R.secs) {
      if (sl.storey !== mc.A.S.level || sl.hidden) continue;   // MW.1649: a line made for a sheet of chosen elements draws no mark
      const style = book?.section(sl.guid) || null;
      if (sl.kind === 'elevation') {   // 0.10 BT.10: an elevation marker — a circle with its number and a pointer the way it looks
        const { at: m, dir: d } = elevationMarkerOf(sl), n = [-d[1], d[0]], r = 300, ring = [];
        for (let i = 0; i < 24; i++) { const a0 = i * Math.PI / 12, a1 = (i + 1) * Math.PI / 12; ring.push([m[0] + Math.cos(a0) * r, m[1] + Math.sin(a0) * r, m[0] + Math.cos(a1) * r, m[1] + Math.sin(a1) * r]); }
        const tip = [m[0] + d[0] * 620, m[1] + d[1] * 620], p1 = [m[0] + d[0] * 150 + n[0] * 260, m[1] + d[1] * 150 + n[1] * 260], p2 = [m[0] + d[0] * 150 - n[0] * 260, m[1] + d[1] * 150 - n[1] * 260];
        const own = style && typeof style.start === 'object' ? style.start : null;   // MW.698: the start head stands for the marker's circle and number
        scene.symbols.push({ key: k + sl.id, legend: 'elevation', lines: [...(own ? [] : ring), [p1[0], p1[1], tip[0], tip[1]], [p2[0], p2[1], tip[0], tip[1]]], dashed: [], poly: [[m[0] - 320, m[1] - 320], [m[0] + 320, m[1] - 320], [m[0] + 320, m[1] + 320], [m[0] - 320, m[1] + 320]] });
        if (own) { headAt(sl, m, [0, 1], own, { centered: true }); continue; }
        scene.rooms.push({ key: k + sl.id, poly: [[m[0] - 250, m[1] - 250], [m[0] + 250, m[1] - 250], [m[0] + 250, m[1] + 250], [m[0] - 250, m[1] + 250]], at: m, label: [sl.name] });
        const ref = refOf(sl.guid);   // MW.669: under the marker's circle, on the side away from its pointer
        if (ref) { const off = r + 150 + Math.abs(d[0]) * 300; scene.rooms.push({ key: k + sl.id, at: [m[0] - d[0] * off, m[1] - d[1] * off], label: [ref] }); }
        continue;
      }
      const { dir, u } = sectionDir(sl), ext = 600;
      const a = [sl.a[0] - u[0] * ext, sl.a[1] - u[1] * ext], b = [sl.b[0] + u[0] * ext, sl.b[1] + u[1] * ext];
      const arrows = [], jogLines = [];
      if (sl.points) {   // MW.491: the line drawn with its steps; the heavy ends (the arrows) stand at the first and the last point
        const pts = [a, ...sl.points.slice(1, -1), b];
        for (let i = 1; i < pts.length; i++) jogLines.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]);
      }
      for (const e of [a, b]) { const tip = [e[0] + dir[0] * 500, e[1] + dir[1] * 500]; arrows.push([e[0], e[1], tip[0], tip[1]], [tip[0], tip[1], tip[0] - dir[0] * 160 + u[0] * 120, tip[1] - dir[1] * 160 + u[1] * 120], [tip[0], tip[1], tip[0] - dir[0] * 160 - u[0] * 120, tip[1] - dir[1] * 160 - u[1] * 120]); }
      scene.symbols.push({ key: k + sl.id, legend: 'section', lines: [...(jogLines.length ? jogLines : [[a[0], a[1], b[0], b[1]]]), ...arrows], dashed: [], poly: sl.points ? bandOf([a, ...sl.points.slice(1, -1), b], 150) : bandOf([a, b], 150) });
      for (const e of [a, b]) {
        const head = style ? (e === a ? style.start : style.end) : 'builtin';   // MW.698
        if (head === 'none') continue;
        if (head !== 'builtin') { const s = e === a ? -1 : 1; headAt(sl, e, [u[0] * s, u[1] * s], head); continue; }
        const c = [e[0] - dir[0] * 350, e[1] - dir[1] * 350]; scene.rooms.push({ key: k + sl.id, poly: [[c[0] - 250, c[1] - 250], [c[0] + 250, c[1] - 250], [c[0] + 250, c[1] + 250], [c[0] - 250, c[1] + 250]], at: c, label: headLabel(sl) }); }
    }
  }
  function sectionOverlay(o) {
    if (mc.A.S.tool === 'elevation') {   // 0.10 BT.10: where the marker stands, then the way it looks
      const ev = R.elv;
      if (ev.at) o.snap = ev.at;
      if (!ev.a) { if (ev.at) o.hud = { p: ev.at.p, text: t('res.elv.hud.a') }; return; }
      o.points.push(ev.a);
      if (ev.at) {
        const b = ev.at.p, d = [b[0] - ev.a[0], b[1] - ev.a[1]], L2 = Math.hypot(...d) || 1, u = [d[0] / L2, d[1] / L2], n = [-u[1], u[0]], tip = [ev.a[0] + u[0] * Math.max(L2, 620), ev.a[1] + u[1] * Math.max(L2, 620)];
        o.lines.push([ev.a[0], ev.a[1], tip[0], tip[1]], [tip[0], tip[1], tip[0] - u[0] * 200 + n[0] * 140, tip[1] - u[1] * 200 + n[1] * 140], [tip[0], tip[1], tip[0] - u[0] * 200 - n[0] * 140, tip[1] - u[1] * 200 - n[1] * 140],
          [ev.a[0] - n[0] * 500, ev.a[1] - n[1] * 500, ev.a[0] + n[0] * 500, ev.a[1] + n[1] * 500]);
        o.hud = { p: b, text: t('res.elv.hud.b') };
      }
      return;
    }
    if (mc.A.S.tool !== 'section') return;
    const sc = R.sec;
    if (sc.at) o.snap = sc.at;
    if (!sc.a) { if (sc.at) o.hud = { p: sc.at.p, text: t('res.sec.hud.a') }; return; }
    o.points.push(sc.a);
    if (sc.pts) {   // MW.491: a jogged line being drawn: what is placed, then the next point (a step, then a piece, as the click will be snapped)
      for (let i = 1; i < sc.pts.length; i++) { o.lines.push([sc.pts[i - 1][0], sc.pts[i - 1][1], sc.pts[i][0], sc.pts[i][1]]); o.points.push(sc.pts[i]); }
      const f = frameOf({ points: sc.pts }), cur = sc.pts[sc.pts.length - 1];
      if (sc.at && f) {
        const d = [sc.at.p[0] - cur[0], sc.at.p[1] - cur[1]], step = sc.pts.length % 2 === 0, v = step ? f.n : f.u, kk = d[0] * v[0] + d[1] * v[1];
        if (step || kk > 0) o.lines.push([cur[0], cur[1], cur[0] + v[0] * kk, cur[1] + v[1] * kk]);
        o.hud = { p: sc.at.p, text: t(step ? 'res.sec.hud.step' : 'res.sec.hud.piece') };
      }
      return;
    }
    if (sc.at) {
      const b = sc.at.p, d = [b[0] - sc.a[0], b[1] - sc.a[1]], L2 = Math.hypot(...d) || 1, n = [-d[1] / L2, d[0] / L2], m = [(sc.a[0] + b[0]) / 2, (sc.a[1] + b[1]) / 2];
      o.lines.push([sc.a[0], sc.a[1], b[0], b[1]], [m[0], m[1], m[0] + n[0] * 600, m[1] + n[1] * 600]);
      o.hud = { p: b, text: t('res.sec.hud.b') };
    }
  }
  function sectionProps(items, kit) {
    const sl = R.secs.find((x) => x.guid === items[0].guid);
    if (!sl) return null;
    const run = (ch) => mc.A.commit(changeSectionLine(sl.guid, ch), kit.one(sectionTitle(sl)));
    const nm = el('input', { type: 'text', className: 'bc-input', value: sl.name, maxLength: 8, 'data-mp-secname': '' });
    nm.addEventListener('change', () => { if (nm.value.trim()) run({ name: nm.value.trim() }); });
    kit.field(t('res.sec.label'), nm);
    kit.field(t('res.sec.look'), kit.button(t('res.sec.flip'), 'data-mp-secflip', () => run({ look: sl.look === 'left' ? 'right' : 'left' })));
    kit.field(t('res.sec.depth'), kit.lenInput(sl.depth, 'data-mp-secdepth', (mm) => run({ depth: mm }), { allowZero: true }), el('span', { className: 'bc-sub' }, ' ' + t('res.sec.depth.note')));
    if (sl.kind !== 'elevation') {   // MW.491: jogs — add one, slide each, remove them all
      const steps = stepsOf(sl);
      steps.forEach((st, i) => kit.field(t('res.sec.jogat', { n: i + 1 }), kit.lenInput(st.t, 'data-mp-secjog' + i, (mm) => jogDo(sl, 'move', { index: i, at: mm }))));
      kit.field(t('res.sec.jog'), kit.lenInput(R.jogSize, 'data-mp-secjogsize', (mm) => { R.jogSize = mm; }, { min: 100 }), kit.button(t('res.sec.jog.add'), 'data-mp-secjogadd', () => jogDo(sl, 'add', {})), el('span', { className: 'bc-sub' }, ' ' + t('res.sec.jog.note')));
      if (steps.length) kit.field(t('res.sec.jog.removeall'), kit.button(t('res.sec.jog.remove'), 'data-mp-secjogremove', () => jogDo(sl, 'remove', {})));
    }
    try {   // MW.698: the section type of this line
      const book = headBook(writerOf(mc.A));
      kit.field(t('heads.type.section'), kit.select(useOptions(t, book, 'section'), book.use.section[sl.guid] || '', 'data-mp-sectype', (v) => mc.A.commit(setHeadUse('section', [sl.guid], v), kit.one(sectionTitle(sl)))),
        kit.button(t('heads.open'), 'data-mp-headtypes', () => openHeadTypes(mc.A, { kind: 'section' })));
    } catch (e) { console.error(e); }
    kit.field(t('res.sh.title'), kit.button(t('res.sh.open'), 'data-mp-secsheets', () => openSheets()));
    return { title: sectionTitle(sl) };
  }
  R.jogSize = R.jogSize || 1500;
  /** MW.491: add a jog (at a plan point, else in the middle of the longest piece), slide one, or remove them all: one undo step. */
  function jogDo(sl, what, o) {
    let next = null;
    if (what === 'remove') next = removeJogs(sl);
    else if (what === 'move') next = moveJog(sl, o.index, o.at);
    else {
      let at = o.at;
      if (!at) { const pc = piecesOf(sl).reduce((m, x) => (x.t1 - x.t0 > m.t1 - m.t0 ? x : m)); at = (pc.t0 + pc.t1) / 2; }
      next = addJog(sl, at, R.jogSize);
    }
    if (!next) { mc.A.host.status(t('res.err.sectionjog'), true); return; }
    const pts = next.points || null;
    mc.A.commit(changeSectionLine(sl.guid, { points: pts, ...(pts ? {} : { a: next.a, b: next.b }) }), { label: t('res.sec.jog'), verb: t('model.verb.changed') });
  }
  // the right-click menu (Add a jog, Remove jogs) on a section line: the commands' buttons are off the screen, run by the input registry
  let jogAt = null, jogGuid = null;
  const jogBar = el('span', { className: 'visually-hidden', 'data-sec-jogs': '' }, ...['add', 'remove'].map((k) => {
    const b = el('button', { type: 'button', tabIndex: -1, 'data-sec-jog': k }, t('input.cmd.section.' + k + (k === 'add' ? 'jog' : 'jogs')));
    b.addEventListener('click', () => { const sl = R.secs.find((x) => x.guid === jogGuid); if (sl) jogDo(sl, k, k === 'add' ? { at: jogAt } : {}); });
    return b;
  }));
  queueMicrotask(() => mc.A?.root?.append(jogBar));   // the plan's API (mc.A) is set once mountRes returns: this ran at mount, A null, and the page did not start (2026-12-12)
  if (typeof window !== 'undefined') window.bimcraftSectionJog = {
    rclick(key) {
      const kb = mc.A.kb(), sl = R.secs.find((x) => x.kind !== 'elevation' && kb + x.id === key);
      jogGuid = sl ? sl.guid : null;
      if (!sl) return [];
      const lp = mc.A.S.last;
      jogAt = Array.isArray(lp?.raw) ? lp.raw : null;
      return ['section.addjog', ...(sl.points ? ['section.removejogs'] : [])];
    },
  };

  const paperNow = () => { let p = null; try { p = localStorage.getItem(mc.PAPER_KEY); } catch (e) { /* none */ } return PAPERS[p] ? p : (isMetric(mc.A.units()) ? 'a3' : 'tabloid'); };
  /** Every drawing of the set, from the model as it is now. */
  function makeSet(paper, tb = null) {
    const input = setInput();
    if (!input) return [];
    return sheetOrder(buildSet(input, { ...withProject(setOpts(paper), tb), legend: legendOn() }), orderNow());
  }
  // MW.1609: the legend sheet of the made set, on unless switched off in this browser
  const LEGEND_KEY = 'bimcraft-set-legend';
  const legendOn = () => { try { return localStorage.getItem(LEGEND_KEY) !== '0'; } catch (e) { return true; } };
  const orderNow = () => { try { const w = writer(); return w ? readSheetOrder(w) : null; } catch (e) { return null; } };   // MW.269
  /** #1995: makeSet a view at a time, giving the page back between views (a frame can paint, a click is heard); `progress({ done, total })`
   *  after each. The same steps in the same order as makeSet (setInputSteps), so the same sheets. `alive()` false: stop (→ null). */
  async function makeSetAsync(paper, { progress = () => {}, alive = () => true, own = false } = {}) {
    const steps = setInputSteps();
    let r;
    while (!(r = steps.next()).done) {
      progress(r.value);
      await new Promise((ok) => setTimeout(ok, 0));
      if (!alive()) return null;
    }
    if (!r.value) return [];
    if (own) return mc.A.ask('composeOwnSheets', r.value, withProject(setOpts(paper), null)) || [];   // MW.269 (already in the project's order)
    return sheetOrder(buildSet(r.value, { ...withProject(setOpts(paper), null), legend: legendOn() }), orderNow());
  }
  /** The project's title block (SC.7; `tb` = { use, project, client, drawnBy, revision, date, labels } from SuperCad Studio's export set) put into the set's own strip:
   *  with `use` the project's name and date take the place of the model's; without it they only fill what the model leaves empty. Client, drawn by and revision join the strip. */
  const withProject = (o, tb) => (!tb ? o : { ...o, project: (tb.use ? tb.project || o.project : o.project || tb.project) || '', date: (tb.use && tb.date) || o.date,
    strip: [...(o.strip || []), tb.client && `${tb.labels?.client || ''}: ${tb.client}`, tb.drawnBy && `${tb.labels?.drawn_by || ''}: ${tb.drawnBy}`, tb.revision && `${tb.labels?.revision || ''}: ${tb.revision}`].filter(Boolean) });
  // 0.10 BK.4 (the small-house run): the title block names the PROJECT (IfcProject's long name or name), as a new building's does; the file's name only when the project has none
  const infoWords = () => { try { const w = writer(); const t = mc.A.t; return w ? infoMap(readProjectInfo(w, { t: (k, en) => (t ? t(k) : en) }), { yes: t ? t('pi.yes') : 'Yes', no: t ? t('pi.no') : 'No' }) : {}; } catch (e) { return {}; } };
  const setOpts = (paper) => ({ info: infoWords(), paper, units: mc.A.units(), project: (() => { try { const w = writer(); return (w && projectName(w)) || ''; } catch (e) { return ''; } })() || String(mc.A.host.fileName?.() || '').replace(/\.ifc$/i, ''), date: new Date().toISOString().slice(0, 10), strip: (() => { try { const w = writer(); return w ? officeStrip(w) : []; } catch (e) { return []; } })() });
  /** What the sheets draw, from the model as it is now (refs: a level's / section line's GlobalId, a side, a schedule kind:
   *  0.6 DF.19's own sheets find their views by them). */
  /** 0.8 D8.8 round 5: the vertical pictures that face a view (picture-ui.js forView; their images are made by prepareSheet before the set is built). */
  function pictureViews(spec, base) {
    try { return window.bimcraftPicture?.forView?.({ ...spec, dzOf: (sid) => ((mc.A.S.data?.levels || []).find((l) => l.id === sid)?.elevation || 0) - (base?.elevation || 0) }) || []; } catch (e) { return []; }
  }
  /** 0.13 MU.2: the second unit of the figures in elevations and sections, or ''. */
  const dimAlt = () => altOf(null, mc.A.S.data?.dimAlt, mc.A.units());
  /** The dimensions placed in a view, as notes: each in the units of what it measures (0.13 MU.3: F = the view's plane, skip = what it does not show), then the second unit. */
  function viewDims(w, key, F, skip, fmt) {
    const list = readViewDims(w, key), unitOf = list.length ? viewDimUnits(F, mc.A.S.data, { skip }) : null;
    return addAlt(list.map((d) => ({ t: 'dim', a: d.a, b: d.b, off: d.off, text: unitFmt(unitOf(d), mc.A.units(), fmt)(d.len) })), dimAlt());
  }
  /** MW.762: every unrolled elevation of the model, its drawing made only when asked for. */
  function unrolledEntries(w) {
    let list = [];
    try { list = readUnrolled(w); } catch (e) { console.error(e); }
    return list.map((v) => ({ ref: v.id, title: v.name || t('model.un.name'), get view() {
      if (!this._view) {
        const units = mc.A.units(), U = unrolled(v, mc.A.S.data, { columns: readColumns(w), units, cut: v.cut ? cutInput(w) : null }), key = 'unrolled:' + v.id, fmt = (mm) => L(mm);
        const own = [...readViewNotes(w, key).map((n) => ({ t: 'text', x: n.x, y: n.y, s: n.text })), ...viewDims(w, key, { items: () => U }, null, fmt)];
        this._view = unrolledSheetView(U, { fmt, alt: dimAlt(), own, tag: (o, x, y) => openingTag(o, x, y, { unit: units }), floods: v.flood === false ? [] : unrolledFloods(w, U, fmt) });
      }
      return this._view;
    } }));
  }
  /** MW.577: the flood lines of an unrolled elevation: its y 0 is the elevation its level lines are measured from. */
  function unrolledFloods(w, U, fmt) {
    const l = U.levels?.[0], at = l && (mc.A.S.data?.levels || []).find((x) => x.id === l.id);
    if (!at) return [];
    try { return floodLines(readLimits(w).floods, at.elevation - l.y).map((f) => ({ t: 'flood', y: f.y, x0: 0, x1: U.length, text: t(f.free ? 'site.sl.line.free' : 'site.sl.line', { name: f.name || t('site.sl.flood'), height: fmt(f.level) }) })); } catch (e) { console.error(e); return []; }
  }
  function setInput() { const steps = setInputSteps(); let r; while (!(r = steps.next()).done); return r.value; }
  /** What the sheets draw, as steps: yields { done, total } after each level's plan, each elevation, each section and before the schedules;
   *  returns the input (or null). setInput runs it straight through; makeSetAsync gives the page back at each yield (#1995). */
  function* setInputSteps() {
    const model = mc.A.host.model(), ifc = mc.A.host.ifc?.(), w = writer();
    const levels = mc.A.S.data?.levels || [];
    if (!model || !ifc || !w || !levels.length) return null;
    const C = ifc.api.GetCoordinationMatrix(model.modelID);
    const k = mc.A.kb();
    model.groundLayers = R.terrain ? groundViewLayers(w, R.terrain, k + R.terrain.id) : null;   // MW.1535
    const skip = new Set();
    for (const fr of R.frames) for (const p of fr.parts) skip.add(k + p);   // framing has its own sheets; inside walls it only clutters
    const g = groundLevel() || levels[0];
    const Mg = viewerToPlan(C, w.storeyWorld(g.id));
    const els = modelTriangles(model, Mg, { skip });
    let cutMaterials = null;
    try { cutMaterials = readMaterials(w); } catch (e) { /* Layer diagnostics accompany envelope fallback. */ }
    // MW.286: each elevation and section leaves out the design options it does not show (its own choice per set, else the primary)
    const optOf = new Map();
    // 0.14 MW.548: the elements' phases by model key, read only when a view asks for a phase view
    let phByKey = null;
    const phases = () => {
      if (phByKey) return phByKey;
      phByKey = new Map();
      try { const g = phaseGuids(w); for (const [ph, list] of Object.entries(g)) for (const guid of list) { const id = w.byGuid(guid); if (id) phByKey.set(k + id, { ph, guid }); } } catch (e) { console.error(e); }
      return phByKey;
    };
    const opt = (set) => {
      const mode = cleanPhaseView(set.phase), pale = set.pale === true;
      const at = JSON.stringify([set.designChoice || {}, mode, pale, set.only || null]);
      if (!optOf.has(at) && set.only?.length) {   // MW.1649: a view of chosen elements alone: everything else is left out BEFORE projection
        let mine = { ids: new Set(), guids: new Set() };
        try { mine = onlySet(w, set.only); } catch (e) { console.error(e); }
        const has = (key) => mine.ids.has(key - k), keys = new Set(els.filter((e) => !has(e.key)).map((e) => e.key));
        optOf.set(at, { only: true, guids: { size: 1, has: (g) => !mine.guids.has(g) }, keys, skip: new Set([...skip, ...keys]), els: els.filter((e) => has(e.key)) });
      }
      if (!optOf.has(at)) {
        let guids = new Set();
        try { guids = viewHidden(w, set.designChoice); } catch (e) { console.error(e); }
        let keys = hiddenInModel(w, guids, k);
        if (mode !== 'all' && !pale && phases().size) {   // MW.548: what the phase view leaves out is not projected, so what stands behind it shows
          guids = new Set(guids); keys = new Set(keys);
          for (const e of els) if (phaseLook(mode, phases().get(e.key)?.ph) === 'hidden') { keys.add(e.key); const g0 = phases().get(e.key); if (g0) guids.add(g0.guid); }
        }
        optOf.set(at, { guids, keys, skip: keys.size ? new Set([...skip, ...keys]) : skip, els: keys.size ? els.filter((e) => !keys.has(e.key)) : els });
      }
      return optOf.get(at);
    };
    const sunOn = viewSun({ A: mc.A, model });   // MW.760: each elevation's and section's own sun shadow
    const sunSig = (set) => JSON.stringify([set.designChoice || {}, set.phase || '', set.pale === true]);
    const shownModel = (storey, set) => withoutHidden(sectionModel(w, storey, k), opt(set).guids);
    // MW.491: the section view of a line; a jogged line is made piece by piece (section-jog-view.js), each piece cut at its own start
    // MW.1609: the materials of the floors and roofs a section cuts, for the sheet's legend
    let matByKey = null;
    const cutMaterialNames = (view) => {
      if (!view?.cuts?.length) return view;
      if (!matByKey) {
        matByKey = new Map();
        try {
          const names = new Map((cutMaterials || []).map((m) => [m.id, m.name]));
          const put = (kind, list) => {
            const types = new Map(readAssemblies(w, kind).map((r) => [r.key, r.layers || []]));
            for (const e of list) { const used = [...new Set((types.get(e.typeKey) || []).map((l) => names.get(l.materialId)).filter(Boolean))].join(', '); if (used) for (const id of [e.id, ...(e.parts || [])]) matByKey.set(k + id, used); }
          };
          let drawnF = [], derived = { floors: [], roofs: [] };
          try { drawnF = readDrawnFloors(w); } catch (e) { /* none */ }
          try { derived = readDerived(w); } catch (e) { /* none */ }
          put('floor', [...drawnF, ...derived.floors]); put('roof', derived.roofs);
        } catch (e) { console.error(e); }
      }
      return matByKey.size ? { ...view, cuts: view.cuts.map((c) => (matByKey.has(c.key) && !c.layers ? { ...c, mat: matByKey.get(c.key) } : c)) } : view;
    };
    const secView = (sl, M, dir, o, set) => {
      const one = (at) => projectView(modelTriangles(model, M, { skip: opt(set).skip }), { dir, cut: { o: at }, far: sl.depth, ...shownModel(sl.storey, set), materials: cutMaterials, cutUse: set.cutPriority, detail: set.detail, scale: set.scale || 50, box: projectedBox(set), cue: set.depthCue });
      return cutMaterialNames((sl.points && jogView(sl, one, dir)) || one(o));
    };
    // MW.623: a view's Structure switch (kept in the file per view key): what carries no load is faded or left out of its lines and cut
    let structKeys = null;
    const structured = (view, key) => filterHidden(structuredOnly(view, key), key);
    // MW.876: a Hidden view filter leaves those elements' lines, cut and faces out of this view (what stands behind them is not revealed)
    const filterHidden = (view, key) => { try { const hk = globalThis.bimcraftViewFilters?.hiddenKeys?.(key); return hk && hk.size ? withoutKeys(view, hk) : view; } catch (e) { return view; } };
    const structuredOnly = (view, key) => { try { const mode = structureMode(w, key); if (mode === 'off') return view; structKeys = structKeys || structureKeys(w, model.keyBase || 0); return applyStructureView(view, mode, structKeys); } catch (e) { return view; } };
    // MW.486: the view's halftone and see-through (view-display.js), the last step: after hidden lines and cut priority; a linked model is not covered
    const whoIs = (key) => { try { const l = ifc.api.GetLine(model.modelID, key - (model.keyBase || 0), false); return { guid: l?.GlobalId?.value || '', category: String(model.classOf?.get(key - (model.keyBase || 0)) || '').replace(/StandardCase$|ElementedCase$/, '') }; } catch (e) { return null; } };
    const phased = (view, set) => (cleanPhaseView(set?.phase) === 'all' || !phases().size ? view : phaseProjection(view, (key) => phases().get(key)?.ph, set.phase, { pale: set.pale === true }));   // MW.548: pale and dashed, last
    const displayed = (view, set) => { try { return phased(set?.display ? applyDisplayToView(view, set.display, whoIs) : view, set); } catch (e) { console.error(e); return view; } };
    // MW.622: the loaded linked models, projected like the model (their own lines and cut, no hidden-line test against ours) and drawn as their look says in THIS view
    const linksNow = (() => { try { return window.bimcraftLinks?.api?.viewMatrices?.() || []; } catch (e) { return []; } })();
    const withLinks = (view, key, Mx, opts) => {
      if (!linksNow.length || !view || !key) return view;
      const lg = [], lc = [];
      let bb = view.bounds ? { ...view.bounds } : null;
      for (const L of linksNow) {
        if (L.hidden) continue;
        const look = L.look(key);
        if (!look.show) continue;
        let lv = null;
        try { lv = projectView(modelTriangles(L.model, mul4(Mx, L.rel), { skip: L.skip?.(key) }), { ...opts, res: 1000 }); } catch (e) { continue; }
        if (!opts.box && lv?.bounds) bb = bb ? { x0: Math.min(bb.x0, lv.bounds.x0), y0: Math.min(bb.y0, lv.bounds.y0), x1: Math.max(bb.x1, lv.bounds.x1), y1: Math.max(bb.y1, lv.bounds.y1) } : { ...lv.bounds };   // a model with nothing in this view: the link's own box frames it
        const g = linkViewGroups({ id: L.id, name: L.name }, look, lv, { classOf: L.model.classOf, keyBase: L.model.keyBase || 0, bounds: opts.box ? view.bounds : null });
        lg.push(...g.lines); lc.push(...g.cuts);
      }
      return lg.length || lc.length ? { ...view, ...(opts.box ? {} : { bounds: bb }), linkLines: lg, linkCuts: lc } : view;   // the view grows to hold the link, unless the view has a crop of its own
    };
    const input = { plans: [], rcps: [], elevations: [], sections: [], schedules: [], framing: [] };
    mc.interiorCtx.clear();
    input.unrolled = unrolledEntries(w);   // MW.762: unrolled elevations, drawn when a sheet shows one
    // #1993: every level with something on it gets its plan (a model opened from another program has no drawn walls: only the ground floor had one)
    const shaped = levelsWithShapes(model);
    const planLevels = levels.slice().filter((l) => (mc.A.S.data.walls || []).some((x) => x.storey === l.id) || l.id === g.id || shaped.has(l.id));
    const framed = framingLevels(model), frameLevels = levels.filter((l) => framed.has(l.id));
    const total = planLevels.length + frameLevels.length + Object.keys(elevationDirs).length + R.secs.length + 1;
    let done = 0;
    yield { done, total };
    for (const lv of planLevels) {
      const planScene = Object.assign(mc.A.sceneFor(lv.id), { lookKey: 'plan:' + lv.guid });
      { const mo = window.bimcraftMaps?.sheetOverlays?.(lv.guid); if (mo) planScene.overlays = mo; }   // 0.16 MW.1125: the map under this level's plan (made by prepareSheets)   // MW.63: lookKey = the view whose look it shows
      input.plans.push({ ref: lv.guid, title: t('res.sh.plan', { level: lv.name }), scene: planScene, sunScene: (at) => ({ ...planScene, sunShadow: mc.A.sunShadowAt(lv.id, { when: at }) }) });   // MW.320: sunScene = the same plan at another sun time
      yield { done: ++done, total };
      // 0.6 DC.117: its reflected ceiling plan, drawn only when a sheet shows it
      input.rcps.push({ ref: lv.guid, title: t('res.sh.rcp', { level: lv.name }), get scene() { return this._scene || (this._scene = Object.assign(mc.A.sceneFor(lv.id, 'rcp'), { lookKey: 'rcp:' + lv.guid })); } });
    }
    // #1993: a framing plan of each level with beams, members or columns: only those, seen from above (S-1xx sheets)
    input.framingPlans = [];
    const pm = planMatrix(model, ifc.api);
    for (const lv of frameLevels) {
      const keep = new Set(framed.get(lv.id)), skipNot = new Set();
      for (const b of model.batches || []) if (b.storey === lv.id) for (const key of b.elems?.ids || []) if (!keep.has(key)) skipNot.add(key);
      const M = pm(lv.id);
      if (M) {
        const c = planCut(model, { M, storey: lv.id, cutZ: 1e7, skip: skipNot, bottom: -1e7, depth: 0 });
        input.framingPlans.push({ ref: lv.guid, title: t('res.sh.framingplan', { level: lv.name }), scene: { kind: 'framing', walls: [], symbols: [], rooms: [], dims: [], cut: [], above: [], below: [...c.below].map(([key, segs]) => ({ key, segs })), scale: 0 } });
      }
      yield { done: ++done, total };
    }
    const drafted = (() => { try { return readDrafting(w); } catch (e) { console.error(e); return []; } })();   // MW.689: once for every view
    const hands = handContext(w);   // MW.69: the line style of each elevation and section
    // 0.6 DF.16: the building's grid lines seen end on, in the ground level's plan (the elevations' frame) or the section's level
    const book = (() => { try { return headBook(w); } catch (e) { console.error(e); return null; } })();   // MW.698
    const gridsOn = (storey) => { try { return gridsToPlan(w, storey, readGrids(w)).flatMap((x) => (x.own ? x.axes.map((a) => ({ ...a, style: book?.grid(a.tag) || undefined })) : x.axes)); } catch (e) { return []; } };
    const gAxes = gridsOn(g.id);
    // 0.6 round 2 (comforts-views.js): each elevation and section carries its notes — level marks, the heights between levels,
    // the building's width and the door / window tags on an elevation (`view.notes`, drawn by the sheets)
    const lvls = levels.map((l) => ({ name: l.name, elevation: l.elevation, head: book?.level(l.guid) || undefined }));   // MW.698
    const fmtN = (mm) => L(mm);
    const facts = (() => { try { return openingFacts(mc.A.S.data.openings || [], mc.A.S.data.walls || [], wallGeom).map((o) => { const lv = levels.find((l) => l.id === o.storey), dz = lv ? lv.elevation - g.elevation : 0; return { ...o, z0: o.z0 + dz, z1: o.z1 + dz }; }); } catch (e) { return []; } })();
    const factsOf = (guids) => (guids.size ? facts.filter((o) => !guids.has(o.guid) && !guids.has(o.wall)) : facts);   // MW.286
    const widthOn = (dir, guids) => { const r = [dir[1], -dir[0]], xs = []; for (const x of (mc.A.S.data.walls || []).filter((x) => !guids?.has(x.guid))) for (const q of [x.a, x.b]) xs.push(q[0] * r[0] + q[1] * r[1] - x.t / 2, q[0] * r[0] + q[1] * r[1] + x.t / 2); /* the outside faces (square walls exactly) */ return xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs) } : null; };
    const symGeom = symbolLookup(w);   // MW.748: annotation symbols placed in elevations and sections
    const symbolNotes = (key) => readViewSymbols(w, key).flatMap((s) => { const g = symGeom(s.family); return g ? [{ t: 'symbol', x: s.x, y: s.y, head: turnGeometry(g, s.rot) }] : []; });
    const planeOf = (key) => viewFrame(key, { levels: mc.A.S.data.levels, sections: R.secs, callouts: viewCallouts });
    const ownNotes = (key, set) => { try { return [...readViewNotes(w, key).map((n) => ({ t: 'text', x: n.x, y: n.y, s: n.text })), ...viewDims(w, key, planeOf(key), opt(set).guids, fmtN), ...symbolNotes(key)]; } catch (e) { return []; } };   // 0.9 SU.1123: notes and dimensions written in the view
    const floods = (() => { try { return readLimits(w).floods; } catch (e) { console.error(e); return []; } })();   // MW.577
    const floodsIn = (set) => (set.floodLine === false ? [] : floods);   // the view's own "Flood level lines"
    const noted = (view, ctx) => { try { return viewNotes(view, { ...ctx, levels: lvls, fmt: fmtN, alt: dimAlt(), unit: mc.A.units() }); } catch (e) { console.error(e); return []; } };
    // MW.712: the marks placed in the view; a door or window marked there does not get the elevation's own tag too
    const allMarks = (() => { try { return readViewMarks(w); } catch (e) { console.error(e); return []; } })();
    let markCtx = null;
    const unmarked = (list, drawn) => (drawn.length ? list.filter((o) => !drawn.some((n) => n.el === o.guid)) : list);   // only a mark really drawn replaces the tag
    const ownMarks = (key, view, set) => {
      const list = allMarks.filter((m) => m.view === key);
      if (!list.length) return [];
      try {
        const F = planeOf(key), gone = opt(set).guids;
        const seen = seenElements(F, mc.A.S.data, (markCtx ||= markContext(w)), { bounds: view.bounds }).filter((e) => !gone.has(e.guid));
        return viewMarkNotes(placeMarks(list, seen, markCtx, ratioOf(view)));
      } catch (e) { console.error(e); return []; }
    };
    // MW.701: a view that follows a scope box is cropped by it, and dependents meet in match lines
    let sv = null;
    try { sv = viewContext(w); } catch (e) { console.error(e); }
    const settingsOf = (key) => viewSettings(w, key, sv || undefined);
    let placed = null;
    // MW.1486: the callouts drawn on sections and elevations, and the sheets that name them
    const viewCallouts = (() => { try { return readCallouts(w); } catch (e) { console.error(e); return []; } })();
    const sheetsNow = () => { if (!placed) { try { placed = readSheets(w); } catch (e) { placed = []; } } return placed; };
    const calloutsOn = (view, key, set) => {
      const marks = calloutMarks(viewCallouts, key, sheetsNow(), set.noSheetRef === true, (n, sheet) => t('model.co.ref', { n, sheet }));
      if (marks.length) view.callouts = marks;
      return view;
    };
    const partName = (id) => {
      if (!placed) { try { placed = readSheets(w); } catch (e) { placed = []; } }
      const s = placed.find((x) => (x.views || []).some((v) => (v.kind === 'elevation' || v.kind === 'section') && v.ref === id));
      return s ? (s.number || s.title) : sv?.copies.find((c) => c.id === id)?.name || '';
    };
    const scoped = (view, key, base, set) => {
      if (!sv) return view;
      try {
        if (set.box && !set.miss) limitView(w, sv, view, base);
        const notes = matchNotes(w, sv, key, { bounds: view.bounds, ref: partName, text: (kind, fill) => t('model.split.match.' + kind, fill) });
        if (notes.length) view.notes = [...(view.notes || []), ...notes];
      } catch (e) { console.error(e); }
      return view;
    };
    for (const [side, dir] of Object.entries(elevationDirs)) {
      const make = (settings) => {
      const view = { ...projectView(opt(settings).els, { dir, box:projectedBox(settings), cue:settings.depthCue, scale:settings.scale||50, ...shownModel(g.id,settings) }), scale:settings.scale, grids: gridsInView(gAxes, dir) };
      if(settings.issue)view.warnings=[{reason:settings.issue}];
      view.images = pictureViews({ dir }, g);   // 0.8 D8.8 round 5
      view.hand = handForView(hands, 'elevation:' + side);
      view.lookKey = 'elevation:' + side;   // MW.63
      view.drafting = viewItemsDrafting(w, 'elevation:' + side, projectedBox(settings), drafted);   // MW.689
      const marked = ownMarks('elevation:' + side, view, settings);
      view.notes = [...noted(view, { kind: 'elevation', dir, base: g.elevation, floods: floodsIn(settings), openings: unmarked(factsOf(opt(settings).guids), marked), width: straightElevationWidth(shownModel(g.id,settings).walls,dir)||widthOn(dir, opt(settings).guids) }), ...ownNotes('elevation:' + side, settings), ...marked];   // 0.9 SU.1123: notes written in the view
      scoped(view, 'elevation:' + side, 'elevation:' + side, settings);
      calloutsOn(view, 'elevation:' + side, settings);
      return sunOn(displayed(structured(withLinks(view, view.lookKey, Mg, { dir, box: projectedBox(settings) }), view.lookKey), settings), { key: 'elevation:' + side, M: Mg, dir, skip: opt(settings).skip, sig: sunSig(settings) });
      };
      const own = settingsOf('elevation:' + side);
      input.elevations.push({ ref: side, title: t('res.sh.elev.' + side), view: make(own), viewFor: (phase, pale) => make({ ...own, phase, pale }) , uncropped: () => make({ ...own, crop: null, box: null, miss: false }) });   // MW.1043: the open view's Crop shows the whole drawing; never given to sheets
      yield { done: ++done, total };
    }
    for (const sl of R.secs) {
      if(!levels.some(l=>l.id===sl.storey)||![...sl.a,...sl.b,sl.depth].every(Number.isFinite)||Math.hypot(sl.b[0]-sl.a[0],sl.b[1]-sl.a[1])<100||sl.depth<0) {
        input.sections.push({ref:sl.guid,title:sectionTitle(sl),view:{bounds:null,warnings:[{reason:t('proj.section_invalid')}]}});
        yield { done: ++done, total };
        continue;
      }
      const M = viewerToPlan(C, w.storeyWorld(sl.storey));
      const { o, dir } = sectionDir(sl);
      const make = (settings) => {
      const view = { ...secView(sl, M, dir, o, settings), scale:settings.scale, groundY:g.elevation-(levels.find(l=>l.id===sl.storey)?.elevation??g.elevation), grids: sl.points ? jogGrids(sl, dir, gridsInView(gridsOn(sl.storey), dir)) : gridsInView(gridsOn(sl.storey), dir) };
      if(settings.issue)view.warnings.push({reason:settings.issue});
      const picsAt = (at) => pictureViews({ dir, o: at, guid: sl.guid }, levels.find((l) => l.id === sl.storey) || g);
      view.images = sl.points ? jogImages(sl, dir, picsAt) : picsAt(o);   // 0.8 D8.8 round 5
      view.hand = handForView(hands, 'section:' + sl.guid);
      view.lookKey = 'section:' + sl.guid;   // MW.63
      view.drafting = viewItemsDrafting(w, 'section:' + sl.guid, projectedBox(settings), drafted);   // MW.689
      view.notes = [...noted(view, { kind: 'section', dir, base: levels.find((l) => l.id === sl.storey)?.elevation || 0, floods: floodsIn(settings) }), ...ownNotes('section:' + sl.guid, settings), ...ownMarks('section:' + sl.guid, view, settings)];   // 0.9 SU.1123
      scoped(view, 'section:' + sl.guid, 'section:' + sl.guid, settings);
      calloutsOn(view, 'section:' + sl.guid, settings);
      // MW.1649: a view of chosen elements alone: no grids, pictures, level marks or linked models; their overall sizes
      if (settings.only) return displayed({ ...view, grids: [], images: [], drafting: [], notes: [...(settings.overall ? addAlt(overallNotes(view.bounds, fmtN), dimAlt()) : []), ...ownNotes('section:' + sl.guid, settings)] }, settings);
      return sunOn(displayed(structured(sl.points ? view : withLinks(view, view.lookKey, M, { dir, cut: { o }, far: sl.depth, box: projectedBox(settings) }), view.lookKey), settings), { key: 'section:' + sl.guid, M, dir, skip: opt(settings).skip, sig: sunSig(settings), line: { o, depth: sl.depth, jog: sl.points ? sl : null } });
      };
      const own = settingsOf('section:' + sl.guid);
      input.sections.push({ ref: sl.guid, ...(own.only && sl.hidden ? { placeOnly: true } : {}), title: (own.only && sl.hidden && { front: t('model.es.front'), side: t('model.es.side'), section: t('model.es.section') }[linePart(sl.name)]) || sectionTitle(sl), view: make(own), viewFor: (phase, pale) => make({ ...own, phase, pale }) , uncropped: () => make({ ...own, crop: null, box: null, miss: false }) });   // MW.1043
      yield { done: ++done, total };
    }
    // MW.1649: the angled line views and parts lists of the sheets of chosen elements (placed as a section and as a schedule)
    try {
      for (const rec of readElementSheets(w).values()) {
        if (rec.axon) input.sections.push({ ref: 'axon:' + rec.id, placeOnly: true, title: t('model.es.axon', { name: rec.title }), axon: rec.id, get view() {
          if (this._view) return this._view;
          const mine = opt({ only: rec.only }).els;
          return (this._view = { ...projectView(axonElements(mine, rec.down, rec.round), { dir: [0, 1] }), grids: [], notes: [], groundY: -1e12 });   // seen from above: no ground line
        } });
        if (rec.parts) input.schedules.push({ ref: 'parts:' + rec.id, placeOnly: true, ...partsTable(partItems(w, rec.only, els, { keyBase: k, fmt: fmtN, categoryName: categoryWords(t) }), partsWords(t)) });
      }
    } catch (e) { console.error(e); }
    // 0.9 D8.12-A: duplicated elevations and sections — the same drawing; an own copy with its own detail, scale and crop
    try {
      input.projCallouts = [];
      const details = (() => { try { return readDetailViews(w); } catch (e) { console.error(e); return new Map(); } })();   // FX.854
      const pseudo = viewCallouts.map((c) => { const root = projectedRoot(viewCallouts, c.id, new Set(R.secs.map((s) => s.guid))); return root ? { id: c.id, name: c.name, base: root.key, mode: 'callout', crop: c.crop } : null; }).filter(Boolean);   // MW.1486
      for (const cp of [...readCopies(w).filter((c) => /^(elevation|section):/.test(c.base)), ...pseudo]) {
        const [kind, ref] = cp.base.split(':'), co = cp.mode === 'callout', mine = co ? 'callout:' + cp.id : null;
        const set = settingsOf('callout:' + cp.id), dep = cp.mode === 'dependent';
        const shared = dep && sv ? annotationKey(sv.copies, cp.id) : null;   // MW.701: a dependent shows its parent's notes, look and line style
        // FX.854: a callout that shows a detail file: its drawing in place of the model's, under the view's own notes and drafting
        const kept = details.size ? detailFor(details, cp.id, { callouts: viewCallouts, copies: sv?.copies || [] }) : null, plane = kept && viewPlane(w, cp.base, { levels, sections: R.secs });
        const detailed = (view, set) => {
          const crop = set.crop || kept?.crop;
          if (!plane || !shows(kept, plane, crop)) return null;
          const v = showDetail(view, kept, plane, crop, set.detail);
          return v.fromDetail.stale ? { ...v, notes: [...(v.notes || []), { t: 'text', x: v.bounds.x0, y: v.bounds.y1, s: t('detailview.stale.' + v.fromDetail.stale, { file: kept.file }) }] } : v;
        };
        if (kind === 'elevation') {
          const dir = elevationDirs[ref];
          if (!dir) continue;
          const make = (set) => {
          const view = { ...projectView(opt(set).els, { dir, box: projectedBox(set), cue: set.depthCue, scale: set.scale || 50, ...shownModel(g.id, set) }), scale: set.scale, grids: gridsInView(gAxes, dir) };
          view.drafting = viewItemsDrafting(w, mine || cp.base, projectedBox(set), drafted);   // MW.689: a duplicate shows its source's drafting
          const marked = dep || co ? ownMarks(mine || cp.base, view, set) : [];
          view.notes = noted(view, { kind: 'elevation', dir, base: g.elevation, floods: floodsIn(set), openings: unmarked(factsOf(opt(set).guids), marked), width: straightElevationWidth(shownModel(g.id, set).walls, dir) || widthOn(dir, opt(set).guids) });
          if (dep || co) view.notes.push(...ownNotes(mine || cp.base, set), ...marked);
          view.hand = handForView(hands, shared || 'callout:' + cp.id);
          view.lookKey = shared || (cp.mode === 'own' ? 'callout:' + cp.id : cp.base);   // MW.63: an own copy has its own look; a linked one shows its source's
          if (co) { framedOnly(view, cp.crop); calloutsOn(view, mine, set); } else scoped(view, 'callout:' + cp.id, cp.base, set);
          const own = detailed(view, set);   // FX.854
          if (own) return own;
          return sunOn(displayed(structured(withLinks(view, view.lookKey, Mg, { dir, box: projectedBox(set) }), view.lookKey), set), { key: 'elevation:' + cp.id, M: Mg, dir, skip: opt(set).skip, sig: sunSig(set) });
          };
          (co ? input.projCallouts : input.elevations).push({ ref: cp.id, title: cp.name, ...(co ? { projected: 'elevation' } : {}), view: make(set), viewFor: (phase, pale) => make({ ...set, phase, pale }) });
        } else {
          const sl = R.secs.find((x) => x.guid === ref);
          if (!sl || !levels.some((l) => l.id === sl.storey)) continue;
          const M = viewerToPlan(C, w.storeyWorld(sl.storey));
          const { o, dir } = sectionDir(sl);
          const make = (set) => {
          const view = { ...secView(sl, M, dir, o, set), scale: set.scale, groundY: g.elevation - (levels.find((l) => l.id === sl.storey)?.elevation ?? g.elevation), grids: sl.points ? jogGrids(sl, dir, gridsInView(gridsOn(sl.storey), dir)) : gridsInView(gridsOn(sl.storey), dir) };
          view.drafting = viewItemsDrafting(w, mine || cp.base, projectedBox(set), drafted);   // MW.689
          view.notes = noted(view, { kind: 'section', dir, base: levels.find((l) => l.id === sl.storey)?.elevation || 0, floods: floodsIn(set) });
          if (dep || co) view.notes.push(...ownNotes(mine || cp.base, set), ...ownMarks(mine || cp.base, view, set));
          view.hand = handForView(hands, shared || 'callout:' + cp.id);
          view.lookKey = shared || (cp.mode === 'own' ? 'callout:' + cp.id : cp.base);   // MW.63: an own copy has its own look; a linked one shows its source's
          if (co) { framedOnly(view, cp.crop); calloutsOn(view, mine, set); } else scoped(view, 'callout:' + cp.id, cp.base, set);
          const own = detailed(view, set);   // FX.854
          if (own) return own;
          return sunOn(displayed(structured(sl.points ? view : withLinks(view, view.lookKey, M, { dir, cut: { o }, far: sl.depth, box: projectedBox(set) }), view.lookKey), set), { key: 'section:' + cp.id, M, dir, skip: opt(set).skip, sig: sunSig(set), line: { o, depth: sl.depth, jog: sl.points ? sl : null } });
          };
          (co ? input.projCallouts : input.sections).push({ ref: cp.id, title: cp.name, ...(co ? { projected: 'section' } : {}), view: make(set), viewFor: (phase, pale) => make({ ...set, phase, pale }) });
        }
      }
    } catch (e) { console.error(e); }
    // 0.6 round 2 (comforts-views.js): every room's four walls as interior elevations, made only when a sheet shows one
    input.interiors = [];
    for (const sp of mc.A.S.data.derived?.spaces || []) {
      const i = levels.findIndex((l) => l.id === sp.storey), lv = levels[i];
      if (!lv) continue;
      const height = levels[i + 1] ? levels[i + 1].elevation - lv.elevation : lv.height, name = [sp.number, sp.name].filter(Boolean).join(' ');
      const ctx = () => {
        if (mc.interiorCtx.has(lv.id)) return mc.interiorCtx.get(lv.id);
        const pl = w.placements();
        const its = placedItems(w, lv.id).map((p) => ({ tag: p.itemNumber, at: [p.x, p.y], z: p.z, h: Number(pl.find((r) => r.id === p.id)?.equipment?.Height || 0) * w.unitMm || 900 }));
        const r = { els: modelTriangles(model, viewerToPlan(C, w.storeyWorld(lv.id)), { skip }), its, loops: mc.A.loopsOf(lv.id) };
        mc.interiorCtx.set(lv.id, r);
        return r;
      };
      for (const side of ROOM_SIDES) input.interiors.push({ ref: sp.guid + ':' + side, title: t('comforts.ie.title', { room: name, side: t('comforts.ie.side.' + side) }), get view() {
        if (this._view) return this._view;
        const c = ctx(), loop = loopAt(c.loops.rooms, sp.seed);
        const v = loop ? interiorView(c.els, { poly: loop.poly, name }, side, { height }) : { bounds: null };
        if (loop) v.notes = noted(v, { kind: 'interior', roomUnits: sp.ownUnits, openings: facts.filter((o) => o.storey === lv.id).map((o) => { const dz = lv.elevation - g.elevation; return { ...o, z0: o.z0 - dz, z1: o.z1 - dz }; }), niches: nicheFacts((mc.A.S.data.niches || []).filter((n) => n.storey === lv.id), mc.A.S.data.walls || [], wallGeom), items: c.its });
        if (loop) v.hand = handForView(hands, 'plan:' + lv.guid);   // MW.1143: a room's elevations are drawn as its level's plan is (ruled when the plan is)
        return (this._view = v);
      } });
    }
    const sch = mc.A.schedules?.() || {};
    yield { done: ++done, total };
    const schTitle = { lumber: t('res.fr.sch.lumber'), devices: t('res.el.sch.devicesched'), circuits: t('res.el.sch.circuitsched'), panels: t('res.el.sch.panelsched') };
    for (const kind of ['doors', 'windows', 'walls', 'rooms', 'devices', 'circuits', 'panels', 'lumber']) if (sch[kind]?.rows?.length)   // 0.10 BK.129: Walls by type too, so a sheet's wall lengths and areas follow the model like its plan
      input.schedules.push({ ref: kind, ...sch[kind], title: sch[kind].title || schTitle[kind] || t(schedNameKey(kind)) });   // 0.10 BK.4 (the small-house run): a schedule that comes with an empty title still gets its heading on the sheet
    // 0.15 MW.860: the Furniture schedule can be placed on a sheet (placeOnly: the made set of sheets stays as it was)
    if (sch.furniture?.rows?.length) input.schedules.push({ ref: 'furniture', ...sch.furniture, title: sch.furniture.title || t('model.sch.furniture'), placeOnly: true });
    // MW.452: the gas pipe sizes table can be placed on a sheet (placeOnly: the made set of sheets stays as it was)
    if (sch.gas?.rows?.length) input.schedules.push({ ref: 'gas', ...sch.gas, title: sch.gas.title || t(schedNameKey('gas')), placeOnly: true });
    // 0.14 MW.326: the Envelope schedule (worked out from the loads) can be placed on a sheet (placeOnly: the made set of sheets stays as it was)
    if (sch.envelope?.rows?.length) input.schedules.push({ ref: 'envelope', ...sch.envelope, title: sch.envelope.title || t(schedNameKey('envelope')), placeOnly: true });
    // MW.1288: the two Room loads schedules can be placed on a sheet, made from the loads as last worked out (placeOnly: the made set of sheets stays as it was)
    for (const kind of ['roomloads', 'roomloadsdetail']) if (sch[kind]?.rows?.length) input.schedules.push({ ref: kind, ...sch[kind], title: sch[kind].title || t(schedNameKey(kind)), placeOnly: true });
    // 0.14 MW.339: the deliverables list and matrix can be placed on a sheet (placeOnly)
    for (const kind of ['deliverables', 'deliverablesmatrix']) if (sch[kind]?.rows?.length) input.schedules.push({ ref: kind, ...sch[kind], placeOnly: true });
    // MW.203: a saved set-up with formula columns can be placed on a sheet (placeOnly: the made set of sheets stays as it was)
    for (const [kind, sc] of Object.entries(sch)) if (kind.startsWith('setup:') && (sc.setup?.formulas?.length && sc.rows.length || sc.setup?.layout?.filters?.length)) input.schedules.push({ ref: kind, ...sc, ...(sc.setup?.layout?.filters?.length ? { foot: sc.note } : {}), placeOnly: true });   // MW.1259: and one with a filter (also when it lists no row now), said under the table
    for (const [kind,key] of [['assemblies','assemblies'],['materialLegend','materials']]) if(sch[kind]) input.schedules.push(...documentPages(sch[kind],key));
    // the Library credits: a schedule like the others, so it is on the set's schedule sheet and can be placed on any sheet, and it is made again from the model each time
    try {
      const creditItems = mergeCredits([w.libraryCredits()]);
      if (creditItems.length) input.schedules.push(creditsSchedule(creditItems, t));
    } catch (e) { console.error(e); }
    for (const fr of R.frames) if (fr.kind === 'wall' && fr.wallPieces?.pieces?.length) { const wall = mc.A.S.data.walls.find((x) => x.guid === fr.host); input.framing.push({ title: t('res.sh.framewall', { len: L(wall?.len || 0), level: levels.find((l) => l.id === fr.storey)?.name || '' }), pieces: fr.wallPieces.pieces }); }
    // 0.14 MW.353: the saved 3D views a sheet can hold; each is drawn only when a sheet asks for it
    try {
      const canvas = [...mc.A.root.querySelectorAll('canvas')].find((c) => c.viewer);
      let pix = null;
      const phased = (v) => { try { pix = pix || propertyIndex(WebIFC, ifc.api, model.modelID, model); const r = phaseView(pix, v.phase); return { show: r.show, ghost: v.pale === true || r.ghost.length > 0 }; } catch (e) { console.error(e); return null; } };   // MW.548
      input.views3d = views3dSheet({ phased, viewer: canvas?.viewer, views: readViews(w.api, w.mid).views.map(((kt) => (v) => overlayView3d(v, kt))(readKindTemplates(w))), C: canvas?.frameC?.() || [...ifc.api.GetCoordinationMatrix(model.modelID)], crop: typeof window !== 'undefined' ? window.bimcraftCloudPreview : null, explode: canvas?.explodePicture, section: canvas?.viewer ? sectionPicture(canvas.viewer) : null, design: (v) => hiddenInModel(w, viewHidden(w, v.designChoice), model.keyBase || 0) });   // MW.1631
    } catch (e) { console.error(e); input.views3d = []; }
    // MW.565: a calculation block's lines worked out against this model by the document calc function, each time a sheet is drawn
    let calcIx = null;   // built the first time a block needs it, from the model as it is now (a new sheet input is made on every open and print)
    input.calcRun = (text) => {
      if (!calcIx) calcIx = [propertyIndex(WebIFC, ifc.api, model.modelID, model), propertyIndex(WebIFC, ifc.api, model.modelID, model, { spaces: true })];
      let defs = [];
      try { defs = readProjectDefs(w); } catch (x) { defs = []; }
      const calc = () => { try { const c = window.ccCalc?.calcs; if (!c) return null; const eng = c.clone(); eng.load(null, { quiet: true }); return eng; } catch (x) { return null; } };
      return calcRows(text, docSource({ ixs: calcIx, defs, units: projectUnits(ifc.api, model.modelID), unitMm: w.unitMm || 1, calc }));
    };
    try { input.issues = readIssues(w).issues; } catch (e) { input.issues = []; }   // MW.1029: the title block's revision rows read the recorded issues
    try { drawnInput(w, mc.A.ed(), input, { t, units: mc.A.units() }, { fromAbove: (keys) => fromAbove(model, pm, levels, keys) }); } catch (e) { console.error(e); }   // MW.1507: site and roof plans, build-ups, building data
    return input;
  }
  /** MW.1507: the rooms with their level's name, for the stage list's ticks. */
  const roomList = async () => { await modelReady(); const w = writer(), ed = mc.A.ed(); if (!w || !ed) return []; const out = drawnInput(w, ed, { schedules: [] }, { t, units: mc.A.units() }, { roomsOnly: true }); return out.rooms.map((r) => ({ ...r, level: out.levelNames[r.level] })); };
  let shs = null;
  /** MW.1507: some elements (chimneys) seen from above, as flat line segments [x1, y1, x2, y2, …] for the roof plan. */
  function fromAbove(model, pm, levels, keys) {
    const want = new Set(keys.map((id) => id + (model.keyBase || 0))), out = [];
    for (const lv of levels) {
      const skip = new Set();
      let mine = false;
      for (const b of model.batches || []) if (b.storey === lv.id) for (const key of b.elems?.ids || []) { if (want.has(key)) mine = true; else skip.add(key); }
      const M = mine && pm(lv.id);
      if (M) for (const segs of planCut(model, { M, storey: lv.id, cutZ: 1e7, skip, bottom: -1e7, depth: 0 }).below.values()) for (const v of segs) out.push(v);
    }
    return out;
  }
  // MW.1300: a saved set or line reloads the model. Drawing waits for it, and starts again when the model changes under it (a writer of the old one reads nothing).
  const reloading = () => mc.A.S.busy || mc.A.S.reloading || mc.A.S.queue?.length || !mc.A.ed();
  const modelReady = async () => { for (let i = 0; i < 1200 && reloading(); i++) await new Promise((ok) => setTimeout(ok, 100)); };
  const drawOwnSheets = async () => {
    for (let n = 0; n < 12; n++) {
      await modelReady();
      const mid = mc.A.ed()?.mid, made = await makeSetAsync(paperNow(), { own: true, alive: () => !reloading() && mc.A.ed().mid === mid });
      if (made) return made;
    }
    return [];
  };
  function openSheets() {
    const dlg = mc.A.root.querySelector('[data-res-sheets-dlg]');
    if (!dlg) return;
    const list = dlg.querySelector('[data-res-shlist]'), view = dlg.querySelector('[data-res-shview]'), paperSel = dlg.querySelector('[data-res-shpaper]');
    if (!dlg.dataset.bound) {
      dlg.dataset.bound = '1';
      dlg.querySelector('[data-res-shclose]')?.addEventListener('click', () => dlg.close());
      // MW.301: the Sets and Publish page of this dialog
      shs = mountSheetSets({ dlg, t, R, host: mc.A.host, writer, paperNow, units: () => mc.A.units(),
        commit: (op, label) => mc.A.commit(op, { label, verb: t('model.verb.changed') }),
        // MW.1790: the drawings check of the page: where "Go to" and "Place the view on a sheet" lead
        ed: () => mc.A.ed(),
        problems: () => window.ccProblems,
        goTo: async (f) => {
          dlg.close();
          const api = window.bimcraftViews?.api;
          if (!api) return;
          if (f.rule === 'scale-differs') { api.openSheet(f.sheet, { flash: f.viewIndex }); return; }
          api.openPlacedView(f.sheet, f.viewIndex);
          await modelReady();
          setTimeout(() => {
            try {
              const w = writer(), keys = f.about.map((g) => w.byGuid(g)).filter(Boolean).map((id) => mc.A.kb() + id);
              if (keys.length) mc.A.host.select(keys);
            } catch (e) { console.error(e); }
          }, 150);
        },
        placeSheet: (f) => { dlg.close(); window.bimcraftViews?.api?.openSheet(f.fix.sheet); },
        openingKinds: () => new Map((mc.A.S.data?.openings || []).map((o) => [o.guid, o.kind])),
        ready: () => modelReady(),
        ownSheets: () => drawOwnSheets(),
        rooms: () => roomList(),
        refill: () => dlg.querySelector('[data-res-shwhich]')?.onchange?.(),
        setups: () => projectSetups(mc.A).list(),   // MW.707: a CAD publish takes an export setup too
        input: async () => { const steps = setInputSteps(); let r; while (!(r = steps.next()).done) await new Promise((ok) => setTimeout(ok, 0)); if (r.value) mc.A.ask('sheetExtras', r.value); return r.value; } });
      dlg.querySelector('[data-res-shsets]')?.addEventListener('click', () => shs.show(!shs.shown()));
      dlg.addEventListener('close', () => shs.show(false));
      paperSel?.addEventListener('change', () => { try { localStorage.setItem(mc.PAPER_KEY, paperSel.value); } catch (e) { /* this tab */ } fill(); });
      // FX.1297 (SuperCad Studio, s-2912): "Review in Markup" hands the same PDF set to the window that hosts this page (window.ccSheetsReview, set by SuperCad Studio); the button shows only there
      const rv = dlg.querySelector('[data-res-shmarkup]');
      if (rv) { rv.hidden = typeof window.ccSheetsReview !== 'function'; rv.addEventListener('click', async () => {
        if (!R.sheets?.length || typeof window.ccSheetsReview !== 'function') return;
        const base = String(mc.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
        dlg.close();
        try { await window.ccSheetsReview({ name: base + ' \u2014 ' + t('res.sh.set') + '.pdf', bytes: setPdf(printSheets(R.sheets), { paper: paperNow(), title: base }), sheets: R.sheets.map((x) => ({ number: x.number, title: x.title })) }); } catch (e) { console.error(e); mc.A.host.status(t('res.sh.failed', { why: e.message || e }), true); }
      }); }
      dlg.querySelector('[data-res-shpdf]')?.addEventListener('click', () => {
        if (!R.sheets?.length) return;
        const base = String(mc.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
        mc.A.host.download(base + ' — ' + t('res.sh.set') + '.pdf', setPdf(printSheets(R.sheets), { paper: paperNow(), title: base }), 'application/pdf');   // i18n-ignore: a file name
        mc.A.host.status(t('res.sh.done', { n: R.sheets.length }));
      });
      // SU.1994: every plan, elevation and section of the set in one DWG or DXF, at true size (plan-cad.js setCad), the views made a step at a time (#1995)
      dlg.querySelector('[data-res-shcad]')?.addEventListener('click', async () => {
        const setups = projectSetups(mc.A);   // MW.658
        const layout = { chosen: 'true' };   // MW.1144: or each sheet as laid out, at paper size
        const fmt = await askCadFormat(mc.A.root, { setups, layout, unit: t(isMetric(mc.A.units()) ? 'cad.unit.mm' : 'cad.unit.in'), title: t('cad.set.ask'), note: t('cad.set.note', { unit: t(isMetric(mc.A.units()) ? 'cad.unit.mm' : 'cad.unit.in') }) + (window.bimcraftPens?.anyHand?.() ? ' ' + t('cad.hand') : '') });   // MW.69
        if (!fmt) return;
        if (layout.chosen === 'paper') {   // MW.1144: the sheets as they are laid out: a file each (a zip for more than one)
          try {
            if (!R.sheets?.length) return;
            const setup = setups.chosen, base = String(mc.A.host.fileName?.() || 'model').replace(/\.ifc$/i, ''), ext = CAD_FORMATS[fmt].ext, c = {};
            const files = R.sheets.map((s) => {
              const f = cadFile(sheetAsCad(s, { units: mc.A.units(), setup }), fmt, setup);
              for (const [k, n] of Object.entries(f.report.counts)) if (k === 'pictures' || k === 'svg-title' || k === 'crop') c[k] = (c[k] || 0) + n;
              return { name: (s.number + ' - ' + s.title).replace(/[\\/:*?"<>|]+/g, '-') + '.' + ext, data: f.bytes, mime: f.mime };   // i18n-ignore: a file name
            });
            if (files.length === 1) mc.A.host.download(base + ' \u2014 ' + files[0].name, files[0].data, files[0].mime);
            else mc.A.host.download(base + ' \u2014 ' + t('res.sh.set') + '.zip', zipStored(files.map((f) => ({ name: f.name, data: f.data }))), 'application/zip');   // i18n-ignore: a file name
            const left = [c.pictures && t('cad.left.pictures', { n: c.pictures }), c['svg-title'] && t('cad.left.svgtitle', { n: c['svg-title'] }), c.crop && t('cad.left.crop')].filter(Boolean);
            mc.A.host.status(t('cad.sheets.done', { n: files.length, format: CAD_FORMATS[fmt].label }) + (left.length ? ' ' + t('cad.left', { what: left.join(', ') }) : ''));
          } catch (e) { console.error(e); mc.A.host.status(t('cad.failed', { msg: e.message }), true); }
          return;
        }
        try {
          const steps = setInputSteps();
          let r;
          while (!(r = steps.next()).done) { if (r.value) mc.A.host.status(t('cad.set.busy', r.value)); await new Promise((ok) => setTimeout(ok, 0)); }
          const input = r.value;
          if (!input) return;
          const kinds = new Map((mc.A.S.data?.openings || []).map((o) => [o.guid, o.kind]));
          const deps = mc.A.ask('dependentPlans') || [];   // MW.656: dependent views, each cut to its own crop
          const setup = setups.chosen, w = setup && writer();
          let unmoved = false;   // MW.707: shared coordinates asked for, and the model has nothing to shift by
          const sharedOf = (p) => { const fr = frameFor(setup, w, p.level || p.ref); if (fr && !fr.moved) unmoved = true; return fr; };
          const f = cadFile(setCad({ ...input, plans: [...(input.plans || []), ...deps] }, { units: mc.A.units(), kindOf: (g) => kinds.get(g) || null, setup, frameOf: sharedOf }), fmt, setup);
          const base = String(mc.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
          mc.A.host.download(base + ' — ' + t('res.sh.set') + '.' + f.ext, f.bytes, f.mime);   // i18n-ignore: a file name
          const c = f.report.counts, n = (input.plans || []).length + deps.length + (input.elevations || []).length + (input.sections || []).filter((v) => !v.placeOnly).length - (c['views-skipped'] || 0);
          const left = [c.pictures && t('cad.left.pictures', { n: c.pictures }), c.crop && t('cad.left.crop'), c['views-skipped'] && t('cad.left.views', { n: c['views-skipped'] })].filter(Boolean);
          mc.A.host.status(t('cad.set.done', { n, format: CAD_FORMATS[fmt].label }) + (left.length ? ' ' + t('cad.left', { what: left.join(', ') }) : '') + (unmoved ? ' ' + t('cadset.coords.none') : ''));
        } catch (e) { console.error(e); mc.A.host.status(t('cad.failed', { msg: e.message }), true); }
      });
    }
    if (paperSel) { labelPapers(paperSel, mc.A.units()); paperSel.value = paperNow(); }   // GH.3-A: names kept, sizes in the display unit
    // MW.1609: the switch of the set's legend sheet, beside the choice of sheets
    let legendBox = dlg.querySelector('[data-res-shlegend]');
    const whichLabel = dlg.querySelector('[data-res-shwhich]')?.closest('label');
    if (!legendBox && whichLabel) {
      legendBox = el('input', { type: 'checkbox', 'data-res-shlegend': '' });
      whichLabel.after(el('label', { className: 'bc-shs-legend', title: lw('sleg.opt.setsheet.tip') }, legendBox, ' ' + lw('sleg.opt.setsheet')));
      legendBox.addEventListener('change', () => { try { localStorage.setItem(LEGEND_KEY, legendBox.checked ? '1' : '0'); } catch (e) { /* this tab */ } dlg.dispatchEvent(new Event('bc-legend-switch')); });
    }
    if (legendBox) legendBox.checked = legendOn();
    // MW.269: the set is the sheets made from the model, or the ones you arranged. With the project ordered by number or discipline it opens on yours.
    const which = dlg.querySelector('[data-res-shwhich]');
    if (which) {
      let mine = 0;
      try { mine = readSheets(writer()).length; } catch (e) { /* none */ }
      which.value = mine && orderNow()?.by && orderNow().by !== 'made' ? 'own' : 'made';
      which.onchange = () => fill();
    }
    dlg.removeEventListener('bc-legend-switch', R.legendRefill);
    R.legendRefill = () => fill();
    dlg.addEventListener('bc-legend-switch', R.legendRefill);
    const own = () => which?.value === 'own';
    const show = (i) => {
      const sh = R.sheets[i];
      for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.sheet === String(i) ? 'true' : 'false');
      view.innerHTML = sh ? sheetSvg(sh, { paper: sh.paper && PAPERS[sh.paper] ? sh.paper : paperNow() }) : '';   // generated here; text in it is escaped
    };
    const fill = () => {
      const run = (R.sheetRun = (R.sheetRun || 0) + 1), alive = () => R.sheetRun === run && dlg.open;
      R.sheets = []; if (paperSel) paperSel.disabled = own(); if (legendBox) legendBox.disabled = own();   // MW.269: your own sheets each keep their paper   // a newer fill (another paper) or a closed dialog stops this one
      list.replaceChildren(el('li', { className: 'bc-sub', 'data-res-shprogress': '' }, t('res.sh.making')));
      setTimeout(async () => {
        try { await window.bimcraftPicture?.prepareSheet?.(); } catch (e) { /* the sheets go on without pictures */ }
        if (!alive()) return;
        if (!mc.A.S.data && mc.A.ed()) { try { mc.A.prepareWorkspace(); } catch (e) { console.error(e); } }   // #1995: Draw off: the model's data as Print and the exports read it
        try { await window.bimcraftMaps?.prepareSheets?.(); } catch (e) { console.error(e); }   // 0.16 MW.1125: the map under each level's plan, all tiles in
        let failed = null, made = null;
        // #1995: a view at a time, saying how far it is (a 3,400-wall model held the page 18 to 28 s in one task)
        try { made = await makeSetAsync(paperNow(), { alive, own: own(), progress: (p) => { const li = list.querySelector('[data-res-shprogress]'); if (li) li.textContent = t('res.sh.making.n', { done: p.done, total: p.total }); } }); }
        catch (e) { console.error(e); failed = e; }
        if (!alive()) return;
        R.sheets = made || [];
        if (failed) mc.A.host.status(t('res.sh.failed', { why: failed.message || failed }), true);
        list.replaceChildren(...R.sheets.map((sh, i) => { const b = el('button', { type: 'button', className: 'bc-sheet-btn', 'data-sheet': String(i), 'aria-pressed': 'false' }, el('strong', {}, sh.number), ' ' + sh.title); b.addEventListener('click', () => show(i)); return el('li', {}, b); }));
        // #1995: "Nothing to draw yet" only for a model with nothing to draw; a failure says it failed, a model without levels says so
        if (!R.sheets.length) list.replaceChildren(el('li', { className: 'bc-sub', 'data-res-shempty': failed ? 'failed' : (mc.A.host.model()?.elements ? 'nolevels' : 'none') },
          failed ? t('res.sh.failed', { why: failed.message || failed }) : mc.A.host.model()?.elements && !mc.A.S.data?.levels?.length ? t('res.sh.nolevels') : own() ? t('res.sh.own.none') : t('res.sh.none')));
        show(0);
        shs?.refresh();   // MW.301: the sets page follows the list
      }, 30);
    };
    if (!dlg.open) dlg.showModal();
    fill();
  }

  // FX.1297: the set made again without the window (SuperCad Studio's "update the sheets, keep the markups"): → { name, bytes, sheets: [{ number, title }] } | null
  if (typeof window !== 'undefined') window.bimcraftSheets = { async make() {
    try { await window.bimcraftPicture?.prepareSheet?.(); } catch (e) { /* the sheets go on without pictures */ }
    if (!mc.A.S.data && mc.A.ed()) { try { mc.A.prepareWorkspace(); } catch (e) { console.error(e); } }
    try { await window.bimcraftMaps?.prepareSheets?.(); } catch (e) { console.error(e); }   // 0.16 MW.1125: the map under each level's plan, all tiles in
    const sheets = await makeSetAsync(paperNow(), {});
    if (!sheets || !sheets.length) return null;
    const base = String(mc.A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
    return { name: base + ' \u2014 ' + t('res.sh.set') + '.pdf', bytes: setPdf(printSheets(sheets), { paper: paperNow(), title: base }), sheets: sheets.map((x) => ({ number: x.number, title: x.title })) };
  } };
  return { sectionScene, sectionOverlay, sectionProps, paperNow, makeSet, makeSetAsync, setOpts, setInput, openSheets };
}

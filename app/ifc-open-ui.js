/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-open-ui.js: bimcraft.js's 2 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountIfcOpen(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { numberOnOpen } from './element-numbers.js';   // MW.492
import { Viewer3D } from './viewer3d.js';
import * as paintLib from './paint-bim.js';
import { t, pending, preload } from './i18n.js';
import { sg as safeSg } from './gfx-safe.js';   // MW.1618
import { showChip, word as safeWord, watchLightOffer, rendererName } from './safe-gfx.js';
import { LOW_RE } from './compute/probe.js';   // MW.1785: what counts as a modest graphics chip
import { threeCubeOptions } from './m3d/viewcube-three.js';
import { mountCoords } from './coords-ui.js';
import { readLevels } from './model-levels.js';
import { ModelWriter } from './model-write.js';
import * as WebIFC from './ifc/api.js';
import { getDisplayUnits } from './model-units.js';
import { IfcModel } from './ifc-model.js';
import { IfcEditor } from './ifc-edit.js';
import { wireOffer as addonsOffer } from './addons-file.js';
import { safe as safeGfx, light as safeLight } from './gfx-safe.js';   // MW.1058
import { num } from './ui-util.js';
import { MOOD_TIME, doyOf, placeOf } from './looks3d.js';
import { siteOf } from './daylight-bim-sky.js';   // 0.14 MW.353

export function mountIfcOpen(ctx) {
  const { ST, ui, status, frame, SMALL_MODEL, settings, addCorner, fromFolder, syncDisplayButtons, ifcUnitsSaid, fillIfcInfo, fillStoreys, fillClasses, fillTree, afterPick, renderColor, clearProps, showMany, cur, renderModels, renderChanges, applyViewTurn, sectionOff, onBoxGrip, walkOff, measureOff, placeMeasureLabels, ensureMaps, syncVis, showStage, stopPlacing, syncEdit, root } = ctx;

  function ensureViewer() {
    if (ST.viewer) return ST.viewer;
    ui.canvasWrap.hidden = false;
    // 2026-11-26: a browser with WebGL turned off or blocked (privacy-hardened builds do this) made three.js throw its own raw line; say what it means
    try { ST.viewer = new Viewer3D(ui.canvas, { onContext: (e, key) => ST.modelUi?.context(e, '3d', key), onPick: (key) => { afterPick(); if (ST.viewer.selection.size > 1) showMany(); else ctx.showProps(key); } }); }
    catch (e) { if (/WebGL/i.test(String((e && e.message) || e))) throw new Error(t('view3d.nowebgl')); throw e; }
    showChip(ui.canvas.parentElement, safeSg);   // MW.1618: names the step in use, with Try full graphics again
    // MW.1785: Light graphics is offered once, for a modest graphics chip or slow frames
    ST.viewer.lightWatch = watchLightOffer({ sg: safeSg, host: ui.canvas.parentElement, canvas: ui.canvas, chip: () => rendererName(ST.viewer.renderer), modest: LOW_RE });
    // MW.1767: the fittings' light, the switches and the fog (view-lamps.js)
    const lampsSel = root.querySelector('[data-lamps-set]'), fogSel = root.querySelector('[data-fog-set]');
    import('./view-lamps-bim.js').then((M) => { ST.viewer.lampSource = () => M.lampData(ST.viewer, ctx.models); ST.viewer.render(); }).catch((e) => console.warn('light fittings did not start:', e));   // i18n-ignore: a console note
    ST.viewer.lampStamp = () => ctx.models.map((m) => { const c = m.editor?.changes || []; return c.length + '.' + (c[c.length - 1]?.serial || 0); }).join();
    ST.viewer.onAtmosChange = () => {
      const v = ST.viewer;
      if (lampsSel) lampsSel.value = v.lampMode;
      if (fogSel) fogSel.value = v.fogMode;
      root.querySelector('[data-walk-flash]')?.setAttribute('aria-pressed', String(v.flashOn));
    };
    ST.viewer.onLampNote = (r) => status(r.kind === 'nolinks' ? t('walk.lamp.nolinks') : r.kind === 'switch' ? t(r.on ? 'walk.lamp.switch.on' : 'walk.lamp.switch.off', { n: r.count }) : t(r.on ? 'walk.lamp.fitting.on' : 'walk.lamp.fitting.off'));
    lampsSel?.addEventListener('change', () => ST.viewer.setLampMode(lampsSel.value));
    fogSel?.addEventListener('change', () => ST.viewer.setFog(fogSel.value));
    if (safeGfx().on) { if (lampsSel) { lampsSel.value = 'off'; lampsSel.disabled = true; } if (fogSel) fogSel.disabled = true; for (const b of root.querySelectorAll('[data-walk-flash], [data-walk-lights-reset]')) b.disabled = true; }
    // GH.3-B: Shaded / Edges / Wireframe are three buttons beside the view cube (input commands view.display.* click them)
    root.querySelectorAll('[data-display-set]').forEach((b) => b.addEventListener('click', () => { ST.viewer.setDisplayMode(b.dataset.displaySet); ctx.setPressed('edges', ST.viewer.edgesOn); syncDisplayButtons(); }));
    // 0.14 MW.353: Look, Mood and Time under the view (looks3d.js); a saved view keeps them
    const lookSel = root.querySelector('[data-look-set]'), moodSel = root.querySelector('[data-mood-set]'), timeRng = root.querySelector('[data-time-set]'), timeOut = root.querySelector('[data-time-out]');
    if (lookSel && moodSel && timeRng) {
      const hhmm = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + (h % 1 ? '30' : '00');
      const syncLooks = () => { const v = ST.viewer; lookSel.value = v.displayMode === 'wireframe' && v.look === 'shaded' ? 'wireframe' : v.look; if (softBox) softBox.checked = v.soft; moodSel.value = v.mood; timeRng.value = String(v.time); if (timeOut) timeOut.textContent = hhmm(v.time); };
      const softBox = root.querySelector('[data-soft-set]');   // MW.1805: Soft shading, beside the look choices
      const dateIn = root.querySelector('[data-sun-date]'), sunOut = root.querySelector('[data-sun-out]');
      // the sun's place: the project's IfcSite latitude and true north when it has them, else the stated default; the date picked (none = the equinox)
      const readPlace = () => { let site = null; try { site = ST.editor ? siteOf(ST.editor.api, ST.editor.mid) : null; } catch (e) { site = null; } return placeOf(site); };
      const sunLine = () => {
        if (!sunOut) return; const v = ST.viewer, s = v.sunInfo();
        sunOut.textContent = t('view.sun.out', { el: s.elevation.toFixed(1), az: Math.round(s.azimuth) }) + ' · ' + (s.placed ? t('view.sun.placed', { lat: Math.abs(s.lat).toFixed(1), ns: s.lat < 0 ? 'S' : 'N' }) : t('view.sun.default'));
      };
      const applySun = () => { ST.viewer.setSun(readPlace(), doyOf(dateIn ? dateIn.value : '')); };
      ST.refreshSun = applySun;
      dateIn?.addEventListener('change', applySun);
      ST.viewer.onLookChange = () => { syncLooks(); sunLine(); };
      // MW.1058: with safe graphics on, Look and Mood stay at their plainest choice and the Time controls rest; one line says why
      if (safeGfx().on) {
        for (const el of [lookSel, moodSel, timeRng, dateIn]) if (el) el.disabled = true;
        const line = root.querySelector('[data-safe-line]');
        if (line) {
          line.hidden = false;
          if (safeGfx().step === 'cpu') line.querySelector('strong').textContent = safeWord('shell.safegfx.on.cpu');   // MW.1618
          line.querySelector('[data-safe-open]')?.addEventListener('click', (e) => { e.preventDefault(); document.querySelector('[data-settings-open]')?.click(); setTimeout(() => document.querySelector('[data-app-settings] [data-safe-choice]')?.focus(), 150); });
        }
      }
      // MW.1805: greyed with the reason where it cannot be drawn
      const softWhy = safeGfx().on ? 'view.soft.safe' : safeLight() ? 'view.soft.light' : null;
      if (softBox && softWhy) { softBox.disabled = true; const l = softBox.closest('label'); l.title = t(softWhy); l.setAttribute('aria-disabled', 'true'); }
      softBox?.addEventListener('change', () => ST.viewer.setSoft(softBox.checked));
      ST.viewer.onLookFail = () => status(t('view.look.fail'), true);
      lookSel.addEventListener('change', () => ST.viewer.setLook(lookSel.value));
      moodSel.addEventListener('change', () => { ST.viewer.setTime(MOOD_TIME[moodSel.value]); status(t('view.mood.said.lit'), false, true); });
      timeRng.addEventListener('input', () => ST.viewer.setTime(Number(timeRng.value)));
      applySun(); syncLooks(); sunLine();
    }
    ui.canvas.viewer = ST.viewer;   // for tests and the console
    ST.viewer.onContextLost = (n) => { if (n >= 2) ST.offerSafeStart?.(); };   // MW.1058: the second lost drawing surface offers the safe start
    // 0.8 RENDER-NEXT: painted materials show their texture in the 3D view (textures-live.js, an overlay on the merged batches)
    import('./textures-live.js').then((M) => {
      ST.liveTex = M.mountLiveTextures({
        viewer: ST.viewer,
        paints: () => new Map(ctx.models.map((m) => [m.mi, { paint: paintLib.readPaint(m.ifc.api, m.model.modelID), api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0, C: [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)] }])),
        settings: () => ({}),
        onTooBig: () => status(t('paint.tex.big'), true),
      });
      window.bimcraftLiveTex = ST.liveTex;   // for tests
      ST.liveTex.later();
    }).catch((e) => console.warn('live textures did not start:', e));   // i18n-ignore: a console note
    // web-ifc hands the viewer Y-up coordinates: the adapter turns them so the cube's Top is the model's top. The cube
    // works in the view frame (0.6 DC.57: a building turned in its site, viewer.viewTurn): its faces are the building's
    // Front, Right … and its compass is turned back so N stays the model's north (applyViewTurn).
    const cubeBase = threeCubeOptions({ camera: () => ST.viewer.camera, controls: () => ST.viewer.controls, render: () => ST.viewer.render(), home: () => ST.viewer.view('iso'), yUp: true });
    const rz = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];   // cube axes: Z up
    const ci = addCorner(ui.canvasWrap, {
      ...cubeBase,
      getView: () => { const v = cubeBase.getView(), a = -ST.viewer.viewTurn; return { ...v, dir: rz(v.dir, a), up: rz(v.up, a) }; },
      setView: (v, o) => { const a = ST.viewer.viewTurn; cubeBase.setView({ ...v, dir: rz(v.dir, a), up: rz(v.up, a) }, o); },
    });
    ST.cube3d = ci.c.cube;
    ST.viewer.onRender = () => { ci.update(); placeMeasureLabels(); ST.coordsUi?.render(); };
    // 0.6 DF.15 (coords-ui.js): where am I working — readouts over the 3D view and the plan, the origin and survey point
    ST.coordsUi = mountCoords({
      wrap3d: ui.canvasWrap, canvas: ui.canvas, planWrap: root.querySelector('[data-plan-wrap]'), t,
      viewer: () => ST.viewer,
      entry: () => { const ent = ST.mode === 'ifc' ? cur() : null; return ent ? { api: ent.ifc.api, mid: ent.model.modelID, C: [...ent.ifc.api.GetCoordinationMatrix(ent.model.modelID)], place: ST.viewer.modelMatrix(ent.mi) } : null; },
      levels: () => { const ent = cur(); return ent ? readLevels(new ModelWriter(WebIFC, ent.ifc.api, ent.model.modelID)) : []; },
      units: getDisplayUnits,
      what: (key) => { const ent = cur(); if (!ent) return null; const id = key - (ent.model.keyBase || 0), cls = ent.model.classOf.get(id); if (!cls) return null; let name = ''; try { name = ent.ifc.api.GetLine(ent.model.modelID, id, false)?.Name?.value || ''; } catch (e) { /* no name */ } return [cls, name]; },   // 0.12 DOME.7: the readout names the element under the pointer
    });
    ST.coordsUi.onToggle = () => ST.modelUi?.coordsChanged();
    ST.viewer.onUserMove = ci.stop;
    ST.viewer.onGrip = (phase, i, e) => onBoxGrip(phase, i, e);   // section box grips (0.5 WL.2)
    ui.canvas.cube = ci.c;   // for tests
    return ST.viewer;
  }

  async function openIfc(data, file, path, { transfer = false, shownAs = null, adopt = null } = {}) {   // adopt (MW.1683): a tab coming forward, its models already open (model-tabs-ui.js)   // shownAs: the document's name when the IFC was read from another file (a .rvt): kept until Save as IFC   // transfer (0.10 PERF.23): `data` was just read from the file and nothing else holds it: no copy for the worker
    if (!ST.ifc) {
      status(t('ifc.starting'));
      await frame();
      ST.ifc = await IfcModel.create(WebIFC);
    }
    ensureViewer();
    const words = preload(pending()).catch(() => {});   // the panels' strings come while the file is read, not by blocking requests after it
    status(t('ifc.reading'));
    await frame();
    const t0 = performance.now();
    stopPlacing();
    ST.explodeUi?.reset();   // 0.14 MW.346: the new file is not exploded
    for (const m of ctx.models.slice(1)) m.ifc.close();   // a new file: the scene starts again with this one model
    for (const m of ctx.models) m.asDoc?.close();          // … and the old models' recovery copies go (kept or discarded on purpose)
    ctx.models.length = 0;
    const lv = window.bimcraftLive?.live;   // Studio Live: another file opened here ends the session for this window; a joiner's snapshot doesn't
    if (lv && !window.bimcraftLive.joining) lv.client?.leave(); else lv?.reloading();
    // 0.11 PERF.8: the model is drawn as the geometry worker sends it (viewer3d.js preview; setModel below replaces it): the 3D view shows from the
    // first pieces (only the canvas: the rest of the stage follows once the model is open); a failed open puts the stage back as it was
    const was = { canvas: ui.canvasWrap.hidden, empty: ui.empty.hidden };
    if (!adopt) ST.viewer.previewStart();
    let shown = false;
    const onPieces = (pieces) => { if (!shown) { shown = true; ui.empty.hidden = true; ui.canvasWrap.hidden = false; ST.viewer.resize(); } ST.viewer.previewAdd(pieces); };
    try { ST.model = adopt ? adopt.models[0].model : await ST.ifc.load(data, (done, total) => { status(t('ifc.building', { done, total })); }, { transfer, onPieces }); }
    catch (e) { ST.viewer.previewEnd(); ui.canvasWrap.hidden = was.canvas; ui.empty.hidden = was.empty; throw e; }
    ST.refC = adopt ? adopt.refC : [...ST.ifc.api.GetCoordinationMatrix(ST.model.modelID)];
    ST.viewer.refC = ST.refC; ST.viewer.docTag = (ST.viewer.docTag || 0) + 1;   // the Point clouds add-on places its cloud in the model's own coordinates (the view re-centers them)
    await words;
    await frame();
    showStage('ifc');
    ST.mode = 'ifc';
    ST.swapTarget = null;
    ctx.library.refresh();
    ST.viewer.spacesOn = settings.spaces;
    ST.viewer.edgesOn = settings.edges === 'on' || (settings.edges === 'small' && ST.model.triangles <= SMALL_MODEL);
    ST.viewer.displayMode = root.querySelector('[data-display-set="wireframe"]')?.getAttribute('aria-pressed') === 'true' ? 'wireframe' : ST.viewer.edgesOn ? 'edges' : 'shaded';
    syncDisplayButtons();
    ST.viewer.vis.showAll();   // a new model starts with everything shown
    if (ST.meas) measureOff();
    if (ST.walking) walkOff();
    ST.viewer.drive?.reset();   // MW.1600: a new file takes every vehicle's stand-in with it
    ST.viewer.setModel(ST.model);
    sectionOff();   // a new model starts uncut
    ST.modelTag = adopt ? adopt.models[0].tag : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    ST.editor = adopt ? adopt.models[0].editor : new IfcEditor(WebIFC, ST.ifc);
    if (!adopt) numberOnOpen(ST.editor);   // MW.492: a file from another program is numbered; not a change, saved with the next save
    ST.ifcName = adopt ? adopt.models[0].name : shownAs || file.name;
    if (adopt) ctx.models.push(...adopt.models);
    else ctx.models.push({ mi: 0, ifc: ST.ifc, model: ST.model, editor: ST.editor, name: shownAs || file.name, size: file.size, file, tag: ST.modelTag, offset: [0, 0, 0], visible: true });
    try { ST.refreshSun?.(); } catch (e) { /* the sun keeps its default place */ }   // 0.14 MW.353: the project's place for the sun
    ST.active = ctx.models[0];
    ST.viewer.setModelMatrix(0, ctx.placementOf(ctx.models[0]));
    for (const m of ctx.models.slice(1)) { ST.viewer.setModelMatrix(m.mi, ctx.placementOf(m)); ST.viewer.setModel(m.model, { add: true }); if (m.visible === false) ST.viewer.setModelVisible(m.mi, false); }
    applyViewTurn();   // 0.6 DC.57: square to a building turned in its site (needs the editor: buildingTurn)
    ST.viewer.view(settings.view);
    ST.pc?.modelChanged();   // an open point cloud is placed again against the new model
    ST.placesUi?.modelOpened();   // and takes the place kept for it in that model
    if (ST.bimMaps || ctx.hasSavedMaps()) ensureMaps().then((m) => m.modelChanged(), () => {});   // map layers on the ground (SG.3)
    renderModels();
    try { addonsOffer(root.querySelector('[data-addons-file]'), ST.ifc.api, ST.model.modelID); } catch (e) { /* the banner is optional */ }   // 0.8 AL.6
    ST.selected = null;
    if (window.bimcraftLive?.joining) { window.bimcraftLive.joining = false; window.bimcraftLive.live?.loaded(); }
    renderChanges();
    ST.siteRoadsUi?.draw();   // 0.14 MW.585: this project's site roads in 3D (none for another project)
    ST.alignUi?.draw();   // 0.11 IFC43.3: an IFC 4.3 file's alignments in the 3D view (CivilCraft's, carried as they are)
    ST.picturesUi?.attach();   // 0.8 D8.8: the 3D planes of this model's pictures
    { const api = ST.ifc.api, mid = ST.model.modelID; setTimeout(() => { try { api.PrepareInverses?.(mid)?.catch?.(() => {}); } catch (e) { /* closed */ } }, 1200); }   // 0.10 PERF.37: the property indexes, built in slices after the open, not on the first click
    fillIfcInfo(ST.model, adopt ? { name: ST.ifcName, size: adopt.models[0].size ?? 0 } : file);
    ui.back.hidden = !fromFolder(path);
    fillStoreys(ST.model);
    fillClasses(ST.model);
    fillTree(false);
    ST.propIx = null; ST.colorField = '';
    ST.guidKeys = null; ST.currentIssue = null;
    ctx.renderIssues();
    ST.findRules = [{ field: 'cls', op: 'is', value: '' }];
    ctx.renderFind();
    ST.clashRun?.stop?.(); ST.clashRes = null; ST.clashAt = -1; ST.clashMsg = '';
    ST.auditUi?.changed();   // 0.10 BK.65: another model: the last audit's findings go
    ST.dashUi?.changed();   // MW.576
    ST.lodUi?.changed();   // 0.10 bim-lod-10
    ST.checkRes = null;
    ST.checksArmed = false; ST.checksSrc?.clear(); ST.adviceSrc?.invalidate(); ctx.syncAccepted();   // 0.7.1 → 0.8: another model, its own problems and accepted list (from its IFC)
    ST.idsUi?.reset();   // 0.7.1 71.25: and the IDS it remembers
    if (ui.checksSec) ui.checksSec.hidden = false;
    ctx.renderChecks();
    ST.qtoSums = null; ST.qtoGroups = ['cls'];
    if (ui.qtoSec) ui.qtoSec.hidden = false;
    ctx.renderQto();
    ctx.fdClear(true);
    ST.fdFromFile?.();   // MW.258: tasks carried by the file (IfcWorkSchedule)
    if (ui.fdSec) ui.fdSec.hidden = false;
    ctx.renderFd();
    if (ui.clashSec) ui.clashSec.hidden = false;
    ctx.renderClash();
    ST.viewer.setColors(null);
    renderColor();
    clearProps();
    syncVis();
    ctx.setPressed('edges', ST.viewer.edgesOn && ST.viewer.edgesAvailable);
    ctx.setPressed('spaces', ST.viewer.spacesOn);
    ctx.toolButton('edges').disabled = !ST.viewer.edgesAvailable;
    ctx.toolButton('edges').title = ST.viewer.edgesAvailable ? t('edges.title') : t('edges.title.off');
    syncEdit();
    if (!adopt) status(t('ifc.opened', { file: shownAs || file.name, n: ST.model.elements, count: num(ST.model.elements), s: ((performance.now() - t0) / 1000).toFixed(1) }) + ifcUnitsSaid(file), false, true);
    ST.modelUi?.opened();
    ST.workspace?.opened();
    if (!adopt) ST.howWork?.opened();   // the plan first, where the person said they work that way (how-work.js); a tab coming forward has a view of its own (model-tabs-ui.js)
    ST.coordsUi?.modelChanged();   // 0.6 DF.15
    ST.linksUi?.modelChanged();   // 0.6 DF.21: the model's links (not loaded until their files are chosen)
    if (!adopt) ST.receiptUi?.opened();   // 0.14 MW.123: a model from another program shows its opening receipt
    if (!adopt) ST.adoptUi?.opened();   // MW.1097: and offers to make its straight walls and flat floors editable
    // FX.1068: a file saved with older wall-corner rules: its walls' stored bodies are brought up to date once, silently (wall-upgrade.js), then the 3D view is rebuilt
    ST.tabs?.[adopt ? 'sync' : 'opened']();   // MW.1683
    if (!adopt && !window.bimcraftLive?.joining) { try { const { upgradeStaleWalls } = await import('./wall-upgrade.js'); if (upgradeStaleWalls(ST.editor) > 0) window.bimcraftLive?.refresh?.(true); } catch (e) { /* the file opens as it is */ } }
  }

  return { ensureViewer, openIfc };
}

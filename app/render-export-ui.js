/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-export-ui.js: bimcraft.js's 13 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountRenderExport(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { boxReader } from './model-units.js';
import { el } from './ui-util.js';
import { safe as safeGfx } from './gfx-safe.js';   // MW.1058
import { sendHandoff } from './handoff.js';
import { dms } from './ifc-geo.js';
import { material as renderMaterial } from './render/materials.js';   // MW.687

export function mountRenderExport(ctx) {
  const { ST, ui, status, frame, guard, renderChanges, cur, entryOf, nameOfKey, showStage, syncScanProg, root } = ctx;

  // ---- Render a picture (0.5 RC.11, session render): the shared renderer in render/ (a copy of ModelCraft's) through
  // render-bim.js, both imported on first use. The settings and looks are this browser's (localStorage "bimcraft.render"),
  // read and written only by view-render-store.js.
  /** The Render dialog's scene and settings (shared with the assistant's render_still / render_queue, 0.7 AS.6 render-tools.js). */
  // MW.1621: the settings are read and written through view-render-store.js (the open saved view's lie over this browser's)
  /** viewRender false (videos, one setting for all shots): this browser's settings, whatever view is open. */
  async function renderHooks({ viewRender = true } = {}) {
    const [R, PB, RS] = await Promise.all([import('./render-bim.js'), import('./paint-bim.js'), import('./view-render-store.js')]);
    // painted elements (RC.7): each model's CadCraft_Render sets, read when a render starts
    const lampModels = () => ctx.models.filter((m) => m.visible !== false).map((m) => ({ mi: m.mi, api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0 }));
    const paints = () => new Map(ctx.models.map((m) => [m.mi, { paint: PB.readPaint(m.ifc.api, m.model.modelID), api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0, C: [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)] }]));
    const ent = cur();
    const site = ent ? R.bimSite(ent.ifc.api, ent.model.modelID) : null;
    const base = R.bimSunBase(site);
    let saved = viewRender ? RS.readSettings() : RS.browserSettings();
    const planting = await plantingOf(ent);
    saved = { ...(saved || {}), planting: planting.value };   // the model's own choice, not this browser's
    // 0.11 SU.1816: the light webs the model carries (the lighting design add-on's luminaires) go into settings.ies by the lamp's name, ahead of the ones picked by hand;
    // the model's web wins for a name it carries (so a design drawn again is seen with its new webs)
    try { const webs = R.bimIes(lampModels()); if (Object.keys(webs).length) { const own = (saved && saved.ies) || {}; saved = { ...(saved || {}), ies: { ...webs, ...Object.fromEntries(Object.entries(own).filter(([k]) => !(k in webs))) } }; } } catch (e) { console.warn('model light webs not read:', e); }   // i18n-ignore
    const sun = (st) => R.bimSun(site, st, ent ? ST.viewer.modelMatrix(ent.mi) : null);
    const lit = (sc) => ({ ...sc, lights: R.bimLamps(ST.viewer, lampModels()).filter((L) => L.on) });
    const scene = (st) => lit(R.bimScene(ST.viewer, st, sun(st), paints()));
    // MW.70: a walkthrough video: the doors the walk comes to are separate items that scene.doorsAt(seconds) places
    const doorScene = (st, found, eyeAt, length, auto) => lit(R.bimDoorScene(ST.viewer, st, sun(st), paints(), found, eyeAt, length, auto));
    // 0.14 MW.390: the view camera (the viewer's, Y up) for the field of view box, the ready cameras and view_render; a ready camera is a saved 3D view
    const camera = () => { const c = ST.viewer.camera; const ctl = ST.viewer.controls; return { eye: c.position.toArray(), target: ctl.target.toArray(), fov: c.fov, persp: !!c.isPerspectiveCamera, aspect: c.aspect > 0 ? c.aspect : 1.5, minDist: Math.max(c.near, ctl.minDistance || 0), maxDist: Math.min(c.far, ctl.maxDistance || Infinity) }; };
    const setCamera = (c) => {
      const v = ST.viewer, cam = v.camera;
      if (c.eye) cam.position.set(c.eye[0], c.eye[1], c.eye[2]);
      if (c.fov) cam.fov = c.fov;
      cam.updateProjectionMatrix();
      if (c.target) v.controls.target.set(c.target[0], c.target[1], c.target[2]);
      v.controls.update(); v.render();
    };
    const addScene = async (name) => { const api = await ST.ensureViews?.(); return api?.saveCurrent ? api.saveCurrent(name) : null; };
    const modelSun = () => ({ month: base.month, day: base.day, hour: base.hour, src: site ? 'site' : 'assumed', lat: base.lat, lon: base.lon, tz: base.tz });
    return { R, lampModels, site, base, saved, scene, doorScene, camera, setCamera, addScene, modelSun, planting };
  }
  /** "Show planting at" of the current model: the choice, the listed plants' approximate years, and how to keep a new one. */
  async function plantingOf(ent) {
    const PS = await import('./plant-stage.js');
    if (!ent) return { value: 'mature', plants: [] };
    const species = await PS.loadSpecies(), api = ent.ifc.api, mid = ent.model.modelID;
    const plants = [...PS.plantElements(api, mid, species).values()];
    const set = (v) => {   // one undo step, kept in the model
      if (!ent.editor) return;
      try { ent.editor.modelChange(PS.stageOp(v), { label: t('render.planting'), verb: t('render.planting') }); renderChanges(); } catch (err) { status(String(err.message || err), true); }
    };
    return { value: PS.readStage(api, mid), plants, years: PS.stageYears(plants), set };
  }
  /** MW.1700: what the whole-model .glb / .gltf carry besides the model: the view's camera, the sun of the render's date, hour, site and sky, shared parts. */
  async function glbView(R, settings) {
    const [RS, L] = await Promise.all([import('./view-render-store.js'), import('./render/looks.js')]);
    const s = L.cleanSettings(settings || {}), ent = cur(), site = ent ? R.bimSite(ent.ifc.api, ent.model.modelID) : null;
    const c = ST.viewer.camera, when = { ...R.bimSunBase(site), ...(s.sun || {}) };
    return {
      camera: { eye: c.position.toArray(), target: ST.viewer.controls.target.toArray(), fov: c.getEffectiveFOV?.() || c.fov, aspect: c.aspect, persp: !!c.isPerspectiveCamera, name: RS.openState()?.name || 'View' },
      sun: { dir: R.bimSun(site, s, ent ? ST.viewer.modelMatrix(ent.mi) : null), sky: s.sky, month: when.month, day: when.day, hour: when.hour },
      repeats: true,
    };
  }
  /** The words added after "Saved the .glb: … lamps." */
  function glbMore(report) {
    const out = [];
    if (report.camera) out.push(t('glb.done.camera'));
    if (report.sun) out.push(report.sun.down ? t('glb.sun.down') : t('glb.done.sun', { when: sunWhen(report.sun) }));
    if (report.repeats?.placed) out.push(t('glb.done.repeats', { parts: report.repeats.parts, placed: report.repeats.placed }));
    return out.length ? ' ' + out.join(' ') : '';
  }
  function sunWhen(s) {
    const d = new Date(Date.UTC(2001, s.month - 1, s.day)).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const min = Math.round(s.hour * 60);
    return d + ' ' + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  }
  async function openRender() {
    if (safeGfx().on) { status(t('safegfx.off'), true); return; }   // MW.1058: the path-traced render makes its own graphics contexts
    if (!ST.viewer || ST.mode !== 'ifc' || ST.viewer.box.isEmpty()) { status(t('ui.render.none'), true); return; }
    ST.modelUi?.need3d();   // 0.6 BIM-F5: the picture is of the 3D view
    const [{ openRenderDialog }, H, RS] = await Promise.all([import('./render/render-ui.js'), renderHooks(), import('./view-render-store.js')]);
    RS.markUsed();
    const views = async () => ST.ensureViews?.();
    const { R, lampModels, site, base, saved } = H;
    openRenderDialog({
      len: boxReader(t),   // MW.1780
      scene: H.scene,
      handoff: async (s, z) => { const { bimHandoff } = await import('./handoff-bim.js'); return bimHandoff({ scene: H.scene, entries: ctx.models, matrixOf: (mi) => ST.viewer.modelMatrix(mi), name: ST.ifcName || 'model.ifc', glb: async (st) => ({ lamps: R.bimLamps(ST.viewer, lampModels()), site, names: glbNames(), ...(await glbView(R, st)) }) })(s, z); },   // 0.8 RE.2 + RE.6 (engines): hand-off package for outside engines
      lamps: () => R.bimLamps(ST.viewer, lampModels()),
      setLamp: (key, patch) => {   // one undo step in the fixture's own model (its CadCraft_Light set)
        const e = entryOf(key);
        if (!e || !e.editor) return;
        try { e.editor.modelChange(R.lampOp(key - (e.model.keyBase || 0), patch), { label: nameOfKey(key), verb: t('render.lamps') }); renderChanges(); } catch (err) { status(String(err.message || err), true); }
      },
      viewSize: () => ({ w: ui.canvas.clientWidth, h: ui.canvas.clientHeight }),
      colors: () => R.bimColors(ST.viewer),
      modelSun: H.modelSun,
      camera: H.camera, setCamera: H.setCamera, addScene: H.addScene,   // 0.14 MW.390
      settings: saved,
      planting: H.planting.plants.length ? H.planting : null,
      save: (st) => RS.writeSettings(st),
      view: {   // MW.1621: the open saved view: its name, its values, Save to this view, Clear from this view
        state: () => RS.openState(),
        settings: () => RS.workingSubset(),
        save: async () => (await views())?.saveRender(),
        clear: async () => (await views())?.clearRender(),
        onChange: (fn) => RS.onChange(fn),
      },
      download: (blob, name) => ctx.fileHost.download(blob, name, 'image/png'),
      fileBase: () => (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, ''),
      keepKey: () => String(cur()?.mi),   // 0.14 MW.362: the kept copy follows this model only
      say: (m) => status(m),
      parent: root,
      onClose: () => ST.viewer.render(),
    });
  }

  async function openLive(win = false) {
    if (!ST.viewer || ST.mode !== 'ifc' || ST.viewer.box.isEmpty()) { status(t('ui.render.none'), true); return; }
    ST.modelUi?.need3d();
    const [{ openLiveView }, { bimLive }, R, PB, { pagePool }, RS] = await Promise.all([import('./rt/rt-view.js'), import('./rt/rt-bim.js'), import('./render-bim.js'), import('./paint-bim.js'), import('./compute/runtime.js'), import('./view-render-store.js')]);
    const lampModels = () => ctx.models.filter((m) => m.visible !== false).map((m) => ({ mi: m.mi, api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0 }));
    const paints = () => new Map(ctx.models.map((m) => [m.mi, { paint: PB.readPaint(m.ifc.api, m.model.modelID), api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0, C: [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)] }]));
    const ent = cur();
    const site = ent ? R.bimSite(ent.ifc.api, ent.model.modelID) : null, base = R.bimSunBase(site);
    const place = () => (ent ? ST.viewer.modelMatrix(ent.mi) : null);
    await plantingOf(ent);   // loads the plant list
    const PS = await import('./plant-stage.js');
    const saved = () => { const s = RS.readSettings() || {}; return { ...s, planting: ent ? PS.readStage(ent.ifc.api, ent.model.modelID) : 'mature' }; };
    ST.liveView?.close();
    const adapter = bimLive({
      viewer: ST.viewer,
      scene: (st) => ({ ...R.bimScene(ST.viewer, st, R.bimSun(site, st, place()), paints()), lights: R.bimLamps(ST.viewer, lampModels()).filter((L) => L.on) }),
      sun: (st) => R.bimSun(site, st, place()),
      sunBase: () => ({ month: base.month, day: base.day, hour: base.hour }),
      settings: saved,
      // MW.1789: the saved view that is open: its exposure, sun and lens follow into the live view
      openView: () => ({ kept: !!RS.openState()?.kept, cam: RS.openCamera() }),
      onView: (fn) => RS.onChange((kind, cam) => { if (kind !== 'used') fn({ kept: !!RS.openState()?.kept, cam }); }),
    });
    adapter.len = boxReader(t);   // MW.1780
    adapter.safeGraphics = safeGfx().on;   // MW.1058: WebGL 2 at the lowest quality, the note says why (rt-view.js)
    ST.liveView = await openLiveView(adapter, { t, parent: root, pool: await pagePool({}), window: win });
  }

  // ---- Model for rendering programs (0.6 DC.22, session bim-extra_PART_2): what the 3D view shows as glTF (.glb) — the render
  // scene (render-bim.js: painted materials, the colours' chosen looks, the lamps that are on) written by glb-bim.js ----
  /** The names the glTF carries (storey / material / colour): Export › glTF and the render hand-off (0.8 RE.6) both use them. */
  function glbNames() {
    const storeyName = (mi, s) => { const e = ctx.models.find((m) => m.mi === mi); const st = e?.model?.storeys?.find?.((x) => x.id === s); return st ? String(st.name) : ''; };
    return { storey: storeyName, material: (id) => (['mine', 'project'].includes(renderMaterial(id)?.cat) ? renderMaterial(id).name : t('render.mat.' + id)), colour: (hex, look) => t('glb.colour', { color: hex, look: t('render.look.' + look) }) };
  }
  async function exportGlb(kind = 'glb') {   // 'gltf' (0.8 DC.22): the same scene as one self-contained .gltf, the form Enscape's asset library lists
    if (!ST.viewer || ST.mode !== 'ifc' || ST.viewer.box.isEmpty()) { status(t('glb.none'), true); return; }
    ST.modelUi?.need3d();
    status(t('glb.making'));
    const [R, PB, G, L] = await Promise.all([import('./render-bim.js'), import('./paint-bim.js'), import('./glb-bim.js'), import('./render/looks.js')]);
    const saved = (await import('./view-render-store.js')).readSettings();
    const settings = L.cleanSettings({ ...(saved || {}), planting: (await plantingOf(cur())).value });
    const paints = new Map(ctx.models.map((m) => [m.mi, { paint: PB.readPaint(m.ifc.api, m.model.modelID), api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0, C: [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)] }]));
    const lampModels = ctx.models.filter((m) => m.visible !== false).map((m) => ({ mi: m.mi, api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0 }));
    const ent = cur(), site = ent ? R.bimSite(ent.ifc.api, ent.model.modelID) : null;
    const scene = R.bimScene(ST.viewer, settings, null, paints);
    try {
      const { bytes, stats, report } = await G.sceneGlb(scene, {
        settings, lamps: R.bimLamps(ST.viewer, lampModels), site,
        names: glbNames(), ...(await glbView(R, settings)),
      });
      if (report.sun && !report.sun.down) report.sun.when = sunWhen(report.sun);
      const base = (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
      // MW.329: Prepare, then review (Settings › Review exports before download); the bytes made here are the bytes saved
      const shownKeys = ST.viewer.shownKeys();
      const isOut = (key) => (ST.viewer.vis.state(key) === 0 ? 'hidden' : shownKeys.has(key) ? null : 'level');
      const gl = kind === 'gltf';
      const out = gl ? G.glbToGltf(bytes) : bytes, type = gl ? 'model/gltf+json' : 'model/gltf-binary', file = base + (gl ? '.gltf' : '.glb');
      const text = t(gl ? 'gltf.done' : 'glb.done', { tris: stats.triangles.toLocaleString(), mats: stats.materials, lamps: stats.lights }) + glbMore(report);
      const { reviewFlow } = await import('./export-review-flow.js');
      const res = await reviewFlow({ format: kind, name: file, mime: type, bytes: out, previewBytes: bytes, report: { ...report, format: kind }, models: ctx.models, viewer: ST.viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost: ctx.fileHost, status, spaces: false, isOut, doneText: text });
      ST.exportLast = { file, report: { ...report, format: kind }, bytes: out.length, review: res };
    } catch (err) { status(t('glb.failed', { why: String(err.message || err) }), true); }
    finally { scene.dispose(); }
  }
  // ---- Export › USD (0.7 XF.8, session usd): the open models by docs/USD-CONVENTIONS.md — usd-bimcraft.js on cc-usd (./usd/) ----
  /** The open models as OpenUSD bytes (the menu and the assistants' usd_export both call this). */
  async function makeUsd(format, progress) {
    const { bimUsd } = await import('./usd-bimcraft.js');
    const base = (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
    const { data, report } = await bimUsd(ctx.models, { format, name: ST.ifcName || 'model.ifc', matrixOf: (mi) => ST.viewer.modelMatrix(mi), progress });
    const type = format === 'usda' ? 'model/vnd.usda' : format === 'usdz' ? 'model/vnd.usdz+zip' : 'application/octet-stream';
    return { data, report, base, type };
  }
  async function exportUsd() {
    if (!ST.viewer || ST.mode !== 'ifc' || !ctx.models.length) { status(t('usd.export.none'), true); return; }
    const format = await new Promise((done) => {
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-usd-h' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-usd-h' }, t('usd.dialog.title')),
          el('p', {}, t('usd.export.lede')),
          el('p', { className: 'bc-lib-actions' },
            ...['usda', 'usdc', 'usdz'].map((f, k) => el('button', { type: 'submit', className: (k === 2 ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', value: f, ['data-usd-' + f]: '' }, t('usd.dialog.format.' + f))),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
      dlg.addEventListener('close', () => { dlg.remove(); done(['usda', 'usdc', 'usdz'].includes(dlg.returnValue) ? dlg.returnValue : null); });
      document.body.append(dlg);
      dlg.showModal();
    });
    if (!format) return;
    status(t('usd.export.making'));
    try {
      const { data, report, base, type } = await makeUsd(format, (d, n) => status(t('usd.export.progress', { done: d, total: n })));
      const file = base + '.' + format;
      const { reviewFlow } = await import('./export-review-flow.js');   // MW.329: prepare, review, then download the same bytes (USD writes hidden elements too)
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
      const res = await reviewFlow({ format: 'usd', name: file, mime: type, bytes, report: { ...report, format: 'OpenUSD ' + format, version: format === 'usda' ? 'text' : 'binary', units: 'm', up: 'Z', objects: report.elements }, models: ctx.models, viewer: ST.viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost: ctx.fileHost, status, spaces: true, isOut: (key) => (ST.viewer.vis.state(key) === 0 ? 'hidden' : null), writesHidden: true, doneText: t('usd.done', { name: file, n: report.elements }) });
      ST.exportLast = { file, report, bytes: bytes.length, review: res };
    } catch (err) { status(t('usd.export.failed', { why: String(err.message || err) }), true); }
  }

  async function openCloud(file) {
    if (!ST.pc) {
      const { installClouds } = await import('./cloud-ui.js');
      ST.pc = installClouds({ root, viewer: () => ST.viewer, editor: () => (ST.mode === 'ifc' ? ST.editor : null), afterEdit: () => renderChanges(),   // 0.15 MW.627: the crop box is kept in the project: the changes list and Undo follow
         ensureViewer: () => { const away = ui.toolbar.hidden || ui.canvasWrap.hidden; const v = ctx.ensureViewer(); if (away) showStage('ifc'); return v; },
        models: () => ctx.models.filter((m) => m.visible !== false), status, frame, guard, sendHandoff, cloudShown: cloudPressed,
        cloudChanged: () => { ST.scanUi?.changed(); syncScanProg(); } });   // 0.6 DF.22: the plan's slice is cut again (cloud-ui.js calls it when the cloud is placed, adjusted or closed)
      window.bimcraftCloud = ST.pc;   // for tests and the console
    }
    await ST.pc.open(file);
    await ST.placesUi?.cloudOpened(file);   // typed move, two points and the kept place
    ST.viewer.cloudSnap = (x, y) => ST.pc.snap(x, y);
    ST.scanUi?.changed();   // 0.6 DF.22
    syncScanProg();
  }

  async function openRegister() {
    if (!ST.registerUi) {
      const { installRegister } = await import('./register-ui.js');
      ST.registerUi = installRegister({ root, status, openRegistered: openCloud });
      window.bimcraftRegister = ST.registerUi;   // for tests and the console
    }
    ST.registerUi.open();
  }

  const hasSavedMaps = () => { try { return (JSON.parse(localStorage.getItem('bimcraft.maps') || '{}')?.layers || []).length > 0; } catch { return false; } };
  function ensureMaps() {
    return (ST.bimMapsLoading ||= import('./maps-bim.js').then((m) => m.installBimMaps({
      root, attrib: ui.canvasWrap, viewer: () => ST.viewer, models: () => ctx.models.filter((x) => x.visible !== false),
      say: (s) => status(s), busy: (s) => status(s), ask: null, refocus: () => {},
    })).then((m) => { ST.bimMaps = m; window.bimcraftMaps = m; return m; }, (e) => { ST.bimMapsLoading = null; throw e; }));
  }
  const cloudPressed = (on) => ui.toolbar.querySelector('[data-cloud-open]')?.setAttribute('aria-pressed', on ? 'true' : 'false');
  async function locateCloudPoint(h) {
    const g = await ST.pc.locate(h.point);
    if (!g) { status(t('pc.locate.none'), true); return; }
    const text = [t('geo.latlon', { lat: ctx.fx(g.lat, 8), lon: ctx.fx(g.lon, 8), sys: 'WGS 84' }), dms(g.lat, 'lat') + ', ' + dms(g.lon, 'lon'),   // i18n-ignore: the system's own name
      t('pc.locate.grid.u', { e: ctx.gu(g.e * (g.per || 1)), n: ctx.gu(g.n * (g.per || 1)), h: ctx.gu(g.h * (g.per || 1)), crs: g.crs }) + ctx.ownNote(Math.abs((g.per || 1) - 0.3048) < 1e-9 ? 'ft' : Math.abs((g.per || 1) - 1200 / 3937) < 1e-9 ? 'ftUS' : 'm')];
    ST.mlist?.keep({ kind: 'point', a: h.point, label: ctx.fx(g.lat, 6) + ', ' + ctx.fx(g.lon, 6), text: text.join(' · '), lines: [text[0] + ' · ' + text[1], text[2]], geo: { lonlat: [g.lon, g.lat], text: text.join(' · ') } });
    ctx.syncMeasureBar();
    ctx.redrawMeasure();
    status(t('pc.locate.done'), false, true);
  }

  // ---- Export › OBJ and STL (MW.668): mesh-export-ui.js (choice dialog, writer, review), imported on first use ----
  async function exportMesh(format) {
    const M = await import('./mesh-export-ui.js');
    return M.exportMesh(ctx, format, status);
  }

  // ---- Export › gbXML for energy programs (MW.1360): gbxml-ui.js, imported on first use ----
  async function exportGbxml() {
    const M = await import('./gbxml-ui.js');
    return M.exportGbxml(ctx, status, cur);
  }

  return { exportGbxml, exportMesh, renderHooks, openRender, openLive, exportGlb, makeUsd, exportUsd, openCloud, openRegister, hasSavedMaps, ensureMaps, cloudPressed, locateCloudPoint };
}

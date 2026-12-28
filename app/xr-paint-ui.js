/* SPDX-License-Identifier: Apache-2.0 */
/**
 * xr-paint-ui.js: bimcraft.js's 9 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountXrPaint(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { cleanSection } from './views-bim.js';   // MW.911
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { safe as safeGfx } from './gfx-safe.js';   // MW.1058
import { HIDDEN } from './ifc-vis.js';
import { fmtLength } from './measure.js';
import { newGuid, toIfcPoint, toIfcDir, fromIfcPoint, fromIfcDir } from './bcf.js';
import * as photoMat from './photo-materials.js';
import * as paintLib from './paint-bim.js';

export function mountXrPaint(ctx) {
  const { ui, status, fileHost, models, nameOfKey, authorOf, frameC, renderIssues, cur, entryOf, renderChanges, walkOff, measureOff, renderHooks, rebuild, root } = ctx;

  // ---- Export › Collada (0.9 SU.1125, session bim-dae-09): dae-bim.js on cc-collada (collada-write.js = lib/collada, the writer
  // ModelCraft's exportDAE uses too). A .dae for Blender and other 3D programs, or a Google Earth .kmz placed by the model's
  // georeference (IfcMapConversion through its CRS, else IfcSite's latitude / longitude: ifc-geo.js, the same as Measure › Location).
  async function daeChoices(geo, geoText) {
    const hasGeo = !!(geo && !geo.error);
    return new Promise((done) => {
      const radio = (name, value, label, on, off = false) => el('label', { className: 'bc-dae-opt' }, el('input', { type: 'radio', name, value, checked: on, disabled: off, ['data-dae-' + name]: value }), el('span', {}, label));
      const box = (key, label, on, off = false) => el('label', { className: 'bc-dae-opt' }, el('input', { type: 'checkbox', checked: on, disabled: off, ['data-dae-' + key]: '' }), el('span', {}, label));
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-dae-h', 'data-dae-dialog': '' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-dae-h' }, t('dae.dialog.title')),
          el('p', {}, t('dae.dialog.lede')),
          el('fieldset', { className: 'bc-dae-set' }, el('legend', {}, t('dae.dialog.format')),
            radio('format', 'dae', t('dae.dialog.format.dae'), true), radio('format', 'kmz', t('dae.dialog.format.kmz'), false, !hasGeo)),
          box('geo', t('dae.dialog.geo'), hasGeo, !hasGeo),
          el('p', { className: 'bc-muted bc-dae-geo', 'data-dae-geo-text': hasGeo ? 'found' : 'none' }, geoText),
          el('fieldset', { className: 'bc-dae-set' }, el('legend', {}, t('dae.dialog.height')),
            radio('height', 'ground', t('dae.dialog.height.ground'), true, !hasGeo), radio('height', 'model', t('dae.dialog.height.model'), false, !hasGeo)),
          box('spaces', t('dae.dialog.spaces'), false),
          box('hidden', t('dae.dialog.hidden'), false),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-dae-ok': '' }, t('dae.dialog.export')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
      const kmz = dlg.querySelector('[data-dae-format="kmz"]'), geoBox = dlg.querySelector('[data-dae-geo]');
      kmz.addEventListener('change', () => { if (kmz.checked) { geoBox.checked = true; geoBox.disabled = true; } });   // a .kmz always carries the location
      dlg.querySelector('[data-dae-format="dae"]').addEventListener('change', () => { geoBox.disabled = !hasGeo; });
      dlg.addEventListener('close', () => {
        const q = (s) => dlg.querySelector(s);
        const out = dlg.returnValue === 'ok' ? { format: q('[data-dae-format]:checked')?.value || 'dae', geo: q('[data-dae-geo]').checked && hasGeo, height: q('[data-dae-height]:checked')?.value || 'ground', spaces: q('[data-dae-spaces]').checked, hidden: q('[data-dae-hidden]').checked } : null;
        dlg.remove();
        done(out);
      });
      document.body.append(dlg);
      dlg.showModal();
    });
  }
  async function exportDae() {
    const shown = models.filter((m) => m.visible !== false);
    if (!ctx.viewer || ctx.mode !== 'ifc' || !shown.length) { status(t('dae.none'), true); return; }
    ctx.modelUi?.need3d();
    const D = await import('./dae-bim.js');
    const ent = shown.includes(cur()) ? cur() : shown[0];   // the georeference and level 0 come from the model in front
    const place = ctx.viewer.modelMatrix(ent.mi), lift = D.daeLift(ent, place);
    let geo = null;
    try {
      const [crs, pick] = await Promise.all([import('./crs.js'), import('./crs-pick.js')]);
      geo = await D.daeGeo(ent, { place, lift, crs, pick });
    } catch (err) { geo = { error: 'math', why: String(err.message || err) }; }
    const f6 = (v) => (Math.round(v * 1e6) / 1e6).toFixed(6);
    const geoText = !geo ? t('dae.dialog.geo.none')
      : geo.error ? t('dae.dialog.geo.failed', { why: geo.error === 'unknown' || geo.error === 'nocode' ? t('geo.crs.' + geo.error, { crs: geo.crs }) : geo.why || geo.error })
        : t('dae.dialog.geo.found', { lat: f6(geo.lat), lon: f6(geo.lon), heading: (Math.round(geo.heading * 10) / 10).toFixed(1), source: geo.source === 'map' ? t('dae.dialog.geo.source.map', { crs: geo.crs }) : t('dae.dialog.geo.source.site') });
    const pick = await daeChoices(geo, geoText);
    if (!pick) return;
    status(t('dae.making'));
    try {
      const placed = pick.geo || pick.format === 'kmz' ? D.geoPlace(geo, pick.height) : null;
      const base = (ctx.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
      const { text, report } = await D.bimDae(models, {
        name: base, matrixOf: (mi) => ctx.viewer.modelMatrix(mi), spaces: pick.spaces, lift, geo: placed,
        isHidden: pick.hidden ? null : (key) => ctx.viewer.vis.state(key) === HIDDEN,
        progress: (d, n) => status(t('dae.progress', { done: d.toLocaleString(), total: n.toLocaleString() })),
      });
      // MW.329: the bytes are made once; the review (Settings › Review exports before download) shows them, Download saves that same buffer
      let file, bytes, mime;
      if (pick.format === 'kmz' && placed) {
        const { zip } = await import('./bcf.js');
        file = base + '.kmz'; mime = 'application/vnd.google-earth.kmz'; bytes = D.bimKmz(text, placed, { name: base, zip });
      } else { file = base + '.dae'; mime = 'model/vnd.collada+xml'; bytes = new TextEncoder().encode(text); }
      const doneText = placed ? t('dae.done.geo', { name: file, n: report.elements, mats: report.materials, lat: f6(placed.lat), lon: f6(placed.lon) }) : t('dae.done', { name: file, n: report.elements, mats: report.materials });
      const hid = (key) => ctx.viewer.vis.state(key) === HIDDEN;
      const { reviewFlow } = await import('./export-review-flow.js');
      const res = await reviewFlow({ format: pick.format === 'kmz' && placed ? 'kmz' : 'dae', name: file, mime, bytes, report: { ...report, format: pick.format === 'kmz' && placed ? 'KMZ (Collada)' : 'Collada', version: '1.4.1', units: 'm', up: 'Z', objects: report.elements }, models, viewer: ctx.viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost, status, spaces: !!pick.spaces, isOut: pick.hidden ? null : (key) => (hid(key) ? 'hidden' : null), doneText });   // i18n-ignore: file format name in the export report
      window.bimcraftDae.last = { file, report, geo: placed, pick, bytes: bytes.length, review: res };
    } catch (err) { status(t('dae.failed', { why: String(err.message || err) }), true); }
  }

  const xrLayers = new WeakMap();
  let xrNext = 1;
  /** Changes when a model is loaded again (an edit, someone's in a live session): the headset then rebuilds its copy. */
  const xrVersion = () => { if (!ctx.viewer) return -1; let v = 0; for (const L of ctx.viewer.layers.values()) { if (!xrLayers.has(L)) xrLayers.set(L, xrNext++); v = v * 31 + xrLayers.get(L); } return v; };
  async function openVr() {
    if (ctx.xrOn) return;
    if (safeGfx().on) { status(t('safegfx.off'), true); return; }   // MW.1058
    if (ctx.xrWhy) { status(t('xr.why.' + ctx.xrWhy), true); return; }
    if (!ctx.viewer || ctx.mode !== 'ifc' || ctx.viewer.box.isEmpty()) { status(t('ui.render.none'), true); return; }
    ctx.modelUi?.need3d();
    const [X, R, PB, L] = await Promise.all([import('./xr/xr-session.js'), import('./render-bim.js'), import('./paint-bim.js'), import('./render/looks.js')]);
    const settings = L.cleanSettings((await import('./view-render-store.js')).readSettings());
    const ent = cur(), site = ent ? R.bimSite(ent.ifc.api, ent.model.modelID) : null;
    const paints = () => new Map(models.map((m) => [m.mi, { paint: PB.readPaint(m.ifc.api, m.model.modelID), api: m.ifc.api, mid: m.model.modelID, keyBase: m.model.keyBase || 0, C: [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)] }]));
    const live = globalThis.bimcraftLive?.live;
    const cam = ctx.viewer.camera, tgt = ctx.viewer.controls.target;
    try {
      ctx.xrOn = await X.startXR({
        scene: () => R.bimScene(ctx.viewer, settings, R.bimSun(site, settings, ent ? ctx.viewer.modelMatrix(ent.mi) : null), paints()),
        version: xrVersion,
        appCamera: () => ({ eye: cam.position.toArray(), target: tgt.toArray() }),
        format: (m) => fmtLength(m),
        settings,
        addIssue: (x) => {   // the camera and point arrive in the viewer's space: to the model's own (BCF) coordinates
          const C = frameC(), now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
          const vp = { guid: newGuid(), camera: { kind: 'perspective', viewPoint: toIfcPoint(C, x.camera.viewPoint), direction: toIfcDir(C, x.camera.direction), up: toIfcDir(C, x.camera.up), fov: x.camera.fov },
            selection: [], visibility: { defaultVisible: true, exceptions: [] }, clipping: [], snapshot: x.snapshot };
          ctx.issues.push({ guid: newGuid(), title: x.title, status: 'Open', type: 'Issue', author: authorOf() || 'BimCraft', created: now, description: x.description, comments: [], viewpoints: [vp] });   // i18n-ignore: BCF values
          renderIssues();
        },
        presence: live ? { send: (p) => live.setPresence(p), peers: () => live.peers(), nameOf: (c) => live.nameOf(c) } : null,
        onExit: (pose) => {
          ctx.xrOn = null;
          if (pose) { cam.position.set(...pose.eye); tgt.set(...pose.target); ctx.viewer.controls.update(); ctx.viewer.render(); }
          status(t('xr.ended'), false, true);
        },
      });
      window.bimcraftXr = ctx.xrOn;   // the running session (tests read its state())
      status(t('xr.started'));
    } catch (e) {
      ctx.xrOn = null;
      status(t('xr.failed', { error: String(e?.message || e) }), true);
    }
  }

  async function openPaint() {
    if (!ctx.viewer || ctx.mode !== 'ifc' || ctx.viewer.box.isEmpty() || !ctx.editor) { status(t('paint.nomodel'), true); return; }
    if (!ctx.paintUi) {
      const { mountPaint } = await import('./paint-ui-bim.js');
      ctx.paintUi = mountPaint({
        root, parent: ui.canvasWrap,
        viewer: () => ctx.viewer,
        target: (key) => { const ent = entryOf(key); if (!ent || ent !== cur() || !ctx.editor) return null; return { editor: ctx.editor, id: key - (ent.model.keyBase || 0), C: [...ent.ifc.api.GetCoordinationMatrix(ent.model.modelID)], P: ctx.viewer.modelMatrix(ent.mi) }; },
        selection: () => [...ctx.viewer.selection],
        nameOfKey,
        rebuild: (key) => rebuild(key),
        afterEdit: () => renderChanges(),
        status: (text, isError, fade) => status(text, isError, fade),
        download: (name, text, type) => fileHost.download(text, name, type),
        favouriteUsed: () => photoMat.refresh(models.map((m) => ({ api: m.ifc.api, mid: m.model.modelID }))),   // MW.687: a favourite's photo tile is drawn
        beforeOpen: () => { if (ctx.meas) measureOff(); },
        liveTextures: { isOn: () => (ctx.liveTex ? ctx.liveTex.isOn() : true), set: (v) => ctx.liveTex?.on(v) },   // 0.8 RENDER-NEXT
        photo: {   // 0.8 EG.62: a photo → a tiling material of the file (colour tile kept in the IFC; roughness and relief worked out from it)
          record: (id) => photoMat.readRecords(ctx.editor.api, ctx.editor.mid).records.find((r) => r.id === id),   // MW.687
          make: async (file, { size }) => {
            if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 32 * 1048576) throw new Error(t('paint.photo.type'));
            const { decodePhoto } = await import('./photo-material.js');
            const photo = await decodePhoto(file.type, new Uint8Array(await file.arrayBuffer()));
            const have = photoMat.readRecords(ctx.editor.api, ctx.editor.mid).records;
            if (have.length >= photoMat.MAX_MATERIALS) throw new Error(t('paint.photo.many', { n: photoMat.MAX_MATERIALS }));
            const name = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_\-.]+/g, ' ').trim() || t('paint.photo.default_name');
            const made = photoMat.makeFromPhoto(photo, { name, size });
            photoMat.remember(made.record, made.maps.color);
            ctx.editor.modelChange(photoMat.writeOp([...have, made.record]), { label: made.record.name, verb: t('paint.photo.verb') });
            await photoMat.refresh(models.map((m) => ({ api: m.ifc.api, mid: m.model.modelID })));
            renderChanges();
            return { id: made.record.id, name: made.record.name, size: made.record.size, seam: made.stats.seam };
          },
          remove: async (id) => {
            const used = [...paintLib.readPaint(ctx.editor.api, ctx.editor.mid).values()].filter((p) => p.all === id || Object.values(p.sides).includes(id)).length;
            if (used) throw new Error(t('paint.photo.in_use', { n: used }));
            const have = photoMat.readRecords(ctx.editor.api, ctx.editor.mid).records, gone = have.find((r) => r.id === id);
            if (!gone) throw new Error(t('paint.photo.missing'));
            ctx.editor.modelChange(photoMat.writeOp(have.filter((r) => r.id !== id)), { label: gone.name, verb: t('paint.photo.removed_verb') });
            await photoMat.refresh(models.map((m) => ({ api: m.ifc.api, mid: m.model.modelID })));
            renderChanges();
            return gone.name;
          },
        },
        onClose: () => { ctx.setPressed('paint', false, 'paint-open'); },
      });
    }
    if (ctx.paintUi.isOpen()) { ctx.paintUi.close(); return; }
    ctx.modelUi?.need3d();   // 0.6 BIM-F5: the palette sits over the 3D view, so the plan-only layout shows it beside the plan
    ctx.paintUi.open();
    ctx.setPressed('paint', true, 'paint-open');
  }
  // ---- Views (0.5 RC.7, session render): saved cameras and walkthroughs in the IFC (views-ui-bim.js + views-bim.js) ----
  // 0.8 WALK: a saved walkthrough as a rendered video, frame by frame, in the shared Render video dialog (render/video-ui.js, the one ModelCraft uses).
  // The camera of frame i is the walk's eye and direction at that second (views-bim.js viewAt), in the 3D view's own coordinates.
  async function renderWalkVideo(walk, choice = null) {
    if (!ctx.viewer || ctx.mode !== 'ifc' || ctx.viewer.box.isEmpty() || !walk || !walk.pts || walk.pts.length < 2) { status(t('ui.render.none'), true); return; }
    ctx.modelUi?.need3d();
    const [{ openVideoDialog }, { viewAt }, H, { readAllDoors }] = await Promise.all([import('./render/video-ui.js'), import('./views-bim.js'), renderHooks({ viewRender: false }), import('./walk-doors.js')]);
    const C = frameC(), end = walk.pts[walk.pts.length - 1].t;
    // MW.1789: "Use the settings of view": that view's sun, sky, exposure, white balance, tone and shadows; none = as before
    const { walkViewControl } = await import('./walk-view-ui.js');
    const look = walkViewControl(choice, H.saved);
    // MW.70: the doors open for the walk's eye as they do in Walk; with Doors open by themselves off they stay as modelled
    const eyeAt = (sec) => { const at = viewAt(walk, sec), p = fromIfcPoint(C, at.pos), d = fromIfcDir(C, at.dir); return { x: p[0], y: p[1], z: p[2], fx: d[0], fz: d[2] }; };
    openVideoDialog({
      scene: (st) => {
        const auto = root.querySelector('[data-walk-doors]')?.checked !== false;
        const sc = H.doorScene(st, auto ? readAllDoors(models.length ? models : [cur()].filter(Boolean)) : [], eyeAt, end, auto);
        const display = look.display();
        sc.frameAt = (sec) => ({
          display,
          matrices: sc.doorsAt?.(sec),
          camera(aspect) {
            const at = viewAt(walk, sec), pos = fromIfcPoint(C, at.pos), dir = fromIfcDir(C, at.dir), c = ctx.viewer.camera.clone();
            c.position.set(pos[0], pos[1], pos[2]); c.up.set(0, 1, 0); c.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]);
            if (c.isPerspectiveCamera) c.aspect = aspect;
            c.updateProjectionMatrix(); c.updateMatrixWorld(true);
            return { world: c.matrixWorld.elements.slice(), proj: c.projectionMatrix.elements.slice() };
          },
        });
        return sc;
      },
      length: () => end,
      fps: 30,
      viewSize: () => ({ w: ui.canvas.clientWidth, h: ui.canvas.clientHeight }),
      get settings() { return look.settings(); },   // read at each Render
      extra: look.extra,
      video: null,
      saveVideo: () => {},
      download: (blob, name) => fileHost.download(blob, name, blob.type),
      fileBase: () => (ctx.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '') + ' ' + walk.name,
      parent: root,
      onClose: () => ctx.viewer.render(),
    });
  }

  // MW.1333: the presentation video: the Views panel's shot list in the same video dialog, with captions, cards and a soundtrack
  async function renderPresentation({ state, save }) {
    if (!ctx.viewer || ctx.mode !== 'ifc' || ctx.viewer.box.isEmpty()) { status(t('ui.render.none'), true); return; }
    ctx.modelUi?.need3d();
    const [{ openVideoDialog }, { openPresentationVideo }, H, { readAllDoors }] = await Promise.all([import('./render/video-ui.js'), import('./presentation-ui.js'), renderHooks({ viewRender: false }), import('./walk-doors.js')]);
    openPresentationVideo({
      openVideoDialog, H, state, save, viewer: ctx.viewer, C: frameC(), fromIfcPoint, fromIfcDir,
      doors: () => readAllDoors(models.length ? models : [cur()].filter(Boolean)),
      walkDoorsOn: () => root.querySelector('[data-walk-doors]')?.checked !== false,
      viewSize: () => ({ w: ui.canvas.clientWidth, h: ui.canvas.clientHeight }),
      download: (blob, name) => fileHost.download(blob, name, blob.type),
      fileBase: () => (ctx.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '') + ' presentation',   // i18n-ignore: a file name
      parent: root,
      onClose: () => ctx.viewer.render(),
    });
  }

  /** 0.14 MW.390: the Views panel's API, mounted but not opened (the Render dialog's ready cameras save views through it). */
  async function ensureViews() {
    if (!ctx.viewsUi) {
      const { mountViews } = await import('./views-ui-bim.js');
      ctx.viewsUi = mountViews({
        root, parent: ui.canvasWrap,
        viewer: () => ctx.viewer,
        editor: () => (ctx.mode === 'ifc' ? ctx.editor : null),
        frameC,
        crop: { get: () => ctx.pc?.crop?.(), set: (c) => ctx.pc?.setCrop?.(c) },   // 0.14: a saved view keeps the point cloud's crop box
        section: {   // MW.911: a saved view keeps the section plane or box; set after the exploded view (the cut's bounds follow it)
          get: () => { const c = window.bimcraftSection?.get(), turn = ctx.viewer.sectionTurn; return c ? { ...structuredClone(c), ...(turn ? { turn } : {}) } : null; },
          set: (c) => {
            const s = window.bimcraftSection;
            if (!s) return;
            if (!c) { if (s.get()) s.set(null); return; }
            const apply = () => { const { turn, ...cut } = structuredClone(cleanSection(c, ctx.viewer.sizeIfc()) || c); s.set(cut); };
            apply();
            if ((ctx.viewer.sectionTurn || 0) !== (c.turn || 0)) { ctx.viewer.setSectionTurn(c.turn || 0); apply(); }   // the view's numbers are in the frame it was saved in
          },
        },
        phase: { get: () => ctx.phasesUi?.state?.view || 'all', pale: () => ctx.phasesUi?.state?.pale === true, set: (m, pale) => ctx.phasesUi?.setView?.(m, pale) },   // 0.14 MW.548: a saved view keeps its phase view
        explode: { get: () => ctx.explodeUi?.get?.() ?? null, set: (x) => ctx.explodeUi?.set?.(x) },   // 0.14 MW.346: a saved view keeps the exploded view
        services: { get: () => ctx.servicesView?.get?.() ?? null, set: (x) => ctx.servicesView?.set?.(x) },   // MW.1704
        design: { get: () => ctx.designOptionsUi?.get3d?.() || null, set: (c) => ctx.designOptionsUi?.set3d?.(c) },   // 0.14 MW.286: a saved view keeps the design options it shows
        look: { get: () => ({ look: ctx.viewer.look, time: ctx.viewer.time, soft: ctx.viewer.soft }), set: (l, tm, soft) => { ctx.viewer.setLook(l); ctx.viewer.setTime(tm ?? 12); ctx.viewer.setSoft(soft === true); } },   // 0.14 MW.353: a saved view keeps the look and the time of day
        stopWalk: () => { if (ctx.walking) walkOff(); },
        status: (text, isError, fade) => status(text, isError, fade),
        afterEdit: () => renderChanges(),
        renderWalk: (walk, choice) => renderWalkVideo(walk, choice),   // 0.8 WALK
        renderShow: (deps) => renderPresentation(deps),   // MW.1333
        onClose: () => ctx.setPressed('views', false, 'saved-views'),
      });
    }
    return ctx.viewsUi;
  }
  ctx.ensureViews = ensureViews;
  async function openViews() {
    if (!ctx.viewer || ctx.mode !== 'ifc' || ctx.viewer.box.isEmpty() || !ctx.editor) { status(t('views.nomodel'), true); return; }
    await ensureViews();
    if (ctx.viewsUi.isOpen()) { ctx.viewsUi.close(); return; }
    ctx.modelUi?.need3d();   // 0.6 BIM-F5: views are cameras of the 3D view
    ctx.viewsUi.open();
    ctx.setPressed('views', true, 'saved-views');
  }

  // ---- Export › FBX (0.13 ORS5.2, lane mw-fbx): fbx-bim.js on cc-fbx (fbx-write.js = lib/fbx). Every element named, in its storey and
  // building, with its colours, in metres, Y up; hidden elements and spaces are left out. No dialog: one click, one file. ----
  async function exportFbx() {
    const shown = models.filter((m) => m.visible !== false);
    if (!ctx.viewer || ctx.mode !== 'ifc' || !shown.length) { status(t('fbx.none'), true); return; }
    ctx.modelUi?.need3d();
    status(t('fbx.making'));
    try {
      const F = await import('./fbx-bim.js');
      const base = (ctx.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
      const { bytes, report } = await F.bimFbx(models, {
        name: base, matrixOf: (mi) => ctx.viewer.modelMatrix(mi),
        isHidden: (key) => ctx.viewer.vis.state(key) === HIDDEN,
        progress: (d, n) => status(t('dae.progress', { done: d.toLocaleString(), total: n.toLocaleString() })),
      });
      const file = base + '.fbx';
      const doneText = t('fbx.done', { name: file, n: report.elements, storeys: report.storeys, mats: report.materials, tris: report.triangles.toLocaleString() });
      const { reviewFlow } = await import('./export-review-flow.js');   // MW.329: prepare, review, then download the same bytes
      const res = await reviewFlow({ format: 'fbx', name: file, mime: 'application/octet-stream', bytes, report: { ...report, format: 'FBX', version: '7.4 binary', units: 'm', up: 'Y', objects: report.elements }, models, viewer: ctx.viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost, status, spaces: false, isOut: (key) => (ctx.viewer.vis.state(key) === HIDDEN ? 'hidden' : null), doneText });
      window.bimcraftFbx.last = { file, report, bytes: bytes.length, review: res };
    } catch (err) { status(t('fbx.failed', { why: String(err.message || err) }), true); }
  }

  return { exportDae, exportFbx, openVr, openPaint, openViews };
}

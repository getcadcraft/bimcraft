/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-ui.js — point clouds in BimCraft's 3D view (0.5 SG.1, suggestions #507 "test the workflow completely within
 * BimCraft" and #600 "as-built drawings"). Imported by bimcraft.js the first time a cloud is opened.
 *
 *   const pc = installClouds(host)   host = { root, viewer(), ensureViewer(), models(), status, frame, sendHandoff }
 *   await pc.open(file)               LAS / LAZ / XYZ / PTS / PLY / PCD / PTX into the scene, beside an open model (or on its
 *                                     own); a scanner maker's own format (RCP, RCS, FLS, LGS, TZF, ZFS) shows a card instead:
 *                                     what it is, how to export E57 or LAS, a link to help point-cloud-formats (0.6 PF.3)
 *   pc.card()                         → the card's format id while it shows, else null
 *   pc.snap(clientX, clientY)         → { point, dist, index } | null   the drawn cloud point under the pointer (Measure)
 *   pc.locate(point)                  → { lon, lat, e, n, h, crs } | null   a cloud point's place on the earth (its own system)
 *   pc.has() · pc.toggleBar() · pc.remove() · pc.state()   (state for tests)
 *
 * Placement in the scene (Place): "Model coordinates" — the cloud's numbers are the model's own (the file's IFC
 * coordinates, so a scan registered to the design lines up); "Map coordinates" — through the model's IfcMapConversion
 * (the cloud in the model's projected system); "Centered on the model" — the cloud's middle on the model's middle, its
 * bottom on the model's bottom. On open: map when the model has a map conversion and the cloud names a system, else model
 * coordinates when they put the cloud near the model, else centered (said). Alone, a cloud sits round the origin.
 * The placement is worked out when it is chosen and then kept: drawing or editing the model never moves the cloud.
 * The bar (`[data-cloudbar]`): colour by, point size, points to show (re-reads the file), units when the file does not
 * say, placement, the slice (off / top / front / side, where, how thick — the as-built cut to trace from), Trace in CadCraft
 * (hands the file over; CadCraft attaches it under the drawing), hide, remove. Its choices persist in localStorage
 * "bimcraft.cloud" {color, size, budget, thick}.
 * Which way is up (`[data-cloud-orient]`, cloud-turn.js): the file's up axis, quarter turns and a typed angle about the vertical, two
 * small tilts. The turn is part of base() (file → metres, Z up), so placement, slices, snapping, the plan's slice, the scan
 * comparison and Walls from the scan all follow it; locate() still answers in the file's own coordinates. Remembered per file name.
 */
import { readCloudInfo, loadCloud, colorize, colorModes, cloudSummary, nativeCard, UNIT_M } from './pointcloud.js';
import { nativeCloud, CLOUD_NATIVE } from './cloud-types.js';
import { CloudLayer, M4 } from './pointcloud-three.js';
import { readGeoref } from './ifc-geo.js';
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';   // 0.15 MW.627: the crop box is kept in the project
import { t } from './i18n.js';
import { getDisplayUnits, lenMark, parseLen } from './model-units.js';   // GH.3-A: the slice's lengths follow the display unit
import { mountCrop } from './cloud-crop-ui.js';   // 0.14: the crop box
import { loadCrop, saveCrop, readCloudCrop, setCloudCrop, legacyCloudCrop, scanId, sameCrop } from './cloud-crop.js';
import { turnMatrix, turnControls, loadTurn, saveTurn, isTurned, normalizeTurn, NO_TURN } from './cloud-turn.js';   // which way is up (0.14)

const BUDGETS = [1e6, 2e6, 5e6, 10e6];
const SLICE_N = { top: [0, 1, 0], front: [0, 0, 1], side: [1, 0, 0] };   // viewer space (Y up)
const AXIS_I = { top: 1, front: 2, side: 0 };

export function installClouds(host) {
  const pref = { color: 'rgb', size: 2, budget: 2e6, thick: 0.1 };
  try {
    const v = JSON.parse(localStorage.getItem('bimcraft.cloud') || '{}') || {};
    if (['rgb', 'height', 'intensity', 'class', 'single'].includes(v.color)) pref.color = v.color;
    if (Number.isFinite(v.size) && v.size >= 1 && v.size <= 8) pref.size = v.size;
    if (BUDGETS.includes(v.budget)) pref.budget = v.budget;
    if (Number.isFinite(v.thick) && v.thick > 0 && v.thick <= 5) pref.thick = v.thick;
  } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem('bimcraft.cloud', JSON.stringify(pref)); } catch (e) { /* private window */ } };

  let layer = null, cloud = null, file = null, info = null, place = 'own', unit = null, slice = null, notes = [];
  let abort = null;
  let adjustM = null;   // DF.22 (bim-draw): the alignment (pc.adjust), kept in the placement's own frame: placed = placeM · adjustM
  let placeM = null;    // the placement, worked out when it is chosen (open, Place, Units, another model) and then kept
  let turn = { ...NO_TURN };   // which way is up (cloud-turn.js)
  let chosen = false;          // the person picked Place themselves: a turn keeps their choice
  // 0.14: the crop box (cloud-crop-ui.js); the box is kept per file name and with each saved 3D view (views-ui-bim.js)
  /** Model space (the first model's IFC coordinates, Z up) → the viewer: the scene's placement of that model times its coordination matrix; null with no model. */
  function modelFrame() {
    const ent = first(), v = host.viewer();
    if (!ent || !v) return null;
    return M4.mul(v.modelMatrix(ent.mi), [...ent.ifc.api.GetCoordinationMatrix(ent.model.modelID)]);
  }
  const cropUi = mountCrop({ viewer: () => host.viewer(), layer: () => layer, frameC: modelFrame, t, status: (...a) => host.status(...a),
    changed: () => { cropChanged(); },
    cloudBounds: () => { const b = layer?.box(); return b ? { min: b.min.toArray(), max: b.max.toArray() } : null; } });
  /** 0.15 MW.627: the working box is kept in the project file (one change on the main undo stack); with no editor (a drawing, no model) it stays in this browser as before. */
  function cropChanged() {
    if (!file) return;
    const ed = host.editor?.(), c = cropUi.get();
    if (ed && ed.mid != null) {
      let now; try { now = readCloudCrop(new ModelWriter(ed.W, ed.api, ed.mid), file.name, scanId(info)); } catch (e) { now = undefined; }
      if (!(now === undefined ? !c : now === null ? !c : (c && sameCrop(now, c)))) { try { ed.modelChange(setCloudCrop(file.name, c, scanId(info)), { label: t('pc.crop.undo'), verb: null }); } catch (e) { host.status(String(e.key ? t(e.key) : e.message), true); } }
    } else saveCrop(file.name, c);
    host.afterEdit?.();
    window.dispatchEvent(new CustomEvent('bimcraft-cloud-crop'));
  }
  /** The box this cloud has when it opens: the project's, else one an older build kept in this browser (moved into the project once). */
  function startCrop(name) {
    const ed = host.editor?.();
    if (!ed || ed.mid == null) return loadCrop(name);
    const id = scanId(info), wr = new ModelWriter(ed.W, ed.api, ed.mid);
    let stored; try { stored = readCloudCrop(wr, name, id); } catch (e) { stored = undefined; }
    if (stored !== undefined) {
      // a box an older build kept under the file name alone: this scan takes it as its own row (another scan of the same name no longer shares it)
      try { if (legacyCloudCrop(wr, name, id)) ed.modelChange(setCloudCrop(name, stored, id), { label: t('pc.crop.moved'), verb: null }); } catch (e) { /* read as it is */ }
      return stored;
    }
    const old = loadCrop(name);
    if (old) { try { ed.modelChange(setCloudCrop(name, old, id), { label: t('pc.crop.moved'), verb: null }); } catch (e) { /* kept in the browser */ } }
    return old;
  }
  if (typeof window !== 'undefined') window.bimcraftCloudPreview = (c) => cropUi.preview(c);   // 0.15 MW.627: a saved 3D view's picture on a sheet is drawn with that view's box (sheet-3d.js)
  const bar = buildBar();
  const secBar = host.root.querySelector('[data-sectionbar]'), toolbar = host.root.querySelector('[data-toolbar]');
  secBar.after(bar.el);
  // under the toolbar, and under the section bar while that shows (both sit over the top of the view); the card likewise
  let card = null;
  function position() {
    for (const box of [bar.el, card]) {
      if (!box || box.hidden) continue;
      const st = box.offsetParent?.getBoundingClientRect();
      if (!st) continue;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const mb = host.root.querySelector('[data-plan-wrap]:not([hidden]) [data-modelbar]');   // the plan's Draw bar (bim-draw DF.22)
      const above = [toolbar, secBar, mb].filter((x) => x && !x.hidden && x.offsetParent).map((x) => x.getBoundingClientRect().bottom);
      if (above.length) box.style.setProperty('--bc-cloud-top', ((Math.max(...above) - st.top) / rem + 0.4).toFixed(3) + 'rem');
    }
  }
  new ResizeObserver(position).observe(toolbar);
  new ResizeObserver(position).observe(secBar);
  { // the plan's Draw bar (bim-draw DF.22): stack under it while its plan shows
    const mbar = host.root.querySelector('[data-modelbar]'), plan = host.root.querySelector('[data-plan-wrap]');
    if (mbar) new ResizeObserver(position).observe(mbar);
    if (plan) new MutationObserver(position).observe(plan, { attributes: true, attributeFilter: ['hidden'] });
  }
  new MutationObserver(position).observe(secBar, { attributes: true, attributeFilter: ['hidden', 'style'] });
  new MutationObserver(position).observe(bar.el, { attributes: true, attributeFilter: ['hidden'] });

  // ---- a scanner maker's own format (0.6 PF.3): a card, not an error ----
  function showCard(name, format) {
    host.ensureViewer();
    const w = nativeCard(name, format);
    card?.remove();
    card = el('div', { className: 'bc-sectionbar bc-cloudbar', 'data-cloud-card': format, role: 'alertdialog', 'aria-labelledby': 'bc-cloud-card-title' },
      el('strong', { id: 'bc-cloud-card-title' }, w.title),
      el('span', { 'data-cloud-card-body': '' }, w.body),
      el('span', { className: 'bc-sub', 'data-cloud-card-how': '' }, w.how),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cloud-card-help': '', onClick: () => window.cadcraftHelp?.open('point-cloud-formats') }, t('pc.native.help')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cloud-card-close': '', onClick: () => { card?.remove(); card = null; } }, t('pc.native.close')));
    bar.el.after(card);
    position();
    host.status(t('pc.native.short', { name, format: CLOUD_NATIVE[format].name }), true);
    card.querySelector('[data-cloud-card-help]').focus();
  }

  // ---- open ----
  async function open(f, keepAdjust = false) {
    const nat = nativeCloud(f.name, new Uint8Array(await f.slice(0, 16).arrayBuffer()));
    if (nat) { showCard(f.name, nat); return; }
    card?.remove(); card = null;
    if (!keepAdjust) adjustM = null;
    const v = host.ensureViewer();
    host.status(t('pc.reading', { file: f.name }));
    await host.frame();
    const nfo = await readCloudInfo(f);
    if (nfo.crs === null && nfo.code === null && nfo.las) { /* las.js has said why in crsNote */ }
    // 0.10 BK.8 (units on import): a cloud whose file states no unit is asked about before it is loaded and placed (the shell's one
    // dialog, remembered per file); it was read as meters with a note. The Units list in the bar still changes it afterwards.
    let said = null;
    if (!nfo.unit && window.ccImportUnits) {
      said = await window.ccImportUnits.resolve({ file: f, format: t('pc.units.format'), stated: null, choices: ['m', 'ft', 'usft'], suggest: 'm' });
      if (!said) { host.status(t('pc.units.notgiven', { file: f.name }), true); return; }
    }
    abort?.abort();
    abort = new AbortController();
    const t0 = performance.now();
    const c = await loadCloud(f, nfo, { budget: pref.budget, signal: abort.signal, progress: (p) => host.status(t('pc.loading', { file: f.name, pct: Math.round(p * 100) })) });
    abort = null;
    file = f; info = nfo; cloud = c;
    turn = loadTurn(f.name); chosen = false;
    unit = c.unit || (said ? (said.unit === 'usft' ? 'ftUS' : said.unit) : null);
    notes = [...c.notes];
    if (said) notes.push(said.text); else if (!unit) notes.push(t('pc.units.assumed'));
    if (!layer) layer = new CloudLayer({ renderer: v.renderer, camera: () => v.camera, parent: v.root, render: () => v.render(), patch: (m) => v.clipped(m) });
    layer.setPixelRatio(v.renderer.getPixelRatio());
    layer.set(c, M4.I());
    layer.setSize(pref.size);
    cropUi.set(startCrop(f.name));
    if (!colorModes(c).includes(pref.color)) pref.color = c.rgb ? 'rgb' : 'height';
    paint();
    v.extraBoxes = [() => layer?.box()];
    place = autoPlace();
    settle();
    applyPlace(true);
    slice = null;
    layer.setSlice(null);
    fillBar();
    bar.el.hidden = false;
    host.cloudShown?.(true);
    const s = cloudSummary(c);
    offerReproject(true).catch(() => {});   // 0.8 D8.9 item 3: a cloud in another system than the model's is offered the model's
    host.status(t('pc.opened', { file: f.name, kept: s.kept.toLocaleString('en-US'), read: s.read.toLocaleString('en-US'), s: ((performance.now() - t0) / 1000).toFixed(1) }) + (notes.length ? ' ' + notes.join(' ') : ''), false, !notes.length);
  }


  // ---- 0.8 D8.9 item 3: reproject the loaded cloud into the model's system (the file on disk is never touched; opening it again gives its own system back) ----
  async function offerReproject(auto) {
    if (!cloud || !file) return;
    const ent = first();
    if (!ent) { if (!auto) host.status(t('georef.file.nomodel'), true); return; }
    const [P, GU, GC, C] = await Promise.all([import('./crs-pick.js'), import('./georef-ui.js'), import('./georef-cloud.js'), import('./crs.js')]);
    if (!C.catalogLoaded()) await C.loadCatalog();
    const g = geo(ent), ms = g ? P.modelSystem(g.crs) : null, modelCrs = ms ? ms.crs : null;
    if (auto && (!modelCrs || !info.crs || P.sameCoordinates(info.crs, modelCrs))) return;
    const f = file, mine = cloud;
    const d = await GU.decideFile({ file: f, fileCrs: info.crs, modelCrs, box: [mine.min[0], mine.min[1], mine.max[0], mine.max[1]], say: (...a) => host.status(...a) });
    if (cloud !== mine) return;
    if (d?.from && !info.crs) { info.crs = d.from; info.code = d.from.code; }
    if (!d || d.action !== 'reproject') { if (d?.problems?.length) GU.sendProblems(d.problems); return; }
    const r = await GU.runReproject({ xy: GC.cloudXY(mine), from: d.from, to: modelCrs, file: f, say: (...a) => host.status(...a) });
    if (!r || cloud !== mine) return;
    if (r.refused) { GU.sendProblems(r.problems); host.status(r.problems[0].text, true); return; }
    const per = (u) => UNIT_M[u] || 1;
    const zFactor = per(mine.zUnit || mine.unit) / per(modelCrs.unit);
    const was = mine.n, { dropped } = GC.applyCloud(mine, r.xy, { unit: modelCrs.unit, zFactor });
    info.crs = modelCrs; info.code = modelCrs.code; unit = mine.unit;
    layer.set(mine, M4.I());
    paint();
    place = autoPlace(); settle(); applyPlace(true); fillBar();
    GU.sendProblems([...d.problems, ...r.problems]);
    host.status(t('georef.file.done', { n: (was - dropped).toLocaleString('en-US'), file: f.name, from: d.from.name, to: modelCrs.name }) + ' ' + t('georef.file.reopen'), false, true);
  }

  // ---- placement ----
  const uM = () => UNIT_M[unit || 'm'];
  const zM = () => UNIT_M[cloud.zUnit && cloud.unit ? cloud.zUnit : unit || 'm'];
  /** The turn (which way is up) in metres, about the cloud's own box. */
  const turnM = () => turnMatrix(turn, [cloud.min[0] * uM(), cloud.min[1] * uM(), cloud.min[2] * zM()], [cloud.max[0] * uM(), cloud.max[1] * uM(), cloud.max[2] * zM()]);
  /** File units (relative to the origin) → metres, Z up (turned), absolute. */
  const base = () => M4.mul(turnM(), M4.mul(M4.S(uM(), uM(), zM()), M4.T(...cloud.origin)));
  /** The turned cloud's box in metres: its middle across, its bottom. */
  function centreBottom() {
    const R = turnM(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const p = M4.apply(R, [(i & 1 ? cloud.max : cloud.min)[0] * uM(), (i & 2 ? cloud.max : cloud.min)[1] * uM(), (i & 4 ? cloud.max : cloud.min)[2] * zM()]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    }
    return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
  }
  /** Colour by height is by the turned height, not the file's third number. */
  function paint() {
    let c = cloud;
    if (isTurned(turn)) {
      const R = turnM(), a = R[2] * uM(), b = R[6] * uM(), d = R[10] * zM(), pos = cloud.pos.slice();
      for (let k = 0; k < cloud.n; k++) pos[k * 3 + 2] = a * cloud.pos[k * 3] + b * cloud.pos[k * 3 + 1] + d * cloud.pos[k * 3 + 2];
      c = { ...cloud, pos };
    }
    layer.setColors(colorize(c, pref.color));
  }
  /** Which way is up changed: place the cloud again; an alignment made on the old turn no longer means anything. */
  function setTurn(next) {
    if (!cloud) return;
    turn = normalizeTurn(next);
    saveTurn(file.name, turn);
    const aligned = !!adjustM;
    adjustM = null;
    notes = [];
    if (!chosen) place = autoPlace();
    settle();
    paint();
    applyPlace(true);
    if (slice) setSlice(slice.axis); else fillBar();
    if (!host.models().length) host.viewer().view('iso');
    host.status([t('pc.turn.done'), aligned ? t('pc.turn.realign') : '', ...notes].filter(Boolean).join(' '), false, true);
  }
  function first() { const ms = host.models(); return ms.length ? ms[0] : null; }
  function modelBox() {
    const v = host.viewer();
    let lo = null, hi = null;
    for (const L of v.layers.values()) {
      if (!L.group.visible || L.box.isEmpty()) continue;
      const b = L.box.clone().applyMatrix4(L.group.matrix);
      lo = lo ? lo.map((x, k) => Math.min(x, b.min.getComponent(k))) : b.min.toArray();
      hi = hi ? hi.map((x, k) => Math.max(x, b.max.getComponent(k))) : b.max.toArray();
    }
    return lo ? { min: lo, max: hi } : null;
  }
  function matrixFor(mode) {
    const v = host.viewer(), ent = first();
    if (mode === 'own' || !ent) return M4.mul(M4.mul(M4.YUP, M4.T(...centreBottom().map((x) => -x))), base());
    const C = [...ent.ifc.api.GetCoordinationMatrix(ent.model.modelID)], P = v.modelMatrix(ent.mi);
    // the model's own coordinates in metres, Z up → the viewer (ifc-geo.js viewerToFile, the other way)
    const toViewer = (m) => M4.mul(M4.mul(P, C), M4.mul(M4.YUP, m));
    if (mode === 'model') return toViewer(base());   // the cloud's numbers are the model's
    if (mode === 'map') {
      const g = geo(ent);
      if (!g || g.kind !== 'map') return null;
      // map metres → map units → the model's file units (IfcMapConversion undone) → metres
      return toViewer(M4.mul(M4.mul(M4.S(g.fileUnitM), M4.inv(g.matrix)), M4.mul(M4.S(1 / g.mapUnitM), base())));
    }
    const mb = modelBox();
    if (!mb) return matrixFor('own');
    const c = [(mb.min[0] + mb.max[0]) / 2, mb.min[1], (mb.min[2] + mb.max[2]) / 2];
    return M4.mul(M4.mul(M4.T(...c), M4.YUP), M4.mul(M4.T(...centreBottom().map((x) => -x)), base()));
  }
  let geoCache = new WeakMap();
  function geo(ent) {
    if (!geoCache.has(ent)) { let g = null; try { g = readGeoref(ent.ifc.api, ent.model.modelID); } catch (e) { g = null; } geoCache.set(ent, g); }
    return geoCache.get(ent);
  }
  /** Is the cloud's middle near the model when placed so (within the model's size, at least 50 m)? */
  function near(mode) {
    const m = matrixFor(mode), mb = modelBox();
    if (!m || !mb) return false;
    const p = M4.apply(m, [0, 1, 2].map((k) => (cloud.min[k] + cloud.max[k]) / 2 - cloud.origin[k]));
    const size = Math.max(50, ...[0, 1, 2].map((k) => mb.max[k] - mb.min[k]));
    return [0, 1, 2].every((k) => p[k] >= mb.min[k] - size && p[k] <= mb.max[k] + size);
  }
  function autoPlace() {
    const ent = first();
    if (!ent) return 'own';
    const g = geo(ent);
    if (g?.kind === 'map' && info.crs && near('map')) {
      const modelCode = Number(g.crs.record?.Code) || g.crs.code;   // 0.8 D8.9: the system the person chose for the model counts first
      if (modelCode && info.code && modelCode !== info.code) notes.push(t('pc.place.crs_differ', { cloud: 'EPSG:' + info.code, model: 'EPSG:' + modelCode }));
      return 'map';
    }
    if (near('model')) return 'model';
    notes.push(t('pc.place.centered'));
    return 'center';
  }
  /** Work the placement out now and keep it: walls drawn later change the model's box ("Centered on the model"), and an
   *  alignment (pc.adjust) is made against the cloud where it is — so the cloud stays put while the model changes. */
  function settle() { placeM = matrixFor(place) || matrixFor('center'); }
  /** The placement with the alignment inside it (pc.adjust). The alignment is kept in the cloud's own frame, not the scene's:
   *  when the cloud is placed again (another model, Place, Units, a re-read) it moves with the cloud. Kept in the scene, a turn
   *  made about the cloud's walls would be made about a point the cloud has left, and swing it away (0.6.1 FIX-061-SQUARE). */
  const placed = () => { if (!placeM) settle(); return adjustM ? M4.mul(placeM, adjustM) : placeM; };
  function applyPlace(fit = false) {
    layer.setMatrix(placed());
    cropUi.refresh();
    const v = host.viewer();
    v.relist();
    if (fit && !host.models().length) v.view('iso');
    if (slice) applySlice();
    host.cloudChanged?.();
  }

  // ---- slice ----
  function sliceRange(axis) {
    const b = layer.box();
    if (!b) return [0, 1];
    const i = AXIS_I[axis];
    return [b.min.getComponent(i), b.max.getComponent(i)];
  }
  function applySlice() {
    if (!slice) { layer.setSlice(null); return; }
    layer.setSlice({ normal: SLICE_N[slice.axis], at: slice.at, half: pref.thick / 2 });
  }
  function setSlice(axis) {
    if (!axis) { slice = null; applySlice(); fillBar(); host.status(''); return; }
    const [lo, hi] = sliceRange(axis);
    // a plan cut at 1.2 m above the lowest point (where walls, doors and windows read), else the middle
    const at = axis === 'top' ? Math.min(hi, lo + 1.2) : (lo + hi) / 2;
    slice = { axis, at };
    applySlice();
    fillBar();
    if (axis === 'top') host.viewer().view('top');
    host.status(t('pc.slice.on.u', { thick: fmt(pref.thick) }), false, true);
  }

  // ---- picking (Measure) ----
  function snap(x, y) {
    if (!layer?.cloud || !layer.visible) return null;
    const v = host.viewer();
    return layer.pick(x, y, v.canvas, 8);
  }
  /** A viewer point back in the cloud's own coordinates (file units). */
  function toCloud(p) {
    const m = M4.inv(M4.mul(placed(), M4.T(...cloud.origin.map((x) => -x))));
    return M4.apply(m, p);
  }
  async function locate(p) {
    if (!cloud || !info.crs) return null;
    const crs = await import('./crs.js');
    if (!crs.catalogLoaded()) await crs.loadCatalog();
    const entry = info.code ? crs.byCode(info.code) : info.crs;   // 0.8 D8.9: a system the person said (or reprojected into) may be their own
    if (!entry || entry.geographic || entry.unit === 'deg') return null;
    const q = toCloud(p);
    const [lon, lat] = crs.transformer(entry, null)(q[0], q[1]);
    return { lon, lat, e: q[0], n: q[1], h: q[2], crs: entry.name, code: entry.code, per: crs.METRES_PER[entry.unit] || 1 };   // per: metres in the cloud's unit (GH.3-A: shown in the display unit)
  }

  // ---- the bar ----
  function buildBar() {
    const sel = (attr, label) => el('label', {}, label, ' ', el('select', { className: 'select-cc bc-select', [attr]: '' }));
    const orient = turnControls({ t: (k) => t('pc.turn.' + k), onChange: setTurn });
    const root = el('div', { className: 'bc-sectionbar bc-cloudbar', 'data-cloudbar': '', hidden: true },
      el('span', { className: 'bc-cloud-name', 'data-cloud-name': '' }),
      el('span', { className: 'bc-sub', 'data-cloud-count': '' }),
      sel('data-cloud-color', t('pc.bar.color')),
      el('label', {}, t('pc.bar.size'), ' ', el('input', { type: 'range', min: '1', max: '8', step: '1', 'data-cloud-size': '' })),
      sel('data-cloud-budget', t('pc.bar.budget')),
      sel('data-cloud-units', t('pc.bar.units')),
      sel('data-cloud-place', t('pc.bar.place')),
      orient.el,
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cloud-system': '', title: t('georef.cloud.title') }, t('georef.cloud.button')),   // 0.8 D8.9 item 3
      el('span', { className: 'bc-sub' }, t('pc.bar.slice')),
      ...['off', 'top', 'front', 'side'].map((a) => el('button', { type: 'button', className: 'bc-tool', 'data-cloud-slice': a, 'aria-pressed': 'false', title: t('pc.slice.' + a + '.title') }, el('span', {}, t('pc.slice.' + a)))),
      el('span', { className: 'bc-cloud-slicectl', 'data-cloud-slicectl': '', hidden: true },
        el('label', {}, t('pc.slice.at'), ' ', el('input', { type: 'range', min: '0', max: '1', step: '0.0005', 'data-cloud-at': '' })),
        el('label', {}, t('pc.slice.thick'), ' ', el('input', { type: 'text', className: 'bc-input bc-num', inputmode: 'decimal', 'data-cloud-thick': '' })),   // GH.3-A: the unit is in the box (the display unit)
        el('span', { className: 'bc-sub', 'data-cloud-atval': '' })),
      cropUi.el,
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cloud-trace': '', hidden: true }, t('pc.trace', { app: host.root.dataset.editApp || 'CadCraft' })),   // i18n-ignore: app name
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cloud-hide': '' }, t('pc.hide')),
      el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-cloud-remove': '' }, t('pc.remove')));
    const q = (s) => root.querySelector(s);
    const b = { el: root, name: q('[data-cloud-name]'), count: q('[data-cloud-count]'), color: q('[data-cloud-color]'), size: q('[data-cloud-size]'), budget: q('[data-cloud-budget]'),
      units: q('[data-cloud-units]'), place: q('[data-cloud-place]'), slicectl: q('[data-cloud-slicectl]'), at: q('[data-cloud-at]'), thick: q('[data-cloud-thick]'), atval: q('[data-cloud-atval]'),
      orient, system: q('[data-cloud-system]'), trace: q('[data-cloud-trace]'), hide: q('[data-cloud-hide]'), remove: q('[data-cloud-remove]') };
    b.color.addEventListener('change', () => { pref.color = b.color.value; save(); paint(); });
    b.size.addEventListener('input', () => { pref.size = Number(b.size.value); save(); layer.setSize(pref.size); });
    b.budget.addEventListener('change', () => { pref.budget = Number(b.budget.value); save(); if (file) host.guard(() => open(file, true)); });
    b.units.addEventListener('change', () => { unit = b.units.value; settle(); applyPlace(true); fillBar(); });
    b.place.addEventListener('change', () => { place = b.place.value; chosen = true; settle(); applyPlace(); host.viewer().view('iso'); });
    root.addEventListener('click', (e) => {
      const s = e.target.closest('[data-cloud-slice]');
      if (s) setSlice(s.dataset.cloudSlice === 'off' ? null : s.dataset.cloudSlice);
    });
    b.at.addEventListener('input', () => { const [lo, hi] = sliceRange(slice.axis); slice.at = lo + (hi - lo) * Number(b.at.value); applySlice(); fillAt(); });
    b.thick.addEventListener('change', () => {
      const v = parseLen(String(b.thick.value), getDisplayUnits()) / 1000;   // metres inside
      if (!(v > 0 && v <= 5)) { host.status(t('pc.slice.thick.bad.u', { max: lenMark(5000, getDisplayUnits()) }), true); b.thick.value = fmt(pref.thick); return; }
      pref.thick = v; save(); applySlice(); fillAt();
    });
    b.trace.addEventListener('click', () => {
      host.sendHandoff(host.root.dataset.editUrl, file, 'bimcraft').then(
        () => host.status(t('pc.traced', { file: file.name, app: host.root.dataset.editApp }), false, true),
        (err) => host.status(err?.code === 'blocked' ? t('handoff.blocked') : t('handoff.failed', { reason: err?.message || '' }), true));
    });
    b.system.addEventListener('click', () => host.guard(() => offerReproject(false)));
    b.hide.addEventListener('click', () => { layer.setVisible(!layer.visible); host.viewer().relist(); b.hide.textContent = layer.visible ? t('pc.hide') : t('pc.show'); });
    b.remove.addEventListener('click', remove);
    return b;
  }
  const fmt = (v) => lenMark(v * 1000, getDisplayUnits());   // metres in, the display unit out
  window.addEventListener('bimcraft-units', () => { if (cloud) { bar.thick.value = fmt(pref.thick); fillAt(); } });
  function options(select, list, value) {
    select.replaceChildren(...list.map(([v, label]) => el('option', { value: String(v) }, label)));
    select.value = String(value);
  }
  function fillBar() {
    if (!cloud) return;
    const s = cloudSummary(cloud);
    bar.name.textContent = cloud.name;
    bar.count.textContent = t('pc.bar.count', { kept: s.kept.toLocaleString('en-US'), read: s.read.toLocaleString('en-US') });
    options(bar.color, colorModes(cloud).map((m) => [m, t('pc.color.' + m)]), pref.color);
    bar.size.value = String(pref.size);
    options(bar.budget, BUDGETS.map((n) => [n, t('pc.budget.n', { n: n / 1e6 })]), pref.budget);
    options(bar.units, ['m', 'ft', 'ftUS'].map((u) => [u, t('pc.unit.' + u.toLowerCase())]), unit || 'm');
    bar.units.closest('label').hidden = !!cloud.unit;   // the file says: no question
    const ent = first(), g = ent ? geo(ent) : null;
    const places = ent ? [['model', t('pc.place.model')], ...(g?.kind === 'map' ? [['map', t('pc.place.map')]] : []), ['center', t('pc.place.center')]] : [['own', t('pc.place.own')]];
    options(bar.place, places, place);
    bar.orient.show(turn);
    bar.place.closest('label').hidden = !ent;
    bar.el.querySelectorAll('[data-cloud-slice]').forEach((x) => x.setAttribute('aria-pressed', (x.dataset.cloudSlice === (slice?.axis || 'off')) ? 'true' : 'false'));
    bar.slicectl.hidden = !slice;
    bar.thick.value = fmt(pref.thick);
    bar.trace.hidden = !host.root.dataset.editUrl;
    bar.hide.textContent = layer?.visible === false ? t('pc.show') : t('pc.hide');
    fillAt();
  }
  function fillAt() {
    if (!slice) return;
    const [lo, hi] = sliceRange(slice.axis);
    bar.at.value = String(hi > lo ? (slice.at - lo) / (hi - lo) : 0);
    bar.atval.textContent = t('pc.slice.atval.u', { at: fmt(slice.at - lo), size: fmt(hi - lo) });
  }
  function remove() {
    abort?.abort();
    cropUi.set(null); cropUi.dispose();
    if (layer) layer.dispose();
    cloud = null; file = null; info = null; slice = null; adjustM = null; placeM = null;
    bar.el.hidden = true;
    const v = host.viewer();
    if (v) { v.extraBoxes = []; v.relist(); v.render(); }
    host.cloudShown?.(false);
    host.cloudChanged?.();
  }

  return {
    open, snap, locate, remove,
    /** A model opened or closed: place the cloud again (the automatic choice). */
    /** 0.15 MW.627: after an edit, an Undo or a Redo: the box kept in the project is the box shown (called by the changes list). */
    cropFollow() {
      try { const ed = host.editor?.(); if (cloud && ed && ed.mid != null && file) { const stored = readCloudCrop(new ModelWriter(ed.W, ed.api, ed.mid), file.name, scanId(info)), mine = cropUi.get(); if (stored !== undefined && !(stored === null ? !mine : (mine && sameCrop(stored, mine)))) { cropUi.set(stored); window.dispatchEvent(new CustomEvent('bimcraft-cloud-crop')); } } } catch (e) { /* the box stays as shown */ }
    },
    modelChanged() {
      geoCache = new WeakMap(); if (!cloud) return; notes = []; place = autoPlace(); settle(); applyPlace(); fillBar(); },
    has: () => !!cloud,
    toggleBar() { if (cloud) bar.el.hidden = !bar.el.hidden; return cloud ? !bar.el.hidden : false; },
    barShown: () => !!cloud && !bar.el.hidden,
    state: () => cloud && { name: cloud.name, kept: cloud.n, read: cloud.read, place, turn: { ...turn }, unit, color: pref.color, size: pref.size, budget: pref.budget, slice: slice && { ...slice, thick: pref.thick }, crop: cropUi.get(), notes: [...notes], visible: layer.visible, box: layer.box() && [layer.box().min.toArray(), layer.box().max.toArray()] },
    layer: () => layer,
    /** 0.14: the crop box (model space, see cloud-crop.js) → crop | null (none made) | undefined (no cloud); setCrop(crop | null) sets it, as going to a saved view does. */
    crop: () => (cloud ? cropUi.get() : undefined),
    /** For the typed and kept place (places-ui.js): the placement with and without the alignment, the file → meters matrix, the cloud's middle. */
    frames() {
      if (!cloud) return null;
      if (!placeM) settle();
      return { placed: placed(), placeM, base: base(), mid: [0, 1, 2].map((k) => (cloud.min[k] + cloud.max[k]) / 2 - cloud.origin[k]) };
    },
    cropTest: { ...cropUi, frameForTest: modelFrame },   // for tests: handles(), project(local), fitSelection() …
    setCrop(c) { if (!cloud) return; cropUi.set(c); cropChanged(); },
    /** DF.22: adjust(m) sets an extra viewer-space 4 × 4 (column-major, applied after the placement as it is now; null = none)
     *  and places the cloud again; adjust() → the current one in the viewer's space (identity when none). Stored in the cloud's
     *  own frame (see placed), so it is kept across modelChanged(), Place, Units and a budget re-read and moves with the cloud. */
    adjust(...a) {
      const scene = () => (adjustM && placeM ? M4.mul(M4.mul(placeM, adjustM), M4.inv(placeM)) : M4.I());
      if (!a.length) return scene();
      if (cloud && !placeM) settle();
      adjustM = a[0] && placeM ? M4.mul(M4.mul(M4.inv(placeM), a[0]), placeM) : null;
      if (cloud) applyPlace();
      return scene();
    },
    card: () => card?.dataset.cloudCard || null,
    toCloud,
    turn: setTurn,   // for tests and the console: the same as the bar's controls
    reproject: () => offerReproject(false),   // for tests: the same as the bar's button
  };
}

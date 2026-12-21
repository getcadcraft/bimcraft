/* SPDX-License-Identifier: Apache-2.0 */
/**
 * maps-bim.js — map layers on the ground of BimCraft's 3D view (0.5 SG.3, suggestion #572): the site as a map or aerial
 * picture under a georeferenced model. The shared maplayers.js (CadCraft's, copied here) draws the layers into a picture of
 * the area round the model (its drape), laid on a flat ground just under the model's lowest point.
 *
 * The "project" system is the model's own: its IfcProjectedCRS through IfcMapConversion (ifc-geo.js readGeoref), the
 * first model in the scene. A model without a map conversion cannot have map layers (the dialog says so); a picture with
 * a world file in the model's map coordinates works the same way.
 *
 *   installBimMaps({ root, attrib, viewer, models, say, busy, ask, refocus }) → { open(), modelChanged(), state() }
 *   Kept in localStorage "bimcraft.maps" { layers, internet } (this browser). Imported by bimcraft.js on first use.
 */
import * as THREE from 'three';
import { createMapLayers } from './maplayers.js';
import { byCode, crsFromEntry, loadCatalog, catalogLoaded } from './crs.js';
import { readGeoref } from './ifc-geo.js';
import { modelSystem } from './crs-pick.js';   // 0.8 D8.9: the system chosen for the model
import { M4 } from './pointcloud-three.js';
import { t } from './i18n.js';
import { setPlanOverlay } from './plan-overlay-hook.js';   // 0.16 MW.1125: the map under a level's plan
import { affineOf, mapBoxOf, growBounds, footprintGrow, canvasSizeFor, drapeToCanvas, pxForPrint, creditLine } from './maps-plan.js';

const KEY = 'bimcraft.maps';

export async function installBimMaps({ root, attrib, viewer, models, say, busy, ask, refocus }) {
  if (!catalogLoaded()) await loadCatalog();
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  let geoCache = new WeakMap();
  const first = () => models()[0] || null;
  function geo() {
    const ent = first();
    if (!ent) return null;
    if (!geoCache.has(ent)) { let g = null; try { g = readGeoref(ent.ifc.api, ent.model.modelID); } catch { g = null; } geoCache.set(ent, g); }
    const g = geoCache.get(ent);
    return g?.kind === 'map' ? { ent, g } : null;
  }
  let crsKey = '', crsVal = null;
  function crs() {
    const x = geo();
    const key = x ? x.ent.name + '|' + x.g.crs.code + '|' + (x.g.crs.record?.Proj4 || '') : '';
    if (key === crsKey) return crsVal;
    crsKey = key; crsVal = null;
    try { const ms = x ? modelSystem(x.g.crs) : null; if (ms && ms.crs.unit !== 'deg') crsVal = { ...ms.crs, local: null }; } catch { crsVal = null; }
    return crsVal;
  }
  /** Map units (Z up, the map's own) → the viewer, and back. */
  function mapToViewer() {
    const x = geo(), v = viewer();
    if (!x || !v) return null;
    const C = [...x.ent.ifc.api.GetCoordinationMatrix(x.ent.model.modelID)], P = v.modelMatrix(x.ent.mi);
    return M4.mul(M4.mul(M4.mul(P, C), M4.YUP), M4.mul(M4.S(x.g.fileUnitM), M4.inv(x.g.matrix)));
  }

  let ground = null, texture = null, timer = 0;
  const ml = createMapLayers({
    root, attrib, load: () => saved, save: (s) => { saved = { ...saved, ...s }; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window */ } },
    crs, canSetCrs: false, crsHelp: t('ml.bim.nocrs'),
    invalidate: () => schedule(), say, busy, ask, refocus,
    fit: () => viewer()?.view('top'),
  });
  ml.drape.onChange(() => schedule());

  function schedule() { clearTimeout(timer); timer = setTimeout(rebuild, 120); }
  /** The area the drape covers: the model's footprint on the map, grown by its size (at least 100 m) each way. */
  function areaBox(M) {
    const v = viewer();
    const b = v?.box;
    if (!b || b.isEmpty()) return null;
    const Mi = M4.inv(M);
    const pts = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => M4.apply(Mi, [x, b.min.y, z]));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const unitM = geo().g.mapUnitM || 1, grow = Math.max(100 / unitM, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return { minX: Math.min(...xs) - grow, minY: Math.min(...ys) - grow, maxX: Math.max(...xs) + grow, maxY: Math.max(...ys) + grow };
  }
  function clear() {
    if (ground) { ground.removeFromParent(); ground.geometry.dispose(); ground.material.dispose(); ground = null; }
    if (texture) { texture.dispose(); texture = null; }
  }
  function rebuild() {
    did3d = false;
    try { rebuild3d(); } finally { try { refreshPlan(); } catch (e) { console.error(e); } }
  }
  function rebuild3d() {
    const v = viewer();
    if (!v) return;
    const M = crs() ? mapToViewer() : null;
    const box = M ? areaBox(M) : null;
    const r = box ? ml.drape.render(box, 2048) : null;
    did3d = !!box;
    if (!r) { clear(); v.render(); return; }
    // the ground: the box's corners in the viewer, just under the model
    const y = v.box.min.y - 0.02;
    const corner = (x, yy) => { const p = M4.apply(M, [x, yy, 0]); return [p[0], y, p[2]]; };
    const c = [corner(box.minX, box.minY), corner(box.maxX, box.minY), corner(box.maxX, box.maxY), corner(box.minX, box.maxY)];
    if (!ground) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      texture = new THREE.CanvasTexture(r.canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      ground = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }));
      ground.renderOrder = -1;
      ground.userData.mapGround = true;
      v.scene.add(ground);
    } else if (texture.image !== r.canvas) { texture.image = r.canvas; }
    const pos = ground.geometry.getAttribute('position');
    c.forEach((p, i) => pos.setXYZ(i, ...p));
    pos.needsUpdate = true;
    ground.geometry.computeBoundingSphere();
    texture.needsUpdate = true;
    v.render();
  }
  if (ml.has()) schedule();

  // ---- 0.16 MW.1125: the map under a level's plan (screen, plan PDF, sheets). maps-plan.js has the numbers; the picture goes through the plan overlay hook.
  const OWNER = 'maps', PLAN_PX = 2048, SHEET_PX = 3072;
  let planOn = saved.planMap !== false, did3d = false, shownGuid = null, planCredit = null, planCv = null, planDr = null, planB = null;
  const sheetMaps = new Map();   // level GlobalId → the sheet's overlay { image, w, h, m, opacity, href, name, attribution, complete } (made by prepareSheets)
  const pic = () => (typeof window !== 'undefined' ? window.bimcraftPicture : null);
  const canvasOf = () => document.createElement('canvas');
  /** The level whose plan is open: { sid, guid } | null. */
  function planShown() {
    const S = pic()?.ext?.S;
    if (!S?.on || !S.data) return null;
    const lv = (S.data.levels || []).find((l) => l.id === S.level);
    return lv ? { sid: lv.id, guid: lv.guid } : null;
  }
  /** Plan mm of a level ↔ map units: the level's plan mm → the viewer (the plan pictures' own matrix) joined with the viewer → map units. → { A, bounds } | null */
  function planFrame(sid) {
    const M = crs() ? mapToViewer() : null, T = pic()?.toScene?.(sid), b = viewer()?.box;
    if (!M || !T || !b || b.isEmpty()) return null;
    const A = affineOf(M4.mul(M4.inv(M), T)), Ti = M4.inv(T), xs = [], ys = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const q = M4.apply(Ti, [x, y, z]); xs.push(q[0]); ys.push(q[1]); }
    const b0 = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (!b0.every(Number.isFinite) || !(b0[2] > b0[0]) || !(b0[3] > b0[1]) || !A.every(Number.isFinite)) return null;
    return { A, bounds: growBounds(b0, footprintGrow(b0, 30000)) };
  }
  /** The map for a level's plan, square to the plan: the drape of the plan's box, turned onto a canvas in plan mm. → { canvas, bounds, attribution, complete, A } | null */
  function planPicture(sid, maxPx, { canvas, drape, keep }) {
    const f = planFrame(sid);
    if (!f) return null;
    const box = mapBoxOf(f.A, f.bounds), r = ml.drape.render(box, maxPx, { canvas: drape, keep });
    if (!r) return null;
    const { w, h, k } = canvasSizeFor(f.bounds, maxPx), T = drapeToCanvas({ box, w: r.canvas.width, h: r.canvas.height, planToMap: f.A, bounds: f.bounds, k });
    if (!T) return null;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.setTransform(...T); g.drawImage(r.canvas, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    return { canvas, bounds: f.bounds, attribution: r.attribution || '', complete: ml.drape.pending() === 0, A: f.A };
  }
  /** Made again until the tiles are in (at most about 30 s): a print never goes out with half a map without saying so. */
  async function settled(make) {
    let p = null;
    for (let i = 0; i < 60; i++) {
      p = make();
      if (!p || p.complete) return p;
      await new Promise((res) => { const off = ml.drape.onChange(() => { off(); res(); }); setTimeout(() => { off(); res(); }, 500); });
    }
    return p;
  }
  const words = { credit: (s) => t('ml.bim.credit', { text: s }), partial: () => t('ml.bim.partial') };
  function refreshPlan() {
    const lv = planShown(), off = () => { if (shownGuid) setPlanOverlay(OWNER, shownGuid, null); shownGuid = null; planCredit = null; };
    if (!planOn || !crs() || !lv) { off(); return; }
    if (shownGuid && shownGuid !== lv.guid) setPlanOverlay(OWNER, shownGuid, null);
    const p = planPicture(lv.sid, PLAN_PX, { canvas: (planCv ||= canvasOf()), drape: (planDr ||= canvasOf()), keep: did3d });
    if (!p) { off(); return; }
    setPlanOverlay(OWNER, lv.guid, { canvas: p.canvas, bounds: p.bounds, opacity: 1 });
    shownGuid = lv.guid; planB = p.bounds; planCredit = { attribution: p.attribution, complete: p.complete };
  }
  /** The open plan's map made fine enough for a print at 1:ratio (150 dpi, at most 4096 px), the tiles all in → { credit, complete } | null. The credit line is the text for the print. */
  async function forPrint(sid, ratio) {
    const lv = planShown();
    if (!planOn || !crs() || !lv || lv.sid !== sid) return null;
    const f = planFrame(sid);
    if (!f) return null;
    const px = pxForPrint(f.bounds, ratio, 150, 1024, 4096);
    const p = await settled(() => planPicture(sid, px, { canvas: (planCv ||= canvasOf()), drape: (planDr ||= canvasOf()), keep: false }));
    if (!p) return null;
    setPlanOverlay(OWNER, lv.guid, { canvas: p.canvas, bounds: p.bounds, opacity: 1 });
    shownGuid = lv.guid; planB = p.bounds; planCredit = { attribution: p.attribution, complete: p.complete };
    if (!p.complete) say(t('ml.bim.partial.say'));
    return { credit: creditLine(p.attribution, p.complete, words), complete: p.complete, attribution: p.attribution };
  }
  const flate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  /** A canvas as the image object the PDF writers take (the same pixels as picture-ui.js pdfImages reads for the plan PDF). */
  async function imageOf(c) {
    const px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, rgb = new Uint8Array(n * 3), al = new Uint8Array(n);
    let seeThrough = false;
    for (let i = 0, j = 0; i < n; i++) { rgb[j++] = px[i * 4]; rgb[j++] = px[i * 4 + 1]; rgb[j++] = px[i * 4 + 2]; al[i] = px[i * 4 + 3]; if (al[i] !== 255) seeThrough = true; }
    return { kind: 'flate', w: c.width, h: c.height, rgb: await flate(rgb), alpha: seeThrough ? await flate(al) : null };
  }
  /** Before the sheets are built: the map of every level's plan (the levels share one when their plans sit alike), waiting for the tiles. Read by sheetOverlays(). */
  async function prepareSheets() {
    sheetMaps.clear();
    const S = pic()?.ext?.S;
    if (!planOn || !crs() || !S?.data || !ml.has()) return 0;
    const made = new Map();   // the plan's frame → its entry
    for (const lv of S.data.levels || []) {
      const f = planFrame(lv.id);
      if (!f) continue;
      const key = JSON.stringify([...f.A, ...f.bounds].map((x) => Math.round(x * 1e4) / 1e4));
      if (!made.has(key)) {
        const p = await settled(() => planPicture(lv.id, SHEET_PX, { canvas: canvasOf(), drape: canvasOf(), keep: false }));
        if (!p) { made.set(key, null); continue; }
        const [x0, y0, x1, y1] = p.bounds, c = p.canvas;
        made.set(key, { image: await imageOf(c), w: c.width, h: c.height, m: [(x1 - x0) / c.width, 0, 0, -(y1 - y0) / c.height, x0, y1], opacity: 1, href: c.toDataURL('image/png'), name: 'map', attribution: p.attribution, complete: p.complete, credit: creditLine(p.attribution, p.complete, words) });
      }
      const e = made.get(key);
      if (e) sheetMaps.set(lv.guid, e);
    }
    if ([...sheetMaps.values()].some((e) => !e.complete)) say(t('ml.bim.partial.say'));
    schedule();   // the screen's own picture again (the sheets' renders took the drape's list of wanted tiles)
    return sheetMaps.size;
  }
  let lastKey = '';
  setInterval(() => { const lv = planShown(), key = lv ? lv.guid : ''; if (key !== lastKey) { lastKey = key; schedule(); } }, 400);   // the plan's level changed (the plan has no event for it)

  return {
    open: () => ml.openDialog(),
    planMap: () => planOn,
    setPlanMap: (on) => { planOn = !!on; saved = { ...saved, planMap: planOn }; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window */ } schedule(); return planOn; },
    forPrint, prepareSheets, planRefresh: () => { refreshPlan(); return planCredit; },
    sheetOverlays: (guid) => { const e = planOn ? sheetMaps.get(guid) : null; return e ? [e] : null; },
    planBounds: () => planB,   // for tests
    planPicture: () => (planCv && shownGuid ? { canvas: planCv, guid: shownGuid } : null),   // for tests
    planInfo: () => ({ on: planOn, guid: shownGuid, credit: planCredit, sheets: [...sheetMaps.keys()] }),
    modelChanged: () => { geoCache = new WeakMap(); crsKey = '~'; ml.crsChanged(); schedule(); },
    ml, state: () => ({ crs: crs(), ground: !!ground, box: ground ? (ground.geometry.computeBoundingBox(), ground.geometry.boundingBox.min.toArray().concat(ground.geometry.boundingBox.max.toArray())) : null, ...ml.state() }),
    mapToViewer,
  };
}

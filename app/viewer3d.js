/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewer3d.js — draws an IfcModel load result with three.js. One THREE.Group per storey,
 * one merged mesh per batch, edges as thin lines for the drafting look, click to pick an
 * element (faceIndex → triIds), and a highlight overlay for the picked element.
 * Renders on demand (control changes, resizes, edits), not in a loop.
 *
 *   const v = new Viewer3D(canvas, { onPick: (id) => … });
 *   v.setModel(model);  v.view('iso');  v.setStoreyVisible(id, false);  v.select(id);
 *   v.setModel(model, { keepCamera: true })   reload after an edit without moving the camera
 *   v.placing = { move(pt|null, e), click(pt, e) }   while set, the pointer hits the plane y = v.placeY instead of picking
 *   v.setExplode({ pct, gap, walls, wallOut, by, dir, off }|null)   0.14 MW.346 exploded view: storeys, roof and outer walls drawn apart (explode.js); the model is not changed
 *   v.setGhost(corners|null)                  a see-through box (8 viewer-space corners) where an item would go
 *   v.setSection({ axis, offset, flip }|null) section plane (three.js clipping planes); picking skips the cut-away side
 *   v.setSection({ axis: 'box', box } | { axis: 'box', cells })   section box, or a free-form volume (0.5 WL.1:
 *                                              section-volume.js — a union of cells with tilted faces and extra planes)
 *   v.setGrips([{ p, kind }] | null, hover)   section box grips (0.5 WL.2), IFC rel. points; v.gripAt(x, y) → index | -1;
 *   v.onGrip = (phase 'start'|'move'|'end', index, event) => …   a drag on a grip (orbit and picking stay out of it);
 *   v.rayIfc(x, y) → { o, d, view }            the pointer's ray in the section box's space (IFC axes, m from the min corner)
 *   v.setSectionTurn(rad)                      sections square to a building turned in its site (0.5 BM.9): the Front / Side
 *                                              planes and the box run along axes turned by `rad` about the vertical (the
 *                                              building's own, IfcPlacer.planRotation); 0 = the model's axes, as before
 *   v.setViewTurn(rad)                         the view presets (view(name): Fit, Top, Front, Side) look along a building
 *                                              turned by `rad` about the vertical (0.6 DC.57); 0 = the model's axes
 *   v.vis.hide(keys) / isolate(keys, {ghost}) / showAll(); v.applyVisibility()   hide, isolate, see-through (ifc-vis.js)
 *   v.select(key | [keys] | null, { also })   highlight one or more elements (+ `also`, lit but not picked); v.selection
 *   v.frameKeys(keys)                          zoom to elements, keeping the view direction
 *   v.setColors(Map(key → '#rrggbb') | null)   Color by property (0.4 B15): elements painted per vertex; null = own colors
 *   v.measuring = { move(x, y), click(x, y, e) }   while set, the pointer measures instead of picking (0.4 B6):
 *   v.measureAt(x, y, later?) → { key, point, snap: 'vertex'|'edge'|'face', face: { area, normal, world triangles } } | null
 *   v.setMeasureOverlay({ lines: [[a, b]…], points: [[x,y,z]…], faces: [Float32Array(world triangles)…], hover }) / null
 *   v.project([x, y, z]) → page {x, y} | null      (labels over the canvas)
 *   v.startWalk(point, opts) / v.stopWalk() / v.walk   walk mode (0.4 B18): eye height, gravity, collision; keys and drag
 *   v.walkPick = (point | null) => …          while set, a click hands over the point it hits (where to start walking)
 *   v.previewStart() / previewAdd(pieces) / previewEnd()   0.11 PERF.8: the model drawn as its pieces arrive from the geometry worker (ifc-model.js
 *                                              onPieces), plain shaded, not pickable; setModel replaces it. v.previewCount = meshes drawn so far
 *   v.setModel(m2, { add: true })  removeModel(mi)  setModelVisible(mi, on)  setModelMatrix(mi, m4)  keyBounds(keys)
 *                                              federation (0.4 B16): one layer per model, keys never collide
 *
 * Elements are KEYS (ifc-model.js): the first model's key is its expressID. Each batch mesh draws two groups — shown
 * elements solid, see-through ones faint — from an index buffer ifc-vis.js rebuilds; hidden elements are left out.
 * Edges are per element (ifc-vis.js batchEdges), so they hide with their element. See-through elements cannot be
 * picked: a click goes through them.
 */
import { isGlowRgb } from './coves-shape.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCopies, refreshCopy, disposeCopy, copyOpen, litCopies, thinCopy } from './viewer-instances.js';   // MW.962
import { watchMotion, skipPixels } from './view-motion.js';   // MW.963
import { Visibility, batchIndex, batchEdges, batchEdgesAsync, edgeIndex, boundsOf, boundsMapOf, SOLID } from './ifc-vis.js';
import { KEY_SPAN } from './ifc-model.js';
import { runOf, faceRegion, snapTo, adjacency } from './measure.js';
import { TableWorker, LARGE, placedEdges, placedTriangles, lookupTable, triangleAt } from './measure-tables.js';   // PERF.81
import { BvhWorkers } from './bvh-build.js';   // picking trees built off the page's thread
import { cleanVolume, cellPlanes, polyhedron, modelSpec, capSpec, specKey, clipGlsl } from './section-volume.js';
import { openAcross, stencilIndex } from './caps-closed.js';
import { normSpec, storeySteps, explodeOffset, topContentStep, cut } from './explode.js';   // 0.14 MW.346 exploded view
import { tradeOffsets } from './explode-trade.js';   // 0.16 MW.1563: pulled apart by trade
import { onMouse } from './input-mouse.js';
import { cleanLook, cleanTime, moodOfTime, moodLight, sunAt, sunDir, DEFAULT_TIME, TRI_BUDGET, PASS_LOOKS } from './looks3d.js';
import { safe as safeGfx, noteLoss, begin as gfxBegin, drawn as gfxDrawn, renderer as gfxRenderer, light as gfxLight, PIXEL_RATIO } from './gfx-safe.js';   // MW.1058 safe graphics
import { LAMP_BUDGET, LampPool, cleanLampMode, cleanFog, litOf, modeActive, chooseLamps, useSwitch, useFitting, fogRange } from './view-lamps.js';   // MW.1767 fittings, switches, flashlight, fog
import { lampCandela } from './render/looks.js';
import { screenStep } from './view-render.js';   // MW.1789
import { LookPass } from './looks3d-pass.js';   // 0.14 MW.353 looks and moods
import { levelHit } from './plane-pick.js';   // MW.481: the ray to the level's plane, refused when level with it
import { footprint, buildDoor, doorMotion, doorState, leafIndex, PASS } from './walk-doors.js';   // MW.70
import { createHand, useDoor, stepHand, handleOnMesh, handlePoint, motionOf, REACH_NEAR } from './walk-hands.js';   // MW.1599
import { makeArm, placeOwnArm, dropArm } from './walk-figures.js';
import { wheelPixels, rollFor, addRoll, rollTake, zoomedFov, wheelMode } from './walk-wheel.js';   // GH.3   // 0.5 IP.1: the input profile's buttons and wheel

const CLIP_EPS = 0.0005;   // m: section planes sit this far outside the kept part (setClip)

const EDGE_LIMIT = 1500000;   // skip edge lines above this many triangles (memory)
const SLOW_HIT = 1000000;   // triangles still without a picking tree above which a look under a moving pointer waits (hitsPending)
const GHOST_OPACITY = 0.12;   // see-through elements (isolate with see-through others)
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Section presets in viewer space (web-ifc hands us Y up): the axis the plane is across. */
export const SECTION_AXES = { top: { i: 1, label: 'Top' }, front: { i: 2, label: 'Front' }, side: { i: 0, label: 'Side' } };

/** Box and sphere in one pass over the raw array. three's own two calls read every vertex through getters, twice (about 0.5 s of a 15 M-triangle
 *  open). The sphere is the box's own, a little wider than three's: it only decides what a ray or the camera can skip. */
function setBounds(geo, p) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
}

/** A cell's words, drawn over its centre so they read from any side. */
function cellLabel(c) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = '600 40px system-ui, sans-serif';
  g.font = font; cv.width = Math.ceil(g.measureText(c.label).width) + 24; cv.height = 56;
  g.font = font; g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); g.strokeStyle = c.color; g.lineWidth = 6; g.strokeRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#14181f'; g.textBaseline = 'middle'; g.fillText(c.label, 12, 30);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false }));
  s.position.set(...[0, 1, 2].map((k) => c.pts.reduce((a, p) => a + p[k], 0) / c.pts.length));
  s.scale.set((cv.width / cv.height) * 0.028, 0.028, 1); s.center.set(0.5, -0.4); s.renderOrder = 10;
  return s;
}

export class Viewer3D {
  constructor(canvas, { onPick = () => {}, onContext = null } = {}) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.onContext = onContext;   // FX.767: (event, key | null) a right-click (not a drag) in the view; the app shows its menu
    // stencil: filled cut faces (0.4 B5). Clipping is per material (localClippingEnabled): every material shares
    // `this.clip` (the section's planes), so the capping passes can be clipped by one plane only.
    // MW.1058 safe graphics (gfx-safe.js, read once at load): the plainest context, pixel ratio 1, no shadows, Look and Mood held plain
    gfxBegin();
    this.renderer = gfxRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, stencil: true }, (p) => new THREE.WebGLRenderer(p));   // MW.1618
    this.safe = safeGfx().on;
    this.light = gfxLight();   // MW.1785: Light graphics: no smoothing, pixel ratio 1, no shadows; looks, moods and lamps stay
    // a lost drawing surface is counted (the second one offers the safe start); three.js's own handler keeps today's behavior
    canvas.addEventListener('webglcontextlost', () => { const n = noteLoss(); try { this.onContextLost?.(n); } catch (e) { console.error(e); } });
    this.renderer.localClippingEnabled = true;
    this.clip = [];
    this.clipSpec = null;   // a union of cells (WL.1): which of `clip` belong together; null = keep inside every plane
    this.clipGroups = null;
    this.caps = [];       // stencil meshes and cap planes while a section shows
    this.capsOn = true;
    this.sectionTurn = 0;
    this.viewTurn = 0;
    this.renderer.setPixelRatio(this.safe || this.light ? PIXEL_RATIO : Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    // the input profile's mouse (Settings › BimCraft › Menus, keys and mouse): buttons → orbit / pan / zoom / nothing,
    // wheel direction and speed; null buttons = OrbitControls' own (left orbits, middle zooms, right pans)
    const ACT = { orbit: THREE.MOUSE.ROTATE, pan: THREE.MOUSE.PAN, zoom: THREE.MOUSE.DOLLY, none: -1 };
    this._mouseOff = onMouse((m) => {
      const o = m.orbit3d;
      this.controls.mouseButtons = o ? { LEFT: ACT[o.left], MIDDLE: ACT[o.middle], RIGHT: ACT[o.right] } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      this.controls.zoomSpeed = m.zoomSpeed;
      this._wheelFlip = m.wheel === -1;
    });
    // the wheel turned round: a copy of the event with the other sign (a pinch, ctrl+wheel, is never turned round)
    canvas.addEventListener('wheel', (e) => {
      if (!this._wheelFlip || e.ctrlKey || e.ccFlipped) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      const f = new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: -e.deltaY, deltaZ: e.deltaZ, deltaMode: e.deltaMode, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true });
      f.ccFlipped = true;
      canvas.dispatchEvent(f);
    }, { capture: true, passive: false });
    // GH.3: while walking OrbitControls is off and leaves the wheel alone; Walk takes it (after the turned-round copy above)
    canvas.addEventListener('wheel', (e) => this.walkWheel(e), { passive: false });
    this.motion = watchMotion({ rest: () => this.rested() });   // MW.963: draw() leaves tiny copies out while the view moves
    this.controls.addEventListener('change', () => { this.motion.moved(); this.render(); });
    this.controls.addEventListener('start', () => this.onUserMove?.());   // e.g. stop a view-cube turn

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f96, 2.2);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, 1, 0.45);
    this.scene.add(sun);
    this.sun = sun;
    this.look = 'shaded'; this.time = DEFAULT_TIME; this.place = null; this.doy = null; this.moving = false; this.pass = null;   // 0.14 MW.353: look and mood of the view
    this.soft = false; this.walkMoving = false;   // MW.1805: Soft shading (per view); Walk's own moving mark
    this.controls.addEventListener('start', () => { this.moving = true; });
    this.controls.addEventListener('end', () => { this.moving = false; if (this.look !== 'shaded' || this.soft) this.render(); });

    // MW.1767: the fittings' light (view-lamps.js). lampSource (set by ifc-open-ui.js) reads the model; visit = what was switched by hand this visit.
    this.lampMode = 'night'; this.fogMode = 'off'; this.flashOn = false; this.visit = new Map(); this.lampSource = null; this.lampData = null; this.lampPool = null;

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.shifts = new WeakMap();   // 0.14 MW.346: batch → [dx, dy, dz] the exploded view draws it at
    this.explode = null;
    this.tradeMaps = new WeakMap();   // MW.1563: model → Map(key → trade)
    this.layers = new Map();       // model index → { group, meshes, edges, spaceMeshes, batches, storeyGroups, box }
    this.matrices = new Map();     // model index → placement (kept over rebuilds)
    this.hiddenModels = new Set();
    this._meshes = [];
    this._copies = [];
    this.edges = [];
    this.spaceMeshes = [];
    this.highlight = null;
    this.selected = null;          // the first picked key (or null)
    this.selection = new Set();    // every picked key
    this.vis = new Visibility();
    this.batches = [];
    this.edgesOn = true;
    this.displayMode = 'edges';
    this.spacesOn = false;
    this.box = new THREE.Box3();

    this.applyTheme();
    new MutationObserver(() => this.applyTheme())
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-space'] });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resize();
    this.bindPicking();
    // 0.8 Track ID: hand the view to the input-device layer (assets/js/app-devices-ui.js) — through OrbitControls as a mouse drag
    // and the wheel move it (rotate/pan speeds, zoom toward the target like this view's own wheel, so (x, y) is not used); while
    // walking an orbit looks round as a drag does and the rest waits; fit = frame what is shown keeping the direction, else Iso
    (window.ccViews ||= []).push({
      el: canvas, kind: '3d',
      orbit: (dx, dy) => {
        if (this.walk) { this.walkLook(dx, dy); return; }
        const c = this.controls, h = canvas.clientHeight || 1;
        if (!c.enabled) return;
        this.onUserMove?.();
        c._rotateLeft(2 * Math.PI * dx * c.rotateSpeed / h); c._rotateUp(2 * Math.PI * dy * c.rotateSpeed / h); c.update();
      },
      pan: (dx, dy) => { const c = this.controls; if (this.walk || !c.enabled) return; this.onUserMove?.(); c._pan(dx * c.panSpeed, dy * c.panSpeed); c.update(); },
      zoom: (f) => { const c = this.controls; if (this.walk || !c.enabled || !(f > 0)) return; this.onUserMove?.(); c._dollyIn(1 / f); c.update(); },
      fit: () => { if (this.walk) return; if (!this.frameKeys(this.shownKeys())) this.view('iso'); },
    });
  }

  // MW.962: repeated elements are instanced copies (this._copies), apart from the merged meshes. A caller that asks for `meshes` (renders, exports,
  // other features that read triangles) gets them as merged meshes: flatten() makes those once, and the model draws as before MW.962.
  get meshes() { this.flatten(); return this._meshes; }
  get ghostOpacity() { return GHOST_OPACITY; }
  get edgesShown() { return this.displayMode === 'edges' && !PASS_LOOKS.includes(this.look); }

  /** Turn every model's copies into merged meshes (walk, measure, color by property, exploded view, renders …). → true when there were any. */
  flatten() {
    let did = false;
    for (const L of this.layers?.values?.() || []) {
      if (!L.copies?.length) continue;
      did = true;
      for (const c of L.copies) disposeCopy(c);
      L.copies = [];
      for (const b of L.copyBatches) this.addBatch(L, b, L.drawEdges, true);
      L.copyBatches = [];
    }
    if (!did) return false;
    this.flattened = (this.flattened || 0) + 1;
    this.flattenedBy ||= new Error().stack;   // tests and the console: what asked first
    for (const L of this.layers.values()) { this.fillEdges(L); this.prepareHits(L); }
    this.relist();
    this.applyVisibility(false);
    if (this.clip.length) this.updateCaps(); else this.render();
    return true;
  }
  /** Meshes and copies: what a ray can hit. */
  drawn() { return this._copies.length ? [...this._meshes, ...this._copies] : this._meshes; }
  /** The element a ray hit (a triangle of a merged mesh, or one copy). */
  hitKey(h) { return h.object.userData.keys ? h.object.userData.keys[h.instanceId] : h.object.userData.triIds[h.faceIndex]; }
  refreshCopies() { for (const L of this.layers.values()) for (const c of L.copies) refreshCopy(this, L, c); }

  /** Background, edge and highlight colours come from the page's paper/model tokens. */
  applyTheme() {
    const cs = getComputedStyle(document.documentElement);
    const token = (n, d) => (cs.getPropertyValue(n).trim() || d);
    this.colors = {
      bg: new THREE.Color(token('--sheet', '#f3f6f8')),
      edge: new THREE.Color(token('--ink', '#1d232b')),
      pick: new THREE.Color(token('--layer-blue', '#2f6fd6')),
      cap: new THREE.Color(token('--ink-2', '#4a5562')),   // the cut: a solid poché in the theme's secondary ink
    };
    for (const o of this.caps || []) if (o.userData.capPlane) o.material.color.copy(this.colors.cap);
    this.scene.background = this.moodBg || this.colors.bg;
    for (const e of this.edges) for (const m of e.material) m.color.copy(this.colors.edge);
    for (const c of this._copies || []) c.userData.lines?.material.color.copy(this.colors.edge);
    if (this.highlight) this.highlight.material.color.copy(this.colors.pick);
    if (this.sectionFrame) this.sectionFrame.material.color.copy(this.colors.pick);
    this.render();
  }

  resize() {
    const host = this.canvas.parentElement;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this.draw();
      if (this.onRender) this.onRender();   // the corner indicator (view cube) follows the camera
    });
  }

  /** Remove every model. */
  clear() {
    this.select(null);
    for (const L of this.layers.values()) this.disposeLayer(L);
    this.layers.clear();
    this.relist();
    this.render();
  }
  disposeLayer(L) {
    for (const m of L._meshes) { m.userData.dead = true; m.userData.treeWant = null; m.userData.fullTree = null; m.geometry.boundsTree = null; }
    this._bvhWorkers?.prune();   // a build under way for this model stops at once
    for (const c of L.copies || []) disposeCopy(c);
    for (const m of [...L._meshes, ...L.edges, ...(L.markerLines || [])]) { m.geometry.dispose(); for (const mat of [].concat(m.material)) mat.dispose(); }
    L.group.removeFromParent();
  }
  /** The flat lists every other method reads (meshes, edges, spaces, batches, box) from the model layers. */
  relist() {
    const Ls = [...this.layers.values()];
    this._meshes = Ls.flatMap((L) => L._meshes);
    this.edges = Ls.flatMap((L) => L.edges);
    this.spaceMeshes = Ls.flatMap((L) => L.spaceMeshes);
    this.batches = Ls.flatMap((L) => L.batches);
    this._copies = Ls.flatMap((L) => L.copies);
    this.markers = Ls.flatMap((L) => L.markers || []);   // weld markers: not in `batches`
    this.markerLines = Ls.flatMap((L) => L.markerLines || []);
    this.edgesAvailable = Ls.some((L) => L.edges.length);
    this.applyDisplayMode();
    this.box.makeEmpty();
    for (const L of Ls) if (L.group.visible && !L.box.isEmpty()) this.box.union(L.box.clone().applyMatrix4(L.group.matrix));
    if (this.box.isEmpty()) for (const L of Ls) if (L.group.visible) for (const m of [...L.spaceMeshes, ...L._meshes.filter((x) => x.userData.marker)]) this.box.union(m.geometry.boundingBox.clone().applyMatrix4(L.group.matrix));
    for (const f of this.extraBoxes || []) { const b = f(); if (b && !b.isEmpty()) this.box.union(b); }   // a point cloud (0.5 SG.1)
  }

  /**
   * Show a model (IfcModel.load result). Federation (0.4 B16): each model is a layer, found by its keyBase (model k =
   * k × KEY_SPAN), drawn in its own group with its own placement matrix (setModelMatrix). Without `add` or
   * `keepCamera` every other model goes (a new file); with either, only this model's layer is replaced (an edit rebuild,
   * or another model added to the scene).
   */
  setModel(model, { keepCamera = false, add = false } = {}) {
    if (!add) this.previewEnd();
    this.tradeMaps.delete(model);   // MW.1563: an edit may have changed an element's trade
    this.lampData = null; this.lampPool?.dirty(); if (!keepCamera && !add) this.visit.clear();   // MW.1767: the fittings are read again; a new file forgets the switches
    const cam = (keepCamera || add) && !this.box.isEmpty() ? { p: this.camera.position.clone(), t: this.controls.target.clone() } : null;
    const mi = Math.floor((model.keyBase || 0) / KEY_SPAN);
    this.select(null);
    if (!keepCamera && !add) {   // a new file: every model goes, with its placement and visibility
      for (const L of this.layers.values()) this.disposeLayer(L);
      this.layers.clear(); this.matrices.clear(); this.hiddenModels.clear();
    }
    else if (this.layers.has(mi)) { const old = this.layers.get(mi); this.disposeLayer(old); this.layers.delete(mi); }
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.matrix.fromArray(this.matrices.get(mi) || IDENTITY);
    group.visible = this.hiddenModels.has(mi) ? false : true;
    group.userData.mi = mi;
    this.root.add(group);
    const L = { mi, model, group, _meshes: [], edges: [], spaceMeshes: [], batches: [], copyBatches: [], copies: [], markers: [], markerLines: [], storeyGroups: new Map(), box: new THREE.Box3() };
    Object.defineProperty(L, 'meshes', { get: () => { this.flatten(); return L._meshes; }, enumerable: true });   // MW.962: see get meshes()
    this.layers.set(mi, L);
    const drawEdges = model.triangles <= EDGE_LIMIT;
    L.drawEdges = drawEdges;
    for (const b of [...model.batches, ...(model.markers || [])]) this.addBatch(L, b, drawEdges);
    L.copies = buildCopies(this, L, L.copyBatches, drawEdges);
    this.fillEdges(L);
    this.prepareHits(L);
    this.relist();
    this.applyVisibility(false);
    if (this.colorMap) this.setColors(this.baseColors);   // a rebuild keeps Color by
    if (this.clip.length) this.updateCaps();
    if (this.explode) this.setExplode(this.explode);   // 0.14 MW.346: a rebuild keeps the exploded view
    if (cam) { this.camera.position.copy(cam.p); this.controls.target.copy(cam.t); this.controls.update(); this.render(); }
    else this.view('iso');
    if (typeof window !== 'undefined') window.dispatchEvent?.(new Event('bimcraft-model-shown'));   // MW.1704: the Services view reads the model again
  }

  /** One batch of a layer as a merged mesh (`again`: a batch of copies being flattened, already listed). */
  addBatch(L, b, drawEdges, again = false) {
      const group = L.group;
      let host;
      let g = L.storeyGroups.get(b.storey);
      if (!g) {
        g = new THREE.Group();
        g.userData.storey = b.storey;
        L.storeyGroups.set(b.storey, g);
        group.add(g);
      }
      if (!again) (b.marker ? L.markers : L.batches).push(b);
      if (b.inst && !again) { L.copyBatches.push(b); return; }   // MW.962: drawn as copies (viewer-instances.js)
      // 0.14 MW.346: the roof and the outer walls are batches of their own (explode.js), each in a group the exploded view can move
      if (b.part) {
        let pg = g.userData.parts?.get(b.part);
        if (!pg) { pg = new THREE.Group(); pg.userData.part = b.part; pg.userData.storey = b.storey; (g.userData.parts ||= new Map()).set(b.part, pg); g.add(pg); }
        host = pg;
      } else host = g;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(b.normals, 3));
      geo.setIndex(new THREE.BufferAttribute(b.indices, 1));
      setBounds(geo, b.positions);
      const [r, gg, bb, a] = b.color;
      const color = new THREE.Color().setRGB(r, gg, bb, THREE.SRGBColorSpace);
      const mat = this.clipped(new THREE.MeshLambertMaterial({
        color,
        transparent: b.space || a < 1,
        opacity: b.space ? Math.min(a, 0.25) : a,
        depthWrite: !(b.space || a < 1),
        side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      }));
      if (!b.space && a >= 1 && isGlowRgb(r, gg, bb)) { mat.emissive = color.clone(); mat.emissiveIntensity = 1; }   // MW.878: a lit cove strip glows (coves-shape.js palette)
      const ghost = this.clipped(new THREE.MeshLambertMaterial({ color, transparent: true, opacity: GHOST_OPACITY * (b.space ? 0.5 : 1), depthWrite: false, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(geo, [mat, ghost]);
      mesh.userData.batch = b;
      mesh.userData.color = color;
      mesh.userData.triIds = b.triIds;
      mesh.userData.space = b.space;
      mesh.userData.marker = b.marker || null;
      host.add(mesh);
      L._meshes.push(mesh);
      if (b.marker) {
        // the weld line itself, one pixel wide, so a weld shows when its marker is smaller than that on screen
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.BufferAttribute(b.lines.positions, 3));
        const lines = new THREE.LineSegments(lg, [
          this.clipped(new THREE.LineBasicMaterial({ color })),
          this.clipped(new THREE.LineBasicMaterial({ color, transparent: true, opacity: GHOST_OPACITY, depthWrite: false })),
        ]);
        lines.userData.edges = b.lines;
        host.add(lines);
        mesh.userData.lines = lines;
        L.markerLines.push(lines);
      } else if (b.space) {
        L.spaceMeshes.push(mesh);
        mesh.visible = this.spacesOn;
      } else {
        L.box.union(geo.boundingBox);
        if (drawEdges) {
          // 0.10 PERF.8: the edge lines are worked out after the model is on screen, a slice at a time (setModel used to hold the page for 1.5 s at
          // 683k triangles): the line object starts empty and gets its edges when its batch is done
          const ed = { positions: new Float32Array(0), ids: new Uint32Array(0), s0: new Uint32Array(0), sn: new Uint32Array(0) };
          const eg = new THREE.BufferGeometry();
          eg.setAttribute('position', new THREE.BufferAttribute(ed.positions, 3));
          const lines = new THREE.LineSegments(eg, [
            this.clipped(new THREE.LineBasicMaterial({ color: this.colors.edge, transparent: true, opacity: 0.55 })),
            this.clipped(new THREE.LineBasicMaterial({ color: this.colors.edge, transparent: true, opacity: 0.08, depthWrite: false })),
          ]);
          lines.userData.edges = ed;
          lines.visible = this.edgesOn;
          host.add(lines);
          mesh.userData.lines = lines;
          L.edges.push(lines);
          (L.edgeJobs ||= []).push({ lines, b });
        }
      }
      }

  /**
   * 0.11 PERF.8: progressive display. A new file's model is drawn while it opens: each group of pieces the geometry worker sends (world space,
   * see ifc-model.js onPieces) is merged, once a frame, into one vertex-coloured mesh; its arrays are let go once the card has them. The camera
   * fits what has arrived until the person moves it. Spaces (pass 1) are left out, as the viewer hides them. setModel removes all of it.
   */
  previewStart() {
    this.previewEnd();
    this.select(null);
    for (const L of this.layers.values()) this.disposeLayer(L);
    this.layers.clear(); this.matrices.clear(); this.hiddenModels.clear();
    this.relist();
    const group = new THREE.Group();
    this.root.add(group);
    const P = this.preview = { group, mat: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), box: new THREE.Box3(), fitted: 0, moved: false, queue: [], raf: 0 };
    P.onMove = () => { P.moved = true; };
    this.controls.addEventListener('start', P.onMove);
    this.previewCount = 0;
    this.render();
  }
  previewAdd(pieces) {
    const P = this.preview;
    if (!P) return;
    for (const p of pieces) if (p.pass === 0 && p.idx.length) P.queue.push(p);
    if (!P.raf && P.queue.length) P.raf = requestAnimationFrame(() => { P.raf = 0; if (this.preview === P) this.previewFlush(P); });
  }
  previewFlush(P) {
    const q = P.queue; P.queue = [];
    let nv = 0, ni = 0;
    for (const p of q) { nv += p.pos.length / 3; ni += p.idx.length; }
    if (!ni) return;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    const c = new THREE.Color();
    let v = 0, k = 0;
    for (const p of q) {
      pos.set(p.pos, v * 3); nrm.set(p.nrm, v * 3);
      c.setRGB(p.color[0], p.color[1], p.color[2], THREE.SRGBColorSpace);
      const n = p.pos.length / 3;
      for (let i = 0; i < n; i++) { col[(v + i) * 3] = c.r; col[(v + i) * 3 + 1] = c.g; col[(v + i) * 3 + 2] = c.b; }
      for (let i = 0; i < p.idx.length; i++) idx[k + i] = v + p.idx[i];
      v += n; k += p.idx.length;
    }
    const geo = new THREE.BufferGeometry();
    const drop = function () { this.array = null; };   // the card holds it from here on
    for (const [name, a] of [['position', pos], ['normal', nrm], ['color', col]]) geo.setAttribute(name, new THREE.BufferAttribute(a, 3).onUpload(drop));
    geo.setIndex(new THREE.BufferAttribute(idx, 1).onUpload(drop));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, P.mat);
    mesh.matrixAutoUpdate = false;
    P.group.add(mesh);
    this.previewCount = (this.previewCount || 0) + 1;
    P.box.union(geo.boundingBox);
    const size = P.box.getSize(new THREE.Vector3()).length();
    if (!P.moved && (!P.fitted || size > P.fitted * 1.5)) { P.fitted = size; this.box.copy(P.box); this.view('iso'); }
    else this.render();
  }
  previewEnd() {
    const P = this.preview;
    if (!P) return;
    this.preview = null; this.previewCount = 0;
    if (P.raf) cancelAnimationFrame(P.raf);
    this.controls.removeEventListener('start', P.onMove);
    for (const m of P.group.children) m.geometry.dispose();
    P.mat.dispose();
    P.group.removeFromParent();
  }

  /** The edge lines of a model's batches, one batch at a time between frames (0.10 PERF.8). Stops when the layer was replaced or removed. */
  async fillEdges(L) {
    const jobs = L.edgeJobs || [];
    L.edgeJobs = null;
    if (!jobs.length) return;
    const yieldFn = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? setTimeout(r, 0) : r()));
    const alive = () => this.layers.get(L.mi) === L;
    L.edgesReady = false;
    for (const { lines, b } of jobs) {
      await yieldFn();
      if (!alive()) return;
      const ed = await batchEdgesAsync(b, 30, { yieldFn, alive });
      if (!ed || !alive()) return;
      lines.geometry.setAttribute('position', new THREE.BufferAttribute(ed.positions, 3));
      lines.geometry.computeBoundingSphere();
      lines.userData.edges = ed;
    }
    L.edgesReady = true;
    this.applyVisibility(false);
    this.render();
    this.onEdgesReady?.(L);
  }

  /**
   * 0.10 PERF.37: a bounding-volume tree (three-mesh-bvh, indirect: the index buffer is not reordered, so faceIndex and triIds stay as they are) per
   * batch, asked for once the model is shown. hitAt then walks the tree instead of every triangle (47 to 133 ms at 683k triangles, 180 to 508 ms at
   * 2.26 M, on every hover). The trees are built in Workers (bvh-build.js); where there is none, on the page, one batch (ifc-model.js BATCH_TRIS)
   * between frames. A batch with no tree yet (or whose index just changed) is raycast as before.
   */
  async prepareHits(L) {
    try { if (!this._bvh) this._bvh = await import('three-mesh-bvh'); } catch (e) { return; }   // not mapped (a host page without it): the plain raycast stays
    await null;   // setModel has finished: the batches have their solid / see-through groups
    if (this.layers.get(L.mi) !== L) return;
    for (const m of L._meshes) this.treeFor(m);
  }
  /** Ask for the tree of a batch's index as it is now. */
  treeFor(m) {
    const geo = m.geometry, index = geo.index?.array;
    if (!this._bvh || !index?.length || geo.boundsTree || m.userData.dead || m.userData.treeWant === index) return;
    m.userData.treeWant = index;
    const wanted = () => !m.userData.dead && m.userData.treeWant === index && geo.index.array === index;
    this._bvhWorkers ||= new BvhWorkers();
    this._bvhWorkers.add({
      positions: m.userData.batch.positions, index, groups: geo.groups.map((g) => ({ ...g })), wanted,
      done: (data) => this.treeArrived(m, this._bvh.MeshBVH.deserialize({ version: 1, ...data, index: null }, geo, { setIndex: false })),
      failed: () => this.treeOnPage(m, wanted),
    });
  }
  treeArrived(m, tree) {
    m.geometry.boundsTree = tree;
    m.raycast = this._bvh.acceleratedRaycast;
    m.userData.treeWant = null;
    if (m.geometry.index.array === m.userData.batch.indices) m.userData.fullTree = tree;   // kept: Show all brings it back at once
  }
  /** No Worker to build in: on the page, one batch between frames. */
  treeOnPage(m, wanted) {
    (this._pageTrees ||= []).push({ m, wanted });
    if (this._pageTreeTimer) return;
    const next = () => {
      const job = this._pageTrees.shift();
      if (job?.wanted()) {
        try { this.treeArrived(job.m, new this._bvh.MeshBVH(job.m.geometry, { indirect: true, maxLeafSize: 12 })); }
        catch (e) { job.m.userData.treeWant = null; }   // the plain raycast
      }
      this._pageTreeTimer = this._pageTrees.length ? setTimeout(next, 0) : 0;
    };
    this._pageTreeTimer = setTimeout(next, 0);
  }
  /** Trees are still coming for so many triangles that a raycast now would hold the page: looks under a moving pointer wait (a click does not). */
  get hitsPending() {
    let n = 0;
    for (const m of this._meshes) if (m.userData.treeWant && !m.geometry.boundsTree) n += m.geometry.index.count / 3;
    return n > SLOW_HIT;
  }

  /** Take one model out of the scene. */
  removeModel(mi) {
    const L = this.layers.get(mi);
    if (!L) return;
    this.select([...this.selection].filter((k) => Math.floor(k / KEY_SPAN) !== mi));
    this.disposeLayer(L);
    this.lampData = null;
    this.layers.delete(mi);
    this.matrices.delete(mi);
    this.hiddenModels.delete(mi);
    this.relist();
    if (this.clip.length) this.updateCaps(); else this.render();
    if (typeof window !== 'undefined') window.dispatchEvent?.(new Event('bimcraft-model-shown'));   // MW.1704
  }
  /**
   * MW.622: a model drawn see-through: pct 0 = as drawn, 1-100 = that share see-through (a linked model's look in the 3D view). The model's own
   * opacities are kept and come back at 0. Faces and edge lines both go faint and stop writing depth, so what lies behind shows.
   */
  setModelSeeThrough(mi, pct) {
    const L = this.layers.get(mi), k = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
    if (!L) return;
    if (k > 0) this.flatten();
    L.group.traverse((o) => {
      if (!o.isMesh && !o.isLine && !o.isLineSegments) return;
      for (const m of [].concat(o.material)) {
        if (!m) continue;
        if (!m.userData.seeBase) m.userData.seeBase = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
        const b = m.userData.seeBase;
        if (k > 0) { m.transparent = true; m.depthWrite = false; m.opacity = b.opacity * (1 - k); } else { m.transparent = b.transparent; m.depthWrite = b.depthWrite; m.opacity = b.opacity; }
        m.needsUpdate = true;
      }
    });
    L.seeThrough = k;
    this.render();
  }
  /** Show or hide a whole model. */
  setModelVisible(mi, on) {
    if (on) this.hiddenModels.delete(mi); else this.hiddenModels.add(mi);
    const L = this.layers.get(mi);
    if (L) L.group.visible = on;
    this.lampData = null; this.lampPool?.dirty();
    this.relist();
    this.select([...this.selection].filter((k) => on || Math.floor(k / KEY_SPAN) !== mi));
  }
  /** A model's placement in the scene: a column-major 4 × 4 (viewer space), kept over rebuilds. */
  setModelMatrix(mi, m) {
    this.matrices.set(mi, [...m]);
    this.lampData = null; this.lampPool?.dirty();
    const L = this.layers.get(mi);
    if (L) { L.group.matrix.fromArray(m); L.group.matrixWorldNeedsUpdate = true; }
    this.relist();
    if (this.selection.size) this.select([...this.selection]); else this.render();
  }
  modelMatrix(mi) { return this.matrices.get(mi) || IDENTITY; }
  /** Is this object drawn (it and every parent visible)? Raycasting ignores parents' visibility, so picking asks. */
  isShown(o) { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }
  /** World-space bounds of elements, over every model (each through its placement), or null. */
  keyBounds(keys) {
    const box = new THREE.Box3();
    for (const L of this.layers.values()) {
      // 0.14 MW.346: an exploded element is where it is drawn (this.shifts: batch → its offset)
      for (const b of [...L.batches, ...L.markers]) {
        const bb = boundsOf([b], keys), sh = this.shifts.get(b);
        if (bb) box.union(new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max)).translate(sh ? new THREE.Vector3(...sh) : new THREE.Vector3()).applyMatrix4(L.group.matrix));
      }
    }
    return box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() };
  }

  /** World-space bounds of each element on its own, over every model: Map key → { min, max } (0.8 AC.8, ask-tools.js). */
  keyBoundsMap(keys) {
    const out = new Map(), box = new THREE.Box3();
    for (const L of this.layers.values()) {
      for (const b of [...L.batches, ...L.markers]) for (const [k, bb] of boundsMapOf([b], keys)) {
        const sh = this.shifts.get(b);
        box.set(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max)).translate(sh ? new THREE.Vector3(...sh) : new THREE.Vector3()).applyMatrix4(L.group.matrix);
        out.set(k, { min: box.min.toArray(), max: box.max.toArray() });
      }
    }
    return out;
  }

  /** Where the pointer meets the horizontal plane y = h (viewer space), or null. */
  planePoint(clientX, clientY, h) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p, this.camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit) ? hit : null;
  }

  /** MW.481: the pointer's point on the plane y = h, or { err } when the view runs level with it (plane-pick.js): { p: Vector3 } | { err: 'level' | 'behind' }. */
  planeHit(clientX, clientY, h) {
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const q = levelHit(ray.ray.origin.toArray(), ray.ray.direction.toArray(), h);
    return q.p ? { p: new THREE.Vector3(q.p[0], q.p[1], q.p[2]) } : q;
  }

  /** MW.637: the face under the pointer for face hosting: { p: the point (a Vector3 carrying .normal, outward to the eye, and .key) } or { err: 'face' }. */
  faceHit(clientX, clientY) {
    this.flatten();
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const h = ray.intersectObjects(this._meshes.filter((m) => this.isShown(m) && !m.userData.marker), false).find((x) => x.faceIndex < x.object.userData.nSolid && this.keeps(x.point));
    if (!h?.face) return { err: 'face' };
    const p = h.point.clone(), n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (n.dot(ray.ray.direction) > 0) n.negate();
    const shift = this.shifts?.get(h.object.userData.batch);   // exploded view: the model's own point, not the lifted one
    if (shift) p.sub(new THREE.Vector3(...shift));
    p.normal = n; p.key = h.object.userData.triIds[h.faceIndex];
    return { p };
  }

  /** MW.637: where a placing pointer is: on a face, else on the level's plane. */
  placeHit(clientX, clientY) { return this.placing?.face ? this.faceHit(clientX, clientY) : this.planeHit(clientX, clientY, this.placeY || 0); }

  /** FX.1078: the pointer's ray in scene space: { o: [x, y, z], d: [x, y, z] } (the 3D pipe tool reads it through the host). */
  sceneRay(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    return { o: ray.ray.origin.toArray(), d: ray.ray.direction.toArray() };
  }

  /** MW.481: lines and marks drawn on the pick plane while a Modify command is working: { lines: [[x,y,z,x,y,z]…], dashed: […], marks: [[x,y,z,size]…] } in viewer space, or null to remove. */
  setPlanOverlay(o) {
    if (!o) {
      if (this.planOv) { this.planOv.traverse((n) => { n.geometry?.dispose(); n.material?.dispose(); }); this.planOv.removeFromParent(); this.planOv = null; this.render(); }
      return;
    }
    if (!this.planOv) {
      this.planOv = new THREE.Group();
      const mk = (c) => { const l = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: c, depthTest: false })); l.renderOrder = 12; return l; };
      this.planOv.add(mk(this.colors.pick), mk(0xf5a623), mk(0x22c55e), mk(0xc1121f));   // the fourth: a held axis (MW.819), coloured per call
      this.scene.add(this.planOv);
    }
    const [solid, dashed, marks, axis] = this.planOv.children;
    const set = (l, a) => { l.geometry.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); l.geometry.computeBoundingSphere(); };
    set(solid, (o.lines || []).flatMap((s) => [s[0], s[1], s[2], s[3], s[4], s[5]]));
    set(dashed, (o.dashed || []).flatMap((s) => [s[0], s[1], s[2], s[3], s[4], s[5]]));
    set(axis, o.axis?.seg || []);
    if (o.axis?.color) axis.material.color.setStyle(o.axis.color);
    set(marks, (o.marks || []).flatMap(([x, y, z, k]) => [x - k, y, z - k, x + k, y, z - k, x + k, y, z - k, x + k, y, z + k, x + k, y, z + k, x - k, y, z + k, x - k, y, z + k, x - k, y, z - k]));
    this.render();
  }

  /** Faint boxes that only show a space (never picked): [{ c: 8 corners in viewer space (bottom 0-3, top 4-7), color }], or null / [] to remove them. */
  setSpaceBoxes(list) {
    if (this.spaceBoxes) { this.spaceBoxes.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.spaceBoxes.removeFromParent(); this.spaceBoxes = null; }
    if (list?.length) {
      this.spaceBoxes = new THREE.Group();
      const F = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
      const E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
      for (const { c, color } of list) {
        const geo = (ix) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ix.flatMap((i) => c[i]), 3));
        const faces = new THREE.Mesh(geo(F), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
        const lines = new THREE.LineSegments(geo(E), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7, depthTest: false }));
        faces.renderOrder = lines.renderOrder = 10;
        this.spaceBoxes.add(faces, lines);
      }
      this.scene.add(this.spaceBoxes);
    }
    this.render();
  }

  /** Flat coloured cells shown over the model (an add-on's result at one height; never picked): [{ color, pts: 4 corners in viewer space }], or null / [] to remove them. FX.1355 */
  setZoneCells(list, layer = 'zones') {
    const layers = (this.cellLayers ||= new Map());
    // a layer name clears itself and its "name:…" parts
    for (const [key, group] of layers) if (key === layer || (!list?.length && key.startsWith(layer + ':'))) { group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); group.removeFromParent(); layers.delete(key); }
    if (list?.length) {
      const group = new THREE.Group();
      const by = new Map();
      for (const c of list) { let a = by.get(c.color); if (!a) by.set(c.color, a = []); for (const i of [0, 1, 2, 0, 2, 3]) a.push(...c.pts[i]); }
      for (const [color, a] of by) {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
        mesh.renderOrder = 9;
        group.add(mesh);
      }
      for (const c of list) if (c.label) group.add(cellLabel(c));
      this.scene.add(group);
      layers.set(layer, group);
    }
    this.render();
  }

  /**
   * Moving air (FX.1355): paths [[x, y, z (viewer space), speed m/s, t seconds from the start]…] drawn faintly, with dots that travel along them in real time;
   * null / [] removes them. Never picked. The animation runs only while a layer is shown.
   */
  setFlowPaths(paths, layer = 'flow') {
    const flows = (this.flowLayers ||= new Map());
    const old = flows.get(layer);
    if (old) { old.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); old.group.removeFromParent(); flows.delete(layer); }
    if (paths?.length) {
      const group = new THREE.Group(), seg = [], col = [];
      const top = Math.max(0.05, ...paths.flatMap((p) => p.map((q) => q[3])));
      const hue = (s) => new THREE.Color().setHSL(0.62 * (1 - Math.min(1, s / top)), 0.85, 0.5);
      for (const p of paths) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; seg.push(a[0], a[1], a[2], b[0], b[1], b[2]); for (const q of [a, b]) { const k = hue(q[3]); col.push(k.r, k.g, k.b); } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }));
      const each = 3, dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(paths.length * each * 3), 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(paths.length * each * 3), 3));
      const dots = new THREE.Points(dg, new THREE.PointsMaterial({ vertexColors: true, size: 6, sizeAttenuation: false, depthTest: false, depthWrite: false }));
      lines.renderOrder = 9; dots.renderOrder = 10; lines.frustumCulled = dots.frustumCulled = false;
      group.add(lines, dots); this.scene.add(group);
      flows.set(layer, { group, dots, paths, each, hue, start: performance.now() });
      this._flowStep(performance.now());
      if (!this._flowRaf) { const tick = (now) => { this._flowRaf = 0; if (!this.flowLayers.size) return; this._flowStep(now); this.draw(); this._flowRaf = requestAnimationFrame(tick); }; this._flowRaf = requestAnimationFrame(tick); }
    }
    this.render();
  }

  _flowStep(now) {
    for (const f of this.flowLayers.values()) {
      const pos = f.dots.geometry.attributes.position, col = f.dots.geometry.attributes.color;
      f.paths.forEach((p, n) => {
        const total = p[p.length - 1][4] || 1;
        for (let d = 0; d < f.each; d++) {
          const t = ((now - f.start) / 1000 + total * d / f.each) % total;
          let i = 1; while (i < p.length - 1 && p[i][4] < t) i++;
          const a = p[i - 1], b = p[i], u = Math.min(1, Math.max(0, (t - a[4]) / ((b[4] - a[4]) || 1))), k = n * f.each + d, c = f.hue(a[3]);
          pos.setXYZ(k, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
          col.setXYZ(k, c.r, c.g, c.b);
        }
      });
      pos.needsUpdate = col.needsUpdate = true;
    }
  }

  /** Ghost box: 8 corners [x,y,z] in viewer space (bottom 0-3, top 4-7), or null to remove it. */
  setGhost(c) {
    if (!c) {
      if (this.ghost) { this.ghost.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.ghost.removeFromParent(); this.ghost = null; }
      this.render();
      return;
    }
    if (!this.ghost) {
      this.ghost = new THREE.Group();
      const faces = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: this.colors.pick, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: this.colors.pick, depthTest: false }));
      faces.renderOrder = lines.renderOrder = 11;
      this.ghost.add(faces, lines);
      this.scene.add(this.ghost);
    }
    const [faces, lines] = this.ghost.children;
    const F = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
    const E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7, 0, 2];   // + a diagonal on the floor
    faces.geometry.setAttribute('position', new THREE.Float32BufferAttribute(F.flatMap((i) => c[i]), 3));
    lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(E.flatMap((i) => c[i]), 3));
    faces.geometry.attributes.position.needsUpdate = lines.geometry.attributes.position.needsUpdate = true;
    faces.geometry.computeBoundingSphere(); lines.geometry.computeBoundingSphere();
    this.render();
  }

  /**
   * 0.14 MW.346 Exploded view: draw the storeys lifted apart (explode.js has the arithmetic). spec = { pct 0..100, gap m, walls,
   * wallOut m } or null/pct 0 = in place. Only what is DRAWN moves: the groups of each storey (and of its roof / outer walls)
   * get an offset, so picking, Properties, measuring and the section planes all see the moved element; nothing in the model
   * changes. `this.shifts` (batch → [dx, dy, dz]) lets keyBounds, the highlight and Zoom to follow.
   */
  setExplode(spec) {
    const s = spec ? normSpec(spec) : null;
    this.explode = s && s.pct > 0 ? s : null;
    if (this.explode) this.flatten();
    const byTrade = this.explode?.by === 'trade';
    if (byTrade) this.splitByTrade();
    this.shifts = new WeakMap();
    this._secBox = null;
    for (const L of this.layers.values()) {
      const steps = storeySteps(L.model.storeys), top = topContentStep(steps, L.batches);
      const move = !!this.explode && !byTrade && !L.model.still;   // a linked model stays in place
      for (const m of L._meshes) { m.position.set(0, 0, 0); m.userData.lines?.position.set(0, 0, 0); }
      const put = (g, o) => { g.position.set(o[0], o[1], o[2]); g.updateMatrix(); };
      for (const [sid, g] of L.storeyGroups) {
        const k = steps.get(sid), o = move ? explodeOffset(k, null, top, s) : [0, 0, 0];
        put(g, o);
        for (const [part, pg] of g.userData.parts || []) {
          const q = move ? explodeOffset(k, part, top, s) : [0, 0, 0];
          put(pg, [q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
        }
        for (const m of L._meshes) if (m.userData.batch.storey === sid) {
          const part = m.userData.batch.part, q = move ? explodeOffset(k, part || null, top, s) : [0, 0, 0];
          if (q[0] || q[1] || q[2]) this.shifts.set(m.userData.batch, q);
        }
      }
    }
    if (byTrade) this.moveByTrade(s);
    this.root.updateMatrixWorld(true);
    if (this.clip.length) this.updateCaps();
    if (this.selection?.size) this.select([...this.selection]);   // the highlight sits on the moved element
    else this.render();
    this.onExplode?.(this.explode);
  }

  /** MW.1563: the trade of every element of a model (read once per model; IfcModel.readTrades). */
  tradeMap(model) {
    let map = this.tradeMaps.get(model);
    if (!map) { map = model.readTrades?.() || new Map(); this.tradeMaps.set(model, map); }
    return map;
  }
  /** Map(key → trade) over every element the 3D view draws (spaces are rooms, not elements). */
  tradeKeys() {
    const out = new Map();
    for (const L of this.layers.values()) {
      const map = this.tradeMap(L.model);
      for (const b of [...L.batches, ...L.markers]) if (!b.space) for (const k of b.elems.ids) out.set(k, map.get(k) || 'other');
    }
    return out;
  }
  /** Give every batch one trade: a batch that mixes them is cut, as the roof and outer walls are (explode.js). */
  splitByTrade() {
    let did = false;
    for (const L of this.layers.values()) {
      const map = this.tradeMap(L.model);
      for (const m of [...L._meshes]) {
        const b = m.userData.batch;
        if (b.space || m.userData.tradeDone === map) continue;   // cut already (this runs on every frame of Play)
        const labels = Array.from(b.elems.ids, (k) => map.get(k) || 'other');
        if (b.marker || labels.every((l) => l === labels[0])) { b.trade = labels[0]; m.userData.tradeDone = map; continue; }
        const pieces = cut(b, labels).map((n) => { const trade = n.part; if (b.part) n.part = b.part; else delete n.part; n.trade = trade; return n; });
        for (const o of [m, m.userData.lines]) if (o) { o.removeFromParent(); o.geometry.dispose(); for (const mat of [].concat(o.material)) mat.dispose(); }
        m.userData.dead = true; m.userData.treeWant = null; m.userData.fullTree = null; m.geometry.boundsTree = null;
        L._meshes.splice(L._meshes.indexOf(m), 1);
        if (m.userData.lines) L.edges.splice(L.edges.indexOf(m.userData.lines), 1);
        L.batches.splice(L.batches.indexOf(b), 1, ...pieces);
        for (const piece of pieces) { this.addBatch(L, piece, L.drawEdges, true); L._meshes[L._meshes.length - 1].userData.tradeDone = map; }
        did = true;
      }
    }
    if (!did) return;
    this._bvhWorkers?.prune();
    for (const L of this.layers.values()) { this.fillEdges(L); this.prepareHits(L); }
    this.relist();
    this.applyVisibility(false);
    if (this.colorMap) this.setColors(this.baseColors);
  }
  /** Draw each trade where explode-trade.js puts it. A linked model stays in place. */
  moveByTrade(s) {
    const moving = [...this.layers.values()].filter((L) => !L.model.still), boxes = new Map();
    for (const L of moving) for (const m of L._meshes) {
      const b = m.userData.batch;
      if (b.space || !b.trade) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox.clone().applyMatrix4(L.group.matrix);
      const at = boxes.get(b.trade) || boxes.set(b.trade, new THREE.Box3()).get(b.trade);
      at.union(bb);
    }
    const off = tradeOffsets(new Map([...boxes].map(([t, x]) => [t, { min: x.min.toArray(), max: x.max.toArray() }])), s), f = s.pct / 100;
    for (const L of moving) {
      const inv = new THREE.Matrix3().setFromMatrix4(L.group.matrix).invert();
      for (const m of L._meshes) {
        const d = off.get(m.userData.batch.trade);
        if (m.userData.batch.space || !d) continue;
        const q = new THREE.Vector3(...d).multiplyScalar(f).applyMatrix3(inv);
        if (!q.lengthSq()) continue;
        m.position.copy(q); m.userData.lines?.position.copy(q);
        this.shifts.set(m.userData.batch, q.toArray());
      }
    }
  }

  /** How far the exploded view draws element `key` from where it is in the model (world metres; zeros when in place). */
  shiftOfKey(key) {
    if (!this.explode || key === null || key === undefined) return [0, 0, 0];
    for (const L of this.layers.values()) {
      for (const b of [...L.batches, ...L.markers]) {
        if (!b.elems.ids.includes(key)) continue;
        const sh = this.shifts.get(b);
        return sh ? new THREE.Vector3(...sh).applyMatrix3(new THREE.Matrix3().setFromMatrix4(L.group.matrix)).toArray() : [0, 0, 0];
      }
    }
    return [0, 0, 0];
  }

  /** A storey of one model (default the first) on or off. */
  setStoreyVisible(storey, visible, mi = 0) {
    const g = this.layers.get(mi)?.storeyGroups.get(storey);
    if (!g) return;
    g.visible = visible;
    const L = this.layers.get(mi);
    if (L.copies.length) { for (const c of L.copies) refreshCopy(this, L, c); if (this.clip.length) this.updateCaps(); if (this.selection.size) this.select([...this.selection]); }
    this.render();
  }

  setSpacesVisible(on) {
    this.spacesOn = on;
    for (const m of this.spaceMeshes) m.visible = on;
    this.render();
  }

  /**
   * Section plane (three.js clipping planes, on everything the renderer draws: model, edges, highlight).
   *   setSection({ axis: 'top'|'front'|'side', offset, flip })   offset = metres from the model's bottom / front / side
   *   setSection(null)                                            off
   * Top cuts horizontally and keeps what is below; Front keeps what is behind (seen from the Front view);
   * Side keeps what is beyond (seen from the Side view). Flip keeps the other half. `sectionRange(axis)` = [0, size].
   */
  setSection(s) {
    if (this.sectionFrame) { this.sectionFrame.geometry.dispose(); this.sectionFrame.material.dispose(); this.sectionFrame.removeFromParent(); this.sectionFrame = null; }
    this.clipSpec = null; this.clipGroups = null;
    if (!s || this.box.isEmpty()) { this.section = null; this.setClip([]); this.render(); return; }
    if (s.axis === 'box') { this.setSectionBox(s.box, s.cells); return; }
    const k = SECTION_AXES[s.axis] ? s.axis : 'top';
    const { i } = SECTION_AXES[k];
    // in the section's frame (the model's axes, or turned with the building: secBox / toTurned / fromTurned)
    const B = this.secBox();
    const lo = B.min.getComponent(i), hi = B.max.getComponent(i);
    const at = lo + Math.max(0, Math.min(hi - lo, Number(s.offset) || 0));
    const nT = new THREE.Vector3().setComponent(i, s.flip ? 1 : -1);
    const onT = new THREE.Vector3().setComponent(i, at);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.turnDir(nT), this.fromTurned(onT));   // kept: n·p + c ≥ 0
    this.section = { axis: k, offset: at - lo, flip: !!s.flip, plane };
    this.setClip([plane]);
    // the plane's outline, nudged onto the kept side so the clipping does not eat it
    const a = B.min.clone(), b = B.max.clone(), c = [];
    const j = (i + 1) % 3, l = (i + 2) % 3, eps = (hi - lo) * 1e-4 + 1e-4, put = at + (s.flip ? eps : -eps);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = new THREE.Vector3();
      p.setComponent(i, put); p.setComponent(j, u ? b.getComponent(j) : a.getComponent(j)); p.setComponent(l, v ? b.getComponent(l) : a.getComponent(l));
      c.push(this.fromTurned(p));
    }
    this.sectionFrame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: this.colors.pick }));
    this.scene.add(this.sectionFrame);
    this.render();
  }
  /**
   * Section box (0.4 B4) and free-form volumes (0.5 WL.1). `{ box }` = one box: { min: [x, y, z], max: [x, y, z] } in
   * IFC axes (X east, Y north, Z up), metres from the model's own minimum corner — the page's sliders. `{ cells }` = a
   * union of cells (section-volume.js: each a box with tilted faces and extra planes). Kept: inside any cell.
   */
  setSectionBox(b, cellsIn) {
    const cells = cleanVolume(cellsIn || [{ box: b }], this.sizeIfc());
    const B = this.secBox(), lo = B.min, hi = B.max;
    // IFC (x, y, z) → viewer (x, z, −y): IFC Y runs along −viewer Z; the outward normal turned round = what is kept
    // (ifcPoint: in the section's frame, turned with the building when setSectionTurn says so)
    const P = (p) => this.ifcPoint(p);
    const planes = [], groups = [], frame = [];
    const e = (hi.x - lo.x + hi.y - lo.y + hi.z - lo.z) * 1e-5 + 1e-4;
    for (const cell of cells) {
      const pl = cellPlanes(cell), g = [];
      for (const q of pl) { g.push(planes.length); planes.push(new THREE.Plane().setFromNormalAndCoplanarPoint(this.turnDir(new THREE.Vector3(-q.n[0], -q.n[2], q.n[1])), P(q.p))); }
      groups.push(g);
      // the cell's edges, a hair inside (every plane clips the model; the frame is drawn unclipped over it)
      const ph = polyhedron(pl);
      if (!ph.verts.length) continue;
      const c = ph.verts.reduce((s, v) => s.add(P(v)), new THREE.Vector3()).multiplyScalar(1 / ph.verts.length);
      const V = ph.verts.map((v) => { const x = P(v), d = c.clone().sub(x); const l = d.length(); return l > e ? x.add(d.multiplyScalar(e / l)) : x; });
      for (const [a, z] of ph.edges) frame.push(V[a], V[z]);
    }
    this.section = { axis: 'box', box: { min: [...cells[0].box.min], max: [...cells[0].box.max] }, cells, planes, groups, plane: null, empty: !frame.length };
    this.clipGroups = groups;
    this.clipSpec = cells.length > 1 ? modelSpec(groups) : null;
    this.setClip(planes);
    if (frame.length) {
      this.sectionFrame = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(frame), new THREE.LineBasicMaterial({ color: this.colors.pick }));
      this.scene.add(this.sectionFrame);
    }
    this.render();
  }
  /**
   * A material clipped by the section: `clippingPlanes` is the shared `this.clip`; while the section is a union of cells
   * (`this.clipSpec`), three.js's own test (inside every plane) is swapped for section-volume.js's (inside any cell).
   * `spec` = a fixed spec instead (the cut faces).
   */
  clipped(mat, spec) {
    const get = spec === undefined ? () => this.clipSpec : () => spec;
    if (spec === undefined) mat.clippingPlanes = this.clip;
    mat.onBeforeCompile = (sh) => { const s = get(); if (s) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', clipGlsl(s)); };
    mat.customProgramCacheKey = () => specKey(get());
    return mat;
  }
  /** The section's planes on every material (the shared array changes in place), then the caps. Each plane is moved
   *  CLIP_EPS out of the kept side: a box fitted to the whole model otherwise lies exactly on the outer faces, and the
   *  depth/stencil tests flicker there (speckled walls); half a millimetre is never seen. */
  setClip(planes) {
    this.clip.length = 0;
    this.clip.push(...planes.map((p) => { const q = p.clone(); q.constant += CLIP_EPS; return q; }));
    this.renderer.clippingPlanes = [];
    for (const m of this._meshes) for (const mat of m.material) mat.needsUpdate = true;
    for (const c of this._copies) for (const o of [c, c.userData.ghost, c.userData.lines]) if (o) o.material.needsUpdate = true;
    for (const e of this.edges) for (const mat of e.material) mat.needsUpdate = true;
    if (this.highlight) this.highlight.material.needsUpdate = true;
    this.updateCaps();
  }

  /**
   * Filled cut faces (0.4 B5), the stencil method (three.js webgl_clipping_stencil): for each plane, every solid batch
   * is drawn into the stencil only, clipped by THAT plane alone, flipping the stencil's low bit on every surface it
   * crosses — so the bit is set where the plane passes through a solid (an odd number of surfaces behind it); then a
   * quad on the plane (clipped by the other planes) paints there in the cut color and the stencil is cleared for the
   * next plane. Parity, not front/back counting, so faces pointing the wrong way don't matter.
   * Only closed elements count (caps-closed.js): an open surface (tree foliage, terrain, a single-sided panel) would set
   * the bit over its whole outline, and the near cap would paint over it — elements "ghosting" in the cut colour,
   * depending on the view (Discord, 2026-10-14). Spaces and see-through elements are left out too. The stencil parts
   * share the batch's vertices with an index of their own, rebuilt here — every visibility change calls updateCaps().
   */
  updateCaps() {
    for (const o of this.caps) { if ((o.userData.capPlane || o.userData.capStencil) && !o.userData.shared) { o.geometry.dispose(); } for (const m of [].concat(o.material)) m.dispose(); o.removeFromParent(); }
    this.caps = [];
    if (!this.capsOn || !this.clip.length || this.box.isEmpty()) { this.render(); return; }
    const around = this.explode ? this.secBox() : this.box;   // 0.14 MW.346: the cut face reaches the lifted storeys
    const size = around.getSize(new THREE.Vector3()).length() * 2 + 1;
    // Once per set of batches: which elements are open, judged over every batch an element is in (an element of several
    // colours is in several: 0.6 DC.53); then per batch the closed elements' shown triangles, over its own vertices.
    const solid = this._meshes.filter((m) => !m.userData.space && !m.userData.marker && m.userData.batch).map((m) => m.userData.batch);
    if (solid.some((b) => !b.openIds)) { const open = openAcross(solid); for (const b of solid) b.openIds = open; }
    const parts = [];
    for (const m of this._meshes) {
      if (m.userData.space) continue;
      const b = m.userData.batch;
      const idx = m.geometry.index.array;
      const nSolid = m.userData.nSolid ?? idx.length / 3;
      // 0.10 PERF.37: the closed elements' triangles of a batch depend only on its index, its solid count, its element ids and the open set: kept
      // until one of them changes, so moving a section plane (updateCaps on every step) does not walk every triangle again
      const open = b ? b.openIds : null, c = m.userData.stencil;
      let sel;
      if (c && c.idx === idx && c.nSolid === nSolid && c.triIds === m.userData.triIds && c.open === open) sel = c.sel;
      else { sel = stencilIndex(idx, nSolid, m.userData.triIds, open || new Set()); m.userData.stencil = { idx, nSolid, triIds: m.userData.triIds, open, sel }; }
      if (!sel.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', m.geometry.getAttribute('position'));
      geo.setIndex(new THREE.BufferAttribute(sel, 1));
      parts.push({ m, geo });
    }
    for (const c of this._copies) if (c.count && !copyOpen(c)) parts.push({ m: c, geo: c.geometry, copies: c });
    const groups = this.clipGroups || [this.clip.map((_, i) => i)];
    groups.forEach((g, gi) => g.forEach((i) => {
      const plane = this.clip[i];
      const order = 20 + i * 2;
      const flip = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, clippingPlanes: [plane], depthWrite: false, depthTest: false, colorWrite: false,
        stencilWrite: true, stencilWriteMask: 1, stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: THREE.InvertStencilOp, stencilZFail: THREE.InvertStencilOp, stencilZPass: THREE.InvertStencilOp });
      for (const { m, geo, copies } of parts) {
        const sm = copies ? new THREE.InstancedMesh(geo, flip, copies.count) : new THREE.Mesh(geo, flip);
        if (copies) { sm.instanceMatrix = copies.instanceMatrix; sm.userData.shared = true; sm.userData.copy = copies; }   // one stencil geometry per batch, shared by every plane's pass
        sm.userData.capStencil = true;
        sm.renderOrder = order;
        sm.frustumCulled = false;
        m.parent.add(sm);
        this.caps.push(sm);
      }
      // the cut face: on this cell's other planes' kept side and — for a union of cells — in no other cell
      const cs = groups.length > 1 ? capSpec(groups, gi, i) : null;
      const capMat = new THREE.MeshBasicMaterial({ color: this.colors.cap, side: THREE.DoubleSide, clippingPlanes: cs ? cs.order.map((k) => this.clip[k]) : this.clip.filter((p) => p !== plane),
        stencilWrite: true, stencilRef: 0, stencilFuncMask: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      if (cs) this.clipped(capMat, cs.spec);
      const cap = new THREE.Mesh(new THREE.PlaneGeometry(size, size), capMat);
      cap.userData.capPlane = true;
      const at = plane.coplanarPoint(new THREE.Vector3()), c = around.getCenter(new THREE.Vector3());
      cap.position.copy(plane.projectPoint(c, at));
      cap.lookAt(cap.position.clone().add(plane.normal));
      cap.renderOrder = order + 1;
      cap.onAfterRender = (r) => r.clearStencil();
      this.scene.add(cap);
      this.caps.push(cap);
    }));
    this.render();
  }
  setCaps(on) { this.capsOn = !!on; this.updateCaps(); }

  /** The model's size along each IFC axis [X, Y, Z] in metres (the section box sliders' range). */
  sizeIfc() {
    if (this.box.isEmpty()) return [0, 0, 0];
    const s = this.secBox().getSize(new THREE.Vector3());
    return [s.x, s.z, s.y];
  }

  // ---- the section's frame (0.5 BM.9): the model's axes, or turned about the vertical with a building turned in its site ----
  /** Turn the section frame by `rad` about the vertical through the model's centre (0 = off). The section in use is not
   *  redrawn here: the page sets it again (its numbers are in the frame). */
  setSectionTurn(rad = 0) {
    this.sectionTurn = Number(rad) || 0;
    this._secBox = null;
  }
  /** The model's bounds in the section frame: the box itself when not turned, else the tight bounds of every vertex. */
  secBox() {
    if (!this.sectionTurn && !this.explode) return this.box;
    // 0.14 MW.346: exploded, the section's bounds are those of the picture (setExplode drops the cache)
    const key = this.box.min.toArray().concat(this.box.max.toArray()).join() + '|' + this.sectionTurn + '|' + this._meshes.length;
    if (!this.sectionTurn) {
      if (this._secBox && this._secBoxKey === key) return this._secBox;
      const bb = this.box.clone();
      this.root.updateMatrixWorld(true);
      for (const m of this._meshes) if (this.shifts.has(m.userData.batch)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
      this._secBox = bb; this._secBoxKey = key;
      return bb;
    }
    if (this._secBox && this._secBoxKey === key) return this._secBox;
    const bb = new THREE.Box3(), v = new THREE.Vector3();
    for (const m of [...this._meshes, ...(this.spaceMeshes || [])]) {
      if (!m.visible && !m.parent?.visible) continue;
      m.updateMatrixWorld();
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) bb.expandByPoint(this.toTurned(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)));
    }
    for (const c of this._copies) {
      c.updateMatrixWorld();
      const B = c.geometry.boundingBox, M = new THREE.Matrix4();
      for (let i = 0; i < c.count; i++) {
        c.getMatrixAt(i, M); M.premultiply(c.matrixWorld);
        for (let k = 0; k < 8; k++) bb.expandByPoint(this.toTurned(v.set(k & 1 ? B.max.x : B.min.x, k & 2 ? B.max.y : B.min.y, k & 4 ? B.max.z : B.min.z).applyMatrix4(M)));
      }
    }
    if (bb.isEmpty()) bb.copy(this.box);
    this._secBox = bb; this._secBoxKey = key;
    return bb;
  }
  /** viewer → the section frame (turned by −sectionTurn about the vertical through the box's centre), and back. */
  toTurned(p) {
    if (!this.sectionTurn) return p.clone();
    const c = this.box.getCenter(new THREE.Vector3()), a = -this.sectionTurn, x = p.x - c.x, z = p.z - c.z;
    return new THREE.Vector3(c.x + x * Math.cos(a) + z * Math.sin(a), p.y, c.z - x * Math.sin(a) + z * Math.cos(a));
  }
  fromTurned(p) {
    if (!this.sectionTurn) return p.clone();
    const c = this.box.getCenter(new THREE.Vector3()), a = this.sectionTurn, x = p.x - c.x, z = p.z - c.z;
    return new THREE.Vector3(c.x + x * Math.cos(a) + z * Math.sin(a), p.y, c.z - x * Math.sin(a) + z * Math.cos(a));
  }
  /** A direction from the section frame into the viewer's (and back: unturnDir). */
  turnDir(d) { if (!this.sectionTurn) return d.clone(); const a = this.sectionTurn; return new THREE.Vector3(d.x * Math.cos(a) + d.z * Math.sin(a), d.y, -d.x * Math.sin(a) + d.z * Math.cos(a)); }
  unturnDir(d) { if (!this.sectionTurn) return d.clone(); const a = -this.sectionTurn; return new THREE.Vector3(d.x * Math.cos(a) + d.z * Math.sin(a), d.y, -d.x * Math.sin(a) + d.z * Math.cos(a)); }
  /** A point of the section box's space (IFC axes, m from the frame's minimum corner) in viewer coordinates. */
  /** 0.8 BIM-FAM-MORE: the inverse of ifcPoint — a scene point [x, y, z] → the grip space's [x, y, z] (IFC axes, metres from the minimum corner). */
  relPoint(s) { const B = this.secBox(), T = this.toTurned(new THREE.Vector3(s[0], s[1], s[2])); return [T.x - B.min.x, B.max.z - T.z, T.y - B.min.y]; }
  ifcPoint(p) { const B = this.secBox(); return this.fromTurned(new THREE.Vector3(B.min.x + p[0], B.min.y + p[2], B.max.z - p[1])); }
  /** World bounds of elements as a section box in IFC axes from the model's minimum corner, with a margin (metres). */
  boxAround(keys, margin = 0.3) {
    let bb = this.keyBounds(keys);
    if (!bb || this.box.isEmpty()) return null;
    if (this.sectionTurn) {   // the pick's corners in the turned frame (a little loose for a pick that is not square to it)
      const q = new THREE.Box3();
      for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) q.expandByPoint(this.toTurned(new THREE.Vector3(x, y, z)));
      bb = { min: q.min.toArray(), max: q.max.toArray() };
    }
    const B = this.secBox(), lo = B.min, hi = B.max, sz = this.sizeIfc();
    const cl = (v, k) => Math.max(0, Math.min(sz[k], v));
    return {
      min: [cl(bb.min[0] - lo.x - margin, 0), cl(hi.z - bb.max[2] - margin, 1), cl(bb.min[1] - lo.y - margin, 2)],
      max: [cl(bb.max[0] - lo.x + margin, 0), cl(hi.z - bb.min[2] + margin, 1), cl(bb.max[1] - lo.y + margin, 2)],
    };
  }
  sectionRange(axis) {
    if (this.box.isEmpty()) return [0, 0];
    const { i } = SECTION_AXES[axis] || SECTION_AXES.top;
    const B = this.secBox();
    return [0, B.max.getComponent(i) - B.min.getComponent(i)];
  }
  /** True when a viewer-space point is on the kept side of the section plane (or there is none). */
  keeps(p) {
    if (!this.section) return true;
    const q = p.isVector3 ? p : new THREE.Vector3(...p);
    const S = this.section;
    if (S.groups) return S.groups.some((g) => g.every((i) => S.planes[i].distanceToPoint(q) >= -1e-6));
    return S.planes ? S.planes.every((pl) => pl.distanceToPoint(q) >= -1e-6) : S.plane.distanceToPoint(q) >= -1e-6;
  }

  /**
   * Section box grips (0.5 WL.2): squares a fixed size on screen, over everything, at IFC rel. points (the section box's
   * space). Faces small, edges a little larger, corners largest; `hover` = the one under the pointer, drawn in the action
   * colour. null = none.
   */
  setGrips(list, hover = -1) {
    if (this.gripObj) { this.gripObj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.gripObj.removeFromParent(); this.gripObj = null; }
    this.grips = list && list.length && !this.box.isEmpty() ? list : null;
    this.gripHover = this.grips ? hover : -1;
    if (!this.grips) { if (this.canvas.style.cursor === 'move') this.canvas.style.cursor = ''; this.render(); return; }
    this.gripObj = new THREE.Group();
    const SIZE = { face: 8, edge: 10, corner: 12 };
    const action = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--action').trim() || '#1d4ed8');
    for (const kind of ['face', 'edge', 'corner', 'hover']) {
      const pts = [];
      this.grips.forEach((g, i) => { if (kind === 'hover' ? i === hover : g.kind === kind && i !== hover) pts.push(...this.ifcPoint(g.p).toArray()); });
      if (!pts.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: kind === 'hover' ? action : this.colors.pick, size: kind === 'hover' ? 14 : SIZE[kind], sizeAttenuation: false, depthTest: false, transparent: true }));
      m.renderOrder = 30;
      this.gripObj.add(m);
    }
    this.scene.add(this.gripObj);
    this.render();
  }
  /** The grip nearest a page point within `tol` px (corners first when they overlap), or -1. */
  gripAt(clientX, clientY, tol = 9) {
    if (!this.grips) return -1;
    const rank = { corner: 0, edge: 1, face: 2 };
    let best = -1, bd = Infinity;
    this.grips.forEach((g, i) => {
      const s = this.project(this.ifcPoint(g.p).toArray());
      if (!s) return;
      const d = Math.hypot(s.x - clientX, s.y - clientY) + rank[g.kind] * 0.5;
      if (d <= tol + 1 && d < bd) { bd = d; best = i; }
    });
    return best;
  }
  /** The pointer's ray and the view direction in the section box's space: IFC axes, metres from the model's minimum corner. */
  rayIfc(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const B = this.secBox(), lo = B.min, hi = B.max, o = this.toTurned(ray.ray.origin), d = this.unturnDir(ray.ray.direction);
    const v = this.unturnDir(this.camera.getWorldDirection(new THREE.Vector3()));
    return { o: [o.x - lo.x, hi.z - o.z, o.y - lo.y], d: [d.x, -d.z, d.y], view: [v.x, -v.z, v.y] };
  }

  setEdges(on) {
    this.edgesOn = on;
    this.displayMode = on ? 'edges' : 'shaded';
    this.applyDisplayMode();
    this.render();
  }

  setDisplayMode(mode) {
    if (!['shaded', 'edges', 'wireframe'].includes(mode)) return;
    this.displayMode = mode;
    this.edgesOn = mode === 'edges';
    if (this.look !== 'shaded') { this.look = 'shaded'; this.applyClay(); this.setTime(this.time); }   // 0.14 MW.353: a display button ends a look
    this.applyDisplayMode();
    this.render();
    this.onLookChange?.();
  }

  applyDisplayMode() {
    for (const mesh of this._meshes) for (const material of mesh.material) material.wireframe = this.displayMode === 'wireframe';
    for (const edge of this.edges) edge.visible = this.displayMode === 'edges' && !PASS_LOOKS.includes(this.look);
    for (const c of this._copies) {
      c.material.wireframe = this.displayMode === 'wireframe';
      if (c.userData.lines) c.userData.lines.visible = c.count > 0 && this.edgesShown;
    }
  }

  // ---- 0.14 MW.353: looks (an edge and colour pass over the picture) and moods (sun, sky, shadows) ----
  triangles() { let n = 0; for (const m of this._meshes) n += (m.geometry.index ? m.geometry.index.count : 0) / 3; for (const c of this._copies) n += c.userData.nSolid * c.count; return n; }
  /** One frame: the look's pass when it is on and the view rests (or the model is small), else plain Shaded. `force` = a picture, always the full look. */
  draw(force = false) {
    this.lightWatch?.frame();   // MW.1785: times frames while the view is turned or walked (ifc-open-ui.js)
    // MW.1789: the open saved view's exposure and white balance. None (null) = the drawing below exactly as it always was
    const vl = this.viewLook && (!this.viewLook.valid || this.viewLook.valid()) ? this.viewLook : null;
    const bg = this.scene.background, step = vl ? screenStep(vl) : null;
    if (step && bg?.isColor) this.scene.background = bg.clone().multiply(new THREE.Color(...step.tint)).multiplyScalar(step.k);   // the sky follows too (the fog takes its colour from it)
    try { this.drawFrame(force, step); } finally { this.scene.background = bg; }
  }
  /** MW.1789: {stops, wb} of view-exposure.js viewDisplay, or null; valid() false = the file it came from is no longer open. */
  setViewLook(look, valid = null) {
    const next = look ? { ...look, valid } : null;
    if (!next && !this.viewLook) return;
    this.viewLook = next;
    this.render();
  }
  drawFrame(force, step) {
    this.syncShadows();
    this.syncAtmosphere(force);
    const untint = step ? this.tintLights(step.tint) : null;
    try { this.drawScene(force, step); } finally { untint?.(); }
  }
  drawScene(force, step) {
    const small = () => this.triangles() <= TRI_BUDGET;
    const pass = PASS_LOOKS.includes(this.look) && (force || !this.moving || small());
    // MW.1805: Soft shading rests while a large model is turned or walked. A look keeps its own rule (Walk never held it back).
    const soft = this.softOn && (force || !(this.moving || this.walkMoving) || small());
    this.softDrawn = false;
    const r = this.renderer;
    const plain = () => {
      if (step) { r.toneMapping = THREE.LinearToneMapping; r.toneMappingExposure = step.k; }   // MW.1789: a stop up is twice the light
      try { r.render(this.scene, this.camera); } finally { if (step) { r.toneMapping = THREE.NoToneMapping; r.toneMappingExposure = 1; } }
    };
    if (pass || soft) {
      this.pass ||= new LookPass(this.renderer, { samples: this.light ? 0 : 4 });
      if (this.withoutTiny(force, () => this.pass.render(this.scene, this.camera, pass ? this.look : 'shaded', { gain: step && [step.k, step.k, step.k], soft, base: plain, quality: !force && (this.moving || this.walkMoving) ? 'moving' : 'still' }))) {
        this.lookDrawn = pass ? this.look : 'shaded'; this.softDrawn = soft;
        gfxDrawn();   // MW.1618: a frame through the pass counts as drawn too
        return;
      }
      if (PASS_LOOKS.includes(this.look)) { this.look = 'shaded'; this.applyDisplayMode(); }   // no render targets here: Shaded
      this.soft = false; this.onLookFail?.(); this.onLookChange?.();
    }
    this.lookDrawn = 'shaded';
    this.withoutTiny(force, plain);
    gfxDrawn();   // MW.1618: the start mark goes, the step that drew is kept
  }
  /** MW.1789: the white balance as a tint of every light (the lamps of syncAtmosphere too) for this one frame → back(). */
  tintLights(tint) {
    if (!tint.some((x) => Math.abs(x - 1) > 1e-3)) return () => {};
    const t = new THREE.Color(...tint), was = [];
    this.scene.traverse((o) => { if (!o.isLight) return; for (const c of [o.color, o.groundColor]) if (c) { was.push([c, c.clone()]); c.multiply(t); } });
    return () => { for (const [c, v] of was) c.copy(v); };
  }
  /** MW.963: paints a frame; one of a moving view (not a picture) without the copies a few pixels large, unless Settings turns that off. */
  withoutTiny(force, paint) {
    this.leftOut = false;   // whether the frame on screen lacks anything
    if (force) return paint();
    this.motion.painting();
    const min = skipPixels();   // Settings › BimCraft; 0 = off
    if (!min || !this.motion.moving || !this._copies?.length || !this.camera.isPerspectiveCamera) return paint();   // the size test is a perspective one
    // a lamp's shadow map is drawn once and kept: a frame that is about to draw one has every placement
    if (this.renderer.shadowMap?.enabled && this.lampPool && [...this.lampPool.points, ...this.lampPool.spots].some((l) => l.castShadow && l.shadow.needsUpdate)) return paint();
    this.camera.updateMatrixWorld();
    const back = this._copies.map((c) => thinCopy(c, this.camera, this.canvas.clientHeight, { min }));
    this.leftOut = back.some((undo) => undo.left);
    const caps = this.caps.filter((o) => o.userData.copy).map((o) => [o, o.count]);
    for (const [o] of caps) o.count = o.userData.copy.count;   // a cut face is worked out from what is drawn
    try { return paint(); } finally { for (const undo of back) undo(); for (const [o, n] of caps) o.count = n; }
  }
  /** MW.963: the view stands still again: draw it whole, if the frame on screen left anything out. */
  rested() { if (this.leftOut) this.render(); }
  setLook(name) {
    const look = this.safe ? 'shaded' : cleanLook(name);   // MW.1058: safe graphics holds the plainest look
    if (look === 'wireframe') { this.look = 'shaded'; this.applyClay(); this.setDisplayMode('wireframe'); this.setTime(this.time); this.onLookChange?.(); return; }
    this.look = look;
    if (PASS_LOOKS.includes(look) && this.displayMode === 'wireframe') this.displayMode = 'shaded';
    this.applyClay(); this.applyDisplayMode(); this.setTime(this.time); this.onLookChange?.();
  }
  /** MW.1805: Soft shading, a switch of its own beside the look (a saved view keeps it). Safe graphics holds it off. */
  setSoft(on) {
    const soft = !this.safe && !!on;
    if (soft === this.soft) return;
    this.soft = soft;
    this.render(); this.onLookChange?.();
  }
  /** Whether frames are drawn with it now: not in Safe or Light graphics, on the processor fallback or in Wireframe. */
  get softOn() { return this.soft && !this.safe && !this.light && !this.renderer.isCpuView && this.displayMode !== 'wireframe'; }
  /** Walk moved or turned the eye: mark it moving, and draw the resting picture a moment after it stops. */
  markWalkMoving() {
    const c = this.camera, at = [...c.position.toArray(), ...c.quaternion.toArray(), c.fov].map((x) => x.toFixed(4)).join();
    if (at === this._walkAt) return;
    const first = this._walkAt === undefined;
    this._walkAt = at;
    if (first) return;   // entering Walk is not a movement
    this.walkMoving = true;
    clearTimeout(this._walkRest);
    const rest = () => {
      // a key still held (or the wheel's distance left) is not a rest, however long a frame took to draw
      if (this.walk && (this.walk.keys.size || this.walk.roll)) { this._walkRest = setTimeout(rest, 250); return; }
      this.walkMoving = false; if (this.soft) this.render();
    };
    this._walkRest = setTimeout(rest, 250);
  }
  /** Clay: one matte colour on every solid batch; glass (see-through batches) keeps its own. */
  applyClay() {
    const on = this.look === 'clay', clay = new THREE.Color(0.86, 0.83, 0.78);
    for (const mesh of this.drawn()) {
      const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!m || m.transparent) continue;
      if (on) { if (!mesh.userData.clay0) mesh.userData.clay0 = m.color.clone(); m.color.copy(clay); }
      else if (mesh.userData.clay0) { m.color.copy(mesh.userData.clay0); mesh.userData.clay0 = null; }
    }
  }
  /** The time of day (hours, 0–24): the sun, sky colour and exposure; Day at the default hour is the view as before. */
  setTime(h) {
    this.time = this.safe ? DEFAULT_TIME : cleanTime(h);   // MW.1058: and the plainest mood (Day)
    const pl = this.place, L = moodLight(this.time, pl ? pl.lat : 48, this.doy || 80, pl ? pl.turn : 0), plain = this.time === DEFAULT_TIME && !this.doy && !this.sunExact;   // a date picked moves the sun even at noon
    if (plain) { this.hemi.color.set(0xffffff); this.hemi.groundColor.set(0x8a8f96); this.hemi.intensity = 2.2; this.sun.color.set(0xffffff); this.sun.intensity = 1.6; this.sun.position.set(0.6, 1, 0.45); this.sun.target.position.set(0, 0, 0); this.moodBg = null; }
    else {
      const to = (a) => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
      this.hemi.color.copy(to(L.sky)); this.hemi.groundColor.copy(to(L.ground)); this.hemi.intensity = L.hemi;
      this.sun.color.copy(to(L.color)); this.sun.intensity = L.intensity;
      const src = L.night ? L.moon : L, d = sunDir(src.elevation, src.azimuth), c = this.box.isEmpty() ? new THREE.Vector3() : this.box.getCenter(new THREE.Vector3()), R = this.box.isEmpty() ? 10 : Math.max(this.box.getSize(new THREE.Vector3()).length() / 2, 1);
      const e = this.sunExact || d;   // MW.320: the sun path's own direction for the place, date and time, when it is in use
      this.sun.position.set(c.x + e[0] * R * 3, c.y + e[1] * R * 3, c.z + e[2] * R * 3); this.sun.target.position.copy(c);
      this.moodBg = to(L.background);
    }
    this.scene.add(this.sun.target);
    this.scene.background = this.moodBg || this.colors.bg;
    this.syncShadows(true); this.render(); this.onLookChange?.();
  }
  get mood() { return moodOfTime(this.time); }
  // ---- MW.1767: light fittings, switches, flashlight and fog. Nothing here changes the model, the file or undo.
  lampsRead() {
    const stamp = this.lampStamp?.();   // an edit of a fitting or a switch (no rebuild of the meshes) is read again
    if (stamp !== this._lampStamp) { this._lampStamp = stamp; this.lampData = null; }
    if (!this.lampData && this.lampSource) this.lampData = this.lampSource();
    return this.lampData || { lamps: [], switches: new Map() };
  }
  lampList() { return this.lampsRead().lamps; }
  lampLit(l) { return litOf(l, this.visit, this.lampMode, this.mood); }
  setMood(m) { this.setTime({ day: 12, evening: 17, night: 23 }[m] ?? DEFAULT_TIME); }
  lampsChanged() { this.render(); this.onAtmosChange?.(); }
  setLampMode(m) { this.lampMode = this.safe ? 'night' : cleanLampMode(m); this.lampsChanged(); }
  setFog(f) { this.fogMode = this.safe ? 'off' : cleanFog(f); this.render(); this.onAtmosChange?.(); }
  setFlashlight(on) { this.flashOn = !this.safe && !!on; this.render(); this.onAtmosChange?.(); }
  resetLights() { this.visit.clear(); this.lampsChanged(); }
  /** Before each frame: the pool's lights go to the lit fittings nearest the camera, the beam and the fog follow it. `picture` = no flashlight. */
  syncAtmosphere(picture = false) {
    if (this.safe) return;
    const flash = this.flashOn && !!this.walk && !picture;
    const mayLight = this.visit.size > 0 || modeActive(this.lampMode, this.mood);
    if (this.lampPool || mayLight || flash) {
      const all = mayLight ? this.lampList().filter((l) => this.lampLit(l)) : [], lit = chooseLamps(all, this.camera.position.toArray(), LAMP_BUDGET, () => true);
      if (lit.length || flash || this.lampPool) {
        this.lampPool ||= new LampPool(THREE, this.scene);
        this.lampPool.assign(lit, this.mood, lampCandela, all);
        this.lampPool.aim(flash, this.camera);
      }
    }
    if (this.fogMode === 'off') { this.scene.fog = null; return; }
    const R = this.box.isEmpty() ? 10 : Math.max(this.box.getSize(new THREE.Vector3()).length() / 2, 1), c = this.box.isEmpty() ? new THREE.Vector3() : this.box.getCenter(new THREE.Vector3());
    const r = fogRange(this.fogMode, !!this.walk || this.box.containsPoint(this.camera.position), this.camera.position.distanceTo(c), R);
    this.scene.fog ||= new THREE.Fog(0xffffff, 1, 100);
    const bg = this.scene.background;
    if (bg?.isColor) this.scene.fog.color.copy(bg); else this.renderer.getClearColor(this.scene.fog.color);
    this.scene.fog.near = r.near; this.scene.fog.far = r.far;
  }
  /** A switch or a fitting used by hand: the visit map changes, the view is redrawn (Walk's loop may be asleep), onLampNote says what happened. */
  useLamp(key) {
    if (this.safe) return false;
    const data = this.lampsRead(), sw = data.switches.get(key), lit = (l) => this.lampLit(l);
    const res = sw ? useSwitch(this.visit, sw, data.lamps, lit) : useFitting(this.visit, data.lamps.find((l) => l.key === key)?.guid, data.lamps, lit);
    if (!res) return false;
    this.lampsChanged(); this.onLampNote?.(res); this.walkLoop();
    return true;
  }
  /** How far the eye is from an element's box (m). */
  eyeDistance(key) {
    const bb = this.keyBounds([key]), p = this.walk.pos.toArray();
    return bb ? Math.hypot(...p.map((v, i) => Math.max(bb.min[i] - v, 0, v - bb.max[i]))) : Infinity;
  }
  /** The use key (F) with no door in front: the switch in front of the eye within 1.5 m, else the fitting looked at. */
  useInFront() {
    if (!this.walk || this.safe) return false;
    const f = this.walkForward(true), p = this.walk.pos;
    let best = null, bd = 0.7;
    for (const key of this.lampsRead().switches.keys()) {
      if (this.vis.state(key) !== SOLID || this.eyeDistance(key) > 1.5) continue;
      const bb = this.keyBounds([key]), to = new THREE.Vector3((bb.min[0] + bb.max[0]) / 2 - p.x, (bb.min[1] + bb.max[1]) / 2 - p.y, (bb.min[2] + bb.max[2]) / 2 - p.z).normalize();
      const flat = this.walkForward(false), score = Math.max(to.dot(f), flat.x * to.x + flat.z * to.z);   // a switch is below the eye: looking level at its wall counts
      if (score > bd) { best = key; bd = score; }
    }
    if (best !== null) return this.useLamp(best);
    const r = this.canvas.getBoundingClientRect(), hit = this.hitAt(r.left + r.width / 2, r.top + r.height / 2);
    return hit && this.eyeDistance(hit.id) <= 1.5 ? this.useLamp(hit.id) : false;
  }
  /** A click while walking that opened no door: the switch or fitting clicked, or a switch right beside the point hit (they are small). */
  clickLamp(hit) {
    if (!hit || !this.walk || this.safe) return false;
    const data = this.lampsRead();
    let key = data.switches.has(hit.id) || data.lamps.some((l) => l.key === hit.id) ? hit.id : null;
    if (key === null) {
      for (const k of data.switches.keys()) {
        const bb = this.keyBounds([k]);
        if (bb && hit.point.every((v, i) => v > bb.min[i] - 0.1 && v < bb.max[i] + 0.1)) { key = k; break; }
      }
    }
    return key !== null && this.eyeDistance(key) <= 1.5 ? this.useLamp(key) : false;
  }
  /** 0.14 MW.353: the project's place for the sun ({ lat, turn } from looks3d placeOf, or null = the default place) and the day of the year (null = the equinox). */
  setSun(place, doy) { this.place = place || null; this.doy = Number.isFinite(doy) ? doy : null; this.setTime(this.time); }
  /** The sun now: elevation and azimuth (degrees, true north) and whether the project's place gave it. */
  sunInfo() { const pl = this.place, s = sunAt(this.time, { lat: pl ? pl.lat : 48, doy: this.doy || 80 }); return { ...s, lat: pl ? pl.lat : 48, placed: !!pl, doy: this.doy || 80, ...(this.sunExactInfo || {}) }; }   // MW.320: the sun path's own height and bearing while it is in use
  /** Shadows from the sun: on for Clay and whenever the time is not the default one. Cheap: only the flags change. */
  syncShadows(force = false) {
    const on = !this.safe && !this.light && (this.look === 'clay' || this.time !== DEFAULT_TIME || !!this.sunExact), key = on + ':' + this._meshes.length;
    if (!force && this._shKey === key) return;
    this._shKey = key; this.applyClay();
    this.renderer.shadowMap.enabled = on; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.lampPool?.dirty();
    this.sun.castShadow = on;
    if (on && !this.box.isEmpty()) {
      const R = Math.max(this.box.getSize(new THREE.Vector3()).length() / 2, 1), c = this.box.getCenter(new THREE.Vector3()), sc = this.sun.shadow.camera;
      if (this.look === 'clay' && this.time === DEFAULT_TIME) { this.sun.position.set(c.x + 0.45 * R * 3, c.y + 0.8 * R * 3, c.z + 0.4 * R * 3); this.sun.target.position.copy(c); this.scene.add(this.sun.target); }
      sc.left = -R * 1.2; sc.right = R * 1.2; sc.top = R * 1.2; sc.bottom = -R * 1.2; sc.near = 0.1; sc.far = R * 8; sc.updateProjectionMatrix();
      this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    for (const m of this.drawn()) { m.castShadow = on; m.receiveShadow = on; for (const mm of Array.isArray(m.material) ? m.material : [m.material]) mm.needsUpdate = true; }
  }

  /** The view presets' frame (0.6 DC.57): turned by `rad` about the vertical, so a building turned in its site is seen
   *  square — Top with its walls along the screen, Front facing its front. The camera is not moved here. */
  setViewTurn(rad = 0) { this.viewTurn = Number(rad) || 0; }

  /** Camera presets around the model's bounding box, in the view frame (setViewTurn). IFC is Z-up; web-ifc hands us Y-up. */
  view(name = 'iso') {
    this.onUserMove?.();   // a preset wins over a view-cube turn still running
    if (this.box.isEmpty()) return;
    const c = this.box.getCenter(new THREE.Vector3());
    const size = this.box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 0.5);
    // 0.7 SU.751: the field of view is vertical; in a pane taller than wide the width is what runs out first (the house was cut off at the side)
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2), halfH = Math.atan(Math.tan(halfV) * (this.camera.aspect > 0 ? this.camera.aspect : 1));
    const dist = radius / Math.sin(Math.min(halfV, halfH)) * 1.05;
    const dirs = {
      iso: new THREE.Vector3(1, 0.8, 1),
      top: new THREE.Vector3(0, 1, 0.0001),
      front: new THREE.Vector3(0, 0.05, 1),
      side: new THREE.Vector3(1, 0.05, 0),
    };
    const d = (dirs[name] || dirs.iso).clone().normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.viewTurn);
    this.camera.near = Math.max(dist / 1000, 0.01);
    this.camera.far = dist * 20;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(c).addScaledVector(d, dist);
    this.controls.target.copy(c);
    this.controls.update();
    this.render();
  }

  bindPicking() {
    const ray = new THREE.Raycaster();
    // Section box grips (0.5 WL.2): a press on a grip is caught on the way down (capture on the canvas's parent), so
    // OrbitControls and the pick below never see it; the drag then follows the window until the button is let go.
    this.canvas.parentElement.addEventListener('pointerdown', (e) => {
      if (!this.grips || !this.onGrip || e.button !== 0 || e.target !== this.canvas || this.walk || this.measuring || this.placing) return;
      const i = this.gripAt(e.clientX, e.clientY, e.pointerType === 'touch' ? 16 : 9);
      if (i < 0) return;
      e.stopPropagation(); e.preventDefault();
      const id = e.pointerId;
      const move = (ev) => { if (ev.pointerId === id) this.onGrip('move', i, ev); };
      const up = (ev) => {
        if (ev.pointerId !== id) return;
        window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
        this.onGrip('end', i, ev);
      };
      window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      this.onGrip('start', i, e);
    }, true);
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.grips || e.buttons) return;
      const i = this.gripAt(e.clientX, e.clientY);
      this.canvas.style.cursor = i >= 0 ? 'move' : '';
      if (i !== this.gripHover) this.setGrips(this.grips, i);
    });
    // Touch (0.4 S.8): OrbitControls turns one finger into orbit and two into pinch + pan. A tap picks (10 px of slack
    // for a finger, 4 px for a mouse); a gesture that ever had two fingers never picks; a long press (LONG_MS, no move)
    // adds the element to the pick or takes it out, as Ctrl+click does.
    const LONG_MS = 500;
    const fingers = new Set();
    let down = null, multi = false, long = 0;
    const slack = (e) => (e.pointerType === 'touch' ? 10 : 4);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        fingers.add(e.pointerId);
        if (fingers.size > 1) { multi = true; clearTimeout(long); down = null; return; }
        multi = false;
      }
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY };
      clearTimeout(long);
      if (e.pointerType === 'touch' && !this.walk && !this.walkPick && !this.measuring && !this.placing) {
        long = setTimeout(() => {
          if (!down || multi) return;
          const at = down;
          down = null;   // the lift that follows is not a tap
          const id = this.hitAt(at.x, at.y, ray)?.id ?? null;
          if (id === null) return;
          const next = new Set(this.selection);
          if (next.has(id)) next.delete(id); else next.add(id);
          this.select([...next]);
          navigator.vibrate?.(15);
          this.onPick(this.selected, { added: true, key: id, long: true });
        }, LONG_MS);
      }
    });
    const lift = (e) => { if (e.pointerType === 'touch') fingers.delete(e.pointerId); };
    this.canvas.addEventListener('pointercancel', (e) => { lift(e); clearTimeout(long); down = null; });
    this.canvas.addEventListener('pointermove', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > slack(e)) clearTimeout(long);
      if (this.walk && down) {   // a drag looks round (a finger too: deltas from the last position, not movementX)
        this.walkLook(e.clientX - down.lx, e.clientY - down.ly);
        down.lx = e.clientX; down.ly = e.clientY;
        return;
      }
      if (this.measuring) { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 4) this.measuring.move(e.clientX, e.clientY, e); return; }
      if (this.placing) this.placing.move(this.placeHit(e.clientX, e.clientY).p || null, e);
    });
    this.canvas.addEventListener('pointerleave', (e) => { if (this.placing) this.placing.move(null, e); });
    this.canvas.addEventListener('pointerup', (e) => {
      lift(e);
      clearTimeout(long);
      if (multi) { if (!fingers.size) multi = false; down = null; return; }
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > slack(e)) { down = null; return; }
      down = null;
      if (this.walk) { if (e.button === 0) { const h = this.hitAt(e.clientX, e.clientY, ray); if (!this.clickDoor(h?.id ?? null)) this.clickLamp(h); } return; }   // a drag looks round; a click opens the door it is on (MW.70), else works the switch or fitting (MW.1767)
      if (this.walkPick) { if (e.button === 0) { const h = this.hitAt(e.clientX, e.clientY, ray); this.walkPick(h ? h.point : null, h); } return; }
      if (this.measuring) { if (e.button === 0) this.measuring.click(e.clientX, e.clientY, e); return; }
      if (this.placing) {
        if (e.button === 0) { const q = this.placeHit(e.clientX, e.clientY); if (q.p) this.placing.click(q.p, e); else this.placing.refuse?.(q.err, e); }
        return;
      }
      const id = this.hitAt(e.clientX, e.clientY, ray)?.id ?? null;
      // Ctrl/Cmd or Shift + click adds an element to the pick, or takes it out; a click on nothing keeps the pick then.
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        if (id === null) return;
        const next = new Set(this.selection);
        if (next.has(id)) next.delete(id); else next.add(id);
        this.select([...next]);
      } else this.select(id);
      this.onPick(this.selected, { added: e.ctrlKey || e.metaKey || e.shiftKey, key: id });
    });
    // FX.767: a right-click without a drag (a right-button drag pans) asks the app for its menu, with the element under the pointer.
    // Linux and macOS send `contextmenu` on the press, Windows on the release: the press waits for the release, a late one is checked against it.
    let rdown = null, rlast = null;
    const askMenu = (e) => {
      if (!this.onContext || this.walk || this.walkPick || this.measuring || this.placing) return;
      this.onContext(e, this.hitAt(e.clientX, e.clientY, ray)?.id ?? null);
    };
    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 2) { rdown = { x: e.clientX, y: e.clientY, moved: false, ev: null }; rlast = null; } });
    this.canvas.addEventListener('pointermove', (e) => { if (rdown && Math.hypot(e.clientX - rdown.x, e.clientY - rdown.y) > slack(e)) rdown.moved = true; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 2 || !rdown) return;
      const d = rdown; rdown = null;
      const moved = d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > slack(e);
      if (d.ev) { if (!moved) askMenu(d.ev); } else rlast = { moved, t: Date.now() };
    });
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (rdown) { rdown.ev = e; return; }
      if (rlast && !rlast.moved && Date.now() - rlast.t < 400) { rlast = null; askMenu(e); }
    });
  }

  /** The element under a page point: { id, point: [x, y, z] (viewer space) } or null. Skips what a section plane cuts away. */
  hitAt(clientX, clientY, ray = new THREE.Raycaster()) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld();   // as screenOf: the view may have changed since the last render
    ray.setFromCamera(p, this.camera);
    const targets = this.drawn().filter((m) => this.isShown(m));
    const hit = ray.intersectObjects(targets, false).find((h) => h.faceIndex < h.object.userData.nSolid && this.keeps(h.point));
    if (!hit) return null;
    // MW.1500: the face's normal in viewer space, turned to the side that was clicked (an add-on's pickPoint)
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null;
    if (n && n.dot(ray.ray.direction) > 0) n.negate();
    return { id: this.hitKey(hit), point: hit.point.toArray(), normal: n ? n.toArray() : null };
  }

  /**
   * Draw what this.vis says: each batch's index buffer and the solid / see-through groups, the same for its edges.
   * Call after changing this.vis. The highlight drops elements that are no longer shown solid.
   */
  applyVisibility(render = true) {
    if (render) this.lampData = null;   // MW.1767: a hidden fitting gives no light (a door moving in Walk passes false)
    this.lampPool?.dirty();
    const stale = [];
    for (const m of this._meshes) {
      const r = batchIndex(m.userData.batch, this.vis);
      const geo = m.geometry;
      if (geo.index.array !== r.index) {   // the tree is of the old index: dropped, and asked for again below (all shown again = the one kept)
        geo.setIndex(new THREE.BufferAttribute(r.index, 1));
        geo.boundsTree = null; m.raycast = THREE.Mesh.prototype.raycast; m.userData.treeWant = null;
        if (r.index === m.userData.batch.indices && m.userData.fullTree) { geo.boundsTree = m.userData.fullTree; m.raycast = this._bvh.acceleratedRaycast; }
        else if (this._bvh) stale.push(m);
      }
      geo.clearGroups();
      geo.addGroup(0, r.nSolid * 3, 0);
      if (r.nGhost) geo.addGroup(r.nSolid * 3, r.nGhost * 3, 1);
      m.userData.triIds = r.triIds;
      m.userData.nSolid = r.nSolid;
    }
    for (const l of [...this.edges, ...(this.markerLines || [])]) {
      const r = edgeIndex(l.userData.edges, this.vis);
      const geo = l.geometry;
      geo.setIndex(new THREE.BufferAttribute(r.index, 1));
      geo.clearGroups();
      geo.addGroup(0, r.nSolid * 2, 0);
      if (r.nGhost) geo.addGroup(r.nSolid * 2, r.nGhost * 2, 1);
    }
    this.refreshCopies();
    if (stale.length) setTimeout(() => { for (const m of stale) this.treeFor(m); }, 0);
    if (this.selection.size) this.select([...this.selection].filter((k) => this.vis.state(k) === SOLID));
    else if (render) this.render();
  }

  /**
   * Color by property: each listed element painted in its color (a per-vertex color attribute on its batch); the rest
   * keep their own. Both materials (solid, see-through) use vertex colors while it is on. null = back to the file's colors.
   */
  setColors(map) {
    this.baseColors = map && map.size ? map : null;   // MW.876: the colors Color by property asked for; the 3D view's filter colors go over them
    const fc = this.filterColors;
    this.colorMap = fc && fc.size ? new Map([...(this.baseColors || []), ...fc]) : this.baseColors;
    if (this.serviceColors) this.colorMap = new Map([...(fc || []), ...this.serviceColors]);   // MW.1704: the Services view: Color by waits, filter colors do not reach services
    map = this.colorMap;
    if (map) this.flatten();
    const c = new THREE.Color();
    for (const m of this._meshes) {
      const b = m.userData.batch, geo = m.geometry, mats = m.material;
      if (!this.colorMap) {
        if (geo.getAttribute('color')) geo.deleteAttribute('color');
        for (const mat of mats) { mat.vertexColors = false; mat.color.copy(m.userData.color); mat.needsUpdate = true; }
        continue;
      }
      const arr = new Float32Array(b.positions.length);
      const own = m.userData.color;
      for (let i = 0; i < arr.length; i += 3) { arr[i] = own.r; arr[i + 1] = own.g; arr[i + 2] = own.b; }
      const E = b.elems;
      for (let r = 0; r < E.ids.length; r++) {
        const hex = this.colorMap.get(E.ids[r]);
        if (!hex) continue;
        c.set(hex);
        for (let v = E.v0[r] * 3, end = (E.v0[r] + E.vn[r]) * 3; v < end; v += 3) { arr[v] = c.r; arr[v + 1] = c.g; arr[v + 2] = c.b; }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      for (const mat of mats) { mat.vertexColors = true; mat.color.setRGB(1, 1, 1); mat.needsUpdate = true; }
    }
    this.render();
  }

  /** MW.1704: the Services view's colors (Map key → '#rrggbb'), or null. Painted over everything; Color by and the filters return when it ends. */
  setServiceColors(map) {
    if (!map && !this.serviceColors) return;
    this.serviceColors = map && map.size ? map : null;
    this.setColors(this.baseColors);
  }

  /** MW.876: the 3D view's filter colors (Map key → '#rrggbb' | null) and Hidden keys; painted over Color by property. */
  setFilters(colors, hiddenKeys) {
    const had = this.filterColors && this.filterColors.size;
    this.filterColors = colors && colors.size ? colors : null;
    if (had || this.filterColors) this.setColors(this.baseColors);
    if (this.vis.setFiltered(hiddenKeys || [])) this.applyVisibility();
  }

  /** Keys of every element drawn solid right now (visible storeys; spaces only while they are shown). */
  shownKeys() {
    const out = new Set();
    for (const m of this._meshes) {
      if (!this.isShown(m)) continue;
      for (const k of m.userData.batch.elems.ids) if (this.vis.state(k) === SOLID) out.add(k);
    }
    for (const c of this._copies) if (this.isShown(c)) for (let i = 0; i < c.count; i++) out.add(c.userData.keys[i]);
    return out;
  }

  /**
   * What Measure gets under the pointer (world space, metres): the element, the snapped point — a corner of the element
   * within 10 px, else a point on one of its feature edges within 8 px, else the point on the face — and the flat face
   * the pointer is on (its area and triangles, for Face area). Skips see-through elements and what a section cuts away.
   * `later`: for a moving pointer. The first time on a large element the answer is only the point on the face, and `later()` is
   * called when its corners, edges and faces are here (made in a Worker, PERF.81). Without it the whole answer comes at once.
   */
  measureAt(clientX, clientY, later = null) {
    this.flatten();
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const h = ray.intersectObjects(this._meshes.filter((m) => this.isShown(m) && !m.userData.marker), false).find((x) => x.faceIndex < x.object.userData.nSolid && this.keeps(x.point));
    // a point cloud's drawn point (0.5 SG.1, this.cloudSnap = pointcloud-three.js pick) wins over a face, unless the
    // model is in front of it; a model corner or edge in reach still wins over the cloud
    const cp = this.cloudSnap?.(clientX, clientY) || null;
    if (cp && (!h || cp.dist <= h.distance + 0.02)) {
      const r = h ? this.measureAt0(h, clientX, clientY, later) : null;
      if (r && r.snap !== 'face') return r;
      return { key: r?.key ?? null, point: cp.point, snap: 'cloud', face: r?.face ?? null };
    }
    if (!h) return null;
    return this.measureAt0(h, clientX, clientY, later);
  }
  /** MW.1733: every triangle of element `key` as it is drawn (world, nine numbers each), for Measure's volume and radius. */
  elementSoup(key) {
    this.flatten();
    const out = [], v = new THREE.Vector3();
    for (const m of this._meshes) {
      const b = m.userData.batch;
      if (!b || m.userData.marker || m.userData.dead) continue;
      const run = runOf(b, key);
      if (run < 0) continue;
      m.updateWorldMatrix(true, false);
      const P = b.positions, I = b.indices;
      for (let i = b.elems.t0[run] * 3, end = (b.elems.t0[run] + b.elems.tn[run]) * 3; i < end; i++) { v.fromArray(P, I[i] * 3).applyMatrix4(m.matrixWorld); out.push(v.x, v.y, v.z); }
    }
    return out;
  }
  /** An element's corners and feature edges as placed (measure-tables.js placedEdges), kept with its batch: an edit makes a new batch. */
  keepEdges(tb, run, ck, { edges, points: xyz }) {
    const points = [];
    for (let i = 0; i < xyz.length; i += 3) points.push([xyz[i], xyz[i + 1], xyz[i + 2]]);
    if (tb.edges.size > 64) tb.edges.clear();
    tb.edges.set(run, { ck, edges, points });
  }
  measureAt0(h, clientX, clientY, later = null) {
    const m = h.object, b = m.userData.batch, key = m.userData.triIds[h.faceIndex];
    const run = runOf(b, key);
    if (run < 0) return null;
    // the original triangle (the drawn index buffer is reordered by hide / isolate)
    const cur = m.geometry.index.array, f = h.faceIndex * 3, I = b.indices, P = b.positions, t0 = b.elems.t0[run], tn = b.elems.tn[run];
    // PERF.81: the scan over the element's triangles ran on every move; a table of its triangles (first match wins, as the scan did) is built once per element
    this._triOf ||= new WeakMap();
    let tb = this._triOf.get(b);
    if (!tb || tb.I !== I || tb.P !== P) { tb = { I, P, runs: new Map(), edges: new Map(), faces: new Map() }; this._triOf.set(b, tb); }
    const M = m.matrixWorld;
    // the element's corners and feature edges, kept for where it is placed now
    const ck = key + '|' + M.elements.join(',');
    const placed = tb.edges.get(run)?.ck === ck;
    if (later && tn >= LARGE && !(placed && tb.runs.has(run))) {
      this._tables ||= new TableWorker();
      const take = (got) => {
        if (b.indices !== I || b.positions !== P) return;
        if (got.lookup) { tb.runs.set(run, got.lookup); adjacency(b, run, got.faces); }
        this.keepEdges(tb, run, ck, got);
      };
      if (this._tables.ask({ positions: P, indices: I, t0, tn, matrix: M.elements, edgesOnly: tb.runs.has(run) }, take, later)) return { key, point: h.point.toArray(), snap: 'face', face: null };
    }
    if (!tb.runs.has(run)) tb.runs.set(run, lookupTable(I, t0, tn));
    if (!placed) this.keepEdges(tb, run, ck, placedEdges(P, I, t0, tn, M.elements));
    const tri = triangleAt(tb.runs.get(run), I, t0, cur[f], cur[f + 1], cur[f + 2]), fe = tb.edges.get(run);
    const s = snapTo(fe.points, fe.edges, [clientX, clientY], (p) => { const q = this.project(p); return q ? [q.x, q.y] : null; });
    let face = null;
    if (tri >= 0) {
      // PERF.81: the flat face under the pointer, in world space, kept per element placement and triangle (the pointer stays on one face for many moves)
      const fk = ck + '#' + tri;
      face = tb.faces.get(fk);
      if (!face) {
        const reg = faceRegion(b, run, tri);
        face = { area: reg.area * Math.abs(M.determinant()) ** (2 / 3), normal: reg.normal, tris: placedTriangles(P, I, reg.tris, M.elements) };
        if (tb.faces.size > 64) tb.faces.clear();
        tb.faces.set(fk, face);
      }
      face = { ...face };   // a fresh object each time, as before; the triangle list is shared and only read
    }
    return { key, point: s ? s.point : h.point.toArray(), snap: s ? s.kind : 'face', face };
  }

  /**
   * Walk mode (0.4 B18). Start at a point on a floor (world), facing `dir` (horizontal). Eye `height` above the floor;
   * gravity drops you onto the floor below (and up steps of `step`); collision stops you `radius` short of what is ahead,
   * sliding along it. Only what is drawn solid counts (hidden, see-through and cut-away parts are walked through).
   * opts: { height 1.6, speed 1.4 m/s (×3 with Shift), gravity true, collide true }. Keys: W A S D or arrows, Shift runs,
   * Q / E or PageUp / PageDown up and down while gravity is off. A drag looks round. The wheel walks or zooms (walkWheel).
   */
  startWalk(point, opts = {}) {
    this.flatten();
    const o = { height: 1.6, speed: 1.4, gravity: true, collide: true, doors: true, radius: 0.25, step: 0.4, ...opts };
    const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
    const yaw = Math.atan2(-d.x, -d.z);
    const fov = this.walk ? this.walkFrom.fov : this.camera.fov;   // the normal field of view, which Walk's wheel zoom may change
    this.walk = { o, pos: new THREE.Vector3(point[0], point[1] + o.height, point[2]), yaw, pitch: 0, vy: 0, keys: new Set(), last: 0, roll: 0 };
    this.controls.enabled = false;
    this.walkFrom = { p: this.camera.position.clone(), t: this.controls.target.clone(), near: this.camera.near, fov };
    this.camera.near = 0.05; this.camera.updateProjectionMatrix();
    this.settle();
    this.setWalkDoors(this.walkDoorList?.() || []);
    this.drive?.walkStart();   // MW.1600 (walk-drive.js)
    this.applyWalk();
    if (!this._walkKeys) {
      const k = (e, on) => {
        if (!this.walk || e.target.closest?.('input, textarea, select')) return;   // i18n-ignore: a CSS selector
        const key = e.key.toLowerCase();
        if (key === 'f' && on && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (this.walkGameUse?.()) { /* MW.1684: a game's thing in front */ } else if (this.drive?.pressF()) this.applyWalk(); else if (!this.pushDoor()) this.useInFront(); this.walkLoop(); return; }   // MW.70: open the door in front; MW.1600: in or out of a vehicle first
        if (key === 'l' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (on && !e.repeat) this.setFlashlight(!this.flashOn); return; }   // MW.1767: the flashlight
        if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown', 'shift'].includes(key)) {
          if (on) this.walk.keys.add(key); else this.walk.keys.delete(key);
          if (key !== 'shift') e.preventDefault();
          this.walkLoop();
        }
      };
      this._walkKeys = { down: (e) => k(e, true), up: (e) => k(e, false), blur: () => this.walk?.keys.clear() };
      window.addEventListener('keydown', this._walkKeys.down, true);
      window.addEventListener('keyup', this._walkKeys.up, true);
      window.addEventListener('blur', this._walkKeys.blur);
    }
  }
  // ---- MW.70: doors that open as you walk up to them (maths in walk-doors.js). The model, the file and undo are not touched: an opening door is
  // drawn as a moving copy of its triangles (the original is left out through vis.proxied) and put back, exactly, when it shuts or Walk stops.
  /** Give Walk the doors read from the file (walk-doors.js readDoors): each is measured from its own triangles. */
  setWalkDoors(found) {
    this.clearWalkDoors();
    const M = this.measureDoors(found);
    if (M) this.walkDoors = { ...M, proxies: new Map(), manual: new Set() };
  }
  // ---- MW.1599: the walker's hand at a door (maths in walk-hands.js); the others see it on the walker's figure, the walker as an own arm.
  /** Where the hand goes on `door` now, from its handle hardware when its mesh has one. */
  walkHandlePoint(door, side, along) {
    const W = this.walkDoors, p = W.proxies.get(door.key), motion = p?.motion || motionOf(door);
    const cache = door.hw || (door.hw = {});
    if (!(side in cache)) {
      const v = new THREE.Vector3(), flat = [];
      for (const { m, r } of W.runs.get(door.key) || []) {
        const E = m.userData.batch.elems, P = m.userData.batch.positions;
        for (let i = E.v0[r], end = E.v0[r] + E.vn[r]; i < end; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m.matrixWorld); flat.push(v.x, v.y, v.z); }
      }
      cache[side] = handleOnMesh(door, flat, side);
    }
    return handlePoint(door, motion, side, along, p ? p.open : 0, cache[side]);
  }
  /** A door just told to open (F, a click) or a locked one tried: the hand goes to its handle. */
  walkUse(door, locked) {
    const w = this.walk;
    if (!w) return;
    useDoor(this.walkHand || (this.walkHand = createHand()), door, w.pos.x, w.pos.z, locked);
    this.walkLoop();
  }
  /** One frame of the hand, and a door that opens by itself within arm's reach takes it. → true while the arm is out. */
  stepWalkHand(dt) {
    const W = this.walkDoors, w = this.walk;
    if (!W || !w) return false;
    const h = this.walkHand || (this.walkHand = createHand());
    for (const d of W.doors) {
      if (!d.s?.p && !d.s?.want) { h.done.delete(d.key); continue; }
      if (h.st || h.done.has(d.key) || d.locked || !d.s.want || d.s.p >= 1) continue;
      const p = this.walkHandlePoint(d, Math.sign((w.pos.x - d.cx) * d.uz - (w.pos.z - d.cz) * d.ux) || 1, (w.pos.x - d.cx) * d.ux + (w.pos.z - d.cz) * d.uz);
      if (Math.hypot(p[0] - w.pos.x, p[2] - w.pos.z) <= REACH_NEAR && Math.abs(p[1] - (w.pos.y - w.o.height)) < 2) useDoor(h, d, w.pos.x, w.pos.z, false);
    }
    return stepHand(h, dt, h.key === null ? null : W.doors.find((d) => d.key === h.key), w.pos.x, w.pos.z);
  }
  /** What the hand is doing now: { key, point, st: reach | hold | tried, w } or null. */
  walkHandUse() {
    const h = this.walkHand, W = this.walkDoors;
    const d = h?.st && W ? W.doors.find((x) => x.key === h.key) : null;
    return d ? { key: h.key, point: this.walkHandlePoint(d, h.side, h.along), st: h.st === 'back' ? (h.locked ? 'tried' : 'hold') : h.st, w: h.w } : null;
  }
  /** The walker's own arm, in from the lower edge of the view (Walk's "Show my hand at doors"). */
  drawOwnHand() {
    const use = this.walk && this.walk.o.hand !== false ? this.walkHandUse() : null;
    if (!use) { if (this.ownArm) { dropArm(this.ownArm); this.ownArm = null; } return; }
    if (!this.ownArm) this.ownArm = makeArm(0xc9a48a, true);
    if (!this.ownArm.group.parent) this.scene.add(this.ownArm.group);
    this.camera.updateMatrixWorld(true);
    this.ownHandAt = placeOwnArm(this.ownArm, this.camera, use.point, use.w);
  }
  /** The doors measured from the view's own triangles → { doors, runs: key → [{ m (batch mesh), r (its run) }] }, or null. */
  measureDoors(found) {
    if (!found.length) return null;
    const by = new Map(found.map((d) => [d.key, d]));
    const pts = new Map(), runs = new Map();
    const v = new THREE.Vector3();
    for (const m of this._meshes) {
      const b = m.userData.batch, E = b.elems, P = b.positions;
      m.updateMatrixWorld(true);
      for (let r = 0; r < E.ids.length; r++) {
        const key = E.ids[r];
        if (!by.has(key)) continue;
        if (!runs.has(key)) { runs.set(key, []); pts.set(key, { xz: [], y0: Infinity, y1: -Infinity }); }
        runs.get(key).push({ m, r });
        const q = pts.get(key);
        for (let i = E.v0[r], end = E.v0[r] + E.vn[r]; i < end; i++) {
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m.matrixWorld);
          q.xz.push(v.x, v.z); if (v.y < q.y0) q.y0 = v.y; if (v.y > q.y1) q.y1 = v.y;
        }
      }
    }
    const doors = [];
    for (const [key, q] of pts) { const d = buildDoor(by.get(key), footprint(q.xz), q.y0, q.y1); if (d) doors.push(d); }
    return { doors, runs };
  }
  /** `fn` run with the view's meshes holding every door as the file has it, less the `away` ones (a picture draws those itself); then as before. */
  withDoors(away, fn) {
    const was = this.vis.proxied;
    const put = (set) => { if (!set.size && !this.vis.proxied.size) return; this.vis.proxied = set; this.vis.version++; this.applyVisibility(false); };
    put(new Set(away));
    const unveil = this.drive?.veil();   // MW.1600: a picture or a saved walk shows vehicles where the file has them
    try { return fn(); } finally { unveil?.(); put(was); }
  }
  clearWalkDoors() {
    const W = this.walkDoors;
    if (!W) return;
    for (const p of W.proxies.values()) this.dropProxy(p);
    const keys = [...W.proxies.keys()];   // MW.1600: only the doors come back; a vehicle's stand-in keeps its element out
    W.proxies.clear();
    this.walkDoors = null;
    if (keys.length) { for (const k of keys) this.vis.proxied.delete(k); this.vis.version++; this.applyVisibility(false); }
  }
  dropProxy(p) {
    for (const g of p.groups) { g.group.removeFromParent(); g.mesh.geometry.dispose(); g.mesh.material.dispose(); }
  }
  makeProxy(door) {
    const W = this.walkDoors, motion = doorMotion(door, door.s?.side), two = motion.kind === 'double';
    const tris = [[], []], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let base = null;
    for (const { m, r } of W.runs.get(door.key)) {
      const b = m.userData.batch, E = b.elems, P = b.positions, I = b.indices;
      base = base || m.material[0];
      for (let t = E.t0[r], end = E.t0[r] + E.tn[r]; t < end; t++) {
        let cu = 0;
        for (let k = 0; k < 3; k++) { const i = I[t * 3 + k]; v[k].set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m.matrixWorld); cu += ((v[k].x - door.cx) * door.ux + (v[k].z - door.cz) * door.uz) / 3; }
        const to = tris[two ? leafIndex(door, door.cx + door.ux * cu, door.cz + door.uz * cu) : 0];
        for (let k = 0; k < 3; k++) to.push(v[k].x, v[k].y, v[k].z);
      }
    }
    const groups = [];
    for (let j = 0; j < (two ? 2 : 1); j++) {
      if (!tris[j].length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris[j]), 3));
      geo.computeVertexNormals();
      const mat = base.clone();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.nSolid = tris[j].length / 9;
      mesh.userData.walkDoor = door.key;
      const group = new THREE.Group();
      group.add(mesh);
      this.scene.add(group);
      groups.push({ group, mesh, leaf: two ? j : 0, base: { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite } });
    }
    return { door, groups, meshes: groups.map((g) => g.mesh), open: 0, motion };
  }
  /** One frame of every door. eye / forward default to the walker's. → true while a door still moves or waits to shut. */
  stepWalkDoors(dt, eye = null, auto = null) {
    const W = this.walkDoors;
    if (!W || !W.doors.length) return false;
    const w = this.walk;
    const e = eye || { x: w.pos.x, y: w.pos.y, z: w.pos.z, fx: this.walkForward(false).x, fz: this.walkForward(false).z };
    const opens = doorState(W.doors, e, dt, { auto: auto === null ? w?.o.doors !== false : auto, manual: W.manual, others: this.walkOthers });   // MW.1684: game characters
    let changed = false, busy = false;
    W.doors.forEach((d, i) => {
      const open = opens[i];
      let p = W.proxies.get(d.key);
      if (open > 0 && !p) { p = this.makeProxy(d); W.proxies.set(d.key, p); this.vis.proxied.add(d.key); changed = true; }
      else if (open === 0 && p) { this.dropProxy(p); W.proxies.delete(d.key); this.vis.proxied.delete(d.key); changed = true; p = null; }
      if (d.s && (d.s.p > 0 && d.s.p < 1 || (d.s.want && d.s.away > 0) || (!d.s.want && d.s.p > 0))) busy = true;
      if (!p) return;
      p.open = open;
      const M = p.motion;
      for (const g of p.groups) {
        if (M.kind === 'swing' || M.kind === 'double') { const L = M.leaves[g.leaf]; g.group.position.set(L.hx, 0, L.hz); g.mesh.position.set(-L.hx, 0, -L.hz); g.group.rotation.y = L.angle * open; }
        else if (M.kind === 'slide') g.group.position.set(M.slide.dx * open, 0, M.slide.dz * open);
        else { g.mesh.material.transparent = true; g.mesh.material.depthWrite = false; g.mesh.material.opacity = g.base.opacity * (1 - 0.85 * open); }
        g.group.updateMatrixWorld(true);
      }
    });
    if (changed) { this.vis.version++; this.applyVisibility(false); }
    return busy || changed;
  }
  /** A saved walk playing back: the doors open and shut for the eye it passes (pos, dir in view coordinates), the same as when it was walked. */
  playDoorsAt(pos, dir, dt) {
    if (!this.walkDoors) this.setWalkDoors(this.walkDoorList?.() || []);
    if (this.walkDoors) this.stepWalkDoors(Math.min(0.1, dt), { x: pos[0], y: pos[1], z: pos[2], fx: dir[0], fz: dir[2] }, true);
  }
  /** F: open the unlocked door in front of the eye (within 1.5 m); a locked one says so. */
  pushDoor() {
    const W = this.walkDoors, w = this.walk;
    if (!W || !w) return;
    const f = this.walkForward(false);
    let best = null, bd = 1.5;
    for (const d of W.doors) {
      if (d.y0 - 0.6 > w.pos.y || d.y1 + 1.2 < w.pos.y) continue;
      const dx = d.cx - w.pos.x, dz = d.cz - w.pos.z, l = Math.hypot(dx, dz) || 1;
      const dist = this.doorDist(d, w.pos.x, w.pos.z);
      if (dist < bd && (dx * f.x + dz * f.z) / l > 0.34) { best = d; bd = dist; }
    }
    if (!best) return false;
    if (best.locked) { this.onWalkNote?.('locked'); this.walkUse(best, true); return true; }
    W.manual.add(best.key);
    this.walkUse(best, false);
    return true;
  }
  doorDist(d, x, z) { const h = d.len / 2, t = Math.max(-h, Math.min(h, (x - d.cx) * d.ux + (z - d.cz) * d.uz)); return Math.hypot(x - d.cx - d.ux * t, z - d.cz - d.uz * t); }
  /** A click while walking: the door under it (within 1.5 m) opens, or says it is locked. */
  clickDoor(key) {
    const W = this.walkDoors, w = this.walk;
    const d = key !== null && W ? W.doors.find((x) => x.key === key) : null;
    if (!d || !w || this.doorDist(d, w.pos.x, w.pos.z) > 1.5) return false;
    if (d.locked) { this.onWalkNote?.('locked'); this.walkUse(d, true); return true; }
    W.manual.add(d.key);
    this.walkUse(d, false);
    this.walkLoop();
    return true;
  }
  /** A walk key held by an on-screen button (touch): 'w' 'a' 's' 'd' 'q' 'e', on = pressed. */
  walkKey(key, on) {
    if (!this.walk) return;
    if (on) this.walk.keys.add(key); else this.walk.keys.delete(key);
    this.walkLoop();
  }
  stopWalk() {
    if (!this.walk) return;
    const f = this.walkForward(true);
    this.controls.target.copy(this.walk.pos).addScaledVector(f, 3);
    this.walkHand = null;
    if (this.ownArm) { dropArm(this.ownArm); this.ownArm = null; }
    this.drive?.walkEnd();   // MW.1600: a moved vehicle stays until the person says what to do with it
    this.camera.near = this.walkFrom?.near || this.camera.near;
    this.camera.fov = this.walkFrom?.fov || this.camera.fov;
    this.camera.updateProjectionMatrix();
    this.clearWalkDoors();
    this.walk = null;
    clearTimeout(this._walkRest); this.walkMoving = false; this._walkAt = undefined;
    if (this.flashOn) { this.flashOn = false; this.onAtmosChange?.(); }   // MW.1767: the flashlight goes off with the walk
    this.controls.enabled = true;
    this.controls.update();
    this.render();
  }
  walkForward(withPitch = false) {
    const w = this.walk;
    const c = withPitch ? Math.cos(w.pitch) : 1;
    return new THREE.Vector3(-Math.sin(w.yaw) * c, withPitch ? Math.sin(w.pitch) : 0, -Math.cos(w.yaw) * c).normalize();
  }
  walkLook(dx, dy) {
    const w = this.walk;
    if (this.drive?.driving) this.drive.look(dx); else w.yaw -= dx * 0.004;
    w.pitch = Math.max(-1.45, Math.min(1.45, w.pitch - dy * 0.004));
    this.applyWalk();
  }
  applyWalk() {
    const w = this.walk;
    this.camera.position.copy(w.pos);
    this.camera.lookAt(w.pos.clone().add(this.walkForward(true)));
    this.controls.target.copy(w.pos).addScaledVector(this.walkForward(true), 3);   // MW.1599: what Follow and the others see you look at
    this.drawOwnHand();
    this.drive?.hint();
    this.markWalkMoving();
    this.render();
  }
  /** The first solid surface a ray meets (what is drawn solid and kept by a section), or null. */
  walkRay(from, dir, far) {
    const ray = new THREE.Raycaster(from, dir, 0, far);
    const list = this._meshes.filter((m) => this.isShown(m) && !m.userData.space && !m.userData.marker);
    if (this.walkDoors) for (const p of this.walkDoors.proxies.values()) if (p.open <= PASS) list.push(...p.meshes);   // MW.70: a door more than 80% open does not stop you
    if (this.drive) list.push(...this.drive.solids());   // MW.1600: a parked vehicle is as solid where it stands now
    const h = ray.intersectObjects(list, false).find((x) => x.faceIndex < x.object.userData.nSolid && this.keeps(x.point));
    return h || null;
  }
  /** Gravity: the floor under the eye (looking down from just above the knees, so a step up is found too). */
  floorUnder(pos) {
    const o = this.walk.o;
    const from = new THREE.Vector3(pos.x, pos.y - o.height + o.step + 0.01, pos.z);
    const h = this.walkRay(from, new THREE.Vector3(0, -1, 0), 200);
    return h ? h.point.y : null;
  }
  /** Put the eye at its height over the floor at once (start, or gravity turned on). No floor: stay. */
  settle() {
    const w = this.walk;
    if (!w.o.gravity) return;
    const fy = this.floorUnder(w.pos);
    if (fy !== null) { w.pos.y = fy + w.o.height; w.vy = 0; }
  }
  walkLoop() {
    if (this._walkRaf || !this.walk) return;
    const tick = (time) => {
      this._walkRaf = 0;
      const w = this.walk;
      if (!w) return;
      const dt = Math.min(0.05, w.last ? (time - w.last) / 1000 : 0.016);
      w.last = time;
      const driving = !!this.drive?.driving;
      const animating = this.stepWalkDoors(dt, null, driving ? false : null);   // MW.1600: doors do not open for a vehicle
      const stepped = driving ? this.drive.frame(dt) : this.walkStep(dt);
      const moving = this.stepWalkHand(dt) || stepped || animating;
      this.applyWalk();
      if (moving) this._walkRaf = requestAnimationFrame(tick); else w.last = 0;
    };
    this._walkRaf = requestAnimationFrame(tick);
  }
  /** Move the eye by `v` (changed in place); with collision it stops short of a wall or slides along it. → false = stopped dead. */
  walkMove(v) {
    const w = this.walk, o = w.o;
    if (o.collide) {
      // look ahead at knee and eye height; stop short of a wall, slide along it
      for (const hgt of [o.step + 0.05, o.height - 0.1]) {
        const from = new THREE.Vector3(w.pos.x, w.pos.y - o.height + hgt, w.pos.z), len = v.length();
        if (!len) break;
        const h = this.walkRay(from, v.clone().normalize(), len + o.radius);
        if (h) {
          const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : v.clone().normalize().negate();
          n.y = 0;
          if (n.lengthSq() < 1e-6) { v.set(0, 0, 0); break; }
          n.normalize();
          v.sub(n.multiplyScalar(v.dot(n)));   // keep only the part along the wall
          const again = this.walkRay(from, v.lengthSq() ? v.clone().normalize() : v, v.length() + o.radius);
          if (again) v.set(0, 0, 0);
        }
      }
    }
    w.pos.add(v);
    return v.lengthSq() > 1e-12;
  }
  /**
   * GH.3: the wheel while walking. 'move' walks forward (wheel away from you) or back, through walkMove and gravity as the
   * keys do, Shift ×3; 'zoom' narrows or widens the field of view, which stopWalk puts back. With reduced motion the
   * distance is walked at once, in small steps, with no glide. Direction and speed follow the input profile's wheel.
   */
  walkWheel(e) {
    const w = this.walk;
    if (!w) return;
    e.preventDefault();   // the page does not scroll, and a pinch does not zoom the page
    const px = wheelPixels(e), speed = this.controls.zoomSpeed;
    if (!px || (this.drive?.driving && wheelMode() !== 'zoom')) return;
    if (wheelMode() === 'zoom') {
      this.camera.fov = zoomedFov(this.camera.fov, px, speed);
      this.camera.updateProjectionMatrix();
      this.markWalkMoving();
      this.render();
      return;
    }
    w.roll = addRoll(w.roll, rollFor(px, speed) * (e.shiftKey ? 3 : 1));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const f = this.walkForward(false);
      while (w.roll) {
        const d = rollTake(w.roll, 0.02);
        w.roll -= d;
        if (!this.walkMove(f.clone().multiplyScalar(d))) w.roll = 0;
        if (w.o.gravity) { const fy = this.floorUnder(w.pos); if (fy !== null && w.pos.y < fy + w.o.height) { w.pos.y = fy + w.o.height; w.vy = 0; } }   // a step up
      }
      this.applyWalk();
    }
    this.walkLoop();   // the glide, and any fall or door after it
  }
  /** One frame of walking. → true while anything still moves (a key is down, the wheel's distance is left, or falling). */
  walkStep(dt) {
    const w = this.walk, o = w.o, K = w.keys;
    const f = this.walkForward(false), r = new THREE.Vector3(-f.z, 0, f.x);
    const v = new THREE.Vector3();
    if (K.has('w') || K.has('arrowup')) v.add(f);
    if (K.has('s') || K.has('arrowdown')) v.sub(f);
    if (K.has('d') || K.has('arrowright')) v.add(r);
    if (K.has('a') || K.has('arrowleft')) v.sub(r);
    if (v.lengthSq() > 0) v.normalize().multiplyScalar(o.speed * (K.has('shift') ? 3 : 1) * dt);
    const roll = w.roll ? rollTake(w.roll, dt) : 0;   // GH.3: what the wheel asked for, walked like the keys
    if (roll) { w.roll -= roll; v.addScaledVector(f, roll); }
    let moved = false;
    if (this.walkHeld?.()) { v.set(0, 0, 0); w.roll = 0; }   // MW.1684: a game holds the walker still
    if (v.lengthSq() > 0) {
      if (!this.walkMove(v)) w.roll = 0;   // a wall straight ahead: the rest of the wheel's distance is dropped
      moved = true;
    }
    if (o.gravity) {
      const fy = this.floorUnder(w.pos);
      if (fy !== null) {
        const want = fy + o.height;
        if (w.pos.y < want) { w.pos.y = want; w.vy = 0; }   // a step up
        else if (w.pos.y > want + 1e-3) { w.vy -= 9.81 * dt; w.pos.y = Math.max(want, w.pos.y + w.vy * dt); if (w.pos.y === want) w.vy = 0; moved = true; }
      }
    } else {
      if (K.has('q') || K.has('pagedown')) { w.pos.y -= o.speed * dt; moved = true; }
      if (K.has('e') || K.has('pageup')) { w.pos.y += o.speed * dt; moved = true; }
    }
    return moved || K.size > 0;
  }

  /** Page coordinates of a world point, or null behind the camera. */
  project(p) {
    this.camera.updateMatrixWorld();
    const v = new THREE.Vector3(p[0], p[1], p[2]).project(this.camera);
    if (v.z > 1) return null;
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  /** Measure's drawing: lines (start, end), corner dots, face highlights, a hover marker. Drawn over the model. */
  setMeasureOverlay(o) {
    if (this.measureGroup) { this.measureGroup.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); this.measureGroup.removeFromParent(); this.measureGroup = null; }
    if (!o) { this.render(); return; }
    const g = new THREE.Group();
    const col = this.colors.pick;
    if (o.faces?.length) {
      for (const f of o.faces) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(f, 3));
        const mm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        mm.renderOrder = 30; g.add(mm);
      }
    }
    if (o.lines?.length) {
      const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(o.lines.flat().map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: col, depthTest: false }));
      ls.renderOrder = 31; g.add(ls);
    }
    // MW.1702: the picked measurement: a thick line (a thin rod whose width follows the camera) and a larger dot
    for (const [a, b] of o.strong || []) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
      if (len < 1e-6) continue;
      const mid = A.clone().add(B).multiplyScalar(0.5), r = Math.max(this.camera.position.distanceTo(mid) * 0.004, 0.004);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
      rod.position.copy(mid); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len)); rod.renderOrder = 31; g.add(rod);
    }
    if (o.marks?.length) {
      const big = new THREE.Points(new THREE.BufferGeometry().setFromPoints(o.marks.map((p) => new THREE.Vector3(...p))), new THREE.PointsMaterial({ color: col, size: 16, sizeAttenuation: false, depthTest: false }));
      big.renderOrder = 33; g.add(big);
    }
    const dots = [...(o.points || []), ...(o.hover ? [o.hover.point] : [])];
    if (dots.length) {
      const pts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(dots.map((p) => new THREE.Vector3(...p))), new THREE.PointsMaterial({ color: col, size: 8, sizeAttenuation: false, depthTest: false }));
      pts.renderOrder = 32; g.add(pts);
    }
    this.measureGroup = g;
    this.scene.add(g);
    this.render();
  }

  /**
   * Named overlays other tools keep in the scene (0.10 bk-tools-b-10: the work plane, reference planes, model lines), in world
   * points. o = { lines: [[a, b] …], dashed: [[a, b] …], faces: [Float32Array of world triangles …], color: '#rrggbb',
   * opacity (of the faces), onTop (drawn over the model) } or null to remove it. They are not part of a model: a reload keeps them.
   */
  setOverlay(name, o) {
    this.overlays = this.overlays || new Map();
    const old = this.overlays.get(name);
    if (old) { old.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); old.removeFromParent(); this.overlays.delete(name); }
    if (!o) { this.render(); return; }
    const g = new THREE.Group(), col = new THREE.Color(o.color || this.colors.pick), top = !!o.onTop;
    for (const f of o.faces || []) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(f, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o.opacity ?? 0.18, side: THREE.DoubleSide, depthWrite: false, depthTest: !top }));
      m.renderOrder = 20; g.add(m);
    }
    const seg = (list, dashed) => {
      if (!list?.length) return;
      const geo = new THREE.BufferGeometry().setFromPoints(list.flat().map((p) => new THREE.Vector3(...p)));
      const mat = dashed ? new THREE.LineDashedMaterial({ color: col, dashSize: o.dash || 0.25, gapSize: o.gap || 0.15, depthTest: !top }) : new THREE.LineBasicMaterial({ color: col, depthTest: !top });
      const ls = new THREE.LineSegments(geo, mat);
      if (dashed) ls.computeLineDistances();
      ls.renderOrder = 21; g.add(ls);
    };
    seg(o.lines, false); seg(o.dashed, true);
    g.userData.overlay = name; g.userData.counts = { lines: o.lines?.length || 0, dashed: o.dashed?.length || 0, faces: o.faces?.length || 0 };
    this.overlays.set(name, g);
    this.scene.add(g);
    this.render();
  }

  /** Page coordinates of the middle of an element's bounding box (tests: click on an element). null without geometry. */
  screenOf(key) {
    const bb = this.keyBounds([key]);
    if (!bb) return null;
    this.camera.updateMatrixWorld();   // a view set this frame is only applied to the matrices on the next render
    const v = new THREE.Vector3((bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  /** Every element key in the model, shown or not. */
  allKeys() {
    const out = new Set();
    for (const b of [...this.batches, ...(this.markers || [])]) for (const k of b.elems.ids) out.add(k);
    return out;
  }

  /** MW.196: zoom to a place (viewer space, metres) with `radius` m round it, looking the same way as now (a piece of floor has no element of its own). */
  frameAt(point, radius = 2) {
    return this.frameBounds({ min: point.map((v) => v - radius / Math.sqrt(3)), max: point.map((v) => v + radius / Math.sqrt(3)) });
  }

  /** Zoom so these elements fill the view, looking the same way as now. → false when none has geometry. */
  frameKeys(keys) {
    return this.frameBounds(this.keyBounds(keys));
  }

  frameBounds(bb) {
    if (!bb) return false;
    this.onUserMove?.();
    const box = new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max));
    const c = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.25);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.1;
    const d = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camera.position.copy(c).addScaledVector(d, dist);
    this.controls.target.copy(c);
    this.camera.near = Math.max(dist / 1000, 0.01);
    this.camera.far = Math.max(this.camera.far, dist * 20);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.render();
    return true;
  }

  /** MW.1793: the triangles of these elements as drawn (world points, x y z per corner), whether shown or hidden. */
  litTriangles(keys) {
    const lit = keys instanceof Set ? keys : new Set(keys), pos = [], q = new THREE.Vector3();
    for (const L of this.layers.values()) {
      for (const b of L.batches) {
        const E = b.elems, sh = this.shifts.get(b) || [0, 0, 0];
        for (let r = 0; r < E.ids.length; r++) {
          if (!lit.has(E.ids[r])) continue;
          for (let t = E.t0[r] * 3, end = (E.t0[r] + E.tn[r]) * 3; t < end; t++) { const v = b.indices[t] * 3; q.set(b.positions[v] + sh[0], b.positions[v + 1] + sh[1], b.positions[v + 2] + sh[2]).applyMatrix4(L.group.matrix); pos.push(q.x, q.y, q.z); }
        }
      }
      if (L.copies.length) litCopies(L, L.copyBatches, lit, (b) => this.shifts.get(b), pos);
    }
    return new Float32Array(pos);
  }

  /** MW.1793: the camera as it is, for setPose. */
  pose() { const c = this.camera; return { pos: c.position.toArray(), target: this.controls.target.toArray(), near: c.near, far: c.far }; }
  setPose(p) {
    this.camera.position.set(...p.pos); this.controls.target.set(...p.target); this.camera.near = p.near; this.camera.far = p.far;
    this.camera.updateProjectionMatrix(); this.controls.update(); this.render();
  }

  /**
   * MW.1793: move to look at `bb` from the direction the camera looks now, over `ms` (0, or reduced motion: at once). It does not call
   * onUserMove (the caller watches that for the person's own moves). → a stop function for the running move.
   */
  glideTo(bb, ms = 600, minRadius = 2) {
    const box = new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max));
    const c = box.getCenter(new THREE.Vector3()), radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, minRadius);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.1;
    const from = this.pose(), d = this.camera.position.clone().sub(this.controls.target).normalize();
    const to = { pos: c.clone().addScaledVector(d, dist).toArray(), target: c.toArray(), near: Math.max(dist / 1000, 0.01), far: Math.max(from.far, dist * 20) };
    if (!ms || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.setPose(to); return () => {}; }
    let raf = 0;
    const t0 = performance.now(), mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
    const step = (now) => {
      const f = Math.min(1, Math.max(0, (now - t0) / ms)), e = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f);
      this.setPose({ pos: mix(from.pos, to.pos, e), target: mix(from.target, to.target, e), near: to.near, far: to.far });
      raf = f < 1 ? requestAnimationFrame(step) : 0;
    };
    raf = requestAnimationFrame(step);
    return () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  }

  /** Highlight every triangle of the picked elements (a key, a list of keys, or null), across all their batches. */
  select(keys, { also = [] } = {}) {
    if (this.highlight) {
      this.highlight.geometry.dispose();
      this.highlight.material.dispose();
      this.highlight.removeFromParent();
      this.highlight = null;
    }
    const list = keys === null || keys === undefined ? [] : typeof keys === 'number' ? [keys] : [...keys];
    this.selection = new Set(list);
    this.selected = list.length ? list[0] : null;
    if (!list.length) { this.render(); return; }
    const lit = also.length ? new Set([...list, ...also]) : this.selection;   // `also`: highlighted, not picked (a stair's flights)
    const pos = [], q = new THREE.Vector3();
    for (const L of this.layers.values()) {
      const M = L.group.matrix, plain = M.equals(new THREE.Matrix4());
      for (const m of L._meshes) {
        const b = m.userData.batch, E = b.elems, idx = b.indices, p = b.positions, sh = this.shifts.get(b) || [0, 0, 0];   // 0.14 MW.346: drawn where the exploded view puts it
        for (let r = 0; r < E.ids.length; r++) {
          if (!lit.has(E.ids[r])) continue;
          for (let t = E.t0[r] * 3, tEnd = (E.t0[r] + E.tn[r]) * 3; t < tEnd; t++) {
            const v = idx[t] * 3;
            if (plain) pos.push(p[v] + sh[0], p[v + 1] + sh[1], p[v + 2] + sh[2]);
            else { q.set(p[v] + sh[0], p[v + 1] + sh[1], p[v + 2] + sh[2]).applyMatrix4(M); pos.push(q.x, q.y, q.z); }
          }
        }
      }
    }
    for (const L of this.layers.values()) if (L.copies.length) litCopies(L, L.copyBatches, lit, (b) => this.shifts.get(b), pos);
    if (!pos.length) { this.render(); return; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.highlight = new THREE.Mesh(geo, this.clipped(new THREE.MeshBasicMaterial({
      color: this.colors.pick, transparent: true, opacity: 0.7, side: THREE.DoubleSide,
      depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })));
    this.highlight.renderOrder = 10;
    this.scene.add(this.highlight);
    this.render();
  }

  snapshot() {
    this.draw(true);
    return this.canvas.toDataURL('image/png');
  }
}

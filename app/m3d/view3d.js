/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view3d.js — draws a ModelCraft model with three.js, plus a 2D overlay canvas for what the tools
 * show while you work (inference markers, previews, the selection window, tips).
 *
 * The camera is ours (camera.js): its matrices go straight into a bare THREE.Camera, so picking
 * (infer.js) and drawing always agree. One mesh + one edge set per definition, shared by every
 * instance (a THREE.Group with the instance's matrix). Renders on demand.
 *
 *   const v = new View3D(glCanvas, overCanvas, {model, cam, ui});
 *   v.style = {mode: 'shaded'|'hidden'|'wire'|'xray'|'concept', edges, shadows, sun: {…}};  v.invalidate();
 *   v.textures = {material(key) → THREE.Material | null, uv(p, n) → [u, v], tile?(key) → [w, h] metres}   (tile: a mesh's UVs × it, MT.1)   textures in the shaded style (0.5 RC.7 /
 *                RC.11 (b); ModelCraft sets it): key 'mat:<id>' a library material (UVs from uv()), 'img:<id>' an imported
 *                image (UVs from the face's own placement in its paint); without the hook they show their colour
 *   v.decals = (def, path) → [THREE.Object3D]   (0.7 MT.6) the decals on a placement, drawn in the shaded style (ModelCraft sets it)
 *   v.drawExtra = (g, project(p) → [x, y, depth] | null, colours) => …   the app's own marks on the overlay (lamps)
 * `ui()` returns {path, sel, overlay, guidesOn, dimsOn, present} at draw time. present (0.4 M28, presentation view): no axes,
 * guides, guide points, open-group box, inference marks, hover or selection highlight — only the model (and its dimensions);
 * nothing fades outside an open group (0.6 DC.21). 0.7.1: ui().hideRest (only the open group or component is drawn) and
 * ui().showHidden (hidden groups and components drawn faded); ui().softDashed (0.14 MW.237: soft and hidden edges drawn dashed).
 * v.softShadow = Map defId → a copy of the definition to draw instead (the Soften panel's preview; set v.softRev when it changes).
 * Colours come from the page tokens (paper/model themes).
 */
import * as THREE from 'three';
import { add, sub, mul, dot, norm, apply, invert, dist, bboxAdd, IDENT } from './vec.js';
import { faceTris, faceNormal, edgeFaces, smoothNormals, paintHex, isMaterialPaint, isImagePaint, imageId, imageUV, MESH_HOOKS } from './model.js';
import { FL_DEAD, FL_HIDE, FL_SHARP, FL_SEAM } from './mesh.js';
import { sunPosition } from './sun.js';
import { Camera } from './camera.js';
import { dimLayout, dimTextBox, dimText, dimTextSize, sectionLayout } from './infer.js';
import { clipPlanes as boxClipPlanes, boxFaces } from './section-box.js';   // 0.14 MW.317
import { drawSectionBox } from './section-box-tool.js';
import { formatLength } from './units.js';
import { pinLines } from './pinned-sizes.js';   // 0.14 MW.466
import { resolveStyle, tagStyleId, styleById, cutSegments, ribbons } from './section-styles.js';   // 0.14 MW.487
import { viewImage } from './viewimage.js';
import { stereoEyes, StereoPass } from './stereo-view.js';   // 0.13 MW.44
import { floorGridLines } from './view-floor-mc.js';   // 0.13 ORS4.33
import { beamCone, beamRing, beamStrength } from './beams-mc.js';   // 0.14 MW.597

const KIND_COLOR = {
  end: '--layer-green', mid: '--layer-cyan', center: '--layer-blue', edge: '--layer-red', face: '--layer-blue', guide: '--ink-2', guidept: '--ink-2',
  origin: '--layer-ochre', 'axis-x': '--layer-red', 'axis-y': '--layer-green', 'axis-z': '--layer-blue', parallel: '--layer-magenta',
  perp: '--layer-magenta', lock: '--layer-magenta', axis: '--ink-2', plane: '--ink-2', ground: '--ink-2', none: '--ink-2',
};

/** 0.11 PERF.7: meshes with more corners than this are first built in slices of about SLICE_MS of work each. */
const SLICE_CORNERS = 120000, SLICE_MS = 45;

export class View3D {
  constructor(gl, over, { model, cam, ui }) {
    this.gl = gl; this.over = over; this.model = model; this.cam = cam; this.ui = ui;
    this.style = { mode: 'shaded', edges: true, shadows: false, sun: { month: 6, day: 21, hour: 15, lat: 40, lon: -105, tz: -7 } };
    // stencil: filled section cuts (0.4 M7, BimCraft's method); clipping is per material, all sharing this.clip
    this.renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true, stencil: true });
    this.renderer.localClippingEnabled = true;
    this.clip = [];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.tcam = new THREE.Camera();
    this.tcam.matrixAutoUpdate = false;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f96, 1.9);
    this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight, this.sunLight.target);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.extras = new THREE.Group();     // axes, guides, selection fill
    this.scene.add(this.extras);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.28 }));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.cache = new Map();
    this.builtFor = null;
    this.w = 1; this.h = 1;
    this.applyTheme();
    new MutationObserver(() => { this.applyTheme(); this.dropCache(); this.builtFor = null; this.invalidate(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-space'] });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(gl.parentElement);
    this.ro.observe(gl);   // 0.7 MD.5: the UV workspace narrows the canvas beside its UV editor
    this.resize();
  }

  applyTheme() {
    const cs = getComputedStyle(document.documentElement);
    const t = (n, d) => cs.getPropertyValue(n).trim() || d;
    const dark = (document.documentElement.dataset.space || '') === 'model' || (t('--sheet', '#fff').toLowerCase() === '#1d232b');
    this.tok = t;
    this.c = {
      bg: t('--sheet', '#f3f6f8'), ink: t('--ink', '#17202b'), ink2: t('--ink-2', '#34404e'), sel: t('--layer-blue', '#1e48c8'),
      red: t('--layer-red', '#b3122e'), magenta: t('--layer-magenta', '#a3237a'), green: t('--layer-green', '#17703a'), blue: t('--layer-blue', '#1e48c8'), grid: t('--grid', '#d5dde5'),
      front: dark ? '#c9c3b5' : '#f2efe7', back: dark ? '#5d7186' : '#a9bacb',
      cap: dark ? '#8d96a0' : '#4b5866', section: t('--layer-ochre', '#a8641a'),
    };
    this.scene.background = new THREE.Color(this.c.bg);
  }
  color(kind) { return this.tok(KIND_COLOR[kind] || '--ink-2', '#555'); }

  resize() {
    const host = this.gl.parentElement;
    this.w = Math.max(1, this.gl.clientWidth || host.clientWidth); this.h = Math.max(1, this.gl.clientHeight || host.clientHeight);
    this.renderer.setSize(this.w, this.h, false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.over.width = Math.round(this.w * dpr); this.over.height = Math.round(this.h * dpr);
    this.dpr = dpr;
    this.cam.setSize(this.w, this.h);
    this.invalidate();
  }
  /**
   * 0.11 TW.13: a display-only matrix per mesh definition. Every placement of the definition is drawn at its own matrix times M (M in the definition's own
   * space, 16 numbers, column-major), so a joint can move the model's part in the view. Never saved, never in the undo history, never in the model's box or
   * a pick; null clears. Survives a rebuild of the scene. Returns false for an unknown definition or a matrix that is not 16 finite numbers.
   */
  setDisplayMatrix(defId, m) {
    this.displayM = this.displayM || new Map();
    if (m !== null && m !== undefined && !(Array.isArray(m) || ArrayBuffer.isView(m)) || (m && (m.length !== 16 || !Array.from(m).every(Number.isFinite)))) return false;
    if (m == null) this.displayM.delete(defId); else if (this.model.def(defId)) this.displayM.set(defId, Array.from(m)); else return false;
    const D = this.displayM.get(defId);
    for (const g of this.defGroups?.get(defId) || []) g.matrix.fromArray(D ? mmul4(g.userData.base, D) : g.userData.base);
    this._moved = (this._moved || 0) + 1;
    this.root.updateMatrixWorld(true);
    this.invalidate();
    return true;
  }
  /** The display matrix of a definition, or null. */
  displayMatrixOf(defId) { return this.displayM?.get(defId) || null; }
  clearDisplayMatrices() {
    for (const id of [...(this.displayM?.keys() || [])]) this.setDisplayMatrix(id, null);
  }
  invalidate() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
  }

  // ---- building the three.js scene from the model ----
  /** One geometry per definition and placement colour (M8: a painted group fills its faces that have none). */
  geometryOf(def, dflt = null) {
    const pv = this.uvPreview && this.uvPreview.defId === def.id ? this.uvPreview.mode : '';   // 0.7 MD.5: checker / stretch
    const key = def.id + '|' + (dflt || '') + (def.texScale && def.texScale !== 1 ? '|ts' + def.texScale : '') + (pv ? '|uv:' + pv + (this.uvPreview.layer || '') : '') + (def.mesh && def.maps ? '|bk' + (def.maps.set || 'uv') : '');   // MW.633: baked maps need their own UVs
    let g = this.cache.get(key);
    // still right while it is the same definition object and it has not been edited in place since (model.kept)
    // (a modifier stack worked out in the background changes what shows without changing the model: its drawing is then stale)
    if (g && g.def === def && !(def.mesh && def.mods?.length && g.mesh !== def.shown) && (this.model.kept ? this.model.kept(def, g) : g.v === this.model.version)) return g;
    // a mesh (0.7 MD.1/MD.2): the same mesh with the same topology = only points moved (a drag, an undo of one): update in place
    if (g && def.mesh && g.mesh === def.shown && g.topo === def.shown.topo && g.liveTopo === def.shown.liveTopo && !g.mats.length && g.paintKey === this.paintKey(def.shown)) {
      if (g.mv !== def.shown.v || g.live !== def.shown.live) { this.meshMoved(g); g.live = def.shown.live; g.dashed?.dispose(); g.dashed = undefined; }
      g.def = def; Object.assign(g, this.model.stamp ? this.model.stamp(def) : { v: this.model.version });
      return g;
    }
    // 0.11 PERF.7: a big mesh the view has not drawn yet (an import, a file opened) is built in slices after this frame; an edit
    // of a mesh already drawn is built at once, so it never blinks
    if (def.mesh && !g && this.slices !== false && (def.shown || def.mesh).nh > SLICE_CORNERS) return this.meshGeometryLater(def, dflt, key);
    if (g) { g.faces?.dispose(); g.edges?.dispose(); g.dashed?.dispose(); for (const x of g.mats || []) x.geometry.dispose(); }
    if (def.mesh) { g = this.meshGeometry(def, dflt); this.cache.set(key, g); return g; }
    const plain = [];   // [fid, normal, colour, triangles] of the faces drawn in colour
    let ni = 0;
    const front = new THREE.Color(paintHex(dflt) || this.c.front);
    const tex = this.textures, byMat = new Map();   // 0.5 RC.7: faces painted with a library material, one mesh per material
    const smooth = smoothNormals(def);   // 0.4 M18: faces joined by soft edges shade as one surface
    for (const [fid, f] of def.faces) {
      if (f.hidden) continue;   // 0.4 M17
      const n = faceNormal(def, f);
      const c = f.color ? new THREE.Color(paintHex(f.color)) : front;
      const paint = f.color || dflt;
      const tkey = isMaterialPaint(paint) ? paint : isImagePaint(paint) ? 'img:' + imageId(paint) : null;
      if (tex && tkey && tex.material(tkey)) {
        let b = byMat.get(tkey);
        if (!b) { b = { pos: [], nor: [], col: [], uv: [] }; byMat.set(tkey, b); }
        const img = tkey.startsWith('img:');
        for (const t of faceTris(def, f)) for (const v of t) {
          const p = def.verts.get(v), q = smooth.get(fid + '|' + v) || n, w0 = img ? imageUV(paint, p) : tex.uv(p, n);
          const ts = !img && def.texScale ? def.texScale : 1, w = ts === 1 ? w0 : [w0[0] / ts, w0[1] / ts];   // Material scale: a larger scale draws the pattern larger
          b.pos.push(p[0], p[1], p[2]); b.nor.push(q[0], q[1], q[2]); b.col.push(c.r, c.g, c.b); b.uv.push(w[0], w[1]);
        }
        continue;
      }
      const tris = faceTris(def, f);
      plain.push([fid, n, c, tris]);
      ni += tris.length * 3;
    }
    // indexed: a face's corners are shared by its triangles (same normal and colour), so each is shaded once
    const pos = new Float32Array(ni * 3), nor = new Float32Array(ni * 3), col = new Float32Array(ni * 3);
    const index = ni < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
    let nv = 0, k = 0;
    for (const [fid, n, c, tris] of plain) {
      const at = new Map();
      for (const t of tris) for (const v of t) {
        let j = at.get(v);
        if (j === undefined) {
          j = nv++; at.set(v, j);
          const p = def.verts.get(v), q = smooth.get(fid + '|' + v) || n, o = j * 3;
          pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2];
          nor[o] = q[0]; nor[o + 1] = q[1]; nor[o + 2] = q[2];
          col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
        }
        index[k++] = j;
      }
    }
    const faces = new THREE.BufferGeometry();
    faces.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, nv * 3), 3));
    faces.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, nv * 3), 3));
    faces.setAttribute('color', new THREE.BufferAttribute(col.slice(0, nv * 3), 3));
    faces.setIndex(new THREE.BufferAttribute(index, 1));
    let ne = 0;
    for (const e of def.edges.values()) if (!e.soft && !e.hidden) ne++;
    const ep = new Float32Array(ne * 6);
    k = 0;
    for (const e of def.edges.values()) {
      if (e.soft || e.hidden) continue;
      const a = def.verts.get(e.a), b = def.verts.get(e.b);
      ep[k++] = a[0]; ep[k++] = a[1]; ep[k++] = a[2]; ep[k++] = b[0]; ep[k++] = b[1]; ep[k++] = b[2];
    }
    const edges = new THREE.BufferGeometry();
    edges.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const mats = [...byMat].map(([paint, b]) => {
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      mg.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      mg.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      mg.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      return { id: paint, geometry: mg };   // 'mat:<id>' | 'img:<id>'
    });
    g = { def, ...(this.model.stamp ? this.model.stamp(def) : { v: this.model.version }), faces, edges, mats, hasFaces: ni > 0 || mats.length > 0 };
    this.cache.set(key, g);
    return g;
  }

  /**
   * A mesh definition's geometry (0.7 MD.1), straight from the mesh's arrays: one vertex per face corner (its normal
   * smooth inside a fan and split at sharp edges, or the mesh's own 'normal' layer), triangles from mesh.triangulate(),
   * hard lines for sharp and open edges. Faces painted with a library material or an image go in their own meshes with
   * UVs (the mesh's 'uv' layer when it has one).
   */
  /** Which painted colors a mesh's geometry carries (0.14 MW.140): a change here means building it again. */
  paintKey(mesh) { return MESH_HOOKS.colors && mesh.hasAttr('color') ? this.colorShow || 'over' : ''; }
  meshGeometry(def, dflt) {
    const it = this.meshGeometrySteps(def, dflt);
    for (;;) { const r = it.next(); if (r.done) return r.value; }
  }
  /**
   * 0.11 PERF.7: meshGeometry as steps — it stops (yields) every 16,384 faces, triangles or corners, so a big mesh can be built
   * over several short tasks (meshGeometryLater) instead of one long one. Run to the end it is exactly meshGeometry.
   */
  *meshGeometrySteps(def, dflt) {
    const stamp0 = this.model.stamp ? this.model.stamp(def) : { v: this.model.version };
    const mesh = def.shown || def.mesh, P = mesh.P, hV = mesh.hV;   // MD.3: with its modifiers
    // 0.11 PERF.7: a mesh built by an import in the worker comes with these two already worked out (import-job.js), used once
    const pre = mesh._viewPre && mesh._viewPre.v === mesh.v && mesh._viewPre.topo === mesh.topo ? mesh._viewPre : null;
    mesh._viewPre = null;
    const T = pre ? pre.T : mesh.triangulate(), N = pre ? pre.N : mesh.cornerNormals();
    const front = new THREE.Color(paintHex(dflt) || this.c.front);
    const tex = this.textures, uvA = mesh.attrArray((this.uvPreview?.defId === def.id && this.uvPreview.layer) || 'uv');   // 0.14 MW.141: the preview shows the set being edited
    const maskA = this.showMask && def.mesh === mesh ? mesh.attrArray('mask') : null;   // MD.7: sculpting shows the mask darker
    // MD.5: the UV workspace's preview draws every face with the checker (its UVs) or coloured by its stretch
    const pv = this.uvPreview && this.uvPreview.defId === def.id ? this.uvPreview : null, pvKey = pv ? 'uv:' + pv.mode : null;
    const st = pv?.mode === 'stretch' ? pv.stretch?.(mesh) : null;
    const stPal = st ? [new THREE.Color(this.c.blue || '#1e48c8'), new THREE.Color(this.c.green || '#17703a'), new THREE.Color(this.c.red || '#b3122e')] : null;
    const colOf = new Map();
    // 0.14 MW.140: painted colors (the 'color' layer, mesh/paint.js through MESH_HOOKS) times the material, or alone on white
    const paintKey = this.paintKey(mesh), vc = paintKey ? MESH_HOOKS.colors(mesh, paintKey) : null;
    const white = vc ? new THREE.Color(1, 1, 1) : null;
    const faceKind = new Int32Array(mesh.nf).fill(-1);   // -1 plain, else index into mats
    const matKeys = [];
    // MW.633: a mesh with baked maps carries the baked UV set as 'uv1'; its plain faces go in a group of their own ('bake:') so the maps show on them too
    const bakeUv = def.maps && this.mapMaterial && !pv ? mesh.attrArray(def.maps.set || 'uv') : null;
    for (let f = 0; f < mesh.nf; f++) {
      if ((f & 16383) === 16383) yield;
      if (mesh.faceDead(f)) continue;
      const paint = mesh.facePaint(f) || dflt;
      const tkey = isMaterialPaint(paint) ? paint : isImagePaint(paint) ? 'img:' + imageId(paint) : null;
      if (pvKey) { let i = matKeys.indexOf(pvKey); if (i < 0) { i = matKeys.length; matKeys.push(pvKey); } faceKind[f] = i; continue; }
      if (tex && tkey && !vc?.alone && tex.material(tkey)) { let i = matKeys.indexOf(tkey); if (i < 0) { i = matKeys.length; matKeys.push(tkey); } faceKind[f] = i; }
      else if (bakeUv && !maskA) { let i = matKeys.indexOf('bake:'); if (i < 0) { i = matKeys.length; matKeys.push('bake:'); } faceKind[f] = i; }
    }
    const color = (f) => {
      const p = mesh.facePaint(f);
      if (!p) return front;
      let c = colOf.get(p);
      if (!c) colOf.set(p, (c = new THREE.Color(paintHex(p) || this.c.front)));
      return c;
    };
    let nPlain = 0;
    const perMat = new Int32Array(matKeys.length);   // triangles in each textured group (0.10 PERF.7: typed arrays, not pushes)
    for (let i = 0; i < T.n; i++) { const mk = faceKind[T.face[i]]; if (mk < 0) nPlain++; else perMat[mk]++; }
    const vOf = new Int32Array(mesh.nh).fill(-1);
    const pos = new Float32Array(nPlain * 9), nor = new Float32Array(nPlain * 9), col = new Float32Array(nPlain * 9);
    const index = new Uint32Array(nPlain * 3);
    let nv = 0, k = 0;
    const mats = matKeys.map((id, i) => ({ id, pos: new Float32Array(perMat[i] * 9), nor: new Float32Array(perMat[i] * 9), col: new Float32Array(perMat[i] * 9), uv: new Float32Array(perMat[i] * 6), uv1: bakeUv ? new Float32Array(perMat[i] * 6) : null, o: 0 }));
    const fn = [0, 0, 0];
    const imgK = new Map();   // an image paint's eight numbers (imageUV's), read once per paint instead of once per corner
    for (let i = 0; i < T.n; i++) {
      if ((i & 16383) === 16383) yield;
      const f = T.face[i], mk = faceKind[f];
      if (mk >= 0) {
        const b = mats[mk], paint = mesh.facePaint(f) || dflt, img = b.id.startsWith('img:'), uvp = b.id.startsWith('uv:');
        // 0.7 MT.1: a material's texture repeats every tile (metres), so one unit of the mesh's UVs = one tile (RENDER-SPEC § 6.6)
        if (b.ts === undefined) b.ts = uvA && !img && !uvp && tex && tex.tile ? tex.tile(b.id) : null;
        const c = st ? stretchColor(st[f], this._stA || (this._stA = new THREE.Color()), stPal) : color(f);
        mesh.faceNormal(f, fn);
        let ik = null;
        if (!uvA && !uvp && img) { ik = imgK.get(paint); if (!ik) imgK.set(paint, (ik = paint.split('|')[1].split(',').map(Number))); }
        for (let q = 0; q < 3; q++) {
          const h = T.tri[i * 3 + q], v = hV[h] * 3, o = b.o * 3, u = b.o * 2;
          const x = P[v], y = P[v + 1], z = P[v + 2];
          b.pos[o] = x; b.pos[o + 1] = y; b.pos[o + 2] = z;
          b.nor[o] = N[h * 3]; b.nor[o + 1] = N[h * 3 + 1]; b.nor[o + 2] = N[h * 3 + 2];
          if (b.uv1) { b.uv1[u] = bakeUv[h * 2]; b.uv1[u + 1] = bakeUv[h * 2 + 1]; }
          if (vc && b.id === 'bake:') { const q4 = vc.at(h), w = vc.white(f) ? white : c; b.col[o] = w.r * q4[0]; b.col[o + 1] = w.g * q4[1]; b.col[o + 2] = w.b * q4[2]; }   // as a plain face
          else if (vc && !uvp) { const q4 = vc.at(h); b.col[o] = q4[0]; b.col[o + 1] = q4[1]; b.col[o + 2] = q4[2]; }   // the texture is the material
          else { b.col[o] = c.r; b.col[o + 1] = c.g; b.col[o + 2] = c.b; }
          if (uvA) { if (b.ts) { b.uv[u] = uvA[h * 2] * b.ts[0]; b.uv[u + 1] = uvA[h * 2 + 1] * b.ts[1]; } else { b.uv[u] = uvA[h * 2]; b.uv[u + 1] = uvA[h * 2 + 1]; } }
          else if (uvp) { b.uv[u] = 0; b.uv[u + 1] = 0; }
          else if (ik) { b.uv[u] = ik[0] * x + ik[1] * y + ik[2] * z + ik[3]; b.uv[u + 1] = ik[4] * x + ik[5] * y + ik[6] * z + ik[7]; }   // = imageUV(paint, p)
          else { const w = tex.uv([x, y, z], fn); b.uv[u] = w[0]; b.uv[u + 1] = w[1]; }
          b.o++;
        }
        continue;
      }
      const c = vc && vc.white(f) ? white : color(f);
      for (let q = 0; q < 3; q++) {
        const h = T.tri[i * 3 + q];
        let j = vOf[h];
        if (j < 0) {
          j = vOf[h] = nv++;
          const v = hV[h] * 3, o = j * 3;
          pos[o] = P[v]; pos[o + 1] = P[v + 1]; pos[o + 2] = P[v + 2];
          nor[o] = N[h * 3]; nor[o + 1] = N[h * 3 + 1]; nor[o + 2] = N[h * 3 + 2];
          col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
          if (vc) { const q4 = vc.at(h); col[o] *= q4[0]; col[o + 1] *= q4[1]; col[o + 2] *= q4[2]; }
          if (maskA) { const k = 1 - 0.6 * maskA[hV[h]]; col[o] *= k; col[o + 1] *= k; col[o + 2] *= k; }
        }
        index[k++] = j;
      }
    }
    const faces = new THREE.BufferGeometry();
    faces.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, nv * 3), 3));
    faces.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, nv * 3), 3));
    faces.setAttribute('color', new THREE.BufferAttribute(col.slice(0, nv * 3), 3));
    faces.setIndex(new THREE.BufferAttribute(index, 1));
    // hard lines: sharp edges and open ones, once per edge, where a face that shows meets it
    let ne = 0;
    const tw = mesh.hTw, hFl = mesh.hFl, hF = mesh.hF, ff = mesh.fFl;
    const shows = (h) => !(hFl[h] & FL_DEAD) && !(ff[hF[h]] & FL_HIDE);
    const hard = (h) => shows(h) && (tw[h] < 0 || ((hFl[h] & FL_SHARP) && (tw[h] > h || !shows(tw[h]))));
    for (let h = 0; h < mesh.nh; h++) { if ((h & 65535) === 65535) yield; if (hard(h)) ne++; }
    const cl = def.curve ? MESH_HOOKS.lines?.(def) : null;   // MD.6: a curve object draws its curve too
    const ep = new Float32Array(ne * 6 + (cl ? cl.length : 0));
    if (cl) ep.set(cl, ne * 6);
    k = 0;
    for (let h = 0; h < mesh.nh; h++) {
      if ((h & 65535) === 65535) yield;
      if (!hard(h)) continue;
      const a = hV[h] * 3, b = mesh.head(h) * 3;
      ep[k++] = P[a]; ep[k++] = P[a + 1]; ep[k++] = P[a + 2]; ep[k++] = P[b]; ep[k++] = P[b + 1]; ep[k++] = P[b + 2];
    }
    const edges = new THREE.BufferGeometry();
    edges.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const mg = mats.map((b) => {
      const x = new THREE.BufferGeometry();   // 0.11 PERF.7: the arrays are already Float32Arrays of the right length: taken, not copied
      x.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
      x.setAttribute('normal', new THREE.BufferAttribute(b.nor, 3));
      x.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
      x.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
      if (b.uv1) x.setAttribute('uv1', new THREE.BufferAttribute(b.uv1, 2));
      return { id: b.id, geometry: x };
    });
    const cornerOf = new Int32Array(nv);
    for (let h = 0; h < mesh.nh; h++) if (vOf[h] >= 0) cornerOf[vOf[h]] = h;
    const edgeHe = new Int32Array(ne);
    k = 0;
    for (let h = 0; h < mesh.nh; h++) if (hard(h)) edgeHe[k++] = h;
    // while a brush stroke runs only colors change: written again in place (meshMoved)
    const recolor = vc ? () => {
      const arr = faces.attributes.color.array, now = MESH_HOOKS.colors(mesh, paintKey), hF2 = mesh.hF;
      let last = -1, c = white;
      for (let j = 0; j < cornerOf.length; j++) {
        const h = cornerOf[j], f = hF2[h];
        if (f !== last) { last = f; c = now.white(f) ? white : color(f); }
        const q4 = now.at(h);
        arr[j * 3] = c.r * q4[0]; arr[j * 3 + 1] = c.g * q4[1]; arr[j * 3 + 2] = c.b * q4[2];
      }
      faces.attributes.color.needsUpdate = true;
    } : null;
    if (vc) for (const x of mg) x.tinted = !x.id.startsWith('uv:') && x.id !== 'bake:';
    return { def, ...stamp0, faces, edges, mats: mg, hasFaces: nv > 0 || mg.length > 0, paintKey, recolor,
      mesh, topo: mesh.topo, mv: mesh.v, live: mesh.live, liveTopo: mesh.liveTopo, cornerOf, edgeHe, normalsStale: false,
      ...(maskA ? { masked: true, baseCol: Float32Array.from(faces.attributes.color.array).map((x, i) => { const v = hV[cornerOf[Math.floor(i / 3)]]; return x / (1 - 0.6 * maskA[v]); }) } : {}) };
  }
  /**
   * 0.11 PERF.7: the geometry of `def` built over several tasks (meshGeometrySteps, about SLICE_MS each); until it is done the
   * definition draws nothing (an empty stand-in, not kept). When it is done it is kept like any other and the view redraws.
   * A definition or mesh that changed in the meantime is started again from the next frame's ask.
   */
  meshGeometryLater(def, dflt, key) {
    this._later ||= new Map();
    const ms = def.shown || def.mesh;
    let job = this._later.get(key);
    if (!job || job.def !== def || job.mesh !== ms || job.v !== ms.v || job.topo !== ms.topo) {
      job = { def, mesh: ms, v: ms.v, topo: ms.topo, it: this.meshGeometrySteps(def, dflt),
        stub: { def, faces: new THREE.BufferGeometry(), edges: new THREE.BufferGeometry(), mats: [], hasFaces: false, pending: true } };
      this._later.set(key, job);
    }
    if (!this._laterTimer) this._laterTimer = setTimeout(() => this.pumpLater(), 0);
    return job.stub;
  }
  pumpLater() {
    this._laterTimer = 0;
    const t0 = performance.now();
    let done = false;
    for (const [key, job] of this._later) {
      const ms = job.def.shown || job.def.mesh;
      if (this.model.def(job.def.id) !== job.def || ms !== job.mesh || ms.v !== job.v || ms.topo !== job.topo) { this._later.delete(key); done = true; continue; }
      let r;
      do r = job.it.next(); while (!r.done && performance.now() - t0 < SLICE_MS);
      if (!r.done) break;
      this._later.delete(key);
      if (this.cache.get(key)) { const o = this.cache.get(key); o.faces?.dispose(); o.edges?.dispose(); for (const x of o.mats || []) x.geometry.dispose(); }
      this.cache.set(key, r.value);
      done = true;
      if (performance.now() - t0 >= SLICE_MS) break;
    }
    if (done) { this.builtFor = null; this.invalidate(); }
    if (this._later.size) this._laterTimer = setTimeout(() => this.pumpLater(), 0);
  }
  /** True while some geometry is still being built in slices (tests wait for it). */
  get building() { return !!this._later?.size; }
  /**
   * A mesh's points moved, nothing else (0.7 MD.2): copy the positions into the buffers in place; normals too for a
   * mesh up to 300 000 corners (a bigger one gets them on settle(): after a drag ends, an undo).
   */
  meshMoved(g) {
    const mesh = g.mesh, P = mesh.P, hV = mesh.hV;
    const pos = g.faces.attributes.position.array;
    for (let j = 0; j < g.cornerOf.length; j++) { const v = hV[g.cornerOf[j]] * 3, o = j * 3; pos[o] = P[v]; pos[o + 1] = P[v + 1]; pos[o + 2] = P[v + 2]; }
    g.faces.attributes.position.needsUpdate = true;
    g.recolor?.();
    if (g.masked) {
      // MD.7: the mask painted in this stroke
      const mk = mesh.attrArray('mask'), col = g.faces.attributes.color.array;
      if (mk) for (let j = 0; j < g.cornerOf.length; j++) { const k = 1 - 0.6 * mk[hV[g.cornerOf[j]]]; for (let q = 0; q < 3; q++) col[j * 3 + q] = g.baseCol[j * 3 + q] * k; }
      g.faces.attributes.color.needsUpdate = true;
    }
    if (mesh.nh <= 300000) this.meshNormals(g); else g.normalsStale = true;
    const ep = g.edges.attributes.position.array;
    for (let k = 0; k < g.edgeHe.length; k++) {
      const h = g.edgeHe[k], a = hV[h] * 3, b = mesh.head(h) * 3, o = k * 6;
      ep[o] = P[a]; ep[o + 1] = P[a + 1]; ep[o + 2] = P[a + 2]; ep[o + 3] = P[b]; ep[o + 4] = P[b + 1]; ep[o + 5] = P[b + 2];
    }
    g.edges.attributes.position.needsUpdate = true;
    g.faces.computeBoundingSphere(); g.edges.computeBoundingSphere();
    g.boxes = null; g.closed = undefined;
    g.mv = mesh.v;
  }
  meshNormals(g) {
    const N = g.mesh.cornerNormals(), nor = g.faces.attributes.normal.array;
    for (let j = 0; j < g.cornerOf.length; j++) { const h = g.cornerOf[j] * 3, o = j * 3; nor[o] = N[h]; nor[o + 1] = N[h + 1]; nor[o + 2] = N[h + 2]; }
    g.faces.attributes.normal.needsUpdate = true;
    g.normalsStale = false;
  }
  /** After an edit settles (a drag put down, an undo): normals a big mesh skipped while it moved. */
  settle() { let any = false; for (const g of this.cache.values()) if (g.normalsStale) { this.meshNormals(g); any = true; } if (any) this.invalidate(); }

  /**
   * The mesh being edited (0.7 MD.2): its vertices (in vertex mode), every edge, the selected faces tinted, and what the
   * pointer is over, drawn over the model in the placement's world matrix. state = {mesh, m, sel (mesh/select.js), mode,
   * hover: {kind, el} | null, ver (goes up when the selection changes)} | null. Rebuilt when the mesh's shape or the
   * selection changes; points moving only update the buffers.
   */
  setMeshEdit(state) {
    this.meshEditState = state;
    if (!state && this.editGroup) {
      for (const o of [...this.editGroup.children]) { o.geometry?.dispose(); this.editGroup.remove(o); }
      this.scene.remove(this.editGroup); this.editGroup = null; this._editKey = null;
    }
    this.invalidate();
  }
  /**
   * MD.6: the curve being edited — {m (its world matrix), ver, pts: Float32Array (local, 3 each), kinds: Uint8Array (0 a
   * point, 1 a handle), sel: Uint8Array, hover (index or −1), lines: Float32Array (the control polygon and handle bars)}.
   */
  setCurveEdit(state) {
    this.curveEditState = state;
    if (!state && this.curveGroup) { for (const o of [...this.curveGroup.children]) { o.geometry?.dispose(); this.curveGroup.remove(o); } this.scene.remove(this.curveGroup); this.curveGroup = null; }
    this._curveKey = null;
    this.invalidate();
  }
  buildCurveEdit() {
    const st = this.curveEditState;
    if (!this.curveGroup) { this.curveGroup = new THREE.Group(); this.curveGroup.matrixAutoUpdate = false; this.scene.add(this.curveGroup); }
    this.curveGroup.matrix.fromArray(st.m);
    this.curveGroup.updateMatrixWorld(true);
    const key = st.ver + '|' + (this.c.sel || '') + '|' + (this.c.ink || '');
    if (this._curveKey === key) return;
    this._curveKey = key;
    for (const o of [...this.curveGroup.children]) { o.geometry?.dispose(); this.curveGroup.remove(o); }
    const ink = new THREE.Color(this.c.ink2 || this.c.ink), on = new THREE.Color(this.c.sel || '#2f7cf6'), hot = new THREE.Color(this.c.magenta || '#a3237a');
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(st.lines, 3));
    const lines = new THREE.LineSegments(lg, this.xmat('curveedit-lines', () => new THREE.LineBasicMaterial({ color: this.c.ink2 || this.c.ink, transparent: true, opacity: 0.7, depthTest: false })));
    lines.renderOrder = 32;
    this.curveGroup.add(lines);
    for (const kind of [0, 1]) {
      const idx = [];
      for (let i = 0; i < st.kinds.length; i++) if (st.kinds[i] === kind) idx.push(i);
      if (!idx.length) continue;
      const pp = new Float32Array(idx.length * 3), pc = new Float32Array(idx.length * 3);
      idx.forEach((i, k) => { pp.set(st.pts.subarray(i * 3, i * 3 + 3), k * 3); const c = i === st.hover ? hot : st.sel[i] ? on : ink; pc.set([c.r, c.g, c.b], k * 3); });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pp, 3)); g.setAttribute('color', new THREE.BufferAttribute(pc, 3));
      const pts = new THREE.Points(g, this.xmat('curveedit-pts-' + kind, () => new THREE.PointsMaterial({ vertexColors: true, size: kind ? 6 : 9, sizeAttenuation: false, depthTest: false })));
      pts.renderOrder = 33;
      this.curveGroup.add(pts);
    }
  }
  /** MD.5: the UV preview's materials — a checker in the UVs (8 × 8 a unit, labelled A1…H8 to show which way it runs), or stretch colours. */
  uvMaterial(id) {
    this._uvMats ??= new Map();
    let m = this._uvMats.get(id);
    if (m) return m;
    if (id === 'uv:checker') {
      const cv = document.createElement('canvas'), N = 512, n = 8, g = cv.getContext('2d');
      cv.width = cv.height = N;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#3d4a5a' : '#e8ecf0'; g.fillRect(x * N / n, y * N / n, N / n, N / n); }
      g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#e8ecf0' : '#3d4a5a'; g.fillText(String.fromCharCode(65 + y) + (x + 1), (x + 0.5) * N / n, (y + 0.5) * N / n); }
      const tx = new THREE.CanvasTexture(cv);
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      m = new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    } else m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this._uvMats.set(id, m);
    return m;
  }
  buildMeshEdit() {
    const st = this.meshEditState;
    if (!st) return;
    const me = st.mesh, key = me.uid + '|' + me.topo + '|' + st.ver + '|' + st.mode + '|' + (this.c.sel || '') + '|' + (this.c.ink || '') + '|' + !!st.front;
    if (!this.editGroup) { this.editGroup = new THREE.Group(); this.editGroup.matrixAutoUpdate = false; this.scene.add(this.editGroup); }
    this.editGroup.matrix.fromArray(st.m);
    this.editGroup.updateMatrixWorld(true);
    if (this._editKey === key) {
      // same shape and selection: only positions may have moved
      if (this._editV !== me.v) this.moveMeshEdit();
      this.hoverMeshEdit();
      return;
    }
    this._editKey = key; this._editV = me.v;
    for (const o of [...this.editGroup.children]) { o.geometry?.dispose(); this.editGroup.remove(o); }
    const P = me.P, hV = me.hV, sel = st.sel;
    const ink = new THREE.Color(this.c.ink2 || this.c.ink), on = new THREE.Color(this.c.sel || '#2f7cf6');
    const crease = me.attrArray('crease'), cr = new THREE.Color(this.c.magenta || '#a3237a'), mix = new THREE.Color();   // MD.4: creased edges
    const seamC = new THREE.Color(this.c.red || '#b3122e');   // MD.5: seams
    // edges: every one, once
    const eh = [];
    for (let h = 0; h < me.nh; h++) if (!me.heDead(h) && me.edgeOf(h) === h && !(me.fFl[me.hF[h]] & FL_HIDE)) eh.push(h);
    const ep = new Float32Array(eh.length * 6), ec = new Float32Array(eh.length * 6);
    eh.forEach((h, k) => {
      const a = hV[h] * 3, b = me.head(h) * 3, c = sel.e[h] ? on : me.hFl[h] & FL_SEAM ? seamC : crease && crease[h] > 0 ? mix.copy(ink).lerp(cr, 0.35 + 0.65 * crease[h]) : ink;
      ep.set([P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2]], k * 6);
      ec.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6);
    });
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('color', new THREE.BufferAttribute(ec, 3));
    // MD.8: "in front" (retopology) draws the cage over the surface it is built on
    const lines = new THREE.LineSegments(eg, this.xmat('meshedit-lines' + (st.front ? '-front' : ''), () => new THREE.LineBasicMaterial({ vertexColors: true, depthTest: !st.front, transparent: true, opacity: 0.95 })));
    lines.renderOrder = 30; lines.userData.eh = eh;
    this.editGroup.add(lines);
    // vertices (vertex mode)
    if (st.mode === 'vert') {
      const vs = [];
      for (let v = 0; v < me.nv; v++) if (!me.vertDead(v)) vs.push(v);
      const vp = new Float32Array(vs.length * 3), vc = new Float32Array(vs.length * 3);
      vs.forEach((v, k) => { const c = sel.v[v] ? on : ink; vp.set([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], k * 3); vc.set([c.r, c.g, c.b], k * 3); });
      const vg = new THREE.BufferGeometry();
      vg.setAttribute('position', new THREE.BufferAttribute(vp, 3)); vg.setAttribute('color', new THREE.BufferAttribute(vc, 3));
      const pts = new THREE.Points(vg, this.xmat('meshedit-pts' + (st.front ? '-front' : ''), () => new THREE.PointsMaterial({ vertexColors: true, size: 5, sizeAttenuation: false, depthTest: !st.front })));
      pts.renderOrder = 31; pts.userData.vs = vs;
      this.editGroup.add(pts);
    }
    // selected faces, tinted
    const T = me.triangulate(), fp = [];
    for (let i = 0; i < T.n; i++) if (sel.f[T.face[i]]) for (let q = 0; q < 3; q++) { const v = hV[T.tri[i * 3 + q]] * 3; fp.push(P[v], P[v + 1], P[v + 2]); }
    if (fp.length) {
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      const fm = new THREE.Mesh(fg, this.xmat('meshedit-faces', () => new THREE.MeshBasicMaterial({ color: on, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
      fm.renderOrder = 29; fm.userData.selFaces = true;
      this.editGroup.add(fm);
    }
    this.hoverMeshEdit();
  }
  moveMeshEdit() {
    const st = this.meshEditState, me = st.mesh, P = me.P, hV = me.hV;
    for (const o of this.editGroup.children) {
      if (o.userData.eh) {
        const a = o.geometry.attributes.position.array;
        o.userData.eh.forEach((h, k) => { const x = hV[h] * 3, y = me.head(h) * 3, b = k * 6; a[b] = P[x]; a[b + 1] = P[x + 1]; a[b + 2] = P[x + 2]; a[b + 3] = P[y]; a[b + 4] = P[y + 1]; a[b + 5] = P[y + 2]; });
        o.geometry.attributes.position.needsUpdate = true; o.geometry.computeBoundingSphere();
      } else if (o.userData.vs) {
        const a = o.geometry.attributes.position.array;
        o.userData.vs.forEach((v, k) => { a[k * 3] = P[v * 3]; a[k * 3 + 1] = P[v * 3 + 1]; a[k * 3 + 2] = P[v * 3 + 2]; });
        o.geometry.attributes.position.needsUpdate = true; o.geometry.computeBoundingSphere();
      } else if (o.userData.selFaces) { this._editKey = null; }   // tinted faces: rebuilt next time
    }
    this._editV = me.v;
  }
  hoverMeshEdit() {
    const st = this.meshEditState, old = this.editGroup.children.find((o) => o.userData.hover);
    if (old) { old.geometry.dispose(); this.editGroup.remove(old); }
    const hv = st.hover, me = st.mesh, P = me.P;
    if (!hv) return;
    const col = this.xmat('meshedit-hover', () => new THREE.LineBasicMaterial({ color: this.c.red || '#e0483e', depthTest: false, transparent: true }));
    let obj = null;
    const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    if (hv.kind === 'vert') {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pt(hv.el), 3));
      obj = new THREE.Points(g, this.xmat('meshedit-hpt', () => new THREE.PointsMaterial({ color: this.c.red || '#e0483e', size: 9, sizeAttenuation: false, depthTest: false })));
    } else if (hv.kind === 'edge') {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...pt(me.hV[hv.el]), ...pt(me.head(hv.el))], 3));
      obj = new THREE.LineSegments(g, col);
    } else if (hv.kind === 'face') {
      const cs = me.faceCorners(hv.el, []), a = [];
      cs.forEach((h, i) => a.push(...pt(me.hV[h]), ...pt(me.hV[cs[(i + 1) % cs.length]])));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      obj = new THREE.LineSegments(g, col);
    }
    if (obj) { obj.renderOrder = 40; obj.userData.hover = true; this.editGroup.add(obj); }
  }

  /** A textured material that also takes the painted colors of its corners (0.14 MW.140): a copy kept beside it. */
  tintedMaterial(m) {
    this._tinted ||= new WeakMap();
    let x = this._tinted.get(m);
    if (!x || x.map !== m.map) { x = m.clone(); x.vertexColors = true; this._tinted.set(m, x); }
    return x;
  }
  /** Free one definition's geometry (or all). */
  dropCache(id = null) {
    for (const k of id === null ? [...this.cache.keys()] : [id]) {
      const g = this.cache.get(k);
      if (!g) continue;
      g.faces.dispose(); g.edges.dispose(); g.dashed?.dispose(); for (const x of g.mats || []) x.geometry.dispose();
      this.cache.delete(k);
    }
  }

  /** 0.14 MW.237: a definition's soft and hidden edges as line segments, kept with its geometry; null when it has none. */
  dashedOf(g) {
    if (g.dashed !== undefined) return g.dashed;
    const pts = [], def = g.def;
    if (def.mesh) {
      const m = g.mesh;
      for (let h = 0; m && h < m.nh; h++) {
        const t = m.hTw[h];
        if (t < h || m.heDead(h) || (m.hFl[h] & FL_SHARP) || (m.fFl[m.hF[h]] & FL_HIDE)) continue;
        pts.push(...m.pos(m.hV[h]), ...m.pos(m.head(h)));
      }
    } else for (const e of def.edges.values()) if (e.soft || e.hidden) pts.push(...def.verts.get(e.a), ...def.verts.get(e.b));
    if (!pts.length) return (g.dashed = null);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    new THREE.LineSegments(geo).computeLineDistances();
    return (g.dashed = geo);
  }
  dashMaterial(faded) {
    const key = this.c.ink + '|' + this.c.ink2;
    if (this._dashKey !== key) {
      for (const m of this._dashMats || []) m.dispose();
      this._dashMats = [false, true].map((f) => new THREE.LineDashedMaterial({ color: this.c.ink2, dashSize: 5, gapSize: 4, transparent: f, opacity: f ? 0.3 : 1, clippingPlanes: this.clip }));
      this._dashKey = key;
    }
    const m = this._dashMats[faded ? 1 : 0];
    m.scale = 1 / (this.cam.pixelSize() || 1);
    return m;
  }

  materials(faded) {
    const st = this.style, op = faded ? 0.22 : 1;
    const xr = st.mode === 'xray';
    const common = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: faded || xr, opacity: xr ? 0.45 * op : op, depthWrite: !(faded || xr), clippingPlanes: this.clip, clipShadows: true };
    let front, back, texBack = null;
    if (st.mode === 'hidden') {
      front = new THREE.MeshBasicMaterial({ color: this.c.bg, side: THREE.DoubleSide, ...common });
      back = null;
    } else {
      // one pass for both sides (half the triangles to draw): the back of a face takes the back colour in the shader
      front = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, ...common });
      const backColor = new THREE.Color(this.c.back);
      front.onBeforeCompile = (sh) => {
        sh.uniforms.backColor = { value: backColor };
        sh.fragmentShader = 'uniform vec3 backColor;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tif (!gl_FrontFacing) diffuseColor.rgb = backColor;');
      };
      if (st.mode === 'concept') {   // 0.14 MW.579 Conceptual: cool-to-warm tone by how far a face turns to a light fixed to the camera, kept apart by a share of the face colour
        front.onBeforeCompile = (sh) => {
          sh.uniforms.backColor = { value: backColor };
          sh.fragmentShader = 'uniform vec3 backColor;\n' + sh.fragmentShader
            .replace('#include <color_fragment>', '#include <color_fragment>\n\tif (!gl_FrontFacing) diffuseColor.rgb = backColor;')
            .replace('#include <opaque_fragment>', 'float ccT = smoothstep(0.2, 0.8, dot(normalize(normal), normalize(vec3(-0.45, 0.6, 0.65))) * 0.5 + 0.5);\n\toutgoingLight = mix(vec3(0.22, 0.38, 0.85), vec3(1.0, 0.78, 0.42), ccT) * mix(vec3(1.0), diffuseColor.rgb, 0.55);\n#include <opaque_fragment>');
        };
        front.customProgramCacheKey = () => 'mc-concept';
      } else
      front.customProgramCacheKey = () => 'mc-two-sided';
      back = null;
      texBack = new THREE.MeshLambertMaterial({ color: this.c.back, side: THREE.BackSide, ...common });   // behind textured faces (their material is one-sided)
    }
    const edge = new THREE.LineBasicMaterial({ color: this.c.ink, transparent: faded, opacity: faded ? 0.3 : 1, clippingPlanes: this.clip });
    return { front, back, texBack, edge };
  }

  /**
   * The model's box in world space as drawn (shown placements), from each definition's own box under each placement's
   * matrix, kept with its geometry: a moved placement costs its own vertices, the rest nothing.
   */
  placedBox(def, g, wm) {
    const key = wm.join(',');
    g.boxes ||= new Map();
    let bb = g.boxes.get(key);
    if (bb === undefined) {
      bb = null;
      if (def.mesh) { const S = def.shown, P = S.P; for (let v = 0; v < S.nv; v++) if (!S.vertDead(v)) bb = bboxAdd(bb, apply(wm, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])); }
      else for (const p of def.verts.values()) bb = bboxAdd(bb, apply(wm, p));
      if (g.boxes.size > 4096) g.boxes.clear();
      g.boxes.set(key, bb);
    }
    return bb;
  }

  /** `extra` (0.14 MW.156): a second copy of the model for a floating view with its own display style; the extras, the lights and the geometry cache stay the main view's. */
  build(extra = false) {
    if (!extra) this._gen = (this._gen || 0) + 1;
    if (!extra) this.lod?.begin();   // MW.716: levels of detail (view-lod-mc.js), main view only
    for (const o of [...this.root.children]) { if (o.userData.cap) o.geometry.dispose(); this.root.remove(o); }
    this.defGroups = new Map();   // 0.11 TW.13: the groups of each definition's placements, for setDisplayMatrix
    const u = this.ui();
    // materials are kept while the style and colours stay the same (a new material is a new shader program to compile)
    const mkey = this.style.mode + '|' + this.c.bg + '|' + this.c.back + '|' + this.c.ink;
    if (this._matKey !== mkey) {
      for (const m of this._mats || []) m?.dispose();
      this._matSet = { on: this.materials(false), off: this.materials(true) };
      this._mats = [...Object.values(this._matSet.on), ...Object.values(this._matSet.off)];
      this._matKey = mkey;
    }
    const mats = this._matSet;
    let box = null;
    const st = this.style;
    const live = new Set();
    // the active section cut (0.4 M7): three.js keeps what is in front of a plane, so the plane faces away from n
    const cut = this.model.activeCut ? this.model.activeCut() : null;
    this.clip.length = 0;
    if (cut) this.clip.push(new THREE.Plane(new THREE.Vector3(-cut.n[0], -cut.n[1], -cut.n[2]), dot(cut.n, cut.p)));
    // 0.14 MW.317: the section box keeps what is inside it: six planes, a fragment outside any one is cut (three.js default, not clipIntersection)
    const sbox = this.model.activeBox ? this.model.activeBox() : null;
    // the same plane objects every build: the cap materials are kept from build to build and hold these arrays
    this._bp ||= Array.from({ length: 6 }, () => new THREE.Plane());
    this._bOwn ||= this._bp.map((p) => [p]);
    this._bOthers ||= this._bp.map((p) => this._bp.filter((q) => q !== p));
    if (sbox) boxClipPlanes(sbox).forEach((q, i) => this._bp[i].set(new THREE.Vector3(q.n[0], q.n[1], q.n[2]), q.c));
    this.boxPlanes = sbox ? this._bp : null;
    if (this.boxPlanes) this.clip.push(...this.boxPlanes);
    const solids = [];   // closed geometry the cut passes through gets a filled cap
    const offTags = this.model.hiddenTags ? this.model.hiddenTags() : new Set();   // 0.4 M6: placements with a hidden tag
    // 0.7.1 (MC-KEYS-COMMANDS): u.hideRest draws only the open group or component (nothing faded around it); u.showHidden draws
    // hidden placements faded (ghost) — the presentation view shows the model as it is, so neither applies there
    const hideRest = !!u.hideRest && u.path.length > 0 && !u.present, showHidden = !!u.showHidden && !u.present;
    const cutters = this.model.cutterDefs ? this.model.cutterDefs() : new Set();
    const addDef = (def, parent, path, depth, dflt = null, wm = IDENT, ghost = false, ss = null) => {   // ss (0.14 MW.487): {own, tag} section style ids from the placements around
      if (depth > 32) return;
      live.add(def.id + '|' + (dflt || ''));
      const g = this.geometryOf(this.softShadow?.get(def.id) || def, dflt);
      const pb = this.placedBox(def, g, wm);
      if (pb) { box = bboxAdd(box, pb.min); box = bboxAdd(box, pb.max); }
      // presentation view (0.6 DC.21): the whole model as it is, so nothing fades outside an open group
      const active = u.present || (path.length >= u.path.length && u.path.every((x, i) => path[i] === x));
      const m = active && !ghost ? mats.on : mats.off;
      const own = active || !hideRest;   // its own faces and edges (its placements are visited either way: the open one is inside)
      const cutter = cutters.has(def.id);   // 0.14 MW.514: the cutter of a Boolean on a group is drawn as an outline, not solid
      const from = parent.children.length; let decorated = false;   // MW.716
      if (own && g.hasFaces && st.mode !== 'wire' && !def.lattice && !cutter) {   // a lattice cage (MD.3) shows as wires only
        const f = new THREE.Mesh(g.faces, m.front);
        f.castShadow = st.shadows; f.receiveShadow = st.shadows;
        parent.add(f);
        if ((cut || sbox) && st.mode !== 'xray' && this.closedDef(def, g)) { f.userData.secStyle = ss ? (resolveStyle(this.model, ss.own, ss.tag)?.id || 0) : 0; solids.push(f); }
        if (m.back) { const b = new THREE.Mesh(g.faces, m.back); b.castShadow = false; b.receiveShadow = st.shadows; parent.add(b); }
        // library materials (0.5 RC.7): textured in the shaded style of the open context; elsewhere drawn like other faces
        const closed = (cut || sbox) && st.mode !== 'xray' && this.closedDef(def, g);
        for (const x of g.mats || []) {
          let textured = x.id.startsWith('uv:') ? this.uvMaterial(x.id) : active && st.mode === 'shaded' ? this.textures?.material(x.id) : null;
          if (def.maps && this.mapMaterial && !x.id.startsWith('uv:') && (textured || (x.id === 'bake:' && active && st.mode === 'shaded'))) textured = this.mapMaterial(textured, def.maps);   // 0.14 MW.596, MW.633: baked normal and occlusion pictures (no material = a plain face)
          const tm = new THREE.Mesh(x.geometry, textured ? (x.tinted ? this.tintedMaterial(textured) : textured) : m.front);
          tm.castShadow = st.shadows; tm.receiveShadow = st.shadows;
          parent.add(tm);
          if (closed) { tm.userData.secStyle = ss ? (resolveStyle(this.model, ss.own, ss.tag)?.id || 0) : 0; solids.push(tm); }
          const bm = textured ? m.texBack : m.back;
          if (bm) { const b = new THREE.Mesh(x.geometry, bm); b.castShadow = false; b.receiveShadow = st.shadows; parent.add(b); }
        }
        if (this.decals && st.mode === 'shaded') for (const o of this.decals(def, path)) { o.receiveShadow = st.shadows; parent.add(o); decorated = true; }   // 0.7 MT.6
      }
      if (own && (st.edges || st.mode === 'wire' || cutter)) parent.add(new THREE.LineSegments(g.edges, m.edge));
      if (own && u.softDashed && !u.present) { const dg = this.dashedOf(g); if (dg) parent.add(new THREE.LineSegments(dg, this.dashMaterial(!active || ghost))); }
      if (!extra && own && !cutter && !decorated) this.lod?.note(def, g, parent, from);   // MW.716: before the placements inside are added
      for (const [iid, inst] of def.insts) {
        const d = this.model.def(inst.def);
        if (!d || (inst.hidden && !showHidden) || (inst.tag && offTags.has(inst.tag))) continue;
        const grp = new THREE.Group();
        grp.matrixAutoUpdate = false;
        grp.matrix.fromArray(this.displayM?.has(inst.def) ? mmul4(inst.m, this.displayM.get(inst.def)) : inst.m);
        grp.userData.base = inst.m;
        (this.defGroups.get(inst.def) || this.defGroups.set(inst.def, []).get(inst.def)).push(grp);
        parent.add(grp);
        addDef(d, grp, [...path, iid], depth + 1, inst.color || dflt, mmul4(wm, inst.m), ghost || !!inst.hidden,
          cut && (inst.secStyle || inst.tag || ss) ? { own: inst.secStyle || ss?.own, tag: (inst.tag && tagStyleId(this.model, inst.tag)) || ss?.tag } : null);
      }
    };
    addDef(this.model.root, this.root, [], 0);
    this.bb = box;
    if (cut && solids.length) this.addCaps(solids, cut, !!u.present);
    else if (sbox && solids.length) {   // one cap per box face: each cap is cut by the other five planes, so it cannot leak outside the box
      const fs = boxFaces(sbox);
      fs.forEach((fc, i) => this.addCaps(solids, { p: fc.n.map((x) => x * fc.d), n: fc.n }, !!u.present, { own: this._bOwn[i], others: this._bOthers[i], key: i }));
    }
    if (extra) { this.root.updateMatrixWorld(true); return; }
    // geometry not drawn now is kept while its definition is still in the model (hidden, or another colour of it): showing
    // it again is then immediate. What was deleted or replaced goes.
    for (const [id, g] of [...this.cache]) if (!live.has(id) && this.model.def(g.def.id) !== g.def) this.dropCache(id);
    this.lod?.end();
    this.root.updateMatrixWorld(true);
    this.buildExtras(u);
    this.updateLights();
  }

  /** Is a definition's own geometry closed (every edge between two faces)? Kept with its geometry until it changes. */
  closedDef(def, g) {
    if (g.closed === undefined && def.mesh) { const I = def.shown; let open = false; for (let h = 0; h < I.nh && !open; h++) if (!I.heDead(h) && I.hTw[h] < 0) open = true; g.closed = !open && I.faceCount > 0; }
    if (g.closed === undefined) {
      const ef = edgeFaces(def);
      g.closed = def.faces.size > 0 && [...ef.values()].every((l) => l.length === 2) && [...def.faces.values()].every((f) => !f.hidden);
    }
    return g.closed;
  }
  /**
   * Filled section cuts (0.4 M7), BimCraft's stencil method (three.js webgl_clipping_stencil): each closed mesh is
   * drawn into the stencil only, back faces adding 1 and front faces taking 1 away, clipped by the cut; then a quad on
   * the plane paints the cap colour where the stencil is not 0 — where the plane passes through a solid.
   */
  addCaps(solids, cut, present = false, part = null) {
    // part (0.14 MW.317, a section box face): own = the plane the stencil counts behind, others = the five that cut the cap; key keeps the materials apart
    const pk = part ? ':b' + part.key : '';
    const stencil = (side, op) => new THREE.MeshBasicMaterial({ side, clippingPlanes: part ? part.own : this.clip, depthWrite: false, depthTest: false, colorWrite: false,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
    const back = this.xmat('capback' + pk, () => stencil(THREE.BackSide, THREE.IncrementWrapStencilOp)), front = this.xmat('capfront' + pk, () => stencil(THREE.FrontSide, THREE.DecrementWrapStencilOp));
    const bb = this.bb;
    const size = bb ? dist(bb.min, bb.max) * 2 + 1 : 100;
    const c = bb ? mul(add(bb.min, bb.max), 0.5) : cut.p;
    const at = sub(c, mul(cut.n, dot(sub(c, cut.p), cut.n)));
    // 0.14 MW.487: one stencil pass and one cap per look: the solids are grouped by the section style they resolve to (0 = the plane's own look)
    const groups = new Map();
    for (const m of solids) { const k = m.userData.secStyle || 0; (groups.get(k) || groups.set(k, []).get(k)).push(m); }
    let order = 20;
    for (const [k, list] of groups) {
      const sty = k ? styleById(this.model, k) : null;
      const fill = sty ? sty.fill : this.c.cap;   // null: a style with no fill
      if (fill) {
        for (const m of list) for (const mat of [back, front]) {
          const sm = new THREE.Mesh(m.geometry, mat);
          sm.renderOrder = order;
          sm.frustumCulled = false;
          m.parent.add(sm);
        }
        const capMat = this.xmat((sty ? 'cap:' + fill : 'cap') + pk, () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, clippingPlanes: part ? part.others : null,
          stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        capMat.color.set(fill);
        const cap = new THREE.Mesh(new THREE.PlaneGeometry(size, size), capMat);
        cap.position.set(at[0], at[1], at[2]);
        cap.lookAt(at[0] + cut.n[0], at[1] + cut.n[1], at[2] + cut.n[2]);
        cap.renderOrder = order + 1;
        cap.onAfterRender = (r) => r.clearStencil();
        cap.userData.cap = true;
        this.root.add(cap);
        order += 2;
      }
      // the outline of the cut (not in the presentation view, which hides outlines): flat ribbons in the plane, as wide as the style's weight
      // times a thousandth of the model's size, drawn over the cap
      if (sty && sty.outline && !present) {
        this.root.updateMatrixWorld(true);
        const segs = [];
        for (const m of list) {
          const g = m.geometry, pos = g.attributes.position?.array;
          if (pos) cutSegments(pos, g.index ? g.index.array : null, m.matrixWorld.elements, cut, segs);
        }
        if (segs.length) {
          const w = sty.weight * (bb ? dist(bb.min, bb.max) : 10) / 1000;
          const tri = ribbons(segs, cut.n, w);
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
          const mat = this.xmat('capline:' + sty.outline, () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
          mat.color.set(sty.outline);
          const ol = new THREE.Mesh(geo, mat);
          ol.renderOrder = order + 1;
          ol.frustumCulled = false;
          ol.userData.cap = true;
          this.root.add(ol);
          order += 2;
        }
      }
    }
  }

  /** A material for the extras, kept from build to build (a new one would mean compiling its shader again): one per key. */
  xmat(key, make) {
    this._xmats ||= new Map();
    let m = this._xmats.get(key);
    if (!m) { m = make(); this._xmats.set(key, m); }
    return m;
  }

  buildExtras(u) {
    for (const o of [...this.extras.children]) { this.extras.remove(o); o.geometry?.dispose(); }
    const bb = this.bb;
    const R = bb ? Math.max(dist(bb.min, bb.max), 10) : 30;
    this.radius = R;
    // axes of the open context: solid on the positive side, dashed on the negative
    const ctx = this.model.context(u.path) || this.model.context([]);
    const am = this.model.axesFrame ? this.model.axesFrame(u.path) : ctx.m;   // the drawing axes (0.4 M20)
    const L = R * 4;
    const axis = (dir, color) => {
      const o = apply(am, [0, 0, 0]), p = apply(am, mul(dir, L)), n = apply(am, mul(dir, -L));
      const pos = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...o), new THREE.Vector3(...p)]);
      this.extras.add(new THREE.Line(pos, this.xmat('axis+' + color, () => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 }))));
      const dm = this.xmat('axis-' + color, () => new THREE.LineDashedMaterial({ color, transparent: true, opacity: 0.6 }));
      dm.dashSize = dm.gapSize = R / 60;
      const neg = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...o), new THREE.Vector3(...n)]), dm);
      neg.computeLineDistances();
      this.extras.add(neg);
    };
    if (!u.present && !u.hideAxes) { axis([1, 0, 0], this.c.red); axis([0, 1, 0], this.c.green); axis([0, 0, 1], this.c.blue); }
    // 0.13 ORS4.33: the floor grid (a square of lines on the drawing floor; the two through the origin drawn stronger)
    if (u.floorGrid && !u.present) {
      const fg = floorGridLines(R * 1.2), segs = (from, to) => {
        const pts = [];
        for (let i = from; i < to; i += 4) {
          const l = fg.lines;
          pts.push(new THREE.Vector3(...apply(am, [l[i], l[i + 1], 0])), new THREE.Vector3(...apply(am, [l[i + 2], l[i + 3], 0])));
        }
        return new THREE.BufferGeometry().setFromPoints(pts);
      };
      const cut = fg.lines.length - 8;
      const fine = new THREE.LineSegments(segs(0, cut), this.xmat('floor', () => new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false })));
      this.xmat('floor').color.set(this.c.grid);
      const strong = new THREE.LineSegments(segs(cut, fg.lines.length), this.xmat('floor0', () => new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false })));
      this.xmat('floor0').color.set(this.c.ink2);
      this.floorStep = fg.step;
      this.extras.add(fine, strong);
    } else this.floorStep = 0;
    // guide lines
    const gm = this.xmat('guide', () => new THREE.LineDashedMaterial({ color: this.c.ink2, transparent: true, opacity: 0.75 }));
    gm.color.set(this.c.ink2); gm.dashSize = R / 120; gm.gapSize = R / 160;
    if (u.guidesOn !== false && !u.present) for (const g of this.model.guides.values()) {
      if (g.kind !== 'line') continue;
      const a = add(g.p, mul(g.d, -L)), b = add(g.p, mul(g.d, L));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), gm);
      line.computeLineDistances();
      this.extras.add(line);
    }
    // selected faces: a tinted fill
    const pos = [];
    for (const s of u.present ? [] : u.sel) {
      if (s.t !== 'f') continue;
      const def = ctx.def, f = def.faces.get(s.id);
      if (!f) continue;
      for (const t of faceTris(def, f)) for (const v of t) { const p = apply(ctx.m, def.verts.get(v)); pos.push(p[0], p[1], p[2]); }
    }
    if (pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const sm = this.xmat('selfill', () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
      sm.color.set(this.c.sel);
      const mesh = new THREE.Mesh(geo, sm);
      mesh.renderOrder = 5;
      this.extras.add(mesh);
    }
  }

  updateLights() {
    const st = this.style, bb = this.bb;
    const c = bb ? mul(add(bb.min, bb.max), 0.5) : [0, 0, 0];
    const R = bb ? Math.max(dist(bb.min, bb.max) / 2, 2) : 10;
    let dir;
    if (st.shadows) {
      const s = sunPosition(st.sun);
      this.sunInfo = s;
      dir = s.up ? s.dir : [0, 0, 1];
      this.sunLight.intensity = s.up ? 1.9 : 0;
      this.hemi.intensity = s.up ? 1.5 : 1.2;
    } else {
      dir = norm([0.45, -0.75, 1]);
      this.sunLight.intensity = 1.4;
      this.hemi.intensity = 1.9;
    }
    this.sunLight.position.set(c[0] + dir[0] * R * 3, c[1] + dir[1] * R * 3, c[2] + dir[2] * R * 3);
    this.sunLight.target.position.set(c[0], c[1], c[2]);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.castShadow = st.shadows;
    const sc = this.sunLight.shadow.camera;
    sc.left = -R * 2; sc.right = R * 2; sc.top = R * 2; sc.bottom = -R * 2; sc.near = R * 0.1; sc.far = R * 7;
    sc.updateProjectionMatrix();
    this.ground.visible = st.shadows && st.mode !== 'wire';
    this.ground.position.set(c[0], c[1], bb ? bb.min[2] - 1e-3 : 0);
    this.ground.scale.set(R * 10, R * 10, 1);
  }

  /** 0.9 RH.1: draw the model from another camera (a saved camera's JSON) into a 2-D canvas of the same size; the overlay (axes, guides, selection) is not drawn. */
  renderPaneTo(json, ctx2d) {
    const sc = this._paneCam || (this._paneCam = new Camera());
    sc.set(json); sc.setSize(this.w, this.h); sc.clip(this.radius || 20);
    const tc = this.tcam;
    tc.matrix.fromArray(invert(sc.view()));
    tc.matrixWorldNeedsUpdate = true;
    tc.updateMatrixWorld(true);
    tc.projectionMatrix.fromArray(sc.proj());
    tc.projectionMatrixInverse.copy(tc.projectionMatrix).invert();
    this.renderer.render(this.scene, tc);
    const c = ctx2d.canvas, g = this.gl;
    if (c.width !== g.width || c.height !== g.height) { c.width = g.width; c.height = g.height; }
    ctx2d.drawImage(g, 0, 0);
  }
  /** 0.14 MW.156: changes when what a view of the model shows has changed (a rebuild, a moved joint, a mesh or curve being edited). */
  sceneStamp() { return [this._gen || 0, this.model.version, this._moved || 0, this.meshEditState?.ver ?? '', this.curveEditState?.ver ?? ''].join('.'); }
  /** The scene's second copy in another display style, built when first asked for and again after the main one was. */
  styledRoot(mode) {
    this._styled ||= new Map();
    let a = this._styled.get(mode);
    if (!a) this._styled.set(mode, a = { root: new THREE.Group(), gen: -1 });
    if (a.gen === this._gen) return a.root;
    const keep = { root: this.root, style: this.style, defGroups: this.defGroups, bb: this.bb, _matSet: this._matSet, _mats: this._mats, _matKey: this._matKey };
    Object.assign(this, { root: a.root, style: { ...this.style, mode }, _matSet: a.set, _mats: a.mats, _matKey: a.matKey });
    try { this.build(true); } finally {
      a.set = this._matSet; a.mats = this._mats; a.matKey = this._matKey;
      Object.assign(this, keep);
    }
    a.gen = this._gen;
    return a.root;
  }
  /**
   * 0.14 MW.156: draw the model from a saved camera into a 2-D canvas of any size (w × h CSS pixels at pr device pixels each), in the
   * display style `mode` ('' = the main view's), without the overlay. The main canvas is used and put back; call it before the main draw.
   */
  renderFloatTo(json, ctx2d, { w, h, pr = 1, mode = '' }) {
    const r = this.renderer, g = this.gl, main = r.getPixelRatio();
    const W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr));
    const sc = this._floatCam || (this._floatCam = new Camera());
    sc.set(json); sc.setSize(w, h); sc.clip(this.radius || 20);
    const tc = this.tcam;
    tc.matrix.fromArray(invert(sc.view()));
    tc.matrixWorldNeedsUpdate = true;
    tc.updateMatrixWorld(true);
    tc.projectionMatrix.fromArray(sc.proj());
    tc.projectionMatrixInverse.copy(tc.projectionMatrix).invert();
    const own = mode && mode !== this.style.mode ? this.styledRoot(mode) : null;
    const ground = this.ground.visible, ghost = this.ghost?.visible;
    const grow = W > g.width || H > g.height;
    if (own) { this.root.visible = false; this.scene.add(own); if (mode === 'wire') this.ground.visible = false; }
    if (this.ghost) this.ghost.visible = false;   // what Paste carries under the main pointer is not part of the model
    try {
      if (grow) r.setSize((Math.max(W, g.width) + 0.5) / main, (Math.max(H, g.height) + 0.5) / main, false);
      r.setViewport(0, 0, (W + 0.25) / main, (H + 0.25) / main);
      r.render(this.scene, tc);
      const c = ctx2d.canvas;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      ctx2d.drawImage(g, 0, g.height - H, W, H, 0, 0, W, H);   // the viewport starts at the bottom left
    } finally {
      if (own) { this.scene.remove(own); this.root.visible = true; this.ground.visible = ground; }
      if (this.ghost) this.ghost.visible = ghost;
      if (grow) r.setSize(this.w, this.h, false); else r.setViewport(0, 0, this.w, this.h);
    }
  }
  draw() {
    const t0 = this.onFrame ? performance.now() : 0;   // 0.13 MW.117: the Speed meter's hook; unset = one check
    const u = this.ui();
    this.softCheck?.();   // 0.14 MW.237: the Soften preview follows a model that changed under it
    const key = this.model.version + '|' + u.path.join('/') + '|' + JSON.stringify(this.style) + '|' + u.sel.map((s) => s.t + s.id).join(',') + '|' + this.c.bg + '|' + !!u.present + '|' + !!u.hideRest + '|' + !!u.showHidden + '|' + !!u.softDashed + '|' + (this.softRev || 0);
    if (key !== this.builtFor) { this.build(); this.builtFor = key; }
    if (this.meshEditState) this.buildMeshEdit();   // 0.7 MD.2: the mesh being edited
    if (this.curveEditState) this.buildCurveEdit();   // 0.7 MD.6: the curve being edited
    this.cam.clip(this.radius || 20);
    this.floats?.draw();   // 0.14 MW.156: floating views that are stale; before the others, which draw over the same canvas
    this.panes?.drawOthers();   // 0.9 RH.1: the other views of a four-view window are drawn first; the active one last, so it is what stays on the canvas
    const tc = this.tcam;
    tc.matrix.fromArray(invert(this.cam.view()));
    tc.matrixWorldNeedsUpdate = true;
    tc.updateMatrixWorld(true);
    tc.projectionMatrix.fromArray(this.cam.proj());
    tc.projectionMatrixInverse.copy(tc.projectionMatrix).invert();
    this.syncGhost(u.overlay?.ghost);
    this.syncBeams();   // 0.14 MW.597
    if (this._dashMats) for (const m of this._dashMats) m.scale = 1 / (this.cam.pixelSize() || 1);   // dashes keep their length in pixels
    // MW.716: far-off heavy objects are drawn with fewer triangles; only for this draw, so picks and pictures see the full ones.
    // Not while a section cut or box is on, in the wire or dashed looks, or for the object being edited.
    const lodBack = !this.clip.length && this.style.mode !== 'wire' && !u.softDashed
      ? this.lod?.apply((def) => (!!this.meshEditState && (def.mesh === this.meshEditState.mesh || def.shown === this.meshEditState.mesh)) || this.uvPreview?.defId === def.id) : null;
    try { this.drawScene(tc); } finally { lodBack?.(); }
    this.drawOverlay(u);
    this.onFrame?.(t0, performance.now());
  }

  /**
   * 0.13 MW.44: the red and cyan 3D view. `view.stereo = {on, strength, depth, tone}` is how you look, not part of `style` (a slider move must not
   * rebuild the meshes) and not saved: strength = the eye distance as a share of the usual (focus / 30), depth = the zero-offset distance as a
   * share of the distance to the orbit point, tone 'grey' | 'colour'. Needs a perspective camera; picking and the overlay keep using the middle camera.
   */
  stereoOn() { return !!(this.stereo && this.stereo.on && this.cam.persp); }
  drawScene(tc) {
    this.underlay?.();   // MW.534: the map under the model follows its square (map-under-mc.js)
    if (!this.stereoOn()) { this.renderer.render(this.scene, tc); return; }
    const st = this.stereo, focus = this.cam.distance * (Number.isFinite(st.depth) && st.depth > 0 ? st.depth : 1);
    const eyes = stereoEyes(this.cam, { focus, eye: focus / 30 * (Number.isFinite(st.strength) ? st.strength : 1) });
    this.stereoPass ||= new StereoPass(THREE, this.renderer);
    this.stereoPass.render(this.scene, tc, eyes, st.tone);
  }

  /**
   * The view as a PNG (0.4 1.7): `scale` 1 = its size on screen, 2 = twice it; the marks (dimensions, and in normal view
   * guides, the selection…) are drawn again at the new size, so they stay sharp. → Promise<Blob>.
   */
  png(scale = 1, type = 'image/png', quality = undefined) {   // i18n-ignore: a media type
    this.draw();
    const u = this.ui();
    return viewImage({
      renderer: this.renderer, scale, type, quality,
      render: () => { const g = this.ghost; if (g) g.visible = false; try { this.drawScene(this.tcam); } finally { if (g) g.visible = true; } },   // MW.211: a picture never shows what Paste carries
      drawOverlay: (g, pr) => {
        const over = this.over, dpr = this.dpr, tmp = document.createElement('canvas');
        tmp.width = g.canvas.width; tmp.height = g.canvas.height;
        this.over = tmp; this.dpr = pr;
        const hits = this.pinHits;
        try { this.drawOverlay(u); } finally { this.over = over; this.dpr = dpr; this.pinHits = hits; }
        g.drawImage(tmp, 0, 0);
      },
    });
  }

  /**
   * 0.14 MW.211: what Paste and Place carry under the pointer (overlay.ghost = {pv: place-preview.js's arrays, m: world
   * matrix}): its faces see-through in the selection tint, its edges solid, over the model. It is a part of this view's
   * scene only (not of the model, so never picked, snapped to, saved or rendered), kept while the same `pv` is carried
   * (a move only sets the matrix) and thrown away with the overlay.
   */
  syncGhost(ghost) {
    if (this.ghost && this.ghost.userData.pv !== ghost?.pv) {
      this.scene.remove(this.ghost);
      for (const o of this.ghost.children) { o.geometry.dispose(); o.material.dispose(); }
      this.ghost = null;
    }
    if (!ghost) return;
    if (!this.ghost) {
      const g = new THREE.Group();
      g.userData.pv = ghost.pv;
      g.matrixAutoUpdate = false;
      const part = (Type, array, material, order) => {
        if (!array.length) { material.dispose(); return; }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(array, 3));
        const o = new Type(geo, material);
        o.renderOrder = order;
        o.frustumCulled = false;
        g.add(o);
      };
      const see = { transparent: true, depthTest: false, depthWrite: false };
      part(THREE.Mesh, ghost.pv.tris, new THREE.MeshBasicMaterial({ ...see, opacity: 0.22, side: THREE.DoubleSide }), 900);
      part(THREE.LineSegments, ghost.pv.segs, new THREE.LineBasicMaterial({ ...see, opacity: 1 }), 901);
      this.ghost = g;
      this.scene.add(g);
    }
    for (const o of this.ghost.children) o.material.color.set(this.c.sel);
    this.ghost.matrix.fromArray(ghost.m);
    this.ghost.matrixWorldNeedsUpdate = true;
  }

  /**
   * 0.14 MW.597: a soft cone of light for each spotlight that is on, when the file's beams setting is on (model.beams = {on, haze, cap}).
   * Apex at the lamp, axis the lamp's aim, half-angle half the beam, as long as the first thing on the axis (a ray through this view's
   * own meshes) or the throw cap. Additive, depth-tested, no depth write, fading toward the rim and along the length. A part of this
   * view's scene only (not the model: never picked, snapped to, saved or rendered); built again only when the lamps, the setting or the
   * model changed. Pictures of the view (png) include it; rendered pictures have their own fog.
   */
  syncBeams() {
    const b = this.model.beams, on = !!(b && b.on && b.haze > 0);
    const spots = on ? [...this.model.lights.entries()].filter(([, L]) => L.kind === 'spot' && L.on) : [];
    const bg = new THREE.Color(this.c.bg), lightBg = 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b > 0.5;   // light sheet: light cannot add to white, so the haze is laid over it instead
    const sig = on && spots.length ? this.model.version + '|' + this.builtFor + '|' + lightBg + '|' + JSON.stringify([b, spots]) : '';
    if (sig === this._beamSig) return;
    this._beamSig = sig;
    if (this.beamGroup) {
      this.scene.remove(this.beamGroup);
      for (const o of this.beamGroup.children) { o.geometry.dispose(); o.material.dispose(); }
      this.beamGroup = null;
    }
    if (!sig) return;
    const g = new THREE.Group();
    this.beamGroup = g;
    const ray = new THREE.Raycaster(), meshes = [];
    this.root.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
    this.root.updateMatrixWorld(true);
    for (const [, L] of spots) {
      ray.set(new THREE.Vector3(...L.p), new THREE.Vector3(...L.dir).normalize());
      ray.far = b.cap;
      const hit = meshes.length ? ray.intersectObjects(meshes, false)[0] : null;
      const cone = beamCone(L, hit ? hit.distance : null, b.cap);
      if (!cone) continue;
      const rim = beamRing(cone, 48), pos = new Float32Array((rim.length + 1) * 3), tt = new Float32Array(rim.length + 1), idx = [];
      pos.set(cone.apex, 0);
      rim.forEach((p, i) => { pos.set(p, (i + 1) * 3); tt[i + 1] = 1; idx.push(0, 1 + i, 1 + ((i + 1) % rim.length)); });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('along', new THREE.BufferAttribute(tt, 1));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new THREE.ShaderMaterial({
        uniforms: { col: { value: new THREE.Color(cone.color).multiplyScalar(lightBg ? 0.8 : 1) }, k: { value: beamStrength(L, b.haze) * (lightBg ? 0.6 : 1) } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vT; attribute float along;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vT = along; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; varying float vT;\nvoid main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = k * 0.7 * pow(f, 1.2) * (1.0 - 0.6 * vT); gl_FragColor = vec4(col, a); }',
        transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: lightBg ? THREE.NormalBlending : THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 800; m.frustumCulled = false; m.raycast = () => {}; m.userData.beam = true;
      g.add(m);
    }
    this.scene.add(g);
  }

  /** model.bbox(def, m) for the overlay, kept until the model changes (it is drawn on every frame of a camera move). */
  boxOf(def, m = null) {
    const key = this.model.version + '|' + def.id + '|' + (m ? m.join(',') : '');
    this._boxes ||= new Map();
    if (!this._boxes.has(key)) { if (this._boxes.size > 64) this._boxes.clear(); this._boxes.set(key, m ? this.model.bbox(def, m) : this.model.bbox(def)); }
    return this._boxes.get(key);
  }

  // ---- the 2D overlay ----
  seg(a, b, vp) {
    // clip to the near plane before projecting, so lines through the eye still draw
    if (this.cam.persp) {
      const z = this.cam.axes().z, e = this.cam.eye, nearD = this.cam.near * 1.01;
      const da = -dot(sub(a, e), z), db = -dot(sub(b, e), z);
      if (da < nearD && db < nearD) return null;
      if (da < nearD) a = add(a, mul(sub(b, a), (nearD - da) / (db - da)));
      else if (db < nearD) b = add(b, mul(sub(a, b), (nearD - db) / (da - db)));
    }
    const A = this.cam.project(a, vp), B = this.cam.project(b, vp);
    return A && B ? [A, B] : null;
  }
  /** MW.534: the credit line of the map that is shown, bottom left of the view, wrapped so none of it is cut off. */
  drawCredit(g) {
    const w = this.over.width / this.dpr, h = this.over.height / this.dpr, max = Math.max(80, w - 16);
    g.save();
    g.font = '11px system-ui, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const lines = [''];
    for (const word of this.credit.split(' ')) {
      const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
      if (lines.at(-1) && g.measureText(next).width > max) lines.push(word); else lines[lines.length - 1] = next;
    }
    const bw = Math.min(max, Math.max(...lines.map((l) => g.measureText(l).width))) + 8, bh = lines.length * 14 + 4;
    g.globalAlpha = 0.85; g.fillStyle = this.c.bg; g.fillRect(4, h - 4 - bh, bw, bh);
    g.globalAlpha = 1; g.fillStyle = this.c.ink;
    lines.forEach((l, i) => g.fillText(l, 8, h - 4 - bh + 13 + i * 14, max));
    g.restore();
  }
  drawOverlay(u) {
    const g = this.over.getContext('2d');
    // clear the whole canvas in its own pixels first, whatever transform or size was left from before
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.over.width, this.over.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.credit) this.drawCredit(g);   // MW.534: the map's credit line, on screen and on pictures of the view
    const vp = this.cam.viewProj();
    const ctx = this.model.context(u.path) || this.model.context([]);
    const line = (a, b, color, width = 1.5, dash = null) => {
      const s = this.seg(a, b, vp);
      if (!s) return;
      g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []);
      g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); g.stroke();
    };
    // the open group's box
    if (u.path.length && !u.present) {
      const bb = this.boxOf(ctx.def, ctx.m);
      if (bb) this.box(bb, (a, b) => line(a, b, this.c.ink2, 1, [4, 4]));
    }
    // guide points
    if (u.guidesOn !== false && !u.present) for (const gp of this.model.guides.values()) if (gp.kind === 'point') this.cross(g, this.cam.project(gp.p, vp), this.c.ink2);
    // dimensions (on top of everything: they are notes about the model)
    if (u.dimsOn !== false) for (const dm of this.model.dims?.values() || []) this.drawDim(g, dimLayout(this.model, dm, this.cam, vp), this.c.ink, 1.25);
    // 0.14 MW.466: pinned sizes of the placements in the open context (notes, like dimensions: no geometry, nothing snaps to them)
    this.pinHits = [];
    if (u.pinsOn !== false) this.drawPins(g, ctx, vp, u);
    // section planes (0.4 M7): an outline with arrows toward the side cut away; not in presentation view
    if (!u.present && this.model.sectionView?.planes !== false) for (const [id, s] of this.model.sections || []) { const on = id === this.model.activeSection && !this.boxPlanes; this.drawSection(g, sectionLayout(this.model, s), on ? this.c.section : this.c.ink2, on ? 1.75 : 1.25, vp); }
    // 0.14 MW.317: the section box's edges (dashed), with handles while its tool is the one in use
    if (!u.present && this.model.sectionBox && this.model.sectionBox.on) drawSectionBox(this, g, this.model.sectionBox, vp, u.overlay?.sbox || null);
    // the app's own marks (0.5 RC.11 (d): ModelCraft's lamps), not in presentation view: drawExtra(g, project, colours)
    if (!u.present && this.drawExtra) this.drawExtra(g, (p) => this.cam.project(p, vp), this.c);
    // selection
    if (!u.present) this.drawSel(g, u.sel, ctx, line, this.c.sel, 2.5);
    // the Line up card's one shape that stays: its box again, thicker, in a second colour
    if (!u.present && u.anchor != null) this.drawSel(g, [{ t: 'i', id: u.anchor }], ctx, (a, b, color) => line(a, b, color, 3.5), this.c.magenta || this.c.section, 3.5);
    // presentation view: a tool's own preview still draws (so drawing works), its inference marks and tips do not
    const o = u.present && u.overlay ? { ...u.overlay, marker: null, tip: null, hover: null } : u.overlay;
    if (!o) return;
    // a tool's preview: ends are plain world points ({kind: 'ang', o, a, b, off}, {kind: 'rad'|'dia', c: {p, r, n}, off}, or {a, b, off})
    if (o.section) this.drawSection(g, sectionLayout(this.model, o.section), this.c.sel, 1.5, vp, true);
    for (const d of o.dims || []) this.drawDim(g, dimLayout({ dimEnds: (x) => (x.kind === 'ang' ? [x.o, x.a, x.b] : [x.a, x.b]) }, d, this.cam, vp), this.c.sel, 1.5);
    if (o.hover) this.drawSel(g, [o.hover], ctx, line, this.c.sel, 1.5, true);
    if (o.many) this.drawSel(g, o.many, ctx, line, this.c.red, 2.5);
    if (o.faces) {
      g.fillStyle = this.c.sel; g.globalAlpha = 0.22; g.setLineDash([]);
      for (const [a, b, c] of o.faces) {
        const A = this.cam.project(a, vp), B = this.cam.project(b, vp), C = this.cam.project(c, vp);
        if (!A || !B || !C) continue;
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
    if (o.poly) for (let i = 0; i < o.poly.length; i++) line(o.poly[i], o.poly[(i + 1) % o.poly.length], o.polyKind ? this.color(o.polyKind) : this.c.ink, 1.5);
    for (const l of o.lines || []) line(l.a, l.b, this.color(l.kind), l.dash ? 1.25 : 2, l.dash ? [6, 4] : null);
    for (const p of o.points || []) this.cross(g, this.cam.project(p, vp), this.c.ink2);
    // a curve's points while it is edited (M27): squares, the one under the pointer filled
    (o.grips || []).forEach((p, i) => {
      const s = this.cam.project(p, vp);
      if (!s) return;
      g.setLineDash([]); g.lineWidth = 1.5; g.strokeStyle = this.c.sel; g.fillStyle = i === o.hotGrip ? this.c.sel : this.c.bg;
      g.fillRect(s[0] - 4.5, s[1] - 4.5, 9, 9); g.strokeRect(s[0] - 4.5, s[1] - 4.5, 9, 9);
    });
    if (o.rect) {
      const r = o.rect;
      g.strokeStyle = this.c.ink; g.lineWidth = 1; g.setLineDash(r.crossing ? [6, 4] : []);
      g.fillStyle = this.c.sel; g.globalAlpha = 0.08;
      g.fillRect(Math.min(r.x0, r.x1), Math.min(r.y0, r.y1), Math.abs(r.x1 - r.x0), Math.abs(r.y1 - r.y0));
      g.globalAlpha = 1;
      g.strokeRect(Math.min(r.x0, r.x1) + 0.5, Math.min(r.y0, r.y1) + 0.5, Math.abs(r.x1 - r.x0), Math.abs(r.y1 - r.y0));
    }
    if (o.lasso && o.lasso.length > 1) {   // 0.14: Lasso select: the loop so far (screen points), closed with a dashed line back to the start
      g.strokeStyle = this.c.ink; g.lineWidth = 1.5; g.setLineDash([]);
      g.beginPath(); g.moveTo(o.lasso[0][0], o.lasso[0][1]);
      for (let i = 1; i < o.lasso.length; i++) g.lineTo(o.lasso[i][0], o.lasso[i][1]);
      g.stroke();
      g.setLineDash([5, 4]); g.beginPath(); g.moveTo(o.lasso.at(-1)[0], o.lasso.at(-1)[1]); g.lineTo(o.lasso[0][0], o.lasso[0][1]); g.stroke(); g.setLineDash([]);
    }
    if (o.brush) {
      // MD.7: the sculpt brush, a circle round the pointer (dashed when it is off the mesh; magenta when it takes away)
      const b = o.brush;
      g.setLineDash(b.off ? [4, 4] : []); g.lineWidth = 1.5; g.strokeStyle = b.invert ? this.c.magenta || this.c.red : this.c.sel;
      g.beginPath(); g.arc(b.x, b.y, Math.max(2, b.r), 0, Math.PI * 2); g.stroke();
      g.globalAlpha = 0.5; g.beginPath(); g.arc(b.x, b.y, Math.max(1, b.r * (b.inner ?? 0.5)), 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      g.setLineDash([]);
    }
    if (o.marker) {
      const s = this.cam.project(o.marker.p, vp);
      if (s) this.markerAt(g, s, o.marker.kind);
    }
    if (o.tip && u.mouse) {
      g.setLineDash([]);
      g.font = '600 12px Archivo, system-ui, sans-serif';
      const w = g.measureText(o.tip).width + 10;
      let x = u.mouse.x + 16, y = u.mouse.y + 18;
      if (x + w > this.w - 4) x = u.mouse.x - w - 12;
      if (y + 20 > this.h - 4) y = u.mouse.y - 28;
      g.fillStyle = this.c.bg; g.strokeStyle = this.c.ink; g.lineWidth = 1;
      g.fillRect(x, y, w, 19); g.strokeRect(x + 0.5, y + 0.5, w - 1, 18);
      g.fillStyle = this.c.ink; g.fillText(o.tip, x + 5, y + 13.5);
    }
  }
  /** A dimension: extension lines, the dimension line with ticks at its ends, and its length in a box. */
  drawDim(g, l, color, width) {
    const vp = this.cam.viewProj();
    g.setLineDash([]); g.strokeStyle = color; g.lineWidth = width;
    if (l.kind === 'rad' || l.kind === 'dia' || l.kind === 'ang') { this.drawDimRound(g, l, color, width, vp); return; }
    if (l.kind === 'lead') { this.drawLeader(g, l, color, width); return; }
    for (const [p, q] of [[l.pa, l.qa], [l.pb, l.qb]]) {
      const s = this.seg(p, q, vp);
      if (!s) continue;
      // a small gap at the measured point, and a short run past the dimension line
      const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], n = Math.hypot(dx, dy);
      if (n < 1) continue;
      const ux = dx / n, uy = dy / n, gap = Math.min(4, n / 3);
      g.beginPath(); g.moveTo(s[0][0] + ux * gap, s[0][1] + uy * gap); g.lineTo(s[1][0] + ux * 5, s[1][1] + uy * 5); g.stroke();
    }
    if (!l.A || !l.B) return;
    const s = this.seg(l.qa, l.qb, vp);
    if (!s) return;
    g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); g.stroke();
    // architectural ticks: short slashes at 45° across each end
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], n = Math.hypot(dx, dy) || 1;
    const tx = (dx - dy) / n * 4.5, ty = (dy + dx) / n * 4.5;
    g.lineWidth = width + 0.75;
    for (const e of s) { g.beginPath(); g.moveTo(e[0] - tx, e[1] - ty); g.lineTo(e[0] + tx, e[1] + ty); g.stroke(); }
    const text = formatLength(l.L, this.model.units), b = dimTextBox(l.M, text);
    // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
    g.font = `600 ${dimTextSize()}px Archivo, system-ui, sans-serif`;
    g.fillStyle = this.c.bg; g.fillRect(b.x, b.y, b.w, b.h);
    g.lineWidth = 1; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, l.M[0], b.y + b.h * 0.7); g.textAlign = 'start';
  }
  /** 0.14 MW.466: each pinned size: a thin line along that side of the object's own box, end ticks, the value in the model's units. */
  drawPins(g, ctx, vp, u) {
    const offTags = this.model.hiddenTags ? this.model.hiddenTags() : new Set();
    for (const [iid, inst] of ctx.def.insts) {
      if (!inst.pins || !inst.pins.length || inst.hidden || (inst.tag && offTags.has(inst.tag))) continue;
      const d = this.model.def(inst.def);
      if (!d || d.mesh && !d.shown) continue;
      const bb = this.boxOf(d);
      for (const l of pinLines(inst, bb, ctx.m)) {
        const s = this.seg(l.a, l.b, vp);
        if (!s) continue;
        const col = this.c.ink;
        g.setLineDash([]); g.strokeStyle = col; g.lineWidth = 1;
        g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); g.stroke();
        // end ticks lean away from the box, in the picture
        const o = this.cam.project(add(l.a, mul(l.out, Math.max(l.value, 1e-9) * 0.04)), vp), a0 = s[0];
        let tx = o ? o[0] - a0[0] : 0, ty = o ? o[1] - a0[1] : -1;
        const tn = Math.hypot(tx, ty) || 1; tx = tx / tn * 5; ty = ty / tn * 5;
        for (const e of s) { g.beginPath(); g.moveTo(e[0] - tx, e[1] - ty); g.lineTo(e[0] + tx, e[1] + ty); g.stroke(); }
        const mid = [(s[0][0] + s[1][0]) / 2 + tx * 2.2, (s[0][1] + s[1][1]) / 2 + ty * 2.2];
        const text = formatLength(l.value, this.model.units), b = dimTextBox(mid, text);
        // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
        g.font = `600 ${dimTextSize()}px Archivo, system-ui, sans-serif`;
        g.fillStyle = this.c.bg; g.fillRect(b.x, b.y, b.w, b.h);
        g.lineWidth = 1; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
        g.fillStyle = col; g.textAlign = 'center'; g.fillText(text, mid[0], b.y + b.h * 0.7); g.textAlign = 'start';
        this.pinHits.push({ x: b.x, y: b.y, w: b.w, h: b.h, id: iid, path: u.path.slice(), axis: l.axis, text });
      }
    }
  }
  /** The pinned size under a point (CSS pixels of the view): {id, path, axis} or null. */
  pinHit(x, y) {
    for (let i = (this.pinHits || []).length - 1; i >= 0; i--) { const h = this.pinHits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
    return null;
  }
  /** 0.14 MW.416: Leader text: the line from its point to the words, the end mark at the point, the words in a box facing the viewer. */
  drawLeader(g, l, color, width) {
    if (!l.A || !l.B) return;
    const text = l.text || '', b = dimTextBox(l.B, text);
    g.setLineDash([]); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(l.A[0], l.A[1]); g.lineTo(l.B[0], l.B[1]); g.stroke();
    const dx = l.B[0] - l.A[0], dy = l.B[1] - l.A[1], n = Math.hypot(dx, dy);
    if (l.end === 'dot') { g.beginPath(); g.arc(l.A[0], l.A[1], 3.5, 0, Math.PI * 2); g.fill(); }
    else if (l.end !== 'none' && n >= 1) {
      const ux = dx / n, uy = dy / n;
      g.beginPath(); g.moveTo(l.A[0], l.A[1]); g.lineTo(l.A[0] + ux * 11 - uy * 4, l.A[1] + uy * 11 + ux * 4); g.lineTo(l.A[0] + ux * 11 + uy * 4, l.A[1] + uy * 11 - ux * 4); g.closePath(); g.fill();
    }
    // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
    g.font = `600 ${dimTextSize()}px Archivo, system-ui, sans-serif`;
    g.fillStyle = this.c.bg; g.fillRect(b.x, b.y, b.w, b.h);
    g.lineWidth = 1; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, l.B[0], b.y + b.h * 0.7); g.textAlign = 'start';
  }
  /** A section plane's outline, its four arrows (toward the side it cuts away) and a light fill. */
  drawSection(g, l, color, width, vp, dashed = false) {
    const S = l.corners.map((p) => this.cam.project(p, vp));
    if (S.some((x) => !x)) return;
    g.setLineDash(dashed ? [6, 4] : []); g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); S.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]))); g.closePath();
    g.globalAlpha = 0.06; g.fillStyle = color; g.fill(); g.globalAlpha = 1; g.stroke();
    g.setLineDash([]);
    for (const [a, b] of l.arrows) {
      const A = this.cam.project(a, vp), B = this.cam.project(b, vp);
      if (!A || !B) continue;
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
      const dx = A[0] - B[0], dy = A[1] - B[1], n = Math.hypot(dx, dy);
      if (n < 4) continue;
      const ux = dx / n, uy = dy / n;
      g.fillStyle = color;
      g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(B[0] + ux * 8 - uy * 3.5, B[1] + uy * 8 + ux * 3.5); g.lineTo(B[0] + ux * 8 + uy * 3.5, B[1] + uy * 8 - ux * 3.5); g.closePath(); g.fill();
    }
  }
  /** A radius, diameter or angle dimension (0.4 M5): its lines and arc, filled arrowheads, and its text in a box. */
  drawDimRound(g, l, color, width, vp) {
    const P = (p) => this.cam.project(p, vp);
    const path = (pts) => { const s = pts.map(P); if (s.some((x) => !x)) return; g.beginPath(); g.moveTo(s[0][0], s[0][1]); for (const q of s.slice(1)) g.lineTo(q[0], q[1]); g.stroke(); };
    g.lineWidth = Math.max(1, width - 0.5);
    for (const [a, b] of l.lines) path([a, b]);
    g.lineWidth = width;
    if (l.arc?.length) path(l.arc);
    g.fillStyle = color;
    for (const [tip, from] of l.arrows) {
      const A = P(tip), B = P(from);
      if (!A || !B) continue;
      const dx = B[0] - A[0], dy = B[1] - A[1], n = Math.hypot(dx, dy);
      if (n < 1) continue;
      const ux = dx / n, uy = dy / n, k = 9, h = 3.2;
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(A[0] + ux * k - uy * h, A[1] + uy * k + ux * h); g.lineTo(A[0] + ux * k + uy * h, A[1] + uy * k - ux * h); g.closePath(); g.fill();
    }
    if (!l.M) return;
    const text = dimText(l, (m) => formatLength(m, this.model.units)), b = dimTextBox(l.M, text);
    // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
    g.font = `600 ${dimTextSize()}px Archivo, system-ui, sans-serif`;
    g.fillStyle = this.c.bg; g.fillRect(b.x, b.y, b.w, b.h);
    g.lineWidth = 1; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, l.M[0], b.y + b.h * 0.7); g.textAlign = 'start';
  }
  markerAt(g, s, kind) {
    const col = this.color(kind);
    g.setLineDash([]); g.lineWidth = 2; g.strokeStyle = col; g.fillStyle = col;
    const [x, y] = s;
    g.beginPath();
    if (kind === 'end' || kind === 'mid' || kind === 'center' || kind === 'origin' || kind === 'guidept') { g.arc(x, y, 5.5, 0, Math.PI * 2); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; g.stroke(); }
    else if (kind === 'edge' || kind === 'guide') { g.rect(x - 4.5, y - 4.5, 9, 9); g.stroke(); }
    else if (kind === 'face') { g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.stroke(); }
    else { g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  }
  cross(g, s, color) {
    if (!s) return;
    g.setLineDash([]); g.strokeStyle = color; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(s[0] - 5, s[1] - 5); g.lineTo(s[0] + 5, s[1] + 5); g.moveTo(s[0] + 5, s[1] - 5); g.lineTo(s[0] - 5, s[1] + 5); g.stroke();
  }
  box(bb, ln) {
    const c = (i) => [i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]];
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) ln(c(a), c(b));
  }
  drawSel(g, sel, ctx, line, color, width, dashed = false) {
    const def = ctx.def;
    for (const s of sel) {
      if (!s) continue;
      if (s.t === 'e') {
        const e = def.edges.get(s.id);
        if (e) line(apply(ctx.m, def.verts.get(e.a)), apply(ctx.m, def.verts.get(e.b)), color, width, dashed ? [5, 3] : null);
      } else if (s.t === 'f' && dashed) {
        const f = def.faces.get(s.id);
        if (f) for (const l of f.loops) for (let i = 0; i < l.length; i++) line(apply(ctx.m, def.verts.get(l[i])), apply(ctx.m, def.verts.get(l[(i + 1) % l.length])), color, width, [5, 3]);
      } else if (s.t === 'i') {
        const inst = def.insts.get(s.id);
        if (!inst) continue;
        const d = this.model.def(inst.def);
        const m = mmul4(ctx.m, inst.m);
        const bbLocal = this.boxOf(d);
        if (!bbLocal) continue;
        // the instance's own box, transformed (so a rotated group shows a rotated box)
        const c = (i) => apply(m, [i & 1 ? bbLocal.max[0] : bbLocal.min[0], i & 2 ? bbLocal.max[1] : bbLocal.min[1], i & 4 ? bbLocal.max[2] : bbLocal.min[2]]);
        for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) line(c(a), c(b), color, dashed ? 1.25 : 2, dashed ? [5, 3] : null);
      } else if (s.t === 's') {
        const sp = this.model.sections?.get(s.id);
        if (sp) this.drawSection(g, sectionLayout(this.model, sp), color, dashed ? 1.5 : 2.5, this.cam.viewProj(), dashed);
      } else if (s.t === 'd') {
        const dm = this.model.dims?.get(s.id);
        if (dm) this.drawDim(g, dimLayout(this.model, dm, this.cam), color, dashed ? 1.5 : 2);
      } else if (s.t === 'v') {   // 0.13 MW.10: a corner picked with the selection filter: a ball (a ring while only hovered)
        const q = this.cam.project(s.p);
        if (!q) continue;
        g.setLineDash([]); g.lineWidth = width; g.strokeStyle = color; g.fillStyle = color;
        g.beginPath(); g.arc(q[0], q[1], dashed ? 6 : 5, 0, Math.PI * 2); if (dashed) g.stroke(); else g.fill();
      } else if (s.t === 'g') {
        const gd = this.model.guides.get(s.id);
        if (!gd) continue;
        if (gd.kind === 'point') this.cross(g, this.cam.project(gd.p), color);
        else { const L = (this.radius || 30) * 4; line(add(gd.p, mul(gd.d, -L)), add(gd.p, mul(gd.d, L)), color, width, [8, 4]); }
      }
    }
  }
  snapshot() { this.draw(); return this.gl.toDataURL('image/png'); }
}

function mmul4(a, b) {
  const r = new Array(16);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + rr] * b[c * 4 + k]; r[c * 4 + rr] = s; }
  return r;
}
export { bboxAdd };

/** MD.5: a face's stretch (0 none … 1 a lot) as a colour: blue through green to the layer red. */
function stretchColor(x, out, [a, b, r]) {
  const t = Math.max(0, Math.min(1, x || 0));
  return t < 0.5 ? out.copy(a).lerp(b, t * 2) : out.copy(b).lerp(r, (t - 0.5) * 2);
}

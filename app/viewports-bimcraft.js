/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewports-bimcraft.js — the Multi-view interface style's four views of the model (0.12 FX.306, 2026-11-29; modelled on ModelCraft's
 * viewports-mc.js). The style (assets/workspaces/rhino.ccworkspace.json, block "viewports") calls the adapter's viewports.set('four') on
 * entering and set('single') on leaving (workspace-bimcraft.js).
 *
 * Four panes in a 2 x 2 grid: Top and Perspective over Front and Right. ONE is active and is the app's real view: the 3D canvas's wrapper
 * (.bc-canvas: the canvas and the measure labels over it) is moved into its quadrant, so picking, measuring, sections, the view cube and every
 * key work as in a single view. The other three are plain 2D canvases filled by the viewer's own renderer: the scene is drawn into an
 * off-screen render target through a camera of that pane (Top, Front, Right = Viewer3D.view() presets, fitted to the model; Perspective = the
 * camera the view had), read back and put on the pane's canvas. They redraw when the viewer renders (Viewer3D.onRender, chained), at most five
 * times a second. A click or Enter on a pane makes it the active one (cameras swap). All four are perspective, as the app's own presets are.
 *
 * The 3D view only: while a plan, a drawing, a Revit card or a folder report is the view (or the plan sits beside the 3D view: Tile Views),
 * the area stays ONE view and splits again when the 3D view comes back (the wish is kept). set('single') gives back the camera the view had
 * before and removes every node and style.
 *
 *   createViewports({ stage, getView, getCanvas, t })  -> { set, activate, get layout/views/active, names }
 *   window.bimcraftViewports = { layout: 'four'|'single', views: 4|1, active, activate(i) }   (tests)
 */
import * as THREE from 'three';

export const PANES = ['top', 'persp', 'front', 'right'];
const GAP = 4, EVERY = 200;
const VIEW_OF = { top: 'top', front: 'front', right: 'side' };   // Viewer3D.view(name)

export function createViewports({ stage, getView, getCanvas, t = (k) => k }) {
  const name = (k) => t('ui.vp.' + k);
  let wanted = 'single', shown = false, view = null, hook = null, prevHook = null;
  let active = 1, home = null;
  const saved = new Array(4).fill(null);
  let panes = [], frame = null, labels = [], ro = null, obs = null, obsHidden = null, timer = 0, poll = 0;
  let rt = null, rtW = 0, rtH = 0, last = 0, trail = 0;

  // ---- the camera, as data (this viewer has one perspective camera and orbit controls) ----
  const snap = (v) => { const c = v.camera; return { pos: c.position.toArray(), up: c.up.toArray(), target: v.controls.target.toArray(), near: c.near, far: c.far, fov: c.fov }; };
  function apply(v, s) {
    const c = v.camera;
    c.up.fromArray(s.up); c.position.fromArray(s.pos); c.near = s.near; c.far = s.far; c.fov = s.fov; c.updateProjectionMatrix();
    v.controls.target.fromArray(s.target);
    c.lookAt(v.controls.target); v.controls.update(); v.render();
  }
  /** Top, Front, Right: the viewer's own presets, then the camera it had comes back. */
  function fitted(v, key, homeCam) {
    v.view(VIEW_OF[key]); const s = snap(v); apply(v, homeCam); return s;
  }
  function paneCamera(s, aspect) {
    const c = new THREE.PerspectiveCamera(s.fov, aspect, s.near, s.far);
    c.up.fromArray(s.up); c.position.fromArray(s.pos); c.lookAt(new THREE.Vector3().fromArray(s.target)); c.updateMatrixWorld(true);
    return c;
  }

  // ---- is the 3D view what is on screen? ----
  const is3d = (v) => {
    const wrap = getCanvas();
    return !!v && !!wrap && !wrap.hidden && !stage.querySelector(':scope > .bc-plan:not([hidden]), :scope > .bc-dwg:not([hidden])');
  };

  // ---- the drawing area ----
  function area() {
    const cs = getComputedStyle(stage), px = (n) => parseFloat(cs.getPropertyValue(n)) || 0;
    const l = px('--ws-sl'), r = px('--ws-sr'), tp = px('--ws-st') + px('--ws-vt'), b = px('--ws-sb') + px('--ws-vb');
    return { x: l, y: tp, w: Math.max(1, (stage.clientWidth || 1) - l - r), h: Math.max(1, (stage.clientHeight || 1) - tp - b) };
  }
  function rects() {
    const A = area(), w = Math.max(1, Math.floor((A.w - GAP) / 2)), h = Math.max(1, Math.floor((A.h - GAP) / 2));
    return PANES.map((_, i) => ({ x: A.x + (i % 2) * (w + GAP), y: A.y + Math.floor(i / 2) * (h + GAP), w, h }));
  }
  // !important: a layout pins the canvases with !important too (.ws-stage > .ws-fill)
  const place = (n, r) => { n.style.setProperty('inset', 'auto', 'important'); for (const [k, v] of [['left', r.x], ['top', r.y], ['width', r.w], ['height', r.h]]) n.style.setProperty(k, v + 'px', 'important'); };
  const unplace = (n) => { for (const k of ['left', 'top', 'width', 'height', 'right', 'bottom', 'inset']) n.style.removeProperty(k); };

  function layoutAll() {
    if (!shown) return;
    const R = rects(), gl = getCanvas();
    place(gl, R[active]);
    for (const p of panes) place(p.box, R[p.i]);
    place(frame, R[active]);
    labels.forEach((l, i) => { l.style.left = R[i].x + 8 + 'px'; l.style.top = R[i].y + 6 + 'px'; });
  }
  function build() {
    teardown();
    frame = document.createElement('div'); frame.className = 'vp3-frame'; stage.append(frame);
    for (let i = 0; i < 4; i++) { const l = document.createElement('div'); l.className = 'vp3-label'; l.textContent = name(PANES[i]); l.dataset.pane = PANES[i]; stage.append(l); labels.push(l); }
    for (let i = 0; i < 4; i++) {
      const box = document.createElement('div'); box.className = 'vp3-pane'; box.dataset.pane = PANES[i]; box.setAttribute('role', 'button'); box.tabIndex = 0;
      box.setAttribute('aria-label', t('ui.vp.activate', { view: name(PANES[i]) }));
      const canvas = document.createElement('canvas'); box.append(canvas);
      box.addEventListener('pointerdown', (e) => { e.preventDefault(); activate(i); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(i); } });
      stage.append(box);
      panes.push({ i, box, canvas, ctx: canvas.getContext('2d') });
    }
    syncActive();
  }
  function teardown() { for (const p of panes) p.box.remove(); for (const l of labels) l.remove(); frame?.remove(); frame = null; panes = []; labels = []; }
  function syncActive() {
    for (const p of panes) p.box.hidden = p.i === active;
    labels.forEach((l, i) => l.classList.toggle('is-active', i === active));
    layoutAll();
  }

  // ---- the three other panes ----
  function paint(p) {
    const w = Math.max(1, Math.round(p.box.clientWidth)), h = Math.max(1, Math.round(p.box.clientHeight)), r = view.renderer;
    if (!rt || rtW !== w || rtH !== h) {
      rt?.dispose(); rtW = w; rtH = h;
      rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, depthBuffer: true, stencilBuffer: true });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
    }
    if (p.canvas.width !== w || p.canvas.height !== h) { p.canvas.width = w; p.canvas.height = h; }
    const buf = new Uint8Array(w * h * 4), was = r.getRenderTarget();
    r.setRenderTarget(rt); r.render(view.scene, paneCamera(saved[p.i], w / h)); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); r.setRenderTarget(was);
    const img = p.ctx.createImageData(w, h), row = w * 4;
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);   // the target is upside down
    p.ctx.putImageData(img, 0, 0);
  }
  function drawOthers(force) {
    if (!shown || !view) return;
    const now = performance.now();
    if (!force && now - last < EVERY) { if (!trail) trail = setTimeout(() => { trail = 0; drawOthers(true); }, EVERY - (now - last) + 10); return; }
    last = now;
    for (const p of panes) { if (p.i === active || !saved[p.i]) continue; try { paint(p); } catch (e) { console.warn('BimCraft views:', e?.message || e); } }
  }

  // ---- begin / end ----
  function begin(v) {
    view = v; home = snap(v); saved[1] = home;
    for (const i of [0, 2, 3]) saved[i] = fitted(v, PANES[i], home);
    active = 1; shown = true;
    stage.classList.add('vp3-four');
    build();
    ro = new ResizeObserver(() => { layoutAll(); view.resize(); }); ro.observe(stage);
    obs = new MutationObserver(layoutAll); obs.observe(stage, { attributes: true, attributeFilter: ['style', 'class'] });
    prevHook = v.onRender;
    hook = () => { prevHook?.(); if (shown && view === v) drawOthers(); };
    v.onRender = hook;
    v.resize(); v.render(); setTimeout(() => drawOthers(true), 0);
  }
  /** restore: give the view the camera it had before (a mode change does its own camera, so it passes false). */
  function end(restore = true) {
    if (!shown) return;
    shown = false;
    clearTimeout(trail); trail = 0;
    ro?.disconnect(); ro = null; obs?.disconnect(); obs = null;
    if (view && view.onRender === hook) view.onRender = prevHook;
    teardown();
    stage.classList.remove('vp3-four');
    const gl = getCanvas(); if (gl) unplace(gl);
    rt?.dispose(); rt = null;
    if (restore && view && home && active !== 1) apply(view, home);
    active = 1;
    view?.resize(); view?.render();
  }
  function activate(i) {
    if (!shown || i === active || i < 0 || i > 3) return;
    saved[active] = snap(view);
    active = i; apply(view, saved[i]);
    syncActive(); view.resize(); view.render(); drawOthers(true);
  }

  function sync() {
    if (wanted !== 'four') return;
    const v = getView();
    const want = !!v && is3d(v);
    if (shown && (!want || v !== view)) end(true);
    if (want && !shown) begin(v);
  }
  function set(next) {
    wanted = next === 'four' ? 'four' : 'single';
    if (wanted === 'four') {
      obsHidden ||= new MutationObserver(sync);
      obsHidden.observe(stage, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
      poll ||= setInterval(sync, 500);
      sync();
    } else {
      end(true); obsHidden?.disconnect(); clearInterval(poll); poll = 0;
    }
  }

  const api = { set, activate, sync, get layout() { return shown ? 'four' : 'single'; }, get wanted() { return wanted; }, get views() { return shown ? 4 : 1; }, get active() { return active; }, names: PANES };
  return api;
}

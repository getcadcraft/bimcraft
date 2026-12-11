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
 * The panes themselves are the shared viewports-four.js (source lib/viewports/); this file is what is BimCraft's own.
 *
 *   createViewports({ stage, getView, getCanvas, t })  -> { set, activate, get layout/views/active, names }
 *   window.bimcraftViewports = { layout: 'four'|'single', views: 4|1, active, activate(i) }   (tests)
 */
import * as THREE from 'three';
import { PANES, createPanes } from './viewports-four.js';

export { PANES };
const VIEW_OF = { top: 'top', front: 'front', right: 'side' };   // Viewer3D.view(name)

export function createViewports({ stage, getView, getCanvas, t }) {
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

  return createPanes({
    THREE, label: 'BimCraft', stage, getView, getCanvas, t, snap, apply, fitted, paneCamera, is3d,
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-3d.js — a saved 3D view as a picture on a sheet (0.14 MW.353). The sheet keeps the view's name and a box size; no pixels are kept in the
 * file. When a sheet is drawn, printed or saved, the 3D view is drawn with the saved camera, look and time into the viewer's own canvas, read back
 * in the same task, and the live view (camera, look, time, size) is put back and drawn again before the browser paints.
 *
 *   views3dSheet({ viewer, views, C, phased, crop, explode, section }) → [{ ref, title, picture(wMm, hMm) → { image, w, h, href } | null }]   (input.views3d of res-sheets.js)
 *   explode(spec|null) (0.14 MW.346, explode-ui.js forPicture): the view's own exploded view, not the one on screen
 *   section(cut|null) → back() (MW.911, sectionPicture): the viewer is cut as the view kept it (or not at all); picture() says uncut: true when it could not be
 *   pictureSize(wMm, hMm) → [w, h]   150 dpi, the longest side at most 4096 px
 *   lines(wMm, hMm) (0.16 MW.1631, view3d-lines.js) → { lines, fills, tris, uncut } | { tooBig: triangles } | null   the same view as a line drawing
 */
import * as THREE from 'three';
import { fromIfcPoint, fromIfcDir } from './bcf.js';
import { cleanSection } from './views-bim.js';
import { view3dLines } from './view3d-lines.js';
import { viewDisplay } from './view-exposure.js';   // MW.1789
import { projectBox } from './issue-markups.js';   // MW.1659

/** MW.1631: above this many triangles the sheet keeps the picture and says so (timed: see docs/market-builds/MW.1631-log.md). */
export const LINE_LIMIT = 200000;

export function pictureSize(wMm, hMm) {
  const k = Math.min(150 / 25.4, 4096 / Math.max(wMm, hMm));
  return [Math.max(1, Math.round(wMm * k)), Math.max(1, Math.round(hMm * k))];
}

/**
 * MW.911: cuts the viewer for one picture: the saved view's own plane or box, or none. Only the viewer is touched (not the page's
 * cut, panel or grips); the outline and grips stay off the picture. → back() restoring the viewer's clipping, or null when there
 * was nothing to change. Throws when the view's cut cannot be applied.
 */
export const sectionPicture = (v) => (saved) => {
  if (saved && v.box.isEmpty()) throw new Error('no model to cut');   // i18n-ignore: a console note
  if (!saved && !v.section && !v.grips) return null;
  const live = { section: v.section, spec: v.clipSpec, groups: v.clipGroups, frame: v.sectionFrame, turn: v.sectionTurn || 0, grips: v.grips, hover: v.gripHover };
  const back = () => {
    if (v.sectionFrame) { v.sectionFrame.geometry.dispose(); v.sectionFrame.material.dispose(); v.sectionFrame.removeFromParent(); }
    v.sectionFrame = live.frame; if (live.frame) live.frame.visible = true;
    v.setSectionTurn(live.turn);
    v.section = live.section; v.clipSpec = live.spec; v.clipGroups = live.groups;
    v.setClip(live.section ? live.section.planes || [live.section.plane] : []);
    v.setGrips(live.grips, live.hover);
  };
  v.sectionFrame = null; if (live.frame) live.frame.visible = false;   // kept aside, not disposed
  try {
    v.setGrips(null);
    let cut = null;
    if (saved) {
      v.setSectionTurn(saved.turn || 0);
      cut = cleanSection(saved, v.sizeIfc());
      if (!cut) throw new Error('not a section');   // i18n-ignore: a console note
      if (cut.axis !== 'box' && cut.offset === null) cut.offset = v.sectionRange(cut.axis)[1] * 0.5;   // the middle, as the page does
    }
    v.setSection(cut);
    if (v.sectionFrame) v.sectionFrame.visible = false;
  } catch (e) { back(); throw e; }
  return back;
};

/** Draw one saved view at w × h pixels → a JPEG data URL. Everything changed on the viewer is put back. */
function snapshot(v, view, C, w, h, shown, cropHook = null, explode = null, sectionHook = null, said = {}) {
  return withView(v, view, C, w, h, shown, cropHook, explode, sectionHook, said, () => { v.draw(true); return v.renderer.domElement.toDataURL('image/jpeg', 0.92); });
}

/** MW.1631: the viewer set as the saved view keeps it (camera, look, time, phase, exploded view, cut), `act()` run, then everything put back — also after an error. */
function withView(v, view, C, w, h, shown, cropHook, explode, sectionHook, said, act) {
  const r = v.renderer, clear = r.getClearColor(v.hemi.color.clone()), alpha = r.getClearAlpha(), live = v.camera, size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio();
  const keep = { look: v.look, time: v.time, display: v.displayMode, sunExact: v.sunExact, moving: v.moving, soft: v.soft, onLookChange: v.onLookChange, onLookFail: v.onLookFail, viewLook: v.viewLook };
  const set = (look, time, display) => { v.look = look; v.displayMode = display; v.applyClay(); v.applyDisplayMode(); v.setTime(time); };
  let explodeBack = null;   // 0.14 MW.346: the storeys as this view keeps them, before the phase view narrows what shows
  try { explodeBack = explode?.(view.explode || null, view.services || null) || null; } catch (e) { console.warn('sheet-3d: the exploded view could not be set:', e); }   // i18n-ignore: a console note
  // 0.14 MW.548: a view that keeps a phase view is drawn through it, on top of whatever is hidden now
  const visKeep = shown && v.vis ? v.vis.toJSON() : null;
  const texOff = [];
  let cropBack = null;   // 0.15 MW.627: the point cloud is cut by the box this view kept
  let sectionBack = null;   // MW.911: the model is cut as this view kept it
  try {
    if (view.crop && cropHook) { try { cropBack = cropHook(view.crop); } catch (e) { cropBack = null; } }
    if (visKeep) {
      const vis = v.vis, on = (k) => !vis.hidden.has(k) && (!vis.isolated || vis.isolated.has(k));
      // MW.1704: a Services view keeps its pale building; what the phase view leaves out is hidden instead
      if (view.services) { const show = new Set(shown.show); if (!shown.ghost) vis.hide([...v.allKeys()].filter((k) => !show.has(k))); }
      else vis.isolate(shown.show.filter(on), { ghost: shown.ghost });
      v.applyVisibility();
    }
    v.onLookChange = null; v.onLookFail = null; v.moving = false; v.sunExact = null;
    v.soft = !v.safe && view.soft === true;   // MW.1805: this view's Soft shading, never the open view's
    v.viewLook = viewDisplay(view.render);   // MW.1789: this view's exposure and white balance, never the open view's
    // 0.15 MW.353: a look draws its own surfaces: the painted pictures of materials (textures-live.js) stay off the picture of a view with a look
    if ((view.look || 'shaded') !== 'shaded') v.scene.traverse((o) => { if (o.userData?.liveTexture && o.visible) { o.visible = false; texOff.push(o); } });
    const pos = fromIfcPoint(C, view.pos), dir = fromIfcDir(C, view.dir), cam = live.clone();
    const c = v.box.isEmpty() ? pos : v.box.getCenter(live.position.clone()).toArray();
    const reach = Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]) + (v.box.isEmpty() ? 100 : v.box.getSize(live.position.clone()).length());
    cam.position.set(pos[0], pos[1], pos[2]); cam.up.set(0, 1, 0); cam.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]);
    cam.fov = view.fov; cam.aspect = w / h; cam.zoom = 1; cam.near = Math.max(reach / 2000, 0.01); cam.far = reach * 10;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    v.camera = cam;
    r.setPixelRatio(1); r.setSize(w, h, false);
    const look = view.look || 'shaded';
    set(look === 'wireframe' ? 'shaded' : look, view.time ?? 12, look === 'wireframe' ? 'wireframe' : keep.display === 'edges' ? 'edges' : 'shaded');
    if (!v.moodBg) { v.scene.background = null; r.setClearColor(0xffffff, 1); }   // paper shows white, whatever the app's theme
    try { sectionBack = sectionHook?.(view.section || null) || null; } catch (e) { said.uncut = !!view.section; console.warn('sheet-3d: the view could not be cut:', e); }   // i18n-ignore: a console note
    return act();
  } finally {
    for (const o of texOff) o.visible = true;
    try { cropBack?.(); } catch (e) { /* the working box stays as it was drawn */ }
    if (visKeep) { v.vis.load(visKeep); v.applyVisibility(); }
    try { explodeBack?.(); } catch (e) { console.warn('sheet-3d: the exploded view could not be put back:', e); }   // i18n-ignore: a console note
    try { sectionBack?.(); } catch (e) { console.warn('sheet-3d: the cut could not be put back:', e); }   // i18n-ignore: a console note; after explodeBack: the caps follow the storeys as they are now
    v.camera = live;
    v.viewLook = keep.viewLook;
    r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
    r.setClearColor(clear, alpha);
    set(keep.look, keep.time, keep.display);
    v.sunExact = keep.sunExact; v.moving = keep.moving; v.soft = keep.soft;
    if (keep.sunExact) v.setTime(keep.time);
    v.draw();
    v.onLookChange = keep.onLookChange; v.onLookFail = keep.onLookFail;
  }
}

/** MW.1631: the meshes as they are now set, for view3d-lines.js. `gone` = elements left out (design options the view does not show). */
function lineParts(v, gone) {
  const parts = [];
  for (const m of v.meshes) {
    if (m.userData.space || m.userData.marker || !v.isShown(m) || !m.geometry.index) continue;
    let index = m.geometry.index.array, ids = m.userData.triIds, nSolid = m.userData.nSolid ?? index.length / 3;
    if (gone?.size) {
      const kept = [], keptIds = [];
      let solid = 0;
      for (let t = 0; t * 3 < index.length; t++) if (!gone.has(ids[t])) { kept.push(index[3 * t], index[3 * t + 1], index[3 * t + 2]); keptIds.push(ids[t]); if (t < nSolid) solid++; }
      index = kept; ids = keptIds; nSolid = solid;
    }
    parts.push({ pos: m.geometry.getAttribute('position').array, index, ids, nSolid, matrix: m.matrixWorld.elements });
  }
  return parts;
}

const drawn = new WeakMap();   // viewer → Map(state → line drawing): a sheet is composed again at every change of the editor
/** What the line drawing depends on: the view, the box, the meshes (an edit rebuilds them) and what is hidden on screen. */
function lineState(v, view, shown, gone, w, h) {
  let n = 2166136261;
  const mix = (x) => { n = Math.imul(n ^ (x | 0), 16777619) >>> 0; };
  for (const m of v.meshes) { mix(m.geometry.id); mix(m.visible ? 1 : 0); for (const e of m.matrixWorld.elements) mix(Math.round(e * 1000)); }
  for (const set of [v.vis?.hidden, v.vis?.isolated, v.vis?.options, v.vis?.filtered, v.vis?.off, v.vis?.trade, v.vis?.svc, gone, shown && new Set(shown.show)]) { mix(set ? set.size : -1); for (const k of set || []) mix(k); }
  return [JSON.stringify(view), shown?.ghost ? 1 : 0, w, h, n].join('|');
}

function lineDrawing(v, view, C, wMm, hMm, shown, crop, explode, section, design) {
  const tris = v.triangles();
  if (tris > LINE_LIMIT) return { tooBig: Math.round(tris) };
  let gone = null;
  try { gone = view.designChoice && design ? design(view) : null; } catch (e) { console.warn('sheet-3d: the design options could not be read:', e); }   // i18n-ignore: a console note
  const state = lineState(v, view, shown, gone, wMm, hMm);
  let cache = drawn.get(v);
  if (!cache) drawn.set(v, cache = new Map());
  if (cache.has(state)) return cache.get(state);
  const [w, h] = pictureSize(wMm, hMm), said = {};
  const out = withView(v, view, C, w, h, shown, crop, explode, section, said, () => {
    v.root.updateMatrixWorld(true);
    return view3dLines({
      parts: lineParts(v, gone), w: wMm, h: hMm,
      camera: { eye: v.camera.position.toArray(), dir: fromIfcDir(C, view.dir), fov: view.fov },
      planes: (v.clip || []).map((p) => ({ n: p.normal.toArray(), c: p.constant })), groups: v.clipGroups,
    });
  });
  out.uncut = said.uncut === true;
  if (cache.size >= 16) cache.delete(cache.keys().next().value);
  cache.set(state, out);
  return out;
}

export function views3dSheet({ viewer, views, C, phased = null, crop = null, explode = null, section = null, design = null }) {
  return views.map((view) => {
    const made = new Map();
    return {
      ref: view.name, title: view.name,
      /** MW.1659: where a world point (BCF coordinates) falls in the view's box [x0, y0, x1, y1] on the sheet, or null behind the camera. */
      project: (world, box) => projectBox(fromIfcPoint(C, view.pos), fromIfcDir(C, view.dir), view.fov, fromIfcPoint(C, world), box),
      lines(wMm, hMm) {
        try { return viewer && viewer.meshes.length ? lineDrawing(viewer, view, C, wMm, hMm, view.phase && phased ? phased(view) : null, crop, explode, section, design) : null; } catch (e) { console.warn('sheet-3d: the line drawing could not be made:', e); return null; }   // i18n-ignore: a console note
      },
      picture(wMm, hMm) {
        const [w, h] = pictureSize(wMm, hMm), key = w + 'x' + h;
        if (made.has(key)) return made.get(key);
        let out = null;
        try {
          if (viewer && viewer.meshes.length) {
            const said = {}, href = snapshot(viewer, view, C, w, h, view.phase && phased ? phased(view) : null, crop, explode, section, said), bin = atob(href.slice(href.indexOf(',') + 1));
            out = { href, w, h, uncut: said.uncut === true, image: { kind: 'jpeg', comps: 3, w, h, bytes: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) } };
          }
        } catch (e) { console.warn('sheet-3d: the view could not be drawn:', e); }   // i18n-ignore: a console note
        made.set(key, out);
        return out;
      },
    };
  });
}

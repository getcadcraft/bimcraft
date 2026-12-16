/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-3d.js — a saved 3D view as a picture on a sheet (0.14 MW.353). The sheet keeps the view's name and a box size; no pixels are kept in the
 * file. When a sheet is drawn, printed or saved, the 3D view is drawn with the saved camera, look and time into the viewer's own canvas, read back
 * in the same task, and the live view (camera, look, time, size) is put back and drawn again before the browser paints.
 *
 *   views3dSheet({ viewer, views, C, phased, crop, explode }) → [{ ref, title, picture(wMm, hMm) → { image, w, h, href } | null }]   (input.views3d of res-sheets.js)
 *   explode(spec|null) (0.14 MW.346, explode-ui.js forPicture): the view's own exploded view, not the one on screen
 *   pictureSize(wMm, hMm) → [w, h]   150 dpi, the longest side at most 4096 px
 */
import * as THREE from 'three';
import { fromIfcPoint, fromIfcDir } from './bcf.js';

export function pictureSize(wMm, hMm) {
  const k = Math.min(150 / 25.4, 4096 / Math.max(wMm, hMm));
  return [Math.max(1, Math.round(wMm * k)), Math.max(1, Math.round(hMm * k))];
}

/** Draw one saved view at w × h pixels → a JPEG data URL. Everything changed on the viewer is put back. */
function snapshot(v, view, C, w, h, shown, cropHook = null, explode = null) {
  const r = v.renderer, clear = r.getClearColor(v.hemi.color.clone()), alpha = r.getClearAlpha(), live = v.camera, size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio();
  const keep = { look: v.look, time: v.time, display: v.displayMode, sunExact: v.sunExact, moving: v.moving, onLookChange: v.onLookChange, onLookFail: v.onLookFail };
  const set = (look, time, display) => { v.look = look; v.displayMode = display; v.applyClay(); v.applyDisplayMode(); v.setTime(time); };
  let explodeBack = null;   // 0.14 MW.346: the storeys as this view keeps them, before the phase view narrows what shows
  try { explodeBack = explode?.(view.explode || null) || null; } catch (e) { console.warn('sheet-3d: the exploded view could not be set:', e); }   // i18n-ignore: a console note
  // 0.14 MW.548: a view that keeps a phase view is drawn through it, on top of whatever is hidden now
  const visKeep = shown && v.vis ? v.vis.toJSON() : null;
  const texOff = [];
  let cropBack = null;   // 0.15 MW.627: the point cloud is cut by the box this view kept
  try {
    if (view.crop && cropHook) { try { cropBack = cropHook(view.crop); } catch (e) { cropBack = null; } }
    if (visKeep) { const vis = v.vis, on = (k) => !vis.hidden.has(k) && (!vis.isolated || vis.isolated.has(k)); vis.isolate(shown.show.filter(on), { ghost: shown.ghost }); v.applyVisibility(); }
    v.onLookChange = null; v.onLookFail = null; v.moving = false; v.sunExact = null;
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
    v.draw(true);
    return r.domElement.toDataURL('image/jpeg', 0.92);
  } finally {
    for (const o of texOff) o.visible = true;
    try { cropBack?.(); } catch (e) { /* the working box stays as it was drawn */ }
    if (visKeep) { v.vis.load(visKeep); v.applyVisibility(); }
    try { explodeBack?.(); } catch (e) { console.warn('sheet-3d: the exploded view could not be put back:', e); }   // i18n-ignore: a console note
    v.camera = live;
    r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
    r.setClearColor(clear, alpha);
    set(keep.look, keep.time, keep.display);
    v.sunExact = keep.sunExact; v.moving = keep.moving;
    if (keep.sunExact) v.setTime(keep.time);
    v.draw();
    v.onLookChange = keep.onLookChange; v.onLookFail = keep.onLookFail;
  }
}

export function views3dSheet({ viewer, views, C, phased = null, crop = null, explode = null }) {
  return views.map((view) => {
    const made = new Map();
    return {
      ref: view.name, title: view.name,
      picture(wMm, hMm) {
        const [w, h] = pictureSize(wMm, hMm), key = w + 'x' + h;
        if (made.has(key)) return made.get(key);
        let out = null;
        try {
          if (viewer && viewer.meshes.length) {
            const href = snapshot(viewer, view, C, w, h, view.phase && phased ? phased(view) : null, crop, explode), bin = atob(href.slice(href.indexOf(',') + 1));
            out = { href, w, h, image: { kind: 'jpeg', comps: 3, w, h, bytes: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) } };
          }
        } catch (e) { console.warn('sheet-3d: the view could not be drawn:', e); }   // i18n-ignore: a console note
        made.set(key, out);
        return out;
      },
    };
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * u3d-export-bim.js — what Export › U3D and Export › 3D PDF (MW.1681) make from the elements mesh-export-bim.js gathered: the U3D
 * bytes (io/meshfmt/write-u3d.js), and for the PDF the still picture of those elements, the view on screen and every saved 3D view,
 * and the page (model-pdf3d.js). Called by mesh-export-ui.js.
 */
import * as THREE from 'three';
import { writeU3d } from './io/meshfmt/write-u3d.js';
import { pdf3d } from './model-pdf3d.js';
import { viewImage } from './viewimage.js';
import { readViews } from './views-bim.js';
import { fromIfcPoint, fromIfcDir } from './bcf.js';
import { UP } from './u3d-pdf-strings.js';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const metaOf = (format, version, out) => ({ format, version, units: 'm', up: 'Y', materials: out.materials, meshes: out.meshes, levels: out.levels });

export function u3dExport(elements, { base }) {
  const out = writeU3d(elements, { name: base });
  return {
    bytes: out.bytes, name: base + '.u3d', mime: 'model/u3d', meta: metaOf('U3D', 'ECMA-363', out),   // i18n-ignore: file format words
    doneText: UP('u3dpdf.u3d.done', { name: base + '.u3d', n: out.elements, levels: out.levels, tris: out.triangles.toLocaleString() }),
  };
}

/** The picture Save as picture makes (viewimage.js), of the written elements only, on white paper; the view is put back. */
async function stillPicture(viewer, keys) {
  const r = viewer.renderer, clear = r.getClearColor(viewer.hemi.color.clone()), alpha = r.getClearAlpha(), background = viewer.scene.background;
  const vis = viewer.vis, keep = vis.toJSON();
  try {
    vis.isolate(keys, { ghost: false }); viewer.applyVisibility();
    const size = r.getSize(new THREE.Vector2()), scale = Math.max(1, Math.min(3, 2000 / Math.max(size.x, size.y, 1)));
    const blob = await viewImage({
      renderer: r, scale, type: 'image/jpeg', quality: 0.92,   // i18n-ignore: a media type
      render: () => { viewer.scene.background = null; r.setClearColor(0xffffff, 1); viewer.draw(true); },
    });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const bmp = await createImageBitmap(blob);
    const out = { w: bmp.width, h: bmp.height, bytes };
    bmp.close?.();
    return out;
  } finally {
    viewer.scene.background = background; r.setClearColor(clear, alpha);
    vis.load(keep); viewer.applyVisibility(); viewer.draw(true);
  }
}

/** The view on screen, and the saved 3D views, in the file's coordinates (the viewer's, lifted as the mesh exports lift). */
function cameras(ctx, lift) {
  const { ST } = ctx, viewer = ST.viewer, cam = viewer.camera;
  cam.updateMatrixWorld();
  const e = cam.matrixWorld.elements, eye = cam.position.toArray(), target = viewer.controls.target.toArray();
  const dist = Math.hypot(...eye.map((v, i) => v - target[i])) || 1;
  const up = (p) => [p[0], p[1] + lift, p[2]];
  const screen = { name: UP('u3dpdf.view.screen'), eye: up(eye), dir: [-e[8], -e[9], -e[10]], up: [e[4], e[5], e[6]], dist, fov: cam.fov };
  let saved = [];
  try { saved = ST.editor ? readViews(ST.editor.api, ST.editor.mid).views : []; } catch (err) { console.warn('u3d-export: the saved views could not be read:', err); }   // i18n-ignore: a console note
  const C = ST.refC || IDENTITY, middle = viewer.box.isEmpty() ? [0, 0, 0] : viewer.box.getCenter(new THREE.Vector3()).toArray();
  const views = saved.map((v) => {
    const pos = fromIfcPoint(C, v.pos), dir = fromIfcDir(C, v.dir), len = Math.hypot(...dir) || 1;
    // the point the view orbits: the model's middle, projected on the line of sight
    const along = dir.reduce((s, d, i) => s + (middle[i] - pos[i]) * d / len, 0);
    return { name: v.name, eye: up(pos), dir, dist: along > 0.5 ? along : dist, fov: v.fov || cam.fov };
  });
  return { view: screen, views };
}

export async function pdf3dExport(elements, { base, ctx, lift = 0, paper, portrait, onOpen }) {
  const out = writeU3d(elements, { name: base });
  let picture = null;
  try { picture = await stillPicture(ctx.ST.viewer, elements.map((e) => e.key)); } catch (err) { console.warn('u3d-export: no still picture:', err); }   // i18n-ignore: a console note
  const { view, views } = cameras(ctx, lift);
  const lines = [UP('u3dpdf.line.date', { date: new Date().toLocaleDateString() }), UP('u3dpdf.line.units')];
  const page = await pdf3d({ u3d: out.bytes, picture, view, views, title: base, lines, paper, portrait, onOpen });
  const name = base + '.pdf';
  return {
    bytes: page.bytes, name, mime: 'application/pdf', meta: metaOf('3D PDF', 'PDF 1.7, U3D', out),   // i18n-ignore: file format words
    doneText: UP(picture ? 'u3dpdf.pdf.done' : 'u3dpdf.pdf.nopicture', { name, n: out.elements, views: page.views }),
  };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-markups-3d.js (MW.1659): the 3D view as a host of issue markups (issue-markups-ui.js). Points are picked on the model and kept
 * in BCF (IFC world) coordinates; a point off the model lies in the plane through the first point that faces the camera. The overlay
 * projects them at every frame, so they follow the camera.
 */
import { toIfcPoint, fromIfcPoint, fromIfcDir } from './bcf.js';

export function threeDHost({ ST, frameC }) {
  const v = ST.viewer;
  if (!v || ST.mode !== 'ifc' || !v.canvas) return null;
  const C = frameC();
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const axes = () => { const cam = v.camera; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements; return { eye: cam.position.toArray(), right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], fwd: [-e[8], -e[9], -e[10]] }; };
  /** Where the ray under a screen point meets the plane through `p` (viewer coordinates) that faces the camera. */
  function onPlane(cx, cy, p) {
    const r = v.canvas.getBoundingClientRect(), { eye, right, up, fwd } = axes(), cam = v.camera;
    const t = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1);
    const x = ((cx - r.left) / r.width * 2 - 1) * t * cam.aspect, y = (1 - (cy - r.top) / r.height * 2) * t;
    const dir = add(add(fwd, right, x), up, y), along = dot(dir, fwd), depth = dot(sub(p, eye), fwd);
    return along > 1e-9 && depth > 0 ? add(eye, dir, depth / along) : null;
  }
  return {
    id: '3d', world: true, el: v.canvas,
    /** A screen point → IFC world. `first` = the markup's first point (IFC), for a point that is not on the model. */
    view(cx, cy, first) {
      const hit = v.measureAt(cx, cy);
      if (first) { const q = onPlane(cx, cy, fromIfcPoint(C, first)); return q ? toIfcPoint(C, q) : null; }
      return hit ? toIfcPoint(C, Array.isArray(hit.point) ? hit.point : hit.point.toArray()) : null;
    },
    client(p) { const q = v.project(fromIfcPoint(C, p)); return q ? [q.x, q.y] : null; },
    /** A cloud's two picked corners → its four, square to the camera. */
    corners(a, b) {
      const { right, up } = axes(), A = fromIfcPoint(C, a), d = sub(fromIfcPoint(C, b), A), x = dot(d, right), y = dot(d, up);
      return [A, add(A, right, x), add(add(A, right, x), up, y), add(A, up, y)].map((p) => toIfcPoint(C, p));
    },
    len: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1000,
    s: () => 1,
    /** act() with the camera of a saved view, then the camera put back. */
    at(camera, act) {
      const cam = v.camera, was = { position: cam.position.clone(), quaternion: cam.quaternion.clone(), fov: cam.fov };
      const pos = fromIfcPoint(C, camera.viewPoint), dir = fromIfcDir(C, camera.direction), up = fromIfcDir(C, camera.up);
      try {
        cam.position.set(...pos); cam.up.set(...up); cam.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]);
        cam.fov = Math.max(10, Math.min(120, camera.fov || 60)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        return act();
      } finally {
        cam.up.set(0, 1, 0); cam.position.copy(was.position); cam.quaternion.copy(was.quaternion); cam.fov = was.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); v.render();
      }
    },
  };
}

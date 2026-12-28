/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-motion.js — MW.963: while the 3D view moves, repeated elements (viewer-instances.js) that would show only a few pixels
 * large are left out of the picture, and are back when the view rests. Merged meshes always draw whole. No three.js here, and
 * nothing of the page but its timers and frames.
 */
export const MIN_PIXELS = 4;   // across, in CSS pixels: smaller is left out while the view moves (Settings can change it)
export const REST_MS = 150;    // the picture has stood still for this long: the view rests
export const EVERY_MS = 200;   // while it moves, what is small is judged again at most this often

// Settings › BimCraft: parts smaller than this on screen are left out while the view moves; 0 = off, every frame has everything
let limit = 0;   // off until the person turns it on (no speed gain has been measured)
export function setSkipPixels(n) { limit = n >= 0 ? n : 0; }
export const skipPixels = () => limit;

/**
 * Which placements of one shape to draw: at rest all of them, while moving those at least `min` pixels across.
 * @param placements { m: 16 × n column-major matrices, n, sphere: the shape's { center, radius }, world: the mesh's matrixWorld (16) }
 * @param camera     a perspective camera: its matrixWorldInverse and projectionMatrix are read
 * @param height     the view's height in pixels
 * @returns          Uint8Array(n), 1 = draw
 */
export function drawnPlacements(moving, { m, n, sphere, world: W }, camera, height, min = MIN_PIXELS) {
  const draw = new Uint8Array(n).fill(1);
  if (!moving || !(height > 0)) return draw;
  const V = camera.matrixWorldInverse.elements, perPixel = camera.projectionMatrix.elements[5] * height;   // pixels across = radius × this / depth
  const { x, y, z } = sphere.center, long = (a, o) => Math.sqrt(a[o] * a[o] + a[o + 1] * a[o + 1] + a[o + 2] * a[o + 2]);
  const grow = sphere.radius * Math.max(long(W, 0), long(W, 4), long(W, 8));
  for (let i = 0, o = 0; i < n; i++, o += 16) {
    // the shape's center where this placement puts it, then in the world
    const px = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12];
    const py = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13];
    const pz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14];
    const wx = W[0] * px + W[4] * py + W[8] * pz + W[12];
    const wy = W[1] * px + W[5] * py + W[9] * pz + W[13];
    const wz = W[2] * px + W[6] * py + W[10] * pz + W[14];
    const depth = -(V[2] * wx + V[6] * wy + V[10] * wz + V[14]);
    const r = grow * Math.max(long(m, o), long(m, o + 4), long(m, o + 8));
    // reaching the eye's plane or behind it, the size says nothing: the frustum decides
    if (depth > r && r * perPixel < min * depth) draw[i] = 0;
  }
  return draw;
}

/**
 * Tells a view that is moving from one that jumped once. Call moved() at every change of the camera and painting() as each frame
 * of the view is painted. `moving` is true once the camera changes again while its last change is still on the way to the screen,
 * or within REST_MS of getting there, so a model whose frames take long counts as well as a quick one. It ends when the picture
 * has stood still for REST_MS; then `rest` runs.
 */
export function watchMotion({ rest, now = () => performance.now(), later = (f, ms) => setTimeout(f, ms), cancel = (id) => clearTimeout(id), frame = (f) => requestAnimationFrame(f) }) {
  let changed = false, coming = false, shown = -Infinity, timer = null;
  const stop = () => { if (timer !== null) cancel(timer); timer = null; };
  // a change still waiting for its frame is not standing still: painting() starts the count again
  const wait = () => { stop(); timer = later(() => { timer = null; if (changed) return; view.moving = false; rest(); }, REST_MS); };
  const view = {
    moving: false,
    moved() {
      // measured against what reached the screen, not against the change before: a preset and back in one go is one jump
      if (coming || now() - shown < REST_MS) view.moving = true;
      changed = true;
      if (view.moving) wait();
    },
    painting() {
      if (!changed) return;   // a repaint for something else (a highlight, the frame at rest) says nothing about motion
      changed = false; coming = true;
      stop();                 // standing still counts from when this frame is on the screen
      frame(() => { coming = false; shown = now(); if (view.moving) wait(); });
    },
  };
  return view;
}

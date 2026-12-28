/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-render.js (MW.1621): the render settings a saved view keeps: exposure, white balance, tone, sun, sky and haze, lens and
 * shadows. Not the output (size, quality, mode, engine), not what belongs to a colour or a lamp. No DOM.
 *
 *   VIEW_KEYS, GROUPS
 *   encodeViewRender(subset) → one JSON text, or null (nothing to keep, or longer than MAX_TEXT)
 *   decodeViewRender(text) → the known keys, or null (untrusted text from the file: the view stays usable without it)
 *   overlaySettings(base, subset) → base with the view's values laid over it
 * No imports (views-bim.js is read when the app starts): the values are cleaned by looks.js cleanSettings where they are used
 * (view-render-store.js pickView), before anything is shown or rendered with them.
 */
export const MAX_TEXT = 4000;
/** The keys by group (the Render window marks each group whose values come from the view). */
export const GROUPS = Object.freeze({
  exposure: ['exposure', 'exposureMode', 'fstop', 'shutter', 'iso'],
  wb: ['whiteBalance'],
  tone: ['post'],
  sun: ['sun', 'warmth'],
  sky: ['sky', 'turbidity', 'cloudCover', 'cloudSize', 'cloudSeed', 'blueOverhead', 'envRotation', 'envExposure', 'hdriName', 'horizonName', 'horizonTurn', 'horizonTop', 'fog', 'volume'],
  lens: ['dof', 'focus', 'blades', 'bladeRot', 'twoPoint', 'projection', 'keepSize'],
  shadows: ['softness', 'ground'],
});
export const VIEW_KEYS = Object.freeze(Object.values(GROUPS).flat());

/** The known keys of an object, in one fixed order. */
function known(o) {
  const out = {};
  for (const k of VIEW_KEYS) if (Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
  return Object.keys(out).length ? out : null;
}
export function encodeViewRender(subset) {
  const o = subset && typeof subset === 'object' && !Array.isArray(subset) ? known(subset) : null;
  if (!o) return null;
  const text = JSON.stringify(o);
  return text.length <= MAX_TEXT ? text : null;
}
export function decodeViewRender(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
  let j = null;
  try { j = JSON.parse(text); } catch { return null; }
  return j && typeof j === 'object' && !Array.isArray(j) ? known(j) : null;
}
export function overlaySettings(base, subset) {
  return subset ? { ...(base || {}), ...subset } : base;
}
/** MW.1789: {stops, wb} (view-exposure.js) as the 3D view draws it: the factor of linear tone mapping (a stop up is twice the
 *  light) and the gains multiplied into the colour of every light and of the sky. */
export function screenStep(display) {
  return { k: Math.pow(2, display.stops), tint: display.wb };
}

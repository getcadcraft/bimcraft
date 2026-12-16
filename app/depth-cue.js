/* SPDX-License-Identifier: Apache-2.0 */
/**
 * depth-cue.js — depth cueing in elevations and sections (MW.685): what lies further from the view plane is drawn paler.
 * No DOM: bin/test-bimcraft.mjs --plan-regions runs it in Node.
 *   A setting { near, far, faint }: mm from the view plane (a section or placed elevation: its line; one of the four side
 *   elevations: the building's nearest face) and the faintest shade, percent of full ink. Up to `near` a line is full,
 *   from `far` on it is at `faint`, evenly in between.
 *   cleanCue(v) → the setting, or null (off, or not a usable one)     shadeAt(distance, cue) → 0…1 (1 = full ink)
 *   cueColor(shade, ink, paper) → '#rrggbb' between the paper's colour and the ink's
 */
export const CUE_DEFAULTS = Object.freeze({ near: 0, far: 10000, faint: 35 });
export const CUE_STEPS = 32;   // a line running away from the view is cut into pieces of 1/32 of the range

export function cleanCue(v) {
  if (!v || typeof v !== 'object' || v.on === false) return null;
  const near = Number(v.near), far = Number(v.far), faint = Number(v.faint);
  if (![near, far, faint].every(Number.isFinite) || !(near >= 0) || !(far > near) || far > 1e8 || !(faint >= 5 && faint <= 100)) return null;
  return { near, far, faint };
}
export function shadeAt(distance, cue) {
  if (!cue) return 1;
  const f = Math.max(0, Math.min(1, (distance - cue.near) / (cue.far - cue.near)));
  return 1 - f * (1 - cue.faint / 100);
}
export function cueColor(shade, ink = '#000000', paper = '#ffffff') {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = rgb(ink), b = rgb(paper);
  return '#' + a.map((v, i) => Math.round(b[i] + (v - b[i]) * shade).toString(16).padStart(2, '0')).join('');
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * colors.js — Type naming rules: a small named-colour table of our own and the nearest-name lookup. No DOM.
 *   parseRgb(value) → [r, g, b] | null     '#rgb', '#rrggbb', 'rgb(r, g, b)', 'r,g,b', 'r g b' (0-255)
 *   colorName(rgb) → the nearest name in COLORS
 *   colorize(value) → the value as a colour name when it is an RGB value, else the value unchanged
 */
// i18n-ignore-start: the colour names are written into the generated type names as plain English words (rule-set output); left for an owner decision
export const COLORS = [
  ['Black', 0, 0, 0], ['White', 255, 255, 255], ['Light gray', 211, 211, 211], ['Gray', 128, 128, 128], ['Dark gray', 64, 64, 64],
  ['Red', 220, 30, 30], ['Dark red', 139, 0, 0], ['Orange', 255, 140, 0], ['Yellow', 250, 220, 30], ['Olive', 128, 128, 0],
  ['Light green', 144, 238, 144], ['Green', 34, 160, 60], ['Dark green', 0, 100, 0], ['Teal', 0, 128, 128], ['Cyan', 0, 200, 220],
  ['Light blue', 135, 190, 235], ['Blue', 30, 70, 220], ['Navy', 0, 0, 128], ['Purple', 128, 0, 128], ['Violet', 160, 90, 220],
  ['Magenta', 220, 0, 160], ['Pink', 255, 170, 190], ['Brown', 130, 80, 40], ['Dark brown', 80, 50, 25], ['Beige', 225, 205, 165],
  ['Tan', 200, 170, 120], ['Cream', 255, 250, 225], ['Silver', 192, 192, 192], ['Gold', 212, 175, 55], ['Copper', 184, 115, 51],
  ['Terracotta', 200, 100, 70], ['Concrete', 175, 175, 170], ['Sand', 215, 195, 140],
];
// i18n-ignore-end
const clamp = (n) => Number.isInteger(n) && n >= 0 && n <= 255;
export function parseRgb(value) {
  const s = String(value ?? '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16));
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^(?:rgb\s*\(\s*)?(\d{1,3})\s*[,; ]\s*(\d{1,3})\s*[,; ]\s*(\d{1,3})\s*\)?$/i.exec(s);
  if (m) { const v = [1, 2, 3].map((i) => Number(m[i])); return v.every(clamp) ? v : null; }
  return null;
}
export function colorName(rgb) {
  let best = COLORS[0], bd = Infinity;
  for (const c of COLORS) {
    const rm = (rgb[0] + c[1]) / 2, dr = rgb[0] - c[1], dg = rgb[1] - c[2], db = rgb[2] - c[3];
    const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;   // a weighted distance that follows the eye more closely than plain RGB
    if (d < bd) { bd = d; best = c; }
  }
  return best[0];
}
export function colorize(value) {
  const rgb = parseRgb(value);
  return rgb ? colorName(rgb) : String(value ?? '');
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scale-color.js — a number scale (heat map) for the Color tab and the loads panel (MW.350). No DOM; bin/test-bimcraft.mjs --color.
 * Returns the shape colorBy returns ({ kind, legend: [{ label, value, keys, color, count }], colorOf }) so the legend, isolate by click
 * and the plan listener work unchanged. Our own stops, no dependency.
 *
 *   PALETTES.sequential  dark blue → teal → yellow: lightness rises steadily, so it reads in grey and with red-green colour blindness
 *   PALETTES.diverging   blue ← pale grey → orange: the two arms differ in hue along the blue-yellow axis (safe for red-green
 *                        colour blindness) and in lightness, the middle is the lightest
 *   NONE                 the grey of rooms with no value
 *   scaleBy(values, { steps = 5, smooth = false, palette = 'sequential', min, max, unit = '', fmt })
 *       values: Map key → number (a missing / non-finite value is drawn NONE and counted as "no result")
 *       → { kind: 'scale', min, max, unit, smooth, steps, palette, legend, colorOf }
 *         legend: one row per band, top band first: { label, value, from, to, keys, color, count, text }, then { none: true, ... } when some have no value
 *         steps: bands of equal width between min and max (a value on an edge goes to the upper band, the maximum to the top band);
 *         smooth: colorOf blends between the stops (the legend still counts the bands)
 *   textOn(hex) → '#000000' | '#ffffff', whichever reads better on it (WCAG contrast)
 */
export const NONE = '#b8bcc2';
export const PALETTES = {
  sequential: ['#1b2a6b', '#2a6f97', '#2f9e8f', '#9bcf53', '#f6e45a'],
  diverging: ['#2b5fa8', '#7fa9d8', '#e6e8ea', '#f2b872', '#d9732a'],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** the colour at u (0..1) along a palette, blended between its stops */
export function atPalette(palette, u) {
  const p = PALETTES[palette] || PALETTES.sequential;
  const x = Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0)) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i;
  const a = rgb(p[i]), b = rgb(p[i + 1]);
  return hex(a.map((v, k) => v + (b[k] - v) * f));
}
const lum = (h) => { const c = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export function textOn(h) { return contrast(h, '#000000') >= contrast(h, '#ffffff') ? '#000000' : '#ffffff'; }

export function scaleBy(values, { steps = 5, smooth = false, palette = 'sequential', min, max, unit = '', fmt } = {}) {
  const n = Math.max(2, Math.min(12, Math.floor(steps) || 5));
  const keys = [...values.keys()], good = keys.filter((k) => Number.isFinite(values.get(k)));
  let lo = Number.isFinite(min) ? min : Math.min(...good.map((k) => values.get(k)));
  let hi = Number.isFinite(max) ? max : Math.max(...good.map((k) => values.get(k)));
  if (!good.length) { lo = 0; hi = 0; }
  const flat = !(hi > lo);   // min = max: one band, the middle colour
  const span = flat ? 1 : hi - lo;
  const band = (v) => (flat ? 0 : Math.max(0, Math.min(n - 1, Math.floor(((v - lo) / span) * n))));
  const nb = flat ? 1 : n;
  const text = fmt || ((v) => String(Math.round(v * 100) / 100));
  const legend = [];
  for (let b = nb - 1; b >= 0; b--) {   // top band first
    const from = flat ? lo : lo + (span * b) / n, to = flat ? hi : lo + (span * (b + 1)) / n;
    const color = atPalette(palette, flat ? 0.5 : (b + 0.5) / n);
    legend.push({ label: flat ? text(lo) : text(from) + ' – ' + text(to), value: b, from, to, keys: [], color, count: 0, text: textOn(color) });
  }
  const at = (b) => legend[nb - 1 - b];
  const none = { label: 'none', value: 'none', none: true, keys: [], color: NONE, count: 0, text: textOn(NONE) };
  const colorOf = new Map();
  for (const k of keys) {
    const v = values.get(k);
    if (!Number.isFinite(v)) { none.keys.push(k); colorOf.set(k, NONE); continue; }
    const row = at(band(v));
    row.keys.push(k);
    colorOf.set(k, smooth && !flat ? atPalette(palette, Math.max(0, Math.min(1, (v - lo) / span))) : row.color);
  }
  for (const l of legend) l.count = l.keys.length;
  none.count = none.keys.length;
  if (none.count) legend.push(none);
  return { kind: 'scale', min: lo, max: hi, unit, smooth: !!smooth, steps: nb, palette, legend, colorOf };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-study.js (MW.320): the arithmetic of a shadow study. DOM-free.
 *   dayFrames(date, from, to, step) → [{ date, minutes }]   every `step` minutes from `from` to `to`, both ends when the step lands on them
 *   yearFrames(year, minutes) → twelve frames: the 21st of each month at one time
 *   sunFrame('YYYY-MM-DD|minutes[|x0|y0|x1|y1]') → { date, minutes, box } | null   what a sheet view keeps (box: the extent every frame shares, plan mm)
 *   sunFrameText(frame, box) → that text
 *   frameName(i, frame) → 'shadow-01-2026-06-21-0800.png'
 *   gifSize(w, h, maxW = 900) → { w, h }   the size of a GIF frame; GIF_DELAY_MS = 500 (two frames a second)
 *   sheetGrid(n, width, height) → { cols, rows }   the grid that gives the largest cells for n frames of a width x height area
 */
export const MAX_FRAMES = 96;
export const GIF_DELAY_MS = 500;   // two frames a second
/** The size of a GIF frame: whole numbers that keep the proportion, no wider than maxW and never larger than the source. */
export function gifSize(w, h, maxW = 900) {
  if (!(w >= 1 && h >= 1)) return { w: 1, h: 1 };
  const k = Math.min(1, maxW / w);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
const pad2 = (n) => String(n).padStart(2, '0');

export function dayFrames(date, from, to, step) {
  const out = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || ![from, to, step].every(Number.isFinite) || !(step >= 1) || to < from) return out;
  for (let m = Math.max(0, Math.round(from)); m <= Math.min(1439, to) && out.length <= MAX_FRAMES; m += Math.round(step)) out.push({ date, minutes: m });
  return out;
}
export const yearFrames = (year, minutes) => Array.from({ length: 12 }, (_, i) => ({ date: year + '-' + pad2(i + 1) + '-21', minutes }));

export function sunFrame(text) {
  const p = String(text || '').split('|');
  const minutes = Number(p[1]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p[0]) || p[1] === '' || !Number.isInteger(minutes) || minutes < 0 || minutes > 1439) return null;
  const b = p.slice(2, 6).map(Number);
  const box = p.length >= 6 && b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1] ? { x0: b[0], y0: b[1], x1: b[2], y1: b[3] } : null;
  return { date: p[0], minutes, box };
}
export const sunFrameText = (f, box = null) => f.date + '|' + f.minutes + (box ? '|' + [box.x0, box.y0, box.x1, box.y1].map((v) => Math.round(v)).join('|') : '');
export const frameName = (i, f) => 'shadow-' + pad2(i + 1) + '-' + f.date + '-' + pad2(Math.floor(f.minutes / 60)) + pad2(f.minutes % 60) + '.png';

export function sheetGrid(n, width, height) {
  let best = { cols: 1, rows: n, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), size = Math.min(width / cols, height / rows);
    if (size > best.size) best = { cols, rows, size };
  }
  return { cols: best.cols, rows: best.rows };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewport-types.js: MW.1529, a placed view on a sheet: its viewport type (what is drawn round it) and its own crop. No DOM and
 * no model: views-model.js keeps them, res-sheets.js composeSheet draws them, views-ui.js edits them (tools/bimcraft-test runs
 * it in Node).
 *
 * A placed view may carry type: <name> (absent = the first built-in, today's look) and crop: [x0, y0, x1, y1] in the view's own
 * drawing coordinates (the axes the view is drawn in, mm; absent = the whole view).
 *
 *   BUILTIN_TYPES  [{ name '' | 'title-only' | 'no-title' | 'framed', key, title, line, scale, frame }]
 *   typeOf(own, name) → { title, line, scale, frame }        an unknown name draws as the default
 *   cleanType({ name, title, line, scale, frame }) → the same, or null (no name, or a built-in's)
 *   cleanCrop(c) → [x0, y0, x1, y1] ordered, or null
 *   cropBounds(full {x0,y0,x1,y1}, crop) → { x0, y0, x1, y1 } | null    the part of the view that is drawn
 *   dragCrop({ bb, full, ratio, turn, at, handle, point, min }) → { crop, at }
 *       at = the middle of what is drawn on the sheet (mm), handle = 'n' | 'ne' | … , point = the pointer (sheet mm)
 *   uncrop({ bb, full, ratio, turn, at }) → the new middle once the crop is taken off
 */
import { turnPt, unturnPt, normDeg } from './plan-turn.js';

export const MAX_TYPES = 40, TYPE_NAME = 60;
export const BUILTIN_TYPES = [
  { name: '', key: 'line', title: true, line: true, scale: true, frame: false },
  { name: 'title-only', key: 'only', title: true, line: false, scale: false, frame: false },
  { name: 'no-title', key: 'none', title: false, line: false, scale: false, frame: false },
  { name: 'framed', key: 'framed', title: true, line: true, scale: true, frame: true },
];
const builtin = (name) => BUILTIN_TYPES.find((b) => b.name.toLowerCase() === String(name || '').trim().toLowerCase());

export function cleanType(t) {
  const name = String(t?.name || '').trim().slice(0, TYPE_NAME);
  if (!name || builtin(name)) return null;
  return { name, title: t.title !== false, line: t.line !== false, scale: t.scale !== false, frame: t.frame === true };
}
export function typeOf(own, name) {
  if (!name) return BUILTIN_TYPES[0];
  return (own || []).find((x) => x.name === name) || BUILTIN_TYPES.find((b) => b.name === name) || BUILTIN_TYPES[0];
}

export function cleanCrop(c) {
  if (!Array.isArray(c) || c.length !== 4 || !c.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const r = (v) => Math.round(v * 10) / 10;
  const out = [r(Math.min(c[0], c[2])), r(Math.min(c[1], c[3])), r(Math.max(c[0], c[2])), r(Math.max(c[1], c[3]))];
  return out[2] - out[0] >= 1 && out[3] - out[1] >= 1 ? out : null;
}
export function cropBounds(full, crop) {
  const c = cleanCrop(crop);
  if (!c || !full) return null;
  const x0 = Math.max(full.x0, c[0]), y0 = Math.max(full.y0, c[1]), x1 = Math.min(full.x1, c[2]), y1 = Math.min(full.y1, c[3]);
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x0, y0, x1, y1 } : null;
}

const mid = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
/** The middle on the sheet of the part `to` of a view whose part `from` has its middle at `at`. */
function moved(at, from, to, ratio, turn) {
  const a = mid(from), b = mid(to), d = turnPt([(b[0] - a[0]) / ratio, (b[1] - a[1]) / ratio], normDeg(turn || 0));
  return [Math.round((at[0] + d[0]) * 1000) / 1000, Math.round((at[1] + d[1]) * 1000) / 1000];
}
export function dragCrop({ bb, full, ratio, turn = 0, at, handle, point, min = 5 }) {
  const local = unturnPt([point[0] - at[0], point[1] - at[1]], normDeg(turn)), m = mid(bb);
  const p = [m[0] + local[0] * ratio, m[1] + local[1] * ratio], least = min * ratio;
  const c = { ...bb }, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (handle.includes('w')) c.x0 = clamp(p[0], full.x0, Math.max(full.x0, c.x1 - least));
  if (handle.includes('e')) c.x1 = clamp(p[0], Math.min(full.x1, c.x0 + least), full.x1);
  if (handle.includes('s')) c.y0 = clamp(p[1], full.y0, Math.max(full.y0, c.y1 - least));
  if (handle.includes('n')) c.y1 = clamp(p[1], Math.min(full.y1, c.y0 + least), full.y1);
  const whole = Math.abs(c.x0 - full.x0) < 1 && Math.abs(c.y0 - full.y0) < 1 && Math.abs(c.x1 - full.x1) < 1 && Math.abs(c.y1 - full.y1) < 1;
  return { crop: whole ? null : cleanCrop([c.x0, c.y0, c.x1, c.y1]), at: moved(at, bb, c, ratio, turn) };
}
export function uncrop({ bb, full, ratio, turn = 0, at }) { return moved(at, bb, full, ratio, turn); }

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-display.js (MW.486): per-view display of picked elements or a whole category: halftone (light gray) or see-through (0..100). DOM-free.
 * The setting belongs to one view; the model and the other views are not changed. Kept in the view's file form as JSON text:
 *   display = { byElement: { guid: { halftone, seeThrough } }, byCategory: { 'IfcFurnishingElement': { halftone, seeThrough } } }
 *
 *   cleanDisplay(x) → a clean display (never null; empty maps when nothing is set)      isEmptyDisplay(d)
 *   displayOf(d, guid, category) → { halftone, seeThrough } | null     the element's own setting wins over its category's
 *   setElements(d, guids, setting | null) → new display   (null = Back to normal: draws full even under a see-through category)
 *   clearElements(d, guids) → the own setting goes, the category's applies again      clearAllElements(d)
 *   setCategory(d, category, setting | null) → new display
 *   countElements(d, live?) → how many elements have a setting (only those in the Set `live`, when given)
 *   pruneDisplay(d, live) → the display without elements that no longer exist (call when a view is written)
 *   templateDisplay(d) → the part a view template carries: categories only, never elements
 *   serializeDisplay(d) → '' | JSON text      parseDisplay(text) → display
 *   halftoneColor(setting, base, fade) → the ink: FADE_GREY (the shared "Model faded" gray) when halftone, else base
 *   fillAlpha(setting) → 0..1 opacity of a fill (see-through 30 = 0.7)
 */
import { FADE_GREY } from './anno-only.js';

const MAX_ENTRIES = 20000;
const ok = (k) => typeof k === 'string' && k.length > 0 && k.length < 80 && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
/** One setting as kept; null when it says "normal". */
export function cleanSetting(s) {
  if (!s || typeof s !== 'object') return null;
  const halftone = s.halftone === true;
  const n = Number(s.seeThrough);
  const seeThrough = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
  return { halftone, seeThrough };
}

const isNormal = (s) => !s || (!s.halftone && !s.seeThrough);
function cleanMap(m, keep, keepNormal) {
  const out = Object.create(null);
  if (!m || typeof m !== 'object') return out;
  let n = 0;
  for (const k of Object.keys(m)) {
    if (!ok(k) || (keep && !keep(k))) continue;
    const c = cleanSetting(m[k]);
    if (!c || (!keepNormal && isNormal(c))) continue;
    out[k] = c;
    if (++n >= MAX_ENTRIES) break;
  }
  return out;
}
export function cleanDisplay(x) {
  return { byElement: cleanMap(x?.byElement, null, true), byCategory: cleanMap(x?.byCategory) };
}
export const isEmptyDisplay = (d) => !Object.keys(d?.byElement || {}).length && !Object.keys(d?.byCategory || {}).length;
/** The setting that applies to an element: its own (even "normal" = { false, 0 } is an own setting) over its category's. */
export function displayOf(d, guid, category) {
  const e = d?.byElement && Object.prototype.hasOwnProperty.call(d.byElement, guid) ? d.byElement[guid] : null;
  const s = e || (category && d?.byCategory && Object.prototype.hasOwnProperty.call(d.byCategory, category) ? d.byCategory[category] : null);
  return s && !isNormal(s) ? { halftone: !!s.halftone, seeThrough: s.seeThrough | 0 } : null;
}
/** setting null = Back to normal: the element draws full even when its category is halftone or see-through (an own "normal" is kept). */
export function setElements(d, guids, setting) {
  const out = cleanDisplay(d), c = cleanSetting(setting) || { halftone: false, seeThrough: 0 };
  for (const g of guids || []) if (ok(g)) out.byElement[g] = { ...c };
  return out;
}
/** Take the elements' own settings away: their category's setting (if any) applies again. */
export function clearElements(d, guids) {
  const out = cleanDisplay(d);
  for (const g of guids || []) delete out.byElement[g];
  return out;
}
export const clearAllElements = (d) => ({ byElement: Object.create(null), byCategory: cleanDisplay(d).byCategory });
export function setCategory(d, category, setting) {
  const out = cleanDisplay(d), c = cleanSetting(setting);
  if (!ok(category)) return out;
  if (c && !isNormal(c)) out.byCategory[category] = { ...c }; else delete out.byCategory[category];
  return out;
}
export function countElements(d, live) {
  let n = 0;
  for (const k of Object.keys(d?.byElement || {})) if ((!live || live.has(k)) && !isNormal(d.byElement[k])) n++;
  return n;
}
export function pruneDisplay(d, live) {
  const out = cleanDisplay(d);
  out.byElement = cleanMap(out.byElement, (k) => !live || live.has(k), true);
  return out;
}
export const templateDisplay = (d) => ({ byElement: Object.create(null), byCategory: cleanMap(d?.byCategory) });
export function serializeDisplay(d) {
  const c = cleanDisplay(d);
  return isEmptyDisplay(c) ? '' : JSON.stringify(c);
}
export function parseDisplay(text) {
  try { return cleanDisplay(JSON.parse(text || 'null')); } catch (e) { return cleanDisplay(null); }
}
/** The ink: the one "Model faded" gray when halftone, else the colour the model would have used. */
export const halftoneColor = (setting, base) => (setting?.halftone ? FADE_GREY : base);
/** Fill opacity: see-through 0 is full (1), 100 is nothing (0). */
export const fillAlpha = (setting) => (setting ? 1 - (setting.seeThrough | 0) / 100 : 1);

/**
 * The plan scene with the view's display applied (a NEW scene; the one given is not changed). `who(item)` → { guid, category } | null.
 * An item with a setting gets `ht: true` (halftone: one shared light gray, the FADE_GREY of "Model faded") and `seeAlpha` (0..1 fill opacity).
 * Items without a setting are the same objects. Rooms, dims, grids and marks are annotations: never touched.
 */
export function applyDisplayToScene(scene, d, who) {
  if (!scene || isEmptyDisplay(d) || typeof who !== 'function') return scene;
  const mark = (x) => {
    if (!x || x.mark || x.callout) return x;
    const id = who(x), s = id ? displayOf(d, id.guid, id.category) : null;
    return s ? { ...x, ht: s.halftone || undefined, seeAlpha: s.seeThrough ? fillAlpha(s) : undefined } : x;
  };
  const out = { ...scene };
  for (const k of ['walls', 'through', 'cut', 'below', 'above', 'symbols']) if (Array.isArray(scene[k])) out[k] = scene[k].map(mark);
  // a cut part follows its wall's setting when it has no element of its own
  return out;
}

// ------------------------------------------------------------------------------------------------ sections and elevations

/** A '#rrggbb' mixed toward white by opacity a (1 = unchanged, 0 = white). */
function paleHex(hex, a) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return hex;
  return '#' + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * a).toString(16).padStart(2, '0')).join('');
}

/**
 * A section or elevation (res-views.js projectView's result) with the view's display applied: a NEW view. `who(key)` → { guid, category } | null.
 * It is the last step, after hidden lines and cut priority. A line with a setting has its shade (l[5]) times the opacity and l[6] = 1 when
 * halftone; a line see-through 100 is left out. Lines with a setting come first, so the others are drawn over them. A cut gets
 * `ht` and `seeAlpha`. An element with a setting takes no look colour (its faces are left out).
 */
export function applyDisplayToView(view, d, who) {
  if (!view || isEmptyDisplay(d) || typeof who !== 'function' || (!view.lines && !view.cuts)) return view;
  const memo = new Map();
  const of = (key) => {
    if (key === undefined || key === null) return null;
    if (!memo.has(key)) { const id = who(key); memo.set(key, id ? displayOf(d, id.guid, id.category) : null); }
    return memo.get(key);
  };
  const set = [], plain = [];
  for (const l of view.lines || []) {
    const s = of(l[4]);
    if (!s) { plain.push(l); continue; }
    const a = fillAlpha(s), shade = (l[5] ?? 1) * a;
    if (!(shade > 0)) continue;
    set.push(s.halftone ? [l[0], l[1], l[2], l[3], l[4], shade, 1] : [l[0], l[1], l[2], l[3], l[4], shade]);
  }
  const cuts = (view.cuts || []).map((c) => { const s = of(c.key); return s ? { ...c, ht: s.halftone || undefined, seeAlpha: s.seeThrough ? fillAlpha(s) : undefined } : c; });
  const out = { ...view, lines: [...set, ...plain], cuts };
  if (view.faces) out.faces = view.faces.filter((f) => !of(f.key));
  return out;
}

/** One drawing item of a cut face (cutFaceItems: fill or line) in a cut's halftone and see-through. White masks stay white. */
export function paleItem(it, ht, alpha) {
  const a = alpha ?? 1;
  if ((!ht && a === 1) || (it.t !== 'fill' && it.t !== 'line')) return it;
  if (!it.color && it.g === 1) return it;   // a mask: the paper
  let color = ht ? FADE_GREY : it.color;
  if (color) return { ...it, color: paleHex(color, a) };
  return { ...it, g: 1 - (1 - (it.g ?? 0)) * a };
}

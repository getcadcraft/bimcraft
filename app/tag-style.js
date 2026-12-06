/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-style.js: how the marks of doors and windows are drawn on elevations, sections and interior elevations, one choice for the
 * whole project (MW.47, 0.13). No DOM, no IFC: Node runs it (tools/bimcraft-test/tag-style-test.mjs). The project keeps the choice
 * in its file (tag-style-store.js); every sheet, the DXF and the PDF draw a mark through comforts-views.js noteItems, which asks here.
 *
 *   TAG_SHAPES ['box', 'circle', 'hex', 'pill'] · SECOND_KINDS ['', 'size', 'type']  (or 'p:<pset>.<name>', a property field)
 *   cleanTagStyle(raw) → { door: { shape, second }, window: { shape, second } }   bad values go back to the defaults
 *   readTagStyle(project) → the same, from a project's saved choice (null / garbage = the defaults: box for doors, hexagon for
 *        windows, no second line, so a project made before this looks as it did)
 *   secondText(opening, style, unit) → text | ''   opening { width, height (mm), typeName, props: { field: value } }
 *   tagStyle() · setTagStyle(raw) → changed? · onTagStyle(fn) → stop()   the style in force; setTagProps(map) / tagProps(guid, field)
 *        the values of property fields per opening guid (the store fills them from the open model)
 */
import { fmtLen } from './display-units.js';

export const TAG_SHAPES = ['box', 'circle', 'hex', 'pill'];
export const SECOND_KINDS = ['', 'size', 'type'];
export const DEFAULT_STYLE = Object.freeze({ door: Object.freeze({ shape: 'box', second: '' }), window: Object.freeze({ shape: 'hex', second: '' }) });
const FIELD_RE = /^p:[A-Za-z][A-Za-z0-9 _.-]{0,95}\.[A-Za-z][A-Za-z0-9 _.-]{0,47}$/;

export const validSecond = (s) => typeof s === 'string' && (SECOND_KINDS.includes(s) || FIELD_RE.test(s));
function cleanOne(raw, dflt) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { shape: TAG_SHAPES.includes(r.shape) ? r.shape : dflt.shape, second: validSecond(r.second) ? r.second : dflt.second };
}
export function cleanTagStyle(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { door: cleanOne(r.door, DEFAULT_STYLE.door), window: cleanOne(r.window, DEFAULT_STYLE.window) };
}
export function sameTagStyle(a, b) { return JSON.stringify(cleanTagStyle(a)) === JSON.stringify(cleanTagStyle(b)); }
/** A project's saved choice (an object, or its JSON text), cleaned. */
export function readTagStyle(project) {
  let raw = project;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { raw = null; } }
  if (raw && typeof raw === 'object' && raw.style) raw = raw.style;   // the saved form { format, version, style }
  return cleanTagStyle(raw);
}

/** The second line of a door or window tag. Sizes are width × height in `unit` (display-units.js) and its rounding. */
export function secondText(opening, style, unit = 'mm') {
  const o = opening || {}, kind = (style && style.second) || '';
  if (!kind) return '';
  if (kind === 'size') {
    const w = Number(o.width), h = Number(o.height);
    if (!(Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0)) return '';
    return fmtLen(w, unit) + ' × ' + fmtLen(h, unit);
  }
  if (kind === 'type') return String(o.typeName || '').replace(/\s+/g, ' ').trim();
  if (FIELD_RE.test(kind)) {
    const v = o.props ? o.props[kind] : undefined;
    return v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim();
  }
  return '';
}

// ------------------------------------------------------------------------------------------------------ the style in force
let style = cleanTagStyle(null), props = new Map();
const listeners = new Set();
export const tagStyle = () => style;
export function onTagStyle(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function setTagStyle(raw) {
  const next = readTagStyle(raw);
  if (sameTagStyle(next, style)) return false;
  style = next;
  for (const fn of [...listeners]) { try { fn(style); } catch (e) { /* a listener's failure never stops the others */ } }
  return true;
}
export function setTagProps(map) { props = map instanceof Map ? map : new Map(); }
export const tagProps = (guid) => props.get(guid) || null;

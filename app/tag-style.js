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
import { fmtArea, fmtVolMm3, isMetric } from './model-units.js';
import { checkFormula, withFormulas, FORMULA_LIMITS } from './tables/formula.js';   // MW.564: the schedule's own formula language

export const TAG_SHAPES = ['box', 'circle', 'hex', 'pill'];
export const SECOND_KINDS = ['', 'size', 'type'];
export const DEFAULT_STYLE = Object.freeze({ door: Object.freeze({ shape: 'box', second: '' }), window: Object.freeze({ shape: 'hex', second: '' }) });
const FIELD_RE = /^p:[A-Za-z][A-Za-z0-9 _.-]{0,95}\.[A-Za-z][A-Za-z0-9 _.-]{0,47}$/;

/** MW.564: a second line can be `f:<formula>`, worked out by the schedule formula language (tables/formula.js; never eval). Kept only if it parses. */
export const FORMULA_FIELDS = ['width', 'height', 'sill', 'type', 'mark'];
const FIELD_COLS = [{ id: 'width', kind: 'length' }, { id: 'height', kind: 'length' }, { id: 'sill', kind: 'length' }, { id: 'type', kind: 'text' }, { id: 'mark', kind: 'text' }];
export const formulaOf = (s) => (typeof s === 'string' && s.startsWith('f:') ? s.slice(2).replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : null);
const oneTable = (o) => ({ title: '', head: FIELD_COLS.map((c) => c.id), cols: FIELD_COLS.map((c) => ({ ...c })), ids: [[0]],
  rows: [[String(o.width ?? ''), String(o.height ?? ''), String(o.sill ?? ''), String(o.typeName || ''), String(o.mark || '')]],
  vals: [[o.width, o.height, o.sill].map((v) => (Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Number(v) : null)).concat([null, null])], total: null });
const LIT = { mm: 'mm', cm: 'cm', m: 'm', in: 'in', ftin: 'ft', ft: 'ft' };
/** The reason a formula cannot be used, as the schedule's error object ({ code, … }), or null when it can. */
export function formulaProblem(expr, unit = 'mm') {
  const text = String(expr ?? '');
  if (text.length > FORMULA_LIMITS.expr) return { code: 'long' };
  const r = checkFormula(oneTable({ width: 900, height: 2100, sill: 0, typeName: 'x', mark: 'x' }), { label: 'tag', expr: text, unit: LIT[unit] || 'm' });
  return r.error || null;
}
export const validSecond = (s) => typeof s === 'string' && (SECOND_KINDS.includes(s) || FIELD_RE.test(s) || (s.startsWith('f:') && s.length <= FORMULA_LIMITS.expr + 2 && formulaProblem(formulaOf(s)) === null));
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
  if (kind.startsWith('f:')) return formulaText(o, kind, unit);
  return '';
}
const problems = new Map();
/** The formulas of a tag style that could not be worked out, once each (not once per door): [{ formula, reason, kind }]. */
export const tagProblems = () => [...problems.values()];
export const clearTagProblems = () => problems.clear();
const metricish = (u) => { try { return isMetric(u); } catch (e) { return true; } };
function formulaText(o, kind, unit) {
  const expr = formulaOf(kind);
  if (!expr) return '';
  const lit = LIT[unit] || 'm';
  const fmt = { length: (mm) => fmtLen(mm, unit), area: (mm2) => fmtArea(mm2, unit), volume: (mm3) => fmtVolMm3(mm3, metricish(unit) ? 'm' : 'ftin') };
  const r = withFormulas(oneTable(o), [{ id: 'tag', label: 'tag', expr, unit: lit }], { fmt, words: { units: '', zero: '', value: '', error: '', yes: 'Yes', no: 'No' } });
  if (r.errors.length) { if (!problems.has(kind + '|' + unit)) problems.set(kind + '|' + unit, { formula: expr, reason: r.errors[0].error, kind }); return ''; }
  const cell = r.table.rows[0][r.table.rows[0].length - 1];
  return String(cell ?? '').replace(/\s+/g, ' ').trim();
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

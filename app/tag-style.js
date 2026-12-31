/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-style.js: how the marks of doors and windows are drawn on elevations, sections and interior elevations, one choice for the
 * whole project (MW.47, 0.13). No DOM, no IFC: Node runs it (tools/bimcraft-test/tag-style-test.mjs). The project keeps the choice
 * in its file (tag-style-store.js); every sheet, the DXF and the PDF draw a mark through comforts-views.js noteItems, which asks here.
 *
 *   A door or window entry may carry `head` (MW.748): the key of an 'annotation_tag' family drawn instead of the shape.
 *   TAG_SHAPES ['box', 'circle', 'hex', 'pill'] · SECOND_KINDS ['', 'size', 'type']  (or 'p:<pset>.<name>', a property field)
 *   cleanTagStyle(raw) → { door: { shape, second }, window: { shape, second } }  (0.15 MW.638: + room, area: shape none/box/…)   bad values go back to the defaults
 *   readTagStyle(project) → the same, from a project's saved choice (null / garbage = the defaults: box for doors, hexagon for
 *        windows, no second line, so a project made before this looks as it did)
 *   secondText(opening, style, unit) → text | ''   opening { width, height (mm), typeName, props: { field: value } }
 *   tagStyle() · setTagStyle(raw) → changed? · onTagStyle(fn) → stop()   the style in force; setTagProps(map) / tagProps(guid, field)
 *        the values of property fields per opening guid (the store fills them from the open model)
 */
import { fmtLen, lenMark } from './display-units.js';
import { fmtArea, fmtVolMm3, isMetric } from './model-units.js';
import { checkFormula, withFormulas, FORMULA_LIMITS } from './tables/formula.js';   // MW.564: the schedule's own formula language

export const TAG_SHAPES = ['box', 'circle', 'hex', 'pill'];
export const SECOND_KINDS = ['', 'size', 'type'];
export const DEFAULT_STYLE = Object.freeze({ door: Object.freeze({ shape: 'box', second: '' }), window: Object.freeze({ shape: 'hex', second: '' }),
  room: Object.freeze({ shape: 'none', second: '' }), area: Object.freeze({ shape: 'none', second: '' }) });   // MW.638: room / area tags: 'none' = the plain text of before; second '' = the tag's own Lines choice
/** MW.638: a frame round a room or area tag or a note: none, or one of the tag shapes. */
export const FRAME_SHAPES = ['none', ...TAG_SHAPES];
const FIELD_RE = /^p:[A-Za-z][A-Za-z0-9 _.-]{0,95}\.[A-Za-z][A-Za-z0-9 _.-]{0,47}$/;

/** MW.564: a second line can be `f:<formula>`, worked out by the schedule formula language (tables/formula.js; never eval). Kept only if it parses. */
export const FORMULA_FIELDS = ['width', 'height', 'sill', 'type', 'mark'];
const FIELD_COLS = [{ id: 'width', kind: 'length' }, { id: 'height', kind: 'length' }, { id: 'sill', kind: 'length' }, { id: 'type', kind: 'text' }, { id: 'mark', kind: 'text' }];
export const formulaOf = (s) => (typeof s === 'string' && s.startsWith('f:') ? s.slice(2).replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : null);
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'p';
/** Property columns of a tag table: each a text column read from `o.fprops[name]` (the schedule's own property column shape: { prop }). */
const propCols = (names) => names.map((n, i) => ({ id: 'prop-' + slugOf(n) + (i ? '-' + i : ''), kind: 'text', prop: n }));
/** MW.809: names that are values of library types (lower case → the formula engine's type), so a length is checked as a length. */
let valueTypes = new Map();
export function setTagValueTypes(map) { valueTypes = map instanceof Map ? map : new Map(); }
/** A property column as a number with a unit, when the name is a type value: from this element's own result, else (no value: the dialog's check) from the type's formula. */
const typedProp = (col, value) => {
  const c = value && typeof value === 'object' ? value.calc : null;
  const type = c ? (c.n !== null && c.type?.k === 'num' ? c.type : null) : value === undefined ? valueTypes.get(String(col.prop).toLowerCase()) : null;
  if (!type) return { col, text: c ? c.text : String(value ?? ''), num: null };
  return { col: { ...col, kind: ['number', 'length', 'area', 'volume'][type.p] || 'text', formula: col.prop, type }, text: c ? c.text : '', num: c ? c.n : null };
};
const oneTable = (o, names = []) => {
  const props = propCols(names).map((c, i) => typedProp(c, o.fprops?.[names[i]]));
  return { title: '', head: [...FIELD_COLS.map((c) => c.id), ...names], cols: [...FIELD_COLS.map((c) => ({ ...c })), ...props.map((p) => p.col)], ids: [[0]],
    rows: [[String(o.width ?? ''), String(o.height ?? ''), String(o.sill ?? ''), String(o.typeName || ''), String(o.mark || ''), ...props.map((p) => p.text)]],
    vals: [[o.width, o.height, o.sill].map((v) => (Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Number(v) : null)).concat([null, null], props.map((p) => p.num))], total: null };
};
/** The names in a formula that are not fields of the tag: they are read as properties of the element (as a schedule property column is), found by asking the
 *  schedule's checker which name it does not know, one at a time (never more than MAX_PROPS). Returns { names, error } (error: a refusal that is not about a name). */
export const MAX_PROPS = 8;
export function propNamesIn(expr, build, unit = 'm') {
  const names = [];
  for (let i = 0; i <= MAX_PROPS; i++) {
    const r = checkFormula(build(names), { label: 'tag', expr: String(expr ?? ''), unit });
    if (r.error && r.error.code === 'unknown' && r.error.name && !names.includes(r.error.name)) { if (names.length >= MAX_PROPS) return { names, error: { code: 'long' } }; names.push(r.error.name); continue; }
    return { names, error: r.error || null };
  }
  return { names, error: null };
}
const LIT = { mm: 'mm', cm: 'cm', m: 'm', in: 'in', ftin: 'ft', ft: 'ft' };
/** The reason a formula cannot be used, as the schedule's error object ({ code, … }), or null when it can. */
export function formulaProblem(expr, unit = 'mm') {
  const text = String(expr ?? '');
  if (text.length > FORMULA_LIMITS.expr) return { code: 'long' };
  return propNamesIn(text, (names) => oneTable({ width: 900, height: 2100, sill: 0, typeName: 'x', mark: 'x' }, names), LIT[unit] || 'm').error;
}
/** The property names a door / window formula reads (not fields of the tag): the store reads their values from the model. */
const propMemo = new Map();
export const formulaProps = (kind) => {
  const e = formulaOf(kind); if (!e || e.length > FORMULA_LIMITS.expr) return [];
  if (!propMemo.has(kind)) { if (propMemo.size > 200) propMemo.clear(); propMemo.set(kind, propNamesIn(e, (n) => oneTable({}, n)).names); }
  return propMemo.get(kind);
};
const roomMemo = new Map();
/** The same for a room tag line. */
export const roomFormulaProps = (kind) => {
  const e = formulaOf(kind); if (!e || e.length > FORMULA_LIMITS.expr) return [];
  if (!roomMemo.has(kind)) { if (roomMemo.size > 200) roomMemo.clear(); roomMemo.set(kind, propNamesIn(e, (n) => roomTable({}, n)).names); }
  return roomMemo.get(kind);
};
export const validSecond = (s) => typeof s === 'string' && (SECOND_KINDS.includes(s) || FIELD_RE.test(s) || (s.startsWith('f:') && s.length <= FORMULA_LIMITS.expr + 2 && formulaProblem(formulaOf(s)) === null));
function cleanOne(raw, dflt) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { shape: TAG_SHAPES.includes(r.shape) ? r.shape : dflt.shape, second: validSecond(r.second) ? r.second : dflt.second };
  if (typeof r.head === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(r.head)) out.head = r.head;   // MW.748: your own tag head (a family), used instead of the shape
  return out;
}
const ROOM_SECONDS = ['area', 'size', 'both', 'none'];
/** MW.638: a room tag entry: shape none|box|circle|hex|pill; second '' (each tag's own Lines) | area | size | both | none | f:<formula> (as MW.564). An area tag's second stays ''. */
function cleanRoom(raw, dflt, isRoom) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const second = isRoom && typeof r.second === 'string' && (ROOM_SECONDS.includes(r.second) || (r.second.startsWith('f:') && r.second.length <= FORMULA_LIMITS.expr + 2 && !!formulaOf(r.second) && roomFormulaProblem(formulaOf(r.second)) === null)) ? r.second : dflt.second;
  return { shape: FRAME_SHAPES.includes(r.shape) ? r.shape : dflt.shape, second };
}
export function cleanTagStyle(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { door: cleanOne(r.door, DEFAULT_STYLE.door), window: cleanOne(r.window, DEFAULT_STYLE.window), room: cleanRoom(r.room, DEFAULT_STYLE.room, true), area: cleanRoom(r.area, DEFAULT_STYLE.area, false) };
}
export function sameTagStyle(a, b) { return JSON.stringify(cleanTagStyle(a)) === JSON.stringify(cleanTagStyle(b)); }
/** A project's saved choice (an object, or its JSON text), cleaned. */
export function readTagStyle(project) {
  let raw = project;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { raw = null; } }
  if (raw && typeof raw === 'object' && raw.style) raw = raw.style;   // the saved form { format, version, style }
  return cleanTagStyle(raw);
}

// 0.13 MU.3: the lengths of an element with units of its own (`ownUnits`) are written in them, with their mark
const lengthOf = (o, unit) => (o?.ownUnits && o.ownUnits !== unit ? (mm) => lenMark(mm, o.ownUnits) : (mm) => fmtLen(mm, unit));

/** The second line of a door or window tag. Sizes are width × height in `unit` (display-units.js) and its rounding (or the element's own units). */
export function secondText(opening, style, unit = 'mm', quiet = false) {
  const o = opening || {}, kind = (style && style.second) || '';
  if (!kind) return '';
  if (kind === 'size') {
    const w = Number(o.width), h = Number(o.height);
    if (!(Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0)) return '';
    const len = lengthOf(o, unit);
    return len(w) + ' × ' + len(h);
  }
  if (kind === 'type') return String(o.typeName || '').replace(/\s+/g, ' ').trim();
  if (FIELD_RE.test(kind)) {
    const v = o.props ? o.props[kind] : undefined;
    return v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim();
  }
  if (kind.startsWith('f:')) return formulaText(o, kind, unit, quiet);   // quiet: a dialog's sample never goes to the list of problems
  return '';
}
const problems = new Map();
/** The formulas of a tag style that could not be worked out, once each (not once per door): [{ formula, reason, kind }]. */
export const tagProblems = () => [...problems.values()];
const probListeners = new Set();
/** onTagProblems(fn) → stop(): fn is called (once, after the work in hand) when a formula that cannot be worked out is found for the first time. */
export function onTagProblems(fn) { probListeners.add(fn); return () => probListeners.delete(fn); }
let probNote = false;
const noteProblem = () => { if (probNote) return; probNote = true; Promise.resolve().then(() => { probNote = false; for (const fn of [...probListeners]) { try { fn(); } catch (e) { /* never stops the others */ } } }); };
export const clearTagProblems = () => { if (problems.size) { problems.clear(); noteProblem(); } };
/** Room tag formulas no tag uses any more leave the list (kinds: the 'f:…' values in use). */
export function keepRoomProblems(kinds) { let gone = false; for (const [k, p] of problems) if (p.room && !kinds.has(p.kind)) { problems.delete(k); gone = true; } if (gone) noteProblem(); }
const metricish = (u) => { try { return isMetric(u); } catch (e) { return true; } };
// What the schedule writes in a cell it cannot work out (not a number, ÷0, …): a tag line shows nothing and the list of problems says which.
const CELL = '\u0001';
const CELL_WORDS = { units: CELL + 'units', zero: CELL + 'zero', value: CELL + 'value', error: CELL + 'error', yes: 'Yes', no: 'No' };
/** The text of a worked-out cell, or the reason it has none: { text } | { error: { code: 'cell', word } } | the schedule's refusal. */
function cellOf(r) {
  if (r.errors.length) return { error: r.errors[0].error };
  const cell = String(r.table.rows[0][r.table.rows[0].length - 1] ?? '');
  return cell.startsWith(CELL) ? { error: { code: 'cell', word: cell.slice(1) } } : { text: cell.replace(/\s+/g, ' ').trim() };
}
function formulaText(o, kind, unit, quiet = false) {
  const expr = formulaOf(kind);
  if (!expr) return '';
  const lit = LIT[unit] || 'm';
  const fmt = { length: lengthOf(o, unit), area: (mm2) => fmtArea(mm2, unit), volume: (mm3) => fmtVolMm3(mm3, metricish(unit) ? 'm' : 'ftin') };
  const names = formulaProps(kind), fprops = {};
  for (const n of names) { const v = o.props ? o.props['n:' + n] : undefined; if (v !== undefined && v !== null) fprops[n] = v; }
  const r = withFormulas(oneTable({ ...o, fprops }, names), [{ id: 'tag', label: 'tag', expr, unit: lit }], { fmt, words: CELL_WORDS });
  const got = cellOf(r);
  if (got.error) { if (!quiet && !problems.has(kind + '|' + unit)) { problems.set(kind + '|' + unit, { formula: expr, reason: got.error, kind }); noteProblem(); } return ''; }
  return got.text;
}

// ------------------------------------------------------------------------------------------------------ MW.564 lane 2: a line of a room tag
/** A room tag line can be `f:<formula>` too (kept on the tag as its Lines text). Fields: the room's name and number, area, perimeter, height, volume. */
export const ROOM_FORMULA_FIELDS = ['name', 'number', 'area', 'perimeter', 'height', 'volume'];
const ROOM_COLS = [{ id: 'name', kind: 'text' }, { id: 'number', kind: 'text' }, { id: 'area', kind: 'area' }, { id: 'perimeter', kind: 'length' }, { id: 'height', kind: 'length' }, { id: 'volume', kind: 'volume' }];
const fin = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
/** room: { name, number, area (mm²), perimeter (mm), height (mm), volume (mm³; area × height when not given) } */
const roomTable = (r, names = []) => {
  const area = fin(r.area), per = fin(r.perimeter), h = fin(r.height), vol = fin(r.volume) ?? (area !== null && h !== null ? area * h : null);
  return { title: '', head: [...ROOM_COLS.map((c) => c.id), ...names], cols: [...ROOM_COLS.map((c) => ({ ...c })), ...propCols(names)], ids: [[0]],
    rows: [[String(r.name || ''), String(r.number || ''), area ?? '', per ?? '', h ?? '', vol ?? '', ...names.map((n) => r.fprops?.[n] ?? '')].map(String)], vals: [[null, null, area, per, h, vol, ...names.map(() => null)]], total: null };
};
/** The reason a room tag formula cannot be used (the schedule's error object), or null. */
export function roomFormulaProblem(expr, unit = 'mm') {
  const text = String(expr ?? '');
  if (text.length > FORMULA_LIMITS.expr) return { code: 'long' };
  return propNamesIn(text, (names) => roomTable({ name: 'x', number: '1', area: 24e6, perimeter: 20000, height: 2700 }, names), LIT[unit] || 'm').error;
}
/** A room tag's Lines value, cleaned: a formula only when it parses (and is not too long). */
export const validRoomFormula = (s) => typeof s === 'string' && s.startsWith('f:') && s.length <= FORMULA_LIMITS.expr + 2 && !!formulaOf(s) && roomFormulaProblem(formulaOf(s)) === null;
const roomWithProps = (room, kind) => { const fprops = {}; for (const n of roomFormulaProps(kind)) { const v = room.props ? room.props['n:' + n] : undefined; if (v !== undefined && v !== null) fprops[n] = v; } return { ...room, fprops }; };
/** The worked-out line of a room tag: '' when the room lacks a value or the formula is refused (the reason goes to tagProblems once per formula). */
export function roomFormulaText(room, kind, unit = 'mm', quiet = false) {
  const expr = formulaOf(kind);
  if (!expr) return '';
  const fmt = { length: lengthOf(room, unit), area: (mm2) => fmtArea(mm2, unit), volume: (mm3) => fmtVolMm3(mm3, metricish(unit) ? 'm' : 'ftin') };
  const r = withFormulas(roomTable(roomWithProps(room || {}, kind), roomFormulaProps(kind)), [{ id: 'tag', label: 'tag', expr, unit: LIT[unit] || 'm' }], { fmt, words: CELL_WORDS });
  const got = cellOf(r);
  if (got.error) { if (!quiet && !problems.has('room|' + kind + '|' + unit)) { problems.set('room|' + kind + '|' + unit, { formula: expr, reason: got.error, kind, room: true }); noteProblem(); } return ''; }
  return got.text;
}

// ------------------------------------------------------------------------------------------------------ the style in force
let style = cleanTagStyle(null), props = new Map();
const listeners = new Set();
export const tagStyle = () => style;
export function onTagStyle(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function setTagStyle(raw) {
  const next = readTagStyle(raw);
  if (sameTagStyle(next, style)) return false;
  style = next; clearTagProblems();
  for (const fn of [...listeners]) { try { fn(style); } catch (e) { /* a listener's failure never stops the others */ } }
  return true;
}
export function setTagProps(map) { props = map instanceof Map ? map : new Map(); }
export const tagProps = (guid) => props.get(guid) || null;
// MW.748: the drawings of the tag heads the style names (tag-style-store.js headsFor), by door / window
let heads = {};
export function setTagHeads(map) { heads = map || {}; }
export const tagHead = (kind) => heads[kind] || null;

// ------------------------------------------------------------------------------------------------------ MW.638: frames, and fields in a note
/** The outline of a frame round a box centred on (cx, cy), half sizes hw, hh, as a closed list of points (first point repeated last); null for 'none'.
 *  circle: a ring that holds the box's corners · hex: pointed left and right · pill: half-round ends (12 steps each). */
export function framePoints(shape, cx, cy, hw, hh) {
  if (!(hw > 0 && hh > 0) || !TAG_SHAPES.includes(shape)) return null;
  let pts;
  if (shape === 'box') pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  else if (shape === 'circle') { const r = Math.hypot(hw, hh); pts = Array.from({ length: 36 }, (_, i) => [r * Math.cos(i * Math.PI / 18), r * Math.sin(i * Math.PI / 18)]); }
  else if (shape === 'hex') { const k = Math.min(hh, hw * 0.5); pts = [[-hw - k, 0], [-hw, -hh], [hw, -hh], [hw + k, 0], [hw, hh], [-hw, hh]]; }
  else { pts = []; const r = hh, ex = hw; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 12; pts.push([ex + r * Math.cos(a), r * Math.sin(a)]); } for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + i * Math.PI / 12; pts.push([-ex + r * Math.cos(a), r * Math.sin(a)]); } }
  const out = pts.map((p) => [cx + p[0], cy + p[1]]);
  out.push(out[0]);
  return out;
}
/** The same outline as segments [x1, y1, x2, y2] (what a plan symbol's `lines` holds). */
export const frameSegments = (shape, cx, cy, hw, hh) => { const p = framePoints(shape, cx, cy, hw, hh); return p ? p.slice(1).map((q, i) => [p[i][0], p[i][1], q[0], q[1]]) : []; };

/** Fields a note can carry, written {name}: filled from the element the note points at. */
export const NOTE_FIELDS = ['name', 'type', 'mark', 'level', 'width', 'height', 'thickness'];
const FIELD_CODE = /\{(p:[^{}]{1,150}|[a-z]{2,12})\}/g;
/** The field codes in a text, as typed. */
export const fieldCodes = (text) => [...String(text ?? '').matchAll(FIELD_CODE)].map((m) => m[1]);
/** Fill the codes in `text` from `el` { name, type, mark, level, width, height, thickness (mm), props: { 'Pset.Name': v } }; a dash when there is no element, the value is empty or the code is unknown. */
export function fillFields(text, el, unit = 'mm') {
  return String(text ?? '').replace(FIELD_CODE, (_, code) => {
    let v;
    if (el) {
      if (code.startsWith('p:')) v = el.props ? el.props[code.slice(2)] : undefined;
      else if (NOTE_FIELDS.includes(code)) v = el[code];
      if (['width', 'height', 'thickness'].includes(code) && v !== undefined && v !== null && v !== '') v = Number(v) > 0 ? lengthOf(el, unit)(Number(v)) : '';
    }
    const t = v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim();
    return t || '\u2013';
  });
}

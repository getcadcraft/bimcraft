/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-units.js — lengths for the building tools (0.5 part 3, track BM): typed in and shown in feet and inches or in
 * millimetres. No DOM: bin/test-bimcraft.mjs --model runs it in Node. Everything inside the tools is millimetres.
 *
 *   fmtLen(3810, 'ftin')          → 12'-6"         (to 1/16"; fmtLen(-12.7, 'ftin') → -1/2")
 *   fmtLen(3810, 'mm')            → 3810
 *   parseLen("12'6\"", 'ftin')    → 3810           a bare number is inches in 'ftin', millimetres in 'mm';
 *   parseLen('3.81 m', 'ftin')    → 3810           any unit can be typed (mm, cm, m, in, ft, ' and ", and since 0.7
 *                                                  UNITS every length mark of the shared table: 3 yd, 1 ch, 10 US ft)
 *   parseTyped("@1200,-300", 'mm') → { kind: 'rel', dx, dy }   what the wall tool takes from the keyboard (see below)
 */
import { parseLength } from './libitem.js';
import { parseTo, readNumber } from './unit-table.js';   // 0.7 UNITS: the shared table (lib/units; a copy: tools/units/sync.mjs)
import { defaultUnit, fillSelect, isOn } from './unit-prefs.js';
import { calc } from './m3d/lencalc.js';   // MW.1780: a copy (tools/modelcraft-test/m3d-sync.mjs; canonical cadcraft/dev)

/*
 * Display units and the toolbar selector: Joel (yisraelk), getcadcraft/bimcraft PR #4 (0.7). Since 0.7 UNITS they are
 * BimCraft's use of the shared unit table: the selector lists the units turned on in Settings › General › Units (plus
 * the one in use), a new browser starts on the starred length unit when BimCraft has it, and the choice saved in
 * localStorage "bimcraft.model.units" is kept as it was.
 */
// GH.3-A (rule 39): the six units, the table ids and every number-to-text helper live in the neutral display-units.js
// (lib/units; a copy: tools/units/sync-display.mjs bimcraft). Re-exported here so every import of model-units.js still works.
import { UNITS, TABLE_ID, INCH, FACTOR, isMetric, lenMark, fmtLen as fmtLenD, unitMark, pointText, smallNumber, smallMark } from './display-units.js';
export * from './display-units.js';
/**
 * 0.9 GH.3-A: the shared frame panel's `host.len` (lib/frame/frame-panel.js) in the display unit, read again on every call so a
 * unit change shows at the next draw. `units` is a unit or a function giving it (default: the pick).
 */
export function lengthHooks(units = () => getDisplayUnits()) {
  const u = () => (typeof units === 'function' ? units() : units);
  return {
    text: (mm) => lenMark(mm, u()),
    num: (mm) => fmtLenD(mm, u()),
    mark: () => (u() === 'ftin' ? 'ft-in' : unitMark(u())),
    point: (p) => pointText(p, u()),
    small: (mm) => smallNumber(mm, u()),
    smallMark: () => smallMark(u()),
    parse: (text) => parseLen(text, u()),
  };
}
const FROM_TABLE = Object.fromEntries(Object.entries(TABLE_ID).map(([k, v]) => [v, k]));
let displayUnits = null;
/** A unit BimCraft shows only while Settings › General › Units has it turned on: turning feet and inches off moves a person to metric. */
const offered = (u) => isOn(TABLE_ID[u]);
export function getDisplayUnits() {
  if (displayUnits && offered(displayUnits)) return displayUnits;
  try { const saved = localStorage.getItem('bimcraft.model.units'); if (UNITS.includes(saved) && offered(saved)) return saved; } catch (e) { /* no storage */ }
  const star = defaultUnit('length', { offer: Object.values(TABLE_ID) });
  if (star) return FROM_TABLE[star];
  const own = defaultUnits();
  return offered(own) ? own : (UNITS.find(offered) || own);
}
/**
 * The toolbar's unit <select> rebuilt from Settings › General › Units: the units turned on (in the table's order) and
 * `current` always; each option keeps BimCraft's own words (read once from the options ui.inc printed).
 */
export function fillUnitSelect(select, current) {
  if (!select) return [];
  if (!select._bcLabels) select._bcLabels = new Map([...select.options].map((o) => [o.value, o.textContent]));
  const words = select._bcLabels;
  select.value = current;
  return fillSelect(select, 'length', { offer: UNITS.map((u) => [u, TABLE_ID[u]]), keep: [current], label: (id, v) => words.get(v) || v });
}
/** 0.13 sg-2462: the units on offer (Settings › General › Units) in the table's order, plus `keep` always (the New building dialog's picker). */
export const offeredUnits = (keep = '') => UNITS.filter((u) => u === keep || offered(u));
export function setDisplayUnits(unit) {
  if (!UNITS.includes(unit)) return;
  displayUnits = unit;
  try { localStorage.setItem('bimcraft.model.units', unit); } catch (e) { /* this tab */ }
}

/** The default for a new building or a model without a choice: feet and inches where the browser speaks US English. */
export function defaultUnits(lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US') {
  return /^en-(US|LR|MM)$/i.test(lang) ? 'ftin' : 'mm';
}

/**
 * MW.1780: a typed length with its sign, its unit and a sum. → { ok: true, mm } | { ok: false, code, pos, text }
 *   code: 'empty' | 'syntax' | 'unit' (`text` is the mark not known) | 'ambiguous' (a bare number added to a length in a
 *   feet-and-inches project) | 'zero' (divided by zero) | 'area' (two lengths multiplied)
 *   math: false reads one length only (table cells and filters: "1-2" stays text). comma: true where a decimal comma is used
 *   (default: the page's own language), so an English "1,200" is 1200 and not 1.2.
 * The feet-and-inches forms are tried before arithmetic (12'-6" is not a subtraction). The calculator is m3d/lencalc.js.
 */
export function readLen(text, units = 'ftin', { math = true, comma } = {}) {
  let s = plainMarks(text);
  if (!s) return { ok: false, code: 'empty', pos: 0, text: '' };
  if (math) s = readCommas(s, comma ?? usesDecimalComma());
  const bare = FACTOR[units] || INCH;
  const one = oneLength(s, units);
  if (one) return { ok: true, mm: one.value * (one.unit ? 1 : bare) };
  if (!math) return refusal(s, 'syntax');
  const atom = (t) => oneLength(t, units);
  const r = calc(s, atom, { plain: bare });
  if (!r.ok) {
    if (r.code === 'length') return refusal(r.text, 'syntax', r.pos);
    return { ok: false, code: r.code === 'divide' ? 'zero' : r.code === 'area' ? 'area' : 'syntax', pos: r.pos, text: r.text };
  }
  // feet and inches: 2' + 6 could mean six inches or six feet. A bare number that joins a length changes the answer when
  // the unit of a bare number changes; one that only multiplies or divides does not.
  if (units === 'ftin' && r.unit === 1) {
    const again = calc(s, atom, { plain: bare * 7 });
    if (again.ok && Math.abs(again.value - r.value) > 1e-9) return { ok: false, code: 'ambiguous', pos: 0, text: '' };
  }
  return Number.isFinite(r.value) ? { ok: true, mm: r.value + 0 } : { ok: false, code: 'syntax', pos: 0, text: '' };
}

const plainMarks = (text) => String(text ?? '').replace(/[′’‘`´]/g, "'").replace(/[″“”]/g, '"').replace(/''/g, '"').replace(/[−–—]/g, '-').replace(/\s+/g, ' ').trim();
/** Does the language the page is shown in write 1,5 for one and a half? */
export function usesDecimalComma(lang) {
  const l = lang || (typeof document !== 'undefined' && document.documentElement?.lang) || (typeof navigator !== 'undefined' && navigator.language) || 'en';
  try { return new Intl.NumberFormat(l).format(1.5).includes(','); } catch { return false; }
}
function readCommas(s, comma) {
  if (!s.includes(',')) return s;
  // where the point is the decimal mark, 1,200 and 12,000,000.5 are thousands (0,500 is not)
  if (!comma) s = s.replace(/(^|[^\d.,])([1-9]\d{0,2}(?:,\d{3})+)(?![\d,])/g, (all, lead, n) => lead + n.replace(/,/g, ''));
  return s.replace(/(\d),(?=\d)/g, '$1.');
}

/** One length, no arithmetic, its leading sign kept → { value (mm, or a bare number), unit } | null. */
function oneLength(text, units) {
  let s = String(text).trim(), sign = 1;
  if (s[0] === '-' || s[0] === '+') { if (s[0] === '-') sign = -1; s = s.slice(1).trim(); }
  if (!s || s[0] === '-' || s[0] === '+') return null;
  // a bare number, fraction or mixed number is in the display unit (the factor is the caller's)
  const n = readNumber(s);
  if (n !== null) return Number.isFinite(n) ? { value: sign * n, unit: false } : null;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*'\s*-?\s*(\d+(?:\.\d+)?)?(?:\s+(\d+)\/(\d+))?\s*"?$/);
  let v = m ? (Number(m[1]) * 12 + Number(m[2] || 0) + (m[3] ? Number(m[3]) / Number(m[4]) : 0)) * INCH : parseLength(s, FACTOR[units] || INCH);
  // any other length mark in the shared table (0.7 UNITS): 2.5 dm, 3 yd, 1 ch, 10 US ft, 400 nm
  if (!Number.isFinite(v)) { const r = parseTo(s, 'length', 'mm'); v = r.ok ? r.value : NaN; }
  return Number.isFinite(v) ? { value: sign * v, unit: true } : null;
}
/** 'unit' when a number is followed by a mark no length has, else `code`. */
function refusal(text, code, pos = 0) {
  const m = /^[-+]?[\d.,/\s'"]*\d[\d.,/\s'"]*?\s*([\p{L}µ°%#]+)\.?$/u.exec(String(text).trim());
  if (m && !parseTo('1 ' + m[1], 'length', 'mm').ok) return { ok: false, code: 'unit', pos, text: m[1] };
  return { ok: false, code, pos, text: String(text) };
}

let lastRefusal = null;
/** Text → millimetres (NaN when it is not a length). Bare numbers: inches ('ftin') or the display unit. */
export function parseLen(text, units = 'ftin', opt) {
  const r = readLen(text, units, opt);
  lastRefusal = r.ok || r.code === 'empty' ? null : r;
  return r.ok ? r.mm : NaN;
}
/** Why the last parseLen refused, as { key, vars } for the language system (the general line when it did not refuse). */
export function lenWhyKey(r = lastRefusal) {
  if (!r || r.ok || r.code === 'empty') return { key: 'model.err.length', vars: {} };
  return { key: 'model.err.length.' + r.code, vars: r.code === 'unit' ? { unit: r.text } : {} };
}
export const lenWhy = (t, r) => { const w = lenWhyKey(r); return t(w.key, w.vars); };
/** For a box whose label names its unit (render/len-box.js): text → { ok, value in `unit` } | { ok: false, why }. */
export const boxReader = (t) => (text, unit = 'm') => {
  const u = unit === 'ft' ? 'ftdec' : unit;
  const r = readLen(text, u);
  return r.ok ? { ok: true, value: r.mm / (FACTOR[u] || INCH) } : { ok: false, why: lenWhy(t, r) };
};

/**
 * What the wall tool (and anything placed by points) takes from the keyboard after the first point:
 *   12'6"            a length along the direction the pointer shows       → { kind: 'len', len }
 *   12'6"<30         a length at an angle (degrees, counter-clockwise from +X) → { kind: 'polar', len, angle }
 *   @1200,-300       a step from the last point                            → { kind: 'rel', dx, dy }
 *   1200,3400        a point                                               → { kind: 'abs', x, y }
 * → null when it is none of these.
 */
export function parseTyped(text, units = 'ftin', { math = false } = {}) {   // MW.1780: the drawing boxes pass math
  const s = String(text ?? '').trim();
  if (!s) return null;
  const pair = (t) => {
    const parts = splitPair(t);
    if (!parts) return null;
    const a = parseLen(parts[0], units, { math }), b = parseLen(parts[1], units, { math });
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
  };
  if (s.startsWith('@')) { const p = pair(s.slice(1)); return p ? { kind: 'rel', dx: p[0], dy: p[1] } : null; }
  const lt = s.indexOf('<');
  if (lt > 0) {
    const len = parseLen(s.slice(0, lt), units, { math }), angle = Number(s.slice(lt + 1).trim().replace(/°$/, ''));
    return Number.isFinite(len) && len > 0 && Number.isFinite(angle) ? { kind: 'polar', len, angle } : null;
  }
  if (/[,;]/.test(s)) { const p = pair(s); return p ? { kind: 'abs', x: p[0], y: p[1] } : null; }
  const len = parseLen(s, units, { math });
  return Number.isFinite(len) && len > 0 ? { kind: 'len', len } : null;
}

/** "a, b" or "a; b" (a comma inside a number is not allowed, so the first separator splits). */
function splitPair(t) {
  const i = t.search(/[,;]/);
  if (i < 0) return null;
  const a = t.slice(0, i).trim(), b = t.slice(i + 1).trim();
  return a && b ? [a, b] : null;
}

/** An angle in degrees as text, to 0.1°. */
export const fmtAngle = (deg) => { let a = Math.round(((deg % 360) + 360) % 360 * 10) / 10; if (a === 360) a = 0; return a + '°'; };
/** Square millimetres → m² (to 0.01) or ft² (to 0.1), as text with the unit. */
export function fmtArea(mm2, units = 'ftin') {
  if (isMetric(units)) return (Math.round(mm2 / 1e4) / 100).toFixed(2) + ' m²';   // i18n-ignore: unit symbol
  return (Math.round(mm2 / (304.8 * 304.8) * 10) / 10).toFixed(1) + ' ft²';   // i18n-ignore: unit symbol
}

/** A roof pitch typed as a rise over 12 ("6/12", "6:12", "6 in 12") or in degrees ("30", "30°") → degrees, or NaN. */
export function parsePitch(text) {
  const s = String(text ?? '').trim().replace(/°$/, '').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(?:\/|:|in)\s*(\d+(?:\.\d+)?)$/i);
  if (m) { const run = Number(m[2]); return run > 0 ? Math.atan(Number(m[1]) / run) * 180 / Math.PI : NaN; }
  const d = Number(s);
  return Number.isFinite(d) && s !== '' ? d : NaN;
}
/** A pitch as text: a rise over 12 to 1/4 in feet and inches, else degrees to 0.1°. */
export function fmtPitch(deg, units = 'ftin') {
  if (!isMetric(units)) { const r = Math.round(Math.tan(deg * Math.PI / 180) * 12 * 4) / 4; return r + '/12'; }
  return (Math.round(deg * 10) / 10) + '°';
}

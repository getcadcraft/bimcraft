/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-alt.js: a second unit in brackets on a dimension (0.13 MU.2): 12'-6" [381 cm]. These are the alternate units of a CAD
 * dimension style (DXF DIMALT…): one setting for the drawing, kept in the IFC on IfcProject as the property set
 * CadCraft_DimensionStyle { AltUnits }, and a dimension (dim, chain, spot level, wall dimension) may carry its own `alt` in its
 * Spec: one of display-units.js UNITS, or 'none'. No `alt` = the drawing's second unit. No DOM.
 *
 *   cleanAlt(a) → a unit | 'none' | ''               readDrawingAlt(w) → a unit | ''
 *   altOf(rec, drawingAlt, units) → the unit in brackets, or '' (no second unit, or the unit the dimension already shows;
 *                                   `units` = the drawing's units)
 *   withAlt(fmt, alt) → (mm → text)          withoutAlt(text) → the text without its second unit
 *   sayOnce(dims)     a scene's dimensions: one that reads the same figure twice (12 cm [12 cm]) keeps it once
 *   altStyleVars(alt, fileUnitMm) → the DIMALT… dimension-style variables DWG and DXF carry for that second unit
 */
import { UNITS, FACTOR, INCH, lenMark, unitMark } from './display-units.js';
import { ids } from './ifc-util.js';

export const DIM_STYLE_PSET = 'CadCraft_DimensionStyle';
export const cleanAlt = (a) => (a === 'none' || UNITS.includes(a) ? a : '');

export function readDrawingAlt(w) {
  try {
    const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
    const a = project === undefined ? '' : w.readPset(project, DIM_STYLE_PSET)?.AltUnits;
    return UNITS.includes(a) ? a : '';
  } catch (e) { return ''; }
}

export function altOf(rec, drawingAlt, units) {
  const main = UNITS.includes(rec?.units) ? rec.units : units, a = cleanAlt(rec?.alt) || drawingAlt;
  return UNITS.includes(a) && a !== main ? a : '';
}

/** The words of `fmt` with the second unit after them; the second one always carries its mark (feet-inches marks itself). */
export const withAlt = (fmt, alt) => (UNITS.includes(alt) ? (mm) => fmt(mm) + ' [' + lenMark(mm, alt) + ']' : fmt);
/** What a view writes where both units do not fit between the extension lines: the first one, as before there was a second. */
export const withoutAlt = (text) => text.replace(/ \[[^\]]*\]/, '');
/** For whatever rewrites a dimension's first figure after its second unit is on (an element's own units can turn it into the same one). */
export function sayOnce(dims) {
  for (const d of dims || []) {
    const one = d.alt ? d.text.replace(/^(.*?) \[\1\]/, '$1') : d.text;
    if (one !== d.text) { d.text = one; d.alt = ''; }
  }
}

/** Decimals of each unit, as display-units.js fmtLen writes it, except mm below 10 (feet-inches: 4 = to 1/16"). */
const DECIMALS = { mm: 0, cm: 2, m: 2, in: 3, ftdec: 2, ftin: 4 };
/**
 * DIMALTF turns the measured length, in the file's own units (`fileUnitMm` millimetres each), into the second unit. DIMALTU 2 is
 * decimal and 4 architectural (feet and inches, from inches). DIMALTZ: 8 drops trailing zeros; 3 keeps zero inches and drops zero
 * feet. DIMAPOST is the unit's mark after the number.
 */
export function altStyleVars(alt, fileUnitMm) {
  const ftin = alt === 'ftin';
  return {
    DIMALT: 1, DIMALTF: fileUnitMm / (ftin ? INCH : FACTOR[alt]), DIMALTU: ftin ? 4 : 2, DIMALTD: DECIMALS[alt], DIMALTZ: ftin ? 3 : 8,
    DIMALTRND: 0, DIMAPOST: ftin ? '' : ' ' + unitMark(alt),
  };
}

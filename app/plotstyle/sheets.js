/* SPDX-License-Identifier: Apache-2.0 */
// plotstyle/sheets.js — the standard papers and unit helpers of cadcraft/dev/sheets.js, cut unchanged by tools/bimcraft-test/plotstyle-sync.mjs. Never edit.

import { t as tr } from '../i18n.js';
const EN = {"sheets.paper.letter":"Letter (11 × 8.5 in)","sheets.paper.legal":"Legal (14 × 8.5 in)","sheets.paper.ansi_b":"Tabloid / ANSI B (17 × 11 in)"}; // i18n-ignore: standard paper size names
const t = (k) => { const s = tr(k); return s === k && EN[k] ? EN[k] : s; };

/** Landscape sizes (w ≥ h). ISO in millimetres, ANSI and ARCH in inches. */
export const PAPERS = [
  { key: 'iso-a4', label: 'ISO A4 (297 × 210 mm)', w: 297, h: 210, unit: 'mm' },
  { key: 'iso-a3', label: 'ISO A3 (420 × 297 mm)', w: 420, h: 297, unit: 'mm' },
  { key: 'iso-a2', label: 'ISO A2 (594 × 420 mm)', w: 594, h: 420, unit: 'mm' },
  { key: 'iso-a1', label: 'ISO A1 (841 × 594 mm)', w: 841, h: 594, unit: 'mm' },
  { key: 'iso-a0', label: 'ISO A0 (1189 × 841 mm)', w: 1189, h: 841, unit: 'mm' },
  // "full bleed" (AutoCAD's name): the same ISO sheets with no margin, the whole paper printable (a title block frame drawn to the edge)
  ...[['A4', 297, 210], ['A3', 420, 297], ['A2', 594, 420], ['A1', 841, 594], ['A0', 1189, 841]].map(([a, w, h]) => ({
    key: 'iso-fb-' + a.toLowerCase(), label: 'ISO full bleed ' + a + ' (' + w + ' × ' + h + ' mm)', w, h, unit: 'mm',
    margins: Object.freeze({ left: 0, bottom: 0, right: 0, top: 0 }), bleed: true, media: 'ISO_full_bleed_' + a })),
  { key: 'letter', get label() { return t('sheets.paper.letter'); }, w: 11, h: 8.5, unit: 'in' },
  { key: 'legal', get label() { return t('sheets.paper.legal'); }, w: 14, h: 8.5, unit: 'in' },
  { key: 'ansi-b', get label() { return t('sheets.paper.ansi_b'); }, w: 17, h: 11, unit: 'in' },
  { key: 'ansi-c', label: 'ANSI C (22 × 17 in)', w: 22, h: 17, unit: 'in' },
  { key: 'ansi-d', label: 'ANSI D (34 × 22 in)', w: 34, h: 22, unit: 'in' },
  { key: 'arch-c', label: 'ARCH C (24 × 18 in)', w: 24, h: 18, unit: 'in' },
  { key: 'arch-d', label: 'ARCH D (36 × 24 in)', w: 36, h: 24, unit: 'in' },
  { key: 'arch-e', label: 'ARCH E (48 × 36 in)', w: 48, h: 36, unit: 'in' },
];
export const paperByKey = (k) => PAPERS.find((p) => p.key === k) || null;
/** The standard paper a sheet of w × h (in its unit) is, either way round, within 0.5 %; else null. bleed: the full bleed one of that size, if any. */
export function matchPaper(w, h, unit, bleed = false) {
  const k = UNIT_MM[unit] || 1;
  const [a, b] = [Math.max(w, h) * k, Math.min(w, h) * k];
  const same = (p) => { const pk = UNIT_MM[p.unit]; return Math.abs(p.w * pk - a) <= a * 0.005 && Math.abs(p.h * pk - b) <= b * 0.005; };
  return (bleed && PAPERS.find((p) => p.bleed && same(p))) || PAPERS.find((p) => !p.bleed && same(p)) || null;
}

/** Millimetres per unit. */
export const UNIT_MM = {
  millimeters: 1, centimeters: 10, meters: 1000, kilometers: 1e6, inches: 25.4, feet: 304.8, yards: 914.4,
  miles: 1609344, microinches: 25.4e-6, mils: 0.0254, mm: 1, in: 25.4, ussurveyfeet: 1200000 / 3937,
};
export const IMPERIAL = new Set(['inches', 'feet', 'ussurveyfeet', 'yards', 'miles', 'microinches', 'mils']);
export const isImperial = (doc) => IMPERIAL.has(doc.meta.units);

/** Model units in millimetres (unitless = the paper's unit). */
export const modelMm = (doc, paperUnit) => UNIT_MM[doc.meta.units] || UNIT_MM[paperUnit] || 1;
/** Paper units per model unit for a scale 1:n. */
export const sOf = (doc, paperUnit, n) => modelMm(doc, paperUnit) / UNIT_MM[paperUnit] / n;
/** The n of 1:n for a viewport scale s. */
export const nOf = (doc, paperUnit, s) => modelMm(doc, paperUnit) / UNIT_MM[paperUnit] / s;

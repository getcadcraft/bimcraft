/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-standard.js (MW.1687): one choice that sets the pen weights, the line types and the dimension ends of a project.
 * DOM-free; bin/test-bimcraft.mjs --drawstd. The window is drawing-standard-ui.js, the drawing of ends and dashes dim-ends.js.
 *
 * In the file: CadCraft_DrawingStandard on the IfcProject, a JSON text per key, each { format: 'cadcraft-drawstd', version: 1, … }:
 *   'ends'    { kind, size }           'lines'  { dashes: { <line kind>: [mm…] } }   (only what differs from line-kinds.js)
 *   'chosen'  { id }                   'own'    { standards: [ { id, name, pen, penSet, dashes, ends, countries } ] }
 *   'country' { code }                 (two letters, typed by a person in Project information)
 * The pen set stays where it was (CadCraft_PenSets, the project's choice). An older BimCraft has none of these and draws as before.
 *
 * Built in, four starting sets named by what they are, never after a country or a standard. The two tick sets change no pen
 * (today's pens) and no dash, so "Metric, ticks" draws exactly as a project with nothing chosen.
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { LINE_KINDS } from './line-kinds.js';
import { PENSETS_PSET, PEN_SETS, FOLLOW, PALETTES, readPenSets, cleanSet } from './pen-sets.js';
import { cleanEnds, DEFAULT_ENDS } from './dim-ends.js';

export const DRAWSTD_PSET = 'CadCraft_DrawingStandard';
export const DASH_KINDS = Object.keys(LINE_KINDS).filter((k) => LINE_KINDS[k].dash);
export const OWN_MAX = 30;
export const BUILTINS = [
  { id: 'b:metric-ticks', key: 'metric-ticks', pen: '', dashes: {}, ends: { kind: 'tick', size: 1 } },
  { id: 'b:metric-arrows', key: 'metric-arrows', pen: FOLLOW, dashes: {}, ends: { kind: 'arrow', size: 2.5 } },
  { id: 'b:metric-dots', key: 'metric-dots', pen: FOLLOW, dashes: {}, ends: { kind: 'dot', size: 1.2 } },
  { id: 'b:imperial-ticks', key: 'imperial-ticks', pen: '', dashes: {}, ends: { kind: 'tick', size: 1 } },
];
/** ISO 3166-1 alpha-2; the names are the browser's own, in the page's language. */
export const COUNTRIES = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FO FR GA GB GD GE GF GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MQ MR MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WS XK YE YT ZA ZM ZW'.split(' ');
export const cleanCountry = (c) => { const v = String(c ?? '').trim().toUpperCase(); return COUNTRIES.includes(v) ? v : ''; };

/** A line type set: only the dashed kinds, 2 to 8 lengths of 0.1 to 50 mm, an even count; what equals today's is left out. */
export function cleanDashes(d) {
  const out = {};
  for (const k of DASH_KINDS) {
    const a = Array.isArray(d?.[k]) ? d[k].map((v) => Math.round(Number(v) * 100) / 100) : null;
    if (!a || a.length < 2 || a.length > 8 || a.length % 2 || !a.every((v) => v >= 0.1 && v <= 50)) continue;
    if (a.join() !== LINE_KINDS[k].dash.join()) out[k] = a;
  }
  return out;
}
/** "3, 1.5" (or spaces) → [3, 1.5]; '' → null; false when it is not a dash. */
export function parseDash(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const a = t.split(/[\s,;]+/).filter(Boolean).map(Number);
  return a.length >= 2 && a.length <= 8 && a.length % 2 === 0 && a.every((v) => v >= 0.1 && v <= 50) ? a : false;
}
const PEN_ID = (v) => String(v ?? '').slice(0, 24);
/** One own standard (from the project or a file), or null. */
export function cleanStandard(s) {
  if (!s || typeof s !== 'object' || typeof s.name !== 'string') return null;
  const name = s.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 64);
  if (!name) return null;
  const pen = PEN_ID(s.pen), own = pen && pen !== FOLLOW && !PEN_SETS[pen] ? cleanSet({ ...s.penSet, id: pen }) : null;
  return {
    id: /^o[a-z0-9]{1,12}$/.test(String(s.id)) ? String(s.id) : newId(), name, pen, penSet: own, dashes: cleanDashes(s.dashes), ends: cleanEnds(s.ends),
    countries: [...new Set((Array.isArray(s.countries) ? s.countries : []).map(cleanCountry).filter(Boolean))].slice(0, 60),
  };
}
export const newId = () => 'o' + Math.random().toString(36).slice(2, 9);

// ---------------------------------------------------------------------------------------------------- the file
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const parse = (v) => { try { const o = v ? JSON.parse(v) : null; return o && o.format === 'cadcraft-drawstd' ? o : null; } catch (e) { return null; } };
const text = (o) => JSON.stringify({ format: 'cadcraft-drawstd', version: 1, ...o });
export function emptyState() { return { ends: { ...DEFAULT_ENDS }, dashes: {}, own: [], chosen: '', country: '' }; }
export function readDrawStdFrom(ps) {
  const out = emptyState();
  const e = parse(ps?.ends), l = parse(ps?.lines), o = parse(ps?.own), c = parse(ps?.chosen), n = parse(ps?.country);
  if (e) out.ends = cleanEnds(e);
  if (l) out.dashes = cleanDashes(l.dashes);
  if (o && Array.isArray(o.standards)) out.own = o.standards.slice(0, OWN_MAX).map(cleanStandard).filter(Boolean);
  if (c) out.chosen = String(c.id || '').slice(0, 24);
  if (n) out.country = cleanCountry(n.code);
  return out;
}
export function readDrawStd(w) { const pj = projectOf(w); return pj === undefined ? emptyState() : readDrawStdFrom(w.readPset(pj, DRAWSTD_PSET)); }

const put = (w, key, value) => w.upsertPset(projectOf(w), DRAWSTD_PSET, [[key, 'IFCTEXT', value]]);
const done = (w) => ({ id: projectOf(w), ids: [] });
/** Choosing a standard: its pen set, line types and dimension ends, in one undo step. The project's palette stays. */
export function applyStandard(std) {
  return op((w) => {
    const pens = readPenSets(w), palette = PALETTES[pens.project?.palette] ? pens.project.palette : '';
    const own = std.penSet && !pens.own.some((s) => s.id === std.penSet.id) ? [...pens.own, std.penSet].slice(0, 50) : null;
    const pj = projectOf(w), ptext = (o) => JSON.stringify({ format: 'cadcraft-pensets', version: 1, ...o });
    const props = [['project', 'IFCTEXT', std.pen || palette ? ptext({ set: std.pen || '', palette }) : '']];
    if (own) props.push(['own', 'IFCTEXT', ptext({ sets: own })]);
    w.upsertPset(pj, PENSETS_PSET, props);
    w.upsertPset(pj, DRAWSTD_PSET, [['ends', 'IFCTEXT', text(cleanEnds(std.ends))], ['lines', 'IFCTEXT', text({ dashes: cleanDashes(std.dashes) })], ['chosen', 'IFCTEXT', text({ id: std.id })]]);
    return done(w);
  });
}
export const setEnds = (ends) => op((w) => { put(w, 'ends', text(cleanEnds(ends))); return done(w); });
export const setLineTypes = (dashes) => op((w) => { put(w, 'lines', text({ dashes: cleanDashes(dashes) })); return done(w); });
export const setCountry = (code) => op((w) => { put(w, 'country', text({ code: cleanCountry(code) })); return done(w); });
/** The own standards replaced as a list; `chosen` (optional) marks one as the standard in use, without changing anything else. */
export function setOwnStandards(list, chosen) {
  const L = (list || []).map(cleanStandard).filter(Boolean).slice(0, OWN_MAX);
  return op((w) => {
    put(w, 'own', text({ standards: L }));
    if (chosen !== undefined) put(w, 'chosen', text({ id: chosen }));
    return done(w);
  });
}

// ------------------------------------------------------------------------------------------------- what is in use
export const findStandard = (state, id) => BUILTINS.find((s) => s.id === id) || state.own.find((s) => s.id === id) || null;
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
/** The chosen standard with one of the three changed by hand since. `pen` = the project's pen set choice. */
export function isChanged(state, pen) {
  const s = findStandard(state, state.chosen);
  if (!s) return false;
  return (s.pen || '') !== (pen || '') || !same(cleanDashes(s.dashes), state.dashes) || s.ends.kind !== state.ends.kind || s.ends.size !== state.ends.size;
}
/** The three choices as they stand, saved under a name. */
export function fromCurrent(state, penSets, name, countries = []) {
  const pen = penSets.project?.set || '';
  return cleanStandard({ id: newId(), name, pen, penSet: penSets.own.find((s) => s.id === pen) || null, dashes: state.dashes, ends: state.ends, countries });
}
/**
 * The standard to offer for the project's country: the first own standard tied to it, else the built-in that fits the units.
 * null with no country, or when that standard is already in use unchanged. tiedOnly: only an own standard tied to the country.
 */
export function offerFor(state, pen, metric, { tiedOnly = false } = {}) {
  if (!state.country) return null;
  let s = state.own.find((x) => x.countries.includes(state.country)) || null;
  if (!s && !tiedOnly) s = findStandard(state, metric ? 'b:metric-ticks' : 'b:imperial-ticks');
  if (!s || (state.chosen === s.id && !isChanged(state, pen))) return null;
  return s;
}

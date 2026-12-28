/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-symbols.js — your own annotation symbols and door / window tag heads (MW.748). No DOM: tools/bimcraft-test/anno-symbols-test.mjs
 * runs it in Node. Both are families drawn in PAPER millimetres round their origin (family editor, Plan symbol tab), as the line-end heads
 * of anno-heads.js are, so they are the same size on paper at every scale.
 *   'annotation_symbol'  placed by hand. In a floor plan, ceiling plan, callout or drafting view it is a plan annotation (plan-annos.js,
 *                        kind 'symbol'); in an elevation or a section it is kept with the view, below.
 *   'annotation_tag'     a door or window tag head: its text names the element's fields, TAG_FIELDS; chosen in the tag style (tag-style.js).
 *
 *   symbolFamilies(w) · tagHeadFamilies(w) → [{ key, name }]      symbolLookup(w) → (key) → geometry | null
 *   turnGeometry(geometry, degrees) · scaleGeometry(geometry, k) · geometryBounds(geometry) → [x0, y0, x1, y1] paper mm
 *   fillTagFields(geometry, { Mark, Type, Width, Height, Size, Info, Label }) → geometry with the words written in
 *   readViewSymbols(w, key?) → [{ id, view, x, y, rot, family }]   (x, y in view mm, as the view's notes)
 *   addViewSymbol({ view, x, y, rot, family }) · changeViewSymbol(id, ch) · removeViewSymbol(id) → ops
 *   Stored: CadCraft_ViewSymbols on the project, one IfcText per symbol ("symbol-<n>": JSON).
 */
import { op } from './model-ops.js';
import { familyIndex } from './family-model.js';
import { headGeometry } from './anno-heads.js';
import { ids } from './ifc-util.js';
import { fmtLen, lenMark } from './display-units.js';

export const SYMBOL_CATEGORY = 'annotation_symbol';
export const TAG_CATEGORY = 'annotation_tag';
export const SYMBOL_TEXT = 'Text';   // the instance text parameter a placed symbol can say its own words with
export const SYMBOL_TEXT_MAX = 40;
export const TAG_FIELDS = ['Mark', 'Type', 'Width', 'Height', 'Size', 'Info'];
export const VIEW_SYMBOLS_PSET = 'CadCraft_ViewSymbols';
export const FAMILY_KEY_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const VIEW_RE = /^(elevation:(north|east|south|west)|section:[0-9A-Za-z_$]{22})$/;
const ITEM_RE = /^symbol-([0-9]{1,7})$/;

const familiesOf = (w, category) => [...familyIndex(w).groups].filter(([, g]) => g.fam?.category === category).map(([key, g]) => ({ key, name: g.fam.name }));
export const symbolFamilies = (w) => familiesOf(w, SYMBOL_CATEGORY);
export const tagHeadFamilies = (w) => familiesOf(w, TAG_CATEGORY);
/** (key) → the family's geometry in paper mm, or null (the family is gone or draws nothing). Read once per key. */
export function symbolLookup(w) {
  const seen = new Map();
  let idx = null;
  return (key, words) => {
    const id = words ? key + '\n' + words : key;
    if (!seen.has(id)) {
      let g = null;
      try { idx ||= familyIndex(w); g = headGeometry(idx.groups.get(key)?.fam, words ? { [SYMBOL_TEXT]: words } : {}); } catch (e) { g = null; }
      seen.set(id, g);
    }
    return seen.get(id);
  };
}
/** The text a family's symbol says when the placed symbol has none of its own, or null: the family has no text of its own to type. */
export function symbolTextOf(w, key) {
  const p = familyIndex(w).groups.get(key)?.fam?.params?.find((x) => x.key === SYMBOL_TEXT && x.kind === 'text' && x.instance);
  return p ? String(p.value ?? '') : null;
}

const mapGeometry = (geom, point, text) => (geom || []).map((it) => (it.kind === 'text' ? { ...it, ...text(it), at: point(it.at) } : { ...it, pts: it.pts.map(point) }));
/** A text's angle kept readable from the bottom or the right of the sheet: never upside down (texts are centred, so they stay put). */
const readable = (a) => { const n = ((a % 360) + 360) % 360; return n > 90.001 && n <= 270.001 ? n - 180 : n > 180 ? n - 360 : n; };
/** The geometry turned anticlockwise about its origin. */
export function turnGeometry(geom, degrees) {
  const d = Number(degrees) || 0;
  if (!d) return geom;
  const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return mapGeometry(geom, (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c], (it) => ({ rot: readable((it.rot || 0) + d) }));
}
export const scaleGeometry = (geom, k) => mapGeometry(geom, (p) => [p[0] * k, p[1] * k], (it) => ({ h: it.h * k }));
/** The box round the drawing, paper mm; a text counts by about its drawn width. Never empty: at least 2 mm round the origin. */
export function geometryBounds(geom) {
  let x0 = -1, y0 = -1, x1 = 1, y1 = 1;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const it of geom || []) {
    if (it.kind !== 'text') { for (const p of it.pts) add(p[0], p[1]); continue; }
    const w = String(it.text).length * it.h * 0.62 / 2, h = it.h / 2, a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    for (const [u, v] of [[-w, -h], [w, -h], [w, h], [-w, h]]) add(it.at[0] + u * c - v * s, it.at[1] + u * s + v * c);
  }
  return [x0, y0, x1, y1];
}
/** What a tag head's fields say for one door or window: o { mark, typeName, width, height (mm), ownUnits? (0.13 MU.3) }, info = the tag style's second line. */
export function tagWords(o, info, unit = 'mm') {
  const w = Number(o?.width), h = Number(o?.height), mark = o?.mark || '';
  const len = (v) => (v > 0 ? (o.ownUnits && o.ownUnits !== unit ? lenMark(v, o.ownUnits) : fmtLen(v, unit)) : '');
  return { Mark: mark, Label: mark, Type: o?.typeName || '', Width: len(w), Height: len(h), Size: w > 0 && h > 0 ? len(w) + ' \u00d7 ' + len(h) : '', Info: info || '' };
}
/** The geometry with an element's words written into its text. A field with no value is left empty; an unknown code stays as typed. */
export function fillTagFields(geom, fields) {
  const fill = (s) => String(s).replace(/\{(Mark|Type|Width|Height|Size|Info|Label)\}/g, (m, k) => String(fields?.[k] ?? '').replace(/\s+/g, ' ').trim());
  return (geom || []).map((it) => (it.kind === 'text' ? { ...it, text: fill(it.text) } : it));
}

// ------------------------------------------------------------------------------------------------- symbols in elevations and sections
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const coord = (v) => (Number.isFinite(Number(v)) && Math.abs(Number(v)) <= 1e9 ? Math.round(Number(v) * 100) / 100 : null);
function clean(o) {
  const x = coord(o?.x), y = coord(o?.y), rot = Number(o?.rot) || 0;
  if (x === null || y === null || !Number.isFinite(rot) || !VIEW_RE.test(o.view || '') || !FAMILY_KEY_RE.test(o.family || '')) return null;
  return { view: o.view, x, y, rot: ((rot % 360) + 360) % 360, family: o.family };
}
export function readViewSymbols(w, key = null) {
  const out = [];
  try {
    const p = project(w), set = p === undefined ? null : w.readPset(p, VIEW_SYMBOLS_PSET);
    for (const [name, raw] of Object.entries(set || {})) {
      if (!ITEM_RE.test(name)) continue;
      let s = null;
      try { s = clean(JSON.parse(String(raw))); } catch (e) { s = null; }
      if (s && (!key || s.view === key)) out.push({ id: name, ...s });
    }
  } catch (e) { return []; }
  return out.sort((a, b) => Number(a.id.slice(7)) - Number(b.id.slice(7)));
}
const write = (w, id, spec) => w.upsertPset(project(w), VIEW_SYMBOLS_PSET, [[id, 'IFCTEXT', spec ? JSON.stringify(spec) : '']]);   // '' = removed (the reader skips it)
const result = (id) => ({ id: null, ids: [], symbol: id });
export function addViewSymbol(spec) {
  const s = clean(spec);
  return op((w) => {
    if (!s) refuse('annos.err.invalid');
    let n = 1;
    for (const x of readViewSymbols(w)) n = Math.max(n, Number(x.id.slice(7)) + 1);
    write(w, 'symbol-' + n, s);
    return result('symbol-' + n);
  });
}
export function changeViewSymbol(id, change) {
  return op((w) => {
    const old = readViewSymbols(w).find((x) => x.id === id);
    if (!old) refuse('model.err.gone');
    const s = clean({ ...old, ...change });
    if (!s) refuse('annos.err.invalid');
    write(w, id, s);
    return result(id);
  });
}
export function removeViewSymbol(id) {
  return op((w) => {
    if (!readViewSymbols(w).some((x) => x.id === id)) refuse('model.err.gone');
    write(w, id, null);
    return result(id);
  });
}

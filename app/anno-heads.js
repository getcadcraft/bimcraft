/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-heads.js — your own grid, level and section heads (MW.698). No DOM: tools/bimcraft-test/anno-heads-test.mjs runs it in Node.
 *
 * A head is a family of the category 'annotation_head' (the family editor's Plan symbol tab): lines, shapes, fills and text in PAPER
 * millimetres round its origin, its text naming the label fields {Label} {Elevation} {Sheet} {View}. A head type says which head
 * stands at each end of a grid line, a level line or a section line ('builtin' | 'none' | a head family's key); a grid type also has a
 * line pattern, a colour and a gap in the middle. Types, and which line / level / section uses which, are one JSON record on the
 * IfcProject (CadCraft_HeadTypes.Data); nothing assigned = the built-in heads, so older files draw as before.
 *   use.grid is keyed by the line's label, use.level and use.section by GlobalId.
 *
 *   headBook(w) → { types, use, families, grid(tag) → style | null, level(guid) → style | null, section(guid) → style | null }
 *                 style = { name, start, end: 'builtin' | 'none' | geometry, pattern, color, gap }
 *   headItems(geometry, at, dir, fields, { centered, color }) → sheet items in paper mm (y up): the head standing just past the line
 *                 end `at`, going the unit way `dir`, upright
 *   gridEnds(x) → { start, end }       what a grid line of a scene shows at each end ('builtin' | geometry | null)
 *   gapSegments(a, b, gap) → [[p, q]…]
 *   ops: saveHeadType(type) · removeHeadType(id) · setHeadUse(kind, keys, typeId)
 */
import { op } from './model-ops.js';
import { familyIndex, evaluateFamily } from './family-model.js';
import { symbolGeometry } from './family-symbol.js';
import { ids, val } from './ifc-util.js';
import { isPaperCategory } from './family-categories.js';

export const HEAD_CATEGORY = 'annotation_head';
export const HEAD_PSET = 'CadCraft_HeadTypes';
export const HEAD_KINDS = ['grid', 'level', 'section'];
export const PATTERNS = { dashdot: [5, 1, 0.6, 1], solid: null, dashed: [3, 1.5], dotted: [0.6, 1] };
export const LABEL_FIELDS = ['Label', 'Elevation', 'Sheet', 'View'];
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const ID_RE = /^h[0-9]{1,6}$/;

export const isHeadFamily = (fam) => fam?.category === HEAD_CATEGORY;
/** A new type of this kind, as the dialog starts it. */
export const defaultType = (kind) => ({ id: '', kind, name: '', start: kind === 'level' ? 'none' : 'builtin', end: 'builtin', pattern: 'dashdot', color: '', gap: 0 });

function cleanType(t) {
  if (!t || !HEAD_KINDS.includes(t.kind)) return null;
  const d = defaultType(t.kind), head = (v, fb) => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(v) ? v : fb);
  const gap = Number(t.gap);
  return { id: ID_RE.test(t.id) ? t.id : '', kind: t.kind, name: String(t.name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60),
    start: head(t.start, d.start), end: head(t.end, d.end), pattern: Object.hasOwn(PATTERNS, t.pattern) ? t.pattern : 'dashdot',
    color: COLOR_RE.test(t.color) ? t.color.toLowerCase() : '', gap: Number.isFinite(gap) && gap > 0 ? Math.min(gap, 10000) : 0 };
}
function cleanData(o) {
  const out = { v: 1, types: [], use: { grid: {}, level: {}, section: {} } };
  for (const t of Array.isArray(o?.types) ? o.types.slice(0, 200) : []) { const c = cleanType(t); if (c && c.id && c.name && !out.types.some((x) => x.id === c.id)) out.types.push(c); }
  for (const k of HEAD_KINDS) for (const [key, id] of Object.entries(o?.use?.[k] || {}).slice(0, 5000)) if (key !== '__proto__' && out.types.some((t) => t.id === id && t.kind === k)) out.use[k][key] = id;
  return out;
}
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export function readHeadData(w) {
  try {
    const p = projectId(w), s = p === undefined ? null : w.readPset(p, HEAD_PSET);
    return cleanData(s?.Data ? JSON.parse(String(s.Data)) : null);
  } catch (e) { return cleanData(null); }
}
function writeData(w, data) { w.upsertPset(projectId(w), HEAD_PSET, [['Data', 'IFCTEXT', JSON.stringify(cleanData(data))]]); }

/** A head family drawn: its parts' plain geometry in paper mm, or null when it has nothing to draw. */
export function headGeometry(fam, values = {}) {
  if (!isPaperCategory(fam?.category)) return null;   // MW.748: tag heads and symbols are drawn the same way
  let ev;
  try { ev = evaluateFamily(fam, values, {}); } catch (e) { return null; }
  if (!ev.ok || !ev.symbol?.length) return null;
  return symbolGeometry(ev.symbol, null);
}
/** The head families of the file: [{ key, name }]. */
export function headFamilies(w) {
  return [...familyIndex(w).groups].filter(([, g]) => isHeadFamily(g.fam)).map(([key, g]) => ({ key, name: g.fam.name }));
}

export function headBook(w) {
  const data = readHeadData(w), geo = new Map();
  let idx = null;
  const head = (v) => {
    if (v === 'builtin' || v === 'none') return v;
    if (!geo.has(v)) { idx ||= familyIndex(w); geo.set(v, headGeometry(idx.groups.get(v)?.fam)); }
    return geo.get(v) || 'builtin';   // the head family is gone or empty: the built-in one
  };
  const style = (kind, key) => {
    const id = Object.hasOwn(data.use[kind], key) ? data.use[kind][key] : null, t = id && data.types.find((x) => x.id === id);
    return t ? { name: t.name, start: head(t.start), end: head(t.end), pattern: t.pattern, color: t.color, gap: t.gap } : null;
  };
  return { types: data.types, use: data.use, grid: (tag) => style('grid', tag), level: (guid) => style('level', guid), section: (guid) => style('section', guid) };
}

/** What a scene's grid line shows at its two ends: its type's heads, else the grid's own Bubbles setting. */
export function gridEnds(x) {
  if (x.style) return { start: x.style.start === 'none' ? null : x.style.start, end: x.style.end === 'none' ? null : x.style.end };
  const b = x.bubbles;
  return { start: b !== 'none' && b !== 'end' ? 'builtin' : null, end: b !== 'none' && b !== 'start' ? 'builtin' : null };
}
/** The line a→b with its middle left out (a gap in the same units); whole when the gap is nothing. */
export function gapSegments(a, b, gap) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(gap > 0) || !L) return [[a, b]];
  const g = Math.min(gap, L * 0.9), k0 = (L - g) / 2 / L, k1 = 1 - k0;
  const at = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return [[a, at(k0)], [at(k1), b]];
}

export const fillLabels = (text, fields) => String(text).replace(/\{(Label|Elevation|Sheet|View)\}/g, (m, k) => String(fields?.[k] ?? ''));
/** How far the head reaches from its origin back towards the line (mm): that much it stands past the line's end. */
function reach(geom, dir) {
  let r = null;
  for (const it of geom) for (const p of it.kind === 'text' ? [] : it.pts) { const v = -(p[0] * dir[0] + p[1] * dir[1]); r = r === null ? v : Math.max(r, v); }
  if (r === null) r = Math.max(0, ...geom.map((it) => it.h || 0));
  return r;
}
export function headItems(geom, at, dir, fields = {}, { centered = false, color = '' } = {}) {
  const r = centered ? 0 : reach(geom, dir), c = [at[0] + dir[0] * r, at[1] + dir[1] * r];
  const P = (p) => [c[0] + p[0], c[1] + p[1]], ink = color ? { color } : {}, out = [];
  for (const it of geom) {
    if (it.kind === 'text') {
      const s = fillLabels(it.text, fields);
      if (!s.trim()) continue;
      const a = (it.rot || 0) * Math.PI / 180, q = P(it.at), drop = 0.35 * it.h;   // the text part's point is its middle
      out.push({ t: 'text', s, x: q[0] + Math.sin(a) * drop, y: q[1] - Math.cos(a) * drop, size: it.h * 72 / 25.4, h: it.h, mid: q, rot: a, bold: true, align: 'center', ...ink });
      continue;
    }
    const pts = it.pts.map(P), w = Math.round(0.085 * it.pen * 1000) / 1000;
    if (it.kind === 'ring') {
      const solid = it.fill === 'solid';
      out.push({ t: 'fill', polys: [pts], g: solid ? 0 : 1, ...(solid ? ink : {}) });
      out.push({ t: 'line', pts: [...pts, pts[0]], w, g: 0, ...ink });
    } else out.push({ t: 'line', pts, w, g: 0, ...ink });
  }
  // drawn in layers, whatever the order of the parts: the paper under closed shapes, solid fills, lines, then the words
  const layer = (it) => (it.t === 'fill' ? (it.g === 1 ? 0 : 1) : it.t === 'line' ? 2 : 3);
  return out.sort((a, b) => layer(a) - layer(b));
}

// ------------------------------------------------------------------------------------------------------------- writing
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const none = { id: null, ids: [] };

/** A head type made (no id) or changed. */
export function saveHeadType(type) {
  const t = { ...type };
  return op((w) => {
    const data = readHeadData(w), c = cleanType(t);
    if (!c || !c.name) refuse('heads.err.name');
    if (data.types.some((x) => x.kind === c.kind && x.id !== c.id && x.name.toLowerCase() === c.name.toLowerCase())) refuse('heads.err.taken');
    if (!c.id) { let n = 1; while (data.types.some((x) => x.id === 'h' + n)) n++; c.id = 'h' + n; data.types.push(c); }
    else {
      const i = data.types.findIndex((x) => x.id === c.id);
      if (i < 0) refuse('heads.err.gone');
      data.types[i] = c;
    }
    writeData(w, data);
    return none;
  });
}
export function removeHeadType(id) {
  return op((w) => {
    const data = readHeadData(w);
    data.types = data.types.filter((x) => x.id !== id);
    writeData(w, data);   // cleanData drops what used it
    return none;
  });
}
/** These grid labels / level or section GlobalIds use this type ('' = the built-in heads). */
export function setHeadUse(kind, keys, typeId) {
  const list = [...keys];
  return op((w) => {
    const data = readHeadData(w);
    if (!HEAD_KINDS.includes(kind)) refuse('heads.err.gone');
    for (const k of list) { if (typeId) data.use[kind][k] = typeId; else delete data.use[kind][k]; }
    writeData(w, data);
    return none;
  });
}
/** Inside a writer, when grid labels change: moves [[old, new]] (a rename), copies [[from, to]] (a copied line), drops [tag]. */
export function gridUseChanged(w, { moves = [], copies = [], drops = [] }) {
  const data = readHeadData(w), u = data.use.grid;
  if (!Object.keys(u).length) return;
  for (const [a, b] of copies) if (u[a]) u[b] = u[a];
  for (const [a, b] of moves) if (a !== b) { if (u[a]) u[b] = u[a]; else delete u[b]; delete u[a]; }
  for (const k of drops) delete u[k];
  writeData(w, data);
}

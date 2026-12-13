/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pen-sets.js — pen sets by scale and drawing palettes (MW.345). DOM-free; bin/test-bimcraft.mjs --pens.
 * Our own tables. A pen set maps a line class to a weight in mm on paper; a palette maps a class to a colour token or hex, and has a paper colour.
 *   CLASSES: cutWall cutSlab beyond hidden openings stairs furniture hatch dimension text grid sectionMark
 * Order (weakest first): palette + pen set (the base) → a view's own pen override (pens.js) → a plot style applied at print (print-style.js).
 *   resolveBase(choice, ratio) → { set, palette } | null    choice { set, palette } of the view, else the project's; null = nothing chosen = today's pens exactly
 *   basePen(base, cls) → { w (px, the screen weight), mm, color (hex | '') } | null
 *   mergePen(base, override) → the pen drawn: the override's weight, dash and colour win field by field
 * In the file: the project's CadCraft_PenSets, a text per key: 'project' and 'view:<view key>' → { format: 'cadcraft-pensets', version: 1, set, palette };
 * 'own' → { …, sets: [ { id, name, mm: {class: mm} } ] }. An older model has no such property set and draws as before.
 * File of one set: { format: 'cadcraft-penset-file', version: 1, name, mm } (ours).
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { isPenViewKey } from './pens.js';

export const CLASSES = ['cutWall', 'cutSlab', 'beyond', 'hidden', 'openings', 'stairs', 'furniture', 'hatch', 'dimension', 'text', 'grid', 'sectionMark'];
export const PENSETS_PSET = 'CadCraft_PenSets';
export const FOLLOW = 'follow';
const row = (a) => Object.fromEntries(CLASSES.map((c, i) => [c, a[i]]));
//                                  cutWall cutSlab beyond hidden openings stairs furn  hatch  dim   text  grid  secMark
export const PEN_SETS = {
  s200: { id: 's200', maxRatio: Infinity, minRatio: 150, mm: row([0.35, 0.3, 0.13, 0.13, 0.18, 0.18, 0.1, 0.09, 0.13, 0.13, 0.1, 0.25]) },
  s100: { id: 's100', maxRatio: 150, minRatio: 75, mm: row([0.5, 0.4, 0.18, 0.15, 0.25, 0.25, 0.13, 0.1, 0.18, 0.18, 0.13, 0.35]) },
  s50: { id: 's50', maxRatio: 75, minRatio: 30, mm: row([0.7, 0.5, 0.25, 0.18, 0.35, 0.35, 0.18, 0.13, 0.25, 0.25, 0.18, 0.5]) },
  s20: { id: 's20', maxRatio: 30, minRatio: 0, mm: row([1.0, 0.7, 0.35, 0.25, 0.5, 0.5, 0.25, 0.18, 0.35, 0.35, 0.25, 0.7]) },
};
export const SET_KEYS = Object.keys(PEN_SETS);
const k = (hex) => hex;
export const PALETTES = {
  black: { id: 'black', paper: '#ffffff', ink: '#000000' },
  ink: { id: 'ink', paper: '#f7f8fb', ink: '#10162f' },
  sepia: { id: 'sepia', paper: '#f1e6d0', ink: '#4a3320' },
  blueprint: { id: 'blueprint', paper: '#1b4a9a', ink: '#ffffff' },
  pencil: { id: 'pencil', paper: '#ffffff', ink: '#4a4a4a' },
  category: { id: 'category', paper: '#ffffff', ink: '#000000', by: {
    cutWall: k('#000000'), cutSlab: k('#4d4d4d'), openings: k('#1e48c8'), stairs: k('#a84a00'), furniture: k('#17703a'), hatch: k('#8a6200'), dimension: k('#9a1f86'), text: k('#000000'), grid: k('#00707e'), sectionMark: k('#b3122e'), beyond: k('#4d4d4d'), hidden: k('#4d4d4d') } },
};
export const PALETTE_KEYS = Object.keys(PALETTES);
const HEX = /^#[0-9a-f]{6}$/i;
const cleanMm = (m) => { const o = {}; for (const c of CLASSES) { const v = Number(m?.[c]); o[c] = v > 0 ? Math.max(0.05, Math.min(3, Math.round(v * 1000) / 1000)) : PEN_SETS.s100.mm[c]; } return o; };
export const cleanSet = (s) => (s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim() ? { id: String(s.id || '').slice(0, 24) || 'own' + Math.random().toString(36).slice(2, 7), name: s.name.trim().slice(0, 64), mm: cleanMm(s.mm) } : null);

/** The shipped set a view's scale picks (1:ratio): 1:200 and smaller … 1:20 and larger. */
export function setForRatio(ratio) { const r = Number(ratio) > 0 ? Number(ratio) : 100; return PEN_SETS[SET_KEYS.find((x) => r < PEN_SETS[x].maxRatio && r >= PEN_SETS[x].minRatio)]; }

/** choice: { set: shipped key | 'follow' | own id | '', palette: key | '' }; own: [set…]. → { set, palette } | null */
export function resolveBase(choice, ratio, own = []) {
  if (!choice || (!choice.set && !choice.palette)) return null;
  const sk = choice.set;
  const set = sk === FOLLOW ? setForRatio(ratio) : PEN_SETS[sk] || (own || []).find((s) => s.id === sk) || null;
  const palette = PALETTES[choice.palette] || null;
  return set || palette ? { set, palette } : null;
}
/** The tone of a class in a palette: the by-category colour or the palette's ink. */
export const colorFor = (palette, cls) => (palette ? palette.by?.[cls] || palette.ink : '');
export function basePen(base, cls) {
  if (!base) return null;
  const mm = base.set?.mm?.[cls] || 0, color = colorFor(base.palette, cls);
  if (!mm && !color) return null;
  return { mm, w: mm ? mm * 1.75 / 0.5 : 0, color: color || '' };   // a screen px is 0.5/1.75 mm on paper (pen-colors.js)
}
/** The pen drawn: override fields win, the base fills the rest. */
export function mergePen(base, over) {
  if (!base && !over) return null;
  if (!base) return over;
  return { w: over?.w || base.w, dash: over?.dash || 'solid', color: over?.color || base.color, base: true };
}
/** Which line class a scene item belongs to. */
export function classOfItem(item) {
  const c = String(item.cls || '').toLowerCase(), kd = item.kind;
  if (kd === 'wall') return 'cutWall';
  if (kd === 'door' || kd === 'window') return 'openings';
  if (kd === 'dimension') return 'dimension';
  if (kd === 'drafting') return 'hatch';
  if (/^ifc(slab|roof|covering|plate)/.test(c)) return 'cutSlab';
  if (/^ifc(stair|ramp|railing)/.test(c)) return 'stairs';
  if (/^ifc(furn|flow|light|sanitary)/.test(c)) return 'furniture';
  return 'cutSlab';
}

// ---------------------------------------------------------------------------------------------------- the file
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const parse = (v) => { try { const o = v ? JSON.parse(v) : null; return o && o.format === 'cadcraft-pensets' ? o : null; } catch (e) { return null; } };
const okKey = (key) => key === 'project' || key === 'own' || (key.startsWith('view:') && isPenViewKey(key.slice(5)));
/** readPenSets(w) → { project: {set, palette}|null, views: Map(view key → {set, palette}), own: [set…] } */
export function readPenSets(w) { const pj = projectOf(w); return readPenSetsFrom(pj === undefined ? null : w.readPset(pj, PENSETS_PSET)); }
/** The same from the property set's { key: text } (tests). */
export function readPenSetsFrom(ps) {
  const out = { project: null, views: new Map(), own: [] };
  const valid = (o) => { const set = typeof o.set === 'string' ? o.set.slice(0, 24) : '', palette = PALETTES[o.palette] ? o.palette : ''; return set || palette ? { set, palette } : null; };
  for (const [key, v] of Object.entries(ps || {})) {
    const o = parse(v); if (!o) continue;
    if (key === 'project') out.project = valid(o);
    else if (key === 'own') out.own = (Array.isArray(o.sets) ? o.sets : []).slice(0, 50).map(cleanSet).filter(Boolean);
    else if (key.startsWith('view:') && isPenViewKey(key.slice(5))) { const c = valid(o); if (c) out.views.set(key.slice(5), c); }
  }
  return out;
}
const text = (o) => JSON.stringify({ format: 'cadcraft-pensets', version: 1, ...o });
/** One undo step: key 'project' or a view key; choice null clears it. */
export function setPenChoice(key, choice) {
  return op((w) => {
    const pk = key === 'project' ? key : 'view:' + key;
    if (!okKey(pk)) throw Object.assign(new Error('model.err.pens.view'), { key: 'model.err.pens.view' });
    const c = choice && (choice.set || choice.palette) ? { set: String(choice.set || ''), palette: PALETTES[choice.palette] ? choice.palette : '' } : null;
    const pj = projectOf(w);
    w.upsertPset(pj, PENSETS_PSET, [[pk, 'IFCTEXT', c ? text(c) : '']]);
    return { id: pj, ids: [] };
  });
}
/** Your own sets, replaced as a list (one undo step). */
export function setOwnSets(list) {
  const L = (list || []).map(cleanSet).filter(Boolean).slice(0, 50);
  return op((w) => { const pj = projectOf(w); w.upsertPset(pj, PENSETS_PSET, [['own', 'IFCTEXT', L.length ? text({ sets: L }) : '']]); return { id: pj, ids: [] }; });
}
/** The choice that applies to a view: its own, else the project's. */
export function choiceFor(state, viewKey) {   // field by field: a view that picks only a pen set keeps the project's palette (and the other way round)
  const v = state?.views?.get(viewKey) || null, p = state?.project || null;
  if (!v || !p) return v || p || null;
  return { set: v.set || p.set || '', palette: v.palette || p.palette || '' };
}

// --------------------------------------------------------------------------------------------- one set as a file
export const exportSet = (s) => JSON.stringify({ format: 'cadcraft-penset-file', version: 1, name: s.name, mm: cleanMm(s.mm) }, null, 1);
export function importSet(textIn) {
  let o = null;
  try { o = JSON.parse(textIn); } catch (e) { return { ok: false, error: 'json' }; }
  if (!o || o.format !== 'cadcraft-penset-file' || typeof o.name !== 'string' || !o.name.trim() || typeof o.mm !== 'object') return { ok: false, error: 'format' };
  return { ok: true, set: cleanSet({ id: '', name: o.name, mm: o.mm }) };
}
/** Your own set made from a shipped (or own) one. */
export const duplicateSet = (s, name) => cleanSet({ id: '', name, mm: s.mm });

// ------------------------------------------------------------------------------- the colour vision preview (view only)
/** Row-major 3×3 on linear-light-free sRGB values 0–1: a weaker cone type, our own blend of the identity and a dichromat matrix at 60 %. */
const DICHROMAT = {
  red: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  green: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  blue: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900],
};
export const CVD_KINDS = ['red', 'green', 'blue'];
export function cvdMatrix(kind, severity = 0.6) {
  const d = DICHROMAT[kind]; if (!d) return null;
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return I.map((v, i) => Math.round((v * (1 - severity) + d[i] * severity) * 1e6) / 1e6);
}
/** The feColorMatrix values (4×5) text. */
export const cvdSvgValues = (kind) => { const m = cvdMatrix(kind); return m ? [m[0], m[1], m[2], 0, 0, m[3], m[4], m[5], 0, 0, m[6], m[7], m[8], 0, 0, 0, 0, 0, 1, 0].join(' ') : ''; };

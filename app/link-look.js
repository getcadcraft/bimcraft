/* SPDX-License-Identifier: Apache-2.0 */
/**
 * link-look.js (MW.322): how a linked model looks in a view: pale, one color, one pen, see-through or hidden, and a line weight
 * table of its own. DOM-free; node bin/test-bimcraft.mjs --draw06. Display only: the linked file, the rooms and loads read from it
 * are never changed.
 *
 * A look = { show: bool, style: 'asis' | 'pale' | 'color' | 'pen', color: '#rrggbb', pen (mm, 0.05–2), seeThrough (0–100, 3D),
 *            weights: 'model' | 'table', table: { <kind>: { cut, view } (mm) | null },
 *            hidden: [GlobalId] (MW.1269, a view's entry only: single elements of the link not drawn in that view), inherit: true (the entry
 *            holds only `hidden`; the look itself is the link's default) }   hidden and inherit are written only when there is something
 *   the link's default look lives in its CadCraft_Links JSON (model-links.js, key `look`), so it travels with the IFC;
 *   a view's own entry is kept per view in the project's CadCraft_LinkLooks, one IfcText per view key (view-looks.js keys),
 *   JSON { format: 'cadcraft-linklooks', version: 1, links: { 'link-1': look } }. A view without an entry uses the link's
 *   default; a link without a default is "as is".
 *
 *   cleanLook(o) → look | null        lookFor(link, perView) → look    (perView = that view's entry for the link, or null)
 *   kindOfClass(cls) → 'wall' | 'slab' | 'column' | 'door' | 'stair' | 'service' | 'other'
 *   paleMix(hex, paper, t) → '#rrggbb'    the halftone mix toward the paper (FADE_GREY of the annotation fade is the same gray family)
 *   penOf(look, kind, cut) → { color, mm | null, alpha }    what a line of that kind is drawn with; mm null = the model's own pen
 *   readLinkLooks(w) → Map(view key → { 'link-n': look })     setLinkLookIn(w, key, id, look | null)     setLinkLook(key, id, look | null) → op
 *   copyLinkLookIn(w, id, from, to) → 1 | 0
 *   linkViewGroups(link, look, view, { classOf, keyBase, bounds }) → { lines: [group], cuts: [group] }   (0.15 MW.622) a linked model's projection in a section or elevation
 *       (res-views.js projectView of its triangles) sorted by kind with the pen the look gives it: group = { name, kind, color | null, pale, mm | null, lines | loops }.
 *       A hidden link gives none. Lines are cut to `bounds` (the view's box).
 *   linkLayerName(name, kind) → 'LINK-<NAME>-<KIND>' for the DXF and DWG writers (upper case, letters, digits, - and _ only)
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { FADE_GREY } from './anno-only.js';
import { isLookViewKey } from './view-looks.js';

export const LINKLOOKS_PSET = 'CadCraft_LinkLooks';
export const LINK_STYLES = ['asis', 'pale', 'color', 'pen'];
export const LINK_KINDS = ['wall', 'slab', 'column', 'door', 'stair', 'service', 'other'];
export const ASIS = Object.freeze({ show: true, style: 'asis', color: '#2563eb', pen: 0.13, seeThrough: 0, weights: 'model', table: {} });
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const hexOk = (s) => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
const mm = (v) => { const n = num(v, 0.05, 2); return n === null ? null : Math.round(n * 100) / 100; };
export function cleanTable(t) {
  const out = {};
  if (!t || typeof t !== 'object') return out;
  for (const k of LINK_KINDS) {
    const r = t[k];
    if (r === null || r === undefined) continue;
    if (typeof r === 'number' || typeof r === 'string') { const v = mm(r); if (v !== null) out[k] = { cut: v, view: v }; continue; }
    const cut = mm(r.cut), view = mm(r.view);
    if (cut !== null || view !== null) out[k] = { cut: cut ?? view, view: view ?? cut };
  }
  return out;
}
export const MAX_HIDDEN = 5000;
const GUID = /^[0-9A-Za-z_$]{22}$/;
export const cleanHidden = (list) => (Array.isArray(list) ? [...new Set(list.filter((g) => typeof g === 'string' && GUID.test(g)))].slice(0, MAX_HIDDEN) : []);
/** A look as kept, made safe; null when it is not a look at all. */
export function cleanLook(o) {
  if (!o || typeof o !== 'object') return null;
  const style = LINK_STYLES.includes(o.style) ? o.style : 'asis';
  const hidden = cleanHidden(o.hidden);
  return {
    ...(hidden.length ? { hidden, ...(o.inherit === true ? { inherit: true } : {}) } : {}),
    show: o.show !== false, style,
    color: hexOk(o.color) ? o.color.toLowerCase() : ASIS.color,
    pen: mm(o.pen) ?? ASIS.pen,
    seeThrough: Math.round(num(o.seeThrough, 0, 100) ?? 0),
    weights: o.weights === 'table' ? 'table' : 'model',
    table: cleanTable(o.table),
  };
}
/** The look a view shows for a link: the view's own entry, else the link's default, else as is. */
export function lookFor(link, perView) {
  const own = cleanLook(perView);
  if (own && !own.inherit) return own;
  const { hidden, inherit, ...base } = cleanLook(link?.look) || { ...ASIS, table: {} };
  return own?.hidden ? { ...base, hidden: own.hidden } : base;
}
/** MW.1269: the GlobalIds of the link's elements that a view does not draw (display only: the linked file, rooms and loads keep them). */
export const hiddenFor = (link, perView) => new Set(lookFor(link, perView).hidden || []);
export const isAsIs = (l) => l.show && l.style === 'asis' && l.weights === 'model' && !l.seeThrough;

export function kindOfClass(cls) {
  const c = String(cls || '').toLowerCase();
  if (/^ifcwall|^ifccurtainwall/.test(c)) return 'wall';
  if (/^ifcslab|^ifcfooting|^ifcroof|^ifccovering|^ifcplate/.test(c)) return 'slab';
  if (/^ifccolumn|^ifcbeam|^ifcmember/.test(c)) return 'column';
  if (/^ifcdoor|^ifcwindow/.test(c)) return 'door';
  if (/^ifcstair|^ifcramp|^ifcrailing/.test(c)) return 'stair';
  if (/^ifcflow|^ifcdistribution|^ifcpipe|^ifcduct|^ifccable|^ifcenergy|^ifcelectric|^ifclightfixture|^ifcsanitary|^ifcsensor|^ifcactuator|^ifcalarm|^ifcfire|^ifcunitary|^ifcboiler|^ifcchiller|^ifcpump|^ifcfan|^ifcvalve|^ifcoutlet|^ifcswitch|^ifcjunction|^ifcprotective|^ifctransformer|^ifcmotor/.test(c)) return 'service';
  return 'other';
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** t = 0 gives the color, 1 the paper. The pale look is a gray mixed 70 % toward the paper. */
export function paleMix(color, paper = '#ffffff', t = 0.7) {
  const a = rgb(hexOk(color) ? color : FADE_GREY), b = rgb(hexOk(paper) ? paper : '#ffffff');
  return hex(a.map((v, i) => v + (b[i] - v) * t));
}
/** Pen of one line of `kind` (cut: the plane cut, else a line seen below). mm null = the model's own pen. */
export function penOf(look, kind, cut = true, paper = '#ffffff', inkHex = '#555555') {
  let color = null, alpha = 1;
  if (look.style === 'pale') { color = paleMix(FADE_GREY, paper, 0); alpha = 1; color = paleMix(inkHex, paper, 0.7); }
  else if (look.style === 'color') color = look.color;
  else if (look.style === 'pen') color = look.color;
  let w = null;
  if (look.style === 'pen') w = look.pen;
  else if (look.weights === 'table') { const r = look.table?.[kind]; if (r) w = cut ? r.cut : r.view; }
  return { color, mm: w, alpha };
}

// ---- storage: per view
const text = (links) => JSON.stringify({ format: 'cadcraft-linklooks', version: 1, links });
export function readLinkLooks(w) {
  const out = new Map(), pj = project(w), ps = pj === undefined ? null : w.readPset(pj, LINKLOOKS_PSET);
  for (const [k, v] of Object.entries(ps || {})) {
    if (!isLookViewKey(k) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!o || o.format !== 'cadcraft-linklooks' || !o.links || typeof o.links !== 'object') continue;
    const m = {};
    for (const [id, l] of Object.entries(o.links)) { const c = /^link-\d+$/.test(id) ? cleanLook(l) : null; if (c) m[id] = c; }
    if (Object.keys(m).length) out.set(k, m);
  }
  return out;
}
export function setLinkLookIn(w, key, id, look) {
  if (!isLookViewKey(key)) throw Object.assign(new Error('model.err.look.view'), { key: 'model.err.look.view' });
  if (!/^link-\d+$/.test(String(id))) throw Object.assign(new Error('model.err.link.none'), { key: 'model.err.link.none' });
  const c = look ? cleanLook(look) : null;
  if (look && !c) throw Object.assign(new Error('model.err.look.value'), { key: 'model.err.look.value' });
  const cur = { ...(readLinkLooks(w).get(key) || {}) };
  if (c) cur[id] = c; else delete cur[id];
  w.upsertPset(project(w), LINKLOOKS_PSET, [[key, 'IFCTEXT', Object.keys(cur).length ? text(cur) : '']]);
}
export const setLinkLook = (key, id, look) => op((w) => { setLinkLookIn(w, key, id, look); return { id: project(w), ids: [] }; });
export function copyLinkLookIn(w, id, from, to) {
  const l = readLinkLooks(w).get(from)?.[id];
  if (!l) return 0;
  setLinkLookIn(w, to, id, l);
  return 1;
}

// ---- 0.15 MW.622: a link in a section or elevation, and in DXF and DWG
export function linkLayerName(name, kind) {
  const clean = (x) => String(x || '').replace(/\.[a-z0-9]{2,4}$/i, '').toUpperCase().replace(/[^A-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'MODEL';
  return 'LINK-' + clean(name) + '-' + String(kind || 'other').toUpperCase();
}
function clipLine(l, b) {
  if (!b) return l;
  let t0 = 0, t1 = 1;
  const dx = l[2] - l[0], dy = l[3] - l[1];
  for (const [p, q] of [[-dx, l[0] - b.x0], [dx, b.x1 - l[0]], [-dy, l[1] - b.y0], [dy, b.y1 - l[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < -1e-9) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return t1 - t0 < 1e-9 ? null : [l[0] + dx * t0, l[1] + dy * t0, l[0] + dx * t1, l[1] + dy * t1];
}
export function linkViewGroups(link, look, view, { classOf = null, keyBase = 0, bounds = null } = {}) {
  const out = { lines: [], cuts: [] };
  if (!look || !look.show || !view) return out;
  const kindOf = (key, cls) => (look.weights === 'table' ? kindOfClass(cls ?? classOf?.get?.(key - keyBase)) : 'other');
  const lines = new Map(), cuts = new Map();
  const pen = (kind, cut) => penOf(look, kind, cut);
  for (const l of view.lines || []) {
    const c = clipLine(l, bounds);
    if (!c) continue;
    const k = kindOf(l[4]);
    if (!lines.has(k)) lines.set(k, []);
    lines.get(k).push(c);
  }
  for (const c of view.cuts || []) {
    const k = kindOf(c.key, c.cls);
    if (!cuts.has(k)) cuts.set(k, []);
    cuts.get(k).push(...(c.loops || []));
  }
  for (const [kind, ls] of lines) { const p = pen(kind, false); out.lines.push({ name: link.name || link.id, kind, color: p.color, pale: look.style === 'pale', mm: p.mm, lines: ls }); }
  for (const [kind, lp] of cuts) { const p = pen(kind, true); out.cuts.push({ name: link.name || link.id, kind, color: p.color, pale: look.style === 'pale', mm: p.mm, loops: lp }); }
  return out;
}

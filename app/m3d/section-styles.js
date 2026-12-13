/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-styles.js (0.14 MW.487): a section style is a named look for where a section plane cuts a closed solid: the fill
 * color (or no fill), the outline color (or none) and the outline weight. The model keeps a list (model.sectionStyles);
 * a placement (`secStyle`) and a tag (`secStyle`) name one by id. DOM-free; the kernel reads and writes it (model.js) and
 * the view asks resolveStyle() once per cut solid.
 *
 * Which look a cut face gets, first match wins: the placement's own style (the innermost placement that has one), else the
 * style of its tag (the innermost tagged placement whose tag has one), else the section plane's own look as before (one
 * shared fill, no outline). A style with fill `null` draws no fill at all (the outline only).
 * The hatch pattern a style could carry is not here: it waits for the material hatch (MW.417), which is not built.
 */

import { t } from "./i18n.js";

export const STYLE_MAX = 200;
export const WEIGHT_MIN = 1, WEIGHT_MAX = 8;
const HEX = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_FILL = '#8d96a0', DEFAULT_OUTLINE = '#1b1f24', DEFAULT_WEIGHT = 2;

const color = (v, dflt) => (v === null ? null : typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : dflt);
const weight = (v) => (Number.isFinite(v) ? Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, Math.round(v * 100) / 100)) : DEFAULT_WEIGHT);
const nameOf = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : 'Style ' + n);

/** A list from a file (untrusted): up to STYLE_MAX styles with distinct whole-number ids; what is wrong is made right or left out. */
export function cleanSectionStyles(list) {
  const out = [], seen = new Set();
  for (const s of Array.isArray(list) ? list.slice(0, STYLE_MAX) : []) {
    if (!s || !Number.isInteger(s.id) || s.id < 1 || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: s.id, name: nameOf(s.name, out.length + 1), fill: color(s.fill, DEFAULT_FILL), outline: color(s.outline, DEFAULT_OUTLINE), weight: weight(s.weight) });
  }
  return out;
}

/** The style with this id, or null. */
export function styleById(model, id) {
  return id ? (model.sectionStyles || []).find((s) => s.id === id) || null : null;
}

/** The look for a cut solid: ownId = the innermost placement's own style id, tagId = the innermost tag style id (either may be undefined). */
export function resolveStyle(model, ownId, tagId) {
  return styleById(model, ownId) || styleById(model, tagId);
}

/** The style a tag gives (by tag name), or undefined. */
export function tagStyleId(model, tagName) {
  const g = tagName ? model.tag(tagName) : null;
  return g && g.secStyle && styleById(model, g.secStyle) ? g.secStyle : undefined;
}

/** A new style (call inside model.change); returns it. */
export function addStyle(model, name, from = null) {
  model.sectionStyles ||= [];
  if (model.sectionStyles.length >= STYLE_MAX) throw new Error(t('m3d.section-styles.too_many', { max: STYLE_MAX }));
  const id = model.sectionStyles.reduce((m, s) => Math.max(m, s.id), 0) + 1;
  const base = from ? { fill: from.fill, outline: from.outline, weight: from.weight } : { fill: DEFAULT_FILL, outline: DEFAULT_OUTLINE, weight: DEFAULT_WEIGHT };
  const st = { id, name: nameOf(name, model.sectionStyles.length + 1), ...base };
  model.sectionStyles.push(st);
  return st;
}

/** Change a style's fields (call inside model.change): name, fill (hex or null), outline (hex or null), weight. */
export function editStyle(model, id, patch) {
  const s = styleById(model, id);
  if (!s) return null;
  if ('name' in patch) s.name = nameOf(patch.name, id);
  if ('fill' in patch) s.fill = color(patch.fill, s.fill);
  if ('outline' in patch) s.outline = color(patch.outline, s.outline);
  if ('weight' in patch) s.weight = weight(patch.weight);
  return s;
}

/** Delete a style (call inside model.change): every placement and tag that had it falls back. Returns how many assignments were cleared. */
export function deleteStyle(model, id) {
  let n = 0;
  model.sectionStyles = (model.sectionStyles || []).filter((s) => s.id !== id);
  for (const d of model.defs.values()) for (const i of d.insts.values()) if (i.secStyle === id) { delete i.secStyle; n++; }
  for (const g of model.tags) if (g.secStyle === id) { delete g.secStyle; n++; }
  return n;
}

/** Give placements iids of def a style (id, or null: none). Call inside model.change. */
export function giveStyle(def, iids, id) {
  for (const iid of iids) { const i = def.insts.get(iid); if (!i) continue; if (id) i.secStyle = id; else delete i.secStyle; }
}

/** Give a tag a style (id, or null: none). Call inside model.change. */
export function giveTagStyle(model, tagName, id) {
  const g = model.tag(tagName);
  if (!g) return false;
  if (id && styleById(model, id)) g.secStyle = id; else delete g.secStyle;
  return true;
}

/** After a file is read: drop references to styles that are not in the list. */
export function dropDangling(model) {
  const have = new Set((model.sectionStyles || []).map((s) => s.id));
  for (const d of model.defs.values()) for (const i of d.insts.values()) if (i.secStyle !== undefined && !have.has(i.secStyle)) delete i.secStyle;
  for (const g of model.tags) if (g.secStyle !== undefined && !have.has(g.secStyle)) delete g.secStyle;
}

/**
 * The line where a plane cuts triangles, as segments [ax, ay, az, bx, by, bz, ...] in world space.
 * pos: positions (flat, x y z), index: triangle indexes or null, m: the 16-number matrix (column-major) of the mesh,
 * plane: {p, n} (n a unit normal). Doubles throughout; a triangle lying in the plane gives nothing.
 */
export function cutSegments(pos, index, m, plane, out = []) {
  const { p, n } = plane, EPS = 1e-9;
  const W = (i) => {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  };
  const nt = index ? Math.floor(index.length / 3) : Math.floor(pos.length / 9);
  for (let t = 0; t < nt; t++) {
    const ids = index ? [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
    const P = ids.map(W);
    const d = P.map((q) => (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1] + (q[2] - p[2]) * n[2]);
    const s = d.map((v) => (v > EPS ? 1 : v < -EPS ? -1 : 0));
    if (s[0] === s[1] && s[1] === s[2]) continue;   // all one side, or all in the plane
    const pts = [];
    for (let k = 0; k < 3; k++) if (s[k] === 0) pts.push(P[k]);
    for (let k = 0; k < 3; k++) {
      const a = k, b = (k + 1) % 3;
      if (s[a] * s[b] === -1) { const f = d[a] / (d[a] - d[b]); pts.push([P[a][0] + (P[b][0] - P[a][0]) * f, P[a][1] + (P[b][1] - P[a][1]) * f, P[a][2] + (P[b][2] - P[a][2]) * f]); }
    }
    if (pts.length >= 2) out.push(pts[0][0], pts[0][1], pts[0][2], pts[1][0], pts[1][1], pts[1][2]);
  }
  return out;
}

/**
 * Segments as flat ribbons lying in the plane (triangles, x y z), each `width` wide and a half width longer at both ends so
 * corners meet. n: the plane's unit normal.
 */
export function ribbons(segs, n, width) {
  const out = [], h = width / 2;
  for (let i = 0; i < segs.length; i += 6) {
    let dx = segs[i + 3] - segs[i], dy = segs[i + 4] - segs[i + 1], dz = segs[i + 5] - segs[i + 2];
    const L = Math.hypot(dx, dy, dz);
    if (!(L > 1e-12)) continue;
    dx /= L; dy /= L; dz /= L;
    let sx = n[1] * dz - n[2] * dy, sy = n[2] * dx - n[0] * dz, sz = n[0] * dy - n[1] * dx;
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx = (sx / sl) * h; sy = (sy / sl) * h; sz = (sz / sl) * h;
    const a = [segs[i] - dx * h, segs[i + 1] - dy * h, segs[i + 2] - dz * h], b = [segs[i + 3] + dx * h, segs[i + 4] + dy * h, segs[i + 5] + dz * h];
    const A1 = [a[0] + sx, a[1] + sy, a[2] + sz], A2 = [a[0] - sx, a[1] - sy, a[2] - sz], B1 = [b[0] + sx, b[1] + sy, b[2] + sz], B2 = [b[0] - sx, b[1] - sy, b[2] - sz];
    out.push(...A1, ...A2, ...B1, ...A2, ...B2, ...B1);
  }
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * area-schemes.js — area schemes of the project's own, their use categories and colors, the sums of the Areas and Rooms schedules,
 * and the color fill of a plan (MW.1024). No DOM: tools/bimcraft-test/tools-a-test.mjs runs it in Node.
 *
 * Kept on the project in the property set CadCraft_AreaSchemes, one IfcText (JSON) per row:
 *   "own-<n>"            { name, total, categories: [{ code, name, color, group }] }   an area scheme of the project's own
 *   "gross" | "rentable" { total, categories }                                        only when a list was added to a ready scheme
 *   "uses"               { "<room use>": "#rrggbb" }                                  colors chosen for room uses
 * The choice of color fill of a level's floor plan is the level's CadCraft_ColorFill / Plan: '' (off), "use" or "scheme:<id>".
 * Everything read from a file is cleaned here; a scheme id the list does not have is kept as it is and shown by its id.
 *
 *   readAreaData(w) → { own: [scheme], ready: { gross, rentable }, uses: Map(use → color) }
 *   schemesOf(w) → [{ id, name ('' for gross / rentable), ready, total, categories }]      schemeOf(w, id) → one of them, or null
 *   readFillChoices(w) → Map(storey express id → choice)
 *   saveSchemeRow(w, spec) → id · deleteSchemeRow(w, id) · readyUseAreas() · setUseColorRow(w, use, color) · setFillRow(w, storey, choice)
 *   areaSums(areas, schemes, levels) → rows          roomUseSchedule(schedule, useOf, fmtArea, words) → schedule
 *   fillColors / useColor(uses, map) · fillLegendLayout(legend) → boxes in millimeters of paper
 */
import { ids } from './ifc-util.js';

export const AREA_SCHEMES_PSET = 'CadCraft_AreaSchemes', FILL_PSET = 'CadCraft_ColorFill';
export const READY_SCHEMES = ['gross', 'rentable'];
export const MAX_OWN = 20, MAX_CATEGORIES = 60, MAX_NAME = 60, MAX_CODE = 12, MAX_USES = 200;
/** Twelve colors that differ in lightness as well as hue (they are drawn see-through, on Paper and on Model). */
export const PALETTE = ['#f2c14e', '#3f74c9', '#9fd6a4', '#d9604c', '#c4b0ee', '#1f8a83', '#f6b3cf', '#8a6a42', '#d3e05c', '#4a4f99', '#f08c3a', '#8f9ca8'];
export const NO_USE_COLOR = '#b4b4b4';
export const FILL_ALPHA = 0.45;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const clean = (s, n = MAX_NAME) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const isColor = (s) => /^#[0-9a-f]{6}$/i.test(String(s ?? ''));

/** Untrusted category list → clean list: every category has a code of its own (a repeated or empty code is left out). */
export function cleanCategories(raw) {
  const out = [], seen = new Set();
  for (const c of Array.isArray(raw) ? raw : []) {
    const code = clean(c?.code, MAX_CODE);
    if (!code || seen.has(code.toLowerCase())) continue;
    seen.add(code.toLowerCase());
    out.push({ code, name: clean(c.name) || code, color: isColor(c.color) ? c.color.toLowerCase() : PALETTE[out.length % PALETTE.length], group: clean(c.group, MAX_CODE) });
    if (out.length >= MAX_CATEGORIES) break;
  }
  return out;
}

export function readAreaData(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, AREA_SCHEMES_PSET);
  const own = [], ready = { gross: null, rentable: null }, uses = new Map();
  for (const [id, v] of Object.entries(ps || {})) {
    const c = json(String(v ?? ''));
    if (!c) continue;
    if (id === 'uses') { for (const [u, col] of Object.entries(c)) if (clean(u) && isColor(col) && uses.size < MAX_USES) uses.set(clean(u), col.toLowerCase()); continue; }
    const row = { total: clean(c.total, MAX_CODE), categories: cleanCategories(c.categories) };
    if (READY_SCHEMES.includes(id)) ready[id] = row;
    else if (/^own-\d+$/.test(id) && clean(c.name)) own.push({ id, name: clean(c.name), ...row });
  }
  own.sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)));
  return { own: own.slice(0, MAX_OWN), ready, uses };
}
export function schemesOf(w, data = readAreaData(w)) {
  return [...READY_SCHEMES.map((id) => ({ id, name: '', ready: true, total: data.ready[id]?.total || '', categories: data.ready[id]?.categories || [] })),
    ...data.own.map((s) => ({ ...s, ready: false }))];
}
export const schemeOf = (w, id) => schemesOf(w).find((s) => s.id === id) || null;

// ------------------------------------------------------------------------------------------------ writing (inside an op)
/** spec: { id (none: a new own scheme), name, total, categories }. → the id. */
export function saveSchemeRow(w, spec) {
  const data = readAreaData(w), ready = READY_SCHEMES.includes(spec.id);
  const have = data.own.find((s) => s.id === spec.id);
  const name = clean(spec.name);
  if (!ready) {
    if (!name) refuse('spaces.scheme.err.name');
    if (!have && data.own.length >= MAX_OWN) refuse('spaces.scheme.err.max');
    if (data.own.some((s) => s.id !== spec.id && s.name.toLowerCase() === name.toLowerCase())) refuse('spaces.scheme.err.dup');
  }
  if ((spec.categories || []).length > MAX_CATEGORIES) refuse('spaces.scheme.err.maxcat');
  const categories = cleanCategories(spec.categories);
  if (categories.length !== (spec.categories || []).length) refuse('spaces.scheme.err.code');
  let id = ready ? spec.id : have ? have.id : null;
  if (!id) { const used = new Set(data.own.map((s) => Number(s.id.slice(4)))); let n = 1; while (used.has(n)) n++; id = 'own-' + n; }
  w.upsertPset(project(w), AREA_SCHEMES_PSET, [[id, 'IFCTEXT', JSON.stringify({ ...(ready ? {} : { name }), total: clean(spec.total, MAX_CODE), categories })]]);
  return id;
}
export function deleteSchemeRow(w, id) { w.upsertPset(project(w), AREA_SCHEMES_PSET, [[id, 'IFCTEXT', '']]); }
export function setUseColorRow(w, use, color) {
  const uses = Object.fromEntries(readAreaData(w).uses);
  if (!clean(use) || !isColor(color)) refuse('spaces.scheme.err.color');
  uses[clean(use)] = color.toLowerCase();
  w.upsertPset(project(w), AREA_SCHEMES_PSET, [['uses', 'IFCTEXT', JSON.stringify(uses)]]);
}
export function readFillChoices(w, storeys) {
  const out = new Map();
  for (const id of storeys) { const v = String(w.readPset(id, FILL_PSET)?.Plan || ''); if (v === 'use' || v.startsWith('scheme:')) out.set(id, v); }
  return out;
}
export const setFillRow = (w, storey, choice) => w.upsertPset(storey, FILL_PSET, [['Plan', 'IFCLABEL', choice === 'use' || String(choice).startsWith('scheme:') ? String(choice) : '']]);

/** The ready list, after the use categories of DIN 277 (names editable once added). */
export function readyUseAreas() {
  const names = ['Living and staying', 'Office work', 'Production, hand and machine work, research', 'Storage, distribution, sales', 'Education, teaching, culture', 'Healing and care', 'Other uses'];   // i18n-ignore: starter category names written into the project as the person's own data; renamed freely
  return {
    name: 'Use areas', total: 'NRF',   // i18n-ignore: starter scheme name written into the project as the person's own data; renamed freely
    categories: cleanCategories([...names.map((name, i) => ({ code: 'NUF ' + (i + 1), name, group: 'NUF' })), { code: 'TF', name: 'Technical area' }, { code: 'VF', name: 'Circulation area' }]),   // i18n-ignore: starter category names, the person's own data
  };
}

// ------------------------------------------------------------------------------------------------ sums
/**
 * The sum rows of the Areas schedule, for every scheme that has a category list and has areas. areas: readAreas rows; levels:
 * [{ id, name }] bottom up. → [{ scheme, level (id | null = all levels), kind 'category' | 'group' | 'level' | 'construction', code, name, area (mm²) }]
 */
export function areaSums(areas, schemes, levels) {
  const out = [];
  for (const s of schemes) {
    const mine = areas.filter((a) => a.scheme === s.id);
    if (!s.categories.length || !mine.length) continue;
    const add = (list, level) => {
      const sum = (f) => list.filter(f).reduce((x, a) => x + a.area, 0);
      const known = new Set(s.categories.map((c) => c.code));
      for (const c of s.categories) if (list.some((a) => a.category === c.code)) out.push({ scheme: s.id, level, kind: 'category', code: c.code, name: c.name, area: sum((a) => a.category === c.code) });
      if (list.some((a) => !known.has(a.category))) out.push({ scheme: s.id, level, kind: 'category', code: '', name: '', area: sum((a) => !known.has(a.category)) });
      for (const g of [...new Set(s.categories.map((c) => c.group).filter(Boolean))]) {
        const codes = new Set(s.categories.filter((c) => c.group === g).map((c) => c.code));
        if (list.some((a) => codes.has(a.category))) out.push({ scheme: s.id, level, kind: 'group', code: g, name: '', area: sum((a) => codes.has(a.category)) });
      }
      // the total of the list counts the areas that have a category of the list (an area with none is not in it)
      if (s.total) out.push({ scheme: s.id, level, kind: 'group', code: s.total, name: '', area: sum((a) => known.has(a.category)) });
      else out.push({ scheme: s.id, level, kind: 'level', code: '', name: '', area: sum(() => true) });
    };
    for (const lv of levels) {
      const list = mine.filter((a) => a.storey === lv.id);
      if (!list.length) continue;
      add(list, lv.id);
      const gross = areas.filter((a) => a.scheme === 'gross' && a.storey === lv.id && a.enclosed);
      if (s.total === 'NRF' && s.id !== 'gross' && gross.length) {
        const known = new Set(s.categories.map((c) => c.code));
        out.push({ scheme: s.id, level: lv.id, kind: 'construction', code: '', name: '', area: gross.reduce((x, a) => x + a.area, 0) - list.filter((a) => known.has(a.category)).reduce((x, a) => x + a.area, 0) });
      }
    }
    add(mine, null);
  }
  return out;
}

/**
 * The Rooms schedule with the Use column and a sum of area per use after the rooms. Only when some room has a use; otherwise the
 * schedule stays as it was. useOf(express id) → the room's use. words: { use, none, sum(use) }.
 */
export function roomUseSchedule(sc, useOf, fmtArea, words) {
  if (!sc?.rows?.length || !sc.ids) return sc;
  const uses = sc.rows.map((r, i) => clean(sc.ids[i]?.length === 1 ? useOf(sc.ids[i][0]) : ''));
  if (!uses.some(Boolean)) return sc;
  const sums = new Map();
  uses.forEach((u, i) => sums.set(u, (sums.get(u) || 0) + (sc.nums?.[i]?.[0] || 0)));
  const n = sc.head.length, keys = [...sums.keys()].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
  const sumRow = (u) => { const r = Array(n).fill(''); r[1] = words.sum(u || words.none); r[3] = fmtArea(sums.get(u)); return [...r, u || words.none]; };
  return {
    ...sc, head: [...sc.head, words.use],
    rows: [...sc.rows.map((r, i) => [...r, uses[i] || words.none]), ...keys.map(sumRow)],
    nums: [...(sc.nums || []), ...keys.map((u) => [sums.get(u), null])],
    ids: [...sc.ids, ...keys.map(() => [])],
    total: sc.total ? [...sc.total, ''] : sc.total,
    useSums: keys.map((u) => [u, sums.get(u)]),
  };
}

// ------------------------------------------------------------------------------------------------ colors and legend
/** A color for each room use: the chosen one, else the palette in the order of the names. */
export function useColors(uses, chosen = new Map()) {
  const out = new Map();
  [...new Set(uses.filter(Boolean))].sort((a, b) => a.localeCompare(b)).forEach((u, i) => out.set(u, chosen.get(u) || PALETTE[i % PALETTE.length]));
  return out;
}
/** A fill color mixed toward white by the fill's strength, for paper (no see-through there). */
export const onPaper = (hex, alpha = FILL_ALPHA) => '#' + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * alpha).toString(16).padStart(2, '0')).join('');

export const LEGEND_W = 80;   // mm of paper
/** legend { title, rows: [{ color, code, name, area }] } → { w, h, items: [{ t: 'box', x, y, w, h, color } | { t: 'text', x, y, s, bold }] } in mm, y DOWN from the top left corner. */
export function fillLegendLayout(legend) {
  const line = 5, items = [{ t: 'text', x: 2, y: 4.5, s: legend.title, bold: true }];
  legend.rows.forEach((r, i) => {
    const y = 7 + i * line, label = [r.code, r.name].filter(Boolean).join(' ');
    items.push({ t: 'box', x: 2, y, w: 5, h: 3.6, color: onPaper(r.color), raw: r.color });
    items.push({ t: 'text', x: 9, y: y + 3, s: label.length > 30 ? label.slice(0, 29) + '…' : label });
    items.push({ t: 'text', x: LEGEND_W - 2, y: y + 3, s: r.area, right: true });
  });
  return { w: LEGEND_W, h: 8 + legend.rows.length * line, items };
}
/** Where a sheet or a PDF puts the legend (plan mm, its top left corner): right of what is drawn, at its top; inside the crop of a cropped view. ratio = plan mm per paper mm. */
export function legendAnchor(scene, ratio) {
  if (scene.crop) return [scene.crop[0] + 2 * ratio, scene.crop[3] - 2 * ratio];
  let x = -Infinity, y = -Infinity;
  const g = (q) => { if (q[0] > x) x = q[0]; if (q[1] > y) y = q[1]; };
  for (const w of scene.walls || []) for (const q of w.poly || []) g(q);
  for (const f of scene.fills || []) for (const q of f.poly) g(q);
  return Number.isFinite(x) ? [x + 4 * ratio, y] : [0, 0];
}

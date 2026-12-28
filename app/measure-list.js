/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-list.js: the kept measurements (MW.1702) as plain data, no window (tested in node: tools/bimcraft-test/measure-list-test.mjs).
 * A record: { id, k: 'distance'|'area'|'point'|'runends'|'plan', name, v (m or m²), d: [dX, dY, dZ] m in IFC axes (signed),
 *   p: [[x, y, z] …] in the file's own coordinates (m, Z up): distance = the two ends, point = one, area = the face's middle,
 *   plan = the chain's points; tris (area: flat list, same coordinates), ends: [{ g: GlobalId, m: model name, box: [x0…z1] | null,
 *   name, level } | null] one per end, point records: text, lines, label, geo; run ends: ea, eb (the two ends as read);
 *   plan: lv { guid, name, elev m } }.
 * MW.1733 kinds: gap (v m, d, p = first point and its foot), angle (v degrees, dist m, p = arc middle, its two ends, the two
 * clicks), volume (v m³, p = the body's middle, el = its name, cut), radius (v m, shape, p = center, clicked point, axis tip).
 *
 *   add / rename / remove / move      each returns a new list
 *   encodeList(list) → property rows [name, 'IFCTEXT', value]; decodeRows([[name, value]]) → list
 *   tableRows(list, units, words, ids?) → { head, rows }: numbers are numbers, text is text
 *   toTsv / toCsv                     the clipboard table (no formula guard) and the CSV file (guard on TEXT cells only)
 *   stamped(box, now)                 false when the element's box has moved by more than 2 mm (or it is gone)
 */
import { csvCell } from './util.js';
import { slopeOf } from './measure-shapes.js';

export const TOL_M = 0.002;
export const MAX_ITEMS = 500;
export const MAX_TRIS = 3000;   // numbers ÷ 9: a face with more triangles is kept as its middle point and value
const KINDS = ['distance', 'area', 'point', 'runends', 'plan', 'gap', 'angle', 'volume', 'radius'];
const POINTS = { distance: 2, runends: 2, plan: 2, gap: 2, angle: 5, radius: 3 };
const PREFIX = 'M';

export const nextId = (list) => list.reduce((n, r) => Math.max(n, r.id), 0) + 1;
export const add = (list, rec) => [...list, { ...rec, id: nextId(list) }].slice(-MAX_ITEMS);
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 80);
export const rename = (list, id, name) => list.map((r) => (r.id === id ? { ...r, name: cleanName(name) } : r));
export const remove = (list, ids) => { const out = new Set([].concat(ids)); return list.filter((r) => !out.has(r.id)); };
export function move(list, id, by) {
  const i = list.findIndex((r) => r.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const out = list.slice(); [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// STEP strings give the backslash a meaning of its own: it is written as %5C (and % as %25).
const pack = (s) => s.replace(/%/g, '%25').replace(/\\/g, '%5C');
const unpack = (s) => s.replace(/%5C/g, '\\').replace(/%25/g, '%');
const round = (v) => Math.round(v * 1e6) / 1e6;
const tidy = (k, v) => (typeof v === 'number' && k !== 'id' ? round(v) : v);
export const encodeRecord = (r) => pack(JSON.stringify(r, tidy));
export function decodeRecord(s) {
  let r = null;
  try { r = JSON.parse(unpack(String(s))); } catch (e) { return null; }
  const pt = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  if (!r || !KINDS.includes(r.k) || !Number.isInteger(r.id) || r.id < 1 || !Array.isArray(r.p) || !r.p.length || !r.p.every(pt)) return null;
  if (r.k !== 'point' && !Number.isFinite(r.v)) return null;
  if (POINTS[r.k] && r.p.length < POINTS[r.k]) return null;
  if (['distance', 'runends', 'plan', 'gap'].includes(r.k) && !pt(r.d)) return null;
  r.name = cleanName(r.name);
  r.ends = Array.isArray(r.ends) ? r.ends : [];
  if (r.tris && !(Array.isArray(r.tris) && r.tris.length % 9 === 0 && r.tris.every(Number.isFinite))) delete r.tris;
  return r;
}
/** Always at least one property: a property set without any is not valid IFC. */
export const encodeList = (list) => [['Version', 'IFCTEXT', '1'], ...list.slice(0, MAX_ITEMS).map((r, i) => [PREFIX + String(i + 1).padStart(4, '0'), 'IFCTEXT', encodeRecord(r)])];
export function decodeRows(pairs) {
  const seen = new Set(), out = [];
  for (const [, v] of pairs.filter(([n]) => /^M\d{4}$/.test(n)).sort((a, b) => a[0].localeCompare(b[0]))) {
    const r = decodeRecord(v);
    if (r && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
  }
  return out;
}

export const stamped = (box, now) => !!now && Array.isArray(box) && box.length === 6 && box.every((v, i) => Math.abs(v - now[i]) <= TOL_M);

// ---- numbers in the display unit, as numbers -------------------------------------------------------------------------------
const PER = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ftdec: 0.3048, ftin: 0.3048 };
const DIGITS = { mm: 1, cm: 2, m: 4, in: 3, ftdec: 4, ftin: 4 };
export const lengthUnit = (u) => (u === 'ftin' || u === 'ftdec' ? 'ft' : PER[u] ? u : 'm');
export const areaUnit = (u) => (['mm', 'cm', 'm'].includes(u) ? 'm²' : 'ft²');
const num = (v, d) => { const n = Number(v.toFixed(d)); return Object.is(n, -0) ? 0 : n; };
export const lengthIn = (m, u) => num(m / (PER[u] || 1), DIGITS[u] ?? 4);
export const areaIn = (m2, u) => num(areaUnit(u) === 'm²' ? m2 : m2 / (0.3048 * 0.3048), 3);

export const volumeUnit = (u) => (areaUnit(u) === 'm²' ? 'm³' : 'ft³');
export const volumeIn = (m3, u) => num(volumeUnit(u) === 'm³' ? m3 : m3 / 0.3048 ** 3, 3);

// the columns after 'level' came with MW.1733: slope in degrees, the diameter of a radius, the straight distance of an angle
export const HEAD_KEYS = ['number', 'name', 'kind', 'value', 'unit', 'dx', 'dy', 'dz', 'from', 'to', 'level', 'slope', 'diameter', 'distance'];
/** words = { head: {number…level}, kind: (k) → text }. The number is the row's place in the whole list. */
export function tableRows(list, units, words, ids = null) {
  const rows = [];
  list.forEach((r, i) => {
    if (ids && !ids.has(r.id)) return;
    const [a, b] = r.ends || [];
    const value = r.k === 'point' ? (r.text || r.label || '') : r.k === 'area' ? areaIn(r.v, units) : r.k === 'volume' ? volumeIn(r.v, units) : r.k === 'angle' ? num(r.v, 2) : lengthIn(r.v, units);
    const unit = r.k === 'point' ? '' : r.k === 'area' ? areaUnit(units) : r.k === 'volume' ? volumeUnit(units) : r.k === 'angle' ? '°' : lengthUnit(units);
    const d = r.d && r.k !== 'area' && r.k !== 'point' ? r.d.map((v) => lengthIn(v, units)) : ['', '', ''];
    const slope = (r.k === 'distance' || r.k === 'runends') && r.d ? num(slopeOf(r.d).deg, 2) : '';
    const levels = [...new Set([r.lv?.name, a?.level, b?.level].filter(Boolean))].join(' / ');
    rows.push([i + 1, r.name || '', words.kind(r.k), value, unit, d[0], d[1], d[2], a?.name || '', b?.name || '', levels, slope, r.k === 'radius' ? lengthIn(r.v * 2, units) : '', r.k === 'angle' && Number.isFinite(r.dist) ? lengthIn(r.dist, units) : '']);
  });
  return { head: HEAD_KEYS.map((k) => words.head[k]), rows };
}
const flat = (v) => String(v).replace(/[\t\r\n]+/g, ' ');
export const toTsv = ({ head, rows }) => [head, ...rows].map((r) => r.map((c) => (typeof c === 'number' ? String(c) : flat(c))).join('\t')).join('\n') + '\n';
export const toCsv = ({ head, rows }) => [head, ...rows].map((r) => r.map((c) => (typeof c === 'number' ? String(c) : csvCell(c))).join(',')).join('\r\n') + '\r\n';

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: problems are codes (`unit`, `price`, …); the panel words them from its language file. */
/**
 * price-list.js — a spreadsheet price list (XLSX, or CSV with comma, semicolon or tab, decimal comma or point) → price rows of cost5d.js (MW.440).
 * Nothing here knows a language: the heading and unit words are data (price-list-words.js).
 *
 *   sniffDelimiter(text) → ',' | ';' | '\t'          parseDelimited(text, delim?) → [[cell…]…] (quotes, doubled quotes, newlines in quotes)
 *   decimalOf(cells) → ',' | '.'                       the decimal mark of a column, read from its cells ("1,25" and "1.250,00" → ','; "1.25" → '.')
 *   parseNumber(text, dec) → number | NaN              currency signs and spaces ignored; the other mark is a thousands mark
 *   guessColumns(rows) → { roles: [role | ''…], first, header }    roles: article text unit price chapter waste keywords; `first` = index of the first data row
 *   headingKey(rows, first) → string                   the set of headings (sorted, folded): the mapping is remembered under it
 *   buildRows(rows, { roles, first }) → { rows, skipped, invalid: [{ line, code }] }   skipped = rows without a price (counted, not an error)
 *   rememberMapping(store, key, map) / recallMapping(store, key, width)      store = { getItem, setItem } (localStorage) — optional
 *   chapterParts(text) → { code, title, levels }  (from cost5d.js: '03.20 Masonry' → code '03.20', title 'Masonry', levels ['03', '03.20'])
 * Waste is a percent in a list ('10', '10 %' and '10%' are all 0.10); a price row keeps it as a fraction.
 */
import { cleanPriceRow, UNITS } from './cost5d.js';
export { chapterParts } from './cost5d.js';
import { HEADINGS, UNIT_WORDS } from './price-list-words.js';

export const ROLES = Object.freeze(['article', 'text', 'unit', 'price', 'chapter', 'waste', 'keywords']);
export const LIMIT = Object.freeze({ rows: 5000, cols: 200 });
/** Lower case, accents off, anything but letters and digits is a space. */
export const fold = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function parseDelimited(src, delim) {
  const s = String(src).replace(/^\uFEFF/, ''), d = delim || sniffDelimiter(s);
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"' && cur === '') q = true;
    else if (c === d) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim() !== '')) rows.push(row.slice(0, LIMIT.cols)); row = []; if (rows.length > LIMIT.rows + 50) break; }
    else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row.slice(0, LIMIT.cols));
  return rows;
}
/** The delimiter that splits the first lines into the same number of cells (more than one) most consistently. */
export function sniffDelimiter(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 12);
  let best = ',', bestScore = -1;
  for (const d of [';', '\t', ',']) {
    const counts = lines.map((l) => { let n = 0, q = false; for (const c of l) { if (c === '"') q = !q; else if (!q && c === d) n++; } return n; });
    const first = counts[0] || 0;
    if (!first) continue;
    const score = counts.filter((n) => n === first).length * 100 + first;
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

const clean = (s) => String(s ?? '').replace(/[^\d.,\-+]/g, '');
export function decimalOf(cells) {
  let comma = 0, point = 0;
  for (const c of cells) {
    const t = clean(c);
    if (/\d/.test(t) === false) continue;
    const lc = t.lastIndexOf(','), lp = t.lastIndexOf('.');
    if (lc >= 0 && lp >= 0) { if (lc > lp) comma += 2; else point += 2; continue; }
    if (lc >= 0) { const after = t.length - lc - 1; if (after !== 3 || t.indexOf(',') !== lc) comma += after === 3 ? 0 : 2; else comma += 0.1; }
    if (lp >= 0) { const after = t.length - lp - 1; if (after !== 3 || t.indexOf('.') !== lp) point += after === 3 ? 0 : 2; else point += 0.1; }
  }
  return comma > point && comma >= 1 ? ',' : '.';   // a lone "1,250" is a thousand, not 1.25
}
export function parseNumber(text, dec = '.') {
  let t = clean(text);
  if (!/\d/.test(t)) return NaN;
  const other = dec === ',' ? '.' : ',';
  t = t.split(other).join('');
  if (dec === ',') t = t.replace(',', '.');
  if ((t.match(/\./g) || []).length > 1) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

// ------------------------------------------------------------------------------------------------ the column guess
function headScore(cell, role) {
  const f = fold(cell);
  if (!f) return 0;
  let best = 0;
  for (const w of HEADINGS[role]) {
    if (f === w) return 3;
    if (w.length > 2 && (' ' + f + ' ').includes(' ' + w + ' ')) best = 2;
  }
  return best;
}
const isNumeric = (c) => Number.isFinite(parseNumber(c, '.')) && /^[\s\p{Sc}]*[-+]?[\d.,\s]+[\s\p{Sc}%]*$/u.test(String(c));
function looksLikeHeader(rows) {
  const r = rows[0] || [];
  if (r.some((c, i) => ROLES.some((role) => headScore(c, role) >= 2))) return true;
  const next = rows[1] || [];
  return r.length > 0 && !r.some((c) => isNumeric(c) && String(c).trim() !== '') && next.some((c) => isNumeric(c));
}
export function guessColumns(rows) {
  const width = rows.slice(0, 50).reduce((m, r) => Math.max(m, r.length), 0);
  const header = rows.length > 0 && looksLikeHeader(rows);
  const first = header ? 1 : 0, roles = Array.from({ length: width }, () => '');
  const used = new Set();
  if (header) {
    const cand = [];
    for (let c = 0; c < width; c++) for (const role of ROLES) { const s = headScore(rows[0][c], role); if (s) cand.push([s, c, role]); }
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1] || ROLES.indexOf(a[2]) - ROLES.indexOf(b[2]));
    for (const [, c, role] of cand) if (!roles[c] && !used.has(role)) { roles[c] = role; used.add(role); }
  }
  // what the headings did not settle, from the content
  const body = rows.slice(first, first + 60);
  const col = (c) => body.map((r) => String(r[c] ?? '').trim()).filter(Boolean);
  const free = () => [...Array(width).keys()].filter((c) => !roles[c]);
  const set = (c, role) => { roles[c] = role; used.add(role); };
  if (!used.has('price')) {
    const cands = free().filter((c) => { const v = col(c); if (v.length < 2) return false; const dec = decimalOf(v); return v.filter((x) => isNumeric(x)).length >= v.length * 0.8 && v.filter((x) => new RegExp('\\d\\' + dec + '\\d{2}$').test(x.replace(/[^\d.,]/g, ''))).length >= v.length * 0.5; });
    if (cands.length) set(cands[cands.length - 1], 'price');
  }
  if (!used.has('unit')) {
    const known = free().filter((c) => { const v = col(c); return v.length >= 2 && v.filter((x) => unitOf(x)).length >= v.length * 0.8; });
    const repeated = free().filter((c) => { const v = col(c); if (v.length < 4 || v.some((x) => isNumeric(x))) return false; return v.every((x) => x.length <= 6) && new Set(v.map(fold)).size <= v.length / 2; });
    const cands = known.length ? known : repeated;
    if (cands.length) set(cands[0], 'unit');
  }
  if (!used.has('text')) {
    let best = -1, bc = -1;
    for (const c of free()) { const v = col(c); if (v.length < 2 || v.filter((x) => isNumeric(x)).length > v.length / 2) continue; const avg = v.reduce((s, x) => s + x.length, 0) / v.length; if (avg > best) { best = avg; bc = c; } }
    if (bc >= 0) set(bc, 'text');
  }
  if (!used.has('article')) {
    const cands = free().filter((c) => { const v = col(c); return v.length >= 2 && new Set(v).size === v.length && v.every((x) => x.length <= 24); });
    if (cands.length) set(cands[0], 'article');
  }
  return { roles, first, header, width };
}
export const headingKey = (rows, first) => (first > 0 ? (rows[first - 1] || []).map(fold).filter(Boolean).sort().join('|') : '');

export function rememberMapping(store, key, map) {
  if (!store || !key) return;
  try { const all = JSON.parse(store.getItem('bimcraft.pricelist.maps') || '{}'); all[key] = { roles: map.roles, first: map.first }; const keys = Object.keys(all); if (keys.length > 50) delete all[keys[0]]; store.setItem('bimcraft.pricelist.maps', JSON.stringify(all)); } catch { /* storage may be off */ }
}
export function recallMapping(store, key, width) {
  if (!store || !key) return null;
  try {
    const m = JSON.parse(store.getItem('bimcraft.pricelist.maps') || '{}')[key];
    if (!m || !Array.isArray(m.roles) || m.roles.length !== width || !m.roles.every((r) => r === '' || ROLES.includes(r))) return null;
    return { roles: m.roles, first: Math.max(0, Math.min(Number(m.first) || 0, 1000)) };
  } catch { return null; }
}

// ------------------------------------------------------------------------------------------------ rows
const unitMap = new Map();
for (const [u, words] of Object.entries(UNIT_WORDS)) for (const w of words) { const k = fold(w).replace(/ /g, ''); if (!unitMap.has(k)) unitMap.set(k, u); }
export const unitOf = (text) => { const k = fold(String(text).replace(/³/g, '3').replace(/²/g, '2')).replace(/ /g, ''); return unitMap.get(k) || (UNITS[k] ? k : ''); };
const slug = (s) => fold(s).replace(/ /g, '-').slice(0, 60);

export function buildRows(rows, { roles, first = 0 }) {
  const at = (r) => roles.indexOf(r), cellOf = (row, r) => (at(r) >= 0 ? String(row[at(r)] ?? '').trim() : '');
  const body = rows.slice(first, first + LIMIT.rows), out = [], invalid = [], seen = new Set();
  let skipped = 0;
  const priceCells = at('price') >= 0 ? body.map((r) => String(r[at('price')] ?? '')) : [], dec = decimalOf(priceCells);
  const wasteDec = at('waste') >= 0 ? decimalOf(body.map((r) => String(r[at('waste')] ?? ''))) : '.';
  body.forEach((row, i) => {
    const line = first + i + 1, price = parseNumber(cellOf(row, 'price'), dec);
    if (!(price > 0)) { if (row.some((c) => String(c).trim())) skipped++; return; }
    const text = cellOf(row, 'text'), article = cellOf(row, 'article'), kw = cellOf(row, 'keywords');
    const match = (kw ? kw.split(/[|;,]/) : [text || article]).map((x) => x.trim()).filter(Boolean);
    const unit = unitOf(cellOf(row, 'unit'));
    if (!unit) { invalid.push({ line, code: 'unit' }); return; }
    let id = slug(article || text) || 'item', n = 2;
    const base = id;
    while (seen.has(id)) id = base.slice(0, 56) + '-' + n++;
    const wasteText = cellOf(row, 'waste'), w = wasteText ? parseNumber(wasteText, wasteDec) : 0;
    const c = cleanPriceRow({ id, match, unit, mat: price, lab: 0, waste: Number.isFinite(w) ? w / 100 : NaN, name: text, chapter: cellOf(row, 'chapter'), source: 'price list' });
    if (!c.row) { invalid.push({ line, code: c.errors[0] }); return; }
    seen.add(id); out.push(c.row);
  });
  return { rows: out, skipped, invalid };
}

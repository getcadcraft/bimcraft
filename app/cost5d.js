/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cost5d.js — 5D: costs on the 4D schedule (0.8 EG.17, session `energy_PART_2`). DOM-free. Each element's quantities (carbon-calc.js readElements)
 * are priced from a price table in TakeoffCraft's rate shape (material and labour per unit, a waste allowance), each 4D task (ifc-4d.js matchTasks)
 * collects the cost of its elements, the cost is spread over the task's days, and the days add up to the cash-flow ("S") curve. The prices are YOURS:
 * nothing is shipped (no price list is a fact we can state); load TakeoffCraft's rates, a CSV or type them, then edit the keywords that map a price to
 * the model's materials and classes. An element in several tasks is split evenly between them, so no cost is counted twice.
 *
 *   price row { id, match: [keyword…], classes: […], unit: 'm3' | 'm2' | 'm' | 'kg' | 'item' | 'cy' | 'cf' | 'sf' | 'lf', density? (kg/m³, for kg), mat, lab (per unit),
 *               waste (fraction on the material), source, note }.   cost = qty × (1 + waste) × mat + qty × lab     (material includes waste; labour does not)
 *   cleanPriceRow(raw) → { row, errors } · priceJson / readPriceJson · priceCsv / readPriceCsv (formula cells guarded) · fromTakeoff(json) → { rows, skipped }
 *   priceItems(items, rows) → { lines: [{ id, guid, name, cls, storey, price, qty, unit, mat, lab, cost }], byId: Map(id → cost), unpriced: […], total }
 *   taskCosts(matched, byKey, { keyBase }) → { tasks: [{ name, stage, package, start, finish, keys, cost }], scheduled, unscheduled }
 *   spread(task, profile)  → [{ day, cents }]     'even' | 'front' | 'back' | 'bell'; cents are whole numbers so the days add up to the task exactly
 *   cashFlow(tasks, { profile, per: 'day' | 'week' | 'month' }) → { points: [{ label, from, to, cost, cum }], total, first, last }
 *   byGroup(tasks) → [{ key, kind, name, stage, start, finish, cost }]         stages and work packages (ifc-4d.js groupsOf)
 *   valueAt(tasks, day, { profile, progress }) → { planned, built, running, remaining, earned? }   progress = { taskName: 0..1 } typed by the person
 *   calcCost5d(items, rows, matched, { keyBase, profile, per }) → one object with all of the above
 *   cleanCurrency(x) · DEFAULT_CURRENCY ('USD', the shell's) · readCostSettings(w) → { rows, profile, currency ('' = none in the file), currencyDefaulted, shownIn }
 *   costCsv(res, currency?) → text; costTotal(w, { rows, time, fixed, matched, keyBase, geometry }) → { cost, scheduled, unscheduled, unpriced }   for Studio's running totals (EG.30)
 *
 * MW.258, lines priced by time (the person's own figures, none shipped):
 *   time line { id, kind: 'time', name, rate, per: 'day' | 'workday' | 'week' | 'month', tasks: [names] | stage | package (none = the whole schedule), source, note }
 *   cleanTimeLine(raw) → { row, errors } · timeSpan(line, tasks) → { start, finish, missing } | null
 *   duration(start, finish, per) → days, Monday-to-Friday days (the schedule has no calendar of its own; holidays are not read), days / 7, or calendar months
 *     (each day is 1 / the days of its month, so a whole calendar month is 1)
 *   priceTime(lines, tasks) → [{ …line, start, finish, duration, cents, cost, missing, problem, days: [{ day, cents }] }]   cost = rate × duration, read from
 *     the schedule on every call; spread evenly in the line's own unit (working days only for 'workday'; the spread profile is for task costs only)
 *   monthTable(taskList, timeList, profile) → [{ month, model, time, cost, cum }]
 *   fixed line { id, name, amount, guids } — a cost line of an IFC file whose unit price cannot be recovered (cost5d-ifc.js): shared evenly by its elements
 */
import { groupsOf, inGroup, dayText } from './ifc-4d.js';
import { matchRow, norm, guard, unguard, cell, parseCsv } from './carbon-factors.js';
import { readElements } from './carbon-calc.js';
import { ids } from './ifc-util.js';
import { op } from './model-ops.js';
import { priceElement } from './family-recipe.js';

export const FORMAT = 'cadcraft-price-table';
export const UNITS = Object.freeze({ m3: ['volume', 1], m2: ['area', 1], m: ['length', 1], kg: ['mass', 1], item: ['count', 1], cy: ['volume', 0.764554858], cf: ['volume', 0.0283168466], sf: ['area', 0.09290304], lf: ['length', 0.3048] });
/** The currency a price table without one is shown in: the shell's totals bar formats an unnamed currency as USD (assets/js/totals.js format). Older files say so. */
export const DEFAULT_CURRENCY = 'USD';
/** An ISO 4217 style code (three letters, upper case) or ''. */
export const cleanCurrency = (x) => { const c = String(x ?? '').trim().toUpperCase(); return /^[A-Z]{3}$/.test(c) ? c : ''; };
export const PROFILES = Object.freeze(['even', 'front', 'back', 'bell']);
export const LIMIT = Object.freeze({ rows: 5000, keywords: 20, text: 2000000, cost: 1e12 });
const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const cents = (d) => Math.round(d * 100);
const money = (c) => Math.round(c) / 100;

// ------------------------------------------------------------------------------------------------ the price table
const nOr = (v, d = 0) => { if (v === null || v === undefined || v === '') return d; const n = Number(String(v).trim()); return Number.isFinite(n) ? n : NaN; };
export function cleanPriceRow(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { row: null, errors: ['row'] };
  const id = String(raw.id ?? '').trim().toLowerCase();
  if (!ID_RE.test(id)) errors.push('bad-id');
  const match = (Array.isArray(raw.match) ? raw.match : String(raw.match ?? '').split('|')).map((k) => norm(k).slice(0, 60)).filter(Boolean);
  if (!match.length || match.length > LIMIT.keywords) errors.push('match');
  const classes = (Array.isArray(raw.classes) ? raw.classes : String(raw.classes ?? '').split('|')).map((c) => String(c).trim().toUpperCase()).filter(Boolean);
  if (classes.some((c) => !/^IFC[A-Z0-9]{3,60}$/.test(c))) errors.push('classes');
  const unit = String(raw.unit ?? '').trim().toLowerCase();
  if (!UNITS[unit]) errors.push('unit');
  const mat = nOr(raw.mat), lab = nOr(raw.lab), waste = nOr(raw.waste), density = nOr(raw.density, null);
  if (!(mat >= 0 && mat <= 1e9)) errors.push('mat');
  if (!(lab >= 0 && lab <= 1e9)) errors.push('lab');
  if (!(waste >= 0 && waste <= 5)) errors.push('waste');
  if (unit === 'kg' && !(density > 0 && density <= 30000)) errors.push('density');
  if (!(mat > 0 || lab > 0)) errors.push('noprice');
  if (errors.length) return { row: null, errors };
  const t = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  // MW.440: `name` (the price list's description) and `chapter` ('03.20 Masonry') are optional; a file without them reads as before, and a reader without them drops them
  const name = t(raw.name, 200), chapter = t(raw.chapter, 120);
  return { row: { id, match, classes, unit, density: Number.isFinite(density) && density > 0 ? density : null, mat, lab, waste, source: t(raw.source, 200) || 'yours', note: t(raw.note, 300), ...(name ? { name } : {}), ...(chapter ? { chapter } : {}) }, errors: [] };
}
const slug = (s) => norm(s).replace(/ /g, '-').slice(0, 60) || 'item';

export function priceJson(rows, currency = '') { return JSON.stringify({ format: FORMAT, version: 1, ...(cleanCurrency(currency) ? { currency: cleanCurrency(currency) } : {}), rows: (rows || []).map((r) => cleanPriceRow(r).row).filter(Boolean) }, null, 2); }
export function readPriceJson(src) {
  const errors = [];
  let j;
  if (String(src).length > LIMIT.text) return { rows: [], errors: [{ index: -1, code: 'big' }] };
  try { j = JSON.parse(String(src).replace(/^﻿/, '')); } catch { return { rows: [], errors: [{ index: -1, code: 'json' }] }; }
  const list = Array.isArray(j) ? j : j && j.format === FORMAT && j.version === 1 ? j.rows : null;
  if (!Array.isArray(list)) return { rows: [], errors: [{ index: -1, code: 'format' }] };
  const rows = [], seen = new Set();
  list.slice(0, LIMIT.rows).forEach((raw, index) => {
    const c = cleanPriceRow(raw);
    if (!c.row) { errors.push({ index, code: c.errors[0] }); return; }
    if (seen.has(c.row.id)) { errors.push({ index, code: 'duplicate' }); return; }
    seen.add(c.row.id); rows.push(c.row);
  });
  return { rows, errors, currency: Array.isArray(j) ? '' : cleanCurrency(j.currency) };
}
export const PRICE_HEADER = Object.freeze(['id', 'match', 'classes', 'unit', 'density', 'mat', 'lab', 'waste', 'source', 'note', 'name', 'chapter']);
export function priceCsv(rows) {
  const lines = [PRICE_HEADER.join(',')];
  for (const r of rows || []) lines.push([cell(r.id), cell((r.match || []).join('|')), cell((r.classes || []).join('|')), r.unit, Number.isFinite(r.density) ? r.density : '', r.mat, r.lab, r.waste, cell(r.source), cell(r.note), cell(r.name || ''), cell(r.chapter || '')].join(','));
  return lines.join('\r\n') + '\r\n';
}
export function readPriceCsv(src) {
  if (String(src).length > LIMIT.text) return { rows: [], errors: [{ line: 0, code: 'big' }] };
  const all = parseCsv(src);
  if (!all.length) return { rows: [], errors: [{ line: 0, code: 'empty' }] };
  const head = all[0].cells.map((h) => h.trim().toLowerCase()), col = (n) => head.indexOf(n);
  if (['id', 'match', 'unit'].some((n) => col(n) < 0)) return { rows: [], errors: [{ line: all[0].line, code: 'header' }] };
  const rows = [], errors = [], seen = new Set();
  for (const r of all.slice(1, LIMIT.rows + 1)) {
    const g = (n) => (col(n) >= 0 ? unguard(String(r.cells[col(n)] ?? '')) : '');
    const c = cleanPriceRow({ id: g('id'), match: g('match'), classes: g('classes'), unit: g('unit'), density: g('density'), mat: g('mat'), lab: g('lab'), waste: g('waste'), source: g('source'), note: g('note'), name: g('name'), chapter: g('chapter') });
    if (!c.row) { errors.push({ line: r.line, code: c.errors[0] }); continue; }
    if (seen.has(c.row.id)) { errors.push({ line: r.line, code: 'duplicate' }); continue; }
    seen.add(c.row.id); rows.push(c.row);
  }
  return { rows, errors };
}

/**
 * TakeoffCraft's own rates → price rows. Reads a takeoff project (`{ format: 'takeoffcraft-project', items }`) or its `items` object: each item with a
 * material or labour rate (integers in ten-thousandths of a dollar; waste in ten-thousandths of one) becomes a row whose keyword is the item's name.
 * Those names rarely match a model's materials: edit the keywords (the mapping) before pricing. linear → lf, area → sf, count → item (TakeoffCraft's feet).
 */
export function fromTakeoff(json) {
  const src = typeof json === 'string' ? (() => { try { return JSON.parse(json); } catch { return null; } })() : json;
  const items = src && typeof src === 'object' ? (src.items && typeof src.items === 'object' ? src.items : src) : null;
  if (!items || Array.isArray(items)) return { rows: [], skipped: [{ name: '', code: 'format' }] };
  const rows = [], skipped = [], seen = new Set();
  for (const [key, it] of Object.entries(items).slice(0, LIMIT.rows)) {
    const name = String(it?.name ?? key);
    const unit = { linear: 'lf', area: 'sf', count: 'item', fixed: 'item' }[it?.type];
    const mat = Number(it?.mat) / 10000, lab = Number(it?.lab) / 10000, waste = (Number(it?.waste) || 0) / 10000;
    if (!unit || !(mat > 0 || lab > 0)) { skipped.push({ name, code: 'norate' }); continue; }
    let id = slug(name), n = 2;
    while (seen.has(id)) id = slug(name) + '-' + n++;
    const c = cleanPriceRow({ id, match: [name], unit, mat: mat || 0, lab: lab || 0, waste, source: 'TakeoffCraft rates' });
    if (!c.row) { skipped.push({ name, code: c.errors[0] }); continue; }
    seen.add(id); rows.push(c.row);
  }
  return { rows, skipped };
}

// ------------------------------------------------------------------------------------------------ pricing the model
function qtyFor(row, part) {
  const [kind, k] = UNITS[row.unit];
  let q;
  if (kind === 'mass') q = Number.isFinite(part.mass) ? part.mass : Number.isFinite(part.volume) ? part.volume * row.density : NaN;
  else if (kind === 'count') q = Number.isFinite(part.count) ? part.count : 1;
  else q = part[kind];
  return Number.isFinite(q) ? { qty: q / k, kind } : { qty: NaN, kind };
}

export function priceItems(items, rows) {
  const lines = [], unpriced = [], byId = new Map();
  for (const it of items) {
    if (it.recipe) {   // MW.1178: the size has a cost recipe: it is priced by that, not by its materials
      const r = priceElement(it, rows, UNITS);
      for (const x of r.lines) {
        const cost = money(x.mat + x.lab);
        lines.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, storey: it.storey || '', price: x.row.id, qty: x.qty, waste: x.row.waste, bought: x.qty * (1 + x.row.waste), chapter: x.row.chapter || '', unit: x.row.unit, mat: money(x.mat), lab: money(x.lab), cost, recipe: true, n: x.n });
        byId.set(it.id, (byId.get(it.id) || 0) + x.mat + x.lab);
      }
      for (const m of r.misses) unpriced.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, material: m.label, why: m.why, ...(m.need ? { need: m.need } : {}), recipe: true });
      continue;
    }
    for (const part of it.parts || []) {
      const row = matchRow(rows, { material: part.material, name: it.name, cls: it.cls });
      if (!row) { unpriced.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, material: part.material || '', why: 'noprice' }); continue; }
      const q = qtyFor(row, part);
      if (!(q.qty >= 0)) { unpriced.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, material: part.material || '', why: 'noqty', need: q.kind }); continue; }
      const matC = cents(q.qty * (1 + row.waste) * row.mat), labC = cents(q.qty * row.lab);
      const cost = money(matC + labC);
      lines.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, storey: it.storey || '', price: row.id, qty: q.qty, waste: row.waste, bought: q.qty * (1 + row.waste), chapter: row.chapter || '', unit: row.unit, mat: money(matC), lab: money(labC), cost });
      byId.set(it.id, (byId.get(it.id) || 0) + matC + labC);
    }
  }
  let total = 0;
  for (const [k, c] of byId) { byId.set(k, c / 100); total += c; }
  return { lines, byId, unpriced, total: money(total) };
}

// ------------------------------------------------------------------------------------------------ the estimate by chapter (MW.440)
/** '03.20 Masonry' → { code, title, levels: ['03', '03.20'] }: the code is letters and digits split by dots or dashes (up to three parts) before the first space. */
export function chapterParts(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return { code: '', title: '', levels: [] };
  const m = /^([0-9A-Za-z]{1,12}(?:[.\-][0-9A-Za-z]{1,12}){0,2})(?:\s+(.*))?$/.exec(t);
  if (!m || (!m[2] && !/\d/.test(m[1]))) return { code: '', title: t, levels: [] };   // "Masonry" alone is a title
  const parts = m[1].split(/[.\-]/), seps = m[1].match(/[.\-]/g) || [], levels = [];
  let acc = '';
  parts.forEach((p, i) => { acc += (i ? seps[i - 1] : '') + p; levels.push(acc); });
  return { code: m[1], title: m[2] || '', levels };
}
const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
/**
 * The priced lines of `res` (calcCost5d) grouped by price, and the prices by chapter: a tree of { key, code, title, level, items, children, cents, cost, share },
 * the lines with no chapter in `none` (they carry the time lines too, so the tree adds up to res.grand). Cost is whole cents; shares are of the total.
 *   items: [{ id, name, unit, qty, waste, bought, unitPrice, cents, cost, time? }]
 */
export function estimate(res, rows = []) {
  const byRow = new Map(rows.map((r) => [r.id, r]));
  const per = new Map();
  for (const l of res.lines || []) {
    const key = l.recipe ? 'recipe\u0000' + l.price : l.price;   // MW.1178: what a recipe takes is a row of its own, and says so
    const row = byRow.get(l.price), p = per.get(key) || { ...(l.recipe ? { recipe: true } : {}), id: l.price, name: row?.name || row?.match?.[0] || l.price, unit: l.fixed ? '' : l.unit, qty: 0, bought: 0, waste: l.waste || 0, unitPrice: row ? row.mat : null, cents: 0, chapter: l.chapter || row?.chapter || '' };
    if (Number.isFinite(l.qty)) { p.qty += l.qty; p.bought += Number.isFinite(l.bought) ? l.bought : l.qty; }
    p.cents += cents(l.cost); per.set(key, p);
  }
  const items = [...per.values()].map((p) => ({ ...p, cost: money(p.cents) }));
  for (const t of res.timeLines || []) if (t.cents) items.push({ id: t.id, name: t.name, unit: '', qty: 0, bought: 0, waste: 0, unitPrice: null, cents: t.cents, cost: t.cost, chapter: '', time: true });
  const top = [], index = new Map(), none = { key: '', code: '', title: '', level: 0, items: [], children: [], cents: 0 };
  const titles = new Map();
  for (const it of items) { const c = chapterParts(it.chapter); if (c.code && c.title) titles.set(c.code, c.title); }
  const node = (list, key, code, title, level) => { let n = index.get(key); if (!n) { n = { key, code, title, level, items: [], children: [], cents: 0 }; index.set(key, n); list.push(n); } return n; };
  for (const it of items) {
    const c = chapterParts(it.chapter);
    if (!c.code && !c.title) { none.items.push(it); none.cents += it.cents; continue; }
    const path = c.code ? c.levels : ['~' + c.title];
    let list = top, last = null;
    path.forEach((lv, i) => { last = node(list, c.code ? lv : lv, c.code ? lv : '', c.code ? (titles.get(lv) || '') : c.title, i + 1); last.cents += it.cents; list = last.children; });
    last.items.push(it);
  }
  const total = top.reduce((s, n) => s + n.cents, 0) + none.cents;
  const fin = (list) => { list.sort((a, b) => natural(a.code || a.title, b.code || b.title)); for (const n of list) { n.cost = money(n.cents); n.share = total ? n.cents / total : 0; n.items.sort((a, b) => natural(a.id, b.id)); fin(n.children); } };
  fin(top);
  none.cost = money(none.cents); none.share = total ? none.cents / total : 0;
  return { tree: top, none, cents: total, total: money(total), flat: items };
}
/**
 * The parent codes of a classification code, top level first, from the code's own levels (MW.1028): Uniclass 'Ss_25_10' → ['Ss', 'Ss_25'],
 * OmniClass '23-13 11 00' → ['23-13', '23-13 11'], UniFormat 'B2010' → ['B', 'B20']. Other text has none.
 */
export function codeParents(system, code) {
  const c = String(code ?? '').trim();
  if (system === 'uniclass') { const p = c.split('_'), out = []; for (let k = 1; k < p.length; k++) out.push(p.slice(0, k).join('_')); return out; }
  if (system === 'omniclass') {
    const m = /^(\d{2}-\d{2})((?: \d{2})*)$/.exec(c);
    if (!m) return [];
    const parts = m[2] ? m[2].trim().split(' ') : [], out = [m[1]];
    for (let k = 1; k < parts.length; k++) out.push(m[1] + ' ' + parts.slice(0, k).join(' '));
    return parts.length ? out : [];
  }
  if (system === 'uniformat') return /^[A-Z]\d{4}/.test(c) ? [c[0], c.slice(0, 3)] : /^[A-Z]\d{2}$/.test(c) ? [c[0]] : [];
  return [];
}
/**
 * The estimate summed by classification code (MW.1028): the lines of `res` grouped by `codes.get(line.id)?.code` (Map element id → { code, title }), each code
 * under its parents (`parentsOf(code)` → parent codes, top first; this file imports nothing from the classification code), the lines whose element has no
 * code and the time lines under `none`. The same shape as estimate(), whole cents throughout, so the tree adds up to the estimate's total.
 */
export function estimateByCode(res, codes, { parentsOf = () => [], rows = [] } = {}) {
  const byRow = new Map(rows.map((r) => [r.id, r]));
  const top = [], index = new Map(), titles = new Map();
  const none = { key: '', code: '', title: '', level: 0, items: [], children: [], cents: 0 };
  const per = new Map();
  const node = (list, key, title, level) => { let n = index.get(key); if (!n) { n = { key, code: key, title, level, items: [], children: [], cents: 0 }; index.set(key, n); list.push(n); } return n; };
  const add = (n, l) => {
    const row = byRow.get(l.price), k = n.key + '\u0000' + l.price + (l.recipe ? '\u0000recipe' : '');
    let p = per.get(k);
    if (!p) { p = { ...(l.recipe ? { recipe: true } : {}), id: l.price, name: row?.name || row?.match?.[0] || l.price, unit: l.fixed ? '' : l.unit, qty: 0, bought: 0, waste: l.waste || 0, unitPrice: row ? row.mat : null, cents: 0, chapter: l.chapter || row?.chapter || '' }; per.set(k, p); n.items.push(p); }
    if (Number.isFinite(l.qty)) { p.qty += l.qty; p.bought += Number.isFinite(l.bought) ? l.bought : l.qty; }
    p.cents += cents(l.cost);
  };
  let total = 0;
  for (const l of res.lines || []) {
    const e = codes?.get(l.id), code = e?.code ? String(e.code) : '', c = cents(l.cost);
    total += c;
    if (!code) { add(none, l); none.cents += c; continue; }
    if (e.title && !titles.has(code)) titles.set(code, String(e.title));
    const path = [...parentsOf(code), code].filter((x, i, a) => x && a.indexOf(x) === i);
    let list = top, last = null;
    path.forEach((lv, i) => { last = node(list, lv, '', i + 1); last.cents += c; list = last.children; });
    add(last, l);
  }
  for (const [code, title] of titles) { const n = index.get(code); if (n) n.title = title; }
  for (const t of res.timeLines || []) if (t.cents) { none.items.push({ id: t.id, name: t.name, unit: '', qty: 0, bought: 0, waste: 0, unitPrice: null, cents: t.cents, cost: t.cost, chapter: '', time: true }); none.cents += t.cents; total += t.cents; }
  const fin = (list) => { list.sort((a, b) => natural(a.code, b.code)); for (const n of list) { n.items = n.items.map((p) => ({ ...p, cost: p.cost ?? money(p.cents) })).sort((a, b) => natural(a.id, b.id)); n.cost = money(n.cents); n.share = total ? n.cents / total : 0; fin(n.children); } };
  fin(top);
  none.items = none.items.map((p) => ({ ...p, cost: p.cost ?? money(p.cents) })).sort((a, b) => (a.time ? 1 : 0) - (b.time ? 1 : 0) || natural(a.id, b.id));
  none.cost = money(none.cents); none.share = total ? none.cents / total : 0;
  return { tree: top, none, cents: total, total: money(total) };
}
/**
 * The code of each price for the estimate sheet: the code its lines' elements share (nothing when none has one), `varies` when they differ.
 *   priceCodes(res, systems, codesOf(system) → Map(element id → { code }), varies) → Map(price id → [one cell per system])
 */
export function priceCodes(res, systems, codesOf, varies = '…') {
  const maps = systems.map((s) => codesOf(s) || new Map()), sets = new Map(), out = new Map();
  for (const l of res.lines || []) {
    const g = sets.get(l.price) || maps.map(() => new Set());
    maps.forEach((m, i) => g[i].add(m.get(l.id)?.code || ''));
    sets.set(l.price, g);
  }
  for (const [id, g] of sets) out.set(id, g.map((s) => (s.size === 1 ? [...s][0] : varies)));
  return out;
}
/** The estimate as rows of cells in print order: each chapter, its lines, its sub-chapters, its subtotal; "no chapter" last; then the total. L = the words. */
export function estimateRows(est, L = {}) {
  const w = { head: ['Chapter', 'Article', 'Text', 'Unit', 'Model quantity', 'Waste %', 'Bought quantity', 'Unit price', 'Cost', 'Share %'], none: 'No chapter', sub: 'Subtotal', total: 'Total', extraHead: [], extra: null, ...L }; // i18n-ignore: defaults; the panel passes its own words
  const pc = (c) => (est.cents ? Math.round(c / est.cents * 10000) / 100 : 0);
  const out = [{ kind: 'head', cells: w.head }];
  const line = (it) => ({ kind: 'line', it, cells: [it.chapter, it.id, it.recipe && w.byRecipe ? it.name + ' (' + w.byRecipe + ')' : it.name, it.unit, it.time ? '' : it.qty, it.time ? '' : Math.round(it.waste * 10000) / 100, it.time ? '' : it.bought, it.unitPrice ?? '', it.cost, pc(it.cents)] });
  const walk = (n) => {
    const label = [n.code, n.title].filter(Boolean).join(' ');
    out.push({ kind: 'chapter', level: n.level, cells: [label, '', '', '', '', '', '', '', '', ''] });
    n.items.forEach((it) => out.push(line(it)));
    n.children.forEach(walk);
    out.push({ kind: 'subtotal', level: n.level, cells: [label, '', w.sub, '', '', '', '', '', n.cost, pc(n.cents)] });
  };
  est.tree.forEach(walk);
  if (est.none.items.length) { out.push({ kind: 'chapter', level: 1, cells: [w.none, '', '', '', '', '', '', '', '', ''] }); est.none.items.forEach((it) => out.push(line(it))); out.push({ kind: 'subtotal', level: 1, cells: [w.none, '', w.sub, '', '', '', '', '', est.none.cost, pc(est.none.cents)] }); }
  out.push({ kind: 'total', cells: ['', '', w.total, '', '', '', '', '', est.total, est.cents ? 100 : 0] });
  if (w.extra && w.extraHead.length) {   // MW.1028: one column per classification system at the right end, filled on the price lines
    const blank = w.extraHead.map(() => '');
    for (const r of out) r.cells = [...r.cells, ...(r.kind === 'head' ? w.extraHead : r.kind === 'line' && !r.it.time ? w.extra(r.it) : blank)];
  }
  return out;
}
export function estimateCsv(est, L = {}) {
  return estimateRows(est, L).map((r) => r.cells.map((c) => (typeof c === 'number' ? String(c) : cell(String(c)))).join(',')).join('\r\n') + '\r\n';
}

// ------------------------------------------------------------------------------------------------ lines priced by time (MW.258)
export const TIME_UNITS = Object.freeze(['day', 'workday', 'week', 'month']);
export const TIME_LIMIT = Object.freeze({ lines: 500, tasks: 2000, days: 40000 });
const clip = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export function cleanTimeLine(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { row: null, errors: ['row'] };
  const name = clip(raw.name, 200);
  const id = String(raw.id ?? '').trim().toLowerCase() || slug(name);
  if (!ID_RE.test(id)) errors.push('bad-id');
  if (!name) errors.push('name');
  const rate = nOr(raw.rate, NaN);
  if (!(rate > 0 && rate <= 1e9)) errors.push('rate');
  const per = String(raw.per ?? '').trim().toLowerCase();
  if (!TIME_UNITS.includes(per)) errors.push('per');
  if (errors.length) return { row: null, errors };
  const row = { id, kind: 'time', name, rate, per, source: clip(raw.source, 200) || 'yours', note: clip(raw.note, 300) };
  const tasks = [...new Set((Array.isArray(raw.tasks) ? raw.tasks : []).map((x) => clip(x, 200)).filter(Boolean))].slice(0, TIME_LIMIT.tasks);
  const stage = clip(raw.stage, 200), pkg = clip(raw.package, 200);
  if (tasks.length) row.tasks = tasks; else { if (stage) row.stage = stage; if (pkg) row.package = pkg; }
  return { row, errors: [] };
}
const cleanTimeLines = (list) => {
  const out = [], seen = new Set();
  for (const raw of (Array.isArray(list) ? list : []).slice(0, TIME_LIMIT.lines)) { const c = cleanTimeLine(raw); if (c.row && !seen.has(c.row.id)) { seen.add(c.row.id); out.push(c.row); } }
  return out;
};
/** Earliest start to latest finish of the line's tasks, as the schedule has them now; `missing` = names the schedule does not have. */
export function timeSpan(line, tasks) {
  const names = line.tasks?.length ? new Set(line.tasks) : null;
  const hit = tasks.filter((t) => (names ? names.has(t.name) : (!line.stage || t.stage === line.stage) && (!line.package || t.package === line.package)));
  const missing = names ? line.tasks.filter((n) => !hit.some((t) => t.name === n)) : [];
  if (!hit.length) return null;
  return { start: hit.reduce((m, t) => Math.min(m, t.start), Infinity), finish: hit.reduce((m, t) => Math.max(m, t.finish), -Infinity), missing };
}
const isWorkday = (day) => (((day + 3) % 7) + 7) % 7 < 5;      // 0 = Monday (see monday())
const daysInMonth = (day) => { const d = new Date(day * 86400000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); };
/** What one day adds to a duration in `per` (weeks are divided by 7 afterwards, so the sum stays a whole number). */
const dayWeight = (day, per) => (per === 'workday' ? (isWorkday(day) ? 1 : 0) : per === 'month' ? 1 / daysInMonth(day) : 1);
export function duration(start, finish, per) {
  if (!(finish >= start) || finish - start >= TIME_LIMIT.days) return 0;
  if (per === 'day') return finish - start + 1;
  if (per === 'week') return (finish - start + 1) / 7;
  if (per === 'workday') { let n = 0; for (let d = start; d <= finish; d++) if (isWorkday(d)) n++; return n; }
  // calendar months: counted per month (k days of an n-day month = k / n), so a whole month is exactly 1
  let total = 0;
  for (let d = start; d <= finish;) { const n = daysInMonth(d), dom = new Date(d * 86400000).getUTCDate(), k = Math.min(finish - d + 1, n - dom + 1); total += k / n; d += k; }
  return total;
}
/** Whole cents over days by weight, by the largest-remainder rule: the days add up to the total exactly. */
function shareCents(total, w) {
  const W = w.reduce((s, x) => s + x, 0);
  if (!(W > 0)) return w.map(() => 0);
  const raw = w.map((x) => total * x / W), base = raw.map(Math.floor);
  let left = total - base.reduce((s, x) => s + x, 0);
  raw.map((x, i) => [w[i] > 0 ? x - Math.floor(x) : -1, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0 && w[i] > 0) { base[i]++; left--; } });
  return base;
}
export function priceTime(lines, tasks) {
  return cleanTimeLines(lines).map((line) => {
    const sp = timeSpan(line, tasks || []);
    if (!sp) return { ...line, start: null, finish: null, duration: 0, cents: 0, cost: 0, missing: line.tasks || [], problem: 'notasks', days: [] };
    const dur = duration(sp.start, sp.finish, line.per);
    const c = Math.min(Math.round(line.rate * dur * 100), cents(LIMIT.cost));
    const n = dur > 0 ? sp.finish - sp.start + 1 : 0;
    const share = shareCents(c, Array.from({ length: n }, (_, i) => dayWeight(sp.start + i, line.per)));
    return { ...line, start: sp.start, finish: sp.finish, duration: dur, cents: c, cost: money(c), missing: sp.missing, problem: dur > 0 ? (sp.missing.length ? 'missing' : '') : 'noduration', days: share.map((x, i) => ({ day: sp.start + i, cents: x })) };
  });
}
export function monthTable(taskList, timeList, profile = 'even') {
  const model = cashFlow(taskList, { profile, per: 'month' }).points, time = cashFlow(timeList, { per: 'month' }).points;
  const all = cashFlow([...taskList, ...timeList], { profile, per: 'month' }).points;
  const m = new Map(model.map((p) => [p.label, p.cost])), t = new Map(time.map((p) => [p.label, p.cost]));
  return all.map((p) => ({ month: p.label, model: m.get(p.label) || 0, time: t.get(p.label) || 0, cost: p.cost, cum: p.cum }));
}
/** Fixed amounts from a file's cost lines, shared evenly by each line's elements (whole cents); a line with no element found stays in `loose`. */
export function priceFixed(items, fixed) {
  const byGuid = new Map(items.map((it) => [it.guid, it])), byId = new Map(), lines = [];
  let loose = 0, total = 0;
  for (const f of fixed) {
    const c = cents(f.amount), els = (f.guids || []).map((g) => byGuid.get(g)).filter(Boolean);
    if (!Number.isFinite(c) || c < 0) continue;
    total += c;
    if (!els.length) { loose += c; continue; }
    shareCents(c, els.map(() => 1)).forEach((x, i) => {
      const it = els[i];
      lines.push({ id: it.id, guid: it.guid, name: it.name, cls: it.cls, storey: it.storey || '', price: f.id, qty: null, unit: '', mat: 0, lab: 0, cost: money(x), fixed: true });
      byId.set(it.id, (byId.get(it.id) || 0) + x);
    });
  }
  for (const [k, c] of byId) byId.set(k, c / 100);
  return { lines, byId, loose: money(loose), total: money(total) };
}

/** Each matched task's cost: the cost of its elements, an element in n tasks counted 1/n in each. `byKey` Map(key → dollars) with key = keyBase + id. */
export function taskCosts(matched, byKey) {
  const n = new Map();
  for (const t of matched) for (const k of t.keys || []) n.set(k, (n.get(k) || 0) + 1);
  const tasks = [];
  const inTask = new Set();
  for (const t of matched) {
    let c = 0;
    for (const k of t.keys || []) { const v = byKey.get(k); if (v) { c += cents(v) / n.get(k); inTask.add(k); } }
    tasks.push({ name: t.name, stage: t.stage || '', package: t.package || '', start: t.start, finish: t.finish, keys: t.keys || [], cents: Math.round(c), cost: money(Math.round(c)) });
  }
  let un = 0;
  for (const [k, v] of byKey) if (!inTask.has(k)) un += cents(v);
  return { tasks, scheduled: money(tasks.reduce((s, t) => s + t.cents, 0)), unscheduled: money(un) };
}

// ------------------------------------------------------------------------------------------------ spreading over days
const weightsFor = (D, profile) => {
  if (D <= 1) return [1];
  return Array.from({ length: D }, (_, i) => (profile === 'front' ? D - i : profile === 'back' ? i + 1 : profile === 'bell' ? Math.sin(Math.PI * (i + 0.5) / D) : 1));
};
/** A task's cents over Start..Finish (inclusive days): whole cents by the largest-remainder rule, so the days add up to the task exactly. */
export function spread(task, profile = 'even') {
  if (task.days) return task.days;   // a time line carries its own days (priceTime)
  const D = task.finish - task.start + 1, w = weightsFor(D, PROFILES.includes(profile) ? profile : 'even'), W = w.reduce((s, x) => s + x, 0);
  const raw = w.map((x) => task.cents * x / W), base = raw.map(Math.floor);
  let left = task.cents - base.reduce((s, x) => s + x, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
  return base.map((c, i) => ({ day: task.start + i, cents: c }));
}

const monday = (day) => day - ((day + 3) % 7);                // 1970-01-01 was a Thursday: (day + 3) % 7 is 0 on Mondays
const monthOf = (day) => dayText(day).slice(0, 7);
export function cashFlow(tasks, { profile = 'even', per = 'day' } = {}) {
  const days = new Map();
  for (const t of tasks) for (const s of spread(t, profile)) days.set(s.day, (days.get(s.day) || 0) + s.cents);
  if (!days.size) return { points: [], total: 0, first: null, last: null };
  const first = Math.min(...days.keys()), last = Math.max(...days.keys());
  const key = (d) => (per === 'week' ? monday(d) : per === 'month' ? monthOf(d) : d);
  const groups = new Map();
  for (let d = first; d <= last; d++) {
    const k = key(d), g = groups.get(k) || { from: d, to: d, c: 0 };
    g.to = d; g.c += days.get(d) || 0; groups.set(k, g);
  }
  let cum = 0;
  const points = [...groups.values()].map((g) => { cum += g.c; return { label: per === 'month' ? monthOf(g.from) : dayText(per === 'week' ? monday(g.from) : g.from), from: g.from, to: g.to, cost: money(g.c), cum: money(cum) }; });
  return { points, total: money(cum), first, last };
}

export function byGroup(tasks) {
  return groupsOf(tasks).map((g) => { const c = inGroup(tasks, g.key).reduce((s, t) => s + t.cents, 0); return { key: g.key, kind: g.kind, name: g.name, stage: g.stage, start: g.start, finish: g.finish, cost: money(c) }; });
}

/** On `day`: what the schedule plans to have spent, what is built (tasks finished), running (tasks in progress), the rest; and earned value when the person types progress. */
export function valueAt(tasks, day, { profile = 'even', progress = null } = {}) {
  let planned = 0, built = 0, running = 0, remaining = 0, earned = 0;
  for (const t of tasks) {
    for (const s of spread(t, profile)) if (s.day <= day) planned += s.cents;
    if (day > t.finish) built += t.cents; else if (day >= t.start) running += t.cents; else remaining += t.cents;
    if (progress) earned += t.cents * Math.max(0, Math.min(1, Number(progress[t.name]) || 0));
  }
  return { planned: money(planned), built: money(built), running: money(running), remaining: money(remaining), ...(progress ? { earned: money(Math.round(earned)) } : {}) };
}

export function calcCost5d(items, rows, matched, { keyBase = 0, profile = 'even', per = 'week', time = [], fixed = [] } = {}) {
  let priced = priceItems(items, rows), loose = 0;
  if (!rows.length && fixed.length) {
    const f = priceFixed(items, fixed);
    priced = { lines: f.lines, byId: f.byId, unpriced: priced.unpriced.filter((u) => !f.byId.has(u.id)), total: f.total };
    loose = f.loose;
  }
  const byKey = new Map([...priced.byId].map(([id, c]) => [keyBase + id, c]));
  const tc = taskCosts(matched, byKey);
  tc.unscheduled = money(cents(tc.unscheduled) + cents(loose));
  const timeLines = priceTime(time, matched), timeTasks = timeLines.filter((l) => l.days.length);
  const timeTotal = money(timeLines.reduce((s, l) => s + l.cents, 0));
  const flow = cashFlow([...tc.tasks, ...timeTasks], { profile, per });
  return { ...priced, ...tc, flow, groups: byGroup(tc.tasks), profile, per, timeLines, timeTotal, months: monthTable(tc.tasks, timeTasks, profile),
    grand: money(cents(tc.scheduled) + cents(tc.unscheduled) + cents(timeTotal)) };
}

const cm = (c) => (c / 100).toFixed(2);
export function costCsv(res, currency = '', vs = null) {   // vs = monthsVsVersion(...) when a reference version is set: the month table gains Baseline and Difference
  const lines = ['stage,package,task,start,finish,cost' + (cleanCurrency(currency) ? ' (' + cleanCurrency(currency) + ')' : '')];
  for (const t of res.tasks) lines.push([cell(t.stage), cell(t.package), cell(t.name), dayText(t.start), dayText(t.finish), t.cost.toFixed(2)].join(','));
  lines.push(['', '', 'scheduled', '', '', res.scheduled.toFixed(2)].join(','), ['', '', 'not in any task', '', '', res.unscheduled.toFixed(2)].join(',')); // i18n-ignore: CSV file text
  if (res.timeLines?.length) {
    lines.push('', 'time line,rate,per,start,finish,duration,cost'); // i18n-ignore: CSV file text
    for (const l of res.timeLines) lines.push([cell(l.name), l.rate, l.per, l.start === null ? '' : dayText(l.start), l.finish === null ? '' : dayText(l.finish), Math.round(l.duration * 10000) / 10000, l.cost.toFixed(2)].join(','));
  }
  lines.push('', 'period,cost,cumulative'); // i18n-ignore: CSV file text
  for (const p of res.flow.points) lines.push([p.label, p.cost.toFixed(2), p.cum.toFixed(2)].join(','));
  if (res.months?.length) {
    const ok = vs && !vs.refused, byM = new Map(ok ? vs.rows.map((r) => [r.month, r]) : []);
    const ex = (r) => (ok ? ',' + cm(r.ref) + ',' + cm(r.diff) : '');
    lines.push('', 'month,cost,cumulative,model lines,time lines' + (ok ? ',baseline,difference' : '')); // i18n-ignore: CSV file text
    for (const m of res.months) lines.push([m.month, m.cost.toFixed(2), m.cum.toFixed(2), m.model.toFixed(2), m.time.toFixed(2)].join(',') + ex(byM.get(m.month) || { ref: 0, diff: 0 }));
    if (ok) for (const r of vs.rows) if (!res.months.some((m) => m.month === r.month)) lines.push([r.month, '0.00', '', '0.00', '0.00'].join(',') + ex(r)); // a month only the baseline has
    if (res.unscheduled) lines.push(['not in any task', res.unscheduled.toFixed(2), res.grand.toFixed(2), res.unscheduled.toFixed(2), '0.00'].join(',') + (ok ? ex(vs.undated) : '')); // i18n-ignore: CSV file text
    lines.push(['total', res.grand.toFixed(2), res.grand.toFixed(2), (cents(res.grand) - cents(res.timeTotal || 0)) / 100, (res.timeTotal || 0)].map((x) => (typeof x === 'number' ? x.toFixed(2) : x)).join(',') + (ok ? ex(vs.total) : '')); // i18n-ignore: CSV file text
  }
  return lines.join('\r\n') + '\r\n';
}

/** The plain figure for the status bar: the priced total of the model, what the schedule holds and what it does not. */
export function costTotal(w, { rows = [], time = [], fixed = [], matched = [], keyBase = 0, geometry = true } = {}) {
  const items = readElements(w, { geometry });
  const r = calcCost5d(items, rows, matched, { keyBase, time, fixed });
  return { cost: r.grand, scheduled: r.scheduled, unscheduled: r.unscheduled, unpriced: r.unpriced.length, currency: DEFAULT_CURRENCY };
}

// ------------------------------------------------------------------------------------------------ saved versions, a reference line and Compare (MW.561)
// A version is a frozen result: names, dates and WHOLE CENTS, kept beside the cost settings (Pset property `Versions`). It is never worked out again from a model
// that has changed. Every difference is worked in cents. The reference line on the curve is called the "reference" in code (the chart's own zero line is the axis).
export const VERSION_FORMAT = 'cadcraft-cost-versions';
export const VERSION_LIMIT = Object.freeze({ count: 20, name: 80, lines: 5000, tasks: 2000, points: 5000, months: 600, time: 500 });
const vText = (x, n) => String(x ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const vInt = (x) => { const n = Number(x); return Number.isFinite(n) && Math.abs(n) <= 1e14 ? Math.round(n) : NaN; };
const vDay = (x) => { const n = Number(x); return Number.isInteger(n) && Math.abs(n) < 1e6 ? n : NaN; };
const vList = (x, max) => (Array.isArray(x) && x.length <= max ? x : null);
const vCheck = (o, keys) => keys.every((k) => Number.isFinite(o[k]));
/** Untrusted copy of one version → the clean version or null (any bad part refuses the whole version: a frozen result is never half kept). */
export function cleanVersion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id ?? '').trim().toLowerCase(), name = vText(raw.name, VERSION_LIMIT.name);
  if (!ID_RE.test(id) || !name) return null;
  const tasks = vList(raw.tasks, VERSION_LIMIT.tasks), points = vList(raw.points, VERSION_LIMIT.points), months = vList(raw.months, VERSION_LIMIT.months), lines = vList(raw.lines, VERSION_LIMIT.lines);
  const time = vList(raw.time ?? [], VERSION_LIMIT.time);
  if (!tasks || !points || !months || !lines || !time || !raw.totals || typeof raw.totals !== 'object') return null;
  const rows = [];
  for (const r of vList(raw.rows ?? [], LIMIT.rows) || []) { const c = cleanPriceRow(r); if (c.row) rows.push(c.row); }
  const out = { id, name, date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date)) ? String(raw.date) : '', currency: cleanCurrency(raw.currency), profile: PROFILES.includes(raw.profile) ? raw.profile : 'even', per: ['day', 'week', 'month'].includes(raw.per) ? raw.per : 'week', rows,
    time: time.map(cleanTimeLine).filter((c) => c.row).map((c) => c.row) };
  out.tasks = tasks.map((t) => ({ name: vText(t?.name, 200), start: vDay(t?.start), finish: vDay(t?.finish), cents: vInt(t?.cents) }));
  out.points = points.map((p) => ({ label: vText(p?.label, 12), from: vDay(p?.from), to: vDay(p?.to), cost: vInt(p?.cost), cum: vInt(p?.cum) }));
  out.months = months.map((m) => ({ month: vText(m?.month, 7), model: vInt(m?.model), time: vInt(m?.time), cost: vInt(m?.cost), cum: vInt(m?.cum) }));
  out.lines = lines.map((l) => ({ key: vText(l?.key, 120), name: vText(l?.name, 200), qty: Number.isFinite(Number(l?.qty)) ? Math.round(Number(l.qty) * 1e6) / 1e6 : 0, unit: vText(l?.unit, 12), cents: vInt(l?.cents), rate: vText(l?.rate, 80), ...(l?.time ? { time: true } : {}) }));
  const t = raw.totals;
  out.totals = { grand: vInt(t.grand), scheduled: vInt(t.scheduled), unscheduled: vInt(t.unscheduled), time: vInt(t.time) };
  if (out.tasks.some((x) => !x.name || !vCheck(x, ['start', 'finish', 'cents']) || x.finish < x.start) || out.points.some((p) => !vCheck(p, ['from', 'to', 'cost', 'cum']))
    || out.months.some((m) => !/^\d{4}-\d{2}$/.test(m.month) || !vCheck(m, ['model', 'time', 'cost', 'cum'])) || out.lines.some((l) => !l.key || !Number.isFinite(l.cents)) || !vCheck(out.totals, ['grand', 'scheduled', 'unscheduled', 'time'])) return null;
  out.points.sort((a, b) => a.from - b.from);
  return out;
}
/** Freeze a priced result (calcCost5d's) as a version: { version } or { errors: ['name'] }. `rows` are the price rows it was made from. */
export function makeVersion(res, { id, name, date = '', currency = '', profile = 'even', per = 'week', rows = [], time = [] } = {}) {
  const sig = new Map((rows || []).map((r) => [r.id, [r.mat, r.lab, r.waste].join('|')]));
  const seen = new Map(), key = (base) => { const n = (seen.get(base) || 0) + 1; seen.set(base, n); return n > 1 ? base + '#' + n : base; };
  const lines = [
    ...res.lines.map((l) => ({ key: key(String(l.guid || l.id) + '|' + l.price), name: l.name || String(l.id), qty: l.qty ?? 0, unit: l.unit || '', cents: cents(l.cost), rate: l.fixed ? 'fixed' : sig.get(l.price) ?? '' })),
    ...(res.timeLines || []).map((l) => ({ key: key('time:' + l.id), name: l.name, qty: l.duration || 0, unit: l.per, cents: l.cents, rate: l.rate + '/' + l.per, time: true }))];
  const v = cleanVersion({ id: id || 'v' + Math.abs(vHash(String(name) + date)).toString(36), name, date, currency, profile, per, rows, time,
    tasks: res.tasks.map((t) => ({ name: t.name, start: t.start, finish: t.finish, cents: t.cents })),
    points: res.flow.points.map((p) => ({ label: p.label, from: p.from, to: p.to, cost: cents(p.cost), cum: cents(p.cum) })),
    months: res.months.map((m) => ({ month: m.month, model: cents(m.model), time: cents(m.time), cost: cents(m.cost), cum: cents(m.cum) })), lines,
    totals: { grand: cents(res.grand), scheduled: cents(res.scheduled), unscheduled: cents(res.unscheduled), time: cents(res.timeTotal || 0) } });
  if (v) return { version: v };
  return { errors: [vText(name, 80) ? 'toobig' : 'name'] };
}
const vHash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
/** The kept text → { list, baseline } (garbage and versions over the limit dropped; a baseline that is not in the list is none). */
export function readVersions(text) {
  let j = null;
  try { j = JSON.parse(String(text)); } catch { j = null; }
  const list = [], seen = new Set();
  for (const r of Array.isArray(j?.list) ? j.list : []) { const v = cleanVersion(r); if (v && !seen.has(v.id) && list.length < VERSION_LIMIT.count) { seen.add(v.id); list.push(v); } }
  const b = String(j?.baseline ?? '');
  return { list, baseline: seen.has(b) ? b : '' };
}
export function versionsJson(list, baseline = '') {
  const clean = (list || []).map(cleanVersion);
  if (clean.some((v) => !v)) throw Object.assign(new Error('cost5d.err.version'), { key: 'cost5d.err.version' });
  if (clean.length > VERSION_LIMIT.count) throw Object.assign(new Error('cost5d.err.versions.limit'), { key: 'cost5d.err.versions.limit' });
  if (new Set(clean.map((v) => v.id)).size !== clean.length) throw Object.assign(new Error('cost5d.err.duplicate'), { key: 'cost5d.err.duplicate' });
  return JSON.stringify({ format: VERSION_FORMAT, version: 1, baseline: clean.some((v) => v.id === baseline) ? baseline : '', list: clean });
}
/** The version's running total on `day`: whole periods before it, the period it is in spread over its days, the last total after the end. */
export function versionCumAt(v, day) {
  let prev = 0;
  for (const p of v.points) {
    if (day < p.from) return prev;
    if (day <= p.to) return prev + Math.round((p.cum - prev) * (day - p.from + 1) / (p.to - p.from + 1));
    prev = p.cum;
  }
  return prev;
}
/** The reference line for the curve: one running total (money) per point, read at the point's last day; all 0 when the version has no points. */
export const referenceCurve = (points, v) => points.map((p) => money(versionCumAt(v, p.to)));
/** The month table beside a version: per month cost, reference and difference, in cents added up exactly; { refused: 'currency' } when the currencies differ. */
export function monthsVsVersion(res, v, shownIn = DEFAULT_CURRENCY) {
  if ((v.currency || DEFAULT_CURRENCY) !== (cleanCurrency(shownIn) || DEFAULT_CURRENCY)) return { refused: 'currency', from: v.currency || DEFAULT_CURRENCY, to: cleanCurrency(shownIn) || DEFAULT_CURRENCY };
  const now = new Map(res.months.map((m) => [m.month, cents(m.cost)])), was = new Map(v.months.map((m) => [m.month, m.cost]));
  const rows = [...new Set([...now.keys(), ...was.keys()])].sort().map((month) => { const c = now.get(month) || 0, b = was.get(month) || 0; return { month, cost: c, ref: b, diff: c - b }; });
  const u = cents(res.unscheduled), ub = v.totals.unscheduled, g = cents(res.grand);
  return { rows, undated: { cost: u, ref: ub, diff: u - ub }, total: { cost: g, ref: v.totals.grand, diff: g - v.totals.grand } };
}
/** What changed from version `a` to version `b` (a frozen result each; the present plan is frozen with makeVersion first). Cents; refused when the currencies differ. */
export function compareVersions(a, b) {
  if ((a.currency || DEFAULT_CURRENCY) !== (b.currency || DEFAULT_CURRENCY)) return { refused: 'currency', from: a.currency || DEFAULT_CURRENCY, to: b.currency || DEFAULT_CURRENCY };
  const la = new Map(a.lines.map((l) => [l.key, l])), lb = new Map(b.lines.map((l) => [l.key, l]));
  const added = [], removed = [], repriced = [], qty = [];
  for (const [k, l] of lb) if (!la.has(k)) added.push({ key: k, name: l.name, cents: l.cents, time: !!l.time });
  for (const [k, l] of la) {
    const n = lb.get(k);
    if (!n) { removed.push({ key: k, name: l.name, cents: l.cents, time: !!l.time }); continue; }
    if (l.rate !== n.rate) repriced.push({ key: k, name: l.name, from: l.cents, to: n.cents, rateFrom: l.rate, rateTo: n.rate, time: !!l.time });
    if (!l.time && Math.abs(l.qty - n.qty) > 1e-6) qty.push({ key: k, name: l.name, unit: l.unit, from: l.qty, to: n.qty, centsFrom: l.cents, centsTo: n.cents });
  }
  const ta = new Map(a.tasks.map((t) => [t.name, t])), tb = new Map(b.tasks.map((t) => [t.name, t]));
  const moved = [], tasksAdded = [], tasksRemoved = [];
  for (const [n, t] of tb) { const o = ta.get(n); if (!o) tasksAdded.push({ name: n, start: t.start, finish: t.finish }); else if (o.start !== t.start || o.finish !== t.finish) moved.push({ name: n, startFrom: o.start, startTo: t.start, finishFrom: o.finish, finishTo: t.finish }); }
  for (const [n, t] of ta) if (!tb.has(n)) tasksRemoved.push({ name: n, start: t.start, finish: t.finish });
  const ma = new Map(a.months.map((m) => [m.month, m.cost])), mb = new Map(b.months.map((m) => [m.month, m.cost]));
  const months = [...new Set([...ma.keys(), ...mb.keys()])].sort().map((month) => { const x = ma.get(month) || 0, y = mb.get(month) || 0; return { month, from: x, to: y, diff: y - x }; });
  const u = { from: a.totals.unscheduled, to: b.totals.unscheduled, diff: b.totals.unscheduled - a.totals.unscheduled };
  return { added, removed, repriced, qty, moved, tasksAdded, tasksRemoved, months, undated: u, total: { from: a.totals.grand, to: b.totals.grand, diff: b.totals.grand - a.totals.grand }, same: !(added.length || removed.length || repriced.length || qty.length || moved.length || tasksAdded.length || tasksRemoved.length) && a.totals.grand === b.totals.grand };
}
/** Compare as CSV: one row per change (kind, name, from, to), then the months side by side. Names are guarded like every CSV cell. */
export function compareCsv(c, { from = '', to = '' } = {}) {
  const out = [['compare', cell(from), cell(to)].join(','), 'change,name,from,to,difference']; // i18n-ignore: CSV file text
  for (const l of c.added) out.push(['added', cell(l.name), '', cm(l.cents), cm(l.cents)].join(','));
  for (const l of c.removed) out.push(['removed', cell(l.name), cm(l.cents), '', cm(-l.cents)].join(','));
  for (const l of c.repriced) out.push(['repriced', cell(l.name), cm(l.from), cm(l.to), cm(l.to - l.from)].join(','));
  for (const l of c.qty) out.push(['quantity', cell(l.name), l.from, l.to, cm(l.centsTo - l.centsFrom)].join(','));
  for (const t of c.moved) out.push(['task moved', cell(t.name), dayText(t.startFrom) + ' – ' + dayText(t.finishFrom), dayText(t.startTo) + ' – ' + dayText(t.finishTo), ''].join(','));   // i18n-ignore: CSV file text
  for (const t of c.tasksAdded) out.push(['task added', cell(t.name), '', dayText(t.start) + ' – ' + dayText(t.finish), ''].join(','));   // i18n-ignore: CSV file text
  for (const t of c.tasksRemoved) out.push(['task removed', cell(t.name), dayText(t.start) + ' – ' + dayText(t.finish), '', ''].join(','));   // i18n-ignore: CSV file text
  out.push('', 'month,from,to,difference');
  for (const m of c.months) out.push([m.month, cm(m.from), cm(m.to), cm(m.diff)].join(','));
  out.push(['not in any task', cm(c.undated.from), cm(c.undated.to), cm(c.undated.diff)].join(','), ['total', cm(c.total.from), cm(c.total.to), cm(c.total.diff)].join(',')); // i18n-ignore: CSV file text
  return out.join('\r\n') + '\r\n';
}

// ------------------------------------------------------------------------------------------------ kept in the file (IfcProject, CadCraft_Cost5D)
export const PSET = 'CadCraft_Cost5D';
const project = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0]; } catch { return undefined; } };
export function readCostSettings(w) {
  const proj = project(w);
  let p = {};
  if (proj) { try { p = w.readPset(proj, PSET) || {}; } catch { p = {}; } }
  let rows = [];
  if (p.Table) { const r = readPriceJson(String(p.Table)); rows = r.rows; }
  const currency = cleanCurrency(p.Currency);   // EG.17: optional; a file without one is shown in DEFAULT_CURRENCY and says so
  let time = [];
  if (p.TimeLines) { try { time = cleanTimeLines(JSON.parse(String(p.TimeLines))); } catch { time = []; } }
  const vs = p.Versions ? readVersions(p.Versions) : { list: [], baseline: '' };   // MW.561: a file without them (or an older build, which ignores the property) has none
  return { rows, time, versions: vs.list, baseline: vs.baseline, hasTime: p.TimeLines !== undefined && p.TimeLines !== null, profile: PROFILES.includes(p.Profile) ? p.Profile : 'even', currency, currencyDefaulted: !currency, shownIn: currency || DEFAULT_CURRENCY };
}
export function setCostSettings({ rows, profile, currency, time, versions, baseline }) {
  const cleanT = time === undefined ? undefined : time.map((r) => { const c = cleanTimeLine(r); if (!c.row) throw Object.assign(new Error('cost5d.err.time.' + c.errors[0]), { key: 'cost5d.err.time.' + c.errors[0] }); return c.row; });
  if (cleanT && new Set(cleanT.map((r) => r.id)).size !== cleanT.length) throw Object.assign(new Error('cost5d.err.duplicate'), { key: 'cost5d.err.duplicate' });
  if (currency !== undefined && currency !== '' && !cleanCurrency(currency)) throw Object.assign(new Error('cost5d.err.currency'), { key: 'cost5d.err.currency' });
  const clean = rows === undefined ? undefined : rows.map((r) => { const c = cleanPriceRow(r); if (!c.row) throw Object.assign(new Error('cost5d.err.row.' + c.errors[0]), { key: 'cost5d.err.row.' + c.errors[0] }); return c.row; });
  if (clean && new Set(clean.map((r) => r.id)).size !== clean.length) throw Object.assign(new Error('cost5d.err.duplicate'), { key: 'cost5d.err.duplicate' });
  if (profile !== undefined && !PROFILES.includes(profile)) throw Object.assign(new Error('cost5d.err.profile'), { key: 'cost5d.err.profile' });
  return op((w) => {
    const proj = project(w);
    if (!proj) throw Object.assign(new Error('cost5d.err.noproject'), { key: 'cost5d.err.noproject' });
    const out = [];
    if (clean) out.push(['Table', 'IFCTEXT', JSON.stringify({ format: FORMAT, version: 1, rows: clean })]);
    if (cleanT) out.push(['TimeLines', 'IFCTEXT', JSON.stringify(cleanT)]);
    if (versions) out.push(['Versions', 'IFCTEXT', versionsJson(versions, baseline)]);
    if (profile) out.push(['Profile', 'IFCLABEL', profile]);
    if (currency !== undefined && cleanCurrency(currency)) out.push(['Currency', 'IFCLABEL', cleanCurrency(currency)]);
    w.upsertPset(proj, PSET, out);
    return { id: proj, ids: [proj] };
  });
}

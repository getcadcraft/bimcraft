/* SPDX-License-Identifier: Apache-2.0 */
/**
 * appraisal.js (0.14 MW.132): a development appraisal from the person's own figures. No DOM:
 * node bin/test-bimcraft.mjs --appraisal. Areas in m², money in whatever currency the person types in (a text, nothing converts it).
 * NO rate, price or percentage is shipped or suggested, and nothing here writes to the model.
 *
 * The rules, as the panel and the printed page state them:
 *   build cost per use   = build_per_m2 × gross area
 *   value per use        = sale_per_m2 × net area; with no sale figure, rent_per_m2_year × net area ÷ (yield_pct / 100)
 *   fees, other, contingency = their percentage of the build cost of all priced uses
 *   finance              = (land + half of (build + fees + other + contingency)) × finance_pct / 100 × months / 12
 *   cost                 = land + build + fees + other + contingency + finance
 *   profit               = value − cost
 *   break-even land      = (value − C × (1 + r / 2)) ÷ (1 + r), C = build + fees + other + contingency, r = finance_pct / 100 × months / 12
 * A use with no build rate, or no way to a value (no sale figure and no rent with a yield above 0), is MISSING: it is named and left
 * out of every total, cost and value alike. A typed 0 is a figure. An empty percentage or period counts as nothing and is named
 * (notTyped). With no land price there is no finance, cost or profit; the break-even land price is still worked out.
 * Everything is plain 64-bit arithmetic with no rounding on the way; only the display rounds.
 *
 *   appraise({ areas: [{ use, gross_m2, net_m2 }], rates: { [use]: { build_per_m2, sale_per_m2, rent_per_m2_year, yield_pct } },
 *              land, fees_pct, other_pct, contingency_pct, finance_pct, months })
 *   parseFigure(text) → number | null (empty) | undefined (not a figure)
 *   optionAreas(option, { share_pct, split, rooms, uses, fallback }) · modelAreas({ areas, rooms }, { share_pct, fallback })
 *   readModelAreas(w) · ratesToCsv(rates) · ratesFromCsv(text) · reportRows(cols, words) · reportCsv(rows)
 */
import { readAreas, targetsOf } from './room-bounds.js';

export const RATE_FIELDS = ['build_per_m2', 'sale_per_m2', 'rent_per_m2_year', 'yield_pct'];
export const DEAL_FIELDS = ['land', 'fees_pct', 'other_pct', 'contingency_pct', 'finance_pct', 'months'];
export const CSV_HEAD = ['use', ...RATE_FIELDS];
const LIMIT = { uses: 200, name: 60, figure: 1e15 };

export const cleanUse = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMIT.name);
export const useKey = (s) => cleanUse(s).toLowerCase();
const figure = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= LIMIT.figure ? v : null);

/** What a person typed: "500000", "500 000", "500,000", "2,5" (a decimal comma), "" (nothing). */
export function parseFigure(text) {
  let s = String(text ?? '').replace(/[\s  ']/g, '');
  if (s === '') return null;
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d*,\d*$/.test(s)) s = s.replace(',', '.');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return undefined;
  const n = Number(s);
  return n <= LIMIT.figure ? n : undefined;
}

/** Areas of one use added together; zero-area and unnamed rows are kept (a use with no area is still a use). */
export function mergeAreas(areas) {
  const m = new Map();
  for (const a of areas || []) {
    const use = cleanUse(a.use);
    const k = useKey(use);
    const g = Number(a.gross_m2) > 0 ? Number(a.gross_m2) : 0, n = Number(a.net_m2) > 0 ? Number(a.net_m2) : 0;
    const e = m.get(k);
    if (e) { e.gross_m2 += g; e.net_m2 += n; e.derived = e.derived || !!a.derived; }
    else m.set(k, { use, gross_m2: g, net_m2: n, ...(a.derived ? { derived: true } : {}) });
  }
  return [...m.values()];
}

export function appraise({ areas = [], rates = {}, land = null, fees_pct = null, other_pct = null, contingency_pct = null, finance_pct = null, months = null } = {}) {
  const byKey = new Map(Object.entries(rates || {}).map(([k, v]) => [useKey(k), v || {}]));
  const lines = [], missing = [], lacks = {};
  for (const a of mergeAreas(areas)) {
    const r = byKey.get(useKey(a.use)) || {};
    const build = figure(r.build_per_m2), sale = figure(r.sale_per_m2), rent = figure(r.rent_per_m2_year), y = figure(r.yield_pct);
    const need = [];
    if (build === null) need.push('build');
    if (sale === null && rent === null) need.push('value');
    else if (sale === null && !(y > 0)) need.push('yield');
    const basis = sale !== null ? 'sale' : rent !== null && y > 0 ? 'rent' : null;
    const value = basis === 'sale' ? sale * a.net_m2 : basis === 'rent' ? (rent * a.net_m2) / (y / 100) : null;
    const line = { ...a, efficiency: a.gross_m2 > 0 ? a.net_m2 / a.gross_m2 : null, basis, priced: !need.length, build: need.length ? null : build * a.gross_m2, value: need.length ? null : value };
    if (need.length) { missing.push(a.use); lacks[a.use] = need; }
    lines.push(line);
  }
  const priced = lines.filter((l) => l.priced);
  const any = priced.length > 0;
  const sum = (k) => priced.reduce((s, l) => s + l[k], 0);
  const pct = { fees_pct: figure(fees_pct), other_pct: figure(other_pct), contingency_pct: figure(contingency_pct), finance_pct: figure(finance_pct), months: figure(months) };
  const notTyped = Object.keys(pct).filter((k) => pct[k] === null);
  const L = figure(land);
  const build = any ? sum('build') : null, value = any ? sum('value') : null;
  const share = (p) => (any ? (build * (p ?? 0)) / 100 : null);
  const fees = share(pct.fees_pct), other = share(pct.other_pct), contingency = share(pct.contingency_pct);
  const C = any ? build + fees + other + contingency : null;
  const rate = ((pct.finance_pct ?? 0) / 100) * ((pct.months ?? 0) / 12);
  const full = any && L !== null;
  const finance = full ? (L + C / 2) * rate : null;
  const cost = full ? L + C + finance : null;
  const profit = full ? value - cost : null;
  const breakeven_land = any ? (value - C * (1 + rate / 2)) / (1 + rate) : null;
  return {
    lines, missing, lacks, notTyped, build, fees, other, contingency, finance, land: L, cost, value, profit,
    profit_on_cost_pct: full && cost > 0 ? (profit / cost) * 100 : null, breakeven_land,
    gross_m2: lines.reduce((s, l) => s + l.gross_m2, 0), net_m2: lines.reduce((s, l) => s + l.net_m2, 0),
  };
}

// ---- areas ----
const shareOf = (pct) => (pct > 0 && pct <= 100 ? pct / 100 : null);

/**
 * A kept massing option: its gross floor area, net = gross × the net share. It carries one use (its own, else `fallback`). With
 * `split`, the area is shared out in the proportions of the room program's areas by the use the person gave each room; rooms with
 * no use stay under the option's own use.
 */
export function optionAreas(option, { share_pct = null, split = false, rooms = [], uses = {}, fallback = 'Building' } = {}) {
  const gross = Number(option?.gross_m2) > 0 ? Number(option.gross_m2) : 0;
  const k = shareOf(share_pct) ?? 0;
  const own = cleanUse(option?.use) || fallback;
  const total = split ? rooms.reduce((s, r) => s + (r.area_m2 > 0 ? r.area_m2 * (r.count || 1) : 0), 0) : 0;
  if (!(total > 0)) return [{ use: own, gross_m2: gross, net_m2: gross * k }];
  const given = new Map(Object.entries(uses || {}).map(([n, u]) => [useKey(n), cleanUse(u)]));
  const parts = rooms.filter((r) => r.area_m2 > 0).map((r) => {
    const g = (gross * r.area_m2 * (r.count || 1)) / total;
    return { use: given.get(useKey(r.name)) || own, gross_m2: g, net_m2: g * k };
  });
  return mergeAreas(parts);
}

/**
 * The open model by use. Drawn areas first: Gross building areas give the gross of their type (or name), Rentable areas the net;
 * where one of the two is not drawn for a use it is worked out with the net share and marked derived. With no drawn areas, the
 * rooms by name give the net, and the gross is net ÷ share.
 */
export function modelAreas({ areas = [], rooms = [] } = {}, { share_pct = null, fallback = 'Building' } = {}) {
  const k = shareOf(share_pct);
  const drawn = areas.filter((a) => a.area > 0);
  if (drawn.length) {
    const m = new Map();
    for (const a of drawn) {
      const use = cleanUse(a.type) || cleanUse(a.name) || fallback;
      const e = m.get(useKey(use)) || { use, g: 0, n: 0 };
      if (a.scheme === 'rentable') e.n += a.area / 1e6; else e.g += a.area / 1e6;
      m.set(useKey(use), e);
    }
    return { from: 'areas', rows: [...m.values()].map((e) => ({
      use: e.use, gross_m2: e.g > 0 ? e.g : k ? e.n / k : 0, net_m2: e.n > 0 ? e.n : k ? e.g * k : 0, ...(e.g > 0 && e.n > 0 ? {} : { derived: true }),
    })) };
  }
  const list = rooms.filter((r) => r.area > 0).map((r) => ({ use: cleanUse(r.name) || fallback, net_m2: r.area / 1e6, gross_m2: k ? r.area / 1e6 / k : 0, derived: true }));
  return { from: list.length ? 'rooms' : 'none', rows: mergeAreas(list) };
}

/** What modelAreas takes, read from a ModelWriter (areas in mm²). Massing floor spaces are an option's, not the model's rooms. */
export function readModelAreas(w) {
  const areas = readAreas(w);
  const rooms = [...targetsOf(w, areas).values()].filter((x) => x.kind === 'room' && !(x.imported && w.readPset(x.id, 'CadCraft_MassFloor')));
  return { areas, rooms };
}

// ---- CSV ----
const quote = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s;   // a spreadsheet must not run a typed name
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const reportCsv = (rows) => '﻿' + rows.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n';

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const s = String(text ?? '').replace(/^﻿/, '');
  const first = s.split(/\r?\n/, 1)[0];
  const sep = !first.includes(',') && first.includes(';') ? ';' : ',';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** rates: { [use]: { build_per_m2: number | null, … } }. Uses with no figure at all are left out. */
export function ratesToCsv(rates) {
  const rows = [CSV_HEAD];
  for (const [use, r] of Object.entries(rates || {})) if (RATE_FIELDS.some((f) => figure(r?.[f]) !== null)) rows.push([use, ...RATE_FIELDS.map((f) => (figure(r[f]) === null ? '' : String(r[f])))]);
  return reportCsv(rows);
}
/** → { rates, bad (cells that are not a figure; left empty) } or null when the file has no "use" heading with a rate column. */
export function ratesFromCsv(text) {
  const rows = parseCsv(text);
  const head = (rows[0] || []).map((h) => h.trim().toLowerCase());
  const at = Object.fromEntries(CSV_HEAD.map((h) => [h, head.indexOf(h)]));
  if (at.use < 0 || !RATE_FIELDS.some((f) => at[f] >= 0)) return null;
  const rates = {};
  let bad = 0;
  for (const row of rows.slice(1, LIMIT.uses + 1)) {
    const use = cleanUse(String(row[at.use] ?? '').replace(/^'(?=[=+\-@])/, ''));
    if (!use || use === '__proto__') continue;
    const r = {};
    for (const f of RATE_FIELDS) {
      const v = at[f] < 0 ? null : parseFigure(row[at[f]]);
      if (v === undefined) bad++;
      r[f] = v ?? null;
    }
    rates[use] = r;
  }
  return { rates, bad };
}

// ---- the report (print and CSV: the same rows) ----
/**
 * cols: [{ name, result (appraise), deal, rates, share_pct, source }] (one, or two when comparing).
 * words: { t(key, vars), money(n), area(m2), pct(n) }. → [[cell…]…], a [] row between blocks.
 */
export function reportRows(cols, { t, money, area, pct, currency = '' }) {
  const out = [[t('appr.title')], [t('appr.sentence')], []];
  const pair = (label, f) => [label, ...cols.map(f)];
  const typed = (v) => (v === null || v === undefined ? t('appr.nottyped') : String(v));
  out.push(pair(t('appr.report.source'), (c) => c.name));
  out.push(pair(t('appr.share'), (c) => typed(c.share_pct)));
  out.push([t('appr.currency'), currency || t('appr.nottyped')], []);
  out.push([t('appr.report.inputs')]);
  for (const f of DEAL_FIELDS) out.push(pair(t('appr.deal.' + f), (c) => typed(c.deal[f])));
  const uses = new Map();
  for (const c of cols) for (const l of c.result.lines) if (!uses.has(useKey(l.use))) uses.set(useKey(l.use), l.use);
  out.push([], [t('appr.col.use'), ...RATE_FIELDS.map((f) => t('appr.rate.' + f))]);
  const rates = new Map(Object.entries(cols[0]?.rates || {}).map(([k, v]) => [useKey(k), v]));
  for (const [k, use] of uses) out.push([use, ...RATE_FIELDS.map((f) => typed(rates.get(k)?.[f]))]);
  for (const c of cols) {
    out.push([], [t('appr.report.areas', { name: c.name })], [t('appr.col.use'), t('appr.col.gross'), t('appr.col.net'), t('appr.col.eff'), t('appr.col.build'), t('appr.col.value'), t('appr.col.basis')]);
    for (const l of c.result.lines) out.push([l.use, area(l.gross_m2), area(l.net_m2), l.efficiency === null ? '–' : pct(l.efficiency * 100), money(l.build), money(l.value), l.priced ? t('appr.basis.' + l.basis) : t('appr.leftout')]);
  }
  out.push([], [t('appr.report.result'), ...cols.map((c) => c.name)]);
  for (const k of RESULT_LINES) out.push(pair(t('appr.line.' + k), (c) => (k === 'profit_on_cost_pct' ? (c.result[k] === null ? '–' : pct(c.result[k])) : money(c.result[k]))));
  for (const c of cols) if (c.result.missing.length) out.push([t('appr.missing', { name: c.name, uses: c.result.missing.join(', ') })]);
  out.push([], ...['build', 'value', 'share', 'finance', 'breakeven'].map((k) => [t('appr.rule.' + k)]), [], [t('appr.sentence')]);
  return out;
}
export const RESULT_LINES = ['build', 'fees', 'other', 'contingency', 'land', 'finance', 'cost', 'value', 'profit', 'profit_on_cost_pct', 'breakeven_land'];

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-cost.js — what a family's placed elements add up to: the count, the quantities and the cost from the person's price list (MW.1004).
 * DOM-free (tools/bimcraft-test/family-cost-test.mjs). The join is by element: carbon-calc.js reads each element's quantities once, cost5d.js
 * priceItems prices them exactly as the cost pane does, and the lines are added up per size and per family. Doors and windows are hosted in walls,
 * so the elements come from readFamilies (every size's occurrences), not from readFamilyElements (free-standing ones only).
 *
 *   familyElements(families) → [{ id, guid?, family, sizeKey }]      from readFamilies(w)
 *   familyTotals(famElements, lines, { items, currency, priced }) →
 *       { byFamily: { [key]: T & { sizes: { [sizeKey]: T } } }, byElement: Map(id → E), currency, priced }
 *       T = { count, priced, unpriced, partial, cost (money | null), qty: { [unit]: number }, unpricedIds: [id] }
 *       E = { priced, partial, cents, qty }
 *       `items` are readElements' (needed for the unpriced-in-part mark and for the raw quantities with no price list).
 *       priced:false (no price list): cost null, qty = the raw quantities (m, m2, m3).
 *   quantitiesShown(qty, units) → [{ kind, value, mark, text }]   qty merged by kind (m2 and sf are both area) in the project's units:
 *       area, volume, length, mass, then the count of per-item prices
 *   familyTotalsOf(w, { families, rows, currency, alive, sliceMs }) → Promise<totals | null>   (null: `alive()` said stop)
 */
import { priceItems, readCostSettings, UNITS } from './cost5d.js';
import { isMetric } from './model-units.js';
import { readElementsAsync } from './carbon-calc.js';
import { readFamilies } from './family-ops.js';

export const sizeKeyOf = (z) => z.guid || 'legacy:' + z.name;

export function familyElements(families) {
  const out = [];
  for (const f of families) for (const z of f.sizes) for (const id of z.elements) out.push({ id, family: f.key, sizeKey: sizeKeyOf(z) });
  return out;
}

// Area, length and count are not split between an element's material parts (volume and mass are): two parts priced by area are the same area once.
const SHARED = new Set(['m2', 'sf', 'm', 'lf', 'item']);
const RAW = [['area', 'm2'], ['volume', 'm3'], ['length', 'm']];

/** One element's figures from its priced lines and its item. */
function figures(lines, item, priced) {
  const e = { priced: false, partial: false, cents: 0, qty: {} };
  const recipe = item?.recipe;   // MW.1178: priced by the size's recipe; its quantities shown stay the element's own, not the recipe lines'
  if (priced) {
    for (const l of lines) {
      if (recipe) { e.cents += Math.round(l.cost * 100); continue; }
      e.cents += Math.round(l.cost * 100);
      e.qty[l.unit] = SHARED.has(l.unit) ? Math.max(e.qty[l.unit] || 0, l.qty) : (e.qty[l.unit] || 0) + l.qty;
    }
    e.priced = lines.length > 0;
    e.partial = e.priced && !!item && (recipe ? lines.reduce((n, l) => n + l.n, 0) < recipe.lines.length : lines.length < (item.parts || []).length);
  }
  if (!priced || recipe) {
    for (const [measure, unit] of RAW) {
      const vals = (item?.parts || []).map((p) => p[measure]).filter(Number.isFinite);
      if (vals.length) e.qty[unit] = measure === 'volume' ? vals.reduce((a, b) => a + b, 0) : vals[0];
    }
  }
  return e;
}

const blank = () => ({ count: 0, priced: 0, unpriced: 0, partial: 0, cents: 0, qty: {}, unpricedIds: [] });
function add(t, id, e, priced) {
  t.count++;
  if (priced) {
    if (e.priced) t.priced++; else { t.unpriced++; t.unpricedIds.push(id); }
    if (e.partial) t.partial++;
    t.cents += e.cents;
  }
  for (const [u, q] of Object.entries(e.qty)) t.qty[u] = (t.qty[u] || 0) + q;
}
const done = (t, priced) => { const { cents, ...rest } = t; return { ...rest, cost: priced ? cents / 100 : null }; };

export function familyTotals(famElements, lines = [], { items = [], currency = '', priced = true } = {}) {
  const idOfGuid = new Map(items.map((i) => [i.guid, i.id])), itemById = new Map(items.map((i) => [i.id, i]));
  const byId = new Map();
  for (const l of lines) {
    const id = idOfGuid.get(l.guid) ?? l.id;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(l);
  }
  const fams = new Map(), byElement = new Map();
  for (const el of famElements) {
    const id = el.id ?? idOfGuid.get(el.guid);
    if (byElement.has(id)) continue;
    const e = figures(byId.get(id) || [], itemById.get(id), priced);
    byElement.set(id, e);
    const key = el.sizeKey ?? el.sizeGuid ?? '';
    let f = fams.get(el.family);
    if (!f) fams.set(el.family, f = { all: blank(), sizes: new Map() });
    if (!f.sizes.has(key)) f.sizes.set(key, blank());
    add(f.all, id, e, priced); add(f.sizes.get(key), id, e, priced);
  }
  const byFamily = {};
  for (const [k, f] of fams) byFamily[k] = { ...done(f.all, priced), sizes: Object.fromEntries([...f.sizes].map(([s, t]) => [s, done(t, priced)])) };
  return { byFamily, byElement, currency, priced };
}

const SHOWN = {   // kind → [metric: mark, divisor of the SI value, decimals], [feet and inches]
  area: [['m²', 1, 2], ['ft²', 0.09290304, 1]], volume: [['m³', 1, 2], ['ft³', 0.028316846592, 1]], length: [['m', 1, 2], ['ft', 0.3048, 2]],   // i18n-ignore: unit symbols
  mass: [['kg', 1, 0], ['lb', 0.45359237, 0]], count: [['', 1, 0], ['', 1, 0]],   // i18n-ignore: unit symbols
};
export function quantitiesShown(qty, units = 'ftin') {
  const si = {};
  for (const [u, q] of Object.entries(qty || {})) { const [kind, k] = UNITS[u] || []; if (kind && Number.isFinite(q)) si[kind] = (si[kind] || 0) + q * k; }
  return Object.keys(SHOWN).filter((kind) => si[kind] !== undefined).map((kind) => {
    const [mark, f, digits] = SHOWN[kind][isMetric(units) ? 0 : 1];
    const value = Number((si[kind] / f).toFixed(digits));
    return { kind, value, mark, text: value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (mark ? ' ' + mark : '') };
  });
}

/** The open model's families priced: one read of the family elements' quantities, one pricing, shared by every family. */
export async function familyTotalsOf(w, { families = readFamilies(w), rows = null, currency = '', alive = () => true, sliceMs = 12 } = {}) {
  const set = readCostSettings(w);
  const list = rows || set.rows;
  const els = familyElements(families);
  const items = await readElementsAsync(w, { only: new Set(els.map((e) => e.id)), alive, sliceMs });
  if (!items) return null;
  const lines = list.length ? priceItems(items, list).lines : [];
  return familyTotals(els, lines, { items, currency: currency || set.shownIn, priced: list.length > 0 });
}

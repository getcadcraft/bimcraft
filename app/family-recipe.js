/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: problems are codes; the dialog words them from its language file. */
/**
 * family-recipe.js — the cost recipe of one family size (MW.1178): the price list rows one placed element of that size takes.
 * DOM-free and imports nothing, so cost5d.js, price-list.js and carbon-calc.js can all use it (tools/bimcraft-test/family-cost-test.mjs).
 *
 *   recipe = { format: 'cadcraft-family-recipe', lines: [{ row: { article, text }, amount, per: 'each' | 'quantity' }] }
 *     each: the amount is for one placed element. quantity: the amount is a factor on the element's own quantity in the unit of the price row
 *     (length, area, volume or weight as the cost pane measures it).
 *   fold(text)                        lower case, accents off, anything but letters and digits is a space (price-list.js re-exports it)
 *   cleanRecipe(raw) → { recipe | null, errors: [code] }   codes: recipe, many, row, amount, per; a recipe with no lines is null with no error
 *   readRecipe(w, typeId) → recipe | null      from the size's own property set RECIPE_PSET (properties Recipe, Format)
 *   findRow(rows, ref) → price row | null      by the article number (the row's id), else by the text, both folded
 *   recipeStatus(recipe, rows) → { status: 'none' | 'complete' | 'incomplete' | 'nolist', missing: [label] }
 *   priceElement(item, rows, units) → { lines: [{ row, qty, mat, lab, n }], misses: [{ label, why, need }] }
 *     `item` carries item.recipe and item.parts (carbon-calc.js readElements); `units` is cost5d.js UNITS. mat and lab are integer cents,
 *     rounded per recipe line as priceItems rounds a part; lines on the same price row are one line (n = how many recipe lines it holds).
 */
export const RECIPE_PSET = 'CadCraft_CostRecipe';
export const RECIPE_FORMAT = 'cadcraft-family-recipe';
export const RECIPE_LIMIT = Object.freeze({ lines: 40, article: 80, text: 200, amount: 1e9, json: 40000 });
export const PER = Object.freeze(['each', 'quantity']);

export const fold = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const tidy = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function cleanRecipe(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.lines)) return { recipe: null, errors: ['recipe'] };
  if (raw.lines.length > RECIPE_LIMIT.lines) return { recipe: null, errors: ['many'] };
  const lines = [], errors = [];
  for (const l of raw.lines) {
    const article = tidy(l?.row?.article, RECIPE_LIMIT.article), text = tidy(l?.row?.text, RECIPE_LIMIT.text);
    if (!fold(article) && !fold(text)) { errors.push('row'); continue; }
    const given = l?.amount, amount = typeof given === 'number' ? given : String(given ?? '').trim() === '' ? NaN : Number(String(given).trim().replace(',', '.'));
    if (!(amount >= 0 && amount <= RECIPE_LIMIT.amount)) { errors.push('amount'); continue; }
    if (!PER.includes(l?.per)) { errors.push('per'); continue; }
    lines.push({ row: { article, text }, amount, per: l.per });
  }
  if (errors.length || !lines.length) return { recipe: null, errors };
  return { recipe: { format: RECIPE_FORMAT, lines }, errors };
}

export function readRecipe(w, typeId) {
  if (!typeId) return null;
  const get = (id) => w.api.GetLine(w.mid, id, false);
  let type = null;
  try { type = get(typeId); } catch (e) { return null; }
  for (const h of type?.HasPropertySets || []) {
    const ps = get(h.value);
    if (ps?.Name?.value !== RECIPE_PSET) continue;
    for (const p of ps.HasProperties || []) {
      const prop = get(p.value), src = prop?.NominalValue?.value;
      if (prop?.Name?.value !== 'Recipe' || typeof src !== 'string' || src.length > RECIPE_LIMIT.json) continue;
      try { const j = JSON.parse(src); return j?.format === RECIPE_FORMAT ? cleanRecipe(j).recipe : null; } catch (e) { return null; }
    }
  }
  return null;
}

export function findRow(rows, ref) {
  const article = fold(ref?.article), text = fold(ref?.text);
  let row = article ? rows.find((r) => fold(r.id) === article) : null;
  if (!row && text) row = rows.find((r) => fold(r.name || r.match?.[0]) === text) || null;
  return row || null;
}
export const lineLabel = (l) => l.row.text || l.row.article;

export function recipeStatus(recipe, rows) {
  if (!recipe?.lines?.length) return { status: 'none', missing: [] };
  if (!rows?.length) return { status: 'nolist', missing: [] };
  const missing = recipe.lines.filter((l) => !findRow(rows, l.row)).map(lineLabel);
  return { status: missing.length ? 'incomplete' : 'complete', missing };
}

/** The element's own quantity in the unit of a price row: volume and mass are split over its material parts and add up; area and length are shared by them. */
function quantityOf(item, row, units) {
  const [kind, k] = units[row.unit], parts = item.parts || [];
  const sum = (of) => (parts.length ? parts.reduce((s, p) => s + of(p), 0) : NaN);
  let q;
  if (kind === 'mass') q = sum((p) => (Number.isFinite(p.mass) ? p.mass : Number.isFinite(p.volume) ? p.volume * row.density : NaN));
  else if (kind === 'count') q = 1;
  else if (kind === 'volume') q = sum((p) => (Number.isFinite(p.volume) ? p.volume : NaN));
  else q = parts[0]?.[kind];
  return { qty: Number.isFinite(q) ? q / k : NaN, kind };
}

export function priceElement(item, rows, units) {
  const byRow = new Map(), misses = [];
  for (const l of item.recipe.lines) {
    const row = findRow(rows, l.row);
    if (!row) { misses.push({ label: lineLabel(l), why: 'noprice' }); continue; }
    let qty = l.amount;
    if (l.per === 'quantity') {
      const q = quantityOf(item, row, units);
      if (!(q.qty >= 0)) { misses.push({ label: lineLabel(l), why: 'noqty', need: q.kind }); continue; }
      qty = l.amount * q.qty;
    }
    let out = byRow.get(row.id);
    if (!out) byRow.set(row.id, out = { row, qty: 0, mat: 0, lab: 0, n: 0 });
    out.qty += qty;
    out.mat += Math.round(qty * (1 + row.waste) * row.mat * 100);
    out.lab += Math.round(qty * row.lab * 100);
    out.n++;
  }
  return { lines: [...byRow.values()], misses };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-categories.js — DC.123 (0.12 comparison build, lane bim): the built-in category list of BimCraft families. No DOM.
 *
 * The list is DATA: family-categories.json (one file, made from the IFC classes the app writes today), mirrored for the browser as
 * family-categories-data.js by tools/bimcraft-test/famcat-sync.mjs. To add a category (the community list, when it arrives) add a row to
 * the JSON, add its word `famcat.<key>` to lang/en.json (tools/ors/add-keys.mjs), run the sync script. Nothing else changes.
 *
 * A category: { key, name (text key), ifc: { class, predefined }, kind (the older family kind: door | window | furniture | fixture | generic),
 *   hosting (wall | face | level | vertical | free: the default way a family of it is hosted), prefer? ('ceiling': face hosting looks for the
 *   ceiling first), height? (mm: the mounting height of a vertical one), plan (cut | hidden), section (true | false), library (the Library
 *   upload category key, libitem.js CATEGORIES, that fits) }.
 *
 *   CATEGORIES · CATEGORY_KEYS · GENERIC ('generic')
 *   categoryOf(key) → the category, else Generic's        isCategory(key)
 *   categoryKeyOf(fam) → the key a recipe has, else one found from its kind, else 'generic'   (old families without one read as Generic)
 *   categoryFor(fam) → the category object of a recipe
 *   applyCategory(recipe, key) → the recipe with `category`, `kind` and `ifc` set from the category (doors and windows keep their wall host)
 *   categoryClasses() → every IFC class the list names
 *   groupByCategory(list, keyOf) → [{ category, items }] in the list's order of categories, empty ones left out
 *   hostingOf(fam) → 'wall' | 'face' | 'level' | 'vertical' | 'free'     (the recipe's own `hosting`, else its category's)
 *   familyScheduleRows(elements, familyOf) → [{ category, key, family, size, count }] the placed elements counted per category, family, size
 *   filterByCategory(list, keyOf, keys) → the items whose category is in `keys` (empty keys = all)
 */
import DATA from './family-categories-data.js';

export const CATEGORIES = DATA.categories.map((c) => Object.freeze({ ...c, ifc: Object.freeze({ ...c.ifc }) }));
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
export const GENERIC = 'generic';
const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const HOSTINGS = ['wall', 'face', 'level', 'vertical', 'free'];

export const isCategory = (key) => BY_KEY.has(key);
/** MW.748: categories drawn in paper millimetres (the same size on paper at every scale): line-end heads, door / window tag heads, symbols. No solids, no sizes. */
export const PAPER_CATEGORIES = ['annotation_head', 'annotation_tag', 'annotation_symbol'];
export const isPaperCategory = (key) => PAPER_CATEGORIES.includes(key);
export const categoryOf = (key) => BY_KEY.get(key) || BY_KEY.get(GENERIC);
const KIND_CATEGORY = { door: 'door', window: 'window', furniture: 'furniture', fixture: 'plumbing_fixture', generic: GENERIC };
/** The category key of a recipe: its own when it is on the list, else the one its older `kind` stands for, else Generic. */
export function categoryKeyOf(fam) {
  if (fam && BY_KEY.has(fam.category)) return fam.category;
  return KIND_CATEGORY[fam?.kind] || GENERIC;
}
export const categoryFor = (fam) => categoryOf(categoryKeyOf(fam));
export const categoryClasses = () => [...new Set(CATEGORIES.map((c) => c.ifc.class))];

/** A recipe put in a category: its category, kind, IFC class and predefined type follow the list. A hosted (door / window) recipe keeps its wall host. */
export function applyCategory(recipe, key) {
  const c = categoryOf(key);
  const out = { ...recipe, category: c.key, kind: c.kind, ifc: { class: c.ifc.class, ...(c.ifc.predefined && c.ifc.predefined !== 'NOTDEFINED' ? { predefined: c.ifc.predefined } : {}) } };
  if (c.hosting === 'wall') { out.host = 'wall'; } else { out.host = 'none'; out.base = ''; }
  return out;
}

export function hostingOf(fam) {
  if (fam?.host === 'wall') return 'wall';
  if (HOSTINGS.includes(fam?.hosting) && fam.hosting !== 'wall') return fam.hosting;
  const h = categoryFor(fam).hosting;
  return h === 'wall' ? 'level' : h;   // a category that hosts in walls, on a family that is not hosted in one: it stands on the level
}

export function groupByCategory(list, keyOf = (x) => x.category) {
  const map = new Map();
  for (const x of list) { const k = categoryOf(keyOf(x)).key; if (!map.has(k)) map.set(k, []); map.get(k).push(x); }
  return CATEGORIES.filter((c) => map.has(c.key)).map((c) => ({ category: c, items: map.get(c.key) }));
}

export const filterByCategory = (list, keyOf, keys) => (!keys || !keys.length ? list : list.filter((x) => keys.includes(categoryOf(keyOf(x)).key)));

/** A schedule of placed family elements: counted per category, family and size. `familyOf(key)` → the recipe (or null).
 *  MW.1004: with `figuresOf(element)` → family-cost.js's per-element figures, each row also carries qty (per unit), cents and unpriced. */
export function familyScheduleRows(elements, familyOf, figuresOf = null) {
  const rows = new Map();
  for (const e of elements) {
    const fam = familyOf(e.family), cat = categoryKeyOf(fam), id = cat + '\u0001' + e.family + '\u0001' + (e.size || '');
    if (!rows.has(id)) rows.set(id, { category: cat, key: e.family, family: fam?.name || e.family, size: e.size || '', count: 0, ...(figuresOf ? { qty: {}, cents: 0, unpriced: 0 } : {}) });
    const row = rows.get(id);
    row.count++;
    if (e.measure?.length !== undefined) row.length = (row.length || 0) + e.measure.length;   // MW.1657: placed by points: the row's total
    if (e.measure?.area !== undefined) row.area = (row.area || 0) + e.measure.area;
    if (!figuresOf) continue;
    const f = figuresOf(e);
    if (f?.priced) row.cents += f.cents; else row.unpriced++;
    for (const [u, q] of Object.entries(f?.qty || {})) row.qty[u] = (row.qty[u] || 0) + q;
  }
  const order = (k) => CATEGORY_KEYS.indexOf(k);
  return [...rows.values()].sort((a, b) => order(a.category) - order(b.category) || a.family.localeCompare(b.family) || a.size.localeCompare(b.size));
}

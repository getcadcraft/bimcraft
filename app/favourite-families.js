/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — keys and file-format text; the words on screen are in favourite-families-ui.js and the language file. */
/**
 * favourite-families.js — your favourite families, kept on this computer and offered first in every project (MW.750). A favourite
 * is a copy of a family as a family file keeps it (recipe, sizes, the families it holds) plus the materials it names. It lives in
 * this browser (IndexedDB `bimcraft-favourite-families`; memory only where that is missing), never in a project until it is used:
 * using one copies it into the project, so the file stays complete on any computer. A project family that differs is never
 * changed; the copy takes a new key and, when the name is taken, a name beside it.
 *
 *   A record: { favId, made, kind: 'family', family: {…family file…, uses?}, materials: [favourite material records] }
 *
 *   Store    load() · list() (what was last loaded, oldest first) · put(record) · remove(favId) · clear() · onChange(fn)
 *   Project  fromFamily(w, key, records) → a new record · find(w, rec) → the project's key for it, or null
 *            resolve(w, rec, suffix) → { key | null, inProject, name, clash }
 *            offers(w, records, suffix) → [{ rec, key, inProject, name, clash }]
 *            stale(w, key, records) → the favourite this project family no longer matches, or null
 *            adopt(w, rec, suffix, keys) → { key, name, clash, inProject, base }   (writes; inside a writer's run())
 *            placeOp(rec, spec, suffix) → one undo step: copy in, then place (families placed on a floor)
 *   File     exportText(records) · importText(text) → { records, bad }
 */
import { readFamily, familyFor, familyIndex, newFamilyKey, forgetFamilyIndex } from './family-model.js';
import { familyFile, readFamilies, familyWriter, adoptInto, placeInto } from './family-ops.js';
import { STARTER_KEYS, starterRecipe } from './family-starters.js';
import { readMaterials } from './project-materials.js';
import { readPatterns } from './hatch-patterns.js';
import { fromMaterial, cleanRecord as cleanMaterial, adoptMaterial } from './favourite-materials.js';
import { op } from './model-ops.js';

export const FORMAT = 'cadcraft-favourite-families';
export const MAX_FAVOURITES = 200;
export const MAX_RECORD = 2e6;   // characters of one favourite
export const MAX_TEXT = 40e6;    // characters of a favourites file
const MAX_USES = 20, MAX_MATERIALS = 40;
const DB = 'bimcraft-favourite-families', STORE = 'families';

export const nameOfRecord = (r) => r.family.name;
const plainSuffix = (n, i) => n + ' (favorite' + (i > 1 ? ' ' + i : '') + ')';

// ---- records ----
/** A recipe checked, without what only one project needs; null when it cannot be used. */
function cleanRecipe(obj) {
  const r = readFamily(obj);
  if (!r.ok) return null;
  const { starter, revision, ...rest } = r.family; void starter; void revision;
  return rest;
}

/** A record read from the store or a file, checked (both are untrusted); null when it cannot be used. */
export function cleanRecord(r) {
  try {
    if (!r || typeof r !== 'object' || r.kind !== 'family') return null;
    if (typeof r.favId !== 'string' || !r.favId || r.favId.length > 100) return null;
    const family = cleanRecipe(r.family);
    if (!family) return null;
    const uses = (Array.isArray(r.family.uses) ? r.family.uses.slice(0, MAX_USES) : []).map(cleanRecipe);
    if (uses.some((u) => !u)) return null;
    if (uses.length) family.uses = uses;
    const materials = (Array.isArray(r.materials) ? r.materials.slice(0, MAX_MATERIALS) : []).map(cleanMaterial).filter((m) => m && m.kind === 'material');
    const out = { favId: r.favId, made: typeof r.made === 'string' && r.made.length <= 40 ? r.made : '', kind: 'family', family, materials };
    return JSON.stringify(out).length <= MAX_RECORD ? out : null;
  } catch (e) { return null; }
}

/** A favourite made from the project's family `key`: its file and the project materials it names. null when there is no such family. */
export function fromFamily(w, key, records = [], made = new Date().toISOString()) {
  familyWriter(w);
  const file = familyFile(w, key);
  if (!file) return null;
  const text = JSON.stringify(file), patterns = safe(() => readPatterns(w), []);
  const materials = safe(() => readMaterials(w), []).filter((m) => text.includes(JSON.stringify(m.id))).slice(0, MAX_MATERIALS).map((m) => fromMaterial(m, patterns));
  let favId = key;
  for (let i = 2; records.some((r) => r.favId === favId); i++) favId = key + '~' + i;
  return { favId, made, kind: 'family', family: file, materials };
}
const safe = (fn, alt) => { try { return fn(); } catch (e) { return alt; } };

// ---- what a project already has ----
/** A recipe as text for comparing: no key, name or sizes; held families by their own content; a material copy's suffix dropped. */
function bodyText(recipe, lookup, depth = 0) {
  const r = recipe && readFamily(recipe);
  if (!r?.ok) return null;
  const { key, name, sizes, revision, starter, uses, ...rest } = r.family; void key; void name; void sizes; void revision; void starter; void uses;
  if (rest.parts && depth < 5) rest.parts = rest.parts.map((p) => ({ ...p, family: bodyText(lookup(p.family), lookup, depth + 1) || p.family }));
  return JSON.stringify(rest).replace(/(-fav\d*)+(?=")/g, '');
}
const fromRecord = (rec) => (k) => (rec.family.uses || []).find((u) => u.key === k) || starterRecipe(k);
const derives = (name, base, suffix) => name === base || Array.from({ length: 20 }, (_, i) => suffix(base.slice(0, 60), i + 1).slice(0, 80)).includes(name);

/** The project's family that is this recipe (under the same key, the same name or a copy's name), or null. */
function findRecipe(w, recipe, lookup, suffix) {
  const want = bodyText(recipe, lookup);
  for (const k of new Set([recipe.key, ...familyIndex(w).groups.keys()])) {
    const f = familyFor(w, k);
    if (f && bodyText(f, (x) => familyFor(w, x)) === want && (k === recipe.key || derives(f.name, recipe.name, suffix))) return k;
  }
  return null;
}
export const find = (w, rec, suffix = plainSuffix) => findRecipe(w, rec.family, fromRecord(rec), suffix);

/** Where a recipe that is not in the project would go: may it keep its key, and under what name. */
function room(w, recipe, suffix) {
  const groups = familyIndex(w).groups;
  const starter = STARTER_KEYS.includes(recipe.key);
  // doors and windows drawn before families stand on their starter kind: a different recipe must not take that key from them
  const used = starter && !groups.has(recipe.key) && safe(() => readFamilies(w).some((f) => f.key === recipe.key && f.count > 0), true);
  const keep = !groups.has(recipe.key) && !used;
  const names = new Set([...groups.values()].map((g) => String(g.fam?.name || g.name).toLowerCase()));
  if (used) names.add(starterRecipe(recipe.key).name.toLowerCase());
  let name = recipe.name, clash = '';
  for (let i = 1; names.has(name.toLowerCase()) && i < 1000; i++) { clash = recipe.name; name = suffix(recipe.name.slice(0, 60), i).slice(0, 80); }
  return { keep, name, clash };
}

export function resolve(w, rec, suffix = plainSuffix) {
  familyWriter(w);
  const key = find(w, rec, suffix);
  if (key) return { key, inProject: true, name: familyFor(w, key).name, clash: '' };
  const { name, clash } = room(w, rec.family, suffix);
  return { key: null, inProject: false, name, clash };
}

/** Every favourite as this project sees it; one that cannot be checked is left out. */
export function offers(w, records, suffix = plainSuffix) {
  const out = [];
  for (const rec of records) { const r = safe(() => resolve(w, rec, suffix), null); if (r) out.push({ rec, ...r }); }
  return out;
}

/** The favourite the project's family `key` came from but no longer equals (same key and name), or null. */
export function stale(w, key, records, suffix = plainSuffix) {
  const f = familyFor(w, key);
  if (!f || records.some((r) => safe(() => find(w, r, suffix), null) === key)) return null;
  return records.find((r) => r.family.key === key && derives(f.name, r.family.name, suffix)) || null;
}

// ---- into the project (inside a ModelWriter's run) ----
const swapStrings = (value, map) => (typeof value === 'string' ? (map.has(value) ? map.get(value) : value)
  : Array.isArray(value) ? value.map((v) => swapStrings(v, map))
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapStrings(v, map)])) : value);

/** Copy a favourite into the project, or find it there. `keys` keeps the new keys, so a redo makes the same families. */
export function adopt(w, rec, suffix = plainSuffix, keys = {}) {
  familyWriter(w);
  const materialIds = new Map();
  const here = find(w, rec, suffix);
  if (here) return { key: here, name: familyFor(w, here).name, clash: '', inProject: true, base: familyFor(w, here).base || '' };
  for (const m of rec.materials || []) { const saved = adoptMaterial(w, m, suffix); if (saved.id !== m.favId) materialIds.set(m.favId, saved.id); }
  const family = materialIds.size ? swapStrings(rec.family, materialIds) : rec.family;
  const lookup = fromRecord({ family }), moved = new Map();
  const relink = (f) => (f.parts?.length ? { ...f, parts: f.parts.map((p) => ({ ...p, family: moved.get(p.family) || p.family })) } : f);
  let done = null;
  for (const recipe of [...(family.uses || []), family]) {   // held families first (the file lists them deepest first)
    forgetFamilyIndex(w);
    const main = recipe === family;
    let key = findRecipe(w, recipe, lookup, suffix);
    if (!key) {
      const r = room(w, recipe, suffix);
      key = r.keep ? recipe.key : (keys[recipe.key] ||= newFamilyKey());
      const { uses, ...own } = recipe; void uses;
      adoptInto(w, { ...relink(own), name: r.name }, key);
      if (main) done = { key, name: r.name, clash: r.clash, inProject: false };
    } else if (main) done = { key, name: familyFor(w, key).name, clash: '', inProject: true };
    if (key !== recipe.key) moved.set(recipe.key, key);
  }
  forgetFamilyIndex(w);
  return { ...done, base: family.base || '' };
}

/** MW.1283: Fill a room with a favourite: copied in once, placed at every spot, as one undo step. */
export function placeManyOp(rec, list, suffix = plainSuffix) {
  const keys = {}, keep = list.map(({ values = {}, ...spec }) => ({ spec, values, s0: { guid: null } }));
  return op((w) => {
    const got = adopt(w, rec, suffix, keys), ids = [], made = new Map();
    for (const { spec, values, s0 } of keep) { const r = placeInto(w, { ...spec, family: got.key, values }, s0); ids.push(...r.ids); for (const [g, id] of r.made) made.set(g, id); }
    return { id: ids[0] ?? null, ids, made };
  });
}

/** Place a favourite that stands on a floor: copy it in and place the size with these values, as one undo step. */
export function placeOp(rec, { values = {}, ...spec }, suffix = plainSuffix) {
  const keys = {}, s0 = { guid: null };
  return op((w) => {
    const got = adopt(w, rec, suffix, keys);
    return placeInto(w, { ...spec, family: got.key, values }, s0);
  });
}

// ---- the file a person saves and reads elsewhere ----
export const exportText = (records) => JSON.stringify({ format: FORMAT, version: 1, families: records }, null, 1);
export function importText(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw new Error('famfav.err.file');
  let doc;
  try { doc = JSON.parse(text); } catch (e) { throw new Error('famfav.err.file'); }
  if (doc?.format !== FORMAT || doc.version !== 1 || !Array.isArray(doc.families)) throw new Error('famfav.err.file');
  const records = [];
  let bad = 0;
  for (const r of doc.families.slice(0, MAX_FAVOURITES)) { const c = cleanRecord(r); if (c && !records.some((x) => x.favId === c.favId)) records.push(c); else bad++; }
  return { records, bad: bad + Math.max(0, doc.families.length - MAX_FAVOURITES) };
}

// ---- the store ----
const memory = new Map();
let cache = [], listeners = [];
function open() {
  return new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') { no(new Error('no indexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'favId' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
/** One transaction. `fn(store)` returns a request whose result is wanted, or nothing. Without IndexedDB: `alt()` on the memory map. */
async function tx(mode, fn, alt) {
  let d;
  try { d = await open(); } catch (e) { return alt(); }
  return new Promise((ok, no) => {
    const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => { d.close(); ok(q?.result); };
    t.onerror = t.onabort = () => { d.close(); no(t.error); };
  });
}
const sorted = (all) => all.map(cleanRecord).filter(Boolean).sort((a, b) => a.made.localeCompare(b.made) || a.favId.localeCompare(b.favId));
export const list = () => cache;
export const onChange = (fn) => { listeners.push(fn); return () => { listeners = listeners.filter((f) => f !== fn); }; };
export async function load() {
  cache = sorted((await tx('readonly', (s) => s.getAll(), () => [...memory.values()])) || []);
  return cache;
}
async function changed() { await load(); for (const fn of listeners) { try { fn(cache); } catch (e) { console.error(e); } } }
/** Add, or replace the one with the same favId (it keeps its place in the list). A favourite too large to keep is refused. */
export async function put(...records) {
  await load();
  const clean = records.map((r) => {
    const c = cleanRecord(r);
    if (!c) throw new Error(JSON.stringify(r || null).length > MAX_RECORD ? 'famfav.err.size' : 'famfav.err.record');
    const old = cache.find((x) => x.favId === c.favId);
    return old ? { ...c, made: old.made } : c;
  });
  if (new Set([...cache, ...clean].map((r) => r.favId)).size > MAX_FAVOURITES) throw new Error('famfav.err.full');
  await tx('readwrite', (s) => { for (const c of clean) s.put(c); }, () => { for (const c of clean) memory.set(c.favId, c); });
  await changed();
}
export async function remove(favId) { await tx('readwrite', (s) => { s.delete(favId); }, () => { memory.delete(favId); }); await changed(); }
export async function clear() { await tx('readwrite', (s) => { s.clear(); }, () => { memory.clear(); }); await changed(); }

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — keys and file-format text; the words on screen are in favourite-materials-ui.js and the language file. */
/**
 * favourite-materials.js — your favourite materials, kept on this computer and offered in every project (MW.687). A favourite is a
 * copy of a project material (colour, fill, pattern lines, properties) or of a photo material (its texture carried inline). It lives
 * in this browser (IndexedDB `bimcraft-favourites`; memory only where that is missing), never in a project until it is used: using
 * one copies it into the project, so the file stays complete on any computer.
 *
 *   A record: { favId, made, kind: 'material', material: {name, category, defaultThickness, color, fill, fillColor, notes, pattern?},
 *               pattern?: {name, description, lines} }   or   { favId, made, kind: 'photo', photo: {name, size, rough, bump, color, png} }
 *
 *   Store    load() · list() (what was last loaded, oldest first) · put(record) · remove(favId) · clear() · onChange(fn)
 *   Lists    fromMaterial(m, patterns) · resolveMaterial(projectList, record, patterns, suffix) → { material, inProject }
 *            offerMaterials(projectList, records, patterns, suffix) → [{ material, fav | null, inProject }] favourites first
 *            staleFavourite(m, records) → the favourite this project copy came from but no longer matches
 *            resolvePhoto(fileRecords, record, suffix, newId) → { record, inProject }
 *   Project  adoptMaterial(w, record, suffix) → the project's material (writes it, and its pattern); inside a writer's run()
 *   File     exportText(records) · importText(text) → { records, bad }
 *   suffix(name, n) → the name of the n-th copy kept beside a project's own material of that name ("Brick (favourite)").
 */
import { readMaterials, saveMaterial, validateMaterial } from './project-materials.js';
import { readPatterns, writePatterns, cleanPattern } from './hatch-patterns.js';

export const FORMAT = 'cadcraft-favourite-materials';
export const MAX_FAVOURITES = 500;
export const MAX_TEXT = 60e6;
const DB = 'bimcraft-favourites', STORE = 'materials';
const FIELDS = ['name', 'category', 'defaultThickness', 'color', 'fill', 'fillColor', 'notes'];

// ---- records ----
const linesOf = (patterns, name) => (patterns || []).find((p) => p.name === name)?.lines || null;

export function fromMaterial(m, patterns = [], favId = m.id, made = new Date().toISOString()) {
  const material = Object.fromEntries(FIELDS.map((k) => [k, m[k]]));
  const p = m.pattern && (patterns || []).find((x) => x.name === m.pattern);
  if (p) material.pattern = p.name;
  return { favId, made, kind: 'material', material, ...(p ? { pattern: { name: p.name, description: p.description, lines: p.lines } } : {}) };
}

export function fromPhotoRecord(r, made = new Date().toISOString()) {
  return { favId: r.id, made, kind: 'photo', photo: { name: r.name, size: r.size, rough: r.rough, bump: r.bump, color: r.color, png: r.png } };
}

/** A record read from the store or a file, checked; null when it cannot be used. */
export function cleanRecord(r) {
  try {
    if (!r || typeof r !== 'object') return null;
    const made = typeof r.made === 'string' && r.made.length <= 40 ? r.made : '';
    if (r.kind === 'photo') {
      const p = r.photo, name = String(p?.name || '').trim().slice(0, 80);
      if (!/^photo-[0-9a-f]{8}$/.test(r.favId || '') || !name) return null;
      const size = Number(p.size), rough = Number(p.rough), bump = Number(p.bump);
      if (!(size >= 0.01 && size <= 100) || !(rough >= 0 && rough <= 1) || !(bump >= 0 && bump <= 4)) return null;
      if (!/^#[0-9a-f]{6}$/i.test(p.color || '') || typeof p.png !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(p.png) || p.png.length > 4_000_000) return null;
      return { favId: r.favId, made, kind: 'photo', photo: { name, size, rough, bump, color: p.color, png: p.png } };
    }
    if (r.kind !== 'material') return null;
    const pattern = r.pattern ? cleanPattern(r.pattern) : null;
    const m = validateMaterial({ ...r.material, id: r.favId, legacyName: r.material?.name, pattern: pattern?.name });
    return fromMaterial(m, pattern ? [pattern] : [], r.favId, made);
  } catch (e) { return null; }
}

export const nameOfRecord = (r) => (r.kind === 'photo' ? r.photo.name : r.material.name);

// ---- what a project's list shows ----
/** Same material but for its name: every property, and the pattern's lines (a pattern may have had to take another name). */
function sameBody(m, rec, patterns) {
  const want = rec.material;
  if (!FIELDS.every((k) => k === 'name' || (k === 'color' || k === 'fillColor' ? String(m[k]).toLowerCase() === String(want[k]).toLowerCase() : String(m[k] ?? '') === String(want[k] ?? '')))) return false;
  const a = m.pattern ? linesOf(patterns, m.pattern) : null, b = rec.pattern?.lines || null;
  return JSON.stringify(a) === JSON.stringify(b);
}
const baseId = (favId) => favId.replace(/(-fav\d*)+$/, '');
const derives = (id, favId) => id === favId || (id.startsWith(favId + '-fav') && /^\d*$/.test(id.slice(favId.length + 4)));

export function resolveMaterial(projectList, rec, patterns = [], suffix = (n, i) => n + ' (favourite' + (i > 1 ? ' ' + i : '') + ')') {
  const copied = projectList.find((m) => derives(m.id, rec.favId) && sameBody(m, rec, patterns));
  if (copied) return { material: copied, inProject: true };   // already here, under whatever name (the favourite may have been renamed)
  const want = rec.material, taken = new Map(projectList.map((m) => [m.name.toLowerCase(), m]));
  const names = [want.name];
  for (let i = 1; i <= projectList.length + 1; i++) names.push(suffix(want.name.slice(0, 80), i).slice(0, 100));
  for (const name of names) {
    const m = taken.get(name.toLowerCase());
    if (m && sameBody(m, rec, patterns)) return { material: m, inProject: true };
    if (!m) {
      let id = rec.favId;
      for (let i = 1; projectList.some((x) => x.id === id); i++) id = baseId(rec.favId) + '-fav' + (i > 1 ? i : '');
      return { material: { ...want, id, legacyName: name, name, ...(rec.pattern ? { patternLines: rec.pattern.lines } : {}) }, inProject: false };
    }
  }
  return null;   // unreachable: there are more names than materials
}

export function offerMaterials(projectList, records, patterns = [], suffix) {
  const out = [], used = new Set();
  for (const rec of records) {
    if (rec.kind !== 'material') continue;
    const r = resolveMaterial(projectList, rec, patterns, suffix);
    if (!r || used.has(r.material.id)) continue;
    used.add(r.material.id);
    out.push({ material: r.material, fav: rec, inProject: r.inProject });
  }
  for (const m of projectList) if (!used.has(m.id)) out.push({ material: m, fav: null, inProject: true });
  return out;
}

/** The favourite a project material was copied from (by its id) but no longer equals; "update from this copy" writes it. */
export function staleFavourite(m, records, patterns = []) {
  if (records.some((r) => r.kind === 'material' && (r.material.name === m.name || derives(m.id, r.favId)) && sameBody(m, r, patterns))) return null;
  return records.find((r) => r.kind === 'material' && derives(m.id, r.favId)) || null;
}

export function resolvePhoto(fileRecords, rec, suffix = (n, i) => n + ' (favourite' + (i > 1 ? ' ' + i : '') + ')', newId = () => 'photo-' + Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('')) {
  const want = rec.photo;
  const same = fileRecords.find((r) => r.png === want.png && r.size === want.size && r.rough === want.rough && r.bump === want.bump);
  if (same) return { record: same, inProject: true };
  let name = want.name;
  for (let i = 1; fileRecords.some((r) => r.name.toLowerCase() === name.toLowerCase()); i++) name = suffix(want.name.slice(0, 55), i).slice(0, 80);
  let id = rec.favId;
  while (fileRecords.some((r) => r.id === id)) id = newId();
  return { record: { id, ...want, name }, inProject: false };
}

/** An id for a new favourite taken from project material `id`: its own, unless another favourite already holds it. */
export function freeFavId(id, records) {
  let favId = id;
  for (let i = 1; records.some((r) => r.favId === favId); i++) favId = baseId(id) + '-fav' + (i > 1 ? i : '');
  return favId;
}

// ---- into the project (inside a ModelWriter's run) ----
export function adoptMaterial(w, rec, suffix) {
  let patterns = readPatterns(w);
  const r = resolveMaterial(readMaterials(w), rec, patterns, suffix);
  const input = { ...r.material };
  delete input.patternLines;
  if (!r.inProject && rec.pattern) {
    const same = (p) => JSON.stringify(p.lines) === JSON.stringify(rec.pattern.lines);
    let name = rec.pattern.name;
    for (let i = 2; patterns.some((p) => p.name === name && !same(p)); i++) name = rec.pattern.name.slice(0, 27) + '_' + i;
    if (!patterns.some((p) => p.name === name)) writePatterns(w, [...patterns, { ...rec.pattern, name }]);
    input.pattern = name;
  }
  return saveMaterial(w, input);   // also when it is there already: the project's own record then names it
}

// ---- the file a person saves and reads elsewhere ----
export const exportText = (records) => JSON.stringify({ format: FORMAT, version: 1, materials: records }, null, 1);
export function importText(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw new Error('matfav.err.file');
  let doc;
  try { doc = JSON.parse(text); } catch (e) { throw new Error('matfav.err.file'); }
  if (doc?.format !== FORMAT || doc.version !== 1 || !Array.isArray(doc.materials)) throw new Error('matfav.err.file');
  const records = [];
  let bad = 0;
  for (const r of doc.materials.slice(0, MAX_FAVOURITES)) { const c = cleanRecord(r); if (c && !records.some((x) => x.favId === c.favId)) records.push(c); else bad++; }
  return { records, bad: bad + Math.max(0, doc.materials.length - MAX_FAVOURITES) };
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
async function changed() { await load(); for (const fn of listeners) { try { fn(cache); } catch (e) { /* the listener's own */ } } }
/** Add, or replace the one with the same favId (it keeps its place in the list). */
export async function put(...records) {
  await load();
  const clean = records.map((r) => { const c = cleanRecord(r); if (!c) throw new Error('matfav.err.record'); const old = cache.find((x) => x.favId === c.favId); return old ? { ...c, made: old.made } : c; });
  if (new Set([...cache, ...clean].map((r) => r.favId)).size > MAX_FAVOURITES) throw new Error('matfav.err.full');
  await tx('readwrite', (s) => { for (const c of clean) s.put(c); }, () => { for (const c of clean) memory.set(c.favId, c); });
  await changed();
}
export async function remove(favId) { await tx('readwrite', (s) => { s.delete(favId); }, () => { memory.delete(favId); }); await changed(); }
export async function clear() { await tx('readwrite', (s) => { s.clear(); }, () => { memory.clear(); }); await changed(); }
if (typeof indexedDB !== 'undefined') load().catch(() => { /* read again when a list is opened */ });

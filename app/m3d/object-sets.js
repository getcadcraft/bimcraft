/* SPDX-License-Identifier: Apache-2.0 */
/**
 * object-sets.js — objects (groups, components, placed things) kept under a name in a ModelCraft file (0.14 MW.379). DOM-free.
 *
 *   model.objectSets = [{ id: 'S1', name, items: [path …] }]      path = the ids of the placements from the top of the model,
 *                                                                 e.g. [3] or [3, 7] for an object inside object 3
 * A set follows the objects: when one is gone it is counted as lost and never guessed at. A model with no sets has no key in
 * its file, so an older file reads and writes as before and an older build ignores the key. Sets of points, edges and faces of
 * one mesh are the mesh's own (mesh/sets.js); these hold whole objects.
 *
 *   resolve(model, set) → { found: [path], lost: n, lostItems: [path] }     isHidden(model, path) · setHidden(model, paths, on)
 */
export const MAX_SETS = 500, MAX_ITEMS = 50000, NAME_MAX = 80, MAX_DEPTH = 32;
const ID = /^S[1-9]\d{0,8}$/;

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX);
export const listSets = (m) => m?.objectSets || [];
export const findSet = (m, id) => listSets(m).find((s) => s.id === id) || null;
export const pathKey = (p) => p.join('/');

const okId = (x) => (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length > 0 && x.length <= 40);
const cleanPath = (p) => (Array.isArray(p) && p.length >= 1 && p.length <= MAX_DEPTH && p.every(okId) ? [...p] : null);
function cleanItems(raw) {
  const seen = new Set(), out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const p = cleanPath(r);
    if (!p || seen.has(pathKey(p)) || out.length >= MAX_ITEMS) continue;
    seen.add(pathKey(p)); out.push(p);
  }
  return out;
}
const taken = (list, name, except) => list.some((s) => s.id !== except && s.name.toLocaleLowerCase() === name.toLocaleLowerCase());
export function uniqueName(m, name, except = null) {
  const base = cleanName(name), list = listSets(m);
  if (!base || !taken(list, base, except)) return base;
  for (let n = 2; ; n++) { const tail = ' ' + n, next = base.slice(0, NAME_MAX - tail.length) + tail; if (!taken(list, next, except)) return next; }
}
export function defaultName(m, word) {
  for (let n = listSets(m).length + 1; ; n++) { const name = cleanName(word(n)); if (!taken(listSets(m), name, null)) return name; }
}
const nextId = (m) => { let n = 1; for (const s of listSets(m)) { const k = /^S(\d+)$/.exec(s.id); if (k) n = Math.max(n, +k[1] + 1); } return 'S' + n; };

/** Add a set (call inside model.change: one undo step). → the set, or null (no name, no items, list full). */
export function addSet(m, { name, items }) {
  const list = listSets(m), clean = cleanItems(items), nm = uniqueName(m, name);
  if (!nm || !clean.length || list.length >= MAX_SETS) return null;
  const set = { id: nextId(m), name: nm, items: clean };
  m.objectSets = [...list, set];
  return set;
}
export function renameSet(m, id, name) { const s = findSet(m, id), nm = uniqueName(m, name, id); if (!s || !nm) return false; s.name = nm; return true; }
export function removeSet(m, id) {
  const list = listSets(m);
  if (!list.some((s) => s.id === id)) return false;
  m.objectSets = list.filter((s) => s.id !== id);
  return true;
}
export function addItems(m, id, items) {
  const s = findSet(m, id); if (!s) return 0;
  const have = new Set(s.items.map(pathKey)); let n = 0;
  for (const p of cleanItems(items)) { if (have.has(pathKey(p)) || s.items.length >= MAX_ITEMS) continue; have.add(pathKey(p)); s.items.push(p); n++; }
  return n;
}
export function removeItems(m, id, items) {
  const s = findSet(m, id); if (!s) return 0;
  const out = new Set(cleanItems(items).map(pathKey)), before = s.items.length;
  s.items = s.items.filter((p) => !out.has(pathKey(p)));
  return before - s.items.length;
}

/** The placement a path names, or null. */
export function instAt(model, path) {
  const ctx = model.context(path.slice(0, -1));
  return ctx?.def.insts.get(path[path.length - 1]) || null;
}
export function resolve(model, set) {
  const found = [], lostItems = [];
  for (const p of set.items) (instAt(model, p) ? found : lostItems).push(p);
  return { found, lost: lostItems.length, lostItems };
}
export function removeLost(model, id) {
  const s = findSet(model, id); if (!s) return 0;
  const r = resolve(model, s), gone = new Set(r.lostItems.map(pathKey));
  s.items = s.items.filter((p) => !gone.has(pathKey(p)));
  return gone.size;
}
export const isHidden = (model, path) => instAt(model, path)?.hidden === true;
/** Hide (on) or show the placements of these paths. → how many changed. */
export function setHidden(model, paths, on) {
  let n = 0;
  for (const p of paths) { const o = instAt(model, p); if (!o || (o.hidden === true) === on) continue; if (on) o.hidden = true; else delete o.hidden; n++; }
  return n;
}

/** The sets of a file: a damaged set or path is left out; two sets never share a name. */
export function readSets(raw) {
  const sets = [], ids = new Set();
  for (const r of Array.isArray(raw) ? raw.slice(0, MAX_SETS) : []) {
    if (!r || typeof r !== 'object' || !ID.test(r.id) || ids.has(r.id)) continue;
    const name = cleanName(r.name); if (!name) continue;
    ids.add(r.id); sets.push({ id: r.id, name, items: cleanItems(r.items) });
  }
  const used = new Set();
  for (const s of sets) { let nm = s.name, n = 2; while (used.has(nm.toLocaleLowerCase())) nm = s.name.slice(0, NAME_MAX - String(n).length - 1) + ' ' + n++; s.name = nm; used.add(nm.toLocaleLowerCase()); }
  return sets;
}
export const writeSets = (sets) => sets.map((s) => ({ id: s.id, name: s.name, items: s.items.map((p) => [...p]) }));

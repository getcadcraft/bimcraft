/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-folders.js — folders of your own for views in the project browser (MW.75). No DOM:
 * node bin/test-bimcraft.mjs --views2 --only f runs it in Node.
 *
 * A folder is { id, name, parent (a folder id or null), order, views: [view key…] }. Kept on the project in the property set
 * CadCraft_ViewFolders, one IfcText per folder ("folder-<n>"): JSON { name, parent, order, views }. Other programs and older
 * BimCraft ignore the set; a file with no folders opens with none. The view keys are the browser rows' keys: 'plan:<level>',
 * 'rcp:<level>', 'elevation:<side>', 'section:<guid>' and 'callout:<id>' (a callout or a duplicated view).
 * At most 3 levels deep, 200 folders, a name of 1 to 60 characters; a view sits in one folder at most. A folder deleted sends its
 * views (and its sub-folders') back to no folder: a view is never deleted with a folder.
 *
 *   readFolders(w) → [folder]   cleanFolders(raw) → [folder] (untrusted input: names cleaned, unknown keys, loops, extra depth dropped)
 *   folderTree(folders, existing: Set of view keys) → { roots: [node], unfiled(keys) → [key] }  node = { id, name, depth, views, children }
 *   addFolder({ name, parent? }) · renameFolder(id, name) · deleteFolder(id) · moveView(key, folderId|null, index?) ·
 *   moveFolder(id, parent|null, index?) → op (one undo step)   folderOf(folders, key) → folder | null   subtreeIds(folders, id)
 *   dropViewsIn(w, keys) a view deleted leaves its folder (called inside the delete ops)   placeBesideIn(w, source, key) a copy lands
 *   in its source's folder
 *   Errors: model.err.vf.name, .depth, .max, .gone, .view
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const FOLDERS_PSET = 'CadCraft_ViewFolders';
export const MAX_DEPTH = 3, MAX_FOLDERS = 200, MAX_NAME = 60;
const KEY_RE = /^(plan|rcp):[0-9A-Za-z_$]{22}$|^callout:callout-\d+$|^elevation:(north|east|south|west)$|^section:[0-9A-Za-z_$]{22}$|^drafting:drafting-\d+$/;
export const isFolderViewKey = (k) => KEY_RE.test(String(k || ''));
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const cleanFolderName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);

/** Untrusted folders (an array of { id, name, parent, order, views }, or an object id → entry) → clean folders. */
export function cleanFolders(raw) {
  const list = Array.isArray(raw) ? raw : Object.entries(raw && typeof raw === 'object' ? raw : {}).map(([id, v]) => ({ ...(v && typeof v === 'object' ? v : {}), id }));
  const by = new Map();
  for (const f of list) {
    const id = String(f?.id ?? '');
    if (!/^folder-\d+$/.test(id) || by.has(id)) continue;
    const name = cleanFolderName(f.name);
    if (!name) continue;
    by.set(id, { id, name, parent: typeof f.parent === 'string' ? f.parent : null, order: Number.isFinite(Number(f.order)) ? Number(f.order) : 0, views: Array.isArray(f.views) ? f.views.map(String) : [] });
    if (by.size >= MAX_FOLDERS) break;
  }
  // a parent that is not there, a loop or more than three levels: the folder goes to the top (its own sub-folders follow it)
  const depthOf = (f) => { let d = 1, cur = f; const seen = new Set([f.id]); while (cur.parent !== null) { const p = by.get(cur.parent); if (!p || seen.has(p.id)) return -1; seen.add(p.id); d++; cur = p; } return d; };
  for (const f of by.values()) if (depthOf(f) === -1) f.parent = null;
  for (const f of [...by.values()].sort((a, b) => depthOf(a) - depthOf(b))) if (depthOf(f) > MAX_DEPTH) f.parent = null;
  const seenKey = new Set();
  for (const f of [...by.values()].sort((a, b) => a.order - b.order || num(a.id) - num(b.id))) {
    f.views = f.views.filter((k) => isFolderViewKey(k) && !seenKey.has(k) && seenKey.add(k));
  }
  return [...by.values()].sort((a, b) => a.order - b.order || num(a.id) - num(b.id));
}

export function readFolders(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, FOLDERS_PSET), raw = [];
  for (const [id, v] of Object.entries(ps || {})) { const c = json(v); if (c) raw.push({ ...c, id }); }
  return cleanFolders(raw);
}
export const folderOf = (folders, key) => folders.find((f) => f.views.includes(key)) || null;
export function subtreeIds(folders, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const f of folders) if (f.parent === out[i] && !out.includes(f.id)) out.push(f.id);
  return out;
}
const depthIn = (folders, id) => { let d = 0, cur = folders.find((f) => f.id === id); while (cur && d < 10) { d++; cur = folders.find((f) => f.id === cur.parent); } return d; };
const heightIn = (folders, id) => 1 + Math.max(0, ...folders.filter((f) => f.parent === id).map((f) => heightIn(folders, f.id)));
const siblings = (folders, parent) => folders.filter((f) => f.parent === parent).sort((a, b) => a.order - b.order || num(a.id) - num(b.id));
const renumber = (folders, parent) => siblings(folders, parent).forEach((f, i) => { f.order = i; });

/** The tree to draw. existing = the keys of the views that are there; a key that is not drops out. */
export function folderTree(folders, existing) {
  const node = (f, depth) => ({ id: f.id, name: f.name, depth, views: f.views.filter((k) => existing.has(k)), children: siblings(folders, f.id).map((c) => node(c, depth + 1)) });
  const filed = new Set(folders.flatMap((f) => f.views));
  return { roots: siblings(folders, null).map((f) => node(f, 1)), unfiled: (keys) => [...keys].filter((k) => !filed.has(k)) };
}

// ------------------------------------------------------------------------------------------------ writing
/** Write `after` over `before` (only the folders that changed; a folder gone is written empty). */
function commit(w, before, after) {
  const rows = [], bm = new Map(before.map((f) => [f.id, f])), form = (f) => JSON.stringify({ name: f.name, parent: f.parent, order: f.order, views: f.views });
  for (const f of after) if (!bm.has(f.id) || form(bm.get(f.id)) !== form(f)) rows.push([f.id, 'IFCTEXT', form(f)]);
  for (const f of before) if (!after.some((x) => x.id === f.id)) rows.push([f.id, 'IFCTEXT', '']);
  if (rows.length) w.upsertPset(project(w), FOLDERS_PSET, rows);
}
const clone = (a) => a.map((f) => ({ ...f, views: f.views.slice() }));
/** Run a change on a copy of the folders and write the difference (one op). */
function change(fn) {
  return op((w) => {
    const before = readFolders(w), after = clone(before), r = fn(after, w) || {};
    commit(w, before, after);
    return { id: project(w), ids: [], ...r };
  });
}
const nextId = (folders) => { const used = new Set(folders.map((f) => num(f.id))); let n = 1; while (used.has(n)) n++; return 'folder-' + n; };

export function addFolder(spec) {
  const S = { name: cleanFolderName(spec?.name), parent: spec?.parent || null };
  return change((fs) => {
    if (!S.name) refuse('model.err.vf.name');
    if (S.parent !== null && !fs.some((f) => f.id === S.parent)) refuse('model.err.vf.gone');
    if (S.parent !== null && depthIn(fs, S.parent) >= MAX_DEPTH) refuse('model.err.vf.depth');
    if (fs.length >= MAX_FOLDERS) refuse('model.err.vf.max');
    const id = nextId(fs);
    fs.push({ id, name: S.name, parent: S.parent, order: siblings(fs, S.parent).length, views: [] });
    return { folder: id };
  });
}
export function renameFolder(id, name) {
  const n = cleanFolderName(name);
  return change((fs) => {
    const f = fs.find((x) => x.id === id);
    if (!f) refuse('model.err.vf.gone');
    if (!n) refuse('model.err.vf.name');
    f.name = n;
    return { folder: id };
  });
}
/** Delete a folder and its sub-folders; every view in them goes back to no folder. */
export function deleteFolder(id) {
  return change((fs) => {
    if (!fs.some((f) => f.id === id)) refuse('model.err.vf.gone');
    const gone = new Set(subtreeIds(fs, id)), parent = fs.find((f) => f.id === id).parent;
    const views = fs.filter((f) => gone.has(f.id)).flatMap((f) => f.views);
    fs.splice(0, fs.length, ...fs.filter((f) => !gone.has(f.id)));
    renumber(fs, parent);
    return { folder: null, freed: views };
  });
}
/** Put a view into a folder (at `index` among its views, else last), or out of every folder (folderId null). */
export function moveView(key, folderId, index = null) {
  return change((fs) => {
    if (!isFolderViewKey(key)) refuse('model.err.vf.view');
    if (folderId !== null && !fs.some((f) => f.id === folderId)) refuse('model.err.vf.gone');
    for (const f of fs) f.views = f.views.filter((k) => k !== key);
    if (folderId !== null) {
      const f = fs.find((x) => x.id === folderId), i = Number.isInteger(index) ? Math.max(0, Math.min(f.views.length, index)) : f.views.length;
      f.views.splice(i, 0, key);
    }
    return {};
  });
}
/** Move a folder under another (or to the top) at `index` among its new siblings, else last. Refused when it would be deeper than three. */
export function moveFolder(id, parent, index = null) {
  return change((fs) => {
    const f = fs.find((x) => x.id === id);
    if (!f) refuse('model.err.vf.gone');
    if (parent !== null) {
      if (!fs.some((x) => x.id === parent)) refuse('model.err.vf.gone');
      if (subtreeIds(fs, id).includes(parent)) refuse('model.err.vf.depth');
      if (depthIn(fs, parent) + heightIn(fs, id) > MAX_DEPTH) refuse('model.err.vf.depth');
    } else if (heightIn(fs, id) > MAX_DEPTH) refuse('model.err.vf.depth');
    const old = f.parent;
    const sib = siblings(fs, parent).filter((x) => x.id !== id);
    f.parent = parent;
    const i = Number.isInteger(index) ? Math.max(0, Math.min(sib.length, index)) : sib.length;
    sib.splice(i, 0, f);
    sib.forEach((x, n) => { x.order = n; });
    if (old !== parent) renumber(fs, old);
    return {};
  });
}

// ------------------------------------------------------------------------------- inside other ops
/** A view deleted leaves its folder (inside the op that deletes it). */
export function dropViewsIn(w, keys) {
  const drop = new Set(keys), before = readFolders(w);
  if (!before.some((f) => f.views.some((k) => drop.has(k)))) return;
  const after = clone(before);
  for (const f of after) f.views = f.views.filter((k) => !drop.has(k));
  commit(w, before, after);
}
/** A copy lands in the folder of the view it was made from (inside the op that duplicates). */
export function placeBesideIn(w, source, key) {
  const before = readFolders(w), f = folderOf(before, source);
  if (!f || folderOf(before, key)) return;
  const after = clone(before), g = after.find((x) => x.id === f.id), i = g.views.indexOf(source);
  g.views.splice(i + 1, 0, key);
  commit(w, before, after);
}

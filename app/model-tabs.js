/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-tabs.js (MW.1683): a project open as several tabs, the parts that need no page. A tab is a whole model of its own (its own IfcModel
 * and IfcEditor, so its own undo list); a tab is not a linked model: only the front tab's models are in the scene.
 *
 *   const set = new TabSet();           set.add({ name, from }) → tab   (null when MAX_TABS are open)
 *   copyName(name, taken, word)         "<name> copy", "<name> copy 2" …
 *   await loadCopy(…)                   a duplicate: the model written to bytes and read again, so the two share nothing
 *   recoveryOrder(records, saved)       recovered copies in the order the tabs had
 *   sameFile(a, b)                      is the file just chosen the one already open in a tab
 *   compareTables(a, b)                 what differs that has no shape: levels and saved views
 */
export const MAX_TABS = 6;

export function copyName(name, taken = [], word = 'copy') {
  const ext = (/\.(ifc|rvt|rfa)$/i.exec(name) || [''])[0];
  let base = name.slice(0, name.length - ext.length);
  base = base.replace(new RegExp(' ' + word + '( \\d+)?$'), '');
  const have = new Set(taken.map((n) => String(n).toLowerCase()));
  for (let i = 1; ; i++) {
    const n = base + ' ' + word + (i > 1 ? ' ' + i : '') + ext;
    if (!have.has(n.toLowerCase())) return n;
  }
}

let seq = 0;
const newTabId = () => 'tab-' + Date.now().toString(36) + '-' + (++seq) + Math.random().toString(36).slice(2, 6);

export class TabSet {
  constructor() { this.tabs = []; this.frontId = null; }
  get size() { return this.tabs.length; }
  get full() { return this.tabs.length >= MAX_TABS; }
  get front() { return this.get(this.frontId); }
  get(id) { return this.tabs.find((x) => x.id === id) || null; }
  /** → the new tab, or null when the limit is reached. `from` = the id of the tab it was duplicated from. */
  add({ id = null, name = '', from = null } = {}) {
    if (this.full) return null;
    const tab = { id: id || newTabId(), name, from, parked: null, renamed: false };
    this.tabs.push(tab);
    return tab;
  }
  rename(id, name) {
    const tab = this.get(id), n = String(name ?? '').trim().slice(0, 120);
    if (!tab || !n) return false;
    tab.name = n; tab.renamed = true;
    return true;
  }
  move(id, to) {
    const i = this.tabs.findIndex((x) => x.id === id);
    if (i < 0) return false;
    const [tab] = this.tabs.splice(i, 1);
    this.tabs.splice(Math.max(0, Math.min(this.tabs.length, to)), 0, tab);
    return true;
  }
  /** → the tab that comes forward when `id` goes (null when it was not the front one, or nothing is left). */
  remove(id) {
    const i = this.tabs.findIndex((x) => x.id === id);
    if (i < 0) return null;
    this.tabs.splice(i, 1);
    if (this.frontId !== id) return null;
    this.frontId = null;
    return this.tabs[Math.min(i, this.tabs.length - 1)] || null;
  }
}

/** A duplicate of one model: written to bytes and read again. `like` = the open IfcModel it shares the engine with. */
export async function loadCopy({ IfcModel, IfcEditor, WebIFC, like, editor, coordination = null, keyBase = 0, bytes = null }) {
  const data = bytes || editor.save();
  const ifc = IfcModel.sharing(like);
  let model;
  try { model = await ifc.load(data, undefined, { keyBase, coordination }); }
  catch (e) { ifc.close(); throw e; }
  return { ifc, model, editor: new IfcEditor(WebIFC, ifc), bytes: data };
}

/** Recovered copies (records with meta.tab) in the order the tabs had; `saved` = { id: { name, order } } kept beside them. */
export function recoveryOrder(records, saved = {}) {
  const at = (r) => { const tab = r.meta?.tab; if (!tab) return Infinity; return saved[tab.id]?.order ?? tab.order ?? Infinity; };
  return records.map((r, i) => ({ r, i })).sort((a, b) => at(a.r) - at(b.r) || a.i - b.i).map((x) => x.r);
}

/** The same file chosen again: its name, size and time of last change. */
export function sameFile(a, b) {
  return !!a && !!b && a.name === b.name && a.size === b.size && !!a.lastModified && a.lastModified === b.lastModified;
}

/**
 * Levels and saved views of two models: { levels: [{ guid, a, b }], views: [{ kind, a, b }] }. A level is { guid, name, elevation (mm) };
 * a view { id, name, body } (body: whatever tells two views apart apart from their names). a = null: only in the second; b = null: only in the first.
 */
export function compareTables(a, b) {
  const levels = [];
  const lb = new Map(b.levels.map((l) => [l.guid, l]));
  for (const x of a.levels) {
    const y = lb.get(x.guid);
    if (!y) levels.push({ guid: x.guid, a: x, b: null });
    else if (x.name !== y.name || Math.abs(x.elevation - y.elevation) > 0.5) levels.push({ guid: x.guid, a: x, b: y });
    lb.delete(x.guid);
  }
  for (const y of lb.values()) levels.push({ guid: y.guid, a: null, b: y });
  const views = [];
  const left = new Map(b.views.map((v) => [v.id, v]));
  const gone = [];
  for (const x of a.views) {
    const y = left.get(x.id);
    if (!y) { gone.push(x); continue; }
    if (x.name !== y.name) views.push({ kind: 'renamed', a: x, b: y });
    else if (x.body !== y.body) views.push({ kind: 'changed', a: x, b: y });
    left.delete(x.id);
  }
  // a view known by its name only: the same content under another name is a rename
  for (const x of gone) {
    const y = [...left.values()].find((v) => v.body === x.body && x.body !== '');
    if (y) { left.delete(y.id); views.push({ kind: 'renamed', a: x, b: y }); }
    else views.push({ kind: 'removed', a: x, b: null });
  }
  for (const y of left.values()) views.push({ kind: 'added', a: null, b: y });
  return { levels, views };
}

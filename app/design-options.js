/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-options.js: DESIGN OPTIONS, sets of alternatives for a part of the model (0.14 MW.286). No DOM:
 * tools/bimcraft-test/design-options-test.mjs (node bin/test-bimcraft.mjs --designoptions) runs it in Node on a real IFC model.
 * Not the massing options (mass-options.js): those are whole building masses; these give ordinary elements (wall, door, slab) an option.
 *
 *   on the project  CadCraft_DesignOptions  one IfcText per set, named by it: JSON { options: [names], primary: name }  ('' = gone)
 *   on an element   CadCraft_DesignOption   Set, Option  (no set = the main model; a set that no longer exists = the main model)
 *
 *   readSets(w) -> [{ set, options: [{ name, primary, count }], primary, count }]    a file with none reads as []
 *   membership(w) -> Map(elementId -> { guid, set, option })
 *   ops (op(), ONE undo step each): addSet(name, firstOption?) · addOption(set, name) · setPrimary(set, option) ·
 *       assign(guids, set, option) · toMain(guids) · acceptPrimary(set)  (primary elements become ordinary, the others of the set are deleted)
 *   choiceOf(sets, choice) -> Map(set -> option in force)    a view's choice per set; default (or an option that is gone): the primary
 *   hiddenFor(w, choice, cache?) -> Set of GlobalIds a view with this choice hides      (cache: object, kept by model revision)
 *   countNotPrimary(w) -> how many elements belong to an option that is not primary (for the export report)
 */
import { op, commitHooks } from './model-ops.js';
import { ids, val } from './ifc-util.js';

export const SETS_PSET = 'CadCraft_DesignOptions', MEMBER_PSET = 'CadCraft_DesignOption';
export const LIMITS = { sets: 50, options: 50, name: 60 };
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name);
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

function rawSets(w) {
  const out = new Map(), pj = project(w);
  const ps = pj ? w.readPset(pj, SETS_PSET) : null;
  for (const [name, v] of Object.entries(ps || {})) {
    if (!v) continue;
    try {
      const j = JSON.parse(String(v));
      const options = [...new Set((Array.isArray(j.options) ? j.options : []).map(clean).filter(Boolean))];
      if (!options.length) continue;
      out.set(name, { options, primary: options.includes(j.primary) ? j.primary : options[0] });
    } catch (e) { /* a record we cannot read is no set */ }
  }
  return out;
}

/** Every element that carries the membership set: Map(id -> { guid, set, option }). */
export function membership(w) {
  const out = new Map(), mine = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false), d = r.RelatingPropertyDefinition?.value;
    if (!d) continue;
    if (!mine.has(d)) { const l = w.api.GetLine(w.mid, d, false); mine.set(d, l && val(l.Name) === MEMBER_PSET ? l : null); }
    const def = mine.get(d);
    if (!def) continue;
    const row = {};
    for (const h of def.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name) row[val(p.Name)] = val(p.NominalValue); }
    const set = clean(row.Set);
    if (!set) continue;
    for (const h of r.RelatedObjects || []) out.set(h.value, { guid: w.guidOf(h.value), set, option: clean(row.Option) });
  }
  return out;
}

export function readSets(w) {
  const raw = rawSets(w), mem = membership(w), n = new Map();
  for (const m of mem.values()) { const k = m.set + '\u0000' + m.option; n.set(k, (n.get(k) || 0) + 1); }
  return [...raw].map(([set, s]) => {
    const options = s.options.map((name) => ({ name, primary: name === s.primary, count: n.get(set + '\u0000' + name) || 0 }));
    return { set, primary: s.primary, options, count: options.reduce((a, o) => a + o.count, 0) };
  });
}

const writeSet = (w, set, rec) => w.upsertPset(project(w), SETS_PSET, [[set, 'IFCTEXT', rec ? JSON.stringify({ options: rec.options, primary: rec.primary }) : '']]);
function need(w, set, option) {
  const s = rawSets(w).get(set);
  if (!s) refuse('model.err.do.noset');
  if (option !== undefined && !s.options.includes(option)) refuse('model.err.do.nooption');
  return s;
}
const productIds = (w, guids) => (Array.isArray(guids) ? guids : [guids]).map((g) => w.productByGuid(g)).filter((x) => x !== null && x !== undefined);
const mark = (w, id, set, option) => w.upsertPset(id, MEMBER_PSET, [['Set', 'IFCLABEL', set], ['Option', 'IFCLABEL', option]]);

export function addSet(name, firstOption = '') {
  const n = clean(name), o = clean(firstOption) || n;
  return op((w) => {
    if (!n) refuse('model.err.do.name');
    const all = rawSets(w);
    if (all.has(n)) refuse('model.err.do.dup');
    if (all.size >= LIMITS.sets) refuse('model.err.do.limit');
    writeSet(w, n, { options: [o], primary: o });
    return { id: project(w), ids: [] };
  });
}
export function addOption(set, name) {
  const o = clean(name);
  return op((w) => {
    const s = need(w, set);
    if (!o) refuse('model.err.do.name');
    if (s.options.includes(o)) refuse('model.err.do.dup');
    if (s.options.length >= LIMITS.options) refuse('model.err.do.limit');
    writeSet(w, set, { options: [...s.options, o], primary: s.primary });
    return { id: project(w), ids: [] };
  });
}
export function setPrimary(set, option) {
  return op((w) => { const s = need(w, set, option); writeSet(w, set, { options: s.options, primary: option }); return { id: project(w), ids: [] }; });
}
export function assign(guids, set, option) {
  return op((w) => {
    need(w, set, option);
    const list = productIds(w, guids);
    for (const id of list) mark(w, id, set, option);
    return { id: list[0] ?? project(w), ids: list };
  });
}
export function toMain(guids) {
  return op((w) => {
    const mem = membership(w), list = productIds(w, guids).filter((id) => mem.has(id));
    for (const id of list) mark(w, id, '', '');   // the set set empty = the main model (a property set cannot be taken off through the writer)
    return { id: list[0] ?? project(w), ids: list };
  });
}
/** The primary option's elements become ordinary, the other options' elements are deleted, the set is gone. One undo step. */
export function acceptPrimary(set) {
  return op((w) => {
    const s = need(w, set), mem = membership(w), drop = [], keep = [];
    for (const [id, m] of mem) if (m.set === set) (m.option === s.primary ? keep : drop).push(id);
    for (const id of keep) mark(w, id, '', '');
    if (drop.length) w.dropProduct(drop);
    writeSet(w, set, null);
    return { id: project(w), ids: [], kept: keep.length, deleted: drop.length };
  });
}

/** Set -> option in force. choice: { setName: optionName } (a view's own); anything else or an option that is gone: the primary. */
export function choiceOf(sets, choice = {}) {
  const out = new Map();
  for (const s of sets) out.set(s.set, s.options.some((o) => o.name === choice?.[s.set]) ? choice[s.set] : s.primary);
  return out;
}
let lastKey = null, lastVal = null;
/** GlobalIds a view hides. `cache` = { rev } keeps the answer while the model revision and the choice stay the same (every redraw asks). */
export function hiddenFor(w, choice = {}, cache = null) {
  const key = cache && cache.rev !== undefined ? cache.rev + '|' + JSON.stringify(choice || {}) : null;
  if (key !== null && key === lastKey) return lastVal;
  const sets = readSets(w), inForce = choiceOf(sets, choice), hide = new Set();
  for (const m of membership(w).values()) if (inForce.has(m.set) && inForce.get(m.set) !== m.option && m.guid) hide.add(m.guid);
  if (key !== null) { lastKey = key; lastVal = hide; }
  return hide;
}
export function countNotPrimary(w) {
  let n = 0;
  for (const s of readSets(w)) for (const o of s.options) if (!o.primary) n += o.count;
  return n;
}

// ---- edit mode: what is made while one option is edited belongs to it (the shared op() commit calls this, model-ops.js commitHooks)
let editing = null;
export const editOption = () => editing;
/** Start (set, option) or stop (no arguments) editing an option. Nothing is written; the choice lives in the browser. */
export function setEditing(set, option) { editing = set && option ? { set, option } : null; return editing; }
const FRAME = ['IFCPROJECT', 'IFCSITE', 'IFCBUILDING', 'IFCBUILDINGSTOREY'];
commitHooks.push((w, made) => {
  if (!editing || !made.length) return;
  const s = rawSets(w).get(editing.set);
  if (!s || !s.options.includes(editing.option)) return;
  const frame = new Set(FRAME.flatMap((c) => ids(w.api, w.mid, c)));
  const mem = membership(w);
  for (const g of made) {
    const id = w.productByGuid(g);
    if (id === null || id === undefined || frame.has(id) || mem.has(id)) continue;
    mark(w, id, editing.set, editing.option);
  }
});
/** The GlobalIds that belong to (set, option), for Select and the chip's count. */
export function guidsOf(w, set, option) { const out = []; for (const m of membership(w).values()) if (m.set === set && m.option === option && m.guid) out.push(m.guid); return out; }
/** The set and option of one element, or null. */
export function optionOf(w, guid) { const id = w.productByGuid(guid); return id === null || id === undefined ? null : membership(w).get(id) || null; }
/** Rename a set's option (the elements follow) and delete an option or a whole set (its elements go to the main model). One undo step each. */
export function renameOption(set, from, to) {
  const n = clean(to);
  return op((w) => {
    const s = need(w, set, from);
    if (!n) refuse('model.err.do.name');
    if (n !== from && s.options.includes(n)) refuse('model.err.do.dup');
    writeSet(w, set, { options: s.options.map((o) => (o === from ? n : o)), primary: s.primary === from ? n : s.primary });
    for (const [id, m] of membership(w)) if (m.set === set && m.option === from) mark(w, id, set, n);
    if (editing && editing.set === set && editing.option === from) editing = { set, option: n };
    return { id: project(w), ids: [] };
  });
}
export function removeOption(set, option) {
  return op((w) => {
    const s = need(w, set, option);
    if (s.options.length < 2) refuse('model.err.do.last');
    for (const [id, m] of membership(w)) if (m.set === set && m.option === option) mark(w, id, '', '');
    const rest = s.options.filter((o) => o !== option);
    writeSet(w, set, { options: rest, primary: s.primary === option ? rest[0] : s.primary });
    if (editing && editing.set === set && editing.option === option) editing = null;
    return { id: project(w), ids: [] };
  });
}
export function removeSet(set) {
  return op((w) => {
    need(w, set);
    for (const [id, m] of membership(w)) if (m.set === set) mark(w, id, '', '');
    writeSet(w, set, null);
    if (editing && editing.set === set) editing = null;
    return { id: project(w), ids: [] };
  });
}

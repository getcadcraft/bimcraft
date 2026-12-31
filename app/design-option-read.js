/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-option-read.js: what reads design options (design-options.js, which re-exports all of it, writes them). Its own file so the room
 * finder (model-slabs.js) can ask without importing the writers. No DOM.
 */
import { ids, val, readOwnPset } from './ifc-util.js';

export const SETS_PSET = 'CadCraft_DesignOptions', MEMBER_PSET = 'CadCraft_DesignOption';
export const LIMITS = { sets: 50, options: 50, name: 60, copy: 5000 };   // copy: the most elements one Duplicate takes
/** A type or style is shared by elements of every option: never a member itself. */
export const isTypeLine = (w, id) => /(TYPE|STYLE)$/i.test(w.api.GetLine(w.mid, id, false)?.constructor?.name || '');
export const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name);
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

// ---- edit mode: the option being edited lives here (a leaf file), so the editor's change list can stamp a step with it (ifc-edit.js)
let editing = null, present = null;   // present: the choice to go back to while a redo replays a step under its own
export const editOption = () => editing;
/** Start (set, option) or stop (no arguments) editing an option. Nothing is written; the choice lives in the browser. */
export function setEditing(set, option) { editing = set && option ? { set, option } : null; return editing; }
/** A rename or removal of (set, option) (option null: the whole set): the choice in force, and the one put back after a replay, follow it. */
export function followEditing(set, option, to) {
  const f = (e) => (e && e.set === set && (option === null || e.option === option) ? to : e);
  editing = f(editing); present = f(present);
}
/** Run fn (a redo) with the option a step was made in, or the main model (no stamp); the choice in force comes back, also when fn throws. */
export function replayEditing(stamp, fn) {
  const outer = present;
  present = editing;
  editing = stamp ? { set: stamp.set, option: stamp.option } : null;
  try { return fn(); } finally { editing = present; present = outer; }
}

export function rawSets(w) {
  const out = new Map(), pj = project(w);
  const ps = pj ? readOwnPset(w.api, w.mid, pj, SETS_PSET) : null;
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
    for (const h of r.RelatedObjects || []) if (!isTypeLine(w, h.value)) out.set(h.value, { guid: w.guidOf(h.value), set, option: clean(row.Option) });
  }
  return out;
}

export function readSets(w) {
  const raw = rawSets(w);
  if (!raw.size) return [];   // no sets: no element's membership needs reading (FX.1315)
  const mem = membership(w), n = new Map();
  for (const m of mem.values()) { const k = m.set + '\u0000' + m.option; n.set(k, (n.get(k) || 0) + 1); }
  return [...raw].map(([set, s]) => {
    const options = s.options.map((name) => ({ name, primary: name === s.primary, count: n.get(set + '\u0000' + name) || 0 }));
    return { set, primary: s.primary, options, count: options.reduce((a, o) => a + o.count, 0) };
  });
}

/** Set -> option in force. choice: { setName: optionName } (a view's own); anything else or an option that is gone: the primary. */
export function choiceOf(sets, choice = {}) {
  const out = new Map();
  for (const s of sets) out.set(s.set, s.options.some((o) => o.name === choice?.[s.set]) ? choice[s.set] : s.primary);
  return out;
}
/** A view's stored choice made safe: { set: option }, or null when it chooses nothing. */
export function cleanChoice(o) {
  const list = o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([k, x]) => k && typeof x === 'string' && x).slice(0, LIMITS.sets) : [];
  return list.length ? Object.fromEntries(list) : null;
}
/** Those GlobalIds as the viewer's element keys, and a sectionModel (walls, openings) without them: what a hidden wall carries goes too. */
export function hiddenInModel(w, guids, keyBase = 0) {
  const keys = new Set();
  for (const g of guids) { const id = w.productByGuid(g); if (id !== null && id !== undefined) keys.add(keyBase + id); }
  return keys;
}
export function withoutHidden(model, guids) {
  if (!guids.size) return model;
  const gone = new Set(model.walls.filter((x) => guids.has(x.guid)).map((x) => x.id));
  const keep = (o) => !guids.has(o.guid) && !gone.has(o.wall);
  return { ...model, walls: model.walls.filter((x) => !guids.has(x.guid)), openings: model.openings.filter(keep), niches: (model.niches || []).filter(keep) };
}
/** A view-only item (tag, dimension, note, detail line) that is, or points at, something in `gone`: not drawn either. */
export function itemHidden(d, gone) {
  if (!gone?.size) return false;
  return gone.has(d.guid) || [...(d.refs || []), d.ref, ...(d.walls || [])].some((r) => (typeof r === 'string' ? gone.has(r) : !!r && Object.values(r).some((v) => typeof v === 'string' && gone.has(v))));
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

/** The walls rooms are not measured with: those of an option that is not primary (rooms are stored once, so they follow the primary). */
export function roomWallsHidden(w, choice = {}) { return rawSets(w).size ? hiddenFor(w, choice) : new Set(); }

// ---- walls of two options of ONE set never meet: they are alternatives, often drawn (or duplicated) on the same line
/** `opt` of a wall row = [set, option] (readWalls, model-walls.js). */
export const rivalWalls = (a, b) => !!(a?.opt && b?.opt && a.opt[0] === b.opt[0] && a.opt[1] !== b.opt[1]);
/** The walls `wall` may be joined to and may carry along. */
export const peersOf = (walls, wall) => {
  const own = wall?.opt ? walls.filter((x) => !rivalWalls(wall, x)) : walls;
  // MW.823: a step of a stacked wall carries and is carried by the same step only (a plain wall: the lowest)
  return wall && own.some((x) => x.joinOff?.step !== undefined) ? own.filter((x) => x.guid === wall.guid || (x.joinOff?.step ?? 0) === (wall.joinOff?.step ?? 0)) : own;
};
/** Where joins are worked out: null when no two walls are rivals (the usual case), else [{ members, around }]: each option's walls with
 *  everything they may meet; main-model walls meet the walls of the primary options only (as rooms do). */
export function joinGroups(w, walls) {
  const seen = new Map();
  if (!walls.some((x) => x.opt && (seen.get(x.opt[0]) ?? seen.set(x.opt[0], x.opt[1]).get(x.opt[0])) !== x.opt[1])) return null;
  const sets = rawSets(w), groups = new Map();
  for (const x of walls) {
    const k = x.opt && sets.has(x.opt[0]) ? x.opt.join('\u0000') : '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  const main = walls.filter((x) => !x.opt || !sets.has(x.opt[0]) || sets.get(x.opt[0]).primary === x.opt[1]);
  return [...groups].map(([k, members]) => ({ members, around: k ? walls.filter((x) => !rivalWalls(members[0], x)) : main }));
}

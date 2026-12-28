/* SPDX-License-Identifier: Apache-2.0 */
/**
 * party-live.js (MW.1639): what a live session (live.js) may see of a model. Private notes never travel; with the host's tick the
 * others get only the date schedules made for every party. No DOM: node tools/live-apps-test/test-bimcraft-private.mjs.
 *
 * The file is compared line by line (cc-ifc's IfcFile), so the session is given a view of it: hidden lines do not exist for the
 * others, and a shared line (a level's containment, a set of properties) lists only what they may see. A line that comes back
 * from them gets this window's hidden entries again. Lines this window hides are never written or removed by the session.
 *
 *   const v = viewOf(file, { parties: [partyId], allOnly })   → { active, hidden: Set<id>, dates: id | null, … }
 *   shown(v, id, params) → the parameters the others see      merged(file, v, id, params) → the parameters to write here
 */
import { PARTY_RE } from './party-private.js';
import { KEEP_MARK } from './issue-package.js';

const STOP = /^IFC(LOCALPLACEMENT|GEOMETRICREPRESENTATION(SUB)?CONTEXT|OWNERHISTORY|.*STYLE.*|COLOURRGB|MATERIAL.*)$/;
/** Relations whose list may name a private note: the attribute that holds the list. */
const LISTS = { IFCRELCONTAINEDINSPATIALSTRUCTURE: 4, IFCRELDEFINESBYPROPERTIES: 4, IFCRELASSIGNSTOGROUP: 4, IFCRELAGGREGATES: 5 };
const isRef = (v) => !!v && typeof v === 'object' && typeof v.ref === 'number';
const textOf = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' && typeof v.value === 'string' ? v.value : '');
const lines = (f, type) => f.ofType(type) || [];
const refsOf = (v, out = []) => { if (Array.isArray(v)) v.forEach((x) => refsOf(x, out)); else if (isRef(v)) out.push(v.ref); else if (v && typeof v === 'object' && 'value' in v) refsOf(v.value, out); return out; };

export function viewOf(f, { parties = [], allOnly = false } = {}) {
  const hidden = new Set(), v = { hidden, dates: null, parties, allOnly, active: parties.length > 0 };
  if (!f) return v;
  const marks = new Set(), sets = new Set();
  for (const id of lines(f, 'IFCPROPERTYSINGLEVALUE')) {
    const p = f.params(id), name = textOf(p[0]);
    if (name === 'PrivateTo') { if (PARTY_RE.test(textOf(p[2]))) marks.add(id); } else if (/^notes-\d+$/.test(name) && textOf(p[2]).includes('"privateTo"')) sets.add(id);
  }
  const psets = new Set();
  for (const id of lines(f, 'IFCPROPERTYSET')) {
    const p = f.params(id), name = textOf(p[2]), has = refsOf(p[4]);
    if (name === 'CadCraft_PlanAnno' && has.some((r) => marks.has(r))) psets.add(id);
    else if (name === 'CadCraft_NoteSets') { for (const r of has) if (sets.has(r)) hidden.add(r); }
    else if (name === 'CadCraft_DateSchedules' && allOnly) v.dates = has.find((r) => textOf(f.params(r)[0]) === 'Data') ?? null;
  }
  if (!psets.size) return v;
  v.active = true;
  const defines = lines(f, 'IFCRELDEFINESBYPROPERTIES').map((id) => ({ id, p: f.params(id) }));
  const notes = new Set();
  for (const d of defines) if (psets.has(d.p[5]?.ref)) for (const r of refsOf(d.p[4])) notes.add(r);
  const walk = (start) => {
    const todo = [start];
    while (todo.length) {
      const id = todo.pop();
      if (hidden.has(id) || !f.has(id)) continue;
      hidden.add(id);
      for (const r of refsOf(f.params(id))) if (f.has(r) && !STOP.test(f.type(r))) todo.push(r);
    }
  };
  for (const id of notes) {
    if (!f.has(id)) continue;
    hidden.add(id);
    const p = f.params(id);
    if (isRef(p[5])) walk(p[5].ref);   // its own placement (what it stands on is a placement: not followed)
    if (isRef(p[6])) walk(p[6].ref);
  }
  // the note's own sets and the relations that hold nothing but private things
  for (const d of defines) {
    const related = refsOf(d.p[4]);
    if (!related.length || !related.every((r) => hidden.has(r))) continue;
    hidden.add(d.id);
    const def = d.p[5]?.ref;
    if (def === undefined || !f.has(def)) continue;
    hidden.add(def);
    for (const r of refsOf(f.params(def)[4])) hidden.add(r);
  }
  for (const [type, at] of Object.entries(LISTS)) {
    for (const id of lines(f, type)) { const list = refsOf(f.params(id)[at]); if (list.length && list.every((r) => hidden.has(r))) hidden.add(id); }
  }
  return v;
}

/** The shared lines that list one of `set`: what they show changes when those appear or go, though the lines themselves did not. */
export function listing(f, set) {
  const out = [];
  if (!set.size) return out;
  for (const [type, at] of [...Object.entries(LISTS), ['IFCPROPERTYSET', 4]]) for (const id of lines(f, type)) if (refsOf(f.params(id)[at]).some((r) => set.has(r))) out.push(id);
  return out;
}

const emptied = (s) => (s.length > KEEP_MARK.length && s.startsWith(KEEP_MARK) ? KEEP_MARK : s);
const scrub = (x, hidden) => {
  if (Array.isArray(x)) return x.filter((y) => !(isRef(y) && hidden.has(y.ref))).map((y) => scrub(y, hidden));
  if (typeof x === 'string') return emptied(x);
  if (x && typeof x === 'object' && typeof x.value === 'string') return emptied(x.value) === x.value ? x : { ...x, value: emptied(x.value) };
  return x;
};
const schedulesIn = (s) => { try { const d = JSON.parse(s); return d && Array.isArray(d.schedules) ? d : null; } catch (e) { return null; } };
const forEveryone = (v) => (s) => v.parties.length > 0 && v.parties.every((p) => (s.parties || []).includes(p));
const withText = (params, i, s) => { const out = [...params]; out[i] = typeof out[i] === 'string' ? s : { ...out[i], value: s }; return out; };

/** The parameters of line `id` as the others see them. A model with no party has nothing to keep back. */
export function shown(v, id, params) {
  if (!v.active) return params;
  const out = scrub(params, v.hidden);
  if (id !== v.dates) return out;
  const d = schedulesIn(textOf(out[2]));
  if (!d) return out;
  const stays = d.schedules.filter(forEveryone(v)), names = new Set(stays.map((s) => s.name));
  return withText(out, 2, JSON.stringify({ ...d, schedules: stays, notes: (d.notes || []).filter((n) => (n.schedules || []).every((x) => names.has(x))) }));
}

/** The parameters that came from the others, with what this window keeps to itself put back. */
export function merged(f, v, id, params) {
  if (!v.active || !f.has(id)) return params;
  const was = f.params(id);
  let out = params.map((x, i) => {
    if (Array.isArray(x) && Array.isArray(was[i])) {
      const have = new Set(refsOf(x));
      const mine = was[i].filter((y) => isRef(y) && v.hidden.has(y.ref) && !have.has(y.ref));
      return mine.length ? [...x, ...mine] : x;
    }
    if (textOf(x) === KEEP_MARK && textOf(was[i]).startsWith(KEEP_MARK)) return was[i];
    return x;
  });
  if (id === v.dates) {
    const theirs = schedulesIn(textOf(out[2])), mine = schedulesIn(textOf(was[2]));
    if (theirs && mine) {
      const have = new Set(theirs.schedules.map((s) => s.id));
      out = withText(out, 2, JSON.stringify({ ...theirs, schedules: [...theirs.schedules, ...mine.schedules.filter((s) => !forEveryone(v)(s) && !have.has(s.id))] }));
    }
  }
  return out;
}
/** A line of a shared list that the others removed: what is left of it here, or null when nothing of it is private. */
export function remainder(f, v, id) {
  if (!v.active || !f.has(id)) return null;
  let kept = false;
  const out = f.params(id).map((x) => {
    if (!Array.isArray(x)) return x;
    const mine = x.filter((y) => isRef(y) && v.hidden.has(y.ref));
    if (!mine.length) return x;
    kept = true;
    return mine;
  });
  return kept ? out : null;
}

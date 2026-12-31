// SPDX-License-Identifier: Apache-2.0
// Property sets of your own (MW.497): the IFC side of own-psets.js. Takes the change list the model returns and writes it with a
// ModelWriter (so it is journaled: one undo step), and reads the project's list and what each element carries back.
// Every element gets its own instance of a set (its own IfcPropertySet and relation, own property lines): never a shared one.
// The project's list is kept in the file as one property of a set on the IfcProject, so a reopened file knows which sets are ours.
import { ids, val, deleteLine } from './ifc-util.js';
import { IFC_TYPE } from './own-psets.js';

export const LIST_PSET = 'CadCraft_OwnSets', LIST_PROP = 'Definition';
const TYPE_OF = new Set(Object.values(IFC_TYPE));

const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;

/** The project's list of own sets stored in the file ({ sets: [] } when there is none). */
export function readList(w) {
  const pid = projectId(w);
  const raw = pid === null ? null : w.readPset(pid, LIST_PSET)?.[LIST_PROP];
  if (!raw) return { sets: [] };
  try { const p = JSON.parse(raw); return p && Array.isArray(p.sets) ? p : { sets: [] }; } catch (e) { return { sets: [] }; }
}

/** Write the list (inside a journaled run). */
export function writeList(w, project) {
  const pid = projectId(w);
  if (pid === null) throw Object.assign(new Error('no project'), { key: 'ops.err.noproject' });   // i18n-ignore: internal text; the key words it for the person
  w.upsertPset(pid, LIST_PSET, [[LIST_PROP, 'IFCTEXT', JSON.stringify({ sets: project.sets })]]);
}

/** What the elements carry of the project's own sets → [{ guid, sets: { Set: { Field: value } } }]. */
export function readHolders(w, project) {
  const own = new Map((project?.sets || []).map((s) => [s.name.toLowerCase(), s.name]));
  const out = new Map();
  if (!own.size) return [];
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const d = r.RelatingPropertyDefinition?.value;
    const ps = d ? w.api.GetLine(w.mid, d, false) : null;
    const name = ps && String(val(ps.Name) ?? '').toLowerCase();
    if (!name || !own.has(name) || !ps.HasProperties) continue;
    const vals = {};
    for (const h of ps.HasProperties) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name) vals[val(p.Name)] = val(p.NominalValue); }
    for (const h of r.RelatedObjects || []) {
      const g = w.guidOf(h.value);
      if (!g) continue;
      if (!out.has(g)) out.set(g, { guid: g, sets: {} });
      out.get(g).sets[own.get(name)] = vals;
    }
  }
  return [...out.values()];
}

const SPATIAL = new Set(['IFCPROJECT', 'IFCSITE', 'IFCBUILDING', 'IFCBUILDINGSTOREY', 'IFCSPACE', 'IFCOPENINGELEMENT']);
/** The groups a set can be put on at once: every product of one category (its IFC class), and every product of one type. → { categories: [{ name, guids }], types: [{ name, guids }] } */
export function readScopes(w) {
  const cats = new Map(), types = new Map();
  const guidOf = new Map();
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCPRODUCT', true); } catch (e) { list = []; }
  for (const id of list) {
    const l = w.api.GetLine(w.mid, id, false);
    const g = l && val(l.GlobalId);
    if (!g) continue;
    const cls = String(w.api.GetNameFromTypeCode(l.type) || '').toUpperCase();
    if (!cls || SPATIAL.has(cls)) continue;
    guidOf.set(id, g);
    if (!cats.has(cls)) cats.set(cls, []);
    cats.get(cls).push(g);
  }
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const ty = r?.RelatingType?.value ? w.api.GetLine(w.mid, r.RelatingType.value, false) : null;
    const name = ty ? String(val(ty.Name) ?? '').trim() : '';
    if (!name) continue;
    const gs = (r.RelatedObjects || []).map((h) => guidOf.get(h.value)).filter(Boolean);
    if (!gs.length) continue;
    if (!types.has(name)) types.set(name, []);
    types.get(name).push(...gs);
  }
  const out = (m) => [...m].map(([name, guids]) => ({ name, guids })).sort((a, b) => a.name.localeCompare(b.name));
  return { categories: out(cats), types: out(types) };
}

/** Indexes read once per apply: which relations use a property set, how many sets use each property line, and which sets a type lists. */
function index(w) {
  const rels = new Map(), refs = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const d = w.api.GetLine(w.mid, rid, false).RelatingPropertyDefinition?.value;
    if (d) { if (!rels.has(d)) rels.set(d, []); rels.get(d).push(rid); }
  }
  for (const sid of ids(w.api, w.mid, 'IFCPROPERTYSET')) for (const h of w.api.GetLine(w.mid, sid, false).HasProperties || []) refs.set(h.value, (refs.get(h.value) || 0) + 1);
  const types = new Set(ids(w.api, w.mid, 'IFCTYPEOBJECT', true).flatMap((ty) => (w.api.GetLine(w.mid, ty, false).HasPropertySets || []).map((h) => h.value)));
  return { rels, refs, types };
}

/** The element's own instance of the set called `name` (never shared): copies the set and its properties when others use it or a type lists it. → { def, rel } or null. */
function own(w, ix, id, name) {
  const found = w.defNamed(id, name);
  if (!found) return null;
  const relLines = (ix.rels.get(found.def) || []).map((r) => w.api.GetLine(w.mid, r, false));
  const others = relLines.reduce((n, r) => n + (r.RelatedObjects || []).filter((h) => h.value !== id).length, 0);
  const shared = others > 0 || relLines.length > 1 || ix.types.has(found.def) || (found.line.HasProperties || []).some((h) => (ix.refs.get(h.value) || 0) > 1);
  if (!shared) return { def: found.def, rel: found.rel };
  const rows = [];
  for (const h of found.line.HasProperties || []) {
    const p = w.api.GetLine(w.mid, h.value, false);
    if (p?.Name) rows.push(w.H(w.make('IFCPROPERTYSINGLEVALUE', w.T('IFCIDENTIFIER', val(p.Name)), p.Description ?? null, p.NominalValue ?? null, p.Unit ?? null)));
  }
  const ps = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L(name), null, rows);
  const rel = w.relate(id, ps);
  unrelate(w, found.rel, id);
  w._defs = null;
  ix.rels.set(ps, [rel]);
  return { def: ps, rel };
}

/** Delete one line (journaled, so undo writes it back). Never walks into what the line points at. */
const erase = (w, id) => { w.touch(id); deleteLine(w.api, w.mid, id); };

/** Take the element out of a relation (delete the relation when it was the only one in it). */
function unrelate(w, relId, id) {
  const r = w.touch(relId);
  const rest = (r.RelatedObjects || []).filter((h) => h.value !== id);
  if (!rest.length) deleteLine(w.api, w.mid, relId);   // touched above, so undo writes it back
  else { r.RelatedObjects = rest; w.write(r); }
}

/** Apply a change list (guid-named elements) inside a journaled run; `w` is a ModelWriter. → { touched: n } */
export function applyChanges(w, changes) {
  const ix = index(w);
  let touched = 0;
  const idOf = new Map();
  const el = (g) => { if (!idOf.has(g)) idOf.set(g, w.productByGuid(g)); return idOf.get(g); };
  for (const c of changes) {
    const id = el(c.guid);
    if (id === null || id === undefined) continue;
    if (c.op === 'put') {
      if (!TYPE_OF.has(c.type)) throw new Error('Unknown type ' + c.type);   // i18n-ignore: cannot happen: types come from IFC_TYPE; developer text
      const mine = own(w, ix, id, c.set);   // makes the element's own copy first when the set is shared
      const had = !!mine;
      w.upsertPset(id, c.set, [[c.prop, c.type, c.value]]);
      if (!had) { const d = w.defNamed(id, c.set); if (d) ix.rels.set(d.def, [d.rel]); }
      touched++;
    } else if (c.op === 'rename') {
      const mine = own(w, ix, id, c.set);
      if (!mine) continue;
      const ps = w.api.GetLine(w.mid, mine.def, false);
      for (const h of ps.HasProperties || []) {
        const p = w.api.GetLine(w.mid, h.value, false);
        if (p?.Name && val(p.Name) === c.prop) { const q = w.touch(h.value); q.Name = w.T('IFCIDENTIFIER', c.to); w.write(q); touched++; }
      }
    } else if (c.op === 'drop') {
      const found = w.defNamed(id, c.set);
      if (!found) continue;
      if (c.prop === undefined) {   // the whole set from this element
        const shared = ix.types.has(found.def) || (ix.rels.get(found.def) || []).length > 1 || (w.api.GetLine(w.mid, found.rel, false).RelatedObjects || []).length > 1;
        if (shared) unrelate(w, found.rel, id);
        else {
          for (const h of found.line.HasProperties || []) if ((ix.refs.get(h.value) || 0) < 2) erase(w, h.value);   // a value that another set has too stays
          erase(w, found.rel); erase(w, found.def);
        }
        w._defs = null;
        touched++;
      } else {
        const mine = own(w, ix, id, c.set);
        const ps = w.touch(mine.def);
        const keep = [], gone = [];
        for (const h of ps.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); (p?.Name && val(p.Name) === c.prop ? gone : keep).push(h); }
        if (!gone.length) continue;
        ps.HasProperties = keep; w.write(ps);
        for (const h of gone) if ((ix.refs.get(h.value) || 0) <= 1) erase(w, h.value);
        touched++;
      }
    }
  }
  return { touched };
}

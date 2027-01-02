// SPDX-License-Identifier: Apache-2.0
// Property sets of your own (MW.497): the IFC side of own-psets.js. Takes the change list the model returns and writes it with a
// ModelWriter (so it is journaled: one undo step), and reads the project's list and what each element carries back.
// Every element gets its own instance of a set (its own IfcPropertySet and relation, own property lines): never a shared one.
// The project's list is kept in the file as one property of a set on the IfcProject, so a reopened file knows which sets are ours.
import { ids, val } from './ifc-util.js';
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
  const read = new Map();   // set → its name in the list and its values, null when it is none of them
  const valuesOf = (def) => {
    if (!read.has(def)) {
      const ps = w.api.GetLine(w.mid, def, false), name = own.get(String(val(ps?.Name) ?? '').toLowerCase()), vals = [];
      if (name && ps.HasProperties) for (const h of ps.HasProperties) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name) vals.push([val(p.Name), val(p.NominalValue)]); }
      read.set(def, name && ps.HasProperties ? { name, vals } : null);
    }
    return read.get(def);
  };
  const elements = new Set(ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES').flatMap((rid) => (w.api.GetLine(w.mid, rid, false).RelatedObjects || []).map((h) => h.value)));
  for (const id of elements) for (const { def } of w.allDefs(id)) {
    const set = valuesOf(def), g = set && w.guidOf(id);
    if (!g) continue;
    if (!out.has(g)) out.set(g, { guid: g, sets: {} });
    const at = (out.get(g).sets[set.name] ||= {});
    for (const [k, v] of set.vals) if ((at[k] ?? '') === '') at[k] = v;   // two sets of one name: the value an edit writes (setWith)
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

/** Apply a change list (guid-named elements) inside a journaled run; `w` is a ModelWriter. → { touched: n } */
export function applyChanges(w, changes) {
  let touched = 0;
  const idOf = new Map();
  const el = (g) => { if (!idOf.has(g)) idOf.set(g, w.productByGuid(g)); return idOf.get(g); };
  for (const c of changes) {
    const id = el(c.guid);
    if (id === null || id === undefined) continue;
    if (c.op === 'put') {
      if (!TYPE_OF.has(c.type)) throw new Error('Unknown type ' + c.type);   // i18n-ignore: cannot happen: types come from IFC_TYPE; developer text
      w.putValues(id, c.set, [[c.prop, c.type, c.value]]);
      touched++;
    } else if (c.op === 'rename') {
      if (w.renameProp(id, c.set, c.prop, c.to)) touched++;
    } else if (c.op === 'drop') {
      const whole = c.prop === undefined;   // the whole set from this element, or one property
      const find = () => { const d = w.setWith(id, c.set, c.prop); return d && (whole || d.prop) ? d : null; };
      if (find()) touched++;
      for (let d; (d = find());) { if (whole) w.dropDef(id, d.def); else w.dropValue(w.ownDef(id, d.def), d.prop); }
    }
  }
  return { touched };
}

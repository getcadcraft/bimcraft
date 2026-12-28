/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: counts only; share-ui.js puts them in words. */
/**
 * share-strip.js (MW.1680): leave out of a COPY of the model what a person who only looks does not need. DOM-free. The open model is
 * never touched (this opens its own copy of the bytes).
 *
 *   stripForViewer({ WebIFC, api }, bytes) → { bytes, left: { steps, copies, notes, types, materials, pictures } }
 *
 *   steps      tool steps kept in the file (step-journal.js), removed
 *   copies     earlier model copies kept with issues (party-copy.js does it), emptied
 *   notes      notes private to a party and note sets (party-copy.js), removed
 *   types      types no element uses, with what only they used
 *   materials  materials nothing is made of, with what only they used
 *   pictures   pictures kept in the file above PICTURE_LIMIT, replaced by one dot
 */
import { IfcFile } from './ifc/model.js';
import { copyFor } from './party-copy.js';
import { JOURNAL_PSET } from './step-journal.js';

export const PICTURE_LIMIT = 32 * 1024;
const DOT_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const DOT_URL = 'data:image/png;base64,' + DOT_PNG_B64;
const DOT_HEX = '0' + [...atob(DOT_PNG_B64)].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Entities that only say something about another one (its inverse side): they go when what they speak of goes. */
const ABOUT = new Set(['IFCSTYLEDITEM', 'IFCMATERIALDEFINITIONREPRESENTATION', 'IFCMATERIALPROPERTIES', 'IFCEXTENDEDMATERIALPROPERTIES', 'IFCGENERALMATERIALPROPERTIES', 'IFCMECHANICALMATERIALPROPERTIES', 'IFCTHERMALMATERIALPROPERTIES', 'IFCOPTICALMATERIALPROPERTIES', 'IFCMATERIALCLASSIFICATIONRELATIONSHIP', 'IFCPRESENTATIONLAYERASSIGNMENT', 'IFCPRESENTATIONLAYERWITHSTYLE', 'IFCSHAPEASPECT']);
/** Relations with a list of things: an unused thing is taken off the list, and the relation goes when the list is empty. */
const LISTS = { IFCRELDECLARES: 'RelatedDefinitions', IFCRELDEFINESBYPROPERTIES: 'RelatedObjects', IFCRELASSOCIATESMATERIAL: 'RelatedObjects', IFCRELASSOCIATESCLASSIFICATION: 'RelatedObjects', IFCRELASSOCIATESDOCUMENT: 'RelatedObjects', IFCRELASSOCIATESLIBRARY: 'RelatedObjects', IFCPRESENTATIONLAYERASSIGNMENT: 'AssignedItems', IFCPRESENTATIONLAYERWITHSTYLE: 'AssignedItems' };
const MATERIALS = ['IFCMATERIAL', 'IFCMATERIALLIST', 'IFCMATERIALLAYERSET', 'IFCMATERIALPROFILESET', 'IFCMATERIALCONSTITUENTSET'];
/** Things that are never removed as a leftover, whoever stops naming them. */
const KEEP = ['IFCPRODUCT', 'IFCSPATIALSTRUCTUREELEMENT', 'IFCPROJECT', 'IFCCONTEXT', 'IFCOWNERHISTORY', 'IFCREPRESENTATIONCONTEXT', 'IFCUNITASSIGNMENT', 'IFCTYPEOBJECT', 'IFCRELATIONSHIP'];

const refsIn = (v, out) => {
  if (!v || typeof v !== 'object') return out;
  if (Array.isArray(v)) { for (const x of v) refsIn(x, out); return out; }
  if (v.ref !== undefined) out.push(v.ref);
  else if (v.typed !== undefined) refsIn(v.value, out);
  return out;
};

function pruner(f) {
  const refs = new Map();   // id → Set of the lines naming it (kept up to date as lines go)
  for (const id of f.ids()) for (const r of refsIn(f.params(id) || (f.complex(id) || []).map((q) => q.params), [])) { let s = refs.get(r); if (!s) refs.set(r, (s = new Set())); s.add(id); }
  const is = (type, up) => !!type && f.schema.isA(type, up);
  const listIndex = (type) => { const n = LISTS[type]; const e = n && f.schema.entity(type); return e ? e.index.get(n) : undefined; };
  const queue = [];

  /** Remove one line, and queue what it named. */
  function remove(id) {
    if (!f.has(id)) return;
    const named = [...new Set(refsIn(f.params(id) || (f.complex(id) || []).map((q) => q.params), []))];
    const namers = [...(refs.get(id) || [])];
    f.remove(id);
    for (const r of named) refs.get(r)?.delete(id);
    refs.delete(id);
    for (const n of namers) detach(n, id);
    for (const r of named) queue.push(r);
  }
  /** `from` named `gone`: take it off `from`'s list, or remove `from` when it only spoke about it. */
  function detach(from, gone) {
    const type = f.type(from);
    if (!type) return;
    const k = listIndex(type);
    if (k !== undefined) {
      const p = [...f.params(from)];
      if (Array.isArray(p[k]) && p[k].some((x) => x?.ref === gone)) {
        p[k] = p[k].filter((x) => x?.ref !== gone);
        if (p[k].length) f.set(from, type, p); else remove(from);
        return;
      }
    }
    if (ABOUT.has(type) || type.startsWith('IFCREL')) remove(from);
  }
  /** Lines nothing names any more (apart from what only speaks about them) go with what only they named. */
  function sweep() {
    while (queue.length) {
      const id = queue.pop(), type = f.type(id);
      if (!type || KEEP.some((up) => is(type, up)) || ABOUT.has(type)) continue;
      const namers = [...(refs.get(id) || [])].filter((n) => f.has(n));
      if (namers.every((n) => ABOUT.has(f.type(n)))) remove(id);
    }
  }
  return { refs, remove, sweep, is };
}

/** The unused types and materials of the file: → { types, materials } counts; the lines are removed. */
function unused(f) {
  const P = pruner(f);
  const count = { types: 0, materials: 0 };
  const typed = f.inverse('IFCRELDEFINESBYTYPE', 'RelatingType');
  const listed = new Set(Object.keys(LISTS));
  const free = (id) => [...(P.refs.get(id) || [])].every((n) => !f.has(n) || listed.has(f.type(n)) || ABOUT.has(f.type(n)));
  for (const id of [...f.ofType('IFCTYPEOBJECT', true)]) if (f.has(id) && !typed.has(id) && free(id)) { P.remove(id); count.types++; }
  P.sweep();
  const associated = f.inverse('IFCRELASSOCIATESMATERIAL', 'RelatingMaterial');
  const freeMaterial = (id) => !associated.has(id) && [...(P.refs.get(id) || [])].every((n) => !f.has(n) || ABOUT.has(f.type(n)));
  // a set is looked at before the materials in it, so those become free when the set goes
  for (const t of [...MATERIALS].reverse()) for (const id of [...f.ofType(t)]) if (f.has(id) && freeMaterial(id)) { P.remove(id); count.materials++; P.sweep(); }
  return count;
}

/** The tool steps kept in the model (the property set on the project): → how many, removed. */
function steps(f) {
  const P = pruner(f);
  let n = 0;
  for (const id of [...f.ofType('IFCPROPERTYSET')]) {
    if (f.attr(id, 'Name') !== JOURNAL_PSET) continue;
    n += (f.attr(id, 'HasProperties') || []).length;
    for (const rel of [...(P.refs.get(id) || [])]) if (f.has(rel) && f.type(rel) === 'IFCRELDEFINESBYPROPERTIES') P.remove(rel);
    P.remove(id);
  }
  P.sweep();
  return n;
}

/** Pictures above the limit, as data URLs in a text value or as the bytes of a texture, become one dot. → how many. */
function pictures(f) {
  let n = 0;
  const swap = (v) => {
    if (typeof v === 'string') { if (v.length > PICTURE_LIMIT && v.startsWith('data:image/')) { n++; return DOT_URL; } return v; }
    if (Array.isArray(v)) return v.map(swap);
    if (v && v.typed !== undefined) { const to = swap(v.value); return to === v.value ? v : { typed: v.typed, value: to }; }
    return v;
  };
  for (const id of [...f.ids()]) {
    const type = f.type(id), p = f.params(id);
    if (!p) continue;
    const before = n;
    let next = p.map(swap);
    if (type === 'IFCBLOBTEXTURE') next = next.map((v) => { if (v && v.bin !== undefined && v.bin.length > PICTURE_LIMIT * 2) { n++; return { bin: DOT_HEX }; } return v; });
    if (n !== before) f.set(id, type, next);
  }
  return n;
}

export function stripForViewer({ WebIFC, api }, bytes) {
  const first = copyFor({ WebIFC, api }, bytes, '', { schedules: 'all' });
  const f = IfcFile.open(first.bytes);
  const left = { steps: steps(f), copies: first.left.keptCopies, notes: first.left.planNotes.length + first.left.noteSets.length };
  Object.assign(left, unused(f));
  left.pictures = pictures(f);
  return { bytes: f.dirty ? f.save() : first.bytes, left };
}

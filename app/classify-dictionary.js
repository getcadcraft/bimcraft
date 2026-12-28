/* SPDX-License-Identifier: Apache-2.0 */
/**
 * classify-dictionary.js — a data dictionary's class on the model: no DOM, no network (the answers come in from classify/dictionary-client.js).
 *
 *   setDictionaryClass(guids, { dictionary: { name, version, organization, uri }, entry: { code, name, uri } }) → op   one undo step
 *   addDictionaryProperties(guids, { dictionary, properties }) → op     the class's properties under their property sets, empty or with the
 *       entry's default; a property the element (or its type) already has is left as it is. With allowed values: an enumerated value and its
 *       IfcPropertyEnumeration (the Properties panel offers them as a pick list). IFC2X3 cannot hold an empty enumerated value: without a
 *       default it is written as an empty single value there.
 *   propertyType(p) → IFC value type name · setNameOf(p, dictionary) · propertyName(p) · SKIP_SET
 */
import { op } from './model-ops.js';
import { setDictionaryCode, classificationIndex, anyByGuid } from './classify-model.js';
import { val } from './ifc-util.js';
import { closeProposals, DICTIONARY } from './classify-propose.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
export const SKIP_SET = 'Attributes';   // the dictionary's word for an entity's own attributes (GlobalId, Name): they are not properties
export const setNameOf = (p, dictionary) => String(p.set || dictionary?.name || 'Dictionary').slice(0, 255);
/** The name a property is written under: in a standard set (Pset_…, Qto_…) other software reads it by its code (FireRating), not by the words shown (Fire Rating). */
export const propertyName = (p) => (/^(Pset|Qto)_/.test(p.set || '') && /^[A-Za-z][A-Za-z0-9]*$/.test(p.code || '') ? p.code : p.name);
const PLAIN = { ifctext: 'IFCTEXT', ifclabel: 'IFCLABEL', ifcidentifier: 'IFCIDENTIFIER', ifcboolean: 'IFCBOOLEAN', ifclogical: 'IFCBOOLEAN', ifcinteger: 'IFCINTEGER', ifcreal: 'IFCREAL' };
const BY_DATA = { boolean: 'IFCBOOLEAN', integer: 'IFCINTEGER', real: 'IFCREAL', string: 'IFCLABEL', character: 'IFCLABEL', time: 'IFCLABEL' };
/** The IFC value type a property is written as. A measure with a unit is written as a plain number (the unit is said in its description), so no figure is silently read in the project's units. */
export function propertyType(p) {
  const named = PLAIN[String(p.ifcType || '').toLowerCase()];
  return named || BY_DATA[String(p.dataType || '').toLowerCase()] || 'IFCLABEL';
}
const PRETTY = { IFCTEXT: 'IfcText', IFCLABEL: 'IfcLabel', IFCIDENTIFIER: 'IfcIdentifier', IFCBOOLEAN: 'IfcBoolean', IFCINTEGER: 'IfcInteger', IFCREAL: 'IfcReal' };
/** The value of a default, or null when it cannot be read as the type. */
function parsed(type, text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (type === 'IFCBOOLEAN') return /^(true|yes|1)$/i.test(s) ? true : /^(false|no|0)$/i.test(s) ? false : null;
  if (type === 'IFCINTEGER') { const n = Number(s); return Number.isInteger(n) ? n : null; }
  if (type === 'IFCREAL') { const n = Number(s); return Number.isFinite(n) ? n : null; }
  return s;
}

export function setDictionaryClass(guids, { dictionary, entry } = {}) {
  const list = [...new Set(guids || [])];
  return op((w) => {
    if (!list.length) refuse('model.err.gone');
    const find = anyByGuid(w);
    let ix = classificationIndex(w);
    const out = [];
    for (const g of list) {
      const id = find(g);
      if (!id) refuse('model.err.gone');
      if (setDictionaryCode(w, id, dictionary, entry, { ix })) ix = classificationIndex(w);
      out.push(id);
    }
    closeProposals(w, list, DICTIONARY);   // a class given by hand ends the proposals waiting for those elements
    return { id: out[0] ?? null, ids: out };
  });
}

/** The names of the properties an element already has, by set, its type's too. */
function haveOf(w, id, typeOf) {
  const have = new Map();
  const read = (set) => {
    const name = String(val(set?.Name) ?? '');
    if (!name) return;
    if (!have.has(name)) have.set(name, new Set());
    for (const h of set.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name) have.get(name).add(String(val(p.Name))); }
  };
  for (const d of w.defs(id)) read(w.api.GetLine(w.mid, d.def, false));
  const t = typeOf.get(id);
  if (t) for (const h of w.api.GetLine(w.mid, t, false)?.HasPropertySets || []) read(w.api.GetLine(w.mid, h.value, false));
  return have;
}

export function addDictionaryProperties(guids, { dictionary, properties } = {}) {
  const list = [...new Set(guids || [])];
  const wanted = (properties || []).filter((p) => p && p.name && p.set !== SKIP_SET).slice(0, 500);
  return op((w) => {
    if (!list.length) refuse('model.err.gone');
    if (!wanted.length) refuse('classify.err.noprops');
    const find = anyByGuid(w), typeOf = classificationIndex(w).typeOf, enums = new Map();
    const id_ = (v) => w.T('IFCIDENTIFIER', String(v).slice(0, 255));
    const enumLine = (p, type) => {
      const key = propertyName(p) + '\u0000' + p.allowed.join('\u0000');
      if (!enums.has(key)) enums.set(key, w.make('IFCPROPERTYENUMERATION', w.L(propertyName(p)), p.allowed.map((v) => w.T(type, v)), null));
      return enums.get(key);
    };
    const line = (p) => {
      let type = propertyType(p);
      const list_ = type !== 'IFCBOOLEAN' && p.allowed?.length ? p.allowed : null;
      if (list_) type = 'IFCLABEL';
      const value = parsed(type, p.predefined);
      const picked = list_ && value !== null && list_.includes(value) ? value : null;
      if (list_ && (w.v4 || picked !== null)) return w.make('IFCPROPERTYENUMERATEDVALUE', id_(propertyName(p)), null, picked === null ? null : [w.T(type, picked)], w.H(enumLine(p, type)));
      const about = (value === null ? 'Data type: ' + PRETTY[type] : '') + (p.unit ? (value === null ? '. ' : '') + 'Unit: ' + p.unit : '');   // i18n-ignore: words written into the file, the same in every language
      return w.make('IFCPROPERTYSINGLEVALUE', id_(propertyName(p)), w.X(about), value === null ? null : w.T(type, value), null);
    };
    const out = [];
    let added = 0;
    for (const g of list) {
      const id = find(g);
      if (!id) refuse('model.err.gone');
      const have = haveOf(w, id, typeOf), bySet = new Map();
      for (const p of wanted) {
        const set = setNameOf(p, dictionary), mine = bySet.get(set) || new Map(), name = propertyName(p);
        if (have.get(set)?.has(name) || mine.has(name)) continue;
        mine.set(name, p); bySet.set(set, mine);
      }
      for (const [set, props] of bySet) {
        const made = [...props.values()].map((p) => w.H(line(p)));
        added += made.length;
        // the element's own set of that name takes them when it is its alone; one shared with other elements is left to them
        const d = w.defNamed(id, set);
        const shared = d && (w.api.GetLine(w.mid, d.rel, false)?.RelatedObjects || []).length > 1;
        if (d && !shared) { const s = w.touch(d.def); s.HasProperties = [...(s.HasProperties || []), ...made]; w.write(s); }
        else w.relateDef(id, w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L(set), null, made));
      }
      out.push(id);
    }
    if (!added) refuse('classify.err.haveprops');
    return { id: out[0] ?? null, ids: out, added };
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-export-tidy.js — the last pass over an IFC file BimCraft hands to someone else (Save as IFC, and the packages that carry the IFC:
 * handover, permit, issue sets). No DOM: tools/bimcraft-test/export-tidy-test.mjs runs it in Node. 0.12 (#1984, #1986, #1987).
 *
 * It reads the saved bytes again with cc-ifc (ifc/model.js), so the open model is never changed (the tools keep reading what they wrote),
 * and mends what strict readers and IfcOpenShell's validator refuse:
 *   1. a typed value at an attribute that is not a SELECT is written bare: Tag = IFCLABEL('B-1') → 'B-1' (#1986). The writer no longer
 *      makes these (ifc/api.js); this mends lines written by 0.10 and earlier that are still in the file.
 *   2. an occurrence whose type already says its PredefinedType leaves its own empty (buildingSMART rule OJT001: walls, doors, windows,
 *      plumbing fixtures, equipment… #1984, #1987). Only when the two agree or the occurrence says NOTDEFINED: an occurrence that says
 *      something else than its type (a slab drawn as a roof with a floor type) keeps its own value, as the information would be lost.
 *   3. an IfcProductDefinitionShape no product (and no shape aspect) uses is dropped, with its representations when nothing else uses
 *      them (its inverse ShapeOfProduct must hold at least one product; #1984).
 *
 *   4. a type object named in an IfcRelDefinesByProperties gets that set in its own HasPropertySets instead (IFC4's rule on RelatedObjects).
 *
 *   tidyForExport(bytes) → { bytes, changed: { typed, predefined, orphans, typeSets } }   the same bytes back when nothing needed mending
 */
import { IfcFile } from './ifc/model.js';

const isRef = (v) => v && typeof v === 'object' && !Array.isArray(v) && v.ref !== undefined;

/** Lines whose text holds a typed value outside a string ("(IFCLABEL(" or ",IFCLABEL("): the only ones worth parsing for step 1. */
function* typedLines(f) {
  const ix = f.ix, b = f.bytes;
  for (let i = 0; i < ix.count; i++) {
    if (ix.types[i] === 0) continue;   // complex instances: left as they are
    let str = false;
    for (let k = ix.starts[i] + 1, e = ix.ends[i]; k < e - 3; k++) {
      const c = b[k];
      if (c === 0x27) { str = !str; continue; }
      if (!str && c === 0x49 && b[k + 1] === 0x46 && b[k + 2] === 0x43 && (b[k - 1] === 0x28 || b[k - 1] === 0x2c)) { yield ix.ids[i]; break; }
    }
  }
}

/** The value with every typed value at a non-SELECT position made bare; the same object when nothing changed. */
function bare(v, t) {
  if (Array.isArray(v)) {
    let out = null;
    v.forEach((x, k) => { const y = bare(x, t); if (y !== x) { out ||= v.slice(); out[k] = y; } });
    return out || v;
  }
  if (v && typeof v === 'object' && v.typed !== undefined && t.base !== 'S') return v.value;
  return v;
}

export function tidyForExport(bytes) {
  const changed = { typed: 0, predefined: 0, orphans: 0, typeSets: 0 };
  let f;
  try { f = IfcFile.open(bytes); } catch (e) { return { bytes, changed }; }
  const s = f.schema;

  // 1. typed values where the schema has none
  for (const id of typedLines(f)) {
    const type = f.type(id), ent = s.entity(type), p = f.params(id);
    if (!ent || !p) continue;
    let out = null;
    ent.attrs.forEach((a, k) => { if (k < p.length) { const y = bare(p[k], a.t); if (y !== p[k]) { out ||= p.slice(); out[k] = y; } } });
    if (out) { f.set(id, type, out); changed.typed++; }
  }

  // 2. PredefinedType said by the type: the occurrence's left empty
  for (const rid of f.ofType('IFCRELDEFINESBYTYPE')) {
    const objs = f.attr(rid, 'RelatedObjects'), typeRef = f.attr(rid, 'RelatingType');
    if (!isRef(typeRef) || !Array.isArray(objs)) continue;
    const tpt = f.attr(typeRef.ref, 'PredefinedType')?.enum;
    if (!tpt || tpt === 'NOTDEFINED') continue;
    for (const o of objs) {
      if (!isRef(o)) continue;
      const type = f.type(o.ref), ent = type && s.entity(type), k = ent?.index.get('PredefinedType');
      if (k === undefined) continue;
      const p = f.params(o.ref), own = p?.[k]?.enum;
      if (!own || (own !== tpt && own !== 'NOTDEFINED')) continue;
      const out = p.slice(); out[k] = null;
      f.set(o.ref, type, out);
      changed.predefined++;
    }
  }

  // 3. shapes no product uses
  const used = new Set();
  for (const [target] of f.inverse('IFCPRODUCT', 'Representation')) used.add(target);
  if (s.has('IFCSHAPEASPECT')) for (const [target] of f.inverse('IFCSHAPEASPECT', 'PartOfProductDefinitionShape')) used.add(target);
  const orphans = f.ofType('IFCPRODUCTDEFINITIONSHAPE').filter((id) => !used.has(id));
  if (orphans.length) {
    const gone = new Set(orphans);
    const reps = [];
    for (const id of orphans) for (const r of f.attr(id, 'Representations') || []) if (isRef(r)) reps.push(r.ref);
    const refs = f.refIndex();
    for (const id of orphans) { f.remove(id); changed.orphans++; }
    for (const r of new Set(reps)) if ((refs.get(r) || []).every((from) => gone.has(from))) f.remove(r);
  }

  // 4. a type object's property set belongs in its HasPropertySets, not in an IfcRelDefinesByProperties (IFC4 rule on RelatedObjects;
  //    IFC2X3 allows only objects there)
  for (const rid of f.ofType('IFCRELDEFINESBYPROPERTIES')) {
    const objs = f.attr(rid, 'RelatedObjects'), def = f.attr(rid, 'RelatingPropertyDefinition');
    if (!Array.isArray(objs) || !isRef(def)) continue;
    const types = objs.filter((o) => isRef(o) && f.type(o.ref) && s.isA(f.type(o.ref), 'IFCTYPEOBJECT'));
    if (!types.length) continue;
    for (const o of types) {
      const type = f.type(o.ref), ent = s.entity(type), k = ent.index.get('HasPropertySets'), p = f.params(o.ref);
      if (k === undefined || !p) continue;
      const have = Array.isArray(p[k]) ? p[k] : [];
      if (!have.some((h) => isRef(h) && h.ref === def.ref)) { const out = p.slice(); out[k] = [...have, { ref: def.ref }]; f.set(o.ref, type, out); }
    }
    const keep = objs.filter((o) => !types.includes(o));
    if (keep.length) { const rt = f.type(rid), k = s.entity(rt).index.get('RelatedObjects'), p = f.params(rid).slice(); p[k] = keep; f.set(rid, rt, p); }
    else f.remove(rid);
    changed.typeSets += types.length;
  }

  if (!changed.typed && !changed.predefined && !changed.orphans && !changed.typeSets) return { bytes, changed };
  return { bytes: f.save(), changed };
}

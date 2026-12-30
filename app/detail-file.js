/* SPDX-License-Identifier: Apache-2.0 */
/**
 * detail-file.js — a callout's elements written to an IFC file of their own, to be detailed in another file (FX.854). DOM-free:
 * node tests/bin/test-bimcraft-detail-file.mjs.
 *
 *   elementsInBox(elements, { crop: [x0, y0, x1, y1], z0, z1 }) → [keys]
 *       elements = [{ key, cls, tris }] (res-views.js modelTriangles: x, y, z per corner, plan mm, z from the level); those with a
 *       triangle whose box reaches into the rectangle and into the heights. Spaces, sites, grids and annotations are not elements.
 *   extractDetail(bytes, ids) → { bytes, count, ids }
 *       a new IFC file with those elements only (ids = their express ids; a part brings its whole roof or stair, a wall its
 *       openings, doors and windows), with the project, site, building and levels they stand in, their types, materials,
 *       properties and styles. Lines keep their numbers, GlobalIds and coordinates, so the detail sits where it came from.
 *       count = the elements written (ids lists them). The model given is not changed. Throws with key 'detailfile.err.none'.
 */
import { IfcFile } from './ifc/model.js';

const NOT_ELEMENTS = /^IFC(SPACE|SPATIALZONE|SITE|GRID|ANNOTATION|VIRTUALELEMENT|OPENINGELEMENT)/i;

export function elementsInBox(elements, { crop, z0, z1 }) {
  const [x0, y0, x1, y1] = crop, out = [];
  for (const e of elements) {
    if (NOT_ELEMENTS.test(e.cls)) continue;
    const t = e.tris;
    for (let i = 0; i + 8 < t.length; i += 9) {
      const low = (a) => Math.min(t[i + a], t[i + a + 3], t[i + a + 6]), high = (a) => Math.max(t[i + a], t[i + a + 3], t[i + a + 6]);
      // 1 mm in: what only touches the rectangle's edge is not in it
      if (high(0) > x0 + 1 && low(0) < x1 - 1 && high(1) > y0 + 1 && low(1) < y1 - 1 && high(2) > z0 && low(2) < z1) { out.push(e.key); break; }
    }
  }
  return out;
}

/** Lines that describe another line without that line naming them: [entity, the attribute that names what they describe]. */
const DESCRIBES = [['IFCSTYLEDITEM', 'Item'], ['IFCPRESENTATIONLAYERASSIGNMENT', 'AssignedItems'], ['IFCMATERIALDEFINITIONREPRESENTATION', 'RepresentedMaterial'],
  ['IFCMATERIALPROPERTIES', 'Material'], ['IFCPROFILEPROPERTIES', 'ProfileDefinition'], ['IFCMAPCONVERSION', 'SourceCRS'], ['IFCSHAPEASPECT', 'PartOfProductDefinitionShape'],
  ['IFCINDEXEDCOLOURMAP', 'MappedTo'], ['IFCINDEXEDTEXTUREMAP', 'MappedTo'], ['IFCEXTERNALREFERENCERELATIONSHIP', 'RelatedResourceObjects']];

const isRef = (v) => !!v && typeof v === 'object' && v.ref !== undefined;
/** Every reference in a parameter value. */
function refs(v, out) {
  if (!v || typeof v !== 'object') return out;
  if (Array.isArray(v)) { for (const x of v) refs(x, out); return out; }
  if (v.ref !== undefined) out.push(v.ref);
  else if (v.typed !== undefined) refs(v.value, out);
  return out;
}

export function extractDetail(bytes, ids) {
  const f = IfcFile.open(bytes), s = f.schema;
  const family = (name) => new Set(s.subtypes(name));
  const OBJECT = family('IFCOBJECTDEFINITION'), PRODUCT = family('IFCPRODUCT'), SPATIAL = family('IFCSPATIALSTRUCTUREELEMENT'), RELATION = family('IFCRELATIONSHIP');
  const isObject = (id) => OBJECT.has(f.type(id));
  const pairs = (type, from, to) => f.ofType(type, true).flatMap((r) => {
    const a = f.attr(r, from), b = f.attr(r, to);
    return isRef(a) ? [].concat(b || []).filter(isRef).map((x) => [a.ref, x.ref]) : [];
  });
  const parts = [...pairs('IFCRELAGGREGATES', 'RelatingObject', 'RelatedObjects'), ...pairs('IFCRELNESTS', 'RelatingObject', 'RelatedObjects')];
  const voids = pairs('IFCRELVOIDSELEMENT', 'RelatingBuildingElement', 'RelatedOpeningElement');
  const fills = pairs('IFCRELFILLSELEMENT', 'RelatingOpeningElement', 'RelatedBuildingElement');

  const kept = new Set(ids.map(Number).filter((id) => PRODUCT.has(f.type(id)) && !NOT_ELEMENTS.test(f.type(id))));
  if (!kept.size) throw Object.assign(new Error('detailfile.err.none'), { key: 'detailfile.err.none' });
  // the whole an element is a part of, the parts of a whole, a wall's openings and their doors and windows (and a door's wall)
  for (let before = 0; before !== kept.size;) {
    before = kept.size;
    for (const [whole, part] of parts) {
      if (kept.has(part) && PRODUCT.has(f.type(whole)) && !SPATIAL.has(f.type(whole))) kept.add(whole);
      if (kept.has(whole)) kept.add(part);
    }
    for (const [host, opening] of voids) { if (kept.has(host)) kept.add(opening); if (kept.has(opening)) kept.add(host); }
    for (const [opening, filler] of fills) { if (kept.has(opening)) kept.add(filler); if (kept.has(filler)) kept.add(opening); }
  }
  const elements = [...kept].filter((id) => !['IFCOPENINGELEMENT', 'IFCOPENINGSTANDARDCASE'].includes(f.type(id)));
  // where they stand: their containers and everything those are parts of, up to the project
  const contained = pairs('IFCRELCONTAINEDINSPATIALSTRUCTURE', 'RelatingStructure', 'RelatedElements');
  for (const [where, what] of contained) if (kept.has(what)) kept.add(where);
  for (let before = 0; before !== kept.size;) { before = kept.size; for (const [whole, part] of parts) if (kept.has(part)) kept.add(whole); }
  for (const id of f.ofType('IFCPROJECT')) kept.add(id);
  // their types, systems and zones (first: materials and properties hang on those too)
  for (const [relation, attr] of [['IFCRELDEFINESBYTYPE', 'RelatingType'], ['IFCRELASSIGNSTOGROUP', 'RelatingGroup']]) {
    for (const rid of f.ofType(relation, true)) {
      const whole = f.attr(rid, attr);
      if (isRef(whole) && [].concat(f.attr(rid, 'RelatedObjects') || []).some((x) => isRef(x) && kept.has(x.ref))) kept.add(whole.ref);
    }
  }

  // relations: their lists cut down to what is kept; one whose single object is not kept goes
  const changed = new Map(), relations = [];
  for (const rid of f.ids()) {
    const type = f.type(rid);
    if (!RELATION.has(type)) continue;
    const ent = s.entity(type), p = f.params(rid);
    if (!ent || !p) continue;
    let keep = true, anchored = false, out = null;
    p.forEach((v, k) => {
      if (Array.isArray(v)) {
        const left = v.filter((x) => !(isRef(x) && isObject(x.ref) && !kept.has(x.ref)));
        if (left.length !== v.length) { if (!left.length) keep = false; out ||= p.slice(); out[k] = left; }
        if (left.some((x) => isRef(x) && kept.has(x.ref))) anchored = true;
      } else if (isRef(v) && isObject(v.ref)) {
        if (kept.has(v.ref)) anchored = true; else keep = false;
      }
    });
    if (!keep || !anchored) continue;
    relations.push(rid);
    if (out) changed.set(rid, out);
  }

  // everything those lines name
  const used = new Set();
  const take = (start) => {
    const todo = [...start];
    for (const id of todo) used.add(id);
    while (todo.length) {
      const id = todo.pop();
      const values = changed.get(id) || f.params(id) || (f.complex(id) || []).map((q) => q.params);
      for (const r of refs(values, [])) if (!used.has(r) && f.has(r) && !RELATION.has(f.type(r)) && (!isObject(r) || kept.has(r))) { used.add(r); todo.push(r); }
    }
  };
  take([...kept, ...relations]);
  // and the lines that describe them without being named
  for (const [type, attr] of DESCRIBES) {
    const add = [];
    for (const id of f.ofType(type, true)) {
      const v = f.attr(id, attr);
      if (Array.isArray(v)) {
        const left = v.filter((x) => isRef(x) && used.has(x.ref));
        if (!left.length) continue;
        if (left.length !== v.length) { const p = f.params(id).slice(); p[s.entity(f.type(id)).index.get(attr)] = left; changed.set(id, p); }
        add.push(id);
      } else if (isRef(v) && used.has(v.ref)) add.push(id);
    }
    take(add);
  }

  for (const id of [...f.ids()]) if (!used.has(id)) f.remove(id);
  for (const [id, p] of changed) if (used.has(id)) f.set(id, f.type(id), p);
  return { bytes: f.save(), count: elements.length, ids: elements };
}

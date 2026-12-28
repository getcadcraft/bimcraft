/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: vocabulary names and model data, never words of ours. */
/**
 * jsonld-write.js — the open models as one JSON-LD document (MW.1340), from the public JSON-LD 1.1, Building Topology Ontology
 * (bot:) and buildingSMART IFC4 vocabularies. No geometry; `boxes` adds each element's bounding box. DOM-free.
 *
 *   jsonldDoc(entries, { picked (Set of viewer keys) | null, quantities = true, boxes = false }) → Promise<{ doc, report }>
 *   jsonldText(doc) → string
 *       report = { elements, spaces, storeys, sites, buildings, types, materials, models }
 */
import { collectModel, meshesOf, scopeIds } from './bim-export-data.js';
import { globalIdToUuid } from './ifcx/index.js';

export const CONTEXT = {
  ifc: 'https://standards.buildingsmart.org/IFC/DEV/IFC4/ADD2_TC1/OWL#',
  bot: 'https://w3id.org/bot#',
  props: 'https://getcadcraft.com/ns/bim-properties#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
};

const GUID = /^[0-3][0-9A-Za-z_$]{21}$/;
/** A property or set name as the local part of an IRI. */
export const local = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function typed(p) {
  if (p.type === 'LIST') return { '@list': p.value };
  if (p.unit) return { '@type': 'props:Measure', 'props:value': p.value, 'props:unit': p.unit };
  if (typeof p.value === 'boolean') return p.value;
  if (typeof p.value === 'number') return { '@value': p.value, '@type': /INTEGER|COUNT/.test(p.type) && Number.isInteger(p.value) ? 'xsd:integer' : 'xsd:double' };
  return String(p.value);
}

function setNodes(sets, quantities) {
  const make = (s) => {
    const node = { '@type': s.quantities ? 'props:QuantitySet' : 'props:PropertySet', 'ifc:name': s.name };
    for (const p of s.props) { const k = 'props:' + local(p.name); if (!(k in node)) node[k] = typed(p); }
    return node;
  };
  const out = {};
  const psets = sets.filter((s) => !s.quantities).map(make), qsets = quantities ? sets.filter((s) => s.quantities).map(make) : [];
  if (psets.length) out['props:hasPropertySet'] = psets;
  if (qsets.length) out['props:hasQuantitySet'] = qsets;
  return out;
}

export async function jsonldDoc(entries, { picked = null, quantities = true, boxes = false, progress = () => {} } = {}) {
  const graph = [], seen = new Set();
  const report = { elements: 0, spaces: 0, storeys: 0, sites: 0, buildings: 0, types: 0, materials: 0, models: 0 };
  const materials = new Map();
  const material = (name) => {
    let id = materials.get(name);
    if (!id) { id = '_:material' + (materials.size + 1); materials.set(name, id); graph.push({ '@id': id, '@type': 'ifc:IfcMaterial', 'ifc:name': name }); report.materials++; }
    return { '@id': id };
  };
  for (const e of entries) {
    if (e.visible === false) continue;
    report.models++;
    const data = collectModel(e);
    const scope = scopeIds(data, picked);
    const meshes = boxes ? await meshesOf(e, { progress }) : new Map();
    // every node's @id: urn:uuid from the GlobalId; a file with a bad or repeated GlobalId gets a local one
    const idOf = new Map();
    const give = (c) => {
      let id = null;
      if (GUID.test(c.guid)) { try { id = 'urn:uuid:' + globalIdToUuid(c.guid); } catch { id = null; } }
      if (!id || seen.has(id)) id = '_:m' + e.mi + 'e' + c.id;
      seen.add(id);
      idOf.set(c.id, id);
      return id;
    };
    const elements = [...data.elements.values()].filter((c) => scope.has(c.id));
    const spaces = data.spaces.filter((c) => scope.has(c.id));
    for (const c of [...data.sites, ...data.buildings, ...data.storeys, ...spaces, ...elements]) give(c);
    const usedTypes = new Set([...elements, ...spaces].map((c) => c.type).filter((t) => data.types.has(t)));
    for (const t of usedTypes) give(data.types.get(t));
    const link = (ids) => ids.filter((id) => idOf.has(id)).map((id) => ({ '@id': idOf.get(id) }));
    const put = (node, key, list) => { if (list.length) node[key] = list; };
    const head = (c, types) => {
      const node = { '@id': idOf.get(c.id), '@type': types };
      if (c.guid) node['ifc:globalId'] = c.guid;
      if (c.name) node['ifc:name'] = c.name;
      if (c.longName) node['ifc:longName'] = c.longName;
      if (c.description) node['ifc:description'] = c.description;
      if (c.tag) node['ifc:tag'] = c.tag;
      if (c.predefined) node['ifc:predefinedType'] = c.predefined;
      const t = c.type && data.types.get(c.type);
      if (t && usedTypes.has(c.type)) { node['ifc:typeName'] = t.name; node['ifc:hasType'] = { '@id': idOf.get(t.id) }; }
      put(node, 'ifc:hasMaterial', c.materials.map(material));
      return Object.assign(node, setNodes(c.sets, quantities));
    };
    const under = (upId) => ({
      elements: elements.filter((c) => c.parent === upId).map((c) => c.id),
      spaces: spaces.filter((c) => c.parent === upId || (c.parent === null && c.storey === upId)).map((c) => c.id),
    });
    for (const s of data.sites) {
      const node = head(s, ['bot:Site', 'ifc:IfcSite']), mine = data.buildings.filter((b) => b.parent === s.id || data.sites.length === 1);
      put(node, 'bot:hasBuilding', link(mine.map((b) => b.id)));
      put(node, 'bot:containsElement', link(under(s.id).elements));
      graph.push(node); report.sites++;
    }
    for (const b of data.buildings) {
      const node = head(b, ['bot:Building', 'ifc:IfcBuilding']), mine = data.storeys.filter((s) => s.parent === b.id || data.buildings.length === 1);
      put(node, 'bot:hasStorey', link(mine.map((s) => s.id)));
      const u = under(b.id);
      put(node, 'bot:containsElement', link(u.elements));
      put(node, 'bot:hasSpace', link(u.spaces));
      graph.push(node); report.buildings++;
    }
    for (const s of data.storeys) {
      const node = head(s, ['bot:Storey', 'ifc:IfcBuildingStorey']), u = under(s.id);
      node['ifc:elevation'] = { '@type': 'props:Measure', 'props:value': Number(s.elevation.toPrecision(12)), 'props:unit': 'm' };
      put(node, 'bot:hasSpace', link(u.spaces));
      put(node, 'bot:containsElement', link(u.elements));
      graph.push(node); report.storeys++;
    }
    for (const c of spaces) {
      const node = head(c, ['bot:Space', 'ifc:IfcSpace']);
      put(node, 'bot:containsElement', link(under(c.id).elements));
      graph.push(node); report.spaces++;
    }
    for (const c of elements) {
      const node = head(c, ['bot:Element', 'ifc:' + c.cls]);
      put(node, 'bot:hasSubElement', link(c.parts));
      put(node, 'ifc:hasFilling', link(c.filled));
      const m = meshes.get(c.id);
      if (m) {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < m.positions.length; i++) { const k = i % 3; if (m.positions[i] < lo[k]) lo[k] = m.positions[i]; if (m.positions[i] > hi[k]) hi[k] = m.positions[i]; }
        const r = (a) => ({ '@list': a.map((x) => Math.round(x * 1e6) / 1e6) });
        node['props:boundingBox'] = { '@type': 'props:BoundingBox', 'props:min': r(lo), 'props:max': r(hi), 'props:unit': 'm' };
      }
      graph.push(node); report.elements++;
    }
    for (const tid of usedTypes) {
      const t = data.types.get(tid);
      const node = { '@id': idOf.get(tid), '@type': 'ifc:' + t.cls, 'ifc:globalId': t.guid, 'ifc:name': t.name };
      put(node, 'ifc:hasMaterial', t.materials.map(material));
      graph.push(Object.assign(node, setNodes(t.sets, quantities))); report.types++;
    }
  }
  return { doc: { '@context': CONTEXT, '@graph': graph }, report };
}

export const jsonldText = (doc) => JSON.stringify(doc, null, 1) + '\n';

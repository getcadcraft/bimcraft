/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: XML text of an exchange file; developer errors only. */
/**
 * ifcxml2x3-write.js — the STEP text of an IFC2X3 model written as XML in the form published with IFC2x3 (ifcXML2x3, schema
 * IFC2X3.xsd: ISO 10303-28 edition 2 configuration), by BimCraft's own schema table (./ifc/schema.js); nothing is written per
 * entity. The shape:
 *
 *   <ex:iso_10303_28 version="2.0"> <ex:iso_10303_28_header/> <uos id="uos_1">
 *     <IfcWall id="i12">                                   one element per instance, attributes as child elements
 *       <Name>…</Name>                                     a simple value or an enumeration (lower case) as text
 *       <OwnerHistory><IfcOwnerHistory xsi:nil="true" ref="i5"/></OwnerHistory>     a reference
 *       <NominalValue><IfcLabel>…</IfcLabel></NominalValue>                         a select value in its type element
 *       <Coordinates ex:cType="list"><IfcLengthMeasure>0.</IfcLengthMeasure>…       an aggregate, with its collection type
 *
 *   stepToIfcxml2x3(bytes, { name }) → { data (UTF-8 bytes), schema, entities, issues: [{ code, what, n }] }   throws { code }
 *
 * DOM-free; written in pieces.
 */
import { scanStep, parseParams, DERIVED, formatReal } from './ifc/step.js';
import { schemaFor } from './ifc/schema.js';

export const NS_2X3 = 'http://www.iai-tech.org/ifcXML/IFC2x3/FINAL';
export const NS_P28 = 'urn:iso.org:standard:10303:part(28):version(2):xmlschema:common';
// The collection type each aggregate is marked with in IFC2X3.xsd (ex:cType). The schema table does not keep list / set, so the
// names are listed here: every other aggregate is a list.
const SETS = new Set('ApprovedProperties;AssignedItems;Bounds;CfsFaces;Components;Contents;Creators;CrossSectionReinforcementDefinitions;DocumentReferences;Editors;Elements;ExtendedProperties;FbsmFaces;FillStyles;HasProperties;HasPropertySets;HasQuantities;HasResults;InnerBoundaries;InnerCurves;Items;LayerStyles;LibraryReference;LoadedBy;MaterialClassifications;NotationFacets;OverridingProperties;Profiles;Quantities;RealizingElements;ReferencingValues;RelatedBuildings;RelatedClassifications;RelatedControlElements;RelatedCoverings;RelatedDocuments;RelatedElements;RelatedItems;RelatedObjects;RelatedOrganizations;RelatedProperties;Relaxations;RepresentationContexts;ResponsiblePersons;SbsmBoundary;Styles;Suppliers;TargetUsers;TextureMaps;Tiles;TimeSeriesReferences;Trim1;Trim2;Units;Voids'.split(';'));
const UNIQUE = new Set('UAxes;VAxes;WAxes;PunchList;Polygon;Records;DefiningValues;RepresentationMaps;IntersectingAxes'.split(';'));
const cType = (ent, attr) => (attr === 'RelatedConstraints' ? (ent === 'IfcConstraintAggregationRelationship' ? 'list-unique' : 'set')
  : attr === 'EdgeList' ? (ent === 'IfcPath' ? 'list-unique' : 'list') : attr === 'EnumerationValues' ? (ent === 'IfcPropertyEnumeration' ? 'list-unique' : 'list')
  : SETS.has(attr) ? 'set' : UNIQUE.has(attr) ? 'list-unique' : 'list');

// control characters XML 1.0 cannot carry at all (tab, line feed and carriage return can)
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
const failAt = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

export function stepToIfcxml2x3(bytes, { name = 'model' } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ix = scanStep(b);
  const fileSchema = String(ix.header.schema?.[0] || ix.schema || '');
  if (!/^IFC2X3/i.test(fileSchema)) failAt('ifcxml.err.not2x3');
  const S = schemaFor('IFC2X3');
  const issues = new Map();
  const issue = (code, what) => { const k = code + '|' + what; const o = issues.get(k) || { code, what, n: 0 }; o.n++; issues.set(k, o); };
  const typeOf = new Map();
  for (let i = 0; i < ix.count; i++) typeOf.set(ix.ids[i], ix.names[ix.types[i]]);

  const text = (v, where) => {
    let s = String(v);
    if (BAD.test(s)) { issue('char', where); s = s.replace(BAD, ''); }
    BAD.lastIndex = 0;
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
  };
  /** A value of one of the kinds r n i b l e x s as element text. */
  const word = (v, kind, where) => {
    if (typeof v === 'number') return kind === 'r' || kind === 'n' ? formatReal(v) : String(v);
    if (typeof v === 'string') return text(v, where);
    if (v && v.enum !== undefined) {
      if (kind === 'b' || kind === 'l') return v.enum === 'T' ? 'true' : v.enum === 'F' ? 'false' : 'unknown';
      return String(v.enum).toLowerCase();
    }
    if (v && v.bin !== undefined) return text(v.bin, where);
    if (v && v.typed !== undefined) return word(v.value, kind, where);
    issue('value', where);
    return '';
  };
  const WRAP = { r: 'double', n: 'double', i: 'long', s: 'string', b: 'boolean', l: 'logical', x: 'hexBinary' };
  const ref = (id, where) => {
    const up = typeOf.get(id);
    if (!up || !S.has(up)) { issue('ref', where); return ''; }
    return '<' + S.pretty(up) + ' xsi:nil="true" ref="i' + id + '"/>';
  };
  /** An item of an aggregate or of a select: a reference or an element named after the value's type. */
  const item = (v, def, where) => {
    if (v && v.ref !== undefined) return ref(v.ref, where);
    if (v && v.typed !== undefined) {
      const up = String(v.typed).toUpperCase(), tn = S.pretty(up), code = S.typeCode(up);
      if (!tn || !code) { issue('type', where); return ''; }
      const kind = code.replace(/^\[+/, '')[0];
      const body = code[0] === '[' ? (Array.isArray(v.value) ? v.value : []).map((w) => wrap(w, kind, where)).join('') : word(v.value, kind, where);
      return '<' + tn + '>' + body + '</' + tn + '>';
    }
    if (def.base === 'S' || v === null || v === undefined || v === DERIVED || Array.isArray(v)) { issue('value', where); return ''; }
    // a plain value: in the element of its defined type, else in the primitive wrapper of the common part
    const tn = def.tname && S.pretty(def.tname), code = def.tname ? String(S.typeCode(def.tname) || '') : '';
    if (tn && code[0] !== '[') return '<' + tn + '>' + word(v, def.base, where) + '</' + tn + '>';
    return wrap(v, def.base, where);
  };
  const wrap = (v, kind, where) => { const w = WRAP[kind] || 'string'; return '<ex:' + w + '-wrapper>' + word(v, kind, where) + '</ex:' + w + '-wrapper>'; };

  const chunks = [];
  const enc = new TextEncoder();
  let buf = [], size = 0;
  const out = (s) => { buf.push(s); size += s.length; if (size > 1 << 20) { chunks.push(enc.encode(buf.join(''))); buf = []; size = 0; } };

  const h = { name: [].concat(ix.header.name || []), description: [].concat(ix.header.description || []) };
  const flat = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : typeof v === 'string' ? v : '');
  const stamp = typeof h.name[1] === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(h.name[1]) ? h.name[1] : new Date().toISOString().slice(0, 19);
  const head = (tag, v) => '<ex:' + tag + '>' + text(v, 'header') + '</ex:' + tag + '>\n';
  out('<?xml version="1.0" encoding="UTF-8"?>\n<ex:iso_10303_28 xmlns:ex="' + NS_P28 + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="' + NS_2X3 + '" version="2.0">\n');
  out('<ex:iso_10303_28_header>\n' + head('name', name + '.ifcxml') + head('time_stamp', stamp) + head('author', flat(h.name[2])) + head('organization', flat(h.name[3]))
    + head('preprocessor_version', flat(h.name[4])) + head('originating_system', flat(h.name[5]) || 'BimCraft') + head('authorization', flat(h.name[6])) + head('documentation', flat(h.description[0]))
    + '</ex:iso_10303_28_header>\n<uos id="uos_1">\n');

  let entities = 0;
  for (let i = 0; i < ix.count; i++) {
    const id = ix.ids[i], up = ix.names[ix.types[i]];
    const e = up ? S.entity(up) : null;
    if (!e || e.abstract) { issue('entity', up || 'complex'); continue; }
    let params;
    try { params = parseParams(b, ix.starts[i], ix.ends[i]); } catch (err) { issue('broken', e.name); continue; }
    let kids = '';
    for (let k = 0; k < e.attrs.length; k++) {
      const a = e.attrs[k], def = a.t, v = params[k];
      if (v === null || v === undefined || v === DERIVED || e.derived.has(a.name)) continue;
      const where = e.name + '.' + a.name;
      const open = '<' + a.name;
      let body = '', more = '';
      if (def.agg) {
        if (!Array.isArray(v)) { issue('value', where); continue; }
        if (def.agg > 1) { issue('nested-list', where); continue; }   // IFC2X3 declares none
        more = ' ex:cType="' + cType(e.name, a.name) + '"';
        body = v.map((w) => item(w, def, where)).join('');
      } else if (def.base === 'S' || def.base === 'E' || (v && v.ref !== undefined)) body = item(v, def, where);
      else if (def.tname && String(S.typeCode(def.tname) || '')[0] === '[') body = (Array.isArray(v) ? v : []).map((w) => wrap(w, def.base, where)).join('');
      else body = word(v, def.base, where);
      kids += body === '' ? open + more + '/>\n' : open + more + '>' + body + '</' + a.name + '>\n';
    }
    out(kids ? '<' + e.name + ' id="i' + id + '">\n' + kids + '</' + e.name + '>\n' : '<' + e.name + ' id="i' + id + '"/>\n');
    entities++;
  }
  if (!entities) failAt('ifcxml.err.empty');
  out('</uos>\n</ex:iso_10303_28>\n');
  chunks.push(enc.encode(buf.join('')));
  const data = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { data.set(c, at); at += c.length; }
  return { data, schema: 'IFC2X3', entities, issues: [...issues.values()] };
}

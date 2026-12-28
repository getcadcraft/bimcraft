/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and STEP text; the words a person reads come from lang/en.json (industry.*). */
/**
 * ifcxml-read.js — an IFC file written as XML (ifcXML, buildingSMART's XML form of IFC4 / IFC4x3) turned into the same model as
 * STEP text, which BimCraft then opens like any IFC (0.14 CVT.3, lane D). Written from the public ifcXML configuration rules
 * (an element per entity, attribute values as XML attributes, entity values as child elements, `id` / `href` for shared instances,
 * `xsi:type` for a subtype, `*-wrapper` for a typed value in a select, inverse relationships nested under the object they point at)
 * and the generated schema table (./ifc/schema.js). DOM-free; the XML reader is the safe one (no DOCTYPE, bounded).
 *
 *   ifcxmlToStep(text, { name }) → { text (STEP), schema, entities, issues: [{ code, what, n }] }
 */
import { parseXml } from './interop/xml.js';
import { schemaFor } from './ifc/schema.js';
import { formatReal } from './ifc/step.js';

const UP = (s) => String(s).toUpperCase();
const stripNs = (s) => String(s).replace(/^[A-Za-z0-9_]+:(?=Ifc)/, '');
const strLit = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^ -~]/g, (c) => '\\X2\\' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '\\X0\\') + "'";
const realLit = (v) => { const n = Number(v); return Number.isFinite(n) ? formatReal(n) : '$'; };
const intLit = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? String(n) : '$'; };
const boolLit = (v) => (/^(true|1|\.t\.)$/i.test(String(v).trim()) ? '.T.' : /^(unknown|\.u\.)$/i.test(String(v).trim()) ? '.U.' : '.F.');

// attribute name → the entity an untyped child element holds (the file gives no xsi:type when the schema names one entity)
const HINT = {
  Location: 'IFCCARTESIANPOINT', Axis: 'IFCDIRECTION', RefDirection: 'IFCDIRECTION', ExtrudedDirection: 'IFCDIRECTION', TrueNorth: 'IFCDIRECTION', ZAxis: 'IFCDIRECTION',
  SurfaceColour: 'IFCCOLOURRGB', DiffuseColour: 'IFCCOLOURRGB', Dimensions: 'IFCDIMENSIONALEXPONENTS', OwnerHistory: 'IFCOWNERHISTORY', ThePerson: 'IFCPERSON', TheOrganization: 'IFCORGANIZATION',
  ApplicationDeveloper: 'IFCORGANIZATION', OwningUser: 'IFCPERSONANDORGANIZATION', OwningApplication: 'IFCAPPLICATION', ParentContext: 'IFCGEOMETRICREPRESENTATIONCONTEXT',
  UnitsInContext: 'IFCUNITASSIGNMENT', Origin: 'IFCCARTESIANPOINT', Point: 'IFCCARTESIANPOINT', Points: 'IFCCARTESIANPOINT', Orientation: 'IFCDIRECTION', ObjectPlacement: 'IFCLOCALPLACEMENT',
  Representation: 'IFCPRODUCTDEFINITIONSHAPE', ContextOfItems: 'IFCGEOMETRICREPRESENTATIONCONTEXT', ProfileDefinition: 'IFCPROFILEDEF', MappingSource: 'IFCREPRESENTATIONMAP', MappingOrigin: 'IFCAXIS2PLACEMENT3D',
  MappingTarget: 'IFCCARTESIANTRANSFORMATIONOPERATOR3D', Coordinates: 'IFCCARTESIANPOINTLIST3D',
};
// inverse attribute → the attribute of the nested relationship that points back
const INVERSE = {
  IsDecomposedBy: 'RelatingObject', Decomposes: 'RelatedObjects', ContainsElements: 'RelatingStructure', ContainedInStructure: 'RelatedElements', IsDefinedBy: 'RelatedObjects',
  HasOpenings: 'RelatingBuildingElement', HasFillings: 'RelatingOpeningElement', FillsVoids: 'RelatedBuildingElement', VoidsElements: 'RelatedOpeningElement', HasAssociations: 'RelatedObjects',
  StyledByItem: 'Item', IsTypedBy: 'RelatedObjects', IsNestedBy: 'RelatingObject', Nests: 'RelatedObjects', IsGroupedBy: 'RelatingGroup', ConnectedTo: 'RelatingElement', ConnectedFrom: 'RelatedElement',
  HasAssignments: 'RelatedObjects', ReferencedBy: 'RelatingObject', HasCoverings: 'RelatingBuildingElement', HasProjections: 'RelatingElement', HasPorts: 'RelatingObject', IsInterferedByElements: 'RelatingElement',
};
const failAt = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };

export function ifcxmlToStep(text, { name = 'ifcXML' } = {}) {
  let root;
  try { root = parseXml(text, { maxBytes: 512 * 1024 * 1024, maxNodes: 12_000_000 }); } catch (e) { failAt('ifcxml.err.xml', { why: e && e.message }); }
  if (!/^(ifc:)?ifcxml$/i.test(root.tag)) failAt('ifcxml.err.root');
  const ns = String(root.attrs.xmlns || root.attrs['xmlns:ifc'] || '');
  const schemaName = /ifc4[x_]3/i.test(ns) ? 'IFC4X3_ADD2' : /ifc2x3/i.test(ns) ? 'IFC2X3' : 'IFC4';
  if (schemaName === 'IFC2X3') failAt('ifcxml.err.2x3root');   // the IFC2x3 form itself has its own reader (ifcxml2x3-read.js)
  const S = schemaFor(schemaName);
  const issues = new Map();
  const issue = (code, what) => { const k = code + '|' + what; const o = issues.get(k) || { code, what, n: 0 }; o.n++; issues.set(k, o); };

  const idNum = new Map();
  let next = 1;
  const numFor = (xid) => { let n = idNum.get(xid); if (!n) { n = next++; idNum.set(xid, n); } return n; };
  const out = new Map();   // number → { up, vals }

  const entityTagOf = (node) => {
    const t = node.attrs['xsi:type'] ? stripNs(node.attrs['xsi:type']) : null;
    if (t && S.has(UP(t))) return UP(t);
    if (S.has(UP(node.tag)) && /^Ifc/i.test(node.tag)) return UP(node.tag);
    return null;
  };
  const isRef = (node) => (node.attrs.href !== undefined || node.attrs.ref !== undefined) && !node.children.length && Object.keys(node.attrs).every((k) => /^(xsi:|xmlns|href$|ref$|id$|pos$)/.test(k) || k === 'xsi:nil');
  const refOf = (node) => '#' + numFor(node.attrs.href !== undefined ? node.attrs.href : node.attrs.ref);

  /** The entity a node without xsi:type holds: by what the attribute name says, else the smallest entity that has all the node's names. */
  function infer(node, attrName, parentUp) {
    let h = HINT[attrName];
    if (attrName === 'Position') h = S.isA(parentUp, 'IFCPROFILEDEF') ? 'IFCAXIS2PLACEMENT2D' : 'IFCAXIS2PLACEMENT3D';
    if (attrName === 'Coordinates' && node.attrs.CoordList !== undefined) h = S.isA(parentUp, 'IFCCARTESIANPOINTLIST2D') || String(node.attrs.CoordList).split(/\s+/).length % 3 ? 'IFCCARTESIANPOINTLIST2D' : 'IFCCARTESIANPOINTLIST3D';
    if (attrName === 'Location' && parentUp === 'IFCAXIS2PLACEMENT2D') h = 'IFCCARTESIANPOINT';
    if (h && S.has(h)) return h;
    const names = new Set([...Object.keys(node.attrs).filter((k) => !/^(xsi:|xmlns|id$|href$|ref$|pos$)/.test(k)), ...node.children.map((c) => c.tag)]);
    let best = null;
    for (const up of Object.keys(S.table.ent)) {
      const e = S.entity(up);
      if (!e || e.abstract) continue;
      const have = new Set(e.attrs.map((a) => a.name));
      if (![...names].every((n) => have.has(n) || INVERSE[n])) continue;
      if (!best || e.attrs.length < best.attrs.length) best = e;
    }
    return best ? best.upper : null;
  }

  function scalar(def, v, entityUp) {
    const b = def.t.base;
    if (b === 's' || b === 'S' || b === 'E') return strLit(v);
    if (b === 'r' || b === 'n') return realLit(v);
    if (b === 'i') return intLit(v);
    if (b === 'b') return boolLit(v) === '.U.' ? '.F.' : boolLit(v);
    if (b === 'l') return boolLit(v);
    if (b === 'x') return '"' + String(v).replace(/[^0-9A-Fa-f]/g, '') + '"';
    if (b === 'e') return '.' + UP(String(v).trim()).replace(/[^A-Z0-9_]/g, '_') + '.';
    return '$';
  }
  function fromAttribute(def, v, up) {
    const agg = def.t.agg, b = def.t.base;
    if (!agg) return scalar(def, v, up);
    const parts = String(v).trim().split(/\s+/).filter((x) => x !== '');
    if (agg === 1) return '(' + parts.map((p) => scalar(def, p, up)).join(',') + ')';
    // a list of lists comes flat in ifcXML: the group size is a property of the entity
    const k = up === 'IFCCARTESIANPOINTLIST2D' ? 2 : up === 'IFCCARTESIANPOINTLIST3D' ? 3 : 3;
    const rows = [];
    for (let i = 0; i < parts.length; i += k) rows.push('(' + parts.slice(i, i + k).map((p) => scalar(def, p, up)).join(',') + ')');
    return '(' + rows.join(',') + ')';
  }
  /** A typed value inside a select: <IfcLabel-wrapper>x</IfcLabel-wrapper> → IFCLABEL('x'). In a list of plain values (no select,
   *  `bare`) the value is written alone. */
  function wrapped(node, bare) {
    const m = /^(Ifc\w+)-wrapper$/i.exec(node.tag);
    if (!m) return null;
    const tn = UP(m[1]);
    const code = S.typeCode(tn) || 's';
    const kind = code.replace(/^\[+/, '')[0];
    const one = (v) => (kind === 'r' || kind === 'n' ? realLit(v) : kind === 'i' ? intLit(v) : kind === 'b' || kind === 'l' ? boolLit(v)
      : kind === 'e' ? '.' + UP(v).replace(/[^A-Z0-9_]/g, '_') + '.' : strLit(v));
    const text = kind === 's' ? node.text : node.text.trim();
    const lit = code.startsWith('[') ? '(' + text.split(/\s+/).filter(Boolean).map(one).join(',') + ')' : one(text);
    return !bare && S.pretty(tn) ? tn + '(' + lit + ')' : lit;
  }
  /** One item of a child element: an entity, a reference or a typed value. */
  function item(node, attrName, parentUp, fill, bare) {
    if (isRef(node)) return refOf(node);
    const w = wrapped(node, bare);
    if (w) return w;
    let up = entityTagOf(node);
    if (!up) {
      // a wrapper element that holds the real item (RelativePlacement > IfcAxis2Placement3D, NominalValue > IfcLabel-wrapper)
      const kids = node.children;
      if (kids.length === 1 && (entityTagOf(kids[0]) || /-wrapper$/.test(kids[0].tag) || isRef(kids[0]))) return item(kids[0], attrName, parentUp, fill, bare);
      up = infer(node, attrName, parentUp);
    }
    if (!up) { issue('unknown', attrName); return '$'; }
    return build(node, up, fill);
  }
  function listOf(node, attrName, parentUp, bare) {
    const items = [];
    for (const c of node.children) items.push(item(c, attrName, parentUp, undefined, bare));
    return items;
  }
  /** A list of lists written as child elements, each carrying pos="row column …". */
  function byPos(node, attrName, parentUp, depth, bare) {
    const tree = [];
    for (const c of node.children) {
      const at = String(c.attrs.pos || '').trim().split(/\s+/).map(Number);
      if (at.length !== depth || !at.every((n) => Number.isInteger(n) && n >= 0 && n < 1e7)) return null;
      let cur = tree;
      for (let d = 0; d < depth - 1; d++) cur = cur[at[d]] || (cur[at[d]] = []);
      cur[at[depth - 1]] = item(c, attrName, parentUp, undefined, bare);
    }
    const lit = (l) => (Array.isArray(l) ? '(' + Array.from(l, (w) => (w === undefined ? '()' : lit(w))).join(',') + ')' : l);
    return lit(tree);
  }

  function build(node, up, fill) {
    const e = S.entity(up);
    if (!e || e.abstract) { issue('abstract', up); return '$'; }
    const n = node.attrs.id !== undefined ? numFor(node.attrs.id) : next++;
    if (out.has(n)) return '#' + n;
    const rec = { up, vals: e.attrs.map((a) => (e.derived.has(a.name) ? '*' : '$')) };
    out.set(n, rec);
    const lists = new Map();
    const set = (name, val, isList) => {
      const i = e.index.get(name);
      if (i === undefined) { issue('attr', up + '.' + name); return; }
      if (isList) { const cur = lists.get(i) || []; cur.push(...val); lists.set(i, cur); rec.vals[i] = '(' + cur.join(',') + ')'; } else rec.vals[i] = val;
    };
    for (const [k, v] of Object.entries(node.attrs)) {
      if (/^(xsi:|xmlns|id$|href$|ref$|pos$)/.test(k)) continue;
      const i = e.index.get(k);
      if (i === undefined) { issue('attr', up + '.' + k); continue; }
      rec.vals[i] = fromAttribute(e.attrs[i], v, up);
    }
    for (const c of node.children) {
      const i = e.index.get(c.tag);
      if (i === undefined) {
        // an inverse attribute: its children are relationships (or styled items) that point back at this entity
        if (c.tag === 'StyledByItem' && c.children.length && !c.children.some((r) => entityTagOf(r) || isRef(r))) { build(c, 'IFCSTYLEDITEM', { n, inv: c.tag }); continue; }   // the styled item's own attributes sit directly in the container
        for (const r of c.children) {
          const rup = entityTagOf(r) || (isRef(r) ? null : infer(r, c.tag, up));
          if (isRef(r)) { issue('inverse-ref', c.tag); continue; }
          if (!rup) { issue('unknown', c.tag); continue; }
          build(r, rup, { n, inv: c.tag });
        }
        continue;
      }
      const def = e.attrs[i];
      if (def.t.agg) {
        if (c.text.trim() && !c.children.length) { rec.vals[i] = fromAttribute(def, c.text, up); continue; }
        const bare = def.t.base !== 'S';
        if (def.t.agg === 1) set(c.tag, listOf(c, c.tag, up, bare), true);
        else {
          const nested = byPos(c, c.tag, up, def.t.agg, bare);
          if (nested === null) issue('nested-list', up + '.' + c.tag); else rec.vals[i] = nested;
        }
      } else if (c.children.length || isRef(c) || entityTagOf(c) || Object.keys(c.attrs).some((k) => !/^(xsi:|xmlns)/.test(k))) {
        rec.vals[i] = item(c, c.tag, up);
      } else rec.vals[i] = scalar(def, c.text, up);
    }
    if (fill) {
      const want = INVERSE[fill.inv];
      let idx = want !== undefined ? e.index.get(want) : undefined;
      if (idx === undefined || rec.vals[idx] !== '$') {
        const cand = e.attrs.map((a, k) => k).filter((k) => rec.vals[k] === '$' && /^(Relating|Related)/.test(e.attrs[k].name));
        idx = cand.length === 1 ? cand[0] : undefined;
      }
      if (idx === undefined) issue('inverse', fill.inv + ' in ' + up);
      else rec.vals[idx] = e.attrs[idx].t.agg ? '(#' + fill.n + ')' : '#' + fill.n;
    }
    return '#' + n;
  }

  for (const c of root.children) {
    if (c.tag === 'header') continue;
    if (c.tag === 'uos') { for (const d of c.children) { const up = entityTagOf(d); if (up) build(d, up); } continue; }
    const up = entityTagOf(c);
    if (up) build(c, up); else issue('top', c.tag);
  }
  if (!out.size) failAt('ifcxml.err.empty');
  const hdr = root.children.find((c) => c.tag === 'header');
  const h = (t) => (hdr && hdr.children.find((c) => c.tag === t)?.text.trim()) || '';
  const lines = [...out.entries()].sort((a, b) => a[0] - b[0]).map(([n, r]) => '#' + n + '=' + r.up + '(' + r.vals.join(',') + ');');
  const stepText = 'ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((\'ViewDefinition [ReferenceView]\'),\'2;1\');\nFILE_NAME(' + strLit(name + '.ifc') + ',' + strLit(h('time_stamp') || new Date().toISOString().slice(0, 19)) + ',(' + strLit(h('author')) + '),(' + strLit(h('organization')) + '),' + strLit(h('preprocessor_version')) + ',' + strLit('CadCraft ifcXML reader') + ',\'\');\nFILE_SCHEMA((\'' + schemaName + '\'));\nENDSEC;\nDATA;\n' + lines.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
  return { text: stepText, schema: schemaName, entities: out.size, issues: [...issues.values()] };
}

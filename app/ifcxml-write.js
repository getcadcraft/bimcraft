/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: XML text of an exchange file; developer errors only. */
/**
 * ifcxml-write.js — the STEP text of an IFC4 / IFC4x3 model written as XML (ifcXML), by the schema tables (./ifc/schema.js), the
 * reverse of ifcxml-read.js. Flat form: every instance is an element of its own with id="i<n>", each attribute that holds another
 * instance points at it (href / ref), so no relationship is nested under an inverse. DOM-free.
 *
 *   stepToIfcxml(bytes, { name }) → { data (UTF-8 bytes), schema, entities, issues: [{ code, what, n }] }   throws { code }
 *
 * Simple values are XML attributes; a list of numbers is one attribute with spaces; a list of texts, a select value and a nested
 * list that is not the usual 2 or 3 wide are child elements (a nested list's items carry pos="row column"). IFC2X3 is refused
 * here (ifcXML as read and written here is the IFC4 form): the caller moves the model to IFC4 first.
 */
import { scanStep, parseParams, DERIVED } from './ifc/step.js';
import { schemaFor } from './ifc/schema.js';

const NS = { IFC4: 'http://www.buildingsmart-tech.org/ifcXML/IFC4/Add2', IFC4X3: 'http://www.buildingsmart-tech.org/ifcXML/IFC4x3/ADD2' };
const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xa = (s) => x(s).replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');   // an attribute value keeps its line breaks
const xt = (s) => x(s).replace(/\r/g, '&#13;');
const failAt = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
/** The row width ifcxml-read.js gives a flat list of lists. */
export const rowWidth = (up) => (up === 'IFCCARTESIANPOINTLIST2D' ? 2 : 3);

export function stepToIfcxml(bytes, { name = 'model' } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ix = scanStep(b);
  const fileSchema = String(ix.header.schema?.[0] || ix.schema || '');
  if (/^IFC2X/i.test(fileSchema)) failAt('ifcxml.err.2x3');
  const S = schemaFor(fileSchema);
  const family = /^IFC4X3/i.test(fileSchema) ? 'IFC4X3' : 'IFC4';
  const issues = new Map();
  const issue = (code, what) => { const k = code + '|' + what; const o = issues.get(k) || { code, what, n: 0 }; o.n++; issues.set(k, o); };
  const typeOf = new Map();
  for (let i = 0; i < ix.count; i++) typeOf.set(ix.ids[i], ix.names[ix.types[i]]);
  const tag = (up) => S.pretty(up) || up;

  const real = (v) => String(v);
  /** A simple value as ifcXML text (not yet escaped). */
  const word = (v, def) => {
    if (typeof v === 'number') return real(v);
    if (typeof v === 'string') return v;
    if (v && v.enum !== undefined) {
      if (def && (def.base === 'b' || def.base === 'l')) return v.enum === 'T' ? 'true' : v.enum === 'F' ? 'false' : 'unknown';
      return String(v.enum).toLowerCase();
    }
    if (v && v.bin !== undefined) return v.bin;
    return null;
  };
  const posAttr = (pos) => (pos ? ' pos="' + pos.join(' ') + '"' : '');
  /** A typed value: <IfcLabel-wrapper>…</IfcLabel-wrapper>. */
  function wrapper(typeName, v, pos) {
    const t = tag(typeName);
    const code = S.typeCode(typeName) || '';
    const one = (w) => (w && w.enum !== undefined ? word(w, { base: /[bl]/.test(code) ? 'l' : 'e' }) : word(w));
    const body = Array.isArray(v) ? v.map(one).join(' ') : one(v);
    return '<' + t + '-wrapper' + posAttr(pos) + '>' + xt(body ?? '') + '</' + t + '-wrapper>';
  }
  /** One item of a list or of a select: a reference, a typed value or a plain value in its wrapper. */
  function item(v, def, pos, where) {
    if (v && v.ref !== undefined) {
      const up = typeOf.get(v.ref);
      if (!up || !S.has(up)) { issue('ref', where); return ''; }
      return '<' + tag(up) + ' xsi:nil="true" ref="i' + v.ref + '"' + posAttr(pos) + '/>';
    }
    if (v && v.typed !== undefined) return wrapper(v.typed, v.value, pos);
    if (v === null || v === undefined || v === DERIVED) { issue('unset', where); return ''; }
    const fallback = def.tname || (typeof v === 'string' ? 'IFCTEXT' : typeof v === 'number' ? (def.base === 'i' ? 'IFCINTEGER' : 'IFCREAL') : 'IFCLOGICAL');
    return wrapper(String(fallback).toUpperCase(), v, pos);
  }
  const plain = (v) => typeof v === 'number' || (!!v && v.enum !== undefined);

  const chunks = [];
  const enc = new TextEncoder();
  let buf = [];
  const out = (s) => { buf.push(s); if (buf.length > 4000) { chunks.push(enc.encode(buf.join(''))); buf = []; } };

  const h = ix.header.raw || {};
  const fn = Array.isArray(h.FILE_NAME) ? h.FILE_NAME : (ix.header.name && typeof ix.header.name === 'object' ? Object.values(ix.header.name) : []);
  const flat = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : typeof v === 'string' ? v : '');
  out('<?xml version="1.0" encoding="UTF-8"?>\n<ifcXML xmlns="' + NS[family] + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n');
  out('<header>\n<name>' + xt(name + '.ifcxml') + '</name>\n<time_stamp>' + new Date().toISOString().slice(0, 19) + '</time_stamp>\n<author>' + xt(flat(fn[2])) + '</author>\n<organization>' + xt(flat(fn[3]))
    + '</organization>\n<preprocessor_version>' + xt(flat(fn[4])) + '</preprocessor_version>\n<originating_system>BimCraft</originating_system>\n</header>\n');

  let entities = 0;
  for (let i = 0; i < ix.count; i++) {
    const id = ix.ids[i], up = ix.names[ix.types[i]];
    const e = up ? S.entity(up) : null;
    if (!e || e.abstract) { issue('entity', up || 'complex'); continue; }
    let params;
    try { params = parseParams(b, ix.starts[i], ix.ends[i]); } catch (err) { issue('broken', e.name); continue; }
    let attrs = '', kids = '';
    for (let k = 0; k < e.attrs.length; k++) {
      const a = e.attrs[k], def = a.t, v = params[k];
      if (v === null || v === undefined || v === DERIVED || e.derived.has(a.name)) continue;
      const where = e.name + '.' + a.name;
      if (!def.agg) {
        if (v.ref !== undefined) {
          if (def.base === 'S') { const s = item(v, def, null, where); if (s) kids += '<' + a.name + '>' + s + '</' + a.name + '>\n'; continue; }
          const t = typeOf.get(v.ref);
          if (!t || !S.has(t)) { issue('ref', where); continue; }
          kids += '<' + a.name + ' xsi:type="' + tag(t) + '" xsi:nil="true" href="i' + v.ref + '"/>\n';
        } else if (v.typed !== undefined) kids += '<' + a.name + '>' + wrapper(v.typed, v.value) + '</' + a.name + '>\n';
        else {
          const s = word(v, def);
          if (s === null) issue('value', where); else attrs += ' ' + a.name + '="' + xa(s) + '"';
        }
        continue;
      }
      if (!Array.isArray(v)) { issue('value', where); continue; }
      const scalarBase = !/[sSE]/.test(def.base);
      if (def.agg === 1 && scalarBase && v.every(plain)) { attrs += ' ' + a.name + '="' + v.map((w) => word(w, def)).join(' ') + '"'; continue; }
      if (def.agg === 2 && scalarBase && v.every((r) => Array.isArray(r) && r.length === rowWidth(up) && r.every(plain))) {
        attrs += ' ' + a.name + '="' + v.map((r) => r.map((w) => word(w, def)).join(' ')).join(' ') + '"';
        continue;
      }
      let inner = '';
      const walk = (list, depth, pos) => list.forEach((w, n) => {
        if (depth > 1) { if (Array.isArray(w)) walk(w, depth - 1, [...pos, n]); else issue('value', where); } else inner += item(w, def, def.agg > 1 ? [...pos, n] : null, where);
      });
      walk(v, def.agg, []);
      kids += '<' + a.name + '>' + inner + '</' + a.name + '>\n';
    }
    const t = e.name;
    out(kids ? '<' + t + ' id="i' + id + '"' + attrs + '>\n' + kids + '</' + t + '>\n' : '<' + t + ' id="i' + id + '"' + attrs + '/>\n');
    entities++;
  }
  if (!entities) failAt('ifcxml.err.empty');
  out('</ifcXML>\n');
  chunks.push(enc.encode(buf.join('')));
  const data = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { data.set(c, at); at += c.length; }
  return { data, schema: fileSchema.toUpperCase(), entities, issues: [...issues.values()] };
}


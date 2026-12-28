/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and STEP text; the words a person reads come from lang/en.json (industry.*, ifcxml.err.*). */
/**
 * ifcxml2x3-read.js — an IFC2X3 model written as XML in the form published with IFC2x3 (ifcXML2x3: ISO 10303-28 edition 2
 * configuration, root iso_10303_28) turned back into STEP text, by BimCraft's own schema table (./ifc/schema.js). The IFC4 form
 * (root ifcXML) is read by ifcxml-read.js.
 *
 * Its own small tokenizer, one instance at a time, so a large file is never held as a tree of nodes. The file is untrusted: no
 * DOCTYPE or entity declarations, only the five predefined entities and numeric references, bounded depth. Text is kept exactly
 * (a value of blanks stays a value of blanks). Accepts instances nested inside the attribute that holds them, `ref` or `href`,
 * any namespace prefix, and `pos` on aggregate items.
 *
 *   isIfcxml2x3(headText) → true when the document's root element is iso_10303_28 (or uos)
 *   ifcxml2x3ToStep(text, { name }) → { text (STEP), schema: 'IFC2X3', entities, issues: [{ code, what, n }] }   throws { code }
 */
import { schemaFor } from './ifc/schema.js';
import { formatReal, formatString } from './ifc/step.js';

export const isIfcxml2x3 = (head) => /^﻿?\s*(?:<\?[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*)*<(?:[A-Za-z_][\w.-]*:)?(?:iso_10303_28|uos)[\s/>]/.test(String(head).slice(0, 4000));

const failAt = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const bad = (why) => failAt('ifcxml.err.xml', { why });
const PREDEF = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, g) => {
  if (g[0] !== '#') { if (g in PREDEF) return PREDEF[g]; return bad('the entity &' + g + '; is not declared'); }
  const cp = g[1] === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
  if (!(cp >= 0x20 || cp === 9 || cp === 10 || cp === 13) || cp > 0x10ffff) return bad('a character reference outside the allowed range');
  return String.fromCodePoint(cp);
}));
const local = (s) => { const k = s.indexOf(':'); return k < 0 ? s : s.slice(k + 1); };

/** A pull tokenizer: next() → { open, tag, attrs, self } | { close, tag } | { text } | null. */
function tokens(s) {
  let i = s.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = s.length;
  const NAME = /[A-Za-z_][\w.:-]*/y, WS = /\s*/y;
  const ws = () => { WS.lastIndex = i; WS.exec(s); i = WS.lastIndex; };
  const nameAt = () => { NAME.lastIndex = i; const m = NAME.exec(s); if (!m) bad('a name is expected at position ' + i); i = NAME.lastIndex; return m[0]; };
  const past = (end, from, what) => { const e = s.indexOf(end, from); if (e < 0) bad(what + ' is not closed'); i = e + end.length; return e; };
  return function next() {
    for (;;) {
      if (i >= n) return null;
      if (s[i] !== '<') {
        let e = s.indexOf('<', i);
        if (e < 0) e = n;
        const text = unescape(s.slice(i, e).replace(/\r\n?/g, '\n'));
        i = e;
        return { text };
      }
      if (s.startsWith('<!--', i)) { past('-->', i + 4, 'a comment'); continue; }
      if (s.startsWith('<![CDATA[', i)) { const from = i + 9, e = past(']]>', from, 'a CDATA section'); return { text: s.slice(from, e) }; }
      if (s.startsWith('<?', i)) { past('?>', i + 2, 'a processing instruction'); continue; }
      if (s.startsWith('<!', i)) bad('a DOCTYPE or entity declaration is not accepted');
      if (s[i + 1] === '/') { i += 2; const tag = nameAt(); ws(); if (s[i] !== '>') bad('a closing tag is not finished'); i++; return { close: true, tag }; }
      i++;
      const tag = nameAt();
      const attrs = {};
      for (;;) {
        ws();
        if (s[i] === '>') { i++; return { open: true, tag, attrs, self: false }; }
        if (s[i] === '/' && s[i + 1] === '>') { i += 2; return { open: true, tag, attrs, self: true }; }
        const a = nameAt();
        ws();
        if (s[i] !== '=') bad('the attribute ' + a + ' has no value');
        i++; ws();
        const q = s[i];
        if (q !== '"' && q !== "'") bad('the attribute ' + a + ' value is not quoted');
        const from = i + 1, e = past(q, from, 'an attribute value');
        attrs[a] = unescape(s.slice(from, e));
      }
    }
  };
}

/** The element that opened with `t`, read to its end: { tag (no prefix), attrs, kids, text }. */
function element(t, next, depth) {
  if (depth > 100) bad('elements are nested too deeply');
  const node = { tag: local(t.tag), attrs: t.attrs, kids: [], text: '' };
  if (t.self) return node;
  for (;;) {
    const u = next();
    if (!u) bad('the element <' + t.tag + '> is not closed');
    if (u.close) { if (u.tag !== t.tag) bad('the closing tag </' + u.tag + '> does not match'); return node; }
    if (u.open) node.kids.push(element(u, next, depth + 1)); else node.text += u.text;
  }
}

export function ifcxml2x3ToStep(text, { name = 'ifcXML' } = {}) {
  const S = schemaFor('IFC2X3');
  const issues = new Map();
  const issue = (code, what) => { const k = code + '|' + what; const o = issues.get(k) || { code, what, n: 0 }; o.n++; issues.set(k, o); };
  const next = tokens(String(text));

  // ids: "i12" keeps the number 12; any other id gets a number of its own above every such number
  const numOf = new Map(), taken = new Set();
  let free = 1;
  const numFor = (xid) => {
    let n = numOf.get(xid);
    if (n !== undefined) return n;
    const m = /^i([1-9]\d{0,8})$/.exec(xid);
    n = m && !taken.has(Number(m[1])) ? Number(m[1]) : 0;
    if (!n) { while (taken.has(free)) free++; n = free; }
    taken.add(n);
    numOf.set(xid, n);
    return n;
  };
  const fresh = () => { while (taken.has(free)) free++; taken.add(free); return free; };
  const records = new Map();   // number → STEP line
  const refd = new Set();

  const refAttr = (node) => {
    if (node.attrs.ref !== undefined) return node.attrs.ref;
    const h = node.attrs.href;
    return h === undefined ? undefined : h.replace(/^#/, '');
  };
  const isEntity = (tag) => S.has(tag.toUpperCase());
  const isNil = (node) => (node.attrs['xsi:nil'] === 'true' || node.attrs['xsi:nil'] === '1') && refAttr(node) === undefined && !node.kids.length && !node.text.trim() && node.attrs.id === undefined;

  /** A simple value of kind r n i b l e x s as a STEP token. */
  function literal(kind, v, where) {
    if (kind === 's') return formatString(v);
    const w = v.trim();
    if (kind === 'r' || kind === 'n' || kind === 'i') {
      const x = Number(w);
      if (w === '' || !Number.isFinite(x)) { issue('value', where); return '$'; }
      return kind === 'i' ? String(Math.round(x)) : formatReal(x);
    }
    if (kind === 'b' || kind === 'l') return /^(true|1)$/.test(w) ? '.T.' : /^(false|0)$/.test(w) ? '.F.' : kind === 'l' && w === 'unknown' ? '.U.' : (issue('value', where), '$');
    if (kind === 'e') { if (!/^[A-Za-z0-9_]+$/.test(w)) { issue('value', where); return '$'; } return '.' + w.toUpperCase() + '.'; }
    if (kind === 'x') return '"' + w.replace(/[^0-9A-Fa-f]/g, '') + '"';
    return formatString(v);
  }
  /** The aggregate items of a node, in `pos` order when every item carries one. */
  function ordered(kids) {
    if (!kids.length || !kids.every((k) => k.attrs.pos !== undefined || k.attrs['ex:pos'] !== undefined)) return kids;
    return kids.slice().sort((a, b) => Number(a.attrs.pos ?? a.attrs['ex:pos']) - Number(b.attrs.pos ?? b.attrs['ex:pos']));
  }
  /** One item of an aggregate or of a select: an instance, a reference, or a value in the element named after its type. */
  function item(node, def, where) {
    if (isEntity(node.tag)) return instance(node);
    if (/-wrapper$/.test(node.tag)) return literal(def.base === 'S' ? 's' : def.base, node.text, where);
    const up = node.tag.toUpperCase(), code = S.typeCode(up);
    if (!code || !S.pretty(up)) { issue('unknown', node.tag); return '$'; }
    const kind = code.replace(/^\[+/, '')[0];
    const lit = code[0] === '[' ? '(' + ordered(node.kids).map((k) => literal(kind, k.text, where)).join(',') + ')' : literal(kind, node.text, where);
    return def.base === 'S' ? up + '(' + lit + ')' : lit;
  }
  /** An entity element (or a reference to one) → "#n". */
  function instance(node) {
    const ref = refAttr(node);
    if (ref !== undefined) { const n = numFor(ref); refd.add(n); return '#' + n; }
    const up = node.tag.toUpperCase(), e = S.entity(up);
    if (!e || e.abstract) { issue('abstract', node.tag); return '$'; }
    const n = node.attrs.id !== undefined ? numFor(node.attrs.id) : fresh();
    if (records.has(n)) { issue('twice', node.attrs.id || e.name); return '#' + n; }
    records.set(n, '');
    const vals = e.attrs.map((a) => (e.derived.has(a.name) ? '*' : '$'));
    for (const c of node.kids) {
      const k = e.index.get(c.tag);
      if (k === undefined) { issue('attr', e.name + '.' + c.tag); continue; }
      if (e.derived.has(c.tag) || isNil(c)) continue;
      const def = e.attrs[k].t, where = e.name + '.' + c.tag;
      const ownAgg = def.tname && String(S.typeCode(def.tname) || '')[0] === '[';
      if (def.agg) {
        // a defined type over an aggregate may also come inside its own element
        const inner = ownAgg && c.kids.length === 1 && c.kids[0].tag.toUpperCase() === def.tname ? c.kids[0].kids : c.kids;
        vals[k] = '(' + ordered(inner).map((x) => (ownAgg ? literal(def.base, x.text, where) : item(x, def, where))).join(',') + ')';
      } else if (def.base === 'S' || def.base === 'E') {
        if (c.kids.length === 1) vals[k] = item(c.kids[0], def, where);
        else if (refAttr(c) !== undefined) { const r = numFor(refAttr(c)); refd.add(r); vals[k] = '#' + r; }
        else issue('value', where);
      } else if (c.kids.length === 1) vals[k] = item(c.kids[0], def, where);
      else vals[k] = literal(def.base, c.text, where);
    }
    records.set(n, '#' + n + '=' + up + '(' + vals.join(',') + ');');
    return '#' + n;
  }

  // ---- the document: root, header, uos, instances one at a time
  const header = {};
  let depth = 0, rootSeen = false;
  const open = [];
  for (;;) {
    const t = next();
    if (!t) break;
    if (t.text !== undefined) { if (!open.length && t.text.trim()) bad('text outside the root element'); continue; }
    if (t.close) { if (open.pop() !== t.tag) bad('the closing tag </' + t.tag + '> does not match'); depth--; continue; }
    const tag = local(t.tag);
    if (!rootSeen) {
      if (tag !== 'iso_10303_28' && tag !== 'uos') failAt('ifcxml.err.root');
      rootSeen = true;
    } else if (!open.length) bad('more than one root element');
    else if (/^iso_10303_28_header$/.test(tag)) { for (const k of element(t, next, 0).kids) header[k.tag] = k.text.trim(); continue; }
    else if (tag !== 'uos') {
      if (isEntity(tag)) instance(element(t, next, 0)); else { issue('top', tag); element(t, next, 0); }
      continue;
    }
    if (!t.self) { open.push(t.tag); depth++; }
  }
  if (!rootSeen) failAt('ifcxml.err.root');
  if (open.length) bad('the element <' + open[open.length - 1] + '> is not closed');
  if (!records.size) failAt('ifcxml.err.empty');
  for (const n of refd) if (!records.has(n)) issue('ref', '#' + n);

  const str = (v) => formatString(v || '');
  const lines = [...records.keys()].sort((a, b) => a - b).map((n) => records.get(n));
  const stepText = 'ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((' + str(header.documentation || 'ViewDefinition [CoordinationView]') + '),\'2;1\');\nFILE_NAME(' + str(name + '.ifc') + ',' + str(header.time_stamp || new Date().toISOString().slice(0, 19))
    + ',(' + str(header.author) + '),(' + str(header.organization) + '),' + str(header.preprocessor_version) + ',' + str('CadCraft ifcXML reader') + ',' + str(header.authorization) + ');\nFILE_SCHEMA((\'IFC2X3\'));\nENDSEC;\nDATA;\n'
    + lines.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
  return { text: stepText, schema: 'IFC2X3', entities: records.size, issues: [...issues.values()] };
}

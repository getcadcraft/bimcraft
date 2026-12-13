/* SPDX-License-Identifier: Apache-2.0 */
/**
 * query.js — Query (MW.365): one typed line about the model, answered as a table. Our own small language, written from
 * scratch; no database engine, no dependency. No DOM: bin/test-bimcraft.mjs --query runs it in Node on the property index
 * (ifc-props.js propertyIndex), the same index Find (ifc-find.js) reads.
 *
 *   select <columns> from <kind> [join <kind> on host|contains|level|type|room] [where <conditions>]
 *          [group by <columns>] [order by <column> [desc]] [limit n]
 *
 *   columns      name type level material class id tag, quantities (length width height depth area volume weight),
 *                `Set.Property` or a bare property name; `kind.column` after a join (walls.name, wall.name);
 *                aggregates count, sum x, avg x, min x, max x  (also written sum(x), count(*))
 *   conditions   = is != < <= > >= contains starts, `has x`, and or not, brackets; a number may carry a unit (> 10 m2, < 2.4 m)
 *   words        not case sensitive; a name with spaces goes in quotes
 *
 *   parse(text) → { ok: true, ast } | { ok: false, error }        error = { code, line, column, word, expected: [..], candidates?: [..] }
 *   run(text | ast, ctx, { limit, maxRows }) → { ok: true, columns, rows, keys, total, truncated, ms, grouped }
 *                                              | { ok: false, error }
 *     ctx = { ix, unitMm = 1, scales = { length, area, volume }: m, m² and m³ per file unit (else worked out from unitMm), links = { host: Map(id → id), contains: Map(id → [id]), room: Map(id → [spaceId]) }, spaces = ix of spaces,
 *             extra = { 'x:width': Map(id → value in file units) } }
 *     columns [{ label, kind: 'text' | 'number', dim: '' | 'length' | 'area' | 'volume' }]; rows [[cell…]];
 *     keys [[element key…]] — what a click on the row selects (the group's elements for a grouped row)
 *   describe(error) → one English sentence ("line 1, column 28: 'fom' not understood, expected from") for places with no language
 *     system (the assistant tool, tests); the panel builds its own sentence from the code through the language file
 *   KINDS, FIELD_WORDS    the kind words and the quantity words, for completion
 *   MAX_ROWS              the most rows a run returns (100,000)
 *
 * Read only: nothing here writes to the model. Lengths, areas and volumes of quantities are given in metres, m² and m³
 * (file units converted by ctx.unitMm); every other property is as stored. Sums are plain 64-bit floating point added in
 * element order and rounded to 9 decimals when shown, so a total equals the schedule's within rounding.
 */
import { parse as readUnit } from './unit-table.js';

export const MAX_ROWS = 100000;

// ---------------------------------------------------------------------------------------------- kinds
// kind word (singular) → class prefixes (lower case, matched at the start of the IFC class); '' = every element
const KIND = {
  wall: ['ifcwall'], door: ['ifcdoor'], window: ['ifcwindow'], slab: ['ifcslab'], floor: ['ifcslab'], column: ['ifccolumn'], beam: ['ifcbeam'],
  roof: ['ifcroof'], stair: ['ifcstair'], railing: ['ifcrailing'], covering: ['ifccovering'], ceiling: ['ifccovering'], member: ['ifcmember'], plate: ['ifcplate'],
  footing: ['ifcfooting'], pile: ['ifcpile'], ramp: ['ifcramp'], curtainwall: ['ifccurtainwall'], furniture: ['ifcfurnishingelement', 'ifcfurniture'],
  opening: ['ifcopeningelement'], proxy: ['ifcbuildingelementproxy'], pipe: ['ifcpipesegment', 'ifcpipefitting'], duct: ['ifcductsegment', 'ifcductfitting'],
  element: [''],
};
const IRREGULAR = { stairs: 'stair', roofs: 'roof', ceilings: 'ceiling', coverings: 'covering', furnishings: 'furniture', proxies: 'proxy', opening: 'opening' };
export const KINDS = Object.keys(KIND);

/** A kind word → { word, prefixes } | null. IFC class names (IfcWall, ifcwallstandardcase) are kinds as they are. */
export function kindOf(word) {
  const w = String(word).toLowerCase();
  if (/^ifc[a-z0-9]+$/.test(w)) return { word: w, prefixes: [w], exact: true };
  let s = IRREGULAR[w] || w;
  if (!KIND[s]) { if (s.endsWith('ies')) s = s.slice(0, -3) + 'y'; else if (s.endsWith('es') && KIND[s.slice(0, -2)]) s = s.slice(0, -2); else if (s.endsWith('s')) s = s.slice(0, -1); }
  return KIND[s] ? { word: s, prefixes: KIND[s] } : null;
}

// ---------------------------------------------------------------------------------------------- fields
const BUILTIN = { name: 'name', type: 'type', level: 'storey', storey: 'storey', material: 'material', class: 'cls', tag: 'tag', id: 'guid', guid: 'guid', longname: 'longname', objecttype: 'objtype', predefined: 'predefined' };
// quantity words → property labels, in the order they are tried; the model's own quantity sets (Qto_…) win
const QUANT = {
  length: ['Length', 'NetLength', 'GrossLength'], width: ['Width', 'OverallWidth', 'NominalWidth'], height: ['Height', 'OverallHeight', 'NominalHeight'], depth: ['Depth'],
  thickness: ['Thickness', 'Width'], perimeter: ['Perimeter', 'GrossPerimeter'],
  area: ['NetSideArea', 'NetArea', 'NetFloorArea', 'GrossSideArea', 'GrossArea', 'GrossFloorArea', 'Area'], volume: ['NetVolume', 'GrossVolume', 'Volume'], weight: ['NetWeight', 'GrossWeight', 'Weight', 'Mass'],
};
export const FIELD_WORDS = [...new Set([...Object.keys(BUILTIN), ...Object.keys(QUANT)])];
const dimOfWord = (w) => (/area/i.test(w) ? 'area' : /volume/i.test(w) ? 'volume' : /weight|mass/i.test(w) ? '' : /length|width|height|depth|thickness|perimeter/i.test(w) ? 'length' : '');
const AGGS = ['count', 'sum', 'avg', 'min', 'max'];
const JOINS = ['host', 'contains', 'level', 'type', 'room'];
const CLAUSES = ['select', 'from', 'join', 'where', 'group', 'order', 'limit'];

// ---------------------------------------------------------------------------------------------- errors
/** The one "expected" entry that is a description, not a word: query-ui words it through t('query.err.expect.kind'). */
export const EXPECT_KIND = 'a kind of element';   // i18n-ignore: the key is the person's wording; this is the AI-facing text
const err = (code, tok, expected, extra) => ({ ok: false, error: { code, line: tok ? tok.line : 1, column: tok ? tok.col : 1, word: tok ? tok.text : '', expected: expected || [], ...(extra || {}) } });
class QErr extends Error { constructor(e) { super(e.code); this.q = e; } }
const fail = (code, tok, expected, extra) => { throw new QErr(err(code, tok, expected, extra).error); };

export function describe(e) {
  if (!e) return '';
  const at = 'line ' + e.line + ', column ' + e.column + ': ';
  const exp = e.expected && e.expected.length ? ', expected ' + e.expected.join(' or ') : '';
  switch (e.code) {
    case 'empty': return at + 'nothing to run' + exp;   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'word': return at + "'" + e.word + "' not understood" + exp;   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'end': return at + 'the line ends too soon' + exp;   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'quote': return at + 'a quote is not closed';   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'char': return at + "the character '" + e.word + "' is not understood";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'number': return at + "'" + e.word + "' is not a number" + exp;   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'unit': return at + "'" + e.word + "' is not a unit that fits";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'kind': return at + "'" + e.word + "' is not a kind of element" + exp;   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'column': return at + "no column or property '" + e.word + "' in this model" + (e.candidates && e.candidates.length ? ', did you mean ' + e.candidates.join(', ') : '');   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'ambiguous': return at + "'" + e.word + "' is in more than one property set: " + (e.candidates || []).join(', ');   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'plain': return at + "'" + e.word + "' must be in group by, or sit inside count, sum, avg, min or max";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'agg': return at + "'" + e.word + "' needs a number column";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'orderby': return at + "order by names a column of the select; '" + e.word + "' is not one of: " + (e.candidates || []).join(', ');   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'links': return at + "this model has no '" + e.word + "' links to join on";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'qualifier': return at + "'" + e.word + "' is not a kind in this query";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    case 'limit': return at + "limit needs a whole number";   // i18n-ignore: English text for the AI assistant tool result; query-ui words the same errors through t
    default: return at + e.code;
  }
}

// ---------------------------------------------------------------------------------------------- tokens
function tokenize(text) {
  const toks = [];
  let i = 0, line = 1, ls = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '\n') { line++; ls = i + 1; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    const col = i - ls + 1, at = { line, col };
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < n && text[j] !== c) { s += text[j]; j++; }
      if (j >= n) fail('quote', { ...at, text: c + s });
      toks.push({ t: 'str', text: s, raw: text.slice(i, j + 1), ...at }); i = j + 1; continue;
    }
    const m = /^(?:\d+(?:[.,]\d+)?|[.]\d+)(?:[eE][-+]?\d+)?/.exec(text.slice(i, i + 40));
    if (m && !/^[A-Za-z_]/.test(text[i])) {
      let s = m[0];
      if (s.includes(',') && /\d,\d/.test(s) && false) s = s.replace(',', '.');   // a comma separates columns; decimals use a point
      if (s.includes(',')) s = s.slice(0, s.indexOf(','));
      toks.push({ t: 'num', text: s, value: Number(s), ...at }); i += s.length; continue;
    }
    if (/[A-Za-z_À-￿]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_.À-￿]/.test(text[j])) j++;
      while (j > i + 1 && text[j - 1] === '.') j--;
      toks.push({ t: 'word', text: text.slice(i, j), low: text.slice(i, j).toLowerCase(), ...at }); i = j; continue;
    }
    const two = text.slice(i, i + 2);
    if (['<=', '>=', '!=', '<>', '=='].includes(two)) { toks.push({ t: 'op', text: two === '<>' ? '!=' : two === '==' ? '=' : two, ...at }); i += 2; continue; }
    if ('=<>'.includes(c)) { toks.push({ t: 'op', text: c, ...at }); i++; continue; }
    if (c === ',') { toks.push({ t: ',', text: c, ...at }); i++; continue; }
    if (c === '(' || c === ')') { toks.push({ t: c, text: c, ...at }); i++; continue; }
    if (c === '*') { toks.push({ t: 'star', text: c, ...at }); i++; continue; }
    fail('char', { ...at, text: c });
  }
  toks.push({ t: 'end', text: '', line, col: n - ls + 1 });
  return toks;
}

// ---------------------------------------------------------------------------------------------- parser
function parseTokens(toks) {
  let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const isW = (w) => peek().t === 'word' && peek().low === w;
  const eatW = (w) => { if (isW(w)) { p++; return true; } return false; };
  const need = (w) => { if (!eatW(w)) bad([w]); };
  const bad = (expected) => { const k = peek(); if (k.t === 'end') fail('end', k, expected); fail('word', k, expected); };

  // a column reference: word | "quoted name" | word.word(.word)
  const colRef = () => {
    const k = peek();
    if (k.t === 'str') { p++; return { name: k.text, tok: k, quoted: true }; }
    if (k.t === 'word' && !CLAUSES.includes(k.low)) { p++; return { name: k.text, tok: k }; }
    bad(['a column']);
  };
  const column = () => {
    const k = peek();
    if (k.t === 'word' && AGGS.includes(k.low)) {
      const nx = toks[p + 1];
      const paren = nx.t === '(';
      const afterName = paren ? toks[p + 2] : nx;
      if (k.low === 'count' && !paren) { p++; return { agg: 'count', tok: k }; }
      if (k.low === 'count' && (afterName.t === 'star' || afterName.t === ')')) {
        p += 2; if (peek().t === 'star') p++; if (peek().t !== ')') bad([')']); p++;
        return { agg: 'count', tok: k };
      }
      p++; if (paren) p++;
      const ref = colRef();
      if (paren) { if (peek().t !== ')') bad([')']); p++; }
      return { agg: k.low, ref, tok: k };
    }
    return { ref: colRef(), tok: k };
  };
  const list = (one) => { const out = [one()]; while (peek().t === ',') { p++; out.push(one()); } return out; };

  // values and conditions
  const value = () => {
    const k = peek();
    if (k.t === 'num') {
      p++;
      const u = peek();
      if (u.t === 'word' && !['and', 'or', 'not', 'group', 'order', 'limit', 'desc', 'asc', 'join', 'where'].includes(u.low) && u.line === k.line) {
        p++;
        let r = null;
        for (const kind of ['length', 'area', 'volume', 'mass']) { const x = readUnit(k.text + ' ' + u.text, kind); if (x.ok) { r = { value: x.value, dim: kind === 'mass' ? '' : kind, text: k.text + ' ' + u.text }; break; } }
        if (!r) fail('unit', u);
        return { num: r.value, dim: r.dim, tok: k, text: r.text };
      }
      return { num: k.value, dim: null, tok: k, text: k.text };
    }
    if (k.t === 'str') { p++; return { str: k.text, tok: k }; }
    if (k.t === 'word' && !CLAUSES.includes(k.low) && !['and', 'or', 'not', 'has'].includes(k.low)) { p++; return { str: k.text, tok: k }; }
    bad(['a value']);
  };
  const cond = () => {
    let l = andC();
    while (isW('or')) { p++; l = { or: [l, andC()] }; }
    return l;
  };
  const andC = () => {
    let l = notC();
    while (isW('and')) { p++; l = { and: [l, notC()] }; }
    return l;
  };
  const notC = () => {
    if (isW('not')) { p++; return { not: notC() }; }
    if (peek().t === '(') { p++; const c = cond(); if (peek().t !== ')') bad([')']); p++; return c; }
    return atom();
  };
  const atom = () => {
    if (isW('has')) { p++; return { has: colRef() }; }
    const ref = colRef();
    const k = peek();
    let op = null;
    if (k.t === 'op') { p++; op = k.text; }
    else if (k.t === 'word' && ['is', 'contains', 'starts'].includes(k.low)) {
      p++; op = k.low === 'is' ? '=' : k.low;
      if (k.low === 'is' && isW('not')) { p++; op = '!='; }
      if (k.low === 'starts' && isW('with')) p++;
    } else bad(['= != < <= > >=', 'contains', 'starts', 'is']);
    return { ref, op, val: value() };
  };

  need0();
  function need0() { if (!isW('select')) { if (peek().t === 'end') fail('empty', peek(), ['select']); bad(['select']); } p++; }
  const ast = { select: list(column), from: null, joins: [], where: null, group: [], order: null, limit: null };
  if (!isW('from')) bad(['from']);
  p++;
  const kindTok = peek();
  if (kindTok.t !== 'word') bad([EXPECT_KIND]);
  p++;
  const k0 = kindOf(kindTok.text);
  if (!k0) fail('kind', kindTok, ['walls', 'doors', 'windows', 'slabs', 'columns', 'beams', 'elements']);
  ast.from = { ...k0, text: kindTok.text, tok: kindTok };
  while (isW('join')) {
    p++;
    const jt = peek();
    if (jt.t !== 'word') bad([EXPECT_KIND]);
    p++;
    const jk = kindOf(jt.text);
    if (!jk) fail('kind', jt, ['walls', 'doors', 'windows', 'slabs', 'columns', 'beams', 'elements']);
    need('on');
    const ot = peek();
    if (ot.t !== 'word' || !JOINS.includes(ot.low)) { if (ot.t === 'end') fail('end', ot, JOINS); fail('word', ot, JOINS); }
    p++;
    ast.joins.push({ ...jk, text: jt.text, on: ot.low, tok: jt });
  }
  if (isW('where')) { p++; ast.where = cond(); }
  if (isW('group')) { p++; need('by'); ast.group = list(colRef); }
  if (isW('order')) {
    p++; need('by');
    const c = column();
    let desc = false;
    if (isW('desc')) { p++; desc = true; } else if (isW('asc')) p++;
    ast.order = { col: c, desc };
  }
  if (isW('limit')) {
    p++;
    const k = peek();
    if (k.t !== 'num' || !Number.isInteger(k.value) || k.value < 0) fail('limit', k);
    p++; ast.limit = k.value;
  }
  if (peek().t !== 'end') {
    const left = [];
    if (!ast.where && !ast.group.length && !ast.order && ast.limit === null) left.push('join', 'where', 'group', 'order', 'limit');
    else if (!ast.group.length && !ast.order && ast.limit === null) left.push('group', 'order', 'limit');
    else if (!ast.order && ast.limit === null) left.push('order', 'limit');
    else if (ast.limit === null) left.push('limit');
    // a near miss ("fom") gets the keyword it is closest to
    bad(left);
  }
  return ast;
}

export function parse(text) {
  const src = String(text ?? '');
  if (!src.trim()) return err('empty', { line: 1, col: 1, text: '' }, ['select']);
  try { return { ok: true, ast: parseTokens(tokenize(src)) }; } catch (e) { if (e instanceof QErr) return { ok: false, error: e.q }; throw e; }
}

// ---------------------------------------------------------------------------------------------- column resolution
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const leven = (a, b) => { const m = a.length, n = b.length; if (!m || !n) return Math.max(m, n); let prev = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; };

function makeResolver(ctx) {
  const ix = ctx.ix, cache = new Map();
  const mm = Number(ctx.unitMm) > 0 ? Number(ctx.unitMm) : 1;
  const sc = ctx.scales || {};   // metres, m² and m³ per file unit: a file may state its area and volume units apart from its length unit
  const scale = { length: sc.length ?? mm / 1000, area: sc.area ?? (mm / 1000) ** 2, volume: sc.volume ?? (mm / 1000) ** 3, '': 1 };
  const fields = ix.fields || [];
  const extra = ctx.extra || {};
  const names = () => [...FIELD_WORDS, ...fields.filter((f) => f.group).map((f) => f.label)];
  const get = (src) => src;
  function resolve(ref, onIds) {
    const key = ref.name.toLowerCase() + (onIds ? '|' + onIds.length + ':' + (onIds[0] ?? '') : '');
    if (cache.has(key)) return cache.get(key);
    const r = resolveOne(ref, onIds);
    cache.set(key, r);
    return r;
  }
  // several sets carry the name: those that have a value on the kind asked about are the candidates
  const narrow = (hits, onIds) => {
    if (hits.length < 2 || !onIds) return hits;
    const m = hits.filter((x) => { const v = ix.values(x.id); for (const id of onIds) if (v.has(id)) return true; return false; });
    return m.length ? m : hits;
  };
  function resolveOne(ref, onIds) {
    const raw = ref.name, low = raw.toLowerCase();
    const mk = (fid, dim, label, map) => ({ fid, dim, label: label || raw, map: map || ix.values(fid), k: scale[dim] });
    // Set.Property
    const dot = raw.indexOf('.');
    if (dot > 0) {
      const f = fields.find((x) => x.group && (x.group + '.' + x.label).toLowerCase() === low);
      if (f) return mk(f.id, /^qto_/i.test(f.group) ? dimOfWord(f.label) : '', raw);
    }
    if (BUILTIN[low]) {
      const fid = BUILTIN[low];
      if (low === 'id' && !ix.values('guid').size) return mk('guid', '', raw);
      return mk(fid, '', raw);
    }
    // quantity words, then a bare property name
    if (QUANT[low]) {
      if (extra['x:' + low] && !fields.some((x) => x.group && QUANT[low].some((a) => a.toLowerCase() === x.label.toLowerCase()))) return mk('x:' + low, dimOfWord(low), raw, extra['x:' + low]);
      for (const alias of QUANT[low]) {
        const hits = fields.filter((x) => x.group && x.label.toLowerCase() === alias.toLowerCase());
        if (!hits.length) continue;
        const q = hits.filter((x) => /^qto_/i.test(x.group));
        const pick = q.length ? q : hits;
        if (pick.length > 1) {
          // a field several element kinds carry (Qto_WallBaseQuantities, Qto_SlabBaseQuantities): the one the most elements have wins
          // when it is clearly the biggest; else say which
          const sorted = [...pick].sort((a, b) => b.count - a.count);
          if (!(sorted[0].count > sorted[1].count)) return { error: { code: 'ambiguous', candidates: pick.map((x) => x.group + '.' + x.label) } };
          return mk(sorted[0].id, /^qto_/i.test(sorted[0].group) || true ? dimOfWord(sorted[0].label) : '', raw);
        }
        return mk(pick[0].id, /^qto_/i.test(pick[0].group) || QUANT[low] ? dimOfWord(pick[0].label) : '', raw);
      }
      if (extra['x:' + low]) return mk('x:' + low, dimOfWord(low), raw, extra['x:' + low]);
      return { error: { code: 'column', candidates: close(low) } };
    }
    const hits = narrow(fields.filter((x) => x.group && (x.label.toLowerCase() === low || norm(x.label) === norm(raw))), onIds);
    if (hits.length === 1) return mk(hits[0].id, /^qto_/i.test(hits[0].group) ? dimOfWord(hits[0].label) : '', raw);
    if (hits.length > 1) return { error: { code: 'ambiguous', candidates: hits.map((x) => x.group + '.' + x.label) } };
    return { error: { code: 'column', candidates: close(low) } };
  }
  function close(low) {
    const all = [...new Set(names())];
    return all.map((n) => [n, leven(low, n.toLowerCase())]).filter(([n, d]) => d <= Math.max(2, Math.floor(low.length / 3))).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([n]) => n);
  }
  return { resolve, get };
}

// ---------------------------------------------------------------------------------------------- run
const num = (v) => (typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(',', '.'))) ? Number(v.replace(',', '.')) : null));
const low = (v) => String(v ?? '').trim().toLowerCase();
const COLLATE = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const round9 = (v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 : v);

export function run(input, ctx, { limit = null, maxRows = MAX_ROWS } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  let ast = input;
  if (typeof input === 'string') { const r = parse(input); if (!r.ok) return r; ast = r.ast; }
  try { return exec(ast, ctx, limit, maxRows, t0); } catch (e) { if (e instanceof QErr) return { ok: false, error: e.q }; throw e; }
}

function exec(ast, ctx, capLimit, maxRows, t0) {
  const ix = ctx.ix;
  const R = makeResolver(ctx);
  const links = ctx.links || {};
  const sides = [{ ...ast.from, as: 'L', words: new Set([ast.from.word, ast.from.text.toLowerCase()]) }];
  // qualifiers: kind words (wall, walls) → side
  const qual = new Map();
  const addQ = (side, w) => { const k = w.toLowerCase(); if (!qual.has(k)) qual.set(k, side); };
  const sideAdd = (s, i) => { s.i = i; for (const w of [s.word, s.text, s.word + 's']) addQ(s, w); };
  sideAdd(sides[0], 0);
  for (const j of ast.joins) { const s = { ...j, as: 'J' + sides.length }; sideAdd(s, sides.length); sides.push(s); }

  // candidate ids per side
  const clsVals = ix.values('cls');
  const matches = (s, id) => {
    const c = String(clsVals.get(id) ?? '').toLowerCase();
    if (s.prefixes.length === 1 && s.prefixes[0] === '') return true;
    return s.prefixes.some((p) => c.startsWith(p));
  };
  const idsOf = sides.map((s) => ix.ids.filter((id) => matches(s, id)));

  // partners of a left element on one join
  const hostMap = links.host, contMap = links.contains, roomMap = links.room;
  let levelIdx = null, typeIdx = null;
  const bucket = (fid) => { const m = new Map(), v = ix.values(fid); for (let k = 1; k < sides.length; k++) { /* built per join below */ } return { v, m }; };
  const partners = (j, side, leftId, sideIdx) => {
    switch (j.on) {
      case 'host': { const h = hostMap && hostMap.get(leftId); return h !== undefined && matches(side, h) ? [h] : []; }
      case 'contains': return ((contMap && contMap.get(leftId)) || []).filter((x) => matches(side, x));
      case 'level': { const lv = ix.values('storey').get(leftId); if (lv === undefined) return []; return (levelIdx[sideIdx].get(lv) || []).filter((x) => x !== leftId); }
      case 'type': { const ty = ix.values('type').get(leftId); if (ty === undefined) return []; return (typeIdx[sideIdx].get(ty) || []).filter((x) => x !== leftId); }
      case 'room': { const rs = (roomMap && roomMap.get(leftId)) || []; return rs; }
      default: return [];
    }
  };
  for (let k = 1; k < sides.length; k++) {
    const j = sides[k];
    if (j.on === 'host' && !hostMap) fail('links', j.tok, [], { word: 'host' });
    if (j.on === 'contains' && !contMap) fail('links', j.tok, [], { word: 'contains' });
    if (j.on === 'room' && !roomMap) fail('links', j.tok, [], { word: 'room' });
    if (j.on === 'level') { levelIdx = levelIdx || []; const m = new Map(), v = ix.values('storey'); for (const id of idsOf[k]) { const s = v.get(id); if (s === undefined) continue; if (!m.has(s)) m.set(s, []); m.get(s).push(id); } levelIdx[k] = m; }
    if (j.on === 'type') { typeIdx = typeIdx || []; const m = new Map(), v = ix.values('type'); for (const id of idsOf[k]) { const s = v.get(id); if (s === undefined) continue; if (!m.has(s)) m.set(s, []); m.get(s).push(id); } typeIdx[k] = m; }
  }
  // rows are arrays [leftId, joinId1, joinId2…]
  let rows = idsOf[0].map((id) => [id]);
  for (let k = 1; k < sides.length; k++) {
    const j = sides[k], out = [];
    for (const r of rows) {
      const ps = j.on === 'room' ? partners(j, j, r[0], k) : partners(j, sides[k], r[0], k);
      for (const pid of ps) out.push([...r, pid]);
    }
    rows = out;
  }
  const spaceIx = ctx.spaces || null;

  // a reference → { side, col }
  const refOf = (ref) => {
    const name = ref.name;
    let side = sides[0], nm = name;
    const dot = name.indexOf('.');
    if (dot > 0) {
      const q = name.slice(0, dot).toLowerCase();
      if (qual.has(q)) { side = qual.get(q); nm = name.slice(dot + 1); }
      else if (/^[a-z]+$/.test(q) && kindOf(q) && !R.resolve({ name }).fid) fail('qualifier', { ...ref.tok, text: name.slice(0, dot) });
    }
    if (side.on === 'room') {
      const sx = spaceIx;
      const f = { name: 'name', longname: 'longname', id: 'guid' }[nm.toLowerCase()];
      if (!f || !sx) fail('column', { ...ref.tok, text: name }, [], { candidates: ['name', 'longname'] });
      return { side, label: name, dim: '', map: sx.values(f), k: 1 };
    }
    const r = R.resolve({ name: nm }, side.on === 'room' ? null : idsOf[side.i]);
    if (r.error) fail(r.error.code, { ...ref.tok, text: name }, [], r.error);
    return { side, label: name, dim: r.dim, map: r.map, k: r.k };
  };
  const valueOf = (c, row) => { const raw = c.map.get(row[c.side.i]); if (raw === undefined) return undefined; if (c.k !== 1 && typeof raw === 'number') return raw * c.k; if (c.k !== 1) { const n = num(raw); return n === null ? raw : n * c.k; } return raw; };

  // conditions
  const compile = (c) => {
    if (c.and) { const [a, b] = c.and.map(compile); return (r) => a(r) && b(r); }
    if (c.or) { const [a, b] = c.or.map(compile); return (r) => a(r) || b(r); }
    if (c.not) { const a = compile(c.not); return (r) => !a(r); }
    if (c.has) { const col = refOf(c.has); return (r) => { const v = valueOf(col, r); return v !== undefined && v !== ''; }; }
    const col = refOf(c.ref), op = c.op, want = c.val;
    const wantN = want.num !== undefined ? want.num : num(want.str);
    const wantS = low(want.str !== undefined ? want.str : want.text);
    return (r) => {
      const v = valueOf(col, r);
      if (v === undefined) return op === '!=' || false;
      const a = num(v);
      let b = wantN;
      // a unitless number against a quantity is in metres, m² or m³ like the column; a unit already did the conversion
      switch (op) {
        case '=': return a !== null && b !== null ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : low(v) === wantS;
        case '!=': return a !== null && b !== null ? !(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) : low(v) !== wantS;
        case '<': return a !== null && b !== null && a < b;
        case '<=': return a !== null && b !== null && a <= b + 1e-9 * Math.max(1, Math.abs(b));
        case '>': return a !== null && b !== null && a > b;
        case '>=': return a !== null && b !== null && a >= b - 1e-9 * Math.max(1, Math.abs(b));
        case 'contains': return low(v).includes(wantS);
        case 'starts': return low(v).startsWith(wantS);
        default: return false;
      }
    };
  };
  if (ast.where) { const f = compile(ast.where); rows = rows.filter(f); }

  // columns
  const sel = ast.select.map((c) => ({ agg: c.agg || null, col: c.ref ? refOf(c.ref) : null, name: c.ref ? c.ref.name : null, tok: c.tok, ref: c.ref }));
  const anyAgg = sel.some((s) => s.agg);
  const grouped = anyAgg || ast.group.length > 0;
  const groupCols = ast.group.map((g) => refOf(g));
  for (const s of sel) if (s.agg && s.agg !== 'count' && !s.col) fail('agg', s.tok);
  if (grouped) for (const s of sel) if (!s.agg && !groupCols.some((g) => g.label.toLowerCase() === s.col.label.toLowerCase())) fail('plain', { ...s.ref.tok, text: s.name });
  const label = (s) => (s.agg ? (s.agg === 'count' && !s.col ? 'count' : s.agg + ' ' + s.name) : s.name);
  const dimOf = (s) => (s.agg === 'count' ? '' : s.col ? s.col.dim : '');
  const columns = sel.map((s) => ({ label: label(s), kind: s.agg ? (s.agg === 'min' || s.agg === 'max' ? (s.col.dim || s.col.map.size === 0 ? 'number' : kindOfMap(s.col.map)) : 'number') : (s.col.dim ? 'number' : kindOfMap(s.col.map)), dim: dimOf(s) }));

  let out = [], keys = [];
  const keyOf = (id) => ix.keyBase + id;
  if (!grouped) {
    for (const r of rows) { out.push(sel.map((s) => { const v = valueOf(s.col, r); return v === undefined ? '' : v; })); keys.push([keyOf(r[0])]); }
  } else {
    const groups = new Map();
    for (const r of rows) {
      const gv = groupCols.map((g) => valueOf(g, r));
      const gk = gv.map((v) => (v === undefined ? '\u0000' : String(v).toLowerCase())).join('\u0001');
      let g = groups.get(gk);
      if (!g) { g = { gv, rows: [] }; groups.set(gk, g); }
      g.rows.push(r);
    }
    if (!ast.group.length && !groups.size) groups.set('', { gv: [], rows: [] });   // an aggregate over nothing: one row
    for (const g of groups.values()) {
      out.push(sel.map((s) => {
        if (!s.agg) { const i = groupCols.findIndex((c) => c.label.toLowerCase() === s.col.label.toLowerCase()); const v = g.gv[i]; return v === undefined ? '' : v; }
        if (s.agg === 'count') { if (!s.col) return g.rows.length; let n = 0; for (const r of g.rows) { const v = valueOf(s.col, r); if (v !== undefined && v !== '') n++; } return n; }
        let acc = null, n = 0, txt = null;
        for (const r of g.rows) {
          const v = valueOf(s.col, r);
          if (v === undefined || v === '') continue;
          const x = num(v);
          if (x === null) { if (s.agg === 'min' || s.agg === 'max') { const t = String(v); if (txt === null || (s.agg === 'min' ? t < txt : t > txt)) txt = t; } continue; }
          n++;
          acc = acc === null ? x : s.agg === 'min' ? Math.min(acc, x) : s.agg === 'max' ? Math.max(acc, x) : acc + x;
        }
        if (s.agg === 'avg') return n ? round9(acc / n) : '';
        if (acc === null) return txt !== null ? txt : '';
        return round9(acc);
      }));
      const seen = new Set(), ks = [];
      for (const r of g.rows) if (!seen.has(r[0])) { seen.add(r[0]); ks.push(keyOf(r[0])); }
      keys.push(ks);
    }
  }
  if (!grouped) out = out.map((r) => r.map(round9));
  const total = out.length;

  // order by
  if (ast.order) {
    const o = ast.order.col;
    let idx = sel.findIndex((s) => label(s).toLowerCase() === (o.agg ? (o.agg === 'count' && !o.ref ? 'count' : o.agg + ' ' + o.ref.name) : o.ref.name).toLowerCase());
    if (idx < 0 && !o.agg) idx = sel.findIndex((s) => !s.agg && s.col && s.col.label.toLowerCase() === o.ref.name.toLowerCase());
    if (idx < 0) fail('orderby', { ...(o.ref ? o.ref.tok : o.tok), text: o.ref ? o.ref.name : o.tok.text }, [], { candidates: sel.map(label) });
    const dir = ast.order.desc ? -1 : 1;
    const order = out.map((_, i) => i);
    const cmp = (x, y) => {
      const a = x[idx], b = y[idx];
      const ea = a === '' || a === undefined, eb = b === '' || b === undefined;
      if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;   // empty cells last, either direction
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * dir;
      return COLLATE.compare(String(a), String(b)) * dir;
    };
    order.sort((i, j) => cmp(out[i], out[j]) || i - j);
    out = order.map((i) => out[i]); keys = order.map((i) => keys[i]);
  }
  let cap = Math.min(maxRows, MAX_ROWS);
  if (ast.limit !== null) cap = Math.min(cap, ast.limit);
  if (capLimit !== null && capLimit !== undefined) cap = Math.min(cap, capLimit);
  const truncated = out.length > cap;
  if (truncated) { out = out.slice(0, cap); keys = keys.slice(0, cap); }
  const ms = typeof performance !== 'undefined' ? Math.round((performance.now() - t0) * 10) / 10 : 0;
  return { ok: true, columns, rows: out, keys, total, truncated, ms, grouped };
}
function kindOfMap(m) { let n = 0; for (const v of m.values()) { if (typeof v !== 'number') return 'text'; if (++n > 200) break; } return 'number'; }

/** What can follow the text typed so far, for completion: { kinds, fields } from the model's own index. */
export function completions(ix) {
  const fields = [...Object.keys(BUILTIN).filter((k) => k !== 'storey' && k !== 'guid'), ...Object.keys(QUANT)];
  for (const f of ix?.fields || []) if (f.group) fields.push(f.group + '.' + f.label);
  return { kinds: [...KINDS.filter((k) => k !== 'element').map((k) => (k.endsWith('s') ? k : k + 's')), 'elements'], fields: [...new Set(fields)], words: [...CLAUSES, 'on', 'by', 'desc', 'asc', 'and', 'or', 'not', 'has', 'contains', 'starts', 'is', ...AGGS, ...JOINS] };
}

// ---------------------------------------------------------------------------------------------- CSV
const cell = (v) => { let s = v === undefined || v === null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && !(typeof v === 'number')) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** The table as CSV text (a text cell starting with = + - @ is guarded; a number is written as a number). */
export function resultCsv(res) { return [res.columns.map((c) => cell(c.label)).join(','), ...res.rows.map((r) => r.map(cell).join(','))].join('\r\n') + '\r\n'; }

// ---------------------------------------------------------------------------------------------- kept reports (the file's own copy)
export const REPORTS_PSET = 'CadCraft_Queries';
export const REPORTS_FORMAT = 'cadcraft-queries 1';
export const MAX_REPORTS = 100, MAX_TEXT = 1000, MAX_NAME = 80;
const tidy = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** Reports from storage (untrusted): [{ name, text }] — only well-formed ones, cut to size, one per name. */
export function cleanReports(raw) {
  let list = raw;
  if (typeof raw === 'string') { try { list = JSON.parse(raw); } catch (e) { return []; } }
  if (list && !Array.isArray(list) && Array.isArray(list.reports)) list = list.reports;
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const r of list.slice(0, MAX_REPORTS)) {
    const name = tidy(r && r.name, MAX_NAME), text = tidy(r && r.text, MAX_TEXT);
    if (!name || !text || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, text });
  }
  return out;
}
export const reportsJson = (reports) => JSON.stringify({ format: 'cadcraft-queries', version: 1, reports: cleanReports(reports) });

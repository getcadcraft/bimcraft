/* SPDX-License-Identifier: Apache-2.0 */
/**
 * number-rules.js: Number by rule (MW.291). No DOM, no IFC: Node runs it (tools/bimcraft-test/number-rules-test.mjs). A rule is a pattern made of
 * pieces, an order to count in, a scope (decided by the caller, who hands over the elements) and options; it turns a list of elements into a list
 * of marks, with the old mark beside each and any two that would get the same one marked. Writing the marks is number-rules-model.js.
 *
 * Pattern text: plain text and pieces in braces. {{ and }} are a literal brace.
 *   {counter}  {counter start step digits}   a number: start 1 step 1 digits 1 unless said ({counter 1 1 3} = 001, 002 …)
 *   {letter}   {LETTER}                       a, b … z, aa, ab … (A, B … for LETTER); counts like the counter does
 *   {level}  {room}  {roomTo}  {type}  {grid}  {prop Pset.Name}     the element's level name, the number of the room it serves (nearest room),
 *                                             of the room on its other side, its type name, the nearest grid lines (B-3), a property value
 *
 *   parsePattern(text)            → { pieces, errors: [{ key, fill }] }
 *   orderElements(els, { by, prop, rowTol })   by 'reading' (level, then rows bottom to top, each left to right) | 'across' (level, then columns
 *                                 left to right, each bottom to top) | 'prop' (level, then the property's value, then reading)
 *   planNumbers(rule, els, { taken })   rule { pattern, order, orderProp, rowTol, restart: 'never' | 'level' | 'text', keepExisting, sameForLike }
 *                                 → { rows: [{ guid, old, mark, changed, dup, kept, like }], dups: [mark], errors, counts }
 *   cleanRule(raw) → a rule from untrusted data (a saved rule in a file)        cleanRules(raw) → [{ name, ...rule }]
 *   nearestRooms(p, rooms, max)   → [{ number, d }] nearest distinct rooms of a plan point        gridLabel(p, axes) → 'B-3'
 *   letterOf(n) → 'a' for 1       counterOf(text) → the number a letters string stands for
 * An element: { guid, id, cls, levelId, levelName, elevation, x, y, typeName, sizeKey, tag, room, roomTo, grid, props: { 'Pset.Name': value } }.
 * Numbers are whole numbers (safe integers); a mark is never longer than MARK_MAX characters.
 */
export const MARK_MAX = 60;
export const LIMITS = { pattern: 160, name: 48, rules: 50, count: 100000 };
const KINDS = ['text', 'counter', 'letter', 'level', 'room', 'roomTo', 'type', 'grid', 'prop'];
const WORDS = { level: 'level', room: 'room', roomto: 'roomTo', type: 'type', grid: 'grid' };
const PROP_RE = /^[A-Za-z][A-Za-z0-9 _.-]{0,95}\.[A-Za-z][A-Za-z0-9 _.-]{0,47}$/;
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
const whole = (v, d, lo, hi) => { const n = Number(v); return Number.isSafeInteger(n) && n >= lo && n <= hi ? n : d; };

export function letterOf(n, upper = false) {
  let k = Math.floor(Number(n));
  if (!(k >= 1)) return '';
  let s = '';
  while (k > 0) { const r = (k - 1) % 26; s = String.fromCharCode(97 + r) + s; k = Math.floor((k - 1) / 26); }
  return upper ? s.toUpperCase() : s;
}
export function counterOf(text) {
  const s = String(text || '').toLowerCase();
  if (!/^[a-z]+$/.test(s)) return 0;
  let n = 0;
  for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 96);
  return n;
}

export function parsePattern(text) {
  const src = String(text == null ? '' : text);
  const errors = [], pieces = [];
  if (!src.trim()) return { pieces, errors: [{ key: 'nr.err.empty', fill: {} }] };
  if (src.length > LIMITS.pattern) return { pieces, errors: [{ key: 'nr.err.long', fill: { n: LIMITS.pattern } }] };
  let buf = '';
  const flush = () => { if (buf) { pieces.push({ kind: 'text', text: buf }); buf = ''; } };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '{' && src[i + 1] === '{') { buf += '{'; i++; continue; }
    if (c === '}' && src[i + 1] === '}') { buf += '}'; i++; continue; }
    if (c === '}') { errors.push({ key: 'nr.err.brace', fill: {} }); continue; }
    if (c !== '{') { buf += c; continue; }
    const end = src.indexOf('}', i);
    if (end < 0) { errors.push({ key: 'nr.err.brace', fill: {} }); break; }
    const body = src.slice(i + 1, end).trim(), parts = body.split(/[\s,;:]+/).filter(Boolean), word = parts[0] || '';
    i = end;
    flush();
    const lw = word.toLowerCase();
    if (lw === 'counter') {
      const start = whole(parts[1], 1, 0, 1e9), step = whole(parts[2], 1, 1, 1e6), digits = whole(parts[3], 1, 1, 8);
      if ((parts[1] !== undefined && !Number.isSafeInteger(Number(parts[1]))) || (parts[2] !== undefined && Number(parts[2]) < 1) || (parts[3] !== undefined && !(Number(parts[3]) >= 1 && Number(parts[3]) <= 8))) errors.push({ key: 'nr.err.counter', fill: { text: body } });
      pieces.push({ kind: 'counter', start, step, digits });
    } else if (lw === 'letter') {
      const upper = word === 'LETTER';
      pieces.push({ kind: 'letter', upper, start: whole(parts[1], 1, 1, 1e6), step: whole(parts[2], 1, 1, 1e3) });
    } else if (WORDS[lw]) pieces.push({ kind: WORDS[lw] });
    else if (lw === 'prop') {
      const f = body.slice(word.length).trim();
      if (!PROP_RE.test(f)) errors.push({ key: 'nr.err.prop', fill: { text: f } }); else pieces.push({ kind: 'prop', field: f });
    } else errors.push({ key: 'nr.err.piece', fill: { piece: word } });
  }
  flush();
  if (!errors.length && !pieces.some((p) => p.kind !== 'text')) errors.push({ key: 'nr.err.nopiece', fill: {} });
  return { pieces, errors };
}

const COUNT = '\u0001';
function valueOf(piece, el) {
  switch (piece.kind) {
    case 'text': return piece.text;
    case 'level': return el.levelName || '';
    case 'room': return el.room || '';
    case 'roomTo': return el.roomTo || '';
    case 'type': return el.typeName || '';
    case 'grid': return el.grid || '';
    case 'prop': { const v = el.props?.[piece.field]; return v === null || v === undefined ? '' : String(v); }
    default: return '';
  }
}
/** The mark of `el` for counter index i (0, 1, 2 …); with i null the counters are left as a marker (the "stem", to tell groups apart). */
export function render(pieces, el, i = null) {
  let s = '';
  for (const p of pieces) {
    if (p.kind === 'counter') s += i === null ? COUNT : String(p.start + i * p.step).padStart(p.digits, '0');
    else if (p.kind === 'letter') s += i === null ? COUNT : letterOf(p.start + i * p.step, p.upper);
    else s += valueOf(p, el);
  }
  return s.length > MARK_MAX ? s.slice(0, MARK_MAX) : s;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The index i of an old mark that already fits the pattern for this element (the first counter), or -1. */
function indexOfOld(pieces, el, old) {
  if (!old) return -1;
  let re = '^';
  const kinds = [];
  for (const p of pieces) {
    if (p.kind === 'counter') { re += '(\\d{' + p.digits + ',})'; kinds.push(p); }
    else if (p.kind === 'letter') { re += p.upper ? '([A-Z]+)' : '([a-z]+)'; kinds.push(p); }
    else re += esc(valueOf(p, el));
  }
  re += '$';
  const m = new RegExp(re).exec(old);
  if (!m) return -1;
  const p = kinds[0];
  if (!p) return 0;
  const v = p.kind === 'counter' ? Number(m[1]) : counterOf(m[1]);
  const i = (v - p.start) / p.step;
  return Number.isSafeInteger(i) && i >= 0 ? i : -1;
}

export function orderElements(els, { by = 'reading', prop = '', rowTol = 500 } = {}) {
  const tol = Number(rowTol) > 0 ? Number(rowTol) : 500;
  const byLevel = new Map();
  for (const e of els) { const k = e.levelId || ''; if (!byLevel.has(k)) byLevel.set(k, []); byLevel.get(k).push(e); }
  const levels = [...byLevel.entries()].sort((a, b) => (a[1][0].elevation || 0) - (b[1][0].elevation || 0) || natural(a[1][0].levelName || '', b[1][0].levelName || ''));
  const out = [];
  const lines = (list, major, minor) => {
    const s = list.slice().sort((a, b) => a[major] - b[major] || a[minor] - b[minor] || natural(a.guid, b.guid));
    const res = [];
    let i = 0;
    while (i < s.length) {
      const base = s[i][major], row = [];
      while (i < s.length && s[i][major] - base <= tol) row.push(s[i++]);
      row.sort((a, b) => a[minor] - b[minor] || natural(a.guid, b.guid));
      res.push(...row);
    }
    return res;
  };
  for (const [, list] of levels) {
    if (by === 'across') out.push(...lines(list, 'x', 'y'));
    else if (by === 'prop') out.push(...lines(list, 'y', 'x').sort((a, b) => natural(a.props?.[prop] ?? '', b.props?.[prop] ?? '')));
    else out.push(...lines(list, 'y', 'x'));
  }
  return out;
}

export function cleanRule(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    pattern: String(r.pattern == null ? '' : r.pattern).slice(0, LIMITS.pattern),
    cls: String(r.cls == null ? 'IFCDOOR' : r.cls).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 60) || 'IFCDOOR',
    scope: r.scope === 'level' || r.scope === 'selection' ? r.scope : 'model',
    level: String(r.level == null ? '' : r.level).slice(0, 80),
    order: r.order === 'across' || r.order === 'prop' ? r.order : 'reading',
    orderProp: PROP_RE.test(String(r.orderProp || '')) ? String(r.orderProp) : '',
    rowTol: Number(r.rowTol) > 0 && Number(r.rowTol) <= 100000 ? Number(r.rowTol) : 500,
    restart: r.restart === 'level' || r.restart === 'text' ? r.restart : 'never',
    keepExisting: r.keepExisting === true,
    sameForLike: r.sameForLike === true,
  };
}
export function cleanRules(raw) {
  let list = raw;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { return []; } }
  if (list && !Array.isArray(list) && Array.isArray(list.rules)) list = list.rules;
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const x of list.slice(0, LIMITS.rules)) {
    const name = String(x && x.name != null ? x.name : '').trim().slice(0, LIMITS.name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, ...cleanRule(x) });
  }
  return out;
}

export function planNumbers(ruleIn, els, { taken = new Set() } = {}) {
  const rule = cleanRule(ruleIn);
  const pr = parsePattern(rule.pattern);
  if (pr.errors.length) return { rows: [], dups: [], errors: pr.errors, counts: { total: 0, changed: 0, dup: 0, kept: 0 } };
  if (els.length > LIMITS.count) return { rows: [], dups: [], errors: [{ key: 'nr.err.many', fill: { n: LIMITS.count } }], counts: { total: 0, changed: 0, dup: 0, kept: 0 } };
  const pieces = pr.pieces, hasCounter = pieces.some((p) => p.kind === 'counter' || p.kind === 'letter');
  const ordered = orderElements(els, { by: rule.order, prop: rule.orderProp, rowTol: rule.rowTol });
  const group = (e) => (rule.restart === 'level' ? e.levelId || '' : rule.restart === 'text' ? render(pieces, e) : '');
  const used = new Map();   // group → Set of counter indexes kept by an element that already has a fitting mark
  const keptMark = new Map();
  if (rule.keepExisting && hasCounter) {
    for (const e of ordered) {
      const i = indexOfOld(pieces, e, e.tag);
      if (i < 0) continue;
      const g = group(e);
      if (!used.has(g)) used.set(g, new Set());
      used.get(g).add(i);
      keptMark.set(e.guid, e.tag);
    }
  } else if (rule.keepExisting) {
    for (const e of ordered) if (e.tag && e.tag === render(pieces, e)) keptMark.set(e.guid, e.tag);
  }
  const next = new Map(), likeMark = new Map(), rows = [];
  const likeKey = (e) => [e.cls, e.typeName || '', e.sizeKey || '', rule.restart === 'level' ? e.levelId || '' : ''].join('|');
  for (const e of ordered) {
    const row = { guid: e.guid, id: e.id, old: e.tag || '', mark: '', changed: false, dup: false, kept: false, like: false };
    if (keptMark.has(e.guid)) { row.mark = keptMark.get(e.guid); row.kept = true; rows.push(row); continue; }
    if (rule.sameForLike && likeMark.has(likeKey(e))) { row.mark = likeMark.get(likeKey(e)); row.like = true; rows.push(row); continue; }
    if (!hasCounter) row.mark = render(pieces, e);
    else {
      const g = group(e), u = used.get(g) || new Set();
      let i = next.get(g) || 0;
      while (u.has(i)) i++;
      next.set(g, i + 1);
      row.mark = render(pieces, e, i);
    }
    if (rule.sameForLike) likeMark.set(likeKey(e), row.mark);
    rows.push(row);
  }
  // a mark held by more than one element that is not "the same like" (or by an element outside the scope) is a clash
  const holders = new Map();
  const byGuid = new Map(ordered.map((e) => [e.guid, e]));
  for (const r of rows) {
    if (!holders.has(r.mark)) holders.set(r.mark, []);
    holders.get(r.mark).push(r);
  }
  const dups = [];
  for (const [mark, list] of holders) {
    const clash = list.length > 1 && (!rule.sameForLike || new Set(list.map((r) => likeKey(byGuid.get(r.guid)))).size > 1);
    const other = taken.has(mark) && !list.every((r) => r.old === mark);
    if (mark && (clash || other)) { dups.push(mark); for (const r of list) r.dup = true; }
  }
  for (const r of rows) r.changed = r.mark !== r.old;
  return { rows, dups, errors: [], counts: { total: rows.length, changed: rows.filter((r) => r.changed).length, dup: rows.filter((r) => r.dup).length, kept: rows.filter((r) => r.kept).length } };
}

/** The nearest rooms of a plan point (storey-relative mm): [{ number, d }], at most two distinct numbers within `max` mm. rooms: [{ number, poly }]. */
export function nearestRooms(p, rooms, max = 1200) {
  const dist = (poly) => {
    let inside = false, best = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], b = poly[i];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      best = Math.min(best, Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
    }
    return inside ? 0 : best;
  };
  const seen = new Set(), list = [];
  for (const r of rooms) if (r && Array.isArray(r.poly) && r.poly.length >= 3) { const d = dist(r.poly); if (d <= max) list.push({ number: String(r.number || ''), d }); }
  list.sort((a, b) => a.d - b.d || natural(a.number, b.number));
  return list.filter((r) => (seen.has(r.number) ? false : (seen.add(r.number), true))).slice(0, 2);
}

/** The labels of the nearest grid lines of a point: a letter line and a number line, joined with a dash (B-3). axes: [{ tag, a, b, fam }]. */
export function gridLabel(p, axes) {
  const best = { u: null, v: null };
  for (const x of axes || []) {
    const fam = x.fam === 'u' || /\d$/.test(String(x.tag || '')) ? 'u' : 'v';
    const dx = x.b[0] - x.a[0], dy = x.b[1] - x.a[1], L2 = dx * dx + dy * dy;
    if (!(L2 > 0) || !x.tag) continue;
    // an endless line: the distance to the line itself
    const d = Math.abs((p[0] - x.a[0]) * dy - (p[1] - x.a[1]) * dx) / Math.sqrt(L2);
    if (!best[fam] || d < best[fam].d) best[fam] = { d, tag: String(x.tag) };
  }
  return [best.v?.tag, best.u?.tag].filter(Boolean).join('-');
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engine.js — Type naming rules (MW.33): the rule engine. Pure: no DOM, no model, no clock. node addons/type-naming/test/test.mjs
 *
 * A TYPE RECORD is what the model reader (model.js) hands in:
 *   { id, category, name, family?, layers: [{ mat, t (mm), color?, fn? }], total (mm), props: { name: value } }
 * A RULE SET is plain JSON (the file a team shares):
 *   { format: 'cadcraft-type-naming', version: 1, name, units: 'metric' | 'imperial', round, showUnit, colorNames, replacements: [{ find, replace }],
 *     rules: { <category>: { enabled, prefix, suffix, tokens: [token…] } }, lock?: { salt, hash } }
 * A TOKEN: { type: 'text', text } | { type: 'family' } | { type: 'name' } | { type: 'prop', name, length? } | { type: 'total' } |
 *          { type: 'layers', sep, format, mergeFormat, merge, order }, each with optional pre / post (written only when the token has a value).
 *   layers format fields: {mat} {t} {n} {color} {fn}. A run of identical neighbouring layers is one with a count when merge is on ("2x12.5 Gypsum").
 *
 *   buildName(record, set) → string | null           null: no enabled rule for the category
 *   previewRows(records, set, { checked }) → rows     old → new for every type a rule touches, duplicates flagged
 *   applicable(rows) → rows to rename                 checked, changing, not a duplicate
 *   starterSet(units) · validateSet(any) → { ok, set, error } · lockSet(set, pin) / unlockOk(set, pin) (async; a convenience lock)
 */
import { colorize, colorName, parseRgb } from './colors.js';

export const FORMAT = 'cadcraft-type-naming';
export const CATEGORIES = ['wall', 'floor', 'roof', 'ceiling', 'door', 'window', 'other', 'group', 'view', 'section', 'elevation', 'sheet'];
export const TOKEN_TYPES = ['text', 'family', 'name', 'prop', 'total', 'layers', 'field', 'number'];
/** What a record's `fields` may hold, per category (0.13.1): the words a field token reads. elevation is a number in mm and is written in the set's units. */
export const FIELDS = {
  group: ['level', 'count', 'kinds', 'memberTypes'],
  view: ['kind', 'level', 'elevation', 'scale', 'direction'],
  section: ['level', 'elevation', 'direction'],
  elevation: ['level', 'elevation', 'direction'],
  sheet: ['view', 'viewKind', 'level', 'paper', 'viewCount', 'number'],
};
const ALL_FIELDS = [...new Set(Object.values(FIELDS).flat())];
// the longest name each kind of thing takes in BimCraft (a section line's or elevation marker's label is 8 characters; a sheet's number 20, its title 120)
const MAX_NAME = { wall: 100, floor: 100, roof: 100, ceiling: 100, door: 80, window: 80, other: 80, group: 100, view: 60, section: 8, elevation: 8, sheet: 120 };
const MAX_NUMBER = 20;

const IN = 25.4;
const trimZeros = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
/** A length in mm in the set's units, rounded to `round` decimals. */
export function fmtLength(mm, set) {
  const imp = set.units === 'imperial', d = Math.max(0, Math.min(4, Number.isInteger(set.round) ? set.round : (imp ? 2 : 1)));
  const v = imp ? mm / IN : mm;
  const f = 10 ** d, r = Math.round((v + Number.EPSILON * Math.sign(v)) * f) / f;
  const s = trimZeros(r.toFixed(d));
  return set.showUnit ? s + (imp ? '"' : ' mm') : s;
}
const fill = (fmt, v) => String(fmt).replace(/\{(mat|t|n|color|fn)\}/g, (m, k) => v[k] ?? '');
const word = (set, s) => {
  let out = set.colorNames ? colorize(s) : String(s ?? '');
  for (const { find, replace } of set.replacements || []) {
    if (!find) continue;
    out = out.split(find).join(String(replace ?? ''));
  }
  return out;
};
/** Neighbouring layers with the same material and thickness become one with a count. */
export function mergeLayers(layers) {
  const out = [];
  for (const l of layers) {
    const p = out[out.length - 1];
    if (p && p.mat === l.mat && p.t === l.t && (p.color || '') === (l.color || '') && (p.fn || '') === (l.fn || '')) p.n++;
    else out.push({ ...l, n: 1 });
  }
  return out;
}
function tokenValue(tok, rec, set) {
  switch (tok.type) {
    case 'text': return String(tok.text ?? '');
    case 'family': return word(set, rec.family || '');
    case 'name': return word(set, rec.name);
    case 'total': return Number.isFinite(rec.total) ? fmtLength(rec.total, set) : '';
    case 'prop': {
      const raw = rec.props?.[tok.name];
      if (raw === undefined || raw === null || raw === '') return '';
      if (tok.length && Number.isFinite(Number(raw))) return fmtLength(Number(raw), set);
      return word(set, raw);
    }
    case 'layers': {
      let ls = (rec.layers || []).map((l) => ({ ...l }));
      if (tok.order === 'inside-out') ls.reverse();
      ls = tok.merge ? mergeLayers(ls) : ls.map((l) => ({ ...l, n: 1 }));
      const f = tok.format || '{t} {mat}', mf = tok.mergeFormat || '{n}x{t} {mat}';
      return ls.map((l) => fill(l.n > 1 ? mf : f, {
        mat: word(set, l.mat), t: fmtLength(l.t, set), n: String(l.n),
        color: l.color ? word({ ...set, colorNames: true }, l.color) : '', fn: l.fn || '',
      }).replace(/\s+/g, ' ').trim()).join(tok.sep ?? ' + ');
    }
    case 'field': {
      const v = rec.fields?.[tok.field];
      if (v === undefined || v === null || v === '') return '';
      if (tok.field === 'elevation') return Number.isFinite(Number(v)) ? fmtLength(Number(v), set) : '';
      return word(set, v);
    }
    case 'number': {
      const n = (Number.isInteger(tok.start) ? tok.start : 1) + (rec.seq || 0) * (Number.isInteger(tok.step) && tok.step > 0 ? tok.step : 1);
      return String(n).padStart(Math.max(0, Math.min(8, tok.pad || 0)), '0');
    }
    default: return '';
  }
}
const join = (tokens, rec, set, prefix, suffix, max) => {
  let s = '';
  for (const tok of tokens || []) {
    const v = tokenValue(tok, rec, set);
    if (v === '') continue;
    s += (tok.pre ?? '') + v + (tok.post ?? '');
  }
  return (String(prefix ?? '') + s + String(suffix ?? '')).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
};
/** A sheet's number from the rule's numberTokens; null when the rule has none (the number stays). */
export function buildNumber(rec, set) {
  const rule = set.rules?.[rec.category];
  if (!rule || !rule.enabled || !(rule.numberTokens || []).length) return null;
  return join(rule.numberTokens, rec, set, rule.numberPrefix, rule.numberSuffix, MAX_NUMBER);
}
export function buildName(rec, set) {
  const rule = set.rules?.[rec.category];
  if (!rule || !rule.enabled) return null;
  if (!(rec.layers || []).length && (rule.tokens || []).some((k) => k.type === 'layers' || k.type === 'total')) return '';   // a rule built on layers has no name for a type with none
  if (rec.category === 'sheet' && !(rule.tokens || []).length) return rec.name;   // a sheet rule with no title parts leaves the title
  return join(rule.tokens, rec, set, rule.prefix, rule.suffix, MAX_NAME[rec.category] || 80);
}
/** The namespace a name must be unique in: a layered type's own kind, a family type's family, else the category. */
const spaceOf = (r) => r.category + '|' + (r.family ? 'f:' + r.family : '');
const NO_SPACE = null;   // (every category is checked for clashes; kept as a hook)
const lc = (s) => String(s).toLowerCase();

/**
 * Rows for every record a rule touches. checked: a Set of ids (default: every change that does not clash). A row is flagged `dup` when its
 * new name is also the new name of another type, or the current name of a type the rules leave alone, in the same namespace. A flagged row
 * may still be ticked: it is applied only while the names the types end up with (a type that is not ticked keeps its old name) do not clash.
 * row = { id, category, family, oldName, newName, status: 'change' | 'same' | 'dup' | 'empty', checked, blocked }
 */
export function previewRows(records, set, { checked = null } = {}) {
  const base = [], seqOf = new Map();
  for (const r of records) {   // the running number counts the records of a category in the order they come
    const n = seqOf.get(r.category) || 0; seqOf.set(r.category, n + 1);
    const rec = { ...r, seq: n };
    const nn = buildName(rec, set);
    if (nn === null) continue;
    const sheet = r.category === 'sheet';
    const nu = sheet ? buildNumber(rec, set) : null;
    const hasTitleRule = !sheet || (set.rules.sheet.tokens || []).length > 0, hasNumberRule = sheet && (set.rules.sheet.numberTokens || []).length > 0;
    const newNumber = sheet ? (nu === null ? r.number || '' : nu) : '';
    base.push({ id: r.id, category: r.category, family: r.family || '', oldName: r.name, newName: nn, oldNumber: sheet ? r.number || '' : '', newNumber, space: spaceOf(r),
      empty: sheet ? (!hasTitleRule && !hasNumberRule) || (hasTitleRule && nn === '' && (set.rules.sheet.tokens || []).length > 0) || (hasNumberRule && newNumber === '') : nn === '' });
  }
  const touched = new Set(base.map((b) => b.id));
  const ukey = (cat, name, number) => (cat === 'sheet' ? number : name);   // a sheet's number is what must be unique, not its title
  const key = (sp, n) => sp + '\u0001' + lc(n);
  const wanted = new Map();   // the names the rules give, and the names of things they leave alone
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const b of base) bump(wanted, key(b.space, b.empty ? ukey(b.category, b.oldName, b.oldNumber) : ukey(b.category, b.newName, b.newNumber)));
  for (const r of records) if (!touched.has(r.id)) bump(wanted, key(spaceOf(r), ukey(r.category, r.name, r.number)));
  const changing = (b) => !b.empty && (b.newName !== b.oldName || b.newNumber !== b.oldNumber);
  const dupOf = (b) => !b.empty && spaceOf({ category: b.category, family: b.family }) !== NO_SPACE && wanted.get(key(b.space, ukey(b.category, b.newName, b.newNumber))) > 1;
  const pick = checked || new Set(base.filter((b) => changing(b) && !dupOf(b)).map((b) => b.id));
  const final = new Map();   // the names the things end up with under this choice
  const fin = (b) => (pick.has(b.id) && changing(b) ? ukey(b.category, b.newName, b.newNumber) : ukey(b.category, b.oldName, b.oldNumber));
  for (const b of base) bump(final, key(b.space, fin(b)));
  for (const r of records) if (!touched.has(r.id)) bump(final, key(spaceOf(r), ukey(r.category, r.name, r.number)));
  return base.map((b) => {
    const unchanged = b.newName === b.oldName && b.newNumber === b.oldNumber;
    const status = b.empty ? 'empty' : dupOf(b) ? 'dup' : unchanged ? 'same' : 'change';
    const on = pick.has(b.id) && changing(b);
    return { id: b.id, category: b.category, family: b.family, oldName: b.oldName, newName: b.newName, oldNumber: b.oldNumber, newNumber: b.newNumber, status, checked: on,
      blocked: on && final.get(key(b.space, ukey(b.category, b.newName, b.newNumber))) > 1, space: b.space };
  });
}
export const applicable = (rows) => rows.filter((r) => r.checked && !r.blocked && (r.status === 'change' || r.status === 'dup') && (r.newName !== r.oldName || r.newNumber !== r.oldNumber));
/** Pairs for the model writer in an order that never puts two types on one name at any moment: [{ id, name }] with temporary names where needed. */
export function renamePlan(rows, records) {
  const ukey = (cat, name, number) => (cat === 'sheet' ? number : name);
  const todo = applicable(rows).map((r) => ({ id: r.id, name: r.newName, number: r.newNumber, cat: r.category, space: r.space }));
  const cur = new Map(records.map((r) => [r.id, { name: r.name, number: r.number || '', cat: r.category, space: spaceOf(r) }]));
  const steps = [];
  const free = (x) => ![...cur].some(([id, v]) => id !== x.id && v.space === x.space && lc(ukey(v.cat, v.name, v.number)) === lc(ukey(x.cat, x.name, x.number)));
  const done = (x, name, number) => { steps.push(x.cat === 'sheet' ? { id: x.id, name, number } : { id: x.id, name }); const c = cur.get(x.id); c.name = name; c.number = number; };
  let guard = 0;
  while (todo.length && guard++ < 10000) {
    const i = todo.findIndex(free);
    if (i >= 0) { const x = todo.splice(i, 1)[0]; done(x, x.name, x.number); continue; }
    const x = todo[0], c = cur.get(x.id);   // a cycle (A→B, B→A): park one under a temporary name
    done(x, x.cat === 'sheet' ? c.name : '~tmp' + guard + '-' + x.id.slice(-6), x.cat === 'sheet' ? '~t' + guard : '');
  }
  return steps;
}

// ------------------------------------------------------------------------------------------------------------ rule sets
const T = (type, more = {}) => ({ type, ...more });
const layered = (head) => ({
  enabled: true, prefix: '', suffix: '',
  tokens: [T('text', { text: head }), T('total', { pre: ' ' }), T('layers', { pre: ' - ', sep: ' + ', format: '{t} {mat}', mergeFormat: '{n}x{t} {mat}', merge: true, order: 'outside-in' })],
});
const opening = () => ({
  enabled: true, prefix: '', suffix: '',
  tokens: [T('family'), T('prop', { name: 'Width', length: true, pre: ' ' }), T('prop', { name: 'Height', length: true, pre: 'x' })],
});
const numTok = (more = {}) => T('number', { start: 1, pad: 0, step: 1, ...more });
export const starterRule = (cat) => ({
  group: { enabled: true, prefix: '', suffix: '', tokens: [T('text', { text: 'Group' }), T('field', { field: 'level', pre: ' - ' }), T('field', { field: 'count', pre: ' - ', post: ' elements' })] },
  view: { enabled: true, prefix: '', suffix: '', tokens: [T('field', { field: 'kind' }), T('field', { field: 'level', pre: ' - ' }), T('field', { field: 'scale', pre: ' - ' }), numTok({ pre: ' - ' })] },
  section: { enabled: true, prefix: '', suffix: '', tokens: [T('text', { text: 'S' }), numTok()] },
  elevation: { enabled: true, prefix: '', suffix: '', tokens: [T('text', { text: 'E' }), numTok()] },
  sheet: { enabled: true, prefix: '', suffix: '', tokens: [T('field', { field: 'view' })], numberPrefix: '', numberSuffix: '', numberTokens: [T('text', { text: 'A' }), numTok({ start: 101, pad: 3 })] },
}[cat]);
export function starterSet(units = 'metric') {
  const imp = units === 'imperial';
  return {
    format: FORMAT, version: 1, name: imp ? 'Starter, imperial' : 'Starter, metric',   // i18n-ignore: the English default name; the panel replaces it with the language keys set.starter.name.*
    units: imp ? 'imperial' : 'metric', round: imp ? 2 : 1, showUnit: false, colorNames: true,
    replacements: [],
    rules: {
      wall: layered('Wall'), floor: layered('Floor'), roof: layered('Roof'), ceiling: layered('Ceiling'),
      door: opening(), window: opening(),
      other: { enabled: false, prefix: '', suffix: '', tokens: [T('family'), T('prop', { name: 'Size', pre: ' ' })] },
      group: starterRule('group'), view: starterRule('view'), section: starterRule('section'), elevation: starterRule('elevation'), sheet: starterRule('sheet'),
    },
  };
}
const str = (v, n) => String(v ?? '').slice(0, n);
export function validateSet(input) {
  let o = input;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch { return { ok: false, error: 'json' }; } }
  if (!o || typeof o !== 'object' || o.format !== FORMAT) return { ok: false, error: 'format' };
  if (!Number.isInteger(o.version) || o.version < 1 || o.version > 1) return { ok: false, error: 'version' };
  const set = {
    format: FORMAT, version: 1, name: str(o.name || 'Rule set', 80) /* i18n-ignore: stored name of a loaded file that has none (data) */, units: o.units === 'imperial' ? 'imperial' : 'metric',
    round: Number.isInteger(o.round) ? Math.max(0, Math.min(4, o.round)) : (o.units === 'imperial' ? 2 : 1), showUnit: o.showUnit === true, colorNames: o.colorNames === true,
    replacements: (Array.isArray(o.replacements) ? o.replacements : []).slice(0, 200).filter((p) => p && typeof p.find === 'string' && p.find).map((p) => ({ find: str(p.find, 80), replace: str(p.replace, 80) })),
    rules: {},
  };
  for (const cat of CATEGORIES) {
    const r = o.rules?.[cat];
    if (!r || typeof r !== 'object') continue;
    const clean = (list) => (Array.isArray(list) ? list : []).slice(0, 40).filter((k) => k && TOKEN_TYPES.includes(k.type) && (k.type !== 'field' || ALL_FIELDS.includes(k.field))).map((k) => {
      const t = { type: k.type };
      if (k.type === 'field') t.field = k.field;
      if (k.type === 'number') { t.start = Number.isInteger(k.start) ? Math.max(0, Math.min(1e6, k.start)) : 1; t.pad = Number.isInteger(k.pad) ? Math.max(0, Math.min(8, k.pad)) : 0; t.step = Number.isInteger(k.step) ? Math.max(1, Math.min(1000, k.step)) : 1; }
      if (k.type === 'text') t.text = str(k.text, 60);
      if (k.type === 'prop') { t.name = str(k.name, 80); if (k.length) t.length = true; }
      if (k.pre) t.pre = str(k.pre, 20);
      if (k.post) t.post = str(k.post, 20);
      if (k.type === 'layers') {
        t.sep = str(k.sep ?? ' + ', 12); t.format = str(k.format || '{t} {mat}', 40); t.mergeFormat = str(k.mergeFormat || '{n}x{t} {mat}', 40);
        t.merge = k.merge === true; t.order = k.order === 'inside-out' ? 'inside-out' : 'outside-in';
      }
      return t;
    });
    const tokens = clean(r.tokens);
    set.rules[cat] = { enabled: r.enabled === true, prefix: str(r.prefix, 40), suffix: str(r.suffix, 40), tokens };
    if (cat === 'sheet') Object.assign(set.rules[cat], { numberPrefix: str(r.numberPrefix, 40), numberSuffix: str(r.numberSuffix, 40), numberTokens: clean(r.numberTokens) });
  }
  if (o.lock && typeof o.lock.salt === 'string' && /^[0-9a-f]{64}$/.test(o.lock.hash || '')) set.lock = { salt: str(o.lock.salt, 64), hash: o.lock.hash };
  return { ok: true, set };
}
// -------------------------------------------------------------------------------------------------- the convenience lock
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function digest(salt, pin) { return hex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '\u0000' + pin))); }
/** A copy of the set with a PIN lock. The PIN is kept hashed, but the file is plain JSON: this stops a slip, it is not security. */
export async function lockSet(set, pin) {
  const p = String(pin ?? '');
  if (p.length < 3) throw Object.assign(new Error('pin.short'), { key: 'pin.short' });
  const salt = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)).buffer);
  return { ...set, lock: { salt, hash: await digest(salt, p) } };
}
export async function unlockOk(set, pin) { return !!set.lock && (await digest(set.lock.salt, String(pin ?? ''))) === set.lock.hash; }
export { colorName, parseRgb, colorize };

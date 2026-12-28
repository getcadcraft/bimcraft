/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-edit.js — what the family editor does to a recipe (0.6 DC.114, session bim-families_PART_2). No DOM:
 * bin/test-bimcraft.mjs --families runs it in Node; family-editor.js is its page.
 *
 * Every function takes a recipe (family-model.js format) and returns { ok, fam } with a changed copy, or { ok: false, error:
 * { key, fill } }; the recipe passed in is never changed. Nothing here writes IFC: the editor saves through family-ops.js
 * saveFamily (one undo step).
 *
 *   names(fam)                               the names an expression may use: parameters, then WallThickness / Face (hosted)
 *   usesOf(fam, key) → [where]               every field that names a parameter
 *   addParam(fam, { key, kind, value, label }) · removeParam(fam, key) (refused while used) · renameParam(fam, from, to)
 *       (every expression follows) · setParam(fam, key, { kind, value, formula, label })
 *   addSolid(fam, op) · removeSolid(fam, id) (its Booleans go too) · duplicateSolid(fam, id) · setSolid(fam, id, patch)
 *   addBoolean(fam, { op, a, b }) · removeBoolean(fam, id) · setBoolean(fam, id, patch) · operands(fam, exceptId) (free ones)
 *   addConnector(fam, { domain, system }) · removeConnector(fam, id) · setConnector(fam, id, patch) (unhosted families only)
 *   setFixture(fam, kind) ('' = not a plumbing fixture)
 *   points: pointsOf(s) · movePoint(fam, id, i, [u, v]) · insertPoint(fam, id, i, [u, v]) · removePoint(fam, id, i) ·
 *       setBulge(fam, id, i, b) · cycleArc(b) (straight → quarter arc left → quarter arc right → straight) · snap(v, step)
 *   handles: sizeHandles(fam, values, ctx) and solidHandles(fam, values, id, ctx) → [{ p, axis, label, target }] in the
 *       family's own mm (x, y, z up); dragHandle(fam, values, handle, to, ctx) → { ok, fam, values } — a literal field is set
 *       to the number; a field bound to parameters moves the input parameter it depends on (solved numerically through any
 *       formulas), so the size being previewed changes and the recipe keeps its formulas.
 */
import * as PTS from './family-points.js';   // MW.1657
import { isPaperCategory } from './family-categories.js';   // MW.748
import { parse, evaluate, renameIn, formatNumber, literal, NAME_RE, RESERVED, lookupsIn, renameInLookups } from './expr.js';
import { SYMBOL_KINDS, SYMBOL_FIELDS, SYMBOL_LIMITS, FILL_KEYS as SYM_FILLS } from './family-symbol.js';
import { partExprs, hotspotExprs, fieldAxis, planeNames, isDriven, lookupSyntax, lookupProblem, lookupReader } from './family-model.js';
import { remapInsert, remapRemove } from './family-sketch.js';   // MW.1536
import { findTable, findColumn, convertColumn, tableKeys, formulaLookup, same, TABLE_LIMITS, MATCHES } from './family-tables.js';
import { clampInput } from './family-script.js';
import { MIN_SECTIONS, MAX_SECTIONS, MAX_OUTLINE, MAX_PATH } from './family-loft.js';   // MW.1735
import { fullValues, readFamily, evaluateFamily, inputParams, sizeValues, planBounds, CONTEXT_NAMES, PARAM_KINDS, SOLID_OPS, STYLES, LIMITS, isWordKind, cleanValue,
  CONNECTOR_DOMAINS, CONNECTOR_DIRS, CONNECTOR_FIELDS } from './family-model.js';

const err = (key, fill = {}) => ({ ok: false, error: { key, fill } });
const copy = (fam) => JSON.parse(JSON.stringify(fam));
const done = (fam) => ({ ok: true, fam });

export const names = (fam) => [...fam.params.filter((p) => !isWordKind(p.kind)).map((p) => p.key), ...(fam.host === 'wall' ? CONTEXT_NAMES : []), ...PTS.pointNames(fam.points?.length || 0)];   // words (text, material, fill) are not in expressions

/** Every expression field of a solid as [field label, getter, setter] (getter/setter on the raw recipe solid). */
function exprFields(s) {
  const out = [];
  const plain = (k) => out.push([k, () => s[k], (v) => { s[k] = v; }]);
  if (s.visible) plain('visible');
  if (s.thin) out.push(['thickness', () => s.thin.t, (v) => { s.thin.t = v; }]);   // MW.1802
  if (s.array) for (const k of ['count', 'dx', 'dy', 'dz']) out.push(['array ' + k, () => s.array[k], (v) => { s.array[k] = v; }]);
  if (s.op === 'box') for (const k of ['x0', 'y0', 'z0', 'x1', 'y1', 'z1']) plain(k);
  else if (s.op === 'span') {   // MW.1657
    for (const k of ['width', 'height', 'radius', 'start', 'end', 'roll']) if (s[k] !== undefined) plain(k);
    (s.profile || []).forEach((p, i) => { for (const j of [0, 1]) out.push(['profile ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
  } else if (s.op === 'panel') plain('thickness');
  else if (s.op === 'extrude' || s.op === 'revolve') {
    plain('at');
    for (const c of s.cons || []) if (typeof c.val === 'string') out.push(['relation ' + c.id, () => c.val, (v) => { c.val = v; }]);   // MW.1536
    (s.profile || []).forEach((p, i) => { for (const j of [0, 1]) out.push(['profile ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
    if (s.op === 'extrude') plain('depth');
    else { (s.axis || []).forEach((a, i) => out.push(['axis ' + (i + 1), () => s.axis[i], (v) => { s.axis[i] = v; }])); plain('angle'); }
  } else if (s.op === 'loft') {   // MW.1735
    (s.sections || []).forEach((c, k) => {
      out.push(['section ' + (k + 1) + ' at', () => c.at, (v) => { c.at = v; }]);
      c.profile.forEach((p, i) => { for (const j of [0, 1]) out.push(['section ' + (k + 1) + ' point ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
    });
    (s.path || []).forEach((p, i) => { for (const j of [0, 1, 2]) out.push(['path ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
  } else {
    (s.path || []).forEach((p, i) => { for (const j of [0, 1, 2]) out.push(['path ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
    if (s.thin) (s.profile || []).forEach((p, i) => { for (const j of [0, 1]) out.push(['profile ' + (i + 1), () => p[j], (v) => { p[j] = v; }]); });
    else plain('radius');
  }
  return out;
}
/** Every expression field of a symbol part as [label, getter, setter]. */
function symFields(p) {
  const out = [], plain = (k) => { if (p[k] !== undefined) out.push([k, () => p[k], (v) => { p[k] = v; }]); };
  for (const k of ['visible', 'pen', 'zmin', 'zmax', 'rot', ...(SYMBOL_FIELDS[p.kind] || [])]) plain(k);
  if (p.array) for (const k of ['count', 'dx', 'dy']) out.push(['array ' + k, () => p.array[k], (v) => { p.array[k] = v; }]);
  if (p.kind === 'poly') p.pts.forEach((pt, i) => { for (const j of [0, 1]) out.push(['point ' + (i + 1), () => pt[j], (v) => { pt[j] = v; }]); });
  return out;
}
const usesName = (src, key) => { const p = parse(String(src ?? ''), null, { lookup: true }); return p.ok && p.uses.includes(key); };

/** Every field that may read a table with lookup(): parameter formulas, hotspots, nested parts → [{ where, src, set }]. */
function lookupFields(fam) {
  const out = [], add = (where, obj, k) => { if (typeof obj?.[k] === 'string' && /lookup\s*\(/i.test(obj[k])) out.push({ where, src: obj[k], set: (v) => { obj[k] = v; } }); };
  for (const p of fam.params) add(p.key, p, 'formula');
  for (const h of fam.hotspots || []) for (const list of [h.at, h.to]) if (list) list.forEach((v, i) => add('hotspot ' + h.id, list, i));
  for (const p of fam.parts || []) { p.at.forEach((v, i) => add('part ' + p.id, p.at, i)); add('part ' + p.id, p, 'rot'); add('part ' + p.id, p, 'visible'); for (const k of Object.keys(p.values || {})) add('part ' + p.id, p.values, k); }
  return out;
}
/** The fields whose lookup() names this table: [{ where, column }]. */
function formulaReads(fam, table) {
  return lookupFields(fam).flatMap((f) => { const p = parse(f.src, null, { lookup: true }); return p.ok ? lookupsIn(p.ast).filter((n) => same(n.table.v, table)).map((n) => ({ where: f.where, column: n.column.v })) : []; });
}
/** Each table remembers the columns its parameter lookups pick a row by, so a formula's keys keep their meaning when they go. */
function pinKeys(f) {
  for (const t of f.tables || []) {
    const best = f.params.filter((p) => p.lookup?.table === t.name).reduce((a, p) => (p.lookup.keys.length > a.length ? p.lookup.keys : a), []);
    if (best.length) t.keys = best.map((k) => k.col);
  }
}

export function usesOf(fam, key) {
  const out = [];
  for (const p of fam.params) if ((p.formula && usesName(p.formula, key)) || p.lookup?.keys.some((k) => k.param === key)) out.push(p.key);
  for (const s of fam.solids) for (const [label, get] of exprFields(s)) if (usesName(get(), key)) out.push((s.name || s.id) + ' ' + label);
  for (const p of fam.planes || []) if (usesName(p.offset, key)) out.push('plane ' + p.name);
  for (const p of fam.symbol?.parts || []) for (const [label, get] of symFields(p)) if (usesName(get(), key)) out.push('symbol ' + p.id + ' ' + label);
  for (const h of fam.hotspots || []) { for (const [label, src] of hotspotExprs(h)) if (usesName(src, key)) out.push('hotspot ' + h.id + ' ' + label); if (h.drives === key) out.push('hotspot ' + h.id + ' drives'); }
  for (const p of fam.parts || []) { for (const [label, src] of partExprs(p)) if (usesName(src, key)) out.push('part ' + p.id + ' ' + label); for (const [k, v] of Object.entries(p.values || {})) if (usesName(v, key) || v === key) out.push('part ' + p.id + ' ' + k); }
  for (const c of fam.connectors || []) for (const k of CONNECTOR_FIELDS) if (usesName(c[k], key)) out.push((c.name || c.id) + ' ' + k);
  return out;
}

// ======================================================================================================== parameters
const PARAM_RE = NAME_RE;
function keyProblem(fam, key, except = null) {
  if (typeof key !== 'string' || !PARAM_RE.test(key) || RESERVED.has(key) || CONTEXT_NAMES.includes(key)) return err('fam.err.param', { name: String(key ?? '').slice(0, 40) });
  if (fam.params.some((p) => p.key === key && p.key !== except)) return err('fam.err.param', { name: key });
  if ((fam.planes || []).some((p) => p.name === key)) return err('fam.err.param', { name: key });
  return null;
}
/**
 * A parameter from the shared parameters (MW.1339; shared-params-file.js sharedFields): the family takes its name (as the label, and as the
 * key where the key's letters allow it), kind and id. The same id twice is refused.
 */
export function addSharedParam(fam, field) {
  if (fam.params.some((p) => p.shared?.guid === field.shared.guid || (p.label || p.key).toLowerCase() === field.name.toLowerCase())) return err('fam.err.param', { name: field.name.slice(0, 40) });
  let base = field.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36);
  if (!/^[A-Za-z_]/.test(base)) base = 'P_' + base;
  let key = base;
  for (let i = 2; keyProblem(fam, key); i++) key = base + i;
  const kind = field.kind, value = kind === 'length' ? 100 : kind === 'yesno' ? 1 : kind === 'integer' ? 0 : isWordKind(kind) ? '' : 0;
  const r = addParam(fam, { key, kind, value, label: field.name });
  if (!r.ok) return r;
  r.fam.params[r.fam.params.length - 1].shared = { ...field.shared };
  return r;
}

export function addParam(fam, { key, kind = 'length', value = 0, label = '' } = {}) {
  if (fam.params.length >= LIMITS.params) return err('fam.err.toomany', { what: 'params', n: LIMITS.params });
  const bad = keyProblem(fam, key);
  if (bad) return bad;
  const f = copy(fam);
  const k = PARAM_KINDS.includes(kind) ? kind : 'number';
  const q = { key, kind: k, value: cleanValue(k, isWordKind(k) ? (typeof value === 'string' ? value : k === 'fill' ? 'none' : '') : value) };
  if (label) q.label = String(label).slice(0, LIMITS.name);
  f.params.push(q);
  return done(f);
}
/** A free parameter name: "P1", "P2", … (or `base` + a number). */
export function freeParamKey(fam, base = 'P') {
  for (let i = 1; ; i++) { const k = base + i; if (!keyProblem(fam, k)) return k; }
}
export function removeParam(fam, key) {
  if (!fam.params.some((p) => p.key === key)) return err('fam.err.noparam', { name: key });
  if (fam.host === 'wall' && (key === 'Width' || key === 'Height')) return err('fam.err.needs', { name: key });
  const used = usesOf(fam, key);
  if (used.length) return err('fam.err.paramused', { name: key, where: used.slice(0, 3).join(', ') });
  const f = copy(fam);
  f.params = f.params.filter((p) => p.key !== key);
  return done(f);
}
export function renameParam(fam, from, to) {
  if (from === to) return done(copy(fam));
  if (!fam.params.some((p) => p.key === from)) return err('fam.err.noparam', { name: from });
  if (fam.host === 'wall' && (from === 'Width' || from === 'Height')) return err('fam.err.needs', { name: from });
  const bad = keyProblem(fam, to, from);
  if (bad) return bad;
  const f = copy(fam);
  for (const p of f.params) { if (p.key === from) p.key = to; if (p.formula) p.formula = renameIn(p.formula, from, to); for (const k of p.lookup?.keys || []) if (k.param === from) k.param = to; }
  for (const s of f.solids) for (const [, get, set] of exprFields(s)) { const v = get(); if (typeof v === 'string') set(renameIn(v, from, to)); }
  for (const p of f.planes || []) p.offset = renameIn(p.offset, from, to);
  for (const p of f.symbol?.parts || []) {
    for (const [, get, set] of symFields(p)) { const v = get(); if (typeof v === 'string') set(renameIn(v, from, to)); }
    if (p.fill === from) p.fill = to;   // a Fill parameter's name
    if (p.kind === 'text') p.text = p.text.split('{' + from + '}').join('{' + to + '}');
  }
  for (const s of f.solids) if (s.material === from) s.material = to;   // a Material parameter's name
  for (const h of f.hotspots || []) { h.at = h.at.map((x) => renameIn(x, from, to)); if (h.to) h.to = h.to.map((x) => renameIn(x, from, to)); if (h.drives === from) h.drives = to; }
  for (const p of f.parts || []) {
    p.at = p.at.map((x) => renameIn(x, from, to));
    if (p.rot !== undefined) p.rot = renameIn(p.rot, from, to);
    if (p.visible !== undefined) p.visible = renameIn(p.visible, from, to);
    for (const [k, v] of Object.entries(p.values || {})) p.values[k] = v === from ? to : (parse(v, null, { lookup: true }).ok ? renameIn(v, from, to) : v);   // a word parameter's name, or an expression
  }
  for (const c of f.connectors || []) for (const k of CONNECTOR_FIELDS) if (typeof c[k] === 'string') c[k] = renameIn(c[k], from, to);
  if (Array.isArray(f.sizes)) for (const z of f.sizes) if (z.values && from in z.values) { z.values[to] = z.values[from]; delete z.values[from]; }
  return done(f);
}
export function setParam(fam, key, patch = {}) {
  const f = copy(fam), p = f.params.find((x) => x.key === key);
  if (!p) return err('fam.err.noparam', { name: key });
  if ('kind' in patch && PARAM_KINDS.includes(patch.kind)) {
    if (isWordKind(patch.kind) !== isWordKind(p.kind)) {   // between a number and a word the old value means nothing
      const used = usesOf(fam, key);
      delete p.lookup;
      if (isWordKind(patch.kind) && (used.length || p.formula)) return err('fam.err.paramused', { name: key, where: (used.length ? used : [key]).slice(0, 3).join(', ') });
      p.value = patch.kind === 'fill' ? 'none' : isWordKind(patch.kind) ? '' : 0; delete p.formula;
    }
    p.kind = patch.kind; p.value = cleanValue(p.kind, p.value);
  }
  if ('value' in patch) {
    if (isWordKind(p.kind)) { p.value = cleanValue(p.kind, patch.value); if (p.kind === 'material' && patch.value && !p.value) return err('fam.err.value', { name: key }); }
    else { const v = Number(patch.value); if (!Number.isFinite(v) || Math.abs(v) > LIMITS.value) return err('fam.err.value', { name: key }); p.value = cleanValue(p.kind, v); }
  }
  if ('instance' in patch) {   // set per placed element instead of per size
    if (patch.instance && (isDriven(p) || (fam.host === 'wall' && (key === 'Width' || key === 'Height')))) return err('fam.err.instance', { name: key });
    if (patch.instance) p.instance = true; else delete p.instance;
  }
  if ('label' in patch) { const l = String(patch.label ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name); if (l) p.label = l; else delete p.label; }
  for (const k of ['min', 'max']) if (k in patch) {   // MW.1722: the range (readFamily refuses one that does not hold the value)
    if (patch[k] === null || patch[k] === '') delete p[k];
    else { const v = Number(patch[k]); if (!Number.isFinite(v) || Math.abs(v) > LIMITS.value) return err('fam.err.value', { name: key }); p[k] = cleanValue(p.kind, v); }
  }
  if ('formula' in patch) {
    const src = String(patch.formula ?? '').trim();
    if (!src) delete p.formula;
    else {
      if (fam.host === 'wall' && (key === 'Width' || key === 'Height')) return err('fam.err.needs', { name: key });
      pinKeys(f);
      const ps = parse(src, names(f).filter((n) => n !== key), lookupSyntax(f));
      const why = ps.ok ? lookupProblem(f, ps.ast) : ps.error;
      if (why) return err('fam.err.unknown', { where: key, why });
      p.formula = src;
      delete p.lookup;
      delete p.min; delete p.max;   // MW.1722: a driven parameter takes no range
      // a table only formulas read keeps the key columns this one counted on, so a column added or removed before them moves nothing
      for (const n of lookupsIn(ps.ast)) { const l = formulaLookup(f, n, (x) => f.params.some((q) => q.key === x && isWordKind(q.kind))); if (l.ok && !tableKeys(f, l.table)) l.table.keys = l.cols.map((c) => c.key); }
    }
  }
  const r = checked(f);
  if (r.ok && 'formula' in patch) {   // a formula that depends on itself is refused at once (other problems show in the preview)
    const ev = evaluateFamily(r.fam, {}, { wallThickness: 140 });
    if (!ev.ok && ev.error.key === 'fam.err.cycle') return { ok: false, error: ev.error, fam: f };
  }
  return r;
}
/** The copy, read back by the untrusted reader (so the editor never keeps a recipe the model would refuse). */
function checked(f) {
  const r = readFamily({ ...f, sizes: undefined });
  if (!r.ok) return { ok: false, error: r.errors[0], fam: f };
  return done(f);
}

// ======================================================================================================== size tables
/** Drive a parameter from a row of a table (lookup null: typed again). It takes the formula's place. */
export function setLookup(fam, key, look) {
  const f = copy(fam), p = f.params.find((x) => x.key === key);
  if (!p) return err('fam.err.noparam', { name: key });
  if (!look) { pinKeys(f); delete p.lookup; return checked(f); }
  if (fam.host === 'wall' && (key === 'Width' || key === 'Height')) return err('fam.err.needs', { name: key });
  if (!MATCHES.includes(look.match)) return err('fam.err.lookup.bad', { name: key });
  pinKeys(f);
  p.lookup = look; delete p.formula; delete p.instance;
  const r = checked(f);
  if (r.ok) {
    const ev = evaluateFamily(r.fam, {}, { wallThickness: 140 });
    if (!ev.ok && ev.error.key === 'fam.err.cycle') return { ok: false, error: ev.error, fam: f };
  }
  return r;
}
const tableName = (fam, name, except = null) => {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, TABLE_LIMITS.name);
  return n && !(fam.tables || []).some((t) => t.name !== except && t.name.toLowerCase() === n.toLowerCase()) ? n : null;
};
export function freeTableName(fam, base) {
  for (let i = 1; ; i++) { const n = i === 1 ? base : base + ' ' + i; if (tableName(fam, n)) return n; }
}
/** A column header as a parameter name the expression language takes, not yet in use. */
function keyFor(fam, header) {
  let base = header.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36);
  if (!/^[A-Za-z_]/.test(base)) base = 'P_' + base;
  base = base.replace(/_+$/, '') || 'P';
  let key = base;
  for (let i = 2; keyProblem(fam, key); i++) key = base + i;
  return key;
}
/**
 * A parameter for every column of a table that no parameter reads or keys yet: the `keys` columns (which pick the row) as typed
 * parameters with the first row's value, every other column read From a table by them, match Exact. A second run adds nothing.
 * → { ok, fam, made: [{ column, key }], left: [{ column, why: 'full' }] }
 */
export function makeParams(fam, tableName_, keys) {
  const src = findTable(fam.tables, tableName_);
  if (!src) return err('fam.err.table.none', { name: tableName_ });
  if (!src.rows.length) return err('fam.err.table.norows', { name: src.name });
  const picks = [...new Set((keys?.length ? keys : [src.columns[0].key]).map((k) => findColumn(src, k)))].filter((i) => i >= 0);
  if (!picks.length || picks.length > TABLE_LIMITS.keys) return err('fam.err.table.keys', { n: TABLE_LIMITS.keys });
  let f = copy(fam);
  const table = findTable(f.tables, src.name), made = [], left = [], keyed = [];
  const taken = new Set(f.params.flatMap((p) => (p.lookup && same(p.lookup.table, table.name) ? [p.lookup.read, ...p.lookup.keys.map((k) => k.col)] : [])).map((c) => c.toLowerCase()));
  const value = (col, i) => (col.kind === 'words' ? String(table.rows[0][i] ?? '') : Number(table.rows[0][i] ?? 0));
  const add = (col, i) => {
    if (f.params.length >= LIMITS.params) { left.push({ column: col.key, why: 'full' }); return null; }
    const key = keyFor(f, col.key), kind = col.kind === 'words' ? 'text' : col.kind;
    const q = { key, kind, value: cleanValue(kind, value(col, i)), ...(key === col.key ? {} : { label: col.key }) };
    f.params.push(q);
    made.push({ column: col.key, key });
    return q;
  };
  for (const i of picks) {
    const col = table.columns[i];
    // a typed parameter of this name that fits picks the row as it is
    const have = f.params.find((p) => !isDriven(p) && (same(p.key, col.key) || same(p.label || '', col.key)) && isWordKind(p.kind) === (col.kind === 'words'));
    const q = have || add(col, i);
    if (!q) return err('fam.err.toomany', { what: 'params', n: LIMITS.params });
    keyed.push({ col: col.key, param: q.key });
  }
  table.columns.forEach((col, i) => {
    if (picks.includes(i) || taken.has(col.key.toLowerCase())) return;
    const q = add(col, i);
    if (q) q.lookup = { table: table.name, read: col.key, keys: keyed.map((k) => ({ ...k })), match: 'exact' };
  });
  if (made.length) table.keys = keyed.map((k) => k.col);
  const r = checked(f);
  return r.ok ? { ...r, made, left } : r;
}
/** A table put into the family: a new one, or in place of the one called `replace` (its lookups must still find their columns). */
export function putTable(fam, table, replace = null) {
  const f = copy(fam), list = f.tables || (f.tables = []);
  const i = replace === null ? -1 : list.findIndex((t) => t.name === replace);
  if (i < 0 && list.length >= TABLE_LIMITS.tables) return err('fam.err.toomany', { what: 'tables', n: TABLE_LIMITS.tables });
  const name = tableName(f, table.name, replace);
  if (!name) return err('fam.err.table.name', { name: String(table.name ?? '').slice(0, 40) });
  if (table.rows.length > TABLE_LIMITS.rows) return err('fam.err.table.rows', { n: TABLE_LIMITS.rows });
  if (table.columns.length > TABLE_LIMITS.cols) return err('fam.err.table.cols', { n: TABLE_LIMITS.cols });
  if (i >= 0) {
    for (const p of f.params) {
      if (p.lookup?.table !== replace) continue;
      const lost = [p.lookup.read, ...p.lookup.keys.map((k) => k.col)].find((c) => findColumn(table, c) < 0);
      if (lost) return err('fam.err.table.colused', { column: lost, name: p.key });
      p.lookup.table = name;
    }
    const was = list[i];
    const gone = formulaReads(f, replace).find((r) => findColumn(table, r.column) < 0)
      || (formulaReads(f, replace).length ? (tableKeys(f, was) || []).filter((c) => findColumn(table, c) < 0).map((c) => ({ column: c, where: formulaReads(f, replace)[0].where }))[0] : null);
    if (gone) return err('fam.err.table.colused', { column: gone.column, name: gone.where });
    if (name !== replace) for (const x of lookupFields(f)) x.set(renameInLookups(x.src, { table: replace, to: name }));
    list[i] = { ...(was.keys ? { keys: was.keys } : {}), ...table, name };   // a paste keeps what picks a row
  } else list.push({ ...table, name });
  return checked(f);
}
export function renameTable(fam, from, to) {
  const t = findTable(fam.tables, from);
  if (!t) return err('fam.err.table.none', { name: from });
  return putTable(fam, { ...t, name: to }, t.name);
}
export function removeTable(fam, name) {
  const used = [...new Set([...fam.params.filter((p) => p.lookup?.table === name).map((p) => p.key), ...formulaReads(fam, name).map((r) => r.where)])];
  if (used.length) return err('fam.err.table.used', { name, where: used.slice(0, 3).join(', ') });
  const f = copy(fam);
  f.tables = (f.tables || []).filter((t) => t.name !== name);
  if (!f.tables.length) delete f.tables;
  return checked(f);
}
export function renameColumn(fam, table, from, to) {
  const f = copy(fam), t = findTable(f.tables, table), i = findColumn(t, from);
  if (i < 0) return err('fam.err.table.nocolumn', { column: from });
  const key = String(to ?? '').replace(/\s+/g, ' ').trim().slice(0, TABLE_LIMITS.col);
  if (!key || t.columns.some((c, j) => j !== i && c.key.toLowerCase() === key.toLowerCase())) return err('fam.err.table.header', { column: key });
  const was = t.columns[i].key;
  t.columns[i].key = key;
  if (t.keys) t.keys = t.keys.map((k) => (k === was ? key : k));
  for (const x of lookupFields(f)) x.set(renameInLookups(x.src, { table: t.name, column: was, to: key }));
  for (const p of f.params) {
    if (p.lookup?.table !== t.name) continue;
    if (p.lookup.read === was) p.lookup.read = key;
    for (const k of p.lookup.keys) if (k.col === was) k.col = key;
  }
  return checked(f);
}
export function addColumn(fam, table, key, kind = 'words') {
  const t = findTable(fam.tables, table);
  if (!t) return err('fam.err.table.none', { name: table });
  let k = String(key);
  for (let i = 2; findColumn(t, k) >= 0; i++) k = key + i;
  return putTable(fam, { ...t, columns: [...t.columns, { key: k, kind }], rows: t.rows.map((r) => [...r, kind === 'words' ? '' : null]) }, t.name);
}
export function removeColumn(fam, table, key) {
  const t = findTable(fam.tables, table), i = findColumn(t, key);
  if (i < 0 || t.columns.length < 2) return err('fam.err.table.nocolumn', { column: key });
  // a column a formula names, or picks its row by, stays
  const used = formulaReads(fam, t.name), pick = used.length && (tableKeys(fam, t) || []).some((c) => same(c, key));
  const by = used.find((r) => same(r.column, key)) || (pick ? used[0] : null);
  if (by) return err('fam.err.table.colused', { column: t.columns[i].key, name: by.where });
  return putTable(fam, { ...t, columns: t.columns.filter((c, j) => j !== i), rows: t.rows.map((r) => r.filter((v, j) => j !== i)) }, t.name);
}
export function setColumnKind(fam, table, key, kind, units) {
  const t = findTable(fam.tables, table);
  const c = convertColumn(t, key, kind, units);
  if (!c.ok) return c;
  const r = putTable(fam, c.table, t.name);
  return r.ok || r.error.key !== 'fam.err.lookup.bad' ? r : err('fam.err.table.colused', { column: key, name: r.error.fill.name });
}
export function setCell(fam, table, row, col, value) {
  const t = findTable(fam.tables, table);
  if (!t || !t.rows[row] || !t.columns[col]) return err('fam.err.table.none', { name: table });
  const rows = t.rows.slice(); rows[row] = rows[row].slice(); rows[row][col] = value;
  return putTable(fam, { ...t, rows }, t.name);
}
export function addRow(fam, table) {
  const t = findTable(fam.tables, table);
  if (!t) return err('fam.err.table.none', { name: table });
  return putTable(fam, { ...t, rows: [...t.rows, t.columns.map((c) => (c.kind === 'words' ? '' : null))] }, t.name);
}
export function removeRow(fam, table, row) {
  const t = findTable(fam.tables, table);
  if (!t) return err('fam.err.table.none', { name: table });
  return putTable(fam, { ...t, rows: t.rows.filter((r, i) => i !== row) }, t.name);
}

// ======================================================================================================== reference planes
/** Where a plane is used: "Top z1", as usesOf says it. */
export function planeUses(fam, name) {
  const out = [];
  for (const s of fam.solids) for (const [label, get] of exprFields(s)) if (usesName(get(), name)) out.push((s.name || s.id) + ' ' + label);
  for (const s of fam.solids) for (const c of s.cons || []) if (c.r.includes('pl:' + name)) out.push((s.name || s.id) + ' relation ' + c.id);
  return out;
}
/** A free plane name: "Plane1", "Plane2", … */
export function freePlaneName(fam) {
  for (let i = 1; ; i++) { const k = 'Plane' + i; if (!keyProblem(fam, k)) return k; }
}
function planeNameProblem(fam, name, except = null) {
  if (typeof name !== 'string' || !NAME_RE.test(name) || name.length > 40 || RESERVED.has(name) || CONTEXT_NAMES.includes(name)) return err('fam.err.plane', { name: String(name ?? '').slice(0, 40) });
  if (fam.params.some((p) => p.key === name) || (fam.planes || []).some((p) => p.name === name && p.name !== except)) return err('fam.err.planetaken', { name });
  return null;
}
export function addPlane(fam, { name = '', axis = 'z', offset = '0' } = {}) {
  if ((fam.planes || []).length >= LIMITS.planes) return err('fam.err.toomany', { what: 'planes', n: LIMITS.planes });
  const n = String(name || '').trim() || freePlaneName(fam), bad = planeNameProblem(fam, n);
  if (bad) return bad;
  const f = copy(fam);
  (f.planes || (f.planes = [])).push({ name: n, axis: ['x', 'y', 'z'].includes(axis) ? axis : 'z', offset: String(offset).trim() || '0' });
  return { ...checked(f), name: n };
}
/** Change a plane: name (its uses are renamed with it), axis (refused while used), offset (a number or an expression). */
export function setPlane(fam, name, patch = {}) {
  const f = copy(fam), p = (f.planes || []).find((x) => x.name === name);
  if (!p) return err('fam.err.noplane', { name });
  if ('offset' in patch) {
    const src = String(patch.offset ?? '').trim(), ps = parse(src, names(f));
    if (!src || !ps.ok) return err('fam.err.unknown', { where: name, why: ps.error || '' });
    p.offset = src;
  }
  if ('axis' in patch && ['x', 'y', 'z'].includes(patch.axis) && patch.axis !== p.axis) {
    const used = planeUses(f, name);
    if (used.length) return err('fam.err.planeused', { name, where: used.slice(0, 3).join(', ') });
    p.axis = patch.axis;
  }
  if ('name' in patch) {
    const to = String(patch.name ?? '').trim();
    if (to !== name) {
      const bad = planeNameProblem(f, to, name);
      if (bad) return bad;
      for (const s of f.solids) for (const [, get, set] of exprFields(s)) { const v = get(); if (typeof v === 'string') set(renameIn(v, name, to)); }
      for (const s of f.solids) for (const c of s.cons || []) c.r = c.r.map((q) => (q === 'pl:' + name ? 'pl:' + to : q));
      p.name = to;
    }
  }
  return checked(f);
}
export function removePlane(fam, name) {
  if (!(fam.planes || []).some((p) => p.name === name)) return err('fam.err.noplane', { name });
  const used = planeUses(fam, name);
  if (used.length) return err('fam.err.planeused', { name, where: used.slice(0, 3).join(', ') });
  const f = copy(fam);
  f.planes = f.planes.filter((p) => p.name !== name);
  if (!f.planes.length) delete f.planes;
  return checked(f);
}

// ======================================================================================================== solids
const SOLID_ID_RE = /^[a-z][a-z0-9_-]{0,23}$/;
function freeId(fam, prefix) {
  const have = new Set([...fam.solids.map((s) => s.id), ...(fam.booleans || []).map((b) => b.id)]);
  for (let i = 1; ; i++) if (!have.has(prefix + i)) return prefix + i;
}
/** Where a new solid starts: inside the family's size when it has Width / Depth / Height, else a 300 mm block. */
function frameOf(fam) {
  const has = (k) => fam.params.some((p) => p.key === k);
  const W = has('Width') ? 'Width' : '300', D = has('Depth') ? 'Depth' : fam.host === 'wall' ? 'WallThickness' : '300', H = has('Height') ? 'Height' : '300';
  return { W, D, H, hosted: fam.host === 'wall', centred: fam.host !== 'wall' };
}
const rectangle = (h) => [[String(-h), String(-h)], [String(h), String(-h)], [String(h), String(h)], [String(-h), String(h)]];
export function addSolid(fam, op = 'box') {
  if (!SOLID_OPS.includes(op)) return err('fam.err.solid', { id: String(op) });
  if (fam.solids.length >= LIMITS.solids) return err('fam.err.toomany', { what: 'solids', n: LIMITS.solids });
  if (PTS.POINT_OPS.includes(op)) return addPointSolid(fam, op);   // MW.1657
  const f = copy(fam), id = freeId(f, 's'), F = frameOf(f);
  const half = (x) => `(${x} / 2)`;
  let s;
  if (op === 'box') s = F.hosted ? { id, op, x0: '0', y0: `(-${F.D} / 2)`, z0: '0', x1: F.W, y1: half(F.D), z1: F.H }
    : { id, op, x0: `(-${F.W} / 2)`, y0: '0', z0: '0', x1: half(F.W), y1: F.D, z1: F.H };
  else if (op === 'extrude') s = { id, op, plane: 'xy', at: '0', profile: [['0', '0'], ['200', '0'], ['200', '200'], ['0', '200']], depth: '100' };
  else if (op === 'revolve') s = { id, op, plane: 'xz', at: '0', profile: [['0', '0'], ['150', '0'], ['100', '300'], ['0', '300']], axis: ['0', '0', '0', '1'], angle: '360' };
  else if (op === 'loft') s = { id, op, sections: [{ at: '0', profile: rectangle(200) }, { at: '1', profile: rectangle(100) }], path: [['0', '0', '0'], ['0', '0', '1000']] };   // MW.1735
  else s = { id, op, path: [['0', '0', '0'], ['0', '0', '300'], ['300', '0', '300']], radius: '15' };
  s.style = op === 'box' ? 'solid' : op === 'sweep' ? 'metal' : 'solid';
  f.solids.push(s);
  return { ...checked(f), id };
}
export function removeSolid(fam, id) {
  if (!fam.solids.some((s) => s.id === id)) return err('fam.err.solid', { id });
  if (fam.solids.length === 1) return err('fam.err.nosolids');
  const f = copy(fam);
  f.solids = f.solids.filter((s) => s.id !== id);
  // Booleans that used it, then those that used them
  const gone = new Set([id]);
  let more = true;
  while (more) {
    more = false;
    for (const b of f.booleans || []) if (!gone.has(b.id) && (gone.has(b.a) || gone.has(b.b))) { gone.add(b.id); more = true; }
  }
  f.booleans = (f.booleans || []).filter((b) => !gone.has(b.id));
  return checked(f);
}
export function duplicateSolid(fam, id) {
  const s = fam.solids.find((x) => x.id === id);
  if (!s) return err('fam.err.solid', { id });
  if (fam.solids.length >= LIMITS.solids) return err('fam.err.toomany', { what: 'solids', n: LIMITS.solids });
  const f = copy(fam), nid = freeId(f, 's');
  const c = { ...copy(s), id: nid };
  f.solids.splice(f.solids.findIndex((x) => x.id === id) + 1, 0, c);
  return { ...checked(f), id: nid };
}
/** MW.1802: a drawn form switched between a closed outline and an open line with a thickness, and back.
 *  patch: null (closed) or { t?, side?, ends? } laid over what the solid has. A round-bar sweep gets a U line to carry. */
export function setThin(fam, id, patch) {
  const f = copy(fam), s = f.solids.find((x) => x.id === id);
  if (!s || !['extrude', 'revolve', 'loft', 'sweep'].includes(s.op)) return err('fam.err.solid', { id });
  if (patch === null) {
    if (!s.thin) return checked(f);
    delete s.thin;
    if (s.op === 'sweep') { delete s.profile; s.radius = '15'; }
    // a line of two points cannot close: a third one, out to the side of the first piece
    const close = (p) => {
      if (p.length !== 2 || p.some((q) => q[2])) return;
      const [a, b] = p.map((q) => [literal(q[0]) ?? 0, literal(q[1]) ?? 0]);
      p.push([formatNumber(b[0] - (b[1] - a[1])), formatNumber(b[1] + (b[0] - a[0]))]);
    };
    if (s.op === 'loft') s.sections.forEach((c) => close(c.profile)); else if (s.profile) close(s.profile);
    return checked(f);
  }
  if (patch.t !== undefined) {
    const src = typeof patch.t === 'number' ? formatNumber(patch.t) : String(patch.t).trim();
    const ps = parse(src, [...names(f)]);
    if (!ps.ok) return err('fam.err.unknown', { where: (s.name || id) + ' thickness', why: ps.error });
  }
  const was = !!s.thin;
  s.thin = { t: '5', side: 'left', ends: 'square', ...s.thin, ...patch };
  if (typeof s.thin.t === 'number') s.thin.t = formatNumber(s.thin.t);
  if (!was) {
    if (s.cons && s.profile) {   // the closing segment goes, and the relations on it
      const last = 's' + (s.profile.length - 1);
      s.cons = s.cons.filter((c) => !c.r.includes(last));
      if (!s.cons.length) delete s.cons;
    }
    if (s.op === 'sweep') { delete s.radius; s.profile = [['-60', '60'], ['-60', '0'], ['60', '0'], ['60', '60']]; }
    // the closed outline's last piece goes: what was drawn stays as the line (its last point has no arc any more)
    for (const p of s.op === 'loft' ? s.sections.map((c) => c.profile) : [s.profile]) if (p?.length) p[p.length - 1].length = 2;
  }
  return checked(f);
}
/** Change a solid's fields: name, style, visible ('' = always), op-specific fields (numbers or expressions), plane, profile,
 *  path, axis. A field that does not read is refused, naming it. */
export function setSolid(fam, id, patch = {}) {
  const f = copy(fam), s = f.solids.find((x) => x.id === id);
  if (!s) return err('fam.err.solid', { id });
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'name') { const n = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (n) s.name = n; else delete s.name; continue; }
    if (k === 'style') { if (STYLES[v]) s.style = v; continue; }
    if (k === 'void') { if (v) s.void = true; else delete s.void; continue; }   // MW.1647
    if (k === 'detail') { if (v === 'medium' || v === 'fine') s.detail = v; else delete s.detail; continue; }   // shown from that level on
    if (k === 'material') { const m = String(v ?? '').trim(); if (!m) { delete s.material; continue; } if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(m)) return err('fam.err.field', { id, field: k }); s.material = m; continue; }
    if (k === 'plane') { if (['xy', 'xz', 'yz'].includes(v)) s.plane = v; continue; }
    if (k === 'from' || k === 'to') { s[k] = Number(v); continue; }   // MW.1657
    if (k === 'pts') { s.pts = v.map(Number); continue; }
    if (k === 'toward') { s.toward = v === 'y' ? 'y' : 'x'; continue; }
    if (k === 'side') { if (PTS.SIDES.includes(v)) s.side = v; continue; }
    if (k === 'shape') {
      if (!PTS.SHAPES.includes(v)) continue;
      s.shape = v;
      for (const q of ['width', 'height', 'radius', 'profile']) delete s[q];
      if (v === 'rect') { s.width = '100'; s.height = '100'; } else if (v === 'round') s.radius = '50';
      else s.profile = [['-50', '-50'], ['50', '-50'], ['50', '-35'], ['-35', '-35'], ['-35', '50'], ['-50', '50']];
      continue;
    }
    if (k === 'visible') { const src = String(v ?? '').trim(); if (!src) { delete s.visible; continue; } }
    if (['profile', 'path', 'axis', 'sections'].includes(k)) { s[k] = copy(v); continue; }
    if (k === 'smooth') { if (v) delete s.smooth; else s.smooth = false; continue; }   // MW.1735
    if (typeof v === 'number') { if (!Number.isFinite(v)) return err('fam.err.field', { id, field: k }); s[k] = formatNumber(v); continue; }
    const src = String(v ?? '').trim();
    if (!src) return err('fam.err.field', { id, field: k });
    const ps = parse(src, [...names(f), ...planeNames(f, fieldAxis(s, k))]);
    if (!ps.ok) return err('fam.err.unknown', { where: (s.name || id) + ' ' + k, why: ps.error });
    s[k] = src;
  }
  return checked(f);
}

// ======================================================================================================== points (MW.1657)
const spot = (i) => [[0, 0, 0], [2000, 0, 0], [2000, 0, 1200], [0, 0, 1200]][i] || [(i - 3) * 500, 1000, 0];
/** Points added until the family has n (two at least), each where it is not on another. */
function padPoints(f, n) {
  const pts = (f.points || []).slice();
  while (pts.length < n) {
    let at = spot(pts.length);
    while (pts.some((p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) < 1)) at = [at[0] + 500, at[1] + 500, at[2]];
    pts.push({ name: '', at });
  }
  f.points = pts;
}
function addPointSolid(fam, op) {
  if (fam.host === 'wall' || fam.script) return err('fam.err.pts.host');
  const f = copy(fam), id = freeId(f, 's');
  padPoints(f, op === 'span' ? 2 : f.points?.length >= 3 ? 3 : 4);
  const n = f.points.length;
  f.solids.push(op === 'span' ? { id, op, style: 'metal', from: 1, to: 2, shape: 'rect', width: '100', height: '100', start: '0', end: '0', roll: '0', toward: 'x' }
    : { id, op, style: 'glass', pts: n >= 4 ? [1, 2, 3, 4] : [1, 2, 3], thickness: '20', side: 'front' });
  return { ...checked(f), id };
}
export function addFamPoint(fam) {
  if (fam.host === 'wall' || fam.script) return err('fam.err.pts.host');
  if ((fam.points?.length || 0) >= PTS.MAX_POINTS) return err('fam.err.pts.count');
  const f = copy(fam);
  padPoints(f, f.points?.length ? f.points.length + 1 : 2);
  return checked(f);
}
export function setFamPoint(fam, i, { name = null, at = null } = {}) {
  const f = copy(fam), p = f.points?.[i];
  if (!p) return err('fam.err.pts.ref', { name: String(i + 1) });
  if (name !== null) p.name = String(name).replace(/\s+/g, ' ').trim().slice(0, 40);
  if (at) p.at = at.map(Number);
  return checked(f);
}
/** Every mention of a point in the recipe (solids' from / to / pts and every expression) renumbered by `map` (old number → new). */
function renumberPoints(f, map) {
  const to = (n) => map.get(Number(n)) ?? Number(n);
  for (const s of f.solids) {
    if (s.op === 'span') { s.from = to(s.from); s.to = to(s.to); }
    if (s.op === 'panel') s.pts = s.pts.map(to);
  }
  const text = (v) => v.replace(/(?<![A-Za-z0-9_])p(\d{1,2})\.([xyz])(?![A-Za-z0-9_])/g, (m, n, a) => 'p' + to(n) + '.' + a).replace(/(?<![A-Za-z0-9_])dist_(\d{1,2})_(\d{1,2})(?![A-Za-z0-9_])/g, (m, a, b) => 'dist_' + to(a) + '_' + to(b));
  const walk = (o) => {
    for (const k of Object.keys(o)) {
      if (['name', 'label', 'notes', 'key', 'id', 'points', 'text'].includes(k)) continue;
      if (typeof o[k] === 'string') o[k] = text(o[k]); else if (o[k] && typeof o[k] === 'object') walk(o[k]);
    }
  };
  walk(f);
}
/** Is point n (from 1) named by a solid or a formula? */
export function pointUsed(fam, n) {
  if (fam.solids.some((s) => (s.op === 'span' && (s.from === n || s.to === n)) || (s.op === 'panel' && s.pts.includes(n)))) return true;
  const f = copy(fam), before = JSON.stringify(f);
  renumberPoints(f, new Map([[n, 99]]));
  return JSON.stringify(f) !== before;
}
export function removeFamPoint(fam, i) {
  if (!fam.points?.[i]) return err('fam.err.pts.ref', { name: String(i + 1) });
  if (pointUsed(fam, i + 1)) return err('fam.err.pts.used', { n: i + 1 });
  if (fam.points.length <= 2 && fam.points.some((p, j) => pointUsed(fam, j + 1))) return err('fam.err.pts.count');
  const f = copy(fam), map = new Map();
  f.points.forEach((p, j) => { if (j > i) map.set(j + 1, j); });
  renumberPoints(f, map);
  f.points.splice(i, 1);
  if (f.points.length < 2) delete f.points;
  return checked(f);
}
/** Point i moved one up (dir −1) or down (+1) in the clicking order; what names the points follows. */
export function moveFamPoint(fam, i, dir) {
  const j = i + dir;
  if (!fam.points?.[i] || !fam.points[j]) return err('fam.err.pts.ref', { name: String(i + 1) });
  const f = copy(fam);
  renumberPoints(f, new Map([[i + 1, j + 1], [j + 1, i + 1]]));
  [f.points[i], f.points[j]] = [f.points[j], f.points[i]];
  return checked(f);
}

// ======================================================================================================== hotspots
function freeHotId(fam) { const have = new Set([...fam.solids.map((s) => s.id), ...(fam.booleans || []).map((b) => b.id), ...(fam.parts || []).map((p) => p.id), ...(fam.hotspots || []).map((h) => h.id)]); for (let i = 1; ; i++) if (!have.has('h' + i)) return 'h' + i; }
/** A hotspot: a point (or an edge, from `at` to `to`) in the family's axes that drags the number parameter `drives` along `axis`. */
export function addHotspot(fam, { kind = 'point', axis = 'x', drives = '', at = null, to = null, name = '' } = {}) {
  if ((fam.hotspots || []).length >= LIMITS.hotspots) return err('fam.err.toomany', { what: 'hotspots', n: LIMITS.hotspots });
  const dragable = (p) => !isDriven(p) && !isWordKind(p.kind) && p.kind !== 'yesno' && !p.instance;
  const cand = fam.params.find((p) => p.key === drives && dragable(p)) || fam.params.find(dragable);
  if (!cand) return err('fam.err.hotspot', { id: '' });
  const has = (k) => fam.params.some((p) => p.key === k && !isWordKind(p.kind));
  const W = has('Width') ? 'Width' : '300', D = has('Depth') ? 'Depth' : '300', H = has('Height') ? 'Height' : '300';
  const centred = fam.host !== 'wall';
  const dflt = axis === 'x' ? [centred ? `(${W} / 2)` : W, `(${D} / 2)`, `(${H} / 2)`] : axis === 'y' ? ['0', D, `(${H} / 2)`] : ['0', `(${D} / 2)`, H];
  const f = copy(fam), id = freeHotId(f);
  const h = { id, kind: kind === 'edge' ? 'edge' : 'point', axis: ['x', 'y', 'z'].includes(axis) ? axis : 'x', drives: cand.key, at: (at || dflt).map(String) };
  if (name) h.name = String(name).slice(0, 60);
  if (h.kind === 'edge') h.to = (to || [h.at[0], axis === 'y' ? '0' : h.at[1], axis === 'z' ? '0' : h.at[2]]).map(String);
  (f.hotspots ||= []).push(h);
  return { ...checked(f), id };
}
export function removeHotspot(fam, id) {
  if (!(fam.hotspots || []).some((h) => h.id === id)) return err('fam.err.hotspot', { id });
  const f = copy(fam);
  f.hotspots = f.hotspots.filter((h) => h.id !== id);
  if (!f.hotspots.length) delete f.hotspots;
  return checked(f);
}
export function setHotspot(fam, id, patch = {}) {
  const f = copy(fam), h = (f.hotspots || []).find((x) => x.id === id);
  if (!h) return err('fam.err.hotspot', { id });
  if (patch.name !== undefined) { const n = String(patch.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (n) h.name = n; else delete h.name; }
  if (patch.kind !== undefined) { h.kind = patch.kind === 'edge' ? 'edge' : 'point'; if (h.kind === 'point') delete h.to; else h.to ||= [...h.at]; }
  if (patch.axis !== undefined && ['x', 'y', 'z'].includes(patch.axis)) h.axis = patch.axis;
  if (patch.drives !== undefined) h.drives = String(patch.drives);
  for (const k of ['at', 'to']) if (patch[k] !== undefined) {
    if (k === 'to' && h.kind !== 'edge') continue;
    const out = [];
    for (let i = 0; i < 3; i++) {
      const v = patch[k][i], src = typeof v === 'number' ? formatNumber(v) : String(v ?? '').trim();
      if (!src) return err('fam.err.field', { id, field: k });
      const ps = parse(src, names(f), lookupSyntax(f)), why = ps.ok ? lookupProblem(f, ps.ast) : ps.error;
      if (why) return err('fam.err.unknown', { where: 'hotspot ' + id + ' ' + k, why });
      out.push(src);
    }
    h[k] = out;
  }
  return checked(f);
}
/**
 * Drag a hotspot to `to` ([x, y, z] in the family's axes): the number parameter it drives is solved so that the hotspot's position along its axis
 * is where it was dragged, through any formulas between them → { ok, values } (the size's values with that one changed, for the caller to place as
 * a size), or the error (a length that would not be positive, no value that gets there).
 */
export function dragHotspot(fam, values, id, to, ctx = {}) {
  const h = (fam.hotspots || []).find((x) => x.id === id);
  if (!h) return err('fam.err.hotspot', { id });
  const v = { ...sizeValues(fam, values) }, axis = 'xyz'.indexOf(h.axis), key = h.drives, p = fam.params.find((x) => x.key === key);
  if (!p) return err('fam.err.hotspot', { id });
  const src = h.at[axis], want = to[axis];
  if (!Number.isFinite(want)) return err('fam.err.handle');
  const g = (x) => fieldValue(fam, { ...v, [key]: x }, ctx, src);
  let x = solve1(g, v[key], want);
  if (x === null) return err('fam.err.handle');
  if (p.kind === 'integer') x = Math.round(x);
  if (p.kind === 'pen') x = Math.min(16, Math.max(1, Math.round(x)));
  if (p.min !== undefined) x = clampInput(p, x);
  if (p.kind === 'length' && !(x > 0)) return err('fam.err.handle');
  return { ok: true, values: { ...v, [key]: round3(x) }, key };
}

// ======================================================================================================== families inside (nested)
function freePartId(fam) { const have = new Set([...fam.solids.map((s) => s.id), ...(fam.booleans || []).map((b) => b.id), ...(fam.parts || []).map((p) => p.id)]); for (let i = 1; ; i++) if (!have.has('p' + i)) return 'p' + i; }
/** A family put inside this one: at (x, y, z) in this family's axes, turned in quarter turns, with the values this one gives its parameters. */
export function addPart(fam, familyKey, { at = ['0', '0', '0'], rot = '', values = {} } = {}) {
  if ((fam.parts || []).length >= LIMITS.parts) return err('fam.err.toomany', { what: 'parts', n: LIMITS.parts });
  if (typeof familyKey !== 'string' || familyKey === fam.key) return err('fam.err.nestcycle', { name: String(familyKey ?? '') });
  const f = copy(fam), id = freePartId(f);
  const p = { id, family: familyKey, at: at.map(String) };
  if (rot !== '' && rot !== undefined) p.rot = String(rot);
  if (Object.keys(values).length) p.values = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)]));
  f.parts = [...(f.parts || []), p];
  return { ...checked(f), id };
}
export function removePart(fam, id) {
  if (!(fam.parts || []).some((p) => p.id === id)) return err('fam.err.part', { id });
  const f = copy(fam);
  f.parts = f.parts.filter((p) => p.id !== id);
  if (!f.parts.length) delete f.parts;
  if (!f.solids.length && !f.parts) return err('fam.err.nosolids');
  return checked(f);
}
/** Change a part: at [x, y, z], rot, visible ('' removes), family (another key), values { Param: number | expression | word | '' to drop }. */
export function setPart(fam, id, patch = {}) {
  const f = copy(fam), p = (f.parts || []).find((x) => x.id === id);
  if (!p) return err('fam.err.part', { id });
  const expr = (k, v, optional) => {
    const src = typeof v === 'number' ? formatNumber(v) : String(v ?? '').trim();
    if (!src) { if (optional) return null; return false; }
    const ps = parse(src, names(f), lookupSyntax(f)), why = ps.ok ? lookupProblem(f, ps.ast) : ps.error;
    if (why) return { bad: err('fam.err.unknown', { where: 'part ' + id + ' ' + k, why }) };
    return src;
  };
  if (patch.family !== undefined) { if (typeof patch.family !== 'string' || patch.family === f.key) return err('fam.err.nestcycle', { name: id }); p.family = patch.family; }
  if (patch.at !== undefined) {
    const at = [];
    for (let i = 0; i < 3; i++) { const v = expr('at ' + 'xyz'[i], patch.at[i], false); if (v === false) return err('fam.err.field', { id, field: 'at' }); if (v?.bad) return v.bad; at.push(v); }
    p.at = at;
  }
  for (const k of ['rot', 'visible']) if (patch[k] !== undefined) { const v = expr(k, patch[k], true); if (v?.bad) return v.bad; if (v === null) delete p[k]; else p[k] = v; }
  if (patch.values !== undefined) {
    for (const [name, v] of Object.entries(patch.values)) {
      const src = typeof v === 'number' ? formatNumber(v) : String(v ?? '').trim();
      if (!src) { if (p.values) delete p.values[name]; continue; }
      if (!NAME_RE.test(name)) return err('fam.err.param', { name });
      (p.values ||= {})[name] = src;
    }
    if (p.values && !Object.keys(p.values).length) delete p.values;
  }
  return checked(f);
}

// ======================================================================================================== the 2D symbol
/** A free symbol part id: "y1", "y2" … */
function freeSymId(fam) { const have = new Set((fam.symbol?.parts || []).map((p) => p.id)); for (let i = 1; ; i++) if (!have.has('y' + i)) return 'y' + i; }
/** Where a new part starts: inside the family's footprint (Width × Depth when it has them, else 300 mm). */
function symFrame(fam) {
  const has = (k) => fam.params.some((p) => p.key === k && !isWordKind(p.kind));
  const own = isPaperCategory(fam.category) ? '8' : '300';   // MW.698: a head is drawn in paper mm
  return { W: has('Width') ? 'Width' : own, D: has('Depth') ? 'Depth' : own };
}
export function addSymbolPart(fam, kind = 'rect') {
  if (!SYMBOL_KINDS.includes(kind)) return err('fam.err.sympart', { id: String(kind) });
  if ((fam.symbol?.parts || []).length >= SYMBOL_LIMITS.parts) return err('fam.err.toomany', { what: 'symbols', n: SYMBOL_LIMITS.parts });
  const f = copy(fam), id = freeSymId(f), F = symFrame(f);
  const half = `(-${F.W} / 2)`, halfp = `(${F.W} / 2)`;
  const part = kind === 'rect' ? { id, kind, x0: half, y0: '0', x1: halfp, y1: F.D, fill: 'none' }
    : kind === 'line' ? { id, kind, x0: half, y0: '0', x1: halfp, y1: F.D }
    : kind === 'circle' ? { id, kind, cx: '0', cy: `(${F.D} / 2)`, r: `(${F.D} / 4)`, fill: 'none' }
    : kind === 'arc' ? { id, kind, cx: '0', cy: '0', r: `(${F.D} / 2)`, a0: '0', a1: '90' }
    : kind === 'poly' ? { id, kind, pts: [[half, '0'], [halfp, '0'], ['0', F.D]], closed: true, fill: 'none' }
    : { id, kind, x: '0', y: `(${F.D} / 2)`, h: isPaperCategory(f.category) ? '3' : '100', text: 'Text' };
  f.symbol = { mode: f.symbol?.mode || 'symbol', parts: [...(f.symbol?.parts || []), part] };
  return { ...checked(f), id };
}
/** MW.698: a regular hexagon round the origin, `r` to its corners (paper mm on a head, family mm elsewhere). */
export function addHexagon(fam) {
  const r = addSymbolPart(fam, 'poly');
  if (!r.ok) return r;
  const k = isPaperCategory(fam.category) ? 4 : 300, h = Math.round(k * Math.sqrt(3) / 2 * 1000) / 1000;
  const set = setSymbolPart(r.fam, r.id, { pts: [[k, 0], [k / 2, h], [-k / 2, h], [-k, 0], [-k / 2, -h], [k / 2, -h]].map((p) => p.map(String)) });
  return { ...set, id: r.id };
}
export function removeSymbolPart(fam, id) {
  if (!(fam.symbol?.parts || []).some((p) => p.id === id)) return err('fam.err.sympart', { id });
  const f = copy(fam);
  f.symbol.parts = f.symbol.parts.filter((p) => p.id !== id);
  if (!f.symbol.parts.length) delete f.symbol;
  return checked(f);
}
export function duplicateSymbolPart(fam, id) {
  const p = (fam.symbol?.parts || []).find((x) => x.id === id);
  if (!p) return err('fam.err.sympart', { id });
  if (fam.symbol.parts.length >= SYMBOL_LIMITS.parts) return err('fam.err.toomany', { what: 'symbols', n: SYMBOL_LIMITS.parts });
  const f = copy(fam), nid = freeSymId(f);
  f.symbol.parts.splice(f.symbol.parts.findIndex((x) => x.id === id) + 1, 0, { ...copy(p), id: nid });
  return { ...checked(f), id: nid };
}
/** Change a part: expression fields (text or number; '' removes pen / fill / visible / zmin / zmax / rot), fill, text, closed, pts. */
export function setSymbolPart(fam, id, patch = {}) {
  const f = copy(fam), p = (f.symbol?.parts || []).find((x) => x.id === id);
  if (!p) return err('fam.err.sympart', { id });
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'fill') { const s = String(v ?? '').trim(); if (!s || s === 'none') { p.fill = 'none'; continue; } if (!SYM_FILLS.includes(s) && !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(s)) return err('fam.err.symfield', { id, field: k }); p.fill = s; continue; }
    if (k === 'text') { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, SYMBOL_LIMITS.text); if (!s.trim()) return err('fam.err.symfield', { id, field: k }); p.text = s; continue; }
    if (k === 'closed') { p.closed = !!v; continue; }
    if (k === 'detail') { if (v === 'medium' || v === 'fine') p.detail = v; else delete p.detail; continue; }
    if (k === 'pts') { p.pts = copy(v); continue; }
    const optional = ['visible', 'pen', 'zmin', 'zmax', 'rot'].includes(k);
    const src = typeof v === 'number' ? formatNumber(v) : String(v ?? '').trim();
    if (!src) { if (optional) { delete p[k]; continue; } return err('fam.err.symfield', { id, field: k }); }
    if (!optional && !(SYMBOL_FIELDS[p.kind] || []).includes(k)) return err('fam.err.symfield', { id, field: k });
    const ps = parse(src, names(f));
    if (!ps.ok) return err('fam.err.unknown', { where: 'symbol ' + id + ' ' + k, why: ps.error });
    p[k] = src;
  }
  return checked(f);
}
/** Repeat a symbol part: { count, dx, dy } or null. */
export function setSymbolArray(fam, id, spec) {
  const f = copy(fam), p = (f.symbol?.parts || []).find((x) => x.id === id);
  if (!p) return err('fam.err.sympart', { id });
  if (spec === null || spec === undefined) { delete p.array; return checked(f); }
  const a = {};
  for (const k of ['count', 'dx', 'dy']) {
    const v = spec[k], src = typeof v === 'number' ? formatNumber(v) : String(v ?? (k === 'count' ? '' : '0')).trim() || (k === 'count' ? '' : '0');
    if (!src) return err('fam.err.symfield', { id, field: 'array ' + k });
    const ps = parse(src, names(f));
    if (!ps.ok) return err('fam.err.unknown', { where: 'symbol ' + id + ' array ' + k, why: ps.error });
    a[k] = src;
  }
  p.array = a;
  return checked(f);
}
/** The symbol drawn in the plan ('symbol') or the cut of the solids ('cut'). */
export function setSymbolMode(fam, mode) {
  if (!fam.symbol) return err('fam.err.sympart', { id: '' });
  const f = copy(fam); f.symbol.mode = mode === 'cut' ? 'cut' : 'symbol';
  return checked(f);
}
/** Move a point of a poly part (symbol axes, mm). */
export function moveSymbolPoint(fam, id, i, [x, y]) {
  const f = copy(fam), p = (f.symbol?.parts || []).find((q) => q.id === id);
  if (!p || p.kind !== 'poly' || !p.pts[i]) return err('fam.err.sympart', { id });
  p.pts[i] = [formatNumber(x), formatNumber(y)];
  return checked(f);
}

/** Repeat a solid: { count, dx, dy, dz } (numbers or expressions; count a whole number of 1–200, the steps in the family's axes), or null for one solid. */
export function setSolidArray(fam, id, spec) {
  const f = copy(fam), s = f.solids.find((x) => x.id === id);
  if (!s) return err('fam.err.solid', { id });
  if (spec === null || spec === undefined) { delete s.array; return checked(f); }
  const a = {};
  for (const k of ['count', 'dx', 'dy', 'dz']) {
    const v = spec[k];
    const src = typeof v === 'number' ? formatNumber(v) : String(v ?? (k === 'count' ? '' : '0')).trim() || (k === 'count' ? '' : '0');
    if (!src) return err('fam.err.field', { id, field: 'array ' + k });
    const ps = parse(src, names(f));
    if (!ps.ok) return err('fam.err.unknown', { where: (s.name || id) + ' array ' + k, why: ps.error });
    a[k] = src;
  }
  s.array = a;
  const r = checked(f);
  if (r.ok) { const ev = evaluateFamily(r.fam, {}, { wallThickness: 140 }); if (!ev.ok && ev.error.key === 'fam.err.arraycount') return { ok: false, error: ev.error, fam: f }; }
  return r;
}

// ======================================================================================================== Booleans
/** Solids and Booleans not yet used as an operand (what a new Boolean may take), in the recipe's order. */
export function operands(fam, exceptId = null) {
  const used = new Set();
  for (const b of fam.booleans || []) if (b.id !== exceptId) { used.add(b.a); used.add(b.b); }
  const before = exceptId ? (fam.booleans || []).slice(0, (fam.booleans || []).findIndex((b) => b.id === exceptId)).map((b) => b.id) : (fam.booleans || []).map((b) => b.id);
  return [...fam.solids.map((s) => s.id), ...before].filter((x) => !used.has(x));
}
export function addBoolean(fam, { op = 'difference', a, b } = {}) {
  if ((fam.booleans || []).length >= LIMITS.booleans) return err('fam.err.toomany', { what: 'booleans', n: LIMITS.booleans });
  const free = operands(fam);
  const A = a ?? free[0], B = b ?? free.find((x) => x !== A);
  if (!A || !B || A === B || !free.includes(A) || !free.includes(B)) return err('fam.err.nooperand');
  const f = copy(fam), id = freeId(f, 'b');
  f.booleans = [...(f.booleans || []), { id, op: op === 'union' ? 'union' : 'difference', a: A, b: B }];
  return { ...checked(f), id };
}
export function removeBoolean(fam, id) {
  if (!(fam.booleans || []).some((b) => b.id === id)) return err('fam.err.boolean', { id });
  // a Boolean another one takes as its operand goes with it (the other keeps nothing to cut)
  const f = copy(fam), gone = new Set([id]);
  let more = true;
  while (more) { more = false; for (const b of f.booleans) if (!gone.has(b.id) && (gone.has(b.a) || gone.has(b.b))) { gone.add(b.id); more = true; } }
  f.booleans = f.booleans.filter((b) => !gone.has(b.id));
  return checked(f);
}
export function setBoolean(fam, id, patch = {}) {
  const f = copy(fam), b = (f.booleans || []).find((x) => x.id === id);
  if (!b) return err('fam.err.boolean', { id });
  if (patch.op) b.op = patch.op === 'union' ? 'union' : 'difference';
  const free = new Set([...operands(fam, id)]);
  for (const k of ['a', 'b']) if (patch[k] !== undefined) { if (!free.has(patch[k]) && patch[k] !== b[k]) return err('fam.err.boolean', { id }); b[k] = patch[k]; }
  if (b.a === b.b) return err('fam.err.boolean', { id });
  return checked(f);
}

// ======================================================================================================== connectors
const freeConnectorId = (fam) => { const have = new Set((fam.connectors || []).map((c) => c.id)); for (let i = 1; ; i++) if (!have.has('c' + i)) return 'c' + i; };
/** A new connector at the family's origin, pointing down (a drain) for a pipe, up for a duct. */
export function addConnector(fam, { domain = 'pipe', system = '' } = {}) {
  if (fam.host === 'wall') return err('fam.err.connhosted');
  if (!CONNECTOR_DOMAINS.includes(domain)) return err('fam.err.connector', { id: String(domain) });
  if ((fam.connectors || []).length >= LIMITS.connectors) return err('fam.err.toomany', { what: 'connectors', n: LIMITS.connectors });
  const f = copy(fam), id = freeConnectorId(f);
  const c = domain === 'pipe' ? { id, domain, system: system || 'cw', x: '0', y: '0', z: '0', dir: '-z', size: '20', flow: 'in' }
    : { id, domain, system: system || 'supply', x: '0', y: '0', z: '0', dir: '+z', size: '150', flow: 'in' };
  f.connectors = [...(f.connectors || []), c];
  return { ...checked(f), id };
}
export function setFixture(fam, kind) {
  const f = copy(fam);
  if (kind) f.fixture = kind; else delete f.fixture;
  return checked(f);
}
export function removeConnector(fam, id) {
  if (!(fam.connectors || []).some((c) => c.id === id)) return err('fam.err.connector', { id });
  const f = copy(fam);
  f.connectors = f.connectors.filter((c) => c.id !== id);
  if (!f.connectors.length) delete f.connectors;
  return checked(f);
}
/** Change a connector: name, domain, system, dir, flow, and x, y, z, size (numbers or expressions of the parameters). */
export function setConnector(fam, id, patch = {}) {
  const f = copy(fam), c = (f.connectors || []).find((x) => x.id === id);
  if (!c) return err('fam.err.connector', { id });
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'name') { const n = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (n) c.name = n; else delete c.name; continue; }
    if (k === 'domain') { if (!CONNECTOR_DOMAINS.includes(v)) return err('fam.err.connfield', { id, field: k }); c.domain = v; if (v !== 'pipe') delete c.mat; continue; }
    if (k === 'mat') { const m = String(v ?? '').trim(); if (m && /^[a-z0-9:_-]{1,64}$/i.test(m) && c.domain === 'pipe') c.mat = m; else delete c.mat; continue; }   // FX.1078: the pipe material a run started here takes (optional)
    if (k === 'dir') { if (!CONNECTOR_DIRS[v]) return err('fam.err.connfield', { id, field: k }); c.dir = v; continue; }
    if (k === 'flow') { c.flow = v === 'out' ? 'out' : 'in'; continue; }
    if (k === 'system') { c.system = String(v ?? ''); continue; }
    if (!CONNECTOR_FIELDS.includes(k)) continue;
    if (typeof v === 'number') { if (!Number.isFinite(v)) return err('fam.err.connfield', { id, field: k }); c[k] = formatNumber(v); continue; }
    const src = String(v ?? '').trim();
    if (!src) return err('fam.err.connfield', { id, field: k });
    const ps = parse(src, names(f));
    if (!ps.ok) return err('fam.err.unknown', { where: (c.name || id) + ' ' + k, why: ps.error });
    c[k] = src;
  }
  return checked(f);
}

// ======================================================================================================== profiles and paths
/** The points the sketch edits: a profile's [u, v, bulge?] (extrude / revolve) or a path's [x, y, z] (sweep, x and y drawn).
 *  A loft has several lists (MW.1735): `part` is a section's number from 0, or 'guide'. */
/** MW.1802: a profile sweep has two lists as well: its open line, and its path (`part` 'guide'). */
const isPath = (s, part) => (s.op === 'sweep' && (!s.thin || part === 'guide')) || (s.op === 'loft' && part === 'guide');
export const pointsOf = (s, part) => (isPath(s, part) ? s.path : s.op === 'loft' ? s.sections[part || 0]?.profile : s.profile) || [];
const setPoints = (s, part, pts) => { if (isPath(s, part)) s.path = pts; else if (s.op === 'loft') s.sections[part || 0].profile = pts; else s.profile = pts; };
// ======================================================================================================== sections (MW.1735)
function editSections(fam, id, fn) {
  const f = copy(fam), s = f.solids.find((x) => x.id === id);
  if (!s || s.op !== 'loft') return err('fam.err.solid', { id });
  const r = fn(s.sections, s);
  return r && r.error ? r : { ...checked(f), sec: r };
}
/** A copy of section k, put half way to the next one (the last: half way to the one before). Returns its number as `sec`. */
export function addSection(fam, id, k) {
  return editSections(fam, id, (list, s) => {
    if (list.length >= MAX_SECTIONS) return err('fam.err.loft.count', { name: s.name || id });
    const i = k < list.length - 1 ? k : list.length - 2, a = literal(list[i].at), b = literal(list[i + 1].at);
    const at = a !== null && b !== null ? formatNumber(Math.round((a + b) / 2 * 1e6) / 1e6) : `((${list[i].at}) + (${list[i + 1].at})) / 2`;
    const from = list[Math.min(k, list.length - 1)];
    list.splice(i + 1, 0, { at, profile: copy(from.profile) });
    return i + 1;
  });
}
export function removeSection(fam, id, k) {
  return editSections(fam, id, (list, s) => {
    if (list.length <= MIN_SECTIONS || !list[k]) return err('fam.err.loft.count', { name: s.name || id });
    list.splice(k, 1);
    return Math.min(k, list.length - 1);
  });
}
export function setSectionAt(fam, id, k, src) {
  const text = String(src ?? '').trim(), p = parse(text, names(fam));
  if (!p.ok) return err('fam.err.unknown', { where: id + ' at', why: p.error });
  return editSections(fam, id, (list) => { if (!list[k]) return err('fam.err.solid', { id }); list[k].at = text; return k; });
}
export const snap = (v, step) => (step > 0 ? Math.round(v / step) * step : v);
/** Quarter arcs: bulge = tan(90° / 4). */
export const QUARTER = Math.tan(Math.PI / 8);
export function cycleArc(b) { const x = Number(b) || 0; return x === 0 ? round12(QUARTER) : x > 0 ? round12(-QUARTER) : 0; }
const round12 = (x) => Math.round(x * 1e12) / 1e12;

function editPoints(fam, id, fn, part) {
  const f = copy(fam), s = f.solids.find((x) => x.id === id);
  if (!s || s.op === 'box') return err('fam.err.solid', { id });
  const pts = pointsOf(s, part);
  const r = fn(pts, s);
  if (r) return r;
  setPoints(s, part, pts);
  return checked(f);
}
/** A point moved to (u, v) (a path point keeps its z). A point bound to parameters is refused (change it in the table). */
export function movePoint(fam, id, i, [u, v], part) {
  return editPoints(fam, id, (pts) => {
    const p = pts[i];
    if (!p) return err('fam.err.points', { id });
    if (literal(p[0]) === null || literal(p[1]) === null) return err('fam.err.bound');
    p[0] = formatNumber(u); p[1] = formatNumber(v);
    return null;
  }, part);
}
/** A point put after point i (−1 = first). */
export function insertPoint(fam, id, i, [u, v], part) {
  return editPoints(fam, id, (pts, s) => {
    const max = s.op !== 'loft' ? LIMITS.points : part === 'guide' ? MAX_PATH : MAX_OUTLINE;
    if (pts.length >= max) return err('fam.err.toomany', { what: 'points', n: max });
    const p = isPath(s, part) ? [formatNumber(u), formatNumber(v), pts[Math.max(0, i)]?.[2] ?? '0'] : [formatNumber(u), formatNumber(v)];
    if (s.cons) s.cons = remapInsert(s.cons, i, pts.length, !!s.thin);
    pts.splice(i + 1, 0, p);
    return null;
  }, part);
}
export function removePoint(fam, id, i, part) {
  let gone = [];
  const r = editPoints(fam, id, (pts, s) => {
    if (!pts[i]) return err('fam.err.points', { id });
    if (pts.length <= (isPath(s, part) || s.thin ? 2 : 3)) return err('fam.err.points', { id });
    if (s.cons) { const x = remapRemove(s.cons, i, pts.length, !!s.thin); gone = x.gone; if (x.cons.length) s.cons = x.cons; else delete s.cons; }
    pts.splice(i, 1);
    return null;
  }, part);
  if (r.ok && gone.length) r.gone = gone;   // MW.1536: the editor says which relations went with the point
  return r;
}
/** The segment from point i to the next one: straight (0) or an arc (bulge = tan(angle / 4); + bulges to the left). */
export function setBulge(fam, id, i, b) {
  return editPoints(fam, id, (pts, s) => {
    if ((s.op === 'sweep' && !s.thin) || s.op === 'loft' || !pts[i]) return err('fam.err.points', { id });
    const x = round12(Number(b) || 0);
    if (Math.abs(x) > 10) return err('fam.err.points', { id });
    // MW.1536: an edge that turns into an arc (or back) loses the relations only the other shape can have
    if (s.cons && !!x !== !!pts[i][2]) s.cons = s.cons.filter((c) => !(c.r.includes('s' + i) && (x ? ['dist', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'angle', 'align'] : ['radius', 'tangent']).includes(c.t)));
    if (x) pts[i][2] = x; else pts[i].length = 2;
    return null;
  });
}

// ======================================================================================================== handles
/** The family's visible solids' bounds (x0, y0, z0, x1, y1, z1), or null. */
export function boundsOf(ev) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const s of ev.solids.values()) {
    if (!s.visible) continue;
    const z = solidZ(s), p = planBounds(s);
    if (!p) continue;
    b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[3] = Math.max(b[3], p[2]); b[4] = Math.max(b[4], p[3]);
    b[2] = Math.min(b[2], z[0]); b[5] = Math.max(b[5], z[1]);
  }
  return Number.isFinite(b[0]) ? b : null;
}
/** A solid's height range (z0, z1). */
function solidZ(s) {
  if (s.op === 'mesh') { const zs = s.mesh.points.map((p) => p[2]); return zs.length ? [Math.min(...zs), Math.max(...zs)] : [0, 0]; }   // MW.1657
  if (s.op === 'box') return [s.box[2], s.box[5]];
  if (s.op === 'sweep') { const zs = s.path.map((p) => p[2]); return [Math.min(...zs) - s.radius, Math.max(...zs) + s.radius]; }
  const vs = s.profile.map((p) => (s.plane === 'xy' ? s.at : p[1]));
  if (s.op === 'extrude' && s.plane === 'xy') return [s.at, s.at + s.depth];
  if (s.op === 'revolve' && s.plane === 'xy') { const r = Math.max(...s.profile.map((p) => Math.hypot(p[0], p[1]))); return [s.at - r, s.at + r]; }
  return [Math.min(...vs), Math.max(...vs)];
}
const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Handles for the size: one per input length parameter that pushes a face of the family out, at the middle of that face
 *  (Width → +x, Depth → +y, Height → +z for a table; a door's Width at its right jamb, Height at its head). */
export function sizeHandles(fam, values, ctx = {}) {
  const ev = evaluateFamily(fam, values, ctx);
  if (!ev.ok) return [];
  const B = boundsOf(ev);
  if (!B) return [];
  const out = [], taken = new Set();
  const lens = inputParams(fam).filter((p) => p.kind === 'length');
  // the parameter that moves each face the most (a 10 mm nudge), named ones first
  const order = [...lens].sort((a, b) => rank(a.key) - rank(b.key));
  for (const p of order) {
    const v = sizeValues(fam, values), e2 = evaluateFamily(fam, { ...v, [p.key]: v[p.key] + 10 }, ctx);
    if (!e2.ok) continue;
    const B2 = boundsOf(e2);
    if (!B2) continue;
    let best = -1, bd = 0.5;
    for (let a = 0; a < 3; a++) { const d = B2[a + 3] - B[a + 3]; if (d > bd && !taken.has(a)) { bd = d; best = a; } }
    if (best < 0) continue;
    taken.add(best);
    const c = [(B[0] + B[3]) / 2, (B[1] + B[4]) / 2, (B[2] + B[5]) / 2];
    c[best] = B[best + 3];
    out.push({ p: c, axis: AX[best], label: p.label || p.key, target: { kind: 'size', key: p.key, axis: best } });
    if (taken.size === 3) break;
  }
  return out;
}
const rank = (k) => ({ Width: 0, Depth: 1, Height: 2 }[k] ?? 3);

/** Handles for one solid: a box's six faces; an extrusion's far end (its depth) and its start (at). */
export function solidHandles(fam, values, id, ctx = {}) {
  const ev = evaluateFamily(fam, values, ctx);
  if (!ev.ok) return [];
  const s = ev.solids.get(id) || ev.voids.get(id), raw = fam.solids.find((x) => x.id === id);
  if (!s || !raw || !s.visible) return [];
  const out = [];
  if (s.op === 'box') {
    const b = s.box, c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    for (let a = 0; a < 3; a++) for (const hi of [0, 1]) {
      const p = c.slice(); p[a] = b[a + hi * 3];
      // the field that holds this face: x0 / x1 are sorted by the evaluator, so find the one whose value is here
      const k0 = 'xyz'[a] + '0', k1 = 'xyz'[a] + '1';
      const v0 = fieldValue(fam, values, ctx, raw[k0]);
      const field = Math.abs(v0 - b[a + hi * 3]) < 1e-6 ? k0 : k1;
      out.push({ p, axis: AX[a].map((x) => (hi ? x : -x)), label: (raw.name || id) + ' ' + field, target: { kind: 'field', id, field, axis: a } });
    }
  } else if (s.op === 'extrude') {
    const n = s.plane === 'xy' ? 2 : s.plane === 'xz' ? 1 : 0;
    const pb = planBounds(s), z = solidZ(s);
    const c = [(pb[0] + pb[2]) / 2, (pb[1] + pb[3]) / 2, (z[0] + z[1]) / 2];
    const end = c.slice(); end[n] = s.at + s.depth;
    const start = c.slice(); start[n] = s.at;
    out.push({ p: end, axis: AX[n], label: (raw.name || id) + ' depth', target: { kind: 'field', id, field: 'depth', axis: n, base: s.at } });
    out.push({ p: start, axis: AX[n].map((x) => -x), label: (raw.name || id) + ' at', target: { kind: 'field', id, field: 'at', axis: n } });
  }
  return out;
}
/** A field's value for these values (NaN when it does not evaluate). */
function fieldValue(fam, values, ctx, src) {
  if (fam.script) {   // MW.968: a script's handle places are expressions of its inputs, so a drag needs no run
    const q = parse(String(src ?? ''));
    try { return q.ok ? evaluate(q.ast, { ...sizeValues(fam, {}), ...values }) : NaN; } catch (e) { return NaN; }
  }
  const ev = evaluateFamily(fam, values, ctx);
  if (!ev.ok) return NaN;
  const p = parse(String(src ?? ''), null, { lookup: true });
  if (!p.ok) return NaN;
  try { return evaluate(p.ast, { ...ev.values, ...Object.fromEntries((ev.planes || []).map((q) => [q.name, q.at])) }, lookupReader(fam, ev.texts)); } catch (e) { return NaN; }
}
/** The input parameters a field depends on, through the formulas of driven ones. */
export function inputsOf(fam, src) {
  const p = parse(String(src ?? ''), null, { lookup: true });
  if (!p.ok) return [];
  const inputs = new Set(inputParams(fam).map((q) => q.key)), out = new Set(), seen = new Set();
  const walk = (nm) => {
    if (seen.has(nm)) return; seen.add(nm);
    if (inputs.has(nm)) { out.add(nm); return; }
    const q = fam.params.find((x) => x.key === nm);
    const from = q ? q.formula : (fam.planes || []).find((x) => x.name === nm)?.offset;   // a plane hands on what its offset depends on
    if (from) { const r = parse(from, null, { lookup: true }); if (r.ok) r.uses.forEach(walk); }
  };
  p.uses.forEach(walk);
  return [...out];
}
/** Solve g(x) = target for x near x0 (secant, then a bracket and bisection). */
export function solve1(g, x0, target) {
  const f = (x) => { const y = g(x); return Number.isFinite(y) ? y - target : NaN; };
  let a = x0, fa = f(a);
  if (Number.isFinite(fa) && Math.abs(fa) < 1e-7) return a;
  let b = x0 + Math.max(1, Math.abs(x0) * 0.01), fb = f(b);
  for (let k = 0; k < 40 && Number.isFinite(fa) && Number.isFinite(fb) && fb !== fa; k++) {
    const c = b - fb * (b - a) / (fb - fa), fc = f(c);
    if (Number.isFinite(fc) && Math.abs(fc) < 1e-7) return c;
    a = b; fa = fb; b = c; fb = fc;
  }
  const g0 = f(x0);
  for (let step = 1; step < 1e7; step *= 2) for (const s of [x0 + step, x0 - step]) {
    const gs = f(s);
    if (Number.isFinite(g0) && Number.isFinite(gs) && Math.sign(gs) !== Math.sign(g0)) {
      let lo = x0, hi = s, glo = g0;
      for (let k = 0; k < 200; k++) {
        const mid = (lo + hi) / 2, gm = f(mid);
        if (!Number.isFinite(gm)) break;
        if (Math.abs(gm) < 1e-7 || Math.abs(hi - lo) < 1e-9) return mid;
        if (Math.sign(gm) === Math.sign(glo)) { lo = mid; glo = gm; } else hi = mid;
      }
    }
  }
  return null;
}
/** Drag a handle so its face lands at `to` (mm along the handle's axis line: the coordinate on that axis). */
/** The hotspots as handles for the preview: [{ p, axis (a unit vector), label, target: { kind: 'hotspot', id } }]. */
export function hotspotHandles(fam, values, ctx = {}) {
  const ev = evaluateFamily(fam, values, ctx);
  if (!ev.ok) return [];
  return (ev.hotspots || []).map((h) => {
    const p = h.kind === 'edge' && h.q ? h.p.map((x, i) => (x + h.q[i]) / 2) : h.p;   // an edge's handle sits at its middle
    return { p, axis: AX['xyz'.indexOf(h.axis)], label: h.name || h.id, target: { kind: 'hotspot', id: h.id } };
  });
}
export function dragHandle(fam, values, h, to, ctx = {}) {
  const v = sizeValues(fam, values), T = h.target;
  if (T.kind === 'hotspot') {   // `to` is where along the hotspot's own axis it was dragged
    const hs = (fam.hotspots || []).find((x) => x.id === T.id);
    if (!hs) return err('fam.err.hotspot', { id: T.id });
    const vec = [0, 0, 0];
    vec['xyz'.indexOf(hs.axis)] = to;
    const r = dragHotspot(fam, values, T.id, vec, ctx);
    return r.ok ? { ok: true, fam, values: { ...fullValues(fam, values), ...r.values } } : r;
  }
  // the parameter named for the handle's axis (Width for x, Depth for y, Height for z) when the field uses it, else the first
  const pick = (cands) => cands.find((k) => rank(k) === T.axis) || [...cands].sort((a, b) => rank(a) - rank(b))[0];
  if (T.kind === 'size') {
    const g = (x) => { const e = evaluateFamily(fam, { ...v, [T.key]: x }, ctx); const B = e.ok ? boundsOf(e) : null; return B ? B[T.axis + 3] : NaN; };
    const x = solve1(g, v[T.key], to);
    if (x === null || !(x > 0)) return err('fam.err.handle');
    return { ok: true, fam, values: { ...v, [T.key]: round3(x) } };
  }
  const raw = fam.solids.find((s) => s.id === T.id);
  if (!raw) return err('fam.err.solid', { id: T.id });
  const want = T.field === 'depth' ? to - (T.base ?? 0) : to;
  const src = raw[T.field];
  if (literal(src) !== null) {
    const r = setSolid(fam, T.id, { [T.field]: round3(want) });
    return r.ok ? { ok: true, fam: r.fam, values: v } : r;
  }
  const ins = inputsOf(fam, src);
  // a face on a plane that is at a typed number: the plane itself moves
  const plane = (fam.planes || []).find((q) => q.name === String(src).trim());
  if (plane && literal(plane.offset) !== null) {
    const r = setPlane(fam, plane.name, { offset: formatNumber(round3(want)) });
    return r.ok ? { ok: true, fam: r.fam, values: v } : r;
  }
  if (!ins.length) return err('fam.err.handle');
  const key = pick(ins);
  const g = (x) => fieldValue(fam, { ...v, [key]: x }, ctx, src);
  const x = solve1(g, v[key], want);
  if (x === null) return err('fam.err.handle');
  const p = inputParams(fam).find((q) => q.key === key);
  if (p.kind === 'length' && !(x > 0)) return err('fam.err.handle');
  return { ok: true, fam, values: { ...v, [key]: round3(x) } };
}
const round3 = (x) => Math.round(x * 1000) / 1000;

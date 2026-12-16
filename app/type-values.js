/* SPDX-License-Identifier: Apache-2.0 */
/**
 * type-values.js: values a library type works out for each of its elements (MW.809): a door, window or wall type keeps named
 * formulas ("clear area = width * height"); every door, window or wall of that type shows its own result, read by name by a
 * schedule column and by a tag formula. No DOM: Node runs it (tools/bimcraft-test/type-values-test.mjs).
 * The formula language is the schedule's (tables/formula.js; never eval); this file only keeps the text and hands it over.
 *
 * In the file: property set CadCraft_TypeValues on IfcProject { Values: JSON { format, version, types: [{ kind, key, values }] } }.
 *   kind: door | window | wall. key: the family of a door or window (the starter kind when it is no other family), the type key of a wall.
 *   values: [{ name, expr, unit }]  (unit = what a plain number means beside a length, as a schedule formula column keeps it)
 *
 *   cleanTypeValues(raw) → Map 'kind:key' → [value…]   (untrusted input; never throws)
 *   listTypeValues(map) → [{ kind, key, values }]
 *   readTypeValues(w) → Map · writeTypeValues(w, map) (inside an op) · saveTypeValues(kind, key, values) → op (one undo step)
 *   withValue(kind, values, value) → { values } | { error }      add or change one (by name)
 *   withoutValue(kind, values, name) → { values } | { error }
 *   workOut(kind, values, dims, { fmt, words }) → [{ name, expr, unit, kind, type, n, text, bad }]   dims in mm
 *   typeValueTypes(map) → Map lower-case name → the formula engine's type, for names that mean one thing everywhere
 *   typeValueReader(w) → (id, name) → { … as schedule-layouts propReader, type 'TYPEVALUE', calc } | null
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { withFormulas, FORMULA_LIMITS } from './tables/formula.js';

export const TYPE_VALUES_PSET = 'CadCraft_TypeValues', TYPE_VALUES_FORMAT = 'cadcraft-typevalues';
export const MAX_VALUES = 8, MAX_VALUE_TYPES = 500;
export const VALUE_FIELDS = Object.freeze({ door: ['width', 'height', 'sill'], window: ['width', 'height', 'sill'], wall: ['length', 'height', 'thickness'] });
// names the formula language or the schedules already use: a value called one of these would be read as something else
const RESERVED = new Set(['width', 'height', 'sill', 'length', 'thickness', 'type', 'mark', 'level', 'wall', 'count', 'tag', 'mm', 'cm', 'm', 'inch', 'ft', 'true', 'false', 'loadbearing']);
const UNITS = ['mm', 'cm', 'm', 'in', 'ft'];
const tidy = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const sameValueName = (a, b) => tidy(a, 200).toLowerCase() === tidy(b, 200).toLowerCase();
export const typeValueId = (kind, key) => kind + ':' + key;

/** null when the name can be used, else { code }. */
export function valueNameProblem(name) {
  const n = tidy(name, 200);
  if (!n) return { code: 'noname' };
  if (n.length > FORMULA_LIMITS.label || /[[\]."{}]/.test(n)) return { code: 'badname' };
  if (RESERVED.has(n.toLowerCase().replace(/[\s_-]+/g, ''))) return { code: 'reserved', name: n };
  return null;
}
function cleanValues(raw) {
  const out = [];
  for (const v of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_VALUES) break;
    const name = tidy(v?.name, 200), expr = tidy(v?.expr, FORMULA_LIMITS.expr + 1);
    if (valueNameProblem(name) || !expr || expr.length > FORMULA_LIMITS.expr || out.some((x) => sameValueName(x.name, name))) continue;
    out.push({ name, expr, unit: UNITS.includes(v?.unit) ? v.unit : 'm' });
  }
  return out;
}
export function cleanTypeValues(raw) {
  let j = raw;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { j = null; } }
  const list = Array.isArray(j) ? j : Array.isArray(j?.types) ? j.types : [];
  const map = new Map();
  for (const t of list) {
    if (map.size >= MAX_VALUE_TYPES) break;
    const kind = t?.kind, key = tidy(t?.key, 120);
    if (!Object.hasOwn(VALUE_FIELDS, kind) || !key) continue;
    const values = cleanValues(t.values);
    if (values.length) map.set(typeValueId(kind, key), values);
  }
  return map;
}
export const listTypeValues = (map) => [...map].map(([id, values]) => ({ kind: id.slice(0, id.indexOf(':')), key: id.slice(id.indexOf(':') + 1), values: values.map((v) => ({ ...v })) }));

const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export function readTypeValues(w) {
  try {
    const pj = w ? project(w) : undefined, ps = pj === undefined ? null : w.readPset(pj, TYPE_VALUES_PSET);
    return cleanTypeValues(ps && typeof ps.Values === 'string' ? ps.Values : null);
  } catch (e) { return new Map(); }
}
export function writeTypeValues(w, map) {
  const pj = project(w);
  w.upsertPset(pj, TYPE_VALUES_PSET, [['Values', 'IFCTEXT', JSON.stringify({ format: TYPE_VALUES_FORMAT, version: 1, types: listTypeValues(map) })]]);
  return pj;
}
export function saveTypeValues(kind, key, values) {
  return op((w) => {
    const map = readTypeValues(w), clean = cleanValues(values);
    if (clean.length) map.set(typeValueId(kind, key), clean); else map.delete(typeValueId(kind, key));
    const pj = writeTypeValues(w, map);
    return { id: pj, ids: [] };
  });
}

// ---------------------------------------------------------------------------------------------- working out
const SAMPLE = { door: { width: 900, height: 2100, sill: 0 }, window: { width: 1200, height: 1200, sill: 900 }, wall: { length: 4000, height: 2700, thickness: 200 } };
const tableOf = (kind, dims) => {
  const names = VALUE_FIELDS[kind], nums = names.map((n) => (Number.isFinite(dims?.[n]) ? dims[n] : null));
  return { title: '', head: [...names], cols: names.map((id) => ({ id, kind: 'length' })), ids: [[0]], rows: [nums.map((v) => (v === null ? '' : String(v)))], vals: [nums], total: null };
};
/** Every value of a type for one element's sizes (mm). `errors` of the formulas themselves are on the entry as `error`. */
export function workOut(kind, values, dims, { fmt = {}, words = {} } = {}) {
  if (!Object.hasOwn(VALUE_FIELDS, kind) || !values?.length) return [];
  const table = tableOf(kind, dims), n0 = table.cols.length;
  const r = withFormulas(table, values.map((v, i) => ({ id: 'v' + i, label: v.name, expr: v.expr, unit: v.unit })), { fmt, words });
  return values.map((v, i) => {
    const col = r.table.cols[n0 + i], err = r.errors.find((e) => e.label === v.name);
    const n = r.table.vals[0][n0 + i];
    return { name: v.name, expr: v.expr, unit: v.unit, kind: col.kind, type: col.type || null, n: typeof n === 'number' ? n : null, text: String(r.table.rows[0][n0 + i] ?? ''), bad: !!col.bad, ...(err ? { error: err.error } : {}) };
  });
}
/** The first formula of the list that cannot be used, with the reason in the formula engine's error shape, or null. */
function firstProblem(kind, values) {
  const r = workOut(kind, values, SAMPLE[kind]).find((x) => x.error);
  return r ? { ...r.error, label: r.name } : null;
}
/** null when every formula of the list can be used on an element of this kind (the pack check). */
export const valuesProblem = (kind, values) => firstProblem(kind, values);
export function withValue(kind, values, value) {
  const name = tidy(value?.name, 200), expr = tidy(value?.expr, FORMULA_LIMITS.expr + 1);
  const bad = valueNameProblem(name);
  if (bad) return { error: { ...bad, label: name } };
  if (!expr) return { error: { code: 'empty', label: name } };
  if (expr.length > FORMULA_LIMITS.expr) return { error: { code: 'long', label: name } };
  const list = (values || []).map((v) => ({ ...v })), at = list.findIndex((v) => sameValueName(v.name, name));
  if (at < 0 && list.length >= MAX_VALUES) return { error: { code: 'manyv', max: MAX_VALUES, label: name } };
  const next = { name, expr, unit: at >= 0 ? list[at].unit : UNITS.includes(value.unit) ? value.unit : 'm' };
  if (at >= 0) list[at] = next; else list.push(next);
  const problem = firstProblem(kind, list);
  return problem ? { error: problem } : { values: list };
}
export function withoutValue(kind, values, name) {
  const list = (values || []).filter((v) => !sameValueName(v.name, name));
  const problem = firstProblem(kind, list);
  return problem ? { error: { code: 'used', name: problem.label, label: name } } : { values: list };
}
export function typeValueTypes(map) {
  const out = new Map(), mixed = new Set();
  for (const [id, values] of map) {
    const kind = id.slice(0, id.indexOf(':'));
    for (const r of workOut(kind, values, SAMPLE[kind])) {
      if (r.bad || !r.type || r.type.k !== 'num') continue;
      const key = r.name.toLowerCase(), had = out.get(key);
      if (had && had.p !== r.type.p) mixed.add(key); else out.set(key, r.type);
    }
  }
  for (const key of mixed) out.delete(key);
  return out;
}

/** (id, name) → the value of this name that the element's type keeps, worked out for this element; null when there is none. */
export function typeValueReader(w, { words = {} } = {}) {
  const map = readTypeValues(w);
  if (!map.size) return () => null;
  let elements = null;
  const load = () => {
    elements = new Map();
    const walls = readWalls(w);
    for (const x of walls) elements.set(x.id, { kind: 'wall', key: x.typeKey, dims: { length: x.len, height: x.height, thickness: x.t } });
    for (const o of readOpenings(w, null, walls)) elements.set(o.id, { kind: o.kind, key: o.family || o.typeKey, dims: { width: o.width, height: o.height, sill: o.sill } });
  };
  const cache = new Map();
  return (id, name) => {
    if (!elements) load();
    const e = elements.get(id);
    if (!e) return null;
    const values = map.get(typeValueId(e.kind, e.key));
    if (!values || !values.some((v) => sameValueName(v.name, name))) return null;
    if (!cache.has(id)) cache.set(id, workOut(e.kind, values, e.dims, { words }));
    const c = cache.get(id).find((x) => sameValueName(x.name, name));
    const value = c.n !== null ? c.n : c.text;
    return { value, type: 'TYPEVALUE', from: c.name, set: '', name: c.name, own: false, calc: c };
  };
}

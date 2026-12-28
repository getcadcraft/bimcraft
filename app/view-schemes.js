/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-schemes.js — schemes that group and sort the Project browser's views by the properties you choose, saved by name (MW.299).
 * No DOM: tools/bimcraft-test/view-schemes-test.mjs runs it in Node.
 *
 * A scheme is { id, name, groupBy: [prop, prop?, prop?], sort: { by: 'name'|'number'|'scale'|'level', dir: 'asc'|'desc' },
 * filter: 'all' | 'on-sheet' | 'not-on-sheet' | { prop, equals } }. Properties of a view: kind, level, scale, discipline, stage,
 * sheet (the sheet it is on), tag (free text). A sheet has discipline, tag, stage and prefix (its number up to the first
 * separator); a property a record lacks is skipped for it.
 *
 * Kept on the project in the property set CadCraft_ViewSchemes: one IfcText per scheme ("scheme-<n>", JSON), one "props" row
 * ({ "<view key>": { discipline, tag, stage } }; sheets use the key "sheet:<id>") and one "offer" row ('done' once the two ready
 * made schemes were added or declined). Other programs and older BimCraft ignore the set; a project with none opens with no
 * schemes and the offer.
 *
 *   readSchemes(w) → { schemes, props, offered }      cleanScheme(raw) · cleanSchemes(raw) · cleanProps(raw) · readyMade()
 *   saveScheme(s) · deleteScheme(id) · setViewProps(keys, { discipline?, tag?, stage? }) · addReadyMade() · declineReadyMade()  → op
 *   projectKey(w) → the project's GlobalId (where "No thanks" is remembered, in this browser, not in the file: FX.1110)
 *   groupViews(records, scheme) → { total, nodes } node = { prop, value, label, count, children, views }   (leaf nodes hold views)
 *   countMatching(records, scheme) → n    naturalCompare(a, b)
 * A record: { key, name, kind, level, levelName, elevation, scale, discipline, stage, tag, sheet, number, prefix } (missing = '' / null).
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SCHEMES_PSET = 'CadCraft_ViewSchemes';
export const VIEW_PROPS = ['kind', 'level', 'scale', 'discipline', 'stage', 'sheet', 'tag'];
export const SHEET_PROPS = ['discipline', 'tag', 'stage', 'prefix'];
export const ALL_PROPS = [...VIEW_PROPS, 'prefix'];
export const SORT_BYS = ['name', 'number', 'scale', 'level'];
export const DISCIPLINES = ['Architecture', 'Structure', 'Mechanical', 'Electrical', 'Plumbing', 'Site'];
export const MAX_SCHEMES = 50, MAX_NAME = 60, MAX_TEXT = 60, MAX_PROPS = 5000;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const cleanSchemeName = (s) => text(s, MAX_NAME);
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);

/** Numbers inside text compare as numbers: "Plan 2" before "Plan 10". */
export const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

/** Untrusted scheme → clean scheme, or null when it has no id or name. */
export function cleanScheme(raw) {
  const id = String(raw?.id ?? ''), name = cleanSchemeName(raw?.name);
  if (!/^scheme-\d+$/.test(id) || !name) return null;
  const groupBy = [];
  for (const p of Array.isArray(raw.groupBy) ? raw.groupBy : []) if (ALL_PROPS.includes(p) && !groupBy.includes(p) && groupBy.length < 3) groupBy.push(p);
  const s = raw.sort && typeof raw.sort === 'object' ? raw.sort : {};
  const sort = { by: SORT_BYS.includes(s.by) ? s.by : 'name', dir: s.dir === 'desc' ? 'desc' : 'asc' };
  let filter = 'all';
  const f = raw.filter;
  if (f === 'on-sheet' || f === 'not-on-sheet') filter = f;
  else if (f && typeof f === 'object' && ALL_PROPS.includes(f.prop)) filter = { prop: f.prop, equals: text(f.equals, MAX_TEXT) };
  return { id, name, groupBy, sort, filter };
}
export function cleanSchemes(raw) {
  const list = Array.isArray(raw) ? raw : [], seen = new Set(), out = [];
  for (const r of list) { const s = cleanScheme(r); if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); if (out.length >= MAX_SCHEMES) break; } }
  return out;
}
const KEY_OK = /^(plan|rcp|section|sheet|callout|elevation|drafting):[0-9A-Za-z_$-]{1,64}$/;
/** Untrusted properties → { key: { discipline, tag, stage } } with empty fields left out. */
export function cleanProps(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!KEY_OK.test(k) || !v || typeof v !== 'object') continue;
    const e = {};
    for (const f of ['discipline', 'tag', 'stage']) { const x = text(v[f], MAX_TEXT); if (x) e[f] = x; }
    if (Object.keys(e).length) { out[k] = e; if (Object.keys(out).length >= MAX_PROPS) break; }
  }
  return out;
}
/** The two schemes a project is offered. */
export const readyMade = () => [
  { name: 'By level', groupBy: ['level'], sort: { by: 'name', dir: 'asc' }, filter: 'all' },   // i18n-ignore: starter scheme names written into the project as the person own data; renamed freely
  { name: 'By discipline, then kind', groupBy: ['discipline', 'kind'], sort: { by: 'name', dir: 'asc' }, filter: 'all' },   // i18n-ignore: starter scheme names written into the project as the person own data; renamed freely
];

export function readSchemes(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SCHEMES_PSET), raw = [];
  let props = {}, offered = false;
  for (const [id, v] of Object.entries(ps || {})) {
    if (id === 'props') { props = cleanProps(json(v)); continue; }
    if (id === 'offer') { offered = String(v || '') === 'done'; continue; }
    const c = json(v);
    if (c) raw.push({ ...c, id });
  }
  return { schemes: cleanSchemes(raw.sort((a, b) => num(a.id) - num(b.id))), props, offered };
}

// ------------------------------------------------------------------------------------------------ writing
const nextId = (schemes) => { const used = new Set(schemes.map((s) => num(s.id))); let n = 1; while (used.has(n)) n++; return 'scheme-' + n; };
const form = (s) => JSON.stringify({ name: s.name, groupBy: s.groupBy, sort: s.sort, filter: s.filter });
/** Save a scheme (a new one when it has no id). One undo step. */
export function saveScheme(spec) {
  return op((w) => {
    const cur = readSchemes(w), name = cleanSchemeName(spec?.name);
    if (!name) refuse('model.err.vs.name');
    const id = spec?.id && cur.schemes.some((s) => s.id === spec.id) ? spec.id : null;
    if (!id && cur.schemes.length >= MAX_SCHEMES) refuse('model.err.vs.max');
    if (cur.schemes.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) refuse('model.err.vs.dup');
    const use = id || nextId(cur.schemes), s = cleanScheme({ ...spec, id: use, name });
    w.upsertPset(project(w), SCHEMES_PSET, [[use, 'IFCTEXT', form(s)]]);
    return { id: project(w), ids: [], scheme: use };
  });
}
export function deleteScheme(id) {
  return op((w) => {
    if (!readSchemes(w).schemes.some((s) => s.id === id)) refuse('model.err.vs.gone');
    w.upsertPset(project(w), SCHEMES_PSET, [[id, 'IFCTEXT', '']]);
    return { id: project(w), ids: [], scheme: null };
  });
}
/** Set discipline, tag and/or stage on several views (or sheets, key "sheet:<id>") at once; '' clears. */
export function setViewProps(keys, fields) {
  return op((w) => {
    writeViewProps(w, keys, fields);
    return { id: project(w), ids: [], scheme: null };
  });
}
/** MW.1300: setViewProps' write, for an op that does more in the same undo step. */
export function writeViewProps(w, keys, fields) {
    const cur = readSchemes(w), props = JSON.parse(JSON.stringify(cur.props));
    for (const k of keys) {
      if (!KEY_OK.test(String(k))) refuse('model.err.vs.view');
      const e = { ...(props[k] || {}) };
      for (const f of ['discipline', 'tag', 'stage']) if (fields && f in fields) { const x = text(fields[f], MAX_TEXT); if (x) e[f] = x; else delete e[f]; }
      if (Object.keys(e).length) props[k] = e; else delete props[k];
    }
    w.upsertPset(project(w), SCHEMES_PSET, [['props', 'IFCTEXT', JSON.stringify(cleanProps(props))]]);
}
export function addReadyMade() {
  return op((w) => {
    const cur = readSchemes(w), rows = [];
    let all = cur.schemes.slice();
    for (const r of readyMade()) {
      if (all.some((s) => s.name.toLowerCase() === r.name.toLowerCase())) continue;
      const s = cleanScheme({ ...r, id: nextId(all) });
      all = [...all, s];
      rows.push([s.id, 'IFCTEXT', form(s)]);
    }
    rows.push(['offer', 'IFCTEXT', 'done']);
    w.upsertPset(project(w), SCHEMES_PSET, rows);
    return { id: project(w), ids: [], scheme: null };
  });
}
/** FX.1110: the project's own id, for remembering "No thanks" outside the file (the answer is not a change to the model). '' when it cannot be read. */
export function projectKey(w) {
  try { const l = w.api.GetLine(w.mid, project(w), false); return String(l?.GlobalId?.value ?? l?.GlobalId ?? ''); } catch (e) { return ''; }
}
/** Writes "offer done" into the file. The Project browser no longer uses it for "No thanks" (FX.1110: that marked the file changed). */
export function declineReadyMade() {
  return op((w) => { w.upsertPset(project(w), SCHEMES_PSET, [['offer', 'IFCTEXT', 'done']]); return { id: project(w), ids: [], scheme: null }; });
}

// ------------------------------------------------------------------------------------------------ grouping
export const NONE = '';
const valueOf = (r, prop) => {
  if (prop === 'scale') return r.scale > 0 ? String(Math.round(r.scale)) : NONE;
  if (prop === 'level') return r.level ? String(r.level) : NONE;
  const v = r[prop];
  return v === undefined || v === null ? NONE : String(v);
};
const hasProp = (r, prop) => (r.isSheet ? SHEET_PROPS.includes(prop) : VIEW_PROPS.includes(prop));
const onSheet = (r) => !!r.sheet;
/** Does the record pass the scheme's filter? */
export function passes(r, scheme) {
  const f = scheme?.filter;
  if (!f || f === 'all') return true;
  if (f === 'on-sheet') return onSheet(r);
  if (f === 'not-on-sheet') return !onSheet(r);
  if (!hasProp(r, f.prop)) return false;
  return valueOf(r, f.prop).toLowerCase() === String(f.equals ?? '').toLowerCase();
}
export const countMatching = (records, scheme) => records.filter((r) => passes(r, scheme)).length;

const labelOf = (prop, value, sample) => {
  if (value === NONE) return null;
  if (prop === 'scale') return '1:' + value;
  if (prop === 'level') return sample.levelName || value;
  if (prop === 'kind') return sample.kindName || value;
  return value;
};
const cmpHeading = (prop, a, b, elevOf) => {
  if (a.value === NONE || b.value === NONE) return a.value === b.value ? 0 : a.value === NONE ? 1 : -1;   // "(none)" last
  if (prop === 'level') return elevOf(a) - elevOf(b) || naturalCompare(a.label, b.label);
  if (prop === 'scale') return Number(a.value) - Number(b.value);
  return naturalCompare(a.label, b.label);
};
const sortKey = (r, by) => by === 'number' ? r.number || '' : by === 'level' ? Number.isFinite(r.elevation) ? r.elevation : Infinity : by === 'scale' ? (r.scale > 0 ? r.scale : Infinity) : r.name || '';
function sortViews(list, sort) {
  const by = sort?.by || 'name', dir = sort?.dir === 'desc' ? -1 : 1;
  return list.slice().sort((a, b) => {
    const x = sortKey(a, by), y = sortKey(b, by);
    const c = typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : naturalCompare(x, y);
    // a record with nothing to sort on stays last whichever way it runs
    return (c ? c * dir : 0) || naturalCompare(a.name || '', b.name || '') || naturalCompare(a.key, b.key);
  });
}
/**
 * The tree to draw. Records that fail the filter are left out. A property the records lack (sheets have no level) is skipped
 * for them: with every group-by skipped the result is one flat list (nodes empty, views set).
 */
export function groupViews(records, scheme) {
  const list = (records || []).filter((r) => passes(r, scheme));
  const by = (scheme?.groupBy || []).filter((p) => list.length === 0 || list.some((r) => hasProp(r, p)));
  const build = (rows, depth) => {
    if (depth >= by.length) return { nodes: [], views: sortViews(rows, scheme?.sort) };
    const prop = by[depth], map = new Map();
    for (const r of rows) {
      const v = hasProp(r, prop) ? valueOf(r, prop) : NONE;
      if (!map.has(v)) map.set(v, []);
      map.get(v).push(r);
    }
    const nodes = [...map].map(([value, rs]) => {
      const sub = build(rs, depth + 1);
      return { prop, value, label: labelOf(prop, value, rs[0]), count: rs.length, elevation: rs[0].elevation, children: sub.nodes, views: sub.views };
    });
    const elev = (n) => (Number.isFinite(n.elevation) ? n.elevation : Infinity);
    nodes.sort((a, b) => cmpHeading(prop, a, b, elev));
    return { nodes, views: [] };
  };
  const top = build(list, 0);
  return { total: list.length, nodes: top.nodes, views: top.views };
}

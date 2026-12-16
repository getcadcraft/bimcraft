/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-filters.js: rules that colour or hide elements, kept per view and carried by view templates. DOM-free;
 * node bin/test-bimcraft.mjs --viewtemplates. A view's filters sit in their own property set on the project, as view looks do:
 *   CadCraft_ViewFilters   one IfcText per key, JSON { format: 'cadcraft-viewfilters', version: 1, rules: [rule] }
 *   keys                   a view key as view-looks.js has it ('3d', 'plan:<id>', 'rcp:<id>', 'section:<id>', 'elevation:<side>', 'callout:callout-n'),
 *                          or 'tpl:<template name>' for the filters a view template carries
 *   rule                   { name, field (a property index field id), test, value, color '#rrggbb' | null, hidden, on }
 *   tests                  is, isnot, contains, gt, lt, empty (has no value)
 * The first rule (in the list's order) that is on and matches an element decides: its colour, or Hidden. The test reads the same property
 * index as Color by property (ifc-props.js ix.value), so a field means the same in both. Older builds do not read this set.
 * Precedence in a view: a filter colour wins over the view's look and over Color by property; elements no rule matches keep those.
 * Shared shape: MW.486 (per view overrides) can keep its own entries in this set under keys of its own.
 *
 *   readViewFilters(w) → Map(key → rules)      cleanRules(list) → rules      matchRule(ix, rule, id) → boolean
 *   resolveFilters(ix, rules) → { colorOf: Map(element key → '#rrggbb'), hidden: Set(element key), hits: [n per rule] }
 *   setViewFilters(key, rules | null) → op (one undo step)      setFiltersIn(w, key, rules | null)      copyFiltersIn(w, from, to) → 1 | 0
 *   effectiveFilters(map, key, tplName) → { rules, by: template name | '' }     (a following view's own rules are kept but not used)
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readPlanViews } from './views-model.js';
import { templateOfView } from './kind-templates.js';
import { readLevels } from './model-levels.js';

export const FILTERS_PSET = 'CadCraft_ViewFilters', FORMAT = 'cadcraft-viewfilters';
export const TESTS = ['is', 'isnot', 'contains', 'gt', 'lt', 'empty'];
export const MAX_RULES = 40;
const VIEW_KEY = /^3d$|^3d:.{1,80}$|^(plan|rcp|section):[0-9A-Za-z_$]{22}$|^callout:callout-\d+$|^elevation:(north|east|south|west)$/;
const HEX = /^#[0-9a-f]{6}$/i;
export const isFilterKey = (k) => VIEW_KEY.test(String(k || '')) || /^tpl:.{1,100}$/.test(String(k || '')) || k === 'ref:3d';
export const tplKey = (name) => 'tpl:' + String(name);
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

/** Rules from untrusted data: each held to its shape; unusable ones dropped. */
export function cleanRules(list) {
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r !== 'object' || typeof r.field !== 'string' || !r.field || r.field.length > 300 || !TESTS.includes(r.test)) continue;
    const hidden = r.hidden === true, color = typeof r.color === 'string' && HEX.test(r.color) ? r.color.toLowerCase() : null;
    if (!hidden && !color) continue;
    out.push({ name: String(r.name || '').slice(0, 80), field: r.field, test: r.test, value: r.test === 'empty' ? '' : String(r.value ?? '').slice(0, 300), color: hidden ? null : color, hidden, on: r.on !== false });
    if (out.length >= MAX_RULES) break;
  }
  return out;
}
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
/** Does the element (express id) match the rule? Text tests ignore case; greater and less compare numbers (and read nothing else). */
export function matchRule(ix, rule, id) {
  const v = ix.value(rule.field, id);
  if (rule.test === 'empty') return v === undefined || v === '';
  if (v === undefined || v === '') return rule.test === 'isnot';
  const s = String(v).toLowerCase(), q = String(rule.value).toLowerCase();
  switch (rule.test) {
    case 'is': return s === q || (typeof v === 'number' && Number.isFinite(num(rule.value)) && v === num(rule.value));
    case 'isnot': return !(s === q || (typeof v === 'number' && Number.isFinite(num(rule.value)) && v === num(rule.value)));
    case 'contains': return q !== '' && s.includes(q);
    case 'gt': { const n = typeof v === 'number' ? v : num(v), m = num(rule.value); return Number.isFinite(n) && Number.isFinite(m) && n > m; }
    case 'lt': { const n = typeof v === 'number' ? v : num(v), m = num(rule.value); return Number.isFinite(n) && Number.isFinite(m) && n < m; }
    default: return false;
  }
}
/** Run the rules over the index: the first matching rule that is on decides each element. */
export function resolveFilters(ix, rules) {
  const colorOf = new Map(), hidden = new Set(), hits = [];
  const on = (rules || []).filter((r) => r.on !== false);
  for (const r of rules || []) hits.push(0);
  if (!ix || !on.length) return { colorOf, hidden, hits };
  for (const id of ix.ids) {
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      if (r.on === false || !matchRule(ix, r, id)) continue;
      const key = ix.keyBase + id;
      if (r.hidden) hidden.add(key); else colorOf.set(key, r.color);
      hits[i]++;
      break;
    }
  }
  return { colorOf, hidden, hits };
}
const text = (rules) => JSON.stringify({ format: FORMAT, version: 1, rules });
export function readViewFilters(w) {
  const out = new Map(), pj = project(w), ps = pj === undefined ? null : w.readPset(pj, FILTERS_PSET);
  for (const [k, v] of Object.entries(ps || {})) {
    if (!isFilterKey(k) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!o || o.format !== FORMAT) continue;
    const rules = cleanRules(o.rules);
    if (rules.length) out.set(k, rules);
  }
  return out;
}
export function setFiltersIn(w, key, rules) {
  if (!isFilterKey(key)) throw Object.assign(new Error('model.err.filter.view'), { key: 'model.err.filter.view' });
  const r = rules ? cleanRules(rules) : [];
  w.upsertPset(project(w), FILTERS_PSET, [[key, 'IFCTEXT', r.length ? text(r) : '']]);
}
export function setViewFilters(key, rules) {
  return op((w) => { setFiltersIn(w, key, rules); return { id: project(w), ids: [] }; });
}
export function copyFiltersIn(w, from, to) {
  const r = readViewFilters(w).get(from);
  if (!r || !isFilterKey(to)) return 0;
  w.upsertPset(project(w), FILTERS_PSET, [[to, 'IFCTEXT', text(r)]]);
  return 1;
}
/** What a view uses: its template's rules when it follows one that carries rules (the view's own stay stored, unused), else its own. */
export function effectiveFilters(map, key, tplName) {
  const t = tplName ? map.get(tplKey(tplName)) : null;
  if (t) return { rules: t, by: tplName };
  return { rules: map.get(key) || [], by: '' };
}

/** The view template a view follows, by the product's own ties: a plan's Template, a ceiling plan, section, elevation or saved 3D view's reference.
 *  The live 3D view has no native tie: its own is kept here under 'ref:3d'. Returns the name or ''. */
export function followedTemplate(w, key, map = null) {
  try {
    const m = /^plan:(.+)$/.exec(key);
    if (m) { const l = readLevels(w).find((x) => x.guid === m[1]); return (l && readPlanViews(w, 'plan').get(l.id)?.template) || ''; }
    if (key === '3d') return (map || readViewFiltersRaw(w)).get('ref:3d') || '';
    return templateOfView(w, key) || '';
  } catch (e) { return ''; }
}
function readViewFiltersRaw(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, FILTERS_PSET), out = new Map();
  for (const [k, v] of Object.entries(ps || {})) if (k === 'ref:3d' && v) out.set(k, String(v));
  return out;
}
/** Make the live 3D view follow a template ('' = none). */
export function setFollow3dIn(w, name) { w.upsertPset(project(w), FILTERS_PSET, [['ref:3d', 'IFCTEXT', String(name || '')]]); }
/** Put a view's rules into a template (the template's rules are replaced); [] / null removes them. */
export function saveTemplateFiltersIn(w, name, rules) { setFiltersIn(w, tplKey(name), rules); }

/** A projected view (lines [x0, y0, x1, y1, key], cuts and faces by key) without the elements in `keys`: the view's own copy, the input is left alone. */
export function withoutKeys(view, keys) {
  if (!view || !keys || !keys.size) return view;
  const out = { ...view };
  for (const f of ['lines', 'fadedLines', 'demoLines']) if (Array.isArray(view[f])) out[f] = view[f].filter((l) => !(l[4] !== undefined && l[4] !== null && keys.has(l[4])));
  for (const f of ['cuts', 'fadedCuts', 'demoCuts', 'faces']) if (Array.isArray(view[f])) out[f] = view[f].filter((c) => !(c.key !== undefined && c.key !== null && keys.has(c.key)));
  return out;
}

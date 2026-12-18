/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — node and port names come from BimCraft's Draw tool list; errors are codes or the tool's own sentence. */
/**
 * tool-nodes.js — a node type for every Draw tool (no DOM). toolNodeType(def) reads one definition of api.draw.tools()
 * ({ name, title, description, inputSchema }) and makes a node type graph.js can run: one input per property of the
 * schema, outputs `made` (the GlobalIds the call created) and `result` (the whole answer). The node's type is
 * "tool:<name>". A port left empty is left out of the call; the arguments are checked against the tool's schema first,
 * so a missing or wrong one is refused with a sentence instead of reaching the model.
 */
import { checkSchema } from '../../host.js';
import { depthOf, TOOL_PREFIX } from './graph.js';

const GUID_RE = /^[0-3][0-9A-Za-z_$]{21}$/;
const isPair = (s) => s?.type === 'array' && s.minItems === 2 && s.maxItems === 2 && (s.items?.type === 'number' || s.items?.type === 'integer');

/** The port kind for one property's schema. */
export function kindOf(s) {
  if (Array.isArray(s?.enum)) return 'choice';
  if (s?.type === 'number' || s?.type === 'integer') return 'number';
  if (s?.type === 'string') return 'text';
  if (s?.type === 'boolean') return 'bool';
  if (isPair(s)) return 'point';
  if (s?.type === 'array' && isPair(s.items)) return 'points';
  return 'json';
}

/** 'base_offset' → 'Base offset', 'widthMm' → 'Width mm'. */
export function readable(key) {
  const s = String(key).replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, (m, a, b) => a + ' ' + b.toLowerCase()).trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const empty = (v) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);

/** Which part of the Add node list a tool is in; every other tool is a model tool. (MW.969) */
export const TOOL_CATS = ['view', 'sheet', 'schedule', 'export'];
export function catOf(name) {
  if (/^sheets_export|^(usd_export|model_save)$/.test(name)) return 'export';
  if (/^sheet_/.test(name)) return 'sheet';
  if (/^schedule_/.test(name)) return 'schedule';
  if (/^(plan_view_set|views_list|view_picture|view_active|issue_picture|render_still|render_queue)$/.test(name)) return 'view';
  return 'model';
}

/** The value one port gives the tool, or undefined to leave it out. */
function argument(inp, v) {
  if (inp.kind === 'texts') {   // a list of names or ids: one wired value, a wired list, or typed "a, b"
    const out = (Array.isArray(v) ? v.flat(Infinity) : String(v ?? '').split(',')).map((x) => String(x ?? '').trim()).filter(Boolean);
    return out.length ? out : undefined;
  }
  if (inp.kind !== 'json') {
    if (empty(v)) return undefined;
    return inp.kind === 'points' && depthOf(v) === 1 ? [v] : v;   // one point where a list of points goes
  }
  if (v === undefined || (typeof v === 'string' && !v.trim())) return undefined;
  const list = inp.schema?.type === 'array';
  let out = v;
  if (typeof v === 'string') {
    try { out = JSON.parse(v); } catch (e) {
      if (list && GUID_RE.test(v)) return [v];   // one GlobalId wired where a list goes
      throw new Error('json:' + inp.key);
    }
  }
  if (list && Array.isArray(out) && !out.length) return undefined;
  return list && out !== null && !Array.isArray(out) ? [out] : out;
}

const strings = (v, acc = []) => {
  if (typeof v === 'string') acc.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, acc);
  return acc;
};

/** What a call created: the answer's GlobalIds (in its order), or with cx.made() the ones that were not there before. */
function madeBy(answer, before, after) {
  if (!after) return [...new Set(strings(answer).filter((s) => GUID_RE.test(s)))];
  const fresh = new Set(after.filter((g) => !before.has(g)));
  const named = [...new Set(strings(answer).filter((s) => fresh.has(s)))];
  return named.length ? named : [...fresh];
}

/**
 * `def.app` marks a tool of api.app (add-on API 1.8): it runs through cx.app, has an `after` port (only to order the run: a
 * sheet is exported after its views are placed) and its outputs are the answer's fields the tool names in `outputs`.
 */
export function toolNodeType(def) {
  const schema = def.inputSchema || { type: 'object', properties: {} };
  const required = new Set(schema.required || []);
  const inputs = Object.entries(schema.properties || {}).map(([key, s]) => ({
    key, kind: def.app && s?.type === 'array' && s.items?.type === 'string' ? 'texts' : kindOf(s), default: s?.default, label: readable(key), hint: s?.description || '', required: required.has(key), schema: s || {},
    ...(Array.isArray(s?.enum) ? { options: s.enum } : {}),
  }));
  const named = def.app ? def.outputs || [] : null;
  const call = async (i, cx) => {
    const args = {};
    for (const inp of inputs) { if (inp.order) continue; const v = argument(inp, i[inp.key]); if (v !== undefined) args[inp.key] = v; }
    const bad = checkSchema(schema, args, def.name);
    if (bad.length) throw new Error(bad.slice(0, 3).join(' '));
    if (def.app) {
      const answer = await cx.app.call(cx, def.name, args);
      return { ...Object.fromEntries(named.map((k) => [k, answer?.[k] ?? null])), result: answer ?? null };
    }
    const before = new Set(cx.made?.() || []);
    const answer = await cx.draw(def.name, args);
    return { made: madeBy(answer, before, cx.made?.()), result: answer ?? null };
  };
  if (def.app) inputs.push({ key: 'after', kind: 'any', default: null, label: 'After', hint: 'Wire anything here to run this node after it.', order: true });
  return {
    type: TOOL_PREFIX + def.name, cat: catOf(def.name), draws: !def.app, app: !!def.app, group: def.group, tool: def.name,
    title: def.title || readable(def.name), hint: def.description || '',
    inputs,
    outputs: def.app ? [...named.map((key) => ({ key, kind: 'any' })), { key: 'result', kind: 'any' }] : [{ key: 'made', kind: 'guids' }, { key: 'result', kind: 'any' }],
    run: call,
  };
}

/** The tools whose name, title or description has every word typed. */
export function findTools(defs, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (d) => { const t = (d.name + ' ' + (d.title || '') + ' ' + (d.description || '')).toLowerCase(); return words.every((w) => t.includes(w)); };
  // the ones whose own name has the words come first, and of those the ones that add something
  const score = (d) => { const n = (d.name + ' ' + (d.title || '')).toLowerCase(); return (words.every((w) => n.includes(w)) ? 0 : 2) + (/_add$/.test(d.name) ? 0 : 1); };
  return defs.filter(hit).map((d, k) => [score(d), k, d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}

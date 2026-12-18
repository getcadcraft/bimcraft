/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rclick-context.js: the right-click menu built from what is picked (0.16 FX.1326). DOM-free; `node bin/test-bimcraft.mjs --rclick-context`.
 *
 *   registerRclick(name, fn, { order })   a provider: fn(ctx) → ids | { group, ids } | [{ group, ids }, ...]; its default group is `name`.
 *                                         A provider that throws is skipped, it never breaks the menu. Registering a name again replaces it.
 *   contextOf({ keys, where, key, event, data }) → { where, key, event, keys, count, kinds: Set, one: { kind, id, guid } | null, empty, mixed }
 *       data.classify(key) → 'door' | 'window' | 'wallopening' | 'wall' | 'furniture' | 'other' | { kind, id?, guid? } (default 'other');
 *       no pick = kinds { 'empty' }.
 *   collect(ctx) → ordered GROUPS of command ids [{ name, ids }]: providers by order (then registration), groups of one name joined,
 *       an id shown once (its first place), a group left with no ids dropped.
 * Add-ons reach it through window.bimcraftRclick = { register } (mui-layout.js).
 */
const providers = [];
let seq = 0;

export function registerRclick(name, fn, { order = 100 } = {}) {
  if (typeof name !== 'string' || !name || typeof fn !== 'function') return false;
  const at = providers.findIndex((p) => p.name === name);
  const p = { name, fn, order, seq: at >= 0 ? providers[at].seq : seq++ };
  if (at >= 0) providers[at] = p; else providers.push(p);
  return true;
}
/** Test hook: forget every provider. */
export function clearRclick() { providers.length = 0; seq = 0; }
export const rclickProviders = () => providers.slice().sort((a, b) => a.order - b.order || a.seq - b.seq).map((p) => p.name);

export function contextOf({ keys = [], where = 'plan', key = null, event = null, data = {} } = {}) {
  const list = Array.isArray(keys) ? keys : [];
  const kinds = new Set();
  const rows = list.map((k) => {
    let c = null;
    try { c = data.classify ? data.classify(k) : null; } catch (e) { c = null; }
    const row = typeof c === 'string' ? { kind: c } : c && typeof c === 'object' ? c : { kind: 'other' };
    row.kind ||= 'other';
    row.key = k;
    kinds.add(row.kind);
    return row;
  });
  if (!list.length) kinds.add('empty');
  return { where, key, event, keys: list, count: list.length, kinds, rows, one: rows.length === 1 ? { kind: rows[0].kind, id: rows[0].id ?? null, guid: rows[0].guid ?? null } : null, empty: !list.length, mixed: kinds.size > 1 };
}

const asGroups = (name, r) => {
  if (!r) return [];
  if (Array.isArray(r) && r.length && typeof r[0] === 'object' && r[0] && 'ids' in r[0]) return r.map((g) => ({ name: g.group || g.name || name, ids: g.ids }));
  if (Array.isArray(r)) return [{ name, ids: r }];
  if (typeof r === 'object' && Array.isArray(r.ids)) return [{ name: r.group || name, ids: r.ids }];
  return [];
};

export function collect(ctx) {
  const out = [], seen = new Set();
  for (const p of providers.slice().sort((a, b) => a.order - b.order || a.seq - b.seq)) {
    let r;
    try { r = p.fn(ctx); } catch (e) { continue; }
    for (const g of asGroups(p.name, r)) {
      const ids = (g.ids || []).filter((id) => typeof id === 'string' && !seen.has(id));
      if (!ids.length) continue;
      ids.forEach((id) => seen.add(id));
      const had = out.find((x) => x.name === g.name);
      if (had) had.ids.push(...ids); else out.push({ name: g.name, ids });
    }
  }
  return out;
}

/** The kinds a command of Replace / Change applies to, for providers: every picked element must be of one of `of`. */
export const allOf = (ctx, of) => ctx.count > 0 && [...ctx.kinds].every((k) => of.includes(k));

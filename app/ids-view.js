/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ids-view.js (MW.1608): the rows of an IDS check result, the filters over them, and the colors of the model by pass or fail.
 * Pure (no DOM): checked in tools/bimcraft-test/checks-test.mjs. The result comes from cc-ids checkIds with keepPassed.
 */
export const REQ_KINDS = ['entity', 'attribute', 'property', 'classification', 'material', 'partOf'];
export const IDS_RED = '#e8756b', IDS_GREEN = '#5cb874', IDS_GREY = '#b4b7bb';
export const noFilter = () => ({ spec: '', result: 'all', req: '', text: '' });
export const filterOn = (f) => !!f && (f.spec !== '' || f.result !== 'all' || !!f.req || !!String(f.text || '').trim());

/** result specs → [{ spec, kinds, rows: [{ id, result: 'failed'|'passed', cls, name, guid, facets }] }], failed rows first. label(id) names a passed object. */
export function idsRows(result, { reqKinds = [], label = () => ({ cls: '', name: '', guid: '' }) } = {}) {
  return (result?.specs || []).map((s, i) => {
    const rows = s.failures.map((f) => ({ id: f.id, result: 'failed', cls: f.cls || '', name: f.name || '', guid: f.guid || '', facets: f.facets }));
    for (const id of s.passedIds || []) { const l = label(id); rows.push({ id, result: 'passed', cls: l.cls || '', name: l.name || '', guid: l.guid || '', facets: [] }); }
    return { spec: s, kinds: new Set(reqKinds[i] || []), rows };
  });
}

/** One row against the text and requirement-kind filters. A passed row has a requirement kind when its specification asks for one. */
function rowMatches(row, group, filter, needle) {
  if (filter.result !== 'all' && row.result !== filter.result) return false;
  if (filter.req && !(row.result === 'failed' ? row.facets.some((f) => f.kind === filter.req) : group.kinds.has(filter.req))) return false;
  if (!needle) return true;
  if (row.name.toLowerCase().includes(needle) || row.cls.toLowerCase().includes(needle) || row.guid.toLowerCase().includes(needle)) return true;
  return row.facets.some((f) => String(f.text || '').toLowerCase().includes(needle));
}

/** The groups that stay under the filters, each with its rows and counts. Never changes the check. */
export function filterRows(groups, filter = noFilter()) {
  const needle = String(filter.text || '').trim().toLowerCase();
  const out = [];
  let failed = 0, passed = 0;
  groups.forEach((g, i) => {
    if (filter.spec !== '' && Number(filter.spec) !== i) return;
    const rows = g.rows.filter((r) => rowMatches(r, g, filter, needle));
    const f = rows.reduce((n, r) => n + (r.result === 'failed' ? 1 : 0), 0);
    failed += f; passed += rows.length - f;
    out.push({ ...g, index: i, rows, failed: f, passed: rows.length - f });
  });
  return { groups: out, failed, passed, active: filterOn(filter) };
}

/**
 * Element keys → color. Failed in any specification red, else passed in any green, else grey. keys = every element the 3D view draws,
 * of this model (keyBase) and of others. With a filter on (shown = filterRows result), only the listed objects keep their color.
 */
export function idsColors({ result, shown = null, keyBase = 0, keys = [] }) {
  const fail = new Set(), pass = new Set();
  for (const s of result?.specs || []) {
    for (const f of s.failures) fail.add(f.id);
    for (const id of s.restIds || []) fail.add(id);
    for (const id of s.passedIds || []) pass.add(id);
  }
  let listed = null;
  if (shown?.active) { listed = new Set(); for (const g of shown.groups) for (const r of g.rows) listed.add(r.id); }
  const map = new Map(), counts = { fail: 0, pass: 0, other: 0 };
  for (const k of keys) {
    const id = k - keyBase;
    const own = !listed || listed.has(id);
    const c = own && fail.has(id) ? 'fail' : own && pass.has(id) ? 'pass' : 'other';
    counts[c]++;
    map.set(k, c === 'fail' ? IDS_RED : c === 'pass' ? IDS_GREEN : IDS_GREY);
  }
  return { map, counts };
}

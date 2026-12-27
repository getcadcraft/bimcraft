/* SPDX-License-Identifier: Apache-2.0 */
/**
 * systems-tree.js — MW.499 lane 1: the Systems browser's tree. Pure (no DOM, no model): it takes plain rows that
 * systems-wire (the model reader) makes from the model's systems, runs, ports and circuits, and returns
 *   kind (pipe | duct | electrical) → system → { source equipment, runs grouped by size with a total length, fittings and
 *   valves counted by kind, served fixtures / terminals / devices, marks }, and a bucket "Not in a system".
 * Every row carries `ids` (the element ids under it) so a click selects, a double-click zooms and Isolate keeps exactly them.
 * Lengths come in as given (the same numbers the Pipes and Ducts schedules give: the reader takes them from runSchedules);
 * this file only adds them up. A model that keeps several groups for one network shows each as the file says: no merging.
 *
 * Input:
 *   systems  [{ id, kind, key, name, color?, source?: [{ id, name }], ids?: [element ids assigned to the system] }]
 *   runs     [{ id, system: systemId|null, size, length, ids: [part ids], open?: [{ id, name }] }]   (one row per size of a run)
 *   fittings [{ system, what, valve?, n, ids }]
 *   served   [{ system, id, name }]
 *   loose    [{ id, name, kind? }]     parts no system holds
 */
export const KIND_ORDER = ['pipe', 'duct', 'electrical'];

const uniq = (a) => [...new Set(a)];
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

/** A size label as a number to order by: "1/2\"", "1 1/2\"", "DN25", "300x200" (the first number; a fraction or mixed number understood). */
function sizeValue(label) {
  const m = String(label).match(/(\d+)(?:\s+(\d+)\/(\d+)|\/(\d+))?/);
  if (!m) return Infinity;
  if (m[4]) return Number(m[1]) / Number(m[4]);
  if (m[3]) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  return Number(m[1]);
}
const bySize = (a, b) => sizeValue(a) - sizeValue(b) || natural(a, b);

/** Build the tree. `opts.sizeOrder(sizeA, sizeB)` may order sizes (default: by the number in the label). */
export function buildSystemsTree({ systems = [], runs = [], fittings = [], served = [], loose = [] } = {}, opts = {}) {
  const cmpSize = opts.sizeOrder || bySize;
  const by = new Map();
  for (const s of systems) by.set(s.id, { id: s.id, kind: s.kind, key: s.key, name: s.name, color: s.color || null, source: (s.source || []).slice(), runs: [], fittings: [], served: [], marks: [], total: 0, _ids: new Set(s.ids || []) });
  const noSys = { runs: [], marks: [], ids: [] };
  for (const r of runs) {
    const S = by.get(r.system);
    if (!S) { noSys.ids.push(...r.ids); for (const o of r.open || []) noSys.marks.push({ type: 'open-end', id: o.id, name: o.name }); continue; }
    let row = S.runs.find((x) => x.size === r.size);
    if (!row) { row = { size: r.size, n: 0, length: 0, ids: [] }; S.runs.push(row); }
    row.n++; row.length += Number(r.length) || 0; row.ids.push(...r.ids);
    S.total += Number(r.length) || 0;
    r.ids.forEach((i) => S._ids.add(i));
    for (const o of r.open || []) S.marks.push({ type: 'open-end', id: o.id, name: o.name });
  }
  for (const f of fittings) {
    const S = by.get(f.system); if (!S) { noSys.ids.push(...f.ids); continue; }
    S.fittings.push({ what: f.what, valve: !!f.valve, n: f.n, ids: f.ids.slice() });
    f.ids.forEach((i) => S._ids.add(i));
  }
  for (const v of served) { const S = by.get(v.system); if (S && !S.served.some((x) => x.id === v.id)) S.served.push({ id: v.id, name: v.name }); }
  const kinds = new Map(KIND_ORDER.map((k) => [k, []]));
  for (const S of by.values()) {
    S.runs.sort((a, b) => cmpSize(a.size, b.size));
    S.fittings.sort((a, b) => Number(a.valve) - Number(b.valve) || natural(a.what, b.what));
    S.served.sort((a, b) => natural(a.name, b.name));
    if (!S.source.length) S.marks.unshift({ type: 'no-source', id: null, name: S.name });
    S.ids = [...S._ids]; delete S._ids;
    if (!kinds.has(S.kind)) kinds.set(S.kind, []);
    kinds.get(S.kind).push(S);
  }
  for (const l of kinds.values()) l.sort((a, b) => natural(a.name, b.name) || natural(a.key, b.key));
  for (const l of loose) noSys.ids.push(l.id);
  noSys.ids = uniq(noSys.ids);
  noSys.parts = loose.slice().sort((a, b) => natural(a.name, b.name));
  const out = { kinds: [...kinds].filter(([, l]) => l.length).map(([kind, list]) => ({ kind, systems: list, ids: uniq(list.flatMap((s) => s.ids)) })), notInSystem: noSys.ids.length || noSys.marks.length ? noSys : null };
  return out;
}

/** Marks for the whole tree, flat: [{ type, systemId?, id, name }]. */
export function treeMarks(tree) {
  const out = [];
  for (const k of tree.kinds) for (const s of k.systems) for (const m of s.marks) out.push({ ...m, systemId: s.id });
  if (tree.notInSystem) for (const m of tree.notInSystem.marks) out.push({ ...m, systemId: null });
  return out;
}

/** Keep the systems whose name, a size, a fitting, a source or a served name contains the text (case blind); kinds with none go. */
export function filterTree(tree, text) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return tree;
  const has = (s) => String(s).toLowerCase().includes(q);
  const keep = (s) => has(s.name) || has(s.key) || s.source.some((x) => has(x.name)) || s.runs.some((r) => has(r.size)) || s.fittings.some((f) => has(f.what)) || s.served.some((x) => has(x.name));
  return { ...tree, kinds: tree.kinds.map((k) => ({ ...k, systems: k.systems.filter(keep) })).filter((k) => k.systems.length) };
}

/** The tree as CSV rows [kind, system, row type, item, count, length, ids]: one line per system, run size, fitting, source, served, mark. */
export function treeCsvRows(tree, fmtLen = (x) => String(Math.round(x * 100) / 100)) {
  const rows = [['Kind', 'System', 'Row', 'Item', 'Count', 'Length', 'Elements']];
  for (const k of tree.kinds) for (const s of k.systems) {
    rows.push([k.kind, s.name, 'system', s.key, s.ids.length, fmtLen(s.total, s.ids), s.ids.join(' ')]);
    for (const x of s.source) rows.push([k.kind, s.name, 'source', x.name, 1, '', x.id]);
    for (const r of s.runs) rows.push([k.kind, s.name, 'run', r.size, r.n, fmtLen(r.length, r.ids), r.ids.join(' ')]);
    for (const f of s.fittings) rows.push([k.kind, s.name, f.valve ? 'valve' : 'fitting', f.what, f.n, '', f.ids.join(' ')]);
    for (const v of s.served) rows.push([k.kind, s.name, 'serves', v.name, 1, '', v.id]);
    for (const m of s.marks) rows.push([k.kind, s.name, 'mark', m.type + (m.name ? ': ' + m.name : ''), '', '', m.id ?? '']);
  }
  if (tree.notInSystem) {
    rows.push(['', '', 'not-in-system', '', tree.notInSystem.ids.length, '', tree.notInSystem.ids.join(' ')]);
    for (const m of tree.notInSystem.marks) rows.push(['', '', 'mark', m.type + (m.name ? ': ' + m.name : ''), '', '', m.id ?? '']);
  }
  return rows;
}
export const csvText = (rows) => rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n') + '\n';

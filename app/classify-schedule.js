/* SPDX-License-Identifier: Apache-2.0 */
/**
 * classify-schedule.js — classification codes as optional schedule columns (0.10 BK.94, session bk-content-10). No DOM.
 *
 *   addClassificationColumns(all, { systems, codes, label, varies, keys }) → all
 *     all: the schedules of model-schedule.js ({ doors, windows, walls, rooms, … }); each one that names its rows' elements (`ids`: one list
 *     of element ids per row) gets one column per system at its right end. A row of several elements (walls by type) shows the code they
 *     share, `varies` when they differ, nothing when none has one. codes(system) → Map(element id → { code }) (classify-model.js
 *     effectiveCodes: the element's own code, else its type's, else the project default). label(system) → the column heading.
 *     keys: which schedules (default doors, windows, walls, rooms). The CSV export follows, since it is made from head and rows.
 */
export function addClassificationColumns(all, { systems = [], codes, label = (s) => s, varies = '…', keys = ['doors', 'windows', 'walls', 'rooms'] } = {}) {
  if (!all || !systems.length || typeof codes !== 'function') return all;
  const maps = systems.map((s) => codes(s) || new Map());
  for (const k of keys) {
    const sc = all[k];
    if (!sc || !Array.isArray(sc.ids) || sc.ids.length !== sc.rows.length || sc.classified) continue;
    if (sc.cls) sc.cls.colAt = systems.map((s, j) => ({ system: s, at: sc.head.length + j }));   // MW.1147: where the code columns sit, so a split row says its own code
    sc.head = [...sc.head, ...systems.map((s) => label(s))];
    sc.rows = sc.rows.map((row, i) => [...row, ...maps.map((m) => {
      const set = new Set(sc.ids[i].map((id) => m.get(id)?.code || ''));
      return set.size === 1 ? [...set][0] : varies;
    })]);
    sc.classified = systems.slice();
  }
  return all;
}

/**
 * MW.1147: offer "group by classification system" on a schedule, whether or not the project shows codes as columns. Each schedule of `keys` that names
 * its rows' elements gets a hidden `cls` (systems, codes, and `part` when a row can be worked out again for some of its elements: the walls by type).
 * A schedule whose rows hold several elements and cannot be worked out per part is not offered. Call before addClassificationColumns.
 *   systems: [{ id, name }…] · codes(id) → Map(element id → { code, title })
 */
export const CLASS_KEYS = ['doors', 'windows', 'walls', 'rooms'];
export function offerClassGroups(all, { systems = [], codes, keys = CLASS_KEYS } = {}) {
  if (!all || !systems.length || typeof codes !== 'function') return all;
  for (const k of keys) {
    const sc = all[k];
    if (!sc || !Array.isArray(sc.ids) || sc.ids.length !== sc.rows.length || sc.cls) continue;
    if (!sc.part && sc.ids.some((l) => l.length > 1)) continue;
    Object.defineProperty(sc, 'cls', { value: { systems: systems.map((s) => ({ id: s.id, name: s.name })), codes, part: sc.part || null, colAt: [] }, enumerable: false, configurable: true, writable: true });
  }
  return all;
}
export const CLS_PREFIX = 'cls:';
/** The "<code> <title>" a group of this system reads. */
export const codeText = (e) => (e && e.code ? (e.title ? e.code + ' ' + e.title : e.code) : '');
/**
 * The table with the code column of one system added (its id is `cls:<system id>`) and every row whose elements carry different codes split into
 * one row per code, the figures worked out again from that code's elements. null when the schedule is not offered or the system is not the project's.
 * Nothing is counted twice and nothing is dropped: the parts hold the row's elements between them.
 */
export function withClassGroup(table, sysId, { none = '' } = {}) {
  const cls = table && table.cls;
  if (!cls || !cls.systems.some((s) => s.id === sysId)) return null;
  const cid = CLS_PREFIX + sysId;
  if (table.cols.some((c) => c.id === cid)) return table;
  const m = cls.codes(sysId) || new Map(), name = cls.systems.find((s) => s.id === sysId).name;
  const rows = [], vals = [], ids = [], cellIds = [], width = table.head.length;
  const colIx = (id) => table.cols.findIndex((c) => c.id === id);
  const at = cls.colAt.find((c) => c.system === sysId);
  table.rows.forEach((row, i) => {
    const list = table.ids[i] || [], by = new Map();
    for (const id of list) { const c = m.get(id); const k = c?.code || ''; if (!by.has(k)) by.set(k, { e: c, ids: [] }); by.get(k).ids.push(id); }
    const push = (cells, v, idl, ci, e) => { rows.push([...cells, codeText(e)]); vals.push([...v, null]); ids.push(idl); cellIds.push(ci ? [...ci, null] : null); };
    if (by.size <= 1 || !cls.part) { push(row, table.vals[i], list, table.cellIds?.[i] || null, [...by.values()][0]?.e); return; }
    const groups = [...by.values()], parts = groups.map((g) => cls.part(i, g.ids));
    if (parts.some((p) => !p)) { push(row, table.vals[i], list, table.cellIds?.[i] || null, groups[0].e); return; }   // a row the schedule cannot work out per part stays whole
    groups.forEach(({ e, ids: part }, gi) => {
      const p = parts[gi];
      const cells = p.cells.concat(row.slice(p.cells.length, width));
      if (at) cells[at.at] = e?.code || '';
      const v = table.vals[i].slice();
      for (const [id, n] of Object.entries(p.vals || {})) { const j = colIx(id); if (j >= 0) v[j] = n; }
      let ci = table.cellIds?.[i] ? table.cellIds[i].slice() : null;
      const dj = colIx('deductions');
      if (ci && dj >= 0) ci[dj] = p.deductIds && p.deductIds.length ? p.deductIds : null;
      push(cells, v, part, ci, e);
    });
  });
  const col = { id: cid, kind: 'text', bare: true, none };   // bare: a group of this column is headed by its value alone ("<code> <title>"); none: the word for no value
  return { ...table, head: [...table.head, name], cols: [...table.cols, col], rows, vals, ids, cellIds: table.cellIds ? cellIds : null, total: table.total ? [...table.total, ''] : null };
}

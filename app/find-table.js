/* SPDX-License-Identifier: Apache-2.0 */
/**
 * find-table.js — what Find found, as a table you can type in (MW.610). No DOM: tools/bimcraft-test/find-table-test.mjs
 * (node bin/test-bimcraft.mjs --find-table) runs it in Node. The rows and columns come from the property sheet's table
 * (props-sheet.js propsTable) and every edit goes through the same planner and writer (planChanges, applyChanges), so ids are kept,
 * the checks are the same and one batch of edits is ONE undo step.
 *
 *   buildTable(ed, guids, { units }) → { cols: [{ id, fixed?, kind, ro: '' | 'readonly' }], rows: [{ guid, v: { colId: value }, why, mm }], count }
 *       Material and the Size columns (MW.558, find-table-cells.js): typed cell by cell; `why[colId]` says why one cell is gray.
 *   DEFAULT_COLUMNS · pickColumns(table, wanted) → the column ids that exist, in the order asked (default when none)
 *   cellState(table, colId) → { ok: true } | { ok: false, why: 'readonly' }
 *   sortRows(rows, colId, dir) · filterRows(rows, { colId: 'text' }) → rows   ('text' contains, '=x', '<n', '>n', '<=n', '>=n', '!x')
 *   fillDown(rows, colId, from, to) → edits   (the value of rows[from] into rows[from+1 .. to])
 *   pasteEdits(rows, cols, at, text) → edits   (a block of tab separated text from the cell at [row, column])
 *   applyEdits(ed, table, cols, edits, { label, verb }) → { changed, same, skipped, guids, ids }   one undo step
 *   checkEdits(ed, table, edits) → { cells, elements, skipped }   what applyEdits would do, writing nothing
 *   textColumns(table, ids) · replaceEdits(table, rows, cols, { find, replace, colIds, matchCase, whole }) → { edits, cells, elements, skipped }
 *   exportTable(table, rows, cols) → { head, kinds, rows }   for tableToCsv / tableToXlsx; GlobalId first, read back by the round trip
 *   readColumns(raw) / withColumns(map, name, cols) → remembered columns per search set (localStorage "bimcraft.searchsets.columns")
 */
import { propsTable } from './props-sheet.js';
import { planChanges, applyChanges } from './props-sheet.js';
import { ids as idsOf, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { isPinned } from './pin-core.js';
import { readCells, editCells, CELL_COLS, SIZE_COLS } from './find-table-cells.js';   // MW.558: material and sizes
import { fmtLen, parseLen, getDisplayUnits, lenMark } from './model-units.js';
import { objectUnits } from './object-units.js';   // 0.13 MU.3: units per object

export const COLUMNS_KEY = 'bimcraft.searchsets.columns';
export const DEFAULT_COLUMNS = ['Name', 'Type', 'Storey', 'Mark'];
const FIXED = { Kind: 'cls', Name: 'name', Mark: 'mark', Type: 'type', Storey: 'level' };   // the column id is the file's head word
const MAX_COLS = 60;

const text = (v) => (v === true ? 'TRUE' : v === false ? 'FALSE' : v === null || v === undefined ? '' : String(v));

const clean = (s, n = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cn = (l) => String(l?.constructor?.name || '');

/** The material of each element named by GlobalId (its own, else its type's): the name of a material, or of a layer set / constituent set / profile set; several layers read "A, B". '' when none. */
export function materialsOf(ed, guids) {
  const out = new Map();
  try {
    const api = ed.api, mid = ed.mid, line = (id) => { try { return api.GetLine(mid, id, false); } catch (e) { return null; } };
    const list = (n, sub = false) => { try { return [...idsOf(api, mid, n, sub)]; } catch (e) { return []; } };
    const names = (id, d = 0) => {
      const l = id && d < 5 ? line(id) : null;
      if (!l) return [];
      const n = cn(l);
      if (/LAYERSETUSAGE$/i.test(n)) return names(l.ForLayerSet?.value, d + 1);
      if (/LAYERSET$/i.test(n)) return (l.MaterialLayers || []).flatMap((h) => names(h.value, d + 1));
      if (/LAYER$/i.test(n)) return names(l.Material?.value, d + 1);
      if (/PROFILESETUSAGE$/i.test(n)) return names(l.ForProfileSet?.value, d + 1);
      if (/PROFILESET$/i.test(n)) { const m = (l.MaterialProfiles || []).flatMap((h) => names(h.value, d + 1)); return m.length ? m : [clean(val(l.Name))].filter(Boolean); }
      if (/PROFILE$/i.test(n)) return names(l.Material?.value, d + 1);
      if (/CONSTITUENTSET$/i.test(n)) return (l.MaterialConstituents || []).flatMap((h) => names(h.value, d + 1));
      if (/CONSTITUENT$/i.test(n)) return names(l.Material?.value, d + 1);
      if (/LIST$/i.test(n)) return (l.Materials || []).flatMap((h) => names(h.value, d + 1));
      return [clean(val(l.Name))].filter(Boolean);
    };
    const own = new Map(), typeOf = new Map();
    for (const rid of list('IFCRELASSOCIATESMATERIAL')) { const r = line(rid), m = r?.RelatingMaterial?.value; if (m) for (const h of r.RelatedObjects || []) if (!own.has(h.value)) own.set(h.value, m); }
    for (const rid of list('IFCRELDEFINESBYTYPE')) { const r = line(rid), ty = r?.RelatingType?.value; if (ty) for (const h of r.RelatedObjects || []) typeOf.set(h.value, ty); }
    const byGuid = new Map();
    for (const id of list('IFCPRODUCT', true)) { const g = val(line(id)?.GlobalId); if (g) byGuid.set(String(g), id); }
    for (const g of new Set(guids)) {
      const id = byGuid.get(g);
      if (id === undefined) continue;
      const m = own.get(id) ?? own.get(typeOf.get(id));
      const n = m ? [...new Set(names(m))].join(', ') : '';
      if (n) out.set(g, clean(n, 200));
    }
  } catch (e) { /* a model that cannot be read for materials: the column is empty */ }
  return out;
}
const pinnedAmong = (ed, guids) => {
  const out = new Set();
  try { const w = new ModelWriter(ed.W, ed.api, ed.mid); for (const g of new Set(guids)) { const id = w.productByGuid(g); if (id !== null && id !== undefined && isPinned(w, id)) out.add(g); } } catch (e) { /* none */ }
  return out;
};

/**
 * The table of what was found. `foreign` = [{ ed, guids, name, linked }]: elements of other models of the scene (shown, never changed): each row carries
 * lock 'linked' (a linked model) or 'model' (another open model) and the model's name, and its cells are gray with that reason.
 * A Material column sits after Level, and the Size columns (mm in `mm`, shown in the project's units) follow it where any element has
 * that size; a pinned element's row says so (`pinned`).
 */
export function buildTable(ed, guids, { foreign = [], units = getDisplayUnits() } = {}) {
  const t = propsTable(ed, guids, { maxColumns: 2000 });
  const mats = materialsOf(ed, guids), pins = pinnedAmong(ed, guids);
  let cells = new Map();
  try { cells = readCells(ed, guids); } catch (e) { console.error(e); }
  const mat = { id: 'Material', fixed: 'material', kind: 'text', ro: '' };
  let cols = t.head.slice(1).map((h, i) => ({ id: h, fixed: FIXED[h] || null, kind: t.kinds[i + 1] || 'text', ro: FIXED[h] && h !== 'Name' && h !== 'Mark' ? 'readonly' : t.kinds[i + 1] === 'read only' ? 'readonly' : '' }));   // i18n-ignore: column kind value compared in code, not shown
  // 0.13 MU.3: an element's sizes are written in its own units. In a table that mixes units every size then says its unit, so a
  // value copied to another row is read the same
  let own = new Map();
  try { own = objectUnits(new ModelWriter(ed.W, ed.api, ed.mid)).byGuid; } catch (e) { console.error(e); }
  const mixed = t.rows.some((r) => (own.get(r[0]) || units) !== units);
  const sizeText = (guid, mm) => (mixed ? lenMark(mm, own.get(guid) || units) : fmtLen(mm, units));
  const nFixed = cols.filter((c) => c.fixed).length;
  cols = cols.filter((c) => c.id !== 'Material');
  const sizeCols = SIZE_COLS.filter((id) => [...cells.values()].some((c) => c.size[id])).map((id) => ({ id, fixed: id.toLowerCase(), kind: 'text', ro: '', size: true }));
  cols = cols.filter((c) => !SIZE_COLS.includes(c.id));
  cols.splice(nFixed, 0, mat, ...sizeCols);
  const rows = t.rows.map((r) => {
    const c = cells.get(r[0]), why = {}, mm = {};
    const v = { ...Object.fromEntries(t.head.slice(1).map((h, i) => [h, r[i + 1]])), Material: c?.mat.text || mats.get(r[0]) || '' };
    if (c?.mat.why) why.Material = c.mat.why;
    for (const { id } of sizeCols) {
      const s = c?.size[id];
      v[id] = s && s.mm !== null ? sizeText(r[0], s.mm) : '';
      mm[id] = s && s.mm !== null ? s.mm : null;
      if (!s) why[id] = 'nosize'; else if (s.why) why[id] = s.why;
    }
    return { guid: r[0], pinned: pins.has(r[0]), v, why, mm };
  });
  const have = new Set(cols.map((c) => c.id));
  for (const f of foreign) {
    if (!f?.ed || !f.guids?.length) continue;
    let sub;
    try { sub = buildTable(f.ed, f.guids, { units }); } catch (e) { continue; }
    for (const c of sub.cols) if (!have.has(c.id)) { have.add(c.id); cols.push({ ...c, ro: CELL_COLS.includes(c.id) ? '' : 'readonly' }); }
    for (const r of sub.rows) rows.push({ guid: 'm:' + (f.name || '') + ':' + r.guid, of: r.guid, lock: f.linked ? 'linked' : 'model', modelName: f.name || '', pinned: false, v: r.v, mm: r.mm });
  }
  return { cols, rows, count: rows.length, left: t.left, units };
}

export function pickColumns(table, wanted) {
  const have = new Set(table.cols.map((c) => c.id));
  const list = (Array.isArray(wanted) ? wanted : []).filter((id, i, a) => have.has(id) && a.indexOf(id) === i).slice(0, MAX_COLS);
  return list.length ? list : DEFAULT_COLUMNS.filter((id) => have.has(id));
}

/** { ok: true } or { ok: false, why } : why is a key suffix of findtable.why.* (linked and model: the element is in another model; readonly; or why one material or size cell cannot be typed). */
export function cellState(table, colId, row = null) {
  if (row?.lock) return { ok: false, why: row.lock };
  const c = table.cols.find((x) => x.id === colId);
  if (c && !c.ro && row?.why?.[colId]) return { ok: false, why: row.why[colId] };
  return c && !c.ro ? { ok: true } : { ok: false, why: c?.why || 'readonly' };
}

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null; };
const cmp = (a, b) => { const x = num(a), y = num(b); return x !== null && y !== null ? x - y : text(a).localeCompare(text(b), undefined, { numeric: true, sensitivity: 'base' }); };

export function sortRows(rows, colId, dir = 1) {
  if (!colId) return rows.slice();
  const at = (r) => (r.mm && colId in r.mm ? r.mm[colId] ?? '' : r.v[colId]);   // sizes sort by their length, not their text
  return rows.map((r, i) => [r, i]).sort((a, b) => dir * cmp(at(a[0]), at(b[0])) || a[1] - b[1]).map((x) => x[0]);
}

/** One filter box: plain words = contains; =x is; !x is not; <n > <= >= for numbers. */
export function matches(value, query) {
  const q = String(query ?? '').trim();
  if (!q) return true;
  const s = text(value).trim().toLowerCase(), m = /^(<=|>=|<|>|=|!)\s*(.*)$/.exec(q);
  if (!m) return s.includes(q.toLowerCase());
  const [, op, rest] = m, w = rest.trim().toLowerCase();
  if (op === '=') return num(s) !== null && num(w) !== null ? num(s) === num(w) : s === w;
  if (op === '!') return num(s) !== null && num(w) !== null ? num(s) !== num(w) : s !== w;
  const a = num(s), b = num(w);
  if (a === null || b === null) return false;
  return op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
}
export function filterRows(rows, filters = {}, units = getDisplayUnits()) {
  const act = Object.entries(filters).filter(([, q]) => String(q ?? '').trim() !== '');
  // a size compared (<, >, =): the typed length against the element's, in any unit
  const one = (r, id, q) => {
    const m = r.mm && id in r.mm ? /^\s*(<=|>=|<|>|=)\s*(.+)$/.exec(q) : null, want = m ? parseLen(m[2], units, { math: false }) : NaN;
    return Number.isFinite(want) && r.mm[id] !== null ? matches(Math.round(r.mm[id] * 10) / 10, m[1] + (Math.round(want * 10) / 10)) : matches(r.v[id], q);
  };
  return act.length ? rows.filter((r) => act.every(([id, q]) => one(r, id, q))) : rows;
}

export function fillDown(rows, colId, from, to) {
  const src = rows[from];
  if (!src) return [];
  const edits = [];
  for (let i = from + 1; i <= to && i < rows.length; i++) edits.push({ guid: rows[i].guid, colId, value: text(src.v[colId]) });
  return edits;
}

export function pasteEdits(rows, cols, at, block) {
  const lines = String(block ?? '').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').slice(0, 5000).map((l) => l.split('\t'));
  const edits = [];
  lines.forEach((cells, i) => cells.slice(0, 80).forEach((value, k) => {
    const row = rows[at[0] + i], col = cols[at[1] + k];
    if (row && col) edits.push({ guid: row.guid, colId: col, value });
  }));
  return edits;
}

/** The edits as the file the round trip reads: the edited columns for the edited elements, every other cell as it is now. */
function fileOf(table, edits) {
  const colIds = [...new Set(edits.map((e) => e.colId))];
  const by = new Map();
  for (const e of edits) { if (!by.has(e.guid)) by.set(e.guid, new Map()); by.get(e.guid).set(e.colId, e.value); }   // the last edit of a cell wins
  const rows = [];
  for (const r of table.rows) {
    const mine = by.get(r.guid);
    if (mine) rows.push([r.guid, ...colIds.map((c) => (mine.has(c) ? String(mine.get(c) ?? '').trim() : text(r.v[c])))]);
  }
  return { head: ['GlobalId', ...colIds], kinds: ['read only', ...colIds.map((c) => table.cols.find((x) => x.id === c)?.kind || 'text')], rows, guidCol: 0, delimiter: '' };   // i18n-ignore: column kind value compared in code, not shown
}

/** What the writer would do with these edits, by the property sheet's planner and the cells' own: nothing is written. */
function planEdits(ed, table, edits, scope) {
  const readonly = new Map(table.cols.filter((c) => c.ro).map((c) => [c.id, c.why || 'readonly']));
  const locked = new Map(table.rows.filter((r) => r.lock).map((r) => [r.guid, r.lock]));
  const ro = edits.filter((e) => locked.has(e.guid) || readonly.has(e.colId)).map((e) => ({ guid: e.guid, column: e.colId, reason: locked.get(e.guid) || readonly.get(e.colId) }));
  const ok = edits.filter((e) => !locked.has(e.guid) && !readonly.has(e.colId));
  if (!ok.length) return { ro, ok, plan: { changes: [], same: 0, skipped: [], elements: 0 } };
  const cell = ok.filter((e) => CELL_COLS.includes(e.colId)), plain = ok.filter((e) => !CELL_COLS.includes(e.colId));
  const plan = plain.length ? planChanges(ed, fileOf(table, plain)) : { changes: [], same: 0, skipped: [], elements: 0 };
  if (plain.length) {   // the file has one line per element with every edited column: only the cells that were edited count
    const want = new Set(plain.map((e) => e.guid + '\n' + e.colId)), mine = (x) => want.has(x.guid + '\n' + x.column);
    plan.changes = plan.changes.filter(mine);
    plan.skipped = plan.skipped.filter((x) => !x.column || mine(x));
    plan.same = Math.max(0, want.size - plan.changes.length - plan.skipped.length);
  }
  if (cell.length) {
    const c = editCells(ed, cell, { units: table.units, scope });
    if (c.ask) return { ro, ok, plan, ask: c.ask };
    plan.changes.push(...c.changes); plan.cellOps = c.ops; plan.same += c.same; plan.skipped.push(...c.skipped);
  }
  return { ro, ok, plan };
}

/**
 * Plan, then write all as ONE change (one Undo). Cells that cannot be written come back in `skipped` with their reasons. When a
 * material or a size belongs to a type that other elements share and no `scope` is given, nothing is written and `ask` comes back.
 */
export function applyEdits(ed, table, edits, { label = '', verb = '', scope = null } = {}) {
  const { ro, ok, plan, ask } = planEdits(ed, table, edits, scope);
  if (ask) return { ask, changed: 0, same: 0, skipped: [], guids: [], ids: [] };
  if (!ok.length) return { changed: 0, same: 0, skipped: ro, guids: [], ids: [] };
  const done = plan.changes.length ? applyChanges(ed, plan, { label, verb }) : { guids: [], ids: [], values: 0, failed: [] };
  return { changed: done.values, same: plan.same, skipped: [...ro, ...plan.skipped, ...(done.failed || [])], guids: done.guids, ids: done.ids, changes: plan.changes };
}

/** What applyEdits would change, without writing: { cells, elements, skipped: [{ guid, column, reason }] }. */
export function checkEdits(ed, table, edits) {
  if (!edits.length) return { cells: 0, elements: 0, skipped: [] };
  const { ro, plan } = planEdits(ed, table, edits, 'element');
  return { cells: plan.changes.length, elements: new Set(plan.changes.map((c) => c.guid)).size, skipped: [...ro, ...plan.skipped] };
}

/** The columns of those given that hold text (Name, Mark, Material, text properties): the ones Replace works in. */
export function textColumns(table, ids) {
  return ids.filter((id) => {
    const c = table.cols.find((x) => x.id === id);
    if (!c || c.size) return false;
    if (c.fixed) return c.fixed === 'name' || c.fixed === 'mark' || c.fixed === 'material';
    return !c.ro && c.kind === 'text';
  });
}

/** Lower case that keeps every character's place, so a position in it is the same position in the text. */
const fold = (s) => Array.from(s, (ch) => { const l = ch.toLowerCase(); return l.length === ch.length ? l : ch; }).join('');

/** Every `find` in `value` as plain text replaced by `replace` (never a pattern); null when there is none. */
export function replaceText(value, find, replace, { matchCase = false, whole = false } = {}) {
  if (!find) return null;
  const hay = matchCase ? value : fold(value), needle = matchCase ? find : fold(find);
  if (whole) return hay === needle ? replace : null;
  let out = '', from = 0;
  for (let p = hay.indexOf(needle); p !== -1; p = hay.indexOf(needle, from)) { out += value.slice(from, p) + replace; from = p + needle.length; }
  return from ? out + value.slice(from) : null;
}

/**
 * Find and replace over the rows as given (filtered and sorted), in `colIds` (else every text column among `cols`).
 * → { edits, cells, elements, skipped: [{ why, n }] }. A matching cell that cannot be typed in (gray, or of a pinned element) is
 * counted under its reason; a cell the replacement leaves as it was is no edit (spaces at the ends are dropped, as when typed).
 */
export function replaceEdits(table, rows, cols, { find = '', replace = '', colIds = null, matchCase = false, whole = false } = {}) {
  const use = textColumns(table, colIds && colIds.length ? colIds : cols);
  const edits = [], why = new Map(), who = new Set();
  for (const r of rows) {
    for (const id of use) {
      const v = r.v[id];
      if (typeof v !== 'string' || !v) continue;
      const next = replaceText(v, String(find), String(replace), { matchCase, whole });
      if (next === null || next.trim() === v.trim()) continue;
      const st = cellState(table, id, r);
      const stop = !st.ok ? st.why : r.pinned ? 'pinned' : '';
      if (stop) { why.set(stop, (why.get(stop) || 0) + 1); continue; }
      edits.push({ guid: r.guid, colId: id, value: next });
      who.add(r.guid);
    }
  }
  return { edits, cells: edits.length, elements: who.size, skipped: [...why].map(([w, n]) => ({ why: w, n })) };
}

/** After a write the rows hold the values as typed (read back from the model on the next build). */
export function exportTable(table, rows, cols) {
  const use = cols.map((id) => table.cols.find((c) => c.id === id)).filter(Boolean);
  return {
    head: ['GlobalId', ...use.map((c) => c.id)],
    kinds: ['read only', ...use.map((c) => (c.ro ? 'read only' : c.kind || 'text'))],   // i18n-ignore: column kind value compared in code, not shown
    rows: rows.map((r) => [r.lock ? '' : r.guid, ...use.map((c) => r.v[c.id] ?? '')]),
  };
}

export function readColumns(raw) {
  let o = raw;
  if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch (e) { return {}; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out = {};
  for (const [k, v] of Object.entries(o).slice(0, 200)) if (Array.isArray(v)) out[k.slice(0, 80)] = v.filter((x) => typeof x === 'string' && x.length <= 300).slice(0, MAX_COLS);
  return out;
}
export const withColumns = (map, name, cols) => ({ ...readColumns(map), [String(name).slice(0, 80)]: cols.slice(0, MAX_COLS) });

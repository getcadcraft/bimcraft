/* SPDX-License-Identifier: Apache-2.0 */
/**
 * schedule-model-cells.js — materials and sizes in the model schedules (MW.860), and the furniture schedule. No DOM:
 * tools/bimcraft-test/schedules-model-test.mjs runs it in Node. It adds nothing of its own to the model: what a cell shows comes
 * from find-table-cells.js readCells, and what typing writes goes through editCells (the Find table's writer), so there is one
 * editor for materials and sizes. Door and window width, height and sill keep their own typing (schedule-cells.js).
 *
 *   MODEL_COLS                      schedule kind → { column id: Find table column }
 *   furnitureSchedule(ed, { t, fmtLen, unit, levels, shapeOf }) → a schedule: placed furniture and casework, one row for each
 *       name, type, level, size and material that are the same, with its count
 *   withModelColumns(all, ed, { t, fmtLen, unit }) → all: the material column (and width and depth for columns and beams) put on
 *       the schedules that are rows of elements. Schedules kept from an earlier reading are copied, never changed.
 *   modelCells(ed, ids) → (source, column id, element ids) → { ok, kind: 'model', column, guids, n } | { ok: false, why, detail } | null
 *   planModel(ed, edits, { units }) → { cellEdits, n, others, ask, changes, skipped }   writes nothing
 */
import { ModelWriter } from './model-write.js';
import { ids as idsOf, val } from './ifc-util.js';
import { readCells, editCells } from './find-table-cells.js';
import { readFamilyElements } from './family-ops.js';
import { familyFor } from './family-model.js';
import { readWalls } from './model-walls.js';
import { hiddenFor } from './design-options.js';
import { objectUnits, lenFor, unitKey, unitOfMark } from './object-units.js';   // 0.13 MU.3: units per object

export const MODEL_COLS = {
  doors: { material: 'Material' },
  windows: { material: 'Material' },
  walls: { thickness: 'Size.Thickness', material: 'Material' },
  floors: { thickness: 'Size.Thickness', material: 'Material' },
  columns: { material: 'Material', width: 'Size.Width', depth: 'Size.Depth' },
  beams: { material: 'Material', width: 'Size.Width', depth: 'Size.Depth' },
  furniture: { width: 'Size.Width', depth: 'Size.Depth', height: 'Size.Height', material: 'Material' },
};
const FURNITURE_CATEGORIES = new Set(['furniture', 'casework']);
const FURNITURE_CLASSES = ['IFCFURNISHINGELEMENT', 'IFCFURNITURE', 'IFCSYSTEMFURNITUREELEMENT'];
const safe = (fn, or) => { try { return fn(); } catch (e) { return or; } };
const guidReader = (ed) => (id) => safe(() => String(val(ed.api.GetLine(ed.mid, id, false)?.GlobalId) || ''), '');

/** One text for several elements: theirs when they agree, else the word for "varies". */
function one(list, t) {
  const set = new Set(list);
  return set.size <= 1 ? [...set][0] || '' : t('sched.varies');
}

export function furnitureSchedule(ed, { t, fmtLen, unit = '', levels = [], shapeOf = null }) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid), line = (id) => safe(() => ed.api.GetLine(ed.mid, id, false), null), guid = guidReader(ed);
  const family = new Map(safe(() => readFamilyElements(w), []).map((x) => [x.id, x]));
  const found = new Set([...family.values()].filter((x) => FURNITURE_CATEGORIES.has(x.category)).map((x) => x.id));
  for (const cls of FURNITURE_CLASSES) for (const id of safe(() => [...idsOf(ed.api, ed.mid, cls, true)], [])) if (!family.has(id)) found.add(id);
  const hidden = safe(() => hiddenFor(w, {}, {}), new Set());   // design options that are not the primary one are left out, as in every schedule
  const list = [...found].filter((id) => !hidden.has(guid(id)));
  // 0.13 MU.3: a piece's sizes are written in its own units; pieces in different units are on different rows
  const own = safe(() => objectUnits(w), null), drawing = unitOfMark(unit), lenOf = lenFor(own, drawing, fmtLen);
  const storeyOf = safe(() => w.storeyOf(), new Map());
  const typeName = new Map();
  if (list.some((id) => !family.has(id))) {
    for (const rid of safe(() => [...idsOf(ed.api, ed.mid, 'IFCRELDEFINESBYTYPE')], [])) {
      const r = line(rid), ty = r?.RelatingType?.value, name = ty ? val(line(ty)?.Name) : '';
      if (name) for (const h of r.RelatedObjects || []) typeName.set(h.value, String(name));
    }
  }
  const cells = safe(() => readCells(ed, list.map(guid)), new Map());
  const shapes = shapeOf ? safe(() => shapeOf(list.filter((id) => !family.has(id))), new Map()) : new Map();
  const fams = new Map();
  const famName = (key) => { if (!fams.has(key)) fams.set(key, safe(() => familyFor(w, key)?.name, '') || key); return fams.get(key); };
  const levelName = (id) => levels.find((l) => l.id === id)?.name || '';
  const levelIx = (id) => { const i = levels.findIndex((l) => l.id === id); return i < 0 ? levels.length : i; };
  const groups = new Map();
  for (const id of list) {
    const l = line(id);
    if (!l) continue;
    const c = cells.get(guid(id)), f = family.get(id), shape = shapes.get(id);
    const size = (col, key) => { const mm = c?.size?.[col]?.mm; if (f && Number.isFinite(mm)) return mm; const s = shape?.[key]; return Number.isFinite(s) ? s : null; };
    const row = {
      name: f ? famName(f.family) : String(val(l.Name) || '').replace(/:\d+$/, ''),
      type: f ? f.size : typeName.get(id) || String(val(l.ObjectType) || ''),
      storey: f ? f.storey : storeyOf.get(id) ?? null,
      w: size('Size.Width', 'w'), d: size('Size.Depth', 'd'), h: size('Size.Height', 'h'),
      material: c?.mat?.text || '',
    };
    const key = JSON.stringify([row.name, row.type, row.storey, ...[row.w, row.d, row.h].map((v) => (v === null ? null : Math.round(v * 10))), row.material, unitKey(own, drawing, id)]);
    if (!groups.has(key)) groups.set(key, { ...row, ids: [] });
    groups.get(key).ids.push(id);
  }
  const by = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const rows = [...groups.values()].sort((a, b) => by(a.name, b.name) || by(a.type, b.type) || levelIx(a.storey) - levelIx(b.storey) || (a.w || 0) - (b.w || 0));
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);
  const L = (mm, ids) => (mm === null ? '' : lenOf(ids)(mm));
  const col = (id, kind = 'text', num = null, role = null, sum = true) => ({ id, kind, num, role, sum });
  const count = rows.reduce((s, r) => s + r.ids.length, 0);
  return {
    title: t('model.sch.furniture'),
    head: [t('sched.furn.name'), t('model.ot.type'), t('model.level'), H(t('model.ot.width')), H(t('sched.furn.depth')), H(t('model.ot.height')), t('sched.col.material'), t('model.sch.count.h')],
    colSpecs: [col('name'), col('type', 'text', null, 'type'), col('level', 'text', null, 'level'), col('width', 'length', 0, null, false), col('depth', 'length', 1, null, false), col('height', 'length', 2, null, false), col('material'), col('count', 'count', 3)],
    rows: rows.map((r) => [r.name, r.type, levelName(r.storey), L(r.w, r.ids), L(r.d, r.ids), L(r.h, r.ids), r.material, String(r.ids.length)]),
    nums: rows.map((r) => [r.w ?? 0, r.d ?? 0, r.h ?? 0, r.ids.length]),
    total: [t('model.sch.total'), '', '', '', '', '', '', String(count)],
    ids: rows.map((r) => r.ids),
  };
}

export function withModelColumns(all, ed, { t, fmtLen, unit = '' }) {
  const kinds = ['doors', 'windows', 'walls', 'floors', 'columns', 'beams'].filter((k) => all[k]?.rows);
  const listOf = (sc, i) => [].concat(sc.ids?.[i] ?? []);
  const guid = guidReader(ed);
  const guidOf = new Map();
  for (const k of kinds) all[k].rows.forEach((r, i) => listOf(all[k], i).forEach((id) => { if (!guidOf.has(id)) guidOf.set(id, guid(id)); }));
  if (!guidOf.size) return all;
  const cells = safe(() => readCells(ed, [...guidOf.values()]), new Map());
  const col = (id) => ({ id, kind: 'text', num: null, role: null, sum: true });
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);
  const lenOf = lenFor(safe(() => objectUnits(new ModelWriter(ed.W, ed.api, ed.mid)), null), unitOfMark(unit), fmtLen);   // 0.13 MU.3
  for (const k of kinds) {
    const sc = all[k];
    const of = (i) => listOf(sc, i).map((id) => cells.get(guidOf.get(id))).filter(Boolean);
    const material = sc.rows.map((r, i) => one(of(i).map((c) => c.mat.text), t));
    const head = [...sc.head], rows = sc.rows.map((r) => [...r]), specs = { ...(sc.colSpecs || {}) };
    let at, note = sc.note || '';
    if (k === 'columns' || k === 'beams') {
      // their own Material column says the structural material; it now says the element's material, and the weight keeps the section's
      at = head.indexOf(t('struct.sch.material'));
      if (at < 0) continue;
      rows.forEach((r, i) => { if (material[i]) r[at] = material[i]; });
      specs[at] = col('material');
      for (const [id, find, label] of [['width', 'Size.Width', t('model.ot.width')], ['depth', 'Size.Depth', t('sched.furn.depth')]]) {
        specs[head.length] = col(id);
        head.push(H(label));
        rows.forEach((r, i) => { const f = lenOf(listOf(sc, i)); r.push(one(of(i).map((c) => { const s = c.size[find]; return s && s.mm !== null ? f(s.mm) : ''; }), t)); });
      }
      note = [note, t('sched.model.structnote')].filter(Boolean).join(' ');
    } else {
      specs[head.length] = col('material');
      head.push(t('sched.col.material'));
      rows.forEach((r, i) => r.push(material[i]));
    }
    const pad = (row) => [...row, ...Array(Math.max(0, head.length - row.length)).fill('')];
    const next = { ...sc, head, rows, colSpecs: specs, ...(note ? { note } : {}) };
    if (sc.total) next.total = k === 'doors' || k === 'windows' ? sc.total : pad(sc.total);
    if (sc.csvHead) { const tail = sc.csvRows.slice(sc.rows.length + (sc.total ? 1 : 0)); next.csvHead = head; next.csvRows = [...rows, ...(sc.total ? [pad(sc.total)] : []), ...tail.map(pad)]; }
    // MW.1147: the walls row worked out again for some of its walls (model-schedule.js `part`) keeps working: its Material cell is read from those walls
    if (typeof sc.part === 'function' && k === 'walls') {
      const matAt = head.length - 1;
      Object.defineProperty(next, 'part', { enumerable: false, configurable: true, writable: true, value: (i, ids) => { const p = sc.part(i, ids); const cells2 = p.cells.slice(); cells2[matAt] = one(ids.map((id) => cells.get(guidOf.get(id))).filter(Boolean).map((c) => c.mat.text), t); return { ...p, cells: cells2 }; } });
    }
    all[k] = next;
  }
  return all;
}

export function modelCells(ed, ids) {
  const guid = guidReader(ed);
  const guidOf = new Map([...new Set(ids)].map((id) => [id, guid(id)]));
  const cells = guidOf.size ? safe(() => readCells(ed, [...guidOf.values()]), new Map()) : new Map();
  return (source, colId, list) => {
    const column = MODEL_COLS[source]?.[colId];
    if (!column) return null;
    if (!list?.length) return { ok: false, why: 'none' };
    const guids = [];
    for (const id of list) {
      const c = cells.get(guidOf.get(id));
      if (!c) return { ok: false, why: 'foreign' };
      const why = column === 'Material' ? c.mat.why : c.size[column] ? c.size[column].why : 'nosize';
      if (why) return { ok: false, why: 'fixed', detail: why };
      guids.push(guidOf.get(id));
    }
    return { ok: true, kind: 'model', column, guids, n: guids.length };
  };
}

/** Every element a type-wide write of these cells would reach: the edited ones and the others that share the type or size. */
function reachOf(ed, cellEdits) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const out = new Set(cellEdits.map((e) => e.guid));
  const cells = readCells(ed, [...out]);
  let walls = null, fams = null;
  for (const e of cellEdits) {
    const c = cells.get(e.guid);
    if (!c) continue;
    if (e.colId === 'Material') { if (c.mat.from === 'type') for (const g of c.mat.peers) out.add(g); continue; }
    if (e.colId === 'Size.Thickness') {
      walls = walls || safe(() => readWalls(w), []);
      const me = walls.find((x) => x.guid === e.guid);
      if (me && !String(me.typeKey).startsWith('wall-im-')) for (const x of walls) if (x.typeKey === me.typeKey) out.add(x.guid);
      continue;
    }
    fams = fams || safe(() => readFamilyElements(w), []);
    const me = fams.find((x) => x.guid === e.guid);
    const p = me && safe(() => familyFor(w, me.family)?.params?.find((q) => q.key === e.colId.slice(5)), null);
    if (p && !p.instance) for (const x of fams) if (x.typeId === me.typeId) out.add(x.guid);
  }
  return out;
}

/** What typing these cells would do: how many elements the rows stand for, how many more share their types, and what is refused. */
export function planModel(ed, edits, { units }) {
  const cellEdits = edits.flatMap((e) => e.guids.map((guid) => ({ guid, colId: e.column, value: e.value })));
  let plan = editCells(ed, cellEdits, { units });
  const ask = plan.ask;
  let others = 0;
  if (ask) {
    plan = editCells(ed, cellEdits, { units, scope: 'type' });
    const mine = new Set(cellEdits.map((e) => e.guid));
    const changing = new Set(plan.changes.map((c) => c.column + '\n' + c.guid));
    others = [...reachOf(ed, cellEdits.filter((e) => changing.has(e.colId + '\n' + e.guid)))].filter((g) => !mine.has(g)).length;
  }
  return { cellEdits, n: new Set(plan.changes.map((c) => c.guid)).size, others, ask, changes: plan.changes.length, skipped: plan.skipped };
}

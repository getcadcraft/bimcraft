/* SPDX-License-Identifier: Apache-2.0 */
/**
 * props-sheet.js — element properties out to a spreadsheet and back (MW.218). No DOM: tools/bimcraft-test/props-sheet-test.mjs
 * (node bin/test-bimcraft.mjs --props-sheet) runs it in Node. props-sheet-ui.js is the two commands and the report.
 *
 *   kindsOf(ed) → [{ cls ('IfcDoor'), guids }]           the kinds the model holds, for the pick when nothing is selected
 *   propsTable(ed, guids) → { head, kinds, rows, left, count }
 *       one row per element: GlobalId, Kind, Name, Mark, Type, Storey, then one column 'Set.Property' per property found on any
 *       of them (set order, then name order); `kinds` is the second header row: 'read only' | 'text' | 'number' | 'yes-no';
 *       `left` names the property columns past MAX_COLUMNS. Numbers are the file's own numbers (no rounding, no unit change).
 *   tableToCsv(table) → text with a BOM · tableToXlsx(table) → Promise<Uint8Array>
 *   readPropsTable(bytes | string, fileName) → Promise<{ head, rows: [[text]], guidCol, delimiter }>   throws { code: 'noguid' }
 *   planChanges(ed, file) → { changes, same, skipped: [{ reason, guid, name, column, value }], elements }   writes nothing
 *   applyChanges(ed, plan, { label, verb }) → { values, elements, ids, guids }                          ONE undo step
 *
 * MW.558: columns 'Material' and 'Size.Height' / 'Size.Thickness' / 'Size.Width' / 'Size.Depth' (as Find's table writes them out) go
 * through find-table-cells.js, the model operations Properties uses, in the same undo step; a value that belongs to a shared type is
 * changed for the named elements only. Lengths are read in the project's units (`units`).
 * GlobalId is the only key: never the row number or the name. An empty cell never deletes a value. A value an element takes
 * from its type is written to the element itself, never to the type. Name and Mark (the Tag attribute) can change; GlobalId,
 * Kind, Type, Storey, quantities, lists, enumerations and the building tools' own CadCraft_ sets are read only.
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { tableCsv } from './ifc-qto.js';
import { readCsv, readXlsx } from './interop/tabular.js';
import { writeXlsx } from './tables/xlsx.js';
import { readProjectDefs, checkValue, appliesTo, TAGS_PSET } from './tags.js';
import { editCells, runOps, CELL_COLS } from './find-table-cells.js';   // MW.558

export const FIXED = ['GlobalId', 'Kind', 'Name', 'Mark', 'Type', 'Storey'];
export const MAX_COLUMNS = 400;
export const MAX_ELEMENTS = 20000;
const ATTR_OF = { name: ['Name', 'IFCLABEL'], mark: ['Tag', 'IFCIDENTIFIER'] };
/** Standard text properties offered as empty columns, so a first fire rating can be typed in. */
const OFFER = {
  IfcDoor: ['Pset_DoorCommon', ['FireRating', 'AcousticRating']], IfcWindow: ['Pset_WindowCommon', ['FireRating', 'AcousticRating']],
  IfcWall: ['Pset_WallCommon', ['FireRating', 'AcousticRating']], IfcSlab: ['Pset_SlabCommon', ['FireRating', 'AcousticRating']],
};
/** Standard sets any element may carry. */
const GENERIC = new Set(['Pset_ManufacturerTypeInformation', 'Pset_ManufacturerOccurrence', 'Pset_Warranty', 'Pset_Condition', 'Pset_ServiceLife', 'Pset_EnvironmentalImpactIndicators']);
const SKIP_CLASS = /^Ifc(OpeningElement|OpeningStandardCase|VoidingFeature|ProjectionElement|VirtualElement)$/;

const baseClass = (c) => c.replace(/(StandardCase|ElementedCase)$/, '');
const classOf = (api, mid, line) => String(line?.constructor?.name || api.GetNameFromTypeCode(line?.type) || '');
const textOf = (v) => (v === null || v === undefined ? '' : String(v?.value ?? v));
const kindOfType = (type) => (/BOOLEAN|LOGICAL/.test(type) ? 'yes-no' : type !== 'IFCDESCRIPTIVEMEASURE' && /REAL|INTEGER|MEASURE|NUMERIC|COUNT|RATIO|TIMESTAMP/.test(type) ? 'number' : 'text');
const isInternal = (set) => set.startsWith('CadCraft_') && set !== TAGS_PSET;
const colName = (set, prop) => set + '.' + prop;

/** A property line as { name, id, value, type, ro: '' | 'quantity' | 'readonly' }. */
function propOf(p, quantity) {
  const name = textOf(p.Name);
  if (quantity) {
    const v = p.LengthValue ?? p.AreaValue ?? p.VolumeValue ?? p.CountValue ?? p.WeightValue ?? p.TimeValue;
    return { name, value: v === null || v === undefined ? null : Number(v.value ?? v), type: 'IFCREAL', ro: 'quantity' };
  }
  if (p.NominalValue === undefined) {
    const list = p.EnumerationValues ?? p.ListValues;
    return { name, value: Array.isArray(list) ? list.map(textOf).join(', ') : null, type: 'IFCLABEL', ro: 'readonly' };
  }
  const n = p.NominalValue;
  if (n === null) return { name, value: null, type: '', ro: '' };
  if (Array.isArray(n) || Array.isArray(n.value)) return { name, value: [].concat(n.value ?? n).map(textOf).join(', '), type: 'IFCLABEL', ro: 'readonly' };
  const type = String(n.name || 'IFCLABEL').toUpperCase(), kind = kindOfType(type);
  let value = n.value ?? null;
  if (value !== null && kind === 'yes-no') value = value === true || value === 'T' || value === '.T.' ? true : value === false || value === 'F' || value === '.F.' ? false : null;
  else if (value !== null && kind === 'number') value = Number(value);
  else if (value !== null) value = String(value);
  return { name, value, type, ro: '' };
}

/** Everything the table needs, read in one pass over the model's relations. */
function readModel(ed) {
  const api = ed.api, mid = ed.mid;
  const cache = new Map();
  const get = (id) => { if (!cache.has(id)) { let l = null; try { l = api.GetLine(mid, id, false); } catch (e) { l = null; } cache.set(id, l); } return cache.get(id); };
  const list = (name, sub = false) => { try { return [...ids(api, mid, name, sub)]; } catch (e) { return []; } };
  const byGuid = new Map();
  for (const id of list('IFCPRODUCT', true)) { const l = get(id); const g = textOf(l?.GlobalId); if (g) byGuid.set(g, id); }
  const own = new Map(), typeOf = new Map(), parent = new Map();
  for (const rid of list('IFCRELDEFINESBYPROPERTIES')) {
    const r = get(rid), def = r?.RelatingPropertyDefinition?.value;
    if (!def) continue;
    for (const h of r.RelatedObjects || []) { if (!own.has(h.value)) own.set(h.value, []); own.get(h.value).push(def); }
  }
  for (const rid of list('IFCRELDEFINESBYTYPE')) {
    const r = get(rid), ty = r?.RelatingType?.value;
    if (ty) for (const h of r.RelatedObjects || []) typeOf.set(h.value, ty);
  }
  for (const rid of list('IFCRELCONTAINEDINSPATIALSTRUCTURE')) { const r = get(rid); for (const h of r?.RelatedElements || []) parent.set(h.value, r.RelatingStructure?.value); }
  for (const rid of list('IFCRELAGGREGATES')) { const r = get(rid); for (const h of r?.RelatedObjects || []) if (!parent.has(h.value)) parent.set(h.value, r.RelatingObject?.value); }
  const setCache = new Map();
  const setOf = (id) => {
    if (!setCache.has(id)) {
      const s = get(id);
      const quantity = !!s && s.Quantities !== undefined;
      const rows = quantity ? s.Quantities : s?.HasProperties;
      const name = textOf(s?.Name);
      setCache.set(id, name && rows ? { name, quantity, props: rows.map((h) => get(h.value)).filter((p) => p && p.Name).map((p) => propOf(p, quantity || name.startsWith('Qto_'))) } : null);
    }
    return setCache.get(id);
  };
  const infoCache = new Map();
  /** One element: its attributes and 'Set.Property' → { set, prop, value, type, ro, fromType }; the element's own value wins. */
  const info = (id) => {
    if (infoCache.has(id)) return infoCache.get(id);
    const l = get(id), cls = classOf(api, mid, l);
    const ty = typeOf.has(id) ? get(typeOf.get(id)) : null;
    const props = new Map();
    const take = (setId, fromType) => {
      const s = setOf(setId);
      if (!s) return;
      for (const p of s.props) { const k = colName(s.name, p.name); if (!props.has(k)) props.set(k, { set: s.name, prop: p.name, value: p.value, type: p.type, ro: p.ro || (isInternal(s.name) ? 'readonly' : ''), fromType }); }
    };
    for (const d of own.get(id) || []) take(d, false);
    for (const h of ty?.HasPropertySets || []) take(h.value, true);
    let storey = '', up = parent.get(id);
    for (let i = 0; up && i < 12; i++) { const u = get(up); if (classOf(api, mid, u) === 'IfcBuildingStorey') { storey = textOf(u.Name); break; } up = parent.get(up); }
    const out = { id, cls, guid: textOf(l?.GlobalId), name: textOf(l?.Name), mark: textOf(l?.Tag), hasMark: !!l && 'Tag' in l, typeName: textOf(ty?.Name), storey, props };
    infoCache.set(id, out);
    return out;
  };
  /** The IFC type a property of this name has anywhere in the model, and the sets each class carries. */
  let seen = null;
  const known = () => {
    if (seen) return seen;
    seen = { types: new Map(), sets: new Set(), names: new Map() };
    for (const id of byGuid.values()) {
      const i = info(id), cls = baseClass(i.cls);
      for (const [k, p] of i.props) { if (!seen.names.has(k)) seen.names.set(k, p); if (p.type && !p.ro && !seen.types.has(k)) seen.types.set(k, p.type); seen.sets.add(cls + '|' + p.set); }
    }
    return seen;
  };
  return { get, list, byGuid, info, known };
}

/** The kinds of element (and rooms) the model holds: [{ cls, guids }], the most numerous first. */
export function kindsOf(ed) {
  const api = ed.api, mid = ed.mid, by = new Map();
  for (const root of ['IFCELEMENT', 'IFCSPACE']) {
    let list = [];
    try { list = [...ids(api, mid, root, true)]; } catch (e) { list = []; }
    for (const id of list) {
      const l = api.GetLine(mid, id, false), c = classOf(api, mid, l), g = textOf(l?.GlobalId);
      if (!g || SKIP_CLASS.test(c)) continue;
      const k = baseClass(c);
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(g);
    }
  }
  return [...by].map(([cls, guids]) => ({ cls, guids })).sort((a, b) => b.guids.length - a.guids.length || a.cls.localeCompare(b.cls));
}

const order = (a, b) => a.localeCompare(b, 'en', { numeric: true });

// i18n-ignore-start: the words of the file's second header row are file content, read back as written
export function propsTable(ed, guids, { maxColumns = MAX_COLUMNS } = {}) {
  const m = readModel(ed);
  const rows = [...new Set(guids)].slice(0, MAX_ELEMENTS).map((g) => m.byGuid.get(g)).filter((id) => id !== undefined).map((id) => m.info(id));
  const cols = new Map();   // 'Set.Property' → { set, prop, kind, ro }
  for (const i of rows) for (const [k, p] of i.props) {
    const kind = p.ro ? 'read only' : p.type ? kindOfType(p.type) : '';
    const c = cols.get(k);
    if (!c) cols.set(k, { set: p.set, prop: p.prop, kind });
    else if (!c.kind || c.kind === kind) c.kind = kind;
    else if (kind && c.kind !== 'read only') c.kind = kind === 'read only' ? 'read only' : 'text';   // mixed types: each cell is checked against its own element
  }
  for (const i of rows) {
    const offer = OFFER[baseClass(i.cls)];
    if (offer) for (const prop of offer[1]) if (!cols.has(colName(offer[0], prop))) cols.set(colName(offer[0], prop), { set: offer[0], prop, kind: 'text' });
  }
  const sorted = [...cols].sort((a, b) => order(a[1].set, b[1].set) || order(a[1].prop, b[1].prop));
  const used = sorted.slice(0, maxColumns);
  return {
    head: [...FIXED, ...used.map(([k]) => k)],
    kinds: ['read only', 'read only', 'text', 'text', 'read only', 'read only', ...used.map(([, c]) => c.kind || 'text')],
    rows: rows.map((i) => [i.guid, i.cls, i.name, i.mark, i.typeName, i.storey, ...used.map(([k]) => i.props.get(k)?.value ?? '')]),
    left: sorted.slice(maxColumns).map(([k]) => k),
    count: rows.length,
  };
}

// i18n-ignore-end
const cellText = (v) => (v === true ? 'TRUE' : v === false ? 'FALSE' : String(v ?? ''));
export const tableToCsv = (t) => '﻿' + tableCsv(t.head, [t.kinds, ...t.rows.map((r) => r.map(cellText))]);
export function tableToXlsx(t) {
  const rows = [t.head.map((h) => ({ v: h, s: 'head' })), t.kinds,
    ...t.rows.map((r) => r.map((v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? cellText(v) : v === '' ? null : { v: String(v), s: 'text' })))];
  const cols = t.head.map((h, i) => (i === 0 ? 26 : Math.min(48, Math.max(12, h.length + 2))));
  return writeXlsx([{ name: 'Properties', rows, cols, freeze: 2 }], { title: 'Element properties' });   // i18n-ignore: file content, as the column names
}

const KIND_WORDS = new Set(['read only', 'text', 'number', 'yes-no']);   // i18n-ignore: file content

export async function readPropsTable(input, name = '') {
  const isZip = typeof input !== 'string' && input.length > 3 && input[0] === 0x50 && input[1] === 0x4b;
  let sheets, delimiter = '';
  if (isZip) ({ sheets } = await readXlsx(input));
  else { const c = readCsv(input); delimiter = c.delimiter; sheets = [{ name, rows: c.rows }]; }
  // a CSV written here puts ' before a cell a spreadsheet would run as a formula: taken off again
  const clean = (v) => { let s = String(v ?? ''); if (!isZip && /^'[=+\-@\t\r]/.test(s)) s = s.slice(1); return s.trim(); };
  for (const sheet of sheets) {
    for (let h = 0; h < Math.min(10, sheet.rows.length); h++) {
      const head = Array.from(sheet.rows[h] || [], clean);
      const guidCol = head.findIndex((c) => c.toLowerCase() === 'globalid');
      if (guidCol < 0) continue;
      let rows = sheet.rows.slice(h + 1).map((r) => head.map((_, i) => clean(r?.[i])));
      let kinds = head.map(() => '');
      if (rows.length && KIND_WORDS.has(rows[0][guidCol].toLowerCase())) { kinds = rows[0].map((c) => c.toLowerCase()); rows = rows.slice(1); }
      return { head, kinds, rows: rows.filter((r) => r.some((c) => c !== '')), guidCol, delimiter };
    }
  }
  throw Object.assign(new Error('No GlobalId column'), { code: 'noguid' });   // i18n-ignore: developer error (the UI says it from the code)
}

const same15 = (a, b) => a === b || Number(a.toPrecision(15)) === Number(b.toPrecision(15));   // a spreadsheet keeps 15 digits

/** A cell as the property's IFC type takes it: { value } or { reason }. */
function typed(type, text, delimiter) {
  const kind = kindOfType(type);
  if (kind === 'yes-no') {
    const s = text.toLowerCase();
    if (['true', 'yes', '1'].includes(s)) return { value: true };
    if (['false', 'no', '0'].includes(s)) return { value: false };
    return { reason: 'yesno' };
  }
  if (kind === 'number') {
    // a semicolon CSV comes from a spreadsheet set to a decimal comma
    const s = delimiter === ';' && /^[+-]?\d+,\d+([eE][+-]?\d+)?$/.test(text) ? text.replace(',', '.') : text;
    const n = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? Number(s) : NaN;
    if (!Number.isFinite(n)) return { reason: 'number' };
    if (/INTEGER|COUNT|TIMESTAMP/.test(type) && !Number.isInteger(n)) return { reason: 'whole' };
    return { value: n };
  }
  if (/IFCLABEL|IFCIDENTIFIER/.test(type) && text.length > 255) return { reason: 'toolong' };
  return { value: text };
}
const equals = (old, next) => (typeof next === 'number' && typeof old === 'number' ? same15(old, next) : typeof next === 'string' ? String(old).trim() === next : old === next);

export function planChanges(ed, file, { units } = {}) {
  const m = readModel(ed);
  const out = { changes: [], same: 0, skipped: [], elements: 0 };
  const skip = (reason, extra = {}) => out.skipped.push({ reason, guid: '', name: '', column: '', value: '', ...extra });
  let w = null, defs = null;
  const tagDefs = () => { if (!defs) { w = new ModelWriter(ed.W, ed.api, ed.mid); defs = readProjectDefs(w); } return defs; };
  // what each column is
  const seen = new Set();
  const cols = file.head.map((h, i) => {
    if (i === file.guidCol || h === '') return null;
    const low = h.toLowerCase();
    const fixed = FIXED.find((f) => f.toLowerCase() === low);
    const key = fixed ? low : h;
    if (seen.has(key)) { skip('dupcol', { column: h }); return null; }
    seen.add(key);
    if (fixed) return { i, h: fixed, fixed: low };
    const known = m.known().names.get(h);
    if (known) return { i, h, set: known.set, prop: known.prop };
    if (CELL_COLS.includes(h)) return { i, h, cell: true };   // MW.558: the material and the sizes (a property of that name in the model wins)
    const at = /^(.*?[^.\s])\.(\S.*)$/.exec(h);
    if (!at) { skip('column', { column: h }); return null; }
    return { i, h, set: at[1], prop: at[2] };
  }).filter(Boolean);

  const rowsSeen = new Set(), touched = new Set(), cellEdits = [];
  for (const row of file.rows.slice(0, MAX_ELEMENTS)) {
    const guid = row[file.guidCol];
    const label = row[file.head.findIndex((h) => h.toLowerCase() === 'name')] || '';
    if (!guid) { skip('noguid', { name: label }); continue; }
    if (rowsSeen.has(guid)) { skip('duprow', { guid, name: label }); continue; }
    rowsSeen.add(guid);
    const id = m.byGuid.get(guid);
    if (id === undefined) { skip('nomodel', { guid, name: label }); continue; }
    const el = m.info(id), who = el.name ? el.name + (el.mark ? ' (' + el.mark + ')' : '') : el.mark || el.cls.replace(/^Ifc/, '') + ' ' + guid;   // the mark tells apart doors of one name
    for (const c of cols) {
      const text = row[c.i] ?? '';
      const no = (reason, extra = {}) => skip(reason, { guid, name: who, column: c.h, value: text, ...extra });
      const change = (x) => { out.changes.push({ guid, id, name: who, column: c.h, note: '', ...x }); touched.add(guid); };
      if (c.cell) { cellEdits.push({ guid, colId: c.h, value: text, name: who }); continue; }
      if (c.fixed) {
        const now = { kind: el.cls, name: el.name, mark: el.mark, type: el.typeName, storey: el.storey }[c.fixed];
        const writable = !!ATTR_OF[c.fixed];
        if (text === now.trim()) { if (writable) out.same++; continue; }
        if (!writable) { no('readonly'); continue; }
        if (text === '') { no('empty'); continue; }
        if (c.fixed === 'mark' && !el.hasMark) { no('nomark'); continue; }
        if (text.length > 255) { no('toolong'); continue; }
        change({ attr: ATTR_OF[c.fixed][0], type: ATTR_OF[c.fixed][1], old: now, value: text });
        continue;
      }
      const p = el.props.get(c.h);
      const old = p?.value ?? null;
      if (text === '') { if (old === null || String(old).trim() === '') out.same++; else no('empty'); continue; }
      const quantity = p?.ro === 'quantity' || c.set.startsWith('Qto_');
      const ro = quantity || p?.ro || isInternal(c.set);
      if (ro) {
        const asNow = old !== null && (typeof old === 'number' ? Number.isFinite(Number(text)) && same15(old, Number(text)) : cellText(old).trim().toLowerCase() === text.toLowerCase());
        if (asNow) out.same++; else no(quantity ? 'quantity' : 'readonly');
        continue;
      }
      let type = p?.type || '';
      if (!p) {
        if (c.set.startsWith('Pset_') && !GENERIC.has(c.set)) {
          const cls = baseClass(el.cls);
          if (!c.set.startsWith('Pset_' + cls.slice(3)) && !m.known().sets.has(cls + '|' + c.set)) { no('set'); continue; }
        }
      }
      if (!type) type = m.known().types.get(c.h) || (file.kinds[c.i] === 'number' ? 'IFCREAL' : file.kinds[c.i] === 'yes-no' ? 'IFCBOOLEAN' : text.length > 255 ? 'IFCTEXT' : 'IFCLABEL');
      let next = typed(type, text, file.delimiter);
      if (next.reason) { no(next.reason); continue; }
      if (c.set === TAGS_PSET) {   // a tag keeps its own rules: its kinds of element and its list of values
        const def = tagDefs().find((d) => d.name === c.prop);
        if (def) {
          if (!appliesTo(def, el.cls)) { no('set'); continue; }
          const mm = def.kind === 'length' ? w.unitMm : 1;
          const checked = checkValue(def, typeof next.value === 'number' ? next.value * mm : next.value);
          if (!checked.ok) { no('tag', { why: checked.error }); continue; }
          if (typeof next.value === 'string') next = { value: String(checked.value) };
        }
      }
      if (old !== null && equals(old, next.value)) { out.same++; continue; }
      change({ set: c.set, prop: c.prop, type, old, value: next.value, note: p?.fromType ? 'type' : p ? '' : 'added' });
    }
  }
  if (cellEdits.length) {
    const c = editCells(ed, cellEdits, { units, scope: 'element', imported: true });
    out.changes.push(...c.changes); out.cellOps = c.ops; out.same += c.same; out.skipped.push(...c.skipped);
    for (const x of c.changes) touched.add(x.guid);
  }
  out.elements = touched.size;
  return out;
}

/** The writes, as one journalled change (IfcEditor.modelChange): a shared set or value is copied first, so only the named element changes. */
function writeOp(changes) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const refs = new Map(), shared = new Map(), onType = new Set();
      for (const psid of ids(w.api, w.mid, 'IFCPROPERTYSET')) for (const h of w.api.GetLine(w.mid, psid, false).HasProperties || []) refs.set(h.value, (refs.get(h.value) || 0) + 1);
      for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
        const r = w.api.GetLine(w.mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
        if (d) shared.set(d, (shared.get(d) || 0) + (r.RelatedObjects || []).length);
      }
      let types = [];
      try { types = [...ids(w.api, w.mid, 'IFCTYPEOBJECT', true)]; } catch (e) { types = []; }
      for (const tid of types) for (const h of w.api.GetLine(w.mid, tid, false).HasPropertySets || []) onType.add(h.value);
      const done = new Set(), products = new Map();
      for (const c of changes) {
        if (!products.has(c.guid)) products.set(c.guid, w.productByGuid(c.guid));
        const id = products.get(c.guid);
        if (id === null || id === undefined) throw new Error('No element ' + c.guid);   // i18n-ignore: developer error (the plan was made from this model)
        done.add(id);
        if (c.attr) { const line = w.touch(id); line[c.attr] = w.T(c.type, c.value); w.write(line); continue; }
        const value = w.T(c.type, c.value);
        const mine = w.defs(id).map((d) => ({ d, line: w.api.GetLine(w.mid, d.def, false) })).filter((x) => x.line?.HasProperties && val(x.line.Name) === c.set);
        const holds = (x) => x.line.HasProperties.some((h) => val(w.api.GetLine(w.mid, h.value, false)?.Name) === c.prop);
        const hit = mine.find(holds) || mine[0];
        const make = (p) => w.make('IFCPROPERTYSINGLEVALUE', p ? p.Name : w.T('IFCIDENTIFIER', c.prop), p ? p.Description : null, value, p ? p.Unit : null);
        if (!hit) {
          const pid = make(null);
          const ps = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), w.L(c.set), null, [w.H(pid)]);
          w.relateDef(id, ps);
          refs.set(pid, 1); shared.set(ps, 1);
          continue;
        }
        let psid = hit.d.def;
        if ((shared.get(psid) || 0) > 1 || onType.has(psid)) {   // this element's own copy of the set
          const src = w.api.GetLine(w.mid, psid, false);
          const copy = w.make('IFCPROPERTYSET', w.guid(), w.ownerHistory(), src.Name, src.Description, [...src.HasProperties]);
          for (const h of src.HasProperties) refs.set(h.value, (refs.get(h.value) || 0) + 1);
          const rel = w.touch(hit.d.rel);
          const rest = (rel.RelatedObjects || []).filter((h) => h.value !== id);
          shared.set(psid, (shared.get(psid) || 1) - 1);
          const at = w.defs(id).find((d) => d.def === psid && d.rel === hit.d.rel);
          if (rest.length) { rel.RelatedObjects = rest; w.write(rel); at.rel = w.relate(id, copy); }
          else { rel.RelatingPropertyDefinition = w.H(copy); w.write(rel); }
          at.def = copy; shared.set(copy, 1); psid = copy;
        }
        const set = w.api.GetLine(w.mid, psid, false);
        const h = set.HasProperties.find((x) => val(w.api.GetLine(w.mid, x.value, false)?.Name) === c.prop);
        if (h && (refs.get(h.value) || 0) <= 1) { const p = w.touch(h.value); p.NominalValue = value; w.write(p); continue; }
        const pid = make(h ? w.api.GetLine(w.mid, h.value, false) : null);
        const ps = w.touch(psid);
        ps.HasProperties = h ? ps.HasProperties.map((x) => (x.value === h.value ? w.H(pid) : x)) : [...ps.HasProperties, w.H(pid)];
        w.write(ps);
        refs.set(pid, 1);
        if (h) refs.set(h.value, refs.get(h.value) - 1);
      }
      const list = [...done];
      return { id: list[0], ids: list, made: new Map() };
    });
  };
}

export function applyChanges(ed, plan, { label = 'Properties from spreadsheet', verb = '' } = {}) {   // i18n-ignore: the caller passes the shown words
  if (!plan.changes.length) return { values: 0, elements: 0, ids: [], guids: [], failed: [] };
  const plain = plan.changes.filter((c) => !c.cell), ops = plan.cellOps || [];
  const first = plain.length ? writeOp(plain) : null;
  let r;
  try { r = ed.modelChange(ops.length ? (e) => runOps(e, ops, first) : first, { label, verb }); } catch (e) {
    if (!e.failed?.length) throw e;   // the model refused every one: no undo step, each cell named
    return { values: 0, elements: 0, ids: [], guids: [], failed: e.failed };
  }
  const failed = r.failed || [], lost = new Set(failed.map((f) => f.guid + '\n' + f.column));
  const done = plan.changes.filter((c) => !lost.has(c.guid + '\n' + c.column));
  return { values: done.length, elements: r.ids.length, ids: r.ids, guids: [...new Set(done.map((c) => c.guid))], failed };
}

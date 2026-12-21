/* SPDX-License-Identifier: Apache-2.0 */
/**
 * keynote-table.js: the project's keynote table and the keynote of an element (MW.1093). No DOM: Node runs it
 * (tools/bimcraft-test/keynote-table-test.mjs, node bin/test-bimcraft.mjs --keynotes).
 *
 * The table is the person's own keynote file, kept in the model so it is there again when the model is opened:
 *   property set CadCraft_Keynotes on IfcProject: Table (IfcText, JSON [[key, text], ...] in file order), Format 'cadcraft-keynotes 1', Source (the file's name)
 * An element's keynote is one property of its own set:  CadCraft_Keynote.Key (IfcLabel). Find and Color by property see it as 'p:CadCraft_Keynote.Key'.
 * Nothing is bundled: no keynote text of any standard ships with the app.
 *
 *   readKeynoteTable(w) → { rows: [{ key, text }], source }      untrusted: bad rows dropped, texts cleaned as parseKeynoteFile cleans them
 *   saveKeynoteTableOp(parsed, name) → op                         parsed = parseKeynoteFile's result (its `list`) or { list }; one undo step; no rows removes the set
 *   keynoteOf(w, id) → key | ''                                   the element's keynote as written
 *   keynoteOp(guids, key | null) → op                             one undo step for all; a key must be in the table (the table's own spelling is kept); null clears
 *   keynotesIn(w) → Map(key → count)       keynoteByGuid(w) → Map(guid → key)
 *   findKeynotes(rows, typed, max = 30) → rows                    keys that start with the typed text first, then rows whose key or text hold every typed word
 *   usedOnSheet({ sheet, planMarks, viewMarks, keyOf, rows }) → [key]   the keys of the keynote marks in the views placed on a sheet, in table order, each once
 *   keynoteEntries(keys, rows) → entries for buildLegend (kind 'keynote')
 */
import { MAX_NOTES, MAX_TEXT } from './keynotes.js';
import { ModelWriter } from './model-write.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { productsByGuid, projectId } from './tags.js';

export const TABLE_PSET = 'CadCraft_Keynotes';
export const KEYNOTE_PSET = 'CadCraft_Keynote';
export const TABLE_FORMAT = 'cadcraft-keynotes 1';
export const MAX_KEY = 40, MAX_ELEMENTS = 20000;
export { MAX_NOTES };
const CTRL = /[\u0000-\u001f\u007f]/g;
const clean = (s, n) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const lower = (s) => String(s).toLowerCase();

/** Rows as the table keeps them: [{ key, text }], bad ones dropped, a repeated key (case-blind) once. */
export function cleanRows(list) {
  const out = [], seen = new Set();
  for (const r of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_NOTES) break;
    const a = Array.isArray(r) ? r : r && typeof r === 'object' ? [r.key, r.text] : null;
    if (!a) continue;
    const key = clean(a[0], MAX_KEY), text = clean(a[1], MAX_TEXT);
    if (!key || !text || seen.has(lower(key))) continue;
    seen.add(lower(key));
    out.push({ key, text });
  }
  return out;
}
export const tableJson = (rows) => JSON.stringify(rows.map((r) => [r.key, r.text]));

export function readKeynoteTable(w) {
  const pid = projectId(w);
  if (pid === null) return { rows: [], source: '' };
  const ps = w.readPset(pid, TABLE_PSET);
  if (!ps || !ps.Table) return { rows: [], source: '' };
  let raw = null;
  try { raw = JSON.parse(String(ps.Table)); } catch (e) { raw = null; }
  return { rows: cleanRows(raw), source: clean(ps.Source, 120) };
}

/** Take a whole property set off an element (its relation, set and properties). */
function dropSet(w, id, name) {
  const d = w.defNamed(id, name);
  if (!d) return false;
  const rel = w.api.GetLine(w.mid, d.rel, false);
  if ((rel.RelatedObjects || []).length > 1) {   // shared: only this element leaves it
    const r = w.touch(d.rel); r.RelatedObjects = (r.RelatedObjects || []).filter((h) => h.value !== id); w.write(r);
    w._defs = null;
    return true;
  }
  w.touch(d.rel); deleteLine(w.api, w.mid, d.rel);
  w.touch(d.def); deleteLine(w.api, w.mid, d.def);
  for (const h of d.line.HasProperties || []) { w.touch(h.value); deleteLine(w.api, w.mid, h.value); }
  w._defs = null;
  return true;
}
/** The element's own CadCraft_Keynote set (a set made elsewhere may be shared by several elements: this one leaves it for a copy). */
function ownKeynote(w, id, key) {
  const d = w.defNamed(id, KEYNOTE_PSET);
  if (!d) return;
  let shared = false;
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (r?.RelatingPropertyDefinition?.value === d.def && (rid !== d.rel || (r.RelatedObjects || []).length > 1)) { shared = true; break; }
  }
  if (!shared) return;
  const rel = w.touch(d.rel);
  rel.RelatedObjects = (rel.RelatedObjects || []).filter((h) => h.value !== id);
  w.write(rel);
  w._defs = null;
  w.relateDef(id, w.pset(KEYNOTE_PSET, [['Key', 'IFCLABEL', key]]));
}

const op = (fn) => (ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => fn(w)); };

/** Save the project's keynote table (one undo step). `parsed` is parseKeynoteFile's result or { list }; an empty table removes the set. */
export function saveKeynoteTableOp(parsed, name = '') {
  const rows = cleanRows(parsed && (parsed.list || parsed.rows));
  const source = clean(name, 120);
  return op((w) => {
    const pid = projectId(w);
    if (pid === null) throw fail('model.err.keynote.noproject');
    if (!rows.length) dropSet(w, pid, TABLE_PSET);
    else {
      // the whole table is rewritten: a smaller one must not keep a longer one's text
      w.upsertPset(pid, TABLE_PSET, [['Table', 'IFCTEXT', tableJson(rows)], ['Format', 'IFCLABEL', TABLE_FORMAT], ['Source', 'IFCLABEL', source]]);
    }
    return { id: pid, ids: [pid], made: new Map(), rows: rows.length };
  });
}

export const keynoteOf = (w, id) => clean(w.readPset(id, KEYNOTE_PSET)?.Key, MAX_KEY);

/** Give these elements (by GlobalId) one keynote, or take it off (key null / ''). One undo step. */
export function keynoteOp(guids, key) {
  const list = [...new Set((guids || []).map(String))].slice(0, MAX_ELEMENTS);
  if (!list.length) throw fail('model.err.keynote.nosel');
  const want = key === null || key === undefined ? '' : clean(key, MAX_KEY);
  return op((w) => {
    let use = '';
    if (want) {
      const hit = readKeynoteTable(w).rows.find((r) => lower(r.key) === lower(want));
      if (!hit) throw fail('model.err.keynote.notin', { key: want });
      use = hit.key;
    }
    const byGuid = productsByGuid(w, list), touched = [];
    let set = 0, cleared = 0;
    for (const g of list) {
      const id = byGuid.get(g);
      if (id === undefined) continue;
      if (use) { ownKeynote(w, id, use); w.upsertPset(id, KEYNOTE_PSET, [['Key', 'IFCLABEL', use]]); set++; touched.push(id); }
      else if (dropSet(w, id, KEYNOTE_PSET)) { cleared++; touched.push(id); }
    }
    if (!touched.length && use) throw fail('model.err.keynote.nosel');
    return { id: touched[0] ?? null, ids: touched, made: new Map(), counts: { set, cleared } };
  });
}

/** Every keynote on the elements of the model: Map(key → how many elements). */
export function keynotesIn(w) {
  const out = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const d = r?.RelatingPropertyDefinition?.value;
    if (!d) continue;
    const ps = w.api.GetLine(w.mid, d, false);
    if (val(ps?.Name) !== KEYNOTE_PSET) continue;
    let key = '';
    for (const h of ps.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Key') key = clean(val(p.NominalValue), MAX_KEY); }
    if (key) out.set(key, (out.get(key) || 0) + (r.RelatedObjects || []).length);
  }
  return out;
}

/** The lines to offer for what was typed: keys that start with it first, then rows whose key or text hold every typed word (case-blind). Quick on 5,000 rows. */
export function findKeynotes(rows, typed, max = 30) {
  const q = lower(clean(typed, 80)), out = [];
  const list = rows || [];
  if (!q) return list.slice(0, max);
  const words = q.split(' ');
  const starts = [], holds = [];
  for (const r of list) {
    const k = lower(r.key);
    if (k.startsWith(q)) { starts.push(r); if (starts.length >= max) break; continue; }
    if (holds.length < max) { const hay = k + ' ' + lower(r.text); if (words.every((x) => hay.includes(x))) holds.push(r); }
  }
  out.push(...starts, ...holds);
  return out.slice(0, max);
}

/** The key a sheet view's marks are kept under: a plan 'plan:<level>', a callout, an elevation 'elevation:north', a section 'section:<id>'. */
export const viewKeyOf = (v) => (!v ? '' : v.kind === 'plan' || v.kind === 'rcp' || v.kind === 'callout' || v.kind === 'elevation' || v.kind === 'section' ? v.kind + ':' + v.ref : '');
/** The keynotes marked in the views of a sheet: plan marks (`view` = the key, `ref` names the element) and view marks (`view`, `el`) whose words are the keynote. */
export function usedOnSheet({ sheet, planMarks = [], viewMarks = [], keyOf, rows = null } = {}) {
  const keys = new Set((sheet?.views || []).map(viewKeyOf).filter(Boolean));
  const found = [], seen = new Set();
  const add = (guid) => { const k = guid && keyOf ? String(keyOf(guid) || '') : ''; if (k && !seen.has(lower(k))) { seen.add(lower(k)); found.push(k); } };
  for (const m of planMarks || []) if (m && m.kind === 'mark' && m.src === 'keynote' && keys.has(m.view)) add(m.ref && (m.ref.open || m.ref.wall || m.ref.el));
  for (const m of viewMarks || []) if (m && m.of !== 'step' && m.src === 'keynote' && keys.has(m.view)) add(m.el);
  if (!rows) return found;
  const at = new Map(rows.map((r, i) => [lower(r.key), i]));
  return found.sort((a, b) => (at.has(lower(a)) ? at.get(lower(a)) : 1e9) - (at.has(lower(b)) ? at.get(lower(b)) : 1e9));
}
/** Entries for buildLegend: the keys with the table's words (a key the table lacks keeps its key as the words). */
export function keynoteEntries(keys, rows) {
  const by = new Map((rows || []).map((r) => [lower(r.key), r]));
  return (keys || []).map((k) => { const r = by.get(lower(k)); return { kind: 'keynote', key: r ? r.key : k, text: r ? r.text : k }; });
}

/** Every element's keynote by GlobalId: Map(guid → key). One scan of the model (a sheet's keynote list asks for it once). */
export function keynoteByGuid(w) {
  const out = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const d = r?.RelatingPropertyDefinition?.value;
    if (!d) continue;
    const ps = w.api.GetLine(w.mid, d, false);
    if (val(ps?.Name) !== KEYNOTE_PSET) continue;
    let key = '';
    for (const h of ps.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Key') key = clean(val(p.NominalValue), MAX_KEY); }
    if (!key) continue;
    for (const h of r.RelatedObjects || []) { const g = w.guidOf(h.value); if (g) out.set(g, key); }
  }
  return out;
}

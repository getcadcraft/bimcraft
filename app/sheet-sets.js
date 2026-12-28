/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-sets.js: named sets of sheets, what a publish writes, and the receipt kept of it (MW.301). No DOM: the pure part runs in Node
 * (tools/bimcraft-test/sheet-sets-test.mjs). Kept in the project in property set CadCraft_SheetSets on the IfcProject:
 *   Sets (IfcText: JSON list) · Receipts (IfcText: JSON list, newest first). A file without the set reads as no sets and no receipts.
 *
 *   set     { id, name, sheets: [sheet key], out: 'pdf-one' | 'pdf-each' | 'cad-each', cad?: format key, naming?: pattern, rule?: { stage, disciplines: [] } }
 *           MW.1300: a set with a rule holds the project's own sheets of that stage and discipline (an empty list = any); `sheets` is ignored while
 *           the rule is on and is filled with the sheets of that moment when it is taken off (ruleOff). inRule(rule, props) · ruleOff(sets, id, sheets, props)
 *   sheet key: the project sheet's id ('sheet-3'); a sheet made from the model has no id and is keyed 'n:<number>'.
 *   ALL_SHEETS: the built-in set "All sheets" (never stored).
 *   readSets(w) / readReceipts(w) · saveSetsOp(sets) / saveReceiptsOp(list) → op (one undo step)
 *   addSet, renameSet, duplicateSet, deleteSet, orderSet, tickSheet, dropGoneSheets
 *   fileName(pattern, fields) → a name clean for file systems (no extension) · uniqueNames(names)
 *   bytePrint(bytes) → a short fingerprint (FNV-1a, 32 bit, base 36: the algorithm of issuelog textPrint, over bytes)
 *   makeReceipt(...) · addReceipt(list, r) (newest first, at most 200) · removeReceipt · receiptsForIssue(receipts, issue)
 *   advice(sheets, { issued, gone, empty }) → [{ kind, sheet }]   what is not ready (advice only)
 *   receiptSheets(r) · fileNames(sheets, { pattern, set, date, ext }) → unique file names
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SETS_PSET = 'CadCraft_SheetSets';
export const OUTS = Object.freeze(['pdf-one', 'pdf-each', 'cad-each']);
export const DEFAULT_NAMING = '{number} - {title} - {revision}';
export const ALL_ID = 'all';
export const ALL_SHEETS = Object.freeze({ id: ALL_ID, name: '', sheets: null, out: 'pdf-one', builtIn: true });
export const LIMITS = Object.freeze({ sets: 100, sheetsPerSet: 2000, receipts: 200, files: 2000, name: 80 });
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (v) => { try { const x = JSON.parse(String(v || 'null')); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
const str = (v, n) => String(v ?? '').slice(0, n);

export const sheetKey = (s) => (s?.id ? String(s.id) : 'n:' + String(s?.number ?? ''));

export function cleanSet(s) {
  if (!s || typeof s !== 'object' || !s.id) return null;
  const out = { id: str(s.id, 40), name: str(s.name, LIMITS.name).trim() || 'Set', sheets: [...new Set((Array.isArray(s.sheets) ? s.sheets : []).map((x) => str(x, 64)).filter(Boolean))].slice(0, LIMITS.sheetsPerSet), out: OUTS.includes(s.out) ? s.out : 'pdf-one' };
  if (s.cad) out.cad = str(s.cad, 20);
  if (s.layout === 'paper') out.layout = 'paper';   // MW.1144: CAD files as each sheet is laid out; none = true size, as every older set
  if (s.setup) out.setup = str(s.setup, 60);   // MW.707: the export setup a CAD publish uses, by name
  if (s.naming) out.naming = str(s.naming, 120);
  const rule = cleanRule(s.rule);
  if (rule) out.rule = rule;
  return out;
}
const fold = (v) => String(v ?? '').trim().toLowerCase();
export function cleanRule(r) {
  if (!r || typeof r !== 'object') return null;
  const disciplines = [...new Set((Array.isArray(r.disciplines) ? r.disciplines : []).map((x) => str(x, 60).trim()).filter(Boolean))].slice(0, 12);
  return { stage: str(r.stage, 60).trim(), disciplines };
}
/** A sheet's props ({ stage, discipline }) meet a rule. A rule with no stage holds nothing. */
export function inRule(rule, p) {
  if (!rule || !fold(rule.stage) || fold(p?.stage) !== fold(rule.stage)) return false;
  return !rule.disciplines.length || rule.disciplines.some((d) => fold(d) === fold(p.discipline));
}
/** A rule set goes back to by hand: it keeps the sheets it holds now. */
export const ruleOff = (sets, id, sheets, props) => sets.map((s) => (s.id === id && s.rule ? cleanSet({ ...s, sheets: sheetsOf(s, sheets, props).map(sheetKey), rule: null }) : s));
export const cleanSets = (list) => (Array.isArray(list) ? list : []).map(cleanSet).filter(Boolean).slice(0, LIMITS.sets);

export function nextSetId(sets) { let n = 1; while (sets.some((x) => x.id === 'set-' + n)) n++; return 'set-' + n; }
export function addSet(sets, name, sheets = [], out = 'pdf-one') {
  const s = cleanSet({ id: nextSetId(sets), name, sheets, out });
  return { sets: [...sets, s], id: s.id };
}
const change = (sets, id, fn) => sets.map((s) => (s.id === id ? cleanSet({ ...s, ...fn(s) }) : s));
export const renameSet = (sets, id, name) => change(sets, id, () => ({ name: String(name || '').trim() || 'Set' }));
export const changeSet = (sets, id, ch) => change(sets, id, () => ch);
export function duplicateSet(sets, id, copyWord = 'copy') {
  const s = sets.find((x) => x.id === id);
  if (!s) return { sets, id: null };
  const c = { ...s, id: nextSetId(sets), name: str(s.name + ' (' + copyWord + ')', LIMITS.name), sheets: [...s.sheets] };
  return { sets: [...sets, c], id: c.id };
}
export const deleteSet = (sets, id) => sets.filter((s) => s.id !== id);
/** The set's sheets in a new order: `order` lists keys; keys not in the set are left out, keys of the set it leaves out go last. */
export function orderSet(sets, id, order) {
  return change(sets, id, (s) => { const have = new Set(s.sheets), first = order.filter((k) => have.has(k)); return { sheets: [...first, ...s.sheets.filter((k) => !first.includes(k))] }; });
}
export const tickSheet = (sets, id, key, on) => change(sets, id, (s) => ({ sheets: on ? (s.sheets.includes(key) ? s.sheets : [...s.sheets, key]) : s.sheets.filter((k) => k !== key) }));
/** A sheet deleted from the project drops out of every set. */
export const dropGoneSheets = (sets, keys) => { const have = new Set(keys); return sets.map((s) => ({ ...s, sheets: s.sheets.filter((k) => have.has(k)) })); };
/** The sheets a set publishes, in the set's order (All sheets: all, in the order given). Keys with no sheet are skipped. */
export function sheetsOf(set, sheets, props = {}) {
  if (set?.rule) return sheets.filter((s) => s.id && inRule(set.rule, props['sheet:' + s.id]));   // MW.1300: in the order given (the project's)
  if (!set || !set.sheets) return [...sheets];
  const by = new Map(sheets.map((s) => [sheetKey(s), s]));
  return set.sheets.map((k) => by.get(k)).filter(Boolean);
}

// ------------------------------------------------------------------------------------------- names
/** A name clean for file systems: no path marks or control marks, no leading or trailing dots and spaces, at most 120 long. */
export function cleanName(s) {
  const t = String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').replace(/-{2,}/g, '-').replace(/^[\s.]+|[\s.-]+$/g, '');
  return (t.slice(0, 120).replace(/[\s.]+$/, '')) || 'sheet';
}
/** pattern fields: {number} {title} {revision} {set} {date}. An empty field leaves out its " - " too, as in "A-101 - Plan". */
export function fileName(pattern, f = {}) {
  let p = String(pattern || DEFAULT_NAMING);
  const val = { number: f.number, title: f.title, revision: f.revision, set: f.set, date: f.date };
  p = p.replace(/\s*-\s*\{(\w+)\}/g, (m, k) => (k in val && !String(val[k] ?? '').trim() ? '' : m)).replace(/\{(\w+)\}\s*-\s*$/g, (m, k) => (k in val && !String(val[k] ?? '').trim() ? '' : m));
  return cleanName(p.replace(/\{(\w+)\}/g, (m, k) => (k in val ? String(val[k] ?? '') : m)));
}
/** Two files may not share a name in a zip: "x", "x (2)", "x (3)". Compared without regard to case. */
export function uniqueNames(names) {
  const seen = new Map();
  return names.map((n) => {
    const k = n.toLowerCase(), c = (seen.get(k) || 0) + 1;
    seen.set(k, c);
    return c === 1 ? n : n.replace(/(\.[^.]*)?$/, ' (' + c + ')$1');
  });
}

// ------------------------------------------------------------------------------------------- receipts
export function bytePrint(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
export function makeReceipt({ id, set, when, by = '', out, files = [] }) {
  return { id: str(id, 40), set: str(set, LIMITS.name), when: str(when, 30), by: str(by, 80), out: OUTS.includes(out) ? out : 'pdf-one',
    files: files.slice(0, LIMITS.files).map((f) => ({ name: str(f.name, 200), sheet: str(f.sheet, 64), revision: str(f.revision, 20), pages: Math.max(0, Math.round(Number(f.pages) || 0)), bytes: Math.max(0, Math.round(Number(f.bytes) || 0)), print: str(f.print, 20),
      ...(Array.isArray(f.of) && f.of.length ? { of: f.of.slice(0, LIMITS.sheetsPerSet).map((x) => ({ sheet: str(x.sheet, 64), revision: str(x.revision, 20) })) } : {}) })) };   // of: the sheets one file holds (one PDF for the whole set)
}
export const cleanReceipts = (list) => (Array.isArray(list) ? list : []).filter((r) => r && r.id).map(makeReceipt).slice(0, LIMITS.receipts);
export const addReceipt = (list, r) => [r, ...list.filter((x) => x.id !== r.id)].slice(0, LIMITS.receipts);
export const removeReceipt = (list, id) => list.filter((r) => r.id !== id);
export const nextReceiptId = (list) => { let n = list.reduce((m, r) => Math.max(m, Number(/^rc-(\d+)$/.exec(r.id)?.[1]) || 0), 0) + 1; return 'rc-' + n; };
export const pagesOf = (r) => r.files.reduce((n, f) => n + f.pages, 0);
/** The sheets a receipt covers, each with the revision it was written at (a file of one PDF lists its sheets in `of`). */
export const receiptSheets = (r) => r.files.flatMap((f) => (f.of?.length ? f.of : [{ sheet: f.sheet, revision: f.revision }]));
/** An issue lists a receipt when the receipt covers the same sheets as the issue and each was written at the issue's revision, or with no revision yet:
 *  a publish made before the issue is recorded has no letter, since the issue is what gives the sheets theirs (issue.sheets: [{ id, rev }]). */
export function receiptsForIssue(receipts, issue) {
  const want = new Map((issue?.sheets || []).map((s) => [s.id, s.rev || s.revision || '']));
  if (!want.size) return [];
  return receipts.filter((r) => {
    const have = receiptSheets(r);
    const ids = new Set(have.map((x) => x.sheet));
    return ids.size === want.size && [...want.keys()].every((k) => ids.has(k)) && have.every((x) => !x.revision || x.revision === want.get(x.sheet));
  });
}
/** File names for a set's sheets: the pattern's fields filled, cleaned, made unique, with the extension. sheets: [{ number, title, revision }]. */
export function fileNames(sheets, { pattern = DEFAULT_NAMING, set = '', date = '', ext = 'pdf' } = {}) {
  return uniqueNames(sheets.map((s) => fileName(pattern, { number: s.number, title: s.title, revision: s.revision || '', set, date }) + '.' + ext));
}
const TOL = 1;   // mm: boxes that share or pass by no more than this are fine
/** The first two views whose boxes share more than 1 mm in both directions, or null. */
export function overlapping(views) {
  for (let a = 0; a < views.length; a++) for (let b = a + 1; b < views.length; b++) {
    const p = views[a].box, q = views[b].box;
    if (Math.min(p[2], q[2]) - Math.max(p[0], q[0]) > TOL && Math.min(p[3], q[3]) - Math.max(p[1], q[1]) > TOL) return [views[a], views[b]];
  }
  return null;
}
/** A view box passes the drawing area [x0, y0, x1, y1] by more than 1 mm. */
export const offArea = (box, area) => area[0] - box[0] > TOL || area[1] - box[1] > TOL || box[2] - area[2] > TOL || box[3] - area[3] > TOL;
/** What is not ready, as advice: an empty sheet (no items beyond its frame is judged by the caller as `empty`), a placed view that is gone, no revision when the set has issued sheets. */
export function advice(sheets, { issued = false, gone = () => false, empty = () => false } = {}) {
  const out = [];
  for (const s of sheets) {
    if (empty(s)) out.push({ kind: 'empty', sheet: sheetKey(s) });
    if (s.missing?.length) out.push({ kind: 'gone', sheet: sheetKey(s) });   // composeSheet: placed views whose view is no longer there
    else for (const v of s.views || []) if (gone(v, s)) { out.push({ kind: 'gone', sheet: sheetKey(s), view: v.ref }); break; }
  }
  for (const s of sheets) {   // MW.1029: views that overlap or leave the drawing area, and title block words that did not fit (a view's title sits under its box and may touch)
    const vs = (s.views || []).filter((v) => Array.isArray(v.box) && v.box.length === 4 && v.box.every(Number.isFinite)), ar = Array.isArray(s.area) && s.area.length === 4 && s.area.every(Number.isFinite) ? s.area : null;
    const lap = overlapping(vs);
    if (lap) out.push({ kind: 'overlap', sheet: sheetKey(s), views: lap.map((v) => ({ i: v.i, ref: v.ref, title: v.title || v.ref })) });
    if (ar && vs.some((v) => offArea(v.box, ar))) out.push({ kind: 'offpage', sheet: sheetKey(s), views: vs.filter((v) => offArea(v.box, ar)).map((v) => ({ i: v.i, ref: v.ref, title: v.title || v.ref })) });
    if (s.titleCut?.length) out.push({ kind: 'titlefit', sheet: sheetKey(s), cut: [...s.titleCut] });
  }
  if (issued) for (const s of sheets) if (!String(s.revision || s.fields?.revision || '').trim()) out.push({ kind: 'norev', sheet: sheetKey(s) });
  return out;
}

// ------------------------------------------------------------------------------------------- the project
export function readSets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SETS_PSET);
  return cleanSets(json(ps?.Sets));
}
export function readReceipts(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SETS_PSET);
  return cleanReceipts(json(ps?.Receipts));
}
export const saveSetsOp = (sets) => op((w) => { const pj = project(w); w.upsertPset(pj, SETS_PSET, [['Sets', 'IFCTEXT', JSON.stringify(cleanSets(sets))]]); return { id: pj, ids: [] }; });
export const saveReceiptsOp = (list) => op((w) => { const pj = project(w); w.upsertPset(pj, SETS_PSET, [['Receipts', 'IFCTEXT', JSON.stringify(cleanReceipts(list))]]); return { id: pj, ids: [] }; });

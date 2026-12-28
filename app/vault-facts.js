/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a reader: it returns numbers, times and the names written in the model; no words for a person. */
/**
 * vault-facts.js — the sheets of a BimCraft file, for the Documents "Save file list…" (0.16 MW.1310). DOM-free; the model is never built
 * and no engine is loaded: the file's text is scanned for what BimCraft itself keeps in it, the sheets on the project (views-model.js,
 * SHEETS_PSET: one value per sheet, 'sheet-<n>', and the order they run in) and the project's creation time when BimCraft made it.
 * → { sheets, sheetNames: ['<number> <title>'], created } in the order the app lists them; a model of another program without those has
 * sheets '' (not read for them); null for a file that cannot be read.
 * 0.16 MW.1490: description = the project's Description attribute, from any program's IFC.
 */
import { ORDER_ROW, cleanSheetOrder, sheetOrder } from './sheet-order.js';

export const FACTS_CAP = 20 * 1024 * 1024;
const SHEETS_PSET = 'CadCraft_Sheets';   // views-model.js (which needs the engine, so it is not imported)

/** A STEP string as written (without its quotes) → the text. */
export const stepText = (s) => s.replace(/''/g, "'")
  .replace(/\\X2\\([0-9A-F]*)\\X0\\/g, (_, h) => (h.match(/.{4}/g) || []).map((x) => String.fromCharCode(parseInt(x, 16))).join(''))
  .replace(/\\X4\\([0-9A-F]*)\\X0\\/g, (_, h) => (h.match(/.{8}/g) || []).map((x) => String.fromCodePoint(parseInt(x, 16))).join(''))
  .replace(/\\X\\([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128))
  .replace(/\\\\/g, '\\');

/** The arguments of one record: split at the top-level commas; strings and lists stay whole. */
function args(s) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'") { i = s.indexOf("'", i + 1); if (i < 0) break; }
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && !depth) { out.push(s.slice(from, i).trim()); from = i + 1; }
  }
  out.push(s.slice(from).trim());
  return out;
}
const str = (a) => (a && a.startsWith("'") ? stepText(a.slice(1, -1)) : '');
const refs = (a) => String(a || '').match(/#\d+/g) || [];

export function ifcFacts(text) {
  if (!/^\uFEFF?\s*ISO-10303-21;/.test(text.slice(0, 200)) || !/END-ISO-10303-21;\s*$/.test(text.slice(-200))) return null;
  // one pass over the statements (a ';' inside a string does not end one); only the records that lead to the sheets are kept
  const keep = new Map(), rels = [];
  let project = null, buf = '';
  const token = /'[^']*'|;|[^';]+/g;
  for (let m; (m = token.exec(text));) {
    if (m[0] !== ';') { buf += m[0]; continue; }
    const r = /^\s*(?:\/\*[\s\S]*?\*\/\s*)*(#\d+)\s*=\s*(IFC[A-Z]+)\s*\(([\s\S]*)\)\s*$/.exec(buf);
    buf = '';
    if (!r) continue;
    const [, id, type, body] = r;
    if (type === 'IFCPROJECT') project = { id, a: args(body) };
    else if (type === 'IFCRELDEFINESBYPROPERTIES') rels.push(body);
    else if (type === 'IFCPROPERTYSET' || type === 'IFCPROPERTYSINGLEVALUE' || type === 'IFCOWNERHISTORY' || type === 'IFCAPPLICATION') keep.set(id, { type, body });
  }
  const get = (id, type) => { const r = keep.get(id); return r && r.type === type ? args(r.body) : null; };
  if (!project) return null;
  const oh = get(project.a[1], 'IFCOWNERHISTORY');
  const ours = str(get(oh?.[1], 'IFCAPPLICATION')?.[2]) === 'BimCraft';
  const created = ours && Number(oh[7]) > 0 ? Number(oh[7]) * 1000 : '';
  const values = new Map();   // the property name → its text
  let found = false;
  for (const body of rels) {
    const a = args(body);
    if (!refs(a[4]).includes(project.id)) continue;
    const set = get(a[5], 'IFCPROPERTYSET');
    if (!set || str(set[2]) !== SHEETS_PSET) continue;
    found = true;
    for (const ref of refs(set[4])) {
      const p = get(ref, 'IFCPROPERTYSINGLEVALUE');
      const v = p && /^IFC[A-Z]+\(\s*('[\s\S]*')\s*\)$/.exec(p[2] || '');
      if (v) values.set(str(p[0]), str(v[1]));
    }
  }
  const description = str(project.a[3]).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 2000);
  if (!found) return { sheets: ours ? 0 : '', sheetNames: [], created, description };
  const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
  const list = [];
  for (const [id, raw] of values) {
    const s = /^sheet-\d+$/.test(id) && json(raw);
    if (s) list.push({ id, number: String(s.number || '').slice(0, 20), title: String(s.title || '').slice(0, 120) });
  }
  list.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.id.localeCompare(b.id));
  const names = sheetOrder(list, cleanSheetOrder(json(values.get(ORDER_ROW)))).map((s) => (s.number + ' ' + s.title).trim() || s.id);
  return { sheets: names.length, sheetNames: names, created, description };
}

export function vaultFacts(path, bytes) {
  if (!bytes || bytes.length > FACTS_CAP) return null;
  const p = String(path).toLowerCase();
  if (!p.endsWith('.ifc')) return /\.(ifczip|ifcjson)$/.test(p) ? { sheets: '', sheetNames: [], created: '' } : null;   // packed and JSON forms are not opened
  try { return ifcFacts(typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes)); } catch { return null; }
}

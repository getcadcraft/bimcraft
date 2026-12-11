/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-styles.js: named door and window styles (0.14 MW.563). A style is a name for a set of door or window settings: the kind's
 * type key and what cleanDetail keeps (leaves, bars across and up, bar width, pivot, blades ...), and optionally a start width,
 * height and sill. Kept in the project (IfcProject, property set CadCraft_OpeningStyles, one JSON text: an older build ignores it);
 * each door or window also keeps its own full settings, so an older build draws it as it looked. Millimetres everywhere (file too).
 *
 *   cleanStyle(raw)                  → a style { id, name, kind, typeKey, detail, width, height, sill } or null (refused)
 *   readStyles(w) / writeStyles(w, list)   the project's styles; throws { key: 'ostyle.err.corrupt' } on a record it cannot read
 *   styleFileText(styles)            → the JSON text of a style file
 *   parseStyleFile(text)             → { ok, styles: [clean, no id], refused: [{ name, why }], reason }   (never throws)
 *   freeName(name, styles)           → name made unused: "W3", "W3 (2)", ...
 * Pure but for readStyles / writeStyles (they use the writer). No DOM.
 */
import { openingType, ROOF_WINDOW } from './opening-types.js';
import { cleanDetail } from './opening-kinds.js';
import { ids } from './ifc-util.js';

export const STYLES_PSET = 'CadCraft_OpeningStyles';
export const STYLE_FORMAT = 'cadcraft-opening-styles', STYLE_VERSION = 1;
export const NAME_MAX = 60, STYLES_MAX = 200, FILE_MAX = 1e6;
const ID = /^ostyle-[A-Za-z0-9_$-]{1,60}$/;

const num = (v, lo, hi) => (v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v) * 1e6) / 1e6 : null);
/** Text for a name: no control characters, one line, held to NAME_MAX. */
export const cleanName = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '');

/** A style held to its ranges, or null when the kind or type is not one a wall can hold. `id` is kept only when it is one of ours. */
export function cleanStyle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanName(raw.name), typeKey = typeof (raw.typeKey ?? raw.type) === 'string' ? (raw.typeKey ?? raw.type) : '';
  const type = openingType(typeKey);
  if (!name || !type || type.key === ROOF_WINDOW.key || (raw.kind !== undefined && raw.kind !== type.kind)) return null;
  return {
    id: typeof raw.id === 'string' && ID.test(raw.id) ? raw.id : '', name, kind: type.kind, typeKey: type.key,
    detail: cleanDetail(type, raw.detail && typeof raw.detail === 'object' ? raw.detail : {}, true),
    width: num(raw.width, 100, 20000), height: num(raw.height, 100, 20000), sill: type.kind === 'window' ? num(raw.sill, 0, 10000) : null,
  };
}

export function freeName(name, styles) {
  const used = new Set(styles.map((s) => s.name.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) { const c = cleanName(name.slice(0, NAME_MAX - 6) + ' (' + n + ')'); if (!used.has(c.toLowerCase())) return c; }
}

const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;
const fail = (key) => Object.assign(new Error(key), { key });
export function readStyles(w) {
  const pid = projectId(w), raw = pid ? w.readPset(pid, STYLES_PSET)?.Styles : undefined;
  if (raw === undefined || raw === null || raw === '') return [];
  let doc;
  try { doc = JSON.parse(String(raw)); } catch { throw fail('ostyle.err.corrupt'); }
  if (!doc || doc.version !== STYLE_VERSION || !Array.isArray(doc.styles)) throw fail('ostyle.err.corrupt');
  const out = [], seen = new Set();
  for (const r of doc.styles) { const s = cleanStyle(r); if (s && s.id && !seen.has(s.id)) { seen.add(s.id); out.push(s); } }
  return out;
}
export function writeStyles(w, styles) {
  const pid = projectId(w);
  if (!pid) throw fail('ostyle.err.noproject');
  if (styles.length > STYLES_MAX) throw fail('ostyle.err.many');
  w.upsertPset(pid, STYLES_PSET, [['Styles', 'IFCTEXT', JSON.stringify({ version: STYLE_VERSION, styles })]]);
}

export const styleFileText = (styles) => JSON.stringify({
  format: STYLE_FORMAT, version: STYLE_VERSION, unit: 'mm',
  styles: styles.map((s) => ({ name: s.name, kind: s.kind, type: s.typeKey, detail: s.detail || {}, width: s.width, height: s.height, sill: s.sill })),
}, null, 2);

/** Read a style file's text. Anything that is not one of ours is refused with the reason (a key for the language system). */
export function parseStyleFile(text) {
  const no = (reason) => ({ ok: false, styles: [], refused: [], reason });
  if (typeof text !== 'string' || text.length > FILE_MAX) return no('ostyle.err.file.big');
  let doc;
  try { doc = JSON.parse(text.replace(/^﻿/, '')); } catch { return no('ostyle.err.file.json'); }
  if (!doc || typeof doc !== 'object' || doc.format !== STYLE_FORMAT) return no('ostyle.err.file.format');
  if (!Number.isInteger(doc.version) || doc.version < 1) return no('ostyle.err.file.format');
  if (doc.version > STYLE_VERSION) return no('ostyle.err.file.newer');
  if (doc.unit !== 'mm') return no('ostyle.err.file.unit');
  if (!Array.isArray(doc.styles) || doc.styles.length > STYLES_MAX) return no('ostyle.err.file.list');
  const styles = [], refused = [];
  for (const r of doc.styles) {
    const s = cleanStyle({ ...(r && typeof r === 'object' ? r : {}), id: '' });
    if (s) styles.push(s); else refused.push({ name: cleanName(r?.name) || '?', why: 'ostyle.err.file.style' });
  }
  const seen = new Set(), uniq = styles.filter((s) => { const k = s.name.toLowerCase(); if (seen.has(k)) { refused.push({ name: s.name, why: 'ostyle.err.file.dup' }); return false; } seen.add(k); return true; });
  return { ok: uniq.length > 0, styles: uniq, refused, reason: uniq.length ? '' : 'ostyle.err.file.none' };
}

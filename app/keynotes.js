/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — keys and file formats read by code; the words people see go through t() in the pages that use this. */
/**
 * keynotes.js — the numbered keynote legend of a sheet (0.8 EG.56; owner decision 2026-10-29: "numbered legend from layers and
 * classifications now; CSI keynote file import as an add-on"). DOM-free and import-free; byte-identical copy in bimcraft/dev and
 * cadcraft/dev (a test compares them).
 *
 *   buildLegend(entries, { notes, skip, max })   entries [{ kind: 'layer'|'classification'|'keynote', key, text?, count? }] → [{ n, kind, key, text, count }]
 *                                                MW.1093: a 'keynote' entry (a key marked on the sheet) is numbered by its OWN key and keeps the order it came in; legendNumberWidth(legend) is the width of the number column (7 mm for 1, 2, 3, wider for keys)
 *   parseKeynoteFile also returns `list`: [{ key, text }] with the key as the file wrote it, in file order
 *   parseKeynoteFile(text)                       a keynote file ("number<TAB|,|;>text" per line; any numbering, e.g. a CSI-style keynote list the
 *                                                person owns) → { notes: Map(key → text), rows, bad }. Nothing is bundled: no CSI text ships with the apps.
 *   legendToText(legend) / legendFromText(text, legend)   the legend as plain editable lines "n<TAB>text"; edits keep the keys
 *   legendItems(legend, { x, y, size, gap })              sheet text items (BimCraft's { t: 'text', s, x, y, size, align, bold })
 *   MW.222: legendItems and legendHeight also take { width, maxHeight, maxColumns, measure }: with width or maxHeight an entry wraps
 *   inside the width (mm; the number keeps its own column) and the legend runs into further columns at maxHeight (mm, title
 *   included); without them the result is one line per entry, as before. legendLayout(legend, opts) → { columns, width, height }.
 */
export const MAX_NOTES = 5000, MAX_TEXT = 160, MAX_LEGEND = 60;
const clean = (s, n = MAX_TEXT) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const ORDER = { classification: 0, layer: 1, keynote: 2 };

export function parseKeynoteFile(text) {
  const notes = new Map(), list = [], at = new Map();   // list: [{ key, text }] with the key as the file wrote it, in file order (a repeated key keeps its first place, takes the last text)
  let rows = 0, bad = 0;
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length && rows < MAX_NOTES; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    let cells;
    if (line.includes('\t')) cells = line.split('\t');
    else if (/^\s*"/.test(line)) cells = [...line.matchAll(/"((?:[^"]|"")*)"|([^,;]+)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]));
    else { const k = line.search(/[,;]/); cells = k < 0 ? [line] : [line.slice(0, k), line.slice(k + 1)]; }
    const key = clean(cells[0], 40), txt = clean(cells.slice(1).join(' '));
    if (!key || !txt) { bad++; continue; }
    if (i === 0 && /^(keynote|key|code|number|no\.?|id)$/i.test(key) && /^(text|note|description|title|name|keynote)$/i.test(txt)) continue;   // a header row
    notes.set(key.toLowerCase(), txt);
    if (at.has(key.toLowerCase())) list[at.get(key.toLowerCase())].text = txt; else { at.set(key.toLowerCase(), list.length); list.push({ key, text: txt }); }
    rows++;
  }
  return { notes, rows, bad, list };
}

export function buildLegend(entries, { notes = null, skip = null, max = MAX_LEGEND } = {}) {
  const seen = new Set(), list = [];
  for (const e of entries || []) {
    const key = clean(e.key, 80);
    if (!key || (skip && skip(e.kind, key))) continue;
    const id = (e.kind || '') + '|' + key.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    const fromFile = notes && (notes.get(key.toLowerCase()) || notes.get(clean(e.code, 40).toLowerCase()));
    list.push({ kind: e.kind === 'classification' || e.kind === 'keynote' ? e.kind : 'layer', key, text: clean(fromFile || e.text || key), count: Math.max(0, Math.round(Number(e.count) || 0)) });
  }
  list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || (a.kind === 'keynote' ? 0 : a.key.localeCompare(b.key, undefined, { numeric: true })));   // keynotes keep the order they came in (the keynote file's)
  return list.slice(0, max).map((e, i) => ({ n: e.kind === 'keynote' ? e.key : i + 1, ...e }));   // a keynote is numbered by its OWN key
}

export const legendToText = (legend) => (legend || []).map((e) => e.n + '\t' + e.text).join('\n');

/** The person edited the lines: a line "n<TAB>text" (or "n text") changes entry n's text; a deleted line removes it; numbers stay as they were. */
export function legendFromText(text, legend) {
  const by = new Map((legend || []).map((e) => [String(e.n), e]));
  const out = [];
  for (const line of String(text ?? '').split(/\r\n|\r|\n/)) {
    const m = /^([^\t]*)\t(.*)$/.exec(line) || /^\s*(\d{1,3})[ ]+(.*)$/.exec(line);
    const e = m && (by.get(m[1].trim()) || (/^\s*\d{1,3}\s*$/.test(m[1]) ? by.get(String(Number(m[1]))) : null));
    if (e && !out.some((o) => o.n === e.n)) out.push({ ...e, text: clean(m[2]) || e.key });
  }
  return out;
}

/** How tall legendItems' block is (mm): the title, then one line per entry. */
export const legendHeight = (legend, { size = 7, gap = 3, title = '', width, maxHeight, maxColumns, measure } = {}) => (!legend || !legend.length ? 0
  : width > 0 || maxHeight > 0 ? legendLayout(legend, { size, gap, title, width, maxHeight, maxColumns, measure }).height
    : (title ? size + gap + 2 : 0) + legend.length * (size + gap));

export const LEGEND_COLUMN_GAP = 4;
const PT_MM = 25.4 / 72;   // a font size is in points; the sheet is in millimetres
const estimate = (s, size) => String(s).length * size * PT_MM * 0.52;
/** The width (mm) of the number column: 7 for the numbers 1, 2, 3…; a legend of keynotes (keys such as 04 21 13.A1) measures its longest key. */
export const legendNumberWidth = (legend, size = 7, measure = estimate) => {
  const keys = (legend || []).map((e) => String(e.n)).filter((s) => !/^\d{1,3}$/.test(s));
  return keys.length ? Math.max(7, Math.ceil(Math.max(...keys.map((s) => measure(s, size) * 1.12)) + 2)) : 7;
};
function wrapWords(text, room, size, measure) {
  const out = [];
  let line = '';
  for (let word of String(text).split(' ')) {
    const joined = line ? line + ' ' + word : word;
    if (measure(joined, size) <= room) { line = joined; continue; }
    if (line) out.push(line);
    while (word.length > 1 && measure(word, size) > room) {
      let k = word.length - 1;
      while (k > 1 && measure(word.slice(0, k), size) > room) k--;
      out.push(word.slice(0, k));
      word = word.slice(k);
    }
    line = word;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}
/** The wrapped legend: columns of { e, lines, top (mm under the title) }. An entry is never split between columns. */
export function legendLayout(legend, { size = 7, gap = 3, title = '', width = 70, maxHeight = 0, maxColumns = 4, measure = estimate } = {}) {
  const w = width > 0 ? width : 70, lead = size * PT_MM * 1.35, head = title ? size + gap + 2 : 0, numW = Math.min(legendNumberWidth(legend, size, measure), w * 0.5);
  const columns = [[]];
  let used = 0, tallest = 0;
  for (const e of legend || []) {
    const lines = wrapWords(e.text, Math.max(10, w - numW), size, measure), h = size + gap + (lines.length - 1) * lead;
    if (maxHeight > 0 && columns[columns.length - 1].length && columns.length < maxColumns && head + used + h > maxHeight) { columns.push([]); used = 0; }
    columns[columns.length - 1].push({ e, lines, top: used });
    used += h;
    tallest = Math.max(tallest, used);
  }
  return { columns, width: w, lead, numW, height: legend && legend.length ? head + tallest : 0 };
}

export function legendItems(legend, { x = 16, y = 60, size = 7, gap = 3, title = '', width, maxHeight, maxColumns, measure } = {}) {
  const items = [];
  if (width > 0 || maxHeight > 0) {
    const lay = legendLayout(legend, { size, gap, title, width, maxHeight, maxColumns, measure });
    if (title) items.push({ t: 'text', s: clean(title, 60), x, y, size: size + 1.5, align: 'left', bold: true });
    const y0 = title ? y - (size + gap + 2) : y;
    lay.columns.forEach((col, c) => {
      const left = x + c * (lay.width + LEGEND_COLUMN_GAP);
      for (const { e, lines, top } of col) {
        items.push({ t: 'text', s: String(e.n), x: left, y: y0 - top, size, align: 'left', bold: true });
        lines.forEach((s, i) => items.push({ t: 'text', s, x: left + lay.numW, y: y0 - top - i * lay.lead, size, align: 'left' }));
      }
    });
    return items;
  }
  let yy = y;
  const numW = legendNumberWidth(legend, size, measure || estimate);
  if (title) { items.push({ t: 'text', s: clean(title, 60), x, y: yy, size: size + 1.5, align: 'left', bold: true }); yy -= size + gap + 2; }
  for (const e of legend || []) {
    items.push({ t: 'text', s: String(e.n), x, y: yy, size, align: 'left', bold: true });
    items.push({ t: 'text', s: e.text, x: x + numW, y: yy, size, align: 'left' });
    yy -= size + gap;
  }
  return items;
}

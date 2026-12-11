/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-order.js : the order a project's sheets run in (MW.269). No DOM, no imports: tools/bimcraft-test/sheet-order-test.mjs
 * runs it in Node. One function for every place that lists sheets: the sheet list and the sheet index (through views-model.js
 * readSheets) and the drawing set (rsu-sheets.js). The setting is kept with the sheets, in the project's CadCraft_Sheets set,
 * as the row "order": JSON { by: 'made' | 'number' | 'discipline', list: ['G', 'C', …] }. No row (older files) = 'made'.
 *
 *   sheetOrder(sheets, setting) → a new list. 'made': as given. 'number': by sheet number (A-2 before A-10).
 *        'discipline': by the leading letters of the number in the list's order, then any other letters, then numbers with no
 *        letters; within a discipline by number. Letters of two or more (FP-101) are looked up whole, else by their first.
 *   cleanSheetOrder(o) → { by, list }        parseDisciplines('G, C, S') → ['G', 'C', 'S']
 */
export const ORDER_ROW = 'order';
export const ORDER_BY = ['made', 'number', 'discipline'];
export const DISCIPLINES = Object.freeze(['G', 'C', 'L', 'S', 'A', 'I', 'F', 'P', 'M', 'E']);

export function parseDisciplines(text) {
  const out = (Array.isArray(text) ? text : String(text ?? '').split(/[\s,;>]+/)).map((x) => String(x).trim().toUpperCase()).filter((x) => /^\p{L}{1,4}$/u.test(x));
  return [...new Set(out)].slice(0, 40);
}
export function cleanSheetOrder(o) {
  const list = parseDisciplines(o?.list);
  return { by: ORDER_BY.includes(o?.by) ? o.by : 'made', list: list.length ? list : [...DISCIPLINES] };
}
const byNumber = (a, b) => String(a.number || '').localeCompare(String(b.number || ''), undefined, { numeric: true });

export function sheetOrder(sheets, setting) {
  const s = cleanSheetOrder(setting), out = [...(sheets || [])];
  if (s.by === 'made') return out;
  if (s.by === 'number') return out.sort(byNumber);
  const rank = (sheet) => {
    const letters = (/^\s*(\p{L}+)/u.exec(String(sheet.number || ''))?.[1] || '').toUpperCase();
    if (!letters) return s.list.length + 1;
    let i = s.list.indexOf(letters);
    if (i < 0) i = s.list.indexOf(letters[0]);
    return i < 0 ? s.list.length : i;
  };
  return out.sort((a, b) => rank(a) - rank(b) || byNumber(a, b));
}

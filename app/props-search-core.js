/* SPDX-License-Identifier: Apache-2.0 */
/**
 * props-search-core.js: the matching rules of the Properties and tool-settings search boxes (MW.76). No DOM, no imports: unit tested alone.
 *   fold(text)            lower case, accents dropped (one output character per input character where it can be, see foldMap)
 *   words(query)          the words of a query (several must all match); empty for a blank box
 *   matchRow(parts, ws)   true when every word occurs in the parts (set name, name, value) joined
 *   markRanges(text, ws)  [[from, to), …] of the original text that a word covers, merged, for the highlight
 *   cleanQuery(text)      what is kept of what was typed (200 characters at most)
 * The search text is never saved in a file.
 */
const MARKS = /\p{M}/gu;

/** Fold one string and remember, for every folded character, where it came from in the original (so a mark lands on the right letters). */
export function foldMap(text) {
  const src = String(text == null ? '' : text);
  let out = '';
  const at = [];
  let i = 0;
  for (const ch of src) {   // by code point
    const f = ch.normalize('NFD').replace(MARKS, '').toLowerCase();
    for (let k = 0; k < f.length; k++) at.push(i);
    out += f;
    i += ch.length;
  }
  at.push(src.length);
  return { folded: out, at };
}
export const fold = (text) => foldMap(text).folded;

export const cleanQuery = (text) => String(text == null ? '' : text).slice(0, 200);

export function words(query) {
  return fold(cleanQuery(query)).split(/\s+/).filter(Boolean).slice(0, 12);
}

export function matchRow(parts, ws) {
  if (!ws || !ws.length) return true;
  const hay = fold((Array.isArray(parts) ? parts : [parts]).join('  '));
  return ws.every((w) => hay.includes(w));
}

export function markRanges(text, ws) {
  if (!ws || !ws.length) return [];
  const { folded, at } = foldMap(text);
  const hits = [];
  for (const w of ws) {
    if (!w) continue;
    for (let p = folded.indexOf(w); p !== -1; p = folded.indexOf(w, p + w.length)) hits.push([at[p], at[Math.min(p + w.length, at.length - 1)]]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const h of hits) {
    const last = merged[merged.length - 1];
    if (last && h[0] <= last[1]) last[1] = Math.max(last[1], h[1]); else merged.push([h[0], h[1]]);
  }
  return merged;
}

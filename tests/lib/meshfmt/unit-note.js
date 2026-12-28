/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words read out of files, never shown. */
/**
 * unit-note.js — 0.16 MW.1714: STL and OBJ carry no unit of their own. PartCraft and ModelCraft name one in the STL header and in the
 * OBJ comment; these read it back (only from files that say they are ours). Other programs ignore both. → 'mm' | 'm' | 'in' | null.
 */
/** The 80 byte header of a binary STL, as text. */
export function stlUnitNote(head) {
  const s = String(head);
  const tag = /^(?:PartCraft binary STL |ModelCraft STL, )unit=(mm|m|in)\b/.exec(s);
  if (tag) return tag[1];
  return /^ModelCraft STL, millimeters\b/.test(s) ? 'mm' : null;
}

/** The first lines of an OBJ text. */
export function objUnitNote(text) {
  const lines = String(text).slice(0, 4096).split('\n', 12).map((l) => l.trim());
  if (!/^# (?:PartCraft|ModelCraft) OBJ\b/.test(lines[0] || '')) return null;
  for (const l of lines) {
    const m = /^# (?:ModelCraft OBJ export — )?(millimeters|meters|inches), [YZ] up\b/.exec(l);
    if (m) return { millimeters: 'mm', meters: 'm', inches: 'in' }[m[1]];
  }
  return null;
}

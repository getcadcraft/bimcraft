/* SPDX-License-Identifier: Apache-2.0 */
/**
 * doc-textpack.js — text packs for Documents from the model: a template's titles and standing texts, kept in two or more languages, that
 * {{text <name>}} fields read (doc-template.js render, option `texts` and `lang`). No DOM: tools/bimcraft-test/doc-test.mjs runs it in Node.
 *
 * A pack file is JSON: { "format": "cadcraft-text-pack", "version": 1, "name": "…", "languages": ["en", "es"],
 *   "texts": { "<name>": { "en": "…", "es": "…" } } }
 * The file is someone else's: names and languages are held in Maps (never as object keys), and a text is only ever printed, never read for fields.
 *
 *   readPack(text) → { pack: { name, languages: [code], texts: Map<name, Map<code, string>> } | null, problems: [{ key, fill }] }
 *   namesIn(template) → the names its {{text …}} fields use, once each, in order
 *   packMissing(pack, names) → [{ name, lang }]
 *   languageName(code) → the language's name in that language (the code as typed when it is not known)
 */
export const PACK_LIMITS = { names: 2000, chars: 400000, languages: 40 };
export const PACK_FORMAT = 'cadcraft-text-pack';   // i18n-ignore: the file format's own name
const NAME_RE = /^[A-Za-z0-9._-]{1,120}$/;
const LANG_RE = /^[A-Za-z0-9]{1,8}(-[A-Za-z0-9]{1,8}){0,4}$/;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const no = (key, fill = {}) => ({ pack: null, problems: [{ key, fill }] });

export function readPack(text) {
  const s = String(text ?? '').replace(/^﻿/, '');
  if (s.length > PACK_LIMITS.chars) return no('doc.pack.err.toobig', { n: PACK_LIMITS.chars });
  let j;
  try { j = JSON.parse(s); } catch (e) { return no('doc.pack.err.json'); }
  if (!isObj(j) || j.format !== PACK_FORMAT || j.version !== 1) return no('doc.pack.err.format');
  const languages = [];
  if (Array.isArray(j.languages)) {
    for (const c of j.languages) {
      if (typeof c !== 'string' || !LANG_RE.test(c)) return no('doc.pack.err.langcode', { code: String(c).slice(0, 40) });
      if (!languages.includes(c)) languages.push(c);
    }
  }
  if (!languages.length) return no('doc.pack.err.nolang');
  if (!isObj(j.texts)) return no('doc.pack.err.notexts');
  const entries = Object.entries(j.texts);
  if (entries.length > PACK_LIMITS.names) return no('doc.pack.err.names', { n: PACK_LIMITS.names });
  const texts = new Map();
  for (const [name, by] of entries) {
    if (!NAME_RE.test(name)) return no('doc.pack.err.name', { name: name.slice(0, 60) });
    if (!isObj(by)) return no('doc.pack.err.text', { name });
    const m = new Map();
    for (const [code, value] of Object.entries(by)) {
      if (!LANG_RE.test(code)) return no('doc.pack.err.langcode', { code: code.slice(0, 40) });
      if (typeof value !== 'string') return no('doc.pack.err.text', { name });
      m.set(code, value);
      if (!languages.includes(code)) languages.push(code);   // a language added to some texts only is a language of the pack: the others are listed as missing for it
    }
    texts.set(name, m);
  }
  if (languages.length > PACK_LIMITS.languages) return no('doc.pack.err.langs', { n: PACK_LIMITS.languages });
  return { pack: { name: typeof j.name === 'string' ? j.name.slice(0, 120) : '', languages, texts }, problems: [] };
}

export function namesIn(template) {
  const out = new Set();
  const re = /\\\{\{|\{\{([\s\S]*?)\}\}/g;
  let m;
  while ((m = re.exec(String(template ?? '')))) {
    if (m[1] === undefined) continue;
    const f = /^\s*text\s+(?:"([^"]*)"|(\S+))/i.exec(m[1]);
    if (f) out.add(f[1] ?? f[2]);
  }
  return [...out];
}

export function packMissing(pack, names) {
  const out = [];
  if (!pack) return out;
  for (const name of names) for (const lang of pack.languages) if (pack.texts.get(name)?.get(lang) === undefined) out.push({ name, lang });
  return out;
}

export function languageName(code) {
  try {
    const n = new Intl.DisplayNames([code], { type: 'language', fallback: 'none' }).of(code);
    if (n && Intl.DisplayNames.supportedLocalesOf([code]).length) return n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
  } catch (e) { /* not a language code: shown as typed */ }
  return code;
}

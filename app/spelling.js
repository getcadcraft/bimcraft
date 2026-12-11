/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spelling.js — "Check spelling as I type" (MW.404). One switch for this computer (localStorage "bimcraft.spelling":
 * "off" when turned off, no entry = on), and spellable(el, kind), which every free-text box calls when it is built.
 *   kind 'words'  the browser's (or the Studio window's) own check follows the switch: notes, descriptions, comments, room names
 *   kind 'code'   never checked: numbers, units, formulas, marks, codes, file names
 * The underlines and the right-click corrections are the browser's: no word list, no suggestions menu, no text sent anywhere.
 * An element is also given lang (the app's language code) so the browser picks that language's dictionary.
 * A box open when the switch or the language changes is brought up to date (the boxes made by spellable are kept in a weak set).
 *   spellingOn() · setSpelling(on) · spellable(el, kind) · onSpellingChange(fn) → stop() · applyAll()
 */
import { locale } from './i18n.js';

export const KEY = 'bimcraft.spelling';
export const CHANGE_EVENT = 'bc-spelling-change';

const kinds = new WeakMap();   // element → 'words' | 'code'
const live = new Set();        // WeakRef to each element made
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
let memoryOn = true;           // when there is no storage (Node tests, a private window): this page only

export function spellingOn() {
  const ls = store();
  if (!ls) return memoryOn;
  try { return ls.getItem(KEY) !== 'off'; } catch { return memoryOn; }
}

export function setSpelling(on) {
  const v = on !== false;
  memoryOn = v;
  const ls = store();
  try { if (ls) { if (v) ls.removeItem(KEY); else ls.setItem(KEY, 'off'); } } catch { /* this page only */ }
  applyAll();
  try { globalThis.dispatchEvent?.(new CustomEvent(CHANGE_EVENT, { detail: { on: v } })); } catch { /* no events (Node) */ }
  return v;
}

const langCode = () => { try { return String(locale() || 'en'); } catch { return 'en'; } };

function apply(el, kind) {
  el.spellcheck = kind === 'words' && spellingOn();
  const lang = langCode();
  if (el.setAttribute) { el.setAttribute('lang', lang); el.setAttribute('spellcheck', el.spellcheck ? 'true' : 'false'); }
  else el.lang = lang;
}

/** Set spellcheck and lang on a text box now, and again whenever the switch or the language changes. */
export function spellable(el, kind) {
  if (!el) return el;
  const k = kind === 'words' ? 'words' : 'code';
  kinds.set(el, k);
  if (live.size > 400) for (const r of [...live]) if (!r.deref()) live.delete(r);   // boxes rebuilt often (Properties): drop the gone ones
  live.add(new WeakRef(el));
  apply(el, k);
  return el;
}

/** Bring every box made so far up to date (the switch or the language changed); forgets boxes that are gone. */
export function applyAll() {
  for (const ref of [...live]) {
    const el = ref.deref();
    if (!el) { live.delete(ref); continue; }
    apply(el, kinds.get(el) || 'code');
  }
}

/** fn(on) after a change in this page, or in another tab ("storage"). Returns stop(). */
export function onSpellingChange(fn) {
  const a = (e) => fn(e?.detail ? e.detail.on : spellingOn());
  const b = (e) => { if (!e || e.key === KEY || e.key === null) { applyAll(); fn(spellingOn()); } };
  globalThis.addEventListener?.(CHANGE_EVENT, a);
  globalThis.addEventListener?.('storage', b);
  return () => { globalThis.removeEventListener?.(CHANGE_EVENT, a); globalThis.removeEventListener?.('storage', b); };
}

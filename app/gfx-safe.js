/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gfx-safe.js: safe graphics, a plain start for a computer whose graphics driver draws the 3D view black or flickering.
 * A small DOM-free core (every function takes what it reads as arguments, so Node tests run it and another host can use it)
 * and a thin reader of this page's address and storage.
 *
 *   readSwitch({ search, stored }) → { on, source: 'address' | 'stored' | 'off', forcedOff }
 *       on when the address has `safe-graphics` (bare or =1), or the stored value is exactly '1'. `safe-graphics=0` forces it off for
 *       this load (the stored choice stays). Everything else (a wrong word in the address, a damaged stored value) reads as off.
 *   safeParams(params) → the context attributes with antialias off and powerPreference 'default'. It never adds
 *       failIfMajorPerformanceCaveat: a view drawn by software must still start. stencil and preserveDrawingBuffer stay as they were
 *       (cut faces and pictures of the view depend on them).
 *   PIXEL_RATIO 1, shadows never, Look and Mood plainest: the views read `safe().on` and apply them.
 *   storeSwitch(storage, on) / readStored(storage): the choice kept on this computer (key bimcraft.safeGraphics).
 *   lostCount: how many times a drawing surface was lost on this page (the second one offers the button).
 *
 * The switch is read ONCE, when this module is first loaded (before anything rewrites the address), and counts only for views
 * made after that: a view made before a change never claims to be safe. Reloading the page is the rule.
 */

export const STORE_KEY = 'bimcraft.safeGraphics';
export const PARAM = 'safe-graphics';
export const PIXEL_RATIO = 1;

/** Read the address word and the stored choice as untrusted text. */
export function readSwitch({ search = '', stored = null } = {}) {
  let word = null;
  try { const p = new URLSearchParams(String(search || '')); if (p.has(PARAM)) word = String(p.get(PARAM)); } catch { word = null; }
  if (word === '' || word === '1') return { on: true, source: 'address', forcedOff: false };
  if (word === '0') return { on: false, source: 'off', forcedOff: true };
  if (stored === '1') return { on: true, source: 'stored', forcedOff: false };
  return { on: false, source: 'off', forcedOff: false };
}

/** The attributes of a WebGL context made with safe graphics on: the plainest ones. Never mutates its argument. */
export function safeParams(params = {}) {
  const o = { ...(params && typeof params === 'object' ? params : {}), antialias: false, powerPreference: 'default' };
  delete o.failIfMajorPerformanceCaveat;
  return o;
}

export function readStored(storage) { try { return storage ? storage.getItem(STORE_KEY) : null; } catch { return null; } }
/** Keep (or clear) the choice; false when the browser refuses storage. */
export function storeSwitch(storage, on) {
  try { if (!storage) return false; if (on) storage.setItem(STORE_KEY, '1'); else storage.removeItem(STORE_KEY); return true; } catch { return false; }
}
/** The address with the `safe-graphics` word taken out (a reload that must not override the stored choice). */
export function withoutWord(href) {
  try { const u = new URL(href); u.searchParams.delete(PARAM); return u.href; } catch { return String(href || ''); }
}

// ---- the page's own reader (browser only; in Node it reads as off) ----
const env = typeof globalThis !== 'undefined' ? globalThis : {};
const store = () => { try { return env.localStorage || null; } catch { return null; } };
const FIRST = readSwitch({ search: env.location ? env.location.search : '', stored: readStored(store()) });

/** What this load decided (fixed at load). */
export function safe() { return FIRST; }
/** The attributes a view should make its context with: safeParams when on, the given ones as they are when off. */
export function contextParams(params) { return FIRST.on ? safeParams(params) : params; }
/** The stored choice now (the Settings box reads this; it may differ from this load's choice until the page is loaded again). */
export function storedOn() { return readStored(store()) === '1'; }
export function setStored(on) { return storeSwitch(store(), !!on); }

let lost = 0;
/** One lost drawing surface noted; returns how many so far on this page. */
export function noteLoss() { return ++lost; }
export function lostCount() { return lost; }

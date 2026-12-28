/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gfx-safe.js: safe graphics, a plain start for a computer whose graphics driver draws the 3D view black or flickering.
 * A small DOM-free core (every function takes what it reads as arguments, so Node tests run it and another host can use it)
 * and a thin reader of this page's address and storage.
 *
 * MW.1278: the logic now lives in safe-gfx.js (lib/safegfx, shared by the apps with a 3D view); this file is BimCraft's own switch: its key,
 * the same exports as before (MW.1618: BimCraft keeps the start mark too).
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

import { PARAM, PIXEL_RATIO, readSwitch, safeParams, withoutWord, createSafeGfx, readStored as read, storeSwitch as store } from './safe-gfx.js';

export const STORE_KEY = 'bimcraft.safeGraphics';
export { PARAM, PIXEL_RATIO, readSwitch, safeParams, withoutWord };
export const readStored = (storage) => read(storage, STORE_KEY);
/** Keep (or clear) the choice; false when the browser refuses storage. */
export const storeSwitch = (storage, on) => store(storage, on, STORE_KEY);

// ---- the page's own reader (browser only; in Node it reads as off) ----
const page = createSafeGfx({ key: STORE_KEY, light: 'bimcraft.lightGraphics' });   // MW.1618: the same start mark and steps as the other apps
/** BimCraft's switch itself (the shared note, the Drawn with choice and the log line take it). */
export const sg = page;
/** MW.1618: around the main view's start, and the renderer for the step in use (our own at 'cpu'). */
export const begin = () => page.begin();
export const drawn = () => page.drawn();
export const renderer = (params, make) => page.renderer(params, make);
/** What this load decided (fixed at load). */
export const safe = () => page.safe();
/** MW.1785: Light graphics is on for this load (safe graphics wins when both are set). */
export const light = () => page.light();
/** The attributes a view should make its context with: safeParams when on, the given ones as they are when off. */
export const contextParams = (params) => page.contextParams(params);
/** The stored choice now (the Settings box reads this; it may differ from this load's choice until the page is loaded again). */
export const storedOn = () => page.storedOn();
export const setStored = (on) => page.setStored(on);
/** One lost drawing surface noted; returns how many so far on this page. */
export const noteLoss = () => page.noteLoss();
export const lostCount = () => page.lostCount();

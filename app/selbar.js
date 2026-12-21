/* SPDX-License-Identifier: Apache-2.0 */
/**
 * selbar.js (MW.1077): the edit bar beside the selection. DOM-free: which tools it shows, where it sits, and its switch.
 *   selbarIds({ groups, max }) → { ids, more }   up to two ids of the context groups, then Move, Copy, Rotate, Mirror, Delete (where the groups hold them)
 *   selbarPlace({ box, view, bar, gap }) → { x, y, side } | null   box, view: { x0, y0, x1, y1 }; bar: { w, h }; null when the box is wholly outside the view
 *   selbarOn() · setSelbar(on) · onSelbarChange(fn) → stop()      one switch for this computer (localStorage "bimcraft.selbar", "off" when off)
 */
export const KEY = 'bimcraft.selbar';
export const CHANGE_EVENT = 'bc-selbar-change';
const FIXED = ['modify.move', 'modify.copy', 'modify.rotate', 'modify.mirror', 'wall.split', 'edit.delete'];
const CONTEXT_MAX = 2;
const CONTEXT_SKIP = (id) => id.startsWith('display.') || id === 'modify.replace';   // view settings and Replace stay in More…

export function selbarIds({ groups = [], max = 7 } = {}) {
  const all = [];
  for (const g of groups) for (const id of (g.ids || g)) if (!all.includes(id)) all.push(id);
  const ctx = [];
  for (const g of groups) if (!['modify', 'edit', 'pin', 'clipboard'].includes(g.name)) for (const id of g.ids || []) if (ctx.length < CONTEXT_MAX && !ctx.includes(id) && !CONTEXT_SKIP(id)) ctx.push(id);
  const ids = [...ctx];
  for (const id of FIXED) if (all.includes(id) && !ids.includes(id)) ids.push(id);
  const shown = ids.slice(0, Math.max(0, max | 0));
  return { ids: shown, more: all.some((id) => !shown.includes(id)) };
}

export function selbarPlace({ box, view, bar, gap = 8 } = {}) {
  if (!box || !view || !bar) return null;
  if (box.x1 < view.x0 || box.x0 > view.x1 || box.y1 < view.y0 || box.y0 > view.y1) return null;
  const cx = (box.x0 + box.x1) / 2;
  let side = 'above', y = box.y0 - gap - bar.h;
  if (y < view.y0) { side = 'below'; y = box.y1 + gap; }
  if (y + bar.h > view.y1) y = Math.max(view.y0, view.y1 - bar.h);   // no room either side: stay inside
  let x = cx - bar.w / 2;
  x = Math.min(x, view.x1 - bar.w); x = Math.max(x, view.x0);
  return { x, y, side };
}

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
let memoryOn = true;
export function selbarOn() {
  const ls = store();
  if (!ls) return memoryOn;
  try { return ls.getItem(KEY) !== 'off'; } catch { return memoryOn; }
}
export function setSelbar(on) {
  const v = on !== false;
  memoryOn = v;
  const ls = store();
  try { if (ls) { if (v) ls.removeItem(KEY); else ls.setItem(KEY, 'off'); } } catch { /* this page only */ }
  try { globalThis.dispatchEvent?.(new CustomEvent(CHANGE_EVENT, { detail: { on: v } })); } catch { /* no events (Node) */ }
  return v;
}
export function onSelbarChange(fn) {
  const a = (e) => fn(e?.detail ? e.detail.on : selbarOn());
  const b = (e) => { if (!e || e.key === KEY || e.key === null) fn(selbarOn()); };
  globalThis.addEventListener?.(CHANGE_EVENT, a);
  globalThis.addEventListener?.('storage', b);
  return () => { globalThis.removeEventListener?.(CHANGE_EVENT, a); globalThis.removeEventListener?.('storage', b); };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-overlay-hook.js — a picture an add-on lays under the walls of a level's plan (0.14 MW.431). No DOM of its own: the owner of the
 * plan (picture-ui.js) draws it. A calculated map (signal, sound, daylight) is the first use: a canvas, the plan millimetres it covers.
 *
 *   setPlanOverlay(owner, storey, spec | null) → off()   spec { canvas, bounds: [x0, y0, x1, y1] (plan mm, y up), opacity 0-1 }; null clears.
 *                                                        One overlay per add-on (owner) and level; off() clears that one.
 *   overlaysOf(storey) → [{ owner, canvas, bounds, opacity }]     what the plan of that level (a level's GlobalId) draws
 *   onPlanOverlay(fn) → off()                                      fn() runs when any overlay changes (the plan draws again)
 */
const LIMIT_PX = 4096;
const live = new Map();   // storey → Map(owner → { canvas, bounds, opacity })
const subs = new Set();
const ok = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;

export function setPlanOverlay(owner, storey, spec) {
  const key = String(storey);
  if (spec === null || spec === undefined) { live.get(key)?.delete(owner); if (live.get(key)?.size === 0) live.delete(key); }
  else {
    const c = spec.canvas, b = spec.bounds;
    if (!c || typeof c.getContext !== 'function' || !(c.width > 0 && c.height > 0) || c.width > LIMIT_PX || c.height > LIMIT_PX) throw new Error('planOverlay: a canvas of at most ' + LIMIT_PX + ' px a side');   // i18n-ignore: developer error for the script that calls the planOverlay hook
    if (!Array.isArray(b) || b.length !== 4 || !b.every(ok) || !(b[2] > b[0]) || !(b[3] > b[1])) throw new Error('planOverlay: bounds [x0, y0, x1, y1] in plan mm');   // i18n-ignore: developer error for the script that calls the planOverlay hook
    if (!live.has(key)) live.set(key, new Map());
    live.get(key).set(owner, { canvas: c, bounds: b.slice(), opacity: Math.max(0, Math.min(1, Number(spec.opacity ?? 0.6))) });
  }
  for (const f of [...subs]) { try { f(); } catch (e) { console.error(e); } }
  return () => setPlanOverlay(owner, storey, null);
}
export const overlaysOf = (storey) => [...(live.get(String(storey)) || [])].map(([owner, v]) => ({ owner, ...v }));
export function onPlanOverlay(fn) { subs.add(fn); return () => subs.delete(fn); }

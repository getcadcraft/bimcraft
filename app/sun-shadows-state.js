/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-state.js (MW.320): the Sun shadows view switch. DOM-free.
 *   One date and one time of day for the whole session (the plan's switch and, later, the 3D sun path read the same two values:
 *   sunTime()), and per view (a plan's key) whether the shadows are on and their tone (a gray percentage, 5 to 90).
 *   sunTime() → { date: 'YYYY-MM-DD', minutes }      setSunTime({ date, minutes })
 *   sunView(key) → { on, tone }                       setSunView(key, { on, tone })
 *   sunShadowScene(input) → the scene part { pieces, holes, merged, tone, status, text } or null when off or the site has no place
 */
import { sunAtLocal, clockText, castTriangles, shadowRegions } from './sun-shadows.js';
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SUN_PSET = 'CadCraft_ViewSun';   // the project's set: one text per view key ('on|tone'), and '_when' ('date|minutes')
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
/** The text the file keeps for a view's switch and tone and for the shared date and time, as { key: text, _when: text }. */
export const sunStoredText = (key) => ({ [key]: (sunView(key).on ? '1' : '0') + '|' + sunView(key).tone, _when: sunTime().date + '|' + sunTime().minutes });
/**
 * Read what the file keeps into the session state (the switch and tone per view, and the one date and time). `seen` = what was already read from
 * or written to this file: an unchanged text is not applied again, so a time still being dragged is not put back. Returns true when something was applied.
 */
export function loadSunStored(w, seen = null) {
  let ps = null;
  try { const pj = projectOf(w); if (pj == null) return null; ps = w.readPset(pj, SUN_PSET); } catch (e) { return null; }   // null: the file is not readable yet (still opening): ask again
  if (!ps) return false;
  let applied = false;
  for (const [k, v] of Object.entries(ps)) {
    if (seen && seen[k] === String(v)) continue;
    if (seen) seen[k] = String(v);
    applied = true;
    const m = String(v).split('|');
    if (k === '_when') setSunTime({ date: m[0], minutes: Number(m[1]) });
    else setSunView(k, { on: m[0] === '1', tone: Number(m[1]) });
  }
  return applied;
}
/** An op (one undo step) that writes this view's switch and tone and the shared date and time to the file. */
export function storeSun(key) {
  return op((w) => {
    const pj = projectOf(w);
    w.upsertPset(pj, SUN_PSET, Object.entries(sunStoredText(key)).map(([k, v]) => [k, 'IFCLABEL', v]));
    return { id: pj, ids: [] };
  });
}

let when = { date: '2026-06-21', minutes: 15 * 60 };
const views = new Map();
export const sunTime = () => ({ ...when });
export function setSunTime(p = {}) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date)) && !Number.isNaN(Date.parse(p.date)) ? p.date : when.date;
  const minutes = Number.isFinite(Number(p.minutes)) ? Math.max(0, Math.min(1439, Math.round(Number(p.minutes)))) : when.minutes;
  when = { date, minutes };
  return sunTime();
}
const OFF = Object.freeze({ on: false, tone: 40 });
export const sunView = (key) => (key && views.get(key)) || OFF;
export function setSunView(key, patch = {}) {
  if (!key) return OFF;
  const cur = sunView(key), next = { on: patch.on === undefined ? cur.on : !!patch.on, tone: Number.isFinite(Number(patch.tone)) ? Math.max(5, Math.min(90, Math.round(Number(patch.tone)))) : cur.tone };
  if (!next.on && next.tone === OFF.tone) views.delete(key); else views.set(key, next);
  return sunView(key);
}

/**
 * The scene part. input = { site, solids: { tris, flat }, footprints, viewTop (mm over the ground), view, kernel (manifold-3d's CrossSection, or
 * null), when ({ date, minutes }, else the shared one), force (draw it though the view's switch is off: a study), tone }.
 * With the kernel: `pieces` are clean outlines (merged: true, holes clockwise) and `holes` is empty; without it they are the raw pieces.
 */
export function sunShadowScene({ site, solids = null, footprints = [], viewTop = Infinity, view, kernel = null, when: at = null, force = false, tone = null }) {
  const st = sunView(view);
  if ((!st.on && !force) || !site) return null;
  const t = at || when;
  const sun = sunAtLocal(site, t.date, t.minutes);
  if (sun.bad) return null;
  const out = { tone: tone ?? st.tone, date: t.date, minutes: t.minutes, pieces: [], holes: [], merged: false, down: !sun.up, alt: sun.alt, az: sun.az };
  if (!sun.up) { out.status = sun.status || null; out.text = sun.status ? { sunrise: clockText(sun.status.sunrise), sunset: clockText(sun.status.sunset) } : {}; return out; }
  const tris = solids?.tris || [];
  if (kernel) {
    try { out.pieces = shadowRegions(kernel, { tris, flat: solids?.flat, sun, footprints, viewTop }); out.merged = true; return out; } catch (e) { console.warn('sun shadows: ' + (e?.message || e)); }   // i18n-ignore: a console note; the raw pieces below still draw
  }
  out.pieces = castTriangles(tris, sun, 0, 250);
  out.holes = footprints;
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-state.js (MW.320): the Sun shadows view switch. DOM-free.
 *   One date and one time of day for the whole session (the plan's switch and, later, the 3D sun path read the same two values:
 *   sunTime()), and per view (a plan's key) whether the shadows are on and their tone (a gray percentage, 5 to 90).
 *   sunTime() → { date: 'YYYY-MM-DD', minutes }      setSunTime({ date, minutes })
 *   sunView(key) → { on, tone }                       setSunView(key, { on, tone })
 *   sunShadowScene(input) → the scene part { pieces, holes, clip, tone, status, text } or null when off or the site has no place
 *       input = { site: { lat, lon, tz, north }, walls: [{ poly, z0, z1 }], holes: [poly], view: key }
 */
import { sunAtLocal, shadowOf, clockText } from './sun-shadows.js';
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SUN_PSET = 'CadCraft_ViewSun';   // the project's set: one text per view key ('on|tone'), and '_when' ('date|minutes')
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
/** Read what the file keeps into the session state (the switch and tone per view, and the one date and time). Returns true when the file had any. */
export function loadSunStored(w) {
  let ps = null;
  try { const pj = projectOf(w); if (pj == null) return null; ps = w.readPset(pj, SUN_PSET); } catch (e) { return null; }   // null: the file is not readable yet (still opening): ask again
  if (!ps) return false;
  for (const [k, v] of Object.entries(ps)) {
    const m = String(v).split('|');
    if (k === '_when') setSunTime({ date: m[0], minutes: Number(m[1]) });
    else setSunView(k, { on: m[0] === '1', tone: Number(m[1]) });
  }
  return true;
}
/** An op (one undo step) that writes this view's switch and tone and the shared date and time to the file. */
export function storeSun(key) {
  return op((w) => {
    const pj = projectOf(w), v = sunView(key), t = sunTime();
    w.upsertPset(pj, SUN_PSET, [[key, 'IFCLABEL', (v.on ? '1' : '0') + '|' + v.tone], ['_when', 'IFCLABEL', t.date + '|' + t.minutes]]);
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

export function sunShadowScene({ site, prisms = [], holes = [], view }) {
  const st = sunView(view);
  if (!st.on || !site) return null;
  const sun = sunAtLocal(site, when.date, when.minutes);
  const out = { tone: st.tone, date: when.date, minutes: when.minutes, pieces: [], holes, down: !sun.up, alt: sun.alt, az: sun.az };
  if (sun.bad) return null;
  if (!sun.up) { out.status = sun.status || null; out.text = sun.status ? { sunrise: clockText(sun.status.sunrise), sunset: clockText(sun.status.sunset) } : {}; return out; }
  out.pieces = shadowOf(prisms, sun, { level: 0 }).pieces;
  return out;
}

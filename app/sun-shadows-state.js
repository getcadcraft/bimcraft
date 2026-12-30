/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-state.js (MW.320): the Sun shadows view switch. DOM-free.
 *   One date and one time of day for the whole session (the plan's switch and, later, the 3D sun path read the same two values:
 *   sunTime()), and per view (a plan's key) whether the shadows are on and their tone (a gray percentage, 5 to 90).
 *   sunTime(view?) → { date: 'YYYY-MM-DD', minutes }  setSunTime({ date, minutes }, view?): the view's named sun when it picks one, else the project's
 *   sunView(key) → { on, tone, sun? }                  setSunView(key, { on, tone, sun })   sun = a named sun's id, '' = the project sun
 *   Named suns (MW.1411): sunList() · cleanSuns(list) · sunNameError(name, list, exceptId) · addSun(name, when) · changeSun(id, patch) ·
 *     removeSun(id) → the view keys reset · sunUsers(id) → view keys · placedSunTime(sunId) · countPlaced(w, id)
 *   sunShadowScene(input) → the scene part { pieces, holes, merged, tone, status, text } or null when off or the site has no place
 */
import { sunAtLocal, clockText, castTriangles, shadowRegions } from './sun-shadows.js';
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const SUN_PSET = 'CadCraft_ViewSun';   // the project's set: one text per view key ('on|tone[|sun id]'), '_when' ('date|minutes') and '_suns' (the named suns, JSON)
export const MAX_SUNS = 24, MAX_SUN_NAME = 40;
const SHEETS = 'CadCraft_Sheets';   // views-model.js SHEETS_PSET
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const viewText = (key) => { const v = sunView(key); return (v.on ? '1' : '0') + '|' + v.tone + (v.sun ? '|' + v.sun : ''); };
/** The text the file keeps for these views' switch, tone and sun, the project's date and time and the named suns, as { key: text, _when, _suns }. */
export const sunStoredText = (key) => ({ ...Object.fromEntries([].concat(key).filter(Boolean).map((k) => [k, viewText(k)])), _when: when.date + '|' + when.minutes, _suns: JSON.stringify(suns) });
/**
 * Read what the file keeps into the session state (the switch, tone and sun per view, the project's date and time, the named suns). `seen` = what
 * was already read from or written to this file: an unchanged text is not applied again, so a time still being dragged is not put back; an empty
 * `seen` is another file, so nothing of the last one stays. A text `seen` has and the file no longer does (an undo) goes back to nothing.
 * Returns true when something was applied, null when the file is not readable yet (ask again).
 */
export function loadSunStored(w, seen = null) {
  let ps = null;
  try { const pj = projectOf(w); if (pj == null) return null; ps = w.readPset(pj, SUN_PSET); } catch (e) { return null; }   // null: the file is not readable yet (still opening): ask again
  let applied = false;
  if (seen && !Object.keys(seen).length) { suns = []; for (const [k, v] of views) if (v.sun) setSunView(k, { sun: '' }); }
  for (const k of Object.keys(seen || {})) {
    if (ps && k in ps) continue;
    delete seen[k];
    if (k === '_when') continue;
    applied = true;
    if (k === '_suns') suns = []; else views.delete(k);
  }
  if (!ps) return applied;
  for (const [k, v] of Object.entries(ps)) {
    if (seen && seen[k] === String(v)) continue;
    if (seen) seen[k] = String(v);
    applied = true;
    const m = String(v).split('|');
    if (k === '_suns') { try { suns = cleanSuns(JSON.parse(String(v))); } catch (e) { suns = []; } }
    else if (k === '_when') setSunTime({ date: m[0], minutes: Number(m[1]) });
    else setSunView(k, { on: m[0] === '1', tone: Number(m[1]), sun: m[2] || '' });
  }
  return applied;
}
/** The placed views on the sheets that keep a sun follow it (their 'date|minutes'); a removed sun's go back to the view's own. */
function followSheets(w, pj, removed) {
  const rows = [];
  for (const [id, v] of Object.entries(w.readPset(pj, SHEETS) || {})) {
    if (!/^sheet-\d+$/.test(id)) continue;
    let s = null, changed = false;
    try { s = JSON.parse(String(v)); } catch (e) { continue; }
    if (!Array.isArray(s?.views)) continue;
    for (const x of s.views) {
      if (!x?.sunId) continue;
      if (x.sunId === removed) { delete x.sunId; delete x.sun; changed = true; continue; }
      const t = placedSunTime(x.sunId);
      if (t && x.sun !== t.date + '|' + t.minutes) { x.sun = t.date + '|' + t.minutes; changed = true; }
    }
    if (changed) rows.push([id, 'IFCTEXT', JSON.stringify(s)]);
  }
  if (rows.length) w.upsertPset(pj, SHEETS, rows);
}
/** How many placed views on the sheets keep this sun. */
export function countPlaced(w, id) {
  let n = 0;
  try {
    for (const [k, v] of Object.entries(w.readPset(projectOf(w), SHEETS) || {})) if (/^sheet-\d+$/.test(k)) n += (JSON.parse(String(v))?.views || []).filter((x) => x?.sunId === id).length;
  } catch (e) { /* a sheet that does not read counts nothing */ }
  return n;
}
/** An op (one undo step) that writes these views' switch, tone and sun, the project's date and time and the named suns to the file. */
export function storeSun(key, { removed = null } = {}) {
  return op((w) => {
    const pj = projectOf(w);
    const had = w.readPset(pj, SUN_PSET)?._suns !== undefined;
    w.upsertPset(pj, SUN_PSET, Object.entries(sunStoredText(key)).filter(([k]) => k !== '_suns' || had || suns.length).map(([k, v]) => [k, k === '_suns' ? 'IFCTEXT' : 'IFCLABEL', v]));
    followSheets(w, pj, removed);
    return { id: pj, ids: [] };
  });
}

/* ---- named suns (MW.1411) ---- */
const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && !Number.isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const tidyName = (n) => String(n ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
/** Why a name cannot be a sun's: 'empty' | 'long' | 'taken' | null. Names are unique without regard to case. */
export function sunNameError(name, list = suns, exceptId = null) {
  const n = tidyName(name);
  if (!n) return 'empty';
  if (n.length > MAX_SUN_NAME) return 'long';
  return list.some((s) => s.id !== exceptId && s.name.toLowerCase() === n.toLowerCase()) ? 'taken' : null;
}
/** A list from a file held to what a sun list may be: at most 24, each an id, a unique name of 1 to 40 characters, a date and a time of day. */
export function cleanSuns(list) {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_SUNS) break;
    const minutes = s?.minutes;
    if (!s || !/^sun-\d{1,6}$/.test(String(s.id)) || out.some((x) => x.id === s.id) || sunNameError(s.name, out) || !validDate(s.date) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1439) continue;
    out.push({ id: s.id, name: tidyName(s.name), date: s.date, minutes });
  }
  return out;
}
let suns = [];
export const sunList = () => suns.map((s) => ({ ...s }));
const sunById = (id) => (id ? suns.find((s) => s.id === id) || null : null);
/** A new named sun at this date and time. → { sun } or { error: 'empty' | 'long' | 'taken' | 'full' }. */
export function addSun(name, at = when) {
  if (suns.length >= MAX_SUNS) return { error: 'full' };
  const error = sunNameError(name);
  if (error) return { error };
  let n = 1;
  const used = new Set([...suns.map((s) => s.id), ...[...views.values()].map((v) => v.sun)]);
  while (used.has('sun-' + n)) n++;
  const sun = { id: 'sun-' + n, name: tidyName(name), date: validDate(at?.date) ? at.date : when.date, minutes: Number.isFinite(at?.minutes) ? Math.max(0, Math.min(1439, Math.round(at.minutes))) : when.minutes };
  suns.push(sun);
  return { sun: { ...sun } };
}
/** Rename or set the date or time of a named sun. → { sun } or { error: 'gone' | 'empty' | 'long' | 'taken' | 'date' }. */
export function changeSun(id, patch = {}) {
  const s = sunById(id);
  if (!s) return { error: 'gone' };
  if (patch.name !== undefined) { const error = sunNameError(patch.name, suns, id); if (error) return { error }; }
  if (patch.date !== undefined && !validDate(patch.date)) return { error: 'date' };
  if (patch.name !== undefined) s.name = tidyName(patch.name);
  if (patch.date !== undefined) s.date = patch.date;
  if (Number.isFinite(patch.minutes)) s.minutes = Math.max(0, Math.min(1439, Math.round(patch.minutes)));
  return { sun: { ...s } };
}
/** The view keys that pick this sun. */
export const sunUsers = (id) => [...views].filter(([, v]) => v.sun === id).map(([k]) => k);
/** Remove a named sun; the views that picked it go back to the project sun. → their keys. */
export function removeSun(id) {
  const reset = sunUsers(id);
  suns = suns.filter((s) => s.id !== id);
  for (const k of reset) setSunView(k, { sun: '' });
  return reset;
}
/** The date and time a placed view's sun id stands for: 'project' or a named sun; null when it is gone. */
export function placedSunTime(sunId) {
  const s = sunId === 'project' ? when : sunById(sunId);
  return s ? { date: s.date, minutes: s.minutes } : null;
}

let when = { date: '2026-06-21', minutes: 15 * 60 };
const views = new Map();
/** The named sun this view picks, or null (the project sun). */
export const viewNamedSun = (view) => { const s = view ? sunById(sunView(view).sun) : null; return s ? { ...s } : null; };
export const sunTime = (view) => { const s = view ? sunById(sunView(view).sun) : null; return s ? { date: s.date, minutes: s.minutes } : { ...when }; };
export function setSunTime(p = {}, view = null) {
  const named = view ? sunById(sunView(view).sun) : null, was = named || when;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date)) && !Number.isNaN(Date.parse(p.date)) ? p.date : was.date;
  const minutes = Number.isFinite(Number(p.minutes)) ? Math.max(0, Math.min(1439, Math.round(Number(p.minutes)))) : was.minutes;
  if (named) Object.assign(named, { date, minutes }); else when = { date, minutes };
  return sunTime(view);
}
const OFF = Object.freeze({ on: false, tone: 40 });
export const sunView = (key) => (key && views.get(key)) || OFF;
export function setSunView(key, patch = {}) {
  if (!key) return OFF;
  const cur = sunView(key), next = { on: patch.on === undefined ? cur.on : !!patch.on, tone: Number.isFinite(Number(patch.tone)) ? Math.max(5, Math.min(90, Math.round(Number(patch.tone)))) : cur.tone };
  const sun = patch.sun === undefined ? cur.sun : /^sun-\d{1,6}$/.test(String(patch.sun)) ? String(patch.sun) : '';
  if (sun) next.sun = sun;
  if (!next.on && next.tone === OFF.tone && !sun) views.delete(key); else views.set(key, next);
  return sunView(key);
}

/**
 * The scene part. input = { site, solids: { tris, flat }, footprints, viewTop (mm over the ground), view, kernel (manifold-3d's CrossSection, or
 * null), when ({ date, minutes }, else the view's sun), force (draw it though the view's switch is off: a study), tone }.
 * With the kernel: `pieces` are clean outlines (merged: true, holes clockwise) and `holes` is empty; without it they are the raw pieces.
 */
export function sunShadowScene({ site, solids = null, footprints = [], viewTop = Infinity, view, kernel = null, when: at = null, force = false, tone = null }) {
  const st = sunView(view);
  if ((!st.on && !force) || !site) return null;
  const t = at || sunTime(view);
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

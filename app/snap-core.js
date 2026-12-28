/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-core.js — the one snap list for every plan tool (0.12.2 FX.718). No DOM: bin/test-bimcraft.mjs --snap runs it in Node.
 *
 *   SNAP_KINDS        the object snap kinds: { id, rank, def }. id = the `kind` snapPoint() returns and the plan draws a marker for;
 *                     rank = which wins when several are in reach (lower first: end 0, edge .3, intersection .5, centre .6, middle 1,
 *                     perpendicular 1.5, scan wall face 1.9, scanned point 2; "nearest on" is last, it is the fallback)
 *   ANGLE_STEPS       the angle steps the settings offer (0 = off)
 *   effective(app, studio) → { kinds: {id: bool}, angle, length, track, obj, steps, ortho, labels }   what is in force
 *       app    this app's own record { kinds: {id: true|false|'studio'}, angle: number|'studio', track: bool|'studio', length: 'auto'|number(mm),
 *              obj, steps, ortho, labels }  (missing = 'studio' for kinds, angle and track)
 *       studio the Studio-wide record { kinds: {id: bool}, angle, track }  (Settings › Global › Snapping; the same key for every app)
 *   current() / setCurrent(eff)   the settings snapPoint() (model-tools.js) reads when a caller does not say; defaults = the behaviour before 0.12.2
 *   kindOn(id)        is this kind in force right now (the object snap master and the kind's own switch)
 *   parseAngle(text)  '22.5' | '22,5°' → degrees | null
 *   store(storage, key)  a small read / write over localStorage-like storage that never throws
 * Storage keys (any app on this origin may read the Studio one):
 *   cc-snap-studio      JSON { v: 1, kinds: {id: bool}, angle: deg, track: bool }          Settings › Global › Snapping
 *   bimcraft.snap       JSON { v: 1, kinds: {id: true|false|'studio'}, angle, track, length, obj, steps, ortho, labels }   BimCraft's own
 */
export const SNAP_KINDS = Object.freeze([
  { id: 'end', rank: 0, def: true },
  { id: 'grid', rank: 0, def: true },
  { id: 'edge', rank: 0.3, def: true },
  { id: 'int', rank: 0.5, def: true },
  { id: 'centre', rank: 0.6, def: true },
  { id: 'mid', rank: 1, def: true },
  { id: 'perp', rank: 1.5, def: true },
  { id: 'scanface', rank: 1.9, def: true },   // a wall face fitted through a point cloud's slice (scan-faces.js): just above a single scanned point
  { id: 'cloud', rank: 2, def: true },
  { id: 'on', rank: 9, def: true },
]);
export const KIND_IDS = Object.freeze(SNAP_KINDS.map((k) => k.id));
export const RANK = Object.freeze(Object.fromEntries(SNAP_KINDS.map((k) => [k.id, k.rank])));
export const ANGLE_STEPS = Object.freeze([0, 5, 10, 15, 22.5, 30, 45, 90]);
export const DEFAULT_ANGLE = 15;

export const studioDefaults = () => ({ v: 1, kinds: Object.fromEntries(SNAP_KINDS.map((k) => [k.id, k.def])), angle: DEFAULT_ANGLE, track: false });
export const appDefaults = () => ({ v: 1, kinds: Object.fromEntries(SNAP_KINDS.map((k) => [k.id, 'studio'])), angle: 'studio', track: 'studio', length: 'auto', obj: true, steps: true, ortho: false, labels: true, reach: 350 });   // 0.14 MW.447: reach = how far a block's connector pulls (mm; 0 = off)

export function parseAngle(text) {
  const s = String(text ?? '').replace(',', '.').replace(/[°\s]|deg/gi, '');
  if (s === '') return null;
  const v = Number(s);
  return Number.isFinite(v) && v >= 0 && v <= 180 ? v : null;
}
const angleOk = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180 ? v : null);

export function cleanStudio(raw) {
  const d = studioDefaults(), r = raw && typeof raw === 'object' ? raw : {};
  for (const k of KIND_IDS) if (typeof r.kinds?.[k] === 'boolean') d.kinds[k] = r.kinds[k];
  const a = angleOk(r.angle); if (a !== null) d.angle = a;
  if (typeof r.track === 'boolean') d.track = r.track;
  return d;
}
export function cleanApp(raw) {
  const d = appDefaults(), r = raw && typeof raw === 'object' ? raw : {};
  for (const k of KIND_IDS) { const v = r.kinds?.[k]; if (typeof v === 'boolean' || v === 'studio') d.kinds[k] = v; }
  if (r.angle === 'studio') d.angle = 'studio'; else { const a = angleOk(r.angle); if (a !== null) d.angle = a; }
  if (typeof r.track === 'boolean' || r.track === 'studio') d.track = r.track;
  if (r.length === 'auto') d.length = 'auto'; else if (typeof r.length === 'number' && Number.isFinite(r.length) && r.length >= 0 && r.length <= 1e6) d.length = r.length;
  for (const k of ['obj', 'steps', 'ortho', 'labels']) if (typeof r[k] === 'boolean') d[k] = r[k];
  if (typeof r.reach === 'number' && Number.isFinite(r.reach) && r.reach >= 0 && r.reach <= 100000) d.reach = r.reach;
  return d;
}

/** What is in force: the app's own row, or the Studio's where the app says 'studio'. */
export function effective(appRaw, studioRaw) {
  const a = cleanApp(appRaw), s = cleanStudio(studioRaw);
  const kinds = {};
  for (const k of KIND_IDS) kinds[k] = a.kinds[k] === 'studio' ? !!s.kinds[k] : !!a.kinds[k];
  return {
    kinds, angle: a.angle === 'studio' ? s.angle : a.angle, track: a.track === 'studio' ? !!s.track : !!a.track,
    length: a.length, obj: a.obj, steps: a.steps, ortho: a.ortho, labels: a.labels, reach: a.reach,
  };
}

let CUR = effective(null, null);
export const current = () => CUR;
export const setCurrent = (eff) => { CUR = eff && eff.kinds ? eff : effective(null, null); return CUR; };
export const kindOn = (id) => CUR.obj && CUR.kinds[id] !== false;

export function store(storage, key) {
  return {
    get() { try { const v = storage?.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } },
    set(v) { try { storage?.setItem(key, JSON.stringify(v)); return true; } catch { return false; } },
    drop() { try { storage?.removeItem(key); } catch { /* private window */ } },
  };
}

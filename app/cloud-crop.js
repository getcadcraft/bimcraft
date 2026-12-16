/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-crop.js — a crop box for a point cloud (0.14): the points outside a box are not drawn, not measured and not snapped to.
 * Pure: no DOM, no three.js (the test runs it in Node). The box lives in MODEL space (the first model's IFC coordinates, metres,
 * Z up), not in the cloud's own space: a cloud that was turned, registered or placed still meets the same box. The drawing
 * (pointcloud-three.js setCrop) cuts where the points are drawn, on the graphics card; nothing here is run per point per frame.
 *
 *   crop = { on, hideInside, center [x, y, z], size [x, y, z], angle }   angle = degrees about the vertical, counter-clockwise from above
 *   normalizeCrop(c) → crop (finite numbers, sizes ≥ 0.01 m, angle in (−180, 180]) · cropKey(c) → string · sameCrop(a, b)
 *   keeps(crop, p) → true when the model-space point p [x, y, z] is kept (a box that is off keeps everything)
 *   boxToModel(crop) / modelToBox(crop) → column-major 4 × 4 (doubles): the box's own axes (middle = 0) ↔ model space
 *   fitBounds(min, max, margin = 0.1) → crop  the box round a model-space box (axis-aligned, angle 0), on
 *   unionBounds(list of { min, max }) → { min, max } | null
 *   moveFace(crop, axis 0|1|2, side −1|+1, s) → crop   the face reaches s (metres along the box's own axis, from its middle); the other face stays
 *   encodeCrop(c) / decodeCrop(s) → text kept on a saved 3D view ("cx cy cz sx sy sz angle on hide") / crop | null (untrusted: checked)
 *   loadCrop(name) / saveCrop(name, crop)   the working box as an older build kept it: per file name in this browser (read once, to move it into the project)
 *   scanId(info) → 8 hex digits   (0.15 MW.627) a scan's stable id: file name + byte size + the bounds its header states
 *   readCloudCrop(w, name, id) → crop | null | undefined   the working box kept IN THE PROJECT FILE (set CadCraft_CloudCrop on the project, one row per scan: name#id):
 *       undefined = the file has no row for this cloud, null = the box was taken away on purpose; a name-only row of an older build is read until the scan has its own
 *   setCloudCrop(name, crop | null, id) → op   one change on the main undo stack: Undo and Redo of the editor move the box
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
export const MIN_SIZE = 0.01;
export const CROP_PSET = 'CadCraft_CloudCrop';
const LIMIT = 1e9;
const KEY = 'cadcraft.cloudcrop', KEEP = 40;
export const NO_CROP = Object.freeze({ on: false, hideInside: false, center: [0, 0, 0], size: [1, 1, 1], angle: 0 });

const fin = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < LIMIT;
const wrap = (a) => { const v = ((Number(a) || 0) % 360 + 540) % 360 - 180; return Math.round((v === -180 ? 180 : v) * 1e4) / 1e4; };
const r6 = (x) => Math.round(x * 1e6) / 1e6;

export function normalizeCrop(c) {
  const v3 = (a, d) => [0, 1, 2].map((k) => (fin(Number(a?.[k])) ? Number(a[k]) : d[k]));
  const size = v3(c?.size, NO_CROP.size).map((s) => Math.max(MIN_SIZE, Math.abs(s)));
  return { on: !!c?.on, hideInside: !!c?.hideInside, center: v3(c?.center, NO_CROP.center), size, angle: wrap(c?.angle) };
}
export const cropKey = (c) => { const x = normalizeCrop(c); return [x.on ? 1 : 0, x.hideInside ? 1 : 0, ...x.center.map(r6), ...x.size.map(r6), x.angle].join(' '); };
export const sameCrop = (a, b) => cropKey(a) === cropKey(b);

const cs = (deg) => { const q = deg / 90; if (Number.isInteger(q)) { const k = ((q % 4) + 4) % 4; return [[1, 0, -1, 0][k], [0, 1, 0, -1][k]]; } const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };

/** Is this model-space point kept? */
export function keeps(crop, p) {
  const c = normalizeCrop(crop);
  if (!c.on) return true;
  const [co, si] = cs(-c.angle), dx = p[0] - c.center[0], dy = p[1] - c.center[1], dz = p[2] - c.center[2];
  const lx = co * dx - si * dy, ly = si * dx + co * dy;
  const inside = Math.abs(lx) <= c.size[0] / 2 && Math.abs(ly) <= c.size[1] / 2 && Math.abs(dz) <= c.size[2] / 2;
  return c.hideInside ? !inside : inside;
}

export function boxToModel(crop) {
  const c = normalizeCrop(crop), [co, si] = cs(c.angle);
  return [co, si, 0, 0, -si, co, 0, 0, 0, 0, 1, 0, c.center[0], c.center[1], c.center[2], 1];
}
export function modelToBox(crop) {
  const c = normalizeCrop(crop), [co, si] = cs(-c.angle);
  const m = [co, si, 0, 0, -si, co, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const tx = -c.center[0], ty = -c.center[1], tz = -c.center[2];
  m[12] = co * tx - si * ty; m[13] = si * tx + co * ty; m[14] = tz;
  return m;
}

export function unionBounds(list) {
  let lo = null, hi = null;
  for (const b of list || []) {
    if (!b?.min || !b?.max || ![...b.min, ...b.max].every(fin)) continue;
    lo = lo ? lo.map((x, k) => Math.min(x, b.min[k])) : [...b.min];
    hi = hi ? hi.map((x, k) => Math.max(x, b.max[k])) : [...b.max];
  }
  return lo ? { min: lo, max: hi } : null;
}

export function fitBounds(min, max, margin = 0.1) {
  const center = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const size = [0, 1, 2].map((k) => Math.max(MIN_SIZE, max[k] - min[k] + 2 * margin));
  return normalizeCrop({ on: true, hideInside: false, center, size, angle: 0 });
}

export function moveFace(crop, axis, side, s) {
  const c = normalizeCrop(crop), h = c.size[axis] / 2;
  let lo = -h, hi = h;
  if (side > 0) hi = Math.max(lo + MIN_SIZE, s); else lo = Math.min(hi - MIN_SIZE, s);
  const [co, si] = cs(c.angle), shift = (lo + hi) / 2;
  const dir = axis === 0 ? [co, si, 0] : axis === 1 ? [-si, co, 0] : [0, 0, 1];
  const size = c.size.slice(); size[axis] = hi - lo;
  return normalizeCrop({ ...c, size, center: c.center.map((v, k) => v + dir[k] * shift) });
}

export function encodeCrop(c) {
  const x = normalizeCrop(c);
  return [...x.center, ...x.size, x.angle].map((v) => r6(v)).join(' ') + ' ' + (x.on ? 1 : 0) + ' ' + (x.hideInside ? 1 : 0);
}
export function decodeCrop(s) {
  const a = String(s ?? '').trim().split(/\s+/).map(Number);
  if (a.length !== 9 || !a.every(fin) || a[3] <= 0 || a[4] <= 0 || a[5] <= 0) return null;
  return normalizeCrop({ center: a.slice(0, 3), size: a.slice(3, 6), angle: a[6], on: a[7] === 1, hideInside: a[8] === 1 });
}

const stem = (name) => String(name || '').replace(/\.(las|laz|e57|ply|obj|usdz|usdc|glb|pcd|ptx|pts|xyz)$/i, '').toLowerCase();
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
export function loadCrop(name) { const v = read()[stem(name)]; return v ? decodeCrop(encodeCrop(v)) : null; }
export function saveCrop(name, crop) {
  const all = read(), k = stem(name);
  delete all[k];
  if (crop) all[k] = normalizeCrop(crop);
  for (const old of Object.keys(all).slice(0, -KEEP)) delete all[old];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private window: this visit only */ }
}

// ---- 0.15 MW.627: the working box lives in the project file
/**
 * A scan's stable id: eight hex digits worked out from its file name, byte size and the bounds its header states (null when it states none), so two scans that
 * happen to share a file name keep their own boxes, and the same file opened again (or on another computer) finds its box. info = readCloudInfo()'s answer.
 */
export function scanId(info) {
  if (!info) return '';
  const r = (v) => (Array.isArray(v) || ArrayBuffer.isView(v) ? [...v].slice(0, 3).map((x) => (Number.isFinite(Number(x)) ? Math.round(Number(x) * 100) / 100 : 'n')).join(',') : '-');
  const text = [stem(info.name), Number(info.size) || 0, r(info.min), r(info.max)].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const rowName = (name, id = '') => 'Crop: ' + stem(name).slice(0, 120) + (id ? '#' + String(id).slice(0, 16) : '');
const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };
const parse = (v) => { if (v === undefined || v === null) return undefined; if (String(v).trim() === 'none') return null; return decodeCrop(v) || undefined; };
/**
 * The box kept in the file for this scan: crop | null (taken away on purpose) | undefined (no row). With an id (scanId) its own row is read; a row made by an older
 * build (the file name alone) is read only while no scan of that name has a row of its own, and `legacy` says so (the caller moves it to the id's row once).
 */
export function readCloudCrop(w, name, id = '') {
  const pj = projectOf(w);
  if (pj == null || !stem(name)) return undefined;
  let ps = null;
  try { ps = w.readPset(pj, CROP_PSET); } catch (e) { ps = null; }
  if (!ps) return undefined;
  if (id) {
    const mine = parse(ps[rowName(name, id)]);
    if (mine !== undefined) return mine;
    const pre = rowName(name) + '#';
    if (Object.keys(ps).some((k) => k.startsWith(pre))) return undefined;   // another scan of this name has its own row: the name-only row is not this one's
  }
  return parse(ps[rowName(name)]);
}
/** Does the file hold an old name-only row for this scan and none of its own? (it is moved to the id's row on open) */
export function legacyCloudCrop(w, name, id) {
  if (!id) return false;
  const pj = projectOf(w);
  let ps = null;
  try { ps = pj == null ? null : w.readPset(pj, CROP_PSET); } catch (e) { ps = null; }
  return !!ps && ps[rowName(name)] !== undefined && ps[rowName(name, id)] === undefined && !Object.keys(ps).some((k) => k.startsWith(rowName(name) + '#'));
}
export function setCloudCrop(name, crop, id = '') {
  return op((w) => {
    const pj = projectOf(w);
    if (pj == null || !stem(name)) throw Object.assign(new Error('pc.crop.err.project'), { key: 'pc.crop.err.project' });
    w.upsertPset(pj, CROP_PSET, [[rowName(name, id), 'IFCTEXT', crop ? encodeCrop(crop) : 'none']]);
    if (id) {   // the old name-only row (shared by every scan of that name) goes: this scan has its own now
      const d = w.defNamed(pj, CROP_PSET), old = rowName(name);
      if (d) {
        const keep = [], gone = [];
        for (const h of d.line.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); (val(p?.Name) === old ? gone : keep).push(h); }
        if (gone.length) { const ps = w.touch(d.def); ps.HasProperties = keep; w.write(ps); for (const h of gone) w.dropTree(h.value); }
      }
    }
    return { id: pj, ids: [pj] };
  });
}

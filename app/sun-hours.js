/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-hours.js (MW.581): how long the direct sun reaches each point of a room's floor and of the site, for a day or the 21st of
 * every month. DOM-free; our own design. Early-design aid on a clear sky, not a compliance calculation.
 *
 *   The sun is placed every `step` minutes of the local day (sun-shadows.js sunAtLocal: place, date, time zone, site north). A point
 *   is lit at a sample when the ray from the point toward the sun meets no triangle of a blocking product (walls, slabs, roofs,
 *   columns, doors, neighbours, trees); glass (windows, curtain walls) lets the ray through, openings left in a wall by its window
 *   are open. Each sample stands for `step` minutes: hours = lit samples × step / 60 (the error is at most one step at each end of
 *   the day). Nothing here knows the DOM or the model reader: the page hands in triangles.
 *
 *   sunSamples(site, date, step) → [{ min, dir: [x, y, z] }]    the sun-up samples of a date (unit vector toward the sun, model axes)
 *   blockersOf(prods) → [{ tr, box }]                           the products that stop the sun (no spaces, no glass)
 *   rayBlocked(o, d, blockers) → boolean                        Möller–Trumbore against every triangle, a box test first
 *   sunHours(points, blockers, samples, step, { tick, stopped }) → Promise<Float64Array>   hours per point [x, y, z] (m)
 *   summarize(hours, target) → { mean, min, max, over, n }      over = share of points at or above target hours (0..1)
 *   siteGrid(prods, { spacing, margin, max, level }) → { points: [[x, y, z]…], spacing, box }   points on the ground around the building
 *   monthDates(year) → the 21st of each month; runDay / runYear(groups, blockers, site, …) → results per group; pointsCsv(rows, head) → text
 *   (a room's points come from daylight-bim-sky.js roomGrid: the daylight grid's spacing and height; the page passes them in as groups)
 *   Errors are codes (no text): 'no-site', 'no-points', 'bad-date', 'stopped'.
 */
import { sunAtLocal } from './sun-shadows.js';

export const DEFAULTS = Object.freeze({ step: 10, target: 2, height: 0.85, siteSpacing: 1, siteMargin: 10 });
const GLASS = /^IFC(WINDOW|CURTAINWALL|SPACE|OPENINGELEMENT|OPENINGSTANDARDCASE)$/;
const EPS = 1e-9;

/** The 21st of each month as 'YYYY-MM-DD'. */
export const monthDates = (year = 2026) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}-21`);

/** Sun-up samples of one date, one every `step` minutes from 00:00 (the sample's minute is the start of its slice, taken at the slice middle). */
export function sunSamples(site, date, step = DEFAULTS.step) {
  if (!site || !Number.isFinite(Number(site.lat)) || !Number.isFinite(Number(site.lon))) throw new Error('no-site');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('bad-date');
  const st = Math.max(1, Math.min(60, Math.round(Number(step)) || DEFAULTS.step)), out = [];
  for (let m = 0; m < 1440; m += st) {
    const s = sunAtLocal(site, date, m + st / 2);
    if (s.bad) throw new Error('bad-date');
    if (s.up && s.dir) out.push({ min: m, dir: s.dir, alt: s.alt, az: s.az });
  }
  return out;
}

const boxOf = (tr) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < tr.length; i += 3) for (let k = 0; k < 3; k++) { const v = tr[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return { lo, hi }; };
/** The products that stop the sun, from gatherRooms(…, { keep: true }).prods (Map id → { cls, tr, box }). Glass lets the sun through. */
export function blockersOf(prods, glass = null) {   // glass (MW.1634): the ids of curtain systems' glass panes
  const out = [];
  for (const [id, p] of prods || []) if (p && p.tr && p.tr.length && !GLASS.test(p.cls || '') && !glass?.has(id)) out.push({ tr: p.tr, box: p.box || boxOf(p.tr), cls: p.cls });
  return out;
}

const hitsBox = (o, d, b) => {   // slab test, the ray from o along d (t > 0)
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < EPS) { if (o[k] < b.lo[k] - 1e-6 || o[k] > b.hi[k] + 1e-6) return false; continue; }
    let a = (b.lo[k] - 1e-6 - o[k]) / d[k], c = (b.hi[k] + 1e-6 - o[k]) / d[k];
    if (a > c) { const x = a; a = c; c = x; }
    if (a > t0) t0 = a; if (c < t1) t1 = c;
    if (t0 > t1) return false;
  }
  return true;
};
const T_MIN = 1e-4;   // a metre tenth of a millimetre: a point lying on a face is not blocked by it
function hitsTris(o, d, tr) {
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const e1x = tr[i + 3] - tr[i], e1y = tr[i + 4] - tr[i + 1], e1z = tr[i + 5] - tr[i + 2];
    const e2x = tr[i + 6] - tr[i], e2y = tr[i + 7] - tr[i + 1], e2z = tr[i + 8] - tr[i + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det, sx = o[0] - tr[i], sy = o[1] - tr[i + 1], sz = o[2] - tr[i + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > T_MIN) return true;
  }
  return false;
}
/** Does anything of `blockers` lie on the ray from o along the unit vector d. */
export function rayBlocked(o, d, blockers) {
  for (const b of blockers) if (hitsBox(o, d, b.box) && hitsTris(o, d, b.tr)) return true;
  return false;
}

/**
 * Hours of direct sun at each point. `tick(done, total)` (may be async) is awaited every few points so the page can paint and stop;
 * `stopped()` true ends the run with the error 'stopped'. Points higher than the sun's ray starts are not special: the ray starts at the point.
 */
export async function sunHours(points, blockers, samples, step = DEFAULTS.step, { tick = null, stopped = null, every = 8 } = {}) {
  if (!points?.length) throw new Error('no-points');
  const h = new Float64Array(points.length), hs = (Number(step) || DEFAULTS.step) / 60;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    // blockers whose box the ray to any sun direction can reach: keep those not wholly below the point or wholly beyond the day's reach
    let lit = 0;
    for (const s of samples) if (!rayBlocked(p, s.dir, blockers)) lit++;
    h[i] = lit * hs;
    if (i % every === every - 1) { if (stopped?.()) throw new Error('stopped'); if (tick) await tick(i + 1, points.length); }
  }
  return h;
}

/** Mean, least, greatest and the share of points at or above the target hours. */
export function summarize(hours, target = DEFAULTS.target) {
  const n = hours.length;
  if (!n) return { mean: 0, min: 0, max: 0, over: 0, n: 0 };
  let s = 0, lo = Infinity, hi = -Infinity, over = 0;
  for (const v of hours) { s += v; if (v < lo) lo = v; if (v > hi) hi = v; if (v >= target - 1e-9) over++; }
  return { mean: s / n, min: lo, max: hi, over: over / n, n };
}

/** Height of the highest upward-facing triangle of `tris` above (x, y), or null: a bucket index over the plan keeps it quick on a big terrain mesh. */
function surfaceIndex(list, box, cells = 64) {
  const w = Math.max(1e-6, box.hi[0] - box.lo[0]) / cells, h = Math.max(1e-6, box.hi[1] - box.lo[1]) / cells, grid = new Map();
  const cx = (x) => Math.max(0, Math.min(cells - 1, Math.floor((x - box.lo[0]) / w))), cy = (y) => Math.max(0, Math.min(cells - 1, Math.floor((y - box.lo[1]) / h)));
  const tris = [];
  for (const b of list) {
    const tr = b.tr;
    for (let i = 0; i + 8 < tr.length; i += 9) {
      const ux = tr[i + 3] - tr[i], uy = tr[i + 4] - tr[i + 1], vx = tr[i + 6] - tr[i], vy = tr[i + 7] - tr[i + 1];
      if (Math.abs(ux * vy - uy * vx) < 1e-9) continue;   // straight up or down: no top to stand on
      const id = tris.length; tris.push([tr, i]);
      const x0 = Math.min(tr[i], tr[i + 3], tr[i + 6]), x1 = Math.max(tr[i], tr[i + 3], tr[i + 6]), y0 = Math.min(tr[i + 1], tr[i + 4], tr[i + 7]), y1 = Math.max(tr[i + 1], tr[i + 4], tr[i + 7]);
      for (let a = cx(x0); a <= cx(x1); a++) for (let c = cy(y0); c <= cy(y1); c++) { const k = a * cells + c; (grid.get(k) || grid.set(k, []).get(k)).push(id); }
    }
  }
  return (x, y) => {
    let best = null;
    for (const id of grid.get(cx(x) * cells + cy(y)) || []) {
      const [tr, i] = tris[id];
      const ax = tr[i], ay = tr[i + 1], bx = tr[i + 3], by = tr[i + 4], qx = tr[i + 6], qy = tr[i + 7];
      const d = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy);
      const l1 = ((by - qy) * (x - qx) + (qx - bx) * (y - qy)) / d, l2 = ((qy - ay) * (x - qx) + (ax - qx) * (y - qy)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
      const z = l1 * tr[i + 2] + l2 * tr[i + 5] + l3 * tr[i + 8];
      if (best === null || z > best) best = z;
    }
    return best;
  };
}

/**
 * Ground points. The ground is the model's terrain (every IFCGEOGRAPHICELEMENT: points sit on the highest upward surface under them, so a
 * slope or a building pad is followed and the terrain's own hills shade it); without one, a large thin slab or block covering half the
 * model's plan, taken flat at its top; without that, a square of ground `margin` around the building at the model's lowest level.
 * Points under a wall, slab, column or roof that stands on the ground are left out.
 */
export function siteGrid(prods, { spacing = DEFAULTS.siteSpacing, margin = DEFAULTS.siteMargin, max = 2500, level = null, lift = 0.05 } = {}) {
  const all = blockersOf(prods).filter((b) => b.box.hi[2] > b.box.lo[2]);
  if (!all.length) return { points: [], spacing: 0, box: null };
  const U = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  for (const b of all) for (let k = 0; k < 3; k++) { U.lo[k] = Math.min(U.lo[k], b.box.lo[k]); U.hi[k] = Math.max(U.hi[k], b.box.hi[k]); }
  const area = (b) => (b.box.hi[0] - b.box.lo[0]) * (b.box.hi[1] - b.box.lo[1]);
  let grounds = all.filter((b) => b.cls === 'IFCGEOGRAPHICELEMENT');
  let flat = false;
  if (!grounds.length) {
    const g1 = all.filter((b) => b.box.hi[2] - b.box.lo[2] <= 1.5 && area(b) >= 0.5 * (U.hi[0] - U.lo[0]) * (U.hi[1] - U.lo[1]) && /^IFC(SLAB|BUILDINGELEMENTPROXY|SITE|COVERING)/.test(b.cls || '')).sort((a, b) => area(b) - area(a))[0];
    if (g1) { grounds = [g1]; flat = true; }
  }
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  let z0 = Infinity;
  for (const b of grounds.length ? grounds : all) { lo[0] = Math.min(lo[0], b.box.lo[0]); lo[1] = Math.min(lo[1], b.box.lo[1]); hi[0] = Math.max(hi[0], b.box.hi[0]); hi[1] = Math.max(hi[1], b.box.hi[1]); z0 = Math.min(z0, grounds.length ? b.box.hi[2] : b.box.lo[2]); }
  if (!grounds.length) { lo[0] -= margin; lo[1] -= margin; hi[0] += margin; hi[1] += margin; }
  const surf = grounds.length && !flat ? surfaceIndex(grounds, { lo, hi }) : null;
  let s = Math.max(0.1, Number(spacing) || DEFAULTS.siteSpacing);
  while (Math.ceil((hi[0] - lo[0]) / s) * Math.ceil((hi[1] - lo[1]) / s) > max) s = Math.round((s + 0.25) * 100) / 100;
  const bl = all.filter((b) => !grounds.includes(b));
  const under = bl.filter((b) => /^IFC(WALL|SLAB|COLUMN|ROOF|BEAM|COVERING|FOOTING|STAIR|MEMBER|BUILDINGELEMENTPROXY)/.test(b.cls || ''));
  const pts = [];
  for (let x = lo[0] + s / 2; x < hi[0]; x += s) for (let y = lo[1] + s / 2; y < hi[1]; y += s) {
    const gz = surf ? surf(x, y) : (level ?? z0);
    if (gz === null) continue;
    const z = gz + lift;
    if (under.some((b) => x >= b.box.lo[0] && x <= b.box.hi[0] && y >= b.box.lo[1] && y <= b.box.hi[1] && b.box.lo[2] <= z + 0.2 && b.box.hi[2] >= z)) continue;
    pts.push([x, y, z]);
  }
  return { points: pts, spacing: s, box: { lo: [lo[0], lo[1]], hi: [hi[0], hi[1]] }, ground: grounds.length ? (flat ? 'flat' : 'terrain') : 'none', surface: surf, lift };
}

/** The day's result for a set of point groups: [{ key, points }] → { key, hours, stats } per group, one date. */
export async function runDay(groups, blockers, site, date, step, target, hooks = {}) {
  const samples = sunSamples(site, date, step), out = [];
  let done = 0;
  const total = groups.reduce((s, g) => s + g.points.length, 0);
  for (const g of groups) {
    if (!g.points.length) { out.push({ key: g.key, hours: new Float64Array(0), stats: summarize([], target) }); continue; }
    const base = done;
    const hours = await sunHours(g.points, blockers, samples, step, { stopped: hooks.stopped, tick: hooks.tick ? (d) => hooks.tick(base + d, total) : null });
    done += g.points.length;
    out.push({ key: g.key, hours, stats: summarize(hours, target) });
  }
  return { date, samples: samples.length, groups: out };
}

/** Twelve dates (the 21st), each a runDay; the mean hours per group and month make the table. */
export async function runYear(groups, blockers, site, year, step, target, hooks = {}) {
  const months = [], dates = monthDates(year), total = dates.length;
  for (let m = 0; m < total; m++) {
    if (hooks.stopped?.()) throw new Error('stopped');
    const d = await runDay(groups, blockers, site, dates[m], step, target, { stopped: hooks.stopped, tick: hooks.tick ? (a, b) => hooks.tick(m * (b || 1) + a, total * (b || 1)) : null });
    months.push(d);
  }
  return { months };
}

/** CSV text: one line per point. `head` = the person's-language column names (the page passes them). */
export function pointsCsv(rows, head) {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [[head.area, head.date, head.x, head.y, head.z, head.hours].map(cell).join(',')];
  for (const r of rows) out.push([r.area, r.date, r.p[0].toFixed(3), r.p[1].toFixed(3), r.p[2].toFixed(3), r.h.toFixed(2)].map(cell).join(','));
  return '﻿' + out.join('\r\n') + '\r\n';
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * services.js — which service gives way, how far it may go, and what a jog carries with it (cc-clashfix, MW.1501). DOM-free.
 * Millimetres, z up, the host's frame.
 *
 *   SERVICE_ORDER                       highest first: 'drain' (sloped drains and any run with a slope), 'duct', 'pipe' (pipes under
 *                                       pressure), 'tray', 'conduit'; a system that is none of these sits last
 *   serviceOrder(list) → a full order   a saved list checked (unknown entries dropped, missing ones added in the default order)
 *   serviceOf(run) → class | 'other'    rankOf(run, order) → 0 = highest
 *   whichMoves(a, b, order, at) → { move, stay, why }   why: 'order' | 'section' | 'newer' | 'slope' | 'fixed' | 'both'
 *   voidAt(voids, x, y, z) → { lo, hi } | null           voids = [{ x0, y0, x1, y1, lo, hi }] (the ceiling-void boxes)
 *   valveInJog(run, seg, from, to, room) → valve | null  run.valves = [{ s (mm along the run), half }]
 *   rebaseValves(oldPoints, newPoints, valves) → valves with `s` on the new points, each where it was (null: one is off the run now)
 *   mergeJogs(actions, byId, limits) → { actions, clash: action | null, dense: { element, max, per } | null }
 */
import { halfSection } from './geom.js';

export const SERVICE_ORDER = ['drain', 'duct', 'pipe', 'tray', 'conduit'];
export const DENSE_PER = 3000;   // the cap on detours counts within this length of one run
export const FIXED_NEAR = 1500;  // a run fixed at both ends this close to the clash has no room to give way
const PRESSURE = new Set(['cw', 'hw', 'hwr', 'chw', 'hhw', 'gas', 'fire', 'refl', 'refg', 'cdw', 'vent']);

export function serviceOrder(list) {
  const out = [];
  for (const k of Array.isArray(list) ? list : []) if (SERVICE_ORDER.includes(k) && !out.includes(k)) out.push(k);
  for (const k of SERVICE_ORDER) if (!out.includes(k)) out.push(k);
  return out;
}
export function serviceOf(e) {
  if (e.drain || (e.slope && e.slope > 0)) return 'drain';
  if (e.kind === 'tray' || e.kind === 'conduit') return e.kind;
  if (e.kind === 'duct') return 'duct';
  if ((e.kind === 'pipe' || e.kind === 'hvac_pipe') && (!e.system || PRESSURE.has(e.system))) return 'pipe';
  return 'other';
}
export const rankOf = (e, order = SERVICE_ORDER) => { const i = order.indexOf(serviceOf(e)); return i < 0 ? order.length : i; };

const areaOf = (e) => { const [hw, hh] = halfSection(e); return 4 * hw * hh; };
/** Why a run may not give way at plan point `at`: 'slope', 'fixed' or null. */
function held(e, at) {
  if (e.drain || (e.slope && e.slope > 0)) return 'slope';
  if (at && e.fixedEnds?.[0] && e.fixedEnds?.[1]) {
    const ends = [e.path[0], e.path[e.path.length - 1]];
    if (ends.every((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) <= FIXED_NEAR)) return 'fixed';
  }
  return null;
}
export function whichMoves(a, b, order = SERVICE_ORDER, at = null) {
  const ha = held(a, at), hb = held(b, at);
  if (ha && hb) return { move: null, stay: null, why: 'both' };
  if (ha) return { move: b, stay: a, why: ha };
  if (hb) return { move: a, stay: b, why: hb };
  const ra = rankOf(a, order), rb = rankOf(b, order);
  if (ra !== rb) return ra > rb ? { move: a, stay: b, why: 'order' } : { move: b, stay: a, why: 'order' };
  const sa = areaOf(a), sb = areaOf(b);
  if (Math.abs(sa - sb) > 1) return sa < sb ? { move: a, stay: b, why: 'section' } : { move: b, stay: a, why: 'section' };
  const newer = (a.age ?? 0) !== (b.age ?? 0) ? (a.age ?? 0) > (b.age ?? 0) : String(a.id) > String(b.id);
  return newer ? { move: a, stay: b, why: 'newer' } : { move: b, stay: a, why: 'newer' };
}

export function voidAt(voids, x, y, z) {
  let best = null;
  for (const v of voids || []) {
    if (x < v.x0 - 1 || x > v.x1 + 1 || y < v.y0 - 1 || y > v.y1 + 1 || z < v.lo - 50 || z > v.hi + 50) continue;
    if (!best || v.hi - v.lo < best.hi - best.lo) best = v;
  }
  return best;
}

// ---- along a run ----
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0));
/** Distance along the run's points to the start of leg `seg`. */
const legStart = (pts, seg) => { let s = 0; for (let i = 0; i < seg; i++) s += dist(pts[i], pts[i + 1]); return s; };
const pointAt = (pts, s) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const L = dist(pts[i], pts[i + 1]);
    if (s <= L || i === pts.length - 2) { const t = L ? s / L : 0; return [0, 1, 2].map((j) => (pts[i][j] || 0) + ((pts[i + 1][j] || 0) - (pts[i][j] || 0)) * t); }
    s -= L;
  }
  return pts[0];
};
export function valveInJog(e, seg, from, to, room = 0) {
  if (!e.valves?.length) return null;
  const s0 = legStart(e.path, seg);
  return e.valves.find((v) => v.s + (v.half || 0) + room > s0 + from && v.s - (v.half || 0) - room < s0 + to) || null;
}
export function rebaseValves(oldPts, newPts, valves) {
  const out = [];
  for (const v of valves || []) {
    const p = pointAt(oldPts, v.s);
    let s = 0, found = null;
    for (let i = 0; i < newPts.length - 1 && found === null; i++) {
      const a = newPts[i], b = newPts[i + 1], L = dist(a, b);
      if (L < 1e-9) continue;
      const u = [0, 1, 2].map((j) => ((b[j] || 0) - (a[j] || 0)) / L);
      const t = [0, 1, 2].reduce((q, j) => q + (p[j] - (a[j] || 0)) * u[j], 0);
      if (t >= -1 && t <= L + 1 && dist(p, [0, 1, 2].map((j) => (a[j] || 0) + u[j] * t)) < 1 && s + t >= v.s - 1) found = s + t;   // a jog only adds length before a point
      s += L;
    }
    if (found === null) return null;
    out.push({ ...v, s: Math.round(found * 1000) / 1000 });
  }
  return out;
}

/**
 * Jogs on one leg that overlap, or leave between them less than the shortest straight piece, become one longer jog (the larger rise).
 * A jog up and a jog down that close cannot both be made (`clash`). More than the cap within DENSE_PER of a run: `dense`.
 */
export function mergeJogs(actions, byId, limits) {
  const out = [], legs = new Map();
  for (const a of actions) {
    if (a.op !== 'crossover') { out.push(a); continue; }
    const k = a.element + '\u0000' + Math.floor(a.segment);
    if (!legs.has(k)) legs.set(k, []);
    legs.get(k).push(a);
  }
  let clash = null;
  const perRun = new Map();
  for (const list of legs.values()) {
    const e = byId.get(list[0].element);
    const need = Math.max(limits.crossover.minLeg, 2 * (Number(e?.bend) || 0));
    const sorted = list.slice().sort((a, b) => a.from - b.from);
    const merged = [];
    for (const a of sorted) {
      const last = merged[merged.length - 1];
      if (last && a.from - last.to < need - 0.5) {
        if (Math.sign(a.dz) !== Math.sign(last.dz)) { clash = a; continue; }
        last.to = Math.max(last.to, a.to);
        if (Math.abs(a.dz) > Math.abs(last.dz)) last.dz = a.dz;
      } else merged.push({ ...a });
    }
    out.push(...merged);
    if (e?.path) {
      const s0 = legStart(e.path, Math.floor(sorted[0].segment));
      if (!perRun.has(e.id)) perRun.set(e.id, []);
      perRun.get(e.id).push(...merged.map((a) => s0 + (a.from + a.to) / 2));
    }
  }
  let dense = null;
  const max = limits.crossover.perRun;
  for (const [element, at] of perRun) {
    at.sort((x, y) => x - y);
    for (let i = max; i < at.length; i++) if (at[i] - at[i - max] < DENSE_PER) dense = { element, max, per: DENSE_PER };
  }
  return { actions: out, clash, dense };
}

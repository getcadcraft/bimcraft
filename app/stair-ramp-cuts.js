/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stair-ramp-cuts.js — keeps the openings stairs and ramps make in the floors above in step after every change (0.12.1
 * DOME.20; spaces-sync.js). A floor drawn or changed afterwards is cut, a stair or ramp that is moved or reshaped moves its
 * cut, and what a deleted one cut is whole again. The cut itself is headroom-cut.js; an opening that would come out the same
 * is not touched. A model with no stair and no ramp returns at once.
 *
 *   syncHeadroomCuts(w) → the number of openings made or dropped
 *   rampSurface(layout, width, zMin, zMax) → plan polygons of the ramp's surface higher than zMin and not above zMax
 */
import { readStairs, stairLayout, stairHeight, cutStair, WELL_PSET } from './res-stair.js';
import { readRamps, rampLayout } from './model-ramps.js';
import { curvedLandingOutline } from './model-ramp-curve.js';
import { readLevels } from './model-levels.js';
import { floorsAbove, syncCut, dropCuts, scanCuts } from './headroom-cut.js';
import { t as tr } from './i18n.js';

export const RAMPCUT_PSET = 'CadCraft_RampCut';

export function rampSurface(L, width, zMin, zMax) {
  // the surface only rises along the way up, so the part between two heights is one stretch [s0, s1] of the run
  let lo = Infinity, hi = -Infinity;
  for (const pc of L.pieces) {
    const len = pc.s1 - pc.s0, dz = pc.z1 - pc.z0;
    let a = pc.s0, b = pc.s1;
    if (dz > 1e-9) { a = pc.s0 + len * Math.max(0, Math.min(1, (zMin - pc.z0) / dz)); b = pc.s0 + len * Math.max(0, Math.min(1, (zMax - pc.z0) / dz)); }
    else if (!(pc.z0 > zMin && pc.z0 <= zMax)) continue;
    if (b - a > 1) { lo = Math.min(lo, a); hi = Math.max(hi, b); }
  }
  if (!(hi - lo > 1)) return [];
  if (!L.curve) return [[L.P(lo, -width / 2), L.P(hi, -width / 2), L.P(hi, width / 2), L.P(lo, width / 2)]];
  // a curved stretch in pieces of at most half a turn, so that no outline laps itself
  const f0 = lo / L.radius, f1 = hi / L.radius, n = Math.max(1, Math.ceil((f1 - f0) / Math.PI - 1e-9));
  return Array.from({ length: n }, (_, i) => curvedLandingOutline(L, { f0: f0 + (f1 - f0) * i / n, f1: f0 + (f1 - f0) * (i + 1) / n }));
}

export function syncHeadroomCuts(w) {
  const stairs = readStairs(w), ramps = readRamps(w);
  const known = scanCuts(w, [[WELL_PSET, 'Stair'], [RAMPCUT_PSET, 'Ramp']]);
  if (!stairs.length && !ramps.length && !known.length) return 0;
  // openings of stairs and ramps that are gone, and of floors that are gone, go first
  const live = new Set([...stairs, ...ramps].map((s) => s.guid));
  let n = dropCuts(w, known, live);
  const kept = known.filter((c) => live.has(c.owner) && c.host !== null && !!w.api.GetLine(w.mid, c.host, false)?.GlobalId);
  const levels = readLevels(w), floors = floorsAbove(w, levels);
  for (const st of stairs) {
    const { height, top } = stairHeight(w, st, levels);
    const L = stairLayout({ ...st, height });
    if (!L.error) n += cutStair(w, st, L, top, levels, floors, kept);
  }
  for (const r of ramps) {
    const L = r.cut && r.riseUsed > 0 ? rampLayout(r, r.riseUsed) : null;
    const base = levels.find((l) => l.id === r.storey);
    n += syncCut(w, { owner: r.guid, set: RAMPCUT_PSET, prop: 'Ramp', name: tr('model.ramp.cutname'), storey: r.storey, levels,
      targets: L && !L.error && base ? levels.filter((l) => l.elevation > base.elevation + 1) : [], headroom: r.headroom,
      surface: (zMin, zMax) => (L && !L.error ? rampSurface(L, r.width, zMin - (r.base || 0), zMax - (r.base || 0)) : []), floors, known: kept });   // MW.1183: a ramp that starts above its floor
  }
  return n;
}

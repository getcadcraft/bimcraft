/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/connect-ports.js — a square route between two equipment ports (FX.1078, piece 3 of "pipes in the 3D view"). DOM-free:
 * bin/test-bimcraft.mjs --pipes3d runs it. The engine is the shared router (mep-route/route.js, the one "Route ducts automatically"
 * and the clash-check routes use); this file reads the two ports and the two pieces of equipment for it:
 *   out along each port's direction, one run between (vertical legs where it has to climb), clear of the two pieces of equipment
 *   and of the obstacles given (the model's walls, slabs and other equipment: mep/autoroute.js obstaclesFrom).
 *
 *   equipmentBox(eq) → { min, max }            the footprint's box in the storey's plan mm, from the plan outline and the height
 *   planConnect(w, { a: { eq, port }, b: { eq, port }, obstacles?, od?, clearance? })
 *       → { ok: true, points, ends, a, b, bends, length }
 *       | { ok: false, error }   error: 'mep.route.err.source' | 'mep.route.err.terminal' | 'mep.route.err.port' (two kinds that do not
 *         match) | 'blocked-start' | 'blocked-end' | 'no-route' | 'too-big' | 'axis'
 * The run is NOT written: the caller shows it, and on a person's yes draws it with the plan tool's own makers (ends fixed to both ports).
 */
import { route } from '../mep-route/route.js';
import { readEquipment, portsAt, buildEquipment } from './equipment.js';
import { systemsFit, joinAny as joinAnySetting } from './system-fit.js';
import { bearingsOf, isDefault } from './bearings-model.js';
import { alternatives as routeAlternatives } from './route-alternatives.js';   // FX.1357

const D2R = Math.PI / 180;
export function equipmentBox(eq) {
  const { built } = buildEquipment(eq.kind, eq.values), a = (eq.rot || 0) * D2R, c = Math.cos(a), s = Math.sin(a);
  const pts = [];
  for (const e of built.plan || []) {
    if (e.type === 'circle') { for (const [dx, dy] of [[e.r, 0], [-e.r, 0], [0, e.r], [0, -e.r]]) pts.push([e.x + dx, e.y + dy]); }
    else for (const q of e.pts || []) pts.push(q);
  }
  const P = pts.map((q) => [eq.x + q[0] * c - q[1] * s, eq.y + q[0] * s + q[1] * c]);
  if (!P.length) return null;
  const z0 = eq.z || 0;
  return { min: [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), z0], max: [Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1])), z0 + (built.h || 0)] };
}
const shrink = (b, k) => ({ min: b.min.map((v) => v + k), max: b.max.map((v) => v - k) });

/**
 * Heights a pipe may take. The pipe's body (its outside, with its insulation) keeps `clearance` from the level's floor plane and from the
 * underside of the level above: those two planes are put into the router as obstacles, so its own clearance (the one it uses for every
 * obstacle: half the pipe + 25 mm, plus the insulation here) keeps the body off them. A first try stays within `band` of the two ports'
 * heights (a route at the height of the ports is what a plumber draws); only when none is found does it use the whole room. A port nearer
 * the floor or ceiling than the clearance waives that plane (the route has to start there).
 */
export const HEIGHT_BAND = 600;
export const CEILING_DEFAULT = 3000;
const BIG = 1e6;
function heightPlanes(box, lo, hi, margin) {
  const x0 = box.min[0] - margin, x1 = box.max[0] + margin, y0 = box.min[1] - margin, y1 = box.max[1] + margin, out = [];
  if (Number.isFinite(lo)) out.push({ min: [x0, y0, -BIG], max: [x1, y1, lo] });
  if (Number.isFinite(hi)) out.push({ min: [x0, y0, hi], max: [x1, y1, BIG] });
  return out;
}

export function planConnect(w, { a, b, obstacles = [], od = null, clearance = null, insulation = 0, joinAny = undefined, floor = 0, ceiling = CEILING_DEFAULT, band = HEIGHT_BAND, alternatives = false, services = [], flow = null, idMm = null, nps = null } = {}) {
  const eqs = readEquipment(w);
  const find = (ref, err) => {
    const eq = eqs.find((e) => e.guid === ref?.eq);
    const p = eq && portsAt(eq).find((x) => x.name === ref.port);
    return p ? { eq, p } : { err };
  };
  const A = find(a, 'mep.route.err.source'), B = find(b, 'mep.route.err.terminal');
  if (A.err || B.err) return { ok: false, error: A.err || B.err };
  if (A.p.kind !== B.p.kind) return { ok: false, error: 'mep.route.err.port' };
  // like joins like: two ports of systems that do not fit are refused (the setting Join pipes of different systems turns this off)
  if (!(joinAny ?? joinAnySetting()) && !systemsFit(A.p.kind, A.p.system, B.p.system)) return { ok: false, error: 'mep.fit', kind: A.p.kind, a: A.p.system, b: B.p.system };
  const size = od || Math.max(Number(A.p.size) || 0, Number(B.p.size) || 0, Number(A.p.h) || 0, Number(B.p.h) || 0) || 60;
  const ins = Math.max(0, Number(insulation) || 0);
  const clear = (clearance ?? size / 2 + 25) + ins;
  // the two pieces themselves are obstacles, a little smaller than they are so each port (a few mm out of its body) stays clear of its own
  const own = [A.eq, B.eq].map(equipmentBox).filter(Boolean).map((x) => shrink(x, clear + 5));
  const zs = [A.p.at[2], B.p.at[2]], zLo = Math.min(...zs), zHi = Math.max(...zs);
  const span = { min: [Math.min(A.p.at[0], B.p.at[0]), Math.min(A.p.at[1], B.p.at[1])], max: [Math.max(A.p.at[0], B.p.at[0]), Math.max(A.p.at[1], B.p.at[1])] };
  // the lowest and highest height the pipe's CENTER may take: the planes above, as obstacles, grow by the clearance, so the plane itself is the floor / the ceiling
  const floorZ = Number.isFinite(floor) && zLo - clear >= floor ? floor : zLo - clear - 1;
  const ceilZ = Number.isFinite(ceiling) && zHi + clear <= ceiling ? ceiling : zHi + clear + 1;
  const tries = [['near-ports', Math.max(floorZ, zLo - band), Math.min(ceilZ, zHi + band)], ['room', floorZ, ceilZ]];
  // the pipe system's routing choices (runs at 45 degrees, turns as two elbows); ducts have none
  const c = A.p.kind === 'pipe' ? bearingsOf(w, A.p.system) : null;
  const shape = c && !isDefault(c) ? c : {};
  // The router turns on grid lines (the ports' leads, the obstacles' faces and the middles between them), so the size of the planes changes
  // which lines exist: a few sizes are tried and the shortest route that keeps the heights is taken. The ports' own band first.
  let last = null;
  for (const [name, lo, hi] of tries) {
    let best = null;
    for (const margin of [1500, 3000, 6000, 20000]) {
      const r = route({ from: { p: A.p.at, out: A.p.axis }, to: { p: B.p.at, out: B.p.axis }, obstacles: [...obstacles, ...own, ...heightPlanes(span, lo, hi, margin)], od: size, clearance: clear, levels: zs, ...shape });
      if (r.ok && (!best || r.length < best.length)) best = r; else if (!r.ok) last = r;
    }
    if (best) { const r = best; const alts = alternatives ? routeAlternatives({ from: { p: A.p.at, out: A.p.axis }, to: { p: B.p.at, out: B.p.axis }, obstacles: [...obstacles, ...own], services, od: size, clearance: clear, floor, flow, idMm, nps, ...shape }) : null; return { ok: true, alts, size, points: r.points.map((q) => q.map((v) => Math.round(v * 10) / 10)), ends: [{ eq: A.eq.guid, port: A.p.name }, { eq: B.eq.guid, port: B.p.name }], a: A, b: B, bends: r.bends, length: r.length, within: name, lowest: Math.min(...r.points.map((q) => q[2])), highest: Math.max(...r.points.map((q) => q[2])), clearance: clear }; }
  }
  return { ok: false, error: last?.error || 'no-route' };
}

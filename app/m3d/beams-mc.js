/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beams-mc.js: spotlight beams seen in the 3D view (0.14 MW.597). Pure functions, no three.js: the view (view3d.js) turns the
 * result into a soft additive cone per spotlight that is on.
 *
 *   cleanBeams(o)              {on, haze 0-100, cap} from a file or the panel, every field checked; null when `o` is not an object
 *   beamCone(L, hit, cap)      one lamp's cone: {apex, axis, half, length, radius, rimAngle} | null (not a spot, or off)
 *   beamStrength(L, haze)      how bright the haze shows it, 0-1.5: Haze share × a log-scaled brightness
 *   beamRing(cone, n)          the cone's rim as n points (world), for a mesh
 *   BEAM_DEFAULT_CAP           the throw cap in metres when nothing is hit
 *
 * Lengths are metres (the model's world units), angles degrees in the lamp and radians in the cone.
 */
export const BEAM_DEFAULT_CAP = 10;
export const BEAM_MIN_CAP = 0.5, BEAM_MAX_CAP = 200;
const finite = (x) => typeof x === 'number' && Number.isFinite(x);

/** A beams setting from a file or the panel; absent fields take their defaults. */
export function cleanBeams(o) {
  if (!o || typeof o !== 'object') return null;
  const haze = finite(o.haze) ? Math.round(Math.min(100, Math.max(0, o.haze))) : 40;
  const cap = finite(o.cap) ? Math.min(BEAM_MAX_CAP, Math.max(BEAM_MIN_CAP, o.cap)) : BEAM_DEFAULT_CAP;
  return { on: o.on === true, haze, cap };
}
export const sameBeams = (a, b) => (!a && !b) || (!!a && !!b && a.on === b.on && a.haze === b.haze && a.cap === b.cap);

/** The cone of a lit spotlight: apex at the lamp, axis `dir`, half-angle angle/2, length to `hit` (the distance to the first thing on the axis, or null) or the cap. */
export function beamCone(L, hit, cap = BEAM_DEFAULT_CAP) {
  if (!L || L.kind !== 'spot' || !L.on) return null;
  const c = finite(cap) && cap > 0 ? cap : BEAM_DEFAULT_CAP;
  const length = finite(hit) && hit > 1e-6 ? Math.min(hit, c) : c;
  const half = Math.min(85, Math.max(2.5, L.angle / 2)) * Math.PI / 180;   // a cone wider than 170 degrees has no useful shape
  return { apex: L.p.slice(), axis: L.dir.slice(), half, length, radius: length * Math.tan(half), color: L.color };
}

/** Haze (0-100) × brightness on a log scale: 800 lumens = 1, a candle (12) ≈ 0.4, a stadium lamp (100000) = 1.5. */
export function beamStrength(L, haze) {
  const h = finite(haze) ? Math.min(100, Math.max(0, haze)) / 100 : 0;
  const k = Math.min(1.5, Math.max(0.3, Math.log10(Math.max(1, L.lumens)) / Math.log10(800)));
  return h * k;
}

/** The rim of a cone as n points around the axis, world coordinates. */
export function beamRing(cone, n = 48) {
  const a = cone.axis, up = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const nz = (u) => { const l = Math.hypot(u[0], u[1], u[2]) || 1; return [u[0] / l, u[1] / l, u[2] / l]; };
  const e1 = nz(cr(a, up)), e2 = cr(a, e1);
  const c = [cone.apex[0] + a[0] * cone.length, cone.apex[1] + a[1] * cone.length, cone.apex[2] + a[2] * cone.length];
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, cs = Math.cos(t) * cone.radius, sn = Math.sin(t) * cone.radius;
    out.push([c[0] + e1[0] * cs + e2[0] * sn, c[1] + e1[1] * cs + e2[1] * sn, c[2] + e1[2] * cs + e2[2] * sn]);
  }
  return out;
}

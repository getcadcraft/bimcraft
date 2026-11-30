/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-ramp-curve.js — the CURVED ramp (0.12.1, DOME.13, lane bimtools): the layout and the mesh of a helical ramp. No DOM, plain
 * numbers (64-bit), no writer: model-ramps.js calls it from rampLayout and writeRamp; bin/test-bimcraft.mjs --draw06 checks it
 * against closed forms.
 *
 * The ramp winds round `start` (the centre of the curve). Its centre line has radius R (`radius`); the slab is `width` wide, so
 * the inner edge is R − w/2 and the outer edge R + w/2. It starts at the foot, in direction `angle` (degrees, from the centre),
 * and turns `dir` ('ccw' | 'cw'). The rise is split into flights of at most `maxRise` with a landing `landing` long, measured
 * ALONG THE CENTRE LINE, between them (as the straight ramp does).
 *
 * Slope is measured on the centre line: run per unit of rise, 1:k as k (k = 12 is 1:12). A point at radius r on the same turn
 * climbs the same height over the angle φ but travels r·φ, so its run per rise is  k·r/R  (closed form: inner edge
 * k·(R − w/2)/R, steeper than the centre line; outer edge k·(R + w/2)/R, flatter). The inner edge steeper than 1 in 4 (k·Ri/R < 4)
 * or an inner radius of zero or less is refused.
 *
 * Set by slope (`mode: 'slope'`): flight angle φf = rise/n · k / R. Set by angle (`mode: 'angle'`): the total angle swept
 * `sweep` (degrees, landings included) is given and the slope follows: k = R·φf / (rise/n), φf = (sweep − landings·φl)/n,
 * φl = landing/R.
 *
 * The slab of a flight is a closed faceted solid (a mesh) with vertical thickness `thickness` everywhere: its volume is the plan
 * annulus-sector area × thickness. Stations every 2° at most; the vertices sit a hair outside the true radius (factor
 * √(δ / sin δ), δ the step) so the plan area of the chord polygon equals the exact sector area, volume included.
 */
const TAU = Math.PI * 2, D2R = Math.PI / 180;
export const CURVE_STEP = 2 * D2R;       // largest angle between stations
export const MAX_TURNS = 4;              // a ramp winds at most four times round
export const INNER_MAX_STEEP = 4;        // run per rise at the inner edge: never under 1 in 4 (planning value, refused)

/** The layout of a curved ramp, or { error } (a message key). `s` already has the straight ramp's defaults filled in. */
export function curvedLayout(s, rise) {
  const R = Number(s.radius), w = s.width, hw = w / 2, Ri = R - hw, Ro = R + hw;
  if (!(R > 0) || !(Ri > 0)) return { error: 'model.err.ramp.inner' };
  const n = Math.max(1, Math.ceil(rise / s.maxRise - 1e-9)), landings = n - 1, phiL = s.landing / R;
  let phiF, slope;
  if (s.mode === 'angle') {
    phiF = ((s.sweep || 0) * D2R - landings * phiL) / n;
    if (!(phiF > 1e-9)) return { error: 'model.err.ramp.short' };
    slope = R * phiF / (rise / n);
  } else { slope = s.slope; phiF = rise / n * slope / R; }
  const inner = slope * Ri / R, outer = slope * Ro / R;
  if (inner < INNER_MAX_STEEP - 1e-9) return { error: 'model.err.ramp.curve.steep' };
  const total = n * phiF + landings * phiL;
  if (total > MAX_TURNS * TAU) return { error: 'model.err.ramp.curve.long' };
  const sgn = s.dir === 'cw' ? -1 : 1, th0 = (s.angle || 0) * D2R, c = s.start || [0, 0];
  const theta = (phi) => th0 + sgn * phi;
  const at = (r, phi) => [c[0] + r * Math.cos(theta(phi)), c[1] + r * Math.sin(theta(phi))];
  const P = (along, across) => at(R - sgn * across, along / R);   // across > 0 is the left of the way up (the inside when turning left)
  const pieces = [];
  let phi = 0, z = 0;
  for (let i = 0; i < n; i++) {
    pieces.push({ kind: 'flight', f0: phi, f1: phi + phiF, s0: phi * R, s1: (phi + phiF) * R, z0: z, z1: z + rise / n });
    phi += phiF; z += rise / n;
    if (i < n - 1) { pieces.push({ kind: 'landing', f0: phi, f1: phi + phiL, s0: phi * R, s1: (phi + phiL) * R, z0: z, z1: z }); phi += phiL; }
  }
  const m = Math.max(2, Math.ceil(total / (3 * D2R))), ring = (r) => Array.from({ length: m + 1 }, (_, k) => at(r, total * k / m));
  const outline = [...ring(Ri), ...ring(Ro).reverse()];
  const arrowPts = Array.from({ length: m + 1 }, (_, k) => at(R, total * k / m));
  const endDir = [-sgn * Math.sin(theta(total)), sgn * Math.cos(theta(total))];   // the way up at the top
  return {
    curve: true, pieces, run: total * R, slope, steep: slope < 12 - 1e-9, innerSlope: inner, outerSlope: outer, innerSteep: inner < 12 - 1e-9,
    sweep: total / D2R, sweepRad: total, radius: R, inner: Ri, outer: Ro, sgn, centre: c, theta0: th0, outline, arrow: [arrowPts[0], arrowPts[m]], arrowPts,
    u: endDir, l: [-endDir[1], endDir[0]], P, at,
  };
}

/** Points of a ring at radius r from φ0 to φ1 in `m` steps (radius corrected so the chord polygon has the exact sector area). */
function stations(L, r, f0, f1, m) {
  const d = (f1 - f0) / m, k = d > 1e-12 ? Math.sqrt(d / Math.sin(d)) : 1;
  return Array.from({ length: m + 1 }, (_, i) => L.at(r * k, f0 + (f1 - f0) * i / m));
}
export const stepsFor = (f0, f1) => Math.max(1, Math.ceil((f1 - f0) / CURVE_STEP - 1e-9));

/**
 * The slab of one curved flight as a closed mesh: { verts: [[x, y, z]], faces: [[i, i, i(, i)]] }, outward facing. Top surface at the
 * piece's height (z0 at the foot of the piece to z1 at its top), the underside `t` lower everywhere. Faces are triangles on the
 * (warped) top and bottom, planar quads on the walls and the two ends.
 */
export function curvedFlightMesh(L, pc, t) {
  const m = stepsFor(pc.f0, pc.f1), I = stations(L, L.inner, pc.f0, pc.f1, m), O = stations(L, L.outer, pc.f0, pc.f1, m);
  const verts = [], idx = (kind, k) => k * 4 + kind;   // 0 top inner, 1 top outer, 2 bottom inner, 3 bottom outer
  for (let k = 0; k <= m; k++) {
    const zt = pc.z0 + (pc.z1 - pc.z0) * k / m;
    verts.push([I[k][0], I[k][1], zt], [O[k][0], O[k][1], zt], [I[k][0], I[k][1], zt - t], [O[k][0], O[k][1], zt - t]);
  }
  const faces = [];
  for (let k = 0; k < m; k++) {
    const Ti = idx(0, k), To = idx(1, k), Bi = idx(2, k), Bo = idx(3, k), Ti2 = idx(0, k + 1), To2 = idx(1, k + 1), Bi2 = idx(2, k + 1), Bo2 = idx(3, k + 1);
    faces.push([Ti, Ti2, To2], [Ti, To2, To]);          // top
    faces.push([Bi, Bo2, Bi2], [Bi, Bo, Bo2]);          // bottom
    faces.push([Ti, Bi, Bi2, Ti2]);                     // inner wall
    faces.push([To, To2, Bo2, Bo]);                     // outer wall
  }
  faces.push([idx(0, 0), idx(1, 0), idx(3, 0), idx(2, 0)]);                 // the foot
  faces.push([idx(0, m), idx(2, m), idx(3, m), idx(1, m)]);                 // the top
  // outward: the signed volume is positive (the parameter space is right-handed for one turning direction only)
  if (meshVolume(verts, faces) < 0) for (const f of faces) f.reverse();
  return { verts, faces };
}
/** Signed volume of a closed mesh (divergence theorem): positive when the faces look outward. */
export function meshVolume(verts, faces) {
  let v = 0;
  for (const f of faces) {
    const a = verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const b = verts[f[i]], c = verts[f[i + 1]];
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
  }
  return v;
}

/** The plan outline of a landing: an annulus sector (counter-clockwise points), vertices on the same area-true radii. */
export function curvedLandingOutline(L, pc) {
  const m = stepsFor(pc.f0, pc.f1), I = stations(L, L.inner, pc.f0, pc.f1, m), O = stations(L, L.outer, pc.f0, pc.f1, m);
  const poly = [...I, ...O.reverse()];
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a < 0 ? poly.reverse() : poly;
}

/** Closed forms for tests and quantities: the plan area of an annulus sector, and a flight's length on its centre line. */
export const sectorArea = (ri, ro, phi) => (ro * ro - ri * ri) * phi / 2;
export const flightLength = (R, phi, dz) => Math.hypot(R * phi, dz);

/**
 * 0.12.1 DOME.13 (lane bimnative): the change that turns a straight ramp into a curved one, and back, keeping the foot, the way up, the width, the rise, the slope and the
 * length of the centre line (landings included). r = a ramp as readRamps gives it; to = 'curved' | 'straight'. → the changes for changeRamp(guid, ch), or null when r already has
 * that shape. Straight to curved: half a turn to the left of the way up (a centre line of length L has radius L / pi), so the ramp uses a half circle of plan instead of a
 * straight line L long; model-ramps.js refuses with its own words when the inner edge would be too steep or the radius too small for the width. Curved to straight: the foot
 * and the direction of travel at the foot become the straight ramp's start and angle.
 */
export function reshapeRamp(r, to) {
  const th = (r.angle || 0) * D2R;
  if (to === 'curved') {
    if (r.shape === 'curved' || !(r.runUsed > 0)) return null;
    const R = r.runUsed / Math.PI, l = [-Math.sin(th), Math.cos(th)];
    return { shape: 'curved', start: [r.start[0] + l[0] * R, r.start[1] + l[1] * R], angle: (r.angle || 0) - 90, radius: R, dir: 'ccw', mode: 'slope', slope: r.slope, sweep: 0 };
  }
  if (to === 'straight') {
    if (r.shape !== 'curved') return null;
    const a0 = (r.angle || 0) * D2R, sgn = r.dir === 'cw' ? -1 : 1, R = r.radius;
    return { shape: 'straight', start: [r.start[0] + R * Math.cos(a0), r.start[1] + R * Math.sin(a0)], angle: (((r.angle || 0) + sgn * 90) % 360 + 360) % 360, mode: 'slope', slope: r.slope, radius: 0, sweep: 0, length: r.runUsed };
  }
  return null;
}

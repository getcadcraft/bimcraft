/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sunshade.js — a sunshade on a window (0.13 MW.113): canopy, fins or louvres, and the projection that keeps the noon sun
 * of the longest day off the glass. Pure, no DOM, model millimetres.
 *
 *   SUNSHADE_PSET, SHADE_KINDS, SHADE_DEFAULTS(imperial?), SHADE_NOTE_KEY
 *   cleanShade(s)                       → the settings, each figure checked, or null (kind none / unknown)
 *   noonSun(site)                       → { month, day, altitude, azimuth, hemisphere } at SOLAR noon on 21 June (north) / 21 December (south)
 *   wallOutAzimuth(wall, face, site)    → the compass azimuth the window's outer face looks at (deg from north, clockwise)
 *   profileAngle(sun, wallAz)           → { gamma, profile, lit }
 *   needed(shade, win, sun, wallAz)     → { lit, projection? | blade?, fill?, reaches, why }
 *   shadeSolids(shade, win, wall)       → [{ box:[x0,y0,z0,x1,y1,z1], pts:[[y,z]…], x0, x1, part }]  in the window's own axes
 *                                          (x along the wall from the opening's start, y across the wall from its middle, z up from the sill)
 *   shadePlan(shade, win, wall)         → [[[y,x]…]] — closed outlines outside the wall, as (along, across) pairs for the plan symbol
 *
 * What it works out: ONE moment — solar noon on the longest day (21 June north of the equator, 21 December south of it) —
 * for the latitude, the wall's outer direction and the project's north. tan(profile) = tan(altitude) / cos(gamma), gamma the
 * angle between the sun's azimuth and the way the wall looks. It is not an energy or daylight calculation.
 */
import { sunPosition } from './render/sun.js';
import { solarToClock, frameOf } from './pv-sun.js';

export const SUNSHADE_PSET = 'CadCraft_Sunshade';
export const SHADE_KINDS = ['canopy', 'fins', 'louvres'];
export const SHADE_NOTE_KEY = 'shade.note';
const RAD = Math.PI / 180, IN = 25.4, MAX = 10000;
const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const r1 = (v) => Math.round(v * 10) / 10;

/** Round figures of ours; imperial projects get whole inches (the nearest to the metric figure). */
export function SHADE_DEFAULTS(imperial = false) {
  const m = { canopy: { projection: 600, thickness: 100, above: 100, past: 150 }, fins: { depth: 400, thickness: 50, count: 2 }, louvres: { blade: 150, spacing: 150, tilt: 0, standoff: 100, thickness: 20 } };
  if (!imperial) return m;
  const inch = (v) => Math.max(1, Math.round(v / IN)) * IN;
  return {
    canopy: { projection: 24 * IN, thickness: 4 * IN, above: 4 * IN, past: 6 * IN },
    fins: { depth: 16 * IN, thickness: 2 * IN, count: 2 },
    louvres: { blade: 6 * IN, spacing: 6 * IN, tilt: 0, standoff: 4 * IN, thickness: inch(20) },
  };
}

const LENGTHS = { canopy: ['projection', 'thickness', 'above', 'past'], fins: ['depth', 'thickness'], louvres: ['blade', 'spacing', 'standoff', 'thickness'] };
/** The settings of a sunshade, or null when there is none. A figure out of range falls back to ours (and `held` names it). */
export function cleanShade(s) {
  if (!s || !SHADE_KINDS.includes(s.kind)) return null;
  const d = SHADE_DEFAULTS(!!s.imperial)[s.kind], out = { kind: s.kind }, held = [];
  for (const k of LENGTHS[s.kind]) {
    const v = num(s[k]);
    if (v > 0 && v < MAX) out[k] = v; else { out[k] = d[k]; held.push(k); }
  }
  if (s.kind === 'fins') { const c = Math.round(num(s.count)); if (c >= 2 && c <= 50) out.count = c; else { out.count = d.count; held.push('count'); } }
  if (s.kind === 'louvres') { const t = num(s.tilt); if (t >= 0 && t <= 60) out.tilt = t; else { out.tilt = d.tilt; held.push('tilt'); } }
  if (Number.isFinite(num(s.latitude)) && Math.abs(num(s.latitude)) <= 90) out.latitude = num(s.latitude);
  if (s.imperial) out.imperial = true;
  if (held.length) out.held = held;
  return out;
}

/** The sun at solar noon on the longest day of the site's hemisphere. site = { lat, lon?, north? }. */
export function noonSun(site) {
  const lat = Number(site.lat), lon = Number.isFinite(Number(site.lon)) ? Number(site.lon) : 0;
  const north = lat >= 0, month = north ? 6 : 12, day = 21, tz = Math.round(lon / 15);
  const clock = solarToClock({ lat, lon }, month, day, 12, tz);
  const s = sunPosition({ month, day, hour: clock, lat, lon, tz });
  return { month, day, altitude: s.altitude, azimuth: s.azimuth, hemisphere: north ? 'north' : 'south' };
}

/**
 * The compass azimuth (deg from the project's north, clockwise) the outer face of a window looks at. The wall runs a → b in plan;
 * its left is +Y of its own axes; a window's `face` ('left' | 'right') is the side its frame — the outside — is on.
 */
export function wallOutAzimuth(wall, face, site) {
  const dx = wall.b[0] - wall.a[0], dy = wall.b[1] - wall.a[1], L = Math.hypot(dx, dy) || 1;
  const s = face === 'right' ? -1 : 1;
  const n = [-dy / L * s, dx / L * s];
  const F = frameOf(site || {});
  const az = Math.atan2(n[0] * F.east[0] + n[1] * F.east[1], n[0] * F.north[0] + n[1] * F.north[1]) / RAD;
  return ((az % 360) + 360) % 360;
}

const wrap = (a) => { let x = ((a % 360) + 360) % 360; if (x > 180) x -= 360; return x; };
export function profileAngle(sun, wallAz) {
  const gamma = wrap(sun.azimuth - wallAz);
  const lit = Math.abs(gamma) < 90 - 0.001 && sun.altitude > 0;
  const t = lit ? Math.tan(sun.altitude * RAD) / Math.cos(gamma * RAD) : NaN;
  return { gamma, profile: lit ? Math.atan(t) / RAD : NaN, lit };
}

const up10 = (v) => Math.ceil(v / 10 - 1e-9) * 10;
/** What the shade needs to keep the sun off the whole glass at the moment. `fill` is the figure to type (up to 10 mm). */
export function needed(shade, win, sun, wallAz) {
  const sh = cleanShade(shade);
  if (!sh) return { lit: false, reaches: false, why: 'none' };
  const p = profileAngle(sun, wallAz);
  if (!p.lit) return { lit: false, reaches: false, why: 'not-lit', gamma: p.gamma };
  if (sh.kind === 'fins') return { lit: true, reaches: null, why: 'fins', gamma: p.gamma, profile: p.profile };
  const tp = Math.tan(p.profile * RAD);
  if (sh.kind === 'canopy') {
    const need = (win.height + sh.above) / tp;
    return { lit: true, projection: need, fill: up10(need), reaches: sh.projection + 1 >= need, why: 'ok', gamma: p.gamma, profile: p.profile };
  }
  const tau = (sh.tilt || 0) * RAD, need = sh.spacing / (Math.cos(tau) * tp + Math.sin(tau));
  return { lit: true, blade: need, fill: up10(need), reaches: sh.blade + 1 >= need, why: 'ok', gamma: p.gamma, profile: p.profile };
}

/** The solids of the sunshade. `win` = { width, height, face }, `wall` = { t }. Each: its bounding box, its (y, z) section and the along-range it is extruded over. */
export function shadeSolids(shade, win, wall) {
  const sh = cleanShade(shade);
  if (!sh) return [];
  const W = win.width, H = win.height, s = win.face === 'right' ? -1 : 1, face = wall.t / 2;
  const out = [];
  const add = (part, x0, x1, ya, yb, za, zb) => {   // ya..yb: distance outward measured from the middle of the wall
    const lo = Math.min(s * ya, s * yb), hi = Math.max(s * ya, s * yb);
    out.push({ part, x0, x1, box: [x0, lo, za, x1, hi, zb], pts: [[lo, za], [hi, za], [hi, zb], [lo, zb]] });
  };
  if (sh.kind === 'canopy') {
    add('slab', -sh.past, W + sh.past, face, face + sh.projection, H + sh.above, H + sh.above + sh.thickness);
  } else if (sh.kind === 'fins') {
    const n = sh.count, th = sh.thickness;
    for (let i = 0; i < n; i++) {
      const c = W * i / (n - 1);
      const x0 = i === 0 ? -th : i === n - 1 ? W : c - th / 2;
      add('fin', x0, x0 + th, face, face + sh.depth, 0, H);
    }
  } else {
    const n = Math.max(1, Math.floor(H / sh.spacing + 1e-9)), tau = (sh.tilt || 0) * RAD, th = sh.thickness;
    const y0 = face + sh.standoff;
    for (let i = 0; i < n; i++) {
      const zc = (i + 0.5) * sh.spacing;
      // a blade section: a slab `blade` long, tilted down towards its outer edge by tau, thickness th (s applied after)
      const ca = Math.cos(tau), sa = Math.sin(tau);
      const P = [[0, 0], [sh.blade, 0], [sh.blade, th], [0, th]].map(([u, v]) => [y0 + u * ca + v * sa, zc - u * sa + v * ca - th / 2]);
      const ys = P.map((p) => s * p[0]), zs = P.map((p) => p[1]);
      out.push({ part: 'blade', x0: 0, x1: W, box: [0, Math.min(...ys), Math.min(...zs), W, Math.max(...ys), Math.max(...zs)], pts: P.map((p) => [s * p[0], p[1]]) });
    }
    const rail = 20;
    for (const x0 of [-rail, W]) add('rail', x0, x0 + rail, face + sh.standoff, face + sh.standoff + sh.blade * Math.cos(tau) + 5, 0, H);
  }
  return out;
}

/** Plan outlines (along, across — across as in the wall's axes, + = its left) outside the wall: the dashed shapes. */
export function shadePlan(shade, win, wall) {
  const sh = cleanShade(shade);
  if (!sh) return [];
  const out = [], x00 = win.offset || 0;
  const seen = new Set();
  for (const sol of shadeSolids(sh, win, wall)) {
    if (sol.part === 'blade') continue;   // the blades are inside the rack's outline
    const [x0, y0, , x1, y1] = sol.box;
    out.push([[x00 + x0, y0], [x00 + x1, y0], [x00 + x1, y1], [x00 + x0, y1]]);
    seen.add(sol.part);
  }
  if (sh.kind === 'louvres') {
    const sols = shadeSolids(sh, win, wall).filter((q) => q.part === 'blade');
    if (sols.length) {
      const ys = sols.flatMap((q) => [q.box[1], q.box[4]]), y0 = Math.min(...ys), y1 = Math.max(...ys);
      out.push([[x00, y0], [x00 + win.width, y0], [x00 + win.width, y1], [x00, y1]]);
    }
  }
  return out;
}

export { r1 as roundTenth };

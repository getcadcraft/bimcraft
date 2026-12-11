/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows.js (MW.320): where a building's shadow falls on a horizontal surface for a date and a time. DOM-free; the sun comes from
 * envir/solar.js (solarPosition, utcOffsetFor, sunriseSunset), the site's compass frame from pv-sun.js (frameOf). Nothing here draws.
 *
 *   sunAtLocal(site, 'YYYY-MM-DD', minutes) → { up, alt, az, dir: [x, y, z] (unit, toward the sun, model axes), status }
 *       site = { lat, lon, tz (hours or zone name), north: [x, y] }; minutes = local clock minutes of that day (0 to 1440).
 *       Below the horizon: up false, no dir, and `status` = { sunrise, sunset } in minutes (null in polar day or night).
 *   shadowOf(prisms, sun, { level = 0, clip = null, holes = [] }) → { pieces, holes, clip, down }
 *       prism = { poly: [[x, y]…] footprint (mm, plan axes), z0, z1 (mm, base and top) }; a pitched roof is given as prisms of its planes' outline
 *       up to the plane's highest corner (so it throws the shadow of its tallest line: a bound, said so in the help).
 *       The shadow on the plane z = level is, per prism, the footprint, the top outline pushed away from the sun by (z - level) / tan(alt)
 *       and the quad of every edge between: pieces are convex-per-edge polygons, all counter-clockwise, so one fill of them (non-zero)
 *       is their union. `holes` are footprints taken out (the building where the shadow starts, so none lies inside it); `clip` keeps
 *       the shadow inside one outline (a lower flat roof or terrace as receiver).
 *   inShadow(result, [x, y]) → boolean   the point test the pieces, holes and clip stand for
 */
import { solarPosition, utcOffsetFor, sunriseSunset } from './envir/solar.js';
import { frameOf } from './pv-sun.js';

const R = Math.PI / 180;

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
const ccw = (p) => (area2(p) < 0 ? p.slice().reverse() : p);
const inPoly = (p, [x, y]) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  }
  return c;
};

/** The sun at a local clock time of a date, in the model's axes. */
export function sunAtLocal(site, date, minutes) {
  const lat = Number(site?.lat), lon = Number(site?.lon);
  const off = utcOffsetFor(date, site?.tz ?? Math.round(lon / 15));
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date));
  if (!m || !Number.isFinite(lat) || !Number.isFinite(lon) || off == null || !Number.isFinite(minutes)) return { up: false, bad: true };
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]) - off * 3600000 + minutes * 60000;
  const p = solarPosition(ms, lat, lon);
  if (!(p.altitude > 0)) return { up: false, alt: p.altitude, az: p.azimuth, status: sunriseSunset(date, off, lat, lon) };
  const F = frameOf(site), e = Math.cos(p.altitude * R) * Math.sin(p.azimuth * R), n = Math.cos(p.altitude * R) * Math.cos(p.azimuth * R);
  return { up: true, alt: p.altitude, az: p.azimuth, dir: [F.east[0] * e + F.north[0] * n, F.east[1] * e + F.north[1] * n, Math.sin(p.altitude * R)] };
}

/** The shadow of prisms on the horizontal plane z = level. */
export function shadowOf(prisms, sun, { level = 0, clip = null, holes = [] } = {}) {
  const out = { pieces: [], holes: holes.map(ccw), clip: clip ? ccw(clip) : null, down: !sun?.up };
  if (!sun?.up || !sun.dir) return out;
  const hz = Math.hypot(sun.dir[0], sun.dir[1]), tanH = sun.dir[2] / (hz || 1e-12);   // tan(altitude)
  if (!(tanH > 1e-6) || hz < 1e-9) return out;
  const ux = -sun.dir[0] / hz, uy = -sun.dir[1] / hz;   // the way a shadow runs: away from the sun
  for (const pr of prisms || []) {
    const poly = pr?.poly;
    if (!poly || poly.length < 3 || !(pr.z1 > level)) continue;
    const zb = Math.max(pr.z0 ?? level, level), d0 = (zb - level) / tanH, d1 = (pr.z1 - level) / tanH;
    const at = (p, d) => [p[0] + ux * d, p[1] + uy * d];
    const base = poly.map((p) => at(p, d0)), top = poly.map((p) => at(p, d1));
    out.pieces.push(ccw(base), ccw(top));
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const q = [base[i], base[j], top[j], top[i]];
      if (Math.abs(area2(q)) > 1e-6) out.pieces.push(ccw(q));
    }
  }
  return out;
}

export function inShadow(res, pt) {
  if (!res || res.down) return false;
  if (res.clip && !inPoly(res.clip, pt)) return false;
  if (!res.pieces.some((p) => inPoly(p, pt))) return false;
  return !res.holes.some((h) => inPoly(h, pt));
}

/** "6:45" from minutes of the day. */
export const clockText = (min) => (min == null ? '' : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`.replace(/^(\d+):60$/, (a, h) => `${+h + 1}:00`));

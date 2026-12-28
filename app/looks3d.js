/* SPDX-License-Identifier: Apache-2.0 */
/**
 * looks3d.js — looks and moods of the 3D view (0.14 MW.353). Our own design: a screen-space pass over the drawn picture (colour + depth),
 * read back from the depth the view already has; no image or library is added. DOM-free except LookPass (needs a WebGL renderer).
 *
 *   LOOKS3D                 'shaded' 'wireframe' (the view's own, as before) + 'hidden' 'clay' 'toon' 'sketch' 'wash' 'water' (this pass)
 *   cleanLook(x)            an unknown name is 'shaded' (a saved file may carry anything)
 *   MOODS / MOOD_TIME       'day' 'evening' 'night' and the clock hour each starts at (12, 17, 23); DEFAULT_TIME = 12 = the view as before
 *   cleanTime(x), moodOfTime(h), cleanMood(x)
 *   sunAt(hour, { lat, doy }) → { elevation, azimuth }   degrees; azimuth from north, clockwise; default place: latitude 48° N at the equinox
 *   moodLight(hour, lat, doy) → { elevation, azimuth, color, intensity, sky, ground, hemi, background, night }
 *   doyOf('YYYY-MM-DD') → day of the year or null · placeOf({ lat, north }) → { lat, turn } or null   (the project's place for the sun; moodLight's 4th argument is turn)
 *   sunDir(elevation, azimuth) → [x, y, z] unit, towards the sun, in the viewer's axes (Y up, north is -Z, east is +X)
 *   toonQuant(hex, steps = 3) → '#rrggbb'   the colour with its light value cut into `steps` flat steps (hue kept)
 *   encodeLook({ look, time }) / decodeLook(s)   the row kept with a saved view ("hidden 17.5"); null when it is the plain view
 *   (the render-target pass is looks3d-pass.js: it needs three.js, this file does not)
 *
 * Skipped while orbiting a model above TRI_BUDGET triangles (the view draws shaded and the pass comes back when it rests).
 */

export const LOOKS3D = ['shaded', 'wireframe', 'hidden', 'clay', 'toon', 'sketch', 'wash', 'water'];
export const PASS_LOOKS = ['hidden', 'clay', 'toon', 'sketch', 'wash', 'water'];
export const cleanLook = (x) => (LOOKS3D.includes(x) ? x : 'shaded');
export const MOODS = ['day', 'evening', 'night'];
export const MOOD_TIME = { day: 12, evening: 17, night: 23 };
export const DEFAULT_TIME = 12;
export const TRI_BUDGET = 400000;
/** MW.1805 Soft shading (looks3d-pass.js): how far round a point is looked at (metres of the model), how dark at most, and the
 *  number of places looked at when the view rests and while it moves. */
export const SOFT = Object.freeze({ radius: 0.5, strength: 0.85, samples: Object.freeze({ still: 32, moving: 16 }) });
export const cleanMood = (x) => (MOODS.includes(x) ? x : 'day');
export function cleanTime(x) { const n = Number(x); return Number.isFinite(n) ? Math.round(Math.min(24, Math.max(0, n)) * 10) / 10 : DEFAULT_TIME; }
export function moodOfTime(h) {
  const t = cleanTime(h);
  return t >= 8 && t < 16 ? 'day' : t >= 16 && t < 20.5 ? 'evening' : t > 5 && t < 8 ? 'evening' : 'night';
}
const rad = (d) => (d * Math.PI) / 180;
export function sunAt(hour, { lat = 48, doy = 80 } = {}) {
  const dec = rad(23.44 * Math.sin((2 * Math.PI * (doy - 81)) / 365)), phi = rad(lat), H = rad(15 * (cleanTime(hour) - 12));
  const s = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
  const el = Math.asin(Math.max(-1, Math.min(1, s)));
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.sin(phi) * Math.cos(H));
  return { elevation: (el * 180) / Math.PI, azimuth: ((((az * 180) / Math.PI) % 360) + 360) % 360 };
}
/** The day of the year (1 to 366) of 'YYYY-MM-DD'; null for anything else. */
export function doyOf(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date == null ? '' : date).trim());
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).getUTCMonth() === +m[2] - 1 ? Math.round((t - Date.UTC(+m[1], 0, 0)) / 86400000) : null;
}
/** A site (IfcSite place, north vector in the model's plan) as what the sun needs: latitude and the turn of true north; null without a usable place. */
export function placeOf(site) {
  const lat = Number(site && site.lat);
  if (!site || site.lat == null || !Number.isFinite(lat) || Math.abs(lat) > 90) return null;
  const n = Array.isArray(site.north) ? site.north.map(Number) : [0, 1];
  const turn = Number.isFinite(n[0]) && Number.isFinite(n[1]) && Math.hypot(n[0], n[1]) > 1e-9 ? (Math.atan2(n[0], n[1]) * 180) / Math.PI : 0;
  return { lat, turn };
}
export function sunDir(elevation, azimuth) {
  const e = rad(elevation), a = rad(azimuth);
  return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
}
const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f);
/** Sun, sky and exposure for an hour: warm and low towards the evening, a faint blue moon after dark. */
export function moodLight(hour, lat = 48, doy = 80, turn = 0) {
  const s0 = sunAt(hour, { lat, doy }), el = s0.elevation, s = { ...s0, azimuth: (((s0.azimuth + turn) % 360) + 360) % 360 };   // turn: the site's true north, degrees clockwise from the model's +Y
  const day = [1, 1, 1], warm = [1, 0.62, 0.34], moon = [0.42, 0.52, 0.78];
  const lowF = Math.min(1, Math.max(0, (35 - el) / 30));   // 0 high sun … 1 at the horizon
  if (el > 0) {
    return { elevation: el, azimuth: s.azimuth, night: false, color: mix(day, warm, lowF), intensity: 1.6 - 0.5 * lowF, sky: mix([1, 1, 1], [1, 0.78, 0.6], lowF), ground: [0.54, 0.56, 0.59], hemi: 2.2 - 1.0 * lowF,
      background: mix([0.953, 0.965, 0.973], [0.96, 0.66, 0.46], lowF) };
  }
  const dusk = Math.max(0, 1 + el / 12);   // a little glow just below the horizon
  return { elevation: Math.max(el, -90), azimuth: s.azimuth, night: true, moon: { elevation: 38, azimuth: (s.azimuth + 180) % 360 }, color: moon, intensity: 0.35 + 0.2 * dusk, sky: [0.32, 0.4, 0.62], ground: [0.1, 0.11, 0.16], hemi: 0.55 + 0.3 * dusk,
    background: mix([0.03, 0.045, 0.1], [0.45, 0.28, 0.3], dusk * 0.6) };
}
export function toonQuant(hex, steps = 3) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); if (!m) return null;
  const n = Math.max(2, Math.min(5, steps | 0)), v = parseInt(m[1], 16), c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => x / 255);
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  if (lum <= 0) return '#000000';
  const q = (Math.min(n - 1, Math.floor(lum * n)) + 1) / n, f = q / lum;   // top of the step the value falls in
  const out = c.map((x) => Math.round(Math.max(0, Math.min(1, x * f)) * 255));
  return '#' + out.map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** The saved-view row: "look time"; nothing when it is Shaded at the default time (the view as before). */
export function encodeLook(v) {
  const look = cleanLook(v && v.look), time = cleanTime(v && v.time != null ? v.time : DEFAULT_TIME);
  return look === 'shaded' && time === DEFAULT_TIME ? '' : look + ' ' + time;
}
export function decodeLook(s) {
  const a = String(s == null ? '' : s).trim().split(/\s+/);
  if (a.length !== 2) return null;
  const look = cleanLook(a[0]), time = cleanTime(a[1]);
  return look === 'shaded' && time === DEFAULT_TIME ? null : { look, time, mood: moodOfTime(time) };
}

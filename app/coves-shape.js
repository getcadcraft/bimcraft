/* SPDX-License-Identifier: Apache-2.0 */
/**
 * coves-shape.js — MW.878: the ceiling cove and its light strip, the parts that need no IFC file. Millimetres. Node-testable (--sweeps).
 *
 * A cove is a swept trim (sweeps-model.js): our own profile, a trough with a lip, run round a room or along picked walls at a DROP below
 * the top of the wall, mitred at the corners. The light strip is a second, thin swept element in the trough: On, colour temperature
 * (kelvin), brightness (percent). It shows lit in the 3D view (the viewer gives that exact palette an emissive colour) and lights the
 * rendered picture through small point lights along it (render-bim.js bimLamps). The path tracer does not treat the strip's own surface as a light.
 *
 *   COVE_PROFILE_ID / STRIP_PROFILE_ID, COVE_IDS · coveProfile() / stripProfile(): profiles (x out from the wall, y up; insert at the wall face)
 *   cleanStrip(raw) → { on, kelvin, brightness } · kelvinRgb(k) → [r, g, b] 0-255 · stripColor(strip) → [r, g, b] 0-1 (the glow palette, or grey when off)
 *   isGlowRgb(r, g, b) → boolean (0-1 floats or 0-255) · stripLamps(mesh, pieces, strip, { max }) → [{ p: [x, y, z] mm, lumens }] along the strip
 */
export const COVE_PROFILE_ID = 'cove-lit-trough', STRIP_PROFILE_ID = 'cove-light-strip';
export const COVE_IDS = [COVE_PROFILE_ID, STRIP_PROFILE_ID];
export const KELVIN_MIN = 2200, KELVIN_MAX = 6500, DROP_MIN = 170;

/** Trough floor 20 thick, back open to the wall, lip 160 high at 200 out. The insertion point is the floor's top at the wall face. */
export const coveProfile = (lip = 160, width = 200) => ({ id: COVE_PROFILE_ID, name: 'Light cove', insert: [0, 0], face: 'left', note: 'Trough with a lip, for a ceiling cove',
  loops: [[{ x: 0, y: -20 }, { x: width + 20, y: -20 }, { x: width + 20, y: lip }, { x: width, y: lip }, { x: width, y: 0 }, { x: 0, y: 0 }]] });
/** A thin bar laid on the trough floor, a little way from the wall. */
export const stripProfile = () => ({ id: STRIP_PROFILE_ID, name: 'Light strip', insert: [0, 0], face: 'bottom', note: 'The light strip in a cove',
  loops: [[{ x: 30, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 12 }, { x: 30, y: 12 }]] });

export function cleanStrip(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const k = Number(o.kelvin), b = Number(o.brightness);
  return { on: o.on === undefined ? true : !(o.on === false || o.on === 'false'), kelvin: Math.round(Math.min(KELVIN_MAX, Math.max(KELVIN_MIN, Number.isFinite(k) ? k : 3000)) / 100) * 100,
    brightness: Math.round(Math.min(100, Math.max(0, Number.isFinite(b) ? b : 80))) };
}
const ANCHORS = [[2200, [255, 160, 80]], [2700, [255, 184, 120]], [3000, [255, 196, 137]], [4000, [255, 219, 186]], [5000, [255, 236, 224]], [6500, [255, 249, 253]]];
export function kelvinRgb(k) {
  const x = Math.min(KELVIN_MAX, Math.max(KELVIN_MIN, Number(k) || 3000));
  for (let i = 1; i < ANCHORS.length; i++) {
    const [k1, c1] = ANCHORS[i], [k0, c0] = ANCHORS[i - 1];
    if (x <= k1) { const f = (x - k0) / (k1 - k0); return c0.map((v, j) => Math.round(v + (c1[j] - v) * f)); }
  }
  return ANCHORS[ANCHORS.length - 1][1].slice();
}
const GLOW = new Set();
for (let k = KELVIN_MIN; k <= KELVIN_MAX; k += 100) GLOW.add(kelvinRgb(k).join(','));
/** The colour a strip is drawn in, 0-1: its kelvin colour while on, a dull grey while off. */
export const stripColor = (strip) => { const s = cleanStrip(strip); return s.on ? kelvinRgb(s.kelvin).map((v) => v / 255) : [0.62, 0.62, 0.6]; };
/** Is this colour one a lit strip is drawn in? (floats 0-1, or whole 0-255 when any is above 1) */
export function isGlowRgb(r, g, b) {
  const big = r > 1 || g > 1 || b > 1, f = big ? 1 : 255;
  return GLOW.has([r, g, b].map((v) => Math.round(v * f)).join(','));
}

/**
 * Light points along the strip: the middle of each ring of the swept mesh (the piece's vertices), more between them so no stretch is longer than
 * `step`; at most `max` for the whole strip (the step grows). pieces: the sweep's runs; mesh: sweepMesh's result. Lumens: 700 lm per metre at 100 %.
 */
export function stripLamps(mesh, pieces, strip, { step = 600, max = 12 } = {}) {
  const s = cleanStrip(strip), n = pieces.reduce((a, p) => a + p.pts.length, 0);
  if (!n || !mesh.points.length || !s.on || s.brightness <= 0) return [];
  const per = mesh.points.length / n;
  if (!Number.isInteger(per) || per < 1) return [];
  const centre = (i) => { const c = [0, 0, 0]; for (let j = 0; j < per; j++) { const p = mesh.points[i * per + j]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return c.map((v) => v / per); };
  const total = mesh.length || 1;
  const stepUse = Math.max(step, total / max);
  const out = [];
  let base = 0;
  for (const piece of pieces) {
    const m = piece.pts.length, ring = Array.from({ length: m }, (_, i) => centre(base + i));
    const last = piece.closed ? m : m - 1;
    for (let i = 0; i < last; i++) {
      const a = ring[i], b = ring[(i + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(d / stepUse));
      for (let q = 0; q < k; q++) { const f = (q + 0.5) / k; out.push({ p: [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * f), at: d / k }); }
    }
    base += m;
  }
  const perM = 700 * (s.brightness / 100);
  return out.slice(0, max * 2).map((l) => ({ p: l.p.map((v) => Math.round(v * 10) / 10), lumens: Math.max(1, Math.round(perM * l.at / 1000)) }));
}

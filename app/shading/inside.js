/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shading/inside.js — what a material is like inside its body. No DOM, no imports.
 *
 *   inside {tint: '#rrggbb' | null, tintDepth (m), fog (m, 0 = none), fogColor: '#rrggbb', glow 0..1, glowDepth (m)}
 *     tint       the color light has after traveling tintDepth through the body (Beer–Lambert). Not null = light passes through.
 *     fog        the average distance light travels inside before it is scattered (uniform medium, the path tracer walks it)
 *     glow       how much light from behind shows through thin parts (estimated from the body's thickness); it fades to 1/e
 *                over glowDepth. Not used on a see-through body.
 *   cleanInside(x) → a fresh inside, or null (untrusted: a file's)      needsBody(inside) → bool (light passes through)
 *   INSIDE_PRESETS  [{id, values (material output inputs), inside}]
 */
const HEX = /^#[0-9a-f]{6}$/i;
const num = (x, lo, hi, d) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
const color = (x, d) => (typeof x === 'string' && HEX.test(x) ? x.toLowerCase() : d);

export const DEPTH = { min: 1e-5, max: 1e4 };

export function cleanInside(x) {
  if (!x || typeof x !== 'object') return null;
  const o = {
    tint: x.tint === null || x.tint === undefined ? null : color(x.tint, '#ffffff'),
    tintDepth: num(x.tintDepth, DEPTH.min, DEPTH.max, 0.05),
    fog: num(x.fog, 0, DEPTH.max, 0),
    fogColor: color(x.fogColor, '#d0d0d0'),
    glow: num(x.glow, 0, 1, 0),
    glowDepth: num(x.glowDepth, DEPTH.min, DEPTH.max, 0.01),
  };
  if (o.fog > 0 && o.fog < DEPTH.min) o.fog = DEPTH.min;
  return o.tint === null && !(o.fog > 0) && !(o.glow > 0) ? null : o;
}

export const needsBody = (inside) => !!inside && (inside.tint !== null || inside.fog > 0);

const P = (id, color, rough, ior, inside) => ({ id, values: { base_color: color, specular_roughness: rough, specular_ior: ior }, inside: cleanInside(inside) });
export const INSIDE_PRESETS = Object.freeze([
  P('tinted-glass', '#ffffff', 0.02, 1.5, { tint: '#58a98c', tintDepth: 0.05 }),
  P('water', '#ffffff', 0.01, 1.33, { tint: '#b4e0ee', tintDepth: 0.5 }),
  P('smoke', '#ffffff', 0, 1, { tint: '#ffffff', tintDepth: 1, fog: 0.06, fogColor: '#8c8c8c' }),
  P('wax', '#efe0bd', 0.45, 1.45, { glow: 0.8, glowDepth: 0.012 }),
  P('leaf', '#4f7d2b', 0.55, 1.4, { glow: 0.65, glowDepth: 0.004 }),
  P('jade', '#3f8f68', 0.12, 1.6, { glow: 0.5, glowDepth: 0.02 }),
]);

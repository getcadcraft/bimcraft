/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solids-shape.js — the flat and solid geometry of a free Solid (MW.1658). No DOM, no model.
 * An outline is [[u, v, bulge]…] in the plane's own axes (mm), one closed loop; a bulge is tan(angle / 4) of the arc to the next
 * point (+ counter-clockwise), 0 or absent = straight. A circle is two half-circle arcs (circleOutline).
 *
 *   outlineRing(outline) → [[u, v]…] counter-clockwise, arcs as chords
 *   outlineProblem(outline) → '' | 'few' | 'cross' | 'small'
 *   offsetRing(ring, d) → the outline moved d inward (negative = outward), or null where it would cross itself or vanish
 *   maxTaper(ring, reach) → the largest taper angle (degrees, floored to 0.1) that still works over `reach` mm
 *   extrudeMesh(ring, d1, d2, taper) → { positions, indices } a closed mesh, outward, z from -d2 to +d1; taper narrows away from z = 0
 *   meshVolume(mesh) · ringArea(ring) · axisSide(ring, axis) → 1 | -1 | 0 (on both sides) · turnVolume(ring, axis, angle) (Pappus)
 */
import { arcPoints } from './family-model.js';
import { polyProblem } from './spaces-geom.js';
import { triangulate } from './ifc/geo-tri.js';

export const MAX_TAPER = 80;
const D2R = Math.PI / 180;

export function ringArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
export const circleOutline = (c, r) => [[c[0] - r, c[1], 1], [c[0] + r, c[1], 1]];
export function outlineRing(outline) {
  const out = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    out.push([a[0], a[1]]);
    if (a[2]) for (const q of arcPoints(a, b, a[2])) out.push([q[0], q[1]]);
  }
  const clean = out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; });
  for (let i = 0; i < clean.length && clean.length > 3;) {   // points on a straight run go: a cap would skip them and leave the mesh open
    const a = clean[(i + clean.length - 1) % clean.length], b = clean[i], c = clean[(i + 1) % clean.length];
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) <= 1e-7 * Math.hypot(c[0] - a[0], c[1] - a[1])) clean.splice(i, 1); else i++;
  }
  return ringArea(clean) < 0 ? clean.reverse() : clean;
}
export function outlineProblem(outline) {
  if (!Array.isArray(outline) || outline.length < 2 || (outline.length === 2 && !outline.some((p) => p[2]))) return 'few';
  if (!outline.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return 'few';
  const ring = outlineRing(outline);
  return polyProblem(ring) || '';
}
export function offsetRing(ring, d) {
  if (!d) return ring.map((p) => [p[0], p[1]]);
  const n = ring.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    lines.push({ p: [a[0] - uy * d, a[1] + ux * d], u: [ux, uy] });   // the left of a counter-clockwise edge is inside
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const l0 = lines[(i + n - 1) % n], l1 = lines[i], den = l0.u[0] * l1.u[1] - l0.u[1] * l1.u[0];
    if (Math.abs(den) < 1e-9) { out.push([l1.p[0], l1.p[1]]); continue; }
    const t = ((l1.p[0] - l0.p[0]) * l1.u[1] - (l1.p[1] - l0.p[1]) * l1.u[0]) / den;
    out.push([l0.p[0] + l0.u[0] * t, l0.p[1] + l0.u[1] * t]);
  }
  for (let i = 0; i < n; i++) {   // no edge may turn round or close up
    const a = out[i], b = out[(i + 1) % n], u = lines[i].u;
    if ((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1] < 0.01) return null;
  }
  if (polyProblem(out) === 'cross' || !(ringArea(out) > 1)) return null;
  return out;
}
export function maxTaper(ring, reach) {
  if (!(reach > 0)) return MAX_TAPER;
  let lo = 0, hi = MAX_TAPER;
  if (offsetRing(ring, reach * Math.tan(hi * D2R))) return MAX_TAPER;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (offsetRing(ring, reach * Math.tan(m * D2R))) lo = m; else hi = m; }
  return Math.floor(lo * 10) / 10;
}
export function extrudeMesh(ring, d1, d2, taper = 0) {
  const k = Math.tan(taper * D2R), levels = [];
  if (d2 > 0.01) levels.push(-d2);
  if (!(d2 > 0.01) || (k && d1 > 0.01)) levels.push(0);
  if (d1 > 0.01) levels.push(d1);
  const rings = levels.map((z) => offsetRing(ring, Math.abs(z) * k));
  if (levels.length < 2 || rings.some((r) => !r)) return null;
  const n = ring.length, positions = [], indices = [];
  rings.forEach((r, i) => { for (const p of r) positions.push(p[0], p[1], levels[i]); });
  const cap = (r, level, up) => {
    const T = triangulate(r);
    for (let i = 0; i + 2 < T.length; i += 3) indices.push(level * n + T[i], level * n + T[i + (up ? 1 : 2)], level * n + T[i + (up ? 2 : 1)]);
  };
  cap(rings[0], 0, false);
  cap(rings[rings.length - 1], rings.length - 1, true);
  for (let l = 0; l + 1 < rings.length; l++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = l * n + i, b = l * n + j, c = (l + 1) * n + j, d = (l + 1) * n + i;
    indices.push(a, b, c, a, c, d);
  }
  return { positions, indices };
}
export function meshVolume({ positions: P, indices: I }) {
  let v = 0;
  const at = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = at(I[t]), b = at(I[t + 1]), c = at(I[t + 2]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}
/** Signed distance of p from the axis [u0, v0, u1, v1] (+ to its left). */
const off = (p, [u0, v0, u1, v1]) => ((u1 - u0) * (p[1] - v0) - (v1 - v0) * (p[0] - u0)) / Math.hypot(u1 - u0, v1 - v0);
export function axisSide(ring, axis) {
  if (!axis || !(Math.hypot(axis[2] - axis[0], axis[3] - axis[1]) > 0.5)) return 0;
  let pos = 0, neg = 0;
  for (const p of ring) { const s = off(p, axis); if (s > 0.01) pos++; else if (s < -0.01) neg++; }
  return pos && neg ? 0 : pos ? 1 : neg ? -1 : 0;
}
export function turnVolume(ring, axis, angle) {
  const A = ringArea(ring);
  let cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], f = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f; }
  return Math.abs(A) * Math.abs(off([cx / (6 * A), cy / (6 * A)], axis)) * angle * D2R;
}

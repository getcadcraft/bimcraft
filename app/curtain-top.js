/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-top.js — MW.1408: a curtain system's own top profile. Pure: no DOM, no IFC.
 *
 * A profile is [[s, z]…] in mm: s along the system from its start (0 … its length), z above its base. At least two points,
 * s rising, z above 0. Before the first point and after the last the top runs level at that point's height.
 *
 *   parseTop(text) → line | null            the stored text; anything that is not a profile is no profile
 *   topProblem(line, len) → key | ''        why a typed profile is refused (a language key), for a system `len` mm long
 *   sliceTop(line, s0, s1) → line           the part over [s0, s1], measured from s0; s0 < 0 or s1 past the end runs level (trim, split, lengthen)
 *   scaleTop(line, k) → line                places along the system times k, heights kept (Scale)
 *   lowerLine(a, b) → line                  the lower of two polylines at every place, with a point where they cross
 *   topEligible(c) → '' | 'face' | 'arc' | 'shape'   only a straight system drawn as a line with a rectangular outline takes one
 */
import { profileAt } from './walls/shape.js';

const r3 = (v) => Math.round(v * 1000) / 1000;

export function parseTop(text) {
  let o = null;
  try { o = text && text !== '-' ? JSON.parse(String(text)) : null; } catch (e) { return null; }
  const good = Array.isArray(o) && o.length >= 2 && o.length <= 500 && o.every((q, i) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) && q[1] > 0 && (!i || q[0] > o[i - 1][0]));
  return good ? o.map((q) => [q[0], q[1]]) : null;
}

export function topProblem(line, len) {
  if (!Array.isArray(line) || line.length < 2) return 'model.err.cw.top.few';
  if (line.length > 500) return 'model.err.cw.top.many';
  for (let i = 0; i < line.length; i++) {
    const [s, z] = line[i];
    if (!Number.isFinite(s) || !Number.isFinite(z)) return 'model.err.length';
    if (s < -1 || s > len + 1) return 'model.err.cw.top.past';
    if (!(z > 0)) return 'model.err.cw.top.height';
    if (i && !(r3(s) > r3(line[i - 1][0]))) return 'model.err.cw.top.order';
  }
  return '';
}

export function sliceTop(line, s0, s1) {
  if (!line) return null;
  const out = [[0, r3(profileAt(line, s0))]];
  for (const [s, z] of line) if (s > s0 + 0.5 && s < s1 - 0.5) out.push([r3(s - s0), z]);
  out.push([r3(s1 - s0), r3(profileAt(line, s1))]);
  return out;
}

export const scaleTop = (line, k) => (line ? line.map(([s, z]) => [r3(s * k), z]) : null);

export function lowerLine(a, b) {
  const us = [...new Set([...a, ...b].map((p) => p[0]))].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < us.length; i++) {
    const u = us[i];
    if (i) {   // where the two cross between the last place and this one
      const w = us[i - 1], d0 = profileAt(a, w) - profileAt(b, w), d1 = profileAt(a, u) - profileAt(b, u);
      if (d0 * d1 < 0) { const x = w + (u - w) * d0 / (d0 - d1); if (x - w > 1e-6 && u - x > 1e-6) out.push([x, profileAt(a, x)]); }
    }
    out.push([u, Math.min(profileAt(a, u), profileAt(b, u))]);
  }
  return out;
}

export function topEligible(c) {
  if (c.source !== 'line') return 'face';
  if (Math.abs(Number(c.bulge) || 0) > 1e-9) return 'arc';
  const o = c.outline || [];
  if (o.length !== 4 || Math.abs(c.frame?.y?.[2] ?? 1) < 0.999) return 'shape';
  const us = o.map((p) => p[0]), vs = o.map((p) => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  return o.every((p) => (Math.abs(p[0] - u0) < 0.5 || Math.abs(p[0] - u1) < 0.5) && (Math.abs(p[1] - v0) < 0.5 || Math.abs(p[1] - v1) < 0.5)) ? '' : 'shape';
}

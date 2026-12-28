/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-blockouts.js — box openings through a straight, level beam (a blockout): where a column or a pipe passes. Pure: no IFC,
 * no DOM (bin/test-bimcraft.mjs --structure). Millimetres. The beam's own frame: x from its start along it, y across (+ = left of
 * start → end), z up from the beam's top (so the section lies at z ≤ 0). The section's loops are centred on the middle of the
 * section (struct-types.js sectionLoops): the outline first, its holes after.
 *
 * A blockout is { along (start of the beam → the middle of the hole), length (along), width (across), depth (0 = through the whole
 * section), across (the middle of the hole from the beam's center line), down (how far under the top the hole starts; not used when
 * through) }.
 *
 *   cleanBlockouts(list, beam, sec, check) → the list with numbers only; throws { key } when a new entry (index in `check`, default
 *       all) is too small, beyond the beam's ends, or outside the section, when the beam is curved or sloped, or there are too many
 *   blockoutBoxes(beam, list, sec) → [{ x: [x0, x1], y: [y0, y1], z: [z0, z1] } | null]  null = this one cuts nothing (the beam was
 *       shortened or narrowed past it). Faces that reach the section's edge or the beam's end are pushed 2 mm past it
 *   removedVolume(beam, list, sec, pieces) → mm³ taken out of the beam's stretches `pieces` ([[from, length]]); overlaps count once
 *   mirrorBlockouts(list) · blockoutsText(list, u) · blockoutsFromText(text, k) · columnClear(a, b, column, list, depth)
 * beam = { len, bulge, endRise }; sec = { width, depth, loops }.
 */
export const BLOCKOUT_MAX = 24;
export const BLOCKOUT_DEFAULTS = { length: 400, width: 400, depth: 0, across: 0, down: 0 };
const OVER = 2, NEAR = 0.5, TINY = 1;   // mm, mm, mm²
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const N = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const tidy = (b) => ({ along: N(b.along), length: N(b.length), width: N(b.width), depth: Math.max(0, N(b.depth)), across: N(b.across), down: Math.max(0, N(b.down)) });

/** One side of a polygon kept: axis 0 | 1, sign +1 keeps ≥ at, −1 keeps ≤ at. */
function half(poly, axis, sign, at) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], dp = sign * (p[axis] - at), dq = sign * (q[axis] - at);
    if (dp >= 0) out.push(p);
    if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
function areaIn(poly, u0, u1, v0, v1) {
  const c = half(half(half(half(poly, 0, 1, u0), 0, -1, u1), 1, 1, v0), 1, -1, v1);
  let s = 0;
  for (let i = 0; i < c.length; i++) { const p = c[i], q = c[(i + 1) % c.length]; s += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(s) / 2;
}
/** The section's material inside a rectangle of the cross-section (across y, up from the section's middle v). */
const solidIn = (loops, u0, u1, v0, v1) => loops.reduce((s, l, i) => s + (i ? -1 : 1) * areaIn(l, u0, u1, v0, v1), 0);

/** The hole in the cross-section, not yet pushed past the edges: { y, z } with z from the top. */
function crossOf(b, sec) {
  const through = !(b.depth > 0);
  return { y: [b.across - b.width / 2, b.across + b.width / 2], z: through ? [-sec.depth, 0] : [-b.down - b.depth, -b.down] };
}
const overlapsEnds = (b, len) => b.along - b.length / 2 < len - NEAR && b.along + b.length / 2 > NEAR;
const cutsSection = (b, sec) => { const c = crossOf(b, sec), h = sec.depth / 2; return solidIn(sec.loops, c.y[0], c.y[1], c.z[0] + h, c.z[1] + h) > TINY; };

export function cleanBlockouts(list, beam, sec, check = null) {
  const out = (list || []).map(tidy);
  if (!out.length) return out;
  if (beam.bulge) refuse('struct.err.beam.blockout.curved');
  if (beam.endRise) refuse('struct.err.beam.blockout.sloped');
  if (out.length > BLOCKOUT_MAX) refuse('struct.err.beam.blockout.many');
  out.forEach((b, i) => {
    if (check && !check.includes(i)) return;
    if (!(b.length >= 10 && b.width >= 10 && (b.depth === 0 || b.depth >= 10))) refuse('struct.err.beam.blockout.size');
    if (!overlapsEnds(b, beam.len)) refuse('struct.err.beam.blockout.ends');
    if (!cutsSection(b, sec)) refuse('struct.err.beam.blockout.outside');
  });
  return out;
}

export function blockoutBoxes(beam, list, sec) {
  if (beam.bulge || beam.endRise) return (list || []).map(() => null);
  const L = beam.len, W = sec.width / 2, D = sec.depth;
  return (list || []).map(tidy).map((b) => {
    if (!(b.length >= 10 && b.width >= 10) || !overlapsEnds(b, L) || !cutsSection(b, sec)) return null;
    const c = crossOf(b, sec), x = [b.along - b.length / 2, b.along + b.length / 2];
    if (x[0] <= NEAR) x[0] = Math.min(x[0], -OVER);
    if (x[1] >= L - NEAR) x[1] = Math.max(x[1], L + OVER);
    const y = [c.y[0] <= -W + NEAR ? Math.min(c.y[0], -W - OVER) : c.y[0], c.y[1] >= W - NEAR ? Math.max(c.y[1], W + OVER) : c.y[1]];
    const z = [c.z[0] <= -D + NEAR ? Math.min(c.z[0], -D - OVER) : c.z[0], c.z[1] >= -NEAR ? Math.max(c.z[1], OVER) : c.z[1]];
    return { x, y, z };
  });
}

export function removedVolume(beam, list, sec, pieces = [[0, beam.len]]) {
  const boxes = blockoutBoxes(beam, list, sec).filter(Boolean), h = sec.depth / 2;
  const uniq = (a) => [...new Set(a)].sort((p, q) => p - q);
  let v = 0;
  for (const [from, l] of pieces) {
    const xs = uniq([from, from + l, ...boxes.flatMap((b) => b.x)]).filter((x) => x >= from && x <= from + l);
    for (let i = 0; i + 1 < xs.length; i++) {
      const mid = (xs[i] + xs[i + 1]) / 2, on = boxes.filter((b) => b.x[0] < mid && b.x[1] > mid);
      if (!on.length) continue;
      const ys = uniq(on.flatMap((b) => b.y)), zs = uniq(on.flatMap((b) => b.z));
      let area = 0;
      for (let j = 0; j + 1 < ys.length; j++) for (let k = 0; k + 1 < zs.length; k++) {
        const y = (ys[j] + ys[j + 1]) / 2, z = (zs[k] + zs[k + 1]) / 2;
        if (on.some((b) => b.y[0] < y && b.y[1] > y && b.z[0] < z && b.z[1] > z)) area += solidIn(sec.loops, ys[j], ys[j + 1], zs[k] + h, zs[k + 1] + h);
      }
      v += area * (xs[i + 1] - xs[i]);
    }
  }
  return v;
}

export const mirrorBlockouts = (list) => (list || []).map((b) => ({ ...b, across: -b.across || 0 }));
const KEYS = ['along', 'length', 'width', 'depth', 'across', 'down'];
/** In the file: "along,length,width,depth,across,down;…" in the file's length unit (u: mm → file units). */
export const blockoutsText = (list, u) => (list || []).map((b) => KEYS.map((k) => u(b[k] || 0)).join(',')).join(';');
export function blockoutsFromText(text, k) {
  return String(text || '').split(';').map((p) => p.split(',').map(Number)).filter((p) => p.length === KEYS.length && p.every(Number.isFinite))
    .slice(0, BLOCKOUT_MAX).map((p) => Object.fromEntries(KEYS.map((key, i) => [key, Math.round(p[i] * k * 1000) / 1000])));
}

/** Does this column (as beam-cuts.js takes it) pass wholly inside a blockout that goes through the beam's whole depth? Then the
 *  beam is not cut back at it. */
export function columnClear(a, b, c, list, depth) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L > 0) || !list?.length) return false;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], frame = (p) => [(p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], -(p[0] - a[0]) * u[1] + (p[1] - a[1]) * u[0]];
  let lo, hi;
  if (c.shape === 'round') { const m = frame(c.at), r = c.width / 2; lo = [m[0] - r, m[1] - r]; hi = [m[0] + r, m[1] + r]; }
  else {
    const t = (c.angle || 0) * Math.PI / 180, co = Math.cos(t), si = Math.sin(t);
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = i * c.width / 2, y = j * c.depth / 2; return frame([c.at[0] + x * co - y * si, c.at[1] + x * si + y * co]); });
    lo = [0, 1].map((k) => Math.min(...pts.map((p) => p[k]))); hi = [0, 1].map((k) => Math.max(...pts.map((p) => p[k])));
  }
  return list.some((o) => (!(o.depth > 0) || (!(o.down > 0) && o.depth >= depth - NEAR))
    && lo[0] >= o.along - o.length / 2 - NEAR && hi[0] <= o.along + o.length / 2 + NEAR && lo[1] >= o.across - o.width / 2 - NEAR && hi[1] <= o.across + o.width / 2 + NEAR);
}

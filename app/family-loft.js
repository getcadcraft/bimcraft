/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-loft.js (MW.1735): a loft, a solid through two or more drawn sections that follows a guide path. No DOM, no IFC.
 *
 * A section is { at: 0…1 along the guide, profile: [[u, v]…] } in its own plane, square to the guide there; the guide passes
 * through the plane's (0, 0). For a guide going up, u is x and v is y; for one going level, v is up.
 *
 *   loftMesh({ sections, path, smooth, name }) → { ok, mesh: { points, faces, tris }, ends: [first ring, last ring] (point
 *   indices) } | { ok: false, error: { key, fill } }
 *
 * The outlines are turned one way round, started at matching places and given points at the same fractions of their length
 * (every corner of every outline is kept). They are carried along the guide on frames that turn only as much as the guide does.
 * smooth: the guide is rounded through its points and the shape runs roundly through every section; else straight runs with
 * mitred corners.
 */
import { earClip, meshVolume, cross, dot } from './family-points.js';

export const MIN_SECTIONS = 2, MAX_SECTIONS = 12, MIN_OUTLINE = 3, MAX_OUTLINE = 64, MIN_PATH = 2, MAX_PATH = 32;
const GUIDE_STEPS = 12, BLEND_STEPS = 8;
const fail = (key, fill = {}) => ({ ok: false, error: { key, fill } });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));

// ======================================================================================================== outlines
const area2 = (p) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const onSeg = (a, b, p) => Math.abs(side(a, b, p)) < 1e-7 && p[0] >= Math.min(a[0], b[0]) - 1e-9 && p[0] <= Math.max(a[0], b[0]) + 1e-9 && p[1] >= Math.min(a[1], b[1]) - 1e-9 && p[1] <= Math.max(a[1], b[1]) + 1e-9;
/** Does a closed outline cross or touch itself? */
function selfCrosses(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    if (Math.hypot(a[0] - c[0], a[1] - c[1]) < 1e-6) return true;
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9) return true;
    if (onSeg(a, b, c) || onSeg(a, b, d) || onSeg(c, d, a) || onSeg(c, d, b)) return true;
  }
  return false;
}
const centroid = (p) => {
  const a = area2(p);
  let x = 0, y = 0;
  p.forEach((q, i) => { const r = p[(i + 1) % p.length], k = q[0] * r[1] - r[0] * q[1]; x += (q[0] + r[0]) * k; y += (q[1] + r[1]) * k; });
  return [x / (6 * a), y / (6 * a)];
};
/** An outline as a function of the fraction of its length, from its first point. */
function ring(pts) {
  const acc = [0];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = acc[pts.length], fr = acc.slice(0, -1).map((s) => s / total);
  const at = (f) => {
    const s = ((f % 1) + 1) % 1 * total;
    let i = 0;
    while (i < pts.length - 1 && acc[i + 1] <= s) i++;
    const a = pts[i], b = pts[(i + 1) % pts.length], k = (s - acc[i]) / (acc[i + 1] - acc[i] || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  return { fr, at };
}
/** The shift (a fraction of the length) that lays outline b on outline a (already placed) with the least turning. */
function bestShift(a, b) {
  const N = 96, ca = a.centre, cb = b.centre, ra = a.radius, rb = b.radius;
  const A = Array.from({ length: N }, (_, i) => { const p = a.at(i / N); return [(p[0] - ca[0]) / ra, (p[1] - ca[1]) / ra]; });
  const cost = (d) => A.reduce((s, p, i) => { const q = b.at(i / N + d); return s + (p[0] - (q[0] - cb[0]) / rb) ** 2 + (p[1] - (q[1] - cb[1]) / rb) ** 2; }, 0);
  // every shift that puts a corner of b on a corner of a, then an even spread; a corner match wins a near tie (corners stay corners)
  const corners = [];
  for (const fa of a.fr) for (const fb of b.fr) corners.push(((fb - fa) % 1 + 1) % 1);
  let best = 0, bc = Infinity;
  const step = Math.max(1, Math.floor(corners.length / 600));
  for (let i = 0; i < corners.length; i += step) { const c = cost(corners[i]); if (c < bc - 1e-9) { bc = c; best = corners[i]; } }
  for (let i = 0; i < 180; i++) { const c = cost(i / 180); if (c < bc * 0.98 - 1e-9) { bc = c; best = i / 180; } }
  return best;
}
/** Every section's outline as the same number of matching points, or why not. */
function matched(sections, name, aligned) {
  const rings = [];
  for (let k = 0; k < sections.length; k++) {
    let p = sections[k].profile.map((q) => [q[0], q[1]]);
    if (p.length < MIN_OUTLINE || p.length > MAX_OUTLINE) return fail('fam.err.loft.outline', { name, n: k + 1 });
    if (!(Math.abs(area2(p)) > 1) || selfCrosses(p)) return fail('fam.err.loft.cross', { name, n: k + 1 });
    if (area2(p) < 0) p = [p[0], ...p.slice(1).reverse()];
    const r = ring(p), c = centroid(p);
    r.centre = c; r.radius = Math.sqrt(Math.abs(area2(p)));
    r.shift = k && !aligned ? bestShift(rings[k - 1].placed, r) : 0;
    r.points = p;
    const d = r.shift;
    r.placed = { centre: c, radius: r.radius, at: (f) => r.at(f + d), fr: r.fr.map((f) => ((f - d) % 1 + 1) % 1) };
    rings.push(r);
  }
  // MW.1802: thin outlines all start at the same end of their lines; with the same count they match point for point
  if (aligned && rings.every((r) => r.points.length === rings[0].points.length)) return { ok: true, outlines: rings.map((r) => r.points) };
  const fr = rings.flatMap((r) => r.placed.fr).sort((a, b) => a - b), all = [];
  for (const f of fr) if (!all.length || f - all[all.length - 1] > 1e-5) all.push(f);
  if (all.length > 1 && 1 - all[all.length - 1] + all[0] <= 1e-5) all.pop();
  return { ok: true, outlines: rings.map((r) => all.map((f) => r.placed.at(f))) };
}

// ======================================================================================================== the guide
/** The guide as a fine polyline with its length at each point: rounded through its points (centripetal), or as drawn. */
function guideLine(path, smooth) {
  let pts = path;
  if (smooth && path.length > 2) {
    const n = path.length, P = [sub(mul(path[0], 2), path[1]), ...path, sub(mul(path[n - 1], 2), path[n - 2])];
    pts = [path[0]];
    for (let i = 1; i < n; i++) {
      const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
      const t1 = Math.sqrt(len(sub(p1, p0))) || 1, t2 = t1 + (Math.sqrt(len(sub(p2, p1))) || 1), t3 = t2 + (Math.sqrt(len(sub(p3, p2))) || 1);
      const lerp = (a, b, ta, tb, t) => add(mul(a, (tb - t) / (tb - ta)), mul(b, (t - ta) / (tb - ta)));
      for (let s = 1; s <= GUIDE_STEPS * 2; s++) {
        const t = t1 + (t2 - t1) * s / (GUIDE_STEPS * 2);
        const a1 = lerp(p0, p1, 0, t1, t), a2 = lerp(p1, p2, t1, t2, t), a3 = lerp(p2, p3, t2, t3, t);
        const b1 = lerp(a1, a2, 0, t2, t), b2 = lerp(a2, a3, t1, t3, t);
        pts.push(s === GUIDE_STEPS * 2 ? p2 : lerp(b1, b2, t1, t2, t));
      }
    }
  }
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + len(sub(pts[i], pts[i - 1])));
  if (!(smooth && path.length > 2)) return { pts, acc, total: acc[pts.length - 1] };
  // a rounded guide has one direction at each of its fine points (the ends carried on from the last two pieces), and turns
  // evenly between them: the sections must not turn in jumps, or two close rings would fold over each other
  const dir = (i) => unit(sub(pts[i + 1], pts[i])), n = pts.length - 1;
  const T = pts.map((_, i) => unit(i === 0 ? sub(mul(dir(0), 1.5), mul(dir(1), 0.5)) : i === n ? sub(mul(dir(n - 1), 1.5), mul(dir(n - 2), 0.5)) : add(dir(i - 1), dir(i))));
  return { pts, acc, total: acc[n], T };
}
/** The point and the runs before and after it at length s; `corner` when the guide has a point of its own there. */
function guideAt(g, s) {
  const eps = 1e-6 * g.total, dir = (i) => unit(sub(g.pts[i + 1], g.pts[i])), last = g.pts.length - 2;
  let i = 0;
  while (i < last && g.acc[i + 1] < s - eps) i++;
  const k = Math.min(1, Math.max(0, (s - g.acc[i]) / (g.acc[i + 1] - g.acc[i])));
  const p = add(g.pts[i], mul(sub(g.pts[i + 1], g.pts[i]), k));
  if (g.T) { const d = unit(add(mul(g.T[i], 1 - k), mul(g.T[i + 1], k))); return { p, a: d, b: d }; }
  if (i < last && Math.abs(s - g.acc[i + 1]) <= eps) return { p, a: dir(i), b: dir(i + 1) };
  return { p, a: dir(i), b: dir(i) };
}
/** The first frame: upright guide → u = x, v = y; level guide → v = up, u to the right looking along it. */
function firstFrame(t) {
  if (Math.abs(t[2]) >= 0.7) return turn({ right: [1, 0, 0], up: [0, 1, 0] }, [0, 0, t[2] < 0 ? -1 : 1], t);
  const up = unit(sub([0, 0, 1], mul(t, t[2])));
  return { up, right: cross(t, up) };
}
/** A frame turned by the smallest rotation that takes direction a to direction b. */
function turn(f, a, b) {
  const axis = cross(a, b), s = len(axis), c = dot(a, b);
  if (s < 1e-12) return f;
  const k = mul(axis, 1 / s);
  const rot = (v) => add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
  return { right: rot(f.right), up: rot(f.up) };
}

// ======================================================================================================== the sweep of sections
/** The outline at fraction t of the guide: straight between two sections, or (smooth, three or more) a rounded run through all. */
function blend(at, outlines, t, smooth) {
  const n = at.length;
  let i = 0;
  while (i < n - 2 && at[i + 1] < t) i++;
  const h = at[i + 1] - at[i], k = (t - at[i]) / h;
  const A = outlines[i], B = outlines[i + 1];
  if (!smooth || n < 3) return A.map((p, j) => [p[0] + (B[j][0] - p[0]) * k, p[1] + (B[j][1] - p[1]) * k]);
  const k2 = k * k, k3 = k2 * k, h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k, h01 = -2 * k3 + 3 * k2, h11 = k3 - k2;
  const slope = (m, j, c) => {
    const lo = Math.max(0, m - 1), hi = Math.min(n - 1, m + 1);
    return (outlines[hi][j][c] - outlines[lo][j][c]) / (at[hi] - at[lo]);
  };
  return A.map((p, j) => [0, 1].map((c) => h00 * p[c] + h10 * h * slope(i, j, c) + h01 * B[j][c] + h11 * h * slope(i + 1, j, c)));
}

export function loftMesh({ sections, path, smooth = true, name = '', aligned = false }) {
  if (!Array.isArray(sections) || sections.length < MIN_SECTIONS || sections.length > MAX_SECTIONS) return fail('fam.err.loft.count', { name });
  if (!Array.isArray(path) || path.length < MIN_PATH || path.length > MAX_PATH) return fail('fam.err.loft.path', { name });
  const at = sections.map((s) => s.at);
  if (at.some((a, i) => !(a >= -1e-9 && a <= 1 + 1e-9) || (i && !(a - at[i - 1] > 1e-4)))) return fail('fam.err.loft.order', { name });
  if (path.some((p, i) => i && len(sub(p, path[i - 1])) < 0.01)) return fail('fam.err.flat', { name });
  const m = matched(sections, name, aligned);
  if (!m.ok) return m;
  const g = guideLine(path, smooth);
  // where a ring is made: every section, every point of the guide between the first and last section, and the blend's own steps
  const s0 = at[0] * g.total, s1 = at[at.length - 1] * g.total;
  const stops = [...at.map((a) => a * g.total), ...g.acc.filter((s) => s > s0 && s < s1)];
  if (smooth && sections.length > 2) for (let i = 0; i + 1 < at.length; i++) for (let k = 1; k < BLEND_STEPS; k++) stops.push((at[i] + (at[i + 1] - at[i]) * k / BLEND_STEPS) * g.total);
  stops.sort((a, b) => a - b);
  const near = Math.max(1e-4, g.total * 1e-5), list = [];
  for (const s of stops) if (!list.length || s - list[list.length - 1] > near) list.push(s);
  list[list.length - 1] = s1;
  // the frames: carried from the guide's start to the first ring, then ring to ring
  let t = guideAt(g, 0).b, frame = firstFrame(t);
  const carry = (to) => { frame = turn(frame, t, to); t = to; };
  for (let i = 1; i < g.pts.length - 1 && g.acc[i] < s0 - near; i++) carry(g.T ? g.T[i] : unit(sub(g.pts[i + 1], g.pts[i])));
  const M = m.outlines[0].length, points = [], centres = [];
  for (let r = 0; r < list.length; r++) {
    const here = guideAt(g, list[r]);
    const a = r ? here.a : here.b, b = r === list.length - 1 ? here.a : here.b;
    const bend = dot(a, b);
    if (bend < -0.85) return fail('fam.err.loft.bend', { name });
    const mid = unit(add(a, b));
    carry(mid);
    const uv = blend(at, m.outlines, list[r] / g.total, smooth);
    if (!(area2(uv) > 0.5)) return fail('fam.err.loft.cross', { name, n: 0 });
    // at a corner of straight runs the ring lies in the mitre plane: stretched across the bend so each run keeps its section
    const across = sub(b, a), stretch = len(across) > 1e-9 ? 1 / Math.sqrt((1 + bend) / 2) - 1 : 0, n1 = unit(across);
    for (const [u, v] of uv) {
      let o = add(mul(frame.right, u), mul(frame.up, v));
      if (stretch) o = add(o, mul(n1, dot(o, n1) * stretch));
      points.push(add(here.p, o));
    }
    centres.push(here.p);
    // no point of a ring may fall behind its own place on the ring before: the guide bends tighter than the section is wide
    if (r) {
      const run = unit(sub(centres[r], centres[r - 1]));
      for (let j = 0; j < M; j++) if (dot(sub(points[r * M + j], points[(r - 1) * M + j]), run) < -1e-6) return fail('fam.err.loft.bend', { name });
    }
  }
  const faces = [], tris = [], last = (list.length - 1) * M;
  for (let r = 0; r + 1 < list.length; r++) for (let j = 0; j < M; j++) {
    const k = (j + 1) % M, q = [r * M + j, r * M + k, (r + 1) * M + k, (r + 1) * M + j];
    const [A, B, C, D] = q.map((i) => points[i]), nrm = unit(cross(sub(B, A), sub(C, A)));
    tris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
    if (Math.abs(dot(sub(D, A), nrm)) < 1e-6) faces.push(q); else faces.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
  }
  const first = Array.from({ length: M }, (_, j) => j), end = first.map((j) => last + j);
  const cap0 = earClip(blend(at, m.outlines, at[0], smooth)), cap1 = earClip(blend(at, m.outlines, at[at.length - 1], smooth));
  faces.push(first.slice().reverse()); for (const c of cap0) tris.push([c[0], c[2], c[1]]);
  faces.push(end.slice()); for (const c of cap1) tris.push([last + c[0], last + c[1], last + c[2]]);
  const mesh = { points, faces, tris };
  if (meshVolume(mesh) < 0) { mesh.tris = tris.map((x) => [x[0], x[2], x[1]]); mesh.faces = faces.map((f) => f.slice().reverse()); }
  if (!(meshVolume(mesh) > 1)) return fail('fam.err.flat', { name });
  return { ok: true, mesh, ends: [first, end] };
}

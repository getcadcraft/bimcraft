/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweeps.js — MW.374: the maths of a profile swept along a path (profiles.js is the profile). No DOM, no IFC: Node runs it
 * (tools/bimcraft-test/sweeps-test.mjs). Plan millimetres, z up.
 *
 * A face segment is one stretch of wall face with the side the trim stands on being its LEFT: { a, b, t, wall, from, dir, z0 } where
 * `from` is where `a` lies along the wall's own line and `dir` is +1 or -1 (the segment runs with or against the wall), so a gap
 * measured along the wall maps onto it. A path is a run: { pts: [[x, y, z]…], closed }.
 *
 *   wallFace(wall, side) → [segment…]              side 'L' | 'R' of the wall's own a→b; a curved wall gives one per 10° of arc
 *   chainSegments(segs) → [{ pts, closed }]        stretches that meet become one run, joined where their lines cross (mitre)
 *   loopRun(poly, z) → { pts, closed: true }       a room's inside outline (anticlockwise) as a run
 *   gapsFor(walls, openings, { z0, z1, side, kinds }) → [[P, Q]…]   plan point pairs: where doors and windows reach into [z0, z1]
 *   cutRun(run, gaps, minPiece) → [{ pts, closed }]   the run without its gaps (a closed run opens at the first gap)
 *   sweepMesh(profile, pieces, { up, out, flip }) → { points, tris, length, volume, boxes } closed, outward triangles
 *   runLength(pieces) → mm   planOutlines(profile, pieces, opts) → [[x, y]…] plan outlines of the swept width
 */
import { flattenLoop, loopArea, triangulate } from './profiles.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l] : [1, 0]; };
const left = (d) => [-d[1], d[0]];

/** The wall's face line on one side, with where it lies along the wall. */
export function wallFace(wall, side = 'L') {
  const sg = side === 'R' ? -1 : 1;
  const mk = (a, b, from, dir0) => {
    const d = unit(sub(b, a)), n = left(d), o = [n[0] * wall.t / 2 * sg, n[1] * wall.t / 2 * sg];
    const p = [a[0] + o[0], a[1] + o[1]], q = [b[0] + o[0], b[1] + o[1]];
    // the trim's out direction is the face's outward normal: sg * left of the wall; the segment runs so that is on ITS left
    return sg > 0 ? { a: p, b: q, t: wall.t, wall: wall.guid, from, dir: 1, z0: wall.baseOffset || 0, top: (wall.baseOffset || 0) + (wall.height || 0) }
      : { a: q, b: p, t: wall.t, wall: wall.guid, from: from + dir0, dir: -1, z0: wall.baseOffset || 0, top: (wall.baseOffset || 0) + (wall.height || 0) };
  };
  if (!wall.bulge) return [mk(wall.a, wall.b, 0, len(sub(wall.b, wall.a)))];
  // a curved wall: chords every 10° of its arc (no door gaps on these: `wall` is left out so gapsFor skips them)
  const theta = 4 * Math.atan(wall.bulge), c = len(sub(wall.b, wall.a)), R = c / (2 * Math.sin(Math.abs(theta) / 2));
  const d = unit(sub(wall.b, wall.a)), n = left(d), h = R * Math.cos(theta / 2), sgb = wall.bulge > 0 ? 1 : -1;
  const o = [(wall.a[0] + wall.b[0]) / 2 + n[0] * h * sgb, (wall.a[1] + wall.b[1]) / 2 + n[1] * h * sgb];
  const k = Math.max(2, Math.ceil(Math.abs(theta) * 180 / Math.PI / 10)), a0 = Math.atan2(wall.a[1] - o[1], wall.a[0] - o[0]);
  const pts = [];
  for (let i = 0; i <= k; i++) { const ang = a0 + theta * (i / k); pts.push([o[0] + R * Math.cos(ang), o[1] + R * Math.sin(ang)]); }
  const out = [];
  for (let i = 0; i < k; i++) { const s = mk(pts[i], pts[i + 1], 0, 0); delete s.wall; out.push(s); }
  return sg > 0 ? out : out.reverse();
}

function lineCross(p, d, q, e) {   // p + d s = q + e t → the point, or null when parallel
  const k = cross(d, e);
  if (Math.abs(k) < 1e-9) return null;
  const s = cross(sub(q, p), e) / k;
  return [p[0] + d[0] * s, p[1] + d[1] * s];
}

/** Stretches whose end meets another's start (within a wall's thickness) become one run, mitred where the two face lines cross. */
export function chainSegments(segs, tolMul = 1.05) {
  const n = segs.length, used = new Array(n).fill(false), next = new Array(n).fill(-1), prev = new Array(n).fill(-1);
  const near = (i, j) => len(sub(segs[i].b, segs[j].a)) <= Math.max(segs[i].t, segs[j].t) * tolMul + 1;
  for (let i = 0; i < n; i++) {
    let best = -1, bd = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i || prev[j] >= 0 || !near(i, j)) continue;
      const d = len(sub(segs[i].b, segs[j].a));
      if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0 && !(next[best] === i && false)) { next[i] = best; prev[best] = i; }
  }
  const runs = [];
  const joinPt = (i, j) => {
    const A = segs[i], B = segs[j], da = unit(sub(A.b, A.a)), db = unit(sub(B.b, B.a));
    const x = lineCross(A.a, da, B.a, db);
    const reach = Math.max(A.t, B.t) * 6;
    if (x && len(sub(x, A.b)) <= reach && len(sub(x, B.a)) <= reach) return x;
    return [(A.b[0] + B.a[0]) / 2, (A.b[1] + B.a[1]) / 2];
  };
  const walk = (start) => {
    const idx = [];
    let i = start;
    while (i >= 0 && !used[i]) { used[i] = true; idx.push(i); i = next[i]; }
    const closed = i === start && idx.length > 1;
    const pts = [];
    idx.forEach((s, k) => {
      const A = segs[s];
      if (k === 0) pts.push(closed ? joinPt(idx[idx.length - 1], s) : A.a.slice());
      pts.push(k + 1 < idx.length ? joinPt(s, idx[k + 1]) : closed ? null : A.b.slice());
    });
    const clean = pts.filter(Boolean);
    if (closed) { /* last join equals the first point */ }
    runs.push({ pts: clean.map((p) => [p[0], p[1], segs[idx[0]].z0]), closed, segs: idx.slice() });
  };
  for (let i = 0; i < n; i++) if (!used[i] && prev[i] < 0) walk(i);
  for (let i = 0; i < n; i++) if (!used[i]) walk(i);   // loops: no start
  return runs;
}

/** The inside outline of a room as a closed run, anticlockwise so the room is on the left. */
export function loopRun(poly, z = 0) {
  const p = poly.map((q) => [q[0], q[1]]);
  if (loopArea(p) < 0) p.reverse();
  return { pts: p.map((q) => [q[0], q[1], z]), closed: true };
}

/**
 * Where the openings of the host walls reach into the height band [z0, z1] of the trim (mm above the level): the two plan points of the
 * opening's width on the face the trim stands on. `faceOf(wallGuid)` → 'L' | 'R' the side used; walls: readWalls, openings: readOpenings.
 */
export function gapsFor(walls, openings, { z0, z1, faceOf, kinds = ['door', 'window'], hosts = null }) {
  const out = [];
  for (const o of openings || []) {
    if (!kinds.includes(o.kind) || (hosts && !hosts.has(o.wallGuid))) continue;
    const w = walls.find((x) => x.guid === o.wallGuid);
    if (!w || w.bulge) continue;
    if (!(o.sill < z1 && o.sill + o.height > z0)) continue;
    const side = faceOf(o.wallGuid);
    if (!side) continue;
    const e = unit(sub(w.b, w.a)), n = left(e), sg = side === 'R' ? -1 : 1;
    const at = (s) => [w.a[0] + e[0] * s + n[0] * sg * w.t / 2, w.a[1] + e[1] * s + n[1] * sg * w.t / 2];
    out.push([at(o.offset), at(o.offset + o.width)]);
  }
  return out;
}

// ---- runs by arclength
const segLens = (pts, closed) => { const L = []; const n = closed ? pts.length : pts.length - 1; for (let i = 0; i < n; i++) L.push(Math.hypot(pts[(i + 1) % pts.length][0] - pts[i][0], pts[(i + 1) % pts.length][1] - pts[i][1], (pts[(i + 1) % pts.length][2] || 0) - (pts[i][2] || 0))); return L; };
export function runLength(pieces) { return pieces.reduce((s, p) => s + segLens(p.pts, p.closed).reduce((a, b) => a + b, 0), 0); }
/** Arclength (from the first point) of the point on the run nearest to q, and how far q is from it. */
function project(run, q) {
  const n = run.closed ? run.pts.length : run.pts.length - 1;
  let acc = 0, best = { s: 0, d: Infinity };
  for (let i = 0; i < n; i++) {
    const a = run.pts[i], b = run.pts[(i + 1) % run.pts.length], ab = [b[0] - a[0], b[1] - a[1]], l2 = dot(ab, ab), L = Math.hypot(ab[0], ab[1], (b[2] || 0) - (a[2] || 0));
    const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2)) : 0;
    const d = len(sub(q, [a[0] + ab[0] * t, a[1] + ab[1] * t]));
    if (d < best.d) best = { s: acc + L * t, d };
    acc += L;
  }
  return best;
}
function pointAt(run, s) {
  const L = segLens(run.pts, run.closed);
  let acc = 0;
  for (let i = 0; i < L.length; i++) {
    if (s <= acc + L[i] + 1e-9 || i === L.length - 1) {
      const a = run.pts[i], b = run.pts[(i + 1) % run.pts.length], t = L[i] > 0 ? Math.max(0, Math.min(1, (s - acc) / L[i])) : 0;
      return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t], i };
    }
    acc += L[i];
  }
  return { p: run.pts[0].slice(), i: 0 };
}
/** The run between arclengths s0 < s1 as an open polyline. */
function slice(run, s0, s1) {
  const L = segLens(run.pts, run.closed);
  const out = [pointAt(run, s0).p];
  let acc = 0;
  for (let i = 0; i < L.length; i++) {
    acc += L[i];
    if (acc > s0 + 1e-6 && acc < s1 - 1e-6) out.push(run.pts[(i + 1) % run.pts.length].slice());
  }
  out.push(pointAt(run, s1).p);
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-6);
}

/** The run with its gaps taken out. gaps: [[P, Q]…] plan points; a gap not within `reach` of the run is not on it. */
export function cutRun(run, gaps, { minPiece = 20, reach = 40 } = {}) {
  const total = segLens(run.pts, run.closed).reduce((a, b) => a + b, 0);
  const iv = [];
  for (const [P, Q] of gaps || []) {
    const a = project(run, P), b = project(run, Q);
    if (a.d > reach || b.d > reach) continue;
    let s0 = Math.min(a.s, b.s), s1 = Math.max(a.s, b.s);
    if (run.closed && s1 - s0 > total / 2) { const t0 = s1; s1 = s0 + total; s0 = t0; }   // the short way round the loop
    if (s1 - s0 > 1) iv.push([s0, s1]);
  }
  if (!iv.length) return [run];
  iv.sort((x, y) => x[0] - y[0]);
  let list = [];
  for (const x of iv) { const l = list[list.length - 1]; if (l && x[0] <= l[1] + 1e-6) l[1] = Math.max(l[1], x[1]); else list.push(x.slice()); }
  let r = run;
  if (run.closed) {
    // open the loop at the end of the first gap: every gap then lies in 0..total (one that ran round the end is split in two)
    const g = list[0][1] % total, L = segLens(run.pts, true), pts = [pointAt(run, g).p];
    let acc = 0;
    const after = [], before = [];
    for (let i = 0; i < L.length; i++) { acc += L[i]; const v = run.pts[(i + 1) % run.pts.length].slice(); if (acc > g + 1e-6) after.push(v); else before.push(v); }
    const o = pts[0];
    r = { pts: [o, ...after, ...before].filter((v, i, arr) => i === 0 || Math.hypot(v[0] - arr[i - 1][0], v[1] - arr[i - 1][1]) > 1e-6).concat([o.slice()]), closed: false };
    const sh = list[0][1];
    list = list.map(([s0, s1]) => { let a = s0 - sh, b = s1 - sh; if (a < -1e-9) { a += total; b += total; } return [a, Math.min(b, total)]; }).sort((x, y) => x[0] - y[0]);
    if (list.length && list[0][0] < 1e-6) list = list.slice();
  }
  const L2 = segLens(r.pts, false).reduce((a, b) => a + b, 0), pieces = [];
  let cur = 0;
  for (const [s0, s1] of list) { if (s0 - cur >= minPiece) pieces.push({ pts: slice(r, cur, s0), closed: false }); cur = Math.max(cur, s1); }
  if (L2 - cur >= minPiece) pieces.push({ pts: slice(r, cur, L2), closed: false });
  return pieces;
}

// ---- the solid
/** Out directions (unit, plan) at each vertex of a piece, and the scale that keeps the profile's depth true across a mitre. */
function frames(piece) {
  const pts = piece.pts, n = pts.length, closed = piece.closed;
  const nor = [];
  const segN = (i) => left(unit(sub(pts[(i + 1) % n], pts[i])));
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) nor.push(segN(i));
  return pts.map((p, i) => {
    const n1 = i === 0 && !closed ? nor[0] : nor[(i - 1 + m) % m], n2 = i === n - 1 && !closed ? nor[m - 1] : nor[i % m];
    const k = 1 + dot(n1, n2);
    const f = k < 0.12 ? 1 / 0.12 : 1 / k;   // a very sharp turn is cut back rather than reaching out for ever
    return [(n1[0] + n2[0]) * f, (n1[1] + n2[1]) * f];
  });
}

/**
 * profile: a cleaned profile (profiles.js). pieces: [{ pts: [[x, y, z]…], closed }]. up / out: the offsets in mm; flip mirrors the
 * profile across the host face. → { points, tris, length, volume, boxes } (volume mm³, length mm along the path; tris wound outward).
 */
export function sweepMesh(profile, pieces, { up = 0, out = 0, flip = false } = {}) {
  const sg = flip ? -1 : 1, ins = profile.insert || [0, 0];
  // each ring as (u, v) across the path: the outline anticlockwise, holes clockwise, whatever the flip did
  const uv = profile.loops.map((l, i) => {
    let r = flattenLoop(l).map((q) => [sg * (q[0] - ins[0]) + out, q[1] - ins[1] + up]);
    const a = loopArea(r);
    if ((i === 0 && a < 0) || (i > 0 && a > 0)) r = r.reverse();
    return r;
  });
  const flat = uv.flat(), cap = triangulate(uv);
  const map = cap.points.map((q) => flat.findIndex((f) => Math.abs(f[0] - q[0]) < 1e-9 && Math.abs(f[1] - q[1]) < 1e-9));
  const per = flat.length, points = [], tris = [];
  let length = 0;
  for (const piece of pieces) {
    if (piece.pts.length < 2) continue;
    const F = frames(piece), n = piece.pts.length, last = piece.closed ? n : n - 1, base = points.length;
    piece.pts.forEach((p, i) => { for (const q of flat) points.push([p[0] + F[i][0] * q[0], p[1] + F[i][1] * q[0], (p[2] || 0) + q[1]]); });
    length += segLens(piece.pts, piece.closed).reduce((a, b) => a + b, 0);
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n;
      let off = 0;
      for (const r of uv) {
        for (let k = 0; k < r.length; k++) {
          const k2 = (k + 1) % r.length;
          const a = base + i * per + off + k, b = base + i * per + off + k2, c = base + j * per + off + k2, d = base + j * per + off + k;
          tris.push([a, b, c], [a, c, d]);
        }
        off += r.length;
      }
    }
    if (!piece.closed) {
      for (const t of cap.tris) {
        if (t.some((v) => map[v] < 0)) continue;
        tris.push([base + map[t[0]], base + map[t[2]], base + map[t[1]]]);
        tris.push([base + (n - 1) * per + map[t[0]], base + (n - 1) * per + map[t[1]], base + (n - 1) * per + map[t[2]]]);
      }
    }
  }
  // a closed mesh wound outward has a positive signed volume; turn it over if the whole thing came out the other way
  let vol = 0;
  for (const [a, b, c] of tris) { const A = points[a], B = points[b], C = points[c]; vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6; }
  if (vol < 0) { for (const t of tris) { const x = t[1]; t[1] = t[2]; t[2] = x; } vol = -vol; }
  return { points, tris, length, volume: vol, boxes: pieces.length };
}

/** The swept width's plan outline, one polygon per piece (the two outer edges of the profile along the path). */
export function planOutlines(profile, pieces, { up = 0, out = 0, flip = false } = {}) {
  void up;
  const rings = profile.loops.map((l) => flattenLoop(l)), ins = profile.insert || [0, 0], sg = flip ? -1 : 1;
  const us = rings.flat().map((q) => sg * (q[0] - ins[0]) + out), u0 = Math.min(...us), u1 = Math.max(...us);
  return pieces.filter((p) => p.pts.length > 1).map((piece) => {
    const F = frames(piece);
    const edge = (u) => piece.pts.map((p, i) => [p[0] + F[i][0] * u, p[1] + F[i][1] * u]);
    return piece.closed ? { outer: edge(u1), inner: edge(u0), closed: true } : { poly: [...edge(u0), ...edge(u1).reverse()], closed: false };
  });
}

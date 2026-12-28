/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: DOM-free engine; messages are keys the host words */
/**
 * bearings.js — which directions a straight run may take, and how a 90 degree turn is made. DOM-free, no imports.
 * The router (route.js) finds a path along X, Y and Z only; this is a step AFTER the search, on the finished centre line:
 *   runs  'grid' (default) | 'grid45'   each level corner is cut with a diagonal at 45 degrees in plan, as large as both legs
 *                                       allow and as the obstacles, zones and other pipes leave room for (smaller, or not at all)
 *   turns 'one90' (default) | 'two45'   each level 90 degree turn that is left becomes two 45 degree elbows with a short piece
 *                                       between them; where it does not fit, the single 90 stays and is listed in `unsplit`
 * With the defaults nothing is touched.
 *
 *   shaped({ runs, turns }) → bool
 *   shapeLine(points, cfg) → { points, cuts, unsplit: [[x, y, z]…] }
 *     cfg = { runs, turns, radius (bend radius, mm), straight (least straight between two elbows, mm), half: [x, y, z] (pipe half size
 *             + clearance, what obstacles grow by), self (pipe half size), gap (clearance), obstacles [{min,max}],
 *             others [{ a, b, r }] (other pipes' centre lines with half size), leads [start, end] (mm a port leg keeps),
 *             holds [{ p, before, after }] (a tee on the line: the room it keeps towards the start and towards the end),
 *             zoneCost(p) → number (what running at p costs; a diagonal never costs more than the legs it replaces) }
 */
export const shaped = (o) => !!o && (o.runs === 'grid45' || o.turns === 'two45');

const T45 = Math.tan(Math.PI / 8);
const EPS = 1e-6;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const L = len(a) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };

/** Does the segment a–b pass through the inside of the box? (exact, along its real line) */
export function segHitsBox(a, b, box) {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k], lo = box.min[k] + EPS, hi = box.max[k] - EPS;
    if (Math.abs(d) < EPS) { if (a[k] < lo || a[k] > hi) return false; continue; }
    let u = (lo - a[k]) / d, v = (hi - a[k]) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return false;
  }
  return true;
}
/** The shortest distance between the segments p1–q1 and p2–q2. */
export function segDistance(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  let s = 0, t = 0;
  if (a <= EPS && e <= EPS) return len(r);
  if (a <= EPS) t = clamp(f / e);
  else {
    const c = dot(d1, r);
    if (e <= EPS) s = clamp(-c / a);
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > EPS ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  return len(sub(add(p1, d1, s), add(p2, d2, t)));
}
/** A leg that runs along more than one axis. */
export const isDiagonal = (a, b) => [0, 1, 2].filter((k) => Math.abs(b[k] - a[k]) > 0.01).length > 1;
/** The boxes of one leg as obstacles, grown by `half` (number or [x,y,z]): one for a leg along an axis, a row of small ones along a diagonal. */
export function boxesOfLeg(a, b, half, step = 500) {
  const h = Array.isArray(half) ? half : [half, half, half];
  const n = isDiagonal(a, b) ? Math.max(1, Math.ceil(len(sub(b, a)) / step)) : 1;
  const out = [];
  for (let i = 0; i < n; i++) {
    // the leg's own ends are used as they are (no rounding: a box face is a grid line of the next route)
    const p = i ? a.map((v, k) => v + (b[k] - v) * i / n) : a, q = i + 1 < n ? a.map((v, k) => v + (b[k] - v) * (i + 1) / n) : b;
    out.push({ min: [0, 1, 2].map((k) => Math.min(p[k], q[k]) - h[k]), max: [0, 1, 2].map((k) => Math.max(p[k], q[k]) + h[k]) });
  }
  return out;
}

const level = (a, b) => Math.abs(b[2] - a[2]) < 0.01;
/** The unit direction of a level leg along X or Y; null for any other. */
const axisDir = (a, b) => {
  if (!level(a, b) || isDiagonal(a, b)) return null;
  const u = unit(sub(b, a));
  return u.map((v) => Math.round(v));
};
/** How much of a leg the elbow at vertex i takes (0 at the path's ends and where it runs straight on). */
function takeoff(pts, i, R) {
  if (i <= 0 || i >= pts.length - 1) return 0;
  const c = Math.max(-1, Math.min(1, dot(unit(sub(pts[i], pts[i - 1])), unit(sub(pts[i + 1], pts[i])))));
  return R * Math.tan(Math.acos(c) / 2);
}

/** Is vertex i a level 90 degree turn? → { u, v } */
function corner(pts, i) {
  if (i <= 0 || i >= pts.length - 1) return null;
  const u = axisDir(pts[i - 1], pts[i]), v = axisDir(pts[i], pts[i + 1]);
  return u && v && Math.abs(dot(u, v)) < 0.5 ? { u, v } : null;
}

/** May the diagonal P–Q replace the corner at vertex i? */
function clear(pts, i, P, Q, cfg) {
  for (const o of cfg.obstacles || []) {
    const g = { min: o.min.map((v, k) => v - cfg.half[k]), max: o.max.map((v, k) => v + cfg.half[k]) };
    // a box the corner itself already ran through (the equipment a port sits in) is not made worse by the cut
    if (segHitsBox(P, Q, g) && !(segHitsBox(P, pts[i], g) || segHitsBox(pts[i], Q, g))) return false;
  }
  for (const s of cfg.others || []) if (segDistance(P, Q, s.a, s.b) < cfg.self + s.r + cfg.gap - 1) return false;
  for (let k = 1; k < pts.length; k++) {   // legs of this same pipe, but for the two cut and their neighbors
    if (k >= i - 1 && k <= i + 2) continue;
    if (segDistance(P, Q, pts[k - 1], pts[k]) < 2 * cfg.self + cfg.gap - 1) return false;
  }
  if (cfg.zoneCost) {
    const along = (a, b) => { let m = 1; for (let j = 0; j <= 16; j++) m = Math.max(m, cfg.zoneCost(a.map((v, k) => v + (b[k] - v) * j / 16))); return m; };
    if (along(P, Q) > Math.max(along(P, pts[i]), along(pts[i], Q))) return false;
  }
  return true;
}

/** The most the corner at i may take from its leg on one side (dir −1: the leg before it, +1: the leg after), and whether taking it all removes the leg. */
function available(pts, i, side, cfg) {
  const j = i + side;                              // the far vertex of the leg
  const B = pts[i], F = pts[j], L = len(sub(F, B)), t = cfg.radius * T45;
  const atEnd = j === 0 || j === pts.length - 1;
  const { u, v } = corner(pts, i);
  let reserve, absorb = false;
  if (atEnd) reserve = Math.max(cfg.leads?.[j === 0 ? 0 : 1] ?? 0, t + cfg.straight);
  else reserve = takeoff(pts, j, cfg.radius) + cfg.straight;
  let held = false;
  // a tee on this leg keeps its room
  for (const h of cfg.holds || []) {
    if (segDistance(h.p, h.p, B, F) > 0.5) continue;
    held = true;
    const d = len(sub(h.p, B));
    // towards the path's start of the tee: `before`; towards its end: `after`. Leg before the corner → the corner is after the tee.
    reserve = Math.max(reserve, L - d + (side < 0 ? h.after : h.before) + t);
  }
  if (!atEnd && corner(pts, j)) {
    const far = corner(pts, j), farDir = side > 0 ? far.v : far.u, same = side > 0 ? u : v;
    if (dot(farDir, same) > 0.5 && !held) absorb = true;          // a jog: the whole short leg may go into one diagonal
    else reserve = Math.max(reserve, L / 2);                     // two corners share the leg
  }
  return { max: Math.max(0, L - reserve), whole: absorb ? L : 0 };
}

export function shapeLine(points, cfg) {
  let pts = points.map((p) => p.slice());
  const unsplit = [];
  let cuts = 0;
  const t = cfg.radius * T45;
  const down = (v) => Math.floor(v * 10 + 1e-6) / 10;
  if (cfg.runs === 'grid45') {
    const dmin = (2 * t + cfg.straight) / Math.SQRT2;
    for (let i = 1; i < pts.length - 1; i++) {
      const c = corner(pts, i);
      if (!c) continue;
      const B = pts[i], A = available(pts, i, -1, cfg), C = available(pts, i, 1, cfg);
      const cutAt = (d) => [add(B, c.u, -d), add(B, c.v, d)];
      const ok = (d) => clear(pts, i, ...cutAt(d), cfg);
      // the largest cut that leaves both legs their fittings; where one leg can go whole (a jog), that is tried first
      const tries = [];
      for (const w of [A.whole, C.whole]) {
        if (w && w >= dmin && w <= Math.max(A.max, A.whole) + EPS && w <= Math.max(C.max, C.whole) + EPS) tries.push(w);
      }
      tries.sort((x, y) => y - x);
      const dmax = Math.min(A.max, C.max);
      let d = tries.find((w) => w > dmax && ok(w)) ?? 0;
      if (!d && dmax >= dmin) {
        if (ok(dmax)) d = down(dmax);
        else if (ok(dmin)) { let lo = dmin, hi = dmax; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } d = down(lo); if (d < dmin) d = dmin; }
      }
      if (!d) continue;
      const [P, Q] = cutAt(d);
      const goneA = len(sub(P, pts[i - 1])) < 0.05, goneC = len(sub(Q, pts[i + 1])) < 0.05;
      pts.splice(i, 1, ...(goneA ? [] : [P]), ...(goneC ? [] : [Q]));
      cuts++;
      if (!goneA) i++;
    }
  }
  if (cfg.turns === 'two45') {
    const d = Math.ceil((2 * t + cfg.straight) / Math.SQRT2 * 10) / 10;
    for (let i = 1; i < pts.length - 1; i++) {
      const c = corner(pts, i);
      if (!c) continue;
      const B = pts[i], A = available(pts, i, -1, cfg), C = available(pts, i, 1, cfg);
      const P = add(B, c.u, -d), Q = add(B, c.v, d);
      // a leg shared with another corner may be split between the two down to what each needs
      const room = (side, a) => { const j = i + side; const L = len(sub(pts[j], B)); return a.max >= d - EPS || (corner(pts, j) && !(cfg.holds || []).some((h) => segDistance(h.p, h.p, B, pts[j]) <= 0.5) && L >= d + cfg.radius + cfg.straight); };
      if (!room(-1, A) || !room(1, C) || !clear(pts, i, P, Q, cfg)) { unsplit.push(B.slice()); continue; }
      pts.splice(i, 1, P, Q);
      cuts++;
      i++;
    }
  }
  return { points: pts, cuts, unsplit };
}

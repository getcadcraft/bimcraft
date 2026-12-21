/* SPDX-License-Identifier: Apache-2.0 */
/**
 * projecting-window.js — a window that stands out from its wall (0.14 MW.153): a box, a bay with angled sides or a bow, with a
 * seat board at the sill and a head board over it. Pure, no DOM, no imports, model millimetres.
 *
 *   PROJECT_PSET, PROJECT_KINDS, PROJECT_DEFAULTS(imperial?)
 *   cleanProject(p, win)   → the settings, each figure checked, or null (kind none / unknown, or a refusal)
 *   refusal(p, win)        → null, or { why, ...figures }: why = 'kind' | 'out' | 'front' | 'bow' | 'angle' | 'panes' | 'frame' | 'side'
 *   fitProject(p, win)     → { project, cut }: the settings made to fit `win` (a resized window): project null when no size of that kind fits
 *   footprint(p, win)      → [[along, out]…] the outer plan line from one jamb to the other, `out` measured from the wall's outer face
 *   facets(p, win)         → one per side: { a, b, length, normal }  (a, b in footprint axes; normal points away from the wall)
 *   projectSolids(p, win, wall) → [{ part, tag: 'frame'|'glass'|'board', pts: [[along, across]…], z0, z1 }]  in the window's own axes
 *                           (along from the opening's start, across from the middle of the wall, + = its left; z up from the sill)
 *   projectPlan(p, win, wall)   → { outline: [[[along, across], [along, across]]…], legs, glass: […], seat: […] }  line segments
 *   glassArea(p, win)      → mm²: over the sides, (length − 2 × frame) × (height − 2 × frame)
 *
 * `win` = { width, height, face ('left' | 'right': the outside) }, `wall` = { t }. The opening in the wall keeps the window's width.
 * A CURVED wall (FX.1108): `wall` also carries faceShift(x) and innerShift(x), how far the wall's outer and inner face lie OUT of the
 * straight line square to the wall at the window's middle (+ = toward the outside, mm, x along the window; NaN when the curve is too
 * tight to say). The front of the box, bay or bow stays flat and `out` from the face at the middle; its jamb posts, seat and head
 * reach back to the true curved face, and a window whose front would clear the face by under the least `out` at an edge is refused ('curve').
 * A bow's corners lie on the circle through the two jambs and the point `out` in front of the middle of the window.
 */
export const PROJECT_PSET = 'CadCraft_ProjectingWindow';
export const PROJECT_KINDS = ['box', 'bay', 'bow'];
export const LIMITS = { out: [150, 1500], angle: [15, 75], panes: [3, 9], frame: [30, 150], front: 300, glass: 20, seat: [10, 200], seatIn: [0, 600], head: [10, 400], over: [0, 400], pane: [4, 60], sill: [10, 200], sillOut: [0, 150] };   // MW.1140: sill 0 = no board (else 10 to 200 thick)
export const STYLE_ID = /^pstyle-[A-Za-z0-9_$-]{1,60}$/;
const IN = 25.4, RAD = Math.PI / 180, EPS = 1e-6;

export function PROJECT_DEFAULTS(imperial = false) {
  return imperial
    ? { box: { out: 18 * IN }, bay: { out: 24 * IN, angle: 45 }, bow: { out: 20 * IN, panes: 5 }, seat: 1.5 * IN, seatIn: 0, head: 4 * IN, over: 2 * IN, frame: 2.5 * IN, glass: IN, sill: 0, sillOut: 1.25 * IN }
    : { box: { out: 450 }, bay: { out: 600, angle: 45 }, bow: { out: 500, panes: 5 }, seat: 40, seatIn: 0, head: 100, over: 50, frame: 60, glass: 24, sill: 0, sillOut: 30 };
}

/** The settings with every figure filled in (a figure out of its range falls back to the starting one); the kind's own are not range-checked. */
function filled(p, imperial = false) {
  if (!p || !PROJECT_KINDS.includes(p.kind)) return null;
  const d = PROJECT_DEFAULTS(imperial);
  const num = (v, [lo, hi], dflt) => (typeof v === 'number' && v >= lo - EPS && v <= hi + EPS ? v : dflt);
  const own = (k) => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? p[k] : d[p.kind][k]);
  const out = { kind: p.kind, out: own('out') };
  if (p.kind === 'bay') out.angle = own('angle');
  if (p.kind === 'bow') out.panes = own('panes');
  out.seat = num(p.seat, LIMITS.seat, d.seat);
  out.seatIn = num(p.seatIn, LIMITS.seatIn, d.seatIn);
  out.head = num(p.head, LIMITS.head, d.head);
  out.over = num(p.over, LIMITS.over, d.over);
  out.frame = typeof p.frame === 'number' && Number.isFinite(p.frame) ? p.frame : d.frame;
  out.glass = num(p.glass, LIMITS.pane, d.glass);
  out.sill = p.sill === 0 ? 0 : num(p.sill, LIMITS.sill, d.sill);   // MW.1140: the board outside under the frame (0 = none)
  out.sillOut = num(p.sillOut, LIMITS.sillOut, d.sillOut);
  if (typeof p.style === 'string' && STYLE_ID.test(p.style)) out.style = p.style;   // MW.1140: the id of the saved style the window follows
  return out;
}

/** The settings as a style keeps them: every figure, no style id (the window's own width and height are not part of them). */
export function keepFigures(p) { const f = filled(p); if (f) delete f.style; return f; }

/** The furthest this kind can stand out from a window this wide (mm); below LIMITS.out[0] the kind does not fit at all. */
export function maxOut(kind, win, angle = 45) {
  if (kind === 'bay') return Math.min(LIMITS.out[1], (win.width - LIMITS.front) / 2 * Math.tan(angle * RAD));
  if (kind === 'bow') return Math.min(LIMITS.out[1], win.width / 2);
  return LIMITS.out[1];
}

function ring(s, W) {
  if (s.kind === 'box') return [[0, 0], [0, s.out], [W, s.out], [W, 0]];
  if (s.kind === 'bay') { const d = s.angle === 90 ? 0 : s.out / Math.tan(s.angle * RAD); return [[0, 0], [d, s.out], [W - d, s.out], [W, 0]]; }
  const half = W / 2, R = (half * half + s.out * s.out) / (2 * s.out), cy = s.out - R, th = Math.atan2(half, R - s.out);
  const pts = [];
  for (let i = 0; i <= s.panes; i++) {
    const a = -th + 2 * th * i / s.panes;
    pts.push(i === 0 ? [0, 0] : i === s.panes ? [W, 0] : [half + R * Math.sin(a), cy + R * Math.cos(a)]);
  }
  return pts;
}
const sides = (pts) => pts.slice(0, -1).map((a, i) => {
  const b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  const u = [dx / length, dy / length];
  return { a, b, length, u, normal: [-u[1], u[0]] };   // the ring goes out from the start jamb, along, and back: its left is away from the wall
});
const shortest = (pts) => Math.min(...sides(pts).map((f) => f.length));

export function refusal(p, win, wall) {
  const s = filled(p);
  if (!s) return { why: 'kind' };
  const [lo, hi] = LIMITS.out;
  if (typeof p.sill === 'number' && p.sill !== 0 && !(p.sill >= LIMITS.sill[0] - EPS && p.sill <= LIMITS.sill[1] + EPS)) return { why: 'sill', min: LIMITS.sill[0], max: LIMITS.sill[1] };
  if (typeof p.sillOut === 'number' && !(p.sillOut >= LIMITS.sillOut[0] - EPS && p.sillOut <= LIMITS.sillOut[1] + EPS)) return { why: 'sillOut', min: LIMITS.sillOut[0], max: LIMITS.sillOut[1] };
  if (!(s.frame >= LIMITS.frame[0] - EPS && s.frame <= LIMITS.frame[1] + EPS)) return { why: 'frame', min: LIMITS.frame[0], max: LIMITS.frame[1] };
  if (s.kind === 'bay' && !(s.angle >= LIMITS.angle[0] && s.angle <= LIMITS.angle[1])) return { why: 'angle', min: LIMITS.angle[0], max: LIMITS.angle[1] };
  if (s.kind === 'bow' && !(Number.isInteger(s.panes) && s.panes >= LIMITS.panes[0] && s.panes <= LIMITS.panes[1])) return { why: 'panes', min: LIMITS.panes[0], max: LIMITS.panes[1] };
  const most = maxOut(s.kind, win, s.angle);
  if (s.kind !== 'box' && most < lo - EPS) return { why: s.kind === 'bay' ? 'front' : 'bow', max: 0 };
  if (!(s.out >= lo - EPS && s.out <= hi + EPS)) return { why: 'out', min: lo, max: Math.min(hi, most) };
  if (s.out > most + EPS) return { why: s.kind === 'bay' ? 'front' : 'bow', max: most };
  // every side needs room for a pane between its posts
  const need = 2 * s.frame + LIMITS.glass;
  if (shortest(ring(s, win.width)) < need - EPS || win.height < need) return { why: 'side', need };
  const sh = wall?.faceShift;
  if (sh) {   // FX.1108: a curved wall: the front must stand out from the face at the window's edges too
    const reach = 2 * s.over, W = win.width;
    let top = -Infinity, bad = false;
    for (let i = 0; i <= 24; i++) { const v = sh(-reach + (W + 2 * reach) * i / 24); if (!Number.isFinite(v)) bad = true; else top = Math.max(top, v); }
    if (bad || !Number.isFinite(wall.innerShift?.(0) ?? 0) || !Number.isFinite(wall.innerShift?.(W) ?? 0)) return { why: 'curve', max: 0 };
    if (s.out - top < LIMITS.out[0] - EPS) return { why: 'curve', max: Math.max(0, Math.floor(s.out - top)), need: LIMITS.out[0] };
  }
  return null;
}

export function cleanProject(p, win, wall) {
  return refusal(p, win, wall) ? null : filled(p);
}

export function fitProject(p, win, wall) {
  const s = filled(p);
  if (!s) return { project: null, cut: false };
  if (!refusal(s, win, wall)) return { project: s, cut: false };
  const q = { ...s };
  const most = maxOut(q.kind, win, q.angle);
  if (q.out > most) q.out = Math.floor(most + EPS);
  if (q.kind === 'bow') { while (q.panes > LIMITS.panes[0] && refusal(q, win, wall)?.why === 'side') q.panes--; }
  return refusal(q, win, wall) ? { project: null, cut: true } : { project: q, cut: true };
}

export function footprint(p, win) {
  const s = cleanProject(p, win);
  return s ? ring(s, win.width) : [];
}
export function facets(p, win) {
  return sides(footprint(p, win)).map(({ a, b, length, normal }) => ({ a, b, length, normal }));
}
export function glassArea(p, win) {
  const s = cleanProject(p, win);
  if (!s) return 0;
  return sides(ring(s, win.width)).reduce((sum, f) => sum + (f.length - 2 * s.frame) * (win.height - 2 * s.frame), 0);
}

// ---------------------------------------------------------------------------------------------------------------- shapes
/** Keep the part of a polygon where fn(point) ≥ 0 (a half plane), duplicates dropped. */
function clip(poly, fn) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = fn(a), fb = fn(b);
    if (fa >= -EPS) out.push(a);
    if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return tidy(out);
}
/** Drop repeated and straight-through points. */
function tidy(poly) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  let q = poly.filter((a, i) => !near(a, poly[(i + 1) % poly.length]));
  for (let i = 0; q.length > 3 && i < q.length; i++) {
    const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 0.01 * Math.max(1, Math.hypot(c[0] - a[0], c[1] - a[1]))) { q.splice(i, 1); i--; }
  }
  return q;
}
export const polyArea = (poly) => poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const at = (f, along, inward) => [f.a[0] + f.u[0] * along - f.normal[0] * inward, f.a[1] + f.u[1] * along - f.normal[1] * inward];
const lineMeet = (p, u, q, v) => { const d = u[0] * v[1] - u[1] * v[0]; if (Math.abs(d) < EPS) return null; const k = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / d; return [p[0] + u[0] * k, p[1] + u[1] * k]; };

/** The post shared by two sides where they meet: `frame` along each, closed on the inner lines. */
function cornerPost(f, g, fr) {
  const p1 = at(f, f.length - fr, fr), p2 = at(g, fr, fr), mid = lineMeet(p1, f.u, p2, g.u);
  const pts = [at(f, f.length - fr, 0), at(f, f.length, 0), at(g, fr, 0), p2];
  if (mid) pts.push(mid);
  pts.push(p1);
  return tidy(pts);
}
/** The footprint grown `by` outward: every side moved out, the ends closed on the wall's face (held to 2 × by past the jambs). */
function grown(pts, by, W) {
  if (!(by > 0)) return pts.slice();
  const fs = sides(pts), off = fs.map((f) => ({ p: [f.a[0] + f.normal[0] * by, f.a[1] + f.normal[1] * by], u: f.u }));
  const out = [lineMeet(off[0].p, off[0].u, [0, 0], [1, 0]) || off[0].p];
  for (let i = 0; i + 1 < off.length; i++) out.push(lineMeet(off[i].p, off[i].u, off[i + 1].p, off[i + 1].u) || off[i + 1].p);
  const last = off[off.length - 1];
  out.push(lineMeet(last.p, last.u, [0, 0], [1, 0]) || [last.p[0] + last.u[0] * fs[fs.length - 1].length, 0]);
  return clip(clip(out, (q) => q[0] + 2 * by), (q) => W + 2 * by - q[0]);
}

/** The footprint's sides each moved `by` (+ = outward) and joined, the two ends on the wall's face (y = 0), not clipped. */
function shifted(pts, by) {
  const fs = sides(pts), off = fs.map((f) => ({ p: [f.a[0] + f.normal[0] * by, f.a[1] + f.normal[1] * by], u: f.u }));
  const out = [lineMeet(off[0].p, off[0].u, [0, 0], [1, 0]) || off[0].p];
  for (let i = 0; i + 1 < off.length; i++) out.push(lineMeet(off[i].p, off[i].u, off[i + 1].p, off[i + 1].u) || off[i + 1].p);
  const last = off[off.length - 1];
  out.push(lineMeet(last.p, last.u, [0, 0], [1, 0]) || [last.p[0] + last.u[0] * fs[fs.length - 1].length, 0]);
  return out;
}
/** MW.1140: the sill board's outline: the real footprint moved out by `sillOut` and in by the frame, the two lines closed on the wall's face. */
function sillRing(s, W) {
  const pts = ring(s, W);
  return { outer: shifted(pts, s.sillOut), inner: shifted(pts, -s.frame) };
}

/** Footprint axes (along, out from the face) → the window's own (along, across from the wall's middle, + = its left). */
function toWall(win, wall) {
  const s = win.face === 'right' ? -1 : 1, face = wall.t / 2;
  return (q) => [q[0], s * (face + q[1])];
}

/** Samples of f over [x0, x1]: [[x, f(x)]…], n + 1 points. */
const sample = (f, x0, x1, n) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; });
const SAMPLES = 16;
/** Keep a polygon above the line through the samples (all lying at or above the straight line: a convex curve), chord by chord. */
function aboveCurve(poly, curve) {
  let q = poly;
  for (let i = 0; i + 1 < curve.length && q.length >= 3; i++) {
    const [x0, y0] = curve[i], [x1, y1] = curve[i + 1], m = (y1 - y0) / (x1 - x0);
    q = clip(q, (pt) => pt[1] - y0 - m * (pt[0] - x0));
  }
  return q;
}

export function projectSolids(p, win, wall) {
  const s = cleanProject(p, win, wall);
  if (!s) return [];
  const W = win.width, H = win.height, fr = s.frame, M = toWall(win, wall), pts = ring(s, W), fs = sides(pts), out = [];
  const add = (part, tag, poly, z0, z1) => {
    let q = poly.map(M);
    if (q.length < 3 || !(z1 - z0 > EPS) || Math.abs(polyArea(q)) < 1) return;
    if (polyArea(q) < 0) q = q.reverse();
    out.push({ part, tag, pts: q, z0, z1 });
  };
  const outside = (poly) => clip(poly, (q) => q[1]);   // nothing of the frame reaches back into the wall
  const strip = (f, x0, x1, y0, y1) => outside([at(f, x0, y0), at(f, x1, y0), at(f, x1, y1), at(f, x0, y1)]);
  // posts: one at each jamb, one shared where two sides meet
  add('post', 'frame', strip(fs[0], 0, fr, 0, fr), 0, H);
  for (let i = 0; i + 1 < fs.length; i++) add('post', 'frame', outside(cornerPost(fs[i], fs[i + 1], fr)), 0, H);
  const z = fs[fs.length - 1];
  add('post', 'frame', strip(z, z.length - fr, z.length, 0, fr), 0, H);
  for (const f of fs) {
    add('rail', 'frame', strip(f, fr, f.length - fr, 0, fr), 0, fr);
    add('rail', 'frame', strip(f, fr, f.length - fr, 0, fr), H - fr, H);
    const g = Math.min(s.glass, fr), y = (fr - g) / 2;
    add('pane', 'glass', strip(f, fr, f.length - fr, y, y + g), fr, H - fr);
  }
  // the seat: the footprint carried back across the wall's thickness and `seatIn` into the room, its top at the sill
  const fsh = wall.faceShift || null, ish = wall.innerShift || null;
  const back = ish ? sample(ish, 0, W, SAMPLES).reverse().map(([x, d]) => [x, -(wall.t + s.seatIn) + d]) : [[W, -(wall.t + s.seatIn)], [0, -(wall.t + s.seatIn)]];
  add('seat', 'board', [...pts, ...back], -s.seat, 0);
  if (s.sill > 0) {   // MW.1140: a board of its own outside, under the frame, its top at the sill, standing `sillOut` past the frame
    const r = sillRing(s, W);
    add('sill', 'board', [...r.outer, ...r.inner.slice().reverse()], -s.sill, 0);
  }
  const head = grown(pts, s.over, W);
  add('head', 'board', fsh && Math.max(...sample(fsh, -2 * s.over, W + 2 * s.over, SAMPLES).map((c) => c[1])) > 0.5 ? aboveCurve(head, sample(fsh, -2 * s.over, W + 2 * s.over, SAMPLES)) : head, H, H + s.head);
  if (fsh && Math.min(fsh(0), fsh(W), fsh(-2 * s.over), fsh(W + 2 * s.over)) < -0.5) {
    // FX.1108: the wall's face lies behind the straight line at the edges: the jamb posts and the head reach back to it
    const reachBack = (x0, x1) => [[x0, 0], [x1, 0], ...sample(fsh, x0, x1, 6).reverse()];
    add('jamb', 'frame', reachBack(0, fr), 0, H);
    add('jamb', 'frame', reachBack(W - fr, W), 0, H);
    const xs = head.filter((q) => Math.abs(q[1]) < 0.01).map((q) => q[0]);
    if (xs.length >= 2) add('head', 'board', reachBack(Math.min(...xs), Math.max(...xs)), H, H + s.head);
  }
  return out;
}

export function projectPlan(p, win, wall) {
  const s = cleanProject(p, win, wall);
  if (!s) return { outline: [], legs: [], glass: [], seat: [], sill: [] };
  const W = win.width, M = toWall(win, wall), pts = ring(s, W), fs = sides(pts);
  const seg = (a, b) => [M(a), M(b)];
  return {
    outline: fs.map((f) => seg(f.a, f.b)),
    legs: wall.faceShift && wall.faceShift(0) < -0.5 ? [seg([0, 0], [0, wall.faceShift(0)]), seg([W, 0], [W, wall.faceShift(W)])] : [],   // FX.1108: from each jamb back to the curved face
    sill: s.sill > 0 ? (() => { const o = sillRing(s, W).outer; return o.slice(0, -1).map((a, i) => seg(a, o[i + 1])); })() : [],
    glass: fs.map((f) => seg(at(f, s.frame, s.frame / 2), at(f, f.length - s.frame, s.frame / 2))),
    seat: s.seatIn > 0 ? (wall.innerShift
      ? (() => { const c = sample(wall.innerShift, 0, W, SAMPLES).map(([x, d]) => [x, -(wall.t + s.seatIn) + d]); return [seg([0, -wall.t + wall.innerShift(0)], c[0]), ...c.slice(1).map((q, i) => seg(c[i], q)), seg(c[c.length - 1], [W, -wall.t + wall.innerShift(W)])]; })()
      : [seg([0, -wall.t], [0, -(wall.t + s.seatIn)]), seg([0, -(wall.t + s.seatIn)], [W, -(wall.t + s.seatIn)]), seg([W, -(wall.t + s.seatIn)], [W, -wall.t])]) : [],
  };
}

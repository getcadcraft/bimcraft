/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hand-lines.js — hand-drawn line styles for a view's drawing (MW.69). No DOM, no dependency; bin/test-bimcraft.mjs --pens.
 * A ruled line becomes an uneven one: a slow sideways waver, a little overshoot at each end, for some hands a second pass.
 *   HANDS      the four hands as numbers: { rel, cap, over, second, wvar, shift }
 *                rel    waver size as a part of the line's length    cap  largest waver, in PAPER mm
 *                over   overshoot at the ends, paper mm              second  a second, lighter pass
 *                wvar   weight variation (0–1)                       shift  colour shift towards grey (0–1, Pencil)
 *   handPath(seg, hand, strength, opts) → [polyline…]   seg = [x0, y0, x1, y1] in model units
 *   handArc(cx, cy, r, a0, a1, hand, strength, opts) → [polyline…]   an arc (radians); a full turn comes back closed
 *   handPoly(pts, closed, hand, strength, opts) → [polyline…]   every edge by handPath
 *   opts { key: the view key, paper: paper mm per model unit (1/ratio, with plan mm: 1/50 at 1:50) }
 * The waver comes from a hash of the line's own rounded coordinates and the view key: the same line gives the same path on every
 * redraw, export and machine; a moved line gets another. Waver is sized in paper mm, so 1:50 and 1:200 look alike on the sheet.
 * Lines shorter than SHORT paper mm stay straight. Strength 0 gives the true line back. Nothing leaves the true line by more than
 * maxDev(hand, strength) paper mm sideways (and no more than `over` along it), so snaps and dimensions still sit where the model is.
 */
export const HANDS = {
  steady: { rel: 0.006, cap: 0.6, over: 1.5, second: false, wvar: 0, shift: 0 },
  loose: { rel: 0.02, cap: 1.8, over: 3, second: false, wvar: 0, shift: 0 },
  pencil: { rel: 0.01, cap: 0.9, over: 1.5, second: true, wvar: 0.3, shift: 0.35 },
  ink: { rel: 0.005, cap: 0.45, over: 0.8, second: false, wvar: 0.2, shift: 0 },
};
export const HAND_KEYS = ['steady', 'loose', 'pencil', 'ink'];
export const SHORT = 4;      // paper mm: a shorter line is left straight
const STEP = 2, KNOT = 18;   // paper mm: sample spacing, spacing of the waver's control points

/** FNV-1a of a string → 32 bits. */
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (t) => t * t * (3 - 2 * t);
const clampS = (s) => { const n = Number(s); return n > 0 ? Math.min(1, n) : 0; };
const q = (v) => Math.round(Number(v) * 10) / 10;   // the rounding that keys a line (so float noise does not change the hand)
/** The largest sideways distance from the true line, in paper mm, for this hand, strength and length. */
export function maxDev(hand, strength, lenPaper) {
  const H = HANDS[hand]; if (!H) return 0;
  return clampS(strength) * Math.min(H.cap, H.rel * lenPaper) * (H.second ? 2 : 1);
}
/** Smooth random offsets in [-amp, amp]: values at control points, smoothstep between; periodic when n control points wrap. */
function wave(r, n, closed) {
  const v = []; for (let i = 0; i < n; i++) v.push(r() * 2 - 1);
  if (closed) v.push(v[0]);
  return (t) => { const x = Math.min(Math.max(t, 0), 1) * (v.length - 1), i = Math.min(Math.floor(x), v.length - 2); return v[i] + (v[i + 1] - v[i]) * smooth(x - i); };
}
const polylineCount = (lenPaper) => Math.max(1, Math.round(lenPaper / KNOT));
const samples = (lenPaper) => Math.max(2, Math.ceil(lenPaper / STEP));

export function handPath(seg, hand, strength, opts = {}) {
  const [x0, y0, x1, y1] = seg, H = HANDS[hand], s = clampS(strength);
  if (!H || !s) return [[[x0, y0], [x1, y1]]];
  const paper = opts.paper > 0 ? opts.paper : 1, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), lp = len * paper;
  if (!(lp >= SHORT)) return [[[x0, y0], [x1, y1]]];
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const seed = hash(String(opts.key || '') + '|' + q(x0) + ',' + q(y0) + ',' + q(x1) + ',' + q(y1));
  const amp = s * Math.min(H.cap, H.rel * lp) / paper;           // model units
  const r = rng(seed), o0 = s * H.over * (0.4 + 0.6 * r()) / paper, o1 = s * H.over * (0.4 + 0.6 * r()) / paper;
  const pass = (r2) => {
    const w = wave(r2, polylineCount(lp) + 1, false), n = samples(lp), out = [];
    const a = -o0, b = len + o1;
    for (let i = 0; i <= n; i++) { const t = i / n, along = a + (b - a) * t, off = amp * w(t); out.push([x0 + ux * along + nx * off, y0 + uy * along + ny * off]); }
    return out;
  };
  const out = [pass(r)];
  if (H.second) { const r2 = rng(seed ^ 0x9e3779b9); const p = pass(r2); out.push(p.map(([x, y], i) => { const k = i / (p.length - 1); return [x, y]; })); }
  return out;
}

export function handArc(cx, cy, rad, a0, a1, hand, strength, opts = {}) {
  const H = HANDS[hand], s = clampS(strength), paper = opts.paper > 0 ? opts.paper : 1;
  const full = Math.abs(a1 - a0) >= Math.PI * 2 - 1e-9, span = full ? Math.PI * 2 : a1 - a0;
  const lp = Math.abs(span) * rad * paper;
  const n = Math.max(full ? 12 : 2, Math.ceil(lp / STEP));
  const trueArc = () => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + span * (i / n); o.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]); } if (full) o[n] = o[0]; return o; };
  if (!H || !s || !(lp >= SHORT)) return [trueArc()];
  const seed = hash(String(opts.key || '') + '|a' + q(cx) + ',' + q(cy) + ',' + q(rad) + ',' + q(a0) + ',' + q(a1));
  const amp = s * Math.min(H.cap, H.rel * lp) / paper;
  const over = full ? 0 : s * H.over / paper / rad;               // radians of overshoot at the open ends
  const pass = (r) => {
    const w = wave(r, polylineCount(lp) + 1, full), out = [], b0 = a0 - over, bs = span + (span >= 0 ? 2 * over : -2 * over);
    for (let i = 0; i <= n; i++) { const t = i / n, a = full ? a0 + span * t : b0 + bs * t, rr = rad + amp * w(t); out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
    if (full) out[n] = out[0];
    return out;
  };
  const out = [pass(rng(seed))];
  if (H.second) out.push(pass(rng(seed ^ 0x9e3779b9)));
  return out;
}

export function handPoly(pts, closed, hand, strength, opts = {}) {
  const out = [], n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; out.push(...handPath([a[0], a[1], b[0], b[1]], hand, strength, opts)); }
  return out;
}
/* The strokes of one hand-drawn thing as [{ pts, pass }] (pass 0 the main line, 1 the second): the screen, the sheets and the PDF all
 * draw from these, so paper and screen agree. H = { hand, strength, key, paper }. */
const passes = (list) => list.map((pts, pass) => ({ pts, pass }));
export function handStrokes(pts, closed, H) {
  const out = [], n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; out.push(...passes(handPath([a[0], a[1], b[0], b[1]], H.hand, H.strength, H))); }
  return out;
}
/** Flat segments [x1, y1, x2, y2, …]. */
export function handSegStrokes(a, H) {
  const out = [];
  for (let i = 0; i + 3 < a.length; i += 4) out.push(...passes(handPath([a[i], a[i + 1], a[i + 2], a[i + 3]], H.hand, H.strength, H)));
  return out;
}
export const handArcStrokes = (a, H) => passes(handArc(a.c[0], a.c[1], a.r, Math.min(a.a0, a.a1), Math.max(a.a0, a.a1), H.hand, H.strength, H));
/** On paper a pass has no opacity: a lighter line is mixed towards white. v = a grey or colour part 0–1. */
export const fade = (v, alpha) => 1 - (1 - v) * alpha;
/** Colour shift and weight variation for a pass (index 0 main, 1 second): { alpha, wMul } for the drawing code. */
export function passLook(hand, pass) {
  const H = HANDS[hand]; if (!H) return { alpha: 1, wMul: 1 };
  return { alpha: pass ? 1 - Math.max(0.3, H.shift + 0.25) : 1 - H.shift * 0.4, wMul: 1 - H.wvar * (pass ? 0.4 : 0.15) };
}
/** A stored { hand, strength } made safe: an unknown hand is none (ruled); strength 0 is kept (the slider stays where it was) and draws ruled. */
export const normHand = (h) => (h?.hand === 'ruled' ? { hand: 'ruled', strength: 0 }   // 'ruled' is stored only where a view must say so against its parent or template
  : h && HANDS[h.hand] && Number.isFinite(Number(h.strength)) ? { hand: h.hand, strength: clampS(h.strength) } : null);
/** The style to draw with, or null when the view is ruled. */
export const drawnHand = (h) => (h && HANDS[h.hand] && h.strength > 0 ? { hand: h.hand, strength: h.strength, key: h.key } : null);

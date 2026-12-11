/* SPDX-License-Identifier: Apache-2.0 */
/**
 * niche-section.js — MW.46: a wall's section where the cut passes through a niche. No DOM, no imports.
 * Coordinates are the view's: x across the wall, y up. recesses = [{ lo, hi (heights), side (+1: it opens toward +x, −1: toward
 * −x), back (the x of its back) }].
 *   recessedFaces(x0, x1, y0, y1, recesses) → the polygons left of the band [x0, x1] × [y0, y1] (the whole wall, or one layer):
 *        one outline stepping in over each niche; two when a niche takes the band's whole width over its heights
 *   outsideRecesses(x, y0, y1, recesses) → the [from, to] heights at which an upright line at x (a layer face) is still in the wall
 */
const EPS = 1e-7;

/** The band's height cut at every niche edge, each slice with what is left of it across. */
function slices(x0, x1, y0, y1, recesses) {
  const ys = [y0, y1, ...recesses.flatMap((r) => [r.lo, r.hi]).filter((y) => y > y0 + EPS && y < y1 - EPS)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const a = ys[i], b = ys[i + 1];
    if (b - a <= EPS) continue;
    const m = (a + b) / 2;
    let l = x0, h = x1;
    for (const r of recesses) if (m > r.lo && m < r.hi) { if (r.side > 0) h = Math.min(h, r.back); else l = Math.max(l, r.back); }
    out.push({ a, b, l, h });
  }
  return out;
}

/** Points that repeat, or sit in the middle of a straight run, dropped. */
function tidy(pts) {
  const same = (p, q) => Math.abs(p[0] - q[0]) <= EPS && Math.abs(p[1] - q[1]) <= EPS;
  const p = pts.filter((q, i) => i === 0 || !same(q, pts[i - 1]));
  if (p.length > 1 && same(p[0], p[p.length - 1])) p.pop();
  return p.filter((q, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    return !((Math.abs(a[0] - q[0]) <= EPS && Math.abs(b[0] - q[0]) <= EPS) || (Math.abs(a[1] - q[1]) <= EPS && Math.abs(b[1] - q[1]) <= EPS));
  });
}

export function recessedFaces(x0, x1, y0, y1, recesses) {
  if (!(x1 - x0 > EPS && y1 - y0 > EPS)) return [];
  const out = [];
  let run = [];
  const close = () => {
    if (!run.length) return;
    const right = run.flatMap((s) => [[s.h, s.a], [s.h, s.b]]);
    const left = [...run].reverse().flatMap((s) => [[s.l, s.b], [s.l, s.a]]);
    out.push(tidy([[run[0].l, run[0].a], ...right, ...left]));
    run = [];
  };
  for (const s of slices(x0, x1, y0, y1, recesses)) { if (s.h - s.l > EPS) run.push(s); else close(); }
  close();
  return out.filter((p) => p.length >= 3);
}

export function outsideRecesses(x, y0, y1, recesses) {
  const out = [];
  for (const s of slices(-Infinity, Infinity, y0, y1, recesses)) {
    if (x > s.h + EPS || x < s.l - EPS) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - s.a) <= EPS) last[1] = s.b; else out.push([s.a, s.b]);
  }
  return out;
}

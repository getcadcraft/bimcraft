/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-grid-fill.js — an even grid of points in a room, for ceiling items (MW.1283). Plain plan geometry, model mm, no DOM:
 * tools/bimcraft-test/room-grid-fill-test.mjs runs it in Node. The spacing is the designer's: no coverage rule is applied.
 *
 *   fillGrid(rings, { spacing | count, wallGap, itemGap, angle, tileSpec, cap }, existing) → { points, angle, left: { wall, item, cap } }
 *       rings     the room's outline, then its holes (shafts)          existing  [[x, y]] what already hangs on the ceiling
 *       spacing   distance between items                                count  or: about this many, as evenly as the room allows
 *       wallGap   the least distance to a wall or hole                  itemGap  the least distance to an existing item (middle to middle)
 *       angle     radians; absent: along the room's longest wall        tileSpec  { u, v, ox, oy, angle (degrees) }: items in tile middles
 *       cap       at most this many          avoid  other outlines to stay out of (a shaft cut through the ceiling)
 *     left says how many grid points inside the room were not used, and why.
 */
import { inRings } from './room-tag-place.js';

const EPS = 0.5, MAX_POINTS = 20000;

export function longestAngle(ring) {
  let best = 0, ang = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best + 1e-6) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  const q = Math.PI / 2;
  let t = ((ang % q) + q) % q;
  if (t > q / 2 + 1e-9) t -= q;
  return t;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
const wallClear = (p, rings, gap) => rings.every((r) => r.every((a, i) => segDist(p, a, r[(i + 1) % r.length]) >= gap - EPS));
const blocked = (p, avoid, gap) => avoid.some((r) => inRings(p[0], p[1], [r]) || !wallClear(p, [r], gap));
/** k of the list, spread evenly over it. */
const spread = (list, k) => (list.length <= k ? list : Array.from({ length: k }, (_, i) => list[Math.floor((i + 0.5) * list.length / k)]));

/** Positions along one axis lo..hi at spacing s, centred, no nearer than gap to an end. */
function bySpacing(lo, hi, s, gap) {
  const room = hi - lo - 2 * gap;
  if (room < -EPS) return [];
  const n = Math.min(MAX_POINTS, Math.floor((Math.max(0, room) + EPS) / s) + 1), start = (lo + hi) / 2 - (n - 1) * s / 2;
  return Array.from({ length: n }, (_, i) => start + i * s);
}
/** n positions along one axis: the middles of n equal parts, drawn in when the end ones would stand nearer than gap. */
function byCount(lo, hi, n, gap) {
  const L = hi - lo;
  if (L - 2 * gap < -EPS) return [];
  if (n === 1) return [(lo + hi) / 2];
  if (L / n / 2 >= gap) return Array.from({ length: n }, (_, i) => lo + (i + 0.5) * L / n);
  return Array.from({ length: n }, (_, i) => lo + gap + i * (L - 2 * gap) / (n - 1));
}
/** Positions moved to the middles of tiles (origin o, size u); those past a gap are moved a tile back in; doubles go. */
function toTiles(list, o, u, lo, hi, gap) {
  const out = [];
  for (const x of list) {
    let v = o + (Math.floor((x - o) / u) + 0.5) * u;
    if (v > hi - gap + EPS && v - u >= lo + gap - EPS) v -= u;
    if (v < lo + gap - EPS && v + u <= hi - gap + EPS) v += u;
    if (!out.some((q) => Math.abs(q - v) < 1)) out.push(v);
  }
  return out;
}
/** Tile middles at a whole number of tiles apart (nearest the spacing), centred as near as the tiles allow. */
function tiledBySpacing(lo, hi, s, gap, o, u) {
  const step = Math.max(1, Math.round(s / u)) * u, first = o + (Math.ceil((lo + gap - o) / u - 0.5 - 1e-6) + 0.5) * u;
  if (first > hi - gap + EPS) return [];
  const n = Math.min(MAX_POINTS, Math.floor((hi - gap - first + EPS) / step) + 1);
  const slack = hi - gap - (first + (n - 1) * step), lead = (first - (lo + gap));
  const shift = Math.round((slack - lead) / 2 / u) * u;
  const start = first + Math.max(0, Math.min(shift, Math.floor((slack + EPS) / u) * u));
  return Array.from({ length: n }, (_, i) => start + i * step);
}

export function fillGrid(rings, opts = {}, existing = []) {
  const list = (rings || []).filter((r) => r && r.length >= 3), left = { wall: 0, item: 0, cap: 0 };
  const tile = opts.tileSpec && opts.tileSpec.u > 0 && opts.tileSpec.v > 0 ? opts.tileSpec : null;
  const angle = tile ? (tile.angle || 0) * Math.PI / 180 : Number.isFinite(opts.angle) ? opts.angle : list.length ? longestAngle(list[0]) : 0;
  const res = { points: [], angle, left };
  if (!list.length) return res;
  const c = Math.cos(angle), s = Math.sin(angle);
  const to = (p) => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c], back = (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  const R = list.map((r) => r.map(to)), A = (opts.avoid || []).filter((r) => r && r.length >= 3).map((r) => r.map(to));
  const xs = R[0].map((p) => p[0]), ys = R[0].map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const gap = Math.max(0, Number(opts.wallGap) || 0), itemGap = Math.max(0, Number(opts.itemGap) || 0);
  const cap = Number.isFinite(opts.cap) && opts.cap >= 1 ? Math.floor(opts.cap) : 50;
  // the tile origin, in the grid's frame: the one given, else the outline's middle less half a tile (ceiling-grid.js)
  let ox = 0, oy = 0;
  if (tile) {
    const wx = list[0].map((p) => p[0]), wy = list[0].map((p) => p[1]);
    [ox, oy] = to([Number.isFinite(tile.ox) ? tile.ox : (Math.min(...wx) + Math.max(...wx)) / 2 - tile.u / 2, Number.isFinite(tile.oy) ? tile.oy : (Math.min(...wy) + Math.max(...wy)) / 2 - tile.v / 2]);
  }
  const grid = (X, Y) => {
    const inside = [], near = [];
    for (const y of Y) for (const x of X) { const p = [x, y]; if (inRings(x, y, R)) (wallClear(p, R, gap) && !blocked(p, A, gap) ? inside : near).push(p); }
    return { inside, near: near.length };
  };

  const near = (p) => { const q = back(p); return existing.some((e) => Math.hypot(q[0] - e[0], q[1] - e[1]) < itemGap - EPS); };
  let pts = [], want = 0, lost = 0;
  if (Number(opts.count) >= 1) {
    want = Math.floor(Number(opts.count));
    const n = Math.min(want, cap);
    left.cap = want - n;
    let best = null;
    for (let nx = 1; nx <= n * 4 && nx <= 400; nx++) {
      // the rows that go with nx columns: cells near square, then as many more as a room with a notch needs
      const base = Math.max(1, Math.round((y1 - y0) / Math.max(1, (x1 - x0) / nx)));
      for (let ny = Math.max(1, base - 1); ny <= base + 3; ny++) {
        if (nx * ny < n || nx * ny > n * 4 + 8) continue;
        let X = byCount(x0, x1, nx, gap), Y = byCount(y0, y1, ny, gap);
        if (tile) { X = toTiles(X, ox, tile.u, x0, x1, gap); Y = toTiles(Y, oy, tile.v, y0, y1, gap); }
        const g = grid(X, Y);
        // a count cut to the cap still fills the cap: the grid is chosen by the spots that are free of other items
        const usable = left.cap ? g.inside.filter((p) => !near(p)) : g.inside, got = usable.length;
        if (!got) continue;
        const cell = Math.abs(Math.log(((x1 - x0) / nx) / ((y1 - y0) / ny)));
        const score = (got >= n ? got - n : (n - got) * 1000) + cell * 2;
        if (!best || score < best.score) best = { score, usable, ...g };
      }
    }
    if (best) { pts = spread(best.usable, n); left.wall = best.near; lost = best.inside.length - best.usable.length; }
  } else {
    const sp = Math.max(100, Number(opts.spacing) || 1800);
    const X = tile ? tiledBySpacing(x0, x1, sp, gap, ox, tile.u) : bySpacing(x0, x1, sp, gap);
    const Y = tile ? tiledBySpacing(y0, y1, sp, gap, oy, tile.v) : bySpacing(y0, y1, sp, gap);
    if (X.length * Y.length > MAX_POINTS) return res;
    const g = grid(X, Y);
    pts = g.inside; left.wall = g.near;
  }
  const world = pts.map(back);
  const free = world.filter((p) => !existing.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < itemGap - EPS));
  left.item = lost + world.length - free.length;
  if (free.length > cap) left.cap += free.length - cap;
  res.points = spread(free, cap).map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);
  return res;
}

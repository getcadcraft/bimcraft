/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-tag-place.js — where a room's tag can stand clear (MW.1283). Plain plan geometry, model mm, no DOM, no IFC:
 * tools/bimcraft-test/room-tag-place-test.mjs runs it in Node.
 *
 *   placeTag(roomRings, boxSize, blockers, others, { label, walls, rooms, margin }) → { at, leader? } | null
 *       roomRings  the room's outline, then its holes              boxSize  { w, h } of the tag's text box
 *       blockers   [[x0, y0, x1, y1]] furniture, fixtures, equipment (plan boxes)     others  boxes of tags already placed
 *       label      the room's label point                           walls  [{ a, b, t }]           rooms  every room's rings
 *     Inside the room: the label point itself when it is clear (a tag that is fine does not move), else the clear spot nearest it,
 *     from a grid refined twice. No clear spot: the nearest one in a neighboring room or outside the walls, with `leader` = the
 *     point inside the room its leader ends at. null when neither exists.
 *   arrange(items, { blockers, others, walls, rooms, margin }) → [{ id, at, leader, failed }]   largest boxes first; items:
 *       [{ id, rings, label, size }]
 *   leaderStart(box, p) → the point of the box's edge on the way from its middle to p, or null when p is inside the box
 *   boxAt(at, size) → [x0, y0, x1, y1]
 */
import { wallHitsBox } from './tag-like.js';

const MAX_CELLS = 4000, OUT_REACH = 8000, OUTDOOR_COST = 1500;

/** Even-odd over the outline and its holes (as ceiling-grid.js inRings; written here so this stays free of the model's imports). */
export function inRings(x, y, rings) {
  let n = 0;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) n++;
  }
  return n % 2 === 1;
}

export const boxAt = (at, size) => [at[0] - size.w / 2, at[1] - size.h / 2, at[0] + size.w / 2, at[1] + size.h / 2];
const grow = (b, m) => [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const edges = (rings) => rings.flatMap((r) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length], t: 0 })));
const boundsOf = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** Only what can touch the area searched: the walls and boxes near it (a large level stays quick). */
const near = (area, walls) => walls.filter((w) => wallHitsBox(w, area));

function clear(box, lines, boxes) {
  return !boxes.some((o) => overlaps(box, o)) && !lines.some((w) => wallHitsBox(w, box));
}
/** The clear point of the grid through `origin` (spacing step, inside area) that costs least; null when none is. */
function search(area, origin, step, ok, cost) {
  let best = null, bc = Infinity;
  const i0 = Math.ceil((area[0] - origin[0]) / step), i1 = Math.floor((area[2] - origin[0]) / step);
  const j0 = Math.ceil((area[1] - origin[1]) / step), j1 = Math.floor((area[3] - origin[1]) / step);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const p = [origin[0] + i * step, origin[1] + j * step], c = cost(p);
    if (c >= bc - 1e-6) continue;   // cost first: the box test is the slow one
    if (ok(p)) { best = p; bc = c; }
  }
  return best;
}
/** Coarse grid, then twice finer when nothing was found; what is found is drawn in toward the origin on a finer grid round it. */
function refine(area, origin, step0, ok, cost) {
  let step = step0, best = null;
  for (let pass = 0; pass < 3 && !best; pass++, step /= 2) best = search(area, origin, step, ok, cost);
  if (!best) return null;
  step *= 2;   // the step that found it
  for (let k = 0; k < 2; k++) {
    const finer = search([best[0] - step, best[1] - step, best[0] + step, best[1] + step], best, step / 4, ok, cost);
    if (finer && cost(finer) < cost(best)) best = finer;
    step /= 4;
  }
  return best;
}
const stepFor = (area, size) => Math.max(40, Math.min(size.w, size.h) / 2, Math.sqrt(Math.max(0, (area[2] - area[0]) * (area[3] - area[1])) / MAX_CELLS));

export function placeTag(roomRings, boxSize, blockers = [], others = [], opts = {}) {
  const rings = (roomRings || []).filter((r) => r && r.length >= 3);
  if (!rings.length || !(boxSize?.w > 0) || !(boxSize?.h > 0)) return null;
  const margin = opts.margin ?? boxSize.h * 0.03, label = opts.label;
  const boxes = [...blockers, ...others], walls = opts.walls || [], bounds = boundsOf(rings[0]);
  const from = label && inRings(label[0], label[1], rings) ? label : insidePoint(rings);
  const dist = (p) => Math.hypot(p[0] - from[0], p[1] - from[1]);

  const inLines = [...edges(rings), ...near(bounds, walls)];
  const fits = (p) => { const b = grow(boxAt(p, boxSize), margin); return inRings(p[0], p[1], rings) && inRings(b[0], b[1], rings) && inRings(b[2], b[1], rings) && inRings(b[2], b[3], rings) && inRings(b[0], b[3], rings) && clear(b, inLines, boxes); };
  if (fits(from)) return { at: from.slice() };
  const grid = refine(bounds, from, stepFor(bounds, boxSize), fits, dist);
  const snug = touching(rings, boxes.filter((b) => overlaps(b, bounds)), inLines, from, boxSize, margin, fits, dist);
  const inside = snug && (!grid || dist(snug) < dist(grid)) ? snug : grid;
  if (inside) return { at: inside };

  // outside the room: a neighboring room, a corridor, or past the outer walls
  const reach = Math.max(OUT_REACH, boxSize.w * 4);
  const area = [bounds[0] - reach, bounds[1] - reach, bounds[2] + reach, bounds[3] + reach];
  const rooms = (opts.rooms || []).filter((r) => r?.[0]?.length >= 3);
  const lines = near(area, [...edges(rings), ...rooms.flatMap(edges), ...walls]);
  const free = (p) => !inRings(p[0], p[1], rings) && clear(grow(boxAt(p, boxSize), margin), lines, boxes);
  const cost = (p) => dist(p) + (rooms.some((r) => inRings(p[0], p[1], r)) ? 0 : OUTDOOR_COST);
  const out = refine(area, from, stepFor(area, boxSize), free, cost);
  return out ? { at: out, leader: from.slice() } : null;
}

/** The clear spot where the box just touches a wall, a corner or a blocker: a strip barely wider than the tag falls between grid points. */
function touching(rings, boxes, lines, from, size, margin, ok, cost) {
  const hx = size.w / 2 + margin + 1, hy = size.h / 2 + margin + 1, xs = [from[0]], ys = [from[1]];
  for (const b of boxes) { xs.push(b[0] - hx, b[2] + hx); ys.push(b[1] - hy, b[3] + hy); }
  for (const r of rings) for (const [x, y] of r) { xs.push(x - hx, x + hx); ys.push(y - hy, y + hy); }
  for (const l of lines) if (l.t > 0) {
    if (Math.abs(l.a[0] - l.b[0]) < 1) xs.push(l.a[0] - l.t / 2 - hx, l.a[0] + l.t / 2 + hx);
    if (Math.abs(l.a[1] - l.b[1]) < 1) ys.push(l.a[1] - l.t / 2 - hy, l.a[1] + l.t / 2 + hy);
  }
  const near = (list, at) => [...new Set(list.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).slice(0, 80);
  let best = null, bc = Infinity;
  for (const x of near(xs, from[0])) for (const y of near(ys, from[1])) {
    const c = cost([x, y]);
    if (c < bc && ok([x, y])) { best = [x, y]; bc = c; }
  }
  return best;
}

/** A point of the room, for a label point that is not in it (a ring of the room's own holes): the widest span through the middle. */
function insidePoint(rings) {
  const b = boundsOf(rings[0]);
  for (const f of [0.5, 0.25, 0.75, 0.125, 0.875]) {
    const y = b[1] + (b[3] - b[1]) * f, xs = [];
    for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }
    xs.sort((m, n) => m - n);
    let best = null;
    for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
    if (best) return [(best[0] + best[1]) / 2, y];
  }
  return rings[0][0].slice();
}

export function arrange(items, { blockers = [], others = [], walls = [], rooms = [], margin } = {}) {
  const order = items.map((it, i) => ({ it, i })).sort((a, b) => b.it.size.w * b.it.size.h - a.it.size.w * a.it.size.h || String(a.it.id).localeCompare(String(b.it.id)));
  const placed = others.slice(), out = new Array(items.length);
  for (const { it, i } of order) {
    const r = placeTag(it.rings, it.size, blockers, placed, { label: it.label, walls, rooms, margin });
    out[i] = r ? { id: it.id, at: r.at, leader: r.leader || null, failed: false } : { id: it.id, at: null, leader: null, failed: true };
    const at = r ? r.at : it.current;
    if (at) placed.push(boxAt(at, it.size));
  }
  return out;
}

export function leaderStart(box, p) {
  if (p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3]) return null;
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, dx = p[0] - cx, dy = p[1] - cy;
  const k = Math.min((box[2] - box[0]) / 2 / Math.max(Math.abs(dx), 1e-9), (box[3] - box[1]) / 2 / Math.max(Math.abs(dy), 1e-9));
  return [cx + dx * k, cy + dy * k];
}

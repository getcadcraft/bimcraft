/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/ufh-geom.js — underfloor heating loop geometry (FX.889). Pure: no IFC, no DOM; bin/test-bimcraft.mjs --mep runs it. Millimeters, in the
 * MANIFOLD'S OWN plan axes: u (x) along its bars, v (y) out from its wall, z above the level.
 *
 *   planUfh(input) → { loops: [{ target, outlet, points: [[x,y,z]…], length, coilLength, area, gap: [min, max], covered }], radius }
 *     input = {
 *       rooms:     [{ poly, holes }]            every enclosed area of the level (where lead pipes may run)
 *       targets:   [{ id, poly, holes }]        the areas to heat
 *       passages:  [poly]                       doorways and room separators: rectangles lead pipes may cross
 *       obstacles: [poly]                       columns, shafts, openings in the floor
 *       walls:     [poly]                       wall outlines (used only with `open`)
 *       open:      true when the model has no enclosed area at all
 *       blocked:   [[[x,y,z]…]]                 pipes of loops already drawn
 *       manifold:  { count, width, free: [n…], ports: { n: { flow: [x,y,z], ret: [x,y,z] } } }
 *       spacing, clearance, od, radius, maxLength, z, pattern: 'meander' | 'spiral'
 *     }
 *     Throws { key, fill } (mep.ufh.err.*) when it cannot be done in full: nothing is returned half made.
 *   filletPath(points, radius, step?) → { pts, length, bends: [{ radius, angle }], ok, short }   straight legs joined by arcs of `radius`
 *   pathClash(a, b, min) → true when two tessellated paths come closer than min (b === a: itself, neighbours along it left out)
 *
 * HOW IT CANNOT CROSS ITSELF. A coil is the walk round a spanning tree of 2 × 2 blocks of pipe lines (flow and return lie side by side:
 * "counterflow"); the tree's shape gives a meander (comb) or a spiral. Lead pairs are routed first on a grid of 2 × LEAD cells, one pair
 * to a cell, so two pairs never share ground; coils use what is left. Every loop is checked again before it is returned.
 */
export const LEAD = 50;                 // mm between lead pipes
const CELL = 2 * LEAD;                  // a supply / return pair takes one cell
const JOIN = [60, 330];                 // how far in front of a coil's edge a lead may turn into it
/** Where the pipes leave the manifold's drop and start to spread to their lanes (v). */
const fanStart = (radius, port = 140) => port + 2 * radius + 10;
const fail = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };

// ---------------------------------------------------------------------------------------------------------------- plane
export function inPoly(x, y, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function segDist(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}
const edgeDist = (x, y, p) => { let d = Infinity; for (let i = 0; i < p.length; i++) d = Math.min(d, segDist(x, y, p[i], p[(i + 1) % p.length])); return d; };
export const polyArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; };
export const roomArea = (r) => Math.abs(polyArea(r.poly)) - (r.holes || []).reduce((s, h) => s + Math.abs(polyArea(h)), 0);
const boxOf = (pts) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of pts) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return b; };
/** Distance from an axis rectangle [x0, y0, x1, y1] to the segment ab (0 when they meet). */
function rectSegDist(r, a, b) {
  // clip the segment to the rectangle: any piece left = they meet
  let t0 = 0, t1 = 1, out = false;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - r[0]], [d[0], r[2] - a[0]], [-d[1], a[1] - r[1]], [d[1], r[3] - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) out = true; } else { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }
  }
  if (!out && t0 <= t1) return 0;
  const pr = (x, y) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]));
  return Math.min(pr(a[0], a[1]), pr(b[0], b[1]), segDist(r[0], r[1], a, b), segDist(r[2], r[1], a, b), segDist(r[2], r[3], a, b), segDist(r[0], r[3], a, b));
}
/** Clip a polygon to lo ≤ coordinate[axis] ≤ hi (for areas). */
function clipBand(p, axis, lo, hi) {
  let out = p;
  for (const [limit, sign] of [[lo, 1], [hi, -1]]) {
    const next = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length], ia = sign * (a[axis] - limit) >= 0, ib = sign * (b[axis] - limit) >= 0;
      if (ia) next.push(a);
      if (ia !== ib) { const t = (limit - a[axis]) / (b[axis] - a[axis]); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    out = next;
    if (!out.length) break;
  }
  return out;
}
const bandArea = (room, axis, lo, hi) => Math.abs(polyArea(clipBand(room.poly, axis, lo, hi))) - (room.holes || []).reduce((s, h) => s + Math.abs(polyArea(clipBand(h, axis, lo, hi))), 0);

// ---------------------------------------------------------------------------------------------------------------- bends and checks
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a) => mul3(a, 1 / (len3(a) || 1));

/** Drop repeated points and points in the middle of a straight line. */
export function tidyPath(points) {
  const out = [];
  for (const p of points) {
    const a = out[out.length - 1];
    if (a && len3(sub3(p, a)) < 0.5) continue;
    const b = out[out.length - 2];
    if (b) { const u = unit3(sub3(a, b)), v = unit3(sub3(p, a)); if (dot3(u, v) > 1 - 1e-9) out.pop(); }
    out.push(p);
  }
  return out;
}
/** The corners of a path with their arcs: [{ i, p0, p1, mid, center, angle, T }] and whether every leg holds its two tangents. */
export function bendsOf(points, radius) {
  const bends = [];
  let short = null;
  const T = points.map(() => 0);
  for (let i = 1; i + 1 < points.length; i++) {
    const d1 = unit3(sub3(points[i], points[i - 1])), d2 = unit3(sub3(points[i + 1], points[i]));
    const c = Math.max(-1, Math.min(1, dot3(d1, d2))), th = Math.acos(c);
    if (th < 1e-4) continue;
    if (th > Math.PI * 0.97) { short = short || { at: points[i], back: true }; continue; }
    const t = radius * Math.tan(th / 2), n = unit3(sub3(d2, mul3(d1, c)));
    T[i] = t;
    const p0 = sub3(points[i], mul3(d1, t)), p1 = add3(points[i], mul3(d2, t)), center = add3(p0, mul3(n, radius));
    const mid = add3(add3(center, mul3(n, -radius * Math.cos(th / 2))), mul3(d1, radius * Math.sin(th / 2)));
    bends.push({ i, p0, p1, mid, center, n, d1, angle: th, T: t });
  }
  for (let i = 1; i < points.length; i++) {
    const L = len3(sub3(points[i], points[i - 1]));
    if (L + 0.05 < T[i - 1] + T[i]) short = short || { leg: i - 1, have: L, need: T[i - 1] + T[i], at: points[i] };
  }
  return { bends, short };
}
export function filletPath(points, radius, step = Math.PI / 12) {
  const { bends, short } = bendsOf(points, radius);
  const pts = [points[0]];
  let length = 0;
  const push = (p) => { const l = pts[pts.length - 1]; if (len3(sub3(p, l)) > 0.05) pts.push(p); };
  let from = points[0];
  for (const b of bends) {
    length += len3(sub3(b.p0, from));
    push(b.p0);
    const k = Math.max(2, Math.ceil(b.angle / step));
    for (let j = 1; j <= k; j++) { const a = b.angle * j / k; push(add3(add3(b.center, mul3(b.n, -radius * Math.cos(a))), mul3(b.d1, radius * Math.sin(a)))); }
    length += radius * b.angle;
    from = b.p1;
  }
  const end = points[points.length - 1];
  length += len3(sub3(end, from));
  push(end);
  return { pts, length, bends: bends.map((b) => ({ radius, angle: b.angle })), ok: !short, short };
}
/** Shortest distance between two segments in space. */
function segSeg(p1, q1, p2, q2) {
  const d1 = sub3(q1, p1), d2 = sub3(q2, p2), r = sub3(p1, p2), a = dot3(d1, d1), e = dot3(d2, d2), f = dot3(d2, r), c = dot3(d1, r), b = dot3(d1, d2);
  let s = 0, t = 0;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const den = a * e - b * b;
  if (a > 1e-12 && e > 1e-12) {
    s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  } else if (a > 1e-12) s = clamp(-c / a); else if (e > 1e-12) t = clamp(f / e);
  return len3(sub3(add3(p1, mul3(d1, s)), add3(p2, mul3(d2, t))));
}
export function pathClash(a, b, min) {
  const G = 200, grid = new Map(), same = a === b;
  const along = [0];
  for (let i = 1; i < a.length; i++) along.push(along[i - 1] + len3(sub3(a[i], a[i - 1])));
  const keys = (p, q) => {
    const out = [];
    for (let x = Math.floor((Math.min(p[0], q[0]) - min) / G); x <= Math.floor((Math.max(p[0], q[0]) + min) / G); x++)
      for (let y = Math.floor((Math.min(p[1], q[1]) - min) / G); y <= Math.floor((Math.max(p[1], q[1]) + min) / G); y++) out.push(x + ',' + y);
    return out;
  };
  for (let i = 0; i + 1 < b.length; i++) for (const k of keys(b[i], b[i + 1])) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  for (let i = 0; i + 1 < a.length; i++) for (const k of keys(a[i], a[i + 1])) for (const j of grid.get(k) || []) {
    // itself: only pieces far enough apart along the pipe that being close in space means they cross
    if (same && (j <= i || along[j] - along[i + 1] < min * 2)) continue;
    if (segSeg(a[i], a[i + 1], b[j], b[j + 1]) < min) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------- the lead grid
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];   // out, right, back, left

function makeGrid(inp, startShift) {
  const { manifold, clearance } = inp;
  const all = [...inp.rooms.flatMap((r) => r.poly), ...inp.targets.flatMap((r) => r.poly), ...inp.passages.flat(), [-manifold.width / 2 - 1000, 0], [manifold.width / 2 + 1000, 1200]];
  const bb = boxOf(all);
  const phase = (-(manifold.count * CELL) / 2) + startShift * CELL;
  const x0 = phase + Math.floor((bb[0] - phase) / CELL - 1) * CELL, y0 = Math.floor(bb[1] / CELL - 1) * CELL;
  const nx = Math.ceil((bb[2] - x0) / CELL) + 2, ny = Math.ceil((bb[3] - y0) / CELL) + 2;
  if (nx * ny > 400000) fail('mep.ufh.err.big');
  const G = { x0, y0, nx, ny, free: new Uint8Array(nx * ny), center: (c) => [x0 + (c % nx + 0.5) * CELL, y0 + (Math.floor(c / nx) + 0.5) * CELL], at: (x, y) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((y - y0) / CELL); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; } };
  const keep = clearance + LEAD / 2 - 1;
  const roomsBox = inp.rooms.map((r) => boxOf(r.poly));
  const inRoom = (x, y) => inp.rooms.some((r, i) => { const b = roomsBox[i]; return x > b[0] && x < b[2] && y > b[1] && y < b[3] && inPoly(x, y, r.poly) && !(r.holes || []).some((h) => inPoly(x, y, h) || edgeDist(x, y, h) < keep) && edgeDist(x, y, r.poly) >= keep; });
  // a model with no closed rooms at all (inp.open): a manifold outside the drawn outline may reach it anywhere not in or against a wall.
  // With rooms, never: a manifold turned to face outdoors must not send pipes round the outside of the building.
  const open = !!inp.open && !inRoom(0, 550);
  const wide = open ? boxOf([...inp.targets.flatMap((r) => r.poly), [-manifold.width, 0], [manifold.width, 1200]]) : null;
  for (let c = 0; c < nx * ny; c++) {
    const [x, y] = G.center(c);
    let ok = inRoom(x, y) || inp.passages.some((p) => inPoly(x, y, p));
    if (!ok && open && x > wide[0] - 1000 && x < wide[2] + 1000 && y > wide[1] - 1000 && y < wide[3] + 1000) ok = !(inp.walls || []).some((p) => inPoly(x, y, p) || edgeDist(x, y, p) < keep);
    if (ok && inp.obstacles.some((p) => inPoly(x, y, p) || edgeDist(x, y, p) < keep)) ok = false;
    G.free[c] = ok ? 1 : 0;
  }
  // pipes already there
  for (const path of inp.blocked || []) for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 25));
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; for (const dx of [1 - LEAD / 2, LEAD / 2 - 1]) for (const dy of [1 - LEAD / 2, LEAD / 2 - 1]) { const c = G.at(x + dx, y + dy); if (c >= 0) G.free[c] = 0; } }
  }
  return G;
}

/** Breadth-first distances and parents from the cells in `from`. */
function flood(G, free, from) {
  const dist = new Int32Array(G.nx * G.ny).fill(-1), parent = new Int32Array(G.nx * G.ny).fill(-1), q = [];
  for (const c of from) { dist[c] = 0; q.push(c); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    for (const [dx, dy] of DIRS) {
      const i = c % G.nx + dx, j = Math.floor(c / G.nx) + dy, n = j * G.nx + i;
      if (i < 0 || j < 0 || i >= G.nx || j >= G.ny || dist[n] >= 0 || !free[n]) continue;
      dist[n] = dist[c] + 1; parent[n] = c; q.push(n);
    }
  }
  return { dist, parent };
}
/** Left-to-right order, as seen going out from the manifold, of cells on the flood tree (so pairs need not cross). */
function planarOrder(G, tree, root, cells) {
  const kids = new Map();
  const want = new Set(cells);
  for (const c of want) for (let x = c; x >= 0 && x !== root; x = tree.parent[x]) {
    const p = tree.parent[x];
    if (p < 0) break;
    if (!kids.has(p)) kids.set(p, new Set());
    if (kids.get(p).has(x)) break;
    kids.get(p).add(x);
  }
  const out = [], dirOf = (a, b) => DIRS.findIndex(([dx, dy]) => b - a === dy * G.nx + dx);
  const stack = [[root, 0]];
  while (stack.length) {
    const [c, head] = stack.pop();
    if (want.has(c)) out.push(c);
    // left (head + 3), straight, right (head + 1): pushed in reverse so that left is visited first
    const list = [...(kids.get(c) || [])].map((k) => ({ k, d: dirOf(c, k) })).sort((a, b) => ((b.d - head + 5) % 4) - ((a.d - head + 5) % 4));
    for (const { k, d } of list) stack.push([k, d]);
  }
  return out;
}

class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (l + 1 < a.length && a[l + 1][0] < a[m][0]) m = l + 1; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top?.[1]; }
  get size() { return this.a.length; }
}
/**
 * A lead route: cells joined square, at least `run` cells straight between turns, hugging walls and other pairs.
 * starts: [{ cell, dir, run, cost, tag }] · goal(cell, dir, straight, way) → anything true ends the search (way() → { cells, dirs, tag }, null when the
 * way runs over itself) → { cells, dirs, tag, hit } or null.
 */
function route(G, free, starts, goal, run) {
  const N = G.nx * G.ny, M = run, key = (c, d, r) => (c * 4 + d) * (M + 1) + r;
  const best = new Map(), from = new Map(), heap = new Heap(), tags = new Map();
  for (const s of starts) { const k = key(s.cell, s.dir, Math.min(M, s.run)); if (!best.has(k) || best.get(k) > s.cost) { best.set(k, s.cost); tags.set(k, s.tag); heap.push(s.cost, k); } }
  const blocked = (i, j) => i < 0 || j < 0 || i >= G.nx || j >= G.ny || !free[j * G.nx + i];
  let steps = 0;
  while (heap.size) {
    const k = heap.pop(), r = k % (M + 1), cd = (k - r) / (M + 1), d = cd % 4, c = (cd - d) / 4, cost = best.get(k);
    const way = () => {
      const cells = [], dirs = [];
      let x = k;
      for (;;) { const rr = x % (M + 1), q = (x - rr) / (M + 1); cells.push(Math.floor(q / 4)); dirs.push(q % 4); if (!from.has(x)) break; x = from.get(x); }
      cells.reverse(); dirs.reverse();
      return new Set(cells).size === cells.length ? { cells, dirs, tag: tags.get(x) } : null;
    };
    const hit = goal(c, d, r, way);
    if (hit) { const found = way(); if (found) return { ...found, hit }; }
    if (++steps > 600000 || steps > N * 40) break;
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d + 2) % 4 || (nd !== d && r < M)) continue;
      const i = c % G.nx + DIRS[nd][0], j = Math.floor(c / G.nx) + DIRS[nd][1];
      if (blocked(i, j)) continue;
      const hug = blocked(i + DIRS[(nd + 1) % 4][0], j + DIRS[(nd + 1) % 4][1]) || blocked(i + DIRS[(nd + 3) % 4][0], j + DIRS[(nd + 3) % 4][1]) ? 0 : 0.35;
      const nk = key(j * G.nx + i, nd, nd === d ? Math.min(M, r + 1) : 1), nc = cost + 1 + (nd === d ? 0 : 0.6) + hug;
      if (!best.has(nk) || best.get(nk) > nc + 1e-9) { best.set(nk, nc); from.set(nk, k); heap.push(nc, nk); }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------- coils
/** Pipe line positions along one axis: pairs of lines, gaps between gmin and spacing, on the edges given (lo: a pair starts; hi: one ends). */
function featureLines(marks, spacing, gmin) {
  const list = marks.slice().sort((a, b) => a.x - b.x || (a.side === 'hi' ? -1 : 1));
  const first = list.findIndex((m) => m.side === 'lo');
  if (first < 0) return [];
  const lines = [list[first].x];
  for (const m of list.slice(first + 1)) {
    const d = m.x - lines[lines.length - 1], odd = m.side === 'hi' ? 1 : 0;
    if (d < gmin - 0.01) continue;
    let n = Math.max(1, Math.ceil(d / spacing - 1e-9));
    if ((lines.length - 1 + n) % 2 !== odd) n++;
    if (d / n < gmin - 0.01) { n -= 2; if (n < 1 || d / n > spacing * 1.1) continue; }
    const x = lines[lines.length - 1];
    for (let i = 1; i <= n; i++) lines.push(x + d * i / n);
  }
  if (lines.length % 2) lines.pop();
  return lines;
}
const uniformLines = (lo, hi, spacing) => { const out = []; for (let x = lo; x <= hi + 0.01; x += spacing) out.push(x); if (out.length % 2) out.pop(); return out; };

/** Where a coil may be in one piece of a room: a test of axis rectangles, and the edges to line the pipes up with. */
function coilRegion(inp, room, band, blockedRects) {
  const c = inp.clearance, holes = [...(room.holes || []), ...inp.obstacles];
  const edges = [];
  for (const p of [room.poly, ...holes]) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; edges.push({ a, b, box: boxOf([a, b]) }); }
  const bb = boxOf(room.poly);
  const test = (r) => {
    if (band && (r[band.axis] < band.lo - 0.01 || r[band.axis + 2] > band.hi + 0.01)) return false;
    const mx = (r[0] + r[2]) / 2, my = (r[1] + r[3]) / 2;
    if (!inPoly(mx, my, room.poly) || holes.some((h) => inPoly(mx, my, h))) return false;
    for (const e of edges) {
      if (e.box[0] > r[2] + c || e.box[2] < r[0] - c || e.box[1] > r[3] + c || e.box[3] < r[1] - c) continue;
      if (rectSegDist(r, e.a, e.b) < c - 0.01) return false;
    }
    for (const q of blockedRects) if (r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) return false;
    return true;
  };
  const marks = (axis, withBlocked) => {
    const out = [], area = room.poly, o = 1 - axis;
    let lo = bb[axis] + c, hi = bb[axis + 2] - c;
    if (band && band.axis === axis) { lo = Math.max(lo, band.lo); hi = Math.min(hi, band.hi); }
    out.push({ x: lo, side: 'lo' }, { x: hi, side: 'hi' });
    // walls of the room and of holes that run across this axis: which side of them is free
    for (const p of [area, ...holes]) for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if (Math.abs(a[axis] - b[axis]) > 1 || Math.abs(a[o] - b[o]) < 200) continue;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], after = m.slice();
      after[axis] += 5;
      const free = inPoly(after[0], after[1], area) && !holes.some((h) => inPoly(after[0], after[1], h));
      const x = a[axis] + (free ? c : -c);
      if (x > lo + 1 && x < hi - 1) out.push({ x, side: free ? 'lo' : 'hi' });
    }
    if (withBlocked) for (const q of blockedRects) {
      if (q[o + 2] - q[o] < 250) continue;
      if (q[axis] > lo + 1 && q[axis] < hi - 1) out.push({ x: q[axis], side: 'hi' });
      if (q[axis + 2] > lo + 1 && q[axis + 2] < hi - 1) out.push({ x: q[axis + 2], side: 'lo' });
    }
    return { marks: out, lo, hi };
  };
  return { test, marks };
}

/** The usable 2 × 2 blocks of a pair of line lists, and the largest joined group of them. */
function blocksOf(X, Y, test) {
  const I = X.length / 2, J = Y.length / 2;
  const on = new Uint8Array(I * J), east = new Uint8Array(I * J), north = new Uint8Array(I * J);
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) on[j * I + i] = test([X[2 * i], Y[2 * j], X[2 * i + 1], Y[2 * j + 1]]) ? 1 : 0;
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
    const k = j * I + i;
    if (!on[k]) continue;
    if (i + 1 < I && on[k + 1] && test([X[2 * i], Y[2 * j], X[2 * i + 3], Y[2 * j + 1]])) east[k] = 1;
    if (j + 1 < J && on[k + I] && test([X[2 * i], Y[2 * j], X[2 * i + 1], Y[2 * j + 3]])) north[k] = 1;
  }
  const near = (k) => { const out = [], i = k % I; if (east[k]) out.push([k + 1, 1]); if (north[k]) out.push([k + I, 0]); if (i > 0 && east[k - 1]) out.push([k - 1, 3]); if (k >= I && north[k - I]) out.push([k - I, 2]); return out; };
  const seen = new Uint8Array(I * J);
  let best = [];
  for (let s = 0; s < I * J; s++) {
    if (!on[s] || seen[s]) continue;
    const group = [s];
    seen[s] = 1;
    for (let h = 0; h < group.length; h++) for (const [n] of near(group[h])) if (!seen[n]) { seen[n] = 1; group.push(n); }
    if (group.length > best.length) best = group;
  }
  let area = 0;
  for (const k of best) { const i = k % I, j = Math.floor(k / I); area += (X[Math.min(X.length - 1, 2 * i + 2)] - X[2 * i]) * (Y[Math.min(Y.length - 1, 2 * j + 2)] - Y[2 * j]); }
  return { I, J, X, Y, group: best, near, area };
}

/** The spanning tree of the blocks: a comb (meander) or a walk that keeps to the wall on its right (spiral). → [[a, b]] */
function treeOf(B, pattern, entry) {
  const inGroup = new Set(B.group), edges = [];
  if (pattern === 'spiral') {
    let start = B.group[0], bd = Infinity;
    for (const k of B.group) {
      const d = Math.hypot(B.X[2 * (k % B.I)] - entry[0], B.Y[2 * Math.floor(k / B.I)] - entry[1]);
      if (d < bd) { bd = d; start = k; }
    }
    // the first heading puts the outside on the right
    const around = (k) => new Map(B.near(k).map(([n, d]) => [d, n]));
    const first = around(start);
    const head = [0, 1, 2, 3].find((d) => first.has(d) && !first.has((d + 1) % 4)) ?? [...first.keys()][0] ?? 0;
    const seen = new Set([start]), stack = [[start, head]];
    while (stack.length) {
      const [k, h] = stack[stack.length - 1], n = around(k);
      const d = [(h + 1) % 4, h, (h + 3) % 4, (h + 2) % 4].find((x) => n.has(x) && !seen.has(n.get(x)));
      if (d === undefined) { stack.pop(); continue; }
      seen.add(n.get(d)); edges.push([k, n.get(d)]); stack.push([n.get(d), d]);
    }
    return edges;
  }
  const xs = B.group.map((k) => k % B.I), ys = B.group.map((k) => Math.floor(k / B.I));
  const tall = (B.Y[2 * Math.max(...ys) + 1] - B.Y[2 * Math.min(...ys)]) >= (B.X[2 * Math.max(...xs) + 1] - B.X[2 * Math.min(...xs)]);
  const all = [];
  for (const k of B.group) for (const [n, d] of B.near(k)) if (inGroup.has(n) && (d === 0 || d === 1)) all.push({ a: k, b: n, along: (d === 0) === tall });
  const side = (e) => { const k = e.a; return tall ? Math.abs(B.Y[2 * Math.floor(k / B.I)] - entry[1]) : Math.abs(B.X[2 * (k % B.I)] - entry[0]); };
  all.sort((p, q) => (q.along - p.along) || (side(p) - side(q)) || (p.a - q.a));
  const up = new Map(B.group.map((k) => [k, k]));
  const root = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  for (const e of all) { const a = root(e.a), b = root(e.b); if (a !== b) { up.set(a, b); edges.push([e.a, e.b]); } }
  return edges;
}

/** The one closed walk round the tree: nodes [i, j] of pipe lines (a Hamiltonian cycle of the blocks' pipe nodes), and its outer edges. */
function cycleOf(B, tree) {
  const W = B.X.length, id = (i, j) => j * W + i;
  const adj = new Map(), edges = new Map();
  const ek = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  const link = (a, b, normal) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); edges.set(ek(a, b), { a, b, normal }); };
  const cut = (a, b) => { adj.set(a, adj.get(a).filter((x) => x !== b)); adj.set(b, adj.get(b).filter((x) => x !== a)); edges.delete(ek(a, b)); };
  for (const k of B.group) {
    const i = 2 * (k % B.I), j = 2 * Math.floor(k / B.I);
    link(id(i, j), id(i + 1, j), [0, -1]); link(id(i + 1, j), id(i + 1, j + 1), [1, 0]); link(id(i + 1, j + 1), id(i, j + 1), [0, 1]); link(id(i, j + 1), id(i, j), [-1, 0]);
  }
  for (const [p, q] of tree) {
    const a = Math.min(p, q), b = Math.max(p, q), i = 2 * (a % B.I), j = 2 * Math.floor(a / B.I);
    if (b === a + 1 && Math.floor(a / B.I) === Math.floor(b / B.I)) {
      cut(id(i + 1, j), id(i + 1, j + 1)); cut(id(i + 2, j), id(i + 2, j + 1));
      link(id(i + 1, j), id(i + 2, j), [0, -1]); link(id(i + 1, j + 1), id(i + 2, j + 1), [0, 1]);
    } else {
      cut(id(i, j + 1), id(i + 1, j + 1)); cut(id(i, j + 2), id(i + 1, j + 2));
      link(id(i, j + 1), id(i, j + 2), [-1, 0]); link(id(i + 1, j + 1), id(i + 1, j + 2), [1, 0]);
    }
  }
  const at = (n) => [B.X[n % W], B.Y[Math.floor(n / W)]];
  const startNode = adj.keys().next().value, order = [startNode];
  let prev = -1, cur = startNode;
  for (let guard = 0; guard < adj.size; guard++) {
    const next = adj.get(cur).find((x) => x !== prev);
    if (next === startNode || next === undefined) break;
    order.push(next); prev = cur; cur = next;
  }
  const pos = new Map(order.map((n, k) => [n, k]));
  /** The pipe from node a round to node b (a and b joined by the edge left out). */
  const walk = (a, b) => {
    const n = order.length, i = pos.get(a), step = order[(i + 1) % n] === b ? n - 1 : 1, out = [];
    for (let k = 0; k < n; k++) out.push(at(order[(i + k * step) % n]));
    return out;
  };
  const gaps = [];
  for (const { a, b } of edges.values()) gaps.push(Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1]));
  let total = 0;
  for (const g of gaps) total += g;
  return { edges: [...edges.values()].map((e) => ({ ...e, pa: at(e.a), pb: at(e.b) })), walk, length: total, nodes: order.length, ok: order.length === adj.size };
}

/** The best coil of a region: several line layouts tried, the one that covers most kept. */
function coilFor(inp, region, entry) {
  const s = inp.spacing, gmin = 2 * inp.radius;
  const cands = [0, 1].map((axis) => {
    const a = region.marks(axis, true), b = region.marks(axis, false);
    const list = [featureLines(a.marks, s, gmin), featureLines(b.marks, s, gmin), uniformLines(b.lo, b.hi, s), uniformLines(b.lo + s / 2, b.hi, s)];
    const seen = new Set();
    return list.filter((l) => { const k = l.map((x) => Math.round(x)).join(','); if (l.length < 2 || seen.has(k)) return false; seen.add(k); return true; });
  });
  let best = null;
  for (const X of cands[0]) for (const Y of cands[1]) {
    const B = blocksOf(X, Y, region.test);
    if (B.group.length && (!best || B.area > best.area + 1)) best = B;
  }
  if (!best) return null;
  const cyc = cycleOf(best, treeOf(best, inp.pattern, entry));
  if (!cyc.ok) return null;
  const gapList = (L, used) => used.map((i) => L[i + 1] - L[i]).filter((g) => g > 0);
  const ix = [...new Set(best.group.flatMap((k) => [2 * (k % best.I), 2 * (k % best.I) + 1]))].filter((i) => i + 1 < best.X.length);
  const iy = [...new Set(best.group.flatMap((k) => [2 * Math.floor(k / best.I), 2 * Math.floor(k / best.I) + 1]))].filter((i) => i + 1 < best.Y.length);
  const gaps = [...gapList(best.X, ix), ...gapList(best.Y, iy)].filter((g) => g <= s * 1.4);
  // what the blocks occupy, so a lead does not run into the coil
  const rects = best.group.map((k) => { const i = 2 * (k % best.I), j = 2 * Math.floor(k / best.I); return [best.X[i], best.Y[j], best.X[i + 1], best.Y[j + 1]]; });
  for (const k of best.group) {
    const i = 2 * (k % best.I), j = 2 * Math.floor(k / best.I);
    for (const [n] of best.near(k)) if (n > k) {
      const i2 = 2 * (n % best.I), j2 = 2 * Math.floor(n / best.I);
      rects.push([best.X[i], best.Y[j], best.X[i2 + 1], best.Y[j2 + 1]]);
    }
  }
  return { cycle: cyc, rects, gap: [Math.min(...gaps), Math.max(...gaps)] };
}

// ---------------------------------------------------------------------------------------------------------------- one try with k loops in each room
function cellRect(G, c, grow) { const [x, y] = G.center(c); return [x - CELL / 2 - grow, y - CELL / 2 - grow, x + CELL / 2 + grow, y + CELL / 2 + grow]; }
/** The two pipes of a lead, offset from its center line: { flow (left), ret (right) } plan points. */
function offsets(G, cells, dirs) {
  const corners = [];
  for (let i = 0; i < cells.length; i++) {
    const d = dirs[i], next = dirs[i + 1];
    if (i === 0 || i === cells.length - 1 || next !== d) corners.push({ p: G.center(cells[i]), din: d, dout: i === cells.length - 1 ? d : next });
  }
  const left = (d) => [-DIRS[d][1], DIRS[d][0]];
  const side = (sg) => corners.map((c) => {
    const a = left(c.din), b = left(c.dout), turn = c.din !== c.dout;
    return [c.p[0] + sg * (a[0] + (turn ? b[0] : 0)) * LEAD / 2, c.p[1] + sg * (a[1] + (turn ? b[1] : 0)) * LEAD / 2];
  });
  return { flow: side(1), ret: side(-1) };
}

function attempt(inp, G, counts, shift) {
  const { manifold, radius, z } = inp;
  const n = counts.reduce((a, b) => a + b, 0);
  if (n > manifold.free.length) fail('mep.ufh.err.pairs', { need: n, free: manifold.free.length });
  const run = Math.max(2, Math.ceil((2 * radius + LEAD) / CELL));
  const free = G.free.slice();
  const startV = Math.max(650, fanStart(radius) + 340), startRow = Math.floor((startV - G.y0) / CELL);
  const lane = (outlet) => { const x = (outlet - (manifold.count + 1) / 2) * CELL + shift * CELL; return G.at(x, G.y0 + (startRow + 0.5) * CELL); };
  // the ground in front of the manifold belongs to the fan of pipes from its outlets
  const lanes = manifold.free.map(lane);
  const fanX = [Math.min(-manifold.width / 2, ...lanes.map((c) => G.center(c)[0] - CELL / 2)), Math.max(manifold.width / 2, ...lanes.map((c) => G.center(c)[0] + CELL / 2))];
  const fan = [fanX[0], -50, fanX[1], G.y0 + startRow * CELL];
  if (lanes.some((c) => c < 0 || !free[c])) fail('mep.ufh.err.front');
  for (let c = 0; c < free.length; c++) { const [x, y] = G.center(c); if (x > fan[0] && x < fan[2] && y > fan[1] && y < fan[3]) free[c] = 0; }

  const root = G.at(shift * CELL, G.y0 + (startRow + 0.5) * CELL);
  const rootCell = free[root] ? root : lanes[0];
  const tree = flood(G, free, [rootCell]);

  // ---- each room's pieces and where each piece's lead goes
  const pieces = [];
  inp.targets.forEach((t, ti) => {
    const k = counts[ti], bb = boxOf(t.poly);
    const inside = [];
    for (let c = 0; c < free.length; c++) if (free[c] && tree.dist[c] >= 0) { const [x, y] = G.center(c); if (inPoly(x, y, t.poly) && !(t.holes || []).some((h) => inPoly(x, y, h))) inside.push(c); }
    if (!inside.length) fail('mep.ufh.err.reach', { room: ti });
    const entry = inside.reduce((a, c) => (tree.dist[c] < tree.dist[a] ? c : a));
    // a lead goes at least its first straight length (the manifold's own room)
    const out = inside.filter((c) => Math.floor(c / G.nx) >= startRow + 2 || G.center(c)[0] < fan[0] || G.center(c)[0] > fan[2]);
    const goals = out.length ? out : inside;
    const p = tree.parent[entry];
    // strips run away from the wall the leads come in through
    let axis = p >= 0 && Math.abs(entry - p) === 1 ? 1 : 0;
    const need = k * 5 * inp.spacing;
    if (bb[axis + 2] - bb[axis] < need && bb[3 - axis] - bb[1 - axis] > bb[axis + 2] - bb[axis]) axis = 1 - axis;
    // the way in: which side of it each strip lies (smaller = further left)
    const head = p >= 0 ? [Math.sign(G.center(entry)[0] - G.center(p)[0]), Math.sign(G.center(entry)[1] - G.center(p)[1])] : [0, 1];
    const leftward = [-head[1], head[0]][axis] || (axis === 0 ? -1 : 1);
    const total = roomArea(t), cuts = [bb[axis]];
    for (let i = 1; i < k; i++) {
      let lo = bb[axis], hi = bb[axis + 2];
      for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; if (bandArea(t, axis, bb[axis], m) < total * i / k) lo = m; else hi = m; }
      cuts.push((lo + hi) / 2);
    }
    cuts.push(bb[axis + 2]);
    for (let i = 0; i < k; i++) {
      const band = k === 1 ? null : { axis, lo: i === 0 ? bb[axis] : cuts[i] + inp.spacing / 2, hi: i === k - 1 ? bb[axis + 2] : cuts[i + 1] - inp.spacing / 2 };
      const here = (k === 1 ? goals : goals.filter((c) => { const v = G.center(c)[axis]; return v > band.lo + CELL / 2 && v < band.hi - CELL / 2; }));
      if (!here.length) fail('mep.ufh.err.reach', { room: ti });
      const mid = (cuts[i] + cuts[i + 1]) / 2;
      const score = (c) => tree.dist[c] + Math.abs(G.center(c)[axis] - mid) / CELL * 0.2;
      pieces.push({ ti, room: t, band, target: here.reduce((a, c) => (score(c) < score(a) ? c : a)), goals: new Set(here), place: -leftward * i, area: k === 1 ? total : bandArea(t, axis, cuts[i], cuts[i + 1]) });
    }
  });

  // ---- outlets in left-to-right order, so that pairs need not cross
  const order = planarOrder(G, tree, rootCell, pieces.map((p) => p.target));
  pieces.sort((a, b) => order.indexOf(a.target) - order.indexOf(b.target));
  // the strips of one room take that room's places in their own left-to-right order, whatever the flood made of their ends
  for (const ti of new Set(pieces.map((p) => p.ti))) {
    const at = pieces.map((p, i) => (p.ti === ti ? i : -1)).filter((i) => i >= 0);
    const mine = at.map((i) => pieces[i]).sort((a, b) => a.place - b.place);
    at.forEach((i, k) => { pieces[i] = mine[k]; });
  }
  const use = manifold.free.slice(0, n);
  pieces.forEach((p, i) => { p.outlet = use[i]; p.lane = lane(use[i]); });

  // ---- route every lead; a few orders are tried
  const idx = pieces.map((_, i) => i);
  const ends = []; for (let a = 0, b = idx.length - 1; a <= b; a++, b--) { ends.push(a); if (a !== b) ends.push(b); }
  const far = idx.slice().sort((a, b) => tree.dist[pieces[b].target] - tree.dist[pieces[a].target]);
  let routed = null, stuck = 0;
  for (const seq of [far, ends, idx, idx.slice().reverse(), far.slice().reverse()]) {
    const f = free.slice(), out = new Array(pieces.length);
    for (const c of lanes) { f[c] = 0; if (use.includes(manifold.free[lanes.indexOf(c)])) f[c + G.nx] = 0; }
    let ok = true;
    for (const i of seq) {
      const p = pieces[i];
      f[p.lane] = 1; f[p.lane + G.nx] = free[p.lane + G.nx];
      const r = route(G, f, [{ cell: p.lane, dir: 0, run: run - 2, cost: 0 }], (c) => p.goals.has(c), run);
      if (!r) { ok = false; stuck = p.ti; break; }
      for (const c of r.cells) f[c] = 0;
      out[i] = r;
    }
    if (ok) { routed = out; break; }
  }
  if (!routed) fail('mep.ufh.err.route', { room: stuck });

  // ---- one piece at a time: a coil in what is left, then its lead turned into it
  const taken = free.slice();
  for (const r of routed) for (const c of r.cells) taken[c] = 0;
  const leadRects = routed.flatMap((r) => r.cells.map((c) => cellRect(G, c, LEAD / 2)));
  // pipes already drawn: a coil keeps off them, and no new loop may touch them
  const old = (inp.blocked || []).flatMap((path) => path.slice(1).map((b, i) => { const a = path[i]; return [Math.min(a[0], b[0]) - LEAD, Math.min(a[1], b[1]) - LEAD, Math.max(a[0], b[0]) + LEAD, Math.max(a[1], b[1]) + LEAD]; }));
  const coils = [], done = (inp.blocked || []).slice(), loops = [];
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i], r = routed[i], bb = boxOf(p.room.poly);
    const near = [...old, ...leadRects].filter((q) => q[2] > bb[0] && q[0] < bb[2] && q[3] > bb[1] && q[1] < bb[3]);
    let made = null, coil = null, any = false;
    // where the lead ends hard against its coil, a little ground is left for it to turn in
    for (const pocket of [0, 150, 300, 450]) {
      const region = coilRegion(inp, p.room, p.band, [...near, fan, ...coils.flatMap((c) => c.rects), ...(pocket ? [cellRect(G, r.cells[r.cells.length - 1], pocket)] : [])]);
      coil = coilFor(inp, region, G.center(p.target));
      if (!coil) continue;
      any = true;
      made = join(p, r, coil);
      if (made) break;
    }
    if (!any) fail('mep.ufh.err.nofit', { room: p.ti });
    if (!made) fail('mep.ufh.err.join', { room: p.ti });
    coils.push(coil);
    for (const c of made.cells) { taken[c] = 0; leadRects.push(cellRect(G, c, LEAD / 2)); }
    done.push(made.f3.pts);
    loops.push({ target: p.ti, outlet: p.outlet, points: made.path.map((q) => q.map((x) => Math.round(x * 1000) / 1000)), length: made.f3.length, coilLength: coil.cycle.length, area: p.area, gap: coil.gap, covered: Math.min(1, coil.cycle.length * inp.spacing / Math.max(1, p.area)) });
  }
  // a later lead's turn may have gone where an earlier coil is not: all loops are looked at together once more
  for (let i = 1; i < done.length; i++) for (let j = 0; j < i; j++) if (i >= (inp.blocked || []).length && pathClash(done[i], done[j], inp.od + 2)) fail('mep.ufh.err.join', { room: 0 });
  return loops;

  /** The lead turned into its coil: it may leave its own route anywhere inside its room (or near its end). null when no way is found. */
  function join(p, r, coil) {
    const f = taken.slice();
    for (const coilBefore of coils) blockRects(f, coilBefore.rects);
    blockRects(f, coil.rects);
    const starts = [];
    for (let k = 0; k < r.cells.length; k++) {
      const [x, y] = G.center(r.cells[k]);
      f[r.cells[k]] = 0;
      if (k < r.cells.length - 6 && !inPoly(x, y, p.room.poly)) continue;
      let straight = 1;
      while (k - straight >= 0 && r.dirs[k - straight] === r.dirs[k] && straight < run) straight++;
      if (k - straight < 0) straight--;   // the lane's own cell is where the fan comes in, not a straight length
      starts.push({ cell: r.cells[k], dir: r.dirs[k], run: k === 0 ? run - 2 : Math.max(0, straight), cost: k, tag: k });
    }
    let tried = 0, made = null;
    // one search: each way into the coil is made into a pipe and checked as it is reached
    const hit = (c, d, straight, way) => {
      if (tried > 120) return true;
      if (straight < 2) return null;
      const [x, y] = G.center(c), dx = DIRS[d][0], dy = DIRS[d][1];
      let w = null;
      for (const E of coil.cycle.edges) {
        if (E.normal[0] !== -dx || E.normal[1] !== -dy) continue;
        const mx = (E.pa[0] + E.pb[0]) / 2, my = (E.pa[1] + E.pb[1]) / 2;
        const ahead = (mx - x) * dx + (my - y) * dy, off = Math.abs((mx - x) * dy - (my - y) * dx);
        if (ahead < JOIN[0] || ahead > JOIN[1] || off > Math.max(130, ahead * 0.8)) continue;
        w ||= way();
        if (!w) return null;
        const cells = [...r.cells.slice(0, w.tag), ...w.cells], dirs = [...r.dirs.slice(0, w.tag), ...w.dirs];
        if (new Set(cells).size !== cells.length) return null;
        tried++;
        const path = pipeOf(inp, G, cells, dirs, coil, E, p.outlet);
        const f3 = filletPath(path, radius);
        if (!f3.ok || pathClash(f3.pts, f3.pts, inp.od + 2) || done.some((o) => pathClash(f3.pts, o, inp.od + 2))) continue;
        made = { path, f3, cells };
        return true;
      }
      return null;
    };
    route(G, f, starts, hit, run);
    return made;
  }
  function blockRects(f, rects) {
    for (const q of rects) for (let x = q[0] - 60; x < q[2] + 60 + CELL; x += CELL) for (let y = q[1] - 60; y < q[3] + 60 + CELL; y += CELL) {
      const c = G.at(Math.min(x, q[2] + 60), Math.min(y, q[3] + 60));
      if (c < 0) continue;
      const r = cellRect(G, c, 0);
      if (r[0] < q[2] + LEAD / 2 && r[2] > q[0] - LEAD / 2 && r[1] < q[3] + LEAD / 2 && r[3] > q[1] - LEAD / 2) f[c] = 0;
    }
  }

  function pipeOf(I, Gr, cells, dirs, coil, E, outlet) {
    const o = offsets(Gr, cells, dirs);
    const port = I.manifold.ports[outlet];
    const d = DIRS[dirs[dirs.length - 1]], left = [-d[1], d[0]];
    const side = (q) => q[0] * left[0] + q[1] * left[1];
    const [A, B] = side(E.pa) > side(E.pb) ? [E.a, E.b] : [E.b, E.a];
    const walk = coil.cycle.walk(A, B);
    // from the outlet down to the floor, out of the manifold's way, then across to the lead's lane
    const q = 12.5, v1 = fanStart(I.radius, Math.max(port.flow[1], port.ret[1]));
    if (Math.min(port.flow[2], port.ret[2]) - z < I.radius + 20) fail('mep.ufh.err.low');
    const down = (pt, sg) => [[pt[0], pt[1], pt[2]], [pt[0] + sg * q, pt[1], z], [pt[0] + sg * q, v1, z]];
    const flat = (list) => list.map((p) => [p[0], p[1], z]);
    return tidyPath([...down(port.flow, -1), ...flat(o.flow), ...flat(walk), ...flat(o.ret).reverse(), ...down(port.ret, 1).reverse()]);
  }
}

/** The floor a set of loops heats in one room (their coils' own areas). */
const heated = (inp, loops, t) => loops.filter((l) => l.target === t).reduce((n, l) => n + l.covered * l.area, 0) / Math.max(1, roomArea(inp.targets[t]));
/** A room the leads cut in two gets a loop for the other side too, while there are outlets: kept only when it clearly heats more. */
function fuller(inp, G, counts, shift, loops, until) {
  let best = loops;
  inp.targets.forEach((_, t) => {
    if (heated(inp, best, t) >= 0.7 || Date.now() > until || counts.reduce((a, b) => a + b, 0) >= inp.manifold.free.length) return;
    const more = counts.slice();
    more[t]++;
    let next;
    try { next = attempt(inp, G, more, shift); } catch (e) { if (!e.key) throw e; return; }
    if (next.every((l) => l.length <= inp.maxLength) && heated(inp, next, t) > heated(inp, best, t) + 0.15 && inp.targets.every((__, j) => j === t || heated(inp, next, j) > heated(inp, best, j) - 0.05)) { best = next; counts[t]++; }
  });
  return best;
}

export function planUfh(input) {
  const inp = { obstacles: [], passages: [], walls: [], blocked: [], pattern: 'meander', z: 40, ...input };
  if (!(inp.od > 0) || !(inp.radius >= inp.od * 2)) fail('mep.ufh.err.size');
  if (!(inp.spacing >= 2 * inp.radius - 0.01)) fail('mep.ufh.err.radius', { spacing: inp.spacing, need: 2 * inp.radius });
  if (!(inp.clearance >= inp.od) || !(inp.maxLength > 5000) || !(inp.spacing <= 600)) fail('mep.ufh.err.size');
  if (!inp.targets.length) fail('mep.ufh.err.norooms');
  if (!inp.manifold.free.length) fail('mep.ufh.err.pairs', { need: 1, free: 0 });
  let lastError = null;
  const until = Date.now() + (inp.budget || 20000);
  // first with only as many loops as the lengths ask for, then (a lead that cannot be turned into its coil) with a few more
  for (const [spare, shift] of [0, 3].flatMap((n) => [0, -1, 1, -2, 2, -4, 4, -6, 6].map((x) => [n, x]))) {
    // the shifted tries look for room in front of the manifold; other troubles get a few of them only
    if (lastError && (Date.now() > until || (lastError.key !== 'mep.ufh.err.front' && Math.abs(shift) > 2))) continue;
    const G = makeGrid(inp, shift);
    // first guess of how many loops a room needs, by its area and its distance
    const counts = inp.targets.map((t) => {
      const bb = boxOf(t.poly), dist = Math.abs((bb[0] + bb[2]) / 2) + Math.abs((bb[1] + bb[3]) / 2);
      const spare = inp.maxLength - Math.min(inp.maxLength * 0.6, 2 * Math.max(0, dist - Math.max(bb[2] - bb[0], bb[3] - bb[1]) / 2));
      return Math.max(1, Math.ceil(roomArea(t) * 0.9 / inp.spacing / spare));
    });
    try {
      let extra = 0, first = null;
      for (let tries = 0; tries < 24; tries++) {
        let loops;
        try { loops = attempt(inp, G, counts, shift); }
        catch (e) {
          // a lead that cannot be turned into its coil: the same room cut into one more loop often can
          if (['mep.ufh.err.join', 'mep.ufh.err.route', 'mep.ufh.err.nofit'].includes(e.key) && extra < spare && Date.now() < until && counts.reduce((a, b) => a + b, 0) < inp.manifold.free.length) { first ||= e; extra++; counts[e.fill?.room || 0]++; continue; }
          throw first || e;
        }
        const over = loops.filter((l) => l.length > inp.maxLength);
        if (!over.length) return { loops: fuller(inp, G, counts, shift, loops, until), radius: inp.radius };
        const worst = over.reduce((a, l) => (l.length > a.length ? l : a));
        if (worst.length - worst.coilLength > inp.maxLength * 0.85) fail('mep.ufh.err.leads', { room: worst.target, length: worst.length - worst.coilLength });
        for (const t of new Set(over.map((l) => l.target))) counts[t]++;
      }
      fail('mep.ufh.err.leads', { room: 0, length: inp.maxLength });
    } catch (e) {
      if (!e.key) throw e;
      if (['mep.ufh.err.pairs', 'mep.ufh.err.leads', 'mep.ufh.err.low'].includes(e.key)) throw e;
      // the first reason is the one said (the shifted tries only look for room in front of the manifold)
      if (!lastError || lastError.key === 'mep.ufh.err.front') lastError = e;
    }
  }
  throw lastError;
}

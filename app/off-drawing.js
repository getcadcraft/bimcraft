/* SPDX-License-Identifier: Apache-2.0 */
/**
 * off-drawing.js — do the walls and columns sit on the drawing kept under the plan? (the Design checks group "Against the drawing").
 * DOM-free and host-free: plain data in (off-drawing-read.js makes it from a model), findings out.
 * Node: tools/bimcraft-test/off-drawing-test.mjs. Lengths in mm, x/y in the plan of each level.
 *
 *   walls    = [{ guid, storey, name, a, b, t, bulge?, zoomAt? }]
 *   columns  = [{ guid, storey, name, at, zoomAt? }]
 *   drawings = [{ storey, lines: [[x, y, …]] (flat polylines, the first `straight` of them straight), straight, points: [[x, y]] }]
 *
 *   cleanOffDrawing(raw) → { values: { tol, share (%), search }, from: { field: 'yours' | 'start' }, problems }
 *   offDrawingFindings({ walls, columns, drawings }, figures) → { findings, counted: { walls, columns, levels }, skipped: { levels, elements, curved } }
 *
 * A wall passes when at least `share` of its length lies on drawn lines with its center line, its left face or its right face
 * (lines parallel within 1 degree, `tol` across; pieces in line add up, so door gaps do not matter much). Half a thickness at each
 * end is not measured: there a joined wall runs to the center of the wall it meets, past the end of the line.
 */
export const OFF_START = { tol: 10, share: 80, search: 600 };
export const OFF_FIELDS = Object.keys(OFF_START);
export const OFF_LIMITS = { tol: [1, 500], share: [30, 100], search: [50, 5000] };
export const MARK_BOX = 2000;   // a closed shape up to this size either way can mark a column
const PARALLEL = Math.sin(Math.PI / 180), CELL = 2000, LONG = 64, JOIN = 1;

/** The figures a person typed over the starting ones; 0, empty, junk or out of limits reads as the start. Never throws. */
export function cleanOffDrawing(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}, values = {}, from = {}, problems = [];
  for (const k of OFF_FIELDS) {
    const v = src[k], n = Number(v), [lo, hi] = OFF_LIMITS[k];
    const blank = v === undefined || v === null || v === '' || n === 0;
    if (!blank && Number.isFinite(n) && n >= lo - 1e-6 && n <= hi + 1e-6) { values[k] = n; from[k] = 'yours'; continue; }
    values[k] = OFF_START[k]; from[k] = 'start';
    if (!blank) problems.push({ field: k, lo, hi });
  }
  return { values, from, problems };
}

// ---- what of a drawing is looked at, made once per drawing (keyed by its line list, which readUnderlays caches)
const prepared = new WeakMap();

function gridOf(segs) {
  const grid = new Map(), long = [];
  segs.forEach((s) => {
    const i0 = Math.floor(Math.min(s[0], s[2]) / CELL), i1 = Math.floor(Math.max(s[0], s[2]) / CELL), j0 = Math.floor(Math.min(s[1], s[3]) / CELL), j1 = Math.floor(Math.max(s[1], s[3]) / CELL);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > LONG) { long.push(s); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(s); }
  });
  return { grid, long };
}
/** The straight pieces that may come within `pad` of the box round a → b. */
function around(index, a, b, pad) {
  const out = new Set(index.long);
  const i0 = Math.floor((Math.min(a[0], b[0]) - pad) / CELL), i1 = Math.floor((Math.max(a[0], b[0]) + pad) / CELL), j0 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL), j1 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of index.grid.get(i + ',' + j) || []) out.add(s);
  return out;
}

/** Area centroid of a ring (no repeated last point), or null when it has no area or is bigger than MARK_BOX. */
function ringCenter(ring) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 - x0 > MARK_BOX || y1 - y0 > MARK_BOX) return null;
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], k = (p[0] - x0) * (q[1] - y0) - (q[0] - x0) * (p[1] - y0);
    a += k; cx += (p[0] + q[0] - 2 * x0) * k; cy += (p[1] + q[1] - 2 * y0) * k;
  }
  if (Math.abs(a) < 1) return null;
  return [x0 + cx / (3 * a), y0 + cy / (3 * a)];
}

/** The centers of the small closed shapes of the straight lines: closed polylines, and loops of pieces joined end to end. */
export function closedCenters(lines, straight = lines.length) {
  const out = [], open = [];
  const add = (ring) => { const c = ring.length > 2 ? ringCenter(ring) : null; if (c) out.push(c); };
  for (let id = 0; id < straight; id++) {
    const f = lines[id], n = f.length / 2;
    if (n >= 4 && Math.hypot(f[0] - f[f.length - 2], f[1] - f[f.length - 1]) <= JOIN) { const ring = []; for (let i = 0; i < n - 1; i++) ring.push([f[2 * i], f[2 * i + 1]]); add(ring); }
    else if (n >= 2) open.push(f);
  }
  // ends that meet are one node; a group of open pieces where every node joins exactly two is a loop
  const nodes = new Map();
  const node = (x, y) => {
    const i = Math.round(x / JOIN), j = Math.round(y / JOIN);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const got = nodes.get((i + di) + ',' + (j + dj)); if (got && Math.hypot(got.x - x, got.y - y) <= JOIN) return got; }
    const made = { x, y, at: [] };
    nodes.set(i + ',' + j, made);
    return made;
  };
  const pieces = open.map((f) => ({ f, a: node(f[0], f[1]), b: node(f[f.length - 2], f[f.length - 1]) }));
  for (const p of pieces) { p.a.at.push(p); p.b.at.push(p); }
  const used = new Set();
  for (const first of pieces) {
    if (used.has(first)) continue;
    const ring = [];
    let p = first, from = first.a;
    for (;;) {
      if (from.at.length !== 2 || used.has(p)) break;
      used.add(p);
      const n = p.f.length / 2, forward = p.a === from;
      for (let k = 0; k < n - 1; k++) { const i = forward ? k : n - 1 - k; ring.push([p.f[2 * i], p.f[2 * i + 1]]); }
      from = forward ? p.b : p.a;
      if (from === first.a) { if (from.at.length === 2) add(ring); break; }
      p = from.at[0] === p ? from.at[1] : from.at[0];
      if (!p) break;
    }
  }
  return out;
}

function prepare(d) {
  let got = prepared.get(d.lines);
  const straight = d.straight ?? d.lines.length;
  if (got && got.straight === straight) return got;
  const segs = [];
  for (let id = 0; id < straight && id < d.lines.length; id++) {
    const f = d.lines[id];
    for (let i = 0; i + 3 < f.length; i += 2) if (Math.hypot(f[i + 2] - f[i], f[i + 3] - f[i + 1]) >= 1) segs.push([f[i], f[i + 1], f[i + 2], f[i + 3]]);
  }
  got = { straight, index: gridOf(segs), centers: closedCenters(d.lines, straight) };
  prepared.set(d.lines, got);
  return got;
}

// ---- walls
/** The length of [s0, s1] that the intervals cover. */
function covered(list) {
  list.sort((p, q) => p[0] - q[0]);
  let total = 0, end = -Infinity;
  for (const [a, b] of list) { if (b <= end) continue; total += b - Math.max(a, end); end = b; }
  return total;
}
/** The parallel pieces beside the measured stretch of a wall: { s0, s1 (along it), d0, d1 (left of its center line, at s0 and s1), mid }. */
function beside(wall, drawings, search) {
  const [ax, ay] = wall.a, dx = wall.b[0] - ax, dy = wall.b[1] - ay, L = Math.hypot(dx, dy), h = wall.t / 2;
  const ux = dx / L, uy = dy / L, trim = Math.min(h, L / 4), from = trim, to = L - trim, out = [];
  for (const d of drawings) {
    for (const s of around(d.index, wall.a, wall.b, search + h)) {
      const sx = s[2] - s[0], sy = s[3] - s[1], l = Math.hypot(sx, sy);
      if (Math.abs(ux * sy - uy * sx) > PARALLEL * l) continue;
      let p0 = (s[0] - ax) * ux + (s[1] - ay) * uy, p1 = (s[2] - ax) * ux + (s[3] - ay) * uy;
      let q0 = (s[1] - ay) * ux - (s[0] - ax) * uy, q1 = (s[3] - ay) * ux - (s[2] - ax) * uy;
      if (p0 > p1) { [p0, p1] = [p1, p0]; [q0, q1] = [q1, q0]; }
      const s0 = Math.max(p0, from), s1 = Math.min(p1, to);
      if (s1 - s0 <= 0.5) continue;
      const at = (x) => q0 + (q1 - q0) * (x - p0) / (p1 - p0);
      const d0 = at(s0), d1 = at(s1), mid = (d0 + d1) / 2;
      if (Math.abs(mid) <= search + h) out.push({ s0, s1, d0, d1, mid });
    }
  }
  out.sort((p, q) => p.mid - q.mid);
  return { pieces: out, span: to - from };
}
/** The part of a piece that lies within tol of the offset `off` (its distance runs straight from d0 to d1). */
function within(p, off, tol) {
  const a = p.d0 - off, b = p.d1 - off, lim = tol + 1e-6;
  if (Math.abs(a) <= lim && Math.abs(b) <= lim) return [p.s0, p.s1];
  if (Math.abs(a - b) < 1e-9) return null;
  const x = (-lim - a) / (b - a), y = (lim - a) / (b - a), lo = Math.max(0, Math.min(x, y)), hi = Math.min(1, Math.max(x, y));
  return hi > lo ? [p.s0 + (p.s1 - p.s0) * lo, p.s0 + (p.s1 - p.s0) * hi] : null;
}
/** How much of the wall lies on lines if it were moved back by `delta`: per reference (center, left face, right face) → { best, sum }. */
function shares({ pieces, span }, h, delta, tol) {
  let best = 0, sum = 0;
  for (const r of [0, h, -h]) {
    const off = r + delta, list = [];
    // pieces are sorted by mid; a 1 degree piece can lean by far less than the margin taken here
    let lo = 0, hi = pieces.length;
    const margin = tol + 0.02 * span;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pieces[m].mid < off - margin) lo = m + 1; else hi = m; }
    for (let i = lo; i < pieces.length && pieces[i].mid <= off + margin; i++) { const got = within(pieces[i], off, tol); if (got) list.push(got); }
    const share = covered(list) / span;
    if (share > best) best = share;
    sum += share;
  }
  return { best, sum };
}

/** → null (on the drawing) or { kind, delta? (mm left of where the drawing has it), share? } */
export function wallAgainst(wall, drawings, { tol, share, search }) {
  const near = beside(wall, drawings, search), h = wall.t / 2, need = share / 100 - 1e-6;
  const here = shares(near, h, 0, tol);
  if (here.best >= need) return null;
  // every offset that would put one reference on one of the lines, gathered into groups no wider than the tolerance
  const deltas = [];
  for (const p of near.pieces) for (const r of [0, h, -h]) { const d = p.mid - r; if (Math.abs(d) <= search) deltas.push(d); }
  if (!deltas.length) return { kind: 'wallnoline' };
  deltas.sort((x, y) => x - y);
  let found = null, most = here.best;
  for (let i = 0; i < deltas.length;) {
    let j = i + 1;
    while (j < deltas.length && deltas[j] - deltas[i] <= tol) j++;
    const delta = deltas[(i + j - 1) >> 1];
    i = j;
    const got = shares(near, h, delta, tol);
    if (got.best > most) most = got.best;
    if (got.best < need || Math.abs(delta) <= tol) continue;
    // a wall between two drawn faces puts both on a line at once: that offset wins over one face alone; then the smaller move
    const score = Math.round(got.sum * 10);
    if (!found || score > found.score || (score === found.score && Math.abs(delta) < Math.abs(found.delta))) found = { score, delta };
  }
  return found ? { kind: 'walloff', delta: found.delta } : { kind: 'wallpartly', share: Math.min(Math.floor(most * 100), share - 1) };
}

/** → null (on a mark) or { kind, dx, dy (from the mark to the column), dist } */
export function columnAgainst(at, marks, { tol, search }) {
  let best = null;
  for (const m of marks) {
    const d = Math.hypot(at[0] - m[0], at[1] - m[1]);
    if (!best || d < best.dist) best = { dist: d, dx: at[0] - m[0], dy: at[1] - m[1] };
  }
  if (best && best.dist <= tol + 1e-6) return null;
  return !best || best.dist > search ? { kind: 'columnnomark' } : { kind: 'columnoff', ...best };
}

/** Which side of the plan a finding's `out` vector points to: 'right' | 'left' | 'top' | 'bottom'. */
export const sideOf = ([x, y]) => (Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'top' : 'bottom'));

const RESTS = { walloff: 'tol', columnoff: 'tol', wallpartly: 'share', wallnoline: 'search', columnnomark: 'search' };

export function offDrawingFindings({ walls = [], columns = [], drawings = [] } = {}, figures = cleanOffDrawing()) {
  const v = figures.values, byLevel = new Map();
  for (const d of drawings) { let l = byLevel.get(d.storey); if (!l) byLevel.set(d.storey, (l = [])); l.push({ ...prepare(d), points: d.points || [] }); }
  const findings = [], levels = new Set(), bare = new Set(), counted = { walls: 0, columns: 0, levels: 0 }, skipped = { levels: 0, elements: 0, curved: 0 };
  const add = (e, kind, extra, figs) => findings.push({ id: 'offdrawing:' + kind + ':' + e.guid, group: 'offdrawing', kind, level: 'look', vars: { name: e.name, ...extra.vars }, figures: figs, guids: [e.guid], storey: e.storey,
    basis: { kind: 'ours', yours: figures.from[RESTS[kind]] === 'yours' }, ...(extra.out ? { out: extra.out } : {}), ...(e.zoomAt ? { zoomAt: e.zoomAt } : {}) });
  const has = (e) => { if (byLevel.has(e.storey)) { levels.add(e.storey); return byLevel.get(e.storey); } bare.add(e.storey); skipped.elements++; return null; };
  for (const w of walls) {
    const here = has(w);
    if (!here) continue;
    if (w.bulge) { skipped.curved++; continue; }   // curved walls are not compared, and never reported
    if (!(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 1)) continue;
    counted.walls++;
    const got = wallAgainst(w, here, v);
    if (!got) continue;
    if (got.kind === 'walloff') {
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), nx = -(w.b[1] - w.a[1]) / L, ny = (w.b[0] - w.a[0]) / L, dist = Math.abs(got.delta);
      // the lines are `delta` to the left of where they would have to be, so the wall stands the other way from them
      add(w, got.kind, { vars: { dist }, out: [-got.delta * nx, -got.delta * ny] }, [{ id: 'offBy', value: dist, unit: 'mm' }]);
    } else if (got.kind === 'wallpartly') add(w, got.kind, { vars: { share: got.share } }, []);
    else add(w, got.kind, { vars: {} }, []);
  }
  for (const c of columns) {
    const here = has(c);
    if (!here) continue;
    counted.columns++;
    const marks = [];
    for (const d of here) { for (const m of d.centers) marks.push(m); for (const m of d.points) marks.push(m); }
    const got = columnAgainst(c.at, marks, v);
    if (!got) continue;
    if (got.kind === 'columnoff') add(c, got.kind, { vars: { dist: got.dist }, out: [got.dx, got.dy] }, [{ id: 'offBy', value: got.dist, unit: 'mm' }]);
    else add(c, got.kind, { vars: {} }, []);
  }
  counted.levels = levels.size;
  skipped.levels = bare.size;
  return { findings, counted, skipped };
}

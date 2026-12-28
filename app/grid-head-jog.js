/* SPDX-License-Identifier: Apache-2.0 */
/**
 * grid-head-jog.js — grid heads that crowd each other on a plan are moved apart (MW.1248). DOM-free; Node runs
 * tools/bimcraft-test/grid-head-jog-test.mjs. The grid lines are not moved: only where a head is drawn, with a 45 degree piece
 * from the line's end to it. The plan view, the plan PDF, the sheets and DXF / DWG all take their places from placeGridHeads(),
 * each at its own scale.
 *
 *   jogHeads(ends, { headSize = 7, gap = 1 }) → for each end null or { elbow: [x, y], head: [x, y] }   (paper mm)
 *       ends = [{ at: [x, y] (the line's end), dir: [x, y] (the way out), tag, pts?: [[x, y]…] (the head's outline around `at`) }]
 *       The same result whatever order the ends come in.
 *   placeGridHeads(grids, perPaper, { radius = 3.5, gap, crop }) → one { a, b, start, end } for each grid of a scene
 *       perPaper = plan mm per paper mm. a, b = where the straight line now ends; start / end = null, or the point (plan mm) the
 *       angled piece from a / b runs to, which is where that head stands.
 */
import { headItems, gridEnds } from './anno-heads.js';

export const JOG_GAP = 1;   // paper mm between two heads
const PARALLEL = 0.01;      // as model-grids.js gridSpacing: the sine of the angle under which two lines count as parallel

const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const byTag = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true }) || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

/** The direction of a line without its way round: angle in (-small, 180° - small]. */
function lineDir(d) {
  let a = Math.atan2(d[1], d[0]);
  if (a < -PARALLEL / 2) a += Math.PI;
  if (a >= Math.PI - PARALLEL / 2) a -= Math.PI;
  return a;
}

/** A head of the group: s across the lines, t outward along them; lo..hi and t0..t1 = its box around that point. */
function measure(e, d, headSize) {
  const n = [-d[1], d[0]], side = dot(e.dir, d) >= 0 ? 1 : -1, o = [d[0] * side, d[1] * side];
  const h = headSize / 2, q = [-e.dir[1], e.dir[0]];
  const pts = e.pts?.length ? e.pts : [[0, h], [0, -h], [headSize, h], [headSize, -h]].map(([u, v]) => [e.at[0] + e.dir[0] * u + q[0] * v, e.at[1] + e.dir[1] * u + q[1] * v]);
  const s = dot(e.at, n), t = dot(e.at, o);
  let lo = Infinity, hi = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const p of pts) { const u = dot(p, n) - s, v = dot(p, o) - t; lo = Math.min(lo, u); hi = Math.max(hi, u); t0 = Math.min(t0, v); t1 = Math.max(t1, v); }
  return { e, n, o, side, s, t, lo, hi, t0, t1, off: 0 };
}
const alongMeet = (p, q, gap) => p.t + p.t0 < q.t + q.t1 + gap - 1e-9 && q.t + q.t0 < p.t + p.t1 + gap - 1e-9;
const acrossMeet = (p, q, gap) => p.s + p.off + p.lo < q.s + q.off + q.hi + gap - 1e-9 && q.s + q.off + q.lo < p.s + p.off + p.hi + gap - 1e-9;

/** One run of crowded heads: the middle one stays (of two middle ones, the earlier label), the others fan out both ways. */
function fan(run, gap) {
  const n = run.length;
  let mid = (n - 1) >> 1;
  if (n % 2 === 0 && byTag(run[mid + 1].e.tag, run[mid].e.tag) < 0) mid += 1;
  for (const h of run) h.off = 0;
  for (const step of [1, -1]) {
    for (let i = mid + step; i >= 0 && i < n; i += step) {
      const h = run[i];
      for (let j = mid; j !== i; j += step) {
        const p = run[j];
        if (!alongMeet(h, p, gap)) continue;
        const need = step > 0 ? p.s + p.off + p.hi + gap - h.lo - h.s : p.s + p.off + p.lo - gap - h.hi - h.s;
        if (step > 0 ? need > h.off : need < h.off) h.off = need;
      }
    }
  }
}

export function jogHeads(ends, { headSize = 7, gap = JOG_GAP } = {}) {
  const out = ends.map(() => null);
  // parallel lines together, whatever order they come in
  const list = ends.map((e, i) => ({ e, i, a: lineDir(e.dir) })).sort((p, q) => p.a - q.a || byTag(p.e.tag, q.e.tag) || p.e.at[0] - q.e.at[0] || p.e.at[1] - q.e.at[1]);
  const groups = [];
  for (const x of list) {
    const g = groups.find((y) => Math.abs(Math.sin(x.a - y.a)) < PARALLEL);
    if (g) g.all.push(x); else groups.push({ a: x.a, all: [x] });
  }
  for (const g of groups) {
    const d = [Math.cos(g.a), Math.sin(g.a)];
    for (const side of [1, -1]) {   // the heads at one end of the lines with each other, then those at the other
      const heads = g.all.map((x) => ({ ...measure(x.e, d, headSize), i: x.i })).filter((h) => h.side === side)
        .sort((p, q) => (Math.abs(p.s - q.s) > 1e-6 ? p.s - q.s : byTag(p.e.tag, q.e.tag) || p.t - q.t));
      let runs = heads.map((h) => [h]);
      for (let merged = true; merged;) {
        merged = false;
        find: for (let i = 0; i < runs.length; i++) {
          for (let j = i + 1; j < runs.length; j++) {
            if (!runs[i].some((p) => runs[j].some((q) => alongMeet(p, q, gap) && acrossMeet(p, q, gap)))) continue;
            runs[i] = [...runs[i], ...runs[j]].sort((p, q) => heads.indexOf(p) - heads.indexOf(q));
            runs.splice(j, 1);
            fan(runs[i], gap);
            merged = true;
            break find;
          }
        }
      }
      for (const h of heads) {
        if (Math.abs(h.off) < 1e-6) continue;
        const k = Math.abs(h.off);   // a 45 degree piece: as far out as it goes sideways
        out[h.i] = { elbow: [h.e.at[0], h.e.at[1]], head: [h.e.at[0] + h.o[0] * k + h.n[0] * h.off, h.e.at[1] + h.o[1] * k + h.n[1] * h.off] };
      }
    }
  }
  return out;
}

/** The outline points of a head at `at` going `dir` (paper mm): the built-in bubble, or a drawn head's own extents. */
function headPoints(head, at, dir, tag, radius) {
  if (head === 'builtin') {
    const c = [at[0] + dir[0] * radius, at[1] + dir[1] * radius], q = [-dir[1], dir[0]];
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => [c[0] + (dir[0] * u + q[0] * v) * radius, c[1] + (dir[1] * u + q[1] * v) * radius]);
  }
  const pts = [];
  for (const it of headItems(head, at, dir, { Label: tag })) {
    if (it.t === 'line') pts.push(...it.pts);
    else if (it.t === 'fill') for (const p of it.polys) pts.push(...p);
    else { const w = 0.3 * it.h * String(it.s).length, h = 0.5 * it.h; pts.push([it.mid[0] - w, it.mid[1] - h], [it.mid[0] + w, it.mid[1] + h]); }
  }
  return pts;
}

/**
 * Where the heads of a scene's grid lines stand. Lines of a grid with the setting off (x.jog === false) and ends with no head
 * take no part. `crop` [x0, y0, x1, y1] (plan mm): a moved head that would leave it starts its angled piece further back.
 */
export function placeGridHeads(grids, perPaper, { radius = 3.5, gap = JOG_GAP, crop = null } = {}) {
  const out = (grids || []).map((x) => ({ a: x.a, b: x.b, start: null, end: null }));
  if (!(perPaper > 0)) return out;
  const ends = [], where = [], K = (p) => [p[0] / perPaper, p[1] / perPaper];
  (grids || []).forEach((x, i) => {
    if (x.jog === false) return;
    const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
    if (!(L > 0)) return;
    const u = [(x.b[0] - x.a[0]) / L, (x.b[1] - x.a[1]) / L], heads = gridEnds(x);
    for (const [key, p, s] of [['start', x.a, -1], ['end', x.b, 1]]) {
      const head = heads[key];
      if (!head) continue;
      const at = K(p), dir = [u[0] * s, u[1] * s];
      ends.push({ at, dir, tag: String(x.tag), pts: headPoints(head, at, dir, x.tag, radius) });
      where.push({ i, key, len: L });
    }
  });
  jogHeads(ends, { headSize: radius * 2, gap }).forEach((r, j) => {
    if (!r) return;
    const { i, key, len } = where[j], e = ends[j];
    let elbow = r.elbow, head = r.head;
    if (crop) {
      // how far the head now reaches past the crop's edge, along the line
      let over = 0;
      for (const p of e.pts) for (const k of [0, 1]) {
        if (Math.abs(e.dir[k]) < 1e-9) continue;
        const v = p[k] + head[k] - e.at[k], edge = (e.dir[k] > 0 ? crop[k + 2] : crop[k]) / perPaper, past = (v - edge) / e.dir[k];
        if (past > over) over = past;
      }
      over = Math.min(over, len / perPaper / 3);
      elbow = [elbow[0] - e.dir[0] * over, elbow[1] - e.dir[1] * over];
      head = [head[0] - e.dir[0] * over, head[1] - e.dir[1] * over];
    }
    out[i][key === 'start' ? 'a' : 'b'] = [elbow[0] * perPaper, elbow[1] * perPaper];
    out[i][key] = [head[0] * perPaper, head[1] * perPaper];
  });
  return out;
}

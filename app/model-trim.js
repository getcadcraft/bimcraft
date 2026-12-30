/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-trim.js — trim, extend and corner drawn walls (0.6 DF.17, session `bim-draw`). No DOM: bin/test-bimcraft.mjs --draw06
 * runs it in Node. Plan millimetres in the storey's own axes.
 *
 * Walls are drawn on their centre line (their justification), so a wall is trimmed or extended along its centre line to the
 * other wall's centre line: model-walls.js wallOutlines then cleans the meeting into a T (or, for a corner, an L).
 *
 *   axisMeet(a, b, c, d) → { t, u, p } | null        where line a→b meets line c→d (t along a→b, u along c→d; null = parallel)
 *   trimPlan(wall, edge, click) → { a, b } | { error }   `wall` trimmed or extended to the wall `edge`: when it crosses the edge,
 *                       the part on the side clicked stays; otherwise its end nearer the meeting point moves there. The meeting
 *                       point must lie on the edge wall (its ends give half its thickness more).
 *   cornerPlan(w1, click1, w2, click2) → [{ a, b }, { a, b }] | { error }   both walls to the point their centre lines meet (each
 *                       keeps its clicked side when it crosses the other)
 *   reshapeWalls(list) → op for IfcEditor.modelChange   list [{ guid, a, b }] (one undo step): each wall's ends moved along its
 *                       own line; a door or window left wholly on a part cut off is deleted with it, one cut through refuses
 *                       the change (model.err.trim.cuts); the walls joined to them, rooms, floors, roofs and what follows them
 *                       are made again as after any wall change.
 *   cutsOpening(wall, plan, openings) → 'model.err.trim.cuts' | null   whether the change would cut through a door or window
 *                       (the UI says so before it tries; reshapeWalls refuses it anyway)
 * MW.271: trimPlan and cornerPlan also take the line elements of line-elements.js: { a, b, t } for a straight one, plus `pts` (3
 * points or more) for a run or railing, which is cut or extended along its own path (the result then carries `pts` too).
 *   reshapeWallsIn(w, items)   the body of reshapeWalls inside a running writer (line-elements.js: walls changed with other kinds)
 * Errors (lang keys): model.err.trim.parallel, model.err.trim.miss, model.err.trim.short, model.err.trim.same, model.err.trim.cuts.
 */
import { op, afterWallMoveFor, settleFor } from './model-ops.js';
import { readWalls, updateWall } from './model-walls.js';
import { readOpenings, deleteOpenings } from './model-openings.js';
import { cross2 as cross, dist2 as len, dot2 as dot, sub2 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

const MIN = 1;   // mm: a wall under 1 mm cannot exist (model-walls.js). 0.10 BK.73: was 50 mm (practice); a wall left under 50 mm is advice now
const err = (key) => ({ error: key });

export function axisMeet(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = cross(r, s);
  if (Math.abs(den) < 1e-3 * Math.hypot(...r) * Math.hypot(...s)) return null;   // within ~0.06°: parallel (walls drawn by hand)
  const ca = sub(c, a), t = cross(ca, s) / den, u = cross(ca, r) / den;
  return { t, u, p: [a[0] + r[0] * t, a[1] + r[1] * t] };
}

/** The wall's new ends for a meeting point at t (along a→b), keeping the side of `click` when the point is inside the wall. */
function toPoint(wall, t, p, click) {
  const L = len(wall.a, wall.b), eps = 0.5 / L;   // half a millimetre
  let out;
  if (t > eps && t < 1 - eps) {
    const tc = dot(sub(click, wall.a), sub(wall.b, wall.a)) / (L * L);
    out = tc < t ? { a: wall.a, b: p } : { a: p, b: wall.b };
  } else if (t <= eps) out = { a: p, b: wall.b };
  else out = { a: wall.a, b: p };
  if (len(out.a, out.b) < MIN) return err('model.err.trim.short');
  return out;
}

// ---- MW.271: paths of three points or more (pipe and duct runs, railings) ----
const isPath = (x) => Array.isArray(x.pts) && x.pts.length > 2;
const ptsOf = (x) => (x.pts?.length >= 2 ? x.pts : [x.a, x.b]);
/** The path's segments with a plan length (a riser has none), each with its station along the path. */
function planSegs(x) {
  const P = ptsOf(x), out = [];
  let s0 = 0;
  for (let i = 0; i + 1 < P.length; i++) { const L = len(P[i], P[i + 1]); if (L >= MIN) out.push({ a: P[i], b: P[i + 1], i, s0, L }); s0 += L; }
  return out;
}
const project = (g, p) => dot(sub(p, g.a), sub(g.b, g.a)) / (g.L * g.L);
const offSeg = (g, p) => { const t = Math.max(0, Math.min(1, project(g, p))); return len(p, [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t]); };
const nearestSeg = (segs, p) => segs.reduce((best, g) => (!best || offSeg(g, p) < offSeg(best, p) ? g : best), null);
/** Where line a→b meets the edge (any of its segments, its ends given half its width more): [{ t, p }], parallel = all parallel. */
function meetEdge(a, b, edge) {
  const hits = [];
  let parallel = true;
  for (const g of planSegs(edge)) {
    const m = axisMeet(a, b, g.a, g.b);
    if (!m) continue;
    parallel = false;
    const slack = (edge.t || 0) / 2 / g.L;
    if (m.u >= -slack - 1e-9 && m.u <= 1 + slack + 1e-9) hits.push(m);
  }
  return { hits, parallel };
}
const asPath = (pts) => {
  const out = pts.filter((q, i) => !i || len(q, pts[i - 1]) >= 0.5 || (pts[i - 1][2] || 0) !== (q[2] || 0));
  let L = 0;
  for (let i = 1; i < out.length; i++) L += len(out[i - 1], out[i]);
  return L < MIN ? err('model.err.trim.short') : { a: out[0], b: out[out.length - 1], pts: out };
};
/** The path cut at point p on segment g, keeping the side clicked. */
function cutPath(x, segs, g, t, p, click) {
  const P = ptsOf(x), at = g.s0 + t * g.L, c = nearestSeg(segs, click);
  const sc = c.s0 + Math.max(0, Math.min(1, project(c, click))) * c.L;
  return asPath(sc < at ? [...P.slice(0, g.i + 1), p] : [p, ...P.slice(g.i + 1)]);
}
function trimPath(x, edge, click) {
  const segs = planSegs(x), P = ptsOf(x);
  if (!segs.length) return err('model.err.trim.short');
  const first = segs[0], last = segs[segs.length - 1], cross_ = [], ext = [];
  let parallel = true;
  for (const g of segs) {
    const r = meetEdge(g.a, g.b, edge);
    if (!r.parallel) parallel = false;
    const eps = 0.5 / g.L;
    for (const m of r.hits) {
      const at = g.s0 + m.t * g.L;
      if (m.t > -eps && m.t < 1 + eps && at > first.s0 + 0.5 && at < last.s0 + last.L - 0.5) cross_.push({ g, ...m });
      if (g === first && m.t <= eps) ext.push({ end: 0, ...m });
      if (g === last && m.t >= 1 - eps) ext.push({ end: 1, ...m });
    }
  }
  if (cross_.length) { cross_.sort((p, q) => len(p.p, click) - len(q.p, click)); const m = cross_[0]; return cutPath(x, segs, m.g, m.t, m.p, click); }
  if (!ext.length) return err(parallel ? 'model.err.trim.parallel' : 'model.err.trim.miss');
  ext.sort((p, q) => len(P[p.end ? P.length - 1 : 0], click) - len(P[q.end ? P.length - 1 : 0], click) || len(p.p, click) - len(q.p, click));
  const m = ext[0];
  return asPath(m.end ? [...P.slice(0, last.i + 1), m.p] : [m.p, ...P.slice(first.i + 1)]);
}
/** One side of a corner: x's segment g to the point p (t along g). */
function cornerSide(x, g, t, p, click) {
  if (!isPath(x)) return toPoint(x, t, p, click);
  const segs = planSegs(x), P = ptsOf(x), eps = 0.5 / g.L, first = segs[0], last = segs[segs.length - 1];
  if (g.i === first.i && t <= eps) return asPath([p, ...P.slice(g.i + 1)]);
  if (g.i === last.i && t >= 1 - eps) return asPath([...P.slice(0, g.i + 1), p]);
  if (t >= -eps && t <= 1 + eps) return cutPath(x, segs, g, t, p, click);
  return err('model.err.trim.miss');
}

/**
 * MW.1183: a ramp goes to the FACE of a solid edge (wall, beam, footing, curtain system). The end that moves: the one beyond which the edge
 * lies; where the edge crosses the ramp, the end nearer the click.
 */
function trimRamp(ramp, edge, click) {
  const r = meetEdge(ramp.a, ramp.b, edge);
  if (!r.hits.length) return err(r.parallel ? 'model.err.trim.parallel' : 'model.err.trim.miss');
  const m = r.hits.sort((p, q) => len(p.p, click) - len(q.p, click))[0];
  const L = len(ramp.a, ramp.b), eps = 0.5 / L, tc = dot(sub(click, ramp.a), sub(ramp.b, ramp.a)) / (L * L);
  const moveB = m.t >= 1 - eps || (m.t > eps && tc >= 0.5);
  const fixed = moveB ? ramp.a : ramp.b;
  let p = m.p;
  if (['wall', 'beam', 'footing', 'curtain'].includes(edge.kind) && edge.t > 0) {
    const Le = len(edge.a, edge.b), sin = Math.abs(cross(sub(edge.b, edge.a), sub(p, fixed))) / (Le * (len(p, fixed) || 1));
    if (!(sin > 0.05)) return err('model.err.trim.parallel');
    const d = edge.t / 2 / sin, back = len(p, fixed);
    if (!(back - d >= MIN)) return err('model.err.trim.short');
    p = [p[0] + (fixed[0] - p[0]) * d / back, p[1] + (fixed[1] - p[1]) * d / back];
  }
  if (len(p, fixed) < MIN) return err('model.err.trim.short');
  return moveB ? { a: ramp.a, b: p } : { a: p, b: ramp.b };
}

export function trimPlan(wall, edge, click) {
  if (wall.guid && wall.guid === edge.guid) return err('model.err.trim.same');
  if (wall.bulge || edge.bulge) return err('comforts.err.curvedtrim');   // 0.6 round 2: curved walls are not trimmed yet
  if (wall.kind === 'ramp') return trimRamp(wall, edge, click);
  if (isPath(wall)) return trimPath(wall, edge, click);
  if (isPath(edge)) {
    const r = meetEdge(wall.a, wall.b, edge);
    if (!r.hits.length) return err(r.parallel ? 'model.err.trim.parallel' : 'model.err.trim.miss');
    const hit = r.hits.sort((p, q) => len(p.p, click) - len(q.p, click))[0];
    return toPoint(wall, hit.t, hit.p, click);
  }
  const m = axisMeet(wall.a, wall.b, edge.a, edge.b);
  if (!m) return err('model.err.trim.parallel');
  const Le = len(edge.a, edge.b), slack = (edge.t || 0) / 2 / Le;
  if (m.u < -slack || m.u > 1 + slack) return err('model.err.trim.miss');
  return toPoint(wall, m.t, m.p, click);
}

export function cornerPlan(w1, click1, w2, click2) {
  if (w1.guid && w1.guid === w2.guid) return err('model.err.trim.same');
  if (w1.bulge || w2.bulge) return err('comforts.err.curvedtrim');   // 0.6 round 2: curved walls are not trimmed yet
  const g1 = isPath(w1) ? nearestSeg(planSegs(w1), click1) : { a: w1.a, b: w1.b, i: 0, s0: 0, L: len(w1.a, w1.b) };
  const g2 = isPath(w2) ? nearestSeg(planSegs(w2), click2) : { a: w2.a, b: w2.b, i: 0, s0: 0, L: len(w2.a, w2.b) };
  const m = axisMeet(g1.a, g1.b, g2.a, g2.b);
  if (!m) return err('model.err.trim.parallel');
  const r1 = cornerSide(w1, g1, m.t, m.p, click1);
  if (r1.error) return r1;
  const r2 = cornerSide(w2, g2, m.u, m.p, click2);
  if (r2.error) return r2;
  return [r1, r2];
}

export function cutsOpening(wall, plan, openings) {
  const u = [(wall.b[0] - wall.a[0]) / len(wall.a, wall.b), (wall.b[1] - wall.a[1]) / len(wall.a, wall.b)];
  const shift = dot(sub(plan.a, wall.a), u), L = len(plan.a, plan.b);
  for (const o of openings.filter((x) => x.wallGuid === wall.guid)) {
    const s0 = o.offset - shift, s1 = s0 + o.width;
    if (!(s1 <= 0.5 || s0 >= L - 0.5) && (s0 < -0.5 || s1 > L + 0.5)) return 'model.err.trim.cuts';
  }
  return null;
}

export function reshapeWalls(list) {
  const items = list.map((x) => ({ guid: x.guid, a: [x.a[0], x.a[1]], b: [x.b[0], x.b[1]] }));
  return op((w) => reshapeWallsIn(w, items));
}

/** The body of reshapeWalls inside a running writer. */
export function reshapeWallsIn(w, items) {
    const before = readWalls(w);
    let ops0 = readOpenings(w, null, before);
    const drop = [], storeys = new Set();
    for (const it of items) {
      const wall = before.find((x) => x.guid === it.guid);
      if (!wall) throw Object.assign(new Error('model.err.nowall'), { key: 'model.err.nowall' });
      storeys.add(wall.storey);
      // doors and windows along the new extent (the wall keeps its line, so offsets shift by the start's move)
      const u = [(wall.b[0] - wall.a[0]) / wall.len, (wall.b[1] - wall.a[1]) / wall.len];
      const shift = dot(sub(it.a, wall.a), u), L = len(it.a, it.b);
      for (const o of ops0.filter((x) => x.wallGuid === it.guid)) {
        const s0 = o.offset - shift, s1 = s0 + o.width;
        if (s1 <= 0.5 || s0 >= L - 0.5) drop.push(o.guid);
        else if (s0 < -0.5 || s1 > L + 0.5) throw Object.assign(new Error('model.err.trim.cuts'), { key: 'model.err.trim.cuts' });
      }
    }
    if (drop.length) { deleteOpenings(w, drop); ops0 = ops0.filter((o) => !drop.includes(o.guid)); }
    const guids = new Set();
    for (const it of items) for (const g of updateWall(w, it.guid, { a: it.a, b: it.b }).guids) guids.add(g);
    afterWallMoveFor(w, before, ops0, [...guids]);
    settleFor(w, [...storeys], [...guids]);
    const ids = items.map((it) => w.byGuid(it.guid));
    return { id: ids[0], ids };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-outline.js — 0.14 MW.490: the maths behind "Floor by outline" drawn from picked walls and the check on finish. No UI.
 *   wallEdge(walls, wall, face) → { a, b, t, wall } | { error: key }   the edge line of one wall; face 'left' | 'right' | 'centre'
 *                                  (the faces are the area-boundary Pick walls' own: room-bounds.js wallFaceLine). A curved wall is refused.
 *   resolveFace(choice, wall, mid) → 'left' | 'right' | 'centre'      'inner' is the face toward `mid`, 'outer' the one away from it
 *   joinEdges(edges, { close }) → { points, errors, open }            edges in pick order joined at the crossings of neighbours (each
 *                                  extended or trimmed to it); errors: { kind:'parallel', edges:[i,j] } (1-based) and { kind:'far', edges }
 *                                  (a crossing farther than one wall thickness past an end); open: the two loose ends [[x,y],[x,y]] or null
 *   outlineOf(items, walls) → { points, errors, open, closed }       items in order: { p:[x,y] } a clicked corner | { wall, face } a picked wall
 *   checkOutline(points, { closed }) → [{ kind, at, edges? }]         kinds: open, crosses, overlap, small; `at` a point, `edges` 1-based numbers
 * A floor made from picked walls is an ordinary floor by outline: it does not follow the walls afterwards.
 */
import { wallFaceLine } from './room-bounds.js';

const EPS = 0.5;   // mm
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const cross2 = (u, v) => u[0] * v[1] - u[1] * v[0];
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];

/** Which side of the wall `mid` is on, as the face on it (inner) or the other (outer). */
export function resolveFace(choice, wall, mid) {
  if (choice === 'left' || choice === 'right' || choice === 'centre') return choice;
  if (choice !== 'inner' && choice !== 'outer') return 'centre';
  const left = cross2(sub(wall.b, wall.a), sub(mid, wall.a)) >= 0;
  return (choice === 'inner') === left ? 'left' : 'right';
}

export function wallEdge(walls, wall, face) {
  if (wall.bulge) return { error: 'model.fl.pick.curved' };
  const [a, b] = wallFaceLine(walls, wall, face);
  if (!(dist(a, b) >= 1)) return { error: 'model.fl.pick.short' };
  return { a, b, t: wall.t || 0, wall: wall.guid };
}

/** The crossing of the infinite lines of two edges, or null when parallel. */
function lineCross(e, f) {
  const d = sub(e.b, e.a), g = sub(f.b, f.a), den = cross2(d, g);
  const lens = Math.hypot(d[0], d[1]) * Math.hypot(g[0], g[1]);
  if (!(Math.abs(den) > 1e-6 * lens)) return null;
  const s = cross2(sub(f.a, e.a), g) / den;
  return [e.a[0] + d[0] * s, e.a[1] + d[1] * s];
}
/** How far past the ends of an edge a point on its line lies (0 when on the segment). */
function pastEnd(e, x) {
  const d = sub(e.b, e.a), L = Math.hypot(d[0], d[1]), s = ((x[0] - e.a[0]) * d[0] + (x[1] - e.a[1]) * d[1]) / L;
  return s < 0 ? -s : s > L ? s - L : 0;
}
/** A joint of two edges: { x } the crossing, or { error }. i, j are 1-based edge numbers for the message. */
function joint(e, f, i, j) {
  const x = lineCross(e, f);
  if (!x) return { error: { kind: 'parallel', edges: [i, j], at: [(e.b[0] + f.a[0]) / 2, (e.b[1] + f.a[1]) / 2] } };
  const far = Math.max(e.t || 0, f.t || 0, 1);
  if (pastEnd(e, x) > far + EPS || pastEnd(f, x) > far + EPS) return { error: { kind: 'far', edges: [i, j], at: x } };
  return { x };
}
const flip = (e) => ({ ...e, a: e.b, b: e.a });

/** Edges in pick order → the outline corners. Each edge is turned so its end is the one nearer the next edge's crossing. */
export function joinEdges(edges, { close = true } = {}) {
  const n = edges.length, errors = [];
  if (!n) return { points: [], errors, open: null };
  if (n === 1) return { points: [edges[0].a, edges[0].b], errors, open: [edges[0].a, edges[0].b] };
  // orient: edge k runs toward the crossing with k+1 (the last one away from the crossing with k-1)
  const E = edges.map((e) => ({ ...e }));
  for (let k = 0; k < n - 1; k++) {
    const x = lineCross(E[k], E[k + 1]);
    if (x && dist(E[k].a, x) < dist(E[k].b, x)) E[k] = flip(E[k]);
    else if (!x && k > 0) { /* parallel: keep the direction that follows the previous end */ if (dist(E[k].a, E[k - 1].b) > dist(E[k].b, E[k - 1].b)) E[k] = flip(E[k]); }
    // the next one starts at the end nearer to the crossing
    const y = lineCross(E[k], E[k + 1]);
    if (y && dist(E[k + 1].b, y) < dist(E[k + 1].a, y)) E[k + 1] = flip(E[k + 1]);
  }
  const last = E[n - 1];
  if (n >= 2 && !lineCross(E[n - 2], last) && dist(last.a, E[n - 2].b) > dist(last.b, E[n - 2].b)) E[n - 1] = flip(last);
  const pts = [E[0].a];
  for (let k = 0; k < n - 1; k++) {
    const j = joint(E[k], E[k + 1], k + 1, k + 2);
    if (j.error) { errors.push(j.error); pts.push(E[k].b, E[k + 1].a); } else pts.push(j.x);
  }
  pts.push(E[n - 1].b);
  let open = null;
  if (close && n >= 3) {   // the last edge back to the first: at their crossing when they meet, else the outline is open
    const j = joint(E[n - 1], E[0], n, 1);
    if (!j.error) { pts[0] = j.x; pts[pts.length - 1] = j.x; pts.pop(); } else open = [E[0].a, E[n - 1].b];
  } else open = [E[0].a, E[n - 1].b];
  return { points: pts, errors, open };
}

/** Items (clicked corners and picked walls, in order) → corners. Walls that follow each other join at their crossing; a wall next to a corner keeps its own end. */
export function outlineOf(items, walls, mid = null) {
  const errors = [];
  const hasPoints = items.some((i) => i.p);
  const m = mid || (() => { const w = items.filter((i) => i.wall).map((i) => walls.find((x) => x.guid === i.wall)).filter(Boolean); if (!w.length) return [0, 0]; return [w.reduce((s, x) => s + (x.a[0] + x.b[0]) / 2, 0) / w.length, w.reduce((s, x) => s + (x.a[1] + x.b[1]) / 2, 0) / w.length]; })();
  const pts = [];
  let run = [];   // a run of consecutive picked walls
  const flush = (closeRun) => {
    if (!run.length) return;
    const r = joinEdges(run, { close: closeRun });
    errors.push(...r.errors);
    let rp = r.points;
    if (pts.length && rp.length && dist(pts[pts.length - 1], rp[0]) > dist(pts[pts.length - 1], rp[rp.length - 1])) rp = rp.slice().reverse();   // follow the corner before it
    pts.push(...rp);
    run = [];
  };
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    if (it.p) { flush(false); pts.push(it.p); continue; }
    const wall = walls.find((x) => x.guid === it.wall);
    if (!wall) continue;
    const e = wallEdge(walls, wall, resolveFace(it.face, wall, m));
    if (e.error) { errors.push({ kind: 'wall', key: e.error, wall: wall.guid }); continue; }
    run.push(e);
  }
  if (!hasPoints) {
    const r = run.length ? joinEdges(run, { close: true }) : { points: [], errors: [], open: null };
    errors.push(...r.errors);
    return { points: r.points, errors, open: r.open, closed: !r.open && !r.errors.length };
  }
  flush(false);
  return { points: pts, errors, open: null, closed: true };
}

// ------------------------------------------------------------------------------------------------------- the check
const orient = (p, q, r) => Math.sign(Math.round(((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * 1e6) / 1e6);
function properCross(a, b, c, d) { return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0; }
function crossPoint(a, b, c, d) { const x = lineCross({ a, b }, { a: c, b: d }); return x || a; }
function onSeg(p, a, b) {
  const d = sub(b, a), L = Math.hypot(d[0], d[1]); if (!L) return false;
  const off = Math.abs(cross2(d, sub(p, a))) / L, s = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L;
  return off <= EPS && s > EPS && s < L - EPS;
}
/** Collinear overlap of two segments: [from, to] or null. */
function overlapOf(a, b, c, d) {
  const u = sub(b, a), L = Math.hypot(u[0], u[1]); if (!L) return null;
  if (Math.abs(cross2(u, sub(c, a))) / L > EPS || Math.abs(cross2(u, sub(d, a))) / L > EPS) return null;
  const s = (p) => ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / L;
  const lo = Math.max(0, Math.min(s(c), s(d))), hi = Math.min(L, Math.max(s(c), s(d)));
  if (hi - lo <= EPS) return null;
  return [[a[0] + u[0] / L * lo, a[1] + u[1] / L * lo], [a[0] + u[0] / L * hi, a[1] + u[1] / L * hi]];
}
export function checkOutline(points, { closed = true } = {}) {
  const out = [], n = points ? points.length : 0;
  if (!closed && n) { out.push({ kind: 'open', at: points[0] }, { kind: 'open', at: points[n - 1] }); }
  if (n < 3) { out.push({ kind: 'small', at: n ? points[0] : [0, 0] }); return out; }
  let A2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { const a = points[i], b = points[(i + 1) % n]; A2 += a[0] * b[1] - a[1] * b[0]; cx += a[0]; cy += a[1]; if (dist(a, b) < 1) out.push({ kind: 'small', at: a, edges: [i + 1] }); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const adj = j === i + 1 || (i === 0 && j === n - 1);
    const a = points[i], b = points[(i + 1) % n], c = points[j], d = points[(j + 1) % n];
    if (dist(a, b) < 1 || dist(c, d) < 1) continue;
    const ov = overlapOf(a, b, c, d);
    if (ov) { out.push({ kind: 'overlap', edges: [i + 1, j + 1], at: [(ov[0][0] + ov[1][0]) / 2, (ov[0][1] + ov[1][1]) / 2], seg: ov }); continue; }
    if (adj) continue;
    if (properCross(a, b, c, d)) out.push({ kind: 'crosses', edges: [i + 1, j + 1], at: crossPoint(a, b, c, d) });
    else for (const p of [c, d]) if (onSeg(p, a, b)) { out.push({ kind: 'crosses', edges: [i + 1, j + 1], at: p }); break; }
  }
  if (!out.some((p) => p.kind === 'crosses' || p.kind === 'overlap') && Math.abs(A2 / 2) < 10000) out.push({ kind: 'small', at: [cx / n, cy / n] });   // under 0.01 m², the floor tool's own limit
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-jog.js — jogged section lines (0.14 MW.491 lane 1), DOM-free, pure functions, plan millimetres.
 *
 * A section line record is { a, b, ... } (two ends). A jogged line also carries `points`: [[x, y], ...] from the first end to the last.
 * The cutting pieces are all parallel to the first piece (direction u, from points[0] to points[1]); a jog is a step square to them
 * (along n = u turned a quarter left). A line without `points` is the two-point form and is saved exactly as before.
 *
 *   normalizePoints(points)            clean list: pieces along u, steps along n, doubles merged; null if not a valid jogged line
 *   piecesOf(line)                     [{ a, b, t0, t1, across0, across1 }] — t is the distance along u from the line's start,
 *                                      across is the view's coordinate (pieces laid end to end in true length)
 *   stepsOf(line)                      [{ a, b, t, across, offset }] — each step: its ends, where it stands, how far it moves sideways
 *   addJog(line, at, offset)           a new line with a step at distance `at` along u (or a plan point) moving the rest by `offset` mm
 *   removeJogs(line)                   a plain two-point line: the same start, the same length along u
 *   moveJog(line, index, at)           slide step `index` to another place along the line
 *   planToAcross(line, p)              plan position → { across, piece, off, inside } (off = distance from the piece, + to the left)
 *   acrossToPlan(line, across)         the inverse, on the line itself
 *   pointsToText(points) / pointsFromText(text)   the file form: "x,y;x,y;…" in mm
 *
 * File form: the points go in one extra text property of the section line's property set; the two ends stay as they were, set
 * to the first and the last point. An older build ignores the extra property and reads the line as its first and last point.
 */
const EPS = 1e-6;
const round = (v) => Math.round(v * 1e6) / 1e6;
const ok = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** The raw point list of a line: its `points`, else its two ends. */
export function pointsOf(line) {
  if (line && Array.isArray(line.points) && line.points.length >= 2 && line.points.every(ok)) return line.points.map((p) => [p[0], p[1]]);
  return line && ok(line.a) && ok(line.b) ? [[line.a[0], line.a[1]], [line.b[0], line.b[1]]] : [];
}

/** Unit direction u of the pieces and n (left of u). */
export function frameOf(line) {
  const p = pointsOf(line);
  if (p.length < 2) return null;
  const d = [p[1][0] - p[0][0], p[1][1] - p[0][1]], L = Math.hypot(d[0], d[1]);
  if (L < EPS) return null;
  const u = [d[0] / L, d[1] / L];
  return { u, n: [-u[1], u[0]], o: p[0] };
}

/** Clean a point list: every segment must run along u or along n; doubles and zero-length segments go; steps in a row merge. */
export function normalizePoints(points) {
  if (!Array.isArray(points) || points.length < 2 || !points.every(ok)) return null;
  const f = frameOf({ points });
  if (!f) return null;
  const tol = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) * 1e-6 + 1e-6;
  const segs = [];   // { kind: 'piece' | 'step', len (signed) }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], d = [b[0] - a[0], b[1] - a[1]];
    const t = d[0] * f.u[0] + d[1] * f.u[1], s = d[0] * f.n[0] + d[1] * f.n[1];
    if (Math.hypot(d[0], d[1]) <= tol(a, b)) continue;
    if (Math.abs(s) <= tol(a, b)) segs.push({ kind: 'piece', len: t });
    else if (Math.abs(t) <= tol(a, b)) segs.push({ kind: 'step', len: s });
    else return null;
  }
  const merged = [];
  for (const g of segs) {
    const last = merged[merged.length - 1];
    if (last && last.kind === g.kind) last.len += g.len; else merged.push({ ...g });
  }
  if (!merged.length || merged[0].kind !== 'piece' || merged[0].len <= 0) return null;
  if (merged.some((g) => g.kind === 'piece' && g.len <= EPS)) return null;   // pieces run forward, so their slabs follow one another
  const out = [[round(points[0][0]), round(points[0][1])]];
  let t = 0, s = 0;
  for (const g of merged) {
    if (g.kind === 'piece') t += g.len; else s += g.len;
    out.push([round(points[0][0] + f.u[0] * t + f.n[0] * s), round(points[0][1] + f.u[1] * t + f.n[1] * s)]);
  }
  return out;
}

const walk = (line) => {
  const pts = normalizePoints(pointsOf(line));
  const f = frameOf({ points: pts || [] });
  if (!pts || !f) return null;
  const pieces = [], steps = [];
  let t = 0, across = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = [b[0] - a[0], b[1] - a[1]];
    const dt = d[0] * f.u[0] + d[1] * f.u[1], ds = d[0] * f.n[0] + d[1] * f.n[1];
    if (Math.abs(ds) <= 1e-6 + Math.hypot(d[0], d[1]) * 1e-6) {
      pieces.push({ a, b, t0: t, t1: t + dt, across0: across, across1: across + dt });
      t += dt; across += dt;
    } else steps.push({ a, b, t, across, offset: ds });
  }
  return { f, pieces, steps, pts };
};

export const piecesOf = (line) => walk(line)?.pieces || [];
export const stepsOf = (line) => walk(line)?.steps || [];
/** Total true length of the pieces laid end to end (the view's width along the line). */
export const acrossLength = (line) => { const w = walk(line); return w ? w.pieces.reduce((s, p) => s + (p.t1 - p.t0), 0) : 0; };

/** A new line with a step at `at` (mm along u from the start, or a plan point) moving what follows by `offset` mm (left +). */
export function addJog(line, at, offset = 1000) {
  const w = walk(line);
  if (!w || !Number.isFinite(offset) || Math.abs(offset) < 1e-3) return null;
  const t = Array.isArray(at) ? (at[0] - w.f.o[0]) * w.f.u[0] + (at[1] - w.f.o[1]) * w.f.u[1] : Number(at);
  if (!Number.isFinite(t)) return null;
  const total = w.pieces[w.pieces.length - 1].t1;
  if (t <= EPS || t >= total - EPS) return null;
  if (w.steps.some((s) => Math.abs(s.t - t) < 1e-3)) return null;   // a step already stands there
  let s = 0, placed = false;
  const pts = [];   // the points past t shift by `offset`; the cut point gets its twin
  for (let i = 0; i < w.pts.length; i++) {
    const p = w.pts[i], pt = (p[0] - w.f.o[0]) * w.f.u[0] + (p[1] - w.f.o[1]) * w.f.u[1];
    if (!placed && i > 0) {
      const q = w.pts[i - 1], qt = (q[0] - w.f.o[0]) * w.f.u[0] + (q[1] - w.f.o[1]) * w.f.u[1];
      if (qt < t - EPS && pt > t + EPS) {   // t falls inside this piece
        const k = (t - qt) / (pt - qt), m = [q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k];
        pts.push(m); pts.push([m[0] + w.f.n[0] * offset, m[1] + w.f.n[1] * offset]); placed = true; s = offset;
      }
    }
    pts.push(s ? [p[0] + w.f.n[0] * s, p[1] + w.f.n[1] * s] : p);
  }
  const norm = normalizePoints(pts);
  if (!norm) return null;
  return withPoints(line, norm);
}

/** The line as a plain record with these points; a two-point list with no step goes back to the plain form. */
function withPoints(line, pts) {
  const { points, ...rest } = line;
  const out = { ...rest, a: pts[0], b: pts[pts.length - 1] };
  if (pts.length > 2) out.points = pts;
  return out;
}

/** A plain two-point line: the same start and the same total length along u. */
export function removeJogs(line) {
  const w = walk(line);
  if (!w) return line;
  const { points, ...rest } = line;
  const total = w.pieces[w.pieces.length - 1].t1;
  return { ...rest, a: [w.f.o[0], w.f.o[1]], b: [round(w.f.o[0] + w.f.u[0] * total), round(w.f.o[1] + w.f.u[1] * total)] };
}

/** Slide step `index` (0 = the first) to `at` along u; it stays between its neighbours. */
export function moveJog(line, index, at) {
  const w = walk(line);
  if (!w || !w.steps[index] || !Number.isFinite(at)) return null;
  const lo = index > 0 ? w.steps[index - 1].t : 0, hi = index < w.steps.length - 1 ? w.steps[index + 1].t : w.pieces[w.pieces.length - 1].t1;
  if (at <= lo + 1e-3 || at >= hi - 1e-3) return null;
  const pts = w.pts.map((p) => [...p]);
  const k = pts.findIndex((p, i) => i > 0 && p[0] === w.steps[index].a[0] && p[1] === w.steps[index].a[1]);
  if (k < 1) return null;
  const dt = at - w.steps[index].t;
  for (const i of [k, k + 1]) { pts[i][0] += w.f.u[0] * dt; pts[i][1] += w.f.u[1] * dt; }
  const norm = normalizePoints(pts);
  return norm ? withPoints(line, norm) : null;
}

/** Plan position → the view's across coordinate. The piece is the one whose slab holds the position (the last one beyond the end). */
export function planToAcross(line, p) {
  const w = walk(line);
  if (!w || !ok(p)) return null;
  const t = (p[0] - w.f.o[0]) * w.f.u[0] + (p[1] - w.f.o[1]) * w.f.u[1];
  let i = w.pieces.findIndex((pc) => t < pc.t1 - EPS);
  const inside = t >= -EPS && t <= w.pieces[w.pieces.length - 1].t1 + EPS;
  if (i < 0) i = w.pieces.length - 1;
  const pc = w.pieces[i], tt = Math.min(Math.max(t, pc.t0), pc.t1);
  const s = (p[0] - pc.a[0]) * w.f.n[0] + (p[1] - pc.a[1]) * w.f.n[1];
  return { across: pc.across0 + (tt - pc.t0), piece: i, off: s, inside: inside && t >= pc.t0 - EPS };
}

/** The point on the line itself at this across coordinate. */
export function acrossToPlan(line, across) {
  const w = walk(line);
  if (!w || !Number.isFinite(across)) return null;
  let i = w.pieces.findIndex((pc) => across < pc.across1 - EPS);
  if (i < 0) i = w.pieces.length - 1;
  const pc = w.pieces[i], k = Math.min(Math.max(across - pc.across0, 0), pc.across1 - pc.across0);
  return [pc.a[0] + w.f.u[0] * k, pc.a[1] + w.f.u[1] * k];
}

/** File form of the points: "x,y;x,y" in mm. */
export const pointsToText = (pts) => (pts || []).map((p) => round(p[0]) + ',' + round(p[1])).join(';');
export function pointsFromText(text) {
  if (typeof text !== 'string' || !text || text.length > 20000) return null;
  const pts = text.split(';').map((s) => s.split(',').map(Number));
  return pts.length >= 2 && pts.length <= 200 && pts.every((p) => p.length === 2 && ok(p)) ? normalizePoints(pts) : null;
}

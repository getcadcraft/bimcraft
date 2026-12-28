/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-tools.js — where a click lands in the plan view (0.5 part 3, BM.3): snapping for the drawing tools. No DOM:
 * bin/test-bimcraft.mjs --model runs it in Node. Plan mm throughout.
 *
 *   snapPoint(p, { walls, points }, { tol, from, ortho, step, round })
 *     → { p: [x, y], kind: 'end' | 'mid' | 'grid' | 'cloud' | 'on' | 'angle' | 'ortho' | 'align' | 'free', angle?, wall?, guides? }
 *   walls [{ a, b, t }] (centre lines; their faces snap too), points [[x, y]] (the chain being drawn, other free points),
 *   lines [{ a, b }] (grid lines, 0.6 DF.16: on them, and a direction from `from` stops where it crosses one), gridPoints
 *   [[x, y]] (where grid lines cross: kind 'grid', as strong as a wall's end), nearest(p, tol) → [x, y] | null (a point
 *   cloud's slice, 0.6 DF.22: kind 'cloud', after ends and middles)
 *   tol: how near counts (mm — the page passes so many screen pixels in mm); from: the last point (angles, lengths);
 *   ortho: only 0 / 90 / 180 / 270° from `from` (Shift); step: angle step when nothing else snaps (15°, held when within
 *   3°); round: length step for a free direction (1/2" or 10 mm), so typed-looking numbers come out of clicks.
 *   near(p, tol) → { pts: [{ p, kind: 'end' | 'mid' }], segs: [{ a, b, src }] } (0.13 FX.884: the drawing under the plan)
 *   align: opt-in horizontal/vertical endpoint guides, including face corners; guides are [x0,y0,x1,y1].
 *   0.12.2 FX.718 (snap-core.js): ONE list for every plan tool. Besides the kinds above: 'int' (two walls' centre lines or faces, or a wall and a grid
 *   line, cross), 'perp' (the foot of the perpendicular from `from` on a wall line), and whatever an element's module adds as ctx.feats
 *   [{ p, kind: 'end' | 'mid' | 'centre' | 'edge' }] (columns, doors and windows, drafting lines, beams, floors). Which kinds are on, the angle step
 *   (when the caller passes no `step`) and the length step (when the setting is not Automatic) come from snap-core.js current(): defaults = as before.
 *   ctx.wallLines(w) (MW.1711, the Wall tool only): the lines of a wall to catch, with their preference; the result then has `what`, the
 *   line's name for the snap mark. Without it every other tool gets exactly the targets it got before.
 *   closesChain(points, p, tol) → true when p is back on the chain's first point (a room closes)
 *   loopSide(points) → 'right' | 'left': where the outside is for walls drawn along this closed loop (anticlockwise
 *   loop: outside on the right)
 */
import { activeTurn, turnPt, unturnPt } from './plan-turn.js';   // MW.246
import { dist2 as dist } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { ringArea as loopArea } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { current as snapSettings, RANK } from './snap-core.js';   // 0.12.2 FX.718: which kinds are on, the angle and length steps
export { loopArea };
const D2R = Math.PI / 180;

/** Where two segments cross (null: parallel or apart). */
function segCross(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9 * Math.max(1, Math.hypot(...r) * Math.hypot(...s))) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return [a[0] + r[0] * t, a[1] + r[1] * t];
}
const nearSeg = (p, a, b, tol) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const s = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s) <= tol;
};
/**
 * A wall's lines, as offsets to the left of its centre line: centre line and both faces (a grid line: just itself). MW.1711: the wall
 * tools, and only they, pass ctx.wallLines(w) → [{ off, pref, what, mid, anchor }] (wall-snap.js): core and layer lines too, each with
 * its order of preference and the name the snap mark shows.
 */
const PLAIN = [{ off: 0 }];
const linesOf = (w, wallLines, faces = w.t > 0) => (w.grid ? PLAIN : wallLines ? wallLines(w) : faces ? [{ off: 0 }, { off: w.t / 2 }, { off: -w.t / 2 }] : PLAIN);
/** Those lines as segments. */
function segsOf(list, wallLines) {
  const out = [];
  for (const w of list) {
    const L = dist(w.a, w.b); if (!L) continue;
    const n = [-(w.b[1] - w.a[1]) / L, (w.b[0] - w.a[0]) / L];
    for (const l of linesOf(w, wallLines)) out.push({ a: [w.a[0] + n[0] * l.off, w.a[1] + n[1] * l.off], b: [w.b[0] + n[0] * l.off, w.b[1] + n[1] * l.off], w, pref: w.grid ? undefined : l.pref, what: l.what, mid: l.mid });
  }
  return out;
}
/** The better of two targets of one rank: the preferred line first, then the nearer. */
const better = (pref, d, cur) => !cur || pref < cur.pref || (pref === cur.pref && d < cur.d);

export function snapPoint(p, ctx = {}, { tol = 150, from = null, ortho = false, step, round = 0, align = false, turn = activeTurn() } = {}) {   // turn (MW.246): ortho, steps and alignment follow the page's axes
  // 0.13 FX.884: a drawing under the plan hands only what lies within reach (model-underlay.js underlayIndex): its lines count as grid lines do
  let under = ctx.near ? ctx.near(p, tol) : null;
  for (const f of ctx.nearMore || []) { const x = f(p, tol); under = under ? { pts: [...under.pts, ...x.pts], segs: [...under.segs, ...x.segs] } : x; }   // MW.450: a PDF drawing's lines, beside an underlay's
  const walls = ctx.walls || [], extra = ctx.points || [], lines = [...(ctx.lines || []), ...(ctx.guideLines || []), ...(under?.segs || [])].map((l) => ({ a: l.a, b: l.b, t: 0, grid: true, src: l.src }));
  const S = snapSettings(), kindOn = (k) => S.obj && S.kinds[k] !== false;
  if (step === undefined) step = S.angle;   // a caller that names a step (the Alt drag's 90°) keeps it
  if (!S.steps) { if (step < 90) step = 0; round = 0; } else if (round > 0 && S.length !== 'auto') round = S.length;
  if (S.ortho) ortho = !ortho;   // the Ortho switch: Shift turns it off while it is held
  let best = null;
  const anchors = [];
  const offer = (q, kind, rank, wall, always = false) => { if (!always && !kindOn(kind)) return; if (align && kind === 'end') anchors.push(q); const d = dist(p, q); if (d <= tol && (!best || rank < best.rank || (rank === best.rank && d < best.d))) best = { p: q, kind, rank, d, wall }; };
  // MW.1711: among the wall targets of one rank the preferred line wins, then the nearer; the winner then competes as any target does
  const WL = ctx.wallLines, wallBest = new Map();
  const offerW = (q, kind, rank, wall, pref, what, anchor = false) => {
    if (!kindOn(kind)) return;
    if (align && anchor && kind === 'end') anchors.push(q);
    const d = dist(p, q);
    if (d <= tol && better(pref, d, wallBest.get(rank))) wallBest.set(rank, { p: q, kind, rank, d, pref, wall, what });
  };
  for (const w of walls) {
    if (WL && !w.grid) {
      const L = dist(w.a, w.b); if (!L) continue;
      const n = [-(w.b[1] - w.a[1]) / L, (w.b[0] - w.a[0]) / L];
      for (const l of WL(w)) {
        const a = [w.a[0] + n[0] * l.off, w.a[1] + n[1] * l.off], b = [w.b[0] + n[0] * l.off, w.b[1] + n[1] * l.off];
        offerW(a, 'end', 0, w, l.pref, l.what, l.anchor); offerW(b, 'end', 0, w, l.pref, l.what, l.anchor);
        offerW([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'mid', 1, w, l.pref, l.mid);
      }
      continue;
    }
    offer(w.a, 'end', 0, w); offer(w.b, 'end', 0, w);
    offer([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], 'mid', 1, w);
    // the face corners at each end
    const L = dist(w.a, w.b);
    if (L > 0 && w.t > 0) {
      const n = [-(w.b[1] - w.a[1]) / L * w.t / 2, (w.b[0] - w.a[0]) / L * w.t / 2];
      for (const e of [w.a, w.b]) { offer([e[0] + n[0], e[1] + n[1]], 'end', 0, w); offer([e[0] - n[0], e[1] - n[1]], 'end', 0, w); }
    }
  }
  for (const q of extra) offer(q, 'end', 0, null, true);   // the chain being drawn: it must still close on its first point
  for (const q of ctx.gridPoints || []) offer(q, 'grid', 0, null);
  for (const f of under?.pts || []) offer(f.p, f.kind, RANK[f.kind], null);
  for (const f of ctx.feats || []) offer(f.p, f.kind, RANK[f.kind] ?? 0.6, f.wall || null);   // 0.12.2 FX.718: columns, doors and windows, lines, beams, floors
  // 0.12.2 FX.718: where two wall lines (centre lines, faces) or a wall and a grid line cross; the foot of the perpendicular from the last point
  if (kindOn('int') || (from && kindOn('perp'))) {
    const segs = segsOf([...walls, ...lines], WL).filter((sg) => nearSeg(p, sg.a, sg.b, tol));   // a crossing or a foot within reach is on a line within reach
    if (kindOn('int')) {
      const near = segs;
      for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
        if (near[i].w === near[j].w || (near[i].w.src !== undefined && near[i].w.src === near[j].w.src)) continue;   // one polyline of an underlay does not cross itself
        const q = segCross(near[i].a, near[i].b, near[j].a, near[j].b);
        if (!q) continue;
        const l = (near[i].pref ?? 9) <= (near[j].pref ?? 9) ? near[i] : near[j];
        if (WL && l.pref !== undefined) offerW(q, 'int', RANK.int, near[i].w.grid ? near[j].w : near[i].w, l.pref, l.what);
        else offer(q, 'int', RANK.int, near[i].w.grid ? null : near[i].w);
      }
    }
    if (from && kindOn('perp')) {
      for (const sg of segs) {
        const L = dist(sg.a, sg.b), u = [(sg.b[0] - sg.a[0]) / L, (sg.b[1] - sg.a[1]) / L];
        const s0 = (from[0] - sg.a[0]) * u[0] + (from[1] - sg.a[1]) * u[1];
        if (s0 <= 1e-6 || s0 >= L - 1e-6) continue;   // the foot must lie on the wall itself
        const q = [sg.a[0] + u[0] * s0, sg.a[1] + u[1] * s0];
        if (dist(q, from) < 1) continue;   // the last point is on this line already
        if (WL && sg.pref !== undefined) offerW(q, 'perp', RANK.perp, sg.w, sg.pref, sg.what);
        else offer(q, 'perp', RANK.perp, sg.w.grid ? null : sg.w);
      }
    }
  }
  // a point cloud's slice (0.6 DF.22): the scanned point nearest the pointer, after ends and middles
  if (ctx.nearest) { const q = ctx.nearest(p, tol); if (q) offer(q, 'cloud', 2, null); }
  // a wall face fitted through that slice: catches ahead of a single point, unless the point under the pointer stands clear of the face (more than 40 mm)
  if (ctx.faceAt) {
    const f = ctx.faceAt(p, tol), q = f && ctx.nearest?.(p, tol);
    if (f && !(q && f.off(q) > 40 && dist(p, q) < f.d)) offer(f.p, 'scanface', RANK.scanface, null);
  }
  for (const c of wallBest.values()) if (!best || c.rank < best.rank || (c.rank === best.rank && c.d < best.d)) best = c;
  if (best) return { p: best.p, kind: best.kind, wall: best.wall, ...(best.what ? { what: best.what } : {}) };
  // Alignment is opt-in: other tools keep their existing snap priorities.
  const alignment = (q, dir = null) => {
    let hit = null;
    for (const anchor of anchors) for (const axis of [0, 1]) {
      let at;
      const A = turnPt(anchor, turn);   // MW.246: level and upright as the page shows them
      if (dir) {
        const d = turnPt(dir, turn), f = turnPt(from, turn);
        if (Math.abs(d[axis]) < 1e-9) continue;
        const l = (A[axis] - f[axis]) / d[axis];
        if (l <= 1) continue;
        at = [from[0] + dir[0] * l, from[1] + dir[1] * l];
      } else { at = turnPt(q, turn); at[axis] = A[axis]; at = unturnPt(at, turn); }
      const d = dist(p, at);
      if (dist(anchor, at) > tol && d <= tol && (!hit || d < hit.d)) hit = { p: at, kind: 'align', guides: [[...anchor, ...at]], d };
    }
    return hit;
  };
  // along a direction from the last point (ortho, or an angle step)
  if (from) {
    const dx = p[0] - from[0], dy = p[1] - from[1], len = Math.hypot(dx, dy);
    if (len > 0) {
      let ang = Math.atan2(dy, dx) / D2R, kind = null;
      if (ortho) { ang = Math.round((ang + turn) / 90) * 90 - turn; kind = 'ortho'; }
      else if (step > 0) { const s = Math.round((ang + turn) / step) * step - turn; if (Math.abs(s - ang) <= 3) { ang = s; kind = 'angle'; } }
      if (kind) {
        let l = len * Math.cos((Math.atan2(dy, dx) / D2R - ang) * D2R);
        // where this direction crosses a wall (its centre line or a face) near the pointer, stop there
        const dir = [Math.cos(ang * D2R), Math.sin(ang * D2R)];
        let hit = null;
        for (const w of kindOn('on') ? [...walls, ...lines] : []) {
          for (const { off, pref = 0, what } of linesOf(w, WL, true)) {
            const L = dist(w.a, w.b); if (!L) continue;
            const u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], n = [-u[1], u[0]];
            const a = [w.a[0] + n[0] * off, w.a[1] + n[1] * off];
            const c = dir[0] * u[1] - dir[1] * u[0];
            if (Math.abs(c) < 1e-9) continue;
            const s = ((a[0] - from[0]) * u[1] - (a[1] - from[1]) * u[0]) / c, tt = ((a[0] - from[0]) * dir[1] - (a[1] - from[1]) * dir[0]) / c;
            if (s > 1 && tt >= -1 && tt <= L + 1 && Math.abs(s - l) <= tol && better(pref, Math.abs(s - l), hit)) hit = { s, w, pref, d: Math.abs(s - l), what };
          }
        }
        if (hit) return { p: [from[0] + dir[0] * hit.s, from[1] + dir[1] * hit.s], kind: 'on', angle: ang, wall: hit.w.grid ? undefined : hit.w, ...(hit.what ? { what: hit.what } : {}) };
        const aligned = align && alignment(p, dir);
        if (aligned) return { ...aligned, angle: ang };
        if (round > 0) l = Math.max(round, Math.round(l / round) * round);
        return { p: [from[0] + dir[0] * l, from[1] + dir[1] * l], kind, angle: ang };
      }
    }
  }
  // on a wall: its centre line or a face, nearest point
  let on = null;
  for (const w of kindOn('on') ? [...walls, ...lines] : []) {
    const L = dist(w.a, w.b); if (!L) continue;
    const u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], n = [-u[1], u[0]];
    for (const { off, pref = 0, what } of linesOf(w, WL, true)) {
      const a = [w.a[0] + n[0] * off, w.a[1] + n[1] * off];
      const s = Math.max(0, Math.min(L, (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]));
      const q = [a[0] + u[0] * s, a[1] + u[1] * s], d = dist(p, q);
      if (d <= tol * 0.6 && better(pref, d, on)) on = { p: q, d, w, pref, what };
    }
  }
  if (on) return { p: on.p, kind: 'on', wall: on.w.grid ? undefined : on.w, ...(on.what ? { what: on.what } : {}) };
  const aligned = align && alignment(p);
  if (aligned) return aligned;
  if (from && round > 0) {
    const dx = p[0] - from[0], dy = p[1] - from[1], len = Math.hypot(dx, dy);
    if (len > 0) { const l = Math.max(round, Math.round(len / round) * round); return { p: [from[0] + dx / len * l, from[1] + dy / len * l], kind: 'free' }; }
  }
  return { p: [p[0], p[1]], kind: 'free' };
}

export const closesChain = (points, p, tol = 1) => points.length >= 3 && dist(points[0], p) <= tol;

/** Signed area of a closed loop of points (anticlockwise > 0). */
export const loopSide = (points) => (loopArea(points) > 0 ? 'right' : 'left');

/** Centre lines for a path drawn on a wall face. Outside is explicitly left/right of travel. */
export function wallPath(points, thickness, reference = 'center', side = 'left', axisOffset = undefined) {
  // Optional authoritative location-line offset; retain the established face-chain/miter algorithm.
  const off = axisOffset ?? (reference === 'center' ? 0 : thickness / 2 * (reference === 'outside' ? -1 : 1) * (side === 'left' ? 1 : -1));
  const segs = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = dist(a, b);
    if (L < 1) continue;
    const n = [-(b[1] - a[1]) / L * off, (b[0] - a[0]) / L * off];
    segs.push({ a: [a[0] + n[0], a[1] + n[1]], b: [b[0] + n[0], b[1] + n[1]], t: thickness });
  }
  const join = (a, b) => {
    const u = [a.b[0] - a.a[0], a.b[1] - a.a[1]], v = [b.b[0] - b.a[0], b.b[1] - b.a[1]];
    const cross = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(cross) < 1e-9) return;
    const d = [b.a[0] - a.a[0], b.a[1] - a.a[1]], k = (d[0] * v[1] - d[1] * v[0]) / cross;
    const q = [a.a[0] + k * u[0], a.a[1] + k * u[1]];
    // Avoid unbounded mitres at nearly reversing corners.
    if (dist(q, a.b) > 4 * thickness || dist(q, b.a) > 4 * thickness) return;
    a.b = q; b.a = q;
  };
  for (let i = 1; i < segs.length; i++) join(segs[i - 1], segs[i]);
  if (segs.length >= 3 && dist(points[0], points[points.length - 1]) < 1) join(segs[segs.length - 1], segs[0]);
  return segs;
}

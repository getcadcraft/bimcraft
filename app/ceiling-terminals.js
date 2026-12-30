/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ceiling-terminals.js — Design checks, Ceiling air terminals (0.16 MW.1471): do the air terminals in a suspended ceiling sit in
 * its panels? DOM-free. design-checks.js calls it; bin/test-bimcraft.mjs --design.
 *
 *   ceilingTerminalFindings(input, limits) → { findings, counted: { terminals, ceilings, noGrid, noCeiling, notFlat } }
 *
 * terminal = { guid, name, storey, z (mm above the level), poly: [[x, y]…] (plan mm, convex: its own corners) | round: { x, y, r } }
 * ceiling  = { guid, name, storey, z (underside, mm above the level), poly, holes, spec: gridSpecOf(ceiling) | null }
 * input    = { terminals, ceilings, notFlatCeilings? (a count) }
 *
 * The rules (ours; nothing here is a code check). A terminal belongs to the ceiling of its level whose outline holds its middle
 * (several: the one nearest its height). No ceiling: counted only. A ceiling without a grid: counted only. Otherwise, in the grid's
 * own axes:
 *  - across a grid line: the figure is the largest reach over a line, mm; under `ceilTouch` is a touch, not a finding;
 *  - past the edge: part of it is outside the outline or over a hole (by more than the same touch);
 *  - in a cut panel: the panel under its middle is cut by the outline or a hole (not said when it is already across a line or past the edge);
 *  - two or more with their middle in one panel: one finding naming them all;
 *  - height: |terminal z − ceiling underside| over `ceilHeight` (0 = off).
 */
import { gridOrigin } from './ceiling-origin.js';
import { inRings } from './room-tag-place.js';

const EPS = 0.5;   // mm

/** Does segment p-q come more than `tol` inside the convex polygon (anticlockwise)? Cyrus-Beck against the edges moved inward. */
function entersConvex(p, q, poly, tol) {
  let t0 = 0, t1 = 1;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    if (len < EPS) continue;
    const nx = -ey / len, ny = ex / len;                       // inward
    const d0 = (p[0] - a[0]) * nx + (p[1] - a[1]) * ny - tol, rate = dx * nx + dy * ny;
    if (Math.abs(rate) < 1e-12) { if (d0 <= 0) return false; continue; }
    const t = -d0 / rate;
    if (rate > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t1 - t0 <= 1e-9) return false;
  }
  return true;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const area2 = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

/** The terminal in a grid's axes: { mid, box: [x0, y0, x1, y1], crossedBy(a, b, tol) } */
function inGrid(t, to) {
  if (t.round) {
    const c = to([t.round.x, t.round.y]), r = t.round.r;
    return { mid: c, box: [c[0] - r, c[1] - r, c[0] + r, c[1] + r], crossedBy: (a, b, tol) => segDist(c, a, b) < r - tol };
  }
  let pts = t.poly.map(to);
  if (area2(pts) < 0) pts = pts.reverse();
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { mid: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], box, crossedBy: (a, b, tol) => entersConvex(a, b, pts, tol) };
}
/** The middle of a terminal in its level's axes. */
export function terminalMiddle(t) {
  if (t.round) return [t.round.x, t.round.y];
  const xs = t.poly.map((p) => p[0]), ys = t.poly.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
/** How far [a, b] reaches over the worst grid line of pitch u. */
function reachOver(a, b, u) {
  let best = 0;
  for (let k = Math.floor(a / u) + 1; k * u < b; k++) {
    best = Math.max(best, Math.min(k * u - a, b - k * u));
    if (k - Math.floor(a / u) > 1000) break;
  }
  return best;
}
const outline = (t) => (t.round
  ? Array.from({ length: 24 }, (_, i) => [t.round.x + t.round.r * Math.cos(i * Math.PI / 12), t.round.y + t.round.r * Math.sin(i * Math.PI / 12)])
  : t.poly.map((q) => [q[0], q[1]]));

export function ceilingTerminalFindings(input, limits = {}) {
  const touch = Math.max(EPS, Number.isFinite(limits.ceilTouch) ? limits.ceilTouch : 5), hTol = Number.isFinite(limits.ceilHeight) ? limits.ceilHeight : 25;
  const findings = [], cells = new Map(), used = new Set();
  const counted = { terminals: 0, ceilings: 0, noGrid: 0, noCeiling: 0, notFlat: input.notFlatCeilings || 0 };
  const ceilings = input.ceilings || [];
  const add = (kind, level, id, vars, figures, guids, storey, draw) => findings.push({ id: kind + ':' + id, group: 'ceilingterminals', kind, level, vars, figures, guids: guids.filter(Boolean), storey, draw });
  for (const t of input.terminals || []) {
    const mid = terminalMiddle(t);
    let c = null;
    for (const x of ceilings) {
      if (x.storey !== t.storey || !inRings(mid[0], mid[1], [x.poly, ...(x.holes || [])])) continue;
      if (!c || Math.abs(t.z - x.z) < Math.abs(t.z - c.z)) c = x;
    }
    if (!c) { counted.noCeiling++; continue; }
    if (!c.spec || !(c.spec.u > 0) || !(c.spec.v > 0)) { counted.noGrid++; continue; }
    counted.terminals++;
    used.add(c);
    const { u, v } = c.spec, [ox, oy] = gridOrigin(c.poly, c.spec);
    const ang = (c.spec.angle || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const to = (p) => [(p[0] - ox) * ca + (p[1] - oy) * sa, -(p[0] - ox) * sa + (p[1] - oy) * ca];
    const back = (p) => [ox + p[0] * ca - p[1] * sa, oy + p[0] * sa + p[1] * ca];
    const g = inGrid(t, to), rings = [c.poly, ...(c.holes || [])].map((r) => r.map(to));
    const i = Math.floor(g.mid[0] / u), j = Math.floor(g.mid[1] / v);
    const cell = [[i * u, j * v], [(i + 1) * u, j * v], [(i + 1) * u, (j + 1) * v], [i * u, (j + 1) * v]];
    const draw = { kind: 'area', points: outline(t), panel: cell.map(back) };
    const vars = { a: t.name };
    const reach = Math.max(reachOver(g.box[0], g.box[2], u), reachOver(g.box[1], g.box[3], v));
    const across = reach > touch + 1e-6;
    if (across) add('ct.across', 'act', t.guid, vars, [{ id: 'reaches_over', value: Math.round(reach), unit: 'mm' }], [t.guid], t.storey, draw);
    const edges = rings.flatMap((r) => r.map((p, k) => [p, r[(k + 1) % r.length]]));
    const past = edges.some(([p, q]) => g.crossedBy(p, q, touch));
    if (past) add('ct.edge', 'act', t.guid, vars, [], [t.guid], t.storey, draw);
    if (!across && !past) {
      const square = cell.map((p) => p.slice());
      if (edges.some(([p, q]) => entersConvex(p, q, square, EPS))) add('ct.cut', 'look', t.guid, vars, [], [t.guid], t.storey, draw);
    }
    if (hTol > 0 && Math.abs(t.z - c.z) > hTol + EPS) add('ct.height', 'look', t.guid, { a: t.name, side: t.z < c.z ? 'below' : 'above' }, [{ id: 'off_height', value: Math.round(Math.abs(t.z - c.z)), unit: 'mm' }], [t.guid], t.storey, draw);
    const key = c.guid + ':' + i + ',' + j;
    if (!cells.has(key)) cells.set(key, { list: [], draw, storey: t.storey });
    cells.get(key).list.push(t);
  }
  for (const [key, x] of cells) {
    if (x.list.length < 2) continue;
    const list = x.list.slice().sort((p, q) => (p.guid < q.guid ? -1 : 1));
    add('ct.shared', 'look', list.map((t) => t.guid).join('+'), { names: list.map((t) => t.name).join(', '), n: list.length }, [], list.map((t) => t.guid), x.storey, { ...x.draw, points: x.draw.panel, panel: null });
  }
  counted.ceilings = used.size;
  return { findings, counted };
}

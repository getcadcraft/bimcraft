/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-roof-cut.js — MW.494 lane 1: a curtain system cut by a roof's underside along its line. Pure: no DOM, no IFC.
 *
 * The system is the layout curtain/layout.js makes (u along the line, v up, mm) for a drawn (rectangular, grid) system. The roof is
 * `top`, the underside as a height v above the system's base along u: a function u → v | null (null: no roof above, no cut), which the
 * caller builds from the wall attach's roof reader (wall-shape.js attachedTop), never a second roof reader.
 *
 *   topLine(under, uMin, uMax, vMax, breaks?) → [[u, v]…]   the underside as a polyline, kinks found by bisection (a ridge inside
 *                                                            one pane is found to under 1 mm)
 *   cutCurtain(L, top: [[u, v]…], { sliver = 50 }) → {
 *     panes:   [{ i, j, poly (the glass cut by the line, any number of sides), area, perimeter, from: [pane keys joined] }]
 *     uprights:[{ kind, a, b, length, cut }]   mullions that run up, stopped at the line (cut: shortened)
 *     horizontals: [{ kind, a, b, length, cut }]   mullions along the system, kept, cut where crossed, dropped when wholly above
 *     heads:   [{ a, b, length }]   one member along each stretch of the line that lies below the top of the system
 *     dropped: { panes, mullions }   counts left out (wholly above the line, or joined away)
 *     totals:  { panes, area, mullions, mullionLength, heads, headLength } }
 *   SLIVER_MM = 50: a pane cut down to under 50 mm in either direction joins its neighbour (our number, written in the help).
 *   A refusal: { error: 'notrect' } when a pane is not an axis-aligned rectangle (a system with a free outline is not cut here).
 */
export const SLIVER_MM = 50;
const EPS = 1e-6;
const BIG = 1e6;
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s / 2; };
const perim = (p) => p.reduce((s, a, i) => s + Math.hypot(p[(i + 1) % p.length][0] - a[0], p[(i + 1) % p.length][1] - a[1]), 0);

export function topLine(under, uMin, uMax, vMax, breaks = []) {
  const f = (u) => { const z = under(u); return z === null || z === undefined || !Number.isFinite(z) ? vMax + BIG : z; };
  const us = [...new Set([uMin, uMax, ...breaks.filter((b) => b > uMin && b < uMax)])].sort((a, b) => a - b);
  const pts = [];
  const sub = (a, fa, b, fb, depth) => {
    const m = (a + b) / 2, fm = f(m);
    if (depth < 24 && Math.abs(fm - (fa + fb) / 2) > 0.25) { sub(a, fa, m, fm, depth + 1); pts.push([m, fm]); sub(m, fm, b, fb, depth + 1); }
    else if (depth < 24 && b - a > 1e-3 && Math.abs(fm - (fa + fb) / 2) > 1e-9) { sub(a, fa, m, fm, depth + 1); pts.push([m, fm]); sub(m, fm, b, fb, depth + 1); }
  };
  let prev = [us[0], f(us[0])]; pts.push(prev);
  for (let k = 1; k < us.length; k++) {
    const cur = [us[k], f(us[k])];
    // coarse steps first so a kink between two far-apart samples is not missed
    const n = Math.max(1, Math.ceil((cur[0] - prev[0]) / 250)); let a = prev;
    for (let s = 1; s <= n; s++) { const b = s === n ? cur : [prev[0] + (cur[0] - prev[0]) * s / n, f(prev[0] + (cur[0] - prev[0]) * s / n)]; sub(a[0], a[1], b[0], b[1], 0); pts.push(b); a = b; }
    prev = cur;
  }
  // drop the collinear points
  const out = [];
  for (const p of pts) {
    if (out.length && Math.abs(out[out.length - 1][0] - p[0]) < 1e-9) continue;
    while (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      if (Math.abs((b[1] - a[1]) * (p[0] - b[0]) - (p[1] - b[1]) * (b[0] - a[0])) <= 0.05 * (p[0] - a[0])) out.pop(); else break;
    }
    out.push(p);
  }
  return out;
}

const zAt = (top, u) => {
  if (u <= top[0][0]) return top[0][1];
  for (let k = 1; k < top.length; k++) if (u <= top[k][0]) { const [a, fa] = top[k - 1], [b, fb] = top[k]; return b - a < EPS ? fb : fa + (fb - fa) * (u - a) / (b - a); }
  return top[top.length - 1][1];
};
/** The u values in (u0, u1) where the line turns or crosses height v. */
const stops = (top, u0, u1, vs) => {
  const set = [u0, u1];
  for (let k = 0; k < top.length; k++) if (top[k][0] > u0 + EPS && top[k][0] < u1 - EPS) set.push(top[k][0]);
  for (let k = 1; k < top.length; k++) {
    const [a, fa] = top[k - 1], [b, fb] = top[k];
    for (const v of vs) if ((fa - v) * (fb - v) < 0) { const u = a + (v - fa) * (b - a) / (fb - fa); if (u > u0 + EPS && u < u1 - EPS) set.push(u); }
  }
  return [...new Set(set.map((x) => +x.toFixed(6)))].sort((a, b) => a - b);
};
/** Runs of [u0, u1] where the line is above v (+ the stretch's own cut ends). */
const aboveRuns = (top, u0, u1, v) => {
  const s = stops(top, u0, u1, [v]), runs = [];
  for (let k = 0; k + 1 < s.length; k++) {
    if (zAt(top, (s[k] + s[k + 1]) / 2) > v + EPS) { if (runs.length && Math.abs(runs[runs.length - 1][1] - s[k]) < 1e-5) runs[runs.length - 1][1] = s[k + 1]; else runs.push([s[k], s[k + 1]]); }
  }
  return runs;
};
/** A rectangle [u0,u1] x [v0,v1] cut by the line: polygons (one per run where the line is above v0). */
function cutRect(top, u0, u1, v0, v1) {
  const out = [];
  for (const [a, b] of aboveRuns(top, u0, u1, v0)) {
    const s = stops(top, a, b, [v1]), up = s.map((u) => [u, Math.min(v1, zAt(top, u))]);
    let poly = [[a, v0], [b, v0], ...up.reverse()];
    poly = poly.filter((p, i) => { const q = poly[(i + 1) % poly.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7; });
    const keep = poly.filter((p, i) => { const a1 = poly[(i + poly.length - 1) % poly.length], b1 = poly[(i + 1) % poly.length]; return Math.abs((p[0] - a1[0]) * (b1[1] - p[1]) - (p[1] - a1[1]) * (b1[0] - p[0])) > 1e-6; });
    if (keep.length >= 3 && Math.abs(area(keep)) > 1e-6) out.push(keep);
  }
  return out;
}
const bbox = (p) => ({ u0: Math.min(...p.map((q) => q[0])), u1: Math.max(...p.map((q) => q[0])), v0: Math.min(...p.map((q) => q[1])), v1: Math.max(...p.map((q) => q[1])) });
const isRect = (p) => { if (p.length !== 4) return false; const b = bbox(p); return Math.abs(Math.abs(area(p)) - (b.u1 - b.u0) * (b.v1 - b.v0)) < 1e-3; };
const subtract = (a, b, cuts) => {   // [a, b] less the intervals in cuts → pieces
  let parts = [[a, b]];
  for (const [c0, c1] of cuts) parts = parts.flatMap(([x, y]) => (c1 <= x + EPS || c0 >= y - EPS) ? [[x, y]] : [...(c0 > x + EPS ? [[x, c0]] : []), ...(c1 < y - EPS ? [[c1, y]] : [])]);
  return parts;
};

export function cutCurtain(L, top, opts = {}) {
  const sliver = opts.sliver ?? SLIVER_MM;
  if (!top || top.length < 1) return { error: 'noroof' };
  if (top.length === 1) top = [top[0], [top[0][0] + 1, top[0][1]]];
  const T = L.totals, vMax = T.vMax, uMin = T.uMin, uMax = T.uMax, vMin = T.vMin;
  const items = [];
  for (const p of L.panels) {
    if (!isRect(p.glass) || !isRect(p.cell)) return { error: 'notrect' };
    items.push({ key: p.i + ',' + p.j, i: p.i, j: p.j, glass: bbox(p.glass), cell: bbox(p.cell), from: [p.i + ',' + p.j] });
  }
  const dropU = [], dropV = [];   // mullion stretches given up with a joined sliver: { at, a, b }
  const live = [];
  const pieces = (it) => cutRect(top, it.glass.u0, it.glass.u1, it.glass.v0, it.glass.v1).map((poly) => ({ it, poly, b: bbox(poly) }));
  // 1) cut, 2) join slivers to a neighbour (before the cut: the two rectangles become one, then are cut again)
  const small = (it) => { const ps = pieces(it); if (!ps.length) return false; return ps.every((q) => q.b.u1 - q.b.u0 < sliver || q.b.v1 - q.b.v0 < sliver); };
  const by = new Map(items.map((it) => [it.i + ',' + it.j, it]));
  let work = true, guard = 0;
  while (work && guard++ < 200) {
    work = false;
    for (const it of by.values()) {
      if (!small(it)) continue;
      const nb = [...by.values()].filter((o) => o !== it && ((o.j === it.j && Math.abs(o.i - it.i) === 1 && Math.abs(o.glass.v0 - it.glass.v0) < 1 && Math.abs(o.glass.v1 - it.glass.v1) < 1) || (o.i === it.i && Math.abs(o.j - it.j) === 1 && Math.abs(o.glass.u0 - it.glass.u0) < 1 && Math.abs(o.glass.u1 - it.glass.u1) < 1)));
      if (!nb.length) continue;
      const room = (o) => pieces(o).reduce((s, q) => s + Math.abs(area(q.poly)), 0);
      nb.sort((x, y) => room(y) - room(x));
      const o = nb[0], horiz = o.j === it.j;
      const g = { u0: Math.min(it.glass.u0, o.glass.u0), u1: Math.max(it.glass.u1, o.glass.u1), v0: Math.min(it.glass.v0, o.glass.v0), v1: Math.max(it.glass.v1, o.glass.v1) };
      if (horiz) { const at = it.i < o.i ? (it.glass.u1 + o.glass.u0) / 2 : (o.glass.u1 + it.glass.u0) / 2; dropU.push({ at, a: g.v0, b: g.v1 }); }
      else { const at = it.j < o.j ? (it.glass.v1 + o.glass.v0) / 2 : (o.glass.v1 + it.glass.v0) / 2; dropV.push({ at, a: g.u0, b: g.u1 }); }
      o.glass = g; o.from = [...o.from, ...it.from];
      by.delete(it.key); work = true; break;
    }
  }
  let dropped = { panes: 0, mullions: 0 };
  const panes = [];
  for (const it of by.values()) {
    const ps = pieces(it);
    if (!ps.length) { dropped.panes += it.from.length; continue; }
    ps.forEach((q) => panes.push({ i: it.i, j: it.j, poly: q.poly, area: Math.abs(area(q.poly)), perimeter: perim(q.poly), from: it.from }));
    dropped.panes += it.from.length - 1;
  }
  // mullions
  const uprights = [], horizontals = [];
  for (const m of L.mullions) {
    const vertical = Math.abs(m.a[0] - m.b[0]) < EPS, horizontal = Math.abs(m.a[1] - m.b[1]) < EPS;
    if (!vertical && !horizontal) { horizontals.push({ kind: m.kind, a: m.a, b: m.b, length: m.length, cut: false }); continue; }
    if (vertical) {
      const u = m.a[0], v0 = Math.min(m.a[1], m.b[1]), v1 = Math.max(m.a[1], m.b[1]), z = zAt(top, u);
      let parts = [[v0, Math.min(v1, z)]].filter(([x, y]) => y - x > EPS);
      parts = subtract(...(parts[0] || [0, 0]), dropU.filter((d) => Math.abs(d.at - u) < 1).map((d) => [d.a, d.b])).filter(([x, y]) => parts.length && y - x > EPS);
      if (!parts.length) { dropped.mullions++; continue; }
      parts.forEach(([x, y]) => uprights.push({ kind: m.kind, a: [u, x], b: [u, y], length: y - x, cut: y < v1 - EPS || x > v0 + EPS }));
    } else {
      const v = m.a[1], u0 = Math.min(m.a[0], m.b[0]), u1 = Math.max(m.a[0], m.b[0]);
      if (m.kind === 'border' && Math.abs(v - vMax) < 1e-3 && v > vMin + EPS) {   // the top border: kept where the line is not below it
        const keep = aboveRuns(top, u0, u1, v - EPS).filter(([x, y]) => y - x > EPS);
        const whole = keep.filter(() => true).map(([x, y]) => [x, y]);
        // where the line is at or above the top of the system the border stays; elsewhere the head takes over
        const flat = []; const s = stops(top, u0, u1, [v]);
        for (let k = 0; k + 1 < s.length; k++) if (zAt(top, (s[k] + s[k + 1]) / 2) >= v - 1e-3) { if (flat.length && Math.abs(flat[flat.length - 1][1] - s[k]) < 1e-5) flat[flat.length - 1][1] = s[k + 1]; else flat.push([s[k], s[k + 1]]); }
        void whole;
        if (!flat.length) dropped.mullions++;
        flat.forEach(([x, y]) => horizontals.push({ kind: 'border', a: [x, v], b: [y, v], length: y - x, cut: x > u0 + EPS || y < u1 - EPS }));
        continue;
      }
      let runs = aboveRuns(top, u0, u1, v).filter(([x, y]) => y - x > EPS);
      runs = runs.flatMap(([x, y]) => subtract(x, y, dropV.filter((d) => Math.abs(d.at - v) < 1).map((d) => [d.a, d.b])));
      if (!runs.length) { dropped.mullions++; continue; }
      runs.forEach(([x, y]) => horizontals.push({ kind: m.kind, a: [x, v], b: [y, v], length: y - x, cut: x > u0 + EPS || y < u1 - EPS }));
    }
  }
  // the head member: one along each stretch of the line below the top of the system
  const heads = [];
  for (let k = 1; k < top.length; k++) {
    let [ua, za] = top[k - 1], [ub, zb] = top[k];
    ua = Math.max(ua, uMin); ub = Math.min(ub, uMax);
    if (ub - ua < EPS) continue;
    const zl = zAt(top, ua), zr = zAt(top, ub);
    const s = stops([[ua, zl], [ub, zr]], ua, ub, [vMax]);
    for (let q = 0; q + 1 < s.length; q++) {
      const x = s[q], y = s[q + 1], zx = Math.min(vMax, zAt(top, x)), zy = Math.min(vMax, zAt(top, y));
      if (zAt(top, (x + y) / 2) >= vMax - 1e-3 || Math.min(zx, zy) < vMin - EPS && Math.max(zx, zy) < vMin) continue;
      heads.push({ a: [x, zx], b: [y, zy], length: Math.hypot(y - x, zy - zx) });
    }
    void za; void zb;
  }
  const sumL = (l) => l.reduce((s, m) => s + m.length, 0);
  return { panes, uprights, horizontals, heads, dropped,
    totals: { panes: panes.length, area: panes.reduce((s, p) => s + p.area, 0), mullions: uprights.length + horizontals.length, mullionLength: sumL(uprights) + sumL(horizontals), heads: heads.length, headLength: sumL(heads) } };
}

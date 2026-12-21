/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-arc.js — a curtain system drawn along an ARC (FX.1112). Pure, no DOM, no IFC, model millimetres.
 *
 * A curved system keeps the straight system's own numbers: its outline and grid are in the UNROLLED plane (u = length along the arc,
 * v = up), and its frame is the plane of the CHORD from the arc's start to its end (x along the chord, y up, n = the way a plan line
 * turns to its right). `bulge` is the wall's: tan(a quarter of the angle the arc turns); positive bows toward +n (to the right of the
 * drawn direction), negative to the other side. The chord is not stored: it follows from the arc length (the outline's width) and the bulge.
 *
 * How the glass and the frame lie (this is how curved curtain walls are made): every BAY (between two neighbouring grid lines, mullion
 * or not, and the two ends) is one flat facet, its two vertical edges on the arc. Each pane is a flat plate in its bay's plane; a vertical
 * mullion stands on the arc, its width along the tangent there; a horizontal piece runs straight from one bay edge to the next (one piece
 * per bay), so nothing cuts across the bays.
 *
 *   MAX_BULGE                                 the most a system may turn (a half circle, bulge 1)
 *   curveOf(arcLength, bulge) → { R, theta, chord, len, at(u) → [X, N], tan(u) → [tx, tN] } | null   (X along the chord, N toward +n; null = straight)
 *   facetLayout(L, bulge, { thickness }) → { panels, mullions, totals }   from layoutCurtain's result L (a rectangle outline):
 *       panels:   [{ …the layout's, bay, poly: [[s, v]…] (in the bay's plane: s along it from its start), origin: [X, N] (the bay's start, pushed back half
 *                 the thickness), x: [dx, dN] (along the bay), z: [-dN, dx] (the pane's normal), gross, net, perimeter }]
 *       mullions: [{ kind, a: [X, N, v] (centre line start), along: [cx, cN, cv], across: [cx, cN, cv] (unit; components along x, n, y), length }]
 *       totals:   as the layout's, with the true counts, areas and lengths of the pieces made
 *   unrolled(c) → true when a system has a bulge
 */
const TAU = 2 * Math.PI;
export const MAX_BULGE = 1;

export function curveOf(len, bulge) {
  const bg = Number(bulge) || 0;
  if (!(Math.abs(bg) > 1e-9) || !(len > 0)) return null;
  const sign = Math.sign(bg), theta = 4 * Math.atan(Math.abs(bg)), R = len / theta, chord = 2 * R * Math.sin(theta / 2);
  const Cn = -sign * R * Math.cos(theta / 2), Cx = chord / 2, dir = -sign;
  const phi = (u) => Math.atan2(0 - Cn, 0 - Cx) + dir * u / R;
  return {
    R, theta, chord, len, sign,
    at: (u) => { const f = phi(u); return [Cx + R * Math.cos(f), Cn + R * Math.sin(f)]; },
    tan: (u) => { const f = phi(u); return [-dir * Math.sin(f), dir * Math.cos(f)]; },
  };
}
export const unrolled = (c) => Math.abs(Number(c?.bulge) || 0) > 1e-9;

const poly = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const perim = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const unit2 = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };

export function facetLayout(L, bulge) {
  const T = L.totals, curve = curveOf(T.uMax - T.uMin, bulge);
  if (!curve) return null;
  const u0 = T.uMin, edges = [u0, ...L.linesU.map((l) => l.at), T.uMax];   // every bay edge, mullion or not
  const arc = (u) => curve.at(u - u0);
  const bayOf = (u) => { for (let i = 0; i + 1 < edges.length; i++) if (u <= edges[i + 1] + 1e-6) return i; return edges.length - 2; };
  const onEdge = (u) => edges.findIndex((e) => Math.abs(e - u) < 1e-6);
  /** a point of the system at u: on the bay's flat facet (the arc itself at a bay edge), and the tangent there */
  const place = (u) => {
    const e = onEdge(u);
    if (e >= 0) return { p: arc(edges[e]), t: curve.tan(edges[e] - u0) };
    const i = bayOf(u), A = arc(edges[i]), B = arc(edges[i + 1]), k = (u - edges[i]) / (edges[i + 1] - edges[i]);
    return { p: [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k], t: unit2(A, B) };
  };
  const panels = L.panels.map((p) => {
    const i = p.i, A = arc(edges[i]), B = arc(edges[i + 1]), len = Math.hypot(B[0] - A[0], B[1] - A[1]), k = len / (edges[i + 1] - edges[i]), x = unit2(A, B);
    const pl = p.glass.map(([u, v]) => [(u - edges[i]) * k, v]);
    return { ...p, bay: i, poly: pl, origin: A, x, z: [-x[1], x[0]], net: Math.abs(poly(pl)), perimeter: perim(pl), gross: Math.abs(poly(p.cell.map(([u, v]) => [(u - edges[i]) * k, v]))) };
  });
  const mullions = [];
  for (const m of L.mullions) {
    const du = m.b[0] - m.a[0], dv = m.b[1] - m.a[1];
    if (Math.abs(du) < 1e-6) {   // an upright: stands on its place, its width along the tangent
      const q = place(m.a[0]);
      mullions.push({ kind: m.kind, line: m.line, a: [q.p[0], q.p[1], m.a[1]], along: [0, 0, 1], across: [q.t[0], q.t[1], 0], length: Math.abs(dv) });
      continue;
    }
    // a run: one straight piece per bay it crosses
    const lo = Math.min(m.a[0], m.b[0]), hi = Math.max(m.a[0], m.b[0]), cuts = [lo, ...edges.filter((e) => e > lo + 1e-6 && e < hi - 1e-6), hi];
    for (let c = 0; c + 1 < cuts.length; c++) {
      const a = place(cuts[c]).p, b = place(cuts[c + 1]).p, d = unit2(a, b), length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 1e-6) continue;
      mullions.push({ kind: m.kind, line: m.line, a: [a[0], a[1], m.a[1]], along: [d[0], d[1], 0], across: [0, 0, 1], length });
    }
  }
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  return {
    panels, mullions,
    totals: { ...T, panels: panels.length, gross: sum(panels, (p) => p.gross), net: sum(panels, (p) => p.net), mullions: mullions.length, mullionLength: sum(mullions, (m) => m.length) },
  };
}
export { TAU };

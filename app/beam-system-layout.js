/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-system-layout.js: where the parallel beams of a beam system go (MW.1794). Plain geometry, no DOM and no model; millimetres.
 * The lines run along `angle` (degrees anticlockwise from +x) and are counted from the outline's low edge across them:
 *   spacing mode: the first at `start` from the low edge, then every `spacing`; nothing is added at the far edge
 *   count mode:   `count` lines, evenly between the edges (the gap to each edge equals the gap between lines)
 * Each line is cut to the outline and its holes (floor-frame.js clipLine), then pulled back by `endOffset` at both ends of every piece;
 * a piece shorter than `minLen` after that is left out and counted.
 * A piece's key is "line-piece", so laying out again keeps the beam that is still on the same line.
 */
import { clipLine } from './floor-frame.js';

export const MAX_LINES = 400, MIN_SPACING = 50, MIN_PIECE = 100, MAX_PIECES = 600;

/** The direction of the longest outline edge, degrees in [0, 180). */
export function longestEdgeAngle(poly) {
  let best = 0, ang = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best + 0.5) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
  }
  const m = ((ang % 180) + 180) % 180;
  return m > 180 - 1e-7 ? 0 : m;
}

/** → { angle, beams: [{ key, a, b }], dropped, lines, capped } */
export function systemLayout(poly, holes, o) {
  const none = { angle: 0, beams: [], dropped: 0, lines: 0, capped: false };
  if (!poly || poly.length < 3) return none;
  const angle = o.direction === 'edge' ? longestEdgeAngle(poly) : ((Number(o.angle) % 180) + 180) % 180;
  const r = angle * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const u = -s * p[0] + c * p[1]; lo = Math.min(lo, u); hi = Math.max(hi, u); }
  const W = hi - lo, offs = [];
  let capped = false;
  if (o.mode === 'count') {
    const n = Math.max(1, Math.min(MAX_LINES, Math.round(o.count) || 1));
    for (let i = 1; i <= n; i++) offs.push(lo + W * i / (n + 1));
  } else {
    const step = Math.max(MIN_SPACING, Number(o.spacing) || 0);
    // a line exactly on an edge is moved half a millimetre inside, so it is cut like any other
    for (let k = 0; ; k++) {
      const d = Math.max(0, Number(o.start) || 0) + k * step;
      if (d > W + 1e-6) break;
      if (offs.length >= MAX_LINES) { capped = true; break; }
      offs.push(lo + Math.min(W - 0.5, Math.max(0.5, d)));
    }
  }
  const rings = [poly, ...(holes || [])], e = Math.max(0, Number(o.endOffset) || 0), min = Math.max(MIN_PIECE, Number(o.minLen) || 0);
  const beams = [];
  let dropped = 0;
  offs.forEach((u, i) => {
    const at = [-s * u, c * u];
    clipLine(at, c, s, rings).forEach(([t0, t1], j) => {
      const a = t0 + e, b = t1 - e;
      if (b - a < min - 1e-6) { dropped++; return; }
      if (beams.length >= MAX_PIECES) { capped = true; return; }
      beams.push({ key: i + '-' + j, a: [at[0] + c * a, at[1] + s * a], b: [at[0] + c * b, at[1] + s * b] });
    });
  });
  return { angle, beams, dropped, lines: offs.length, capped };
}

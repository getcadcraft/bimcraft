/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stretch-ceiling.js — MW.55: the take-off of a stretch ceiling (film strips, welded seams, wall profile, corners, a platform for each light).
 * Pure geometry, no DOM, model mm. Our own layout rules, in the pattern of ceiling-grid.js.
 *
 *   STRETCH_DEFAULTS   { filmWidth: 3200, shrink: 7 (percent), barLength: 2500, drop: 50 }   (mm; `drop` = how far the film hangs below the slab, mm)
 *   stretchLayout(poly, holes, o) → null when the outline is degenerate (fewer than 3 points, no area, a non-number) or the film width is not > 0, else
 *       { dir, strips: [{ poly, width, length }], seams: [x1, y1, x2, y2, …], seamLength, filmArea, netArea, perimeter, bars, inside, outside }
 *     Frame: the outline's own axes — `o.angle` degrees (the angle the panel grid uses, default 0) about the outline box's centre.
 *     dir 'u' = the strips run along the frame's x axis (laid side by side across y); 'v' = along y (side by side across x).
 *     Strips are bands of `filmWidth` from the low edge of the outline box; the last band takes what is left, so a room narrower than the film
 *       has ONE strip and no seam. Each seam is a band edge cut to the outline less its holes.
 *     Which way: the direction with FEWER strips; on a tie the one with the SHORTER seam length; on a further tie 'u'. `o.dir` ('u' | 'v') forces it.
 *       (A 5.00 x 4.00 m room with 3.20 m film: 'u' = 2 strips, a 5.00 m seam; 'v' = 2 strips, a 4.00 m seam → 'v' by the tie rule.)
 *     filmArea: the strips' BOUNDING RECTANGLES (width x length) summed, LESS the shrink percent: film is cut smaller than the ceiling and
 *       stretched to fit when warmed, so the film to order is shrink-% under the rectangles. (5.00 x 4.00, 7 %: 20.00 m² x 0.93 = 18.60 m².)
 *     netArea: the outline's area less its holes. perimeter: the outline plus every hole (the profile runs round a column too); bars = ceil(perimeter / barLength).
 *     inside / outside: corners counted from the turning direction with the room on the left of every edge: a corner the room's angle is under 180° at is
 *       INSIDE (a plain rectangle: 4); a reflex corner is OUTSIDE (an L-room: 5 and 1); a hole's corners are all outside (a column: +4). Collinear points add none.
 *   platformsFor(poly, holes, fixtures) → the fixtures ({ at: [x, y] } or { x, y }) whose insert point lies in the loop and not in a hole.
 *   isPlatformDevice(kind, DEVICES) → what is counted: every device the electrical module hosts on a ceiling (luminaires, downlights, linear, emergency and
 *       exit lights, and the movement sensors, smoke / heat detectors and junction boxes there).
 * Tolerances are in mm; nothing here compares floats with ===.
 */
import { inRings, clipSeg } from './ceiling-grid.js';
import { inPoly } from './model-rooms.js';

export const STRETCH_DEFAULTS = { filmWidth: 3200, shrink: 7, barLength: 2500, drop: 50 };
const EPS = 0.5;   // mm

const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; };
const perimOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const okRing = (r) => Array.isArray(r) && r.length >= 3 && r.every((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));

/** Sutherland-Hodgman against one half-plane: keep a[axis] >= lim (keepHigh) or <= lim. */
function clipHalf(ring, axis, lim, keepHigh) {
  const inside = (p) => (keepHigh ? p[axis] >= lim : p[axis] <= lim);
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (lim - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

function corners(poly, holes) {
  let inside = 0, outside = 0;
  const count = (ring, wantCcw) => {
    const r = (areaOf(ring) > 0) === wantCcw ? ring : [...ring].reverse();   // region on the left of every edge
    const n = r.length;
    for (let i = 0; i < n; i++) {
      const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      if (lu < EPS || lv < EPS) continue;
      const cross = (ux * vy - uy * vx) / (lu * lv), dot = (ux * vx + uy * vy) / (lu * lv);
      if (Math.abs(cross) < 1e-6 && dot > 0) continue;   // straight on
      if (cross > 0) inside++; else outside++;
    }
  };
  count(poly, true);
  for (const h of holes) count(h, false);
  return { inside, outside };
}

function lay(rings, ext, dir, fw) {
  // rings are in the frame; strips along x ('u') are stacked across y, along y ('v') across x
  const across = dir === 'u' ? 1 : 0, along = dir === 'u' ? 0 : 1;
  const lo = ext[across][0], span = ext[across][1] - ext[across][0];
  const n = Math.max(1, Math.ceil(span / fw - 1e-9));
  const strips = [], seams = [];
  let seamLength = 0;
  for (let i = 0; i < n; i++) {
    const b0 = lo + i * fw, b1 = Math.min(lo + (i + 1) * fw, ext[across][1]);
    let piece = rings[0];
    if (i > 0) piece = clipHalf(piece, across, b0, true);
    if (i < n - 1) piece = clipHalf(piece, across, b1, false);
    let a0 = Infinity, a1 = -Infinity;
    for (const q of piece) { a0 = Math.min(a0, q[along]); a1 = Math.max(a1, q[along]); }
    strips.push({ frame: piece, width: b1 - b0, length: piece.length ? a1 - a0 : 0 });
    if (i > 0) {
      const A = along === 0 ? [ext[0][0] - 1, b0] : [b0, ext[1][0] - 1], B = along === 0 ? [ext[0][1] + 1, b0] : [b0, ext[1][1] + 1];
      for (const s of clipSeg(A, B, rings)) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l > EPS) { seams.push(s); seamLength += l; } }
    }
  }
  return { dir, strips, seams, seamLength };
}

export function stretchLayout(poly, holes = [], o = {}) {
  const O = { ...STRETCH_DEFAULTS, ...(o || {}) };
  const fw = Number(O.filmWidth);
  if (!okRing(poly) || !(fw > 0) || !Number.isFinite(fw)) return null;
  const hs = (holes || []).filter(okRing);
  const net0 = Math.abs(areaOf(poly)) - hs.reduce((s, h) => s + Math.abs(areaOf(h)), 0);
  if (!(Math.abs(areaOf(poly)) > 1)) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const ang = (Number(O.angle) || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
  const to = (p) => [(p[0] - cx) * ca + (p[1] - cy) * sa, -(p[0] - cx) * sa + (p[1] - cy) * ca];
  const back = (p) => [cx + p[0] * ca - p[1] * sa, cy + p[0] * sa + p[1] * ca];
  const rings = [poly, ...hs].map((r) => r.map(to));
  const ext = [[Infinity, -Infinity], [Infinity, -Infinity]];
  for (const q of rings[0]) for (let k = 0; k < 2; k++) { ext[k][0] = Math.min(ext[k][0], q[k]); ext[k][1] = Math.max(ext[k][1], q[k]); }
  const U = lay(rings, ext, 'u', fw), V = lay(rings, ext, 'v', fw);
  let pick;
  if (O.dir === 'u') pick = U; else if (O.dir === 'v') pick = V;
  else if (U.strips.length !== V.strips.length) pick = U.strips.length < V.strips.length ? U : V;
  else pick = V.seamLength + 1e-6 < U.seamLength ? V : U;
  const strips = pick.strips.map((s) => ({ poly: s.frame.map(back), width: s.width, length: s.length }));
  const seams = [];
  for (const s of pick.seams) { const a = back([s[0], s[1]]), b = back([s[2], s[3]]); seams.push(a[0], a[1], b[0], b[1]); }
  const rect = strips.reduce((s, x) => s + x.width * x.length, 0);
  const shrink = Math.min(Math.max(Number(O.shrink) || 0, 0), 90);
  const perimeter = perimOf(poly) + hs.reduce((s, h) => s + perimOf(h), 0);
  const bl = Number(O.barLength) > 0 ? Number(O.barLength) : STRETCH_DEFAULTS.barLength;
  const c = corners(poly, hs);
  return { dir: pick.dir, strips, seams, seamLength: pick.seamLength, filmArea: rect * (1 - shrink / 100), rectArea: rect, netArea: net0, perimeter,
    bars: Math.ceil(perimeter / bl - 1e-9), inside: c.inside, outside: c.outside };
}

export function platformsFor(poly, holes = [], fixtures = []) {
  if (!okRing(poly)) return [];
  return (fixtures || []).filter((f) => {
    const x = Array.isArray(f.at) ? f.at[0] : f.x, y = Array.isArray(f.at) ? f.at[1] : f.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    return inPoly(x, y, poly) && !(holes || []).some((h) => okRing(h) && inPoly(x, y, h));
  });
}

export const isPlatformDevice = (kind, DEVICES) => !!DEVICES?.[kind] && DEVICES[kind].mount === 'ceiling';

/** The numbers a read-out shows, from a ceiling's own settings (`c` as read by model-slabs readCeilings). */
export function stretchSpecOf(c) {
  if (!c || c.ceilingKind !== 'stretch') return null;
  const n = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  return { filmWidth: n(c.filmWidth, STRETCH_DEFAULTS.filmWidth), shrink: Number.isFinite(c.shrink) && c.shrink >= 0 ? c.shrink : STRETCH_DEFAULTS.shrink,
    barLength: n(c.barLength, STRETCH_DEFAULTS.barLength), drop: Number.isFinite(c.drop) && c.drop >= 0 ? c.drop : STRETCH_DEFAULTS.drop,
    dir: c.direction === 'u' || c.direction === 'v' ? c.direction : undefined, angle: Number(c.gridAngle) || 0 };
}

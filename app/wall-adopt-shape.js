/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-adopt-shape.js — the elevation of a wall another program wrote, as the top and base lines of a wall profile (wall-adopt.js).
 * No DOM, no IFC: plain numbers in the wall's own frame, mm: s along the centre line, d to its left, z up (the level's axes).
 *
 *   clippedLines({ foot, y0, y1, base, top, clips })  an upright extrusion (flat top at `top`) cut by planes:
 *       clips = [{ o: [s, d, z], n: [ns, nd, nz], poly: [[s, d]…] | null }], n pointing INTO the part that is cut away;
 *       poly = the plan outline the cut is limited to (null = everywhere).
 *   outlineLines(outline)                              a closed elevation outline [[s, z]…] extruded through the wall
 *   Both → { top: [[s, z]…], bottom: [[s, z]…] } (s rising, z absolute), or { error: 'clipPlan' | 'clipAcross' | 'clipBase' |
 *   'clipShape' | 'outline' }.
 */
/** How far (mm) a height may differ across the thickness, or from a straight line, before it counts. */
const TOL = 0.5;
/** A step in a top or base line is written as two points this far apart (the profile's points must run along the wall). */
export const STEP = 0.5;
const MIN_H = 10;   // as walls/shape.js: no part of a shaped wall lower than this
const R = (v) => Math.round(v * 1000) / 1000;

function inside(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** The d values where the line at `s` is inside the footprint, a hair in from each face: → [d…] */
function across(foot, s, y0, y1) {
  const want = [y0 + 0.01, (y0 + y1) / 2, y1 - 0.01];
  return want.filter((d) => inside([s, d], foot));
}
const planeZ = (c, s, d) => c.o[2] - (c.n[0] * (s - c.o[0]) + c.n[1] * (d - c.o[1])) / c.n[2];

/** Sorted, with values closer than 1 mm taken as one (the first and last are kept). */
function breaks(list, lo, hi) {
  const out = [lo];
  for (const s of list.filter((v) => v > lo + 1 && v < hi - 1).sort((a, b) => a - b)) if (s - out[out.length - 1] >= 1) out.push(s);
  out.push(hi);
  return out;
}
/** Pieces [{ a, b, za, zb }] in order → one line: a jump between pieces becomes a step, points in line with their neighbours go. */
function join(pieces) {
  const pts = [[pieces[0].a, pieces[0].za]];
  for (let i = 1; i < pieces.length; i++) {
    const p = pieces[i - 1], q = pieces[i];
    if (Math.abs(q.za - p.zb) <= TOL) { pts.push([q.a, p.zb]); continue; }
    pts.push([q.a, p.zb], [q.a + STEP, q.za + (q.zb - q.za) * STEP / (q.b - q.a)]);
  }
  pts.push([pieces.at(-1).b, pieces.at(-1).zb]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    if (c[0] - a[0] > 1e-9 && Math.abs(a[1] + (c[1] - a[1]) * (b[0] - a[0]) / (c[0] - a[0]) - b[1]) < 0.02) { pts.splice(i, 1); i--; }
  }
  return pts.map(([s, z]) => [R(s), R(z)]);
}
/** A straight piece over [a, b] from a height function sampled just inside it; null when it is not straight there. */
function piece(a, b, at) {
  const e = Math.min(0.2, (b - a) / 4), z1 = at(a + e), zm = at((a + b) / 2), z2 = at(b - e);
  if (z1.error || zm.error || z2.error) return { error: z1.error || zm.error || z2.error };
  if (Math.abs(zm.z - (z1.z + z2.z) / 2) > TOL) return { error: 'clipShape' };
  const k = (z2.z - z1.z) / (b - a - 2 * e);
  return { a, b, za: z1.z - k * e, zb: z2.z + k * e };
}

export function clippedLines({ foot, y0, y1, base, top, clips }) {
  for (const c of clips) {
    const len = Math.hypot(...c.n);
    if (!(Math.abs(c.n[2]) > 1e-6 * len)) return { error: 'clipPlan' };   // an upright cut face: it shortens or narrows the wall
    if (c.n[2] < 0) return { error: 'clipBase' };
  }
  const lo = Math.min(...foot.map((p) => p[0])), hi = Math.max(...foot.map((p) => p[0])), yc = (y0 + y1) / 2;
  const at = foot.map((p) => p[0]);
  const lines = [{ k: 0, m: top }];   // z = k·s + m along the centre line
  for (const c of clips) {
    lines.push({ k: -c.n[0] / c.n[2], m: planeZ(c, 0, yc) });
    for (let i = 0; c.poly && i < c.poly.length; i++) {
      const p = c.poly[i], q = c.poly[(i + 1) % c.poly.length];
      at.push(p[0]);
      for (const d of [y0 + 0.01, yc, y1 - 0.01]) if ((p[1] - d) * (q[1] - d) < 0) at.push(p[0] + (q[0] - p[0]) * (d - p[1]) / (q[1] - p[1]));
    }
  }
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) if (Math.abs(lines[i].k - lines[j].k) > 1e-9) at.push((lines[j].m - lines[i].m) / (lines[i].k - lines[j].k));
  const topAt = (s) => {
    const ds = across(foot, s, y0, y1);
    const zs = (ds.length ? ds : [yc]).map((d) => clips.reduce((z, c) => (!c.poly || inside([s, d], c.poly) ? Math.min(z, planeZ(c, s, d)) : z), top));
    const z = Math.min(...zs), zmax = Math.max(...zs);
    if (zmax - z > TOL * 2) return { error: 'clipAcross' };
    if (z - base < MIN_H) return { error: 'clipPlan' };
    return { z: (z + zmax) / 2 };
  };
  const s = breaks(at, lo, hi), pieces = [];
  for (let i = 1; i < s.length; i++) {
    const p = piece(s[i - 1], s[i], topAt);
    if (p.error) return p;
    pieces.push(p);
  }
  return { top: join(pieces), bottom: [[R(lo), R(base)], [R(hi), R(base)]] };
}

export function outlineLines(outline) {
  const lo = Math.min(...outline.map((p) => p[0])), hi = Math.max(...outline.map((p) => p[0]));
  if (!(hi - lo > 1)) return { error: 'outline' };
  const edges = outline.map((p, i) => [p, outline[(i + 1) % outline.length]]);
  const s = breaks(outline.map((p) => p[0]), lo, hi), low = [], high = [];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i], mid = (a + b) / 2;
    const cut = edges.filter(([p, q]) => (p[0] - mid) * (q[0] - mid) < 0)
      .map(([p, q]) => { const k = (q[1] - p[1]) / (q[0] - p[0]); return { at: (x) => p[1] + k * (x - p[0]) }; }).sort((x, y) => x.at(mid) - y.at(mid));
    if (cut.length !== 2) return { error: 'outline' };   // a notch or an overhang: not one height under one height
    low.push({ a, b, za: cut[0].at(a), zb: cut[0].at(b) });
    high.push({ a, b, za: cut[1].at(a), zb: cut[1].at(b) });
    if ([[a, 0], [b, 0]].some(([x]) => cut[1].at(x) - cut[0].at(x) < MIN_H)) return { error: 'outline' };
  }
  return { top: join(high), bottom: join(low) };
}

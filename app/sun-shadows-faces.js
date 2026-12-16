/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-faces.js (MW.760): sun shadows on the faces an elevation or a section shows. DOM-free.
 *
 *   faceShadows(CrossSection, { receivers, casters, sun, dir, cuts, near, far, box }) → { loops, tooBig }
 *       receivers  the faces the view can show: a Float64Array of triangles (x, y, z per corner, 9 numbers a triangle; plan mm, z up)
 *       casters    everything that can throw a shadow, the same way (also what is in front of a section's cut: the building stands)
 *       sun        sun-shadows.js sunAtLocal (up, dir: unit vector toward the sun)
 *       dir        the way the view looks: a horizontal unit vector [x, y]
 *       cuts       the section's cut outlines, in view coordinates (points [[x, z]…] or flat numbers): no shadow lies on a cut
 *       near, far  a section's cut plane and how deep it looks, as distances along dir (mm); an elevation gives neither
 *       box        { x0, y0, x1, y1 } view mm: nothing is drawn outside it
 *       loops      outlines in view coordinates (x along the view's right, [dir.y, −dir.x]; y = height), outer counter-clockwise, holes clockwise
 *
 * Every flat face plane is taken in turn: the part of it that is seen (less whatever stands in front of it, less the cut), then, when it
 * is turned toward the sun, only where the casters projected along the sun onto its plane cover it; turned away, all of it.
 */
const MAX_RECEIVER = 60000, EPS = 1;   // mm: what stays this close to a face is the face itself

const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
const ccw = (p) => (area2(p) < 0 ? p.slice().reverse() : p);

/** A polygon of points cut to f(p) ≥ 0, f linear over the points' values. */
function clip(pts, f) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push(a.map((v, k) => v + (b[k] - v) * t)); }
  }
  return out;
}
const boxOf = (pts) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return [x0, y0, x1, y1];
};
const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];

export function faceShadows(CrossSection, { receivers, casters, sun, dir, cuts = [], near = -Infinity, far = Infinity, box = null }) {
  const out = { loops: [], tooBig: false };
  if (!sun?.up || !sun.dir || !receivers?.length) return out;
  if (receivers.length / 9 > MAX_RECEIVER) return { loops: [], tooBig: true };
  const right = [dir[1], -dir[0]];
  const depth = (p) => p[0] * dir[0] + p[1] * dir[1];
  const flat = (p) => [p[0] * right[0] + p[1] * right[1], p[2]];
  // the faces in view: triangles as [x, height, depth], cut to the view's depth, grouped by their plane
  const faces = [], planes = new Map();
  for (let i = 0; i + 8 < receivers.length; i += 9) {
    const P = [0, 3, 6].map((k) => [receivers[i + k], receivers[i + k + 1], receivers[i + k + 2]]);
    const u = P[1].map((v, k) => v - P[0][k]), v = P[2].map((w, k) => w - P[0][k]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.hypot(...n);
    if (L < 1e-6) continue;
    n = n.map((c) => c / L);
    let toward = -(n[0] * dir[0] + n[1] * dir[1]);
    if (toward < 0) { n = n.map((c) => -c); toward = -toward; }   // the side the viewer sees, whichever way the triangle was wound
    let q = P.map((p) => [...flat(p), depth(p)]);
    if (near > -Infinity) q = clip(q, (p) => p[2] - near);
    if (far < Infinity && q.length) q = clip(q, (p) => far - p[2]);
    if (q.length < 3) continue;
    const face = { q, box: boxOf(q), dmin: Math.min(...q.map((p) => p[2])), key: null };
    faces.push(face);
    if (toward < 1e-3) continue;   // edge on: it has no area in this view
    const off = n[0] * P[0][0] + n[1] * P[0][1] + n[2] * P[0][2];
    const key = Math.round(n[0] * 1000) + ',' + Math.round(n[1] * 1000) + ',' + Math.round(n[2] * 1000) + ',' + Math.round(off);
    face.key = key;
    let pl = planes.get(key);
    if (!pl) {   // depth on this plane = a + b x + c height: from n · point = off with point = x right + depth dir + height up
      const nr = n[0] * right[0] + n[1] * right[1], nd = n[0] * dir[0] + n[1] * dir[1];
      planes.set(key, pl = { n, off, a: off / nd, b: -nr / nd, c: -n[2] / nd, polys: [] });
    }
    pl.polys.push(ccw(q.map((p) => [p[0], p[1]])));
  }
  if (!planes.size) return out;
  const made = [];
  const keep = (x) => { made.push(x); return x; };
  const cs = (polys) => keep(new CrossSection(polys.length ? polys : [[[0, 0], [1, 0], [2, 0]]], 'NonZero'));
  try {
    const cutPolys = [];
    for (const l of cuts) {
      const q = Array.isArray(l[0]) ? l.map((p) => [p[0], p[1]]) : Array.from({ length: l.length >> 1 }, (_, i) => [l[2 * i], l[2 * i + 1]]);
      if (q.length > 2) cutPolys.push(ccw(q));
    }
    const cutCs = cutPolys.length ? cs(cutPolys) : null;
    const frame = box ? cs([[[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]]]) : null;
    const sunDir = sun.dir, shades = [];
    for (const [key, pl] of planes) {
      let seen = cs(pl.polys);
      if (frame) seen = keep(seen.intersect(frame));
      if (cutCs) seen = keep(seen.subtract(cutCs));
      if (seen.isEmpty()) continue;
      const lit = pl.n[0] * sunDir[0] + pl.n[1] * sunDir[1] + pl.n[2] * sunDir[2];
      const bb = boxOf(pl.polys.flat());
      // what stands between the viewer and this plane hides it
      const dAt = (x, z) => pl.a + pl.b * x + pl.c * z;
      const deepest = Math.max(dAt(bb[0], bb[1]), dAt(bb[2], bb[1]), dAt(bb[0], bb[3]), dAt(bb[2], bb[3]));
      const front = [];
      for (const f of faces) {
        if (f.key === key || f.dmin >= deepest - EPS || apart(f.box, bb)) continue;
        const q = clip(f.q, (p) => dAt(p[0], p[1]) - EPS - p[2]);
        if (q.length < 3) continue;
        const poly = ccw(q.map((p) => [p[0], p[1]]));
        if (area2(poly) > 2) front.push(poly);
      }
      if (front.length) { seen = keep(seen.subtract(cs(front))); if (seen.isEmpty()) continue; }
      if (lit <= 1e-4) { shades.push(seen); continue; }   // turned away from the sun: the whole face
      const casts = [];
      for (let i = 0; i + 8 < casters.length; i += 9) {
        const h = [0, 3, 6].map((k) => pl.n[0] * casters[i + k] + pl.n[1] * casters[i + k + 1] + pl.n[2] * casters[i + k + 2] - pl.off);
        if (Math.max(h[0], h[1], h[2]) <= EPS) continue;   // not in front of the face
        const q = clip([0, 1, 2].map((k) => [casters[i + 3 * k], casters[i + 3 * k + 1], casters[i + 3 * k + 2], h[k]]), (p) => p[3] - EPS);
        if (q.length < 3) continue;
        const poly = q.map((p) => { const s = p[3] / lit; return flat([p[0] - sunDir[0] * s, p[1] - sunDir[1] * s, p[2] - sunDir[2] * s]); });
        if (apart(boxOf(poly), bb)) continue;
        const c = ccw(poly);
        if (area2(c) > 2) casts.push(c);
      }
      if (!casts.length) continue;
      const sh = keep(seen.intersect(cs(casts)));
      if (!sh.isEmpty()) shades.push(sh);
    }
    if (shades.length) {
      const all = shades.length === 1 ? shades[0] : cs(shades.flatMap((s) => s.toPolygons()));
      for (const l of keep(all.simplify(1)).toPolygons()) if (l.length >= 3 && Math.abs(area2(l)) > 2e3) out.loops.push(l.map((p) => [p[0], p[1]]));
    }
  } finally { for (const x of made) x.delete?.(); }
  return out;
}

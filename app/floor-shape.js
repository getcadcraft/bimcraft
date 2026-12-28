/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-shape.js — the slab itself shaped by points (MW.1655): a floor or flat roof drawn by outline takes height points, corner heights
 * and fold lines, each a height from the slab's top (up or down). The underside follows the top (the thickness stays) or stays flat (the
 * thickness varies, never under `least`). No DOM, millimetres: bin/test-slab-shape.mjs. The triangles are floor-falls.js (heights you set).
 *
 *   shape = { under: 'follow' | 'flat', least, points: [{ p: [x, y], h }], corners: [h | null], lines: [{ a: 'p0'|'c0', b }] }
 *   cannotShape(floor) → null | lang key          a raised or sunk area and a beam and block floor keep a flat slab
 *   checkShape(shape, floor) → { clean } | { err: { key, what, n } }
 *   solidOf(floor) → { closed: { points, tris } (z from the level), volume, grossVolume, zMin, zMax, thinnest, thickest }
 *   heightOf(floor, p) → the top's height from the nominal top at p (0 off the floor)
 *   carryShape(shape, oldRings, floor) → shape    after a move, turn or new outline: what still lies on the floor stays
 *   overlayFinish(floor, mesh) → the MW.892 finish mesh laid on the shaped top
 */
import { checkHeights, slabBuild, surfaceZ } from './floor-falls.js';
import { carryHeights, rigidMap } from './floor-falls-model.js';
import { intersectConvex, weld, areaOf, triangles as triangleRing } from './poly-clip.js';

export const SHAPE_DEFAULTS = { under: 'follow', least: 50, points: [], corners: [], lines: [] };
export const SHAPE_RANGE = { lo: -2000, hi: 2000 };
export const LEAST_MIN = 5;

export function cannotShape(f) {
  if (f.fa) return 'shape.err.area';
  if (f.frame?.construction === 'beamblock') return 'shape.err.beamblock';
  return null;
}
const rings = (f) => [f.points, (f.openings || []).map((o) => o.points)];

export function checkShape(shape, f) {
  const no = cannotShape(f);
  if (no) return { err: { key: no, what: 'edge', n: 0 } };
  const s = { ...SHAPE_DEFAULTS, ...shape };
  if (s.under === 'flat' && f.frame?.construction === 'framed') return { err: { key: 'shape.err.joists', what: 'edge', n: 0 } };
  if (s.under === 'flat' && !(s.least >= LEAST_MIN && s.least <= 2000)) return { err: { key: 'shape.err.least', what: 'edge', n: 0 } };
  const [outline, holes] = rings(f);
  const r = checkHeights({ mode: 'heights', edge: 0, points: s.points, corners: s.corners, lines: s.lines }, outline, holes, SHAPE_RANGE);
  if (r.err) return { err: { ...r.err, key: r.err.key === 'model.err.heights.below' ? 'shape.err.range' : r.err.key } };
  const clean = { under: s.under === 'flat' ? 'flat' : 'follow', least: s.least, points: r.clean.points, corners: r.clean.corners, lines: r.clean.lines };
  if (clean.under === 'flat') {
    // the thinnest place is at a mesh point: a height point, a corner, or where a line meets the outline
    let worst = null;
    clean.points.forEach((q, i) => { if (!worst || q.h < worst.h) worst = { h: q.h, what: 'point', n: i + 1 }; });
    clean.corners.forEach((h, i) => { if (h !== null && (!worst || h < worst.h)) worst = { h, what: 'corner', n: i + 1 }; });
    if (worst && f.thickness + worst.h < clean.least - 1e-9) return { err: { key: 'shape.err.thin', what: worst.what, n: worst.n, have: f.thickness + worst.h } };
  }
  return { clean };
}

const builds = new Map();
function build(f, withHoles) {
  const s = f.shape, [outline, holes] = rings(f);
  const key = JSON.stringify([outline, withHoles ? holes : [], s.points, s.corners, s.lines]);
  let b = builds.get(key);
  if (!b) {
    b = slabBuild(outline, withHoles ? holes : [], { edge: 0, points: s.points, corners: s.corners, lines: s.lines });
    if (builds.size > 32) builds.delete(builds.keys().next().value);
    builds.set(key, b);
  }
  return b;
}
const triPts = (b, t) => t.map((i) => [b.P[i][0] + b.ox, b.P[i][1] + b.oy]);
/** The height of the plane through a triangle of the build at p. */
function planeZ(b, t, p) {
  const [a, c, d] = triPts(b, t), A = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
  const wc = ((p[0] - a[0]) * (d[1] - a[1]) - (p[1] - a[1]) * (d[0] - a[0])) / A, wd = ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) / A;
  return b.z[t[0]] * (1 - wc - wd) + b.z[t[1]] * wc + b.z[t[2]] * wd;
}
/** The integral of the top's height over a polygon that lies inside triangle t. */
function under(b, t, poly) {
  let v = 0;
  for (let i = 1; i + 1 < poly.length; i++) {
    const q = [poly[0], poly[i], poly[i + 1]];
    v += areaOf(q) * (planeZ(b, t, q[0]) + planeZ(b, t, q[1]) + planeZ(b, t, q[2])) / 3;
  }
  return v;
}

export function solidOf(f) {
  const b = build(f, false), T = f.thickness, flat = f.shape.under === 'flat';
  const top = f.offset, bottomZ = (z) => (flat ? top - T : top + z - T);
  const n = b.P.length;
  const points = [...b.P.map((p, i) => [p[0] + b.ox, p[1] + b.oy, top + b.z[i]]), ...b.P.map((p, i) => [p[0] + b.ox, p[1] + b.oy, bottomZ(b.z[i])])];
  const tris = [];
  for (const [a, c, d] of b.M.tris) tris.push([a, c, d], [n + a, n + d, n + c]);
  for (const [a, c] of b.M.rim()) tris.push([n + a, n + c, c], [n + a, c, a]);
  // the flat underside needs only its rim, but the same points make the two halves meet without a seam
  let area = 0, sum = 0;
  for (const t of b.M.tris) { const q = triPts(b, t), A = areaOf(q); area += A; sum += A * (b.z[t[0]] + b.z[t[1]] + b.z[t[2]]) / 3; }
  const grossVolume = area * T + (flat ? sum : 0);
  let volume = grossVolume;
  for (const h of rings(f)[1]) {
    for (const hp of triangleRing(h)) {
      for (const t of b.M.tris) {
        const poly = intersectConvex(triPts(b, t), hp);
        if (poly.length) volume -= areaOf(poly) * T + (flat ? under(b, t, poly) : 0);
      }
    }
  }
  const used = [...new Set(b.M.tris.flat())];
  const lo = Math.min(...used.map((i) => b.z[i])), hi = Math.max(...used.map((i) => b.z[i]));
  return { closed: { points, tris }, volume, grossVolume, zMin: top + lo, zMax: top + hi, thinnest: flat ? T + lo : T, thickest: flat ? T + hi : T };
}
export function heightOf(f, p) {
  if (!f.shape) return 0;
  return surfaceZ(build(f, false), p) ?? 0;
}

export function carryShape(shape, oldRings, f) {
  if (!oldRings?.length) return shape;
  const now = [f.points, ...(f.openings || []).map((o) => o.points)];
  const same = now.length === oldRings.length && now.every((r, i) => r.length === oldRings[i].length && r.every((p, j) => Math.hypot(p[0] - oldRings[i][j][0], p[1] - oldRings[i][j][1]) < 0.5));
  if (same) return shape;
  const T = rigidMap(oldRings, now) || rigidMap([oldRings[0]], [now[0]]);   // a copy gets its openings after it is made
  const r = carryHeights({ edge: 0, least: 0, points: shape.points, corners: shape.corners, lines: shape.lines }, oldRings, { points: f.points, openings: f.openings || [] }, T, SHAPE_RANGE);
  return { ...shape, points: r.points, corners: r.corners, lines: r.lines };
}

// ------------------------------------------------------------------------------------------------------------ in the file
export const SHAPE_PSET = 'CadCraft_SlabShape';
const num = (v) => String(v).split(',').map(Number);
/** The shape kept on a slab (mm), or null. `rings`: the outline and openings it was made for. */
export function readShape(w, id) {
  const p = w.readPset(id, SHAPE_PSET);
  if (!p || !(p.On === true || /^(\.?T\.?|true)$/i.test(String(p.On)))) return null;
  const mm = w.unitMm, list = (t) => String(t || '').split(';').filter(Boolean);
  const points = list(p.Points).map(num).filter((v) => v.length === 3 && v.every(Number.isFinite)).map((v) => ({ p: [v[0] * mm, v[1] * mm], h: v[2] * mm }));
  const corners = p.Corners ? String(p.Corners).split(';').map((x) => (x === '' || !Number.isFinite(Number(x)) ? null : Number(x) * mm)) : [];
  const lines = list(p.Lines).map((x) => x.split('-')).filter((v) => v.length === 2).map(([a, b]) => ({ a, b }));
  const rings = String(p.Rings || '').split('|').filter(Boolean).map((r) => r.split(';').map((x) => num(x).map((v) => v * mm)));
  return { under: p.Under === 'flat' ? 'flat' : 'follow', least: Number(p.Least) > 0 ? Number(p.Least) * mm : SHAPE_DEFAULTS.least, points, corners, lines, rings };
}
/** The shape written on the slab (null: taken off; a property is never removed from its set, so On says it). */
export function writeShape(w, id, shape, rings) {
  if (!shape) {
    if (w.readPset(id, SHAPE_PSET)) w.upsertPset(id, SHAPE_PSET, [['On', 'IFCBOOLEAN', false]]);
    return;
  }
  const u = (v) => String(Math.round(w.u(v) * 1e6) / 1e6);
  w.upsertPset(id, SHAPE_PSET, [['On', 'IFCBOOLEAN', true], ['Under', 'IFCLABEL', shape.under], ['Least', 'IFCPOSITIVELENGTHMEASURE', Number(u(shape.least))],
    ['Points', 'IFCTEXT', shape.points.map((q) => u(q.p[0]) + ',' + u(q.p[1]) + ',' + u(q.h)).join(';')],
    ['Corners', 'IFCTEXT', shape.corners.map((h) => (h === null || h === undefined ? '' : u(h))).join(';')],
    ['Lines', 'IFCTEXT', shape.lines.map((l) => l.a + '-' + l.b).join(';')],
    ['Rings', 'IFCTEXT', rings.map((r) => r.map((q) => u(q[0]) + ',' + u(q[1])).join(';')).join('|')]]);
}

/** The finish (floor-falls.js mesh, its heights measured from a flat top) cut along the slab's own triangles and lifted onto them. */
export function overlayFinish(f, mesh) {
  const b = build(f, false), P = mesh.top.points;
  const polys = [];
  for (const t of mesh.top.tris) {
    const q = t.map((i) => [P[i][0], P[i][1]]), A = areaOf(q);
    for (const s of b.M.tris) { const poly = intersectConvex(q, triPts(b, s)); if (poly.length) polys.push({ poly, t, s, A }); }
  }
  const W = weld(polys.map((x) => x.poly));
  const finishZ = (p) => {
    let best = null, bestIn = -Infinity;
    for (const t of mesh.top.tris) {
      const [a, c, d] = t.map((i) => P[i]), A = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
      if (Math.abs(A) < 1e-9) continue;
      const wc = ((p[0] - a[0]) * (d[1] - a[1]) - (p[1] - a[1]) * (d[0] - a[0])) / A, wd = ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) / A;
      const m = Math.min(1 - wc - wd, wc, wd);
      if (m > bestIn) { bestIn = m; best = a[2] * (1 - wc - wd) + c[2] * wc + d[2] * wd; }
      if (m >= -1e-9) break;
    }
    return best ?? 0;
  };
  const s = W.points.map((p) => surfaceZ(b, p) ?? 0), h = W.points.map(finishZ), n = W.points.length;
  const closed = { points: [...W.points.map((p, i) => [p[0], p[1], s[i] + h[i]]), ...W.points.map((p, i) => [p[0], p[1], s[i]])], tris: [] };
  const edges = new Set();
  for (const [a, c, d] of W.tris) { closed.tris.push([a, c, d], [n + a, n + d, n + c]); edges.add(a + '_' + c); edges.add(c + '_' + d); edges.add(d + '_' + a); }
  for (const k of edges) { const [a, c] = k.split('_').map(Number); if (!edges.has(c + '_' + a)) closed.tris.push([n + a, n + c, c], [n + a, c, a]); }
  return { ...mesh, top: { points: closed.points.slice(0, n), tris: W.tris }, closed };
}

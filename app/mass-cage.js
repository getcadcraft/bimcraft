/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-cage.js: the freeform form of a building mass (MW.1366). No DOM, no IFC: plain numbers (mm; x y world, z from the mass's base,
 * the frame mass-faces.js uses). A freeform mass is a closed cage of flat faces and, on top of it, a number of smoothing rounds:
 *
 *   cage = { v: [[x,y,z]..], f: [[i,j,k..]..] (anticlockwise seen from outside), crease: [[i,j]..] (sharp edges),
 *            corner: [i..] (points that never move when smoothed), level: 0..3, grounded: true once the ground ring was made sharp }
 *
 *   cageOfSolid(solid)            a prism or { bodies } (mass-faces.js) -> cage; touching blocks are joined into one
 *   limitOfCage(cage)             -> { v, f }  the shape that counts (level rounds of Catmull-Clark with sharp edges)
 *   trisOf(mesh)                  -> [[a,b,c]..] points; flat faces cut into ears, bent ones along their shorter diagonal
 *   flatFaces(mesh)               -> [[[x,y,z]..]..] polygons that are all flat (a faceted BREP)
 *   sliceAt(mesh, z)              -> { area (mm2, holes taken off), loops: [[[x,y]..]..] } (outer loops anticlockwise, holes clockwise)
 *   measureCage(cage, floorHeight)-> the figures mass-faces.js measure gives, plus floorAreas_m2 and height (mm)
 *   closedProblem(mesh)           -> '' when every edge has exactly two faces running opposite ways, else what is wrong
 *   checkCage(cage)               throws { key: 'model.err.massfree.*' } on an open, empty or self-crossing cage
 *   readCage(raw)                 the stored JSON -> cage, or null
 */
export const MAX_LEVEL = 3, MAX_LIMIT_FACES = 200000;
const FLAT = 0.5;   // mm: a face whose points lie this near one plane is flat
export const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const L = len(a) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
export const avg = (list) => { const s = [0, 0, 0]; for (const p of list) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return mul(s, 1 / list.length); };
export const ek = (a, b) => (a < b ? a + ',' + b : b + ',' + a);

/** Newell: the area vector of a polygon (length = twice the area), right for concave and slightly bent faces. */
export function areaVector(P) {
  const n = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = sub(P[i], P[0]), b = sub(P[(i + 1) % P.length], P[0]), c = cross(a, b);
    n[0] += c[0]; n[1] += c[1]; n[2] += c[2];
  }
  return n;
}
export const faceNormalOf = (mesh, fi) => unit(areaVector(mesh.f[fi].map((i) => mesh.v[i])));
export const faceArea = (mesh, fi) => len(areaVector(mesh.f[fi].map((i) => mesh.v[i]))) / 2;
export function isFlat(P, tol = FLAT) {
  if (P.length < 4) return true;
  const n = unit(areaVector(P)), c = avg(P);
  return P.every((p) => Math.abs(dot(sub(p, c), n)) <= tol);
}
export const cloneCage = (c) => ({ v: c.v.map((p) => p.slice()), f: c.f.map((f) => f.slice()), crease: (c.crease || []).map((e) => e.slice()), corner: (c.corner || []).slice(), level: c.level || 0, grounded: !!c.grounded });

/** Face indices per edge key, with the direction each face runs it. */
export function edgeMap(mesh) {
  const E = new Map();
  mesh.f.forEach((f, fi) => f.forEach((a, k) => {
    const b = f[(k + 1) % f.length], key = ek(a, b);
    let e = E.get(key);
    if (!e) E.set(key, e = { key, a: Math.min(a, b), b: Math.max(a, b), faces: [], dirs: [] });
    e.faces.push(fi); e.dirs.push(a < b ? 1 : -1);
  }));
  return E;
}
export function closedProblem(mesh) {
  if (mesh.f.length < 4) return 'few';
  for (const f of mesh.f) if (f.length < 3 || new Set(f).size !== f.length || f.some((i) => !mesh.v[i])) return 'face';
  for (const e of edgeMap(mesh).values()) if (e.faces.length !== 2 || e.dirs[0] + e.dirs[1] !== 0) return 'edge';
  return '';
}

// ---------------------------------------------------------------- triangles, volume, slices
/** Ear cutting in the plane of the face; a fan when the outline is too odd for ears. */
function ears(P) {
  if (P.length === 3) return [[0, 1, 2]];
  const n = unit(areaVector(P)), idx = P.map((_, i) => i), out = [];
  const side = (a, b, p) => dot(cross(sub(b, a), sub(p, a)), n);
  let guard = 0;
  while (idx.length > 3 && guard++ < 2000) {
    let cut = -1;
    for (let k = 0; k < idx.length; k++) {
      const i = idx[(k + idx.length - 1) % idx.length], j = idx[k], l = idx[(k + 1) % idx.length];
      if (side(P[i], P[j], P[l]) <= 1e-6) continue;
      if (idx.some((m) => m !== i && m !== j && m !== l && side(P[i], P[j], P[m]) >= -1e-6 && side(P[j], P[l], P[m]) >= -1e-6 && side(P[l], P[i], P[m]) >= -1e-6)) continue;
      out.push([i, j, l]); cut = k; break;
    }
    if (cut < 0) break;
    idx.splice(cut, 1);
  }
  for (let k = 1; k + 1 < idx.length; k++) out.push([idx[0], idx[k], idx[k + 1]]);
  return out;
}
/** The triangles (or the polygon itself when flat) a face is made of, as index lists into the face. */
function faceParts(P, keepFlat) {
  if (isFlat(P)) return keepFlat ? [P.map((_, i) => i)] : ears(P);
  if (P.length === 4) return len(sub(P[0], P[2])) <= len(sub(P[1], P[3])) ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
  return ears(P);
}
export function trisOf(mesh) {
  const out = [];
  for (const f of mesh.f) { const P = f.map((i) => mesh.v[i]); for (const t of faceParts(P, false)) out.push(t.map((k) => P[k])); }
  return out;
}
export function flatFaces(mesh) {
  const out = [];
  for (const f of mesh.f) { const P = f.map((i) => mesh.v[i]); for (const t of faceParts(P, true)) out.push(t.map((k) => P[k])); }
  return out;
}
export function volumeOf(tris) {
  if (!tris.length) return 0;
  const o = tris[0][0];
  return tris.reduce((s, [a, b, c]) => s + dot(sub(a, o), cross(sub(b, o), sub(c, o))), 0) / 6;
}
export function sliceAt(mesh, z, tris = trisOf(mesh)) {
  // a point exactly on the plane counts as above it, so every triangle gives no segment or one
  const segs = [];
  for (const t of tris) {
    const up = t.map((p) => p[2] >= z);
    if (up[0] === up[1] && up[1] === up[2]) continue;
    let from = null, to = null;
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (up[i] === up[(i + 1) % 3]) continue;
      const [lo, hi] = a[2] < b[2] ? [a, b] : [b, a], s = (z - lo[2]) / (hi[2] - lo[2]);
      const p = [lo[0] + (hi[0] - lo[0]) * s, lo[1] + (hi[1] - lo[1]) * s];
      if (up[i]) from = p; else to = p;   // going down, then coming up: the inside is to the left
    }
    segs.push([from, to]);
  }
  if (!segs.length) return { area: 0, loops: [] };
  const o = segs[0][0];
  const area = segs.reduce((s, [a, b]) => s + (a[0] - o[0]) * (b[1] - o[1]) - (b[0] - o[0]) * (a[1] - o[1]), 0) / 2;
  const key = (p) => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100), from = new Map();
  segs.forEach((s, i) => { const k = key(s[0]); if (!from.has(k)) from.set(k, []); from.get(k).push(i); });
  const used = new Set(), loops = [];
  segs.forEach((s, i) => {
    if (used.has(i)) return;
    const loop = [];
    let j = i;
    while (j !== undefined && !used.has(j)) { used.add(j); loop.push(segs[j][0]); j = (from.get(key(segs[j][1])) || []).find((x) => !used.has(x)); }
    const clean = straight(loop);
    if (clean.length >= 3) loops.push(clean);
  });
  return { area: Math.abs(area), loops };
}
/** Drop repeated points and points on a straight run. */
export function straight(P) {
  let Q = P.filter((p, i) => Math.hypot(p[0] - P[(i + 1) % P.length][0], p[1] - P[(i + 1) % P.length][1]) > 0.05);
  Q = Q.filter((p, i) => {
    const a = Q[(i + Q.length - 1) % Q.length], b = Q[(i + 1) % Q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L > 0.05;
  });
  return Q;
}
export const ringArea2 = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + (a[0] - P[0][0]) * (b[1] - P[0][1]) - (b[0] - P[0][0]) * (a[1] - P[0][1]); }, 0) / 2;

export const zRange = (mesh) => { let lo = Infinity, hi = -Infinity; for (const p of mesh.v) { if (p[2] < lo) lo = p[2]; if (p[2] > hi) hi = p[2]; } return [lo, hi]; };

export function measureCage(cage, floorHeight = 3200) {
  const m = limitOfCage(cage), tris = trisOf(m), [lo, hi] = zRange(m);
  const floors = Math.max(1, Math.round((hi - lo) / floorHeight));   // the rule mass-faces.js measure uses
  const floorAreas = [];
  for (let k = 0; k < floors; k++) floorAreas.push(sliceAt(m, Math.min(lo + (k + 0.5) * floorHeight, hi - 0.01), tris).area / 1e6);
  let env = 0;
  for (const [a, b, c] of tris) { const n = cross(sub(b, a), sub(c, a)), A = len(n) / 2; if (A > 0 && Math.abs(n[2]) / (2 * A) < 0.999) env += A; }
  return { footprint_m2: sliceAt(m, lo + 0.01, tris).area / 1e6, gross_m2: floorAreas.reduce((a, b) => a + b, 0), volume_m3: volumeOf(tris) / 1e9, floors, envelope_m2: env / 1e6, floorAreas_m2: floorAreas, height: hi - lo, base: lo };
}

// ---------------------------------------------------------------- smoothing
/** One Catmull-Clark round with sharp edges and pinned corners. */
function round1({ v, f, crease, corner }) {
  const E = edgeMap({ f }), sharp = new Set(crease.map(([a, b]) => ek(a, b))), pin = new Set(corner);
  const fp = f.map((loop) => avg(loop.map((i) => v[i])));
  const vf = v.map(() => []), ve = v.map(() => []);
  f.forEach((loop, fi) => loop.forEach((i) => vf[i].push(fi)));
  for (const e of E.values()) { ve[e.a].push(e); ve[e.b].push(e); }
  const P = v.map((p, i) => {
    const n = ve[i].length;
    if (!n || pin.has(i)) return p.slice();
    const hard = ve[i].filter((e) => sharp.has(e.key));
    if (hard.length >= 3) return p.slice();
    if (hard.length === 2) { const o = hard.map((e) => v[e.a === i ? e.b : e.a]); return add(mul(p, 6 / 8), mul(add(o[0], o[1]), 1 / 8)); }
    const Q = avg(vf[i].map((fi) => fp[fi])), R = avg(ve[i].map((e) => mul(add(v[e.a], v[e.b]), 0.5)));
    return mul(add(add(Q, mul(R, 2)), mul(p, n - 3)), 1 / n);
  });
  const eIdx = new Map(), newCrease = [];
  for (const e of E.values()) {
    const hard = sharp.has(e.key), id = P.length;
    P.push(hard ? mul(add(v[e.a], v[e.b]), 0.5) : avg([v[e.a], v[e.b], fp[e.faces[0]], fp[e.faces[1]]]));
    eIdx.set(e.key, id);
    if (hard) newCrease.push([e.a, id], [id, e.b]);
  }
  const fBase = P.length;
  for (const p of fp) P.push(p);
  const F = [];
  f.forEach((loop, fi) => loop.forEach((i, k) => {
    const next = loop[(k + 1) % loop.length], prev = loop[(k + loop.length - 1) % loop.length];
    F.push([i, eIdx.get(ek(i, next)), fBase + fi, eIdx.get(ek(prev, i))]);
  }));
  return { v: P, f: F, crease: newCrease, corner: [...pin] };
}
export function limitFaceCount(cage, level = cage.level || 0) {
  return level > 0 ? cage.f.reduce((s, f) => s + f.length, 0) * 4 ** (level - 1) : cage.f.length;
}
export function limitOfCage(cage) {
  let m = { v: cage.v, f: cage.f, crease: cage.crease || [], corner: cage.corner || [] };
  for (let i = 0; i < (cage.level || 0); i++) m = round1(m);
  return { v: m.v, f: m.f };
}

// ---------------------------------------------------------------- is it a solid
/** Does the segment p-q pass through the inside of triangle t (touching does not count)? */
function pierces(p, q, t) {
  const [a, b, c] = t, n = cross(sub(b, a), sub(c, a)), L = len(n);
  if (L < 1) return false;
  const u = mul(n, 1 / L), dp = dot(sub(p, a), u), dq = dot(sub(q, a), u);
  if (!((dp > FLAT && dq < -FLAT) || (dp < -FLAT && dq > FLAT))) return false;
  const x = add(p, mul(sub(q, p), dp / (dp - dq)));
  const inside = (s, e) => dot(cross(sub(e, s), sub(x, s)), u) / (len(sub(e, s)) || 1) > FLAT;
  return inside(a, b) && inside(b, c) && inside(c, a);
}
export function crossesItself(mesh) {
  if (mesh.f.length > 1500) return false;   // a very dense cage is not searched (the tools that make one split faces flat)
  const tris = [], own = [];
  mesh.f.forEach((f) => { const P = f.map((i) => mesh.v[i]); for (const t of faceParts(P, false)) { tris.push(t.map((k) => P[k])); own.push(new Set(t.map((k) => f[k]))); } });
  const box = tris.map((t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]));
  for (const e of edgeMap(mesh).values()) {
    const p = mesh.v[e.a], q = mesh.v[e.b];
    for (let i = 0; i < tris.length; i++) {
      if (own[i].has(e.a) || own[i].has(e.b)) continue;
      if ([0, 1, 2].some((k) => Math.max(p[k], q[k]) < box[i][k][0] || Math.min(p[k], q[k]) > box[i][k][1])) continue;
      if (pierces(p, q, tris[i])) return true;
    }
  }
  return false;
}
export function checkCage(cage) {
  if (cage.v.some((p) => p.length !== 3 || !p.every(Number.isFinite))) refuse('model.err.massfree.open');
  if (closedProblem(cage)) refuse('model.err.massfree.open');
  if (cage.f.some((_, i) => faceArea(cage, i) < 100)) refuse('model.err.massfree.collapse');
  if (!(volumeOf(trisOf(cage)) > 1e6)) refuse('model.err.massfree.cross');
  if (crossesItself(cage)) refuse('model.err.massfree.cross');
  return cage;
}
export function readCage(raw) {
  try {
    const c = { v: raw.v.map((p) => p.map(Number)), f: raw.f.map((f) => f.map(Number)), crease: (raw.crease || []).map((e) => [Number(e[0]), Number(e[1])]), corner: (raw.corner || []).map(Number), level: Math.max(0, Math.min(MAX_LEVEL, Math.round(Number(raw.level) || 0))), grounded: !!raw.grounded };
    if (c.v.some((p) => p.length !== 3 || !p.every(Number.isFinite)) || closedProblem(c)) return null;
    if (limitFaceCount(c) > MAX_LIMIT_FACES) c.level = 0;
    return c;
  } catch (e) { return null; }
}
/** For storage: points to 0.1 mm. */
export const cageJSON = (c) => ({ v: c.v.map((p) => p.map((x) => Math.round(x * 10) / 10)), f: c.f, crease: c.crease || [], corner: c.corner || [], level: c.level || 0, grounded: !!c.grounded });

// ---------------------------------------------------------------- from prisms
const inPoly = (x, y, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) c = !c;
  }
  return c;
};
/** The plan cells the outlines of all bodies cut each other into: simple anticlockwise rings of point indices (no holes). */
function planCells(rings) {
  const pts = [];
  const at = (p) => { let i = pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1); if (i < 0) i = pts.push([p[0], p[1]]) - 1; return i; };
  const segs = [];
  for (const P of rings) P.forEach((a, i) => segs.push([at(a), at(P[(i + 1) % P.length])]));
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const a = pts[segs[i][0]], b = pts[segs[i][1]], c = pts[segs[j][0]], d = pts[segs[j][1]];
    const k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
    if (Math.abs(k) < 1e-6) continue;
    const s = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / k;
    if (s > 1e-9 && s < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) at([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
  }
  const edges = new Set();
  const split = (i0, i1) => {
    const a = pts[i0], b = pts[i1], d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] * d[0] + d[1] * d[1];
    const on = pts.map((p, i) => [i, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2, Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / Math.sqrt(L2)])
      .filter(([, s, off]) => off < 1 && s > -1e-9 && s < 1 + 1e-9).sort((x, y) => x[1] - y[1]);
    for (let k = 0; k + 1 < on.length; k++) if (on[k][0] !== on[k + 1][0]) edges.add(ek(on[k][0], on[k + 1][0]));
  };
  for (const [a, b] of segs) split(a, b);
  const trace = () => {
    const out = pts.map(() => []);
    for (const key of edges) { const [a, b] = key.split(',').map(Number); out[a].push(b); out[b].push(a); }
    out.forEach((list, i) => list.sort((p, q) => Math.atan2(pts[p][1] - pts[i][1], pts[p][0] - pts[i][0]) - Math.atan2(pts[q][1] - pts[i][1], pts[q][0] - pts[i][0])));
    const seen = new Set(), faces = [];
    for (const key of edges) for (const [a0, b0] of [key.split(',').map(Number), key.split(',').map(Number).reverse()]) {
      if (seen.has(a0 + '>' + b0)) continue;
      const ring = [];
      let a = a0, b = b0;
      while (!seen.has(a + '>' + b)) { seen.add(a + '>' + b); ring.push(a); const l = out[b], k = l.indexOf(a); const c = l[(k + l.length - 1) % l.length]; a = b; b = c; }
      faces.push({ ring, area: ringArea2(ring.map((i) => pts[i])) });
    }
    return faces;
  };
  // an outline standing inside a cell without touching its rim leaves a hole: cut the hole open with two straight cuts
  const touches = (s, t) => {
    const a = pts[s[0]], b = pts[s[1]], c = pts[t[0]], d = pts[t[1]];
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    if (s.some((i) => t.includes(i))) return false;
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  };
  for (let guard = 0; guard < 40; guard++) {
    const comp = pts.map((_, i) => i), root = (i) => (comp[i] === i ? i : (comp[i] = root(comp[i])));
    for (const key of edges) { const [a, b] = key.split(',').map(Number); comp[root(a)] = root(b); }
    const used = [...new Set([...edges].flatMap((k) => k.split(',').map(Number)))];
    const islands = [...new Set(used.map(root))];
    if (islands.length < 2) break;
    const main = root(used.reduce((m, i) => (pts[i][0] < pts[m][0] ? i : m), used[0]));
    const isle = islands.find((r) => r !== main);
    const inner = used.filter((i) => root(i) === isle), outer = used.filter((i) => root(i) === main);
    const cand = [];
    for (const i of inner) for (const o of outer) cand.push([Math.hypot(pts[i][0] - pts[o][0], pts[i][1] - pts[o][1]), i, o]);
    cand.sort((a, b) => a[0] - b[0]);
    const cut = [];
    for (const [, i, o] of cand) {
      if (cut.length === 2 || cut.some(([x, y]) => x === i || y === o)) continue;
      const all = [...edges].map((k) => k.split(',').map(Number)).concat(cut);
      if (all.some((s) => touches([i, o], s))) continue;
      cut.push([i, o]);
    }
    if (!cut.length) break;
    for (const [a, b] of cut) edges.add(ek(a, b));
  }
  return { pts, cells: trace().filter((c) => c.area > 1).map((c) => c.ring) };
}

/** Join flat faces that lie in one plane and share one run of edges, then drop points left in the middle of a straight edge. */
export function joinFaces(mesh) {
  const faces = mesh.f.map((f) => f.slice());
  const norm = (f) => unit(areaVector(f.map((i) => mesh.v[i])));
  const joinTwo = (A, B) => {
    const inB = new Set(B.map((a, k) => a + '>' + B[(k + 1) % B.length]));
    const shared = A.map((a, k) => inB.has(A[(k + 1) % A.length] + '>' + a));
    const n = shared.filter(Boolean).length;
    if (!n || n === A.length) return null;
    const starts = shared.map((s, k) => s && !shared[(k + A.length - 1) % A.length]).map((s, k) => (s ? k : -1)).filter((k) => k >= 0);
    if (starts.length !== 1) return null;
    const s = starts[0], first = A[s], last = A[(s + n) % A.length];
    const partA = [];
    for (let k = (s + n) % A.length; ; k = (k + 1) % A.length) { partA.push(A[k]); if (A[k] === first) break; }
    const partB = [];
    for (let k = (B.indexOf(first) + 1) % B.length; B[k] !== last; k = (k + 1) % B.length) partB.push(B[k]);
    const out = partA.concat(partB);
    return new Set(out).size === out.length ? out : null;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
      const na = norm(faces[i]), nb = norm(faces[j]);
      if (dot(na, nb) < 0.99999 || Math.abs(dot(sub(mesh.v[faces[j][0]], mesh.v[faces[i][0]]), na)) > FLAT) continue;
      const got = joinTwo(faces[i], faces[j]);
      if (got) { faces[i] = got; faces.splice(j, 1); j = i; changed = true; }
    }
  }
  // a point only two faces use, in the middle of a straight line
  for (let changed = true; changed;) {
    changed = false;
    const uses = new Map();
    faces.forEach((f, fi) => f.forEach((i) => { if (!uses.has(i)) uses.set(i, []); uses.get(i).push(fi); }));
    for (const [i, list] of uses) {
      if (list.length !== 2 || list.some((fi) => faces[fi].length < 4)) continue;
      const f = faces[list[0]], k = f.indexOf(i), a = mesh.v[f[(k + f.length - 1) % f.length]], b = mesh.v[f[(k + 1) % f.length]];
      if (len(cross(sub(mesh.v[i], a), sub(b, a))) / (len(sub(b, a)) || 1) > FLAT) continue;
      for (const fi of list) faces[fi] = faces[fi].filter((x) => x !== i);
      changed = true;
      break;
    }
  }
  return compact({ ...mesh, f: faces });
}
/** Drop points no face uses, keeping crease and corner indices right. */
export function compact(c) {
  const map = new Map(), v = [];
  const f = c.f.map((loop) => loop.map((i) => { if (!map.has(i)) map.set(i, v.push(c.v[i]) - 1); return map.get(i); }));
  return { ...c, v, f, crease: (c.crease || []).filter((e) => e.every((i) => map.has(i))).map((e) => e.map((i) => map.get(i))), corner: (c.corner || []).filter((i) => map.has(i)).map((i) => map.get(i)) };
}

export function cageOfSolid(solid) {
  if (solid.cage) return cloneCage(solid.cage);
  const bodies = (solid.bodies || [solid]).map((b) => { const pts = b.pts.map((q) => [q[0], q[1]]); if (ringArea2(pts) < 0) pts.reverse(); return { pts, z0: b.z0 || 0, h: b.h }; });
  const v = [], f = [];
  const at = (x, y, z) => { let i = v.findIndex((q) => Math.abs(q[0] - x) < 1 && Math.abs(q[1] - y) < 1 && Math.abs(q[2] - z) < 1); if (i < 0) i = v.push([x, y, z]) - 1; return i; };
  if (bodies.length === 1) {
    const b = bodies[0], n = b.pts.length;
    const lo = b.pts.map((q) => at(q[0], q[1], b.z0)), hi = b.pts.map((q) => at(q[0], q[1], b.z0 + b.h));
    f.push(lo.slice().reverse(), hi.slice());
    for (let i = 0; i < n; i++) f.push([lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]]);
    return checkCage({ v, f, crease: [], corner: [], level: 0, grounded: false });
  }
  const { pts, cells } = planCells(bodies.map((b) => b.pts));
  const zs = [...new Set(bodies.flatMap((b) => [b.z0, b.z0 + b.h]).map((z) => Math.round(z * 10) / 10))].sort((a, b) => a - b);
  const inside = cells.map((ring) => {
    // a point surely inside the cell: just left of its longest edge
    let best = 0, p = null;
    ring.forEach((i, k) => { const a = pts[i], b = pts[ring[(k + 1) % ring.length]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; p = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / L * 0.5, (a[1] + b[1]) / 2 + (b[0] - a[0]) / L * 0.5]; } });
    return bodies.map((b) => inPoly(p[0], p[1], b.pts));
  });
  const full = (c, k) => k >= 0 && k < zs.length - 1 && bodies.some((b, j) => inside[c][j] && b.z0 < (zs[k] + zs[k + 1]) / 2 && b.z0 + b.h > (zs[k] + zs[k + 1]) / 2);
  const owner = new Map();
  cells.forEach((ring, c) => ring.forEach((a, k) => owner.set(a + '>' + ring[(k + 1) % ring.length], c)));
  cells.forEach((ring, c) => {
    for (let k = 0; k < zs.length; k++) {
      const below = full(c, k - 1), above = full(c, k);
      if (below && !above) f.push(ring.map((i) => at(pts[i][0], pts[i][1], zs[k])));
      if (!below && above) f.push(ring.map((i) => at(pts[i][0], pts[i][1], zs[k])).reverse());
    }
    ring.forEach((a, e) => {
      const b = ring[(e + 1) % ring.length], other = owner.get(b + '>' + a);
      for (let k = 0; k < zs.length - 1; k++) {
        if (!full(c, k) || (other !== undefined && full(other, k))) continue;
        f.push([at(pts[a][0], pts[a][1], zs[k]), at(pts[b][0], pts[b][1], zs[k]), at(pts[b][0], pts[b][1], zs[k + 1]), at(pts[a][0], pts[a][1], zs[k + 1])]);
      }
    });
  });
  return checkCage({ ...joinFaces({ v, f, crease: [], corner: [] }), level: 0, grounded: false });
}

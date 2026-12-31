/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports.js — FX.1406: where the supports of a pipe run go and what each is fixed to. No DOM, writes nothing:
 * bin/test-bimcraft-route-supports.mjs runs it in Node. Plan mm in the run's storey; mep/run-supports-model.js writes the result.
 *
 *   supportStations(verts, parts, { spacing, end }) → [{ s, at, d }]   the places along a run (s = mm along it from its first
 *       point, at = the centre line there, d = the way the run goes): `end` mm in from each end of every straight leg (so one
 *       near each end of the run and each side of a bend), and between them no further apart than `spacing`; only ever on
 *       straight pipe (`parts` = the run's parts from mepLayout: a valve, a tee or a reducer takes no support)
 *   hostsFrom(batches, classOf, { keyBase, isCeiling }) → [{ id, role: 'wall' | 'slab' | 'ceiling', box, tris }]
 *       the walls, slabs and roofs (and ceilings) of the loaded model in the viewer's metres, read once; id = the express id
 *   surfacesNear(hosts, toPlan, near, skip) → the same in plan mm: those that reach into near = [x0, y0, z0, x1, y1, z1] (plan mm),
 *       without the ones skip(id) leaves out
 *   fixingAt(at, d, surfaces, { radius, reach }) → { kind: 'bracket' | 'hanger' | 'floor', foot, u, gap, host } | { why }
 *       the nearest surface within `reach` mm of the outside of the pipe: square off a wall (bracket), straight up to a ceiling,
 *       slab or roof (hanger), straight down to a slab or roof (floor support). A riser only takes brackets. why: 'none' =
 *       nothing within reach, 'inside' = the pipe is inside a wall or slab there, or its outside cuts into one
 *   planSupports(verts, parts, surfaces, { od, insulation, spacing, end, reach }) → { supports: [{ s, at, d, kind, foot, u,
 *       gap, host }], missing: [{ s, why }] }
 * The spacing and the distance from ends are typed by the person: no standard's or maker's table is used, none is suggested, and no
 * load is worked out.
 */
import { elementsOf } from '../clash.js';
import { add3 as add, sub3 as sub, scale3 as mul, dot3 as dot, cross3 as cross, len3 as len } from '../geom-vec.js';

export const MIN_SPACING = 100;       // mm: a typing slip, not advice
export const MAX_AT_ONCE = 2000;      // supports one change makes
export const CLAMP_W = 30;
const WALLS = ['IfcWall', 'IfcWallStandardCase', 'IfcWallElementedCase'];
const SLABS = ['IfcSlab', 'IfcSlabStandardCase', 'IfcSlabElementedCase', 'IfcRoof'];

/** The straight legs of a run: corners in one line count as one leg. s0 = mm along the run where the leg starts. */
function legsOf(verts) {
  const out = [];
  let s = 0;
  for (let i = 1; i < verts.length; i++) {
    const v = sub(verts[i], verts[i - 1]), L = len(v);
    if (L < 0.5) continue;
    const d = mul(v, 1 / L), last = out[out.length - 1];
    if (last && dot(last.d, d) > 0.99999) last.L += L;
    else out.push({ a: verts[i - 1], d, L, s0: s });
    s += L;
  }
  return out;
}

/** Where a leg is straight pipe: [[t0, t1]] in mm from the leg's start, pieces that touch joined. */
function straightOf(leg, parts) {
  const spans = [];
  for (const p of parts) {
    if (p.kind !== 'segment') continue;
    const off = (q) => { const v = sub(q, leg.a), t = dot(v, leg.d); return { t, d: len(sub(v, mul(leg.d, t))) }; };
    const a = off(p.a), b = off(p.b);
    if (a.d > 1 || b.d > 1) continue;
    const t0 = Math.max(0, Math.min(a.t, b.t)), t1 = Math.min(leg.L, Math.max(a.t, b.t));
    if (t1 - t0 > 0.5) spans.push([t0, t1]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const sp of spans) {
    const last = out[out.length - 1];
    if (last && sp[0] - last[1] < 1) last[1] = Math.max(last[1], sp[1]);
    else out.push(sp.slice());
  }
  return out;
}

export function supportStations(verts, parts, { spacing, end }) {
  const gap = Math.max(MIN_SPACING, spacing), out = [], half = CLAMP_W / 2;
  for (const leg of legsOf(verts)) {
    const spans = straightOf(leg, parts);
    // where a clamp fits whole
    const fit = spans.filter(([a, b]) => b - a >= CLAMP_W).map(([a, b]) => [a + half, b - half]);
    if (!fit.length) continue;
    const snap = (t) => {
      let best = null;
      for (const [a, b] of fit) { const q = Math.max(a, Math.min(b, t)); if (best === null || Math.abs(q - t) < Math.abs(best - t)) best = q; }
      return best;
    };
    const lo = spans[0][0], hi = spans[spans.length - 1][1], e = Math.min(Math.max(0, end), (hi - lo) / 2);
    const first = lo + e, last = hi - e, n = last - first < CLAMP_W ? 0 : Math.ceil((last - first - 0.1) / gap);   // no room for two clamps: one, in the middle; corners are kept to 0.001 mm, so a hair over is not one support more
    const at = [];
    for (let i = 0; i <= n; i++) at.push(snap(n > 0 ? first + ((last - first) * i) / n : (first + last) / 2));
    at.sort((a, b) => a - b);
    const ts = at.filter((t, i) => !i || t - at[i - 1] > 1);
    // a place moved off a valve may leave its neighbours further apart than the spacing: fill where there is straight pipe
    for (let i = 1; i < ts.length;) {
      const mid = snap((ts[i - 1] + ts[i]) / 2);
      if (ts[i] - ts[i - 1] > gap + 1 && mid - ts[i - 1] > 1 && ts[i] - mid > 1) ts.splice(i, 0, mid);
      else i++;
    }
    for (const t of ts) out.push({ s: leg.s0 + t, at: add(leg.a, mul(leg.d, t)), d: leg.d });
  }
  return out;
}

const apart = (a, b) => [0, 1, 2].some((k) => a[k] > b[k + 3] || a[k + 3] < b[k]);
const EMPTY = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const grow = (box, q) => { for (let k = 0; k < 3; k++) { if (q[k] < box[k]) box[k] = q[k]; if (q[k] > box[k + 3]) box[k + 3] = q[k]; } };

export function hostsFrom(batches, classOf, { keyBase = 0, isCeiling = () => false } = {}) {
  const roles = new Map();
  for (const [key, cls] of classOf) {
    const role = WALLS.includes(cls) ? 'wall' : SLABS.includes(cls) ? 'slab' : cls === 'IfcCovering' && isCeiling(key - keyBase) ? 'ceiling' : null;
    if (role) roles.set(key, role);
  }
  return elementsOf(batches, new Set(roles.keys())).map((e) => ({ id: e.key - keyBase, role: roles.get(e.key), box: e.box, tris: e.tris }));
}
export function surfacesNear(hosts, toPlan, near, skip = () => false) {
  const out = [];
  for (const h of hosts) {
    // its box first: a long building has many walls nowhere near this run
    const B = h.box, rough = EMPTY.slice();
    for (let i = 0; i < 8; i++) grow(rough, toPlan([B[i & 1 ? 3 : 0], B[i & 2 ? 4 : 1], B[i & 4 ? 5 : 2]]));
    if (apart(rough, near) || skip(h.id)) continue;
    const tris = new Float64Array(h.tris.length), box = EMPTY.slice();
    for (let i = 0; i < tris.length; i += 3) {
      const q = toPlan([h.tris[i], h.tris[i + 1], h.tris[i + 2]]);
      for (let k = 0; k < 3; k++) tris[i + k] = q[k];
      grow(box, q);
    }
    out.push({ id: h.id, role: h.role, box, tris });
  }
  return out;
}

const corner = (T, i) => [T[i], T[i + 1], T[i + 2]];
/** Whether q (in the triangle's plane) is inside it, with a little slack on the edges. */
function inTri(q, a, b, c) {
  const v0 = sub(b, a), v1 = sub(c, a), v2 = sub(q, a);
  const d00 = dot(v0, v0), d01 = dot(v0, v1), d11 = dot(v1, v1), d20 = dot(v2, v0), d21 = dot(v2, v1), den = d00 * d11 - d01 * d01;
  if (Math.abs(den) < 1e-9) return false;
  const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  return v >= -1e-6 && w >= -1e-6 && v + w <= 1 + 1e-6;
}
/** Inside a closed solid: a ray from p crosses its faces an odd number of times. */
function inside(surface, p) {
  const B = surface.box;
  if (p[0] <= B[0] || p[1] <= B[1] || p[2] <= B[2] || p[0] >= B[3] || p[1] >= B[4] || p[2] >= B[5]) return false;
  const dir = [0.5298, 0.3461, 0.7743], T = surface.tris;   // skew, so it runs along no face and through no edge of a square building
  let n = 0;
  for (let i = 0; i + 8 < T.length; i += 9) {
    const a = corner(T, i), e1 = sub(corner(T, i + 3), a), e2 = sub(corner(T, i + 6), a), h = cross(dir, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(p, a), u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = dot(dir, q) / det;
    if (v < 0 || u + v > 1) continue;
    if (dot(e2, q) / det > 1e-6) n++;
  }
  return n % 2 === 1;
}

export function fixingAt(at, d, surfaces, { radius, reach }) {
  for (const s of surfaces) if (s.role !== 'ceiling' && inside(s, at)) return { why: 'inside' };
  const riser = Math.abs(d[2]) > 0.7, far = radius + reach, around = [...at.map((x) => x - far), ...at.map((x) => x + far)];
  let best = null;
  for (const s of surfaces) {
    if (apart(s.box, around)) continue;
    let own = null, cuts = false;   // cuts: the pipe cuts into this one. It is not fixed to its far side, with the arm through it
    const take = (kind, foot, u, dist) => {
      const gap = dist - radius;
      if (gap < -1) cuts = true;
      else if (gap <= reach && (!own || gap < own.gap - 0.5)) own = { kind, foot, u, gap: Math.max(0, gap), host: s.id };
    };
    const T = s.tris;
    for (let i = 0; i + 8 < T.length; i += 9) {
      const a = corner(T, i), b = corner(T, i + 3), c = corner(T, i + 6), m = cross(sub(b, a), sub(c, a)), l = len(m);
      if (l < 1e-6) continue;
      const n = mul(m, 1 / l);
      if (s.role === 'wall') {
        // a face that stands, roughly beside the run (not the face the run is heading into)
        if (Math.abs(n[2]) > 0.3 || Math.abs(dot(n, d)) > 0.5) continue;
        const h = dot(sub(at, a), n), foot = sub(at, mul(n, h));
        if (inTri(foot, a, b, c)) take('bracket', foot, mul(n, h > 0 ? -1 : 1), Math.abs(h));
      } else {
        if (riser || Math.abs(n[2]) < 0.3) continue;
        const z = a[2] - (n[0] * (at[0] - a[0]) + n[1] * (at[1] - a[1])) / n[2], foot = [at[0], at[1], z], up = z > at[2];
        if (!up && s.role === 'ceiling') continue;   // nothing stands on a ceiling
        if (inTri(foot, a, b, c)) take(up ? 'hanger' : 'floor', foot, [0, 0, up ? 1 : -1], Math.abs(z - at[2]));
      }
    }
    if (cuts && s.role !== 'ceiling') return { why: 'inside' };
    if (own && !cuts && (!best || own.gap < best.gap - 0.5)) best = own;
  }
  return best || { why: 'none' };
}

export function planSupports(verts, parts, surfaces, { od, insulation = 0, spacing, end, reach }) {
  const supports = [], missing = [], radius = od / 2 + insulation;
  for (const st of supportStations(verts, parts, { spacing, end })) {
    const fix = fixingAt(st.at, st.d, surfaces, { radius, reach });
    if (fix.why) missing.push({ s: Math.round(st.s), why: fix.why });
    else supports.push({ ...st, ...fix });
  }
  return { supports, missing };
}

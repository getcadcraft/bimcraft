/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only, no user words */
/**
 * tree-mesh.js — a light tree from numbers (MW.368 lane 1). No DOM, no dependency.
 *   treeSpec({height, crown, shape, trunkClear, trunkDia, leaf}) → a checked spec (metres), numbers clamped
 *   treeMesh(spec, seed) → {pos: Float32Array, idx: Uint32Array, trunkTris, crownTris}   local frame: z up, base at 0
 *   treeKey(spec, seed) → string: trees with the same key share one mesh (instancing)
 *   treePlan(spec) → {r, ring: [[x,y]…]}  the plan symbol at the crown width
 *   treeOutline(spec) → [[x,z]…]  closed outline for section and elevation
 * Crown shapes: round, oval, cone, column, umbrella, weeping. In leaf the crown is a faceted solid of revolution (8 sides);
 * bare it is a few branch strokes (thin prisms). The crown is at most CROWN_MAX triangles, the whole tree at most TREE_MAX.
 */
export const SHAPES = ['round', 'oval', 'cone', 'column', 'umbrella', 'weeping'];
export const CROWN_MAX = 150, TREE_MAX = 170;
const SEG = 8;
const clamp = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
export function treeSpec(o = {}) {
  const height = clamp(o.height, 0.5, 60, 8);
  const crown = clamp(o.crown, 0.2, 40, 5);
  const trunkClear = clamp(o.trunkClear, 0, height * 0.9, Math.min(height * 0.3, 2.5));
  const trunkDia = clamp(o.trunkDia, 0.02, 3, Math.max(0.1, Math.min(0.6, height * 0.03)));
  return { height, crown, shape: SHAPES.includes(o.shape) ? o.shape : 'round', trunkClear, trunkDia, leaf: o.leaf !== false };
}
/** Crown profile as [radius fraction, height fraction] from the bottom of the crown to its top. */
const PROFILE = {
  round: [[0, 0], [.7, .12], [1, .5], [.7, .88], [0, 1]],
  oval: [[0, 0], [.6, .1], [1, .45], [.8, .8], [0, 1]],
  cone: [[0, 0], [1, 0], [.62, .4], [.3, .72], [0, 1]],
  column: [[0, 0], [.7, .04], [1, .3], [1, .75], [0, 1]],
  umbrella: [[0, 0], [.35, .05], [1, .55], [.85, 1], [0, 1]],
  weeping: [[0, 0], [.55, .02], [1, .35], [.95, .75], [.5, 1], [0, 1]],
};
const rng = (s) => { let a = (s >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function crownRings(spec) {
  const p = PROFILE[spec.shape], top = spec.height, bot = Math.min(top - spec.height * 0.1, Math.max(spec.trunkClear, spec.shape === 'weeping' ? spec.height * 0.15 : spec.trunkClear));
  const h = top - bot, R = spec.crown / 2;
  return p.map(([r, z]) => [r * R, bot + z * h]);
}
function revolve(rings, pos, idx, rot = 0) {
  const rows = [];
  for (const [r, z] of rings) {
    const row = [];
    if (r <= 1e-9) { pos.push(0, 0, z); row.push(pos.length / 3 - 1); }
    else for (let i = 0; i < SEG; i++) { const a = rot + (i / SEG) * Math.PI * 2; pos.push(r * Math.cos(a), r * Math.sin(a), z); row.push(pos.length / 3 - 1); }
    rows.push(row);
  }
  for (let k = 0; k + 1 < rows.length; k++) {
    const A = rows[k], B = rows[k + 1];
    for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG;
      if (A.length === 1 && B.length === 1) continue;
      if (A.length === 1) idx.push(A[0], B[j], B[i]);
      else if (B.length === 1) idx.push(A[i], A[j], B[0]);
      else idx.push(A[i], A[j], B[j], A[i], B[j], B[i]);
    }
  }
  // flat cap where a ring of radius > 0 is the bottom or top of the solid
  for (const [ri, up] of [[0, false], [rows.length - 1, true]]) {
    const row = rows[ri]; if (row.length === 1) continue;
    pos.push(0, 0, rings[ri][1]); const c = pos.length / 3 - 1;
    for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; idx.push(c, up ? row[i] : row[j], up ? row[j] : row[i]); }
  }
}
function prism(x0, y0, z0, x1, y1, z1, w, pos, idx) {   // a 4-sided stroke, 8 triangles with caps? (sides only + 2 caps = 12 tris)
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz) || 1;
  let ux = dx / L, uy = dy / L, uz = dz / L;
  let vx = -uy, vy = ux, vz = 0; let vl = Math.hypot(vx, vy); if (vl < 1e-6) { vx = 1; vy = 0; vl = 1; } vx /= vl; vy /= vl;
  const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
  const h = w / 2, base = pos.length / 3;
  for (const [px, py, pz] of [[x0, y0, z0], [x1, y1, z1]]) for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]])
    pos.push(px + h * (a * vx + b * wx), py + h * (a * vy + b * wy), pz + h * (a * vz + b * wz));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(base + i, base + j, base + 4 + j, base + i, base + 4 + j, base + 4 + i); }
  idx.push(base, base + 2, base + 1, base, base + 3, base + 2, base + 4, base + 5, base + 6, base + 4, base + 6, base + 7);
}
export function treeMesh(specIn, seed = 1) {
  const spec = treeSpec(specIn), pos = [], idx = [];
  // trunk: a 6-sided tapering prism up to the crown base (or the full height when bare)
  const tr = spec.trunkDia / 2, tz = spec.leaf ? Math.max(spec.trunkClear, spec.height * 0.5) : spec.height * 0.8;
  const start = pos.length / 3;
  for (const [r, z] of [[tr, 0], [tr * 0.6, tz]]) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pos.push(r * Math.cos(a), r * Math.sin(a), z); }
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; idx.push(start + i, start + j, start + 6 + j, start + i, start + 6 + j, start + 6 + i); }
  const trunkTris = idx.length / 3;
  if (spec.leaf) revolve(crownRings(spec), pos, idx, 0);
  else {
    const rnd = rng((seed | 0) + 17), rings = crownRings(spec), n = 12, bw = Math.max(0.03, spec.trunkDia * 0.35);
    const R = spec.crown / 2, z0 = tz * 0.9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.4, k = rings[Math.min(rings.length - 2, 1 + Math.floor(rnd() * (rings.length - 2)))];
      const rr = Math.max(0.2 * R, k[0] * (0.8 + rnd() * 0.2));
      prism(0, 0, z0, rr * Math.cos(a), rr * Math.sin(a), Math.max(z0 + 0.2, k[1]), bw, pos, idx);
    }
  }
  const total = idx.length / 3;
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), trunkTris, crownTris: total - trunkTris };
}
export const treeKey = (specIn, seed = 1) => { const s = treeSpec(specIn); return [s.shape, s.leaf ? 'L' : 'B', s.height, s.crown, s.trunkClear, s.trunkDia, s.leaf ? 0 : seed | 0].join('|'); };
export function treePlan(specIn, n = 24) {
  const s = treeSpec(specIn), r = s.crown / 2;
  return { r, ring: Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]) };
}
export function treeOutline(specIn) {
  const s = treeSpec(specIn), t = s.trunkDia / 2, rings = crownRings(s), right = rings.map(([r, z]) => [r, z]);
  const left = rings.slice().reverse().map(([r, z]) => [-r, z]);
  const crown = [...right, ...left].filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
  return { trunk: [[-t, 0], [t, 0], [t * 0.6, rings[0][1]], [-t * 0.6, rings[0][1]]], crown: s.leaf ? crown : [] };
}

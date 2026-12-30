/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/parallel-run.js — FX.1357: runs beside runs. DOM-free (node tools/bimcraft-test/route-alternatives-test.mjs).
 *
 *   parallelRun(points, { spacing, side = 1, dz = 0 }) → points    a copy of a run moved sideways in plan by `spacing` mm (side 1 = left of the
 *       direction of travel, -1 = right), corners mitered so the legs stay parallel and square; vertical legs keep their plan place; `dz` lifts or drops all
 *   spacingFor(od, { insulation, gap }) → mm   the centre-to-centre distance two parallel pipes need: half of each outside diameter, both insulations, a gap
 *       (default gap 50 mm for a service person's hand; a typed value overrides)
 *   followRun(ref, { spacing, side, from, to }) → points | null   a run that follows a reference polyline (another pipe's centre line) at `spacing`, between
 *       the points of the reference nearest `from` and `to`, with the run squared into `from` and `to` by one corner each
 *   boxFace(box, { toward, spacing, z }) → [[x, y, z], [x, y, z]] | null   the line along the face of a wall or beam box that looks toward a point, `spacing`
 *       away from it, at height z (the reference for "follow a wall / a beam")
 *   followBox(box, { toward, spacing, from, to, z }) → points | null
 */
const unit2 = (a) => { const l = Math.hypot(a[0], a[1]); return l > 1e-9 ? [a[0] / l, a[1] / l] : null; };

export const spacingFor = (od, { insulation = 0, gap = 50, od2 = null, insulation2 = null } = {}) =>
  Math.round(od / 2 + insulation + (od2 ?? od) / 2 + (insulation2 ?? insulation) + gap);

export function parallelRun(points, { spacing = 300, side = 1, dz = 0 } = {}) {
  // the plan polyline without the vertical legs (same x, y)
  const plan = [], map = [];
  for (const p of points) {
    const last = plan[plan.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) plan.push([p[0], p[1]]);
    map.push(plan.length - 1);
  }
  const n = plan.length, s = (side < 0 ? -1 : 1) * Math.abs(spacing), off = [];
  if (n === 1) return points.map((p) => [p[0], p[1], p[2] + dz]);
  const dirs = [];
  for (let i = 1; i < n; i++) dirs.push(unit2([plan[i][0] - plan[i - 1][0], plan[i][1] - plan[i - 1][1]]));
  const nrm = (d) => [-d[1] * s, d[0] * s];                      // left normal of the direction, times the signed spacing
  for (let i = 0; i < n; i++) {
    if (i === 0) { const v = nrm(dirs[0]); off.push([plan[0][0] + v[0], plan[0][1] + v[1]]); continue; }
    if (i === n - 1) { const v = nrm(dirs[n - 2]); off.push([plan[i][0] + v[0], plan[i][1] + v[1]]); continue; }
    const a = dirs[i - 1], b = dirs[i], na = nrm(a), nb = nrm(b);
    const cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1];
    if (Math.abs(cross) < 1e-9) { off.push([plan[i][0] + na[0], plan[i][1] + na[1]]); continue; }
    // intersection of the two offset lines (miter)
    const p1 = [plan[i][0] + na[0], plan[i][1] + na[1]], p2 = [plan[i][0] + nb[0], plan[i][1] + nb[1]];
    const t = ((p2[0] - p1[0]) * b[1] - (p2[1] - p1[1]) * b[0]) / cross;
    const q = [p1[0] + a[0] * t, p1[1] + a[1] * t];
    off.push(q);   // runs are square (90 degrees) in this tool; a sharper turn is not offered a miter beyond 1/sin of it
  }
  const r = (x) => Math.round(x * 100) / 100;
  return points.map((p, k) => [r(off[map[k]][0]), r(off[map[k]][1]), r(p[2] + dz)]);
}

const segNearest = (p, a, b) => {
  const v = [b[0] - a[0], b[1] - a[1]], w = [p[0] - a[0], p[1] - a[1]], L2 = v[0] * v[0] + v[1] * v[1];
  const t = L2 ? Math.max(0, Math.min(1, (w[0] * v[0] + w[1] * v[1]) / L2)) : 0;
  return { t, q: [a[0] + v[0] * t, a[1] + v[1] * t] };
};
function alongIndex(ref, p) {
  let best = null;
  for (let i = 1; i < ref.length; i++) {
    const { t, q } = segNearest(p, ref[i - 1], ref[i]), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!best || d < best.d) best = { d, i, t, q };
  }
  return best;
}
export function followRun(ref, { spacing = 300, side = 1, from, to } = {}) {
  if (!Array.isArray(ref) || ref.length < 2 || !from || !to) return null;
  const par = parallelRun(ref, { spacing, side });
  const a = alongIndex(ref, from), b = alongIndex(ref, to);
  if (!a || !b) return null;
  const pt = (k, i) => {   // the point on the parallel at the same parameter as the nearest on the reference
    const u = par[i - 1], v = par[i], w = ref[i - 1];
    return [u[0] + (v[0] - u[0]) * k.t, u[1] + (v[1] - u[1]) * k.t, w[2] + (ref[i][2] - w[2]) * k.t];
  };
  const pa = pt(a, a.i), pb = pt(b, b.i);
  const fw = a.i < b.i || (a.i === b.i && a.t <= b.t);
  const mid = [];
  if (fw) { for (let i = a.i; i < b.i; i++) mid.push(par[i]); } else { for (let i = a.i - 1; i >= b.i; i--) mid.push(par[i]); }
  const out = [[from[0], from[1], from[2] ?? pa[2]], pa, ...mid, pb, [to[0], to[1], to[2] ?? pb[2]]];
  // square the joins: from -> pa and pb -> to are made orthogonal with one corner each when they are not already
  const sq = [out[0]];
  const push = (p) => { const l = sq[sq.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-6) sq.push(p); };
  const join = (p, q) => { if (Math.abs(p[0] - q[0]) > 1e-6 && Math.abs(p[1] - q[1]) > 1e-6) push([q[0], p[1], p[2]]); push(q); };
  for (let i = 1; i < out.length; i++) join(sq[sq.length - 1], out[i]);
  // collinear points go
  return sq.filter((p, i) => {
    if (i === 0 || i === sq.length - 1) return true;
    const a2 = sq[i - 1], b2 = sq[i + 1];
    const c = [(p[1] - a2[1]) * (b2[2] - a2[2]) - (p[2] - a2[2]) * (b2[1] - a2[1]), (p[2] - a2[2]) * (b2[0] - a2[0]) - (p[0] - a2[0]) * (b2[2] - a2[2]), (p[0] - a2[0]) * (b2[1] - a2[1]) - (p[1] - a2[1]) * (b2[0] - a2[0])];
    return Math.hypot(...c) > 1e-6;
  });
}

/** A run beside a wall or beam line a → b (plan mm): `gap` mm clear of its face, so the centres are half the width + half the outside size + gap apart.
 *  side 1 = left of a → b, -1 = right; z = the run's height. */
export function followLine(a, b, { width = 0, od = 60, gap = 50, side = 1, z = 0 } = {}) {
  if (!a || !b || Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) return null;
  return parallelRun([[a[0], a[1], z], [b[0], b[1], z]], { spacing: width / 2 + od / 2 + gap, side });
}

export function boxFace(box, { toward, spacing = 300, z = 0 } = {}) {
  if (!box || !toward) return null;
  const cx = (box.min[0] + box.max[0]) / 2, cy = (box.min[1] + box.max[1]) / 2;
  const dx = toward[0] - cx, dy = toward[1] - cy;
  const hx = (box.max[0] - box.min[0]) / 2, hy = (box.max[1] - box.min[1]) / 2;
  // which face looks toward the point: compare the normalized offsets
  if (Math.abs(dx) / (hx || 1) >= Math.abs(dy) / (hy || 1)) {
    const x = dx >= 0 ? box.max[0] + spacing : box.min[0] - spacing;
    return [[x, box.min[1], z], [x, box.max[1], z]];
  }
  const y = dy >= 0 ? box.max[1] + spacing : box.min[1] - spacing;
  return [[box.min[0], y, z], [box.max[0], y, z]];
}
/** A run along a wall or beam: the face line (already `spacing` out), entered at `from` and left at `to` with a corner each. */
export function followBox(box, { toward, spacing = 300, from, to, z } = {}) {
  const zz = z ?? from?.[2] ?? 0;
  const face = boxFace(box, { toward: toward || from, spacing, z: zz });
  if (!face || !from || !to) return null;
  const horizontalX = face[0][1] !== face[1][1];   // the face line runs along y when x is constant
  const proj = (p) => (horizontalX ? [face[0][0], Math.min(Math.max(p[1], face[0][1]), face[1][1]), zz] : [Math.min(Math.max(p[0], face[0][0]), face[1][0]), face[0][1], zz]);
  const a = proj(from), b = proj(to);
  const pts = [from.slice(0, 3), [horizontalX ? a[0] : from[0], horizontalX ? from[1] : a[1], zz], a, b, [horizontalX ? b[0] : to[0], horizontalX ? to[1] : b[1], zz], to.slice(0, 3)];
  const out = [];
  for (const p of pts) { const l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-6) out.push(p); }
  return out;
}

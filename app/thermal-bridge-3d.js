/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thermal-bridge-3d.js — steady heat conduction through a three-dimensional block made of boxes, for point thermal bridges and the
 * corners where three elements meet (FX.854). DOM-free: node tests/bin/test-bimcraft-psi3d.mjs (test case 4 of ISO 10211).
 *
 *   solveBlock({ solids, spaces, rsi = 0.13, rse = 0.04, tol = 0.002, maxNodes = 400000, lines }) → {
 *       l3d        the thermal coupling coefficient of the block, W/K: heat flow per kelvin
 *       flowIn, flowOut   the same flow taken at the inside and at the outside surfaces
 *       fRsi, at   the temperature factor of the coldest point of the inside surfaces and that point [x, y, z]
 *       theta(x, y, z)    the temperature factor 0 (outside air) … 1 (inside air) at a point; null outside the solids
 *       xs, ys, zs, nodes, converged, change   the last grid, whether the result settled, and the last relative change of l3d }
 *     solids = [{ x0, y0, z0, x1, y1, z1, k }] in mm, k in W/(m·K); a later one paints over an earlier one
 *     spaces = [{ x0, y0, z0, x1, y1, z1, side: 'in' | 'out' }] the air; solids paint over them. A solid's face against air passes
 *       heat through the surface resistance; a face against nothing (and the edge of the block) passes none (a cut plane)
 *     rsi = m²K/W, or { side, up, down } by the direction of the heat flow (y points up)
 *     lines = { xs, ys, zs } solve exactly on this grid, without refining it (to take a section on a block's own grid lines)
 *
 * The method is thermal-bridge.js's: finite volumes around the nodes of a rectangular grid, conjugate gradients with an
 * incomplete-Cholesky preconditioner, and the whole grid halved until l3d settles (or the next one would pass maxNodes).
 */
import { gridLines, halve, lineAt, cellAt } from './thermal-bridge.js';

function assemble(xs, ys, zs, { solids, spaces, rsi, rse }) {
  const nx = xs.length, ny = ys.length, nz = zs.length, cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cells = new Float64Array(cx * cy * cz), air = new Uint8Array(cx * cy * cz);   // air: 1 inside, 2 outside
  const paint = (r, fn) => {
    const i0 = lineAt(xs, r.x0), i1 = lineAt(xs, r.x1), j0 = lineAt(ys, r.y0), j1 = lineAt(ys, r.y1), k0 = lineAt(zs, r.z0), k1 = lineAt(zs, r.z1);
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) fn((k * cy + j) * cx + i);
  };
  for (const r of spaces) paint(r, (c) => { air[c] = r.side === 'in' ? 1 : 2; });
  for (const r of solids) paint(r, (c) => { cells[c] = r.k; air[c] = 0; });
  const nxy = nx * ny, n = nxy * nz;
  const E = new Float64Array(n), N = new Float64Array(n), T = new Float64Array(n), gIn = new Float64Array(n), gOut = new Float64Array(n);
  const Rsi = typeof rsi === 'number' ? { side: rsi, up: rsi, down: rsi } : rsi;
  const surface = (c, a, b, d, e, area, dir) => {   // the face of a solid cell against the air cell c: a quarter to each of its nodes
    if (!air[c]) return;
    const g = area / 4 / Math.max(1e-9, air[c] === 1 ? Rsi[dir] : rse), to = air[c] === 1 ? gIn : gOut;
    to[a] += g; to[b] += g; to[d] += g; to[e] += g;
  };
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const c = (k * cy + j) * cx + i, lambda = cells[c];
    if (!lambda) continue;
    const dx = (xs[i + 1] - xs[i]) / 1000, dy = (ys[j + 1] - ys[j]) / 1000, dz = (zs[k + 1] - zs[k]) / 1000;
    const p = k * nxy + j * nx + i, px = p + 1, py = p + nx, pz = p + nxy, pxy = py + 1, pxz = pz + 1, pyz = pz + nx, all = pz + nx + 1;
    const gx = lambda * dy * dz / 4 / dx, gy = lambda * dx * dz / 4 / dy, gz = lambda * dx * dy / 4 / dz;
    E[p] += gx; E[py] += gx; E[pz] += gx; E[pyz] += gx;
    N[p] += gy; N[px] += gy; N[pz] += gy; N[pxz] += gy;
    T[p] += gz; T[px] += gz; T[py] += gz; T[pxy] += gz;
    if (i > 0) surface(c - 1, p, py, pz, pyz, dy * dz, 'side');
    if (i < cx - 1) surface(c + 1, px, pxy, pxz, all, dy * dz, 'side');
    if (j > 0) surface(c - cx, p, px, pz, pxz, dx * dz, 'up');   // air below the solid: inside air there heats it upward
    if (j < cy - 1) surface(c + cx, py, pxy, pyz, all, dx * dz, 'down');
    if (k > 0) surface(c - cx * cy, p, px, py, pxy, dx * dy, 'side');
    if (k < cz - 1) surface(c + cx * cy, pz, pxz, pyz, all, dx * dy, 'side');
  }
  return { nx, nxy, n, cells, E, N, T, gIn, gOut };
}

/** A x = b for the node factors (inside air 1, outside air 0), by preconditioned conjugate gradients from the guess x. */
function solve(M, x) {
  const { nx, nxy, n, E, N, T, gIn, gOut } = M;
  const diag = new Float64Array(n), b = new Float64Array(n);
  for (let p = 0; p < n; p++) {
    diag[p] = gIn[p] + gOut[p] + E[p] + N[p] + T[p] + (p ? E[p - 1] : 0) + (p >= nx ? N[p - nx] : 0) + (p >= nxy ? T[p - nxy] : 0);
    b[p] = gIn[p];
    if (!diag[p]) { diag[p] = 1; x[p] = 0; }
  }
  const d = new Float64Array(n);   // the incomplete factor's diagonal
  for (let p = 0; p < n; p++) d[p] = diag[p] - (p && E[p - 1] ? E[p - 1] ** 2 / d[p - 1] : 0) - (p >= nx && N[p - nx] ? N[p - nx] ** 2 / d[p - nx] : 0) - (p >= nxy && T[p - nxy] ? T[p - nxy] ** 2 / d[p - nxy] : 0);
  const times = (v, out) => {
    for (let p = 0; p < n; p++) out[p] = diag[p] * v[p];
    for (let p = 0; p < n; p++) {
      let q;
      if (E[p]) { q = p + 1; out[p] -= E[p] * v[q]; out[q] -= E[p] * v[p]; }
      if (N[p]) { q = p + nx; out[p] -= N[p] * v[q]; out[q] -= N[p] * v[p]; }
      if (T[p]) { q = p + nxy; out[p] -= T[p] * v[q]; out[q] -= T[p] * v[p]; }
    }
  };
  const precondition = (r, z) => {
    for (let p = 0; p < n; p++) z[p] = (r[p] + (p ? E[p - 1] * z[p - 1] : 0) + (p >= nx ? N[p - nx] * z[p - nx] : 0) + (p >= nxy ? T[p - nxy] * z[p - nxy] : 0)) / d[p];
    for (let p = n - 1; p >= 0; p--) z[p] += ((E[p] ? E[p] * z[p + 1] : 0) + (N[p] ? N[p] * z[p + nx] : 0) + (T[p] ? T[p] * z[p + nxy] : 0)) / d[p];
  };
  const r = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n), q = new Float64Array(n);
  times(x, q);
  for (let p = 0; p < n; p++) r[p] = b[p] - q[p];
  precondition(r, z); s.set(z);
  let rz = 0;
  for (let p = 0; p < n; p++) rz += r[p] * z[p];
  for (let it = 0; it < 20000; it++) {
    let worst = 0;
    for (let p = 0; p < n; p++) worst = Math.max(worst, Math.abs(r[p]) / diag[p]);
    if (worst <= 1e-9) break;
    times(s, q);
    let sq = 0;
    for (let p = 0; p < n; p++) sq += s[p] * q[p];
    const a = rz / sq;
    for (let p = 0; p < n; p++) { x[p] += a * s[p]; r[p] -= a * q[p]; }
    precondition(r, z);
    let next = 0;
    for (let p = 0; p < n; p++) next += r[p] * z[p];
    for (let p = 0; p < n; p++) s[p] = z[p] + (next / rz) * s[p];
    rz = next;
  }
  return x;
}

function results(xs, ys, zs, M, v) {
  let flowIn = 0, flowOut = 0, fRsi = Infinity, at = null;
  for (let p = 0; p < M.n; p++) {
    flowOut += M.gOut[p] * v[p];
    if (!M.gIn[p]) continue;
    flowIn += M.gIn[p] * (1 - v[p]);
    if (v[p] < fRsi) { fRsi = v[p]; at = [xs[p % M.nx], ys[((p % M.nxy) / M.nx) | 0], zs[(p / M.nxy) | 0]]; }
  }
  return { l3d: (flowIn + flowOut) / 2, flowIn, flowOut, fRsi, at };
}

/** The node factors of a grid halved: the old nodes keep their value, the new ones start from their neighbours' mean. */
function refine(v, nx, ny, nz) {
  const mx = 2 * nx - 1, my = 2 * ny - 1, mz = 2 * nz - 1, out = new Float64Array(mx * my * mz);
  for (let k = 0; k < mz; k++) for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    let sum = 0;
    for (const c of [k >> 1, (k + 1) >> 1]) for (const b of [j >> 1, (j + 1) >> 1]) for (const a of [i >> 1, (i + 1) >> 1]) sum += v[(c * ny + b) * nx + a];
    out[(k * my + j) * mx + i] = sum / 8;
  }
  return out;
}

export function solveBlock({ solids, spaces, rsi = 0.13, rse = 0.04, tol = 0.002, maxNodes = 400000, lines = null }) {
  const all = [...solids, ...spaces];
  if (!solids.length || all.some((r) => !(r.x1 > r.x0 && r.y1 > r.y0 && r.z1 > r.z0)) || solids.some((r) => !(r.k > 0))) throw new Error('thermal-bridge: a box without size or a solid without conductivity');
  const edges = (a, b) => all.flatMap((r) => [r[a], r[b]]);
  let xs = lines ? lines.xs : gridLines(edges('x0', 'x1'), 10, 200, 2), ys = lines ? lines.ys : gridLines(edges('y0', 'y1'), 10, 200, 2), zs = lines ? lines.zs : gridLines(edges('z0', 'z1'), 10, 200, 2);
  const model = { solids, spaces, rsi, rse };
  let M = assemble(xs, ys, zs, model), v = solve(M, new Float64Array(M.n).fill(0.5));
  let R = results(xs, ys, zs, M, v), converged = !!lines, change = lines ? 0 : Infinity;
  if (!(R.flowIn > 0 && R.flowOut > 0)) throw new Error('thermal-bridge: no way from the inside air to the outside air');
  while (!converged && (2 * xs.length - 1) * (2 * ys.length - 1) * (2 * zs.length - 1) <= maxNodes) {
    v = refine(v, xs.length, ys.length, zs.length); xs = halve(xs); ys = halve(ys); zs = halve(zs);
    M = assemble(xs, ys, zs, model); v = solve(M, v);
    const next = results(xs, ys, zs, M, v);
    change = Math.abs(next.l3d - R.l3d) / next.l3d;
    converged = change < tol && Math.abs(next.fRsi - R.fRsi) < 0.005;
    R = next;
  }
  const nx = xs.length, ny = ys.length;
  const part = (a, i, at) => Math.max(0, Math.min(1, (at - a[i]) / (a[i + 1] - a[i])));
  const theta = (x, y, z) => {
    // a point on a face shared with a cell that is not solid takes the solid one
    for (const ox of [0, -2e-6]) for (const oy of [0, -2e-6]) for (const oz of [0, -2e-6]) {
      const i = cellAt(xs, x + ox), j = cellAt(ys, y + oy), k = cellAt(zs, z + oz);
      if (i < 0 || j < 0 || k < 0 || !M.cells[(k * (ny - 1) + j) * (nx - 1) + i]) continue;
      const u = part(xs, i, x), w = part(ys, j, y), t = part(zs, k, z);
      let sum = 0;
      for (let c = 0; c < 2; c++) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) sum += (a ? u : 1 - u) * (b ? w : 1 - w) * (c ? t : 1 - t) * v[((k + c) * ny + j + b) * nx + i + a];
      return sum;
    }
    return null;
  };
  return { ...R, theta, xs, ys, zs, nodes: M.n, converged, change };
}


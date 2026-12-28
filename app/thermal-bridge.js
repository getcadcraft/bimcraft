/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thermal-bridge.js — steady heat conduction through a two-dimensional cross-section made of rectangles, for linear thermal bridges
 * (FX.854). DOM-free: node tests/bin/test-bimcraft-psi.mjs (analytic cases and the two 2D validation cases of ISO 10211).
 *
 *   solveSection({ solids, spaces, rsi = 0.13, rse = 0.04, tol = 0.001, maxNodes = 200000 }) → {
 *       l2d        the thermal coupling coefficient, W/(m·K): heat flow per metre of junction and per kelvin
 *       flowIn, flowOut   the same flow taken at the inside and at the outside surfaces (they agree when solved)
 *       fRsi, at   the temperature factor of the coldest point of the inside surfaces, (θsi − θe) / (θi − θe), and that point [x, y]
 *       theta(x, y)       the temperature at a point of the section as a factor 0 (outside air) … 1 (inside air); null outside the solids
 *       xs, ys, values, cells   the grid (mm), the node factors (row by row) and each cell's conductivity (0 = no solid)
 *       nodes, converged, change   the size of the last grid, whether the result settled, and the last relative change of l2d }
 *     solids = [{ x0, y0, x1, y1, k }] in mm with the conductivity k in W/(m·K); a later one paints over an earlier one
 *     spaces = [{ x0, y0, x1, y1, side: 'in' | 'out' }] the air at each side; solids paint over them. A solid's face against air
 *       passes heat through the surface resistance; a face against nothing (and the edge of the section) passes none (a cut plane)
 *     rsi = m²K/W, or { side, up, down } by the direction of the heat flow (y points up); rse = m²K/W
 *   psiValue(l2d, flanks) → ψ = l2d − Σ u · length, W/(m·K); flanks = [{ u (W/m²K), length (m) }]
 *
 * Method: finite volumes around the nodes of a rectangular grid that follows every rectangle's edges, finer next to them; conjugate
 * gradients with an incomplete-Cholesky preconditioner. Every cell is then halved until l2d changes by less than `tol` and the coldest
 * inside point by less than 0.002 (ISO 10211 asks for 1 % on doubling the subdivisions).
 */
const EPS = 1e-6;

/** The grid lines of one axis: every edge given, each interval filled from both ends with cells that grow from h0 up to hMax. */
export function gridLines(edges, h0 = 5, hMax = 100, growth = 1.5) {
  const e = [...edges].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > EPS);
  const out = [e[0]];
  for (let i = 1; i < e.length; i++) {
    const half = (e[i] - e[i - 1]) / 2, steps = [];
    for (let h = h0, sum = 0; sum < half - EPS; h *= growth) { steps.push(Math.min(h, hMax)); sum += Math.min(h, hMax); }
    const f = half / steps.reduce((s, x) => s + x, 0);
    let x = out[out.length - 1];
    for (const s of steps) out.push(x += s * f);
    for (let k = steps.length - 1; k >= 0; k--) out.push(x += steps[k] * f);
    out[out.length - 1] = e[i];
  }
  return out;
}
export const halve = (a) => a.flatMap((v, i) => (i ? [(a[i - 1] + v) / 2, v] : [v]));
/** The index of the grid line at v (v is always one of the lines). */
export function lineAt(a, v) {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v - EPS) lo = m + 1; else hi = m; }
  return lo;
}
/** The cell that holds v: i with a[i] <= v <= a[i + 1], or -1. */
export function cellAt(a, v) {
  if (v < a[0] - EPS || v > a[a.length - 1] + EPS) return -1;
  let lo = 0, hi = a.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; }
  return lo;
}

/** The conductances of one grid: east / north couplings between nodes and each node's link to the inside and outside air. */
function assemble(xs, ys, { solids, spaces, rsi, rse }) {
  const nx = xs.length, ny = ys.length, cx = nx - 1, cy = ny - 1;
  const cells = new Float64Array(cx * cy), air = new Uint8Array(cx * cy);   // air: 1 inside, 2 outside
  const paint = (r, fn) => {
    const i0 = lineAt(xs, r.x0), i1 = lineAt(xs, r.x1), j0 = lineAt(ys, r.y0), j1 = lineAt(ys, r.y1);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) fn(j * cx + i);
  };
  for (const r of spaces) paint(r, (c) => { air[c] = r.side === 'in' ? 1 : 2; });
  for (const r of solids) paint(r, (c) => { cells[c] = r.k; air[c] = 0; });
  const n = nx * ny, E = new Float64Array(n), N = new Float64Array(n), gIn = new Float64Array(n), gOut = new Float64Array(n);
  const Rsi = typeof rsi === 'number' ? { side: rsi, up: rsi, down: rsi } : rsi;
  const surface = (c, a, b, mm, dir) => {   // the face of a solid cell against the air cell c, between nodes a and b
    if (!air[c]) return;
    const g = (mm / 1000) / 2 / Math.max(1e-9, air[c] === 1 ? Rsi[dir] : rse), to = air[c] === 1 ? gIn : gOut;
    to[a] += g; to[b] += g;
  };
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const c = j * cx + i, k = cells[c];
    if (!k) continue;
    const dx = xs[i + 1] - xs[i], dy = ys[j + 1] - ys[j], p = j * nx + i, q = p + nx;
    E[p] += k * dy / 2 / dx; E[q] += k * dy / 2 / dx;
    N[p] += k * dx / 2 / dy; N[p + 1] += k * dx / 2 / dy;
    if (i > 0) surface(c - 1, p, q, dy, 'side');
    if (i < cx - 1) surface(c + 1, p + 1, q + 1, dy, 'side');
    if (j > 0) surface(c - cx, p, p + 1, dx, 'up');     // air below the solid: inside air there heats it upward
    if (j < cy - 1) surface(c + cx, q, q + 1, dx, 'down');
  }
  return { nx, ny, n, cells, E, N, gIn, gOut };
}

/** A x = b for the node factors (inside air 1, outside air 0), by preconditioned conjugate gradients from the guess x. */
function solve(M, x) {
  const { nx, n, E, N, gIn, gOut } = M;
  const diag = new Float64Array(n), b = new Float64Array(n);
  for (let p = 0; p < n; p++) {
    diag[p] = gIn[p] + gOut[p] + E[p] + N[p] + (p % nx ? E[p - 1] : 0) + (p >= nx ? N[p - nx] : 0);
    b[p] = gIn[p];
    if (!diag[p]) { diag[p] = 1; x[p] = 0; }
  }
  const d = new Float64Array(n);   // the incomplete factor's diagonal
  for (let p = 0; p < n; p++) d[p] = diag[p] - (p % nx && E[p - 1] ? E[p - 1] ** 2 / d[p - 1] : 0) - (p >= nx && N[p - nx] ? N[p - nx] ** 2 / d[p - nx] : 0);
  const times = (v, out) => {
    for (let p = 0; p < n; p++) out[p] = diag[p] * v[p] - (E[p] ? E[p] * v[p + 1] : 0) - (N[p] ? N[p] * v[p + nx] : 0) - (p % nx ? E[p - 1] * v[p - 1] : 0) - (p >= nx ? N[p - nx] * v[p - nx] : 0);
  };
  const precondition = (r, z) => {
    for (let p = 0; p < n; p++) z[p] = (r[p] + (p % nx ? E[p - 1] * z[p - 1] : 0) + (p >= nx ? N[p - nx] * z[p - nx] : 0)) / d[p];
    for (let p = n - 1; p >= 0; p--) z[p] += ((E[p] ? E[p] * z[p + 1] : 0) + (N[p] ? N[p] * z[p + nx] : 0)) / d[p];
  };
  const r = new Float64Array(n), z = new Float64Array(n), s = new Float64Array(n), q = new Float64Array(n);
  times(x, q);
  for (let p = 0; p < n; p++) r[p] = b[p] - q[p];
  precondition(r, z); s.set(z);
  let rz = 0;
  for (let p = 0; p < n; p++) rz += r[p] * z[p];
  for (let it = 0; it < 20000; it++) {
    let worst = 0;   // each node's residual over its own conductance: the units of the factor itself, whatever the materials
    for (let p = 0; p < n; p++) worst = Math.max(worst, Math.abs(r[p]) / diag[p]);
    if (worst <= 1e-10) break;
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

/** The finished grid's flows and coldest inside point. */
function results(xs, ys, M, v) {
  let flowIn = 0, flowOut = 0, fRsi = Infinity, at = null;
  for (let p = 0; p < M.n; p++) {
    flowOut += M.gOut[p] * v[p];
    if (!M.gIn[p]) continue;
    flowIn += M.gIn[p] * (1 - v[p]);
    if (v[p] < fRsi) { fRsi = v[p]; at = [xs[p % M.nx], ys[(p / M.nx) | 0]]; }
  }
  return { l2d: (flowIn + flowOut) / 2, flowIn, flowOut, fRsi, at };
}

/** The node factors of a grid halved: the old nodes keep their value, the new ones start from their neighbours' mean. */
function refine(v, nx, ny) {
  const mx = 2 * nx - 1, my = 2 * ny - 1, out = new Float64Array(mx * my);
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    const a = i >> 1, b = (i + 1) >> 1, c = j >> 1, d = (j + 1) >> 1;
    out[j * mx + i] = (v[c * nx + a] + v[c * nx + b] + v[d * nx + a] + v[d * nx + b]) / 4;
  }
  return out;
}

export function solveSection({ solids, spaces, rsi = 0.13, rse = 0.04, tol = 0.001, maxNodes = 200000 }) {
  const all = [...solids, ...spaces];
  if (!solids.length || all.some((r) => !(r.x1 > r.x0 && r.y1 > r.y0)) || solids.some((r) => !(r.k > 0))) throw new Error('thermal-bridge: a rectangle without size or a solid without conductivity');
  let xs = gridLines(all.flatMap((r) => [r.x0, r.x1])), ys = gridLines(all.flatMap((r) => [r.y0, r.y1]));
  let M = assemble(xs, ys, { solids, spaces, rsi, rse }), v = solve(M, new Float64Array(M.n).fill(0.5));
  let R = results(xs, ys, M, v), converged = false, change = Infinity;
  if (!(R.flowIn > 0 && R.flowOut > 0)) throw new Error('thermal-bridge: no way from the inside air to the outside air');
  while (!converged && (2 * xs.length - 1) * (2 * ys.length - 1) <= maxNodes) {
    v = refine(v, xs.length, ys.length); xs = halve(xs); ys = halve(ys);
    M = assemble(xs, ys, { solids, spaces, rsi, rse }); v = solve(M, v);
    const next = results(xs, ys, M, v);
    change = Math.abs(next.l2d - R.l2d) / next.l2d;
    converged = change < tol && Math.abs(next.fRsi - R.fRsi) < 0.002;
    R = next;
  }
  const nx = xs.length, cx = nx - 1;
  const theta = (x, y) => {
    // a point on a face shared with a cell that is not solid takes the solid one
    for (const [ox, oy] of [[0, 0], [-2 * EPS, 0], [0, -2 * EPS], [-2 * EPS, -2 * EPS], [2 * EPS, 0], [0, 2 * EPS]]) {
      const i = cellAt(xs, x + ox), j = cellAt(ys, y + oy);
      if (i < 0 || j < 0 || !M.cells[j * cx + i]) continue;
      const u = Math.max(0, Math.min(1, (x - xs[i]) / (xs[i + 1] - xs[i]))), w = Math.max(0, Math.min(1, (y - ys[j]) / (ys[j + 1] - ys[j]))), p = j * nx + i;
      return (v[p] * (1 - u) + v[p + 1] * u) * (1 - w) + (v[p + nx] * (1 - u) + v[p + nx + 1] * u) * w;
    }
    return null;
  };
  return { ...R, theta, xs, ys, values: v, cells: M.cells, nodes: M.n, converged, change };
}

export const psiValue = (l2d, flanks) => l2d - flanks.reduce((s, f) => s + f.u * f.length, 0);

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hanger-calc.js — the numbers of a shared hanger (FX.855): what each pipe and duct weighs, how that weight is shared between the supports along a run,
 * the channel as a beam, and the rod, anchor and post checks. DOM-free, no imports (tested in Node against hand-worked figures).
 *
 *   unitMass(run, settings) → { kgm | null, parts: { wall, contents, insulation }, missing: [code], override }
 *   shareRun({ length, supports: [s], w (N/mm), points: [{ s, P }], held, method }) → [N per support] (negative = the run lifts off)
 *   sectionProps({ h, b, c, t }) → gross lipped channel: { A, zc, Iy, Wy, Iz, imin, kgm }
 *   channelBeam({ x0, x1, supports: [a, b] | null (cantilever fixed at x0), loads: [{ x, P }], w, EI }) → { R, M, Mx, V, defl, deflX, fixM, fixV }
 *   rodArea(size) · rodTension(rod, g) · anchorUse(N, V, NRd, VRd) · postBuckling(...)
 *
 * SOURCES (nothing here is a maker's catalog value; capacities of anchors, clamps and channel nuts are typed by the person):
 *   densities: steel 7850 kg/m3 (EN 1991-1-1 table A.4, 77.0 to 78.5 kN/m3); copper 8940 kg/m3 (the density behind ASTM B88's weights); water 1000 kg/m3.
 *   E = 210000 MPa for steel: EN 1993-1-1 3.2.6.  gamma M0 = gamma M1 = 1.00: EN 1993-1-1 6.1(1) recommended values.  gamma G = 1.35: EN 1990 table A1.2(B).
 *   Rod in tension: Ft,Rd = 0.9 fub As / gamma M2, gamma M2 = 1.25 (EN 1993-1-8 table 3.4), times 0.85 for cut threads not to EN 1090 (3.6.1(3)).
 *   fub by property class: EN 1993-1-8 table 3.1. Coarse pitches: ISO 261; tensile stress area As: the formula of ISO 898-1.
 *   Anchor tension with shear: (N/NRd)^1.5 + (V/VRd)^1.5 <= 1 (EN 1992-4 table 7.3, failure modes other than steel; the stricter exponent).
 *   Post in compression: EN 1993-1-1 6.3.1, imperfection factors of table 6.1.
 */
export const G = 9.80665;
export const RHO = { steel: 7850, copper: 8940, acr: 8940, water: 1000 };
export const E_STEEL = 210000;
/** Pipe systems that run full of water (drains are taken full too: the heavier case). The others (gas, vent, refrigerant) start empty. */
export const WET = ['cw', 'hw', 'hwr', 'chw', 'hhw', 'cdw', 'fire', 'san', 'storm', 'cond'];
export const ROD_PITCH = { M6: 1, M8: 1.25, M10: 1.5, M12: 1.75, M16: 2, M20: 2.5, M24: 3 };
export const ROD_FUB = { '4.6': 400, '4.8': 400, '5.6': 500, '5.8': 500, '6.8': 600, '8.8': 800 };
export const BUCKLING = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
/** A typed value: a positive number, else null (blank, zero and text are "not given"). */
export const given = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(v); return fin(n) && n > 0 ? n : null; };

/** Wall section area (mm2) of the insulation of thickness ti around a section. */
function insulationArea(sec, ti) {
  if (!(ti > 0)) return 0;
  if (sec.round) return Math.PI * ((sec.w / 2 + ti) ** 2 - (sec.w / 2) ** 2);
  if (sec.shape === 'oval') return Math.PI * ti * (sec.h + ti) + 2 * Math.max(0, sec.w - sec.h) * ti;
  return (sec.w + 2 * ti) * (sec.h + 2 * ti) - sec.w * sec.h;
}
export const ductPerimeter = (shape, w, h) => (shape === 'round' ? Math.PI * w : shape === 'oval' ? Math.PI * Math.min(w, h) + 2 * Math.abs(w - h) : 2 * (w + h));

/**
 * What one meter of a run weighs, kg/m. run = { guid, kind 'pipe'|'duct', system, mat, od, wall, shape, w, h, insulation (thickness mm), flex, carrier }.
 * Anything that cannot be worked out without a figure nobody typed gives kgm null and says which in `missing`.
 */
export function unitMass(run, s = {}) {
  const own = given(s.kgm?.[run.guid]);
  if (own !== null) return { kgm: own, parts: { wall: own, contents: 0, insulation: 0 }, missing: [], override: true };
  const missing = [], parts = { wall: 0, contents: 0, insulation: 0 }, ti = Math.max(0, Number(run.insulation) || 0);
  let sec;
  if (run.kind === 'pipe') {
    sec = { round: true, w: run.od, h: run.od };
    const rho = run.mat === 'pvc' ? given(s.rhoPvc) : run.mat === 'pex' ? given(s.rhoPex) : RHO[run.mat] ?? null;
    if (!(run.wall > 0) || !(run.od > 0)) missing.push('size');
    else {
      const d = run.od - 2 * run.wall;
      if (rho === null) missing.push(run.mat === 'pvc' ? 'rhoPvc' : run.mat === 'pex' ? 'rhoPex' : 'material');
      else parts.wall = Math.PI / 4 * (run.od ** 2 - d ** 2) * rho * 1e-6;
      const typed = s.contents === '' || s.contents === undefined || s.contents === null ? null : Math.max(0, Number(s.contents) || 0);
      const rc = typed ?? (WET.includes(run.system) ? RHO.water : 0);
      parts.contents = Math.PI / 4 * d * d * rc * 1e-6;
    }
  } else {
    sec = { round: run.shape === 'round', shape: run.shape, w: run.w, h: run.shape === 'round' ? run.w : run.h };
    const t = given(s.sheetT), rho = given(s.sheetRho) ?? RHO.steel;
    if (run.carrier) missing.push('carrier');
    else if (run.flex) missing.push('flex');
    else if (t === null) missing.push('sheetT');
    else parts.wall = ductPerimeter(run.shape, run.w, sec.h) * t * rho * 1e-6 * (1 + Math.max(0, Number(s.sheetExtra) || 0) / 100);
  }
  if (ti > 0) {
    const ri = given(s.insRho);
    if (ri === null) missing.push('insRho'); else parts.insulation = insulationArea(sec, ti) * ri * 1e-6;
  }
  return { kgm: missing.length ? null : parts.wall + parts.contents + parts.insulation, parts, missing, override: false };
}

// ---------------------------------------------------------------------------------------------- sharing a run's weight between its supports
/** Dense Gaussian elimination with partial pivoting; K and F are changed. */
function solve(K, F) {
  const n = F.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(K[r][c]) > Math.abs(K[p][c])) p = r;
    if (Math.abs(K[p][c]) < 1e-12) return null;
    [K[c], K[p]] = [K[p], K[c]]; [F[c], F[p]] = [F[p], F[c]];
    for (let r = c + 1; r < n; r++) { const f = K[r][c] / K[c][c]; if (!f) continue; for (let q = c; q < n; q++) K[r][q] -= f * K[c][q]; F[r] -= f * F[c]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = F[r]; for (let q = r + 1; q < n; q++) s -= K[r][q] * x[q]; x[r] = s / K[r][r]; }
  return x;
}

/** Half the run to each neighbor. A free end gives its whole length to the end support; a held end takes its half. */
function tributary(L, sup, w, points, held) {
  const R = sup.map(() => 0), n = sup.length;
  for (let i = 0; i < n; i++) {
    const a = i ? (sup[i - 1] + sup[i]) / 2 : held ? sup[0] / 2 : 0;
    const b = i < n - 1 ? (sup[i] + sup[i + 1]) / 2 : held ? (sup[n - 1] + L) / 2 : L;
    R[i] = w * (b - a);
  }
  for (const p of points) {
    if (p.s <= sup[0]) R[0] += held && sup[0] > 0 ? p.P * (p.s / sup[0]) : p.P;
    else if (p.s >= sup[n - 1]) R[n - 1] += held && L > sup[n - 1] ? p.P * ((L - p.s) / (L - sup[n - 1])) : p.P;
    else { let i = 1; while (sup[i] < p.s) i++; const f = (p.s - sup[i - 1]) / (sup[i] - sup[i - 1]); R[i - 1] += p.P * (1 - f); R[i] += p.P * f; }
  }
  return R;
}

/** The run as one straight continuous beam on rigid supports (its developed length): Euler-Bernoulli stiffness method, EI = 1 (it cancels). */
function continuous(L, sup, w, points, held) {
  const xs = [0, L, ...sup, ...points.map((p) => p.s)].sort((a, b) => a - b), node = [];
  for (const x of xs) if (!node.length || x - node[node.length - 1] > 1) node.push(x);
  const at = (x) => node.reduce((k, v, i) => (Math.abs(v - x) < Math.abs(node[k] - x) ? i : k), 0);
  const n = node.length * 2, K = Array.from({ length: n }, () => new Array(n).fill(0)), F = new Array(n).fill(0);
  for (let e = 0; e + 1 < node.length; e++) {
    const l = (node[e + 1] - node[e]) / 1000, q = w * 1000;   // meters and N/m keep the matrix well scaled
    const k = [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]];
    const dof = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3], f = [-q * l / 2, -q * l * l / 12, -q * l / 2, q * l * l / 12];
    for (let i = 0; i < 4; i++) { F[dof[i]] += f[i]; for (let j = 0; j < 4; j++) K[dof[i]][dof[j]] += k[i][j] / l ** 3; }
  }
  for (const p of points) F[2 * at(p.s)] -= p.P;
  const fixed = new Set(sup.map((s) => 2 * at(s)));
  if (held) { fixed.add(0); fixed.add(n - 2); }
  const free = []; for (let i = 0; i < n; i++) if (!fixed.has(i)) free.push(i);
  const u = new Array(n).fill(0);
  const x = solve(free.map((i) => free.map((j) => K[i][j])), free.map((i) => F[i]));
  if (!x) return null;
  free.forEach((i, k) => { u[i] = x[k]; });
  return sup.map((s) => { const d = 2 * at(s); let r = -F[d]; for (let j = 0; j < n; j++) r += K[d][j] * u[j]; return r; });
}

/**
 * The weight each support of a run takes, N. `supports` are distances along the run (mm); two within 50 mm are one place (they share it equally).
 * method 'tributary' | 'continuous'. held = the run's ends are carried by what they connect to.
 */
export function shareRun({ length, supports, w = 0, points = [], held = false, method = 'tributary' }) {
  if (!supports.length || !(length > 0)) return supports.map(() => 0);
  const order = supports.map((s, i) => ({ s: Math.min(length, Math.max(0, s)), i })).sort((a, b) => a.s - b.s), places = [];
  for (const o of order) { const last = places[places.length - 1]; if (last && o.s - last.s <= 50) last.of.push(o.i); else places.push({ s: o.s, of: [o.i] }); }
  const at = places.map((p) => p.s), pts = points.filter((p) => p.P > 0 && p.s >= 0 && p.s <= length + 1e-6);
  let R = method === 'continuous' && (at.length > 1 || held) ? continuous(length, at, w, pts, held) : null;
  if (!R) R = tributary(length, at, w, pts, held);
  const out = new Array(supports.length).fill(0);
  places.forEach((p, k) => { for (const i of p.of) out[i] = R[k] / p.of.length; });
  return out;
}

// ---------------------------------------------------------------------------------------------- the channel
/**
 * The gross section of a lipped channel from its own dimensions (mm): back at the bottom, two sides, lips turned in at the top.
 * h overall depth, b overall width, c lip from the outer face, t thickness. No corner radii, no slots, no local buckling.
 */
export function sectionProps({ h, b, c, t }) {
  const lip = Math.max(0, Math.min(c, b / 2) - t);
  // [width (across), height, centroid height, offset across]
  const R = [[b, t, t / 2, 0], [t, h - t, (h + t) / 2, -(b - t) / 2], [t, h - t, (h + t) / 2, (b - t) / 2], ...(lip > 0 ? [[lip, t, h - t / 2, -(b / 2 - t - lip / 2)], [lip, t, h - t / 2, b / 2 - t - lip / 2]] : [])];
  const A = R.reduce((s, r) => s + r[0] * r[1], 0), zc = R.reduce((s, r) => s + r[0] * r[1] * r[2], 0) / A;
  const Iy = R.reduce((s, r) => s + r[0] * r[1] ** 3 / 12 + r[0] * r[1] * (r[2] - zc) ** 2, 0);
  const Iz = R.reduce((s, r) => s + r[1] * r[0] ** 3 / 12 + r[0] * r[1] * r[3] ** 2, 0);
  return { A, zc, Iy, Wy: Iy / Math.max(zc, h - zc), Iz, imin: Math.sqrt(Math.min(Iy, Iz) / A), kgm: A * RHO.steel * 1e-6 };
}
/** The channel's properties in force: the maker's I (cm4), W (cm3) and kg/m when typed, else the gross section from its dimensions. */
export function channelProps(ch) {
  const g = sectionProps(ch), I = given(ch.I), W = given(ch.W), kgm = given(ch.kgm);
  return { ...g, Iy: I !== null ? I * 1e4 : g.Iy, Wy: W !== null ? W * 1e3 : g.Wy, kgm: kgm ?? g.kgm, from: I !== null && W !== null ? 'typed' : I !== null || W !== null ? 'mixed' : 'gross' };
}

/**
 * The channel as a beam from x0 to x1 (mm): on two rods or posts at `supports`, or (supports null) fixed at x0 as a wall cantilever.
 * loads [{ x, P (N, down) }], w own weight N/mm, EI N·mm2. → R (upward reactions at the supports), M (largest bending moment, N·mm) at Mx,
 * V largest shear (N), defl largest deflection (mm) at deflX, fixM / fixV at the wall for a cantilever.
 */
export function channelBeam({ x0, x1, supports = null, loads = [], w = 0, EI = 1 }) {
  const N = 4000, h = (x1 - x0) / N, L = x1 - x0;
  const xs = [...new Set([...Array.from({ length: N + 1 }, (_, i) => x0 + i * h), ...(supports || []), ...loads.map((p) => p.x)])].sort((a, b) => a - b);
  const W = w * L + loads.reduce((s, p) => s + p.P, 0);
  let R = [], fixM = 0, fixV = 0, M, V;
  if (supports) {
    const [a, b] = supports;
    const moment = w * L * ((x0 + x1) / 2 - a) + loads.reduce((s, p) => s + p.P * (p.x - a), 0);
    const Rb = moment / (b - a), Ra = W - Rb;
    R = [Ra, Rb];
    M = (x) => Ra * Math.max(0, x - a) + Rb * Math.max(0, x - b) - w * (x - x0) ** 2 / 2 - loads.reduce((s, p) => s + p.P * Math.max(0, x - p.x), 0);
    V = (x) => (x > a ? Ra : 0) + (x > b ? Rb : 0) - w * (x - x0) - loads.reduce((s, p) => s + (x > p.x ? p.P : 0), 0);
  } else {
    fixV = W; fixM = w * L * L / 2 + loads.reduce((s, p) => s + p.P * (p.x - x0), 0);
    R = [W];
    M = (x) => -(w * (x1 - x) ** 2 / 2 + loads.reduce((s, p) => s + p.P * Math.max(0, p.x - x), 0));
    V = (x) => w * (x1 - x) + loads.reduce((s, p) => s + (p.x >= x ? p.P : 0), 0);
  }
  let Mmax = 0, Mx = x0, Vmax = 0;
  const m = xs.map((x) => M(x));
  for (let i = 0; i < xs.length; i++) {
    if (Math.abs(m[i]) > Math.abs(Mmax)) { Mmax = m[i]; Mx = xs[i]; }
    for (const e of [-1e-6, 1e-6]) { const v = Math.abs(V(Math.min(x1, Math.max(x0, xs[i] + e)))); if (v > Vmax) Vmax = v; }
  }
  const th = [0], v = [0];
  for (let i = 1; i < xs.length; i++) { const d = xs[i] - xs[i - 1]; th.push(th[i - 1] + d * (m[i] + m[i - 1]) / 2 / EI); v.push(v[i - 1] + d * (th[i] + th[i - 1]) / 2); }
  let C0 = 0, C1 = 0;
  if (supports) {
    const at = (x) => v[xs.indexOf(x)];
    const [a, b] = supports;
    C1 = -(at(b) - at(a)) / (b - a); C0 = -at(a) - C1 * a;
  }
  let defl = 0, deflX = x0;
  for (let i = 0; i < xs.length; i++) { const d = v[i] + C0 + C1 * xs[i]; if (Math.abs(d) > Math.abs(defl)) { defl = d; deflX = xs[i]; } }
  return { R, M: Math.abs(Mmax), Mx, V: Vmax, defl: Math.abs(defl), deflX, fixM, fixV };
}

// ---------------------------------------------------------------------------------------------- rods, anchors, posts
/** Tensile stress area of a coarse metric thread, mm2 (ISO 898-1): As = pi/4 ((d2 + d3)/2)^2. */
export function rodArea(size) {
  const d = Number(String(size).replace(/^M/, '')), P = ROD_PITCH[size];
  if (!P) return null;
  const d2 = d - 0.649519 * P, d3 = d - 1.226869 * P;
  return Math.PI / 4 * ((d2 + d3) / 2) ** 2;
}
/** rod = { size 'M10', cls '4.6', cut (bool), As (typed, mm2), fub (typed, MPa) } → { As, fub, FtRd (N), factor } | null */
export function rodTension(rod, gammaM2 = 1.25) {
  const As = given(rod.As) ?? rodArea(rod.size), fub = given(rod.fub) ?? ROD_FUB[rod.cls] ?? null;
  if (!As || !fub) return null;
  const factor = rod.cut === false ? 1 : 0.85;
  return { As, fub, factor, FtRd: 0.9 * fub * As * factor / gammaM2 };
}
/** → utilization of an anchor under N and V (N), against the typed design resistances; null when a needed resistance was not typed. */
export function anchorUse(N, V, NRd, VRd) {
  if ((N > 1e-9 && !NRd) || (V > 1e-9 && !VRd)) return null;
  const bn = N > 1e-9 ? N / NRd : 0, bv = V > 1e-9 ? V / VRd : 0;
  return Math.max(bn, bv, bn > 0 && bv > 0 ? bn ** 1.5 + bv ** 1.5 : 0);
}
/** A post in compression, EN 1993-1-1 6.3.1: → { lambda (relative slenderness), chi, NbRd (N) } */
export function postBuckling({ A, imin, length, K = 2, fy, E = E_STEEL, curve = 'c', gammaM1 = 1 }) {
  const lambda = (K * length / imin) / (Math.PI * Math.sqrt(E / fy)), a = BUCKLING[curve] ?? BUCKLING.c;
  const phi = 0.5 * (1 + a * (lambda - 0.2) + lambda * lambda);
  const chi = lambda <= 0.2 ? 1 : Math.min(1, 1 / (phi + Math.sqrt(Math.max(0, phi * phi - lambda * lambda))));
  return { lambda, chi, NbRd: chi * A * fy / gammaM1 };
}

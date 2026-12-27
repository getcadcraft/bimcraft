/* SPDX-License-Identifier: Apache-2.0 */
/**
 * psi-junction-3d.js — the two point values of thermal bridging (FX.854), from element layers: a fixing through a wall or roof, and
 * the corner where two outside walls meet a flat roof. thermal-bridge-3d.js solves them. DOM-free. A design aid: the shapes are
 * idealized, and an engineer or assessor must check the result.
 *
 *   pointBridge(layers, fixing, { rsi, tol, maxNodes }) → { chi, l3d, u, area, fRsi, converged }
 *       chi (W/K) = the heat flow one fixing adds. layers from the outside; fixing = { d (mm, round), k (W/mK), from, to (mm from the
 *       outer face; outside 0 … thickness it stands proud in the air) }. The round fixing is a square one of the same area.
 *   cornerChi(a, b, roof, { size, tol, maxNodes }) → { chiInternal, chiExternal, l3d, psi: { ab, ar, br } each { internal, external },
 *       fRsi, size, converged }
 *       chi (W/K) = what the corner adds beyond U × area of the three faces and ψ × length of the three edges. size = how far (mm)
 *       each element is modelled from the corner (1 m, or three thicknesses). The edges' ψ are worked out on the block's own grid
 *       lines, so the grid's error leaves chi with them.
 *   The coldest point comes from the second run (inside resistance 0.25), so the first counts as settled on its heat flow alone.
 */
import { solveBlock } from './thermal-bridge-3d.js';
import { bands, wraps, usable, thicknessOf, uOfLayers, RSI, RSE, RSI_SURFACE } from './psi-junction.js';

const AIR = 10;
const bad = (key) => Object.assign(new Error(key), { key });

export function pointBridge(layers, fixing, { rsi = RSI.side, tol = 0.01, maxNodes = 250000 } = {}) {
  if (!usable(layers)) throw bad('env.psi.err.layers');
  const t = thicknessOf(layers), { d, k, from, to } = fixing;
  if (!(d > 0 && d <= 200 && k > 0 && to > from && from >= -200 && to <= t + 200 && from < t && to > 0)) throw bad('env.psi.err.fixing');
  const W = Math.max(500, 3 * t), half = d * Math.sqrt(Math.PI) / 4;   // half the side of the square of the same area
  const box = (x0, x1, size, extra) => ({ x0, x1, y0: 0, y1: size, z0: 0, z1: size, ...extra });
  const solids = [...bands(layers).map((l) => box(l.a, l.b, W, { k: l.k })), box(from, to, half, { k })];
  const spaces = [box(Math.min(0, from) - AIR, 0, W, { side: 'out' }), box(t, Math.max(t, to) + AIR, W, { side: 'in' })];
  const run = solveBlock({ solids, spaces, rsi, rse: RSE, tol, maxNodes });
  const surface = solveBlock({ solids, spaces, rsi: RSI_SURFACE, rse: RSE, tol, maxNodes });
  const u = uOfLayers(layers, rsi), area = (2 * W / 1000) ** 2;   // a quarter is solved: two cut planes through the fixing's axis
  return { chi: 4 * run.l3d - u * area, l3d: 4 * run.l3d, u, area, fRsi: surface.fRsi, converged: run.change < tol && surface.converged };
}

/**
 * The corner block: x goes into the building from wall a's outer face, z from wall b's, y up with the roof's outer face at 0.
 * An element left out (null) makes a slice 1 m deep in its direction: the edge the other two make, per metre.
 * Where elements overlap, the layer nearest the outside stays and the insulation is continuous, as in the 2D junctions.
 */
function cornerModel(a, b, roof, size) {
  const axis = (layers, down) => {
    if (!layers) return [{ lo: 0, hi: 1000 }];
    const t = thicknessOf(layers), seg = (from, to, extra) => (down ? { lo: -to, hi: -from, ...extra } : { lo: from, hi: to, ...extra });
    return [seg(-AIR, 0, { air: true }), ...bands(layers).map((band) => seg(band.a, band.b, { band })), seg(t, t + size, {})];
  };
  const solids = [], spaces = [];
  for (const x of axis(a)) for (const y of axis(roof, true)) for (const z of axis(b)) {
    const box = { x0: x.lo, x1: x.hi, y0: y.lo, y1: y.hi, z0: z.lo, z1: z.hi };
    if (x.air || y.air || z.air) { spaces.push({ ...box, side: 'out' }); continue; }
    const here = [x.band, z.band, y.band].filter(Boolean);   // on a tie a wall wins over the roof, as in the 2D junctions
    if (!here.length) spaces.push({ ...box, side: 'in' });
    else solids.push({ ...box, k: here.reduce((best, p) => (wraps(p, best) < 0 ? p : best)).k });
  }
  return { solids, spaces };
}

export function cornerChi(a, b, roof, { size = null, tol = 0.01, maxNodes = 400000 } = {}) {
  if (!usable(a) || !usable(b) || !usable(roof)) throw bad('env.psi.err.layers');
  const tA = thicknessOf(a), tB = thicknessOf(b), tR = thicknessOf(roof), L = size || Math.max(1000, 3 * Math.max(tA, tB, tR));
  const full = cornerModel(a, b, roof, L);
  const run = solveBlock({ ...full, rsi: RSI, rse: RSE, tol, maxNodes });
  const surface = solveBlock({ ...full, rsi: RSI_SURFACE, rse: RSE, tol, maxNodes });
  const one = [0, 1000];
  const edge = (p, q, r, lines) => solveBlock({ ...cornerModel(p, q, r, L), rsi: RSI, rse: RSE, lines }).l3d;   // W/K for 1 m = W/(m·K)
  const Ua = uOfLayers(a, RSI.side), Ub = uOfLayers(b, RSI.side), Ur = uOfLayers(roof, RSI.up);
  const l = L / 1000, A = tA / 1000, B = tB / 1000, R = tR / 1000;
  const ab = edge(a, b, null, { xs: run.xs, ys: one, zs: run.zs });
  const ar = edge(a, null, roof, { xs: run.xs, ys: run.ys, zs: one });
  const br = edge(null, b, roof, { xs: one, ys: run.ys, zs: run.zs });
  const psi = {
    ab: { internal: ab - (Ua + Ub) * l, external: ab - Ua * (l + B) - Ub * (l + A) },
    ar: { internal: ar - (Ua + Ur) * l, external: ar - Ua * (l + R) - Ur * (l + A) },
    br: { internal: br - (Ub + Ur) * l, external: br - Ub * (l + R) - Ur * (l + B) },
  };
  const chiInternal = run.l3d - (Ua + Ub + Ur) * l * l - (psi.ab.internal + psi.ar.internal + psi.br.internal) * l;
  const chiExternal = run.l3d
    - Ua * (l + B) * (l + R) - Ub * (l + A) * (l + R) - Ur * (l + A) * (l + B)
    - psi.ab.external * (l + R) - psi.ar.external * (l + B) - psi.br.external * (l + A);
  return { chiInternal, chiExternal, l3d: run.l3d, psi, fRsi: surface.fRsi, size: L, converged: run.change < tol && surface.converged };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * psi-junction.js — five junctions of a building's envelope drawn as cross-sections from the layers of the elements that meet, and
 * their psi-value and lowest inside surface temperature (FX.854; thermal-bridge.js solves them). DOM-free. A design aid: the
 * sections are idealised, and an engineer or assessor must check the result.
 *
 *   JUNCTIONS = 'corner' (two outside walls, in plan) · 'floor' (an outside wall and a floor between two heated storeys, in section)
 *       · 'roof' (an outside wall and a flat roof, in section) · 'inner' (an outside wall and an inside wall meeting it, in plan)
 *       · 'parapet' (an outside wall carried up past a flat roof, in section)
 *   layers = [{ name, d (mm), k (W/mK) }]: a wall's from the outside to the inside, a floor's or roof's from the top down
 *   junctionSection(type, a, b, { reach, height }) → { solids, spaces, rsi, flanks: [{ slot, u, internal (m), external (m) }], view, reach }
 *       a = the outside wall, b = the second wall | floor | roof | inside wall; reach = how far (mm) a floor or inside wall goes
 *       into wall a from its inside face (default: through the layers inside the insulation; half of a wall with none). For a parapet
 *       it is the roof's layers under its insulation that go in, and height = how far (mm) the wall stands above the roof (300)
 *   junctionPsi(type, a, b, { reach, height, tol, maxNodes }) → { l2d, psiInternal, psiExternal, fRsi, at, flanks, reach, view, solids,
 *       surface (the solveSection result fRsi and the picture come from), converged }
 *   elementLayers(api, mid, idList, { lambdas }) → [{ id, name, cls, kind ('wall' | 'floor' | 'roof' | …), layers (k null when the
 *       material is not known) }] for the elements that have material layers
 *
 * Surface resistances: ψ uses the ISO 6946 ones (inside 0.13 sideways, 0.10 upward, 0.17 downward; outside 0.04), the same as the
 * app's U-values, so a plain wall gives ψ = 0. The lowest surface temperature uses 0.25 inside (ISO 13788, mould and condensation).
 * The cut planes stand 1 m, or three wall thicknesses, from the junction (ISO 10211). Where two walls, or a wall and a roof, meet,
 * the layers outside the main insulation (the one with the most resistance) wrap the corner and the insulation stays continuous.
 */
import { solveSection, psiValue } from './thermal-bridge.js';
import { LAMBDA, lambdaOf, kindOf } from './energy-bim.js';
import { ids, val, lengthUnitMm } from './ifc-util.js';

export { LAMBDA };
export const JUNCTIONS = Object.freeze(['corner', 'floor', 'roof', 'inner', 'parapet']);
export const RSI = Object.freeze({ side: 0.13, up: 0.10, down: 0.17 });
export const RSE = 0.04, RSI_SURFACE = 0.25;
const AIR = 10;   // mm of air drawn outside the outer face

export const thicknessOf = (layers) => layers.reduce((s, l) => s + l.d, 0);
export const uOfLayers = (layers, rsi = RSI.side) => 1 / (rsi + layers.reduce((s, l) => s + l.d / 1000 / l.k, 0) + RSE);
export const usable = (layers) => Array.isArray(layers) && layers.length > 0 && layers.length <= 30 && layers.every((l) => l.d > 0 && l.k > 0) && thicknessOf(layers) <= 3000;
const mainLayer = (layers) => layers.reduce((best, l, i) => (l.d / l.k > layers[best].d / layers[best].k ? i : best), 0);
/** Each layer with where it starts and ends (mm from the first face) and its place about the main insulation: outside of it, it, inside of it. */
export function bands(layers) {
  const main = mainLayer(layers);
  let at = 0;
  return layers.map((l, i) => ({ k: l.k, a: at, b: (at += l.d), zone: i < main ? 0 : i === main ? 1 : 2, order: i < main ? i : i === main ? 0 : i - main - 1 }));
}
export const wraps = (p, q) => p.zone - q.zone || p.order - q.order;

export function defaultReach(wall) {
  const inner = thicknessOf(wall.slice(mainLayer(wall) + 1));
  return inner > 0 ? inner : thicknessOf(wall) / 2;
}

export function junctionSection(type, a, b, { reach = null, height = null } = {}) {
  if (!JUNCTIONS.includes(type) || !usable(a) || !usable(b)) throw Object.assign(new Error('env.psi.err.layers'), { key: 'env.psi.err.layers' });
  const tA = thicknessOf(a), tB = thicknessOf(b), L = Math.max(1000, 3 * tA, type === 'corner' || type === 'roof' ? 3 * tB : 0);
  const A = bands(a), B = bands(b), solids = [];
  const rect = (x0, y0, x1, y1, k) => { if (x1 - x0 > 1e-6 && y1 - y0 > 1e-6) solids.push({ x0, y0, x1, y1, k }); };
  if (type === 'corner' || type === 'roof') {
    // the outer corner at (0, 0); wall a runs along +y, b along +x; the inside is the quadrant past both
    for (const p of A) {
      for (const q of B) rect(p.a, q.a, p.b, q.b, (wraps(p, q) <= 0 ? p : q).k);
      rect(p.a, tB, p.b, tB + L, p.k);
    }
    for (const q of B) rect(tA, q.a, tA + L, q.b, q.k);
    const spaces = [{ x0: -AIR, y0: -AIR, x1: tA + L, y1: tB + L, side: 'out' }, { x0: tA, y0: tB, x1: tA + L, y1: tB + L, side: 'in' }];
    const flanks = [
      { slot: 'a', u: uOfLayers(a, RSI.side), internal: L / 1000, external: (L + tB) / 1000 },
      { slot: 'b', u: uOfLayers(b, type === 'roof' ? RSI.up : RSI.side), internal: L / 1000, external: (L + tA) / 1000 },
    ];
    const c = Math.min(L, Math.max(400, 1.5 * Math.max(tA, tB)));
    const view = { x0: -AIR, y0: -AIR, x1: tA + c, y1: tB + c };
    if (type === 'corner') return { solids, spaces, rsi: RSI.side, flanks, view, reach: null };
    // a roof is the same corner the other way up: y points up, the roof on top of the wall
    const flip = (r) => ({ ...r, y0: -r.y1, y1: -r.y0 });
    return { solids: solids.map(flip), spaces: spaces.map(flip), rsi: RSI, flanks, view: flip(view), reach: null };
  }
  const typed = (v) => v !== null && v !== '' && Number.isFinite(Number(v));
  if (type === 'parapet') {
    // wall a along y with its outer face at x = 0 and its top at h; the roof's outer face at y = 0, the roof below it
    const h = Math.max(0, Math.min(2000, typed(height) ? Number(height) : 300)), p = Math.max(0, Math.min(tA, typed(reach) ? Number(reach) : defaultReach(a)));
    for (const q of A) rect(q.a, -(tB + L), q.b, h, q.k);
    for (const r of B) {
      rect(tA, -r.b, tA + L, -r.a, r.k);
      if (r.zone === 2) rect(tA - p, -r.b, tA, -r.a, r.k);   // the structure under the roof's insulation sits in the wall
    }
    const spaces = [{ x0: -AIR, y0: -(tB + L), x1: 0, y1: h + AIR, side: 'out' }, { x0: 0, y0: h, x1: tA, y1: h + AIR, side: 'out' },
      { x0: tA, y0: 0, x1: tA + L, y1: h + AIR, side: 'out' }, { x0: tA, y0: -(tB + L), x1: tA + L, y1: -tB, side: 'in' }];
    const flanks = [
      { slot: 'a', u: uOfLayers(a, RSI.side), internal: L / 1000, external: (L + tB) / 1000 },
      { slot: 'b', u: uOfLayers(b, RSI.up), internal: L / 1000, external: (L + tA) / 1000 },
    ];
    const c = Math.min(L, Math.max(400, 1.5 * Math.max(tA, tB)));
    return { solids, spaces, rsi: RSI, flanks, view: { x0: -AIR, y0: -(tB + c), x1: tA + c, y1: h + AIR }, reach: p, height: h };
  }
  // a member (floor or inside wall) meeting wall a from inside: the wall along y with its outer face at x = 0, the member along +x
  const p = Math.max(0, Math.min(tA, typed(reach) ? Number(reach) : defaultReach(a)));
  const half = tB / 2, H = half + L;
  for (const q of A) rect(q.a, -H, q.b, H, q.k);
  for (const q of B) rect(tA - p, half - q.b, tA + L, half - q.a, q.k);
  const spaces = [{ x0: -AIR, y0: -H, x1: 0, y1: H, side: 'out' }, { x0: tA, y0: -H, x1: tA + L, y1: H, side: 'in' }];
  const flanks = [{ slot: 'a', u: uOfLayers(a, RSI.side), internal: 2 * L / 1000, external: (2 * L + tB) / 1000 }];
  const c = Math.min(L, Math.max(400, 1.5 * Math.max(tA, tB)));
  return { solids, spaces, rsi: type === 'floor' ? RSI : RSI.side, flanks, view: { x0: -AIR, y0: -(half + c), x1: tA + c, y1: half + c }, reach: p };
}

export function junctionPsi(type, a, b, { reach = null, height = null, tol = 0.001, maxNodes = 200000 } = {}) {
  const s = junctionSection(type, a, b, { reach, height });
  const run = solveSection({ solids: s.solids, spaces: s.spaces, rsi: s.rsi, rse: RSE, tol, maxNodes });
  const surface = solveSection({ solids: s.solids, spaces: s.spaces, rsi: RSI_SURFACE, rse: RSE, tol, maxNodes });
  const psi = (side) => psiValue(run.l2d, s.flanks.map((f) => ({ u: f.u, length: f[side] })));
  return { l2d: run.l2d, psiInternal: psi('internal'), psiExternal: psi('external'), fRsi: surface.fRsi, at: surface.at,
    flanks: s.flanks, reach: s.reach, view: s.view, solids: s.solids, surface, converged: run.converged && surface.converged };
}

/** The material layers of each element of idList that has them, whether or not it also carries a typed U-value. */
export function elementLayers(api, mid, idList, { lambdas = {} } = {}) {
  const tryIds = (cls) => { try { return ids(api, mid, cls); } catch { return []; } };
  const typeOf = new Map(), matOf = new Map();
  for (const rid of tryIds('IFCRELDEFINESBYTYPE')) { const r = api.GetLine(mid, rid, false); for (const h of r?.RelatedObjects || []) typeOf.set(h.value, r.RelatingType?.value); }
  for (const rid of tryIds('IFCRELASSOCIATESMATERIAL')) { const r = api.GetLine(mid, rid, false); for (const h of r?.RelatedObjects || []) matOf.set(h.value, r.RelatingMaterial?.value); }
  const mm = lengthUnitMm(api, mid), out = new Map();
  const classOf = (e) => String(e?.constructor?.name || '').toUpperCase();
  const layersOf = (id) => {
    const m = matOf.get(id) ?? matOf.get(typeOf.get(id));
    if (!m) return [];
    let set = api.GetLine(mid, m, false), upward = false;
    if (set?.ForLayerSet) {
      // a slab's layers set out upward are listed bottom first
      upward = String(val(set.LayerSetDirection)) === 'AXIS3' && String(val(set.DirectionSense)) === 'POSITIVE';
      set = api.GetLine(mid, set.ForLayerSet.value, false);
    }
    const layers = (set?.MaterialLayers || []).map((h) => {
      const layer = api.GetLine(mid, h.value, false), mat = layer?.Material?.value ? api.GetLine(mid, layer.Material.value, false) : null;
      const name = String(val(mat?.Name) ?? val(layer?.Name) ?? '');
      return { name, d: Number(val(layer?.LayerThickness)) * mm, k: lambdaOf(name, lambdas).lambda };
    }).filter((l) => l.d > 0);
    return upward ? layers.reverse() : layers;
  };
  // a click on a roof picks one of its planes, which has no layers of its own: they are the whole roof's
  let roofs = null;
  const roofOf = (part) => {
    if (!roofs) {
      roofs = new Map();
      for (const rid of tryIds('IFCRELAGGREGATES')) {
        const r = api.GetLine(mid, rid, false), whole = r?.RelatingObject?.value;
        if (whole && classOf(api.GetLine(mid, whole, false)) === 'IFCROOF') for (const h of r.RelatedObjects || []) roofs.set(h.value, whole);
      }
    }
    return roofs.get(part);
  };
  for (const picked of idList) {
    let id = picked, layers = layersOf(id);
    if (!layers.length && roofOf(id) !== undefined) { id = roofOf(id); layers = layersOf(id); }
    const e = api.GetLine(mid, id, false);
    if (!e || !layers.length) continue;
    const cls = classOf(e);
    out.set(id, { id, cls, kind: kindOf(cls, String(val(e.PredefinedType) ?? '')), name: String(val(e.Name) ?? ''), layers });
  }
  return [...out.values()];
}

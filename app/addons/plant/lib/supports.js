/* SPDX-License-Identifier: Apache-2.0 */
/**
 * supports.js — pipe supports of the Plant add-on (0.13 FX.746, P4). DOM-free, imports only the add-on's words (core.js t; tested in Node).
 *
 * A catalogue of five generic supports, each with the restraint it gives the pipe stress check, its parts (for the support sheet and the
 * schedule) and a body (boxes, millimetres) for the model. Every body is sized from the pipe and the steel under it: NO maker's dimensions.
 *
 *   TYPES · STRESS (type → stress-check type) · DEFAULTS (settings) · cleanSupport(raw) · marksFor(list) · atS(points, s) · runLength(points)
 *   toStress(list) → [{ s, type, k?, mu? }]   what pipestress.js takes
 *   partsOf(support, { od }) → [{ part, qty, size, note }]   · bodyOf(support, { od }) → { boxes: [[x0,y0,z0,x1,y1,z1]…] }, local axes: x along the run, z up, origin on the pipe axis
 *   meshOf(boxes) → { positions, indices }
 *
 * The friction coefficient (`mu`), the guide gap and the shoe size are the person's settings. DEFAULTS.mu is a starting value nobody has read in a
 * source: `unverified` (shown to the person). A spring takes its rate k (N/mm) typed by the person; no maker's table is built in.
 */
import { t } from './core.js';

export const TYPES = ['fixed', 'guide', 'sliding', 'spring', 'hanger'];
export const STRESS = { fixed: 'anchor', guide: 'guide', sliding: 'rest', spring: 'spring', hanger: 'rest' };
export const DEFAULTS = {
  mu: 0.3, muStatus: 'unverified',          // Coulomb friction of a sliding shoe on its plate: starting value, not read in a source
  shoe: 100,                                // shoe height under the pipe (mm)
  gap: 3,                                   // guide clearance each side (mm)
  rod: 600,                                 // hanger / spring rod length above the pipe (mm)
  k: 10,                                    // spring rate N/mm (typed by the person; a starting value)
};
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v, d, lo = -Infinity, hi = Infinity) => { const n = Number(v); return fin(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/** A support record: { type, s (mm along the run's line), params, on (GlobalId of the steel, '' = none), mark } — cleaned, never throws. */
export function cleanSupport(r) {
  if (!r || !TYPES.includes(r.type)) return null;
  const p = r.params && typeof r.params === 'object' ? r.params : {};
  const params = { shoe: num(p.shoe, DEFAULTS.shoe, 20, 1000), gap: num(p.gap, DEFAULTS.gap, 0, 50), rod: num(p.rod, DEFAULTS.rod, 100, 5000), k: num(p.k, DEFAULTS.k, 0.001, 1e6), mu: num(p.mu, DEFAULTS.mu, 0, 1) };
  return { type: r.type, s: num(r.s, 0, 0, 1e9), params, on: typeof r.on === 'string' ? r.on.slice(0, 40) : '', mark: typeof r.mark === 'string' ? r.mark.slice(0, 12) : '' };
}

export function runLength(points) { let L = 0; for (let i = 1; i < points.length; i++) L += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], (points[i][2] || 0) - (points[i - 1][2] || 0)); return L; }

/** The point, the unit direction of the leg and the leg index at distance s along a polyline (clamped to its ends). */
export function atS(points, s) {
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0));
    if (s <= acc + l + 1e-9 || i === points.length - 1) {
      const f = l ? Math.min(1, Math.max(0, (s - acc) / l)) : 0;
      return { p: [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), (a[2] || 0) + f * ((b[2] || 0) - (a[2] || 0))], d: l ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l, ((b[2] || 0) - (a[2] || 0)) / l] : [1, 0, 0], leg: i - 1 };
    }
    acc += l;
  }
  return { p: [...points[0]], d: [1, 0, 0], leg: 0 };
}

/** The input of pipestress.js: the supports of ONE run, in order along it. A hanger has no friction; a sliding shoe carries its own mu. */
export function toStress(list) {
  return [...list].sort((a, b) => a.s - b.s).map((x) => {
    const sp = { s: x.s, type: STRESS[x.type] };
    if (x.type === 'spring') sp.k = x.params.k;
    if (x.type === 'sliding') sp.mu = x.params.mu;
    if (x.type === 'hanger') sp.mu = 0;
    return sp;
  });
}

const sig = (x) => [x.type, x.on || '', JSON.stringify(x.params), x.pipe || ''].join('|');
/** Marks S1, S2 … : the same type and parameters on the same steel share a mark (the pipe size too, when the caller gives `pipe`). Returns a new list in the given order. */
export function marksFor(list) {
  const seen = new Map();
  return list.map((x) => { const k = sig(x); if (!seen.has(k)) seen.set(k, 'S' + (seen.size + 1)); return { ...x, mark: seen.get(k) }; });
}

/** Parts of one support for the sheet and the schedule: generic sizes from the pipe's outside diameter. `unverified`: no maker's dimensions. */
export function partsOf(sup, { od = 100 } = {}) {
  const P = sup.params, r = Math.round, w = Math.max(100, r(od * 0.6 / 10) * 10), L = Math.max(150, r(od * 1.2 / 10) * 10), th = od > 200 ? 12 : 10, wd = Math.min(8, Math.max(4, r(th * 0.6)));
  const pl = (a, b) => `PL ${th} x ${a} x ${b}`;   // i18n-ignore: plate designation (thickness x width x length), a drawing size code
  const shoe = [
    { part: t('sup.part.shoe-web'), qty: 2, size: pl(P.shoe, L), note: t('sup.part.note.pipe') },
    { part: t('sup.part.shoe-base'), qty: 1, size: pl(w + 2 * 25, L), note: t('sup.part.note.fillet', { wd }) },
  ];
  const steel = t('sup.part.note.steel'), od1 = t('sup.part.size.od', { od: r(od) }), clampT = t('sup.part.clamp'), rodT = t('sup.part.rod'), beamT = t('sup.part.beam-clamp'), generic = t('sup.part.size.generic');
  const bolt = { part: t('sup.part.bolt'), qty: 2, size: 'M16 x 50', note: steel };   // i18n-ignore: bolt designation, a drawing size code
  switch (sup.type) {
    case 'fixed': return [...shoe, bolt, { part: t('sup.part.weld'), qty: 1, size: t('sup.part.size.fillet', { wd }), note: t('sup.part.note.weld-steel') }];
    case 'sliding': return [...shoe, { part: t('sup.part.slide-plate'), qty: 1, size: pl(w + 2 * 40, L + 2 * 50), note: t('sup.part.note.slide', { mu: P.mu }) }];
    case 'guide': return [...shoe, { part: t('sup.part.guide-angle'), qty: 2, size: `L 50 x 50 x 6 x ${L}`, note: t('sup.part.note.gap', { gap: P.gap }) }, bolt];   // i18n-ignore: angle designation, a drawing size code
    case 'spring': return [{ part: clampT, qty: 1, size: od1, note: t('sup.part.note.clamp') }, { part: rodT, qty: 2, size: `M16 x ${P.rod}`, note: '' }, { part: t('sup.part.spring-can'), qty: 1, size: t('sup.part.size.rate', { k: P.k }), note: t('sup.part.note.rate') }, { part: beamT, qty: 2, size: generic, note: steel }];   // i18n-ignore: rod thread designation, a drawing size code
    default: return [{ part: clampT, qty: 1, size: od1, note: '' }, { part: rodT, qty: 2, size: `M16 x ${P.rod}`, note: t('sup.part.note.rigid') }, { part: beamT, qty: 2, size: generic, note: steel }];   // i18n-ignore: rod thread designation, a drawing size code
  }
}

/** Boxes [x0,y0,z0,x1,y1,z1] (mm; x along the run, z up, origin on the pipe axis). */
export function bodyOf(sup, { od = 100 } = {}) {
  const P = sup.params, R = od / 2, L = Math.max(150, Math.round(od * 1.2 / 10) * 10), w = Math.max(100, Math.round(od * 0.6 / 10) * 10), t = od > 200 ? 12 : 10, B = [];
  const shoe = () => { B.push([-L / 2, -t, -R - P.shoe, L / 2, t, -R]); B.push([-L / 2, -w / 2 - 25, -R - P.shoe - t, L / 2, w / 2 + 25, -R - P.shoe]); };
  if (sup.type === 'fixed') shoe();
  else if (sup.type === 'sliding') { shoe(); B.push([-L / 2 - 50, -w / 2 - 40, -R - P.shoe - 2 * t, L / 2 + 50, w / 2 + 40, -R - P.shoe - t]); }
  else if (sup.type === 'guide') { shoe(); const y = t + P.gap; B.push([-L / 2, y, -R - P.shoe, L / 2, y + 6, -R + 50]); B.push([-L / 2, -y - 6, -R - P.shoe, L / 2, -y, -R + 50]); }
  else { const z1 = R + P.rod; B.push([-60, -60, R, 60, 60, R + 40]); B.push([-w / 2, -8, R, -w / 2 + 16, 8, z1]); B.push([w / 2 - 16, -8, R, w / 2, 8, z1]); if (sup.type === 'spring') B.push([-60, -60, R + P.rod / 2, 60, 60, R + P.rod / 2 + 150]); B.push([-L / 2, -60, z1, L / 2, 60, z1 + 20]); }
  return { boxes: B };
}

export function meshOf(boxes) {
  const positions = [], indices = [];
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    const n = positions.length / 3;
    for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]) positions.push(x, y, z);
    for (const f of [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]) indices.push(n + f[0], n + f[1], n + f[2]);
  }
  return { positions, indices };
}

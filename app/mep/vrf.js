/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/vrf.js — the numbers of a split / VRF system (0.17 MEP.5, suggestion #1559). DOM-free, IFC-free:
 * tools/mep-route/vrf-test.mjs runs it in Node. NO maker data: unit sizes are the generic nominal list or the person's own list,
 * correction factors and every limit are typed by the person, and a limit or factor left out is not applied or checked.
 *
 *   checkCombination({ outdoor: [kW per module], indoor: [kW], limits: { minRatio, maxRatio (%), maxUnits, minUnit, maxUnit (kW), maxModules } })
 *       → { ratio (% of indoor over outdoor nominal), indoorKw, outdoorKw, checks: [{ key, value, limit, ok }] }
 *   selectUnits({ rooms: [{ id, name, cool (W), heat (W) | null }], sizes: [{ cool (kW), heat (kW) | null }], factors: { cool, heat } (at the design
 *       conditions, the maker's; 1 when not typed), maxPerRoom })
 *       → { rooms: [{ id, name, units, cool, heat (kW each, nominal), haveCool, haveHeat (kW in all, corrected), short: null | 'cool' | 'heat' }],
 *           indoorKw, blockCool (kW), blockHeat (kW | null) }
 *   selectOutdoor({ indoorKw, blockCool, blockHeat, sizes: [{ cool, heat }], factors, limits, modules }) → { cool, modules, ratio, short } | null
 *   parseSizes('2.2/2.5; 2.8; 3.6/4.0') → [{ cool, heat }] (cooling / heating kW; heating may be left out) | null on a bad entry
 */
const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const r2 = (v) => Math.round(v * 100) / 100;

export function checkCombination({ outdoor = [], indoor = [], limits = {} }) {
  const outdoorKw = r2(outdoor.reduce((n, v) => n + Number(v || 0), 0)), indoorKw = r2(indoor.reduce((n, v) => n + Number(v || 0), 0));
  const ratio = outdoorKw > 0 ? Math.round((indoorKw / outdoorKw) * 1000) / 10 : 0;
  const checks = [];
  const add = (key, value, limit, ok) => { if (Number.isFinite(num(limit))) checks.push({ key, value, limit: Number(limit), ok: ok(value, Number(limit)) }); };
  add('minRatio', ratio, limits.minRatio, (v, l) => v >= l - 1e-9);
  add('maxRatio', ratio, limits.maxRatio, (v, l) => v <= l + 1e-9);
  add('maxUnits', indoor.length, limits.maxUnits, (v, l) => v <= l);
  add('minUnit', indoor.length ? Math.min(...indoor) : 0, limits.minUnit, (v, l) => v >= l - 1e-9);
  add('maxUnit', indoor.length ? Math.max(...indoor) : 0, limits.maxUnit, (v, l) => v <= l + 1e-9);
  add('maxModules', outdoor.length, limits.maxModules, (v, l) => v <= l);
  return { ratio, indoorKw, outdoorKw, checks };
}

export function parseSizes(text) {
  const out = [];
  for (const part of String(text || '').split(';').map((s) => s.trim()).filter(Boolean)) {
    const [c, h, extra] = part.split('/').map((s) => Number(s.trim().replace(',', '.')));
    if (!(c > 0) || extra !== undefined || (part.includes('/') && !(h > 0))) return null;
    out.push({ cool: c, heat: h > 0 ? h : null });
  }
  return out.length ? out.sort((a, b) => a.cool - b.cool) : null;
}

export function selectUnits({ rooms = [], sizes = [], factors = {}, maxPerRoom = 4 }) {
  const fc = num(factors.cool) > 0 ? Number(factors.cool) : 1, fh = num(factors.heat) > 0 ? Number(factors.heat) : 1;
  const list = [...sizes].sort((a, b) => a.cool - b.cool);
  const out = [];
  for (const r of rooms) {
    const needC = Math.max(0, Number(r.cool) || 0) / 1000, needH = Math.max(0, Number(r.heat) || 0) / 1000;
    if (!list.length || (!needC && !needH)) continue;
    // the fewest units, then the smallest size, that carries both loads; a size with no heating figure is not checked for heating
    let pick = null;
    for (let n = 1; n <= maxPerRoom && !pick; n++) pick = list.map((s) => ({ s, n })).find(({ s }) => s.cool * fc * n >= needC - 1e-9 && (s.heat === null || s.heat * fh * n >= needH - 1e-9)) || null;
    const last = list[list.length - 1], p = pick || { s: last, n: maxPerRoom };
    const haveCool = r2(p.s.cool * fc * p.n), haveHeat = p.s.heat === null ? null : r2(p.s.heat * fh * p.n);
    out.push({ id: r.id, name: r.name, units: p.n, cool: p.s.cool, heat: p.s.heat, haveCool, haveHeat, needCool: r2(needC), needHeat: r2(needH), short: haveCool < needC - 1e-9 ? 'cool' : haveHeat !== null && haveHeat < needH - 1e-9 ? 'heat' : null });
  }
  const sum = (f) => r2(out.reduce((n, r) => n + f(r), 0));
  return { rooms: out, indoorKw: sum((r) => r.cool * r.units), blockCool: sum((r) => r.needCool), blockHeat: sum((r) => r.needHeat), factors: { cool: fc, heat: fh } };
}

export function selectOutdoor({ indoorKw, blockCool, blockHeat = 0, sizes = [], factors = {}, limits = {}, modules = 3 }) {
  const fc = num(factors.cool) > 0 ? Number(factors.cool) : 1, fh = num(factors.heat) > 0 ? Number(factors.heat) : 1;
  const maxM = Number.isFinite(num(limits.maxModules)) ? Math.min(Number(limits.maxModules), 8) : modules;
  const list = [...sizes].sort((a, b) => a.cool - b.cool);
  for (let n = 1; n <= maxM; n++) for (const s of list) {
    const total = s.cool * n, ratio = Math.round((indoorKw / total) * 1000) / 10;
    if (s.cool * fc * n < blockCool - 1e-9 || (s.heat !== null && s.heat !== undefined && s.heat * fh * n < blockHeat - 1e-9)) continue;
    if (Number.isFinite(num(limits.maxRatio)) && ratio > Number(limits.maxRatio) + 1e-9) continue;
    if (Number.isFinite(num(limits.minRatio)) && ratio < Number(limits.minRatio) - 1e-9) continue;
    return { cool: s.cool, heat: s.heat ?? null, modules: n, ratio };
  }
  return null;
}

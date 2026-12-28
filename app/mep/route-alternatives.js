/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/route-alternatives.js — FX.1357: several valid routes between two ports, each judged the same way, so a person can look at them as previews
 * and switch before confirming. DOM-free (node tools/bimcraft-test/route-alternatives-test.mjs). Uses the shared router (mep-route/route.js) once per
 * VARIANT (the same router with other costs and limits), drops repeats, and ranks the rest:
 *
 *   shortest     the least pipe                            (bend cost near zero)
 *   fewest       the fewest fittings (elbows)              (a very high bend cost)
 *   pressure     the lowest pressure loss from friction and fittings for the flow given (water, Darcy-Weisbach with Swamee-Jain;
 *                elbow K = 20 fT (long radius 90), Crane TP-410 fT by size); static head of a rise is reported apart (`rise`)
 *   clash-free   keeps off the `services` (other pipes and ducts, soft obstacles) by a maintenance gap; counts the clashes of every route with them
 *   reach        stays inside the reach band (floor + 300 .. floor + 2500 mm, a person on a step ladder) and keeps a service gap from the structure
 *
 *   alternatives({ from: { p, out }, to: { p, out }, obstacles, services?, od, nps?, flow? (L/s), idMm?, floor?, ceiling?, rough? (mm),
 *                  clearance?, maint? (mm, 150), reachBand? [lo, hi], runs?, turns? (bearings.js) }) → { ok: true, alternatives: [alt…], best: { shortest, fewest, … → index } }
 *                                                                       | { ok: false, error }
 *   alt = { id, labels: [criterion…], points, length, bends, climbs, dp (Pa), rise (mm), clashes, reachPct, valid }
 *   evaluate(points, ctx) → the same figures for any polyline (used for a route a person drew or dragged)
 *   pressureLoss({ points, idMm, flow, rough, nps }) → { dp, friction, fittings, v, re }
 */
import { route, legsOf, lengthOf, hitsObstacle } from '../mep-route/route.js';

export const CRITERIA = ['shortest', 'fewest', 'pressure', 'clash-free', 'reach'];
/** Crane TP-410 friction factor in fully turbulent flow by nominal size (inches), for the K of a fitting. */
export const FT = { 0.5: 0.027, 0.75: 0.025, 1: 0.023, 1.25: 0.022, 1.5: 0.021, 2: 0.019, 2.5: 0.018, 3: 0.018, 4: 0.017, 5: 0.016, 6: 0.015, 8: 0.014, 10: 0.014, 12: 0.013 };
const RHO = 998, NU = 1.0e-6, G = 9.80665;
const ftOf = (nps) => { const ks = Object.keys(FT).map(Number).sort((a, b) => a - b); let k = ks[0]; for (const x of ks) if (x <= (nps || 2)) k = x; return FT[k]; };

export function pressureLoss({ points, idMm, flow = 1, rough = 0.045, nps = 2 }) {
  const D = idMm / 1000, L = lengthOf(points) / 1000, Q = flow / 1000;
  if (!(D > 0) || !(Q >= 0)) return { dp: 0, friction: 0, fittings: 0, v: 0, re: 0 };
  const A = Math.PI * D * D / 4, v = Q / A, re = v * D / NU;
  let f = 0.02;
  if (re > 4000) f = 0.25 / Math.pow(Math.log10((rough / 1000) / (3.7 * D) + 5.74 / Math.pow(re, 0.9)), 2);   // Swamee-Jain
  else if (re > 0) f = 64 / re;
  const q = 0.5 * RHO * v * v;
  const friction = f * (L / D) * q;
  let K = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[i].map((x, k) => x - points[i - 1][k]), b = points[i + 1].map((x, k) => x - points[i][k]);
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    if (la < 1e-6 || lb < 1e-6) continue;
    const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb);
    if (c > 0.9999) continue;
    K += (Math.abs(c) < 0.01 ? 20 : 16) * ftOf(nps);   // 90 degree long radius 20 fT; 45 degree 16 fT
  }
  return { dp: friction + K * q, friction, fittings: K * q, v, re };
}

const climbsOf = (pts) => legsOf(pts).filter((l) => l.axis === 'z').length;
const bendsOf = (pts) => Math.max(0, pts.length - 2);
const riseOf = (pts) => Math.round(pts.reduce((n, p, i) => (i ? n + Math.max(0, p[2] - pts[i - 1][2]) : 0), 0));
/** Share of the route's length that lies inside [lo, hi] in height (vertical legs count by the part inside). */
function inBandShare(pts, lo, hi) {
  let tot = 0, ins = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (L < 1e-6) continue;
    tot += L;
    const z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
    if (z1 - z0 < 1e-6) { if (z0 >= lo && z0 <= hi) ins += L; continue; }
    const s = Math.max(0, Math.min(z1, hi) - Math.max(z0, lo));
    ins += L * s / (z1 - z0);
  }
  return tot ? ins / tot : 1;
}
const clashCount = (pts, services, gap) => {
  let n = 0;
  for (const s of services) if (hitsObstacle(pts, [s], gap)) n++;
  return n;
};

export function evaluate(points, ctx = {}) {
  const od = ctx.od || 60, idMm = ctx.idMm || od * 0.92, floor = ctx.floor ?? 0, band = ctx.reachBand || [floor + 300, floor + 2500];
  const services = ctx.services || [], hard = ctx.obstacles || [];
  const pl = pressureLoss({ points, idMm, flow: ctx.flow ?? 1, rough: ctx.rough, nps: ctx.nps });
  return {
    points, length: Math.round(lengthOf(points)), bends: bendsOf(points), climbs: climbsOf(points), dp: Math.round(pl.dp * 10) / 10, rise: riseOf(points),
    clashes: clashCount(points, services, od / 2 + (ctx.touch ?? 0)),
    reachPct: Math.round(inBandShare(points, band[0], band[1]) * 100),
    valid: !hitsObstacle(points, hard, 0),
  };
}

/** Big slabs above and below a band, around the span of the two ports, so a route has to stay inside the band (the way connect-ports does it). */
function bandPlanes(span, lo, hi, margin) {
  const BIG = 1e6, x0 = span.min[0] - margin, x1 = span.max[0] + margin, y0 = span.min[1] - margin, y1 = span.max[1] + margin;
  return [{ min: [x0, y0, -BIG], max: [x1, y1, lo] }, { min: [x0, y0, hi], max: [x1, y1, BIG] }];
}

export function alternatives(opt) {
  const od = Number(opt.od) > 0 ? Number(opt.od) : 60;
  const maint = Number.isFinite(opt.maint) ? opt.maint : 150;
  const clearance = Number.isFinite(opt.clearance) ? opt.clearance : od / 2 + 25;
  const hard = opt.obstacles || [], services = opt.services || [];
  const floor = Number.isFinite(opt.floor) ? opt.floor : 0;
  const zs = [opt.from.p[2], opt.to.p[2]];
  const lo = Math.min(...zs), hi = Math.max(...zs);
  const span = { min: [Math.min(opt.from.p[0], opt.to.p[0]), Math.min(opt.from.p[1], opt.to.p[1])], max: [Math.max(opt.from.p[0], opt.to.p[0]), Math.max(opt.from.p[1], opt.to.p[1])] };
  const reachBand = opt.reachBand || [floor + 300, floor + 2500];
  const base = { from: opt.from, to: opt.to, od, levels: zs.concat(opt.levels || []), lead: opt.lead, minLeg: opt.minLeg, runs: opt.runs, turns: opt.turns };
  const svcBoxes = services.map((s) => ({ min: s.min.slice(), max: s.max.slice() }));
  const variants = [
    { id: 'shortest', args: { bendCost: 10, climbCost: 0, obstacles: hard, clearance } },
    { id: 'fewest', args: { bendCost: 1e5, climbCost: 0.3, obstacles: hard, clearance } },
    { id: 'low-climb', args: { bendCost: 4 * od + 200, climbCost: 4, obstacles: hard, clearance } },   // keeps off needless rises: lower static head and friction through fewer risers
    { id: 'clash-free', args: { bendCost: 4 * od + 200, climbCost: 0.3, obstacles: [...hard, ...svcBoxes], clearance: clearance + maint } },
    { id: 'reach', args: { bendCost: 4 * od + 200, climbCost: 0.3, obstacles: [...hard, ...bandPlanes(span, Math.min(reachBand[0], lo - clearance - 1), Math.max(reachBand[1], hi + clearance + 1), 3000), ...svcBoxes], clearance: clearance + Math.round(maint / 2), levels: [...base.levels, Math.min(reachBand[1] - 300, Math.max(reachBand[0], hi))] } },
  ];
  const found = []; let lastErr = null;
  for (const v of variants) {
    const r = route({ ...base, ...v.args, levels: v.args.levels || base.levels });
    if (!r.ok) { lastErr = r.error; continue; }
    const pts = r.points.map((q) => q.map((x) => Math.round(x * 10) / 10));
    found.push({ variant: v.id, points: pts });
  }
  if (!found.length) return { ok: false, error: lastErr || 'no-route' };
  // drop repeats (same corners), keeping every variant name that found it
  const uniq = [];
  for (const f of found) {
    const key = JSON.stringify(f.points);
    const hit = uniq.find((u) => u.key === key);
    if (hit) hit.from.push(f.variant); else uniq.push({ key, points: f.points, from: [f.variant] });
  }
  const ctx = { od, idMm: opt.idMm, flow: opt.flow, rough: opt.rough, nps: opt.nps, floor, reachBand, services: svcBoxes, obstacles: hard, touch: Math.round(maint / 3) };
  const alts = uniq.map((u) => ({ id: u.from[0], via: u.from, labels: [], ...evaluate(u.points, ctx) })).filter((a) => a.valid);
  if (!alts.length) return { ok: false, error: 'no-route' };
  const argmin = (key, pred = () => true, tie = (a, b) => a.length - b.length) => {
    let bi = -1;
    alts.forEach((a, i) => { if (!pred(a)) return; if (bi < 0 || a[key] < alts[bi][key] || (a[key] === alts[bi][key] && tie(a, alts[bi]) < 0)) bi = i; });
    return bi;
  };
  const best = {};
  best.shortest = argmin('length');
  best.fewest = argmin('bends');
  best.pressure = argmin('dp');
  const zero = Math.min(...alts.map((a) => a.clashes));
  best['clash-free'] = argmin('clashes', (a) => a.clashes === zero);
  const bestReach = Math.max(...alts.map((a) => a.reachPct));
  best.reach = argmin('length', (a) => a.reachPct === bestReach);
  for (const c of CRITERIA) if (best[c] >= 0) alts[best[c]].labels.push(c);
  // the order a person reads them: by the first criterion each wins
  alts.forEach((a, i) => { a.rank = Math.min(...a.labels.map((l) => CRITERIA.indexOf(l)).concat([99])) * 100 + i; });
  const order = alts.map((a, i) => i).sort((x, y) => alts[x].rank - alts[y].rank);
  const sorted = order.map((i) => alts[i]);
  const rebest = {};
  for (const c of CRITERIA) rebest[c] = sorted.findIndex((a) => a.labels.includes(c));
  return { ok: true, alternatives: sorted.map(({ rank, ...a }) => a), best: rebest, clashFreeExists: zero === 0 };
}

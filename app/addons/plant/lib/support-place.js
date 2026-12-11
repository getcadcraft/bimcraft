/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-place.js — automatic placement of pipe supports and the span check (0.13 FX.746, P5). DOM-free, imports only supports.js (tested in Node).
 *
 *   SETTINGS (defaults) · cleanSettings(raw) · pipeLoad(pipe) → N/mm · maxSpan(pipe, settings) → { L, byStress, byDefl, limiting, w }
 *   autoPlace(run, { span, existing, steel, toWorld, settings, bendFraction, valveOffset }) → [{ type, s, on, params, why }]
 *   spanCheck(run, supports, span) → [{ code, s0, s1, gap, span }]
 *   snapToSteel(run, s, { steel, toWorld, od, span }) → { s, on, gap } | null
 *
 * THE SPAN. The pipe is a continuous beam on equal spans, loaded by its own weight, its contents and its insulation. The end span of a continuous
 * run governs: support moment M = w L² / 8 (the two-span value, the worst of the family: three spans give 0.100, four 0.107) and deflection
 * δ = w L⁴ / (145 E I) (the end span of four spans; two spans give 1/185). Both are checked in the tests against the frame solver. The longest span is the smaller of the one at the stress limit (M / Z = fraction · Sh) and the one at the deflection limit.
 * The limits are the person's settings. Both starting values (0.5 · Sh, 2.5 mm) and the Sh typed here are `unverified`: nobody has read them in a
 * span table, and no span table is built in. Sh is not read from the pipe spec either.
 */
import { atS, runLength } from './supports.js';

export const SETTINGS = {
  Sh: 138,            // MPa, allowable stress at temperature: a starting value (carbon steel), the person's to set
  fraction: 0.5,      // of Sh, for the bending stress of the span (unverified starting value)
  defl: 2.5,          // mm, the deflection limit of a span (unverified starting value)
  E: 200000,          // MPa
  status: 'unverified',
};
const G = 9.80665, fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pos = (v, d, hi = 1e9) => { const n = Number(v); return fin(n) && n > 0 && n <= hi ? n : d; };
export function cleanSettings(r) {
  const x = r && typeof r === 'object' ? r : {};
  return { Sh: pos(x.Sh, SETTINGS.Sh, 1000), fraction: pos(x.fraction, SETTINGS.fraction, 1), defl: pos(x.defl, SETTINGS.defl, 100), E: pos(x.E, SETTINGS.E, 1e6), status: 'unverified' };
}

/** pipe = { od, wall (mm), contentsRho (kg/m3, 0), insulation (kg/m, 0), rho (7850), E?, Sh? (MPa; the material's, span-material.js) } → the load on the span, N/mm. */
export function pipeLoad(p) {
  const D = p.od, d = D - 2 * p.wall, A = Math.PI / 4 * (D * D - d * d), rho = p.rho ?? 7850;
  return (A * rho * 1e-9 + (p.contentsRho || 0) * 1e-9 * Math.PI / 4 * d * d + (p.insulation || 0) / 1000) * G;
}
export function maxSpan(p, settings = SETTINGS) {
  const S = cleanSettings(settings), D = p.od, d = D - 2 * p.wall, I = Math.PI / 64 * (D ** 4 - d ** 4), Z = I / (D / 2), w = pipeLoad(p);
  // FX.894 (ii): a pipe of another material brings its own Sh and E (the E already times its creep factor, span-material.js); steel keeps the settings'
  const Sh = p.Sh > 0 ? p.Sh : S.Sh, E = p.E > 0 ? p.E : S.E;
  const byStress = Math.sqrt(8 * Z * S.fraction * Sh / w), byDefl = Math.pow(145 * E * I * S.defl / w, 0.25);
  return { L: Math.min(byStress, byDefl), byStress, byDefl, limiting: byStress <= byDefl ? 'stress' : 'deflection', w };
}

/** The legs of a run: [{ s0, s1, d, horizontal }]. */
export function legs(points) {
  const out = []; let s = 0;
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], (points[i][2] || 0) - (points[i - 1][2] || 0));
    if (l < 0.5) continue;
    const d = [(points[i][0] - points[i - 1][0]) / l, (points[i][1] - points[i - 1][1]) / l, ((points[i][2] || 0) - (points[i - 1][2] || 0)) / l];
    out.push({ s0: s, s1: s + l, d, horizontal: Math.abs(d[2]) < 0.5, a: points[i - 1], b: points[i] });
    s += l;
  }
  return out;
}
const horizontalAt = (lg, s) => { const l = lg.find((x) => s >= x.s0 - 1e-6 && s <= x.s1 + 1e-6); return !l || l.horizontal; };
/** The nearest s to `s` within ±reach that lies on a horizontal leg (a rest cannot stand on a riser), else null. */
function toHorizontal(lg, s, reach) {
  if (horizontalAt(lg, s)) return s;
  let best = null;
  for (const l of lg) if (l.horizontal) { const c = Math.min(l.s1, Math.max(l.s0, s)), d = Math.abs(c - s); if (d <= reach && (best === null || d < best.d)) best = { s: c, d }; }
  return best ? best.s : null;
}

const segInter = (p, r, q, s) => {   // p + t r  with  q + u s  (2-D) → { t, u } | null
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const qp = [q[0] - p[0], q[1] - p[1]];
  return { t: (qp[0] * s[1] - qp[1] * s[0]) / den, u: (qp[0] * r[1] - qp[1] * r[0]) / den };
};
/**
 * The steel under a support: the beam of `steel` ([{ gid, cls, type, a, b (world mm, axis ends), size }]) whose top is under the pipe and whose axis
 * crosses the pipe's line within `reach` of s (moves the support there), else a beam running along the pipe under it. toWorld maps a run point to
 * world mm. → { s, on, gap (mm from the top of the steel to the bottom of the pipe) } | null.
 */
export function snapToSteel(run, s, { steel = [], toWorld = (p) => p, od = 100, reach = 1500, maxGap = 3000 } = {}) {
  const lg = legs(run.points), leg = lg.find((l) => s >= l.s0 - 1e-6 && s <= l.s1 + 1e-6);
  if (!leg || !leg.horizontal) return null;
  const A = toWorld(leg.a), B = toWorld(leg.b), len = leg.s1 - leg.s0, r = [(B[0] - A[0]), (B[1] - A[1])];
  let best = null;
  for (const m of steel) {
    if (!(m.type === 'beam' || /beam/i.test(m.cls || ''))) continue;
    const topZ = Math.max(m.a[2], m.b[2]) + m.size / 2;
    const f = atS(run.points, s), pz = toWorld(f.p)[2] - od / 2, gap = pz - topZ;
    if (gap < -5 || gap > maxGap) continue;
    const q = [m.a[0], m.a[1]], sv = [m.b[0] - m.a[0], m.b[1] - m.a[1]], I = segInter([A[0], A[1]], r, q, sv);
    if (I && I.u >= -0.001 && I.u <= 1.001 && I.t >= -0.001 && I.t <= 1.001) {
      const sc = leg.s0 + I.t * len, dist = Math.abs(sc - s);
      if (dist <= reach && (!best || dist < best.dist)) best = { s: sc, on: m.gid, gap, dist };
    } else if (!I) {   // parallel: under the pipe when the axis is within half the section of the pipe's line and the pipe is within the beam's length
      const lenb = Math.hypot(sv[0], sv[1]) || 1, P = toWorld(atS(run.points, s).p), t = ((P[0] - q[0]) * sv[0] + (P[1] - q[1]) * sv[1]) / (lenb * lenb);
      const off = Math.abs((P[0] - q[0]) * sv[1] - (P[1] - q[1]) * sv[0]) / lenb;
      if (t >= 0 && t <= 1 && off <= m.size / 2 && (!best || best.dist > 0)) best = { s, on: m.gid, gap, dist: 1e-3 };
    }
  }
  return best ? { s: best.s, on: best.on, gap: best.gap } : null;
}

/**
 * New supports for a run (a starting layout, not a design). Rules: one within bendFraction · span of each bend (on its longer horizontal leg), one
 * beside each valve, then enough in between that no gap is over the span; the one nearest the middle is a fixed support when the run has none.
 * `existing` = [{ s, type }] kept as they are and counted. Each new support snaps to the steel below when `steel` is given.
 */
export function autoPlace(run, { span, existing = [], steel = [], toWorld, settings, bendFraction = 0.25, valveOffset = 300 } = {}) {
  const L = runLength(run.points), lg = legs(run.points), od = run.od || 100, out = [], near = 250;
  if (!(span > 0) || !(L > 0)) return out;
  const have = () => [...existing.map((x) => x.s), ...out.map((x) => x.s)];
  const free = (s) => have().every((q) => Math.abs(q - s) > near);
  const add = (s, why) => {
    s = Math.min(L, Math.max(0, s));
    const h = toHorizontal(lg, s, span / 4);
    if (h === null || !free(h)) return;
    out.push({ type: 'sliding', s: h, on: '', why });
  };
  for (let i = 1; i < lg.length; i++) {   // bends
    const a = lg[i - 1], b = lg[i], turn = Math.acos(Math.max(-1, Math.min(1, a.d[0] * b.d[0] + a.d[1] * b.d[1] + a.d[2] * b.d[2])));
    if (turn < 1e-3) continue;
    const sb = a.s1, back = a.horizontal ? Math.min(span * bendFraction, (a.s1 - a.s0) / 2) : 0, fwd = b.horizontal ? Math.min(span * bendFraction, (b.s1 - b.s0) / 2) : 0;
    if (a.horizontal && (!b.horizontal || (a.s1 - a.s0) >= (b.s1 - b.s0))) add(sb - back, 'bend'); else if (b.horizontal) add(sb + fwd, 'bend');
  }
  for (const v of run.valves || []) {   // valves: beside, on the side with more room
    const room = v.s + valveOffset <= L - 1 ? 1 : -1;
    add(v.s + room * valveOffset, 'valve');
  }
  // fill the gaps
  const filled = [];
  const gaps = () => { const pts = [0, ...have().sort((x, y) => x - y), L]; const g = []; for (let i = 1; i < pts.length; i++) if (pts[i] - pts[i - 1] > span + 1e-6) g.push([pts[i - 1], pts[i]]); return g; };
  for (let guard = 0; guard < 200; guard++) {
    const g = gaps()[0]; if (!g) break;
    const n = Math.ceil((g[1] - g[0]) / span), mid = g[0] + (g[1] - g[0]) / n, before = have().length;
    add(mid, 'span');
    if (have().length === before) {   // no horizontal place near the middle: try the nearest free points from the ends of the gap
      add(g[0] + span * 0.9, 'span');
      if (have().length === before) break;
    }
    filled.push(mid);
  }
  if (!out.length && !existing.length && L > near) add(L / 2, 'run');
  if (!existing.some((x) => x.type === 'fixed') && out.length) {   // the support nearest the middle is the fixed one
    let k = 0; for (let i = 1; i < out.length; i++) if (Math.abs(out[i].s - L / 2) < Math.abs(out[k].s - L / 2)) k = i;
    out[k].type = 'fixed';
  }
  out.sort((x, y) => x.s - y.s);
  for (const x of out) {
    const sn = steel.length ? snapToSteel(run, x.s, { steel, toWorld, od, reach: Math.min(1500, span / 4) }) : null;
    if (sn) { x.s = sn.s; x.on = sn.on; x.params = { shoe: Math.round(Math.min(1000, Math.max(20, sn.gap))) }; }
  }
  return out;
}

/** Gaps between supports (run ends count as held) that are over the span. supports: [{ s }]. */
export function spanCheck(run, supports, span) {
  const L = runLength(run.points), out = [];
  if (!(span > 0) || !(L > 0)) return out;
  const pts = [0, ...supports.filter((x) => !x.orphan).map((x) => x.s).sort((a, b) => a - b), L];
  for (let i = 1; i < pts.length; i++) {
    const gap = pts[i] - pts[i - 1];
    if (gap > span + 1e-6) out.push({ code: 'span', s0: pts[i - 1], s1: pts[i], gap, span });
  }
  return out;
}

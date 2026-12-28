/* SPDX-License-Identifier: Apache-2.0 */
/**
 * flow.js — sizing and pressure drop for supply pipes (fixture units) and duct networks (0.8 round 2, EG.1; session `mep_PART_2`).
 * DOM-free, SI inside (m, m³/s, Pa); network.js gives the tree. Clean room (rule 32): published methods only —
 *   - Darcy–Weisbach with the Colebrook friction factor (sizing.js), Hazen–Williams  h = 10.67 L Q^1.852 / (C^1.852 d^4.871)
 *     (SI form of the formula every fire-protection and water text prints; cross-checked in the test against the inch-pound
 *     form p = 4.52 Q^1.85 / (C^1.85 d^4.87));
 *   - fittings by the loss-coefficient method  Δp = K · ρ V² / 2  (ASHRAE Handbook—Fundamentals, Pipe Sizing and Duct Design chapters);
 *   - demand from fixture units by interpolating a curve: the method of Hunter (1940, National Bureau of Standards BMS65). The
 *     curve and each fixture's units are a code's TABLES (IPC Appendix E, UPC Chapter 6, NBR 5626): the person types theirs;
 *     the defaults below are LABELLED EXAMPLES in the shape of Hunter's flush-tank curve, not a code table (`DEFAULT_CURVE.label`).
 * Every default (K values, roughness, C factors, velocity limits) is a labelled default for professional review.
 */
import { colebrook, roundLoss, ROUGHNESS, sectionLoss, section, AIR } from './sizing.js';
import { buildTree, accumulate, pathTo } from './network.js';

export const G = 9.80665;
export const WATER = { rho: 998.2, nu: 1.004e-6 };            // 20 °C — a labelled default
export const GPM = 0.003785411784 / 60;                        // m³/s per US gpm
export const KPA_PSI = 6.894757;
/** Hazen–Williams C by material — typical published values, labelled defaults. */
export const HW_C = { copper: 140, steel: 120, pvc: 150, pex: 150, acr: 140, default: 130 };

/** Hazen–Williams friction loss, Pa/m, for Q (m³/s) in a pipe of inside diameter D (m). */
export function hazenWilliams(Q, D, C = 130) {
  if (!(Q > 0) || !(D > 0)) return 0;
  return (10.67 * Q ** 1.852 / (C ** 1.852 * D ** 4.871)) * WATER.rho * G;
}
/** Darcy–Weisbach friction loss for water, Pa/m (eps in m). */
export function darcyWater(Q, D, eps = 0.0000015, water = WATER) {
  if (!(Q > 0) || !(D > 0)) return 0;
  const V = Q / (Math.PI * D * D / 4), Re = V * D / water.nu;
  return (colebrook(Re, eps / D) / D) * water.rho * V * V / 2;
}
export const velocity = (Q, D) => (D > 0 ? Q / (Math.PI * D * D / 4) : 0);

// ---------------------------------------------------------------------------------------------------- fixture units → demand
/** Example curve [fixture units, gpm] in the shape of Hunter's flush-tank curve. REPLACE with the table of the code in force. */
export const DEFAULT_CURVE = {
  key: 'example', label: 'Example curve (shape of Hunter 1940, flush tanks) — not a code table; type yours', unit: 'gpm', example: true,
  points: [[1, 3], [2, 5], [3, 6.5], [5, 9.4], [10, 14.6], [20, 19.6], [40, 26.3], [60, 32], [100, 43.5], [200, 65]],
};
/**
 * #1992: Hunter's own curve 1 (flush valves predominate), from the public-domain report itself: R. B. Hunter, "Methods of estimating
 * loads in plumbing systems", NBS Building Materials and Structures Report BMS65 (1940; a U.S. government work), Table 9 "Demand
 * estimates in gallons per minute from figure 4", row "Water-closet flush valves", at 2, 4, … 300 valves × 10 fixture units a valve
 * (his Table 7 weight). The report's worked example reads 1,325 fixture units as 247 gpm on this curve (BMS65 p. 19); log–log
 * interpolation here gives 247.5, and 160 units 82 (his text: 81). For a flush-tank system it gives MORE than his curve 2 below about
 * 1,000 units, which he calls immaterial (BMS65 p. 14): a safe side. His curve 2 is a hand-drawn line, not tabulated, so it is not
 * offered; nor is any code book's table (IPC Appendix E, UPC Chapter 6 are copyrighted and their licences do not let us reprint them):
 * the person types the table of the code in force (cleanCurve / parseCurveText).
 */
export const HUNTER_1940_VALVES = {
  // i18n-ignore-next-line: the assistant's words; the panel names it with t('mepc.curve.hunter-1940-valves')
  key: 'hunter-1940-valves', label: 'Hunter 1940, curve 1 (flush valves): NBS BMS65 Table 9, 10 fixture units a valve', unit: 'gpm', example: false,   // i18n-ignore
  points: [[20, 36], [40, 47], [80, 64], [120, 70], [160, 82], [240, 98], [400, 125], [500, 140], [800, 182], [1000, 205], [1500, 269], [2000, 327], [3000, 435]],
};
/** The curves a person can pick by key (a typed table is the third choice). */
export const CURVES = { example: DEFAULT_CURVE, 'hunter-1940-valves': HUNTER_1940_VALVES };
/** A table typed or pasted as text: one "fixture units, flow" pair a line (comma, semicolon, tab or space between) → a clean curve, or
 *  null with the line that did not read (`{ error: 'calc.curve.line', line }`) or too few points (`{ error: 'calc.curve.few' }`). */
export function parseCurveText(text, unit = 'gpm', label = 'Typed table') {
  const pts = [];
  const rows = String(text || '').split(/\r?\n/);
  for (let i = 0; i < rows.length && i < 200; i++) {
    const s = rows[i].trim();
    if (!s || /^[#/]/.test(s) || /^[A-Za-z]/.test(s)) continue;   // blank, a comment, a header row
    const m = /^([\d.]+)\s*[,;\t ]\s*([\d.]+)\s*$/.exec(s);   // plain numbers (no thousands marks: "1,000, 205" would be ambiguous)
    if (!m) return { error: 'calc.curve.line', line: i + 1 };
    pts.push([Number(m[1]), Number(m[2])]);
  }
  if (pts.length < 2) return { error: 'calc.curve.few' };
  const c = cleanCurve({ label, unit, points: pts });
  return c || { error: 'calc.curve.order' };
}
/** Water-supply fixture units per fixture kind (private use) — labelled example defaults, replace with the code's table. */
export const DEFAULT_WSFU = { wc: 2.5, lav: 1, sink: 1.5, shower: 2, laundry: 4, bath: 4, dishwasher: 1.5 };

const CURVE_KEYS = ['example', 'hunter-1940-valves'];   // built-in curves keep their key through cleanCurve (the panel names them in the person's language)
export function cleanCurve(c) {
  const pts = (c?.points || []).map((p) => [Number(p[0]), Number(p[1])]).filter((p) => p[0] > 0 && p[1] > 0 && Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < pts.length; i++) if (pts[i][0] === pts[i - 1][0] || pts[i][1] < pts[i - 1][1]) return null;   // strictly rising units, never falling demand
  if (pts.length < 2) return null;
  return { ...(CURVE_KEYS.includes(c.key) ? { key: c.key } : {}), label: String(c.label || 'Typed curve').slice(0, 120), unit: c.unit === 'lps' ? 'lps' : 'gpm', example: !!c.example, points: pts };
}
/** Demand (m³/s) for `fu` fixture units: log–log interpolation; below the first point in proportion; above the last by the last slope (`beyond` = true). */
export function demandFor(fu, curve = DEFAULT_CURVE) {
  const c = cleanCurve(curve) || DEFAULT_CURVE, k = c.unit === 'lps' ? 0.001 : GPM, P = c.points;
  if (!(fu > 0)) return { q: 0, beyond: false };
  if (fu <= P[0][0]) return { q: P[0][1] * k * (fu / P[0][0]), beyond: false };
  let i = P.findIndex((p) => p[0] >= fu);
  const beyond = i < 0;
  if (beyond) i = P.length - 1;
  const [x0, y0] = P[i - 1], [x1, y1] = P[i];
  const s = Math.log(y1 / y0) / Math.log(x1 / x0);
  return { q: y0 * (fu / x0) ** s * k, beyond };
}

// ---------------------------------------------------------------------------------------------------- fittings
/** Loss coefficients K for water pipe fittings — typical rounded published figures, labelled defaults. */
export const PIPE_K = { elbow90: 0.9, tee_run: 0.6, tee_branch: 1.8, gate: 0.2, ball: 0.1, globe: 10, check: 2.5, reducer: 0.3 };
/** Loss coefficients C for duct fittings (smooth radius elbows, branch takeoffs) — rounded, labelled defaults; ASHRAE's duct fitting database is not reproduced. */
export const DUCT_C = { elbow90: 0.25, elbow90_round: 0.2, tee_run: 0.1, tee_branch: 0.8, transition: 0.15 };
/** MW.1247: loss coefficients of a FULLY OPEN damper in a duct, on the velocity pressure of its run. Rounded typical values after the published
 *  handbook figures for open butterfly and curtain fire dampers (ASHRAE Handbook, Fundamentals, the Duct Design chapter, duct fittings); labeled
 *  defaults, no maker's table. A manufacturer's family has no usual value: it counts nothing until one is typed. */
export const DAMPER_K = { 'damper-volume': 0.2, 'damper-fire': 0.15 };
/** THE loss of a run's in-line parts at velocity V (m/s): a typed pressure wins, else typed or usual coefficient × velocity pressure.
 *  → [{ kind, fam, index, run, pa, k, typed: 'pa' | 'k' | null, noValue }] */
export function inlineLosses(parts, V, rho = AIR.rho) {
  return (parts || []).map((v) => {
    const base = { kind: v.kind, fam: v.fam || null, index: v.index, run: v.run };
    if (Number.isFinite(v.lossPa)) return { ...base, pa: v.lossPa, k: null, typed: 'pa', noValue: false };
    const k = Number.isFinite(v.lossK) ? v.lossK : DAMPER_K[v.kind];
    return Number.isFinite(k) ? { ...base, pa: k * rho * V * V / 2, k, typed: Number.isFinite(v.lossK) ? 'k' : null, noValue: false } : { ...base, pa: 0, k: null, typed: null, noValue: true };
  });
}
/** MW.1247: what makes up the fan pressure along the critical path: friction, fittings, each in-line part, the typed equipment loss, and the
 *  terminal's own pressure when it is counted. → [{ what: 'friction'|'fittings'|'inline'|'equip'|'terminal', pa, kind?, fam?, typed?, noValue? }] */
export function criticalLosses(res) {
  const c = res.critical;
  if (!c) return [];
  const segs = new Map(res.segs.map((s) => [s.id, s])), path = c.path.map((id) => segs.get(id));
  const sum = (f) => path.reduce((a, s) => a + f(s), 0);
  const equip = Number(res.opts?.equipDp) || 0;
  return [{ what: 'friction', pa: sum((s) => s.friction * 1) }, { what: 'fittings', pa: sum((s) => s.fittings) },
    ...path.flatMap((s) => (s.inline || []).map((p) => ({ what: 'inline', ...p }))),
    ...(equip > 0 ? [{ what: 'equip', pa: equip }] : []), ...(res.termIncluded ? [{ what: 'terminal', pa: res.critTermPa }] : [])];
}
const bendK = (K90, deg) => K90 * Math.min(1.5, Math.max(0, deg / 90));

/** Pressure (Pa) lost in the fittings of one segment: its bends, valves and the junction it leaves (a tee branch when it is not the biggest child). */
export function fittingLoss(seg, V, rho, K, branchOf, round) {
  let k = 0;
  for (const a of seg.bends || []) if (a > 15) k += bendK(round ? (K.elbow90_round ?? K.elbow90) : K.elbow90, a);
  for (const v of seg.valves || []) k += K[v] ?? 0;
  if (branchOf) k += branchOf === 'branch' ? K.tee_branch : K.tee_run;
  return k * rho * V * V / 2;
}
/** For each seg: 'run' | 'branch' | null — at a junction the child carrying the most is the run, the others branch. */
export function junctions(tree, flow) {
  const out = new Map();
  for (const [node, kids] of tree.children) {
    if (kids.length < 2) continue;
    const big = kids.reduce((m, id) => (flow.get(id) > flow.get(m) ? id : m), kids[0]);
    for (const id of kids) out.set(id, id === big ? 'run' : 'branch');
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- supply pipes
/**
 * analyzePipes({ graph, source, loads, curve, catalogFor, opts }) → { segs, loads, problems-ready data }
 *   graph: from graphFromRuns; source: node id; loads: [{ key, node, fu?, lps? (fixed flow), label }]
 *   segment attributes come from `runAttrs[runId]` = { mat, idMm (current inside diameter), od, sizes: [{ key, idMm }] smallest first, label, epsMm? }
 *     epsMm (0.9.1): the pipe's absolute roughness in mm when its own spec gives one — that run's friction is then Darcy–Weisbach with the
 *     Colebrook factor at that roughness (darcyWater) instead of Hazen–Williams; each segment says which (`method`)
 *   opts: { vmax (m/s, 2.4 default), rateMax (kPa/m, none), C (by mat), eps, availKpa (pressure at the source), minKpa (needed at the fixture) }
 */
export function analyzePipes({ graph, source, loads, runAttrs, curve = DEFAULT_CURVE, opts = {} }) {
  const o = { vmax: 2.4, rateMax: 0, K: PIPE_K, ...opts };
  const tree = buildTree(graph.segs, source);
  const fuAt = new Map(), fixedAt = new Map();
  for (const l of loads) { if (l.fu > 0) fuAt.set(l.node, (fuAt.get(l.node) || 0) + l.fu); if (l.lps > 0) fixedAt.set(l.node, (fixedAt.get(l.node) || 0) + l.lps / 1000); }
  const fu = accumulate(tree, fuAt), fixed = accumulate(tree, fixedAt);
  const flow = new Map(), beyond = [];
  for (const id of tree.order) { const d = demandFor(fu.get(id) || 0, curve); flow.set(id, d.q + (fixed.get(id) || 0)); if (d.beyond) beyond.push(id); }
  const jn = junctions(tree, flow);
  const segs = new Map();
  for (const id of tree.order) {
    const s = tree.segOf.get(id), a = runAttrs[s.run] || {};
    const Q = flow.get(id), C = o.C?.[a.mat] ?? HW_C[a.mat] ?? HW_C.default, D = (a.idMm || 0) / 1000;
    const eps = Number.isFinite(a.epsMm) && a.epsMm !== null ? a.epsMm / 1000 : null;
    const rateOf = (q, d) => (eps !== null ? darcyWater(q, d, eps) : hazenWilliams(q, d, C));
    const V = velocity(Q, D), rate = rateOf(Q, D);
    let need = null;
    for (const z of a.sizes || []) { const d = z.idMm / 1000; if (velocity(Q, d) <= o.vmax + 1e-9 && (!o.rateMax || rateOf(Q, d) / 1000 <= o.rateMax + 1e-12)) { need = z; break; } }
    const fit = D > 0 ? fittingLoss(s, V, WATER.rho, o.K, jn.get(id) || null, true) : 0;
    const dp = rate * s.length + fit + WATER.rho * G * s.dz;     // friction + fittings + static (up is a cost)
    segs.set(id, { id, run: s.run, a: s.a, b: s.b, length: s.length, dz: s.dz, fu: fu.get(id) || 0, flow: Q, V, rate, C, D, method: eps !== null ? 'darcy' : 'hazen-williams', epsMm: eps !== null ? a.epsMm : null, friction: rate * s.length, fittings: fit, static: WATER.rho * G * s.dz, dp, size: a.label || '', need: need ? need.key : null, needMm: need ? need.idMm : null,
      status: !(D > 0) ? 'nosize' : need === null ? 'toobig' : (need.idMm > a.idMm + 1e-9 ? 'small' : 'ok'), beyond: beyond.includes(id) });
  }
  // pressure from the source to every load
  const out = [];
  for (const l of loads) {
    const path = pathTo(tree, l.node);
    if (!path.length && l.node !== source) { out.push({ ...l, reached: false }); continue; }
    let dp = 0; for (const id of path) dp += segs.get(id).dp;
    const left = o.availKpa != null ? o.availKpa - dp / 1000 : null;
    out.push({ ...l, reached: true, path, dpKpa: dp / 1000, leftKpa: left, short: o.minKpa != null && left != null ? left < o.minKpa : false });
  }
  const worst = out.filter((x) => x.reached).reduce((m, x) => (!m || x.dpKpa > m.dpKpa ? x : m), null);
  return { tree, segs: [...segs.values()], loads: out, worst, cycles: tree.cycles, unreached: tree.unreached, curve: cleanCurve(curve) || DEFAULT_CURVE, opts: o };
}

// ---------------------------------------------------------------------------------------------------- duct networks
/**
 * analyzeDucts({ graph, source, terminals, runAttrs, opts }) → per-segment flow, velocity, friction, fitting loss, needed size (equal friction or
 *   velocity), the path totals, the critical path, the damper excess at each terminal and the fan's required total pressure.
 *   terminals: [{ key, node, lps, label }]   runAttrs[run] = { shape, wMm, hMm, mat ('galv'), label }
 *   opts: { method: 'friction' | 'velocity', rate (Pa/m), vmax (m/s), equipDp (Pa, coils/filters typed by the person), C: duct fitting table }
 */
export function analyzeDucts({ graph, source, terminals, runAttrs, opts = {} }) {
  const o = { method: 'friction', rate: 0.8, vmax: 7.5, equipDp: 0, C: DUCT_C, maxAspect: 4, ...opts };
  const tree = buildTree(graph.segs, source);
  const loadAt = new Map();
  for (const t of terminals) loadAt.set(t.node, (loadAt.get(t.node) || 0) + t.lps / 1000);
  const flow = accumulate(tree, loadAt), jn = junctions(tree, flow);
  const segs = new Map();
  for (const id of tree.order) {
    const s = tree.segOf.get(id), a = runAttrs[s.run] || {}, Q = flow.get(id) || 0, mat = a.mat || 'galv';
    const w = (a.wMm || 0) / 1000, h = (a.shape === 'round' ? a.wMm : a.hMm || 0) / 1000;
    let V = 0, rate = 0, de = 0, area = 0;
    if (w > 0 && h > 0 && Q > 0) { const L = sectionLoss({ q: Q * 1000, shape: a.shape || 'rect', w: w * 1000, h: h * 1000, u: 'mm', mat }); V = L.V; rate = L.rate; de = L.de / 1000; area = section(a.shape || 'rect', w, h).area; }
    const fit = V > 0 ? fittingLoss(s, V, AIR.rho, { ...o.C, elbow90: o.C.elbow90, tee_run: o.C.tee_run, tee_branch: o.C.tee_branch }, jn.get(id) || null, a.shape === 'round') : 0;
    // needed size: the equal-friction round diameter, or the diameter at the velocity limit — in round equivalents
    let needDe = null;
    if (Q > 0) needDe = o.method === 'velocity' ? Math.sqrt(4 * Q / (Math.PI * o.vmax)) : diameterAtRate(Q, o.rate, ROUGHNESS[mat] ?? ROUGHNESS.galv);
    const aspect = a.shape === 'round' || !(w && h) ? 1 : Math.max(w, h) / Math.min(w, h);
    const inline = s.inline?.length ? inlineLosses(s.inline, V) : null;   // MW.1247
    const dp = rate * s.length + fit + (inline ? inline.reduce((n, p) => n + p.pa, 0) : 0);     // ducts: static head cancels in air at building heights (stack effect is ignored, said in the help)
    segs.set(id, { ...(inline ? { inline } : {}), id, run: s.run, a: s.a, b: s.b, length: s.length, flow: Q, V, rate, de, friction: rate * s.length, fittings: fit, dp, size: a.label || '', needDeMm: needDe ? needDe * 1000 : null, aspect,
      status: !(w > 0) ? 'nosize' : Q <= 0 ? 'noflow' : needDe && de < needDe * 0.98 ? 'small' : (o.method === 'velocity' ? V > o.vmax * 1.02 : rate > o.rate * 1.1) ? 'fast' : 'ok', aspectHigh: aspect > o.maxAspect });
  }
  const res = [];
  for (const t of terminals) {
    const path = pathTo(tree, t.node);
    if (!path.length && t.node !== source) { res.push({ ...t, reached: false }); continue; }
    let dp = 0; for (const id of path) dp += segs.get(id).dp;
    res.push({ ...t, reached: true, path, dp });
  }
  // MW.1247: a terminal may carry its own pressure (termPa); the others take opts.termDpPa (the fan fold's value). Without any own pressure nothing changes.
  const own = res.some((r) => r.reached && Number.isFinite(r.termPa));
  const termOf = (r) => (own ? (Number.isFinite(r.termPa) ? r.termPa : Number(o.termDpPa) || 0) : 0);
  const crit = res.filter((r) => r.reached).reduce((m, r) => (!m || r.dp + termOf(r) > m.dp + termOf(m) ? r : m), null);
  for (const r of res) if (r.reached && crit) r.damperPa = crit.dp + termOf(crit) - (r.dp + termOf(r));    // pressure the balancing damper must take up
  return { tree, segs: [...segs.values()], terminals: res, critical: crit, fanPa: crit ? crit.dp + termOf(crit) + (o.equipDp || 0) : 0, ...(own && crit ? { termIncluded: true, critTermPa: termOf(crit) } : {}), cycles: tree.cycles, unreached: tree.unreached, opts: o };
}
/** The round diameter (m) giving `rate` Pa/m at Q — sizing.js bisection. */
function diameterAtRate(Q, rate, eps) {
  let lo = Math.log(0.01), hi = Math.log(5);
  if (roundLoss(Q, 5, eps).rate > rate) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (roundLoss(Q, Math.exp(m), eps).rate > rate) lo = m; else hi = m; }
  return Math.exp(hi);
}

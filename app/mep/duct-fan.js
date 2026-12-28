/* SPDX-License-Identifier: Apache-2.0 */
/**
 * duct-fan.js — the fan's working point against a typed fan curve, and the balancing table of a duct network (FX.1215, key bf-fan-point).
 * DOM-free, SI inside (L/s, Pa, W, m³/s for the network). Clean room: published methods only, written here.
 *
 *   FAN CURVE (typed). Airflow q (L/s) against total pressure p (Pa), the way a maker prints a curve: points, or one duty point plus the
 *   shut-off pressure (the way CivilCraft's pump curve is typed). Three ways to read what was typed:
 *     duty + shut-off   p = p0 - r q^2, through the shut-off p0 and the duty point (q1, p1): r = (p0 - p1) / q1^2. The square law is the
 *                       usual first approximation of the working range of a fan (ASHRAE Handbook, HVAC Systems and Equipment, "Fans"
 *                       chapter, fan performance curves; Idelchik / Bleier fan texts draw the same shape). It ends where p = 0 (free delivery).
 *     three points      the parabola through them (Lagrange form), exact at the three.
 *     four or more      a shape-preserving piecewise cubic through the points: F. N. Fritsch and R. E. Carlson, "Monotone piecewise cubic
 *                       interpolation", SIAM J. Numer. Anal. 17 (1980) 238-246, the slope rule for uneven spacing. It never overshoots the
 *                       typed points, so a stall dip typed in stays a dip. Nothing is extrapolated: the curve ends at the last point.
 *
 *   SYSTEM CURVE. Total pressure of a duct system grows with the square of the flow: p = k q^2 (ASHRAE Handbook, Fundamentals, "Duct Design",
 *   and HVAC Systems and Equipment, "Fans", system curves and the fan laws' companion square law), fitted through the one point the network
 *   gives: the design airflow and the fan pressure the critical path needs (flow.js analyzeDucts `fanPa`). Friction in rough ducts goes with
 *   q^1.8 to 2, fittings with q^2: the square law is the standard simplification and is said so on screen.
 *
 *   WORKING POINT. Where the two curves meet; when the system curve crosses the fan curve more than once (a dip in the fan curve), the
 *   crossing at the highest airflow, the stable one right of the peak. Shaft power  W = q p / eta  and specific fan power SFP = W / q
 *   (= p / eta, W per L/s; EN 13779 / EN 16798-3 define SFP as electric power over airflow, kW per m³/s, the same number): total pressure
 *   and the total efficiency the person types (a typed number, never a default).
 *
 *   BALANCING. The duct network of analyzeDucts is a tree. Every piece (and the equipment drop, and the terminal's own drop when typed) is
 *   given a square-law resistance R = dp / q^2 fitted at its design point (exact there). With every damper open, branches in parallel split
 *   the pressure they share: q_i = sqrt(dp / R_i); in series resistances add; parallel conductances 1/sqrt(R) add
 *   (the series / parallel rules for square-law resistances: ASHRAE Handbook, Fundamentals, "Duct Design", duct system analysis and the
 *   Hardy Cross / branch-flow practice of the same chapter). The fan's curve then fixes the total. The damper each terminal needs at design
 *   is the pressure the critical (index) path has over that terminal's path: flow.js `damperPa`.
 */

const N_SAMPLES = 240;
const num = (x) => (typeof x === 'number' ? x : Number(x));

/** What a person typed → a clean fan definition { points: [[q, p]…] (q rising), shutoffPa, effPct }, or { error }. */
export function cleanFan(f) {
  if (!f || typeof f !== 'object') return { error: 'fan.few' };
  let pts = (Array.isArray(f.points) ? f.points : []).slice(0, 60).map((p) => [num(p?.[0]), num(p?.[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] >= 0 && p[1] >= 0 && p[0] <= 1e7 && p[1] <= 1e6);
  pts.sort((a, b) => a[0] - b[0]);
  const shut = Math.max(0, Math.min(1e6, num(f.shutoffPa) || 0));
  if (shut > 0 && !pts.some((p) => p[0] === 0)) pts.unshift([0, shut]);
  const eff = Math.max(0, Math.min(100, num(f.effPct) || 0));
  for (let i = 1; i < pts.length; i++) if (pts[i][0] === pts[i - 1][0]) return { error: 'fan.order' };
  if (pts.length < 2) return { error: 'fan.few' };
  if (pts.length === 2 && !(pts[0][0] === 0)) return { error: 'fan.few' };      // two points, none of them the shut-off
  if (pts.length === 2 && !(pts[0][1] > pts[1][1])) return { error: 'fan.rise' };
  if (pts.length > 2 && pts[pts.length - 1][1] >= Math.max(...pts.map((p) => p[1]))) return { error: 'fan.rise' };   // the curve must end lower than its top
  if (!pts.some((p) => p[1] > 0)) return { error: 'fan.few' };
  return { points: pts, shutoffPa: shut, effPct: eff };
}

/** The curve as a function: { p(q), qMin, qMax, kind, peak: { q, p } } or null when `fan` is not clean. */
export function fanCurve(fan) {
  const c = fan && fan.points ? fan : cleanFan(fan);
  if (!c || c.error) return null;
  const P = c.points;
  let f, kind, qMin = P[0][0], qMax = P[P.length - 1][0];
  if (P.length === 2) {                                      // shut-off + the duty point: p = p0 - r q^2
    const [, p0] = P[0], [q1, p1] = P[1], r = (p0 - p1) / (q1 * q1);
    kind = 'duty'; qMin = 0; qMax = r > 0 ? Math.sqrt(p0 / r) : q1;
    f = (q) => Math.max(0, p0 - r * q * q);
  } else if (P.length === 3) {                               // the parabola through three points (Lagrange)
    kind = 'parabola';
    const [[x0, y0], [x1, y1], [x2, y2]] = P;
    f = (q) => y0 * (q - x1) * (q - x2) / ((x0 - x1) * (x0 - x2)) + y1 * (q - x0) * (q - x2) / ((x1 - x0) * (x1 - x2)) + y2 * (q - x0) * (q - x1) / ((x2 - x0) * (x2 - x1));
  } else {                                                   // Fritsch–Carlson piecewise cubic
    kind = 'pchip';
    const n = P.length, h = [], d = [];
    for (let i = 0; i < n - 1; i++) { h.push(P[i + 1][0] - P[i][0]); d.push((P[i + 1][1] - P[i][1]) / h[i]); }
    const m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    const end = (h0, h1, d0, d1) => {                       // the three-point end slope, kept shape-preserving
      let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
      if (s * d0 <= 0) s = 0; else if (d0 * d1 <= 0 && Math.abs(s) > 3 * Math.abs(d0)) s = 3 * d0;
      return s;
    };
    m[0] = end(h[0], h[1], d[0], d[1]); m[n - 1] = end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    f = (q) => {
      let i = 0; while (i < n - 2 && q > P[i + 1][0]) i++;
      const t = (q - P[i][0]) / h[i], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h[i] * m[i + 1];
    };
  }
  const p = (q) => Math.max(0, f(q));
  let peak = { q: qMin, p: p(qMin) };
  for (let i = 0; i <= N_SAMPLES; i++) { const q = qMin + (qMax - qMin) * i / N_SAMPLES, v = p(q); if (v > peak.p + 1e-9) peak = { q, p: v }; }
  return { p, qMin, qMax, kind, peak, points: P };
}

/** The meeting of the fan curve and the square-law system curve p = k q² (k in Pa per (L/s)²).
 *  → { status: 'ok' | 'beyond' | 'short', q, p } ; 'beyond': the curve still lies above the system at its last point (the system needs more air than
 *  the curve was typed for); 'short': the fan curve lies under the system curve over the whole typed range (the fan cannot reach the system). */
export function meet(curve, k) {
  const g = (q) => curve.p(q) - k * q * q;
  if (g(curve.qMax) > 1e-9) return { status: 'beyond', q: curve.qMax, p: curve.p(curve.qMax) };
  let hi = curve.qMax, lo = null;
  for (let i = N_SAMPLES - 1; i >= 0; i--) { const q = curve.qMin + (curve.qMax - curve.qMin) * i / N_SAMPLES; if (g(q) >= 0) { lo = q; break; } hi = q; }
  if (lo === null) return { status: 'short', q: curve.qMin, p: curve.p(curve.qMin) };
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (g(m) >= 0) lo = m; else hi = m; }
  const q = (lo + hi) / 2;
  return { status: 'ok', q, p: curve.p(q) };
}

/**
 * workingPoint(fan, design) → the whole answer for the pane, the assistant and the Problems.
 *   fan: what was typed (cleanFan input);   design: { qLps, pPa } = the design airflow and the fan pressure the network needs.
 *   → { ok, key?, kind, status, q, p, pct, leftOfPeak, shaftW, sfp, k, curve, chart: { fan: [[q, p]…], system: [[q, p]…], point } }
 */
export function workingPoint(fan, design) {
  const c = cleanFan(fan);
  if (c.error) return { ok: false, key: c.error };
  const curve = fanCurve(c);
  if (!curve) return { ok: false, key: 'fan.few' };
  if (!(design?.qLps > 0) || !(design?.pPa > 0)) return { ok: false, key: 'fan.nodesign' };
  const k = design.pPa / (design.qLps * design.qLps);
  const m = meet(curve, k);
  const eff = c.effPct > 0 ? c.effPct / 100 : 0;
  const leftOfPeak = m.status === 'ok' && curve.kind !== 'duty' && curve.peak.q > 0 && m.q < curve.peak.q - 1e-9 && curve.peak.p > curve.p(curve.qMin) + 1e-9;
  const shaftW = m.status === 'ok' && eff ? (m.q / 1000) * m.p / eff : null;
  const sfp = shaftW != null ? shaftW / m.q : null;
  const top = Math.max(curve.qMax, design.qLps * 1.1) * 1.05;
  const fanLine = [], sys = [];
  for (let i = 0; i <= 60; i++) {
    const q = top * i / 60;
    if (q >= curve.qMin - 1e-9 && q <= curve.qMax + 1e-9) fanLine.push([q, curve.p(q)]);
    sys.push([q, k * q * q]);
  }
  return { ok: true, kind: curve.kind, status: m.status, q: m.q, p: m.p, pct: m.q / design.qLps * 100, leftOfPeak, shaftW, sfp, k, curve, effPct: c.effPct,
    design: { qLps: design.qLps, pPa: design.pPa }, chart: { fan: fanLine, system: sys, point: m.status === 'ok' ? [m.q, m.p] : null, top } };
}

/**
 * compareFans(list, design) → several typed fans read against the SAME duct system, side by side (each row is workingPoint's answer for that fan).
 *   list: [{ name, points, shutoffPa, effPct }…]   design: { qLps, pPa }
 *   → { rows: [{ name, ok, key?, status, q, p, pct, short, leftOfPeak, shaftW, sfp }], best, chart: { fans: [{ name, points }…], system, top } }
 *   best: the index of the row that meets the system, is not left of its peak and reaches the design airflow with the least to spare; -1 when none does.
 */
export function compareFans(list, design) {
  const fans = Array.isArray(list) ? list.slice(0, 6) : [];
  const wps = fans.map((f) => workingPoint(f, design));
  const rows = wps.map((w, i) => {
    const name = String(fans[i]?.name ?? '');
    if (!w.ok) return { name, ok: false, key: w.key, status: 'error', q: null, p: null, pct: null, short: false, leftOfPeak: false, shaftW: null, sfp: null };
    return { name, ok: true, status: w.status, q: w.q, p: w.p, pct: w.pct, short: w.status === 'ok' && w.pct < 100 - 1e-9, leftOfPeak: w.leftOfPeak, shaftW: w.shaftW, sfp: w.sfp };
  });
  let best = -1;
  rows.forEach((r, i) => { if (r.ok && r.status === 'ok' && !r.leftOfPeak && r.pct >= 100 - 1e-9 && (best < 0 || r.pct < rows[best].pct)) best = i; });
  const good = wps.filter((w) => w.ok);
  const top = good.length ? Math.max(...good.map((w) => w.chart.top)) : 0;
  const lines = wps.map((w, i) => {
    if (!w.ok) return { name: rows[i].name, points: [] };
    const pts = [];
    for (let j = 0; j <= 60; j++) { const q = top * j / 60; if (q >= w.curve.qMin - 1e-9 && q <= w.curve.qMax + 1e-9) pts.push([q, w.curve.p(q)]); }
    return { name: rows[i].name, points: pts };
  });
  let system = [];
  if (good.length) { const k = good[0].k; for (let j = 0; j <= 60; j++) { const q = top * j / 60; system.push([q, k * q * q]); } }
  return { rows, best, design: good[0]?.design ?? null, chart: { fans: lines, system, top } };
}

// ---------------------------------------------------------------------------------------------------- the balancing table
const RMIN = 1e-12;
const cond = (R) => (R === Infinity ? 0 : 1 / Math.sqrt(Math.max(R, RMIN)));
const parallel = (list) => { let g = 0; for (const R of list) g += cond(R); return g > 0 ? 1 / (g * g) : Infinity; };

/**
 * balance(res, { fan?, termDpPa? }) → the table. `res` is the analyzeDucts result (tree, segs, terminals, critical, opts.equipDp).
 *   fan: the typed fan (cleanFan input) → the flows with every damper open are read from the fan's curve; none → the fan is taken to give the design
 *   total airflow, said in `fanAssumed`.   termDpPa: the pressure the terminal itself takes at its design airflow (0: a free outlet).
 *   rows (index run first, then by the damper each needs): { key, label, designLps, pathPa, damperPa, openLps, openPct, openDamperPa }
 */
export function balance(res, o = {}) {
  const tree = res.tree, segs = new Map(res.segs.map((s) => [s.id, s]));
  const reached = res.terminals.filter((t) => t.reached !== false && t.lps > 0);
  if (!reached.length || !res.critical) return { ok: false, key: 'bal.none' };
  const termDp = Math.max(0, Number(o.termDpPa) || 0);
  const qTotal = reached.reduce((s, t) => s + t.lps / 1000, 0);                      // m³/s
  const equipDp = Math.max(0, Number(res.opts?.equipDp) || 0);
  const Rseg = (id) => { const s = segs.get(id); return s && s.flow > 0 && s.dp > 0 ? s.dp / (s.flow * s.flow) : 0; };
  const termOf = (t) => (Number.isFinite(t.termPa) ? t.termPa : termDp);                // MW.1247: a terminal's own pressure replaces the typed default
  const ownTerm = reached.filter((t) => Number.isFinite(t.termPa)).length;
  const critTot = ownTerm ? Math.max(...reached.map((t) => t.dp + termOf(t))) : 0;
  const volPa = (t) => (t.path || []).reduce((a, id) => a + (segs.get(id)?.inline || []).filter((p) => p.kind === 'damper-volume').reduce((n, p) => n + p.pa, 0), 0);
  const Rterm = (t) => (termOf(t) > 0 ? termOf(t) / ((t.lps / 1000) ** 2) : 0);
  const termsAt = new Map();
  for (const t of reached) { if (!termsAt.has(t.node)) termsAt.set(t.node, []); termsAt.get(t.node).push(t); }
  // the equivalent resistance below a node and below a piece, worked from the leaves up (memo: the tree is walked once)
  const memoNode = new Map(), memoSeg = new Map();
  const branchesAt = (n) => [...(termsAt.get(n) || []).map((t) => ({ term: t, R: Rterm(t) })), ...(tree.children.get(n) || []).map((id) => ({ seg: id, R: Rsub(id) }))];
  function Rnode(n) { if (memoNode.has(n)) return memoNode.get(n); const v = parallel(branchesAt(n).map((b) => b.R)); memoNode.set(n, v); return v; }
  function Rsub(id) { if (memoSeg.has(id)) return memoSeg.get(id); const s = tree.segOf.get(id), v = Rseg(id) + Rnode(s.b); memoSeg.set(id, v); return v; }
  const Rnet = Rnode(tree.root) + (equipDp > 0 ? equipDp / (qTotal * qTotal) : 0);
  if (!Number.isFinite(Rnet)) return { ok: false, key: 'bal.none' };
  // the total airflow with every damper open
  let qOpen = qTotal, fanAssumed = true, status = 'ok', openPa = null;
  if (o.fan) {
    const curve = fanCurve(o.fan);
    if (curve) {
      const m = meet(curve, Rnet * 1e-6);                                              // Pa per (L/s)²
      status = m.status; qOpen = m.q / 1000; fanAssumed = false; openPa = m.p;
    }
  }
  if (openPa == null) openPa = Rnet * qOpen * qOpen;
  // share the pressure down the tree
  const open = new Map();
  const share = (n, Qn, P) => {                                  // Qn: the airflow arriving at node n, P: the pressure it has to spend below n
    const list = branchesAt(n), G = list.reduce((g, x) => g + cond(x.R), 0);
    for (const b of list) {
      const q = G > 0 ? Qn * cond(b.R) / G : 0;
      if (b.term) { open.set(b.term.key, { q, p: P }); continue; }
      share(tree.segOf.get(b.seg).b, q, Math.max(0, P - Rseg(b.seg) * q * q));
    }
  };
  const Pnode = openPa - (equipDp > 0 ? (equipDp / (qTotal * qTotal)) * qOpen * qOpen : 0);
  share(tree.root, qOpen, Math.max(0, Pnode));
  const rows = res.terminals.filter((t) => t.reached !== false).map((t) => {
    const o2 = open.get(t.key), q = o2 ? o2.q * 1000 : 0;
    return { key: t.key, label: t.label || t.key, designLps: t.lps, pathPa: t.dp, damperPa: Math.max(0, ownTerm && t.reached !== false ? critTot - (t.dp + termOf(t)) : t.damperPa || 0), ...(volPa(t) > 0 ? { ownOpenPa: volPa(t) } : {}), openLps: q, openPct: t.lps > 0 ? q / t.lps * 100 : null,
      openDamperPa: o2 ? Math.max(0, o2.p - (termOf(t) > 0 ? Rterm(t) * o2.q * o2.q : 0)) : null };
  });
  rows.sort((a, b) => a.damperPa - b.damperPa || a.key.localeCompare(b.key));
  return { ok: true, rows, index: rows[0]?.key ?? null, designTotalLps: qTotal * 1000, openTotalLps: qOpen * 1000, openPa, status, fanAssumed, termDpPa: termDp, ...(ownTerm ? { ownTerm } : {}), ...(rows.some((r) => r.ownOpenPa) ? { damperLoss: true } : {}),
    unreached: res.terminals.filter((t) => t.reached === false).map((t) => t.label || t.key) };
}

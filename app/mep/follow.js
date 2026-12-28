/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/follow.js — what a run does when equipment moves (FX.813). DOM-free: mep-model.js regenMep calls it, bin/test-bimcraft.mjs
 * --autoroute runs it. A run end fixed to a port goes where the port now is (that always worked); this keeps the REST of the network
 * joined and square to it:
 *   - the run's own corners stretch: a leg keeps its direction, so the corners after the moved end shift sideways by what is
 *     across that leg (the leg itself just gets longer or shorter);
 *   - a run that ends on the next run's start (a main in pieces) is moved the same way, and so on down the main;
 *   - a branch whose end sits on a leg of a stretched run (a tee) goes along with that leg, and its own corners stretch in turn;
 *   - an end fixed to ANOTHER port (a diffuser) stays; when the stretch leaves it off the line of its last leg, a two-corner
 *     jog is put into that leg (half way along it) so the run still arrives square.
 * Nothing is guessed when it cannot be done (a leg that would reverse, a last leg too short for a jog): `follow` returns null and
 * the caller moves the ends only, as before.
 *
 *   follow(runs, moves) → Set of runs whose points changed | null
 *     runs  [{ guid, kind, points: [[x, y, z]…], ends: [fixed | null, fixed | null] }] (points are edited in place)
 *     moves [{ run, end: 0 | 1, to: [x, y, z] }]   a fixed end's new place
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const near0 = (a, e = 0.05) => len(a) < e;
const JOG_MIN = 600;   // a last leg shorter than this (after the stretch) is not given a jog

export function follow(runs, moves, { tol = 2, margin = 50, check = null } = {}) {
  const orig = new Map(runs.map((r) => [r, r.points.map((p) => p.slice())]));
  const touched = new Set(), done = new Set(), snapshot = new Map(runs.map((r) => [r, r.points]));
  let fail = false, skew = false;   // skew: no jog; a fixed end that is off the line of its last leg is reached by a slanted leg
  // the jog's leg and place, tried per run: a run the host's layout refuses (check(runs) → its guid, or null when all is well) gets its jog elsewhere
  const FR = [0.5, 0.6, 0.65, 0.7, 0.4, 0.3, 0.75, 0.8, 0.2, 0.55, 0.67, 0.62], PL = [0, 1, 2].flatMap((rank) => FR.map((frac) => ({ rank, frac }))), tries = new Map(), parent = new Map();
  // (a run with a slope is stored level: its fall is added when it is drawn, so a tee on it is looked for in plan, within a storey's fall)
  const onLeg = (a, b, q, sloped) => { const u = unit(sub(b, a)), t = dot(sub(q, a), u), e = sub(q, add(a, mul(u, t))); return t > 1 && t < len(sub(b, a)) - 1 && (sloped ? Math.hypot(e[0], e[1]) <= tol && Math.abs(e[2]) <= 300 : len(e) <= tol + 1e-6); };
  const endIdx = (r, k) => (k === 0 ? 0 : r.points.length - 1);

  /** Moves end `e` (0 | last point index) of run r by d, and carries the rest of the network with it. */
  function stretch(r, e, d) {
    if (fail || near0(d)) return;
    if (done.has(r)) { fail = true; return; }   // reached twice (a loop, or two ports of one run moved): not worked out here
    done.add(r); touched.add(r);
    const P0 = orig.get(r), fromStart = e === 0, Q = fromStart ? P0 : P0.slice().reverse(), n = Q.length;
    // 0.17 MEP.5: a free far end standing on another run's leg (a branch at a tee or wye: a condensate drain on its main) is held there as a port is
    const farPort = r.ends[fromStart ? 1 : 0], onTee = !farPort && runs.some((o) => o !== r && o.kind === r.kind && !moves.some((m) => m.run === o) && orig.get(o).some((a, j, P) => j < P.length - 1 && onLeg(a, P[j + 1], Q[n - 1], o.slope > 0 || r.slope > 0))), farFixed = farPort || onTee;
    // which way this run is tried: a far end fixed to a port always takes a jog; a joint with the next run first carries the move on
    // to it (try 0), and takes a jog itself (leaving the rest as it was) when that was not accepted
    const tryNo = tries.get(r.guid) || 0, plan = farFixed ? PL[tryNo % PL.length] : tryNo ? PL[(tryNo - 1) % PL.length] : null;
    // a run nothing else is joined to, with a free far end, is moved as it always was: that end alone, the rest where it was
    const joined = (q) => runs.some((o) => o !== r && o.kind === r.kind && [0, 1].some((k) => !o.ends[k] && len(sub(orig.get(o)[endIdx(o, k)], q)) <= tol + 1e-6));
    const onRun = runs.some((o) => o !== r && o.kind === r.kind && [0, 1].some((k) => {
      if (o.ends[k]) return false;
      const q = orig.get(o)[endIdx(o, k)];
      return Q.some((a, j) => j < n - 1 && ((s) => s > 1 && s < len(sub(Q[j + 1], a)) - 1 && len(sub(q, add(a, mul(unit(sub(Q[j + 1], a)), s)))) <= tol + 1e-6)(dot(sub(q, a), unit(sub(Q[j + 1], a))))) || len(sub(q, Q[n - 1])) <= tol + 1e-6;
    }));
    if (!farFixed && !onRun && !joined(Q[n - 1])) { const M = Q.map((q) => q.slice()); M[0] = add(Q[0], d); r.points = fromStart ? M : M.reverse(); return; }
    // the legs from the moved end inward: direction, the move at their start, what is across them
    const legs = [];
    let cur = d;
    for (let j = 0; j < n - 1; j++) {
      const v = sub(Q[j + 1], Q[j]), L = len(v);
      if (L < 1e-6) { fail = true; return; }
      const u = mul(v, 1 / L), along = dot(cur, u), side = sub(cur, mul(u, along));
      legs.push({ u, L, start: cur, along, side });
      cur = side;
    }
    // a far end fixed to another port stays put: the sideways move that is left is taken up by a jog in ONE leg, and everything after
    // that leg is left exactly as it was
    let jog = -1, best = 0;
    if (plan && !skew && !(onTee && near0(legs[n - 2].side))) {
      const cands = [];
      legs.forEach((l, j) => { if (!near0(sub(l.start, mul(l.u, l.along)), 0.5)) cands.push({ j, room: l.L - l.along }); });
      cands.sort((a, b) => b.room - a.room || b.j - a.j);
      const c = cands[Math.min(plan.rank, cands.length - 1)];
      if (c) { jog = c.j; best = c.room; }
      if (jog >= 0 && best < JOG_MIN) { if (farFixed) { fail = true; return; } jog = -1; }
      if (farFixed && jog < 0 && legs[n - 2].L - dot(legs[n - 2].start, legs[n - 2].u) < 1) { fail = true; return; }
    }
    const N = [add(Q[0], d)];
    const last = jog >= 0 ? jog : n - 2;
    for (let j = 0; j <= last && !fail; j++) {
      const l = legs[j], jogHere = j === jog, lat = jogHere ? sub(l.start, mul(l.u, l.along)) : l.side, mid = jogHere ? (l.L - l.along) * plan.frac : 0;
      // a branch standing on this leg goes with it by what is across it (on the jog's leg: only the part before the jog)
      if (!near0(lat)) {
        for (const o of runs) {
          if (o === r || o.kind !== r.kind || fail) continue;
          for (const k of [0, 1]) {
            if (o.ends[k] || done.has(o)) continue;
            const q = orig.get(o)[endIdx(o, k)], s = dot(sub(q, Q[j]), l.u);
            if (!(s > 1 && s < l.L - 1 && len(sub(q, add(Q[j], mul(l.u, s)))) <= tol + 1e-6)) continue;
            if (s < l.along + margin) { fail = true; break; }   // the moved end ran past the tee
            if (jogHere) { if (Math.abs(s - (l.along + mid)) < margin) { fail = true; break; } if (s > l.along + mid) continue; }
            parent.set(o.guid, r.guid);
            stretch(o, endIdx(o, k), lat);
          }
        }
      }
      if (jogHere) {
        const V1 = add(N[j], mul(l.u, mid));
        N.push(V1, sub(V1, lat));
        for (let q = j + 1; q < n; q++) N.push(Q[q].slice());
      } else N.push(add(Q[j + 1], l.side));
    }
    if (fail) return;
    if (!farFixed && jog < 0) {
      // the far end is free, or on the next run's start (a main in pieces): that run goes the same way
      const side = legs[n - 2].side;
      for (const o of runs) {
        if (o === r || o.kind !== r.kind || done.has(o) || fail) continue;
        for (const k of [0, 1]) if (!o.ends[k] && len(sub(orig.get(o)[endIdx(o, k)], Q[n - 1])) <= tol) { parent.set(o.guid, r.guid); stretch(o, endIdx(o, k), side); }
      }
    } else if (farFixed && jog < 0) N[N.length - 1] = Q[n - 1].slice();   // nothing across the last leg: it only got longer or shorter; the fixed end is where it was
    if (fail) return;
    const M = N.filter((q, i) => !i || len(sub(q, N[i - 1])) > 0.5);   // a leg the move shrank to nothing goes
    if (M.length < 2) { fail = true; return; }
    r.points = fromStart ? M : M.reverse();
  }

  const attempt = () => {
    for (const [r, pts] of snapshot) r.points = pts;
    touched.clear(); done.clear(); fail = false;
    for (const m of moves) {
      const i = endIdx(m.run, m.end);
      stretch(m.run, i, sub(m.to, orig.get(m.run)[i]));
      if (fail) break;
    }
    return !fail;
  };
  for (const sk of [false, true]) {
    skew = sk; tries.clear();
    for (let it = 0; it < 80; it++) {
      if (!attempt()) break;
      const bad = check ? check(runs) : null;
      if (!bad) return new Set(touched);
      if (sk) break;   // nothing else to try
      const k = (tries.get(bad) || 0) + 1;
      if (!runs.some((r) => r.guid === bad)) break;
      if (k > PL.length) {   // nothing works for this run: the run that carried the move to it takes it up instead
        const up = parent.get(bad);
        if (!up) break;
        tries.delete(bad); tries.set(up, (tries.get(up) || 0) + 1);
        if (tries.get(up) > PL.length) break;
      } else tries.set(bad, k);
    }
  }
  for (const [r, pts] of snapshot) r.points = pts;
  return null;
}

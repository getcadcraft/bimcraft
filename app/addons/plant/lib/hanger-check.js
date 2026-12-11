/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hanger-check.js — every hanger of the model with its loads and checks (FX.855). DOM-free (tested in Node). Nothing here is stored: it is worked out
 * from the runs, the supports, the hangers and the typed settings each time, so it cannot go stale.
 *
 *   SETTINGS · cleanSettings(raw)
 *   loadsOnRuns(runs, positions: Map(run guid → [{ key, s }]), settings) → Map(run guid → { mass, method, share: Map(key → N), valves, valvesUncounted })
 *   checkHanger(geom, def, loads: Map(service guid → N), settings) → the checks (see below)
 *   analyse({ runs, hangers: [{ guid, def }], supports: [FX.746 supports], settings }) → [{ guid, def, geom, check }]
 */
import { G, E_STEEL, given, unitMass, shareRun, channelProps, channelBeam, rodTension, anchorUse, postBuckling } from './hanger-calc.js';
import { build } from './hanger-geom.js';
import { runLength } from './supports.js';

export const SETTINGS = {
  gammaG: 1.35, gammaM0: 1, gammaM1: 1, gammaM2: 1.25, E: E_STEEL,
  fy: '', deflRatio: '', anchorN: '', anchorV: '', anchorName: '', connCap: '', clampCap: '', curve: 'c', K: 2,
  contents: '', insRho: '', sheetT: '', sheetRho: 7850, sheetExtra: 0, rhoPvc: '', rhoPex: '', valveKg: '',
  ductSpacing: '', maxSpacing: '', width: 2000, held: false, method: 'auto', kgm: {},
};
export function cleanSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, out = { ...SETTINGS };
  for (const k of ['gammaG', 'gammaM0', 'gammaM1', 'gammaM2', 'E', 'sheetRho', 'K', 'width']) out[k] = given(r[k]) ?? SETTINGS[k];
  for (const k of ['fy', 'deflRatio', 'anchorN', 'anchorV', 'connCap', 'clampCap', 'insRho', 'sheetT', 'rhoPvc', 'rhoPex', 'valveKg', 'ductSpacing', 'maxSpacing']) out[k] = given(r[k]) ?? '';
  out.contents = r.contents === '' || r.contents === undefined || r.contents === null || !(Number(r.contents) >= 0) ? '' : Number(r.contents);
  out.sheetExtra = Math.max(0, Number(r.sheetExtra) || 0);
  out.anchorName = typeof r.anchorName === 'string' ? r.anchorName.slice(0, 60) : '';
  out.curve = ['a0', 'a', 'b', 'c', 'd'].includes(r.curve) ? r.curve : 'c';
  out.method = ['auto', 'tributary', 'continuous'].includes(r.method) ? r.method : 'auto';
  out.held = r.held === true;
  out.kgm = r.kgm && typeof r.kgm === 'object' ? { ...r.kgm } : {};
  return out;
}

/** What each support position of each run takes (characteristic, N). Welded and brazed pipe is shared as a continuous beam, ducts half-span each side, unless the person chose one. */
export function loadsOnRuns(runs, positions, S) {
  const out = new Map();
  for (const run of runs) {
    const pos = positions.get(run.guid);
    if (!pos?.length) continue;
    const mass = unitMass(run, S), length = runLength(run.points), method = S.method === 'auto' ? (run.kind === 'pipe' ? 'continuous' : 'tributary') : S.method;
    const valves = (run.valves || []).length, vk = given(S.valveKg);
    const share = new Map();
    if (mass.kgm !== null) {
      const R = shareRun({ length, supports: pos.map((p) => p.s), w: (mass.kgm * G) / 1000, points: vk ? (run.valves || []).map((v) => ({ s: v.s, P: vk * G })) : [], held: S.held, method });
      pos.forEach((p, i) => share.set(p.key, R[i]));
    }
    out.set(run.guid, { mass, method, share, valves, valvesUncounted: !!valves && !vk });
  }
  return out;
}

const worst = (list) => list.reduce((m, v) => (v !== null && v > m ? v : m), 0);

/**
 * The checks of one hanger. loads: service guid → characteristic N (null = its weight is not known). → {
 *   total (N, characteristic, with the hanger's own channel), services [{ guid, P }], channel | null { M, W, sigma, fy, MRd, util, V, tau, tauUtil, defl, L, limit, deflUtil, from },
 *   rods [{ N (design), FtRd, util }], anchors [{ N, V, util | null }], posts [{ N, NbRd, util | null, lambda }], conn { util } | null, clamps [{ guid, util }],
 *   util (the largest), state 'ok' | 'over' | 'open', missing [codes], warnings [codes] }
 * 'open' = something could not be checked because a figure was not typed (listed in `missing`).
 */
export function checkHanger(g, def, loads, S) {
  const missing = new Set(), warnings = new Set(), out = { total: 0, services: [], channel: null, rods: [], anchors: [], posts: [], conn: null, clamps: [], util: 0 };
  const gG = S.gammaG, fy = given(S.fy), props = channelProps(def.channel);
  for (const s of g.services) {
    const P = loads.get(s.guid);
    if (P === null || P === undefined) missing.add('weight');
    else if (P < 0) warnings.add('lift');
    out.services.push({ guid: s.guid, P: P ?? null, v: s.v });
  }
  const known = out.services.filter((s) => s.P !== null).map((s) => ({ ...s, P: Math.max(0, s.P) }));
  const NRd = given(S.anchorN) ? S.anchorN * 1000 : null, VRd = given(S.anchorV) ? S.anchorV * 1000 : null;
  if (def.arr === 'rod') {   // only a single-rod hanger hangs its pipe from the clamp; on a channel the service rests on the steel
    const clampCap = given(S.clampCap);
    if (clampCap) for (const s of known) out.clamps.push({ guid: s.guid, util: (gG * s.P) / (clampCap * 1000) });
    else missing.add('clamp');
  }

  let reactions = [], own = 0;   // characteristic reactions at the rods, posts or the wall
  if (def.arr === 'rod') reactions = [known.reduce((a, s) => a + s.P, 0)];
  else {
    const { v0, v1 } = g.channel, wall = def.arr === 'wall';
    const flip = wall && g.dir < 0, x = (v) => (flip ? -v : v);   // a cantilever is fixed at x0
    const x0 = Math.min(x(v0), x(v1)), x1 = Math.max(x(v0), x(v1)), w = (props.kgm * G) / 1000;
    own = w * (x1 - x0);
    const supports = wall ? null : (g.rods.length ? g.rods : g.posts).map((r) => r.v);
    const beam = channelBeam({ x0, x1, supports, loads: known.map((s) => ({ x: x(s.v), P: s.P })), w, EI: S.E * props.Iy });
    reactions = beam.R;
    const L = wall ? x1 - x0 : supports[1] - supports[0];
    const M = gG * beam.M, V = gG * beam.V, sigma = M / props.Wy, tau = V / (2 * def.channel.h * def.channel.t);
    const MRd = fy ? (props.Wy * fy) / S.gammaM0 : null, limit = given(S.deflRatio) ? L / S.deflRatio : null;
    if (!fy) missing.add('fy');
    if (!limit) missing.add('defl');
    out.channel = { M, V, W: props.Wy, I: props.Iy, sigma, tau, fy, MRd, util: MRd ? M / MRd : null, tauUtil: fy ? tau / (fy / Math.sqrt(3) / S.gammaM0) : null,
      defl: beam.defl, L, limit, deflUtil: limit ? beam.defl / limit : null, from: props.from };
    if (wall) {
      const Md = gG * beam.fixM, Vd = gG * beam.fixV, T = Md / def.plateA, N = T / def.plateN, Va = Vd / (2 * def.plateN);
      out.wall = { M: Md, V: Vd, T };
      out.anchors = [{ N, V: Va, util: anchorUse(N, Va, NRd, VRd), count: def.plateN, where: 'top' }, { N: 0, V: Va, util: anchorUse(0, Va, NRd, VRd), count: def.plateN, where: 'bottom' }];
    }
  }
  out.total = known.reduce((a, s) => a + s.P, 0) + own;

  if (g.rods.length) {
    const rt = rodTension(def.rod, S.gammaM2);
    if (!rt) missing.add('rod');
    const conn = given(S.connCap) ? S.connCap * 1000 : null;
    for (const R of reactions) {
      if (R < -1e-6) warnings.add('uplift');
      const N = gG * Math.max(0, R);
      out.rods.push({ N, FtRd: rt?.FtRd ?? null, util: rt ? N / rt.FtRd : null });
      const per = N / def.anchors;
      out.anchors.push({ N: per, V: 0, util: anchorUse(per, 0, NRd, VRd), count: def.anchors, where: 'rod' });
    }
    if (def.arr === 'trapeze') { if (conn) out.conn = { N: Math.max(...out.rods.map((r) => r.N)), util: Math.max(...out.rods.map((r) => r.N)) / conn }; else missing.add('conn'); }
  }
  if (g.posts.length) {
    g.posts.forEach((p, i) => {
      if (reactions[i] < -1e-6) warnings.add('uplift');
      const len = p.z1 - p.z0, N = gG * (Math.max(0, reactions[i]) + (props.kgm * G * len) / 1000);
      const b = fy ? postBuckling({ A: props.A, imin: props.imin, length: len, K: S.K, fy, E: S.E, curve: S.curve, gammaM1: S.gammaM1 }) : null;
      out.posts.push({ N, NbRd: b?.NbRd ?? null, lambda: b?.lambda ?? null, util: b ? N / b.NbRd : null, length: len });
    });
  } else if (g.rods.length || def.arr === 'wall') {
    if (out.anchors.some((a) => a.util === null)) missing.add('anchor');
  }
  out.util = worst([out.channel?.util ?? null, out.channel?.tauUtil ?? null, out.channel?.deflUtil ?? null, ...out.rods.map((r) => r.util), ...out.anchors.map((a) => a.util), ...out.posts.map((p) => p.util), out.conn?.util ?? null, ...out.clamps.map((c) => c.util)]);
  out.missing = [...missing]; out.warnings = [...warnings];
  out.state = out.util > 1 + 1e-9 ? 'over' : out.missing.length || out.warnings.length ? 'open' : 'ok';
  return out;
}

/**
 * Everything at once. runs: all pipe and duct runs; hangers: [{ guid, def }]; supports: the pipe supports of FX.746 ([{ run, s, orphan }]), which take
 * their share of a run's weight as well.
 */
export function analyse({ runs, hangers, supports = [], settings }) {
  const S = cleanSettings(settings), byGuid = new Map(runs.map((r) => [r.guid, r]));
  const built = hangers.map((h) => ({ ...h, geom: build(h.def, byGuid) }));
  const positions = new Map(), add = (run, key, s) => { if (!positions.has(run)) positions.set(run, []); positions.get(run).push({ key, s }); };
  for (const h of built) if (h.geom.ok) for (const s of h.geom.services) add(s.guid, h.guid, s.s);
  supports.forEach((x, i) => { if (!x.orphan && byGuid.has(x.run)) add(x.run, 'support:' + (x.guid || i), x.s); });
  const onRuns = loadsOnRuns(runs, positions, S);
  return built.map((h) => {
    if (!h.geom.ok) return { ...h, check: null };
    const loads = new Map(h.geom.services.map((s) => [s.guid, onRuns.get(s.guid)?.mass.kgm === null ? null : onRuns.get(s.guid)?.share.get(h.guid) ?? null]));
    const check = checkHanger(h.geom, h.def, loads, S);
    const why = new Set();
    for (const s of h.geom.services) { const r = onRuns.get(s.guid); for (const m of r?.mass.missing || []) why.add(m); if (r?.valvesUncounted) check.warnings.push('valves'); }
    check.why = [...why];
    check.warnings = [...new Set(check.warnings)];
    if (h.geom.missing.length) check.warnings.push('lost');
    if (check.state === 'ok' && check.warnings.length) check.state = 'open';
    check.methods = [...new Set(h.geom.services.map((s) => onRuns.get(s.guid)?.method))];
    return { ...h, check };
  });
}

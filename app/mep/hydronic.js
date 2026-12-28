/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/hydronic.js — heating and chilled water loops sized by load (MW.1587). DOM-free, SI inside (m, m³/s, Pa); network.js gives the trees.
 * A two-pipe system is read as TWO trees from the source: the flow leg (from the source's outlet) and the return leg (to its inlet). A ring
 * (loop) in either leg has no unique flow split and there is no loop solver here, so the system is reported, never guessed.
 *
 *   solveHydronic({ system, runs, pieces, settings }) → result (plain data, tested on its own)
 *     runs:   [{ id, leg: 'flow'|'return'|'', verts (world mm), valves?, sizes: [{ key, idMm, epsMm }] smallest first, size, label, mat }]
 *     pieces: [{ id, key, name, role: 'source'|'terminal'|'pass', ports: [{ name, side: 'flow'|'return', p }], outputW, from, room,
 *              dpKpa, valveKpa, sourceW }]
 *   worked-out legs, the pipes with flow / proposed size / velocity / Pa·m, the circuits with the index run, the pump duty and the balancing list.
 *
 * Water properties: pure water at 1 atm, 0–100 °C, published values (IAPWS-95 density and heat capacity, IAPWS 2008 viscosity, as tabulated
 * in the NIST Chemistry WebBook and the CRC Handbook of Chemistry and Physics), linear between the points. No glycol.
 * Friction: Darcy–Weisbach with the Colebrook factor (mep/flow.js darcyWater). Fittings: the K values of flow.js PIPE_K. Static head cancels
 * round a closed circuit and is not counted.
 */
import { graphFromRuns, buildTree, accumulate, pathTo } from './network.js';
import { darcyWater, velocity, fittingLoss, junctions, PIPE_K } from './flow.js';

/** °C, density kg/m³, heat capacity J/(kg·K), dynamic viscosity mPa·s. */
export const WATER_TABLE = [
  [0, 999.84, 4219.9, 1.792], [10, 999.70, 4195.5, 1.306], [20, 998.21, 4184.4, 1.0016], [30, 995.65, 4180.1, 0.7972], [40, 992.22, 4179.6, 0.6527],
  [50, 988.03, 4181.5, 0.5465], [60, 983.20, 4185.0, 0.4660], [70, 977.76, 4190.2, 0.4035], [80, 971.79, 4196.9, 0.3540], [90, 965.31, 4205.3, 0.3142], [100, 958.35, 4215.7, 0.2816],
];
export function waterAt(tC) {
  const t = Math.max(0, Math.min(100, Number(tC) || 0));
  let i = 1; while (i < WATER_TABLE.length - 1 && WATER_TABLE[i][0] < t) i++;
  const a = WATER_TABLE[i - 1], b = WATER_TABLE[i], u = (t - a[0]) / (b[0] - a[0]), mix = (k) => a[k] + (b[k] - a[k]) * u;
  const rho = mix(1), cp = mix(2), mu = mix(3) / 1000;
  return { t, rho, cp, mu, nu: mu / rho };
}

export const HYDRONIC_SYSTEMS = ['hhw', 'chw'];
/** Starting values per system, all typed over by the person. Velocity limit: `vSmall` up to DN50, `vBig` above. */
export const HYDRONIC_DEFAULTS = {
  hhw: { supply: 70, ret: 50, vSmall: 1.0, vBig: 1.5, rate: 300, margin: 10 },
  chw: { supply: 6, ret: 12, vSmall: 1.0, vBig: 1.5, rate: 300, margin: 10 },
};
/** DN50 (2 in) has an inside diameter of up to about 53 mm in steel. */
export const SMALL_BORE_MM = 53;
/** Roughness (mm) used when the pipe's own spec gives none: typical published values for new pipe. */
export const DEFAULT_EPS = { steel: 0.045, copper: 0.0015, pvc: 0.007, pex: 0.007, default: 0.045 };
/** Starting pressure drops (kPa) of a piece, typed over on the piece. */
export const DROP_DEFAULTS = { radiator: [2, 5], convector: [2, 5], fancoil: [20, 0], ahu: [20, 0], manifold: [20, 0], source: [20, 0], other: [10, 0] };

export function cleanSettings(system, s = {}) {
  const d = HYDRONIC_DEFAULTS[system] || HYDRONIC_DEFAULTS.hhw, out = { ...d };
  const lim = { supply: [0, 100], ret: [0, 100], vSmall: [0.1, 10], vBig: [0.1, 10], rate: [20, 2000], margin: [0, 100] };
  for (const k of Object.keys(d)) { const x = Number(s[k]); if (s[k] !== '' && s[k] !== null && s[k] !== undefined && Number.isFinite(x) && x >= lim[k][0] && x <= lim[k][1]) out[k] = x; }
  return out;
}

const TOL = 60;
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));
const runDef = (r) => ({ id: r.id, verts: r.verts, valves: r.valves || [] });

/**
 * The leg of every run: the typed one, else worked out. From the source's outlet and a terminal's inlet the connected runs are Flow, from the
 * source's inlet and a terminal's outlet Return; a run reached by both, or by neither, stays undecided (`why`).
 */
export function workLegs(runs, pieces) {
  const points = [];
  pieces.forEach((pc, i) => pc.ports.forEach((q, j) => points.push({ key: i + '/' + j, p: q.p })));
  const graph = graphFromRuns(runs.map(runDef), points, { tol: TOL });
  const atNode = new Map();   // node → Set(run id)
  for (const s of graph.segs) for (const n of [s.a, s.b]) { if (!atNode.has(n)) atNode.set(n, new Set()); atNode.get(n).add(s.run); }
  const nodesOf = new Map();
  for (const s of graph.segs) { if (!nodesOf.has(s.run)) nodesOf.set(s.run, new Set()); nodesOf.get(s.run).add(s.a).add(s.b); }
  const byId = new Map(runs.map((r) => [r.id, r]));
  const found = new Map(runs.map((r) => [r.id, new Set()]));
  // pass-through pieces (a pump, a manifold): their ports of one side are one place
  const links = new Map();
  pieces.forEach((pc, i) => {
    if (pc.role !== 'pass') return;
    // only ports of the same side are one place (a manifold's flow bar is not its return bar)
    pc.ports.forEach((q, j) => pc.ports.forEach((q2, k) => {
      const a = graph.nodeOf[i + '/' + j], b = graph.nodeOf[i + '/' + k];
      if (a == null || b == null || a === b || q.side !== q2.side) return;
      if (!links.has(a)) links.set(a, []);
      links.get(a).push(b);
    }));
  });
  const spread = (side, seeds) => {
    const seenNode = new Set(), seenRun = new Set(), queue = [...seeds];
    while (queue.length) {
      const n = queue.shift();
      if (seenNode.has(n)) continue;
      seenNode.add(n);
      for (const m of links.get(n) || []) queue.push(m);
      for (const id of atNode.get(n) || []) {
        if (seenRun.has(id)) continue;
        seenRun.add(id);
        const typed = byId.get(id).leg;
        if (typed && typed !== side) continue;   // a run typed as the other leg stops this one
        found.get(id).add(side);
        for (const m of nodesOf.get(id)) queue.push(m);
      }
    }
  };
  for (const side of ['flow', 'return']) {
    const seeds = [];
    pieces.forEach((pc, i) => { if (pc.role !== 'pass') pc.ports.forEach((q, j) => { const n = graph.nodeOf[i + '/' + j]; if (q.side === side && n != null) seeds.push(n); }); });
    spread(side, seeds);
  }
  const legs = new Map(), undecided = [], guessed = [];
  for (const r of runs) {
    if (r.leg === 'flow' || r.leg === 'return') { legs.set(r.id, r.leg); continue; }
    const f = found.get(r.id);
    if (f.size === 1) { legs.set(r.id, [...f][0]); guessed.push(r.id); } else undecided.push({ id: r.id, why: f.size ? 'both' : 'none' });
  }
  return { legs, undecided, guessed };
}

/** The runs round a loop of a tree: the two paths to the closing segment's ends, where they differ, and that segment. */
function loopRuns(tree, graph, closing) {
  const s = graph.segs.find((x) => x.id === closing);
  const a = pathTo(tree, s.a), b = pathTo(tree, s.b);
  let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++;
  return [...a.slice(k).map((id) => tree.segOf.get(id).run), ...b.slice(k).map((id) => tree.segOf.get(id).run), s.run].filter(Boolean);
}

/** One leg's tree from the source: segments (runs) plus zero-length joints through pass-through pieces. */
function legTree(side, runs, pieces, source) {
  const points = [];
  pieces.forEach((pc, i) => pc.ports.forEach((q, j) => { if (q.side === side || q.side === 'both') points.push({ key: i + '/' + j, p: q.p }); }));
  const graph = graphFromRuns(runs.map(runDef), points, { tol: TOL });
  let joint = 0;
  pieces.forEach((pc, i) => {
    if (pc.role !== 'pass') return;
    const nodes = [...new Set(pc.ports.map((q, j) => (q.side === side || q.side === 'both' ? graph.nodeOf[i + '/' + j] : undefined)).filter((n) => n != null))];
    for (let k = 1; k < nodes.length; k++) graph.segs.push({ id: '~' + joint++, run: null, a: nodes[0], b: nodes[k], verts: [], length: 0, dz: 0, bends: [], valves: [] });
  });
  const si = pieces.indexOf(source);
  const root = source.ports.map((q, j) => (q.side === side ? graph.nodeOf[si + '/' + j] : null)).find((n) => n != null) ?? null;
  return { graph, tree: root == null ? null : buildTree(graph.segs, root), nodeOf: (pc) => { const i = pieces.indexOf(pc); return pc.ports.map((q, j) => (q.side === side ? graph.nodeOf[i + '/' + j] : null)).find((n) => n != null) ?? null; } };
}

export function solveHydronic({ system = 'hhw', runs = [], pieces = [], settings = {} }) {
  const S = cleanSettings(system, settings), notes = [];
  const cold = system === 'chw', dT = cold ? S.ret - S.supply : S.supply - S.ret;
  const water = waterAt((S.supply + S.ret) / 2);
  const base = { system, settings: S, water, dT, notes, pipes: [], circuits: [], balancing: [], undecided: [], guessed: [], ring: null, pump: null };
  if (!(dT > 0)) return { ...base, ok: false, key: 'hyd.err.temps' };
  if (!runs.length) return { ...base, ok: false, key: 'calc.norun' };
  const sources = pieces.filter((p) => p.role === 'source' && p.ports.length);
  if (!sources.length) return { ...base, ok: false, key: 'hyd.err.nosource' };
  const source = sources[0];
  if (sources.length > 1) notes.push({ key: 'hyd.note.sources', vars: { name: source.name, n: sources.length } });
  const { legs, undecided, guessed } = workLegs(runs, pieces);
  base.undecided = undecided; base.guessed = guessed;
  const side = {};
  for (const leg of ['flow', 'return']) side[leg] = legTree(leg, runs.filter((r) => legs.get(r.id) === leg), pieces, source);
  // a ring: no unique split of the flow, so nothing is sized
  for (const leg of ['flow', 'return']) {
    const t = side[leg].tree;
    if (t && t.cycles.length) return { ...base, ok: false, key: 'hyd.err.ring', ring: { leg, runs: [...new Set(t.cycles.flatMap((id) => loopRuns(t, side[leg].graph, id)))] } };
  }
  if (!side.flow.tree || !side.return.tree) return { ...base, ok: false, key: 'hyd.err.sourceoff', leg: !side.flow.tree ? 'flow' : 'return' };

  // ---- terminals: flow of each, and which are connected on both legs
  const terms = [];
  for (const pc of pieces.filter((p) => p.role === 'terminal')) {
    if (!(pc.outputW > 0)) { notes.push({ key: 'hyd.note.nooutput', vars: { name: pc.name }, id: pc.id }); continue; }
    const nf = side.flow.nodeOf(pc), nr = side.return.nodeOf(pc);
    const reach = (leg, n) => n != null && (n === side[leg].tree.root || side[leg].tree.parent.has(n));
    if (!reach('flow', nf) || !reach('return', nr)) { notes.push({ key: 'hyd.note.notjoined', vars: { name: pc.name, leg: !reach('flow', nf) ? 'flow' : 'return' }, id: pc.id }); continue; }
    terms.push({ pc, nf, nr, q: pc.outputW / (water.cp * water.rho * dT) });   // m³/s
  }
  if (!terms.length) return { ...base, ok: false, key: 'hyd.err.noterminal' };

  // ---- pipes: flow, size, losses. A run is ONE pipe size, the largest any of its pieces needs, and every loss is worked with that size
  const segOut = new Map(), runById = new Map(runs.map((r) => [r.id, r]));
  const eps = (r, z) => (z.epsMm ?? DEFAULT_EPS[r.mat] ?? DEFAULT_EPS.default) / 1000;
  const rateOf = (r, Q, z) => darcyWater(Q, z.idMm / 1000, eps(r, z), water);
  const fits = (r, Q, z) => velocity(Q, z.idMm / 1000) <= (z.idMm <= SMALL_BORE_MM ? S.vSmall : S.vBig) + 1e-9 && rateOf(r, Q, z) <= S.rate + 1e-9;
  const flows = {}, runNeed = new Map();   // run → { at: index in its sizes (sizes.length: none fits) }
  for (const leg of ['flow', 'return']) {
    const t = side[leg].tree, load = new Map();
    for (const x of terms) { const n = leg === 'flow' ? x.nf : x.nr; load.set(n, (load.get(n) || 0) + x.q); }
    const flow = accumulate(t, load);
    flows[leg] = { flow, jn: junctions(t, flow) };
    for (const id of t.order) {
      const s = t.segOf.get(id), Q = flow.get(id) || 0;
      if (!s.run || !(Q > 0)) continue;
      const r = runById.get(s.run), sizes = r.sizes || [];
      let at = sizes.findIndex((z) => fits(r, Q, z));
      if (at < 0) at = sizes.length;
      if (at > (runNeed.get(s.run) ?? -1)) runNeed.set(s.run, at);
    }
  }
  for (const leg of ['flow', 'return']) {
    const t = side[leg].tree, { flow, jn } = flows[leg];
    for (const id of t.order) {
      const s = t.segOf.get(id), Q = flow.get(id) || 0;
      if (!s.run) { segOut.set(leg + id, { dp: 0, joint: true }); continue; }
      const r = runById.get(s.run), sizes = r.sizes || [], at = runNeed.get(s.run);
      const use = at === undefined ? sizes.find((z) => z.key === r.size) || null : sizes[Math.min(at, sizes.length - 1)] || null;
      const D = use ? use.idMm / 1000 : 0, V = velocity(Q, D), rate = use && Q > 0 ? rateOf(r, Q, use) : 0;
      const fit = D > 0 && Q > 0 ? fittingLoss(s, V, water.rho, PIPE_K, jn.get(id) || null, true) : 0;
      segOut.set(leg + id, { id: leg + id, run: s.run, leg, length: s.length, flowLps: Q * 1000, V, rate, dp: rate * s.length + fit, fittings: fit, need: at !== undefined && at < sizes.length ? sizes[at].key : null, size: r.size, toobig: at !== undefined && at >= sizes.length });
    }
    for (const id of t.unreached) { const s = side[leg].graph.segs.find((x) => x.id === id); if (s?.run) notes.push({ key: 'hyd.note.unreached', vars: {}, run: s.run }); }
  }
  // one row per run and leg: the piece of it carrying the most
  const rows = new Map();
  for (const s of segOut.values()) if (!s.joint) { const h = rows.get(s.run); if (!h) rows.set(s.run, { ...s, length: s.length }); else { const len = h.length + s.length; if (s.flowLps > h.flowLps) rows.set(s.run, { ...s, length: len }); else h.length = len; } }
  base.pipes = [...rows.values()].map((s) => { const r = runById.get(s.run); return { run: s.run, leg: s.leg, mat: r.mat, size: r.size, label: r.label, proposed: s.need, length: s.length, flowLps: s.flowLps, V: s.V, rate: s.rate, toobig: s.toobig, carries: s.flowLps > 0 }; })
    .sort((a, b) => a.leg.localeCompare(b.leg) || b.flowLps - a.flowLps);
  if (base.pipes.some((p) => p.toobig)) notes.push({ key: 'hyd.note.toobig' });

  // ---- circuits, the index run, the pump
  const srcKpa = source.dpKpa ?? DROP_DEFAULTS.source[0];
  for (const x of terms) {
    const paths = [['flow', x.nf], ['return', x.nr]].map(([leg, n]) => pathTo(side[leg].tree, n).map((id) => segOut.get(leg + id)));
    const [f, r] = paths.map((p) => p.reduce((a, s) => a + s.dp, 0) / 1000);
    const own = (x.pc.dpKpa ?? DROP_DEFAULTS.other[0]) + (x.pc.valveKpa ?? 0);
    base.circuits.push({ id: x.pc.id, key: x.pc.key, name: x.pc.name, room: x.pc.room || '', from: x.pc.from, outputW: x.pc.outputW, lps: x.q * 1000, flowKpa: f, returnKpa: r, pieceKpa: own, totalKpa: f + r + own + srcKpa,
      runs: [...new Set(paths.flat().filter((s) => !s.joint).map((s) => s.run))] });
  }
  base.circuits.sort((a, b) => b.totalKpa - a.totalKpa);
  const index = base.circuits[0];
  for (const c of base.circuits) { c.index = c === index; c.surplusKpa = index.totalKpa - c.totalKpa; }
  base.balancing = base.circuits.filter((c) => !c.index).map((c) => ({ id: c.id, name: c.name, surplusKpa: c.surplusKpa }));
  const lps = terms.reduce((a, x) => a + x.q, 0) * 1000, load = terms.reduce((a, x) => a + x.pc.outputW, 0);
  base.pump = { lps, indexKpa: index.totalKpa, headKpa: index.totalKpa * (1 + S.margin / 100), headM: index.totalKpa * (1 + S.margin / 100) * 1000 / (water.rho * 9.80665), margin: S.margin, loadW: load, sourceW: source.sourceW || 0, sourceKpa: srcKpa };
  if (source.sourceW > 0 && source.sourceW < load - 0.5) notes.push({ key: 'hyd.note.sourcesmall', vars: { name: source.name, have: (source.sourceW / 1000).toFixed(1), need: (load / 1000).toFixed(1) } });
  if (!(source.sourceW > 0)) notes.push({ key: 'hyd.note.sourcenone', vars: { name: source.name } });
  const noLoss = [...new Set(runs.flatMap((r) => (r.valves || []).map((v) => v.kind)).filter((k) => !(k in PIPE_K)))];
  if (noLoss.length) notes.push({ key: 'calc.inlinenoloss', vars: { kinds: noLoss.join(', ') } });
  notes.push({ key: 'hyd.note.basis', vars: { t: water.t.toFixed(0), eps: 'steel ' + DEFAULT_EPS.steel + ' mm, copper ' + DEFAULT_EPS.copper + ' mm' } });
  return { ...base, ok: true };
}

export const dist3 = d3;

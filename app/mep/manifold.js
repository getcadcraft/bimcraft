/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/manifold.js — pipe a heating manifold's zone (0.14): the generator (boiler or heat pump) to the manifold's inlet pair, and one flow and
 * one return pipe from the manifold to each radiator. DOM-free: bin/test-bimcraft.mjs --mep runs it. The pipes are ordinary runs fixed to the
 * ports (mep-model.js), so Properties, schedules, the Connections check and the IFC port connections are the existing ones.
 *
 *   radiatorsFor(w, manifoldGuid) → radiators and convectors of the manifold's level whose two connections are still free
 *   generatorsFor(w, manifoldGuid) → equipment of that level with a free heating-water outlet and inlet
 *   planManifold(w, { manifold, radiators: [guid], generator: guid | null, z = 40 }) → { outlets, change, specs, pairs, failed: [{ guid, end }], mains }
 *       outlets: a manifold with nothing on its outlets gets exactly one pair per radiator (at least 2, the kind's minimum); one that is already
 *       piped keeps its count and uses its free pairs. A manifold with nothing on its inlet takes the generator's connection size.
 *   connectManifold(plan, manifoldGuid) → one op (the outlet count and every pipe: ONE undo step)
 *
 * The routes are a first draft: right-angle legs just above the level (flow at z, return 50 mm higher), each pipe in its own lane in front of
 * the manifold. Walls and other services are NOT avoided, and no flow, pressure or balancing is worked out.
 */
import { op } from '../model-ops.js';
import { mergeJournals } from '../model-ui.js';
import { readRuns, runDefaults, planLayout, placeRun } from '../mep-model.js';
import { readEquipment, portsAt, equipmentValues, changeEquipment } from './equipment.js';
import { sizesFor } from './pipes.js';
import { readLoops } from './ufh-model.js';
import './equip-more.js';

export const MANIFOLD_MAX = 12;
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const D2R = Math.PI / 180;
const HEATERS = new Set(['radiator', 'convector']);

const usedPorts = (runs) => new Set(runs.flatMap((r) => (r.ends || []).filter(Boolean).map((e) => e.eq + '#' + e.port)));
function context(w, guid) {
  const eqs = readEquipment(w), mf = eqs.find((e) => e.guid === guid && e.kind === 'manifold');
  if (!mf) refuse('mep.err.none');
  const used = usedPorts(readRuns(w));
  for (const l of readLoops(w)) { used.add(l.manifold + '#flow-' + l.outlet); used.add(l.manifold + '#return-' + l.outlet); }   // FX.889: underfloor loops
  return { eqs, mf, used };
}
/** The free heating-water connections of a piece: { flow, ret } by direction (a generator gives flow out, takes return in). */
function heatPorts(eq, used) {
  const free = portsAt(eq).filter((p) => p.kind === 'pipe' && p.system === 'hhw' && !used.has(eq.guid + '#' + p.name));
  return { flow: free.find((p) => p.direction === 'out') || null, ret: free.find((p) => p.direction === 'in') || null };
}
export function radiatorsFor(w, guid) {
  const { eqs, mf, used } = context(w, guid);
  return eqs.filter((e) => HEATERS.has(e.kind) && e.storey === mf.storey && ['flow', 'return'].every((n) => !used.has(e.guid + '#' + n)));
}
export function generatorsFor(w, guid) {
  const { eqs, mf, used } = context(w, guid);
  return eqs.filter((e) => e.guid !== mf.guid && e.kind !== 'manifold' && !HEATERS.has(e.kind) && e.storey === mf.storey).filter((e) => { const h = heatPorts(e, used); return h.flow && h.ret; });
}

const tidy = (pts) => {
  const out = [];
  for (const p of pts) {
    const q = p.map((v) => Math.round(v * 1000) / 1000), a = out[out.length - 1];
    if (a && Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) < 2) continue;
    // a point in the middle of a straight line goes
    const b = out[out.length - 2];
    if (b) {
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
      const cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      if (cross < 1e-3 * Math.hypot(...u) * Math.hypot(...v) && u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > 0) out.pop();
    }
    out.push(q);
  }
  return out;
};

export function planManifold(w, o) {
  const { eqs, mf, used } = context(w, o.manifold);
  const z = Number.isFinite(o.z) ? o.z : 40;
  const byGuid = new Map(eqs.map((e) => [e.guid, e]));
  const rads = (o.radiators || []).map((g) => byGuid.get(g)).filter((e) => e && HEATERS.has(e.kind) && e.storey === mf.storey && ['flow', 'return'].every((n) => !used.has(e.guid + '#' + n)));
  if (!rads.length && !o.generator) refuse('mep.mf.err.nothing');

  // ---- one pair of outlets for each radiator
  const have = Number(mf.values.outlets);
  const piped = Array.from({ length: have }, (_, i) => i + 1).some((i) => used.has(mf.guid + '#flow-' + i) || used.has(mf.guid + '#return-' + i));
  let outlets = have, free;
  if (!piped && rads.length) outlets = Math.max(2, rads.length);
  if (outlets > MANIFOLD_MAX) refuse('mep.mf.err.toomany', { n: rads.length, max: MANIFOLD_MAX });
  free = Array.from({ length: outlets }, (_, i) => i + 1).filter((i) => !used.has(mf.guid + '#flow-' + i) && !used.has(mf.guid + '#return-' + i));
  if (rads.length > free.length) refuse('mep.mf.err.full', { n: rads.length, free: free.length });
  const gen = o.generator ? byGuid.get(o.generator) : null, gp = gen ? heatPorts(gen, used) : null;
  const values = {};
  if (outlets !== have) values.outlets = String(outlets);
  const inletFree = !used.has(mf.guid + '#main-flow') && !used.has(mf.guid + '#main-return');
  if (gp?.flow?.nominal && inletFree && gp.flow.nominal !== mf.values.main) values.main = gp.flow.nominal;   // the inlet takes the generator's size, so the joint is not a size mismatch
  const change = Object.keys(values).length ? { values } : null;
  const eq = { ...mf, values: equipmentValues('manifold', { ...mf.values, ...values }) };
  const mports = new Map(portsAt(eq).map((p) => [p.name, p]));

  // the manifold's own plan axes: u along the bars, v out from the wall
  const a = (mf.rot || 0) * D2R, c = Math.cos(a), s = Math.sin(a);
  const local = (p) => [(p[0] - mf.x) * c + (p[1] - mf.y) * s, -(p[0] - mf.x) * s + (p[1] - mf.y) * c];
  const world = (u, v, h) => [mf.x + u * c - v * s, mf.y + u * s + v * c, h];

  const base = runDefaults('pipe', 'hhw');
  const pipe = (nominal) => { const sizes = sizesFor(base.mat, base.cls); return { storey: null, kind: 'pipe', system: mports.get('main-flow').system, mat: base.mat, cls: base.cls, size: sizes.includes(nominal) ? nominal : base.size, slope: 0, flow: 0, valves: [] }; };
  const storey = o.storeyGuid;
  const specs = [], pairs = [];

  // ---- manifold → radiators
  const order = rads.map((r) => ({ r, u: local([r.x, r.y])[0] })).sort((p, q) => p.u - q.u).map((x) => x.r);
  let lane = 0;
  order.forEach((r, k) => {
    const i = free[k], rp = new Map(portsAt(r).map((p) => [p.name, p]));
    pairs.push({ radiator: r.guid, outlet: i });
    for (const side of ['flow', 'return']) {
      const out = mports.get(side + '-' + i), to = rp.get(side);
      let h = side === 'flow' ? z : z + 50;
      if (Math.abs(to.at[2] - h) > 2 && Math.abs(to.at[2] - h) < 100) h = to.at[2] - 100;   // the riser at the radiator needs room for its two elbows
      const stub = to.at.map((v, j) => v + to.axis[j] * 120);
      const [ou, ov] = local(out.at), [eu, ev] = local(stub), d = 300 + 45 * lane++;
      const path = [out.at, world(ou, ov, h), ...(Math.abs(eu - ou) < 150 ? [world(ou, ev, h)] : [world(ou, d, h), world(eu, d, h)]), world(eu, ev, h), [stub[0], stub[1], to.at[2]], to.at];
      const ends = [{ eq: mf.guid, port: side + '-' + i }, { eq: r.guid, port: side }];
      const pts = tidy(path);
      specs.push({ ...pipe(to.nominal), storey, points: side === 'flow' ? pts : pts.slice().reverse(), ends: side === 'flow' ? ends : ends.slice().reverse(), what: { guid: r.guid, end: side } });
    }
  });

  // ---- generator → manifold
  let mains = 0;
  if (gen) {
    for (const side of ['flow', 'return']) {
      const from = side === 'flow' ? gp.flow : gp.ret, name = 'main-' + side, to = mports.get(name);
      if (!from || used.has(mf.guid + '#' + name)) continue;
      const stub = side === 'flow' ? 180 : 330, zMain = side === 'flow' ? to.at[2] : to.at[2] - 150;
      let first;
      if (Math.abs(from.axis[2]) > 0.9) first = [[from.at[0], from.at[1], from.axis[2] < 0 ? Math.min(from.at[2] - 120, zMain) : Math.max(from.at[2] + 120, zMain)]];
      else { const q = from.at.map((v, j) => v + from.axis[j] * 150); first = [q, [q[0], q[1], zMain]]; }
      const last = first[first.length - 1], run = last[2];
      const [pu, pv] = local(last), [mu, mv] = local(to.at), su = mu - stub;
      // nearly in line with the inlet, or beyond it: round in front, so no leg is too short for its elbows and none doubles back
      const across = Math.abs(pv - mv) < 150 || pu > su ? [world(pu, mv + 350, run), world(su, mv + 350, run)] : [world(su, pv, run)];
      const pts = tidy([from.at, ...first, ...across, world(su, mv, run), world(su, mv, to.at[2]), to.at]);
      const ends = [{ eq: gen.guid, port: from.name }, { eq: mf.guid, port: name }];
      specs.push({ ...pipe(to.nominal), storey, points: side === 'flow' ? pts : pts.slice().reverse(), ends: side === 'flow' ? ends : ends.slice().reverse(), what: { guid: gen.guid, end: name } });
      mains++;
    }
  }

  // each pipe must lay out; one that does not is left for the person and named
  const failed = [];
  const ok = specs.filter((sp) => { try { planLayout([{ ...sp, guid: 'x' }]); return true; } catch (e) { failed.push(sp.what); return false; } });
  return { outlets, change, specs: ok.map(({ what, ...sp }) => sp), pairs, failed, mains: mains - failed.filter((f) => f.end.startsWith('main-')).length };
}

export function connectManifold(plan, manifoldGuid) {
  const ops = [...(plan.change ? [changeEquipment(manifoldGuid, plan.change)] : []), ...plan.specs.map((sp) => placeRun(sp))];
  if (!ops.length) return op(() => refuse('mep.mf.err.nothing'));
  return (ed) => {
    let r = null;
    for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, ids: [...r.ids, ...(r2.ids || [])], made: new Map([...(r.made || []), ...(r2.made || [])]), journal: mergeJournals(r.journal, r2.journal) } : r2; }
    return r;
  };
}

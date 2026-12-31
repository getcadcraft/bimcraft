/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/place-inline.js — MW.1701: a unit with two connections in line (a pump, a fan, a condensate pump or trap, a convector, a family of
 * your own with two opposed connectors) put on a pipe or duct run CUTS the run and is connected on both sides. No DOM:
 * tools/bimcraft-test/catalog-test.mjs runs it in Node.
 *
 *   unitFrame(kind, values) → { ok, a, b (the two ports, local), L, kind: 'pipe'|'duct' } | { ok: false }
 *   planInline({ run, runs, eqs, s, kind, values, flip, units }) → what would be made (nothing is written), or throws { key, fill }
 *   inlineOnRun(w, { run: guid, s, kind, values, flip, units, name, tag }) → { op, unit, runs: [first, second], plan }  (op = ONE undo step)
 *   turnRound(guid) → op: the unit's two ends swap, the runs stay where they are
 *   runUnder(runs, p, kind, tol) → { run, s, d } | null   the run of that kind nearest a plan point
 */
import { runVertices, sectionOf, readRuns, along, placeRun, changeRun, setRunIn, carrierOf } from '../mep-model.js';
import { buildEquipment, equipmentValues, portsAt, readEquipment, placeEquipment, changeEquipmentIn } from './equipment.js';
import { portFrame, familyById } from './oem-families.js';
import { splitRun, withSize, fieldsOf } from './catalog.js';
import { sizeMismatch } from './connections.js';
import { systemsFit, joinAny } from './system-fit.js';
import { inlineLength, INLINE } from './inline.js';
import { chainOps } from './hvac.js';
import { STEEL } from './tables.js';
import { op } from '../model-ops.js';
import { ModelWriter } from '../model-write.js';
import { isMetric } from '../model-units.js';
import { val } from '../ifc-util.js';

const D2R = Math.PI / 180;
/** How far a port may sit from the run's centre line and still be joined (mm): the joint tolerance of the model. */
const JOINT = 0.6;
const r3 = (x) => Math.round(x * 1000) / 1000;
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };

/** Whether a unit's two connections are in line, in its own axes: two of one kind, facing apart, both at one height (units are placed level). */
export function unitFrame(kind, values) {
  let ports;
  try { ports = buildEquipment(kind, values || {}).built.ports; } catch (e) { return { ok: false }; }
  if (ports.length !== 2) return { ok: false };
  const [p, q] = ports, f = portFrame(p, q);
  if (!f.ok || Math.abs(p.at[2] - q.at[2]) > JOINT) return { ok: false };
  return { ok: true, a: p, b: q, L: f.L, kind: f.kind };
}

/** The run of a kind (null: any) nearest a plan point, within tol mm of its centre line. */
export function runUnder(runs, p, kind, tol) {
  let best = null;
  for (const r of runs) {
    if (kind && r.kind !== kind) continue;
    if (carrierOf(r) || !r.points || r.points.length < 2) continue;
    const h = along(r, p);
    if (h && h.d <= tol && (!best || h.d < best.d)) best = { run: r, s: h.s, d: h.d };
  }
  return best;
}

const pipeLabel = (nominal, mm, units) => (nominal && STEEL[nominal] ? (isMetric(units) ? 'DN' + STEEL[nominal][3] : nominal + '"') : Math.round(mm) + ' mm');   // i18n-ignore: size marks
const ductLabel = (shape, w, h) => (shape === 'round' ? 'Ø' + Math.round(w) : Math.round(w) + '×' + Math.round(h)) + ' mm';   // i18n-ignore: size marks
const portSec = (p) => (p.kind === 'pipe' ? { kind: 'pipe', nominal: p.nominal, size: p.size } : { kind: 'duct', shape: p.shape, w: p.size, h: p.shape === 'round' ? p.size : p.h, size: p.size });
const runSec = (run, sec) => (run.kind === 'pipe' ? { kind: 'pipe', nominal: String(run.size), size: sec.od } : { kind: 'duct', shape: sec.shape, w: sec.w, h: sec.h, size: sec.w });

/** The unit's values set to the run's service and size where the kind comes in them; refuses when a connection still does not fit. */
function fitValues(run, sec, kind, values, units) {
  const fam = kind === 'oem' ? familyById(values.family) : null;
  const item = { type: 'equipment', kind, ...(fam ? { fam } : {}) };
  let v = values;
  if (!fam) {
    const f = fieldsOf(item).find(([, t]) => t === 'sys:' + run.kind);
    if (f) v = { ...v, [f[0]]: run.system };
  }
  const want = runSec(run, sec);
  const bad = (vals) => { const f = unitFrame(kind, vals); return f.ok ? [f.a, f.b].find((p) => sizeMismatch(portSec(p), want)) || null : f; };
  if (bad(v)) {
    const size = run.kind === 'pipe' ? (STEEL[run.size] ? 'p:' + run.size : null) : sec.round ? 'd:' + Math.round(sec.w) : null;
    const next = size && !fam ? withSize(item, v, size) : null;
    if (next && !bad(next)) v = next;
  }
  const p = bad(v);
  if (p) {
    if (run.kind === 'duct' && (p.shape === 'round') !== !!sec.round) refuse('mep.eq.err.inline.shape', { have: ductLabel(p.shape, p.size, p.h), want: ductLabel(sec.shape, sec.w, sec.h) });
    if (run.kind === 'duct') refuse('mep.eq.err.inline.ductsize', { have: ductLabel(p.shape, p.size, p.h), want: ductLabel(sec.shape, sec.w, sec.h) });
    refuse('mep.eq.err.inline.pipesize', { have: pipeLabel(p.nominal, p.size, units), want: pipeLabel(String(run.size), sec.od, units) });
  }
  const f = unitFrame(kind, v);
  if (!joinAny() && ![f.a, f.b].every((x) => systemsFit(run.kind, x.system, run.system))) refuse('mep.eq.err.inline.system');
  return { values: v, frame: f };
}

/** +1 when the flow runs the way the run was drawn, -1 when a port its ends are fixed to says it runs back. */
function flowSign(run, eqs) {
  for (const k of [0, 1]) {
    const f = run.ends?.[k], e = f && eqs.find((x) => x.guid === f.eq);
    let p = null;
    try { p = e && portsAt(e).find((x) => x.name === f.port); } catch (x) { p = null; }
    if (p?.direction === 'out') return k ? -1 : 1;
    if (p?.direction === 'in') return k ? 1 : -1;
  }
  return 1;
}

const planLen = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
/** The mark of an end that a change of material or an indirect discharge is declared on: what stays with each half. */
const half = (v, end) => (v === end || v === 'both' ? end : '');

export function planInline({ run, runs = [], eqs = [], s, kind, values = {}, flip = false, units = 'mm' }) {
  const vals = equipmentValues(kind, values);
  buildEquipment(kind, vals);
  const f0 = unitFrame(kind, vals);
  if (!f0.ok) refuse('mep.eq.err.inline.not');
  if (carrierOf(run)) refuse('mep.eq.err.inline.tray');
  if (f0.kind !== run.kind) refuse(f0.kind === 'pipe' ? 'mep.eq.err.inline.onpipe' : 'mep.eq.err.inline.onduct');
  const sec = sectionOf(run);
  if (!sec) refuse('mep.err.size');
  const { values: v, frame } = fitValues(run, sec, kind, vals, units);
  const L = frame.L, V = runVertices(run);
  if (V.length !== run.points.length) refuse('mep.eq.err.inline.corners');
  // the leg at s
  let s0 = 0, i = 0, len = 0;
  for (; i + 1 < V.length; i++) { len = Math.hypot(V[i + 1][0] - V[i][0], V[i + 1][1] - V[i][1], V[i + 1][2] - V[i][2]); if (s <= s0 + len || i === V.length - 2) break; s0 += len; }
  const a = V[i], b = V[i + 1];
  // a level unit stays on the line only where the run rises or falls no more than a joint takes over its length
  if (!len || Math.abs(b[2] - a[2]) / len * L > JOINT) refuse('mep.eq.err.inline.level');
  const cut1 = s - L / 2, cut2 = s + L / 2;
  if (len - 2 < L) refuse('mep.eq.err.inline.short', { need: Math.ceil(L), have: Math.floor(len) });
  if (!(cut1 > s0 + 1 && cut2 < s0 + len - 1)) refuse('mep.eq.err.inline.nearend', { need: Math.ceil(L / 2 + 1) });
  // nothing on the run may be lost in the gap
  const valveHalf = (x) => { if (x.fam) { const fm = familyById(x.fam); const fr = fm && fm.ports.length === 2 ? Math.hypot(fm.ports[1].x - fm.ports[0].x, fm.ports[1].y - fm.ports[0].y, fm.ports[1].z - fm.ports[0].z) : 0; return fr / 2; } return INLINE[x.kind] ? inlineLength(x.kind, sec) / 2 : 0; };
  if ((run.valves || []).some((x) => x.s + valveHalf(x) > cut1 && x.s - valveHalf(x) < cut2)) refuse('mep.eq.err.inline.valve');
  if ((run.fieldWelds || []).some((x) => x > cut1 && x < cut2)) refuse('mep.eq.err.inline.weld');
  if ((run.instruments || []).some((x) => x.s > cut1 && x.s < cut2)) refuse('mep.eq.err.inline.instrument');
  const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len];
  const at = (x) => [0, 1, 2].map((k) => a[k] + d[k] * (x - s0));
  for (const other of runs) {
    if (other.guid === run.guid || other.storey !== run.storey || other.kind !== run.kind) continue;
    for (const q of [runVertices(other)[0], runVertices(other).at(-1)]) {
      const t = (q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2] + s0;
      if (t > cut1 - 1 && t < cut2 + 1 && Math.hypot(...at(t).map((c, k) => c - q[k])) < Math.max(5, sec.w)) refuse('mep.eq.err.inline.branch');
    }
  }
  const first = splitRun(run, cut1), second = splitRun(run, cut2);
  if (!first || !second) refuse('mep.eq.err.inline.corners');
  // the unit: inlet upstream, turned along the leg, the port centres on the run's centre line
  const pIn = frame.b.direction === 'in' || frame.a.direction === 'out' ? frame.b : frame.a, pOut = pIn === frame.a ? frame.b : frame.a;
  const sign = flowSign(run, eqs) * (flip ? -1 : 1);
  const plan = Math.hypot(d[0], d[1]), down = [d[0] / plan * sign, d[1] / plan * sign];
  const rot = Math.round(((((Math.atan2(down[1], down[0]) - Math.atan2(pOut.at[1] - pIn.at[1], pOut.at[0] - pIn.at[0])) / D2R) % 360) + 360) % 360 * 1e6) / 1e6;
  const m = [(pIn.at[0] + pOut.at[0]) / 2, (pIn.at[1] + pOut.at[1]) / 2], c = Math.cos(rot * D2R), sn = Math.sin(rot * D2R), M = at(s);
  const unit = { kind, values: v, x: r3(M[0] - (m[0] * c - m[1] * sn)), y: r3(M[1] - (m[0] * sn + m[1] * c)), z: r3(M[2] - (pIn.at[2] + pOut.at[2]) / 2), rot };
  const ports = portsAt(unit);
  const dist1 = (p) => Math.hypot(p.at[0] - at(cut1)[0], p.at[1] - at(cut1)[1]);
  const [pa, pb] = [...ports].sort((x, y) => dist1(x) - dist1(y));
  // the two halves: everything the run had; the raw height of a point is its height before the run's fall
  const A = first.a.points.map((q) => q.slice()), slope = run.slope || 0;
  A[A.length - 1] = [r3(pa.at[0]), r3(pa.at[1]), pa.at[2]];
  A[A.length - 1][2] = r3(pa.at[2] + slope * planLen(A));
  const lift = pb.at[2] - second.b.points[0][2];
  const B = second.b.points.map((q) => [q[0], q[1], r3(q[2] + lift)]);
  B[0] = pb.at.map(r3);
  const a1 = {
    points: A, valves: first.a.valves, fieldWelds: (run.fieldWelds || []).filter((x) => x <= cut1), instruments: (run.instruments || []).filter((x) => x.s <= cut1),
    ends: [run.ends?.[0] || null, { eq: null, port: pa.name }], matChange: half(run.matChange, 'first'), indirect: half(run.indirect, 'first'),
  };
  const b1 = {
    points: B, valves: second.b.valves, fieldWelds: (run.fieldWelds || []).filter((x) => x >= cut2).map((x) => r3(x - cut2)), instruments: (run.instruments || []).filter((x) => x.s >= cut2).map((x) => ({ ...x, s: r3(x.s - cut2) })),
    ends: [{ eq: null, port: pb.name }, run.ends?.[1] || null], matChange: half(run.matChange, 'second'), indirect: half(run.indirect, 'second'),
  };
  return { unit, L, a: a1, b: b1, inlet: ports.find((p) => p.name === pIn.name), at: M, gap: [at(cut1), at(cut2)] };
}

const storeyGuid = (w, id) => val(w.api.GetLine(w.mid, id, false).GlobalId);

/**
 * What a unit held over a run would do, for the pointer: the nearest run of its kind (else of the other kind, so it can say why not)
 * within `tol` mm of the plan point p. null: the unit is not in line or no run is there; { error: { key, fill } }: it cannot go there.
 */
export function overRun({ runs, eqs = [], p, kind, values = {}, tol, flip = false, units = 'mm' }) {
  let f;
  try { f = unitFrame(kind, equipmentValues(kind, values)); } catch (e) { return null; }
  if (!f.ok) return null;
  const hit = runUnder(runs, p, f.kind, tol) || runUnder(runs, p, null, tol);
  if (!hit) return null;
  const at = { run: hit.run.guid, s: Math.round(hit.s), d: hit.d };
  try { return { ...at, plan: planInline({ run: hit.run, runs, eqs, s: at.s, kind, values, flip, units }) }; }
  catch (e) { if (!e.key) throw e; return { ...at, error: { key: e.key, fill: e.fill || {} } }; }
}

/**
 * The in-line units with a run fixed to each of their connections, for a calculation: [{ id (express), guid, ports: [{ at (world), direction, system }], runs }].
 * `toWorld(storey)` gives the point mapping of a level (mep-model.js worldOf).
 */
export function inlineJoined(w, toWorld) {
  const runs = readRuns(w);
  return readEquipment(w).filter((e) => unitFrame(e.kind, e.values).ok).map((e) => {
    const fixed = runs.filter((r) => r.ends.some((f) => f?.eq === e.guid));
    if (fixed.length < 2) return null;
    const to = toWorld(e.storey);
    return { id: e.id, guid: e.guid, ports: portsAt(e).map((p) => ({ at: to(p.at), direction: p.direction, system: p.system })), runs: fixed };
  }).filter(Boolean);
}
/** The two sides of each unit made one place in a graph of runs (mep/network.js graphFromRuns): water and air pass through it. `skip` = the unit that is the source. */
export function bridgeGraph(graph, units, tol, skip = null) {
  const near = (p) => graph.nodes.find((n) => Math.hypot(n.p[0] - p[0], n.p[1] - p[1], (n.p[2] || 0) - (p[2] || 0)) <= tol);
  for (const u of units) {
    if (u.id === skip) continue;
    const [a, b] = u.ports.map((p) => near(p.at));
    if (!a || !b || a === b) continue;
    for (const s of graph.segs) { if (s.a === b.id) s.a = a.id; if (s.b === b.id) s.b = a.id; }
    for (const k of Object.keys(graph.nodeOf)) if (graph.nodeOf[k] === b.id) graph.nodeOf[k] = a.id;
    graph.nodes.splice(graph.nodes.indexOf(b), 1);
  }
  return graph;
}

/** The whole placing as one undo step, from the open model. */
export function inlineOnRun(w, { run: guid, s, kind, values = {}, flip = false, units = 'mm', name, tag = '' }) {
  const runs = readRuns(w), run = runs.find((r) => r.guid === guid);
  if (!run) refuse('mep.err.none');
  const plan = planInline({ run, runs, eqs: readEquipment(w), s, kind, values, flip, units });
  const unit = w.gid(), second = w.gid(), storey = storeyGuid(w, run.storey);
  const fix = (ends) => ends.map((f) => (f && f.eq === null ? { eq: unit, port: f.port } : f));
  const a = { ...plan.a, ends: fix(plan.a.ends) }, b = { ...plan.b, ends: fix(plan.b.ends) };
  const { id, parts, ...def } = run;
  const ops = chainOps([
    placeEquipment({ guid: unit, storey, ...plan.unit, tag, ...(name ? { name } : {}) }),
    changeRun(guid, a),
    placeRun({ ...def, ...b, guid: second, storey, cutFrom: guid }),
  ]);
  return { op: ops, unit, runs: [guid, second], plan };
}

/** The in-line unit's ends swapped (it is turned half way round about the middle of its connections); the runs stay where they are. */
export function turnRound(guid) {
  return op((w) => {
    const e = readEquipment(w).find((x) => x.guid === guid);
    if (!e) refuse('mep.err.none');
    if (!unitFrame(e.kind, e.values).ok) refuse('mep.eq.err.inline.not');
    const [p, q] = portsAt(e);
    const other = { [p.name]: q.name, [q.name]: p.name };
    const fixed = readRuns(w).filter((r) => r.ends.some((f) => f?.eq === guid));
    if (fixed.length && sizeMismatch(portSec(p), portSec(q))) refuse('mep.eq.err.inline.turnsize');
    for (const r of fixed) setRunIn(w, { ...r, ends: r.ends.map((f) => (f?.eq === guid ? { eq: guid, port: other[f.port] } : f)) });
    const mx = (p.at[0] + q.at[0]) / 2, my = (p.at[1] + q.at[1]) / 2;
    return changeEquipmentIn(w, guid, { x: r3(2 * mx - e.x), y: r3(2 * my - e.y), rot: ((e.rot || 0) + 180) % 360 });
  });
}
/** A writer on an editor (the callers that only have one). */
export const writerOf = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);

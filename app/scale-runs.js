/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scale-runs.js — pipe and duct runs under Scale (MW.757). No DOM: bin/test-bimcraft.mjs --scale runs it in Node. Plan mm in each
 * level's own axes; `f` is scaling(base, k) from xform.js. Heights stay, as they do for walls.
 *
 *   planRunScale(w, { guids, f, copy, sizes, gid, report }) → apply() → { ids, copies: Map(run GlobalId → the copy's) }
 *
 * Read it BEFORE anything moves (it looks at where runs and equipment are now); call apply() after the elements have moved.
 *   - A picked run's points are scaled; valves, instruments and field welds keep their share of their leg. Its size stays, unless
 *     sizes: ducts and trays then grow too (pipes and conduit are table sizes and keep theirs, counted in report.kept).
 *   - Joints stay joined: ends that meet, and branches that tee on a run, are put back together at the scaled place; a run that was
 *     not picked has its joined end follow, as a joined wall does. An end fixed to equipment stays on its port (and goes with the
 *     equipment when that is picked too). The fittings are made again by mep-model.js regenMep.
 *   - Copy: a copy that would touch a run already there is not made (it would join it); it is named in report.left.
 */
import { readRuns, runVertices, sectionOf, carrierOf, setRunIn, addRunIn, regenMep } from './mep-model.js';
import { readEquipment } from './mep/equipment.js';
import { pinGuard } from './pin-core.js';
import { t as tr } from './i18n.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));
const lengths = (V) => V.slice(1).map((b, i) => dist(V[i], b));

/** A distance along V0 as the distance along V1 at the same share of the same leg. */
function remap(s, V0, V1) {
  const L0 = lengths(V0), L1 = lengths(V1);
  let i = 0, x = s, y = 0;
  while (i < L0.length - 1 && x > L0[i]) { x -= L0[i]; y += L1[i]; i++; }
  return y + (L0[i] > 0 ? x / L0[i] : 0) * L1[i];
}
const tolOf = (sec) => Math.max(5, Math.min(sec.w, sec.h) * 0.3);
/** Where an end P lies on a leg of the run (V, sec): { leg, t } when it is inside the section there, else null. */
function onLeg(P, V, sec) {
  for (let i = 0; i + 1 < V.length; i++) {
    const a = V[i], b = V[i + 1], L = dist(a, b);
    if (L < 1) continue;
    const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, ((b[2] || 0) - (a[2] || 0)) / L];
    const s = (P[0] - a[0]) * d[0] + (P[1] - a[1]) * d[1] + ((P[2] || 0) - (a[2] || 0)) * d[2];
    if (s <= 1 || s >= L - 1) continue;
    const off = [P[0] - a[0] - d[0] * s, P[1] - a[1] - d[1] * s, (P[2] || 0) - (a[2] || 0) - d[2] * s];
    const h = Math.hypot(off[0], off[1]), v = Math.abs(off[2]);
    if (sec.round ? Math.hypot(h, v) <= sec.w / 2 + 1 : h <= sec.w / 2 + 1 && v <= sec.h / 2 + 1) return { leg: i, t: s / L };
  }
  return null;
}
const along = (V, j) => V[j.leg].map((x, k) => (x || 0) + ((V[j.leg + 1][k] || 0) - (x || 0)) * j.t);

/** The joins between runs as they are now: end to end, and an end on another run's leg. An end fixed to a port joins nothing. */
function jointsOf(list) {
  const ends = [], tees = [], used = new Set();
  const at = (x, e) => (e ? x.V[x.V.length - 1] : x.V[0]);
  for (const a of list) for (const e of [0, 1]) {
    if (a.r.ends?.[e] || used.has(a.r.guid + ':' + e)) continue;
    const P = at(a, e);
    let done = false;
    for (const b of list) {
      if (b === a || b.r.kind !== a.r.kind || b.r.storey !== a.r.storey) continue;
      for (const g of [0, 1]) {
        if (b.r.ends?.[g] || used.has(b.r.guid + ':' + g) || dist(P, at(b, g)) > Math.max(tolOf(a.sec), tolOf(b.sec))) continue;
        ends.push({ a, e, b, g }); used.add(a.r.guid + ':' + e); used.add(b.r.guid + ':' + g); done = true; break;
      }
      if (done) break;
    }
    if (done) continue;
    for (const b of list) {
      if (b === a || b.r.kind !== a.r.kind || b.r.storey !== a.r.storey) continue;
      const j = onLeg(P, b.V, b.sec);
      if (j) { tees.push({ a, e, host: b, ...j }); used.add(a.r.guid + ':' + e); break; }
    }
  }
  return { ends, tees };
}

export function planRunScale(w, { guids, f, copy = false, sizes = false, gid, report = {} }) {
  const want = new Set(guids), k = f.k;
  const eqs = readEquipment(w), movedEq = new Map(copy ? [] : eqs.filter((q) => want.has(q.guid)).map((q) => [q.guid, q]));
  const list = readRuns(w).map((r) => ({ r, sec: sectionOf(r), V: r.points.length >= 2 ? runVertices(r) : [], mine: want.has(r.guid) })).filter((x) => x.sec && x.V.length >= 2);
  const mine = list.filter((x) => x.mine);
  const shifted = (eq) => { const q = f.pt([eq.x, eq.y]); return [q[0] - eq.x, q[1] - eq.y]; };
  return () => {
    const copies = new Map(), ids = [], storeys = new Set([...movedEq.values()].map((q) => q.storey).filter((s) => s !== null));
    let keptPipes = 0;
    for (const x of mine) {
      const r = x.r, last = r.points.length - 1;
      const points = r.points.map((p) => { const q = f.pt(p); return [q[0], q[1], p[2] || 0]; });
      if (!copy) [0, 1].forEach((e) => {
        const fix = r.ends?.[e];
        if (!fix) return;
        const i = e ? last : 0, eq = movedEq.get(fix.eq), d = eq ? shifted(eq) : [0, 0];
        points[i] = [r.points[i][0] + d[0], r.points[i][1] + d[1], r.points[i][2] || 0];
      });
      const next = { ...r, points };
      if (sizes) {
        if (r.kind === 'duct' && carrierOf(r) !== 'conduit') { next.w = Math.round(r.w * k * 10) / 10; next.h = Math.round(r.h * k * 10) / 10; }
        else keptPipes++;
      }
      x.next = next;
    }
    if (!copy) {
      const { ends, tees } = jointsOf(list);
      // a run that was not picked but is joined: a copy of its points, only its joined end moves
      const nextOf = (x) => (x.next ??= { ...x.r, points: x.r.points.map((p) => p.slice()) });
      const endIndex = (x, e) => (e ? x.r.points.length - 1 : 0);
      for (const j of ends) {
        if (!j.a.mine && !j.b.mine) continue;
        const [m, me, o, oe] = j.a.mine ? [j.a, j.e, j.b, j.g] : [j.b, j.g, j.a, j.e];
        const P = m.next.points[endIndex(m, me)], was = m.r.points[endIndex(m, me)], other = o.r.points[endIndex(o, oe)];
        const q = nextOf(o).points[endIndex(o, oe)];
        q[0] = P[0] + other[0] - was[0]; q[1] = P[1] + other[1] - was[1];
      }
      // tees, three passes so a branch of a branch lands too
      for (let pass = 0; pass < 3; pass++) for (const t of tees) {
        if (!t.host.mine && !t.host.next) continue;
        const P = t.e ? t.a.V[t.a.V.length - 1] : t.a.V[0], foot = along(t.host.V, t);
        const to = along(runVertices(t.host.next), t), goal = [0, 1, 2].map((i) => to[i] + (P[i] || 0) - foot[i]);
        const next = nextOf(t.a), i = endIndex(t.a, t.e);
        next.points[i] = [goal[0], goal[1], next.points[i][2]];
        // a falling drain: the branch is lifted or lowered as a whole, so it still meets its host
        const V = runVertices(next), dz = goal[2] - (V[i][2] || 0);
        if (Math.abs(dz) > 0.01) next.points = next.points.map((p) => [p[0], p[1], p[2] + dz]);
      }
    }
    for (const x of list) {
      if (!x.next) continue;
      const next = x.next, V1 = runVertices(next);
      next.valves = (x.r.valves || []).map((v) => ({ ...v, s: remap(v.s, x.V, V1) }));
      next.fieldWelds = (x.r.fieldWelds || []).map((s) => remap(s, x.V, V1));
      next.instruments = (x.r.instruments || []).map((i) => ({ ...i, s: remap(i.s, x.V, V1) }));
      if (copy) {
        const touches = list.some((o) => o.r.kind === x.r.kind && o.r.storey === x.r.storey
          && [V1[0], V1[V1.length - 1]].some((P) => [o.V[0], o.V[o.V.length - 1]].some((Q) => dist(P, Q) <= tolOf(o.sec)) || onLeg(P, o.V, o.sec)));
        const hosts = list.some((o) => o.r.kind === x.r.kind && o.r.storey === x.r.storey && [o.V[0], o.V[o.V.length - 1]].some((Q) => onLeg(Q, V1, x.sec)));
        if (touches || hosts) { (report.left ??= []).push(tr('model.scale.left.runcopy')); continue; }
        const guid = gid(x.r.guid);
        addRunIn(w, x.r.storey, { ...next, guid, ends: [null, null], instruments: [], instrumentsSet: false, line: '' });
        copies.set(x.r.guid, guid);
      } else {
        pinGuard(w, x.r.id);
        setRunIn(w, next, x.r);
      }
      storeys.add(x.r.storey);
    }
    for (const s of storeys) regenMep(w, s);
    if (storeys.size) {
      const after = new Map(readRuns(w).map((r) => [r.guid, r]));
      for (const x of mine) { const r = after.get(copy ? copies.get(x.r.guid) : x.r.guid); if (r) ids.push(r.id, ...r.parts); }
    }
    if (keptPipes) report.kept = (report.kept || 0) + keptPipes;
    return { ids, copies };
  };
}

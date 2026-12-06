/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/reroute.js — when equipment moves and mep/follow.js cannot keep the duct network joined by stretching legs (FX.813), the
 * network between its FIXED ends (the air handler's port and the diffusers') is routed again with the shared router (mep-route/,
 * the same engine "Route ducts automatically" uses). DOM-free: mep-model.js regenMep calls it; bin/test-bimcraft.mjs --autoroute runs it.
 *
 *   networkOf(runs, seeds, tol) → [run]       the seeds and every run joined to them (an end on another run's line or end)
 *   openEnds(set, runs, tol) → Set('guid:k')  free ends (not fixed to a port) that lie on no other run of the same kind
 *   planReroute({ net, runs, ports, ok, obstacles?, tol? })
 *       net    the runs of ONE network, points as they were before the move
 *       runs   every run of the level (the layout check needs the rest as well)
 *       ports  Map('eq#port' → { at, axis, direction, shape, size, h, kind }) where the equipment is NOW
 *       ok     (candidate runs) → the guid of a run the layout refuses, or null
 *     → { ok: true, items: [{ run, reuse, points, ends, flow, section, valves }], drop: [run], nets }
 *     | { ok: false, why, terminal }    why: 'unsupported' | 'no-route' | 'blocked' | 'no-place' | 'too-big' | 'layout' | 'axis'
 * Sizes, system, insulation and every other property of a run stay: a new run takes them from the old run it replaces (the one that
 * ended on the same diffuser; the main's pieces in order), and only its points, ends, flow and section are written again.
 */
import { routeNetwork } from '../mep-route/network.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));
function segDist(p, a, b) {
  const v = [b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)], w = [p[0] - a[0], p[1] - a[1], (p[2] || 0) - (a[2] || 0)];
  const L2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  const t = L2 ? Math.max(0, Math.min(1, (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / L2)) : 0;
  return D(p, [a[0] + v[0] * t, a[1] + v[1] * t, (a[2] || 0) + v[2] * t]);
}
const onRun = (q, r, tol) => r.points.some((a, i) => i && segDist(q, r.points[i - 1], a) <= tol);
const endAt = (r, k) => r.points[k ? r.points.length - 1 : 0];
const lengthOf = (pts) => pts.reduce((n, p, i) => (i ? n + D(p, pts[i - 1]) : 0), 0);

export function networkOf(runs, seeds, tol = 2) {
  const out = new Set(seeds), queue = [...seeds];
  while (queue.length) {
    const r = queue.pop();
    for (const o of runs) {
      if (out.has(o) || o.kind !== r.kind) continue;
      const joined = [0, 1].some((k) => !r.ends[k] && onRun(endAt(r, k), o, tol)) || [0, 1].some((k) => !o.ends[k] && onRun(endAt(o, k), r, tol));
      if (joined) { out.add(o); queue.push(o); }
    }
  }
  return [...out];
}

export function openEnds(set, runs, tol = 2) {
  const out = new Set();
  for (const r of set) for (const k of [0, 1]) {
    if (r.ends[k]) continue;
    const q = endAt(r, k);
    if (!runs.some((o) => o !== r && o.kind === r.kind && onRun(q, o, tol))) out.add(r.guid + ':' + k);
  }
  return out;
}

const secOfPort = (p) => (p.shape === 'round' ? { shape: 'round', w: Number(p.size), h: Number(p.size) } : { shape: p.shape || 'rect', w: Number(p.size), h: Number(p.h) });
const secOfRun = (r) => (r.shape === 'round' ? { shape: 'round', w: r.w, h: r.w } : { shape: r.shape, w: r.w, h: r.h });
const WHY = { 'blocked-start': 'blocked', 'blocked-end': 'blocked', 'no-route': 'no-route', 'no-place': 'no-place', 'too-big': 'too-big', axis: 'axis' };

// the router's own sums and the host's layout rules differ a little: a result the layout refuses is tried again with another clearance / bend cost
const VARIANTS = [{}, { clearance: 150 }, { clearance: 400 }, { bendCost: 100 }, { bendCost: 4000 }, { clearance: 150, bendCost: 100 }, { clearance: 800, bendCost: 100 },
  { tries: 24 }, { tries: 24, clearance: 150 }, { tries: 24, clearance: 400, bendCost: 100 }, { tries: 24, clearance: 800 }, { tries: 24, bendCost: 100 }, { tries: 24, bendCost: 4000, clearance: 150 }];
export function planReroute(args) {
  let first = null;
  for (const v of VARIANTS) {
    const r = planOnce(args, v);
    if (r.ok) return r;
    first ??= r;
    if (r.why !== 'layout') break;   // not a layout matter: another clearance will not find a route
  }
  return first;
}
function planOnce({ net, runs, ports, ok = null, obstacles = [], tol = 2 }, variant = {}) {
  if (!net.length || net.some((r) => r.kind !== 'duct')) return { ok: false, why: 'unsupported' };
  const ref = (f) => f.eq + '#' + f.port;
  const fixed = [];
  for (const r of net) r.ends.forEach((f, k) => { const p = f && ports.get(ref(f)); if (p) fixed.push({ run: r, k, ref: f, key: ref(f), p }); });
  const srcs = fixed.filter((x) => x.p.direction === 'out' || x.p.direction === 'both'), terms = fixed.filter((x) => x.p.direction === 'in');
  if (srcs.length !== 1 || !terms.length || srcs.length + terms.length !== fixed.length) return { ok: false, why: 'unsupported' };
  const src = srcs[0];
  const flowOf = (x) => (x.run.flow > 0 ? x.run.flow : 1);
  // sizes stay: what a pipe of that much air was before (the old run carrying the nearest flow)
  const carrying = net.filter((r) => r.flow > 0);
  const area = (s) => s.w * (s.h || s.w);
  const sizeFor = (q) => {
    let best = null;
    for (const r of carrying) {
      const d = Math.abs(r.flow - q), s = secOfRun(r);
      if (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) <= 1e-9 && area(s) > area(best.s))) best = { d, s };
    }
    return best ? { ...best.s } : secOfRun(src.run);
  };
  const res = routeNetwork({
    source: { p: src.p.at, out: src.p.axis, section: secOfRun(src.run) },
    terminals: terms.map((x) => ({ id: x.key, p: x.p.at, out: x.p.axis, flow: flowOf(x), section: secOfPort(x.p) })),
    obstacles, sizeFor, clearance: 25, ...variant,
  });
  if (!res.ok) return { ok: false, why: WHY[res.failed[0]?.error] || 'no-route', terminal: res.failed[0]?.id ?? null };
  if (res.failed.length) return { ok: false, why: WHY[res.failed[0].error] || 'no-route', terminal: res.failed[0].id };
  // which old run each new one replaces
  const byTerm = new Map(terms.map((x) => [x.key, x.run]));
  const chain = [src.run];
  for (;;) {
    const cur = chain[chain.length - 1], far = endAt(cur, cur === src.run ? (src.k ? 0 : 1) : (cur.__far ?? 1));
    const next = net.find((o) => !chain.includes(o) && [0, 1].some((k) => !o.ends[k] && D(endAt(o, k), far) <= tol && (o.__far = k ? 0 : 1, true)) && !byTerm.has(o.ends[0] ? ref(o.ends[0]) : '') );
    if (!next) break;
    chain.push(next);
  }
  for (const r of net) delete r.__far;
  const used = new Set(), items = [];
  const mains = res.runs.filter((r) => r.role === 'main');
  const take = (r, tpl, reuse) => {
    const len = lengthOf(r.points);
    const sec = { shape: r.section.shape, w: r.section.w, h: r.section.shape === 'round' ? r.section.w : r.section.h };
    items.push({
      run: tpl, reuse, points: r.points.map((q) => q.slice()), flow: r.flow, section: sec, role: r.role,
      ends: [r.start === 'source' ? { ...src.ref } : null, r.terminal != null ? { ...terms.find((x) => x.key === r.terminal).ref } : null],
      valves: (tpl.valves || []).filter((v) => v.s > 50 && v.s < len - 50),
    });
  };
  const pending = [];
  for (const r of res.runs) {
    const tpl = r.terminal != null ? byTerm.get(r.terminal) : null;
    if (tpl && !used.has(tpl)) { used.add(tpl); take(r, tpl, true); } else pending.push(r);
  }
  for (const r of pending) {
    const i = r.role === 'main' ? mains.indexOf(r) : -1;
    const own = i >= 0 ? chain[i] : null;
    if (own && !used.has(own)) { used.add(own); take(r, own, true); continue; }
    take(r, (i >= 0 ? chain[Math.min(i, chain.length - 1)] : null) || net.find((o) => !byTerm.has(o.ends[1] ? ref(o.ends[1]) : '')) || src.run, false);
  }
  const drop = net.filter((r) => !used.has(r));
  if (ok) {
    const keep = runs.filter((r) => !net.includes(r));
    const cand = items.map((it, i) => ({ ...it.run, guid: it.reuse ? it.run.guid : '__new' + i, id: it.reuse ? it.run.id : null, points: it.points, ends: it.ends, flow: it.flow, shape: it.section.shape, w: it.section.w, h: it.section.h, valves: it.valves }));
    const bad = ok([...keep, ...cand]);
    if (bad) return { ok: false, why: 'layout', terminal: null };
  }
  return { ok: true, items, drop };
}

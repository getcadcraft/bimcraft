/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/slope-follow.js — 0.15 MW.618: when the slope or an end height of a pipe, duct or cable tray changes, the runs joined to the ends that
 * move go with them. DOM-free, no model: plain runs. A joined run is moved up or down as a whole, so it KEEPS its slope; a run whose end
 * sits on a leg of the changed run (a branch at a tee) follows the leg's new height there; the runs joined to those go the same way. A run
 * end that is fixed to a port of a piece of equipment cannot move: the change is refused, with that end's port, and nothing changes.
 *
 *   planSlope(runs, guid, change, { tol }) → { ok: true, runs: Map(guid → { points, slope, dz }), count } | { ok: false, key, fill? }
 *     runs   [{ guid, kind, points: [[x, y, z]], slope, ends: [fixed | null, fixed | null] }]   fixed = { eq, port } (as readRuns gives)
 *     change { slope, from: 'first' | 'last' | 'middle' }   the fall (the corner at `from` keeps its height), or
 *            { first, last }   the drawn heights of the two ends (mm; one of them may be left out)
 *   Keys: mep.err.slope (a fall outside 0 .. 20 %), mep.err.endheights (an end height that makes the run rise), mep.err.slope.port (a fixed end
 *   would have to move: fill { eq, port, guid }), mep.err.slope.loop (the joined runs run round to a run that already moved by another amount).
 */
import { vertexHeights, withSlope, withEndHeights, heightAlong } from './slope.js';

const sub3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hyp2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const MIN_D = 0.05;   // mm: a height change smaller than this is none

/** A run's corners as drawn: its points with the fall applied. */
export const drawn = (r, slope = r.slope || 0, pts = r.points) => { const h = vertexHeights(pts, slope); return pts.map((q, i) => [q[0], q[1], h[i]]); };

export function planSlope(runs, guid, change, { tol = 2 } = {}) {
  const tgt = runs.find((r) => r.guid === guid);
  if (!tgt) return { ok: false, key: 'mep.err.none' };
  const old = new Map(runs.map((r) => [r.guid, drawn(r)]));
  let points, slope;
  if (change.slope !== undefined) {
    slope = Number(change.slope);
    if (!Number.isFinite(slope) || slope < 0 || slope >= 0.2) return { ok: false, key: 'mep.err.slope' };
    points = withSlope(tgt.points, slope, change.from || 'first', tgt.slope || 0);
  } else {
    const V = old.get(guid), first = Number.isFinite(change.first) ? change.first : V[0][2], last = Number.isFinite(change.last) ? change.last : V[V.length - 1][2];
    const o = withEndHeights(tgt.points, first, last);
    if (!o || o.slope >= 0.2) return { ok: false, key: 'mep.err.endheights' };
    points = o.points; slope = o.slope;
  }
  const out = new Map([[guid, { points, slope, dz: 0 }]]);
  const nowV = drawn(tgt, slope, points), oldV = old.get(guid);
  const end = (r, k) => (k ? r.points.length - 1 : 0);
  let fail = null;
  const queue = [];   // [run, end index (0 | 1) that joins, dz]
  const refuseEnd = (r, k) => { fail = { ok: false, key: 'mep.err.slope.port', fill: { eq: r.ends[k].eq, port: r.ends[k].port, guid: r.guid } }; };

  /** Every other run with an end at the old 3D place `p` (excluding `skip`), and every run with an end on a leg of `r` (tee). */
  const joinedAt = (p, skip) => {
    const hits = [];
    for (const o of runs) {
      if (skip.has(o.guid) || o.kind !== tgt.kind) continue;
      const V = old.get(o.guid);
      for (const k of [0, 1]) if (sub3(V[end(o, k)], p) <= tol) hits.push([o, k]);
    }
    return hits;
  };
  const onLegs = (r, skip) => {
    const hits = [], V = old.get(r.guid);
    for (const o of runs) {
      if (skip.has(o.guid) || o.kind !== tgt.kind) continue;
      const W = old.get(o.guid);
      for (const k of [0, 1]) {
        const q = W[end(o, k)];
        if (V.some((v) => sub3(v, q) <= tol)) continue;   // at a corner or an end: joinedAt has it
        for (let i = 1; i < V.length; i++) {
          const a = V[i - 1], b = V[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          if (L < 1e-6) continue;
          const t = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1]) + (q[2] - a[2]) * (b[2] - a[2])) / (L * L);
          if (t <= 0 || t >= 1) continue;
          if (Math.hypot(q[0] - a[0] - (b[0] - a[0]) * t, q[1] - a[1] - (b[1] - a[1]) * t, q[2] - a[2] - (b[2] - a[2]) * t) <= tol) { hits.push([o, k, r.guid]); break; }
        }
      }
    }
    return hits;
  };
  const carry = (o, k, dz) => {
    if (fail || Math.abs(dz) < MIN_D) return;
    const prev = out.get(o.guid);
    if (prev) { if (Math.abs(prev.dz - dz) > MIN_D) fail = { ok: false, key: 'mep.err.slope.loop', fill: { guid: o.guid } }; return; }
    for (const j of [0, 1]) if (o.ends[j]) { refuseEnd(o, j); return; }   // the whole run moves: any end fixed to a port stops it
    out.set(o.guid, { points: o.points.map((q) => [q[0], q[1], (q[2] || 0) + dz]), slope: o.slope || 0, dz });
    queue.push([o, dz]);
  };

  // the ends of the changed run that move, and the legs that move at a tee
  for (const k of [0, 1]) {
    const d = nowV[end(tgt, k)][2] - oldV[end(tgt, k)][2];
    if (Math.abs(d) < MIN_D) continue;
    if (tgt.ends[k]) { refuseEnd(tgt, k); return fail; }
    for (const [o, j] of joinedAt(oldV[end(tgt, k)], new Set([guid]))) carry(o, j, d);
  }
  if (fail) return fail;
  for (const [o, k] of onLegs(tgt, new Set([guid]))) {
    const q = old.get(o.guid)[end(o, k)], dz = heightAlong(points, slope, [q[0], q[1]]) - heightAlong(tgt.points, tgt.slope || 0, [q[0], q[1]]);
    carry(o, k, dz);
  }
  // each run moved as a whole takes the runs at its other ends and on its legs with it
  while (queue.length && !fail) {
    const [r, dz] = queue.shift();
    const V = old.get(r.guid), skip = new Set(out.keys());
    for (const k of [0, 1]) for (const [o, j] of joinedAt(V[end(r, k)], skip)) carry(o, j, dz);
    for (const [o, j] of onLegs(r, new Set(out.keys()))) carry(o, j, dz);
  }
  if (fail) return fail;
  return { ok: true, runs: out, count: out.size };
}

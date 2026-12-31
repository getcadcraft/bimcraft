/* SPDX-License-Identifier: Apache-2.0 */
/**
 * line-elements.js — one way to read and change every element BimCraft draws on a base line (MW.271), so Trim / extend, Corner,
 * Split, Offset and Align work on them as they do on walls. No DOM: tools/bimcraft-test/line-elements-test.mjs runs it in Node.
 * Plan millimetres in the level's own axes.
 *
 * Kinds: wall, beam, pipe and duct runs, railing, curtain system drawn along a line (a rectangle standing upright), room separator
 * and area boundary, upright reference plane, grid line. Drawing and model lines (and the grid lines of an imported file) are
 * `edgeOnly`: something to trim to, never changed. MW.660: an open drafting polyline is also listed once whole, `trimOnly`: Trim cuts
 * and extends it along its own path (Corner, Split, Offset and Align leave it alone). Runs and railings are paths: their own corners stay, and a trim works on the
 * path. MW.1183: a straight ramp (its run; a new one sets it by length) and a strip footing drawn along its own line are line elements
 * too; a curved ramp is edgeOnly. The strip of a foundation made from the walls and roof or face glazing are not.
 *
 *   readLineElements(w, storeyId) → [{ kind, guid, id, storey, a, b, pts, t, tag?, edgeOnly? }]   runs: pts = [x, y, z] (slope applied)
 *   lineOf(el) → { a, b, half }
 *   hitLine(list, p, tol) → { el, seg: { a, b }, s (mm along the path), at, sc, d } | null
 *   setLines([{ el, a, b, pts? }]) → op      new ends (one undo step); pipes and ducts keep each point's height along the run
 *   splitLine(el, s) → op                    two elements of the same type and settings meeting s mm along it (not walls: splitWall)
 *   offsetLine(el, d) → op                   a copy d mm to the left (+) or right (−) of its direction
 *   moveLines([{ el, dx, dy }]) → op         moved without changing shape (Align); moveLinesIn(w, moves) inside a writer
 * Errors (lang keys): line.err.gone, line.err.split.grid, line.err.split.end, line.err.fixed (a run end fixed to equipment).
 * A pinned element refuses every change (pin-core.js), as walls do.
 */
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { readWalls } from './model-walls.js';
import { reshapeWallsIn } from './model-trim.js';
import { readBeams, remakeBeam, writeBeamIn } from './model-beams.js';
import { readRuns, runVertices, sectionOf, setRunIn, placeRunIn, regenMep } from './mep-model.js';
import { readRailings, setRailingIn, placeRailingIn } from './res-railing.js';
import { readCurtains, setCurtainIn, copyCurtainIn } from './model-curtain.js';
import { sliceTop } from './curtain-top.js';   // MW.1408: a system's top profile follows a trim and a split
import { readBounds, changeBound, addBound } from './room-bounds.js';
import { syncDerived } from './model-slabs.js';
import { readRefPlanes, setRefPlaneIn, copyRefPlaneIn, readModelLines, linePoints3, localOf } from './model-workplane.js';
import { readGrids, toPlan, changeGridAxisIn, moveGridAxes } from './model-grids.js';
import { readDrafting, setLinePointsIn as changeDraftingIn, isUpright } from './drafting.js';
import { fromPlane, frame as makeFrame } from './workplane/plane.js';
import { pinGuard } from './pin-core.js';
import { readRamps, rampLayout, changeRampIn, writeRampIn, moveRampIn, xformRampIn, RAMP_DEFAULTS } from './model-ramps.js';   // MW.1183
import { readFootings, writeFooting, regenStrips } from './model-footings.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const dist3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], (p[2] || 0) - (q[2] || 0));
const unit = (a, b) => { const L = dist(a, b) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
const xy = (p) => [p[0], p[1]];
const el = (kind, x, a, b, extra = {}) => ({ kind, guid: x.guid, id: x.id, storey: x.storey, a: xy(a), b: xy(b), pts: [xy(a), xy(b)], t: 0, ...extra });

export const lineOf = (e) => ({ a: e.a, b: e.b, half: (e.t || 0) / 2 });

/** An upright rectangle drawn along a line: its u and v range, else null. */
function uprightCurtain(c) {
  if (c.source !== 'line' || c.bulge || Math.abs(c.frame.y[2]) < 0.999 || c.outline.length !== 4) return null;   // FX.1112: an arc system has no straight line to trim or stretch
  const us = c.outline.map((p) => p[0]), vs = c.outline.map((p) => p[1]);
  const r = { u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
  return c.outline.every((p) => (Math.abs(p[0] - r.u0) < 0.5 || Math.abs(p[0] - r.u1) < 0.5) && (Math.abs(p[1] - r.v0) < 0.5 || Math.abs(p[1] - r.v1) < 0.5)) ? r : null;
}
const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

export function readLineElements(w, storey) {
  const out = [], safe = (fn) => { try { fn(); } catch (e) { console.error(e); } };
  safe(() => { for (const x of readWalls(w, storey)) out.push(el('wall', x, x.a, x.b, { t: x.t, bulge: x.bulge || 0 })); });
  safe(() => { for (const x of readBeams(w, storey)) out.push(el('beam', x, x.a, x.b, { t: x.width, bulge: x.bulge || 0 })); });
  safe(() => {
    for (const r of readRuns(w)) {
      if (r.storey !== storey) continue;
      const V = runVertices(r), sec = sectionOf(r);
      if (V.length < 2) continue;
      out.push({ kind: r.kind === 'duct' ? 'duct' : 'pipe', guid: r.guid, id: r.id, parts: r.parts, storey, a: xy(V[0]), b: xy(V[V.length - 1]), pts: V, t: (r.kind === 'duct' ? sec?.w : sec?.od) || 0 });
    }
  });
  safe(() => { for (const r of readRailings(w)) if (r.storey === storey && r.points.length >= 2) out.push({ ...el('railing', r, r.points[0], r.points[r.points.length - 1], { t: 60 }), pts: r.points.map(xy) }); });
  safe(() => {
    for (const c of readCurtains(w)) {
      const R = c.storey === storey && uprightCurtain(c);
      if (!R) continue;
      const P = localOf(w, storey).P;
      out.push(el('curtain', c, P(fromPlane(c.frame, R.u0, R.v0)), P(fromPlane(c.frame, R.u1, R.v0)), { t: c.mullion.depth, parts: c.parts }));
    }
  });
  safe(() => {   // MW.1183: ramps (a curved one only to trim to) and drawn strip footings
    for (const r of readRamps(w)) {
      if (r.storey !== storey) continue;
      if (r.shape === 'curved') {
        const L = rampLayout(r, r.riseUsed);
        if (!L.error) out.push({ ...el('ramp', r, L.arrowPts[0], L.arrowPts[L.arrowPts.length - 1], { t: r.width, parts: r.parts, edgeOnly: true, curvedRamp: true }), pts: L.arrowPts });
        continue;
      }
      const a = r.start, g = r.angle * Math.PI / 180;
      out.push(el('ramp', r, a, [a[0] + Math.cos(g) * r.runUsed, a[1] + Math.sin(g) * r.runUsed], { t: r.width, parts: r.parts, mode: r.mode }));
    }
  });
  safe(() => { for (const f of readFootings(w, storey)) if (f.kind === 'strip') out.push(el('footing', f, f.a, f.b, { t: f.width })); });
  safe(() => { for (const x of readBounds(w, storey)) out.push(el('separator', x, x.a, x.b)); });
  safe(() => {
    for (const r of readRefPlanes(w)) {
      if (r.storey !== storey || Math.abs(r.frame.y[2]) < 0.999) continue;
      const P = localOf(w, storey).P;
      out.push(el('refplane', r, P(fromPlane(r.frame, 0, r.base)), P(fromPlane(r.frame, r.length, r.base))));
    }
  });
  safe(() => {
    for (const g of toPlan(w, storey, readGrids(w))) for (const x of g.axes) if (dist(x.a, x.b) >= 1) out.push({ kind: 'grid', guid: 'grid:' + g.guid + ':' + x.tag, id: g.id, tag: x.tag, storey, a: x.a, b: x.b, pts: [x.a, x.b], t: 0, ...(g.own && x.tag ? {} : { edgeOnly: true }) });
  });
  safe(() => {
    const lv = w.guidOf(storey);
    for (const d of readDrafting(w)) {
      if (d.kind !== 'lines' || isUpright(d.view) || !(d.view === 'plan:' + lv || d.storey === storey)) continue;
      const P = d.closed ? [...d.pts, d.pts[0]] : d.pts;
      for (let i = 1; i < P.length; i++) out.push({ kind: 'drawn', guid: (d.guid || d.id) + ':' + i, id: d.id, storey, a: P[i - 1], b: P[i], pts: [P[i - 1], P[i]], t: 0, edgeOnly: true });
      // MW.660: after its pieces, so a click that picks an edge still takes one piece
      if (!d.closed && d.guid && d.pts.length >= 2) out.push({ kind: 'draftline', guid: d.guid, id: d.id, storey, a: d.pts[0], b: d.pts[d.pts.length - 1], pts: d.pts, t: 0, edgeOnly: true, trimOnly: true });
    }
  });
  safe(() => {
    for (const l of readModelLines(w)) {
      if (l.storey !== storey || Math.abs(l.frame.n[2]) < 0.999) continue;
      const P = linePoints3(l).map(localOf(w, storey).P);
      if (l.closed && P.length > 2) P.push(P[0]);
      for (let i = 1; i < P.length; i++) out.push({ kind: 'drawn', guid: l.guid + ':' + i, id: l.id, storey, a: xy(P[i - 1]), b: xy(P[i]), pts: [xy(P[i - 1]), xy(P[i])], t: 0, edgeOnly: true });
    }
  });
  return out;
}

/** The element under plan point p: within half its width and `tol`; nearest face first, then nearest line. */
export function hitLine(list, p, tol) {
  let best = null;
  for (const e of list) {
    let s0 = 0;
    for (let i = 0; i + 1 < e.pts.length; i++) {
      const a = e.pts[i], b = e.pts[i + 1], L = dist(a, b);
      if (L < 1) continue;
      const u = unit(a, b), s = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], d = Math.abs((p[0] - a[0]) * -u[1] + (p[1] - a[1]) * u[0]);
      if (s >= -tol && s <= L + tol) {
        const sc = Math.max(0, d - (e.t || 0) / 2), cs = Math.max(0, Math.min(L, s));
        if (sc <= tol && (!best || sc < best.sc - 1e-9 || (sc <= best.sc + 1e-9 && d < best.d))) best = { el: e, seg: { a: xy(a), b: xy(b) }, s: s0 + cs, at: [a[0] + u[0] * cs, a[1] + u[1] * cs], sc, d };
      }
      s0 += L;
    }
  }
  return best;
}

// ---- paths with heights ----
/** Where plan point q lies on the path V (its end legs run on past the ends): { s (plan), s3 (3D), z }. */
export function onPath(V, q) {
  const legs = [];
  let s0 = 0, t0 = 0;
  for (let i = 0; i + 1 < V.length; i++) {
    const a = V[i], b = V[i + 1], L = dist(a, b);
    if (L >= 1) legs.push({ a, b, L, s0, t0 });
    s0 += L; t0 += dist3(a, b);
  }
  let best = null;
  legs.forEach((g, i) => {
    const u = unit(g.a, g.b);
    let t = ((q[0] - g.a[0]) * u[0] + (q[1] - g.a[1]) * u[1]) / g.L;
    if (i > 0) t = Math.max(0, t);
    if (i < legs.length - 1) t = Math.min(1, t);
    const off = Math.hypot(q[0] - (g.a[0] + (g.b[0] - g.a[0]) * t), q[1] - (g.a[1] + (g.b[1] - g.a[1]) * t));
    if (!best || off < best.off) best = { off, s: g.s0 + t * g.L, s3: g.t0 + t * dist3(g.a, g.b), z: (g.a[2] || 0) + ((g.b[2] || 0) - (g.a[2] || 0)) * t };
  });
  return best || { off: 0, s: 0, s3: 0, z: V[0]?.[2] || 0 };
}
const withZ = (V, pts) => pts.map((q) => [q[0], q[1], q.length > 2 && Number.isFinite(q[2]) ? q[2] : onPath(V, q).z]);
/** Actual 3D points back to a run's stored points: its slope is taken off along the way again when it is read. */
function stored(V, slope) {
  let fall = 0;
  return V.map((q, i) => { if (i) fall += (slope || 0) * dist(V[i - 1], q); return [q[0], q[1], q[2] + fall]; });
}
const len3 = (V) => V.reduce((s, q, i) => (i ? s + dist3(V[i - 1], q) : 0), 0);
/** Things placed along a run by distance from its start (valves, instruments, field welds) between lo and hi, measured from lo. */
function along(r, lo, hi) {
  const keep = (s) => s >= lo - 0.5 && s <= hi + 0.5, at = (s) => Math.max(0, s - lo);
  return {
    valves: (r.valves || []).filter((v) => keep(v.s)).map((v) => ({ ...v, s: at(v.s) })),
    instruments: (r.instruments || []).filter((v) => keep(v.s)).map((v) => ({ ...v, s: at(v.s) })),
    fieldWelds: (r.fieldWelds || []).filter(keep).map(at),
  };
}

// ---- finding the element again inside a writer ----
const find = (list, guid) => list.find((x) => x.guid === guid) || refuse('line.err.gone');
const pin = (w, id) => pinGuard(w, id);
export const RAMP_LEAST = 300;   // MW.1183: the least run either part of a split ramp keeps, mm
/** A plan vector of a level as a model-mm vector (curtain systems and reference planes are held in model mm). */
function worldVec(w, storey, d) {
  const L = localOf(w, storey), X = L.D([1, 0, 0]), Y = L.D([0, 1, 0]);   // the model axes seen from the level
  return [d[0] * X[0] + d[1] * X[1], d[0] * Y[0] + d[1] * Y[1], 0];
}
const shiftFrame = (F, v) => ({ ...F, o: [F.o[0] + v[0], F.o[1] + v[1], F.o[2] + v[2]] });

/** A curtain system's grid over a new length: lines inside stay where they are, a spaced grid carries on into the new part. */
function gridOver(lines, u0, u1, was0, was1, spacing) {
  const out = (lines || []).filter((l) => l.at > u0 + 1 && l.at < u1 - 1);
  const m = lines?.[0]?.m ?? true;
  if (spacing > 1) {
    const hi = lines?.length ? lines[lines.length - 1].at : was0, lo = lines?.length ? lines[0].at : was1;
    if (u1 > was1 + 1) for (let at = hi + spacing; at < u1 - 1; at += spacing) if (at > u0 + 1) out.push({ at, m });
    if (u0 < was0 - 1) for (let at = lo - spacing; at > u0 + 1; at -= spacing) if (at < u1 - 1) out.unshift({ at, m });
  }
  return out.sort((a, b) => a.at - b.at);
}

export function setLines(changes) {
  const list = changes.map((c) => ({ el: { kind: c.el.kind, guid: c.el.guid, storey: c.el.storey, tag: c.el.tag, a: [...c.el.a], b: [...c.el.b] }, a: xy(c.a), b: xy(c.b), pts: c.pts ? c.pts.map((p) => [...p]) : null }));
  return op((w) => {
    const walls = [], runStoreys = new Set(), roomStoreys = new Set(), stripStoreys = new Set(), made = [];
    for (const c of list) {
      const { kind, guid, storey } = c.el;
      if (kind === 'wall') { walls.push({ guid, a: c.a, b: c.b }); continue; }
      if (kind === 'beam') {
        const x = find(readBeams(w), guid);
        pin(w, x.id);
        made.push(remakeBeam(w, { ...x, a: c.a, b: c.b }));
      } else if (kind === 'pipe' || kind === 'duct') {
        const r = find(readRuns(w), guid);
        pin(w, r.id);
        const V = runVertices(r), next = withZ(V, c.pts || [c.a, c.b]);
        if (r.ends?.[0] && dist(next[0], V[0]) > 0.5) refuse('line.err.fixed');
        if (r.ends?.[1] && dist(next[next.length - 1], V[V.length - 1]) > 0.5) refuse('line.err.fixed');
        const lo = onPath(V, next[0]).s3;
        made.push(setRunIn(w, { ...r, ...along(r, lo, lo + len3(next)), points: stored(next, r.slope) }));
        runStoreys.add(r.storey);
      } else if (kind === 'railing') {
        const r = find(readRailings(w), guid);
        pin(w, r.id);
        made.push(setRailingIn(w, { ...r, points: (c.pts || [c.a, c.b]).map(xy) }));
      } else if (kind === 'draftline') {   // MW.660
        const x = find(readDrafting(w), guid);
        pin(w, x.id);
        made.push(...changeDraftingIn(w, x, (c.pts || [c.a, c.b]).map(xy)));
      } else if (kind === 'curtain') {
        const x = find(readCurtains(w), guid), R = uprightCurtain(x);
        if (!R) refuse('line.err.gone');
        pin(w, x.id);
        const P = localOf(w, storey).P, a0 = P(fromPlane(x.frame, R.u0, R.v0)), u = unit(a0, P(fromPlane(x.frame, R.u1, R.v0)));
        const at = (p) => R.u0 + (p[0] - a0[0]) * u[0] + (p[1] - a0[1]) * u[1];
        let u0 = Math.min(at(c.a), at(c.b)), u1 = Math.max(at(c.a), at(c.b)), frame = x.frame;
        const off = (p) => Math.abs((p[0] - a0[0]) * u[1] - (p[1] - a0[1]) * u[0]);
        if (Math.max(off(c.a), off(c.b)) > 0.5) {   // MW.1675: an end dragged off the line: the system turns about its other end
          const b0 = P(fromPlane(x.frame, R.u1, R.v0));
          let [s, e] = [c.a, c.b];
          if ((e[0] - s[0]) * u[0] + (e[1] - s[1]) * u[1] < 0) [s, e] = [e, s];
          const len = dist(s, e);
          if (!(len > 1)) refuse('line.err.gone');
          const keepEnd = dist(e, b0) < dist(s, a0), fixed = keepEnd ? e : s, uf = keepEnd ? R.u1 : R.u0;
          const d = worldVec(w, storey, [(e[0] - s[0]) / len, (e[1] - s[1]) / len]);
          const o0 = P(x.frame.o), move = worldVec(w, storey, [fixed[0] - o0[0], fixed[1] - o0[1]]);
          const y = x.frame.y, cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
          const sign = cross(x.frame.x, y).reduce((t, v, i) => t + v * x.frame.n[i], 0) >= 0 ? 1 : -1;
          frame = makeFrame([x.frame.o[0] + move[0] - d[0] * uf, x.frame.o[1] + move[1] - d[1] * uf, x.frame.o[2]], cross(d, y).map((v) => v * sign), d);
          u0 = keepEnd ? R.u1 - len : R.u0; u1 = keepEnd ? R.u1 : R.u0 + len;
        }
        made.push(setCurtainIn(w, { ...x, frame, outline: rect(u0, u1, R.v0, R.v1), linesU: gridOver(x.linesU, u0, u1, R.u0, R.u1, x.spacingU), topProfile: sliceTop(x.topProfile, u0 - R.u0, u1 - R.u0) }));
      } else if (kind === 'ramp') {   // MW.1183: the new ends set its length; the rise stays
        const r = find(readRamps(w), guid);
        let angle = Math.atan2(c.b[1] - c.a[1], c.b[0] - c.a[0]) * 180 / Math.PI;
        if (Math.abs(((angle - r.angle) % 360 + 540) % 360 - 180) < 1e-4) angle = r.angle;
        made.push(changeRampIn(w, guid, { start: c.a, angle, mode: 'length', length: dist(c.a, c.b) }).id);
      } else if (kind === 'footing') {
        const f = find(readFootings(w), guid);
        pin(w, f.id);
        made.push(writeFooting(w, { ...f, a: c.a, b: c.b }));
        stripStoreys.add(f.storey);
      } else if (kind === 'separator') {
        pin(w, find(readBounds(w), guid).id);
        const x = changeBound(w, guid, { a: c.a, b: c.b });
        if (x.kind === 'room') roomStoreys.add(x.storey);
        made.push(x.id);
      } else if (kind === 'refplane') {
        const x = find(readRefPlanes(w), guid), P = localOf(w, storey).P;
        pin(w, x.id);
        const a0 = P(fromPlane(x.frame, 0, x.base)), u = unit(a0, P(fromPlane(x.frame, x.length, x.base)));
        const at = (p) => (p[0] - a0[0]) * u[0] + (p[1] - a0[1]) * u[1];
        const s0 = Math.min(at(c.a), at(c.b)), s1 = Math.max(at(c.a), at(c.b));
        made.push(setRefPlaneIn(w, { ...x, frame: shiftFrame(x.frame, x.frame.x.map((v) => v * s0)), length: s1 - s0 }));
      } else if (kind === 'grid') {
        made.push(changeGridAxisIn(w, c.el.tag, { a: c.a, b: c.b, storey: w.guidOf(storey) }).id);
      } else refuse('line.err.gone');
    }
    if (walls.length) made.push(...reshapeWallsIn(w, walls).ids);
    for (const st of runStoreys) regenMep(w, st);
    for (const st of roomStoreys) syncDerived(w, st);
    for (const st of stripStoreys) regenStrips(w, st);
    return { id: made[0] ?? null, ids: made };
  });
}

export function splitLine(e, s) {
  const E = { kind: e.kind, guid: e.guid, storey: e.storey };
  return op((w) => {
    if (E.kind === 'grid') refuse('line.err.split.grid');
    const cut = (a, b, min) => {
      const L = dist(a, b);
      if (!(s >= min && s <= L - min)) refuse('line.err.split.end');
      const u = unit(a, b);
      return [a[0] + u[0] * s, a[1] + u[1] * s];
    };
    const { guid, storey } = E;
    let first, second;
    if (E.kind === 'beam') {
      const x = find(readBeams(w), guid);
      if (x.bulge) refuse('line.err.split.curved');
      pin(w, x.id);
      const p = cut(x.a, x.b, 100);
      const at = Math.hypot(p[0] - x.a[0], p[1] - x.a[1]);   // MW.1227: each blockout stays where it is, on the side its middle is
      first = remakeBeam(w, { ...x, b: p, cutB: '', blockouts: x.blockouts.filter((o) => o.along < at) });
      second = writeBeamIn(w, { ...x, guid: undefined, a: p, cutA: '', blockouts: x.blockouts.filter((o) => o.along >= at).map((o) => ({ ...o, along: o.along - at })) });
    } else if (E.kind === 'pipe' || E.kind === 'duct') {
      const r = find(readRuns(w), guid);
      pin(w, r.id);
      const V = runVertices(r);
      let total = 0;
      for (let i = 1; i < V.length; i++) total += dist(V[i - 1], V[i]);
      if (!(s >= 1 && s <= total - 1)) refuse('line.err.split.end');
      let s0 = 0, i = 0;
      while (i + 2 < V.length && s0 + dist(V[i], V[i + 1]) < s) { s0 += dist(V[i], V[i + 1]); i++; }
      const t = (s - s0) / dist(V[i], V[i + 1]), p = V[i].map((v, k) => v + (V[i + 1][k] - v) * t);
      const one = [...V.slice(0, i + 1), p].filter((q, k, l) => !k || dist3(q, l[k - 1]) > 0.5), two = [p, ...V.slice(i + 1)].filter((q, k, l) => !k || dist3(q, l[k - 1]) > 0.5);
      const s3 = len3(one);
      // MW.1240: a declared change of material stays with its end; the new ends at the cut carry none
      const mark = (end) => (r.matChange === end || r.matChange === 'both' ? { matChange: end, coupling: r.coupling } : { matChange: '', coupling: '' });
      // MW.1239: an indirect discharge mark stays with its end too
      const open = (end) => ({ indirect: r.indirect === end || r.indirect === 'both' ? end : '' });
      setRunIn(w, { ...r, ...along(r, 0, s3), ...mark('first'), ...open('first'), points: stored(one, r.slope), ends: [r.ends?.[0] || null, null] });
      const { id, parts, guid: g0, storey: st, ...rest } = r;
      void id; void parts; void g0;
      const made = placeRunIn(w, { ...rest, ...along(r, s3, len3(V)), ...mark('second'), ...open('second'), storey: w.guidOf(st), points: stored(two, r.slope), ends: [null, r.ends?.[1] || null], guid: w.gid(), cutFrom: guid });
      const after = readRuns(w);
      const newGuid = [...made.made.keys()][0];
      return { id: after.find((x) => x.guid === newGuid)?.parts[0] ?? null, ids: [...(after.find((x) => x.guid === guid)?.parts || []), ...made.ids] };
    } else if (E.kind === 'railing') {
      const r = find(readRailings(w), guid);
      pin(w, r.id);
      const V = r.points.map(xy);
      let total = 0;
      for (let i = 1; i < V.length; i++) total += dist(V[i - 1], V[i]);
      if (!(s >= 50 && s <= total - 50)) refuse('line.err.split.end');
      let s0 = 0, i = 0;
      while (i + 2 < V.length && s0 + dist(V[i], V[i + 1]) < s) { s0 += dist(V[i], V[i + 1]); i++; }
      const t = (s - s0) / dist(V[i], V[i + 1]), p = [V[i][0] + (V[i + 1][0] - V[i][0]) * t, V[i][1] + (V[i + 1][1] - V[i][1]) * t];
      const near = (q, k, l) => !k || dist(q, l[k - 1]) > 0.5;
      first = setRailingIn(w, { ...r, points: [...V.slice(0, i + 1), p].filter(near) });
      second = placeRailingIn(w, { height: r.height, base: r.base, kind: r.kind, profileId: r.profileId, spec: r.spec, typeId: r.typeId, level: r.level || w.guidOf(r.storey), points: [p, ...V.slice(i + 1)].filter(near) }).id;
    } else if (E.kind === 'curtain') {
      const x = find(readCurtains(w), guid), R = uprightCurtain(x);
      if (!R) refuse('line.err.gone');
      pin(w, x.id);
      if (!(s >= 100 && s <= R.u1 - R.u0 - 100)) refuse('line.err.split.end');
      const um = R.u0 + s, side = (u0, u1) => ({ outline: rect(u0, u1, R.v0, R.v1), linesU: x.linesU.filter((l) => l.at > u0 + 1 && l.at < u1 - 1), topProfile: sliceTop(x.topProfile, u0 - R.u0, u1 - R.u0) });
      // MW.1675: each half keeps the corner settings of the outer end it has
      second = copyCurtainIn(w, { ...x, ...side(um, R.u1), cornerSet: [null, x.cornerSet[1]] }, w.gid());
      first = setCurtainIn(w, { ...x, ...side(R.u0, um), cornerSet: [x.cornerSet[0], null] });
    } else if (E.kind === 'ramp') {   // MW.1183: the first ends and the second starts at the height the ramp has there
      const r = find(readRamps(w), guid);
      pin(w, r.id);
      if (r.shape === 'curved') refuse('line.err.ramp.curved');
      const L = rampLayout(r, r.riseUsed);
      if (L.error) refuse(L.error);
      if (!(s >= RAMP_LEAST && s <= L.run - RAMP_LEAST)) refuse('line.err.ramp.split.end');
      if (L.pieces.some((q) => q.kind === 'landing' && s > q.s0 + 0.5 && s < q.s1 - 0.5)) refuse('line.err.ramp.split.landing');
      const q = L.pieces.find((x) => x.kind === 'flight' && s <= x.s1 + 0.5);
      const z = q.z0 + (q.z1 - q.z0) * Math.max(0, Math.min(1, (s - q.s0) / (q.s1 - q.s0)));
      const at = L.P(s, 0);
      const { id, parts, storey: st, guid: g0, ...rest } = r;
      void parts; void g0;
      second = writeRampIn(w, { ...RAMP_DEFAULTS, ...rest, storey: w.guidOf(st), guid: w.gid(), start: at, mode: 'length', length: L.run - s, rise: r.riseUsed - z, base: (r.base || 0) + z }).id;
      first = changeRampIn(w, guid, { mode: 'length', length: s, rise: z, topLevel: '' }).id;
      void id;
    } else if (E.kind === 'footing') {
      const f = find(readFootings(w), guid);
      pin(w, f.id);
      const p = cut(f.a, f.b, f.width);
      second = writeFooting(w, { ...f, id: null, guid: undefined, a: p, b: f.b });
      first = writeFooting(w, { ...f, b: p });
      regenStrips(w, f.storey);
    } else if (E.kind === 'separator') {
      const x = find(readBounds(w), guid);
      pin(w, x.id);
      const p = cut(x.a, x.b, 1);
      first = changeBound(w, guid, { a: x.a, b: p }).id;
      second = addBound(w, { storey: x.storey, kind: x.kind, scheme: x.scheme, a: p, b: x.b }).id;
      if (x.kind === 'room') syncDerived(w, x.storey);
    } else if (E.kind === 'refplane') {
      const x = find(readRefPlanes(w), guid);
      pin(w, x.id);
      if (!(s >= 1 && s <= x.length - 1)) refuse('line.err.split.end');
      second = copyRefPlaneIn(w, { ...x, frame: shiftFrame(x.frame, x.frame.x.map((v) => v * s)), length: x.length - s }, w.gid(), x.name);
      first = setRefPlaneIn(w, { ...x, length: s });
    } else refuse('line.err.gone');
    void storey;
    return { id: second, ids: [first, second] };
  });
}

/** A path moved sideways by d (+ = left of its direction), corners mitred; points above one another (risers) stay so. */
export function offsetPoints(pts, d) {
  const P = pts.filter((q, i) => !i || dist(q, pts[i - 1]) >= 1);
  const n = P.slice(1).map((q, i) => { const u = unit(P[i], q); return [-u[1], u[0]]; });
  const moved = P.map((q, i) => {
    const a = n[i - 1] || n[i], b = n[i] || n[i - 1], k = 1 + a[0] * b[0] + a[1] * b[1];
    const m = k < 1e-6 ? a : [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
    return [q[0] + m[0] * d, q[1] + m[1] * d];
  });
  return pts.map((q) => { const m = moved[P.findIndex((p) => dist(p, q) < 1)]; return q.length > 2 ? [m[0], m[1], q[2]] : [m[0], m[1]]; });
}

export function offsetLine(e, d) {
  const E = { kind: e.kind, guid: e.guid, storey: e.storey, tag: e.tag, a: [...e.a], b: [...e.b] };
  const u0 = unit(E.a, E.b), n = [-u0[1], u0[0]], step = [n[0] * d, n[1] * d];
  if (E.kind === 'grid') return (ed) => moveGridAxes([{ tag: E.tag, d: step }], { storey: new ModelWriter(ed.W, ed.api, ed.mid).guidOf(E.storey), copy: true })(ed);
  return op((w) => {
    const { guid, storey } = E;
    let id;
    if (E.kind === 'beam') {
      const x = find(readBeams(w), guid);
      id = writeBeamIn(w, { ...x, guid: undefined, a: [x.a[0] + step[0], x.a[1] + step[1]], b: [x.b[0] + step[0], x.b[1] + step[1]] });
    } else if (E.kind === 'pipe' || E.kind === 'duct') {
      const r = find(readRuns(w), guid);
      const { id: i0, parts, guid: g0, storey: st, ...rest } = r;
      void i0; void parts; void g0;
      return placeRunIn(w, { ...rest, storey: w.guidOf(st), points: offsetPoints(r.points, d), ends: [null, null], guid: w.gid() });
    } else if (E.kind === 'railing') {
      const r = find(readRailings(w), guid);
      id = placeRailingIn(w, { height: r.height, base: r.base, kind: r.kind, profileId: r.profileId, spec: r.spec, typeId: r.typeId, level: r.level || w.guidOf(r.storey), points: offsetPoints(r.points, d) }).id;
    } else if (E.kind === 'curtain') {
      const x = find(readCurtains(w), guid);
      id = copyCurtainIn(w, { ...x, frame: shiftFrame(x.frame, worldVec(w, storey, step)) }, w.gid());
    } else if (E.kind === 'ramp') {   // MW.1183
      id = xformRampIn(w, guid, { pt: (p) => [p[0] + step[0], p[1] + step[1]], ang: (a) => a, flip: false }, w.gid()).id;
    } else if (E.kind === 'footing') {
      const f = find(readFootings(w), guid);
      id = writeFooting(w, { ...f, id: null, guid: undefined, a: [f.a[0] + step[0], f.a[1] + step[1]], b: [f.b[0] + step[0], f.b[1] + step[1]] });
      regenStrips(w, f.storey);
    } else if (E.kind === 'separator') {
      const x = find(readBounds(w), guid);
      id = addBound(w, { storey: x.storey, kind: x.kind, scheme: x.scheme, a: [x.a[0] + step[0], x.a[1] + step[1]], b: [x.b[0] + step[0], x.b[1] + step[1]] }).id;
      if (x.kind === 'room') syncDerived(w, x.storey);
    } else if (E.kind === 'refplane') {
      const x = find(readRefPlanes(w), guid);
      id = copyRefPlaneIn(w, { ...x, frame: shiftFrame(x.frame, worldVec(w, storey, step)) }, w.gid(), x.name);
    } else refuse('line.err.gone');
    return { id, ids: [id] };
  });
}

export function moveLinesIn(w, moves) {
  const runStoreys = new Set(), roomStoreys = new Set(), stripStoreys = new Set(), made = [];
  for (const m of moves) {
    const { kind, guid, storey } = m.el, d = [m.dx, m.dy], mv = (p) => (p.length > 2 ? [p[0] + d[0], p[1] + d[1], p[2]] : [p[0] + d[0], p[1] + d[1]]);
    if (kind === 'beam') {
      const x = find(readBeams(w), guid);
      pin(w, x.id);
      made.push(remakeBeam(w, { ...x, a: mv(x.a), b: mv(x.b) }));
    } else if (kind === 'pipe' || kind === 'duct') {
      const r = find(readRuns(w), guid);
      pin(w, r.id);
      if (r.ends?.[0] || r.ends?.[1]) refuse('line.err.fixed');
      made.push(setRunIn(w, { ...r, points: r.points.map(mv) }));
      runStoreys.add(r.storey);
    } else if (kind === 'railing') {
      const r = find(readRailings(w), guid);
      pin(w, r.id);
      made.push(setRailingIn(w, { ...r, points: r.points.map(mv) }));
    } else if (kind === 'curtain') {
      const x = find(readCurtains(w), guid);
      pin(w, x.id);
      made.push(setCurtainIn(w, { ...x, frame: shiftFrame(x.frame, worldVec(w, storey, d)) }));
    } else if (kind === 'ramp') {   // MW.1183: its shape stays
      pin(w, find(readRamps(w), guid).id);
      made.push(moveRampIn(w, guid, d[0], d[1]));
    } else if (kind === 'footing') {
      const f = find(readFootings(w), guid);
      pin(w, f.id);
      made.push(writeFooting(w, { ...f, a: mv(f.a), b: mv(f.b) }));
      stripStoreys.add(f.storey);
    } else if (kind === 'separator') {
      const x = find(readBounds(w), guid);
      pin(w, x.id);
      changeBound(w, guid, { a: mv(x.a), b: mv(x.b) });
      if (x.kind === 'room') roomStoreys.add(x.storey);
      made.push(x.id);
    } else if (kind === 'refplane') {
      const x = find(readRefPlanes(w), guid);
      pin(w, x.id);
      made.push(setRefPlaneIn(w, { ...x, frame: shiftFrame(x.frame, worldVec(w, storey, d)) }));
    } else if (kind === 'grid') {
      made.push(changeGridAxisIn(w, m.el.tag, { a: mv(m.el.a), b: mv(m.el.b), storey: w.guidOf(storey) }).id);
    } else refuse('line.err.gone');
  }
  for (const st of runStoreys) regenMep(w, st);
  for (const st of roomStoreys) syncDerived(w, st);
  for (const st of stripStoreys) regenStrips(w, st);
  return made;
}
export function moveLines(moves) {
  const list = moves.map((m) => ({ el: { ...m.el }, dx: m.dx, dy: m.dy }));
  return op((w) => { const ids = moveLinesIn(w, list); return { id: ids[0] ?? null, ids }; });
}

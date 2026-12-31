/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-dim-holds.js — MW.542: Lock this dimension between a grid line, a column, a door or window or a wall end. The hold is the ordinary
 * 'dim' hold with `pair` and `follow` (lib/walls/hold.js pairFollow / pairCheck); this module knows the model. keepDimHolds runs at the end
 * of every model change (model-ops.js op), so however an element was moved the follower comes along in the same undo step.
 */
import { op, settleFor, afterWallMoveFor } from './model-ops.js';
import { readWalls, updateWall } from './model-walls.js';
import { readOpenings, updateOpening } from './model-openings.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readGrids, toPlan, changeGridAxisIn } from './model-grids.js';
import { readWallDimensions, resolveDimension, saveWallDimensionIn } from './wall-dimensions.js';
import { readHolds, holdPlan, writeHoldsIn } from './wall-tools.js';
import { isPinned } from './pin-core.js';
import { syncResidential } from './res-follow.js';
import { squareMove } from './wall-square.js';
import { pairFollow, pairCheck, distanceTo, chainOf } from './walls/hold.js';
import { plainPair, refKind, refKey, pairGeom, refLine, refPoint } from './wall-dim-refs.js';
import { val } from './ifc-util.js';
import { t as tr } from './i18n.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const parallel = (a, b) => Math.abs(a[0] * b[1] - a[1] * b[0]) < Math.sin(0.5 * Math.PI / 180);

/** What the points of a level's dimensions can sit on, in that level's plan. `walls` = readWalls(w). */
export function dimContext(w, storey, walls = readWalls(w)) {
  let grids = [], columns = [], openings = [];
  try { grids = toPlan(w, storey, readGrids(w)).flatMap((g) => g.axes.map((a) => ({ tag: a.tag, a: a.a, b: a.b, id: g.id }))); } catch (e) { /* no grid */ }
  try { columns = readColumns(w, storey); } catch (e) { /* none */ }
  try { openings = readOpenings(w, storey, walls); } catch (e) { /* none */ }
  return { grids, columns, openings };
}
/** The model element of a reference: { id, pinned }. */
function element(w, ref, walls, ctx) {
  const k = refKind(ref);
  const id = k === 'grid' ? ctx.grids.find((g) => g.tag === ref.grid)?.id : k === 'column' ? ctx.columns.find((c) => c.guid === ref.column)?.id
    : k === 'opening' ? ctx.openings.find((o) => o.guid === ref.opening)?.id : walls.find((x) => x.guid === ref.wall)?.id;
  return { id, pinned: id !== undefined && isPinned(w, id) };
}
/** Which side would follow a lock on this dimension → { follow } | { err } (for Properties and for making the hold). */
export function followOf(w, d, walls = readWalls(w), ctx = dimContext(w, d.storey, walls)) {
  if (plainPair(d.refs)) return { follow: 1 };
  return pairFollow(d.refs.map(refKind), d.refs.map((r) => element(w, r, walls, ctx).pinned));
}
/** The elements that already follow a lock, each with the direction it is held in: [{ key, dir, kind }]. */
function followers(w, walls, holds) {
  const out = [], dims = readWallDimensions(w), normal = (x) => { const u = [x.b[0] - x.a[0], x.b[1] - x.a[1]], L = Math.hypot(u[0], u[1]) || 1; return [-u[1] / L, u[0] / L]; };
  for (const h of holds) {
    if (h.kind === 'line' || h.kind === 'eq') for (const g of h.kind === 'eq' ? h.walls.slice(1, -1) : [h.wall]) { const x = walls.find((y) => y.guid === g); if (x) out.push({ key: 'w:' + g, dir: normal(x), kind: h.kind }); }
    if (h.kind !== 'dim' || !h.pair) continue;
    const d = dims.find((x) => x.id === h.dim || x.guid === h.dim), r = d && !d.issue ? pairGeom(d.refs, walls.filter((x) => x.storey === d.storey), dimContext(w, d.storey, walls)) : null;
    if (r) out.push({ key: refKey(d.refs[h.follow]), dir: r.dir, kind: 'dim' });
  }
  return out;
}
/** A wall that already follows a lock in this direction refuses a second one (walls.err.twolocks). */
export function oneLockPerWall(w, walls, wallGuid, dir) {
  if (followers(w, walls, readHolds(w)).some((f) => f.kind === 'dim' && f.key === 'w:' + wallGuid && parallel(f.dir, dir))) refuse('walls.err.twolocks');
}
/** A plain wall-to-wall lock between two walls that both already follow other locks could never be kept. */
export function plainLockFits(w, walls, d) {
  if (!plainPair(d.refs)) return;
  const r = resolveDimension(d, walls);
  if (r.status !== 'ok') return;
  const u = [(r.b[0] - r.a[0]) / r.value, (r.b[1] - r.a[1]) / r.value], mine = followers(w, walls, readHolds(w)).filter((f) => f.kind === 'dim' && parallel(f.dir, u));
  if (d.refs.every((ref) => mine.some((f) => f.key === 'w:' + ref.wall))) refuse('walls.err.twolocks');
}
/** The hold of a pair, checked and complete: refused in words when it cannot be kept. */
export function pairHold(w, h, d, walls) {
  const level = walls.filter((x) => x.storey === d.storey), ctx = dimContext(w, d.storey, walls), r = resolveDimension(d, walls, ctx), g = r.status === 'ok' ? pairGeom(d.refs, level, ctx) : null;
  if (!g) refuse('walls.err.holdnone');
  const f = followOf(w, d, walls, ctx);
  if (f.err) refuse(f.err);
  const kinds = d.refs.map(refKind);
  if (kinds.every((k) => k === 'wall' || k === 'grid')) {
    const [a, b] = d.refs.map((ref) => refLine(ref, level, ctx));
    if (distanceTo(a, b) === null) refuse('walls.err.notparallel');
  }
  const key = refKey(d.refs[f.follow]);
  for (const x of followers(w, walls, readHolds(w).filter((y) => y.dim !== h.dim))) if (x.key === key && parallel(x.dir, g.dir)) refuse(x.kind === 'eq' ? 'walls.err.held' : 'walls.err.twolocks');
  return { ...h, value: r.value, pair: true, follow: f.follow };
}
/** Is everything a pair hold names still there? (liveHolds drops it otherwise.) */
export function pairAlive(w, h) {
  const d = readWallDimensions(w).find((x) => x.id === h.dim || x.guid === h.dim);
  if (!d) return false;
  if (d.issue) return true;
  const walls = readWalls(w);
  return resolveDimension(d, walls, dimContext(w, d.storey, walls)).status !== 'missing';
}

/** Move the follower of a dimension by `shift` (plan mm of its level). */
function moveFollower(w, d, ref, shift, walls, ctx) {
  const el = element(w, ref, walls, ctx), k = refKind(ref);
  if (el.pinned) refuse('walls.err.dimpinned');
  if (k === 'column') { const c = ctx.columns.find((x) => x.guid === ref.column); remakeColumn(w, { ...c, at: [c.at[0] + shift[0], c.at[1] + shift[1]] }); return; }
  if (k === 'grid') {
    const x = ctx.grids.find((g) => g.tag === ref.grid), add = (p) => [p[0] + shift[0], p[1] + shift[1]];
    changeGridAxisIn(w, ref.grid, { a: add(x.a), b: add(x.b), storey: val(w.api.GetLine(w.mid, d.storey, false).GlobalId) });
    return;
  }
  if (k === 'opening') {
    const o = ctx.openings.find((x) => x.guid === ref.opening), host = walls.find((x) => x.guid === o.wallGuid);
    const L = Math.hypot(host.b[0] - host.a[0], host.b[1] - host.a[1]), off = o.offset + (shift[0] * (host.b[0] - host.a[0]) + shift[1] * (host.b[1] - host.a[1])) / L;
    if (off < -0.5 || off + o.width > L + 0.5) refuse('walls.err.dimoffwall');
    updateOpening(w, o.guid, { offset: Math.max(0, Math.min(L - o.width, off)) });
    settleFor(w, [host.storey], [host.guid]); syncResidential(w, host.storey);
    return;
  }
  const wall = walls.find((x) => x.guid === ref.wall), u = [wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]], L = Math.hypot(u[0], u[1]), n = [-u[1] / L, u[0] / L], m = Math.hypot(shift[0], shift[1]);
  const k2 = m ? (n[0] * shift[0] + n[1] * shift[1]) / m : 0;
  if (Math.abs(k2) < 0.05) refuse('walls.dim.nomove');
  const level = walls.filter((x) => x.storey === wall.storey), ops0 = readOpenings(w, null, walls);
  const plan = holdPlan(w, walls, squareMove(level, wall.guid, m / k2), [wall.guid]), guids = [...plan.keys()];
  for (const g of guids) updateWall(w, g, plan.get(g), { carryJoined: false });
  if (guids.length) { afterWallMoveFor(w, walls, ops0, guids); settleFor(w, [wall.storey], guids); }
}

/** After a change: every locked pair back to its value, its follower moving; what cannot be kept refuses the whole change. */
export function keepDimHolds(w) {
  keepEqChains(w);   // MW.323: chains held equal through openings, columns and grid lines
  if (!readHolds(w).some((h) => h.kind === 'dim' && h.pair)) return;
  const fixed = new Set();
  for (let pass = 0; pass < 12; pass++) {
    const dims = readWallDimensions(w), walls = readWalls(w);
    let moved = false;
    for (const h of readHolds(w).filter((x) => x.kind === 'dim' && x.pair)) {
      const d = dims.find((x) => x.id === h.dim || x.guid === h.dim);
      if (!d || d.issue) continue;
      const ctx = dimContext(w, d.storey, walls), g = pairGeom(d.refs, walls.filter((x) => x.storey === d.storey), ctx);
      if (!g) { writeHoldsIn(w, readHolds(w).filter((x) => x.id !== h.id)); moved = true; break; }   // something it names is gone (a grid line, column, door or wall taken away): so is its lock
      let was = null;
      try { was = JSON.parse(d.geometry)[2]; if (!Array.isArray(was) || was.length !== 2) was = null; } catch (e) { was = null; }
      const key = refKey(d.refs[h.follow]), c = pairCheck({ now: g.p, was, dir: g.dir, value: h.value, follow: h.follow, fixed: fixed.has(key) });
      if (!c) continue;
      if (c.err) refuse(c.err);
      moveFollower(w, d, d.refs[h.follow], c.shift, walls, ctx);
      fixed.add(key); moved = true;
      break;   // things moved: look at every lock again
    }
    if (!moved) return;
  }
  refuse('walls.err.held');
}

/** A value typed on an unlocked pair: the element that would follow a lock moves to give it. One undo step. */
export function setPairValue(guid, value) {
  return op((w) => {
    const d = readWallDimensions(w).find((x) => x.guid === guid), walls = readWalls(w);
    if (!d || d.issue) refuse('walls.err.holdnone');
    const ctx = dimContext(w, d.storey, walls), g = pairGeom(d.refs, walls.filter((x) => x.storey === d.storey), ctx), f = g ? followOf(w, d, walls, ctx) : { err: 'walls.err.holdnone' };
    if (f.err) refuse(f.err);
    const c = pairCheck({ now: g.p, dir: g.dir, value, follow: f.follow });
    if (c?.err) refuse(c.err);
    if (c) moveFollower(w, d, d.refs[f.follow], c.shift, walls, ctx);
    return { id: d.id, ids: [d.id] };
  });
}

/** A dimension bound to other elements keeps no lock: the value it held belonged to the old ones. */
export function unlockRebound(w, guid) {
  const holds = readHolds(w), left = holds.filter((h) => !(h.kind === 'dim' && h.dim === guid));
  if (left.length !== holds.length) writeHoldsIn(w, left);
}

/** A grid line renamed: the dimensions on it keep measuring to it. */
export function renameGridRefs(w, from, to) {
  for (const d of readWallDimensions(w)) {
    if (d.issue || !d.refs.some((r) => r.grid === from)) continue;
    const level = val(w.api.GetLine(w.mid, d.storey, false)?.GlobalId);
    if (level) saveWallDimensionIn(w, { guid: d.guid, refs: d.refs.map((r) => (r.grid === from ? { ...r, grid: to } : r)), axis: d.axis, offset: d.offset, view: d.view, level, units: d.units, alt: d.alt });
  }
}

// ------------------------------------------------------------------------------------------------ MW.323: equal spacing through openings, columns and grid lines
// The 'eq' hold of lib/walls/hold.js keeps a chain of WALLS equal. A chain whose elements are doors, windows, columns, grid lines or wall ends
// is the same rule with `mixed: true`: refs = one reference per element in chain order, dir = the unit direction the chain runs in (plan mm),
// pos = where the elements were when the rule last held. The two end elements stay; the inner ones move along dir so every space is equal.
// keepEqChains runs at the end of every change (keepDimHolds): an END that moved spreads the inner elements again in the same undo step; an
// INNER element moved by hand is refused (walls.err.eqinner) and the rule can be removed. What cannot move names the element and what holds it.
const EQ_TOL = 0.5, PAR = Math.sin(0.5 * Math.PI / 180);
const refuseWith = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const sdot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** An element of a chain: like refKey, but the two ends of one wall are two elements. */
const eqKey = (r) => (r.end ? 'e:' + r.wall + ':' + r.station : refKey(r));
/** Words for an element a reference names (the language file's dimension.ref.* words). */
function elName(ref, ctx, walls) {
  const k = refKind(ref);
  if (k === 'grid') return tr('dimension.ref.grid', { tag: ref.grid });
  if (k === 'column') return tr('dimension.ref.column');
  if (k === 'opening') return tr(ctx.openings.find((o) => o.guid === ref.opening)?.kind === 'window' ? 'dimension.ref.window' : 'dimension.ref.door');
  const wall = walls.find((x) => x.guid === ref.wall);
  return (k === 'end' ? tr('dimension.ref.end') + ' · ' : '') + (wall?.typeName || tr('dimension.ref.center'));
}
const chainName = (h, ctx, walls) => tr('walls.eq.chain', { a: elName(h.refs[0], ctx, walls), b: elName(h.refs[h.refs.length - 1], ctx, walls) });

/** The chain behind a set of reference dimensions, not all plain wall pairs: the eq hold, complete (refused in words when it is not one chain). */
export function eqMixedHold(w, h, ds, walls) {
  const storey = ds[0].storey;
  if (ds.some((d) => d.storey !== storey)) refuse('walls.err.eqchain');
  const level = walls.filter((x) => x.storey === storey), ctx = dimContext(w, storey, walls);
  const list = ds.map((d) => { const g = pairGeom(d.refs, level, ctx); return { id: d.guid, d, g, r: g ? { a: g.p[0], b: g.p[1], walls: [eqKey(d.refs[0]), eqKey(d.refs[1])] } : null }; });
  if (list.some((x) => !x.r)) refuse('walls.err.holdnone');
  const chain = chainOf(list);
  if (!chain) refuse('walls.err.eqchain');
  const ordered = chain.dims.map((id) => list.find((x) => x.id === id));
  const n = ordered.length;
  const refs = chain.walls.map((key, i) => (ordered[Math.min(i, n - 1)].d.refs.find((r) => eqKey(r) === key)));
  if (refs.some((r) => !r)) refuse('walls.err.eqchain');
  let dir = ordered[0].g.dir;
  const P = refs.map((r) => refPoint(r, level, ctx));
  let s = P.map((p) => (p ? sdot(p, dir) : NaN));
  if (s.some((v) => !Number.isFinite(v))) refuse('walls.err.holdnone');
  if (s[n] < s[0]) { dir = [-dir[0], -dir[1]]; s = s.map((v) => -v); }
  for (let i = 0; i < n; i++) if (!(s[i + 1] - s[i] > 1) || Math.abs(ordered[i].g.dir[0] * dir[1] - ordered[i].g.dir[1] * dir[0]) > PAR) refuse('walls.err.eqchain');
  const all = readHolds(w);
  if (all.some((x) => x.kind === 'eq' && x.dims.some((id) => chain.dims.includes(id)))) refuse('walls.err.eqtwice');
  const mean = (s[n] - s[0]) / n, name = chainName({ refs }, ctx, walls);
  for (const x of all.filter((y) => y.kind === 'dim' && chain.dims.includes(y.dim))) {
    if (Math.abs(x.value - mean) > EQ_TOL) { const d = ordered[chain.dims.indexOf(x.dim)].d; refuseWith('walls.err.eqvalue', { chain: name, value: Math.round(x.value * 10) / 10, dim: elName(d.refs[0], ctx, walls) + ' / ' + elName(d.refs[1], ctx, walls) }); }
  }
  return { ...h, mixed: true, dims: chain.dims, walls: chain.walls, refs, dir, show: h.show === 'value-eq' ? 'value-eq' : 'eq', pos: s };
}

/** Where the elements of a mixed chain are now (positions along dir), or null when something it names is gone. */
function eqState(w, h, walls = readWalls(w)) {
  const all = readWallDimensions(w), ds = h.dims.map((id) => all.find((x) => x.guid === id));
  if (ds.some((d) => !d || d.issue)) return null;
  const storey = ds[0].storey, level = walls.filter((x) => x.storey === storey), ctx = dimContext(w, storey, walls);
  const P = h.refs.map((r) => refPoint(r, level, ctx));
  if (P.some((p) => !p)) return null;
  return { ds, storey, level, ctx, walls, s: P.map((p) => sdot(p, h.dir)) };
}
/** Is this element held by something else? → ['key', fill] naming it and the rule, or null (pinned, or the follower of a lock). */
function eqHeldBy(w, h, i, st, holds, walls) {
  const ref = h.refs[i], key = refKey(ref), el = elName(ref, st.ctx, walls), chain = chainName(h, st.ctx, walls);
  if (element(w, ref, walls, st.ctx).pinned) return ['walls.err.eqpinned', { el, chain }];
  const dims = readWallDimensions(w);
  for (const x of holds) {
    if (x.id === h.id) continue;
    if (x.kind === 'dim' && x.pair) {
      const d = dims.find((y) => y.guid === x.dim || y.id === x.dim);
      if (d && !d.issue && refKey(d.refs[x.follow]) === key) return ['walls.err.eqlocked', { el, chain }];
    }
    if ((x.kind === 'line' && ('w:' + x.wall) === key) || (x.kind === 'eq' && !x.mixed && x.walls.slice(1, -1).some((g) => 'w:' + g === key))) return ['walls.err.eqlocked', { el, chain }];
  }
  return null;
}
/** Spread the inner elements of a chain to equal spaces, one at a time (each move can shift what is next to it). Changes the model only. */
function eqSpread(w, h) {
  for (let pass = 0; pass < 6 * h.refs.length; pass++) {
    const walls = readWalls(w), st = eqState(w, h, walls);
    if (!st) return false;
    const n = h.refs.length - 1, step = (st.s[n] - st.s[0]) / n;
    let i = 1;
    while (i < n && Math.abs(st.s[i] - (st.s[0] + i * step)) <= EQ_TOL) i++;
    if (i >= n) return true;
    const held = eqHeldBy(w, h, i, st, readHolds(w), walls);
    if (held) refuseWith(held[0], held[1]);
    const dm = st.s[0] + i * step - st.s[i], shift = [h.dir[0] * dm, h.dir[1] * dm];
    try { moveFollower(w, st.ds[0], h.refs[i], shift, walls, st.ctx); } catch (e) {
      if (e.key === 'walls.err.dimoffwall') refuseWith('walls.err.eqoffwall', { el: elName(h.refs[i], st.ctx, walls), chain: chainName(h, st.ctx, walls) });
      throw e;
    }
  }
  refuse('walls.err.held');
  return false;
}
/** Make equal on a mixed chain: the hold goes in, the inner elements spread, the hold keeps where they now are. */
export function eqMixedApply(w, h) {
  writeHoldsIn(w, [...readHolds(w), h]);
  eqSpread(w, h);
  const st = eqState(w, h);
  if (st) writeHoldsIn(w, readHolds(w).map((x) => (x.id === h.id ? { ...h, pos: st.s } : x)));
  return st ? { ...h, pos: st.s } : h;
}
/** After a change: every mixed equal chain. An end that moved spreads the inner elements; an inner element moved by hand is refused. */
export function keepEqChains(w) {
  if (!readHolds(w).some((h) => h.kind === 'eq' && h.mixed)) return;
  for (let round = 0; round < 4; round++) {
    let changed = false;
    for (const h of readHolds(w).filter((x) => x.kind === 'eq' && x.mixed)) {
      const walls = readWalls(w), st = eqState(w, h, walls);
      if (!st) continue;   // something it names is gone: liveHolds drops the rule at the next hold write
      const n = h.refs.length - 1, pos = Array.isArray(h.pos) && h.pos.length === n + 1 ? h.pos : st.s;
      const ends = Math.abs(st.s[0] - pos[0]) > EQ_TOL || Math.abs(st.s[n] - pos[n]) > EQ_TOL;
      let hand = -1;
      for (let i = 1; i < n && hand < 0; i++) if (Math.abs(st.s[i] - pos[i]) > EQ_TOL) hand = i;
      const step = (st.s[n] - st.s[0]) / n, even = st.s.every((v, i) => Math.abs(v - (st.s[0] + i * step)) <= EQ_TOL);
      if (even) { if (st.s.some((v, i) => Math.abs(v - pos[i]) > 0.001)) writeHoldsIn(w, readHolds(w).map((x) => (x.id === h.id ? { ...h, pos: st.s } : x))); continue; }
      if (!ends && hand > 0) refuseWith('walls.err.eqinner', { el: elName(h.refs[hand], st.ctx, walls), chain: chainName(h, st.ctx, walls) });
      eqSpread(w, h);
      const st2 = eqState(w, h);
      if (st2) writeHoldsIn(w, readHolds(w).map((x) => (x.id === h.id ? { ...h, pos: st2.s } : x)));
      changed = true;
    }
    if (!changed) return;
  }
}

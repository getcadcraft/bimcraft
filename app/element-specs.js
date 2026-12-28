/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-specs.js — drawn elements made again from their specs, on one level (MW.813; factored out of copy-to-levels.js). No DOM.
 *
 * A spec is a row as the model-*.js readers return it, plus `up` (walls, columns, beams: how many levels above its own the top
 * follows; 0 = a height of its own). It holds no line numbers the maker needs, so the same specs come from this model
 * (copy-to-levels.js) or from a clip copied in another one (drawn-clip.js).
 *
 *   levelsUp(levels, e) → number
 *   makeElements(w, specs, lv, opts) → counts { walls, openings, columns, beams, floors, ceilings, niches }
 *     specs: { walls, hosted (openings whose wall is in walls), niches, columns, beams, floors, ceilings, loose (openings without
 *              their wall, each with hostLine { guid, a, b, t, bulge }), wallOpenings (rows of readWallOpenings) }
 *     opts: { levels, allWalls, out: { skipped, kept, note(guid, id) }, skip(e) (not made: e.g. already on that level),
 *             shift: [dx, dy] (plan mm), tolerant (a column or beam the model cannot make is named, not thrown) }
 *     Order: walls with their doors and windows, niches, then columns, beams, doors and windows without a wall, floors, ceilings.
 */
import { placeInto } from './family-ops.js';   // MW.1657
import { carryHosts } from './wall-host.js';   // MW.1653
import { settleFor, afterOpeningsFor } from './model-ops.js';
import { addWall, readWalls, regenWalls, wallShapeHooks } from './model-walls.js';
import { addOpening, updateOpening, readOpenings, addNiche } from './model-openings.js';
import { readDerived, addFloor, addCeiling, addRoof, updateDerived, holdSurface } from './model-slabs.js';
import { copyColumn } from './model-columns.js';
import { writeBeamIn } from './model-beams.js';
import { writeStairNew } from './res-stair.js';
import { writeRampIn, RAMP_DEFAULTS } from './model-ramps.js';
import { placeRailingIn } from './res-railing.js';

import { writeHalf } from './half-walls.js';
import { levelUp } from './match-props.js';
import { val } from './ifc-util.js';

const FITS = new Set(['model.err.nofit', 'model.err.tootall', 'model.err.small', 'model.err.nichecurved']);
const ROOMLESS = new Set(['model.err.noroom', 'model.err.nobuilding2']);
/** A column or beam the target model cannot make (a drawn profile or a section it does not have, a size it refuses). */
const UNMAKEABLE = /^(struct\.err\.|model\.err\.col\.)/;
/** A stair, ramp, railing or roof the target cannot make (a size it refuses, a shape it lacks): named, not thrown (MW.1064). */
const REFUSED = /\.err\./;

/** How many levels above its own an element's top follows (0: it keeps its own height). */
export function levelsUp(levels, e) {
  const me = levels.findIndex((l) => l.id === e.storey), top = e.topLevel ? levels.findIndex((l) => l.guid === e.topLevel) : -1;
  return me >= 0 && top > me ? top - me : 0;
}

/**
 * Where a door or window lands on another level: a straight wall running along the same line under its whole width (or, on a
 * curved wall, the same arc). → { wall, offset, flipped } | null. `flipped`: that wall runs the other way.
 */
export function wallAtSamePlace(o, host, walls) {
  const L = Math.hypot(host.b[0] - host.a[0], host.b[1] - host.a[1]) || 1;
  if (host.bulge) {
    const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1;
    const w = walls.find((x) => same(x.a, host.a) && same(x.b, host.b) && Math.abs((x.bulge || 0) - host.bulge) < 1e-6);
    return w ? { wall: w, offset: o.offset, flipped: false } : null;
  }
  const u = [(host.b[0] - host.a[0]) / L, (host.b[1] - host.a[1]) / L];
  const p0 = [host.a[0] + u[0] * o.offset, host.a[1] + u[1] * o.offset], p1 = [p0[0] + u[0] * o.width, p0[1] + u[1] * o.width];
  let best = null;
  for (const w of walls) {
    if (w.bulge) continue;
    const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, v = [(w.b[0] - w.a[0]) / l, (w.b[1] - w.a[1]) / l];
    const dot = u[0] * v[0] + u[1] * v[1];
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) > 0.001) continue;   // not parallel
    const away = Math.abs((p0[0] - w.a[0]) * v[1] - (p0[1] - w.a[1]) * v[0]);
    if (away > Math.max(w.t, host.t) / 2) continue;   // another line
    const s0 = (p0[0] - w.a[0]) * v[0] + (p0[1] - w.a[1]) * v[1], s1 = (p1[0] - w.a[0]) * v[0] + (p1[1] - w.a[1]) * v[1];
    const from = Math.min(s0, s1);
    if (from < -1 || Math.max(s0, s1) > l + 1) continue;
    if (!best || away < best.away) best = { wall: w, offset: Math.max(0, from), flipped: dot < 0, away };
  }
  return best ? { wall: best.wall, offset: best.offset, flipped: best.flipped } : null;
}

export function makeElements(w, specs, lv, { levels, allWalls = [], out, skip = () => false, shift = [0, 0], tolerant = false, replaces = null } = {}) {
  const s = { walls: [], hosted: [], niches: [], columns: [], beams: [], floors: [], ceilings: [], loose: [], wallOpenings: [], stairs: [], ramps: [], railings: [], roofs: [], placed: [], ...specs };
  const n = { walls: 0, openings: 0, columns: 0, beams: 0, floors: 0, ceilings: 0, niches: 0, stairs: 0, ramps: 0, railings: 0, roofs: 0 };
  if (s.placed.length) n.placed = 0;
  const map = new Map(), runs = new Map(), changed = new Set();
  const [dx, dy] = shift;
  const at = (p) => [p[0] + dx, p[1] + dy];
  const top = (e) => ({ up: e.up || 0, nt: levelUp(levels, lv.id, e.up || 0) });
  const skipped = (kind, typeKey, width, height, why) => out.skipped.push({ level: lv.name, kind, typeKey, width, height, why });

  /** One door or window into a wall of the level; one that cannot go there is named, not forced. */
  const putOpening = (o, host, offset, flipped) => {
    const flip = (v, a, b) => (flipped ? (v === a ? b : a) : v);
    let r;
    try {
      r = addOpening(w, { wall: host, typeKey: o.typeKey, family: o.library ? '' : o.family, values: o.values, instance: o.instance || {}, sizeName: o.sizeName, offset, width: o.width, height: o.height, sill: o.sill,
        hand: flip(o.hand, 'a', 'b'), face: flip(o.face, 'left', 'right'), detail: o.detail || undefined, style: o.style || undefined, library: o.library ? { typeId: o.typeId } : null });
    } catch (e) {
      if (!FITS.has(e.key)) throw e;
      skipped(o.kind, o.typeKey, o.width, o.height, e.key === 'model.err.tootall' ? 'tall' : 'fit');
      return null;
    }
    if (o.shade || o.project) updateOpening(w, r.guid, { ...(o.shade ? { shade: o.shade } : {}), ...(o.project ? { project: o.project } : {}) });
    out.note(r.guid, r.id, o.guid);
    return r;
  };

  for (const x of s.walls) {
    if (skip(x)) continue;
    const { up, nt } = top(x);
    if (up && !nt) out.kept++;
    const r = addWall(w, { storey: lv.id, a: at(x.a), b: at(x.b), typeKey: x.typeKey, baseOffset: x.baseOffset, topLevel: nt ? nt.guid : '', topOffset: nt ? x.topOffset : 0, height: nt ? 0 : x.height,
      extSide: x.extSide, bulge: x.bulge || 0, justification: x.justification, joinOff: x.joinOff, ...(x.ts ? { taper: { ts: x.ts, te: x.te, fix: x.fix } } : {}) });
    if (x.half) {
      if (!runs.has(x.half.run)) runs.set(x.half.run, val(w.guid()));
      writeHalf(w, r.id, { ...x.half, run: runs.get(x.half.run) });
    }
    map.set(x.guid, r.guid); changed.add(r.guid); out.note(r.guid, r.id, x.guid); n.walls++;
  }
  carryHosts(w, s.walls, map);   // MW.1653: a copied host takes its copied walls
  for (const o of s.hosted) {
    if (!map.has(o.wallGuid)) continue;
    if (putOpening(o, map.get(o.wallGuid), o.offset, false)) n.openings++;
  }
  for (const x of s.niches) {
    if (!map.has(x.wallGuid)) continue;
    try { const r = addNiche(w, { wall: map.get(x.wallGuid), offset: x.offset, width: x.width, height: x.height, sill: x.sill, depth: x.depth, face: x.face }); out.note(r.guid, r.id); n.niches++; }
    catch (e) { if (!FITS.has(e.key)) throw e; skipped('niche', 'niche', x.width, x.height, e.key === 'model.err.tootall' ? 'tall' : 'fit'); }
  }
  /** A column or beam; in a tolerant run one this model cannot make is named and left out (it is refused before anything is written). */
  const member = (kind, make) => {
    try { make(); return true; } catch (e) { if (!tolerant || !UNMAKEABLE.test(e.key || '')) throw e; skipped(kind, '', 0, 0, 'cannot'); return false; }
  };
  for (const c of s.columns) {
    if (skip(c)) continue;
    const { up, nt } = top(c);
    if (up && !nt) out.kept++;
    const g = val(w.guid());
    if (member('column', () => out.note(g, copyColumn(w, { ...c, storey: lv.id, topLevel: nt ? nt.guid : '', topOffset: nt ? c.topOffset : 0, height: nt ? c.height : c.h }, dx, dy, g), c.guid))) n.columns++;
  }
  for (const b of s.beams) {
    if (skip(b)) continue;
    const { up, nt } = top(b);
    if (up && !nt) out.kept++;
    const g = val(w.guid());
    if (member('beam', () => out.note(g, writeBeamIn(w, { ...b, a: at(b.a), b: at(b.b), guid: g, storey: lv.id, topLevel: nt ? nt.guid : '', topOffset: nt || !b.topLevel ? b.topOffset : 0, height: up && !nt ? b.top : b.height }), b.guid))) n.beams++;
  }
  if (map.size) { settleFor(w, [lv.id]); afterOpeningsFor(w, [...changed]); }

  // MW.1657: families placed by points, with all their points (z is above their level, so it is kept)
  for (const x of s.placed) {
    if (skip(x)) continue;
    const r = placeInto(w, { storey: lv.guid, family: x.family, values: x.values || {}, instance: x.instance || {}, points: x.points.map((p) => [p[0] + dx, p[1] + dy, p[2]]), rot: x.rot, flip: x.flip }, { guid: null });
    out.note(w.guidOf(r.id), r.id, x.guid);
    n.placed++;
  }

  // doors and windows picked without their wall: into the wall at the same place here
  const into = new Set();
  for (const o of s.loose) {
    if (skip(o)) continue;
    const host = o.hostLine || allWalls.find((x) => x.guid === o.wallGuid);
    const here = readWalls(w, lv.id), found = host ? wallAtSamePlace(o, { ...host, a: at(host.a), b: at(host.b) }, here) : null;
    if (!found) { skipped(o.kind, o.typeKey, o.width, o.height, 'nowall'); continue; }
    if (readOpenings(w, lv.id, here).some((q) => q.wallGuid === found.wall.guid && !replaces?.has(q.guid) && q.offset < found.offset + o.width - 1 && q.offset + q.width > found.offset + 1)) { skipped(o.kind, o.typeKey, o.width, o.height, 'taken'); continue; }
    if (putOpening(o, found.wall.guid, found.offset, found.flipped)) { into.add(found.wall.guid); n.openings++; }
  }
  if (into.size) afterOpeningsFor(w, [...into]);

  // floors and ceilings need their room (or building outline) on the level
  const copied = new Map();
  const derived = (x, kind, make) => {
    try { const r = make(); if (x.loop) holdSurface(w, kind, r.id, x.loop); out.note(r.guid, r.id, x.guid); copied.set(x.guid, r.guid); return r; }
    catch (e) { if (!ROOMLESS.has(e.key)) throw e; skipped(kind, '', 0, 0, 'noroom'); return null; }
  };
  for (const f of s.floors) {
    if (skip(f)) continue;
    if (derived(f, 'floor', () => addFloor(w, { storey: lv.id, seed: at(f.seed), mode: f.mode, kind: f.kind, thickness: f.thickness, offset: f.offset, typeKey: f.typeKey, frame: f.frame, loop: f.loop }))) n.floors++;
  }
  for (const c of s.ceilings) {
    if (skip(c)) continue;
    const r = derived(c, 'ceiling', () => addCeiling(w, { storey: lv.id, seed: at(c.seed), mode: c.mode, height: c.height, thickness: c.thickness, typeKey: c.typeKey, points: c.points ? c.points.map(at) : c.points, loop: c.loop }));
    if (!r) continue;
    const own = {};
    if (c.pattern) own.pattern = c.pattern;
    if (c.gridU > 0) own.gridU = c.gridU;
    if (c.gridV > 0) own.gridV = c.gridV;
    if (c.gridX !== null && c.gridX !== undefined) { own.gridX = c.gridX + dx; own.gridY = c.gridY + dy; }
    if (c.gridAngle) own.gridAngle = c.gridAngle;
    if (c.ceilingKind) {
      own.ceilingKind = c.ceilingKind;
      if (c.filmWidth > 0) own.filmWidth = c.filmWidth;
      if (c.shrink !== null && c.shrink !== undefined) own.shrink = c.shrink;
      if (c.barLength > 0) own.barLength = c.barLength;
      if (c.drop !== null && c.drop !== undefined) own.drop = c.drop;
      if (c.direction) own.direction = c.direction;
    }
    if (Object.keys(own).length) updateDerived(w, r.guid, own);
    n.ceilings++;
  }
  // each wall's profile, slant and wall openings go with it, as Copy level does (before the roofs: they read the settled walls)
  const hooks = wallShapeHooks();
  if (hooks?.copy && map.size) {
    const D2 = readDerived(w), wo = s.wallOpenings, touched = [];
    const attach = (g) => { const hit = copied.get(g); return hit && [...D2.floors, ...D2.ceilings].some((x) => x.guid === hit) ? hit : ''; };
    for (const x of s.walls) if (map.has(x.guid) && (x.shape || wo.some((o) => o.wallGuid === x.guid)) && hooks.copy(w, x, map.get(x.guid), { guidFor: () => val(w.guid()), attach, openings: wo })) touched.push(map.get(x.guid));
    if (touched.length) regenWalls(w, lv.id, touched);
  }
  // stairs, ramps, railings and roofs (MW.1064): each from its own settings through the kind's own maker; a stair writes its railings itself
  /** Make one of the four: one the target refuses is named with `why`, never thrown (a tolerant run). */
  const maker = (kind, make) => {
    try { make(); return true; } catch (e) {
      if (!tolerant || !(REFUSED.test(e.key || '') || ROOMLESS.has(e.key))) throw e;
      skipped(kind, '', 0, 0, ROOMLESS.has(e.key) ? 'nowalls' : 'refused');
      return false;
    }
  };
  /** The top a stair or ramp follows here: the level `up` above, else its own height (counted in out.kept). */
  const follow = (x) => {
    const nt = levelUp(levels, lv.id, x.up || 0);
    if (x.up && !nt) out.kept++;
    return nt;
  };
  for (const x of s.stairs) {
    if (skip(x)) continue;
    const nt = follow(x), g = val(w.guid());
    const { lv: _l, up, guid: _g, height, ...rest } = x;
    void _l; void _g;
    // top follows the level above; with none there it rises its own height (no well is cut)
    const top = nt ? { top: 'level', topLevel: nt.guid } : up ? { top: 'rise', rise: height, topLevel: '' } : { topLevel: '' };
    if (maker('stair', () => { const r = writeStairNew(w, { ...rest, level: lv.guid, guid: g, start: at(x.start), ...(x.groundFoot && x.levelStart ? { levelStart: at(x.levelStart) } : {}), ...(x.through ? { through: at(x.through) } : {}), ...(x.end ? { end: at(x.end) } : {}), ...top }); out.note(g, r.id, x.guid); })) n.stairs++;
  }
  for (const x of s.ramps) {
    if (skip(x)) continue;
    const nt = follow(x), g = val(w.guid());
    const { lv: _l, up: _u, guid: _g, storey: _s, parts: _p, id: _i, ...rest } = x;
    void _l; void _u; void _g; void _s; void _p; void _i;
    if (maker('ramp', () => { const r = writeRampIn(w, { ...RAMP_DEFAULTS, ...rest, storey: lv.guid, guid: g, start: at(x.start), topLevel: nt ? nt.guid : '', rise: nt ? x.rise : x.rise || x.riseUsed }); out.note(g, r.id, x.guid); })) n.ramps++;
  }
  for (const x of s.railings) {
    if (skip(x)) continue;
    const g = val(w.guid());
    if (maker('railing', () => { const r = placeRailingIn(w, { height: x.height, base: x.base, kind: x.kind, profileId: x.profileId, spec: x.spec, points: x.points.map(at), level: lv.guid, guid: g }); out.note(g, r.id, x.guid); })) n.railings++;
  }
  for (const x of s.roofs) {
    if (skip(x)) continue;
    // a roof reads the walls under it: they come in this paste or already stand there
    if (!map.size && !readWalls(w, lv.id).length) { skipped('roof', '', 0, 0, 'nowalls'); continue; }
    const g = val(w.guid());
    if (maker('roof', () => { const r = addRoof(w, { storey: lv.id, seed: at(x.seed), pitch: x.pitch, overhang: x.overhang, gables: x.gables, thickness: x.thickness, edges: x.edges, rake: x.rake, plate: x.plate, fascia: x.fascia, soffit: x.soffit, typeKey: x.typeKey, shape: x.shape, gutters: x.gutters, glazing: x.glazing, points: x.points?.map(at) ?? null, guid: g }); out.note(r.guid, r.id, x.guid); })) n.roofs++;
  }
  return n;
}

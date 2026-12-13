/* SPDX-License-Identifier: Apache-2.0 */
/**
 * copy-to-levels.js — Copy to levels: the picked elements drawn again on several other levels in one undo step. No DOM:
 * node bin/test-bimcraft.mjs --matchcopy runs it; copy-to-levels-ui.js is the dialog.
 *
 *   copyToLevels({ walls, openings, columns, beams, floors, ceilings (GlobalIds), levels (level GlobalIds) }) → op
 *     result: { perLevel: [{ guid, name, walls, openings, columns, beams, floors, ceilings, niches }],
 *               skipped: [{ level, kind, typeKey, width, height, why }], kept (tops that kept their height) }
 *     Nothing to make anywhere: it throws copylv.err.nothing with that result as `report`, and the model is not touched.
 *
 * Each copy keeps its plan position and its offsets from its own level. A top that follows a level above follows the level
 * the same number up from the new one; with no level that far up it keeps the height it had. A wall takes its doors, windows
 * and niches. A door or window picked without its wall goes into the wall standing at the same place on the other level.
 * Rooms, tags and dimensions are not copied. An element is never copied onto the level it is on.
 */
import { op, settleFor, afterOpeningsFor } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { addWall, readWalls, regenWalls, wallShapeHooks } from './model-walls.js';
import { addOpening, updateOpening, readOpenings, addNiche, readNiches } from './model-openings.js';
import { readDerived, addFloor, addCeiling, updateDerived } from './model-slabs.js';
import { readColumns, copyColumn } from './model-columns.js';
import { readBeams, writeBeamIn } from './model-beams.js';
import { writeHalf } from './half-walls.js';
import { levelUp } from './match-props.js';
import { val } from './ifc-util.js';

const FITS = new Set(['model.err.nofit', 'model.err.tootall', 'model.err.small', 'model.err.nichecurved']);
const ROOMLESS = new Set(['model.err.noroom', 'model.err.nobuilding2']);

/** The top of an element on level `dst`: the level the same number up, else its own height ({ nt: null }). */
function topOn(levels, e, dst) {
  const me = levels.findIndex((l) => l.id === e.storey), top = e.topLevel ? levels.findIndex((l) => l.guid === e.topLevel) : -1;
  const up = me >= 0 && top > me ? top - me : 0;
  return { up, nt: levelUp(levels, dst, up) };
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

export function copyToLevels(spec) {
  const s = { walls: [], openings: [], columns: [], beams: [], floors: [], ceilings: [], levels: [], ...spec };
  return op((w) => {
    const levels = readLevels(w);
    const targets = levels.filter((l) => s.levels.includes(l.guid));
    if (!targets.length) throw Object.assign(new Error('copylv.err.nolevels'), { key: 'copylv.err.nolevels' });
    const allWalls = readWalls(w), allOpenings = readOpenings(w, null, allWalls), D = readDerived(w);
    const walls = allWalls.filter((x) => s.walls.includes(x.guid));
    const wallSet = new Set(walls.map((x) => x.guid));
    const hosted = allOpenings.filter((o) => wallSet.has(o.wallGuid));
    const loose = allOpenings.filter((o) => s.openings.includes(o.guid) && !wallSet.has(o.wallGuid));
    const niches = readNiches(w, null, allWalls).filter((n) => !n.foreign && wallSet.has(n.wallGuid));
    const columns = readColumns(w).filter((x) => s.columns.includes(x.guid));
    const beams = readBeams(w).filter((x) => s.beams.includes(x.guid));
    const floors = D.floors.filter((x) => s.floors.includes(x.guid));
    const ceilings = D.ceilings.filter((x) => s.ceilings.includes(x.guid));
    const out = { perLevel: [], skipped: [], kept: 0, id: null, ids: [], made: new Map() };
    const note = (guid, id) => { out.made.set(guid, id); out.ids.push(id); out.id ??= id; };

    /** One door or window into a wall of the level; one that cannot go there is named, not forced. */
    const putOpening = (o, host, offset, flipped, lv) => {
      const flip = (v, a, b) => (flipped ? (v === a ? b : a) : v);
      let r;
      try {
        r = addOpening(w, { wall: host, typeKey: o.typeKey, family: o.library ? '' : o.family, values: o.values, instance: o.instance || {}, sizeName: o.sizeName, offset, width: o.width, height: o.height, sill: o.sill,
          hand: flip(o.hand, 'a', 'b'), face: flip(o.face, 'left', 'right'), detail: o.detail || undefined, style: o.style || undefined, library: o.library ? { typeId: o.typeId } : null });
      } catch (e) {
        if (!FITS.has(e.key)) throw e;
        out.skipped.push({ level: lv.name, kind: o.kind, typeKey: o.typeKey, width: o.width, height: o.height, why: e.key === 'model.err.tootall' ? 'tall' : 'fit' });
        return null;
      }
      if (o.shade || o.project) updateOpening(w, r.guid, { ...(o.shade ? { shade: o.shade } : {}), ...(o.project ? { project: o.project } : {}) });
      note(r.guid, r.id);
      return r;
    };

    for (const lv of targets) {
      const n = { guid: lv.guid, name: lv.name, walls: 0, openings: 0, columns: 0, beams: 0, floors: 0, ceilings: 0, niches: 0 };
      const map = new Map(), runs = new Map(), changed = new Set();
      for (const x of walls) {
        if (x.storey === lv.id) continue;
        const { up, nt } = topOn(levels, x, lv.id);
        if (up && !nt) out.kept++;
        const r = addWall(w, { storey: lv.id, a: x.a, b: x.b, typeKey: x.typeKey, baseOffset: x.baseOffset, topLevel: nt ? nt.guid : '', topOffset: nt ? x.topOffset : 0, height: nt ? 0 : x.height,
          extSide: x.extSide, bulge: x.bulge || 0, justification: x.justification, joinOff: x.joinOff, ...(x.ts ? { taper: { ts: x.ts, te: x.te, fix: x.fix } } : {}) });
        if (x.half) {
          if (!runs.has(x.half.run)) runs.set(x.half.run, val(w.guid()));
          writeHalf(w, r.id, { ...x.half, run: runs.get(x.half.run) });
        }
        map.set(x.guid, r.guid); changed.add(r.guid); note(r.guid, r.id); n.walls++;
      }
      for (const o of hosted) {
        if (!map.has(o.wallGuid)) continue;
        if (putOpening(o, map.get(o.wallGuid), o.offset, false, lv)) n.openings++;
      }
      for (const x of niches) {
        if (!map.has(x.wallGuid)) continue;
        try { const r = addNiche(w, { wall: map.get(x.wallGuid), offset: x.offset, width: x.width, height: x.height, sill: x.sill, depth: x.depth, face: x.face }); note(r.guid, r.id); n.niches++; }
        catch (e) { if (!FITS.has(e.key)) throw e; out.skipped.push({ level: lv.name, kind: 'niche', typeKey: 'niche', width: x.width, height: x.height, why: e.key === 'model.err.tootall' ? 'tall' : 'fit' }); }
      }
      for (const c of columns) {
        if (c.storey === lv.id) continue;
        const { up, nt } = topOn(levels, c, lv.id);
        if (up && !nt) out.kept++;
        const g = val(w.guid());
        note(g, copyColumn(w, { ...c, storey: lv.id, topLevel: nt ? nt.guid : '', topOffset: nt ? c.topOffset : 0, height: nt ? c.height : c.h }, 0, 0, g)); n.columns++;
      }
      for (const b of beams) {
        if (b.storey === lv.id) continue;
        const { up, nt } = topOn(levels, b, lv.id);
        if (up && !nt) out.kept++;
        const g = val(w.guid());
        note(g, writeBeamIn(w, { ...b, guid: g, storey: lv.id, topLevel: nt ? nt.guid : '', topOffset: nt || !b.topLevel ? b.topOffset : 0, height: up && !nt ? b.top : b.height })); n.beams++;
      }
      if (map.size) { settleFor(w, [lv.id]); afterOpeningsFor(w, [...changed]); }

      // doors and windows picked without their wall: into the wall at the same place here
      const into = new Set();
      for (const o of loose) {
        if (o.storey === lv.id) continue;
        const host = allWalls.find((x) => x.guid === o.wallGuid);
        const here = readWalls(w, lv.id), at = wallAtSamePlace(o, host, here);
        const skip = (why) => out.skipped.push({ level: lv.name, kind: o.kind, typeKey: o.typeKey, width: o.width, height: o.height, why });
        if (!at) { skip('nowall'); continue; }
        if (readOpenings(w, lv.id, here).some((q) => q.wallGuid === at.wall.guid && q.offset < at.offset + o.width - 1 && q.offset + q.width > at.offset + 1)) { skip('taken'); continue; }
        if (putOpening(o, at.wall.guid, at.offset, at.flipped, lv)) { into.add(at.wall.guid); n.openings++; }
      }
      if (into.size) afterOpeningsFor(w, [...into]);

      // floors and ceilings need their room (or building outline) on the level
      const copied = new Map();
      const derived = (x, kind, make) => {
        try { const r = make(); note(r.guid, r.id); copied.set(x.guid, r.guid); return r; }
        catch (e) { if (!ROOMLESS.has(e.key)) throw e; out.skipped.push({ level: lv.name, kind, typeKey: '', width: 0, height: 0, why: 'noroom' }); return null; }
      };
      for (const f of floors) {
        if (f.storey === lv.id) continue;
        if (derived(f, 'floor', () => addFloor(w, { storey: lv.id, seed: f.seed, mode: f.mode, kind: f.kind, thickness: f.thickness, offset: f.offset, typeKey: f.typeKey, frame: f.frame }))) n.floors++;
      }
      for (const c of ceilings) {
        if (c.storey === lv.id) continue;
        const r = derived(c, 'ceiling', () => addCeiling(w, { storey: lv.id, seed: c.seed, mode: c.mode, height: c.height, thickness: c.thickness, typeKey: c.typeKey, points: c.points }));
        if (!r) continue;
        const own = {};
        if (c.pattern) own.pattern = c.pattern;
        if (c.gridU > 0) own.gridU = c.gridU;
        if (c.gridV > 0) own.gridV = c.gridV;
        if (c.gridX !== null) { own.gridX = c.gridX; own.gridY = c.gridY; }
        if (c.gridAngle) own.gridAngle = c.gridAngle;
        if (c.ceilingKind) {
          own.ceilingKind = c.ceilingKind;
          if (c.filmWidth > 0) own.filmWidth = c.filmWidth;
          if (c.shrink !== null) own.shrink = c.shrink;
          if (c.barLength > 0) own.barLength = c.barLength;
          if (c.drop !== null) own.drop = c.drop;
          if (c.direction) own.direction = c.direction;
        }
        if (Object.keys(own).length) updateDerived(w, r.guid, own);
        n.ceilings++;
      }
      // each wall's profile, slant and wall openings go with it, as Copy level does
      const hooks = wallShapeHooks();
      if (hooks?.copy && map.size) {
        const D2 = readDerived(w), wo = hooks.openings(w, walls), touched = [];
        const attach = (g) => { const hit = copied.get(g); return hit && [...D2.floors, ...D2.ceilings].some((x) => x.guid === hit) ? hit : ''; };
        for (const x of walls) if (map.has(x.guid) && (x.shape || wo.some((o) => o.wallGuid === x.guid)) && hooks.copy(w, x, map.get(x.guid), { guidFor: () => val(w.guid()), attach, openings: wo })) touched.push(map.get(x.guid));
        if (touched.length) regenWalls(w, lv.id, touched);
      }
      out.perLevel.push(n);
    }
    if (!out.ids.length) throw Object.assign(new Error('copylv.err.nothing'), { key: 'copylv.err.nothing', report: out });
    return out;
  });
}

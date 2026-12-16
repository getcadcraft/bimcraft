/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-dim-refs.js — MW.542: what a reference dimension can measure to besides two wall faces, and where those points are. No model access:
 * the host gives the walls and `ctx` = { grids: [{ tag, a, b }], columns: [{ guid, at }], openings: [{ guid, wallGuid, offset, width }] } in
 * the plan of the dimension's level (wall-dim-holds.js dimContext).
 *
 *   { wall, reference, station }                 a wall face or centre line (as before)
 *   { wall, reference, station: 0|1, end: true } one end of a wall
 *   { grid: tag, near: [x, y] }                  a grid line (`near` places the witness line between two grid lines)
 *   { column: guid }                             the middle of a column
 *   { opening: guid, at: 'a'|'c'|'b' }           a door or window: its edge nearer the wall start, its middle, its far edge
 */
import { referencePoint } from './wall-dimensions.js';

export const refKind = (r) => (r?.grid !== undefined ? 'grid' : r?.column !== undefined ? 'column' : r?.opening !== undefined ? 'opening' : r?.end ? 'end' : 'wall');
/** Two plain wall references: the dimension as it has always been. */
export const plainPair = (refs) => Array.isArray(refs) && refs.every((r) => refKind(r) === 'wall');
export const refKey = (r) => ({ grid: 'g:' + r.grid, column: 'c:' + r.column, opening: 'o:' + r.opening, end: 'w:' + r.wall, wall: 'w:' + r.wall })[refKind(r)];
export function validRef(r, references) {
  const k = refKind(r), id = (v) => typeof v === 'string' && !!v;
  if (k === 'grid') return id(r.grid) && Array.isArray(r.near) && r.near.length === 2 && r.near.every(Number.isFinite);
  if (k === 'column') return id(r.column);
  if (k === 'opening') return id(r.opening) && ['a', 'c', 'b'].includes(r.at);
  return !!r && id(r.wall) && references.includes(r.reference) && Number.isFinite(r.station) && r.station >= 0 && r.station <= 1;
}

const unit = (v) => { const L = Math.hypot(v[0], v[1]); return L > 1e-9 ? [v[0] / L, v[1] / L] : null; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const foot = (p, l) => { const k = (p[0] - l.p[0]) * l.u[0] + (p[1] - l.p[1]) * l.u[1]; return [l.p[0] + l.u[0] * k, l.p[1] + l.u[1] * k]; };
const gridRef = (r, ctx) => ctx.grids.find((g) => g.tag === r.grid);

/** The line a wall or grid reference lies on → { p, u } | null (a curved wall has none). */
export function refLine(r, walls, ctx) {
  if (refKind(r) === 'grid') { const g = gridRef(r, ctx), u = g && unit(sub(g.b, g.a)); return u ? { p: g.a, u } : null; }
  const wall = walls.find((w) => w.guid === r.wall);
  if (!wall || wall.bulge) return null;
  const a = referencePoint({ ...r, station: 0 }, [wall]), b = referencePoint({ ...r, station: 1 }, [wall]), u = a && b && unit(sub(b, a));
  return u ? { p: a, u } : null;
}
/** The point of a column, opening or wall-end reference (of a wall face: its station) → [x, y] | null. */
export function refPoint(r, walls, ctx) {
  const k = refKind(r);
  if (k === 'column') return ctx.columns.find((c) => c.guid === r.column)?.at || null;
  if (k === 'opening') {
    const o = ctx.openings.find((x) => x.guid === r.opening), wall = o && walls.find((w) => w.guid === o.wallGuid);
    if (!wall || wall.bulge) return null;
    const s = (o.offset + { a: 0, c: 0.5, b: 1 }[r.at] * o.width) / Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
    return referencePoint({ wall: wall.guid, reference: 'center', station: Math.max(0, Math.min(1, s)) }, [wall]);
  }
  if (k === 'grid') { const l = refLine(r, walls, ctx); return l ? foot(r.near, l) : null; }
  return referencePoint(r, walls);
}
/** The two points of a pair and the direction it measures in → { p: [p0, p1], dir } | null (something is gone or curved). */
export function pairGeom(refs, walls, ctx) {
  const kinds = refs.map(refKind), line = kinds.map((k) => k === 'wall' || k === 'grid'), lines = refs.map((r, i) => (line[i] ? refLine(r, walls, ctx) : null));
  if (refs.some((r, i) => line[i] && !lines[i])) return null;
  let p;
  if (line[0] && line[1]) {
    if (kinds[0] === 'grid' && kinds[1] === 'grid') { const p0 = foot(refs[0].near, lines[0]); p = [p0, foot(p0, lines[1])]; }
    else if (kinds[0] === 'grid') { const q = referencePoint(refs[1], walls); p = q && [foot(q, lines[0]), q]; }
    else { const q = referencePoint(refs[0], walls); p = q && [q, kinds[1] === 'grid' ? foot(q, lines[1]) : referencePoint(refs[1], walls)]; }
  } else if (line[0] || line[1]) {
    const i = line[0] ? 0 : 1, q = refPoint(refs[1 - i], walls, ctx);
    p = q && [];
    if (p) { p[1 - i] = q; p[i] = foot(q, lines[i]); }
  } else p = refs.map((r) => refPoint(r, walls, ctx));
  if (!p || !p[0] || !p[1]) return null;
  let dir;
  const li = kinds[0] === 'grid' ? 0 : kinds[1] === 'grid' ? 1 : line[0] ? 0 : line[1] ? 1 : -1;
  if (li >= 0) dir = [-lines[li].u[1], lines[li].u[0]];
  else {
    const o = refs.find((r) => refKind(r) === 'opening'), host = o && walls.find((w) => w.guid === ctx.openings.find((x) => x.guid === o.opening)?.wallGuid);
    dir = unit(host ? sub(host.b, host.a) : sub(p[1], p[0]));
  }
  return dir ? { p, dir } : null;
}

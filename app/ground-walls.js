/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ground-walls.js — where the site's ground meets each outside wall (0.15 MW.688), BimCraft's own. DOM-free and host-free:
 * plain data in, a report and findings out. tools/bimcraft-test/ground-walls-test.mjs.
 *
 * All heights are mm above the floor of the wall's own level; plan positions are mm in that level's plan.
 *
 *   runGroundWalls({ walls, rooms, ground, limits, picked, foundations }) → { rows, findings, counted: { walls, upper, noground } }
 *     walls   design-read.js's walls with { elev (the level floor's model z), baseOffset, extSide, bottom: [[s, z]…] | null }
 *     rooms   design-read.js's rooms (which side of a wall is outside; what an upper wall stands over)
 *     ground  (storey, x, y) → the finished ground's height above that level's floor, or null where there is no ground
 *     limits  { groundStep, groundBuried, groundHang, groundRise } (design-checks.js cleanLimits)
 *     picked  Set of wall GlobalIds: report only these (outside or not); null = every outside wall
 *     foundations  Set of level ids that have a foundation drawn
 * A row's samples run left to right as the wall is seen from outside: s, ends[0] and the drawing start at the left end.
 *   row = { guid, storey, name, side, len, samples: [{ s, ground, far, base }], min, max, ends: [g0, g1], baseMin, buried (most above the floor),
 *           gap (most under the base), rise (ground GROUND_PROBE out minus ground at the wall, the most), missing (samples with no ground),
 *           foundation, status: ['buried' | 'hang' | 'fall'] }
 *
 * A wall on an upper level that stands over a lower level (walls or rooms under it) is left out unless the ground reaches it.
 */
import { outsideWalls, wallPoint, inPoly, segDist } from './design-checks.js';

/** How far out from the wall's face the second ground height is read, to see which way the ground falls. */
export const GROUND_PROBE = 1000;
const MAX_SAMPLES = 2000;

/** A wall's base above its level at s mm along it: its bottom line when it has one. */
export function baseAt(wall, s) {
  const base = wall.baseOffset || 0, line = wall.bottom;
  if (!line || !line.length) return base;
  if (s <= line[0][0]) return base + line[0][1];
  for (let i = 1; i < line.length; i++) if (s <= line[i][0]) { const [s0, z0] = line[i - 1], [s1, z1] = line[i]; return base + (s1 > s0 ? z0 + (z1 - z0) * (s - s0) / (s1 - s0) : z1); }
  return base + line[line.length - 1][1];
}

/** The unit normal of the wall at s (left of its own direction). */
function normalAt(wall, s) {
  const p = wallPoint(wall, Math.max(0, s - 5)), q = wallPoint(wall, Math.min(wall.len, s + 5));
  const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
}

/** +1 or -1: the side of the wall (of normalAt) that faces out. Rooms decide; with none either side, away from the middle of the level's walls. */
function outSide(wall, walls, rooms) {
  const here = rooms.filter((r) => r.storey === wall.storey);
  const inRoom = (p) => here.some((r) => inPoly(p, r.poly) && !(r.holes || []).some((h) => inPoly(p, h)));
  const reach = wall.t / 2 + 60;
  let vote = 0;
  for (const f of [0.25, 0.5, 0.75]) {
    const s = wall.len * f, p = wallPoint(wall, s), n = normalAt(wall, s);
    const plus = inRoom([p[0] + n[0] * reach, p[1] + n[1] * reach]), minus = inRoom([p[0] - n[0] * reach, p[1] - n[1] * reach]);
    if (plus !== minus) vote += plus ? -1 : 1;
  }
  if (vote) return vote > 0 ? 1 : -1;
  const mates = walls.filter((w) => w.storey === wall.storey);
  const c = mates.reduce((a, w) => [a[0] + (w.a[0] + w.b[0]) / 2 / mates.length, a[1] + (w.a[1] + w.b[1]) / 2 / mates.length], [0, 0]);
  const p = wallPoint(wall, wall.len / 2), n = normalAt(wall, wall.len / 2);
  return (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] < 0 ? -1 : 1;
}

/** Is there building under this wall (a lower level of the same building with a wall or a room there)? */
function standsOnBuilding(wall, walls, rooms) {
  const lower = walls.filter((o) => (o.building ?? '') === (wall.building ?? '') && o.elev < wall.elev - 100);
  if (!lower.length) return false;
  const storeys = new Set(lower.map((o) => o.storey)), under = rooms.filter((r) => storeys.has(r.storey));
  const held = [0.25, 0.5, 0.75].filter((f) => {
    const p = wallPoint(wall, wall.len * f);
    return lower.some((o) => segDist(p, o.a, o.b) <= (o.t + wall.t) / 2 + 100) || under.some((r) => inPoly(p, r.poly));
  });
  return held.length >= 2;
}

const SIDE = (n) => (Math.abs(n[0]) >= Math.abs(n[1]) ? (n[0] > 0 ? 'right' : 'left') : (n[1] > 0 ? 'top' : 'bottom'));

export function runGroundWalls({ walls = [], rooms = [], ground, limits, picked = null, foundations = new Set() }) {
  const rows = [], findings = [];
  const counted = { walls: 0, upper: 0, noground: 0 };
  if (!ground) return { rows, findings, counted };
  const outside = outsideWalls({ walls, rooms });
  for (const w of walls) {
    if (picked ? !picked.has(w.guid) : !outside.has(w.guid)) continue;
    if (!(w.len > 0)) continue;
    const side = outSide(w, walls, rooms), n = Math.min(MAX_SAMPLES, Math.max(1, Math.ceil(w.len / limits.groundStep - 1e-9)));
    const samples = [];
    let missing = 0;
    for (let i = 0; i <= n; i++) {
      const s = w.len * i / n, p = wallPoint(w, s), nv = normalAt(w, s), off = w.t / 2 + 10;
      const at = (d) => ground(w.storey, p[0] + nv[0] * side * d, p[1] + nv[1] * side * d);
      const g = at(off), far = at(off + GROUND_PROBE);
      if (g === null) missing++;
      samples.push({ s, ground: g, far, base: baseAt(w, s) });
    }
    // left to right as seen from outside, whichever way the wall was drawn
    if (side > 0) { samples.reverse(); for (const q of samples) q.s = w.len - q.s; }
    const got = samples.filter((q) => q.ground !== null);
    const supported = standsOnBuilding(w, walls, rooms);
    // an upper wall over the building is only listed when the ground gets up to it
    if (supported && !picked && !got.some((q) => q.ground >= q.base - limits.groundHang)) { counted.upper++; continue; }
    if (!got.length) counted.noground++; else counted.walls++;
    const nm = normalAt(w, w.len / 2);
    const row = {
      guid: w.guid, storey: w.storey, len: w.len, side: SIDE([nm[0] * side, nm[1] * side]), samples, missing, supported, foundation: foundations.has(w.storey),
      min: got.length ? Math.min(...got.map((q) => q.ground)) : null, max: got.length ? Math.max(...got.map((q) => q.ground)) : null,
      ends: [samples[0].ground, samples[samples.length - 1].ground], baseMin: Math.min(...samples.map((q) => q.base)),
      buried: got.length ? Math.max(...got.map((q) => q.ground)) : null,
      gap: got.length ? Math.max(...got.map((q) => q.base - q.ground)) : null,
      rise: null, status: [],
    };
    const rises = samples.filter((q) => q.ground !== null && q.far !== null).map((q) => q.far - q.ground);
    if (rises.length) row.rise = Math.max(...rises);
    // how much of the wall a sample stands for: half a spacing on each side of it
    const lengthWhere = (test) => samples.reduce((sum, q, i) => sum + (q.ground !== null && test(q) ? (w.len / n) * (i === 0 || i === n ? 0.5 : 1) : 0), 0);
    const over = (q) => q.ground > limits.groundBuried + 0.5;
    const hang = (q) => !supported && q.base - q.ground > limits.groundHang + 0.5;
    const fall = (q) => q.far !== null && q.far - q.ground > limits.groundRise + 0.5;
    const add = (kind, level, figures) => findings.push({ id: kind + ':' + w.guid, group: 'ground', kind, level, vars: { guid: w.guid }, figures: figures.map(([id, value]) => ({ id, value, unit: 'mm' })), guids: [w.guid], storey: w.storey });
    if (got.some(over)) { row.status.push('buried'); add('groundburied', 'act', [['aboveFloor', row.buried], ['limit', limits.groundBuried], ['alongWall', lengthWhere(over)]]); }
    if (got.some(hang)) { row.status.push('hang'); add('groundhang', row.foundation ? 'look' : 'act', [['gap', row.gap], ['limit', limits.groundHang], ['alongWall', lengthWhere(hang)]]); }
    if (samples.some((q) => q.ground !== null && fall(q))) { row.status.push('fall'); add('groundfall', 'look', [['rise', row.rise], ['limit', limits.groundRise], ['alongWall', lengthWhere(fall)]]); }
    rows.push(row);
  }
  return { rows, findings, counted };
}

/** A CSV cell: text that a spreadsheet would read as a formula is quoted off; numbers stay numbers. */
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

/** One line per sample. `head` = the column words; `num(mm)` turns a length into the number to write; `name(row)`, `level(row)` and `found(row)` are words. */
export function groundCsv(rows, { head, num, name, level, found }) {
  const n = (v) => (v === null || v === undefined ? '' : num(v));
  const out = [head.map(cell).join(',')];
  for (const r of rows) for (const q of r.samples) {
    out.push([name(r), level(r), r.guid, n(q.s), n(q.ground), n(q.base), n(q.ground === null ? null : q.ground - q.base), n(q.far), found(r)].map(cell).join(','));
  }
  return out.join('\r\n') + '\r\n';
}

/** The profile drawing's geometry: a W × H box; x along the wall, y by height. → { x(s), y(z), lo, hi } */
export function profileScale(row, W = 300, H = 90, pad = 8) {
  const zs = [0];
  for (const q of row.samples) { zs.push(q.base); if (q.ground !== null) zs.push(q.ground); if (q.far !== null) zs.push(q.far); }
  let lo = Math.min(...zs), hi = Math.max(...zs);
  if (hi - lo < 500) { const m = (hi + lo) / 2; lo = m - 250; hi = m + 250; }
  return { lo, hi, x: (s) => pad + (W - 2 * pad) * s / (row.len || 1), y: (z) => pad + (H - 2 * pad) * (hi - z) / (hi - lo) };
}

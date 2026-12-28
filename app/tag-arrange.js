/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-arrange.js (MW.1706): lining up tags and straightening their leaders. Pure plan / view geometry, no DOM, no IFC:
 * tools/bimcraft-test/tag-arrange-test.mjs runs it in Node. "Page" means the screen's own axes (y up): a turned plan is turned
 * into them first, so left, right, level and upright are what the person sees.
 *
 *   pageBox(corners, turn)                      → { minX, minY, maxX, maxY } in page axes
 *   alignTags(items, { side, to, point }, turn) → Map(key → plan move [dx, dy])     items = [{ key, box: [plan corners] }] in pick order
 *   distributeTags(items, { axis, mode }, turn) → Map(key → plan move)
 *   straighten(from, tip, turn)                 → { d: plan move of the tag, deg } : the SHORTEST move that makes from → tip level,
 *                                                 upright or at 45 degrees on the screen. null when from and tip meet.
 *   catchLeader(from, tip, by, turn, tol)       → { by, deg } when the dragged tag is within `tol` (plan mm) of such a line, else null
 *   leaderAngle(from, tip, turn)                → the screen angle of from → tip in degrees (-180, 180]
 */
import { turnPt, unturnPt } from './plan-turn.js';
import { alignMoves, distributeMoves } from './align-moves.js';

export function pageBox(corners, turn = 0) {
  const P = corners.map((q) => turnPt(q, turn)), xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}
const planMoves = (m, turn) => new Map([...m].map(([k, d]) => [k, unturnPt(d, turn)]));
const paged = (items, turn) => items.map((it) => ({ guid: it.key, box: pageBox(it.box, turn) }));

export function alignTags(items, { side = 'left', to = 'selection', point = null } = {}, turn = 0) {
  return planMoves(alignMoves(paged(items, turn), { side, to, point: point ? turnPt(point, turn) : null }), turn);
}
export function distributeTags(items, { axis = 'h', mode = 'gaps' } = {}, turn = 0) {
  return planMoves(distributeMoves(paged(items, turn), { axis, mode }), turn);
}

export function leaderAngle(from, tip, turn = 0) {
  const v = turnPt([tip[0] - from[0], tip[1] - from[1]], turn);
  return Math.atan2(v[1], v[0]) * 180 / Math.PI;
}
export function straighten(from, tip, turn = 0) {
  const v = turnPt([tip[0] - from[0], tip[1] - from[1]], turn);
  if (!(Math.hypot(v[0], v[1]) > 1e-6)) return null;
  let best = null;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, u = [Math.cos(a), Math.sin(a)], s = v[0] * u[0] + v[1] * u[1];
    if (!(s > 1e-9)) continue;
    const d = [v[0] - u[0] * s, v[1] - u[1] * s], L = Math.hypot(d[0], d[1]);
    if (!best || L < best.L - 1e-9) best = { L, d, deg: k * 45 };
  }
  if (!best) return null;
  const d = best.L < 1e-7 ? [0, 0] : unturnPt(best.d, turn);
  return { d, deg: best.deg };
}
export function catchLeader(from, tip, by, turn, tol) {
  const at = [from[0] + by[0], from[1] + by[1]], s = straighten(at, tip, turn);
  if (!s || Math.hypot(s.d[0], s.d[1]) > tol) return null;
  return { by: [by[0] + s.d[0], by[1] + s.d[1]], deg: s.deg };
}

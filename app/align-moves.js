/* SPDX-License-Identifier: Apache-2.0 */
/** align-moves.js (MW.1706): the moves of Align and Distribute from boxes alone ({ guid, box }). Pure; model-modify.js re-exports them. */
const SIDES = { left: ['x', 'minX'], center: ['x', 'mid'], right: ['x', 'maxX'], top: ['y', 'maxY'], middle: ['y', 'mid'], bottom: ['y', 'minY'] };
const at = (b, ax, k) => (k === 'mid' ? (ax === 'x' ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2) : b[k]);

export function alignMoves(list, { side = 'left', to = 'selection', point = null } = {}) {
  const out = new Map();
  if (!list.length || !SIDES[side]) return out;
  const [ax, k] = SIDES[side];
  let target;
  if (to === 'point') { if (!point) return out; target = ax === 'x' ? point[0] : point[1]; }
  else if (to === 'first' || to === 'last') target = at((to === 'first' ? list[0] : list[list.length - 1]).box, ax, k);
  else {
    const all = { minX: Math.min(...list.map((e) => e.box.minX)), minY: Math.min(...list.map((e) => e.box.minY)), maxX: Math.max(...list.map((e) => e.box.maxX)), maxY: Math.max(...list.map((e) => e.box.maxY)) };
    target = at(all, ax, k);
  }
  for (const e of list) { const d = target - at(e.box, ax, k); if (Math.abs(d) > 1e-9) out.set(e.guid, ax === 'x' ? [d, 0] : [0, d]); }
  return out;
}

export function distributeMoves(list, { axis = 'h', mode = 'gaps' } = {}) {
  const out = new Map();
  if (list.length < 3) return out;
  const lo = axis === 'h' ? 'minX' : 'minY', hi = axis === 'h' ? 'maxX' : 'maxY';
  const row = list.slice().sort((a, b) => (a.box[lo] + a.box[hi]) - (b.box[lo] + b.box[hi]));
  const first = row[0], last = row[row.length - 1], n = row.length;
  if (mode === 'centers') {
    const c0 = (first.box[lo] + first.box[hi]) / 2, c1 = (last.box[lo] + last.box[hi]) / 2;
    row.forEach((e, i) => { const d = c0 + (c1 - c0) * i / (n - 1) - (e.box[lo] + e.box[hi]) / 2; if (Math.abs(d) > 1e-9) out.set(e.guid, axis === 'h' ? [d, 0] : [0, d]); });
  } else {
    const span = last.box[hi] - first.box[lo], sizes = row.reduce((s, e) => s + (e.box[hi] - e.box[lo]), 0), gap = (span - sizes) / (n - 1);
    let edge = first.box[lo];
    for (const e of row) { const d = edge - e.box[lo]; if (Math.abs(d) > 1e-9) out.set(e.guid, axis === 'h' ? [d, 0] : [0, d]); edge += (e.box[hi] - e.box[lo]) + gap; }
  }
  return out;
}

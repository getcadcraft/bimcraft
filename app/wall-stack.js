/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-stack.js — stacked walls (MW.823): the rules, no IFC and no DOM (bin/test-wall-stack.mjs runs them in Node).
 *
 * A stacked wall type is a named list of steps, bottom to top: a wall type and a height; the top step may have no height of its own
 * (height null = it takes the rest up to the stack's top). The steps line up by their centre, outside face or inside face. A placed
 * stack is ordinary walls, one per step, each with its base offset, marked as one stack (wall-stack-model.js).
 *
 * The stack's line is the centre line of its lowest wall; every other step is set off from it square to the line.
 */
export const ALIGNS = ['center', 'exterior', 'interior'];
export const STEPS_MAX = 12;
export const TYPES_MAX = 100;
/** The least a step may be (mm). */
export const STEP_MIN = 10;
export const NAME_MAX = 60;

/** A stack type as it may be kept, or null: { id, name, align, steps: [{ typeKey, height }] }. */
export function cleanStackType(t) {
  if (!t || typeof t !== 'object' || !Array.isArray(t.steps)) return null;
  const name = String(t.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const id = String(t.id ?? '').trim();
  if (!name || !id || t.steps.length < 2 || t.steps.length > STEPS_MAX) return null;
  const steps = [];
  for (let i = 0; i < t.steps.length; i++) {
    const s = t.steps[i], typeKey = String(s?.typeKey ?? '').trim(), top = i === t.steps.length - 1;
    if (!typeKey) return null;
    let height = s.height === null || s.height === undefined || s.height === '' ? null : Number(s.height);
    if (height === null && !top) return null;
    if (height !== null && !(Number.isFinite(height) && height >= STEP_MIN && height <= 1e6)) return null;
    steps.push({ typeKey, height });
  }
  return { id, name, align: ALIGNS.includes(t.align) ? t.align : 'center', steps };
}

/** How far each step's centre line is from the lowest step's, to the wall's left (mm). thick[k] = step k's wall thickness. */
export function stepOffsets(align, thick, extSide = 'left') {
  const sign = (extSide === 'right' ? -1 : 1) * (align === 'exterior' ? 1 : align === 'interior' ? -1 : 0);
  return thick.map((t) => sign * (thick[0] - t) / 2 || 0);
}

/**
 * Where each step stands. `stack`: { offset (the stack's base offset, mm), total (its height, mm; unused when the top step has its
 * own) }. → [{ baseOffset, height }] or null when the lower steps leave nothing for the top one.
 */
export function stepBands(steps, { offset = 0, total = 0 } = {}) {
  const out = [];
  let z = 0;
  for (let i = 0; i < steps.length; i++) {
    const h = steps[i].height ?? total - z;
    if (!(h >= STEP_MIN - 1e-6)) return null;
    out.push({ baseOffset: offset + z, height: h });
    z += h;
  }
  return out;
}

/**
 * The step a door or window goes into: `sill` is measured from the stack's base. → { k, sill (from that step's base) } or null when
 * it would cross a joint or stand outside the stack.
 */
export function stepFor(heights, sill, height) {
  let z = 0;
  for (let k = 0; k < heights.length; k++) {
    if (sill >= z - 0.5 && sill + height <= z + heights[k] + 0.5) return { k, sill: Math.max(0, sill - z) };
    z += heights[k];
  }
  return null;
}

/** A wall's line moved `off` mm to its left: straight and arc walls (an arc stays concentric: same bulge). → { a, b } */
export function offsetLine(a, b, bulge, off) {
  if (!off) return { a: [a[0], a[1]], b: [b[0], b[1]] };
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, u = [dx / L, dy / L];
  // the direction the wall leaves each end: the chord turned by -θ/2 at a, +θ/2 at b (bulge = tan(θ / 4), + anticlockwise)
  const half = 2 * Math.atan(bulge || 0);
  const move = (p, ang) => { const c = Math.cos(ang), s = Math.sin(ang), tx = u[0] * c - u[1] * s, ty = u[0] * s + u[1] * c; return [p[0] - ty * off, p[1] + tx * off]; };
  return { a: move(a, -half), b: move(b, half) };
}

/** Where the two straight lines cross, or null when they are parallel. */
export function crossing(p, q) {
  const u = [p.b[0] - p.a[0], p.b[1] - p.a[1]], v = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
  const c = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(c) < 1e-9 * (Math.hypot(...u) * Math.hypot(...v) || 1)) return null;
  const s = ((q.a[0] - p.a[0]) * v[1] - (q.a[1] - p.a[1]) * v[0]) / c;
  return [p.a[0] + u[0] * s, p.a[1] + u[1] * s];
}

/**
 * Corners and T's between stacks, so step k of one meets step k of the other. `stacks`: [{ storey, base: { a, b, t, bulge },
 * lines: [{ a, b }] per step, thick: [] }]; `lines` are changed in place. Curved stacks keep their square ends.
 */
export function joinStacks(stacks, tol = 1) {
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
  const straight = stacks.filter((s) => !s.base.bulge);
  for (const A of straight) for (const end of ['a', 'b']) {
    const p = A.base[end];
    const corner = straight.filter((B) => B !== A && B.storey === A.storey && (near(B.base.a, p) || near(B.base.b, p)));
    if (corner.length === 1) {
      const B = corner[0], other = near(B.base.a, p) ? 'a' : 'b';
      for (let k = 1; k < Math.min(A.lines.length, B.lines.length); k++) {
        const X = crossing(A.lines[k], B.lines[k]);
        if (X && Math.hypot(X[0] - p[0], X[1] - p[1]) <= 4 * Math.max(A.thick[0], B.thick[0])) { A.lines[k][end] = X; B.lines[k][other] = [X[0], X[1]]; }
      }
      continue;
    }
    if (corner.length) continue;
    for (const B of straight) {
      if (B === A || B.storey !== A.storey) continue;
      const u = [B.base.b[0] - B.base.a[0], B.base.b[1] - B.base.a[1]], L = Math.hypot(u[0], u[1]) || 1;
      const s = ((p[0] - B.base.a[0]) * u[0] + (p[1] - B.base.a[1]) * u[1]) / L, off = ((p[1] - B.base.a[1]) * u[0] - (p[0] - B.base.a[0]) * u[1]) / L;
      if (!(s > tol && s < L - tol && Math.abs(off) <= B.thick[0] / 2 + tol)) continue;
      for (let k = 1; k < A.lines.length; k++) {
        const host = B.lines[Math.min(k, B.lines.length - 1)];
        // the stem's end keeps its place across the host: its own centre-line end meets the host step's centre line only when the stem's base does
        const X = Math.abs(off) <= tol ? crossing(A.lines[k], host) : null;
        if (X && Math.hypot(X[0] - p[0], X[1] - p[1]) <= 4 * Math.max(A.thick[0], B.thick[0])) A.lines[k][end] = X;
      }
      break;
    }
  }
  return stacks;
}

/** The marks of a model's walls that make whole stacks: every step 0 … n-1 once, on one level. → Set of wall keys. */
export function wholeStacks(walls) {
  const by = new Map(), out = new Set();
  for (const x of walls) if (x.stackMark) { if (!by.has(x.stackMark.id)) by.set(x.stackMark.id, []); by.get(x.stackMark.id).push(x); }
  for (const list of by.values()) {
    const n = list[0].stackMark.n;
    if (n < 2 || list.length !== n) continue;
    const ks = new Set(list.map((x) => x.stackMark.k));
    if (ks.size === n && [...ks].every((k) => k >= 0 && k < n) && list.every((x) => x.storey === list[0].storey && x.stackMark.n === n && x.stackMark.type === list[0].stackMark.type)) for (const x of list) out.add(x.guid);
  }
  return out;
}

/** May two walls be joined, as far as stacks go? A step meets the same step; a plain wall meets the lowest. */
export const stepsMeet = (a, b) => {
  const i = a?.joinOff?.step, j = b?.joinOff?.step;
  if (i === undefined && j === undefined) return true;
  return (i ?? 0) === (j ?? 0);
};
/** Join groups by step: null when no wall is a step of a stack, else [{ members, around }] (plain walls are members of step 0). */
export function stepGroups(walls, stepOf = (x) => x.joinOff?.step) {
  const steps = new Set(walls.map(stepOf).filter((s) => s !== undefined));
  if (!steps.size) return null;
  steps.add(0);
  const plain = walls.filter((x) => stepOf(x) === undefined);
  return [...steps].sort((a, b) => a - b).map((s) => {
    const own = walls.filter((x) => stepOf(x) === s);
    return { members: s === 0 ? [...own, ...plain] : own, around: [...own, ...plain] };
  });
}

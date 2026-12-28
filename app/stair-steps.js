/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stair-steps.js (MW.601): the numbered steps of a stair, for the riser numbers and the tread tag. No DOM: Node runs it
 * (tools/bimcraft-test/stair-steps-test.mjs). Everything comes from the stair's own layout (res-stair.js stairLayout), so it is
 * worked out again after every change to the stair.
 *
 * Step k (1 … the number of risers) is riser k counted from the foot of the whole stair: the upright face walked up onto tread or
 * landing k (the last one goes up onto the floor above), numbered as the plan's tread numbers are.
 *
 *   stairSteps(stair, height) → { n, treads, going, rise, width, steps: [{ k, a, b, into, z0, z1, poly, tread }] } | null
 *        a, b = the riser's ends (plan mm) · into = the way up across it · z0, z1 = its foot and head above the stair's level ·
 *        poly = the outline of the tread or landing it goes up to (null for the last) · tread = it goes up to a tread (has a going)
 *   readStairSteps(w, levels?) → [{ guid, storey, …stairSteps }]
 *   stepInView(step, F, levelElevation) → { x, y, side, depth, far, box: [x0, y0, x1, y1] }    F = elev-edit.js frameOf
 *        x, y = the point a number stands beside; side = -1 | 1, the side of it that is clear of the steps
 *   stepText({ k, going, rise, n, tread }, { going, rise }, units) → "7" | "7, 11\", 7 1/8\""
 */
import { stairLayout, readStairs, stairHeight, frontEdge, segDist } from './res-stair.js';
import { readLevels } from './model-levels.js';
export { stepText } from './plan-marks.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const mean = (poly) => [poly.reduce((q, v) => q + v[0], 0) / poly.length, poly.reduce((q, v) => q + v[1], 0) / poly.length];

export function stairSteps(stair, height) {
  let L = null;
  try { L = stairLayout({ ...stair, height }); } catch (e) { return null; }
  if (!L || L.error || !L.pieces?.length || !L.walk?.length) return null;
  const seq = [];
  for (const pc of L.pieces) {
    if (pc.kind === 'landing') seq.push({ poly: pc.poly, z: pc.z, tread: false });
    else for (const t of pc.treads || []) seq.push({ poly: t.poly, z: t.z, tread: true });
  }
  const foot = L.walk[0], end = L.walk[L.walk.length - 1], steps = [];
  for (let k = 1; k <= L.n; k++) {
    const e = seq[k - 1], prev = seq[k - 2];
    let a, b, into;
    if (e) {
      const F = frontEdge(e.poly, prev?.poly || null, foot);
      a = F.a; b = F.b; into = F.n;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!e.tread && prev && len > stair.width + 1) {   // a wide landing: the riser is only as wide as the flight below it
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], c = mean(prev.poly), s = dot([c[0] - a[0], c[1] - a[1]], u);
        const m = [a[0] + u[0] * s, a[1] + u[1] * s];
        a = [m[0] - u[0] * stair.width / 2, m[1] - u[1] * stair.width / 2]; b = [m[0] + u[0] * stair.width / 2, m[1] + u[1] * stair.width / 2];
      }
    } else {
      // up onto the floor above: the far edge of the last step, the one the walking line ends on
      if (!prev) break;
      let best = null;
      for (let i = 0; i < prev.poly.length; i++) {
        const p = prev.poly[i], q = prev.poly[(i + 1) % prev.poly.length];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1) continue;
        const d = segDist(end, p, q);
        if (!best || d < best.d) best = { p, q, d };
      }
      if (!best) break;
      a = best.p; b = best.q;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = mean(prev.poly);
      into = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      if (dot([c[0] - a[0], c[1] - a[1]], into) > 0) into = [-into[0], -into[1]];
    }
    steps.push({ k, a, b, into, z0: (L.base || 0) + (k - 1) * L.riser, z1: (L.base || 0) + k * L.riser, poly: e ? e.poly : null, tread: !!e?.tread });
  }
  return { n: L.n, treads: L.treads, going: L.tread, rise: L.riser, width: stair.width, steps };
}

/** Every stair of the model with its steps (a stair that cannot be laid out has none). */
export function readStairSteps(w, levels = null) {
  const out = [], list = readStairs(w);
  if (list.length) levels ||= readLevels(w);
  for (const st of list) {
    const s = stairSteps(st, stairHeight(w, st, levels).height);
    out.push({ guid: st.guid, storey: st.storey, ...(s || { n: 0, steps: [] }) });
  }
  return out;
}

export function stepInView(step, F, levelElevation) {
  const xa = dot(step.a, F.right), xb = dot(step.b, F.right), len = Math.hypot(step.b[0] - step.a[0], step.b[1] - step.a[1]) || 1;
  const facing = Math.abs(xb - xa) / len > 0.5;   // the riser is seen across (from the foot or the head), not edge on
  const y0 = levelElevation + step.z0 - F.base, y1 = levelElevation + step.z1 - F.base;
  const x = facing ? Math.min(xa, xb) : (xa + xb) / 2;
  const up = dot(step.into, F.right);
  const side = facing || up > 0 ? -1 : 1;   // the side the step is walked up from is clear of the stair
  const xs = [xa, xb, ...(step.poly || []).map((p) => dot(p, F.right))];
  const depthOf = (p) => dot([p[0] - F.o[0], p[1] - F.o[1]], F.dir);
  const depths = [step.a, step.b, ...(step.poly || [])].map(depthOf);
  return { x, y: (y0 + y1) / 2, side, depth: Math.min(...depths), far: Math.max(...depths), mid: (xa + xb) / 2, box: [Math.min(...xs), y0, Math.max(...xs), y1] };
}

/** The steps Number risers marks: 'all' · 'fifth' (5, 10, 15 …) · 'ends' (the first and the last). */
export const STEP_CHOICES = ['all', 'fifth', 'ends'];
export function stepsChosen(n, choice) {
  const out = [];
  for (let k = 1; k <= n; k++) if (choice === 'fifth' ? k % 5 === 0 : choice === 'ends' ? k === 1 || k === n : true) out.push(k);
  return out;
}

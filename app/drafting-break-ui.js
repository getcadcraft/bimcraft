/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-break-ui.js — Break on a drafting spline or polyline (MW.717), inside the Split tool (wall-tools-ui.js; walls split as
 * before). The first click marks a point on the curve; a second click takes out what lies between the two, Enter (or the same place
 * again) splits it at the first. A closed curve then asks which side to keep (Enter: the longer). Each cut is one undo step.
 * The cut itself is drafting-cut.js (breakPlan) and drafting.js (cutDrafting).
 */
import { shapeOf, breakPlan } from './drafting-cut.js';
import { cutDrafting } from './drafting.js';
import { sampleCurve } from './drafting-spline.js';

export function breakDrafting(A, hint) {
  let B = null;   // { guid, u1, u2 }
  const items = () => (A.ask('draftingHere') || []).filter((d) => d.kind === 'spline' || d.kind === 'lines');
  const status = (key) => A.host.status(A.t(key), true);
  const offLine = (d, p) => {
    const P = d.closed ? [...d.pts, d.pts[0]] : d.pts;
    let best = Infinity;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], dx = P[i + 1][0] - a[0], dy = P[i + 1][1] - a[1], L2 = dx * dx + dy * dy;
      const k = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy));
    }
    return best;
  };
  /** The drawn spline or polyline under p: { d, off } | null. */
  function hit(p) {
    const tol = A.pv().pxToMm(8);
    let best = null;
    for (const d of items()) { const off = offLine(d, p); if (off <= tol && (!best || off < best.off)) best = { d, off }; }
    return best;
  }
  const current = () => { const d = B && items().find((x) => x.guid === B.guid); if (B && !d) { B = null; hint(); } return d ? { d, shape: shapeOf(d) } : null; };
  function commit(d, plan) {
    if (plan.error) { status(plan.error); return; }
    B = null;
    A.commit(cutDrafting(d.guid, plan.pieces), { label: A.t('walls.tool.split'), verb: A.t('walls.verb.split'), select: [] });
    hint();
  }
  /** Enter: split at the one point; on a closed curve with two, keep the longer side. */
  function enter() {
    const c = current();
    if (!c) return false;
    commit(c.d, breakPlan(c.shape, B.u1, B.u2));
    return true;
  }
  function take(c, u) {
    if (B.u2 !== null) { commit(c.d, breakPlan(c.shape, B.u1, B.u2, u)); return; }
    const a = c.shape.at(B.u1), b = c.shape.at(u);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= A.pv().pxToMm(6)) { commit(c.d, breakPlan(c.shape, B.u1)); return; }
    if (c.shape.closed) { B.u2 = u; A.host.status(A.t('walls.hint.brkkeep')); hint(); return; }
    commit(c.d, breakPlan(c.shape, B.u1, u));
  }
  return {
    hit,
    active: () => !!current(),
    hintKey: () => (B ? (B.u2 === null ? 'walls.hint.brk2' : 'walls.hint.brkkeep') : null),
    /** A click while a cut is under way (true when it was one). */
    next(p) {
      const c = current();
      if (!c) return false;
      if (offLine(c.d, p) > A.pv().pxToMm(12)) { status('walls.err.brkoff'); return true; }
      take(c, c.shape.near(p));
      return true;
    },
    start(d, p) { const shape = shapeOf(d); if (shape) { B = { guid: d.guid, u1: shape.near(p), u2: null }; hint(); A.drawOverlay(); } },
    /** A typed distance from the start of the curve under way, or of the one under the pointer. */
    typed(mm, at) {
      const c = current();
      if (c) { take(c, c.shape.along(mm)); return true; }
      const h = at && hit(at), shape = h && shapeOf(h.d);
      if (!shape) return false;
      B = { guid: h.d.guid, u1: shape.along(mm), u2: null };
      hint(); A.drawOverlay();
      return true;
    },
    enter,
    reset() { const had = !!B; B = null; return had; },
    overlay(o, p) {
      const c = current();
      if (!c) { const h = p && hit(p), s = h && shapeOf(h.d); if (s) o.points.push(s.at(s.near(p))); return; }
      const { shape } = c, one = shape.at(B.u1);
      o.points.push(one);
      if (B.u2 !== null) o.points.push(shape.at(B.u2));
      if (!p || offLine(c.d, p) > A.pv().pxToMm(12)) return;
      const u = shape.near(p);
      o.points.push(shape.at(u));
      // what would be left
      const plan = breakPlan(shape, B.u1, B.u2 ?? u, B.u2 === null ? null : u);
      for (const piece of plan.pieces || []) {
        const P = piece.curve ? sampleCurve(piece.curve, Math.max(0.1, A.pv().pxToMm(0.5))).pts : piece.pts;
        for (let i = 1; i < P.length; i++) o.dashed.push([P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]]);
      }
    },
  };
}

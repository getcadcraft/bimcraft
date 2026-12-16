/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-jog-grips-ui.js — grips at the steps of a jogged section line on the plan (0.14 MW.491). Mounted by res-ui.js through the same
 * extension hooks the fence grips use. The Select tool, one jogged section line picked: a round grip in the middle of each step. Drag it
 * and the step slides along the line (it snaps as the other drawing tools do and stays between its neighbours); the section view is made
 * again from the model, so it follows. One drag = one undo step. Esc cancels.
 */
import { frameOf, stepsOf, moveJog, pointsOf } from './section-jog.js';
import { changeSectionLine } from './res-sheets.js';
import { fmtLen } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function mountSectionJogGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, swallow: false };
  const t = (...a) => A.t(...a);

  /** The jogged section line picked (exactly one thing picked, the Select tool, its level on the plan). */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb();
    return (R.secs || []).find((s) => s.points && s.kind !== 'elevation' && s.storey === A.S.level && k + s.id === keys[0]) || null;
  }
  const gripsOf = (sl) => stepsOf(sl).map((st, i) => ({ i, p: [(st.a[0] + st.b[0]) / 2, (st.a[1] + st.b[1]) / 2] }));
  const hit = (sl, p, e) => { const reach = A.pv().pxToMm(e && e.pointerType === 'touch' ? 24 : 9); return gripsOf(sl).filter((g) => D(p, g.p) <= reach).sort((x, y) => D(p, x.p) - D(p, y.p))[0] || null; };
  /** The line with step i at the pointer: { next, at (mm along the line), snap }. */
  function solve(d, p, e) {
    const sn = A.snapAt(p, e), f = frameOf(d.line);
    // the pointer keeps its distance from the grip until it snaps to something
    const snapped = sn.kind && sn.kind !== 'free', q = snapped ? sn.p : [sn.p[0] - d.off[0], sn.p[1] - d.off[1]];
    const at = (q[0] - f.o[0]) * f.u[0] + (q[1] - f.o[1]) * f.u[1];
    return { at, next: moveJog(d.line, d.i, at), snap: snapped ? sn : null };
  }

  window.addEventListener('keydown', (e) => {
    if (G.drag && e.key === 'Escape') { G.drag = null; A.S.drag = null; A.drawOverlay(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  A = modelUi.extend({
    gripAt(p, e) { const sl = cur(); return !!(sl && hit(sl, p, e)); },
    down(p, e) {
      G.swallow = false;
      const sl = cur(), g = sl && hit(sl, p, e);
      if (!g) return false;
      G.drag = { i: g.i, line: sl, off: [p[0] - g.p[0], p[1] - g.p[1]], at: null };
      A.host.status(t('res.sec.jog.grip'));
      return true;
    },
    drag(p, e) { const d = G.drag; if (d) d.at = solve(d, p, e); },
    up(p, e, { moved, cancel }) {
      const d = G.drag;
      G.drag = null;
      if (!d) return;
      G.swallow = true;
      if (cancel || moved <= 4) { A.drawOverlay(); return; }
      const r = d.at || solve(d, p, e);
      if (!r.next) { A.host.status(t('res.err.sectionjog'), true); A.drawOverlay(); return; }
      const guid = d.line.guid;
      A.commit(changeSectionLine(guid, { points: r.next.points || null, ...(r.next.points ? {} : { a: r.next.a, b: r.next.b }) }),
        { label: t('res.sec.jog'), verb: t('model.verb.moved'), reselect: () => { const s = (R.secs || []).find((x) => x.guid === guid); return s ? [A.kb() + s.id] : null; } });
      // the rebuild keeps a pick only for what the 3D view holds, and a section line is not in it: pick the line again once the rebuild is done (0.15 MW.491)
      const t0 = Date.now(), again = () => {
        const sl = (R.secs || []).find((x) => x.guid === guid);
        if (sl && !A.S.queue.length && !A.S.busy && !A.S.reloading) { if (!A.selectedKeys().length) A.host.select([A.kb() + sl.id]); A.drawOverlay(); }
        else if (Date.now() - t0 < 6000) setTimeout(again, 150);
      };
      setTimeout(again, 200);
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; },
    overlay(o) {
      const sl = cur();
      if (!sl) return;
      const d = G.drag;
      if (!d) { o.grips = [...(o.grips || []), ...gripsOf(sl).map((g) => ({ p: g.p, kind: 'mid' }))]; return; }
      const r = d.at;
      if (!r) return;
      if (r.next) { const pts = pointsOf(r.next); for (let i = 1; i < pts.length; i++) o.lines.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]); }
      const g = gripsOf(r.next || d.line)[d.i];
      if (g) o.hud = { p: g.p, text: r.next ? t('res.sec.jog.gripat', { len: fmtLen(r.at, A.units()) }) : t('res.err.sectionjog') };
      if (r.snap) o.snap = { p: r.snap.p, kind: r.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftSectionGrips = { state: G, gripsOf: () => { const sl = cur(); return sl ? gripsOf(sl) : []; } };   // for tests
  return { state: G };
}

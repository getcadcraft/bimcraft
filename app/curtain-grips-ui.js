/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-grips-ui.js — a grip at each end of a picked curtain system in the plan (MW.1675). Mounted by curtain-ui.js through the same
 * extension hooks as the beam grips. The Select tool, one upright straight system picked (none on a face or along an arc):
 *   square grip at each end   drag: that end moves along or off the line, snapping as a wall's end does; type a length while the grip
 *                             is held and press Enter to set it.
 * One drag = one undo step, through line-elements.js setLines(), so the grid, the top profile and the infill follow as they do for Extend.
 * Esc cancels. Test hook: window.bimcraftCurtainGrips.
 */
import { setLines } from './line-elements.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const LEAST = 200;

export function mountCurtainGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, swallow: false };

  /** The picked system of the level shown, when exactly one thing is picked, the Select tool is on and it has a straight line. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb();
    const c = R.list().find((x) => x.storey === A.S.level && (k + x.id === keys[0] || x.parts.some((p) => k + p === keys[0])));
    if (!c || c.source !== 'line' || c.bulge || Math.abs(c.frame.y[2]) < 0.999) return null;
    const f = R.footprint(c);
    return f.up && !f.curved ? { c, a: [f.a[0], f.a[1]], b: [f.b[0], f.b[1]] } : null;
  }
  const gripsOf = (s) => [{ p: s.a, kind: 'a' }, { p: s.b, kind: 'b' }];
  const hit = (s, p, e) => { const px = e && e.pointerType === 'touch' ? 24 : 9; return gripsOf(s).filter((x) => D(p, x.p) <= A.pv().pxToMm(px)).sort((x, y) => D(p, x.p) - D(p, y.p))[0] || null; };

  /** The line with the dragged end at the pointer (or at the typed length from the other end, the way the pointer goes). */
  function solve(d, p, e) {
    const s = d.line, fixed = d.kind === 'a' ? s.b : s.a, was = d.kind === 'a' ? s.a : s.b;
    let q = was, snap = null;
    if (p) { const sn = A.snapFrom(p, e, fixed); q = sn.p; snap = sn.kind && sn.kind !== 'free' ? sn : null; }
    const mm = d.typed ? parseLen(d.typed, A.units()) : NaN;
    if (mm > 0) { const L = D(q, fixed) || 1; q = [fixed[0] + (q[0] - fixed[0]) / L * mm, fixed[1] + (q[1] - fixed[1]) / L * mm]; snap = null; }
    return { a: d.kind === 'a' ? q : s.a, b: d.kind === 'b' ? q : s.b, end: q, snap, len: D(q, fixed) };
  }
  function commit(d, r) {
    if (r.len < LEAST) { A.host.status(lenWhy(A.t), true); A.drawOverlay(); return; }
    const s = d.line, el = { kind: 'curtain', guid: s.c.guid, storey: s.c.storey, a: s.a, b: s.b };
    R.tried(setLines([{ el, a: r.a, b: r.b }]), { label: A.t('curtain.system'), verb: A.t('model.verb.moved'), select: [A.kb() + s.c.id] });
    A.drawOverlay();
  }
  const stop = () => { G.drag = null; A.S.drag = null; A.drawOverlay(); };

  window.addEventListener('keydown', (e) => {
    const d = G.drag;
    if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
    const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); take(); return; }
    if (e.key === 'Enter') { if (d.typed) { const r = solve(d, d.p, d.e); stop(); G.swallow = true; commit(d, r); } take(); return; }
    if (e.key === 'Backspace') d.typed = d.typed.slice(0, -1);
    else if (e.key.length === 1 && /[0-9.,'"\- \/a-z+*()]/i.test(e.key)) d.typed += e.key;
    else return;
    d.at = solve(d, d.p, d.e); take(); A.drawOverlay();
  }, true);

  A = modelUi.extend({
    gripAt(p, e) { const s = cur(); return !!(s && hit(s, p, e)); },
    down(p, e) {
      G.swallow = false;
      const s = cur();
      const g = s && hit(s, p, e);
      if (!g) return false;
      G.drag = { kind: g.kind, line: s, at: null, typed: '', p: null, e: null };
      return true;
    },
    drag(p, e) { const d = G.drag; if (d) { d.p = p; d.e = { pointerType: e?.pointerType, shiftKey: e?.shiftKey, altKey: e?.altKey, ctrlKey: e?.ctrlKey, metaKey: e?.metaKey }; d.at = solve(d, p, e); } },
    up(p, e, { moved, cancel }) {
      const d = G.drag;
      if (!d) return;
      G.drag = null;
      if (cancel || !cur()) { A.drawOverlay(); return; }
      G.swallow = moved <= 4;
      if (moved <= 4 && !d.typed) { A.drawOverlay(); return; }
      commit(d, solve(d, p, e));
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; },
    overlay(o) {
      const s = cur();
      if (!s) return;
      const d = G.drag;
      if (!d) { o.grips = [...(o.grips || []), ...gripsOf(s).map((g) => ({ p: g.p, kind: 'end' }))]; return; }
      const r = d.at;
      if (!r) return;
      o.lines.push([r.a[0], r.a[1], r.b[0], r.b[1]]);
      o.hud = { p: r.end, text: fmtLen(r.len, A.units()) + (d.typed ? '\n' + d.typed : '') };
      if (r.snap) o.snap = { p: r.snap.p, kind: r.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftCurtainGrips = { state: G, gripsOf: () => { const s = cur(); return s ? gripsOf(s) : []; } };   // for tests
  return { state: G };
}

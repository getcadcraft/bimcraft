/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fence-grips-ui.js — grips on a placed fence in the plan (0.14 MW.377). Mounted by res-ui.js (`mountFenceGrips(modelUi, R)`) through the same
 * extension hooks the beam grips use. The Select tool, one part of a fence picked (a post, a panel, a rail, a picket, a gate):
 *   square grip at each end and corner   drag: that point moves (snaps as the other drawing tools do); the posts, panels and pickets are laid out again.
 *                                        Click it, then press Delete: the corner goes (a fence keeps two points at least).
 *   round grip mid-arc                   drag: the arc bends through the pointer (the bulge changes).
 *   "+" grip mid-line                    drag: a new corner is made there.
 * A smooth curve has end and corner grips and the + grips. A drag that leaves a gate without a straight part to stand on is refused with the reason
 * (the library's own check, fence-bim.js reshapeFence). One drag = one undo step (A.commit). Esc cancels. Fences placed before this build carry no
 * fence id and so have no grips (they are laid out again from the Library or drawn anew).
 */
import { reshapeFence, pathPieces } from './fence-bim.js';
import { bulgeThrough, arcMid } from './model-arcs.js';
import { fmtLen } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const MIN = 150;   // mm: two points closer than this cannot hold a post each

export function mountFenceGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, swallow: false, corner: null };
  const t = (...a) => A.t(...a);
  const tol = (px) => A.pv().pxToMm(px);

  /** The fence of the part picked: { fid, storey, ids, rec, pts, bulges, smooth, closed } (mm) when exactly one thing is picked and the Select tool is on. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb(), f = (R.fences || []).find((q) => q.storey === A.S.level && q.ids.some((i) => k + i === keys[0]));
    if (!f) return null;
    const pts = f.rec.pts.map((p) => [p.x * 1000, p.y * 1000]);
    return { ...f, pts, bulges: f.rec.smooth ? [] : (f.rec.bulges || []), smooth: !!f.rec.smooth, closed: !!f.rec.closed };
  }
  /** The grips of a fence: points ('pt', i), arc middles ('mid', segment), line middles ('add', segment). */
  function gripsOf(f) {
    const out = f.pts.map((p, i) => ({ p, kind: 'pt', i }));
    (pathPieces(f.pts, f.bulges, f.smooth, f.closed) || []).forEach((pc, i) => { out.push({ p: pc.mid, kind: pc.curved && !f.smooth ? 'mid' : 'add', i }); });
    return out;
  }
  /** The fence with the pointer at p: { pts, bulges, err, snap, len }. */
  function solve(d, p, e) {
    const f = d.fence, n = f.pts.length, nSeg = f.closed ? n : n - 1;
    const bl = Array.from({ length: nSeg }, (_, i) => f.bulges[i] || 0);
    if (d.kind === 'mid') {
      const a = f.pts[d.i], b = f.pts[(d.i + 1) % n], sn = A.snapAt(p, e), g = bulgeThrough(a, sn.p, b);
      bl[d.i] = Math.abs(g) < 1e-4 ? 0 : g;
      return { pts: f.pts, bulges: bl, snap: null, err: Math.abs(g) > 1 ? 'struct.err.beam.arc' : null };
    }
    if (d.kind === 'add') {
      const sn = A.snapAt(p, e), pts = [...f.pts]; pts.splice(d.i + 1, 0, sn.p); bl.splice(d.i, 1, 0, 0);
      return { pts, bulges: bl, snap: sn.kind && sn.kind !== 'free' ? sn : null, err: null };
    }
    const prev = f.pts[(d.i - 1 + n) % n], sn = A.snapFrom(p, e, f.closed || d.i > 0 ? prev : f.pts[1]), pts = f.pts.map((q, i) => (i === d.i ? sn.p : q));
    const near = pts.some((q, i) => (f.closed || i + 1 < n) && D(q, pts[(i + 1) % n]) < MIN);
    return { pts, bulges: bl, snap: sn.kind && sn.kind !== 'free' ? sn : null, err: near ? 'fence.grip.short' : null };
  }
  const hit = (f, p, e) => { const px = e && e.pointerType === 'touch' ? 24 : 9; return gripsOf(f).filter((x) => D(p, x.p) <= tol(px)).sort((x, y) => (x.kind === 'pt' ? 0 : 1) - (y.kind === 'pt' ? 0 : 1) || D(p, x.p) - D(p, y.p))[0] || null; };
  const cancel = () => { if (!G.drag) return; G.drag = null; A.S.drag = null; A.drawOverlay(); };
  const reselect = (fid, storey) => () => { const f = (R.fences || []).find((q) => q.fid === fid && q.storey === storey); return f ? [A.kb() + f.ids[0]] : null; };
  const run = (f, ch) => A.commit(reshapeFence(f.fid, f.storey, ch), { label: t('fence.grip.label'), verb: t('model.verb.moved'), reselect: reselect(f.fid, f.storey) });

  window.addEventListener('keydown', (e) => {
    if (G.drag && e.key === 'Escape') { cancel(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && G.corner != null && !/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) {
      const f = cur(), i = G.corner; G.corner = null;
      if (!f || i >= f.pts.length) return;
      e.preventDefault(); e.stopImmediatePropagation();
      removeCorner(f, i);
    }
  }, true);

  /** Corner i goes; the two parts that met there become one straight part. */
  function removeCorner(f, i) {
    const n = f.pts.length;
    if (n <= (f.closed ? 3 : 2)) { A.host.status(t('fence.err.short'), true); return; }
    const pts = f.pts.filter((_, k) => k !== i), seg = Array.from({ length: f.closed ? n : n - 1 }, (_, k) => f.bulges[k] || 0);
    if (f.closed && i === 0) { seg.shift(); seg[seg.length - 1] = 0; }
    else if (i === 0) seg.shift();
    else if (!f.closed && i === n - 1) seg.pop();
    else seg.splice(i - 1, 2, 0);
    run(f, { pts, bulges: seg, remove: i });
    A.host.status(t('fence.grip.gone'));
  }
  // a right-click (or a long press) on a corner: a menu with "Delete corner", for a screen with no Delete key too
  window.addEventListener('contextmenu', (e) => {
    const pv = A?.pv?.(), cv = pv?.canvas || window.bimcraftPlan?.view?.canvas, menu = window.ccWindows?.menu;
    if (!cv || e.target !== cv || typeof menu !== 'function') return;
    const f = cur();
    if (!f) return;
    const box = cv.getBoundingClientRect(), view = window.bimcraftPlan.view;
    const g = gripsOf(f).filter((x) => x.kind === 'pt').find((x) => { const s = view.toScreen(x.p); return Math.hypot(box.left + s.x - e.clientX, box.top + s.y - e.clientY) <= 12; });
    if (!g) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const r = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0, x: e.clientX, y: e.clientY };
    menu({ ownerDocument: document, getBoundingClientRect: () => r, setAttribute() {}, focus() {}, contains: () => false }, t('fence.grip.label'), [[t('fence.grip.delete'), 'bi-x-lg', () => { const now = cur(); if (now && g.i < now.pts.length) removeCorner(now, g.i); }]]);
  }, true);

  A = modelUi.extend({
    gripAt(p, e) { const f = cur(); return !!(f && hit(f, p, e)); },
    down(p, e) {
      G.swallow = false;
      const f = cur();
      if (!f) return false;
      const g = hit(f, p, e);
      if (!g) return false;
      G.drag = { kind: g.kind, i: g.i, fence: f, from: p, at: null };
      A.host.status(t(g.kind === 'mid' ? 'fence.grip.mid' : g.kind === 'add' ? 'fence.grip.add' : 'fence.grip.end'));
      return true;
    },
    drag(p, e) { const d = G.drag; if (d) d.at = solve(d, p, e); },
    up(p, e, { moved, cancel: cc }) {
      const d = G.drag, f = cur();
      G.drag = null;
      if (!d) return;
      if (cc || !f) { A.drawOverlay(); return; }
      G.swallow = moved <= 4;
      if (moved <= 4) { G.corner = d.kind === 'pt' ? d.i : null; A.drawOverlay(); return; }   // a click on a corner picks it for Delete
      const r = d.at || solve(d, p, e);
      if (r.err) { A.host.status(t(r.err), true); A.drawOverlay(); return; }
      G.corner = null;
      run(f, { pts: r.pts, bulges: r.bulges, ...(d.kind === 'add' ? { insert: d.i + 1 } : {}) });
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    toolChanged() { G.drag = null; G.corner = null; },
    overlay(o) {
      const f = cur();
      if (!f) return;
      const d = G.drag;
      if (!d) { o.grips = [...(o.grips || []), ...gripsOf(f).map((g) => ({ p: g.p, kind: g.kind === 'pt' ? 'end' : g.kind === 'mid' ? 'mid' : 'mid' }))]; return; }
      const r = d.at;
      if (!r) return;
      const pcs = pathPieces(r.pts, r.bulges, f.smooth, f.closed) || [];
      for (const pc of pcs) for (let i = 0; i + 1 < pc.poly.length; i++) o.lines.push([pc.poly[i][0], pc.poly[i][1], pc.poly[i + 1][0], pc.poly[i + 1][1]]);
      const total = pcs.reduce((s, pc) => s + pc.len, 0);
      o.hud = { p: d.kind === 'pt' ? r.pts[d.i] : d.kind === 'add' ? r.pts[d.i + 1] : pcs[d.i]?.mid || r.pts[0], text: r.err ? t(r.err) : t('fence.len', { len: fmtLen(total, A.units()) }) };
      if (r.snap) o.snap = { p: r.snap.p, kind: r.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftFenceGrips = { state: G, gripsOf: () => { const f = cur(); return f ? gripsOf(f) : []; } };   // for tests
  return { state: G };
}

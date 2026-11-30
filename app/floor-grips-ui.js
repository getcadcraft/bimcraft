/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-grips-ui.js — corner and edge grips on a selected floor by outline, in the plan (0.12.1 DOME.13, lane floorgrips).
 * Mounted by model-floors-ui.js (`mountFloorGrips(modelUi, R)`), through the same extension hooks the wall grips' neighbours use
 * (`down`, `drag`, `up`, `overlay`, `selectClick`); the maths and the op are in model-floor-edit.js.
 *
 *   square grip at each corner   drag: the two edges meeting there follow. Shift keeps right angles to the corner it is measured from
 *                                (the previous corner; Alt measures from the next), snaps as the Wall tool does. Type a length and
 *                                press Enter for the edge being stretched. Esc cancels. Drag onto a neighbouring corner, or select
 *                                the corner (a click) and press Delete, to remove it (never below three).
 *   round grip mid-edge          drag: the whole edge moves parallel to itself, the edges beside it stretch. Ctrl, Cmd or Alt held
 *                                on the press: add a corner at that point and drag that instead.
 * A drag that would cross the outline, leave an opening outside, or shrink the floor below 0.1 m² shows why and, let go, is refused
 * with the status line (nothing changes). One drag = one undo step (A.commit → reshapeDrawnFloor).
 */
import { moveCorner, moveEdge, addCorner, removeCorner, edgeNormal, outlineProblem } from './model-floor-edit.js';
import { FLOOR_USES } from './model-floors.js';
import { reshapeDrawnFloor } from './model-floor-edit.js';
import { fmtLen, fmtArea, parseLen } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };

export function mountFloorGrips(modelUi, R) {
  let A = null;
  const G = { drag: null, sel: null, selGuid: null, swallow: false };
  const t = (...a) => A.t(...a);
  const useName = (u) => (FLOOR_USES[u] || FLOOR_USES.floor)[0];

  /** The picked floor by outline of the level shown, when exactly one thing is picked and the Select tool is on. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv() || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb();
    return R.floors.find((f) => f.storey === A.S.level && k + f.id === keys[0]) || null;
  }
  const tol = (px) => A.pv().pxToMm(px);
  /** The grips: corners (always) and edge middles (only where the edge is long enough on screen to tell them apart). */
  function gripsOf(f) {
    const n = f.points.length, out = f.points.map((p, i) => ({ p, kind: 'corner', i }));
    for (let i = 0; i < n; i++) {
      const a = f.points[i], b = f.points[(i + 1) % n];
      if (D(a, b) >= tol(38)) out.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], kind: 'edge', i });
    }
    return out;
  }

  /** Where the dragged grip puts the outline for the pointer p: { pts, snap, err, remove, lens }. */
  function solve(d, p, e) {
    const pts0 = d.base, n = pts0.length;
    if (d.kind === 'edge') {
      const nm = edgeNormal(pts0, d.i);
      let s;
      if (d.typed) {
        const mm = parseLen(d.typed, A.units());
        if (!Number.isFinite(mm)) return { pts: pts0, err: 'model.err.length' };
        s = Math.sign(d.at?.s || 1) * mm;
      } else {
        const sn = A.snapFrom(p, e, null), q = sn.kind && sn.kind !== 'free' ? sn.p : p;
        s = (q[0] - d.from[0]) * nm[0] + (q[1] - d.from[1]) * nm[1];
        if (!(sn.kind && sn.kind !== 'free')) s = Math.round(s / A.round()) * A.round();
        d.snapp = sn.kind && sn.kind !== 'free' ? sn : null;
      }
      const pts = moveEdge(pts0, d.i, [nm[0] * s, nm[1] * s]);
      return { pts, s, snap: d.snapp || null, err: outlineProblem(pts, d.orig, d.holes) };
    }
    // a corner
    const prev = pts0[(d.i + n - 1) % n], next = pts0[(d.i + 1) % n], from = e?.altKey ? next : prev;
    if (!d.typed) {
      const px = tol(9);
      if (D(p, prev) <= px || D(p, next) <= px) {   // dragged onto a neighbour: it goes
        const pts = removeCorner(pts0, d.i);
        return { pts: pts || pts0, remove: true, err: pts ? outlineProblem(pts, d.orig, d.holes) : 'model.err.fl.corners' };
      }
    }
    let q, sn = null;
    if (d.typed) {
      const mm = parseLen(d.typed, A.units());
      if (!Number.isFinite(mm)) return { pts: pts0, err: 'model.err.length' };
      const ref = d.at?.q || pts0[d.i], v = [ref[0] - from[0], ref[1] - from[1]], L = Math.hypot(v[0], v[1]);
      if (!L) return { pts: pts0, err: 'model.grip.nodir' };
      q = [from[0] + v[0] / L * mm, from[1] + v[1] / L * mm];
    } else { sn = A.snapFrom(p, e, from); q = sn.p; }
    const pts = moveCorner(pts0, d.i, q);
    return { pts, q, snap: sn && sn.kind !== 'free' ? sn : null, err: outlineProblem(pts, d.orig, d.holes), from };
  }

  function say(key) { A.host.status(t(key), true); }
  function commitPoints(f, pts, verb, selectIdx) {
    G.selGuid = f.guid; G.sel = selectIdx;
    A.commit(reshapeDrawnFloor(f.guid, pts), { label: t(useName(f.use)), verb, select: [A.kb() + f.id] });
  }
  function cancel() { if (!G.drag) return; G.drag = null; A.S.drag = null; A.drawOverlay(); }
  function finish(f, r, moved) {
    if (r.err) { say(r.err); A.drawOverlay(); return; }
    if (r.remove) { commitPoints(f, r.pts, t('model.verb.deleted'), null); return; }
    commitPoints(f, r.pts, t(G.drag?.insert ? 'model.verb.added' : 'model.verb.moved'), G.drag?.kind === 'corner' ? G.drag.i : null);
  }

  function removeSelected() {
    const f = cur();
    if (!f || G.sel === null || G.selGuid !== f.guid) return false;
    const pts = removeCorner(f.points, G.sel);
    if (!pts) { say('model.err.fl.corners'); return true; }
    const pr = outlineProblem(pts, f.points, f.openings);
    if (pr) { say(pr); return true; }
    commitPoints(f, pts, t('model.verb.deleted'), null);
    return true;
  }

  // keys: a window-capture listener so it works in every layout and while a grip is held
  window.addEventListener('keydown', (e) => {
    if (!A || !A.S.on || e.isComposing) return;
    const tgt = e.target;
    if (tgt?.closest?.('input, textarea, select, [contenteditable="true"], dialog, [data-help-panel], [data-app-settings]') || document.querySelector('dialog[open]')) return;   // i18n-ignore: CSS selectors
    const k = e.key;
    if (G.drag) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const d = G.drag;
      if (k === 'Escape') cancel();
      else if (k === 'Enter') {
        if (!d.typed) return;
        const f = cur(), r = f ? solve(d, d.last?.p || d.from, d.last?.e) : null;
        const dd = G.drag; G.drag = null; A.S.drag = null;
        if (f && r) { G.drag = dd; finish(f, r, true); G.drag = null; }
        A.drawOverlay();
      } else if (k === 'Backspace') { d.typed = d.typed.slice(0, -1); A.drawOverlay(); }
      else if (k.length === 1) { d.typed += k; A.drawOverlay(); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    if ((k === 'Delete' || k === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey && removeSelected()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  A = modelUi.extend({
    /** 2026-11-29 (DOME.36): is a grip of the picked floor under this press? plan-group-ui.js asks, so a press on a grip is the grip's, not the add-on group's drag of the whole group. */
    gripAt(p, e) {
      const f = cur();
      if (!f) return false;
      const hitPx = e && e.pointerType === 'touch' ? 24 : 9;
      return gripsOf(f).some((x) => D(p, x.p) <= tol(hitPx));
    },
    down(p, e) {
      G.swallow = false;
      const f = cur();
      if (!f) return false;
      const hitPx = e && e.pointerType === 'touch' ? 24 : 9;   // 2026-11-29 (DOME.36): a fingertip is about 40 px wide: a touch press takes a grip within 24 px (a mouse still 9)
      const g = gripsOf(f).filter((x) => D(p, x.p) <= tol(hitPx)).sort((a, b) => (a.kind === 'corner' ? 0 : 1) - (b.kind === 'corner' ? 0 : 1) || D(p, a.p) - D(p, b.p))[0];
      if (!g) return false;
      const holes = f.openings, orig = f.points;
      if (g.kind === 'corner') { G.drag = { kind: 'corner', i: g.i, base: f.points, from: p, typed: '', orig, holes, f }; A.host.status(t('model.fl.grip.corner')); }
      else if (e.ctrlKey || e.metaKey || e.altKey) {
        const base = addCorner(f.points, g.i, g.p);
        G.drag = { kind: 'corner', i: g.i + 1, base, from: p, typed: '', orig, holes, f, insert: true };
        A.host.status(t('model.fl.grip.insert'));
      } else { G.drag = { kind: 'edge', i: g.i, base: f.points, from: g.p, typed: '', orig, holes, f }; A.host.status(t('model.fl.grip.edge')); }
      G.drag.last = { p, e: null };
      G.drag.at = { pts: G.drag.base };
      return true;
    },
    drag(p, e) {
      const d = G.drag;
      if (!d) return;
      d.last = { p, e: { shiftKey: !!e?.shiftKey, altKey: !!e?.altKey } };
      d.at = solve(d, p, e);
    },
    up(p, e, { moved, cancel: cc }) {
      const d = G.drag;
      if (!d) return;
      const f = cur();
      if (cc || !f) { G.drag = null; A.drawOverlay(); return; }
      G.swallow = moved <= 4 && !d.typed;
      if (moved <= 4 && !d.typed) {
        if (d.insert) { G.drag = d; finish(f, { pts: d.base, err: outlineProblem(d.base, d.orig, d.holes) }, false); G.drag = null; return; }   // a Ctrl click adds the corner where it is
        G.drag = null;
        if (d.kind === 'corner') { G.sel = d.i; G.selGuid = f.guid; A.host.status(t('model.fl.grip.sel')); }
        A.drawOverlay(); return;
      }
      const r = d.typed ? solve(d, d.last.p, d.last.e) : (d.at?.pts && d.at.err !== undefined ? d.at : solve(d, p, e));
      finish(f, r, true);
      G.drag = null;
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    picked() { const f = cur(); if (!f || G.selGuid !== f.guid) { G.sel = null; G.selGuid = f ? f.guid : null; } },
    toolChanged() { G.drag = null; G.sel = null; },
    overlay(o) {
      const f = cur();
      if (!f) return;
      const d = G.drag;
      if (!d) {
        o.grips = [...(o.grips || []), ...gripsOf(f).map((g) => ({ p: g.p, kind: g.kind === 'edge' ? 'mid' : (G.sel === g.i && G.selGuid === f.guid ? 'sel' : 'end') }))];
        return;
      }
      const r = d.at;
      if (!r || !r.pts) return;
      const pts = r.pts, n = pts.length, U = A.units();
      if (!r.err) o.walls.push(pts);
      else for (let i = 0; i < n; i++) o.dashed.push([pts[i][0], pts[i][1], pts[(i + 1) % n][0], pts[(i + 1) % n][1]]);
      const off = -tol(18);
      let hud = '';
      if (d.kind === 'corner' && !r.remove) {
        const i = d.i, a = pts[(i + n - 1) % n], c = pts[i], b = pts[(i + 1) % n];
        o.dims.push({ a, b: c, off, text: fmtLen(D(a, c), U) }, { a: c, b, off, text: fmtLen(D(c, b), U) });
        hud = fmtLen(D(a, c), U) + '  ' + fmtLen(D(c, b), U);
      } else if (d.kind === 'edge') {
        const i = d.i, c = pts[i], b = pts[(i + 1) % n];
        o.dims.push({ a: c, b, off, text: fmtLen(D(c, b), U) });
        hud = fmtLen(Math.abs(r.s || 0), U);
      } else if (r.remove) hud = t('model.fl.grip.removehud');
      if (d.typed) hud = d.typed;
      else if (!r.err) hud += '\n' + fmtArea(area(pts), U);
      if (r.err) hud = t(r.err);
      const at = d.kind === 'edge' ? [(pts[d.i][0] + pts[(d.i + 1) % n][0]) / 2, (pts[d.i][1] + pts[(d.i + 1) % n][1]) / 2] : pts[Math.min(d.i, n - 1)];
      o.hud = { p: at, text: hud };
      if (r.snap && r.snap.kind !== 'free') o.snap = { p: r.snap.p, kind: r.snap.kind };
    },
  });
  if (typeof window !== 'undefined') window.bimcraftFloorGrips = { state: G, gripsOf: () => { const f = cur(); return f ? gripsOf(f) : []; } };   // for tests
  return { state: G };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-grips.js — corner and edge grips on a picked element that is drawn by an outline, in the plan: one mount for every kind.
 * Each kind registers a small adapter (`outlineGrips(modelUi).add(adapter)`):
 *   find(A, key) → the element picked here ({ id, guid, points, … }) or null      (says on which plan and level its kind is picked)
 *   problem(next, el) → lang key | null        why a reshaped outline is refused
 *   remove(points, i) → points | null          a corner taken away (never below three)
 *   few                                        the lang key said when only three corners are left
 *   op(el, points) → op                        writes the outline, one undo step
 *   label(t, el) → string                      for the undo list
 *   after(A, el, points) → () => void | null   worked out before the change; what it returns runs after it (a status line)
 *
 *   square grip at each corner   drag: the two edges meeting there follow. Shift keeps right angles to the corner it is measured from
 *                                (the previous corner; Alt measures from the next), snaps as the Wall tool does. Type a length and
 *                                press Enter for the edge being stretched. Esc cancels. Drag onto a neighbouring corner, or select
 *                                the corner (a click) and press Delete, to remove it (never below three).
 *   round grip mid-edge          drag: the whole edge moves parallel to itself, the edges beside it stretch. Ctrl, Cmd or Alt held
 *                                on the press: add a corner at that point and drag that instead.
 * A drag that would be refused shows why and, let go, is refused with the status line (nothing changes). One drag = one undo step.
 */
import { moveCorner, moveEdge, addCorner, edgeNormal } from './model-floor-edit.js';
import { fmtLen, fmtArea, parseLen, lenWhy } from './model-units.js';

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };

const MOUNTS = new WeakMap();
/** The one mount of a plan (made on the first call). → { add(adapter), gripsOf(), current() } */
export function outlineGrips(modelUi) {
  let m = MOUNTS.get(modelUi);
  if (!m) MOUNTS.set(modelUi, (m = mount(modelUi)));
  return m;
}
function mount(modelUi) {
  const adapters = [];
  let A = null;
  const G = { drag: null, sel: null, selGuid: null, swallow: false };
  const t = (...a) => A.t(...a);
  /** The picked element with an outline, when exactly one thing is picked and the Select tool is on; its adapter is `f.ad`. */
  function cur() {
    if (!A || A.S.tool !== 'select' || !A.pv()) return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    for (const ad of adapters) {
      const el = ad.find(A, keys[0]);
      if (el) return { ...el, ad, key: keys[0] };
    }
    return null;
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
      return { pts, s, snap: d.snapp || null, err: d.problem(pts) };
    }
    // a corner
    const prev = pts0[(d.i + n - 1) % n], next = pts0[(d.i + 1) % n], from = e?.altKey ? next : prev;
    if (!d.typed) {
      const px = tol(9);
      if (D(p, prev) <= px || D(p, next) <= px) {   // dragged onto a neighbour: it goes
        const pts = d.f.ad.remove(pts0, d.i);
        return { pts: pts || pts0, remove: true, err: pts ? d.problem(pts) : d.f.ad.few };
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
    return { pts, q, snap: sn && sn.kind !== 'free' ? sn : null, err: d.problem(pts), from };
  }

  function say(key) { A.host.status(key === 'model.err.length' ? lenWhy(t) : t(key), true); }
  function commitPoints(f, pts, verb, selectIdx) {
    G.selGuid = f.guid; G.sel = selectIdx;
    const then = f.ad.after?.(A, f, pts);
    const run = f.ad.op(f, pts);
    let made = false;   // a refusal (a pinned element) is said by commit: the adapter's own line must not cover it
    A.commit((ed) => { const r = run(ed); made = true; return r; }, { label: f.ad.label(t, f), verb, select: [f.key] });
    if (made) then?.();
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
    const pts = f.ad.remove(f.points, G.sel);
    if (!pts) { say(f.ad.few); return true; }
    const pr = f.ad.problem(pts, f);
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
      const problem = (pts) => f.ad.problem(pts, f);
      if (g.kind === 'corner') { G.drag = { kind: 'corner', i: g.i, base: f.points, from: p, typed: '', problem, f }; A.host.status(t('model.fl.grip.corner')); }
      else if (e.ctrlKey || e.metaKey || e.altKey) {
        const base = addCorner(f.points, g.i, g.p);
        G.drag = { kind: 'corner', i: g.i + 1, base, from: p, typed: '', problem, f, insert: true };
        A.host.status(t('model.fl.grip.insert'));
      } else { G.drag = { kind: 'edge', i: g.i, base: f.points, from: g.p, typed: '', problem, f }; A.host.status(t('model.fl.grip.edge')); }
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
        if (d.insert) { G.drag = d; finish(f, { pts: d.base, err: d.problem(d.base) }, false); G.drag = null; return; }   // a Ctrl click adds the corner where it is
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
  const api = { state: G, add(ad) { adapters.push(ad); }, gripsOf: () => { const f = cur(); return f ? gripsOf(f) : []; }, current: cur };
  if (typeof window !== 'undefined') window.bimcraftFloorGrips = api;   // for tests: the grips of whatever outline is picked
  return api;
}

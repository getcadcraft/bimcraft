/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-trim-ui.js — the Modify tools on the plan (0.6 DF.17, session `bim-draw`), through model-ui.js `extend()`:
 *   Trim / extend  [data-mtool="trim"]    click the wall to trim or extend to (the edge), then each wall to change: one undo step
 *                                         each; the edge stays chosen until Esc or another tool
 *   Corner         [data-mtool="corner"]  click two walls: both run to where their centre lines meet (one undo step)
 * A wall that crosses the edge keeps the part clicked. The preview shows the wall where it would go, joined to the others;
 * a refusal (parallel, the edge not reached, a door in the way, too short) is said on the plan before anything changes.
 * MW.271: the edge and what is changed may be any line element (line-elements.js: beams, runs, railings, curtain systems, separators,
 * reference planes, grid lines); drawing and model lines serve as edges. Walls alone still go through reshapeWalls.
 * MW.717: a drafting spline is trimmed where it lies (drafting-cut.js trimPlan): the part clicked, up to the edge, is cut away.
 * In a drafting view only its own drafting is offered.
 * The maths and the op are model-trim.js. Test hook: window.bimcraftTrim = { state, wallAt }.
 */
import { trimPlan, cornerPlan, reshapeWalls, cutsOpening } from './model-trim.js';
import { wallOutlines } from './model-walls.js';
import { fmtLen } from './model-units.js';
import { readLineElements, hitLine, setLines } from './line-elements.js';   // MW.271
import { ModelWriter } from './model-write.js';
import { shapeOf, trimPlan as splineTrim } from './drafting-cut.js';   // MW.717
import { cutDrafting } from './drafting.js';
import { sampleCurve } from './drafting-spline.js';
import { isDraftingId } from './drafting-views.js';

// 0.6: the model bar's tool group grew (Modify, Scan): it wraps rather than running past a narrow window's edge
const CSS = 'html:not(.cc-compact) .bc-mb-tools { flex-wrap: wrap; max-width: 100%; }';   // compact phones keep their one sideways line (app-phone.js)

export function mountTrim(modelUi) {
  if (typeof document !== 'undefined' && !document.getElementById('bc-mb-wrap-css')) { const st = document.createElement('style'); st.id = 'bc-mb-wrap-css'; st.textContent = CSS; document.head.append(st); }
  const R = { edge: null, first: null, hover: null, plan: null };   // edge: guid (trim); first: { guid, click } (corner)
  let A = null;
  const tools = ['trim', 'corner'];
  const t = (...a) => A.t(...a);
  const mine = () => tools.includes(A.S.tool);
  /** MW.271: the level's line elements, read once per change of the model. */
  const elems = () => {
    if (!R.elems || R.level !== A.S.level) {
      const ed = A.ed();
      R.level = A.S.level;
      R.elems = ed ? readLineElements(new ModelWriter(ed.W, ed.api, ed.mid), A.S.level) : [];
    }
    if (!isDraftingId(A.S.callout)) return R.elems;
    // MW.717: a drafting view shows no model: only its own drafting lines
    const here = new Set((A.ask('draftingHere') || []).map((d) => d.id));
    return R.elems.filter((e) => (e.kind === 'drawn' || e.kind === 'draftline') && here.has(e.id));
  };
  const elOf = (guid) => elems().find((e) => e.guid === guid) || null;
  /** The element under p; `edge` = also the lines that can only be trimmed to. */
  const elAt = (p, edge = false) => hitLine(edge ? elems() : elems().filter((e) => !e.edgeOnly || (e.trimOnly && A.S.tool === 'trim')), p, A.pv().pxToMm(8))?.el || null;   // MW.660: Trim also cuts a drafting polyline
  /** MW.1183: why a click took nothing to change: a curved ramp says so. */
  const noneKey = (p) => (elAt(p, true)?.curvedRamp ? 'line.err.ramp.curved' : 'line.err.none');
  /** MW.717: the drafting spline under p, when it is nearer than any line element there: { d, off } | null. */
  function splineAt(p) {
    let best = null;
    for (const d of A.ask('draftingHere') || []) {
      if (d.kind !== 'spline' || !d.curve) continue;
      const h = hitLine([{ pts: d.closed ? [...d.pts, d.pts[0]] : d.pts, t: 0 }], p, A.pv().pxToMm(8));
      if (h && (!best || h.d < best.off)) best = { d, off: h.d };
    }
    if (!best) return null;
    const other = hitLine(elems().filter((e) => !e.edgeOnly || e.trimOnly), p, A.pv().pxToMm(8));
    return other && other.d < best.off ? null : best;
  }
  /** The drawn wall under plan point p (within its thickness and 8 px), nearest first. */
  function wallAt(p) {
    const tol = A.pv().pxToMm(8);
    let best = null;
    for (const w of A.wallsHere()) {
      const u = [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len];
      const s = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1], d = Math.abs((p[0] - w.a[0]) * -u[1] + (p[1] - w.a[1]) * u[0]);
      if (s < -tol || s > w.len + tol) continue;
      const sc = Math.max(0, d - w.t / 2);
      if (sc <= tol && (!best || sc < best.sc)) best = { sc, w };
    }
    return best?.w || null;
  }
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const hintNow = () => hint(A.S.tool === 'trim' ? (R.edge ? 'model.hint.trim2' : 'model.hint.trim') : (R.first ? 'model.hint.corner2' : 'model.hint.corner'));
  /** What a click at p would do now: { changes: [{ guid, a, b }], error } | null. */
  function planAt(p) {
    const spl = A.S.tool === 'trim' && R.edge && elOf(R.edge) ? splineAt(p) : null;   // MW.717
    if (spl) {
      const r = splineTrim(shapeOf(spl.d), elOf(R.edge), p);
      return r.error ? { error: r.error } : { spline: spl.d, pieces: r.pieces };
    }
    const w = elAt(p);
    if (!w) return null;
    const ops = A.S.data?.openings || [];
    const change = (el, r) => ({ el, guid: el.guid, a: r.a, b: r.b, pts: r.pts });
    const inWay = (el, r) => (el.kind === 'wall' ? cutsOpening(A.wallsHere().find((x) => x.guid === el.guid), r, ops) : null);
    if (A.S.tool === 'trim') {
      const edge = R.edge && elOf(R.edge);
      if (!edge) return null;
      if (w.guid === edge.guid) return { error: 'model.err.trim.same' };
      const r = trimPlan(w, edge, p);
      if (r.error) return { error: r.error };
      const cut = inWay(w, r);
      return cut ? { error: cut } : { changes: [change(w, r)] };
    }
    const first = R.first && elOf(R.first.guid);
    if (!first) return null;
    if (w.guid === first.guid) return { error: 'model.err.trim.same' };
    const r = cornerPlan(first, R.first.click, w, p);
    if (r.error) return { error: r.error };
    const cut = inWay(first, r[0]) || inWay(w, r[1]);
    return cut ? { error: cut } : { changes: [change(first, r[0]), change(w, r[1])] };
  }

  A = modelUi.extend({
    tools,
    draftingViews: true,   // MW.717: Trim works in a drafting view too
    hint: (name) => (name === 'trim' ? 'model.hint.trim' : 'model.hint.corner'),
    typed: () => false,
    move(p) { R.hover = p; R.plan = (R.edge || R.first) ? planAt(p) : null; },
    click(p) {
      if (A.S.tool === 'trim' && !R.edge) {
        const w = elAt(p, true);
        if (!w) { A.host.status(t('line.err.none'), true); return; }
        R.edge = w.guid; hintNow(); return;
      }
      if (A.S.tool === 'corner' && !R.first) {
        const w = elAt(p);
        if (!w) { A.host.status(t(noneKey(p)), true); return; }
        R.first = { guid: w.guid, click: p }; hintNow(); return;
      }
      const pl = planAt(p);
      if (!pl) { A.host.status(t(noneKey(p)), true); return; }
      if (pl.error) { A.host.status(t(pl.error), true); return; }
      if (pl.spline) {   // MW.717
        A.commit(cutDrafting(pl.spline.guid, pl.pieces), { label: t('model.tool.trim'), verb: t('model.verb.trimmed'), select: [] });
        R.plan = null; hintNow(); return;
      }
      const corner = A.S.tool === 'corner';
      const bySlope = pl.changes.filter((c) => c.el.kind === 'ramp' && c.el.mode !== 'length').map((c) => c.el.guid);   // MW.1183
      A.commit(pl.changes.every((c) => c.el.kind === 'wall') ? reshapeWalls(pl.changes) : setLines(pl.changes), { label: t(corner ? 'model.tool.corner' : 'model.tool.trim'), verb: t(corner ? 'model.verb.joined' : 'model.verb.trimmed'), select: [] });
      if (bySlope.length && elems().some((e) => bySlope.includes(e.guid) && e.mode === 'length')) A.host.status(t('line.ramp.bylength'));
      if (corner) R.first = null;   // a trim keeps its edge for the next wall
      R.plan = null;
      hintNow();
    },
    escape() {
      if (!mine() || !(R.edge || R.first)) return false;
      R.edge = null; R.first = null; R.plan = null; hintNow();
      return true;
    },
    toolChanged() { R.edge = null; R.first = null; R.plan = null; R.hover = null; const m = A.root.querySelector('[data-modify-tools]'); if (m?.open) m.open = false; },
    refresh() { R.elems = null; if (R.edge && !elOf(R.edge)) R.edge = null; if (R.first && !elOf(R.first.guid)) R.first = null; },
    overlay(o) {
      if (!mine()) return;
      const outline = (g) => A.S.outlines?.get(g);
      const chosen = R.edge || R.first?.guid;
      if (chosen && outline(chosen)) { o.dashed.push(...ring(outline(chosen))); }
      else if (chosen && elOf(chosen)) o.dashed.push(...band(elOf(chosen).pts, elOf(chosen).t));
      if (!R.hover) return;
      if (!chosen) {
        const w = elAt(R.hover, A.S.tool === 'trim');
        if (w && !outline(w.guid)) { o.dashed.push(...band(w.pts, w.t)); o.hud = { p: R.hover, text: t(A.S.tool === 'trim' ? 'model.hud.trim.edge' : 'model.hud.corner.first') }; }
        if (w && outline(w.guid)) { o.walls.push(outline(w.guid)); o.hud = { p: R.hover, text: t(A.S.tool === 'trim' ? 'model.hud.trim.edge' : 'model.hud.corner.first') }; }
        return;
      }
      const pl = R.plan;
      if (!pl) return;
      if (pl.error) { o.hud = { p: R.hover, text: t(pl.error) }; return; }
      if (pl.spline) {   // MW.717: what would be left
        for (const piece of pl.pieces) { const P = sampleCurve(piece.curve, Math.max(0.1, A.pv().pxToMm(0.5))).pts; for (let i = 1; i < P.length; i++) o.dashed.push([P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]]); }
        o.hud = { p: R.hover, text: t('model.hud.trim.spline') };
        return;
      }
      // the walls where they would go, joined to the others
      const moved = new Map(pl.changes.map((c) => [c.guid, c]));
      const walls = A.wallsHere().map((w) => ({ key: w.guid, a: moved.get(w.guid)?.a || w.a, b: moved.get(w.guid)?.b || w.b, t: w.t, ts: w.ts, te: w.te, fix: w.fix }));
      const polys = wallOutlines(walls);
      for (const c of pl.changes) if (polys.get(c.guid)) o.walls.push(polys.get(c.guid));
      for (const c of pl.changes) if (c.el.kind !== 'wall') o.dashed.push(...band(c.pts || [c.a, c.b], c.el.t));
      const c0 = pl.changes[pl.changes.length - 1];
      o.hud = { p: R.hover, text: fmtLen(Math.hypot(c0.b[0] - c0.a[0], c0.b[1] - c0.a[1]), A.units()) };
    },
  });
  /** A line element as dashed segments: both sides, or its line when it has no width. */
  function band(pts, width) {
    const out = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) continue;
      const n = [-(b[1] - a[1]) / L * (width || 0) / 2, (b[0] - a[0]) / L * (width || 0) / 2];
      if (width) out.push([a[0] + n[0], a[1] + n[1], b[0] + n[0], b[1] + n[1]], [a[0] - n[0], a[1] - n[1], b[0] - n[0], b[1] - n[1]], [a[0] + n[0], a[1] + n[1], a[0] - n[0], a[1] - n[1]], [b[0] + n[0], b[1] + n[1], b[0] - n[0], b[1] - n[1]]);
      else out.push([a[0], a[1], b[0], b[1]]);
    }
    return out;
  }
  /** A closed outline as dashed segments [x1, y1, x2, y2]. */
  function ring(poly) { return poly.map((q, i) => { const r = poly[(i + 1) % poly.length]; return [q[0], q[1], r[0], r[1]]; }); }
  if (typeof window !== 'undefined') window.bimcraftTrim = { state: R, wallAt, elements: elems };   // for tests
  return { state: R };
}

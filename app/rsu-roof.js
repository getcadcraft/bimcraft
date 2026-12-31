/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rsu-roof.js: res-ui.js's 5 bindings for this topic, moved out of mountRes() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountRsuRoof(ctx) is called once by mountRes(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountRes() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { placeRoofPlane, planeFrame, changeRoofPlane, glazingOf } from './res-roofplane.js';
import { fmtPitch, parsePitch, fmtArea } from './model-units.js';
import { el } from './ui-util.js';
import { outlineSketch } from './outline-sketch.js';
import { outlineGrips } from './outline-grips.js';
import { roofProblem, removeRoofCorner, reshapeRoofPlane } from './outline-reshape.js';
import { outlineRedraw, word, eaveKept, eaveFirst } from './outline-redraw.js';   // MW.1642

export function mountRsuRoof(ctx) {
  const { R, t, L, levelGuid, snap, again } = ctx;
  let rd = null;   // set by planeMount

  // ---- roof planes (RC.1) ----
  // the ways to give the outline, an arc edge and the check on finish: the floor tool's own (outline-sketch.js); R.plane holds its state
  const sk = outlineSketch({ api: () => ctx.A, state: R.plane, done: () => finishPlane(), cornersHint: '', rule: (pts) => rd?.problem('roofplane', pts), order: (pts, way) => (rd ? rd.order('roofplane', pts, way) : pts) });
  function planeHint() {
    const h = ctx.A.root.querySelector('[data-model-hint]');
    if (h) h.textContent = sk.hintKey() ? t(sk.hintKey()) : rd?.hintText('roofplane') || t('res.hint.roofplane');
  }
  function planeClick(p, e) {
    sk.click(p, snap(p, e, R.plane.pts).p);
    planeHint();
  }
  function finishPlane() {
    if (R.plane.way !== 'pick' && R.plane.pts.length < 3) { sk.clear(); ctx.A.host.status(t('res.err.plane'), true); return; }
    const pts = sk.take();
    planeHint();
    if (!pts) return;
    if (rd?.active('roofplane')) { rd.finish(ctx.A, pts); return; }
    ctx.A.commit(placeRoofPlane({ level: levelGuid(), points: pts, pitch: R.plane.pitch, base: R.plane.base ?? undefined }), { label: t('res.roofplane'), verb: t('model.verb.placed') });
  }
  function planeOverlay(o) {
    const pts = R.plane.pts;
    if (ctx.A.S.tool !== 'roofplane') return;
    const cur = R.plane.at;
    if (R.plane.way !== 'corners' || R.plane.arcEnd || R.plane.problems.length) { sk.overlay(o, cur?.p || null, L); return; }
    if (cur) o.snap = cur;
    if (!pts || !pts.length) { if (cur) o.hud = { p: cur.p, text: t('res.rp.hud.start') }; return; }
    const all = cur ? [...pts, cur.p] : pts.slice();
    for (const q of pts) o.points.push(q);
    for (let i = 0; i + 1 < all.length; i++) (i === 0 ? o.lines : o.dashed).push([all[i][0], all[i][1], all[i + 1][0], all[i + 1][1]]);
    if (all.length >= 3) o.dashed.push([all[all.length - 1][0], all[all.length - 1][1], all[0][0], all[0][1]]);
    if (cur) {
      const a = pts[pts.length - 1], b = cur.p;
      o.dims.push({ a, b, off: ctx.A.pv().pxToMm(16), text: L(Math.hypot(b[0] - a[0], b[1] - a[1])) });
      o.hud = { p: b, text: (pts.length === 1 ? t('res.rp.hud.eave') : fmtPitch(R.plane.pitch, ctx.A.units())) + (pts.length >= 3 && Math.hypot(b[0] - pts[0][0], b[1] - pts[0][1]) <= ctx.A.pv().pxToMm(10) ? '\n' + t('model.hud.close') : '') };
    }
  }
  function planesScene(scene) {
    const lv = ctx.A.level();
    if (!lv) return;
    const k = ctx.A.kb(), levels = ctx.A.S.data?.levels || [];
    for (const rp of R.planes) {
      // drawn on the level it sits on (the one above the level it was drawn on), like the automatic roofs
      if (rp.storey !== lv.id || rp.points.length < 3) continue;
      const drawnOn = levels.find((l) => l.guid === rp.level);
      if (!drawnOn) continue;
      const P = rp.points, eave = [P[0][0], P[0][1], P[1][0], P[1][1]];
      const dashed = P.map((p, i) => [p[0], p[1], P[(i + 1) % P.length][0], P[(i + 1) % P.length][1]]).slice(1);
      // an arrow up the slope from the eave's middle
      const f = planeFrame(P), m = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], len = Math.min(900, Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) / 3);
      const tip = [m[0] + f.n[0] * len, m[1] + f.n[1] * len], hw = len / 5;
      const thin = [eave, [m[0], m[1], tip[0], tip[1]], [tip[0], tip[1], tip[0] - f.n[0] * hw + f.u[0] * hw / 2, tip[1] - f.n[1] * hw + f.u[1] * hw / 2], [tip[0], tip[1], tip[0] - f.n[0] * hw - f.u[0] * hw / 2, tip[1] - f.n[1] * hw - f.u[1] * hw / 2]];
      scene.symbols.unshift({ key: k + rp.id, dashed, thin, poly: P, roof: true });   // first: a plane over a roof picks before it
    }
  }
  function planeProps(items, kit) {
    const len = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const rp = R.planes.find((x) => x.guid === items[0].guid);
    if (!rp) return null;
    const run = (ch) => ctx.A.commit(changeRoofPlane(rp.guid, ch), { ...kit.one(t('res.roofplane')), reselect: again(() => R.planes, rp.guid) });
    const pi = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtPitch(rp.pitch, ctx.A.units()), 'data-mp-rppitch': '' });
    pi.addEventListener('change', () => { const d = parsePitch(pi.value); if (d >= 0 && d < 80) run({ pitch: d }); else { ctx.A.host.status(t('model.err.pitch'), true); pi.value = pi.defaultValue; } });
    pi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pi.blur(); } });
    kit.field(t('model.rf.pitch'), pi);
    kit.field(t('res.rp.base'), kit.lenInput(rp.base, 'data-mp-rpbase', (mm) => run({ base: mm }), { any: true }));
    kit.field(t('model.prop.thickness'), kit.lenInput(rp.thickness, 'data-mp-rpthick', (mm) => run({ thickness: mm }), { min: 10 }));
    kit.field('', kit.button(t('model.ce.redraw'), 'data-mp-olredraw', () => redraw(rp)));
    const P = rp.points;
    let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - p[1] * q[0]; }
    kit.rows.push(el('dt', {}, t('res.rp.area')), el('dd', {}, fmtArea(Math.abs(a / 2) / Math.cos(rp.pitch * ctx.D2R), ctx.A.units())));
    // MW.367: a glazed roof: panes between bars (spacing along the eave and up the slope, bar width and depth)
    const gl = el('input', { type: 'checkbox', checked: !!rp.glazed, 'data-mp-rpglazed': '' });
    gl.addEventListener('change', () => run({ glazed: gl.checked ? {} : null }));
    kit.field(t('res.rp.glazed'), el('label', {}, gl, ' ' + t('res.rp.glazed.on')));
    if (rp.glazed) {
      kit.field(t('res.rp.bars.along'), kit.lenInput(rp.glazed.along, 'data-mp-rpbaralong', (mm) => run({ glazed: { along: mm } }), { min: 100 }));
      kit.field(t('res.rp.bars.across'), kit.lenInput(rp.glazed.across, 'data-mp-rpbaracross', (mm) => run({ glazed: { across: mm } }), { min: 100 }));
      kit.field(t('res.rp.bar.width'), kit.lenInput(rp.glazed.barW, 'data-mp-rpbarw', (mm) => run({ glazed: { barW: mm } }), { min: 5 }));
      kit.field(t('res.rp.bar.depth'), kit.lenInput(rp.glazed.barD, 'data-mp-rpbard', (mm) => run({ glazed: { barD: mm } }), { min: 5 }));
      const g = glazingOf(rp);
      if (g && !g.error) kit.rows.push(el('dt', {}, t('res.rp.panes')), el('dd', { 'data-mp-rppanes': '' }, t('res.rp.panes.v', { n: g.count, cols: g.cols, rows: g.rows, w: len(g.paneW), h: len(g.paneH) })));
    }
    return { title: t('res.roofplane') };
  }

  /** MW.1642: the plane is drawn on the level of its walls, the one below where it sits: go there, and back when done. */
  function redraw(rp) {
    const lv = (ctx.A.S.data?.levels || []).find((l) => l.guid === rp.level);
    rd.start(ctx.A, {
      tool: 'roofplane', guid: rp.guid, key: ctx.A.kb() + rp.id, points: rp.points, levelId: lv?.id, back: ctx.A.S.level, hint: 'model.redraw.hint.roof',
      rule: (pts) => roofProblem(pts, rp) || (eaveKept(pts, rp.points) ? null : 'model.redraw.eave'),
      order: (pts, way) => (way === 'rectangle' ? eaveFirst(pts, rp.points) : pts),
      op: (pts) => reshapeRoofPlane(rp.guid, pts), label: () => t('res.roofplane'),
    });
  }
  /** The options row's controls, and the grips of a picked roof plane (on the level above the one it is drawn on). */
  function planeMount(modelUi) {
    rd = outlineRedraw(modelUi);
    const row = ctx.A.root.querySelector('[data-mopts="roofplane"]');
    if (row && !row.querySelector('[data-ol-way]')) row.append(...sk.controls(() => { if (ctx.A.S.tool === 'roofplane') { finishPlane(); ctx.A.drawOverlay(); } }));
    outlineGrips(modelUi).add({
      find(A, key) { const k = A.kb(); return R.planes.find((rp) => rp.storey === A.S.level && (k + rp.id === key || rp.parts.some((x) => k + x === key))) || null; },
      problem: (next, rp) => roofProblem(next, rp),
      remove: removeRoofCorner,
      few: 'model.err.ol.corners',
      op: (rp, pts) => reshapeRoofPlane(rp.guid, pts),
      label: (tr) => tr('res.roofplane'),
    });
  }

  return { planeClick, finishPlane, planeOverlay, planesScene, planeProps, planeMount, planeSketch: sk, cancelPlaneRedraw: () => { if (!rd?.active('roofplane')) return false; sk.clear(); rd.cancel(ctx.A); return true; } };
}

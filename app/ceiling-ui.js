/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ceiling-ui.js — ceilings by outline and "Fill the rooms" (0.12 DOME.28, lane draw), through model-ui.js `extend()`:
 *   Ceiling by outline  [data-mtool="drawceiling"]  click the corners (snapping like the Wall tool), finish on the first corner, by
 *                       double-click or Enter; the height is the Ceiling tool's (above the level's floor). The Ceiling tool's Mode list
 *                       holds "By outline" too: it hands over to this tool.
 *   Fill the rooms      [data-model-cefill]  a ceiling in every room of the level that has none (model-ops.js placeCeilings, one undo step).
 * A ceiling by outline is the same ceiling as any other (IfcCovering CEILING, CadCraft_Ceiling): selectable, with height, thickness and
 * grid in Properties, plus "Draw the outline again". The engine is model-slabs.js / model-ops.js.
 */
import { placeCeiling, placeCeilings, changeDerived } from './model-ops.js';
import { outlineProblem } from './model-slabs.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { ceilingLoop } from './model-rooms.js';
import { inPoly } from './model-plan.js';
import { CEILING_PATTERNS } from './model-slabs.js';
import { outlineSketch } from './outline-sketch.js';
import { outlineGrips } from './outline-grips.js';
import { removeCorner } from './model-floor-edit.js';
import { ceilingProblem, reshapeCeiling } from './outline-reshape.js';

export function mountCeilings(modelUi) {
  const R = { hover: null, redraw: null };
  let A = null;
  // the ways to give the outline, an arc edge and the check on finish: the floor tool's own (outline-sketch.js)
  const sk = outlineSketch({ api: () => A, state: R, done: () => finish(), cornersHint: '' });
  const t = (...a) => A.t(...a);
  const L = (mm) => fmtLen(mm, A.units());
  const level = () => (A.S.data ? A.S.data.levels.find((l) => l.id === A.S.level) : undefined);   // no model yet while the app starts
  const cfg = () => A.S.slab.ceiling;
  const height = () => { if (cfg().height === null || cfg().height === undefined) { const lv = level(), up = A.levelAbove(); if (!lv) return 2400;   /* no level shown yet: nothing is stored */ cfg().height = Math.max(2000, (up ? up.elevation - lv.elevation : lv.height) - 304.8); } return cfg().height; };
  const hint = () => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(sk.hintKey() || (R.redraw ? 'model.hint.redrawceiling' : 'model.hint.drawceiling')); };
  const at = (p, e) => A.snapFrom(p, e, R.pts.length ? R.pts[R.pts.length - 1] : null).p;
  function finish() {
    const g = R.redraw, pts = sk.take();
    if (!pts) { hint(); return; }
    const pr = outlineProblem(pts);
    if (pr) { A.host.status(t(pr), true); hint(); return; }
    R.redraw = null;
    if (g) A.commit(changeDerived([g], { points: pts }), { label: t('model.ceiling'), verb: t('model.verb.changed') });
    else A.commit(placeCeiling({ storey: level().guid, mode: 'outline', points: pts, height: height(), thickness: cfg().thickness, typeKey: A.ask('newElementType', 'ceiling') || '' }), { label: t('model.ceiling'), verb: t('model.verb.drew') });
    if (g) A.setTool('select');
    hint();
  }
  /** 0.12 FX.612: the ceilings of the level shown, with their outlines, and the one under a plan point (the last drawn wins). */
  function ceilingAt(p) {
    const lv = level();
    if (!lv || !A.S.data) return null;
    const cs = (A.S.data.derived?.ceilings || []).filter((c) => c.storey === lv.id);
    if (!cs.length) return null;
    const loops = A.loopsOf(lv.id);
    let hit = null;
    for (const c of cs) {
      const lp = ceilingLoop(c, loops);
      if (lp && inPoly(p[0], p[1], lp.poly) && !(lp.holes || []).some((h) => inPoly(p[0], p[1], h))) hit = c;
    }
    return hit;
  }
  /** The Ceiling grid tool's click: lay the chosen grid on the ceiling under the click, its origin at the click (one undo step). */
  function gridClick(p) {
    const root = A.root;
    if (A.S.kind !== 'rcp') { A.host.status(t('model.cegrid.needrcp'), true); return; }
    const c = ceilingAt(p);
    if (!c) { A.host.status(t('model.cegrid.none'), true); return; }
    const key = root.querySelector('[data-cegrid-preset]')?.value || '600x600';
    const ch = { pattern: key, gridX: p[0], gridY: p[1] };
    if (key === 'custom') {
      const u = parseLen(root.querySelector('[data-cegrid-w]')?.value || '', A.units()), v = parseLen(root.querySelector('[data-cegrid-l]')?.value || '', A.units());
      if (!(u >= 50) || !(v >= 50)) { A.host.status(lenWhy(t), true); return; }
      ch.gridU = u; ch.gridV = v;
    }
    const ang = parseFloat(root.querySelector('[data-cegrid-angle]')?.value || '0');
    ch.gridAngle = Number.isFinite(ang) ? ang : 0;
    A.commit(changeDerived([c.guid], ch), { label: t('model.ceiling'), verb: t('model.verb.changed') });
    A.host.status(t('model.cegrid.set'));
  }
  /** The ceiling group shows only while the plan pane shows a ceiling plan; its buttons run the same tools as the Build row. */
  function rcpGroup() {
    const g = A.root.querySelector('[data-rcp-group]');
    if (!g) return;
    const on = !!(A.S.on && A.S.kind === 'rcp');
    if (g.hidden === on) g.hidden = !on;
    for (const b of g.querySelectorAll('[data-rcp-tool]')) {
      if (!b.dataset.rcpBound) { b.dataset.rcpBound = '1'; b.addEventListener('click', () => A.setTool(b.dataset.rcpTool)); }
      b.setAttribute('aria-pressed', A.S.tool === b.dataset.rcpTool ? 'true' : 'false');
    }
    const f = g.querySelector('[data-rcp-fill]');
    if (f && !f.dataset.rcpBound) { f.dataset.rcpBound = '1'; f.addEventListener('click', () => fillRooms()); }
    const cg = g.querySelector('[data-mtool="cegrid"]');
    if (cg) cg.setAttribute('aria-pressed', A.S.tool === 'cegrid' ? 'true' : 'false');
    if (!on && A.S.tool === 'cegrid') A.setTool('select');
  }
  function fillRooms() {
    if (!A.S.data || !level()) return;
    let r = null;
    A.commit((ed) => { r = placeCeilings({ storey: level().guid, height: height(), thickness: cfg().thickness })(ed); return r; }, { label: t('model.ceiling'), verb: t('model.verb.placed') });   // a refusal (every room has one) is shown by commit itself
    if (r) A.host.status(t('model.ce.filled', { n: r.count, k: r.skipped }));
  }
  function bind() {
    const root = A.root;
    rcpGroup();
    const h2 = root.querySelector('[data-model-ceheight2]');
    if (h2 && !h2.dataset.bound) {
      h2.dataset.bound = '1';
      h2.addEventListener('change', () => { const mm = parseLen(h2.value, A.units()); if (mm >= 500) cfg().height = mm; else A.host.status(lenWhy(t), true); h2.value = L(height()); });
    }
    if (h2 && level() && document.activeElement !== h2) h2.value = L(height());
    const fill = root.querySelector('[data-model-cefill]');
    if (fill && !fill.dataset.bound) {
      fill.dataset.bound = '1';
      fill.addEventListener('click', fillRooms);
    }
    // the Ceiling tool's Mode list: "By outline" hands over to the outline tool
    const mode = root.querySelector('[data-model-flmode="ceiling"]');
    if (mode && !mode.dataset.cebound) {
      mode.dataset.cebound = '1';
      mode.addEventListener('change', (e) => {
        if (e.target.value !== 'outline') return;
        e.stopImmediatePropagation(); e.target.value = 'room';
        R.redraw = null; A.setTool('drawceiling'); hint();
      }, true);
    }
  }
  A = modelUi.extend({
    tools: ['drawceiling', 'cegrid'],
    hint: (name) => (name === 'cegrid' ? 'model.hint.cegrid' : 'model.hint.drawceiling'),
    typed: () => false,
    move(p, e) { if (A.S.tool === 'drawceiling') R.hover = at(p, e); },
    click(p, e) {
      if (A.S.tool === 'cegrid') { gridClick(p); return; }
      if (A.S.tool !== 'drawceiling') return;
      sk.click(p, at(p, e)); hint();
    },
    dbl() { if (A.S.tool === 'drawceiling') finish(); },
    key(e) {
      if (A.S.tool !== 'drawceiling') return false;
      if (e.key === 'Enter' && R.items.length) { finish(); return true; }
      if (e.key === 'Backspace' && sk.backspace()) { hint(); return true; }
      return false;
    },
    escape() { if (A.S.tool === 'drawceiling' && sk.dropArc()) { hint(); return true; } if (A.S.tool === 'drawceiling' && (R.items.length || R.redraw)) { sk.clear(); if (R.redraw) { R.redraw = null; A.setTool('select'); } hint(); return true; } return false; },
    toolChanged(name) { sk.clear(); R.arcOn = false; R.hover = null; if (name !== 'drawceiling') R.redraw = null; bind(); },
    refresh() { bind(); },
    /** On the ceiling plan a ceiling by outline is picked by a click inside it (the smallest first); walls and what is cut come before it. */
    scene(sc) {
      if (sc.kind !== 'rcp') return;
      const k = A.kb(), size = (p) => Math.abs(p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - q[1] * n[0]; }, 0));
      for (const c of (A.S.data?.derived?.ceilings || []).filter((x) => x.mode === 'outline' && x.points && x.storey === A.S.level).sort((x, y) => size(x.points) - size(y.points))) {
        sc.symbols.push({ key: k + c.id, lines: [], thin: c.points.map((q, i) => { const n = c.points[(i + 1) % c.points.length]; return [q[0], q[1], n[0], n[1]]; }), poly: c.points, roof: true });
      }
    },
    overlay(o) {
      if (A.S.tool === 'drawceiling') sk.overlay(o, R.hover, L);
    },
    /** A ceiling's Properties: what it covers, and for one by outline the button that draws the outline again. */
    derivedProps(d, kit) {
      if (d.kind !== 'ceiling') return;
      kit.rows.push(kit.el('dt', {}, t('model.ce.mode')), kit.el('dd', { 'data-mp-cemode': '' }, t('model.ce.mode.' + (d.mode === 'outline' ? 'outline' : d.mode === 'building' ? 'building' : 'room'))));
      if (d.mode === 'outline') kit.field('', kit.button(t('model.ce.redraw'), 'data-mp-ceredraw', () => { R.redraw = d.guid; sk.clear(); A.setTool('drawceiling'); R.redraw = d.guid; hint(); }));
    },
  });
  bind();
  // the three ways, Arc and Finish, at the end of the tool's own options row
  const row = A.root.querySelector('[data-mopts="drawceiling"]');
  if (row && !row.querySelector('[data-ol-way]')) row.append(...sk.controls(() => { if (A.S.tool === 'drawceiling') finish(); }));
  // grips on a picked ceiling by outline, on the plan and on the ceiling plan; one made from a room or the building follows it and has none
  outlineGrips(modelUi).add({
    find(api, key) { const k = api.kb(); return (api.S.data?.derived?.ceilings || []).find((c) => c.mode === 'outline' && c.points && c.storey === api.S.level && k + c.id === key) || null; },
    problem: (next, c) => ceilingProblem(next, c.points),
    remove: removeCorner,
    few: 'model.err.ol.corners',
    op: (c, pts) => reshapeCeiling(c.guid, pts),
    label: (tr) => tr('model.ceiling'),
  });
  if (typeof window !== 'undefined') window.bimcraftCeilings = { state: R };   // for tests
  return A;
}

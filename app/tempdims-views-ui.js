/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tempdims-views-ui.js — MW.276: click-and-type dimensions in elevations, sections and the 3D view, through model-ui.js `extend()`.
 * The figures are tempdims-elev.js, the field they are typed in is the plan's (tempdims-ui.js openAt): one Enter, one undo step.
 *
 * Elevation or section (elev-edit-ui.js), tool Select: pick a wall, a wall seen end-on, a door, window, wall opening, floor or level
 * line and its figures stand on the view [data-tdim-layer=elev] › [data-tdim=<id>]. They lie over the drawing, so a press on a figure
 * never starts a drag, and a drag of the picked thing hides them until it ends.
 * 3D: exactly one wall, door or window picked, with the view at rest: the same figures on the wall's face towards you
 * [data-tdim-layer=d3].
 * Test hook: window.bimcraftTempDimViews = { list(where) → [{ id, text, value, fixed, x, y }], sync() }.
 */
import { elevFigures, wallInFrame } from './tempdims-elev.js';
import { tempDimsShown, onTempDimsSwitch } from './tempdims-ui.js';
import { fmtLen } from './model-units.js';
import { addAlt, altOf } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { snapshotModel } from './model-ops.js';
import { readKinds } from './elev-edit.js';   // MW.515
import { placedFigures, PLACED_KINDS } from './elev-place.js';   // MW.1720
import { buildFigures, BUILD_KINDS } from './elev-build.js';   // MW.1811
import { ModelWriter } from './model-write.js';
import { ceilingLoop } from './model-rooms.js';
import { toViewer, fromViewer } from './ifc-place.js';
import { inv4, apply4 } from './ifc-util.js';

const NS = 'http://www.w3.org/2000/svg';
const LANE = 20, TICK = 4, ROW = 19, MOVED = 5;
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
const CSS = `.bc-tdim-layer { position: absolute; z-index: 3; pointer-events: none; overflow: hidden; user-select: none; }
.bc-tdim-layer line { stroke: #1d4ed8; stroke-width: 1; }
.bc-tdim-layer g[data-tdim] { pointer-events: auto; cursor: text; }
.bc-tdim-layer g[data-tdim] rect { fill: #fff; stroke: #1d4ed8; stroke-width: 1; }
.bc-tdim-layer g[data-tdim] text { fill: #111; font: 600 12px system-ui, sans-serif; }
.bc-tdim-layer g[data-tdim]:hover rect, .bc-tdim-layer g[data-tdim]:focus rect { stroke-width: 2; fill: #eff4ff; }
.bc-tdim-layer g[data-tdim]:focus { outline: none; }
.bc-tdim-layer g[data-tdim-fixed] { cursor: default; }
.bc-tdim-layer g[data-tdim-fixed] rect { stroke: #8a8f96; fill: #f4f4f4; }
.bc-ev-stage .ev-floorsel { fill: color-mix(in srgb, var(--action) 14%, transparent); stroke: var(--action); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }`;

/** Where each figure's line and label go on screen. screen(viewPoint) → { x, y } relative to the layer | null. */
export function placeFigures(figs, screen) {
  const out = [], taken = [];
  for (const d of figs) {
    const dx = d.b[0] - d.a[0], dy = d.b[1] - d.a[1], len = Math.hypot(dx, dy);
    const n = len > 1e-6 ? [-dy / len, dx / len] : [-1, 0], mid = [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2];
    const a = screen(d.a), b = screen(d.b), m = screen(mid), q = screen([mid[0] + n[0] * 500, mid[1] + n[1] * 500]);
    if (!a || !b || !m || !q) continue;
    const w = d.text.length * 7 + 12, ql = Math.hypot(q.x - m.x, q.y - m.y);
    // a label standing at a point (a level's name, a base offset of 0) keeps its whole width clear of it: grips sit on a wall's corners
    const away = len > 1e-6 ? Math.abs(d.off) * LANE : Math.abs(d.off) * LANE / 2 + w / 2;
    const o = ql > 1e-9 ? [(q.x - m.x) / ql * Math.sign(d.off) * away, (q.y - m.y) / ql * Math.sign(d.off) * away] : [0, 0];
    const at = { x: m.x + o[0], y: m.y + o[1] };
    for (let i = 0; i < 12 && taken.some((r) => Math.abs(r.x - at.x) < (r.w + w) / 2 && Math.abs(r.y - at.y) < ROW); i++) at.y += ROW;
    taken.push({ x: at.x, y: at.y, w });
    out.push({ d, a: { x: a.x + o[0], y: a.y + o[1] }, b: { x: b.x + o[0], y: b.y + o[1] }, at, w });
  }
  return out;
}

export function mountTempDimViews(modelUi, field) {
  if (typeof document === 'undefined' || !field) return null;
  if (!document.getElementById('bc-tdim-css')) { const st = document.createElement('style'); st.id = 'bc-tdim-css'; st.textContent = CSS; document.head.append(st); }
  let A = null, K = null;
  const EV = window.bimcraftElevEdit;
  const t = (k, v) => A.t('tdim.' + k, v);
  const L = (mm) => fmtLen(mm, A.units());
  const twoUnits = (figs, data) => addAlt(figs, altOf(null, data.dimAlt, A.units()));
  const layers = { elev: { svg: null, sig: '', placed: [] }, d3: { svg: null, sig: '', placed: [], last: '' } };
  const version = () => { const ed = A.ed(); try { const f = ed?.api?.file?.(ed.mid); return f ? f.version : ed?.changes?.length ?? 0; } catch (e) { return 0; } };
  const ctxFor = (run) => ({ fmt: L, t, run, refuse: (key) => A.host.status(A.t(key), true), from: A.S.wallFrom, grow: A.S.wallGrow, sizeName: (v) => A.sizeName(v) });

  function clear(where) {
    const Y = layers[where];
    Y.svg?.remove(); Y.svg = null; Y.sig = ''; Y.placed = [];
  }
  function render(where, parent, box, placed, done) {
    const Y = layers[where];
    Y.svg?.remove();
    const svg = S('svg', { class: 'bc-tdim-layer', 'data-tdim-layer': where, role: 'group', 'aria-label': t('switch') });
    Object.assign(svg.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
    for (const p of placed) {
      if (p.d.apply && Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) > 2) {
        svg.append(S('line', { x1: p.a.x, y1: p.a.y, x2: p.b.x, y2: p.b.y }));
        for (const q of [p.a, p.b]) svg.append(S('line', { x1: q.x - TICK, y1: q.y + TICK, x2: q.x + TICK, y2: q.y - TICK }));
      }
      const g = S('g', { 'data-tdim': p.d.id, 'data-tdim-fixed': p.d.apply ? null : '', role: 'button', tabindex: '0', 'aria-label': p.d.apply ? t('aria') + ': ' + p.d.text : p.d.text });
      g.append(S('rect', { x: p.at.x - p.w / 2, y: p.at.y - 9, width: p.w, height: 18, rx: 3 }));
      const tx = S('text', { x: p.at.x, y: p.at.y + 4, 'text-anchor': 'middle' }); tx.textContent = p.d.text; g.append(tx);
      let from = null;
      const press = () => {
        if (!p.d.apply) { A.host.status(t('fixed')); return; }
        const r = svg.getBoundingClientRect();
        field.openAt(p.d, { x: r.left + p.at.x, y: r.top + p.at.y }, done);
      };
      // a press that moves is a drag, not a click on the figure; the press never reaches the view under it
      g.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); from = [e.clientX, e.clientY]; });
      g.addEventListener('pointerup', (e) => { e.stopPropagation(); if (from && e.button === 0 && Math.hypot(e.clientX - from[0], e.clientY - from[1]) <= MOVED) setTimeout(press, 0); from = null; });
      g.addEventListener('click', (e) => e.stopPropagation());
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press(); } });
      svg.append(g);
    }
    parent.append(svg);
    Y.svg = svg; Y.placed = placed;
  }

  // ------------------------------------------------------------------------------------------------ elevation and section
  /** The floors a view can show: their top and thickness and how far along the view they reach. */
  function floorsOf(F, data) {
    const ed = A.ed(), out = [];
    if (!ed) return out;
    for (const f of data.derived?.floors || []) {
      let lp = null;
      try { lp = ceilingLoop(f, A.loopsOf(f.storey)); } catch (e) { lp = null; }
      if (!lp?.poly?.length) continue;
      if (F.kind === 'section' && !lp.poly.some((p) => (p[0] - F.o[0]) * F.dir[0] + (p[1] - F.o[1]) * F.dir[1] >= 0)) continue;   // all of it behind the viewer
      const xs = lp.poly.map((p) => p[0] * F.right[0] + p[1] * F.right[1]);
      out.push({ ...f, x0: Math.min(...xs), x1: Math.max(...xs) });
    }
    return out;
  }
  const selOf = (s) => (!s || s.many || s.pv ? null : s.opening ? { opening: s.opening } : s.wo ? { hole: s.wo } : s.wall ? { wall: s.wall } : s.cross ? { cross: s.cross } : s.floor ? { floor: s.floor } : s.column ? { column: s.column } : s.beam ? { beam: s.beam } : PLACED_KINDS.some((k) => s[k]) || BUILD_KINDS.some((k) => s[k]) ? { ...s } : s.level ? { level: s.level } : null);
  function syncElev() {
    const R = EV?.state, svg = R?.dlg?.querySelector('[data-ev-svg]'), F = R?.F;
    const sel = R ? selOf(R.sel) : null;
    const dragging = !!R?.drag && R.drag.at !== R.drag.from && Math.hypot(R.drag.at[0] - R.drag.from[0], R.drag.at[1] - R.drag.from[1]) * (svg?.getScreenCTM()?.a || 0) > MOVED;
    if (!svg || !F || !sel || !tempDimsShown('elev') || R.tool !== 'select' || svg.dataset.evAo || !/^(elevation|section):/.test(R.key || '') || !A.S.data || dragging) { clear('elev'); return; }
    const m = svg.getScreenCTM(), stage = svg.parentElement;
    if (!m || !stage) { clear('elev'); return; }
    const sr = stage.getBoundingClientRect(), r = svg.getBoundingClientRect(), box = { left: r.left - sr.left - stage.clientLeft, top: r.top - sr.top - stage.clientTop, width: r.width, height: r.height };
    const sig = [R.key, JSON.stringify(sel), version(), A.units(), A.S.wallFrom, A.S.wallGrow, m.a, m.e - r.left, m.f - r.top, r.width, r.height].join('|');
    if (sig === layers.elev.sig && layers.elev.svg?.isConnected) return;
    const data = A.S.data, model = sel.floor ? { ...data, floors: floorsOf(F, data) } : sel.column || sel.beam ? { ...data, ...readKinds(new ModelWriter(A.ed().W, A.ed().api, A.ed().mid)) } : data;   // MW.515
    const figs = BUILD_KINDS.some((k) => sel[k]) ? buildFigures(sel, F, { ...data, build: window.bimcraftElevKinds?.items() }, ctxFor((op, what) => K.commit(op, A.t('model.ev.what.' + what)))) : (PLACED_KINDS.some((k) => sel[k]) ? placedFigures : elevFigures)(sel, { ...F, levelX: R.vb[0] + R.vb[2] * 0.2 }, PLACED_KINDS.some((k) => sel[k]) ? { ...data, placed: window.bimcraftElevKinds?.items() } : model, ctxFor((op, what) => K.commit(op, t('what.' + what))));   // MW.1720
    const screen = (p) => { const q = new DOMPoint(p[0], -p[1]).matrixTransform(m); return { x: q.x - r.left, y: q.y - r.top }; };
    render('elev', stage, box, placeFigures(twoUnits(figs, data), screen), () => stage.focus({ preventScroll: true }));
    layers.elev.sig = sig;
  }

  // ------------------------------------------------------------------------------------------------ 3D
  let snap = null;
  function snapshot() {
    const ed = A.ed();
    if (!ed) return null;
    if (A.S.on && A.S.data) return A.S.data;
    if (!snap || snap.ed !== ed || snap.v !== version()) { try { snap = { ed, v: version(), data: snapshotModel(ed) }; } catch (e) { snap = null; } }
    return snap?.data || null;
  }
  /** The wall's storey plan ([x, y, height above the level's floor]) ↔ the 3D viewer (as the Shape tools' grips: wall-shape-view-ui.js). */
  function space(v, storey) {
    const ed = A.ed(), Sm = A.storeyMatrix(storey);
    if (!ed || !Sm) return null;
    const C = ed.api.GetCoordinationMatrix(ed.mid), Si = inv4(Sm);
    let MM = null;
    try { MM = v.modelMatrix?.(A.host.model()?.mi ?? 0) || null; } catch (e) { MM = null; }
    const Mi = MM ? inv4(MM) : null;
    return {
      toViewer: (q) => { const lv = toViewer(C, apply4(Sm, q[0], q[1], q[2])); return MM ? apply4(MM, lv[0], lv[1], lv[2]) : lv; },
      toPlan: (pt) => apply4(Si, ...fromViewer(C, Mi ? apply4(Mi, pt[0], pt[1], pt[2]) : pt)),
    };
  }
  function sync3d() {
    const Y = layers.d3, keys = tempDimsShown('d3') ? A.selectedKeys() : [];
    const v = keys.length === 1 ? A.host.viewer?.() : null, canvas = v?.canvas;
    const off = () => { clear('d3'); Y.last = ''; };
    if (!canvas || !A.ed() || v.walking || v.placing || (A.S.on && (A.S.layout === 'plan' || A.S.tool !== 'select'))) { off(); return; }
    const r = canvas.getBoundingClientRect();
    if (r.width < 60 || r.height < 60 || (canvas.checkVisibility && !canvas.checkVisibility({ visibilityProperty: true }))) { off(); return; }
    v.camera.updateMatrixWorld();
    const now = [keys[0], version(), A.units(), A.S.wallFrom, A.S.wallGrow, r.left, r.top, r.width, r.height, ...v.camera.matrixWorld.elements, ...v.camera.projectionMatrix.elements].join('|');
    // moving (the camera, the layout, the model or the pick changed since the last look): no figures until it holds still
    if (now !== Y.last) { Y.last = now; clear('d3'); return; }
    if (Y.sig === now) return;
    Y.sig = now;
    const data = snapshot(), kb = A.kb();
    if (!data) return;
    const op = data.openings.find((o) => kb + o.id === keys[0]);
    const wall = op ? data.walls.find((w) => w.id === op.wall) : data.walls.find((w) => kb + w.id === keys[0]);
    if (!wall || wall.bulge) return;
    const sp = space(v, wall.storey), lv = data.levels.find((l) => l.id === wall.storey), len = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
    if (!sp || !(len > 1)) return;
    const u = [(wall.b[0] - wall.a[0]) / len, (wall.b[1] - wall.a[1]) / len], n = [-u[1], u[0]];
    const eye = sp.toPlan(v.camera.position.toArray()), side = (eye[0] - wall.a[0]) * n[0] + (eye[1] - wall.a[1]) * n[1] >= 0 ? 1 : -1;
    // the wall's own plane as a view: x along the wall, y above its level, looking at the face towards the camera
    const F = { kind: 'wall3d', right: u, dir: [-side * n[0], -side * n[1]], o: wall.a, base: lv?.elevation || 0 };
    const V = wallInFrame(F, data, wall);
    const figs = elevFigures(op ? { opening: op.guid } : { wall: wall.guid }, F, data, ctxFor((o, what) => A.commit(o, { label: t('what.' + what), verb: A.t('model.verb.changed'), select: keys })));
    const face = side * (wall.t / 2 + 10);
    const screen = (p) => {
      const s = p[0] - V.xa, q = v.project(sp.toViewer([wall.a[0] + u[0] * s + n[0] * face, wall.a[1] + u[1] * s + n[1] * face, p[1]]));
      return q ? { x: q.x - r.left, y: q.y - r.top } : null;
    };
    const parent = canvas.parentElement, pr = parent.getBoundingClientRect();
    render('d3', parent, { left: r.left - pr.left - parent.clientLeft, top: r.top - pr.top - parent.clientTop, width: r.width, height: r.height }, placeFigures(twoUnits(figs, data), screen), null);
    Y.sig = now;
  }

  let picked = '';
  function sync() {
    try {
      if (!A.ed()) { clear('elev'); clear('d3'); return; }
      // a field open on a figure of something no longer picked is closed
      const now = [EV?.state?.key, JSON.stringify(EV?.state?.sel || null), A.selectedKeys().join()].join('|');
      if (now !== picked) { if (picked && field.editing()) field.close(); picked = now; }
      syncElev(); sync3d();
    } catch (e) { console.error(e); clear('elev'); clear('d3'); }
  }
  const soon = () => queueMicrotask(sync);

  A = modelUi.extend({ picked: soon });
  onTempDimsSwitch(() => { layers.elev.sig = ''; layers.d3.last = ''; sync(); });
  if (EV?.plug) {
    K = EV.plug({
      // a floor has no outline of its own to pick in a view: a press in its thickness, where no wall, opening or line is, picks it
      down: (p, e) => {
        const R = K.R;
        if (R.tool !== 'select' || e.button !== 0 || !R.F || !tempDimsShown('elev') || !A.S.data || !/^(elevation|section):/.test(R.key || '')) return false;
        if (e.target.closest?.('[data-ev-wall], [data-ev-opening], [data-ev-level], [data-ev-note], [data-ev-dim], [data-ws-vo], [data-ws-cross], [data-ws-voh], [data-ws-pv], [data-ws-ps], [data-ws-pline], [data-ws-slanth], [data-ws-target]')) return false;   // i18n-ignore: CSS selector
        const f = floorsOf(R.F, A.S.data).find((x) => {
          const top = (A.S.data.levels.find((l) => l.id === x.storey)?.elevation || 0) + (x.offset || 0) - R.F.base;
          return p[0] >= x.x0 && p[0] <= x.x1 && p[1] <= top && p[1] >= top - x.thickness;
        });
        if (!f) return false;
        R.sel = { floor: f.guid }; K.draw();
        return true;
      },
      draw: ({ g, Y }) => {
        const R = K.R;
        if (R.sel?.floor) {
          const f = floorsOf(R.F, A.S.data).find((x) => x.guid === R.sel.floor);
          if (f) { const top = (A.S.data.levels.find((l) => l.id === f.storey)?.elevation || 0) + (f.offset || 0) - R.F.base; g.append(S('rect', { class: 'ev-floorsel', 'data-ev-floor': f.guid, x: f.x0, y: Y(top), width: Math.max(1, f.x1 - f.x0), height: Math.max(1, f.thickness) })); }
        }
        layers.elev.sig = ''; soon();
      },
      remove: () => { if (!K.R.sel?.floor) return false; K.hintText(t('floordelete')); return true; },
    });
  }
  A.root.addEventListener('bc-elev-view', soon);
  // the camera, the layout and the model move without telling: look a few times a second (nothing to do while nothing is picked)
  setInterval(sync, 160);
  window.bimcraftTempDimViews = {
    sync,
    list: (where = 'elev') => { const Y = layers[where], r = Y.svg?.getBoundingClientRect(); return r ? Y.placed.map((p) => ({ id: p.d.id, text: p.d.text, value: p.d.value, fixed: !p.d.apply, x: r.left + p.at.x, y: r.top + p.at.y })) : []; },
  };
  return { sync };
}

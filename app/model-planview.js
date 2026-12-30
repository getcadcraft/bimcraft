/* SPDX-License-Identifier: Apache-2.0 */
import { activeEnds, endShape, dashFor, hasDash } from './dim-ends.js';
import { handStrokes, handSegStrokes, handArcStrokes, passLook } from './hand-lines.js';
import { layerPrimitives } from './wall-plan-graphics.js';
import { FILL_ALPHA, fillLegendLayout } from './area-schemes.js';   // MW.1024
import { dimensionFootprint } from './dimension-geometry.js';
import { pickScene, FADE_GREY } from './anno-only.js';   // MW.77
import { headItems, gridEnds, gapSegments, PATTERNS } from './anno-heads.js';   // MW.698
import { placeGridHeads } from './grid-head-jog.js';   // MW.1248
import { annoK } from './anno-scale-bim.js';
import { annoItems } from './plan-annos-items.js';   // 0.12.2 FX.717: angular dimensions, spot levels, plan text and leaders
import { paleMix } from './link-look.js';   // MW.322: a linked model's pale look
/**
 * model-planview.js — the plan view of one level (0.5 part 3, BM.2): a 2D canvas beside the 3D view, where the building
 * tools draw. Plan millimetres, x right, y up (model-plan.js builds what it shows). Colours from the page's tokens, so
 * paper and model space both work.
 *
 *   const pv = new PlanView(canvas, { move(pt, e), click(pt, e), dblclick(pt, e), leave(), contextmenu(pt, e) })
 *   pv.setScene({ walls, symbols, cut, below, rooms, dims })   (see below)   pv.setOverlay({ … })   pv.setSelection(keys)
 *   pv.markers = [{ p, kind: 'origin' | 'survey' | 'both', label }]   the project origin / survey point (0.6 DF.15; not printed)
 *   scene.grids = [{ tag, a, b, bubbles: 'both' | 'start' | 'end' | 'none', sel, key? }]   grid lines with their bubbles (0.6 DF.16); a key (FX.611) makes the line pickable and shows it picked when the selection holds it
 *   scene.cloud = { xy, n }   a point cloud's slice as dots (0.6 DF.22); snap kind 'cloud' = a diamond
 *   scene.through = [{ key, guid, from, poly, pieces }]  walls of other levels that run up through this level's cut (0.7 BIM-MLWALL): lighter, never picked
 *                       + as: 'lighter' | 'outline' (MW.321: a 'cut' one is in scene.walls with `homeLevel`, drawn and picked as a wall of this level)
 *   scene.pictures = [{ img (ImageBitmap) | paths ([{ path (Path2D, picture pixels), color, px }]: a PDF page as lines, MW.450), m (picture.js matrix), opacity, w, h, corners, selected, locked }]  pictures as backgrounds, the first thing drawn (0.8 D8.8, picture-ui.js)
 *   scene.underlay = { segs }  another level drawn light under everything, never picked (0.6 DC.117)
 *   scene.walls[].phase: 'existing' | 'demolish' | 'new' (0.8 EG.59, phases-ui.js): drawn in PHASE_PLAN's pen
 *   scene.walls[].pen / scene.symbols[].lw: a view's pen override (0.8 SU.1055, pens.js): { w, dash: solid|dash|dot, color: token }
 *   scene.trace = { segs }  a Trace Reference: another level, dashed in the action colour, never picked or printed (0.8 SU.1055)
 *   scene.crop = [x0, y0, x1, y1]  the view's crop region: outside it the plan is veiled (still editable), a dashed frame round it
 *   scene.drafting = [{ key, kind 'lines' | 'hatch', lines: [[[x, y]…]], closed, rings, solid, segs }]  drafting drawn in this view
 *                  (0.6 DC.117 (d), drafting.js draftingItem): over the building, picked first
 *   pv.fit()  pv.toPlan(clientX, clientY) → [x, y]  pv.toScreen([x, y]) → { x, y } (canvas px)  pv.pxToMm(px)
 *   pv.hit(clientX, clientY) → key | null      what a click would pick (walls, doors / windows, other cut elements)
 *   pv.render()
 *
 * Scene: walls [{ key, pieces: [polygon], poly }], symbols [{ key, lines: [[x1, y1, x2, y2]…], arcs: [{ c, r, a0, a1 }],
 * box: [x0, y0, x1, y1], thin: [[…]], color: a page token for its ink (0.6 DF.29: a system's colour) }], cut [{ key, loops: [[x, y, …]], segs }], below [{ key, segs }], rooms [{ key,
 * poly, label: [lines], at }], dims [{ a, b, off, text }]. Overlay: walls [polygon], lines [[x1, y1, x2, y2]], dashed,
 * points [[x, y]], snap { p, kind }, hud { p, text }, symbols (as in the scene).
 *
 * Pointer: wheel zooms about the pointer; middle or right drag, or Space + drag, pans; two fingers pinch and pan; a left
 * click (≤ 4 px of movement) goes to the handlers with the plan point; a left drag with no tool pans.
 */
import { PHASE_PLAN } from './phase-pens.js';   // 0.8 EG.59: the plan's phase pens
import { PadDetector } from './wheel-pad.js';   // 0.8 D7.56 (CadCraft's copy, byte-identical): a trackpad's two-finger swipe pans
import { panButton, wheelFactor, wheelAlwaysZoom } from './input-mouse.js';   // 0.5 IP.1: buttons and wheel from the input profile
import { pointInRing as inPoly } from './geom2d.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { lookFill } from './looks.js';   // MW.63: the look's colour for an element
import { turnPt, unturnPt, turnMatrix, northArrow, setActiveTurn } from './plan-turn.js';   // MW.246: a view turned on the page
import { withoutAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
const WELD_INK = '#e8590c';   // 0.14: weld lines (ifc-welds.js WELD_COLOR)
const TOKENS = ['--ink', '--ink-2', '--line', '--grid', '--grid-minor', '--sheet', '--sheet-2', '--action', '--poche', '--layer-blue', '--layer-red', '--layer-ochre',
  '--layer-green', '--layer-orange', '--layer-magenta', '--layer-violet', '--layer-cyan'];   // 0.6 DF.29: pipe and duct systems' colours


export class PlanView {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.h = handlers;
    this.ctx = canvas.getContext('2d');
    this.scene = { walls: [], symbols: [], cut: [], below: [], rooms: [], dims: [] };
    this.overlay = null; this.fitZones = null; this.fitGhost = null; this.fitRoute = null; this.pickPoint = null; this.livingDraw = null;
    this.markers = [];   // 0.6 DF.15: [{ p, kind: 'origin' | 'survey' | 'both', label }] (coords-ui.js planMarkers)
    this.selection = new Set();
    this.hover = null;
    this.cx = 0; this.cy = 0; this.scale = 0.05;   // px per mm
    this.turn = 0;   // MW.246: degrees; cx / cy are in page axes (plan-turn.js), every other point stays in plan axes
    this.dragPan = false;   // a left drag pans (no tool) — the page sets it
    this.fitted = false;
    this._pointers = new Map();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
    this.bind();
    this.resize();
    // 0.8 Track ID: hand the view to the input-device layer (assets/js/app-devices-ui.js) — 2D: pan as a drag does (cx/cy by
    // px / scale), zoom = zoomAt (note: point first, factor last), fit = fit()
    (window.ccViews ||= []).push({
      el: canvas, kind: '2d',
      pan: (dx, dy) => { if (this.frame) return; this.userMoved = true; this.cx -= dx / this.scale; this.cy += dy / this.scale; this.render(); },
      zoom: (f, x = this.w / 2, y = this.h2 / 2) => { if (f > 0) this.zoomAt(x, y, f); },
      fit: () => this.fit(),
    });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.dpr = dpr; this.w = r.width; this.h2 = r.height;
    if (this.frame) this.applyFrame(); else if (!this.fitted && r.width > 0) this.fit();
    this.render();
  }

  // ---- coordinates ----
  // MW.246: the one transform of a turned view. Plan → page (turnPt) → screen, and back: tools, snaps and picking see plan mm only.
  toScreen(p) { return this.pageToScreen(this.turn ? turnPt(p, this.turn) : p); }
  pageToScreen([x, y]) { return { x: (x - this.cx) * this.scale + this.w / 2, y: this.h2 / 2 - (y - this.cy) * this.scale }; }
  toPlan(clientX, clientY) { const r = this.canvas.getBoundingClientRect(); return this.fromCanvas(clientX - r.left, clientY - r.top); }
  pageFromCanvas(px, py) { return [(px - this.w / 2) / this.scale + this.cx, (this.h2 / 2 - py) / this.scale + this.cy]; }
  fromCanvas(px, py) { const q = this.pageFromCanvas(px, py); return this.turn ? unturnPt(q, this.turn) : q; }
  pxToMm(px) { return px / this.scale; }

  /** 0.10 BK.10: a text's size on screen in px: at a view with a scale of its own, its printed size (paper height x scale, as
   *  the model is zoomed); a view with no scale keeps the fixed screen size `own`. */
  annoPx(kind, own) { const a = this.scene?.anno; const em = a?.em?.[kind]; return em > 0 ? Math.max(2, Math.round(em * this.scale * 100) / 100) : own; }
  setScene(s) {
    this.scene = { walls: [], through: [], symbols: [], cut: [], below: [], above: [], rooms: [], dims: [], grids: [], ...s };
    this.setTurn(this.frame ? this.frame.turn : s?.turn || 0);
    this.render();
  }
  /** MW.246: turn the page; the place of the building in the middle of the screen stays there. */
  setTurn(T) {
    if (T !== this.turn) { [this.cx, this.cy] = turnPt(unturnPt([this.cx, this.cy], this.turn), T); this.turn = T; }
    setActiveTurn(T);
  }
  setOverlay(o) { this.overlay = o; this.render(); }
  setSelection(keys) { this.selection = new Set(keys || []); this.render(); }

  /** The box round what is drawn, in page axes (the plan's own when the view is not turned). */
  bounds() {
    const bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const T = this.turn;
    const add = (x, y) => { if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x; if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y; };
    const g = T ? (x, y) => { const q = turnPt([x, y], T); add(q[0], q[1]); } : add;
    for (const w of this.scene.walls) for (const q of w.poly || []) g(q[0], q[1]);
    for (const c of this.scene.cut) for (let i = 0; i < c.segs.length; i += 2) g(c.segs[i], c.segs[i + 1]);
    for (const c of this.scene.below) { for (let i = 0; i < c.segs.length; i += 2) g(c.segs[i], c.segs[i + 1]); for (const q of c.pts || []) g(q[0], q[1]); }
    for (const s of this.scene.symbols) { if (s.box) { g(s.box[0], s.box[1]); g(s.box[2], s.box[3]); } for (const q of s.poly || []) g(q[0], q[1]); }
    for (const x of this.scene.grids || []) { g(x.a[0], x.a[1]); g(x.b[0], x.b[1]); }
    for (const d of this.scene.drafting || []) for (const l of d.lines || []) for (const q of l) g(q[0], q[1]);   // 0.6 DC.117 (d)
    for (const d of this.scene.dims || []) if (d.key) for (const q of dimensionFootprint(d)) g(q[0], q[1]);
    for (const a of this.scene.annos || []) for (const sg of a.pick || []) { g(sg[0], sg[1]); g(sg[2], sg[3]); }   // FX.717
    return Number.isFinite(bb.x0) ? bb : this.scene.emptyBounds || null;   // MW.236: an empty drafting view shows a page at its scale
  }
  /** Fit the drawing (or a 12 m square round the origin when there is nothing yet). Room is left for the bars on top. */
  /** MW.1529: held in a frame: the view worked on through a placed view on a sheet. f: { turn (deg, the view's and the placement's
   *  together), page: [x, y] (the middle, in the page axes of that turn), span (mm across the canvas) } | null. No pan, zoom or
   *  fit while held: the canvas must stay laid over the drawing on the sheet. */
  setFrame(f) {
    this.frame = f || null;
    if (f) { this.setTurn(f.turn); this.resize(); } else { this.setTurn(this.scene?.turn || 0); this.render(); }
  }
  applyFrame() {
    if (!this.w) return;
    this.scale = this.w / this.frame.span; [this.cx, this.cy] = this.frame.page; this.fitted = true; this.userMoved = true;
  }
  fit(box) {   // box: in plan axes
    if (!box || !this.turn) { this.fitPage(box || this.bounds()); return; }
    const q = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].map((p) => turnPt(p, this.turn)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    this.fitPage({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
  }
  fitPage(bb) {   // bb: in page axes (a view's crop, bounds())
    if (this.frame) { this.applyFrame(); this.render(); return; }   // MW.1529
    if (!this.w) return;
    const b = bb || { x0: -2000, y0: -2000, x1: 10000, y1: 10000 };
    const top = this.padTop ?? 0, bottom = this.padBottom ?? 0, left = this.padLeft ?? 0;   // padLeft: a narrow bar over the plan's left (0.7 SU.751)
    const w = Math.max(1000, b.x1 - b.x0), h = Math.max(1000, b.y1 - b.y0);
    this.scale = Math.min((this.w - 60 - left) / w, (this.h2 - 60 - top - bottom) / h);
    if (!(this.scale > 0)) this.scale = 0.05;
    this.cx = (b.x0 + b.x1) / 2 - left / 2 / this.scale;
    this.cy = (b.y0 + b.y1) / 2 + (top - bottom) / 2 / this.scale;
    this.fitted = true; this.userMoved = false;
    this.render();
  }
  /** 0.7 SU.751: is anything of the plan outside the part showing (under the bars at the top counts as outside)? Only for a view the person has not moved. */
  outsideView(margin = 16) {
    const bb = this.bounds();
    if (!bb || !this.w) return false;
    const a = this.pageToScreen([bb.x0, bb.y0]), b = this.pageToScreen([bb.x1, bb.y1]);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const bar = this.barBoxFn ? this.barBoxFn() : this.barBox;   // the Draw bar floats over the plan's top left: content under it counts as outside
    const under = bar && x0 < bar.w && y0 < bar.h;
    return x0 < margin || y0 < margin + (this.padTop || 0) - 12 || x1 > this.w - margin || y1 > this.h2 - margin || !!under;
  }
  zoomAt(px, py, k) {
    if (this.frame) return;   // MW.1529
    this.userMoved = true;
    const before = this.pageFromCanvas(px, py);
    this.scale = Math.min(20, Math.max(0.0005, this.scale * k));
    const after = this.pageFromCanvas(px, py);
    this.cx += before[0] - after[0]; this.cy += before[1] - after[1];
    this.render();
  }

  // ---- pointer ----
  bind() {
    const c = this.canvas;
    const pad = new PadDetector();
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.frame) return;   // MW.1529
      if (!wheelAlwaysZoom() && pad.isSwipe(e)) { this.userMoved = true; this.cx += e.deltaX / this.scale; this.cy -= e.deltaY / this.scale; this.render(); return; }   // D7.56: two fingers pan, a pinch and a mouse wheel zoom
      const r = c.getBoundingClientRect();
      this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015) * (e.ctrlKey ? 1 : wheelFactor())));
    }, { passive: false });
    // FX.767: a right-click is told from a right-button drag. Linux and macOS send `contextmenu` on the press, Windows on the release:
    // while the right button is still down the answer waits for the release (pointerup below), and a drag (a pan) never asks.
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this._press && this._press.button === 2) { this._press.menuAt = e; return; }
      if (!this._panned) this.h.contextmenu?.(this.toPlan(e.clientX, e.clientY), e);
    });
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 2) { this._pinch = this.pinchState(); this._press = null; return; }
      // 0.16 MW.1126: the Fit check's walking route asked for the next click as a point: this press is that point and does nothing else
      if (e.button === 0 && this.pickPoint) { const f = this.pickPoint; this.pickPoint = null; this._press = null; f(this.toPlan(e.clientX, e.clientY)); return; }
      // a handler that returns true takes the press (dragging a door), so a left drag does not pan
      const claimed = e.button === 0 && !this.space && this.h.down?.(this.toPlan(e.clientX, e.clientY), e) === true;
      // which buttons pan: the input profile's (input-mouse.js; middle and right unless changed); Space or Drag pan: left too
      const pan = !this.frame && ((e.button !== 0 && panButton(e.button)) || (e.button === 0 && !claimed && (this.space || this.dragPan || panButton(0))));
      this._press = { x: e.clientX, y: e.clientY, button: e.button, pan, panning: false, cx: this.cx, cy: this.cy, touch: e.pointerType === 'touch', claimed };
      this._panned = false;
    });
    c.addEventListener('pointermove', (e) => {
      if (this._pointers.has(e.pointerId)) this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pinch && this._pointers.size === 2) { this.pinchMove(); return; }
      const p = this._press;
      if (p) {
        const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if ((p.pan || (p.touch && this.dragPan && !p.claimed && !this.frame)) && moved > 3) {   // 2026-11-29 (DOME.36): a touch press a grip took (claimed) drags the grip; it did not pan after 3 px and strand the drag
          p.panning = true; this._panned = true; this.userMoved = true;
          this.cx = p.cx - (e.clientX - p.x) / this.scale; this.cy = p.cy + (e.clientY - p.y) / this.scale;
          this.render();
          return;
        }
      }
      this.h.move?.(this.toPlan(e.clientX, e.clientY), e);
    });
    const up = (e) => {
      this._pointers.delete(e.pointerId);
      if (this._pinch) { if (this._pointers.size < 2) this._pinch = null; this._press = null; return; }
      const p = this._press;
      this._press = null;
      if (!p || p.panning) return;
      const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (e.type === 'pointerup' && p.button === 2 && p.menuAt) { if (moved <= 4) this.h.contextmenu?.(this.toPlan(p.menuAt.clientX, p.menuAt.clientY), p.menuAt); return; }   // FX.767
      if (p.claimed) this.h.up?.(this.toPlan(e.clientX, e.clientY), e, { moved, cancel: e.type !== 'pointerup' });
      if (e.type === 'pointerup' && p.button === 0 && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= (p.touch ? 10 : 4)) this.h.click?.(this.toPlan(e.clientX, e.clientY), e);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('dblclick', (e) => this.h.dblclick?.(this.toPlan(e.clientX, e.clientY), e));
    c.addEventListener('pointerleave', () => this.h.leave?.());
    window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.target.closest?.('input, textarea, select, button')) { this.space = true; } });   // i18n-ignore: CSS selectors
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.space = false; });
  }
  pinchState() {
    const [a, b] = [...this._pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, scale: this.scale, cx: this.cx, cy: this.cy };
  }
  pinchMove() {
    if (this.frame) return;   // MW.1529
    const [a, b] = [...this._pointers.values()], s = this._pinch;
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const r = this.canvas.getBoundingClientRect();
    // the plan point under the first middle stays under the new middle
    this.scale = s.scale; this.cx = s.cx; this.cy = s.cy;
    const P = this.pageFromCanvas(s.m.x - r.left, s.m.y - r.top);
    this.scale = Math.min(20, Math.max(0.0005, s.scale * d / s.d));
    const Q = this.pageFromCanvas(m.x - r.left, m.y - r.top);
    this.cx += P[0] - Q[0]; this.cy += P[1] - Q[1];
    this._panned = true; this.userMoved = true;
    this.render();
  }

  // ---- picking ----
  hit(clientX, clientY, tolPx = 6) {
    const [x, y] = this.toPlan(clientX, clientY), tol = tolPx / this.scale;
    const SC = pickScene(this.scene);   // MW.77: with Annotations only on, a click takes annotations only
    // 0.6 DC.117 (d): drafting first (it is drawn over the building): near a line, or inside a hatch region
    // MW.236: a masking region covers what was drawn before it: a click inside one takes it, or something drawn after it
    let from = -1;
    const DR = SC.drafting || [];
    for (let i = DR.length - 1; i >= 0; i--) if (DR[i].mask && DR[i].rings.reduce((n, r) => n + (inPoly(x, y, r) ? 1 : 0), 0) % 2) { from = i; break; }
    for (const d of from < 0 ? DR : [...DR.slice(from + 1), DR[from]]) {
      for (const l of d.lines || []) for (let i = 0; i + 1 < l.length + (d.closed ? 1 : 0); i++) { const a = l[i], b = l[(i + 1) % l.length]; if (segD(x, y, a[0], a[1], b[0], b[1]) <= tol) return d.key; }
      if (d.rings && d.rings.reduce((n, r) => n + (inPoly(x, y, r) ? 1 : 0), 0) % 2) return d.key;
    }
    for (const s of SC.symbols) {
      if (s.noPick) continue;   // MW.711: a stair drawn lighter or as an outline on another level is not picked
      if (s.roof || s.under || s.mark) continue;   // a roof's outline covers everything under it: it picks last; an elevation mark (FX.612) after the grid lines
      if (s.poly) { if (inPoly(x, y, s.poly) || near(x, y, s.poly, tol)) return s.key; continue; }
      const b = s.box;
      if (b && x >= Math.min(b[0], b[2]) - tol && x <= Math.max(b[0], b[2]) + tol && y >= Math.min(b[1], b[3]) - tol && y <= Math.max(b[1], b[3]) + tol) return s.key;
    }
    // 0.7 SU.751: dimension lines come after doors and windows (zoomed out, a wall's own dimension line lay within reach of the door in it and took the click)
    for (const d of SC.dims || []) {
      if (!d.key) continue;
      const L = Math.hypot(d.b[0]-d.a[0],d.b[1]-d.a[1]); if (L < 0.001) continue;
      const n = [-(d.b[1]-d.a[1])/L,(d.b[0]-d.a[0])/L], off = d.offPx !== undefined ? d.offPx / this.scale : d.off || 0;   // 0.10 BK.33: where the line is DRAWN (drawDim), not on the wall's face
      if (segD(x,y,d.a[0]+n[0]*off,d.a[1]+n[1]*off,d.b[0]+n[0]*off,d.b[1]+n[1]*off)<=tol) return d.key;
    }
    for (const a of SC.annos || []) if (a.key && (a.pick || []).some((sg) => segD(x, y, sg[0], sg[1], sg[2], sg[3]) <= tol)) return a.key;   // FX.717
    for (const list of [SC.below, SC.above || []]) for (const b of list) if (b.weld) for (let i = 0; i < b.segs.length; i += 4) if (segD(x, y, b.segs[i], b.segs[i + 1], b.segs[i + 2], b.segs[i + 3]) <= tol) return b.key;
    for (const w of SC.walls) if ((w.pieces || [w.poly]).some((p) => inPoly(x, y, p))) return w.key;
    for (const w of SC.walls) if (w.poly && near(x, y, w.poly, tol)) return w.key;
    for (const c of SC.cut) {
      if ((c.loops || []).some((l) => inLoop(x, y, l))) return c.key;
      for (let i = 0; i < c.segs.length; i += 4) if (segD(x, y, c.segs[i], c.segs[i + 1], c.segs[i + 2], c.segs[i + 3]) <= tol) return c.key;
    }
    // FX.611: a grid line of ours (it carries a key) is picked by its line, before the room and floor it runs over
    for (const gl of SC.grids || []) if (gl.key !== undefined && gl.key !== null && segD(x, y, gl.a[0], gl.a[1], gl.b[0], gl.b[1]) <= tol) return gl.key;
    const moved = this.gridHeadAt(x, y); if (moved && moved.key !== undefined && moved.key !== null) return moved.key;   // MW.1248: a head that was moved aside picks its line
    // m-1711: the default elevation marks stand on the building's centre lines, where grid lines run: a grid line under the cursor wins, the mark takes the rest of its box
    for (const s of SC.symbols) if (s.mark && s.poly && (inPoly(x, y, s.poly) || near(x, y, s.poly, tol))) return s.key;
    for (const s of SC.symbols) if (s.pickLines && s.lines.some((l) => segD(x, y, l[0], l[1], l[2], l[3]) <= tol)) return s.key;   // FX.889: a thin pipe on the floor is picked by its line, after walls and before the room it lies in
    for (const s of SC.symbols) if (s.under && s.poly && (inPoly(x, y, s.poly) || near(x, y, s.poly, tol))) return s.key;   // 0.12.1 DOME.20: a raised or sunk area is picked before the room and the floor under it
    for (const r of SC.rooms || []) if (r.poly && inPoly(x, y, r.poly)) return r.key;
    for (const s of SC.symbols) if (s.roof && s.poly && inPoly(x, y, s.poly)) return s.key;
    return null;
  }

  // ---- drawing ----
  colors() {
    const cs = getComputedStyle(this.canvas), o = {};
    for (const k of TOKENS) o[k] = cs.getPropertyValue(k).trim() || null;
    return o;
  }
  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
  }
  draw() {
    const g = this.ctx, C = this.colors(), dpr = this.dpr || 1;
    // MW.77: Annotations only, faded: the model pass is drawn in one light grey; annotations keep their own inks (inkA, ink2A)
    const inkA = C['--ink'] || '#111', ink2A = C['--ink-2'] || '#666', fadeM = this.scene.annoOnly === 'fade' ? FADE_GREY : null;
    const ink = fadeM || this.scene.inkColor || inkA, ink2 = fadeM || this.scene.inkColor || ink2A, line = C['--line'] || '#ccc', sheet = this.scene.paperColor || C['--sheet'] || '#fff', action = C['--action'] || '#2563eb';
    const poche = fadeM || C['--poche'] || C['--line'] || '#bbb';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = sheet; g.fillRect(0, 0, this.w, this.h2);
    this.drawGrid(g, C['--grid-minor'] || C['--grid'] || line);
    const S = (p) => this.toScreen(p);
    const lg = this.lookOf?.(), look = (k) => lookFill(lg, k);   // MW.63: null when no look is on
    const path = (poly) => { g.beginPath(); poly.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); };
    const flat = (l) => { g.beginPath(); for (let i = 0; i < l.length; i += 2) { const s = S([l[i], l[i + 1]]); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); } g.closePath(); };
    const segs = (a) => { g.beginPath(); for (let i = 0; i < a.length; i += 4) { const p = S([a[i], a[i + 1]]), q = S([a[i + 2], a[i + 3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); };
    const sel = (k) => this.selection.has(k), hov = (k) => this.hover === k;
    // MW.69: a view drawn by hand (scene.hand: { hand, strength, key, ratio }): its outlines go through handPoly at draw time, after the pens;
    // the model's lines are not moved (picking and snapping read the true ones). Waver is sized on the sheet through the ratio, so zoom does not change it.
    const HD = this.scene.hand ? { ...this.scene.hand, paper: 1 / (this.scene.hand.ratio > 0 ? this.scene.hand.ratio : this.scene.annoRatio > 0 ? this.scene.annoRatio : 50) } : null;
    this._hand = HD;
    // 0.8 D8.8: pictures placed as backgrounds (picture.js matrix: picture pixels -> plan mm), under everything else; the one being worked on gets an outline
    for (const pic of this.scene.pictures || []) {
      const m = this.turn ? turnMatrix(pic.m, this.turn) : pic.m, sc = this.scale;
      g.save();
      g.globalAlpha = pic.opacity;
      g.transform(sc * m[0], -sc * m[1], sc * m[2], -sc * m[3], sc * (m[4] - this.cx) + this.w / 2, this.h2 / 2 - sc * (m[5] - this.cy));
      if (pic.paths) {   // MW.450: a PDF page as line work: strokes in picture pixels, the pen widths in screen pixels, so it stays sharp at any zoom
        const k = Math.hypot(sc * m[0], sc * m[1]) || 1;
        g.lineCap = 'round'; g.lineJoin = 'round';
        for (const L of pic.paths) { g.strokeStyle = L.color; g.lineWidth = L.px / k; g.stroke(L.path); }
      } else g.drawImage(pic.img, 0, 0, pic.w, pic.h);
      g.restore();
      if (pic.corners && pic.selected) {
        g.save(); g.strokeStyle = action; g.lineWidth = 1.5; g.setLineDash(pic.locked ? [2, 3] : []); g.beginPath();
        pic.corners.forEach((c, i) => { const s = S(c); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); });
        g.closePath(); g.stroke(); g.restore();
      }
    }
    // MW.1024: the color fill of rooms or areas, see-through, under the walls, the tags and the pick highlight
    for (const f of this.scene.fills || []) {
      g.save(); g.globalAlpha = FILL_ALPHA; g.fillStyle = f.color; g.beginPath();
      for (const ring of [f.poly, ...(f.holes || [])]) { ring.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); }
      g.fill('evenodd'); g.restore();
    }
    // 0.14 MW.585: the site file's streets and paths (site-roads-ui.js): their surfaces and center lines, context under everything drawn; screen only
    const RD = this.noContext ? null : this.scene.siteRoads;
    if (RD) {
      g.save(); g.fillStyle = ink2; g.globalAlpha = 0.18; g.beginPath();
      for (const r of RD.rings) { r.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); }
      g.fill('nonzero');
      g.strokeStyle = ink2; g.lineWidth = 1; g.globalAlpha = 0.8; g.setLineDash([10, 4, 2, 4]); g.beginPath();
      for (const l of RD.lines) l.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); });
      g.stroke(); g.restore();
      if (RD.credit) { g.save(); g.font = '10px system-ui, sans-serif'; g.fillStyle = ink2; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(RD.credit, this.w - 6, this.h2 - 4); g.restore(); }
    }
    // 0.6 DC.117: an underlay (another level), very light, under everything
    if (this.scene.underlay?.segs?.length) { g.lineWidth = 1; g.strokeStyle = ink2; g.globalAlpha = 0.3; segs(this.scene.underlay.segs); g.globalAlpha = 1; }
    // 0.8 SU.1055: a Trace Reference (another level, moved and turned): ghosted in the action colour, reference only
    if (this.scene.trace?.segs?.length) { g.lineWidth = 1; g.strokeStyle = action; g.globalAlpha = 0.35; g.setLineDash([6, 4]); segs(this.scene.trace.segs); g.setLineDash([]); g.globalAlpha = 1; }
    // MW.320: sun shadows on the ground (sun-shadows.js): one fill of every piece (non-zero = their union), the building's own footprint taken out
    const SH = this.scene.sunShadow;
    if (SH?.pieces?.length) {
      g.save();
      if (SH.holes?.length) { g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); for (const h of SH.holes) { h.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); } g.clip('evenodd'); }
      g.beginPath();
      for (const pc of SH.pieces) { pc.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); }
      g.fillStyle = `rgb(${Math.round(255 * (1 - SH.tone / 100))},${Math.round(255 * (1 - SH.tone / 100))},${Math.round(255 * (1 - SH.tone / 100))})`;
      g.fill('nonzero');
      g.restore();
    }
    // what lies below the cut: thin
    g.lineWidth = 1; g.strokeStyle = ink2; g.globalAlpha = 0.7;
    for (const b of this.scene.below) {
      if (b.weld) continue;
      const ll = b.ll;   // MW.322: a linked model's look in this view (link-look.js): pale, one color, its own pen
      if (ll) { g.strokeStyle = ll.pale ? paleMix(ink2A, sheet, 0.7) : ll.color || ink2; g.lineWidth = ll.mm ? Math.max(0.5, ll.mm * 3.5) : 1; g.globalAlpha = ll.pale ? 1 : 0.7; segs(b.segs); g.lineWidth = 1; g.globalAlpha = 0.7; continue; }
      g.strokeStyle = sel(b.key) ? action : b.ht ? FADE_GREY : ink2; if (b.seeAlpha != null) g.globalAlpha = 0.7 * b.seeAlpha; segs(b.segs); g.globalAlpha = 0.7;   // MW.486
    }
    for (const b of this.scene.below) {   // 0.13 FX.884: a drawing underlay's points, a small cross each
      if (!b.pts?.length) continue;
      g.strokeStyle = sel(b.key) ? action : ink2; g.beginPath();
      for (const q of b.pts) { const s = S(q); if (s.x < -4 || s.y < -4 || s.x > this.w + 4 || s.y > this.h2 + 4) continue; g.moveTo(s.x - 3, s.y); g.lineTo(s.x + 3, s.y); g.moveTo(s.x, s.y - 3); g.lineTo(s.x, s.y + 3); }
      g.stroke();
    }
    // 0.6 DF.19: what lies above the cut and under the view range's top (a high cabinet, a beam): dashed
    g.setLineDash(this.ownDash('above') || [6, 4]);
    for (const b of this.scene.above || []) { if (b.weld) continue; g.strokeStyle = sel(b.key) ? action : ink2; segs(b.segs); }
    g.setLineDash([]);
    g.globalAlpha = 1;
    this.drawCloud(g, C);   // 0.6 DF.22: a point cloud's slice at the cut, under everything
    this.drawGridLines(g, C, S);   // 0.6 DF.16: grid lines under everything, their bubbles on top
    // rooms: a faint fill and the label
    for (const r of this.scene.rooms || []) {
      if (r.poly) {
        const sc = lg && lg.kind === 'scale' ? lg.colorOf.get(r.key) : null;   // MW.350: the number scale fills the rooms
        path(r.poly); g.fillStyle = sc || (sel(r.key) ? action : (C['--layer-blue'] || action)); g.globalAlpha = sc ? 0.85 : sel(r.key) ? 0.16 : 0.06; g.fill(); g.globalAlpha = 1;
      }
    }
    // cut elements from other programs (or the library): filled loops, outlines
    for (const c of this.scene.cut) {
      if (c.faded) { g.strokeStyle = FADE_GREY; g.lineWidth = 1; segs(c.segs || []); continue; }   // MW.314: Structure view, fade others: thin grey, no fill
      const lk = sel(c.key) ? null : look(c.key); g.fillStyle = sel(c.key) ? action : c.ht ? FADE_GREY : lk || poche; g.globalAlpha = (sel(c.key) ? 0.35 : lk ? 1 : 0.8) * (c.seeAlpha ?? 1);   // MW.486: halftone / see-through in this view
      if (c.loops?.length) { g.beginPath(); for (const l of c.loops) { for (let i = 0; i < l.length; i += 2) { const s = S([l[i], l[i + 1]]); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); } g.closePath(); } g.fill('evenodd'); }
      g.globalAlpha = 1;
      // 0.9 D8.12-B: a view's pen override on a cut element (any category): its weight, line and colour
      g.strokeStyle = sel(c.key) || hov(c.key) ? action : c.ht ? FADE_GREY : (c.pen?.color && (c.pen.color[0] === '#' ? c.pen.color : C[c.pen.color])) || ink; g.lineWidth = c.pen?.w || 1.5;
      if (c.seeAlpha != null) g.globalAlpha = c.seeAlpha;
      if (c.pen?.dash && c.pen.dash !== 'solid') g.setLineDash(c.pen.dash === 'dash' ? [8, 4] : [2, 3]);
      if (HD) this.strokeHandSegs(g, S, c.segs); else segs(c.segs);
      g.setLineDash([]); g.globalAlpha = 1;
    }
    // 0.14: weld lines on top of the cut parts they join, in their own color
    for (const b of [...this.scene.below, ...(this.scene.above || [])]) {
      if (!b.weld) continue;
      g.strokeStyle = sel(b.key) || hov(b.key) ? action : fadeM || WELD_INK; g.lineWidth = sel(b.key) ? 3.5 : 2; segs(b.segs);
    }
    // 0.7 BIM-MLWALL: walls of other levels that run up through this one: lighter, never picked (edited on their own level)
    for (const w of this.scene.through || []) {
      if (w.as === 'outline') {   // MW.321: Drawn there as outline: the outer line only, no fill
        g.strokeStyle = ink2; g.lineWidth = 1.5;
        for (const p of w.pieces || []) { path(p); g.stroke(); }
        continue;
      }
      g.globalAlpha = 0.55;
      for (const p of w.pieces || []) { path(p); g.fillStyle = look(w.key) || poche; g.fill(); }
      g.globalAlpha = 1; g.strokeStyle = ink2; g.lineWidth = 1.25;
      for (const p of w.pieces || []) { path(p); g.stroke(); }
    }
    // drawn walls: poché, and a heavy outline round all of them together (wallEdges: their joins not drawn); a picked or
    // pointed-at wall gets its own outline on top
    const joint = !!this.scene.wallEdges;
    for (const w of this.scene.walls) {
      if (w.faded || w.pale) { g.strokeStyle = sel(w.key) || hov(w.key) ? action : FADE_GREY; g.lineWidth = 1; for (const p of w.pieces || [w.poly]) { path(p); g.stroke(); } continue; }   // MW.314; MW.548: another phase, pale
      if (w.ht || w.seeAlpha != null) {   // MW.486: halftone (the shared light gray) or see-through (fill and line fainter); flat, without layers
        g.globalAlpha = w.seeAlpha ?? 1;
        for (const p of w.pieces || [w.poly]) { path(p); g.fillStyle = sel(w.key) ? action : w.ht ? FADE_GREY : poche; g.fill(); g.strokeStyle = sel(w.key) || hov(w.key) ? action : w.ht ? FADE_GREY : ink; g.lineWidth = 1.75; g.stroke(); }
        g.globalAlpha = 1; continue;
      }
      const wl = sel(w.key) && !lg?.keepPicked ? null : look(w.key);   // MW.766: site state colors stay on a picked wall. A look on: one colour for the wall, the layers' own fills give way
      const layers = () => {
        for (const it of layerPrimitives(w)) {
          if (it.t === 'fill') { if (wl) continue; g.fillStyle = it.color; for (const p of it.polys) { path(p); g.fill(); } }
          else { g.beginPath(); it.pts.forEach((p, i) => { const q = S(p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.strokeStyle = it.color; g.lineWidth = it.w * 5; g.setLineDash(it.dash ? it.dash.map(v => v * 3) : []); g.stroke(); }
        }
        g.setLineDash([]);
      };
      if (w.layers && !wl) layers();
      for (const p of w.joinFill || []) { path(p); g.fillStyle = wl || (sel(w.key) ? action : (w.layers?.find((l) => l.fill !== 'none' && l.polys.length)?.color || poche)); g.globalAlpha = sel(w.key) && !wl ? 0.45 : 1; g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 1.5; g.setLineDash([]); g.stroke(); g.globalAlpha = 1; }   // MW.1531: the hairline where two fills meet is covered
      for (const p of w.pieces || [w.poly]) {
        path(p); if (!w.layers || wl) { g.fillStyle = wl || (sel(w.key) ? action : poche); g.globalAlpha = sel(w.key) && !wl ? 0.45 : 1; g.fill(); g.globalAlpha = 1; }
        if (!joint) { g.strokeStyle = sel(w.key) || hov(w.key) ? action : ink; g.lineWidth = sel(w.key) ? 2.5 : 1.75; if (HD) this.strokeHand(g, S, [p], true); else g.stroke(); }
      }
      if (w.layers && wl) layers();   // a look on: the layers' lines over the one fill
    }
    if (joint) {
      g.strokeStyle = ink; g.lineWidth = 1.75;
      for (const p of this.scene.wallEdges) { if (HD) this.strokeHand(g, S, [p], true); else { path(p); g.stroke(); } }
      for (const w of this.scene.walls) if (sel(w.key) || hov(w.key)) for (const p of w.pieces || [w.poly]) { path(p); g.strokeStyle = action; g.lineWidth = sel(w.key) ? 2.5 : 1.75; g.stroke(); }
    }
    // 0.8 EG.59: a wall's renovation phase on the plan: existing light grey, to demolish red dashed over a sheet-coloured gap, new heavy ink (phases.js PHASE_STYLE)
    for (const w of this.scene.walls) {
      const ph = w.phase && PHASE_PLAN[w.phase];
      if (!ph) continue;
      for (const p of w.pieces || [w.poly]) {
        path(p);
        if (ph.gap) { g.strokeStyle = C['--sheet'] || '#fff'; g.lineWidth = 3.5; g.setLineDash([]); g.stroke(); }
        g.strokeStyle = C[ph.token] || ink; g.lineWidth = ph.w; g.setLineDash((ph.dash && this.ownDash('demolish')) || ph.dash || []); g.stroke();
      }
      g.setLineDash([]);
    }
    // 0.8 SU.1055: a view's pen override on a wall (weight, dash, colour token): its outline again in that pen, over the common one
    for (const w of this.scene.walls) {
      if (!w.pen) continue;
      g.strokeStyle = (w.pen.color && (w.pen.color[0] === '#' ? w.pen.color : C[w.pen.color])) || ink; g.lineWidth = w.pen.w || 1.75; g.setLineDash(w.pen.dash === 'dash' ? [8, 4] : w.pen.dash === 'dot' ? [2, 3] : []);
      for (const p of w.pieces || [w.poly]) { if (HD) this.strokeHand(g, S, [p], true); else { path(p); g.stroke(); } }
      g.setLineDash([]);
    }
    // doors and windows
    for (const s of this.scene.symbols) { if (s.seeAlpha != null) g.globalAlpha = s.seeAlpha; this.drawSymbol(g, lg?.look === 'ids' && look(s.key) ? { ...s, lw: 2.5 } : s.pale ? { ...s, solid: null, fill: null, lw: 0.75 } : s.demo ? { ...s, dashed: [...(s.dashed || []), ...(s.lines || []), ...(s.thin || [])], lines: [], thin: [] } : s, sel(s.key) || hov(s.key) ? action : lg?.look === 'ids' && look(s.key) ? look(s.key) : s.pale ? FADE_GREY : s.demo ? C['--layer-red'] || ink : s.faded || s.ht ? FADE_GREY : (s.color && (s.color[0] === '#' ? s.color : C[s.color])) || (s.mark || s.callout ? inkA : ink), S); g.globalAlpha = 1; }   // s.color: a token name (0.6 DF.29); MW.486: see-through
    this.drawDrafting(g, C, S, sel, hov);   // 0.6 DC.117 (d)
    // dimensions
    g.font = '600 11px system-ui, sans-serif';
    for (const d of this.scene.dims || []) this.drawDim(g, d, d.key && (this.selection.has(d.key) || this.hover === d.key) ? action : (d.pen?.color && (d.pen.color[0] === '#' ? d.pen.color : C[d.pen.color])) || ink2A, S);   // 0.9 D8.12-B: a dimension pen's colour
    this.drawAnnos(g, this.scene.annos || [], (a) => (a.key && (this.selection.has(a.key) || this.hover === a.key) ? action : ink2A), S);   // FX.717
    // room labels on top
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const r of this.scene.rooms || []) {
      if (!r.at || !r.label) continue;
      const s = S(r.at);
      const p0 = this.annoPx('room', 12), p1 = this.annoPx('tag', 11);   // 0.10 BK.10: at the view's scale the label is its printed size
      r.label.forEach((t, i) => { g.font = (i ? '500 ' + p1 + 'px ' : '700 ' + p0 + 'px ') + 'system-ui, sans-serif'; g.fillStyle = sel(r.key) ? action : this.scene.inkColor || inkA; g.fillText(t, s.x, s.y + (i - (r.label.length - 1) / 2) * p0 * 1.25); });
    }
    this.drawGridBubbles(g, C, S);
    for (const h of this.scene.heads || []) { const s = S(h.at), d = S([h.at[0] + h.dir[0] * 1000, h.at[1] + h.dir[1] * 1000]), L = Math.hypot(d.x - s.x, d.y - s.y) || 1; this.drawHead(g, C, S, h.head, s, [(d.x - s.x) / L, -(d.y - s.y) / L], h.fields, { centered: h.centered, on: h.key !== undefined && this.selection.has(h.key) }); }   // MW.698: section heads
    this.drawCrop(g, sheet, ink2, S);
    this.drawMarkers(g, C, S);
    this.drawNorth(g, this.scene.inkColor || inkA, sheet);
    this.drawFillLegend(g, C);   // MW.1024
    this.drawOverlay(g, { ink, ink2, action, poche }, S, path);
  }
  /** MW.69: the current pen's stroke as a hand-drawn polygon / polyline (model points); a second pass lighter. */
  strokeHand(g, S, polys, closed) {
    const H = this._hand; if (!H) return;
    const a0 = g.globalAlpha, w0 = g.lineWidth;
    for (const poly of polys) for (const st of handStrokes(poly, closed, H)) this._plot(g, S, st.pts, a0, w0, st.pass);
    g.globalAlpha = a0; g.lineWidth = w0;
  }
  strokeHandSegs(g, S, a) {
    const H = this._hand; if (!H) return;
    const a0 = g.globalAlpha, w0 = g.lineWidth;
    for (const st of handSegStrokes(a, H)) this._plot(g, S, st.pts, a0, w0, st.pass);
    g.globalAlpha = a0; g.lineWidth = w0;
  }
  strokeHandArc(g, S, a) {
    const H = this._hand, a0 = g.globalAlpha, w0 = g.lineWidth;
    for (const st of handArcStrokes(a, H)) this._plot(g, S, st.pts, a0, w0, st.pass);
    g.globalAlpha = a0; g.lineWidth = w0;
  }
  _plot(g, S, pl, alpha, w, pass) {
    const L = passLook(this._hand.hand, pass);
    g.globalAlpha = alpha * L.alpha; g.lineWidth = w * L.wMul;
    g.beginPath(); pl.forEach((q, j) => { const t = S(q); if (j) g.lineTo(t.x, t.y); else g.moveTo(t.x, t.y); }); g.stroke();
  }
  /** 0.6 DC.117 (d): drafting lines and hatch regions of this view — solid fills light, hatch strokes thin, outlines over them. */
  drawDrafting(g, C, S, sel, hov) {
    const list = this.scene.drafting || [];
    if (!list.length) return;
    const fadeM = this.scene.annoOnly === 'fade' ? FADE_GREY : null;   // MW.77: detail lines are drawn with the model
    const ink = C['--ink'] || '#111', action = C['--action'] || '#2563eb';
    for (const d of list) {
      const col = sel(d.key) || hov(d.key) ? action : fadeM || (d.pen?.color && (d.pen.color[0] === '#' ? d.pen.color : C[d.pen.color])) || ink;   // 0.9 D8.12-B: a drafting pen
      if (d.solid && d.rings) { g.beginPath(); for (const r of d.rings) r.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.fillStyle = col; g.globalAlpha = 0.35; g.fill('evenodd'); g.globalAlpha = 1; }
      if (d.mask) { g.beginPath(); for (const r of d.rings) r.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.fillStyle = C['--sheet'] || '#fff'; g.fill('evenodd'); }   // MW.236: a masking region, the paper colour
      if (d.noEdge && !sel(d.key) && !hov(d.key)) continue;
      if (d.noEdge) g.setLineDash([3, 3]);
      if (d.segs?.length) { g.strokeStyle = col; g.lineWidth = 0.75; g.beginPath(); const a = d.segs; for (let i = 0; i < a.length; i += 4) { const p = S([a[i], a[i + 1]]), q = S([a[i + 2], a[i + 3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); }
      g.strokeStyle = col; g.lineWidth = d.pen?.w || (d.kind === 'hatch' ? 1 : (sel(d.key) ? 2 : 1.25));
      if (d.pen?.dash && d.pen.dash !== 'solid') g.setLineDash(d.pen.dash === 'dash' ? [8, 4] : [2, 3]);
      for (const l of d.lines || []) { if (this._hand) { this.strokeHand(g, S, [l], !!d.closed); continue; } g.beginPath(); l.forEach((q, i) => { const s = S(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); if (d.closed) g.closePath(); g.stroke(); }
      g.setLineDash([]);
    }
  }
  /** 0.6 DC.117: the crop region — the plan outside it veiled in the sheet's colour, a dashed frame on its edge. */
  drawCrop(g, sheet, ink2, S) {
    const c = this.scene.crop;
    if (!c) return;
    const a = this.pageToScreen([c[0], c[1]]), b = this.pageToScreen([c[2], c[3]]);   // MW.246: a crop is kept square to the page
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    g.beginPath(); g.rect(0, 0, this.w, this.h2); g.rect(x, y, w, h);
    g.fillStyle = sheet; g.globalAlpha = 0.62; g.fill('evenodd'); g.globalAlpha = 1;
    g.setLineDash([8, 4]); g.strokeStyle = ink2; g.lineWidth = 1; g.strokeRect(x, y, w, h); g.setLineDash([]);
  }
  /** A point cloud's slice: scene.cloud { xy: Float32Array (2 per point, plan mm), n } as small dots. */
  drawCloud(g, C) {
    const c = this.scene.cloud;
    if (!c?.n) return;
    const s = this.scale, ox = this.w / 2 - this.cx * s, oy = this.h2 / 2 + this.cy * s, r = s * 15 > 2 ? 2 : 1.5;
    g.fillStyle = C['--layer-blue'] || '#2563eb'; g.globalAlpha = 0.75;
    const th = this.turn * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
    for (let i = 0; i < c.n; i++) { const px = c.xy[i * 2], py = c.xy[i * 2 + 1], x = ox + (co * px - si * py) * s, y = oy - (si * px + co * py) * s; if (x > -2 && y > -2 && x < this.w + 2 && y < this.h2 + 2) g.fillRect(x - r / 2, y - r / 2, r, r); }
    g.globalAlpha = 1;
  }
  /** Grid lines: thin, dash-dot (a centre line), the picked one in the action colour. scene.grids [{ tag, a, b, bubbles, sel }]. */
  drawGridLines(g, C, S) {
    const list = this.scene.grids || [];
    this.placeHeads(list);
    if (!list.length) return;
    g.save(); g.lineWidth = 1; g.setLineDash(this.ownDash('grid') || [14, 4, 2, 4]);
    for (const [i, x] of list.entries()) {
      const at = this.gridPlaces.list[i], [p, q] = this.gridEnds(at, S);
      const on = x.sel || (x.key !== undefined && this.selection.has(x.key));   // FX.611: a picked line shows in the action colour
      g.strokeStyle = on ? (C['--action'] || '#2563eb') : (C['--ink-2'] || '#666'); g.globalAlpha = on ? 1 : 0.85; g.lineWidth = on ? 2 : 1;
      const st = x.style;
      if (st) {   // MW.698: the grid type's color, pattern and middle gap (the picked line keeps the action color)
        if (st.color && !on) { g.strokeStyle = st.color; g.globalAlpha = 1; }
        g.setLineDash((PATTERNS[st.pattern] || []).map((v) => v * this.paperPx()));
      } else g.setLineDash(this.ownDash('grid') || [14, 4, 2, 4]);
      for (const [s0, s1] of gapSegments([p.x, p.y], [q.x, q.y], (st?.gap || 0) * this.paperPx())) { g.beginPath(); g.moveTo(s0[0], s0[1]); g.lineTo(s1[0], s1[1]); g.stroke(); }
      for (const [from, to] of [[p, at.start], [q, at.end]]) if (to) { const h = S(to); g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(h.x, h.y); g.stroke(); }   // MW.1248: the angled piece
    }
    g.restore();
  }
  /** MW.1248: where each grid line now ends and its moved heads stand, at this view's scale (the same function the PDF, sheets and DXF use). */
  placeHeads(list) {
    const k = this.paperPx(), radius = this.annoPx('grid', 11) / k;
    // placed for the printed bubble (3.5 mm), as the PDF, sheets and DXF place them, so all four move a head by the same distance
    this.gridPlaces = { grids: list, radius, perPaper: k / this.scale, list: placeGridHeads(list, k / this.scale, { radius: 3.5 * annoK('grid'), crop: this.scene.crop || null }) };
  }
  /** MW.1248: the grid line whose moved head (or its angled piece) is at plan point x, y; null for a head that was not moved. */
  gridHeadAt(x, y) {
    const G = this.gridPlaces;
    if (!G) return null;
    const r = G.radius * G.perPaper, tol = this.pxToMm(6);
    for (let i = G.list.length - 1; i >= 0; i--) {
      const at = G.list[i], gl = G.grids[i], L = Math.hypot(gl.b[0] - gl.a[0], gl.b[1] - gl.a[1]) || 1;
      for (const [from, to, s] of [[at.a, at.start, -1], [at.b, at.end, 1]]) {
        if (!to) continue;
        const cx = to[0] + (gl.b[0] - gl.a[0]) / L * s * r, cy = to[1] + (gl.b[1] - gl.a[1]) / L * s * r;
        const dx = to[0] - from[0], dy = to[1] - from[1], l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / l2));
        if (Math.hypot(x - cx, y - cy) <= r || Math.hypot(x - from[0] - dx * k, y - from[1] - dy * k) <= tol) return gl;
      }
    }
    return null;
  }
  /** MW.698: screen pixels per paper mm: at the view's scale when annotation is sized for one, else the built-in bubble's size. */
  /** MW.1687: the project's dash of a line kind in screen px (paper mm at this view's scale), or null. */
  ownDash(kind) { return hasDash(kind) ? dashFor(kind).map((v) => v * this.paperPx()) : null; }
  paperPx() { const r = this.scene?.anno?.ratio; return r > 0 ? r * this.scale : 11 / 3.5; }
  /** MW.698: a head at a line end. `s` = the end on screen, `dir` = the way out, y up. */
  drawHead(g, C, S, head, s, dir, fields, { centered = false, color = '', on = false } = {}) {
    const k = this.paperPx(), ink = on ? (C['--action'] || '#2563eb') : (color || C['--ink'] || '#111'), sheet = C['--sheet'] || '#fff';
    const P = (p) => [s.x + p[0] * k, s.y - p[1] * k];
    const trace = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); };
    g.save(); g.setLineDash([]);
    for (const it of headItems(head, [0, 0], dir, fields, { centered })) {
      if (it.t === 'fill') { g.fillStyle = it.g ? sheet : ink; for (const poly of it.polys) { trace(poly); g.closePath(); g.fill(); } }
      else if (it.t === 'line') { g.strokeStyle = ink; g.lineWidth = Math.max(1, it.w * k); trace(it.pts); g.stroke(); }
      else { const q = P(it.mid); g.save(); g.translate(q[0], q[1]); g.rotate(-it.rot); g.fillStyle = ink; g.font = '700 ' + it.h * k + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.s, 0, 0); g.restore(); }   // i18n-ignore: a CSS font
    }
    g.restore();
  }
  /** The screen ends of a grid line, pulled back to the edge of its bubbles. */
  gridEnds(x, S) {
    const p = S(x.a), q = S(x.b), d = Math.hypot(q.x - p.x, q.y - p.y) || 1, u = { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
    return [p, q, u];
  }
  /** Bubbles: a circle beyond each end the grid shows them at (both / start / end / none), the label inside. */
  drawGridBubbles(g, C, S) {
    const R = this.annoPx('grid', 11);   // 0.10 BK.10
    for (const [i, x] of (this.scene.grids || []).entries()) {
      const [p, q, u] = this.gridEnds(x, S), moved = this.gridPlaces.list[i];
      const at = [], ends = gridEnds(x), picked = x.sel || (x.key !== undefined && this.selection.has(x.key));
      for (const [head, end, s] of [[ends.start, moved.start ? S(moved.start) : p, -1], [ends.end, moved.end ? S(moved.end) : q, 1]]) {
        if (head === 'builtin') at.push({ x: end.x + u.x * s * R, y: end.y + u.y * s * R });
        else if (head) this.drawHead(g, C, S, head, end, [u.x * s, -u.y * s], { Label: x.tag }, { color: x.style?.color, on: picked });
      }
      const col = (x.sel || (x.key !== undefined && this.selection.has(x.key))) ? (C['--action'] || '#2563eb') : (C['--ink'] || '#111');
      for (const c of at) {
        g.beginPath(); g.arc(c.x, c.y, R, 0, Math.PI * 2);
        g.fillStyle = C['--sheet'] || '#fff'; g.fill(); g.lineWidth = 1.25; g.strokeStyle = col; g.stroke();
        g.fillStyle = col; g.font = '700 ' + (x.tag.length > 2 ? R * 9 / 11 : R) + 'px system-ui, sans-serif';   // i18n-ignore: a CSS font g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(x.tag, c.x, c.y + 0.5);
      }
    }
  }
  /** The project origin (a circle with a cross) and the survey point (a triangle in a circle), with their names. */
  drawMarkers(g, C, S) {
    for (const m of this.markers || []) {
      const s = S(m.p), col = m.kind === 'survey' ? (C['--layer-blue'] || '#2563eb') : (C['--layer-red'] || '#c33');
      if (s.x < -40 || s.y < -40 || s.x > this.w + 40 || s.y > this.h2 + 40) continue;
      g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(s.x, s.y, 8, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 1.25; g.beginPath();
      if (m.kind !== 'survey') { g.moveTo(s.x - 11, s.y); g.lineTo(s.x + 11, s.y); g.moveTo(s.x, s.y - 11); g.lineTo(s.x, s.y + 11); }
      if (m.kind !== 'origin') { g.moveTo(s.x, s.y - 5.5); g.lineTo(s.x + 5, s.y + 3.5); g.lineTo(s.x - 5, s.y + 3.5); g.closePath(); }
      g.stroke();
      g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      const tw = g.measureText(m.label).width;
      g.fillStyle = C['--sheet'] || '#fff'; g.globalAlpha = 0.85; g.fillRect(s.x + 12, s.y + 4, tw + 6, 15); g.globalAlpha = 1;
      g.fillStyle = col; g.fillText(m.label, s.x + 15, s.y + 11.5);
    }
  }
  drawGrid(g, color) {
    // a light grid: 1 m (or 1 ft) lines once they are 12 px apart, 5 m / 10 ft stronger
    const unit = this.gridUnit || 1000, minor = unit * this.scale;
    if (minor < 12) return;
    const q = [[0, 0], [this.w, 0], [this.w, this.h2], [0, this.h2]].map(([x, y]) => this.fromCanvas(x, y)), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    g.lineWidth = 1; g.strokeStyle = color; g.globalAlpha = 0.5;
    g.beginPath();
    // MW.246: the grid is the plan's, so it turns with it; level and upright lines stay on whole pixels
    const crisp = (p) => { const s = this.toScreen(p); return this.turn % 90 ? s : { x: Math.round(s.x) + 0.5, y: Math.round(s.y) + 0.5 }; };
    const line = (a, b) => { const s = crisp(a), e = crisp(b); g.moveTo(s.x, s.y); g.lineTo(e.x, e.y); };
    for (let x = Math.ceil(x0 / unit) * unit; x <= x1; x += unit) line([x, y0 - unit], [x, y1 + unit]);
    for (let y = Math.ceil(y0 / unit) * unit; y <= y1; y += unit) line([x0 - unit, y], [x1 + unit, y]);
    g.stroke();
    g.globalAlpha = 1;
  }
  drawSymbol(g, s, color, S) {
    g.strokeStyle = color; g.lineWidth = s.lw || 1.25;   // lw: a family symbol's pen (0.7 BIM-FAM-MORE)
    if (s.solid?.length) { g.fillStyle = color; for (const p of s.solid) { g.beginPath(); p.forEach((q, i) => { const t = S(q); if (i) g.lineTo(t.x, t.y); else g.moveTo(t.x, t.y); }); g.closePath(); g.fill(); } }
    if (this._hand) this.strokeHandSegs(g, S, (s.lines || []).flat());
    else {
      g.beginPath();
      for (const l of s.lines || []) { const p = S([l[0], l[1]]), q = S([l[2], l[3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }
      g.stroke();
    }
    if (s.fill) { for (const p of s.fill) { g.beginPath(); p.forEach((q, i) => { const t = S(q); if (i) g.lineTo(t.x, t.y); else g.moveTo(t.x, t.y); }); g.closePath(); g.fillStyle = (s.key !== undefined && !this.selection.has(s.key) && lookFill(this.lookOf?.(), s.key)) || this.colors()['--sheet'] || '#fff'; g.fill(); g.stroke(); } }
    g.lineWidth = 0.75;
    g.beginPath();
    for (const a of s.arcs || []) {
      if (this._hand) { this.strokeHandArc(g, S, a); continue; }
      const c = S(a.c);
      // plan y is up, canvas y is down: angles flip
      const th = this.turn * Math.PI / 180, a0 = a.a0 + th, a1 = a.a1 + th;
      g.moveTo(c.x + Math.cos(-a0) * a.r * this.scale, c.y + Math.sin(-a0) * a.r * this.scale);
      g.arc(c.x, c.y, a.r * this.scale, -a0, -a1, a.a1 > a.a0);
    }
    for (const l of s.thin || []) { const p = S([l[0], l[1]]), q = S([l[2], l[3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }
    g.stroke();
    if (s.dashed?.length) {
      g.setLineDash(this.ownDash('hidden') || [4, 3]); g.beginPath();
      for (const l of s.dashed) { const p = S([l[0], l[1]]), q = S([l[2], l[3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }
      g.stroke(); g.setLineDash([]);
    }
    if (s.texts?.length) {   // a family symbol's text: its height in mm, never under 7 px, turned with the element
      g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const tx of s.texts) {
        const p = S(tx.p), px = Math.max(7, tx.h * this.scale);
        g.save(); g.translate(p.x, p.y); g.rotate(-((tx.rot || 0) + this.turn) * Math.PI / 180); g.font = `${px}px system-ui, sans-serif`; g.fillText(tx.text, 0, 0); g.restore();   // i18n-ignore: a CSS font
      }
    }
  }
  /** FX.717: plan annotations (angular dimensions, spot levels, text, leaders) from their primitives: paper sizes at the scene's ratio. */
  drawAnnos(g, annos, colorOf, S) {
    const ratio = this.scene.annoRatio || 50, f = Math.max(this.scale * ratio, 2.8), k = this.scale / f;   // f: screen px per paper mm (printed size; never under 2.8 px so it can be read zoomed out)
    const P = (p) => [p[0] * k, p[1] * k], back = (q) => S([q[0] / k, q[1] / k]);
    for (const a of annos) {
      const color = colorOf(a);
      g.strokeStyle = color; g.fillStyle = color;
      for (const it of annoItems(a.prims, P, k)) {
        if (it.t === 'line') { g.lineWidth = Math.max(0.8, it.w * f * 0.6); g.beginPath(); it.pts.forEach((q, i) => { const s = back(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.stroke(); }
        else if (it.t === 'fill') { g.fillStyle = it.g >= 0.999 ? (getComputedStyle(this.canvas).getPropertyValue('--sheet').trim() || '#fff') : color; for (const poly of it.polys) { g.beginPath(); poly.forEach((q, i) => { const s = back(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.fill(); } g.fillStyle = color; }
        else if (it.t === 'text') {
          const s = back([it.x, it.y]), px = Math.max(8, it.size * 0.3528 * f);
          g.save(); g.translate(s.x, s.y); g.rotate(-((it.rot || 0) + this.turn * Math.PI / 180)); g.font = (it.bold ? '700 ' : '500 ') + px + 'px system-ui, sans-serif'; g.textAlign = it.align || 'center'; g.textBaseline = 'alphabetic';   // i18n-ignore: a CSS font
          g.fillText(it.s, 0, 0); g.restore();
        }
      }
    }
  }
  /** A dimension: a and b (plan), measured along ab, drawn `off` mm to its left, with ticks and the text. */
  drawDim(g, d, color, S) {
    const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
    if (L < 1) return;
    const u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], n = [-u[1], u[0]], off = d.offPx !== undefined ? d.offPx / this.scale : d.off || 0;
    const A = [d.a[0] + n[0] * off, d.a[1] + n[1] * off], B = [d.b[0] + n[0] * off, d.b[1] + n[1] * off];
    const a = S(A), b = S(B), ea = S(d.witnesses?.[0] || d.a), eb = S(d.witnesses?.[1] || d.b);
    if (Math.hypot(b.x - a.x, b.y - a.y) < 18) return;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 0.75;
    g.beginPath();
    g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
    // extension lines (a gap at the object), ticks
    const ext = (e, p) => { const dx = p.x - e.x, dy = p.y - e.y, l = Math.hypot(dx, dy); if (l < 1) return; g.moveTo(e.x + dx / l * 3, e.y + dy / l * 3); g.lineTo(p.x + dx / l * 4, p.y + dy / l * 4); };
    ext(ea, a); ext(eb, b);
    const sx = (b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y), sy = (b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y);
    // MW.1687: the project's dimension end (tick, arrow, open arrow, dot); 4 screen px stand for 1 mm of paper
    const ends = activeEnds(), solid = [];
    for (const [i, p] of [a, b].entries()) {
      const sh = endShape(ends.kind, ends.size, [p.x, p.y], [sx, sy], [sy, -sx], i ? -1 : 1, 4);
      for (const [q0, q1] of sh.lines) { g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); }
      solid.push(...sh.fills);
    }
    g.stroke();
    for (const poly of solid) { g.beginPath(); poly.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); }
    let ang = Math.atan2(b.y - a.y, b.x - a.x);
    // MW.246: on a turned view a dimension reads from the bottom or the right, as it prints (screen y runs down: -90° reads upward)
    if (this.turn ? ang >= Math.PI / 2 - 1e-6 || ang < -Math.PI / 2 - 1e-6 : ang > Math.PI / 2 || ang <= -Math.PI / 2) ang += Math.PI;
    g.save(); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(ang);
    g.textAlign = 'center'; g.textBaseline = 'bottom';
    if (this.scene.anno) g.font = this.annoPx('dimension', 10) + 'px system-ui, sans-serif';   // 0.10 BK.10 // i18n-ignore: a CSS font
    const room = Math.hypot(b.x - a.x, b.y - a.y), words = d.alt && g.measureText(d.text).width + 6 >= room ? withoutAlt(d.text) : d.text;   // MU.2: the first unit still shows
    const tw = g.measureText(words).width;
    if (tw + 6 < room) { g.fillStyle = this.colors()['--sheet'] || '#fff'; g.globalAlpha = 0.85; const th = this.scene.anno ? this.annoPx('dimension', 10) * 1.3 : 13; g.fillRect(-tw / 2 - 2, -2 - th, tw + 4, th); g.globalAlpha = 1; g.fillStyle = color; g.fillText(words, 0, -3); }
    g.restore();
  }
  drawOverlay(g, C, S, path) {
    // 0.13 MW.64: the fit check's zones (green passes, red does not) and the "Will it fit?" ghost; a drawing only, never part of the model
    for (const z of this.fitZones || []) { path(z.poly); g.fillStyle = z.ok ? '#2f9e44' : '#e03131'; g.globalAlpha = 0.28; g.fill(); g.globalAlpha = 1; g.strokeStyle = z.ok ? '#2f9e44' : '#e03131'; g.lineWidth = 1.2; g.stroke(); }
    if (this.fitGhost) { path(this.fitGhost); g.setLineDash([6, 4]); g.strokeStyle = C.action; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
    // 0.16 MW.1126: the walking route from the Fit check: a polyline with a round start and a square end, and at the narrowest place a diamond
    // with a bar across it and its label (shape and words, not colour alone); a drawing only, never part of the model
    const fr = this.fitRoute;
    if (fr?.path?.length > 1) {
      const col = fr.ok ? '#1c7ed6' : '#e8590c', P = fr.path.map((q) => S(q));
      g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = this.colors()['--sheet'] || '#fff'; g.lineWidth = 6; g.globalAlpha = 0.8; g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); g.globalAlpha = 1;
      g.strokeStyle = col; g.lineWidth = 3; g.setLineDash(fr.ok ? [] : [9, 5]); g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.beginPath(); g.arc(P[0].x, P[0].y, 6, 0, Math.PI * 2); g.fill();
      const e = P[P.length - 1]; g.fillRect(e.x - 6, e.y - 6, 12, 12);
      if (fr.narrow?.at) {
        const n = S(fr.narrow.at), sheet = this.colors()['--sheet'] || '#fff';
        g.beginPath(); g.moveTo(n.x, n.y - 10); g.lineTo(n.x + 10, n.y); g.lineTo(n.x, n.y + 10); g.lineTo(n.x - 10, n.y); g.closePath(); g.fillStyle = sheet; g.fill(); g.strokeStyle = '#e03131'; g.lineWidth = 2.5; g.stroke();
        g.beginPath(); g.moveTo(n.x - 5, n.y); g.lineTo(n.x + 5, n.y); g.stroke();
        if (fr.narrow.label) {
          g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom';
          const tw = g.measureText(fr.narrow.label).width; g.fillStyle = sheet; g.globalAlpha = 0.9; g.fillRect(n.x + 12, n.y - 28, tw + 6, 17); g.globalAlpha = 1; g.fillStyle = '#c92a2a'; g.fillText(fr.narrow.label, n.x + 15, n.y - 13);
        }
      }
      g.restore();
    }
    // 0.13 MW.100: what a Living finding measured (the kitchen triangle, the free turning circle, the narrow place); a drawing only
    const ld = this.livingDraw;
    if (ld) {
      const red = '#e03131', mk = (p) => S(p);
      g.save(); g.lineWidth = 2.5; g.strokeStyle = red; g.fillStyle = red;
      if (ld.kind === 'triangle' && ld.points?.length === 3) {
        g.globalAlpha = 0.12; g.beginPath(); ld.points.forEach((q, i) => { const s = mk(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.fill(); g.globalAlpha = 1;
        ld.points.forEach((q, i) => { const a = mk(q), b = mk(ld.points[(i + 1) % 3]); g.setLineDash(ld.crossed && ld.leg === i ? [6, 4] : []); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });
        g.setLineDash([]); for (const q of ld.points) { const s = mk(q); g.beginPath(); g.arc(s.x, s.y, 4, 0, Math.PI * 2); g.fill(); }
      } else if (ld.kind === 'circle') {
        const c = mk([ld.x, ld.y]); g.globalAlpha = 0.15; g.beginPath(); g.arc(c.x, c.y, ld.r * this.scale, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(c.x, c.y, ld.r * this.scale, 0, Math.PI * 2); g.stroke();
      } else if (ld.kind === 'area' && ld.points?.length >= 3) {   // 0.16 MW.1041: the swing or landing of a door
        g.globalAlpha = 0.22; g.beginPath(); ld.points.forEach((q, i) => { const s = mk(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.fill(); g.globalAlpha = 1; g.lineWidth = 1.2; g.stroke();
        if (ld.panel?.length) { g.setLineDash([6, 4]); g.beginPath(); ld.panel.forEach((q, i) => { const s = mk(q); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.closePath(); g.stroke(); g.setLineDash([]); }   // 0.16 MW.1471: the ceiling panel a terminal sits in
      } else if (ld.kind === 'point') {
        const c = mk([ld.x, ld.y]); g.beginPath(); g.arc(c.x, c.y, 9, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(c.x, c.y, 3, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    const o = this.overlay;
    if (!o) return;
    for (const p of o.walls || []) { path(p); g.fillStyle = C.action; g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1; g.strokeStyle = C.action; g.lineWidth = 1.5; g.stroke(); }
    for (const s of o.symbols || []) this.drawSymbol(g, s, C.action, S);
    g.strokeStyle = C.action; g.lineWidth = 1;
    if (o.lines?.length) { g.beginPath(); for (const l of o.lines) { const p = S([l[0], l[1]]), q = S([l[2], l[3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); }
    if (o.dashed?.length) { g.setLineDash([5, 4]); g.beginPath(); for (const l of o.dashed) { const p = S([l[0], l[1]]), q = S([l[2], l[3]]); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); g.setLineDash([]); }
    // MW.331: guide lines (guides-ui.js), each in its own colour and dash; on screen only (a print, PDF, DXF or sheet never draws the overlay)
    for (const gs of o.guideSegs || []) { const p = S([gs.s[0], gs.s[1]]), q = S([gs.s[2], gs.s[3]]); g.save(); g.strokeStyle = gs.color || C.action; g.lineWidth = gs.w || 1; g.setLineDash(gs.dash || []); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); g.restore(); }
    g.font = '600 11px system-ui, sans-serif';
    for (const d of o.dims || []) this.drawDim(g, d, C.action, S);
    if (o.annos?.length) this.drawAnnos(g, o.annos, () => C.action, S);   // FX.717
    for (const q of o.points || []) { const s = S(q); g.beginPath(); g.arc(s.x, s.y, 3, 0, Math.PI * 2); g.fillStyle = C.action; g.fill(); }
    // grips: filled squares at a wall's ends, a circle at its middle (drag to move)
    for (const gp of o.grips || []) {
      const s = S(gp.p); g.beginPath();
      if (gp.kind === 'mid') g.arc(s.x, s.y, 5, 0, Math.PI * 2); else g.rect(s.x - 5, s.y - 5, 10, 10);
      g.fillStyle = gp.kind === 'sel' ? C.action : (this.colors()['--sheet'] || '#fff'); g.fill(); g.lineWidth = 2; g.strokeStyle = C.action; g.stroke();   // 'sel': a picked corner (floor grips) is filled
    }
    if (o.snap) {
      const s = S(o.snap.p); g.strokeStyle = C.action; g.lineWidth = 1.5; g.beginPath();
      if (o.snap.kind === 'end') g.rect(s.x - 5, s.y - 5, 10, 10);
      else if (o.snap.kind === 'cloud') { g.moveTo(s.x, s.y - 6); g.lineTo(s.x + 6, s.y); g.lineTo(s.x, s.y + 6); g.lineTo(s.x - 6, s.y); g.closePath(); }
      else if (o.snap.kind === 'scanface') { g.moveTo(s.x, s.y - 6); g.lineTo(s.x + 6, s.y); g.lineTo(s.x, s.y + 6); g.lineTo(s.x - 6, s.y); g.closePath(); g.moveTo(s.x - 12, s.y); g.lineTo(s.x + 12, s.y); }   // a scan's wall face: the scan point's diamond, on a line
      else if (o.snap.kind === 'grid') { g.arc(s.x, s.y, 6, 0, Math.PI * 2); g.moveTo(s.x - 9, s.y); g.lineTo(s.x + 9, s.y); g.moveTo(s.x, s.y - 9); g.lineTo(s.x, s.y + 9); }
      else if (o.snap.kind === 'mid') { g.moveTo(s.x, s.y - 6); g.lineTo(s.x + 6, s.y + 5); g.lineTo(s.x - 6, s.y + 5); g.closePath(); }
      else if (o.snap.kind === 'on') { g.moveTo(s.x - 5, s.y - 5); g.lineTo(s.x + 5, s.y + 5); g.moveTo(s.x + 5, s.y - 5); g.lineTo(s.x - 5, s.y + 5); }
      // 0.12.2 FX.718 (snap-core.js): a marker of its own for each new kind
      else if (o.snap.kind === 'int') { g.moveTo(s.x - 6, s.y - 6); g.lineTo(s.x + 6, s.y + 6); g.moveTo(s.x + 6, s.y - 6); g.lineTo(s.x - 6, s.y + 6); g.rect(s.x - 6, s.y - 6, 12, 12); }   // a cross in a square
      else if (o.snap.kind === 'perp') { g.moveTo(s.x - 6, s.y - 6); g.lineTo(s.x - 6, s.y + 6); g.lineTo(s.x + 6, s.y + 6); g.moveTo(s.x - 6, s.y); g.lineTo(s.x, s.y); g.lineTo(s.x, s.y + 6); }   // a right angle
      else if (o.snap.kind === 'centre') { g.arc(s.x, s.y, 6, 0, Math.PI * 2); g.moveTo(s.x + 1.5, s.y); g.arc(s.x, s.y, 1.5, 0, Math.PI * 2); }   // a circle round a dot
      else if (o.snap.kind === 'connector') { g.arc(s.x, s.y, 8, 0, Math.PI * 2); g.moveTo(s.x + 3, s.y); g.arc(s.x, s.y, 3, 0, Math.PI * 2); g.moveTo(s.x - 12, s.y); g.lineTo(s.x - 8, s.y); g.moveTo(s.x + 8, s.y); g.lineTo(s.x + 12, s.y); }   // 0.14 MW.447: a block's connector pulled onto its match: a ring round a dot, with ticks
      else if (o.snap.kind === 'edge') { g.moveTo(s.x - 6, s.y - 6); g.lineTo(s.x - 6, s.y + 6); g.moveTo(s.x + 6, s.y - 6); g.lineTo(s.x + 6, s.y + 6); g.moveTo(s.x - 6, s.y); g.lineTo(s.x + 6, s.y); }   // an opening's edge: two jambs and a line
      else { g.moveTo(s.x - 7, s.y); g.lineTo(s.x + 7, s.y); g.moveTo(s.x, s.y - 7); g.lineTo(s.x, s.y + 7); }
      g.stroke();
      const sl = this.snapLabels && (this.snapLabels['what:' + o.snap.what] || this.snapLabels[o.snap.kind]);   // MW.1711: the line caught, where the Wall tool names it   // the kind's name beside the marker (Settings › Snapping › Show the kind's name)
      if (sl) { g.font = '600 10px system-ui, sans-serif'; g.fillStyle = C.action; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(sl, Math.min(this.w - g.measureText(sl).width - 2, s.x + 9), Math.max(12, s.y - 7)); }
    }
    if (o.hud?.text) {
      const s = S(o.hud.p);
      g.font = '600 12px system-ui, sans-serif';
      const lines = String(o.hud.text).split('\n'), wd = Math.max(...lines.map((l) => g.measureText(l).width)) + 10, ht = lines.length * 16 + 4;
      const x = Math.min(this.w - wd - 4, s.x + 14), y = Math.min(this.h2 - ht - 4, s.y + 14);
      g.fillStyle = C.ink; g.globalAlpha = 0.85; g.fillRect(x, y, wd, ht); g.globalAlpha = 1;
      g.fillStyle = this.colors()['--sheet'] || '#fff'; g.textAlign = 'left'; g.textBaseline = 'top';
      lines.forEach((l, i) => g.fillText(l, x + 5, y + 3 + i * 16));
    }
  }
  /** MW.1024: the legend of the color fill, at the bottom left corner of the pane (text in the pane's pixels, code always written). */
  drawFillLegend(g, C) {
    const lg = this.scene.fillLegend;
    if (!lg?.rows?.length) return;
    const L = fillLegendLayout(lg), u = Math.min(3.6, Math.max(2, (this.h2 - 16) / L.h)), x0 = 8, y0 = Math.max(8, this.h2 - L.h * u - 8);
    g.save();
    g.fillStyle = C['--sheet'] || '#fff'; g.globalAlpha = 0.92; g.fillRect(x0, y0, L.w * u, L.h * u); g.globalAlpha = 1;
    g.strokeStyle = C['--line'] || '#999'; g.lineWidth = 1; g.strokeRect(x0, y0, L.w * u, L.h * u);
    g.textBaseline = 'alphabetic';
    for (const it of L.items) {
      if (it.t === 'box') { g.fillStyle = C['--sheet'] || '#fff'; g.fillRect(x0 + it.x * u, y0 + it.y * u, it.w * u, it.h * u); g.globalAlpha = FILL_ALPHA; g.fillStyle = it.raw; g.fillRect(x0 + it.x * u, y0 + it.y * u, it.w * u, it.h * u); g.globalAlpha = 1; g.strokeStyle = C['--ink-2'] || '#666'; g.strokeRect(x0 + it.x * u, y0 + it.y * u, it.w * u, it.h * u); continue; }
      g.fillStyle = C['--ink'] || '#111'; g.font = (it.bold ? '600 ' : '') + Math.round(3.1 * u) + 'px system-ui, sans-serif'; g.textAlign = it.right ? 'right' : 'left';
      g.fillText(it.s, x0 + it.x * u, y0 + it.y * u);
    }
    g.restore();
  }
  /** MW.246: on a view with a turn set, where true north is: an arrow at the top right. */
  drawNorth(g, ink, sheet) {
    const n = this.scene.north;
    if (!n) return;
    const A = northArrow(turnPt(n, this.turn)), R = 16, cx = this.w - 40, cy = (this.padTop || 0) + 44;
    const S = ([x, y]) => [cx + x * R, cy - y * R];
    g.save(); g.setLineDash([]); g.lineWidth = 1.5; g.strokeStyle = ink; g.fillStyle = sheet; g.globalAlpha = 0.85;
    g.beginPath(); g.arc(cx, cy, R * 1.9, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; g.fillStyle = ink;
    g.beginPath(); g.moveTo(...S(A.shaft[0])); g.lineTo(...S(A.shaft[1])); g.stroke();
    g.beginPath(); A.head.forEach((p, i) => (i ? g.lineTo(...S(p)) : g.moveTo(...S(p)))); g.closePath(); g.fill();
    g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', ...S(A.letter));   // i18n-ignore: the north mark of a drawing
    g.restore();
  }
  /** The plan as a picture (print / PDF): the same drawing at a scale, on a white sheet. → canvas */
  snapshot(widthPx = 2400, box = null) {   // box (page mm): MW.320, a study's frames share one extent
    const bb = box || this.bounds() || { x0: 0, y0: 0, x1: 10000, y1: 10000 };
    const keep = { ld: this.livingDraw, cx: this.cx, cy: this.cy, scale: this.scale, w: this.w, h2: this.h2, dpr: this.dpr, ctx: this.ctx, overlay: this.overlay, sel: this.selection, hover: this.hover, markers: this.markers, fz: this.fitZones, fg: this.fitGhost, fr: this.fitRoute };
    const pad = 0.06, W = bb.x1 - bb.x0, H = bb.y1 - bb.y0;
    const c = document.createElement('canvas');
    c.width = widthPx; c.height = Math.round(widthPx * (H + 2 * pad * W) / (W * (1 + 2 * pad)));
    this.ctx = c.getContext('2d'); this.w = c.width; this.h2 = c.height; this.dpr = 1;
    this.scale = Math.min(c.width / (W * (1 + 2 * pad)), c.height / (H + 2 * pad * W));
    this.cx = (bb.x0 + bb.x1) / 2; this.cy = (bb.y0 + bb.y1) / 2;
    this.overlay = null; this.fitZones = null; this.fitGhost = null; this.fitRoute = null; this.livingDraw = null; this.selection = new Set(); this.hover = null; this.markers = [];   // MW.64: a print never carries the fit check's zones
    this.noContext = true;   // MW.585: nor the site's roads
    const grid = this.gridUnit; this.gridUnit = 1e12;
    this.draw();
    const pxPerMm = this.scale;
    this.gridUnit = grid; this.noContext = false;
    Object.assign(this, { cx: keep.cx, cy: keep.cy, scale: keep.scale, w: keep.w, h2: keep.h2, dpr: keep.dpr, ctx: keep.ctx, overlay: keep.overlay, selection: keep.sel, hover: keep.hover, markers: keep.markers, fitZones: keep.fz, fitGhost: keep.fg, fitRoute: keep.fr, livingDraw: keep.ld });
    this.render();
    return { canvas: c, pxPerMm };
  }
  destroy() { this.ro.disconnect(); }
}

function inLoop(x, y, l) {
  let inside = false;
  for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) {
    const xi = l[i], yi = l[i + 1], xj = l[j], yj = l[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segD(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
function near(x, y, poly, tol) {
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (segD(x, y, a[0], a[1], b[0], b[1]) <= tol) return true; }
  return false;
}

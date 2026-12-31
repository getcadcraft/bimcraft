/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — layer names, linetype names and file-format text: what CAD programs show, not the app's words. */
/**
 * plan-cad.js — BimCraft's drawings as DWG and DXF, at true size (SU.1994: "add DXF export of sheets and views, with layers kept
 * and text and dimensions as native entities, and DWG"). DOM-free: model-ui.js (the plan's Save as DWG or DXF), res-ui.js (the
 * drawing set's) and plan-export.js (headless, `cadcraft plot model.ifc plan.dwg`) use it; bin/test-plan-cad.mjs checks it.
 *
 *   planCad(scene, { units, ratio, kindOf })       → model     one plan: the scene the plan view and its PDF draw (model-ui.js)
 *   setCad(input, { units, planRatio, title })     → model     a drawing set's plans, elevations and sections (res-ui.js setInput)
 *   cadFile(model, format, setup)                  → { bytes, ext, mime, report }   format 'dwg' (AutoCAD 2018) | 'dwg2013' |
 *                                                    'dwg2010' | 'dwg2007' | 'dwg2004' | 'dwg2000' | 'dxf' (DXF 2000)
 *   CAD_FORMATS · CAD_LAYERS
 *   setup (MW.658, export-setups.js): an office's layer names, colours and weights; none = CAD_LAYERS
 *   MW.707: planCad / setCad also take { setup } (the hatch names it writes) and the shared-coordinates frame: planCad
 *   { frame }, setCad { frameOf: (plan) → frame | null }; cadFile applies the rest of the setup.
 *
 * What is written: the same drawing the plan PDF and the sheets draw (model-pdf.js planPdf, res-sheets.js planItems / viewItems),
 * in the model's own place, in millimetres (inches for a feet-and-inches model), one layer per kind of line (CAD_LAYERS, with
 * colour, lineweight and linetype), solid fills as solid HATCH, door swings as real arcs, text as TEXT (Arial; Arial Bold for room
 * names and grid tags) at the height it prints at on paper times the scale, and dimensions as real aligned DIMENSIONs (their
 * points, the text BimCraft shows, the unnamed *D block that draws them, and a Standard dimension style sized for that scale).
 * A dimension with a second unit in brackets (0.13 MU.2) takes a style Standard-alt-<unit> with the DXF alternate units set.
 * A view's pen overrides keep their colour (true colour), weight and dash. A set puts every plan in a row at the plans' own
 * coordinates (the first level where the model is), and the elevations and sections in a row under them, each titled.
 * sheetAsCad (MW.1144): a composed sheet as laid out, at paper size (title block on its own layer).
 * Not written: pictures, the white masks under door and window symbols (a CAD file has no "white"), a crop region's clip (the
 * whole view is written), the sheets' title blocks and schedules (the set PDF has them).
 */
import { turnScene, northArrow, normDeg, turnedSize, turnPt } from './plan-turn.js';   // MW.246, MW.669
import { headItems, gridEnds, gapSegments, PATTERNS } from './anno-heads.js';   // MW.698
import { placeGridHeads } from './grid-head-jog.js';   // MW.1248
import { writeDwg } from './dwg/write.js';
import { modelDxf } from './plan-dxf.js';
import { layerPrimitives, colorRgb } from './wall-plan-graphics.js';
import { linkLayerName } from './link-look.js';   // MW.622
import { cutFaceItems } from './wall-section-graphics.js';
import { noteItems } from './comforts-views.js';
import { calloutItems } from './res-sheets.js';   // MW.1486
import { penDash, penHex } from './pen-colors.js';
import { PHASE_PLAN } from './phase-pens.js';
import { phaseSceneOf } from './phase-scene.js';   // 0.15 MW.548: DWG of a phase view, the other phases pale
import { penMm, penRgb, sheetFor } from './model-pdf.js';
import { annoMm, annoPt, annoK } from './anno-scale-bim.js';
import { isMetric } from './model-units.js';
import { altStyleVars } from './dim-alt.js';   // 0.13 MU.2
import { annoItems } from './plan-annos-items.js';   // 0.12.2 FX.717
import { outsideMasks } from './drafting.js';   // MW.236
import { clipCadEntities } from './cad-clip.js';   // MW.656
import { applySetup, moveEntity } from './export-setups.js';   // MW.658, MW.707
import { patScale } from './hatch-patterns.js';
import { activeEnds, endShape, dashFor, hasDash } from './dim-ends.js';   // MW.1687

/** The formats offered: key → { version (DWG), label, ext }. 'dwg' is the default. */
export const CAD_FORMATS = {
  dwg: { version: 'AC1032', label: 'DWG (AutoCAD 2018)', ext: 'dwg' },
  dwg2013: { version: 'AC1027', label: 'DWG (AutoCAD 2013)', ext: 'dwg' },
  dwg2010: { version: 'AC1024', label: 'DWG (AutoCAD 2010)', ext: 'dwg' },
  dwg2007: { version: 'AC1021', label: 'DWG (AutoCAD 2007)', ext: 'dwg' },
  dwg2004: { version: 'AC1018', label: 'DWG (AutoCAD 2004)', ext: 'dwg' },
  dwg2000: { version: 'AC1015', label: 'DWG (AutoCAD 2000)', ext: 'dwg' },
  dxf: { version: 'AC1015', label: 'DXF (AutoCAD 2000)', ext: 'dxf' },
};

/** Layers (US National CAD Standard style names): colour (ACI), lineweight (1/100 mm), linetype. */
export const CAD_LAYERS = {
  'A-WALL': { color: 7, lw: 50, desc: 'Wall outlines' },
  'A-WALL-PATT': { color: 8, lw: 9, desc: 'Wall fills and layer hatching' },
  'A-WALL-PHAS': { color: 7, lw: 30, desc: 'Renovation phases (existing, to demolish, new)' },
  'A-PALE': { color: 9, lw: 13, desc: 'Other phases shown pale by a phase view: thin gray outlines, no fill' },
  'A-CUT': { color: 7, lw: 25, desc: 'Other cut elements: columns, slabs, stairs, furniture at the cut' },
  'A-CUT-PATT': { color: 8, lw: 9, desc: 'Fills of other cut elements' },
  'A-SUNS': { color: 8, lw: 9, desc: 'Sun shadows on the ground (solid hatch)' },
  'A-BELOW': { color: 8, lw: 13, desc: 'Seen below the cut' },
  'A-ABOVE': { color: 8, lw: 13, lt: 'HIDDEN', desc: 'Above the cut, under the view range top' },
  'A-DOOR': { color: 7, lw: 35, desc: 'Doors and their swings' },
  'A-GLAZ': { color: 7, lw: 35, desc: 'Windows' },
  'A-ROOF': { color: 7, lw: 18, desc: 'Roof edges and ridges' },
  'A-UNDR': { color: 9, lw: 13, desc: 'Another level shown under this one' },
  'A-DETL': { color: 7, lw: 25, desc: 'Drafting lines drawn in the view' },
  'A-DETL-PATT': { color: 8, lw: 9, desc: 'Drafting fills and hatches' },
  'A-GRID': { color: 8, lw: 13, lt: 'CENTER', desc: 'Grid lines' },
  'A-GRID-IDEN': { color: 7, lw: 25, desc: 'Grid bubbles and their tags' },
  'A-AREA-IDEN': { color: 7, lw: 18, desc: 'Room names, numbers and areas' },
  'A-ANNO-DIMS': { color: 7, lw: 13, desc: 'Dimensions' },
  'A-ANNO-TEXT': { color: 7, lw: 18, desc: 'Notes and labels' },
  'A-ANNO-SYMB': { color: 7, lw: 13, desc: 'Level marks, tags and other symbols on elevations and sections' },
  'A-ELEV': { color: 7, lw: 18, desc: 'Elevation and section lines seen beyond the cut' },
  'A-ELEV-GRND': { color: 7, lw: 60, desc: 'The ground line' },
  'A-ELEV-PATT': { color: 8, lw: 9, desc: 'A material\'s surface pattern on the faces an elevation or section sees' },
  'A-SECT': { color: 7, lw: 50, desc: 'Cut in a section' },
  'A-SECT-PATT': { color: 8, lw: 9, desc: 'Fills and hatches of what a section cuts' },
  'A-VIEW-TITL': { color: 7, lw: 35, desc: 'View titles in a drawing set' },
  'A-ANNO-TTLB': { color: 7, lw: 35, desc: 'A sheet\'s border, title block, fields, sheet number and revision rows (sheet as laid out)' },
  'A-SHEET-LINE': { color: 7, lw: 18, desc: 'Lines of a sheet as laid out: the views, their titles, legends and marks' },
  'A-SHEET-PATT': { color: 8, lw: 9, desc: 'Fills of a sheet as laid out' },
  'A-SHEET-TEXT': { color: 7, lw: 18, desc: 'Text of a sheet as laid out' },
};
/** A dash on paper (mm, model-pdf.js / pen-colors.js) → a linetype name; others get CC_DASH_n. */
export const KNOWN_DASH = { '2,1.2': 'HIDDEN', '5,1,0.6,1': 'CENTER', '1.5,1': 'DASHED', '2.5,1.2': 'DASHED2', '0.5,0.9': 'DOT', '1.8,1': 'DEMOLISH', '1.2,0.6': 'MEMBRANE', '4,0.8,0.6,0.8': 'LEVEL' };
const LT_OF_LAYER = { HIDDEN: [2, 1.2], CENTER: [5, 1, 0.6, 1] };
const fin = (...v) => v.every(Number.isFinite);
const grayRgb = (g) => { const v = Math.max(0, Math.min(255, Math.round(g * 255))); return (v << 16) | (v << 8) | v; };
const rgbInt = ([r, g, b]) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
const hexInt = (s) => (/^#[0-9a-f]{6}$/i.test(String(s)) ? parseInt(String(s).slice(1), 16) : null);
const lwOf = (mm) => Math.max(0, Math.round(mm * 100));
const TITLE_GAP = 12;   // paper mm under a view for its title in a set

/** MW.1687: the dimension style's end: a tick is DIMTSZ; an arrow or dot is its size (DIMASZ) and the end block (DIMBLK). */
const END_BLOCK = { arrow: '_CLOSEDFILLED', open: '_OPEN', dot: '_DOT' };
const endVars = (e) => (e.kind === 'tick' ? { DIMASZ: e.size, DIMTSZ: e.size } : { DIMASZ: e.size, DIMTSZ: 0, DIMBLK: END_BLOCK[e.kind] });
/** The end block, one unit long with its tip (or centre) at the origin and its body toward -x, as a dimension style's arrow is. */
function endBlocks(e) {
  if (e.kind === 'tick') return [];
  const own = { layer: '0', color: { index: 0 }, lineweight: -2 }, v = (x, y) => ({ x, y, z: 0 });
  const solid = (pts) => ({ ...own, type: 'HATCH', solid: true, pattern: 'SOLID', style: 0, patternType: 1, loops: [{ flags: 1, polyline: { vertices: pts.map(([x, y]) => ({ x, y })), closed: true } }] });
  const sh = endShape(e.kind, 1, [0, 0], [-1, 0], [0, 1], 1, 1);
  return [{ name: END_BLOCK[e.kind], base: v(0, 0), entities: [...sh.lines.map(([p, q]) => ({ ...own, type: 'LINE', start: v(...p), end: v(...q) })), ...sh.fills.map(solid)] }];
}

/** The model being built: entities in drawing units (mm, or inches when `units` is feet and inches), layers, linetypes, *D blocks. */
class CadOut {
  constructor({ units = 'mm', ratio = 100 } = {}) {
    this.metric = isMetric(units);
    this.u = this.metric ? 1 : 1 / 25.4;
    this.ratio = ratio;   // the scale annotations are sized for (paper mm × ratio = model mm), and LTSCALE
    this.view = ratio;    // the current view's scale (a set's elevations may differ from its plans)
    this.ox = 0; this.oy = 0;
    this.ents = []; this.blocks = []; this.layers = new Set(); this.lts = new Map(); this.nDim = 0; this.counts = {};
    this.altUnits = new Set();   // 0.13 MU.2: the second units the dimensions written so far carry
    this.bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    this.capPerPt = annoMm('text') / annoPt('text');   // a font size in points → cap height on paper (mm)
    this.hatchNames = new Map();   // MW.707: a pattern of BimCraft's → the name the setup writes it under
  }
  named(setup) { for (const h of setup?.hatches || []) this.hatchNames.set(h.from, h.to); return this; }
  hatchName(name) { return this.hatchNames.get(String(name ?? '').toUpperCase()) || null; }
  /** MW.707: what `draw` puts in, turned and moved into shared coordinates (frame: mm), with the extents to match. */
  framed(frame, draw) {
    if (!frame?.moved) return draw();
    const first = this.ents.length, blocks = this.blocks.length, before = this.bb, none = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    this.bb = { ...none };
    draw();
    const m = { angle: frame.angle, dx: frame.dx * this.u, dy: frame.dy * this.u };
    for (let i = first; i < this.ents.length; i++) this.ents[i] = moveEntity(this.ents[i], m);
    for (let i = blocks; i < this.blocks.length; i++) this.blocks[i] = { ...this.blocks[i], entities: this.blocks[i].entities.map((e) => moveEntity(e, m)) };
    const b = this.bb, c = Math.cos(m.angle), s = Math.sin(m.angle), out = { ...before };
    if (Number.isFinite(b.x0)) for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]) {
      const X = c * x - s * y + m.dx, Y = s * x + c * y + m.dy;
      out.x0 = Math.min(out.x0, X); out.x1 = Math.max(out.x1, X); out.y0 = Math.min(out.y0, Y); out.y1 = Math.max(out.y1, Y);
    }
    this.bb = out;
  }
  count(k, n = 1) { this.counts[k] = (this.counts[k] || 0) + n; }
  /** model mm (the view's own frame) → drawing units */
  pt(p) {
    const x = (p[0] + this.ox) * this.u, y = (p[1] + this.oy) * this.u;
    if (x < this.bb.x0) this.bb.x0 = x; if (x > this.bb.x1) this.bb.x1 = x; if (y < this.bb.y0) this.bb.y0 = y; if (y > this.bb.y1) this.bb.y1 = y;
    return { x, y, z: 0 };
  }
  /** paper mm at this view's scale → drawing units of length */
  paper(mm) { return mm * this.view * this.u; }
  lt(dash) {
    if (!dash?.length) return undefined;
    const key = dash.map((v) => Math.round(v * 100) / 100).join(',');
    if (!this.lts.has(key)) this.lts.set(key, KNOWN_DASH[key] || 'CC_DASH_' + (this.lts.size + 1));
    return this.lts.get(key);
  }
  base(layer, o = {}) {
    this.layers.add(layer);
    const e = { layer, color: o.rgb != null ? { rgb: o.rgb } : o.index != null ? { index: o.index } : { index: 256 }, lineweight: o.lw != null ? lwOf(o.lw) : -1 };
    const lt = this.lt(o.dash);
    if (lt) e.linetype = lt;
    if (this.view !== this.ratio) e.ltscale = this.view / this.ratio;
    return e;
  }
  push(e) { this.ents.push(e); this.count(e.type); return e; }
  line(a, b, layer, o) { if (!fin(a?.[0], a?.[1], b?.[0], b?.[1])) return; this.push({ ...this.base(layer, o), type: 'LINE', start: this.pt(a), end: this.pt(b) }); }
  segs(flat, layer, o) { for (let i = 0; i + 3 < (flat?.length || 0); i += 4) this.line([flat[i], flat[i + 1]], [flat[i + 2], flat[i + 3]], layer, o); }
  poly(pts, closed, layer, o) {
    const p = (pts || []).filter((q) => fin(q?.[0], q?.[1]));
    if (p.length > 2 && closed && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-6) p.pop();
    if (p.length < 2) return;
    if (p.length === 2 && !closed) return this.line(p[0], p[1], layer, o);
    // 0.15 MW.562: o.bulges = a bulge per edge (corner i to the next), only when no point was dropped above, so the list still lines up
    const bl = Array.isArray(o?.bulges) && o.bulges.length === (pts || []).length && p.length === pts.length ? o.bulges : null;
    this.push({ ...this.base(layer, o), type: 'LWPOLYLINE', vertices: p.map((q, i) => { const v = this.pt(q); return { x: v.x, y: v.y, bulge: bl && Number.isFinite(bl[i]) ? bl[i] : 0 }; }), closed: !!closed, elevation: 0 });
  }
  arc(c, r, a0, a1, layer, o) {
    if (!fin(c?.[0], c?.[1], r, a0, a1) || !(r > 0)) return;
    const base = { ...this.base(layer, o), center: this.pt(c), radius: r * this.u };
    if (Math.abs(a1 - a0) >= 2 * Math.PI - 1e-9) return this.push({ ...base, type: 'CIRCLE' });
    const [s, e] = a1 >= a0 ? [a0, a1] : [a1, a0];   // DXF arcs run counter-clockwise from start to end: the same points either way
    this.push({ ...base, type: 'ARC', startAngle: s, endAngle: e });
  }
  /** MW.660: a clamped B-spline (drafting-spline.js) as a true SPLINE; `fit` = the points a through-points one passes through. */
  spline({ degree, knots, ctrl, fit = [], closed }, layer, o) {
    if (!ctrl?.length || ctrl.some((q) => !fin(q[0], q[1]))) return;
    this.push({ ...this.base(layer, o), type: 'SPLINE', degree, flags: (closed ? 1 : 0) | 8, knots: [...knots], control: ctrl.map((q) => this.pt(q)), fit: fit.map((q) => this.pt(q)) });
  }
  circle(c, r, layer, o) { if (fin(c?.[0], c?.[1], r) && r > 0) this.push({ ...this.base(layer, o), type: 'CIRCLE', center: this.pt(c), radius: r * this.u }); }
  /** text: hPaper = its cap height on paper (mm); align left | center | right; va baseline | middle */
  text(s, p, hPaper, layer, { rot = 0, align = 'center', va = 'baseline', bold = false, rgb = null } = {}) {
    const value = String(s ?? '');
    if (!value.trim() || !fin(p?.[0], p?.[1]) || !(hPaper > 0)) return;
    const at = this.pt(p), ha = align === 'left' ? 0 : align === 'right' ? 2 : 1, v = va === 'middle' ? 2 : 0;
    this.push({ ...this.base(layer, rgb != null ? { rgb } : {}), type: 'TEXT', insert: at, align: ha || v ? at : undefined, hAlign: ha, vAlign: v,
      height: this.paper(hPaper), rotation: rot || 0, widthFactor: 1, value, style: bold ? 'Bold' : 'Standard' });
  }
  hatch(loops, layer, o) {
    const ls = (loops || []).map((l) => (l || []).filter((q) => fin(q?.[0], q?.[1]))).filter((l) => l.length >= 3);
    if (!ls.length) return;
    this.push({ ...this.base(layer, o), type: 'HATCH', solid: true, pattern: 'SOLID', style: 0, patternType: 1,
      loops: ls.map((l) => ({ flags: 1, polyline: { vertices: l.map((q) => { const v = this.pt(q); return { x: v.x, y: v.y }; }), closed: true } })) });
  }
  /** MW.706: a region whose pattern was placed, as a real pattern HATCH: the pattern's angle and scale, its line families where
   *  they stand, and its start point as the hatch's origin (CadCraft's xdata). `at` = drafting.js draftingItem().place. */
  patternHatch(loops, layer, o, at) {
    const ls = (loops || []).map((l) => (l || []).filter((q) => fin(q?.[0], q?.[1]))).filter((l) => l.length >= 3);
    if (!ls.length) return;
    const xy = (p) => { const v = this.pt(p); return { x: v.x, y: v.y }; };
    const lines = at.families.map((f) => {
      const a = (f.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      return { angle: a, base: xy([f.x, f.y]), offset: { x: (f.dx * c - f.dy * s) * this.u, y: (f.dx * s + f.dy * c) * this.u }, dashes: (f.dashes || []).map((v) => v * this.u) };
    });
    const origin = { x: (at.origin[0] + this.ox) * this.u, y: (at.origin[1] + this.oy) * this.u };
    this.push({ ...this.base(layer, o), type: 'HATCH', solid: false, pattern: this.hatchName(at.name) || String(at.name).toUpperCase().slice(0, 31), style: 0, patternType: 2,
      angle: (at.angle * Math.PI) / 180, scale: at.scale, lines, xdata: { CADCRAFT: [[1000, 'CCHORG:' + origin.x + ',' + origin.y]] },
      loops: ls.map((l) => ({ flags: 1, polyline: { vertices: l.map(xy), closed: true } })) });
  }
  /**
   * An aligned dimension: a, b the measured points (model mm), off how far the dimension line sits from them (model mm, to the
   * left of a→b), witnesses the points its extension lines start from (default a, b), text what BimCraft shows, hPaper its height.
   * Written as DIMENSION + its *D block, drawn as the plan PDF draws it: line, extension lines (0.8 mm gap, 1.5 mm past), 45°
   * ticks, the text 0.8 mm above the line. alt: the second unit the text carries in brackets (0.13 MU.2), which picks its style.
   */
  dim({ a, b, off = 0, witnesses = null, text = '', alt = '' }, layer, hPaper, o = {}) {
    if (!fin(a?.[0], a?.[1], b?.[0], b?.[1])) return;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) return;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]];
    const A = [a[0] + n[0] * off, a[1] + n[1] * off], B = [b[0] + n[0] * off, b[1] + n[1] * off];
    const mm = (v) => v * this.view;   // paper mm → model mm at this view's scale
    const name = '*D' + ++this.nDim;
    const own = { layer: '0', color: { index: 0 }, lineweight: -2 };
    const be = [];
    const L2 = (p, q) => be.push({ ...own, type: 'LINE', start: this.pt(p), end: this.pt(q) });
    L2(A, B);
    for (const [i, q] of [A, B].entries()) {
      const src = witnesses?.[i] || (i ? b : a), d = Math.hypot(q[0] - src[0], q[1] - src[1]);
      if (d < 0.001) continue;
      const dir = [(q[0] - src[0]) / d, (q[1] - src[1]) / d], gap = Math.min(mm(0.8), d / 2);
      L2([src[0] + dir[0] * gap, src[1] + dir[1] * gap], [q[0] + dir[0] * mm(1.5), q[1] + dir[1] * mm(1.5)]);
    }
    const ends = activeEnds();   // MW.1687: the project's dimension end; filled ones are solid hatches in the *D block
    for (const [i, q] of [A, B].entries()) {
      const sh = endShape(ends.kind, ends.size, q, u, n, i ? -1 : 1, this.view);
      for (const l of sh.lines) L2(l[0], l[1]);
      for (const poly of sh.fills) be.push(this.solid([poly], own));
    }
    let rot = Math.atan2(u[1], u[0]);
    if (rot > Math.PI / 2 + 1e-9 || rot <= -Math.PI / 2) rot += Math.PI;
    const up = [-Math.sin(rot), Math.cos(rot)], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const base = [mid[0] + up[0] * mm(0.8), mid[1] + up[1] * mm(0.8)], middle = [base[0] + up[0] * mm(hPaper / 2), base[1] + up[1] * mm(hPaper / 2)];
    const label = String(text ?? '');
    if (label.trim()) { const at = this.pt(base); be.push({ ...own, type: 'TEXT', insert: at, align: at, hAlign: 1, vAlign: 0, height: this.paper(hPaper), rotation: rot, widthFactor: 1, value: label, style: 'Standard' }); }
    this.blocks.push({ name, base: { x: 0, y: 0, z: 0 }, entities: be });
    if (alt) this.altUnits.add(alt);
    this.push({ ...this.base(layer, o), type: 'DIMENSION', dimType: 1, flags: 1 | 32 | 128, block: name, style: alt ? 'Standard-alt-' + alt : 'Standard', attach: 5,
      defPoint: this.pt(B), textMid: this.pt(middle), xline1: this.pt(a), xline2: this.pt(b), measurement: L * this.u, text: label, textRotation: rot });
  }
  /** A solid hatch as a block entity (MW.1687). */
  solid(loops, own) {
    return { ...own, type: 'HATCH', solid: true, pattern: 'SOLID', style: 0, patternType: 1,
      loops: loops.map((l) => ({ flags: 1, polyline: { vertices: l.map((q) => { const v = this.pt(q); return { x: v.x, y: v.y }; }), closed: true } })) };
  }
  /** a sheet item (res-sheets.js: line / fill / text in paper mm, P = p → p / ratio) → entities on `layer` (text on `textLayer`) */
  item(it, layer, textLayer = layer) {
    const back = (q) => [q[0] * this.view, q[1] * this.view];
    if (it.t === 'line') {
      const pts = it.pts.map(back), closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6;
      return this.poly(pts, closed, layer, { lw: it.w, dash: it.dash, rgb: hexInt(it.color) ?? (it.g > 0 ? grayRgb(it.g) : null) });
    }
    if (it.t === 'fill') return it.g >= 0.999 && !it.color ? this.count('white') : this.hatch(it.polys.map((p) => p.map(back)), layer, { rgb: hexInt(it.color) ?? grayRgb(it.g ?? 0) });
    if (it.t === 'text') return this.text(it.s, back([it.x, it.y]), (it.size || annoPt('text')) * this.capPerPt, textLayer, { rot: it.rot || 0, align: it.align || 'center', bold: !!it.bold, rgb: hexInt(it.color) ?? (it.g > 0 ? grayRgb(it.g) : null) });
    if (it.t === 'image') return this.count('pictures');
  }
  /** the grid bubble of model-pdf.js: a circle of 3.5 mm (paper) beyond the end, its tag inside */
  bubble(c, tag) {
    const r = 3.5 * annoK('grid');
    this.circle(c, this.view * r, 'A-GRID-IDEN');
    this.text(tag, c, annoMm('grid'), 'A-GRID-IDEN', { va: 'middle', bold: true });
  }
  /** → the cc-dwg model */
  model({ title = '' } = {}) {
    const lts = [...this.lts.entries()].map(([key, name]) => {
      const d = key.split(',').map(Number), elements = d.map((v, i) => ({ length: i % 2 ? -v : v }));
      return { name, description: name, patternLength: d.reduce((s, v) => s + v, 0), elements };
    });
    for (const [name, d] of Object.entries(LT_OF_LAYER)) if (![...this.lts.values()].includes(name) && [...this.layers].some((l) => CAD_LAYERS[l]?.lt === name)) lts.push({ name, description: name, patternLength: d.reduce((s, v) => s + v, 0), elements: d.map((v, i) => ({ length: i % 2 ? -v : v })) });
    const layers = [{ name: '0', color: { index: 7 }, lineweight: -3, plot: true }, ...[...this.layers].filter((n) => n !== '0').sort().map((name) => {
      const L = CAD_LAYERS[name] || { color: 7, lw: 25 };
      return { name, color: { index: L.color }, lineweight: L.lw, linetype: L.lt || 'Continuous', plot: true };
    })];
    const R = this.ratio * this.u;
    const ok = Number.isFinite(this.bb.x0);
    const dimVars = { DIMSCALE: R, DIMTXT: annoMm('dimension'), ...endVars(activeEnds()), DIMEXO: 0.8, DIMEXE: 1.5, DIMGAP: 0.8, DIMTAD: 1, DIMTIH: 0, DIMTOH: 0, DIMLUNIT: this.metric ? 2 : 4, DIMDEC: this.metric ? 0 : 4, DIMZIN: this.metric ? 8 : 3 };
    return {
      version: 'AC1032', codepage: 'ANSI_1252',
      header: {
        INSUNITS: this.metric ? 4 : 1, MEASUREMENT: this.metric ? 1 : 0, LUNITS: this.metric ? 2 : 4, LUPREC: this.metric ? 0 : 4, LTSCALE: R,
        ...(ok ? { EXTMIN: { x: this.bb.x0, y: this.bb.y0, z: 0 }, EXTMAX: { x: this.bb.x1, y: this.bb.y1, z: 0 } } : {}),
        ...(title ? { PROJECTNAME: title } : {}),
      },
      tables: {
        layers, linetypes: lts,
        styles: [{ name: 'Standard', font: 'arial.ttf', height: 0, widthFactor: 1 }, { name: 'Bold', font: 'arialbd.ttf', height: 0, widthFactor: 1 }],
        dimstyles: [{ name: 'Standard', vars: dimVars }, ...[...this.altUnits].sort().map((alt) => ({ name: 'Standard-alt-' + alt, vars: { ...dimVars, ...altStyleVars(alt, 1 / this.u) } }))],
      },
      blocks: [{ name: '*Model_Space', entities: this.ents }, { name: '*Paper_Space', entities: [] }, ...this.blocks, ...endBlocks(activeEnds())],
      layouts: [], objects: [],
      report: { counts: this.counts },
    };
  }
}

/** MW.698: a grid line on A-GRID; a grid type gives it its own pattern, color and middle gap. */
function gridLine(out, a, b, style) {
  if (!style) return out.line(a, b, 'A-GRID', hasDash('grid') ? { dash: dashFor('grid') } : undefined);   // MW.1687
  const dash = PATTERNS[style.pattern], color = hexInt(style.color);
  for (const [p, q] of gapSegments(a, b, style.gap * out.view)) {
    out.line(p, q, 'A-GRID', { dash, rgb: color });
    if (!dash && out.ents.length) out.ents[out.ents.length - 1].linetype = 'Continuous';
  }
}
/** MW.698: a head at a line end (drawing units): its items are made in paper mm, which CadOut.item reads. */
function cadHead(out, head, at, dir, fields, o) {
  for (const it of headItems(head, [at[0] / out.view, at[1] / out.view], dir, fields, o)) out.item(it, 'A-GRID-IDEN', 'A-GRID-IDEN');
}

/** MW.707: the wall layers whose cut fill the setup names: written as one real HATCH each instead of loose strokes. */
function namedLayers(out, layers, drawn = (l) => l.hatch.length > 0, turn = 0) {
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
  if (!out.hatchNames.size) return [];
  const own = { diagonal: 'DIAGONAL', crosshatch: 'CROSS' };
  return layers.map((layer) => {
    const name = String(layer.fill).startsWith('pat:') ? layer.fill.slice(4) : own[layer.fill];
    if (!out.hatchName(name) || !layer.polys.length || !drawn(layer)) return null;
    const k = layer.patternLines ? layer.patternScale || patScale(layer.patternLines, out.view) : layer.patternScale || out.view / 75;
    const gap = (angle) => ({ angle, x: 0, y: 0, dx: 0, dy: 150 * k, dashes: [] });
    const families = layer.patternLines ? layer.patternLines.map((f) => ({ angle: f.angle, x: f.x * k, y: f.y * k, dx: f.dx * k, dy: f.dy * k, dashes: (f.dashes || []).map((v) => v * k) }))
      : layer.fill === 'crosshatch' ? [gap(45), gap(135)] : [gap(45)];
    const turned = turn ? families.map((f) => ({ ...f, angle: f.angle + turn, x: c * f.x - s * f.y, y: s * f.x + c * f.y })) : families;
    return { layer, at: { name, angle: turn, origin: [0, 0], scale: k, families: turned } };
  }).filter(Boolean);
}

/** A drafting region's pattern as it is to be written as a real hatch: placed by its owner, or named by the setup. */
const patternAt = (out, d) => d.place || (d.plain && out.hatchName(d.plain.name) ? d.plain : null);

/** One plan into `out`, as model-pdf.js planPdf draws it. kindOf(guid) → 'door' | 'window' | null names a symbol's layer. */
/** 0.15 MW.548: a plan that carries a phase view (the Phases section's, or its view template's) is drawn through it, once. */
function phasedScene(scene) {
  const p = scene?.phaseApplied ? null : scene?.screenPhase || (scene?.phaseView ? { view: scene.phaseView, pale: scene.phasePale } : null);
  return p ? phaseSceneOf(scene, p.view, { pale: p.pale === true }) : scene;
}
const PALE = { lw: 0.13, rgb: 0xbfbfbf };
function drawPlan(out, scene, { kindOf = null } = {}) {
  const sc = turnScene(phasedScene(scene)) || {};   // 0.15 MW.548: the phase view first; MW.246: the file holds the turned geometry, as seen
  const first = out.ents.length, before = { ...out.bb };
  drawPlanAll(out, sc, kindOf);
  // MW.656: a dependent view carries only what its crop takes in
  if (sc.depCrop && sc.crop) {
    const a = out.pt([sc.crop[0], sc.crop[1]]), b = out.pt([sc.crop[2], sc.crop[3]]), rect = [a.x, a.y, b.x, b.y];
    const kept = clipCadEntities(out.ents.slice(first), rect);
    out.ents.length = first;
    for (const e of kept) out.ents.push(e);
    out.bb = { x0: Math.min(before.x0, a.x), y0: Math.min(before.y0, a.y), x1: Math.max(before.x1, b.x), y1: Math.max(before.y1, b.y) };
  }
}
function drawPlanAll(out, sc, kindOf) {
  const pen = (p, w0) => (p ? { lw: p.w ? penMm(p.w) : w0, rgb: p.color ? rgbInt(penRgb(p.color)) : null, dash: penDash(p.dash) } : { lw: w0 });
  if (sc.underlay?.segs?.length) out.segs(sc.underlay.segs, 'A-UNDR', { lw: 0.13 });
  const gridAt = placeGridHeads(sc.grids, out.view, { radius: 3.5 * annoK('grid'), crop: sc.crop || null });   // MW.1248: out.view = plan mm per paper mm
  for (const [i, x] of (sc.grids || []).entries()) {
    const at = gridAt[i];
    gridLine(out, at.a, at.b, x.style);
    for (const [p, q] of [[at.a, at.start], [at.b, at.end]]) if (q) gridLine(out, p, q, x.style && { ...x.style, gap: 0 });
  }
  if (sc.sunShadow?.pieces?.length) { const g = Math.round(255 * (1 - sc.sunShadow.tone / 100)); for (const loops of sc.sunShadow.merged ? [sc.sunShadow.pieces] : sc.sunShadow.pieces.map((pc) => [pc])) out.hatch(loops, 'A-SUNS', { rgb: (g << 16) | (g << 8) | g }); }   // MW.320: the shadow as a solid hatch on its own layer (its outlines with their holes), under the walls
  for (const b of sc.below || []) {   // MW.622: a linked model is on layers of its own, with its look's weights and colors
    if (b.link) out.segs(b.segs, linkLayerName(b.link.name, b.link.kind), { lw: b.ll?.mm ?? 0.13, rgb: b.ll?.pale ? 0xbfbfbf : /^#[0-9a-f]{6}$/i.test(b.ll?.color || '') ? parseInt(b.ll.color.slice(1), 16) : null });
    else out.segs(b.segs, 'A-BELOW');
  }
  for (const b of sc.above || []) out.segs(b.segs, 'A-ABOVE', hasDash('above') ? { dash: dashFor('above') } : undefined);
  for (const c of sc.cut || []) {
    if (c.loops?.length) out.hatch(c.loops.map((l) => { const p = []; for (let i = 0; i + 1 < l.length; i += 2) p.push([l[i], l[i + 1]]); return p; }), 'A-CUT-PATT', { rgb: grayRgb(0.75) });
    out.segs(c.segs, 'A-CUT', c.pen ? pen(c.pen, 0.25) : {});
  }
  for (const w of sc.walls || []) {
    if (w.pale) { for (const p of w.pieces || [w.poly]) if (p?.length) out.poly(p, true, 'A-PALE', PALE); continue; }   // 0.15 MW.548: another phase, pale: the thin gray outline
    const named = w.layers ? namedLayers(out, w.layers, undefined, sc.turned || 0) : [];
    if (w.layers) for (const it of layerPrimitives(named.length ? { ...w, layers: w.layers.map((l) => (named.some((n) => n.layer === l) ? { ...l, hatch: [] } : l)) } : w)) {
      if (it.t === 'fill') out.hatch(it.polys, 'A-WALL-PATT', { rgb: rgbInt(colorRgb(it.color)) });
      else out.poly(it.pts, false, 'A-WALL-PATT', { lw: it.w, dash: it.dash, rgb: rgbInt(colorRgb(it.color)) });
    }
    for (const n of named) out.patternHatch(n.layer.polys, 'A-WALL-PATT', { lw: 0.1, rgb: rgbInt(colorRgb(n.layer.fillColor)) }, n.at);
    for (const p of w.pieces || [w.poly]) {
      if (!p?.length) continue;
      if (!w.layers) out.hatch([p], 'A-WALL-PATT', { rgb: grayRgb(0.55) });
      if (!sc.wallEdges) out.poly(p, true, 'A-WALL');
    }
    for (const p of w.joinFill || []) if (!w.layers) out.hatch([p], 'A-WALL-PATT', { rgb: grayRgb(0.55) });   // MW.1531: a joined element of the wall's material
  }
  for (const p of sc.wallEdges || []) out.poly(p, p.length > 2, 'A-WALL');
  for (const w of sc.walls || []) {
    const ph = w.phase && PHASE_PLAN[w.phase];
    if (ph) for (const p of w.pieces || [w.poly]) if (p?.length) out.poly(p, true, 'A-WALL-PHAS', { lw: ph.mm, dash: ph.mmDash && dashFor('demolish', ph.mmDash), rgb: rgbInt(ph.rgb) });
    if (w.pen) for (const p of w.pieces || [w.poly]) if (p?.length) out.poly(p, true, 'A-WALL', pen(w.pen, 0.5));
  }
  for (const s of sc.symbols || []) {
    if (s.pale) { for (const l of [...(s.lines || []), ...(s.thin || [])]) out.segs(l, 'A-PALE', PALE); continue; }   // 0.15 MW.548
    const k = s.guid && kindOf ? kindOf(s.guid) : null;
    const layer = s.matchline ? 'A-ANNO-SYMB' : s.tagFrame ? 'A-AREA-IDEN' : k === 'door' ? 'A-DOOR' : k === 'window' ? 'A-GLAZ' : s.guid ? 'A-DOOR' : 'A-ROOF';   // MW.656: match lines
    const o = { lw: s.lw ? penMm(s.lw) : undefined, rgb: s.color ? rgbInt(penRgb(s.color)) : null, ...(s.demo ? { dash: dashFor('demolish', PHASE_PLAN.demolish.mmDash) } : {}) };   // 0.15 MW.548: comes out, dashed
    if (s.fill?.length) out.count('white', s.fill.length);
    for (const l of s.lines || []) out.segs(l, layer, o);
    for (const a of s.arcs || []) out.arc(a.c, a.r, a.a0, a.a1, layer, { lw: 0.18 });
    for (const l of s.thin || []) out.segs(l, layer, { lw: 0.18 });
    for (const l of s.dashed || []) out.segs(l, layer, { lw: 0.18, dash: dashFor('hidden', [1.5, 1]) });
    if (s.printText) for (const tx of s.texts || []) out.text(tx.text, tx.p, tx.h / out.view, 'A-AREA-IDEN', { rot: (tx.rot || 0) * Math.PI / 180, va: 'middle' });   // MW.564: a room or area tag's words
  }
  let solidUnder = false;
  for (const [i, whole] of (sc.drafting || []).entries()) {
    // MW.236: what a later masking region covers is cut out of the lines; a white fill is written only where there is something solid
    // or a model for it to cover (a drafting view of lines and hatch needs none)
    const d = outsideMasks(sc.drafting, i);
    if (whole.mask && (solidUnder || !sc.draftingView)) out.hatch(whole.rings, 'A-DETL-MASK', { rgb: 0xffffff });
    if (whole.solid) solidUnder = true;
    const rgb = d.pen?.color ? rgbInt(penRgb(d.pen.color)) : null;
    if (d.solid && d.rings) out.hatch(d.rings, 'A-DETL-PATT', { rgb: rgb ?? grayRgb(0.6) });
    if (d === whole && patternAt(out, d)) out.patternHatch(d.rings, 'A-DETL-PATT', { lw: 0.13, rgb }, patternAt(out, d));   // MW.706 (under a mask: its cut strokes, as before)
    else if (d.segs?.length) out.segs(d.segs, d.kind === 'hatch' ? 'A-DETL-PATT' : 'A-DETL', { lw: 0.13, rgb });
    if (d === whole && d.arc) { out.arc(d.arc.c, d.arc.r, d.arc.a0, d.arc.a1, 'A-DETL', { lw: d.pen?.w ? penMm(d.pen.w) : 0.25, rgb }); continue; }   // MW.562: a true ARC / CIRCLE (a masking region over it cuts the chords instead)
    if (d === whole && d.spline && !sc.depCrop) { out.spline(d.spline, 'A-DETL', { lw: d.pen?.w ? penMm(d.pen.w) : 0.25, rgb, dash: penDash(d.pen?.dash) }); continue; }   // MW.660 (a dependent view's crop cuts chords instead)
    if (!d.noEdge && d === whole && d.arcEdge && !sc.depCrop) { out.poly(d.arcEdge.corners, true, d.kind === 'hatch' ? 'A-DETL-PATT' : 'A-DETL', { lw: d.pen?.w ? penMm(d.pen.w) : d.kind === 'hatch' ? 0.18 : 0.25, rgb, dash: penDash(d.pen?.dash), bulges: d.arcEdge.bulges }); for (const l of (d.lines || []).slice(1)) if (l.length > 1) out.poly(l, !!d.closed, d.kind === 'hatch' ? 'A-DETL-PATT' : 'A-DETL', { lw: d.pen?.w ? penMm(d.pen.w) : 0.18, rgb, dash: penDash(d.pen?.dash) }); continue; }   // 0.15 MW.562: an arc edge stays a true arc (the holes, if any, are plain)
    if (!d.noEdge) for (const l of d.lines || []) if (l.length > 1) out.poly(l, !!d.closed, d.kind === 'hatch' ? 'A-DETL-PATT' : 'A-DETL', { lw: d.pen?.w ? penMm(d.pen.w) : d.kind === 'hatch' ? 0.18 : 0.25, rgb, dash: penDash(d.pen?.dash) });
  }
  for (const lb of sc.labels || []) out.text(lb.text, lb.p, annoMm('text'), 'A-ANNO-TEXT', { rot: (lb.rot || 0) * Math.PI / 180 });
  for (const d of sc.dims || []) {
    // offMm: paper mm; offPx: a set distance on screen, about 0.3 mm of paper each, as res-sheets.js planItems prints it (grid spacing dimensions)
    const off = d.offMm !== undefined ? d.offMm * out.view : d.offPx !== undefined ? d.offPx * 0.3 * out.view : d.off || 0;
    out.dim({ a: d.a, b: d.b, off, witnesses: d.witnesses, text: d.text, alt: d.alt }, 'A-ANNO-DIMS', annoMm('dimension'), d.pen?.color ? { rgb: rgbInt(penRgb(d.pen.color)) } : {});
  }
  for (const a of (sc.annos || []).filter((x) => !x.noprint)) { const k = 1 / out.view; for (const it of annoItems(a.prims, (p) => [p[0] * k, p[1] * k], k)) out.item(it, 'A-ANNO-DIMS', 'A-ANNO-TEXT'); }   // 0.12.2 FX.717: angular dimensions, spot levels, text, leaders
  for (const r of sc.rooms || []) {
    if (!r.at || !r.label) continue;
    r.label.forEach((s, i) => out.text(s, [r.at[0], r.at[1] - out.view * (i - (r.label.length - 1) / 2) * 3.4 * annoK('room')], i ? annoMm('tag') : annoMm('room'), 'A-AREA-IDEN', { bold: !i }));
  }
  for (const [i, x] of (sc.grids || []).entries()) {
    const moved = gridAt[i];
    if (!x.tag) continue;
    const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1, u = [(x.b[0] - x.a[0]) / L, (x.b[1] - x.a[1]) / L], R = out.view * 3.5 * annoK('grid');
    const ends = gridEnds(x);
    for (const [head, at, s] of [[ends.start, moved.start || x.a, -1], [ends.end, moved.end || x.b, 1]]) {
      const d = [u[0] * s, u[1] * s];
      if (head === 'builtin') out.bubble([at[0] + d[0] * R, at[1] + d[1] * R], x.tag);
      else if (head) cadHead(out, head, at, d, { Label: x.tag }, { color: x.style?.color });
    }
  }
  for (const h of sc.heads || []) cadHead(out, h.head, h.at, h.dir, h.fields, { centered: h.centered });   // MW.698: section heads
  // MW.246: the north mark of a turned view, above its top right corner, sized for the view's scale
  if (sc.north) {
    const bb = sheetFor(sc).bb, A = northArrow(sc.north), R = out.view * 5, cx = bb.x1 - R * 2, cy = bb.y1 + R * 2, at = ([x, y]) => [cx + x * R, cy + y * R];
    out.poly(A.shaft.map(at), false, 'A-ANNO-TEXT');
    out.poly(A.head.map(at), true, 'A-ANNO-TEXT');
    out.text('N', at(A.letter), annoMm('title'), 'A-ANNO-TEXT', { va: 'middle', bold: true });
  }
  if (sc.crop && !sc.depCrop) out.count('crop');
}

/** One elevation or section view (res-views.js projectView + notes) into `out`, as res-sheets.js viewItems draws it. */
function drawView(out, view) {
  const k = 1 / out.view, P = (p) => [p[0] * k, p[1] * k];
  // 0.15 MW.548 (and MW.623): other phases pale, what comes out dashed in the demolition pen
  for (const l of view.fadedLines || []) out.line([l[0], l[1]], [l[2], l[3]], 'A-PALE', PALE);
  const loopsOf = (lp) => (Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]));
  for (const c of view.fadedCuts || []) for (const lp of c.loops || []) { const q = loopsOf(lp); if (q.length > 2) out.poly(q, true, 'A-PALE', PALE); }
  for (const l of view.demoLines || []) out.line([l[0], l[1]], [l[2], l[3]], 'A-WALL-PHAS', { lw: PHASE_PLAN.demolish.mm, dash: dashFor('demolish', PHASE_PLAN.demolish.mmDash), rgb: rgbInt(PHASE_PLAN.demolish.rgb) });
  for (const c of view.demoCuts || []) for (const lp of c.loops || []) { const q = loopsOf(lp); if (q.length > 2) out.poly(q, true, 'A-WALL-PHAS', { lw: PHASE_PLAN.demolish.mm, dash: dashFor('demolish', PHASE_PLAN.demolish.mmDash), rgb: rgbInt(PHASE_PLAN.demolish.rgb) }); }
  for (const l of view.lines || []) out.line([l[0], l[1]], [l[2], l[3]], 'A-ELEV', l[5] === undefined ? {} : { rgb: grayRgb(1 - l[5]) });   // MW.685: a cued line has its grey as its own color
  // MW.706: surface patterns: a face square to the view is a real pattern HATCH with its base point and angle, any other face its strokes
  for (const sp of view.surfaces || []) {
    const rgb = /^#[0-9a-f]{6}$/i.test(sp.color || '') ? parseInt(sp.color.slice(1), 16) : null;
    if (sp.place && sp.loops.length) out.patternHatch(sp.loops, 'A-ELEV-PATT', { lw: 0.1, rgb }, sp.place);
    else out.segs(sp.segs, 'A-ELEV-PATT', { lw: 0.1, rgb });
  }
  for (const c of view.cuts || []) {
    const named = c.layers && c.detail === 'fine' ? namedLayers(out, c.layers, () => true) : [];
    const plain = named.length ? { ...c, layers: c.layers.map((l) => (named.some((n) => n.layer === l) ? { ...l, fill: 'solid', patternLines: undefined, hatch: [] } : l)) } : c;
    for (const it of cutFaceItems(plain, P, out.view)) out.item(it, it.t === 'fill' || (it.w ?? 0.5) < 0.3 ? 'A-SECT-PATT' : 'A-SECT');
    for (const n of named) out.patternHatch(n.layer.polys, 'A-SECT-PATT', { lw: 0.1, rgb: hexInt(n.layer.fillColor) }, n.at);
  }
  // MW.622: linked models, each on layers of its own (LINK-<name>-<kind>) with the look's weights and colors
  const lg = (g) => ({ lw: g.mm ?? (g.pale ? 0.13 : 0.18), rgb: g.pale ? 0xbfbfbf : /^#[0-9a-f]{6}$/i.test(g.color || '') ? parseInt(g.color.slice(1), 16) : null });
  for (const g of view.linkLines || []) for (const l of g.lines) out.line([l[0], l[1]], [l[2], l[3]], linkLayerName(g.name, g.kind), lg(g));
  for (const g of view.linkCuts || []) for (const lp of g.loops) { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); if (q.length > 2) out.poly(q, true, linkLayerName(g.name, g.kind), { ...lg(g), lw: g.mm ?? 0.35 }); }
  const b = view.bounds;
  if (b) for (const g of view.grids || []) {
    if (g.x < b.x0 - 1 || g.x > b.x1 + 1) continue;
    const hi = [g.x, Math.min(b.y1 + 600, g.y1 ?? Infinity)];   // MW.701: a grid shown in a scope box stops at its levels
    gridLine(out, [g.x, Math.max(b.y0 - 300, g.y0 ?? -Infinity)], hi, g.style);
    const top = g.style ? (g.style.end !== 'none' ? g.style.end : g.style.start) : 'builtin';   // MW.698
    if (g.tag && top === 'builtin') out.bubble([hi[0], hi[1] + out.view * 3.5 * annoK('grid')], g.tag);
    else if (top !== 'none' && top !== 'builtin') cadHead(out, top, hi, [0, 1], { Label: g.tag }, { color: g.style.color });
  }
  const groundY = view.groundY ?? b?.y0;
  if (b && !view.ground && groundY >= b.y0 && groundY <= b.y1) out.line([b.x0 - 450, groundY], [b.x1 + 450, groundY], 'A-ELEV-GRND');
  // MW.689: the view's own drafting, on the plan's drafting layers; arcs and circles that no mask cuts stay true
  for (const [i, whole] of (view.drafting || []).entries()) {
    const d = outsideMasks(view.drafting, i), rgb = d.pen?.color ? parseInt(penHex(d.pen.color).slice(1), 16) : null, lw = d.pen?.w ? penMm(d.pen.w) : d.kind === 'hatch' ? 0.18 : 0.25, layer = d.kind === 'hatch' ? 'A-DETL-PATT' : 'A-DETL', dash = penDash(d.pen?.dash);
    if (whole.mask) out.hatch(whole.rings, 'A-DETL-MASK', { rgb: 0xffffff });
    if (d.solid && d.rings) out.hatch(d.rings, 'A-DETL-PATT', { rgb: rgb ?? grayRgb(0.6) });
    if (d === whole && patternAt(out, d)) out.patternHatch(d.rings, 'A-DETL-PATT', { lw: 0.13, rgb }, patternAt(out, d));
    else if (d.segs?.length) out.segs(d.segs, 'A-DETL-PATT', { lw: 0.13, rgb });
    if (d === whole && d.arc) { out.arc(d.arc.c, d.arc.r, d.arc.a0, d.arc.a1, 'A-DETL', { lw, rgb }); continue; }
    if (!d.noEdge) for (const l of d.lines || []) if (l.length > 1) out.poly(l, !!d.closed, layer, { lw, rgb, dash });
  }
  const notes = view.notes || [];
  for (const n of notes) if (n.t === 'dim') out.dim({ a: n.a, b: n.b, off: (n.off || 0) * out.view, text: n.text, alt: n.alt }, 'A-ANNO-DIMS', annoMm('dimension'));
  for (const it of noteItems(notes.filter((n) => n.t !== 'dim'), P, k)) out.item(it, 'A-ANNO-SYMB', 'A-ANNO-TEXT');
  if (view.callouts?.length) for (const it of calloutItems(view.callouts, P, k)) out.item(it, 'A-ANNO-SYMB', 'A-ANNO-TEXT');   // MW.1486
  if (view.images?.length) out.count('pictures', view.images.length);
}

/** One plan as a model. ratio: the scale its annotation is sized for (the plan PDF's: model-pdf.js sheetFor). */
export function planCad(scene, { units = 'mm', ratio = null, kindOf = null, paper = null, setup = null, frame = null } = {}) {
  const r = ratio || sheetFor(scene, { paper: paper || (isMetric(units) ? 'a4' : 'letter'), units }).sc[0];
  const out = new CadOut({ units, ratio: r }).named(setup);
  out.framed(unturned(frame, scene), () => { drawPlan(out, scene, { kindOf }); drawMarkups(out, scene); });
  return out.model();
}
/** MW.1659: the issues' markups of a plan, on a layer of their own. */
function drawMarkups(out, scene) {
  for (const it of scene.markups || []) {
    const P = (p) => turnPt(p, scene.turn || 0);
    if (it.t === 'line') out.poly(it.pts.map(P), false, 'MARKUPS');
    else if (it.t === 'fill') { if (it.color !== '#ffffff') out.hatch(it.polys.map((q) => q.map(P)), 'MARKUPS'); }
    else out.text(it.s, P([it.x, it.y]), it.h / out.view, 'MARKUPS', { align: it.align || 'center' });
  }
}
/** A turned view is drawn in page axes: shared coordinates take the turn back out. */
const unturned = (frame, scene) => (frame && scene?.turn ? { ...frame, angle: frame.angle - (scene.turn * Math.PI) / 180, moved: true } : frame);

/**
 * A drawing set as one model: input = res-ui.js setInput() { plans: [{ title, scene }], elevations, sections: [{ title, view }] }.
 * The plans in a row, each at the plans' own coordinates moved right by the widest plan and a gap (so the first is where the model
 * is and grid lines line up across levels); the elevations and sections in a row under them; a title under each view.
 */
export function setCad(input, { units = 'mm', planRatio = null, viewRatio = null, kindOf = null, setup = null, frameOf = null, turnOf = null } = {}) {
  const metric = isMetric(units);
  const plans = (input.plans || []).filter((p) => p.scene);
  const ratioOf = (scene) => scene.scale > 0 ? scene.scale : planRatio || (metric ? 100 : 96);
  const R = plans.length ? ratioOf(plans[0].scene) : planRatio || (metric ? 100 : 96);
  const out = new CadOut({ units, ratio: R }).named(setup);
  let shared = false;
  const boxes = plans.map((p) => sheetFor(p.scene, { units }).bb);
  const X0 = Math.min(...boxes.map((b) => b.x0), 0), X1 = Math.max(...boxes.map((b) => b.x1), 0);
  const Y0 = Math.min(...boxes.map((b) => b.y0), 0);
  const gap = Math.max(3000, (X1 - X0) * 0.15);
  let push = 0, low = Y0;   // MW.669: a turned view takes another room: the plans after it move along, what is under them moves down
  plans.forEach((p, i) => {
    out.view = ratioOf(p.scene);
    out.ox = i * (X1 - X0 + gap) + push; out.oy = 0;
    const bb = boxes[i], frame = unturned(frameOf?.(p) || null, p.scene);
    shared = shared || !!frame?.moved;
    const turn = frame?.moved ? 0 : normDeg(turnOf?.('plan', p) || 0);   // MW.669: a plan in shared coordinates stays where the survey puts it
    const title = () => out.text(p.title, [bb.x0, bb.y0 - out.view * TITLE_GAP], annoMm('title'), 'A-VIEW-TITL', { align: 'left', bold: true });
    if (turn) {
      const size = turnedSize(bb.x1 - bb.x0, bb.y1 - bb.y0, turn);
      out.framed(turnedInPlace(bb, size, turn, out.ox, 0), () => drawPlan(out, p.scene, { kindOf }));
      title();
      push += size.w - (bb.x1 - bb.x0);
      low = Math.min(low, bb.y0);
    } else out.framed(frame, () => { drawPlan(out, p.scene, { kindOf }); title(); });
  });
  const listed = [...(input.elevations || []), ...(input.sections || []).filter((v) => !v.placeOnly)];   // MW.1649: views of chosen elements stay on their own sheet
  const views = listed.filter((v) => v.view?.bounds);
  out.count('views-skipped', listed.length - views.length);
  let x = X0, top = low - gap - (plans.length ? R * TITLE_GAP * 2 : 0);
  if (shared && Number.isFinite(out.bb.x0)) { x = out.bb.x0 / out.u; top = out.bb.y0 / out.u - gap; }   // under the plans where they now are
  for (const v of views) {
    const b = v.view.bounds;
    out.view = v.view.scale > 0 ? v.view.scale : viewRatio || (metric ? 100 : 96);
    out.ox = x - b.x0; out.oy = top - b.y1;
    const turn = normDeg(turnOf?.((input.sections || []).includes(v) ? 'section' : 'elevation', v) || 0);   // MW.669
    let width = b.x1 - b.x0, under = b.y0;
    if (turn) {
      const size = turnedSize(width, b.y1 - b.y0, turn);
      out.framed(turnedInPlace(b, size, turn, out.ox, out.oy), () => drawView(out, v.view));
      width = size.w; under = b.y1 - size.h;
    } else drawView(out, v.view);
    out.text(v.title, [b.x0, under - out.view * TITLE_GAP], annoMm('title'), 'A-VIEW-TITL', { align: 'left', bold: true });
    x += width + gap;
  }
  out.view = R; out.ox = 0; out.oy = 0;
  return out.model();
}

/** MW.669: the frame that turns a view's box about its middle and keeps its top left corner where it was (ox, oy: where the view is drawn, mm). */
function turnedInPlace(b, size, turn, ox, oy) {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), cx = (b.x0 + b.x1) / 2 + ox, cy = (b.y0 + b.y1) / 2 + oy;
  const X = b.x0 + ox + size.w / 2, Y = b.y1 + oy - size.h / 2;
  return { moved: true, angle: a, dx: X - (c * cx - s * cy), dy: Y - (s * cx + c * cy) };
}

/**
 * 0.15 FX.894: the drawing entities an add-on keeps on its own sheets (addons/plant/lib/iso.js: line, circle, poly, hatch, text; paper mm, y up) as a DWG / DXF
 * model at true paper size: `layerOf(entity)` names each one's layer (unknown names are made, colour 7). A text's height is its cap height on paper.
 */
export function sheetCad(entities, { layerOf = () => '0', units = 'mm' } = {}) {
  const out = new CadOut({ units, ratio: 1 });
  for (const e of entities || []) {
    const layer = layerOf(e) || '0';
    if (e.type === 'line') out.line([e.x1, e.y1], [e.x2, e.y2], layer);
    else if (e.type === 'circle') out.circle([e.cx, e.cy], e.r, layer);
    else if (e.type === 'poly') out.poly((e.pts || []).map((q) => [q.x, q.y]), !!e.closed, layer);
    else if (e.type === 'hatch') out.hatch((e.loops || []).map((l) => { const p = []; for (let i = 0; i + 1 < l.length; i += 2) p.push([l[i], l[i + 1]]); return p; }), layer);
    else if (e.type === 'text') out.text(e.s, [e.x, e.y], e.h, layer, { align: e.ha === 'left' ? 'left' : e.ha === 'right' ? 'right' : 'center', rot: e.rot || 0 });
  }
  return out.model();
}

/**
 * MW.1144: one composed sheet (res-sheets.js composeSheet: items in sheet millimeters, y up) as a model at paper size: one drawing
 * unit is one paper millimeter (inches for a feet-and-inches project). The frame and title block's items (marked `tb`) go on
 * A-ANNO-TTLB, a logo as its outline box there; the views' items carry no kind, so they take the two general layers (lines and
 * text, fills on A-SHEET-PATT). Pictures are counted, white masks and the paper's own fill left out; a rectangular crop clips what
 * it holds, a turned crop is counted ('crop'). A title block of the person's own SVG design is left out ('svg-title') but the
 * border is written. Text keeps the size the sheet fitted it to (fitText), so a long value stays inside its cell.
 */
export function sheetAsCad(sheet, { units = 'mm', setup = null } = {}) {
  const out = new CadOut({ units, ratio: 1 }).named(setup);
  const T = 'A-ANNO-TTLB', [PW, PH] = sheet.size || [0, 0], u = out.u;
  if (PW > 0 && PH > 0) out.poly([[0, 0], [PW, 0], [PW, PH], [0, PH]], true, T, { lw: 0.18 });   // the paper's edge: the file is as big as the paper
  const clips = [];
  let svgBorder = false;
  for (const it of sheet.items || []) {
    if (it.t === 'clip') { clips.push({ at: out.ents.length, rect: it.poly ? null : it.rect }); if (it.poly) out.count('crop'); continue; }
    if (it.t === 'unclip') {
      const c = clips.pop();
      if (c?.rect) { const kept = clipCadEntities(out.ents.slice(c.at), c.rect.map((v) => v * u)); out.ents.length = c.at; for (const e of kept) out.ents.push(e); }
      continue;
    }
    if (it.tb === 'svg') {
      if (!svgBorder) { svgBorder = true; out.count('svg-title'); if (sheet.margin != null) { const m = sheet.margin; out.poly([[m, m], [PW - m, m], [PW - m, PH - m], [m, PH - m]], true, T, { lw: 0.5 }); } }
      continue;
    }
    if (it.t === 'image') {
      out.count('pictures');
      if (it.logo && it.m) {
        const [a, b, c, d, e, f] = it.m, P = (x, y) => [a * x + c * y + e, b * x + d * y + f];
        out.poly([P(0, 0), P(it.w, 0), P(it.w, it.h), P(0, it.h)], true, T, { lw: 0.18 });
      }
      continue;
    }
    if (it.t === 'fill' && it.polys?.length === 1 && it.polys[0].length === 4 && it.polys[0].every(([x, y]) => (x === 0 || x === PW) && (y === 0 || y === PH))) continue;   // the palette's paper colour
    if (it.markup) { if (!(it.t === 'fill' && it.color === '#ffffff')) out.item(it, 'MARKUPS', 'MARKUPS'); continue; }   // MW.1659: on a layer of their own
    if (it.t === 'fill') { out.item(it, it.tb ? T : 'A-SHEET-PATT'); continue; }
    out.item(it, it.tb ? T : 'A-SHEET-LINE', it.tb ? T : 'A-SHEET-TEXT');
  }
  if (!out.metric) out.count('inches');
  return out.model();
}

/** The file. report.counts: entities by type, + white (masks left out), pictures, crop, views-skipped; report.notes from the DWG writer. */
export function cadFile(model, format = 'dwg', setup = null) {
  const F = CAD_FORMATS[format] || CAD_FORMATS.dwg;
  model = applySetup(model, setup);   // MW.658: the default (none) is the same object, so the same file
  const counts = model.report?.counts || {};
  if (F.ext === 'dxf') {
    const r = modelDxf(model);
    return { bytes: new TextEncoder().encode(r.text), ext: 'dxf', mime: 'image/vnd.dxf', report: { counts, notes: [] } };
  }
  const r = writeDwg({ ...model, version: F.version }, { version: F.version });
  return { bytes: r.bytes, ext: 'dwg', mime: 'image/vnd.dwg', report: { counts, notes: r.report?.notes || [], skipped: r.report?.skipped || 0 } };
}

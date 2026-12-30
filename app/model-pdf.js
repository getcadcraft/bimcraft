/* SPDX-License-Identifier: Apache-2.0 */
import { activeEnds, endShape, dashFor, hasDash } from './dim-ends.js';
import { layerPrimitives, colorRgb } from './wall-plan-graphics.js';
import { FADE_GREY } from './anno-only.js';   // MW.77
import { headItems, gridEnds, gapSegments, PATTERNS } from './anno-heads.js';   // MW.698
import { placeGridHeads } from './grid-head-jog.js';   // MW.1248
import { PHASE_PLAN } from './phase-pens.js';   // 0.8 EG.59
import { penDash, drawingPalette } from './pen-colors.js';   // 0.9 D8.12-B
import { dimensionFootprint } from './dimension-geometry.js';
import { annoItems } from './plan-annos-items.js';   // 0.12.2 FX.717
import { onPaper, fillLegendLayout, legendAnchor } from './area-schemes.js';   // MW.1024
import { turnScene, turnMatrix, northArrow, turnPt } from './plan-turn.js';   // MW.246: a turned view prints as seen
import * as PDF from './picture-pdf.js';   // 0.8 D8.8 round 3: image XObjects
import { handStrokes, handSegStrokes, handArcStrokes, passLook, fade } from './hand-lines.js';   // MW.69
/**
 * model-pdf.js — the plan of a level as a vector PDF (0.5 part 3, BM.7). No DOM, no library: bin/test-bimcraft.mjs --model
 * writes one and checks it (and with poppler's pdfinfo / pdftotext when they are installed).
 *
 *   planPdf(scene, { title, lines, paper, units, scale }) → { bytes: Uint8Array, scale: { label, ratio }, missing }
 *     scene    what the plan view draws (model-ui.js: walls, symbols, cut, below, rooms, dims, grids; plan mm, y up)
 *     title    the drawing's title (the level), lines: more lines under it (building, date) — printed in the title strip
 *     paper    'letter' | 'a4' | 'tabloid' | 'a3', landscape; units 'ftin' | 'mm' picks the scales tried
 *     scale    a ratio to use (48 = 1/4" = 1'-0"), else the largest standard scale the plan fits at
 *
 * 0.6 DC.117: scene.crop [x0, y0, x1, y1] (a view's crop region) is the drawing's extent and clips it; scene.underlay { segs }
 * (another level) is drawn first in light grey; scene.drafting (drafting.js draftingItem: lines, hatch strokes, solid fills) is drawn
 * over the building, under the dimensions.
 * Drawn as on screen, in black on white: walls filled grey with a heavy outline, other cut elements filled lighter, what
 * lies below the cut in thin lines, doors and windows (arcs as short lines), room names and areas, dimensions with ticks.
 * 0.8 D8.8 (round 3): opts.images [{ m (picture.js matrix: pixels → plan mm), w, h (the picture's own pixels), opacity, image }] are drawn FIRST, under everything, at their
 * scale / turn / opacity, clipped to the drawing area of the sheet (the title strip stays clear). `image` is picture-pdf.js's { kind: 'jpeg', bytes, w, h, comps } (DCTDecode as it is)
 * or { kind: 'flate', w, h, rgb (zlib), alpha (zlib | null) } (FlateDecode + /SMask); picture-ui.js pdfImages makes them (≤ 200 dpi on the sheet). Hidden pictures are not passed.
 * MW.77: scene.annoOnly === 'fade' (Annotations only, model faded): every ink and fill of the model but white is FADE_GREY, as on screen;
 * grid lines, marks, dimensions, notes and tags keep their own.
 * Text is Helvetica in WinAnsiEncoding (characters outside it print as "?" and are counted in `missing`).
 */
import { isMetric } from './model-units.js';
import { lookFor, lookFill } from './looks.js';   // MW.63: the look the plan shows is in its PDF
import { withoutAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
const PAPER = { letter: [279.4, 215.9], a4: [297, 210], tabloid: [431.8, 279.4], a3: [420, 297] };
const PT = 72 / 25.4;
/** Standard scales tried, largest first: architectural (ft-in) or metric. label is drawn in the title strip. */
const SCALES = {
  ftin: [[16, '3/4" = 1\'-0"'], [24, '1/2" = 1\'-0"'], [32, '3/8" = 1\'-0"'], [48, '1/4" = 1\'-0"'], [64, '3/16" = 1\'-0"'], [96, '1/8" = 1\'-0"'], [192, '1/16" = 1\'-0"'], [384, '1/32" = 1\'-0"']],   // i18n-ignore: drawing scales
  mm: [[20, '1:20'], [25, '1:25'], [50, '1:50'], [100, '1:100'], [200, '1:200'], [500, '1:500'], [1000, '1:1000']],   // i18n-ignore: drawing scales
};
// Helvetica advance widths (1/1000 em), characters 32–126 (the standard AFM)
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const width = (s, size) => { let w = 0; for (const ch of String(s)) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? HW[c - 32] : 556; } return w / 1000 * size; };

/** Text as a PDF literal in WinAnsi (Latin-1 + the usual symbols); others → "?". */
export function lit(s) {
  const map = { '²': 0xb2, '³': 0xb3, '°': 0xb0, '×': 0xd7, '—': 0x97, '–': 0x96, '’': 0x92, '“': 0x93, '”': 0x94, '…': 0x85 };
  let out = '', missing = 0;
  for (const ch of String(s)) {
    let c = map[ch] ?? ch.codePointAt(0);
    if (c > 0xff || (c >= 0x7f && c < 0xa0 && map[ch] === undefined) || c < 0x20) { c = 0x3f; missing++; }
    out += c === 0x28 || c === 0x29 || c === 0x5c ? '\\' + String.fromCharCode(c) : c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0');
  }
  return { s: '(' + out + ')', missing };
}
const n = (v) => { const s = (Math.abs(v) < 5e-5 ? 0 : v).toFixed(3); return s.replace(/\.?0+$/, '') || '0'; };

// Vector coordinates retain sub-0.005 mm model precision at supported drawing scales.
const coord = v => String(Number(v.toFixed(6)));

/** A pen's screen weight (px, pens.js) on paper (mm): the default 1.75 px wall pen is 0.5 mm. */
export const penMm = (px) => Math.max(0.1, Math.min(2, px * 0.5 / 1.75));
const PEN_RGB = { '--ink': [0, 0, 0], '--ink-2': [0.3, 0.3, 0.3], '--layer-red': [0.702, 0.071, 0.18], '--layer-blue': [0.118, 0.282, 0.784], '--layer-orange': [0.659, 0.29, 0], '--layer-magenta': [0.604, 0.122, 0.525], '--layer-ochre': [0.541, 0.384, 0], '--layer-green': [0.09, 0.439, 0.227], '--layer-violet': [0.357, 0.235, 0.769], '--layer-cyan': [0, 0.439, 0.494] };
/** A pen colour token on paper (the paper theme's values; no token = black). */
export const penRgb = (tok) => PEN_RGB[tok] || (/^#[0-9a-f]{6}$/i.test(tok || '') ? colorRgb(tok) : [0, 0, 0]);   // MW.345: a palette colour is a hex

/** The sheet and the scale a plan prints at: { PW, PH, margin, strip, bb, W, H, room, sc: [ratio, label] }. */
export function sheetFor(scene, { paper = 'letter', units = 'ftin', scale = null } = {}) {
  const [PW, PH] = PAPER[paper] || PAPER.letter;
  const margin = 12, strip = 16;
  const bb = bounds(turnScene(scene));
  const W = Math.max(1, bb.x1 - bb.x0), H = Math.max(1, bb.y1 - bb.y0);
  const room = [PW - 2 * margin, PH - 2 * margin - strip];
  const list = SCALES[isMetric(units) ? 'mm' : 'ftin'];
  let sc = scale ? list.find((x) => x[0] === scale) || [scale, '1:' + scale] : list.find(([r]) => W / r <= room[0] && H / r <= room[1]);   // i18n-ignore: a scale ratio
  if (!sc) { const r = Math.ceil(Math.max(W / room[0], H / room[1])); sc = [r, '1:' + r]; }   // i18n-ignore: a scale ratio
  if (scene.fillLegend?.rows?.length && !scene.crop) {   // MW.1024: the legend is in millimeters of paper: reserve its room at the scale chosen
    const t = turnScene(scene);
    for (let i = 0; i < 4; i++) {
      const b2 = bounds(t, sc[0]), W2 = b2.x1 - b2.x0, H2 = b2.y1 - b2.y0;
      const next = scale ? sc : list.find(([r]) => W2 / r <= room[0] && H2 / r <= room[1]) || (() => { const r = Math.ceil(Math.max(W2 / room[0], H2 / room[1])); return [r, '1:' + r]; })();   // i18n-ignore: a scale ratio
      const same = next[0] === sc[0];
      sc = next;
      if (same) { return { PW, PH, margin, strip, bb: b2, W: W2, H: H2, room, sc }; }
    }
  }
  return { PW, PH, margin, strip, bb, W, H, room, sc };
}

/** MW.77: one content operator with its inks and fills (all but white) in the fade grey. Text after `Tm` (the words) is not read. */
function greyOp(op, rgb) {
  const cut = op.startsWith('BT ') ? op.indexOf(' Tm ') : -1, head = cut < 0 ? op : op.slice(0, cut), tail = cut < 0 ? '' : op.slice(cut);
  return head.replace(/(^|\s)((?:[\d.]+\s){3}(?:rg|RG)|[\d.]+\s(?:g|G))(?=\s|$)/g, (all, sp, c) => {
    const v = c.split(/\s/), cmd = v.pop();
    return v.every((x) => Number(x) >= 0.999) ? all : sp + rgb + (cmd === 'g' || cmd === 'rg' ? ' rg' : ' RG');
  }) + tail;
}

export function planPdf(modelScene, { title = '', lines = [], paper = 'letter', units = 'ftin', scale = null, images = [] } = {}) {
  const scene = turnScene(modelScene);   // MW.246: everything below is in page axes
  const { PW, PH, margin, strip, bb, W, H, room, sc } = sheetFor(scene, { paper, units, scale });
  const k = 1 / sc[0];   // plan mm → paper mm
  const ox = margin + (room[0] - W * k) / 2 - bb.x0 * k, oy = margin + strip + (room[1] - H * k) / 2 - bb.y0 * k;
  const P = ([x, y]) => [ox + x * k, oy + y * k];
  const ops = ['1 J 1 j'];
  let missing = 0;
  const fadeRgb = scene.annoOnly === 'fade' ? colorRgb(FADE_GREY).map(n).join(' ') : null;
  const greyRgb = colorRgb(FADE_GREY).map(n).join(' ');   // MW.314: Structure view, fade others
  const paleFrom = (from) => { for (let i = from; i < ops.length; i++) ops[i] = greyOp(ops[i], greyRgb); };
  // MW.486: halftone = the shared light gray; see-through = every ink and fill of the item mixed toward white by its strength (paper has no alpha here)
  const tintRgb = (a) => { const v = 0.2 + 0.8 * (1 - a); return `${n(v)} ${n(v)} ${n(v)}`; };
  const shown = (x, from) => { if (x.ht) paleFrom(from); else if (x.seeAlpha != null) for (let i = from; i < ops.length; i++) ops[i] = greyOp(ops[i], tintRgb(x.seeAlpha)); };
  const faded = (from) => { if (fadeRgb) for (let i = from; i < ops.length; i++) ops[i] = greyOp(ops[i], fadeRgb); };   // what was written since `from` is the model's
  const pen = (w, gray = 0, dash = null) => ops.push(n(w * PT) + ' w ' + n(gray) + ' G ' + (dash ? '[' + dash.map((d) => n(d * PT)).join(' ') + '] 0 d' : '[] 0 d'));
  const path = (pts, close) => { pts.forEach((p, i) => { const q = P(p); ops.push(coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m')); }); if (close) ops.push('h'); };
  const seg = (a) => { for (let i = 0; i < a.length; i += 4) { path([[a[i], a[i + 1]], [a[i + 2], a[i + 3]]]); } };
  const text = (s, x, y, size, { align = 'center', rot = 0, bold = false, gray = 0 } = {}) => {
    const l = lit(s); missing += l.missing;
    const w = width(s, size), dx = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const tx = x * PT + (dx * c) , ty = y * PT + (dx * sn);
    ops.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + n(size) + ' Tf ' + n(gray) + ' g ' + [c, sn, -sn, c, tx, ty].map(n).join(' ') + ' Tm ' + l.s + ' Tj ET');   // i18n-ignore: PDF text operators
  };
  // MW.69: a view drawn by hand: the same model lines the screen draws by hand, sized in paper mm (k); the second pass narrower and lighter
  const HD = scene.hand ? { ...scene.hand, paper: k } : null;
  const LK = lookFor(scene.lookKey), lk = (key) => lookFill(LK, key), lkRgb = (hex) => colorRgb(hex).map(coord).join(' ') + ' rg';   // MW.63
  const byHand = (strokes, w, { dash = null, rgb = null } = {}) => {
    for (const pass of [0, 1]) {
      const list = strokes.filter((s) => s.pass === pass);
      if (!list.length) continue;
      const L = passLook(HD.hand, pass);
      pen(w * L.wMul, fade(0, L.alpha), dash);
      ops.push((rgb || [0, 0, 0]).map((v) => n(fade(v, L.alpha))).join(' ') + ' RG');
      for (const s of list) path(s.pts);
      ops.push('S');
    }
    ops.push('0 G');
  };
  // 0.6 DC.117: the crop region clips everything up to the title strip
  if (scene.crop) { const a = P([scene.crop[0], scene.crop[1]]), b = P([scene.crop[2], scene.crop[3]]); ops.push('q ' + [a[0], a[1], b[0] - a[0], b[1] - a[1]].map((v) => n(v * PT)).join(' ') + ' re W n'); }   // i18n-ignore: PDF operators
  // 0.8 D8.8: pictures under everything, clipped to the drawing area (never over the title strip)
  const xobj = [];   // { name, dict, data }[] the page resources need
  if (images.length) {
    ops.push('q ' + [margin, margin + strip, PW - 2 * margin, PH - 2 * margin - strip].map((v) => n(v * PT)).join(' ') + ' re W n');   // i18n-ignore: PDF operators
    images.forEach((it, i) => {
      const u = PDF.unitMatrix(turnMatrix(it.m, modelScene.turn || 0), it.w, it.h);
      const cm = [u[0] * k * PT, u[1] * k * PT, u[2] * k * PT, u[3] * k * PT, (ox + u[4] * k) * PT, (oy + u[5] * k) * PT];
      xobj.push({ im: 'Im' + i, image: it.image, gs: it.opacity < 1 ? { name: 'GS' + i, dict: PDF.gsDict(it.opacity) } : null });
      ops.push(PDF.drawOps({ im: 'Im' + i, gs: it.opacity < 1 ? 'GS' + i : null, cm }));
    });
    ops.push('Q');
  }
  if (scene.underlay?.segs?.length) { pen(0.13, 0.72); seg(scene.underlay.segs); ops.push('S'); }   // another level, light, under everything
  // MW.1024: color fill, mixed with the white of the paper, under the drawing
  for (const f of scene.fills || []) { ops.push(colorRgb(onPaper(f.color)).map(coord).join(' ') + ' rg'); for (const ring of [f.poly, ...(f.holes || [])]) path(ring, true); ops.push('f*'); }
  if (scene.fills?.length) ops.push('0 g');
  // MW.320: the sun's ground shadow, a gray fill (the pieces together by non-zero, the building's footprints cut out by even-odd)
  if (scene.sunShadow?.pieces?.length) {
    const SH = scene.sunShadow, gv = 1 - SH.tone / 100;
    ops.push('q');
    if (SH.holes?.length) { ops.push(coord(-1e5) + ' ' + coord(-1e5) + ' ' + coord(2e5) + ' ' + coord(2e5) + ' re'); for (const h of SH.holes) path(h, true); ops.push('W* n'); }
    ops.push(n(gv) + ' g');
    for (const pc of SH.pieces) path(pc, true);
    ops.push('f Q');
  }
  // grid lines (0.6 DF.16): thin dash-dot, under everything; their bubbles (7 mm on paper) come with the room labels
  const gridAt = placeGridHeads(scene.grids, 1 / k, { crop: scene.crop || null });   // MW.1248: k = paper mm per plan mm; the built-in bubble here is 3.5 mm
  for (const [i, x] of (scene.grids || []).entries()) {   // MW.698: a grid type's own pattern, color and middle gap
    const at = gridAt[i];
    pen(0.13, x.style?.color ? 0 : 0.35, x.style ? PATTERNS[x.style.pattern] : dashFor('grid', PATTERNS.dashdot));
    if (x.style?.color) ops.push(colorRgb(x.style.color).map(n).join(' ') + ' RG');
    for (const s of gapSegments(at.a, at.b, (x.style?.gap || 0) / k)) path(s);
    if (at.start) path([at.a, at.start]);   // MW.1248: the angled pieces
    if (at.end) path([at.b, at.end]);
    ops.push('S');
    if (x.style?.color) ops.push('0 G');
  }
  let model0 = ops.length;
  // below the cut: thin grey
  pen(0.13, 0.45);
  for (const b of scene.below || []) {
    if (!b.ll) { seg(b.segs); continue; }
    // MW.322: a linked model's look (link-look.js): as on screen
    ops.push('S');
    const c = b.ll.pale ? [0.75, 0.75, 0.75] : /^#[0-9a-f]{6}$/i.test(b.ll.color || '') ? [1, 3, 5].map((i) => parseInt(b.ll.color.slice(i, i + 2), 16) / 255) : [0.45, 0.45, 0.45];
    ops.push(n((b.ll.mm || 0.13) * PT) + ' w ' + c.map(n).join(' ') + ' RG [] 0 d');
    seg(b.segs); ops.push('S');
    pen(0.13, 0.45);
  }
  ops.push('S');
  // above the cut, under the view range's top (0.6 DF.19): thin dashed
  if (scene.above?.length) { pen(0.13, 0.45, dashFor('above', [2, 1.2])); for (const b of scene.above) seg(b.segs); ops.push('S'); }
  // rooms: names and areas come last; nothing filled for them on paper
  // other cut elements: light fill, outline
  for (const c of scene.cut || []) {
    const cut0 = ops.length;
    if (c.faded) { pen(0.13, 0); ops.push(greyRgb + ' RG'); seg(c.segs || []); ops.push('S'); ops.push('0 G'); continue; }   // MW.314: thin grey, no fill
    if (c.loops?.length) { ops.push(lk(c.key) ? lkRgb(lk(c.key)) : '0.75 g'); for (const l of c.loops) { const pts = []; for (let i = 0; i + 1 < l.length; i += 2) pts.push([l[i], l[i + 1]]); path(pts, true); } ops.push('f*'); }
    // 0.9 D8.12-B: a view's pen override on a cut element prints in its weight, line and colour
    if (HD) byHand(handSegStrokes(c.segs, HD), c.pen?.w ? penMm(c.pen.w) : 0.25, { dash: penDash(c.pen?.dash), rgb: c.pen ? penRgb(c.pen.color) : null });
    else if (c.pen) { pen(c.pen.w ? penMm(c.pen.w) : 0.25, 0, penDash(c.pen.dash)); ops.push(penRgb(c.pen.color).map(n).join(' ') + ' RG'); seg(c.segs); ops.push('S'); ops.push('0 G'); }
    else { pen(0.25, 0); seg(c.segs); ops.push('S'); }
    shown(c, cut0);
  }
  // walls: grey fill, heavy outline
  for (const w of scene.walls || []) {
    if (w.faded || w.pale) { pen(0.13, 0); ops.push(greyRgb + ' RG'); for (const p of w.pieces || [w.poly]) if (p?.length) path(p, true); ops.push('S'); ops.push('0 G'); continue; }   // MW.314
    if (w.ht || w.seeAlpha != null) {   // MW.486: flat, in this view's gray or tint, its own outline (not part of the joined one)
      const w0 = ops.length;
      for (const p of w.pieces || [w.poly]) if (p?.length) { ops.push('0.55 g'); path(p, true); ops.push('f'); pen(0.5, 0); path(p, true); ops.push('S'); }
      shown(w, w0); continue;
    }
    const wl = lk(w.key);   // MW.63: a look on: one fill colour; the layers' fills give way, their lines stay
    if (w.layers) for (const it of layerPrimitives(w)) {
      if (it.t === 'fill' && wl) continue;
      if (it.t === 'fill') { ops.push(colorRgb(it.color).map(coord).join(' ') + ' rg'); for (const p of it.polys) path(p, true); ops.push('f*'); }
      else { pen(it.w, 0, it.dash); ops.push(colorRgb(it.color).map(coord).join(' ') + ' RG'); path(it.pts); ops.push('S'); }
    }
    for (const p of w.pieces || [w.poly]) { if (!p?.length) continue; if (!w.layers || wl) { ops.push(wl ? lkRgb(wl) : '0.55 g'); path(p, true); ops.push('f'); } if (!scene.wallEdges) { if (HD) byHand(handStrokes(p, true, HD), 0.5); else { pen(0.5, 0); path(p, true); ops.push('S'); } } }
  }
  if (scene.wallEdges) { if (HD) byHand(scene.wallEdges.flatMap((p) => handStrokes(p, true, HD)), 0.5); else { pen(0.5, 0); for (const p of scene.wallEdges) path(p, true); ops.push('S'); } }
  // 0.8 EG.59: renovation phases on paper: existing light grey, to demolish red dashed (a white gap under it), new heavy black
  for (const w of scene.walls || []) {
    const ph = w.phase && PHASE_PLAN[w.phase];
    if (!ph) continue;
    for (const p of w.pieces || [w.poly]) {
      if (!p?.length) continue;
      if (ph.fill !== undefined && !w.layers) { ops.push(n(ph.fill) + ' g'); path(p, true); ops.push('f'); }
      if (ph.mmDash) { pen(ph.mm + 0.3, 1); ops.push('1 G'); path(p, true); ops.push('S'); }
      pen(ph.mm, 0, ph.mmDash && dashFor('demolish', ph.mmDash)); ops.push(ph.rgb.map(n).join(' ') + ' RG'); path(p, true); ops.push('S');
    }
  }   // one outline round the walls: joins not drawn
  // 0.8 SU.1055: a view's pen overrides (pens.js) on paper: the wall's outline again in that weight, line and colour
  for (const w of scene.walls || []) {
    if (!w.pen) continue;
    if (HD) { for (const p of w.pieces || [w.poly]) if (p?.length) byHand(handStrokes(p, true, HD), penMm(w.pen.w || 1.75), { dash: w.pen.dash === 'dash' ? [2.5, 1.2] : w.pen.dash === 'dot' ? [0.5, 0.9] : null, rgb: penRgb(w.pen.color) }); continue; }
    pen(penMm(w.pen.w || 1.75), 0, w.pen.dash === 'dash' ? [2.5, 1.2] : w.pen.dash === 'dot' ? [0.5, 0.9] : null); ops.push(penRgb(w.pen.color).map(n).join(' ') + ' RG');
    for (const p of w.pieces || [w.poly]) { if (p?.length) { path(p, true); ops.push('S'); } }
  }
  faded(model0);
  // doors, windows, roofs
  for (const s of scene.symbols || []) {
    const sym0 = ops.length;
    if (s.pale) { pen(0.13, 0); ops.push(greyRgb + ' RG'); seg((s.lines || []).flat()); seg((s.thin || []).flat()); ops.push('S'); ops.push('0 G'); continue; }   // MW.548: another phase, pale
    if (s.demo) { pen(0.25, 0, dashFor('demolish', PHASE_PLAN.demolish.mmDash)); ops.push(PHASE_PLAN.demolish.rgb.map(n).join(' ') + ' RG'); seg((s.lines || []).flat()); seg((s.thin || []).flat()); ops.push('S'); ops.push('0 G'); continue; }   // MW.548: comes out, dashed
    if (s.fill) for (const p of s.fill) { ops.push('1 g'); path(p, true); ops.push('f'); }
    if (HD) { byHand(handSegStrokes((s.lines || []).flat(), HD), s.lw ? penMm(s.lw) : 0.35, { rgb: s.color ? penRgb(s.color) : null }); byHand((s.arcs || []).flatMap((a) => handArcStrokes(a, HD)), 0.18); pen(0.18, 0); }
    else { pen(s.lw ? penMm(s.lw) : 0.35, 0); if (s.color) ops.push(penRgb(s.color).map(n).join(' ') + ' RG'); seg((s.lines || []).flat()); ops.push('S');
    if (s.color) ops.push('0 G'); }
    pen(0.18, 0);
    for (const a of HD ? [] : s.arcs || []) { const steps = Math.max(8, Math.ceil(Math.abs(a.a1 - a.a0) / (Math.PI / 32))); const pts = []; for (let i = 0; i <= steps; i++) { const t = a.a0 + (a.a1 - a.a0) * i / steps; pts.push([a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)]); } path(pts); }
    seg((s.thin || []).flat()); ops.push('S');
    if (s.dashed?.length) { pen(0.18, 0, dashFor('hidden', [1.5, 1])); seg(s.dashed.flat()); ops.push('S'); }
    if (s.printText) for (const tx of s.texts || []) { const q = P(tx.p); text(String(tx.text ?? ''), q[0], q[1] - tx.h * k * 0.35, tx.h * k * 72 / 25.4, { rot: (tx.rot || 0) * Math.PI / 180 }); }   // MW.564: a room or area tag's words
    if (s.ht || s.seeAlpha != null) shown(s, sym0);   // MW.486
    else if (s.faded) paleFrom(sym0);   // MW.314
    else if (!(s.mark || s.callout)) faded(sym0);   // a section, elevation or callout mark keeps its ink
  }
  model0 = ops.length;
  // 0.6 DC.117 (d): drafting lines and hatch regions drawn in this view
  for (const d of scene.drafting || []) {
    const rgb = d.pen?.color ? penRgb(d.pen.color).map(n).join(' ') : null;   // 0.9 D8.12-B: a drafting pen
    if (d.solid && d.rings) { ops.push(rgb ? rgb + ' rg' : '0.6 g'); for (const r of d.rings) path(r, true); ops.push('f*'); ops.push('0 g'); }
    if (d.mask) { ops.push('1 g'); for (const r of d.rings) path(r, true); ops.push('f*'); ops.push('0 g'); }   // MW.236: a masking region
    if (rgb) ops.push(rgb + ' RG');
    if (d.segs?.length) { pen(0.13, 0); seg(d.segs); ops.push('S'); }
    if (d.noEdge) { if (rgb) ops.push('0 G'); continue; }
    const dw = d.pen?.w ? penMm(d.pen.w) : d.kind === 'hatch' ? 0.18 : 0.25;
    if (HD) byHand((d.lines || []).filter((l) => l.length > 1).flatMap((l) => handStrokes(l, !!d.closed, HD)), dw, { dash: penDash(d.pen?.dash), rgb: d.pen?.color ? penRgb(d.pen.color) : null });
    else { pen(dw, 0, penDash(d.pen?.dash)); for (const l of d.lines || []) if (l.length > 1) path(l, !!d.closed); ops.push('S'); }
    if (rgb) ops.push('0 G');
  }
  // BK.104: labels along lines (scene.labels [{ p, rot (degrees), text }]: building lines and servitudes, model-site-constraints-ui.js)
  for (const lb of scene.labels || []) { const q = P(lb.p); text(String(lb.text || ''), q[0], q[1], 6, { rot: (lb.rot || 0) * Math.PI / 180 }); }
  faded(model0);
  // dimensions: line, ticks, text above
  for (const d of scene.dims || []) {
    const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
    if (L < 1) continue;
    const u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], nn = [-u[1], u[0]];
    const off = d.offMm !== undefined ? d.offMm / k : d.off || 0;
    const A = [d.a[0] + nn[0] * off, d.a[1] + nn[1] * off], B = [d.b[0] + nn[0] * off, d.b[1] + nn[1] * off];
    pen(0.13, 0);
    if (d.pen?.color) ops.push(penRgb(d.pen.color).map(n).join(' ') + ' RG');   // 0.9 D8.12-B: a dimension pen's colour
    path([A, B]);
    const ext = 1.5 / k, gap = 0.8 / k;
    for (const [i, q] of [A, B].entries()) {
      const source = d.witnesses?.[i] || (i ? d.b : d.a), distance = Math.hypot(q[0]-source[0],q[1]-source[1]);
      if (distance < 0.001) continue;
      const dir = [(q[0]-source[0])/distance,(q[1]-source[1])/distance];
      path([source.map((v,j)=>v+dir[j]*Math.min(gap,distance/2)),q.map((v,j)=>v+dir[j]*ext)]);
    }
    const ends = activeEnds(), solid = [];   // MW.1687
    for (const [i, q] of [A, B].entries()) {
      const sh = endShape(ends.kind, ends.size, q, u, nn, i ? -1 : 1, 1 / k);
      for (const l of sh.lines) path(l);
      solid.push(...sh.fills);
    }
    ops.push('S');
    if (solid.length) {
      ops.push((d.pen?.color ? penRgb(d.pen.color).map(n).join(' ') + ' rg' : '0 g'));
      for (const poly of solid) path(poly, true);
      ops.push('f', '0 g');
    }
    let rot = Math.atan2(u[1], u[0]);
    if (rot > Math.PI / 2 + 1e-9 || rot <= -Math.PI / 2 + 1e-9) rot += Math.PI;
    const mid = P([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]), up = [-Math.sin(rot), Math.cos(rot)];
    const fits = (s) => width(s, 6) / PT * 1.1 < L * k, words = d.alt && !fits(d.text) ? withoutAlt(d.text) : d.text;   // MU.2: the first unit still prints
    if (fits(words)) text(words, mid[0] + up[0] * 0.8, mid[1] + up[1] * 0.8, 6, { rot });
  }
  // FX.717: angular dimensions, spot levels, plan text and leaders (plan-annos-items.js: one drawing code for screen, PDF, sheets and DXF)
  for (const a of scene.annos || []) {
    if (a.noprint) continue;   // MW.1639: a private note that is not to be printed
    for (const it of annoItems(a.prims, P, k)) {
      if (it.t === 'line') { pen(it.w, 0); it.pts.forEach((q, i) => ops.push(coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m'))); ops.push('S'); }
      else if (it.t === 'fill') { ops.push((it.g >= 0.999 ? '1' : '0') + ' g'); for (const poly of it.polys) { poly.forEach((q, i) => ops.push(coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m'))); ops.push('h'); } ops.push('f', '0 g'); }
      else if (it.t === 'text') text(it.s, it.x, it.y, it.size, { align: it.align === 'left' ? 'left' : it.align === 'right' ? 'right' : 'center', rot: it.rot || 0, bold: !!it.bold });
    }
  }
  // room labels
  for (const r of scene.rooms || []) {
    if (!r.at || !r.label) continue;
    const q = P(r.at);
    r.label.forEach((s, i) => text(s, q[0], q[1] - (i - (r.label.length - 1) / 2) * 3.4, i ? 6.5 : 7.5, { bold: !i }));
  }
  // grid bubbles: a circle beyond each end the grid shows them at, its label inside
  // MW.698: a head's items (paper mm) onto this page
  const drawHead = (items) => {
    for (const it of items) {
      const rgb = it.color ? colorRgb(it.color).map(n).join(' ') : null, plan = (pts) => pts.map((q) => [(q[0] - ox) / k, (q[1] - oy) / k]);
      if (it.t === 'fill') { ops.push(rgb ? rgb + ' rg' : n(it.g) + ' g'); for (const poly of it.polys) path(plan(poly), true); ops.push('f'); }
      else if (it.t === 'line') { pen(it.w, 0); if (rgb) ops.push(rgb + ' RG'); path(plan(it.pts)); ops.push('S'); if (rgb) ops.push('0 G'); }
      else text(it.s, it.x, it.y, it.size, { rot: it.rot, bold: true });
    }
  };
  for (const h of scene.heads || []) drawHead(headItems(h.head, P(h.at), h.dir, h.fields, { centered: h.centered }));
  for (const [i, x] of (scene.grids || []).entries()) {
    const a = P(x.a), b = P(x.b), moved = gridAt[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], R = 3.5;
    const at = [], ends = gridEnds(x);
    for (const [head, end, s] of [[ends.start, moved.start ? P(moved.start) : a, -1], [ends.end, moved.end ? P(moved.end) : b, 1]]) {
      const d = [u[0] * s, u[1] * s];
      if (head === 'builtin') at.push([end[0] + d[0] * R, end[1] + d[1] * R]);
      else if (head) drawHead(headItems(head, end, d, { Label: x.tag }, { color: x.style?.color }));
    }
    for (const c of at) {
      const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2; pts.push([(c[0] + R * Math.cos(t) - ox) / k, (c[1] + R * Math.sin(t) - oy) / k]); }
      ops.push('1 g'); path(pts, true); ops.push('f'); pen(0.25, 0); path(pts, true); ops.push('S');
      text(x.tag, c[0], c[1] - 1.1, x.tag.length > 2 ? 5 : 6.5, { bold: true });
    }
  }
  // MW.1024: the legend of the color fill, on white, beside the drawing
  if (scene.fillLegend?.rows?.length) {
    const L = fillLegendLayout(scene.fillLegend), at = legendAnchor(scene, sc[0]), [x0, y1] = P(at);
    const box = (x, y, w, h) => ops.push([x * PT, y * PT, w * PT, h * PT].map(coord).join(' ') + ' re');
    ops.push('q 1 g'); box(x0, y1 - L.h, L.w, L.h); ops.push('f 0.6 G ' + n(0.2 * PT) + ' w [] 0 d'); box(x0, y1 - L.h, L.w, L.h); ops.push('S');
    for (const it of L.items) if (it.t === 'box') { ops.push(colorRgb(it.color).map(coord).join(' ') + ' rg'); box(x0 + it.x, y1 - it.y - it.h, it.w, it.h); ops.push('f'); }
    for (const it of L.items) if (it.t === 'text') text(it.s, x0 + it.x, y1 - it.y, it.bold ? 8 : 7, { align: it.right ? 'right' : 'left', bold: !!it.bold });
    ops.push('Q');
  }
  if (scene.crop) ops.push('Q');
  // MW.246: a view with a turn set shows where true north is, at the drawing area's top right
  if (scene.north) {
    const A = northArrow(scene.north), R = 6, cx = PW - margin - 11, cy = PH - margin - 11;
    const at = ([x, y]) => [(cx + x * R - ox) / k, (cy + y * R - oy) / k];
    const circle = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2; circle.push(at([1.9 * Math.cos(t), 1.9 * Math.sin(t)])); }
    ops.push('1 g'); path(circle, true); ops.push('f');
    pen(0.35, 0); path(A.shaft.map(at)); ops.push('S'); ops.push('0 g'); path(A.head.map(at), true); ops.push('f');
    text('N', cx + A.letter[0] * R, cy + A.letter[1] * R - 1.1, 9, { bold: true });   // i18n-ignore: the north mark of a drawing
  }
  // title strip
  pen(0.35, 0);
  path([[(margin - ox) / k, (margin + strip - 2 - oy) / k], [(PW - margin - ox) / k, (margin + strip - 2 - oy) / k]]);
  ops.push('S');
  text(title, margin, margin + 7, 11, { align: 'left', bold: true });
  if (lines.length) text(lines.join('   '), margin, margin + 2, 7, { align: 'left', gray: 0.25 });   // i18n-ignore: spacing between the strip's items
  text(sc[1], PW - margin, margin + 7, 9, { align: 'right', bold: true });
  if (drawingPalette.paper || drawingPalette.ink) {   // MW.345: the model's palette (pen-colors.js): ink for the black strokes and text, the paper's colour under everything
    const ink = drawingPalette.ink ? colorRgb(drawingPalette.ink).map(n).join(' ') : '';
    for (let i = 0; i < ops.length; i++) if (ink) ops[i] = ops[i] === '0 G' ? ink + ' RG' : ops[i].replace(/ Tf 0 g /g, ' Tf ' + ink + ' rg ');
    if (drawingPalette.paper) ops.splice(1, 0, colorRgb(drawingPalette.paper).map(n).join(' ') + ' rg 0 0 ' + n(PW * PT) + ' ' + n(PH * PT) + ' re f ' + (ink ? ink + ' RG ' + ink + ' rg' : '0 G 0 g'));
  }
  // MW.1659: the issues' markups of this view, over everything, on the "Markups" layer
  if (modelScene.markups?.length) {
    ops.push('/OC /MK BDC 1 J 1 j');   // i18n-ignore: PDF operators
    const rgb = (it) => colorRgb(it.color || '#000000').map(n).join(' '), T = (p) => turnPt(p, modelScene.turn || 0);
    for (const it of modelScene.markups) {
      if (it.t === 'line') { ops.push(n(it.w * PT) + ' w ' + rgb(it) + ' RG [] 0 d'); path(it.pts.map(T)); ops.push('S'); }
      else if (it.t === 'fill') { ops.push(rgb(it) + ' rg'); for (const q of it.polys) path(q.map(T), true); ops.push('f*'); }
      else { const l = lit(it.s), size = it.h * k * PT, [x, y] = P(T([it.x, it.y])), w = width(it.s, size), dx = it.align === 'left' ? 0 : it.align === 'right' ? -w : -w / 2; missing += l.missing; ops.push('BT /' + (it.bold ? 'F2' : 'F1') + ' ' + n(size) + ' Tf ' + rgb(it) + ' rg ' + [1, 0, 0, 1, x * PT + dx, y * PT].map(n).join(' ') + ' Tm ' + l.s + ' Tj ET'); }   // i18n-ignore: PDF text operators
    }
    ops.push('EMC');
  }
  return { bytes: assemble(ops.join('\n'), PW * PT, PH * PT, title, xobj, !!modelScene.markups?.length), content: ops.join('\n'), pageSize: [PW * PT, PH * PT], images: xobj.length, scale: { label: sc[1], ratio: sc[0] }, missing };
}

function bounds(scene, ratio = scene.scale || 100) {
  if (scene.crop) return { x0: scene.crop[0], y0: scene.crop[1], x1: scene.crop[2], y1: scene.crop[3] };   // 0.6 DC.117
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const g = (x, y) => { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; };
  for (const w of scene.walls || []) for (const q of w.poly || []) g(q[0], q[1]);
  for (const c of [...(scene.cut || []), ...(scene.below || [])]) for (let i = 0; i + 1 < c.segs.length; i += 2) g(c.segs[i], c.segs[i + 1]);
  for (const s of scene.symbols || []) for (const q of s.poly || []) g(q[0], q[1]);
  for (const d of scene.dims || []) for (const q of dimensionFootprint(d)) g(q[0], q[1]);
  for (const a of scene.annos || []) for (const sg of a.pick || []) { g(sg[0], sg[1]); g(sg[2], sg[3]); }   // FX.717
  for (const x of scene.grids || []) { g(x.a[0], x.a[1]); g(x.b[0], x.b[1]); }
  for (const d of scene.drafting || []) for (const l of d.lines || []) for (const q of l) g(q[0], q[1]);   // 0.6 DC.117 (d)
  if (!Number.isFinite(b.x0)) return { x0: 0, y0: 0, x1: 10000, y1: 10000 };
  if (scene.fillLegend?.rows?.length && !scene.crop) { const L = fillLegendLayout(scene.fillLegend), at = legendAnchor(scene, ratio); g(at[0] + L.w * ratio, at[1]); g(at[0], at[1] - L.h * ratio); }   // MW.1024: room for the legend
  const pad = scene.draftingView ? 5 * (scene.scale || 10) : Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.06 + 600;   // room for the dimensions outside the walls (MW.236: a detail, 5 mm of paper)
  return { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
}

/** MW.600: several pages (text and lines only, no pictures) in one file: pages = [{ content, w, h }] in points. */
export function assemblePages(pages, title = '') {
  const enc = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 0xff);
  const N = pages.length, kids = pages.map((_, i) => (8 + i * 2) + ' 0 R').join(' ');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${N} >>`, null, null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title ${lit(title).s} /Producer (BimCraft) >>`,   // i18n-ignore: PDF metadata (the program's name)
  ];
  pages.forEach((pg, i) => {
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pg.w)} ${n(pg.h)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents ${9 + i * 2} 0 R >>`);
    objs.push({ data: enc(pg.content) });
  });
  if (pages.some((pg) => pg.content.includes('/OC /MK BDC'))) {   // MW.1659: the same one layer for a set of plan sheets
    objs.push('<< /Type /OCG /Name (Markups) >>');   // i18n-ignore: the PDF layer's name
    const ocg = objs.length;
    objs[0] = `<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [${ocg} 0 R] /D << /Order [${ocg} 0 R] /ON [${ocg} 0 R] >> >> >>`;
    for (let i = 0; i < objs.length; i++) if (typeof objs[i] === 'string' && objs[i].startsWith('<< /Type /Page /Parent')) objs[i] = objs[i].replace('/Resources << ', `/Resources << /Properties << /MK ${ocg} 0 R >> `);
  }
  const parts = [], offs = [];
  let size = 0;
  const put = (b) => { parts.push(b); size += b.length; };
  put(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));   // i18n-ignore: PDF syntax
  objs.forEach((o, i) => {
    offs.push(size);
    if (o === null) { put(enc(`${i + 1} 0 obj\nnull\nendobj\n`)); }
    else if (typeof o === 'object') { put(enc(`${i + 1} 0 obj\n<< /Length ${o.data.length} >>\nstream\n`)); put(o.data); put(enc('\nendstream\nendobj\n')); }   // i18n-ignore: PDF syntax
    else put(enc(`${i + 1} 0 obj\n${o}\nendobj\n`));
  });
  const xref = size;
  put(enc(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const out = new Uint8Array(size);
  let q = 0;
  for (const x of parts) { out.set(x, q); q += x.length; }
  return out;
}

/** The file: catalog, pages, one page, its content, two fonts, info. */
export function assemble(content, W, H, title, xobj = [], markups = false, annots = null) {
  const enc = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 0xff);
  const body = enc(content);
  const t = lit(title).s;
  // extra objects from 8: each picture's image (and its soft mask), then the opacity states
  const extra = [], names = [], gsNames = [];
  for (const x of xobj) {
    const first = 8 + extra.length, made = PDF.imageObjects(x.image, first);
    names.push('/' + x.im + ' ' + first + ' 0 R'); extra.push(...made.objs);
  }
  for (const x of xobj) if (x.gs) { gsNames.push('/' + x.gs.name + ' ' + (8 + extra.length) + ' 0 R'); extra.push(x.gs.dict); }
  // MW.1681: annots(first object number, image names) → { objs, refs }: extra objects and the page's /Annots; none = the file as before
  const made = annots ? annots(8 + extra.length, names) : null;
  if (made) extra.push(...made.objs);
  const res = `/Font << /F1 5 0 R /F2 6 0 R >>${names.length ? ' /XObject << ' + names.join(' ') + ' >>' : ''}${gsNames.length ? ' /ExtGState << ' + gsNames.join(' ') + ' >>' : ''}`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << ${res} >> /Contents 4 0 R${made ? ' /Annots [' + made.refs.map((r) => r + ' 0 R').join(' ') + ']' : ''} >>`,
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title ${t} /Producer (BimCraft) >>`,   // i18n-ignore: PDF metadata (the program's name)
    ...extra,
  ];
  if (markups) {   // MW.1659: the optional content group
    objs.push('<< /Type /OCG /Name (Markups) >>');   // i18n-ignore: the PDF layer's name
    const ocg = objs.length;
    objs[0] = `<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [${ocg} 0 R] /D << /Order [${ocg} 0 R] /ON [${ocg} 0 R] >> >> >>`;
    objs[2] = objs[2].replace('/Resources << ', `/Resources << /Properties << /MK ${ocg} 0 R >> `);
  }
  const parts = [], offs = [];
  let size = 0;
  const put = (b) => { parts.push(b); size += b.length; };
  put(enc((made ? '%PDF-1.7' : '%PDF-1.4') + '\n%\xe2\xe3\xcf\xd3\n'));   // i18n-ignore: PDF syntax
  objs.forEach((o, i) => {
    offs.push(size);
    if (o === null) { put(enc(`${i + 1} 0 obj\n<< /Length ${body.length} >>\nstream\n`)); put(body); put(enc('\nendstream\nendobj\n')); }   // i18n-ignore: PDF syntax
    else if (typeof o === 'object') { put(enc(`${i + 1} 0 obj\n<< ${o.dict} /Length ${o.data.length} >>\nstream\n`)); put(o.data); put(enc('\nendstream\nendobj\n')); }   // i18n-ignore: PDF syntax
    else put(enc(`${i + 1} 0 obj\n${o}\nendobj\n`));
  });
  const xref = size;
  put(enc(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const out = new Uint8Array(size);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}
